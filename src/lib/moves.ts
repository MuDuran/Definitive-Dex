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
// M15-A5: scarlet-violet's roster is real, seeded data
// (scripts/seed-move-rosters.mjs), now referenced by the registered
// scarlet/violet GAMES entries (`moveRoster: "scarlet-violet"`).
import scarletVioletRoster from "@/data/moves/rosters/scarlet-violet.json";
import legendsArceusOverrides from "@/data/moves/overrides/legends-arceus.json";
import letsGoOverrides from "@/data/moves/overrides/lets-go-pikachu-lets-go-eevee.json";
// M15-B2: Legends: Z-A's real-time move dataset. Deliberately NOT added
// to MOVES_ARRAY_BY_GEN/MOVES_BY_NAME_BY_GEN/ROSTER_FILES/OVERRIDE_FILES
// above -- those all assume GenMove's {power, accuracy, pp} shape, which
// Z-A's data cannot honor (see the ZaMove section below and the
// `moveSchema` doc comment on Game in src/lib/games.ts). No game
// registers `legends-za` yet (M15-B4), so this import is inert at
// runtime today, same staging shape as scarletVioletRoster above.
import legendsZaMoves from "@/data/moves/legends-za.json";
import { GAMES } from "@/lib/games.ts";
import type { Game, Generation, VersionGroupName } from "@/lib/games";

// M15-A5 flip: GENERATIONS/TARGET_GENS now include 9, so gen9.json's
// real, seeded move data is live -- the Records below are keyed
// directly by `Generation` (the M15-A2 staging alias is deleted).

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

// Keyed by Generation directly (the M15-A2 staging alias this module
// used to declare, `StagedGeneration = Generation | 9`, is deleted as of
// the M15-A5 flip -- same exhaustiveness guarantee as gen-data.ts).
const MOVES_BY_NAME_BY_GEN: Record<Generation, Map<string, GenMove>> = {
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

const MOVES_ARRAY_BY_GEN: Record<Generation, GenMove[]> = {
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
// M15-B4: a "real-time" game (currently only legends-za) has no GenMove
// data of its own at all -- its moves live in ZaMove's shape (see below)
// -- so this returns null rather than silently resolving that game's
// generation's ordinary GenMove data (which would be wrong: Z-A's actual
// values for a same-named move can differ, e.g. Growth's type). Chosen
// over throwing so a shared call site that hasn't been updated to branch
// on moveSchema degrades to "no data" instead of crashing the page;
// callers that need Z-A's own data must use zaMoveForGame instead.
export function moveForGame(name: string, game: Game): GenMove | null {
  if (game.moveSchema === "real-time") return null;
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

// Same real-time guard as moveForGame above: returns [] rather than a
// real-time game's generation's GenMove roster.
export function movesForGame(game: Game): GenMove[] {
  if (game.moveSchema === "real-time") return [];
  const moves = movesForGen(game.gen).map((move) => applyOverride(move, game));
  return game.moveRoster ? moves.filter((move) => isInRoster(move, game)) : moves;
}

// --- Legends: Z-A real-time move schema (M15-B2, decision Z1) -----------
//
// Z-A's own move data model, entirely separate from GenMove above: no
// accuracy, no PP -- Bulbapedia's "List of moves in Pokémon Legends:
// Z-A" table has Power/Duration/Cooldown/Frames(Wind-up,Exec.)/
// Range(Min,Max,Eff.) instead (see scripts/seed-za-moves.mjs's header
// comment for the exact field-to-column mapping and the parsing trap
// that motivated reading the table row-by-row rather than by naive
// pipe-splitting). `id` is the move's PokeAPI id where one exists
// (339 of 340 base moves); "Nihil Light" has no PokeAPI move at all, so
// its `id` falls back to its Bulbapedia table index (920) and
// `pokeapiId` is null -- callers that need to distinguish a "real"
// PokeAPI-backed move from this one lone synthetic entry should check
// `pokeapiId !== null`, not `id`.
export interface ZaMove {
  id: number;
  pokeapiId: number | null;
  name: string;
  displayName: string;
  // `type` stays `string`, matching GenMove.type above (this project has
  // no 18-type literal union in use anywhere else -- see GenMove -- and
  // introducing one only here, for consistency's sake, would need a
  // second one for Growth's own "grass" value and every other move's
  // gen9-derived value to be re-typed too. `category` narrows instead
  // (below), since the wikitext table only ever emits these 3 literal
  // strings and there's no case-normalization ambiguity to preserve.
  type: string;
  category: "Physical" | "Special" | "Status";
  power: number | null;
  multiHit: number | null;
  duration: number | null;
  cooldown: number | null;
  frames: { windUp: number | null; exec: number | null };
  range: { min: number | null; max: number | null; effective: number | null };
  // M15-B2 review nit: Nihil Light (#920) has no PokeAPI move -- rather
  // than inventing a fake pokeapiId or overloading `id`'s meaning
  // silently, this explicit flag marks it: `id` still holds its
  // Bulbapedia table index (920) as a stable, unique sort key, but
  // `synthetic: true` is how a caller should actually detect "this
  // entry isn't PokeAPI-backed" (equivalent to `pokeapiId === null`,
  // named more directly for readability at call sites).
  synthetic?: true;
}

interface ZaMoveFile {
  source: string;
  growthTypeOverride: string;
  count: number;
  moves: ZaMove[];
}

const ZA_MOVES = legendsZaMoves as ZaMoveFile;
const ZA_MOVES_BY_NAME = new Map<string, ZaMove>(ZA_MOVES.moves.map((m) => [m.name, m]));

// Both gated on `game.moveSchema === "real-time"` (see the `moveSchema`
// doc comment in src/lib/games.ts) so a turn-based game can never be
// accidentally routed through Z-A's data. M15-B4 registers `legends-za`
// (the only real-time game among the project's 37) with this schema --
// zaMovesForGame/zaMoveForGame are its live data path, read directly by
// MoveCatalog, TmList and MoveTable's Z-A branches instead of
// movesForGame/moveForGame (which now return `[]`/`null` for a
// real-time game -- see their own comments above -- rather than being
// unreachable). Every other registered game still has `moveSchema`
// omitted (i.e. "turn-based") and is untouched by this addition, proven
// by the byte-identity differential in this task's verification pass
// rather than merely asserted here.
// M15-B2 review nit: deep-copies each move (not just `.slice()`'s
// shallow array copy) -- movesForGame/moveForGame above return GenMove
// objects that are entirely flat (no nested objects to alias), but
// ZaMove's `frames`/`range` are nested, so a plain `.slice()` here would
// hand every caller a reference to the SAME shared frames/range object
// backing ZA_MOVES.moves, letting one caller's mutation corrupt the
// shared source data for every other caller (and future calls).
function cloneZaMove(m: ZaMove): ZaMove {
  return { ...m, frames: { ...m.frames }, range: { ...m.range } };
}

export function zaMovesForGame(game: Game): ZaMove[] {
  if (game.moveSchema !== "real-time") return [];
  return ZA_MOVES.moves.map(cloneZaMove);
}

export function zaMoveForGame(name: string, game: Game): ZaMove | null {
  if (game.moveSchema !== "real-time") return null;
  const move = ZA_MOVES_BY_NAME.get(name);
  return move ? cloneZaMove(move) : null;
}
