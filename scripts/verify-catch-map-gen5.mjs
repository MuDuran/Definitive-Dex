import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const fixtureDir = "scripts/fixtures/catch-map-gen5-2026-10-18";
const correctionDir = "scripts/fixtures/catch-map-gen5-2026-10-19";
const source = read(`${fixtureDir}/pokemon-encounters.json`);
const baseAreas = read(`${fixtureDir}/location-areas.json`).areas;
const blueBasculin = read(`${correctionDir}/blue-striped-basculin-encounters.json`);
const blueAreas = read(`${correctionDir}/location-areas.json`).areas;
const sourceAreas = [...baseAreas, ...blueAreas.filter((area) => !baseAreas.some((oldArea) => oldArea.id === area.id))];
const grottoCorrection = read(`${correctionDir}/hidden-grotto-chances.json`);
const swarmTable = read(`${correctionDir}/swarms.json`);
const sourceCommits = read(`${fixtureDir}/game-source-commits.json`).repositories;
const data = read("src/data/catch-map/gen5.json");
const mapAreas = read("src/data/catch-map/gen5-map-areas.json");
const townMap = read("src/data/catch-map/gen5-town-map.json");
const translations = Object.fromEntries(["en", "pt"].map((locale) => [locale, read(`messages/${locale}.json`).preview.catchMap]));
const { catchMapHasAlternativeMethod, patchCatchMapQuery } = await import("../src/lib/catch-map-selection.ts");
const { groupCatchMapSlots } = await import("../src/lib/catch-map-groups.ts");
const games = ["black", "white", "black-2", "white-2"];
const areaIdOf = (record) => Number(record.location_area.url.split("/").filter(Boolean).at(-1));
let checks = 0;
const check = (message, condition) => { checks++; assert.ok(condition, message); };

check("base fixture contains each requested game and all National Dex IDs through 649", source.species === 649 && source.pokemon.length === 649 && source.pokemon.every((row, index) => row.id === index + 1) && JSON.stringify(source.games) === JSON.stringify(games));
check("dated Blue-Striped Basculin supplement preserves its variety endpoint and species identity", blueBasculin.sourcePokemonId === 10016 && blueBasculin.speciesId === 550 && blueBasculin.speciesUrl === "https://pokeapi.co/api/v2/pokemon-species/550/" && blueBasculin.varietyName === "basculin-blue-striped" && blueBasculin.records.length > 0);
check("all source revisions are immutable and the BW2 map capture matches its pinned revision", sourceCommits.pokeblack.commit === "67d91a78b16caccbd4fbecdddf8a74c823d208a6" && sourceCommits.pokebw2.commit === "533df99a533938ca0690321abf4e28bd32e6b972" && Object.values(sourceCommits).every((entry) => entry.ref === entry.commit && entry.url === `${entry.repository}/tree/${entry.commit}`) && townMap.commit === sourceCommits.pokebw2.commit);

const expectedSlotsByGame = { black: 2610, white: 2592, "black-2": 3754, "white-2": 3699 };
const baseCapturedCounts = Object.fromEntries(games.map((game) => [game, source.pokemon.reduce((sum, pokemon) => sum + pokemon.records.reduce((recordSum, record) => recordSum + record.version_details.filter((version) => version.version.name === game).reduce((versionSum, version) => versionSum + version.encounter_details.length, 0), 0), 0)]));
const blueCounts = Object.fromEntries(games.map((game) => [game, blueBasculin.records.reduce((sum, record) => sum + record.version_details.filter((version) => version.version.name === game).reduce((n, version) => n + version.encounter_details.length, 0), 0)]));
check("dated base capture retains its historical 12,655 slots and Blue adds exactly 427 slots", JSON.stringify(baseCapturedCounts) === JSON.stringify(expectedSlotsByGame) && Object.values(blueCounts).reduce((sum, count) => sum + count, 0) === 427);

