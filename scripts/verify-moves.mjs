// Independent cross-check of src/data/moves/gen{1,2,3,4}.json (seeded by
// scripts/seed-moves.mjs from PokeAPI) against Pokemon Showdown's data
// files (source #2), pinned to a specific commit so this is
// reproducible.
//
// Mirrors the overlay-chain approach used by scripts/seed-gen-data.mjs:
// Showdown's data/moves.ts holds CURRENT move data; each
// data/mods/genN/moves.ts holds only the fields that changed going
// from generation N+1 down to generation N, via `inherit: true` plus
// overridden top-level keys. We walk current -> gen8 -> gen7 -> ... ->
// gen1, snapshotting the resolved map after applying the gen4, gen3,
// gen2, and gen1 overlays. Never eval/import the fetched TS --
// everything is extracted via regex/brace matching.
//
// Gen IV is the headline case for the `category` field (Showdown's
// physical/special/status column): for gens 1-3 that field is NOT
// cross-checked (see the comment further down -- Showdown's data files
// never override `category` for the type-driven split, so comparing it
// there produces ~130 false positives, a representation gap in the
// source rather than a real dispute). Starting Gen IV the split is a
// real per-move property, so `category` IS cross-checked for gen4 and
// a genuine mismatch is a hard failure, not a skip.
//
// Run with: node scripts/verify-moves.mjs

import { readFileSync, existsSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOWDOWN_SHA, SHOWDOWN_CHAIN, GEN_MAX_MOVE_ID, GEN_MOVE_RANGE, TARGET_GENS } from "./lib/gen-config.mjs";
import { CACHE_DIR, ensureCacheDir, fetchJsonCached } from "./lib/cache.mjs";

// Gens this gate cross-checks: every key in GEN_MAX_MOVE_ID (data can
// lead TARGET_GENS/GENERATIONS -- see gen-config.mjs's staging-rule
// comments), not TARGET_GENS itself.
//
// M15-A2: gen 9's moves/gen9.json now exists (staged data, ahead of the
// M15-A5 runtime flip) -- filtered against TARGET_GENS so this gate
// cross-checks it against the Showdown HEAD layer (see the snapshots[9]
// comment below) the same way gens 1-8 are cross-checked against their
// own mod layer.
const CHECK_GENS = Object.keys(GEN_MAX_MOVE_ID)
  .map(Number)
  .filter((g) => TARGET_GENS.includes(g));

const __dirname = dirname(fileURLToPath(import.meta.url));
const MOVES_DIR = join(__dirname, "..", "src", "data", "moves");

const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;

const CHAIN = SHOWDOWN_CHAIN;

// --- Roster/override structural checks (M14-0) ---------------------------
//
// src/data/moves/rosters/<vg>.json and src/data/moves/overrides/<vg>.json
// are the per-version-group move roster/override files src/lib/moves.ts
// reads (see that module's header comment for the two-step resolution
// order). As of M14-b there are four roster files (sword-shield,
// brilliant-diamond-shining-pearl, legends-arceus,
// lets-go-pikachu-lets-go-eevee) and two override files (legends-arceus,
// lets-go-pikachu-lets-go-eevee; BDSP has none -- it inherits every Gen
// VIII value unchanged, Sword/Shield had none either). This loop
// validates whichever files actually exist on disk, so a future
// roster/override addition is checked automatically without touching
// this gate, the same "validate what's there" shape as
// verify-seeders.mjs.
const ROSTERS_DIR = join(MOVES_DIR, "rosters");
const OVERRIDES_DIR = join(MOVES_DIR, "overrides");

// Hand-kept version-group -> generation map for the roster/override
// files this gate knows how to bound-check today. Extend when a new
// roster/override file is added (mirrors GEN_DEFAULT_VG in
// verify-evolution.mjs -- this gate can't import src/lib/version-groups.ts
// since it runs under plain `node`, no TS-stripping flag).
const ROSTER_VG_GEN = {
  "sword-shield": 8,
  "brilliant-diamond-shining-pearl": 8,
  "legends-arceus": 8,
  "lets-go-pikachu-lets-go-eevee": 7,
  "scarlet-violet": 9
};

function sortedUniqueInts(arr) {
  return Array.isArray(arr) && arr.every(Number.isInteger) && arr.every((v, i) => i === 0 || arr[i - 1] < v);
}

function validateRosterAndOverrideFiles() {
  const localReport = [];
  let localFailures = 0;
  const check = (label, ok, detail = "") => {
    localReport.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
    if (!ok) localFailures++;
  };

  const rosterFiles = existsSync(ROSTERS_DIR) ? readdirSync(ROSTERS_DIR).filter((f) => f.endsWith(".json")) : [];
  check("at least one src/data/moves/rosters/*.json file found", rosterFiles.length > 0, `found ${rosterFiles.length}`);

  for (const file of rosterFiles) {
    const vg = file.replace(/\.json$/, "");
    const data = JSON.parse(readFileSync(join(ROSTERS_DIR, file), "utf8"));
    const gen = ROSTER_VG_GEN[vg];
    check(`roster ${file}: version group known to ROSTER_VG_GEN`, gen !== undefined, `vg=${vg}`);
    if (gen === undefined) continue;
    const max = GEN_MAX_MOVE_ID[gen];
    const usable = data.usableMoveIds ?? [];
    const excluded = data.excludedMoveIds ?? [];
    check(`roster ${file}: usableMoveIds is sorted unique integers`, sortedUniqueInts(usable));
    check(`roster ${file}: excludedMoveIds is sorted unique integers`, sortedUniqueInts(excluded));
    const allIds = [...usable, ...excluded];
    check(`roster ${file}: all ids within 1..${max} (gen ${gen}'s move cap)`, allIds.every((id) => id >= 1 && id <= max));
    check(
      `roster ${file}: usableMoveIds and excludedMoveIds are disjoint`,
      new Set(usable).size + new Set(excluded).size === new Set(allIds).size
    );
    const allowedKeys = new Set(["source", "maxMoveId", "usableMoveIds", "excludedMoveIds"]);
    check(`roster ${file}: has only the supported schema fields`, Object.keys(data).every((k) => allowedKeys.has(k)));
  }

  const overrideFiles = existsSync(OVERRIDES_DIR) ? readdirSync(OVERRIDES_DIR).filter((f) => f.endsWith(".json")) : [];
  for (const file of overrideFiles) {
    const vg = file.replace(/\.json$/, "");
    const data = JSON.parse(readFileSync(join(OVERRIDES_DIR, file), "utf8"));
    const gen = ROSTER_VG_GEN[vg];
    check(`override ${file}: version group known to ROSTER_VG_GEN`, gen !== undefined, `vg=${vg}`);
    const overrideAllowedKeys = new Set(["source", "moves"]);
    check(
      `override ${file}: has exactly the supported top-level keys {source, moves}`,
      Object.keys(data).every((k) => overrideAllowedKeys.has(k)) && overrideAllowedKeys.size === Object.keys(data).length
    );
    check(`override ${file}: "moves" is an array`, Array.isArray(data.moves));
    if (gen === undefined || !Array.isArray(data.moves)) continue;
    const max = GEN_MAX_MOVE_ID[gen];
    const genMoves = JSON.parse(readFileSync(join(MOVES_DIR, `gen${gen}.json`), "utf8"));
    const genMoveById = new Map(genMoves.map((m) => [m.id, m]));
    const moves = data.moves;
    const ids = moves.map((m) => m.id);
    check(`override ${file}: moves sorted by unique ascending id`, sortedUniqueInts(ids));
    check(`override ${file}: all ids within 1..${max} (gen ${gen}'s move cap)`, ids.every((id) => id >= 1 && id <= max));
    const allowedFields = new Set(["id", "name", "type", "power", "accuracy", "pp", "damageClass"]);
    const fieldsOk = moves.every((m) => Object.keys(m).every((k) => allowedFields.has(k)));
    const namesMatch = moves.every((m) => genMoveById.get(m.id)?.name === m.name);
    check(`override ${file}: no field outside the allowed override schema`, fieldsOk);
    check(`override ${file}: every override name matches gen${gen}'s move name for that id`, namesMatch);
  }

  return { report: localReport, failures: localFailures };
}

// --- M14-b: BDSP/Legends: Arceus/LGPE pinned counts + named-value gates
//
// Fully offline (reads only src/data/moves/**, scripts/fixtures/** --
// no network). Applies a roster/override to a base gen move the same
// way src/lib/moves.ts's moveForGame does: start from the generation
// snapshot, then patch only the fields an override entry sets.
function applyOverrideForCheck(baseMove, overrideEntry) {
  if (!overrideEntry) return baseMove;
  const patched = { ...baseMove };
  for (const key of ["type", "power", "accuracy", "pp", "damageClass"]) {
    if (Object.prototype.hasOwnProperty.call(overrideEntry, key)) patched[key] = overrideEntry[key];
  }
  return patched;
}

