// U5 Part A -- seeds src/data/learnsets/by-move/<version-group>.json (one
// file per turn-based version group registered in src/lib/games.ts), the
// inverted "which Pokemon learn this move" index that
// src/lib/learnset-index.ts's `learnersForMove` reads at request time.
//
// Source: the SAME per-Pokemon PokeAPI `/pokemon/{id}` records
// MoveTable.tsx already renders (moves[].version_group_details[] =
// {level_learned_at, version_group.name, move_learn_method.name}) --
// read from the LOCAL cache only (scripts/lib/cache.mjs's
// fetchJsonCached against CACHE_DIR, no live fetch: every one of this
// project's 270 registered form rows' pokemonId, plus every one of the
// 1025 species ids, is already cached as `pokemon-<id>.json` from prior
// seed runs -- 1,351 files total, measured 2026-09-18). This is simply
// MoveTable's own `buildGroups` filter (version_group.name ===
// game.versionGroupName, LEARN_METHOD_ORDER, moveForGame null -> skip)
// inverted from "one Pokemon's moves" to "one move's Pokemon", and
// committed instead of computed per page load.
//
// Species universe per file: every national id 1..1025 (slug "base",
// PokeAPI pokemon id == national id) plus every registry row (src/data/
// forms/registry.json) whose own `pokemonId` is a real PokeAPI "pokemon"
// resource -- i.e. every row EXCEPT `formId` rows (today: only
// cherrim-sunshine, a pokemon-FORM with no "pokemon" resource of its own;
// GET /pokemon/cherrim-sunshine is a 404, same fact src/lib/forms/
// registry.ts's `formLearnsetVariety` already encodes by returning null
// for a `formId` row). This file does NOT import formLearnsetVariety
// itself (that would pull registry.ts's full resolver chain -- dex.ts,
// availability.ts, sprites.ts, mega-availability.json, gigantamax.json,
// gen6-9.json -- into a seed script that only needs the raw slug/
// pokemonId/speciesId/formId columns); it reads registry.json directly
// and applies the identical one-line rule inline (see loadFormSubjects
// below), cited to formLearnsetVariety's own doc comment.
//
// Version groups emitted: every DISTINCT `versionGroupName` of a
// registered GAMES entry whose `moveSchema` is not "real-time" --
// derived from the live GAMES array (never hardcoded a second time), so
// a future game registration automatically gets (or already has) its own
// file. Measured 2026-09-18: this is **21** version groups, not the 20
// the plan's own prose enumerated (the plan's own list, read literally,
// already names 21 -- red-blue, yellow, gold-silver, crystal,
// ruby-sapphire, emerald, firered-leafgreen, diamond-pearl, platinum,
// heartgold-soulsilver, black-white, black-2-white-2, x-y, omega-ruby-
// alpha-sapphire, sun-moon, ultra-sun-ultra-moon, lets-go-pikachu-lets-
// go-eevee, sword-shield, brilliant-diamond-shining-pearl, legends-
// arceus, scarlet-violet -- a miscount in the parenthetical "(20)", not
// in the list itself). Legends: Z-A (`legends-za`, moveSchema
// "real-time") is excluded here by construction -- it has no PokeAPI
// learnsets at all (src/data/learnsets/legends-za.json is its only
// source, M15-B) and is derived at RUNTIME by src/lib/learnset-index.ts,
// never seeded to a by-move file.
//
// Learn methods kept: level-up / machine / tutor / egg (MoveTable's own
// LEARN_METHOD_ORDER). Every other PokeAPI method (stadium-surfing-
// pikachu, light-ball-egg, colosseum-purification, xd-shadow,
// xd-purification, form-change, zygarde-cube, train, ...) is dropped and
// counted (never silently discarded) in the fixture manifest, both
// globally and per version group. A version_group_details row whose own
// `version_group.name` isn't one of the 21 tracked names (red-green-japan,
// blue-japan, colosseum, xd, champions, the-teal-mask, the-indigo-disk,
// mega-dimension -- see games.ts's VersionGroupName union and this
// project's own "ignore" list) is skipped outright, uncounted: it isn't a
// dropped METHOD on a tracked file, it's simply not this task's data at
// all.
//
// Move-name filter: a move is kept only when it resolves via the real
// `moveForGen(name, gen)` (src/lib/moves.ts, dynamically imported through
// the alias-hook so this seeder never re-implements or forks that
// resolution logic) for the version group's own generation
// (src/lib/version-groups.ts's VERSION_GROUP_GEN). A move that fails this
// (e.g. a Gen VIII+ move retroactively tagged on an old version group by
// a PokeAPI data quirk) is dropped and its name recorded in
// droppedMoveNames -- investigated, not assumed zero.
//
// game-specific filtering (existsInGame / formsForGame) is DELIBERATELY
// NOT applied here: a version group is shared by paired games (Sword AND
// Shield both read sword-shield.json) whose own per-game exceptions can
// differ (VERSION_EXCLUSIVE_FORMS, curated availability, closedDex) --
// see src/lib/forms/registry.ts's formsForGame. That per-GAME filter is
// applied at REQUEST time by src/lib/learnset-index.ts's
// `learnersForMove`, not baked into this shared-per-version-group file.
//
// Determinism: reads the local cache only (never the network -- honors
// --dry-run via scripts/lib/cache.mjs's isDryRun/DryRunNetworkNeeded),
// output is minified JSON, LF, trailing newline, moves sorted by name,
// entries sorted by (speciesId, then slug ("" for base sorts first),
// then level for level-up rows). A second run over the same cache
// produces byte-identical files (verified as part of this task's own
// verification pass, not simply asserted here).
//
// Run with: npm run seed:learnset-index (supports --dry-run)
// (`npm run seed:learnset-index` already passes --experimental-strip-types
// --import ./scripts/lib/alias-hook.mjs, same as this repo's TS-importing
// verify:* gates, so it can import the real src/lib/games.ts / moves.ts /
// version-groups.ts / gen-mechanics.ts modules instead of forking their
// logic. scripts/verify-seeders.mjs's own --dry-run smoke check spawns
// EVERY seed-*.mjs script as plain `node scripts/seed-X.mjs --dry-run`
// with NO extra flags, though -- every other seed-*.mjs script needs
// none, since none of them import a raw src/lib/*.ts module directly,
// and verify-seeders.mjs itself is out of scope for this task to edit.
// The self-reexec block immediately below (mirroring the precedent
// scripts/verify-evolution.mjs used before it needed the alias-hook too
// -- see that file's own header comment) makes the bare invocation work
// anyway: it re-spawns itself with the alias-hook loader the moment it
// notices that hook isn't already active, before any "@/..."-aliased
// import is ever reached.)

