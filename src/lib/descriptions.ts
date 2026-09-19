// U6 Part A -- generation-accurate ability/move tooltip text (plan
// feedback items 5-6: hover an ability/move -> popup with its
// description). English only -- PokeAPI has no pt-BR flavor text for
// either resource (same gap src/components/detail/FlavorText.tsx already
// discloses via `detail.flavorEnglishOnly`); Part B's Tooltip component
// is expected to render the same `preview.tooltip.englishOnly` note on
// the pt locale, the way FlavorText already does.
//
// `import "server-only"` below, mirroring src/lib/learnset-index.ts (this
// project's own precedent for a data module whose committed JSON runs
// into the hundreds of KB and must never reach a client bundle -- see
// that file's own header comment for the full reasoning). No client
// component may import this module.
//
// Source data: src/data/descriptions/moves/<vg>.json (21 turn-based
// version groups + legends-za.json, seeded by scripts/seed-descriptions.mjs
// from the local PokeAPI cache and scripts/seed-za-move-descriptions.mjs
// from Bulbapedia respectively) and src/data/descriptions/abilities/<vg>.json
// (15 version groups whose games have abilities, seeded by
// scripts/seed-descriptions.mjs). See those two seeders' own header
// comments for the exact fallback/resolution rules baked into the
// committed files -- this module does no further fallback logic of its
// own beyond what's already resolved in the data; it only applies the
// SAME per-game move/ability usability gating every other data module in
// this project already applies (moveForGame/zaMoveForGame,
// gameHasAbilities), mirroring src/lib/learnset-index.ts's own
// `learnersForMove` gating style.
//
// Static literal @/data-path imports (NOT a dynamic per-vg loader) --
// same deviation, same reasoning, as learnset-index.ts's own header
// comment: scripts/verify-seeders.mjs's check 2/3 only recognizes a
// literal, statically-written import statement naming a JSON path, and
// this project's own convention for a comparably-sized per-version-group
// file cluster (tms.ts, moves.ts, learnset-index.ts) is static imports,
// not dynamic code-splitting. (This paragraph deliberately does not spell
// out that literal import syntax itself -- doing so would match
// verify-seeders.mjs's own detection regex and register as a phantom
// extra import of a nonexistent path.)
import "server-only";
import type { Game, VersionGroupName } from "@/lib/games.ts";
import { gameHasAbilities } from "@/lib/games.ts";
import { moveForGame, zaMoveForGame } from "@/lib/moves.ts";

export interface Description {
  text: string;
  from: VersionGroupName | "legends-za";
}

interface DescriptionFile {
  source: string;
  capturedAt: string;
  versionGroup: string;
  entries: Record<string, Description>;
}

// --- Move description files (21 turn-based + legends-za) ---------------
import moveRedBlue from "@/data/descriptions/moves/red-blue.json";
import moveYellow from "@/data/descriptions/moves/yellow.json";
import moveGoldSilver from "@/data/descriptions/moves/gold-silver.json";
import moveCrystal from "@/data/descriptions/moves/crystal.json";
import moveRubySapphire from "@/data/descriptions/moves/ruby-sapphire.json";
import moveEmerald from "@/data/descriptions/moves/emerald.json";
import moveFireredLeafgreen from "@/data/descriptions/moves/firered-leafgreen.json";
import moveDiamondPearl from "@/data/descriptions/moves/diamond-pearl.json";
import movePlatinum from "@/data/descriptions/moves/platinum.json";
import moveHeartgoldSoulsilver from "@/data/descriptions/moves/heartgold-soulsilver.json";
import moveBlackWhite from "@/data/descriptions/moves/black-white.json";
import moveBlack2White2 from "@/data/descriptions/moves/black-2-white-2.json";
import moveXY from "@/data/descriptions/moves/x-y.json";
import moveOmegaRubyAlphaSapphire from "@/data/descriptions/moves/omega-ruby-alpha-sapphire.json";
import moveSunMoon from "@/data/descriptions/moves/sun-moon.json";
import moveUltraSunUltraMoon from "@/data/descriptions/moves/ultra-sun-ultra-moon.json";
import moveLetsGo from "@/data/descriptions/moves/lets-go-pikachu-lets-go-eevee.json";
import moveSwordShield from "@/data/descriptions/moves/sword-shield.json";
import moveBDSP from "@/data/descriptions/moves/brilliant-diamond-shining-pearl.json";
import moveLegendsArceus from "@/data/descriptions/moves/legends-arceus.json";
import moveScarletViolet from "@/data/descriptions/moves/scarlet-violet.json";
import moveLegendsZA from "@/data/descriptions/moves/legends-za.json";