function validateM14bPinnedCountsAndValues() {
  const localReport = [];
  let localFailures = 0;
  const check = (label, ok, detail = "") => {
    localReport.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
    if (!ok) localFailures++;
  };

  const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
  const gen8 = readJson(join(MOVES_DIR, "gen8.json"));
  const gen8ById = new Map(gen8.map((m) => [m.id, m]));
  const gen7 = readJson(join(MOVES_DIR, "gen7.json"));
  const gen7ById = new Map(gen7.map((m) => [m.id, m]));
  const gen7ByName = new Map(gen7.map((m) => [m.name, m]));
  const gen8ByName = new Map(gen8.map((m) => [m.name, m]));

  const rosterPath = (vg) => join(ROSTERS_DIR, `${vg}.json`);
  const overridePath = (vg) => join(OVERRIDES_DIR, `${vg}.json`);

  const bdsp = existsSync(rosterPath("brilliant-diamond-shining-pearl")) ? readJson(rosterPath("brilliant-diamond-shining-pearl")) : null;
  const pla = existsSync(rosterPath("legends-arceus")) ? readJson(rosterPath("legends-arceus")) : null;
  const lgpe = existsSync(rosterPath("lets-go-pikachu-lets-go-eevee")) ? readJson(rosterPath("lets-go-pikachu-lets-go-eevee")) : null;
  const plaOverrides = existsSync(overridePath("legends-arceus")) ? readJson(overridePath("legends-arceus")) : null;
  const lgpeOverrides = existsSync(overridePath("lets-go-pikachu-lets-go-eevee")) ? readJson(overridePath("lets-go-pikachu-lets-go-eevee")) : null;
  const swsh = existsSync(rosterPath("sword-shield")) ? readJson(rosterPath("sword-shield")) : null;

  // Pinned counts (derivations documented in the roster files' own
  // "source" strings and scripts/seed-move-rosters.mjs's header comment).
  check("Legends: Arceus roster is pinned to 177 usable moves (Bulbapedia table row count)", pla?.usableMoveIds.length === 177, `got ${pla?.usableMoveIds.length}`);
  check(
    "BDSP roster is pinned to 512 usable / 319 excluded (computed from the Showdown overlay-chain derivation, see the roster file's source string)",
    bdsp?.usableMoveIds.length === 512 && bdsp?.excludedMoveIds.length === 319,
    `got usable=${bdsp?.usableMoveIds.length} excluded=${bdsp?.excludedMoveIds.length}`
  );
  check(
    "LGPE roster is pinned to 226 usable moves (PokeAPI union + Showdown learnset-only additions)",
    lgpe?.usableMoveIds.length === 226,
    `got ${lgpe?.usableMoveIds.length}`
  );

  // Scarlet/Violet (M15-A2): pinned count, Showdown HEAD data/moves.ts
  // isNonstandard-based derivation (see seed-move-rosters.mjs's
  // seedScarletViolet() header comment for the exact rule and the
  // observed tag census). 685 usable / 215 excluded of 919 (the
  // remaining 19 ids -- 623-657 odd + 719 -- have no `num:` entry at all
  // in the pinned Showdown snapshot and are absent from BOTH arrays,
  // same pre-existing gap sword-shield.json's identical derivation has
  // always had; not new to this roster).
  const sv = existsSync(rosterPath("scarlet-violet")) ? readJson(rosterPath("scarlet-violet")) : null;
  const gen9 = existsSync(join(MOVES_DIR, "gen9.json")) ? readJson(join(MOVES_DIR, "gen9.json")) : null;
  const gen9ByName = gen9 ? new Map(gen9.map((m) => [m.name, m])) : null;
  check(
    "Scarlet/Violet roster is pinned to 685 usable / 215 excluded (Showdown HEAD isNonstandard derivation)",
    sv?.usableMoveIds.length === 685 && sv?.excludedMoveIds.length === 215,
    `got usable=${sv?.usableMoveIds.length} excluded=${sv?.excludedMoveIds.length}`
  );
  if (sv && gen9ByName) {
    // ROSTER SEMANTIC (M15-A2 review F2): "usable" in this roster (and in
    // seed-move-rosters.mjs's seedScarletViolet()) means "selectable in
    // battle by a Pokemon a player can actually obtain in Scarlet/
    // Violet" -- NOT "present in the game's move-data table". A move can
    // be fully coded, have real power/accuracy/PP, and even be callable
    // by Metronome, while still being excluded here because no legally
    // obtainable Pokemon can be taught it directly. Bulbapedia's
    // "Category:Moves usable in Pokemon Scarlet and Violet" is broader
    // than this roster for exactly that reason -- of its members, 7 are
    // excluded here (cut, hold-hands, hold-back, burn-up, corrosive-gas,
    // blazing-torque, combat-torque), each because Showdown's pinned
    // data/moves.ts tags it isNonstandard:"Unobtainable" (verified live
    // 2026-09-13) even though it is not "Past"/game-data-removed.
    //
    // 12-move Bulbapedia spot-check (7 excluded via the Unobtainable
    // rule above + 5 usable), extending M14-b's BDSP methodology --
    // each move's own Bulbapedia page "can't be used"/"can only be used
    // through Metronome" note (or its absence + a live learnset row) is
    // the citation, checked live 2026-09-12/2026-09-13.
    const SV_SPOT_CHECK = [
      {
        name: "cut",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Cut_(move)",
        note: '"Cut is usable in Scarlet and Violet but cannot be selected in a battle as no available Pokemon can learn it. However, it can be called by Metronome." (Generation IX section) -- in Bulbapedia\'s "Moves usable in Pokemon Scarlet and Violet" category, but excluded here (Unobtainable): no player-obtainable Pokemon can select it.'
      },
      {
        name: "hold-hands",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Hold_Hands_(move)",
        note: '"Generation IX / Hold Hands cannot be selected in a battle." -- in the Bulbapedia usable-in-SV category, but excluded here (Showdown isNonstandard:"Unobtainable"): no player-obtainable Pokemon can select it.'
      },
      {
        name: "hold-back",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Hold_Back_(move)",
        note: 'Bulbapedia documents no Scarlet/Violet learnset row for any species; Showdown\'s pinned data/moves.ts tags it isNonstandard:"Unobtainable" -- excluded here under the same "no player-obtainable Pokemon can select it" rule as Cut.'
      },
      {
        name: "burn-up",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Burn_Up_(move)",
        note: '"As no available Pokemon can learn Burn Up, it can only be used through Metronome." -- excluded here (Unobtainable), same shape as Cut.'
      },
      {
        name: "corrosive-gas",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Corrosive_Gas_(move)",
        note: '"As no available Pokemon can learn Corrosive Gas in Scarlet and Violet, it can only be used through Metronome." -- excluded here (Unobtainable), same shape as Cut.'
      },
      {
        name: "blazing-torque",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Blazing_Torque_(move)",
        note: 'Paldean Tauros (Blaze Breed) signature move; Showdown\'s pinned data/moves.ts tags it isNonstandard:"Unobtainable" (the well-known Paldean Tauros tutor-move restriction) -- excluded here under the same rule as Cut, even though the move has real power/accuracy/PP data.'
      },
      {
        name: "combat-torque",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Combat_Torque_(move)",
        note: 'Paldean Tauros (Combat Breed) signature move; Showdown\'s pinned data/moves.ts tags it isNonstandard:"Unobtainable", same Paldean Tauros tutor-move restriction as Blazing Torque -- excluded here under the same rule as Cut.'
      },
      {
        name: "bide",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Bide_(move)",
        note: '"This move can\'t be used. It\'s recommended that this move is forgotten." (Gen VIII onward, incl. SV)'
      },
      {
        name: "flash",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Flash_(move)",
        note: '"This move can\'t be used..." (Gen VIII onward, incl. SV)'
      },
      {
        name: "rage",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Rage_(move)",
        note: '"This move can\'t be used..." (Gen VIII onward, incl. SV)'
      },
      {
        name: "rolling-kick",
        expectUsable: false,
        source: "https://bulbapedia.bulbagarden.net/wiki/Rolling_Kick_(move)",
        note: '"This move can\'t be used..." (Gen VIII onward, incl. SV)'
      },
      {
        name: "pound",
        expectUsable: true,
        source: "https://bulbapedia.bulbagarden.net/wiki/Pound_(move)",
        note: "learnset table shows multiple species learning it by level-up in SV"
      },
      {
        name: "tackle",
        expectUsable: true,
        source: "https://bulbapedia.bulbagarden.net/wiki/Tackle_(move)",
        note: "learnset table shows multiple species learning it by level-up in SV"
      },
      {
        name: "morning-sun",
        expectUsable: true,
        source: "https://bulbapedia.bulbagarden.net/wiki/Morning_Sun_(move)",
        note: "learnset table shows multiple species learning it by level-up in SV"
      },
      {
        name: "snore",
        expectUsable: true,
        source: "https://bulbapedia.bulbagarden.net/wiki/Snore_(move)",
        note: "learnset table shows multiple species learning it by level-up in SV"
      },
      {
        name: "tera-blast",
        expectUsable: true,
        source: "https://bulbapedia.bulbagarden.net/wiki/Tera_Blast_(move)",
        note: "Gen IX signature move, available as TM171 in SV"
      }
    ];
    for (const c of SV_SPOT_CHECK) {
      const move = gen9ByName.get(c.name);
      const isUsable = move ? sv.usableMoveIds.includes(move.id) : undefined;
      const ok = move !== undefined && isUsable === c.expectUsable;
      check(
        `Scarlet/Violet spot-check: ${c.name} ${c.expectUsable ? "usable" : "NOT usable"} (${c.note}) -- ${c.source}`,
        ok,
        `move=${move?.id} roster-usable=${isUsable}`
      );
    }
  }

  // Named-value cases, PLA (Bulbapedia: List of moves in Pokémon
  // Legends: Arceus, https://bulbapedia.bulbagarden.net/wiki/List_of_moves_in_Pok%C3%A9mon_Legends:_Arceus).
  if (pla && plaOverrides) {
    const plaOverrideById = new Map(plaOverrides.moves.map((m) => [m.id, m]));
    const plaCases = [
      { name: "tackle", expected: { power: 40, accuracy: 100, pp: 30, damageClass: "physical" } },
      { name: "gust", expected: { power: 40, damageClass: "special", pp: 25 } },
      { name: "fire-punch", expected: { power: 75, accuracy: 100, pp: 10 } },
      { name: "swords-dance", expected: { power: null } }
    ];
    for (const { name, expected } of plaCases) {
      const base = gen8ByName.get(name);
      const resolved = applyOverrideForCheck(base, base ? plaOverrideById.get(base.id) : undefined);
      const ok = base && Object.entries(expected).every(([k, v]) => resolved[k] === v);
      check(`Legends: Arceus ${name} === ${JSON.stringify(expected)} (Standard values)`, ok, `got ${JSON.stringify(resolved)}`);
    }
    check("Legends: Arceus roster includes psyshield-bash (PLA-only move)", gen8ByName.get("psyshield-bash") && pla.usableMoveIds.includes(gen8ByName.get("psyshield-bash").id));
  }

  // Named-value cases, LGPE (Bulbapedia per-move pages, cited in
  // scripts/seed-move-overrides.mjs's source string).
  if (lgpe && lgpeOverrides) {
    const lgpeOverrideById = new Map(lgpeOverrides.moves.map((m) => [m.id, m]));
    const lgpeCases = [
      { name: "absorb", expected: { power: 40, accuracy: 100, pp: 15 } },
      { name: "mega-drain", expected: { power: 75, accuracy: 100, pp: 10 } },
      { name: "solar-beam", expected: { power: 200 } },
      { name: "sky-attack", expected: { power: 200 } }
    ];
    for (const { name, expected } of lgpeCases) {
      const base = gen7ByName.get(name);
      const resolved = applyOverrideForCheck(base, base ? lgpeOverrideById.get(base.id) : undefined);
      const ok = base && Object.entries(expected).every(([k, v]) => resolved[k] === v);
      check(`LGPE ${name} === ${JSON.stringify(expected)}`, ok, `got ${JSON.stringify(resolved)}`);
    }
    check("LGPE roster ids are a subset of gen7 move ids (<= gen7's move cap)", lgpe.usableMoveIds.every((id) => gen7ById.has(id)));
  }

  // BDSP named cases: chatter in, pursuit out (verified against the
  // gen8bdsp overlay before writing this gate -- see M14-b report).
  // flamethrower has no BDSP override file at all (BDSP inherits every
  // Gen VIII value unchanged) -- assert that file doesn't exist.
  if (bdsp) {
    const chatter = gen8ByName.get("chatter");
    const pursuit = gen8ByName.get("pursuit");
    check("BDSP roster includes chatter (restored via gen8bdsp isNonstandard:null)", chatter && bdsp.usableMoveIds.includes(chatter.id));
    check("BDSP roster excludes pursuit (isNonstandard:\"Past\" in gen8bdsp)", pursuit && !bdsp.usableMoveIds.includes(pursuit.id));
    check("BDSP has no overrides/brilliant-diamond-shining-pearl.json file (values inherited unchanged from gen8.json)", !existsSync(overridePath("brilliant-diamond-shining-pearl")));
    const psyshieldBash = gen8ByName.get("psyshield-bash");
    check("BDSP roster excludes psyshield-bash (PLA-only move)", psyshieldBash && !bdsp.usableMoveIds.includes(psyshieldBash.id));
  }
  if (swsh) {
    const psyshieldBash = gen8ByName.get("psyshield-bash");
    check("Sword/Shield roster excludes psyshield-bash (PLA-only move)", psyshieldBash && !swsh.usableMoveIds.includes(psyshieldBash.id));
  }

  // Frozen-fixture <-> generated-override diff must be empty: recompute
  // the override fields from the frozen fixture's Standard column and
  // compare against what's actually stored in the override file.
  const fixturePath = join(__dirname, "fixtures", "legends-arceus-moves-2026-09-12.json");
  if (existsSync(fixturePath) && plaOverrides) {
    const fixture = readJson(fixturePath);
    const categoryToDamageClass = { Physical: "physical", Special: "special", Status: "status" };
    const recomputed = fixture.moves
      .map((row) => {
        const base = gen8ById.get(row.id);
        const entry = { id: row.id, name: row.name };
        if (row.type !== base.type) entry.type = row.type;
        if (row.powerStandard !== base.power) entry.power = row.powerStandard;
        if (row.accuracyStandardAgile !== base.accuracy) entry.accuracy = row.accuracyStandardAgile;
        if (row.pp !== base.pp) entry.pp = row.pp;
        if (categoryToDamageClass[row.category] !== base.damageClass) entry.damageClass = categoryToDamageClass[row.category];
        return entry;
      })
      .sort((a, b) => a.id - b.id);
    const stored = [...plaOverrides.moves].sort((a, b) => a.id - b.id);
    const diffEmpty = JSON.stringify(recomputed) === JSON.stringify(stored);
    check("frozen fixture <-> generated legends-arceus override diff is empty", diffEmpty);
  } else {
    check("frozen fixture legends-arceus-moves-2026-09-12.json exists", existsSync(fixturePath));
  }

  return { report: localReport, failures: localFailures };
}

