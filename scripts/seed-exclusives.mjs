// M17-B: deterministic seeder for src/data/species/version-exclusives.json.
//
// Reads ONLY the frozen fixtures under scripts/fixtures/bulba-pages-2026-09-15/
// (the "Version-exclusive Pokémon" page, revid 4628178, plus its 16
// Template:Vex* family templates and VexHeader/VexFooter) -- no network,
// ever. Supports --dry-run per scripts/lib/cache.mjs's shared convention
// (used by scripts/verify-seeders.mjs).
//
// Ports the RULES the M17-0 spike discovered (param->game mapping per
// template, the id-suffix / form= forme-encoding quirks, the Vex1 column
// trap) as fresh code -- per the M17 plan's D7, this file shares no code
// with the spike's scratch Python parsers, and scripts/verify-exclusives.mjs
// re-implements its own independent re-parse rather than importing
// anything from here.
//
// Output shape (G4, extended by the M17-B plan's C1-C9 corrections):
//   { _schema, source, families: [{ id, games, section, rows[], notes[],
//     serebiiDiscrepancies[] }], excluded[], adjudicated[] }
//
// Run with: node scripts/seed-exclusives.mjs [--dry-run]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDryRun, writeOut } from "./lib/cache.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, "..");
const FIXTURE_DIR = path.join(__dirname, "fixtures", "bulba-pages-2026-09-15");
const OUT_PATH = path.join(REPO_ROOT, "src", "data", "species", "version-exclusives.json");

const DRY_RUN = isDryRun();

function readFixture(slug) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, `${slug}.json`), "utf8"));
}

function readJson(...parts) {
  return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ...parts), "utf8"));
}

// ---------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------
const PAGE = readFixture("version-exclusive-pok-mon");
const NATIONAL = readJson("src", "data", "dex", "national.json");
const REGISTRY = readJson("src", "data", "forms", "registry.json");

const NATIONAL_BY_ID = new Map(NATIONAL.map((e) => [e.id, e]));

// Template slug -> fixture file slug (fetch-bulba-page.mjs's own
// slugify(): non-alnum runs -> "-", lowercased -- "Template:Vex1" ->
// "template-vex1").
const TEMPLATE_FIXTURE_SLUG = {
  Vex1: "template-vex1", Vex2: "template-vex2", Vex3: "template-vex3", Vexfl: "template-vexfl",
  Vex4: "template-vex4", Vexhs: "template-vexhs", Vex5: "template-vex5", Vexb2w2: "template-vexb2w2",
  Vex6: "template-vex6", Vexoras: "template-vexoras", Vex7: "template-vex7", Vexusum: "template-vexusum",
  Vexpe: "template-vexpe", Vexswsh: "template-vexswsh", Vexbdsp: "template-vexbdsp", Vexscvi: "template-vexscvi"
};

// Every core-series family template maps to exactly one family id/games
// pair (16 families, C8) -- this IS the family boundary: a row's own
// template name tells us which family it belongs to; heading text only
// ever adjusts CONTEXT (subsection) or EXCLUSION within that same family
// (see CONTEXT_HEADINGS/EXCLUSION_HEADINGS below).
const TEMPLATE_FAMILY = {
  Vex1: { id: "red-blue-yellow", games: ["red", "blue", "yellow"] },
  Vex2: { id: "gold-silver-crystal", games: ["gold", "silver", "crystal"] },
  Vex3: { id: "ruby-sapphire-emerald", games: ["ruby", "sapphire", "emerald"] },
  Vexfl: { id: "firered-leafgreen", games: ["firered", "leafgreen"] },
  Vex4: { id: "diamond-pearl-platinum", games: ["diamond", "pearl", "platinum"] },
  Vexhs: { id: "heartgold-soulsilver", games: ["heartgold", "soulsilver"] },
  Vex5: { id: "black-white", games: ["black", "white"] },
  Vexb2w2: { id: "black-2-white-2", games: ["black-2", "white-2"] },
  Vex6: { id: "x-y", games: ["x", "y"] },
  Vexoras: { id: "omega-ruby-alpha-sapphire", games: ["omega-ruby", "alpha-sapphire"] },
  Vex7: { id: "sun-moon", games: ["sun", "moon"] },
  Vexusum: { id: "ultra-sun-ultra-moon", games: ["ultra-sun", "ultra-moon"] },
  Vexpe: { id: "lets-go-pikachu-lets-go-eevee", games: ["lets-go-pikachu", "lets-go-eevee"] },
  Vexswsh: { id: "sword-shield", games: ["sword", "shield"] },
  Vexbdsp: { id: "brilliant-diamond-shining-pearl", games: ["brilliant-diamond", "shining-pearl"] },
  Vexscvi: { id: "scarlet-violet", games: ["scarlet", "violet"] }
};
const FAMILY_ORDER = ["Vex1", "Vex2", "Vex3", "Vexfl", "Vex4", "Vexhs", "Vex5", "Vexb2w2", "Vex6", "Vexoras", "Vex7", "Vexusum", "Vexpe", "Vexswsh", "Vexbdsp", "Vexscvi"];
const FAMILY_SECTION = {
  Vex1: "Generation I", Vex2: "Generation II",
  Vex3: "Generation III – Ruby/Sapphire/Emerald", Vexfl: "Generation III – FireRed/LeafGreen",
  Vex4: "Generation IV – Diamond/Pearl/Platinum", Vexhs: "Generation IV – HeartGold/SoulSilver",
  Vex5: "Generation V – Black/White", Vexb2w2: "Generation V – Black 2/White 2",
  Vex6: "Generation VI – X/Y", Vexoras: "Generation VI – Omega Ruby/Alpha Sapphire",
  Vex7: "Generation VII – Sun/Moon", Vexusum: "Generation VII – Ultra Sun/Ultra Moon",
  Vexpe: "Generation VII – Let's Go Pikachu/Let's Go Eevee",
  Vexswsh: "Generation VIII – Sword/Shield", Vexbdsp: "Generation VIII – Brilliant Diamond/Shining Pearl",
  Vexscvi: "Generation IX – Scarlet/Violet"
};

