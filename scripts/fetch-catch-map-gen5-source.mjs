import fs from "node:fs";
import path from "node:path";
import { fetchJsonCached, isDryRun, writeOut } from "./lib/cache.mjs";

const fixtureDir = path.resolve("scripts/fixtures/catch-map-gen5-2026-10-18");
if (!isDryRun()) fs.mkdirSync(fixtureDir, { recursive: true });
const games = ["black", "white", "black-2", "white-2"];
const pokemonCount = 649;
const repositories = [
  { name: "pokeblack", repository: "https://github.com/pokemodding/pokeblack", commit: "67d91a78b16caccbd4fbecdddf8a74c823d208a6" },
  { name: "pokebw2", repository: "https://github.com/fuddlesworth/pokebw2", commit: "533df99a533938ca0690321abf4e28bd32e6b972" },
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
  const data = await fetchJsonCached(url, `gen5-pokemon-${id}-encounters`);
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
  const area = await fetchJsonCached(url, `gen5-location-area-${id}`);
  return { id: area.id, name: area.name, url, location: area.location?.name ?? null, locationUrl: area.location?.url ?? null, region: area.location?.region?.name ?? null, regionUrl: area.location?.region?.url ?? null };
});
const locationUrls = [...new Set(areas.map((area) => area.locationUrl).filter(Boolean))];
const locationRegions = new Map(await pool(locationUrls, 8, async (url) => {
  const id = Number(url.split("/").filter(Boolean).at(-1));
  const location = await fetchJsonCached(url, `gen5-location-${id}`);
  return [location.name, location.region?.name ?? null];
}));
for (const area of areas) area.region = locationRegions.get(area.location) ?? area.region;

const capturedAt = "2026-10-18";
const fixture = {
  _schema: 1,
  source: "https://pokeapi.co/api/v2/pokemon/{id}/encounters",
  sourceDocs: "https://pokeapi.co/docs/v2#pokemon-section",
  capturedAt,
  games,
  species: pokemonCount,
  pokemon,
};
writeOut(path.join(fixtureDir, "pokemon-encounters.json"), JSON.stringify(fixture, null, 2) + "\n", isDryRun());
writeOut(path.join(fixtureDir, "location-areas.json"), JSON.stringify({ _schema: 1, source: "https://pokeapi.co/api/v2/location-area/{id}/", capturedAt, areas }, null, 2) + "\n", isDryRun());

const sourceRepositories = Object.fromEntries(repositories.map(({ name, repository, commit }) => [name, { repository, ref: commit, commit, url: `${repository}/tree/${commit}` }]));
writeOut(path.join(fixtureDir, "game-source-commits.json"), JSON.stringify({ _schema: 1, capturedAt, repositories: sourceRepositories }, null, 2) + "\n", isDryRun());

const bw2 = sourceRepositories.pokebw2;
const rootTree = await fetchJsonCached(`https://api.github.com/repos/fuddlesworth/pokebw2/git/trees/${bw2.commit}`, `gen5-pokebw2-root-tree-${bw2.commit.slice(0, 8)}`);
const resTreeEntry = rootTree.tree.find((entry) => entry.path === "res");
if (!resTreeEntry) throw new Error("Pinned BW2 source tree does not contain res/");
const resTree = await fetchJsonCached(resTreeEntry.url, `gen5-pokebw2-res-tree-${bw2.commit.slice(0, 8)}`);
const townMapEntry = resTree.tree.find((entry) => entry.path === "town_map");
if (!townMapEntry) throw new Error("Pinned BW2 source tree does not contain res/town_map/");
const townMapTree = await fetchJsonCached(townMapEntry.url, `gen5-pokebw2-town-map-tree-${bw2.commit.slice(0, 8)}`);
const townMapFiles = townMapTree.tree.filter((entry) => entry.path.endsWith(".json")).map((entry) => `res/town_map/${entry.path}`).sort();
if (!townMapFiles.includes("res/town_map/order.json")) throw new Error("Pinned BW2 source tree does not contain res/town_map/order.json");
const townMap = await pool(townMapFiles, 6, async (file) => {
  const url = `https://raw.githubusercontent.com/fuddlesworth/pokebw2/${bw2.commit}/${file}`;
  return { path: file, source: url, data: await fetchJsonCached(url, `gen5-pokebw2-${bw2.commit.slice(0, 8)}-${file.replaceAll("/", "-")}`) };
});
writeOut(path.join(fixtureDir, "bw2-town-map.json"), JSON.stringify({ source: bw2.url, commit: bw2.commit, files: townMap }, null, 2) + "\n", isDryRun());

const perGame = Object.fromEntries(games.map((game) => [game, { species: new Set(), areas: new Set(), methods: new Map() }]));
let slots = 0;
for (const entry of pokemon) for (const row of entry.records) for (const version of row.version_details) {
  const summary = perGame[version.version.name];
  summary.species.add(entry.id);
  summary.areas.add(Number(row.location_area.url.split("/").filter(Boolean).at(-1)));
  for (const detail of version.encounter_details) { slots++; summary.methods.set(detail.method.name, (summary.methods.get(detail.method.name) ?? 0) + 1); }
}
console.log(`Saved ${pokemonCount} species, ${areas.length} encounter areas, and ${slots} versioned source slots.`);
for (const game of games) { const summary = perGame[game]; console.log(`${game}: ${summary.species.size} species, ${summary.areas.size} areas, methods ${[...summary.methods].map(([method, count]) => `${method}=${count}`).join(", ")}`); }
