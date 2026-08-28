// Seeds per-game sprite JSON files so each game shows its own era's
// artwork instead of always falling back to the modern default sprite.
//
// PokeAPI's per-pokemon response nests generation/game-specific sprites
// under sprites.versions[<generation>][<key>].front_default. This script
// walks national ids 1-386 (everything through Gen III, the app's current
// coverage) and slices that out into one small JSON file per sprite key,
// plus a default.json fallback (the modern sprites.front_default).
//
// Run with: node scripts/seed-sprites.mjs

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "src", "data", "sprites");
const BASE = "https://pokeapi.co/api/v2";

// Raw-response cache shared with the other seed/verify scripts.
const CACHE_DIR =
  "C:\\Users\\muril\\AppData\\Local\\Temp\\claude\\C--Users-muril-Documents-Claude\\6bfa6c81-224d-459b-a26c-8b96e750da95\\scratchpad\\pokeapi-cache";

const TOTAL = 386;
const POOL_SIZE = 8;

// Sprite key -> [generation bucket, expected id coverage].
//
// NOTE on firered-leafgreen: verified live against the API, this key does
// NOT cover the full 1-386 like ruby-sapphire/emerald do -- PokeAPI only
// has firered-leafgreen sprite data for ids 1-151 plus two stragglers
// (216 Teddiursa, 386 Deoxys), 153 entries total. That's real upstream
// data, not a bug here. It's marked `sparse` below so the sanity check
// asserts "is a genuine subset of 1-386" instead of "is exactly 1-386".
// This is fine for spriteForGame's resolution order (sprites.ts): a
// missing firered-leafgreen entry falls back to its gen-3 sibling keys
// (ruby-sapphire / emerald) before ever reaching default.json.
const KEYS = {
  "red-blue": { gen: "generation-i", maxId: 151 },
  yellow: { gen: "generation-i", maxId: 151 },
  gold: { gen: "generation-ii", maxId: 251 },
  silver: { gen: "generation-ii", maxId: 251 },
  crystal: { gen: "generation-ii", maxId: 251 },
  "ruby-sapphire": { gen: "generation-iii", maxId: 386 },
  emerald: { gen: "generation-iii", maxId: 386 },
  "firered-leafgreen": { gen: "generation-iii", maxId: 386, sparse: true }
};

mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE_DIR, { recursive: true });

async function fetchPokemon(id) {
  const file = join(CACHE_DIR, `${id}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const res = await fetch(`${BASE}/pokemon/${id}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} for pokemon/${id}`);
  const data = await res.json();
  writeFileSync(file, JSON.stringify(data));
  return data;
}

async function pool(items, concurrency, fn) {
  let idx = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (idx < items.length) {
        const i = idx++;
        await fn(items[i]);
      }
    })
  );
}

const ids = Array.from({ length: TOTAL }, (_, i) => i + 1);
const out = {};
for (const key of Object.keys(KEYS)) out[key] = {};
const defaultSprites = {};

let done = 0;
await pool(ids, POOL_SIZE, async (id) => {
  const p = await fetchPokemon(id);
  for (const [key, { gen }] of Object.entries(KEYS)) {
    const url = p.sprites?.versions?.[gen]?.[key]?.front_default;
    if (url) out[key][String(id)] = url;
  }
  const defaultUrl = p.sprites?.front_default;
  if (defaultUrl) defaultSprites[String(id)] = defaultUrl;
  done++;
  process.stdout.write(`  sprites: ${done}/${TOTAL}\r`);
});
console.log();

// --- Sanity checks -------------------------------------------------------

const ALLOWED_HOST = "raw.githubusercontent.com";

function idsInRange(map, max) {
  const keys = Object.keys(map)
    .map(Number)
    .sort((a, b) => a - b);
  return keys.length === max && keys[0] === 1 && keys[max - 1] === max;
}

for (const [key, { maxId, sparse }] of Object.entries(KEYS)) {
  const map = out[key];
  if (sparse) {
    const keys = Object.keys(map).map(Number);
    if (keys.length === 0 || keys.some((id) => id < 1 || id > maxId)) {
      throw new Error(`${key}: expected a non-empty subset of 1-${maxId}, got ${keys.length} entries`);
    }
  } else if (!idsInRange(map, maxId)) {
    const keys = Object.keys(map)
      .map(Number)
      .sort((a, b) => a - b);
    throw new Error(
      `${key}: expected exact coverage 1-${maxId}, got ${keys.length} entries (min=${keys[0]}, max=${keys[keys.length - 1]})`
    );
  }
  for (const [id, url] of Object.entries(map)) {
    if (!url) throw new Error(`${key} #${id}: empty URL`);
    const host = new URL(url).hostname;
    if (host !== ALLOWED_HOST) {
      throw new Error(`${key} #${id}: unexpected host ${host} (url=${url})`);
    }
  }
}

if (Object.keys(defaultSprites).length !== TOTAL) {
  throw new Error(
    `default.json: expected coverage 1-${TOTAL}, got ${Object.keys(defaultSprites).length} entries`
  );
}
for (const [id, url] of Object.entries(defaultSprites)) {
  const host = new URL(url).hostname;
  if (host !== ALLOWED_HOST) {
    throw new Error(`default #${id}: unexpected host ${host} (url=${url})`);
  }
}

// --- Write + report --------------------------------------------------------

for (const key of Object.keys(KEYS)) {
  writeFileSync(join(OUT, `${key}.json`), JSON.stringify(out[key]));
}
writeFileSync(join(OUT, "default.json"), JSON.stringify(defaultSprites));

console.log("Per-key coverage:");
for (const key of Object.keys(KEYS)) {
  console.log(`  ${key.padEnd(18)} ${Object.keys(out[key]).length}`);
}
console.log(`  ${"default".padEnd(18)} ${Object.keys(defaultSprites).length}`);
console.log("Seed complete.");
