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

const __dirname = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(
  readFileSync(join(__dirname, "..", "src", "data", "history", "type-changes.json"), "utf8")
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

console.log(report.join("\n"));

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL") || l.startsWith("WARN")).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
