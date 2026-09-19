// QA gate for src/data/learnsets/by-move/<vg>.json (U5 Part A, 21 files)
// and src/lib/learnset-index.ts's `learnersForMove`.
//
// Checks (per the U5 plan, section "Gate scripts/verify-learnset-index.mjs"):
//   1. Structural: exactly the 21 files (see the "20 vs 21" note below),
//      each `versionGroup` = filename, moves sorted, entries sorted,
//      every method in the 4 kept ones, level-up levels are integers >=0,
//      every speciesId <= GEN_MAX_SPECIES[gen of vg], every non-base slug
//      is a registry slug with `formLearnsetVariety(slug) !== null`,
//      every move name resolves via `moveForGen(name, gen)`; spot-checks
//      rattata-alola under sun-moon, growlithe-hisui under legends-arceus,
//      zero form rows under red-blue.
//   2. Pinned totals per version group (rows, moves) -- drift detector.
//   3. Fixture manifest (scripts/fixtures/learnset-index-<date>.json,
//      discovered by directory listing, same N5 pattern verify-
//      learnsets.mjs's findFixturePath uses) equality against the
//      committed files' own recomputed counts.
//   4. Consistency oracle, both directions, for a fixed sample --
//      species {1, 25, 94, 133, 151, 448, 658, 906} and forms
//      {rattata-alola, growlithe-hisui, slowpoke-galar,
//      basculin-white-striped, wooper-paldea} -- across every one of the
//      21 version groups, compared EXACTLY against the committed index.
//      The two branches are NOT equally independent -- disclosed plainly
//      here rather than implied otherwise:
//        - Online: re-derives (move, method, level) from a LIVE
//          `/pokemon/{id}` fetch using this gate's OWN extractor
//          (`deriveRows` below, independent of the seeder's `extractRows`
//          -- same "genuinely different algorithm" discipline verify-
//          learnsets.mjs's extractBlocksByOffset documents), under a cache
//          key distinct from the seeder's own (`learnset-index-oracle-
//          <id>` vs the seeder's plain `pokemon-<id>`) so a stale/corrupt
//          seeder-side cache entry cannot make this check pass by
//          accident. This branch IS a genuine independent oracle.
//        - Offline: compares against the FROZEN fixture
//          scripts/fixtures/learnset-index-oracle-<date>.json, which
//          scripts/seed-learnset-index.mjs itself writes, from its own
//          `extractRows`, at seed time -- the same function (not a second,
//          independently-written one) that produced the committed by-move
//          files in the first place. This branch is NOT an independent
//          oracle: it is a drift detector against a snapshot the seeder
//          wrote of its own output, and it will faithfully reproduce any
//          bug `extractRows` itself has rather than catch it. It still has
//          real value (it catches DRIFT between the by-move files and that
//          snapshot -- e.g. a hand-edit to one but not the other, or a
//          re-seed that silently changed output), just not the same value
//          as the online branch's live, differently-derived comparison.
//   5. Runtime unit-drive of `learnersForMove` (dynamic import through
//      the alias-hook, this gate's own npm script already carries
//      --experimental-strip-types --import ./scripts/lib/alias-hook.mjs).
//      Named cases, each looked up in the data FIRST (see the comments
//      by each case below) THEN asserted -- two of the plan's own
//      proposed named cases turned out not to hold against the real data
//      (see NAMED-CASE CORRECTIONS below) and were replaced with
//      verified equivalents rather than asserted from memory. Also
//      (B1 fix, post-Opus-review): a level-order assertion for a handful
//      of (move, game) pairs -- every level-up bucket `learnersForMove`
//      returns must be non-decreasing in level (Z-A: by zaRankLearn's
//      ranking), and every row's method must be one of LEARN_METHOD_ORDER
//      -- added after the original two-comparator sort in src/lib/
//      learnset-index.ts turned out not to be a total ordering (see that
//      file's own compareRows comment) and rendered some level-up
//      sections out of level order at runtime.
//   6. Every generated file (by-move/*.json + the two fixtures) has no
//      CR bytes and exactly one trailing newline -- the stage-independent
//      equivalent of `git diff --check` for brand-new, deliberately
//      un-staged files (this task does not `git add` anything, so a
//      plain `git diff --check` against HEAD sees no diff at all for an
//      untracked file and would pass vacuously; this gate instead reads
//      the files' own bytes, which is what `git diff --check` ultimately
//      flags once the files ARE staged).
//
// NAMED-CASE CORRECTIONS (found live against the generated data, not
// assumed from the plan's prose):
//   - "growlithe-hisui for raging-fury under Legends: Arceus" -- FALSE.
//     legends-arceus.json's raging-fury entries are speciesId 59 slug
//     "arcanine-hisui" (level 29) and speciesId 392 (level 46); growlithe-
//     hisui (speciesId 58) never appears for raging-fury at all (Raging
//     Fury is Hisuian Arcanine's move, not Hisuian Growlithe's, matching
//     Bulbapedia). growlithe-hisui DOES have legends-arceus.json rows for
//     other moves (bite, crunch, aerial-ace, ... 20 total) -- the
//     STRUCTURAL spot-check in section 1 (which only claims "growlithe-
//     hisui has >=1 row under legends-arceus", not a specific move) is
//     unaffected and stays as the plan wrote it; only the section-5 move
//     pairing was wrong. This gate's named case uses arcanine-hisui +
//     raging-fury instead.
//   - "Weedle excluded from tackle's Sword list (existsInGame)" -- not
//     demonstrable: Weedle has no `tackle` entry in ANY version group's
//     raw PokeAPI data at all (Weedle's real movepool never includes
//     Tackle), so this pairing never exercised the existsInGame/
//     formsForGame filter to begin with. A live scan for a base-form
//     species with a raw sword-shield.json entry that is NOT in
//     src/data/species/sword-shield-availability.json's curated set
//     found ZERO such rows across the entire file (PokeAPI's own
//     sword-shield version_group_details tagging is already scoped to
//     species this project's curated availability set separately
//     confirms) -- so no base-species existsInGame exclusion case exists
//     in this dataset to assert at all. A real, verified per-GAME
//     exclusion case exists at the FORM level instead: Tauros' Blaze
//     Breed (`tauros-paldea-blaze-breed`) is Scarlet-exclusive
//     (VERSION_EXCLUSIVE_FORMS in src/lib/forms/registry.ts) despite
//     Scarlet and Violet sharing one `scarlet-violet.json` file --
//     confirmed present there for "body-press" (machine). This gate's
//     named case uses that pair instead (present under Scarlet, absent
//     under Violet).
//
// Run with: node --experimental-strip-types --import
// ./scripts/lib/alias-hook.mjs scripts/verify-learnset-index.mjs [--offline]

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchJsonCached } from "./lib/cache.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const BY_MOVE_DIR = join(ROOT, "src", "data", "learnsets", "by-move");
const REGISTRY_PATH = join(ROOT, "src", "data", "forms", "registry.json");
const FIXTURES_DIR = join(ROOT, "scripts", "fixtures");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

