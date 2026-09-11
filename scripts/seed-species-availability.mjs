// Seed Sword/Shield's post-Crown-Tundra species availability set. The
// regional dexes cover the in-game lists; this adjudicator adds compatible
// HOME-transfer species and removes the explicitly unavailable national
// species.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, handleSeedResult, writeOut } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_FILE = join(__dirname, "..", "src", "data", "species", "sword-shield-availability.json");
const SOURCE_URL = "https://pokemondb.net/sword-shield/unobtainable";
const NATIONAL_MAX = 905;
const PLA_ONLY_IDS = [899, 900, 901, 902, 903, 904, 905];

async function fetchText() {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, "pokemondb-sword-shield-unobtainable.html");
  if (existsSync(cachePath)) return readFileSync(cachePath, "utf8");
  if (DRY_RUN) throw new DryRunNetworkNeeded(SOURCE_URL);
  const response = await fetch(SOURCE_URL);
  if (!response.ok) throw new Error(`fetch ${SOURCE_URL} -> HTTP ${response.status}`);
  const text = await response.text();
  writeFileSync(cachePath, text);
  return text;
}

async function main() {
  const html = await fetchText();
  const unavailable = [...html.matchAll(/<small[^>]*>#(\d+)/g)].map((m) => Number(m[1]));
  if (unavailable.length !== 241) {
    throw new Error(`PokémonDB unavailable list changed: expected 241 rows, found ${unavailable.length}`);
  }
  const unavailableSet = new Set(unavailable);
  const availableSpeciesIds = [];
  for (let id = 1; id <= NATIONAL_MAX; id++) {
    if (PLA_ONLY_IDS.includes(id)) continue;
    if (id > 898) continue;
    if (unavailableSet.has(id)) continue;
    availableSpeciesIds.push(id);
  }
  if (availableSpeciesIds.length !== 664) {
    throw new Error(`expected 664 available #1-898 species, found ${availableSpeciesIds.length}`);
  }
  writeOut(
    OUT_FILE,
    JSON.stringify({
      source: SOURCE_URL,
      sourceUnavailableIds: unavailable.sort((a, b) => a - b),
      plaOnlyIds: PLA_ONLY_IDS,
      availableSpeciesIds
    }),
    DRY_RUN
  );
  console.log(`sword-shield-availability.json: ${availableSpeciesIds.length} available, ${unavailable.length} source-unavailable rows`);
}

main().catch((error) => handleSeedResult(error, DRY_RUN));
