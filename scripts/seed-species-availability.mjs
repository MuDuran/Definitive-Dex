// Seed per-game "curated" species availability sets (src/lib/availability.ts's
// `{ kind: "curated", dataset: ... }` rule). The regional dexes cover the
// in-game lists; each dataset here adds compatible HOME-transfer species and
// removes the explicitly unavailable national species, per an independent
// pokemondb.net "unobtainable" page for that game.
//
// M15-A1: generalized from a single Sword/Shield-only script into a
// per-dataset table so a second curated dataset (Scarlet/Violet) can be
// added without duplicating the fetch/parse/complement logic. The
// Sword/Shield dataset's OWN config/output is byte-identical to the
// pre-generalization script (same URL, same 905/898 bounds, same
// PLA_ONLY_IDS field, same 241/664 expected counts) -- confirmed via
// `git diff` producing an empty diff on src/data/species/
// sword-shield-availability.json after this refactor.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, handleSeedResult, writeOut } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "src", "data", "species");

// Each dataset entry:
//   key                 -- id used only for logging.
//   outFile             -- src/data/species/<outFile>
//   sourceUrl           -- independent pokemondb.net "unobtainable" page.
//   cacheFile           -- on-disk HTML cache filename (CACHE_DIR-relative).
//   expectedUnavailable -- exact row count the source page must report
//                          (a live "did the page change shape" guard, same
//                          pattern as seed-dex.mjs's expectedCount asserts).
//   nationalMax         -- the highest national id this dataset's
//                          complement is computed over (1..nationalMax).
//   highestSeededId     -- ids above this are excluded from the complement
//                          even if not on the unavailable page (Sword/
//                          Shield: PLA-exclusive #899-905 aren't its own
//                          dataset's concern -- see plaOnlyIds below).
//                          Scarlet/Violet has no such carve-out: its
//                          complement is computed over the full 1..1025
//                          range, so highestSeededId == nationalMax.
//   plaOnlyIds          -- Sword/Shield-only field, kept for that dataset's
//                          schema; set to `null` here for every other
//                          dataset, which the seeding code below reads as
//                          "omit this field from the output artifact
//                          entirely" (not just an empty array) -- see the
//                          M15-A1 note below on why this isn't generalized
//                          into a generic "excludedIds" field.
//   expectedAvailable   -- exact expected size of the resulting available
//                          set (a live "did the source page change" guard).
const DATASETS = {
  "sword-shield-post-crown-tundra": {
    outFile: "sword-shield-availability.json",
    sourceUrl: "https://pokemondb.net/sword-shield/unobtainable",
    cacheFile: "pokemondb-sword-shield-unobtainable.html",
    expectedUnavailable: 241,
    nationalMax: 905,
    highestSeededId: 898,
    plaOnlyIds: [899, 900, 901, 902, 903, 904, 905],
    expectedAvailable: 664
  },
  // Scarlet/Violet, post-Indigo-Disk (M15-A1). Confirmed live 2026-09-12:
  // https://pokemondb.net/scarlet-violet/unobtainable renders one section
  // (single <h1>, same infocard-list-pkmn-md markup as the Sword/Shield
  // page, so the exact same `<small>#(\d+)` parse applies unchanged), and
  // states "Total unobtainable Pokémon: 292" in its own intro text --
  // matching the 292 rows this parse extracts. Unlike Sword/Shield, there
  // is no PLA-only-style carve-out: the roster is the plain complement of
  // the unavailable set over the FULL 1..1025 national range (no species
  // above 898 to exclude -- Gen IX's own species, #906-1025, sit inside
  // this same page's coverage and are correctly NOT listed as
  // unavailable, e.g. Sprigatito #906 and Pecharunt #1025 both confirmed
  // absent from the 292 rows). So `highestSeededId` here equals
  // `nationalMax` and `plaOnlyIds` is omitted from this dataset's schema
  // entirely (see the seeding code below) rather than generalized into a
  // shared "excludedIds" concept Sword/Shield's own field would have to
  // be renamed for -- SS keeps its literal historical field name/shape,
  // confirmed byte-identical.
  "scarlet-violet-post-indigo-disk": {
    outFile: "scarlet-violet-availability.json",
    sourceUrl: "https://pokemondb.net/scarlet-violet/unobtainable",
    cacheFile: "pokemondb-scarlet-violet-unobtainable.html",
    expectedUnavailable: 292,
    nationalMax: 1025,
    highestSeededId: 1025,
    plaOnlyIds: null,
    expectedAvailable: 733
  }
};

async function fetchText(sourceUrl, cacheFile) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, cacheFile);
  if (existsSync(cachePath)) return readFileSync(cachePath, "utf8");
  if (DRY_RUN) throw new DryRunNetworkNeeded(sourceUrl);
  const response = await fetch(sourceUrl);
  if (!response.ok) throw new Error(`fetch ${sourceUrl} -> HTTP ${response.status}`);
  const text = await response.text();
  writeFileSync(cachePath, text);
  return text;
}

async function seedDataset(key, config) {
  const { outFile, sourceUrl, cacheFile, expectedUnavailable, nationalMax, highestSeededId, plaOnlyIds, expectedAvailable } = config;
  const html = await fetchText(sourceUrl, cacheFile);
  const unavailable = [...html.matchAll(/<small[^>]*>#(\d+)/g)].map((m) => Number(m[1]));
  if (unavailable.length !== expectedUnavailable) {
    throw new Error(`${key}: PokémonDB unavailable list changed: expected ${expectedUnavailable} rows, found ${unavailable.length}`);
  }
  const unavailableSet = new Set(unavailable);
  const availableSpeciesIds = [];
  for (let id = 1; id <= nationalMax; id++) {
    if (plaOnlyIds && plaOnlyIds.includes(id)) continue;
    if (id > highestSeededId) continue;
    if (unavailableSet.has(id)) continue;
    availableSpeciesIds.push(id);
  }
  if (availableSpeciesIds.length !== expectedAvailable) {
    throw new Error(`${key}: expected ${expectedAvailable} available #1-${highestSeededId} species, found ${availableSpeciesIds.length}`);
  }

  const artifact = {
    source: sourceUrl,
    sourceUnavailableIds: unavailable.sort((a, b) => a - b),
    ...(plaOnlyIds ? { plaOnlyIds } : {}),
    availableSpeciesIds
  };

  writeOut(join(OUT_DIR, outFile), JSON.stringify(artifact), DRY_RUN);
  console.log(`${outFile}: ${availableSpeciesIds.length} available, ${unavailable.length} source-unavailable rows`);
}

async function main() {
  for (const [key, config] of Object.entries(DATASETS)) {
    await seedDataset(key, config);
  }
}

main().catch((error) => handleSeedResult(error, DRY_RUN));