const LEARN_METHOD_ORDER = ["level-up", "machine", "tutor", "egg"];
const KEPT_METHODS = new Set(LEARN_METHOD_ORDER);

let failures = 0;
const report = [];
function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

function findFixturePath(prefix) {
  const re = new RegExp(`^${prefix}-\\d{4}-\\d{2}-\\d{2}\\.json$`);
  const candidates = readdirSync(FIXTURES_DIR).filter((f) => re.test(f));
  if (candidates.length === 0) return null;
  candidates.sort();
  return join(FIXTURES_DIR, candidates[candidates.length - 1]);
}

// Pinned totals -- computed by the live 2026-09-18 seed run and looked up
// from scripts/fixtures/learnset-index-2026-09-18.json before being
// pinned here (not asserted from memory). A future re-seed that changes
// these without updating the pin is a deliberate, reviewed diff, not
// silent drift.
const PINNED_BY_VG = {
  "red-blue": { moves: 163, rows: 4127, forms: 0 },
  yellow: { moves: 164, rows: 4151, forms: 0 },
  "gold-silver": { moves: 250, rows: 9056, forms: 0 },
  crystal: { moves: 250, rows: 9286, forms: 0 },
  "ruby-sapphire": { moves: 348, rows: 13955, forms: 108 },
  emerald: { moves: 348, rows: 19303, forms: 218 },
  "firered-leafgreen": { moves: 352, rows: 16486, forms: 243 },
  "diamond-pearl": { moves: 465, rows: 26300, forms: 455 },
  platinum: { moves: 465, rows: 30890, forms: 892 },
  "heartgold-soulsilver": { moves: 464, rows: 32209, forms: 926 },
  "black-white": { moves: 554, rows: 33749, forms: 904 },
  "black-2-white-2": { moves: 556, rows: 41477, forms: 1451 },
  "x-y": { moves: 608, rows: 42828, forms: 3770 },
  "omega-ruby-alpha-sapphire": { moves: 612, rows: 53958, forms: 6229 },
  "sun-moon": { moves: 663, rows: 47975, forms: 6395 },
  "ultra-sun-ultra-moon": { moves: 666, rows: 59777, forms: 8348 },
  "lets-go-pikachu-lets-go-eevee": { moves: 223, rows: 5776, forms: 1207 },
  "sword-shield": { moves: 637, rows: 43320, forms: 4638 },
  "brilliant-diamond-shining-pearl": { moves: 506, rows: 24797, forms: 157 },
  "legends-arceus": { moves: 175, rows: 2230, forms: 448 },
  "scarlet-violet": { moves: 679, rows: 52467, forms: 6498 }
};
const EXPECTED_VG_COUNT = 21; // see this file's header note on the plan's own "(20)" miscount

