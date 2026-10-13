import fs from "node:fs";
import path from "node:path";
import { fetchJsonCached, isDryRun, writeOut } from "./lib/cache.mjs";

const fixtureDir = path.resolve("scripts/fixtures/catch-map-gen4-2026-10-13");
if (!isDryRun()) fs.mkdirSync(fixtureDir, { recursive: true });
const games = ["diamond", "pearl", "platinum", "heartgold", "soulsilver"];
const pokemonCount = 493;
// These are the audited snapshots used by the map, mechanics notes, and
// provenance. Keep fetch metadata tied to the same immutable revisions.
const repositories = [
  { name:"pokediamond", commit:"b623abef1b4dfe204ca50aab42447ac00c134290" },
  { name:"pokeplatinum", commit:"fe1ea418a7364c93daf0d07ae55e195452d8803c" },
  { name:"pokeheartgold", commit:"53dded53802b237d39fabfd8ee396fe9cdc8aa3e" },
];

async function pool(items, count, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: count }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]);
    }
  }));
  return results;
}

const pokemon = await pool(Array.from({ length: pokemonCount }, (_, index) => index + 1), 8, async (id) => {
  const url = `https://pokeapi.co/api/v2/pokemon/${id}/encounters`;
  const data = await fetchJsonCached(url, `gen4-pokemon-${id}-encounters`);
  const records = data.flatMap((row) => {
    const versionDetails = row.version_details.filter((detail) => games.includes(detail.version.name));
    return versionDetails.length ? [{ location_area: row.location_area, version_details: versionDetails }] : [];
  });
  if (id % 25 === 0 || id === pokemonCount) console.log(`Captured ${id}/${pokemonCount}`);
  return { id, url, records };
});

const areaUrls = [...new Set(pokemon.flatMap(({ records }) => records.map((record) => record.location_area.url)))].sort();
const areas = await pool(areaUrls, 8, async (url) => {
  const id = Number(url.split("/").filter(Boolean).at(-1));
  const area = await fetchJsonCached(url, `gen4-location-area-${id}`);
  return {
    id: area.id,
    name: area.name,
    url,
    location: area.location?.name ?? null,
    locationUrl: area.location?.url ?? null,
  };
});

const fixture = {
  _schema: 1,
  source: "https://pokeapi.co/api/v2/pokemon/{id}/encounters",
  sourceDocs: "https://pokeapi.co/docs/v2#pokemon-section",
  capturedAt: new Date().toISOString(),
  games,
  species: pokemonCount,
  pokemon,
};
writeOut(path.join(fixtureDir, "pokemon-encounters.json"), JSON.stringify(fixture, null, 2) + "\n", isDryRun());
writeOut(path.join(fixtureDir, "location-areas.json"), JSON.stringify({
  _schema: 1,
  source: "https://pokeapi.co/api/v2/location-area/{id}/",
  capturedAt: fixture.capturedAt,
  areas,
}, null, 2) + "\n", isDryRun());
const sourceCommits = Object.fromEntries(repositories.map(({name,commit})=>[name,{repository:`https://github.com/pret/${name}`,ref:commit,commit,url:`https://github.com/pret/${name}/tree/${commit}`} ]));
writeOut(path.join(fixtureDir, "game-source-commits.json"), JSON.stringify({ _schema:1, capturedAt:fixture.capturedAt, repositories:sourceCommits }, null, 2) + "\n", isDryRun());
const platinumCommit = sourceCommits.pokeplatinum.commit;
const townMapUrl = `https://raw.githubusercontent.com/pret/pokeplatinum/${platinumCommit}/res/town_map/town_map_data.json`;
const townMap = await fetchJsonCached(townMapUrl, `gen4-platinum-town-map-data-${platinumCommit.slice(0,8)}`);
writeOut(path.join(fixtureDir, "platinum-town-map-data.json"), JSON.stringify({ source:townMapUrl, commit:sourceCommits.pokeplatinum.commit, data:townMap }, null, 2) + "\n", isDryRun());

const perGame = Object.fromEntries(games.map((game) => [game, { species: new Set(), areas: new Set(), methods: new Map() }]));
let slots = 0;
for (const entry of pokemon) for (const row of entry.records) for (const version of row.version_details) {
  const summary = perGame[version.version.name];
  summary.species.add(entry.id);
  summary.areas.add(Number(row.location_area.url.split("/").filter(Boolean).at(-1)));
  for (const detail of version.encounter_details) {
    slots++;
    summary.methods.set(detail.method.name, (summary.methods.get(detail.method.name) ?? 0) + 1);
  }
}
console.log(`Saved ${pokemonCount} species, ${areas.length} encounter areas, and ${slots} versioned source slots.`);
for (const game of games) {
  const summary = perGame[game];
  console.log(`${game}: ${summary.species.size} species, ${summary.areas.size} areas, methods ${[...summary.methods].map(([method, count]) => `${method}=${count}`).join(", ")}`);
}
