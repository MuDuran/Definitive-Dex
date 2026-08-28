// Seeds src/data/tms/<version-group>.json with the TM/HM roster (machine
// number, kind, and taught move) for each of the 7 Generation I-III
// version groups this project supports.
//
// PokeAPI's /machine/{id} endpoint is the source of truth: each machine
// record ties one {item, move, version_group} triple together, where
// item.name is "tm01".."tm50"/"hm01".."hm08" and version_group.name is
// the game grouping (e.g. "red-blue", "gold-silver"). There is no bulk
// "machines for version group X" endpoint, so this script paginates
// /machine?limit=2000 to enumerate every machine id that exists, then
// fetches each /machine/{id} individually (cached under CACHE_DIR,
// CONCURRENCY-way parallel, same pattern as scripts/seed-moves.mjs) and
// filters down to the 7 version groups this project cares about:
// red-blue, yellow, gold-silver, crystal, ruby-sapphire, emerald,
// firered-leafgreen.
//
// Bulbapedia's per-generation TM/HM lists (see docs/DATA-SOURCES.md)
// were used to sanity-check the expected roster shape: every
// Generation I-III game has exactly 50 TMs; HM count is 5 for the
// Generation I games (red-blue, yellow), 7 for the Generation II games
// (gold-silver, crystal), and 8 for the Generation III games
// (ruby-sapphire, emerald) -- EXCEPT firered-leafgreen, which has only
// 7 (HM01 Cut .. HM07 Waterfall). Per Bulbapedia "List of TMs and HMs
// (Generation III)" (bulbapedia.bulbagarden.net), HM08 Dive is
// Ruby/Sapphire/Emerald-only -- FireRed/LeafGreen has no body of water
// deep enough to use it and never distributes it. PokeAPI nonetheless
// reports a firered-leafgreen /machine/ record for HM08 because Gen
// III's underlying ROM item-data tables are shared across the whole
// generation; that record does not reflect an in-game-obtainable HM
// and is excluded below via a curated allowlist-of-exclusions.
//
// The script throws if a version group's fetched roster (after
// exclusions) doesn't match the expected TM/HM shape, rather than
// silently writing incomplete/incorrect data.
//
// Run with: node scripts/seed-tms.mjs

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "src", "data", "tms");
const CACHE_DIR =
  "C:\\Users\\muril\\AppData\\Local\\Temp\\claude\\C--Users-muril-Documents-Claude\\f6cad21f-1d2e-4fea-8573-b331b7affc47\\scratchpad\\pokeapi-cache";

const CONCURRENCY = 8;

// Version groups this project supports, and the expected HM count for
// each (TMs are always 50 across gens 1-3).
const TARGET_GROUPS = {
  "red-blue": 5,
  yellow: 5,
  "gold-silver": 7,
  crystal: 7,
  "ruby-sapphire": 8,
  emerald: 8,
  "firered-leafgreen": 7
};
const EXPECTED_TM_COUNT = 50;

// Curated exclusions: machines PokeAPI reports for a version group that
// are not actually obtainable in those games. See the header comment
// for the FRLG HM08 Dive rationale (Bulbapedia "List of TMs and HMs
// (Generation III)").
const EXCLUDES = {
  "firered-leafgreen": ["hm08"]
};

async function fetchJson(url, cacheKey) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, `${cacheKey}.json`);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`fetch ${url} -> HTTP ${res.status}`);
  }
  const json = await res.json();
  writeFileSync(cachePath, JSON.stringify(json));
  return json;
}

async function fetchAllMachineIds() {
  const list = await fetchJson("https://pokeapi.co/api/v2/machine?limit=2000", "machine-list");
  return list.results.map((r) => {
    const parts = r.url.split("/").filter(Boolean);
    return parts[parts.length - 1];
  });
}

async function fetchAll(ids) {
  const results = new Array(ids.length);
  let next = 0;
  async function worker() {
    while (next < ids.length) {
      const i = next++;
      results[i] = await fetchJson(`https://pokeapi.co/api/v2/machine/${ids[i]}`, `machine-${ids[i]}`);
    }
  }
  const workers = Array.from({ length: Math.min(CONCURRENCY, ids.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function parseItem(itemName) {
  const match = /^(tm|hm)(\d+)$/.exec(itemName);
  if (!match) {
    throw new Error(`unrecognized machine item name "${itemName}"`);
  }
  return { kind: match[1], number: parseInt(match[2], 10) };
}

async function main() {
  const ids = await fetchAllMachineIds();
  console.log(`Fetching ${ids.length} machines from PokeAPI (cache: ${CACHE_DIR}) ...`);
  const machines = await fetchAll(ids);
  console.log("Fetch complete.");

  const byGroup = new Map(Object.keys(TARGET_GROUPS).map((g) => [g, []]));

  for (const machine of machines) {
    const vg = machine.version_group.name;
    if (!byGroup.has(vg)) continue;
    const { kind, number } = parseItem(machine.item.name);
    byGroup.get(vg).push({
      machine: machine.item.name.toLowerCase(),
      number,
      kind,
      move: machine.move.name
    });
  }

  mkdirSync(OUT_DIR, { recursive: true });

  for (const [group, expectedHmCount] of Object.entries(TARGET_GROUPS)) {
    const rawEntries = byGroup.get(group);
    if (!rawEntries || rawEntries.length === 0) {
      throw new Error(`no machines found for version group "${group}"`);
    }

    const excluded = new Set(EXCLUDES[group] ?? []);
    const entries = rawEntries.filter((e) => !excluded.has(e.machine));

    entries.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "tm" ? -1 : 1;
      return a.number - b.number;
    });

    const tmCount = entries.filter((e) => e.kind === "tm").length;
    const hmCount = entries.filter((e) => e.kind === "hm").length;
    if (tmCount !== EXPECTED_TM_COUNT) {
      throw new Error(`${group}: expected ${EXPECTED_TM_COUNT} TMs, found ${tmCount}`);
    }
    if (hmCount !== expectedHmCount) {
      throw new Error(`${group}: expected ${expectedHmCount} HMs, found ${hmCount}`);
    }

    writeFileSync(join(OUT_DIR, `${group}.json`), JSON.stringify(entries));
    console.log(`${group}.json: ${tmCount} TMs, ${hmCount} HMs`);
  }

  console.log("\nSeed complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
