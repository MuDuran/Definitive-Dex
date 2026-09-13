// Seeds src/data/learnsets/legends-za.json -- per-species Pokémon
// Legends: Z-A level-up and TM learnsets (M15-B3 plan), sourced from
// each species' own Bulbapedia page ("<Name> (Pokémon)", MediaWiki API,
// action=parse, prop=wikitext).
//
// Species universe: the union of src/data/dex/lumiose-city.json (232
// entries) and hyperspace.json (132 entries) -- 364 species by national
// dex id (M15-B0 spike outcome / decision Z2).
//
// TEMPLATE SHAPE (found live, matches the M15-B0 spike's Q1 description):
//   Level-up header: {{learnlist/levelh/ZA|Species|Type1|Type2|N}}
//   Level-up row:    {{learnlist/levelZA|Learn|Plus|Move|Type|Category|Power|Cooldown[|...][|BoldMarker]}}
//   TM header:       {{learnlist/tmh/ZA|Species|Type1|Type2|N}}
//   TM row:          {{learnlist/tmZA|TM###|Move|Type|Category|Power|Cooldown[|...][|BoldMarker]}}
// "Learn" and "Plus" are the two leading fields: the level the move is
// learned at, and the level its "Plus Move" upgrade unlocks. Either can
// be a bare number, or a nested {{tt|TAG|explanation}} template instead
// of a number (seen live: {{tt|Evo.|Learned upon evolving}} and
// {{tt|Rem.|Can only be learned via Move Reminder}}, sometimes followed
// by a second {{tt|*|...}} footnote template) -- these are NOT numbers
// and are kept as their tag string(s), never coerced to NaN/0.
//
// A row's fields can themselves contain "|" inside a nested {{...}}
// template (the Evo./Rem. tags above), so rows are split on top-level
// "|" only (brace-depth-aware), not a naive String.split("|").
//
// Block boundary: NOT section-index-based (headings/sections shift
// across pages and revisions). A level-up/TM block is found by ROW
// TEMPLATE first: every maximal contiguous run of
// {{learnlist/levelZA|...}} / {{learnlist/tmZA|...}} lines is a
// candidate block, and the line immediately above that run is checked
// for the matching header template ({{learnlist/levelh/ZA|...}} /
// {{learnlist/tmh/ZA|...}}) to label it -- a run whose preceding line is
// NOT that header (wrong template, or nothing) is still captured, as a
// "recovered" block (see extractBlocksByRow()/RECOVERED PAGE ANOMALY
// below), rather than silently dropped the way pure header-first
// scanning would drop it.
//
// Multiple HEADED blocks on one page (i.e. more than one header
// immediately followed by matching rows) means the page documents more
// than one Z-A learnset table. Measured live (2026-09-13) on every
// species this affects: these are NOT cosmetic, single-signature-move
// differences -- e.g. Meowth base 13 level-up/40 TM rows vs. Alolan
// Meowth 16/41 vs. Galarian Meowth 15/51; Marowak 14/39 vs. Alolan
// Marowak 17/48; Meowstic (male) 16/35 vs. Meowstic (female) 17/32;
// Qwilfish 14/35 vs. Hisuian Qwilfish 16/34 -- genuinely different
// learnsets. This dataset's species universe (the lumiose-city.json /
// hyperspace.json union) is BASE-FORM-ONLY (regional/gender/rotation
// forms are not separate dex slots), so the FIRST headed block --
// confirmed, per species, to match the dex entry's own `types` (see
// verify-learnsets.mjs's header-vs-dex-types check) -- is the one taken
// for this file. The alternate-form blocks (Alolan/Galarian/Hisuian
// forms, Female Meowstic/Indeedee, Low Key Toxtricity, Hoopa Unbound,
// Eternal Flower Floette, etc.) are real Z-A learnsets that this
// species-level dataset does NOT capture -- left for a form-level
// dataset (M16), and stated in this file's own `source` field below so
// downstream consumers (M15-C/B4's MoveTable) see the caveat, not just
// this comment. Every species with more than one HEADED block is
// recorded in "multiBlockSpecies" below.
//
// Species page title: PokeAPI's own pokemon-species `names` (en) entry,
// with PokeAPI's curly apostrophe (’) normalized to the plain
// apostrophe Bulbapedia's page titles actually use, plus " (Pokémon)".
// Verified live for every species this repo's title-guess logic could
// get wrong: Farfetch'd, Sirfetch'd, Flabébé, Porygon-Z, Mime Jr.,
// Mr. Mime, Mr. Rime (SPECIAL_TITLE_CASES below documents each).
//
// Move name -> PokeAPI slug: identical slugify() to seed-za-moves.mjs
// (lowercase, strip ' and ’ and ., collapse everything else to "-").
// Every resulting slug is asserted to exist in src/data/moves/legends-za.json
// (the 340-move Z-A base roster, Nihil Light included) -- unmapped
// slugs are collected and reported, never silently dropped.
//
// TM rows: the wikitext TM id (e.g. "TM008") is matched to
// src/data/tms/legends-za.json by NUMBER (not zero-padding, which
// differs: wikitext pads to 3 digits, the roster's `machine` field does
// not), and the row's own move name is asserted to equal the roster
// entry's move for that number -- any mismatch is a hard failure, not a
// silent override, since it would mean either this parser or the TM
// roster mis-mapped a machine number.
//
// RECOVERED PAGE ANOMALY (2026-09-13, Rotom (Pokémon) revision 4628727,
// the only such page found across all 364 -- confirmed by an exhaustive
// second re-parse of every page): Rotom's ZA TM section has 30 real
// {{learnlist/tmZA|...}} rows, but the line immediately above that run
// is a MISCOPIED header -- {{learnlist/levelh/ZA|Rotom|Electric|Ghost|4}}
// (the level-up header) instead of {{learnlist/tmh/ZA|...}} -- a
// Bulbapedia page-authoring error, not a parser gap. extractBlocksByRow()
// finds this run by ROW template regardless (see above), labels it
// "recovered" (no matching header found immediately above it), and it
// is used as Rotom's TM block -- reported visibly in `recoveredBlocks`
// below, never silently. Rotom is NOT counted in `multiBlockSpecies`
// (its one level-up header is genuinely singular; the anomaly is a
// missing/wrong TM header, not a second table).
//
// Run with: node scripts/seed-za-learnsets.mjs [--dry-run]

