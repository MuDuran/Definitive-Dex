// QA gate: validates src/lib/evolution.ts's filterChainForGen() against live
// PokeAPI data for Gens I-III.
//
// Run with: node scripts/verify-evolution.mjs
//   (or, when this Node build doesn't strip TypeScript types by default,
//   this script re-execs itself with --experimental-strip-types
//   automatically -- no manual flag needed either way.)
//
// Two layers of checks:
//   1. Named cases -- hand-picked chains whose gen-by-gen shape is known
//      (babies added later, evolutions added later, branching, item/trade/
//      happiness/beauty methods).
//   2. Sweep -- every species id 1-386: for each gen, every stage returned
//      by filterChainForGen must have a speciesId within that gen's cap.
//
// Responses are cached to disk (scripts/lib/cache.mjs's CACHE_DIR, override
// with POKEAPI_CACHE_DIR) since the sweep touches ~200 unique evolution
// chains plus up to 386 species lookups.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { GEN_MAX_SPECIES, NATIONAL_MAX, TARGET_GENS } from "./lib/gen-config.mjs";
import { fetchJsonCached } from "./lib/cache.mjs";

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

// --- self-re-exec with --experimental-strip-types if this Node build needs it ---

async function loadEvolutionLib() {
  const modUrl = new URL("../src/lib/evolution.ts", import.meta.url);
  try {
    return await import(modUrl.href);
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    const needsFlag =
      !process.env.__EVOLUTION_VERIFY_REEXEC &&
      /strip.?types|Unknown file extension|\.ts/i.test(message);
    if (needsFlag) {
      const result = spawnSync(
        process.execPath,
        ["--experimental-strip-types", fileURLToPath(import.meta.url), ...process.argv.slice(2)],
        { stdio: "inherit", env: { ...process.env, __EVOLUTION_VERIFY_REEXEC: "1" } }
      );
      process.exit(result.status ?? 1);
    }
    throw err;
  }
}

const { filterChainForGen } = await loadEvolutionLib();

// --- caching fetch ---

const fetchSpecies = (id) =>
  fetchJsonCached(`https://pokeapi.co/api/v2/pokemon-species/${id}`, `species-${id}`);

const fetchChain = (id) =>
  fetchJsonCached(`https://pokeapi.co/api/v2/evolution-chain/${id}`, `evo-${id}`);

function chainIdFromUrl(url) {
  const match = url.match(/\/evolution-chain\/(\d+)\/?$/);
  return match ? Number(match[1]) : NaN;
}

async function getChainForSpeciesId(id) {
  const species = await fetchSpecies(id);
  const chainId = chainIdFromUrl(species.evolution_chain.url);
  const chain = await fetchChain(chainId);
  return { species, chainId, chain: chain.chain };
}

// --- tiny concurrency pool ---

async function mapPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// --- helpers ---

function flat(stages) {
  return stages.flat();
}

function findStage(stages, speciesId) {
  return flat(stages).find((s) => s.speciesId === speciesId);
}

let failures = 0;
const report = [];

