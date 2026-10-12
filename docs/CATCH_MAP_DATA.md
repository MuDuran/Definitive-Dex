# Catch map data

The catch map keeps separate exact-version snapshots for generations I–III. Encounter rows are generated from the committed fixtures; the browser receives only the selected game's normalized rows.

## Generation II

`src/data/catch-map/johto.json` covers Gold, Silver, and Crystal, including the postgame Kanto encounters available in those releases. Its dated source fixture is `scripts/fixtures/catch-map-gen2-2026-10-11/`. Capture updated API data with `npm run fetch:catch-map-gen2-source`, regenerate with `npm run seed:catch-map-gen2`, and run `npm run verify:catch-map` to check both generations.

The base encounter slots and location areas come from the [PokéAPI Pokémon encounter endpoint](https://pokeapi.co/docs/v2#pokemon-section) and the committed capture records exact Gold, Silver, and Crystal version details. HeartGold and SoulSilver records are outside this map's scope. Every captured area is assigned to a schematic node with an explicit Johto or Kanto region; generation fails if an area is unmapped.

PokéAPI does not expose Bug-Catching Contest encounters. The ten live species and their slot weights/levels are supplemented from [`pret/pokecrystal`'s contest table](https://github.com/pret/pokecrystal/blob/master/data/wild/bug_contest_mons.asm), with the Tuesday/Thursday/Saturday condition. The table's unused Venomoth entry is not shown.

Special encounter handling preserves the source's distinctions:

- The roaming beasts are represented by a Johto-wide marker, roaming-grass method, and awakened-beasts story condition. The map does not invent a fixed route or Burned Tower location.
- Crystal Suicune is a static encounter in Tin Tower (the English GSC-era name for the API's Bell Tower area).
- Lapras is shown in Union Cave B2F with the Friday condition.
- The Lake of Rage Red Gyarados is a separate level-30 static encounter. The source detail marks it as always shiny; regular Lake of Rage wild encounters remain separate.
- Crystal's Ilex Forest Celebi static event is labeled Virtual Console-only. This event is not available in the original cartridge release.
- Ho-Oh's static levels are Gold 40, Silver 70, and Crystal 60.
- Headbutt methods identify low-, normal-, or high-rate trees. Their names describe the tree encounter rate, not a species probability. Slot weights are not catch probabilities.
- Egg, NPC trade, static, gift, item, fishing, surf, rock-smash, and grass methods retain their source meaning. Source-empty species mean no matching record in this capture and do not prove a species is unobtainable.

Johto and postgame Kanto are separate schematics. Their coordinates are approximate landmarks based on the original town map; the map does not claim tile-level geometry. Kanto area 330 (Power Plant) remains because the restored facility is accessible and has an NPC trade; the closed dungeon is not treated as a GSC encounter area. Closed Safari Zone, Cerulean Cave, and Pokémon Tower targets are excluded from the Gen II Kanto map.

## Generation III

`src/data/catch-map/gen3.json` covers Ruby, Sapphire, Emerald, FireRed, and LeafGreen through National #386. The dated exact-version API and region-map snapshots are in `scripts/fixtures/catch-map-gen3-2026-10-11/`. Refresh them with `npm run fetch:catch-map-gen3-source`, regenerate with `npm run seed:catch-map-gen3`, and run `npm run verify:catch-map` to check all three generations.

Every retained source location area is assigned to a game-specific node and region. Hoenn route identities and anchors follow the captured `pret/pokeemerald` region-map sections, while the displayed roads and coast are curated orthogonal schematics informed by route connections; section bounding boxes alone do not describe road topology or coastlines. The Hoenn roads keep route hit targets separate except at intentional route or town junctions, and the map remains schematic rather than tile-accurate. Towns without encounter rows appear as inert orientation markers outside the selectable location list. FRLG Kanto uses the existing Kanto schematic; Sevii positions follow `pret/pokefirered` data. FireRed/LeafGreen define three different Sevii regional-map coordinate planes, so the map lets you select Islands 1–3, 4–5, or 6–7 as separate readable pages without roads between them. Named island routes use their own section geometry and selectable paths. A few event locations absent from Hoenn region-map coordinates use clearly labeled schematic insets.

Generation III details retain Feebas's Route 119 tile-specific fishing method, Emerald's expanded Safari Zone, Mirage Island and Shoal Cave conditions, version-specific roamer routes, and static/gift/fossil/egg/trade records. Slot chances remain slot weights; Feebas tile fishing is the one nonstandard method shown with its source slot chance. Static, event, transfer, and roaming rows never display wild encounter percentages.

Event access is labeled separately from ordinary cartridge encounters. Birth Island requires AuroraTicket, Navel Rock requires MysticTicket, and Emerald's Faraway Island Mew requires the Japanese Old Sea Map event distribution. FRLG roaming Beasts unlock after delivering the Sapphire to Celio and restoring the Network Machine; the API's Elite Four rematch condition is corrected with this provenance note. FRLG Altering Cave tables B–I remain in the normalized source data but are marked unreleased and unobtainable; only table A represents a distributed encounter table. PokeAPI also lists the Ruby Team Magma hideout's static Electrode under Sapphire and Emerald area 1166; those raw records are retained but excluded from normal views, while each game's available hideout area is kept separately. Colosseum Bonus Disc and Pokémon Channel methods retain their transfer/distribution names.
