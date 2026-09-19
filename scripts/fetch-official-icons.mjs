// U6 Part A -- fetches the official Scarlet/Violet in-game type symbols
// (18) and move-category glyphs (3) from Bulbapedia Archives, for the
// game badge / type picker / category badge (U6 plan, feedback items 3-4).
//
// Why Bulbapedia Archives and not PokeAPI's own sprites repo: PokeAPI's
// `sprites/types/generation-ix/scarlet-violet/<id>.png` files are 200x40
// ENGLISH TEXT labels ("GRASS") -- unusable for a Portuguese UI (plan
// Facts section, measured 2026-09-19). Bulbapedia Archives hosts the
// symbol-only (no text) in-game icons instead: `File:<Type>_icon_SV.png`
// (60x60, colored tile + white glyph, all 18 types verified present) and
// `File:PhysicalIC_SV.png` / `File:SpecialIC_SV.png` / `File:StatusIC_SV.png`
// (50x40, white glyph on transparent). Same hosted-copyrighted-asset
// pattern as `public/game-covers/` (see docs/GAME-COVERS.md): the files
// are downloaded and committed locally (never hot-linked, and never added
// to next.config.ts's remote image allowlist -- there is no remote host
// left to allow), with full provenance recorded and NO license asserted.
//
// URLs are resolved through the MediaWiki API's imageinfo endpoint
// (action=query&titles=File:...&prop=imageinfo&iiprop=url|size|sha1),
// not hardcoded upload paths -- the plan explicitly calls out not
// hardcoding `/media/upload/e/ee/...`-style paths, since Bulbapedia's
// own hash-bucket directories are an implementation detail of MediaWiki's
// upload storage, not a stable public contract. A polite UA identifies
// this tool without carrying any personal contact address (unlike
// scripts/fetch-bulba-page.mjs's own UA, which is one script author's
// personal email -- deliberately not reused here).
//
// Output: public/type-icons/<pokeapi-type-slug>.png (18),
// public/category-icons/{physical,special,status}.png (3),
// public/official-icons-manifest.json (21 entries: title, sourceUrl,
// width, height, sha256, fetchedAt), docs/OFFICIAL-ICONS.md (credits,
// same voice as docs/GAME-COVERS.md).
//
// Caching: raw imageinfo API responses and downloaded PNG bytes are both
// cached under scripts/lib/cache.mjs's CACHE_DIR (imageinfo as JSON via
// fetchJsonCached; PNG bytes as a raw binary cache file this script reads/
// writes itself, since fetchTextCached/fetchJsonCached both assume a text
// payload) -- a second run with a warm cache touches the network zero
// times and reproduces the exact same 21 files byte-for-byte.
//
// Run with: node scripts/fetch-official-icons.mjs [--dry-run]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, ensureCacheDir, isDryRun, handleSeedResult, writeOut, fetchJsonCached, DryRunNetworkNeeded } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const TYPE_ICON_DIR = join(ROOT, "public", "type-icons");
const CATEGORY_ICON_DIR = join(ROOT, "public", "category-icons");
const MANIFEST_PATH = join(ROOT, "public", "official-icons-manifest.json");
const DOCS_PATH = join(ROOT, "docs", "OFFICIAL-ICONS.md");
const FETCHED_AT = "2026-09-19";

// No personal contact address -- deliberately generic, unlike
// scripts/fetch-bulba-page.mjs's own UA (see this file's header comment).
const UA = "PokedexProjectBot/U6 (local dev tool; no contact configured)";

const API_URL = "https://archives.bulbagarden.net/w/api.php";

// The 18 PokeAPI type slugs (src/lib/type-chart.ts's own type universe) ->
// Bulbapedia File: title. Every one of these 18 is a single word whose
// Bulbapedia title is simply Title-Case of the PokeAPI slug -- verified
// against the plan's own confirmed example (Grass_icon_SV.png) and the
// Bulbapedia "Category:Type icons" naming convention (no multi-word type
// name exists among these 18, so no manual crosswalk table is needed).
const TYPES = [
  "normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost",
  "steel", "fire", "water", "grass", "electric", "psychic", "ice", "dragon",
  "dark", "fairy"
];
function typeFileTitle(type) {
  return `File:${type[0].toUpperCase()}${type.slice(1)}_icon_SV.png`;
}

const CATEGORIES = ["physical", "special", "status"];
function categoryFileTitle(cat) {
  const label = cat === "physical" ? "Physical" : cat === "special" ? "Special" : "Status";
  return `File:${label}IC_SV.png`;
}

// Expected pixel sizes (plan Facts): type icons 60x60, category icons
// 50x40. Asserted per-file after download, not merely assumed -- a size
// deviation is a hard failure (the file may have been recompressed/
// replaced on Bulbapedia since the plan's 2026-09-19 verification pass).
function expectedSize(kind) {
  return kind === "type" ? { width: 60, height: 60 } : { width: 50, height: 40 };
}

async function resolveImageInfo(title, cacheKey) {
  const url = `${API_URL}?${new URLSearchParams({
    action: "query",
    titles: title,
    prop: "imageinfo",
    iiprop: "url|size|sha1",
    format: "json",
    formatversion: "2"
  }).toString()}`;
  const data = await fetchJsonCached(url, cacheKey);
  const page = data.query?.pages?.[0];
  if (!page || page.missing) throw new Error(`fetch-official-icons: Bulbapedia has no page "${title}"`);
  const info = page.imageinfo?.[0];
  if (!info) throw new Error(`fetch-official-icons: no imageinfo for "${title}"`);
  return { title: page.title, url: info.url, width: info.width, height: info.height, bulbaSha1: info.sha1 };
}

