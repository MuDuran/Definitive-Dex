import gen1 from "@/data/moves/gen1.json";
import gen2 from "@/data/moves/gen2.json";
import gen3 from "@/data/moves/gen3.json";
import gen4 from "@/data/moves/gen4.json";
import gen5 from "@/data/moves/gen5.json";
import gen6 from "@/data/moves/gen6.json";
import gen7 from "@/data/moves/gen7.json";
import gen8 from "@/data/moves/gen8.json";
import gen9 from "@/data/moves/gen9.json";
import swordShieldRoster from "@/data/moves/rosters/sword-shield.json";
import bdspRoster from "@/data/moves/rosters/brilliant-diamond-shining-pearl.json";
import legendsArceusRoster from "@/data/moves/rosters/legends-arceus.json";
import letsGoRoster from "@/data/moves/rosters/lets-go-pikachu-lets-go-eevee.json";
// M15-A2 staging lane: scarlet-violet's roster is real, seeded data
// (scripts/seed-move-rosters.mjs) referenced here ahead of the M15-A5
// game-registration flip, same "wired into ROSTER_FILES with no game
// pointing `moveRoster` at it yet" shape gen9.json's StagedGeneration
// Records use above -- no game currently sets `moveRoster:
// "scarlet-violet"` (GAMES stays untouched this milestone), so this
// entry is inert at runtime until M15-A/M15-B registers Scarlet/Violet.
import scarletVioletRoster from "@/data/moves/rosters/scarlet-violet.json";
import legendsArceusOverrides from "@/data/moves/overrides/legends-arceus.json";
import letsGoOverrides from "@/data/moves/overrides/lets-go-pikachu-lets-go-eevee.json";
import { GAMES } from "@/lib/games.ts";
import type { Game, Generation, VersionGroupName } from "@/lib/games";

// M15-A2 staging lane (see src/lib/gen-data.ts's identical comment):
// gen9.json is real, seeded move data, but GENERATIONS/TARGET_GENS stay
// [1..8] until the M15-A5 flip. StagedGeneration lets the Records below
// carry a real key 9 without widening the public Generation type.
export type StagedGeneration = Generation | 9;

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
const gen9ByName = new Map<string, GenMove>((gen9 as GenMove[]).map((m) => [m.name, m]));

// Keyed by StagedGeneration, same exhaustiveness guarantee as
// gen-data.ts (widened for the M15-A2 staging lane; see the
// StagedGeneration comment above).
const MOVES_BY_NAME_BY_GEN: Record<StagedGeneration, Map<string, GenMove>> = {
  1: gen1ByName,
  2: gen2ByName,
  3: gen3ByName,
  4: gen4ByName,
  5: gen5ByName,
  6: gen6ByName,
  7: gen7ByName,
  8: gen8ByName,
  9: gen9ByName
};

const MOVES_ARRAY_BY_GEN: Record<StagedGeneration, GenMove[]> = {
  1: gen1 as GenMove[],
  2: gen2 as GenMove[],
  3: gen3 as GenMove[],
  4: gen4 as GenMove[],
  5: gen5 as GenMove[],
  6: gen6 as GenMove[],
  7: gen7 as GenMove[],
  8: gen8 as GenMove[],
  9: gen9 as GenMove[]
};

// --- Per-version-group move roster/override layer (M14-0) ---------------
//
// Generalizes the old one-off Sword/Shield-only move-availability flag
// into two independent, version-group-keyed datasets a Game can opt
// into (see the `moveRoster`/`moveOverrides` doc comments on Game in
// src/lib/games.ts): a roster restricts WHICH moves are usable, an
// override patches VALUES for moves that are usable. Only "sword-shield"
// has a roster file today and no override files exist yet, so both
// tables below are Partial and mostly/entirely empty -- deliberately: a
// game whose moveRoster/moveOverrides names a version group with no file
// here is a bug, not a silent no-op, so it's caught at module init
// (the throw loop below), the same pattern src/lib/tms.ts uses for its
// own GAMES-vs-file totality check.

interface MoveRosterFile {
  source: string;
  maxMoveId: number;
  usableMoveIds: number[];
  excludedMoveIds: number[];
}

interface MoveOverrideEntry {
  id: number;
  name: string;
  type?: string;
  power?: number | null;
  accuracy?: number | null;
  pp?: number;
  damageClass?: DamageClass;
}

interface MoveOverrideFile {
  source: string;
  moves: MoveOverrideEntry[];
}

const ROSTER_FILES: Partial<Record<VersionGroupName, MoveRosterFile>> = {
  "sword-shield": swordShieldRoster as MoveRosterFile,
  "brilliant-diamond-shining-pearl": bdspRoster as MoveRosterFile,
  "legends-arceus": legendsArceusRoster as MoveRosterFile,
  "lets-go-pikachu-lets-go-eevee": letsGoRoster as MoveRosterFile,
  "scarlet-violet": scarletVioletRoster as MoveRosterFile
};

