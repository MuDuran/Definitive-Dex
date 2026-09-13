// QA gate for the curated TM/HM rosters (src/data/tms/*.json).
//
// No network calls. Several independent checks, mirroring the structure
// of scripts/verify-moves.mjs and scripts/verify-dex.mjs:
//
//   1. Structural checks against the seeded JSON files themselves (all
//      10 version-group files): exactly 50 (Gen I-III) or 92 (Gen IV)
//      TMs numbered 1-N unique/contiguous, correct HM count per game
//      numbered contiguously from 1, `machine` label matches
//      kind+number, files sorted TMs-then-TRs-then-HMs ascending, no duplicate
//      machine labels, and every move name resolves against the
//      matching src/data/moves/gen{N}.json. A missing data file fails
//      that file's checks cleanly instead of throwing.
//
//   2. Cross-file identity for paired/shared-roster games: red-blue ===
//      yellow, gold-silver === crystal, diamond-pearl === platinum.
//      Generation III's TM list (TMs only) is identical across
//      ruby-sapphire / emerald / firered-leafgreen, but the HM roster
//      is NOT: FireRed/LeafGreen has only 7 HMs (HM01 Cut .. HM07
//      Waterfall) -- HM08 Dive is Ruby/Sapphire/Emerald-only (see
//      Bulbapedia "HM" -> "HMs by generation" -> "Generation III" ->
//      "Hoenn"/"Kanto", bulbapedia.bulbagarden.net -- FRLG has no body
//      of water deep enough to use Dive and never distributes it;
//      PokeAPI's raw /machine/ data reports a firered-leafgreen record
//      for HM08 anyway because Gen III's ROM item tables are shared
//      across the whole generation, which is why scripts/seed-tms.mjs
//      curates it out). So this section compares TMs-only across all
//      three Gen III files, and separately hard-asserts FRLG's HM
//      roster shape. Generation IV's TM list (TMs only) is identical
//      across all three files (diamond-pearl / platinum /
//      heartgold-soulsilver), and unlike Gen III's FRLG case, the HM
//      roster is ALSO identical except for exactly one slot: HM05 is
//      Defog in diamond-pearl/platinum and Whirlpool in
//      heartgold-soulsilver (Bulbapedia "HM" -> "HMs by generation" ->
//      "Generation IV" -> "Sinnoh" vs. "Johto and Kanto" -- "Defog lost
//      its HM status in Johto for the return of Whirlpool"). Verified
//      live against PokeAPI's /machine data during seeding: no phantom
//      records this time (unlike FRLG HM08 Dive), so no EXCLUDES entry
//      exists in seed-tms.mjs for Generation IV -- this file asserts
//      the split directly instead of curating it away.
//
//   3. Registry/data-file coverage: the set of `versionGroupName`
//      values declared in src/lib/games.ts's GAMES registry must be a
//      SUBSET of the set of JSON files present in src/data/tms/ (every
//      registered game must have a data file), but the reverse does
//      NOT hold -- a data file is allowed to exist for a version group
//      that isn't registered as a game yet, as long as it's on the
//      PENDING_VERSION_GROUPS allowlist below (e.g. the three
//      Generation IV files land in M9c before M9's final step
//      registers diamond/pearl/platinum/heartgold/soulsilver as GAMES
//      entries). An unregistered file NOT on that allowlist still fails
//      loudly -- this keeps the gate's original purpose (catch a typo'd
//      or orphaned data file) while tolerating the specific,
//      deliberate, temporary orphans this milestone produces. Once a
//      pending group is registered as a game, remove it from
//      PENDING_VERSION_GROUPS (its file is then covered by the
//      subset check like everything else).
//
//   4. A curated hard-assertion table (source #2) transcribed from
//      Bulbapedia -- independent of PokeAPI, which is what seeded these
//      files (see scripts/seed-tms.mjs):
//        "List_of_TMs" (per-generation sections, including
//        "Generation IV")
//        "HM" -> "HMs by generation" (per-generation, per-region
//        subsections)
//      both at bulbapedia.bulbagarden.net. (These replace the old
//      "List_of_TMs_and_HMs_(Generation_I|II|III)" page titles, which
//      404 as of 2026-08-30 -- the underlying facts are unchanged, only
//      the page titles moved; see docs/DATA-SOURCES.md.)
//
// Run with: node scripts/verify-tms.mjs

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchJsonCached } from "./lib/cache.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TMS_DIR = join(__dirname, "..", "src", "data", "tms");
const MOVES_DIR = join(__dirname, "..", "src", "data", "moves");
const GAMES_TS_PATH = join(__dirname, "..", "src", "lib", "games.ts");

// M14-c: this gate previously made no network calls at all (see the
// header comment above); it now optionally fetches pokemondb's BDSP TM
// table live as a second source to diff against the Bulbapedia-derived
// roster. --offline / VERIFY_OFFLINE skip that one live check, same
// convention every other verify:*'s live-HTTP check uses (e.g.
// scripts/verify-sprites.mjs).
const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";
let skipped = 0;

function tryLoadTms(file) {
  try {
    return JSON.parse(readFileSync(join(TMS_DIR, `${file}.json`), "utf8"));
  } catch (err) {
    return { __error: err.message };
  }
}

function loadMoves(gen) {
  return JSON.parse(readFileSync(join(MOVES_DIR, `gen${gen}.json`), "utf8"));
}

// M15-A3 review (F1): Generation IX's curated src/data/moves/gen9.json is
// owned by a concurrently-running task (M15-A2), not this one -- it has
// since landed in the working tree, so this now PREFERS loadMoves(9),
// same as every other generation, to validate names against the curated
// roster rather than PokeAPI's raw global move list. If that file is
// ever absent again (e.g. a fresh checkout mid-migration), this returns
// null rather than throwing -- the call site below turns that into a
// SKIPPED line instead of a crash, so `verify:offline`/`verify:all`
// never hard-fail on a missing file this gate doesn't own. This must
// NOT fall back to the PokeAPI /move cache: that fallback used to run
// ungated by --offline and threw on a cold cache, crashing this gate on
// any machine without a pre-warmed cache (fixed here).
function loadGen9MoveNames() {
  const path = join(MOVES_DIR, "gen9.json");
  if (!existsSync(path)) return null;
  return new Set(JSON.parse(readFileSync(path, "utf8")).map((m) => m.name));
}

// M15-B2: mirrors loadGen9MoveNames() above but for
// src/data/moves/legends-za.json's own real-time move dataset (this
// task's own file, not a concurrent task's) -- null only if this
// script somehow runs before that file exists.
function loadZaMoveNames() {
  const path = join(MOVES_DIR, "legends-za.json");
  if (!existsSync(path)) return null;
  return new Set(JSON.parse(readFileSync(path, "utf8")).moves.map((m) => m.name));
}

function loadZaMoves() {
  return JSON.parse(readFileSync(join(MOVES_DIR, "legends-za.json"), "utf8"));
}

// Mirrors seed-tms.mjs's TARGET_GROUPS {tm,hm,tr} shape.
//
// NOTE: this table is intentionally duplicated from seed-tms.mjs's
// TARGET_GROUPS rather than imported -- this script is meant to be an
// INDEPENDENT check on the seeded output (source #2), so it deliberately
// does not share the seeder's own expectation table. Keep the two in
// sync by hand; a mismatch between them is a real signal, not
// duplication to clean up.
const FILES = [
  { key: "red-blue", gen: 1, counts: { tm: 50, hm: 5, tr: 0 } },
  { key: "yellow", gen: 1, counts: { tm: 50, hm: 5, tr: 0 } },
  { key: "gold-silver", gen: 2, counts: { tm: 50, hm: 7, tr: 0 } },
  { key: "crystal", gen: 2, counts: { tm: 50, hm: 7, tr: 0 } },
  { key: "ruby-sapphire", gen: 3, counts: { tm: 50, hm: 8, tr: 0 } },
  { key: "emerald", gen: 3, counts: { tm: 50, hm: 8, tr: 0 } },
  { key: "firered-leafgreen", gen: 3, counts: { tm: 50, hm: 7, tr: 0 } },
  { key: "diamond-pearl", gen: 4, counts: { tm: 92, hm: 8, tr: 0 } },
  { key: "platinum", gen: 4, counts: { tm: 92, hm: 8, tr: 0 } },
  { key: "heartgold-soulsilver", gen: 4, counts: { tm: 92, hm: 8, tr: 0 } },
  { key: "black-white", gen: 5, counts: { tm: 95, hm: 6, tr: 0 } },
  { key: "black-2-white-2", gen: 5, counts: { tm: 95, hm: 6, tr: 0 } },
  { key: "x-y", gen: 6, counts: { tm: 100, hm: 5, tr: 0 } },
  { key: "omega-ruby-alpha-sapphire", gen: 6, counts: { tm: 100, hm: 7, tr: 0 } },
  // M12 Stage: Generation VII is the first generation with hm:0 -- Sun/
  // Moon and Ultra Sun/Ultra Moon have no HMs at all (replaced by the
  // Ride Pager system), and Let's Go Pikachu/Let's Go Eevee has neither
  // HMs nor abilities/held items (see verify-capabilities.mjs, out of
  // scope here). The structural loop below (counts.hm === hms.length,
  // and the 1..hmCount contiguity loop, which is a no-op body when
  // hmCount is 0) already tolerates hm:0 without any special-casing --
  // confirmed by reading the loop rather than assuming.
  { key: "sun-moon", gen: 7, counts: { tm: 100, hm: 0, tr: 0 } },
  { key: "ultra-sun-ultra-moon", gen: 7, counts: { tm: 100, hm: 0, tr: 0 } },
  { key: "lets-go-pikachu-lets-go-eevee", gen: 7, counts: { tm: 60, hm: 0, tr: 0 } },
  { key: "sword-shield", gen: 8, counts: { tm: 100, hm: 0, tr: 100 }, numberStart: 0 },
  // M14-c: Brilliant Diamond/Shining Pearl -- unlike Sword/Shield, BDSP
  // uses ordinary 1-based TM01..TM100 numbering (no TR mechanic, no
  // HMs -- the Pokétch's Hidden Moves app replaces them; the eight
  // former Diamond/Pearl HMs are TM93-TM100 instead). Bulbapedia-sourced
  // (PokeAPI's /machine has no usable BDSP records -- see
  // scripts/seed-tms.mjs's header comment).
  { key: "brilliant-diamond-shining-pearl", gen: 8, counts: { tm: 100, hm: 0, tr: 0 } },
  // M15-A3: Scarlet/Violet, post-Indigo-Disk. 229 TMs, 0 HMs, 0 TRs --
  // Bulbapedia "TM" -> "HMs by generation" documents Generation IX as
  // having no HM mechanic (Ride Pokemon replace them, same as Gen VII+)
  // and PokeAPI's three source version groups (scarlet-violet,
  // the-teal-mask, the-indigo-disk) carry zero "tr##"-shaped item names
  // between them. gen:9 here is a LABEL for this table's own per-file
  // move-resolution lookup below, resolved against src/data/moves/gen9.json
  // (M15-A2's file, now present) via loadGen9MoveNames() -- see that
  // function's header comment for the SKIPPED fallback if it's ever
  // absent again.
  { key: "scarlet-violet", gen: 9, counts: { tm: 229, hm: 0, tr: 0 } },
  // M15-B2: Legends: Z-A. 160 TMs, 0 HMs, 0 TRs -- Bulbapedia's Z-A page
  // has no HM/TR mention anywhere (the M15-B0 spike's capability sweep
  // found none, and the dedicated TM list page's own header only ever
  // says "TM"), matching the Ride-Pokemon-replaces-HMs pattern every
  // Gen VII+ game already uses. `gen: "za"` is a sentinel (not a real
  // Generation number) telling the move-resolution lookup below to
  // check each TM's move against src/data/moves/legends-za.json's own
  // move set instead of a src/data/moves/gen{N}.json file -- Z-A's TM
  // roster includes moves this project's curated per-gen move files
  // don't carry under the same name (none currently, but the mechanism
  // exists so a future PokeAPI move added to Z-A doesn't have to be
  // Gen9-move-file-shaped to pass this check).
  { key: "legends-za", gen: "za", counts: { tm: 160, hm: 0, tr: 0 } }
];

