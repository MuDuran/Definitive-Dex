import redBlue from "@/data/tms/red-blue.json";
import yellow from "@/data/tms/yellow.json";
import goldSilver from "@/data/tms/gold-silver.json";
import crystal from "@/data/tms/crystal.json";
import rubySapphire from "@/data/tms/ruby-sapphire.json";
import emerald from "@/data/tms/emerald.json";
import fireredLeafgreen from "@/data/tms/firered-leafgreen.json";
import diamondPearl from "@/data/tms/diamond-pearl.json";
import platinum from "@/data/tms/platinum.json";
import heartgoldSoulsilver from "@/data/tms/heartgold-soulsilver.json";
import blackWhite from "@/data/tms/black-white.json";
import black2White2 from "@/data/tms/black-2-white-2.json";
import xy from "@/data/tms/x-y.json";
import omegaRubyAlphaSapphire from "@/data/tms/omega-ruby-alpha-sapphire.json";
import sunMoon from "@/data/tms/sun-moon.json";
import ultraSunUltraMoon from "@/data/tms/ultra-sun-ultra-moon.json";
import letsGoPikachuLetsGoEevee from "@/data/tms/lets-go-pikachu-lets-go-eevee.json";
import swordShield from "@/data/tms/sword-shield.json";
import brilliantDiamondShiningPearl from "@/data/tms/brilliant-diamond-shining-pearl.json";
import scarletViolet from "@/data/tms/scarlet-violet.json";
import legendsZa from "@/data/tms/legends-za.json";
import { GAMES } from "@/lib/games.ts";
import type { GameId, VersionGroupName } from "@/lib/games";

// TM/HM rosters for Generations I-III.
//
// This data is curated/committed rather than fetched at runtime: PokeAPI
// has no bulk "machines for version group X" endpoint, only a per-machine
// /machine/{id} record tying one {item, move, version_group} triple
// together, so building this roster means paginating /machine and
// /item to enumerate every machine and filtering by version group (see
// scripts/seed-tms.mjs). Doing that on every page load would mean
// hundreds of requests; instead it's done once at seed time and the
// result is committed to src/data/tms/. Bulbapedia's per-generation
// TM/HM lists were used as a tiebreaker/sanity-check against the
// PokeAPI-derived roster (see docs/DATA-SOURCES.md).
//
// Data is keyed by PokeAPI version group name, not by individual game,
// since paired games (red/blue, gold/silver, ruby-sapphire) share one
// TM/HM roster.

export interface TmEntry {
  machine: string;
  number: number;
  kind: "tm" | "hm" | "tr";
  move: string;
  /**
   * M15-B2 review (F3): which DLC wave this TM debuted/is exclusive to,
   * if any. Optional so every existing TM file (none of which have a
   * DLC split) stays byte-identical -- only Legends: Z-A's tm108-tm160
   * (the Mega Dimension DLC's PokeAPI version group) set this today.
   */
  dlc?: "mega-dimension";
}

const FILES_BY_VERSION_GROUP: Record<VersionGroupName, TmEntry[]> = {
  "red-blue": redBlue as TmEntry[],
  yellow: yellow as TmEntry[],
  "gold-silver": goldSilver as TmEntry[],
  crystal: crystal as TmEntry[],
  "ruby-sapphire": rubySapphire as TmEntry[],
  emerald: emerald as TmEntry[],
  "firered-leafgreen": fireredLeafgreen as TmEntry[],
  "diamond-pearl": diamondPearl as TmEntry[],
  platinum: platinum as TmEntry[],
  "heartgold-soulsilver": heartgoldSoulsilver as TmEntry[],
  "black-white": blackWhite as TmEntry[],
  "black-2-white-2": black2White2 as TmEntry[],
  "x-y": xy as TmEntry[],
  "omega-ruby-alpha-sapphire": omegaRubyAlphaSapphire as TmEntry[],
  "sun-moon": sunMoon as TmEntry[],
  "ultra-sun-ultra-moon": ultraSunUltraMoon as TmEntry[],
  "lets-go-pikachu-lets-go-eevee": letsGoPikachuLetsGoEevee as TmEntry[],
  "sword-shield": swordShield as TmEntry[],
  // M14-c: BDSP's 100 TMs (0 HMs, 0 TRs), curated from Bulbapedia --
  // PokeAPI's /machine has no usable BDSP records (a stray, incomplete,
  // misleadingly-labeled 17-record fragment; see scripts/seed-tms.mjs's
  // seedBrilliantDiamondShiningPearl() header comment for why it isn't
  // used). No GAMES entry references this key yet (M14-e registers
  // brilliant-diamond/shining-pearl) -- see the totality-assertion
  // comment below for why a `[]` placeholder must never reach a game
  // that declares capabilities.hasTms.
  "brilliant-diamond-shining-pearl": brilliantDiamondShiningPearl as TmEntry[],
  // Legends: Arceus genuinely has no TMs/HMs/TRs at all (the Pokétch's
  // Hidden Moves app replaces HMs; there is no machine mechanic at all)
  // -- this key is expected to stay `[]` permanently, not a placeholder
  // awaiting data. M14-e's legends-arceus GAMES entry will declare
  // capabilities.hasTms: false, so the totality assertion below never
  // fires for it.
  "legends-arceus": [],
  // M15-A3: Scarlet/Violet's real 229-TM roster (post-Indigo-Disk union
  // of PokeAPI's scarlet-violet/the-teal-mask/the-indigo-disk version
  // groups -- see scripts/seed-tms.mjs's seedScarletViolet() header
  // comment). No GAMES entry references this key yet (Scarlet/Violet
  // aren't registered as games -- staged ahead of registration, same
  // pattern as brilliant-diamond-shining-pearl before M14-e), so the
  // totality assertion below never fires for it.
  "scarlet-violet": scarletViolet as TmEntry[],
  // M15-0: placeholders for the remaining Gen IX version groups (types
  // only, src/lib/games.ts). "the-teal-mask" / "the-indigo-disk" are
  // NOT separate output files -- their TM data is folded into
  // scarlet-violet's roster above (they're DLC re-record version groups,
  // not separate games); left as empty placeholders since nothing
  // resolves through these two SpriteKey-style entries directly. No
  // GAMES entry references either key yet.
  "the-teal-mask": [],
  "the-indigo-disk": [],
  // M15-B2: Legends: Z-A's real 160-TM roster (union of PokeAPI's
  // legends-za (tm01-tm107) + mega-dimension (tm108-tm160) version
  // groups -- see scripts/seed-tms.mjs's seedLegendsZa() header
  // comment). No GAMES entry references this key yet (legends-za isn't
  // registered as a game -- staged ahead of registration, same pattern
  // as scarlet-violet before its own registration), so the totality
  // assertion below never fires for it.
  "legends-za": legendsZa as TmEntry[],
  // "mega-dimension" is Legends: Z-A's Mega Dimension DLC -- a PokeAPI
  // version group, not a separate core-series game (see the M15 plan's
  // VersionGroupName table) -- so it stays `[]` permanently, exactly
  // like the-teal-mask/the-indigo-disk above: its TM slots (tm108-160)
  // are folded into legends-za's roster, not a distinct file. No GAMES
  // entry will ever reference this key.
  "mega-dimension": []
};

