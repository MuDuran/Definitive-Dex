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
  "brilliant-diamond-and-shining-pearl": 8,
  "legends-arceus": 8,
  "scarlet-violet": 9,
  "the-teal-mask": 9,
  "the-indigo-disk": 9
};
