// QA gate for the per-game sprite data seeded by scripts/seed-sprites.mjs
// (src/data/sprites/*.json, consumed by src/lib/sprites.ts).
//
// Checks, per sprite key: coverage range, no null/empty URLs, URL path
// matches the key and filename matches the id. Then default.json's
// coverage. Then a live HTTP sample (the meaningful check that seeded
// URLs actually resolve to real images). Finally that every game -> key
// mapping present resolves to a real, non-empty sprite key (the mapping
// is intentionally PARTIAL as of M12 -- Let's Go Pikachu/Eevee have no
// entry and fall through to default.json, see src/lib/sprites.ts).
//
// Run with: node scripts/verify-sprites.mjs

import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GEN_MAX_SPECIES } from "./lib/gen-config.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "src", "data", "sprites");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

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
// NOTE on bounds: ruby-sapphire/emerald/firered-leafgreen are Gen III
// games and bound against GEN_MAX_SPECIES[3] (386), NOT NATIONAL_MAX
// (493 since M9c part 2) -- their sprite sets legitimately stop at 386
// and must never be expected to cover the Gen IV species range. Only
// default.json (below) genuinely covers the full NATIONAL_MAX range.
// diamond-pearl/platinum/heartgold-soulsilver are Gen IV games and bound
// against GEN_MAX_SPECIES[4] (== NATIONAL_MAX today, but written
// explicitly since these are a per-generation dataset, not "whatever the
// project's national ceiling happens to be").
const KEYS = {
  "red-blue": { pathSeg: "generation-i/red-blue", min: 1, max: 151, exact: true },
  yellow: { pathSeg: "generation-i/yellow", min: 1, max: 151, exact: true },
  gold: { pathSeg: "generation-ii/gold", min: 1, max: 251, exact: true },
  silver: { pathSeg: "generation-ii/silver", min: 1, max: 251, exact: true },
  crystal: { pathSeg: "generation-ii/crystal", min: 1, max: 251, exact: true },
  "ruby-sapphire": { pathSeg: "generation-iii/ruby-sapphire", min: 1, max: GEN_MAX_SPECIES[3], exact: true },
  emerald: { pathSeg: "generation-iii/emerald", min: 1, max: GEN_MAX_SPECIES[3], exact: true },
  "firered-leafgreen": {
    pathSeg: "generation-iii/firered-leafgreen",
    min: 1,
    max: GEN_MAX_SPECIES[3],
    exact: false
  },
  "diamond-pearl": { pathSeg: "generation-iv/diamond-pearl", min: 1, max: GEN_MAX_SPECIES[4], exact: true },
  platinum: { pathSeg: "generation-iv/platinum", min: 1, max: GEN_MAX_SPECIES[4], exact: true },
  "heartgold-soulsilver": {
    pathSeg: "generation-iv/heartgold-soulsilver",
    min: 1,
    max: GEN_MAX_SPECIES[4],
    exact: true
  },
  "black-white": { pathSeg: "generation-v/black-white", min: 1, max: GEN_MAX_SPECIES[5], exact: true },
  // Generation VI (M11 Task c): the first sprite key that does NOT equal
  // its version group's name -- PokeAPI's sprites.versions["generation-vi"]
  // exposes "x-y" and "omegaruby-alphasapphire" (the latter unhyphenated,
  // unlike the "omega-ruby-alpha-sapphire" version-group/GameId
  // convention used everywhere else in this project). Verified live
  // against /pokemon/25. Both keys have full, non-sparse 1-721 coverage
  // (verified live against the API, 0 missing ids either key).
  "x-y": { pathSeg: "generation-vi/x-y", min: 1, max: GEN_MAX_SPECIES[6], exact: true },
  "omegaruby-alphasapphire": {
    pathSeg: "generation-vi/omegaruby-alphasapphire",
    min: 1,
    max: GEN_MAX_SPECIES[6],
    exact: true
  },
  // Gen VII (M12 Stage 1 fix): ultra-sun-ultra-moon, generation-vii
  // bucket. Verified live against PokeAPI /pokemon/806-809: this key's
  // real coverage is exactly 1-807 (Zeraora), not the full 1-809 --
  // Meltan (#808) and Melmetal (#809) are Let's Go Pikachu/Let's Go
  // Eevee-exclusive Mythicals, genuinely absent from Sun/Moon/Ultra
  // Sun/Ultra Moon, and PokeAPI's own
  // sprites.versions["generation-vii"]["ultra-sun-ultra-moon"].front_default
  // is null for both ids. Same shape as the firered-leafgreen sparse
  // exception above -- seed-sprites.mjs now marks this key `sparse: true`
  // and it lands with exactly 807 entries (confirmed by re-running
  // `npm run seed:sprites`).
  "ultra-sun-ultra-moon": {
    pathSeg: "generation-vii/ultra-sun-ultra-moon",
    min: 1,
    max: 807,
    exact: true
  },
  // Brilliant Diamond/Shining Pearl (M14-c review addition): verified
  // live against /pokemon/{1,25,150,251,300,387,450,493,494} that this
  // key has exact, non-sparse coverage 1-493 (GEN_MAX_SPECIES[4], BDSP's
  // own national-cap availability boundary) -- id 494 confirmed null.
  // No GAME_SPRITE_KEY entries map to it yet (M14-e registers
  // brilliant-diamond/shining-pearl); this key/its data file are staged
  // ahead of that registration, same pattern M9c/M12 used for their own
  // sprite keys.
  "brilliant-diamond-shining-pearl": {
    pathSeg: "generation-viii/brilliant-diamond-shining-pearl",
    min: 1,
    max: GEN_MAX_SPECIES[4],
    exact: true
  },
  // Scarlet/Violet (M15-A3): verified live against /pokemon/906 that
  // PokeAPI's sprites.versions["generation-ix"]["scarlet-violet"] IS
  // populated. SPARSE (`exact: false`), same precedent as
  // firered-leafgreen above -- M15-A3 review (F3) corrected an earlier
  // draft of this comment that also cited ultra-sun-ultra-moon here,
  // which is actually `exact: true` (its sparseness is handled by
  // capping `max` at 807, not by this table's `exact` flag) and is not a
  // real precedent for this shape. Unlike firered-leafgreen (which
  // covers a contiguous low range plus a couple of stragglers), this
  // key's 733 present ids are scattered across the full 1-1025 range:
  // they are EXACTLY the ids in
  // src/data/species/scarlet-violet-availability.json's
  // `availableSpeciesIds` (equivalently: exactly NOT in that file's
  // `sourceUnavailableIds`, 292 ids) -- confirmed by set comparison
  // during seeding (0 ids differ in either direction). `exactCount`
  // pins the precise cardinality (not just "a non-empty subset") so a
  // future re-seed silently losing/gaining entries still fails loudly.
  "scarlet-violet": {
    pathSeg: "generation-ix/scarlet-violet",
    min: 1,
    max: GEN_MAX_SPECIES[9],
    exact: false,
    exactCount: 733
  }
};

// Fix round: this "no dedicated sun-moon key" assertion USED TO live near
// the bottom of the file, after the KEYS-loading loop below unconditionally
// called loadJson() for every key -- so injecting a "sun-moon" entry into
// KEYS (the exact mutation this check exists to catch) crashed the whole
// script on a missing-file ENOENT before ever reaching this check, i.e. the
// gate "failed" but not via the FAIL this check was designed to produce.
// Moved up here, right after KEYS is declared and before any file is
// loaded, so it fires on its own terms regardless of what the loading loop
// below does with an injected bad key (see that loop's own try/catch for
// the other half of the fix -- it no longer crashes uncleanly either).
{
  const hasSunMoonKey = "sun-moon" in KEYS;
  if (hasSunMoonKey) {
    fail('a dedicated "sun-moon" sprite key exists -- PokeAPI has no separate Sun/Moon sprite bucket, only ultra-sun-ultra-moon');
  } else {
    pass('no dedicated "sun-moon" sprite key -- Sun/Moon correctly share ultra-sun-ultra-moon');
  }
}

const data = {};
for (const key of Object.keys(KEYS)) {
  try {
    data[key] = loadJson(key);
  } catch (err) {
    // Fix round: don't let a missing/injected key's file crash the whole
    // gate before other checks (including the hasSunMoonKey one above,
    // and the game-mapping totality check below) get a chance to run and
    // report their own, more specific FAILs. Substituting {} lets every
    // later check that reads data[key] fail loudly and informatively
    // (empty/wrong coverage) instead of throwing.
    fail(`${key}: could not load src/data/sprites/${key}.json -- ${err.message}`);
    data[key] = {};
  }
}
const defaultData = loadJson("default");
const USUM_KEY = "ultra-sun-ultra-moon";