// --- M15-B2: Legends: Z-A real-time move dataset gates ------------------
//
// Fully offline (reads only src/data/moves/legends-za.json and
// scripts/fixtures/legends-za-moves-2026-09-13.json -- no network).
// Structural schema checks, pinned counts, a fixture<->generated diff
// (re-deriving the 340 base rows from the frozen fixture's 786 rows the
// same way scripts/seed-za-moves.mjs does, independent of trusting the
// seeder ran correctly), the Growth->Grass/Nihil Light findings, 8
// named-value spot checks (quoting the wikitext cells, mirroring the
// legends-arceus named-value checks above), and the Plus/Rogue coverage
// facts scripts/seed-za-moves.mjs computed at seed time.
function validateZaMovesFile() {
  const localReport = [];
  let localFailures = 0;
  const check = (label, ok, detail = "") => {
    localReport.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
    if (!ok) localFailures++;
  };

  const zaPath = join(MOVES_DIR, "legends-za.json");
  const fixturePath = join(__dirname, "..", "scripts", "fixtures", "legends-za-moves-2026-09-13.json");

  check("src/data/moves/legends-za.json exists", existsSync(zaPath));
  check("scripts/fixtures/legends-za-moves-2026-09-13.json exists", existsSync(fixturePath));
  if (!existsSync(zaPath) || !existsSync(fixturePath)) {
    return { report: localReport, failures: localFailures };
  }

  const za = JSON.parse(readFileSync(zaPath, "utf8"));
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));

  // 1. Structural schema checks.
  const REQUIRED_FIELDS = [
    "id",
    "pokeapiId",
    "name",
    "displayName",
    "type",
    "category",
    "power",
    "multiHit",
    "duration",
    "cooldown",
    "frames",
    "range"
  ];
  check("legends-za.json has a `moves` array", Array.isArray(za.moves));
  const moves = Array.isArray(za.moves) ? za.moves : [];
  // `synthetic: true` is an OPTIONAL extra key (M15-B2 review nit),
  // present only on Nihil Light (the one non-PokeAPI-backed move) --
  // every move must have all of REQUIRED_FIELDS, plus at most that one
  // extra key, and if present it must be exactly `synthetic: true`.
  check(
    "every move has exactly the required fields, plus at most the optional `synthetic: true`",
    moves.every((m) => {
      const keys = Object.keys(m);
      const extras = keys.filter((k) => !REQUIRED_FIELDS.includes(k));
      const extrasOk = extras.length === 0 || (extras.length === 1 && extras[0] === "synthetic" && m.synthetic === true);
      return REQUIRED_FIELDS.every((f) => keys.includes(f)) && extrasOk;
    })
  );
  check(
    "`synthetic: true` is set on exactly the moves with pokeapiId: null (and never elsewhere)",
    moves.every((m) => (m.pokeapiId === null ? m.synthetic === true : m.synthetic === undefined))
  );
  check(
    "every move's `frames` has exactly {windUp, exec}",
    moves.every((m) => m.frames && Object.keys(m.frames).sort().join(",") === "exec,windUp")
  );
  check(
    "every move's `range` has exactly {min, max, effective}",
    moves.every((m) => m.range && Object.keys(m.range).sort().join(",") === "effective,max,min")
  );
  const numericOrNullFields = ["power", "multiHit", "duration", "cooldown"];
  check(
    "power/multiHit/duration/cooldown are each a finite number or null (never NaN/undefined/string)",
    moves.every((m) =>
      numericOrNullFields.every((f) => m[f] === null || (typeof m[f] === "number" && Number.isFinite(m[f])))
    )
  );
  check(
    "frames.windUp/frames.exec and range.min/max/effective are each a finite number or null",
    moves.every(
      (m) =>
        [m.frames.windUp, m.frames.exec, m.range.min, m.range.max, m.range.effective].every(
          (v) => v === null || (typeof v === "number" && Number.isFinite(v))
        )
    )
  );
  check(
    "every move's id is a positive integer",
    moves.every((m) => Number.isInteger(m.id) && m.id > 0)
  );
  check(
    "ids are sorted ascending with no duplicates",
    sortedUniqueInts(moves.map((m) => m.id))
  );
  check(
    "pokeapiId is either null or a positive integer, never NaN",
    moves.every((m) => m.pokeapiId === null || (Number.isInteger(m.pokeapiId) && m.pokeapiId > 0))
  );
  check(
    "exactly one move has pokeapiId: null (Nihil Light -- no PokeAPI move exists for it)",
    moves.filter((m) => m.pokeapiId === null).length === 1 &&
      moves.find((m) => m.pokeapiId === null)?.displayName === "Nihil Light"
  );

  // 2. Pinned counts (recomputed from the fixture, not trusted blindly).
  check("legends-za.json has exactly 340 base moves", moves.length === 340, `got ${moves.length}`);
  check("fixture has exactly 786 total rows (340 base + 340 plus + 106 rogue)", fixture.rowCount === 786, `got ${fixture.rowCount}`);
  check(
    "fixture counts recompute to base=340, plus=340, rogue=106",
    fixture.counts?.base === 340 && fixture.counts?.plus === 340 && fixture.counts?.rogue === 106,
    JSON.stringify(fixture.counts)
  );
  const recount = { base: 0, plus: 0, rogue: 0 };
  for (const row of fixture.rows ?? []) recount[row.variant] = (recount[row.variant] ?? 0) + 1;
  check(
    "fixture rows independently recount to the same base=340/plus=340/rogue=106 split",
    recount.base === 340 && recount.plus === 340 && recount.rogue === 106,
    JSON.stringify(recount)
  );

  // 3. Fixture <-> generated diff: independently re-derive the 340 base
  // rows from the fixture's 786 raw rows and diff against the shipped
  // file, the same way validateM14bPinnedCountsAndValues() above does
  // for legends-arceus's override file.
  function slugify(name) {
    return name
      .toLowerCase()
      .replace(/['’.]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }
  const pokeapiIdByName = new Map(moves.map((m) => [m.name, m.pokeapiId]));
  const baseRows = (fixture.rows ?? []).filter((r) => r.variant === "base");
  const recomputed = baseRows
    .map((r) => {
      const name = slugify(r.displayName);
      const pokeapiId = pokeapiIdByName.get(name) ?? null;
      return {
        id: pokeapiId ?? r.index,
        pokeapiId,
        name,
        displayName: r.displayName,
        type: r.type,
        category: r.category,
        power: r.power,
        multiHit: r.multiHit,
        duration: r.duration,
        cooldown: r.cooldown,
        frames: { windUp: r.windUp, exec: r.exec },
        range: { min: r.min, max: r.max, effective: r.effective },
        ...(pokeapiId === null ? { synthetic: true } : {})
      };
    })
    .sort((a, b) => a.id - b.id);
  const shipped = [...moves].sort((a, b) => a.id - b.id);
  check("frozen fixture <-> generated legends-za.json diff is empty", JSON.stringify(recomputed) === JSON.stringify(shipped));

  // 4. Growth->Grass, Nihil Light flagged (already partly covered above;
  // this asserts the SPECIFIC values, not just "exactly one null").
  const growth = moves.find((m) => m.name === "growth");
  check("Growth's Z-A type is grass (Bulbapedia: 'Growth had its type changed from Normal to Grass')", growth?.type === "grass", JSON.stringify(growth));
  const nihilLight = moves.find((m) => m.displayName === "Nihil Light");
  check(
    "Nihil Light is flagged: pokeapiId null, id falls back to its Bulbapedia index (920), synthetic: true",
    nihilLight?.pokeapiId === null && nihilLight?.id === 920 && nihilLight?.synthetic === true,
    JSON.stringify(nihilLight)
  );

  // 5. Named-value spot checks -- quoting the wikitext cells (via the
  // frozen fixture) for 8 moves named in the task brief.
  const NAMED = {
    tackle: { power: 40, duration: null, cooldown: 4, windUp: 1, exec: 20, min: 0.5, max: 1.5, effective: 99 },
    gust: { power: 40, duration: null, cooldown: 6, windUp: 12, exec: 10, min: 1, max: 99, effective: 99 },
    "fire-punch": { power: 75, duration: null, cooldown: 7, windUp: 10, exec: 20, min: 0.5, max: 2, effective: 99 },
    "double-edge": { power: 120, duration: null, cooldown: 10, windUp: 15, exec: 20, min: 0, max: 6, effective: 5 },
    "take-down": { power: 90, duration: null, cooldown: 8, windUp: 15, exec: 24, min: 0, max: 6, effective: 5 },
    "tail-whip": { power: null, duration: 12, cooldown: 7, windUp: 30, exec: 20, min: 0.5, max: 4, effective: 3 },
    "body-slam": { power: 85, duration: null, cooldown: 8, windUp: 15, exec: 20, min: 0, max: 2, effective: 99 },
    "comet-punch": { power: 30, multiHit: 5, duration: 15, cooldown: 6, windUp: 10, exec: 20, min: 0.5, max: 2, effective: 99 }
  };
  for (const [name, expected] of Object.entries(NAMED)) {
    const m = moves.find((mv) => mv.name === name);
    const actual = m && {
      power: m.power,
      ...(expected.multiHit !== undefined ? { multiHit: m.multiHit } : {}),
      duration: m.duration,
      cooldown: m.cooldown,
      windUp: m.frames.windUp,
      exec: m.frames.exec,
      min: m.range.min,
      max: m.range.max,
      effective: m.range.effective
    };
    check(`named-value ${name} matches the Bulbapedia table row`, m && JSON.stringify(actual) === JSON.stringify(expected), JSON.stringify(actual));
  }

  // 6. Plus/Rogue coverage facts (from the fixture's own frozen
  // coverage block, recomputed independently here too).
  const baseIds = new Set(baseRows.map((r) => r.index));
  const plusRows = (fixture.rows ?? []).filter((r) => r.variant === "plus");
  const rogueRows = (fixture.rows ?? []).filter((r) => r.variant === "rogue");
  const plusBaseIds = new Set(plusRows.map((r) => r.index - 1000));
  const rogueBaseIds = new Set(rogueRows.map((r) => r.index - 2000));
  const baseWithoutPlus = [...baseIds].filter((id) => !plusBaseIds.has(id));
  const plusWithoutBase = [...plusBaseIds].filter((id) => !baseIds.has(id));
  const rogueWithoutBase = [...rogueBaseIds].filter((id) => !baseIds.has(id));
  check("every base move has a matching Plus row", baseWithoutPlus.length === 0, JSON.stringify(baseWithoutPlus));
  check("no Plus row lacks a base move", plusWithoutBase.length === 0, JSON.stringify(plusWithoutBase));
  localReport.push(
    `INFO: Rogue rows lacking a base move: ${rogueWithoutBase.length} (${JSON.stringify(rogueWithoutBase)}) -- ` +
      "not a failure (a Rogue-only move id is possible; recorded as a finding, per the fixture's own coverage block)"
  );
  check(
    "fixture's own frozen coverage block matches this independent recount",
    JSON.stringify(fixture.coverage?.baseWithoutPlus ?? []) === JSON.stringify(baseWithoutPlus) &&
      JSON.stringify(fixture.coverage?.plusWithoutBase ?? []) === JSON.stringify(plusWithoutBase) &&
      JSON.stringify(fixture.coverage?.rogueWithoutBase ?? []) === JSON.stringify(rogueWithoutBase),
    JSON.stringify(fixture.coverage)
  );

  return { report: localReport, failures: localFailures };
}

// --- M15-B2 review (F2): live independent re-parse ----------------------
//
// validateZaMovesFile() above only diffs the shipped file against the
// FROZEN FIXTURE -- a systematic bug in scripts/seed-za-moves.mjs's row
// parser (its "read a strict 12-line sequence per row" approach) would
// have baked the same wrong values into both the fixture and the
// shipped file, and that diff would still show 0 mismatches. This
// section re-fetches the live Bulbapedia page (cached, same as the
// seeder) and parses it with a DELIBERATELY DIFFERENT algorithm: rather
// than reading rows as an ordered sequence of 12 lines, it brace-aware
// normalizes {{typetable|X}}/{{statustable|Y}} into explicit `|X`/`|Y`
// pipe-delimited cells, strips {{m|Name}} down to bare `Name` text
// in-place, flattens the whole row to one line (removing newlines
// entirely), and only THEN splits on literal "|" to get its cell list --
// a bug specific to line-counting/positional-index logic would not
// reproduce here, since this parser never looks at line boundaries at
// all. Offline-skippable, like every other live-HTTP check in this file.
function independentlyParseZaMoveRows(wikitext) {
  const rowBlocks = wikitext.split(/\|-style='background:#fff;'/).slice(1);
  const rows = [];
  for (const block of rowBlocks) {
    const normalized = block
      .replace(/\{\{m\|([^}]+)\}\}/g, "$1")
      .replace(/\{\{typetable\|([^}|]+)\}\}/g, "|$1")
      .replace(/\{\{statustable\|([^}|]+)\}\}/g, "|$1")
      .replace(/'''<big>\+<\/big>'''/g, "")
      .replace(/'''<sup>R<\/sup>'''/g, "");
    const flat = normalized.replace(/\n/g, "");
    const cells = flat
      .split("|")
      .map((c) => c.trim())
      .filter((c) => c.length > 0);
    if (cells.length < 12) continue; // trailing non-row wikitext (table-close markers)
    const [idStr, name, type, category, powerCell, durationCell, cooldownCell, windupCell, execCell, minCell, maxCell, effCell] = cells;
    if (!/^\d+$/.test(idStr)) continue;
    const id = Number(idStr);

    function numOrNull(cell) {
      const t = cell.trim();
      if (t === "—" || t === "") return null;
      const v = Number(t.replace(/<sub>×\d+<\/sub>/, "").trim());
      if (!Number.isFinite(v)) throw new Error(`independent Z-A parser: unparseable cell "${cell}" in row #${id}`);
      return v;
    }
    const multiHitMatch = /<sub>×(\d+)<\/sub>/.exec(powerCell);

    rows.push({
      index: id,
      displayName: name,
      type: type.trim().toLowerCase(),
      category: category.trim(),
      power: numOrNull(powerCell),
      multiHit: multiHitMatch ? Number(multiHitMatch[1]) : null,
      duration: numOrNull(durationCell),
      cooldown: numOrNull(cooldownCell),
      windUp: numOrNull(windupCell),
      exec: numOrNull(execCell),
      min: numOrNull(minCell),
      max: numOrNull(maxCell),
      effective: numOrNull(effCell)
    });
  }
  return rows;
}

