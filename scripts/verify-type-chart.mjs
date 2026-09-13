// QA gate for the curated type-effectiveness charts (src/data/type-chart/*.json).
//
// M15-A5 flip note: live-verified 2026-09-12 against PokeAPI /type/stellar
// -- Stellar (id 19) is Gen IX's only new type and has 0 Pokemon and (per
// the M15 plan) no effectiveness role in the regular chart, so Gen IX's
// chart is the SAME 18-type roster as Gen VI-VIII, with "stellar"
// explicitly excluded. TARGET_GENS now includes 9 and
// src/data/type-chart/gen9.json is seeded, live data -- the generic
// "gens beyond 5: differs exactly on the cited whitelist, else deep-equal
// the previous gen" loop further down this file (which iterates
// TARGET_GENS) covers gen 9 the same way it covers every other
// generation, with EXPECTED_CHART_DIFFS having no entry for gen 9 (i.e.
// asserting gen9 deep-equals gen8) -- no bespoke gen-9 assertion was
// needed here.
//
// No network calls. Mirrors the structure of scripts/verify-tms.mjs and
// scripts/verify-moves.mjs:
//
//   1. Structural checks: each gen's attacker-key roster matches the
//      exact expected type-name set (15 for Gen 1, 17 for Gens 2-4, no
//      "fairy" anywhere since it doesn't exist until Gen 6), every
//      multiplier is one of {0, 0.5, 2} (sparse: neutral 1x is omitted),
//      every defender key is itself a member of that gen's roster,
//      gen2.json deep-equals gen3.json, and gen4.json deep-equals
//      gen3.json (the chart is unchanged across Gens II-V; gen4.json is
//      independently seeded from PokeAPI, not copied, so this is a real
//      cross-check).
//
//   2. Hard assertions transcribed from Bulbapedia "Type chart" / "List
//      of type charts" (Generation I chart; Generations II-V chart),
//      bulbapedia.bulbagarden.net -- independent of PokeAPI, which is
//      what seeded these files (see scripts/seed-type-chart.mjs).
//      Includes the four documented Gen 1 quirks and their Gen 2
//      corrections, plus classics shared by all of Gens 2-4's charts,
//      plus a Gen IV-specific block re-transcribed independently (added
//      M9c part 2).
//
//   3. Resolver-facing invariant: every type used by
//      src/data/moves/gen{N}.json appears in that gen's type-chart
//      roster. The pseudo-type "unknown" is excluded from this check --
//      Curse is canonically ???-type in Gens II-IV (Bulbapedia "Curse
//      (move)") and was never a real attacking/defending type, so it
//      has no place in the type chart itself.
//
// Run with: node scripts/verify-type-chart.mjs

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TARGET_GENS } from "./lib/gen-config.mjs";

// TARGET_GENS (now [1..9] as of the M15-A5 flip) drives every
// structural/invariant loop below, including the Gen VIII Sword/Shield
// chart (which intentionally matches Gen VII) and Gen IX's chart (which
// intentionally matches Gen VIII).

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHART_DIR = join(__dirname, "..", "src", "data", "type-chart");
const MOVES_DIR = join(__dirname, "..", "src", "data", "moves");

function tryLoadChart(gen) {
  try {
    return JSON.parse(readFileSync(join(CHART_DIR, `gen${gen}.json`), "utf8"));
  } catch (err) {
    return { __error: err.message };
  }
}

function loadMoves(gen) {
  return JSON.parse(readFileSync(join(MOVES_DIR, `gen${gen}.json`), "utf8"));
}

let failures = 0;
const report = [];

function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

const GEN1_TYPES = [
  "bug", "dragon", "electric", "fighting", "fire", "flying", "ghost",
  "grass", "ground", "ice", "normal", "poison", "psychic", "rock", "water"
].sort();

const GEN23_TYPES = [...GEN1_TYPES, "dark", "steel"].sort();

