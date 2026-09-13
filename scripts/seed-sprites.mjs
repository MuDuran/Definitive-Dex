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
import { GEN_MAX_SPECIES } from "./lib/gen-config.mjs";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, writeOut, handleSeedResult } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "src", "data", "sprites");
const BASE = "https://pokeapi.co/api/v2";

// Raw-response cache shared with the other seed/verify scripts.

// default.json's range is the highest *seeded* sprite generation, NOT
// gen-config's NATIONAL_MAX (which may lead by one staged/unflipped
// generation while that generation's sprites havent been seeded yet --
// see verify-sprites.mjs's matching bound and gen-config.mjs's
// NATIONAL_MAX consumer audit list. Bumped to GEN_MAX_SPECIES[5] (649)
// in M10 Task c now that black-white sprite data is seeded too -- keep
// this and verify-sprites.mjs's matching DEFAULT_COVERAGE_MAX bound in
// lockstep (the trap the previous 493 bump caught: a diverging seeder
// and verifier can no longer both be satisfied). Bumped to
// GEN_MAX_SPECIES[6] (721) in M11 Task c now that x-y/
// omegaruby-alphasapphire sprite data is seeded too. M12 Stage 1 widens
// the staged default coverage to Gen VII's 809 species and adds the
// generation-vii/ultra-sun-ultra-moon key; runtime sprite mappings remain
// unchanged until activation.
// M15-A3: widened to GEN_MAX_SPECIES[9] (1025) now that the
// scarlet-violet sprite key is seeded below (generation-ix). See
// verify-sprites.mjs's matching DEFAULT_COVERAGE bound -- keep the two
// in lockstep, same trap as every earlier TOTAL bump documented above.
const TOTAL = GEN_MAX_SPECIES[9];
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
// IMPORTANT -- transparentPreferred (Gen I/II only), do not "simplify" away:
//
// PokeAPI's front_default for generation-i/ii sprite keys is a palette PNG
// with NO tRNS chunk, i.e. an opaque image with a solid white background.
// Every one of these keys also exposes a front_transparent variant -- same
// artwork, same palette PNG format, but WITH a tRNS chunk, so it renders
// with a real transparent background. Verified empirically (see
// docs/DATA-SOURCES.md); this is not true for Gen III: ruby-sapphire,
// emerald, and firered-leafgreen have no front_transparent key at all
// because their front_default is already RGBA and transparent as-is.
//
// So for red-blue/yellow/gold/silver/crystal we PREFER front_transparent,
// falling back to front_default per-species only when a given species has
// no front_transparent entry (this happens for a handful of ids -- see the
// fallback counts this script prints). Falling back per-species (instead
// of per-key) is what keeps each key's total coverage identical to before
// this change: a missing front_transparent must not turn into a missing
// sprite. Gen III keys and default.json are untouched -- they only ever
// read front_default, and must keep doing so.
// Gen IV (diamond-pearl, platinum, heartgold-soulsilver), added M9c part 2:
// verified empirically (see docs/DATA-SOURCES.md "Sprite transparency")
// that PokeAPI exposes NO front_transparent field at all for any of the
// three generation-iv sprite keys (unlike Gen I/II) -- so
// transparentPreferred is correctly omitted/false, same shape as the Gen
// III keys below. But Gen IV's front_default is NOT uniformly RGBA like
// Gen III's: a byte-level PNG inspection (colorType + tRNS, the same
// check verify-sprites.mjs runs) found diamond-pearl and
// heartgold-soulsilver are colorType 6 (truecolor+alpha, real RGBA, like
// Gen III), while platinum is colorType 3 (palette) WITH a tRNS chunk
// (the same transparency mechanism used by Gen I/II's front_transparent
// variant) -- a different PNG encoding achieving the same real
// transparency. All three are genuinely transparent either way, just not
// by an identical byte-level mechanism, so no per-key special-casing is
// needed here, only in the verify gate's assertions.
// Gen V (black-white), added M10 Task c: verified empirically (byte-level
// PNG inspection, same check verify-sprites.mjs runs) that PokeAPI's
// generation-v/black-white front_default is colorType 3 (palette) WITH a
// tRNS chunk -- the same encoding platinum uses, not the RGBA encoding
// diamond-pearl/heartgold-soulsilver use. No front_transparent field
// exists for this key either (checked the raw JSON shape directly, same
// as Gen III/IV), so transparentPreferred is correctly omitted here too.
// Coverage is a full, non-sparse 1-649: verified live against the API,
// every one of ids 1-649 (including the new Gen V species 494-649) has a
// real front_default under this key, no nulls.
// Gen VI (x-y, omegaruby-alphasapphire), added M11 Task c: this is the
// FIRST generation where the sprite key does NOT equal the version
// group name -- PokeAPI's sprites.versions["generation-vi"] object has
// keys "x-y" and "omegaruby-alphasapphire" (verified live against
// /pokemon/25), the latter unhyphenated unlike every version group name
// elsewhere in this project ("black-2-white-2", "diamond-pearl", etc).
// These are used here verbatim as our own SpriteKey names too (the
// URL path segment generation-vi/omegaruby-alphasapphire is what
// verify-sprites.mjs pins), since a future game->sprite-key translation
// layer (src/lib/sprites.ts's GAME_SPRITE_KEY, wired at the M11-d flip)
// is the natural place to bridge "omega-ruby-alpha-sapphire" (the
// version group / GameId convention) to "omegaruby-alphasapphire" (this
// sprite key) -- not this seeder. Coverage is a full, non-sparse 1-721
// for both keys, verified live against the API (every one of ids 1-721
// has a real front_default under both keys, no nulls) and every sampled
// PNG (colorType 3+tRNS or colorType 6 truecolor+alpha, spot-checked
// across the full range) is genuinely transparent either way -- but
// UNLIKE every prior generation's sprite key, colorType is not uniform
// per key: x-y is colorType 3 for all but 3 species (92 Gastly, 720
// Hoopa, 721 Volcanion, which are colorType 6) and
// omegaruby-alphasapphire is a genuine per-species mix (212 species
// colorType 3, 509 colorType 6, no discoverable pattern e.g. by species
// id range) -- see verify-sprites.mjs's ALLOWED_COLOR_TYPES set, which
// replaces the single-value EXPECTED_COLOR_TYPE pin used for every
// earlier generation's keys.
// Gen VII (M12 Stage 1): ultra-sun-ultra-moon is staged from PokeAPI's
// generation-vii sprite bucket. Verified live against /pokemon/806..809:
// PokeAPI's generation-vii/ultra-sun-ultra-moon bucket genuinely only
// covers ids 1-807 (Zeraora) -- ids 808/809 (Meltan/Melmetal) both return
// null for this key, matching the fact that Meltan/Melmetal are Let's
// Go-exclusive and were never in Sun/Moon/Ultra Sun/Ultra Moon. Marked
// `sparse: true`, same escape hatch firered-leafgreen uses. default.json
// still reaches the full 1-809: the modern sprites.front_default IS
// populated for Meltan/Melmetal (confirmed live), unlike the gen-vii
// version bucket -- these are two different fields on the same /pokemon
// response, and only the latter is genuinely absent for these two ids.
const KEYS = {
  "red-blue": { gen: "generation-i", maxId: 151, transparentPreferred: true },
  yellow: { gen: "generation-i", maxId: 151, transparentPreferred: true },
  gold: { gen: "generation-ii", maxId: 251, transparentPreferred: true },
  silver: { gen: "generation-ii", maxId: 251, transparentPreferred: true },
  crystal: { gen: "generation-ii", maxId: 251, transparentPreferred: true },
  "ruby-sapphire": { gen: "generation-iii", maxId: GEN_MAX_SPECIES[3] },
  emerald: { gen: "generation-iii", maxId: GEN_MAX_SPECIES[3] },
  "firered-leafgreen": { gen: "generation-iii", maxId: GEN_MAX_SPECIES[3], sparse: true },
  "diamond-pearl": { gen: "generation-iv", maxId: GEN_MAX_SPECIES[4] },
  platinum: { gen: "generation-iv", maxId: GEN_MAX_SPECIES[4] },
  "heartgold-soulsilver": { gen: "generation-iv", maxId: GEN_MAX_SPECIES[4] },
  "black-white": { gen: "generation-v", maxId: GEN_MAX_SPECIES[5] },
  "x-y": { gen: "generation-vi", maxId: GEN_MAX_SPECIES[6] },
  "omegaruby-alphasapphire": { gen: "generation-vi", maxId: GEN_MAX_SPECIES[6] },
  "ultra-sun-ultra-moon": { gen: "generation-vii", maxId: GEN_MAX_SPECIES[7], sparse: true },
  // Brilliant Diamond/Shining Pearl (M14-c review addition): verified
  // live against /pokemon/{1,25,150,251,300,387,450,493} that PokeAPI's
  // sprites.versions["generation-viii"]["brilliant-diamond-shining-
  // pearl"].front_default IS populated -- one shared key for both paired
  // games, same pattern as "diamond-pearl" -- with exact, non-sparse
  // coverage 1..493 (GEN_MAX_SPECIES[4], BDSP's own national-cap
  // availability boundary; id 494 confirmed live to be null for this
  // key) and no front_transparent field at all (checked the raw JSON
  // shape directly, same as every post-Gen-II key), so
  // transparentPreferred is correctly omitted. Byte-level PNG inspection
  // of that same 8-id sample found EVERY one is 256x256, colorType 6
  // (truecolor+alpha, real RGBA) with no tRNS chunk -- uniform, unlike
  // x-y/omegaruby-alphasapphire's per-species mix -- see
  // verify-sprites.mjs's EXPECTED_COLOR_TYPE entry for this key.
  "brilliant-diamond-shining-pearl": { gen: "generation-viii", maxId: GEN_MAX_SPECIES[4] },
  // Scarlet/Violet (M15-A3): verified live against /pokemon/906 that
  // PokeAPI's sprites.versions["generation-ix"]["scarlet-violet"] IS
  // populated (front_default; front_female also present but unused, same
  // as every other key here). SPARSE: verified live/full-range that only
  // 733 of the 1025 base national ids have a non-null front_default under
  // this key -- the missing 292 are species absent from Scarlet/Violet
  // (cross-checked against src/data/species/scarlet-violet-availability.json;
  // see docs/HANDOFF.md M15-A3 entry / this task's session report for the
  // exact set comparison). Marked `sparse: true`, same escape hatch
  // firered-leafgreen/ultra-sun-ultra-moon use. Byte-level PNG inspection
  // of an 8-id sample spanning the full present range (ids 1, 157, 289,
  // 447, 625, 763, 920, 1025) found uniform 256x256, 8-bit, colorType 6
  // (truecolor+alpha, real RGBA), no tRNS chunk -- see
  // verify-sprites.mjs's EXPECTED_COLOR_TYPE entry for this key.
  "scarlet-violet": { gen: "generation-ix", maxId: GEN_MAX_SPECIES[9], sparse: true }
};

mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE_DIR, { recursive: true });

async function fetchPokemon(id) {
  const file = join(CACHE_DIR, `${id}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  if (DRY_RUN) {
    throw new DryRunNetworkNeeded(`${BASE}/pokemon/${id}`);
  }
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

// Per-key count of species where transparentPreferred fell back to
// front_default because front_transparent was missing for that species.
const fallbackCounts = {};
const fallbackIds = {};
for (const [key, { transparentPreferred }] of Object.entries(KEYS)) {
  if (transparentPreferred) {
    fallbackCounts[key] = 0;
    fallbackIds[key] = [];
  }
}

try {

let done = 0;
await pool(ids, POOL_SIZE, async (id) => {
  const p = await fetchPokemon(id);
  for (const [key, { gen, maxId, transparentPreferred }] of Object.entries(KEYS)) {
    // Gate on this key's own maxId, not just TOTAL/the loop bound. This
    // was previously implicit (every key's genuine PokeAPI coverage
    // happened to stop exactly at its own maxId, so no id past that
    // range ever produced a URL) -- discovered broken by M11 Task c's
    // TOTAL bump to 721: PokeAPI's generation-v/black-white sprite data
    // unexpectedly ALSO resolves (non-null front_default) for ids past
    // 649, e.g. id 650 (Chespin, a genuinely Gen VI species that never
    // appeared in Black/White) -- verified live against
    // /pokemon/650.sprites.versions["generation-v"]["black-white"].
    // Without this gate, raising TOTAL for a later generation's new
    // sprite keys would silently smuggle spurious out-of-range entries
    // into every earlier key's file too. Explicit is now required.
    if (id > maxId) continue;
    const versionSprites = p.sprites?.versions?.[gen]?.[key];
    let url;
    if (transparentPreferred) {
      url = versionSprites?.front_transparent;
      if (!url && versionSprites?.front_default) {
        url = versionSprites.front_default;
        fallbackCounts[key]++;
        fallbackIds[key].push(id);
      }
    } else {
      url = versionSprites?.front_default;
    }
    if (url) out[key][String(id)] = url;
  }
  const defaultUrl = p.sprites?.front_default;
  if (defaultUrl) defaultSprites[String(id)] = defaultUrl;
  done++;
  process.stdout.write(`  sprites: ${done}/${TOTAL}\r`);
});
console.log();

for (const [key, count] of Object.entries(fallbackCounts)) {
  if (count > 0) {
    console.log(
      `NOTE ${key}: ${count} species fell back to opaque front_default (no front_transparent) -- ids: ${fallbackIds[key].join(", ")}`
    );
  } else {
    console.log(`NOTE ${key}: 0 species fell back to opaque front_default (front_transparent covers all)`);
  }
}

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
  writeOut(join(OUT, `${key}.json`), JSON.stringify(out[key]), DRY_RUN);
}
writeOut(join(OUT, "default.json"), JSON.stringify(defaultSprites), DRY_RUN);

console.log("Per-key coverage:");
for (const key of Object.keys(KEYS)) {
  console.log(`  ${key.padEnd(18)} ${Object.keys(out[key]).length}`);
}
console.log(`  ${"default".padEnd(18)} ${Object.keys(defaultSprites).length}`);
console.log("Seed complete.");

} catch (err) {
  handleSeedResult(err, DRY_RUN);
}