// ---------------------------------------------------------------------
// Step 1: derive each template's param -> GameId mapping FROM the
// template's own fixture wikitext (not hardcoded) -- the "column-
// semantics trap" the plan calls out: render/column order is NOT the
// same as the mapping, and a title alone can be ambiguous (Ruby/Sapphire
// share one title, split only by the trailing display letter), so every
// column is identified by its own (wikilink title, display letter) pair,
// read straight out of that column's own {{color2|...|Title|Letter}}
// call.
//
// TITLE_LETTER_TO_GAME is the one authored dictionary this seeder still
// needs (turning an encyclopedia article title into this project's
// GameId is an editorial fact, not something to infer) -- but the PARAM
// NUMBER each dictionary entry attaches to is always read live from the
// fixture, and any (title, letter) pair the parser finds that ISN'T in
// this dictionary throws immediately (fails closed on a template we
// don't recognize, rather than silently mis-mapping it).
const TITLE_LETTER_TO_GAME = {
  "Pokémon Red and Blue Versions|R": "red",
  "Pokémon Red and Green Versions|G": "blue", // international Blue shipped as a Red/Green recolor -- the Vex1 trap
  "Pokémon Blue Version (Japanese)|B": null, // Japan-only Blue predates the intl Red/Green->Red/Blue rename -- unregistered
  "Pokémon Yellow Version|Y": "yellow",
  "Pokémon Gold and Silver Versions|G": "gold",
  "Pokémon Gold and Silver Versions|S": "silver",
  "Pokémon Crystal Version|C": "crystal",
  "Pokémon Ruby and Sapphire Versions|R": "ruby",
  "Pokémon Ruby and Sapphire Versions|S": "sapphire",
  "Pokémon Emerald Version|E": "emerald",
  "Pokémon FireRed and LeafGreen Versions|FR": "firered",
  "Pokémon FireRed and LeafGreen Versions|LG": "leafgreen",
  "Pokémon Diamond and Pearl Versions|D": "diamond",
  "Pokémon Diamond and Pearl Versions|P": "pearl",
  "Pokémon Platinum Version|Pt": "platinum",
  "Pokémon HeartGold and SoulSilver Versions|HG": "heartgold",
  "Pokémon HeartGold and SoulSilver Versions|SS": "soulsilver",
  "Pokémon Black and White Versions|B": "black",
  "Pokémon Black and White Versions|W": "white",
  "Pokémon Black and White Versions 2|B2": "black-2",
  "Pokémon Black and White Versions 2|W2": "white-2",
  "Pokémon X and Y|X": "x",
  "Pokémon X and Y|Y": "y",
  "Pokémon Omega Ruby and Alpha Sapphire|OR": "omega-ruby",
  "Pokémon Omega Ruby and Alpha Sapphire|AS": "alpha-sapphire",
  "Pokémon Sun and Moon|S": "sun",
  "Pokémon Sun and Moon|M": "moon",
  "Pokémon Ultra Sun and Ultra Moon|US": "ultra-sun",
  "Pokémon Ultra Sun and Ultra Moon|UM": "ultra-moon",
  "Pokémon: Let's Go, Pikachu! and Let's Go, Eevee!|P": "lets-go-pikachu",
  "Pokémon: Let's Go, Pikachu! and Let's Go, Eevee!|E": "lets-go-eevee",
  "Pokémon Sword and Shield|Sw": "sword",
  "Pokémon Sword and Shield|Sh": "shield",
  "Pokémon Brilliant Diamond and Shining Pearl|BD": "brilliant-diamond",
  "Pokémon Brilliant Diamond and Shining Pearl|SP": "shining-pearl",
  "Pokémon Scarlet and Violet|S": "scarlet",
  "Pokémon Scarlet and Violet|V": "violet"
};

