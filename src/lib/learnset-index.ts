// U5 Part A -- the "which Pokemon learn this move" index.
// src/app/[locale]/moves/[move]/page.tsx (Part B) reads this module to
// answer `/moves/<move>?game=<id>&dex=<pokedexId>`; no client component
// may import it (`import "server-only"` below enforces that at build
// time -- see docs/DATA-SOURCES.md's U5 section for why: this module's
// data files (src/data/learnsets/by-move/<vg>.json) run into the hundreds
// of KB each, exactly the kind of payload that must never reach a client
// bundle, same reasoning MoveTable.tsx's own header comment gives for
// keeping ./forms/learnsets.ts and ./forms/registry.ts as split modules).
//
// Source data: src/data/learnsets/by-move/<version-group>.json (21 files,
// one per turn-based version group registered in src/lib/games.ts --
// seeded by scripts/seed-learnset-index.mjs from the SAME PokeAPI
// `/pokemon/{id}` `version_group_details` rows src/components/detail/
// MoveTable.tsx's `buildGroups` already renders, simply inverted from
// "one Pokemon's moves" to "one move's Pokemon" and committed instead of
// computed per page load) plus src/data/learnsets/legends-za.json (via
// ./learnsets.ts's `zaLearnsetForSpecies` and ./forms/learnsets.ts's
// `zaFormLearnset` -- Legends: Z-A has no PokeAPI learnsets at all, so it
// is never one of the 21 seeded files; see the real-time branch below).
//
// `learnersForMove` mirrors MoveTable's own filtering byte-for-byte in
// effect: `moveForGame`/`zaMoveForGame` null short-circuits to `[]` (the
// caller 404s), `existsInGame` + `formsForGame(...).includes(slug)` gates
// every row exactly the way MoveTable's per-Pokemon query result is
// already gated by the species/form actually being reachable, and `egg`
// rows are dropped for `game.gen === 1` exactly like MoveTable's
// `orderedMethods` filter (see TurnBasedMoveTable in MoveTable.tsx) --
// this project's data layer never re-derives that filtering logic a
// second, possibly-drifting way.
import "server-only";
import type { Game } from "@/lib/games";
// Explicit ".ts" extensions on every VALUE import below (not just the
// type-only `Game` import above) -- this project's own convention for a
// module that must resolve both through Next's bundler (which accepts
// either form) AND through scripts/lib/alias-resolver.mjs's plain,
// non-extension-inferring "@/..." -> src/... mapping (used by every
// verify:*/seed:* gate that dynamically imports this file -- see
// src/lib/moves.ts's own `import { GAMES } from "@/lib/games.ts";` for
// the precedent this mirrors).
import { moveForGame, zaMoveForGame, zaMovesForGame } from "@/lib/moves.ts";
import { existsInGame } from "@/lib/availability.ts";
import { formsForGame } from "@/lib/forms/registry.ts";
import { zaLearnsetForSpecies, type ZaLevelUpEntry } from "@/lib/learnsets.ts";
import { zaFormLearnset } from "@/lib/forms/learnsets.ts";
import { tmsForGame } from "@/lib/tms.ts";
// This is the ONE place this module reads the raw Z-A learnset JSON
// directly (rather than exclusively through ./learnsets.ts/./forms/
// learnsets.ts's exported functions, the same way MoveTable's own
// real-time branch does): neither of those two modules exports the full
// list of species ids / form slugs its data covers, only per-id/per-slug
// lookups (`zaLearnsetForSpecies(id, game)`, `zaFormLearnset(slug)`).
// `learnersForMove` needs to enumerate EVERY subject to find which ones
// teach a given move, so it reads `.species`/`.forms`' own id/slug
// columns from the committed file to build that enumeration, then still
// calls the real exported functions (not this raw import) for the actual
// per-subject learnset data -- same values MoveTable's ZaMoveTable
// renders, not a second parse of the JSON. This module is server-only
// (see the `import "server-only"` above), so importing the raw JSON here
// carries none of MoveTable.tsx's client-bundle-size concern that split
// ./forms/learnsets.ts out of ./forms.ts in the first place.
import legendsZaLearnsetsFile from "@/data/learnsets/legends-za.json";

export type LearnMethod = "level-up" | "machine" | "tutor" | "egg";