// Downloads and caches raw PNG bytes for `url`, keyed by `key` (file
// `${key}.png` under CACHE_DIR). Mirrors fetchJsonCached/fetchTextCached's
// read-cache-else-fetch-then-write shape (scripts/lib/cache.mjs) but for
// binary payloads, which neither of those helpers supports.
async function fetchPngCached(url, key) {
  ensureCacheDir();
  const cachePath = join(CACHE_DIR, `${key}.png`);
  if (existsSync(cachePath)) return readFileSync(cachePath);
  if (DRY_RUN) throw new DryRunNetworkNeeded(url);
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`fetch-official-icons: HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(cachePath, buf);
  return buf;
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

async function fetchOne(kind, id, title, outDir, outName) {
  const imageInfoCacheKey = `bulba-imageinfo-${outName}`;
  const info = await resolveImageInfo(title, imageInfoCacheKey);
  const pngCacheKey = `bulba-icon-png-${outName}`;
  const bytes = await fetchPngCached(info.url, pngCacheKey);
  const expected = expectedSize(kind);
  if (info.width !== expected.width || info.height !== expected.height) {
    throw new Error(
      `fetch-official-icons: "${title}" is ${info.width}x${info.height}, expected ${expected.width}x${expected.height} (Bulbapedia may have replaced the file since this task's own verification pass)`
    );
  }
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, `${outName}.png`);
  writeOut(outPath, bytes, DRY_RUN);
  return {
    id,
    kind,
    title: info.title,
    sourceUrl: info.url,
    localPath: `public/${kind === "type" ? "type-icons" : "category-icons"}/${outName}.png`,
    width: info.width,
    height: info.height,
    sha256: DRY_RUN && !existsSync(outPath) ? null : sha256(bytes),
    bulbaSha1: info.bulbaSha1,
    fetchedAt: FETCHED_AT
  };
}

async function main() {
  const entries = [];
  for (const type of TYPES) {
    const entry = await fetchOne("type", type, typeFileTitle(type), TYPE_ICON_DIR, type);
    entries.push(entry);
    console.log(`[type]     ${type.padEnd(10)} <- ${entry.title} (${entry.width}x${entry.height})`);
  }
  for (const cat of CATEGORIES) {
    const entry = await fetchOne("category", cat, categoryFileTitle(cat), CATEGORY_ICON_DIR, cat);
    entries.push(entry);
    console.log(`[category] ${cat.padEnd(10)} <- ${entry.title} (${entry.width}x${entry.height})`);
  }

  entries.sort((a, b) => (a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind.localeCompare(b.kind)));

  const manifest = {
    source: "Bulbapedia Archives (archives.bulbagarden.net), resolved via the MediaWiki API's imageinfo endpoint, fetched " + FETCHED_AT,
    note: "Copyrighted assets owned by their respective publishers/Bulbagarden contributors; provenance recorded here, no license asserted (same voice as docs/GAME-COVERS.md / public/game-covers/manifest.json).",
    count: entries.length,
    files: entries
  };
  writeOut(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", DRY_RUN);
  console.log(`\n${MANIFEST_PATH}: ${entries.length} entries`);

  if (!DRY_RUN) {
    const doc = buildDocs(entries);
    writeFileSync(DOCS_PATH, doc);
    console.log(`${DOCS_PATH} written`);
  }

  console.log("\nSeed complete.");
}

function buildDocs(entries) {
  const typeRows = entries
    .filter((e) => e.kind === "type")
    .map((e) => `| \`${e.id}\` | [\`${e.title}\`](${e.sourceUrl}) | ${e.width}x${e.height} | \`${e.localPath}\` |`)
    .join("\n");
  const catRows = entries
    .filter((e) => e.kind === "category")
    .map((e) => `| \`${e.id}\` | [\`${e.title}\`](${e.sourceUrl}) | ${e.width}x${e.height} | \`${e.localPath}\` |`)
    .join("\n");

  return `# Official type/category icons

The type picker, type pills and move-category badges use the 21 local images in
\`public/type-icons/\` (18) and \`public/category-icons/\` (3) instead of hand-drawn
approximations or PokeAPI's own \`sprites/types/generation-ix/scarlet-violet/\`
bucket (those are 200x40 ENGLISH TEXT labels, e.g. "GRASS" -- unusable for a
Portuguese UI). These are Bulbapedia Archives' official, symbol-only Scarlet/
Violet in-game icons instead: one modern set used for every generation, per the
U6 plan's decision. Each file's title, source URL, pixel size and sha256 are
recorded in [\`public/official-icons-manifest.json\`](../public/official-icons-manifest.json),
resolved through the MediaWiki API's \`imageinfo\` endpoint (not a hardcoded
upload path) by \`scripts/fetch-official-icons.mjs\`, fetched ${FETCHED_AT}.

The artwork remains copyrighted, owned by Nintendo/Game Freak/The Pokémon
Company (and, for the file itself, Bulbagarden's own upload/hosting); this
document and the manifest record provenance and do NOT assert a free license --
same caveat, same voice, as \`docs/GAME-COVERS.md\`.

## Type icons (18, 60x60, colored tile + white glyph)

| Type | Source | Size | Local path |
|---|---|---|---|
${typeRows}

## Category icons (3, 50x40, white glyph on transparent)

| Category | Source | Size | Local path |
|---|---|---|---|
${catRows}
`;
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
