// QA gate: cross-validates seeded per-generation base stats against
// PokeAPI (independent source #2).
//
// PokeAPI only returns CURRENT (latest-generation) base stats, so a
// species whose seeded gen-3 stats differ from PokeAPI's current stats
// is only acceptable when that difference is a documented later-gen
// stat change (Gen VI added +10 to several stats on final-evolution
// "underused" species; a couple more changed in Gen VII). Since we
// can't fetch Bulbapedia programmatically, differing species are
// checked against a hardcoded whitelist built by running the
// comparison once and manually verifying each entry against
// Bulbapedia's "List of Pokémon with stat changes" pages.
//
// Run with: node scripts/verify-stats.mjs

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPokemondbAll, pickBaseForm } from "./lib/pokemondb.mjs";
import { GEN_MAX_SPECIES, NATIONAL_MAX } from "./lib/gen-config.mjs";

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "..", "src", "data", "gen");

const gen1 = JSON.parse(readFileSync(join(dataDir, "gen1.json"), "utf8"));
const gen2 = JSON.parse(readFileSync(join(dataDir, "gen2.json"), "utf8"));
const gen3 = JSON.parse(readFileSync(join(dataDir, "gen3.json"), "utf8"));

const CACHE_DIR =
  "C:\\Users\\muril\\AppData\\Local\\Temp\\claude\\C--Users-muril-Documents-Claude\\6bfa6c81-224d-459b-a26c-8b96e750da95\\scratchpad\\pokeapi-cache";
mkdirSync(CACHE_DIR, { recursive: true });

async function fetchPokemon(id) {
  const file = join(CACHE_DIR, `${id}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} for pokemon/${id}`);
  const data = await res.json();
  writeFileSync(file, JSON.stringify(data));
  return data;
}

async function pool(items, concurrency, fn) {
  let idx = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (idx < items.length) {
        const i = idx++;
        await fn(items[i]);
      }
    })
  );
}

// ---------------------------------------------------------------------
// Whitelist of species whose seeded gen-3 stats legitimately differ from
// PokeAPI's current stats, built from the actual data diff and manually
// verified against Bulbapedia's documented Gen VI/VII stat changes
// (final-evolution species retroactively buffed in Gen VI; Noctowl
// buffed in Gen VII USUM). 41 species.
// ---------------------------------------------------------------------
const EXPECTED_DIFF = new Set([
  12, // Butterfree
  15, // Beedrill
  18, // Pidgeot
  24, // Arbok
  25, // Pikachu
  26, // Raichu
  31, // Nidoqueen
  34, // Nidoking
  36, // Clefable
  40, // Wigglytuff
  45, // Vileplume
  51, // Dugtrio
  62, // Poliwrath
  65, // Alakazam
  71, // Victreebel
  76, // Golem
  83, // Farfetch'd
  85, // Dodrio
  101, // Electrode
  103, // Exeggutor
  164, // Noctowl
  168, // Ariados
  181, // Ampharos
  182, // Bellossom
  184, // Azumarill
  189, // Jumpluff
  211, // Qwilfish
  219, // Magcargo
  222, // Corsola
  226, // Mantine
  267, // Beautifly
  277, // Swellow
  279, // Pelipper
  284, // Masquerain
  295, // Exploud
  301, // Delcatty
  313, // Volbeat
  314, // Illumise
  337, // Lunatone
  338, // Solrock
  358, // Chimecho
]);

// Hardcoded expectation table (Bulbapedia-documented single-stat
// assertions). All verified against the seeded gen3.json and live
// PokeAPI data before hardcoding; no corrections were needed.
const EXPECTATIONS = [
  { id: 12, name: "butterfree", stat: "spa", seeded: 80, current: 90 },
  { id: 15, name: "beedrill", stat: "atk", seeded: 80, current: 90 },
  { id: 18, name: "pidgeot", stat: "spe", seeded: 91, current: 101 },
  { id: 25, name: "pikachu", stat: "def", seeded: 30, current: 40 },
  { id: 25, name: "pikachu", stat: "spd", seeded: 40, current: 50 },
  { id: 26, name: "raichu", stat: "spe", seeded: 100, current: 110 },
  { id: 65, name: "alakazam", stat: "spd", seeded: 85, current: 95 },
];

const STAT_API_KEY = {
  hp: "hp",
  atk: "attack",
  def: "defense",
  spa: "special-attack",
  spd: "special-defense",
  spe: "speed",
};

const report = [];
let failures = 0;
let warnings = 0;

function fail(line) {
  report.push(`FAIL ${line}`);
  failures++;
}
function pass(line) {
  report.push(`PASS ${line}`);
}

