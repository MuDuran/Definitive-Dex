// Seeds src/data/moves/gen{1,2,3,4}.json with generation-accurate move
// data (type, power, accuracy, pp, damageClass) for the moves that
// exist in each generation (gen1: ids 1-165, gen2: ids 1-251, gen3:
// ids 1-354, gen4: ids 1-467).
//
// PokeAPI's /move/{id} endpoint only exposes CURRENT power/accuracy/
// pp/type, plus a `past_values` array. Each past_values entry names
// the version group WHERE a value changed and stores the OLD value
// that applied BEFORE that version group (this semantics was already
// validated in this project -- see scripts/verify-history.mjs and
// docs/DATA-SOURCES.md). Entries only carry the fields that actually
// changed; power/accuracy/pp/type may each be null/absent meaning
// "unchanged at this boundary".
//
// Resolution rule for generation g: sort past_values by the resolved
// generation of their version group, ascending. For each field
// independently, walk that sorted list and take the OLD value from
// the EARLIEST entry whose version-group generation is STRICTLY
// GREATER than g. If no such entry exists, the field's value at gen g
// is simply the current (live) value.
//
// On top of the past_values-derived type, the curated override table
// (src/data/history/type-changes.json) is applied -- it wins on
// disagreement. Any disagreement is logged (not fatal).
//
// After that, src/data/history/move-overrides.json is applied as a
// final pass: it force-sets specific (name, field, gens) triples to a
// cited value. This is where genuine PokeAPI-vs-Showdown disputes
// adjudicated against Bulbapedia (see scripts/verify-moves.mjs and
// docs/DATA-SOURCES.md) get baked into the seeded data.
//
// damageClass is NOT taken from the API (the physical/special split by
// move didn't exist before Generation 4). It is derived from the
// resolved TYPE using the same rule as src/lib/gen-mechanics.ts
// (replicated here in plain JS, since this script can't import TS):
// special = fire, water, grass, electric, psychic, ice, dragon, dark;
// everything else (that isn't itself a status move) is physical.
//
// Run with: node scripts/seed-moves.mjs

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GEN_MAX_MOVE_ID, GEN_MOVE_RANGE, TARGET_GENS } from "./lib/gen-config.mjs";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, writeOut, handleSeedResult } from "./lib/cache.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "src", "data", "moves");
const TYPE_CHANGES_PATH = join(__dirname, "..", "src", "data", "history", "type-changes.json");
const MOVE_OVERRIDES_PATH = join(__dirname, "..", "src", "data", "history", "move-overrides.json");

const DRY_RUN = isDryRun();
// The highest move id this project seeds data for, across every
// generation it covers -- derived from GEN_MAX_MOVE_ID rather than
// hardcoded to gen 4, so widening that table (a future milestone) is
// enough on its own to widen what this seeder fetches.
const MAX_ID = Math.max(...Object.values(GEN_MAX_MOVE_ID));
const CONCURRENCY = 8;

// Static version-group name -> generation map. Built from all version
// groups that can appear in a move's past_values across gens 1-9.
const VG_GEN = {
  "red-blue": 1,
  yellow: 1,
  "gold-silver": 2,
  crystal: 2,
  "ruby-sapphire": 3,
  emerald: 3,
  "firered-leafgreen": 3,
  colosseum: 3,
  xd: 3,
  "diamond-pearl": 4,
  platinum: 4,
  "heartgold-soulsilver": 4,
  "black-white": 5,
  "black-2-white-2": 5,
  "x-y": 6,
  "omega-ruby-alpha-sapphire": 6,
  "sun-moon": 7,
  "ultra-sun-ultra-moon": 7,
  "lets-go-pikachu-lets-go-eevee": 7,
  "sword-shield": 8,
  "the-isle-of-armor": 8,
  "the-crown-tundra": 8,
  // Live-verified 2026-09-12 (GET https://pokeapi.co/api/v2/version-group/
  // brilliant-diamond-shining-pearl, id 23): the real key has no "and".
  // Fixed together with src/lib/version-groups.ts's sibling table
  // (structurally gated by verify-evolution.mjs).
  "brilliant-diamond-shining-pearl": 8,
  "legends-arceus": 8,
  "scarlet-violet": 9,
  "the-teal-mask": 9,
  "the-indigo-disk": 9,
  // M15-0: mirrors src/lib/version-groups.ts's VERSION_GROUP_GEN -- see
  // that file's comment for the live-verification and the `champions`
  // trap (mapped to 10, not 9, so a future champions-tagged past_value
  // never resolves as a Gen IX value).
  "legends-za": 9,
  "mega-dimension": 9,
  champions: 10
};

