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

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPokemondbAll, pickBaseForm } from "./lib/pokemondb.mjs";
import { GEN_MAX_SPECIES, TARGET_GENS } from "./lib/gen-config.mjs";
import { CACHE_DIR, ensureCacheDir } from "./lib/cache.mjs";

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "..", "src", "data", "gen");

const gen1 = JSON.parse(readFileSync(join(dataDir, "gen1.json"), "utf8"));
const gen2 = JSON.parse(readFileSync(join(dataDir, "gen2.json"), "utf8"));
const gen3 = JSON.parse(readFileSync(join(dataDir, "gen3.json"), "utf8"));
const gen4 = JSON.parse(readFileSync(join(dataDir, "gen4.json"), "utf8"));
const gen5 = JSON.parse(readFileSync(join(dataDir, "gen5.json"), "utf8"));
const gen6 = JSON.parse(readFileSync(join(dataDir, "gen6.json"), "utf8"));
const gen7 = JSON.parse(readFileSync(join(dataDir, "gen7.json"), "utf8"));
const gen8 = JSON.parse(readFileSync(join(dataDir, "gen8.json"), "utf8"));
// gen9: live data as of the M15-A5 flip (TARGET_GENS now includes 9,
// same lane as moves/type-chart). Guarded by existsSync rather than
// assumed present so this gate degrades gracefully if ever run before
// seed:gen has produced it.
const gen9Path = join(dataDir, "gen9.json");
const gen9 = existsSync(gen9Path) ? JSON.parse(readFileSync(gen9Path, "utf8")) : null;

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

// ---------------------------------------------------------------------
// Whitelist of species 387-493 (Gen IV, M9b) whose seeded gen4 stats
// legitimately differ from PokeAPI's current stats. RE-DERIVED for this
// range from the actual data diff (not copied from EXPECTED_DIFF above),
// then individually adjudicated against Bulbapedia's species pages
// (2026-08-30):
//   - Staraptor (#398): Special Defense 50 (Gens IV-V) -> 60 (Gen VI
//     onward) -- https://bulbapedia.bulbagarden.net/wiki/Staraptor_(Pok%C3%A9mon)
//     "Base stats" section, separate IV-V / VI-onward tables.
//   - Roserade (#407): Defense 55 (Gens IV-V) -> 65 (Gen VI onward) --
//     https://bulbapedia.bulbagarden.net/wiki/Roserade_(Pok%C3%A9mon)
//     "Base stats" section, same IV-V / VI-onward split.
//   - Cresselia (#488): Defense 120 -> 110 and Special Defense 130 -> 120,
//     both in Generation IX (a rare *decrease*, not a buff) --
//     https://bulbapedia.bulbagarden.net/wiki/Cresselia_(Pok%C3%A9mon)
//     "Base stats" section, separate "Generations IV-VIII" / "Generation
//     IX" tables.
// 3 species total (of 107 in the 387-493 range).
// ---------------------------------------------------------------------
const EXPECTED_DIFF_GEN4 = new Set([
  398, // Staraptor
  407, // Roserade
  488, // Cresselia
]);

// Hardcoded expectation table for the Gen IV whitelist above, mirroring
// EXPECTATIONS's role for Gen I-III: pins the exact seeded/current values
// so a future re-seed can't silently drift the whitelist's meaning.
const EXPECTATIONS_GEN4 = [
  { id: 398, name: "staraptor", stat: "spd", seeded: 50, current: 60 },
  { id: 407, name: "roserade", stat: "def", seeded: 55, current: 65 },
  { id: 488, name: "cresselia", stat: "def", seeded: 120, current: 110 },
  { id: 488, name: "cresselia", stat: "spd", seeded: 130, current: 120 },
];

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

// pickBaseForm() (scripts/lib/pokemondb.mjs, not owned by this task) only
// has a fallback for species whose "default" row on pokemondb.net carries
// a "Normal Forme"/"Normal Form" qualifier. Four Gen IV species have
// multiple pokemondb rows but no such label, and would otherwise throw:
// Burmy/Wormadam (Plant/Sandy/Trash Cloak -- Plant Cloak is the default,
// suffixless Showdown/PokeAPI key), Giratina (Altered/Origin Forme --
// Altered is the default; Origin is a separate Showdown key with its own
// baseSpecies, skipped when building `resolved`/`nameToNum` in
// seed-gen-data.mjs), and Shaymin (Land/Sky Forme -- Land is the
// default). This local override map picks the same default forme our
// seeded gen4.json and PokeAPI's /pokemon/{id} both resolve to.
const POKEMONDB_BASE_FORM_OVERRIDES = new Map([
  [412, "Plant Cloak"], // Burmy
  [413, "Plant Cloak"], // Wormadam
  [487, "Altered Forme"], // Giratina
  [492, "Land Forme"], // Shaymin
]);

function pickBaseFormGen4(rows, id) {
  const overrideLabel = POKEMONDB_BASE_FORM_OVERRIDES.get(id);
  if (overrideLabel) {
    const row = rows.find((r) => r.qualifier === overrideLabel);
    if (row) return row;
  }
  return pickBaseForm(rows);
}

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

// ---------------------------------------------------------------------
// Gen V (M10 Task b). No Gen III/IV-style stat changes exist between
// Gen IV and Gen V for pre-existing species (ids 1-493): gen5's base
// stats are asserted byte-for-byte identical to gen4's (Check 3e below,
// offline/structural, 0 mismatches). This whitelist is for the NEW
// species range (494-649, Unova) whose seeded gen5 stats differ from
// PokeAPI's CURRENT stats due to a documented later-gen buff -- derived
// from the actual data diff, then individually adjudicated against
// Bulbapedia's per-species "Base stats" section. Seven of these buffs
// land at Gen VI (species pages' "Generation V" / "Generation VI
// onward" tables; corroborated by the Gen VI article's "Twenty-eight
// Pokemon" stat-increase list, see EXPECTED_GEN5_GEN6_STAT_DIFFS below);
// the other four land at Gen VII (species pages' "Generations V-VI" /
// "Generation VII onward" tables):
//   - Stoutland (#508): Attack 100 (Gen V) -> 110 (Gen VI onward)
//   - Unfezant (#521): Attack 105 (Gen V) -> 115 (Gen VI onward)
//   - Gigalith (#526): Special Defense 70 (Gen V) -> 80 (Gen VI onward)
//   - Woobat (#527): HP 55 (Gen V-VI) -> 65 (Gen VII onward)
//   - Seismitoad (#537): Attack 85 (Gen V) -> 95 (Gen VI onward)
//   - Leavanny (#542): Special Defense 70 (Gen V) -> 80 (Gen VI onward)
//   - Scolipede (#545): Attack 90 (Gen V) -> 100 (Gen VI onward)
//   - Krookodile (#553): Defense 70 (Gen V) -> 80 (Gen VI onward)
//   - Crustle (#558): Attack 95 (Gen V-VI) -> 105 (Gen VII onward)
//   - Beartic (#614): Attack 110 (Gen V-VI) -> 130 (Gen VII onward) --
//     confirmed live via Bulbapedia (2026-09-01): "Generations V-VI"
//     table shows Attack 110, "Generation VII onward" shows 130.
//   - Cryogonal (#615): HP 70, Defense 30 (Gen V-VI) -> HP 80, Defense 50
//     (Gen VII onward) -- confirmed live via Bulbapedia (2026-09-01):
//     same V-VI / VII-onward split, two stats changed together.
// 11 species total (of 156 in the 494-649 range) -- all are the same
// "Gen V Pokemon retroactively buffed" pattern as the existing Gen
// III/IV whitelists above; Stoutland/Unfezant/Gigalith/Seismitoad/
// Leavanny/Scolipede/Krookodile land in Gen VI, Woobat/Crustle/Beartic/
// Cryogonal land in Gen VII.
// ---------------------------------------------------------------------
const EXPECTED_DIFF_GEN5 = new Set([
  508, // Stoutland
  521, // Unfezant
  526, // Gigalith
  527, // Woobat
  537, // Seismitoad
  542, // Leavanny
  545, // Scolipede
  553, // Krookodile
  558, // Crustle
  614, // Beartic
  615, // Cryogonal
]);
const EXPECTATIONS_GEN5 = [
  { id: 508, name: "stoutland", stat: "atk", seeded: 100, current: 110 },
  { id: 521, name: "unfezant", stat: "atk", seeded: 105, current: 115 },
  { id: 526, name: "gigalith", stat: "spd", seeded: 70, current: 80 },
  { id: 527, name: "woobat", stat: "hp", seeded: 55, current: 65 },
  { id: 537, name: "seismitoad", stat: "atk", seeded: 85, current: 95 },
  { id: 542, name: "leavanny", stat: "spd", seeded: 70, current: 80 },
  { id: 545, name: "scolipede", stat: "atk", seeded: 90, current: 100 },
  { id: 553, name: "krookodile", stat: "def", seeded: 70, current: 80 },
  { id: 558, name: "crustle", stat: "atk", seeded: 95, current: 105 },
  { id: 614, name: "beartic", stat: "atk", seeded: 110, current: 130 },
  { id: 615, name: "cryogonal", stat: "hp", seeded: 70, current: 80 },
  { id: 615, name: "cryogonal", stat: "def", seeded: 30, current: 50 },
];

