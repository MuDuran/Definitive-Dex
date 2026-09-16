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
const REGISTRY_PATH = join(__dirname, "..", "src", "data", "forms", "registry.json");
const BASE = "https://pokeapi.co/api/v2";

// M18-4: cherrim-sunshine's Gen IV/V form sprites are undeclared by
// PokeAPI's /pokemon-form/cherrim-sunshine resource (see this fixture's own
// _description and docs/DATA-SOURCES.md's M18-4 paragraph) yet genuinely
// exist upstream. Applied as a POST-PASS below (after both form-variety
// fetch loops populate formOut/formDefault from live API data), never
// hand-edited into the JSON output files directly -- a re-seed without this
// fixture applied would otherwise silently drop these four entries. This
// path is read-only local JSON, so it adds no network dependency and
// leaves --dry-run untouched.
const SPRITE_EXCEPTIONS_PATH = join(__dirname, "fixtures", "sprite-exceptions-2026-09-15.json");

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

// --- Form (non-default variety) sprites (M16-A2 Job 1, fix round 1) ------
//
// Extends the species-id-keyed seeding above with a second, independent
// pass over PokeAPI's non-default *varieties* (pokemon ids > 10000),
// keyed by the variety's own PokeAPI slug (e.g. "venusaur-mega") rather
// than a national id, since a single species can own several varieties.
// Output: src/data/sprites/forms/<key>.json for the same four
// generation-scoped buckets as the species pass (x-y,
// omegaruby-alphasapphire, ultra-sun-ultra-moon, scarlet-violet, each
// `sprites.versions[gen][bucket].front_default`), plus
// src/data/sprites/forms/default.json (`sprites.front_default`, the
// modern default sprite). A bucket key is written only when that
// variety's URL is non-null for that bucket -- these are inherently
// sparse maps (e.g. a Kanto-only Mega has no scarlet-violet sprite).
//
// FIX ROUND 1 (2026-09-13): FORM_VARIETIES is no longer a hand-maintained
// table seeded from the M16-0 spike's own PokeAPI-vs-Showdown diff. That
// diff undercounted the Mega/Primal set by 6 rows -- it missed that
// Showdown's `meowsticmmega`/`meowsticfmega` keys (baseSpecies Meowstic)
// and the `magearna-original-mega`/`tatsugiri-{curly,droopy,stretchy}-
// mega` formes ARE real, num>0 Showdown entries; the kebab-case slug
// reconstruction used to cross-check them didn't match Showdown's actual
// key shape for those six. src/data/forms/registry.json (built and owned
// by the M16-A implementer) is now the single source of truth for which
// forms exist at all -- every OTHER implementer's form-derived dataset,
// this one included, DERIVES from it rather than re-deriving its own
// competing selection criteria. FORM_VARIETIES is therefore loaded
// directly from the registry's own (slug, pokemonId) pairs, read fresh
// on every seed run (no caching of the registry itself needed, it's a
// small already-local file). Confirmed registry shape as of the final
// fix-round-1 correction (2026-09-13, 195 rows): regional 58, partner 2,
// alternate 2, mega 97 (includes meowstic-male-mega, meowstic-female-mega,
// magearna-original-mega, tatsugiri-curly-mega, tatsugiri-droopy-mega,
// tatsugiri-stretchy-mega -- the 6 rows the original hand-maintained table
// wrongly excluded), primal 2, gigantamax 34. This file does not hardcode
// that count anywhere -- it is read from the registry every run, so a
// future registry correction needs no matching edit here.
// M16b-A (2026-09-14): widened to every existing species-level SpriteKey
// verified live to carry ANY non-null form (variety) art at all, for the
// Gen III-V formes the M16b-A registry rows added (Deoxys/Castform gen3,
// Rotom/Wormadam/origin-formes gen4, Darmanitan-zen/Therians/Kyurem/
// Basculin-blue-striped/etc. gen5) -- these formes existed years before x-y
// (the previously-oldest form-sprite bucket here) and PokeAPI does carry
// period-accurate art for them under sprites.versions[gen][key], confirmed
// live per key below. red-blue/yellow/gold/silver/crystal (gen-i/gen-ii)
// were checked too and correctly excluded: every M16b-A row's own
// introducedGen is >= 3, so a gen-i/ii sprite bucket can never have art for
// any of them (verified: zero non-null hits across a sample spanning every
// new row). brilliant-diamond-shining-pearl (gen-viii, BDSP) is an existing
// species-level SpriteKey not previously in FORM_KEYS at all -- also
// confirmed live to carry non-null form art for the Gen IV-and-earlier new
// rows (Deoxys/Castform/Wormadam), added here per the same rule.
const FORM_KEYS = {
  "ruby-sapphire": { gen: "generation-iii" },
  emerald: { gen: "generation-iii" },
  "firered-leafgreen": { gen: "generation-iii" },
  "diamond-pearl": { gen: "generation-iv" },
  platinum: { gen: "generation-iv" },
  "heartgold-soulsilver": { gen: "generation-iv" },
  "black-white": { gen: "generation-v" },
  "x-y": { gen: "generation-vi" },
  "omegaruby-alphasapphire": { gen: "generation-vi" },
  "ultra-sun-ultra-moon": { gen: "generation-vii" },
  "brilliant-diamond-shining-pearl": { gen: "generation-viii" },
  "scarlet-violet": { gen: "generation-ix" }
};