function slugifyForZaCrossCheck(name) {
  return name
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function validateZaMovesLiveCrossCheck() {
  const localReport = [];
  let localFailures = 0;
  const check = (label, ok, detail = "") => {
    localReport.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
    if (!ok) localFailures++;
  };

  if (OFFLINE) {
    localReport.push("SKIPPED (offline): live independent Bulbapedia Z-A move-table re-parse + field diff");
    return { report: localReport, failures: localFailures };
  }

  const zaPath = join(MOVES_DIR, "legends-za.json");
  if (!existsSync(zaPath)) {
    check("src/data/moves/legends-za.json exists (live cross-check)", false);
    return { report: localReport, failures: localFailures };
  }
  const shipped = JSON.parse(readFileSync(zaPath, "utf8")).moves;

  const data = await fetchJsonCached(
    "https://bulbapedia.bulbagarden.net/w/api.php?" +
      new URLSearchParams({
        action: "parse",
        page: "List of moves in Pokémon Legends: Z-A",
        prop: "wikitext",
        format: "json"
      }).toString(),
    "bulbapedia-za-moves"
  );
  if (data.error) {
    check("Bulbapedia Z-A move-table page parses (independent re-parse)", false, JSON.stringify(data.error));
    return { report: localReport, failures: localFailures };
  }
  const wikitext = data.parse.wikitext["*"];
  const rows = independentlyParseZaMoveRows(wikitext);

  check("independent parser: 786 total rows", rows.length === 786, `got ${rows.length}`);
  const base = rows.filter((r) => r.index < 1000);
  const plus = rows.filter((r) => r.index >= 1000 && r.index < 2000);
  const rogue = rows.filter((r) => r.index >= 2000);
  check(
    "independent parser: 340 base / 340 plus / 106 rogue",
    base.length === 340 && plus.length === 340 && rogue.length === 106,
    `got base=${base.length} plus=${plus.length} rogue=${rogue.length}`
  );

  const shippedByReconstructedIndex = new Map();
  for (const m of shipped) shippedByReconstructedIndex.set(slugifyForZaCrossCheck(m.displayName), m);

  const diffs = [];
  for (const row of base) {
    const name = slugifyForZaCrossCheck(row.displayName);
    const shippedMove = shippedByReconstructedIndex.get(name);
    if (!shippedMove) {
      diffs.push(`${row.displayName} (#${row.index}): no shipped move found for this name`);
      continue;
    }
    const fields = ["type", "category", "power", "multiHit", "duration", "cooldown"];
    for (const f of fields) {
      if (shippedMove[f] !== row[f]) {
        diffs.push(`${row.displayName}: ${f} shipped=${JSON.stringify(shippedMove[f])} independentParse=${JSON.stringify(row[f])}`);
      }
    }
    if (shippedMove.frames.windUp !== row.windUp) diffs.push(`${row.displayName}: frames.windUp shipped=${shippedMove.frames.windUp} independentParse=${row.windUp}`);
    if (shippedMove.frames.exec !== row.exec) diffs.push(`${row.displayName}: frames.exec shipped=${shippedMove.frames.exec} independentParse=${row.exec}`);
    if (shippedMove.range.min !== row.min) diffs.push(`${row.displayName}: range.min shipped=${shippedMove.range.min} independentParse=${row.min}`);
    if (shippedMove.range.max !== row.max) diffs.push(`${row.displayName}: range.max shipped=${shippedMove.range.max} independentParse=${row.max}`);
    if (shippedMove.range.effective !== row.effective) diffs.push(`${row.displayName}: range.effective shipped=${shippedMove.range.effective} independentParse=${row.effective}`);
  }
  check(
    "independent live re-parse of all 340 base rows matches shipped legends-za.json field-by-field (0 diffs)",
    diffs.length === 0,
    diffs.join("; ")
  );

  return { report: localReport, failures: localFailures };
}

// Disputes adjudicated (via Bulbapedia, see docs/DATA-SOURCES.md) in
// favor of OUR seeded data -- Showdown's data-file value is itself a
// representation artifact, not a real historical fact. Any remaining
// dispute NOT in this list must be fixed via
// src/data/history/move-overrides.json instead (that file adjudicates
// disputes the other way, in favor of Showdown/PokeAPI's corrected
// value). Every entry here must cite its reason inline.
// Absorb/Mega Drain/Solar Beam/Sky Attack Gen VII fix (M12 Stage 2). Was
// previously a KNOWN_SEEDER_BUGS_GEN7 disclosed WARNING -- these four
// moves' seeded gen7.json values matched Pokemon Let's Go Pikachu/Let's
// Go Eevee's LGPE-EXCLUSIVE rebalance, not the mainline Sun/Moon/Ultra
// Sun/Ultra Moon values this project's single shared gen7.json is
// supposed to represent (this project seeds one moves/genN.json per
// GENERATION, not per version group -- unlike TMs, which already have
// separate sun-moon/ultra-sun-ultra-moon/lets-go-pikachu-lets-go-eevee
// files). Confirmed against Bulbapedia (each move's own infobox
// explicitly calls out the Let's Go-only change as a temporary
// exception, reverted starting Sword/Shield):
//   - Absorb: mainline 20 power / 25 PP; LGPE-only 40 power / 15 PP.
//   - Mega Drain: mainline 40 power / 15 PP; LGPE-only 75 power / 10 PP
//     ("to make it functionally identical to Giga Drain").
//   - Solar Beam: mainline 120 power; LGPE-only 200 power.
//   - Sky Attack: mainline 140 power; LGPE-only 200 power.
// Root cause: seed-moves.mjs's VG_GEN table maps sun-moon,
// ultra-sun-ultra-moon AND lets-go-pikachu-lets-go-eevee all to gen 7,
// so PokeAPI's past_values boundary tagged at the LGPE version group
// (correctly marking where the LGPE-only spike starts) gets misread by
// the gen-level resolver as "the value in effect for generation 7 as a
// whole", pulling in the Sword/Shield-tagged reversion entry as gen7's
// resolved value instead of the mainline figure. Fixed via
// src/data/history/move-overrides.json (8 new entries, power/pp fields
// for these 4 moves at gen 7) rather than a seed-moves.mjs code change,
// since the underlying version-group-granularity gap is real scope for
// a future LGPE-as-its-own-game-variant milestone, not something to
// half-build here. The Let's Go-specific numbers are a documented
// per-game caveat (see this milestone's report); NOT modeled as UI.
const GEN7_MOVE_OVERRIDE_FIX = [
  { name: "absorb", expected: { power: 20, pp: 25 } },
  { name: "mega-drain", expected: { power: 40, pp: 15 } },
  { name: "solar-beam", expected: { power: 120 } },
  { name: "sky-attack", expected: { power: 140 } }
];

const ADJUDICATED_SKIP = [
  {
    name: "bide",
    field: "type",
    gens: [1],
    reason:
      "Bulbapedia: Bide is Normal-type in every generation (no historical tooltip on the type field). Showdown's gen1 mod stores '???' as an internal no-STAB engine quirk for Gen I Bide, not a real historical type value."
  },
  {
    name: "curse",
    field: "type",
    gens: [2, 3, 4],
    reason:
      "Both sides agree Curse was typeless in Gens II-IV (Bulbapedia's Curse page, checked live 2026-08-30: 'Prior to Generation V, it was a ??? move, and the only move of that type' -- confirmed independently by PokeAPI's own past_values, whose sole entry marks the Black/White (Gen V) version-group boundary with old value 'unknown', and by Showdown's own mods/gen4/moves.ts, which explicitly sets `type: \"???\"`). We store the display string 'unknown' for gens 2-4, Showdown's data file stores '???' -- same fact, different label, not a real disagreement. NOTE: an earlier hand-off draft of the Gen IV move-overrides asked for Curse to resolve to 'ghost' starting gen4, reasoning that Bulbapedia's infobox `type=Ghost` row carries no {{tt}} tooltip; that inference was wrong -- the historical fact lives in the page's prose paragraph immediately below the infobox instead of a tooltip on this particular move, and both PokeAPI and Showdown corroborate the prose. Curse only becomes Ghost-type in gen5+, out of this project's current scope. The UI's type-badge mapping needs an 'unknown' entry to render this correctly (component change, out of scope here -- flagged in docs/DATA-SOURCES.md)."
  },
  {
    name: "nature-power",
    field: "accuracy",
    gens: [3],
    reason:
      "Bulbapedia infobox: Nature Power's accuracy is '—' in every generation (it calls another move and inherits that move's accuracy at resolution time, it has no accuracy stat of its own). Showdown's gen3 mod value of 95 does not correspond to any documented in-game data."
  },
  {
    name: "hidden-power",
    field: "power",
    gens: [2, 3, 4, 5],
    reason:
      "Bulbapedia infobox: Hidden Power's base power (31-70) was computed per-Pokemon from its IVs in Gens II-V (extended to gen5 in M10 Task b) -- there is no single correct number. move-overrides.json intentionally sets this to null (no fixed base power) rather than PokeAPI's misleading sentinel of 1 or Showdown's hardcoded 70 (a damage-calc engine convenience default, not real per-generation game data)."
  },
  {
    name: "power-shift",
    field: "power",
    gens: [8],
    reason:
      "Power Shift is a Legends: Arceus-only move (#829), excluded from the Sword/Shield usable-move roster. The generic gen8 snapshot intentionally retains PokeAPI's PLA representation (power 0), while Showdown's gen8 mod normalizes this status move to null."
  },
  {
    name: "victory-dance",
    field: "power",
    gens: [8],
    reason:
      "Victory Dance is a Legends: Arceus-only move (#837), excluded from the Sword/Shield usable-move roster. The generic gen8 snapshot intentionally retains PokeAPI's PLA representation (power 0), while Showdown's gen8 mod normalizes this status move to null."
  },
  {
    name: "shelter",
    field: "power",
    gens: [8],
    reason:
      "Shelter is a Legends: Arceus-only move (#842), excluded from the Sword/Shield usable-move roster. The generic gen8 snapshot intentionally retains PokeAPI's PLA representation (power 0), while Showdown's gen8 mod normalizes this status move to null."
  },
  {
    name: "lunar-blessing",
    field: "power",
    gens: [8],
    reason:
      "Lunar Blessing is a Legends: Arceus-only move (#849), excluded from the Sword/Shield usable-move roster. The generic gen8 snapshot intentionally retains PokeAPI's PLA representation (power 0), while Showdown's gen8 mod normalizes this status move to null."
  },
  {
    name: "take-heart",
    field: "power",
    gens: [8],
    reason:
      "Take Heart is a Legends: Arceus-only move (#850), excluded from the Sword/Shield usable-move roster. The generic gen8 snapshot intentionally retains PokeAPI's PLA representation (power 0), while Showdown's gen8 mod normalizes this status move to null."
  },
  {
    name: "take-heart",
    field: "pp",
    gens: [8],
    reason:
      "Take Heart is a Legends: Arceus-only move (#850), excluded from the Sword/Shield usable-move roster. Its generic PokeAPI/PLA PP (10) is not a Sword/Shield value; Showdown's gen8 mod carries a different internal PP for its historical move table."
  }
];

async function fetchText(url) {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`fetch ${url} -> HTTP ${res.status}`);
  return res.text();
}