// ---------------------------------------------------------------------
// Gen VI (M11 Task b). Bulbapedia's "Generation VI" article
// (https://bulbapedia.bulbagarden.net/wiki/Generation_VI, "Advances in
// gameplay" -> "Alterations from Generation V" section, fetched live
// 2026-09-08 via the MediaWiki API) states plainly: "Twenty-eight
// Pokemon from earlier generations receive a 10-point increase in one
// of their base stats" -- Butterfree, Beedrill, Pidgeot, Raichu,
// Nidoqueen, Nidoking, Clefable, Wigglytuff, Vileplume, Poliwrath,
// Alakazam, Victreebel, Golem, Ampharos, Bellossom, Azumarill, Jumpluff,
// Beautifly, Exploud, Staraptor, Roserade, Stoutland, Unfezant,
// Gigalith, Seismitoad, Leavanny, Scolipede, Krookodile -- plus
// "Pikachu receives a 10-point increase each in two of its base stats".
// 28 + 1 = 29 species. Cross-checked against the ACTUAL diff between
// seeded gen5.json and gen6.json (Showdown's gen5-mod vs gen6-mod
// snapshots, ids 1-649): 29 ids differ, an EXACT match with this
// enumeration (see assertStatDiffs(5, 6, ...) below) -- no reconciliation
// needed, both sources agree.
//
// IMPORTANT DISAGREEMENT WITH THIS PROJECT'S OWN M10 DATA: this directly
// contradicts EXPECTED_DIFF_GEN5's header comment above, which cites
// Stoutland/Unfezant/Gigalith/Seismitoad/Leavanny/Scolipede/Krookodile
// as unchanged from Gen V to Gen VI ("Generations V-VI" table, changing
// only at "Generation VII onward"). Re-checked live just now: Stoutland's
// own Bulbapedia page ("Base stats" section) shows two separate tables,
// "Generation V" (Attack 100) and "Generation VI onward" (Attack 110) --
// i.e. the buff lands at Gen VI, not Gen VII. The Gen VI category page's
// "Twenty-eight Pokemon" list corroborates this for all seven species.
// EXPECTED_DIFF_GEN5 above remains functionally correct (it only asserts
// gen5.json's stat differs from PokeAPI's CURRENT value, which is true
// regardless of which later generation the buff actually landed in), but
// its citation text is wrong and should be corrected in a future pass --
// disclosed here per the task's instruction to report disagreements
// rather than silently resolve them, without expanding this task's scope
// to rewrite that unrelated comment block.
// ---------------------------------------------------------------------
const EXPECTED_GEN5_GEN6_STAT_DIFFS = new Set([
  12, 15, 18, 25, 26, 31, 34, 36, 40, 45, 62, 65, 71, 76, 181, 182, 184, 189, 267, 295, 398, 407, 508, 521, 526, 537,
  542, 545, 553,
]);

// ---------------------------------------------------------------------
// Whitelist of species (full 1-721 range, NOT just the new 650-721
// species) whose seeded gen6 stats legitimately differ from PokeAPI's
// CURRENT stats -- unlike the gen4/gen5 blocks above, gen6 can't reuse
// the "only check the NEW species range" shortcut, because gen6.json's
// own values for PRE-EXISTING species (1-649) are not guaranteed to
// equal gen5's (see EXPECTED_GEN5_GEN6_STAT_DIFFS just above -- 29 of
// them genuinely differ). Derived from the actual diff between gen6.json
// and PokeAPI's current stats (27 species), each already a documented
// Gen VII+ change:
//   - Arbok/Dugtrio/Farfetch'd/Dodrio/Electrode/Exeggutor/Noctowl/
//     Ariados/Qwilfish/Magcargo/Corsola/Mantine/Swellow/Pelipper/
//     Masquerain/Delcatty/Volbeat/Illumise/Lunatone/Solrock/Chimecho:
//     the same Gen VII (Sun/Moon) "underused Pokemon buffed" wave already
//     whitelisted against gen3.json in EXPECTED_DIFF above (these species
//     predate Gen VI, so their gen6 value is unaffected by the Gen VI
//     buff wave and stays at its pre-VII value, same as gen3/gen4/gen5).
//   - Woobat (#527) / Crustle (#558) / Beartic (#614) / Cryogonal (#615):
//     already whitelisted against gen5.json in EXPECTED_DIFF_GEN5 above,
//     for the same reason (their buff lands after Gen VI too).
//   - Cresselia (#488): the Gen IX defense nerf, already whitelisted
//     against gen4.json in EXPECTED_DIFF_GEN4 above.
//   - Aegislash-Shield (#681): a genuinely NEW Gen VI species whose
//     Defense/Special Defense were later reduced 150 -> 140 (Generation
//     VIII, Sword/Shield-era power-level pass) -- confirmed live via
//     PokeAPI /pokemon/681 (current: def=140, spd=140) vs our seeded
//     gen6 value (150/150, matching Showdown's gen6 mod).
// 27 species total (of 721).
// ---------------------------------------------------------------------
const EXPECTED_DIFF_GEN6 = new Set([
  24, 51, 83, 85, 101, 103, 164, 168, 211, 219, 222, 226, 277, 279, 284, 301, 313, 314, 337, 338, 358, 488, 527, 558,
  614, 615, 681,
]);
const EXPECTATIONS_GEN6 = [
  { id: 164, name: "noctowl", stat: "spa", seeded: 76, current: 86 },
  { id: 488, name: "cresselia", stat: "def", seeded: 120, current: 110 },
  { id: 681, name: "aegislash", stat: "def", seeded: 150, current: 140 },
];

// ---------------------------------------------------------------------
// Gen VII (M12, now live in TARGET_GENS -- TARGET_GENS is [1..7] as of
// the M12 flip). Enumerated from Bulbapedia's
// "Category:Pokemon whose base stats changed in Generation VII" (fetched
// live 2026-09-08 via the MediaWiki API's categorymembers list, NOT read
// off the gen6.json/gen7.json diff first -- per this task's "enumerate
// from the source, don't trust the diff" rule): 26 members -- Alakazam,
// Arbok, Ariados, Beartic, Chimecho, Corsola, Crustle, Cryogonal,
// Delcatty, Dodrio, Dugtrio, Electrode, Exeggutor, Farfetch'd, Illumise,
// Lunatone, Magcargo, Mantine, Masquerain, Noctowl, Pelipper, Qwilfish,
// Solrock, Swellow, Volbeat, Woobat.
//
// SOURCE TRAP CAUGHT (disclosed per the task's instruction to report
// disagreements): Alakazam is the ONE member of that 26 whose BASE form
// did not actually change in Generation VII -- its own page
// (Alakazam_(Pokemon), "Base stats" section) shows the split is
// "Generation I to V" SpD 85 -> "Generation VI onwards" SpD 95 (i.e. the
// Gen V->VI wave already captured by EXPECTED_GEN5_GEN6_STAT_DIFFS
// above); Alakazam's page ALSO documents a SEPARATE Mega Alakazam
// SpD change, "Mega Alakazam Generation VI" 95 -> "Mega Alakazam
// Generation VII" 105 -- that Mega-only change is almost certainly why
// the wiki categorization tool put the base species page in this
// category, even though this project doesn't model Mega Evolution
// (species-level only until M16) and Alakazam's own seeded gen6/gen7
// stats are correctly byte-identical. Confirmed empirically: gen6.json
// and gen7.json agree on Alakazam's stats (spd:95 in both) -- so
// Alakazam is EXCLUDED from the 25-species whitelist below, with the
// category's other 25 members individually spot-checked against their
// own species pages (Arbok, Dugtrio confirmed live; the rest corroborated
// by the value-for-value match against the actual gen6/gen7 diff, which
// is now a confirming cross-check rather than the primary source).
// 25 species total.
// ---------------------------------------------------------------------
const EXPECTED_GEN6_GEN7_STAT_DIFFS = new Set([
  24, 51, 83, 85, 101, 103, 164, 168, 211, 219, 222, 226, 277, 279, 284, 301, 313, 314, 337, 338, 358, 527, 558, 614,
  615,
]);
// Unlike EXPECTATIONS_GEN4/5/6 (which assert seeded !== current, because
// the species' buff hasn't landed yet at that gen), the Gen VII wave
// LANDS at gen7 itself -- so for these five, gen7.json's seeded value
// already EQUALS PokeAPI's current value (the whole point of Check 3i's
// assertStatDiffs(6, 7, ...) above is that gen6 still holds the old
// value and gen7 already holds the new one). This table therefore
// asserts gen7 == expected (== current), not seeded !== current.
const EXPECTATIONS_GEN7 = [
  { id: 24, name: "arbok", stat: "atk", value: 95 },
  { id: 51, name: "dugtrio", stat: "atk", value: 100 },
  { id: 83, name: "farfetchd", stat: "atk", value: 90 },
  { id: 558, name: "crustle", stat: "atk", value: 105 },
  { id: 614, name: "beartic", stat: "atk", value: 130 },
];

