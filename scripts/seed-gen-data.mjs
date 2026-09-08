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
import { SHOWDOWN_SHA, SHOWDOWN_CHAIN, GEN_MAX_SPECIES, TARGET_GENS, GEN_DEX_REGIONS } from "./lib/gen-config.mjs";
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

  // Cross-validate id mapping against the curated dex JSON files, one
  // range per generation in TARGET_GENS >= 3 (gens 1-2 have no dex-region
  // table of their own: their ids 1-251 are already covered by gen 3's
  // range, since gens 1-3 share the same 1-386 dex-name pool). Each
  // range covers the ids that generation's own regional dexes ADD
  // (gen 3: 1-386, gen 4: 387-493, gen 5: 494-649), unioning every dex
  // JSON in GEN_DEX_REGIONS[gen] for names, then falling back to a live
  // PokeAPI /pokemon-species/{id} lookup for any id still missing (needed
  // for Gen IV's post-National-Dex-only legendaries; Gen III's and Gen
  // V's dex unions happen to already cover their full range).
  const idToApiName = new Map();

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

  // Gen VI (M11 Task b) is staged into this seeder WITHOUT widening
  // TARGET_GENS -- TARGET_GENS stays [1,2,3,4,5] until the M11 flip, same
  // staging shape M10 Task b used for gen 5 before ITS flip: gen6.json /
  // moves/gen6.json land now as orphaned data files (verified by their
  // own gates), but nothing in src/lib reads them yet (see
  // verify-seeders.mjs's EXPECTED_ORPHANS). STAT_ABILITY_GENS is this
  // file's own local "which gens get stats/abilities built" list,
  // decoupled from TARGET_GENS for exactly this reason -- mirrors
  // GEN_MOVE_RANGE's rationale in gen-config.mjs, which already decouples
  // the move-cap live-check gens from TARGET_GENS the same way.
  const STAT_ABILITY_GENS = [...TARGET_GENS, 6];

  for (const gen of STAT_ABILITY_GENS.filter((g) => g >= 3)) {
    // Bounds always read GEN_MAX_SPECIES, never NATIONAL_MAX: NATIONAL_MAX
    // means "the project's national-id ceiling", not "this generation's
    // own species range" (see the NATIONAL_MAX overload note above).
    const lo = gen === 3 ? 1 : GEN_MAX_SPECIES[gen - 1] + 1;
    const hi = GEN_MAX_SPECIES[gen];

    for (const region of GEN_DEX_REGIONS[gen]) {
      const list = JSON.parse(readFileSync(join(DEX_DIR, `${region}.json`), "utf8"));
      for (const p of list) {
        if (p.id < lo || p.id > hi) continue; // outside this gen's own range
        if (!idToApiName.has(p.id)) idToApiName.set(p.id, p.name);
      }
    }

    const missing = [];
    for (let id = lo; id <= hi; id++) if (!idToApiName.has(id)) missing.push(id);
    if (missing.length > 0) {
      console.log(
        `Fetching ${missing.length} gen ${gen} species name(s) from PokeAPI (not present in any ` +
          `regional dex JSON): ${missing.join(", ")}`
      );
      await pool(missing, 8, async (id) => {
        idToApiName.set(id, await fetchPokemonSpeciesName(id));
      });
    }

    const misses = [];
    for (let id = lo; id <= hi; id++) {
      const apiName = idToApiName.get(id);
      if (!apiName) {
        misses.push(`id ${id}: missing name (dex JSON union + PokeAPI fallback both failed)`);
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
      const candidateKeys = [...nameToNum.entries()].filter(([, n]) => n === id).map(([k]) => k);
      if (candidateKeys.length === 0) {
        misses.push(`id ${id} (${apiName}): no Showdown key resolves to this num`);
      } else {
        const normalized = normalizeToShowdownId(apiName);
        if (!candidateKeys.includes(normalized)) {
          // Not fatal by itself (Showdown key naming can differ slightly),
          // but surfaced for visibility.
          console.warn(
            `  note: id ${id} (${apiName}) normalized to "${normalized}" but Showdown keys are [${candidateKeys.join(", ")}]`
          );
        }
      }
    }
    if (misses.length > 0) {
      throw new Error(`Unresolved species while cross-validating gen ${gen} dex data:\n${misses.join("\n")}`);
    }
    console.log(
      `Cross-validated all ${hi - lo + 1} gen ${gen} national ids (${lo}-${hi}) against dex JSON` +
        `${missing.length > 0 ? " + PokeAPI fallback" : ""}.`
    );
  }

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
    // Gen VI (M11 Task b): snapshot the resolved map right after applying
    // the "gen6" mod step, BEFORE "gen5" is applied (CHAIN order is
    // gen8,gen7,gen6,gen5,gen4,gen3,gen2,gen1) -- same reasoning as the
    // gen5 snapshot below, one step earlier in the chain.
    if (genName === "gen6") snapshots.gen6 = cloneSnapshot();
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

  // Gen VI (M11 Task b) raw ability lists, resolved from snapshots.gen6 --
  // the real Generation VI (X/Y or ORAS-era, whichever the Showdown gen6
  // mod snapshot represents) historical state, same "hidden slot" shape
  // as gen5's above (hidden abilities stay live from gen 5 onward).
  const rawAbilitiesAllGen6 = new Map(); // id -> { regular: string[], hidden: string|undefined }
  for (let id = 1; id <= GEN_MAX_SPECIES[6]; id++) {
    const entry = snapshots.gen6.get(id);
    if (!entry?.baseStats) throw new Error(`gen6 chain: missing baseStats for id ${id}`);
    const abilitiesObj = entry.abilities ?? {};
    const regular = ["0", "1"]
      .filter((slot) => abilitiesObj[slot] !== undefined)
      .map((slot) => toHyphenatedLower(abilitiesObj[slot]));
    const hidden = abilitiesObj["H"] !== undefined ? toHyphenatedLower(abilitiesObj["H"]) : undefined;
    rawAbilitiesAllGen6.set(id, { regular, hidden });
    for (const a of regular) allAbilityNames.add(a);
    if (hidden) allAbilityNames.add(hidden);
  }

  console.log(
    `Fetching debut generation for ${allAbilityNames.size} unique ability names (gen3+gen4+gen5+gen6 range) from PokeAPI ...`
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

  // Bulbapedia-adjudicated corrections to Showdown's ability snapshots /
  // PokeAPI's past_abilities, applied as the final pass in each buildGen()
  // call below. Keyed by national id; value replaces the FULL abilities
  // array (regular + hidden) for that gen wholesale. See
  // src/data/history/ability-overrides.json for the citation trail.
  const abilityOverridesFile = JSON.parse(readFileSync(ABILITY_OVERRIDES_PATH, "utf8"));
  const abilityOverridesFor = (gen) =>
    new Map(abilityOverridesFile.overrides.filter((o) => o.gen === gen).map((o) => [o.id, o.abilities]));
  const abilityOverridesGen5 = abilityOverridesFor(5);
  const abilityOverridesGen6 = abilityOverridesFor(6);

  // Curated fixes, one Map per gen whose intro-gen ability filter could
  // leave a species with zero regular abilities despite it genuinely
  // having had one as of that generation (a case the filter itself can't
  // catch, since it only removes too-recent abilities, it can't add back
  // a wrongly-dropped one). Every entry MUST cite a Bulbapedia source in
  // a comment (see docs/DATA-SOURCES.md). All three are empty as of this
  // writing: gen3's 10 checked candidates (Jigglypuff, Wigglytuff,
  // Igglybuff, Koffing, Weezing, Wingull, Pelipper, Torkoal, Feebas,
  // Milotic) all resolved correctly by Showdown's own chain + the
  // intro-gen filter; gen4/gen5 had none reported as of their respective
  // milestones either.
  // gen6's zero-checked-candidates set (M11 Task b): empty as of this
  // writing -- no species resolved with zero regular abilities after the
  // gen6 intro-gen filter across the full 1-721 range.
  const ABILITY_FIXES = { 3: new Map(), 4: new Map(), 5: new Map(), 6: new Map() };

  // One build function drives gen1/2/3/4/5's output arrays. Each gen
  // reads baseStats from its own resolved-chain snapshot; gens 3-5 also
  // resolve+filter ability slots (hidden slots only for gen >= 5, per
  // hiddenAllowed) and apply that gen's slice of ability-overrides.json
  // (gens 3/4 currently have zero entries, so their overrides map is
  // empty and changes no output).
  function buildGen(gen, { snapshot, hasAbilities, hiddenAllowed, rawAbilities, abilityFixes, abilityOverrides, statShape }) {
    const out = [];
    const zeroAbilitySpecies = [];
    const droppedLateRegular = [];
    const droppedLateHidden = [];
    const specialMismatches = [];

    for (let id = 1; id <= GEN_MAX_SPECIES[gen]; id++) {
      const entry = snapshot.get(id);
      const bs = entry?.baseStats;
      if (!bs) throw new Error(`gen${gen}: missing baseStats for id ${id}`);
      const label = () => `#${String(id).padStart(3, "0")} ${idToApiName.get(id)}`;

      let abilities;
      if (hasAbilities) {
        const raw = rawAbilities.get(id);
        // gen3/gen4 share one raw shape (string[], no hidden slot data);
        // gen5's raw shape carries a "hidden" field too.
        let regular = Array.isArray(raw) ? raw : raw.regular;
        let hidden = Array.isArray(raw) ? undefined : raw.hidden;

        if (abilityFixes.has(id)) {
          regular = abilityFixes.get(id);
        } else {
          const filtered = regular.filter((a) => {
            const genInfo = abilityGenByName.get(a);
            if (!genInfo) throw new Error(`gen${gen}: no debut generation resolved for ability "${a}" (id ${id} ${idToApiName.get(id)})`);
            return genInfo.gen <= gen;
          });
          if (filtered.length !== regular.length) {
            const dropped = regular.filter((a) => !filtered.includes(a));
            droppedLateRegular.push(
              `${label()}: dropped ${JSON.stringify(dropped)} (introduced Gen ${dropped
                .map((a) => abilityGenByName.get(a).gen)
                .join(", ")}), kept ${JSON.stringify(filtered)}`
            );
          }
          regular = filtered;
        }

        // Hidden abilities debut at gen 5: for gen < 5 there is never a
        // resolved hidden slot to begin with (rawAbilities has no "H"
        // entry for the gen3/gen4 raw shape), and for gen >= 5 a slot
        // whose own debut gen is later than this output gen is dropped
        // (chain-rollback inheritance can leave a too-recent "H" slot in
        // an earlier gen's resolved map -- not a hard error, since most
        // species simply have no hidden slot at all pre-Gen-V).
        if (hiddenAllowed && hidden) {
          const hiddenGenInfo = abilityGenByName.get(hidden);
          if (!hiddenGenInfo) throw new Error(`gen${gen}: no debut generation resolved for hidden ability "${hidden}" (id ${id} ${idToApiName.get(id)})`);
          if (hiddenGenInfo.gen > gen) {
            droppedLateHidden.push(`${label()}: dropped hidden "${hidden}" (introduced Gen ${hiddenGenInfo.gen})`);
            hidden = undefined;
          }
        } else {
          hidden = undefined;
        }

        abilities = [
          ...regular.map((name) => ({ name, isHidden: false })),
          ...(hidden ? [{ name: hidden, isHidden: true }] : [])
        ];

        // The zero-ability check must run AFTER the ability-overrides.json
        // merge, not before it -- an override entry is exactly the
        // mechanism meant to rescue a species the intro-gen filter emptied
        // out, so checking pre-override would make that rescue path
        // unreachable.
        if (abilityOverrides?.has(id)) {
          abilities = abilityOverrides.get(id);
        }

        if (abilities.filter((a) => !a.isHidden).length === 0) {
          zeroAbilitySpecies.push(label());
        }
      }

      let stats;
      if (statShape === "five-spc") {
        if (bs.spa !== bs.spd) specialMismatches.push(`id ${id} (${idToApiName.get(id)}): spa=${bs.spa} spd=${bs.spd}`);
        stats = { hp: bs.hp, atk: bs.atk, def: bs.def, spe: bs.spe, spc: bs.spa };
      } else {
        stats = { hp: bs.hp, atk: bs.atk, def: bs.def, spa: bs.spa, spd: bs.spd, spe: bs.spe };
      }

      out.push({ id, name: idToApiName.get(id), stats, ...(hasAbilities ? { abilities } : {}) });
    }

    if (droppedLateRegular.length > 0) {
      console.log(`\nDropped ${droppedLateRegular.length} post-Gen-${gen} regular ability slot(s):\n${droppedLateRegular.join("\n")}`);
    }
    if (droppedLateHidden.length > 0) {
      console.log(
        `\nDropped ${droppedLateHidden.length} post-Gen-${gen} hidden ability slot(s) (inherited via chain rollback ` +
          `from a later mod that doesn't override abilities for that species):\n${droppedLateHidden.join("\n")}`
      );
    }
    if (zeroAbilitySpecies.length > 0) {
      throw new Error(
        `The intro-gen (<=${gen}) ability filter left the following species with ZERO regular abilities -- this ` +
          `needs manual curation (an ability-fixes or ability-overrides.json entry backed by a Bulbapedia citation), ` +
          `not an automatic fix:\n${zeroAbilitySpecies.join("\n")}`
      );
    }
    if (specialMismatches.length > 0) {
      console.warn(`WARNING: gen${gen} spa !== spd for:\n${specialMismatches.join("\n")}`);
    }

    if (hasAbilities) {
      const hiddenCount = out.reduce((n, p) => n + p.abilities.filter((a) => a.isHidden).length, 0);
      if (!hiddenAllowed && hiddenCount > 0) {
        throw new Error(
          `gen${gen}: ${hiddenCount} ability slot(s) came out isHidden:true -- hidden abilities debut in Gen V, ` +
            `every gen${gen} entry must be isHidden:false`
        );
      }
      if (hiddenAllowed) {
        const multiHiddenOffenders = out.filter((p) => p.abilities.filter((a) => a.isHidden).length > 1);
        if (multiHiddenOffenders.length > 0) {
          throw new Error(
            `gen${gen}: species with more than one isHidden:true ability slot (at most one hidden slot per species):\n` +
              multiHiddenOffenders.map((p) => `#${String(p.id).padStart(3, "0")} ${p.name}`).join("\n")
          );
        }
      }
      out.hiddenCount = hiddenCount; // stashed for the summary section below
    }

    return out;
  }

  const gen3Out = buildGen(3, {
    snapshot: snapshots.gen3,
    hasAbilities: true,
    hiddenAllowed: false,
    rawAbilities: rawGen3Abilities,
    abilityFixes: ABILITY_FIXES[3],
    abilityOverrides: abilityOverridesFor(3),
    statShape: "six"
  });
  const gen4Out = buildGen(4, {
    snapshot: snapshots.gen3,
    hasAbilities: true,
    hiddenAllowed: false,
    rawAbilities: rawAbilitiesAll,
    abilityFixes: ABILITY_FIXES[4],
    abilityOverrides: abilityOverridesFor(4),
    statShape: "six"
  });
  const gen5Out = buildGen(5, {
    snapshot: snapshots.gen5,
    hasAbilities: true,
    hiddenAllowed: true,
    rawAbilities: rawAbilitiesAllGen5,
    abilityFixes: ABILITY_FIXES[5],
    abilityOverrides: abilityOverridesFor(5),
    statShape: "six"
  });
  const gen6Out = buildGen(6, {
    snapshot: snapshots.gen6,
    hasAbilities: true,
    hiddenAllowed: true,
    rawAbilities: rawAbilitiesAllGen6,
    abilityFixes: ABILITY_FIXES[6],
    abilityOverrides: abilityOverridesFor(6),
    statShape: "six"
  });
  const gen2Out = buildGen(2, { snapshot: snapshots.gen2, hasAbilities: false, statShape: "six" });
  const gen1Out = buildGen(1, { snapshot: snapshots.gen1, hasAbilities: false, statShape: "five-spc" });

  const gen4HiddenCount = gen4Out.hiddenCount;
  const gen5HiddenCount = gen5Out.hiddenCount;
  const gen6HiddenCount = gen6Out.hiddenCount;

  mkdirSync(OUT_DIR, { recursive: true });
  writeOut(join(OUT_DIR, "gen1.json"), JSON.stringify(gen1Out), DRY_RUN);
  writeOut(join(OUT_DIR, "gen2.json"), JSON.stringify(gen2Out), DRY_RUN);
  // gen3.json used to be a formatting outlier (pretty-printed + CRLF,
  // committed that way since the M8 abilities-shape migration). As of
  // M11-0 it's written compact like every other gen file -- FORMAT ONLY,
  // values are unchanged (confirmed via a JSON-deep-equal check against
  // the pre-refactor file; see docs/HANDOFF.md M11-0 notes).
  writeOut(join(OUT_DIR, "gen3.json"), JSON.stringify(gen3Out), DRY_RUN);
  writeOut(join(OUT_DIR, "gen4.json"), JSON.stringify(gen4Out), DRY_RUN);
  writeOut(join(OUT_DIR, "gen5.json"), JSON.stringify(gen5Out), DRY_RUN);
  // gen6.json (M11 Task b) -- orphaned data file, not yet read by
  // src/lib (see the STAT_ABILITY_GENS note above); verified by
  // verify-stats.mjs / verify-abilities.mjs, flagged in
  // verify-seeders.mjs's EXPECTED_ORPHANS until the M11 flip.
  writeOut(join(OUT_DIR, "gen6.json"), JSON.stringify(gen6Out), DRY_RUN);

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
  console.log(`  gen6.json: ${gen6Out.length} species`);
  console.log(`  gen5 ability slots isHidden:true: ${gen5HiddenCount}`);
  console.log(`  gen5 ability-overrides.json applied: ${abilityOverridesGen5.size} species`);
  console.log(`  gen6 ability slots isHidden:true: ${gen6HiddenCount}`);
  console.log(`  gen6 ability-overrides.json applied: ${abilityOverridesGen6.size} species`);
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
