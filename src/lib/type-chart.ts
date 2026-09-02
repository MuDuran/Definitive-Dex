import gen1Chart from "@/data/type-chart/gen1.json";
import gen2Chart from "@/data/type-chart/gen2.json";
import gen3Chart from "@/data/type-chart/gen3.json";
import gen4Chart from "@/data/type-chart/gen4.json";
import gen5Chart from "@/data/type-chart/gen5.json";
import type { Generation } from "@/lib/games";

// Gen V's type chart is seeded and stored here (M10 Task c), same
// staging approach as src/lib/gen-data.ts's and src/lib/moves.ts's
// StagedGeneration: games.ts's GENERATIONS/Generation type stays
// [1,2,3,4] until the M10 flip, so StagedGeneration (a strict superset
// used only for the two lookup-table object literals below) lets those
// object literals hold a "5" entry while typesForGen/effectiveness keep
// their real, narrower `Generation` (aliased here as TypeChartGen)
// parameter type -- `typesForGen(5)` is a compile error for every caller
// today, even though gen5.json is sitting right there ready for the day
// GENERATIONS widens (at which point only this type alias needs to
// change, not the lookup tables or the resolver bodies).
type StagedTypeChartGen = Generation | 5;

// Per-generation type-effectiveness chart for Generations I-III.
//
// This data is curated/committed rather than fetched at runtime: PokeAPI
// only exposes each type's CURRENT damage_relations plus a
// past_damage_relations history, so reconstructing the chart as it stood
// in a given past generation means walking that history per type (see
// scripts/seed-type-chart.mjs). Doing that on every page load would mean
// dozens of requests plus history-walking logic in the client; instead
// it's done once at seed time and the result is committed to
// src/data/type-chart/.
//
// Gen 1 has 15 types (no dark, no steel) and several quirks fixed in
// later generations: Ghost->Psychic was 0x (a bug, fixed to 2x in Gen
// 2), Bug->Poison was 2x (1/2x from Gen 2), Poison->Bug was 2x (1x from
// Gen 2), and Ice->Fire was 1x (1/2x from Gen 2). Gens 2-3 share an
// identical 17-type chart (dark + steel added; Fairy does not exist
// until Gen 6). Multipliers are always one of 0, 0.5, 1, or 2. See
// Bulbapedia "Type chart" / "List of type charts" (Generation I chart;
// Generations II-V chart), bulbapedia.bulbagarden.net.
//
// Each JSON file is a sparse attacker -> defender -> multiplier map:
// only non-neutral (non-1x) entries are stored, and every type of the
// generation appears as an attacker key (possibly as an empty object).

// TypeChartGen used to be its own hardcoded `1 | 2 | 3` literal, which
// meant it silently stopped matching games.ts's Generation type the
// moment GENERATIONS widened -- CHART_BY_GEN/ROSTER_BY_GEN below would
// have kept compiling with a stale 3-gen shape instead of erroring.
// Aliasing it to Generation keeps this module's exported name stable
// for callers while tying its actual membership to the single
// GENERATIONS source of truth.
export type TypeChartGen = Generation;

type SparseChart = Record<string, Record<string, number>>;

const CHART_BY_GEN: Record<StagedTypeChartGen, SparseChart> = {
  1: gen1Chart as SparseChart,
  2: gen2Chart as SparseChart,
  3: gen3Chart as SparseChart,
  4: gen4Chart as SparseChart,
  5: gen5Chart as SparseChart
};

const ROSTER_BY_GEN: Record<StagedTypeChartGen, string[]> = {
  1: Object.keys(CHART_BY_GEN[1]).sort(),
  2: Object.keys(CHART_BY_GEN[2]).sort(),
  3: Object.keys(CHART_BY_GEN[3]).sort(),
  4: Object.keys(CHART_BY_GEN[4]).sort(),
  5: Object.keys(CHART_BY_GEN[5]).sort()
};

// Returns the sorted type roster for a generation (15 types for Gen 1,
// 17 for Gens 2-3).
export function typesForGen(gen: TypeChartGen): string[] {
  return ROSTER_BY_GEN[gen].slice();
}

// Returns the damage multiplier (0, 0.5, 1, or 2) for an attacking move
// of `attacker` type against a Pokemon of `defender` type, as of `gen`.
// Unknown type names (not part of the generation's roster) are treated
// as neutral (1x) rather than throwing, since callers may pass through
// arbitrary/legacy data.
export function effectiveness(attacker: string, defender: string, gen: TypeChartGen): number {
  const chart = CHART_BY_GEN[gen];
  const row = chart[attacker];
  if (!row) return 1;
  return row[defender] ?? 1;
}