const sourcePokemon = [...source.pokemon.map((pokemon) => ({ ...pokemon, sourcePokemonId: pokemon.id, ...(pokemon.id === 550 ? { formSlug: "basculin-red-striped" } : {}) })), { id: 550, sourcePokemonId: 10016, formSlug: "basculin-blue-striped", records: blueBasculin.records }];
const referencedAreaIds = new Set(sourcePokemon.flatMap((pokemon) => pokemon.records.map(areaIdOf)));
const rawAreaById = new Map(sourceAreas.map((area) => [area.id, area]));
const normalizedAreaById = new Map(data.areas.map((area) => [area.id, area]));
check("all and only captured areas have retained location metadata", referencedAreaIds.size === sourceAreas.length && data.areas.length === sourceAreas.length && [...referencedAreaIds].every((id) => rawAreaById.has(id) && normalizedAreaById.has(id)));
check("all non-anomalous source areas are truly Unova and the only non-Unova rows are the audited area 1176 anomaly", sourceAreas.filter((area) => area.region !== "unova").length === 1 && sourceAreas.find((area) => area.id === 1176)?.region === "kalos" && sourceAreas.filter((area) => area.region !== "unova").every((area) => area.id === 1176 && area.location === "team-flare-secret-hq"));
check("the mapped geography retains all 165 real Unova areas while quarantining only area 1176", mapAreas.length === 166 && mapAreas.filter((area) => !area.excludedFromNormalViews).length === 165 && mapAreas.filter((area) => area.excludedFromNormalViews).map((area) => area.id).join(",") === "1176");

