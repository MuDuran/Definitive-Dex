// Seed the curated move roster usable in Pokémon Sword/Shield after the
// Crown Tundra update. PokeAPI's Generation VIII bucket also contains
// Legends: Arceus-only moves, while current Showdown data marks moves that
// were removed from Sword/Shield as `Past`; the pinned Gen VIII overlay is
// therefore the independent adjudicator for this small availability table.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOWDOWN_SHA, GEN_MAX_MOVE_ID } from "./lib/gen-config.mjs";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, handleSeedResult, writeOut } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_FILE = join(__dirname, "..", "src", "data", "moves", "sword-shield-availability.json");
const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;

function parseEntries(text) {
  const entries = new Map();
  const re = /\n\t([A-Za-z0-9]+): \{/g;
  let match;
  while ((match = re.exec(text))) {
    const key = match[1];
    const start = match.index + match[0].length - 1;
    let depth = 0;
    let end = start;
    for (; end < text.length; end++) {
      if (text[end] === "{") depth++;
      else if (text[end] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) throw new Error(`unbalanced braces parsing move "${key}"`);
    entries.set(key, text.slice(start, end + 1));
  }
  return entries;
}

function field(body, name) {
  const match = new RegExp(`\\b${name}:\\s*([^,\\n}]+)`).exec(body);
  return match ? match[1].trim().replace(/["']/g, "") : undefined;
}

async function fetchText(url, cacheKey) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, `${cacheKey}.txt`);
  if (existsSync(cachePath)) return readFileSync(cachePath, "utf8");
  if (DRY_RUN) throw new DryRunNetworkNeeded(url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`fetch ${url} -> HTTP ${response.status}`);
  const text = await response.text();
  writeFileSync(cachePath, text);
  return text;
}

async function main() {
  const [baseText, gen8Text] = await Promise.all([
    fetchText(`${RAW_BASE}/moves.ts`, "showdown-moves"),
    fetchText(`${RAW_BASE}/mods/gen8/moves.ts`, "showdown-gen8-moves")
  ]);
  const base = parseEntries(baseText);
  const overlay = parseEntries(gen8Text);
  const byId = new Map();

  for (const [key, body] of base) {
    const num = Number(field(body, "num"));
    if (!Number.isInteger(num) || num < 1 || num > GEN_MAX_MOVE_ID[8]) continue;
    // Showdown has aliases such as hiddenpowerbug that share a move number;
    // they are placeholders, not separate PokeAPI moves.
    if (/\bplaceholderFor\s*:/.test(body)) continue;
    byId.set(num, { key, body });
  }

  const usableMoveIds = [];
  const removed = [];
  for (const [id, { key, body }] of byId) {
    const currentStatus = field(body, "isNonstandard");
    const gen8Body = overlay.get(key);
    const gen8Status = gen8Body ? field(gen8Body, "isNonstandard") : undefined;

    // A null Gen VIII override explicitly restores a move for Sword/Shield.
    // Otherwise, current standard moves are usable only through the SWSH
    // move boundary (#826); ids 827-850 are Legends: Arceus-only additions.
    const usable =
      gen8Status === "null" ||
      (currentStatus === undefined && id <= 826);
    if (usable) usableMoveIds.push(id);
    else removed.push(id);
  }

  usableMoveIds.sort((a, b) => a - b);
  removed.sort((a, b) => a - b);
  const expectedMax = GEN_MAX_MOVE_ID[8];
  if (usableMoveIds.length === 0 || usableMoveIds.some((id) => id > expectedMax)) {
    throw new Error("Sword/Shield availability table was empty or exceeded the Gen VIII move cap");
  }

  writeOut(
    OUT_FILE,
    JSON.stringify({
      source: `Pokemon Showdown ${SHOWDOWN_SHA}`,
      maxMoveId: expectedMax,
      usableMoveIds,
      excludedMoveIds: removed
    }),
    DRY_RUN
  );
  console.log(`sword-shield-availability.json: ${usableMoveIds.length} usable, ${removed.length} excluded`);
}

main().catch((error) => handleSeedResult(error, DRY_RUN));