// Minior (#774) species-default-forme fix (M12 Stage 2). Was previously
// a KNOWN_SEEDER_BUGS_GEN7 disclosed WARNING (seed-gen-data.mjs's "no
// baseSpecies == the base forme" heuristic was picking Showdown's bare
// `minior` entry, Core Form's stats hp 60 atk 100 def 60 spa 100 spd 60
// spe 120, instead of Meteor Form -- the species' canonical Pokedex/
// overworld appearance AND PokeAPI's own `is_default` variety for
// species 774, "minior-red-meteor" -- hp 60 atk 60 def 100 spa 60 spd
// 100 spe 60, confirmed against Bulbapedia's Minior_(Pokemon) "Base
// stats" section). Root cause: Showdown's `miniormeteor` entry carries
// `baseSpecies: "Minior"` AND `battleOnly: "Minior"` -- it models Meteor
// Form as the "alternate"/derived forme for battle-mechanics purposes
// (Minior starts battle as Meteor and shatters into Core at 50% HP)
// even though Meteor is the one shown everywhere else. Fixed at the
// seeder level: seed-gen-data.mjs now overrides id 774's baseStats with
// `miniormeteor`'s values (abilities are identical between forms, so no
// ability override needed). Now asserted as a hard, named expectation
// below rather than a disclosed WARNING -- if the seeder or Showdown's
// upstream data ever regresses this, it must be a hard FAIL again, not
// silently re-absorbed into KNOWN_SEEDER_BUGS_GEN7.
// Intentionally empty -- do not repopulate as an escape hatch. A new
// gen7-stat-diff mismatch belongs in EXPECTED_DIFF_GEN7 (if it's a real,
// citable generational stat change) or fixed at the seeder level (if
// it's a bug, per the Minior precedent above); it must never be silently
// downgraded to a WARN by adding its id back to this set.
const KNOWN_SEEDER_BUGS_GEN7 = new Set();
{
  const minior = gen7.find((p) => p.id === 774);
  const expected = { hp: 60, atk: 60, def: 100, spa: 60, spd: 100, spe: 60 };
  const ok = minior && Object.entries(expected).every(([k, v]) => minior.stats[k] === v);
  const line = `gen7 #774 minior       Meteor Form stats === ${JSON.stringify(expected)}, got ${JSON.stringify(minior?.stats)}`;
  if (ok) { pass(line); } else { fail(line); }
}