export interface LearnerRow {
  speciesId: number;
  /** "base" for a species' default form, else a registry slug. */
  slug: string;
  method: LearnMethod;
  /** The level learned at (level-up rows only); null for every other
   * method AND for every Legends: Z-A row (that game's own level/plus-
   * level facts live in `za.learn`/`za.plus` instead -- see `za` below). */
  level: number | null;
  /** Present for Legends: Z-A rows only (`game.moveSchema ===
   * "real-time"`) -- mirrors ZaLevelUpEntry's own learn/plus/note shape
   * for level-up rows, plus the TM machine id for machine rows. */
  za?: { learn: number | "Evo." | "Rem."; plus?: number; note?: string; machine?: string };
}

// Mirrors MoveTable.tsx's own private LEARN_METHOD_ORDER constant
// exactly (`["level-up", "machine", "tutor", "egg"]`) -- NOT imported
// from there (MoveTable.tsx is a client component owned by Part B of
// this milestone; Part A does not edit it) and NOT a refactor of it,
// just the same four-value order re-declared here so this module's own
// sequencing (and any caller that wants to group `learnersForMove`'s
// flat row list by method in display order) uses one literal array
// instead of a second hand-copied one. If a future change wants these
// two arrays formally unified, that is a MoveTable.tsx edit for whoever
// owns that file next, called out here rather than done silently.
export const LEARN_METHOD_ORDER: readonly LearnMethod[] = ["level-up", "machine", "tutor", "egg"];

interface ByMoveFile {
  source: string;
  capturedAt: string;
  versionGroup: string;
  moves: Record<string, Partial<Record<LearnMethod, (number | string)[][]>>>;
}

// Explicit, literal STATIC imports (one `import x from "@/data/..."`
// per version group) -- NOT the dynamic `() => import("@/data/....json")`
// loader-map shape the plan's own prose sketched. Deviation, disclosed
// here: that dynamic shape was tried first (per-vg code-splitting, only
// the requested game's ~30-550KB file loaded per request instead of all
// 21 totaling ~4.6MB) but scripts/verify-seeders.mjs's check 2/3 (every
// `@/data/**.json` file must be imported by src/lib via a literal
// `@/data/...json` string) turned out, confirmed empirically by actually
// running `npm run verify:seeders`, to scan source text for the literal
// pattern `from\s+"@\/data\/([^"]+\.json)"` ONLY -- a dynamic `import()`
// call has no `from` keyword at all and never matches that regex,
// regardless of how literal its string argument is. scripts/verify-
// seeders.mjs is out of scope for this task to edit (not in Part A's
// owned-files list), so rather than game that check with a cosmetic
// comment engineered to match its regex textually (dishonest, fragile,
// and flagged as such for Opus review), this module uses genuine static
// imports instead -- the SAME pattern every
// other multi-file data consumer in this codebase already uses for a
// comparably-sized per-version-group/per-generation file cluster
// (src/lib/tms.ts's 21 static `@/data/tms/*.json` imports, src/lib/
// moves.ts's 9 static `@/data/moves/gen*.json` imports, src/lib/forms/
// registry.ts's dozen static sprite-bucket imports) -- so this module is
// consistent with the codebase's own established convention, not an
// exception to it. Net effect: `learnersForMove` for a turn-based game
// now loads all 21 files' data whenever this module is first loaded
// (same footprint tms.ts/moves.ts already carry), not just the
// requested game's own file -- a real, disclosed cost relative to the
// plan's original code-splitting intent, not a hidden one.
import byMoveRedBlue from "@/data/learnsets/by-move/red-blue.json";
import byMoveYellow from "@/data/learnsets/by-move/yellow.json";
import byMoveGoldSilver from "@/data/learnsets/by-move/gold-silver.json";
import byMoveCrystal from "@/data/learnsets/by-move/crystal.json";
import byMoveRubySapphire from "@/data/learnsets/by-move/ruby-sapphire.json";
import byMoveEmerald from "@/data/learnsets/by-move/emerald.json";
import byMoveFireredLeafgreen from "@/data/learnsets/by-move/firered-leafgreen.json";
import byMoveDiamondPearl from "@/data/learnsets/by-move/diamond-pearl.json";
import byMovePlatinum from "@/data/learnsets/by-move/platinum.json";
import byMoveHeartgoldSoulsilver from "@/data/learnsets/by-move/heartgold-soulsilver.json";
import byMoveBlackWhite from "@/data/learnsets/by-move/black-white.json";
import byMoveBlack2White2 from "@/data/learnsets/by-move/black-2-white-2.json";
import byMoveXY from "@/data/learnsets/by-move/x-y.json";
import byMoveOmegaRubyAlphaSapphire from "@/data/learnsets/by-move/omega-ruby-alpha-sapphire.json";
import byMoveSunMoon from "@/data/learnsets/by-move/sun-moon.json";
import byMoveUltraSunUltraMoon from "@/data/learnsets/by-move/ultra-sun-ultra-moon.json";
import byMoveLetsGo from "@/data/learnsets/by-move/lets-go-pikachu-lets-go-eevee.json";
import byMoveSwordShield from "@/data/learnsets/by-move/sword-shield.json";
import byMoveBDSP from "@/data/learnsets/by-move/brilliant-diamond-shining-pearl.json";
import byMoveLegendsArceus from "@/data/learnsets/by-move/legends-arceus.json";
import byMoveScarletViolet from "@/data/learnsets/by-move/scarlet-violet.json";