const MOVE_FILES_BY_VG: Record<string, DescriptionFile> = {
  "red-blue": moveRedBlue as DescriptionFile,
  yellow: moveYellow as DescriptionFile,
  "gold-silver": moveGoldSilver as DescriptionFile,
  crystal: moveCrystal as DescriptionFile,
  "ruby-sapphire": moveRubySapphire as DescriptionFile,
  emerald: moveEmerald as DescriptionFile,
  "firered-leafgreen": moveFireredLeafgreen as DescriptionFile,
  "diamond-pearl": moveDiamondPearl as DescriptionFile,
  platinum: movePlatinum as DescriptionFile,
  "heartgold-soulsilver": moveHeartgoldSoulsilver as DescriptionFile,
  "black-white": moveBlackWhite as DescriptionFile,
  "black-2-white-2": moveBlack2White2 as DescriptionFile,
  "x-y": moveXY as DescriptionFile,
  "omega-ruby-alpha-sapphire": moveOmegaRubyAlphaSapphire as DescriptionFile,
  "sun-moon": moveSunMoon as DescriptionFile,
  "ultra-sun-ultra-moon": moveUltraSunUltraMoon as DescriptionFile,
  "lets-go-pikachu-lets-go-eevee": moveLetsGo as DescriptionFile,
  "sword-shield": moveSwordShield as DescriptionFile,
  "brilliant-diamond-shining-pearl": moveBDSP as DescriptionFile,
  "legends-arceus": moveLegendsArceus as DescriptionFile,
  "scarlet-violet": moveScarletViolet as DescriptionFile,
  "legends-za": moveLegendsZA as DescriptionFile
};

// --- Ability description files (15 version groups with abilities) ------
import abilityRubySapphire from "@/data/descriptions/abilities/ruby-sapphire.json";
import abilityEmerald from "@/data/descriptions/abilities/emerald.json";
import abilityFireredLeafgreen from "@/data/descriptions/abilities/firered-leafgreen.json";
import abilityDiamondPearl from "@/data/descriptions/abilities/diamond-pearl.json";
import abilityPlatinum from "@/data/descriptions/abilities/platinum.json";
import abilityHeartgoldSoulsilver from "@/data/descriptions/abilities/heartgold-soulsilver.json";
import abilityBlackWhite from "@/data/descriptions/abilities/black-white.json";
import abilityBlack2White2 from "@/data/descriptions/abilities/black-2-white-2.json";
import abilityXY from "@/data/descriptions/abilities/x-y.json";
import abilityOmegaRubyAlphaSapphire from "@/data/descriptions/abilities/omega-ruby-alpha-sapphire.json";
import abilitySunMoon from "@/data/descriptions/abilities/sun-moon.json";
import abilityUltraSunUltraMoon from "@/data/descriptions/abilities/ultra-sun-ultra-moon.json";
import abilitySwordShield from "@/data/descriptions/abilities/sword-shield.json";
import abilityBDSP from "@/data/descriptions/abilities/brilliant-diamond-shining-pearl.json";
import abilityScarletViolet from "@/data/descriptions/abilities/scarlet-violet.json";