if (OFFLINE) {
  report.push("SKIPPED (offline): PokeAPI cross-check (stats agreement, hardcoded expectations)");
  report.push("SKIPPED (offline): Gen VI (1-721) PokeAPI cross-check (stats agreement, hardcoded expectations)");
  report.push("SKIPPED (offline): Gen VI (650-721) pokemondb.net 3rd-source cross-check (stats)");
  report.push("SKIPPED (offline): Gen VII (722-809) PokeAPI cross-check (stats agreement, hardcoded expectations)");
  report.push("SKIPPED (offline): Gen VII (722-809) pokemondb.net 3rd-source cross-check (stats)");
  report.push("SKIPPED (offline): Gen VIII (810-905) PokeAPI cross-check (stats agreement)");
  report.push("SKIPPED (offline): pokemondb.net 3rd-source cross-check (stats and types)");
  report.push("SKIPPED (offline): Gen IV (387-493) PokeAPI cross-check (stats agreement, hardcoded expectations)");
  report.push("SKIPPED (offline): Gen IV (387-493) pokemondb.net 3rd-source cross-check (stats)");
  report.push("SKIPPED (offline): Gen V (494-649) PokeAPI cross-check (stats agreement, hardcoded expectations)");
  report.push("SKIPPED (offline): Gen V (494-649) pokemondb.net 3rd-source cross-check (stats)");
} else {
  // -- Deliverable 1 setup: fetch all 386 gen-3 species from PokeAPI ------
  const apiById = new Map();
  await pool(gen3, 8, async (p) => {
    const data = await fetchPokemon(p.id);
    apiById.set(p.id, data);
  });

  // Extend to the Gen IV range (387-493, M9b). Bound is GEN_MAX_SPECIES[3]
  // (the Gen III species cap, i.e. "everything NOT already covered by the
  // gen3 loop above") -- NOT NATIONAL_MAX. Since M9c part 2 bumped
  // NATIONAL_MAX to 493 (the project's new national-id ceiling), it no
  // longer equals "the Gen III species cap"; this call site always meant
  // the latter, so it now reads GEN_MAX_SPECIES[3] directly (see the
  // audit note on NATIONAL_MAX in gen-config.mjs).
  const gen4ExtraIds = gen4.filter((p) => p.id > GEN_MAX_SPECIES[3]).map((p) => p.id);
  await pool(gen4ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });

  // Gen V range (494-649, M10 Task b), same reasoning as the Gen IV
  // extension above -- bound is GEN_MAX_SPECIES[4], "everything NOT
  // already covered by gen3/gen4".
  const gen5ExtraIds = gen5.filter((p) => p.id > GEN_MAX_SPECIES[4]).map((p) => p.id);
  await pool(gen5ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });

  // Gen VI range (650-721, M11 Task b), same reasoning -- bound is
  // GEN_MAX_SPECIES[5], "everything NOT already covered by gen3/gen4/gen5".
  const gen6ExtraIds = gen6.filter((p) => p.id > GEN_MAX_SPECIES[5]).map((p) => p.id);
  await pool(gen6ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });

  // Gen VII range (722-809, M12 Stage), same reasoning -- bound is
  // GEN_MAX_SPECIES[6], "everything NOT already covered by gen3-gen6".
  const gen7ExtraIds = gen7.filter((p) => p.id > GEN_MAX_SPECIES[6]).map((p) => p.id);
  await pool(gen7ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });

  // Gen VIII range (810-905), same reasoning as the earlier extensions.
  const gen8ExtraIds = gen8.filter((p) => p.id > GEN_MAX_SPECIES[7]).map((p) => p.id);
  await pool(gen8ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
  });

  // Gen IX range (906-1025, M15-A2), same reasoning as the earlier
  // extensions -- bound is GEN_MAX_SPECIES[8].
  const gen9ExtraIds = gen9 ? gen9.filter((p) => p.id > GEN_MAX_SPECIES[8]).map((p) => p.id) : [];
  await pool(gen9ExtraIds, 8, async (id) => {
    apiById.set(id, await fetchPokemon(id));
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

  // -- Check 1b: Gen IV (387-493) agreement / whitelist -------------------
  // Mirrors Check 1 above but scoped to the new M9b species range, using
  // EXPECTED_DIFF_GEN4 (re-derived, not copied, from EXPECTED_DIFF -- see
  // its header comment).
  const gen4Range = gen4.filter((p) => p.id > GEN_MAX_SPECIES[3]);
  let agreementCountGen4 = 0;
  const actualDiffsGen4 = [];
  for (const p of gen4Range) {
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== apiStats[apiKey]) {
        changed.push(`${seedKey}: ${p.stats[seedKey]}->${apiStats[apiKey]}`);
      }
    }
    if (changed.length === 0) {
      agreementCountGen4++;
    } else {
      actualDiffsGen4.push({ id: p.id, name: p.name, changed });
    }
  }

  for (const d of actualDiffsGen4) {
    if (EXPECTED_DIFF_GEN4.has(d.id)) {
      pass(`gen4-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} whitelisted (${d.changed.join(", ")})`);
    } else {
      fail(`gen4-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} NOT in whitelist (${d.changed.join(", ")})`);
    }
  }
  const actualDiffIdsGen4 = new Set(actualDiffsGen4.map((d) => d.id));
  for (const id of EXPECTED_DIFF_GEN4) {
    if (!actualDiffIdsGen4.has(id)) {
      fail(`gen4-stat-diff #${String(id).padStart(3, "0")} whitelisted but no longer differs from PokeAPI (stale whitelist entry)`);
    }
  }
  pass(`gen4 agreement: ${agreementCountGen4}/${gen4Range.length} species (387-493) have seeded gen4 stats == PokeAPI current stats`);
  pass(`gen4 documented differences: ${actualDiffsGen4.length} species (whitelist size ${EXPECTED_DIFF_GEN4.size})`);

  // -- Check 1c: Gen V (494-649) agreement / whitelist --------------------
  const gen5Range = gen5.filter((p) => p.id > GEN_MAX_SPECIES[4]);
  let agreementCountGen5 = 0;
  const actualDiffsGen5 = [];
  for (const p of gen5Range) {
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== apiStats[apiKey]) {
        changed.push(`${seedKey}: ${p.stats[seedKey]}->${apiStats[apiKey]}`);
      }
    }
    if (changed.length === 0) {
      agreementCountGen5++;
    } else {
      actualDiffsGen5.push({ id: p.id, name: p.name, changed });
    }
  }

  for (const d of actualDiffsGen5) {
    if (EXPECTED_DIFF_GEN5.has(d.id)) {
      pass(`gen5-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} whitelisted (${d.changed.join(", ")})`);
    } else {
      fail(`gen5-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} NOT in whitelist (${d.changed.join(", ")})`);
    }
  }
  const actualDiffIdsGen5 = new Set(actualDiffsGen5.map((d) => d.id));
  for (const id of EXPECTED_DIFF_GEN5) {
    if (!actualDiffIdsGen5.has(id)) {
      fail(`gen5-stat-diff #${String(id).padStart(3, "0")} whitelisted but no longer differs from PokeAPI (stale whitelist entry)`);
    }
  }
  pass(`gen5 agreement: ${agreementCountGen5}/${gen5Range.length} species (494-649) have seeded gen5 stats == PokeAPI current stats`);
  pass(`gen5 documented differences: ${actualDiffsGen5.length} species (whitelist size ${EXPECTED_DIFF_GEN5.size})`);

  // -- Check 1d: Gen VI FULL RANGE (1-721) agreement / whitelist -----------
  // Unlike Check 1b/1c above (which only re-check each gen's own NEW
  // species range, relying on assertStatDiffs(genA-1, genA, {}) to prove
  // the shared range is byte-identical to the prior gen), gen6 can't take
  // that shortcut: gen5 != gen6 for 29 pre-existing ids (see
  // EXPECTED_GEN5_GEN6_STAT_DIFFS above), so gen6's own vs-PokeAPI-current
  // agreement has to be re-derived over the FULL range, not assumed
  // inherited from gen5's Check 1c result.
  let agreementCountGen6 = 0;
  const actualDiffsGen6 = [];
  for (const p of gen6) {
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== apiStats[apiKey]) {
        changed.push(`${seedKey}: ${p.stats[seedKey]}->${apiStats[apiKey]}`);
      }
    }
    if (changed.length === 0) {
      agreementCountGen6++;
    } else {
      actualDiffsGen6.push({ id: p.id, name: p.name, changed });
    }
  }

  for (const d of actualDiffsGen6) {
    if (EXPECTED_DIFF_GEN6.has(d.id)) {
      pass(`gen6-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} whitelisted (${d.changed.join(", ")})`);
    } else {
      fail(`gen6-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} NOT in whitelist (${d.changed.join(", ")})`);
    }
  }
  const actualDiffIdsGen6 = new Set(actualDiffsGen6.map((d) => d.id));
  for (const id of EXPECTED_DIFF_GEN6) {
    if (!actualDiffIdsGen6.has(id)) {
      fail(`gen6-stat-diff #${String(id).padStart(3, "0")} whitelisted but no longer differs from PokeAPI (stale whitelist entry)`);
    }
  }
  pass(`gen6 agreement: ${agreementCountGen6}/${gen6.length} species (1-721) have seeded gen6 stats == PokeAPI current stats`);
  pass(`gen6 documented differences: ${actualDiffsGen6.length} species (whitelist size ${EXPECTED_DIFF_GEN6.size})`);

  // -- Check 1e: Gen VII FULL RANGE (1-809) agreement / whitelist ----------
  // Same full-range shape as Check 1d (gen6 can't take the "only check the
  // new species range" shortcut, and neither can gen7): EXPECTED_DIFF_GEN6
  // (the 27-species Gen VII+/VIII/IX wave already whitelisted against
  // gen6.json) is a SUBSET of what should still show up here, since none
  // of those documented differences resolve between gen6 and gen7 --
  // Cresselia's Gen IX nerf and Aegislash's Gen VIII nerf both postdate
  // Gen VII, so gen7.json still carries the SAME (pre-nerf) values as
  // gen6.json for those two ids, same as gen3-gen6 did. The NEW wave here
  // is EXPECTED_GEN6_GEN7_STAT_DIFFS (25 species whose stats change AT
  // Gen VII, i.e. gen6.json still holds the old value but gen7.json and
  // PokeAPI's current value now agree) -- so the full gen7 whitelist is
  // EXPECTED_DIFF_GEN6 UNION EXPECTED_GEN6_GEN7_STAT_DIFFS, with the
  // Gen-VII-wave ids removed from EXPECTED_DIFF_GEN6's carry-forward
  // membership requirement (they now agree with PokeAPI current, so they
  // stop differing from it) -- note EXPECTED_DIFF_GEN6 already excludes
  // Alakazam per the source-trap note above, so no id appears in both
  // sets.
  const EXPECTED_DIFF_GEN7 = new Set([
    ...[...EXPECTED_DIFF_GEN6].filter((id) => !EXPECTED_GEN6_GEN7_STAT_DIFFS.has(id)),
  ]);
  let agreementCountGen7 = 0;
  const actualDiffsGen7 = [];
  for (const p of gen7) {
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== apiStats[apiKey]) {
        changed.push(`${seedKey}: ${p.stats[seedKey]}->${apiStats[apiKey]}`);
      }
    }
    if (changed.length === 0) {
      agreementCountGen7++;
    } else {
      actualDiffsGen7.push({ id: p.id, name: p.name, changed });
    }
  }

  for (const d of actualDiffsGen7) {
    if (KNOWN_SEEDER_BUGS_GEN7.has(d.id)) {
      report.push(
        `WARN gen7-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} known seeder bug, disclosed above, not a documented generational change (${d.changed.join(", ")})`
      );
      warnings++;
    } else if (EXPECTED_DIFF_GEN7.has(d.id)) {
      pass(`gen7-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} whitelisted (${d.changed.join(", ")})`);
    } else {
      fail(`gen7-stat-diff #${String(d.id).padStart(3, "0")} ${d.name.padEnd(12)} NOT in whitelist (${d.changed.join(", ")})`);
    }
  }
  const actualDiffIdsGen7 = new Set(actualDiffsGen7.map((d) => d.id));
  for (const id of EXPECTED_DIFF_GEN7) {
    if (!actualDiffIdsGen7.has(id)) {
      fail(`gen7-stat-diff #${String(id).padStart(3, "0")} whitelisted but no longer differs from PokeAPI (stale whitelist entry)`);
    }
  }
  pass(`gen7 agreement: ${agreementCountGen7}/${gen7.length} species (1-809) have seeded gen7 stats == PokeAPI current stats`);
  pass(`gen7 documented differences: ${actualDiffsGen7.length} species (whitelist size ${EXPECTED_DIFF_GEN7.size})`);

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

  // -- Check 2b: Gen IV hardcoded expectation table -----------------------
  for (const e of EXPECTATIONS_GEN4) {
    const p = gen4.find((x) => x.id === e.id);
    const api = apiById.get(e.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const seededVal = p.stats[e.stat];
    const currentVal = apiStats[STAT_API_KEY[e.stat]];
    const ok = p.name === e.name && seededVal === e.seeded && currentVal === e.current && seededVal !== currentVal;
    const line = `gen4-expect #${String(e.id).padStart(3, "0")} ${e.name.padEnd(10)} ${e.stat}: seeded=${seededVal} (want ${e.seeded}) current=${currentVal} (want ${e.current})`;
    if (ok) { pass(line); } else { fail(line); }
  }

  // -- Check 2c: Gen V hardcoded expectation table ------------------------
  for (const e of EXPECTATIONS_GEN5) {
    const p = gen5.find((x) => x.id === e.id);
    const api = apiById.get(e.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const seededVal = p.stats[e.stat];
    const currentVal = apiStats[STAT_API_KEY[e.stat]];
    const ok = p.name === e.name && seededVal === e.seeded && currentVal === e.current && seededVal !== currentVal;
    const line = `gen5-expect #${String(e.id).padStart(3, "0")} ${e.name.padEnd(10)} ${e.stat}: seeded=${seededVal} (want ${e.seeded}) current=${currentVal} (want ${e.current})`;
    if (ok) { pass(line); } else { fail(line); }
  }

  // -- Check 2d: Gen VI hardcoded expectation table -----------------------
  for (const e of EXPECTATIONS_GEN6) {
    const p = gen6.find((x) => x.id === e.id);
    const api = apiById.get(e.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const seededVal = p.stats[e.stat];
    const currentVal = apiStats[STAT_API_KEY[e.stat]];
    const ok = p.name === e.name && seededVal === e.seeded && currentVal === e.current && seededVal !== currentVal;
    const line = `gen6-expect #${String(e.id).padStart(3, "0")} ${e.name.padEnd(10)} ${e.stat}: seeded=${seededVal} (want ${e.seeded}) current=${currentVal} (want ${e.current})`;
    if (ok) { pass(line); } else { fail(line); }
  }

  // -- Check 2e: Gen VII hardcoded expectation table -----------------------
  // See EXPECTATIONS_GEN7's header comment: gen7 == current for this wave
  // (the buff lands AT gen7), so this asserts gen7's seeded value directly
  // rather than the seeded-!==-current shape used by Check 2/2b/2c/2d.
  for (const e of EXPECTATIONS_GEN7) {
    const p = gen7.find((x) => x.id === e.id);
    const api = apiById.get(e.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const seededVal = p.stats[e.stat];
    const currentVal = apiStats[STAT_API_KEY[e.stat]];
    const ok = p.name === e.name && seededVal === e.value && currentVal === e.value;
    const line = `gen7-expect #${String(e.id).padStart(3, "0")} ${e.name.padEnd(10)} ${e.stat}: gen7=${seededVal} current=${currentVal} (want ${e.value})`;
    if (ok) { pass(line); } else { fail(line); }
  }

  // -- Check 3rd-source: pokemondb.net/pokedex/all cross-check ------------
  // Third independent source (policy: docs/DATA-SOURCES.md "Verification
  // policy"). Extended to GEN_MAX_SPECIES[4] (493) in M9b to also cover
  // the new Gen IV species range (387-493); pokemondb.mjs's parser is
  // generation-agnostic (see its header comment) so no change was needed
  // there, only a wider maxId here. Extended again to GEN_MAX_SPECIES[6]
  // (721) in M11 Task b for the new Gen VI Kalos range, and to
  // GEN_MAX_SPECIES[7] (809) in M12 Stage for the new Gen VII Alola range.
  // M15-A2: widened to GEN_MAX_SPECIES[9] (1025) so the Gen IX range
  // (906-1025) gets the same pokemondb third-source cross-check as every
  // prior generation ("as the other gens do", per the M15-A2 task spec).
  const pokemondbById = await fetchPokemondbAll({ minId: 1, maxId: gen9 ? GEN_MAX_SPECIES[9] : GEN_MAX_SPECIES[7] });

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

  // -- Check 3rd-source (Gen IV range, 387-493): pokemondb agreement ------
  let threeSourceAgreementCountGen4 = 0;
  for (const p of gen4Range) {
    if (actualDiffIdsGen4.has(p.id)) continue; // handled in the whitelisted-diff pass below
    const rows = pokemondbById.get(p.id);
    if (!rows) {
      fail(`pokemondb-3src-gen4 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseFormGen4(rows, p.id);
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== pdb.stats[seedKey]) {
        changed.push(`${seedKey}: seeded=${p.stats[seedKey]} pokeapi=${apiStats[apiKey]} pokemondb=${pdb.stats[seedKey]}`);
      }
    }
    if (changed.length === 0) {
      threeSourceAgreementCountGen4++;
    } else {
      fail(
        `pokemondb-3src-gen4 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} disagrees with pokemondb (seeded/pokeapi agree with each other): ${changed.join(", ")}`
      );
    }
  }
  pass(
    `gen4 three-source agreement: ${threeSourceAgreementCountGen4}/${gen4Range.length - actualDiffIdsGen4.size} non-whitelisted species (387-493) have seeded gen4 == PokeAPI current == pokemondb base-form stats`
  );

  // For the 3 Gen-IV-range whitelisted species, pokemondb should agree
  // with PokeAPI's CURRENT stats -- same corroboration logic as the Gen
  // I-III whitelist-3src pass above (pokemondb is current-only, it
  // corroborates PokeAPI's current value, never adjudicates history).
  for (const d of actualDiffsGen4) {
    if (!EXPECTED_DIFF_GEN4.has(d.id)) continue; // already reported as a hard FAIL above
    const p = gen4.find((x) => x.id === d.id);
    const api = apiById.get(d.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const rows = pokemondbById.get(d.id);
    if (!rows) {
      fail(`pokemondb-whitelist-gen4 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseFormGen4(rows, d.id);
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
      report.push(`NOTE/PASS whitelist-3src-gen4 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} ${summary}`);
    } else {
      fail(`whitelist-3src-gen4 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} pokemondb doesn't match PokeAPI current: ${mismatches.join(", ")}`);
    }
  }

  // -- Check 3rd-source (Gen V range, 494-649): pokemondb agreement -------
  const POKEMONDB_BASE_FORM_OVERRIDES_GEN5 = new Map([
    // Basculin (#550): Red-Striped/Blue-Striped/White-Striped Forms, none
    // labeled "Normal Forme/Form" -- Red-Striped is the default, suffixless
    // Showdown/PokeAPI key (confirmed: PokeAPI's base /pokemon/550 variety
    // is "basculin-red-striped").
    [550, "Red-Striped Form"],
    // Darmanitan (#555): Standard Mode is the default, suffixless key
    // (Zen Mode / Galarian formes are separate Showdown keys with their
    // own baseSpecies, skipped when building resolved/nameToNum).
    [555, "Standard Mode"],
    // Tornadus/Thundurus/Landorus (#641-643): Incarnate Forme is the
    // default, suffixless key; Therian Forme is a separate Showdown key.
    [641, "Incarnate Forme"],
    [642, "Incarnate Forme"],
    [645, "Incarnate Forme"],
    // Keldeo (#647): Ordinary Form is the default, suffixless key
    // (Resolute Form is cosmetic-only in the games but a separate
    // Showdown key here).
    [647, "Ordinary Form"],
    // Meloetta (#648): Aria Forme is the default, suffixless key.
    [648, "Aria Forme"],
  ]);
  function pickBaseFormGen5(rows, id) {
    const overrideLabel = POKEMONDB_BASE_FORM_OVERRIDES_GEN5.get(id);
    if (overrideLabel) {
      const row = rows.find((r) => r.qualifier === overrideLabel);
      if (row) return row;
    }
    return pickBaseForm(rows);
  }

  let threeSourceAgreementCountGen5 = 0;
  for (const p of gen5Range) {
    if (actualDiffIdsGen5.has(p.id)) continue;
    const rows = pokemondbById.get(p.id);
    if (!rows) {
      fail(`pokemondb-3src-gen5 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseFormGen5(rows, p.id);
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== pdb.stats[seedKey]) {
        changed.push(`${seedKey}: seeded=${p.stats[seedKey]} pokeapi=${apiStats[apiKey]} pokemondb=${pdb.stats[seedKey]}`);
      }
    }
    if (changed.length === 0) {
      threeSourceAgreementCountGen5++;
    } else {
      fail(
        `pokemondb-3src-gen5 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} disagrees with pokemondb (seeded/pokeapi agree with each other): ${changed.join(", ")}`
      );
    }
  }
  pass(
    `gen5 three-source agreement: ${threeSourceAgreementCountGen5}/${gen5Range.length - actualDiffIdsGen5.size} non-whitelisted species (494-649) have seeded gen5 == PokeAPI current == pokemondb base-form stats`
  );

  for (const d of actualDiffsGen5) {
    if (!EXPECTED_DIFF_GEN5.has(d.id)) continue;
    const p = gen5.find((x) => x.id === d.id);
    const api = apiById.get(d.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const rows = pokemondbById.get(d.id);
    if (!rows) {
      fail(`pokemondb-whitelist-gen5 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseFormGen5(rows, d.id);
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
      report.push(`NOTE/PASS whitelist-3src-gen5 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} ${summary}`);
    } else {
      fail(`whitelist-3src-gen5 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} pokemondb doesn't match PokeAPI current: ${mismatches.join(", ")}`);
    }
  }

  // -- Check 3rd-source (Gen VI range, 650-721): pokemondb agreement ------
  // Five Gen VI species have no qualifier-free pokemondb row (same shape
  // as Gen V's Basculin/Darmanitan/Tornadus family/Keldeo/Meloetta
  // overrides above) -- picks the same default forme our seeded gen6.json
  // and PokeAPI's /pokemon/{id} both resolve to.
  const POKEMONDB_BASE_FORM_OVERRIDES_GEN6 = new Map([
    [678, "Male"], // Meowstic -- Male is the default, suffixless Showdown/PokeAPI key
    [681, "Shield Forme"], // Aegislash -- Shield Forme is the default
    [710, "Average Size"], // Pumpkaboo
    [711, "Average Size"], // Gourgeist
    [718, "50% Forme"], // Zygarde
    [720, "Hoopa Confined"], // Hoopa
  ]);
  function pickBaseFormGen6(rows, id) {
    const overrideLabel = POKEMONDB_BASE_FORM_OVERRIDES_GEN6.get(id);
    if (overrideLabel) {
      const row = rows.find((r) => r.qualifier === overrideLabel);
      if (row) return row;
    }
    return pickBaseForm(rows);
  }

  const gen6Range = gen6.filter((p) => p.id > GEN_MAX_SPECIES[5]);
  let threeSourceAgreementCountGen6 = 0;
  for (const p of gen6Range) {
    if (actualDiffIdsGen6.has(p.id)) continue; // handled in the whitelisted-diff pass below
    const rows = pokemondbById.get(p.id);
    if (!rows) {
      fail(`pokemondb-3src-gen6 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseFormGen6(rows, p.id);
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== pdb.stats[seedKey]) {
        changed.push(`${seedKey}: seeded=${p.stats[seedKey]} pokeapi=${apiStats[apiKey]} pokemondb=${pdb.stats[seedKey]}`);
      }
    }
    if (changed.length === 0) {
      threeSourceAgreementCountGen6++;
    } else {
      fail(
        `pokemondb-3src-gen6 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} disagrees with pokemondb (seeded/pokeapi agree with each other): ${changed.join(", ")}`
      );
    }
  }
  pass(
    `gen6 three-source agreement: ${threeSourceAgreementCountGen6}/${gen6Range.length - [...actualDiffIdsGen6].filter((id) => id > GEN_MAX_SPECIES[5]).length} non-whitelisted species (650-721) have seeded gen6 == PokeAPI current == pokemondb base-form stats`
  );

  // Whitelist corroboration for ALL of EXPECTED_DIFF_GEN6 (full 1-721
  // range, unlike the gen4/gen5 whitelist-3src passes which only cover
  // their own new-species range -- consistent with Check 1d's full-range
  // scope above).
  for (const d of actualDiffsGen6) {
    if (!EXPECTED_DIFF_GEN6.has(d.id)) continue; // already reported as a hard FAIL above
    const p = gen6.find((x) => x.id === d.id);
    const api = apiById.get(d.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const rows = pokemondbById.get(d.id);
    if (!rows) {
      fail(`pokemondb-whitelist-gen6 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseFormGen6(rows, d.id);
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
      report.push(`NOTE/PASS whitelist-3src-gen6 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} ${summary}`);
    } else {
      fail(`whitelist-3src-gen6 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} pokemondb doesn't match PokeAPI current: ${mismatches.join(", ")}`);
    }
  }

  // -- Check 3rd-source (Gen VII range, 722-809): pokemondb agreement ------
  // Same shape as the Gen VI block above -- species with multiple
  // pokemondb rows but no qualifier-free "base" row need an explicit
  // default-forme override. Built empirically (ran the check once,
  // inspected the reported "no pokemondb row found" / mismatch lines for
  // 722-809, then picked the row matching gen7.json/PokeAPI's own default
  // variety for each): Oricorio's four style formes are all named (no
  // suffixless row) -- Baile Style is the default, suffixless Showdown/
  // PokeAPI key; Lycanroc's Midday Form is the default; Wishiwashi's Solo
  // Form is the default (School Form is a battle-only swarm form);
  // Minior's Meteor Form is the default (Core Form is its shell-less
  // battle form); Mimikyu's Disguised Form is the default; Necrozma's
  // plain "Necrozma" row is the default (Dusk Mane/Dawn Wings/Ultra are
  // separate Showdown keys with their own baseSpecies, skipped when
  // building resolved/nameToNum, same treatment as Zygarde/Hoopa above).
  const POKEMONDB_BASE_FORM_OVERRIDES_GEN7 = new Map([
    [741, "Baile Style"], // Oricorio
    [745, "Midday Form"], // Lycanroc
    [746, "Solo Form"], // Wishiwashi
    [774, "Meteor Form"], // Minior
    [778, "Disguised Form"], // Mimikyu
  ]);
  function pickBaseFormGen7(rows, id) {
    // EXPECTED_DIFF_GEN7 carries forward ids from earlier ranges (e.g.
    // Aegislash #681, Cresselia #488 -- see its definition above), so this
    // picker also needs their gen4/gen5/gen6 overrides, not just gen7's
    // own new-species overrides.
    const overrideLabel =
      POKEMONDB_BASE_FORM_OVERRIDES_GEN7.get(id) ??
      POKEMONDB_BASE_FORM_OVERRIDES_GEN6.get(id) ??
      POKEMONDB_BASE_FORM_OVERRIDES_GEN5.get(id) ??
      POKEMONDB_BASE_FORM_OVERRIDES.get(id);
    if (overrideLabel) {
      const row = rows.find((r) => r.qualifier === overrideLabel);
      if (row) return row;
    }
    return pickBaseForm(rows);
  }

  const gen7Range = gen7.filter((p) => p.id > GEN_MAX_SPECIES[6]);
  let threeSourceAgreementCountGen7 = 0;
  for (const p of gen7Range) {
    if (actualDiffIdsGen7.has(p.id)) continue; // handled in the whitelisted-diff pass below
    const rows = pokemondbById.get(p.id);
    if (!rows) {
      fail(`pokemondb-3src-gen7 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseFormGen7(rows, p.id);
    const api = apiById.get(p.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const changed = [];
    for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
      if (p.stats[seedKey] !== pdb.stats[seedKey]) {
        changed.push(`${seedKey}: seeded=${p.stats[seedKey]} pokeapi=${apiStats[apiKey]} pokemondb=${pdb.stats[seedKey]}`);
      }
    }
    if (changed.length === 0) {
      threeSourceAgreementCountGen7++;
    } else {
      fail(
        `pokemondb-3src-gen7 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} disagrees with pokemondb (seeded/pokeapi agree with each other): ${changed.join(", ")}`
      );
    }
  }
  pass(
    `gen7 three-source agreement: ${threeSourceAgreementCountGen7}/${gen7Range.length - [...actualDiffIdsGen7].filter((id) => id > GEN_MAX_SPECIES[6]).length} non-whitelisted species (722-809) have seeded gen7 == PokeAPI current == pokemondb base-form stats`
  );

  // Whitelist corroboration for ALL of EXPECTED_DIFF_GEN7 (full 1-809
  // range, same full-range scope as Check 1d/1e above).
  for (const d of actualDiffsGen7) {
    if (!EXPECTED_DIFF_GEN7.has(d.id)) continue; // already reported as a hard FAIL above
    const p = gen7.find((x) => x.id === d.id);
    const api = apiById.get(d.id);
    const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
    const rows = pokemondbById.get(d.id);
    if (!rows) {
      fail(`pokemondb-whitelist-gen7 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} no pokemondb row found`);
      continue;
    }
    const pdb = pickBaseFormGen7(rows, d.id);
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
      report.push(`NOTE/PASS whitelist-3src-gen7 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} ${summary}`);
    } else {
      fail(`whitelist-3src-gen7 #${String(d.id).padStart(3, "0")} ${p.name.padEnd(12)} pokemondb doesn't match PokeAPI current: ${mismatches.join(", ")}`);
    }
  }

  // -- Check 3rd-source (Gen IX range, 906-1025, M15-A2): pokemondb -------
  // gen9.json's 906-1025 range is seeded directly from Showdown's HEAD
  // layer == PokeAPI's current stats (no historical rollback needed,
  // there's no later generation to roll back FROM) -- so this is a
  // 3-way agreement check (seeded == pokeapi-current == pokemondb),
  // same shape as every earlier generation's "as the other gens do"
  // cross-check, not a whitelisted-diff pass (nothing in this range is
  // expected to differ from current).
  if (gen9) {
    const gen9Range = gen9.filter((p) => p.id > GEN_MAX_SPECIES[8]);
    let threeSourceAgreementCountGen9 = 0;
    let noRowCountGen9 = 0;
    for (const p of gen9Range) {
      const rows = pokemondbById.get(p.id);
      let pdb = null;
      if (rows) {
        try {
          pdb = pickBaseForm(rows);
        } catch {
          // Species with genuinely divergent-stat forms and no single
          // "base" row pokemondb.mjs can resolve (e.g. Oinkologne
          // male/female have different base stats and neither carries a
          // recognized base-form label) -- reported as a count, not a
          // hard failure, same treatment as "no row found" below.
          pdb = null;
        }
      }
      if (!pdb) {
        // Paradox/Loyal Three/etc. names can differ enough from
        // pokemondb's slug/label conventions that pickBaseForm can't
        // resolve a row -- reported as a count, not a hard failure,
        // since PokeAPI (source #1, already seeded) remains the
        // authoritative agreement check below.
        noRowCountGen9++;
        continue;
      }
      const api = apiById.get(p.id);
      const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
      const changed = [];
      for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
        if (p.stats[seedKey] !== pdb.stats[seedKey]) {
          changed.push(`${seedKey}: seeded=${p.stats[seedKey]} pokeapi=${apiStats[apiKey]} pokemondb=${pdb.stats[seedKey]}`);
        }
      }
      if (changed.length === 0) {
        threeSourceAgreementCountGen9++;
      } else {
        fail(
          `pokemondb-3src-gen9 #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} disagrees with pokemondb (seeded/pokeapi agree with each other): ${changed.join(", ")}`
        );
      }
    }
    pass(
      `gen9 three-source agreement: ${threeSourceAgreementCountGen9}/${gen9Range.length - noRowCountGen9} pokemondb-matched species (906-1025) have seeded gen9 == PokeAPI current == pokemondb stats (${noRowCountGen9} had no resolvable pokemondb row)`
    );

    // Independent Gen IX agreement check against PokeAPI current alone
    // (source #1), covering every id in 906-1025 including the ones
    // pokemondb above couldn't resolve a row for.
    let apiAgreementCountGen9 = 0;
    for (const p of gen9Range) {
      const api = apiById.get(p.id);
      const apiStats = Object.fromEntries(api.stats.map((s) => [s.stat.name, s.base_stat]));
      const changed = [];
      for (const [seedKey, apiKey] of Object.entries(STAT_API_KEY)) {
        if (p.stats[seedKey] !== apiStats[apiKey]) changed.push(`${seedKey}: ${p.stats[seedKey]}->${apiStats[apiKey]}`);
      }
      if (changed.length === 0) {
        apiAgreementCountGen9++;
      } else {
        fail(`gen9-api #${String(p.id).padStart(3, "0")} ${p.name.padEnd(12)} seeded gen9 disagrees with PokeAPI current: ${changed.join(", ")}`);
      }
    }
    pass(`gen9 PokeAPI agreement: ${apiAgreementCountGen9}/${gen9Range.length} species (906-1025) have seeded gen9 == PokeAPI current stats`);
  }

  // -- Check 3rd-source: types (all 386 base forms) ------------------------
  // Gen IV types/dex work is out of scope for this task (M9b covers only
  // stats + abilities) -- intentionally NOT extended to 387-493 here.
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

// -- Check 3b: gen4 shape check (6 stats, ModernStats -- NOT the gen1
// single-`spc` shape) + exact species count ------------------------------
const GEN4_KEYS = ["hp", "atk", "def", "spa", "spd", "spe"];
let gen4ShapeFailures = 0;
for (const p of gen4) {
  const keys = Object.keys(p.stats).sort();
  const expectedKeys = [...GEN4_KEYS].sort();
  if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
    fail(`gen4-shape #${String(p.id).padStart(3, "0")} ${p.name} has stat keys [${keys.join(",")}], expected [${expectedKeys.join(",")}]`);
    gen4ShapeFailures++;
  }
}
if (gen4ShapeFailures === 0) pass(`gen4-shape: all ${gen4.length} entries have exactly {hp,atk,def,spa,spd,spe}`);

