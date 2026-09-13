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

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, ensureCacheDir } from "./lib/cache.mjs";
import { GEN_MAX_SPECIES } from "./lib/gen-config.mjs";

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

// gen4.json (M9b): same { name, isHidden }[] shape. Unlike gen3, isHidden
// is asserted here (hard check, not ignored) -- Gen IV predates hidden
// abilities (Gen V/Dream World), so every entry must be isHidden:false.
const gen4Raw = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "gen", "gen4.json"), "utf8"));
const gen4 = gen4Raw.map((p) => ({ ...p, abilities: p.abilities.map((a) => a.name) }));

// gen5.json (M10 Task b): same shape, but isHidden now goes LIVE -- this
// is the first generation where a real hidden-ability slot can exist, so
// this script keeps both the flattened name (for the pre-existing
// exact-set comparisons, unchanged from gen3/gen4) AND the raw
// {name,isHidden}[] shape (for the new gen5-specific hidden-ability
// checks below).
const gen5Raw = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "gen", "gen5.json"), "utf8"));
const gen5 = gen5Raw.map((p) => ({ ...p, abilities: p.abilities.map((a) => a.name) }));

// gen6.json (M11 Task b): same shape as gen5, hidden abilities stay live.
const gen6Raw = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "gen", "gen6.json"), "utf8"));
const gen6 = gen6Raw.map((p) => ({ ...p, abilities: p.abilities.map((a) => a.name) }));

// gen7.json (M12, Generation VII live): same shape as gen5/gen6.
const gen7Raw = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "gen", "gen7.json"), "utf8"));
const gen7 = gen7Raw.map((p) => ({ ...p, abilities: p.abilities.map((a) => a.name) }));

// gen8.json (M15, Sword/Shield): Gen VIII's snapshot includes the full
// national ceiling through #905 so the runtime can represent the
// post-Crown-Tundra transfer roster and the PLA-only records explicitly.
const gen8Raw = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "gen", "gen8.json"), "utf8"));
const gen8 = gen8Raw.map((p) => ({ ...p, abilities: p.abilities.map((a) => a.name) }));
// gen9.json (M15-A2): staged ahead of the M15-A5 flip, same staging lane
// as stats/moves/type-chart.
const gen9Path = join(__dirname, "..", "src", "data", "gen", "gen9.json");
const gen9Raw = existsSync(gen9Path) ? JSON.parse(readFileSync(gen9Path, "utf8")) : null;

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

ensureCacheDir(CACHE_DIR);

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

// Converts a BULBAPEDIA_AUDITED_SLOT_ADDITIONS-style roman-numeral
// `genAdded` string (e.g. "VIII", or the ambiguous "VI/VII") to a plain
// generation number, taking the EARLIEST generation named when a range
// is given (i.e. the most permissive reading) so this never
// over-triggers the negative gate below. Used only to catch a seeded
// ability that the audit itself says shouldn't exist yet at the
// generation being checked -- see "wrongly resurrected" guard in the
// gen5/gen6/gen7 per-species comparisons.
const ROMAN_GEN = { III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9 };
function romanToGenNum(roman) {
  const first = roman.split("/")[0].trim();
  const n = ROMAN_GEN[first];
  if (n === undefined) throw new Error(`romanToGenNum: unrecognized roman numeral "${roman}" (from "${roman}")`);
  return n;
}

