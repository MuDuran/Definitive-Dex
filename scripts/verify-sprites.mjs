// QA gate for the per-game sprite data seeded by scripts/seed-sprites.mjs
// (src/data/sprites/*.json, consumed by src/lib/sprites.ts).
//
// Checks, per sprite key: coverage range, no null/empty URLs, URL path
// matches the key and filename matches the id. Then default.json's
// coverage. Then a live HTTP sample (the meaningful check that seeded
// URLs actually resolve to real images). Finally that the game -> key
// mapping is total across all 10 GameIds.
//
// Run with: node scripts/verify-sprites.mjs

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "src", "data", "sprites");

const report = [];
let failures = 0;
function pass(line) {
  report.push(`PASS ${line}`);
}
function fail(line) {
  report.push(`FAIL ${line}`);
  failures++;
}

function loadJson(name) {
  return JSON.parse(readFileSync(join(DATA_DIR, `${name}.json`), "utf8"));
}

// Key -> [generation path segment, expected coverage]. firered-leafgreen
// is marked sparse: verified live against PokeAPI, this key genuinely
// only covers ids 1-151 plus two stragglers (216, 386) -- not the full
// 1-386 that its gen-3 siblings cover. See the matching NOTE in
// seed-sprites.mjs. This is real upstream data, not a seeding bug, so
// the check here asserts "non-empty subset of 1-386" for it instead of
// exact coverage.
const KEYS = {
  "red-blue": { pathSeg: "generation-i/red-blue", min: 1, max: 151, exact: true },
  yellow: { pathSeg: "generation-i/yellow", min: 1, max: 151, exact: true },
  gold: { pathSeg: "generation-ii/gold", min: 1, max: 251, exact: true },
  silver: { pathSeg: "generation-ii/silver", min: 1, max: 251, exact: true },
  crystal: { pathSeg: "generation-ii/crystal", min: 1, max: 251, exact: true },
  "ruby-sapphire": { pathSeg: "generation-iii/ruby-sapphire", min: 1, max: 386, exact: true },
  emerald: { pathSeg: "generation-iii/emerald", min: 1, max: 386, exact: true },
  "firered-leafgreen": {
    pathSeg: "generation-iii/firered-leafgreen",
    min: 1,
    max: 386,
    exact: false
  }
};

const data = {};
for (const key of Object.keys(KEYS)) data[key] = loadJson(key);
const defaultData = loadJson("default");

// -- Per-key checks -------------------------------------------------------

for (const [key, { pathSeg, min, max, exact }] of Object.entries(KEYS)) {
  const map = data[key];
  const ids = Object.keys(map).map(Number);

  if (exact) {
    const sorted = [...ids].sort((a, b) => a - b);
    const ok = sorted.length === max - min + 1 && sorted[0] === min && sorted[sorted.length - 1] === max;
    if (ok) {
      pass(`${key}: exact coverage ${min}-${max} (${sorted.length} entries)`);
    } else {
      fail(`${key}: expected exact coverage ${min}-${max}, got ${sorted.length} entries (min=${sorted[0]}, max=${sorted[sorted.length - 1]})`);
    }
  } else {
    const inRange = ids.length > 0 && ids.every((id) => id >= min && id <= max);
    if (inRange) {
      pass(`${key}: sparse coverage, ${ids.length} entries, all within ${min}-${max}`);
    } else {
      fail(`${key}: expected a non-empty subset of ${min}-${max}, got ${ids.length} entries`);
    }
  }

  let badEntries = 0;
  for (const [idStr, url] of Object.entries(map)) {
    if (!url) {
      badEntries++;
      continue;
    }
    if (!url.includes(`/versions/${pathSeg}/`)) {
      badEntries++;
      continue;
    }
    if (!url.endsWith(`/${idStr}.png`)) {
      badEntries++;
    }
  }
  if (badEntries === 0) {
    pass(`${key}: all URLs non-empty, path matches "${pathSeg}", filename matches id`);
  } else {
    fail(`${key}: ${badEntries} entr(y/ies) with empty URL, wrong path segment, or filename/id mismatch`);
  }
}

