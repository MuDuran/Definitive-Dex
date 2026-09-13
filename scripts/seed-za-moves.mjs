// Seeds src/data/moves/legends-za.json -- Pokémon Legends: Z-A's
// real-time move dataset (decision Z1, M15-B0/B2 plan) -- from
// Bulbapedia's "List of moves in Pokémon Legends: Z-A" (MediaWiki API,
// action=parse, prop=wikitext).
//
// Z-A replaced the turn-based power/accuracy/PP move model with a
// real-time one: the page's own column headers (verbatim, two header
// rows) are:
//   #, Name, Type, Category, Power, Duration, Cooldown,
//   Frames{ Wind-up, Exec. }, Range{ Min, Max, Eff. }
// There is no accuracy column and no PP column anywhere on the page,
// and the page carries no prose legend beyond those headers -- this
// script (and the `source`/field comments on the emitted files) states
// only what the headers themselves say, not an invented semantics for
// Duration/Cooldown/Range (e.g. whether "Range" is in meters or game
// units is never stated on the page, so it is not asserted here).
//
// PARSING TRAP (the "Comet Punch cell-shift", per the M15-B0 spike):
// Bulbapedia's {{typetable|X}} and {{statustable|Y}} templates render
// as their OWN table cells even though the row's raw wikitext gives
// them no leading "|" -- they appear as bare lines directly under the
// "| {{m|Name}}" line. A naive "split on lines starting with |" parse
// would therefore miscount columns and shift every value after Name by
// two. This script parses every row as an exact, ordered 12-line
// sequence (id, name[+variant marker], typetable, statustable, power,
// duration, cooldown, windup, exec, min, max, eff) instead of counting
// only pipe-prefixed lines, exactly mirroring the header's own 12
// columns. This is the same trap the plan documents on the Z-A TM list
// page (a different, sibling page) -- see seedLegendsZaTms() in
// scripts/seed-tms.mjs for that one; this file's trap is in the ROW
// wikitext shape, not a cross-page numbering shift.
//
// Row identity: `#` is Bulbapedia's own move index. Per the page's own
// legend: index N is the Standard/base move, N+1000 is its Plus Move
// variant ('''<big>+</big>''' marker), N+2000 is its Rogue variant
// ('''<sup>R</sup>''' marker, used by Rogue Mega Evolution / boss
// fights). All 786 rows (340 base + 340 Plus + 106 Rogue -- every base
// move has a Plus row; only 106 of 340 have a Rogue row) are frozen
// verbatim in the dated fixture; only the 340 BASE rows (id < 1000) are
// emitted into src/data/moves/legends-za.json, per decision Z1 ("Plus/
// Rogue variants captured in the dated fixture but not rendered").
//
// Name -> PokeAPI move id crosswalk: by slug (lowercase, non-alnum ->
// "-"). Expected 339 of 340 base names to resolve; "Nihil Light" (#920)
// has no PokeAPI move at all (confirmed live: no /move/nihil-light) --
// kept with its Bulbapedia index id (920) and `pokeapiId: null`, flagged
// in the report below rather than silently dropped or given a fabricated
// PokeAPI id.
//
// Type-deviation assertion: Growth's Z-A type is Grass (Bulbapedia
// Pokémon Legends: Z-A page, §Pokémon mechanics, verbatim: "Growth had
// its type changed from Normal to Grass") -- this script asserts that
// live rather than trusting the roster row alone, and separately
// asserts every OTHER move's Z-A type equals its current PokeAPI/gen9
// type, reporting (not silently accepting) any further deviation found.
//
// Run with: node scripts/seed-za-moves.mjs [--dry-run]

import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDryRun, handleSeedResult, writeOut, fetchJsonCached } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const OUT_PATH = join(ROOT, "src", "data", "moves", "legends-za.json");
const FIXTURE_DATE = "2026-09-13";
const FIXTURE_PATH = join(ROOT, "scripts", "fixtures", `legends-za-moves-${FIXTURE_DATE}.json`);
const GEN9_PATH = join(ROOT, "src", "data", "moves", "gen9.json");

