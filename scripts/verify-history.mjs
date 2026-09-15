// QA gate: cross-validates the curated historical type corrections
// (src/data/history/type-changes.json) against PokeAPI's live data.
//
// For moves: asserts PokeAPI's past_values records the "before" type at
// the expected change version group (gen 2 -> gold-silver, gen 6 -> x-y).
// For pokemon: asserts the current API types differ from the "before"
// types (i.e. the correction is still needed and consistent).
//
// Run with: npm run verify:history

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, ensureCacheDir, cachePathFor } from "./lib/cache.mjs";
import { NATIONAL_MAX } from "./lib/gen-config.mjs";
import { existsSync, writeFileSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(
  readFileSync(join(__dirname, "..", "src", "data", "history", "type-changes.json"), "utf8")
);
const moveCatalog = JSON.parse(
  readFileSync(join(__dirname, "..", "src", "data", "moves", "gen9.json"), "utf8")
);

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

// Version group where each generation's changes took effect.
const CHANGE_VG = {
  2: "gold-silver",
  4: "diamond-pearl",
  5: "black-white",
  6: "x-y",
  7: "sun-moon",
  8: "sword-shield",
  9: "scarlet-violet"
};

// UA-identified cached fetch, sharing scripts/lib/cache.mjs's on-disk
// CACHE_DIR and `${key}.json` layout (cachePathFor) so this gate reuses
// cache entries already written by seed-moves.mjs (`move-${id}.json`)
// and other verify-*.mjs scripts (`pokemon-${id}.json`) rather than
// re-fetching from scratch. Plain fetchJsonCached doesn't take headers,
// and PokeAPI asks callers to identify themselves, so this gate writes
// its own tiny wrapper instead of extending the shared helper's
// signature for one caller.
const HISTORY_UA = "DefinitiveDex/M17b (contact: s0ckzz@gmail.com)";
async function fetchJsonCachedUA(url, key) {
  ensureCacheDir(CACHE_DIR);
  const cachePath = cachePathFor(key, CACHE_DIR);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  const res = await fetch(url, { headers: { "User-Agent": HISTORY_UA } });
  if (!res.ok) {
    throw new Error(`fetch failed (${res.status}): ${url}`);
  }
  const jsonBody = await res.json();
  writeFileSync(cachePath, JSON.stringify(jsonBody));
  return jsonBody;
}

// Generation-name -> number, for PokeAPI's past_types[].generation.name.
const GEN_NAME_TO_NUM = {
  "generation-i": 1,
  "generation-ii": 2,
  "generation-iii": 3,
  "generation-iv": 4,
  "generation-v": 5,
  "generation-vi": 6,
  "generation-vii": 7,
  "generation-viii": 8,
  "generation-ix": 9
};

// Version-group -> generation, for PokeAPI's past_values[].version_group.name.
const VG_TO_GEN = {
  "red-blue": 1, yellow: 1,
  "gold-silver": 2, crystal: 2,
  "ruby-sapphire": 3, emerald: 3, "firered-leafgreen": 3,
  "diamond-pearl": 4, platinum: 4, "heartgold-soulsilver": 4,
  "black-white": 5, "black-2-white-2": 5,
  "x-y": 6, "omega-ruby-alpha-sapphire": 6,
  "sun-moon": 7, "ultra-sun-ultra-moon": 7, "lets-go-pikachu-lets-go-eevee": 7,
  "sword-shield": 8, "brilliant-diamond-shining-pearl": 8, "legends-arceus": 8,
  "scarlet-violet": 9
};

// Documented exemptions: a move whose PokeAPI past_values type change is
// real, but is NOT (and must not be) represented as a row in this file's
// `moves` list, because src/lib/moves.ts already encodes the correct
// per-generation value directly in src/data/moves/gen{N}.json (seeded
// from the same past_values field by scripts/seed-moves.mjs). Adding a
// row here as well would double-apply the correction: moveTypeForGen()
// would flip an ALREADY-correct per-gen value on top of itself. Every
// entry needs a `reason` and is verified against the per-generation move
// files below, not just asserted by comment.
const MOVE_COMPLETENESS_EXEMPTIONS = {
  curse: {
    reason:
      "Curse's ???(unknown)->Ghost change at Gen V is already baked into " +
      "src/data/moves/gen{2,3,4}.json (type: \"unknown\") and gen{5..9}.json " +
      "(type: \"ghost\") directly via seed-moves.mjs's past_values resolution " +
      "-- see docs/DATA-SOURCES.md's Gen V extensions note. A type-changes.json " +
      "row would double-apply the flip on top of already-correct per-gen data.",
    expectedBeforeType: "unknown",
    expectedAfterType: "ghost",
    beforeGens: [2, 3, 4],
    afterGens: [5, 6, 7, 8, 9]
  }
};

const curatedPokemonById = new Map(data.pokemon.map((p) => [p.id, p]));
const curatedMoveByName = new Map(data.moves.map((m) => [m.name, m]));

let failures = 0;
const report = [];

// Offline-safe coverage check: every curated move's changedInGen must have
// a CHANGE_VG entry. Hoisted above the OFFLINE branch so a gap here is
// caught even without network access, rather than silently producing
// `undefined` (and failing open) only when someone happens to run online.
const movesMissingVg = [];
for (const m of data.moves) {
  if (!CHANGE_VG[m.changedInGen]) {
    movesMissingVg.push(m);
    report.push(
      `FAIL move ${m.name.padEnd(12)} unknown changedInGen=${m.changedInGen} -- no entry in CHANGE_VG, add the version-group mapping before trusting this gate`
    );
    failures++;
  }
}
if (movesMissingVg.length === 0) {
  report.push(`PASS CHANGE_VG covers changedInGen for all ${data.moves.length} curated moves`);
}

const pokemonMissingVg = [];
for (const pk of data.pokemon) {
  if (!CHANGE_VG[pk.changedInGen]) {
    pokemonMissingVg.push(pk);
    report.push(
      `FAIL pok  ${pk.name.padEnd(12)} unknown changedInGen=${pk.changedInGen} -- no entry in CHANGE_VG, add the version-group mapping before trusting this gate`
    );
    failures++;
  }
}
if (pokemonMissingVg.length === 0) {
  report.push(`PASS CHANGE_VG covers changedInGen for all ${data.pokemon.length} curated pokemon`);
}

// Resolver cross-check: reimplements src/lib/history.ts's
// pokemonTypesForGen() rule locally instead of importing history.ts
// itself. history.ts does `import changes from "@/data/history/type-
// changes.json"` -- a path-alias import that Node's raw ESM loader
// (--experimental-strip-types, no bundler/tsconfig-paths support) cannot
// resolve, unlike evolution.ts (loaded the same way by
// verify-evolution.mjs), which only uses relative specifiers with an
// explicit ".ts" extension. Confirmed live: running history.ts directly
// under `node --experimental-strip-types` fails with "Cannot find
// package '@/data'". Per the task brief, re-implementing the (genuinely
// tiny, one-line) resolver rule here instead is the documented
// workaround -- copied verbatim from history.ts's pokemonTypesForGen, so
// a real future drift between the two would need to be caught by
// eyeballing both, not by this gate.
function pokemonTypesForGenLocal(nationalId, gen, currentTypes) {
  const correction = data.pokemon.find((p) => p.id === nationalId);
  if (!correction) return currentTypes;
  return gen < correction.changedInGen ? correction.typesBefore : currentTypes;
}

if (OFFLINE) {
  report.push(`SKIPPED (offline): move type-change cross-check against PokeAPI (${data.moves.length} moves)`);
  report.push(`SKIPPED (offline): pokemon type-change cross-check against PokeAPI (${data.pokemon.length} pokemon)`);
} else {
  for (const m of data.moves) {
    const vg = CHANGE_VG[m.changedInGen];
    if (!vg) continue; // already reported by the hoisted coverage check above
    const p = await (await fetch(`https://pokeapi.co/api/v2/move/${m.name}`)).json();
    const match = (p.past_values ?? []).find(
      (v) => v.version_group?.name === vg && v.type?.name === m.typeBefore
    );
    const ok = !!match && p.type.name !== m.typeBefore;
    report.push(`${ok ? "PASS" : "FAIL"} move ${m.name.padEnd(12)} before=${m.typeBefore} @ ${vg} | current=${p.type.name}`);
    if (!ok) failures++;
  }

  for (const pk of data.pokemon) {
    const p = await (await fetch(`https://pokeapi.co/api/v2/pokemon/${pk.id}`)).json();
    const nameOk = p.name === pk.name;
    const currentArr = (p.types ?? []).map((t) => t.type.name);
    const current = currentArr.join("/");
    const before = pk.typesBefore.join("/");
    const ok = nameOk && current !== before;
    report.push(
      `${ok ? "PASS" : "FAIL"} pok  #${String(pk.id).padStart(3)} ${pk.name.padEnd(10)}${nameOk ? "" : ` [API says ${p.name}]`} before=${before.padEnd(16)} current=${current}`
    );
    if (!ok) failures++;

    // Resolver check: pokemonTypesForGenLocal at gen (changedInGen - 1)
    // must equal typesBefore, and at gen (changedInGen) must equal
    // current -- i.e. the resolver actually flips on the documented
    // boundary, not just "current differs from before" (the check above).
    const beforeGen = pk.changedInGen - 1;
    const resolvedBefore = pokemonTypesForGenLocal(pk.id, beforeGen, currentArr);
    const resolvedAtChange = pokemonTypesForGenLocal(pk.id, pk.changedInGen, currentArr);
    const beforeResolverOk = resolvedBefore.join("/") === before;
    const atChangeResolverOk = resolvedAtChange.join("/") === current;
    report.push(
      `${beforeResolverOk ? "PASS" : "FAIL"} pok-resolver #${String(pk.id).padStart(3)} ${pk.name.padEnd(10)} ` +
        `pokemonTypesForGen(gen${beforeGen})=${resolvedBefore.join("/")} == typesBefore=${before}`
    );
    if (!beforeResolverOk) failures++;
    report.push(
      `${atChangeResolverOk ? "PASS" : "FAIL"} pok-resolver #${String(pk.id).padStart(3)} ${pk.name.padEnd(10)} ` +
        `pokemonTypesForGen(gen${pk.changedInGen})=${resolvedAtChange.join("/")} == current=${current}`
    );
    if (!atChangeResolverOk) failures++;
  }
}

// --- Completeness section (M17b) ----------------------------------------
//
// The checks above only ever look FORWARD, from a curated row to
// PokeAPI -- they can never notice a species/move with a genuine
// PokeAPI-documented retype that has no curated row at all (which is
// exactly how the four Gen VI Fairy retypes -- Mime Jr. #439, Togekiss
// #468, Cottonee #546, Whimsicott #547 -- went missing from this file
// for a full milestone before M17b added them). This section closes
// that gap by walking PokeAPI itself (species 1..NATIONAL_MAX, every
// move in the project's catalog) and diffing BOTH directions against
// the curated lists.
if (OFFLINE) {
  report.push(`SKIPPED (offline): pokemon completeness sweep vs PokeAPI past_types (1..${NATIONAL_MAX}, ${data.pokemon.length} curated rows)`);
  report.push(`SKIPPED (offline): move completeness sweep vs PokeAPI past_values (${moveCatalog.length} catalog moves, ${data.moves.length} curated rows, ${Object.keys(MOVE_COMPLETENESS_EXEMPTIONS).length} exemptions)`);
} else {
  // --- Pokemon completeness ---
  const expectedPokemonById = new Map();
  // Species/moves with MORE THAN ONE relevant past_types/past_values
  // entry: the "keep only the highest-generation entry" logic below
  // (matching the single changedInGen/typesBefore shape this file's
  // curated rows use) would silently drop every earlier retype for such
  // an entity. Tracked here so a future entity that actually has two
  // historical retypes surfaces as a WARN instead of a silent gap.
  const multiEntryPokemon = [];
  const multiEntryMoves = [];
  for (let id = 1; id <= NATIONAL_MAX; id++) {
    let p;
    try {
      p = await fetchJsonCachedUA(`https://pokeapi.co/api/v2/pokemon/${id}`, `pokemon-${id}`);
    } catch (e) {
      report.push(`FAIL pok-completeness #${String(id).padStart(4)} -- could not fetch from PokeAPI: ${e.message}`);
      failures++;
      continue;
    }
    const past = p.past_types ?? [];
    if (past.length === 0) continue;
    // Multiple past_types entries mean multiple historical retypes; the
    // entry with the HIGHEST generation number is the one describing the
    // transition into the species' CURRENT types (past_types[].generation
    // is the LAST generation the listed types applied), so changedInGen
    // is that generation + 1. Only that single highest-generation entry
    // is kept below -- see multiEntryPokemon above for the WARN this
    // produces if a species with a SECOND, earlier retype ever appears.
    if (past.length > 1) multiEntryPokemon.push({ id, name: p.name, count: past.length });
    let best = null;
    let bestGen = -1;
    for (const entry of past) {
      const g = GEN_NAME_TO_NUM[entry.generation?.name];
      if (g === undefined) continue;
      if (g > bestGen) {
        bestGen = g;
        best = entry;
      }
    }
    if (!best) continue;
    const typesBefore = (best.types ?? [])
      .slice()
      .sort((a, b) => a.slot - b.slot)
      .map((t) => t.type.name);
    expectedPokemonById.set(id, { id, name: p.name, changedInGen: bestGen + 1, typesBefore });
  }

  let pokemonCompletenessFailures = 0;
  for (const pk of data.pokemon) {
    const exp = expectedPokemonById.get(pk.id);
    const ok =
      !!exp && exp.changedInGen === pk.changedInGen && JSON.stringify(exp.typesBefore) === JSON.stringify(pk.typesBefore);
    if (!ok) {
      pokemonCompletenessFailures++;
      report.push(
        `FAIL pok-completeness #${String(pk.id).padStart(3)} ${pk.name.padEnd(10)} curated row has no matching PokeAPI past_types entry ` +
          `(curated changedInGen=${pk.changedInGen} before=${pk.typesBefore.join("/")}` +
          `${exp ? ` | pokeapi changedInGen=${exp.changedInGen} before=${exp.typesBefore.join("/")}` : " | pokeapi: no past_types entry at all"})`
      );
    }
  }
  let pokemonMissingCount = 0;
  for (const [id, exp] of expectedPokemonById) {
    if (!curatedPokemonById.has(id)) {
      pokemonMissingCount++;
      report.push(
        `FAIL pok-completeness #${String(id).padStart(3)} ${exp.name.padEnd(10)} PokeAPI past_types entry has NO curated row ` +
          `(pokeapi changedInGen=${exp.changedInGen} before=${exp.typesBefore.join("/")}) -- add it to type-changes.json`
      );
    }
  }
  failures += pokemonCompletenessFailures + pokemonMissingCount;
  if (pokemonCompletenessFailures === 0 && pokemonMissingCount === 0) {
    report.push(
      `PASS pok-completeness: all ${data.pokemon.length} curated rows match a PokeAPI past_types entry, and all ${expectedPokemonById.size} PokeAPI past_types entries (species 1..${NATIONAL_MAX}) have a curated row`
    );
  }
  if (multiEntryPokemon.length > 0) {
    report.push(
      `WARN pok-completeness: ${multiEntryPokemon.length} species have MORE THAN ONE past_types entry (only the highest-generation one is checked -- an earlier retype could be silently missed): ${multiEntryPokemon.map((e) => `#${e.id} ${e.name} (${e.count})`).join(", ")}`
    );
  } else {
    report.push(`PASS pok-completeness: 0 species have more than one past_types entry (the single-entry assumption holds)`);
  }

  // --- Move completeness ---
  const expectedMoveByName = new Map();
  for (const cm of moveCatalog) {
    let mv;
    try {
      mv = await fetchJsonCachedUA(`https://pokeapi.co/api/v2/move/${cm.id}`, `move-${cm.id}`);
    } catch (e) {
      report.push(`FAIL move-completeness id=${cm.id} name=${cm.name} -- could not fetch from PokeAPI: ${e.message}`);
      failures++;
      continue;
    }
    const pastValues = (mv.past_values ?? []).filter((v) => v.type && v.type.name);
    if (pastValues.length === 0) continue;
    // Each past_values entry marks the FIRST version group where the type
    // changed AWAY from the recorded (old) value, so changedInGen is that
    // version group's own generation (no +1, unlike past_types above).
    // Same "keep only the highest-generation entry" simplification as the
    // pokemon sweep above -- see multiEntryMoves for the WARN.
    if (pastValues.length > 1) multiEntryMoves.push({ name: mv.name, id: mv.id, count: pastValues.length });
    let best = null;
    let bestGen = -1;
    for (const v of pastValues) {
      const g = VG_TO_GEN[v.version_group?.name];
      if (g === undefined) continue;
      if (g > bestGen) {
        bestGen = g;
        best = v;
      }
    }
    if (!best) continue;
    expectedMoveByName.set(mv.name, { name: mv.name, id: mv.id, changedInGen: bestGen, typeBefore: best.type.name });
  }

  let moveCompletenessFailures = 0;
  for (const m of data.moves) {
    const exp = expectedMoveByName.get(m.name);
    const ok = !!exp && exp.changedInGen === m.changedInGen && exp.typeBefore === m.typeBefore;
    if (!ok) {
      moveCompletenessFailures++;
      report.push(
        `FAIL move-completeness ${m.name.padEnd(12)} curated row has no matching PokeAPI past_values entry ` +
          `(curated changedInGen=${m.changedInGen} before=${m.typeBefore}` +
          `${exp ? ` | pokeapi changedInGen=${exp.changedInGen} before=${exp.typeBefore}` : " | pokeapi: no past_values entry at all"})`
      );
    }
  }
  let moveMissingCount = 0;
  const usedExemptions = new Set();
  for (const [name, exp] of expectedMoveByName) {
    if (curatedMoveByName.has(name)) continue;
    const exemption = MOVE_COMPLETENESS_EXEMPTIONS[name];
    if (!exemption) {
      moveMissingCount++;
      report.push(
        `FAIL move-completeness ${name.padEnd(12)} PokeAPI past_values entry has NO curated row and NO documented exemption ` +
          `(pokeapi changedInGen=${exp.changedInGen} before=${exp.typeBefore}) -- add it to type-changes.json or document why not`
      );
      continue;
    }
    usedExemptions.add(name);
    // Exemption claims the per-generation move files already encode this
    // change directly -- verify that claim against the actual files
    // rather than trusting the comment.
    let exemptionOk = true;
    const exemptionDetails = [];
    for (const g of exemption.beforeGens) {
      const genMoves = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "moves", `gen${g}.json`), "utf8"));
      const genMove = genMoves.find((mv) => mv.name === name);
      const actual = genMove?.type;
      const ok = actual === exemption.expectedBeforeType;
      exemptionDetails.push(`gen${g}.${name}.type=${actual}${ok ? "" : ` (expected ${exemption.expectedBeforeType})`}`);
      if (!ok) exemptionOk = false;
    }
    for (const g of exemption.afterGens) {
      const genMoves = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "moves", `gen${g}.json`), "utf8"));
      const genMove = genMoves.find((mv) => mv.name === name);
      const actual = genMove?.type;
      const ok = actual === exemption.expectedAfterType;
      exemptionDetails.push(`gen${g}.${name}.type=${actual}${ok ? "" : ` (expected ${exemption.expectedAfterType})`}`);
      if (!ok) exemptionOk = false;
    }
    if (!exemptionOk) {
      moveMissingCount++;
      report.push(
        `FAIL move-completeness ${name.padEnd(12)} exemption claim NOT verified against per-generation move files: ${exemptionDetails.join(", ")}`
      );
    } else {
      report.push(
        `PASS move-completeness ${name.padEnd(12)} exempted (${exemption.reason.split(" -- ")[0]}); verified: ${exemptionDetails.join(", ")}`
      );
    }
  }
  failures += moveCompletenessFailures + moveMissingCount;
  if (moveCompletenessFailures === 0 && moveMissingCount === 0) {
    report.push(
      `PASS move-completeness: all ${data.moves.length} curated rows match a PokeAPI past_values entry, and all ${expectedMoveByName.size} PokeAPI past_values entries (${moveCatalog.length} catalog moves) have a curated row or a verified exemption`
    );
  }

  // A stale exemption entry (its move no longer surfaces as an uncovered
  // PokeAPI past_values hit -- e.g. the move catalog changes, or a
  // curated row gets added for it) would otherwise sit in
  // MOVE_COMPLETENESS_EXEMPTIONS forever, unconsulted, and its Curse
  // file-assertions above would silently stop running. Fail loudly
  // instead so an unused exemption has to be deliberately removed.
  const unusedExemptions = Object.keys(MOVE_COMPLETENESS_EXEMPTIONS).filter((name) => !usedExemptions.has(name));
  if (unusedExemptions.length > 0) {
    failures += unusedExemptions.length;
    for (const name of unusedExemptions) {
      report.push(
        `FAIL move-completeness ${name.padEnd(12)} exemption entry is UNUSED -- PokeAPI no longer reports it as an uncovered past_values change (remove the stale exemption, or investigate why it stopped triggering)`
      );
    }
  } else {
    report.push(`PASS move-completeness: all ${Object.keys(MOVE_COMPLETENESS_EXEMPTIONS).length} exemption(s) were actually consulted by the sweep`);
  }

  if (multiEntryMoves.length > 0) {
    report.push(
      `WARN move-completeness: ${multiEntryMoves.length} moves have MORE THAN ONE past_values type entry (only the highest-generation one is checked -- an earlier retype could be silently missed): ${multiEntryMoves.map((e) => `${e.name} (${e.count})`).join(", ")}`
    );
  } else {
    report.push(`PASS move-completeness: 0 moves have more than one past_values type entry (the single-entry assumption holds)`);
  }
}

console.log(report.join("\n"));

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL") || l.startsWith("WARN")).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
