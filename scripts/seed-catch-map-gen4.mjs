import fs from "node:fs";
import path from "node:path";
import { isDryRun, writeOut } from "./lib/cache.mjs";

const root = path.resolve(".");
const fixtureDir = "scripts/fixtures/catch-map-gen4-2026-10-13";
const source = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "pokemon-encounters.json"), "utf8"));
const metadataFile = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "location-areas.json"), "utf8"));
const areaMetadata = metadataFile.areas;
const townMapCapture = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "platinum-town-map-data.json"), "utf8"));
const games = ["diamond", "pearl", "platinum", "heartgold", "soulsilver"];

const johtoSites = new Set(["new-bark-town","cherrygrove-city","violet-city","azalea-town","goldenrod-city","ecruteak-city","olivine-city","cianwood-city","mahogany-town","blackthorn-city","sprout-tower","ruins-of-alph","union-cave","slowpoke-well","ilex-forest","national-park","burned-tower","bell-tower","whirl-islands","mt-mortar","lake-of-rage","ice-path","dragons-den","dark-cave","tohjo-falls","victory-road","johto-safari-zone","safari-zone-gate","embedded-tower","team-rocket-hq","sinjoh-ruins","roaming-johto","johto-pokemart"]);
const kantoSites = new Set(["pallet-town","viridian-city","pewter-city","cerulean-city","lavender-town","vermilion-city","celadon-city","fuchsia-city","cinnabar-island","saffron-city","indigo-plateau","mt-moon","mt-moon-square","cerulean-cave","digletts-cave","kanto-power-plant","pokemon-tower","rock-tunnel","seafoam-islands","viridian-forest","kanto-victory-road-1","roaming-kanto","kanto-pokemart","mt-silver"]);

function regionFor(location) {
  if (location.startsWith("sinnoh-") || ["acuity-lakefront","canalave-city","celestic-town","distortion-world","eterna-city","eterna-forest","floaroma-meadow","flower-paradise","fuego-ironworks","great-marsh","hearthome-city","iron-island","lake-acuity","lake-valor","lake-verity","lost-tower","maniac-tunnel","mt-coronet","newmoon-island","old-chateau","oreburgh-city","oreburgh-gate","oreburgh-mine","pastoria-city","ravaged-path","resort-area","roaming-sinnoh","sendoff-spring","snowpoint-city","snowpoint-temple","solaceon-ruins","spear-pillar","stark-mountain","sunyshore-city","trophy-garden","twinleaf-town","turnback-cave","valley-windworks","valor-lakefront","veilstone-city","wayward-cave","ruin-maniac-cave","floaroma-town","jubilife-city","sandgem-town","solaceon-town"].includes(location)) return "sinnoh";
  if (location.startsWith("johto-") || johtoSites.has(location) || location.startsWith("roaming-johto") || location === "azalea-town" || location === "blackthorn-city" || location === "bell-tower" || location === "burned-tower" || location === "dark-cave" || location === "dragons-den" || location === "ice-path" || location === "mt-mortar" || location === "ruins-of-alph" || location === "safari-zone-gate" || location === "slowpoke-well" || location === "sprout-tower" || location === "team-rocket-hq" || location === "tohjo-falls" || location === "union-cave" || location === "whirl-islands" || location === "unknown-all-bugs" || location === "unknown-all-poliwag" || location === "unknown-all-rattata" || location === "embedded-tower" || location === "sinjoh-ruins") return "johto";
  if (location.startsWith("kanto-") || kantoSites.has(location) || ["celadon-city","cerulean-cave","cerulean-city","cinnabar-island","digletts-cave","fuchsia-city","kanto-power-plant","lavender-town","mt-moon","pallet-town","pewter-city","rock-tunnel","saffron-city","seafoam-islands","vermilion-city","viridian-city","viridian-forest","pokedex-pokemart"].includes(location)) return "kanto";
  throw new Error(`Unmapped Gen IV source location: ${location}`);
}

