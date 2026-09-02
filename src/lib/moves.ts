import gen1 from "@/data/moves/gen1.json";
import gen2 from "@/data/moves/gen2.json";
import gen3 from "@/data/moves/gen3.json";
import gen4 from "@/data/moves/gen4.json";
import gen5 from "@/data/moves/gen5.json";
import type { Generation } from "@/lib/games";

// Gen V's move data is seeded and stored here (M10 Task b), same staging
// approach as src/lib/gen-data.ts's StagedGeneration: games.ts's
// GENERATIONS/Generation type stays [1,2,3,4] until the M10 flip, so
// StagedGeneration (a strict superset used only for the two lookup
// tables below) lets those object literals hold a "5" entry while every
// EXPORTED function keeps the real, narrower `Generation` type --
// `moveForGen(name, 5)` / `movesForGen(5)` are compile errors for every
// caller today.
type StagedGeneration = Generation | 5;

// Generation-accurate move resolution for Generations I-III.
//
// PokeAPI only returns CURRENT power/accuracy/pp/type for a move; the
// physical/special split by move (damage_class) didn't exist before
// Generation 4 either. So this reads from curated per-generation data
// (src/data/moves/gen{1,2,3}.json, seeded from PokeAPI's past_values
// plus the curated type-change overrides and the gen1-3 type-derived
// damage class rule -- see scripts/seed-moves.mjs) instead of the API.

export type DamageClass = "physical" | "special" | "status";

export interface GenMove {
  id: number;
  name: string;
  type: string;
  power: number | null;
  accuracy: number | null;
  pp: number;
  damageClass: DamageClass;
}

const gen1ByName = new Map<string, GenMove>((gen1 as GenMove[]).map((m) => [m.name, m]));
const gen2ByName = new Map<string, GenMove>((gen2 as GenMove[]).map((m) => [m.name, m]));
const gen3ByName = new Map<string, GenMove>((gen3 as GenMove[]).map((m) => [m.name, m]));
const gen4ByName = new Map<string, GenMove>((gen4 as GenMove[]).map((m) => [m.name, m]));
const gen5ByName = new Map<string, GenMove>((gen5 as GenMove[]).map((m) => [m.name, m]));

// Keyed by StagedGeneration (Generation + the not-yet-flipped 5), so
// this table can hold gen5's already-seeded data without widening what
// callers may pass -- see the StagedGeneration comment above. Once
// GENERATIONS/Generation widens to include 5, this table needs no
// change at all; only the exported function signatures below (currently
// pinned to `Generation`) need to start accepting it.
const MOVES_BY_NAME_BY_GEN: Record<StagedGeneration, Map<string, GenMove>> = {
  1: gen1ByName,
  2: gen2ByName,
  3: gen3ByName,
  4: gen4ByName,
  5: gen5ByName
};

const MOVES_ARRAY_BY_GEN: Record<StagedGeneration, GenMove[]> = {
  1: gen1 as GenMove[],
  2: gen2 as GenMove[],
  3: gen3 as GenMove[],
  4: gen4 as GenMove[],
  5: gen5 as GenMove[]
};

// Resolves a move's generation-accurate data by name. Returns null if
// the move doesn't exist yet in the given generation.
export function moveForGen(name: string, gen: Generation): GenMove | null {
  return MOVES_BY_NAME_BY_GEN[gen].get(name) ?? null;
}

// The full seeded move roster for a generation, as a copy (callers are
// free to sort/filter without mutating the shared source arrays). The
// `.slice()` happens per call, against the shared source array in the
// table above, so every call still gets its own fresh copy.
export function movesForGen(gen: Generation): GenMove[] {
  return MOVES_ARRAY_BY_GEN[gen].slice();
}