import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDryRun, handleSeedResult, writeOut, fetchJsonCached } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const OUT_PATH = join(ROOT, "src", "data", "learnsets", "legends-za.json");
const FIXTURE_DATE = "2026-09-13";
const FIXTURE_PATH = join(ROOT, "scripts", "fixtures", `legends-za-learnsets-${FIXTURE_DATE}.json`);
const FORMS_FIXTURE_PATH = join(ROOT, "scripts", "fixtures", `legends-za-form-learnsets-${FIXTURE_DATE}.json`);
const MOVES_PATH = join(ROOT, "src", "data", "moves", "legends-za.json");
const TMS_PATH = join(ROOT, "src", "data", "tms", "legends-za.json");
const LUMIOSE_PATH = join(ROOT, "src", "data", "dex", "lumiose-city.json");
const HYPERSPACE_PATH = join(ROOT, "src", "data", "dex", "hyperspace.json");

// Species where a plain PokeAPI-name-derived title would be wrong for
// Bulbapedia's actual page title -- verified live (2026-09-13) against
// https://bulbapedia.bulbagarden.net/w/api.php?action=parse&page=<title>&prop=wikitext.
// Keyed by the dex JSON's `name` slug.
const SPECIAL_TITLE_CASES = {
  flabebe: { pokeapiEn: "Flabébé", note: "PokeAPI name used verbatim (accented é, no apostrophe issue)." },
  farfetchd: { pokeapiEn: "Farfetch’d", note: "PokeAPI curly apostrophe (’) normalized to straight (') for Bulbapedia's page title." },
  sirfetchd: { pokeapiEn: "Sirfetch’d", note: "Same normalization as Farfetch'd." },
  "porygon-z": { pokeapiEn: "Porygon-Z", note: "Capital Z kept; MediaWiki title casing is case-insensitive on the first character only, this one isn't first." },
  "mime-jr": { pokeapiEn: "Mime Jr.", note: "Space + period, not a hyphen -- dex slug 'mime-jr' does not literalize to the page title." },
  "mr-mime": { pokeapiEn: "Mr. Mime", note: "Space + period, not a hyphen." },
  "mr-rime": { pokeapiEn: "Mr. Rime", note: "Space + period, not a hyphen." }
};

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// --- brace-depth-aware top-level "|" splitter -------------------------
// Splits a template's inner argument string on "|" characters that are
// NOT inside a nested {{...}} template, so a field like
// "{{tt|Evo.|Learned upon evolving}}" is kept as ONE field, not three.
function splitTopLevel(inner) {
  const fields = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    const two = inner.slice(i, i + 2);
    if (two === "{{") {
      depth++;
      current += two;
      i++;
      continue;
    }
    if (two === "}}") {
      depth--;
      current += two;
      i++;
      continue;
    }
    if (ch === "|" && depth === 0) {
      fields.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  fields.push(current);
  return fields;
}

// Parses a "Learn"/"Plus" field into { value, note }. `value` is either
// a plain integer, or -- learn-field only -- the tag "Evo." or "Rem."
// (Bulbapedia's {{tt|Evo.|Learned upon evolving}} /
// {{tt|Rem.|Can only be learned via Move Reminder}}). A field can carry
// an OPTIONAL trailing {{tt|*|<explanation>}} footnote glued directly
// onto the number/tag with no separator (e.g. the raw field
// "1{{tt|*|Version 2.0.0 onwards}}" -- a leading numeral "1" is the
// actual value, and the {{tt|*|...}} is a separate patch-gating note,
// NOT part of the value). The two must be told apart, not merged: a
// naive /^\d+$/ whole-field test rejects "1{{tt|*|...}}" outright
// (falling through to the tag-matching branch and silently returning
// the string "*" instead of the number 1 -- the bug this replaces,
// found live on 4 rows: Absol's Confuse Ray and Shadow Sneak, Espurr's
// and Meowstic's Teleport) and a bare `matchAll` of every {{tt|...}}
// template in the field conflates a "Rem." tag with its own trailing
// "*" footnote into one joined string "Rem.+*" (found on 18 rows) --
// neither is a real value. This parser instead: (1) takes a LEADING
// run of digits as the numeric value if present, else a leading
// {{tt|(Evo\.|Rem\.)|...}} as the tag value; (2) treats anything left
// over after that as, at most, one trailing {{tt|*|<explanation>}}
// footnote, captured separately as `note` (never coerced into `value`,
// never dropped).
function parseLevelField(raw, fieldName) {
  const trimmed = raw.trim();
  let value;
  let rest = trimmed;

  const numMatch = /^(\d+)/.exec(rest);
  if (numMatch) {
    value = Number(numMatch[1]);
    rest = rest.slice(numMatch[0].length);
  } else {
    const tagMatch = /^\{\{tt\|(Evo\.|Rem\.)\|[^}]*\}\}/.exec(rest);
    if (!tagMatch) throw new Error(`unrecognized ${fieldName} field: "${raw}"`);
    value = tagMatch[1];
    rest = rest.slice(tagMatch[0].length);
  }

  rest = rest.trim();
  let note = null;
  if (rest.length > 0) {
    const noteMatch = /^\{\{tt\|\*\|([^}]*)\}\}$/.exec(rest);
    if (!noteMatch) throw new Error(`unrecognized trailing content in ${fieldName} field: "${raw}" (remainder "${rest}")`);
    note = noteMatch[1].trim();
  }
  return { value, note };
}

