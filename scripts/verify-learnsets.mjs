// QA gate for src/data/learnsets/legends-za.json (M15-B3), the
// per-species Pokémon Legends: Z-A level-up and TM learnset dataset
// seeded by scripts/seed-za-learnsets.mjs from each species' own
// Bulbapedia page.
//
// Checks:
//   1. Structural: 364 species, ids == dex union (lumiose-city.json +
//      hyperspace.json), sorted by id ascending, no duplicate move per
//      species (level-up or TM list), every TM id resolves in
//      src/data/tms/legends-za.json, every move slug (level-up and TM)
//      resolves in src/data/moves/legends-za.json, and -- per-row --
//      `learn` domain is (number | "Evo." | "Rem.") and `plus` is
//      ALWAYS numeric (never a tag), with learn <= plus whenever learn
//      is itself numeric.
//   2. First-header-vs-dex-types: for every species, the chosen
//      level-up block's own header types (Type1/Type2 in
//      {{learnlist/levelh/ZA|Species|Type1|Type2|N}}) must equal the
//      dex union entry's `types` -- this is what would catch choosing
//      the wrong block on a multi-form page (e.g. an Alolan/Galarian
//      table instead of the base form actually in the Z-A dex).
//   3. Fixture manifest (scripts/fixtures/legends-za-learnsets-<date>.json,
//      discovered by directory listing rather than a hardcoded date so
//      the date lives in exactly one place -- the seeder's FIXTURE_DATE)
//      per-species row counts match the generated file exactly (drift
//      detector -- a re-seed that silently drops/adds rows fails here).
//   4. Pinned totals: species with >=1 level-up move, species with >=1
//      TM, total level-up rows, total TM rows -- computed once and
//      pinned below; any future re-seed that changes these without
//      updating the pin is a deliberate, visible diff, not a silent
//      drift.
//   5. Named cases, values read directly off the wikitext and asserted
//      here (quoted verbatim in this file's comments, not just in the
//      report):
//        - Pikachu: level-up row `{{learnlist/levelZA|1|10|Tail Whip|Normal|Status|—|7}}`
//          and TM row `{{learnlist/tmZA|TM008|Thunder Wave|Electric|Status|—|10}}`.
//        - Charizard: level-up row `{{learnlist/levelZA|1|10|Dragon Claw|Dragon|Physical|80|8||''}}`
//          and TM row `{{learnlist/tmZA|TM002|Dragon Claw|Dragon|Physical|80|8||''}}`.
//        - Mankey, Chikorita, Mewtwo, Zeraora: each asserted to have
//          >=1 level-up row and >=1 TM row (species confirmed live to
//          carry a ZA table).
//        - Rowlet: confirmed NOT a Legends: Z-A species (absent from
//          both lumiose-city.json and hyperspace.json) -- this gate
//          asserts it is absent from the learnset dataset's species
//          list, not that it has empty lists.
//        - Rotom: TM list is the RECOVERED (header-less/mis-headed)
//          block, asserted to be exactly the 30 machines confirmed live
//          against revision 4628727 (see PINNED.rotomTm below).
//   6. Cross-check: every species' `tm` entries are each a member of
//      the Z-A TM roster's own machine set (src/data/tms/legends-za.json).
//
// Online mode (default) additionally re-fetches 8 pseudo-random species
// pages live from Bulbapedia -- under a cache key DISTINCT from the
// seeder's own (`verify-za-learnset-<name>` vs. the seeder's
// `bulbapedia-za-learnset-<name>`), so this is a genuine independent
// fetch: a stale/corrupted seeder-side cache entry does NOT make this
// check pass by accident, only a stale/corrupted SHIPPED data file does.
// `--offline` skips this section entirely (network-free).
//
// This gate's block extractor (extractBlocksByOffset() below) is a
// deliberately DIFFERENT algorithm from seed-za-learnsets.mjs's
// extractBlocksByRow(): it scans the whole wikitext as one string with a
// single global regex over byte offsets, rather than pre-splitting into
// a lines array and walking indices -- so a bug specific to one
// traversal style doesn't silently pass in both. It is also, like the
// seeder's, ROW-TEMPLATE-first and header-optional, so it independently
// finds Rotom's recovered TM block rather than requiring a header to see
// it at all.
//
// Run with: node scripts/verify-learnsets.mjs [--offline]

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchJsonCached } from "./lib/cache.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const LEARNSETS_PATH = join(ROOT, "src", "data", "learnsets", "legends-za.json");
const MOVES_PATH = join(ROOT, "src", "data", "moves", "legends-za.json");
const TMS_PATH = join(ROOT, "src", "data", "tms", "legends-za.json");
const LUMIOSE_PATH = join(ROOT, "src", "data", "dex", "lumiose-city.json");
const HYPERSPACE_PATH = join(ROOT, "src", "data", "dex", "hyperspace.json");
const FIXTURES_DIR = join(ROOT, "scripts", "fixtures");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

// N5: single-source the fixture date. The seeder's FIXTURE_DATE constant
// is the one true source of that date (it names the file it writes);
// this gate does not hardcode a second copy of it -- it discovers the
// current fixture file by listing scripts/fixtures/ for the
// legends-za-learnsets-<date>.json name shape and taking the newest.
function findFixturePath() {
  const candidates = readdirSync(FIXTURES_DIR).filter((f) => /^legends-za-learnsets-\d{4}-\d{2}-\d{2}\.json$/.test(f));
  if (candidates.length === 0) return null;
  candidates.sort();
  return join(FIXTURES_DIR, candidates[candidates.length - 1]);
}

