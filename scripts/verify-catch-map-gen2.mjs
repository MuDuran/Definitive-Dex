import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const fixtureDir = "scripts/fixtures/catch-map-gen2-2026-10-11";
const source = read(`${fixtureDir}/pokemon-encounters.json`);
const sourceAreas = read(`${fixtureDir}/location-areas.json`);
const data = read("src/data/catch-map/johto.json");
const en = read("messages/en.json").preview.catchMap;
const pt = read("messages/pt.json").preview.catchMap;
let checks = 0;
const check = (label, value) => { checks++; assert.ok(value, label); };
const sourceGames = ["gold", "silver", "crystal"];
const areaById = new Map(data.areas.map((area) => [area.id, area]));
const retainedSourceIds = new Set(source.pokemon.flatMap((pokemon) => pokemon.records.map((record) => Number(record.location_area.url.match(/location-area\/(\d+)/)?.[1]))));

check("the fixture includes every Gen II species ID in order", source.pokemon.length === 251 && source.pokemon.every((row, index) => row.id === index + 1));
check("the fixture retains empty PokeAPI encounter arrays", source.pokemon.some((pokemon) => pokemon.records.length === 0));
check("only exact Gold, Silver, and Crystal version records are captured", source.pokemon.every((pokemon) => pokemon.records.every((record) => record.version_details.every((detail) => sourceGames.includes(detail.version.name)))));
check("dataset declares exact games and excludes HGSS", JSON.stringify(data.sourceGames) === JSON.stringify(sourceGames) && !data.sourceGames.some((game) => /heartgold|soulsilver/i.test(game)));
check("every source area is explicitly mapped and area metadata is complete", sourceAreas.length === retainedSourceIds.size && data.areas.length === retainedSourceIds.size && [...retainedSourceIds].every((id) => areaById.has(id) && data.areas.some((area) => area.id === id && area.nodeId && area.region)));