// `plus` is always a level number in Bulbapedia's own column semantics
// (the level a move's Plus-Move upgrade unlocks) -- never "Evo."/"Rem.".
// A non-numeric plus value is a hard failure, not a silent coercion.
function parsePlusField(raw) {
  const { value, note } = parseLevelField(raw, "plus");
  if (typeof value !== "number") {
    throw new Error(`plus field resolved to non-numeric tag "${value}" (raw "${raw}") -- plus must always be a level number`);
  }
  return { value, note };
}

// Every maximal contiguous run of `rowTemplate` lines in the page,
// classified by whether the line immediately above the run is the
// matching `headerTemplate` ("headed") or something else / nothing
// ("recovered" -- see the RECOVERED PAGE ANOMALY comment above; this is
// what finds Rotom's mis-headed TM block instead of silently dropping
// it). Row-template-first (not header-first) on purpose: a block only
// exists if its OWN rows exist, and the header is then just a label for
// it, not a precondition to find it.
function extractBlocksByRow(lines, headerTemplate, rowTemplate) {
  const headerRe = new RegExp(`^\\{\\{${headerTemplate.replace(/\//g, "\\/")}\\|(.*)\\}\\}$`);
  const rowRe = new RegExp(`^\\{\\{${rowTemplate.replace(/\//g, "\\/")}\\|(.*)\\}\\}$`);

  const headed = [];
  const recovered = [];
  let i = 0;
  while (i < lines.length) {
    if (!rowRe.test(lines[i])) {
      i++;
      continue;
    }
    const startIndex = i;
    const rows = [];
    while (i < lines.length && rowRe.test(lines[i])) {
      rows.push(rowRe.exec(lines[i])[1]);
      i++;
    }
    const precedingLine = startIndex > 0 ? lines[startIndex - 1] : "";
    const headerMatch = headerRe.exec(precedingLine);
    if (headerMatch) {
      headed.push({ headerInner: headerMatch[1], rows, recovered: false });
    } else {
      recovered.push({ headerInner: null, rows, recovered: true, precedingLine });
    }
  }
  return { headed, recovered };
}