if (OFFLINE) {
  report.push("SKIPPED (offline): PokeAPI cross-check (stats agreement, hardcoded expectations)");
  report.push("SKIPPED (offline): pokemondb.net 3rd-source cross-check (stats and types)");
} else {
  // -- Deliverable 1 setup: fetch all 386 gen-3 species from PokeAPI ------
  const apiById = new Map();
  await pool(gen3, 8, async (p) => {
    const data = await fetchPokemon(p.id);
    apiById.set(p.id, data);
  });

  // -- Check 1: agreement / whitelist ------------------------------------
  let agreementCount = 0;
  const actualDiffs = [];
  for (const p of gen3) {
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== apiStats[apiKey]) {
        changed.push(`${seedKey}: ${p.stats[seedKey]}->${apiStats[apiKey]}`);
      }
    }
    if (changed.length === 0) {
      agreementCount++;
    } else {
      actualDiffs.push({ id: p.id, name: p.name, changed });
    }
  }

  for (const d of actualDiffs) {
    if (EXPECTED_DIFF.has(d.id)) {
      pass(`stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} whitelisted (${d.changed.join(", ")})`);
    } else {
      fail(`stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} NOT in whitelist (${d.changed.join(", ")})`);
    }
  }

  // Sanity: every whitelisted id should actually differ (catches a stale
  // whitelist entry if the underlying data ever changes).
  const actualDiffIds = new Set(actualDiffs.map((d) => d.id));
  for (const id of EXPECTED_DIFF) {
    if (!actualDiffIds.has(id)) {
      fail(`stat-diff #${String(id).padStart(3, "0")} whitelisted but no longer differs from PokeAPI (stale whitelist entry)`);
    }
  }

  pass(`agreement: ${agreementCount}/${gen3.length} species have seeded gen3 stats == PokeAPI current stats`);
  pass(`documented differences: ${actualDiffs.length} species (whitelist size ${EXPECTED_DIFF.size})`);

  // -- Check 2: hardcoded expectation table ------------------------------
  for (const e of EXPECTATIONS) {
    const p = gen3.find((x) => x.id === e.id);
    const api = apiById.get(e.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const seededVal = p.stats[e.stat];
    const currentVal = apiStats[STAT_API_KEY[e.stat]];
    const ok = p.name === e.name && seededVal === e.seeded && currentVal === e.current && seededVal !== currentVal;
    const line = `expect #${String(e.id).padStart(3, "0")} ${e.name.padEnd(10)} ${e.stat}: seeded=${seededVal} (want ${e.seeded}) current=${currentVal} (want ${e.current})`;
    if (ok) { pass(line); } else { fail(line); }
  }

  // -- Check 3rd-source: pokemondb.net/pokedex/all cross-check ------------
  // Third independent source (policy: docs/DATA-SOURCES.md "Verification
  // policy"). We only need pokemondb's base-form stats and types for ids
  // 1-386.
  const pokemondbById = await fetchPokemondbAll({ minId: 1, maxId: NATIONAL_MAX });

  let threeSourceAgreementCount = 0;
  for (const p of gen3) {
    if (actualDiffIds.has(p.id)) continue; // handled in the whitelisted-diff pass below
    const rows = pokemondbById.get(p.id);
    if (!rows) {
      fail(`pokemondb-3src #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseForm(rows);
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== pdb.stats[seedKey]) {
        changed.push(`${seedKey}: seeded=${p.stats[seedKey]} pokeapi=${apiStats[apiKey]} pokemondb=${pdb.stats[seedKey]}`);
      }
    }
    if (changed.length === 0) {
      threeSourceAgreementCount++;
    } else {
      fail(
        `pokemondb-3src #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} disagrees with pokemondb (seeded/pokeapi agree with each other): ${changed.join(", ")}`
      );
    }
  }
  pass(
    `three-source agreement: ${threeSourceAgreementCount}/${gen3.length - actualDiffIds.size} non-whitelisted species have seeded gen3 == PokeAPI current == pokemondb base-form stats`
  );

  // For the 41 whitelisted species (seeded gen3 deliberately differs from
  // PokeAPI current due to a documented later-gen buff), pokemondb should
  // agree with PokeAPI's CURRENT stats -- confirming pokemondb reflects
  // modern values, and that our seeded historical value is a deliberate
  // difference, not a typo.
  for (const d of actualDiffs) {
    if (!EXPECTED_DIFF.has(d.id)) continue; // already reported as a hard FAIL above
    const p = gen3.find((x) => x.id === d.id);
    const api = apiById.get(d.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const rows = pokemondbById.get(d.id);
    if (!rows) {
      fail(`pokemondb-whitelist #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseForm(rows);
    const mismatches = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (apiStats[apiKey] !== pdb.stats[seedKey]) {
        mismatches.push(`${seedKey}: pokeapi=${apiStats[apiKey]} pokemondb=${pdb.stats[seedKey]}`);
      }
    }
    const summary = Object.keys(STAT_API_KEY)
      .map((k) => `${k} seeded=${p.stats[k]}/pokeapi=${apiStats[STAT_API_KEY[k]]}/pokemondb=${pdb.stats[k]}`)
      .join(" ");
    if (mismatches.length === 0) {
      report.push(`NOTE/PASS whitelist-3src #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} ${summary}`);
    } else {
      fail(`whitelist-3src #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} pokemondb doesn't match PokeAPI current: ${mismatches.join(", ")}`);
    }
  }

  // -- Check 3rd-source: types (all 386 base forms) ------------------------
  // Another agent is actively rewriting src/data/dex/*.json, so to stay
  // decoupled we read current types from the cached PokeAPI responses
  // (already fetched into apiById above) rather than that in-flux data.
  let typeAgreementCount = 0;
  for (const p of gen3) {
    const api = apiById.get(p.id);
    const apiTypes = (api.types ?? []).map((t) => t.type.name).sort();
    const rows = pokemondbById.get(p.id);
    if (!rows) {
      fail(`pokemondb-types #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseForm(rows);
    const pdbTypes = [...pdb.types].sort();
    const ok = JSON.stringify(apiTypes) === JSON.stringify(pdbTypes);
    if (ok) {
      typeAgreementCount++;
    } else {
      fail(
        `pokemondb-types #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} pokeapi=${apiTypes.join("/")} pokemondb=${pdbTypes.join("/")}`
      );
    }
  }
  pass(`type agreement: ${typeAgreementCount}/${gen3.length} base forms have PokeAPI current types == pokemondb types`);
}

// -- Check 3: gen1 shape check ------------------------------------------
const GEN1_KEYS = ["hp", "atk", "def", "spe", "spc"];
let shapeFailures = 0;
for (const p of gen1) {
  const keys = Object.keys(p.stats).sort();
  const expectedKeys = [...GEN1_KEYS].sort();
  if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
    fail(`gen1-shape #${String(p.id).padStart(3, "0")} ${p.name} has stat keys [${keys.join(",")}], expected [${expectedKeys.join(",")}]`);
    shapeFailures++;
  }
}
if (shapeFailures === 0) pass(`gen1-shape: all ${gen1.length} entries have exactly {hp,atk,def,spe,spc}`);

const GEN1_SPC_ASSERTIONS = [
  { id: 65, name: "alakazam", spc: 135 },
  { id: 150, name: "mewtwo", spc: 154 },
  { id: 113, name: "chansey", spc: 105 },
];
for (const e of GEN1_SPC_ASSERTIONS) {
  const p = gen1.find((x) => x.id === e.id);
  const ok = p && p.name === e.name && p.stats.spc === e.spc;
  const line = `gen1-spc #${String(e.id).padStart(3, "0")} ${e.name.padEnd(10)} spc=${p?.stats.spc} (want ${e.spc})`;
  if (ok) { pass(line); } else { fail(line); }
}

// -- Check 4: gen1/gen2/gen3 hp/atk/def consistency (20 random ids) -----
// spc (gen1) vs spa (gen3) is a real historical split and intentionally
// NOT compared here; only the stats that never change between Gen I-III
// (hp/atk/def) are checked for cross-file consistency.
const gen2ById = new Map(gen2.map((p) => [p.id, p]));
const gen3ById = new Map(gen3.map((p) => [p.id, p]));

function seededRandomIds(count, max, seed) {
  // Deterministic PRNG (mulberry32) so the sample is stable across runs.
  let s = seed;
  const rand = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const ids = new Set();
  while (ids.size < count) {
    ids.add(1 + Math.floor(rand() * max));
  }
  return [...ids].sort((a, b) => a - b);
}

const sampleIds = seededRandomIds(20, GEN_MAX_SPECIES[1], 20260828);
for (const id of sampleIds) {
  const p1 = gen1.find((x) => x.id === id);
  const p2 = gen2ById.get(id);
  const p3 = gen3ById.get(id);
  const ok =
    p1 &&
    p2 &&
    p3 &&
    p1.stats.hp === p2.stats.hp &&
    p1.stats.hp === p3.stats.hp &&
    p1.stats.atk === p2.stats.atk &&
    p1.stats.atk === p3.stats.atk &&
    p1.stats.def === p2.stats.def &&
    p1.stats.def === p3.stats.def;
  const line = `cross-gen #${String(id).padStart(3, "0")} ${p1?.name.padEnd(12)} hp/atk/def gen1=${p1 && [p1.stats.hp, p1.stats.atk, p1.stats.def]} gen2=${p2 && [p2.stats.hp, p2.stats.atk, p2.stats.def]} gen3=${p3 && [p3.stats.hp, p3.stats.atk, p3.stats.def]}`;
  if (ok) {
    pass(line);
  } else {
    fail(line);
  }
}

console.log(report.join("\n"));

const checksRun = report.filter(
  (l) => l.startsWith("PASS") || l.startsWith("FAIL") || l.startsWith("NOTE/PASS")
).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(
  `\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}${
    warnings ? ` (${warnings} warning(s))` : ""
  }`
);
process.exit(failures === 0 ? 0 : 1);