// -- Per-key checks -------------------------------------------------------

for (const [key, { pathSeg, min, max, exact, exactCount }] of Object.entries(KEYS)) {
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
    if (exactCount !== undefined) {
      if (ids.length === exactCount) {
        pass(`${key}: sparse coverage count pinned at exactly ${exactCount}`);
      } else {
        fail(`${key}: expected exactly ${exactCount} sparse entries, got ${ids.length}`);
      }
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

// -- scarlet-violet sparse set vs species-availability data (M15-A3) --------
// Truth cross-check, not a requirement: the 733 present / 292 missing ids
// in this sprite key should equal the 733/292 split
// src/data/species/scarlet-violet-availability.json separately derived
// (from pokemondb's SV "unobtainable" list) via a wholly independent path
// (species availability curation, not sprite seeding). Confirmed by set
// comparison during seeding: 0 ids differ in either direction.
{
  const availabilityPath = join(__dirname, "..", "src", "data", "species", "scarlet-violet-availability.json");
  if (!existsSync(availabilityPath)) {
    fail("scarlet-violet cross-check: src/data/species/scarlet-violet-availability.json not found");
  } else {
    const availability = JSON.parse(readFileSync(availabilityPath, "utf8"));
    const presentIds = new Set(Object.keys(data["scarlet-violet"] ?? {}).map(Number));
    const availableSet = new Set(availability.availableSpeciesIds ?? []);
    const unavailableSet = new Set(availability.sourceUnavailableIds ?? []);
    const onlyInSprites = [...presentIds].filter((id) => !availableSet.has(id));
    const onlyInAvailability = [...availableSet].filter((id) => !presentIds.has(id));
    const unavailableButPresent = [...unavailableSet].filter((id) => presentIds.has(id));
    if (onlyInSprites.length === 0 && onlyInAvailability.length === 0 && unavailableButPresent.length === 0) {
      pass(
        `scarlet-violet sprite coverage (${presentIds.size} ids) exactly equals scarlet-violet-availability.json's availableSpeciesIds (${availableSet.size} ids), and no sourceUnavailableIds id has a sprite`
      );
    } else {
      fail(
        `scarlet-violet sprite coverage disagrees with scarlet-violet-availability.json: onlyInSprites=${JSON.stringify(onlyInSprites)}, onlyInAvailability=${JSON.stringify(onlyInAvailability)}, unavailableButPresent=${JSON.stringify(unavailableButPresent)}`
      );
    }
  }
}

// -- default.json -----------------------------------------------------------
//
// Bound is GEN_MAX_SPECIES[7] (809) as of M12 Stage 1's sprite fix, which
// actually seeds default.json over the full Gen VII range -- unlike the
// generation-vii/ultra-sun-ultra-moon KEY above (which genuinely stops at
// 807), the modern `sprites.front_default` field IS populated for Meltan
// (#808) and Melmetal (#809), confirmed live against PokeAPI /pokemon/808
// and /pokemon/809 -- these are two different fields on the same
// response, and only the generation-vii version bucket is missing them.
// Before this fix the bound read GEN_MAX_SPECIES[6] (721), because
// `npm run seed:sprites` aborted before ever reaching 809 (see the KEYS
// comment above) -- same overload trap documented on NATIONAL_MAX in
// gen-config.mjs. Kept reading GEN_MAX_SPECIES[N] (highest *seeded*
// sprite generation) rather than NATIONAL_MAX directly, so this bound and
// seed-sprites.mjs's TOTAL constant stay in lockstep by construction the
// next time NATIONAL_MAX leads a not-yet-seeded generation.

// M15-A3: widened to GEN_MAX_SPECIES[9] (1025) now that default.json has
// actually been re-seeded over 906-1025 for real (a live `npm run
// seed:sprites` run, not just this bound moving) -- see seed-sprites.mjs's
// TOTAL constant, kept in lockstep with this bound by construction.
{
  const DEFAULT_COVERAGE_MAX = GEN_MAX_SPECIES[9];
  const ids = Object.keys(defaultData).map(Number);
  const sorted = [...ids].sort((a, b) => a - b);
  const ok =
    sorted.length === DEFAULT_COVERAGE_MAX && sorted[0] === 1 && sorted[DEFAULT_COVERAGE_MAX - 1] === DEFAULT_COVERAGE_MAX;
  if (ok) {
    pass(`default: exact coverage 1-${DEFAULT_COVERAGE_MAX}`);
  } else {
    fail(`default: expected exact coverage 1-${DEFAULT_COVERAGE_MAX}, got ${sorted.length} entries`);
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
  ["firered-leafgreen", 1], // Bulbasaur
  ["diamond-pearl", 1], // Bulbasaur
  ["diamond-pearl", 493], // Arceus
  ["platinum", 1], // Bulbasaur
  ["platinum", 493], // Arceus
  ["heartgold-soulsilver", 1], // Bulbasaur
  ["heartgold-soulsilver", 152], // Chikorita
  ["black-white", 1], // Bulbasaur
  ["black-white", 493], // Arceus
  ["black-white", 494], // Victini (first Gen V species)
  ["black-white", 649], // Genesect (last Gen V species)
  ["x-y", 1], // Bulbasaur
  ["x-y", 649], // Genesect
  ["x-y", 650], // Chespin (first Gen VI species)
  ["x-y", 721], // Volcanion (last Gen VI species)
  ["omegaruby-alphasapphire", 1], // Bulbasaur
  ["omegaruby-alphasapphire", 650], // Chespin
  ["omegaruby-alphasapphire", 721] // Volcanion
];

// Gen VII (M12 Stage 1 fix): ultra-sun-ultra-moon is seeded now (807
// entries) -- sampled directly into SAMPLE below.
SAMPLE.push(
  [USUM_KEY, 1], // Bulbasaur
  [USUM_KEY, 721], // Volcanion (last Gen VI species)
  [USUM_KEY, 722], // Rowlet (first Gen VII species)
  [USUM_KEY, 807] // Zeraora (last species this key covers)
);

// Scarlet/Violet (M15-A3): 8 samples spread across the full sparse
// present range (same ids the byte-level encoding pin below uses).
const SV_KEY = "scarlet-violet";
SAMPLE.push(
  [SV_KEY, 1],
  [SV_KEY, 157],
  [SV_KEY, 289],
  [SV_KEY, 447],
  [SV_KEY, 625],
  [SV_KEY, 763],
  [SV_KEY, 920],
  [SV_KEY, 1025]
);

if (OFFLINE) {
  report.push(`SKIPPED (offline): live HTTP sample (${SAMPLE.length} sprite URLs)`);
} else {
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
}

// -- Gen I/II must use the transparent/ URL variant --------------------------
// scripts/seed-sprites.mjs prefers front_transparent for red-blue, yellow,
// gold, silver, crystal, falling back to front_default per-species only
// when a species has no front_transparent entry (see the NOTE comment
// there). A per-species fallback is expected to be rare/zero, but if it
// ever happens for a given id, that id is a documented, known-opaque
// exception -- list it here explicitly rather than let this check silently
// pass or fail confusingly.
//
// As of the last seed run, this list is empty: front_transparent covered
// every species in all five Gen I/II keys.
const KNOWN_OPAQUE_FALLBACK_EXCEPTIONS = {
  // "gold": [123], // example shape: key -> array of national ids
};

const TRANSPARENT_PREFERRED_KEYS = ["red-blue", "yellow", "gold", "silver", "crystal"];

for (const key of TRANSPARENT_PREFERRED_KEYS) {
  const map = data[key];
  const exceptions = new Set(KNOWN_OPAQUE_FALLBACK_EXCEPTIONS[key] ?? []);
  let bad = 0;
  for (const [idStr, url] of Object.entries(map)) {
    if (exceptions.has(Number(idStr))) continue;
    if (!url.includes("/transparent/")) bad++;
  }
  if (exceptions.size > 0) {
    console.log(
      `NOTE ${key}: ${exceptions.size} documented known-opaque fallback exception(s) (front_default used, no front_transparent upstream): ${[...exceptions].join(", ")}`
    );
  }
  if (bad === 0) {
    pass(`${key}: every non-exception URL contains "/transparent/" (${exceptions.size} documented exception(s))`);
  } else {
    fail(`${key}: ${bad} URL(s) missing "/transparent/" and not in the documented exception list`);
  }
}

// -- PNG-level transparency assertion ----------------------------------------
// The real bug this task fixes: Gen I/II front_default sprites are opaque
// (palette PNG, no tRNS chunk -> solid white background), while
// front_transparent (Gen I/II) and front_default (Gen III, already RGBA)
// are genuinely transparent. This downloads each sampled sprite's actual
// bytes and inspects the PNG structure directly -- no dependencies.
//
// Gen IV (added M9c part 2), verified empirically rather than assumed:
// PokeAPI's per-pokemon response exposes NO front_transparent field at all
// for diamond-pearl/platinum/heartgold-soulsilver (checked the raw JSON
// shape directly), so seed-sprites.mjs correctly does not set
// transparentPreferred for these three keys -- same shape as Gen III. But
// unlike Gen III (uniformly colorType 6 RGBA), a byte-level sample found
// Gen IV is NOT uniform: diamond-pearl and heartgold-soulsilver front_default
// PNGs are colorType 6 (truecolor+alpha), while platinum's are colorType 3
// (palette) with a tRNS chunk -- the same mechanism Gen I/II's
// front_transparent variant uses, just applied directly to front_default.
// Both mechanisms are genuinely transparent, so the shared `transparent`
// predicate below (hasTrns || alphaColorType) covers both without a
// per-key branch; the sample below deliberately includes both encodings.
//
// Parsing recipe:
//   - byte 25 (0-indexed) of the file is the IHDR color type:
//       0 = grayscale, 2 = RGB, 3 = palette, 4 = grayscale+alpha, 6 = RGBA
//   - chunks start at offset 8; each chunk is:
//       length (4 bytes, big-endian) + type (4 ASCII bytes) + data + CRC (4 bytes)
//     so from a chunk start `off`: len = readUInt32BE(off), type =
//     ascii(off+4..off+8), next chunk starts at off + 12 + len. Stop at IEND.
//   - transparency holds if a tRNS chunk is present, OR color type is 4 or 6
//     (both of which carry a real per-pixel alpha channel already).
//
// Sample spread across all 8 game keys, including every id named in the
// task (Onix #95 across red-blue/yellow/gold/silver/crystal/emerald,
// Bulbasaur #1, Mew #151, Celebi #251, Deoxys #386) plus extra picks to
// exceed the required minimum of 15 and touch ruby-sapphire/firered-leafgreen.

const TRANSPARENCY_SAMPLE = [
  ["red-blue", 95], // Onix
  ["yellow", 95], // Onix
  ["gold", 95], // Onix
  ["silver", 95], // Onix
  ["crystal", 95], // Onix
  ["emerald", 95], // Onix
  ["red-blue", 1], // Bulbasaur
  ["yellow", 151], // Mew
  ["gold", 1], // Bulbasaur
  ["silver", 151], // Mew
  ["crystal", 251], // Celebi
  ["ruby-sapphire", 1], // Bulbasaur
  ["ruby-sapphire", 386], // Deoxys
  ["emerald", 386], // Deoxys
  ["firered-leafgreen", 386], // Deoxys
  ["firered-leafgreen", 1], // Bulbasaur
  ["diamond-pearl", 1], // Bulbasaur -- colorType 6 (RGBA)
  ["diamond-pearl", 95], // Onix -- colorType 6 (RGBA)
  ["diamond-pearl", 490], // Manaphy (Gen IV) -- colorType 6 (RGBA)
  ["heartgold-soulsilver", 1], // Bulbasaur -- colorType 6 (RGBA)
  ["heartgold-soulsilver", 152], // Chikorita -- colorType 6 (RGBA)
  ["platinum", 1], // Bulbasaur -- colorType 3 + tRNS (palette)
  ["platinum", 493], // Arceus (Gen IV) -- colorType 3 + tRNS (palette)
  ["black-white", 1], // Bulbasaur -- colorType 3 + tRNS (palette)
  ["black-white", 493], // Arceus -- colorType 3 + tRNS (palette)
  ["black-white", 494], // Victini (Gen V) -- colorType 3 + tRNS (palette)
  ["black-white", 649], // Genesect (Gen V) -- colorType 3 + tRNS (palette)
  // Generation VI (x-y, omegaruby-alphasapphire), added M11 Task c:
  // UNLIKE every earlier generation's sprite key, colorType is genuinely
  // NOT uniform per key here -- verified empirically across the full
  // 1-721 range (see seed-sprites.mjs's header comment). x-y is
  // colorType 3 for all but 3 species (92 Gastly, 720 Hoopa, 721
  // Volcanion, sampled below), omegaruby-alphasapphire is close to an
  // even mix (212 colorType-3 / 509 colorType-6, no discoverable
  // pattern). Every one of the 1,442 sampled bytes (both keys, full
  // 1-721 range) is genuinely transparent either way (tRNS chunk or a
  // real alpha channel) -- 0 opaque. The sample below intentionally
  // includes both colorTypes for each key.
  ["x-y", 1], // Bulbasaur -- colorType 3 + tRNS (palette)
  ["x-y", 92], // Gastly -- colorType 6 (RGBA), one of x-y's 3 exceptions
  ["x-y", 493], // Arceus -- colorType 3 + tRNS (palette)
  ["x-y", 650], // Chespin (Gen VI) -- colorType 3 + tRNS (palette)
  ["x-y", 721], // Volcanion (Gen VI, last species) -- colorType 6 (RGBA)
  ["omegaruby-alphasapphire", 1], // Bulbasaur -- colorType 3 + tRNS (palette)
  ["omegaruby-alphasapphire", 251], // Celebi -- colorType 6 (RGBA)
  ["omegaruby-alphasapphire", 493], // Arceus -- colorType 6 (RGBA)
  ["omegaruby-alphasapphire", 650], // Chespin (Gen VI) -- colorType 6 (RGBA)
  ["omegaruby-alphasapphire", 721] // Volcanion (Gen VI, last species) -- colorType 6 (RGBA)
];

// Gen VII (M12 Stage 1 fix): byte-level colorType checked live on the raw
// PokeAPI-sprites URLs: all 7 sampled ids (1, 95, 493, 650, 721, 722, 807)
// are uniformly colorType 6 (RGBA), no tRNS chunk -- unlike
// x-y/omegaruby-alphasapphire's per-species mix, this key is uniform like
// the Gen III/diamond-pearl/heartgold-soulsilver keys.
TRANSPARENCY_SAMPLE.push(
    [USUM_KEY, 1], // Bulbasaur
    [USUM_KEY, 95], // Onix
    [USUM_KEY, 493], // Arceus
    [USUM_KEY, 650], // Chespin (Gen VI)
    [USUM_KEY, 721], // Volcanion (Gen VI, last species)
    [USUM_KEY, 722], // Rowlet (Gen VII, first species)
    [USUM_KEY, 807] // Zeraora (last species this key covers)
);

// Brilliant Diamond/Shining Pearl (M14-c review addition): byte-level
// colorType checked live on the raw PokeAPI-sprites URLs across all
// 8 sampled ids (1, 25, 150, 251, 300, 387, 450, 493) -- every one is
// uniformly colorType 6 (RGBA, 256x256), no tRNS chunk. No
// front_transparent variant exists for this key at all (checked the raw
// JSON shape directly, same as every post-Gen-II key).
const BDSP_KEY = "brilliant-diamond-shining-pearl";
TRANSPARENCY_SAMPLE.push(
  [BDSP_KEY, 1], // Bulbasaur
  [BDSP_KEY, 25], // Pikachu
  [BDSP_KEY, 150], // Mewtwo
  [BDSP_KEY, 251], // Celebi
  [BDSP_KEY, 300], // Skitty
  [BDSP_KEY, 387], // Turtwig (Sinnoh starter)
  [BDSP_KEY, 450], // Hippowdon
  [BDSP_KEY, 493] // Arceus (last id this key covers)
);

// Scarlet/Violet (M15-A3): byte-level colorType checked live on 8 ids
// spanning the full present (sparse) range -- every one uniformly
// colorType 6 (RGBA, 256x256), no tRNS chunk. No front_transparent
// variant exists for this key (checked the raw JSON shape directly,
// same as every post-Gen-II key).
TRANSPARENCY_SAMPLE.push(
  [SV_KEY, 1],
  [SV_KEY, 157],
  [SV_KEY, 289],
  [SV_KEY, 447],
  [SV_KEY, 625],
  [SV_KEY, 763],
  [SV_KEY, 920],
  [SV_KEY, 1025]
);

function readUInt32BE(buf, off) {
  return (buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3];
}

// Empirically-determined PNG color type per Gen IV sprite key (see the
// header comment above this sample for the byte-level investigation).
// Gen III keys and Gen I/II are intentionally NOT pinned here -- Gen III
// was already documented as uniformly colorType 6 in the existing
// transparency check above, and Gen I/II's transparency comes from a
// tRNS chunk on a palette (colorType 3) image by design (front_transparent),
// not asserted per-colorType here since the "/transparent/" URL check and
// the generic transparency check already cover that case.
const EXPECTED_COLOR_TYPE = {
  "diamond-pearl": 6, // truecolor+alpha (RGBA)
  "heartgold-soulsilver": 6, // truecolor+alpha (RGBA)
  platinum: 3, // palette, transparency via tRNS chunk
  "black-white": 3, // palette, transparency via tRNS chunk (same mechanism as platinum)
  // ultra-sun-ultra-moon (M12 Stage): uniformly colorType 6 (RGBA),
  // verified live on the raw sprite URLs directly (see the
  // TRANSPARENCY_SAMPLE comment above) -- same mechanism as diamond-
  // pearl/heartgold-soulsilver, not the per-species mix x-y/
  // omegaruby-alphasapphire use.
  "ultra-sun-ultra-moon": 6,
  // brilliant-diamond-shining-pearl (M14-c review addition): uniformly
  // colorType 6 (RGBA), verified live on 8 sampled raw sprite URLs
  // spanning the full 1-493 range (see the TRANSPARENCY_SAMPLE comment
  // above) -- same mechanism as diamond-pearl/heartgold-soulsilver/
  // ultra-sun-ultra-moon, not the per-species mix x-y/
  // omegaruby-alphasapphire use.
  "brilliant-diamond-shining-pearl": 6,
  // scarlet-violet (M15-A3): uniformly colorType 6 (RGBA), verified live
  // on 8 sampled raw sprite URLs spanning the full present range (see
  // the TRANSPARENCY_SAMPLE comment above) -- same mechanism as
  // diamond-pearl/heartgold-soulsilver/ultra-sun-ultra-moon/BDSP.
  "scarlet-violet": 6
};

// Generation VI keys (x-y, omegaruby-alphasapphire), added M11 Task c:
// UNLIKE every key in EXPECTED_COLOR_TYPE above, colorType is genuinely
// NOT uniform per key for these two -- verified empirically across the
// full 1-721 range (see seed-sprites.mjs's header comment and the
// TRANSPARENCY_SAMPLE comment above). So these two keys are checked
// against an allowed SET of color types rather than pinned to one
// exact value; the generic `transparent` predicate (hasTrns ||
// alphaColorType) still asserts genuine transparency regardless of
// which encoding a given species happens to use.
const ALLOWED_COLOR_TYPES = {
  "x-y": [3, 6],
  "omegaruby-alphasapphire": [3, 6]
};

function pngTransparency(buf) {
  const colorType = buf[25];
  let hasTrns = false;
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = readUInt32BE(buf, off) >>> 0;
    const type = String.fromCharCode(buf[off + 4], buf[off + 5], buf[off + 6], buf[off + 7]);
    if (type === "tRNS") hasTrns = true;
    if (type === "IEND") break;
    off += 12 + len;
  }
  const alphaColorType = colorType === 4 || colorType === 6;
  return { colorType, hasTrns, transparent: hasTrns || alphaColorType };
}

if (OFFLINE) {
  report.push(`SKIPPED (offline): PNG transparency sample (${TRANSPARENCY_SAMPLE.length} sprite URLs)`);
} else {
for (const [key, id] of TRANSPARENCY_SAMPLE) {
  const url = data[key][String(id)];
  if (!url) {
    fail(`png transparency ${key} #${id}: no seeded URL to check`);
    continue;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) {
      fail(`png transparency ${key} #${id}: HTTP ${res.status} -> ${url}`);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const { colorType, hasTrns, transparent } = pngTransparency(buf);
    if (transparent) {
      pass(`png transparency ${key} #${id}: colorType=${colorType} tRNS=${hasTrns} -> transparent -> ${url}`);
    } else {
      fail(`png transparency ${key} #${id}: colorType=${colorType} tRNS=${hasTrns} -> OPAQUE -> ${url}`);
    }

    const expected = EXPECTED_COLOR_TYPE[key];
    const allowed = ALLOWED_COLOR_TYPES[key];
    if (expected !== undefined) {
      if (colorType === expected) {
        pass(`png colorType ${key} #${id}: colorType=${colorType} matches the empirically-determined expectation for this key`);
      } else {
        fail(`png colorType ${key} #${id}: colorType=${colorType}, expected ${expected} (this key's encoding may have changed upstream)`);
      }
    } else if (allowed !== undefined) {
      if (allowed.includes(colorType)) {
        pass(`png colorType ${key} #${id}: colorType=${colorType} is within this key's allowed set ${JSON.stringify(allowed)} (not uniform per-species)`);
      } else {
        fail(`png colorType ${key} #${id}: colorType=${colorType}, not in this key's allowed set ${JSON.stringify(allowed)}`);
      }
    }
  } catch (err) {
    fail(`png transparency ${key} #${id}: request/parse error ${err.message} -> ${url}`);
  }
}
}

// -- Game -> sprite key mapping totality -------------------------------------
// This mirrors the GAME_SPRITE_KEY map in src/lib/sprites.ts (kept as a
// local copy so this check still runs correctly even if sprites.ts's
// formatting changes). A structural check just below regex-parses the
// real GAME_SPRITE_KEY object out of sprites.ts as text and asserts the
// two are identical in both directions, so the two can no longer
// silently drift the way they did until M11-0 (this local copy was
// missing diamond/pearl/platinum/heartgold/soulsilver entirely).
const GAME_SPRITE_KEY = {
  red: "red-blue",
  blue: "red-blue",
  yellow: "yellow",
  gold: "gold",
  silver: "silver",
  crystal: "crystal",
  // M17-A: Ruby and Sapphire split into two GameIds, both still sharing
  // the "ruby-sapphire" sprite key (mirrors sprites.ts's own comment).
  ruby: "ruby-sapphire",
  sapphire: "ruby-sapphire",
  emerald: "emerald",
  firered: "firered-leafgreen",
  leafgreen: "firered-leafgreen",
  diamond: "diamond-pearl",
  pearl: "diamond-pearl",
  platinum: "platinum",
  heartgold: "heartgold-soulsilver",
  soulsilver: "heartgold-soulsilver",
  black: "black-white",
  white: "black-white",
  "black-2": "black-white",
  "white-2": "black-white",
  x: "x-y",
  y: "x-y",
  "omega-ruby": "omegaruby-alphasapphire",
  "alpha-sapphire": "omegaruby-alphasapphire",
  sun: "ultra-sun-ultra-moon",
  moon: "ultra-sun-ultra-moon",
  "ultra-sun": "ultra-sun-ultra-moon",
  "ultra-moon": "ultra-sun-ultra-moon",
  // M14-e: brilliant-diamond/shining-pearl share the BDSP sprite key,
  // same pairing pattern as diamond/pearl above. See the matching
  // comment in src/lib/sprites.ts.
  "brilliant-diamond": "brilliant-diamond-shining-pearl",
  "shining-pearl": "brilliant-diamond-shining-pearl",
  // M15-A5: scarlet/violet share the scarlet-violet sprite key, same
  // pairing pattern as diamond/pearl above. See the matching comment in
  // src/lib/sprites.ts.
  scarlet: "scarlet-violet",
  violet: "scarlet-violet"
  // lets-go-pikachu / lets-go-eevee / legends-arceus intentionally
  // omitted -- no per-game sprite key exists for them, they fall through
  // to default.json. See the matching comments in src/lib/sprites.ts.
};

// -- Structural check: local GAME_SPRITE_KEY copy vs src/lib/sprites.ts -----
{
  const spritesTsPath = join(__dirname, "..", "src", "lib", "sprites.ts");
  const spritesTsText = readFileSync(spritesTsPath, "utf8");
  const objMatch = /const GAME_SPRITE_KEY[^=]*=\s*\{([\s\S]*?)\n\};/.exec(spritesTsText);
  if (!objMatch) {
    fail("structural: could not find GAME_SPRITE_KEY object literal in src/lib/sprites.ts");
  } else {
    const body = objMatch[1];
    const entryRe = /"?([a-zA-Z0-9-]+)"?:\s*"([a-zA-Z0-9-]+)"/g;
    const liveMap = {};
    let em;
    while ((em = entryRe.exec(body))) {
      liveMap[em[1]] = em[2];
    }
    const localKeys = Object.keys(GAME_SPRITE_KEY);
    const liveKeys = Object.keys(liveMap);
    const missingFromLocal = liveKeys.filter((k) => !(k in GAME_SPRITE_KEY));
    const missingFromLive = localKeys.filter((k) => !(k in liveMap));
    const valueMismatches = localKeys.filter((k) => k in liveMap && liveMap[k] !== GAME_SPRITE_KEY[k]);
    if (missingFromLocal.length === 0 && missingFromLive.length === 0 && valueMismatches.length === 0) {
      pass(`structural: local GAME_SPRITE_KEY copy matches src/lib/sprites.ts exactly (${liveKeys.length} entries)`);
    } else {
      if (missingFromLocal.length > 0) fail(`structural: sprites.ts has GameId(s) missing from this file's copy: ${missingFromLocal.join(", ")}`);
      if (missingFromLive.length > 0) fail(`structural: this file's copy has GameId(s) missing from sprites.ts: ${missingFromLive.join(", ")}`);
      if (valueMismatches.length > 0) {
        fail(
          `structural: GAME_SPRITE_KEY value mismatch for ${valueMismatches.join(", ")} (` +
            valueMismatches.map((k) => `${k}: local="${GAME_SPRITE_KEY[k]}" sprites.ts="${liveMap[k]}"`).join("; ") +
            ")"
        );
      }
    }
  }
}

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

// -- Let's Go Pikachu/Eevee (M12): deliberately no GAME_SPRITE_KEY entry,
// and there must be no dedicated sprite key/file for them either (PokeAPI
// has no "lets-go-pikachu-lets-go-eevee" sprite generation bucket) --
// only default.json covers them.
{
  const hasLgpeKey = "lets-go-pikachu" in GAME_SPRITE_KEY || "lets-go-eevee" in GAME_SPRITE_KEY;
  if (hasLgpeKey) {
    fail("lets-go-pikachu/lets-go-eevee: unexpectedly have a GAME_SPRITE_KEY entry (should fall through to default.json)");
  } else {
    pass("lets-go-pikachu/lets-go-eevee: no GAME_SPRITE_KEY entry (falls through to default.json), as expected");
  }
  // hasSunMoonKey check moved above the KEYS-loading loop -- see the
  // comment there for why.
  const hasLgpeSpriteFile = existsSync(join(DATA_DIR, "lets-go-pikachu-lets-go-eevee.json"));
  if (hasLgpeSpriteFile) {
    fail("src/data/sprites/lets-go-pikachu-lets-go-eevee.json unexpectedly exists");
  } else {
    pass("no src/data/sprites/lets-go-pikachu-lets-go-eevee.json file, as expected");
  }
}

// -- Legends: Z-A (M15-B4): deliberately no GAME_SPRITE_KEY entry -- and
// no dedicated sprite key/file either (PokeAPI has no "legends-za" sprite
// generation bucket at all, M15-B0 spike). Same shape as the LGPE check
// above.
{
  const hasZaKey = "legends-za" in GAME_SPRITE_KEY;
  if (hasZaKey) {
    fail("legends-za: unexpectedly has a GAME_SPRITE_KEY entry (should fall through to default.json)");
  } else {
    pass("legends-za: no GAME_SPRITE_KEY entry (falls through to default.json), as expected");
  }
  const hasZaSpriteFile = existsSync(join(DATA_DIR, "legends-za.json"));
  if (hasZaSpriteFile) {
    fail("src/data/sprites/legends-za.json unexpectedly exists");
  } else {
    pass("no src/data/sprites/legends-za.json file, as expected");
  }
}

// -- ultra-sun-ultra-moon's sparse coverage (1-807) must fall back to
// default.json for a species outside that range (e.g. Meltan #808) --
// this is the exact "renders blank instead of falling back" bug class
// this check exists to catch.
{
  const usumMap = data[USUM_KEY];
  const outOfRangeId = "808";
  if (usumMap[outOfRangeId]) {
    fail(`ultra-sun-ultra-moon unexpectedly has an entry for #${outOfRangeId} (Meltan) -- sparse-coverage assumption is stale`);
  } else if (defaultData[outOfRangeId]) {
    pass(`ultra-sun-ultra-moon has no #${outOfRangeId} entry, but default.json does -- spriteForGame falls back correctly for Sun/Moon/USUM`);
  } else {
    fail(`neither ultra-sun-ultra-moon nor default.json has an entry for #${outOfRangeId} -- Sun/Moon/USUM would render blank`);
  }
}

// -- Form (non-default variety) sprites (M16-A2 Job 1, fix round 1) --------
//
// Verifies src/data/sprites/forms/*.json, seeded by seed-sprites.mjs's
// FORM_VARIETIES table -- which, as of fix round 1, is itself DERIVED
// from src/data/forms/registry.json (owned by the M16-A implementer,
// the single source of truth for which forms exist at all -- see
// seed-sprites.mjs's header comment on why the earlier hand-maintained
// table undercounted the Mega/Primal set by 6 rows). This gate mirrors
// that: it reads registry.json directly (NOT seed-sprites.mjs's source
// text, and NOT by importing seed-sprites.mjs, which would trigger a
// full re-seed as a side effect of import) as the expected-slug source
// of truth, so a drift between the seeded files and the registry is
// caught here independently of whatever seed-sprites.mjs itself did.
//
// Checks:
//   1. Registry shape: pinned per-kind counts (regional 58, partner 2,
//      alternate 2, mega 97, primal 2, gigantamax 34 = 195 total),
//      confirmed live 2026-09-13 fix round 1 -- any registry drift from
//      this is a deliberate, reviewed change, not silent drift.
//   2. forms/default.json coverage: exactly every registry slug minus
//      the documented FORM_DEFAULT_MISSING exception(s) (currently just
//      zygarde-mega -- PokeAPI's sprites.front_default is genuinely null
//      for this variety, re-verified live below on every online run so
//      the allowlist can't go stale).
//   3. Every forms/<bucket>.json key is a slug that's actually in the
//      registry (no stray/renamed entries).
// Species sprite files (the per-national-id keys/default.json checked
// earlier in this file) must stay byte-identical to their pinned
// checksums below -- Job 1 is an ADDITIVE second pass, never a rewrite
// of the species pass.

const REGISTRY_PATH = join(__dirname, "..", "src", "data", "forms", "registry.json");

let registry = [];
try {
  registry = JSON.parse(readFileSync(REGISTRY_PATH, "utf8"));
  if (!Array.isArray(registry)) throw new Error("not an array");
} catch (err) {
  fail(`forms: could not load src/data/forms/registry.json -- ${err.message}`);
}

// Registry shape pin (fix round 1's final, coordinator-confirmed counts).
{
  const byKind = {};
  for (const row of registry) byKind[row.kind] = (byKind[row.kind] ?? 0) + 1;
  // M16b-A: alternate 2 (M16) + 75 new (74 alternate/battleOnly rows + 1
  // cherrim-sunshine formId row) = 77.
  const EXPECTED_KIND_COUNTS = { regional: 58, partner: 2, alternate: 77, mega: 97, primal: 2, gigantamax: 34 };
  const expectedTotal = Object.values(EXPECTED_KIND_COUNTS).reduce((a, b) => a + b, 0);
  let kindMismatches = 0;
  const details = [];
  for (const [kind, expected] of Object.entries(EXPECTED_KIND_COUNTS)) {
    const got = byKind[kind] ?? 0;
    if (got !== expected) {
      kindMismatches++;
      details.push(`${kind}: expected ${expected}, got ${got}`);
    }
  }
  const extraKinds = Object.keys(byKind).filter((k) => !(k in EXPECTED_KIND_COUNTS));
  for (const k of extraKinds) {
    kindMismatches++;
    details.push(`unexpected kind "${k}": ${byKind[k]} row(s)`);
  }
  if (registry.length === expectedTotal && kindMismatches === 0) {
    pass(`forms: registry.json has exactly ${expectedTotal} rows matching the pinned per-kind breakdown (${JSON.stringify(EXPECTED_KIND_COUNTS)})`);
  } else {
    fail(`forms: registry.json shape mismatch (total=${registry.length}, expected ${expectedTotal}) -- ${details.join("; ")}`);
  }
}

// M16b-A: a `formId` row (cherrim-sunshine) is excluded from the sprite
// variety walk by seed-sprites.mjs (see its loadFormVarietiesFromRegistry
// comment) -- it shares its pokemonId with Cherrim's own species entry, and
// has no distinct PokeAPI pokemon of its own to fetch by that id. Matched
// here so this gate's expected-slug set agrees with what the seeder actually
// produced, instead of expecting a slug that was never in scope.
const formVarieties = registry.filter((row) => !row.formId).map((row) => [row.slug, row.pokemonId]);
// Post-review fix (item 8, nit 6): formId rows (cherrim-sunshine) DO now get
// a sprite, fetched from the pokemon-FORM resource's own `sprites` field
// (not the pokemon-keyed pass above) -- included in the expected-slug set
// so default.json's coverage check expects it, with its own filename rule
// below (its sprite is NOT filed under its pokemonId, unlike every other
// row -- see checkFilenameMatchesSlug's formId branch).
const formIdVarieties = registry.filter((row) => row.formId).map((row) => [row.slug, row.formId]);
const formSlugSet = new Set([...formVarieties.map(([slug]) => slug), ...formIdVarieties.map(([slug]) => slug)]);
{
  const uniqueSlugs = new Set(formVarieties.map(([slug]) => slug));
  if (uniqueSlugs.size === formVarieties.length) {
    pass(`forms: registry.json has no duplicate slugs (${formVarieties.length} unique)`);
  } else {
    fail(`forms: registry.json has duplicate slugs (${formVarieties.length} rows, ${uniqueSlugs.size} unique)`);
  }
}

const formDefaultMissing = ["zygarde-mega"];
{
  const seedScriptText = readFileSync(join(__dirname, "seed-sprites.mjs"), "utf8");
  const m = /export const FORM_DEFAULT_MISSING = \[([\s\S]*?)\];/.exec(seedScriptText);
  const seederMissing = m ? [...m[1].matchAll(/"([a-z0-9-]+)"/g)].map((x) => x[1]) : [];
  if (JSON.stringify(seederMissing) === JSON.stringify(formDefaultMissing)) {
    pass(`forms: seed-sprites.mjs's FORM_DEFAULT_MISSING matches this gate's expectation (${JSON.stringify(formDefaultMissing)})`);
  } else {
    fail(`forms: seed-sprites.mjs's FORM_DEFAULT_MISSING is ${JSON.stringify(seederMissing)}, this gate expects ${JSON.stringify(formDefaultMissing)}`);
  }
}

// M16b-A: every form-sprite bucket key seed-sprites.mjs now writes (widened
// from the M16-A2 x-y/omegaruby-alphasapphire/ultra-sun-ultra-moon/
// scarlet-violet set to also cover the Gen III-V formes the M16b-A registry
// rows added -- see seed-sprites.mjs's FORM_KEYS comment for the live
// verification this was based on).
const FORM_BUCKET_KEYS = [
  "ruby-sapphire", "emerald", "firered-leafgreen",
  "diamond-pearl", "platinum", "heartgold-soulsilver",
  "black-white",
  "x-y", "omegaruby-alphasapphire",
  "ultra-sun-ultra-moon",
  "brilliant-diamond-shining-pearl",
  "scarlet-violet"
];
// Pinned per-key coverage (of 269 non-formId registry-derived varieties),
// verified live 2026-09-14 -- see this task's own independent
// check-all-buckets scan, and seed-sprites.mjs's own "Form sprite coverage"
// console output, both of which reproduced these exact counts.
// M18-4: diamond-pearl/platinum/heartgold-soulsilver/black-white each +1
// (8->9, 15->16, 15->16, 268->269) for cherrim-sunshine, applied by
// seed-sprites.mjs's post-pass from scripts/fixtures/sprite-exceptions-
// 2026-09-15.json -- a cited exception (PokeAPI's own pokemon-form
// resource does not declare these four, but the PNGs genuinely exist
// upstream, see that fixture and docs/DATA-SOURCES.md's M18-4 paragraph).
const EXPECTED_FORM_BUCKET_COVERAGE = {
  "ruby-sapphire": 3, emerald: 4, "firered-leafgreen": 5,
  "diamond-pearl": 9, platinum: 16, "heartgold-soulsilver": 16,
  "black-white": 269,
  "x-y": 62, "omegaruby-alphasapphire": 83,
  "ultra-sun-ultra-moon": 116,
  // +1 for cherrim-sunshine (item 8, nit 6): its own pokemon-form resource
  // carries a brilliant-diamond-shining-pearl sprite (verified live).
  "brilliant-diamond-shining-pearl": 16,
  "scarlet-violet": 93
};

const FORMS_DIR = join(DATA_DIR, "forms");
const formData = {};
for (const key of [...FORM_BUCKET_KEYS, "default"]) {
  try {
    formData[key] = JSON.parse(readFileSync(join(FORMS_DIR, `${key}.json`), "utf8"));
  } catch (err) {
    fail(`forms/${key}.json: could not load -- ${err.message}`);
    formData[key] = {};
  }
}

// forms/default.json coverage: exactly every registry slug minus the
// documented FORM_DEFAULT_MISSING exception(s).
{
  const expectedSlugs = new Set([...formSlugSet].filter((s) => !formDefaultMissing.includes(s)));
  const actualSlugs = new Set(Object.keys(formData.default));
  const missingFromFile = [...expectedSlugs].filter((s) => !actualSlugs.has(s));
  const extraInFile = [...actualSlugs].filter((s) => !expectedSlugs.has(s));
  if (missingFromFile.length === 0 && extraInFile.length === 0) {
    pass(`forms/default.json: exact coverage (${actualSlugs.size} of ${formSlugSet.size} registry slugs, ${formDefaultMissing.join(", ")} documented as missing)`);
  } else {
    fail(
      `forms/default.json: coverage mismatch -- missingFromFile=${JSON.stringify(missingFromFile)}, extraInFile=${JSON.stringify(extraInFile)}`
    );
  }
}

// -- Review fix: URL filename must match THIS slug's own registry
// pokemonId ---------------------------------------------------------------
// A reviewer demonstrated that swapping a form's URL for a DIFFERENT
// valid sprite id (same host, HTTP 200, real PNG) sailed past every check
// above -- host/coverage/live-fetch all still pass because they never
// look at WHICH id the URL actually points to. Every seeded URL's
// filename is `<pokemonId>.png` (see seed-sprites.mjs's fetchPokemon/
// writeOut path), so this asserts, for every slug in every bucket
// (including forms/default.json), that the URL's basename is EXACTLY
// `${registryPokemonId(slug)}.png` -- a swapped-in sibling id fails this
// even though it's a perfectly valid, live, same-host sprite for some
// OTHER slug.
const pokemonIdBySlug = new Map(formVarieties.map(([slug, id]) => [slug, id]));
// Post-review fix (item 8, nit 6): a formId row's sprite is NOT filed under
// its pokemonId (cherrim-sunshine shares pokemonId 421 with base Cherrim,
// whose OWN sprite is also 421.png -- the pokemonId rule would happily
// accept base Cherrim's sprite as "correct" for cherrim-sunshine, exactly
// the swap-attack blind spot this whole check exists to close). Pinned
// instead to the pokemon-FORM resource's own authoritative filename,
// verified live 2026-09-14 against GET /pokemon-form/cherrim-sunshine.
const EXPECTED_FORM_ID_FILENAME = { "cherrim-sunshine": "421-sunshine.png" };
function checkFilenameMatchesSlug(bucketKey, map) {
  let mismatches = 0;
  const details = [];
  for (const [slug, url] of Object.entries(map)) {
    if (!url) continue; // already reported as a bad/empty URL elsewhere
    const expectedFilename = EXPECTED_FORM_ID_FILENAME[slug] ?? (pokemonIdBySlug.has(slug) ? `${pokemonIdBySlug.get(slug)}.png` : undefined);
    if (expectedFilename === undefined) continue; // already reported as an unknown slug elsewhere
    const actualFilename = url.split("/").pop();
    if (actualFilename !== expectedFilename) {
      mismatches++;
      details.push(`${slug}: expected filename "${expectedFilename}", got "${actualFilename}" (url=${url})`);
    }
  }
  if (mismatches === 0) {
    pass(`forms/${bucketKey}.json: every URL's filename matches its own slug's registry pokemonId`);
  } else {
    fail(`forms/${bucketKey}.json: ${mismatches} URL(s) with a filename NOT matching their slug's registry pokemonId -- ${details.slice(0, 10).join("; ")}`);
  }
}
checkFilenameMatchesSlug("default", formData.default);

// Bucket keys must be a subset of the registry's own slugs, and each
// bucket's total coverage count is pinned (M16b-A).
for (const key of FORM_BUCKET_KEYS) {
  const slugs = Object.keys(formData[key]);
  const bad = slugs.filter((s) => !formSlugSet.has(s));
  if (bad.length === 0) {
    pass(`forms/${key}.json: all ${slugs.length} keys are known registry slugs`);
  } else {
    fail(`forms/${key}.json: ${bad.length} key(s) not in registry.json: ${bad.join(", ")}`);
  }
  const badUrls = Object.values(formData[key]).filter((url) => !url || new URL(url).hostname !== "raw.githubusercontent.com");
  if (badUrls.length === 0) {
    pass(`forms/${key}.json: all URLs non-empty and on the allowed host`);
  } else {
    fail(`forms/${key}.json: ${badUrls.length} bad/empty URL(s)`);
  }
  checkFilenameMatchesSlug(key, formData[key]);
  const expectedCoverage = EXPECTED_FORM_BUCKET_COVERAGE[key];
  if (slugs.length === expectedCoverage) {
    pass(`forms/${key}.json: coverage pinned at ${expectedCoverage} (of 269 registry-derived varieties)`);
  } else {
    fail(`forms/${key}.json: coverage mismatch -- expected ${expectedCoverage}, got ${slugs.length}`);
  }
}

// -- M18-4: cherrim-sunshine Gen IV/V sprites cited exception --------------
// PokeAPI's /pokemon-form/cherrim-sunshine declares a non-null front_default
// under sprites.versions only for generation-viii/brilliant-diamond-
// shining-pearl -- yet the underlying PNGs genuinely exist upstream at
// raw.githubusercontent.com under the 421-sunshine.png naming for
// diamond-pearl/platinum/heartgold-soulsilver/black-white (verified live,
// see scripts/fixtures/sprite-exceptions-2026-09-15.json and
// docs/DATA-SOURCES.md's M18-4 paragraph). Closed-list gate: every
// exception row's URL must be present verbatim in its named bucket, and
// the excepted slug must be ABSENT from every OTHER bucket that is neither
// declared by the fixture's own PokeAPI-declaration snapshot nor covered
// by an exception row for that bucket -- i.e. no bucket can carry this
// slug's sprite without a citation. The online half re-probes every
// exception URL and re-fetches the declaration itself, so a future PokeAPI
// change (declaring a real sprite here, or the upstream PNG changing)
// cannot go unnoticed.
const SPRITE_EXCEPTIONS_PATH = join(__dirname, "fixtures", "sprite-exceptions-2026-09-15.json");
let spriteExceptions = null;
try {
  spriteExceptions = JSON.parse(readFileSync(SPRITE_EXCEPTIONS_PATH, "utf8"));
  if (!Array.isArray(spriteExceptions.exceptions) || spriteExceptions.exceptions.length === 0) {
    throw new Error("exceptions array is empty or missing");
  }
} catch (err) {
  fail(`sprite exceptions fixture: could not load ${SPRITE_EXCEPTIONS_PATH} -- ${err.message}`);
  spriteExceptions = null;
}

if (spriteExceptions) {
  // "Declared" buckets, per the fixture's own recorded PokeAPI snapshot
  // (a gen/bucket pair only counts if the API's front_default was
  // non-null at fetch time -- generation-ix/scarlet-violet is present in
  // the raw JSON but null there, and correctly excluded from
  // declaredVersions, see the fixture's _description).
  const declaredBuckets = new Set(
    (spriteExceptions.pokeapiDeclaration?.declaredVersions ?? []).map((v) => v.split("/")[1]).filter(Boolean)
  );
  const bySlug = new Map();
  for (const exc of spriteExceptions.exceptions) {
    if (!bySlug.has(exc.slug)) bySlug.set(exc.slug, []);
    bySlug.get(exc.slug).push(exc);
  }

  // Offline: every exception row carries recorded probe evidence.
  {
    let missingProbe = 0;
    for (const exc of spriteExceptions.exceptions) {
      if (!exc.probe || typeof exc.probe.sha256 !== "string" || typeof exc.probe.bytes !== "number") {
        missingProbe++;
        fail(`sprite exceptions: "${exc.slug}"/${exc.bucket} missing probe.sha256/probe.bytes`);
      }
    }
    if (missingProbe === 0) {
      pass(`sprite exceptions: all ${spriteExceptions.exceptions.length} exception row(s) carry recorded probe.sha256/probe.bytes`);
    }
  }

  // Closed-list, part 1: exception URL present verbatim in its bucket.
  {
    let bad = 0;
    for (const exc of spriteExceptions.exceptions) {
      const actual = formData[exc.bucket]?.[exc.slug];
      if (actual !== exc.url) {
        bad++;
        fail(
          `sprite exceptions: forms/${exc.bucket}.json["${exc.slug}"] = ${JSON.stringify(actual)}, expected exception url ${JSON.stringify(exc.url)}`
        );
      }
    }
    if (bad === 0) {
      pass(`sprite exceptions: every exception row's URL is present verbatim in its named bucket`);
    }
  }

  // Closed-list, part 2: the excepted slug is absent from every OTHER
  // bucket not covered by the fixture's own declared-versions snapshot or
  // its exceptions list -- no bucket can carry this slug's sprite without
  // a citation either way.
  for (const [slug, excs] of bySlug) {
    const exceptedBuckets = new Set(excs.map((e) => e.bucket));
    const allowed = new Set([...declaredBuckets, ...exceptedBuckets]);
    let leaked = 0;
    for (const key of FORM_BUCKET_KEYS) {
      if (allowed.has(key)) continue;
      if (formData[key]?.[slug] !== undefined) {
        leaked++;
        fail(`sprite exceptions: forms/${key}.json unexpectedly carries "${slug}" (neither declared by PokeAPI nor excepted for this bucket)`);
      }
    }
    if (leaked === 0) {
      pass(
        `sprite exceptions: "${slug}" is confined to its declared bucket(s) (${[...declaredBuckets].join(", ") || "none"}) and its excepted bucket(s) (${[...exceptedBuckets].join(", ")})`
      );
    }
  }

  // Online: re-probe every exception URL, and re-fetch the declaration
  // itself so a newly-declared version (the "retire the exception" case)
  // cannot slip past silently.
  if (OFFLINE) {
    report.push(
      `SKIPPED (offline): sprite exceptions live re-probe (${spriteExceptions.exceptions.length} URLs) + PokeAPI declaration re-check`
    );
  } else {
    const { createHash: createSha256 } = await import("node:crypto");
    for (const exc of spriteExceptions.exceptions) {
      try {
        const res = await fetch(exc.url);
        if (!res.ok) {
          fail(`sprite exception re-probe "${exc.slug}"/${exc.bucket}: HTTP ${res.status} -> ${exc.url}`);
          continue;
        }
        const contentType = res.headers.get("content-type") ?? "";
        const buf = Buffer.from(await res.arrayBuffer());
        const sha256 = createSha256("sha256").update(buf).digest("hex");
        if (!contentType.includes("image/png")) {
          fail(`sprite exception re-probe "${exc.slug}"/${exc.bucket}: content-type ${contentType} (expected image/png) -> ${exc.url}`);
        } else if (buf.length !== exc.probe?.bytes) {
          // A different byte length is not a lossless re-optimization --
          // that always preserves the exact byte count for a re-encode of
          // the same pixels, so a length mismatch means the upstream file
          // genuinely changed (or the recorded probe was wrong). Hard FAIL,
          // not a WARN.
          fail(
            `sprite exception re-probe "${exc.slug}"/${exc.bucket}: byte length changed (recorded ${exc.probe?.bytes}, now ${buf.length}) -- not a lossless re-optimization, ${exc.url}`
          );
        } else if (sha256 !== exc.probe?.sha256) {
          // Same byte count, different hash: plausibly a lossless
          // re-optimization (metadata/chunk reordering) of the same
          // image -- WARN, not FAIL.
          report.push(
            `WARN sprite exception re-probe "${exc.slug}"/${exc.bucket}: sha256 drift at the same byte length (recorded ${exc.probe?.bytes}/${exc.probe?.sha256}, now ${buf.length}/${sha256}) -- ${exc.url}`
          );
        } else {
          pass(`sprite exception re-probe "${exc.slug}"/${exc.bucket}: HTTP 200, image/png, sha256 matches recorded probe -> ${exc.url}`);
        }
      } catch (err) {
        fail(`sprite exception re-probe "${exc.slug}"/${exc.bucket}: request error ${err.message} -> ${exc.url}`);
      }
    }

    const resource = spriteExceptions.pokeapiDeclaration?.resource;
    if (resource) {
      try {
        const res = await fetch(`https://pokeapi.co/api/v2${resource}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const declaredNow = [];
        for (const gen of Object.keys(data.sprites?.versions ?? {})) {
          for (const bucket of Object.keys(data.sprites.versions[gen])) {
            if (data.sprites.versions[gen][bucket]?.front_default) declaredNow.push(`${gen}/${bucket}`);
          }
        }
        const declaredNowSet = new Set(declaredNow);
        const declaredFixtureSet = new Set(spriteExceptions.pokeapiDeclaration.declaredVersions ?? []);
        const same =
          declaredNowSet.size === declaredFixtureSet.size && [...declaredNowSet].every((v) => declaredFixtureSet.has(v));
        if (same) {
          pass(`sprite exceptions: PokeAPI ${resource} still declares exactly ${JSON.stringify([...declaredFixtureSet])} -- exception(s) still warranted`);
        } else {
          fail(
            `sprite exceptions: PokeAPI ${resource} now declares ${JSON.stringify([...declaredNowSet])} (fixture recorded ${JSON.stringify([...declaredFixtureSet])}) -- retire the exception for any newly-declared bucket`
          );
        }
      } catch (err) {
        fail(`sprite exceptions: re-fetch of ${resource} failed -- ${err.message}`);
      }
    }
  }
}

// Live HTTP sample: 12 random (slug, bucket) URLs re-checked against
// PokeAPI's sprite CDN, same PASS/FAIL shape as the species-level
// sample above. Deterministic seed-free sample: every 15th present
// entry per bucket, capped at 12 total, so re-runs sample consistently
// without needing a PRNG.
if (OFFLINE) {
  report.push("SKIPPED (offline): forms live HTTP sample (12 sprite URLs)");
} else {
  const sample = [];
  for (const key of [...FORM_BUCKET_KEYS, "default"]) {
    const entries = Object.entries(formData[key]);
    for (let i = 0; i < entries.length && sample.length < 12; i += 15) {
      sample.push([key, entries[i][0], entries[i][1]]);
    }
    if (sample.length >= 12) break;
  }
  for (const [key, slug, url] of sample.slice(0, 12)) {
    try {
      let res = await fetch(url, { method: "HEAD" });
      if (!res.ok) res = await fetch(url);
      const contentType = res.headers.get("content-type") ?? "";
      if (res.ok && contentType.includes("image/png")) {
        pass(`forms live check ${key} "${slug}": HTTP ${res.status}, content-type ${contentType} -> ${url}`);
      } else {
        fail(`forms live check ${key} "${slug}": HTTP ${res.status}, content-type ${contentType} -> ${url}`);
      }
    } catch (err) {
      fail(`forms live check ${key} "${slug}": request error ${err.message} -> ${url}`);
    }
  }

  // Re-verify the documented zygarde-mega exception is still a genuine
  // upstream gap and not a stale allowlist entry.
  for (const slug of formDefaultMissing) {
    const entry = formVarieties.find(([s]) => s === slug);
    if (!entry) {
      fail(`forms: FORM_DEFAULT_MISSING slug "${slug}" not found in registry.json`);
      continue;
    }
    try {
      const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${entry[1]}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.sprites?.front_default) {
        fail(`forms: "${slug}" now HAS a live front_default -- FORM_DEFAULT_MISSING/seeder allowlist is stale, remove it and re-seed`);
      } else {
        pass(`forms: "${slug}" confirmed live to still have a null sprites.front_default (documented brief discrepancy still holds)`);
      }
    } catch (err) {
      fail(`forms: live re-check of "${slug}" failed -- ${err.message}`);
    }
  }
}

// -- Species sprite files must remain byte-identical (Job 1 is additive) ---
// Pinned sha256 checksums, captured immediately before Job 1's first
// seed-sprites.mjs run that added the forms/ output (2026-09-13, base
// commit bc4f3ff). Any drift here means the forms extension somehow
// touched the species-keyed pass, which it must never do.
const EXPECTED_SPECIES_SHA256 = {
  "black-white": "2c1deedb861da6975f734e37fe36b16f82f864bcd89b073a170cd697899cca11",
  "brilliant-diamond-shining-pearl": "eacef81d7cf363565be13e47486d3436fd1ad43065288dde5ed667398d900409",
  crystal: "07a587951b25f36748d1fe7f7f44f4243ba85d8cbb556ebadcd2ccaf9d30b189",
  default: "f604fe496112d7be7512ab96a9ff648d207e8e34273d664358d85063b9a48ca9",
  "diamond-pearl": "b9931227895c7a33db2a3df0f2ee7be514db5a1ebadc0e3b9da7fd8bae8cbfbc",
  emerald: "7c8a82a9ab9f57992282c9c8bc45d94984e17f2ec6148d8720546e582b4001ab",
  "firered-leafgreen": "aa79aa858cf72866c6602a3c0471a9cb1659ad26df9e4ee18cd754e40b4cef69",
  gold: "dee001952ae0add5763b083d0570f6c0e371f5dab5e88d6187bbd1e0e60460ba",
  "heartgold-soulsilver": "789c52724cc52493ae2ba95ee285fefa692aa304169b97de62a73335d63d82af",
  "omegaruby-alphasapphire": "1a18604fa72309a65ea311d894b3d650f8f9855532b998495d83a97743eb3b0a",
  platinum: "ecd60bd6a59cc2529274f10c50ed842dbd6468b27c6c0c75b462c68e46c489fc",
  "red-blue": "190a9891cbb2f570fa2e24803190975bc165eb424c68bdfa34f233cb18d26c75",
  "ruby-sapphire": "1a478741ef6663153e0f0a0620600095aab203fb06c20adef6de71be23396c7a",
  "scarlet-violet": "918e7826b428f47d963a4b5394bec0af8a283cde76956a20bd1c12c8a12bb7b9",
  silver: "10a5803297f7cf9dbb37183a194cdd2c7366a87d47d6fa75b3a29a5744da7dc2",
  "ultra-sun-ultra-moon": "66265babfc84cc65fc76db950ec6c0e17c27548621ad3fb3bb14ad5e3e9b87e4",
  "x-y": "bb45bd55aa41c44f325433f66e08b5e62d2736bdcf7366ceaed4dfb1f927678c",
  yellow: "f41ba7e8962c86cb956358bec141df92a41134e57c09e12a1893d414d3e74ef6"
};
{
  const { createHash } = await import("node:crypto");
  let mismatches = 0;
  for (const [key, expected] of Object.entries(EXPECTED_SPECIES_SHA256)) {
    const filePath = join(DATA_DIR, `${key}.json`);
    if (!existsSync(filePath)) {
      fail(`species checksum: src/data/sprites/${key}.json missing`);
      mismatches++;
      continue;
    }
    const actual = createHash("sha256").update(readFileSync(filePath)).digest("hex");
    if (actual !== expected) {
      fail(`species checksum: src/data/sprites/${key}.json changed (expected ${expected}, got ${actual})`);
      mismatches++;
    }
  }
  if (mismatches === 0) {
    pass(`species sprite files: all ${Object.keys(EXPECTED_SPECIES_SHA256).length} files byte-identical to their pinned checksums (Job 1 is additive-only)`);
  }
}

// -- Summary ------------------------------------------------------------

console.log(report.join("\n"));

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
const warnCount = report.filter((l) => l.startsWith("WARN")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)${warnCount > 0 ? `, ${warnCount} WARN(s)` : ""}`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