const expected = [];
const expectedCoverage = Object.fromEntries(sourceGames.map((game) => [game, new Set()]));
for (const pokemon of source.pokemon) for (const record of pokemon.records) {
  const areaId = Number(record.location_area.url.match(/location-area\/(\d+)/)[1]);
  for (const version of record.version_details) for (const detail of version.encounter_details) {
    expectedCoverage[version.version.name].add(pokemon.id);
    const conditions = detail.condition_values.map((condition) => condition.name);
    if (pokemon.id === 130 && areaId === 242 && detail.method.name === "static") conditions.push("always-shiny");
    expected.push({ pokemonId:pokemon.id,game:version.version.name,areaId,nodeId:areaById.get(areaId).nodeId,region:areaById.get(areaId).region,method:detail.method.name,minLevel:detail.min_level,maxLevel:detail.max_level,chance:detail.chance,conditions:conditions.sort() });
  }
}
const contest = [[10,20,7,18],[13,20,7,18],[11,10,9,18],[14,10,9,18],[12,5,12,15],[15,5,12,15],[48,10,10,16],[46,10,10,17],[123,5,13,14],[127,5,13,14]];
for (const game of sourceGames) for (const [pokemonId,chance,minLevel,maxLevel] of contest) {
  expectedCoverage[game].add(pokemonId);
  expected.push({ pokemonId,game,areaId:207,nodeId:"national-park",region:"johto",method:"bug-contest",minLevel,maxLevel,chance,conditions:["weekday-tuesday-thursday-saturday"] });
}
const key = (row) => [row.game,row.region,row.nodeId,row.areaId,row.pokemonId,row.method,row.minLevel,row.maxLevel,row.chance,row.conditions.join(",")].join("|");
check("all raw source slots and ten contest entries per game are retained exactly", JSON.stringify(expected.map(key).sort()) === JSON.stringify(data.encounters.map(key).sort()));
check("coverage recorded and empty IDs are complementary through 251", sourceGames.every((game) => JSON.stringify(data.coverage[game].recordedSpecies) === JSON.stringify([...expectedCoverage[game]].sort((a,b)=>a-b)) && JSON.stringify(data.coverage[game].emptySpecies) === JSON.stringify(Array.from({length:251},(_,i)=>i+1).filter((id)=>!expectedCoverage[game].has(id)))));
check("all three Bug Contest rows include Scyther and Pinsir and omit unused Venomoth", sourceGames.every((game) => data.encounters.filter((row) => row.game === game && row.method === "bug-contest").length === 10 && [123,127].every((id) => data.encounters.some((row) => row.pokemonId === id && row.game === game && row.method === "bug-contest")) && !data.encounters.some((row) => row.pokemonId === 49 && row.game === game && row.method === "bug-contest")));
check("Bug Contest records are limited to Tue/Thu/Sat and National Park", data.encounters.filter((row) => row.method === "bug-contest").every((row) => row.nodeId === "national-park" && row.conditions.includes("weekday-tuesday-thursday-saturday")));
check("Power Plant area 330 remains mapped to Gen II Kanto", areaById.get(330)?.nodeId === "power-plant" && areaById.get(330)?.region === "kanto" && data.encounters.some((row) => row.areaId === 330 && row.method === "npc-trade"));
check("the Lake of Rage Gyarados is a separate guaranteed-shiny level-30 static", data.encounters.some((row) => row.pokemonId === 130 && row.game === "gold" && row.areaId === 242 && row.method === "static" && row.minLevel === 30 && row.maxLevel === 30 && row.conditions.includes("always-shiny")) && ["good-rod","super-rod","surf"].some((method) => data.encounters.some((row) => row.pokemonId === 130 && row.game === "gold" && row.areaId === 242 && row.method === method)));
check("roaming-grass records use a Johto-wide marker and awakened-beasts condition", data.encounters.filter((row) => row.method === "roaming-grass").length > 0 && data.encounters.filter((row) => row.method === "roaming-grass").every((row) => [243,244,245].includes(row.pokemonId) && row.nodeId === "roaming-johto-area" && row.conditions.includes("story-progress-awakened-beasts")));
check("Suicune is static at Tin Tower in Crystal; Lapras is a Friday Union Cave B2F encounter", data.encounters.some((row) => row.pokemonId === 245 && row.game === "crystal" && row.nodeId === "tin-tower" && row.method === "static") && data.encounters.some((row) => row.pokemonId === 131 && row.nodeId === "union-cave" && row.conditions.includes("weekday-friday") && data.areas.find((area) => area.id === row.areaId)?.name.includes("b2f")));
check("Red Gyarados uses Crystal's Lake of Rage event area and Celebi is the Crystal VC event", data.encounters.some((row) => row.pokemonId === 130 && row.game === "crystal" && row.nodeId === "lake-of-rage" && row.minLevel === 30 && row.conditions.includes("always-shiny")) && data.encounters.some((row) => row.pokemonId === 251 && row.game === "crystal" && row.nodeId === "ilex-forest" && row.method === "static" && row.conditions.includes("other-virtual-console")));
check("Ho-Oh's documented game levels are 40/70/60", [40,70,60].every((level,index) => data.encounters.some((row) => row.pokemonId === 250 && row.game === sourceGames[index] && row.method === "static" && row.minLevel === level && row.maxLevel === level)));
check("Route 7 Houndour retains Gold/Silver versus Crystal night encounter differences", ["gold","silver"].every((game) => { const rows=data.encounters.filter((row)=>row.pokemonId===228&&row.game===game&&row.areaId===301&&row.method==="walk"&&row.conditions.includes("time-night")); return rows.length===2&&rows.every((row)=>row.minLevel===15)&&rows.reduce((sum,row)=>sum+row.chance,0)===5; }) && data.encounters.some((row)=>row.pokemonId===228&&row.game==="crystal"&&row.areaId===301&&row.method==="walk"&&row.minLevel===18&&row.maxLevel===18&&row.chance===20&&row.conditions.includes("time-night")));
check("new source methods and conditions have both English and Portuguese labels", [...new Set(data.encounters.map((row) => row.method))].every((method) => en.methods[method] && pt.methods[method]) && ["weekday-tuesday-thursday-saturday","story-progress-awakened-beasts","other-virtual-console","always-shiny"].every((condition) => en.conditions[condition] && pt.conditions[condition]));

