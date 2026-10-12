import fs from "node:fs";
import path from "node:path";
import { isDryRun, writeOut } from "./lib/cache.mjs";

const root = path.resolve(".");
const fixtureDir = "scripts/fixtures/catch-map-gen3-2026-10-11";
const source = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "pokemon-encounters.json"), "utf8"));
const areaMetadata = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "location-areas.json"), "utf8"));
const games = ["ruby", "sapphire", "emerald", "firered", "leafgreen"];
const gen3HoennLocations = new Set([
  "hoenn-pokecenter", "hoenn-battle-frontier", "littleroot-town", "petalburg-city", "rustboro-city", "dewford-town", "slateport-city", "mauville-city", "verdanturf-town", "fallarbor-town", "lavaridge-town", "fortree-city", "lilycove-city", "mossdeep-city", "sootopolis-city", "ever-grande-city", "pacifidlog-town",
  "petalburg-woods", "rusturf-tunnel", "granite-cave", "fiery-path", "jagged-pass", "meteor-falls", "desert-underpass", "mt-pyre", "shoal-cave", "abandoned-ship", "new-mauville", "magma-hideout", "team-aqua-hideout", "team-magma-hideout", "seafloor-cavern", "cave-of-origin", "sky-pillar", "hoenn-safari-zone", "mirage-tower", "mirage-island", "southern-island", "desert-ruins", "island-cave", "ancient-tomb", "terra-cave", "marine-cave", "birth-island", "faraway-island", "navel-rock", "roaming-hoenn", "hoenn-altering-cave", "hoenn-victory-road", "artisan-cave",
  ...Array.from({ length: 34 }, (_, i) => `hoenn-route-${101 + i}`),
]);
const specialHoennNodes = {
  "hoenn-pokecenter":"littleroot-town", "hoenn-battle-frontier":"battle-frontier", "hoenn-safari-zone":"safari-zone", "hoenn-victory-road":"victory-road", "hoenn-altering-cave":"altering-cave", "artisan-cave":"artisan-cave", "roaming-hoenn":"roaming-hoenn-area",
  "mt-pyre":"mt-pyre", "hoenn-route-111":"route-111", "hoenn-route-113":"route-113", "hoenn-route-115":"route-115", "hoenn-route-119":"route-119", "hoenn-route-120":"route-120", "hoenn-route-110":"route-110", "hoenn-route-117":"route-117", "hoenn-route-124":"route-124", "hoenn-route-126":"route-126",
};
const frlgKanto = new Set([
  "pallet-town", "viridian-city", "pewter-city", "cerulean-city", "lavender-town", "vermilion-city", "celadon-city", "fuchsia-city", "cinnabar-island", "indigo-plateau", "saffron-city", "kanto-power-plant", "kanto-victory-road-2", "kanto-safari-zone", "pokemon-mansion", "pokemon-tower", "mt-moon", "rock-tunnel", "seafoam-islands", "cerulean-cave", "ss-anne", "digletts-cave", "viridian-forest", "roaming-kanto", "kanto-pokecenter", "kanto-underground-path", "celadon-city", "saffron-city", "kanto-route-2", "kanto-route-3", "kanto-route-4", "kanto-route-12", "kanto-route-13", "kanto-route-14", "kanto-route-15", "kanto-route-16", "kanto-route-17", "kanto-route-18", "kanto-route-22", "kanto-route-23", "kanto-route-24", "kanto-route-25", "kanto-sea-route-19", "kanto-sea-route-20", "kanto-sea-route-21",
  ...Array.from({ length: 25 }, (_, i) => `kanto-route-${i + 1}`),
]);
const seviiNodes = {
  "one-island":"one-island", "two-island":"two-island", "three-island":"three-island", "four-island":"four-island", "five-island":"five-island", "six-island":"six-island", "seven-island":"seven-island", "three-isle-port":"three-isle-port", "kindle-road":"kindle-road", "treasure-beach":"treasure-beach", "cape-brink":"cape-brink", "bond-bridge":"bond-bridge", "water-path":"water-path", "ruin-valley":"ruin-valley", "canyon-entrance":"canyon-entrance", "sevault-canyon":"sevault-canyon", "tanoby-ruins":"tanoby-ruins", "tanoby-chambers":"tanoby-ruins", "monean-chamber":"tanoby-ruins", "liptoo-chamber":"tanoby-ruins", "weepth-chamber":"tanoby-ruins", "dilford-chamber":"tanoby-ruins", "scufib-chamber":"tanoby-ruins", "rixy-chamber":"tanoby-ruins", "viapos-chamber":"tanoby-ruins", "berry-forest":"berry-forest", "icefall-cave":"icefall-cave", "lost-cave":"lost-cave", "pattern-bush":"pattern-bush", "trainer-tower":"trainer-tower", "resort-gorgeous":"resort-gorgeous", "water-labyrinth":"water-labyrinth", "five-isle-meadow":"five-isle-meadow", "memorial-pillar":"memorial-pillar", "outcast-island":"outcast-island", "green-path":"green-path", "trainer-hill":"trainer-tower", "rocket-warehouse":"five-isle-meadow", "dotted-hole":"ruin-valley", "altering-cave":"altering-cave", "kanto-altering-cave":"altering-cave", "faraway-island":"faraway-island", "navel-rock":"navel-rock", "birth-island":"birth-island", "mt-ember":"mt-ember", "sevii-isle-6":"six-island", "sevii-isle-7":"seven-island", "sevii-isle-8":"seven-island", "sevii-isle-9":"seven-island", "sevii-isle-22":"six-island", "sevii-isle-23":"seven-island", "sevii-isle-24":"six-island",
};
const kantoSiteNodes = {
  "kanto-power-plant":"power-plant", "kanto-victory-road-2":"victory-road", "kanto-safari-zone":"safari-zone", "pokemon-mansion":"pokemon-mansion", "pokemon-tower":"pokemon-tower", "mt-moon":"mt-moon", "rock-tunnel":"rock-tunnel", "seafoam-islands":"seafoam-islands", "cerulean-cave":"cerulean-cave", "ss-anne":"ss-anne", "digletts-cave":"digletts-cave", "viridian-forest":"viridian-forest", "kanto-altering-cave":"altering-cave", "roaming-kanto":"roaming-kanto-area", "kanto-pokecenter":"pallet-town", "kanto-underground-path":"underground-path", "monean-chamber":"ruins-of-alph", "liptoo-chamber":"ruins-of-alph", "weepth-chamber":"ruins-of-alph", "dilford-chamber":"ruins-of-alph", "scufib-chamber":"ruins-of-alph", "rixy-chamber":"ruins-of-alph", "viapos-chamber":"ruins-of-alph",
};
function nodeFor(game, location) {
  if (["ruby", "sapphire", "emerald"].includes(game)) {
    if (!gen3HoennLocations.has(location)) throw new Error(`Unmapped Hoenn area location: ${location}`);
    if (["hoenn-pokecenter", "kanto-pokecenter"].includes(location)) return "event-transfer-marker";
    return specialHoennNodes[location] ?? (location.startsWith("hoenn-route-") ? location.replace("hoenn-", "") : location);
  }
  if (["hoenn-pokecenter", "kanto-pokecenter"].includes(location)) return "event-transfer-marker";
  if (frlgKanto.has(location)) {
    if (location.startsWith("kanto-route-")) return `route-${Number(location.match(/(\d+)/)?.[1])}`;
    if (location === "kanto-sea-route-19") return "route-19";
    if (location === "kanto-sea-route-20") return "route-20";
    if (location === "kanto-sea-route-21") return "route-21";
    return kantoSiteNodes[location] ?? location;
  }
  if (Object.hasOwn(seviiNodes, location)) return seviiNodes[location];
  throw new Error(`Unmapped FRLG area location: ${location}`);
}
const areaById = new Map(areaMetadata.map((area) => [area.id, area]));
const retainedAreaIds = new Set(source.pokemon.flatMap((pokemon) => pokemon.records.map((row) => Number(row.location_area.url.split("/").filter(Boolean).at(-1)))));
if (retainedAreaIds.size !== areaMetadata.length) throw new Error("Captured area metadata does not match the exact-game area set.");
const areaRows = [...retainedAreaIds].sort((a,b)=>a-b).map((id) => {
  const area = areaById.get(id);
  if (!area) throw new Error(`Missing location-area metadata ${id}`);
  const sourceGames = games.filter((game)=>source.pokemon.some((pokemon)=>pokemon.records.some((record)=>Number(record.location_area.url.split("/").filter(Boolean).at(-1))===id&&record.version_details.some((version)=>version.version.name===game))));
  const regionByGame = Object.fromEntries(sourceGames.map((game)=>[game,["ruby","sapphire","emerald"].includes(game)?"hoenn":frlgKanto.has(area.location)?"kanto":"sevii"]));
  const nodeIdByGame = Object.fromEntries(sourceGames.map((game)=>[game,nodeFor(game,area.location)]));
  const firstGame=sourceGames[0];
  return { id, name: area.name, location: area.location, nodeId: nodeIdByGame[firstGame], region: regionByGame[firstGame], sourceGames, regionByGame, nodeIdByGame };
});
// Do not allow a map area to disappear due to an undocumented source omission.
const areaByIdRetained = new Map(areaRows.map((area) => [area.id, area]));
const coverage = Object.fromEntries(games.map((game) => [game, new Set()]));
const encounters = [];
for (const pokemon of source.pokemon) for (const record of pokemon.records) {
  const areaId = Number(record.location_area.url.split("/").filter(Boolean).at(-1));
  const area = areaByIdRetained.get(areaId);
  if (!area) throw new Error(`Encounter source area ${areaId} was not mapped.`);
  for (const version of record.version_details) for (const detail of version.encounter_details) {
    const game = version.version.name;
    if (!games.includes(game)) throw new Error(`Unexpected version ${game}`);
    coverage[game].add(pokemon.id);
    const conditions = detail.condition_values.map((condition) => condition.name).sort();
    if (areaId === 806) conditions.push("event-distribution-required", "item-aurora-ticket");
    if (areaId === 807) conditions.push("event-distribution-required", "item-mystic-ticket");
    if (areaId === 808) conditions.push("event-distribution-required", "item-old-sea-map");
    if (area.location === "kanto-altering-cave" && area.name !== "kanto-altering-cave-a") conditions.push("unreleased-mystery-gift-not-distributed");
    if ([243,244,245].includes(pokemon.id) && area.location === "roaming-kanto") {
      const incorrectUnlock = conditions.indexOf("story-progress-beat-elite-four-round-two");
      if (incorrectUnlock >= 0) conditions.splice(incorrectUnlock, 1, "after-delivering-sapphire-to-celio");
      else conditions.push("after-delivering-sapphire-to-celio");
    }
    if ([380,381].includes(pokemon.id) && area.location === "roaming-hoenn" && !conditions.includes("story-progress-hall-of-fame")) conditions.push("story-progress-hall-of-fame");
    if ([380,381].includes(pokemon.id) && area.location === "roaming-hoenn" && game === "emerald" && !conditions.some((condition)=>condition.startsWith("tv-option-"))) conditions.push(pokemon.id===380?"tv-option-red":"tv-option-blue");
    if ([380,381].includes(pokemon.id) && area.location === "southern-island") {
      conditions.push("eon-ticket-event");
      if (game === "emerald") conditions.push(pokemon.id===380?"tv-option-blue":"tv-option-red");
    }
    if ([382,383].includes(pokemon.id) && ["marine-cave","terra-cave"].includes(area.location)) conditions.push("weather-alert-location-varies");
    if (area.location==="shoal-cave" && /high-tide/.test(area.name)) conditions.push("high-tide");
    if (area.location==="shoal-cave" && /low-tide/.test(area.name)) conditions.push("low-tide");
    if (pokemon.id===151 && game==="emerald" && area.location==="faraway-island") conditions.push("japanese-distribution-only");
    if (pokemon.id===251 && detail.method.name==="colosseum-bonus-disc-jpn") conditions.push("external-japanese-ruby-sapphire-transfer");
    if (pokemon.id===360 && ["hoenn-route-130","mirage-island"].includes(area.location)) conditions.push("mirage-island-visible");
    if ([152,155,158].includes(pokemon.id) && game==="emerald" && area.location==="littleroot-town") conditions.push("after-completing-hoenn-pokedex");
    if (pokemon.id===374 && ["ruby","sapphire","emerald"].includes(game) && area.name==="mossdeep-city-stevens-house") conditions.push("story-progress-hall-of-fame");
    const excludedFromNormalViews=area.location==="kanto-altering-cave"&&area.name!=="kanto-altering-cave-a" || areaId===1166&&game!=="ruby";
    encounters.push({ pokemonId:pokemon.id,game,areaId,nodeId:area.nodeIdByGame[game],region:area.regionByGame[game],method:detail.method.name,minLevel:detail.min_level,maxLevel:detail.max_level,chance:detail.chance,conditions:[...new Set(conditions)].sort(),...(excludedFromNormalViews?{excludedFromNormalViews:true}:{}) });
  }
}
for (const area of areaRows) area.playableGames=games.filter((game)=>encounters.some((row)=>row.areaId===area.id&&row.game===game&&!row.excludedFromNormalViews));
encounters.sort((a,b)=>a.game.localeCompare(b.game)||a.region.localeCompare(b.region)||a.nodeId.localeCompare(b.nodeId)||a.areaId-b.areaId||a.pokemonId-b.pokemonId||a.method.localeCompare(b.method)||a.minLevel-b.minLevel||a.maxLevel-b.maxLevel||a.conditions.join(",").localeCompare(b.conditions.join(",")));
const output = {
  _schema: 1, source: "https://pokeapi.co/api/v2/pokemon/{id}/encounters", sourceFixture: `${fixtureDir}/`, generatedAt: "2026-10-11", sourceSpecies: Array.from({length:386},(_,i)=>i+1), sourceGames: games,
  sourceNotes: ["Raw PokeAPI encounter details are retained separately for exact ruby, sapphire, emerald, firered, and leafgreen versions.", "The geometry source is the committed pret/pokeemerald and pokefirered region-map section data captured alongside this fixture.", "Sevii island map positions follow FireRed/LeafGreen region-map section coordinates. The three Sevii regional-map coordinate planes are shown separately; routes do not cross between them.", "Shoal Cave high-tide and low-tide area tables are labeled with their tide requirement.", "Birth Island requires the AuroraTicket, Navel Rock the MysticTicket, and Faraway Island the Japanese Old Sea Map distribution; these event access conditions are distinct from normal play.", "FRLG roaming-beast unlock conditions are corrected from PokeAPI's inaccurate Elite Four rematch flag to the game script condition: deliver the Sapphire to Celio and restore the Network Machine.", "FRLG Altering Cave area B-I encounter rows are retained with unreleased Mystery Gift provenance and excluded from normal map and detail views; these tables were never distributed. Table A is the only obtainable Altering Cave table.", "PokeAPI incorrectly lists static Electrode from team-magma-hideout area 1166 in Sapphire and Emerald; raw rows are retained but excluded from normal views. Only Ruby can access the Lilycove Team Magma hideout; Aqua Hideout area 1165 is Sapphire/Emerald's Lilycove site.", "Wynaut entries on Route 130 and Mirage Island require Mirage Island to be visible; Emerald's Johto starter gifts require the completed Hoenn Pokédex, and Steven's Beldum gift requires the Hall of Fame."],
  coverage: Object.fromEntries(games.map((game)=>[game,{recordedSpecies:[...coverage[game]].sort((a,b)=>a-b),emptySpecies:Array.from({length:386},(_,i)=>i+1).filter((id)=>!coverage[game].has(id))}])),
  areas: areaRows, encounters,
  caveats: ["Encounter-slot chances are not catch probabilities.", "Gift, event, roaming, and static encounters have no wild slot chance.", "An empty source row set means no encounter was recorded in this capture; it does not establish that the species is unobtainable.", "Birth Island, Faraway Island, and Navel Rock access depended on limited event distributions or later distribution services; their tickets were unavailable through normal cartridge play."],
};
const destination = path.join(root,"src/data/catch-map/gen3.json");
fs.mkdirSync(path.dirname(destination),{recursive:true});
writeOut(destination,JSON.stringify(output,null,2)+"\n",isDryRun());
writeOut(path.join(root,"src/data/catch-map/gen3-map-areas.json"),JSON.stringify(areaRows,null,2)+"\n",isDryRun());
const geometrySource = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "region-map-geometry.json"), "utf8"));
writeOut(path.join(root,"src/data/catch-map/gen3-map-sections.json"),JSON.stringify(geometrySource,null,2)+"\n",isDryRun());
console.log(`Seeded ${encounters.length} Gen III slots across ${areaRows.length} mapped areas; coverage: ${games.map((game)=>`${game} ${coverage[game].size}/386`).join(", ")}.`);
