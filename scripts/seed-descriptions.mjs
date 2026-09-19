// U6 Part A -- seeds src/data/descriptions/moves/<vg>.json (21 turn-based
// version groups, mirroring scripts/seed-learnset-index.mjs's own
// GAMES-derived vg list) and src/data/descriptions/abilities/<vg>.json
// (the subset of those 21 whose games have abilities, per
// gameHasAbilities -- 15 files) from the LOCAL PokeAPI cache only
// (scripts/lib/cache.mjs's CACHE_DIR; never a live fetch -- every
// `ability-<name>.json` (284) and `move-<id>.json` (919) this script
// needs is already cached, per the plan's own measured facts).
//
// These files back src/lib/descriptions.ts's `moveDescriptionsForGame` /
// `abilityDescriptionsForGame` / `moveDescription` / `abilityDescription`
// (U6 plan contract) -- generation-accurate ability/move tooltip text,
// English only (PokeAPI has no pt-BR flavor text for either, same gap
// FlavorText.tsx already discloses via `flavorEnglishOnly`).
//
// Coverage (plan): every move in src/data/moves/gen<N>.json for a vg's
// own generation (NOT movesForGame-filtered -- that per-game roster/
// override filter is applied at RUNTIME by src/lib/descriptions.ts,
// mirroring src/lib/learnset-index.ts's own "seed everything, filter at
// read time" split); every ability appearing in src/data/gen/gen<N>.json's
// `abilities[].name` column for that generation (gen 1-2 have none --
// abilities didn't exist yet -- so no ability file is emitted for a gen
// 1-2 vg, which is moot anyway since gen 1-2 games all have
// capabilities.hasAbilities: false and are excluded from ABILITY_VGS
// below by construction).
//
// Resolution order for a (name, vg) pair, EXACTLY per the plan's prose:
// the vg's own English flavor text if present; else the nearest OTHER
// vg's English flavor text, searched in this bucket order: (1) same
// generation, (2) earlier generations (latest generation first), (3)
// later generations (earliest generation first). The plan states a
// within-generation tiebreak ("later vg first") only for bucket 1 --
// this script applies that SAME tiebreak (prefer the more recently
// released version group within a generation) uniformly across all three
// buckets too, as the natural extension of "prefer generation-accurate,
// more-recent text over older text" the plan's own bucket ordering is
// built on. Called out here as a decision made by this task, not
// specified verbatim by the plan. The candidate pool for every bucket is
// restricted to the SAME 21 (moves) / 15 (abilities) version groups this
// script emits files for -- not the full set of PokeAPI version groups a
// move/ability's flavor_text_entries can name -- so `from` is always a
// value the `Description.from` contract (VersionGroupName | "legends-za")
// can hold.
//
// For an ABILITY with no English flavor text in any of the 15 tracked
// version groups (only possible in principle -- not observed in this
// run's own data, see the fixture manifest's `abilitiesFellBackToEffect`
// list, reported empty or populated, not assumed), this script falls
// back to `effect_entries[en].short_effect` -- per the plan -- with
// `from` set to the TARGET vg itself (not a borrowed vg): a generic,
// version-independent effect description is not "borrowed" from another
// game's flavor text, so it is treated as native to whichever vg asked
// for it. This is a decision made by this task, not specified verbatim
// by the plan, called out here and in the final report. MOVES have no
// short_effect fallback (the plan specifies that only for abilities) --
// a move that cannot resolve ANY candidate is investigated (a live
// PokeAPI re-fetch of the first offender, `blazing-torque`/id 896, done
// during this task, confirmed to STILL return `flavor_text_entries: []`
// and `effect_entries: []` -- not a stale-cache artifact), not silently
// invented. The five "Torque" moves (blazing-torque, combat-torque,
// magical-torque, noxious-torque, wicked-torque -- Scarlet/Violet's The
// Indigo Disk DLC Paradox-signature moves, gen9 only) have ZERO PokeAPI
// text in ANY language for either field, confirmed both from this task's
// local cache and a live re-fetch -- a genuine upstream gap, not a bug
// in this script's fallback search. These five are OMITTED from every
// move-description file's `entries` (never given fabricated text) and
// reported by name in the fixture manifest's `movesWithNoUpstreamText`
// list; `moveDescription()` returns `null` for them (a legitimate,
// disclosed case for that function's `Description | null` signature),
// and `verify-descriptions.mjs`'s coverage check carries a small, cited
// allowlist for exactly this set rather than either crashing the seeder
// or asserting a false 100% coverage claim.
//
// Text cleaning: identical rule to src/components/detail/FlavorText.tsx's
// `cleanFlavorText` (form-feed / newline / soft-hyphen control chars ->
// space, collapse whitespace runs, trim) -- re-implemented here rather
// than imported (that component is a "use client" file Part B owns; this
// seed script does not import client components).
//
// Determinism: output is minified JSON with entries sorted by key, LF,
// trailing newline. A second run over the same cache produces
// byte-identical files (verified as part of this task's own verification
// pass, not simply asserted here).
//
// Run with: npm run seed:descriptions (supports --dry-run). Already
// carries --experimental-strip-types --import ./scripts/lib/alias-hook.mjs
// (same as scripts/seed-learnset-index.mjs) so it can import the real
// src/lib/games.ts / version-groups.ts modules instead of forking their
// logic; the self-reexec block below makes a bare `node scripts/
// seed-descriptions.mjs` invocation work too (verify-seeders.mjs's own
// --dry-run smoke check spawns every seed-*.mjs script bare, with no
// extra flags -- same reasoning as seed-learnset-index.mjs's own header
// comment).

