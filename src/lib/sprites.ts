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
import xy from "@/data/sprites/x-y.json";
import omegarubyAlphasapphire from "@/data/sprites/omegaruby-alphasapphire.json";
import ultraSunUltraMoon from "@/data/sprites/ultra-sun-ultra-moon.json";
import brilliantDiamondShiningPearl from "@/data/sprites/brilliant-diamond-shining-pearl.json";
import scarletViolet from "@/data/sprites/scarlet-violet.json";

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
  | "black-white"
  | "x-y"
  | "omegaruby-alphasapphire"
  | "ultra-sun-ultra-moon"
  | "brilliant-diamond-shining-pearl"
  | "scarlet-violet";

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
  "black-white": blackWhite as Record<string, string>,
  "x-y": xy as Record<string, string>,
  "omegaruby-alphasapphire": omegarubyAlphasapphire as Record<string, string>,
  "ultra-sun-ultra-moon": ultraSunUltraMoon as Record<string, string>,
  // Brilliant Diamond/Shining Pearl (M14-c review addition): real BDSP
  // art, ids 1-493 exactly (GEN_MAX_SPECIES[4], BDSP's own national-cap
  // availability boundary) -- see scripts/seed-sprites.mjs's KEYS entry
  // for this key and the GAME_SPRITE_KEY comment below for why no game
  // resolves to it yet.
  "brilliant-diamond-shining-pearl": brilliantDiamondShiningPearl as Record<string, string>,
  // Scarlet/Violet (M15-A3): real Gen IX art, SPARSE -- only 733 of the
  // 1025 base national ids (GEN_MAX_SPECIES[9]) have art under this key,
  // exactly matching src/data/species/scarlet-violet-availability.json's
  // availableSpeciesIds (species genuinely absent from Scarlet/Violet
  // have no entry here) -- see scripts/seed-sprites.mjs's KEYS entry and
  // verify-sprites.mjs's cross-check for this key. No GAME_SPRITE_KEY
  // entry maps to it yet (Scarlet/Violet aren't registered as games; a
  // future milestone, per this task's brief "A5", maps scarlet/violet,
  // and legends-za has no sprite bucket of its own at all -- see
  // GAME_SPRITE_KEY's comment below), same staging pattern
  // brilliant-diamond-shining-pearl used before M14-e's registration.
  "scarlet-violet": scarletViolet as Record<string, string>
};

const DEFAULT_SPRITES: Record<string, string> = defaultSprites as Record<string, string>;