const geometry = await import("../src/lib/catch-map-johto-geometry.ts");
const nodeIds = new Set([...geometry.JOHTO_NODES,...geometry.GEN2_KANTO_NODES].map((node) => node.id));
check("every Gen II encounter target has a selectable map node", data.areas.every((area) => nodeIds.has(area.nodeId)) && data.encounters.every((row) => nodeIds.has(row.nodeId)));
check("closed Kanto facilities have no Gen II map targets", !["safari-zone","cerulean-cave","pokemon-tower"].some((node) => data.areas.some((area) => area.nodeId === node)));
check("destroyed or absent GSC landmarks are not shown in postgame Kanto", !["pokemon-mansion","cinnabar-lab","ss-anne"].some((node) => geometry.GEN2_KANTO_NODES.some((candidate) => candidate.id === node)));
check("Gen II map includes accessible postgame landmarks", ["victory-road","mt-silver","power-plant","route-26","route-27","route-28"].every((node) => nodeIds.has(node)));
const johtoNode = (id) => geometry.JOHTO_NODES.find((node) => node.id === id);
check("Johto landmarks preserve source town-map cardinal topology", johtoNode("new-bark-town").x > johtoNode("cherrygrove-city").x && johtoNode("new-bark-town").y === johtoNode("cherrygrove-city").y && johtoNode("violet-city").x < johtoNode("cherrygrove-city").x && johtoNode("violet-city").y < johtoNode("cherrygrove-city").y && johtoNode("goldenrod-city").x < johtoNode("cherrygrove-city").x && johtoNode("ecruteak-city").y < johtoNode("goldenrod-city").y && johtoNode("olivine-city").x < johtoNode("ecruteak-city").x && johtoNode("cianwood-city").x < johtoNode("olivine-city").x && johtoNode("mahogany-town").x > johtoNode("ecruteak-city").x && johtoNode("mahogany-town").y === johtoNode("ecruteak-city").y && johtoNode("lake-of-rage").y < johtoNode("mahogany-town").y && johtoNode("blackthorn-city").x > johtoNode("mahogany-town").x);
check("Ilex Forest lies west of Azalea by Route 34 and Mt. Mortar is alongside Route 42", johtoNode("ilex-forest").x < johtoNode("azalea-town").x && Math.abs(johtoNode("ilex-forest").x - johtoNode("route-34").x) < 1 && Math.abs(johtoNode("mt-mortar").x - johtoNode("route-42").x) <= 1 && Math.abs(johtoNode("mt-mortar").y - johtoNode("route-42").y) <= 1);
check("Ruins of Alph are south-west of Violet City rather than level with it", johtoNode("ruins-of-alph").x < johtoNode("violet-city").x && johtoNode("ruins-of-alph").y > johtoNode("violet-city").y);
check("roaming geometry is not pinned to a fabricated route or Burned Tower", geometry.JOHTO_NODES.find((node) => node.id === "roaming-johto-area")?.kind === "site" && !["burned-tower","route-29"].includes(data.encounters.find((row) => row.pokemonId === 243 && row.method === "roaming-grass")?.nodeId));
const routeIds = new Set(geometry.JOHTO_ROUTE_PATHS.map((route) => route.locationId));
check("each Johto route target is connected to its own visible path", geometry.JOHTO_NODES.filter((node) => node.kind === "route").every((node) => routeIds.has(node.id) && geometry.JOHTO_ROUTE_PATHS.find((route) => route.locationId === node.id).points.some(([x,y]) => x === node.x && y === node.y)));
check("each postgame Kanto route target is connected to its own visible path", geometry.GEN2_KANTO_NODES.filter((node) => node.kind === "route").every((node) => geometry.GEN2_KANTO_ROUTE_PATHS.some((route) => route.locationId === node.id && route.points.some(([x,y]) => x === node.x && y === node.y))));
check("route path segments remain orthogonal", geometry.JOHTO_ROUTE_PATHS.every((route) => route.points.slice(1).every(([x,y],index) => x === route.points[index][0] || y === route.points[index][1])));