import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { CACHE_DIR, isDryRun, handleSeedResult, writeOut } from "./lib/cache.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

if (!process.env.SEED_DESCRIPTIONS_ALIAS_HOOK_ACTIVE) {
  const aliasHookUrl = pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href;
  const result = spawnSync(
    process.execPath,
    ["--import", aliasHookUrl, __filename, ...process.argv.slice(2)],
    { stdio: "inherit", env: { ...process.env, SEED_DESCRIPTIONS_ALIAS_HOOK_ACTIVE: "1" } }
  );
  process.exit(result.status ?? 1);
}

const { GAMES, gameHasAbilities } = await import(pathToFileURL(join(__dirname, "..", "src", "lib", "games.ts")).href);
const { VERSION_GROUP_GEN } = await import(pathToFileURL(join(__dirname, "..", "src", "lib", "version-groups.ts")).href);

const DRY_RUN = isDryRun();
const ROOT = join(__dirname, "..");
const MOVES_OUT_DIR = join(ROOT, "src", "data", "descriptions", "moves");
const ABILITIES_OUT_DIR = join(ROOT, "src", "data", "descriptions", "abilities");
const FIXTURES_DIR = join(ROOT, "scripts", "fixtures");
const FIXTURE_DATE = "2026-09-19";
const FIXTURE_PATH = join(FIXTURES_DIR, `descriptions-${FIXTURE_DATE}.json`);

// --- Text cleaning (mirrors FlavorText.tsx's cleanFlavorText exactly) ---
const CONTROL_CHARS = new RegExp("[" + String.fromCharCode(12) + String.fromCharCode(10) + String.fromCharCode(173) + "]", "g");
function cleanText(text) {
  return text.replace(CONTROL_CHARS, " ").replace(/ {2,}/g, " ").trim();
}

// --- Version-group universe (same derivation as seed-learnset-index.mjs) ---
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
const MOVE_VGS = turnBasedVersionGroups();

