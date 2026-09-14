// QA gate for the seed-*.mjs scripts themselves (added M10 Task 0, "A10").
//
// The seeders have broken silently before with no gate catching it:
// `seed:gen` was unrunnable from M8a until M9b (a stale johto.json
// reference), and broke again on the NATIONAL_MAX bump (see
// docs/HANDOFF.md's "known source traps"). This gate exists so a broken
// seeder (a bad import, an undefined constant, a reference to a file
// that no longer exists) fails verify:all instead of lying dormant until
// someone actually needs to re-seed.
//
// Fully offline, by nature: it only spawns each seed-*.mjs script with
// --dry-run (which itself never touches the network or writes to
// src/data/ -- see each seeder's DRY_RUN handling, routed through
// scripts/lib/cache.mjs's isDryRun/DryRunNetworkNeeded/writeOut/
// handleSeedResult helpers) and does its own static import-resolution
// checks below. --offline / VERIFY_OFFLINE are accepted for a uniform
// verify:offline chain but have no effect: there is nothing to skip.
//
// Checks:
//   1. Every scripts/seed-*.mjs exits 0 under --dry-run.
//   2. Every src/data/**/*.json file is imported by at least one file
//      under src/lib/ (catches orphaned data like the stale johto.json
//      case) -- except a short, cited EXPECTED_ORPHANS allowlist for
//      files that are genuinely seed-time-only inputs (their effect is
//      baked into a committed output file at seed time, so nothing at
//      runtime imports them directly).
//   3. Every `@/data/...json` import found under src/**/*.ts(x) resolves to
//      a file that actually exists on disk.
//
// Run with: node scripts/verify-seeders.mjs [--offline]

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..");
const DATA_DIR = join(REPO_ROOT, "src", "data");
const SRC_DIR = join(REPO_ROOT, "src");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";
// This gate makes no network calls of its own (every seed script it
// spawns runs with --dry-run) -- OFFLINE is accepted for a uniform
// verify:offline chain but changes nothing here.
void OFFLINE;

let failures = 0;
const report = [];

function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

// ---------------------------------------------------------------------
// 1. Every seed-*.mjs exits 0 under --dry-run.
// ---------------------------------------------------------------------

const seedScripts = readdirSync(__dirname)
  .filter((f) => f.startsWith("seed-") && f.endsWith(".mjs"))
  .sort();

check("at least one scripts/seed-*.mjs script found", seedScripts.length > 0, `found ${seedScripts.length}`);

// RESOLVED (was a disclosed blocker during M12 Stage): seed-sprites.mjs
// --dry-run used to genuinely exit 1 because its sanity-check loop
// hard-asserted EXACT coverage 1-809 for the new
// "ultra-sun-ultra-moon" KEYS entry, but that key's real PokeAPI
// coverage is only 1-807 (Meltan #808 / Melmetal #809 are Let's
// Go-exclusive Mythicals, absent from Sun/Moon/Ultra Sun/Ultra Moon's
// sprite data). Fixed by adding `sparse: true` to that KEYS entry
// (mirroring firered-leafgreen's existing exception) -- every
// seed-*.mjs script, including seed-sprites.mjs, now exits 0 under
// --dry-run.
for (const script of seedScripts) {
  const scriptPath = join(__dirname, script);
  const result = spawnSync(process.execPath, [scriptPath, "--dry-run"], {
    cwd: REPO_ROOT,
    encoding: "utf8"
  });
  const status = result.status ?? 1;
  check(
    `${script} --dry-run exits 0`,
    status === 0,
    status === 0 ? "" : `exit ${status}\n${(result.stderr || result.stdout || "").split("\n").slice(0, 10).join("\n")}`
  );
}

// ---------------------------------------------------------------------
// 2 & 3. Cross-check src/data/**/*.json <-> @/data/... imports in
// src/**/*.ts(x) imports, both directions.
// ---------------------------------------------------------------------