// Live PokeAPI /generation/{gen} cap check -- ported from
// seed-moves.mjs's verifyMoveCap (that script is a must-not-touch file
// for this task, so this is an independent copy in the VERIFY gate
// itself rather than a shared import, same "duplicated by design so the
// two sides don't share a blind spot" reasoning as verify-tms.mjs's FILES
// table vs seed-tms.mjs's TARGET_GROUPS). Asserts GEN_MOVE_RANGE[gen] and
// GEN_MAX_MOVE_ID[gen] against a live fetch of PokeAPI's generation move
// list: exact count, contiguous ids, matching min/max. Runs for every gen
// key present in GEN_MOVE_RANGE (today: 4, 5, 6, 7, 8), so the Gen VIII
// Sword/Shield range (743-850) gets this check automatically once
// gen-config.mjs's table includes it, with no per-gen hardcoding needed
// here.
async function verifyMoveCapLive(gen, report, failures) {
  const range = GEN_MOVE_RANGE[gen];
  if (!range) return;
  const url = `https://pokeapi.co/api/v2/generation/${gen}`;
  const cachePath = join(CACHE_DIR, `generation-${gen}.json`);
  let json;
  if (existsSync(cachePath)) {
    json = JSON.parse(readFileSync(cachePath, "utf8"));
  } else {
    ensureCacheDir(CACHE_DIR);
    mkdirSync(CACHE_DIR, { recursive: true });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`fetch generation/${gen} -> HTTP ${res.status}`);
    json = await res.json();
    writeFileSync(cachePath, JSON.stringify(json));
  }
  const ids = json.moves
    .map((m) => Number(m.url.match(/\/move\/(\d+)\//)?.[1]))
    .filter((id) => Number.isInteger(id))
    .sort((a, b) => a - b);

  const problems = [];
  if (ids.length !== json.moves.length) {
    problems.push(`failed to parse a move id out of ${json.moves.length - ids.length} URL(s)`);
  }
  if (ids.length !== range.count) {
    problems.push(`expected ${range.count} moves introduced in Gen ${gen}, PokeAPI returned ${ids.length}`);
  }
  const min = ids[0];
  const max = ids[ids.length - 1];
  if (min !== range.min) {
    problems.push(`expected the lowest gen${gen} move id to be ${range.min}, got ${min}`);
  }
  if (max !== GEN_MAX_MOVE_ID[gen]) {
    problems.push(`GEN_MAX_MOVE_ID[${gen}]=${GEN_MAX_MOVE_ID[gen]} but PokeAPI's highest gen${gen} move id is ${max}`);
  }
  const idSet = new Set(ids);
  for (let id = min; id <= max; id++) {
    if (!idSet.has(id)) problems.push(`move id ${id} is missing from the gen${gen} introduced-moves range (${min}-${max})`);
  }
  if (problems.length === 0) {
    const line = `live-cap gen${gen}: PokeAPI generation/${gen} reports ${range.count} moves, ids ${min}-${max}, contiguous`;
    report.push(`PASS ${line}`);
  } else {
    const line = `live-cap gen${gen}: ${problems.join("; ")}`;
    report.push(`FAIL ${line}`);
    failures.push(line);
  }
}

// Extracts top-level `key: { ... },` move blocks via brace matching.
function parseEntries(text) {
  const entries = new Map();
  const re = /\n\t([a-zA-Z0-9]+): \{/g;
  let m;
  while ((m = re.exec(text))) {
    const key = m[1];
    const start = m.index + m[0].length - 1;
    let depth = 0;
    let i = start;
    for (; i < text.length; i++) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) throw new Error(`unbalanced braces parsing entry "${key}"`);
    entries.set(key, text.slice(start, i + 1));
  }
  return entries;
}

function extractNum(body) {
  const m = /\bnum:\s*(-?\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}

function extractBasePower(body) {
  const m = /\bbasePower:\s*(-?\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}

function extractAccuracy(body) {
  const m = /\baccuracy:\s*(true|\d+)/.exec(body);
  if (!m) return undefined;
  return m[1] === "true" ? "always" : Number(m[1]);
}

function extractPP(body) {
  const m = /\bpp:\s*(\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}

function extractType(body) {
  const m = /\btype:\s*"([^"]+)"/.exec(body);
  return m ? m[1].toLowerCase() : undefined;
}

function extractCategory(body) {
  const m = /\bcategory:\s*"([^"]+)"/.exec(body);
  return m ? m[1].toLowerCase() : undefined;
}

function extractFields(body) {
  return {
    basePower: extractBasePower(body),
    accuracy: extractAccuracy(body),
    pp: extractPP(body),
    type: extractType(body),
    category: extractCategory(body)
  };
}

// Normalizes a Showdown value to our representation: basePower 0 (status
// moves) AND basePower 1 (Showdown's internal sentinel for moves with a
// custom damage formula -- Sonic Boom, Dragon Rage, Night Shade, Seismic
// Toss, Counter, Psywave, Super Fang, etc. -- confirmed by inspecting
// their mod entries, none of which carry a damageCallback-overriding
// basePower other than 1) both map to null, same as PokeAPI's power
// field (which is null for every one of these moves, no real move has
// a genuine base power of 0 or 1). Accuracy "always" (Showdown `true`)
// maps to null, same as PokeAPI's always-hit convention.
function toOurPower(basePower) {
  if (basePower === undefined) return undefined;
  return basePower === 0 || basePower === 1 ? null : basePower;
}
function toOurAccuracy(accuracy) {
  if (accuracy === undefined) return undefined;
  return accuracy === "always" ? null : accuracy;
}

// M15-B4: registry-level checks for legends-za's real-time move
// resolution -- the offline checks above validate the raw JSON dataset;
// this validates src/lib/moves.ts/games.ts's actual runtime behavior for
// the now-registered game. Fully offline (imports TS modules directly,
// no network).
async function validateZaGameRegistration() {
  const localReport = [];
  let localFailures = 0;
  const check = (label, ok, detail = "") => {
    localReport.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
    if (!ok) localFailures++;
    return ok;
  };

  const { GAMES } = await import(new URL("../src/lib/games.ts", import.meta.url).href);
  const { zaMovesForGame, moveForGame, movesForGame } = await import(new URL("../src/lib/moves.ts", import.meta.url).href);

  const za = GAMES.find((g) => g.id === "legends-za");
  check('GAMES has a "legends-za" entry', !!za);
  check('legends-za: moveSchema === "real-time"', za?.moveSchema === "real-time", `got ${za?.moveSchema}`);

  const zaMoves = za ? zaMovesForGame(za) : [];
  check("zaMovesForGame(legends-za) returns exactly 340 moves", zaMoves.length === 340, `got ${zaMoves.length}`);

  // Decision (documented, mutation-tested both directions below):
  // moveForGame/movesForGame return null/[] (not throw) for a real-time
  // game -- see src/lib/moves.ts's own comment on both functions for the
  // rationale (a shared, not-yet-updated call site degrades to "no data"
  // instead of crashing the page).
  check(
    'moveForGame("tackle", legends-za) returns null (real-time games have no GenMove data)',
    za ? moveForGame("tackle", za) === null : false
  );
  check(
    "movesForGame(legends-za) returns [] (real-time games have no GenMove roster)",
    za ? movesForGame(za).length === 0 : false
  );

  // Mutation test (both directions, in-memory -- no file is edited): a
  // clone with moveSchema stripped must fall back to ordinary gen9
  // GenMove resolution (proving the guard is the reason, not some other
  // gen-9-specific special case), and a clone of an ordinary turn-based
  // game with moveSchema forced to "real-time" must itself return
  // null/[] (proving the guard reads `game.moveSchema`, not `game.id`).
  if (za) {
    const zaAsTurnBased = { ...za, moveSchema: undefined };
    check(
      "mutation: legends-za clone with moveSchema stripped resolves ordinary gen9 GenMove data for tackle (not null)",
      moveForGame("tackle", zaAsTurnBased) !== null
    );
    const scarlet = GAMES.find((g) => g.id === "scarlet");
    if (check('GAMES has a "scarlet" entry (needed for the reverse mutation test)', !!scarlet)) {
      const scarletAsRealTime = { ...scarlet, moveSchema: "real-time" };
      check(
        "mutation: scarlet clone with moveSchema forced to real-time returns null/[] from moveForGame/movesForGame",
        moveForGame("tackle", scarletAsRealTime) === null && movesForGame(scarletAsRealTime).length === 0
      );
    }
  }

  return { report: localReport, failures: localFailures };
}

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

async function main() {
  console.log(`Pinned Pokemon Showdown commit: ${SHOWDOWN_SHA}`);

  const report = [];
  const failures = [];
  const disputes = [];
  const adjudicatedNotes = [];
  let warnings = 0;
  let unchangedPass = 0;
  let changedChecked = 0;
  let categoryGapCount = 0;

  // Absorb/Mega Drain/Solar Beam/Sky Attack Gen VII fix, hard assertion
  // (offline-safe -- reads our own seeded data only). See
  // GEN7_MOVE_OVERRIDE_FIX's header comment above for the full root
  // cause and the move-overrides.json fix.
  {
    const ourGen7 = JSON.parse(readFileSync(join(MOVES_DIR, "gen7.json"), "utf8"));
    const ourGen7Arr = Array.isArray(ourGen7) ? ourGen7 : Object.values(ourGen7);
    for (const { name, expected } of GEN7_MOVE_OVERRIDE_FIX) {
      const m = ourGen7Arr.find((x) => x.name === name);
      const got = m && Object.fromEntries(Object.keys(expected).map((k) => [k, m[k]]));
      const ok = m && Object.entries(expected).every(([k, v]) => m[k] === v);
      const label = `gen7 ${name.padEnd(16)} mainline SM/USUM value === ${JSON.stringify(expected)}`;
      if (ok) {
        report.push(`PASS ${label}`);
      } else {
        report.push(`FAIL ${label}, got ${JSON.stringify(got)}`);
        failures.push(label);
      }
    }
  }

  // Local Gen VIII shape check (runs in both offline and online modes):
  // the generic snapshot must contain every move id 1..850 exactly once.
  // Sword/Shield's catalog later filters this pool to the curated
  // usable roster; this check protects the underlying generation data.
  {
    const gen8Moves = JSON.parse(readFileSync(join(MOVES_DIR, "gen8.json"), "utf8"));
    const gen8ById = new Map(gen8Moves.map((m) => [m.id, m]));
    const gen8ShapeOk =
      gen8Moves.length === GEN_MAX_MOVE_ID[8] &&
      gen8ById.size === gen8Moves.length &&
      Array.from({ length: GEN_MAX_MOVE_ID[8] }, (_, i) => i + 1).every((id) => gen8ById.has(id));
    if (gen8ShapeOk) {
      report.push(`PASS gen8 local move shape: ${gen8Moves.length} unique ids 1..${GEN_MAX_MOVE_ID[8]}`);
    } else {
      const line = `gen8 local move shape invalid: expected ${GEN_MAX_MOVE_ID[8]} unique ids 1..${GEN_MAX_MOVE_ID[8]}, got ${gen8Moves.length}`;
      report.push(`FAIL ${line}`);
      failures.push(line);
    }
  }

  // M15-0 review (F5): fail-closed gate over every CACHED move's
  // past_values for the three version-group tags that fall outside
  // VERSION_GROUP_GEN's ordinary generation ladder -- champions
  // (defensively mapped to gen 10), legends-za, and mega-dimension (both
  // gen 9, see src/lib/version-groups.ts's comment on the `champions`
  // trap). Offline and cache-only (reads move-*.json files already on
  // disk under CACHE_DIR/POKEAPI_CACHE_DIR; makes no network call and is
  // NOT skipped by --offline), so it runs every time this gate does. A
  // tagged past_value that is NOT explicitly adjudicated in
  // src/data/history/gen9-past-values.json is a hard FAIL: this project
  // must never silently resolve a Gen <= 9 move value from a Champions/
  // Legends: Z-A/Mega Dimension current-value entry (see that JSON
  // file's header comment). Live scan 2026-09-12: 919 cached moves, 168
  // with any past_values, 0 tagged with any of the three watched groups
  // -- the adjudication table is (correctly) empty today.
  {
    const WATCHED_TAGS = new Set(["champions", "legends-za", "mega-dimension"]);
    const adjudicationPath = join(__dirname, "..", "src", "data", "history", "gen9-past-values.json");
    const adjudication = JSON.parse(readFileSync(adjudicationPath, "utf8"));
    const adjudicated = new Set((adjudication.entries ?? []).map((e) => `${e.move}::${e.versionGroup}`));

    const moveCacheFiles = existsSync(CACHE_DIR)
      ? readdirSync(CACHE_DIR).filter((f) => /^move-\d+\.json$/.test(f))
      : [];
    let scanned = 0;
    let taggedTotal = 0;
    const unadjudicated = [];
    for (const file of moveCacheFiles) {
      let move;
      try {
        move = JSON.parse(readFileSync(join(CACHE_DIR, file), "utf8"));
      } catch {
        continue; // not a valid/complete cache entry -- ignored by this scan, not this gate's concern
      }
      scanned++;
      for (const pv of move.past_values ?? []) {
        const vg = pv.version_group?.name;
        if (!WATCHED_TAGS.has(vg)) continue;
        taggedTotal++;
        const key = `${move.name}::${vg}`;
        if (!adjudicated.has(key)) unadjudicated.push(key);
      }
    }
    const label = `past_values tag gate: no unadjudicated champions/legends-za/mega-dimension entries (scanned ${scanned} cached moves, ${taggedTotal} tagged entries found)`;
    if (unadjudicated.length === 0) {
      report.push(`PASS ${label}`);
    } else {
      report.push(
        `FAIL ${label} -- unadjudicated: ${unadjudicated.join(", ")} (add to src/data/history/gen9-past-values.json with a Bulbapedia citation, or this is a real Gen <= 9 value leak)`
      );
      failures.push(label);
    }
    if (moveCacheFiles.length === 0) {
      report.push(
        "WARN past_values tag gate: no cached move-*.json files found (nothing scanned) -- run `npm run seed:moves` at least once to populate the cache before trusting this gate"
      );
      warnings++;
    }
  }

  // M15-A2: enumerate every move whose past_values carries a
  // "scarlet-violet"-tagged entry -- these are PRE-EXISTING moves whose
  // value genuinely changed AT Generation IX (VG_GEN maps scarlet-violet
  // to 9, so resolveField's "gen > g" rule makes the tagged value apply
  // to every gen <= 8 and the move's current/head value apply to gen 9).
  // Live scan 2026-09-12: 919 cached moves, exactly 1 scarlet-violet-
  // tagged entry -- Mist Ball (#296). Bulbapedia (mist-ball page, checked
  // 2026-09-12): "Furthermore, Mist Ball's base power was increased to
  // 95" as of Generation IX (from 70 in Gens III-VIII) -- matches
  // PokeAPI's past_values entry (power 70 before the scarlet-violet
  // boundary) and our seeded gen8=70/gen9=95 exactly. Any future find
  // here needs the same citation treatment before this list can grow.
  {
    const SV_ADJUDICATED = new Map([
      [
        "mist-ball",
        {
          id: 296,
          field: "power",
          before: 70,
          after: 95,
          source: "https://bulbapedia.bulbagarden.net/wiki/Mist_Ball_(move)",
          quote: "Furthermore, Mist Ball's base power was increased to 95."
        }
      ]
    ]);
    const moveCacheFiles = existsSync(CACHE_DIR) ? readdirSync(CACHE_DIR).filter((f) => /^move-\d+\.json$/.test(f)) : [];
    const svTagged = [];
    for (const file of moveCacheFiles) {
      let move;
      try {
        move = JSON.parse(readFileSync(join(CACHE_DIR, file), "utf8"));
      } catch {
        continue;
      }
      for (const pv of move.past_values ?? []) {
        if (pv.version_group?.name === "scarlet-violet") svTagged.push(move.name);
      }
    }
    const unadjudicatedSv = svTagged.filter((name) => !SV_ADJUDICATED.has(name));
    if (unadjudicatedSv.length === 0) {
      report.push(
        `PASS scarlet-violet past_values audit: ${svTagged.length} pre-existing move(s) tagged (${svTagged.join(", ") || "none"}), all cited`
      );
    } else {
      report.push(
        `FAIL scarlet-violet past_values audit: unadjudicated move(s) with no Bulbapedia citation: ${unadjudicatedSv.join(", ")}`
      );
      failures.push("scarlet-violet past_values audit");
    }

    // Named, citation-backed hard assertion for the one enumerated move.
    const gen8Moves = JSON.parse(readFileSync(join(MOVES_DIR, "gen8.json"), "utf8"));
    const gen9MovesFile = join(MOVES_DIR, "gen9.json");
    if (existsSync(gen9MovesFile)) {
      const gen9Moves = JSON.parse(readFileSync(gen9MovesFile, "utf8"));
      for (const [name, adj] of SV_ADJUDICATED) {
        const before = gen8Moves.find((m) => m.name === name);
        const after = gen9Moves.find((m) => m.name === name);
        const ok = before?.[adj.field] === adj.before && after?.[adj.field] === adj.after;
        const label = `${name} ${adj.field}: gen8=${before?.[adj.field]} (want ${adj.before}) gen9=${after?.[adj.field]} (want ${adj.after}) -- ${adj.source}`;
        if (ok) {
          report.push(`PASS scarlet-violet-cited ${label}`);
        } else {
          report.push(`FAIL scarlet-violet-cited ${label}`);
          failures.push(`scarlet-violet-cited ${name}`);
        }
      }
    }
  }

  if (OFFLINE) {
    console.log("SKIPPED (offline): fetching Pokemon Showdown data/moves.ts + mods/*/moves.ts");
    report.push("SKIPPED (offline): per-move cross-check against Pokemon Showdown data (gens 1-3)");
    report.push("SKIPPED (offline): live PokeAPI /generation/{gen} move-cap check (gens 4,5,6,7,8)");
  } else {
    console.log("Live PokeAPI move-cap checks ...");
    for (const gen of Object.keys(GEN_MOVE_RANGE).map(Number)) {
      await verifyMoveCapLive(gen, report, failures);
    }

    console.log("Fetching current (latest-gen) moves.ts ...");
    const currentText = await fetchText(`${RAW_BASE}/moves.ts`);
    if (!currentText) throw new Error("failed to fetch data/moves.ts");
    const currentEntries = parseEntries(currentText);

    const modTexts = {};
    for (const gen of CHAIN) {
      console.log(`Fetching mods/${gen}/moves.ts ...`);
      modTexts[gen] = await fetchText(`${RAW_BASE}/mods/${gen}/moves.ts`);
      if (modTexts[gen] === null) console.log(`  (no moves.ts for ${gen} in this checkout -- skipping)`);
    }

    const resolved = new Map(); // num -> { basePower, accuracy, pp, type, category }
    const keyToNum = new Map();

    for (const [key, body] of currentEntries) {
      const num = extractNum(body);
      if (num === undefined || num < 1) continue;
      keyToNum.set(key, num);
      if (!resolved.has(num)) resolved.set(num, extractFields(body));
    }

    function applyMod(genName) {
      const text = modTexts[genName];
      if (!text) return;
      const entries = parseEntries(text);
      for (const [key, body] of entries) {
        const num = keyToNum.get(key);
        if (num === undefined) continue;
        const current = resolved.get(num) ?? {};
        const fields = extractFields(body);
        resolved.set(num, {
          basePower: fields.basePower ?? current.basePower,
          accuracy: fields.accuracy ?? current.accuracy,
          pp: fields.pp ?? current.pp,
          type: fields.type ?? current.type,
          category: fields.category ?? current.category
        });
      }
    }

    function cloneSnapshot() {
      const copy = new Map();
      for (const [num, v] of resolved) copy.set(num, { ...v });
      return copy;
    }

    const snapshots = {};
    // M15-A2: gen 9 is the Showdown HEAD layer (no mods/gen9/moves.ts
    // exists upstream, same fact seed-gen-data.mjs already established
    // for pokedex.ts -- see that script's snapshots.gen9 comment). The
    // resolved map is exactly `currentEntries`'s state before any CHAIN
    // mod is applied, so it's captured here, before the loop below runs
    // any `applyMod` call.
    snapshots[9] = cloneSnapshot();
    for (const genName of CHAIN) {
      applyMod(genName);
      if (genName === "gen8") snapshots[8] = cloneSnapshot();
      if (genName === "gen7") snapshots[7] = cloneSnapshot();
      if (genName === "gen6") snapshots[6] = cloneSnapshot();
      if (genName === "gen5") snapshots[5] = cloneSnapshot();
      if (genName === "gen4") snapshots[4] = cloneSnapshot();
      if (genName === "gen3") snapshots[3] = cloneSnapshot();
      if (genName === "gen2") snapshots[2] = cloneSnapshot();
      if (genName === "gen1") snapshots[1] = cloneSnapshot();
    }

    for (const g of CHECK_GENS) {
      const ours = JSON.parse(readFileSync(join(MOVES_DIR, `gen${g}.json`), "utf8"));
      const oursById = new Map(ours.map((m) => [m.id, m]));
      if (ours.length !== GEN_MAX_MOVE_ID[g]) {
        failures.push(`gen${g}.json has ${ours.length} entries, expected ${GEN_MAX_MOVE_ID[g]}`);
      }

      for (let id = 1; id <= GEN_MAX_MOVE_ID[g]; id++) {
        const ourMove = oursById.get(id);
        const sd = snapshots[g].get(id);
        if (!ourMove) {
          failures.push(`gen${g}: our data missing move id ${id}`);
          continue;
        }
        if (!sd) {
          // No Showdown move with this num -- can't cross-check, skip.
          continue;
        }

        const sdPower = toOurPower(sd.basePower);
        const sdAccuracy = toOurAccuracy(sd.accuracy);
        const sdType = sd.type;
        const sdPP = sd.pp;
        const sdCategory = sd.category;

        const rawDiffs = [];
        if (sdType !== undefined && sdType !== ourMove.type) {
          rawDiffs.push({ field: "type", text: `type ours=${ourMove.type} showdown=${sdType}` });
        }
        if (sdPower !== undefined && sdPower !== ourMove.power) {
          rawDiffs.push({ field: "power", text: `power ours=${ourMove.power} showdown=${sdPower}` });
        }
        if (sdAccuracy !== undefined && sdAccuracy !== ourMove.accuracy) {
          rawDiffs.push({ field: "accuracy", text: `accuracy ours=${ourMove.accuracy} showdown=${sdAccuracy}` });
        }
        if (sdPP !== undefined && sdPP !== ourMove.pp) {
          rawDiffs.push({ field: "pp", text: `pp ours=${ourMove.pp} showdown=${sdPP}` });
        }
        // Gen IV is where the physical/special split becomes a REAL
        // per-move property instead of being derived from type (see
        // gen1-3's categoryGapCount handling below, which explicitly
        // does NOT do this check because it's a known representation
        // gap for those generations). For gen4 the comparison is
        // meaningful and a genuine mismatch is a real dispute, not a
        // gap -- cross-checked live: all 467 gen4 moves agree between
        // PokeAPI's current damage_class and Showdown's gen4-mod
        // category (2026-08-30), so this is expected to always pass;
        // any future failure here is a real fact to adjudicate via
        // move-overrides.json or ADJUDICATED_SKIP, not silently ignore.
        if (g >= 4 && sdCategory !== undefined && sdCategory !== ourMove.damageClass) {
          rawDiffs.push({ field: "damageClass", text: `damageClass ours=${ourMove.damageClass} showdown=${sdCategory}` });
        }

        // ADJUDICATED: some disputes are settled in favor of OUR data --
        // Showdown's cross-check value is itself the artifact (a data-file
        // representation quirk, not a real historical fact). These are
        // skipped from failure and printed as a NOTE instead. See
        // docs/DATA-SOURCES.md, "Adjudicated move-data disputes".
        const diffs = [];
        for (const d of rawDiffs) {
          const adjudication = ADJUDICATED_SKIP.find(
            (a) => a.name === ourMove.name && a.field === d.field && a.gens.includes(g)
          );
          if (adjudication) {
            adjudicatedNotes.push(`  NOTE gen${g} ${ourMove.name.padEnd(16)} ${d.text} -- ${adjudication.reason}`);
          } else {
            diffs.push(d.text);
          }
        }
        // NOTE: category is intentionally NOT cross-checked against
        // Showdown's `category` field. Investigation (see script header
        // comment) showed Showdown's data/moves.ts + mods/genN/moves.ts
        // never override `category` for the type-driven gen1-3 physical/
        // special split (e.g. fire-punch, gust, razor-leaf, bite, ...);
        // the field always holds the CURRENT (post-gen4, move-based)
        // category. Showdown's battle engine applies the real gen1-3
        // type-derived split in code elsewhere, not in this data file.
        // Comparing our damageClass to this field produces ~130 false
        // "disagreements" that are a representation gap in the source,
        // not real data disputes -- so damageClass is validated by
        // construction (it's mechanically derived from the resolved
        // type via the same rule as src/lib/gen-mechanics.ts) instead.
        // This representation gap is specific to gens 1-3; gen4's real
        // per-move category IS cross-checked above (as a genuine rawDiffs
        // entry, not this gap counter).
        if (g <= 3 && sdCategory !== undefined && sdCategory !== ourMove.damageClass) {
          categoryGapCount++;
        }

        // Is this move historically different from its current (gen-latest)
        // values, by our own data? Used only for the aggregate summary.
        const currentEntryBody = [...currentEntries.entries()].find(([k]) => keyToNum.get(k) === id);
        let historicallyChanged = false;
        if (currentEntryBody) {
          const cur = extractFields(currentEntryBody[1]);
          const curPower = toOurPower(cur.basePower);
          const curAccuracy = toOurAccuracy(cur.accuracy);
          historicallyChanged =
            cur.type !== ourMove.type ||
            curPower !== ourMove.power ||
            curAccuracy !== ourMove.accuracy ||
            cur.pp !== ourMove.pp ||
            cur.category !== ourMove.damageClass;
        }

        if (diffs.length > 0) {
          const line = `FAIL gen${g} ${ourMove.name.padEnd(16)} ${diffs.join(", ")}`;
          report.push(line);
          failures.push(line);
          disputes.push({ gen: g, name: ourMove.name, diffs });
        } else if (historicallyChanged) {
          changedChecked++;
        } else {
          unchangedPass++;
        }
      }
    }
  }

  // Known hard assertions (verified against seeded data before writing
  // these -- see report).
  const hard = [
    { gen: 1, name: "blizzard", field: "accuracy", expect: 90 },
    { gen: 2, name: "blizzard", field: "accuracy", expect: 70 },
    { gen: 1, name: "wing-attack", field: "power", expect: 35 },
    { gen: 2, name: "wing-attack", field: "power", expect: 60 },
    { gen: 1, name: "bite", field: "type", expect: "normal" },
    { gen: 1, name: "karate-chop", field: "type", expect: "normal" },
    { gen: 2, name: "karate-chop", field: "type", expect: "fighting" },
    { gen: 1, name: "charm", field: "type", expect: undefined }, // doesn't exist yet
    { gen: 2, name: "charm", field: "type", expect: "normal" },
    { gen: 3, name: "charm", field: "type", expect: "normal" },
    { gen: 1, name: "thunder", field: "accuracy", expect: 70 },
    { gen: 1, name: "rock-throw", field: "accuracy", expect: 65 },
    { gen: 2, name: "rock-throw", field: "accuracy", expect: 90 },
    { gen: 1, name: "dig", field: "power", expect: 100 },
    { gen: 2, name: "dig", field: "power", expect: 60 },
    { gen: 3, name: "dig", field: "power", expect: 60 },

    // ADJUDICATED (Bulbapedia-settled via move-overrides.json -- see
    // docs/DATA-SOURCES.md "Adjudicated move-data disputes"). These
    // pin down the override values explicitly so a regression in
    // move-overrides.json or its application fails loudly here instead
    // of only surfacing as a generic Showdown cross-check diff.
    { gen: 1, name: "rest", field: "pp", expect: 10 },
    { gen: 3, name: "rest", field: "pp", expect: 10 },
    { gen: 1, name: "soft-boiled", field: "pp", expect: 10 },
    { gen: 2, name: "milk-drink", field: "pp", expect: 10 },
    { gen: 3, name: "slack-off", field: "pp", expect: 10 },
    { gen: 1, name: "struggle", field: "pp", expect: 10 },
    { gen: 2, name: "struggle", field: "pp", expect: 1 },
    { gen: 1, name: "struggle", field: "accuracy", expect: 100 },
    { gen: 1, name: "mimic", field: "accuracy", expect: 100 },
    { gen: 3, name: "mimic", field: "accuracy", expect: null },
    { gen: 2, name: "bide", field: "accuracy", expect: 100 },
    { gen: 2, name: "mind-reader", field: "pp", expect: 5 },
    { gen: 2, name: "mind-reader", field: "accuracy", expect: 100 },
    { gen: 2, name: "nightmare", field: "accuracy", expect: null },
    { gen: 2, name: "foresight", field: "accuracy", expect: 100 },
    { gen: 2, name: "lock-on", field: "accuracy", expect: 100 },
    { gen: 2, name: "pain-split", field: "accuracy", expect: 100 },
    { gen: 3, name: "pain-split", field: "accuracy", expect: null },
    { gen: 3, name: "odor-sleuth", field: "accuracy", expect: 100 },
    { gen: 3, name: "memento", field: "accuracy", expect: null },
    { gen: 3, name: "luster-purge", field: "power", expect: 70 },
    { gen: 3, name: "mist-ball", field: "power", expect: 70 },
    { gen: 2, name: "hidden-power", field: "power", expect: null },
    { gen: 3, name: "hidden-power", field: "power", expect: null },
    { gen: 1, name: "bide", field: "type", expect: "normal" },
    { gen: 2, name: "curse", field: "type", expect: "unknown" },
    { gen: 3, name: "curse", field: "type", expect: "unknown" },
    { gen: 3, name: "nature-power", field: "accuracy", expect: null },

    // --- Gen IV (Milestone 9b part 2) ---
    // GEN_MAX_MOVE_ID[4] = 467 is asserted structurally above (ours.length
    // check against GEN_MAX_MOVE_ID[g]) and live in seed-moves.mjs's
    // verifyMoveCap(gen); confirmed live against PokeAPI /generation/4
    // 2026-08-30: exactly 113 moves introduced, ids 355-467, contiguous.

    // THE DANGEROUS ONE: Curse must stay typeless ('unknown') through
    // gen4, matching gen2/gen3 -- it does NOT become Ghost until Gen V.
    // Bulbapedia (https://bulbapedia.bulbagarden.net/wiki/Curse_(move)),
    // checked live 2026-08-30, prose directly under the infobox: "Prior
    // to Generation V, it was a ??? move, and the only move of that
    // type." Independently corroborated by PokeAPI's past_values (its
    // one entry marks the Black/White, i.e. Gen V, boundary with old
    // value 'unknown') and by Showdown's mods/gen4/moves.ts, which
    // explicitly sets `type: "???"`. A prior hand-off draft misread the
    // infobox's tooltip-free `type=Ghost` row as meaning "Ghost since
    // Gen IV" -- the real historical fact lives in prose, not a
    // tooltip, on this move's page. Getting this wrong would render
    // Curse as a typeless move in the UI for every Gen IV game.
    { gen: 4, name: "curse", field: "type", expect: "unknown" },
    { gen: 4, name: "curse", field: "damageClass", expect: "status" },

    // The headline Gen IV mechanic: physical/special is per-move, not
    // per-type, from here on. Bite is Dark-type; SPECIAL_TYPES (the
    // gen1-3 type-derived rule) classifies Dark as special, so gen3
    // Bite is (wrongly, but historically-accurately-for-gen3) special.
    // Its real, per-move category has always been Physical --
    // Bulbapedia https://bulbapedia.bulbagarden.net/wiki/Bite_(move)
    // infobox: damagecategory=Physical, no tooltip (constant across all
    // generations it's ever been a real per-move category). This is
    // exactly the flip the M9 handoff calls out as the case to prove.
    { gen: 3, name: "bite", field: "damageClass", expect: "special" },
    { gen: 4, name: "bite", field: "damageClass", expect: "physical" },
    // A second, independent instance of the same flip (Dark-type moves
    // that are really Physical): Crunch and Pursuit, both introduced
    // before Gen IV existed as ids but sharing the same dark/physical
    // mismatch shape confirmed against Bulbapedia's infobox
    // damagecategory=Physical rows.
    { gen: 4, name: "crunch", field: "damageClass", expect: "physical" },
    { gen: 4, name: "pursuit", field: "damageClass", expect: "physical" },

    // ADJUDICATED (Bulbapedia-settled via move-overrides.json, extended
    // to Gen IV -- see docs/DATA-SOURCES.md "Adjudicated move-data
    // disputes"). Gen IX PP nerfs that PokeAPI backfills over all of
    // history (no past_values entry recording the nerf) leak into gen4
    // exactly as they already leaked into gens 1-3.
    { gen: 4, name: "rest", field: "pp", expect: 10 },
    { gen: 4, name: "soft-boiled", field: "pp", expect: 10 },
    { gen: 4, name: "milk-drink", field: "pp", expect: 10 },
    { gen: 4, name: "slack-off", field: "pp", expect: 10 },
    { gen: 4, name: "luster-purge", field: "power", expect: 70 },
    { gen: 4, name: "hidden-power", field: "power", expect: null },
    { gen: 4, name: "mind-reader", field: "pp", expect: 5 },
    // Mind Reader's PP fact extends to gen4 (basepp=5, no tooltip --
    // always 5) but its ACCURACY fact does NOT: Bulbapedia's accuracy
    // tooltip reads "100 in Generations II-III" and terminates there,
    // so gen4 must resolve to null (always-hit) via the ordinary
    // past_values/current path, same as the other terminated-at-gen3
    // accuracy facts below. Getting this backwards (extending the
    // accuracy override too) is exactly the trap the handoff called out.
    { gen: 4, name: "mind-reader", field: "accuracy", expect: null },
    { gen: 4, name: "struggle", field: "accuracy", expect: null },
    { gen: 4, name: "mimic", field: "accuracy", expect: null },
    { gen: 4, name: "bide", field: "accuracy", expect: null },
    // Nightmare and Memento's accuracy facts flip the OTHER way at gen4
    // (they were always-hit '—' in gens 2-3/3 and gain a real 100
    // accuracy stat starting gen4) -- Bulbapedia tooltips read "— in
    // Generations II and III" / "— in Generation III" respectively,
    // meaning gen4 is outside the always-hit window and resolves
    // naturally (no override needed) to the current value of 100.
    { gen: 4, name: "nightmare", field: "accuracy", expect: 100 },
    { gen: 4, name: "memento", field: "accuracy", expect: 100 },
    // These stay always-hit ('—'/null) from gen4 onward too -- their
    // Bulbapedia tooltips name only Gens II-III (or III) as the window
    // where they had a real 100 accuracy stat, with no "from gen4"
    // reversal like Nightmare/Memento above.
    { gen: 4, name: "foresight", field: "accuracy", expect: null },
    { gen: 4, name: "lock-on", field: "accuracy", expect: null },
    { gen: 4, name: "pain-split", field: "accuracy", expect: null },
    { gen: 4, name: "odor-sleuth", field: "accuracy", expect: null },

    // NEWLY ADJUDICATED for Gen IV (found via the gen4 Showdown
    // cross-check while implementing this milestone; not previously
    // documented because these moves don't exist before gen4).
    // Recover: same "PokeAPI backfills the Gen IX nerf" pattern as
    // Rest et al., but with an EXTRA historical step PokeAPI does
    // record (Gen I-III: 20 PP -> Gen IV-VIII: 10 PP -> Gen IX: 5 PP).
    // Bulbapedia https://bulbapedia.bulbagarden.net/wiki/Recover_(move)
    // basepp={{tt|5|20 in Generations I-III; 10 in Generations IV-VIII}}.
    { gen: 4, name: "recover", field: "pp", expect: 10 },
    // Roost (debuts gen4): Bulbapedia basepp={{tt|5|10 prior to
    // Generation IX}} -- PokeAPI has no past_values entry at all, so
    // its current (post-Gen-IX-nerf) value of 5 leaks across all of
    // Roost's history.
    { gen: 4, name: "roost", field: "pp", expect: 10 },
    // Me First / Punishment (both debut gen4): both have infobox
    // power=— with NO historical tooltip -- neither move has ever had a
    // fixed base power (Me First copies 1.5x the target's move's power;
    // Punishment scales off the target's stat boosts). PokeAPI's
    // past_values stores a nominal/representative sentinel at the
    // Black/White boundary (0 and 60 respectively) that is not a real
    // historical base-power value -- the same class of artifact as
    // Hidden Power's misleading '1' sentinel, just going the other
    // direction (a nonzero-looking number instead of a suspiciously low
    // one). Showdown's own gen4-snapshot resolution independently
    // agrees both are null.
    { gen: 4, name: "me-first", field: "power", expect: null },
    { gen: 4, name: "punishment", field: "power", expect: null },
    // Beat Up (debuts gen2, non-dispute controlled here for gen4):
    // Bulbapedia power={{tt|—|10 in Generations II-IV}} -- confirms our
    // seeded value of a real, fixed 10 power for gen4 (it only becomes
    // variable from Gen V onward) is correct as-is; no override needed.
    { gen: 4, name: "beat-up", field: "power", expect: 10 },

    // --- Gen V (M10 Task b) ---
    // Curse flips from typeless ("unknown") to Ghost exactly at gen5,
    // and it falls out AUTOMATICALLY from past_values -- no manual
    // override was needed (confirmed per the HANDOFF.md correction:
    // "Curse->ghost falls out of past_values automatically at gen 5").
    // PokeAPI's sole past_values entry for Curse marks the black-white
    // (gen5) version-group boundary storing the OLD value "unknown";
    // resolveField's rule (take the old value from the earliest entry
    // whose vg-gen is STRICTLY GREATER than g) means gen4 and below see
    // that old value, and gen5 (not strictly less than the boundary
    // gen) sees the move's current type, Ghost. Bulbapedia:
    // https://bulbapedia.bulbagarden.net/wiki/Curse_(move) prose: "Prior
    // to Generation V, it was a ??? move" -- i.e. FROM Generation V it
    // is Ghost.
    { gen: 4, name: "curse", field: "type", expect: "unknown" },
    { gen: 5, name: "curse", field: "type", expect: "ghost" },

    // Hidden Power's null-power override now spans gens 2-5 (extended
    // from 2-4 in M10 Task b, per the HANDOFF.md correction "there's
    // nothing to drop at M11" -- the override's upper end was always
    // meant to be gen5, the boundary where Hidden Power's power stops
    // varying by IV and becomes a real fixed 60).
    { gen: 5, name: "hidden-power", field: "power", expect: null },

    // Hidden abilities and TRs are the headline Gen V mechanics but
    // don't touch moves.json; the two facts above are the only Gen-V-
    // specific move disputes this milestone's brief calls out by name.
    // GEN_MAX_MOVE_ID[5] = 559 (92 new moves, ids 468-559) is asserted
    // structurally below (ours.length check) and live in
    // seed-moves.mjs's verifyMoveCap(5).

    // --- Gen VI (M11 Task b) ---
    // Fairy type joins at gen6; Charm/Moonlight/Sweet Kiss flip from
    // Normal to Fairy exactly at gen6, falling out of past_values
    // automatically (no manual override needed -- confirmed by running
    // the seeder and diffing gen5.json vs gen6.json directly, 2026-09-08,
    // matching the same "no hand-flip" pattern Curse's ghost flip used at
    // gen5). Bulbapedia's Generation VI article, "Alterations from
    // Generation V": these three moves are explicitly named as changing
    // from Normal to Fairy.
    { gen: 5, name: "charm", field: "type", expect: "normal" },
    { gen: 6, name: "charm", field: "type", expect: "fairy" },
    { gen: 5, name: "moonlight", field: "type", expect: "normal" },
    { gen: 6, name: "moonlight", field: "type", expect: "fairy" },
    { gen: 5, name: "sweet-kiss", field: "type", expect: "normal" },
    { gen: 6, name: "sweet-kiss", field: "type", expect: "fairy" },

    // Curse stays Ghost at gen6 (unchanged since its gen5 flip above).
    { gen: 6, name: "curse", field: "type", expect: "ghost" },

    // Hidden Power's null-power override (gens 2-5) does NOT extend to
    // gen6 -- it becomes a real, fixed base power of 60 starting
    // Generation VI (the IV-based variable-power mechanic ends at gen5).
    // Bulbapedia infobox: power={{tt|60|Varies in Generations II-V}} --
    // the tooltip terminates at V, meaning gen6 resolves to the plain
    // value 60 with no override, exactly like Curse's ghost flip above.
    { gen: 6, name: "hidden-power", field: "power", expect: 60 },

    // Knock Off's Gen VI buff (20 -> 65 power) is the headline Gen VI
    // move change -- Bulbapedia infobox: power={{tt|65|20 prior to
    // Generation VI}}. Falls out of past_values automatically (PokeAPI
    // records the black-white/x-y boundary), no override needed.
    { gen: 5, name: "knock-off", field: "power", expect: 20 },
    { gen: 6, name: "knock-off", field: "power", expect: 65 },

    // Water Shuriken (debuts gen6): ADJUDICATED via move-overrides.json
    // -- see that file's entry and scripts/verify-moves.mjs's
    // ADJUDICATED_SKIP-adjacent ordinary override mechanism (this one is
    // a genuine PokeAPI-vs-reality dispute settled the "normal" override
    // way, not an ADJUDICATED_SKIP-style Showdown-artifact dismissal).
    { gen: 6, name: "water-shuriken", field: "damageClass", expect: "physical" },

    // GEN_MAX_MOVE_ID[6] = 621 (62 new moves, ids 560-621) is asserted
    // structurally below (ours.length check) and live in
    // seed-moves.mjs's verifyMoveCap(6).

    // --- Gen VII (M12 Stage) ---
    // Curse and Hidden Power stay unchanged from their gen6 values above
    // (no further flip at gen7) -- named continuity checks, not just
    // novelty.
    { gen: 7, name: "curse", field: "type", expect: "ghost" },
    { gen: 7, name: "hidden-power", field: "power", expect: 60 },
    // Double Iron Bash (id 742, GEN_MAX_MOVE_ID[7]'s own upper boundary --
    // Melmetal's signature move, debuts gen7): Bulbapedia
    // https://bulbapedia.bulbagarden.net/wiki/Double_Iron_Bash_(move)
    // infobox: type Steel, category Physical, power 60, accuracy 100%,
    // PP 5 -- confirmed live, no historical-tooltip caveats (it's never
    // changed since its Gen VII debut).
    { gen: 7, name: "double-iron-bash", field: "type", expect: "steel" },
    { gen: 7, name: "double-iron-bash", field: "damageClass", expect: "physical" },
    { gen: 7, name: "double-iron-bash", field: "power", expect: 60 },
    { gen: 7, name: "double-iron-bash", field: "accuracy", expect: 100 },
    { gen: 7, name: "double-iron-bash", field: "pp", expect: 5 },

    // --- Gen VIII (Sword/Shield) ---
    // GEN_MAX_MOVE_ID[8] = 850 (108 move ids 743-850) is asserted
    // structurally above and live via verifyMoveCapLive(8). The first
    // slot is Max Guard; the final slot is the post-Crown-Tundra/PLA
    // Take Heart record retained in the generic Gen VIII snapshot and
    // filtered from the Sword/Shield usable move catalog by the curated
    // availability dataset.
    { gen: 8, name: "max-guard", field: "type", expect: "normal" },
    { gen: 8, name: "max-guard", field: "damageClass", expect: "status" },
    { gen: 8, name: "recover", field: "pp", expect: 10 },
    { gen: 8, name: "luster-purge", field: "power", expect: 70 },
    { gen: 8, name: "grassy-glide", field: "power", expect: 70 },
    { gen: 8, name: "wicked-blow", field: "power", expect: 80 },
    { gen: 8, name: "glacial-lance", field: "power", expect: 130 },
    { gen: 8, name: "take-heart", field: "type", expect: "psychic" },
    { gen: 8, name: "take-heart", field: "damageClass", expect: "status" }

    // GEN_MAX_MOVE_ID[7] = 742 (121 new moves, ids 622-742) is asserted
    // structurally below (ours.length check) and live above via
    // verifyMoveCapLive(7) / GEN_MOVE_RANGE[7].
  ];

  console.log("\nHard assertions:");
  let hardFail = 0;
  for (const h of hard) {
    const list = JSON.parse(readFileSync(join(MOVES_DIR, `gen${h.gen}.json`), "utf8"));
    const move = list.find((m) => m.name === h.name);
    const actual = move ? move[h.field] : undefined;
    const ok = actual === h.expect;
    console.log(
      `  ${ok ? "PASS" : "FAIL"} gen${h.gen} ${h.name}.${h.field} = ${actual} (expected ${h.expect})`
    );
    if (!ok) hardFail++;
  }

  console.log("\nPer-move disagreements:");
  if (report.length === 0) {
    console.log("  (none)");
  } else {
    console.log(report.join("\n"));
  }

  console.log("\nAdjudicated (Bulbapedia-settled, in favor of our data -- see docs/DATA-SOURCES.md):");
  if (adjudicatedNotes.length === 0) {
    console.log("  (none)");
  } else {
    console.log(adjudicatedNotes.join("\n"));
  }

  console.log("\nSummary:");
  console.log(`  moves with a historical difference from current, matching Showdown: ${changedChecked}`);
  console.log(`  moves unchanged from current, matching Showdown: ${unchangedPass}`);
  console.log(`  disagreements (genuine disputes): ${disputes.length}`);
  console.log(`  adjudicated (Showdown-side artifacts, skipped as PASS): ${adjudicatedNotes.length}`);
  console.log(
    `  category not cross-checked (Showdown data-file representation gap, see script header): ${categoryGapCount} moves`
  );
  console.log(`  hard-assertion failures: ${hardFail}`);

  const liveCapChecksRun = report.filter((l) => l.startsWith("PASS live-cap") || l.startsWith("FAIL live-cap")).length;
  console.log(`  live-cap checks (PokeAPI /generation/{gen}): ${liveCapChecksRun}`);
  console.log(`  known-seeder-bug warnings (disclosed, not papered over): ${warnings}`);

  const rosterValidation = validateRosterAndOverrideFiles();
  console.log("\nRoster/override structural checks (src/data/moves/rosters, src/data/moves/overrides):");
  console.log(rosterValidation.report.join("\n"));

  const m14bValidation = validateM14bPinnedCountsAndValues();
  console.log("\nBDSP/Legends: Arceus/LGPE pinned counts + named-value checks (M14-b):");
  console.log(m14bValidation.report.join("\n"));

  const zaValidation = validateZaMovesFile();
  console.log("\nLegends: Z-A real-time move dataset checks (M15-B2):");
  console.log(zaValidation.report.join("\n"));

  const zaLiveValidation = await validateZaMovesLiveCrossCheck();
  console.log("\nLegends: Z-A live independent re-parse cross-check (M15-B2 review F2):");
  console.log(zaLiveValidation.report.join("\n"));

  const zaRegistrationValidation = await validateZaGameRegistration();
  console.log("\nLegends: Z-A game-registration + real-time move resolution checks (M15-B4):");
  console.log(zaRegistrationValidation.report.join("\n"));

  const perMoveChecksRun = unchangedPass + changedChecked + disputes.length + warnings;
  const checksRun =
    hard.length +
    perMoveChecksRun +
    liveCapChecksRun +
    rosterValidation.report.length +
    m14bValidation.report.length +
    zaValidation.report.length +
    zaLiveValidation.report.length +
    zaRegistrationValidation.report.length;
  const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
  console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
  if (OFFLINE && checksRun === 0) {
    console.log("OFFLINE: no local checks for this gate — nothing verified");
  }

  const totalFailures =
    failures.length +
    hardFail +
    rosterValidation.failures +
    m14bValidation.failures +
    zaValidation.failures +
    zaLiveValidation.failures +
    zaRegistrationValidation.failures;
  if (totalFailures === 0) {
    console.log(`\nALL CHECKS PASSED${warnings ? ` (${warnings} WARN(S))` : ""}`);
    process.exit(0);
  } else {
    console.log(`\n${totalFailures} CHECK(S) FAILED`);
    if (disputes.length > 0) {
      console.log("\nGenuine source disputes needing Bulbapedia adjudication:");
      for (const d of disputes) {
        console.log(`  gen${d.gen} ${d.name}: ${d.diffs.join(", ")}`);
      }
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