const expected = [];
const coverage = Object.fromEntries(games.map((game) => [game, new Set()]));
const grottoCorrections = new Map(grottoCorrection.corrections.map((row) => [`${row.game}|${row.areaId}|${row.pokemonId}`, row]));
for (const pokemon of sourcePokemon) for (const record of pokemon.records) {
  const areaId = areaIdOf(record), area = normalizedAreaById.get(areaId);
  assert.ok(area, `captured location area ${areaId} has a normalized mapping`);
  for (const version of record.version_details) for (const detail of version.encounter_details) {
    const game = version.version.name;
    const conditions = detail.condition_values.map((condition) => condition.name);
    if (pokemon.id === 494 && area.location === "liberty-garden" && ["black", "white"].includes(game)) conditions.push("event-liberty-pass-required");
    const excluded = areaId === 1176;
    if (!excluded) coverage[game].add(pokemon.id);
    const correction = detail.method.name === "hidden-grotto" ? grottoCorrections.get(`${game}|${areaId}|${pokemon.id}`) : undefined;
    if (correction) assert.equal(detail.chance, correction.sourceChance, `source chance still matches curated correction ${game}/${areaId}/#${pokemon.id}`);
    expected.push({ pokemonId: pokemon.id, game, areaId, nodeId: area.nodeId, region: "unova", method: detail.method.name, minLevel: detail.min_level, maxLevel: detail.max_level, chance: correction?.chance ?? detail.chance, ...(correction ? { sourceChance: correction.sourceChance, chanceBasis: grottoCorrection.chanceBasis } : {}), conditions: [...new Set(conditions)].sort(), ...(pokemon.formSlug ? { sourcePokemonId: pokemon.sourcePokemonId, formSlug: pokemon.formSlug } : {}), excludedFromNormalViews: excluded });
  }
}
const swarmSources = [
  ...swarmTable.blackWhiteRows.map((row) => ({ ...row, levels: swarmTable.blackWhiteLevels, versions: row.games ?? ["black", "white"] })),
  ...swarmTable.black2White2Rows.map((row) => ({ ...row, levels: swarmTable.black2White2Levels, versions: row.games ?? ["black-2", "white-2"] })),
];
for (const row of swarmSources) for (const game of row.versions) {
  const candidates = data.areas.filter((area) => area.location === row.location && (row.areaName === undefined || area.name === row.areaName));
  const area = candidates.find((candidate) => !candidate.name.includes("hidden-grotto"));
  assert.ok(area, `swarm area ${row.location} maps to a captured area`);
  const conditions = [...swarmTable.conditions, ...(row.conditions ?? [])].sort();
  expected.push({ pokemonId: row.pokemonId, game, areaId: area.id, nodeId: area.nodeId, region: "unova", method: "swarm", minLevel: row.levels.min, maxLevel: row.levels.max, chance: swarmTable.rate, conditions, excludedFromNormalViews: false });
  coverage[game].add(row.pokemonId);
}
const rowKey = (row) => [row.pokemonId,row.game,row.areaId,row.nodeId,row.region,row.method,row.minLevel,row.maxLevel,row.chance,row.sourceChance ?? "",row.chanceBasis ?? "",row.conditions.join(","),row.sourcePokemonId ?? "",row.formSlug ?? "",Boolean(row.excludedFromNormalViews)].join("|");
check("every base and variety source slot is replayed with only documented corrections and quarantines", expected.length === data.encounters.length && JSON.stringify(expected.map(rowKey).sort()) === JSON.stringify(data.encounters.map(rowKey).sort()));
check("per-game recorded species and empty-species complements reconstruct through #649", games.every((game) => JSON.stringify(data.coverage[game].recordedSpecies) === JSON.stringify([...coverage[game]].sort((a, b) => a - b) ) && JSON.stringify(data.coverage[game].emptySpecies) === JSON.stringify(Array.from({ length: 649 }, (_, index) => index + 1).filter((id) => !coverage[game].has(id)))));
check("only the exact two Kalos-tagged Tornadus/Thundurus rows are quarantined", data.encounters.filter((row) => row.excludedFromNormalViews).map((row) => `${row.pokemonId}:${row.game}:${row.method}:${row.minLevel}`).sort().join(",") === "641:black:static:40,642:white:static:40");
check("Victini Liberty Pass correction appears in both original versions", ["black", "white"].every((game) => data.encounters.some((row) => row.pokemonId === 494 && row.game === game && row.nodeId === "liberty-garden" && row.conditions.includes("event-liberty-pass-required"))) && data.sourceNotes.some((note) => note.includes("Liberty Pass")));
check("the documented coverage gaps and API detail limitations remain disclosed", [647,648,649].every((id) => games.every((game) => data.coverage[game].emptySpecies.includes(id))) && data.sourceNotes.some((note) => note.includes("Nature Sanctuary #612")) && data.caveats.some((note) => note.includes("Hidden Grotto schedules")));
check("Blue-Striped Basculin maps to #550 with separate localized form slot groups", (() => {
  const red = data.encounters.filter((row) => row.pokemonId === 550 && row.formSlug === "basculin-red-striped");
  const blue = data.encounters.filter((row) => row.pokemonId === 550 && row.formSlug === "basculin-blue-striped");
  const redSlot = red.find((row) => row.game === "black");
  const syntheticBlueSlot = redSlot && { ...redSlot, sourcePokemonId: 10016, formSlug: "basculin-blue-striped" };
  const groupedForms = redSlot && syntheticBlueSlot ? groupCatchMapSlots([redSlot, syntheticBlueSlot]) : [];
  return red.length > 0 && blue.length === 427 && blue.every((row) => row.sourcePokemonId === 10016 && row.pokemonId === 550)
    && games.every((game) => data.coverage[game].recordedSpecies.filter((id) => id === 550).length === 1)
    && groupedForms.length === 2 && groupedForms.map((group) => group.formSlug).sort().join(",") === "basculin-blue-striped,basculin-red-striped"
    && groupedForms.every((group) => group.chance === redSlot?.chance)
    && ["en", "pt"].every((locale) => ["basculin-red-striped", "basculin-blue-striped"].every((form) => translations[locale].forms[form]));
})());
check("Hidden Grotto fractional rates preserve their source chance and use conditional Pokémon-roll totals", (() => {
  const corrected = data.encounters.filter((row) => row.chanceBasis === grottoCorrection.chanceBasis);
  return corrected.length === grottoCorrection.corrections.length
    && corrected.every((row) => row.sourceChance !== row.chance && row.method === "hidden-grotto")
    && grottoCorrection.sources.some((url) => url.includes("scrcmd_hidden_hollow.c"))
    && (() => {
      const totals = new Map();
      for (const row of data.encounters.filter((entry) => entry.method === "hidden-grotto")) {
        const key = `${row.game}|${row.areaId}`;
        totals.set(key, (totals.get(key) ?? 0) + row.chance);
      }
      return totals.size > 0 && [...totals.values()].every((total) => Math.abs(total - 100) < 0.001);
    })();
})());
check("all version-specific swarm rows are present with their exact areas, levels, rate, and conditions", (() => {
  const rows = data.encounters.filter((row) => row.method === "swarm");
  return rows.length === 72
    && games.every((game) => rows.filter((row) => row.game === game).length === (game === "black" || game === "white" ? 17 : 19))
    && games.every((game) => rows.some((row) => row.game === game && row.nodeId === "route-1" && row.pokemonId === 83 && row.minLevel === (game === "black" || game === "white" ? 15 : 40) && row.maxLevel === 55 && row.chance === 40 && row.conditions.includes("national-dex-required") && row.conditions.includes("swarm-active")))
    && ["black", "white"].every((game) => rows.some((row) => row.game === game && row.nodeId === "route-8" && row.pokemonId === 453 && row.conditions.includes("season-not-winter")))
    && swarmTable.sources.black2White2.some((url) => url.includes("enc_pokeset.c"))
    && ["en", "pt"].every((locale) => translations[locale].methods.swarm && translations[locale].conditions["national-dex-required"] && translations[locale].conditions["swarm-active"] && translations[locale].conditions["season-not-winter"]);
})());
check("Route 21 retains all four source methods and its Hidden Grotto empty state offers a scoped All methods recovery", (() => {
  const routeRows = data.encounters.filter((row) => row.nodeId === "route-21" && ["black-2", "white-2"].includes(row.game));
  const methods = ["surf", "surf-spots", "super-rod", "super-rod-spots"];
  const areaIds = new Set(routeRows.map((row) => row.areaId));
  const noSpeciesMatch = catchMapHasAlternativeMethod(routeRows, { location: "route-21", method: "hidden-grotto", pokemon: 999 });
  const restoresMatchingSpecies = catchMapHasAlternativeMethod(routeRows, { location: "route-21", method: "hidden-grotto", pokemon: routeRows[0]?.pokemonId });
  const restoresUnfocused = catchMapHasAlternativeMethod(routeRows, { location: "route-21", method: "hidden-grotto" });
  const restoresSelectedArea = catchMapHasAlternativeMethod(routeRows, { location: "route-21", method: "hidden-grotto", area: 707 });
  const noAreaMatch = catchMapHasAlternativeMethod(routeRows, { location: "route-21", method: "hidden-grotto", area: -1 });
  const patchedQuery = patchCatchMapQuery("game=white-2&dex=national&location=route-21&method=hidden-grotto&area=707&pokemon=164&region=unova", { method: "all" });
  const params = new URLSearchParams(patchedQuery);
  const component = fs.readFileSync(path.join(root, "src/components/design-preview/CatchMap.tsx"), "utf8");
  return ["black-2", "white-2"].every((game) => {
    const gameRows = routeRows.filter((row) => row.game === game);
    return gameRows.length === 20 && new Set(gameRows.map((row) => row.pokemonId)).size === 8 && methods.every((method) => gameRows.some((row) => row.method === method));
  }) && areaIds.size === 1 && restoresMatchingSpecies && restoresUnfocused && restoresSelectedArea && !noSpeciesMatch && !noAreaMatch
    && params.get("method") === "all" && params.get("game") === "white-2" && params.get("location") === "route-21" && params.get("area") === "707" && params.get("pokemon") === "164" && params.get("region") === "unova"
    && component.includes("hasOtherMethodsAtLocation &&") && component.includes("resetCarouselFor({ method: \"all\" })") && component.includes("writeUrl({ method: \"all\" })");
})());
check("slot chance remains absent from non-wild methods in rendered encounter rows", data.encounters.filter((row) => ["static", "gift", "gift-egg", "npc-trade"].includes(row.method)).every((row) => row.chance === 0 || row.chance === 100));