// Documented exception to "default.json covers every slug" -- zygarde-mega
// (pokemon id 10301) has a genuinely null top-level `sprites.front_default`
// on live PokeAPI (verified 2026-09-13 and re-verified at fix-round-1 time;
// its `sprites.other.home.front_default` IS populated, but that is a
// different field this task was never asked to read). Kept as an explicit,
// named allowlist (not a silent skip) so a future variety losing its
// front_default would still fail loudly instead of being swallowed by a
// bare "skip nulls" rule; verify-sprites.mjs re-checks this live on every
// online run so the allowlist can't go stale.
export const FORM_DEFAULT_MISSING = ["zygarde-mega"];

function loadFormVarietiesFromRegistry() {
  const registry = JSON.parse(readFileSync(REGISTRY_PATH, "utf8"));
  if (!Array.isArray(registry) || registry.length === 0) {
    throw new Error(`src/data/forms/registry.json is empty or not an array (got ${JSON.stringify(registry).slice(0, 80)})`);
  }
  return registry
    // M16b-A: a `formId` row (cherrim-sunshine) shares its pokemonId with an
    // EXISTING species entry (Cherrim, 421) rather than owning a distinct
    // PokeAPI pokemon of its own -- fetchPokemon(421) resolves to name
    // "cherrim", not the row's own slug, so the identity check below would
    // always fail for it. Its own distinct artwork (if any) lives on the
    // pokemon-FORM resource's own `sprites` field, a different endpoint this
    // variety-keyed pass does not walk -- excluded here, documented as an
    // open item (M16b-C/sprites follow-up) rather than silently mismapped.
    .filter((row) => !row.formId)
    .map((row) => {
      if (!row.slug || typeof row.pokemonId !== "number") {
        throw new Error(`registry row missing slug/pokemonId: ${JSON.stringify(row)}`);
      }
      return [row.slug, row.pokemonId];
    });
}

export const FORM_VARIETIES = loadFormVarietiesFromRegistry();

// Post-review fix (item 8, nit 6): a `formId` row (cherrim-sunshine) has no
// PokeAPI *pokemon* variety of its own, but the pokemon-FORM resource
// itself carries its OWN `sprites` object (same shape as a pokemon's:
// `.sprites.front_default` + `.sprites.versions[gen][key].front_default`),
// distinct from the pokemon it points at -- confirmed live 2026-09-14:
// GET /pokemon-form/cherrim-sunshine returns
// `sprites.front_default = ".../pokemon/421-sunshine.png"` (NOT
// ".../421.png", the base Cherrim sprite, and NOT a guess at a
// formId-as-filename pattern either -- this is the API's own authoritative
// URL for this form). Fetched via a SEPARATE endpoint/cache-key namespace
// from every other pass in this file (`pokemon-form-${slug}`, never
// colliding with fetchPokemon's bare `${id}.json`).
function loadFormIdVarietiesFromRegistry() {
  const registry = JSON.parse(readFileSync(REGISTRY_PATH, "utf8"));
  return registry.filter((row) => row.formId).map((row) => [row.slug, row.formId]);
}
export const FORM_ID_VARIETIES = loadFormIdVarietiesFromRegistry();