// Pinned totals -- computed by the live 2026-09-13 seed run (post F1/F2
// fix). Any change here on a re-seed must be a deliberate, reviewed
// update, not silent drift.
const PINNED = {
  speciesCount: 364,
  speciesWithLevelUp: 364,
  speciesWithTm: 364,
  totalLevelUpRows: 4944,
  totalEvoTag: 96,
  totalRemTag: 125,
  totalTmRows: 11159,
  // Rotom (#479): its ZA TM section has 30 real {{learnlist/tmZA|...}}
  // rows, but the line immediately above that run is a MISCOPIED header
  // -- {{learnlist/levelh/ZA|Rotom|Electric|Ghost|4}} (the level-up
  // header) instead of {{learnlist/tmh/ZA|...}} (verified live, Rotom
  // (Pokémon) revision 4628727) -- a genuine Bulbapedia page-authoring
  // error, the only such orphan block found across all 364 pages. Both
  // this gate's and the seeder's row-template-first extractors recover
  // it by row rather than dropping it; pinned here so the specific
  // machine set is asserted, not just a count.
  rotomTm: [
    "tm08", "tm16", "tm17", "tm27", "tm31", "tm32", "tm35", "tm39", "tm44", "tm47",
    "tm50", "tm57", "tm66", "tm67", "tm71", "tm74", "tm83", "tm85", "tm90", "tm91",
    "tm95", "tm96", "tm101", "tm105", "tm106", "tm109", "tm119", "tm126", "tm127", "tm130"
  ]
};

// Curated, cited exception to the header-vs-dex-types check (N1) --
// found live by that very check, not hand-waved in advance. Dragalge's
// own ZA header on Bulbapedia states Type2=Water --
// {{learnlist/levelh/ZA|Dragalge|Poison|Water|6}} (Dragalge (Pokémon),
// verified live 2026-09-13) -- but Dragalge's real type, in every
// mainline game since X/Y and in this project's own dex data, is
// Poison/Dragon. Dragalge's page carries exactly ONE ZA level-up/TM
// header pair (not a multi-block mis-selection), so this is a genuine
// Bulbapedia page-authoring error, not a bug in this seeder's block
// choice. Recorded as a disagreement, not silently "corrected": the
// row data (moves/levels) under that single header is still the only
// Z-A table on the page and is used as-is.
const ALLOWED_HEADER_TYPE_MISMATCHES = {
  dragalge: { headerTypes: ["poison", "water"], dexTypes: ["poison", "dragon"] }
};

const NAMED_CASES = {
  pikachu: { minLevelUp: 1, minTm: 1 },
  charizard: { minLevelUp: 1, minTm: 1 },
  mankey: { minLevelUp: 1, minTm: 1 },
  chikorita: { minLevelUp: 1, minTm: 1 },
  mewtwo: { minLevelUp: 1, minTm: 1 },
  zeraora: { minLevelUp: 1, minTm: 1 }
};

let failures = 0;
const report = [];
function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

function loadUnionSpecies() {
  const lumiose = JSON.parse(readFileSync(LUMIOSE_PATH, "utf8"));
  const hyperspace = JSON.parse(readFileSync(HYPERSPACE_PATH, "utf8"));
  const byId = new Map();
  for (const e of [...lumiose, ...hyperspace]) {
    if (!byId.has(e.id)) byId.set(e.id, e);
  }
  return byId;
}

// --- offset-based whole-text template scan (F6: a genuinely different
// algorithm from seed-za-learnsets.mjs's line-array walk, not a byte
// copy of it) -----------------------------------------------------------
// Finds every line-start template `{{name|inner}}` in the raw wikitext
// via one global regex pass over string offsets (not a pre-split lines
// array), in document order.
function scanLineTemplates(wikitext) {
  const re = /^\{\{([^\n|}]+)\|([^\n]*)\}\}$/gm;
  const templates = [];
  let m;
  while ((m = re.exec(wikitext)) !== null) {
    templates.push({ name: m[1], inner: m[2], index: m.index });
  }
  return templates;
}

// Every maximal run of consecutive `rowTemplate` entries in the ordered
// templates array, classified "headed" (the entry immediately before the
// run in that array is `headerTemplate`) or "recovered" (anything else,
// including nothing before it) -- this is what independently finds
// Rotom's mis-headed TM block, the same way the seeder's row-first
// extractor does, but via array-position adjacency over a flat
// occurrence list instead of walking a lines array by index.
function extractBlocksByOffset(wikitext, headerTemplate, rowTemplate) {
  const templates = scanLineTemplates(wikitext);
  const headed = [];
  const recovered = [];
  let i = 0;
  while (i < templates.length) {
    if (templates[i].name !== rowTemplate) {
      i++;
      continue;
    }
    const start = i;
    const rows = [];
    while (i < templates.length && templates[i].name === rowTemplate) {
      rows.push(templates[i].inner);
      i++;
    }
    const prev = start > 0 ? templates[start - 1] : null;
    if (prev && prev.name === headerTemplate) {
      headed.push({ headerInner: prev.inner, rows });
    } else {
      recovered.push({ headerInner: null, rows, precedingTemplateName: prev ? prev.name : null });
    }
  }
  return { headed, recovered };
}