// Gen IV added no new types (Fairy debuts in Gen VI) -- same 17-type
// roster as Gens II-III (Bulbapedia "Type" §Type chart / "Type/Type chart": the
// Generation II-V chart is one unchanged 17x17 table). Gen V (M10 Task
// c) is explicitly part of that same "Generations II-V" span, so it
// shares the identical 17-type roster too.
const EXPECTED_ROSTER = {
  1: GEN1_TYPES,
  2: GEN23_TYPES,
  3: GEN23_TYPES,
  4: GEN23_TYPES,
  5: GEN23_TYPES,
  // Gen VI adds Fairy (18 types).
  6: [...GEN23_TYPES, "fairy"].sort()
};
// Gen VII (M12 Stage): identical 18-type roster to Gen VI (Bulbapedia's
// "Type"/"Type chart" and "Type/Type chart" pages give one unchanged
// 18x18 table from Generation VI onward -- no new type or roster change
// at Gen VII).
EXPECTED_ROSTER[7] = EXPECTED_ROSTER[6];
// Gen VIII keeps the same 18-type effectiveness chart as Gen VI/VII.
EXPECTED_ROSTER[8] = EXPECTED_ROSTER[7];
// Gen IX (M15-A2): no Gen IX type-chart revision (Bulbapedia's "Type"
// page carries no Gen IX section/prose changing any cell); "stellar"
// (PokeAPI type 19, Terastal-only, 0 Pokemon) is unconditionally excluded
// -- same 18-type roster as Gen VI-VIII.
EXPECTED_ROSTER[9] = EXPECTED_ROSTER[8];

// Known Bulbapedia-cited (gen, attacker, defender) cells where gen N's
// chart differs from gen N-1's, used by the generic "differs exactly on
// this whitelist" check below in place of a plain deep-equal once a gen
// has an entry here. Cells whose attacker or defender is a type that's
// new in gen N (e.g. every Fairy row/column for gen 6) are excluded from
// the "no other cell may differ" side of that check, since a brand new
// type obviously can't have existed in gen N-1's chart to compare against.
//
// gen 6 (X/Y, M11 Task c): only the two non-Fairy Steel changes belong
// here -- Steel loses its Dark and Ghost resistances (both go from x0.5
// to x1), confirmed by an independent re-seed diff against gen5.json
// (see seed-type-chart.mjs's own gen5-vs-gen6 diff report, which found
// exactly these two cells and no others). Every Fairy row/column cell is
// excluded from this whitelist by construction (fairy is a brand-new
// type in gen 6, so assertChartDiffs's newTypesInGen exclusion already
// skips every cell touching it) -- the full Fairy fact set is instead
// hard-asserted directly below (source #2), transcribed from
// Bulbapedia's "Type chart" / "Type" §Type chart / "Type/Type chart" Generation VI-onward
// table.
// CORRECTION (M11 Task c): the two cells below were previously recorded
// backwards -- { atk: "steel", def: "dark" } / { atk: "steel", def:
// "ghost" } -- which isn't even a real cell change (steel's own
// attacking row never included dark or ghost as a defender in any gen;
// "Steel loses its Dark/Ghost resistances" means STEEL AS DEFENDER
// resists Dark/Ghost LESS, i.e. the attacker/defender pair is
// (dark, steel) and (ghost, steel), not (steel, dark) / (steel, ghost)).
// Caught by running the real seeder (scripts/seed-type-chart.mjs's
// independent gen5-vs-gen6 diff report) and cross-checked against
// gen5.json directly: dark->steel and ghost->steel are both 0.5 through
// gen 5, and steel->dark / steel->ghost were never populated cells at
// all (1x neutral, sparsely omitted) in any generation's chart. Fixed
// to the correct orientation.
const EXPECTED_CHART_DIFFS = {
  6: [
    { atk: "dark", def: "steel", mult: 1 }, // was 0.5 in gen 2-5
    { atk: "ghost", def: "steel", mult: 1 } // was 0.5 in gen 2-5
  ]
};