// Ability-tracked vgs: the subset of MOVE_VGS with >=1 registered game
// (of that vg) whose capabilities.hasAbilities is true.
function abilityVersionGroups() {
  const hasAbilitiesByVg = new Map();
  for (const game of GAMES) {
    if (game.moveSchema === "real-time") continue;
    if (!hasAbilitiesByVg.has(game.versionGroupName)) hasAbilitiesByVg.set(game.versionGroupName, false);
    if (gameHasAbilities(game)) hasAbilitiesByVg.set(game.versionGroupName, true);
  }
  return MOVE_VGS.filter((vg) => hasAbilitiesByVg.get(vg) === true);
}
const ABILITY_VGS = abilityVersionGroups();

for (const vg of [...MOVE_VGS, ...ABILITY_VGS]) {
  if (VERSION_GROUP_GEN[vg] == null) throw new Error(`seed-descriptions: no VERSION_GROUP_GEN entry for "${vg}"`);
}

// --- Fallback order builder (see header comment for the bucket rules) ---
// Precomputes, for each tracked vg list, a Map(vg -> orderedCandidateList)
// where orderedCandidateList excludes vg itself.
function buildFallbackOrders(orderedVgs) {
  const gensPresent = [...new Set(orderedVgs.map((vg) => VERSION_GROUP_GEN[vg]))].sort((a, b) => a - b);
  function laterFirstWithinGen(gen) {
    return orderedVgs.filter((vg) => VERSION_GROUP_GEN[vg] === gen).slice().reverse();
  }
  const orders = new Map();
  for (const target of orderedVgs) {
    const targetGen = VERSION_GROUP_GEN[target];
    const order = [];
    order.push(...laterFirstWithinGen(targetGen).filter((vg) => vg !== target));
    const earlierGens = gensPresent.filter((g) => g < targetGen).sort((a, b) => b - a);
    for (const g of earlierGens) order.push(...laterFirstWithinGen(g));
    const laterGens = gensPresent.filter((g) => g > targetGen).sort((a, b) => a - b);
    for (const g of laterGens) order.push(...laterFirstWithinGen(g));
    orders.set(target, order);
  }
  return orders;
}
const MOVE_FALLBACK_ORDERS = buildFallbackOrders(MOVE_VGS);
const ABILITY_FALLBACK_ORDERS = buildFallbackOrders(ABILITY_VGS);

// --- Cache reads ---
const cacheReadCache = new Map();
function readCache(key) {
  if (cacheReadCache.has(key)) return cacheReadCache.get(key);
  const path = join(CACHE_DIR, `${key}.json`);
  if (!existsSync(path)) {
    if (DRY_RUN) {
      cacheReadCache.set(key, null);
      return null;
    }
    throw new Error(`seed-descriptions: no cache entry for "${key}" (expected at ${path})`);
  }
  const data = JSON.parse(readFileSync(path, "utf8"));
  cacheReadCache.set(key, data);
  return data;
}

// Builds a Map(versionGroupName -> englishFlavorText) from a cached
// move/ability record's flavor_text_entries, first-match-wins per vg
// (PokeAPI records are not observed to carry >1 English entry for the
// same version group for either resource type).
function flavorTextByVg(record) {
  const map = new Map();
  for (const entry of record.flavor_text_entries ?? []) {
    if (entry.language?.name !== "en") continue;
    const vg = entry.version_group?.name;
    if (!vg || map.has(vg)) continue;
    map.set(vg, entry.flavor_text);
  }
  return map;
}
function shortEffectEn(record) {
  const entry = (record.effect_entries ?? []).find((e) => e.language?.name === "en");
  return entry?.short_effect ?? null;
}

// Resolves one (name, targetVg) pair. `record` is the cached raw PokeAPI
// record (move-<id>.json or ability-<name>.json). Returns
// { text, from, usedEffectFallback } or null if nothing resolves at all
// (moves: hard error at the call site; abilities: this only happens if
// shortEffect is also null, which would itself be a hard error).
function resolveDescription(record, targetVg, fallbackOrder) {
  const byVg = flavorTextByVg(record);
  if (byVg.has(targetVg)) {
    return { text: cleanText(byVg.get(targetVg)), from: targetVg, usedEffectFallback: false };
  }
  for (const candidate of fallbackOrder) {
    if (byVg.has(candidate)) {
      return { text: cleanText(byVg.get(candidate)), from: candidate, usedEffectFallback: false };
    }
  }
  return null;
}