// -- Check 3-count: gen{N}-count for every gen in TARGET_GENS >= 3 -------
// Was two hand-written gen4-count/gen5-count blocks; generalized to a
// loop over TARGET_GENS so a future gen (6+) gets this check for free
// instead of needing a new hand-written block.
const genArraysByGen = { 3: gen3, 4: gen4, 5: gen5, 6: gen6, 7: gen7, 8: gen8, 9: gen9 };
// TARGET_GENS drives this loop -- gen9 is live data as of the M15-A5
// flip (TARGET_GENS now includes 9), same lane as moves/type-chart.
for (const gen of TARGET_GENS.filter((g) => g >= 3)) {
  const arr = genArraysByGen[gen];
  if (!arr) {
    fail(`gen${gen}-count: gen${gen}.json not found (run npm run seed:gen)`);
    continue;
  }
  if (arr.length === GEN_MAX_SPECIES[gen]) {
    pass(`gen${gen}-count: gen${gen}.json has exactly ${GEN_MAX_SPECIES[gen]} species (1-${GEN_MAX_SPECIES[gen]})`);
  } else {
    fail(`gen${gen}-count: gen${gen}.json has ${arr.length} species, expected ${GEN_MAX_SPECIES[gen]}`);
  }
}

// -- assertStatDiffs(genA, genB, whitelist): "ids differ <=> id in
// whitelist" for the overlapping id range 1..GEN_MAX_SPECIES[genA] (genA
// is always the earlier/smaller-cap gen of the pair). Extracted from what
// used to be two near-identical hand-written blocks (gen3==gen4, aka
// "Check 3c", and gen4==gen5, aka "Check 3e") -- both called this with an
// empty whitelist (neither pair has ever had a real documented stat
// change), so behavior is unchanged; a future whitelisted diff just needs
// a non-empty Set passed in, not a new copy-pasted block. ---------------
function assertStatDiffs(genA, genB, whitelist) {
  const arrA = genArraysByGen[genA];
  const arrB = genArraysByGen[genB];
  const byIdA = new Map(arrA.map((p) => [p.id, p]));
  const byIdB = new Map(arrB.map((p) => [p.id, p]));
  let mismatches = 0;
  for (let id = 1; id <= GEN_MAX_SPECIES[genA]; id++) {
    const pA = byIdA.get(id);
    const pB = byIdB.get(id);
    const differs = !pA || !pB || JSON.stringify(pA.stats) !== JSON.stringify(pB.stats);
    const shouldDiffer = whitelist.has(id);
    if (differs !== shouldDiffer) {
      fail(
        `gen${genA}-gen${genB}-stats #${String(id).padStart(3, "0")}: ${
          shouldDiffer ? "whitelisted but stats are identical (stale whitelist entry)" : "stats differ unexpectedly"
        } (gen${genA}=${JSON.stringify(pA?.stats)} gen${genB}=${JSON.stringify(pB?.stats)})`
      );
      mismatches++;
    }
  }
  if (mismatches === 0) {
    pass(
      `gen${genA}-gen${genB}-stats: all ${GEN_MAX_SPECIES[genA]} species (1-${GEN_MAX_SPECIES[genA]}) differ from gen${genB} ` +
        `iff whitelisted (whitelist size ${whitelist.size})`
    );
  }
}