const { catchMapGen5Geometry } = await import("../src/lib/catch-map-gen5-geometry.ts");
const { nearestInteractiveMapPath } = await import("../src/lib/catch-map-regions.ts");
const { catchMapAreaLabel } = await import("../src/lib/catch-map-labels.ts");
const hubMiniMap = fs.readFileSync(path.join(root, "src/components/design-preview/GameHub.tsx"), "utf8");
const globalStyles = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8");
const methodLabels = ["dark-grass", "grass-spots", "cave-spots", "bridge-spots", "super-rod-spots", "surf-spots", "hidden-grotto"];
check("all Gen V method labels and season conditions have English and Portuguese copy", ["en", "pt"].every((locale) => methodLabels.every((method) => translations[locale].methods[method]) && ["season-spring", "season-summer", "season-autumn", "season-winter"].every((condition) => translations[locale].conditions[condition])));
check("original games and sequels default to their respective starter towns", /GEN5_DEFAULT_LOCATIONS: Partial<Record<CatchMapGameId, string>>/.test(fs.readFileSync(path.join(root, "src/components/design-preview/CatchMap.tsx"), "utf8")) && /black: "nuvema-town"[\s\S]*"black-2": "aspertia-city"/.test(fs.readFileSync(path.join(root, "src/components/design-preview/CatchMap.tsx"), "utf8")));
check("new region, titles, source notes, and coverage note exist in both locales", ["en", "pt"].every((locale) => translations[locale].regions.unova && translations[locale].mapTitles.unova && translations[locale].coverageNotes.unova && translations[locale].sourceNote));
check("the hub mini map renders reference cities above roads and includes decorative land and water connectors", hubMiniMap.indexOf("geometry.routes.map") < hubMiniMap.lastIndexOf("geometry.referenceNodesOnTop && geometry.referenceNodes") && hubMiniMap.includes("geometry.decorativeRoads?.map") && hubMiniMap.includes("geometry.decorativeWaterways?.map"));
check("hub mini-map sea paths use the same blue dashed road treatment as the full map", hubMiniMap.includes('route.overWater ? " game-hub-map-road--water"') && globalStyles.includes(".game-hub-map-road--water { stroke: #293849") && globalStyles.includes("stroke-dasharray: .1 .3"));
check("both locales explain informational map references without implying encounter availability", ["en", "pt"].every((locale) => translations[locale].referenceLabel && translations[locale].referenceNoEncounters && translations[locale].closeReference && translations[locale].markerLegendLabel && translations[locale].legendCity && translations[locale].legendSite && translations[locale].legendReference && translations[locale].legendConnection));
check("Gen V connector controls reuse only the existing decorative road and water coordinates", (() => {
  const geometry = catchMapGen5Geometry("white-2");
  return geometry.referencePaths?.length === 8
    && geometry.referencePaths.slice(0, 7).every((path, index) => path.points === geometry.decorativeRoads?.[index])
    && geometry.referencePaths[7].points === geometry.decorativeWaterways?.[0]
    && geometry.referencePaths.every((path) => path.en && path.pt);
})());
check("nearest interactive-path lookup includes route branches and chooses the closest named connector", (() => {
  const routes = [{ locationId: "branch-route", points: [[0, 0], [1, 0]], branches: [[[1, 0], [1, 1]]] }];
  const references = [{ id: "bridge", points: [[1.05, 0.2], [1.05, 0.8]], en: "Bridge", pt: "Ponte" }];
  return nearestInteractiveMapPath(routes, references, 1.04, 0.5)?.id === "bridge"
    && nearestInteractiveMapPath(routes, references, 0.99, 0.5)?.id === "branch-route";
})());
const catchMapComponent = fs.readFileSync(path.join(root, "src/components/design-preview/CatchMap.tsx"), "utf8");
check("reference-city markers are labeled keyboard controls and the detail card does not change encounter selection", catchMapComponent.includes('role="button" tabIndex={focusedTarget === node.id ? 0 : -1}') && catchMapComponent.includes("openReference(node.id)") && catchMapComponent.includes("referenceNoEncounters") && catchMapComponent.includes("nearestInteractiveMapPath") && catchMapComponent.includes("previewNode && !activeReference && !previewReference") && catchMapComponent.includes("previewReferenceAt(node.id") && catchMapComponent.includes("clickLandmark(event, node)") && catchMapComponent.includes("markerLegendLabel") && catchMapComponent.includes("suppressReferenceFocusPreviewRef.current = activeReference"));