// Resolve the gen-accurate set of non-hidden abilities from a PokeAPI
// /pokemon payload, per-slot (see file header for why this must be
// per-slot rather than "take the whole past_abilities entry"). `cutoff`
// is the generation being resolved (3 for gen3.json, 4 for gen4.json):
// only past_abilities entries at or after that generation are eligible,
// mirroring "the value valid through this generation, before whatever
// it later changed to".
function resolveAbilitiesForGen(api, cutoff) {
  const currentBySlot = new Map();
  for (const a of api.abilities) {
    if (!a.is_hidden) currentBySlot.set(a.slot, a.ability.name);
  }
  const pastForSlot = new Map(); // slot -> { gen, name }
  for (const pa of api.past_abilities ?? []) {
    const gen = genNum(pa.generation.name);
    if (gen < cutoff) continue;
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
function resolveGen3Abilities(api) {
  return resolveAbilitiesForGen(api, 3);
}
function resolveGen4Abilities(api) {
  return resolveAbilitiesForGen(api, 4);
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

// Hard check (offline-safe, no network needed): every gen4 ability slot
// must be isHidden:false. Hidden abilities debut in Gen V (Dream World);
// a single `true` here is a data bug even if every other check passes.
const hiddenGen4 = [];
for (const p of gen4Raw) {
  for (const a of p.abilities) {
    if (a.isHidden) hiddenGen4.push(`#${String(p.id).padStart(3, "0")} ${p.name}: "${a.name}"`);
  }
}
if (hiddenGen4.length === 0) {
  pass(`hard-check: all ${gen4Raw.length} gen4 species have isHidden:false on every ability slot`);
} else {
  fail(`hard-check: gen4 ability slot(s) with isHidden:true (Gen IV predates hidden abilities):\n  ${hiddenGen4.join("\n  ")}`);
}

// -----------------------------------------------------------------------
// Gen V (M10 Task b): hidden abilities go LIVE. Offline structural
// checks (no network needed): generation-aware version of the "no
// hidden abilities" hard check above --
//   - gen < 5 (gen3/gen4 above): no hidden abilities at all (unchanged).
//   - gen 5: AT MOST ONE hidden slot per species, and that hidden
//     ability must never equal one of the species' own regular slots
//     (a species can't have the same ability listed twice).
// -----------------------------------------------------------------------
const gen5MultiHidden = [];
const gen5HiddenDupesRegular = [];
for (const p of gen5Raw) {
  const hiddenSlots = p.abilities.filter((a) => a.isHidden);
  if (hiddenSlots.length > 1) {
    gen5MultiHidden.push(`#${String(p.id).padStart(3, "0")} ${p.name}: ${JSON.stringify(hiddenSlots.map((a) => a.name))}`);
  }
  if (hiddenSlots.length === 1) {
    const hiddenName = hiddenSlots[0].name;
    const regularNames = p.abilities.filter((a) => !a.isHidden).map((a) => a.name);
    if (regularNames.includes(hiddenName)) {
      gen5HiddenDupesRegular.push(`#${String(p.id).padStart(3, "0")} ${p.name}: hidden "${hiddenName}" duplicates a regular slot`);
    }
  }
}
if (gen5MultiHidden.length === 0) {
  pass(`hard-check: all ${gen5Raw.length} gen5 species have at most one isHidden:true ability slot`);
} else {
  fail(`hard-check: gen5 species with more than one hidden ability slot:\n  ${gen5MultiHidden.join("\n  ")}`);
}
if (gen5HiddenDupesRegular.length === 0) {
  pass(`hard-check: no gen5 species has its hidden ability duplicate one of its own regular ability slots`);
} else {
  fail(`hard-check: gen5 hidden ability duplicates a regular slot:\n  ${gen5HiddenDupesRegular.join("\n  ")}`);
}

const gen5HiddenTotal = gen5Raw.reduce((n, p) => n + p.abilities.filter((a) => a.isHidden).length, 0);
pass(`gen5 hidden-ability count: ${gen5HiddenTotal}/${gen5Raw.length} species have a hidden ability slot`);

// gen6 (M11 Task b): same offline structural checks as gen5 above (at
// most one hidden slot; hidden never duplicates a regular slot).
const gen6MultiHidden = [];
const gen6HiddenDupesRegular = [];
for (const p of gen6Raw) {
  const hiddenSlots = p.abilities.filter((a) => a.isHidden);
  if (hiddenSlots.length > 1) {
    gen6MultiHidden.push(`#${String(p.id).padStart(3, "0")} ${p.name}: ${JSON.stringify(hiddenSlots.map((a) => a.name))}`);
  }
  if (hiddenSlots.length === 1) {
    const hiddenName = hiddenSlots[0].name;
    const regularNames = p.abilities.filter((a) => !a.isHidden).map((a) => a.name);
    if (regularNames.includes(hiddenName)) {
      gen6HiddenDupesRegular.push(`#${String(p.id).padStart(3, "0")} ${p.name}: hidden "${hiddenName}" duplicates a regular slot`);
    }
  }
}
if (gen6MultiHidden.length === 0) {
  pass(`hard-check: all ${gen6Raw.length} gen6 species have at most one isHidden:true ability slot`);
} else {
  fail(`hard-check: gen6 species with more than one hidden ability slot:\n  ${gen6MultiHidden.join("\n  ")}`);
}
if (gen6HiddenDupesRegular.length === 0) {
  pass(`hard-check: no gen6 species has its hidden ability duplicate one of its own regular ability slots`);
} else {
  fail(`hard-check: gen6 hidden ability duplicates a regular slot:\n  ${gen6HiddenDupesRegular.join("\n  ")}`);
}
const gen6HiddenTotal = gen6Raw.reduce((n, p) => n + p.abilities.filter((a) => a.isHidden).length, 0);
pass(`gen6 hidden-ability count: ${gen6HiddenTotal}/${gen6Raw.length} species have a hidden ability slot`);

// gen7 (M12 Stage): same offline structural checks as gen5/gen6 above.
const gen7MultiHidden = [];
const gen7HiddenDupesRegular = [];
for (const p of gen7Raw) {
  const hiddenSlots = p.abilities.filter((a) => a.isHidden);
  if (hiddenSlots.length > 1) {
    gen7MultiHidden.push(`#${String(p.id).padStart(3, "0")} ${p.name}: ${JSON.stringify(hiddenSlots.map((a) => a.name))}`);
  }
  if (hiddenSlots.length === 1) {
    const hiddenName = hiddenSlots[0].name;
    const regularNames = p.abilities.filter((a) => !a.isHidden).map((a) => a.name);
    if (regularNames.includes(hiddenName)) {
      gen7HiddenDupesRegular.push(`#${String(p.id).padStart(3, "0")} ${p.name}: hidden "${hiddenName}" duplicates a regular slot`);
    }
  }
}
if (gen7MultiHidden.length === 0) {
  pass(`hard-check: all ${gen7Raw.length} gen7 species have at most one isHidden:true ability slot`);
} else {
  fail(`hard-check: gen7 species with more than one hidden ability slot:\n  ${gen7MultiHidden.join("\n  ")}`);
}
if (gen7HiddenDupesRegular.length === 0) {
  pass(`hard-check: no gen7 species has its hidden ability duplicate one of its own regular ability slots`);
} else {
  fail(`hard-check: gen7 hidden ability duplicates a regular slot:\n  ${gen7HiddenDupesRegular.join("\n  ")}`);
}
const gen7HiddenTotal = gen7Raw.reduce((n, p) => n + p.abilities.filter((a) => a.isHidden).length, 0);
pass(`gen7 hidden-ability count: ${gen7HiddenTotal}/${gen7Raw.length} species have a hidden ability slot`);

// Gen VIII structural checks are intentionally independent of the large
// Gen III-VII per-species comparison loops below. They catch malformed
// generated output even in offline CI: the complete 1..905 id range,
// the one-hidden-slot invariant, and the two Gen VIII ability cases that
// motivated the data lane (Weezing's Neutralizing Gas/Stench and
// Alcremie's Aroma Veil).
const gen8IdsContiguous = gen8Raw.length === 905 && gen8Raw.every((p, i) => p.id === i + 1);
if (gen8IdsContiguous) {
  pass(`hard-check: gen8 contains contiguous species ids 1..905 (${gen8Raw.length} records)`);
} else {
  fail(`hard-check: gen8 species ids are not contiguous 1..905 (records=${gen8Raw.length})`);
}
const gen8MultiHidden = [];
const gen8HiddenDupesRegular = [];
for (const p of gen8Raw) {
  const hiddenSlots = p.abilities.filter((a) => a.isHidden);
  if (hiddenSlots.length > 1) {
    gen8MultiHidden.push(`#${String(p.id).padStart(3, "0")} ${p.name}: ${JSON.stringify(hiddenSlots.map((a) => a.name))}`);
  }
  const regularNames = p.abilities.filter((a) => !a.isHidden).map((a) => a.name);
  for (const a of hiddenSlots) {
    if (regularNames.includes(a.name)) {
      gen8HiddenDupesRegular.push(`#${String(p.id).padStart(3, "0")} ${p.name}: hidden "${a.name}" duplicates a regular slot`);
    }
  }
}
if (gen8MultiHidden.length === 0) {
  pass(`hard-check: all ${gen8Raw.length} gen8 species have at most one isHidden:true ability slot`);
} else {
  fail(`hard-check: gen8 species with more than one hidden ability slot:\n  ${gen8MultiHidden.join("\n  ")}`);
}
if (gen8HiddenDupesRegular.length === 0) {
  pass("hard-check: no gen8 species has its hidden ability duplicate one of its own regular ability slots");
} else {
  fail(`hard-check: gen8 hidden ability duplicates a regular slot:\n  ${gen8HiddenDupesRegular.join("\n  ")}`);
}
const weezing8 = gen8Raw.find((p) => p.id === 110);
const alcremie8 = gen8Raw.find((p) => p.id === 869);
const weezing8Ok =
  weezing8 &&
  JSON.stringify(weezing8.abilities.filter((a) => !a.isHidden).map((a) => a.name).sort()) ===
    JSON.stringify(["levitate", "neutralizing-gas"].sort()) &&
  weezing8.abilities.find((a) => a.isHidden)?.name === "stench";
const alcremie8Ok =
  alcremie8 &&
  alcremie8.abilities.find((a) => !a.isHidden)?.name === "sweet-veil" &&
  alcremie8.abilities.find((a) => a.isHidden)?.name === "aroma-veil";
if (weezing8Ok) pass("named-case-gen8 #110 weezing has Levitate + Neutralizing Gas and hidden Stench");
else fail(`named-case-gen8 #110 weezing ability slots are ${JSON.stringify(weezing8?.abilities)}`);
if (alcremie8Ok) pass("named-case-gen8 #869 alcremie has Sweet Veil and hidden Aroma Veil");
else fail(`named-case-gen8 #869 alcremie ability slots are ${JSON.stringify(alcremie8?.abilities)}`);

// Gen IX (M15-A2) structural checks, same shape as Gen VIII's above --
// the complete 1..1025 id range, the one-hidden-slot invariant, and one
// named Gen IX debut case (Sprigatito: regular Overgrow, hidden Protean
// -- Bulbapedia "Sprigatito (Pokemon)" Abilities section).
if (gen9Raw) {
  const gen9IdsContiguous = gen9Raw.length === 1025 && gen9Raw.every((p, i) => p.id === i + 1);
  if (gen9IdsContiguous) {
    pass(`hard-check: gen9 contains contiguous species ids 1..1025 (${gen9Raw.length} records)`);
  } else {
    fail(`hard-check: gen9 species ids are not contiguous 1..1025 (records=${gen9Raw.length})`);
  }
  const gen9MultiHidden = [];
  const gen9HiddenDupesRegular = [];
  for (const p of gen9Raw) {
    const hiddenSlots = p.abilities.filter((a) => a.isHidden);
    if (hiddenSlots.length > 1) {
      gen9MultiHidden.push(`#${String(p.id).padStart(3, "0")} ${p.name}: ${JSON.stringify(hiddenSlots.map((a) => a.name))}`);
    }
    const regularNames = p.abilities.filter((a) => !a.isHidden).map((a) => a.name);
    for (const a of hiddenSlots) {
      if (regularNames.includes(a.name)) {
        gen9HiddenDupesRegular.push(`#${String(p.id).padStart(3, "0")} ${p.name}: hidden "${a.name}" duplicates a regular slot`);
      }
    }
  }
  if (gen9MultiHidden.length === 0) {
    pass(`hard-check: all ${gen9Raw.length} gen9 species have at most one isHidden:true ability slot`);
  } else {
    fail(`hard-check: gen9 species with more than one hidden ability slot:\n  ${gen9MultiHidden.join("\n  ")}`);
  }
  if (gen9HiddenDupesRegular.length === 0) {
    pass("hard-check: no gen9 species has its hidden ability duplicate one of its own regular ability slots");
  } else {
    fail(`hard-check: gen9 hidden ability duplicates a regular slot:\n  ${gen9HiddenDupesRegular.join("\n  ")}`);
  }
  const sprigatito9 = gen9Raw.find((p) => p.id === 906);
  const sprigatito9Ok =
    sprigatito9 &&
    sprigatito9.abilities.find((a) => !a.isHidden)?.name === "overgrow" &&
    sprigatito9.abilities.find((a) => a.isHidden)?.name === "protean";
  if (sprigatito9Ok) pass("named-case-gen9 #906 sprigatito has regular Overgrow and hidden Protean");
  else fail(`named-case-gen9 #906 sprigatito ability slots are ${JSON.stringify(sprigatito9?.abilities)}`);
}

if (OFFLINE) {
  report.push("SKIPPED (offline): PokeAPI cross-check of gen3 abilities (hard checks, named cases, per-species comparison)");
  report.push("SKIPPED (offline): PokeAPI cross-check of gen4 abilities (hard checks, named cases, per-species comparison)");
  report.push("SKIPPED (offline): PokeAPI cross-check of gen5 abilities, incl. hidden-slot debut-generation hard check + named cases");
  report.push("SKIPPED (offline): PokeAPI cross-check of gen6 abilities, incl. hidden-slot debut-generation hard check + named cases");
  report.push("SKIPPED (offline): PokeAPI cross-check of gen7 abilities, incl. hidden-slot debut-generation hard check + named cases");
  report.push("SKIPPED (offline): PokeAPI record-shape cross-check of gen8 abilities");
  report.push("SKIPPED (offline): Gen IX debut audit + PokeAPI record-shape cross-check of gen9 abilities");
} else {
  const apiById = new Map();
  await pool(gen3, 8, async (p) => {
    apiById.set(p.id, await fetchPokemon(p.id));
  });
  // gen4 covers 1-493; only fetch the extra 387-493 range here (1-386 is
  // already cached above under the same ids -- shared PokeAPI ids across
  // generations, not per-gen).
  const gen4ExtraIds = gen4.filter((p) => !apiById.has(p.id)).map((p) => p.id);
  await pool(gen4ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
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

  // =======================================================================
  // Gen IV (M9b): same checks as above, cutoff <=4, full 1-493 range.
  // =======================================================================

  // Hard check (a): no seeded gen4 ability may have debuted after Gen IV.
  const allSeededAbilityNamesGen4 = new Set();
  for (const p of gen4) for (const a of p.abilities) allSeededAbilityNamesGen4.add(a);
  const allAbilityNamesNeededGen4 = new Set(allSeededAbilityNamesGen4);
  for (const p of gen4) {
    for (const a of resolveGen4Abilities(apiById.get(p.id))) allAbilityNamesNeededGen4.add(a);
  }
  const newAbilityNamesGen4 = [...allAbilityNamesNeededGen4].filter((n) => !abilityGenByName.has(n));
  const abilityFetchErrorsGen4 = [];
  await pool(newAbilityNamesGen4, 8, async (name) => {
    try {
      abilityGenByName.set(name, await fetchAbilityGen(name));
    } catch (err) {
      abilityFetchErrorsGen4.push(`${name}: ${err.message}`);
    }
  });
  if (abilityFetchErrorsGen4.length > 0) {
    throw new Error(`Failed to resolve debut generation for abilities:\n${abilityFetchErrorsGen4.join("\n")}`);
  }

  const lateAbilitiesFoundGen4 = [];
  for (const p of gen4) {
    for (const a of p.abilities) {
      const gen = abilityGenByName.get(a);
      if (gen > 4) lateAbilitiesFoundGen4.push(`#${String(p.id).padStart(3, "0")} ${p.name}: "${a}" (Gen ${gen})`);
    }
  }
  if (lateAbilitiesFoundGen4.length === 0) {
    pass(`hard-check: no seeded gen4 ability debuted after Gen IV (${allSeededAbilityNamesGen4.size} unique abilities checked)`);
  } else {
    fail(`hard-check: seeded gen4 abilities that debuted after Gen IV:\n  ${lateAbilitiesFoundGen4.join("\n  ")}`);
  }

  // Named hard cases for Gen IV -- Clefairy/Clefable now legitimately
  // carry Magic Guard (it debuted in Gen IV itself), unlike the gen3
  // cutoff above.
  const NAMED_CASES_GEN4 = [
    { id: 35, name: "clefairy", expected: ["cute-charm", "magic-guard"] },
    { id: 36, name: "clefable", expected: ["cute-charm", "magic-guard"] },
    { id: 94, name: "gengar", expected: ["levitate"] },
    { id: 257, name: "blaziken", expected: ["blaze"] },
    { id: 279, name: "pelipper", expected: ["keen-eye"] },
  ];
  for (const { id, name, expected } of NAMED_CASES_GEN4) {
    const p = gen4.find((x) => x.id === id);
    const ok = p && JSON.stringify([...p.abilities].sort()) === JSON.stringify([...expected].sort());
    const label = `named-case-gen4 #${String(id).padStart(3, "0")} ${name} abilities === ${JSON.stringify(expected)}`;
    if (ok) {
      pass(label);
    } else {
      fail(`${label}, got ${JSON.stringify(p?.abilities)}`);
    }
  }

  let gen4ExactMatchCount = 0;
  let gen4WarnCount = 0;
  for (const p of gen4) {
    const api = apiById.get(p.id);
    const expected = resolveGen4Abilities(api);
    const seeded = [...p.abilities].sort();
    const exp = [...expected].sort();
    if (JSON.stringify(seeded) === JSON.stringify(exp)) {
      gen4ExactMatchCount++;
      pass(`gen4 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} ${JSON.stringify(seeded)}`);
      continue;
    }

    // Same generalized "unrecorded slot addition" WARN as the gen3 pass
    // above, cutoff shifted to >4. BULBAPEDIA_AUDITED_SLOT_ADDITIONS is
    // reused as-is: all 10 audited additions happened in Gen VI-VIII,
    // which is later than Gen IV too, so the same audit trail still
    // applies at this cutoff.
    const seededMissingFromExp = seeded.filter((a) => !exp.includes(a));
    const extras = exp.filter((a) => !seeded.includes(a));
    const extraGens = extras.map((a) => abilityGenByName.get(a));
    const audited = BULBAPEDIA_AUDITED_SLOT_ADDITIONS.get(p.id);
    const isAuditedAddition =
      audited && extras.length === 1 && extras[0] === audited.added && seededMissingFromExp.length === 0;
    const isUnrecordedAddition =
      seededMissingFromExp.length === 0 &&
      extras.length > 0 &&
      (extraGens.every((g) => g !== undefined && g > 4) || isAuditedAddition);

    if (isUnrecordedAddition) {
      gen4WarnCount++;
      const citation = isAuditedAddition
        ? ` (Bulbapedia-audited: gained in Gen ${audited.genAdded} — ability itself predates Gen IV but this species' slot addition does not)`
        : ` — ${JSON.stringify(extras)} debuted Gen ${extraGens.join(",")}`;
      warn(
        `gen4 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} PokeAPI current=${JSON.stringify(
          exp
        )}${citation}; past_abilities does not record slot additions`
      );
    } else {
      fail(
        `gen4 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} expected=${JSON.stringify(exp)}`
      );
    }
  }
  pass(`gen4 summary: ${gen4ExactMatchCount}/${gen4.length} exact matches, ${gen4WarnCount} unrecorded-slot-addition WARNs`);

  // Cross-file consistency: for ids 1-386, gen4's ability set must be a
  // superset of (or equal to) gen3's -- the cutoff-4 filter is strictly
  // more permissive than cutoff-3, so it can only ever ADD slots (e.g.
  // Magic Guard on Clefairy), never remove one gen3 already kept.
  let gen4SupersetMismatches = 0;
  const gen4ById = new Map(gen4.map((p) => [p.id, p]));
  for (const p3 of gen3) {
    const p4 = gen4ById.get(p3.id);
    const missing = p3.abilities.filter((a) => !p4.abilities.includes(a));
    if (missing.length > 0) {
      fail(
        `gen3-gen4-superset #${String(p3.id).padStart(3, "0")} ${p3.name.padEnd(12)} gen3=${JSON.stringify(p3.abilities)} gen4=${JSON.stringify(p4.abilities)} missing from gen4: ${JSON.stringify(missing)}`
      );
      gen4SupersetMismatches++;
    }
  }
  if (gen4SupersetMismatches === 0) {
    pass(`gen3-gen4-superset: all ${gen3.length} species (1-386) have gen4 abilities ⊇ gen3 abilities`);
  }

  // =======================================================================
  // Gen V (M10 Task b): hidden abilities go live. Cross-check both the
  // regular ability set (same shape as gen3/gen4 above) AND the hidden
  // slot against PokeAPI's past_abilities, full 1-649 range.
  // =======================================================================

  // resolveAbilitiesForGen (used for gen3/gen4) explicitly filters OUT
  // hidden entries (`if (!a.is_hidden) ...`) since hidden abilities don't
  // exist pre-gen5. This is the gen5-only counterpart that also resolves
  // the (at most one) hidden slot, using the same per-slot "earliest
  // entry with gen >= cutoff" resolution rule, with the documented
  // special case: a past_abilities entry with `ability: null,
  // is_hidden: true` marks the generation a hidden slot was INTRODUCED,
  // meaning "no hidden ability existed before this cutoff" rather than a
  // real ability value (see file header / docs/DATA-SOURCES.md).
  function resolveGen5AbilitiesFull(api, cutoff) {
    const currentRegularBySlot = new Map();
    let currentHidden = null;
    for (const a of api.abilities) {
      if (a.is_hidden) currentHidden = a.ability.name;
      else currentRegularBySlot.set(a.slot, a.ability.name);
    }
    const pastRegularForSlot = new Map();
    let pastHidden; // { gen, name: string|null }
    for (const pa of api.past_abilities ?? []) {
      const gen = genNum(pa.generation.name);
      if (gen < cutoff) continue;
      for (const a of pa.abilities) {
        if (a.is_hidden) {
          if (!pastHidden || gen < pastHidden.gen) {
            pastHidden = { gen, name: a.ability ? a.ability.name : null };
          }
        } else {
          if (!a.ability) continue;
          const existing = pastRegularForSlot.get(a.slot);
          if (!existing || gen < existing.gen) pastRegularForSlot.set(a.slot, { gen, name: a.ability.name });
        }
      }
    }
    const slots = new Set([...currentRegularBySlot.keys(), ...pastRegularForSlot.keys()]);
    const regular = [];
    for (const slot of slots) {
      const past = pastRegularForSlot.get(slot);
      regular.push(past ? past.name : currentRegularBySlot.get(slot));
    }
    const hidden = pastHidden ? pastHidden.name : currentHidden; // pastHidden.name === null => no hidden slot yet at cutoff
    return { regular: regular.filter(Boolean), hidden: hidden ?? null };
  }

  const gen5ExtraIds = gen5.filter((p) => !apiById.has(p.id)).map((p) => p.id);
  await pool(gen5ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });

  // Hard check: every seeded gen5 ability (regular OR hidden) must have
  // debuted at or before Gen V.
  const allSeededAbilityNamesGen5 = new Set();
  for (const p of gen5Raw) for (const a of p.abilities) allSeededAbilityNamesGen5.add(a.name);
  const allAbilityNamesNeededGen5 = new Set(allSeededAbilityNamesGen5);
  for (const p of gen5) {
    const resolved = resolveGen5AbilitiesFull(apiById.get(p.id), 5);
    for (const a of resolved.regular) allAbilityNamesNeededGen5.add(a);
    if (resolved.hidden) allAbilityNamesNeededGen5.add(resolved.hidden);
  }
  const newAbilityNamesGen5 = [...allAbilityNamesNeededGen5].filter((n) => !abilityGenByName.has(n));
  const abilityFetchErrorsGen5 = [];
  await pool(newAbilityNamesGen5, 8, async (name) => {
    try {
      abilityGenByName.set(name, await fetchAbilityGen(name));
    } catch (err) {
      abilityFetchErrorsGen5.push(`${name}: ${err.message}`);
    }
  });
  if (abilityFetchErrorsGen5.length > 0) {
    throw new Error(`Failed to resolve debut generation for abilities:\n${abilityFetchErrorsGen5.join("\n")}`);
  }

  const lateAbilitiesFoundGen5 = [];
  for (const p of gen5Raw) {
    for (const a of p.abilities) {
      const gen = abilityGenByName.get(a.name);
      if (gen > 5) lateAbilitiesFoundGen5.push(`#${String(p.id).padStart(3, "0")} ${p.name}: "${a.name}" (${a.isHidden ? "hidden" : "regular"}, Gen ${gen})`);
    }
  }
  if (lateAbilitiesFoundGen5.length === 0) {
    pass(`hard-check: no seeded gen5 ability (regular or hidden) debuted after Gen V (${allSeededAbilityNamesGen5.size} unique abilities checked)`);
  } else {
    fail(`hard-check: seeded gen5 abilities that debuted after Gen V:\n  ${lateAbilitiesFoundGen5.join("\n  ")}`);
  }

  // Named hard cases -- adjudicated against Bulbapedia (see
  // docs/DATA-SOURCES.md / src/data/history/ability-overrides.json). All
  // 6 confirmed to fall out of Showdown's gen5-mod chain-rollback +
  // PokeAPI cross-check with NO ability-overrides.json entry needed:
  //   - Pikachu: HA Lightning Rod (long-standing, unchanged since Gen V
  //     Dream World distribution).
  //   - Clefairy/Clefable: HA Friend Guard (Cute Charm/Magic Guard
  //     regular, per M9's Gen IV Magic Guard fact -- unchanged at gen5).
  //   - Gengar: NO hidden ability at all in Gen V (regular = Levitate
  //     only; Bulbapedia confirms Gengar has never had a documented
  //     Hidden Ability in the abilities infobox row -- Cursed Body is a
  //     REGULAR ability replacing Levitate from Gen VII onward, not
  //     related to a hidden slot).
  //   - Chandelure: HA Shadow Tag in Gen V specifically -- Bulbapedia,
  //     checked live 2026-09-01: "in Generation V, Chandelure's hidden
  //     ability was listed as Shadow Tag, but this was replaced with
  //     Infiltrator starting in Generation VI". Showdown's gen5 mod
  //     explicitly overrides `H: "Shadow Tag"` for this species (unlike
  //     Pikachu/Clefairy/Serperior below, which inherit their gen5 H
  //     value unchanged from later mods because the value never
  //     changed) -- confirming the mod snapshot is gen5-accurate here,
  //     not just a current-value leak.
  //   - Serperior: HA Contrary (well-documented, unchanged since Gen V).
  const NAMED_CASES_GEN5 = [
    { id: 25, name: "pikachu", expectedRegular: ["static"], expectedHidden: "lightning-rod" },
    { id: 35, name: "clefairy", expectedRegular: ["cute-charm", "magic-guard"], expectedHidden: "friend-guard" },
    // NOTE: Clefable's HA is Unaware, NOT Friend Guard -- Bulbapedia
    // confirmed live (2026-09-01) it does not share Clefairy's hidden
    // ability despite being its evolution. Verified against Showdown's
    // gen5-mod-resolved chain too (matches).
    { id: 36, name: "clefable", expectedRegular: ["cute-charm", "magic-guard"], expectedHidden: "unaware" },
    { id: 94, name: "gengar", expectedRegular: ["levitate"], expectedHidden: null },
    { id: 609, name: "chandelure", expectedRegular: ["flash-fire", "flame-body"], expectedHidden: "shadow-tag" },
    { id: 497, name: "serperior", expectedRegular: ["overgrow"], expectedHidden: "contrary" },
  ];
  for (const { id, name, expectedRegular, expectedHidden } of NAMED_CASES_GEN5) {
    const p = gen5Raw.find((x) => x.id === id);
    const regular = p ? p.abilities.filter((a) => !a.isHidden).map((a) => a.name).sort() : [];
    const hidden = p ? (p.abilities.find((a) => a.isHidden)?.name ?? null) : null;
    const ok =
      p &&
      JSON.stringify(regular) === JSON.stringify([...expectedRegular].sort()) &&
      hidden === expectedHidden;
    const label = `named-case-gen5 #${String(id).padStart(3, "0")} ${name} regular=${JSON.stringify(expectedRegular)} hidden=${JSON.stringify(expectedHidden)}`;
    if (ok) {
      pass(label);
    } else {
      fail(`${label}, got regular=${JSON.stringify(regular)} hidden=${JSON.stringify(hidden)}`);
    }
  }

  // Per-species comparison against PokeAPI, generalized WARN path
  // (unrecorded slot additions) reused as-is from the gen3/gen4 pass
  // above -- same rationale, cutoff shifted to >5. Regular and hidden
  // are compared together as one flattened, sorted name list (matching
  // this file's existing `gen5`/`gen3`/`gen4` flattened-name arrays) so
  // the diffing logic doesn't need a third shape.
  let gen5ExactMatchCount = 0;
  let gen5WarnCount = 0;
  for (const p of gen5) {
    const api = apiById.get(p.id);
    const resolved = resolveGen5AbilitiesFull(api, 5);
    const expected = [...resolved.regular, ...(resolved.hidden ? [resolved.hidden] : [])];
    const seeded = [...p.abilities].sort();
    const exp = [...expected].sort();
    if (JSON.stringify(seeded) === JSON.stringify(exp)) {
      gen5ExactMatchCount++;
      pass(`gen5 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} ${JSON.stringify(seeded)}`);
      continue;
    }

    const seededMissingFromExp = seeded.filter((a) => !exp.includes(a));
    const extras = exp.filter((a) => !seeded.includes(a));
    const extraGens = extras.map((a) => abilityGenByName.get(a));
    // Reuses BULBAPEDIA_AUDITED_SLOT_ADDITIONS (already covers
    // koffing/weezing/wingull/pelipper/torkoal/feebas/milotic/jigglypuff-
    // family from the gen3/gen4 audit -- all still later than Gen V too)
    // plus three NEW Gen-V-scoped entries found while implementing this
    // milestone's gen5 cross-check, each individually confirmed against
    // Bulbapedia (2026-09-01, "Base stats"-style split ability tables):
    // Roggenrola/Boldore gain Weak Armor, Gigalith gains Sand Stream, and
    // Vanillite/Vanillish gain Snow Cloak / Vanilluxe gains Snow Warning
    // -- all four as a REGULAR slot starting Generation VII (their Gen V
    // hidden ability, Sand Force / Weak Armor respectively, is unaffected
    // and already seeded correctly).
    const auditedGen5 = new Map([
      ...[...BULBAPEDIA_AUDITED_SLOT_ADDITIONS].map(([id, v]) => [id, { name: v.name, added: [v.added], genAdded: v.genAdded }]),
      // Koffing/Weezing gain BOTH a regular slot (Neutralizing Gas) AND a
      // hidden slot (Stench) simultaneously in Gen VIII -- Bulbapedia,
      // checked live 2026-09-01: "Levitate or Neutralizing Gas" (regular,
      // Gen VIII+) and Stench listed as the Gen VIII+ Hidden Ability. Our
      // gen5 data (Levitate only, no hidden) is correct for Gen V.
      [109, { name: "koffing", added: ["neutralizing-gas", "stench"], genAdded: "VIII" }],
      [110, { name: "weezing", added: ["neutralizing-gas", "stench"], genAdded: "VIII" }],
      [524, { name: "roggenrola", added: ["weak-armor"], genAdded: "VII" }],
      [525, { name: "boldore", added: ["weak-armor"], genAdded: "VII" }],
      [526, { name: "gigalith", added: ["sand-stream"], genAdded: "VII" }],
      [582, { name: "vanillite", added: ["snow-cloak"], genAdded: "VII" }],
      [583, { name: "vanillish", added: ["snow-cloak"], genAdded: "VII" }],
      [584, { name: "vanilluxe", added: ["snow-warning"], genAdded: "VII" }],
    ]);
    const audited = auditedGen5.get(p.id);
    // Negative guard (M12 fix round, finding 1): a seeded ability that
    // the audit map itself says doesn't debut for this species until
    // AFTER the generation being checked is a wrongly-resurrected
    // ability, no matter what else is going on with `extras` -- it must
    // never be allowed to ride along inside the WARN branch below just
    // because some OTHER, still-legitimately-late extra ability is also
    // present. (Reproduces/closes the reviewer's mutation 12: seeding
    // Koffing/#109 with a hidden "stench" -- audited genAdded "VIII",
    // i.e. Gen VIII -- while checking at cutoff 5 must FAIL, not get
    // absorbed into the pre-existing "neutralizing-gas" WARN.)
    const wronglyEarlySeeded = audited
      ? seeded.filter((a) => audited.added.includes(a) && romanToGenNum(audited.genAdded) > 5)
      : [];
    const isAuditedAddition =
      audited &&
      extras.length === audited.added.length &&
      extras.every((a) => audited.added.includes(a)) &&
      seededMissingFromExp.length === 0;
    const isUnrecordedAddition =
      seededMissingFromExp.length === 0 &&
      extras.length > 0 &&
      (extraGens.every((g) => g !== undefined && g > 5) || isAuditedAddition);

    if (wronglyEarlySeeded.length > 0) {
      fail(
        `gen5 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} includes ${JSON.stringify(
          wronglyEarlySeeded
        )}, audited as not debuting for this species until Gen ${audited.genAdded} (after this cutoff)`
      );
    } else if (isUnrecordedAddition) {
      gen5WarnCount++;
      const citation = isAuditedAddition
        ? ` (Bulbapedia-audited: gained in Gen ${audited.genAdded} -- ability itself predates Gen V but this species' slot addition does not)`
        : ` — ${JSON.stringify(extras)} debuted Gen ${extraGens.join(",")}`;
      warn(
        `gen5 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} PokeAPI current=${JSON.stringify(
          exp
        )}${citation}; past_abilities does not record slot additions`
      );
    } else {
      fail(
        `gen5 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} expected=${JSON.stringify(exp)}`
      );
    }
  }
  pass(`gen5 summary: ${gen5ExactMatchCount}/${gen5.length} exact matches, ${gen5WarnCount} unrecorded-slot-addition WARNs`);

  // =======================================================================
  // Gen VI (M11 Task b): same checks as Gen V above, cutoff <=6, full
  // 1-721 range. resolveGen5AbilitiesFull/resolveAbilitiesForGen are
  // generation-agnostic (their `cutoff` parameter), so reused as-is.
  // =======================================================================
  const gen6ExtraIds = gen6.filter((p) => !apiById.has(p.id)).map((p) => p.id);
  await pool(gen6ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });

  const allSeededAbilityNamesGen6 = new Set();
  for (const p of gen6Raw) for (const a of p.abilities) allSeededAbilityNamesGen6.add(a.name);
  const allAbilityNamesNeededGen6 = new Set(allSeededAbilityNamesGen6);
  for (const p of gen6) {
    const resolved = resolveGen5AbilitiesFull(apiById.get(p.id), 6);
    for (const a of resolved.regular) allAbilityNamesNeededGen6.add(a);
    if (resolved.hidden) allAbilityNamesNeededGen6.add(resolved.hidden);
  }
  const newAbilityNamesGen6 = [...allAbilityNamesNeededGen6].filter((n) => !abilityGenByName.has(n));
  const abilityFetchErrorsGen6 = [];
  await pool(newAbilityNamesGen6, 8, async (name) => {
    try {
      abilityGenByName.set(name, await fetchAbilityGen(name));
    } catch (err) {
      abilityFetchErrorsGen6.push(`${name}: ${err.message}`);
    }
  });
  if (abilityFetchErrorsGen6.length > 0) {
    throw new Error(`Failed to resolve debut generation for abilities:\n${abilityFetchErrorsGen6.join("\n")}`);
  }

  const lateAbilitiesFoundGen6 = [];
  for (const p of gen6Raw) {
    for (const a of p.abilities) {
      const gen = abilityGenByName.get(a.name);
      if (gen > 6) lateAbilitiesFoundGen6.push(`#${String(p.id).padStart(3, "0")} ${p.name}: "${a.name}" (${a.isHidden ? "hidden" : "regular"}, Gen ${gen})`);
    }
  }
  if (lateAbilitiesFoundGen6.length === 0) {
    pass(`hard-check: no seeded gen6 ability (regular or hidden) debuted after Gen VI (${allSeededAbilityNamesGen6.size} unique abilities checked)`);
  } else {
    fail(`hard-check: seeded gen6 abilities that debuted after Gen VI:\n  ${lateAbilitiesFoundGen6.join("\n  ")}`);
  }

  // Named hard cases -- adjudicated against Bulbapedia and the task's
  // required named checks. Chandelure's Gen VI hidden ability (Infiltrator,
  // replacing Gen V's Shadow Tag -- see the gen5 NAMED_CASES_GEN5 comment
  // above for the citation) falls out of Showdown's gen6-mod chain
  // rollback with NO ability-overrides.json entry needed: confirmed by
  // running the seeder and inspecting gen6.json directly (2026-09-08).
  const NAMED_CASES_GEN6 = [
    { id: 609, name: "chandelure", expectedRegular: ["flash-fire", "flame-body"], expectedHidden: "infiltrator" },
    { id: 35, name: "clefairy", expectedRegular: ["cute-charm", "magic-guard"], expectedHidden: "friend-guard" },
    { id: 700, name: "sylveon", expectedRegular: ["cute-charm"], expectedHidden: "pixilate" },
    { id: 681, name: "aegislash", expectedRegular: ["stance-change"], expectedHidden: null },
  ];
  for (const { id, name, expectedRegular, expectedHidden } of NAMED_CASES_GEN6) {
    const p = gen6Raw.find((x) => x.id === id);
    const regular = p ? p.abilities.filter((a) => !a.isHidden).map((a) => a.name).sort() : [];
    const hidden = p ? (p.abilities.find((a) => a.isHidden)?.name ?? null) : null;
    const ok =
      p &&
      JSON.stringify(regular) === JSON.stringify([...expectedRegular].sort()) &&
      hidden === expectedHidden;
    const label = `named-case-gen6 #${String(id).padStart(3, "0")} ${name} regular=${JSON.stringify(expectedRegular)} hidden=${JSON.stringify(expectedHidden)}`;
    if (ok) {
      pass(label);
    } else {
      fail(`${label}, got regular=${JSON.stringify(regular)} hidden=${JSON.stringify(hidden)}`);
    }
  }

  // Per-species comparison against PokeAPI, same generalized WARN path as
  // gen5 above, cutoff shifted to >6. Reuses the same auditedGen5-shaped
  // map (all entries there are Gen VII/VIII additions, i.e. still later
  // than Gen VI) plus Gothita's Gen VI Competitive addition (found live
  // while seeding gen6.json -- seed-gen-data.mjs's dropped-ability log
  // reported it as dropped from the RAW pre-Gen-VI ability set, meaning
  // PokeAPI's past_abilities has no record of it either).
  const auditedGen6 = new Map([
    // Wingull/Pelipper/Torkoal: BULBAPEDIA_AUDITED_SLOT_ADDITIONS above
    // (an M9 map, gen3/gen4-scoped) labels these "VI"/"VI"/"VII" -- at
    // gen6 cutoff the VI/VII distinction actually matters (unlike at
    // gen3/gen4/gen5 cutoffs, where "later than this gen" was true either
    // way), so this was re-verified live against each species' own
    // Bulbapedia infobox (2026-09-08): Wingull's Hydration, Pelipper's
    // Drizzle, and Torkoal's Drought are ALL marked "Generation VII+"
    // (not VI) -- i.e. the M9 map's "VI" labels for Wingull/Pelipper were
    // wrong (Torkoal's "VII" was already correct). Corrected here;
    // src/data/history/ability-overrides.json is NOT the right place for
    // this since it's a documentation-only citation fix, not a seeded
    // value that disagrees with Bulbapedia.
    [278, { name: "wingull", added: ["hydration"], genAdded: "VII" }],
    [279, { name: "pelipper", added: ["drizzle"], genAdded: "VII" }],
    [324, { name: "torkoal", added: ["drought"], genAdded: "VII" }],
    [109, { name: "koffing", added: ["neutralizing-gas", "stench"], genAdded: "VIII" }],
    [110, { name: "weezing", added: ["neutralizing-gas", "stench"], genAdded: "VIII" }],
    [524, { name: "roggenrola", added: ["weak-armor"], genAdded: "VII" }],
    [525, { name: "boldore", added: ["weak-armor"], genAdded: "VII" }],
    [526, { name: "gigalith", added: ["sand-stream"], genAdded: "VII" }],
    [582, { name: "vanillite", added: ["snow-cloak"], genAdded: "VII" }],
    [583, { name: "vanillish", added: ["snow-cloak"], genAdded: "VII" }],
    [584, { name: "vanilluxe", added: ["snow-warning"], genAdded: "VII" }],
  ]);

  let gen6ExactMatchCount = 0;
  let gen6WarnCount = 0;
  for (const p of gen6) {
    const api = apiById.get(p.id);
    const resolved = resolveGen5AbilitiesFull(api, 6);
    const expected = [...resolved.regular, ...(resolved.hidden ? [resolved.hidden] : [])];
    const seeded = [...p.abilities].sort();
    const exp = [...expected].sort();
    if (JSON.stringify(seeded) === JSON.stringify(exp)) {
      gen6ExactMatchCount++;
      pass(`gen6 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} ${JSON.stringify(seeded)}`);
      continue;
    }

    const seededMissingFromExp = seeded.filter((a) => !exp.includes(a));
    const extras = exp.filter((a) => !seeded.includes(a));
    const extraGens = extras.map((a) => abilityGenByName.get(a));
    const audited = auditedGen6.get(p.id);
    // Negative guard (M12 fix round, finding 1) -- see the gen5 loop
    // above for the full rationale; reused as-is at cutoff 6.
    const wronglyEarlySeeded = audited
      ? seeded.filter((a) => audited.added.includes(a) && romanToGenNum(audited.genAdded) > 6)
      : [];
    const isAuditedAddition =
      audited &&
      extras.length === audited.added.length &&
      extras.every((a) => audited.added.includes(a)) &&
      seededMissingFromExp.length === 0;
    const isUnrecordedAddition =
      seededMissingFromExp.length === 0 &&
      extras.length > 0 &&
      (extraGens.every((g) => g !== undefined && g > 6) || isAuditedAddition);

    if (wronglyEarlySeeded.length > 0) {
      fail(
        `gen6 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} includes ${JSON.stringify(
          wronglyEarlySeeded
        )}, audited as not debuting for this species until Gen ${audited.genAdded} (after this cutoff)`
      );
    } else if (isUnrecordedAddition) {
      gen6WarnCount++;
      const citation = isAuditedAddition
        ? ` (Bulbapedia-audited: gained in Gen ${audited.genAdded} -- ability itself predates Gen VI but this species' slot addition does not)`
        : ` — ${JSON.stringify(extras)} debuted Gen ${extraGens.join(",")}`;
      warn(
        `gen6 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} PokeAPI current=${JSON.stringify(
          exp
        )}${citation}; past_abilities does not record slot additions`
      );
    } else {
      fail(
        `gen6 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} expected=${JSON.stringify(exp)}`
      );
    }
  }
  pass(`gen6 summary: ${gen6ExactMatchCount}/${gen6.length} exact matches, ${gen6WarnCount} unrecorded-slot-addition WARNs`);

  // =======================================================================
  // Gen VII (M12 Stage): same checks as Gen VI above, cutoff <=7, full
  // 1-809 range.
  // =======================================================================
  const gen7ExtraIds = gen7.filter((p) => !apiById.has(p.id)).map((p) => p.id);
  await pool(gen7ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });

  const allSeededAbilityNamesGen7 = new Set();
  for (const p of gen7Raw) for (const a of p.abilities) allSeededAbilityNamesGen7.add(a.name);
  const allAbilityNamesNeededGen7 = new Set(allSeededAbilityNamesGen7);
  for (const p of gen7) {
    const resolved = resolveGen5AbilitiesFull(apiById.get(p.id), 7);
    for (const a of resolved.regular) allAbilityNamesNeededGen7.add(a);
    if (resolved.hidden) allAbilityNamesNeededGen7.add(resolved.hidden);
  }
  const newAbilityNamesGen7 = [...allAbilityNamesNeededGen7].filter((n) => !abilityGenByName.has(n));
  const abilityFetchErrorsGen7 = [];
  await pool(newAbilityNamesGen7, 8, async (name) => {
    try {
      abilityGenByName.set(name, await fetchAbilityGen(name));
    } catch (err) {
      abilityFetchErrorsGen7.push(`${name}: ${err.message}`);
    }
  });
  if (abilityFetchErrorsGen7.length > 0) {
    throw new Error(`Failed to resolve debut generation for abilities:\n${abilityFetchErrorsGen7.join("\n")}`);
  }

  const lateAbilitiesFoundGen7 = [];
  for (const p of gen7Raw) {
    for (const a of p.abilities) {
      const gen = abilityGenByName.get(a.name);
      if (gen > 7) lateAbilitiesFoundGen7.push(`#${String(p.id).padStart(3, "0")} ${p.name}: "${a.name}" (${a.isHidden ? "hidden" : "regular"}, Gen ${gen})`);
    }
  }
  if (lateAbilitiesFoundGen7.length === 0) {
    pass(`hard-check: no seeded gen7 ability (regular or hidden) debuted after Gen VII (${allSeededAbilityNamesGen7.size} unique abilities checked)`);
  } else {
    fail(`hard-check: seeded gen7 abilities that debuted after Gen VII:\n  ${lateAbilitiesFoundGen7.join("\n  ")}`);
  }

  // Named hard cases -- adjudicated against Bulbapedia. Gengar's regular
  // ability changes from Levitate to Cursed Body starting Generation VII
  // (per this file's own gen5 NAMED_CASES_GEN5 comment above: "Cursed
  // Body is a REGULAR ability replacing Levitate from Gen VII onward, not
  // related to a hidden slot") -- confirmed by inspecting the seeded
  // gen7.json directly (2026-09-08); no ability-overrides.json entry
  // needed, it falls out of Showdown's gen7-mod chain. The other four
  // species are named specifically because they're UNCHANGED from Gen VI
  // (asserting continuity, not just novelty).
  //
  // Koffing/Weezing (#109/#110) are named here as an explicit NEGATIVE
  // case (M12 fix round, finding 1): both gain a regular slot
  // (Neutralizing Gas) AND a hidden slot (Stench) simultaneously, but
  // not until Gen VIII (see auditedGen6's [109]/[110] entries above) --
  // at the Gen VII cutoff neither should exist yet, so this asserts
  // Levitate-only/no-hidden directly rather than relying solely on the
  // generalized WARN-vs-FAIL classifier's `wronglyEarlySeeded` guard.
  const NAMED_CASES_GEN7 = [
    { id: 94, name: "gengar", expectedRegular: ["cursed-body"], expectedHidden: null },
    { id: 609, name: "chandelure", expectedRegular: ["flash-fire", "flame-body"], expectedHidden: "infiltrator" },
    { id: 35, name: "clefairy", expectedRegular: ["cute-charm", "magic-guard"], expectedHidden: "friend-guard" },
    { id: 700, name: "sylveon", expectedRegular: ["cute-charm"], expectedHidden: "pixilate" },
    { id: 681, name: "aegislash", expectedRegular: ["stance-change"], expectedHidden: null },
    { id: 25, name: "pikachu", expectedRegular: ["static"], expectedHidden: "lightning-rod" },
    { id: 109, name: "koffing", expectedRegular: ["levitate"], expectedHidden: null },
    { id: 110, name: "weezing", expectedRegular: ["levitate"], expectedHidden: null },
  ];
  for (const { id, name, expectedRegular, expectedHidden } of NAMED_CASES_GEN7) {
    const p = gen7Raw.find((x) => x.id === id);
    const regular = p ? p.abilities.filter((a) => !a.isHidden).map((a) => a.name).sort() : [];
    const hidden = p ? (p.abilities.find((a) => a.isHidden)?.name ?? null) : null;
    const ok =
      p &&
      JSON.stringify(regular) === JSON.stringify([...expectedRegular].sort()) &&
      hidden === expectedHidden;
    const label = `named-case-gen7 #${String(id).padStart(3, "0")} ${name} regular=${JSON.stringify(expectedRegular)} hidden=${JSON.stringify(expectedHidden)}`;
    if (ok) {
      pass(label);
    } else {
      fail(`${label}, got regular=${JSON.stringify(regular)} hidden=${JSON.stringify(hidden)}`);
    }
  }

  // Per-species comparison against PokeAPI, same generalized WARN path as
  // gen5/gen6 above, cutoff shifted to >7. Reuses auditedGen6's map as a
  // base (every entry there landed at Gen VII or VIII, i.e. at or before
  // this cutoff -- so unlike the gen5->gen6 reuse, additions AT Gen VII
  // itself are now "on time", not "still later", for gen7's own cutoff;
  // handled correctly because isUnrecordedAddition's `extraGens.every(g
  // => g > cutoff)` branch no longer needs those entries -- they'll
  // simply exact-match instead of needing a WARN, UNLESS Showdown's
  // gen7-mod snapshot itself doesn't carry the addition yet, in which
  // case the audited-map WARN path still applies as a fallback).
  // Tapu Koko/Lele/Bulu/Fini (#785-788) Hidden Ability fix (M12 Stage 2).
  // Was previously a KNOWN_SEEDER_BUGS_GEN7_ABILITIES disclosed WARNING --
  // all four Tapu guardians were missing their Hidden Ability (Telepathy)
  // in the seeded gen7.json, confirmed against Bulbapedia (each Tapu's
  // own species page lists Telepathy as the Hidden Ability, unchanged
  // since their Gen VII debut) AND against Pokemon Showdown's pinned
  // data/pokedex.ts directly (`tapukoko: { abilities: { 0: "Electric
  // Surge", H: "Telepathy" }, ... }` -- the H slot IS present in the raw
  // source Showdown data). Root cause: mods/gen7/pokedex.ts's per-Tapu
  // overlay entries (`{ inherit: true, abilities: { 0: "<surge>" } }`, a
  // no-op restatement of the regular slot) wholesale-replaced the
  // abilities object and dropped the inherited H slot -- fixed in
  // seed-gen-data.mjs's applyMod() by inheriting the "H" slot specifically
  // (not regular slots, which stay a full replace -- several OTHER
  // species' regular/hidden ability additions are genuinely gen-gated and
  // must not be resurrected early, see that function's header comment) for
  // any Gen VII-debut species (national id > GEN_MAX_SPECIES[6]) whose
  // gen7 mod entry omits it. Now asserted as a hard, named expectation
  // below rather than a disclosed WARNING.
  for (const id of [785, 786, 787, 788]) {
    const p = gen7Raw.find((x) => x.id === id);
    const hidden = p?.abilities.find((a) => a.isHidden)?.name;
    const label = `gen7 #${id} ${p?.name} hidden ability === "telepathy"`;
    if (hidden === "telepathy") { pass(label); } else { fail(`${label}, got ${JSON.stringify(hidden)}`); }
  }

  let gen7ExactMatchCount = 0;
  let gen7WarnCount = 0;
  for (const p of gen7) {
    const api = apiById.get(p.id);
    const resolved = resolveGen5AbilitiesFull(api, 7);
    const expected = [...resolved.regular, ...(resolved.hidden ? [resolved.hidden] : [])];
    const seeded = [...p.abilities].sort();
    const exp = [...expected].sort();
    if (JSON.stringify(seeded) === JSON.stringify(exp)) {
      gen7ExactMatchCount++;
      pass(`gen7 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} ${JSON.stringify(seeded)}`);
      continue;
    }

    const seededMissingFromExp = seeded.filter((a) => !exp.includes(a));
    const extras = exp.filter((a) => !seeded.includes(a));
    const extraGens = extras.map((a) => abilityGenByName.get(a));
    const audited = auditedGen6.get(p.id);
    // Negative guard (M12 fix round, finding 1) -- see the gen5 loop
    // above for the full rationale; reused as-is at cutoff 7. This is
    // the exact branch the reviewer's mutation 12 exercises: seeding
    // Koffing/#109 with a hidden "stench" ability. Without this guard,
    // seededMissingFromExp is empty (both "levitate" and "stench" are
    // in exp) and the one remaining extra ("neutralizing-gas") still
    // postdates Gen VII, so isUnrecordedAddition would wrongly absorb
    // the mutation into the pre-existing WARN instead of failing.
    const wronglyEarlySeeded = audited
      ? seeded.filter((a) => audited.added.includes(a) && romanToGenNum(audited.genAdded) > 7)
      : [];
    const isAuditedAddition =
      audited &&
      extras.length === audited.added.length &&
      extras.every((a) => audited.added.includes(a)) &&
      seededMissingFromExp.length === 0;
    const isUnrecordedAddition =
      seededMissingFromExp.length === 0 &&
      extras.length > 0 &&
      (extraGens.every((g) => g !== undefined && g > 7) || isAuditedAddition);

    if (wronglyEarlySeeded.length > 0) {
      fail(
        `gen7 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} includes ${JSON.stringify(
          wronglyEarlySeeded
        )}, audited as not debuting for this species until Gen ${audited.genAdded} (after this cutoff)`
      );
    } else if (isUnrecordedAddition) {
      gen7WarnCount++;
      const citation = isAuditedAddition
        ? ` (Bulbapedia-audited: gained in Gen ${audited.genAdded} -- ability itself predates Gen VII but this species' slot addition does not)`
        : ` — ${JSON.stringify(extras)} debuted Gen ${extraGens.join(",")}`;
      warn(
        `gen7 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} PokeAPI current=${JSON.stringify(
          exp
        )}${citation}; past_abilities does not record slot additions`
      );
    } else {
      fail(
        `gen7 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded=${JSON.stringify(seeded)} expected=${JSON.stringify(exp)}`
      );
    }
  }
  pass(`gen7 summary: ${gen7ExactMatchCount}/${gen7.length} exact matches, ${gen7WarnCount} unrecorded-slot-addition WARNs`);

  // Gen VIII API coverage check. The detailed generation-aware ability
  // comparison remains intentionally scoped to the historical lanes above;
  // this check ensures every newly seeded #810-905 record still resolves to
  // a live PokeAPI payload with a well-formed ability list.
  const gen8ExtraIds = gen8.filter((p) => !apiById.has(p.id)).map((p) => p.id);
  await pool(gen8ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });
  const gen8ApiShapeFailures = [];
  for (const p of gen8) {
    const api = apiById.get(p.id);
    if (!api || api.id !== p.id || !Array.isArray(api.abilities) || api.abilities.length === 0) {
      gen8ApiShapeFailures.push(`#${String(p.id).padStart(3, "0")} ${p.name}`);
    }
  }
  if (gen8ApiShapeFailures.length === 0) {
    pass(`gen8 PokeAPI record-shape cross-check: ${gen8.length}/${gen8.length} species have ability payloads`);
  } else {
    fail(`gen8 PokeAPI record-shape cross-check failed for ${gen8ApiShapeFailures.length} species: ${gen8ApiShapeFailures.join(", ")}`);
  }

  // F7 (M15-A2 review, pre-existing gap): gen8 was the only generation
  // with an API-coverage check but no inverse-debut hard-check (gens 3-7
  // and, as of M15-A2, gen9 all have one). Same "no seeded ability may
  // have debuted after this generation" gate as those, applied to gen8.
  const allSeededAbilityNamesGen8 = new Set();
  for (const p of gen8Raw) for (const a of p.abilities) allSeededAbilityNamesGen8.add(a.name);
  const newAbilityNamesGen8 = [...allSeededAbilityNamesGen8].filter((n) => !abilityGenByName.has(n));
  const abilityFetchErrorsGen8 = [];
  await pool(newAbilityNamesGen8, 8, async (name) => {
    try {
      abilityGenByName.set(name, await fetchAbilityGen(name));
    } catch (err) {
      abilityFetchErrorsGen8.push(`${name}: ${err.message}`);
    }
  });
  if (abilityFetchErrorsGen8.length > 0) {
    throw new Error(`Failed to resolve debut generation for gen8 abilities:\n${abilityFetchErrorsGen8.join("\n")}`);
  }
  const lateAbilitiesFoundGen8 = [];
  for (const p of gen8Raw) {
    for (const a of p.abilities) {
      const gen = abilityGenByName.get(a.name);
      if (gen > 8) lateAbilitiesFoundGen8.push(`#${String(p.id).padStart(3, "0")} ${p.name}: "${a.name}" (${a.isHidden ? "hidden" : "regular"}, Gen ${gen})`);
    }
  }
  if (lateAbilitiesFoundGen8.length === 0) {
    pass(`hard-check: no seeded gen8 ability (regular or hidden) debuted after Gen VIII (${allSeededAbilityNamesGen8.size} unique abilities checked)`);
  } else {
    fail(`hard-check: seeded gen8 abilities that debuted after Gen VIII:\n  ${lateAbilitiesFoundGen8.join("\n  ")}`);
  }

  // Gen IX (M15-A2) debut audit + API coverage check. gen9.json is
  // seeded directly from Showdown's HEAD layer (== PokeAPI current), so
  // there is no historical-rollback comparison to run (unlike gen3-gen7
  // above) -- the two checks that ARE meaningful for a "current ==
  // current" generation are: (a) the same "no ability debuted after
  // this generation" inverse-debut guard every earlier gen gets (today
  // this is necessarily true for every existing ability, since Gen IX
  // is this project's ceiling and no ability has a debut gen > 9 --  but
  // it is the same real structural gate, not a tautology: it would catch
  // a future PokeAPI-side ability whose debut gen is misresolved), and
  // (b) the API record-shape coverage check gen8 gets above.
  if (gen9Raw) {
    const gen9 = gen9Raw.map((p) => ({ ...p, abilities: p.abilities.map((a) => a.name) }));
    const allSeededAbilityNamesGen9 = new Set();
    for (const p of gen9Raw) for (const a of p.abilities) allSeededAbilityNamesGen9.add(a.name);
    const newAbilityNamesGen9 = [...allSeededAbilityNamesGen9].filter((n) => !abilityGenByName.has(n));
    const abilityFetchErrorsGen9 = [];
    await pool(newAbilityNamesGen9, 8, async (name) => {
      try {
        abilityGenByName.set(name, await fetchAbilityGen(name));
      } catch (err) {
        abilityFetchErrorsGen9.push(`${name}: ${err.message}`);
      }
    });
    if (abilityFetchErrorsGen9.length > 0) {
      throw new Error(`Failed to resolve debut generation for abilities:\n${abilityFetchErrorsGen9.join("\n")}`);
    }
    const lateAbilitiesFoundGen9 = [];
    for (const p of gen9Raw) {
      for (const a of p.abilities) {
        const gen = abilityGenByName.get(a.name);
        if (gen > 9) lateAbilitiesFoundGen9.push(`#${String(p.id).padStart(3, "0")} ${p.name}: "${a.name}" (${a.isHidden ? "hidden" : "regular"}, Gen ${gen})`);
      }
    }
    if (lateAbilitiesFoundGen9.length === 0) {
      pass(`hard-check: no seeded gen9 ability (regular or hidden) debuted after Gen IX (${allSeededAbilityNamesGen9.size} unique abilities checked)`);
    } else {
      fail(`hard-check: seeded gen9 abilities that debuted after Gen IX:\n  ${lateAbilitiesFoundGen9.join("\n  ")}`);
    }

    const gen9ExtraIds = gen9.filter((p) => !apiById.has(p.id)).map((p) => p.id);
    await pool(gen9ExtraIds, 8, async (id) => {
      apiById.set(id, await fetchPokemon(id));
    });
    const gen9ApiShapeFailures = [];
    for (const p of gen9) {
      const api = apiById.get(p.id);
      if (!api || api.id !== p.id || !Array.isArray(api.abilities) || api.abilities.length === 0) {
        gen9ApiShapeFailures.push(`#${String(p.id).padStart(3, "0")} ${p.name}`);
      }
    }
    if (gen9ApiShapeFailures.length === 0) {
      pass(`gen9 PokeAPI record-shape cross-check: ${gen9.length}/${gen9.length} species have ability payloads`);
    } else {
      fail(`gen9 PokeAPI record-shape cross-check failed for ${gen9ApiShapeFailures.length} species: ${gen9ApiShapeFailures.join(", ")}`);
    }

    // F1 (M15-A2 review): value-level comparison of every gen9.json
    // entry's abilities (name, slot order, isHidden) against the cached
    // PokeAPI /pokemon/{id} record, mirroring verify-stats.mjs's "gen9
    // PokeAPI agreement: 120/120" shape check for stats. Checked over
    // 906-1025 (the genuinely new Gen IX species) PLUS the 9 ids below
    // 906 whose abilities changed gen8->gen9 (275, 393-395, 475, 900,
    // 902, 903, 905) -- id<906 species are otherwise just gen8 data
    // carried forward unchanged, so re-checking all of 1-905 here would
    // be redundant with gen8's own record-shape check above.
    const GEN9_ABILITY_CHANGED_IDS = [275, 393, 394, 395, 475, 900, 902, 903, 905];
    const gen9ValueCheckIds = gen9Raw
      .map((p) => p.id)
      .filter((id) => id >= 906 || GEN9_ABILITY_CHANGED_IDS.includes(id));
    let gen9ValueAgreeCount = 0;
    const gen9ValueMismatches = [];
    for (const id of gen9ValueCheckIds) {
      const p = gen9Raw.find((sp) => sp.id === id);
      const api = apiById.get(id);
      const apiSlots = (api?.abilities ?? [])
        .slice()
        .sort((a, b) => a.slot - b.slot)
        .map((a) => ({ name: a.ability.name, isHidden: a.is_hidden }));
      const seededSlots = p.abilities.map((a) => ({ name: a.name, isHidden: a.isHidden }));
      const agree = JSON.stringify(seededSlots) === JSON.stringify(apiSlots);
      if (agree) gen9ValueAgreeCount++;
      else {
        gen9ValueMismatches.push(
          `#${String(id).padStart(3, "0")} ${p.name}: seeded=${JSON.stringify(seededSlots)} PokeAPI=${JSON.stringify(apiSlots)}`
        );
      }
    }
    if (gen9ValueMismatches.length === 0) {
      pass(`gen9 PokeAPI agreement: ${gen9ValueAgreeCount}/${gen9ValueCheckIds.length} species (906-1025 + 9 changed ids) have seeded gen9 abilities (name, slot order, isHidden) == PokeAPI current`);
    } else {
      fail(
        `gen9 PokeAPI agreement failed for ${gen9ValueMismatches.length}/${gen9ValueCheckIds.length} species:\n  ${gen9ValueMismatches.join("\n  ")}`
      );
    }

    // F1: assertAbilityDiffs(8, 9, whitelist) -- same "differs iff
    // whitelisted" shape as verify-stats.mjs's gen8-gen9-stats check,
    // applied to abilities. Whitelist pinned to the 9 ids Bulbapedia's
    // own species-page infoboxes document as gaining/losing an ability
    // slot in Generation IX (each cited verbatim below); every other id
    // 1-905 must have byte-identical ability arrays gen8->gen9.
    function assertAbilityDiffs(genA, genB, rawA, rawB, whitelist, citations) {
      const whitelistSet = new Set(whitelist);
      const byIdB = new Map(rawB.map((p) => [p.id, p]));
      const unexpectedDiffs = [];
      const missingDiffs = [];
      const maxId = Math.min(GEN_MAX_SPECIES[genA] ?? rawA.length, rawA.length);
      for (const p of rawA) {
        if (p.id > maxId) continue;
        const q = byIdB.get(p.id);
        if (!q) continue;
        const same = JSON.stringify(p.abilities) === JSON.stringify(q.abilities);
        const isWhitelisted = whitelistSet.has(p.id);
        if (!same && !isWhitelisted) unexpectedDiffs.push(`#${String(p.id).padStart(3, "0")} ${p.name}`);
        if (same && isWhitelisted) missingDiffs.push(`#${String(p.id).padStart(3, "0")} ${p.name}`);
      }
      if (unexpectedDiffs.length === 0 && missingDiffs.length === 0) {
        pass(
          `assertAbilityDiffs(${genA}, ${genB}): all ${rawA.length} species (1-${maxId}) differ from gen${genB} iff whitelisted (whitelist size ${whitelist.length})`
        );
        for (const id of whitelist) {
          const before = rawA.find((p) => p.id === id);
          const after = byIdB.get(id);
          pass(
            `assertAbilityDiffs(${genA},${genB}) #${String(id).padStart(3, "0")} ${before.name}: gen${genA}=${JSON.stringify(before.abilities)} gen${genB}=${JSON.stringify(after.abilities)} -- ${citations[id]}`
          );
        }
      } else {
        if (unexpectedDiffs.length > 0) {
          fail(`assertAbilityDiffs(${genA}, ${genB}): unwhitelisted diffs found:\n  ${unexpectedDiffs.join("\n  ")}`);
        }
        if (missingDiffs.length > 0) {
          fail(`assertAbilityDiffs(${genA}, ${genB}): whitelisted ids with NO actual diff (stale whitelist entry):\n  ${missingDiffs.join("\n  ")}`);
        }
      }
    }

    // Citations: each gen8.json/gen9.json ability array is [{name,
    // isHidden}, ...]; Bulbapedia's infobox fields quoted verbatim
    // (fetched live 2026-09-13, https://bulbapedia.bulbagarden.net/wiki/<Name>_(Pokémon)).
    assertAbilityDiffs(8, 9, gen8Raw, gen9Raw, [275, 393, 394, 395, 475, 900, 902, 903, 905], {
      275:
        "Shiftry: |ability1=Chlorophyll |ability2=Wind Rider |ability2note=<sup>Gen IX+</sup> |abilityd=Pickpocket |abilityold=Early Bird -- regular slot 2 replaced Early Bird with Wind Rider in Gen IX (hidden Pickpocket unchanged).",
      393:
        "Piplup: |ability1=Torrent |abilityd=Competitive |abilitydcaption=Gen IX+ |abilityold=Defiant |abilityoldcaption=Gen V-VIII Hidden Ability -- hidden ability replaced Defiant with Competitive in Gen IX.",
      394:
        "Prinplup: |ability1=Torrent |abilityd=Competitive |abilitydcaption=Gen IX+ |abilityold=Defiant -- same Piplup-line hidden-ability change as #393 (Torrent unaffected).",
      395:
        "Empoleon: |ability1=Torrent |abilityd=Competitive |abilitydcaption=Gen IX+ |abilityold=Defiant -- same Piplup-line hidden-ability change as #393/#394.",
      475:
        "Gallade: |ability1=Steadfast |ability2=Sharpness |ability2note=<sup>Gen IX+</sup> |abilityd=Justified -- gained regular slot 2 (Sharpness) in Gen IX; hidden Justified unchanged.",
      900:
        "Kleavor: |ability1=Swarm |ability2=Sheer Force |abilityd=Sharpness -- hidden ability is Sharpness as of its Gen VIII (Legends: Arceus) debut per Bulbapedia's current infobox, but this project's gen8.json snapshot (generic/Sword-Shield-era derivation) carries PokeAPI's then-current Steadfast; gen9.json's PokeAPI-current value (Sharpness) matches Bulbapedia -- treated as a gen8 snapshot correction surfacing at the gen9 diff, not a real Gen VIII->IX game change.",
      902:
        "Basculegion: |ability1=Swift Swim |ability2=Adaptability |abilityd=Mold Breaker -- regular slot 1 is Swift Swim per Bulbapedia's current infobox (matches gen9.json); gen8.json's Rattled reflects the same kind of superseded generic-snapshot value as Kleavor above, not a documented Gen VIII->IX change.",
      903:
        "Sneasler: |ability1=Pressure |ability2=Unburden |ability2note=<sup>Gen IX+</sup> |abilityd=Poison Touch -- gained regular slot 2 (Unburden) in Gen IX; hidden Poison Touch unchanged.",
      905:
        "Enamorus: |ability1=Cute Charm |abilityd=Contrary -- Bulbapedia trivia: 'In Legends: Arceus's internal code, Incarnate Forme Enamorus's Ability is Healer instead of Cute Charm' -- gen8.json's generic snapshot carried that PLA-internal value (Healer); the true launch (and gen9/current) ability is Cute Charm, per Bulbapedia's infobox and PokeAPI current data."
    });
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
