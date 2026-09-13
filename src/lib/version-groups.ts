// PokeAPI version-group name -> generation number.
//
// Sibling table: scripts/seed-moves.mjs's VG_GEN (~L57-85). Keep both in
// sync -- this file must stay free of any import (loaded raw by Node's TS
// type-stripping via src/lib/evolution.ts, see that module's header
// comment), so it can't import scripts/lib/gen-config.mjs or the other way
// around; a change to one must be mirrored in the other by hand.
export const VERSION_GROUP_GEN: Record<string, number> = {
  "red-blue": 1,
  yellow: 1,
  "gold-silver": 2,
  crystal: 2,
  "ruby-sapphire": 3,
  emerald: 3,
  "firered-leafgreen": 3,
  colosseum: 3,
  xd: 3,
  "diamond-pearl": 4,
  platinum: 4,
  "heartgold-soulsilver": 4,
  "black-white": 5,
  "black-2-white-2": 5,
  "x-y": 6,
  "omega-ruby-alpha-sapphire": 6,
  "sun-moon": 7,
  "ultra-sun-ultra-moon": 7,
  "lets-go-pikachu-lets-go-eevee": 7,
  "sword-shield": 8,
  "the-isle-of-armor": 8,
  "the-crown-tundra": 8,
  // Live-verified 2026-09-12 (GET https://pokeapi.co/api/v2/version-group/
  // brilliant-diamond-shining-pearl, id 23): PokeAPI's actual key is
  // "brilliant-diamond-shining-pearl", NOT "brilliant-diamond-and-shining-
  // pearl" (the wrong spelling this table and seed-moves.mjs's VG_GEN both
  // carried before M14-0 -- harmless until now because no past_values
  // entry used it). Fixed here and in VG_GEN together (structurally gated).
  "brilliant-diamond-shining-pearl": 8,
  "legends-arceus": 8,
  "scarlet-violet": 9,
  "the-teal-mask": 9,
  "the-indigo-disk": 9,
  // M15-0, live-verified 2026-09-12: PokeAPI /version-group/legends-za
  // (id 30) and /version-group/mega-dimension (id 31) are both
  // generation-ix, dexes lumiose-city/hyperspace (Legends: Z-A + its
  // Mega Dimension DLC).
  "legends-za": 9,
  "mega-dimension": 9,
  // /version-group/champions (id 32, "Pokémon Champions") is ALSO
  // generation-ix but is NOT a core-series game (its own dex is named
  // "champions", not a region). Mapped to 10 (one above the highest real
  // generation this table can reach today), NOT 9: Bulbapedia already
  // shows moves whose value changed "prior to Champions" (e.g. Psyshield
  // Bash, live-checked 2026-09-12 -- PokeAPI has no `champions`-tagged
  // past_value yet, returns 70 unconditionally), so once PokeAPI adds
  // one, a move's past_values resolver walks entries whose version group
  // maps to a gen > the target gen to find the value that applied BEFORE
  // that boundary. Mapping `champions` to 9 would make a future
  // champions-tagged past_value resolve as "the Gen IX value", handing
  // Scarlet/Violet a value that only ever applied in a non-core spinoff.
  // Mapping it to 10 makes it resolve as "the value before Champions" for
  // every gen this project models (<=9), which is the truthful reading.
  // `champions` itself is never registered as a game (see M15 plan).
  champions: 10
};
