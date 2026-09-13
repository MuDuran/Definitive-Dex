// QA gate for the seeded regional pokédexes (src/data/dex/*.json).
//
// A real regional Pokédex is NOT "species whose region of origin is X":
// it's the actual per-game entry list, which includes returning species
// from earlier generations (e.g. Onix, a Gen 1 species, is Johto
// Pokédex #62 in Gold/Silver/Crystal, and #34 in the Gen IV Sinnoh
// dexes -- both cross-checked below). This gate asserts:
//
//   1. Structural correctness of the seeded regional files: counts,
//      contiguous entryNumber, national id range, boundary entries, and
//      the specific Onix regression this milestone fixes.
//   2. A second-source cross-check against pokemondb.net's per-game
//      Pokédex pages (independent of PokeAPI): entry counts match, a
//      handful of entry numbers match, and the full species-name SET
//      matches (robust to any layout/markup differences).
//
// Gen IV dexes (M9a) sources: PokeAPI `/pokedex/{original-sinnoh,
// extended-sinnoh,updated-johto}` (live, seed-dex.mjs), cross-checked
// against pokemondb.net's per-game pages below AND against Bulbapedia
// (https://bulbapedia.bulbagarden.net/wiki/Sinnoh_Pok%C3%A9dex --
// "the Sinnoh Pokédex contains 151 Pokémon [...] Manaphy is not
// required" for original-sinnoh #151; its "Platinum expansion"
// subsection is explicitly "#152 - #210 Rotom - Giratina" for
// extended-sinnoh #210; its table lists Onix at "#034" / national
// "#0095" -- and https://bulbapedia.bulbagarden.net/wiki/Johto_Pok%C3%A9dex
// -- "The Johto Pokédex contains 256 Pokémon", its "#202 - #256
// Mantine - Celebi" subsection for updated-johto #256, and its table
// listing Onix at "#062" / national "#0095"). All three counts and
// every boundary/Onix entry number below were confirmed identical
// across PokeAPI, pokemondb, and Bulbapedia -- no adjudication needed.
//
// Gen VII dexes (M12 Stage) sources: PokeAPI `/pokedex/{original-alola,
// updated-alola}` and the Let's Go Kanto dex (`/pokedex/letsgo-kanto`)
// (live, seed-dex.mjs), cross-checked against pokemondb.net's per-game
// pages below AND against Bulbapedia's "List of Pokemon by Alola
// Pokedex number in Pokemon Sun and Moon" (302 entries, #001 Rowlet ..
// #302 Marshadow, "though only 300 are required ... Magearna and
// Marshadow are not required"), "... in Pokemon Ultra Sun and Ultra
// Moon" (403 entries, #001 Rowlet .. #403 Zeraora, "only 400 are
// required ... Magearna, Marshadow, and Zeraora [are exempt]"), and
// "List of Pokemon by Kanto Pokedex number" (Let's Go section: 153
// entries, #001 Bulbasaur .. #152 Meltan .. #153 Melmetal, "only 150 are
// required ... Mew, Meltan, and Melmetal are not required"). All three
// counts and boundary entries confirmed identical across PokeAPI and
// Bulbapedia; pokemondb's sun-moon/ultra-sun-ultra-moon pages render the
// SAME shape as X/Y's multi-section page (one page, several `<h2
// id="dex-...">` sections: a full "Alola dex" section first, then four
// per-island subsections that don't sum to the full dex on their own,
// e.g. Melemele+Akala+Ula'ula+Poni on the sun-moon page are
// 120+130+130+100=480, not 302, because islands overlap) -- confirmed
// live (2026-09-08) that section 1 ("Alola dex") is the full,
// non-overlapping regional dex matching PokeAPI's original-alola (302)
// and updated-alola (403) exactly, so `section: 1` is used below, same
// as the multi-dex X/Y page's per-region sections. pokemondb's Let's Go
// page (slug "lets-go-pikachu-eevee", NOT "lets-go-pikachu-lets-go-
// eevee", which 404s) is a plain single-section page like every
// pre-Gen-VI game.
//
// Gen V dexes (M10 Task a) sources: PokeAPI `/pokedex/{original-unova,
// updated-unova}` (live, seed-dex.mjs), cross-checked against
// pokemondb.net's per-game pages below (game slugs black-white and
// black-white-2 -- NOT "black-2-white-2", which 404s) AND against
// Bulbapedia's "List of Pokemon by Unova Pokedex number in Pokemon
// Black and White" / "... in Pokemon Black 2 and White 2" (the
// un-suffixed "Unova Pokedex" page is a disambiguation redirect to
// these two). All three sources agree: original-unova has 156 entries
// #000 victini -> #155 genesect; updated-unova has 301 entries #000
// victini -> #300 genesect. Both dexes are genuinely 0-indexed --
// Victini leads at #000, not #001 (Bulbapedia's own subsection heading:
// "#000 - #051 Victini - Scolipede") -- confirmed identical across all
// three sources, so `entriesStartAtZero` below is asserted rather than
// assumed. Returning-species proof for updated-unova: Psyduck (national
// #54) is #028, Riolu (national #447) is #033 -- both confirmed
// identical across PokeAPI/pokemondb/Bulbapedia. Pikachu is genuinely
// ABSENT from updated-unova (all three sources agree) -- not a seeding
// bug.
//
// Run with: node scripts/verify-dex.mjs

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GEN_MAX_SPECIES, NATIONAL_MAX } from "./lib/gen-config.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "src", "data", "dex");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

// Bound for the "every id in range" structural check below. NOT
// gen-config's NATIONAL_MAX -- that constant is the project's national-id
// ceiling and may advance independently of a particular regional dex.
// Earlier dexes legitimately include national ids only up to each
// generation's own species cap; this milestone includes the Gen VIII
// cap (#905) so every seeded regional file is checked against the same
// complete national fallback.
const MAX_SEEDED_NATIONAL_ID = Math.max(...Object.values(GEN_MAX_SPECIES));

function loadDex(file) {
  return JSON.parse(readFileSync(join(DATA_DIR, file), "utf8"));
}