function check(label, ok, detail) {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` -- ${detail}` : ""}`);
  if (!ok) failures++;
}

// --- named cases ---

async function runNamedCases() {
  // Onix (species 95): onix -> steelix (trade + metal-coat)
  {
    const { chain } = await getChainForSpeciesId(95);
    const gen1 = filterChainForGen(chain, 1);
    check(
      "Onix gen1 == [[onix]]",
      gen1.length === 1 && gen1[0].length === 1 && gen1[0][0].speciesId === 95,
      JSON.stringify(gen1)
    );

    const gen2 = filterChainForGen(chain, 2);
    const steelix = findStage(gen2, 208);
    check(
      "Onix gen2 includes steelix (tradeItem/metal-coat)",
      !!steelix && steelix.method?.kind === "tradeItem" && steelix.method?.item === "metal-coat",
      JSON.stringify(steelix)
    );
  }

  // Pikachu (species 25): pichu -> pikachu -> raichu
  {
    const { chain } = await getChainForSpeciesId(25);
    const gen1 = filterChainForGen(chain, 1);
    check(
      "Pikachu gen1 roots at pikachu == [[pikachu],[raichu]]",
      gen1.length === 2 &&
        gen1[0].length === 1 &&
        gen1[0][0].speciesId === 25 &&
        gen1[0][0].method === null &&
        gen1[1].length === 1 &&
        gen1[1][0].speciesId === 26,
      JSON.stringify(gen1)
    );

    const gen2 = filterChainForGen(chain, 2);
    const pikachuStage = findStage(gen2, 25);
    check(
      "Pikachu gen2 == [[pichu],[pikachu],[raichu]] with pichu->pikachu happiness",
      gen2.length === 3 &&
        gen2[0][0]?.speciesId === 172 &&
        gen2[1][0]?.speciesId === 25 &&
        gen2[2][0]?.speciesId === 26 &&
        !!pikachuStage?.method?.kind?.startsWith("happiness"),
      JSON.stringify(gen2)
    );
  }

  // Golbat (species 42): zubat -> golbat -> crobat (happiness)
  {
    const { chain } = await getChainForSpeciesId(42);
    const gen1 = filterChainForGen(chain, 1);
    check(
      "Golbat gen1 == [[zubat],[golbat]]",
      gen1.length === 2 && gen1[0][0]?.speciesId === 41 && gen1[1][0]?.speciesId === 42,
      JSON.stringify(gen1)
    );

    const gen2 = filterChainForGen(chain, 2);
    const crobat = findStage(gen2, 169);
    check(
      "Golbat gen2 adds crobat (happiness)",
      gen2.length === 3 && !!crobat && crobat.method?.kind?.startsWith("happiness"),
      JSON.stringify(crobat)
    );
  }

  // Eevee (species 133): branching chain
  {
    const { chain } = await getChainForSpeciesId(133);
    const gen1 = filterChainForGen(chain, 1);
    check(
      "Eevee gen1 has 3 branches",
      gen1.length === 2 && gen1[1].length === 3,
      JSON.stringify(gen1.map((c) => c.length))
    );

    const gen2 = filterChainForGen(chain, 2);
    const espeon = findStage(gen2, 196);
    const umbreon = findStage(gen2, 197);
    check(
      "Eevee gen2 has 5 branches, espeon happinessDay, umbreon happinessNight",
      gen2.length === 2 &&
        gen2[1].length === 5 &&
        espeon?.method?.kind === "happinessDay" &&
        umbreon?.method?.kind === "happinessNight",
      JSON.stringify({ branches: gen2[1]?.length, espeon, umbreon })
    );

    const gen3 = filterChainForGen(chain, 3);
    check(
      "Eevee gen3 still has 5 branches",
      gen3.length === 2 && gen3[1].length === 5,
      JSON.stringify(gen3.map((c) => c.length))
    );
  }

  // Marill (species 183): azurill (298, gen3 baby) -> marill -> azumarill
  {
    const { chain } = await getChainForSpeciesId(183);
    const gen2 = filterChainForGen(chain, 2);
    check(
      "Marill gen2 roots at marill",
      gen2[0]?.length === 1 && gen2[0][0].speciesId === 183 && gen2[0][0].method === null,
      JSON.stringify(gen2[0])
    );

    const gen3 = filterChainForGen(chain, 3);
    check(
      "Marill gen3 roots at azurill",
      gen3[0]?.length === 1 && gen3[0][0].speciesId === 298 && gen3[0][0].method === null,
      JSON.stringify(gen3[0])
    );
  }

  // Feebas (species 349): feebas -> milotic (beauty)
  {
    const { chain } = await getChainForSpeciesId(349);
    const gen3 = filterChainForGen(chain, 3);
    const milotic = findStage(gen3, 350);
    check(
      "Feebas gen3 milotic evolves via beauty",
      !!milotic && milotic.method?.kind === "beauty",
      JSON.stringify(milotic)
    );
  }
}

// --- sweep: species 1-386 ---

async function runSweep() {
  const ids = Array.from({ length: NATIONAL_MAX }, (_, i) => i + 1);
  const seenChains = new Set();
  let chainsFetched = 0;
  let sweepFailures = 0;
  const oddities = [];

  await mapPool(ids, 8, async (id) => {
    let chain;
    try {
      const result = await getChainForSpeciesId(id);
      chain = result.chain;
      if (seenChains.has(result.chainId)) return;
      seenChains.add(result.chainId);
      chainsFetched++;
    } catch (err) {
      sweepFailures++;
      oddities.push(`species ${id}: fetch error -- ${err.message}`);
      return;
    }

    for (const gen of [1, 2, 3]) {
      const cap = GEN_MAX_SPECIES[gen];
      let stages;
      try {
        stages = flat(filterChainForGen(chain, gen));
      } catch (err) {
        sweepFailures++;
        oddities.push(`chain for species ${id} gen${gen}: threw -- ${err.message}`);
        continue;
      }
      for (const stage of stages) {
        if (!(stage.speciesId >= 1 && stage.speciesId <= cap)) {
          sweepFailures++;
          oddities.push(
            `chain for species ${id} gen${gen}: stage ${stage.name} (#${stage.speciesId}) out of cap ${cap}`
          );
        }
      }
    }
  });

  check(
    `Sweep: species 1-386 -> ${chainsFetched} unique chains, all stages within gen caps`,
    sweepFailures === 0,
    sweepFailures === 0 ? undefined : `${sweepFailures} violation(s): ${oddities.slice(0, 10).join("; ")}`
  );

  return { chainsFetched, sweepFailures, oddities };
}