const page = fs.readFileSync(path.join(root,"src/app/[locale]/catch-map/page.tsx"),"utf8");
const component = fs.readFileSync(path.join(root,"src/components/design-preview/CatchMap.tsx"),"utf8");
const detailComponent = fs.readFileSync(path.join(root,"src/components/design-preview/CatchLocations.tsx"),"utf8");
const locationHelper = fs.readFileSync(path.join(root,"src/lib/catch-map-locations.ts"),"utf8");
check("catch-map validates supported game IDs and uses the central game config for deep-link regions and Pokédex caps", /isCatchMapGame\(rawGame\)/.test(page) && /locationRegion/.test(page) && /gameConfig\?\.defaultRegion/.test(page) && /CATCH_MAP_GAME_CONFIG\[gameId\]\.speciesCap/.test(page) && /previewContext\(\{ game: game\.id, dex: query\.dex \}\)/.test(page));
check("the client infers region from deep-link location and serializes explicit region state", /inferredRegion/.test(component) && /catchMapParams\.set\("region", selectedRegion\)/.test(component));
check("map pointer and keyboard coordinates use the SVG screen matrix with letterboxing", /getScreenCTM\(\)/.test(component) && /matrix\.inverse\(\)/.test(component) && /const \[x, y\] = mapTargetPoint\(target\)/.test(component) && /new DOMPoint\(x, y\)\.matrixTransform\(matrix\)/.test(component));
check("changing games clears the method and writes a destination-compatible primary or retained dex", /const nextMethod = "all"/.test(component) && /writeUrl\(\{ game: gameId, region: nextRegion, location, area: -1, method: nextMethod/.test(component) && /catchMapDexForGame\(destinationGame\.pokedexes, dex\)/.test(component) && /\}, nextDex\)/.test(component));
const chanceMethods = (source) => source.match(/const WILD_METHODS = new Set\(\[(.*?)\]\)/s)?.[1] ?? "";
check("fixed item-triggered Sudowoodo and roaming/static encounters hide false chance labels on both surfaces", chanceMethods(component) === chanceMethods(detailComponent) && /bug-contest/.test(chanceMethods(component)) && /headbutt-low/.test(chanceMethods(component)) && /rock-smash/.test(chanceMethods(component)) && !/squirt-bottle|roaming-grass/.test(chanceMethods(component)));
check("species detail map links preserve region and version chooser remains game-scoped", /region/.test(locationHelper) && /catchMapDetailVersionHref/.test(locationHelper));
check("locale key structures and placeholders match", JSON.stringify(Object.keys(en).sort()) === JSON.stringify(Object.keys(pt).sort()) && Object.entries(en).every(([name,value]) => typeof value === "string" ? JSON.stringify([...value.matchAll(/\{(\w+)\}/g)].map((match)=>match[1]).sort()) === JSON.stringify([...String(pt[name]).matchAll(/\{(\w+)\}/g)].map((match)=>match[1]).sort()) : JSON.stringify(Object.keys(value).sort()) === JSON.stringify(Object.keys(pt[name]).sort())));
check("fixture provenance and known coverage caveats are present", data.sourceFixture === `${fixtureDir}/` && data.caveats.some((note) => /Virtual Console-only/.test(note)) && data.sourceNotes.some((note) => /Power Plant area 330 is retained/.test(note)));

console.log(`PASS Gen II catch-map verification (${checks} checks; ${data.encounters.length} encounter slots; ${data.areas.length} mapped areas).`);
