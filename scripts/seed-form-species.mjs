// One-off documented seeder for the regional-form caveat mechanism
// (M14-e1, hardened in the M14-e1 review): produces
// src/data/forms/hisui-form-species.json and
// src/data/forms/galar-form-species.json -- the lists of national ids
// whose entry in the given regional dex is actually a regional FORM
// (Hisuian/Galarian), not the species' base form, even though this
// project renders every species page at the base-form level until form
// data lands (M16 -- see the plan's "Out of scope" note).
//
// Derivation (per id in the target dex(es)):
//   1. GET /pokemon-species/{id} -> `.varieties[].pokemon.name`
//   2. keep ids with at least one variety name containing a "hisui"/
//      "galar" NAME SEGMENT -- i.e. `/(^|-)hisui(-|$)/` / `/(^|-)galar(-|$)/`
//      against the variety slug, NOT a plain `.endsWith("-hisui"/"-galar")`
//      suffix check.
// REVIEW FIX (M14-e1 review, F1): the original `.endsWith(suffix)` check
// missed Darmanitan (555) entirely -- its two Galarian varieties are named
// `darmanitan-galar-standard` / `darmanitan-galar-zen` (the region segment
// is in the MIDDLE of the slug, followed by the forme name, not at the
// end), so `"darmanitan-galar-standard".endsWith("-galar")` is false. The
// segment-boundary regex catches this (and any other multi-forme species
// PokeAPI might add the same way) while still rejecting a slug that merely
// CONTAINS "galar"/"hisui" as a substring of a longer word (none exist
// today, but `(^|-)` / `(-|$)` boundaries make that a non-issue either way).
//
// This is NOT "every Hisuian/Galarian species" -- it deliberately EXCLUDES
// the seven Hisui-native species (Rowlet/Dartrix/Decidueye's Hisui line
// entries that are the REGION's own new species, e.g. Kleavor, Wyrdeer,
// Basculegion, Sneasler, Overqwil, Ursaluna, Enamorus -- none of these
// have a "hisui" variety segment, they simply ARE the Hisui-dex entry)
// and any species with zero regional-form variety.
//
// Independent second source (M14-e1 review, F1): this seeder's own
// PokeAPI-derived predicate is not treated as self-certifying any more --
// scripts/verify-availability.mjs's gate compares the seeded lists against
// scripts/fixtures/regional-forms-2026-09-13.json, a FROZEN enumeration of
// Bulbapedia's "Regional form" article's own list table (parsed from that
// page's wikitext, not re-derived via this same PokeAPI-varieties
// predicate), intersected with the relevant dex(es)' id sets. That fixture
// independently lists 16 Hisuian ids and 19 Galarian ids (including 555),
// matching this seeder's corrected output exactly.
//
//   Hisuian (16): Growlithe, Arcanine, Voltorb, Electrode, Typhlosion,
//     Qwilfish, Sneasel, Samurott, Lilligant, Zorua, Zoroark, Braviary,
//     Sliggoo, Goodra, Avalugg, Decidueye.
//   Galarian (19): Meowth, Ponyta, Rapidash, Slowpoke, Slowbro,
//     Farfetch'd, Weezing, Mr. Mime, Articuno, Zapdos, Moltres, Slowking,
//     Corsola, Zigzagoon, Linoone, Darumaka, Darmanitan, Yamask, Stunfisk.
//
// M14-e1 review, F2: the Hisuian-form output shape is now `{id, variety}`
// (not a plain id array) -- `variety` is the exact PokeAPI pokemon slug
// (e.g. "growlithe-hisui") whose OWN learnset actually carries this
// species' Legends: Arceus moves. This matters because PokeAPI attaches
// PLA `version_group_details` to the Hisuian VARIETY, not the base
// species' default variety, for 15 of these 16 species (Sneasel is the
// one exception: the base "sneasel" variety also happens to carry PLA
// moves, but a DIFFERENT, incomplete set -- 22 moves vs the Hisuian
// variety's real 19 -- since Legends: Arceus itself only ever features
// Hisuian Sneasel, never the Kantonian one). src/lib/forms.ts's
// `learnsetVarietyForGame` reads this file to redirect MoveTable's query
// to the right variety for every one of these 16 species uniformly.
// Galar's output stays a plain id array: F2 is Hisui-only (both Galarian
// forms are independently obtainable in Sword/Shield, so there is no
// single "the form PLA/Sword-Shield actually features" question to
// answer the way there is for PLA's closed, Hisui-only roster).
//
// Run with: node scripts/seed-form-species.mjs [--dry-run]
// Gated by scripts/verify-availability.mjs (pinned id list + the
// Bulbapedia-fixture independent cross-check + a live PokeAPI
// re-derivation, offline-skippable like every other online gate).

import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, isDryRun, handleSeedResult, writeOut, fetchJsonCached } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "src", "data", "forms");
const DEX_DIR = join(__dirname, "..", "src", "data", "dex");
const BASE = "https://pokeapi.co/api/v2";
const POOL_SIZE = 8;