const kanto = loadDex("kanto.json");
const originalJohto = loadDex("original-johto.json");
const hoenn = loadDex("hoenn.json");
const originalSinnoh = loadDex("original-sinnoh.json");
const extendedSinnoh = loadDex("extended-sinnoh.json");
const updatedJohto = loadDex("updated-johto.json");
const originalUnova = loadDex("original-unova.json");
const updatedUnova = loadDex("updated-unova.json");
const kalosCentral = loadDex("kalos-central.json");
const kalosCoastal = loadDex("kalos-coastal.json");
const kalosMountain = loadDex("kalos-mountain.json");
const updatedHoenn = loadDex("updated-hoenn.json");
const originalAlola = loadDex("original-alola.json");
const updatedAlola = loadDex("updated-alola.json");
const letsgoKanto = loadDex("letsgo-kanto.json");
const galar = loadDex("galar.json");
const isleOfArmor = loadDex("isle-of-armor.json");
const crownTundra = loadDex("crown-tundra.json");
const hisui = loadDex("hisui.json");
const paldea = loadDex("paldea.json");
const kitakami = loadDex("kitakami.json");
const blueberry = loadDex("blueberry.json");
const lumioseCity = loadDex("lumiose-city.json");
const hyperspace = loadDex("hyperspace.json");
const national = loadDex("national.json");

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
  { key: "hoenn", data: hoenn, expectedCount: 202 },
  { key: "original-sinnoh", data: originalSinnoh, expectedCount: 151 },
  { key: "extended-sinnoh", data: extendedSinnoh, expectedCount: 210 },
  { key: "updated-johto", data: updatedJohto, expectedCount: 256 },
  // Both Unova dexes are genuinely 0-indexed (#000 Victini leads) --
  // see the sources note above -- so their contiguity check starts at 0.
  { key: "original-unova", data: originalUnova, expectedCount: 156, entriesStartAtZero: true },
  { key: "updated-unova", data: updatedUnova, expectedCount: 301, entriesStartAtZero: true },
  { key: "kalos-central", data: kalosCentral, expectedCount: 153 },
  { key: "kalos-coastal", data: kalosCoastal, expectedCount: 153 },
  { key: "kalos-mountain", data: kalosMountain, expectedCount: 151 },
  { key: "updated-hoenn", data: updatedHoenn, expectedCount: 211 },
  { key: "original-alola", data: originalAlola, expectedCount: 302 },
  { key: "updated-alola", data: updatedAlola, expectedCount: 403 },
  { key: "letsgo-kanto", data: letsgoKanto, expectedCount: 153 },
  { key: "galar", data: galar, expectedCount: 400 },
  { key: "isle-of-armor", data: isleOfArmor, expectedCount: 211 },
  { key: "crown-tundra", data: crownTundra, expectedCount: 210 },
  { key: "hisui", data: hisui, expectedCount: 242 },
  { key: "paldea", data: paldea, expectedCount: 400 },
  { key: "kitakami", data: kitakami, expectedCount: 200 },
  { key: "blueberry", data: blueberry, expectedCount: 243 },
  // Legends: Z-A (M15-B1, staged -- no game registers these dexes yet).
  { key: "lumiose-city", data: lumioseCity, expectedCount: 232 },
  { key: "hyperspace", data: hyperspace, expectedCount: 132 }
];

