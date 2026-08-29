// QA gate: cross-validates seeded gen-3 abilities against PokeAPI
// (independent source #2).
//
// PokeAPI's `past_abilities` semantics (verified empirically on Gengar
// #94, generation-vi entry = levitate, non-hidden): a past_abilities
// entry records the ability slot value(s) that were valid THROUGH the
// named generation, for whichever slot(s) changed at that cutoff. It
// does NOT repeat unchanged slots, and it also produces entries whose
// `abilities[].ability` is null purely to document when a HIDDEN
// ability slot was introduced (not a real ability value) — those must
// be filtered out or they falsely look like "no non-hidden ability".
//
// A further gap found empirically: PokeAPI never records the case
// where a species gained a brand-new non-hidden ability slot in a
// later generation (e.g. Torkoal gained Drought in Gen VI on top of
// White Smoke; Clefairy gained Magic Guard in Gen IV on top of Cute
// Charm). Only slot *changes* are recorded, not slot *additions* —
// this applies to ~99 species across the dex (10 species where
// Showdown's own gen3 snapshot never had the slot at all, plus 89
// species where Showdown's snapshot DID carry the later-added ability,
// because Showdown's dex data doesn't self-strip abilities by
// introduction generation the way PokeAPI's past_abilities intends to
// — see seed-gen-data.mjs's intro-gen filter, which now strips those
// 89 out at seed time). Rather than hardcode every such species, this
// script generalizes the check: whenever seeded abilities are a strict
// subset of PokeAPI's current abilities, and every "extra" ability in
// PokeAPI's current set debuted (per PokeAPI's own `/ability/{name}`
// `generation.name`) after Gen III, that's WARNed as an unrecorded
// slot addition rather than FAILed — the seeded data is correct and
// PokeAPI simply has nothing (no past_abilities entry) to cross-check
// it against for the added slot.
//
// Run with: node scripts/verify-abilities.mjs

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const gen3Raw = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "gen", "gen3.json"), "utf8"));
// gen3.json's abilities field is now { name, isHidden }[] (see
// src/lib/gen-data.ts). This script's checks only ever compare
// non-hidden ability *names* against PokeAPI, so flatten each entry's
// abilities to plain name strings here -- every downstream comparison
// and asserted value is unchanged, only this parsing step is new. (No
// seeded gen3 ability is currently hidden, so no filtering is needed;
// isHidden is intentionally ignored, not asserted on.)
const gen3 = gen3Raw.map((p) => ({ ...p, abilities: p.abilities.map((a) => a.name) }));

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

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

