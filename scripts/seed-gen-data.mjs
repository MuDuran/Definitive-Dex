// Seeds src/data/gen/gen{1,2,3}.json with generation-accurate base stats
// (and, for gen3, ability sets) for national ids 1-386.
//
// PokeAPI only exposes CURRENT stats/abilities. Pokemon Showdown's data
// files encode the full history as a chain of per-generation "mod"
// overlays on top of the latest (current) dex data. Each mod directory
// (data/mods/genN/pokedex.ts) contains only the fields that changed
// going from generation N+1 down to generation N, using `inherit: true`
// plus the overridden top-level keys (nested objects like baseStats or
// abilities are replaced wholesale, not merged key-by-key).
//
// IMPORTANT: there is no data/mods/gen3/pokedex.ts in this Showdown
// checkout (verified against the pinned commit below) -- gen3 introduced
// no base-stat/ability deltas of its own, so "gen3" state is exactly
// "whatever the gen4 overlay leaves behind". The deltas that matter for
// gens 1-3 (e.g. Butterfree's Special Attack 90->80, Gengar's ability
// Cursed Body->Levitate) actually live further up the chain, in the
// gen5 and gen6 mods respectively. So this script walks the REAL full
// chain current -> gen8 -> gen7 -> gen6 -> gen5 -> gen4 -> (gen3, if
// present) -> gen2 -> gen1, snapshotting the resolved map after the
// gen4 step (= gen3), after the gen2 step (= gen2), and after the gen1
// step (= gen1). This is a deliberate deviation from a naive
// "current (+) gen3-mod" merge, which would silently miss every
// change introduced between gen4 and gen8.
//
// Run with: npm run seed:gen

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Pinned to a specific commit so re-running this script is reproducible.
// Obtained via: GET https://api.github.com/repos/smogon/pokemon-showdown/commits/master
const SHOWDOWN_SHA = "bb179fbf8449e3c31632bd56f671ffb4404fa6e7";

const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "src", "data", "gen");
const DEX_DIR = join(__dirname, "..", "src", "data", "dex");

// Cache dir for PokeAPI /ability/{name} lookups, shared with
// verify-abilities.mjs so both scripts hit the network at most once
// per ability name across runs.
const ABILITY_CACHE_DIR =
  "C:\\Users\\muril\\AppData\\Local\\Temp\\claude\\C--Users-muril-Documents-Claude\\6bfa6c81-224d-459b-a26c-8b96e750da95\\scratchpad\\pokeapi-cache";

// Showdown's dex data (and therefore our full-chain-rollback resolution)
// does NOT strip abilities that were introduced in a later generation
// than the one being resolved -- Showdown's battle engine instead lets
// each ability's own "introduced in gen N" metadata gate it at battle
// time via the format/mod, so a plain pokedex.ts chain walk (as done
// above) still leaves e.g. Clefairy's gen3 entry with Magic Guard, a
// Gen IV ability. PokeAPI's `/ability/{name}` endpoint's
// `generation.name` field is a reliable, static fact (an ability's
// debut generation never changes), so we use it here as a second,
// independent filter: any resolved gen3 ability slot whose ability
// debuted after Gen III is dropped.
async function fetchAbilityGen(name) {
  mkdirSync(ABILITY_CACHE_DIR, { recursive: true });
  const file = join(ABILITY_CACHE_DIR, `ability-${name}.json`);
  let data;
  if (existsSync(file)) {
    data = JSON.parse(readFileSync(file, "utf8"));
  } else {
    const res = await fetch(`https://pokeapi.co/api/v2/ability/${name}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ability/${name}`);
    data = await res.json();
    writeFileSync(file, JSON.stringify(data));
  }
  const GEN_ORDER = [
    "generation-i",
    "generation-ii",
    "generation-iii",
    "generation-iv",
    "generation-v",
    "generation-vi",
    "generation-vii",
    "generation-viii",
    "generation-ix"
  ];
  const gen = GEN_ORDER.indexOf(data.generation.name) + 1;
  if (gen === 0) throw new Error(`ability/${name}: unrecognized generation "${data.generation.name}"`);
  return { gen, isMainSeries: data.is_main_series };
}