function walkJsonFiles(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...walkJsonFiles(full, base));
    } else if (entry.endsWith(".json")) {
      out.push(relative(base, full).split("\\").join("/"));
    }
  }
  return out;
}

const allDataJsonFiles = walkJsonFiles(DATA_DIR).sort();
check("src/data/ contains at least one JSON file", allDataJsonFiles.length > 0, `found ${allDataJsonFiles.length}`);

// Scan every .ts/.tsx file under src/ (not just src/lib/*.ts) -- a data
// file can legitimately be imported from src/lib/pokeapi, src/app, or
// src/components, not only the top-level src/lib resolvers.
function walkSourceFiles(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...walkSourceFiles(full, base));
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      out.push(relative(base, full).split("\\").join("/"));
    }
  }
  return out;
}

const sourceFiles = walkSourceFiles(SRC_DIR).sort();
check("src/ contains at least one .ts/.tsx file", sourceFiles.length > 0, `found ${sourceFiles.length}`);

const importedDataPaths = new Set();
const importSourceByPath = new Map();

for (const srcFile of sourceFiles) {
  const text = readFileSync(join(SRC_DIR, srcFile), "utf8");
  const importRe = /from\s+"@\/data\/([^"]+\.json)"/g;
  for (const m of text.matchAll(importRe)) {
    importedDataPaths.add(m[1]);
    if (!importSourceByPath.has(m[1])) importSourceByPath.set(m[1], []);
    importSourceByPath.get(m[1]).push(srcFile);
  }
}

