import type { Game, GameId } from "@/lib/games";

import crystal from "@/data/sprites/crystal.json";
import defaultSprites from "@/data/sprites/default.json";
import emerald from "@/data/sprites/emerald.json";
import fireredLeafgreen from "@/data/sprites/firered-leafgreen.json";
import gold from "@/data/sprites/gold.json";
import redBlue from "@/data/sprites/red-blue.json";
import rubySapphire from "@/data/sprites/ruby-sapphire.json";
import silver from "@/data/sprites/silver.json";
import yellow from "@/data/sprites/yellow.json";
import diamondPearl from "@/data/sprites/diamond-pearl.json";
import platinum from "@/data/sprites/platinum.json";
import heartgoldSoulsilver from "@/data/sprites/heartgold-soulsilver.json";
import blackWhite from "@/data/sprites/black-white.json";

// Per-game sprite resolution for Generations I-III.
//
// PokeAPI's default sprite (sprites.front_default) is always the CURRENT
// artwork, which is wrong for this app: a Red/Blue player should see the
// blocky Gen I sprite, not the modern one. PokeAPI does expose historical
// art, but nested per-game under sprites.versions[<generation>][<key>],
// which is impractical to fetch live per-render. So this reads from
// curated per-key data (src/data/sprites/{key}.json, seeded from PokeAPI
// -- see scripts/seed-sprites.mjs) keyed by national id instead.
//
// For the five Gen I/II keys (red-blue, yellow, gold, silver, crystal),
// the seeded URL is PokeAPI's front_transparent variant, not
// front_default -- front_default for those generations is an opaque
// palette PNG with a solid white background, while front_transparent is
// the same artwork with a real transparent background. Gen III keys
// (ruby-sapphire, emerald, firered-leafgreen) and default.json are
// unaffected: their front_default is already RGBA/transparent. See the
// NOTE block in scripts/seed-sprites.mjs and docs/DATA-SOURCES.md.
//
// Each key only covers the ids that actually existed in that key's game
// (e.g. red-blue/yellow top out at #151; and PokeAPI's own data for
// firered-leafgreen is sparse -- only 1-151 plus a couple of stragglers,
// see the NOTE in seed-sprites.mjs). spriteForGame therefore falls back
// through progressively less game-accurate sources:
//
//   1. the exact sprite key for this game (e.g. "gold" for Pokémon Gold)
//   2. a same-generation sibling key, in this fixed order:
//        - generation-i:   red-blue -> yellow
//        - generation-ii:  gold -> silver -> crystal
//        - generation-iii: ruby-sapphire -> emerald -> firered-leafgreen
//      (a missing sprite for a species usually means it wasn't
//      catchable/visible in that particular game, not that no Gen I/II/III
//      art exists for it at all -- a sibling from the same era is a much
//      closer match than jumping straight to the modern sprite)
//   3. default.json, the modern sprites.front_default (last resort)
//   4. null, if somehow nothing has ever had a sprite for this id

export type SpriteKey =
  | "red-blue"
  | "yellow"
  | "gold"
  | "silver"
  | "crystal"
  | "ruby-sapphire"
  | "emerald"
  | "firered-leafgreen"
  | "diamond-pearl"
  | "platinum"
  | "heartgold-soulsilver"
  | "black-white";

const SPRITE_DATA: Record<SpriteKey, Record<string, string>> = {
  "red-blue": redBlue as Record<string, string>,
  yellow: yellow as Record<string, string>,
  gold: gold as Record<string, string>,
  silver: silver as Record<string, string>,
  crystal: crystal as Record<string, string>,
  "ruby-sapphire": rubySapphire as Record<string, string>,
  emerald: emerald as Record<string, string>,
  "firered-leafgreen": fireredLeafgreen as Record<string, string>,
  "diamond-pearl": diamondPearl as Record<string, string>,
  platinum: platinum as Record<string, string>,
  "heartgold-soulsilver": heartgoldSoulsilver as Record<string, string>,
  "black-white": blackWhite as Record<string, string>
};

const DEFAULT_SPRITES: Record<string, string> = defaultSprites as Record<string, string>;

// Game id -> its sprite key. Kept here (not on Game in games.ts) because
// this is purely a sprite-lookup concern, not part of the game registry.
//
// NOTE (M10 Task c): black/white/black-2/white-2 are not GameId members
// yet (that's the M10 flip step, not this task -- games.ts is a
// must-not-touch file here), so this Record<GameId, SpriteKey> cannot
// gain a "black-white" entry today even though the sprite data and
// SpriteKey member both already exist above. spriteForGame is
// unreachable for those games until the flip; at that point add
// `black: "black-white", white: "black-white", black2: "black-white",
// white2: "black-white"` here, mirroring how diamond/pearl were added in
// M9c.
const GAME_SPRITE_KEY: Record<GameId, SpriteKey> = {
  red: "red-blue",
  blue: "red-blue",
  yellow: "yellow",
  gold: "gold",
  silver: "silver",
  crystal: "crystal",
  "ruby-sapphire": "ruby-sapphire",
  emerald: "emerald",
  firered: "firered-leafgreen",
  leafgreen: "firered-leafgreen",
  diamond: "diamond-pearl",
  pearl: "diamond-pearl",
  platinum: "platinum",
  heartgold: "heartgold-soulsilver",
  soulsilver: "heartgold-soulsilver"
};

// Same-generation sprite keys, each list ordered starting from the key
// itself; used to build each key's sibling fallback chain (itself
// excluded, order preserved) below.
// Generation V (added M10 Task c): only one sprite key exists so far
// (black-white; black-2-white-2 games map to it once registered, same
// as diamond/pearl sharing diamond-pearl above), so its group is a
// single-element list with no siblings to fall back through yet.
const GENERATION_KEYS: SpriteKey[][] = [
  ["red-blue", "yellow"],
  ["gold", "silver", "crystal"],
  ["ruby-sapphire", "emerald", "firered-leafgreen"],
  ["diamond-pearl", "platinum", "heartgold-soulsilver"],
  ["black-white"]
];

const SIBLING_KEYS: Record<SpriteKey, SpriteKey[]> = Object.fromEntries(
  GENERATION_KEYS.flatMap((keys) => keys.map((key) => [key, keys.filter((k) => k !== key)]))
) as Record<SpriteKey, SpriteKey[]>;

export function spriteKeyForGame(game: Game): SpriteKey {
  return GAME_SPRITE_KEY[game.id];
}

export function spriteForGame(nationalId: number, game: Game): string | null {
  const id = String(nationalId);
  const key = spriteKeyForGame(game);

  const exact = SPRITE_DATA[key][id];
  if (exact) return exact;

  for (const sibling of SIBLING_KEYS[key]) {
    const spriteFromSibling = SPRITE_DATA[sibling][id];
    if (spriteFromSibling) return spriteFromSibling;
  }

  return DEFAULT_SPRITES[id] ?? null;
}
