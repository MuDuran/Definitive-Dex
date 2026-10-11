// Single ordered runner for every verify:* gate, replacing the duplicated
// "&&"-chained package.json scripts (which meant editing two near-
// identical lines any time a gate was added/reordered, and gave no timing
// or summary output). Same semantics as the old chains: run each gate in
// order, stop at the first non-zero exit and propagate that exit code,
// forward --offline to every gate.
//
// Run with: node scripts/verify-all.mjs [--offline]

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

// Same order as the previous verify:all / verify:offline "&&" chains in
// package.json.
const GATES = [
  "history",
  "dex",
  "sprites",
  "stats",
  "abilities",
  "moves",
  "learnsets",
  "learnset-index",
  "descriptions",
  "evolution",
  "tms",
  "type-chart",
  "capabilities",
  "dex-routing",
  "dex-views",
  "availability",
  "seeders",
  "forms",
  "form-availability",
  "exclusives",
  "preview",
  "catch-map"
];

// Most gates run as plain `node scripts/verify-<gate>.mjs`. A gate that
// needs extra Node flags (e.g. dex-routing imports the real .ts source
// via --experimental-strip-types and the "@/" alias hook) lists its extra
// leading args here; they're inserted before the script path.
const GATE_NODE_ARGS = {
  "dex-routing": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  "availability": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  "dex-views": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  // M15-B4: both gates now dynamically import a src/lib/*.ts module that
  // itself uses "@/..." aliased imports (moves.ts -> "@/lib/games.ts" +
  // "@/data/moves/*.json"; learnsets.ts -> "@/data/learnsets/legends-za.json"),
  // same reason dex-routing/availability need this pair of flags above.
  "moves": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  "learnsets": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  // U5: dynamically imports src/lib/learnset-index.ts (itself "@/..."-
  // aliased, plus games.ts/moves.ts/gen-mechanics.ts/version-groups.ts/
  // forms/registry.ts/availability.ts/learnsets.ts/forms/learnsets.ts/
  // tms.ts) for its own structural checks and runtime unit-drive of
  // `learnersForMove` -- same reason as the gates above.
  "learnset-index": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  // U6: dynamically imports src/lib/descriptions.ts (itself "@/..."-
  // aliased, plus games.ts/version-groups.ts/moves.ts for its coverage
  // check) -- same reason as the gates above.
  descriptions: [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  // M17-B: imports src/lib/exclusives.ts, games.ts, availability.ts and
  // forms/registry.ts, all "@/..."-aliased -- same reason as the gates
  // above.
  "exclusives": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  // M18-2: the new battleFormsForGame regression-snapshot gate dynamically
  // imports src/lib/forms/battle.ts (itself "@/..."-aliased) and
  // src/lib/games.ts -- same reason as the gates above.
  "forms": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  // M18-3: the new overlay gender-split coverage dynamically imports
  // src/lib/evolution-overlay.ts, which itself imports src/lib/dex.ts
  // and src/lib/availability.ts -- both "@/..."-aliased -- same reason
  // as the gates above. evolution.ts/games.ts alone (this gate's
  // pre-M18-3 imports) have zero "@/" imports and were handled by this
  // script's own self-reexec-with-strip-types fallback (loadEvolutionLib);
  // that fallback has no alias-hook, so it cannot satisfy the NEW
  // evolution-overlay.ts import chain on its own.
  "evolution": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  // U1: the design-preview gate dynamically imports src/lib/games.ts,
  // dex.ts, history.ts, forms.ts, tms.ts, moves.ts and type-chart.ts (all
  // "@/..."-aliased) to re-run the old verify-preview-data.mjs contract --
  // same reason as the gates above.
  "preview": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ],
  "catch-map": [
    "--experimental-strip-types",
    "--import",
    pathToFileURL(join(__dirname, "lib", "alias-hook.mjs")).href
  ]
};

const results = [];
let failedGate = null;
let failedCode = 0;

for (const gate of GATES) {
  const scriptPath = join(__dirname, `verify-${gate}.mjs`);
  const nodeArgs = GATE_NODE_ARGS[gate] ?? [];
  const args = OFFLINE ? [...nodeArgs, scriptPath, "--offline"] : [...nodeArgs, scriptPath];

  const start = Date.now();
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  const seconds = (Date.now() - start) / 1000;

  const status = result.status ?? 1;
  results.push({ gate, status, seconds });

  if (status !== 0) {
    failedGate = gate;
    failedCode = status;
    break;
  }
}

// --- summary table ---

console.log("\nverify:all summary");
console.log("-------------------");
for (const { gate, status, seconds } of results) {
  const label = status === 0 ? "PASS" : "FAIL";
  console.log(`${label.padEnd(4)} ${gate.padEnd(12)} ${seconds.toFixed(2)}s`);
}
if (failedGate) {
  const skipped = GATES.slice(results.length);
  for (const gate of skipped) {
    console.log(`SKIP ${gate.padEnd(12)} (not run -- ${failedGate} failed first)`);
  }
  console.log(`\n${failedGate} gate failed (exit ${failedCode}) -- stopping.`);
  process.exit(failedCode);
}

console.log(`\nAll ${GATES.length} gates passed.`);
process.exit(0);