function nodeFor(location, areaName) {
  const route = location.match(/^(?:sinnoh-|johto-|kanto-)(?:sea-)?route-(\d+)$/);
  if (route) return `route-${Number(route[1])}`;
  const names = {
    "sinnoh-pokemon-league":"sinnoh-pokemon-league", "sinnoh-victory-road":"victory-road", "kanto-victory-road-1":"victory-road", "bell-tower":"tin-tower",
    "johto-sea-route-40":"route-40", "johto-sea-route-41":"route-41", "sinnoh-sea-route-220":"route-220", "sinnoh-sea-route-223":"route-223", "sinnoh-sea-route-226":"route-226", "sinnoh-sea-route-230":"route-230",
    "roaming-sinnoh":"roaming-sinnoh-area", "roaming-johto":"roaming-johto-area", "roaming-kanto":"roaming-kanto-area",
    "sinnoh-route-225":"route-225", "sinnoh-route-226":"route-226", "sinnoh-route-227":"route-227", "sinnoh-route-228":"route-228", "sinnoh-route-229":"route-229", "sinnoh-route-230":"route-230",
    "unknown-all-bugs":"unused-encounter-table", "unknown-all-poliwag":"unused-encounter-table", "unknown-all-rattata":"unused-encounter-table",
    "johto-pokemart":"johto-pokemart", "sinnoh-pokemart":"sinnoh-pokemart", "sinnoh-hall-of-origin-1":"hall-of-origin",
    "kanto-power-plant":"power-plant", "kanto-route-1":"route-1", "kanto-route-2":"route-2", "kanto-route-3":"route-3", "kanto-route-4":"route-4", "kanto-route-5":"route-5", "kanto-route-6":"route-6", "kanto-route-7":"route-7", "kanto-route-8":"route-8", "kanto-route-9":"route-9", "kanto-route-10":"route-10", "kanto-route-11":"route-11", "kanto-route-12":"route-12", "kanto-route-13":"route-13", "kanto-route-14":"route-14", "kanto-route-15":"route-15", "kanto-route-16":"route-16", "kanto-route-17":"route-17", "kanto-route-18":"route-18", "kanto-route-19":"route-19", "kanto-route-20":"route-20", "kanto-route-21":"route-21", "kanto-route-22":"route-22", "kanto-route-24":"route-24", "kanto-route-25":"route-25", "kanto-route-26":"route-26", "kanto-route-27":"route-27", "kanto-route-28":"route-28", "kanto-sea-route-19":"route-19", "kanto-sea-route-20":"route-20", "kanto-sea-route-21":"route-21",
  };
  if (names[location]) return names[location];
  if (location.startsWith("sinnoh-route-")) return `route-${Number(location.slice(13))}`;
  if (location.startsWith("johto-route-")) return `route-${Number(location.slice(12))}`;
  if (location.startsWith("kanto-route-")) return `route-${Number(location.slice(12))}`;
  const areaSpecial = areaName.match(/^johto-safari-zone-(.+)$/);
  if (areaSpecial) return "johto-safari-zone";
  const facility = location.replace(/^sinnoh-/, "");
  return facility;
}