// -- Check 3c: gen3 == gen4 stats for ids 1-386 --------------------------
// Nothing changed between Gen III and Gen IV for existing species' base
// stats (see seed-gen-data.mjs's header comment: there is no separate
// data/mods/gen3/pokedex.ts, so the "gen3" and "gen4" snapshots are
// resolved from literally the same chain step) -- assert that invariant
// directly rather than only trusting the seeder's internal reasoning.
// Bound is GEN_MAX_SPECIES[3] (386, gen3.json's own coverage), NOT
// NATIONAL_MAX (493 since M9c part 2) -- gen3.json only has entries for
// 1-386, so this cross-check is inherently scoped to that overlap.
assertStatDiffs(3, 4, new Set());

// -- Check 3d: gen5 shape check + exact species count --------------------
let gen5ShapeFailures = 0;
for (const p of gen5) {
  const keys = Object.keys(p.stats).sort();
  const expectedKeys = [...GEN4_KEYS].sort();
  if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
    fail(`gen5-shape #${String(p.id).padStart(3, "0")} ${p.name} has stat keys [${keys.join(",")}], expected [${expectedKeys.join(",")}]`);
    gen5ShapeFailures++;
  }
}
if (gen5ShapeFailures === 0) pass(`gen5-shape: all ${gen5.length} entries have exactly {hp,atk,def,spa,spd,spe}`);