for (const game of games) {
  const geometry = catchMapGen5Geometry(game, "unova");
  const expectedNodeIds = new Set(mapAreas.filter((area) => area.sourceGames.includes(game) && !area.excludedFromNormalViews).map((area) => area.nodeId));
  check(`${game} places every selectable area and gives each area node a single selectable map node`, [...expectedNodeIds].every((id) => geometry.nodes.some((node) => node.id === id)) && new Set(geometry.nodes.map((node) => node.id)).size === geometry.nodes.length);
  check(`${game} renders exactly its source-backed roads and selectable bridges`, geometry.routes.every((route) => expectedNodeIds.has(route.locationId)) && geometry.routes.every((route) => geometry.nodes.some((node) => node.id === route.locationId)));
  check(`${game} paths are finite orthogonal polylines and water is clearly marked`, geometry.routes.every((route) => route.points.length >= 2 && route.points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)) && route.points.slice(1).every(([x, y], index) => x === route.points[index][0] || y === route.points[index][1])) && geometry.routes.filter((route) => ["route-17", "route-18", "route-21"].includes(route.locationId)).every((route) => route.overWater === true));
  const project = (point, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], square = dx * dx + dy * dy;
    const t = square ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / square)) : 0;
    return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
  };
  const routeTargetsClear = geometry.routes.every((route) => {
    const marker = geometry.nodes.find((node) => node.id === route.locationId);
    const distanceToOtherRoad = geometry.routes.filter((other) => other !== route).flatMap((other) => other.points.slice(1).map((point, index) => project([marker.x, marker.y], other.points[index], point))).reduce((best, distance) => Math.min(best, distance), Infinity);
    const distanceToNonRouteNode = geometry.nodes.filter((node) => node.kind !== "route" && node.id !== marker.id).map((node) => Math.hypot(marker.x - node.x, marker.y - node.y)).reduce((best, distance) => Math.min(best, distance), Infinity);
    return Math.min(distanceToOtherRoad, distanceToNonRouteNode) >= 0.65;
  });
  check(`${game} selectable route and bridge targets clear neighboring paths and landmarks`, routeTargetsClear);
  const roadsHaveDistinctCorridors = geometry.routes.every((first, firstIndex) => geometry.routes.slice(firstIndex + 1).every((second) => {
    const firstLines = first.points.slice(1).map((point, index) => [first.points[index], point]);
    const secondLines = second.points.slice(1).map((point, index) => [second.points[index], point]);
    return firstLines.every(([a, b]) => secondLines.every(([c, d]) => {
      const aVertical = a[0] === b[0], cVertical = c[0] === d[0];
      const firstEndpoint = (point) => [first.points[0], first.points.at(-1)].some(([x, y]) => x === point[0] && y === point[1]);
      const secondEndpoint = (point) => [second.points[0], second.points.at(-1)].some(([x, y]) => x === point[0] && y === point[1]);
      if (aVertical === cVertical) {
        const sameLine = aVertical ? a[0] === c[0] : a[1] === c[1];
        if (!sameLine) return true;
        const firstStart = aVertical ? a[1] : a[0], firstEnd = aVertical ? b[1] : b[0];
        const secondStart = aVertical ? c[1] : c[0], secondEnd = aVertical ? d[1] : d[0];
        return Math.min(Math.max(firstStart, firstEnd), Math.max(secondStart, secondEnd))
          - Math.max(Math.min(firstStart, firstEnd), Math.min(secondStart, secondEnd)) <= 0;
      }
      const vertical = aVertical ? [a, b] : [c, d];
      const horizontal = aVertical ? [c, d] : [a, b];
      const crossing = [vertical[0][0], horizontal[0][1]];
      const meets = crossing[0] >= Math.min(horizontal[0][0], horizontal[1][0])
        && crossing[0] <= Math.max(horizontal[0][0], horizontal[1][0])
        && crossing[1] >= Math.min(vertical[0][1], vertical[1][1])
        && crossing[1] <= Math.max(vertical[0][1], vertical[1][1]);
      return !meets || firstEndpoint(crossing) || secondEndpoint(crossing);
    }));
  }));
  check(`${game} numeric routes and bridge paths do not overlap corridors; crossings occur only at route endpoints`, roadsHaveDistinctCorridors);
  check(`${game} provides distinct version-specific Unova topology`, (game === "black" || game === "white") ? geometry.routes.some((route) => route.locationId === "route-10") && !geometry.routes.some((route) => route.locationId === "route-23") : geometry.routes.some((route) => route.locationId === "route-23") && !geometry.routes.some((route) => route.locationId === "route-10"));

  const polygons = geometry.landmasses.map((path) => path.match(/[MLZ]|-?\d+(?:\.\d+)?/g) ?? []).map((tokens) => {
    const points = [];
    for (let index = 0; index < tokens.length;) {
      const command = tokens[index++];
      if (command === "Z") break;
      const x = Number(tokens[index++]);
      const y = Number(tokens[index++]);
      points.push([x, y]);
    }
    return points;
  });
  const inside = (point, polygon) => {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
      if ((yi > point[1]) !== (yj > point[1]) && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) result = !result;
    }
    return result;
  };
  const visibleCities = [...geometry.nodes, ...geometry.referenceNodes].filter((node) => node.kind === "city");
  check(`${game} city and town markers sit on a drawn landmass`, visibleCities.every((node) => polygons.some((polygon) => inside([node.x, node.y], polygon))));
}