import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { CACHE_DIR, isDryRun, handleSeedResult, writeOut } from "./lib/cache.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Self-reexec with the alias-hook loader (see the header comment above).
// A plain env-var sentinel, not an execArgv/loader introspection check:
// simpler and correct either way -- when `npm run seed:learnset-index`
// already supplied the loader, this still re-spawns once (a harmless
// extra process) rather than relying on detecting an active loader hook,
// which Node has no public, version-stable API for.
if (!process.env.SEED_LEARNSET_INDEX_ALIAS_HOOK_ACTIVE) {
  const aliasHookUrl = pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href;
  const result = spawnSync(
    process.execPath,
    ["--import", aliasHookUrl, __filename, ...process.argv.slice(2)],
    { stdio: "inherit", env: { ...process.env, SEED_LEARNSET_INDEX_ALIAS_HOOK_ACTIVE: "1" } }
  );
  process.exit(result.status ?? 1);
}

const { GAMES } = await import(pathToFileURL(join(__dirname, "..", "src", "lib", "games.ts")).href);
const { moveForGen } = await import(pathToFileURL(join(__dirname, "..", "src", "lib", "moves.ts")).href);
const { GEN_MAX_SPECIES } = await import(pathToFileURL(join(__dirname, "..", "src", "lib", "gen-mechanics.ts")).href);
const { VERSION_GROUP_GEN } = await import(pathToFileURL(join(__dirname, "..", "src", "lib", "version-groups.ts")).href);