const ABILITY_FILES_BY_VG: Partial<Record<string, DescriptionFile>> = {
  "ruby-sapphire": abilityRubySapphire as DescriptionFile,
  emerald: abilityEmerald as DescriptionFile,
  "firered-leafgreen": abilityFireredLeafgreen as DescriptionFile,
  "diamond-pearl": abilityDiamondPearl as DescriptionFile,
  platinum: abilityPlatinum as DescriptionFile,
  "heartgold-soulsilver": abilityHeartgoldSoulsilver as DescriptionFile,
  "black-white": abilityBlackWhite as DescriptionFile,
  "black-2-white-2": abilityBlack2White2 as DescriptionFile,
  "x-y": abilityXY as DescriptionFile,
  "omega-ruby-alpha-sapphire": abilityOmegaRubyAlphaSapphire as DescriptionFile,
  "sun-moon": abilitySunMoon as DescriptionFile,
  "ultra-sun-ultra-moon": abilityUltraSunUltraMoon as DescriptionFile,
  "sword-shield": abilitySwordShield as DescriptionFile,
  "brilliant-diamond-shining-pearl": abilityBDSP as DescriptionFile,
  "scarlet-violet": abilityScarletViolet as DescriptionFile
};

/**
 * Every move usable in `game` (i.e. `moveForGame`/`zaMoveForGame` returns
 * non-null for it) mapped to its generation-accurate description. A move
 * with seeded text but that this game's roster/override layer excludes
 * (src/lib/moves.ts's moveRoster/moveOverrides) is correctly absent here,
 * mirroring MoveTable/MoveCatalog's own usability gating. The five
 * "Torque" moves with zero upstream PokeAPI text anywhere (see
 * scripts/seed-descriptions.mjs's KNOWN_NO_TEXT_MOVES) are absent from
 * every file's `entries` regardless of usability, so they are naturally
 * absent from this map's result too -- not a bug, a disclosed data gap.
 */
export function moveDescriptionsForGame(game: Game): Record<string, Description> {
  const file = MOVE_FILES_BY_VG[game.versionGroupName];
  if (!file) return {};
  const out: Record<string, Description> = {};
  if (game.moveSchema === "real-time") {
    for (const name of Object.keys(file.entries)) {
      if (zaMoveForGame(name, game) !== null) out[name] = file.entries[name];
    }
    return out;
  }
  for (const name of Object.keys(file.entries)) {
    if (moveForGame(name, game) !== null) out[name] = file.entries[name];
  }
  return out;
}

/** {} for a game without abilities (`gameHasAbilities(game) === false`) --
 * matches the plan's contract exactly. Otherwise every ability seeded for
 * that game's version group (already generation-scoped at seed time, see
 * scripts/seed-descriptions.mjs's `abilityNamesForGen`), unfiltered
 * further (this project has no per-game ability roster mechanic the way
 * moves have moveRoster). */
export function abilityDescriptionsForGame(game: Game): Record<string, Description> {
  if (!gameHasAbilities(game)) return {};
  const file = ABILITY_FILES_BY_VG[game.versionGroupName];
  return file ? { ...file.entries } : {};
}

/** Single-move lookup, gated the same way as `moveDescriptionsForGame`. */
export function moveDescription(name: string, game: Game): Description | null {
  const file = MOVE_FILES_BY_VG[game.versionGroupName];
  if (!file) return null;
  const usable = game.moveSchema === "real-time" ? zaMoveForGame(name, game) !== null : moveForGame(name, game) !== null;
  if (!usable) return null;
  return file.entries[name] ?? null;
}

/** Single-ability lookup, gated the same way as `abilityDescriptionsForGame`. */
export function abilityDescription(name: string, game: Game): Description | null {
  if (!gameHasAbilities(game)) return null;
  const file = ABILITY_FILES_BY_VG[game.versionGroupName];
  if (!file) return null;
  return file.entries[name] ?? null;
}
