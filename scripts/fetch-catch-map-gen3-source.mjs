import fs from "node:fs";
import path from "node:path";

const root = path.resolve("scripts/fixtures/catch-map-gen3-2026-10-11");
fs.mkdirSync(root, { recursive: true });
async function getJson(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": "Primedex catch map research/1.0" } });
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return await response.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
}
async function pool(items, count, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: count }, async () => {
    while (next < items.length) { const index = next++; results[index] = await worker(items[index]); }
  }));
  return results;
}

const games = ["ruby", "sapphire", "emerald", "firered", "leafgreen"];
const pokemon = await pool(Array.from({ length: 386 }, (_, index) => index + 1), 10, async (id) => {
  const data = await getJson(`https://pokeapi.co/api/v2/pokemon/${id}/encounters`);
  console.log(`Fetched ${id}/386`);
  return { id, url: `https://pokeapi.co/api/v2/pokemon/${id}/encounters`, records: data.flatMap((row) => {
    const versionDetails = row.version_details.filter((detail) => games.includes(detail.version.name));
    return versionDetails.length ? [{ location_area: row.location_area, version_details: versionDetails }] : [];
  }) };
});
const areaUrls = [...new Set(pokemon.flatMap(({ records }) => records.map((record) => record.location_area.url)))];
const areas = await pool(areaUrls, 10, async (url) => {
  const area = await getJson(url);
  return { id: area.id, name: area.name, url: `https://pokeapi.co/api/v2/location-area/${area.id}/`, location: area.location?.name ?? null, locationUrl: area.location?.url ?? null };
});
fs.writeFileSync(path.join(root, "pokemon-encounters.json"), JSON.stringify({ _schema: 1, source: "https://pokeapi.co/api/v2/pokemon/{id}/encounters", fetchedAt: new Date().toISOString(), pokemon }, null, 2) + "\n");
fs.writeFileSync(path.join(root, "location-areas.json"), JSON.stringify(areas, null, 2) + "\n");
const geometry = {};
for (const [game, repo] of [["emerald", "pokeemerald"], ["firered", "pokefirered"]]) {
  const url = `https://raw.githubusercontent.com/pret/${repo}/master/src/data/region_map/region_map_sections.json`;
  geometry[game] = { url, data: await getJson(url) };
}
fs.writeFileSync(path.join(root, "region-map-geometry.json"), JSON.stringify({ _schema: 1, capturedAt: new Date().toISOString(), repositories: geometry }, null, 2) + "\n");
console.log(`Saved exact-game data for 386 species, ${areaUrls.length} areas, and Ruby-family/FRLG geometry.`);