let failures = 0;
const report = [];

function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

// ---------------------------------------------------------------------
// 1. Structural checks (all 7 files)
// ---------------------------------------------------------------------

const dataByKey = new Map();
const movesByGen = new Map();

for (const { key, gen, counts, numberStart = 1 } of FILES) {
  const loaded = tryLoadTms(key);
  if (loaded && loaded.__error) {
    check(`${key} loads as valid JSON`, false, loaded.__error);
    dataByKey.set(key, null);
    continue;
  }
  const data = loaded;
  dataByKey.set(key, data);
  if (!movesByGen.has(gen)) {
    // gen 9's curated move file is owned by a concurrent task (M15-A2);
    // null here means it's absent -- see loadGen9MoveNames's header
    // comment and the SKIPPED handling at the move-check call site below.
    // gen "za" (M15-B2 sentinel, see the FILES table comment) resolves
    // against src/data/moves/legends-za.json's own move set instead.
    if (gen === "za") {
      movesByGen.set(gen, loadZaMoveNames());
    } else {
      movesByGen.set(gen, gen === 9 ? loadGen9MoveNames() : new Set(loadMoves(gen).map((m) => m.name)));
    }
  }

  const { tm: tmCount, hm: hmCount, tr: trCount } = counts;
  const tms = data.filter((e) => e.kind === "tm");
  const hms = data.filter((e) => e.kind === "hm");
  const trs = data.filter((e) => e.kind === "tr");

  check(
    `${key} total entries == tms(${tmCount}) + hms(${hmCount}) + trs(${trCount})`,
    data.length === tmCount + hmCount + trCount,
    `got ${data.length}`
  );
  check(`${key} exactly ${tmCount} TMs`, tms.length === tmCount, `got ${tms.length}`);
  check(`${key} exactly ${hmCount} HMs`, hms.length === hmCount, `got ${hms.length}`);
  check(`${key} exactly ${trCount} TRs`, trs.length === trCount, `got ${trs.length}`);

  // TM numbers 1..tmCount unique/contiguous.
  const tmNumbers = new Set(tms.map((e) => e.number));
  let tmContiguous = tmNumbers.size === tms.length;
  for (let n = numberStart; n < numberStart + tmCount; n++) if (!tmNumbers.has(n)) tmContiguous = false;
  check(`${key} TM numbers ${numberStart}..${numberStart + tmCount - 1} unique/contiguous`, tmContiguous);

  // HM numbers 1..hmCount unique/contiguous.
  const hmNumbers = new Set(hms.map((e) => e.number));
  let hmContiguous = hmNumbers.size === hms.length;
  for (let n = numberStart; n < numberStart + hmCount; n++) if (!hmNumbers.has(n)) hmContiguous = false;
  check(`${key} HM numbers ${numberStart}..${numberStart + hmCount - 1} unique/contiguous`, hmContiguous);

  // TR numbers use the same zero-based convention as Sword/Shield's
  // in-game TR00-TR99 labels; earlier version groups have trCount=0.
  const trNumbers = new Set(trs.map((e) => e.number));
  let trContiguous = trNumbers.size === trs.length;
  for (let n = numberStart; n < numberStart + trCount; n++) if (!trNumbers.has(n)) trContiguous = false;
  check(`${key} TR numbers ${numberStart}..${numberStart + trCount - 1} unique/contiguous`, trContiguous);

  // machine label == kind + zero-padded number, width 2.
  //
  // M15-0 review (F1): a first attempt made this width "data-driven"
  // (>100 -> 3-digit) on the strength of Bulbapedia's "TM" article
  // claiming SV uses 3-digit numbers. Reverted -- the reviewer enumerated
  // all 2,372 cached PokeAPI /machine records and found the real slugs
  // seed-tms.mjs writes verbatim are tm01..tm99, tm100..tm229 for
  // scarlet-violet and tm01..tm160 for legends-za: WIDTH 2 throughout,
  // Bulbapedia's in-game-display claim notwithstanding (that 3-digit
  // wording describes the on-screen label rendering, not the machine
  // slug this project stores). The data-driven attempt would have
  // produced 99 mismatches once a real SV file lands. Any future
  // convention change is a seeder+verifier change together, at M15-A3
  // (scarlet-violet) / M15-B2 (legends-za), not a verifier-only guess.
  let labelsOk = true;
  const badLabels = [];
  for (const e of data) {
    const expected = `${e.kind}${String(e.number).padStart(2, "0")}`;
    if (e.machine !== expected) {
      labelsOk = false;
      badLabels.push(`${e.machine} (expected ${expected})`);
    }
  }
  check(`${key} machine label == kind + zero-padded number`, labelsOk, badLabels.join(", "));

  // Sorted TMs-then-TRs-then-HMs ascending.
  let sortedOk = true;
  const kindOrder = { tm: 0, tr: 1, hm: 2 };
  for (let i = 1; i < data.length; i++) {
    const prev = data[i - 1];
    const cur = data[i];
    const prevKey = kindOrder[prev.kind] ?? 99;
    const curKey = kindOrder[cur.kind] ?? 99;
    if (curKey < prevKey) sortedOk = false;
    if (curKey === prevKey && cur.number < prev.number) sortedOk = false;
  }
  check(`${key} sorted TMs-then-TRs-then-HMs ascending`, sortedOk);

  // No duplicate machine labels.
  const machineLabels = new Set(data.map((e) => e.machine));
  check(`${key} no duplicate machine labels`, machineLabels.size === data.length);

  // Move existence against the matching gen's move list. gen 9's file
  // (owned by a concurrent task) may be absent -- SKIP rather than
  // crash or silently pass in that case (F1 fix).
  const moveNames = movesByGen.get(gen);
  if (moveNames === null) {
    report.push(`SKIPPED (src/data/moves/gen${gen}.json not found): ${key} every move resolves in gen${gen} moves`);
    skipped++;
  } else {
    const missingMoves = data.filter((e) => !moveNames.has(e.move)).map((e) => `${e.machine}:${e.move}`);
    check(`${key} every move resolves in gen${gen} moves`, missingMoves.length === 0, missingMoves.join(", "));
  }
}

// ---------------------------------------------------------------------
// 2. Cross-file identity (paired/shared-roster games)
// ---------------------------------------------------------------------

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function tmsOnly(data) {
  return data ? data.filter((e) => e.kind === "tm") : null;
}

if (dataByKey.get("red-blue") && dataByKey.get("yellow")) {
  check("red-blue === yellow", deepEqual(dataByKey.get("red-blue"), dataByKey.get("yellow")));
}
if (dataByKey.get("gold-silver") && dataByKey.get("crystal")) {
  check("gold-silver === crystal", deepEqual(dataByKey.get("gold-silver"), dataByKey.get("crystal")));
}

// Generation III: TM lists are identical across all three files, but HM
// rosters are NOT (FRLG lacks HM08 Dive) -- so compare TMs only here.
if (dataByKey.get("ruby-sapphire") && dataByKey.get("emerald")) {
  check(
    "ruby-sapphire TMs === emerald TMs",
    deepEqual(tmsOnly(dataByKey.get("ruby-sapphire")), tmsOnly(dataByKey.get("emerald")))
  );
}
if (dataByKey.get("ruby-sapphire") && dataByKey.get("firered-leafgreen")) {
  check(
    "ruby-sapphire TMs === firered-leafgreen TMs",
    deepEqual(tmsOnly(dataByKey.get("ruby-sapphire")), tmsOnly(dataByKey.get("firered-leafgreen")))
  );
}
if (dataByKey.get("emerald") && dataByKey.get("firered-leafgreen")) {
  check(
    "emerald TMs === firered-leafgreen TMs",
    deepEqual(tmsOnly(dataByKey.get("emerald")), tmsOnly(dataByKey.get("firered-leafgreen")))
  );
}