function sortedEntries(obj) {
  const out = {};
  for (const key of Object.keys(obj).sort()) out[key] = obj[key];
  return out;
}

// --- Moves ---
// Known, investigated PokeAPI gap (see this file's header comment): these
// five gen9-only moves have ZERO flavor_text_entries/effect_entries in
// ANY language, confirmed both from the local cache and a live re-fetch
// during this task. Never given fabricated text -- omitted from
// `entries` and reported by name instead.
const KNOWN_NO_TEXT_MOVES = new Set(["blazing-torque", "combat-torque", "magical-torque", "noxious-torque", "wicked-torque"]);

async function buildMoveFile(vg) {
  const gen = VERSION_GROUP_GEN[vg];
  const genMoves = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", `gen${gen}.json`), "utf8"));
  const fallbackOrder = MOVE_FALLBACK_ORDERS.get(vg);
  const entries = {};
  let nativeCount = 0;
  const fallbackHistogram = {};
  const noTextMoveNames = [];
  for (const move of genMoves) {
    const record = readCache(`move-${move.id}`);
    if (!record) continue; // --dry-run only
    const resolved = resolveDescription(record, vg, fallbackOrder);
    if (!resolved) {
      if (!KNOWN_NO_TEXT_MOVES.has(move.name)) {
        throw new Error(
          `seed-descriptions: move "${move.name}" (id ${move.id}) has no English flavor text in any of the 21 tracked version groups for vg "${vg}" -- NOT one of the known KNOWN_NO_TEXT_MOVES exceptions; investigate before adding it there`
        );
      }
      noTextMoveNames.push(move.name);
      continue; // omitted from entries entirely -- see header comment
    }
    entries[move.name] = { text: resolved.text, from: resolved.from };
    if (resolved.from === vg) nativeCount++;
    else fallbackHistogram[resolved.from] = (fallbackHistogram[resolved.from] ?? 0) + 1;
  }
  const file = {
    source: `PokeAPI /move/{id} flavor_text_entries (local cache ${CACHE_DIR}, captured ${FIXTURE_DATE})`,
    capturedAt: FIXTURE_DATE,
    versionGroup: vg,
    entries: sortedEntries(entries)
  };
  return {
    file,
    stats: {
      count: genMoves.length,
      native: nativeCount,
      fallback: genMoves.length - nativeCount - noTextMoveNames.length,
      fallbackHistogram,
      noTextMoveNames
    }
  };
}

// --- Abilities ---
function abilityNamesForGen(gen) {
  const genData = JSON.parse(readFileSync(join(ROOT, "src", "data", "gen", `gen${gen}.json`), "utf8"));
  const names = new Set();
  for (const species of genData) {
    for (const ability of species.abilities ?? []) names.add(ability.name);
  }
  return [...names].sort();
}