for (const { key, data, expectedCount, entriesStartAtZero } of DEXES) {
  check(`${key} entry count == ${expectedCount}`, data.length === expectedCount, `got ${data.length}`);

  // entryNumber contiguous 1..N (or 0..N-1 for the Unova dexes), no
  // gaps/dupes (data is stored sorted).
  const expectedFirst = entriesStartAtZero ? 0 : 1;
  let contiguous = true;
  const seenEntryNumbers = new Set();
  const seenIds = new Set();
  let idsInRange = true;
  for (let i = 0; i < data.length; i++) {
    const e = data[i];
    if (e.entryNumber !== i + expectedFirst) contiguous = false;
    if (seenEntryNumbers.has(e.entryNumber)) contiguous = false;
    seenEntryNumbers.add(e.entryNumber);
    if (seenIds.has(e.id)) idsInRange = false; // dupes not expected within one dex
    seenIds.add(e.id);
    if (!(e.id >= 1 && e.id <= MAX_SEEDED_NATIONAL_ID)) idsInRange = false;
  }
  check(
    `${key} entryNumber contiguous ${expectedFirst}..${data.length - 1 + expectedFirst}, no dupes`,
    contiguous
  );
  check(`${key} every id within 1..${MAX_SEEDED_NATIONAL_ID}, no dupes`, idsInRange);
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
check(
  "original-sinnoh #1 == turtwig",
  originalSinnoh.find((e) => e.entryNumber === 1)?.name === "turtwig"
);
check(
  "original-sinnoh #151 == manaphy",
  originalSinnoh.find((e) => e.entryNumber === 151)?.name === "manaphy"
);
check(
  "extended-sinnoh #1 == turtwig",
  extendedSinnoh.find((e) => e.entryNumber === 1)?.name === "turtwig"
);
check(
  "extended-sinnoh #210 == giratina",
  extendedSinnoh.find((e) => e.entryNumber === 210)?.name === "giratina"
);
check(
  "updated-johto #1 == chikorita",
  updatedJohto.find((e) => e.entryNumber === 1)?.name === "chikorita"
);
check(
  "updated-johto #256 == celebi",
  updatedJohto.find((e) => e.entryNumber === 256)?.name === "celebi"
);

// Unova boundary entries + the Victini numbering fact (M10 Task a).
// Named assertion for the fact recorded in the sources note above: both
// Unova dexes are genuinely 0-indexed, so their FIRST entry is #000, not
// #001. Confirmed identical across PokeAPI's raw entry_number, pokemondb's
// "<small>#000</small>" cell, and Bulbapedia's "#000 - #051 Victini -
// Scolipede" subsection heading -- this is a real fact, not an off-by-one
// left over from the seeder.
check(
  "original-unova #000 == victini (Unova dexes are 0-indexed, not 1-indexed)",
  originalUnova.find((e) => e.entryNumber === 0)?.name === "victini"
);
check(
  "original-unova #155 == genesect",
  originalUnova.find((e) => e.entryNumber === 155)?.name === "genesect"
);
check(
  "updated-unova #000 == victini (Unova dexes are 0-indexed, not 1-indexed)",
  updatedUnova.find((e) => e.entryNumber === 0)?.name === "victini"
);
check(
  "updated-unova #300 == genesect",
  updatedUnova.find((e) => e.entryNumber === 300)?.name === "genesect"
);

// Gen VI boundary entries (M11-a), confirmed live against PokeAPI
// /pokedex/{12,13,14,15}.
check(
  "kalos-central #1 == chespin",
  kalosCentral.find((e) => e.entryNumber === 1)?.name === "chespin"
);
check(
  "kalos-central #153 == volcanion",
  kalosCentral.find((e) => e.entryNumber === 153)?.name === "volcanion"
);
check(
  "kalos-coastal #1 == drifloon",
  kalosCoastal.find((e) => e.entryNumber === 1)?.name === "drifloon"
);
check(
  "kalos-coastal #153 == moltres",
  kalosCoastal.find((e) => e.entryNumber === 153)?.name === "moltres"
);
check(
  "kalos-mountain #1 == diglett",
  kalosMountain.find((e) => e.entryNumber === 1)?.name === "diglett"
);
check(
  "kalos-mountain #151 == mewtwo",
  kalosMountain.find((e) => e.entryNumber === 151)?.name === "mewtwo"
);
check(
  "updated-hoenn #1 == treecko",
  updatedHoenn.find((e) => e.entryNumber === 1)?.name === "treecko"
);
check(
  "updated-hoenn #211 == deoxys",
  updatedHoenn.find((e) => e.entryNumber === 211)?.name === "deoxys"
);

// Central Kalos tail, #150-#153 (Haxorus + the three event mythicals),
// identical across PokeAPI, pokemondb and Bulbapedia.
check(
  "kalos-central #150 == haxorus",
  kalosCentral.find((e) => e.entryNumber === 150)?.name === "haxorus"
);
check(
  "kalos-central #151 == diancie",
  kalosCentral.find((e) => e.entryNumber === 151)?.name === "diancie"
);
check(
  "kalos-central #152 == hoopa",
  kalosCentral.find((e) => e.entryNumber === 152)?.name === "hoopa"
);

// Returning-species proof per Gen VI dex: Pikachu is Central Kalos #036
// (confirmed live against both PokeAPI and pokemondb); Kyogre/Groudon
// (national #382/#383) return in updated-hoenn at #207/#208 (confirmed
// live against pokemondb's omega-ruby-alpha-sapphire page).
check(
  "kalos-central contains returning species pikachu (#25) at #036",
  kalosCentral.find((e) => e.id === 25)?.entryNumber === 36
);
check(
  "updated-hoenn contains returning species kyogre (#382) at #207",
  updatedHoenn.find((e) => e.id === 382)?.entryNumber === 207
);
check(
  "updated-hoenn contains returning species groudon (#383) at #208",
  updatedHoenn.find((e) => e.id === 383)?.entryNumber === 208
);

// No species appears in two of the three Kalos dexes (Central/Coastal/
// Mountain are three disjoint per-game regions within X/Y, unlike the
// Sinnoh/Johto pattern above where a species CAN legitimately appear in
// more than one dex).
{
  const kalosIdSets = [
    { key: "kalos-central", ids: new Set(kalosCentral.map((e) => e.id)) },
    { key: "kalos-coastal", ids: new Set(kalosCoastal.map((e) => e.id)) },
    { key: "kalos-mountain", ids: new Set(kalosMountain.map((e) => e.id)) }
  ];
  const overlaps = [];
  for (let i = 0; i < kalosIdSets.length; i++) {
    for (let j = i + 1; j < kalosIdSets.length; j++) {
      for (const id of kalosIdSets[i].ids) {
        if (kalosIdSets[j].ids.has(id)) {
          overlaps.push(`${id} in both ${kalosIdSets[i].key} and ${kalosIdSets[j].key}`);
        }
      }
    }
  }
  check(
    "no species appears in two of the three Kalos dexes",
    overlaps.length === 0,
    overlaps.length ? overlaps.join("; ") : ""
  );
}

// Gen VII boundary entries (M12 Stage), confirmed live against PokeAPI
// /pokedex/{original-alola,updated-alola,letsgo-kanto} and against
// Bulbapedia's Alola/Kanto Pokedex list pages (see sources note above).
check(
  "original-alola #1 == rowlet",
  originalAlola.find((e) => e.entryNumber === 1)?.name === "rowlet"
);
check(
  "original-alola #302 == marshadow",
  originalAlola.find((e) => e.entryNumber === 302)?.name === "marshadow"
);
check(
  "updated-alola #1 == rowlet",
  updatedAlola.find((e) => e.entryNumber === 1)?.name === "rowlet"
);
check(
  "updated-alola #403 == zeraora",
  updatedAlola.find((e) => e.entryNumber === 403)?.name === "zeraora"
);
check(
  "letsgo-kanto #1 == bulbasaur",
  letsgoKanto.find((e) => e.entryNumber === 1)?.name === "bulbasaur"
);
check(
  "letsgo-kanto #152 == meltan",
  letsgoKanto.find((e) => e.entryNumber === 152)?.name === "meltan"
);
check(
  "letsgo-kanto #153 == melmetal",
  letsgoKanto.find((e) => e.entryNumber === 153)?.name === "melmetal"
);

// Gen VIII regional dex boundary entries (Sword/Shield base game plus
// both DLC expansions). These are the three separate lists used by the
// runtime registry, not a species-of-origin approximation: Galar starts
// with the Gen VIII starters and closes with Eternatus, Isle of Armor
// starts with the returning Kanto starter Squirtle's counterpart Slowpoke,
// and Crown Tundra starts with Snom and closes with Calyrex.
check("galar #1 == grookey", galar.find((e) => e.entryNumber === 1)?.name === "grookey");
check("galar #400 == eternatus", galar.find((e) => e.entryNumber === 400)?.name === "eternatus");
check("isle-of-armor #1 == slowpoke", isleOfArmor.find((e) => e.entryNumber === 1)?.name === "slowpoke");
check("isle-of-armor #211 == zarude", isleOfArmor.find((e) => e.entryNumber === 211)?.name === "zarude");
check("crown-tundra #1 == snom", crownTundra.find((e) => e.entryNumber === 1)?.name === "snom");
check("crown-tundra #210 == calyrex", crownTundra.find((e) => e.entryNumber === 210)?.name === "calyrex");

// Hisui dex (Legends: Arceus, M14-a) boundary entries, confirmed live
// against PokeAPI /pokedex/hisui (id 30): #1 rowlet -> #242 darkrai.
// Two mid-dex entries cross-checked live against Bulbapedia's "List of
// Pokémon by Hisui Pokédex number" (MediaWiki API, pageid 268000,
// {{rdex/Hisui|059|064|Kadabra|...}} and {{rdex/Hisui|240|490|Manaphy|...}}
// wikitext rows) as well as PokeAPI -- both sources agree exactly.
// NOTE: the plan's illustrative example ("#059 Hisuian Growlithe") does
// not hold live -- Hisui #059 is Kadabra (national #064); Hisuian
// Growlithe/Arcanine are Hisui #150/#151 (national #058/#059, i.e. their
// NATIONAL ids are 58/59, not their Hisui-dex position). Using the two
// verified entries below instead; the discrepancy is called out in the
// implementation report.
check("hisui #1 == rowlet", hisui.find((e) => e.entryNumber === 1)?.name === "rowlet");
check("hisui #242 == darkrai", hisui.find((e) => e.entryNumber === 242)?.name === "darkrai");
check(
  "hisui #059 == kadabra (national #064), verified live vs Bulbapedia",
  hisui.find((e) => e.entryNumber === 59)?.name === "kadabra" && hisui.find((e) => e.entryNumber === 59)?.id === 64
);
check(
  "hisui #240 == manaphy (national #490), verified live vs Bulbapedia",
  hisui.find((e) => e.entryNumber === 240)?.name === "manaphy" && hisui.find((e) => e.entryNumber === 240)?.id === 490
);

// Scarlet/Violet dexes (M15-A1) boundary entries, confirmed live against
// PokeAPI /pokedex/{31,32,33}: paldea #1 sprigatito -> #400 miraidon,
// kitakami #1 spinarak -> #200 ogerpon, blueberry #1 doduo -> #243
// pecharunt. Two mid-dex entries per dex cross-checked live against
// Bulbapedia's MediaWiki API ("List of Pokémon by Paldea/Kitakami/
// Blueberry Pokédex number", `{{rdex/<Region>|<entry>|<national>|<name>|...}}`
// wikitext rows) -- all six agree exactly with PokeAPI. Bulbapedia's own
// page title for the third dex is "List of Pokémon by Blueberry Pokédex
// number" (i.e. Bulbapedia calls it the "Blueberry Pokédex"); messages'
// `dex.names.blueberry` is just "Blueberry" (not "Blueberry Pokédex"),
// since `dex.headingNamed` ("{name} Pokédex") already appends the word
// "Pokédex" and would otherwise double-render it.
check("paldea #1 == sprigatito", paldea.find((e) => e.entryNumber === 1)?.name === "sprigatito");
check("paldea #400 == miraidon", paldea.find((e) => e.entryNumber === 400)?.name === "miraidon");
check(
  "paldea #150 == torkoal (national #324), verified live vs Bulbapedia",
  paldea.find((e) => e.entryNumber === 150)?.name === "torkoal" && paldea.find((e) => e.entryNumber === 150)?.id === 324
);
check(
  "paldea #200 == dedenne (national #702), verified live vs Bulbapedia",
  paldea.find((e) => e.entryNumber === 200)?.name === "dedenne" && paldea.find((e) => e.entryNumber === 200)?.id === 702
);
check("kitakami #1 == spinarak", kitakami.find((e) => e.entryNumber === 1)?.name === "spinarak");
check("kitakami #200 == ogerpon", kitakami.find((e) => e.entryNumber === 200)?.name === "ogerpon");
check(
  "kitakami #50 == swinub (national #220), verified live vs Bulbapedia",
  kitakami.find((e) => e.entryNumber === 50)?.name === "swinub" && kitakami.find((e) => e.entryNumber === 50)?.id === 220
);
check(
  "kitakami #100 == primeape (national #057), verified live vs Bulbapedia",
  kitakami.find((e) => e.entryNumber === 100)?.name === "primeape" && kitakami.find((e) => e.entryNumber === 100)?.id === 57
);
check("blueberry #1 == doduo", blueberry.find((e) => e.entryNumber === 1)?.name === "doduo");
check("blueberry #243 == pecharunt", blueberry.find((e) => e.entryNumber === 243)?.name === "pecharunt");
check(
  "blueberry #100 == excadrill (national #530), verified live vs Bulbapedia",
  blueberry.find((e) => e.entryNumber === 100)?.name === "excadrill" && blueberry.find((e) => e.entryNumber === 100)?.id === 530
);
check(
  "blueberry #150 == reuniclus (national #579), verified live vs Bulbapedia",
  blueberry.find((e) => e.entryNumber === 150)?.name === "reuniclus" && blueberry.find((e) => e.entryNumber === 150)?.id === 579
);

// Legends: Z-A dexes (M15-B1, staged -- no game registers these yet)
// boundary entries, confirmed live against PokeAPI /pokedex/{34,35}:
// lumiose-city #1 chikorita -> #232 mewtwo, hyperspace #1 mankey ->
// #132 zeraora. Both are 1-indexed. Two mid-dex entries per dex
// cross-checked live against Bulbapedia's MediaWiki API wikitext for
// "List of Pokémon by Lumiose Pokédex number" / "...by Hyperspace
// Pokédex number": most rows are `{{rdex/Lumiose|entry|national|Name|
// numTypes|Type1|Type2}}` template calls (both list pages reuse the
// same "rdex/Lumiose" template name -- confirmed live, not a copy-paste
// bug), but species with multiple forms (e.g. Vivillon's 20 pattern
// forms at Lumiose #17) are written as raw rowspan table rows instead:
// two consecutive `| rowspan="N" style="font-family:monospace,monospace"
// | #0XX` cells (entry number, then national id) followed by one
// `{{MSP/ZA|natid|Name|form=...}}` row per form. Both shapes were
// parsed (scripts run: parse-bulba.mjs in this task's scratchpad, not
// checked in) and cross-checked against PokeAPI for ALL 232 + 132
// entries with zero mismatches -- see the full-set equality check
// below. #100/#50 (lumiose) and #50/#100 (hyperspace) below are two
// template-row entries per dex, picked to avoid the Vivillon multi-form
// edge case for a simple single-species assertion.
check("lumiose-city #1 == chikorita", lumioseCity.find((e) => e.entryNumber === 1)?.name === "chikorita");
check("lumiose-city #232 == mewtwo", lumioseCity.find((e) => e.entryNumber === 232)?.name === "mewtwo");
check(
  "lumiose-city #100 == eevee (national #133), verified live vs Bulbapedia",
  lumioseCity.find((e) => e.entryNumber === 100)?.name === "eevee" && lumioseCity.find((e) => e.entryNumber === 100)?.id === 133
);
check(
  "lumiose-city #50 == garbodor (national #569), verified live vs Bulbapedia",
  lumioseCity.find((e) => e.entryNumber === 50)?.name === "garbodor" && lumioseCity.find((e) => e.entryNumber === 50)?.id === 569
);
check("hyperspace #1 == mankey", hyperspace.find((e) => e.entryNumber === 1)?.name === "mankey");
check("hyperspace #132 == zeraora", hyperspace.find((e) => e.entryNumber === 132)?.name === "zeraora");
check(
  "hyperspace #50 == chingling (national #433), verified live vs Bulbapedia",
  hyperspace.find((e) => e.entryNumber === 50)?.name === "chingling" && hyperspace.find((e) => e.entryNumber === 50)?.id === 433
);
check(
  "hyperspace #100 == maschiff (national #942), verified live vs Bulbapedia",
  hyperspace.find((e) => e.entryNumber === 100)?.name === "maschiff" && hyperspace.find((e) => e.entryNumber === 100)?.id === 942
);

// The two Z-A dexes share NO species (0 overlap) -- confirmed by direct
// set comparison against the seeded data, not assumed from PokeAPI's
// separate version_groups. This is the fact verify-availability.mjs's
// dex-union double relies on: union size == 232 + 132 == 364.
{
  const lumIds = new Set(lumioseCity.map((e) => e.id));
  const hypIds = new Set(hyperspace.map((e) => e.id));
  const overlap = [...lumIds].filter((id) => hypIds.has(id));
  check(
    "lumiose-city and hyperspace share no species (0 overlap)",
    overlap.length === 0,
    overlap.length ? `overlap ids: ${JSON.stringify(overlap)}` : ""
  );
}

// Bulbasaur (national #1) is genuinely IN the lumiose-city dex (Legends:
// Arceus/Hisui's classic-starter-callback pattern extends to Z-A too --
// confirmed live) and, like every other species, absent from hyperspace
// unless it happens to also be a hyperspace entry (it is not).
check("lumiose-city contains bulbasaur (#1)", lumioseCity.find((e) => e.id === 1) !== undefined);
check("hyperspace excludes bulbasaur (#1)", hyperspace.find((e) => e.id === 1) === undefined);

// Cross-dex containment facts (Gen VII), confirmed empirically rather
// than assumed: original-alola's 302 species are a strict SUBSET of
// updated-alola's 403 (the Ultra Sun/Ultra Moon dex is a superset that
// adds 101 more species, Zeraora among them) -- unlike the three Kalos
// dexes, which are pairwise disjoint (see the Kalos overlap check
// below). Meltan/Melmetal (national #808/#809, Let's Go-exclusive
// Mythicals) are genuinely ABSENT from both Alola dexes and present ONLY
// in letsgo-kanto -- confirmed against Bulbapedia (neither Alola list
// page includes them; the Let's Go Kanto list closes with them at
// #152/#153).
{
  const originalAlolaIds = new Set(originalAlola.map((e) => e.id));
  const updatedAlolaIds = new Set(updatedAlola.map((e) => e.id));
  const notInUpdated = [...originalAlolaIds].filter((id) => !updatedAlolaIds.has(id));
  check(
    "original-alola's species are a strict subset of updated-alola's",
    notInUpdated.length === 0,
    notInUpdated.length ? `missing from updated-alola: ${JSON.stringify(notInUpdated)}` : ""
  );
}
check(
  "original-alola excludes meltan (#808) -- Let's Go-exclusive Mythical",
  originalAlola.find((e) => e.id === 808) === undefined
);
check(
  "original-alola excludes melmetal (#809) -- Let's Go-exclusive Mythical",
  originalAlola.find((e) => e.id === 809) === undefined
);
check(
  "updated-alola excludes meltan (#808) -- Let's Go-exclusive Mythical",
  updatedAlola.find((e) => e.id === 808) === undefined
);
check(
  "updated-alola excludes melmetal (#809) -- Let's Go-exclusive Mythical",
  updatedAlola.find((e) => e.id === 809) === undefined
);
check(
  "letsgo-kanto contains meltan (#808) at #152",
  letsgoKanto.find((e) => e.id === 808)?.entryNumber === 152
);
check(
  "letsgo-kanto contains melmetal (#809) at #153",
  letsgoKanto.find((e) => e.id === 809)?.entryNumber === 153
);
check(
  "letsgo-kanto contains returning species pikachu (#25) at #025 (classic Kanto ordering, id == entryNumber for #1-151)",
  letsgoKanto.find((e) => e.id === 25)?.entryNumber === 25
);

// Returning-species proof for updated-unova: Psyduck (national #54) and
// Riolu (national #447) both return from earlier generations, confirmed
// at the same entry numbers across PokeAPI/pokemondb/Bulbapedia. Pikachu
// is genuinely ABSENT from updated-unova -- all three sources agree --
// so its absence is asserted as a fact, not silently ignored.
check(
  "updated-unova contains returning species psyduck (#54) at #028",
  updatedUnova.find((e) => e.id === 54)?.entryNumber === 28
);
check(
  "updated-unova contains returning species riolu (#447) at #033",
  updatedUnova.find((e) => e.id === 447)?.entryNumber === 33
);
check(
  "updated-unova genuinely excludes pikachu (#25) -- confirmed across all 3 sources",
  updatedUnova.find((e) => e.id === 25) === undefined
);

// Returning-species proof for the Gen IV dexes (same model as the Onix
// check below): Onix (national #95, a Gen I species) shows up in BOTH
// Sinnoh dexes at #034 -- confirmed identical across PokeAPI, pokemondb,
// and Bulapedia's Sinnoh Pokédex table ("#034" / "#0095") -- and in the
// updated Johto dex at #062, the same entry number as the classic
// original-johto Onix fact above, confirmed against Bulbapedia's Johto
// Pokédex table ("#062" / "#0095"). This is what makes these per-GAME
// dexes rather than per-region species lists: a Kanto-native species
// legitimately appears in Sinnoh- and Johto-labelled Pokédexes.
const onixOriginalSinnoh = originalSinnoh.find((e) => e.id === 95);
const onixExtendedSinnoh = extendedSinnoh.find((e) => e.id === 95);
const onixUpdatedJohto = updatedJohto.find((e) => e.id === 95);
check(
  "onix present in original-sinnoh dex at #34",
  onixOriginalSinnoh?.entryNumber === 34,
  `got ${onixOriginalSinnoh?.entryNumber}`
);
check(
  "onix present in extended-sinnoh dex at #34",
  onixExtendedSinnoh?.entryNumber === 34,
  `got ${onixExtendedSinnoh?.entryNumber}`
);
check(
  "onix present in updated-johto dex at #62",
  onixUpdatedJohto?.entryNumber === 62,
  `got ${onixUpdatedJohto?.entryNumber}`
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
// 1b. National dex (M9d, fallback for species outside every regional
// dex -- Heatran, Regigigas, Cresselia, Phione, Darkrai, Shaymin, Arceus).
// Unlike the six regional dexes, entryNumber here equals the species'
// national id for every entry (asserted by the seeder too).
// ---------------------------------------------------------------------

check(`national entry count == NATIONAL_MAX (${NATIONAL_MAX})`, national.length === NATIONAL_MAX, `got ${national.length}`);

let nationalContiguous = true;
for (let i = 0; i < national.length; i++) {
  if (national[i].id !== i + 1) nationalContiguous = false;
}
check("national entry[i].id == i+1 for every entry", nationalContiguous);

check("national #1 == bulbasaur", national.find((e) => e.id === 1)?.name === "bulbasaur");
check("national #151 == mew", national.find((e) => e.id === 151)?.name === "mew");
check("national #493 == arceus", national.find((e) => e.id === 493)?.name === "arceus");
check("national #649 == genesect", national.find((e) => e.id === 649)?.name === "genesect");
check("national #721 == volcanion", national.find((e) => e.id === 721)?.name === "volcanion");
check("national #809 == melmetal", national.find((e) => e.id === 809)?.name === "melmetal");
check("national #898 == calyrex", national.find((e) => e.id === 898)?.name === "calyrex");
check("national #905 == enamorus", national.find((e) => e.id === 905)?.name === "enamorus");
// M15-A1: NATIONAL_MAX bumped 905 -> 1025 (Gen IX, confirmed live against
// PokeAPI /generation/9, see gen-config.mjs). #1025 Pecharunt closes the
// national dex.
check("national #1025 == pecharunt", national.find((e) => e.id === 1025)?.name === "pecharunt");

// Cross-file consistency: every entry in every regional dex must agree
// with national's row for that same national id on id/name/types.
const nationalById = new Map(national.map((e) => [e.id, e]));
for (const { key, data } of DEXES) {
  let consistent = true;
  const mismatches = [];
  for (const entry of data) {
    const natEntry = nationalById.get(entry.id);
    if (
      !natEntry ||
      natEntry.id !== entry.id ||
      natEntry.name !== entry.name ||
      JSON.stringify(natEntry.types) !== JSON.stringify(entry.types)
    ) {
      consistent = false;
      mismatches.push(entry.id);
    }
  }
  check(
    `${key} entries match national dex on id/name/types`,
    consistent,
    mismatches.length ? `mismatched ids: ${JSON.stringify(mismatches)}` : ""
  );
}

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

// Values are { url, section? }. `section` (1-based) picks out ONE of
// possibly several per-region sections on a single pokemondb page -- e.g.
// https://pokemondb.net/pokedex/game/x-y renders Central/Coastal/Mountain
// Kalos as three separate sections on one page, each restarting its own
// entry numbering at #001 (confirmed live, M11-0 prep; no gen 6 dex is
// actually seeded/wired up yet, so no key below uses `section` today).
// When `section` is omitted the page is expected to have EXACTLY ONE
// section (this is asserted, not assumed -- see splitPokemonDbSections
// below); every existing single-dex page checked live has zero
// `<h2 id="dex-...">` markers at all, which counts as one section (the
// whole page).
const PDB_PAGES = {
  kanto: { url: "https://pokemondb.net/pokedex/game/red-blue-yellow" },
  "original-johto": { url: "https://pokemondb.net/pokedex/game/gold-silver-crystal" },
  hoenn: { url: "https://pokemondb.net/pokedex/game/ruby-sapphire-emerald" },
  "original-sinnoh": { url: "https://pokemondb.net/pokedex/game/diamond-pearl" },
  "extended-sinnoh": { url: "https://pokemondb.net/pokedex/game/platinum" },
  "updated-johto": { url: "https://pokemondb.net/pokedex/game/heartgold-soulsilver" },
  // NOTE: the B2W2 slug is "black-white-2", NOT "black-2-white-2" (which
  // 404s) -- confirmed live before writing this (M10 Task a).
  "original-unova": { url: "https://pokemondb.net/pokedex/game/black-white" },
  "updated-unova": { url: "https://pokemondb.net/pokedex/game/black-white-2" },
  // x-y renders all three Kalos dexes as sections on ONE page (confirmed
  // live, M11-0 prep + re-confirmed M11-a): three `<h2 id="dex-central-
  // kalos|coastal-kalos|mountain-kalos">` headings, sections of 153/153/151
  // in that order.
  "kalos-central": { url: "https://pokemondb.net/pokedex/game/x-y", section: 1 },
  "kalos-coastal": { url: "https://pokemondb.net/pokedex/game/x-y", section: 2 },
  "kalos-mountain": { url: "https://pokemondb.net/pokedex/game/x-y", section: 3 },
  // omega-ruby-alpha-sapphire is a single-section page (0 dex-h2 markers,
  // confirmed live) -- `section` omitted, same as every other single-dex
  // page in this table.
  "updated-hoenn": { url: "https://pokemondb.net/pokedex/game/omega-ruby-alpha-sapphire" },
  // sun-moon's pokemondb page renders the full 302-entry "Alola dex" as
  // its FIRST `<h2 id="dex-...">` section, followed by four per-island
  // subsections that overlap and don't sum to 302 (confirmed live,
  // 2026-09-08: Melemele 120 + Akala 130 + Ula'ula 130 + Poni 100 = 480)
  // -- same multi-section shape as X/Y's page, so `section: 1` is used
  // rather than leaving it unspecified.
  "original-alola": { url: "https://pokemondb.net/pokedex/game/sun-moon", section: 1 },
  "updated-alola": { url: "https://pokemondb.net/pokedex/game/ultra-sun-ultra-moon", section: 1 },
  // Let's Go's pokemondb slug is "lets-go-pikachu-eevee", NOT
  // "lets-go-pikachu-lets-go-eevee" (that 404s) -- confirmed live before
  // writing this. Single-section page like every pre-Gen-VI game.
  "letsgo-kanto": { url: "https://pokemondb.net/pokedex/game/lets-go-pikachu-eevee" },
  // Sword/Shield publishes the base Galar dex and each DLC dex as its own
  // single-section page. The nested slugs are live Pokémon Database pages
  // (400 / 211 / 210 entries respectively) and keep the cross-check
  // independent of our PokeAPI seeder.
  galar: { url: "https://pokemondb.net/pokedex/game/sword-shield" },
  "isle-of-armor": { url: "https://pokemondb.net/pokedex/game/sword-shield/isle-of-armor" },
  "crown-tundra": { url: "https://pokemondb.net/pokedex/game/sword-shield/crown-tundra" },
  // Legends: Arceus (M14-a). pokemondb's page is a single-section page
  // (0 dex-h2 markers, confirmed live) like every pre-Gen-VI-shaped
  // single-dex page -- 242 entries, #1 rowlet .. #242 darkrai.
  hisui: { url: "https://pokemondb.net/pokedex/game/legends-arceus" },
  // Scarlet/Violet (M15-A1). All three are single-section pages
  // (0 dex-h2 markers, confirmed live 2026-09-12, HTTP 200): base game
  // 400 entries, Teal Mask (Kitakami) 200 entries, Indigo Disk
  // (Blueberry) 243 entries -- matching PokeAPI's /pokedex/{31,32,33}
  // counts exactly.
  paldea: { url: "https://pokemondb.net/pokedex/game/scarlet-violet" },
  kitakami: { url: "https://pokemondb.net/pokedex/game/scarlet-violet/teal-mask" },
  blueberry: { url: "https://pokemondb.net/pokedex/game/scarlet-violet/indigo-disk" },
  // Legends: Z-A (M15-B1). CORRECTION to the M15-B0 spike note: pokemondb
  // DOES have Z-A pages -- the spike checked the wrong slug ("legends-za",
  // which 404s). The real slug is "legends-z-a" (hyphenated like
  // "black-white-2", not squashed), confirmed live (HTTP 200) with the
  // Hyperspace/Mega Dimension dex nested under it exactly like Sword/
  // Shield's DLC dexes above: single-section pages, 232 and 132 entries
  // respectively, matching PokeAPI and Bulbapedia exactly (see
  // docs/DATA-SOURCES.md note for M15-C).
  "lumiose-city": { url: "https://pokemondb.net/pokedex/game/legends-z-a" },
  hyperspace: { url: "https://pokemondb.net/pokedex/game/legends-z-a/mega-dimension" }
};

const ENTRY_PATTERN =
  /<small>#(\d+)<\/small><br>\s*<a class="ent-name" href="\/pokedex\/([a-z0-9-]+)">/g;

// Splits a pokemondb per-game page into per-region sections. Each region
// section on a multi-dex page (e.g. x-y) starts with its own
// `<h2 id="dex-...">` heading followed by an `infocard-list` block
// (confirmed live against https://pokemondb.net/pokedex/game/x-y, M11-0:
// three `<h2 id="dex-central-kalos|coastal-kalos|mountain-kalos">`
// headings, each immediately followed by its own
// `<div class="infocard-list infocard-list-pkmn-lg">`). A page with no
// such heading at all (every single-dex page checked live) is treated as
// one section spanning the whole page.
function splitPokemonDbSections(html) {
  const marker = /<h2 id="dex-[^"]*"[^>]*>/g;
  const starts = [...html.matchAll(marker)].map((m) => m.index);
  if (starts.length === 0) return [html];
  starts.push(html.length);
  const sections = [];
  for (let i = 0; i < starts.length - 1; i++) {
    sections.push(html.slice(starts[i], starts[i + 1]));
  }
  return sections;
}

async function fetchPokemonDbEntries(url, section) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) {
    throw new Error(`${url} -> HTTP ${res.status}`);
  }
  const html = await res.text();
  const sections = splitPokemonDbSections(html);
  if (section === undefined) {
    if (sections.length !== 1) {
      throw new Error(
        `${url}: no section specified but page has ${sections.length} dex sections -- pass a "section" for this PDB_PAGES entry`
      );
    }
  } else if (sections.length <= 1) {
    // A `section` was specified but this page genuinely has only one (or
    // zero) dex sections -- that's a config bug on the PDB_PAGES entry
    // itself (either this page stopped being multi-dex, or `section` was
    // added to an entry that never needed it), not something to silently
    // tolerate by just returning the one section anyway.
    throw new Error(`${url}: section ${section} specified but page has only ${sections.length} dex section(s)`);
  } else if (section < 1 || section > sections.length) {
    throw new Error(`${url}: section ${section} out of range (page has ${sections.length} section(s))`);
  }
  const html_ = section === undefined ? sections[0] : sections[section - 1];
  const entries = [];
  for (const match of html_.matchAll(ENTRY_PATTERN)) {
    entries.push({ entryNumber: Number(match[1]), name: match[2] });
  }
  return entries;
}