const ORACLE_SPECIES_IDS = [1, 25, 94, 133, 151, 448, 658, 906];
const ORACLE_FORM_SLUGS = ["rattata-alola", "growlithe-hisui", "slowpoke-galar", "basculin-white-striped", "wooper-paldea"];

function entrySortKey(speciesId, slug, level) {
  return [speciesId, slug === "base" ? "" : slug, level ?? -1];
}
function compareKeys(a, b) {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
  return a[2] - b[2];
}

async function main() {
  const { GAMES } = await import(new URL("../src/lib/games.ts", import.meta.url).href);
  const { moveForGen } = await import(new URL("../src/lib/moves.ts", import.meta.url).href);
  const { GEN_MAX_SPECIES } = await import(new URL("../src/lib/gen-mechanics.ts", import.meta.url).href);
  const { VERSION_GROUP_GEN } = await import(new URL("../src/lib/version-groups.ts", import.meta.url).href);
  const { formLearnsetVariety } = await import(new URL("../src/lib/forms/registry.ts", import.meta.url).href);
  const { learnersForMove } = await import(new URL("../src/lib/learnset-index.ts", import.meta.url).href);

  const registry = JSON.parse(readFileSync(REGISTRY_PATH, "utf8"));
  const registryBySlug = new Map(registry.map((r) => [r.slug, r]));

  function turnBasedVersionGroups() {
    const seen = new Set();
    const order = [];
    for (const game of GAMES) {
      if (game.moveSchema === "real-time") continue;
      if (seen.has(game.versionGroupName)) continue;
      seen.add(game.versionGroupName);
      order.push(game.versionGroupName);
    }
    return order;
  }
  const versionGroups = turnBasedVersionGroups();

  // --- 1. Structural -------------------------------------------------
  const filesOnDisk = readdirSync(BY_MOVE_DIR).filter((f) => f.endsWith(".json")).sort();
  check(
    `exactly ${EXPECTED_VG_COUNT} by-move files (derived from GAMES, not hardcoded -- the plan's own prose enumerates this same 21-entry list under a "(20)" label, a miscount corrected here)`,
    filesOnDisk.length === EXPECTED_VG_COUNT,
    `got ${filesOnDisk.length}: ${filesOnDisk.join(", ")}`
  );
  const filesOnDiskVgNames = filesOnDisk.map((f) => f.replace(/\.json$/, ""));
  check(
    "by-move filenames === GAMES-derived turn-based version group set",
    JSON.stringify(filesOnDiskVgNames) === JSON.stringify([...versionGroups].sort()),
    `disk: ${filesOnDiskVgNames.join(",")} | GAMES: ${[...versionGroups].sort().join(",")}`
  );

  const filesData = new Map();
  for (const vg of versionGroups) {
    const path = join(BY_MOVE_DIR, `${vg}.json`);
    let data;
    try {
      data = JSON.parse(readFileSync(path, "utf8"));
    } catch (e) {
      check(`${vg}.json exists and parses as JSON`, false, String(e));
      continue;
    }
    filesData.set(vg, data);
    check(`${vg}.json: versionGroup field === filename`, data.versionGroup === vg, `got "${data.versionGroup}"`);

    const gen = VERSION_GROUP_GEN[vg];
    check(`${vg}.json: VERSION_GROUP_GEN has an entry for "${vg}"`, gen != null);
    const maxSpecies = GEN_MAX_SPECIES[gen];

    const moveNames = Object.keys(data.moves);
    const sortedMoveNames = [...moveNames].sort();
    check(`${vg}.json: moves sorted by name`, JSON.stringify(moveNames) === JSON.stringify(sortedMoveNames));

    let methodDomainFailures = 0;
    let levelDomainFailures = 0;
    let speciesRangeFailures = 0;
    let slugFailures = 0;
    let moveNameFailures = 0;
    let entrySortFailures = 0;
    let formRowSeen = false;
    const badDetails = [];

    for (const moveName of moveNames) {
      if (moveForGen(moveName, gen) === null) {
        moveNameFailures++;
        badDetails.push(`${vg}: move "${moveName}" does not resolve via moveForGen(_, ${gen})`);
      }
      const methods = data.moves[moveName];
      for (const method of Object.keys(methods)) {
        if (!KEPT_METHODS.has(method)) {
          methodDomainFailures++;
          badDetails.push(`${vg}: ${moveName} has unrecognized method "${method}"`);
          continue;
        }
        const entries = methods[method];
        let prevKey = null;
        for (const entry of entries) {
          const speciesId = entry[0];
          const hasSlug = method === "level-up" ? entry.length === 3 : entry.length === 2;
          const slug = hasSlug ? entry[entry.length - 1] : "base";
          const level = method === "level-up" ? entry[1] : null;

          if (method === "level-up" && (!Number.isInteger(level) || level < 0)) {
            levelDomainFailures++;
            badDetails.push(`${vg}: ${moveName}/${method} entry ${JSON.stringify(entry)} has non-integer/negative level`);
          }
          if (!Number.isInteger(speciesId) || speciesId < 1 || speciesId > maxSpecies) {
            speciesRangeFailures++;
            badDetails.push(`${vg}: ${moveName}/${method} entry ${JSON.stringify(entry)} speciesId out of range 1..${maxSpecies}`);
          }
          if (slug !== "base") {
            formRowSeen = true;
            const row = registryBySlug.get(slug);
            if (!row || formLearnsetVariety(slug) === null) {
              slugFailures++;
              badDetails.push(`${vg}: ${moveName}/${method} entry ${JSON.stringify(entry)} slug "${slug}" is not a registry slug with formLearnsetVariety !== null`);
            }
          }
          const key = entrySortKey(speciesId, slug, level);
          if (prevKey && compareKeys(prevKey, key) > 0) {
            entrySortFailures++;
            badDetails.push(`${vg}: ${moveName}/${method} entries out of (speciesId, slug, level) order at ${JSON.stringify(entry)}`);
          }
          prevKey = key;
        }
      }
    }
    check(`${vg}.json: every method is one of level-up/machine/tutor/egg`, methodDomainFailures === 0, badDetails.filter((d) => d.includes("unrecognized method")).slice(0, 5).join("; "));
    check(`${vg}.json: level-up levels are non-negative integers`, levelDomainFailures === 0, badDetails.filter((d) => d.includes("non-integer")).slice(0, 5).join("; "));
    check(`${vg}.json: every speciesId in range 1..${maxSpecies}`, speciesRangeFailures === 0, badDetails.filter((d) => d.includes("out of range")).slice(0, 5).join("; "));
    check(`${vg}.json: every non-base slug is a registry slug with formLearnsetVariety !== null`, slugFailures === 0, badDetails.filter((d) => d.includes("not a registry slug")).slice(0, 5).join("; "));
    check(`${vg}.json: every move name resolves via moveForGen(_, ${gen})`, moveNameFailures === 0, badDetails.filter((d) => d.includes("does not resolve")).slice(0, 5).join("; "));
    check(`${vg}.json: entries sorted by (speciesId, slug, level)`, entrySortFailures === 0, badDetails.filter((d) => d.includes("out of")).slice(0, 5).join("; "));

    if (vg === "red-blue") check("red-blue.json: zero form rows (no regional/alternate forms exist in Gen I)", !formRowSeen);
  }

  // Spot checks (plan section 1): rattata-alola under sun-moon,
  // growlithe-hisui under legends-arceus (structural presence only --
  // NOT tied to a specific move; see NAMED-CASE CORRECTIONS above for why
  // "growlithe-hisui for raging-fury" specifically is wrong).
  function hasSlugAnywhere(data, slug) {
    for (const methods of Object.values(data.moves)) {
      for (const entries of Object.values(methods)) {
        for (const entry of entries) {
          if (entry[entry.length - 1] === slug) return true;
        }
      }
    }
    return false;
  }
  const sunMoon = filesData.get("sun-moon");
  check("sun-moon.json: rattata-alola appears in >=1 row", !!sunMoon && hasSlugAnywhere(sunMoon, "rattata-alola"));
  const legendsArceus = filesData.get("legends-arceus");
  check("legends-arceus.json: growlithe-hisui appears in >=1 row", !!legendsArceus && hasSlugAnywhere(legendsArceus, "growlithe-hisui"));

  // --- 2. Pinned totals ------------------------------------------------
  for (const vg of versionGroups) {
    const data = filesData.get(vg);
    if (!data) continue;
    const pinned = PINNED_BY_VG[vg];
    check(`${vg}.json: pinned moves count exists`, !!pinned);
    if (!pinned) continue;
    const moveCount = Object.keys(data.moves).length;
    let rowCount = 0;
    let formCount = 0;
    for (const methods of Object.values(data.moves)) {
      for (const [method, entries] of Object.entries(methods)) {
        rowCount += entries.length;
        for (const entry of entries) {
          const hasSlug = method === "level-up" ? entry.length === 3 : entry.length === 2;
          if (hasSlug) formCount++;
        }
      }
    }
    check(`pinned: ${vg}.json moves === ${pinned.moves}`, moveCount === pinned.moves, `got ${moveCount}`);
    check(`pinned: ${vg}.json rows === ${pinned.rows}`, rowCount === pinned.rows, `got ${rowCount}`);
    check(`pinned: ${vg}.json form rows === ${pinned.forms}`, formCount === pinned.forms, `got ${formCount}`);
  }

  // --- 3. Fixture manifest equality ------------------------------------
  const fixturePath = findFixturePath("learnset-index");
  let fixture = null;
  if (fixturePath) {
    try {
      fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
    } catch {
      fixture = null;
    }
  }
  check(`fixture manifest exists (discovered: ${fixturePath ?? "none found"})`, fixture !== null);
  if (fixture) {
    check("fixture manifest: versionGroups list === GAMES-derived list", JSON.stringify(fixture.versionGroups) === JSON.stringify(versionGroups));
    let mismatches = 0;
    const details = [];
    for (const vg of versionGroups) {
      const data = filesData.get(vg);
      const entry = fixture.perVersionGroup?.[vg];
      if (!data || !entry) {
        mismatches++;
        details.push(`${vg}: missing from generated data or fixture`);
        continue;
      }
      const moveCount = Object.keys(data.moves).length;
      let rowCount = 0;
      // Seeded from LEARN_METHOD_ORDER (the 4 known keys, so the FAIL
      // detail below prints a stable, fully-populated object even when a
      // version group has zero rows for a method) but accumulated with
      // `?? 0` rather than a bare `+=` -- an unrecognized method key (data
      // corruption structural check 1 already flags separately) would
      // otherwise add onto `undefined` and poison the FAIL detail with
      // NaN instead of a real, readable count.
      const byMethod = Object.fromEntries(LEARN_METHOD_ORDER.map((m) => [m, 0]));
      for (const [move, methods] of Object.entries(data.moves)) {
        void move;
        for (const [method, entries] of Object.entries(methods)) {
          rowCount += entries.length;
          byMethod[method] = (byMethod[method] ?? 0) + entries.length;
        }
      }
      if (moveCount !== entry.moves || rowCount !== entry.rows || JSON.stringify(byMethod) !== JSON.stringify(entry.byMethod)) {
        mismatches++;
        details.push(`${vg}: fixture says moves=${entry.moves}/rows=${entry.rows}/byMethod=${JSON.stringify(entry.byMethod)}, generated has moves=${moveCount}/rows=${rowCount}/byMethod=${JSON.stringify(byMethod)}`);
      }
    }
    check("fixture manifest per-VG stats match generated files exactly", mismatches === 0, details.slice(0, 10).join("; "));
  }

  // --- 4. Consistency oracle --------------------------------------------
  // `deriveRows` below is this gate's OWN extractor, independent of
  // scripts/seed-learnset-index.mjs's `extractRows` -- same discipline as
  // verify-learnsets.mjs's extractBlocksByOffset being a deliberately
  // different algorithm from the seeder's extractBlocksByRow. It is used
  // ONLY by the online branch (a live re-fetch, genuinely independent of
  // the seeder). The offline branch below does NOT call this function --
  // it reads scripts/fixtures/learnset-index-oracle-<date>.json, which the
  // seeder itself wrote via ITS OWN `extractRows` at seed time, so offline
  // is a drift detector against the seeder's own prior output, not an
  // independent oracle (see this file's header comment, item 4, for the
  // full disclosure of that distinction).
  function deriveRows(pokemonData, vgGenPairs) {
    const genByVg = new Map(vgGenPairs);
    const out = []; // {vg, move, method, level}
    for (const moveEntry of pokemonData.moves) {
      const moveName = moveEntry.move.name;
      for (const detail of moveEntry.version_group_details) {
        const vg = detail.version_group.name;
        const gen = genByVg.get(vg);
        if (gen == null) continue;
        const method = detail.move_learn_method.name;
        if (!KEPT_METHODS.has(method)) continue;
        if (moveForGen(moveName, gen) === null) continue;
        out.push({ vg, move: moveName, method, level: method === "level-up" ? detail.level_learned_at : null });
      }
    }
    out.sort((a, b) => (a.vg === b.vg ? (a.move === b.move ? a.method.localeCompare(b.method) : a.move.localeCompare(b.move)) : a.vg.localeCompare(b.vg)));
    return out;
  }

  function committedRowsFor(speciesId, slug) {
    const out = [];
    for (const vg of versionGroups) {
      const data = filesData.get(vg);
      if (!data) continue;
      for (const [moveName, methods] of Object.entries(data.moves)) {
        for (const [method, entries] of Object.entries(methods)) {
          for (const entry of entries) {
            const hasSlug = method === "level-up" ? entry.length === 3 : entry.length === 2;
            const entrySlug = hasSlug ? entry[entry.length - 1] : "base";
            if (entry[0] !== speciesId || entrySlug !== slug) continue;
            out.push({ vg, move: moveName, method, level: method === "level-up" ? entry[1] : null });
          }
        }
      }
    }
    out.sort((a, b) => (a.vg === b.vg ? (a.move === b.move ? a.method.localeCompare(b.method) : a.move.localeCompare(b.move)) : a.vg.localeCompare(b.vg)));
    return out;
  }

  const vgGenPairs = versionGroups.map((vg) => [vg, VERSION_GROUP_GEN[vg]]);

  if (OFFLINE) {
    report.push("SKIPPED (offline): consistency oracle live re-fetch -- using the seeder-written snapshot scripts/fixtures/learnset-index-oracle-<date>.json instead (a drift detector, not an independent oracle -- see this file's header comment, item 4)");
    const oraclePath = findFixturePath("learnset-index-oracle");
    let oracle = null;
    if (oraclePath) {
      try {
        oracle = JSON.parse(readFileSync(oraclePath, "utf8"));
      } catch {
        oracle = null;
      }
    }
    check(`oracle fixture exists (discovered: ${oraclePath ?? "none found"})`, oracle !== null);
    if (oracle) {
      for (const id of ORACLE_SPECIES_IDS) {
        const expected = (oracle.species[String(id)] ?? []).map((r) => ({ vg: r.vg, move: r.move, method: r.method, level: r.level }));
        const actual = committedRowsFor(id, "base");
        check(`drift check (offline, seeder-written snapshot): species ${id} rows match committed index exactly`, JSON.stringify(expected) === JSON.stringify(actual), `expected ${expected.length} rows, got ${actual.length}`);
      }
      for (const slug of ORACLE_FORM_SLUGS) {
        const row = registryBySlug.get(slug);
        const oracleEntry = oracle.forms[slug];
        if (!row || !oracleEntry) {
          check(`oracle (offline): form "${slug}" present in registry and fixture`, false);
          continue;
        }
        const expected = oracleEntry.rows.map((r) => ({ vg: r.vg, move: r.move, method: r.method, level: r.level }));
        const actual = committedRowsFor(row.speciesId, slug);
        check(`drift check (offline, seeder-written snapshot): form "${slug}" rows match committed index exactly`, JSON.stringify(expected) === JSON.stringify(actual), `expected ${expected.length} rows, got ${actual.length}`);
      }
    }
  } else {
    for (const id of ORACLE_SPECIES_IDS) {
      const data = await fetchJsonCached(`https://pokeapi.co/api/v2/pokemon/${id}/`, `learnset-index-oracle-${id}`);
      const expected = deriveRows(data, vgGenPairs);
      const actual = committedRowsFor(id, "base");
      check(`oracle (online, independent live fetch): species ${id} rows match committed index exactly`, JSON.stringify(expected) === JSON.stringify(actual), `expected ${expected.length} rows, got ${actual.length}`);
    }
    for (const slug of ORACLE_FORM_SLUGS) {
      const row = registryBySlug.get(slug);
      if (!row) {
        check(`oracle: form "${slug}" present in registry.json`, false);
        continue;
      }
      const data = await fetchJsonCached(`https://pokeapi.co/api/v2/pokemon/${row.pokemonId}/`, `learnset-index-oracle-${row.pokemonId}`);
      const expected = deriveRows(data, vgGenPairs);
      const actual = committedRowsFor(row.speciesId, slug);
      check(`oracle (online, independent live fetch): form "${slug}" rows match committed index exactly`, JSON.stringify(expected) === JSON.stringify(actual), `expected ${expected.length} rows, got ${actual.length}`);
    }
  }

  // --- 5. Runtime unit-drive of learnersForMove -------------------------
  const gameById = new Map(GAMES.map((g) => [g.id, g]));
  const redGame = gameById.get("red");
  const sunGame = gameById.get("sun");
  const legendsArceusGame = gameById.get("legends-arceus");
  const scarletGame = gameById.get("scarlet");
  const violetGame = gameById.get("violet");
  const legendsZaGame = gameById.get("legends-za");
  check("GAMES has red/sun/legends-arceus/scarlet/violet/legends-za entries (needed below)", !!redGame && !!sunGame && !!legendsArceusGame && !!scarletGame && !!violetGame && !!legendsZaGame);

  // (a) Pikachu learns thunderbolt by machine in Red -- TM24 in
  // src/data/tms/red-blue.json (confirmed: {machine:"tm24", move:
  // "thunderbolt"}), and speciesId 25 present in red-blue.json's
  // thunderbolt.machine list.
  {
    const rows = await learnersForMove("thunderbolt", redGame);
    check('learnersForMove("thunderbolt", red): Pikachu (25) present via machine', rows.some((r) => r.speciesId === 25 && r.slug === "base" && r.method === "machine"));
  }

  // (b) rattata-alola appears for hyper-fang under Sun but not under Red
  // (sun-moon.json's hyper-fang list includes entry [19,16,"rattata-
  // alola"]; red-blue.json's hyper-fang list is only [[19,14],[20,14]],
  // no slug at all -- the species/form didn't exist in Gen I).
  {
    const sunRows = await learnersForMove("hyper-fang", sunGame);
    check('learnersForMove("hyper-fang", sun): rattata-alola present', sunRows.some((r) => r.slug === "rattata-alola"));
    const redRows = await learnersForMove("hyper-fang", redGame);
    check('learnersForMove("hyper-fang", red): rattata-alola absent', !redRows.some((r) => r.slug === "rattata-alola"));
  }

  // (c) CORRECTED named case (see NAMED-CASE CORRECTIONS above):
  // arcanine-hisui (not growlithe-hisui) learns raging-fury under
  // Legends: Arceus -- legends-arceus.json's raging-fury entry is
  // [59,29,"arcanine-hisui"].
  {
    const rows = await learnersForMove("raging-fury", legendsArceusGame);
    check('learnersForMove("raging-fury", legends-arceus): arcanine-hisui present (corrected from the plan\'s "growlithe-hisui" -- see NAMED-CASE CORRECTIONS)', rows.some((r) => r.slug === "arcanine-hisui" && r.speciesId === 59));
  }

  // (d) CORRECTED named case: tauros-paldea-blaze-breed (Scarlet-
  // exclusive per VERSION_EXCLUSIVE_FORMS in src/lib/forms/registry.ts)
  // learns body-press by machine in scarlet-violet.json -- present under
  // Scarlet, absent under Violet, despite both reading the same file.
  {
    const scarletRows = await learnersForMove("body-press", scarletGame);
    check('learnersForMove("body-press", scarlet): tauros-paldea-blaze-breed present', scarletRows.some((r) => r.slug === "tauros-paldea-blaze-breed"));
    const violetRows = await learnersForMove("body-press", violetGame);
    check('learnersForMove("body-press", violet): tauros-paldea-blaze-breed absent (version-exclusive form)', !violetRows.some((r) => r.slug === "tauros-paldea-blaze-breed"));
  }

  // (e) egg absent in Red -- red-blue.json has ZERO egg rows across every
  // move (pinned byMethod.egg === 0 above), so this is a vacuous-but-
  // consistent check of the runtime gen-1 egg filter (no real Gen I move
  // data exists to make the filter the DECIDING factor -- disclosed
  // plainly rather than overclaiming what this proves).
  {
    const rows = await learnersForMove("thunderbolt", redGame);
    check('learnersForMove("thunderbolt", red): no "egg" rows (vacuous today -- red-blue.json has 0 egg rows in total; see this file\'s own comment)', !rows.some((r) => r.method === "egg"));
  }

  // (f) Z-A thunderbolt learners: independently re-derived from
  // src/data/learnsets/legends-za.json + src/data/tms/legends-za.json
  // directly (not through learnersForMove/./learnsets.ts), filtered by
  // the SAME existsInGame/formsForGame rule learnersForMove applies, then
  // compared to the actual learnersForMove("thunderbolt", legends-za)
  // result.
  {
    const { existsInGame } = await import(new URL("../src/lib/availability.ts", import.meta.url).href);
    const { formsForGame } = await import(new URL("../src/lib/forms/registry.ts", import.meta.url).href);
    const zaData = JSON.parse(readFileSync(join(ROOT, "src", "data", "learnsets", "legends-za.json"), "utf8"));
    const zaTms = JSON.parse(readFileSync(join(ROOT, "src", "data", "tms", "legends-za.json"), "utf8"));
    const tbTm = zaTms.find((t) => t.move === "thunderbolt");
    check("legends-za TM roster has a thunderbolt machine", !!tbTm);

    const expectedLevelUp = new Set();
    const expectedMachine = new Set();
    for (const sp of zaData.species) {
      if (!existsInGame(sp.id, legendsZaGame) || !formsForGame(sp.id, legendsZaGame).includes("base")) continue;
      if (sp.levelUp.some((r) => r.move === "thunderbolt")) expectedLevelUp.add(`${sp.id}|base`);
      if (tbTm && sp.tm.includes(tbTm.machine)) expectedMachine.add(`${sp.id}|base`);
    }
    for (const form of zaData.forms ?? []) {
      if (!existsInGame(form.speciesId, legendsZaGame) || !formsForGame(form.speciesId, legendsZaGame).includes(form.slug)) continue;
      if (form.levelUp.some((r) => r.move === "thunderbolt")) expectedLevelUp.add(`${form.speciesId}|${form.slug}`);
      if (tbTm && form.tm.includes(tbTm.machine)) expectedMachine.add(`${form.speciesId}|${form.slug}`);
    }

    const rows = await learnersForMove("thunderbolt", legendsZaGame);
    const actualLevelUp = new Set(rows.filter((r) => r.method === "level-up").map((r) => `${r.speciesId}|${r.slug}`));
    const actualMachine = new Set(rows.filter((r) => r.method === "machine").map((r) => `${r.speciesId}|${r.slug}`));
    check(
      "Z-A thunderbolt level-up learners === independently re-derived set from legends-za.json (existsInGame/formsForGame-filtered)",
      JSON.stringify([...expectedLevelUp].sort()) === JSON.stringify([...actualLevelUp].sort()),
      `expected ${expectedLevelUp.size}, got ${actualLevelUp.size}`
    );
    check(
      "Z-A thunderbolt machine (TM) learners === independently re-derived set from legends-za.json + tms/legends-za.json",
      JSON.stringify([...expectedMachine].sort()) === JSON.stringify([...actualMachine].sort()),
      `expected ${expectedMachine.size}, got ${actualMachine.size}`
    );
    check("Z-A thunderbolt: pikachu (25) present via level-up", actualLevelUp.has("25|base"));
  }

  // --- 5b. Level-order assertions (B1 fix, post-Opus-review) -------------
  // compareRows / the Z-A inline comparator in src/lib/learnset-index.ts
  // used to be non-total orderings (see that file's own comment on
  // compareRows) -- level only ever decided a pair when BOTH rows were
  // level-up, so a mixed-method pair fell straight through to speciesId,
  // and Array.prototype.sort had no obligation to keep a level-up
  // section's OWN rows in level order once a non-level-up row got compared
  // against them somewhere mid-sort. These checks assert the ACTUAL
  // runtime output of `learnersForMove` (NOT the raw by-move JSON, which
  // check 1 above confirms is stored in (speciesId, slug, level) order,
  // not level order) is non-decreasing in level for every level-up bucket,
  // for a handful of (move, game) pairs chosen because their raw data is
  // NOT already speciesId-sorted-by-coincidence into level order too (a
  // regression here is actually visible in the assertion, not masked by
  // the data happening to agree with both a correct and a broken sort).
  function zaLevelRank(learn) {
    // Mirrors src/lib/learnset-index.ts's own private zaRankLearn exactly
    // (same numeric passthrough, same Evo./Rem. tiebreak values) -- not
    // imported (that function isn't exported; duplicating a 3-line pure
    // function here is cheaper than exporting a Z-A-only implementation
    // detail out of that module just for this gate).
    if (typeof learn === "number") return learn;
    return learn === "Evo." ? 100000 : 100001;
  }
  function isNonDecreasing(values) {
    for (let i = 1; i < values.length; i++) {
      if (values[i] < values[i - 1]) return false;
    }
    return true;
  }
  const LEVEL_ORDER_CASES = [
    { label: "scratch/scarlet", move: "scratch", gameId: "scarlet", za: false },
    { label: "leer/sun", move: "leer", gameId: "sun", za: false },
    { label: "thunderbolt/legends-za", move: "thunderbolt", gameId: "legends-za", za: true },
    { label: "body-slam/red (Gen I)", move: "body-slam", gameId: "red", za: false }
  ];
  for (const { label, move, gameId, za } of LEVEL_ORDER_CASES) {
    const game = gameById.get(gameId);
    check(`GAMES has "${gameId}" (needed for level-order check ${label})`, !!game);
    if (!game) continue;
    const rows = await learnersForMove(move, game);
    const levelUpRows = rows.filter((r) => r.method === "level-up");
    check(
      `learnersForMove("${move}", ${gameId}): has >=1 level-up row (level-order check ${label} is non-vacuous)`,
      levelUpRows.length > 0,
      `got ${levelUpRows.length}`
    );
    const levels = za ? levelUpRows.map((r) => zaLevelRank(r.za.learn)) : levelUpRows.map((r) => r.level ?? 0);
    check(
      `learnersForMove("${move}", ${gameId}): level-up rows non-decreasing in level (${label})`,
      isNonDecreasing(levels),
      `levels: ${JSON.stringify(levels)}`
    );
    const methodsSeen = [...new Set(rows.map((r) => r.method))];
    check(
      `learnersForMove("${move}", ${gameId}): every row's method is one of LEARN_METHOD_ORDER (${label})`,
      methodsSeen.every((m) => LEARN_METHOD_ORDER.includes(m)),
      `methods seen: ${methodsSeen.join(",")}`
    );
  }

  // Mutation-style sanity: an unusable move / a move not present in a
  // game's roster returns [].
  {
    const rows = await learnersForMove("this-move-does-not-exist", redGame);
    check('learnersForMove("this-move-does-not-exist", red) === []', Array.isArray(rows) && rows.length === 0);
  }

  // --- 6. LF-only, single trailing newline on every generated file -----
  // Stage-independent equivalent of `git diff --check` for brand-new,
  // deliberately un-staged files -- see this file's header comment.
  const generatedFiles = [...filesOnDisk.map((f) => join(BY_MOVE_DIR, f))];
  const fixturePathsToCheck = [findFixturePath("learnset-index"), findFixturePath("learnset-index-oracle")].filter(Boolean);
  for (const path of [...generatedFiles, ...fixturePathsToCheck]) {
    const raw = readFileSync(path, "utf8");
    const hasCr = raw.includes("\r");
    const endsWithSingleNewline = raw.endsWith("\n") && !raw.endsWith("\n\n");
    check(`${path.split(/[\\/]/).pop()}: no CR bytes (LF only)`, !hasCr);
    check(`${path.split(/[\\/]/).pop()}: exactly one trailing newline`, endsWithSingleNewline);
  }

  // --- Summary ---
  console.log(report.join("\n"));
  const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
  const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
  // N6 fix: this line used to print the literal "(offline)" suffix
  // unconditionally, even on an online run (where skippedCount is always
  // 0 -- the oracle re-fetch check-4 section is the only thing that ever
  // gets skipped, and only in --offline mode). Gate the suffix on the
  // actual OFFLINE flag instead of hardcoding it.
  console.log(`\n${checksRun} checks run, ${skippedCount} skipped${OFFLINE ? " (offline)" : ""}`);
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