check("Black City and White Forest reference markers follow their matching original and sequel versions", ["black", "black-2"].every((game) => catchMapGen5Geometry(game).referenceNodes.some((node) => node.id === "black-city") && !catchMapGen5Geometry(game).referenceNodes.some((node) => node.id === "white-forest")) && ["white", "white-2"].every((game) => catchMapGen5Geometry(game).referenceNodes.some((node) => node.id === "white-forest") && !catchMapGen5Geometry(game).referenceNodes.some((node) => node.id === "black-city")) && catchMapGen5Geometry("black").referenceNodes.every((node) => !["aspertia-city", "floccesy-town", "virbank-city", "lentimas-town", "humilau-city"].includes(node.id)));
check("all source encounter areas keep distinct selector labels for grouped floor/room areas in both locales", ["en", "pt"].every((locale) => {
  const labels = ["trial-chamber", "guidance-chamber", "rocky-mountain-room", "glacier-room", "iron-room"].map((location) => {
    const area = mapAreas.find((entry) => entry.location === location);
    return area && catchMapAreaLabel(area, locale, "black-2");
  });
  return labels.every(Boolean) && new Set(labels).size === labels.length && labels.every((label) => !label.endsWith(" · Area"));
}));

console.log(`Gen V catch-map verification passed (${checks} checks; ${data.encounters.length} source slots, ${mapAreas.length} areas).`);
