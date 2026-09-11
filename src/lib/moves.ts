import gen1 from "@/data/moves/gen1.json";
import gen2 from "@/data/moves/gen2.json";
import gen3 from "@/data/moves/gen3.json";
import gen4 from "@/data/moves/gen4.json";
import gen5 from "@/data/moves/gen5.json";
import gen6 from "@/data/moves/gen6.json";
import gen7 from "@/data/moves/gen7.json";
import gen8 from "@/data/moves/gen8.json";
import swordShieldAvailability from "@/data/moves/sword-shield-availability.json";
import type { Game, Generation } from "@/lib/games";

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
const gen6ByName = new Map<string, GenMove>((gen6 as GenMove[]).map((m) => [m.name, m]));
const gen7ByName = new Map<string, GenMove>((gen7 as GenMove[]).map((m) => [m.name, m]));
const gen8ByName = new Map<string, GenMove>((gen8 as GenMove[]).map((m) => [m.name, m]));

// Keyed by Generation, same exhaustiveness guarantee as gen-data.ts.
const MOVES_BY_NAME_BY_GEN: Record<Generation, Map<string, GenMove>> = {
  1: gen1ByName,
  2: gen2ByName,
  3: gen3ByName,
  4: gen4ByName,
  5: gen5ByName,
  6: gen6ByName,
  7: gen7ByName,
  8: gen8ByName
};

const MOVES_ARRAY_BY_GEN: Record<Generation, GenMove[]> = {
  1: gen1 as GenMove[],
  2: gen2 as GenMove[],
  3: gen3 as GenMove[],
  4: gen4 as GenMove[],
  5: gen5 as GenMove[],
  6: gen6 as GenMove[],
  7: gen7 as GenMove[],
  8: gen8 as GenMove[]
};

const SWORD_SHIELD_USABLE = new Set<number>(swordShieldAvailability.usableMoveIds);

// Resolves a move's generation-accurate data by name. Returns null if
// the move doesn't exist yet in the given generation.
export function moveForGen(name: string, gen: Generation): GenMove | null {
  return MOVES_BY_NAME_BY_GEN[gen].get(name) ?? null;
}

export function moveForGame(name: string, game: Game): GenMove | null {
  const move = moveForGen(name, game.gen);
  if (!move) return null;
  if (game.moveAvailability === "sword-shield-usable" && !SWORD_SHIELD_USABLE.has(move.id)) return null;
  return move;
}

// The full seeded move roster for a generation, as a copy (callers are
// free to sort/filter without mutating the shared source arrays). The
// `.slice()` happens per call, against the shared source array in the
// table above, so every call still gets its own fresh copy.
export function movesForGen(gen: Generation): GenMove[] {
  return MOVES_ARRAY_BY_GEN[gen].slice();
}

export function movesForGame(game: Game): GenMove[] {
  const moves = movesForGen(game.gen);
  return game.moveAvailability === "sword-shield-usable"
    ? moves.filter((move) => SWORD_SHIELD_USABLE.has(move.id))
    : moves;
}