const SPECIAL_TYPES = new Set([
  "fire",
  "water",
  "grass",
  "electric",
  "psychic",
  "ice",
  "dragon",
  "dark"
]);

function damageClassForType(moveType, currentDamageClass) {
  if (currentDamageClass === "status") return "status";
  return SPECIAL_TYPES.has(moveType) ? "special" : "physical";
}

// Resolves a move's damageClass as of generation g.
//
// Gens 1-3 predate the real physical/special split (it's derived purely
// from type back then -- see damageClassForType above and the file
// header comment). Gen 4 onward introduced the real per-move
// damage_class (physical/special/status independent of type), so this
// branch must NOT apply the type-derived SPECIAL_TYPES override there.
//
// This is dormant for now -- only gens 1-3 are seeded (see the `for (const
// g of [1, 2, 3])` loop in main()) -- but is reviewed live starting
// Milestone 9, so it's written as real, exercised-by-shape logic rather
// than a stub.
//
// Checked against PokeAPI's documented /move/{id} schema: `past_values`
// entries only ever carry accuracy / effect_chance / effect_entries /
// flavor_text_entries / power / pp / type / version_group -- there is no
// `damage_class` key in a past_values entry. That matches the real game
// history too: a move's physical/special/status classification has never
// changed across Gen IV-IX (unlike type, power, accuracy, or pp, which
// have). So for gen >= 4 there is no historical damage_class value to
// resolve -- this function still walks past_values defensively (in case
// PokeAPI ever adds the field, or a move's data is inconsistent) and
// falls back to the move's current, real damage_class otherwise.
function resolveDamageClassForGen(move, type, g, pastValues) {
  const currentDamageClass = move.damage_class?.name ?? "status";

  if (g <= 3) {
    return damageClassForType(type, currentDamageClass);
  }

  // Gen 4+: use the move's real damage_class, respecting past_values IF
  // it ever carries a damage_class entry for a version group at/after g
  // (see comment above: this never happens in practice, but the logic is
  // real and would resolve correctly if PokeAPI's schema ever changed).
  const entries = pastValues
    .filter((pv) => pv.damage_class && pv.damage_class.name)
    .map((pv) => ({ gen: vgGen(pv.version_group.name), value: pv.damage_class.name }))
    .sort((a, b) => a.gen - b.gen);
  for (const entry of entries) {
    if (entry.gen > g) return entry.value;
  }
  return currentDamageClass;
}

function vgGen(vgName) {
  const g = VG_GEN[vgName];
  if (g === undefined) {
    throw new Error(`Unknown version group "${vgName}" -- add it to VG_GEN in seed-moves.mjs`);
  }
  return g;
}

async function fetchMove(id) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, `move-${id}.json`);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  const url = `https://pokeapi.co/api/v2/move/${id}`;
  if (DRY_RUN) {
    throw new DryRunNetworkNeeded(url);
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`fetch ${url} -> HTTP ${res.status}`);
  }
  const json = await res.json();
  writeFileSync(cachePath, JSON.stringify(json));
  return json;
}

