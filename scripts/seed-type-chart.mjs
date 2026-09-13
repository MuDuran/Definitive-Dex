// Seeds src/data/type-chart/gen{1,2,3,4}.json with the type-effectiveness
// chart (attacker -> defender -> multiplier) as it stood in each of
// Generations I-IV. Gen IV (added M9c part 2) is identical to Gen III --
// 17 types, no Fairy, no Gen VI Steel resistance changes -- seeded
// independently from the same PokeAPI reconstruction rather than copied,
// then asserted deep-equal to gen3 (see the end of main() below).
//
// PokeAPI's /type/{id} endpoint exposes `damage_relations` (the CURRENT,
// latest-generation chart) plus `past_damage_relations`, a list of
// historical snapshots each tagged with a generation name meaning "this
// damage_relations shape was in effect for all generations up to and
// including this one". To reconstruct the chart as of a target
// generation G, for each type we pick the past_damage_relations entry
// with the smallest tagged generation number that is still >= G (the
// earliest snapshot that already covers G); if no such entry exists,
// the type's relations were never revised since gen G, so the CURRENT
// damage_relations apply.
//
// Each type also carries its own `generation` (when it was introduced).
// A type is included in a target generation's roster only if its
// `generation` <= G, which is what naturally drops steel/dark for Gen 1
// and fairy for Gens 1-3. The pseudo-types "unknown", "shadow", and
// "stellar" are never real attacking/defending types and are excluded
// unconditionally.
//
// This reconstruction was spot-checked against Bulbapedia's "Type
// chart" / "Type" §Type chart / "Type/Type chart" (Generation I chart; Generations
// II-V chart) at bulbapedia.bulbagarden.net for the four documented
// Gen 1 quirks (Ghost->Psychic, Bug->Poison, Poison->Bug, Ice->Fire) and
// matched PokeAPI's past_damage_relations exactly -- see the OVERRIDES
// map below, which exists as an escape hatch but is empty because no
// disagreement was found.
//
// Run with: node scripts/seed-type-chart.mjs

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TARGET_GENS } from "./lib/gen-config.mjs";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, writeOut, handleSeedResult } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "src", "data", "type-chart");

const CONCURRENCY = 8;

const PSEUDO_TYPES = new Set(["unknown", "shadow", "stellar"]);

const GENERATION_NUMBER = {
  "generation-i": 1,
  "generation-ii": 2,
  "generation-iii": 3,
  "generation-iv": 4,
  "generation-v": 5,
  "generation-vi": 6,
  "generation-vii": 7,
  "generation-viii": 8,
  "generation-ix": 9
};

// Gen IV added no new types (Fairy debuts in Gen VI) and made no changes
// to type effectiveness (Bulbapedia's "Type" §Type chart / "Type/Type chart": the
// Generation II-V chart is a single unchanged 17x17 table) -- so gen4's
// roster size is 17, same as gens 2-3. Gen V (M10 Task c) is the same
// unchanged 17x17 table too -- Bulbapedia's page title for this chart is
// literally "Generations II-V chart", i.e. Gen V is explicitly included
// in the span with no revisions.
// Gen VI adds Fairy (18 types); the staged set also includes Gen VII (M12).
// The charts[4]!==charts[5] deep-equal throw below is deliberately NOT
// extended to gen 6 (gen 6's chart genuinely differs from gen 5's: Fairy
// plus the Steel resist changes).
const EXPECTED_ROSTER_SIZE = { 1: 15, 2: 17, 3: 17, 4: 17, 5: 17, 6: 18, 7: 18, 8: 18, 9: 18 };

// Curated overrides: {gen: {attacker: {defender: multiplier}}}. Use this
// only if PokeAPI's past_damage_relations reconstruction is ever found to
// contradict Bulbapedia's per-generation type chart (cite the page in a
// comment here). Empty: no disagreement was found -- see header comment.
const OVERRIDES = {};

async function fetchJson(url, cacheKey) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, `${cacheKey}.json`);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  if (DRY_RUN) {
    throw new DryRunNetworkNeeded(url);
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`fetch ${url} -> HTTP ${res.status}`);
  }
  const json = await res.json();
  writeFileSync(cachePath, JSON.stringify(json));
  return json;
}

async function fetchAllTypeIds() {
  const list = await fetchJson("https://pokeapi.co/api/v2/type?limit=100", "type-list");
  return list.results.map((r) => {
    const parts = r.url.split("/").filter(Boolean);
    return parts[parts.length - 1];
  });
}