// Generic "differs exactly on the cited whitelist" check: asserts every
// (attacker, defender) cell present in BOTH gen N-1 and gen N's rosters
// (i.e. excluding any cell touching a type that's new in gen N) is either
// unchanged, or listed in EXPECTED_CHART_DIFFS[gen] with the exact new
// multiplier that genuinely differs from gen N-1's multiplier for that
// cell -- and that every listed diff cell was actually compared (both its
// types are members of gen N-1's roster) and really did change.
function assertChartDiffs(gen, prevChart, chart, diffs) {
  const newTypesInGen = new Set(EXPECTED_ROSTER[gen].filter((t) => !EXPECTED_ROSTER[gen - 1].includes(t)));
  const diffMap = new Map(diffs.map((d) => [`${d.atk}->${d.def}`, d.mult]));
  const unexpected = [];
  const seenDiffKeys = new Set();

  for (const attacker of EXPECTED_ROSTER[gen - 1]) {
    if (newTypesInGen.has(attacker)) continue;
    for (const defender of EXPECTED_ROSTER[gen - 1]) {
      if (newTypesInGen.has(defender)) continue;
      const prevMult = get(prevChart, attacker, defender);
      const curMult = get(chart, attacker, defender);
      const key = `${attacker}->${defender}`;
      if (diffMap.has(key)) {
        seenDiffKeys.add(key);
        if (curMult !== diffMap.get(key)) {
          unexpected.push(`${key}: expected whitelisted mult ${diffMap.get(key)}, got ${curMult}`);
        } else if (prevMult === diffMap.get(key)) {
          unexpected.push(`${key}: listed as a diff but gen${gen - 1} already had this multiplier`);
        }
      } else if (prevMult !== curMult) {
        unexpected.push(`${key}: gen${gen - 1}=${prevMult} gen${gen}=${curMult} (not in EXPECTED_CHART_DIFFS[${gen}])`);
      }
    }
  }
  const missingDiffs = [...diffMap.keys()].filter((k) => !seenDiffKeys.has(k));
  check(
    `gen${gen} vs gen${gen - 1}: differs exactly on the ${diffs.length}-cell EXPECTED_CHART_DIFFS[${gen}] whitelist`,
    unexpected.length === 0 && missingDiffs.length === 0,
    [...unexpected, ...missingDiffs.map((k) => `${k}: listed as a diff but that cell was never compared (typo'd type name?)`)].join("; ")
  );
}

// ---------------------------------------------------------------------
// 1. Structural checks (all 5 files)
// ---------------------------------------------------------------------

const chartByGen = new Map();

for (const gen of TARGET_GENS) {
  const loaded = tryLoadChart(gen);
  if (loaded && loaded.__error) {
    check(`gen${gen} loads as valid JSON`, false, loaded.__error);
    chartByGen.set(gen, null);
    continue;
  }
  const chart = loaded;
  chartByGen.set(gen, chart);

  const attackers = Object.keys(chart).sort();
  const expected = EXPECTED_ROSTER[gen];
  check(
    `gen${gen} attacker roster == expected ${expected.length}-type set`,
    deepEqual(attackers, expected),
    `got ${JSON.stringify(attackers)}`
  );

  if (!EXPECTED_ROSTER[gen].includes("fairy")) {
    check(`gen${gen} has no "fairy" type`, !attackers.includes("fairy") && !Object.values(chart).some((row) => "fairy" in row));
  } else {
    const fairyAsDefender = Object.values(chart).some((row) => "fairy" in row);
    check(`gen${gen} has "fairy" as an attacker`, attackers.includes("fairy"));
    check(`gen${gen} has "fairy" as a defender in at least one row`, fairyAsDefender);
  }

  const rosterSet = new Set(expected);
  let allMultipliersValid = true;
  let allDefendersInRoster = true;
  const badMultipliers = [];
  const badDefenders = [];
  for (const [attacker, row] of Object.entries(chart)) {
    for (const [defender, mult] of Object.entries(row)) {
      if (![0, 0.5, 2].includes(mult)) {
        allMultipliersValid = false;
        badMultipliers.push(`${attacker}->${defender}=${mult}`);
      }
      if (!rosterSet.has(defender)) {
        allDefendersInRoster = false;
        badDefenders.push(`${attacker}->${defender}`);
      }
    }
  }
  check(`gen${gen} all multipliers in {0, 0.5, 2}`, allMultipliersValid, badMultipliers.join(", "));
  check(`gen${gen} all defender keys within gen${gen} roster`, allDefendersInRoster, badDefenders.join(", "));
}

if (chartByGen.get(2) && chartByGen.get(3)) {
  check("gen2 === gen3 (deep equal)", deepEqual(chartByGen.get(2), chartByGen.get(3)));
}

// gen4 is independently seeded from PokeAPI (scripts/seed-type-chart.mjs),
// NOT copied from gen3.json -- this is a genuine cross-check, not a
// tautology: it would catch a real disagreement if PokeAPI's Gen IV
// reconstruction ever diverged from Gen III's.
if (chartByGen.get(3) && chartByGen.get(4)) {
  check("gen3 === gen4 (deep equal, independently seeded)", deepEqual(chartByGen.get(3), chartByGen.get(4)));
}

