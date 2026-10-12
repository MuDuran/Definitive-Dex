import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDryRun, writeOut } from "./lib/cache.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtureDir = path.join(root, "scripts/fixtures/catch-map-gen2-2026-10-11");
const source = JSON.parse(fs.readFileSync(path.join(fixtureDir, "pokemon-encounters.json"), "utf8"));
const areaMetadata = JSON.parse(fs.readFileSync(path.join(fixtureDir, "location-areas.json"), "utf8"));
const games = ["gold", "silver", "crystal"];

// Every retained exact-game PokeAPI area has a deliberate schematic anchor.
// Kanto area 330 is the restored Power Plant's exterior/facility location;
// the actual closed Power Plant dungeon does not have a separate GSC area.
const AREA_NODE = {
  184:"new-bark-town",185:"route-29",186:"cherrygrove-city",187:"route-30",188:"route-31",189:"violet-city",
  190:"sprout-tower",191:"sprout-tower",192:"route-32",193:"ruins-of-alph",194:"ruins-of-alph",195:"ruins-of-alph",196:"ruins-of-alph",197:"ruins-of-alph",
  198:"union-cave",199:"union-cave",200:"union-cave",201:"route-33",202:"slowpoke-well",203:"slowpoke-well",204:"ilex-forest",205:"route-34",206:"route-35",207:"national-park",
  209:"route-36",210:"route-37",211:"ecruteak-city",212:"burned-tower",213:"burned-tower",214:"tin-tower",215:"tin-tower",216:"tin-tower",217:"tin-tower",218:"tin-tower",219:"tin-tower",220:"tin-tower",221:"tin-tower",
  222:"route-38",223:"route-39",224:"olivine-city",225:"route-40",226:"route-41",227:"whirl-islands",228:"whirl-islands",230:"whirl-islands",232:"whirl-islands",235:"cianwood-city",236:"route-42",237:"mt-mortar",238:"mt-mortar",239:"mt-mortar",240:"mt-mortar",
  241:"route-43",242:"lake-of-rage",243:"route-44",244:"ice-path",245:"ice-path",246:"ice-path",247:"ice-path",249:"blackthorn-city",250:"dragons-den",251:"route-45",252:"route-46",253:"dark-cave",254:"dark-cave",263:"mt-silver",269:"mt-silver",270:"mt-silver",273:"mt-silver",316:"tohjo-falls",795:"roaming-johto-area",805:"tin-tower",793:"tin-tower",
  276:"route-12",277:"route-19",278:"route-20",279:"cinnabar-island",280:"viridian-city",281:"cerulean-city",282:"vermilion-city",283:"celadon-city",284:"fuchsia-city",285:"pallet-town",287:"route-26",288:"route-27",289:"route-28",290:"mt-moon",292:"rock-tunnel",293:"rock-tunnel",294:"victory-road",295:"route-1",296:"route-2",297:"route-3",298:"route-4",299:"route-5",300:"route-6",301:"route-7",302:"route-8",303:"route-9",304:"route-10",305:"route-11",306:"route-13",307:"route-14",308:"route-15",309:"route-16",310:"route-17",311:"route-18",312:"route-21",313:"route-22",314:"route-24",315:"route-25",317:"digletts-cave",318:"victory-road",319:"victory-road",330:"power-plant",349:"vermilion-city",765:"goldenrod-city",766:"goldenrod-city",767:"cianwood-city",798:"azalea-town",841:"goldenrod-city",1200:"pewter-city",1300:"celadon-city",1301:"goldenrod-city",1303:"violet-city",1304:"goldenrod-city",
};
const AREA_REGION = Object.fromEntries(Object.entries(AREA_NODE).map(([id,node]) => [id, node.startsWith("route-") && Number(node.slice(6)) >= 1 && Number(node.slice(6)) <= 28 || ["cinnabar-island","viridian-city","cerulean-city","vermilion-city","celadon-city","fuchsia-city","pallet-town","mt-moon","rock-tunnel","victory-road","digletts-cave","power-plant","mt-silver","pewter-city"].includes(node) ? "kanto" : "johto"]));
const OMIT_AREA = {};
const areaById = new Map(areaMetadata.map((area) => [area.id, area]));
const retainedAreaIds = new Set(source.pokemon.flatMap((pokemon) => pokemon.records.map((row) => Number(row.location_area.url.split("/").filter(Boolean).at(-1)))));
for (const id of retainedAreaIds) {
  if (!areaById.has(id)) throw new Error(`Missing location-area metadata for ${id}.`);
  if (!Object.hasOwn(AREA_NODE, id) && !Object.hasOwn(OMIT_AREA, id)) throw new Error(`Location area ${id} (${areaById.get(id).name}) has no curated map assignment.`);
}
for (const id of Object.keys(AREA_NODE).map(Number)) if (!retainedAreaIds.has(id)) throw new Error(`Curated map assignment ${id} has no retained source area.`);

