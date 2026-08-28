// Seeds the regional dex JSON files (id, name, types, sprite) used by the
// dex grid. Keeps the grid fast and filterable without 151 API calls per
// visit; detail pages still fetch live from PokeAPI.
//
// Run with: npm run seed:dex
// Keep REGIONS in sync with src/lib/regions.ts.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://pokeapi.co/api/v2";
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "src", "data", "dex");

const REGIONS = {
  kanto: { offset: 0, count: 151 },
  johto: { offset: 151, count: 100 },
  hoenn: { offset: 251, count: 135 }
};

const POOL_SIZE = 8; // small concurrency to be polite to the API

mkdirSync(OUT, { recursive: true });

for (const [region, { offset, count }] of Object.entries(REGIONS)) {
  const ids = Array.from({ length: count }, (_, i) => offset + i + 1);
  const out = [];

  for (let i = 0; i < ids.length; i += POOL_SIZE) {
    const chunk = ids.slice(i, i + POOL_SIZE);
    const results = await Promise.all(
      chunk.map(async (id) => {
        const res = await fetch(`${BASE}/pokemon/${id}`);
        if (!res.ok) {
          throw new Error(`pokemon/${id} -> HTTP ${res.status}`);
        }
        const p = await res.json();
        return {
          id: p.id,
          name: p.name,
          types: p.types.map((t) => t.type.name),
          sprite: p.sprites.front_default
        };
      })
    );
    out.push(...results);
    process.stdout.write(`  ${region}: ${Math.min(i + POOL_SIZE, count)}/${count}\r`);
  }

  out.sort((a, b) => a.id - b.id);
  writeFileSync(join(OUT, `${region}.json`), JSON.stringify(out));
  console.log(`${region}: ${out.length} entries -> src/data/dex/${region}.json`);
}

console.log("Seed complete.");