const TARGETS = [
  {
    key: "hisui-form-species",
    segment: "hisui",
    dexFiles: ["hisui"],
    expectedCount: 16,
    withVariety: true
  },
  {
    key: "galar-form-species",
    segment: "galar",
    dexFiles: ["galar", "isle-of-armor", "crown-tundra"],
    expectedCount: 19,
    withVariety: false
  },
  // M15-A5: Paldean-form caveat (same mechanism as galar-form-species
  // above -- a plain id array, no learnset-variety redirect needed,
  // since Scarlet/Violet's own learnset data is already keyed to the
  // base species id for these two, unlike Legends: Arceus' Hisuian
  // forms). Derived live 2026-09-13 against the three SV dexes'
  // union (664 species ids, paldea+kitakami+blueberry): exactly two
  // species have a variety matching /(^|-)paldea(-|$)/ -- Wooper (194,
  // variety "wooper-paldea") and Tauros (128, three breed varieties
  // "tauros-paldea-combat-breed"/"-blaze-breed"/"-aqua-breed"). Cross-
  // checked against scripts/fixtures/regional-forms-2026-09-13.json's
  // Paldean rows -- see that fixture's own header comment for the
  // Bulbapedia source (re-fetched and re-frozen against the live,
  // still-current revision as part of the M15-A5 review round).
  {
    key: "paldea-form-species",
    segment: "paldea",
    dexFiles: ["paldea", "kitakami", "blueberry"],
    expectedCount: 2,
    withVariety: false
  },
  // M15-A5 review round: Alolan-form species. Unlike hisui/galar/paldea
  // above (each scoped to ONE game family's own dex(es)), the Alolan-form
  // list needs to serve TWO different game families with DIFFERENT dexes
  // (Sun/Moon/Ultra Sun/Ultra Moon's Alola dexes, and Scarlet/Violet's
  // three SV dexes -- the Indigo Disk's Terarium features Alolan forms
  // too, live-confirmed against Bulbapedia's "Terarium" article) -- so
  // this target derives against the UNION of every dex that could
  // plausibly contain an Alolan-form species and stores the FULL,
  // un-intersected 18-id list; the per-game intersection happens at
  // RUNTIME in src/lib/forms.ts (see that file's comment for why: a
  // pre-intersected file per game would mean two near-duplicate
  // committed lists instead of one).
  //
  // EXCLUDES Pikachu (25): PokeAPI's "pikachu-alola-cap" variety
  // segment-matches `/(^|-)alola(-|$)/` (confirmed live 2026-09-13), but
  // it is one of Pikachu's purely COSMETIC cap varieties (alongside
  // hoenn-cap/sinnoh-cap/unova-cap/kalos-cap/original-cap/partner-cap/
  // world-cap -- Cap Pikachu event forms, not a "regional form" in
  // Bulbapedia's sense). Bulbapedia's "Regional form" article's own list
  // table has NO Pikachu row (confirmed against the live-refetched
  // wikitext) -- a genuine false positive in the plain segment-match
  // predicate, same bug class as the Darmanitan/F1 finding but in the
  // opposite direction (an extra id, not a missing one); excluded by
  // name, same documented-exception pattern this project already uses
  // elsewhere (e.g. evolution.ts's Manaphy/Basculin overrides).
  {
    key: "alola-form-species",
    segment: "alola",
    dexFiles: ["original-alola", "updated-alola", "letsgo-kanto", "paldea", "kitakami", "blueberry"],
    expectedCount: 18,
    withVariety: false,
    exclude: [25]
  }
];

function idsForDexFiles(files) {
  const ids = new Set();
  for (const f of files) {
    const data = JSON.parse(readFileSync(join(DEX_DIR, `${f}.json`), "utf8"));
    for (const entry of data) ids.add(entry.id);
  }
  return [...ids].sort((a, b) => a - b);
}

// Segment match, not substring/suffix match -- see the header comment's
// F1 review-fix note. `variety` is a boundary-delimited slug segment,
// e.g. "hisui" or "galar".
function varietySegmentRegex(segment) {
  return new RegExp(`(^|-)${segment}(-|$)`);
}

async function findFormEntries(ids, segment) {
  const regex = varietySegmentRegex(segment);
  const found = [];
  let idx = 0;
  async function worker() {
    while (idx < ids.length) {
      const id = ids[idx++];
      const species = await fetchJsonCached(
        `${BASE}/pokemon-species/${id}`,
        `species-${id}`,
        CACHE_DIR
      );
      const matches = species.varieties.map((v) => v.pokemon.name).filter((name) => regex.test(name));
      if (matches.length > 0) {
        // Darmanitan-style multi-forme species can have more than one
        // matching variety (galar-standard / galar-zen) -- Zen Mode is a
        // battle-only forme swap, not a separate obtainable species, so
        // the non-"zen" variety (or simply the first alphabetically, when
        // no "zen"-suffixed one exists) is the one whose learnset/caveat
        // this project cares about. No current Hisuian-form species has
        // more than one match (verified: all 16 return exactly one).
        const chosen = matches.length === 1 ? matches[0] : matches.find((m) => !m.endsWith("-zen")) ?? matches[0];
        found.push({ id, variety: chosen });
      }
    }
  }
  await Promise.all(Array.from({ length: POOL_SIZE }, worker));
  return found.sort((a, b) => a.id - b.id);
}

async function main() {
  if (!DRY_RUN) mkdirSync(OUT, { recursive: true });

  for (const target of TARGETS) {
    const excludeSet = new Set(target.exclude ?? []);
    const ids = idsForDexFiles(target.dexFiles).filter((id) => !excludeSet.has(id));
    const entries = await findFormEntries(ids, target.segment);
    if (entries.length !== target.expectedCount) {
      throw new Error(
        `${target.key}: expected ${target.expectedCount} ids, derived ${entries.length}: ${JSON.stringify(entries)}`
      );
    }
    const output = target.withVariety ? entries : entries.map((e) => e.id);
    const outPath = join(OUT, `${target.key}.json`);
    writeOut(outPath, JSON.stringify(output, null, 2) + "\n", DRY_RUN);
    console.log(`${target.key}: ${entries.length} ids -> ${JSON.stringify(output)}`);
  }
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