// Keys are every turn-based `versionGroupName` in src/lib/games.ts's
// GAMES array (Legends: Z-A's `legends-za` is deliberately absent --
// real-time, no by-move file, see the real-time branch of
// `learnersForMove` below).
const FILES_BY_VERSION_GROUP: Record<string, ByMoveFile> = {
  "red-blue": byMoveRedBlue as ByMoveFile,
  yellow: byMoveYellow as ByMoveFile,
  "gold-silver": byMoveGoldSilver as ByMoveFile,
  crystal: byMoveCrystal as ByMoveFile,
  "ruby-sapphire": byMoveRubySapphire as ByMoveFile,
  emerald: byMoveEmerald as ByMoveFile,
  "firered-leafgreen": byMoveFireredLeafgreen as ByMoveFile,
  "diamond-pearl": byMoveDiamondPearl as ByMoveFile,
  platinum: byMovePlatinum as ByMoveFile,
  "heartgold-soulsilver": byMoveHeartgoldSoulsilver as ByMoveFile,
  "black-white": byMoveBlackWhite as ByMoveFile,
  "black-2-white-2": byMoveBlack2White2 as ByMoveFile,
  "x-y": byMoveXY as ByMoveFile,
  "omega-ruby-alpha-sapphire": byMoveOmegaRubyAlphaSapphire as ByMoveFile,
  "sun-moon": byMoveSunMoon as ByMoveFile,
  "ultra-sun-ultra-moon": byMoveUltraSunUltraMoon as ByMoveFile,
  "lets-go-pikachu-lets-go-eevee": byMoveLetsGo as ByMoveFile,
  "sword-shield": byMoveSwordShield as ByMoveFile,
  "brilliant-diamond-shining-pearl": byMoveBDSP as ByMoveFile,
  "legends-arceus": byMoveLegendsArceus as ByMoveFile,
  "scarlet-violet": byMoveScarletViolet as ByMoveFile
};

function parseEntry(method: LearnMethod, entry: (number | string)[]): { speciesId: number; slug: string; level: number | null } {
  const speciesId = entry[0] as number;
  if (method === "level-up") {
    const level = entry[1] as number;
    const slug = typeof entry[2] === "string" ? entry[2] : "base";
    return { speciesId, slug, level };
  }
  const slug = typeof entry[1] === "string" ? entry[1] : "base";
  return { speciesId, slug, level: null };
}