// This Record<GameId, true> literal is checked for totality by the
// compiler: if a new GameId variant is ever added to src/lib/games.ts
// without a corresponding key here, this line fails to compile. Its
// keys (not its values) are what's used below.
const ALL_GAME_IDS_TOTALITY_CHECK: Record<GameId, true> = {
  red: true,
  blue: true,
  yellow: true,
  gold: true,
  silver: true,
  crystal: true,
  // M17-A: Ruby and Sapphire split into two GameIds.
  ruby: true,
  sapphire: true,
  emerald: true,
  firered: true,
  leafgreen: true,
  diamond: true,
  pearl: true,
  platinum: true,
  heartgold: true,
  soulsilver: true,
  black: true,
  white: true,
  "black-2": true,
  "white-2": true,
  x: true,
  y: true,
  "omega-ruby": true,
  "alpha-sapphire": true,
  sun: true,
  moon: true,
  "ultra-sun": true,
  "ultra-moon": true,
  "lets-go-pikachu": true,
  "lets-go-eevee": true,
  sword: true,
  shield: true,
  "brilliant-diamond": true,
  "shining-pearl": true,
  "legends-arceus": true,
  scarlet: true,
  violet: true,
  "legends-za": true
};
const ALL_GAME_IDS = Object.keys(ALL_GAME_IDS_TOTALITY_CHECK) as GameId[];

const VERSION_GROUP_BY_GAME_PARTIAL: Partial<Record<GameId, VersionGroupName>> = GAMES.reduce<Partial<Record<GameId, VersionGroupName>>>(
  (acc, g) => {
    acc[g.id] = g.versionGroupName;
    return acc;
  },
  {}
);

// Runtime completeness assertion: every GameId (per the totality check
// above) must have a versionGroupName supplied by the GAMES registry.
// Catches a GAMES entry that's missing/misconfigured at module init
// rather than resolving to `undefined` silently at lookup time.
for (const id of ALL_GAME_IDS) {
  if (VERSION_GROUP_BY_GAME_PARTIAL[id] === undefined) {
    throw new Error(`src/lib/tms.ts: no versionGroupName found for game "${id}" in the GAMES registry`);
  }
}

const VERSION_GROUP_BY_GAME = VERSION_GROUP_BY_GAME_PARTIAL as Record<GameId, VersionGroupName>;

// Runtime completeness assertion (mirrors src/lib/moves.ts's roster/
// override totality guard): a `[]` placeholder in FILES_BY_VERSION_GROUP
// (added to keep that Record total over the VersionGroupName union
// before real data lands -- see the BDSP/Legends: Arceus comment above)
// must never be silently served to a game that actually claims to have
// TMs. Catches a future GAMES entry wired to a not-yet-seeded version
// group at module init instead of rendering an empty TM list forever.
for (const game of GAMES) {
  if (game.capabilities.hasTms && FILES_BY_VERSION_GROUP[game.versionGroupName].length === 0) {
    throw new Error(
      `src/lib/tms.ts: game "${game.id}" declares capabilities.hasTms but its version group "${game.versionGroupName}" has no TM/HM/TR data`
    );
  }
}

const MOVE_MAPS_BY_VERSION_GROUP = new Map<string, Map<string, TmEntry>>(
  Object.entries(FILES_BY_VERSION_GROUP).map(([vg, entries]) => [
    vg,
    new Map(entries.map((e) => [e.move, e]))
  ])
);

// Returns the full TM/HM roster for a game, sorted TMs-then-HMs by
// number (the order the data was seeded in).
export function tmsForGame(gameId: GameId): TmEntry[] {
  const vg = VERSION_GROUP_BY_GAME[gameId];
  return FILES_BY_VERSION_GROUP[vg].slice();
}

// Looks up which machine (if any) teaches a given move in a game.
// Returns null if the move isn't taught by any TM/HM in that game.
export function machineForMove(move: string, gameId: GameId): TmEntry | null {
  const vg = VERSION_GROUP_BY_GAME[gameId];
  return MOVE_MAPS_BY_VERSION_GROUP.get(vg)?.get(move) ?? null;
}
