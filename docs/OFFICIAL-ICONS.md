# Official type/category icons

The type picker, type pills and move-category badges use the 21 local images in
`public/type-icons/` (18) and `public/category-icons/` (3) instead of hand-drawn
approximations or PokeAPI's own `sprites/types/generation-ix/scarlet-violet/`
bucket (those are 200x40 ENGLISH TEXT labels, e.g. "GRASS" -- unusable for a
Portuguese UI). These are Bulbapedia Archives' official, symbol-only Scarlet/
Violet in-game icons instead: one modern set used for every generation, per the
U6 plan's decision. Each file's title, source URL, pixel size and sha256 are
recorded in [`public/official-icons-manifest.json`](../public/official-icons-manifest.json),
resolved through the MediaWiki API's `imageinfo` endpoint (not a hardcoded
upload path) by `scripts/fetch-official-icons.mjs`, fetched 2026-09-19.

The artwork remains copyrighted, owned by Nintendo/Game Freak/The Pokémon
Company (and, for the file itself, Bulbagarden's own upload/hosting); this
document and the manifest record provenance and do NOT assert a free license --
same caveat, same voice, as `docs/GAME-COVERS.md`.

## Type icons (18, 60x60, colored tile + white glyph)

| Type | Source | Size | Local path |
|---|---|---|---|
| `bug` | [`File:Bug icon SV.png`](https://archives.bulbagarden.net/media/upload/9/9a/Bug_icon_SV.png) | 60x60 | `public/type-icons/bug.png` |
| `dark` | [`File:Dark icon SV.png`](https://archives.bulbagarden.net/media/upload/3/3b/Dark_icon_SV.png) | 60x60 | `public/type-icons/dark.png` |
| `dragon` | [`File:Dragon icon SV.png`](https://archives.bulbagarden.net/media/upload/4/41/Dragon_icon_SV.png) | 60x60 | `public/type-icons/dragon.png` |
| `electric` | [`File:Electric icon SV.png`](https://archives.bulbagarden.net/media/upload/8/8e/Electric_icon_SV.png) | 60x60 | `public/type-icons/electric.png` |
| `fairy` | [`File:Fairy icon SV.png`](https://archives.bulbagarden.net/media/upload/a/a9/Fairy_icon_SV.png) | 60x60 | `public/type-icons/fairy.png` |
| `fighting` | [`File:Fighting icon SV.png`](https://archives.bulbagarden.net/media/upload/e/e5/Fighting_icon_SV.png) | 60x60 | `public/type-icons/fighting.png` |
| `fire` | [`File:Fire icon SV.png`](https://archives.bulbagarden.net/media/upload/8/8f/Fire_icon_SV.png) | 60x60 | `public/type-icons/fire.png` |
| `flying` | [`File:Flying icon SV.png`](https://archives.bulbagarden.net/media/upload/a/ab/Flying_icon_SV.png) | 60x60 | `public/type-icons/flying.png` |
| `ghost` | [`File:Ghost icon SV.png`](https://archives.bulbagarden.net/media/upload/c/c4/Ghost_icon_SV.png) | 60x60 | `public/type-icons/ghost.png` |
| `grass` | [`File:Grass icon SV.png`](https://archives.bulbagarden.net/media/upload/e/ee/Grass_icon_SV.png) | 60x60 | `public/type-icons/grass.png` |
| `ground` | [`File:Ground icon SV.png`](https://archives.bulbagarden.net/media/upload/4/45/Ground_icon_SV.png) | 60x60 | `public/type-icons/ground.png` |
| `ice` | [`File:Ice icon SV.png`](https://archives.bulbagarden.net/media/upload/3/39/Ice_icon_SV.png) | 60x60 | `public/type-icons/ice.png` |
| `normal` | [`File:Normal icon SV.png`](https://archives.bulbagarden.net/media/upload/8/89/Normal_icon_SV.png) | 60x60 | `public/type-icons/normal.png` |
| `poison` | [`File:Poison icon SV.png`](https://archives.bulbagarden.net/media/upload/a/a7/Poison_icon_SV.png) | 60x60 | `public/type-icons/poison.png` |
| `psychic` | [`File:Psychic icon SV.png`](https://archives.bulbagarden.net/media/upload/e/ee/Psychic_icon_SV.png) | 60x60 | `public/type-icons/psychic.png` |
| `rock` | [`File:Rock icon SV.png`](https://archives.bulbagarden.net/media/upload/b/b2/Rock_icon_SV.png) | 60x60 | `public/type-icons/rock.png` |
| `steel` | [`File:Steel icon SV.png`](https://archives.bulbagarden.net/media/upload/e/e9/Steel_icon_SV.png) | 60x60 | `public/type-icons/steel.png` |
| `water` | [`File:Water icon SV.png`](https://archives.bulbagarden.net/media/upload/3/34/Water_icon_SV.png) | 60x60 | `public/type-icons/water.png` |

## Category icons (3, 50x40, white glyph on transparent)

| Category | Source | Size | Local path |
|---|---|---|---|
| `physical` | [`File:PhysicalIC SV.png`](https://archives.bulbagarden.net/media/upload/b/b4/PhysicalIC_SV.png) | 50x40 | `public/category-icons/physical.png` |
| `special` | [`File:SpecialIC SV.png`](https://archives.bulbagarden.net/media/upload/5/5b/SpecialIC_SV.png) | 50x40 | `public/category-icons/special.png` |
| `status` | [`File:StatusIC SV.png`](https://archives.bulbagarden.net/media/upload/e/e0/StatusIC_SV.png) | 50x40 | `public/category-icons/status.png` |