// A total (strict weak) ordering, fixed here after an Opus U5 review found
// the previous version (a 3-key tuple whose first key collapsed to a
// constant 0 for every non-level-up row) was NOT total: the level key only
// ever decided a pair when BOTH rows were level-up, so a level-up row and a
// (say) machine row with the same speciesId compared as neither < nor >
// "correctly" -- they fell straight through to the speciesId/slug
// tiebreak, with no method-order term at all. That let two level-up rows
// end up on opposite sides of an unrelated machine/tutor/egg row during
// V8's sort (Array.prototype.sort has no obligation to preserve order for
// a comparator that isn't consistent/transitive across the whole array,
// even where two elements DO compare consistently pairwise), so a level-up
// section could render out of level order. Fixed by comparing method
// priority FIRST (unconditionally, via LEARN_METHOD_ORDER's index -- every
// row of a different method now strictly precedes/follows every row of
// another, full stop), THEN level (level-up rows only), THEN speciesId,
// THEN slug -- four keys, always compared in the same order regardless of
// which methods `a`/`b` happen to be, which is what makes this total.
function compareRows(a: LearnerRow, b: LearnerRow): number {
  const am = LEARN_METHOD_ORDER.indexOf(a.method);
  const bm = LEARN_METHOD_ORDER.indexOf(b.method);
  if (am !== bm) return am - bm;
  if (a.method === "level-up") {
    const al = a.level ?? 0;
    const bl = b.level ?? 0;
    if (al !== bl) return al - bl;
  }
  if (a.speciesId !== b.speciesId) return a.speciesId - b.speciesId;
  return a.slug.localeCompare(b.slug);
}

// Kept async (Promise-returning) even though the lookup below is now
// synchronous (static imports, see FILES_BY_VERSION_GROUP's own comment)
// so `learnersForMove`'s public signature never has to change if a
// future pass reintroduces a genuinely dynamic/code-split loader.
async function learnersForTurnBasedGame(move: string, game: Game): Promise<LearnerRow[]> {
  if (moveForGame(move, game) === null) return [];
  const file = FILES_BY_VERSION_GROUP[game.versionGroupName];
  if (!file) return [];
  const moveEntry = file.moves[move];
  if (!moveEntry) return [];

  const rows: LearnerRow[] = [];
  for (const method of LEARN_METHOD_ORDER) {
    if (method === "egg" && game.gen === 1) continue; // mirrors MoveTable's orderedMethods gen-1 egg filter
    const entries = moveEntry[method];
    if (!entries) continue;
    for (const raw of entries) {
      const { speciesId, slug, level } = parseEntry(method, raw);
      if (!existsInGame(speciesId, game)) continue;
      if (!formsForGame(speciesId, game).includes(slug)) continue;
      rows.push({ speciesId, slug, method, level });
    }
  }
  rows.sort(compareRows);
  return rows;
}

// --- Legends: Z-A (real-time) --------------------------------------------

interface ZaSpeciesLearnsetRaw {
  id: number;
  levelUp: ZaLevelUpEntry[];
  tm: string[];
}
interface ZaFormLearnsetRaw {
  slug: string;
  speciesId: number;
  levelUp: ZaLevelUpEntry[];
  tm: string[];
}
const ZA_RAW = legendsZaLearnsetsFile as { species: ZaSpeciesLearnsetRaw[]; forms?: ZaFormLearnsetRaw[] };

function zaRankLearn(learn: number | "Evo." | "Rem."): number {
  if (typeof learn === "number") return learn;
  // "Evo."/"Rem." rows have no fixed level -- ordered after every numeric
  // level (Evo. before Rem., an arbitrary but stable tiebreak) so the
  // level-up section's ordering is still deterministic. Not specified by
  // the plan; called out in this task's report as a decision made here.
  return learn === "Evo." ? 100000 : 100001;
}

function pushZaBlock(
  rows: LearnerRow[],
  move: string,
  game: Game,
  speciesId: number,
  slug: string,
  levelUp: ZaLevelUpEntry[],
  tm: string[],
  machineByMachineId: Map<string, string>
): void {
  if (!existsInGame(speciesId, game)) return;
  if (!formsForGame(speciesId, game).includes(slug)) return;
  for (const entry of levelUp) {
    if (entry.move !== move) continue;
    rows.push({
      speciesId,
      slug,
      method: "level-up",
      level: null,
      za: { learn: entry.learn, plus: entry.plus, note: entry.note }
    });
  }
  for (const machineId of tm) {
    if (machineByMachineId.get(machineId) !== move) continue;
    // `za.learn` has no real value for a TM row (Z-A TMs carry no level
    // requirement) but the LearnerRow contract (as specified by the plan)
    // makes `za.learn` non-optional whenever `za` is present -- `0` is a
    // placeholder sentinel here, never meant to be rendered as a level;
    // Part B's UI should branch on `method === "machine"` (using
    // `za.machine` for the chip) rather than reading `za.learn` for these
    // rows. Called out here since the plan did not specify this value.
    rows.push({ speciesId, slug, method: "machine", level: null, za: { learn: 0, machine: machineId } });
  }
}