// -- Check 3e: gen4 == gen5 stats for ids 1-493 (Bulbapedia: no Gen V
// stat changes for pre-existing species; the "List of Pokemon with stat
// changes" page's earliest entries are Gen VI, none are Gen V) ----------
assertStatDiffs(4, 5, new Set());

// -- Check 3f: gen6 shape check + exact species count --------------------
let gen6ShapeFailures = 0;
for (const p of gen6) {
  const keys = Object.keys(p.stats).sort();
  const expectedKeys = [...GEN4_KEYS].sort();
  if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
    fail(`gen6-shape #${String(p.id).padStart(3, "0")} ${p.name} has stat keys [${keys.join(",")}], expected [${expectedKeys.join(",")}]`);
    gen6ShapeFailures++;
  }
}
if (gen6ShapeFailures === 0) pass(`gen6-shape: all ${gen6.length} entries have exactly {hp,atk,def,spa,spd,spe}`);

// -- Check 3g: gen5 == gen6 stats for ids 1-649, EXCEPT the 29-species
// Gen VI stat-increase wave (EXPECTED_GEN5_GEN6_STAT_DIFFS above) --------
assertStatDiffs(5, 6, EXPECTED_GEN5_GEN6_STAT_DIFFS);

// -- Check 3h: gen7 shape check + exact species count (M12 Stage) --------
let gen7ShapeFailures = 0;
for (const p of gen7) {
  const keys = Object.keys(p.stats).sort();
  const expectedKeys = [...GEN4_KEYS].sort();
  if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
    fail(`gen7-shape #${String(p.id).padStart(3, "0")} ${p.name} has stat keys [${keys.join(",")}], expected [${expectedKeys.join(",")}]`);
    gen7ShapeFailures++;
  }
}
if (gen7ShapeFailures === 0) pass(`gen7-shape: all ${gen7.length} entries have exactly {hp,atk,def,spa,spd,spe}`);

