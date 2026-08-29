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
// Responses are cached to disk (scratchpad/pokeapi-cache) since the sweep
// touches ~200 unique evolution chains plus up to 386 species lookups.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { GEN_MAX_SPECIES, NATIONAL_MAX } from "./lib/gen-config.mjs";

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

const CACHE_DIR =
  "C:\\Users\\muril\\AppData\\Local\\Temp\\claude\\C--Users-muril-Documents-Claude\\6bfa6c81-224d-459b-a26c-8b96e750da95\\scratchpad\\pokeapi-cache";
mkdirSync(CACHE_DIR, { recursive: true });

async function fetchCached(cacheKey, url) {
  const cachePath = join(CACHE_DIR, `${cacheKey}.json`);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`fetch failed (${res.status}): ${url}`);
  }
  const data = await res.json();
  writeFileSync(cachePath, JSON.stringify(data));
  return data;
}

const fetchSpecies = (id) =>
  fetchCached(`species-${id}`, `https://pokeapi.co/api/v2/pokemon-species/${id}`);

const fetchChain = (id) =>
  fetchCached(`evo-${id}`, `https://pokeapi.co/api/v2/evolution-chain/${id}`);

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