// gen5 is likewise independently seeded (M10 Task c) and must deep-equal
// gen4 -- Bulbapedia's "Generations II-V chart" explicitly spans through
// Gen V with no revisions.
if (chartByGen.get(4) && chartByGen.get(5)) {
  check("gen4 === gen5 (deep equal, independently seeded)", deepEqual(chartByGen.get(4), chartByGen.get(5)));
}

// Gens beyond 5: use the "differs exactly on the cited whitelist" check
// when EXPECTED_CHART_DIFFS has an entry for that gen, otherwise fall back
// to the same plain deep-equal used for gens 2-5 above. Driven by
// TARGET_GENS, so every generation gets this check for free the moment
// it's added there -- gen 9 included, since the M15-A5 flip.
for (const gen of TARGET_GENS.filter((g) => g > 5)) {
  const prevChart = chartByGen.get(gen - 1);
  const chart = chartByGen.get(gen);
  if (!prevChart || !chart) continue;
  if (EXPECTED_CHART_DIFFS[gen]) {
    assertChartDiffs(gen, prevChart, chart, EXPECTED_CHART_DIFFS[gen]);
  } else {
    check(`gen${gen - 1} === gen${gen} (deep equal)`, deepEqual(prevChart, chart));
  }
}

// Gen VII (M12 Stage): explicit, named deep-equal assertion in ADDITION
// to the generic loop above (which already produces "gen6 === gen7 (deep
// equal)" via the no-EXPECTED_CHART_DIFFS[7] fallback) -- per this task's
// instruction to assert the gen6/gen7 identity explicitly rather than
// rely solely on the generic re-run. Confirmed independently: gen7.json
// was seeded separately from gen6.json (not copied), so this is a real
// cross-check, same reasoning as the gen3/gen4/gen5 deep-equal checks
// above.
if (chartByGen.get(6) && chartByGen.get(7)) {
  check(
    "gen6 === gen7 (deep equal, explicit -- Gen VII's type chart is unchanged from Gen VI, both 18 types)",
    deepEqual(chartByGen.get(6), chartByGen.get(7))
  );
}

// ---------------------------------------------------------------------
// 2. Hard assertions (Bulbapedia-transcribed)
// ---------------------------------------------------------------------

function get(chart, attacker, defender) {
  return chart?.[attacker]?.[defender] ?? 1;
}

