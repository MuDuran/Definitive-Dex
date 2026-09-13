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
import { SHOWDOWN_SHA, SHOWDOWN_CHAIN, GEN_MAX_SPECIES, GEN_DEX_REGIONS, TARGET_GENS } from "./lib/gen-config.mjs";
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
    // PokeAPI slugs drop apostrophes (e.g. Showdown's "Dragon's Maw"
    // is the PokeAPI ability "dragons-maw"), rather than turning them
    // into an extra separator.
    .replace(/[\u0027\u2019]/g, "")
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

  // Minior (#774) species-default-forme override (M12 Stage 2 fix).
  //
  // The "no baseSpecies field == the base forme for this id" heuristic
  // above is correct for every other alt-forme species in Showdown's
  // pokedex.ts (Giratina/Shaymin/Wormadam/Deoxys/etc. all keep their
  // Pokedex-default forme as the no-baseSpecies entry) -- but Minior
  // inverts it. Confirmed by reading the pinned data/pokedex.ts directly:
  // the bare `minior` entry (no baseSpecies, num 774) holds Core Form's
  // stats (hp 60 atk 100 def 60 spa 100 spd 60 spe 120), while
  // `miniormeteor` -- which DOES carry `baseSpecies: "Minior"` AND
  // `battleOnly: "Minior"` -- holds Meteor Form's stats (hp 60 atk 60
  // def 100 spa 60 spd 100 spe 60). Showdown models this the way it does
  // because Minior enters battle as Meteor Form and shatters into Core
  // Form at 50% HP (a battle-mechanics detail), but Meteor Form is the
  // species' canonical Pokedex/overworld appearance -- confirmed against
  // Bulbapedia's Minior_(Pokemon) "Base stats" section (Meteor Form
  // 60/60/100/60/100/60 total 440; Core Form 60/100/60/100/60/120 total
  // 500) and against PokeAPI's own `is_default` variety for species 774,
  // "minior-red-meteor". Abilities are identical between the two forms
  // (Shields Down only, no hidden ability either way per Bulbapedia), so
  // only baseStats needs correcting here. This only affects gen7.json --
  // Minior debuted in Generation VII and neither the "current" pokedex.ts
  // head nor mods/gen7/pokedex.ts overlay it, so there is no earlier-gen
  // chain state to reconcile.
  {
    const meteorBody = currentEntries.get("miniormeteor");
    const meteorStats = meteorBody ? extractBaseStats(meteorBody) : undefined;
    if (!meteorStats) {
      throw new Error("Minior override: could not find/extract miniormeteor baseStats from Showdown's current pokedex.ts");
    }
    const current = resolved.get(774);
    if (!current) {
      throw new Error("Minior override: id 774 missing from resolved map before override could be applied");
    }
    resolved.set(774, { baseStats: meteorStats, abilities: current.abilities });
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

  // TARGET_GENS drives this loop. M15-A5 flip note: this used to read a
  // STAGED_GENS superset (TARGET_GENS + 9) so gen 9's species names could
  // be cross-validated against paldea/kitakami/blueberry ahead of the
  // runtime flip -- TARGET_GENS itself now includes 9 (STAGED_GENS was
  // deleted at the flip), so this loop needs no special-casing any more:
  // gen 9 is validated the same way every other generation always was.
  for (const gen of TARGET_GENS.filter((g) => g >= 3)) {
    // Bounds always read GEN_MAX_SPECIES, never NATIONAL_MAX: NATIONAL_MAX
    // means "the project's national-id ceiling", not "this generation's
    // own species range" (see the NATIONAL_MAX overload note above).
    const lo = gen === 3 ? 1 : GEN_MAX_SPECIES[gen - 1] + 1;
    const hi = GEN_MAX_SPECIES[gen];

    // GEN_DEX_REGIONS[9] lists all five Gen IX region dexes (SV's three
    // plus Z-A's lumiose-city/hyperspace), but the latter two don't exist
    // yet -- Z-A dex seeding is M15-B1, out of this task's scope. Only
    // read region files that actually exist on disk; the PokeAPI fallback
    // below covers the rest (in practice: nothing, since paldea +
    // kitakami + blueberry already union-cover all of 906-1025, confirmed
    // by the "missing" check below reporting 0 for gen 9).
    for (const region of GEN_DEX_REGIONS[gen]) {
      const regionPath = join(DEX_DIR, `${region}.json`);
      if (!existsSync(regionPath)) continue;
      const list = JSON.parse(readFileSync(regionPath, "utf8"));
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

  // Root-cause fix (M12 Stage 2), Tapu Koko/Lele/Bulu/Fini's missing
  // Telepathy hidden ability in gen7.json.
  //
  // A mod entry's `abilities: {...}` object is, by design, a wholesale
  // replacement of the whole nested object -- this matches Pokemon
  // Showdown's OWN mod-loading semantics (confirmed by reading
  // sim/dex.ts's `childTypedData[entryId] = { ...parentTypedData[entryId],
  // ...childTypedData[entryId] }`, a SHALLOW top-level merge), and this
  // project relies on that: a redeclared `abilities` field legitimately
  // encodes a real historical fact, such as Pelipper only gaining its
  // second regular slot (Drizzle) in Generation VII (verified live:
  // mods/gen6/pokedex.ts explicitly declares `abilities: { 0: "Keen Eye",
  // H: "Rain Dish" }` for pelipper, no slot 1 -- Bulbapedia's Pelipper
  // page confirms "Keen Eye or Drizzle [Gen VII+]"), or Roggenrola/
  // Vanillite-line/Koffing-line/Plusle/Minun/Duskull-line/Starly/
  // Ferrothorn/Kecleon's various documented Gen VI/VII/VIII hidden- and
  // regular-ability additions (all independently confirmed against
  // Bulbapedia while investigating this fix -- see this milestone's
  // report). A blind per-slot merge across every `mods/genN/pokedex.ts`
  // entry would silently resurrect every one of those too early and is
  // NOT applied here.
  //
  // The one case that genuinely is a bug, not a documented history, is a
  // species whose Pokedex debut generation IS the generation an
  // `inherit: true` mod entry patches, because there is no earlier
  // "didn't have it yet" state such an entry could legitimately be
  // asserting. Verified live against the pinned commit's
  // mods/gen7/pokedex.ts: tapukoko/tapulele/tapubulu/tapufini (national
  // ids 785-788, all Gen VII debuts, i.e. > GEN_MAX_SPECIES[6]) have
  // `{ inherit: true, abilities: { 0: "<surge ability>" } }` entries --
  // a no-op restatement of the SAME slot-0 value the head pokedex.ts
  // already carries -- with no H slot, even though every Tapu's Hidden
  // Ability (Telepathy) is confirmed on its own Bulbapedia page with NO
  // generation-later marker (i.e. present since debut, Sun/Moon Island
  // Scan). A scan of every `inherit: true` + partial-`abilities` entry
  // across the full mods/{gen4,gen5,gen6,gen7,gen8}/pokedex.ts chain,
  // cross-referenced against national ids 722-809 (Gen VII's own species
  // range), found no other Gen-VII-debut species with this shape --
  // these four Tapus are the only ones affected in that range. (Pre-
  // existing species with a similar-shaped mod entry, e.g. Koffing/
  // Weezing losing "H" in the SAME gen7 mod file, are NOT touched by
  // this fix -- restoring their hidden slot at gen7 would be wrong,
  // since Bulbapedia confirms Koffing/Weezing's Stench is Gen VIII+, not
  // pre-existing; see this milestone's report for the full investigation
  // trail, including the false leads ruled out along the way.)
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
      const abilitiesPatch = extractAbilities(body);
      if (!isInherit) {
        // Wholly new definition (no `inherit: true`) -- a full
        // replacement is correct here, since this is a genuinely
        // different data entry, not a partial historical patch.
        resolved.set(num, {
          baseStats: baseStats ?? current.baseStats,
          abilities: abilitiesPatch ?? current.abilities
        });
        continue;
      }
      // `inherit: true`: full replace in general (see header comment --
      // matches real Showdown semantics and preserves every documented
      // historical ability-addition case). The single narrow exception:
      // a Gen VII mod entry for a Gen-VII-DEBUT species (num >
      // GEN_MAX_SPECIES[6]) that omits the "H" slot inherits it from the
      // current/head state instead -- see header comment for why this is
      // the only safe generalization.
      let abilities = abilitiesPatch ?? current.abilities;
      const isGen7DebutSpecies = genName === "gen7" && num > GEN_MAX_SPECIES[6];
      if (isGen7DebutSpecies && abilitiesPatch && abilitiesPatch.H === undefined && current.abilities?.H !== undefined) {
        abilities = { ...abilitiesPatch, H: current.abilities.H };
      }
      resolved.set(num, {
        baseStats: baseStats ?? current.baseStats,
        abilities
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

  // M15-0: the Gen IX ("head") snapshot IS `resolved` right now, before
  // any CHAIN mod is applied -- confirmed live 2026-09-12 (GitHub contents
  // at the pinned SHOWDOWN_SHA): there is no mods/gen9 directory, so
  // data/pokedex.ts (already fetched above as `currentText`/`currentEntries`,
  // unconditionally, for every prior generation's rollback chain too) IS
  // the Gen IX layer. No new fetch, no new SHOWDOWN_CHAIN entry needed --
  // adding a literal "head"/"gen9" string to CHAIN would only cause a
  // 404 against the nonexistent mods/head/pokedex.ts or mods/gen9/pokedex.ts
  // (tolerated, but pointless). Captured here, not written: gen9.json
  // seeding is M15-A2's job, gated by TARGET_GENS (still [1..8]) the same
  // way gen1..gen8 already are via the hardcoded writeOut calls below --
  // this snapshot is computed for M15-A2 to consume later and is not
  // referenced by any write path today.
  snapshots.gen9 = cloneSnapshot();

  for (const genName of CHAIN) {
    applyMod(genName);
    // Gen VIII snapshot: the state immediately after the gen8 rollback
    // from the current (Gen IX) Showdown head.
    if (genName === "gen8") snapshots.gen8 = cloneSnapshot();
    // Gen VII (M12 Stage 1): snapshot the resolved map immediately after
    // the "gen7" mod step, before any older-generation rollback is applied.
    if (genName === "gen7") snapshots.gen7 = cloneSnapshot();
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

  // Gen VII (M12 Stage 1) raw ability lists, resolved from snapshots.gen7.
  // This is a staged output: it is deliberately not imported by runtime
  // game mappings until a later activation milestone.
  const rawAbilitiesAllGen7 = new Map(); // id -> { regular: string[], hidden: string|undefined }
  for (let id = 1; id <= GEN_MAX_SPECIES[7]; id++) {
    const entry = snapshots.gen7.get(id);
    if (!entry?.baseStats) throw new Error(`gen7 chain: missing baseStats for id ${id}`);
    const abilitiesObj = entry.abilities ?? {};
    const regular = ["0", "1"]
      .filter((slot) => abilitiesObj[slot] !== undefined)
      .map((slot) => toHyphenatedLower(abilitiesObj[slot]));
    const hidden = abilitiesObj["H"] !== undefined ? toHyphenatedLower(abilitiesObj["H"]) : undefined;
    rawAbilitiesAllGen7.set(id, { regular, hidden });
    for (const a of regular) allAbilityNames.add(a);
    if (hidden) allAbilityNames.add(hidden);
  }

  // Gen VIII raw ability lists, resolved from the snapshot taken after
  // the gen8 Showdown overlay. These cover the complete 1-905 national
  // range, including Hisui species that remain available for later M14
  // consumers even though Sword/Shield availability prunes them at
  // runtime.
  const rawAbilitiesAllGen8 = new Map(); // id -> { regular: string[], hidden: string|undefined }
  for (let id = 1; id <= GEN_MAX_SPECIES[8]; id++) {
    const entry = snapshots.gen8.get(id);
    if (!entry?.baseStats) throw new Error(`gen8 chain: missing baseStats for id ${id}`);
    const abilitiesObj = entry.abilities ?? {};
    const regular = ["0", "1"]
      .filter((slot) => abilitiesObj[slot] !== undefined)
      .map((slot) => toHyphenatedLower(abilitiesObj[slot]));
    const hidden = abilitiesObj["H"] !== undefined ? toHyphenatedLower(abilitiesObj["H"]) : undefined;
    rawAbilitiesAllGen8.set(id, { regular, hidden });
    for (const a of regular) allAbilityNames.add(a);
    if (hidden) allAbilityNames.add(hidden);
  }

  // Gen IX (M15-A2) raw ability lists, resolved from snapshots.gen9 (the
  // Showdown HEAD layer, captured before any CHAIN mod is applied -- see
  // the snapshots.gen9 comment above). Covers the complete 1-1025
  // national range: unlike gen7/gen8's staged-then-flipped shape, gen9's
  // abilities are the CURRENT Showdown state for every species, since
  // there is no later generation's mod to roll back from.
  const rawAbilitiesAllGen9 = new Map();
  for (let id = 1; id <= GEN_MAX_SPECIES[9]; id++) {
    const entry = snapshots.gen9.get(id);
    if (!entry?.baseStats) throw new Error(`gen9 chain: missing baseStats for id ${id}`);
    const abilitiesObj = entry.abilities ?? {};
    const regular = ["0", "1"]
      .filter((slot) => abilitiesObj[slot] !== undefined)
      .map((slot) => toHyphenatedLower(abilitiesObj[slot]));
    const hidden = abilitiesObj["H"] !== undefined ? toHyphenatedLower(abilitiesObj["H"]) : undefined;
    rawAbilitiesAllGen9.set(id, { regular, hidden });
    for (const a of regular) allAbilityNames.add(a);
    if (hidden) allAbilityNames.add(hidden);
  }

  console.log(
    `Fetching debut generation for ${allAbilityNames.size} unique ability names (gen3-gen9 range) from PokeAPI ...`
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
  const abilityOverridesGen7 = abilityOverridesFor(7);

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
  const ABILITY_FIXES = {
    3: new Map(),
    4: new Map(),
    5: new Map(),
    6: new Map(),
    7: new Map(),
    8: new Map(),
    // gen9 (M15-A2): 0 checked candidates as of this writing -- no
    // species resolved with zero regular abilities after the debut-gen
    // filter across the full 1-1025 range (the filter is a structural
    // no-op for gen 9 anyway, since no ability has a debut gen > 9).
    9: new Map()
  };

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
  const gen7Out = buildGen(7, {
    snapshot: snapshots.gen7,
    hasAbilities: true,
    hiddenAllowed: true,
    rawAbilities: rawAbilitiesAllGen7,
    abilityFixes: ABILITY_FIXES[7],
    abilityOverrides: abilityOverridesFor(7),
    statShape: "six"
  });
  const gen8Out = buildGen(8, {
    snapshot: snapshots.gen8,
    hasAbilities: true,
    hiddenAllowed: true,
    rawAbilities: rawAbilitiesAllGen8,
    abilityFixes: ABILITY_FIXES[8],
    abilityOverrides: abilityOverridesFor(8),
    statShape: "six"
  });
  const gen2Out = buildGen(2, { snapshot: snapshots.gen2, hasAbilities: false, statShape: "six" });
  const gen1Out = buildGen(1, { snapshot: snapshots.gen1, hasAbilities: false, statShape: "five-spc" });

  // Gen IX: TARGET_GENS-gated. M15-A5 flip note: TARGET_GENS now
  // includes 9 (the STAGED_GENS staging superset this used to read is
  // deleted), so this condition is true for real -- gen9.json is a live,
  // runtime-flipped generation's data now, not a staged-ahead-of-the-flip
  // one (same shape gen7/gen8 settled into after M12/M13's own flips).
  const gen9Out = TARGET_GENS.includes(9)
    ? buildGen(9, {
        snapshot: snapshots.gen9,
        hasAbilities: true,
        hiddenAllowed: true,
        rawAbilities: rawAbilitiesAllGen9,
        abilityFixes: ABILITY_FIXES[9],
        abilityOverrides: abilityOverridesFor(9),
        statShape: "six"
      })
    : null;

  const gen4HiddenCount = gen4Out.hiddenCount;
  const gen5HiddenCount = gen5Out.hiddenCount;
  const gen6HiddenCount = gen6Out.hiddenCount;
  const gen7HiddenCount = gen7Out.hiddenCount;
  const gen8HiddenCount = gen8Out.hiddenCount;
  const gen9HiddenCount = gen9Out?.hiddenCount;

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
  // gen6.json (M11) -- read by src/lib/gen-data.ts; verified by
  // verify-stats.mjs / verify-abilities.mjs.
  writeOut(join(OUT_DIR, "gen6.json"), JSON.stringify(gen6Out), DRY_RUN);
  writeOut(join(OUT_DIR, "gen7.json"), JSON.stringify(gen7Out), DRY_RUN);
  writeOut(join(OUT_DIR, "gen8.json"), JSON.stringify(gen8Out), DRY_RUN);
  // gen9.json (M15-A2) -- staged ahead of the M15-A5 flip, read by no
  // runtime consumer yet (src/lib/gen-data.ts's Record gains a 9 key
  // behind the StagedGeneration alias in this same task, but
  // statsForGen/abilitiesForGen's own parameter type stays Generation
  // until the flip).
  if (gen9Out) writeOut(join(OUT_DIR, "gen9.json"), JSON.stringify(gen9Out), DRY_RUN);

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
  console.log(`  gen7.json: ${gen7Out.length} species`);
  console.log(`  gen8.json: ${gen8Out.length} species`);
  if (gen9Out) console.log(`  gen9.json: ${gen9Out.length} species`);
  console.log(`  gen5 ability slots isHidden:true: ${gen5HiddenCount}`);
  console.log(`  gen5 ability-overrides.json applied: ${abilityOverridesGen5.size} species`);
  console.log(`  gen6 ability slots isHidden:true: ${gen6HiddenCount}`);
  console.log(`  gen6 ability-overrides.json applied: ${abilityOverridesGen6.size} species`);
  console.log(`  gen7 ability slots isHidden:true: ${gen7HiddenCount}`);
  console.log(`  gen7 ability-overrides.json applied: ${abilityOverridesGen7.size} species`);
  console.log(`  gen8 ability slots isHidden:true: ${gen8HiddenCount}`);
  console.log(`  gen8 ability-overrides.json applied: ${abilityOverridesFor(8).size} species`);
  if (gen9Out) {
    console.log(`  gen9 ability slots isHidden:true: ${gen9HiddenCount}`);
    console.log(`  gen9 ability-overrides.json applied: ${abilityOverridesFor(9).size} species`);
  }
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