async function fetchAll(ids) {
  const results = new Array(ids.length);
  let next = 0;
  async function worker() {
    while (next < ids.length) {
      const i = next++;
      results[i] = await fetchJson(`https://pokeapi.co/api/v2/type/${ids[i]}`, `type-${ids[i]}`);
    }
  }
  const workers = Array.from({ length: Math.min(CONCURRENCY, ids.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function generationNumber(genName) {
  const n = GENERATION_NUMBER[genName];
  if (n === undefined) {
    throw new Error(`unrecognized generation name "${genName}"`);
  }
  return n;
}

// Picks the damage_relations shape in effect for `type` as of gen `g`:
// the past_damage_relations entry with the smallest tagged generation
// number >= g, or the current damage_relations if every past entry (if
// any) is tagged with a generation number < g.
function relationsAsOfGen(type, g) {
  let best = null;
  let bestGen = Infinity;
  for (const past of type.past_damage_relations) {
    const genNum = generationNumber(past.generation.name);
    if (genNum >= g && genNum < bestGen) {
      best = past.damage_relations;
      bestGen = genNum;
    }
  }
  return best ?? type.damage_relations;
}

function buildChartForGen(types, g) {
  const roster = types
    .filter((t) => !PSEUDO_TYPES.has(t.name))
    .filter((t) => generationNumber(t.generation.name) <= g)
    .map((t) => t.name)
    .sort();

  if (roster.length !== EXPECTED_ROSTER_SIZE[g]) {
    throw new Error(`gen${g}: expected ${EXPECTED_ROSTER_SIZE[g]} types, found ${roster.length}: ${roster.join(", ")}`);
  }

  const rosterSet = new Set(roster);
  const chart = {};

  for (const type of types) {
    if (!rosterSet.has(type.name)) continue;

    const relations = relationsAsOfGen(type, g);
    const multipliers = {};
    for (const { name } of relations.double_damage_to) multipliers[name] = 2;
    for (const { name } of relations.half_damage_to) multipliers[name] = 0.5;
    for (const { name } of relations.no_damage_to) multipliers[name] = 0;

    const overridesForType = OVERRIDES[g]?.[type.name];
    if (overridesForType) Object.assign(multipliers, overridesForType);

    const entry = {};
    for (const defender of Object.keys(multipliers).sort()) {
      if (!rosterSet.has(defender)) continue; // e.g. fairy dropped in gens 1-3
      const mult = multipliers[defender];
      if (mult === 1) continue; // sparse: omit neutral
      if (![0, 0.5, 2].includes(mult)) {
        throw new Error(`gen${g}: ${type.name}->${defender} has unexpected multiplier ${mult}`);
      }
      entry[defender] = mult;
    }
    chart[type.name] = entry;
  }

  // Sanity guards.
  const attackerKeys = Object.keys(chart).sort();
  if (attackerKeys.length !== EXPECTED_ROSTER_SIZE[g]) {
    throw new Error(`gen${g}: expected ${EXPECTED_ROSTER_SIZE[g]} attacker keys, found ${attackerKeys.length}`);
  }
  for (const [attacker, defenders] of Object.entries(chart)) {
    for (const [defender, mult] of Object.entries(defenders)) {
      if (!rosterSet.has(defender)) {
        throw new Error(`gen${g}: ${attacker}->${defender}: defender not in roster`);
      }
      if (![0, 0.5, 2].includes(mult)) {
        throw new Error(`gen${g}: ${attacker}->${defender}: unexpected multiplier ${mult}`);
      }
    }
  }

  // Return with attacker keys sorted alphabetically.
  const sorted = {};
  for (const key of attackerKeys) sorted[key] = chart[key];
  return sorted;
}

// Write a gen{N}.json for every generation in TARGET_GENS -- the runtime
// activation switch. As of the M15-A5 flip, TARGET_GENS includes 9 (the
// STAGED_GENS superset this loop used to iterate instead is deleted), so
// gen9.json is written the same unconditional way every other
// generation's file is, same shape gen7/gen8 settled into after their
// own flips.

async function main() {
  const ids = await fetchAllTypeIds();
  console.log(`Fetching ${ids.length} types from PokeAPI (cache: ${CACHE_DIR}) ...`);
  const types = await fetchAll(ids);
  console.log("Fetch complete.");

  mkdirSync(OUT_DIR, { recursive: true });

  const charts = {};
  for (const g of TARGET_GENS) {
    const chart = buildChartForGen(types, g);
    charts[g] = chart;
    writeOut(join(OUT_DIR, `gen${g}.json`), JSON.stringify(chart), DRY_RUN);
    console.log(`gen${g}.json: ${Object.keys(chart).length} attacker types`);
  }

  if (JSON.stringify(charts[2]) !== JSON.stringify(charts[3])) {
    throw new Error("gen2 and gen3 charts differ but must be identical (17x17 chart is unchanged across Gens II-III)");
  }
  console.log("gen2 === gen3: OK");

  // Gen IV made no changes to the type chart either (Bulbapedia: the
  // Generation II-V chart is one unchanged 17x17 table) -- gen4.json is
  // seeded independently from PokeAPI's past_damage_relations above (NOT
  // copied from gen3.json), so this deep-equal assertion is a genuine
  // cross-check rather than a tautology: if PokeAPI's reconstruction ever
  // disagreed with gen3 for gen4, this would catch it.
  if (charts[4] && JSON.stringify(charts[3]) !== JSON.stringify(charts[4])) {
    throw new Error("gen3 and gen4 charts differ but must be identical (17x17 chart is unchanged across Gens II-V)");
  }
  if (charts[4]) console.log("gen3 === gen4: OK (independently seeded, deep-equal confirmed)");

  // Gen V (M10 Task c): Bulbapedia's "Type" §Type chart / "Type/Type chart" names the span
  // spanning Generations II-V as one single unchanged 17x17 table, so
  // gen5.json must deep-equal gen4.json too -- seeded independently from
  // PokeAPI's past_damage_relations above (not copied), so this is a real
  // cross-check, same reasoning as the gen3/gen4 comparison above.
  if (charts[5] && JSON.stringify(charts[4]) !== JSON.stringify(charts[5])) {
    throw new Error("gen4 and gen5 charts differ but must be identical (17x17 chart is unchanged across Gens II-V)");
  }
  if (charts[5]) console.log("gen4 === gen5: OK (independently seeded, deep-equal confirmed)");

  // Gen VII made no type-chart changes after Gen VI. Seed gen7 independently
  // and assert equality rather than copying gen6.json.
  if (charts[7] && JSON.stringify(charts[6]) !== JSON.stringify(charts[7])) {
    throw new Error("gen6 and gen7 charts differ but must be identical (Gen VII retained the Gen VI chart)");
  }
  if (charts[7]) console.log("gen6 === gen7: OK (independently seeded, deep-equal confirmed)");

  // Gen VI (M11 Task c): Fairy debuts (18 types) and Steel loses its
  // Dark/Ghost resistances -- so gen6.json must NOT deep-equal gen5.json
  // (unlike every prior gen-to-gen comparison above, which asserted
  // identity). Report the full diff over the 17 pre-existing types (any
  // cell touching Fairy is new by construction, not a "change") so it can
  // be cross-checked against Bulbapedia by hand (see
  // verify-type-chart.mjs's EXPECTED_CHART_DIFFS[6] for the curated,
  // asserted version of this same fact).
  if (charts[6]) {
    const gen5 = charts[5];
    const sharedTypes = Object.keys(gen5);
    const diffs = [];
    for (const atk of sharedTypes) {
      for (const def of sharedTypes) {
        const before = gen5[atk]?.[def] ?? 1;
        const after = charts[6][atk]?.[def] ?? 1;
        if (before !== after) diffs.push({ atk, def, before, after });
      }
    }
    console.log(`gen5 vs gen6 (excl. fairy): ${diffs.length} cell(s) differ:`);
    for (const d of diffs) {
      console.log(`  ${d.atk} -> ${d.def}: ${d.before} -> ${d.after}`);
    }
    if (diffs.length === 0) {
      throw new Error("gen6: expected at least the Steel resistance changes vs gen5, found 0 diffs");
    }
  }

  // Gen IX (M15-A2): Bulbapedia's `Type` page carries no Gen IX type-chart
  // revision (the only new type, `stellar`, is a battle-only Terastal
  // mechanic with 0 real Pokemon and is unconditionally excluded via
  // PSEUDO_TYPES above) -- gen9.json must deep-equal gen8.json exactly,
  // both roster (18 types) and every multiplier cell. Seeded
  // independently from PokeAPI's past_damage_relations above (not
  // copied), so this is a real cross-check.
  if (charts[9] && JSON.stringify(charts[8]) !== JSON.stringify(charts[9])) {
    throw new Error("gen8 and gen9 charts differ but must be identical (no Gen IX type-chart revision; stellar excluded)");
  }
  if (charts[9]) {
    console.log("gen8 === gen9: OK (independently seeded, deep-equal confirmed)");
    console.log(`gen9 roster size: ${Object.keys(charts[9]).length} (expect 18, stellar excluded)`);
    if (Object.keys(charts[9]).length !== 18) {
      throw new Error(`gen9 roster size expected 18, got ${Object.keys(charts[9]).length}`);
    }
    if ("stellar" in charts[9]) {
      throw new Error("gen9 chart must not contain stellar as an attacker key");
    }
  }

  console.log("\nSeed complete.");
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
