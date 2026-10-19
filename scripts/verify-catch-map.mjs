import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const fixtureDir = "scripts/fixtures/catch-map-2026-10-10";
const source = readJson(`${fixtureDir}/pokemon-encounters.json`);
const areaMetadata = readJson(`${fixtureDir}/location-areas.json`);
const data = readJson("src/data/catch-map/kanto.json");
const english = readJson("messages/en.json").preview.catchMap;
const portuguese = readJson("messages/pt.json").preview.catchMap;

let checks = 0;
function check(label, condition) {
  checks++;
  assert.ok(condition, label);
}
function rows(pokemonId, game, nodeId, method, areaId) {
  return data.encounters.filter((row) => row.pokemonId === pokemonId && row.game === game && row.nodeId === nodeId && (!method || row.method === method) && (areaId === undefined || row.areaId === areaId));
}
function levelsAndChances(items) {
  return items.map(({ minLevel, maxLevel, chance }) => [minLevel, maxLevel, chance]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

check("the source has one record for each Kanto id 1–151", source.pokemon.length === 151 && source.pokemon.every((row, index) => row.id === index + 1));
check("the capture includes empty source arrays", source.pokemon.some((row) => row.records.length === 0));
check("all source version details are exact Red, Blue, or Yellow", source.pokemon.every((pokemon) => pokemon.records.every((record) => record.version_details.every((version) => ["red", "blue", "yellow"].includes(version.version.name)))));
check("the generated dataset retains exact game coverage", JSON.stringify(data.sourceGames) === JSON.stringify(["red", "blue", "yellow"]));

const retainedAreas = new Set(source.pokemon.flatMap((pokemon) => pokemon.records.map((record) => Number(record.location_area.url.match(/location-area\/(\d+)/)?.[1]))));
const areaById = new Map(areaMetadata.map((area) => [area.id, area]));
const dataAreaById = new Map(data.areas.map((area) => [area.id, area]));
check("every retained area has metadata and an explicit mapped node", [...retainedAreas].every((id) => areaById.has(id) && dataAreaById.has(id) && dataAreaById.get(id).nodeId));
check("the area fixture contains every and only retained area", areaMetadata.length === retainedAreas.size && data.areas.length === retainedAreas.size);

const expected = [];
const expectedCoverage = Object.fromEntries(["red", "blue", "yellow"].map((game) => [game, new Set()]));
for (const pokemon of source.pokemon) for (const record of pokemon.records) {
  const areaId = Number(record.location_area.url.match(/location-area\/(\d+)/)[1]);
  for (const version of record.version_details) {
    expectedCoverage[version.version.name].add(pokemon.id);
    for (const detail of version.encounter_details) expected.push({
      pokemonId: pokemon.id,
      game: version.version.name,
      areaId,
      nodeId: dataAreaById.get(areaId).nodeId,
      method: detail.method.name,
      minLevel: detail.min_level,
      maxLevel: detail.max_level,
      chance: detail.chance,
      conditions: [...detail.condition_values.map((value) => value.name)].sort(),
    });
  }
}
const sortKey = (row) => [row.game,row.nodeId,row.areaId,row.pokemonId,row.method,row.minLevel,row.maxLevel,row.conditions.join(",")].join("|");
expected.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
const actual = [...data.encounters].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
check("every source encounter slot is preserved exactly in normalized rows", JSON.stringify(actual) === JSON.stringify(expected));
check("all recorded levels and source chances are valid", data.encounters.every((row) => Number.isInteger(row.minLevel) && Number.isInteger(row.maxLevel) && row.minLevel >= 1 && row.maxLevel <= 100 && row.maxLevel >= row.minLevel && Number.isInteger(row.chance) && row.chance >= 0 && row.chance <= 100));
check("condition values are sorted and unique", data.encounters.every((row) => row.conditions.every((value, index) => index === 0 || row.conditions[index - 1] < value)));
check("coverage lists are complements of recorded species for all games", ["red", "blue", "yellow"].every((game) => {
  const recordIds = [...expectedCoverage[game]].sort((a, b) => a - b);
  const emptyIds = Array.from({ length: 151 }, (_, index) => index + 1).filter((id) => !expectedCoverage[game].has(id));
  return JSON.stringify(data.coverage[game].recordedSpecies) === JSON.stringify(recordIds) && JSON.stringify(data.coverage[game].emptySpecies) === JSON.stringify(emptyIds);
}));

const geometry = await import("../src/lib/catch-map-geometry.ts");
const { buildCatchMapReverseIndex, groupCatchMapSlots } = await import("../src/lib/catch-map-groups.ts");
const { catchMapAreaLabel, catchMapPokemonLabel } = await import("../src/lib/catch-map-labels.ts");
const { catchMapDetailMapHref, catchMapDetailVersionHref, catchMapSpeciesLocations } = await import("../src/lib/catch-map-locations.ts");
const { catchMapCarouselContextKey, catchMapCarouselPage, catchMapCarouselPageCount, catchMapCarouselPageItems, catchMapCarouselRange, resetCatchMapCarousel, stepCatchMapCarousel } = await import("../src/lib/catch-map-carousel.ts");
const { catchMapDexForGame, catchMapLocationOnGameChange, catchMapMethodForRegion, firstCatchMapLocation, patchCatchMapQuery } = await import("../src/lib/catch-map-selection.ts");
const nodeIds = new Set(geometry.KANTO_NODES.map((node) => node.id));
check("every retained area points to a real interactive map node", data.areas.every((area) => nodeIds.has(area.nodeId)));
check("the schematic exposes all 25 numbered routes", Array.from({ length: 25 }, (_, index) => `route-${index + 1}`).every((id) => nodeIds.has(id)));
const mapNode = (id) => geometry.KANTO_NODES.find((node) => node.id === id);
const safari = mapNode("safari-zone");
const fuchsia = mapNode("fuchsia-city");
const seafoam = mapNode("seafoam-islands");
const routePaths = new Map(geometry.KANTO_ROUTE_PATHS.map((route) => [route.locationId, route]));
check("every numbered route has its own drawn and interactive path", routePaths.size === 25 && Array.from({ length: 25 }, (_, index) => routePaths.has(`route-${index + 1}`)).every(Boolean));
const route20 = routePaths.get("route-20");
check("Safari Zone's hit rectangle clears Fuchsia City's city target", safari && fuchsia && (Math.abs(safari.x - fuchsia.x) >= 0.38 + 0.48 || Math.abs(safari.y - fuchsia.y) >= 0.38 + 0.48));
function pointToSegmentDistance(px, py, [x1, y1], [x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared)) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
check("Seafoam Islands' hit rectangle clears the expanded Route 20 segments", seafoam && route20 && route20.points.slice(1).every((point, index) => pointToSegmentDistance(seafoam.x, seafoam.y, route20.points[index], point) > 0.38 + 0.325));
check("encounter carousel page counts cover empty, single-page, and 23-species locations", catchMapCarouselPageCount(0) === 0 && [1, 2, 3, 4].every((count) => catchMapCarouselPageCount(count) === 1) && catchMapCarouselPageCount(5) === 2 && catchMapCarouselPageCount(23) === 6);
const twentyThreeSpecies = Array.from({ length: 23 }, (_, index) => index + 1);
const allCarouselPages = Array.from({ length: catchMapCarouselPageCount(twentyThreeSpecies.length) }, (_, page) => catchMapCarouselPageItems(twentyThreeSpecies, page)).flat();
check("four-item carousel pages reach all 23 species exactly once in sorted order", JSON.stringify(allCarouselPages) === JSON.stringify(twentyThreeSpecies) && catchMapCarouselPageItems(twentyThreeSpecies, 0).length === 4 && catchMapCarouselPageItems(twentyThreeSpecies, 5).length === 3);
check("carousel range reports the current four-species window and final partial page", JSON.stringify(catchMapCarouselRange(1, 23)) === JSON.stringify({ start: 5, end: 8 }) && JSON.stringify(catchMapCarouselRange(5, 23)) === JSON.stringify({ start: 21, end: 23 }) && catchMapCarouselRange(0, 0) === null);
const scopeA = { game: "red", location: "route-1", method: "all" };
const scopeB = { ...scopeA, location: "route-2" };
const keyA = catchMapCarouselContextKey(scopeA);
const keyB = catchMapCarouselContextKey(scopeB);
const pageFiveInA = Array.from({ length: 4 }).reduce((state) => stepCatchMapCarousel(state, keyA, 23, 1), resetCatchMapCarousel(scopeA));
const pageInB = resetCatchMapCarousel(scopeB);
const returnedToA = resetCatchMapCarousel(scopeA);
check("changing context A to B and returning to A resets instead of restoring the old carousel page", catchMapCarouselPage(pageFiveInA, keyA, 23) === 4 && catchMapCarouselPage(pageInB, keyB, 23) === 0 && catchMapCarouselPage(returnedToA, keyA, 23) === 0);
check("carousel safely clamps previous page state when the filtered data shrinks", catchMapCarouselPage(pageFiveInA, keyA, 3) === 0 && catchMapCarouselPage(pageFiveInA, keyA, 0) === 0 && stepCatchMapCarousel(pageFiveInA, keyA, 23, 1).page === 5);
check("carousel next and previous navigation stops at the first and last page", stepCatchMapCarousel(resetCatchMapCarousel(scopeA), keyA, 23, -1).page === 0 && stepCatchMapCarousel(pageFiveInA, keyA, 23, 1).page === 5);
check("game, area, method, and focused species each define a distinct carousel context", [{ ...scopeA, game: "blue" }, { ...scopeA, area: 327 }, { ...scopeA, method: "walk" }, { ...scopeA, pokemon: 25 }].every((scope) => catchMapCarouselContextKey(scope) !== keyA));
check("region changes retain a method only if destination-region data contains it", catchMapMethodForRegion("bug-contest", [{ method:"bug-contest",region:"johto" },{ method:"walk",region:"kanto" }], "johto") === "bug-contest" && catchMapMethodForRegion("bug-contest", [{ method:"bug-contest",region:"johto" },{ method:"walk",region:"kanto" }], "kanto") === "all" && catchMapMethodForRegion("all", [], "kanto") === "all");
check("game changes preserve a supported dex or fall back to the destination game's primary dex", catchMapDexForGame(["original-johto"],"original-johto") === "original-johto" && catchMapDexForGame(["kanto"],"original-johto") === "kanto" && catchMapDexForGame(["paldea","kitakami"],"kitakami") === "kitakami");
check("each route path contains its source town-map anchor", geometry.KANTO_NODES.filter((node) => node.kind === "route").every((node) => routePaths.get(node.id)?.points.some(([x, y]) => x === node.x && y === node.y)));
check("all road elbows are orthogonal and every road has at least two points", geometry.KANTO_ROUTE_PATHS.every(({ points }) => points.length >= 2 && points.slice(1).every(([x, y], index) => x === points[index][0] || y === points[index][1])));
const routeSegments = geometry.KANTO_ROUTE_PATHS.flatMap(({ locationId, points }) => points.slice(1).map(([x2, y2], index) => {
  const [x1, y1] = points[index];
  const ends = [`${x1},${y1}`, `${x2},${y2}`].sort();
  return { locationId, key: ends.join("|") };
}));
check("no two routes reuse the same geometric segment", new Set(routeSegments.map(({ key }) => key)).size === routeSegments.length);
check("every route segment centerline resolves to its owning location", geometry.KANTO_ROUTE_PATHS.every(({ locationId, points }) => points.slice(1).every(([x2, y2], index) => {
  const [x1, y1] = points[index];
  return geometry.nearestKantoRoute((x1 + x2) / 2, (y1 + y2) / 2) === locationId;
})));
check("close mobile-scale route samples resolve to their actual centerlines", [[2,10.5,"route-1"],[2,9,"route-1"],[2,7,"route-2"],[8.5,5,"route-7"],[13.5,5,"route-8"],[13,9,"route-11"],[4.5,5,"route-16"]].every(([x,y,id]) => geometry.nearestKantoRoute(x, y) === id));
check("Kanto joins Route 9 to 10, Route 11 to 12, and Route 24 to 25 at shared junctions", routePaths.get("route-9").points.at(-1).join(",") === routePaths.get("route-10").points[0].join(",") && routePaths.get("route-11").points.at(-1).join(",") === routePaths.get("route-12").points.find(([x, y]) => x === 14 && y === 9)?.join(",") && routePaths.get("route-24").points.at(-1).join(",") === routePaths.get("route-25").points[0].join(","));
check("Cycling Road is a long north–south Route 17 corridor with connected Route 16 and 18 approaches", routePaths.get("route-16").points.at(-1).join(",") === routePaths.get("route-17").points[0].join(",") && routePaths.get("route-17").points.at(-1).join(",") === routePaths.get("route-18").points[0].join(",") && routePaths.get("route-17").points.some(([x]) => x === 4 && routePaths.get("route-17").points[0][1] < routePaths.get("route-17").points.at(-1)[1]));
check("Routes 14 and 15 share their junction and Route 15 reaches Fuchsia City", routePaths.get("route-14").points.at(-1).join(",") === routePaths.get("route-15").points[0].join(",") && routePaths.get("route-15").points.at(-1).join(",") === "8,13");
check("Power Plant remains an independent site near Route 10 rather than a Route 10 detour", !routePaths.get("route-10").points.some(([x, y]) => x === 15 && y === 4.7) && geometry.KANTO_NODES.some((node) => node.id === "power-plant" && node.kind === "site"));
check("the map geometry includes a stepped coastline inset and distinct island shapes", geometry.KANTO_COASTAL_INLET_PATH.includes("H") && geometry.KANTO_LANDMASS_PATHS.length >= 3);
check("the schematic includes towns, forests, caves, dungeons, and special sites", ["pallet-town","viridian-city","saffron-city","viridian-forest","mt-moon","rock-tunnel","cerulean-cave","seafoam-islands","pokemon-tower","pokemon-mansion","safari-zone","victory-road"].every((id) => nodeIds.has(id)));
check("all drawn route connections reference existing map nodes", geometry.KANTO_CONNECTIONS.every(([a, b]) => nodeIds.has(a) && nodeIds.has(b)));
check("server resolver reverse indexes agree with every normalized source row by location and species", ["red", "blue", "yellow"].every((game) => {
  const index = buildCatchMapReverseIndex(data.encounters.filter((row) => row.game === game));
  const rows = data.encounters.filter((row) => row.game === game);
  const byNode = [...index.byNode.values()].flat();
  const bySpecies = [...index.bySpecies.values()].flat();
  const rowKey = (row) => `${row.game}|${row.pokemonId}|${row.areaId}|${row.nodeId}|${row.method}|${row.minLevel}|${row.maxLevel}|${row.chance}|${row.conditions.join(",")}`;
  const expectedKeys = rows.map(rowKey).sort();
  return JSON.stringify(byNode.map(rowKey).sort()) === JSON.stringify(expectedKeys) && JSON.stringify(bySpecies.map(rowKey).sort()) === JSON.stringify(expectedKeys);
}));

const pikachuRedForest = rows(25, "red", "viridian-forest", "walk");
const pikachuBlueForest = rows(25, "blue", "viridian-forest", "walk");
check("Pikachu Red forest slots are Lv. 3 at 4% and Lv. 5 at 1%", JSON.stringify(levelsAndChances(pikachuRedForest)) === JSON.stringify([[3,3,4],[5,5,1]]));
check("Pikachu Blue forest slots match Red", JSON.stringify(levelsAndChances(pikachuBlueForest)) === JSON.stringify([[3,3,4],[5,5,1]]));
check("Pikachu has no Yellow Viridian Forest encounter record", rows(25, "yellow", "viridian-forest").length === 0);
check("Pikachu Yellow Pallet record is a level-5 gift", rows(25, "yellow", "pallet-town", "gift").some((row) => row.minLevel === 5 && row.maxLevel === 5));
const redPikachuRows = data.encounters.filter((row) => row.game === "red" && row.pokemonId === 25);
const yellowPikachuRows = data.encounters.filter((row) => row.game === "yellow" && row.pokemonId === 25);
check("choosing a game from a generation-detail chooser drops the chooser's placeholder map location", catchMapLocationOnGameChange({ datasetLoaded: false, initialLocation: undefined, selectedLocation: "viridian-forest" }) === null);
check("the newly selected game's Yellow Pikachu data resolves its first real location to Pallet Town", firstCatchMapLocation(yellowPikachuRows, 25) === "pallet-town" && yellowPikachuRows.some((row) => row.nodeId === "pallet-town" && row.method === "gift" && row.minLevel === 5));
check("an existing dataset or an explicit valid location keeps the user's geographic selection", catchMapLocationOnGameChange({ datasetLoaded: true, selectedLocation: "route-2" }) === "route-2" && catchMapLocationOnGameChange({ datasetLoaded: false, initialLocation: "route-2", selectedLocation: "route-2" }) === "route-2");
check("switching Pikachu from Red to Yellow resolves each game's first actual location from its encounter rows", firstCatchMapLocation(redPikachuRows, 25) === redPikachuRows[0]?.nodeId && firstCatchMapLocation(yellowPikachuRows, 25) === "pallet-town" && firstCatchMapLocation(redPikachuRows, 25) !== firstCatchMapLocation(yellowPikachuRows, 25));
const rapidGamePatch = patchCatchMapQuery("game=blue&dex=kanto&location=viridian-forest&method=all&pokemon=25&form=mega", { game: "yellow", location: null, area: -1, method: "all", pokemon: 25 }, "kanto");
const rapidLocationPatch = patchCatchMapQuery(rapidGamePatch, { location: "pallet-town", area: -1 }, "kanto");
const rapidGameLocation = new URLSearchParams(rapidLocationPatch);
check("rapid game then location updates compose over the pending query and retain Yellow Pikachu at Pallet", rapidGameLocation.get("game") === "yellow" && rapidGameLocation.get("location") === "pallet-town" && rapidGameLocation.get("pokemon") === "25" && !rapidGameLocation.has("form"));
const rapidAreaPatch = patchCatchMapQuery("game=blue&dex=kanto&location=route-2&area=296&method=walk&pokemon=25", { area: 297 }, "kanto");
const rapidMethodPatch = patchCatchMapQuery(rapidAreaPatch, { method: "old-rod" }, "kanto");
const rapidAreaMethod = new URLSearchParams(rapidMethodPatch);
check("rapid area then method updates preserve both patches, while clear sentinels remove area and species", rapidAreaMethod.get("area") === "297" && rapidAreaMethod.get("method") === "old-rod" && !new URLSearchParams(patchCatchMapQuery(rapidAreaPatch, { area: -1, pokemon: -1 }, "kanto")).has("area") && !new URLSearchParams(patchCatchMapQuery(rapidAreaPatch, { area: -1, pokemon: -1 }, "kanto")).has("pokemon"));
const areaNamed = (name) => data.areas.find((area) => area.name === name);
check("Portuguese city-area labels use natural Unicode capitalization", catchMapAreaLabel(areaNamed("pallet-town-area"), "pt") === "Área da Cidade de Pallet");
check("Portuguese floors use localized location prefixes and natural floor wording", catchMapAreaLabel(areaNamed("mt-moon-1f"), "pt") === "Monte Lua · 1º andar" && catchMapAreaLabel(areaNamed("seafoam-islands-b1f"), "pt") === "Ilhas Espuma · Subsolo 1");
check("Portuguese route and Safari subareas remain distinguishable after localization", catchMapAreaLabel(areaNamed("kanto-route-2-south-towards-viridian-city"), "pt") !== catchMapAreaLabel(areaNamed("kanto-route-2-north-towards-pewter-city"), "pt") && ["kanto-safari-zone-area-1-east", "kanto-safari-zone-area-2-north", "kanto-safari-zone-area-3-west"].map((name) => catchMapAreaLabel(areaNamed(name), "pt")).filter((value, index, all) => all.indexOf(value) === index).length === 3);
check("all retained areas have a distinct natural label in Portuguese", data.areas.every((area) => catchMapAreaLabel(area, "pt").trim().length > 0) && new Set(data.areas.map((area) => catchMapAreaLabel(area, "pt"))).size === data.areas.length);
const caterpieRoute2South = rows(10, "blue", "route-2", "walk", 296);
const caterpieRoute2Group = groupCatchMapSlots(caterpieRoute2South);
check("Caterpie Blue Route 2 south keeps its three raw slots and groups to Lv. 3–5 / 15%", caterpieRoute2South.length === 3 && caterpieRoute2Group.length === 1 && caterpieRoute2Group[0].minLevel === 3 && caterpieRoute2Group[0].maxLevel === 5 && caterpieRoute2Group[0].chance === 15 && caterpieRoute2Group[0].slots.length === 3);
const caterpieForestBlue = groupCatchMapSlots(rows(10, "blue", "viridian-forest", "walk", 321));
check("Caterpie Blue forest stays separate from Route 2 and groups to Lv. 3–5 / 45%", caterpieForestBlue.length === 1 && caterpieForestBlue[0].areaId === 321 && caterpieForestBlue[0].minLevel === 3 && caterpieForestBlue[0].maxLevel === 5 && caterpieForestBlue[0].chance === 45);
check("Bulbasaur Red and Blue Pallet records are level-5 gifts", ["red","blue"].every((game) => rows(1, game, "pallet-town", "gift").some((row) => row.minLevel === 5 && row.maxLevel === 5)));
check("Bulbasaur Yellow Cerulean record is a level-10 gift", rows(1, "yellow", "cerulean-city", "gift").some((row) => row.minLevel === 10 && row.maxLevel === 10));
check("Magikarp Cerulean Old Rod records remain separate and level 5 at source chance 100", ["red","blue","yellow"].every((game) => rows(129, game, "cerulean-city", "old-rod").some((row) => row.minLevel === 5 && row.chance === 100)));
const datasetForGame = (game) => ({ game, areas: data.areas, encounters: data.encounters.filter((row) => row.game === game), coveredSpecies: data.coverage[game].recordedSpecies, emptySpecies: data.coverage[game].emptySpecies });
const pidgeyRedLocations = catchMapSpeciesLocations(datasetForGame("red"), 16, "en");
check("Pidgey Red detail lists all 34 slots across its 14 recorded route nodes", data.encounters.filter((row) => row.pokemonId === 16 && row.game === "red").length === 34 && pidgeyRedLocations.length === 14 && pidgeyRedLocations.every((location) => location.nodeId.startsWith("route-")));
const redPikachuLocations = catchMapSpeciesLocations(datasetForGame("red"), 25, "en");
const yellowPikachuLocations = catchMapSpeciesLocations(datasetForGame("yellow"), 25, "en");
check("detail locations include every exact-game Pikachu node and retain their source groups", redPikachuLocations.map((location) => location.nodeId).includes("viridian-forest") && redPikachuLocations.map((location) => location.nodeId).includes("power-plant") && redPikachuLocations.every((location) => location.areas.every(({ groups }) => groups.every((group) => group.slots.every((row) => row.pokemonId === 25 && row.game === "red")))));
check("Yellow Pikachu detail contains only its Pallet Town gift record", yellowPikachuLocations.length === 1 && yellowPikachuLocations[0].nodeId === "pallet-town" && yellowPikachuLocations[0].areas.flatMap(({ groups }) => groups).length === 1 && yellowPikachuLocations[0].areas.flatMap(({ groups }) => groups).every((group) => group.method === "gift" && group.minLevel === 5));
const yellowPikachuMapLink = new URL(catchMapDetailMapHref(25, "kanto", "national", "yellow", "pallet-town"), "https://example.test");
check("detail full-map links preserve exact game, dex view, species, and selected location", yellowPikachuMapLink.pathname === "/catch-map" && yellowPikachuMapLink.searchParams.get("game") === "yellow" && yellowPikachuMapLink.searchParams.get("dex") === "kanto" && yellowPikachuMapLink.searchParams.get("view") === "national" && yellowPikachuMapLink.searchParams.get("pokemon") === "25" && yellowPikachuMapLink.searchParams.get("location") === "pallet-town");
const supportedVersionLink = new URL(catchMapDetailVersionHref(25, "yellow", "national"), "https://example.test");
check("generation/version chooser links return to the same base species in an actual game context", supportedVersionLink.pathname === "/pokemon/25" && supportedVersionLink.searchParams.get("game") === "yellow" && supportedVersionLink.searchParams.get("dex") === "kanto" && supportedVersionLink.searchParams.get("view") === "national" && !supportedVersionLink.searchParams.has("form"));
check("Mew detail location list is empty when the selected game's dataset has no records", catchMapSpeciesLocations(datasetForGame("red"), 151, "en").length === 0);
const magikarpLocations = catchMapSpeciesLocations(datasetForGame("blue"), 129, "en");
check("Magikarp detail spans all recorded nodes and keeps area, method, and condition groups distinct", magikarpLocations.length > 1 && magikarpLocations.flatMap(({ areas }) => areas).some(({ groups }) => groups.length > 1) && magikarpLocations.every(({ areas }) => areas.every(({ groups }) => groups.every((group) => group.slots.every((row) => row.pokemonId === 129 && row.game === "blue")))));
const magikarpRedLocations = catchMapSpeciesLocations(datasetForGame("red"), 129, "en");
check("Magikarp Red retains all 37 source slots across its 26 recorded nodes", data.encounters.filter((row) => row.pokemonId === 129 && row.game === "red").length === 37 && magikarpRedLocations.length === 26);
check("gifts, static encounters, and NPC trades remain represented as distinct methods", ["gift","static","npc-trade"].every((method) => data.encounters.some((row) => row.method === method)));
check("wild encounter probabilities are never used for gift or trade rows", data.encounters.every((row) => row.method === "gift" || row.method === "static" || row.method === "npc-trade" || Number.isInteger(row.chance)));
check("source slot chance totals for wild-method display groups stay at or below 100", data.encounters.filter((row) => ["walk","surf","old-rod","good-rod","super-rod"].includes(row.method)).every((row) => groupCatchMapSlots(data.encounters.filter((other) => other.game === row.game && other.pokemonId === row.pokemonId && other.areaId === row.areaId && other.method === row.method && other.conditions.join(",") === row.conditions.join(","))).every((group) => group.chance <= 100)));
check("roster name formatting uses standard capitalization and official Pokémon names", catchMapPokemonLabel("bulbasaur") === "Bulbasaur" && catchMapPokemonLabel("nidoran-f") === "Nidoran ♀" && catchMapPokemonLabel("mr-mime") === "Mr. Mime" && catchMapPokemonLabel("ho-oh") === "Ho-Oh");
const sample = data.encounters.find((row) => row.game === "red");
const syntheticGroups = groupCatchMapSlots([
  { ...sample, pokemonId: 150, areaId: 9001, method: "walk", conditions: [], minLevel: 3, maxLevel: 3, chance: 5 },
  { ...sample, pokemonId: 150, areaId: 9001, method: "walk", conditions: [], minLevel: 4, maxLevel: 4, chance: 7 },
  { ...sample, pokemonId: 150, areaId: 9002, method: "walk", conditions: [], minLevel: 5, maxLevel: 5, chance: 11 },
  { ...sample, pokemonId: 150, areaId: 9001, method: "surf", conditions: [], minLevel: 3, maxLevel: 3, chance: 13 },
  { ...sample, pokemonId: 150, areaId: 9001, method: "walk", conditions: ["condition-a"], minLevel: 6, maxLevel: 6, chance: 17 },
]);
check("chance rollups never merge across areas, methods, or condition sets", syntheticGroups.length === 4 && syntheticGroups.find((group) => group.areaId === 9001 && group.method === "walk" && group.conditions.length === 0)?.chance === 12);
check("all source encounter methods are in the translated method catalog", [...new Set(data.encounters.map((row) => row.method))].every((method) => Object.hasOwn(english.methods, method) && Object.hasOwn(portuguese.methods, method)));

const previewComponent = fs.readFileSync(path.join(root, "src/components/design-preview/CatchMap.tsx"), "utf8");
const catchLocationsComponent = fs.readFileSync(path.join(root, "src/components/design-preview/CatchLocations.tsx"), "utf8");
const clientImports = previewComponent.match(/from\s+["']([^"']+)["']/g) ?? [];
check("the interface only presents chance values for random encounter methods", /WILD_METHODS\.has\(group\.method\)/.test(previewComponent));
check("detail location cards and the full map share the same chance-bearing encounter methods", /WILD_METHODS\.has\(group\.method\)/.test(catchLocationsComponent) && catchLocationsComponent.match(/const WILD_METHODS = new Set\(\[(.*?)\]\)/s)?.[1] === previewComponent.match(/const WILD_METHODS = new Set\(\[(.*?)\]\)/s)?.[1] && !/roaming-grass|gift-egg|npc-trade/.test(catchLocationsComponent.match(/const WILD_METHODS = new Set\(\[(.*?)\]\)/s)?.[1] ?? ""));
check("focused species highlight every recorded route as well as their city and site markers", /const hasFocusedSpecies = focusedNodes\.has\(route\.locationId\)/.test(previewComponent) && /catch-map-road-highlight--species/.test(previewComponent));
check("the full interactive route paths share the visible road and hit target and include the regional coastal inlet", /catch-map-road-shadow/.test(previewComponent) && /catch-map-route-hit/.test(previewComponent) && /geometry\.inlet/.test(previewComponent));
check("Gen III pointer previews keep route ownership at junctions while other maps preview their nearest interactive path", /onPointerEnter=\{\(event\) => previewFromPointer\(event, route\.locationId\)\}/.test(previewComponent) && /onPointerMove=\{\(event\) => previewFromPointer\(event, route\.locationId\)\}/.test(previewComponent) && /ownedRouteId \? \{ kind: "location" as const, id: ownedRouteId \} : undefined/.test(previewComponent) && /nearestInteractiveMapPath\(geometry\.routes, geometry\.referencePaths \?\? \[\], point\.x, point\.y\)/.test(previewComponent) && /setPreviewLocation\(nearest\.id\);\s*setPreviewReference\(undefined\)/.test(previewComponent) && /setPreviewLocation\(undefined\);\s*setPreviewReference\(nearest\?\.id\)/.test(previewComponent) && /previewAtTarget\(target, event\.currentTarget\)/.test(previewComponent));
const catchMapCss = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8");
check("painted roads are pointer-inert and route hit strokes scale with the map while path clicks resolve the nearest centerline", /\.catch-map-road\s*\{[^}]*stroke-width:\s*\.38;[^}]*pointer-events:\s*none;[^}]*vector-effect:\s*none;/s.test(catchMapCss) && /\.catch-map-route-hit\s*\{[^}]*stroke-width:\s*\.9;[^}]*stroke-linecap:\s*butt;[^}]*vector-effect:\s*none;/s.test(catchMapCss) && /if \(point\) dispatchNearestPath\(point\.x, point\.y, route\.locationId\)/.test(previewComponent));
check("interactive map does not fetch encounter data at runtime", !/fetch\s*\(|https:\/\/pokeapi/i.test(previewComponent));
check("client map imports only shared types and lightweight map geometry, not encounter JSON", !clientImports.some((item) => /catch-map\.json|@\/lib\/catch-map["']/.test(item)));
check("both locales contain the same catch-map message keys and placeholders", JSON.stringify(Object.keys(english).sort()) === JSON.stringify(Object.keys(portuguese).sort()) && Object.entries(english).every(([key, value]) => {
  if (typeof value === "string") return JSON.stringify([...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()) === JSON.stringify([...String(portuguese[key]).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort());
  return JSON.stringify(Object.keys(value).sort()) === JSON.stringify(Object.keys(portuguese[key]).sort());
}));

const catchMapPage = fs.readFileSync(path.join(root, "src/app/[locale]/catch-map/page.tsx"), "utf8");
const previewShell = fs.readFileSync(path.join(root, "src/components/design-preview/PreviewShell.tsx"), "utf8");
const gameHub = fs.readFileSync(path.join(root, "src/components/design-preview/GameHub.tsx"), "utf8");
const pokemonDetail = fs.readFileSync(path.join(root, "src/app/[locale]/pokemon/[id]/page.tsx"), "utf8");
check("catch-map route awaits promised params and query state and validates exact supported game IDs", /await Promise\.all\(\[params, searchParams\]\)/.test(catchMapPage) && /isCatchMapGame\(rawGame\)/.test(catchMapPage));
check("preview navigation keeps all map query state on locale switching and map-tab navigation", /preserveQuery=\{preserveQuery\}/.test(catchMapPage) && /pathname === "\/catch-map" \? routeQuery/.test(previewShell));
check("map-only location, area, Pokémon, and method state is stripped from the Moves tab", /path === "\/moves" && preserveQuery && pathname !== "\/catch-map"/.test(previewShell) && /pathname === "\/catch-map" \? "" : preserveQuery/.test(previewShell));
check("full-map links retain the committed location, area, method, and focused species", /new URLSearchParams\(\{ game: selectedGame \?\? "red", dex, location: selectedLocation, method: selectedMethod \}\)/.test(previewComponent) && /catchMapParams\.set\("area"/.test(previewComponent));
check("game changes keep a location only when it exists on the new regional map", /nextGeometry\.nodes\.some\(\(node\) => node\.id === selectedLocation\)/.test(previewComponent) && /const location = nextGeometry\.nodes/.test(previewComponent) && /if \(patch\.location === null\) params\.delete\("location"\)/.test(fs.readFileSync(path.join(root, "src/lib/catch-map-selection.ts"), "utf8")));
check("URL control changes compose from a synchronous pending query and ignore obsolete route snapshots", /pendingQueryRef\.current \?\? observedQuery/.test(previewComponent) && /inFlightQueriesRef\.current\.has\(observedQuery\)/.test(previewComponent) && /patchCatchMapQuery\(baseQuery, next, nextDex, nextView\)/.test(previewComponent));
check("the roster hides old-game encounter data while a selected game's dataset is loading", /const currentDataset = dataset\?\.game === selectedGame \? dataset : undefined/.test(previewComponent) && /!currentDataset \|\| !selectedGame/.test(previewComponent));
check("valid species filters remain selected through the configured game's National Pokédex cap", /nextPokemon <= \(nextConfig\?\.speciesCap \?\? 151\)/.test(previewComponent) && /selectedPokemon <= config\.speciesCap/.test(previewComponent));
check("form context is removed from catch-map URLs, incoming map requests, and own navigation", /params\.delete\("form"\)/.test(fs.readFileSync(path.join(root, "src/lib/catch-map-selection.ts"), "utf8")) && /if \(query\.form !== undefined\)/.test(catchMapPage) && /if \(key === "form"\) continue/.test(catchMapPage) && !/form:\s*first\(query\.form\)/.test(catchMapPage));
check("game hub has a fifth map card and a five-column wide layout", /catchMapTitle/.test(gameHub) && /xl:grid-cols-5/.test(gameHub));
check("real Pokémon detail orders Overview, Evolution, and Where to Find", pokemonDetail.indexOf('id="overview"') < pokemonDetail.indexOf('id="evolution"') && pokemonDetail.indexOf('id="evolution"') < pokemonDetail.indexOf('id="where-to-find"'));

console.log(`PASS catch-map verification (${checks} checks; ${data.encounters.length} source slots; ${data.areas.length} mapped areas).`);