async function pool(items, concurrency, fn) {
  let idx = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (idx < items.length) {
        const i = idx++;
        await fn(items[i]);
      }
    })
  );
}

// Curated fixes for the (empirically checked, none found needed as of
// this writing) case where Showdown's gen3 snapshot is missing an
// ability that genuinely existed in Gen III despite the ability itself
// having a Gen III-or-earlier introduction date -- i.e. cases the
// intro-gen filter above cannot catch because it only removes
// too-recent abilities, it can't add back a wrongly-dropped one. Keyed
// by national dex id; value replaces the resolved ability list
// entirely. Every entry here MUST cite a Bulbapedia source in a
// comment. See docs/DATA-SOURCES.md for the audit trail (the 10
// candidates checked: Jigglypuff, Wigglytuff, Igglybuff, Koffing,
// Weezing, Wingull, Pelipper, Torkoal, Feebas, Milotic -- all 10
// resolved correctly by Showdown's own chain + the intro-gen filter,
// so this map is currently empty).
const GEN3_ABILITY_FIXES = new Map();

// Real gen chain, newest to oldest. "gen3" is included but is expected
// to 404 in this checkout; the script tolerates that (and would happily
// pick it up if Showdown ever adds one).
const CHAIN = ["gen8", "gen7", "gen6", "gen5", "gen4", "gen3", "gen2", "gen1"];

const GEN_MAX_SPECIES = { 1: 151, 2: 251, 3: 386 };

async function fetchText(url) {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`fetch ${url} -> HTTP ${res.status}`);
  }
  return res.text();
}

// Extracts top-level `key: { ... },` species blocks from a Showdown
// pokedex.ts file via brace matching (never eval/import the TS).
function parseEntries(text) {
  const entries = new Map();
  const re = /\n\t([a-zA-Z0-9]+): \{/g;
  let m;
  while ((m = re.exec(text))) {
    const key = m[1];
    const start = m.index + m[0].length - 1; // index of the opening '{'
    let depth = 0;
    let i = start;
    for (; i < text.length; i++) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) {
      throw new Error(`unbalanced braces parsing entry "${key}"`);
    }
    entries.set(key, text.slice(start, i + 1));
  }
  return entries;
}

function extractField(body, name) {
  const m = new RegExp(`\\b${name}:\\s*"([^"]*)"`).exec(body);
  return m ? m[1] : undefined;
}

function extractNum(body) {
  const m = /\bnum:\s*(-?\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}

function extractBaseStats(body) {
  const m = /baseStats:\s*\{([^}]+)\}/.exec(body);
  if (!m) return undefined;
  const stats = {};
  const statRe = /(\w+):\s*(-?\d+)/g;
  let sm;
  while ((sm = statRe.exec(m[1]))) {
    stats[sm[1]] = Number(sm[2]);
  }
  return stats;
}

function extractAbilities(body) {
  const m = /abilities:\s*\{([^}]+)\}/.exec(body);
  if (!m) return undefined;
  const abilities = {};
  const abRe = /(\w+):\s*"([^"]+)"/g;
  let am;
  while ((am = abRe.exec(m[1]))) {
    abilities[am[1]] = am[2];
  }
  return abilities;
}

