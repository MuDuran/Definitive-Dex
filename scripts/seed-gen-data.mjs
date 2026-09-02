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
import { SHOWDOWN_SHA, SHOWDOWN_CHAIN, GEN_MAX_SPECIES } from "./lib/gen-config.mjs";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, writeOut, handleSeedResult, fetchTextCached } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();

// Pinned to a specific commit so re-running this script is reproducible.
// Obtained via: GET https://api.github.com/repos/smogon/pokemon-showdown/commits/master
const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "src", "data", "gen");
const DEX_DIR = join(__dirname, "..", "src", "data", "dex");
const ABILITY_OVERRIDES_PATH = join(__dirname, "..", "src", "data", "history", "ability-overrides.json");

// Cache dir for PokeAPI /ability/{name} lookups, shared with
// verify-abilities.mjs and verify-stats.mjs (scripts/lib/cache.mjs) so
// all three scripts hit the network at most once per ability
// name/species id across runs.
const ABILITY_CACHE_DIR = CACHE_DIR;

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
    if (DRY_RUN) {
      throw new DryRunNetworkNeeded(`https://pokeapi.co/api/v2/ability/${name}`);
    }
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
const CHAIN = SHOWDOWN_CHAIN;

async function fetchText(url, key) {
  return fetchTextCached(url, key, CACHE_DIR, { tolerate404: true });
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
  const currentText = await fetchText(`${RAW_BASE}/pokedex.ts`, "showdown-pokedex");
  if (!currentText) throw new Error("failed to fetch data/pokedex.ts");
  const currentEntries = parseEntries(currentText);

  const modTexts = {};
  for (const gen of CHAIN) {
    console.log(`Fetching mods/${gen}/pokedex.ts ...`);
    modTexts[gen] = await fetchText(`${RAW_BASE}/mods/${gen}/pokedex.ts`, `showdown-mods-${gen}-pokedex`);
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
  // "johto" was renamed to "original-johto" in M8a (multi-dex pokedexes[]
  // support, to disambiguate from the Gen IV "updated-johto" dex) -- this
  // reference had gone stale since seed:gen wasn't re-run after that
  // rename until now.
  const dexRegions = ["kanto", "original-johto", "hoenn"];
  const idToApiName = new Map();
  for (const region of dexRegions) {
    const list = JSON.parse(readFileSync(join(DEX_DIR, `${region}.json`), "utf8"));
    for (const p of list) idToApiName.set(p.id, p.name);
  }

  const misses = [];
  // Bound is GEN_MAX_SPECIES[3]: this loop cross-validates against the
  // Gen I-III dex files above, which only cover 1-386. NATIONAL_MAX
  // became 493 in M9c part 2 and no longer means "the Gen III cap".
  for (let id = 1; id <= GEN_MAX_SPECIES[3]; id++) {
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

  // --- Extend id -> name mapping for the Gen IV species range (387-493) ---
  // The three Gen IV per-game dex files (M9a) are regional dexes, not a
  // contiguous 1-493 national block -- e.g. several Sinnoh legendaries
  // (Heatran, Regigigas, Cresselia, Phione, Darkrai, Shaymin, Arceus) are
  // obtained only post-National-Dex and are absent from all three. Union
  // the three files for names, then fall back to a live PokeAPI
  // /pokemon/{id} name lookup for any national id still missing.
  const gen4DexRegions = ["original-sinnoh", "extended-sinnoh", "updated-johto"];
  for (const region of gen4DexRegions) {
    const list = JSON.parse(readFileSync(join(DEX_DIR, `${region}.json`), "utf8"));
    for (const p of list) {
      if (p.id <= GEN_MAX_SPECIES[3]) continue; // ids 1-386 already sourced above -- don't override
      if (!idToApiName.has(p.id)) idToApiName.set(p.id, p.name);
    }
  }

  // PokeAPI /pokemon-species/{id} cache, used ONLY as a name fallback
  // here -- deliberately a distinct resource (and cache filename) from
  // the /pokemon/{id} cache verify-stats.mjs/verify-abilities.mjs share
  // (same `${id}.json` convention, same ABILITY_CACHE_DIR). /pokemon/{id}
  // returns a specific VARIETY's name (e.g. id 492 -> "shaymin-land", its
  // default variety), which would leak a form suffix into idToApiName
  // that no other id in this map carries; /pokemon-species/{id} always
  // returns the bare species name ("shaymin").
  async function fetchPokemonSpeciesName(id) {
    const file = join(ABILITY_CACHE_DIR, `species-${id}.json`);
    if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")).name;
    if (DRY_RUN) {
      throw new DryRunNetworkNeeded(`https://pokeapi.co/api/v2/pokemon-species/${id}`);
    }
    mkdirSync(ABILITY_CACHE_DIR, { recursive: true });
    const res = await fetch(`https://pokeapi.co/api/v2/pokemon-species/${id}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} for pokemon-species/${id}`);
    const data = await res.json();
    writeFileSync(file, JSON.stringify(data));
    return data.name;
  }

  // 387-493. Both bounds are GEN_MAX_SPECIES[3], not NATIONAL_MAX: once
  // NATIONAL_MAX became 493 (M9c part 2) this expression evaluated to
  // `{ length: 0 }` starting at 494, silently producing an EMPTY Gen IV
  // id list and skipping every Gen IV name resolution below.
  const gen4Ids = Array.from(
    { length: GEN_MAX_SPECIES[4] - GEN_MAX_SPECIES[3] },
    (_, i) => GEN_MAX_SPECIES[3] + 1 + i
  );
  const missingFromDexUnion = gen4Ids.filter((id) => !idToApiName.has(id));
  if (missingFromDexUnion.length > 0) {
    console.log(
      `Fetching ${missingFromDexUnion.length} Gen IV species name(s) from PokeAPI (not present in any ` +
        `regional dex JSON): ${missingFromDexUnion.join(", ")}`
    );
    await pool(missingFromDexUnion, 8, async (id) => {
      idToApiName.set(id, await fetchPokemonSpeciesName(id));
    });
  }

  // Cross-validate ids 387-493 the same way ids 1-386 were validated
  // above. Every bound in this file reads from GEN_MAX_SPECIES rather
  // than NATIONAL_MAX: NATIONAL_MAX means "the project's national-id
  // ceiling" (493 since M9c part 2) and never meant "this dataset's
  // range", which is what each of these sites actually needs.
  const gen4Misses = [];
  for (const id of gen4Ids) {
    const apiName = idToApiName.get(id);
    if (!apiName) {
      gen4Misses.push(`id ${id}: missing name (dex JSON union + PokeAPI fallback both failed)`);
      continue;
    }
    if (!resolved.has(id)) {
      gen4Misses.push(`id ${id} (${apiName}): not found in Showdown current pokedex`);
      continue;
    }
    const candidateKeys = [...nameToNum.entries()].filter(([, n]) => n === id).map(([k]) => k);
    if (candidateKeys.length === 0) {
      gen4Misses.push(`id ${id} (${apiName}): no Showdown key resolves to this num`);
    }
  }
  if (gen4Misses.length > 0) {
    throw new Error(`Unresolved species while cross-validating Gen IV dex data:\n${gen4Misses.join("\n")}`);
  }
  console.log(
    `Cross-validated all ${gen4Ids.length} Gen IV national ids (387-${GEN_MAX_SPECIES[4]}) against dex JSON + PokeAPI fallback.`
  );

  // --- Extend id -> name mapping for the Gen V species range (494-649) ---
  // Unlike Gen IV, the two Gen V regional dexes (original-unova,
  // updated-unova; M10 Task a) together already cover the FULL 494-649
  // range (verified: no PokeAPI fallback fetch needed as of this
  // writing), since Unova's Pokedexes aren't split by pre-/post-
  // National-Dex availability the way Sinnoh's legendaries were.
  const gen5DexRegions = ["original-unova", "updated-unova"];
  for (const region of gen5DexRegions) {
    const list = JSON.parse(readFileSync(join(DEX_DIR, `${region}.json`), "utf8"));
    for (const p of list) {
      if (p.id <= GEN_MAX_SPECIES[4]) continue; // ids 1-493 already sourced above
      if (!idToApiName.has(p.id)) idToApiName.set(p.id, p.name);
    }
  }

  const gen5Ids = Array.from(
    { length: GEN_MAX_SPECIES[5] - GEN_MAX_SPECIES[4] },
    (_, i) => GEN_MAX_SPECIES[4] + 1 + i
  );
  const missingFromGen5DexUnion = gen5Ids.filter((id) => !idToApiName.has(id));
  if (missingFromGen5DexUnion.length > 0) {
    console.log(
      `Fetching ${missingFromGen5DexUnion.length} Gen V species name(s) from PokeAPI (not present in either ` +
        `Unova dex JSON): ${missingFromGen5DexUnion.join(", ")}`
    );
    await pool(missingFromGen5DexUnion, 8, async (id) => {
      idToApiName.set(id, await fetchPokemonSpeciesName(id));
    });
  }

  const gen5Misses = [];
  for (const id of gen5Ids) {
    const apiName = idToApiName.get(id);
    if (!apiName) {
      gen5Misses.push(`id ${id}: missing name (dex JSON union + PokeAPI fallback both failed)`);
      continue;
    }
    if (!resolved.has(id)) {
      gen5Misses.push(`id ${id} (${apiName}): not found in Showdown current pokedex`);
    }
  }
  if (gen5Misses.length > 0) {
    throw new Error(`Unresolved species while cross-validating Gen V dex data:\n${gen5Misses.join("\n")}`);
  }
  console.log(
    `Cross-validated all ${gen5Ids.length} Gen V national ids (${GEN_MAX_SPECIES[4] + 1}-${GEN_MAX_SPECIES[5]}) against dex JSON.`
  );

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
    // Gen V (M10 Task b): the resolved map right after applying the
    // "gen5" mod step is the Generation V historical state (Showdown's
    // gen5 mod is a B2W2-era snapshot -- see the file header note in
    // the M10 handoff about Dream World waves). This must be captured
    // BEFORE the "gen4" mod is applied (CHAIN order is
    // gen8,gen7,gen6,gen5,gen4,gen3,gen2,gen1), unlike gen3/gen4 below
    // which deliberately share one snapshot.
    if (genName === "gen5") snapshots.gen5 = cloneSnapshot();
    if (genName === "gen4") snapshots.gen3 = cloneSnapshot(); // gen3 has no own overlay
    if (genName === "gen2") snapshots.gen2 = cloneSnapshot();
    if (genName === "gen1") snapshots.gen1 = cloneSnapshot();
  }

  // --- Build gen3.json (with abilities) ---
  // First pass: resolve the raw (unfiltered) per-species ability lists
  // straight out of Showdown's chain, and collect the unique set of
  // ability names across all 386 entries so we can look up each one's
  // debut generation exactly once.
  // Raw (unfiltered) per-species ability lists straight out of Showdown's
  // chain, computed over the FULL 1-493 range in one pass: snapshots.gen3
  // (the map resolved right after applying the "gen4" mod step) already
  // covers every species Showdown knows about, and -- per the file-header
  // note that there is no separate gen3 mod -- its per-species baseStats
  // and abilities are simultaneously the correct Gen III *and* Gen IV
  // historical values for every id, old (1-386) and new (387-493) alike.
  // Only the intro-gen filter's cutoff (<=3 vs <=4) differs between the
  // two outputs built from this shared raw map.
  const rawAbilitiesAll = new Map(); // id -> string[], ids 1..GEN_MAX_SPECIES[4]
  const allAbilityNames = new Set();
  for (let id = 1; id <= GEN_MAX_SPECIES[4]; id++) {
    const entry = snapshots.gen3.get(id);
    if (!entry?.baseStats) throw new Error(`gen3/gen4 chain: missing baseStats for id ${id}`);
    const abilitiesObj = entry.abilities ?? {};
    const abilities = ["0", "1"]
      .filter((slot) => abilitiesObj[slot] !== undefined)
      .map((slot) => toHyphenatedLower(abilitiesObj[slot]));
    rawAbilitiesAll.set(id, abilities);
    for (const a of abilities) allAbilityNames.add(a);
  }
  const rawGen3Abilities = new Map(
    [...rawAbilitiesAll].filter(([id]) => id <= GEN_MAX_SPECIES[3])
  );

  // Gen V (M10 Task b) raw ability lists, resolved from snapshots.gen5
  // -- the map state right after applying the "gen5" mod step, i.e. the
  // real Generation V (B2W2-era) historical values, NOT snapshots.gen3
  // (which represents the Gen III/IV state and is the wrong source for
  // Gen V, unlike the gen3/gen4 sharing trick above). Includes the "H"
  // (hidden) slot alongside "0"/"1" -- hidden abilities go live at gen 5.
  const rawAbilitiesAllGen5 = new Map(); // id -> { regular: string[], hidden: string|undefined }
  for (let id = 1; id <= GEN_MAX_SPECIES[5]; id++) {
    const entry = snapshots.gen5.get(id);
    if (!entry?.baseStats) throw new Error(`gen5 chain: missing baseStats for id ${id}`);
    const abilitiesObj = entry.abilities ?? {};
    const regular = ["0", "1"]
      .filter((slot) => abilitiesObj[slot] !== undefined)
      .map((slot) => toHyphenatedLower(abilitiesObj[slot]));
    const hidden = abilitiesObj["H"] !== undefined ? toHyphenatedLower(abilitiesObj["H"]) : undefined;
    rawAbilitiesAllGen5.set(id, { regular, hidden });
    for (const a of regular) allAbilityNames.add(a);
    if (hidden) allAbilityNames.add(hidden);
  }

  console.log(
    `Fetching debut generation for ${allAbilityNames.size} unique ability names (gen3+gen4+gen5 range) from PokeAPI ...`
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

  // --- Build gen4.json (with abilities, intro-gen filter <=4) ---
  // Curated fixes analogous to GEN3_ABILITY_FIXES, for the case where the
  // <=4 intro-gen filter would leave a species with zero abilities despite
  // it genuinely having had one as of Gen IV. Every entry here MUST cite a
  // Bulbapedia source in a comment (see docs/DATA-SOURCES.md). Empty as of
  // this writing -- no species needed one (see the seed run's report).
  const GEN4_ABILITY_FIXES = new Map();

  const gen4Out = [];
  const zeroAbilitySpeciesGen4 = [];
  const droppedLateAbilitiesGen4 = [];
  for (let id = 1; id <= GEN_MAX_SPECIES[4]; id++) {
    const entry = snapshots.gen3.get(id);
    const bs = entry?.baseStats;
    if (!bs) throw new Error(`gen4: missing baseStats for id ${id}`);
    let abilities = rawAbilitiesAll.get(id);

    if (GEN4_ABILITY_FIXES.has(id)) {
      abilities = GEN4_ABILITY_FIXES.get(id);
    } else {
      const filtered = abilities.filter((a) => abilityGenByName.get(a).gen <= 4);
      if (filtered.length !== abilities.length) {
        const dropped = abilities.filter((a) => !filtered.includes(a));
        droppedLateAbilitiesGen4.push(
          `#${String(id).padStart(3, "0")} ${idToApiName.get(id)}: dropped ${JSON.stringify(dropped)} (introduced Gen ${dropped
            .map((a) => abilityGenByName.get(a).gen)
            .join(", ")}), kept ${JSON.stringify(filtered)}`
        );
      }
      abilities = filtered;
    }

    if (abilities.length === 0) {
      zeroAbilitySpeciesGen4.push(`#${String(id).padStart(3, "0")} ${idToApiName.get(id)}`);
    }

    gen4Out.push({
      id,
      name: idToApiName.get(id),
      stats: { hp: bs.hp, atk: bs.atk, def: bs.def, spa: bs.spa, spd: bs.spd, spe: bs.spe },
      // Hidden abilities debut in Gen V (Dream World); every Gen IV
      // ability slot is non-hidden.
      abilities: abilities.map((name) => ({ name, isHidden: false }))
    });
  }

  if (droppedLateAbilitiesGen4.length > 0) {
    console.log(
      `\nDropped ${droppedLateAbilitiesGen4.length} post-Gen-IV ability slot(s) not stripped by Showdown's chain:\n` +
        droppedLateAbilitiesGen4.join("\n")
    );
  }

  if (zeroAbilitySpeciesGen4.length > 0) {
    throw new Error(
      `The intro-gen (<=4) ability filter left the following species with ZERO abilities -- this needs manual ` +
        `curation (a GEN4_ABILITY_FIXES entry backed by a Bulbapedia citation), not an automatic fix:\n` +
        zeroAbilitySpeciesGen4.join("\n")
    );
  }

  const gen4HiddenCount = gen4Out.reduce(
    (n, p) => n + p.abilities.filter((a) => a.isHidden).length,
    0
  );
  if (gen4HiddenCount > 0) {
    throw new Error(
      `gen4: ${gen4HiddenCount} ability slot(s) came out isHidden:true -- hidden abilities debut in Gen V, ` +
        `every Gen IV entry must be isHidden:false`
    );
  }

  // --- Build gen5.json (hidden abilities go live; M10 Task b) ---
  //
  // Curated escape hatch analogous to GEN3_ABILITY_FIXES/GEN4_ABILITY_FIXES,
  // for the case where the <=5 intro-gen filter would leave a species with
  // ZERO regular abilities despite it genuinely having had one as of Gen V.
  // Every entry here MUST cite a Bulbapedia source in a comment. Empty as
  // of this writing (see the seed run's report for confirmation no
  // species needed one).
  const GEN5_ABILITY_FIXES = new Map();

  // Bulbapedia-adjudicated corrections to Showdown's gen5 hidden-ability
  // snapshot / PokeAPI's past_abilities, applied as the final pass below.
  // Keyed by national id; value replaces the FULL abilities array
  // (regular + hidden) for gen5 wholesale. See
  // src/data/history/ability-overrides.json for the citation trail.
  const abilityOverridesFile = JSON.parse(readFileSync(ABILITY_OVERRIDES_PATH, "utf8"));
  const abilityOverridesGen5 = new Map(
    abilityOverridesFile.overrides.filter((o) => o.gen === 5).map((o) => [o.id, o.abilities])
  );

  const gen5Out = [];
  const zeroAbilitySpeciesGen5 = [];
  const droppedLateAbilitiesGen5 = [];
  const droppedLateHiddenGen5 = [];
  for (let id = 1; id <= GEN_MAX_SPECIES[5]; id++) {
    const entry = snapshots.gen5.get(id);
    const bs = entry?.baseStats;
    if (!bs) throw new Error(`gen5: missing baseStats for id ${id}`);
    const raw = rawAbilitiesAllGen5.get(id);
    let regular = raw.regular;
    let hidden = raw.hidden;

    if (GEN5_ABILITY_FIXES.has(id)) {
      regular = GEN5_ABILITY_FIXES.get(id);
    } else {
      const filtered = regular.filter((a) => {
        const genInfo = abilityGenByName.get(a);
        if (!genInfo) {
          throw new Error(`gen5: no debut generation resolved for ability "${a}" (id ${id} ${idToApiName.get(id)}) -- missing from abilityGenByName`);
        }
        return genInfo.gen <= 5;
      });
      if (filtered.length !== regular.length) {
        const dropped = regular.filter((a) => !filtered.includes(a));
        droppedLateAbilitiesGen5.push(
          `#${String(id).padStart(3, "0")} ${idToApiName.get(id)}: dropped ${JSON.stringify(dropped)} (introduced Gen ${dropped
            .map((a) => abilityGenByName.get(a)?.gen ?? "?")
            .join(", ")}), kept ${JSON.stringify(filtered)}`
        );
      }
      regular = filtered;
    }

    // Hidden abilities debut at gen 5: emit the H slot only when its
    // debut generation is <= 5 (a species whose Showdown-chain-resolved
    // "H" slot is actually a later-gen addition -- inherited via the
    // chain rollback from a mod that doesn't override abilities, per
    // the file-header note on Chandelure-style H-slot overrides -- must
    // not be surfaced yet). No hard error when a species simply has no
    // hidden ability slot at all in gen5 (common -- most species' Dream
    // World hidden ability distribution was still incomplete/absent for
    // many species even by Black 2/White 2); that's a normal outcome,
    // not a data bug.
    if (hidden) {
      const hiddenGenInfo = abilityGenByName.get(hidden);
      if (!hiddenGenInfo) {
        throw new Error(`gen5: no debut generation resolved for hidden ability "${hidden}" (id ${id} ${idToApiName.get(id)}) -- missing from abilityGenByName`);
      }
      if (hiddenGenInfo.gen > 5) {
        droppedLateHiddenGen5.push(
          `#${String(id).padStart(3, "0")} ${idToApiName.get(id)}: dropped hidden "${hidden}" (introduced Gen ${hiddenGenInfo.gen})`
        );
        hidden = undefined;
      }
    }

    let abilities = [
      ...regular.map((name) => ({ name, isHidden: false })),
      ...(hidden ? [{ name: hidden, isHidden: true }] : [])
    ];

    // The zero-ability check must run AFTER the ability-overrides.json
    // merge below, not before it -- an override entry is exactly the
    // mechanism meant to rescue a species the <=5 intro-gen filter
    // emptied out (e.g. a species whose only Gen III-era regular
    // ability was, per Bulbapedia, wrongly resolved by Showdown's
    // chain), so checking on the pre-override `regular` array would
    // make that rescue path unreachable: the throw would fire before
    // the override ever got a chance to replace `abilities`.
    if (abilityOverridesGen5.has(id)) {
      abilities = abilityOverridesGen5.get(id);
    }

    if (abilities.filter((a) => !a.isHidden).length === 0) {
      zeroAbilitySpeciesGen5.push(`#${String(id).padStart(3, "0")} ${idToApiName.get(id)}`);
    }

    gen5Out.push({
      id,
      name: idToApiName.get(id),
      stats: { hp: bs.hp, atk: bs.atk, def: bs.def, spa: bs.spa, spd: bs.spd, spe: bs.spe },
      abilities
    });
  }

  if (droppedLateAbilitiesGen5.length > 0) {
    console.log(
      `\nDropped ${droppedLateAbilitiesGen5.length} post-Gen-V regular ability slot(s):\n` +
        droppedLateAbilitiesGen5.join("\n")
    );
  }
  if (droppedLateHiddenGen5.length > 0) {
    console.log(
      `\nDropped ${droppedLateHiddenGen5.length} post-Gen-V hidden ability slot(s) (inherited via chain rollback ` +
        `from a later mod that doesn't override abilities for that species):\n` +
        droppedLateHiddenGen5.join("\n")
    );
  }
  if (zeroAbilitySpeciesGen5.length > 0) {
    throw new Error(
      `The following species have ZERO regular abilities in gen5 even AFTER the intro-gen (<=5) filter, ` +
        `GEN5_ABILITY_FIXES, and the ability-overrides.json final pass -- this needs manual curation (either a ` +
        `GEN5_ABILITY_FIXES entry or an ability-overrides.json entry, each backed by a Bulbapedia citation), not ` +
        `an automatic fix:\n` +
        zeroAbilitySpeciesGen5.join("\n")
    );
  }

  const gen5HiddenCount = gen5Out.reduce(
    (n, p) => n + p.abilities.filter((a) => a.isHidden).length,
    0
  );
  const gen5MultiHiddenOffenders = gen5Out.filter((p) => p.abilities.filter((a) => a.isHidden).length > 1);
  if (gen5MultiHiddenOffenders.length > 0) {
    throw new Error(
      `gen5: species with more than one isHidden:true ability slot (at most one hidden slot per species):\n` +
        gen5MultiHiddenOffenders.map((p) => `#${String(p.id).padStart(3, "0")} ${p.name}`).join("\n")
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
  writeOut(join(OUT_DIR, "gen1.json"), JSON.stringify(gen1Out), DRY_RUN);
  writeOut(join(OUT_DIR, "gen2.json"), JSON.stringify(gen2Out), DRY_RUN);
  // gen3.json is a pre-existing formatting outlier: at some point (most
  // likely the M8 abilities-shape migration, "gen3.json migrated
  // value-identically") it was committed pretty-printed (2-space indent)
  // with CRLF line endings, while every other file this seeder writes
  // (gen1/gen2/gen4/gen5.json, and every moves/*.json) is compact
  // (JSON.stringify with no indentation, LF-free since writeFileSync
  // never touches line endings). This was discovered while restructuring
  // this seeder for M10 Task b: a naive `git diff --stat` after a
  // same-content re-seed showed gen3.json fully rewritten (7450 lines)
  // even though every value was identical, purely from the formatting
  // mismatch. Reported per the task brief rather than silently
  // "fixed" either direction (reformatting gen3.json to compact, or
  // reformatting every other file to pretty, would both be much larger,
  // unrelated diffs) -- this one write call is special-cased to match
  // gen3.json's own committed format (pretty + CRLF) so re-seeding it
  // stays a true no-op; gen1/gen2/gen4/gen5 keep the plain compact form.
  writeOut(join(OUT_DIR, "gen3.json"), JSON.stringify(gen3Out, null, 2).replace(/\n/g, "\r\n") + "\r\n", DRY_RUN);
  writeOut(join(OUT_DIR, "gen4.json"), JSON.stringify(gen4Out), DRY_RUN);
  writeOut(join(OUT_DIR, "gen5.json"), JSON.stringify(gen5Out), DRY_RUN);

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
  const ids386 = Array.from({ length: GEN_MAX_SPECIES[3] }, (_, i) => i + 1);
  const diffFromCurrent = countDiffs(pristineCurrent, snapshots.gen3, ids386);
  const ids493 = Array.from({ length: GEN_MAX_SPECIES[4] }, (_, i) => i + 1);
  const diffFromCurrentGen4 = countDiffs(pristineCurrent, snapshots.gen3, ids493);

  console.log("\nSummary:");
  console.log(`  gen1.json: ${gen1Out.length} species`);
  console.log(`  gen2.json: ${gen2Out.length} species`);
  console.log(`  gen3.json: ${gen3Out.length} species`);
  console.log(`  gen4.json: ${gen4Out.length} species`);
  console.log(`  gen5.json: ${gen5Out.length} species`);
  console.log(`  gen5 ability slots isHidden:true: ${gen5HiddenCount}`);
  console.log(`  gen5 ability-overrides.json applied: ${abilityOverridesGen5.size} species`);
  console.log(
    `  species (of 386) whose gen3 base stats differ from current API stats: ${diffFromCurrent}`
  );
  console.log(
    `  species (of ${GEN_MAX_SPECIES[4]}) whose gen4 base stats differ from current (Showdown head) stats: ${diffFromCurrentGen4}`
  );
  console.log(
    `  gen4 ability slots isHidden:true: ${gen4HiddenCount} (must always be 0 -- Gen IV predates hidden abilities)`
  );
  console.log("Seed complete.");
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
