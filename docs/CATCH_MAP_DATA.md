# Kanto encounter map data

The committed encounter fixture was captured on 2026-10-10 from PokeAPI's
`/api/v2/pokemon/{id}/encounters` endpoint for National Pokédex IDs 1–151.
Each response is filtered to the exact `red`, `blue`, and `yellow` versions;
regional variants such as `red-japan` are excluded. Referenced
`/api/v2/location-area/{id}/` records provide area and parent-location names.
The dated source files live in
`scripts/fixtures/catch-map-2026-10-10/`.

Every retained raw encounter slot is kept in `src/data/catch-map/kanto.json`,
including level, source chance, method, conditions, area, and game. The fixture
also represents all 151 species for each game: 106 have encounter rows and 45
have no matching rows in this source snapshot. An empty row set means only
“no encounters recorded in this dataset”; it does not prove that a species is
unobtainable. PokeAPI's `max_chance` is retained only in the raw source fixture
and is not treated as a universal probability. The UI groups source slots only
when game, species, area, method, and the full condition set match. For wild
methods, it sums the source slot chances inside that group; gifts, static
encounters, and trades are presented without random encounter percentages.

Every encounter area has an explicit geographic node assignment in
`scripts/seed-catch-map.mjs`. Route and city anchors follow the documented
town-map coordinates in
[pret/pokered `town_map_entries.asm`](https://github.com/pret/pokered/blob/master/data/maps/town_map_entries.asm).
Dungeon and building nodes are placed near their related geographic anchors;
the interactive SVG identifies itself as a schematic and is not to scale.

To refresh the dated source fixture, run `npm run fetch:catch-map-source`.
Network failures stop the fetch rather than publishing partial source data.
To regenerate only from committed fixtures, run `npm run seed:catch-map`;
this step is deterministic and makes no network requests. Run
`npm run verify:catch-map` to audit complete source coverage, exact game
filtering, source-slot preservation, explicit area mapping, reverse indexes,
fixed Red/Blue/Yellow examples, and safe grouping behavior.