const DRY_RUN = isDryRun();
const ROOT = join(__dirname, "..");
const OUT_DIR = join(ROOT, "src", "data", "learnsets", "by-move");
const FIXTURES_DIR = join(ROOT, "scripts", "fixtures");
const REGISTRY_PATH = join(ROOT, "src", "data", "forms", "registry.json");

// Single-source with the fixture filenames this run writes -- keep in
// sync with scripts/verify-learnset-index.mjs's own directory-listing
// discovery (same N5 pattern src/verify-learnsets.mjs's findFixturePath
// already uses for legends-za-learnsets-<date>.json).
const FIXTURE_DATE = "2026-09-18";
const FIXTURE_PATH = join(FIXTURES_DIR, `learnset-index-${FIXTURE_DATE}.json`);
const ORACLE_FIXTURE_PATH = join(FIXTURES_DIR, `learnset-index-oracle-${FIXTURE_DATE}.json`);

const LEARN_METHOD_ORDER = ["level-up", "machine", "tutor", "egg"];
const KEPT_METHODS = new Set(LEARN_METHOD_ORDER);

// Gate's fixed consistency-oracle sample (plan section, checked 4):
// species {1, 25, 94, 133, 151, 448, 658, 906} and forms {rattata-alola,
// growlithe-hisui, slowpoke-galar, basculin-white-striped, wooper-paldea}.
const ORACLE_SPECIES_IDS = [1, 25, 94, 133, 151, 448, 658, 906];
const ORACLE_FORM_SLUGS = ["rattata-alola", "growlithe-hisui", "slowpoke-galar", "basculin-white-striped", "wooper-paldea"];

function cachedPokemonPath(pokemonId) {
  return join(CACHE_DIR, `pokemon-${pokemonId}.json`);
}