// Curated, cited exceptions: data files that are genuinely seed-time-only
// inputs, never read at runtime because their effect is already baked
// into a committed OUTPUT file by the seeder that consumes them. Every
// entry here must cite why in a comment.
const EXPECTED_ORPHANS = [
  // Force-set (name, field, gens) corrections applied by
  // scripts/seed-moves.mjs while building src/data/moves/gen{1..4}.json.
  // The correction is baked into those committed move files at seed
  // time; nothing at runtime re-reads the override table itself.
  "history/move-overrides.json",
  // Same shape, added M10 Task b: (id, gen) ability corrections applied
  // by scripts/seed-gen-data.mjs while building src/data/gen/gen5.json.
  // Baked into that committed file at seed time; nothing at runtime
  // re-reads this table either.
  "history/ability-overrides.json",
  // M15-0 review (F5): fail-closed adjudication table for
  // champions/legends-za/mega-dimension-tagged move past_values, read at
  // VERIFY time by scripts/verify-moves.mjs (readFileSync, not a static
  // src/ import -- nothing at runtime reads this either). Empty today
  // (0 tagged entries found in a live scan of all 919 cached Gen I-IX
  // moves, 2026-09-12); stays here even once populated, since it is
  // always a gate-time input, never a runtime import.
  "history/gen9-past-values.json",
  // M16b-A staged data (2026-09-14): the new gens 3/4/5 forms tables and the
  // cosmetic-forms.json documentation file are seeded but not yet imported
  // by src/lib/forms.ts (M16b-C will wire them, the same flip M16-A's own
  // gen6-9/registry/labels/etc. files went through -- see the removed block
  // below). gen6/7/8/9.json stay OUT of this list (already wired at M16-C
  // and still imported today; the M16b-A rows just add more entries to the
  // same already-imported files, so they are not new orphans).
  "forms/gen3.json",
  "forms/gen4.json",
  "forms/gen5.json",
  "forms/cosmetic-forms.json",
  // M16b-A follow-up (2026-09-14): 8 new form-sprite buckets (the Gen
  // III-V keys added to seed-sprites.mjs's FORM_KEYS) -- staged the same
  // way as the gen3/4/5/cosmetic-forms.json files above; src/lib/sprites.ts
  // only imports the 4 pre-existing form-sprite buckets (x-y/
  // omegaruby-alphasapphire/ultra-sun-ultra-moon/scarlet-violet) today.
  "sprites/forms/ruby-sapphire.json",
  "sprites/forms/emerald.json",
  "sprites/forms/firered-leafgreen.json",
  "sprites/forms/diamond-pearl.json",
  "sprites/forms/platinum.json",
  "sprites/forms/heartgold-soulsilver.json",
  "sprites/forms/black-white.json",
  "sprites/forms/brilliant-diamond-shining-pearl.json",
  // Post-review addition (item 3, 2026-09-14): the new Legends: Arceus
  // Bulbapedia-only override for cherrim-sunshine, same staged-until-M16b-C
  // pattern as forms/overrides/legends-za.json's own peers above.
  "forms/overrides/legends-arceus.json",
  // M16b-B staged data (2026-09-14): the new G2 per-game availability
  // exceptions layer is seeded but not yet imported by src/lib/forms/*.ts
  // -- M16b-C will wire it (the runtime resolver that combines
  // registry.json's introducedVersionGroup with this file's excludeGames/
  // includeGames/perGameDefault/introducedVersionGroupOverride rows is
  // explicitly out of scope for M16b-B per the brief: "MUST NOT touch...
  // src/lib/**"). Same staged-until-the-next-milestone's-flip pattern as
  // the M16b-A entries above.
  "forms/form-availability-exceptions.json"
  // M16-A/A2/B staged data (forms/registry.json, forms/gen{6,7,8,9}.json,
  // forms/overrides/legends-za.json, forms/labels.json,
  // forms/dex-forms.json, forms/mega-availability.json,
  // forms/gigantamax.json, forms/form-evolutions.json,
  // sprites/forms/{default,x-y,omegaruby-alphasapphire,ultra-sun-ultra-
  // moon,scarlet-violet}.json -- 16 entries total) REMOVED from this
  // allowlist at M16-C: src/lib/forms.ts now imports every one of them
  // directly (see that file's M16-C import block), the same flip
  // brilliant-diamond-shining-pearl went through before M14-e.
  // M15-B3/B4: "learnsets/legends-za.json" REMOVED from this allowlist --
  // src/lib/learnsets.ts now imports it directly (consumed by MoveTable's
  // real-time branch, M15-B4), so it is no longer an orphan.
  // verify-learnsets.mjs remains its own structural/content gate.
  // M12 flip (2026-09-08): the Gen VII dex/gen/moves/tms/type-chart/
  // sprites files that were staged ahead of the flip (M12-a/b/c) are now
  // all imported at runtime by src/lib/dex.ts, gen-data.ts, moves.ts,
  // tms.ts, type-chart.ts and sprites.ts respectively, so every former
  // Gen VII entry here (original-alola/updated-alola/letsgo-kanto dexes,
  // gen7.json, moves/gen7.json, the three Gen VII TM files,
  // type-chart/gen7.json, sprites/ultra-sun-ultra-moon.json) is removed,
  // same as every prior generation's staging entries were removed at
  // its own flip.
];

for (const dataPath of allDataJsonFiles) {
  if (EXPECTED_ORPHANS.includes(dataPath)) {
    check(`src/data/${dataPath}: in EXPECTED_ORPHANS allowlist (seed-time-only input)`, true);
    continue;
  }
  const imported = importedDataPaths.has(dataPath);
  check(`src/data/${dataPath} is imported by at least one file under src/`, imported, imported ? importSourceByPath.get(dataPath).join(", ") : "no importer found");
}

for (const orphan of EXPECTED_ORPHANS) {
  check(`EXPECTED_ORPHANS entry "${orphan}" actually exists under src/data/`, allDataJsonFiles.includes(orphan));
}

// 3. Every @/data/...json import under src/**/*.ts(x) resolves to a file that
// exists on disk (the inverse direction -- a stale import pointing at a
// deleted/renamed file).
for (const [dataPath, sources] of importSourceByPath) {
  const resolved = existsSync(join(DATA_DIR, dataPath));
  check(`@/data/${dataPath} (imported by ${sources.join(", ")}) resolves to an existing file`, resolved);
}

// ---------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------

console.log(report.join("\n"));

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
console.log(`\n${checksRun} checks run, 0 skipped (offline)`);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