for (const { key, data } of DEXES) {
  const { url, section } = PDB_PAGES[key];
  if (OFFLINE) {
    report.push(`SKIPPED (offline): ${key} pokemondb cross-check (${url})`);
    continue;
  }
  let pdbEntries;
  try {
    pdbEntries = await fetchPokemonDbEntries(url, section);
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

// ---------------------------------------------------------------------
// 3. BDSP second source (M14-a): BDSP has no dedicated dex file -- it
// reuses original-sinnoh.json (PokeAPI ties BDSP's version group to
// pokedex id 5, the same "original-sinnoh" pokedex Diamond/Pearl use).
// This asserts that tie two ways: (a) PokeAPI's own /pokedex/5 record
// lists version group "brilliant-diamond-shining-pearl" among its
// consumers, and (b) pokemondb's independent BDSP page has the same
// 151-species name SET as original-sinnoh.json (order/markup-independent,
// same shape as the per-dex checks above).
// ---------------------------------------------------------------------
if (OFFLINE) {
  report.push("SKIPPED (offline): BDSP second-source cross-check (pokemondb + PokeAPI /pokedex/5)");
} else {
  try {
    const res = await fetch("https://pokeapi.co/api/v2/pokedex/5", { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const pokedex5 = await res.json();
    const versionGroupNames = (pokedex5.version_groups ?? []).map((vg) => vg.name);
    check(
      "PokeAPI /pokedex/5 (original-sinnoh) lists version group brilliant-diamond-shining-pearl (BDSP reuses this pokedex)",
      versionGroupNames.includes("brilliant-diamond-shining-pearl"),
      `version_groups=${JSON.stringify(versionGroupNames)}`
    );
  } catch (err) {
    check("PokeAPI /pokedex/5 version_groups fetch", false, err.message);
  }

  const bdspUrl = "https://pokemondb.net/pokedex/game/brilliant-diamond-shining-pearl";
  try {
    const pdbEntries = await fetchPokemonDbEntries(bdspUrl, undefined);
    check(
      "BDSP pokemondb entry count == 151 (== original-sinnoh.json)",
      pdbEntries.length === originalSinnoh.length,
      `pokemondb=${pdbEntries.length} original-sinnoh=${originalSinnoh.length}`
    );
    const seededNames = new Set(originalSinnoh.map((e) => e.name));
    const pdbNames = new Set(pdbEntries.map((e) => e.name));
    const missingFromSeed = [...pdbNames].filter((n) => !seededNames.has(n));
    const extraInSeed = [...seededNames].filter((n) => !pdbNames.has(n));
    check(
      "BDSP pokemondb species-name set matches original-sinnoh.json (BDSP has no dedicated dex file)",
      missingFromSeed.length === 0 && extraInSeed.length === 0,
      `missingFromSeed=${JSON.stringify(missingFromSeed)} extraInSeed=${JSON.stringify(extraInSeed)}`
    );
  } catch (err) {
    check(`BDSP pokemondb fetch (${bdspUrl})`, false, err.message);
  }
}

// ---------------------------------------------------------------------
// 4. Legends: Z-A (M15-B1) third-source cross-check: Bulbapedia's own
// list pages, parsed directly from wikitext (not pokemondb's rendered
// HTML) for a FULL entry<->species order+identity equality against every
// one of the 232 + 132 seeded entries (not a sample). This is the same
// "mixed template + raw rowspan rows" shape the M15-A1 reviewer noted
// for Scarlet/Violet's own list pages: most rows are
// `{{rdex/Lumiose|entry|national|Name|numTypes|...}}` template calls
// (both the Lumiose AND Hyperspace list pages reuse the "rdex/Lumiose"
// template name -- confirmed live), but multi-form species (Vivillon's
// patterns on the Lumiose list, at entry #17) are written as two
// consecutive monospace rowspan cells (entry number, then national id)
// followed by one `{{MSP/ZA|natid|Name|form=...}}` row per form; both
// shapes resolve to the SAME species/entry pair, so they don't inflate
// the entry count.
// ---------------------------------------------------------------------
const BULBA_PAGES = {
  "lumiose-city": "List of Pokémon by Lumiose Pokédex number",
  hyperspace: "List of Pokémon by Hyperspace Pokédex number"
};

function parseBulbapediaRdexWikitext(wikitext) {
  const lines = wikitext.split("\n");
  const bySpecies = new Map(); // entryNumber -> Set(nationalId)
  const rdexRe = /\{\{rdex\/Lumiose\|(\d+)\|(\d+)\|/;
  const monoRowspanRe = /rowspan="\d+" style="font-family:monospace,monospace" \|\s*#0*(\d+)\s*$/;
  const mspRe = /\{\{MSP\/ZA\|(\d+)\|/;
  let pendingEntry = null;
  let expectEntryNext = true; // the two monospace cells alternate: entry#, then natid# (natid ignored -- taken from MSP/ZA)
  for (const line of lines) {
    const m = rdexRe.exec(line);
    if (m) {
      const entryNum = Number(m[1]);
      const natId = Number(m[2]);
      if (!bySpecies.has(entryNum)) bySpecies.set(entryNum, new Set());
      bySpecies.get(entryNum).add(natId);
      continue;
    }
    const em = monoRowspanRe.exec(line.trim());
    if (em) {
      if (expectEntryNext) pendingEntry = Number(em[1]);
      expectEntryNext = !expectEntryNext;
      continue;
    }
    const msp = mspRe.exec(line);
    if (msp && pendingEntry != null) {
      if (!bySpecies.has(pendingEntry)) bySpecies.set(pendingEntry, new Set());
      bySpecies.get(pendingEntry).add(Number(msp[1]));
      expectEntryNext = true;
    }
  }
  const map = new Map();
  for (const [entry, natIds] of bySpecies) {
    map.set(entry, [...natIds][0]); // each entry resolves to exactly one national id (asserted by the check below)
  }
  return { map, ambiguous: [...bySpecies].filter(([, s]) => s.size > 1).map(([e]) => e) };
}

// Inline self-test of the rowspan branch above (offline, no network):
// a minimal fixture reproducing the real Lumiose list's Vivillon block
// (entry #17 written as two monospace rowspan cells -- entry number,
// then national id -- followed by one {{MSP/ZA|...}} row per pattern
// form) plus one preceding/following {{rdex/Lumiose|...}} template row,
// asserting the parser resolves entry<->id pairing correctly for both
// shapes and doesn't let the rowspan block bleed into its neighbors.
{
  const fixture = [
    "{{rdex/Lumiose|16|665|Spewpa|1|Bug}}",
    '| rowspan="2" style="font-family:monospace,monospace" | #017',
    '| rowspan="2" style="font-family:monospace,monospace" | #0666',
    "! {{MSP/ZA|0666|Vivillon|form=-Icy Snow}}",
    "! {{MSP/ZA|0666|Vivillon|form=-Polar}}",
    "{{rdex/Lumiose|18|667|Litleo|1|Fire}}"
  ].join("\n");
  const { map: fixtureMap, ambiguous: fixtureAmbiguous } = parseBulbapediaRdexWikitext(fixture);
  check(
    "rowspan-parser self-test: entry #16 (rdex template row) -> national id 665",
    fixtureMap.get(16) === 665
  );
  check(
    "rowspan-parser self-test: entry #17 (rowspan multi-form block) -> national id 666, not 17 or a monospace cell value",
    fixtureMap.get(17) === 666
  );
  check(
    "rowspan-parser self-test: entry #18 (rdex template row after the rowspan block) -> national id 667",
    fixtureMap.get(18) === 667
  );
  check(
    "rowspan-parser self-test: no entry resolves to more than one national id",
    fixtureAmbiguous.length === 0,
    fixtureAmbiguous.length ? `ambiguous=${JSON.stringify(fixtureAmbiguous)}` : ""
  );
}

if (OFFLINE) {
  report.push("SKIPPED (offline): lumiose-city Bulbapedia full-set cross-check");
  report.push("SKIPPED (offline): hyperspace Bulbapedia full-set cross-check");
} else {
  for (const [key, data] of [
    ["lumiose-city", lumioseCity],
    ["hyperspace", hyperspace]
  ]) {
    const page = BULBA_PAGES[key];
    try {
      const url = `https://bulbapedia.bulbagarden.net/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json`;
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(JSON.stringify(json.error));
      const { map: bulbaMap, ambiguous } = parseBulbapediaRdexWikitext(json.parse.wikitext["*"]);
      check(
        `${key} Bulbapedia parse resolves every entry to exactly one national id`,
        ambiguous.length === 0,
        ambiguous.length ? `ambiguous entries: ${JSON.stringify(ambiguous)}` : ""
      );
      check(
        `${key} Bulbapedia list has same entry count as seeded (${data.length})`,
        bulbaMap.size === data.length,
        `bulbapedia=${bulbaMap.size} seeded=${data.length}`
      );
      const mismatches = [];
      for (const entry of data) {
        if (bulbaMap.get(entry.entryNumber) !== entry.id) {
          mismatches.push({ entryNumber: entry.entryNumber, seeded: entry.id, bulbapedia: bulbaMap.get(entry.entryNumber) });
        }
      }
      check(
        `${key} every entry's national id matches Bulbapedia exactly (full set, not a sample)`,
        mismatches.length === 0,
        mismatches.length ? `mismatches: ${JSON.stringify(mismatches.slice(0, 10))}${mismatches.length > 10 ? "…" : ""}` : ""
      );
    } catch (err) {
      check(`${key} Bulbapedia full-set cross-check (${page})`, false, err.message);
    }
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