const areaRows = [...retainedAreaIds].filter((id) => Object.hasOwn(AREA_NODE, id)).sort((a,b)=>a-b).map((id) => {
  const area = areaById.get(id);
  return { id, name: area.name, location: area.location, nodeId: AREA_NODE[id], region: AREA_REGION[id] };
});
const areaByIdRetained = new Map(areaRows.map((area) => [area.id, area]));
const coverage = Object.fromEntries(games.map((game) => [game, new Set()]));
const encounters = [];
for (const pokemon of source.pokemon) for (const row of pokemon.records) {
  const areaId = Number(row.location_area.url.split("/").filter(Boolean).at(-1));
  const area = areaByIdRetained.get(areaId);
  if (!area) continue;
  for (const version of row.version_details) {
    if (!games.includes(version.version.name)) throw new Error(`Unexpected source version ${version.version.name}.`);
    for (const detail of version.encounter_details) {
      coverage[version.version.name].add(pokemon.id);
      const conditions = detail.condition_values.map((condition) => condition.name).sort();
      if (pokemon.id === 130 && areaId === 242 && detail.method.name === "static") conditions.push("always-shiny");
      encounters.push({ pokemonId:pokemon.id,game:version.version.name,areaId,nodeId:area.nodeId,region:area.region,method:detail.method.name,minLevel:detail.min_level,maxLevel:detail.max_level,chance:detail.chance,conditions:conditions.sort() });
    }
  }
}

// The API omits the in-game Bug-Catching Contest slots for all three GSC
// versions. This table is transcribed from pokecrystal's
// data/wild/bug_contest_mons.asm, whose ten live entries match Bulbapedia's
// Generation II table. Venomoth's 11th source entry is explicitly unused.
const contest = [
  [10,20,7,18],[13,20,7,18],[11,10,9,18],[14,10,9,18],[12,5,12,15],
  [15,5,12,15],[48,10,10,16],[46,10,10,17],[123,5,13,14],[127,5,13,14],
];
for (const game of games) for (const [pokemonId,chance,minLevel,maxLevel] of contest) {
  coverage[game].add(pokemonId);
  encounters.push({ pokemonId,game,areaId:207,nodeId:"national-park",region:"johto",method:"bug-contest",minLevel,maxLevel,chance,conditions:["weekday-tuesday-thursday-saturday"] });
}
encounters.sort((a,b)=>a.game.localeCompare(b.game)||a.region.localeCompare(b.region)||a.nodeId.localeCompare(b.nodeId)||a.areaId-b.areaId||a.pokemonId-b.pokemonId||a.method.localeCompare(b.method)||a.minLevel-b.minLevel||a.maxLevel-b.maxLevel||a.conditions.join(",").localeCompare(b.conditions.join(",")));

const output = {
  _schema: 2,
  source: "https://pokeapi.co/api/v2/pokemon/{id}/encounters",
  sourceFixture: "scripts/fixtures/catch-map-gen2-2026-10-11/",
  generatedAt: "2026-10-11",
  sourceSpecies: Array.from({length:251},(_,i)=>i+1),
  sourceGames: games,
  sourceNotes: [
    "Raw source slots are retained for exact gold, silver, and crystal version details; HGSS records are excluded.",
    "Bug-Catching Contest species and slot weights are transcribed from pret/pokecrystal data/wild/bug_contest_mons.asm; PokeAPI omits those contest slots. The unused Venomoth entry is excluded.",
    "Kanto Power Plant area 330 is retained as a valid restored-facility NPC trade location in Generation II; no closed Power Plant dungeon area is included.",
    "PokeAPI's Lake of Rage static Gyarados detail is normalized with the always-shiny condition; the API source slot itself is preserved in the dated fixture.",
  ],
  coverage: Object.fromEntries(games.map((game)=>[game,{recordedSpecies:[...coverage[game]].sort((a,b)=>a-b),emptySpecies:Array.from({length:251},(_,i)=>i+1).filter((id)=>!coverage[game].has(id))}])),
  areas: areaRows,
  encounters,
  caveats: ["Source encounter chances are slot weights, not catch probabilities.","An empty source row set means no matching encounter was recorded in this source capture, not proof that a species is unobtainable.","The Crystal Ilex Forest Celebi event is labeled as a Virtual Console-only condition; it is not available in the original cartridge release."],
};
const destination = path.join(root,"src/data/catch-map/johto.json");
fs.mkdirSync(path.dirname(destination),{recursive:true});
writeOut(destination,JSON.stringify(output,null,2)+"\n",isDryRun());
console.log(`Seeded ${encounters.length} raw encounter slots across ${areaRows.length} mapped areas; coverage: ${games.map((game)=>`${game} ${coverage[game].size}/251`).join(", ")}.`);
