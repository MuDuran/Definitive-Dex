import gen1 from "@/data/moves/gen1.json";
import gen2 from "@/data/moves/gen2.json";
import gen3 from "@/data/moves/gen3.json";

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

// Resolves a move's generation-accurate data by name. Returns null if
// the move doesn't exist yet in the given generation.
export function moveForGen(name: string, gen: 1 | 2 | 3): GenMove | null {
  if (gen === 1) return gen1ByName.get(name) ?? null;
  if (gen === 2) return gen2ByName.get(name) ?? null;
  return gen3ByName.get(name) ?? null;
}

// The full seeded move roster for a generation, as a copy (callers are
// free to sort/filter without mutating the shared source arrays).
export function movesForGen(gen: 1 | 2 | 3): GenMove[] {
  if (gen === 1) return (gen1 as GenMove[]).slice();
  if (gen === 2) return (gen2 as GenMove[]).slice();
  return (gen3 as GenMove[]).slice();
}