async function main() {
  const learnsets = JSON.parse(readFileSync(LEARNSETS_PATH, "utf8"));
  const movesData = JSON.parse(readFileSync(MOVES_PATH, "utf8"));
  const moveSlugSet = new Set(movesData.moves.map((m) => m.name));
  const tmsData = JSON.parse(readFileSync(TMS_PATH, "utf8"));
  const tmMachineSet = new Set(tmsData.map((t) => t.machine));
  const unionById = loadUnionSpecies();
  const unionIds = new Set(unionById.keys());

  // --- 1. Structural ---
  check("species count === 364", learnsets.species.length === 364, `got ${learnsets.species.length}`);

  const ids = learnsets.species.map((s) => s.id);
  const sortedOk = ids.every((id, i) => i === 0 || ids[i - 1] < id);
  check("species sorted by id ascending, no duplicates", sortedOk);

  const idSet = new Set(ids);
  check("species id set === dex union id set", idSet.size === unionIds.size && [...idSet].every((id) => unionIds.has(id)));
  check("dex union id set === species id set (reverse)", [...unionIds].every((id) => idSet.has(id)));

  let dupMoveFailures = 0;
  let learnPlusFailures = 0;
  let tmRosterFailures = 0;
  let moveSlugFailures = 0;
  let learnDomainFailures = 0;
  let plusDomainFailures = 0;
  const badDetails = [];
  for (const sp of learnsets.species) {
    const levelMoveNames = sp.levelUp.map((r) => r.move);
    if (new Set(levelMoveNames).size !== levelMoveNames.length) {
      dupMoveFailures++;
      badDetails.push(`${sp.name}: duplicate level-up move`);
    }
    const tmSetForSpecies = new Set(sp.tm);
    if (tmSetForSpecies.size !== sp.tm.length) {
      dupMoveFailures++;
      badDetails.push(`${sp.name}: duplicate TM entry`);
    }
    for (const row of sp.levelUp) {
      // F5: domain check -- learn is number | "Evo." | "Rem." ONLY;
      // plus is ALWAYS numeric. This must FAIL on a raw "*" or a
      // "Rem.+*" conflated string (the F1 bug this replaces).
      const learnOk = typeof row.learn === "number" || row.learn === "Evo." || row.learn === "Rem.";
      if (!learnOk) {
        learnDomainFailures++;
        badDetails.push(`${sp.name}: ${row.move} learn has invalid value ${JSON.stringify(row.learn)}`);
      }
      if (typeof row.plus !== "number") {
        plusDomainFailures++;
        badDetails.push(`${sp.name}: ${row.move} plus is not numeric: ${JSON.stringify(row.plus)}`);
      }
      if (typeof row.learn === "number" && typeof row.plus === "number" && row.learn > row.plus) {
        learnPlusFailures++;
        badDetails.push(`${sp.name}: ${row.move} learn(${row.learn}) > plus(${row.plus})`);
      }
      if (!moveSlugSet.has(row.move)) {
        moveSlugFailures++;
        badDetails.push(`${sp.name}: level-up move slug "${row.move}" not in Z-A move roster`);
      }
    }
    for (const machine of sp.tm) {
      if (!tmMachineSet.has(machine)) {
        tmRosterFailures++;
        badDetails.push(`${sp.name}: TM "${machine}" not in Z-A TM roster`);
      }
    }
  }
  check("no duplicate move per species (level-up or TM)", dupMoveFailures === 0, badDetails.filter((d) => d.includes("duplicate")).slice(0, 10).join("; "));
  check('learn domain is number | "Evo." | "Rem." for every level-up row', learnDomainFailures === 0, badDetails.filter((d) => d.includes("learn has invalid")).slice(0, 10).join("; "));
  check("plus is numeric for every level-up row", plusDomainFailures === 0, badDetails.filter((d) => d.includes("plus is not numeric")).slice(0, 10).join("; "));
  check("learn <= plus for every level-up row with numeric learn", learnPlusFailures === 0, badDetails.filter((d) => d.includes("learn(")).slice(0, 10).join("; "));
  check("every TM id resolves in the Z-A TM roster", tmRosterFailures === 0, badDetails.filter((d) => d.includes("not in Z-A TM roster")).slice(0, 10).join("; "));
  check("every level-up move slug resolves in the Z-A move dataset", moveSlugFailures === 0, badDetails.filter((d) => d.includes("not in Z-A move roster")).slice(0, 10).join("; "));

  // --- 2. First-header-vs-dex-types (N1) ---
  let headerTypeFailures = 0;
  const headerTypeDetails = [];
  for (const sp of learnsets.species) {
    if (!sp.block) continue; // no level-up block at all -- separately impossible (checked above), skip defensively
    const dexEntry = unionById.get(sp.id);
    if (!dexEntry) continue; // already flagged by the id-set checks above
    const fields = sp.block.split("|");
    const headerTypes = [fields[1], fields[2]].filter(Boolean).map((t) => t.toLowerCase());
    const dexTypes = dexEntry.types.map((t) => t.toLowerCase());
    // Header always carries 2 type slots even for a mono-type species
    // (both equal, e.g. "Pikachu|Electric|Electric|1"); compare as sets.
    const headerTypeSet = new Set(headerTypes);
    const dexTypeSet = new Set(dexTypes);
    const matches = headerTypeSet.size === dexTypeSet.size && [...headerTypeSet].every((t) => dexTypeSet.has(t));
    if (!matches) {
      const allowed = ALLOWED_HEADER_TYPE_MISMATCHES[sp.name];
      const allowedMatches =
        allowed &&
        JSON.stringify([...headerTypeSet].sort()) === JSON.stringify([...allowed.headerTypes].sort()) &&
        JSON.stringify([...dexTypeSet].sort()) === JSON.stringify([...allowed.dexTypes].sort());
      if (allowedMatches) {
        report.push(
          `DISAGREEMENT ${sp.name}: page header types [${[...headerTypeSet]}] !== dex types [${[...dexTypeSet]}] -- cited Bulbapedia page error, see ALLOWED_HEADER_TYPE_MISMATCHES`
        );
      } else {
        headerTypeFailures++;
        headerTypeDetails.push(`${sp.name}: header types [${[...headerTypeSet]}] !== dex types [${[...dexTypeSet]}]`);
      }
    }
  }
  check(
    "chosen level-up block's header types === dex entry's types (every species, or cited disagreement)",
    headerTypeFailures === 0,
    headerTypeDetails.slice(0, 10).join("; ")
  );

  // --- 3. Fixture manifest <-> generated counts ---
  const fixturePath = findFixturePath();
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
    const bySpeciesId = new Map(learnsets.species.map((s) => [s.id, s]));
    let manifestMismatches = 0;
    const mismatchDetails = [];
    for (const entry of fixture.manifest) {
      const gen = bySpeciesId.get(entry.id);
      if (!gen) {
        manifestMismatches++;
        mismatchDetails.push(`${entry.name}: in fixture manifest but not in generated file`);
        continue;
      }
      if (gen.levelUp.length !== entry.levelUpRowCount || gen.tm.length !== entry.tmRowCount) {
        manifestMismatches++;
        mismatchDetails.push(
          `${entry.name}: fixture says levelUp=${entry.levelUpRowCount}/tm=${entry.tmRowCount}, generated has levelUp=${gen.levelUp.length}/tm=${gen.tm.length}`
        );
      }
    }
    check(
      "fixture manifest row counts match generated file for every species",
      manifestMismatches === 0,
      mismatchDetails.slice(0, 10).join("; ")
    );
    check("fixture manifest species count matches generated species count", fixture.manifest.length === learnsets.species.length);
  }

  // --- 4. Pinned totals ---
  const totalLevelUpRows = learnsets.species.reduce((s, e) => s + e.levelUp.length, 0);
  const totalTmRows = learnsets.species.reduce((s, e) => s + e.tm.length, 0);
  const speciesWithLevelUp = learnsets.species.filter((e) => e.levelUp.length > 0).length;
  const speciesWithTm = learnsets.species.filter((e) => e.tm.length > 0).length;
  const totalEvoTag = learnsets.species.reduce((s, e) => s + e.levelUp.filter((r) => r.learn === "Evo.").length, 0);
  const totalRemTag = learnsets.species.reduce((s, e) => s + e.levelUp.filter((r) => r.learn === "Rem.").length, 0);

  check("pinned: species count", learnsets.species.length === PINNED.speciesCount, `got ${learnsets.species.length}`);
  check("pinned: species with >=1 level-up move", speciesWithLevelUp === PINNED.speciesWithLevelUp, `got ${speciesWithLevelUp}`);
  check("pinned: species with >=1 TM", speciesWithTm === PINNED.speciesWithTm, `got ${speciesWithTm}`);
  check("pinned: total level-up rows", totalLevelUpRows === PINNED.totalLevelUpRows, `got ${totalLevelUpRows}`);
  check("pinned: total TM rows", totalTmRows === PINNED.totalTmRows, `got ${totalTmRows}`);
  check("pinned: total 'Evo.' tagged learn rows", totalEvoTag === PINNED.totalEvoTag, `got ${totalEvoTag}`);
  check("pinned: total 'Rem.' tagged learn rows", totalRemTag === PINNED.totalRemTag, `got ${totalRemTag}`);

  // --- 5. Named cases ---
  const byName = new Map(learnsets.species.map((s) => [s.name, s]));
  for (const [name, expect] of Object.entries(NAMED_CASES)) {
    const sp = byName.get(name);
    check(`named case "${name}" present in dataset`, !!sp);
    if (sp) {
      check(`named case "${name}": levelUp.length >= ${expect.minLevelUp}`, sp.levelUp.length >= expect.minLevelUp, `got ${sp.levelUp.length}`);
      check(`named case "${name}": tm.length >= ${expect.minTm}`, sp.tm.length >= expect.minTm, `got ${sp.tm.length}`);
    }
  }
  // Pikachu quoted-row assertions (verbatim wikitext:
  // `{{learnlist/levelZA|1|10|Tail Whip|Normal|Status|—|7}}` and
  // `{{learnlist/tmZA|TM008|Thunder Wave|Electric|Status|—|10}}`).
  {
    const pikachu = byName.get("pikachu");
    const hasTailWhip = pikachu && pikachu.levelUp.some((r) => r.move === "tail-whip" && r.learn === 1 && r.plus === 10);
    check('Pikachu level-up row "Tail Whip" learn=1 plus=10 present (verbatim: {{learnlist/levelZA|1|10|Tail Whip|Normal|Status|—|7}})', !!hasTailWhip);
    const hasThunderWaveTm = pikachu && pikachu.tm.includes("tm08");
    check('Pikachu TM row "TM008 Thunder Wave" present (verbatim: {{learnlist/tmZA|TM008|Thunder Wave|Electric|Status|—|10}})', !!hasThunderWaveTm);
  }
  // Charizard quoted-row assertions (N3: verbatim wikitext quoted, not
  // paraphrased -- `{{learnlist/levelZA|1|10|Dragon Claw|Dragon|Physical|80|8||''}}`
  // and `{{learnlist/tmZA|TM002|Dragon Claw|Dragon|Physical|80|8||''}}`).
  {
    const charizard = byName.get("charizard");
    const hasDragonClaw = charizard && charizard.levelUp.some((r) => r.move === "dragon-claw" && r.learn === 1 && r.plus === 10);
    check("Charizard level-up row \"Dragon Claw\" learn=1 plus=10 present (verbatim: {{learnlist/levelZA|1|10|Dragon Claw|Dragon|Physical|80|8||''}})", !!hasDragonClaw);
    const hasDragonClawTm = charizard && charizard.tm.includes("tm02");
    check("Charizard TM row \"TM002 Dragon Claw\" present (verbatim: {{learnlist/tmZA|TM002|Dragon Claw|Dragon|Physical|80|8||''}})", !!hasDragonClawTm);
  }
  // Rowlet: confirmed absent from Legends: Z-A entirely.
  check("Rowlet is absent from the Z-A learnset dataset (not a Z-A species)", !byName.has("rowlet"));
  // Rotom: recovered TM block asserted exactly (F2).
  {
    const rotom = byName.get("rotom");
    check("Rotom present in dataset", !!rotom);
    if (rotom) {
      check(
        "Rotom's TM list (recovered block) === pinned 30-machine set exactly",
        JSON.stringify(rotom.tm) === JSON.stringify(PINNED.rotomTm),
        `got ${JSON.stringify(rotom.tm)}`
      );
    }
  }

  // --- 6. TM cross-check (redundant with structural check above, kept
  // as an explicit named section per the task spec) ---
  let tmCrossCheckFailures = 0;
  for (const sp of learnsets.species) {
    for (const machine of sp.tm) {
      if (!tmMachineSet.has(machine)) tmCrossCheckFailures++;
    }
  }
  check("cross-check: every species' TM list subset of Z-A TM roster", tmCrossCheckFailures === 0);

  // --- Online: live re-fetch sample (F3: distinct cache key so this is
  // a genuine independent fetch, not a read of the seeder's own cache) ---
  if (OFFLINE) {
    report.push("SKIPPED (offline): live 8-species Bulbapedia re-fetch/re-parse drift check");
  } else {
    // Deterministic pseudo-random sample: species at fixed stride
    // positions through the sorted id list (stable across runs, not
    // dependent on Math.random / wall-clock).
    const sample = [];
    const stride = Math.floor(learnsets.species.length / 8);
    for (let i = 0; i < 8; i++) sample.push(learnsets.species[i * stride]);

    for (const sp of sample) {
      const url =
        "https://bulbapedia.bulbagarden.net/w/api.php?" +
        new URLSearchParams({ action: "parse", page: sp.pageTitle, prop: "wikitext", format: "json" }).toString();
      const data = await fetchJsonCached(url, `verify-za-learnset-${sp.name}`);
      if (data.error) {
        check(`live re-fetch "${sp.name}" (${sp.pageTitle})`, false, JSON.stringify(data.error));
        continue;
      }
      const wikitext = data.parse.wikitext["*"];
      const levelExtract = extractBlocksByOffset(wikitext, "learnlist/levelh/ZA", "learnlist/levelZA");
      const tmExtract = extractBlocksByOffset(wikitext, "learnlist/tmh/ZA", "learnlist/tmZA");
      const levelBlocks = levelExtract.headed.length > 0 ? levelExtract.headed : levelExtract.recovered.slice(0, 1);
      const tmBlocks = tmExtract.headed.length > 0 ? tmExtract.headed : tmExtract.recovered.slice(0, 1);
      const liveLevelCount = levelBlocks.length > 0 ? levelBlocks[0].rows.length : 0;
      const liveTmCount = tmBlocks.length > 0 ? tmBlocks[0].rows.length : 0;
      check(
        `live re-parse "${sp.name}": levelUp row count matches dataset`,
        liveLevelCount === sp.levelUp.length,
        `live=${liveLevelCount} dataset=${sp.levelUp.length}`
      );
      check(
        `live re-parse "${sp.name}": tm row count matches dataset`,
        liveTmCount === sp.tm.length,
        `live=${liveTmCount} dataset=${sp.tm.length}`
      );
    }
  }

  // --- 7. Forms (M16-A2 Job 2): 16 regional-form Z-A learnset blocks ---
  //
  // src/data/learnsets/legends-za.json's new top-level `forms` array
  // (added alongside the untouched `species` array -- checked
  // byte-identical against a pre-change snapshot as part of this task's
  // own verification, not repeated here since this gate only ever reads
  // the shipped file).
  const EXPECTED_FORM_SLUGS = {
    "raichu-alola": 26,
    "slowpoke-galar": 79,
    "slowbro-galar": 80,
    "slowking-galar": 199,
    "stunfisk-galar": 618,
    "sliggoo-hisui": 705,
    "goodra-hisui": 706,
    "avalugg-hisui": 713,
    "meowth-alola": 52,
    "persian-alola": 53,
    "marowak-alola": 105,
    "meowth-galar": 52,
    "farfetchd-galar": 83,
    "yamask-galar": 562,
    "mr-mime-galar": 122,
    "qwilfish-hisui": 211
  };
  const forms = learnsets.forms ?? [];
  check("forms count === 16", forms.length === 16, `got ${forms.length}`);

  // slug <-> speciesId consistency, and slug's region segment matches a
  // real regional-form slug shape (alola/galar/hisui).
  {
    let slugIdMismatches = 0;
    const details = [];
    const REGION_RE = /-(alola|galar|hisui)$/;
    for (const [slug, expectedId] of Object.entries(EXPECTED_FORM_SLUGS)) {
      const f = forms.find((x) => x.slug === slug);
      if (!f) {
        slugIdMismatches++;
        details.push(`${slug}: missing from forms array`);
        continue;
      }
      if (f.speciesId !== expectedId) {
        slugIdMismatches++;
        details.push(`${slug}: speciesId=${f.speciesId}, expected ${expectedId}`);
      }
      if (!REGION_RE.test(slug)) {
        slugIdMismatches++;
        details.push(`${slug}: slug has no recognized region suffix`);
      }
    }
    const extraSlugs = forms.filter((f) => !(f.slug in EXPECTED_FORM_SLUGS));
    for (const f of extraSlugs) {
      slugIdMismatches++;
      details.push(`${f.slug}: present in forms array but not in EXPECTED_FORM_SLUGS`);
    }
    check("forms: slug <-> speciesId consistent, every slug region-suffixed, no extras", slugIdMismatches === 0, details.slice(0, 20).join("; "));
  }

  // Every form's block must differ from its base species' block -- these
  // are genuinely different Z-A learnsets, not a copy/no-op capture.
  // Named assertion per the brief: Alolan Marowak 17 level-up/48 TM rows
  // vs base Marowak's 14/39.
  {
    const baseByName = new Map(learnsets.species.map((s) => [s.name, s]));
    let sameBlockFailures = 0;
    const details = [];
    for (const f of forms) {
      const base = learnsets.species.find((s) => s.id === f.speciesId);
      if (!base) {
        sameBlockFailures++;
        details.push(`${f.slug}: no base species id ${f.speciesId} found`);
        continue;
      }
      const identical =
        JSON.stringify(f.levelUp) === JSON.stringify(base.levelUp) && JSON.stringify(f.tm) === JSON.stringify(base.tm);
      if (identical) {
        sameBlockFailures++;
        details.push(`${f.slug}: form block is byte-identical to base species ${base.name}'s block`);
      }
    }
    check("forms: every form's learnset block differs from its base species' block", sameBlockFailures === 0, details.slice(0, 20).join("; "));

    const marowakAlola = forms.find((f) => f.slug === "marowak-alola");
    const marowakBase = baseByName.get("marowak");
    check(
      "forms: Alolan Marowak 17 level-up / 48 TM rows vs base Marowak 14/39 (brief's named expectation)",
      !!marowakAlola &&
        !!marowakBase &&
        marowakAlola.levelUp.length === 17 &&
        marowakAlola.tm.length === 48 &&
        marowakBase.levelUp.length === 14 &&
        marowakBase.tm.length === 39,
      `alola levelUp=${marowakAlola?.levelUp.length} tm=${marowakAlola?.tm.length}; base levelUp=${marowakBase?.levelUp.length} tm=${marowakBase?.tm.length}`
    );
  }

  // TM ids subset of tm01..tm160 (the brief's own explicit range check,
  // distinct from -- but consistent with -- the roster-membership check
  // below) and every move slug resolves in the Z-A move roster.
  {
    const tmRangeRe = /^tm(\d{2,3})$/;
    let tmRangeFailures = 0;
    let formTmRosterFailures = 0;
    let formMoveSlugFailures = 0;
    const details = [];
    for (const f of forms) {
      for (const machine of f.tm) {
        const m = tmRangeRe.exec(machine);
        const num = m ? Number(m[1]) : NaN;
        if (!m || num < 1 || num > 160) {
          tmRangeFailures++;
          details.push(`${f.slug}: TM id "${machine}" outside tm01..tm160`);
        }
        if (!tmMachineSet.has(machine)) {
          formTmRosterFailures++;
          details.push(`${f.slug}: TM "${machine}" not in Z-A TM roster`);
        }
      }
      for (const row of f.levelUp) {
        if (!moveSlugSet.has(row.move)) {
          formMoveSlugFailures++;
          details.push(`${f.slug}: level-up move "${row.move}" not in Z-A move roster`);
        }
      }
    }
    check("forms: every TM id is within tm01..tm160", tmRangeFailures === 0, details.filter((d) => d.includes("outside")).slice(0, 10).join("; "));
    check("forms: every TM id resolves in the Z-A TM roster", formTmRosterFailures === 0, details.filter((d) => d.includes("not in Z-A TM roster")).slice(0, 10).join("; "));
    check("forms: every level-up move slug resolves in the Z-A move roster", formMoveSlugFailures === 0, details.filter((d) => d.includes("not in Z-A move roster")).slice(0, 10).join("; "));
  }

  // --- 8. Forms fixture (offline equality) ------------------------------
  // scripts/fixtures/legends-za-form-learnsets-<date>.json, discovered by
  // directory listing (same N5 pattern as the species fixture above) so
  // the date lives in exactly one place -- the seeder's FIXTURE_DATE.
  function findFormsFixturePath() {
    const candidates = readdirSync(FIXTURES_DIR).filter((f) => /^legends-za-form-learnsets-\d{4}-\d{2}-\d{2}\.json$/.test(f));
    if (candidates.length === 0) return null;
    candidates.sort();
    return join(FIXTURES_DIR, candidates[candidates.length - 1]);
  }
  const formsFixturePath = findFormsFixturePath();
  let formsFixture = null;
  if (formsFixturePath) {
    try {
      formsFixture = JSON.parse(readFileSync(formsFixturePath, "utf8"));
    } catch {
      formsFixture = null;
    }
  }
  check(`forms fixture exists (discovered: ${formsFixturePath ?? "none found"})`, formsFixture !== null);
  if (formsFixture) {
    check("forms fixture: formsCount === 16", formsFixture.formsCount === 16, `got ${formsFixture.formsCount}`);
    check("forms fixture: unmappedSlugs empty", (formsFixture.unmappedSlugs ?? []).length === 0);
    check("forms fixture: unknownTmNumbers empty", (formsFixture.unknownTmNumbers ?? []).length === 0);
    check("forms fixture: tmMismatches empty", (formsFixture.tmMismatches ?? []).length === 0);
    let fixtureMismatches = 0;
    const fixtureDetails = [];
    for (const entry of formsFixture.entries ?? []) {
      const gen = forms.find((f) => f.slug === entry.slug);
      if (!gen) {
        fixtureMismatches++;
        fixtureDetails.push(`${entry.slug}: in forms fixture but not in generated forms array`);
        continue;
      }
      if (gen.levelUp.length !== entry.levelUpRowCount || gen.tm.length !== entry.tmRowCount || gen.speciesId !== entry.speciesId) {
        fixtureMismatches++;
        fixtureDetails.push(
          `${entry.slug}: fixture says speciesId=${entry.speciesId}/levelUp=${entry.levelUpRowCount}/tm=${entry.tmRowCount}, generated has speciesId=${gen.speciesId}/levelUp=${gen.levelUp.length}/tm=${gen.tm.length}`
        );
      }
      if (typeof entry.revid !== "number" || entry.revid <= 0) {
        fixtureMismatches++;
        fixtureDetails.push(`${entry.slug}: fixture revid missing/invalid (${entry.revid})`);
      }
    }
    check(
      "forms fixture: row counts, speciesId, and revid match the generated forms array for every entry",
      fixtureMismatches === 0,
      fixtureDetails.slice(0, 20).join("; ")
    );
    check("forms fixture: entries count matches generated forms count", (formsFixture.entries ?? []).length === forms.length);
  }

  // --- 9. Forms: online independent re-parse (different parser AND cache
  // key from BOTH the seeder's own AND this gate's species-level re-fetch
  // above -- `verify-za-form-learnset-<cacheSlug>` vs the seeder's
  // `bulbapedia-za-learnset-<cacheSlug>` -- per the self-referential-gate
  // trap documented in docs/HANDOFF.md: a gate that reads the same cache
  // entry the seeder wrote can't tell a stale/corrupted seeder cache from
  // a genuinely correct one. Uses extractBlocksByOffset (this file's own
  // whole-text-offset scanner, not the seeder's line-array walker) to
  // independently re-derive each form's row counts and header types. ---
  if (OFFLINE) {
    report.push("SKIPPED (offline): forms independent online re-parse (16 species pages, distinct cache key)");
  } else {
    const FORM_PAGE_TITLES = {
      26: "Raichu (Pokémon)",
      52: "Meowth (Pokémon)",
      53: "Persian (Pokémon)",
      79: "Slowpoke (Pokémon)",
      80: "Slowbro (Pokémon)",
      83: "Farfetch'd (Pokémon)",
      105: "Marowak (Pokémon)",
      122: "Mr. Mime (Pokémon)",
      199: "Slowking (Pokémon)",
      211: "Qwilfish (Pokémon)",
      562: "Yamask (Pokémon)",
      618: "Stunfisk (Pokémon)",
      705: "Sliggoo (Pokémon)",
      706: "Goodra (Pokémon)",
      713: "Avalugg (Pokémon)"
    };
    const CACHE_SLUG_BY_SPECIES_ID = {
      26: "raichu",
      52: "meowth",
      53: "persian",
      79: "slowpoke",
      80: "slowbro",
      83: "farfetchd",
      105: "marowak",
      122: "mr-mime",
      199: "slowking",
      211: "qwilfish",
      562: "yamask",
      618: "stunfisk",
      705: "sliggoo",
      706: "goodra",
      713: "avalugg"
    };
    // FORM_BLOCK_INDEX: which headed block (0-based) is this form, re-
    // derived independently here (not imported from the seeder) from the
    // same per-species multiBlockSpecies knowledge the seeder documents.
    const FORM_BLOCK_INDEX = {
      "raichu-alola": 1,
      "meowth-alola": 1,
      "meowth-galar": 2,
      "persian-alola": 1,
      "slowpoke-galar": 1,
      "slowbro-galar": 1,
      "farfetchd-galar": 1,
      "marowak-alola": 1,
      "mr-mime-galar": 1,
      "slowking-galar": 1,
      "qwilfish-hisui": 1,
      "yamask-galar": 1,
      "stunfisk-galar": 1,
      "sliggoo-hisui": 1,
      "goodra-hisui": 1,
      "avalugg-hisui": 1
    };
    const seenSpeciesIds = new Set();
    for (const [, speciesId] of Object.entries(EXPECTED_FORM_SLUGS)) {
      if (seenSpeciesIds.has(speciesId)) continue; // Meowth's page is fetched once, reused for both its forms
      seenSpeciesIds.add(speciesId);
      const cacheSlug = CACHE_SLUG_BY_SPECIES_ID[speciesId];
      const pageTitle = FORM_PAGE_TITLES[speciesId];
      const url =
        "https://bulbapedia.bulbagarden.net/w/api.php?" +
        new URLSearchParams({ action: "parse", page: pageTitle, prop: "wikitext", format: "json" }).toString();
      const data = await fetchJsonCached(url, `verify-za-form-learnset-${cacheSlug}`);
      if (data.error) {
        check(`forms live re-fetch "${pageTitle}"`, false, JSON.stringify(data.error));
        continue;
      }
      const wikitext = data.parse.wikitext["*"];
      const levelExtract = extractBlocksByOffset(wikitext, "learnlist/levelh/ZA", "learnlist/levelZA");
      const tmExtract = extractBlocksByOffset(wikitext, "learnlist/tmh/ZA", "learnlist/tmZA");

      for (const [fslug, fSpeciesId] of Object.entries(EXPECTED_FORM_SLUGS)) {
        if (fSpeciesId !== speciesId) continue;
        const blockIndex = FORM_BLOCK_INDEX[fslug];
        const gen = forms.find((f) => f.slug === fslug);
        if (!gen) continue;
        if (levelExtract.headed.length <= blockIndex || tmExtract.headed.length <= blockIndex) {
          check(`forms live re-parse "${fslug}": has headed block[${blockIndex}]`, false, `levelBlocks=${levelExtract.headed.length} tmBlocks=${tmExtract.headed.length}`);
          continue;
        }
        const liveLevelCount = levelExtract.headed[blockIndex].rows.length;
        const liveTmCount = tmExtract.headed[blockIndex].rows.length;
        check(
          `forms live re-parse "${fslug}": levelUp row count matches dataset`,
          liveLevelCount === gen.levelUp.length,
          `live=${liveLevelCount} dataset=${gen.levelUp.length}`
        );
        check(
          `forms live re-parse "${fslug}": tm row count matches dataset`,
          liveTmCount === gen.tm.length,
          `live=${liveTmCount} dataset=${gen.tm.length}`
        );
      }
    }
  }

  // --- M15-B4: MoveTable's own data path (src/lib/learnsets.ts) exposes
  // every species in the dex union -- this is the module MoveTable's
  // real-time branch actually reads (not this file's raw JSON parse
  // above), so a bug in that module's Map-building (e.g. an id typo)
  // would slip past every check above but still leave MoveTable
  // rendering an empty table for some species. Offline (imports the TS
  // module directly).
  {
    const lumioseDex = JSON.parse(readFileSync(join(ROOT, "src", "data", "dex", "lumiose-city.json"), "utf8"));
    const hyperspaceDex = JSON.parse(readFileSync(join(ROOT, "src", "data", "dex", "hyperspace.json"), "utf8"));
    const dexUnionIds = new Set([...lumioseDex, ...hyperspaceDex].map((e) => e.id));

    const { ZA_LEARNSET_SPECIES_IDS, zaLearnsetForSpecies } = await import(
      new URL("../src/lib/learnsets.ts", import.meta.url).href
    );
    const { GAMES } = await import(new URL("../src/lib/games.ts", import.meta.url).href);
    const za = GAMES.find((g) => g.id === "legends-za");
    check('GAMES has a "legends-za" entry (needed for the moveSchema gate below)', !!za);

    check(
      "src/lib/learnsets.ts: ZA_LEARNSET_SPECIES_IDS size === dex union size (364)",
      ZA_LEARNSET_SPECIES_IDS.size === dexUnionIds.size,
      `learnsets.ts=${ZA_LEARNSET_SPECIES_IDS.size} dex-union=${dexUnionIds.size}`
    );
    const missingFromLib = [...dexUnionIds].filter((id) => !ZA_LEARNSET_SPECIES_IDS.has(id));
    check(
      "src/lib/learnsets.ts: every dex-union species id is covered",
      missingFromLib.length === 0,
      `missing: ${missingFromLib.slice(0, 20).join(", ")}`
    );
    const extraInLib = [...ZA_LEARNSET_SPECIES_IDS].filter((id) => !dexUnionIds.has(id));
    check(
      "src/lib/learnsets.ts: no species id beyond the dex union",
      extraInLib.length === 0,
      `extra: ${extraInLib.slice(0, 20).join(", ")}`
    );
    check(
      "src/lib/learnsets.ts: zaLearnsetForSpecies(152, legends-za) (Chikorita) returns a real entry",
      zaLearnsetForSpecies(152, za)?.name === "chikorita"
    );
    check(
      "src/lib/learnsets.ts: zaLearnsetForSpecies(906, legends-za) (Sprigatito, not a Z-A species) returns null",
      zaLearnsetForSpecies(906, za) === null
    );
    // Mutation test (review N5): zaLearnsetForSpecies is gated on
    // `game.moveSchema === "real-time"`, same as zaMovesForGame/
    // zaMoveForGame -- a turn-based game (or a legends-za clone with the
    // schema stripped) must get null even for a real Z-A species id.
    const scarlet = GAMES.find((g) => g.id === "scarlet");
    check(
      "src/lib/learnsets.ts: zaLearnsetForSpecies(152, scarlet) returns null (turn-based game)",
      !!scarlet && zaLearnsetForSpecies(152, scarlet) === null
    );
    check(
      "mutation: legends-za clone with moveSchema stripped -> zaLearnsetForSpecies(152, ...) returns null",
      zaLearnsetForSpecies(152, { ...za, moveSchema: undefined }) === null
    );
  }

  // --- Summary ---
  console.log(report.join("\n"));
  const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
  const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
  console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
