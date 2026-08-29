// QA gate for the seeded regional pokédexes (src/data/dex/*.json).
//
// A real regional Pokédex is NOT "species whose region of origin is X":
// it's the actual per-game entry list, which includes returning species
// from earlier generations (e.g. Onix, a Gen 1 species, is Johto
// Pokédex #62 in Gold/Silver/Crystal). This gate asserts:
//
//   1. Structural correctness of the three seeded files: counts,
//      contiguous entryNumber, national id range, boundary entries, and
//      the specific Onix regression this milestone fixes.
//   2. A second-source cross-check against pokemondb.net's per-game
//      Pokédex pages (independent of PokeAPI): entry counts match, a
//      handful of entry numbers match, and the full species-name SET
//      matches (robust to any layout/markup differences).
//
// Run with: node scripts/verify-dex.mjs

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NATIONAL_MAX } from "./lib/gen-config.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "src", "data", "dex");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

function loadDex(file) {
  return JSON.parse(readFileSync(join(DATA_DIR, file), "utf8"));
}

const kanto = loadDex("kanto.json");
const originalJohto = loadDex("original-johto.json");
const hoenn = loadDex("hoenn.json");

let failures = 0;
const report = [];

function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

// ---------------------------------------------------------------------
// 1. Structural checks against the seeded JSON files
// ---------------------------------------------------------------------

const DEXES = [
  { key: "kanto", data: kanto, expectedCount: 151 },
  { key: "original-johto", data: originalJohto, expectedCount: 251 },
  { key: "hoenn", data: hoenn, expectedCount: 202 }
];

for (const { key, data, expectedCount } of DEXES) {
  check(`${key} entry count == ${expectedCount}`, data.length === expectedCount, `got ${data.length}`);

  // entryNumber contiguous 1..N, no gaps/dupes (data is stored sorted).
  let contiguous = true;
  const seenEntryNumbers = new Set();
  const seenIds = new Set();
  let idsInRange = true;
  for (let i = 0; i < data.length; i++) {
    const e = data[i];
    if (e.entryNumber !== i + 1) contiguous = false;
    if (seenEntryNumbers.has(e.entryNumber)) contiguous = false;
    seenEntryNumbers.add(e.entryNumber);
    if (seenIds.has(e.id)) idsInRange = false; // dupes not expected within one dex
    seenIds.add(e.id);
    if (!(e.id >= 1 && e.id <= NATIONAL_MAX)) idsInRange = false;
  }
  check(`${key} entryNumber contiguous 1..${data.length}, no dupes`, contiguous);
  check(`${key} every id within 1..${NATIONAL_MAX}, no dupes`, idsInRange);
}

// Boundary entries.
check(
  "kanto #1 == bulbasaur",
  kanto.find((e) => e.entryNumber === 1)?.name === "bulbasaur"
);
check(
  "kanto #151 == mew",
  kanto.find((e) => e.entryNumber === 151)?.name === "mew"
);
check(
  "original-johto #1 == chikorita",
  originalJohto.find((e) => e.entryNumber === 1)?.name === "chikorita"
);
check(
  "original-johto #251 == celebi",
  originalJohto.find((e) => e.entryNumber === 251)?.name === "celebi"
);
check(
  "hoenn #1 == treecko",
  hoenn.find((e) => e.entryNumber === 1)?.name === "treecko"
);
check(
  "hoenn #202 == deoxys",
  hoenn.find((e) => e.entryNumber === 202)?.name === "deoxys"
);

// The Onix regression this milestone fixes: Onix (national #95) is a
// Kanto species that ALSO shows up in the Johto dex (a returning
// species) but is absent from Hoenn's dex entirely.
const onixKanto = kanto.find((e) => e.id === 95);
const onixJohto = originalJohto.find((e) => e.id === 95);
const onixHoenn = hoenn.find((e) => e.id === 95);
check("onix present in kanto dex at #95", onixKanto?.entryNumber === 95, `got ${onixKanto?.entryNumber}`);
check("onix present in original-johto dex at #62", onixJohto?.entryNumber === 62, `got ${onixJohto?.entryNumber}`);
check("onix absent from hoenn dex", onixHoenn === undefined, `got entry ${JSON.stringify(onixHoenn)}`);