// -- default.json -----------------------------------------------------------

{
  const ids = Object.keys(defaultData).map(Number);
  const sorted = [...ids].sort((a, b) => a - b);
  const ok = sorted.length === 386 && sorted[0] === 1 && sorted[385] === 386;
  if (ok) {
    pass("default: exact coverage 1-386");
  } else {
    fail(`default: expected exact coverage 1-386, got ${sorted.length} entries`);
  }
  const empties = Object.values(defaultData).filter((url) => !url).length;
  if (empties === 0) {
    pass("default: all URLs non-empty");
  } else {
    fail(`default: ${empties} empty URL(s)`);
  }
}

// -- Live HTTP sample -------------------------------------------------------
// The meaningful check: that seeded URLs actually resolve to real PNGs.
// Spread across all 8 keys, including the ids called out in the task
// (Onix #95 in red-blue/gold/emerald, Bulbasaur #1, Mew #151, Celebi
// #251, Deoxys #386 in the three gen-3 keys).

const SAMPLE = [
  ["red-blue", 95], // Onix
  ["gold", 95], // Onix
  ["emerald", 95], // Onix
  ["red-blue", 1], // Bulbasaur
  ["yellow", 151], // Mew
  ["gold", 1], // Bulbasaur
  ["crystal", 251], // Celebi
  ["silver", 251], // Celebi
  ["ruby-sapphire", 386], // Deoxys
  ["emerald", 386], // Deoxys
  ["firered-leafgreen", 386], // Deoxys
  ["firered-leafgreen", 1] // Bulbasaur
];

for (const [key, id] of SAMPLE) {
  const url = data[key][String(id)];
  if (!url) {
    fail(`live check ${key} #${id}: no seeded URL to check`);
    continue;
  }
  try {
    let res = await fetch(url, { method: "HEAD" });
    if (!res.ok) res = await fetch(url); // some hosts don't support HEAD well
    const contentType = res.headers.get("content-type") ?? "";
    if (res.ok && contentType.includes("image/png")) {
      pass(`live check ${key} #${id}: HTTP ${res.status}, content-type ${contentType} -> ${url}`);
    } else {
      fail(`live check ${key} #${id}: HTTP ${res.status}, content-type ${contentType} -> ${url}`);
    }
  } catch (err) {
    fail(`live check ${key} #${id}: request error ${err.message} -> ${url}`);
  }
}

// -- Game -> sprite key mapping totality -------------------------------------
// This mirrors the GAME_SPRITE_KEY map in src/lib/sprites.ts (duplicated
// here deliberately, rather than parsed out of that file, so this check
// still runs correctly even if sprites.ts's formatting changes -- if the
// two maps ever drift, the tsc gate on sprites.ts's own GameId-keyed
// Record type will catch a missing/extra GameId at compile time).
const GAME_SPRITE_KEY = {
  red: "red-blue",
  blue: "red-blue",
  yellow: "yellow",
  gold: "gold",
  silver: "silver",
  crystal: "crystal",
  "ruby-sapphire": "ruby-sapphire",
  emerald: "emerald",
  firered: "firered-leafgreen",
  leafgreen: "firered-leafgreen"
};

for (const [gameId, key] of Object.entries(GAME_SPRITE_KEY)) {
  const map = data[key];
  if (!map) {
    fail(`game mapping ${gameId} -> ${key}: no such sprite key`);
    continue;
  }
  const hasAtLeastOne = Object.keys(map).length > 0;
  if (hasAtLeastOne) {
    pass(`game mapping ${gameId} -> ${key}: key exists, ${Object.keys(map).length} sprite(s)`);
  } else {
    fail(`game mapping ${gameId} -> ${key}: key exists but has zero sprites`);
  }
}

// -- Summary ------------------------------------------------------------

console.log(report.join("\n"));
console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