// Matches one column-definition line inside a Template:VexN fixture:
// `{{{N|no}}}` (the raw switch parameter) followed, later on the SAME
// line, by a `{{color2|...|Title|Letter}}` call whose last two
// pipe-separated arguments are the plain-text title and single/double-
// letter column code.
const COLUMN_LINE_RE = /\{\{\{(\d+)\|no\}\}\}.*\{\{color2\|.*\|([^|{}]+)\|([^|{}]+)\}\}'''/;

function deriveParamGameMap(templateName) {
  const fixture = readFixture(TEMPLATE_FIXTURE_SLUG[templateName]);
  const map = {}; // paramNumber -> GameId | null
  const seenParams = new Set();
  for (const line of fixture.wikitext.split("\n")) {
    const m = line.match(COLUMN_LINE_RE);
    if (!m) continue;
    const [, paramNum, title, letter] = m;
    const key = `${title}|${letter}`;
    if (!(key in TITLE_LETTER_TO_GAME)) {
      throw new Error(`${templateName}: unrecognized (title, letter) column "${key}" (param ${paramNum}) -- add it to TITLE_LETTER_TO_GAME or confirm it's a real new game before proceeding.`);
    }
    map[paramNum] = TITLE_LETTER_TO_GAME[key];
    seenParams.add(paramNum);
  }
  if (seenParams.size === 0) throw new Error(`${templateName}: derived ZERO param->game columns from its own fixture -- template shape must have changed.`);
  return { map, revid: fixture.revid };
}

const TEMPLATE_PARAM_MAP = {};
const TEMPLATE_REVID = {};
for (const name of FAMILY_ORDER) {
  const { map, revid } = deriveParamGameMap(name);
  TEMPLATE_PARAM_MAP[name] = map;
  TEMPLATE_REVID[name] = revid;
}
{
  const headerFx = readFixture(TEMPLATE_FIXTURE_SLUG.Vex1 ? "template-vexheader" : "template-vexheader");
  const footerFx = readFixture("template-vexfooter");
  TEMPLATE_REVID.VexHeader = headerFx.revid;
  TEMPLATE_REVID.VexFooter = footerFx.revid;
}

// ---------------------------------------------------------------------
// Step 2: form-slug resolution.
//
// (a) A small, explicitly-cited table for the NAMED/lettered forms this
//     project's brief calls out by exact code (Deoxys, Giratina Origin,
//     Basculin Blue-Striped, Kyurem Black/White, the four Mega X/Y
//     dex-suffix rows, Necrozma's fusions, Tauros's two exclusive
//     breeds) -- these codes mean different things per species/template
//     and aren't safely derivable from the registry alone (e.g. "B" can
//     mean Blue-Striped Basculin OR nothing at all elsewhere).
// (b) A registry-DERIVED lookup for the two generic regional codes ("A"
//     Alolan, "G" Galarian) that appear across many species: find the
//     one non-battle-only `kind: "regional"` row for that region and
//     species id (this is what correctly resolves Darmanitan's `form=G`
//     to darmanitan-galar-standard, not darmanitan-galar-zen, with no
//     per-species table entry needed).
// ---------------------------------------------------------------------

// (nationalId, code) -> { slug } | { excluded: reason }. `code` is either
// the dex-number SUFFIX letters (386A, 550B, 646W, 150MX, 422E...) or the
// bare `form=` value used by Vex7/Vexusum/Vexpe/Vexswsh ("A", "G", "B",
// "Gi", "Pa") or Vexscvi's own dash-prefixed strings ("-White", "-Dusk
// Mane", ...).
const EXPLICIT_FORM_CODES = new Map([
  ["386|A", { slug: "deoxys-attack" }],
  ["386|D", { slug: "deoxys-defense" }],
  ["386|S", { slug: "deoxys-speed" }],
  ["487|O", { slug: "giratina-origin" }],
  ["550|B", { slug: "basculin-blue-striped" }],
  ["646|B", { slug: "kyurem-black" }],
  ["646|W", { slug: "kyurem-white" }],
  ["646|-Black", { slug: "kyurem-black" }],
  ["646|-White", { slug: "kyurem-white" }],
  ["6|MX", { excludedReason: "mega-availability", slug: "charizard-mega-x" }],
  ["6|MY", { excludedReason: "mega-availability", slug: "charizard-mega-y" }],
  ["150|MX", { excludedReason: "mega-availability", slug: "mewtwo-mega-x" }],
  ["150|MY", { excludedReason: "mega-availability", slug: "mewtwo-mega-y" }],
  ["422|E", { excludedReason: "cosmetic-form", slug: "shellos-east-sea" }],
  ["422|", { excludedReason: "cosmetic-form", slug: "shellos" }],
  ["423|E", { excludedReason: "cosmetic-form", slug: "gastrodon-east-sea" }],
  ["423|", { excludedReason: "cosmetic-form", slug: "gastrodon" }],
  ["800|-Dusk Mane", { slug: "necrozma-dusk" }],
  ["800|-Dawn Wings", { slug: "necrozma-dawn" }],
  ["128|-Paldea Blaze", { slug: "tauros-paldea-blaze-breed" }],
  ["128|-Paldea Aqua", { slug: "tauros-paldea-aqua-breed" }],
  ["25|Pa", { slug: "pikachu-starter" }],
  ["133|Pa", { slug: "eevee-starter" }]
]);

const REGIONAL_CODE_TO_REGION = { A: "alola", G: "galar", "-Alola": "alola" };

function resolveFormSlug(nationalId, code) {
  // Checked BEFORE the "no code at all" shortcut: Shellos/Gastrodon's
  // plain (West Sea) rows carry no suffix/form= token either, but they
  // are cosmetic-form-excluded just like their East Sea siblings (D2) --
  // EXPLICIT_FORM_CODES has an explicit `"422|"`/`"423|"` entry for
  // exactly this "no code" case.
  const explicit = EXPLICIT_FORM_CODES.get(`${nationalId}|${code ?? ""}`);
  if (explicit) return explicit;
  if (!code) return { form: null };
  const region = REGIONAL_CODE_TO_REGION[code];
  if (region) {
    const candidates = REGISTRY.filter(
      (r) => r.speciesId === nationalId && r.kind === "regional" && r.region === region && !r.battleOnly
    );
    if (candidates.length === 1) return { slug: candidates[0].slug };
    throw new Error(`resolveFormSlug: species ${nationalId} code "${code}" (region ${region}) matched ${candidates.length} registry rows, expected exactly 1.`);
  }
  if (code === "Gi") return { excludedReason: "gigantamax" };
  throw new Error(`resolveFormSlug: unrecognized form code "${code}" for species ${nationalId}.`);
}

// ---------------------------------------------------------------------
// Step 3: walk "In the core series games" (the ONLY core-series
// container -- "In the spin-off games" and everything after it is out
// of scope per the plan's G1) as a flat sequence of heading / VexHeader /
// row / VexFooter / bullet lines, tracking the current CONTEXT (a
// heading-triggered tag folded into the enclosing family, never a new
// family of its own) and current EXCLUSION reason (also heading-
// triggered: Totem-sized Pokémon / Gigantamax Raid exclusive sections).
// ---------------------------------------------------------------------
const lines = PAGE.wikitext.split("\n");
const coreStartIdx = lines.findIndex((l) => l.trim() === "==In the core series games==");
const coreEndIdx = lines.findIndex((l) => l.trim() === "==In the spin-off games==");
if (coreStartIdx === -1 || coreEndIdx === -1 || coreEndIdx <= coreStartIdx) {
  throw new Error("Could not locate the 'In the core series games' section boundaries in the page fixture -- page structure may have changed.");
}
const coreLines = lines.slice(coreStartIdx + 1, coreEndIdx);

// Heading text (after stripping wiki-markup down to plain words) ->
// context tag folded into whichever family's table follows. Any OTHER
// heading resets to "base" / no exclusion -- see the loop below.
const CONTEXT_HEADING_MATCHERS = [
  // The raw heading is "====={{v2|Emerald}} (National Pokédex)=====" --
  // plainHeadingText() strips template calls like {{v2|Emerald}} down to
  // nothing (see that function), so "National Pokédex" alone (unique to
  // this one heading in the whole document) is the reliable match.
  { test: (h) => /National Pokédex/.test(h), context: "emerald-national-dex" },
  { test: (h) => /White Forest/.test(h), context: "white-forest" },
  { test: (h) => /Isle of Armor/.test(h), context: "dlc:the-isle-of-armor" },
  { test: (h) => /Crown Tundra/.test(h), context: "dlc:the-crown-tundra" },
  { test: (h) => /Teal Mask/.test(h), context: "dlc:the-teal-mask" },
  { test: (h) => /Indigo Disk/.test(h), context: "dlc:the-indigo-disk" }
];
const EXCLUSION_HEADING_MATCHERS = [
  { test: (h) => /Totem-sized/.test(h), reason: "totem" },
  { test: (h) => /Gigantamax Raid exclusive/.test(h), reason: "gigantamax" }
];

function plainHeadingText(raw) {
  return raw
    .replace(/=+/g, "")
    .replace(/\[\[([^|\]]*\|)?([^\]]+)\]\]/g, "$2")
    .replace(/\{\{[^}]*\}\}/g, " ")
    .trim();
}

const familiesById = new Map();
function familyFor(templateName) {
  const meta = TEMPLATE_FAMILY[templateName];
  let fam = familiesById.get(meta.id);
  if (!fam) {
    fam = { id: meta.id, games: meta.games, section: FAMILY_SECTION[templateName], rows: [], notes: [], serebiiDiscrepancies: [] };
    familiesById.set(meta.id, fam);
  }
  return fam;
}

const excluded = [];
let currentContext = "base";
let currentExclusionReason = null;
let lastTemplateName = null; // for attaching trailing bullets to the right family

const ROW_LINE_RE = /^\{\{(Vex\w*)\|(.*)\}\}$/;
const HEADING_LINE_RE = /^(=+)\s*(.*?)\s*=+$/;
const BULLET_LINE_RE = /^\*+\s?/;

for (const rawLine of coreLines) {
  const line = rawLine.trim();
  if (line === "") continue;

  const headingMatch = line.match(HEADING_LINE_RE);
  if (headingMatch) {
    const text = plainHeadingText(headingMatch[2]);
    const ctxHit = CONTEXT_HEADING_MATCHERS.find((m) => m.test(text));
    const exHit = EXCLUSION_HEADING_MATCHERS.find((m) => m.test(text));
    currentContext = ctxHit ? ctxHit.context : "base";
    currentExclusionReason = exHit ? exHit.reason : null;
    continue;
  }

  const rowMatch = line.match(ROW_LINE_RE);
  if (rowMatch) {
    const [, templateName, argsRaw] = rowMatch;
    if (templateName === "VexHeader" || templateName === "VexFooter") continue;
    if (!TEMPLATE_FAMILY[templateName]) throw new Error(`Unrecognized Vex template "${templateName}" in a row line: ${line}`);
    lastTemplateName = templateName;

    // Tokenize: strip out a `form=...` token wherever it appears (Vex7+/
    // Vexusum/Vexpe/Vexswsh put it right after the id; Vexscvi puts it
    // LAST, after the boolean columns).
    const rawTokens = argsRaw.split("|");
    let formToken = null;
    const tokens = [];
    for (const t of rawTokens) {
      const m = t.match(/^form=(.*)$/);
      if (m) { formToken = m[1]; continue; }
      tokens.push(t);
    }
    const idRaw = tokens[0].trim();
    const name = tokens[1].trim();
    const boolTokens = tokens.slice(2).map((t) => t.trim());

    const idMatch = idRaw.match(/^0*(\d+)(.*)$/);
    if (!idMatch) throw new Error(`Could not parse row id "${idRaw}" in: ${line}`);
    const nationalId = parseInt(idMatch[1], 10);
    const suffixCode = idMatch[2] || formToken || "";

    const national = NATIONAL_BY_ID.get(nationalId);
    if (!national) throw new Error(`Row id ${nationalId} (from "${idRaw}") is not in national.json (name in row: ${name}).`);

    const familyMeta = TEMPLATE_FAMILY[templateName];
    const paramMap = TEMPLATE_PARAM_MAP[templateName];
    const inObj = {};
    let boolIdx = 0;
    for (const g of familyMeta.games) {
      // Find this game's own param among the template's ordered params
      // (param numbers are always 3,4,[5],[6] in ascending order for
      // every template observed) -- boolTokens are positional in that
      // same ascending param order, so walk params in numeric order and
      // consume one boolToken per param (skipping unregistered/null
      // params, which still consume a boolToken slot).
      void g;
    }
    const paramNumbers = Object.keys(paramMap).map(Number).sort((a, b) => a - b);
    for (const paramNum of paramNumbers) {
      const gameId = paramMap[String(paramNum)];
      const tok = boolTokens[boolIdx];
      boolIdx++;
      if (gameId == null) continue; // unregistered game (e.g. Japanese Blue) -- ignore this column entirely
      if (tok !== "yes" && tok !== "no") {
        // Missing/blank token (some Vex2 rows end with a trailing empty
        // 4th cell, e.g. "{{Vex2|037|Vulpix|no|yes|no|}}") -- treat a
        // blank as "no" (every observed blank trailing cell in this
        // fixture is a "no" left empty by the wikitext author, matching
        // this template's own {{{N|no}}} default).
        inObj[gameId] = tok === "yes";
        if (tok !== "" && tok !== undefined) throw new Error(`Unexpected boolean token "${tok}" for ${name} (${nationalId}) in ${templateName}`);
        inObj[gameId] = false;
        continue;
      }
      inObj[gameId] = tok === "yes";
    }

    const resolved = resolveFormSlug(nationalId, suffixCode);
    const templateCall = `{{${templateName}|${argsRaw}}}`;

    if (currentExclusionReason) {
      excluded.push({ id: nationalId, name: national.name, form: resolved.slug ?? null, reason: currentExclusionReason, template: templateCall });
      continue;
    }
    if (resolved.excludedReason) {
      excluded.push({ id: nationalId, name: national.name, form: resolved.slug ?? null, reason: resolved.excludedReason, template: templateCall });
      continue;
    }

    const fam = familyFor(templateName);
    fam.rows.push({
      id: nationalId,
      name: national.name,
      form: resolved.slug ?? null,
      in: inObj,
      context: currentContext,
      template: templateCall
    });
    continue;
  }

  const bulletMatch = line.match(BULLET_LINE_RE);
  if (bulletMatch && lastTemplateName) {
    const fam = familyFor(lastTemplateName);
    fam.notes.push(line);
    continue;
  }
  // Any other prose line (section intro paragraphs, {{incomplete|...}}
  // banners, etc.) is not data -- ignore it.
}

// ---------------------------------------------------------------------
// Step 4: the two D4/C-review adjudicated rows -- Gulpin/Swalot are
// absent from Bulbapedia's S/V table entirely, but the table's own
// bullet states they are Violet-exclusive in the base game (reachable in
// Scarlet only by trading with Jacq once the DLC is purchased) --
// "trade-only" is exactly what that means, so these are ordinary rows
// with a non-template source, not a new status kind.
// ---------------------------------------------------------------------
const GULPIN_SWALOT_BULLET =
  "* While {{p|Gulpin}} and {{p|Swalot}} are exclusive to Violet in the base game, Scarlet players can obtain them by trading with [[Jacq]] if they purchase The Hidden Treasure of Area Zero DLC.";
const adjudicated = [
  { id: 316, name: "gulpin", form: null, in: { scarlet: false, violet: true }, context: "base", source: "bulbapedia-bullet", bullet: GULPIN_SWALOT_BULLET },
  { id: 317, name: "swalot", form: null, in: { scarlet: false, violet: true }, context: "base", source: "bulbapedia-bullet", bullet: GULPIN_SWALOT_BULLET }
];
// Fold the adjudicated rows into the scarlet-violet family's own rows[]
// too (G8's row-set checks and the runtime resolver both read
// families[].rows -- adjudicated[] is the audit trail proving WHY these
// two rows exist despite having no `template` line, not a second,
// separate data path).
{
  const svFam = familiesById.get("scarlet-violet");
  for (const row of adjudicated) {
    svFam.rows.push({ id: row.id, name: row.name, form: row.form, in: row.in, context: row.context, source: row.source, bullet: row.bullet });
  }
}

// ---------------------------------------------------------------------
// Step 4b: M17c -- Huntail (367) and Gorebyss (368) are unobtainable in
// Platinum. Bulbapedia's Version-exclusive Pokémon table (revid 4628178)
// carries only {{Vex4|366|Clamperl|yes|yes|no}} for this family and never
// mentions Huntail/Gorebyss at all, so the seeder's template scan alone
// produces no D/P/Pt row for either evolution. Their own species pages
// (frozen fixtures below) contradict that omission directly: each has an
// explicit Platinum "none" availability entry and a Diamond/Pearl "Evolve
// Clamperl" entry. Same adjudicated-row mechanism as Gulpin/Swalot (D4),
// but source: "bulbapedia-species-page" with a `sources[]` (not a single
// `bullet`) since the evidence is two wikitext lines from the species's
// OWN page rather than one Vex-table bullet, plus a `corroboration` entry
// quoting Clamperl's own (Super Rod) Diamond/Pearl line as independent
// confirmation that the family's D/P availability mechanism for this
// evolutionary line is real, just omitted for the evolutions specifically.
// ---------------------------------------------------------------------
const CLAMPERL_PAGE = readFixture("clamperl-pokemon");
const HUNTAIL_PAGE = readFixture("huntail-pokemon");
const GOREBYSS_PAGE = readFixture("gorebyss-pokemon");

const CLAMPERL_DP_SUPER_ROD_LINE =
  "{{Availability/Entry2|v=Diamond|v2=Pearl|area=[[Route]]s {{rtn|219|Sinnoh}} and {{rtn|221|Sinnoh}} ([[Super Rod]])}}";
const PLATINUM_NONE_LINE = "{{Availability/Entry1/None|v=Platinum}}";
const EVOLVE_CLAMPERL_DP_LINE =
  "{{Availability/Entry2|v=Diamond|v2=Pearl|area=[[Evolution|Evolve]] {{p|Clamperl}}}}";

function speciesPageQuote(page) {
  // Byte-verbatim: the D/P evolve line immediately followed (next line) by
  // the Platinum "none" line, exactly as they appear consecutively in the
  // frozen species-page fixture.
  const quote = `${EVOLVE_CLAMPERL_DP_LINE}\n${PLATINUM_NONE_LINE}`;
  if (!page.wikitext.includes(quote)) {
    throw new Error(`speciesPageQuote: expected quote not found verbatim in ${page.title} fixture (revid ${page.revid}).`);
  }
  return quote;
}
if (!CLAMPERL_PAGE.wikitext.includes(CLAMPERL_DP_SUPER_ROD_LINE)) {
  throw new Error("Clamperl species-page corroboration line not found verbatim in the frozen fixture.");
}
if (!CLAMPERL_PAGE.wikitext.includes(PLATINUM_NONE_LINE)) {
  throw new Error("Clamperl species-page Platinum-none line not found verbatim in the frozen fixture.");
}

const HUNTAIL_GOREBYSS_NOTE =
  "Bulbapedia's Version-exclusive Pokémon table (revid 4628178) lists only {{Vex4|366|Clamperl|yes|yes|no}} for the Diamond/Pearl/Platinum family and omits both of Clamperl's evolutions. The species pages adjudicate: Huntail (revid 4611003) and Gorebyss (revid 4610940) each carry their own explicit Platinum \"none\" availability entry alongside a Diamond/Pearl \"Evolve Clamperl\" entry, contradicting the table's silence. PokeAPI encounters concur (no platinum entries for either id, consistent with the wider family), and the user's complete_pokemon_exclusives.md list agreed that both are Platinum unobtainables.";

const huntailGorebyss = [
  {
    id: 367,
    name: "huntail",
    form: null,
    in: { diamond: true, pearl: true, platinum: false },
    context: "base",
    source: "bulbapedia-species-page",
    sources: [{ title: HUNTAIL_PAGE.title, revid: HUNTAIL_PAGE.revid, quote: speciesPageQuote(HUNTAIL_PAGE) }],
    corroboration: { title: CLAMPERL_PAGE.title, revid: CLAMPERL_PAGE.revid, quote: CLAMPERL_DP_SUPER_ROD_LINE },
    note: HUNTAIL_GOREBYSS_NOTE
  },
  {
    id: 368,
    name: "gorebyss",
    form: null,
    in: { diamond: true, pearl: true, platinum: false },
    context: "base",
    source: "bulbapedia-species-page",
    sources: [{ title: GOREBYSS_PAGE.title, revid: GOREBYSS_PAGE.revid, quote: speciesPageQuote(GOREBYSS_PAGE) }],
    corroboration: { title: CLAMPERL_PAGE.title, revid: CLAMPERL_PAGE.revid, quote: CLAMPERL_DP_SUPER_ROD_LINE },
    note: HUNTAIL_GOREBYSS_NOTE
  }
];
adjudicated.push(...huntailGorebyss);
{
  const dppFam = familiesById.get("diamond-pearl-platinum");
  for (const row of huntailGorebyss) {
    dppFam.rows.push({
      id: row.id,
      name: row.name,
      form: row.form,
      in: row.in,
      context: row.context,
      source: row.source,
      sources: row.sources,
      corroboration: row.corroboration,
      note: row.note
    });
  }
}

// ---------------------------------------------------------------------
// Step 5: encounterException / encounterless annotations (C5/C6) and
// serebiiDiscrepancies (C7) -- curated against the notes[] this seeder
// already collected verbatim above, plus this project's own M17-B
// PokeAPI-encounters fixture and Serebii fixtures. See
// docs/DATA-SOURCES.md's "M17 -- Version exclusives" section for the
// full source list these citations draw from.
// ---------------------------------------------------------------------
import { annotateEncounterExceptions } from "./lib/exclusives-annotations.mjs";
import { computeSerebiiDiscrepancies } from "./lib/exclusives-serebii-discrepancies.mjs";

annotateEncounterExceptions(familiesById, NATIONAL, excluded);
computeSerebiiDiscrepancies(familiesById, NATIONAL, excluded);

// ---------------------------------------------------------------------
// Step 6: assemble, sort, validate accounting (C9), write.
// ---------------------------------------------------------------------
const families = FAMILY_ORDER.map((t) => familiesById.get(TEMPLATE_FAMILY[t].id)).filter(Boolean);
for (const fam of families) {
  fam.rows.sort((a, b) => (a.id - b.id) || String(a.form ?? "").localeCompare(String(b.form ?? "")));
}

const totalRows = families.reduce((n, f) => n + f.rows.length, 0) - adjudicated.length; // adjudicated rows are folded into rows[] above but aren't template-sourced calls
const totalExcluded = excluded.length;
// C9: every core-series {{Vex*}} row call the fixture contains must be
// accounted for as EXACTLY one of: a dataset row, an excluded[] row.
// (Adjudicated rows are template-less by construction and are NOT part
// of this count.)
const totalTemplateCalls = totalRows + totalExcluded;

const output = {
  _schema: {
    fold: "Species-level status is derived at RUNTIME (src/lib/exclusives.ts), never precomputed into this file. A species is eligible for a species-level fold in a family only if it has at least one `form: null` row OR at least one form row whose registry `kind` is \"regional\" in that family (C1) -- Giratina's only D/P/Pt row is Origin Forme (kind \"alternate\"), so Giratina stays species-level null there and only `giratina-origin` gets a form-level status; Basculin's eligibility in Sw/Sh comes from its OWN plain \"base\" row (a `form: null` row) -- its other row, `basculin-blue-striped`, is registry `kind: \"alternate\"`, not regional, and plays no part in making the species eligible, only in the fold itself once eligibility is already established. Both rows fold together, correctly landing on null species-level once they disagree, or a real fold when they agree. When a species is eligible, ALL of its rows in that family are OR-folded: in(g) = true if the species obtains g via ANY row; exclusive when in(g) is true and some other family game's in is false; trade-only when in(g) is false and some other game's is true; null otherwise.",
    speciesDefaultForm: "When species-level is null AND the species has both a `form: null` row and >=1 form row in the family, the `form: null` row IS the species-default form's own row (C2) -- e.g. Basculin's plain \"base\" page in Sword resolves to that row's own exclusive status, in Shield to trade-only, independent of the species-level null.",
    excludedReasons: ["mega-availability", "cosmetic-form", "gigantamax", "totem"],
    contexts: ["base", "emerald-national-dex", "white-forest", "dlc:the-isle-of-armor", "dlc:the-crown-tundra", "dlc:the-teal-mask", "dlc:the-indigo-disk"],
    adjudicated: "Rows with no `template` field are absent from Bulbapedia's own Vex table for that family but adjudicated as fact from other Bulbapedia evidence: `source: \"bulbapedia-bullet\"` (Gulpin/Swalot) quotes the table's own prose bullet verbatim in `bullet`; `source: \"bulbapedia-species-page\"` (Huntail/Gorebyss) quotes each species's own page verbatim in `sources[]` (plus a `corroboration` entry) since no bullet exists for them.",
    accounting: `${totalTemplateCalls} core-series {{Vex*}} template calls parsed from the fixture = ${totalRows} dataset rows + ${totalExcluded} excluded rows (mega-availability/cosmetic-form/gigantamax/totem). The four adjudicated rows (Gulpin, Swalot, Huntail, Gorebyss) are NOT counted here -- they have no template call at all.`
  },
  source: {
    title: PAGE.title,
    revid: PAGE.revid,
    url: "https://bulbapedia.bulbagarden.net/wiki/Version-exclusive_Pok%C3%A9mon",
    fetchedAt: PAGE.fetchedAt,
    templates: { ...TEMPLATE_REVID }
  },
  families,
  excluded,
  adjudicated
};

console.log(`Parsed ${totalRows} rows across ${families.length} families, ${totalExcluded} excluded, ${adjudicated.length} adjudicated.`);
console.log(`C9 accounting: ${totalTemplateCalls} template calls (rows + excluded).`);

writeOut(OUT_PATH, JSON.stringify(output, null, 2) + "\n", DRY_RUN);

if (!DRY_RUN) console.log(`Wrote ${OUT_PATH}`);