const areaById = new Map(areaMetadata.map((area) => [area.id, area]));
const referencedIds = new Set(source.pokemon.flatMap((pokemon) => pokemon.records.map((row) => Number(row.location_area.url.split("/").filter(Boolean).at(-1)))));
if (referencedIds.size !== areaMetadata.length) throw new Error("Captured Gen IV area metadata does not match the encounter fixture.");
const areaRows = [...referencedIds].sort((a,b)=>a-b).map((id) => {
  const area = areaById.get(id);
  if (!area) throw new Error(`Missing Gen IV location-area metadata ${id}`);
  const location = area.location;
  if (!location) throw new Error(`Gen IV location area ${id} has no location.`);
  const region = regionFor(location);
  const sourceGames = games.filter((game) => source.pokemon.some((pokemon) => pokemon.records.some((row) => Number(row.location_area.url.split("/").filter(Boolean).at(-1)) === id && row.version_details.some((version) => version.version.name === game))));
  const nodeId = nodeFor(location, area.name);
  const excludedFromNormalViews = location === "sinnoh-hall-of-origin-1" || location.startsWith("unknown-all-");
  return { id, name: area.name, location, nodeId, region, sourceGames, regionByGame: Object.fromEntries(sourceGames.map((game)=>[game,region])), nodeIdByGame: Object.fromEntries(sourceGames.map((game)=>[game,nodeId])), ...(excludedFromNormalViews ? { excludedFromNormalViews: true } : {}) };
});
const byArea = new Map(areaRows.map((area)=>[area.id,area]));
const coverage = Object.fromEntries(games.map((game)=>[game,new Set()]));
const encounters = [];
for (const pokemon of source.pokemon) for (const record of pokemon.records) {
  const areaId = Number(record.location_area.url.split("/").filter(Boolean).at(-1));
  const area = byArea.get(areaId);
  if (!area) throw new Error(`No mapped Gen IV area ${areaId}`);
  for (const version of record.version_details) for (const detail of version.encounter_details) {
    const game = version.version.name;
    coverage[game].add(pokemon.id);
    const conditions = detail.condition_values.map((condition)=>condition.name).sort();
    if (pokemon.id === 491) conditions.push("event-distribution-required", "item-members-card");
    if (pokemon.id === 492) conditions.push("event-distribution-required", "item-oaks-letter");
    if (pokemon.id === 493) conditions.push("unreleased-event-item-azure-flute");
    const excludedFromNormalViews = pokemon.id === 493 || ([491,492].includes(pokemon.id) && ["diamond","pearl"].includes(game));
    encounters.push({ pokemonId:pokemon.id, game, areaId, nodeId:area.nodeId, region:area.region, method:detail.method.name, minLevel:detail.min_level, maxLevel:detail.max_level, chance:detail.chance, conditions:[...new Set(conditions)].sort(), ...(area.excludedFromNormalViews || excludedFromNormalViews ? { excludedFromNormalViews:true } : {}) });
  }
}
for (const row of areaRows) row.playableGames = games.filter((game)=>encounters.some((entry)=>entry.areaId===row.id&&entry.game===game&&!entry.excludedFromNormalViews));
encounters.sort((a,b)=>a.game.localeCompare(b.game)||a.region.localeCompare(b.region)||a.nodeId.localeCompare(b.nodeId)||a.areaId-b.areaId||a.pokemonId-b.pokemonId||a.method.localeCompare(b.method)||a.minLevel-b.minLevel||a.maxLevel-b.maxLevel||a.conditions.join(",").localeCompare(b.conditions.join(",")));
const output = {
  _schema:1,
  source:"https://pokeapi.co/api/v2/pokemon/{id}/encounters",
  sourceFixture:`${fixtureDir}/`,
  sourceGames:games,
  sourceSpecies:Array.from({length:493},(_,i)=>i+1),
  generatedAt:"2026-10-13",
  sourceNotes:[
    "Raw exact-version encounter slots and area metadata are retained in the dated PokeAPI capture fixture.",
    `Primary source review: pret/pokeplatinum ${JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "game-source-commits.json"), "utf8")).repositories.pokeplatinum.url} includes the town-map grid and encounter tables; pret/pokeheartgold ${JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "game-source-commits.json"), "utf8")).repositories.pokeheartgold.url} includes headbutt, Bug-Catching Contest, and Safari Zone encounter systems.`,
    `Sinnoh town and route anchors use ${townMapCapture.source} at pinned commit ${townMapCapture.commit} (x and z−6); orthogonal corridors connect the source-anchored towns by named route topology.`,
    "PokeAPI lists the Hall of Origin Arceus battle as a source encounter, but the Azure Flute was never distributed for Diamond, Pearl, or Platinum. Rows are retained as source data and excluded from normal gameplay views.",
    "Darkrai's Newmoon Island access required the Member Card, distributed for Platinum but never for Diamond/Pearl; Diamond/Pearl rows remain in the source dataset and are excluded from normal gameplay views. Platinum is labeled event-only.",
    "Shaymin's Flower Paradise access required Oak's Letter, distributed for Platinum but never for Diamond/Pearl; Diamond/Pearl rows remain in the source dataset and are excluded from normal gameplay views. Platinum is labeled event-only.",
    "Event access histories reviewed against Pokémon distribution records and game reference material: https://bulbapedia.bulbagarden.net/wiki/Member_Card and https://bulbapedia.bulbagarden.net/wiki/Oak%27s_Letter. Do not infer original DS distribution history from later BDSP distributions.",
    `Coverage gap: PokeAPI has no Diamond/Pearl encounter row for Giratina (#487), although the games have a Turnback Cave encounter. The pinned pret/pokediamond snapshot ${JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "game-source-commits.json"), "utf8")).repositories.pokediamond.url} stores release scripts as numeric binary NARC members without a named Turnback Cave script-to-map mapping; no level or access condition is supplemented without that primary-source link.`,
    "HGSS Safari Zone conditions are block-point thresholds, not counts of physical blocks to place. Aging can change a placed block's point contribution. Exact combinations, progress steps, and placement caps are not simulated.",
    "HGSS unknown-all-bugs, unknown-all-poliwag, and unknown-all-rattata are retained as excluded source rows: primary encounter-map review indicates these are unassigned/default tables, not playable locations or the Bug-Catching Contest.",
    "Manaphy Poké Mart source rows describe the external Pokémon Ranger egg transfer, not a wild or ordinary shop encounter.",
    "Pokéwalker routes and some postgame/transfer mechanics are outside PokeAPI's encounter endpoint. Radio conditions captured by the endpoint are preserved, but other game-specific radio details may be absent.",
    "Encounter-slot chance is not catch probability. Gift, event, roaming, and static rows do not represent wild slot chance.",
  ],
  coverage:Object.fromEntries(games.map((game)=>[game,{recordedSpecies:[...coverage[game]].sort((a,b)=>a-b),emptySpecies:Array.from({length:493},(_,i)=>i+1).filter((id)=>!coverage[game].has(id))}])),
  areas:areaRows,
  encounters,
  caveats:["An empty API encounter set means the source did not record a method for the species; it does not prove that the species is unobtainable.","Coverage is limited to PokeAPI's versioned encounter endpoint. Pokéwalker and some transfer mechanics are not represented; captured radio conditions are retained.","Safari Zone block placement, point progression, and placement caps affect HGSS availability and are not simulated."],
};
fs.mkdirSync(path.join(root,"src/data/catch-map"),{recursive:true});
writeOut(path.join(root,"src/data/catch-map/gen4.json"),JSON.stringify(output,null,2)+"\n",isDryRun());
writeOut(path.join(root,"src/data/catch-map/gen4-map-areas.json"),JSON.stringify(areaRows,null,2)+"\n",isDryRun());
writeOut(path.join(root,"src/data/catch-map/gen4-town-map.json"),JSON.stringify(townMapCapture,null,2)+"\n",isDryRun());
console.log(`Seeded ${encounters.length} exact-game Gen IV slots across ${areaRows.length} mapped areas; coverage: ${games.map((game)=>`${game} ${coverage[game].size}/493`).join(", ")}.`);