// Game id -> its sprite key. Kept here (not on Game in games.ts) because
// this is purely a sprite-lookup concern, not part of the game registry.
//
// Partial (not total) as of M12: Let's Go Pikachu/Eevee deliberately have
// NO entry here -- PokeAPI has no dedicated lets-go-pikachu-lets-go-eevee
// sprite generation key, so spriteForGame falls straight through to
// DEFAULT_SPRITES for those two games (see spriteForGame below) rather
// than resolving through a same-generation sibling chain the way every
// other game does. All four Alola games (Sun/Moon/Ultra Sun/Ultra Moon)
// map to the SAME key, "ultra-sun-ultra-moon" -- PokeAPI has no separate
// "sun-moon" sprite generation entry (confirmed live), so Sun/Moon reuse
// the Ultra Sun/Ultra Moon art the same way Diamond/Pearl reuse
// "diamond-pearl" for both games.
const GAME_SPRITE_KEY: Partial<Record<GameId, SpriteKey>> = {
  red: "red-blue",
  blue: "red-blue",
  yellow: "yellow",
  gold: "gold",
  silver: "silver",
  crystal: "crystal",
  // M17-A: Ruby and Sapphire were split into two GameIds; both still
  // share the one "ruby-sapphire" sprite key (a PokeAPI generation-key
  // bucket, not a GameId) the same way diamond/pearl share "diamond-pearl"
  // below.
  ruby: "ruby-sapphire",
  sapphire: "ruby-sapphire",
  emerald: "emerald",
  firered: "firered-leafgreen",
  leafgreen: "firered-leafgreen",
  diamond: "diamond-pearl",
  pearl: "diamond-pearl",
  platinum: "platinum",
  heartgold: "heartgold-soulsilver",
  soulsilver: "heartgold-soulsilver",
  black: "black-white",
  white: "black-white",
  "black-2": "black-white",
  "white-2": "black-white",
  x: "x-y",
  y: "x-y",
  "omega-ruby": "omegaruby-alphasapphire",
  "alpha-sapphire": "omegaruby-alphasapphire",
  sun: "ultra-sun-ultra-moon",
  moon: "ultra-sun-ultra-moon",
  "ultra-sun": "ultra-sun-ultra-moon",
  "ultra-moon": "ultra-sun-ultra-moon",
  // Brilliant Diamond/Shining Pearl (M14-e): both paired games share the
  // one BDSP sprite key, same pattern as diamond/pearl -> diamond-pearl
  // above.
  "brilliant-diamond": "brilliant-diamond-shining-pearl",
  "shining-pearl": "brilliant-diamond-shining-pearl",
  // Scarlet/Violet (M15-A5): both paired games share the one
  // scarlet-violet sprite key, same pattern as diamond/pearl and BDSP
  // above. The key's own data file is sparse (292 of the 1025 national
  // ids missing an official-artwork entry, mostly pre-Gen-IX species
  // PokeAPI never generated Scarlet/Violet box art for) -- callers fall
  // through to default.json art for those ids via the normal per-id
  // sprite resolution miss path, same as every other sparse key.
  scarlet: "scarlet-violet",
  violet: "scarlet-violet"
  // lets-go-pikachu / lets-go-eevee intentionally omitted -- see the
  // comment above this map.
  //
  // legends-arceus intentionally has and will have NO key: verified live
  // against /pokemon/{id}'s sprites.versions payload (ids 1, 25, 387,
  // 493, 494, 899) that PokeAPI has no "legends-arceus" key at all under
  // sprites.versions["generation-viii"] for any sampled id -- unlike
  // brilliant-diamond-shining-pearl (see below), there is no real bucket
  // to wire up, so legends-arceus will fall through to default.json
  // permanently, not just until a future task gets to it.
  //
  // Sprite key "scarlet-violet" (src/data/sprites/scarlet-violet.json)
  // is seeded and staged as of this milestone, but deliberately has NO
  // entries in this map yet -- Scarlet and Violet aren't registered as
  // games in src/lib/games.ts (no GameId exists for either to be a key
  // here). A future milestone should map both Scarlet's and Violet's
  // GameIds to this sprite key once those games are registered, the same
  // way M14-e added the brilliant-diamond/shining-pearl pair above.
  // Separately, the Legends Z-A game has no sprite bucket of its own at
  // all (unlike this milestone's scarlet-violet key, which at least has
  // a real, seeded bucket already) -- verify live before wiring any
  // entry for it into this map.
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
  ["black-white"],
  ["x-y", "omegaruby-alphasapphire"],
  // Gen VII (M12): only one sprite key exists (ultra-sun-ultra-moon,
  // shared by all four Alola games) -- a single-element list with no
  // siblings to fall back through, same shape as black-white above.
  // Let's Go Pikachu/Eevee have no key at all (see GAME_SPRITE_KEY), so
  // there's no group for them here either.
  ["ultra-sun-ultra-moon"],
  // Brilliant Diamond/Shining Pearl (M14-c review addition): only one
  // sprite key (shared by both paired games, once M14-e's GAME_SPRITE_KEY
  // entries exist) -- a single-element list with no siblings to fall
  // back through, same shape as black-white/ultra-sun-ultra-moon above.
  // Legends: Arceus has no key at all (see GAME_SPRITE_KEY's comment), so
  // there's no group for it here either.
  ["brilliant-diamond-shining-pearl"],
  // Scarlet/Violet (M15-A3): only one sprite key exists so far (shared by
  // both paired games once a future milestone's GAME_SPRITE_KEY entries
  // exist) -- a single-element list with no siblings to fall back
  // through, same shape as every other single-key generation group
  // above. legends-za has no key of its own (see GAME_SPRITE_KEY's
  // comment below), so there's no group for it here either.
  ["scarlet-violet"]
];

const SIBLING_KEYS: Record<SpriteKey, SpriteKey[]> = Object.fromEntries(
  GENERATION_KEYS.flatMap((keys) => keys.map((key) => [key, keys.filter((k) => k !== key)]))
) as Record<SpriteKey, SpriteKey[]>;

// Returns undefined for a game with no sprite key at all (Let's Go
// Pikachu/Eevee, M12) -- spriteForGame below falls straight through to
// DEFAULT_SPRITES for those.
export function spriteKeyForGame(game: Game): SpriteKey | undefined {
  return GAME_SPRITE_KEY[game.id];
}

export function spriteForGame(nationalId: number, game: Game): string | null {
  const id = String(nationalId);
  const key = spriteKeyForGame(game);

  if (key) {
    const exact = SPRITE_DATA[key][id];
    if (exact) return exact;

    for (const sibling of SIBLING_KEYS[key]) {
      const spriteFromSibling = SPRITE_DATA[sibling][id];
      if (spriteFromSibling) return spriteFromSibling;
    }
  }

  return DEFAULT_SPRITES[id] ?? null;
}