// M14-b adds the legends-arceus and lets-go-pikachu-lets-go-eevee
// override files (see scripts/seed-move-overrides.mjs). No Game
// references either version group yet (M14-e), so this table has no
// live consumer today -- the module-init totality guard below only
// fires for games that actually set moveRoster/moveOverrides.
const OVERRIDE_FILES: Partial<Record<VersionGroupName, MoveOverrideFile>> = {
  "legends-arceus": legendsArceusOverrides as MoveOverrideFile,
  "lets-go-pikachu-lets-go-eevee": letsGoOverrides as MoveOverrideFile
};

// Module-init totality guard: throws immediately if any registered Game
// declares a moveRoster/moveOverrides version group with no matching
// file above, instead of resolving `undefined` silently at lookup time.
for (const game of GAMES) {
  if (game.moveRoster && !ROSTER_FILES[game.moveRoster]) {
    throw new Error(`src/lib/moves.ts: no roster file found for version group "${game.moveRoster}" (game "${game.id}")`);
  }
  if (game.moveOverrides && !OVERRIDE_FILES[game.moveOverrides]) {
    throw new Error(`src/lib/moves.ts: no override file found for version group "${game.moveOverrides}" (game "${game.id}")`);
  }
}

const ROSTER_SETS = new Map<VersionGroupName, ReadonlySet<number>>(
  (Object.entries(ROSTER_FILES) as [VersionGroupName, MoveRosterFile][]).map(([vg, file]) => [vg, new Set(file.usableMoveIds)])
);

const OVERRIDE_MAPS = new Map<VersionGroupName, ReadonlyMap<number, MoveOverrideEntry>>(
  (Object.entries(OVERRIDE_FILES) as [VersionGroupName, MoveOverrideFile][]).map(([vg, file]) => [
    vg,
    new Map(file.moves.map((m) => [m.id, m]))
  ])
);

// Applies `game.moveOverrides` field patches (if any) to a generation
// move. Only fields present on the override entry are replaced; a move
// with no matching override entry, or a game with no moveOverrides at
// all, is returned unchanged (same object identity).
function applyOverride(move: GenMove, game: Game): GenMove {
  if (!game.moveOverrides) return move;
  const override = OVERRIDE_MAPS.get(game.moveOverrides)?.get(move.id);
  if (!override) return move;
  return {
    ...move,
    ...(override.type !== undefined ? { type: override.type } : {}),
    ...(override.power !== undefined ? { power: override.power } : {}),
    ...(override.accuracy !== undefined ? { accuracy: override.accuracy } : {}),
    ...(override.pp !== undefined ? { pp: override.pp } : {}),
    ...(override.damageClass !== undefined ? { damageClass: override.damageClass } : {})
  };
}

// Whether a move survives `game.moveRoster` filtering (if any). A game
// with no moveRoster keeps every move.
function isInRoster(move: GenMove, game: Game): boolean {
  if (!game.moveRoster) return true;
  // Fail closed, not open: the module-init totality guard above already
  // guarantees ROSTER_SETS has an entry for every game.moveRoster in
  // GAMES, so `undefined` here would mean that guard was bypassed
  // (e.g. a test double) -- excluding the move is the safe default,
  // not silently treating an unknown roster as "everything is usable".
  return ROSTER_SETS.get(game.moveRoster)?.has(move.id) ?? false;
}

// Resolves a move's generation-accurate data by name. Returns null if
// the move doesn't exist yet in the given generation.
export function moveForGen(name: string, gen: Generation): GenMove | null {
  return MOVES_BY_NAME_BY_GEN[gen].get(name) ?? null;
}

// Resolution order: generation value -> apply moveOverrides (if any) ->
// drop if excluded by moveRoster (if any). Every existing game (none of
// which set moveRoster/moveOverrides except Sword/Shield's moveRoster)
// resolves byte-identically to the pre-M14-0 behavior.
export function moveForGame(name: string, game: Game): GenMove | null {
  const move = moveForGen(name, game.gen);
  if (!move) return null;
  const resolved = applyOverride(move, game);
  return isInRoster(resolved, game) ? resolved : null;
}

// The full seeded move roster for a generation, as a copy (callers are
// free to sort/filter without mutating the shared source arrays). The
// `.slice()` happens per call, against the shared source array in the
// table above, so every call still gets its own fresh copy.
export function movesForGen(gen: Generation): GenMove[] {
  return MOVES_ARRAY_BY_GEN[gen].slice();
}

export function movesForGame(game: Game): GenMove[] {
  const moves = movesForGen(game.gen).map((move) => applyOverride(move, game));
  return game.moveRoster ? moves.filter((move) => isInRoster(move, game)) : moves;
}