// FRLG's HM roster is intentionally a strict subset of RS/Emerald's:
// exactly 7 HMs, HM01-HM07, no HM08.
const frlg = dataByKey.get("firered-leafgreen");
if (frlg) {
  const frlgHms = frlg.filter((e) => e.kind === "hm");
  check("firered-leafgreen has exactly 7 HMs", frlgHms.length === 7, `got ${frlgHms.length}`);
  check(
    "firered-leafgreen has no hm08",
    frlg.find((e) => e.machine === "hm08") === undefined
  );
}

// Generation IV: diamond-pearl and platinum share an IDENTICAL roster
// (TMs and all 8 HMs). heartgold-soulsilver's TM list is identical too,
// but its HM roster differs from diamond-pearl/platinum in exactly one
// slot: HM05 is Whirlpool instead of Defog (see header comment).
if (dataByKey.get("diamond-pearl") && dataByKey.get("platinum")) {
  check("diamond-pearl === platinum", deepEqual(dataByKey.get("diamond-pearl"), dataByKey.get("platinum")));
}
if (dataByKey.get("diamond-pearl") && dataByKey.get("heartgold-soulsilver")) {
  check(
    "diamond-pearl TMs === heartgold-soulsilver TMs",
    deepEqual(tmsOnly(dataByKey.get("diamond-pearl")), tmsOnly(dataByKey.get("heartgold-soulsilver")))
  );
}
if (dataByKey.get("platinum") && dataByKey.get("heartgold-soulsilver")) {
  check(
    "platinum TMs === heartgold-soulsilver TMs",
    deepEqual(tmsOnly(dataByKey.get("platinum")), tmsOnly(dataByKey.get("heartgold-soulsilver")))
  );
}

// The HM05 split, asserted directly rather than curated away: every HM
// slot except HM05 is identical between diamond-pearl and
// heartgold-soulsilver; HM05 itself is Defog in diamond-pearl/platinum
// and Whirlpool in heartgold-soulsilver.
const dpHms = dataByKey.get("diamond-pearl")?.filter((e) => e.kind === "hm");
const ptHms = dataByKey.get("platinum")?.filter((e) => e.kind === "hm");
const hgssHms = dataByKey.get("heartgold-soulsilver")?.filter((e) => e.kind === "hm");
if (dpHms && hgssHms) {
  check(
    "diamond-pearl HMs (excl. HM05) === heartgold-soulsilver HMs (excl. HM05)",
    deepEqual(
      dpHms.filter((e) => e.number !== 5),
      hgssHms.filter((e) => e.number !== 5)
    )
  );
  check("diamond-pearl HM05 is Defog", dpHms.find((e) => e.number === 5)?.move === "defog");
  check(
    "heartgold-soulsilver HM05 is Whirlpool",
    hgssHms.find((e) => e.number === 5)?.move === "whirlpool"
  );
}
if (ptHms) {
  check("platinum HM05 is Defog", ptHms.find((e) => e.number === 5)?.move === "defog");
}

// Generation V: black-white and black-2-white-2 share an IDENTICAL
// roster -- both TMs and all 6 HMs (Bulbapedia "HM" -> "HMs by
// generation" -> "Generation V": only the in-game *locations* differ
// between the two version groups, not the machine/move roster itself;
// unlike Gen IV's HM05 split, Gen V has no per-group slot difference).
if (dataByKey.get("black-white") && dataByKey.get("black-2-white-2")) {
  check(
    "black-white === black-2-white-2",
    deepEqual(dataByKey.get("black-white"), dataByKey.get("black-2-white-2"))
  );
}

// Generation VI: x-y and omega-ruby-alpha-sapphire share an IDENTICAL
// TM list EXCEPT for exactly one slot -- TM94 is Rock Smash in x-y and
// Secret Power in omega-ruby-alpha-sapphire (Bulbapedia "List_of_TMs"
// section "Generation VI": the table's TM94 row carries per-game
// superscripts {{sup/6|XY}}/{{sup/6|ORAS}} showing this split, even
// though the section's own intro blurb claims "consistent across all
// Generation 6 games" -- the same "imprecise blurb, precise per-cell
// footnote" shape as FRLG's HM08 case in Gen III. Verified live against
// PokeAPI's raw /machine data: every other TM01-100 slot matches
// byte-for-byte between the two groups; only tm94 differs. The two
// groups' HM rosters are NOT comparable at all -- x-y has 5 HMs
// (HM06/HM07 removed), omega-ruby-alpha-sapphire has 7 (HM06 Rock
// Smash, HM07 Dive restored) -- see the dedicated HM checks below.
const xy = dataByKey.get("x-y");
const oras = dataByKey.get("omega-ruby-alpha-sapphire");
if (xy && oras) {
  const xyTms = tmsOnly(xy);
  const orasTms = tmsOnly(oras);
  check(
    "x-y TMs (excl. TM94) === omega-ruby-alpha-sapphire TMs (excl. TM94)",
    deepEqual(
      xyTms.filter((e) => e.number !== 94),
      orasTms.filter((e) => e.number !== 94)
    )
  );
  check("x-y TM94 is Rock Smash", xyTms.find((e) => e.number === 94)?.move === "rock-smash");
  check(
    "omega-ruby-alpha-sapphire TM94 is Secret Power",
    orasTms.find((e) => e.number === 94)?.move === "secret-power"
  );
  check("x-y has exactly 5 HMs", xy.filter((e) => e.kind === "hm").length === 5);
  check(
    "omega-ruby-alpha-sapphire has exactly 7 HMs",
    oras.filter((e) => e.kind === "hm").length === 7
  );
  check(
    "x-y HMs (HM01-05) === omega-ruby-alpha-sapphire HMs (HM01-05)",
    deepEqual(
      xy.filter((e) => e.kind === "hm"),
      oras.filter((e) => e.kind === "hm" && e.number <= 5)
    )
  );
}

// Generation VII: sun-moon and ultra-sun-ultra-moon share an IDENTICAL
// roster (100 TMs, 0 HMs -- Bulbapedia "List_of_TMs" section
// "Generation VII" documents one shared table for all four games, no
// per-game footnotes this time, unlike Gen VI's TM94 split). Let's Go
// Pikachu/Let's Go Eevee is NOT a subset or a renumbering of that list --
// it has its own independent 60-move roster (Bulbapedia's LGPE-specific
// table on the same page) that shares 39 move names with sun-moon's
// pool but at different TM numbers throughout: verified empirically that
// zero of the 60 shared TM-number slots (TM01-TM60) carry the same move
// in both files.
if (dataByKey.get("sun-moon") && dataByKey.get("ultra-sun-ultra-moon")) {
  check(
    "sun-moon === ultra-sun-ultra-moon",
    deepEqual(dataByKey.get("sun-moon"), dataByKey.get("ultra-sun-ultra-moon"))
  );
}
const sm7 = dataByKey.get("sun-moon");
const lgpe = dataByKey.get("lets-go-pikachu-lets-go-eevee");
if (sm7 && lgpe) {
  let sameSlotCount = 0;
  for (let n = 1; n <= 60; n++) {
    const a = sm7.find((e) => e.kind === "tm" && e.number === n);
    const b = lgpe.find((e) => e.kind === "tm" && e.number === n);
    if (a && b && a.move === b.move) sameSlotCount++;
  }
  check(
    "lets-go-pikachu-lets-go-eevee shares no TM-number slot with sun-moon (independent numbering)",
    sameSlotCount === 0,
    `${sameSlotCount} matching slots`
  );
  check(
    "lets-go-pikachu-lets-go-eevee has exactly 0 HMs",
    lgpe.filter((e) => e.kind === "hm").length === 0
  );
  check("sun-moon has exactly 0 HMs", sm7.filter((e) => e.kind === "hm").length === 0);
}
const usum7 = dataByKey.get("ultra-sun-ultra-moon");
if (usum7) {
  check("ultra-sun-ultra-moon has exactly 0 HMs", usum7.filter((e) => e.kind === "hm").length === 0);
}

// ---------------------------------------------------------------------
// 3. Registry/data-file coverage
// ---------------------------------------------------------------------

// Version groups with a seeded data file but deliberately no GAMES
// registry entry yet. Empty as of M9c part 3: diamond/pearl/platinum/
// heartgold/soulsilver are now registered in games.ts (the Generation IV
// files that used to sit here as pending are covered by the ordinary
// subset check below like every other file). Kept as an allowlist
// rather than deleted so a future milestone that ships data ahead of its
// GAMES registration (the way M9c did) has a documented place to add its
// own temporary entries -- an orphan file is only tolerated here if it's
// on this explicit allowlist; anything else still fails loudly, so a
// genuine typo/stray data file (e.g. a misspelled version group name) is
// still caught. Remove an entry once its games are registered in
// games.ts. M12 flip (2026-09-08): sun-moon / ultra-sun-ultra-moon /
// lets-go-pikachu-lets-go-eevee are now registered in games.ts (Sun,
// Moon, Ultra Sun, Ultra Moon, Let's Go Pikachu, Let's Go Eevee), so the
// allowlist goes back to empty, same as it did after the M9-M11 flips.
// M14-c (2026-09-12): brilliant-diamond-shining-pearl's data file lands
// ahead of its GAMES registration (M14-e registers brilliant-diamond/
// shining-pearl) -- same staging pattern M9c used for Gen IV. Remove
// once those games are registered.
// M14-e: brilliant-diamond/shining-pearl are now registered in games.ts
// (versionGroupName "brilliant-diamond-shining-pearl"), so its TM file is
// no longer "pending" -- back to empty, as it was before M14-c staged the
// file ahead of registration.
// M15-A3: scarlet-violet's TM file lands ahead of its GAMES registration
// (Scarlet/Violet aren't registered as games yet -- see this task's
// brief, "staged, no game registered"). Same staging pattern M9c/M14-c
// used. Remove once Scarlet/Violet are registered in games.ts.
// M15-B2: legends-za's TM file lands the same way, ahead of its own
// GAMES registration (M15-B4). Remove once legends-za is registered.
// M15-A5: "scarlet-violet" is now registered (scarlet/violet games in
// games.ts) -- removed from this allowlist. "legends-za" stays pending
// until M15-B4 registers Legends: Z-A as a game.
// M15-B4: legends-za is now a registered game (src/lib/games.ts) -- its
// TM file is no longer pending, so it's removed from this allowlist.
// mega-dimension stays permanently empty (folded into legends-za's own
// roster, never a separate game -- see tms.ts's own comment) and is not
// listed here since it has no data file of its own to be "pending".
const PENDING_VERSION_GROUPS = new Set([]);