function toHyphenatedLower(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Normalizer for PokeAPI dex names -> Showdown squashed ids, used only
// for cross-validation (num extracted directly from Showdown data is
// the source of truth for id mapping).
function normalizeToShowdownId(pokeApiName) {
  let n = pokeApiName;
  if (n === "deoxys-normal") n = "deoxys"; // default forme has no suffix in Showdown
  return n.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

async function main() {
  console.log(`Pinned Pokemon Showdown commit: ${SHOWDOWN_SHA}`);

  console.log("Fetching current (latest-gen) pokedex.ts ...");
  const currentText = await fetchText(`${RAW_BASE}/pokedex.ts`);
  if (!currentText) throw new Error("failed to fetch data/pokedex.ts");
  const currentEntries = parseEntries(currentText);

  const modTexts = {};
  for (const gen of CHAIN) {
    console.log(`Fetching mods/${gen}/pokedex.ts ...`);
    modTexts[gen] = await fetchText(`${RAW_BASE}/mods/${gen}/pokedex.ts`);
    if (modTexts[gen] === null) {
      console.log(`  (no pokedex.ts for ${gen} in this checkout -- skipping)`);
    }
  }

  // Build the base "current" resolved map, keyed by national id, and a
  // name -> num map for every base-forme species (skips megas/gmax/
  // regional/alt formes, which carry a baseSpecies field).
  const resolved = new Map(); // num -> { baseStats, abilities }
  const nameToNum = new Map(); // showdown key -> num

  for (const [key, body] of currentEntries) {
    const num = extractNum(body);
    if (num === undefined) continue;
    const baseSpecies = extractField(body, "baseSpecies");
    if (baseSpecies) continue; // alt forme (mega/gmax/regional/etc) - skip
    if (num < 1) continue;

    nameToNum.set(key, num);
    if (!resolved.has(num)) {
      resolved.set(num, {
        baseStats: extractBaseStats(body),
        abilities: extractAbilities(body)
      });
    }
  }

  // Cross-validate id mapping against the curated dex JSON files for
  // ids 1-386 (national dex names, PokeAPI style).
  const dexRegions = ["kanto", "johto", "hoenn"];
  const idToApiName = new Map();
  for (const region of dexRegions) {
    const list = JSON.parse(readFileSync(join(DEX_DIR, `${region}.json`), "utf8"));
    for (const p of list) idToApiName.set(p.id, p.name);
  }

  const misses = [];
  for (let id = 1; id <= 386; id++) {
    const apiName = idToApiName.get(id);
    if (!apiName) {
      misses.push(`id ${id}: missing from dex JSON`);
      continue;
    }
    if (!resolved.has(id)) {
      misses.push(`id ${id} (${apiName}): not found in Showdown current pokedex`);
      continue;
    }
    // Sanity cross-check: at least one Showdown key maps to this num,
    // and the normalized PokeAPI name is a plausible match for one of
    // the Showdown keys that resolve to this num (not required to be
    // exact/unique, just present) -- this catches gross id-mapping bugs
    // without depending on name matching as the primary lookup.
    const normalized = normalizeToShowdownId(apiName);
    const candidateKeys = [...nameToNum.entries()]
      .filter(([, n]) => n === id)
      .map(([k]) => k);
    if (candidateKeys.length === 0) {
      misses.push(`id ${id} (${apiName}): no Showdown key resolves to this num`);
    } else if (!candidateKeys.includes(normalized)) {
      // Not fatal by itself (Showdown key naming can differ slightly),
      // but surfaced for visibility.
      console.warn(
        `  note: id ${id} (${apiName}) normalized to "${normalized}" but Showdown keys are [${candidateKeys.join(", ")}]`
      );
    }
  }
  if (misses.length > 0) {
    throw new Error(`Unresolved species while cross-validating dex data:\n${misses.join("\n")}`);
  }
  console.log(`Cross-validated all 386 national ids against curated dex JSON.`);

  // Snapshot storage, taken after applying each named boundary.
  const snapshots = {};

  function applyMod(genName) {
    const text = modTexts[genName];
    if (!text) return; // no overlay file for this gen in this checkout
    const entries = parseEntries(text);
    for (const [key, body] of entries) {
      const num = nameToNum.get(key);
      if (num === undefined) continue; // alt forme / unrelated entry
      const isInherit = /inherit:\s*true/.test(body);
      const current = resolved.get(num) ?? { baseStats: undefined, abilities: undefined };
      const baseStats = extractBaseStats(body);
      const abilities = extractAbilities(body);
      if (!isInherit) {
        // Wholly new definition; only override fields we track.
        resolved.set(num, {
          baseStats: baseStats ?? current.baseStats,
          abilities: abilities ?? current.abilities
        });
        continue;
      }
      resolved.set(num, {
        baseStats: baseStats ?? current.baseStats,
        abilities: abilities ?? current.abilities
      });
    }
  }

  function cloneSnapshot() {
    const copy = new Map();
    for (const [num, v] of resolved) {
      copy.set(num, {
        baseStats: v.baseStats ? { ...v.baseStats } : undefined,
        abilities: v.abilities ? { ...v.abilities } : undefined
      });
    }
    return copy;
  }

  for (const genName of CHAIN) {
    applyMod(genName);
    if (genName === "gen4") snapshots.gen3 = cloneSnapshot(); // gen3 has no own overlay
    if (genName === "gen2") snapshots.gen2 = cloneSnapshot();
    if (genName === "gen1") snapshots.gen1 = cloneSnapshot();
  }

  // --- Build gen3.json (with abilities) ---
  // First pass: resolve the raw (unfiltered) per-species ability lists
  // straight out of Showdown's chain, and collect the unique set of
  // ability names across all 386 entries so we can look up each one's
  // debut generation exactly once.
  const rawGen3Abilities = new Map(); // id -> string[]
  const allAbilityNames = new Set();
  for (let id = 1; id <= GEN_MAX_SPECIES[3]; id++) {
    const entry = snapshots.gen3.get(id);
    if (!entry?.baseStats) throw new Error(`gen3: missing baseStats for id ${id}`);
    const abilitiesObj = entry.abilities ?? {};
    const abilities = ["0", "1"]
      .filter((slot) => abilitiesObj[slot] !== undefined)
      .map((slot) => toHyphenatedLower(abilitiesObj[slot]));
    rawGen3Abilities.set(id, abilities);
    for (const a of abilities) allAbilityNames.add(a);
  }

  console.log(
    `Fetching debut generation for ${allAbilityNames.size} unique gen3 ability names from PokeAPI ...`
  );
  const abilityGenByName = new Map();
  const abilityFetchErrors = [];
  await pool([...allAbilityNames], 8, async (name) => {
    try {
      abilityGenByName.set(name, await fetchAbilityGen(name));
    } catch (err) {
      abilityFetchErrors.push(`${name}: ${err.message}`);
    }
  });
  if (abilityFetchErrors.length > 0) {
    throw new Error(`Failed to resolve debut generation for abilities:\n${abilityFetchErrors.join("\n")}`);
  }

  // Second pass: apply the intro-gen filter (drop any ability that
  // debuted after Gen III), then the curated fixes map, then build the
  // final gen3Out records.
  const gen3Out = [];
  const zeroAbilitySpecies = [];
  const droppedLateAbilities = [];
  for (let id = 1; id <= GEN_MAX_SPECIES[3]; id++) {
    const entry = snapshots.gen3.get(id);
    const bs = entry.baseStats;
    let abilities = rawGen3Abilities.get(id);

    if (GEN3_ABILITY_FIXES.has(id)) {
      abilities = GEN3_ABILITY_FIXES.get(id);
    } else {
      const filtered = abilities.filter((a) => abilityGenByName.get(a).gen <= 3);
      if (filtered.length !== abilities.length) {
        const dropped = abilities.filter((a) => !filtered.includes(a));
        droppedLateAbilities.push(
          `#${String(id).padStart(3, "0")} ${idToApiName.get(id)}: dropped ${JSON.stringify(dropped)} (introduced Gen ${dropped
            .map((a) => abilityGenByName.get(a).gen)
            .join(", ")}), kept ${JSON.stringify(filtered)}`
        );
      }
      abilities = filtered;
    }

    if (abilities.length === 0) {
      zeroAbilitySpecies.push(`#${String(id).padStart(3, "0")} ${idToApiName.get(id)}`);
    }

    gen3Out.push({
      id,
      name: idToApiName.get(id),
      stats: { hp: bs.hp, atk: bs.atk, def: bs.def, spa: bs.spa, spd: bs.spd, spe: bs.spe },
      // Gen III predates hidden abilities, so isHidden is always false
      // here -- the shape exists for later gens' data (see gen-data.ts).
      abilities: abilities.map((name) => ({ name, isHidden: false }))
    });
  }

  if (droppedLateAbilities.length > 0) {
    console.log(
      `\nDropped ${droppedLateAbilities.length} post-Gen-III ability slot(s) not stripped by Showdown's chain:\n` +
        droppedLateAbilities.join("\n")
    );
  }

  if (zeroAbilitySpecies.length > 0) {
    throw new Error(
      `The intro-gen ability filter left the following species with ZERO abilities -- this needs manual ` +
        `curation (a GEN3_ABILITY_FIXES entry backed by a Bulbapedia citation), not an automatic fix:\n` +
        zeroAbilitySpecies.join("\n")
    );
  }

  // --- Build gen2.json ---
  const gen2Out = [];
  for (let id = 1; id <= GEN_MAX_SPECIES[2]; id++) {
    const entry = snapshots.gen2.get(id);
    if (!entry?.baseStats) throw new Error(`gen2: missing baseStats for id ${id}`);
    const bs = entry.baseStats;
    gen2Out.push({
      id,
      name: idToApiName.get(id),
      stats: { hp: bs.hp, atk: bs.atk, def: bs.def, spa: bs.spa, spd: bs.spd, spe: bs.spe }
    });
  }

  // --- Build gen1.json (5 stats, spc from spa, asserting spa === spd) ---
  const gen1Out = [];
  const gen1SpecialMismatches = [];
  for (let id = 1; id <= GEN_MAX_SPECIES[1]; id++) {
    const entry = snapshots.gen1.get(id);
    if (!entry?.baseStats) throw new Error(`gen1: missing baseStats for id ${id}`);
    const bs = entry.baseStats;
    if (bs.spa !== bs.spd) {
      gen1SpecialMismatches.push(`id ${id} (${idToApiName.get(id)}): spa=${bs.spa} spd=${bs.spd}`);
    }
    gen1Out.push({
      id,
      name: idToApiName.get(id),
      stats: { hp: bs.hp, atk: bs.atk, def: bs.def, spe: bs.spe, spc: bs.spa }
    });
  }
  if (gen1SpecialMismatches.length > 0) {
    console.warn("WARNING: gen1 spa !== spd for:\n" + gen1SpecialMismatches.join("\n"));
  }

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, "gen1.json"), JSON.stringify(gen1Out));
  writeFileSync(join(OUT_DIR, "gen2.json"), JSON.stringify(gen2Out));
  writeFileSync(join(OUT_DIR, "gen3.json"), JSON.stringify(gen3Out));

  // --- Summary ---
  function countDiffs(a, b, ids) {
    let n = 0;
    for (const id of ids) {
      const ea = a.get(id)?.baseStats;
      const eb = b.get(id)?.baseStats;
      if (!ea || !eb) continue;
      if (JSON.stringify(ea) !== JSON.stringify(eb)) n++;
    }
    return n;
  }
  // Rebuild a pristine "current" map (post only the base pass, before any mod applied)
  const pristineCurrent = new Map();
  for (const [, body] of currentEntries) {
    const num = extractNum(body);
    if (num === undefined || num < 1) continue;
    if (extractField(body, "baseSpecies")) continue;
    if (!pristineCurrent.has(num)) {
      pristineCurrent.set(num, { baseStats: extractBaseStats(body) });
    }
  }
  const ids386 = Array.from({ length: 386 }, (_, i) => i + 1);
  const diffFromCurrent = countDiffs(pristineCurrent, snapshots.gen3, ids386);

  console.log("\nSummary:");
  console.log(`  gen1.json: ${gen1Out.length} species`);
  console.log(`  gen2.json: ${gen2Out.length} species`);
  console.log(`  gen3.json: ${gen3Out.length} species`);
  console.log(
    `  species (of 386) whose gen3 base stats differ from current API stats: ${diffFromCurrent}`
  );
  console.log("Seed complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
