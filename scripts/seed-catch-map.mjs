import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDryRun, writeOut } from "./lib/cache.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtureDir = path.join(root, "scripts/fixtures/catch-map-2026-10-10");
const source = JSON.parse(fs.readFileSync(path.join(fixtureDir, "pokemon-encounters.json"), "utf8"));
const areaMetadata = JSON.parse(fs.readFileSync(path.join(fixtureDir, "location-areas.json"), "utf8"));
const games = ["red", "blue", "yellow"];

// Every retained PokeAPI area id is deliberately assigned to a Kanto map
// location. This table keeps split routes, buildings, and dungeon floors
// explicit even when several share one point on the regional schematic.
const AREA_NODE = {
  281:"cerulean-city",285:"pallet-town",314:"route-24",282:"vermilion-city",296:"route-2",315:"route-25",321:"viridian-forest",276:"route-12",295:"route-1",297:"route-3",299:"route-5",300:"route-6",301:"route-7",302:"route-8",305:"route-11",306:"route-13",307:"route-14",308:"route-15",312:"route-21",298:"route-4",303:"route-9",304:"route-10",309:"route-16",311:"route-18",313:"route-22",341:"pokemon-mansion",342:"pokemon-mansion",343:"pokemon-mansion",310:"route-17",344:"pokemon-mansion",329:"route-23",323:"cerulean-cave",325:"cerulean-cave",330:"power-plant",290:"mt-moon",324:"cerulean-cave",345:"safari-zone",346:"safari-zone",347:"safari-zone",348:"safari-zone",1302:"underground-path",1300:"celadon-city",326:"mt-moon",327:"mt-moon",258:"seafoam-islands",259:"seafoam-islands",260:"seafoam-islands",261:"seafoam-islands",262:"seafoam-islands",293:"rock-tunnel",328:"rock-tunnel",331:"victory-road",332:"victory-road",333:"victory-road",317:"digletts-cave",277:"route-19",278:"route-20",279:"cinnabar-island",280:"viridian-city",283:"celadon-city",284:"fuchsia-city",349:"vermilion-city",833:"cinnabar-island",336:"pokemon-tower",337:"pokemon-tower",338:"pokemon-tower",339:"pokemon-tower",340:"pokemon-tower",762:"saffron-city",320:"route-2",761:"route-4",832:"route-3",764:"saffron-city",763:"celadon-city"
};

function valueId(url) {
  const id = Number(url.match(/location-area\/(\d+)/)?.[1]);
  if (!Number.isInteger(id)) throw new Error(`Unexpected location area URL: ${url}`);
  return id;
}

if (source.pokemon.length !== 151 || new Set(source.pokemon.map((row) => row.id)).size !== 151) {
  throw new Error("Expected exactly one source record for each Kanto species (1–151).");
}
const areasById = new Map(areaMetadata.map((area) => [area.id, area]));
const retainedAreaIds = new Set(source.pokemon.flatMap((pokemon) => pokemon.records.map((row) => valueId(row.location_area.url))));
for (const id of retainedAreaIds) {
  const area = areasById.get(id);
  if (!area) throw new Error(`Missing location-area metadata for ${id}.`);
  if (!Object.hasOwn(AREA_NODE, id)) throw new Error(`Location area ${id} (${area.name}) has no curated Kanto map assignment.`);
}
for (const id of Object.keys(AREA_NODE).map(Number)) {
  if (!retainedAreaIds.has(id)) throw new Error(`Curated map assignment ${id} has no retained source area.`);
}

const areaRows = [...retainedAreaIds].sort((a, b) => a - b).map((id) => {
  const area = areasById.get(id);
  return { id, name: area.name, location: area.location, nodeId: AREA_NODE[id] };
});
const areaById = new Map(areaRows.map((area) => [area.id, area]));
const encounters = [];
const coveredSpecies = Object.fromEntries(games.map((game) => [game, new Set()]));
for (const pokemon of source.pokemon) {
  for (const row of pokemon.records) {
    const areaId = valueId(row.location_area.url);
    const area = areaById.get(areaId);
    if (!area) throw new Error(`Unmapped encounter area ${areaId}.`);
    for (const version of row.version_details) {
      if (!games.includes(version.version.name)) throw new Error(`Unexpected source version ${version.version.name}.`);
      coveredSpecies[version.version.name].add(pokemon.id);
      for (const detail of version.encounter_details) {
        const conditions = detail.condition_values.map((condition) => condition.name).sort();
        encounters.push({
          pokemonId: pokemon.id,
          game: version.version.name,
          areaId,
          nodeId: area.nodeId,
          method: detail.method.name,
          minLevel: detail.min_level,
          maxLevel: detail.max_level,
          chance: detail.chance,
          conditions,
        });
      }
    }
  }
}
encounters.sort((a, b) => a.game.localeCompare(b.game) || a.nodeId.localeCompare(b.nodeId) || a.areaId - b.areaId || a.pokemonId - b.pokemonId || a.method.localeCompare(b.method) || a.minLevel - b.minLevel || a.maxLevel - b.maxLevel || a.conditions.join(",").localeCompare(b.conditions.join(",")));

const output = {
  _schema: 1,
  source: "https://pokeapi.co/api/v2/pokemon/{id}/encounters",
  sourceFixture: "scripts/fixtures/catch-map-2026-10-10/",
  generatedAt: "2026-10-10",
  sourceSpecies: Array.from({ length: 151 }, (_, index) => index + 1),
  sourceGames: games,
  coverage: Object.fromEntries(games.map((game) => [game, {
    recordedSpecies: [...coveredSpecies[game]].sort((a, b) => a - b),
    emptySpecies: Array.from({ length: 151 }, (_, index) => index + 1).filter((id) => !coveredSpecies[game].has(id)),
  }])),
  areas: areaRows,
  encounters,
  caveats: [
    "PokeAPI encounter chances are source encounter-slot weights scoped to an area, method, and condition; they are not catch probabilities.",
    "An empty source array means no encounter record was returned for that species/game, not proof that the species cannot be obtained.",
    "Only exact red, blue, and yellow version records are included; Japanese variants and later remakes are excluded.",
    "Non-wild source methods such as gifts, static encounters, NPC trades, and Poké Flute are retained and labeled separately.",
  ],
};
const destination = path.join(root, "src/data/catch-map/kanto.json");
fs.mkdirSync(path.dirname(destination), { recursive: true });
writeOut(destination, JSON.stringify(output, null, 2) + "\n", isDryRun());
console.log(`Seeded ${output.encounters.length} raw encounter slots across ${output.areas.length} mapped areas; coverage: ${games.map((game) => `${game} ${coveredSpecies[game].size}/151`).join(", ")}.`);