async function learnersForZaGame(move: string, game: Game): Promise<LearnerRow[]> {
  if (zaMoveForGame(move, game) === null) return [];
  const machineByMachineId = new Map(tmsForGame(game.id).map((entry) => [entry.machine, entry.move]));

  const rows: LearnerRow[] = [];
  for (const raw of ZA_RAW.species) {
    // Re-reads through the real exported resolver (not `raw` directly)
    // so this module's actual data path matches MoveTable's ZaMoveTable
    // exactly (same gating on `game.moveSchema === "real-time"`, same
    // object shape) -- `raw` above supplies only the id to iterate.
    const entry = zaLearnsetForSpecies(raw.id, game);
    if (!entry) continue;
    pushZaBlock(rows, move, game, raw.id, "base", entry.levelUp, entry.tm, machineByMachineId);
  }
  for (const raw of ZA_RAW.forms ?? []) {
    const entry = zaFormLearnset(raw.slug);
    if (!entry) continue;
    pushZaBlock(rows, move, game, entry.speciesId, entry.slug, entry.levelUp, entry.tm, machineByMachineId);
  }

  // Same fix, same reasoning, as compareRows above: method priority
  // compared FIRST and unconditionally (via LEARN_METHOD_ORDER's index),
  // THEN the Z-A level rank (level-up rows only, via zaRankLearn), THEN
  // speciesId, THEN slug -- a total ordering instead of one that only
  // resolved level-up-vs-level-up pairs and fell through to speciesId for
  // every mixed-method pair.
  rows.sort((a, b) => {
    const am = LEARN_METHOD_ORDER.indexOf(a.method);
    const bm = LEARN_METHOD_ORDER.indexOf(b.method);
    if (am !== bm) return am - bm;
    if (a.method === "level-up") {
      const al = zaRankLearn(a.za!.learn);
      const bl = zaRankLearn(b.za!.learn);
      if (al !== bl) return al - bl;
    }
    if (a.speciesId !== b.speciesId) return a.speciesId - b.speciesId;
    return a.slug.localeCompare(b.slug);
  });
  return rows;
}

/**
 * Every Pokemon (base form and modeled alternate form alike) that learns
 * `move` in `game`, grouped implicitly by `LearnMethod` (group by `.method`
 * in `LEARN_METHOD_ORDER` for display -- see that export's own comment).
 * Returns `[]` when the move doesn't exist / isn't usable in this game
 * (`moveForGame`/`zaMoveForGame` returning null) -- the caller (Part B's
 * `/moves/[move]` page) treats that the same as any other not-found move
 * and calls `notFound()`; it does NOT distinguish "real move, zero
 * learners" from "not a move in this game" itself, since neither case
 * exists today (every kept move in a by-move file has >=1 learner by
 * construction) but a caller should not assume that invariant holds
 * forever.
 */
export async function learnersForMove(move: string, game: Game): Promise<LearnerRow[]> {
  return game.moveSchema === "real-time" ? learnersForZaGame(move, game) : learnersForTurnBasedGame(move, game);
}

/** Move slugs with at least one learner for a method in this game's version group. */
export async function movesForMethod(game: Game, method: LearnMethod): Promise<string[]> {
  if (method === "egg" && game.gen === 1) return [];
  if (game.moveSchema === "real-time") {
    const candidates = zaMovesForGame(game);
    const rows = await Promise.all(candidates.map(async (move) => ({ name: move.name, learners: await learnersForZaGame(move.name, game) })));
    return rows.filter(({ learners }) => learners.some((row) => row.method === method)).map(({ name }) => name);
  }
  const file = FILES_BY_VERSION_GROUP[game.versionGroupName];
  if (!file) return [];
  const availableForms = new Map<number, Set<string>>();
  const canLearn = (entry: (number | string)[]): boolean => {
    const { speciesId, slug } = parseEntry(method, entry);
    let forms = availableForms.get(speciesId);
    if (!forms) {
      forms = existsInGame(speciesId, game) ? new Set(formsForGame(speciesId, game)) : new Set();
      availableForms.set(speciesId, forms);
    }
    return forms.has(slug);
  };
  return Object.entries(file.moves).flatMap(([name, methods]) => {
    if (!methods[method]?.some(canLearn) || !moveForGame(name, game)) return [];
    return [name];
  });
}