const MOVES_URL =
  "https://bulbapedia.bulbagarden.net/w/api.php?" +
  new URLSearchParams({
    action: "parse",
    page: "List of moves in Pokémon Legends: Z-A",
    prop: "wikitext",
    format: "json"
  }).toString();

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Strict numeric cell parser, mirroring seed-move-rosters.mjs's
// fetchPlaTable() `num()` helper: "—" (em dash) means "no value" (null)
// when allowed; anything else that doesn't parse to a finite number is
// a data-integrity problem, not a value to silently coerce to NaN/null.
function num(rowLabel, cellLabel, raw, { allowDash = false } = {}) {
  const trimmed = raw.trim();
  if (allowDash && (trimmed === "—" || trimmed === "")) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    throw new Error(`Legends: Z-A move table: unparseable ${cellLabel} cell "${raw}" in row ${rowLabel}`);
  }
  return value;
}

export async function fetchZaMoveRows() {
  const data = await fetchJsonCached(MOVES_URL, "bulbapedia-za-moves");
  if (data.error) throw new Error(`Bulbapedia API error: ${JSON.stringify(data.error)}`);
  const wikitext = data.parse.wikitext["*"];
  const rowBlocks = wikitext.split(/\|-style='background:#fff;'/).slice(1);

  const rows = [];
  for (const block of rowBlocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    // Each data row is exactly this 12-line sequence (see the trap
    // comment above): id, name(+marker), typetable, statustable, power,
    // duration, cooldown, windup, exec, min, max, eff. A row block can
    // run past its own data (the next row's `|-style=...` split already
    // isolates it, but trailing `|}` table-close markers at the very
    // end of the page land in the final block) -- stop at the first
    // line that isn't part of this row's 12, rather than assuming
    // `lines.length === 12` exactly.
    if (lines.length < 12) continue; // trailing non-row content (table close markers)
    const [idLine, nameLine, typeLine, categoryLine, powerLine, durationLine, cooldownLine, windupLine, execLine, minLine, maxLine, effLine] = lines;

    if (!idLine.startsWith("|") || !/^\d+$/.test(idLine.slice(1).trim())) continue; // not a data row
    const id = Number(idLine.slice(1).trim());

    const nameMatch = /^\|\s*\{\{m\|([^}]+)\}\}/.exec(nameLine);
    if (!nameMatch) throw new Error(`Legends: Z-A move table: row #${id} has no {{m|...}} name cell: "${nameLine}"`);
    const displayName = nameMatch[1].trim();
    const isPlus = /'''<big>\+<\/big>'''/.test(nameLine);
    const isRogue = /'''<sup>R<\/sup>'''/.test(nameLine);
    const variant = isPlus ? "plus" : isRogue ? "rogue" : "base";

    const typeMatch = /\{\{typetable\|([^}|]+)/.exec(typeLine);
    const categoryMatch = /\{\{statustable\|([^}|]+)/.exec(categoryLine);
    if (!typeMatch) throw new Error(`Legends: Z-A move table: row #${id} (${displayName}) has no {{typetable|...}} cell: "${typeLine}"`);
    if (!categoryMatch) throw new Error(`Legends: Z-A move table: row #${id} (${displayName}) has no {{statustable|...}} cell: "${categoryLine}"`);
    const type = typeMatch[1].trim().toLowerCase();
    const category = categoryMatch[1].trim();

    const rowLabel = `#${id} (${displayName})`;
    const powerCell = powerLine.startsWith("|") ? powerLine.slice(1).trim() : powerLine.trim();
    const multiHitMatch = /<sub>×(\d+)<\/sub>/.exec(powerCell);
    const powerNumeric = powerCell.replace(/<sub>×\d+<\/sub>/, "").trim();
    const power = num(rowLabel, "Power", powerNumeric, { allowDash: true });
    const multiHit = multiHitMatch ? Number(multiHitMatch[1]) : null;

    const cell = (line) => (line.startsWith("|") ? line.slice(1).trim() : line.trim());
    const duration = num(rowLabel, "Duration", cell(durationLine), { allowDash: true });
    const cooldown = num(rowLabel, "Cooldown", cell(cooldownLine), { allowDash: true });
    const windUp = num(rowLabel, "Wind-up", cell(windupLine), { allowDash: true });
    const exec = num(rowLabel, "Exec.", cell(execLine), { allowDash: true });
    const min = num(rowLabel, "Min", cell(minLine), { allowDash: true });
    const max = num(rowLabel, "Max", cell(maxLine), { allowDash: true });
    const effective = num(rowLabel, "Eff.", cell(effLine), { allowDash: true });

    rows.push({
      index: id,
      name: slugify(displayName),
      displayName,
      variant,
      type,
      category,
      power,
      multiHit,
      duration,
      cooldown,
      windUp,
      exec,
      min,
      max,
      effective
    });
  }
  return rows;
}

async function main() {
  const rows = await fetchZaMoveRows();

  const base = rows.filter((r) => r.variant === "base");
  const plus = rows.filter((r) => r.variant === "plus");
  const rogue = rows.filter((r) => r.variant === "rogue");

  console.log(`Parsed ${rows.length} total rows: ${base.length} base, ${plus.length} plus, ${rogue.length} rogue`);

  if (rows.length !== 786) {
    throw new Error(`Legends: Z-A move table: expected 786 total rows, got ${rows.length} -- re-verify before proceeding`);
  }
  if (base.length !== 340) throw new Error(`Legends: Z-A move table: expected 340 base rows, got ${base.length}`);
  if (plus.length !== 340) throw new Error(`Legends: Z-A move table: expected 340 plus rows, got ${plus.length}`);
  if (rogue.length !== 106) throw new Error(`Legends: Z-A move table: expected 106 rogue rows, got ${rogue.length}`);

  // Coverage facts: does every base move have a Plus row, and does
  // every Plus/Rogue row have a matching base?
  const baseIds = new Set(base.map((r) => r.index));
  const plusBaseIds = new Set(plus.map((r) => r.index - 1000));
  const rogueBaseIds = new Set(rogue.map((r) => r.index - 2000));
  const baseWithoutPlus = [...baseIds].filter((id) => !plusBaseIds.has(id));
  const plusWithoutBase = [...plusBaseIds].filter((id) => !baseIds.has(id));
  const rogueWithoutBase = [...rogueBaseIds].filter((id) => !baseIds.has(id));
  console.log(`Base moves without a Plus row: ${baseWithoutPlus.length} (${JSON.stringify(baseWithoutPlus)})`);
  console.log(`Plus rows without a base move: ${plusWithoutBase.length} (${JSON.stringify(plusWithoutBase)})`);
  console.log(`Rogue rows without a base move: ${rogueWithoutBase.length} (${JSON.stringify(rogueWithoutBase)})`);

  // Name -> PokeAPI id crosswalk.
  const moveList = await fetchJsonCached("https://pokeapi.co/api/v2/move?limit=2000", "pokeapi-move-list");
  const pokeapiIdBySlug = new Map(
    moveList.results.map((r) => {
      const parts = r.url.split("/").filter(Boolean);
      return [r.name, Number(parts[parts.length - 1])];
    })
  );

  const unmapped = [];
  const gen9 = JSON.parse(readFileSync(GEN9_PATH, "utf8"));
  const gen9TypeByName = new Map(gen9.map((m) => [m.name, m.type]));
  // Also merge every other generation file so a move retired before Gen
  // IX (still present in Z-A's table, since it's a fresh Kalos-set
  // roster, not a Gen-IX-only one) still has a "current type" to
  // compare against.
  for (let g = 1; g <= 8; g++) {
    const path = join(ROOT, "src", "data", "moves", `gen${g}.json`);
    const data = JSON.parse(readFileSync(path, "utf8"));
    for (const m of data) {
      if (!gen9TypeByName.has(m.name)) gen9TypeByName.set(m.name, m.type);
    }
  }

  const typeDeviations = [];
  const outRows = [];
  for (const row of base) {
    const pokeapiId = pokeapiIdBySlug.get(row.name) ?? null;
    if (pokeapiId === null) unmapped.push({ index: row.index, name: row.name, displayName: row.displayName });

    const knownType = gen9TypeByName.get(row.name);
    if (knownType && knownType !== row.type) {
      typeDeviations.push({ name: row.name, displayName: row.displayName, zaType: row.type, mainlineType: knownType });
    }

    outRows.push({
      id: pokeapiId ?? row.index,
      pokeapiId,
      name: row.name,
      displayName: row.displayName,
      type: row.type,
      category: row.category,
      power: row.power,
      multiHit: row.multiHit,
      duration: row.duration,
      cooldown: row.cooldown,
      frames: { windUp: row.windUp, exec: row.exec },
      range: { min: row.min, max: row.max, effective: row.effective },
      // M15-B2 review nit: explicit flag for the one non-PokeAPI-backed
      // entry (Nihil Light), named for readability at call sites --
      // equivalent to `pokeapiId === null` but not requiring a caller to
      // know that convention. Omitted (not `false`) for every other
      // move, so `"synthetic" in move` is also a valid check.
      ...(pokeapiId === null ? { synthetic: true } : {})
    });
  }

  console.log(`Unmapped (no PokeAPI move id): ${unmapped.length} -> ${JSON.stringify(unmapped)}`);
  console.log(`Type deviations from mainline (excluding the expected Growth->Grass): ${JSON.stringify(typeDeviations)}`);

  const growthDeviation = typeDeviations.find((d) => d.name === "growth");
  if (!growthDeviation || growthDeviation.zaType !== "grass") {
    throw new Error(
      `Expected Growth to be type-deviated to "grass" in Z-A (Bulbapedia "Pokémon Legends: Z-A" §Pokémon mechanics: "Growth had its type changed from Normal to Grass"), got: ${JSON.stringify(growthDeviation)}`
    );
  }
  const unexpectedDeviations = typeDeviations.filter((d) => d.name !== "growth");
  if (unexpectedDeviations.length > 0) {
    console.log(`FINDING: unexpected type deviations beyond Growth->Grass: ${JSON.stringify(unexpectedDeviations)}`);
  }
  if (unmapped.length !== 1 || unmapped[0]?.displayName !== "Nihil Light") {
    console.log(`FINDING: unmapped-move set differs from the expected {Nihil Light} singleton: ${JSON.stringify(unmapped)}`);
  }

  outRows.sort((a, b) => a.id - b.id);

  const source =
    "Bulbapedia: List of moves in Pokémon Legends: Z-A (MediaWiki API, action=parse, prop=wikitext, fetched " +
    FIXTURE_DATE +
    ") - https://bulbapedia.bulbagarden.net/wiki/List_of_moves_in_Pok%C3%A9mon_Legends:_Z-A ; " +
    "340 base rows emitted (Plus/Rogue variants captured in scripts/fixtures/legends-za-moves-" +
    FIXTURE_DATE +
    ".json but not rendered, per decision Z1). " +
    'Field meanings are exactly the page\'s own column headers, which carry no further prose legend: ' +
    '"type"/"category" = Type/{{color2|000|Move category|Category}}; "power" = Power (null for "—", ' +
    'e.g. status moves; a "×N" subscript on a Power cell is split into "multiHit"); "duration" = Duration; ' +
    '"cooldown" = Cooldown; "frames.windUp"/"frames.exec" = the two Frames sub-columns (Wind-up/Exec.); ' +
    '"range.min"/"range.max"/"range.effective" = the three Range sub-columns (Min/Max/Eff.). ' +
    'Nihil Light (Bulbapedia index 920) has no PokeAPI move -- id falls back to its Bulbapedia index and ' +
    "pokeapiId is null.";

  const outFile = {
    source,
    growthTypeOverride: "Growth (id " + (pokeapiIdBySlug.get("growth") ?? "?") + ") is type grass in this file only, per the Bulbapedia capability note quoted above; every other version group's Growth stays normal.",
    count: outRows.length,
    moves: outRows
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeOut(OUT_PATH, JSON.stringify(outFile), DRY_RUN);
  console.log(`${OUT_PATH}: ${outRows.length} base moves`);

  const fixture = {
    source:
      "Bulbapedia: List of moves in Pokémon Legends: Z-A, full table capture (MediaWiki API action=parse prop=wikitext, fetched " +
      FIXTURE_DATE +
      ") - https://bulbapedia.bulbagarden.net/wiki/List_of_moves_in_Pok%C3%A9mon_Legends:_Z-A",
    rowCount: rows.length,
    counts: { base: base.length, plus: plus.length, rogue: rogue.length },
    coverage: {
      baseWithoutPlus,
      plusWithoutBase,
      rogueWithoutBase
    },
    rows
  };
  mkdirSync(dirname(FIXTURE_PATH), { recursive: true });
  writeOut(FIXTURE_PATH, JSON.stringify(fixture, null, 2) + "\n", DRY_RUN);
  console.log(`${FIXTURE_PATH}: ${rows.length} rows frozen`);

  console.log("\nSeed complete.");
}

main().catch((err) => {
  handleSeedResult(err, DRY_RUN);
});