// --- structural cap gate (offline-safe) ---
//
// src/lib/evolution.ts intentionally hand-copies LocalGeneration and
// GEN_MAX_SPECIES_LOCAL (see the module comment at its top) instead of
// importing gen-config.mjs, because it's loaded raw by Node's TS
// type-stripping and must stay free of "@/" imports / JSON imports. That
// means nothing type-checks it against the single source of truth
// (gen-config.mjs's GEN_MAX_SPECIES/TARGET_GENS) -- a manual edit there
// that isn't mirrored everywhere else silently desyncs. This block reads
// the relevant source files as plain text and regex-parses out each
// hand-maintained copy, then asserts they all agree. Runs even under
// --offline: it never touches the network.
function runStructuralCapGate() {
  const repoRoot = fileURLToPath(new URL("..", import.meta.url));
  const read = (relPath) => readFileSync(join(repoRoot, relPath), "utf8");

  // evolution.ts: GEN_MAX_SPECIES_LOCAL literal, e.g.
  //   const GEN_MAX_SPECIES_LOCAL: Record<LocalGeneration, number> = { 1: 151, 2: 251, 3: 386, 4: 493 };
  const evolutionSrc = read("src/lib/evolution.ts");
  const capMatch = evolutionSrc.match(
    /GEN_MAX_SPECIES_LOCAL:\s*Record<LocalGeneration,\s*number>\s*=\s*\{([^}]*)\}/
  );
  if (!capMatch) {
    check("Structural: GEN_MAX_SPECIES_LOCAL literal found in evolution.ts", false);
  } else {
    const localCaps = {};
    for (const m of capMatch[1].matchAll(/(\d+)\s*:\s*(\d+)/g)) {
      localCaps[Number(m[1])] = Number(m[2]);
    }
    const genConfigGens = Object.keys(GEN_MAX_SPECIES).map(Number);
    const localGens = Object.keys(localCaps).map(Number);
    const keysMatch =
      genConfigGens.length === localGens.length &&
      genConfigGens.every((g) => localGens.includes(g));
    const valuesMatch = genConfigGens.every((g) => localCaps[g] === GEN_MAX_SPECIES[g]);
    check(
      "Structural: evolution.ts GEN_MAX_SPECIES_LOCAL matches gen-config.mjs GEN_MAX_SPECIES",
      keysMatch && valuesMatch,
      `local=${JSON.stringify(localCaps)} gen-config=${JSON.stringify(GEN_MAX_SPECIES)}`
    );
  }

  // evolution.ts: LocalGeneration union literal, e.g. "type LocalGeneration = 1 | 2 | 3 | 4;"
  const unionMatch = evolutionSrc.match(/type LocalGeneration\s*=\s*([0-9|\s]+);/);
  if (!unionMatch) {
    check("Structural: LocalGeneration union literal found in evolution.ts", false);
  } else {
    const localGensFromUnion = [...unionMatch[1].matchAll(/\d+/g)]
      .map((m) => Number(m[0]))
      .sort((a, b) => a - b);
    const expectedGens = [...TARGET_GENS].sort((a, b) => a - b);
    check(
      "Structural: evolution.ts LocalGeneration union matches gen-config.mjs TARGET_GENS",
      JSON.stringify(localGensFromUnion) === JSON.stringify(expectedGens),
      `LocalGeneration=[${localGensFromUnion.join(",")}] TARGET_GENS=[${expectedGens.join(",")}]`
    );
  }

  // games.ts: GENERATIONS = [...] literal.
  const gamesSrc = read("src/lib/games.ts");
  const generationsMatch = gamesSrc.match(/GENERATIONS\s*=\s*\[([^\]]*)\]/);
  if (!generationsMatch) {
    check("Structural: GENERATIONS literal found in games.ts", false);
  } else {
    const generationsGens = [...generationsMatch[1].matchAll(/\d+/g)]
      .map((m) => Number(m[0]))
      .sort((a, b) => a - b);
    const expectedGens = [...TARGET_GENS].sort((a, b) => a - b);
    check(
      "Structural: games.ts GENERATIONS matches gen-config.mjs TARGET_GENS",
      JSON.stringify(generationsGens) === JSON.stringify(expectedGens),
      `GENERATIONS=[${generationsGens.join(",")}] TARGET_GENS=[${expectedGens.join(",")}]`
    );
  }

  // gen-mechanics.ts: GEN_MAX_SPECIES record literal.
  const genMechanicsSrc = read("src/lib/gen-mechanics.ts");
  const mechMatch = genMechanicsSrc.match(/GEN_MAX_SPECIES:\s*Record<Generation,\s*number>\s*=\s*\{([^}]*)\}/);
  if (!mechMatch) {
    check("Structural: GEN_MAX_SPECIES literal found in gen-mechanics.ts", false);
  } else {
    const mechCaps = {};
    for (const m of mechMatch[1].matchAll(/(\d+)\s*:\s*(\d+)/g)) {
      mechCaps[Number(m[1])] = Number(m[2]);
    }
    const genConfigGens = Object.keys(GEN_MAX_SPECIES).map(Number);
    const mechGens = Object.keys(mechCaps).map(Number);
    const keysMatch =
      genConfigGens.length === mechGens.length && genConfigGens.every((g) => mechGens.includes(g));
    const valuesMatch = genConfigGens.every((g) => mechCaps[g] === GEN_MAX_SPECIES[g]);
    check(
      "Structural: gen-mechanics.ts GEN_MAX_SPECIES matches gen-config.mjs GEN_MAX_SPECIES",
      keysMatch && valuesMatch,
      `gen-mechanics=${JSON.stringify(mechCaps)} gen-config=${JSON.stringify(GEN_MAX_SPECIES)}`
    );
  }
}

runStructuralCapGate();

// --- run ---

let sweepStats = { chainsFetched: 0, sweepFailures: 0, oddities: [] };
if (OFFLINE) {
  report.push("SKIPPED (offline): named-case checks against PokeAPI evolution-chain data");
  report.push("SKIPPED (offline): sweep of species 1-386 against PokeAPI evolution-chain data");
} else {
  await runNamedCases();
  sweepStats = await runSweep();
}

console.log(report.join("\n"));
console.log(
  `\nSweep stats: ${sweepStats.chainsFetched} unique evolution chains checked across species 1-386, ${sweepStats.sweepFailures} violation(s).`
);

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
