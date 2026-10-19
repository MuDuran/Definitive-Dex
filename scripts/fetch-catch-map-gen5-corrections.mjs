import fs from "node:fs";
import path from "node:path";
import { fetchJsonCached, handleSeedResult, isDryRun, writeOut } from "./lib/cache.mjs";

const fixtureDir = path.resolve("scripts/fixtures/catch-map-gen5-2026-10-19");
const sourcePokemonId = 10016;
const pokemonUrl = `https://pokeapi.co/api/v2/pokemon/${sourcePokemonId}/encounters`;
const speciesUrl = "https://pokeapi.co/api/v2/pokemon-species/550/";
const games = ["black", "white", "black-2", "white-2"];

async function main() {
  if (!isDryRun()) fs.mkdirSync(fixtureDir, { recursive: true });
  const encounters = await fetchJsonCached(pokemonUrl, "gen5-blue-striped-b-encounters");
  const species = await fetchJsonCached(speciesUrl, "gen5-basculin-species");
  const versioned = encounters.flatMap((row) => {
    const versionDetails = row.version_details.filter((version) => games.includes(version.version.name));
    return versionDetails.length ? [{ location_area: row.location_area, version_details: versionDetails }] : [];
  });
  const areaUrls = [...new Set(versioned.map((row) => row.location_area.url))].sort();
  const areas = await Promise.all(areaUrls.map(async (url) => {
    const id = Number(url.split("/").filter(Boolean).at(-1));
    const area = await fetchJsonCached(url, `gen5-blue-striped-location-area-${id}`);
    return { id: area.id, name: area.name, url, location: area.location?.name ?? null, locationUrl: area.location?.url ?? null, region: area.location?.region?.name ?? null, regionUrl: area.location?.region?.url ?? null };
  }));
  const fixture = {
    _schema: 1,
    capturedAt: "2026-10-19",
    sourcePokemonId,
    sourcePokemonUrl: pokemonUrl,
    speciesId: species.id,
    speciesUrl,
    speciesName: species.name,
    varietyName: "basculin-blue-striped",
    varietyUrl: `https://pokeapi.co/api/v2/pokemon/${sourcePokemonId}/`,
    games,
    records: versioned,
  };
  writeOut(path.join(fixtureDir, "blue-striped-basculin-encounters.json"), JSON.stringify(fixture, null, 2) + "\n", isDryRun());
  writeOut(path.join(fixtureDir, "location-areas.json"), JSON.stringify({ _schema: 1, capturedAt: "2026-10-19", source: "https://pokeapi.co/api/v2/location-area/{id}/", areas }, null, 2) + "\n", isDryRun());
  const slots = versioned.reduce((sum, row) => sum + row.version_details.reduce((versionSum, version) => versionSum + version.encounter_details.length, 0), 0);
  console.log(`Captured ${slots} Blue-Striped Basculin slots across ${areas.length} areas.`);
}

main().catch((error) => handleSeedResult(error, isDryRun()));