async function fetchPokemonForm(slug) {
  const file = join(CACHE_DIR, `pokemon-form-${slug}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  if (DRY_RUN) throw new DryRunNetworkNeeded(`${BASE}/pokemon-form/${slug}`);
  const res = await fetch(`${BASE}/pokemon-form/${slug}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} for pokemon-form/${slug}`);
  const data = await res.json();
  writeFileSync(file, JSON.stringify(data));
  return data;
}

mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, "forms"), { recursive: true });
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

// --- Form (non-default variety) sprites: fetch + write + sanity check -----
// Independent pass, keyed by slug (FORM_VARIETIES), reusing fetchPokemon's
// same on-disk cache (bare `${id}.json`, id > 10000 for every variety
// here so there is no collision with a national id's own cache entry).
const formOut = {};
for (const key of Object.keys(FORM_KEYS)) formOut[key] = {};
const formDefault = {};

let formsDone = 0;
for (const [slug, id] of FORM_VARIETIES) {
  const p = await fetchPokemon(id);
  if (p.name !== slug) {
    throw new Error(`FORM_VARIETIES mismatch: expected pokemon id ${id} to be slug "${slug}", got "${p.name}"`);
  }
  for (const [key, { gen }] of Object.entries(FORM_KEYS)) {
    const url = p.sprites?.versions?.[gen]?.[key]?.front_default;
    if (url) formOut[key][slug] = url;
  }
  const defaultUrl = p.sprites?.front_default;
  if (defaultUrl) {
    formDefault[slug] = defaultUrl;
  } else if (!FORM_DEFAULT_MISSING.includes(slug)) {
    throw new Error(
      `forms default: "${slug}" (id ${id}) has a null sprites.front_default and is NOT in FORM_DEFAULT_MISSING -- ` +
        `either PokeAPI now has real data for it (remove it from the allowlist) or this is a newly-discovered gap ` +
        `(add it to FORM_DEFAULT_MISSING with the same verification as zygarde-mega's comment above).`
    );
  }
  formsDone++;
  process.stdout.write(`  form sprites: ${formsDone}/${FORM_VARIETIES.length}\r`);
}
console.log();

// formId rows (item 8, nit 6): fetch each pokemon-form resource's OWN
// sprites, same field shape as the pass above.
let formIdDone = 0;
for (const [slug, formId] of FORM_ID_VARIETIES) {
  const f = await fetchPokemonForm(slug);
  if (f.id !== formId) {
    throw new Error(`FORM_ID_VARIETIES mismatch: expected pokemon-form id ${formId} for slug "${slug}", got ${f.id}`);
  }
  for (const [key, { gen }] of Object.entries(FORM_KEYS)) {
    const url = f.sprites?.versions?.[gen]?.[key]?.front_default;
    if (url) formOut[key][slug] = url;
  }
  const defaultUrl = f.sprites?.front_default;
  if (defaultUrl) {
    formDefault[slug] = defaultUrl;
  } else if (!FORM_DEFAULT_MISSING.includes(slug)) {
    throw new Error(
      `forms default: formId row "${slug}" (pokemon-form id ${formId}) has a null sprites.front_default and is NOT in FORM_DEFAULT_MISSING.`
    );
  }
  formIdDone++;
  process.stdout.write(`  formId sprites: ${formIdDone}/${FORM_ID_VARIETIES.length}\r`);
}
if (FORM_ID_VARIETIES.length > 0) console.log();

// Sanity: every FORM_DEFAULT_MISSING entry really is missing (an
// allowlist that silently stops matching reality would hide a
// regression rather than catch one).
for (const slug of FORM_DEFAULT_MISSING) {
  if (formDefault[slug]) {
    throw new Error(
      `FORM_DEFAULT_MISSING lists "${slug}" but it now HAS a front_default -- remove it from the allowlist and re-run.`
    );
  }
}

const expectedFormSlugs = new Set([...FORM_VARIETIES.map(([slug]) => slug), ...FORM_ID_VARIETIES.map(([slug]) => slug)]);
if (expectedFormSlugs.size !== FORM_VARIETIES.length + FORM_ID_VARIETIES.length) {
  throw new Error("FORM_VARIETIES/FORM_ID_VARIETIES has duplicate slugs");
}