async function fetchAll(ids) {
  const results = new Array(ids.length);
  let next = 0;
  async function worker() {
    while (next < ids.length) {
      const i = next++;
      results[i] = await fetchMove(ids[i]);
    }
  }
  const workers = Array.from({ length: Math.min(CONCURRENCY, ids.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

// Resolves one field's value as of generation g from a move's raw
// current value + past_values array.
function resolveField(fieldName, currentValue, pastValues, g) {
  // Collect entries that specify this field, tagged with their vg gen,
  // sorted ascending by vg gen.
  const entries = pastValues
    .filter((pv) => pv[fieldName] !== null && pv[fieldName] !== undefined)
    .map((pv) => ({ gen: vgGen(pv.version_group.name), value: pv[fieldName] }))
    .sort((a, b) => a.gen - b.gen);

  for (const entry of entries) {
    if (entry.gen > g) {
      // This is the earliest boundary strictly after g -- its stored
      // value is the OLD value that applied before that boundary,
      // i.e. the value at generation g.
      return entry.value;
    }
  }
  return currentValue;
}

function resolveMoveForGen(move, g, typeOverride, disagreements, moveOverrides) {
  const pastValues = move.past_values ?? [];

  const power = resolveField("power", move.power, pastValues, g);
  const accuracy = resolveField("accuracy", move.accuracy, pastValues, g);
  const pp = resolveField("pp", move.pp, pastValues, g);

  const typeField = pastValues
    .filter((pv) => pv.type !== null && pv.type !== undefined)
    .map((pv) => ({ gen: vgGen(pv.version_group.name), value: pv.type.name }))
    .sort((a, b) => a.gen - b.gen);
  let derivedType = move.type.name;
  for (const entry of typeField) {
    if (entry.gen > g) {
      derivedType = entry.value;
      break;
    }
  }

  let type = derivedType;
  const override = typeOverride.get(move.name);
  if (override && g < override.changedInGen) {
    if (derivedType !== override.typeBefore) {
      disagreements.push(
        `  move ${move.name} gen${g}: past_values-derived type="${derivedType}" but curated override says "${override.typeBefore}" -- using curated`
      );
    }
    type = override.typeBefore;
  }

  const damageClass = resolveDamageClassForGen(move, type, g, pastValues);

  const resolved = {
    id: move.id,
    name: move.name,
    type,
    power: power ?? null,
    accuracy: accuracy ?? null,
    pp,
    damageClass
  };

  // Final pass: curated (name, field, gens) overrides adjudicated
  // against Bulbapedia -- see src/data/history/move-overrides.json.
  // These win unconditionally over both the past_values resolution
  // and the type-changes.json override above.
  const overridesForMove = moveOverrides.get(move.name);
  if (overridesForMove) {
    for (const o of overridesForMove) {
      if (!o.gens.includes(g)) continue;
      resolved[fieldToKey(o.field)] = o.value;
      if (o.field === "type") {
        resolved.damageClass = resolveDamageClassForGen(move, o.value, g, pastValues);
      }
    }
  }

  return resolved;
}

// move-overrides.json field names ("power"/"accuracy"/"pp"/"type") map
// 1:1 onto our output object keys already, but this indirection keeps
// the override application resilient if that ever changes.
function fieldToKey(field) {
  return field;
}

// GEN_MAX_MOVE_ID[gen] is asserted live against PokeAPI /generation/{gen}
// rather than just trusted as a hardcoded constant: fetches the
// generation's move list and fails loudly if the live data disagrees on
// count, contiguity, or the id range. This mirrors the standing project
// rule that curated caps be re-verified against the source, not just
// carried forward from a prior milestone. Only generations present in
// GEN_MOVE_RANGE (gen-config.mjs) are checked this way today (gen 4) --
// widening that table is a later milestone's job.
async function verifyMoveCap(gen) {
  const range = GEN_MOVE_RANGE[gen];
  if (!range) return; // no live-cap range configured for this gen yet

  const url = `https://pokeapi.co/api/v2/generation/${gen}`;
  const cachePath = join(CACHE_DIR, `generation-${gen}.json`);
  let json;
  if (existsSync(cachePath)) {
    json = JSON.parse(readFileSync(cachePath, "utf8"));
  } else {
    if (DRY_RUN) {
      throw new DryRunNetworkNeeded(url);
    }
    mkdirSync(CACHE_DIR, { recursive: true });
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`fetch generation/${gen} -> HTTP ${res.status}`);
    }
    json = await res.json();
    writeFileSync(cachePath, JSON.stringify(json));
  }
  const ids = json.moves
    .map((m) => Number(m.url.match(/\/move\/(\d+)\//)?.[1]))
    .filter((id) => Number.isInteger(id))
    .sort((a, b) => a - b);

  if (ids.length !== json.moves.length) {
    throw new Error(
      `generation/${gen} live check: failed to parse a move id out of ${json.moves.length - ids.length} URL(s)`
    );
  }
  if (ids.length !== range.count) {
    throw new Error(`generation/${gen} live check: expected ${range.count} moves introduced in Gen ${gen}, PokeAPI returned ${ids.length}`);
  }
  const min = ids[0];
  const max = ids[ids.length - 1];
  if (min !== range.min) {
    throw new Error(`generation/${gen} live check: expected the lowest gen${gen} move id to be ${range.min}, got ${min}`);
  }
  if (max !== GEN_MAX_MOVE_ID[gen]) {
    throw new Error(
      `generation/${gen} live check: GEN_MAX_MOVE_ID[${gen}]=${GEN_MAX_MOVE_ID[gen]} but PokeAPI's highest gen${gen} move id is ${max} -- update gen-config.mjs`
    );
  }
  for (let id = min; id <= max; id++) {
    if (!ids.includes(id)) {
      throw new Error(`generation/${gen} live check: move id ${id} is missing from the gen${gen} introduced-moves range (${min}-${max})`);
    }
  }
  console.log(`Live check OK: PokeAPI generation/${gen} reports ${range.count} moves, ids ${min}-${max}, contiguous.`);
}

// Gens to seed: every key in GEN_MAX_MOVE_ID, not TARGET_GENS. Data is
// allowed to lead the TARGET_GENS/GENERATIONS flip switch (see
// gen-config.mjs's staging-rule comments) -- gen 5's move data can be
// seeded and verified here before games.ts's GENERATIONS widens to
// include it.
//
// M15-0 EXCEPTION: gen 9's GEN_MAX_MOVE_ID key was added purely as
// hardening/widening groundwork (live-verified caps, no data yet --
// M15-A2 does the actual move-data seeding). Every prior addition to
// GEN_MAX_MOVE_ID happened in the SAME commit that seeded that
// generation's moves/genN.json, so this loop never previously needed to
// distinguish "key exists" from "ready to seed". Gen 9 breaks that
// invariant for the first time, so it is filtered against TARGET_GENS
// here -- without this, `npm run seed:moves` would write
// src/data/moves/gen9.json today purely because the constant now has a
// "9" key, which would be a forbidden data change for this milestone
// (M15-0 is explicitly "no data files, no runtime change"). Filtering
// against TARGET_GENS (review nit F-nits) rather than a hardcoded
// `!== 9` self-heals at the M15-A flip: once TARGET_GENS widens to
// include 9, this line needs no edit at all.
const SEED_GENS = Object.keys(GEN_MAX_MOVE_ID)
  .map(Number)
  .filter((g) => TARGET_GENS.includes(g));

async function main() {
  // Only gens with a configured live-cap range get the live PokeAPI
  // /generation/{gen} assertion (today: 4 and 5).
  for (const g of Object.keys(GEN_MOVE_RANGE).map(Number)) {
    await verifyMoveCap(g);
  }

  const typeChanges = JSON.parse(readFileSync(TYPE_CHANGES_PATH, "utf8"));
  const typeOverride = new Map(typeChanges.moves.map((m) => [m.name, m]));

  const moveOverridesFile = JSON.parse(readFileSync(MOVE_OVERRIDES_PATH, "utf8"));
  const moveOverrides = new Map();
  for (const o of moveOverridesFile.overrides) {
    if (!moveOverrides.has(o.name)) moveOverrides.set(o.name, []);
    moveOverrides.get(o.name).push(o);
  }

  const ids = Array.from({ length: MAX_ID }, (_, i) => i + 1);
  console.log(`Fetching ${ids.length} moves from PokeAPI (cache: ${CACHE_DIR}) ...`);
  const moves = await fetchAll(ids);
  const byId = new Map(moves.map((m) => [m.id, m]));
  console.log("Fetch complete.");

  const disagreements = [];
  mkdirSync(OUT_DIR, { recursive: true });

  for (const g of SEED_GENS) {
    const out = [];
    let diffCount = 0;
    for (let id = 1; id <= GEN_MAX_MOVE_ID[g]; id++) {
      const move = byId.get(id);
      if (!move) throw new Error(`gen${g}: missing move id ${id} from PokeAPI fetch`);
      const resolved = resolveMoveForGen(move, g, typeOverride, disagreements, moveOverrides);
      out.push(resolved);

      const currentDamageClass = damageClassForType(move.type.name, move.damage_class?.name ?? "status");
      const differs =
        resolved.type !== move.type.name ||
        resolved.power !== (move.power ?? null) ||
        resolved.accuracy !== (move.accuracy ?? null) ||
        resolved.pp !== move.pp ||
        resolved.damageClass !== currentDamageClass;
      if (differs) diffCount++;
    }
    out.sort((a, b) => a.id - b.id);
    writeOut(join(OUT_DIR, `gen${g}.json`), JSON.stringify(out), DRY_RUN);
    console.log(`gen${g}.json: ${out.length} moves, ${diffCount} differ from current API values`);
  }

  if (disagreements.length > 0) {
    console.log("\nType override disagreements (curated table won):");
    console.log(disagreements.join("\n"));
  }

  console.log("\nSeed complete.");
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