const HARD = [
  // --- Gen 1 quirks (unique to Generation I) ---
  { gen: 1, atk: "ghost", def: "psychic", mult: 0 }, // famous Gen 1 bug
  { gen: 1, atk: "bug", def: "poison", mult: 2 },
  { gen: 1, atk: "poison", def: "bug", mult: 2 },
  { gen: 1, atk: "ice", def: "fire", mult: 1 },

  // --- Gen 2 corrections of the above ---
  { gen: 2, atk: "ghost", def: "psychic", mult: 2 },
  { gen: 2, atk: "bug", def: "poison", mult: 0.5 },
  { gen: 2, atk: "poison", def: "bug", mult: 1 },
  { gen: 2, atk: "ice", def: "fire", mult: 0.5 },

  // --- Classics shared by both Gen 1 and Gen 2/3 charts ---
  { gen: 1, atk: "fire", def: "grass", mult: 2 },
  { gen: 2, atk: "fire", def: "grass", mult: 2 },
  { gen: 1, atk: "water", def: "fire", mult: 2 },
  { gen: 2, atk: "water", def: "fire", mult: 2 },
  { gen: 1, atk: "electric", def: "ground", mult: 0 },
  { gen: 2, atk: "electric", def: "ground", mult: 0 },
  { gen: 1, atk: "ground", def: "flying", mult: 0 },
  { gen: 2, atk: "ground", def: "flying", mult: 0 },
  { gen: 1, atk: "fighting", def: "ghost", mult: 0 },
  { gen: 2, atk: "fighting", def: "ghost", mult: 0 },
  { gen: 1, atk: "normal", def: "ghost", mult: 0 },
  { gen: 2, atk: "normal", def: "ghost", mult: 0 },
  { gen: 1, atk: "water", def: "grass", mult: 0.5 },
  { gen: 2, atk: "water", def: "grass", mult: 0.5 },
  { gen: 1, atk: "grass", def: "water", mult: 2 },
  { gen: 2, atk: "grass", def: "water", mult: 2 },
  { gen: 1, atk: "electric", def: "water", mult: 2 },
  { gen: 2, atk: "electric", def: "water", mult: 2 },
  { gen: 1, atk: "ice", def: "dragon", mult: 2 },
  { gen: 2, atk: "ice", def: "dragon", mult: 2 },
  { gen: 1, atk: "rock", def: "fire", mult: 2 },
  { gen: 2, atk: "rock", def: "fire", mult: 2 },
  { gen: 1, atk: "ground", def: "electric", mult: 2 },
  { gen: 2, atk: "ground", def: "electric", mult: 2 },
  { gen: 1, atk: "fighting", def: "normal", mult: 2 },
  { gen: 2, atk: "fighting", def: "normal", mult: 2 },
  { gen: 1, atk: "psychic", def: "fighting", mult: 2 },
  { gen: 2, atk: "psychic", def: "fighting", mult: 2 },
  { gen: 1, atk: "bug", def: "grass", mult: 2 },
  { gen: 2, atk: "bug", def: "grass", mult: 2 },
  { gen: 1, atk: "dragon", def: "dragon", mult: 2 },
  { gen: 2, atk: "dragon", def: "dragon", mult: 2 },
  { gen: 1, atk: "normal", def: "rock", mult: 0.5 },
  { gen: 2, atk: "normal", def: "rock", mult: 0.5 },

  // --- Gen 2/3-only (dark/steel additions) ---
  { gen: 2, atk: "psychic", def: "dark", mult: 0 },
  { gen: 3, atk: "psychic", def: "dark", mult: 0 },
  { gen: 2, atk: "dark", def: "ghost", mult: 2 },
  { gen: 3, atk: "dark", def: "ghost", mult: 2 },
  { gen: 2, atk: "dark", def: "steel", mult: 0.5 },
  { gen: 3, atk: "dark", def: "steel", mult: 0.5 },
  { gen: 2, atk: "ghost", def: "steel", mult: 0.5 },
  { gen: 3, atk: "ghost", def: "steel", mult: 0.5 },
  { gen: 2, atk: "steel", def: "water", mult: 0.5 },
  { gen: 3, atk: "steel", def: "water", mult: 0.5 },
  { gen: 2, atk: "steel", def: "rock", mult: 2 },
  { gen: 3, atk: "steel", def: "rock", mult: 2 },
  { gen: 2, atk: "poison", def: "steel", mult: 0 },
  { gen: 3, atk: "poison", def: "steel", mult: 0 },
  { gen: 2, atk: "fighting", def: "dark", mult: 2 },
  { gen: 3, atk: "fighting", def: "dark", mult: 2 },

  // --- Gen IV (added M9c part 2) ---
  // Transcribed from Bulbapedia "Type" §Type chart / "Type/Type chart"
  // (https://bulbapedia.bulbagarden.net/wiki/Type/Type_chart),
  // "Generations II-V" chart -- explicitly a single unchanged 17x17 table
  // spanning Gens II through V, i.e. Gen IV has no type-chart changes
  // relative to Gen III. Re-transcribed by hand for Gen IV specifically
  // (not just inherited via the gen3===gen4 deep-equal check above) per
  // this gate's convention of citing hard assertions independently of the
  // structural cross-file check.
  { gen: 4, atk: "ghost", def: "psychic", mult: 2 }, // the Gen 1 bug stays fixed
  { gen: 4, atk: "fire", def: "grass", mult: 2 },
  { gen: 4, atk: "water", def: "fire", mult: 2 },
  { gen: 4, atk: "electric", def: "ground", mult: 0 },
  { gen: 4, atk: "ground", def: "flying", mult: 0 },
  { gen: 4, atk: "fighting", def: "ghost", mult: 0 },
  { gen: 4, atk: "normal", def: "ghost", mult: 0 },
  { gen: 4, atk: "water", def: "grass", mult: 0.5 },
  { gen: 4, atk: "grass", def: "water", mult: 2 },
  { gen: 4, atk: "electric", def: "water", mult: 2 },
  { gen: 4, atk: "ice", def: "dragon", mult: 2 },
  { gen: 4, atk: "ice", def: "fire", mult: 0.5 }, // NOT the Gen 1 quirk (1x) -- Gen 2 already fixed this
  { gen: 4, atk: "bug", def: "poison", mult: 0.5 }, // NOT the Gen 1 quirk (2x)
  { gen: 4, atk: "poison", def: "bug", mult: 1 }, // NOT the Gen 1 quirk (2x)
  { gen: 4, atk: "rock", def: "fire", mult: 2 },
  { gen: 4, atk: "ground", def: "electric", mult: 2 },
  { gen: 4, atk: "fighting", def: "normal", mult: 2 },
  { gen: 4, atk: "psychic", def: "fighting", mult: 2 },
  { gen: 4, atk: "bug", def: "grass", mult: 2 },
  { gen: 4, atk: "dragon", def: "dragon", mult: 2 },
  { gen: 4, atk: "normal", def: "rock", mult: 0.5 },
  // Dark/Steel additions (introduced Gen II, unchanged through Gen IV;
  // Steel's Gen VI resistance losses to Dark/Ghost have not happened yet):
  { gen: 4, atk: "psychic", def: "dark", mult: 0 },
  { gen: 4, atk: "dark", def: "ghost", mult: 2 },
  { gen: 4, atk: "dark", def: "steel", mult: 0.5 },
  { gen: 4, atk: "ghost", def: "steel", mult: 0.5 },
  { gen: 4, atk: "steel", def: "water", mult: 0.5 },
  { gen: 4, atk: "steel", def: "rock", mult: 2 },
  { gen: 4, atk: "poison", def: "steel", mult: 0 },
  { gen: 4, atk: "fighting", def: "dark", mult: 2 },
  // Fairy does not exist yet (debuts Gen VI) -- a Fairy-involving lookup
  // must resolve to the sparse-omission default of neutral (1x), not a
  // real multiplier, since "fairy" is never a valid roster member here.
  { gen: 4, atk: "dragon", def: "fairy", mult: 1 },

  // --- Gen V (added M10 Task c) ---
  // Transcribed independently from Bulbapedia "Type" §Type chart / "Type/Type chart"
  // (https://bulbapedia.bulbagarden.net/wiki/Type/Type_chart),
  // "Generations II-V" chart -- Gen V has no type-chart changes relative
  // to Gen III/IV, per this gate's convention of re-transcribing hard
  // assertions independently of the structural deep-equal check above.
  { gen: 5, atk: "ghost", def: "psychic", mult: 2 },
  { gen: 5, atk: "fire", def: "grass", mult: 2 },
  { gen: 5, atk: "water", def: "fire", mult: 2 },
  { gen: 5, atk: "electric", def: "ground", mult: 0 },
  { gen: 5, atk: "ground", def: "flying", mult: 0 },
  { gen: 5, atk: "fighting", def: "ghost", mult: 0 },
  { gen: 5, atk: "normal", def: "ghost", mult: 0 },
  { gen: 5, atk: "water", def: "grass", mult: 0.5 },
  { gen: 5, atk: "grass", def: "water", mult: 2 },
  { gen: 5, atk: "electric", def: "water", mult: 2 },
  { gen: 5, atk: "ice", def: "dragon", mult: 2 },
  { gen: 5, atk: "ice", def: "fire", mult: 0.5 },
  { gen: 5, atk: "bug", def: "poison", mult: 0.5 },
  { gen: 5, atk: "poison", def: "bug", mult: 1 },
  { gen: 5, atk: "rock", def: "fire", mult: 2 },
  { gen: 5, atk: "ground", def: "electric", mult: 2 },
  { gen: 5, atk: "fighting", def: "normal", mult: 2 },
  { gen: 5, atk: "psychic", def: "fighting", mult: 2 },
  { gen: 5, atk: "bug", def: "grass", mult: 2 },
  { gen: 5, atk: "dragon", def: "dragon", mult: 2 },
  { gen: 5, atk: "normal", def: "rock", mult: 0.5 },
  { gen: 5, atk: "psychic", def: "dark", mult: 0 },
  { gen: 5, atk: "dark", def: "ghost", mult: 2 },
  { gen: 5, atk: "dark", def: "steel", mult: 0.5 },
  { gen: 5, atk: "ghost", def: "steel", mult: 0.5 },
  { gen: 5, atk: "steel", def: "water", mult: 0.5 },
  { gen: 5, atk: "steel", def: "rock", mult: 2 },
  { gen: 5, atk: "poison", def: "steel", mult: 0 },
  { gen: 5, atk: "fighting", def: "dark", mult: 2 },
  // Fairy does not exist yet (debuts Gen VI).
  { gen: 5, atk: "dragon", def: "fairy", mult: 1 },

  // --- Gen VI (added M11 Task c) ---
  // Non-Fairy carryover from gen 5, re-transcribed independently (per
  // this gate's convention) rather than only relying on the
  // EXPECTED_CHART_DIFFS whitelist check above.
  { gen: 6, atk: "ghost", def: "psychic", mult: 2 },
  { gen: 6, atk: "fire", def: "grass", mult: 2 },
  { gen: 6, atk: "water", def: "fire", mult: 2 },
  { gen: 6, atk: "electric", def: "ground", mult: 0 },
  { gen: 6, atk: "ground", def: "flying", mult: 0 },
  { gen: 6, atk: "fighting", def: "ghost", mult: 0 },
  { gen: 6, atk: "normal", def: "ghost", mult: 0 },
  { gen: 6, atk: "psychic", def: "dark", mult: 0 },
  { gen: 6, atk: "dark", def: "ghost", mult: 2 },
  { gen: 6, atk: "steel", def: "water", mult: 0.5 },
  { gen: 6, atk: "steel", def: "rock", mult: 2 },
  { gen: 6, atk: "poison", def: "steel", mult: 0 },
  { gen: 6, atk: "fighting", def: "dark", mult: 2 },
  // The two Gen VI Steel resistance changes (0.5 -> 1) -- the only
  // non-Fairy differences from gen 5 -- see EXPECTED_CHART_DIFFS[6] and
  // seed-type-chart.mjs's independent gen5-vs-gen6 diff report, both of
  // which found exactly these two cells.
  { gen: 6, atk: "dark", def: "steel", mult: 1 }, // was 0.5 through gen 5
  { gen: 6, atk: "ghost", def: "steel", mult: 1 }, // was 0.5 through gen 5
  // Fairy debuts in Gen VI (Bulbapedia "Type chart" / "List of type
  // charts", Generation VI-onward table). Full attacking/defending row
  // set, cross-checked against the independently-seeded gen6.json
  // (scripts/seed-type-chart.mjs's PokeAPI past_damage_relations
  // reconstruction) before transcription here:
  { gen: 6, atk: "fairy", def: "dragon", mult: 2 },
  { gen: 6, atk: "fairy", def: "fighting", mult: 2 },
  { gen: 6, atk: "fairy", def: "dark", mult: 2 },
  { gen: 6, atk: "fairy", def: "fire", mult: 0.5 },
  { gen: 6, atk: "fairy", def: "poison", mult: 0.5 },
  { gen: 6, atk: "fairy", def: "steel", mult: 0.5 },
  { gen: 6, atk: "dragon", def: "fairy", mult: 0 },
  { gen: 6, atk: "fighting", def: "fairy", mult: 0.5 },
  { gen: 6, atk: "bug", def: "fairy", mult: 0.5 },
  { gen: 6, atk: "dark", def: "fairy", mult: 0.5 },
  { gen: 6, atk: "poison", def: "fairy", mult: 2 },
  { gen: 6, atk: "steel", def: "fairy", mult: 2 },

  // --- Gen VII (M12 Stage) ---
  // Identical 18x18 chart to Gen VI (Bulbapedia "Type"/"Type chart" and
  // "Type/Type chart": one unchanged table from Generation VI onward) --
  // re-transcribed independently per this gate's convention, same values
  // as the gen6 block above, rather than only relying on the gen6===gen7
  // deep-equal check.
  { gen: 7, atk: "ghost", def: "psychic", mult: 2 },
  { gen: 7, atk: "fire", def: "grass", mult: 2 },
  { gen: 7, atk: "water", def: "fire", mult: 2 },
  { gen: 7, atk: "electric", def: "ground", mult: 0 },
  { gen: 7, atk: "ground", def: "flying", mult: 0 },
  { gen: 7, atk: "fighting", def: "ghost", mult: 0 },
  { gen: 7, atk: "normal", def: "ghost", mult: 0 },
  { gen: 7, atk: "psychic", def: "dark", mult: 0 },
  { gen: 7, atk: "dark", def: "ghost", mult: 2 },
  { gen: 7, atk: "steel", def: "water", mult: 0.5 },
  { gen: 7, atk: "steel", def: "rock", mult: 2 },
  { gen: 7, atk: "poison", def: "steel", mult: 0 },
  { gen: 7, atk: "fighting", def: "dark", mult: 2 },
  { gen: 7, atk: "dark", def: "steel", mult: 1 }, // Gen VI's resistance loss stays through gen7
  { gen: 7, atk: "ghost", def: "steel", mult: 1 },
  { gen: 7, atk: "fairy", def: "dragon", mult: 2 },
  { gen: 7, atk: "fairy", def: "fighting", mult: 2 },
  { gen: 7, atk: "fairy", def: "dark", mult: 2 },
  { gen: 7, atk: "fairy", def: "fire", mult: 0.5 },
  { gen: 7, atk: "fairy", def: "poison", mult: 0.5 },
  { gen: 7, atk: "fairy", def: "steel", mult: 0.5 },
  { gen: 7, atk: "dragon", def: "fairy", mult: 0 },
  { gen: 7, atk: "fighting", def: "fairy", mult: 0.5 },
  { gen: 7, atk: "bug", def: "fairy", mult: 0.5 },
  { gen: 7, atk: "dark", def: "fairy", mult: 0.5 },
  { gen: 7, atk: "poison", def: "fairy", mult: 2 },
  { gen: 7, atk: "steel", def: "fairy", mult: 2 }
];