function loadUnionSpecies() {
  const lumiose = JSON.parse(readFileSync(LUMIOSE_PATH, "utf8"));
  const hyperspace = JSON.parse(readFileSync(HYPERSPACE_PATH, "utf8"));
  const byId = new Map();
  for (const e of [...lumiose, ...hyperspace]) {
    if (!byId.has(e.id)) byId.set(e.id, e);
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

async function resolvePageTitle(species) {
  const special = SPECIAL_TITLE_CASES[species.name];
  if (special) {
    return `${special.pokeapiEn.replace(/’/g, "'")} (Pokémon)`;
  }
  const data = await fetchJsonCached(
    `https://pokeapi.co/api/v2/pokemon-species/${species.id}/`,
    `pokeapi-species-${species.id}`
  );
  const en = data.names.find((n) => n.language.name === "en");
  if (!en) throw new Error(`no English PokeAPI name for species id ${species.id}`);
  const normalized = en.name.replace(/’/g, "'");
  return `${normalized} (Pokémon)`;
}

async function fetchSpeciesWikitext(pageTitle, cacheKeySlug) {
  const url =
    "https://bulbapedia.bulbagarden.net/w/api.php?" +
    new URLSearchParams({ action: "parse", page: pageTitle, prop: "wikitext|revid", format: "json" }).toString();
  const data = await fetchJsonCached(url, `bulbapedia-za-learnset-${cacheKeySlug}`);
  if (data.error) throw new Error(`Bulbapedia API error for "${pageTitle}": ${JSON.stringify(data.error)}`);
  return { wikitext: data.parse.wikitext["*"], revid: data.parse.revid, title: data.parse.title };
}

// --- M16-A2 Job 2: 16 regional-form Z-A learnset blocks --------------------
//
// The species loop above deliberately captures only the FIRST (base-form)
// headed block per page (see this file's header comment and
// `multiBlockSpecies` in the manifest). This extends the same pages --
// no new Bulbapedia fetches, same fetchSpeciesWikitext cache key as the
// base-form pass above -- to also capture the SECOND (or third, for
// Meowth) headed block for the 16 regional forms that appear in Z-A's own
// Lumiose City / Hyperspace dex lists: lumiose-city (raichu-alola,
// slowpoke-galar, slowbro-galar, slowking-galar, stunfisk-galar,
// sliggoo-hisui, goodra-hisui, avalugg-hisui) and hyperspace (meowth-alola,
// persian-alola, marowak-alola, meowth-galar, farfetchd-galar,
// yamask-galar, mr-mime-galar, qwilfish-hisui).
//
// DISAMBIGUATING HEADING/TEMPLATE VARIANT: every one of these 16 species'
// pages carries >=2 HEADED `{{learnlist/levelh/ZA|...}}` blocks (per the
// M15-B3 `multiBlockSpecies` manifest -- Meowth carries 3: base, Alolan,
// Galarian). The header template's own 2nd/3rd positional arguments are
// the form's two types (e.g. `{{learnlist/levelh/ZA|Raichu|Electric|
// Psychic|7}}` for Alolan Raichu vs `|Electric|Electric|1` for base
// Kantonian Raichu) -- these are asserted against each variety's actual
// PokeAPI types (FORM_TARGETS' `expectedTypes`, verified live 2026-09-13
// against /pokemon/<variety-slug>) as the block-selection proof: the
// chosen block index is right if and only if its header's types match the
// variety's real types, a hard assertion here (buildFormLearnsets throws
// otherwise), not an assumption. For 12 of the 16 species the page ALSO
// carries a plain-text disambiguating subheading directly above the
// chosen block (`=====Alolan Marowak=====`, `=====Galarian Farfetch'd
// =====`, `=====Galarian Yamask=====`, `=====Galarian Stunfisk=====`),
// confirmed to agree with the type-based selection everywhere it's
// present; the other species with 2 headed blocks (Raichu, Meowth,
// Persian, Slowpoke, Slowbro, Slowking, Sliggoo, Goodra, Avalugg,
// Qwilfish, Mr. Mime) have NO such subheading text distinguishing their
// two blocks -- the header template's own type arguments are the only
// distinguishing signal for those, which is why the type-match assertion
// (not the subheading) is this code's actual proof, applied uniformly.
const FORM_TARGETS = [
  // [slug, speciesId, cacheSlug (same base-species page/cache key as the
  //  species loop above), headed-block index (0-based), expectedTypes
  //  (PokeAPI types joined with "/", single type repeated for mono-type)]
  ["raichu-alola", 26, "raichu", 1, "electric/psychic"],
  ["slowpoke-galar", 79, "slowpoke", 1, "psychic"],
  ["slowbro-galar", 80, "slowbro", 1, "poison/psychic"],
  ["slowking-galar", 199, "slowking", 1, "poison/psychic"],
  ["stunfisk-galar", 618, "stunfisk", 1, "ground/steel"],
  ["sliggoo-hisui", 705, "sliggoo", 1, "steel/dragon"],
  ["goodra-hisui", 706, "goodra", 1, "steel/dragon"],
  ["avalugg-hisui", 713, "avalugg", 1, "ice/rock"],
  ["meowth-alola", 52, "meowth", 1, "dark"],
  ["persian-alola", 53, "persian", 1, "dark"],
  ["marowak-alola", 105, "marowak", 1, "fire/ghost"],
  ["meowth-galar", 52, "meowth", 2, "steel"],
  ["farfetchd-galar", 83, "farfetchd", 1, "fighting"],
  ["yamask-galar", 562, "yamask", 1, "ground/ghost"],
  ["mr-mime-galar", 122, "mr-mime", 1, "ice/psychic"],
  ["qwilfish-hisui", 211, "qwilfish", 1, "dark/poison"]
];

async function buildFormLearnsets(moveSlugSet, tmByNumber, baseSpeciesById) {
  const forms = [];
  const fixtureEntries = [];
  const unmappedSlugs = new Set();
  const unknownTmNumbers = [];
  const tmMismatches = [];

  for (const [slug, speciesId, cacheSlug, blockIndex, expectedTypes] of FORM_TARGETS) {
    // Re-resolve the base species' own page title the same way the
    // species loop above does, so this hits the SAME cache entry (no
    // extra Bulbapedia fetch for a page already fetched this run/a prior
    // run) rather than guessing a filename.
    const baseSpecies = { id: speciesId, name: cacheSlug };
    const title = await resolvePageTitle(baseSpecies);
    const { wikitext, revid, title: resolvedTitle } = await fetchSpeciesWikitext(title, cacheSlug);
    const lines = wikitext.split("\n").map((l) => l.trim());

    const levelExtract = extractBlocksByRow(lines, "learnlist/levelh/ZA", "learnlist/levelZA");
    const tmExtract = extractBlocksByRow(lines, "learnlist/tmh/ZA", "learnlist/tmZA");

    if (levelExtract.headed.length <= blockIndex) {
      throw new Error(`form ${slug}: expected >=${blockIndex + 1} headed level-up blocks on "${resolvedTitle}", got ${levelExtract.headed.length}`);
    }
    if (tmExtract.headed.length <= blockIndex) {
      throw new Error(`form ${slug}: expected >=${blockIndex + 1} headed TM blocks on "${resolvedTitle}", got ${tmExtract.headed.length}`);
    }

    const levelBlock = levelExtract.headed[blockIndex];
    const tmBlock = tmExtract.headed[blockIndex];

    // Block-selection proof: header's own type arguments must match the
    // variety's real PokeAPI types (see the header comment above).
    const headerFields = splitTopLevel(levelBlock.headerInner);
    const headerTypes = [headerFields[1], headerFields[2]].map((t) => t.trim().toLowerCase());
    const headerTypeStr = headerTypes[0] === headerTypes[1] ? headerTypes[0] : headerTypes.join("/");
    if (headerTypeStr !== expectedTypes) {
      throw new Error(
        `form ${slug}: block[${blockIndex}] header types "${headerTypeStr}" != expected "${expectedTypes}" -- wrong block index (verify against PokeAPI /pokemon/${slug})`
      );
    }

    const levelUp = [];
    for (const rawRow of levelBlock.rows) {
      const fields = splitTopLevel(rawRow);
      const [learnRaw, plusRaw, moveName] = fields;
      const { value: learn, note: learnNote } = parseLevelField(learnRaw, "learn");
      const { value: plus, note: plusNote } = parsePlusField(plusRaw);
      const mslug = slugify(moveName.trim());
      if (!moveSlugSet.has(mslug)) unmappedSlugs.add(`${slug}:${mslug}`);
      const note = learnNote ?? plusNote ?? null;
      const row = { move: mslug, learn, plus };
      if (note) row.note = note;
      levelUp.push(row);
    }

    const tm = [];
    for (const rawRow of tmBlock.rows) {
      const fields = splitTopLevel(rawRow);
      const [tmIdRaw, moveName] = fields;
      const tmNumber = Number(tmIdRaw.trim().replace(/^TM/i, ""));
      const mslug = slugify(moveName.trim());
      if (!moveSlugSet.has(mslug)) unmappedSlugs.add(`${slug}:${mslug}`);
      const rosterEntry = tmByNumber.get(tmNumber);
      if (!rosterEntry) {
        unknownTmNumbers.push({ slug, tmNumber, moveName: moveName.trim() });
      } else if (rosterEntry.move !== mslug) {
        tmMismatches.push({ slug, tmNumber, pageMove: mslug, rosterMove: rosterEntry.move });
      }
      tm.push(rosterEntry ? rosterEntry.machine : `tm${String(tmNumber).padStart(2, "0")}`);
    }

    const base = baseSpeciesById.get(speciesId);
    forms.push({ slug, speciesId, pageTitle: resolvedTitle, block: levelBlock.headerInner, levelUp, tm });
    fixtureEntries.push({
      slug,
      speciesId,
      pageTitle: resolvedTitle,
      revid,
      headerTypes: headerTypeStr,
      levelUpRowCount: levelUp.length,
      tmRowCount: tm.length,
      baseLevelUpRowCount: base ? base.levelUp.length : null,
      baseTmRowCount: base ? base.tm.length : null
    });
  }

  forms.sort((a, b) => a.speciesId - b.speciesId || a.slug.localeCompare(b.slug));
  fixtureEntries.sort((a, b) => a.speciesId - b.speciesId || a.slug.localeCompare(b.slug));

  return { forms, fixtureEntries, unmappedSlugs, unknownTmNumbers, tmMismatches };
}

async function main() {
  const species = loadUnionSpecies();
  console.log(`Species universe: ${species.length} (lumiose-city.json + hyperspace.json union)`);

  const movesData = JSON.parse(readFileSync(MOVES_PATH, "utf8"));
  const moveSlugSet = new Set(movesData.moves.map((m) => m.name));

  const tmsData = JSON.parse(readFileSync(TMS_PATH, "utf8"));
  const tmByNumber = new Map(tmsData.map((t) => [t.number, t]));

  const outSpecies = [];
  const fixtureManifest = [];
  const unmappedSlugs = new Set();
  const multiBlockSpecies = [];
  const recoveredBlocks = [];
  const titleSpecialCases = [];
  const noLevelUpBlock = [];
  const noTmBlock = [];
  const tmMismatches = [];
  const unknownTmNumbers = [];

  for (const sp of species) {
    const title = await resolvePageTitle(sp);
    if (SPECIAL_TITLE_CASES[sp.name]) {
      titleSpecialCases.push({ id: sp.id, name: sp.name, title, reason: SPECIAL_TITLE_CASES[sp.name].note });
    }
    const cacheSlug = sp.name;
    const { wikitext, revid, title: resolvedTitle } = await fetchSpeciesWikitext(title, cacheSlug);
    const lines = wikitext.split("\n").map((l) => l.trim());

    const levelExtract = extractBlocksByRow(lines, "learnlist/levelh/ZA", "learnlist/levelZA");
    const tmExtract = extractBlocksByRow(lines, "learnlist/tmh/ZA", "learnlist/tmZA");

    // Prefer a headed block; fall back to the first recovered (header-
    // less/mis-headed) run only when no headed block exists at all --
    // this is what recovers Rotom's TM block instead of dropping it.
    const levelBlocks = levelExtract.headed.length > 0 ? levelExtract.headed : levelExtract.recovered.slice(0, 1);
    const tmBlocks = tmExtract.headed.length > 0 ? tmExtract.headed : tmExtract.recovered.slice(0, 1);

    // Multi-block reporting counts HEADED blocks only -- a recovered
    // (header-less/mis-headed) run is a page anomaly, not a second
    // genuine table, and is reported separately in recoveredBlocks.
    if (levelExtract.headed.length > 1 || tmExtract.headed.length > 1) {
      multiBlockSpecies.push({
        id: sp.id,
        name: sp.name,
        levelBlockCount: levelExtract.headed.length,
        tmBlockCount: tmExtract.headed.length,
        chosen: "first"
      });
    }
    for (const [kind, extract] of [["level", levelExtract], ["tm", tmExtract]]) {
      if (extract.headed.length === 0 && extract.recovered.length > 0) {
        recoveredBlocks.push({
          id: sp.id,
          name: sp.name,
          kind,
          rowCount: extract.recovered[0].rows.length,
          precedingLine: extract.recovered[0].precedingLine
        });
      }
    }
    if (levelBlocks.length === 0) noLevelUpBlock.push({ id: sp.id, name: sp.name, title: resolvedTitle });
    if (tmBlocks.length === 0) noTmBlock.push({ id: sp.id, name: sp.name, title: resolvedTitle });

    const levelUp = [];
    if (levelBlocks.length > 0) {
      for (const rawRow of levelBlocks[0].rows) {
        const fields = splitTopLevel(rawRow);
        const [learnRaw, plusRaw, moveName] = fields;
        const { value: learn, note: learnNote } = parseLevelField(learnRaw, "learn");
        const { value: plus, note: plusNote } = parsePlusField(plusRaw);
        const slug = slugify(moveName.trim());
        if (!moveSlugSet.has(slug)) unmappedSlugs.add(`${sp.name}:${slug}`);
        const note = learnNote ?? plusNote ?? null;
        const row = { move: slug, learn, plus };
        if (note) row.note = note;
        levelUp.push(row);
      }
    }

    const tm = [];
    if (tmBlocks.length > 0) {
      for (const rawRow of tmBlocks[0].rows) {
        const fields = splitTopLevel(rawRow);
        const [tmIdRaw, moveName] = fields;
        const tmNumber = Number(tmIdRaw.trim().replace(/^TM/i, ""));
        const slug = slugify(moveName.trim());
        if (!moveSlugSet.has(slug)) unmappedSlugs.add(`${sp.name}:${slug}`);
        const rosterEntry = tmByNumber.get(tmNumber);
        if (!rosterEntry) {
          unknownTmNumbers.push({ species: sp.name, tmNumber, moveName: moveName.trim() });
        } else if (rosterEntry.move !== slug) {
          tmMismatches.push({
            species: sp.name,
            tmNumber,
            pageMove: slug,
            rosterMove: rosterEntry.move
          });
        }
        tm.push(rosterEntry ? rosterEntry.machine : `tm${String(tmNumber).padStart(2, "0")}`);
      }
    }

    outSpecies.push({
      id: sp.id,
      name: sp.name,
      pageTitle: resolvedTitle,
      block: levelBlocks.length > 0 ? levelBlocks[0].headerInner : null,
      levelUp,
      tm
    });

    fixtureManifest.push({
      id: sp.id,
      name: sp.name,
      pageTitle: resolvedTitle,
      revid,
      levelUpRowCount: levelUp.length,
      tmRowCount: tm.length,
      levelBlockCount: levelExtract.headed.length,
      tmBlockCount: tmExtract.headed.length
    });
  }

  outSpecies.sort((a, b) => a.id - b.id);
  fixtureManifest.sort((a, b) => a.id - b.id);

  const totalLevelUpRows = outSpecies.reduce((s, e) => s + e.levelUp.length, 0);
  const totalTmRows = outSpecies.reduce((s, e) => s + e.tm.length, 0);
  const speciesWithLevelUp = outSpecies.filter((e) => e.levelUp.length > 0).length;
  const speciesWithTm = outSpecies.filter((e) => e.tm.length > 0).length;
  const speciesWithNeither = outSpecies.filter((e) => e.levelUp.length === 0 && e.tm.length === 0).length;

  console.log(`\n=== COVERAGE ===`);
  console.log(`Species total: ${outSpecies.length}`);
  console.log(`Species with >=1 level-up move: ${speciesWithLevelUp}`);
  console.log(`Species with >=1 TM: ${speciesWithTm}`);
  console.log(`Species with neither: ${speciesWithNeither}`);
  console.log(`Total level-up rows: ${totalLevelUpRows}`);
  console.log(`Total TM rows: ${totalTmRows}`);
  console.log(`No level-up block found: ${noLevelUpBlock.length} -> ${JSON.stringify(noLevelUpBlock)}`);
  console.log(`No TM block found: ${noTmBlock.length} -> ${JSON.stringify(noTmBlock)}`);
  console.log(`Multi-block species: ${multiBlockSpecies.length} -> ${JSON.stringify(multiBlockSpecies)}`);
  console.log(`Recovered (header-less/mis-headed) blocks: ${recoveredBlocks.length} -> ${JSON.stringify(recoveredBlocks)}`);
  console.log(`Unmapped move slugs: ${unmappedSlugs.size} -> ${JSON.stringify([...unmappedSlugs])}`);
  console.log(`Unknown TM numbers (not in roster): ${unknownTmNumbers.length} -> ${JSON.stringify(unknownTmNumbers)}`);
  console.log(`TM move mismatches (page vs roster): ${tmMismatches.length} -> ${JSON.stringify(tmMismatches)}`);
  console.log(`Title special cases: ${JSON.stringify(titleSpecialCases)}`);

  // -- M16-A2 Job 2: 16 regional-form blocks (Lumiose City + Hyperspace) --
  const baseSpeciesById = new Map(outSpecies.map((s) => [s.id, s]));
  const {
    forms,
    fixtureEntries: formFixtureEntries,
    unmappedSlugs: formUnmappedSlugs,
    unknownTmNumbers: formUnknownTmNumbers,
    tmMismatches: formTmMismatches
  } = await buildFormLearnsets(moveSlugSet, tmByNumber, baseSpeciesById);

  console.log(`\n=== FORM COVERAGE (M16-A2 Job 2) ===`);
  console.log(`Forms total: ${forms.length} (expected 16)`);
  for (const e of formFixtureEntries) {
    console.log(
      `  ${e.slug.padEnd(20)} speciesId=${String(e.speciesId).padStart(3)} types=${e.headerTypes.padEnd(16)} ` +
        `levelUp=${e.levelUpRowCount} (base ${e.baseLevelUpRowCount}) tm=${e.tmRowCount} (base ${e.baseTmRowCount}) revid=${e.revid}`
    );
  }
  console.log(`Form unmapped move slugs: ${formUnmappedSlugs.size} -> ${JSON.stringify([...formUnmappedSlugs])}`);
  console.log(`Form unknown TM numbers: ${formUnknownTmNumbers.length} -> ${JSON.stringify(formUnknownTmNumbers)}`);
  console.log(`Form TM move mismatches: ${formTmMismatches.length} -> ${JSON.stringify(formTmMismatches)}`);

  const out = {
    source:
      "Bulbapedia, per-species pages (\"<Name> (Pokémon)\"), Level-up/TM ZA blocks. " +
      "Species universe is BASE-FORM-ONLY (the lumiose-city.json/hyperspace.json dex union has no separate " +
      "regional/gender/rotation-form dex slots): where a page documents more than one Z-A learnset table " +
      "(Alolan/Galarian/Hisuian forms, Female Meowstic/Indeedee, Low Key Toxtricity, Hoopa Unbound, Eternal " +
      "Flower Floette, etc.), only the FIRST (base-form) table is captured here -- confirmed per species to " +
      "match the dex entry's own types. Alternate-form learnsets measured to differ materially (not just a " +
      "single signature move) and are NOT in this dataset for `species`; a `forms` array (M16-A2 Job 2) now " +
      "additionally captures the 16 regional-form Z-A learnsets that appear as their own rows in Z-A's " +
      "Lumiose City / Hyperspace dex lists (raichu-alola, slowpoke-galar, slowbro-galar, slowking-galar, " +
      "stunfisk-galar, sliggoo-hisui, goodra-hisui, avalugg-hisui, meowth-alola, persian-alola, marowak-alola, " +
      "meowth-galar, farfetchd-galar, yamask-galar, mr-mime-galar, qwilfish-hisui) -- sourced from the SAME " +
      "species pages as `species` (the alternate-form HEADED block, selected by matching the block header's " +
      "own type arguments against PokeAPI's real variety types; see seed-za-learnsets.mjs's FORM_TARGETS " +
      "comment). Every OTHER alternate-form learnset this project doesn't yet model (Female Meowstic/Indeedee, " +
      "Low Key Toxtricity, Hoopa Unbound, Eternal Flower Floette, Rotom's TM-header anomaly notwithstanding) " +
      "remains out of scope, left for a later form-level dataset.",
    capturedAt: FIXTURE_DATE,
    species: outSpecies,
    forms
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeOut(OUT_PATH, JSON.stringify(out, null, 2) + "\n", DRY_RUN);

  const formsFixture = {
    capturedAt: FIXTURE_DATE,
    formsCount: forms.length,
    unmappedSlugs: [...formUnmappedSlugs],
    unknownTmNumbers: formUnknownTmNumbers,
    tmMismatches: formTmMismatches,
    entries: formFixtureEntries
  };
  writeOut(FORMS_FIXTURE_PATH, JSON.stringify(formsFixture, null, 2) + "\n", DRY_RUN);

  const fixture = {
    capturedAt: FIXTURE_DATE,
    speciesCount: fixtureManifest.length,
    totalLevelUpRows,
    totalTmRows,
    speciesWithLevelUp,
    speciesWithTm,
    speciesWithNeither,
    multiBlockSpecies,
    recoveredBlocks,
    noLevelUpBlock,
    noTmBlock,
    unmappedSlugs: [...unmappedSlugs],
    unknownTmNumbers,
    tmMismatches,
    titleSpecialCases,
    manifest: fixtureManifest
  };
  writeOut(FIXTURE_PATH, JSON.stringify(fixture, null, 2) + "\n", DRY_RUN);

  console.log(`\nWrote ${OUT_PATH}`);
  console.log(`Wrote ${FIXTURE_PATH}`);
  console.log(`Wrote ${FORMS_FIXTURE_PATH}`);
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