// --- M18-4: apply the cited sprite-exceptions fixture (post-pass) --------
// Every row is a (slug, bucket, url) the live API pass above could never
// have produced (PokeAPI does not declare a sprite there), so this must
// run AFTER both form-variety loops and BEFORE the sanity/coverage checks
// below (which then validate the fixture's entries exactly like every
// other seeded URL: known slug, allowed host). Refuses to silently
// overwrite a real, API-declared URL with a stale exception -- if PokeAPI
// starts declaring one of these buckets for real, that is exactly the
// "retire the exception" case scripts/verify-sprites.mjs's online gate
// also checks for on every run.
{
  const fixture = JSON.parse(readFileSync(SPRITE_EXCEPTIONS_PATH, "utf8"));
  if (!Array.isArray(fixture.exceptions) || fixture.exceptions.length === 0) {
    throw new Error(`${SPRITE_EXCEPTIONS_PATH}: exceptions array is empty or missing`);
  }
  let applied = 0;
  for (const exc of fixture.exceptions) {
    const { slug, bucket, url } = exc;
    if (!FORM_KEYS[bucket]) {
      throw new Error(`sprite exception for "${slug}": bucket "${bucket}" is not a known FORM_KEYS bucket`);
    }
    if (!expectedFormSlugs.has(slug)) {
      throw new Error(`sprite exception for "${slug}": not a known form-registry slug (FORM_VARIETIES/FORM_ID_VARIETIES)`);
    }
    const existing = formOut[bucket][slug];
    if (existing !== undefined && existing !== url) {
      throw new Error(
        `sprite exception for "${slug}"/${bucket}: PokeAPI now declares a real sprite (${existing}) that conflicts with the ` +
          `exception URL (${url}) -- retire this exception in ${SPRITE_EXCEPTIONS_PATH} and re-run.`
      );
    }
    formOut[bucket][slug] = url;
    applied++;
  }
  console.log(`Applied ${applied} sprite exception(s) from ${SPRITE_EXCEPTIONS_PATH.split(/[\\/]/).pop()}`);
}

if (Object.keys(formDefault).length !== FORM_VARIETIES.length + FORM_ID_VARIETIES.length - FORM_DEFAULT_MISSING.length) {
  throw new Error(
    `forms/default.json: expected ${FORM_VARIETIES.length + FORM_ID_VARIETIES.length - FORM_DEFAULT_MISSING.length} entries ` +
      `(${FORM_VARIETIES.length + FORM_ID_VARIETIES.length} varieties minus ${FORM_DEFAULT_MISSING.length} documented exception(s)), ` +
      `got ${Object.keys(formDefault).length}`
  );
}
for (const [key, map] of Object.entries(formOut)) {
  for (const slug of Object.keys(map)) {
    if (!expectedFormSlugs.has(slug)) throw new Error(`forms/${key}: unexpected slug "${slug}" not in FORM_VARIETIES`);
  }
}
for (const [key, map] of Object.entries(formOut)) {
  for (const [slug, url] of Object.entries(map)) {
    if (!url) throw new Error(`forms/${key} "${slug}": empty URL`);
    const host = new URL(url).hostname;
    if (host !== ALLOWED_HOST) throw new Error(`forms/${key} "${slug}": unexpected host ${host} (url=${url})`);
  }
}
for (const [slug, url] of Object.entries(formDefault)) {
  const host = new URL(url).hostname;
  if (host !== ALLOWED_HOST) throw new Error(`forms/default "${slug}": unexpected host ${host} (url=${url})`);
}

for (const key of Object.keys(FORM_KEYS)) {
  writeOut(join(OUT, "forms", `${key}.json`), JSON.stringify(formOut[key]), DRY_RUN);
}
writeOut(join(OUT, "forms", "default.json"), JSON.stringify(formDefault), DRY_RUN);

console.log(`Form sprite coverage (of ${FORM_VARIETIES.length + FORM_ID_VARIETIES.length} registry-derived varieties, ${FORM_ID_VARIETIES.length} via formId):`);
for (const key of Object.keys(FORM_KEYS)) {
  console.log(`  forms/${key.padEnd(18)} ${Object.keys(formOut[key]).length}`);
}
console.log(`  forms/${"default".padEnd(18)} ${Object.keys(formDefault).length} (missing: ${FORM_DEFAULT_MISSING.join(", ") || "none"})`);

console.log("Seed complete.");

} catch (err) {
  handleSeedResult(err, DRY_RUN);
}