console.log("Hard assertions:");
let hardFail = 0;
for (const h of HARD) {
  const chart = chartByGen.get(h.gen);
  const actual = get(chart, h.atk, h.def);
  const ok = actual === h.mult;
  console.log(`  ${ok ? "PASS" : "FAIL"} gen${h.gen} ${h.atk}->${h.def} = ${actual} (expected ${h.mult})`);
  if (!ok) hardFail++;
}
failures += hardFail;

// ---------------------------------------------------------------------
// 3. Resolver-facing invariant: moves' types resolve within the roster
// ---------------------------------------------------------------------

// Curse is ???-type ("unknown") through Gen IV, becoming real Ghost-type
// in Gen V (Bulbapedia "Curse (move)": "Prior to Generation V, it was a
// ??? move"). So gens <= 4 exclude "unknown" from this check (it was
// never a real attacking/defending type), but Gen V must have ZERO
// "unknown" move types at all -- a lingering "unknown" there would mean
// Curse's flip silently didn't happen. This is the "Curse -> Ghost falls
// out of past_values automatically at gen 5" correction from
// docs/HANDOFF.md's M9d session record: verified here, not hand-flipped.
for (const gen of TARGET_GENS) {
  const chart = chartByGen.get(gen);
  if (!chart) continue;
  const rosterSet = new Set(Object.keys(chart));
  const moveTypes = new Set(loadMoves(gen).map((m) => m.type));
  if (gen <= 4) {
    moveTypes.delete("unknown"); // Curse is ???-type in Gens I-IV; not a real type
    const missing = [...moveTypes].filter((t) => !rosterSet.has(t));
    check(`gen${gen} every move type (excl. "unknown") appears in gen${gen} type-chart roster`, missing.length === 0, missing.join(", "));
  } else {
    check(`gen${gen} has zero "unknown" move types (Curse is Ghost from Gen V on)`, !moveTypes.has("unknown"));
    const missing = [...moveTypes].filter((t) => !rosterSet.has(t));
    check(`gen${gen} every move type appears in gen${gen} type-chart roster`, missing.length === 0, missing.join(", "));
  }
}

console.log("\nStructural / invariant checks:");
console.log(report.join("\n"));

console.log("\nSummary:");
console.log(`  structural/invariant checks: ${report.length} (${report.filter((r) => r.startsWith("FAIL")).length} failed)`);
console.log(`  hard assertions: ${HARD.length} (${hardFail} failed)`);

// No network calls in this gate (see file header), so there is nothing to
// skip offline -- --offline / VERIFY_OFFLINE are accepted (for a uniform
// verify:offline chain) but never change what runs here.
const checksRun = report.length + HARD.length;
console.log(`\n${checksRun} checks run, 0 skipped (offline)`);

if (failures === 0) {
  console.log("\nALL CHECKS PASSED");
  process.exit(0);
} else {
  console.log(`\n${failures} CHECK(S) FAILED`);
  process.exit(1);
}
