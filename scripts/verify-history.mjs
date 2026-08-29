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
const CHANGE_VG = { 2: "gold-silver", 6: "x-y" };

let failures = 0;
const report = [];

if (OFFLINE) {
  report.push(`SKIPPED (offline): move type-change cross-check against PokeAPI (${data.moves.length} moves)`);
  report.push(`SKIPPED (offline): pokemon type-change cross-check against PokeAPI (${data.pokemon.length} pokemon)`);
} else {
  for (const m of data.moves) {
    const p = await (await fetch(`https://pokeapi.co/api/v2/move/${m.name}`)).json();
    const vg = CHANGE_VG[m.changedInGen];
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
    const current = (p.types ?? []).map((t) => t.type.name).join("/");
    const before = pk.typesBefore.join("/");
    const ok = nameOk && current !== before;
    report.push(
      `${ok ? "PASS" : "FAIL"} pok  #${String(pk.id).padStart(3)} ${pk.name.padEnd(10)}${nameOk ? "" : ` [API says ${p.name}]`} before=${before.padEnd(16)} current=${current}`
    );
    if (!ok) failures++;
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