const gamesSource = readFileSync(GAMES_TS_PATH, "utf8");
const versionGroupNames = new Set(
  [...gamesSource.matchAll(/versionGroupName:\s*"([^"]+)"/g)].map((m) => m[1])
);
const tmsFileNames = new Set(
  readdirSync(TMS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length))
);

// Every REGISTERED game must have a data file -- this direction is never
// relaxed, with exactly one documented exception: "legends-arceus"
// (PLA_CAPS.hasTms: false, M14-e). PLA genuinely has no TM/HM/TR
// mechanic at all (see the dedicated check below, and src/lib/tms.ts's
// FILES_BY_VERSION_GROUP, which maps it to a permanent `[]` rather than
// importing a file) -- so a MISSING file here is the correct, intended
// state for it, not a bug. Every other registered game silently
// resolving `tmsForGame` to `undefined` at runtime is exactly the bug
// this check exists to catch.
//
// M14-e1 review (nit e): kept as a hand-maintained literal rather than
// re-deriving it from games.ts's PARSED capabilities.hasTms (the way
// scripts/verify-capabilities.mjs's own EXPECTED_NO_TMS allowlist does)
// -- deliberately, not by omission. verify-capabilities.mjs already
// parses capabilities out of games.ts and is the authority on "which
// games have hasTms: false"; duplicating that parsing logic here too
// would mean two independent implementations of the same regex-based
// extraction, which is more surface for the two to silently drift out of
// sync with each other, not less. Instead, this set stays a literal
// cross-referenced to that gate: if a future game registers with
// hasTms: false, scripts/verify-capabilities.mjs's EXPECTED_NO_TMS check
// forces that PR to touch capabilities.mjs already, and the reviewer
// checklist (mutation-test every new/extended gate) is exactly what
// catches a matching update being forgotten here. Cross-check: this set
// must always equal verify-capabilities.mjs's EXPECTED_NO_TMS.
const NO_TMS_FILE_EXPECTED = new Set(["legends-arceus"]);
const missingFiles = [...versionGroupNames].filter(
  (vg) => !tmsFileNames.has(vg) && !NO_TMS_FILE_EXPECTED.has(vg)
);
check(
  "every games.ts versionGroupName (other than NO_TMS_FILE_EXPECTED) has a src/data/tms file",
  missingFiles.length === 0,
  `missingFiles=${JSON.stringify(missingFiles)}`
);

// A data file with no matching registered game is tolerated ONLY when
// it's on PENDING_VERSION_GROUPS; anything else is an orphan/typo and
// still fails loudly.
const extraFiles = [...tmsFileNames].filter((f) => !versionGroupNames.has(f));
const unexpectedExtraFiles = extraFiles.filter((f) => !PENDING_VERSION_GROUPS.has(f));
check(
  "every src/data/tms file not yet in games.ts is on PENDING_VERSION_GROUPS",
  unexpectedExtraFiles.length === 0,
  `unexpectedExtraFiles=${JSON.stringify(unexpectedExtraFiles)} (tolerated pending=${JSON.stringify(extraFiles.filter((f) => PENDING_VERSION_GROUPS.has(f)))})`
);

// A pending allowlist entry that's already registered as a game is
// stale housekeeping, not a hard failure -- but flag it so it gets
// cleaned up promptly (WARN via console, doesn't affect exit code).
const stalePending = [...PENDING_VERSION_GROUPS].filter((vg) => versionGroupNames.has(vg));
if (stalePending.length > 0) {
  console.log(
    `WARN: PENDING_VERSION_GROUPS still lists ${JSON.stringify(stalePending)}, which is now registered in games.ts -- remove from the allowlist`
  );
}

// ---------------------------------------------------------------------
// 4. Hard assertions (Bulbapedia-transcribed, source #2)
// ---------------------------------------------------------------------