// Hoenn's dex contains returning species (Pikachu, national #25) and
// excludes at least one Gen 1/2 species that never returns (Onix).
const pikachuHoenn = hoenn.find((e) => e.id === 25);
check("hoenn dex contains returning species pikachu (#25)", pikachuHoenn !== undefined);
check("hoenn dex excludes onix (a non-returning gen 1/2 species)", onixHoenn === undefined);

// ---------------------------------------------------------------------
// 2. Second-source cross-check: pokemondb.net's per-game Pokédex pages
// ---------------------------------------------------------------------
//
// pokemondb.net publishes one combined page per version-group family
// (not per pokédex id), but each still lists exactly the entries of the
// corresponding regional dex with the same entry numbers PokeAPI uses.
// Each entry renders as:
//   <small>#NNN</small><br> <a class="ent-name" href="/pokedex/SLUG">Display Name</a>
// The href SLUG is pokemondb's URL-safe species name, which matches
// PokeAPI's species `name` field exactly (verified: nidoran-f/-m,
// farfetchd, mr-mime, ho-oh all agree) -- so slug comparison is a
// reliable, layout-independent cross-check.

const PDB_PAGES = {
  kanto: "https://pokemondb.net/pokedex/game/red-blue-yellow",
  "original-johto": "https://pokemondb.net/pokedex/game/gold-silver-crystal",
  hoenn: "https://pokemondb.net/pokedex/game/ruby-sapphire-emerald"
};

const ENTRY_PATTERN =
  /<small>#(\d+)<\/small><br>\s*<a class="ent-name" href="\/pokedex\/([a-z0-9-]+)">/g;

async function fetchPokemonDbEntries(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) {
    throw new Error(`${url} -> HTTP ${res.status}`);
  }
  const html = await res.text();
  const entries = [];
  for (const match of html.matchAll(ENTRY_PATTERN)) {
    entries.push({ entryNumber: Number(match[1]), name: match[2] });
  }
  return entries;
}

for (const { key, data } of DEXES) {
  const url = PDB_PAGES[key];
  if (OFFLINE) {
    report.push(`SKIPPED (offline): ${key} pokemondb cross-check (${url})`);
    continue;
  }
  let pdbEntries;
  try {
    pdbEntries = await fetchPokemonDbEntries(url);
  } catch (err) {
    check(`${key} pokemondb fetch (${url})`, false, err.message);
    continue;
  }

  check(
    `${key} pokemondb entry count matches seeded count`,
    pdbEntries.length === data.length,
    `pokemondb=${pdbEntries.length} seeded=${data.length} (${url})`
  );

  // Robust check: full species-name SET comparison (order/markup-independent).
  const seededNames = new Set(data.map((e) => e.name));
  const pdbNames = new Set(pdbEntries.map((e) => e.name));
  const missingFromSeed = [...pdbNames].filter((n) => !seededNames.has(n));
  const extraInSeed = [...seededNames].filter((n) => !pdbNames.has(n));
  check(
    `${key} species-name set matches pokemondb`,
    missingFromSeed.length === 0 && extraInSeed.length === 0,
    `missingFromSeed=${JSON.stringify(missingFromSeed)} extraInSeed=${JSON.stringify(extraInSeed)}`
  );

  // Spot-check a handful of parsed entry numbers against the seeded data.
  const pdbByName = new Map(pdbEntries.map((e) => [e.name, e.entryNumber]));
  const seededByName = new Map(data.map((e) => [e.name, e.entryNumber]));
  const sampleNames = [
    data[0]?.name,
    data[Math.floor(data.length / 2)]?.name,
    data[data.length - 1]?.name,
    "onix"
  ].filter(Boolean);
  for (const name of sampleNames) {
    const pdbNum = pdbByName.get(name);
    const seededNum = seededByName.get(name);
    if (pdbNum === undefined && seededNum === undefined) continue; // e.g. onix not in hoenn on either side
    check(
      `${key} entry number for ${name} matches pokemondb`,
      pdbNum === seededNum,
      `pokemondb=#${pdbNum} seeded=#${seededNum}`
    );
  }
}

console.log(report.join("\n"));

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