// -- Check 3h2: gen8 shape check + exact species count -------------------
let gen8ShapeFailures = 0;
for (const p of gen8) {
  const keys = Object.keys(p.stats).sort();
  const expectedKeys = [...GEN4_KEYS].sort();
  if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
    fail(`gen8-shape #${String(p.id).padStart(3, "0")} ${p.name} has stat keys [${keys.join(",") }], expected [${expectedKeys.join(",")}]`);
    gen8ShapeFailures++;
  }
}
if (gen8ShapeFailures === 0) pass(`gen8-shape: all ${gen8.length} entries have exactly {hp,atk,def,spa,spd,spe}`);

// -- Check 3i: gen6 == gen7 stats for ids 1-721, EXCEPT the 25-species
// Gen VII stat-increase wave (EXPECTED_GEN6_GEN7_STAT_DIFFS above) -------
assertStatDiffs(6, 7, EXPECTED_GEN6_GEN7_STAT_DIFFS);

// -- Check 3j: gen9 shape check + exact species count (M15-A2) ----------
if (gen9) {
  let gen9ShapeFailures = 0;
  for (const p of gen9) {
    const keys = Object.keys(p.stats).sort();
    const expectedKeys = [...GEN4_KEYS].sort();
    if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
      fail(`gen9-shape #${String(p.id).padStart(3, "0")} ${p.name} has stat keys [${keys.join(",")}], expected [${expectedKeys.join(",")}]`);
      gen9ShapeFailures++;
    }
  }
  if (gen9ShapeFailures === 0) pass(`gen9-shape: all ${gen9.length} entries have exactly {hp,atk,def,spa,spd,spe}`);
}

// -- Check 3k: gen8 == gen9 stats for ids 1-905, EXCEPT exactly
// {Cresselia (488), Zacian (888), Zamazenta (889)} -- Bulbapedia
// category "Pokemon whose base stats changed in Generation IX" (checked
// live 2026-09-12; fetched via WebFetch, verbatim: "Each of these
// Pokemon had one to two base stats decreased by exactly 10 points")
// lists exactly these three species and no others. Per-species
// before/after, cross-checked directly against the pinned Showdown
// commit's data/mods/gen8/pokedex.ts (Gen VIII/pre-Gen-IX values) and
// data/pokedex.ts (current/Gen IX head values):
//   - Cresselia (488): def 120->110, spd 130->120 (two stats, -10 each)
//     https://bulbapedia.bulbagarden.net/wiki/Cresselia_(Pok%C3%A9mon)
//   - Zacian (888, Hero form -- the species-level default this project
//     seeds, not the battle-only Crowned form): atk 130->120 (-10)
//     https://bulbapedia.bulbagarden.net/wiki/Zacian_(Pok%C3%A9mon)
//   - Zamazenta (889, Hero form): atk 130->120 (-10)
//     https://bulbapedia.bulbagarden.net/wiki/Zamazenta_(Pok%C3%A9mon)
// Every other id 1-905 must be byte-equal between gen8.json and
// gen9.json (assertStatDiffs enforces this: "differs <=> in whitelist").
const EXPECTED_DIFF_GEN9 = new Set([488, 888, 889]);
if (gen9) {
  assertStatDiffs(8, 9, EXPECTED_DIFF_GEN9);

  const GEN9_STAT_EXPECTATIONS = [
    { id: 488, name: "cresselia", stat: "def", gen8: 120, gen9: 110 },
    { id: 488, name: "cresselia", stat: "spd", gen8: 130, gen9: 120 },
    { id: 888, name: "zacian", stat: "atk", gen8: 130, gen9: 120 },
    { id: 889, name: "zamazenta", stat: "atk", gen8: 130, gen9: 120 }
  ];
  for (const e of GEN9_STAT_EXPECTATIONS) {
    const p8 = gen8.find((x) => x.id === e.id);
    const p9 = gen9.find((x) => x.id === e.id);
    const ok = p8?.name === e.name && p9?.name === e.name && p8.stats[e.stat] === e.gen8 && p9.stats[e.stat] === e.gen9;
    const line = `gen9-expect #${String(e.id).padStart(3, "0")} ${e.name.padEnd(10)} ${e.stat}: gen8=${p8?.stats[e.stat]} (want ${e.gen8}) gen9=${p9?.stats[e.stat]} (want ${e.gen9})`;
    if (ok) { pass(line); } else { fail(line); }
  }

  // -- Check 3k-fixture: gen9-stat-changes-2026-09-13.json (M16-A2 Job 3) --
  // Reverse-leak guard, per the M16 plan's spike outcome note: the
  // GEN9_STAT_EXPECTATIONS table above and EXPECTED_DIFF_GEN9 are BOTH
  // hand-maintained in this same file -- a future edit could change one
  // without the other, or change both to agree with each other while
  // silently drifting from what Bulbapedia's category page and the three
  // species' own "Base stats" sections actually say, and this file's own
  // internal cross-checks would never notice. This fixture is an
  // independent, offline, revid-pinned artifact (frozen 2026-09-13, live
  // MediaWiki API fetches, quotes copied verbatim from each page's
  // wikitext -- see the fixture's own `quote` fields) that this check
  // cross-validates gen8.json/gen9.json against directly, with no
  // dependency on GEN9_STAT_EXPECTATIONS/EXPECTED_DIFF_GEN9 at all --
  // if those two ever drift from each other OR from the fixture, this
  // still catches it.
  {
    const fixturePath = join(__dirname, "fixtures", "gen9-stat-changes-2026-09-13.json");
    if (!existsSync(fixturePath)) {
      fail("gen9-stat-changes fixture: scripts/fixtures/gen9-stat-changes-2026-09-13.json not found");
    } else {
      const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
      const entries = fixture.entries ?? [];
      if (entries.length !== 4) {
        fail(`gen9-stat-changes fixture: expected exactly 4 entries (Cresselia def+spd, Zacian atk, Zamazenta atk), got ${entries.length}`);
      } else {
        pass(`gen9-stat-changes fixture: exactly 4 entries, matching the 3-species/4-stat category membership`);
      }
      let fixtureMismatches = 0;
      for (const e of entries) {
        const p8 = gen8.find((x) => x.id === e.speciesId);
        const p9v = gen9.find((x) => x.id === e.speciesId);
        const ok =
          p8 &&
          p9v &&
          p8.stats[e.stat] === e.gen8Value &&
          p9v.stats[e.stat] === e.gen9Value &&
          typeof e.revid === "number" &&
          typeof e.quote === "string" &&
          e.quote.length > 0;
        const line = `gen9-fixture #${String(e.speciesId).padStart(3, "0")} ${(p8?.name ?? "?").padEnd(10)} ${e.stat}: gen8.json=${p8?.stats[e.stat]} (fixture gen8Value ${e.gen8Value}) gen9.json=${p9v?.stats[e.stat]} (fixture gen9Value ${e.gen9Value}) [${e.title}, revid ${e.revid}]`;
        if (ok) {
          pass(line);
        } else {
          fail(line);
          fixtureMismatches++;
        }
      }
      if (fixtureMismatches === 0) {
        pass(`gen9-stat-changes fixture: all ${entries.length} entries match gen8.json/gen9.json exactly`);
      }
      // Cross-check the fixture's own species-id set against
      // EXPECTED_DIFF_GEN9 (the hand-maintained whitelist above) -- they
      // must name exactly the same 3 species, from two independently
      // authored sources.
      const fixtureSpeciesIds = new Set(entries.map((e) => e.speciesId));
      const onlyInFixture = [...fixtureSpeciesIds].filter((id) => !EXPECTED_DIFF_GEN9.has(id));
      const onlyInWhitelist = [...EXPECTED_DIFF_GEN9].filter((id) => !fixtureSpeciesIds.has(id));
      if (onlyInFixture.length === 0 && onlyInWhitelist.length === 0) {
        pass(`gen9-stat-changes fixture species set {${[...fixtureSpeciesIds].sort((a, b) => a - b).join(", ")}} exactly matches EXPECTED_DIFF_GEN9`);
      } else {
        fail(
          `gen9-stat-changes fixture species set disagrees with EXPECTED_DIFF_GEN9 -- onlyInFixture=${JSON.stringify(onlyInFixture)}, onlyInWhitelist=${JSON.stringify(onlyInWhitelist)}`
        );
      }
    }
  }
}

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
