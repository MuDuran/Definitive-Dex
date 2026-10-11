import fs from "node:fs";
import path from "node:path";

const root = path.resolve("scripts/fixtures/catch-map-2026-10-10");
fs.mkdirSync(root, { recursive: true });
const cache = path.join(root, "pokemon-encounters.json");

async function getJson(url) {
  let error;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": "Primedex catch map research/1.0" } });
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return await response.json();
    } catch (caught) {
      error = caught;
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw error;
}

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

const pokemon = await pool(Array.from({ length: 151 }, (_, index) => index + 1), 8, async (id) => {
  const data = await getJson(`https://pokeapi.co/api/v2/pokemon/${id}/encounters`);
  console.log(`Fetched ${id}/151 (${data.length} location areas)`);
  return {
    id,
    url: `https://pokeapi.co/api/v2/pokemon/${id}/encounters`,
    records: data.flatMap((row) => {
      const versionDetails = row.version_details.filter((detail) => ["red", "blue", "yellow"].includes(detail.version.name));
      return versionDetails.length ? [{ location_area: row.location_area, version_details: versionDetails }] : [];
    }),
  };
});

const areaUrls = [...new Set(pokemon.flatMap(({ records }) => records.map((row) => row.location_area.url)))];
const areaData = await pool(areaUrls, 8, async (url) => getJson(url));
const areas = areaData.map((area) => ({
  id: area.id,
  name: area.name,
  url: `https://pokeapi.co/api/v2/location-area/${area.id}/`,
  location: area.location?.name ?? null,
  locationUrl: area.location?.url ?? null,
}));

fs.writeFileSync(cache, JSON.stringify({ _schema: 1, source: "https://pokeapi.co/api/v2/pokemon/{id}/encounters", fetchedAt: new Date().toISOString(), pokemon }, null, 2) + "\n");
fs.writeFileSync(path.join(root, "location-areas.json"), JSON.stringify(areas, null, 2) + "\n");
console.log(`Saved all species; ${areaUrls.length} exact-game location areas.`);