const HARD = [
  // Generation I (red-blue.json / yellow.json share one roster)
  { file: "red-blue", machine: "tm01", move: "mega-punch" },
  { file: "red-blue", machine: "tm05", move: "mega-kick" },
  { file: "red-blue", machine: "tm06", move: "toxic" },
  { file: "red-blue", machine: "tm11", move: "bubble-beam" },
  { file: "red-blue", machine: "tm17", move: "submission" },
  { file: "red-blue", machine: "tm20", move: "rage" },
  { file: "red-blue", machine: "tm24", move: "thunderbolt" },
  { file: "red-blue", machine: "tm27", move: "fissure" },
  { file: "red-blue", machine: "tm28", move: "dig" },
  { file: "red-blue", machine: "tm34", move: "bide" },
  { file: "red-blue", machine: "tm37", move: "egg-bomb" },
  { file: "red-blue", machine: "tm41", move: "soft-boiled" },
  { file: "red-blue", machine: "tm48", move: "rock-slide" },
  { file: "red-blue", machine: "tm50", move: "substitute" },
  { file: "red-blue", machine: "hm01", move: "cut" },
  { file: "red-blue", machine: "hm03", move: "surf" },
  { file: "red-blue", machine: "hm04", move: "strength" },
  { file: "red-blue", machine: "hm05", move: "flash" },

  // Generation II (gold-silver.json / crystal.json share one roster)
  { file: "gold-silver", machine: "tm02", move: "headbutt" },
  { file: "gold-silver", machine: "tm03", move: "curse" },
  { file: "gold-silver", machine: "tm07", move: "zap-cannon" },
  { file: "gold-silver", machine: "tm08", move: "rock-smash" },
  { file: "gold-silver", machine: "tm12", move: "sweet-scent" },
  { file: "gold-silver", machine: "tm21", move: "frustration" },
  { file: "gold-silver", machine: "tm25", move: "thunder" },
  { file: "gold-silver", machine: "tm27", move: "return" },
  { file: "gold-silver", machine: "tm35", move: "sleep-talk" },
  { file: "gold-silver", machine: "tm49", move: "fury-cutter" },
  { file: "gold-silver", machine: "hm05", move: "flash" },
  { file: "gold-silver", machine: "hm06", move: "whirlpool" },
  { file: "gold-silver", machine: "hm07", move: "waterfall" },

  // Generation III (ruby-sapphire.json's TM list shared with
  // emerald.json and firered-leafgreen.json; HM list is not -- see
  // FRLG-specific assertions above)
  { file: "ruby-sapphire", machine: "tm01", move: "focus-punch" },
  { file: "ruby-sapphire", machine: "tm03", move: "water-pulse" },
  { file: "ruby-sapphire", machine: "tm06", move: "toxic" },
  { file: "ruby-sapphire", machine: "tm26", move: "earthquake" },
  { file: "ruby-sapphire", machine: "tm29", move: "psychic" },
  { file: "ruby-sapphire", machine: "tm43", move: "secret-power" },
  { file: "ruby-sapphire", machine: "tm50", move: "overheat" },
  { file: "ruby-sapphire", machine: "hm02", move: "fly" },
  { file: "ruby-sapphire", machine: "hm08", move: "dive" },
  { file: "firered-leafgreen", machine: "hm02", move: "fly" },

  // Generation IV (diamond-pearl.json's TM list shared with
  // platinum.json and heartgold-soulsilver.json; HM list is shared
  // except HM05 -- see the dedicated HM05-split checks above).
  // Transcribed from Bulbapedia "List_of_TMs" section "Generation IV"
  // (TMs) and "HM" section "HMs by generation" -> "Generation IV" ->
  // "Sinnoh" / "Johto and Kanto" (HMs).
  { file: "diamond-pearl", machine: "tm01", move: "focus-punch" },
  { file: "diamond-pearl", machine: "tm10", move: "hidden-power" },
  { file: "diamond-pearl", machine: "tm26", move: "earthquake" },
  { file: "diamond-pearl", machine: "tm44", move: "rest" },
  { file: "diamond-pearl", machine: "tm50", move: "overheat" },
  { file: "diamond-pearl", machine: "tm76", move: "stealth-rock" },
  { file: "diamond-pearl", machine: "tm92", move: "trick-room" },
  { file: "diamond-pearl", machine: "hm01", move: "cut" },
  { file: "diamond-pearl", machine: "hm02", move: "fly" },
  { file: "diamond-pearl", machine: "hm03", move: "surf" },
  { file: "diamond-pearl", machine: "hm04", move: "strength" },
  { file: "diamond-pearl", machine: "hm05", move: "defog" },
  { file: "diamond-pearl", machine: "hm06", move: "rock-smash" },
  { file: "diamond-pearl", machine: "hm07", move: "waterfall" },
  { file: "diamond-pearl", machine: "hm08", move: "rock-climb" },
  { file: "platinum", machine: "tm01", move: "focus-punch" },
  { file: "platinum", machine: "tm92", move: "trick-room" },
  { file: "platinum", machine: "hm05", move: "defog" },
  { file: "platinum", machine: "hm08", move: "rock-climb" },
  { file: "heartgold-soulsilver", machine: "tm01", move: "focus-punch" },
  { file: "heartgold-soulsilver", machine: "tm92", move: "trick-room" },
  { file: "heartgold-soulsilver", machine: "hm01", move: "cut" },
  { file: "heartgold-soulsilver", machine: "hm02", move: "fly" },
  { file: "heartgold-soulsilver", machine: "hm03", move: "surf" },
  { file: "heartgold-soulsilver", machine: "hm04", move: "strength" },
  { file: "heartgold-soulsilver", machine: "hm05", move: "whirlpool" },
  { file: "heartgold-soulsilver", machine: "hm06", move: "rock-smash" },
  { file: "heartgold-soulsilver", machine: "hm07", move: "waterfall" },
  { file: "heartgold-soulsilver", machine: "hm08", move: "rock-climb" },

  // Generation V (black-white.json's roster shared byte-for-byte with
  // black-2-white-2.json -- see the deep-equal check above). Transcribed
  // from Bulbapedia "List_of_TMs" section "Generation V" (TMs) and "HM"
  // section "HMs by generation" -> "Generation V" (HMs).
  { file: "black-white", machine: "tm01", move: "hone-claws" },
  { file: "black-white", machine: "tm10", move: "hidden-power" },
  { file: "black-white", machine: "tm26", move: "earthquake" },
  { file: "black-white", machine: "tm44", move: "rest" },
  { file: "black-white", machine: "tm50", move: "overheat" },
  { file: "black-white", machine: "tm70", move: "flash" },
  { file: "black-white", machine: "tm95", move: "snarl" },
  { file: "black-white", machine: "hm01", move: "cut" },
  { file: "black-white", machine: "hm02", move: "fly" },
  { file: "black-white", machine: "hm03", move: "surf" },
  { file: "black-white", machine: "hm04", move: "strength" },
  { file: "black-white", machine: "hm05", move: "waterfall" },
  { file: "black-white", machine: "hm06", move: "dive" },
  { file: "black-2-white-2", machine: "tm01", move: "hone-claws" },
  { file: "black-2-white-2", machine: "tm95", move: "snarl" },
  { file: "black-2-white-2", machine: "hm06", move: "dive" },

  // Generation VI (x-y.json's roster shared with
  // omega-ruby-alpha-sapphire.json except TM94 -- see the dedicated
  // TM94-split checks above). Transcribed from Bulbapedia "List_of_TMs"
  // section "Generation VI" (TMs) and "HM" section "HMs by generation"
  // -> "Generation VI" -> "Kalos" / "Hoenn" (HMs).
  { file: "x-y", machine: "tm01", move: "hone-claws" },
  { file: "x-y", machine: "tm10", move: "hidden-power" },
  { file: "x-y", machine: "tm26", move: "earthquake" },
  { file: "x-y", machine: "tm44", move: "rest" },
  { file: "x-y", machine: "tm50", move: "overheat" },
  { file: "x-y", machine: "tm94", move: "rock-smash" },
  { file: "x-y", machine: "tm100", move: "confide" },
  { file: "x-y", machine: "hm01", move: "cut" },
  { file: "x-y", machine: "hm02", move: "fly" },
  { file: "x-y", machine: "hm03", move: "surf" },
  { file: "x-y", machine: "hm04", move: "strength" },
  { file: "x-y", machine: "hm05", move: "waterfall" },
  { file: "omega-ruby-alpha-sapphire", machine: "tm01", move: "hone-claws" },
  { file: "omega-ruby-alpha-sapphire", machine: "tm94", move: "secret-power" },
  { file: "omega-ruby-alpha-sapphire", machine: "tm100", move: "confide" },
  { file: "omega-ruby-alpha-sapphire", machine: "hm01", move: "cut" },
  { file: "omega-ruby-alpha-sapphire", machine: "hm02", move: "fly" },
  { file: "omega-ruby-alpha-sapphire", machine: "hm03", move: "surf" },
  { file: "omega-ruby-alpha-sapphire", machine: "hm04", move: "strength" },
  { file: "omega-ruby-alpha-sapphire", machine: "hm05", move: "waterfall" },
  { file: "omega-ruby-alpha-sapphire", machine: "hm06", move: "rock-smash" },
  { file: "omega-ruby-alpha-sapphire", machine: "hm07", move: "dive" },

  // Generation VII (sun-moon.json's roster shared byte-for-byte with
  // ultra-sun-ultra-moon.json -- see the deep-equal check above; no HMs
  // in either). Transcribed from Bulbapedia "List_of_TMs" section
  // "Generation VII", the Sun/Moon/Ultra Sun/Ultra Moon table.
  { file: "sun-moon", machine: "tm01", move: "work-up" },
  { file: "sun-moon", machine: "tm10", move: "hidden-power" },
  { file: "sun-moon", machine: "tm26", move: "earthquake" },
  { file: "sun-moon", machine: "tm44", move: "rest" },
  { file: "sun-moon", machine: "tm50", move: "overheat" },
  { file: "sun-moon", machine: "tm94", move: "surf" },
  { file: "sun-moon", machine: "tm100", move: "confide" },
  { file: "ultra-sun-ultra-moon", machine: "tm01", move: "work-up" },
  { file: "ultra-sun-ultra-moon", machine: "tm94", move: "surf" },
  { file: "ultra-sun-ultra-moon", machine: "tm100", move: "confide" },

  // Let's Go Pikachu/Let's Go Eevee: its own independent 60-TM roster,
  // no HMs. Transcribed from Bulbapedia "List_of_TMs" section
  // "Generation VII", the dedicated Let's Go Pikachu/Let's Go Eevee
  // table.
  { file: "lets-go-pikachu-lets-go-eevee", machine: "tm01", move: "headbutt" },
  { file: "lets-go-pikachu-lets-go-eevee", machine: "tm10", move: "dig" },
  { file: "lets-go-pikachu-lets-go-eevee", machine: "tm41", move: "earthquake" },
  { file: "lets-go-pikachu-lets-go-eevee", machine: "tm47", move: "surf" },
  { file: "lets-go-pikachu-lets-go-eevee", machine: "tm60", move: "megahorn" },

  // Generation VIII (Sword/Shield base game plus DLC): the in-game
  // machines are numbered TM00-TM99 and TR00-TR99, with no HMs. The
  // first/last slots below catch accidental one-based renumbering or an
  // incorrect TM/TR concatenation while the structural table checks all
  // 200 entries.
  { file: "sword-shield", machine: "tm00", move: "mega-punch" },
  { file: "sword-shield", machine: "tm99", move: "breaking-swipe" },
  { file: "sword-shield", machine: "tr00", move: "swords-dance" },
  { file: "sword-shield", machine: "tr99", move: "body-press" },

  // Brilliant Diamond/Shining Pearl (M14-c): TM01-92 is Diamond/Pearl's
  // own TM list EXCEPT nine slots that teach a different move (Bulbapedia
  // "TM" page, section "Brilliant Diamond and Shining Pearl": "TMs
  // stayed the same as in Diamond and Pearl, except TM10, TM21, TM27,
  // TM43, TM49, TM62, TM63, TM78, and TM83"), and TM93-TM100 are
  // Diamond/Pearl's own HM01-08 moves renumbered as TMs in the same
  // order ("The eight HMs from Diamond and Pearl are now TM93 through
  // TM100, in the same order"). Every value below was independently
  // fetched from that TM number's own Bulbapedia item page (e.g.
  // "TM010"'s Generation VIII/BDSP row) during seeding -- see
  // scripts/seed-tms.mjs. A representative sample of unchanged slots is
  // included too (TM01, TM50, TM92), asserting the Diamond/Pearl
  // baseline carried through untouched.
  { file: "brilliant-diamond-shining-pearl", machine: "tm01", move: "focus-punch" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm50", move: "overheat" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm92", move: "trick-room" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm10", move: "work-up" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm21", move: "dazzling-gleam" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm27", move: "low-sweep" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm43", move: "volt-switch" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm49", move: "scald" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm62", move: "bug-buzz" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm63", move: "nasty-plot" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm78", move: "snarl" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm83", move: "bulldoze" },
  // TM93-TM100: the eight former Diamond/Pearl HMs, in order.
  { file: "brilliant-diamond-shining-pearl", machine: "tm93", move: "cut" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm94", move: "fly" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm95", move: "surf" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm96", move: "strength" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm97", move: "defog" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm98", move: "rock-smash" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm99", move: "waterfall" },
  { file: "brilliant-diamond-shining-pearl", machine: "tm100", move: "rock-climb" },

  // Scarlet/Violet, post-Indigo-Disk (M15-A3): union of PokeAPI's
  // scarlet-violet/the-teal-mask/the-indigo-disk version groups (see
  // scripts/seed-tms.mjs's seedScarletViolet() header comment). Every
  // value below cross-checked live against Bulbapedia "List of TMs in
  // Pokémon Scarlet and Violet" ({{Tmlist/loc9|...}} rows) and
  // pokemondb.net/scarlet-violet/tms, both agreeing on all three spot
  // checks (and, per the live diff check below, on all 229 slots).
  { file: "scarlet-violet", machine: "tm01", move: "take-down" },
  { file: "scarlet-violet", machine: "tm171", move: "tera-blast" },
  { file: "scarlet-violet", machine: "tm229", move: "upper-hand" }
];

console.log("Hard assertions:");
let hardFail = 0;
for (const h of HARD) {
  const data = dataByKey.get(h.file);
  const entry = data ? data.find((e) => e.machine === h.machine) : undefined;
  const actual = entry?.move;
  const ok = actual === h.move;
  console.log(`  ${ok ? "PASS" : "FAIL"} ${h.file} ${h.machine} = ${actual} (expected ${h.move})`);
  if (!ok) hardFail++;
}
failures += hardFail;

// ---------------------------------------------------------------------
// 5. Second-source diff (M14-c): pokemondb.net's BDSP TM table, live,
//    against the Bulbapedia-derived roster seeded above. Any mismatch is
//    adjudicated by Bulbapedia (project source hierarchy, see
//    docs/DATA-SOURCES.md) and reported either way.
// ---------------------------------------------------------------------

if (OFFLINE) {
  report.push("SKIPPED (offline): pokemondb brilliant-diamond-shining-pearl/tms second-source diff");
  skipped++;
} else {
  try {
    const res = await fetch("https://pokemondb.net/brilliant-diamond-shining-pearl/tms", {
      headers: { "User-Agent": "PokedexProject/1.0 (definitive-dex verify gate)" }
    });
    if (!res.ok) {
      check("pokemondb brilliant-diamond-shining-pearl/tms responds HTTP 200", false, `got HTTP ${res.status}`);
    } else {
      const html = await res.text();
      const rowRe = /<td class="cell-num">(\d+)<\/td>\s*<td class="cell-name"><a class="ent-name" href="\/move\/([a-z0-9-]+)"/g;
      const rows = [...html.matchAll(rowRe)].map((m) => ({ number: Number(m[1]), move: m[2] }));
      check("pokemondb brilliant-diamond-shining-pearl/tms table has exactly 100 rows", rows.length === 100, `got ${rows.length}`);

      const bdsp = dataByKey.get("brilliant-diamond-shining-pearl");
      const mismatches = [];
      if (bdsp) {
        for (const row of rows) {
          const entry = bdsp.find((e) => e.kind === "tm" && e.number === row.number);
          if (!entry || entry.move !== row.move) {
            mismatches.push(`TM${row.number}: bulbapedia=${entry?.move ?? "MISSING"} pokemondb=${row.move}`);
          }
        }
      }
      check(
        "pokemondb brilliant-diamond-shining-pearl/tms agrees with the Bulbapedia-derived roster on all 100 slots (Bulbapedia adjudicates any disagreement)",
        mismatches.length === 0,
        mismatches.join("; ")
      );
    }
  } catch (err) {
    check("pokemondb brilliant-diamond-shining-pearl/tms fetch succeeds", false, err.message);
  }
}

// ---------------------------------------------------------------------
// 5b. Third-source diff (M14-c review addition): Bulbapedia's OWN
//    dedicated page "List of TMs in Pokémon Brilliant Diamond and
//    Shining Pearl" -- a full, independently-tabulated 100-row list
//    ({{tmlist/loc8|NN|Move|Type|...}} rows), fetched via the MediaWiki
//    API and cache-backed like every other seed/verify HTTP call. This
//    is the piece that makes all 100 BDSP TM slots genuinely
//    BDSP-source-derived: seed-tms.mjs derives TM01-92 mostly from
//    diamond-pearl.json (83 unchanged slots) plus 9 individually-fetched
//    exception pages, and TM93-100 from 8 more individually-fetched
//    pages -- this dedicated list page corroborates ALL 100 slots at
//    once, independently of that derivation path. Cache-backed (reuses
//    CACHE_DIR via fetchJsonCached, same as every seed-*.mjs script);
//    skippable with --offline like the pokemondb diff above.
// ---------------------------------------------------------------------

if (OFFLINE) {
  report.push('SKIPPED (offline): Bulbapedia "List of TMs in Pokémon Brilliant Diamond and Shining Pearl" third-source diff');
  skipped++;
} else {
  try {
    const data = await fetchJsonCached(
      "https://bulbapedia.bulbagarden.net/w/api.php?" +
        new URLSearchParams({
          action: "parse",
          page: "List of TMs in Pokémon Brilliant Diamond and Shining Pearl",
          prop: "wikitext",
          format: "json"
        }).toString(),
      "bulbapedia-list-of-tms-bdsp"
    );
    if (data.error) {
      check(
        'Bulbapedia "List of TMs in Pokémon Brilliant Diamond and Shining Pearl" page parses',
        false,
        JSON.stringify(data.error)
      );
    } else {
      const wikitext = data.parse.wikitext["*"];
      const rowRe = /\{\{tmlist\/loc8\|(\d+)\|([^|]+)\|/g;
      const rows = [...wikitext.matchAll(rowRe)].map((m) => ({ number: Number(m[1]), name: m[2].trim() }));
      check(
        'Bulbapedia "List of TMs in Pokémon Brilliant Diamond and Shining Pearl" has exactly 100 {{tmlist/loc8|...}} rows',
        rows.length === 100,
        `got ${rows.length}`
      );

      // Same Title-Case-name -> PokeAPI-slug normalization seed-tms.mjs's
      // fetchBdspTmMoveFromItemPage uses, duplicated deliberately (this
      // gate is meant to be an independent check on the seeder's output,
      // not a call into the seeder's own code -- see the file header).
      function slugifyMoveName(name) {
        return name
          .toLowerCase()
          .replace(/['’.]/g, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");
      }

      const bdsp = dataByKey.get("brilliant-diamond-shining-pearl");
      const mismatches = [];
      if (bdsp) {
        for (const row of rows) {
          const expectedMove = slugifyMoveName(row.name);
          const entry = bdsp.find((e) => e.kind === "tm" && e.number === row.number);
          if (!entry || entry.move !== expectedMove) {
            mismatches.push(`TM${row.number}: shipped=${entry?.move ?? "MISSING"} list-page="${row.name}"->${expectedMove}`);
          }
        }
      }
      check(
        'brilliant-diamond-shining-pearl.json is exactly equal, all 100 slots, to Bulbapedia\'s dedicated "List of TMs in Pokémon Brilliant Diamond and Shining Pearl" page',
        mismatches.length === 0,
        mismatches.join("; ")
      );
    }
  } catch (err) {
    check(
      'Bulbapedia "List of TMs in Pokémon Brilliant Diamond and Shining Pearl" fetch succeeds',
      false,
      err.message
    );
  }
}

// ---------------------------------------------------------------------
// 5c. Scarlet/Violet (M15-A3) three-source diff: the PokeAPI-derived
//    union (seeded above) checked against two independent sources --
//    Bulbapedia's dedicated "List of TMs in Pokémon Scarlet and Violet"
//    list page (229 {{Tmlist/loc9|NNN|Move|...}} rows) and
//    pokemondb.net/scarlet-violet/tms (229-row HTML table) -- on all 229
//    slots. Any mismatch is adjudicated by Bulbapedia (project source
//    hierarchy) and reported either way. Skippable with --offline like
//    every other live-HTTP check in this file.
// ---------------------------------------------------------------------

function slugifyBulbapediaMoveName(name) {
  return name
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

if (OFFLINE) {
  report.push('SKIPPED (offline): Bulbapedia "List of TMs in Pokémon Scarlet and Violet" third-source diff');
  report.push("SKIPPED (offline): pokemondb scarlet-violet/tms second-source diff");
  skipped += 2;
} else {
  const sv = dataByKey.get("scarlet-violet");

  try {
    const data = await fetchJsonCached(
      "https://bulbapedia.bulbagarden.net/w/api.php?" +
        new URLSearchParams({
          action: "parse",
          page: "List of TMs in Pokémon Scarlet and Violet",
          prop: "wikitext",
          format: "json"
        }).toString(),
      "bulbapedia-list-of-tms-scarlet-violet"
    );
    if (data.error) {
      check('Bulbapedia "List of TMs in Pokémon Scarlet and Violet" page parses', false, JSON.stringify(data.error));
    } else {
      const wikitext = data.parse.wikitext["*"];
      const rowRe = /\{\{Tmlist\/loc9\|(\d+)\|([^|]+)\|/g;
      const rows = [...wikitext.matchAll(rowRe)].map((m) => ({ number: Number(m[1]), name: m[2].trim() }));
      check(
        'Bulbapedia "List of TMs in Pokémon Scarlet and Violet" has exactly 229 {{Tmlist/loc9|...}} rows',
        rows.length === 229,
        `got ${rows.length}`
      );
      const mismatches = [];
      if (sv) {
        for (const row of rows) {
          const expectedMove = slugifyBulbapediaMoveName(row.name);
          const entry = sv.find((e) => e.kind === "tm" && e.number === row.number);
          if (!entry || entry.move !== expectedMove) {
            mismatches.push(`TM${row.number}: shipped=${entry?.move ?? "MISSING"} bulbapedia="${row.name}"->${expectedMove}`);
          }
        }
      }
      check(
        'scarlet-violet.json agrees with Bulbapedia\'s "List of TMs in Pokémon Scarlet and Violet" on all 229 slots (Bulbapedia adjudicates any disagreement)',
        mismatches.length === 0,
        mismatches.join("; ")
      );
    }
  } catch (err) {
    check('Bulbapedia "List of TMs in Pokémon Scarlet and Violet" fetch succeeds', false, err.message);
  }

  try {
    const res = await fetch("https://pokemondb.net/scarlet-violet/tms", {
      headers: { "User-Agent": "PokedexProject/1.0 (definitive-dex verify gate)" }
    });
    if (!res.ok) {
      check("pokemondb scarlet-violet/tms responds HTTP 200", false, `got HTTP ${res.status}`);
    } else {
      const html = await res.text();
      const rowRe = /<td class="cell-num">(\d+)<\/td>\s*<td class="cell-name"><a class="ent-name" href="\/move\/([a-z0-9-]+)"/g;
      const rows = [...html.matchAll(rowRe)].map((m) => ({ number: Number(m[1]), move: m[2] }));
      check("pokemondb scarlet-violet/tms table has exactly 229 rows", rows.length === 229, `got ${rows.length}`);

      const mismatches = [];
      if (sv) {
        for (const row of rows) {
          const entry = sv.find((e) => e.kind === "tm" && e.number === row.number);
          if (!entry || entry.move !== row.move) {
            mismatches.push(`TM${row.number}: shipped=${entry?.move ?? "MISSING"} pokemondb=${row.move}`);
          }
        }
      }
      check(
        "pokemondb scarlet-violet/tms agrees with scarlet-violet.json on all 229 slots (Bulbapedia adjudicates any disagreement)",
        mismatches.length === 0,
        mismatches.join("; ")
      );
    }
  } catch (err) {
    check("pokemondb scarlet-violet/tms fetch succeeds", false, err.message);
  }
}

// ---------------------------------------------------------------------
// M15-B2 (Legends: Z-A): second-source slot->move diff against
// Bulbapedia's dedicated "List of TMs in Pokémon Legends: Z-A" list page
// (160 {{Tmlist/locZA|NNN|Move|Type|Category|Power|Cooldown|Wind-up|
// Location|Price?}} rows), PLUS a per-row Power/Cooldown/Wind-up
// cross-check against src/data/moves/legends-za.json (this task's own
// move dataset, seeded the same milestone) -- decision Z1/task brief:
// "the move list is authoritative", so any TM-row numeric disagreement
// with the move dataset is recorded as an ADJUDICATED EXCEPTION below,
// not silently overwritten and not a hard failure, UNLESS it's outside
// the curated exception table (an unexpected new disagreement still
// fails loudly). pokemondb.net's own Legends: Z-A TM page (slot-only
// third source) is cross-checked separately below. Skippable with
// --offline like every other live-HTTP check in this file.
//
// ADJUDICATED EXCEPTIONS (Bulbapedia-page-internal cell shift, found by
// the M15-B0 spike and reconfirmed live 2026-09-13): the "List of TMs"
// page's own Cooldown/Wind-up columns for these slots do not hold what
// their headers say -- they hold the move-list's DIFFERENT columns
// instead (a page-authoring cell shift, not a real gameplay
// disagreement). The move dataset (src/data/moves/legends-za.json) is
// authoritative per the task brief; these slots are expected to
// disagree and are not treated as a discovered/unexpected mismatch.
const ZA_TM_ADJUDICATED_EXCEPTIONS = {
  // TM108 Comet Punch: TM-page row is `...|Comet Punch|Normal|Physical|
  // 30|15|6|...` (Power|Cooldown|Wind-up columns read 30/15/6), but the
  // move list (id 4, Comet Punch) says Duration=15, Cooldown=6,
  // Wind-up=10 -- i.e. the TM page's "Cooldown" cell actually holds the
  // move list's Duration value, and its "Wind-up" cell holds the move
  // list's Cooldown value; the move list's real Wind-up (10) does not
  // appear on the TM row at all. Evidence (Bulbapedia wikitext, fetched
  // 2026-09-13): "{{Tmlist/locZA|108|Comet Punch|Normal|Physical|30|15|
  // 6|[[Vert Sector 7]]...}}".
  108: {
    move: "comet-punch",
    tmPageCooldown: 15,
    tmPageWindUp: 6,
    moveListDuration: 15,
    moveListCooldown: 6,
    moveListWindUp: 10,
    note:
      "TM page's Cooldown cell (15) == move list's Duration; TM page's Wind-up cell (6) == move list's Cooldown; " +
      "move list's real Wind-up (10) is authoritative and not reproduced on the TM page at all."
  },
  // TM4 Rock Smash: found live 2026-09-13 during this task (not named in
  // the M15-B0 spike, which only called out TM108 as an example) -- the
  // SAME cell-shift pattern as TM108: TM page row
  // "{{Tmlist/locZA|004|Rock Smash|Fighting|Physical|40|8|6|...}}" reads
  // Cooldown=8/Wind-up=6, while the move list (id 249, Rock Smash) says
  // Duration=8, Cooldown=6, Wind-up=10. TM page Cooldown (8) == move
  // list Duration; TM page Wind-up (6) == move list Cooldown; move
  // list's real Wind-up (10) is authoritative and absent from the TM
  // page.
  4: {
    move: "rock-smash",
    tmPageCooldown: 8,
    tmPageWindUp: 6,
    moveListDuration: 8,
    moveListCooldown: 6,
    moveListWindUp: 10,
    note:
      "Same cell-shift pattern as TM108 Comet Punch: TM page's Cooldown (8) == move list's Duration; TM page's " +
      "Wind-up (6) == move list's Cooldown; move list's real Wind-up (10) is authoritative and not on the TM page."
  },
  // TM54 Draco Meteor: found live 2026-09-13 during this task -- a
  // DIFFERENT kind of disagreement from the TM4/TM108 shift pattern (no
  // column lines up with any of the move list's three duration-family
  // columns): TM page row
  // "{{Tmlist/locZA|054|Draco Meteor|Dragon|Special|130|10|20|...}}"
  // reads Cooldown=10 (which DOES match the move list's Cooldown=10)
  // but Wind-up=20, while the move list (id 434, Draco Meteor) says
  // Duration=30, Cooldown=10, Wind-up=40 -- the TM page's Wind-up (20)
  // is exactly half the move list's Wind-up (40) and matches none of
  // Duration/Cooldown either. Per the task brief the move list is
  // authoritative regardless of the exact shape of the TM page's error;
  // recorded here rather than silently normalized away.
  54: {
    move: "draco-meteor",
    tmPageCooldown: 10,
    tmPageWindUp: 20,
    moveListDuration: 30,
    moveListCooldown: 10,
    moveListWindUp: 40,
    note:
      "Not the TM4/TM108 shift pattern -- TM page's Wind-up (20) is exactly half the move list's Wind-up (40) and " +
      "matches none of the move list's Duration/Cooldown values either. Move list is authoritative per the task brief."
  }
};

if (OFFLINE) {
  report.push('SKIPPED (offline): Bulbapedia "List of TMs in Pokémon Legends: Z-A" second-source diff + move-list cross-check');
  report.push("SKIPPED (offline): pokemondb legends-z-a/tms third-source slot diff");
  skipped += 2;
} else {
  const za = dataByKey.get("legends-za");
  const zaMoves = loadZaMoves();
  const zaMoveByName = new Map(zaMoves.moves.map((m) => [m.name, m]));

  try {
    const data = await fetchJsonCached(
      "https://bulbapedia.bulbagarden.net/w/api.php?" +
        new URLSearchParams({
          action: "parse",
          page: "List of TMs in Pokémon Legends: Z-A",
          prop: "wikitext",
          format: "json"
        }).toString(),
      "bulbapedia-list-of-tms-legends-za"
    );
    if (data.error) {
      check('Bulbapedia "List of TMs in Pokémon Legends: Z-A" page parses', false, JSON.stringify(data.error));
    } else {
      const wikitext = data.parse.wikitext["*"];
      // {{Tmlist/locZA|NNN|Move|Type|Category|Power|Cooldown|Wind-up|Location|Price?}}
      // NNN, Power, Cooldown, Wind-up may be "&mdash;" for status-move
      // Power only (the other three numeric columns are never dashed in
      // this table, live-verified across all 160 rows 2026-09-13).
      // Trailing delimiter after Wind-up is `(?:\||\}\})`, not a bare
      // `\|`: rows with no Location value (e.g. TM008 Thunder Wave,
      // TM158-160 the three Elemental Beams) close the template right
      // after Wind-up with no further "|Location" segment at all --
      // live-verified 2026-09-13 across 18 of the 160 rows.
      const rowRe =
        /\{\{Tmlist\/locZA\|(\d+)\|([^|]+)\|([^|]+)\|([^|]+)\|(&mdash;|[\d.]+)(?:\s*<sub>×(\d+)<\/sub>)?\|(&mdash;|[\d.]+)\|(&mdash;|[\d.]+)(?:\||\}\})/g;
      const rows = [...wikitext.matchAll(rowRe)].map((m) => ({
        number: Number(m[1]),
        name: m[2].trim(),
        type: m[3].trim(),
        category: m[4].trim(),
        power: m[5] === "&mdash;" ? null : Number(m[5]),
        multiHit: m[6] ? Number(m[6]) : null,
        cooldown: m[7] === "&mdash;" ? null : Number(m[7]),
        windUp: m[8] === "&mdash;" ? null : Number(m[8])
      }));
      check(
        'Bulbapedia "List of TMs in Pokémon Legends: Z-A" has exactly 160 {{Tmlist/locZA|...}} rows',
        rows.length === 160,
        `got ${rows.length}`
      );

      const slotMismatches = [];
      const numericDisagreements = [];
      const unexpectedNumericDisagreements = [];
      if (za) {
        for (const row of rows) {
          const expectedMove = slugifyBulbapediaMoveName(row.name);
          const entry = za.find((e) => e.kind === "tm" && e.number === row.number);
          if (!entry || entry.move !== expectedMove) {
            slotMismatches.push(`TM${row.number}: shipped=${entry?.move ?? "MISSING"} bulbapedia="${row.name}"->${expectedMove}`);
            continue;
          }
          const zaMove = zaMoveByName.get(entry.move);
          if (!zaMove) {
            numericDisagreements.push(`TM${row.number} (${entry.move}): move not found in legends-za.json`);
            continue;
          }
          const disagrees = row.cooldown !== zaMove.cooldown || row.windUp !== zaMove.frames.windUp;
          if (disagrees) {
            const exception = ZA_TM_ADJUDICATED_EXCEPTIONS[row.number];
            const record = `TM${row.number} (${entry.move}): tmPage(cooldown=${row.cooldown},windUp=${row.windUp}) vs moveList(cooldown=${zaMove.cooldown},windUp=${zaMove.frames.windUp})`;
            numericDisagreements.push(record);
            if (!exception || exception.move !== entry.move || exception.tmPageCooldown !== row.cooldown || exception.tmPageWindUp !== row.windUp) {
              unexpectedNumericDisagreements.push(record);
            }
          }
        }
      }
      check(
        'legends-za.json agrees with Bulbapedia\'s "List of TMs in Pokémon Legends: Z-A" on all 160 slots (Bulbapedia adjudicates any disagreement)',
        slotMismatches.length === 0,
        slotMismatches.join("; ")
      );
      report.push(
        `INFO: legends-za TM-row vs move-list Cooldown/Wind-up disagreements found: ${numericDisagreements.length} ` +
          `(${numericDisagreements.join(" | ")})`
      );
      check(
        "every legends-za TM-row Cooldown/Wind-up disagreement with the move dataset is on the curated adjudicated-exceptions table (move list is authoritative)",
        unexpectedNumericDisagreements.length === 0,
        unexpectedNumericDisagreements.join("; ")
      );
    }
  } catch (err) {
    check('Bulbapedia "List of TMs in Pokémon Legends: Z-A" fetch succeeds', false, err.message);
  }

  // Third source (M15-B2 review F1): pokemondb DOES have a Legends: Z-A
  // TM page, at the hyphenated "legends-z-a" slug (the same slug trap
  // M15-B1 hit for the dex pages) -- an earlier draft of this gate wrongly
  // claimed no such page exists after only probing "legends-za"/
  // "legends-z-a" dex-style guesses; corrected here. This is a
  // SLOT-ONLY (number->move) cross-check, mirroring the BDSP precedent
  // above (section 5) -- pokemondb's Power/Accuracy/PP columns on this
  // page are mainline turn-based values (its table has no Z-A-specific
  // Cooldown/Wind-up columns at all), NOT Z-A's real-time stats, so they
  // are deliberately NOT compared here (live-verified 2026-09-13: 20 of
  // 160 slots disagree on those columns, e.g. Comet Punch pokemondb
  // power=18 vs Z-A's 30 -- an expected, uninteresting mismatch given
  // the two pages describe different game mechanics, not evidence of a
  // data error). Comparing move identity per slot is still a genuine,
  // useful independent check and is what's asserted.
  if (za) {
    try {
      const res = await fetch("https://pokemondb.net/legends-z-a/tms", {
        headers: { "User-Agent": "PokedexProject/1.0 (definitive-dex verify gate)" }
      });
      if (!res.ok) {
        check("pokemondb legends-z-a/tms responds HTTP 200", false, `got HTTP ${res.status}`);
      } else {
        const html = await res.text();
        const rowRe = /<td class="cell-num">(\d+)<\/td>\s*<td class="cell-name"><a class="ent-name" href="\/move\/([a-z0-9-]+)"/g;
        const rows = [...html.matchAll(rowRe)].map((m) => ({ number: Number(m[1]), move: m[2] }));
        check("pokemondb legends-z-a/tms table has exactly 160 rows", rows.length === 160, `got ${rows.length}`);

        const mismatches = [];
        for (const row of rows) {
          const entry = za.find((e) => e.kind === "tm" && e.number === row.number);
          if (!entry || entry.move !== row.move) {
            mismatches.push(`TM${row.number}: shipped=${entry?.move ?? "MISSING"} pokemondb=${row.move}`);
          }
        }
        check(
          "pokemondb legends-z-a/tms agrees with legends-za.json on all 160 slot->move mappings (Power/Accuracy/PP columns intentionally not compared -- see header comment above)",
          mismatches.length === 0,
          mismatches.join("; ")
        );
      }
    } catch (err) {
      check("pokemondb legends-z-a/tms fetch succeeds", false, err.message);
    }
  } else {
    report.push("SKIPPED (no legends-za data loaded): pokemondb legends-z-a/tms third-source diff");
    skipped++;
  }

  // Every TM move must exist in the Z-A move dataset (src/data/moves/legends-za.json).
  if (za) {
    const zaMoveNames = new Set(zaMoves.moves.map((m) => m.name));
    const missing = za.filter((e) => !zaMoveNames.has(e.move)).map((e) => `${e.machine}:${e.move}`);
    check("every legends-za TM move exists in src/data/moves/legends-za.json", missing.length === 0, missing.join(", "));
  }

  // M15-B2 review (F3): DLC provenance. TmEntry.dlc is optional (kept
  // this way, not a sibling manifest, so every other TM file stays
  // byte-identical -- verified at seed time via a sha256 diff of every
  // src/data/tms/*.json before/after this field was added). Exactly the
  // 53 mega-dimension-sourced slots (tm108-tm160, per the PokeAPI VG
  // split -- see seedLegendsZa()'s header comment) carry
  // `dlc: "mega-dimension"`; tm01-tm107 (legends-za proper) carry no
  // `dlc` field at all (not `dlc: undefined` as a written key -- the
  // "no extra keys" shape check below also guards against that).
  if (za) {
    const dlcEntries = za.filter((e) => e.dlc !== undefined);
    check("exactly 53 TM entries carry dlc: \"mega-dimension\"", dlcEntries.length === 53, `got ${dlcEntries.length}`);
    check(
      "every dlc-tagged entry has dlc === \"mega-dimension\" and number in 108..160",
      dlcEntries.every((e) => e.dlc === "mega-dimension" && e.number >= 108 && e.number <= 160)
    );
    const nonDlcEntries = za.filter((e) => e.dlc === undefined);
    check(
      "every non-dlc entry has number in 1..107 and no `dlc` key at all",
      nonDlcEntries.every((e) => e.number >= 1 && e.number <= 107 && !("dlc" in e))
    );
  }
}

// ---------------------------------------------------------------------
// 6. Every TM move BDSP teaches must be usable in BDSP per the curated
//    move roster (src/data/moves/rosters/brilliant-diamond-shining-pearl.json)
//    -- a TM teaching a move BDSP's own roster excludes would be a
//    contradiction between the two curated datasets.
// ---------------------------------------------------------------------

{
  const bdsp = dataByKey.get("brilliant-diamond-shining-pearl");
  if (bdsp) {
    const rosterPath = join(MOVES_DIR, "rosters", "brilliant-diamond-shining-pearl.json");
    const roster = JSON.parse(readFileSync(rosterPath, "utf8"));
    const usableIds = new Set(roster.usableMoveIds);
    const gen8ByName = new Map(loadMoves(8).map((m) => [m.name, m.id]));
    const notUsable = [];
    for (const e of bdsp) {
      const id = gen8ByName.get(e.move);
      if (id === undefined || !usableIds.has(id)) {
        notUsable.push(`${e.machine}:${e.move}`);
      }
    }
    check(
      "every brilliant-diamond-shining-pearl TM move is in the BDSP move roster (rosters/brilliant-diamond-shining-pearl.json)",
      notUsable.length === 0,
      notUsable.join(", ")
    );
  }
}

// ---------------------------------------------------------------------
// 7. Legends: Arceus has NO tms file -- PLA has no machine mechanic at
//    all. Fetched live via the MediaWiki API (action=parse&page=Pok%C3
//    %A9mon_Legends%3A_Arceus) from Bulbapedia's "Pokémon Legends:
//    Arceus" page -- two real, exact wikitext lines (there is NO
//    literal "TM and HM items do not exist"/"Move Tutors" sentence
//    anywhere on this page; an earlier version of this comment invented
//    one, corrected here):
//      ==Trivia== (section 20) -> "*This is the only core series game:"
//      -> "**To not feature:" -> "***[[TM]]s." (TMs are listed among the
//      features this game does not have, alongside Link battles, Event-
//      exclusive Pokémon, Master Balls, Pokémon Centers/Poké Marts, etc.
//      -- no separate HM bullet exists because HMs, like abilities, are
//      covered by the removal sentence below, not this list).
//      ==Features== -> ===Pokémon mechanics=== (section 7) -> "*[[Ability
//      |Abilities]], [[held item]]s, [[Pokémon breeding|breeding]],
//      [[Pokémon Egg|Eggs]], and [[Pokérus]] have been removed."
//    Checked here (not just in verify-capabilities.mjs's hasTms<->file
//    cross-check) because this file is the authority on src/data/tms/
//    file existence.
// ---------------------------------------------------------------------

check(
  'legends-arceus has no src/data/tms/legends-arceus.json file (PLA has no TM/HM mechanic -- Bulbapedia "Pokémon Legends: Arceus" Trivia section lists TMs among the features this game does not have; its Features/Pokémon mechanics section separately says abilities and held items "have been removed")',
  !existsSync(join(TMS_DIR, "legends-arceus.json"))
);

console.log("\nStructural / cross-file / coverage checks:");
console.log(report.join("\n"));

console.log("\nSummary:");
console.log(`  structural/cross-file/coverage checks: ${report.length} (${report.filter((r) => r.startsWith("FAIL")).length} failed)`);
console.log(`  hard assertions: ${HARD.length} (${hardFail} failed)`);

const checksRun = report.length + HARD.length;
console.log(`\n${checksRun} checks run, ${skipped} skipped (offline)`);

if (failures === 0) {
  console.log("\nALL CHECKS PASSED");
  process.exitCode = 0;
} else {
  console.log(`\n${failures} CHECK(S) FAILED`);
  process.exitCode = 1;
}
// process.exitCode (not process.exit()) -- M14-c added a live fetch to
// pokemondb.net (the second-source diff above); on Windows, calling
// process.exit() immediately after that particular host's connection
// closes can crash with a libuv assertion
// ("!(handle->flags & UV_HANDLE_CLOSING)") before the process actually
// exits, which would make this gate look like it failed even when every
// check passed. Setting exitCode and letting the event loop drain
// naturally avoids the race entirely (reproduced and confirmed fixed
// during M14-c).