// Reads a cached `/pokemon/{id}` record from disk. Never fetches --
// seeding this index runs entirely from the pre-populated local cache
// (measured 2026-09-18: all 1,351 ids this script needs -- 1,025 species
// + 326 varieties, of which this task's 269 non-formId registry rows are
// a subset -- are already cached). A missing entry is a hard failure
// under a real run (something this script's own precondition claims is
// false) but must not explode under --dry-run, which only needs to prove
// the script *would* run without touching the network -- so under
// --dry-run a missing cache entry is simply treated as "no data for this
// subject" rather than thrown.
function readCachedPokemon(pokemonId) {
  const path = cachedPokemonPath(pokemonId);
  if (!existsSync(path)) {
    if (DRY_RUN) return null;
    throw new Error(`seed-learnset-index: no cache entry for pokemon id ${pokemonId} (expected at ${path}) -- run the base seeders first`);
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

// The 21 turn-based version groups this task emits, in GAMES' own first-
// appearance order (not re-sorted -- the order has no runtime meaning,
// but keeping it exactly as GAMES declares its games makes a future diff
// against GAMES itself trivial to eyeball). Derived, never hardcoded a
// second time (see this file's header comment on the plan's own "(20)"
// miscount).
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

// Every "form" subject this task indexes: registry.json rows minus the
// one `formId` row (cherrim-sunshine -- a PokeAPI pokemon-FORM, not its
// own "pokemon" resource; GET /pokemon/cherrim-sunshine is a 404). This
// is the exact same one-line rule src/lib/forms/registry.ts's
// `formLearnsetVariety` encodes (`if (row.formId) return null;`) --
// re-applied here inline (not by importing registry.ts) so this seed
// script's dependency surface stays to the raw JSON column it actually
// needs, not registry.ts's full resolver chain (dex.ts, availability.ts,
// sprites.ts + a dozen sprite/mega/gigantamax JSON files this task never
// reads).
function loadFormSubjects() {
  const registry = JSON.parse(readFileSync(REGISTRY_PATH, "utf8"));
  return registry
    .filter((row) => !row.formId)
    .map((row) => ({ slug: row.slug, pokemonId: row.pokemonId, speciesId: row.speciesId }));
}

function baseSubjects() {
  const subjects = [];
  for (let id = 1; id <= GEN_MAX_SPECIES[9]; id++) {
    subjects.push({ slug: "base", pokemonId: id, speciesId: id });
  }
  return subjects;
}

// Extracts, from one cached `/pokemon/{id}` record, every (vg, method,
// level, move) row -- across EVERY tracked version group in one pass
// (not one pass per vg per subject) -- applying the kept-methods filter
// and recording drops (but NOT the moveForGen filter, applied by the
// caller once per version group's own generation, since this function is
// generation-agnostic).
function extractRows(pokemonData, vgSet) {
  const rows = []; // {vg, method, level, move}
  const droppedMethodsByVg = new Map(); // vg -> Map(method -> count)
  for (const moveEntry of pokemonData.moves) {
    const moveName = moveEntry.move.name;
    for (const detail of moveEntry.version_group_details) {
      const vg = detail.version_group.name;
      if (!vgSet.has(vg)) continue; // untracked vg (colosseum/xd/champions/red-green-japan/blue-japan/DLC re-record groups) -- not this task's data
      const method = detail.move_learn_method.name;
      if (!KEPT_METHODS.has(method)) {
        if (!droppedMethodsByVg.has(vg)) droppedMethodsByVg.set(vg, new Map());
        const m = droppedMethodsByVg.get(vg);
        m.set(method, (m.get(method) ?? 0) + 1);
        continue;
      }
      rows.push({ vg, method, level: detail.level_learned_at, move: moveName });
    }
  }
  return { rows, droppedMethodsByVg };
}

function entrySortKey(speciesId, slug, level) {
  // "" sorts before any non-empty slug -- base rows lead a species' own
  // group, matching the plan's "entries by speciesId, then slug, then
  // level" rule literally (the plan's own illustrative JSON example
  // shows an unsorted machine array -- [[25],[26],[19,"rattata-alola"]] --
  // which this seeder does NOT reproduce verbatim; the plain-English rule
  // stated in the same paragraph is treated as authoritative, and this
  // decision is called out in this task's own report).
  return [speciesId, slug === "base" ? "" : slug, level ?? -1];
}

function compareEntries(a, b) {
  const [as, aSlug, aLevel] = a.key;
  const [bs, bSlug, bLevel] = b.key;
  if (as !== bs) return as - bs;
  if (aSlug !== bSlug) return aSlug < bSlug ? -1 : 1;
  return aLevel - bLevel;
}

async function buildVersionGroupFile(vg, gen, subjects) {
  const vgSet = new Set([vg]);
  // move name -> method -> Map(dedupeKey -> {entry, sortKey})
  const moveAccum = new Map();
  const droppedMethodCounts = new Map();
  const droppedMoveNames = new Set();

  for (const subject of subjects) {
    const data = readCachedPokemon(subject.pokemonId);
    if (!data) continue; // --dry-run only, see readCachedPokemon
    const { rows, droppedMethodsByVg } = extractRows(data, vgSet);
    const dropped = droppedMethodsByVg.get(vg);
    if (dropped) {
      for (const [method, count] of dropped) {
        droppedMethodCounts.set(method, (droppedMethodCounts.get(method) ?? 0) + count);
      }
    }
    for (const row of rows) {
      if (moveForGen(row.move, gen) === null) {
        droppedMoveNames.add(row.move);
        continue;
      }
      if (!moveAccum.has(row.move)) moveAccum.set(row.move, new Map());
      const methodMap = moveAccum.get(row.move);
      if (!methodMap.has(row.method)) methodMap.set(row.method, new Map());
      const entries = methodMap.get(row.method);
      const key = row.method === "level-up" ? `${subject.speciesId}|${subject.slug}|${row.level}` : `${subject.speciesId}|${subject.slug}`;
      if (entries.has(key)) continue;
      const slugField = subject.slug === "base" ? undefined : subject.slug;
      const entry = row.method === "level-up" ? (slugField === undefined ? [subject.speciesId, row.level] : [subject.speciesId, row.level, slugField]) : slugField === undefined ? [subject.speciesId] : [subject.speciesId, slugField];
      entries.set(key, { entry, key: entrySortKey(subject.speciesId, subject.slug, row.method === "level-up" ? row.level : null) });
    }
  }

  // Assemble the committed JSON shape: moves sorted by name; per move,
  // only non-empty methods, in LEARN_METHOD_ORDER; entries sorted by
  // (speciesId, slug, level).
  const moveNames = [...moveAccum.keys()].sort();
  const moves = {};
  let totalRows = 0;
  let totalFormRows = 0;
  const byMethod = { "level-up": 0, machine: 0, tutor: 0, egg: 0 };
  for (const moveName of moveNames) {
    const methodMap = moveAccum.get(moveName);
    const moveOut = {};
    for (const method of LEARN_METHOD_ORDER) {
      const entries = methodMap.get(method);
      if (!entries || entries.size === 0) continue;
      const sorted = [...entries.values()].sort(compareEntries).map((e) => e.entry);
      moveOut[method] = sorted;
      totalRows += sorted.length;
      byMethod[method] += sorted.length;
      totalFormRows += sorted.filter((e) => e.length === (method === "level-up" ? 3 : 2)).length;
    }
    if (Object.keys(moveOut).length > 0) moves[moveName] = moveOut;
  }

  return {
    file: {
      source: `PokeAPI /pokemon/{id} version_group_details (local cache ${CACHE_DIR}, captured ${FIXTURE_DATE})`,
      capturedAt: FIXTURE_DATE,
      versionGroup: vg,
      moves
    },
    stats: {
      moves: moveNames.length,
      rows: totalRows,
      byMethod,
      forms: totalFormRows,
      droppedMethods: Object.fromEntries([...droppedMethodCounts.entries()].sort()),
      droppedMoveNames: [...droppedMoveNames].sort()
    }
  };
}

// Consistency-oracle raw-row extraction for the fixed sample (gate check
// 4) -- same extractRows()/moveForGen() pipeline as the real build, kept
// separate so the oracle fixture is an independent-looking, directly
// inspectable snapshot (one flat row list per subject) rather than
// requiring the gate to re-derive it from the full by-move files.
function buildOracleEntry(subject, vgGenPairs) {
  const data = readCachedPokemon(subject.pokemonId);
  if (!data) return { rows: [] };
  const vgSet = new Set(vgGenPairs.map(([vg]) => vg));
  const { rows } = extractRows(data, vgSet);
  const genByVg = new Map(vgGenPairs);
  const kept = [];
  for (const row of rows) {
    if (moveForGen(row.move, genByVg.get(row.vg)) === null) continue;
    kept.push({ vg: row.vg, move: row.move, method: row.method, level: row.method === "level-up" ? row.level : null });
  }
  kept.sort((a, b) => (a.vg === b.vg ? (a.move === b.move ? a.method.localeCompare(b.method) : a.move.localeCompare(b.move)) : a.vg.localeCompare(b.vg)));
  return { rows: kept };
}

async function main() {
  const versionGroups = turnBasedVersionGroups();
  console.log(`Version groups to emit: ${versionGroups.length} -> ${versionGroups.join(", ")}`);
  for (const vg of versionGroups) {
    if (VERSION_GROUP_GEN[vg] == null) {
      throw new Error(`seed-learnset-index: no VERSION_GROUP_GEN entry for "${vg}"`);
    }
  }

  const base = baseSubjects();
  const forms = loadFormSubjects();
  console.log(`Species subjects: ${base.length}, form subjects: ${forms.length} (registry rows minus formId rows)`);
  const subjects = [...base, ...forms];

  mkdirSync(OUT_DIR, { recursive: true });

  const perVgStats = {};
  const globalDroppedMethods = new Map();
  const globalDroppedMoveNames = new Set();

  for (const vg of versionGroups) {
    const gen = VERSION_GROUP_GEN[vg];
    const { file, stats } = await buildVersionGroupFile(vg, gen, subjects);
    const outPath = join(OUT_DIR, `${vg}.json`);
    writeOut(outPath, JSON.stringify(file) + "\n", DRY_RUN);
    perVgStats[vg] = stats;
    for (const [method, count] of Object.entries(stats.droppedMethods)) {
      globalDroppedMethods.set(method, (globalDroppedMethods.get(method) ?? 0) + count);
    }
    for (const name of stats.droppedMoveNames) globalDroppedMoveNames.add(name);
    console.log(
      `  ${vg.padEnd(32)} moves=${stats.moves} rows=${stats.rows} forms=${stats.forms} byMethod=${JSON.stringify(stats.byMethod)} droppedMethods=${JSON.stringify(stats.droppedMethods)} droppedMoveNames=${stats.droppedMoveNames.length}`
    );
  }

  console.log(`\n=== GLOBAL DROPPED METHODS ===`);
  console.log(JSON.stringify(Object.fromEntries([...globalDroppedMethods.entries()].sort()), null, 2));
  console.log(`=== GLOBAL DROPPED MOVE NAMES (${globalDroppedMoveNames.size}) ===`);
  console.log(JSON.stringify([...globalDroppedMoveNames].sort()));

  const fixture = {
    capturedAt: FIXTURE_DATE,
    versionGroups,
    speciesScanned: base.length,
    varietiesScanned: forms.length,
    perVersionGroup: perVgStats,
    droppedMethods: Object.fromEntries([...globalDroppedMethods.entries()].sort()),
    droppedMoveNames: [...globalDroppedMoveNames].sort()
  };
  writeOut(FIXTURE_PATH, JSON.stringify(fixture, null, 2) + "\n", DRY_RUN);
  if (!DRY_RUN) console.log(`\nWrote ${FIXTURE_PATH}`);

  // --- Oracle fixture (gate check 4, offline mode) ---
  const vgGenPairs = versionGroups.map((vg) => [vg, VERSION_GROUP_GEN[vg]]);
  const registryBySlug = new Map(forms.map((f) => [f.slug, f]));
  const oracle = { capturedAt: FIXTURE_DATE, species: {}, forms: {} };
  for (const id of ORACLE_SPECIES_IDS) {
    const { rows } = buildOracleEntry({ slug: "base", pokemonId: id, speciesId: id }, vgGenPairs);
    oracle.species[String(id)] = rows;
  }
  for (const slug of ORACLE_FORM_SLUGS) {
    const subject = registryBySlug.get(slug);
    if (!subject) throw new Error(`seed-learnset-index: oracle sample slug "${slug}" not found in registry.json`);
    const { rows } = buildOracleEntry(subject, vgGenPairs);
    oracle.forms[slug] = { speciesId: subject.speciesId, pokemonId: subject.pokemonId, rows };
  }
  writeOut(ORACLE_FIXTURE_PATH, JSON.stringify(oracle, null, 2) + "\n", DRY_RUN);
  if (!DRY_RUN) console.log(`Wrote ${ORACLE_FIXTURE_PATH}`);

  if (!DRY_RUN) {
    const files = readdirSync(OUT_DIR).filter((f) => f.endsWith(".json"));
    console.log(`\nWrote ${files.length} version-group files to ${OUT_DIR}`);
  }
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