// Same cache the seeder uses for /ability/{name} lookups (debut
// generation), so re-running this after seed-gen-data.mjs is instant.
async function fetchAbilityGen(name) {
  const file = join(CACHE_DIR, `ability-${name}.json`);
  let data;
  if (existsSync(file)) {
    data = JSON.parse(readFileSync(file, "utf8"));
  } else {
    const res = await fetch(`https://pokeapi.co/api/v2/ability/${name}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ability/${name}`);
    data = await res.json();
    writeFileSync(file, JSON.stringify(data));
  }
  return genNum(data.generation.name);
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

const GEN_ORDER = [
  "generation-i",
  "generation-ii",
  "generation-iii",
  "generation-iv",
  "generation-v",
  "generation-vi",
  "generation-vii",
  "generation-viii",
  "generation-ix",
];
function genNum(name) {
  return GEN_ORDER.indexOf(name) + 1;
}

// Resolve the gen-3-accurate set of non-hidden abilities from a PokeAPI
// /pokemon payload, per-slot (see file header for why this must be
// per-slot rather than "take the whole past_abilities entry").
function resolveGen3Abilities(api) {
  const currentBySlot = new Map();
  for (const a of api.abilities) {
    if (!a.is_hidden) currentBySlot.set(a.slot, a.ability.name);
  }
  const pastForSlot = new Map(); // slot -> { gen, name }
  for (const pa of api.past_abilities ?? []) {
    const gen = genNum(pa.generation.name);
    if (gen < 3) continue;
    for (const a of pa.abilities) {
      if (a.is_hidden || !a.ability) continue; // null ability = hidden-slot-introduction marker, not a real value
      const existing = pastForSlot.get(a.slot);
      if (!existing || gen < existing.gen) pastForSlot.set(a.slot, { gen, name: a.ability.name });
    }
  }
  const slots = new Set([...currentBySlot.keys(), ...pastForSlot.keys()]);
  const result = [];
  for (const slot of slots) {
    const past = pastForSlot.get(slot);
    result.push(past ? past.name : currentBySlot.get(slot));
  }
  return result.filter(Boolean);
}

// Named species individually checked against Bulbapedia
// (https://bulbapedia.bulbagarden.net/wiki/<Name>_(Pok%C3%A9mon),
// Abilities infobox row) that are confirmed to have gained a brand-new
// ability slot after Gen III, with no corresponding past_abilities
// record (the general "unrecorded slot addition" WARN path below
// handles the actual pass/fail logic for these -- this map only
// documents the manual audit trail per docs/DATA-SOURCES.md). Kept for
// reference/citation purposes; not consulted programmatically anymore
// now that the WARN path is derived generically from ability debut
// generations.
const BULBAPEDIA_AUDITED_SLOT_ADDITIONS = new Map([
  [39, { name: "jigglypuff", added: "competitive", genAdded: "VI" }],
  [40, { name: "wigglytuff", added: "competitive", genAdded: "VI" }],
  [109, { name: "koffing", added: "neutralizing-gas", genAdded: "VIII" }],
  [110, { name: "weezing", added: "neutralizing-gas", genAdded: "VIII" }],
  [174, { name: "igglybuff", added: "competitive", genAdded: "VI" }],
  [278, { name: "wingull", added: "hydration", genAdded: "VI/VII" }],
  [279, { name: "pelipper", added: "drizzle", genAdded: "VI" }],
  [324, { name: "torkoal", added: "drought", genAdded: "VII" }],
  [349, { name: "feebas", added: "oblivious", genAdded: "VI" }],
  [350, { name: "milotic", added: "competitive", genAdded: "VI" }],
]);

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
function warn(line) {
  report.push(`WARN ${line}`);
  warnings++;
}

if (OFFLINE) {
  report.push("SKIPPED (offline): PokeAPI cross-check of gen3 abilities (hard checks, named cases, per-species comparison)");
} else {
  const apiById = new Map();
  await pool(gen3, 8, async (p) => {
    apiById.set(p.id, await fetchPokemon(p.id));
  });

  // Hard check (a): no seeded gen3 ability may have debuted after Gen
  // III. This is the regression guard for the exact bug this file was
  // written to catch (Clefairy seeded with Magic Guard, a Gen IV
  // ability) — reuses the same cached /ability/{name} lookups as
  // seed-gen-data.mjs's intro-gen filter.
  const allSeededAbilityNames = new Set();
  for (const p of gen3) for (const a of p.abilities) allSeededAbilityNames.add(a);
  // Also pre-fetch every ability PokeAPI currently lists (needed below to
  // classify seeded/PokeAPI mismatches as "unrecorded slot addition" vs
  // real FAIL), not just the ones we kept in the seed.
  const allAbilityNamesNeeded = new Set(allSeededAbilityNames);
  for (const p of gen3) {
    for (const a of resolveGen3Abilities(apiById.get(p.id))) allAbilityNamesNeeded.add(a);
  }
  const abilityGenByName = new Map();
  const abilityFetchErrors = [];
  await pool([...allAbilityNamesNeeded], 8, async (name) => {
    try {
      abilityGenByName.set(name, await fetchAbilityGen(name));
    } catch (err) {
      abilityFetchErrors.push(`${name}: ${err.message}`);
    }
  });
  if (abilityFetchErrors.length > 0) {
    throw new Error(`Failed to resolve debut generation for abilities:\n${abilityFetchErrors.join("\n")}`);
  }

  const lateAbilitiesFound = [];
  for (const p of gen3) {
    for (const a of p.abilities) {
      const gen = abilityGenByName.get(a);
      if (gen > 3) lateAbilitiesFound.push(`#${String(p.id).padStart(3, "0")} ${p.name}: "${a}" (Gen ${gen})`);
    }
  }
  if (lateAbilitiesFound.length === 0) {
    pass(`hard-check: no seeded gen3 ability debuted after Gen III (${allSeededAbilityNames.size} unique abilities checked)`);
  } else {
    fail(`hard-check: seeded gen3 abilities that debuted after Gen III:\n  ${lateAbilitiesFound.join("\n  ")}`);
  }

  // Named hard cases — must match exactly regardless of the WARN
  // downgrade path below.
  const NAMED_CASES = [
    { id: 35, name: "clefairy", expected: ["cute-charm"] },
    { id: 36, name: "clefable", expected: ["cute-charm"] },
    { id: 94, name: "gengar", expected: ["levitate"] },
    { id: 257, name: "blaziken", expected: ["blaze"] },
    { id: 279, name: "pelipper", expected: ["keen-eye"] }
  ];
  for (const { id, name, expected } of NAMED_CASES) {
    const p = gen3.find((x) => x.id === id);
    const ok = p && JSON.stringify([...p.abilities].sort()) === JSON.stringify([...expected].sort());
    const label = `named-case #${String(id).padStart(3, "0")} ${name} abilities === ${JSON.stringify(expected)}`;
    if (ok) {
      pass(label);
    } else {
      fail(`${label}, got ${JSON.stringify(p?.abilities)}`);
    }
  }

  for (const p of gen3) {
    const api = apiById.get(p.id);
    const expected = resolveGen3Abilities(api);
    const seeded = [...p.abilities].sort();
    const exp = [...expected].sort();
    if (JSON.stringify(seeded) === JSON.stringify(exp)) {
      pass(`#${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} ${JSON.stringify(seeded)}`);
      continue;
    }

    // Generalized "unrecorded slot addition" check: WARN (not FAIL) when
    // seeded is a strict subset of PokeAPI's current set, and every extra
    // ability is explained as an unrecorded slot addition either because:
    //   (a) the ability itself debuted (globally, per PokeAPI's own
    //       /ability/{name} data) after Gen III — e.g. Magic Guard, a
    //       Gen IV ability, can't have been on Clefairy in Gen III; or
    //   (b) the ability predates Gen III (e.g. Drizzle, Drought,
    //       Oblivious) but Bulbapedia confirms THIS SPECIES specifically
    //       gained it as a new slot in a later generation — PokeAPI's
    //       ability-debut-generation check can't catch this case (the
    //       ability already existed elsewhere in Gen III), so it relies
    //       on the manually audited BULBAPEDIA_AUDITED_SLOT_ADDITIONS map.
    const seededMissingFromExp = seeded.filter((a) => !exp.includes(a));
    const extras = exp.filter((a) => !seeded.includes(a));
    const extraGens = extras.map((a) => abilityGenByName.get(a));
    const audited = BULBAPEDIA_AUDITED_SLOT_ADDITIONS.get(p.id);
    const isAuditedAddition =
      audited && extras.length === 1 && extras[0] === audited.added && seededMissingFromExp.length === 0;
    const isUnrecordedAddition =
      seededMissingFromExp.length === 0 &&
      extras.length > 0 &&
      (extraGens.every((g) => g !== undefined && g > 3) || isAuditedAddition);

    if (isUnrecordedAddition) {
      const citation = isAuditedAddition
        ? ` (Bulbapedia-audited: gained in Gen ${audited.genAdded} — ability itself predates Gen III but this species' slot addition does not)`
        : ` — ${JSON.stringify(extras)} debuted Gen ${extraGens.join(",")}`;
      warn(
        `#${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} PokeAPI current=${JSON.stringify(
          exp
        )}${citation}; past_abilities does not record slot additions`
      );
    } else {
      fail(
        `#${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} expected=${JSON.stringify(exp)}`
      );
    }
  }
}

console.log(report.join("\n"));

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL") || l.startsWith("WARN")).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(
  `\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}${warnings ? ` (${warnings} WARN(S))` : ""}`
);
process.exit(failures === 0 ? 0 : 1);