async function buildAbilityFile(vg) {
  const gen = VERSION_GROUP_GEN[vg];
  const abilityNames = abilityNamesForGen(gen);
  const fallbackOrder = ABILITY_FALLBACK_ORDERS.get(vg);
  const entries = {};
  let nativeCount = 0;
  let effectFallbackCount = 0;
  const fallbackHistogram = {};
  const effectFallbackNames = [];
  for (const name of abilityNames) {
    const record = readCache(`ability-${name}`);
    if (!record) continue; // --dry-run only
    let resolved = resolveDescription(record, vg, fallbackOrder);
    if (!resolved) {
      const effect = shortEffectEn(record);
      if (effect === null) {
        throw new Error(`seed-descriptions: ability "${name}" has no English flavor text in any of the 15 tracked version groups AND no English short_effect -- cannot resolve any description`);
      }
      resolved = { text: cleanText(effect), from: vg, usedEffectFallback: true };
      effectFallbackCount++;
      effectFallbackNames.push(name);
    }
    entries[name] = { text: resolved.text, from: resolved.from };
    if (resolved.usedEffectFallback || resolved.from === vg) nativeCount++;
    else fallbackHistogram[resolved.from] = (fallbackHistogram[resolved.from] ?? 0) + 1;
  }
  const file = {
    source: `PokeAPI /ability/{name} flavor_text_entries, falling back to effect_entries[en].short_effect when no flavor text exists anywhere in the tracked version groups (local cache ${CACHE_DIR}, captured ${FIXTURE_DATE})`,
    capturedAt: FIXTURE_DATE,
    versionGroup: vg,
    entries: sortedEntries(entries)
  };
  return {
    file,
    stats: {
      count: abilityNames.length,
      native: nativeCount - effectFallbackCount,
      fallback: abilityNames.length - nativeCount,
      effectFallback: effectFallbackCount,
      fallbackHistogram,
      effectFallbackNames
    }
  };
}

async function main() {
  console.log(`Move version groups (${MOVE_VGS.length}): ${MOVE_VGS.join(", ")}`);
  console.log(`Ability version groups (${ABILITY_VGS.length}): ${ABILITY_VGS.join(", ")}`);

  mkdirSync(MOVES_OUT_DIR, { recursive: true });
  mkdirSync(ABILITIES_OUT_DIR, { recursive: true });

  const moveStats = {};
  const movesWithNoUpstreamText = {};
  for (const vg of MOVE_VGS) {
    const { file, stats } = await buildMoveFile(vg);
    writeOut(join(MOVES_OUT_DIR, `${vg}.json`), JSON.stringify(file) + "\n", DRY_RUN);
    moveStats[vg] = stats;
    if (stats.noTextMoveNames.length > 0) movesWithNoUpstreamText[vg] = stats.noTextMoveNames;
    console.log(
      `  moves/${vg}.json`.padEnd(46) +
        ` count=${stats.count} native=${stats.native} fallback=${stats.fallback} noText=${stats.noTextMoveNames.length} histogram=${JSON.stringify(stats.fallbackHistogram)}`
    );
  }

  const abilityStats = {};
  const abilitiesFellBackToEffect = {};
  for (const vg of ABILITY_VGS) {
    const { file, stats } = await buildAbilityFile(vg);
    writeOut(join(ABILITIES_OUT_DIR, `${vg}.json`), JSON.stringify(file) + "\n", DRY_RUN);
    abilityStats[vg] = stats;
    if (stats.effectFallbackNames.length > 0) abilitiesFellBackToEffect[vg] = stats.effectFallbackNames;
    console.log(
      `  abilities/${vg}.json`.padEnd(46) +
        ` count=${stats.count} native=${stats.native} fallback=${stats.fallback} effectFallback=${stats.effectFallback} histogram=${JSON.stringify(stats.fallbackHistogram)}`
    );
  }

  const fixture = {
    capturedAt: FIXTURE_DATE,
    moveVersionGroups: MOVE_VGS,
    abilityVersionGroups: ABILITY_VGS,
    moves: moveStats,
    abilities: abilityStats,
    abilitiesFellBackToEffect,
    movesWithNoUpstreamText
  };
  writeOut(FIXTURE_PATH, JSON.stringify(fixture, null, 2) + "\n", DRY_RUN);
  if (!DRY_RUN) {
    console.log(`\nWrote ${FIXTURE_PATH}`);
    const moveFiles = readdirSync(MOVES_OUT_DIR).filter((f) => f.endsWith(".json"));
    const abilityFiles = readdirSync(ABILITIES_OUT_DIR).filter((f) => f.endsWith(".json"));
    console.log(`Wrote ${moveFiles.length} move description files, ${abilityFiles.length} ability description files.`);
  }
  console.log(`\nAbilities that fell back to short_effect: ${JSON.stringify(abilitiesFellBackToEffect)}`);
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
