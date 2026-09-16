// M17-B gate: validates src/data/species/version-exclusives.json and
// src/lib/exclusives.ts against the frozen Bulbapedia/Serebii/PokeAPI
// fixtures this milestone captured, plus a runtime smoke test of the
// resolver itself.
//
// Per the plan's D7, this file's re-parser is written INDEPENDENTLY of
// scripts/seed-exclusives.mjs -- a different structural approach
// (splitting the page into {{VexHeader}}...{{VexFooter}} BLOCKS up
// front, rather than a line-by-line state machine) and its own,
// separately-derived param->game mapping, sharing no helper module with
// the seeder or its scripts/lib/exclusives-*.mjs libraries.
//
// Run with: node --experimental-strip-types --import
// scripts/lib/alias-hook.mjs scripts/verify-exclusives.mjs [--offline]
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import https from "node:https";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..");
const BULBA_DIR = join(REPO_ROOT, "scripts", "fixtures", "bulba-pages-2026-09-15");
const SEREBII_DIR = join(REPO_ROOT, "scripts", "fixtures", "serebii-exclusives-2026-09-15");
const ENCOUNTERS_FIXTURE_PATH = join(REPO_ROOT, "scripts", "fixtures", "pokeapi-encounters-2026-09-15.json");
const DATA_PATH = join(REPO_ROOT, "src", "data", "species", "version-exclusives.json");
const UA = "DefinitiveDex/M17 (contact: s0ckzz@gmail.com)";

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

let failures = 0;
let skipped = 0;
const report = [];
function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}
function skip(label, reason) {
  report.push(`SKIP ${label} | ${reason}`);
  skipped++;
}
function readJson(p) {
  return JSON.parse(readFileSync(p, "utf8"));
}
function httpsGetText(url, headers) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers }, (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      })
      .on("error", reject);
  });
}
async function httpsGetJson(url, headers) {
  const { body } = await httpsGetText(url, headers);
  return JSON.parse(body);
}
const DATA = readJson(DATA_PATH);
const NATIONAL = readJson(join(REPO_ROOT, "src", "data", "dex", "national.json"));
const REGISTRY = readJson(join(REPO_ROOT, "src", "data", "forms", "registry.json"));
const MEGA_AVAILABILITY = readJson(join(REPO_ROOT, "src", "data", "forms", "mega-availability.json"));
const NATIONAL_MAX = Math.max(...NATIONAL.map((e) => e.id));
const REGISTRY_BY_SLUG = new Map(REGISTRY.map((r) => [r.slug, r]));

const REGISTERED_GAME_IDS = new Set([
  "x", "y", "omega-ruby", "alpha-sapphire", "red", "blue", "yellow", "gold", "silver", "crystal",
  "ruby", "sapphire", "emerald", "firered", "leafgreen", "diamond", "pearl", "platinum", "heartgold",
  "soulsilver", "black", "white", "black-2", "white-2", "sun", "moon", "ultra-sun", "ultra-moon",
  "lets-go-pikachu", "lets-go-eevee", "sword", "shield", "brilliant-diamond", "shining-pearl",
  "legends-arceus", "scarlet", "violet", "legends-za"
]);
const LEGENDS_GAME_IDS = new Set(["legends-arceus", "legends-za"]);

// Item 7 (Opus review): a hostile mutation (e.g. deleting the pinned
// Ekans row) used to throw an unhandled TypeError partway through PART 6
// and lose the ENTIRE report -- every PASS/FAIL already accumulated
// vanished with it, so a real regression could crash the gate into
// looking like it "didn't run" rather than FAILing loudly. Every check
// from here through the end of PART 8 runs inside this one try/catch;
// an uncaught exception becomes one more FAIL line (with the stack
// attached) and the Summary section below still always prints the full
// report and exits non-zero.
try {

// =========================================================================
// PART 1: shape checks (G8.1)
// =========================================================================
{
  check("version-exclusives.json has _schema/source/families/excluded/adjudicated", !!(DATA._schema && DATA.source && DATA.families && DATA.excluded && DATA.adjudicated));
  check("16 families", DATA.families.length === 16, `got ${DATA.families.length}`);

  const gameToFamilyCount = new Map();
  for (const fam of DATA.families) {
    for (const g of fam.games) gameToFamilyCount.set(g, (gameToFamilyCount.get(g) || 0) + 1);
  }
  let everyGameOnce = true;
  for (const g of REGISTERED_GAME_IDS) {
    if (LEGENDS_GAME_IDS.has(g)) {
      if (gameToFamilyCount.has(g)) { everyGameOnce = false; check(`Legends game "${g}" belongs to NO family`, false); }
      continue;
    }
    if (gameToFamilyCount.get(g) !== 1) { everyGameOnce = false; check(`game "${g}" belongs to exactly one family`, false, `count=${gameToFamilyCount.get(g) || 0}`); }
  }
  check("every non-Legends registered game appears in exactly one family; Legends games in none", everyGameOnce);

  let rowsOk = true;
  let sortedOk = true;
  const seenRowKeys = new Set();
  for (const fam of DATA.families) {
    const famGameSet = new Set(fam.games);
    let prevId = -1, prevForm = "";
    for (const row of fam.rows) {
      if (row.id < prevId || (row.id === prevId && String(row.form ?? "") < prevForm)) sortedOk = false;
      prevId = row.id; prevForm = String(row.form ?? "");

      const key = `${fam.id}|${row.id}|${row.form ?? ""}`;
      if (seenRowKeys.has(key)) { rowsOk = false; check(`duplicate row ${key}`, false); }
      seenRowKeys.add(key);

      if (row.id < 1 || row.id > NATIONAL_MAX) { rowsOk = false; check(`row id ${row.id} within 1..${NATIONAL_MAX}`, false); }
      if (row.form) {
        const reg = REGISTRY_BY_SLUG.get(row.form);
        if (!reg) { rowsOk = false; check(`form slug "${row.form}" exists in registry.json`, false); }
        else if (reg.speciesId !== row.id) { rowsOk = false; check(`form slug "${row.form}" belongs to species ${row.id}`, false, `registry says speciesId=${reg.speciesId}`); }
      }
      const inKeys = Object.keys(row.in).sort();
      const famKeys = [...famGameSet].sort();
      if (JSON.stringify(inKeys) !== JSON.stringify(famKeys)) { rowsOk = false; check(`row ${key} in-keys == family games exactly`, false, `${JSON.stringify(inKeys)} vs ${JSON.stringify(famKeys)}`); }
      const trueCount = Object.values(row.in).filter((v) => v === true).length;
      const falseCount = Object.values(row.in).filter((v) => v === false).length;
      if (trueCount < 1 || falseCount < 1) { rowsOk = false; check(`row ${key} has >=1 true and >=1 false`, false, JSON.stringify(row.in)); }
    }
  }
  check("every family's rows sorted by id then form", sortedOk);
  check("every row: valid id, form ownership, in-keys==family games, >=1 true/false (see individual FAILs above if any)", rowsOk);

  let excludedOk = true;
  const validReasons = new Set(["mega-availability", "cosmetic-form", "gigantamax", "totem"]);
  for (const e of DATA.excluded) {
    if (!validReasons.has(e.reason)) { excludedOk = false; check(`excluded row reason "${e.reason}" is one of the 4 documented reasons`, false); }
    if (!e.template) { excludedOk = false; check(`excluded row for ${e.id} has a template line`, false); }
  }
  check("every excluded[] row has a documented reason and a template line", excludedOk);

  let adjudicatedOk = true;
  for (const a of DATA.adjudicated) {
    if (a.source === "bulbapedia-bullet") {
      if (!a.bullet) adjudicatedOk = false;
    } else if (a.source === "bulbapedia-species-page") {
      if (!Array.isArray(a.sources) || a.sources.length === 0 || a.sources.some((s) => !s.title || !s.revid || !s.quote)) adjudicatedOk = false;
    } else {
      adjudicatedOk = false;
    }
  }
  check("adjudicated[] has exactly 4 rows (Gulpin/Swalot source:bulbapedia-bullet with a bullet quote; Huntail/Gorebyss source:bulbapedia-species-page with a sources[] of {title,revid,quote})", DATA.adjudicated.length === 4 && adjudicatedOk);
}

// =========================================================================
// PART 2: INDEPENDENT re-parse of the frozen Bulbapedia fixtures.
// Written from scratch: block-split on {{VexHeader}}...{{VexFooter}}
// pairs (not the seeder's line-scan state machine), and re-derives every
// template's param->game map from scratch by locating each column's own
// `{{{N|no}}}` + trailing plain-text title/letter, exactly as the seeder
// does independently, but with its own regex and its own control flow.
// =========================================================================
const bulbaFixtureFiles = readdirSync(BULBA_DIR).filter((f) => f.endsWith(".json"));
const bulbaBySlug = new Map(bulbaFixtureFiles.map((f) => [f.replace(/\.json$/, ""), readJson(join(BULBA_DIR, f))]));
const PAGE_FX = bulbaBySlug.get("version-exclusive-pok-mon");

const TEMPLATE_SLUGS = {
  Vex1: "template-vex1", Vex2: "template-vex2", Vex3: "template-vex3", Vexfl: "template-vexfl",
  Vex4: "template-vex4", Vexhs: "template-vexhs", Vex5: "template-vex5", Vexb2w2: "template-vexb2w2",
  Vex6: "template-vex6", Vexoras: "template-vexoras", Vex7: "template-vex7", Vexusum: "template-vexusum",
  Vexpe: "template-vexpe", Vexswsh: "template-vexswsh", Vexbdsp: "template-vexbdsp", Vexscvi: "template-vexscvi"
};
const TITLE_LETTER_TO_GAME_INDEPENDENT = {
  "Pokémon Red and Blue Versions|R": "red", "Pokémon Red and Green Versions|G": "blue",
  "Pokémon Blue Version (Japanese)|B": null, "Pokémon Yellow Version|Y": "yellow",
  "Pokémon Gold and Silver Versions|G": "gold", "Pokémon Gold and Silver Versions|S": "silver",
  "Pokémon Crystal Version|C": "crystal", "Pokémon Ruby and Sapphire Versions|R": "ruby",
  "Pokémon Ruby and Sapphire Versions|S": "sapphire", "Pokémon Emerald Version|E": "emerald",
  "Pokémon FireRed and LeafGreen Versions|FR": "firered", "Pokémon FireRed and LeafGreen Versions|LG": "leafgreen",
  "Pokémon Diamond and Pearl Versions|D": "diamond", "Pokémon Diamond and Pearl Versions|P": "pearl",
  "Pokémon Platinum Version|Pt": "platinum", "Pokémon HeartGold and SoulSilver Versions|HG": "heartgold",
  "Pokémon HeartGold and SoulSilver Versions|SS": "soulsilver", "Pokémon Black and White Versions|B": "black",
  "Pokémon Black and White Versions|W": "white", "Pokémon Black and White Versions 2|B2": "black-2",
  "Pokémon Black and White Versions 2|W2": "white-2", "Pokémon X and Y|X": "x", "Pokémon X and Y|Y": "y",
  "Pokémon Omega Ruby and Alpha Sapphire|OR": "omega-ruby", "Pokémon Omega Ruby and Alpha Sapphire|AS": "alpha-sapphire",
  "Pokémon Sun and Moon|S": "sun", "Pokémon Sun and Moon|M": "moon",
  "Pokémon Ultra Sun and Ultra Moon|US": "ultra-sun", "Pokémon Ultra Sun and Ultra Moon|UM": "ultra-moon",
  "Pokémon: Let's Go, Pikachu! and Let's Go, Eevee!|P": "lets-go-pikachu", "Pokémon: Let's Go, Pikachu! and Let's Go, Eevee!|E": "lets-go-eevee",
  "Pokémon Sword and Shield|Sw": "sword", "Pokémon Sword and Shield|Sh": "shield",
  "Pokémon Brilliant Diamond and Shining Pearl|BD": "brilliant-diamond", "Pokémon Brilliant Diamond and Shining Pearl|SP": "shining-pearl",
  "Pokémon Scarlet and Violet|S": "scarlet", "Pokémon Scarlet and Violet|V": "violet"
};
function independentParamMap(templateName) {
  const fx = bulbaBySlug.get(TEMPLATE_SLUGS[templateName]);
  const out = {};
  for (const line of fx.wikitext.split("\n")) {
    const m = line.match(/\{\{\{(\d+)\|no\}\}\}[\s\S]*?\|([^|{}]+)\|([^|{}]+)\}\}'''/);
    if (!m) continue;
    const gk = `${m[2]}|${m[3]}`;
    if (!(gk in TITLE_LETTER_TO_GAME_INDEPENDENT)) throw new Error(`independent parser: unknown column "${gk}" in ${templateName}`);
    out[m[1]] = TITLE_LETTER_TO_GAME_INDEPENDENT[gk];
  }
  return out;
}
const INDEPENDENT_PARAM_MAPS = {};
for (const t of Object.keys(TEMPLATE_SLUGS)) INDEPENDENT_PARAM_MAPS[t] = independentParamMap(t);

const TEMPLATE_TO_FAMILY_INDEPENDENT = {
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

// Block-split: every {{VexHeader...}} up to the FOLLOWING {{VexFooter...}}
// is one block; blocks are found by simple indexOf scanning rather than
// a line-oriented loop.
function findBlocks(wikitext) {
  const blocks = [];
  let searchFrom = 0;
  for (;;) {
    const h = wikitext.indexOf("{{VexHeader", searchFrom);
    if (h === -1) break;
    const f = wikitext.indexOf("{{VexFooter", h);
    if (f === -1) break;
    const fEnd = wikitext.indexOf("}}", f) + 2;
    blocks.push({ start: h, end: fEnd, text: wikitext.slice(h, fEnd) });
    searchFrom = fEnd;
  }
  return blocks;
}
const coreStart = PAGE_FX.wikitext.indexOf("==In the core series games==");
const coreEnd = PAGE_FX.wikitext.indexOf("==In the spin-off games==");
const coreWikitext = PAGE_FX.wikitext.slice(coreStart, coreEnd);
const blocks = findBlocks(coreWikitext);
check("independent re-parse: found >=16 {{VexHeader}}...{{VexFooter}} blocks (some families have >1 subsection block)", blocks.length >= 16, `found ${blocks.length}`);

function headingsBetween(wikitext, fromIdx, toIdx) {
  const chunk = wikitext.slice(fromIdx, toIdx);
  const out = [];
  for (const m of chunk.matchAll(/(={3,5})\s*(.*?)\s*\1/g)) out.push(m[2]);
  return out;
}
function classifyContext(headingTexts) {
  const joined = headingTexts.join(" | ");
  if (/National Pokédex/.test(joined) || (/Emerald/.test(joined) && /National/.test(joined))) return { context: "emerald-national-dex" };
  if (/White Forest/.test(joined)) return { context: "white-forest" };
  if (/Isle of Armor/.test(joined)) return { context: "dlc:the-isle-of-armor" };
  if (/Crown Tundra/.test(joined)) return { context: "dlc:the-crown-tundra" };
  if (/Teal Mask/.test(joined)) return { context: "dlc:the-teal-mask" };
  if (/Indigo Disk/.test(joined)) return { context: "dlc:the-indigo-disk" };
  if (/Totem-sized/.test(joined)) return { excludedReason: "totem" };
  if (/Gigantamax Raid exclusive/.test(joined)) return { excludedReason: "gigantamax" };
  return { context: "base" };
}

const independentRows = []; // { familyId, id, form, in, context, template }
const independentExcluded = []; // { id, form, reason, template }
let prevBlockEnd = 0;
for (const block of blocks) {
  const headingsSincePrev = headingsBetween(coreWikitext, prevBlockEnd, block.start);
  // Accumulate headings seen since the LAST block too (context/exclusion
  // persists across consecutive blocks until a NEW heading appears) --
  // track a running list rather than re-deriving from scratch each time.
  independentRows._lastHeadings = headingsSincePrev.length > 0 ? headingsSincePrev : independentRows._lastHeadings;
  prevBlockEnd = block.end;

  // The block's FIRST template token is always {{VexHeader|...}} itself
  // (that's what findBlocks anchors on) -- find the first token that is
  // one of the 16 real family templates, not Header/Footer.
  const allTemplateNames = [...block.text.matchAll(/\{\{(Vex\w*)\|/g)].map((m) => m[1]);
  const templateName = allTemplateNames.find((n) => TEMPLATE_TO_FAMILY_INDEPENDENT[n]);
  if (!templateName) continue;
  const famMeta = TEMPLATE_TO_FAMILY_INDEPENDENT[templateName];
  const paramMap = INDEPENDENT_PARAM_MAPS[templateName];
  const paramNums = Object.keys(paramMap).map(Number).sort((a, b) => a - b);

  const classification = classifyContext(independentRows._lastHeadings ?? []);

  const rowLineRe = new RegExp(`\\{\\{${templateName}\\|([^}]*)\\}\\}`, "g");
  let rm;
  while ((rm = rowLineRe.exec(block.text))) {
    const templateCall = `{{${templateName}|${rm[1]}}}`;
    const rawTokens = rm[1].split("|");
    let formToken = null;
    const tokens = [];
    for (const t of rawTokens) {
      const fm = t.match(/^form=(.*)$/);
      if (fm) { formToken = fm[1]; continue; }
      tokens.push(t);
    }
    const idRaw = tokens[0].trim();
    const boolTokens = tokens.slice(2).map((t) => t.trim());
    const idMatch = idRaw.match(/^0*(\d+)(.*)$/);
    if (!idMatch) continue;
    const id = parseInt(idMatch[1], 10);
    const suffix = idMatch[2] || formToken || "";

    if (classification.excludedReason) {
      independentExcluded.push({ id, suffix, reason: classification.excludedReason, template: templateCall });
      continue;
    }
    // Cosmetic-form (Shellos/Gastrodon 422/423, Vexoras) -- independent
    // detection by id alone, same structural fact the seeder uses.
    if (templateName === "Vexoras" && (id === 422 || id === 423)) {
      independentExcluded.push({ id, suffix, reason: "cosmetic-form", template: templateCall });
      continue;
    }
    if (templateName === "Vex6" && (suffix === "MX" || suffix === "MY")) {
      independentExcluded.push({ id, suffix, reason: "mega-availability", template: templateCall });
      continue;
    }

    const inObj = {};
    let bi = 0;
    for (const pn of paramNums) {
      const g = paramMap[String(pn)];
      const tok = boolTokens[bi]; bi++;
      if (g == null) continue;
      inObj[g] = tok === "yes";
    }
    independentRows.push({ familyId: famMeta.id, id, suffix, in: inObj, context: classification.context, template: templateCall });
  }
}
check("independent re-parse: at least 850 core-series data rows found", independentRows.length >= 850, `found ${independentRows.length}`);
check("independent re-parse: at least 20 excluded rows found (mega/cosmetic/totem/gigantamax)", independentExcluded.length >= 20, `found ${independentExcluded.length}`);

// C9: total core-series {{Vex*}} calls == dataset rows + excluded rows
// (the one check that catches a silently dropped row).
{
  const totalDatasetRows = DATA.families.reduce((n, f) => n + f.rows.filter((r) => r.template).length, 0);
  const totalIndependent = independentRows.length + independentExcluded.length;
  check("C9: independent re-parse total (rows + excluded) == 903", totalIndependent === 903, `got ${totalIndependent}`);
  check("C9: dataset's own template-sourced rows + excluded[] == independent re-parse total", totalDatasetRows + DATA.excluded.length === totalIndependent,
    `dataset=${totalDatasetRows + DATA.excluded.length} independent=${totalIndependent}`);
}

// Row-set equality: every independently-parsed row must appear in the
// dataset with the SAME in{}/context, and vice versa (excluding the 2
// adjudicated rows, which have no template call to independently find).
{
  const datasetTemplateRows = new Map();
  for (const fam of DATA.families) {
    for (const row of fam.rows) {
      if (!row.template) continue;
      datasetTemplateRows.set(row.template, row);
    }
  }
  let mismatches = 0;
  for (const irow of independentRows) {
    const drow = datasetTemplateRows.get(irow.template);
    if (!drow) { mismatches++; continue; }
    if (JSON.stringify(drow.in) !== JSON.stringify(irow.in) || drow.context !== irow.context) mismatches++;
  }
  check("independent re-parse: every parsed row's template call, in{} and context match the dataset exactly", mismatches === 0, `${mismatches} mismatches`);
  check("independent re-parse: every dataset template-sourced row's template string is found verbatim in the page fixture",
    [...datasetTemplateRows.keys()].every((t) => PAGE_FX.wikitext.includes(t)));

  const independentTemplateSet = new Set(independentRows.map((r) => r.template));
  const missingFromIndependent = [...datasetTemplateRows.keys()].filter((t) => !independentTemplateSet.has(t));
  check("independent re-parse: no dataset row is missing from the independent parse", missingFromIndependent.length === 0, missingFromIndependent.slice(0, 5).join(", "));
}
// Exclusions absent from the dataset's own rows[].
{
  const datasetRowTemplates = new Set();
  for (const fam of DATA.families) for (const row of fam.rows) if (row.template) datasetRowTemplates.add(row.template);
  const leaked = independentExcluded.filter((e) => datasetRowTemplates.has(e.template));
  check("independent re-parse: no excluded (mega/cosmetic/totem/gigantamax) row leaked into the dataset's rows[]", leaked.length === 0, leaked.map((e) => e.template).join(", "));
}
// Item 6 (Opus review): a one-byte change in an excluded[] `template`
// string used to pass silently (nothing checked it against the fixture,
// and nothing compared the excluded SET to the independent re-parse's
// own excluded set) -- both are checked now.
{
  let allVerbatim = true;
  for (const e of DATA.excluded) {
    if (!PAGE_FX.wikitext.includes(e.template)) { allVerbatim = false; check(`excluded[] template is byte-verbatim in the fixture: ${e.template}`, false); }
  }
  check(`all ${DATA.excluded.length} excluded[] template strings occur byte-verbatim in the page fixture`, allVerbatim);

  // Set equality: (id, reason, template) triples, dataset excluded[] vs.
  // the independent re-parse's own excluded set -- catches a corrupted
  // reason, a dropped/added excluded row, or a template that drifted
  // from what the independent parser actually found at that id.
  const datasetExcludedKeys = new Set(DATA.excluded.map((e) => `${e.id}|${e.reason}|${e.template}`));
  const independentExcludedKeys = new Set(independentExcluded.map((e) => `${e.id}|${e.reason}|${e.template}`));
  const onlyInDataset = [...datasetExcludedKeys].filter((k) => !independentExcludedKeys.has(k));
  const onlyInIndependent = [...independentExcludedKeys].filter((k) => !datasetExcludedKeys.has(k));
  check(
    "excluded[] set (id+reason+template) exactly equals the independent re-parse's own excluded set",
    onlyInDataset.length === 0 && onlyInIndependent.length === 0,
    `dataset-only: ${onlyInDataset.slice(0, 5).join(" ; ")} | independent-only: ${onlyInIndependent.slice(0, 5).join(" ; ")}`
  );
}
// notes[] bullets verbatim in the fixture.
{
  let allVerbatim = true;
  let count = 0;
  for (const fam of DATA.families) {
    for (const note of fam.notes) {
      count++;
      if (!PAGE_FX.wikitext.includes(note)) { allVerbatim = false; check(`notes[] bullet is byte-verbatim in the fixture: ${note.slice(0, 60)}...`, false); }
    }
  }
  check(`all ${count} notes[] bullets occur byte-verbatim in the page fixture`, allVerbatim);
}
// Item 3 (Opus review): every serebiiDiscrepancies[] entry's
// `bulbapediaBullet` (a byte-verbatim quote OR an exact {{VexN|...}} row,
// never a de-wikified/paraphrased retyping) must occur verbatim in the
// page fixture -- the same discipline notes[] already gets above. An
// Opus review round found FIVE entries that had been de-wikified and, in
// one case, invented a phrase ("Egg Group") not present in the source;
// this check exists specifically so that regresses loudly instead of
// silently.
{
  let allVerbatim = true;
  let count = 0;
  for (const fam of DATA.families) {
    for (const d of fam.serebiiDiscrepancies) {
      if (d.bulbapediaBullet == null) continue; // no-serebii-page / unresolved-serebii-name entries carry no quote
      count++;
      if (!PAGE_FX.wikitext.includes(d.bulbapediaBullet)) {
        allVerbatim = false;
        check(`serebiiDiscrepancies[].bulbapediaBullet is byte-verbatim in the fixture: ${d.bulbapediaBullet.slice(0, 60)}...`, false);
      }
    }
  }
  check(`all ${count} serebiiDiscrepancies[].bulbapediaBullet quotes occur byte-verbatim in the page fixture`, allVerbatim);
}
// Adjudicated rows (Gulpin/Swalot) bullet verbatim + absent from the template table.
{
  const bothQuoteSame = DATA.adjudicated[0].bullet === DATA.adjudicated[1].bullet;
  check("both adjudicated rows quote the identical Gulpin/Swalot bullet", bothQuoteSame);
  check("the adjudicated bullet is byte-verbatim in the page fixture", PAGE_FX.wikitext.includes(DATA.adjudicated[0].bullet));
  // Gulpin/Swalot DO have a legitimate, unrelated HeartGold/SoulSilver
  // row ({{Vexhs|316|Gulpin|no|yes}}) -- this check is scoped to the
  // scarlet-violet family specifically, which is where Bulbapedia's own
  // table has none (the adjudicated rows exist to cover exactly that gap).
  const gulpinSwalotHaveNoRow = !independentRows.some((r) => (r.id === 316 || r.id === 317) && r.familyId === "scarlet-violet");
  check("Gulpin/Swalot have NO {{Vexscvi|...}} row in the fixture (confirming the adjudicated-row path is genuinely needed)", gulpinSwalotHaveNoRow);
}

// M17c: adjudicated non-template allowlist is now EXACTLY 4 rows -- Gulpin
// (316) / Swalot (317), source:bulbapedia-bullet; Huntail (367) / Gorebyss
// (368), source:bulbapedia-species-page. Any other non-template row, or
// any of these 4 with a different id/source, FAILs.
{
  const ALLOWED_ADJUDICATED = new Map([
    [316, "bulbapedia-bullet"],
    [317, "bulbapedia-bullet"],
    [367, "bulbapedia-species-page"],
    [368, "bulbapedia-species-page"]
  ]);
  let allowlistOk = true;
  for (const a of DATA.adjudicated) {
    if (ALLOWED_ADJUDICATED.get(a.id) !== a.source) { allowlistOk = false; check(`adjudicated row id ${a.id} source "${a.source}" is on the non-template allowlist`, false); }
  }
  const idsPresent = new Set(DATA.adjudicated.map((a) => a.id));
  const allFourPresent = [...ALLOWED_ADJUDICATED.keys()].every((id) => idsPresent.has(id));
  check("non-template allowlist is exactly {316,317}->bulbapedia-bullet, {367,368}->bulbapedia-species-page", allowlistOk && allFourPresent && DATA.adjudicated.length === 4);

  // Every family row without a `template` field must be one of these 4 --
  // any other template-less row is an unlisted, unverified adjudication.
  let unlistedRows = 0;
  for (const fam of DATA.families) {
    for (const row of fam.rows) {
      if (row.template) continue;
      if (ALLOWED_ADJUDICATED.get(row.id) !== row.source) {
        unlistedRows++;
        check(`non-template row ${fam.id}#${row.id} is on the allowlist`, false, `source=${row.source}`);
      }
    }
  }
  check("no unlisted non-template (adjudicated) rows exist in families[].rows", unlistedRows === 0);

  // Opus review (M17c): the checks above only ever inspected
  // `DATA.adjudicated` -- the SEPARATE copy folded into `families[].rows`
  // (what the runtime resolver actually reads) was never independently
  // verified, so a corrupted quote/bullet/note in the family copy alone
  // would still pass every check above. Deep-equal each of the 4
  // allowlisted family rows against its `adjudicated[]` twin (by id).
  const adjudicatedById = new Map(DATA.adjudicated.map((a) => [a.id, a]));
  let twinMismatches = 0;
  for (const fam of DATA.families) {
    for (const row of fam.rows) {
      if (row.template) continue;
      const twin = adjudicatedById.get(row.id);
      if (!twin) continue; // already reported as unlisted above
      const rowKeys = Object.keys(row).filter((k) => k !== "id" && k !== "name");
      const twinKeys = Object.keys(twin).filter((k) => k !== "id" && k !== "name");
      const keysMatch = JSON.stringify(rowKeys.sort()) === JSON.stringify(twinKeys.sort());
      const valuesMatch = keysMatch && rowKeys.every((k) => JSON.stringify(row[k]) === JSON.stringify(twin[k]));
      if (!keysMatch || !valuesMatch) {
        twinMismatches++;
        check(`family row ${fam.id}#${row.id} deep-equals its adjudicated[] twin`, false, `family=${JSON.stringify(row)} adjudicated=${JSON.stringify(twin)}`);
      }
    }
  }
  check("all 4 allowlisted family-row copies (source/bullet/sources/corroboration/note/context/form/in) deep-equal their adjudicated[] twin", twinMismatches === 0);
}

// Huntail (367) / Gorebyss (368) species-page adjudication (M17c).
{
  const huntailRow = DATA.adjudicated.find((a) => a.id === 367);
  const gorebyssRow = DATA.adjudicated.find((a) => a.id === 368);
  check("Huntail and Gorebyss adjudicated rows both exist", !!huntailRow && !!gorebyssRow);

  const CLAMPERL_FX = bulbaBySlug.get("clamperl-pokemon");
  const HUNTAIL_FX = bulbaBySlug.get("huntail-pokemon");
  const GOREBYSS_FX = bulbaBySlug.get("gorebyss-pokemon");
  check("clamperl-pokemon / huntail-pokemon / gorebyss-pokemon species-page fixtures exist", !!CLAMPERL_FX && !!HUNTAIL_FX && !!GOREBYSS_FX);

  const FIXTURE_BY_TITLE = new Map([
    [CLAMPERL_FX?.title, CLAMPERL_FX],
    [HUNTAIL_FX?.title, HUNTAIL_FX],
    [GOREBYSS_FX?.title, GOREBYSS_FX]
  ]);

  for (const [label, row] of [["Huntail", huntailRow], ["Gorebyss", gorebyssRow]]) {
    if (!row) continue;
    check(`${label} adjudicated row: in.diamond=true, in.pearl=true, in.platinum=false`, row.in?.diamond === true && row.in?.pearl === true && row.in?.platinum === false, JSON.stringify(row.in));
    check(`${label} adjudicated row: context=="base", form==null, source=="bulbapedia-species-page"`, row.context === "base" && row.form === null && row.source === "bulbapedia-species-page");
    check(`${label} adjudicated row: sources[] is non-empty`, Array.isArray(row.sources) && row.sources.length > 0);
    let sourcesVerbatim = true;
    for (const s of row.sources ?? []) {
      const fx = FIXTURE_BY_TITLE.get(s.title);
      if (!fx || fx.revid !== s.revid || !fx.wikitext.includes(s.quote)) { sourcesVerbatim = false; check(`${label} sources[] entry "${s.title}"@${s.revid} is a byte-verbatim quote of the frozen fixture`, false); }
    }
    check(`${label} sources[] every entry byte-verbatim + revid matches its own frozen fixture`, sourcesVerbatim);
    check(`${label} corroboration.title/revid/quote present`, !!(row.corroboration?.title && row.corroboration?.revid && row.corroboration?.quote));
    const corrobFx = FIXTURE_BY_TITLE.get(row.corroboration?.title);
    check(`${label} corroboration quote is byte-verbatim in its own frozen fixture and revid matches`, !!corrobFx && corrobFx.revid === row.corroboration?.revid && corrobFx.wikitext.includes(row.corroboration?.quote));
    check(`${label} has a note explaining the table's omission`, typeof row.note === "string" && row.note.length > 0);
  }
  // Confirm both quotes carry the Platinum "none" line verbatim (the
  // actual fact being adjudicated), not merely some unrelated substring.
  check("Huntail sources[] quote contains the Platinum \"none\" availability line", !!huntailRow?.sources?.[0]?.quote.includes("{{Availability/Entry1/None|v=Platinum}}"));
  check("Gorebyss sources[] quote contains the Platinum \"none\" availability line", !!gorebyssRow?.sources?.[0]?.quote.includes("{{Availability/Entry1/None|v=Platinum}}"));

  // Confirm Huntail/Gorebyss have NO {{Vex4|...}} row in the fixture for
  // this family (the table omission the adjudication exists to cover).
  const noVex4Row = !independentRows.some((r) => (r.id === 367 || r.id === 368) && r.familyId === "diamond-pearl-platinum");
  check("Huntail/Gorebyss have NO {{Vex4|...}} row in the fixture (confirming the table omission)", noVex4Row);

  // Online: WARN if either species page's live revid has moved.
  if (!OFFLINE) {
    for (const fx of [CLAMPERL_FX, HUNTAIL_FX, GOREBYSS_FX]) {
      if (!fx) continue;
      try {
        const url = new URL("https://bulbapedia.bulbagarden.net/w/api.php");
        url.searchParams.set("action", "query");
        url.searchParams.set("titles", fx.title);
        url.searchParams.set("prop", "revisions");
        url.searchParams.set("rvslots", "main");
        url.searchParams.set("rvprop", "ids");
        url.searchParams.set("format", "json");
        url.searchParams.set("formatversion", "2");
        const json = await httpsGetJson(url.href, { "User-Agent": UA });
        const liveRevid = json.query?.pages?.[0]?.revisions?.[0]?.revid;
        if (liveRevid !== fx.revid) {
          report.push(`WARN "${fx.title}" revid moved (fixture=${fx.revid}, live=${liveRevid}) -- diff needs a human look before trusting this species-page adjudication further.`);
        }
        check(`online: "${fx.title}" revid check completed`, true);
      } catch (e) {
        check(`online: revid check "${fx.title}"`, false, e.message);
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  } else {
    skip("online revid drift check for clamperl/huntail/gorebyss species pages", "--offline");
  }
}

// =========================================================================
// PART 3: online re-fetch (revid drift + byte comparison) -- skipped offline.
// =========================================================================
if (OFFLINE) {
  skip("online re-fetch of the Bulbapedia page + 16 templates", "--offline");
} else {
  async function fetchWikitext(title) {
    const url = new URL("https://bulbapedia.bulbagarden.net/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("titles", title);
    url.searchParams.set("prop", "revisions");
    url.searchParams.set("rvslots", "main");
    url.searchParams.set("rvprop", "content|ids");
    url.searchParams.set("format", "json");
    url.searchParams.set("formatversion", "2");
    const json = await httpsGetJson(url.href, { "User-Agent": UA });
    const page = json.query?.pages?.[0];
    const rev = page?.revisions?.[0];
    return { revid: rev?.revid, wikitext: rev?.slots?.main?.content };
  }
  const titles = [PAGE_FX.title, ...Object.keys(TEMPLATE_SLUGS).map((t) => `Template:${t}`), "Template:VexHeader", "Template:VexFooter"];
  for (const title of titles) {
    try {
      const live = await fetchWikitext(title);
      const cachedFx = title === PAGE_FX.title ? PAGE_FX : bulbaBySlug.get(
        title.startsWith("Template:") ? `template-${title.slice("Template:".length).toLowerCase()}` : title
      );
      if (!cachedFx) { check(`online: fixture exists for "${title}"`, false); continue; }
      const revidMatch = live.revid === cachedFx.revid;
      if (!revidMatch) {
        report.push(`WARN "${title}" revid moved (fixture=${cachedFx.revid}, live=${live.revid}) -- diff needs a human look before trusting this dataset further.`);
      }
      check(`online: "${title}" wikitext byte-identical to the frozen fixture`, live.wikitext === cachedFx.wikitext, revidMatch ? "" : `(revid moved: ${cachedFx.revid} -> ${live.revid})`);
    } catch (e) {
      check(`online: re-fetch "${title}"`, false, e.message);
    }
    await new Promise((r) => setTimeout(r, 120));
  }
}

// =========================================================================
// PART 4: PokeAPI encounter cross-check (G8.4).
// =========================================================================
const ZERO_COVERAGE_GAMES = new Set(["brilliant-diamond", "shining-pearl", "scarlet", "violet"]);
const encountersFixture = readJson(ENCOUNTERS_FIXTURE_PATH);
// C5's full allowlist (item 4, Opus review: an unlisted reason string --
// e.g. a typo, or a made-up excuse -- used to pass as long as SOME
// `encounterException` object existed; now the reason itself must be one
// of these, and its `bullet` must be a verbatim fixture substring).
const ENCOUNTER_EXCEPTION_REASONS = new Set([
  "dual-slot-mode", "swarm", "poke-radar", "trophy-garden", "game-corner-prize",
  "in-game-trade", "national-dex-postgame", "friend-safari", "fossil-trade",
  "eon-ticket", "key-system", "event", "record-mixing", "form-conflated-encounter-data"
]);
{
  let contradictionsUncited = 0;
  let checkedRows = 0;
  for (const fam of DATA.families) {
    for (const row of fam.rows) {
      const key = row.form ?? row.id;
      const versions = new Set(encountersFixture[String(key)] ?? []);
      for (const [gameId, val] of Object.entries(row.in)) {
        if (ZERO_COVERAGE_GAMES.has(gameId)) continue;
        checkedRows++;
        if (val === false && versions.has(gameId)) {
          const cited = row.encounterException?.[gameId];
          if (!cited) {
            contradictionsUncited++;
            check(`encounter contradiction cited: species ${row.name} (#${row.id}) in[${gameId}]=false but PokeAPI shows an encounter`, false);
            continue;
          }
          if (!ENCOUNTER_EXCEPTION_REASONS.has(cited.reason)) {
            contradictionsUncited++;
            check(`encounterException reason "${cited.reason}" (species ${row.name} #${row.id}@${gameId}) is on the C5 allowlist`, false);
          }
          if (!cited.bullet || !PAGE_FX.wikitext.includes(cited.bullet)) {
            contradictionsUncited++;
            check(`encounterException bullet is byte-verbatim in the fixture (species ${row.name} #${row.id}@${gameId})`, false, cited.bullet ? cited.bullet.slice(0, 60) : "(missing)");
          }
        }
      }
    }
  }
  check(`offline PokeAPI encounter cross-check: ${checkedRows} (row, game) pairs checked, every false-with-encounter contradiction is cited with an allowlisted reason and a verbatim bullet`, contradictionsUncited === 0);
}
// Item 4 continued: validate EVERY encounterException entry's reason and
// bullet UNCONDITIONALLY, not only the ones the loop above happens to
// find a live PokeAPI contradiction for. Several allowlisted reasons
// (game-corner-prize, swarm, in-game-trade, ...) document a real
// franchise workaround that never manifests as a PokeAPI wild encounter
// at all (a shop prize or an NPC trade isn't a "wild encounter"), so the
// loop above's `versions.has(gameId)` guard never reaches them -- a
// corrupted reason on one of THOSE entries passed silently until this
// unconditional pass existed (caught live: mutating Seedot's `swarm`
// entry to an invented reason string did not fail any check above).
{
  let badEntries = 0;
  let totalEntries = 0;
  for (const fam of DATA.families) {
    for (const row of fam.rows) {
      if (!row.encounterException) continue;
      for (const [gameId, cited] of Object.entries(row.encounterException)) {
        totalEntries++;
        if (!ENCOUNTER_EXCEPTION_REASONS.has(cited.reason)) {
          badEntries++;
          check(`encounterException reason "${cited.reason}" (species ${row.name} #${row.id}@${gameId}, unconditional pass) is on the C5 allowlist`, false);
        }
        if (!cited.bullet || !PAGE_FX.wikitext.includes(cited.bullet)) {
          badEntries++;
          check(`encounterException bullet is byte-verbatim in the fixture (species ${row.name} #${row.id}@${gameId}, unconditional pass)`, false, cited.bullet ? cited.bullet.slice(0, 60) : "(missing)");
        }
      }
    }
  }
  check(`all ${totalEntries} encounterException entries (unconditional, not just live-contradiction ones) have an allowlisted reason and a verbatim bullet`, badEntries === 0);
}
// encounterless rows must cite one of the 4 allowlisted reasons.
{
  const allowed = new Set(["fossil", "gift", "static-legendary", "event"]);
  let bad = 0;
  for (const fam of DATA.families) {
    for (const row of fam.rows) {
      if (row.encounterless && !allowed.has(row.encounterless.reason)) { bad++; check(`encounterless reason "${row.encounterless.reason}" is one of fossil/gift/static-legendary/event`, false); }
    }
  }
  check("every encounterless row cites an allowlisted reason", bad === 0);
}
// Item 8 (Opus review): independent re-derivation of the encounterless
// RULE itself, not just a shape check on rows that already carry the
// field. "Base-stage" (no pre-evolution) is approximated the same way
// the seeder's own annotator does -- this project carries no PokeAPI
// species evolves_from fixture, so a small, explicitly-named 4-species
// exemption list stands in for "has a pre-evolution" (every one of the 4
// is a documented mid/final evolution stage, verified against
// Bulbapedia's own evolution pages). Every OTHER `in[g]=true` row whose
// own encounter key has zero PokeAPI encounters in game g at all must
// carry an `encounterless` entry with an allowlisted reason -- this
// re-derives that requirement from scratch (own loop, own allowlist) and
// reports the count, rather than trusting the seeder's own count.
{
  const ENCOUNTERLESS_REASONS = new Set(["fossil", "gift", "static-legendary", "event"]);
  const NOT_BASE_STAGE_EXEMPT = new Set([181, 398, 38, 89]); // Ampharos, Staraptor, Ninetales, Muk
  let required = 0;
  let uncited = 0;
  for (const fam of DATA.families) {
    for (const row of fam.rows) {
      if (NOT_BASE_STAGE_EXEMPT.has(row.id)) continue;
      const key = row.form ?? row.id;
      const versions = new Set(encountersFixture[String(key)] ?? []);
      const anyTrueGame = Object.entries(row.in).some(([g, v]) => v === true && !ZERO_COVERAGE_GAMES.has(g));
      if (!anyTrueGame) continue;
      if (versions.size > 0) continue; // has SOME wild encounter somewhere -- not encounterless
      required++;
      const reason = row.encounterless?.reason;
      if (!reason || !ENCOUNTERLESS_REASONS.has(reason)) {
        uncited++;
        check(`encounterless re-derivation: species ${row.name} (#${row.id}${row.form ? `, form ${row.form}` : ""}) has zero PokeAPI encounters anywhere but no allowlisted encounterless reason`, false, `got ${JSON.stringify(row.encounterless)}`);
      }
    }
  }
  check(`encounterless re-derivation: ${required} rows independently re-derived as requiring an encounterless citation, all ${required} cited with an allowlisted reason`, uncited === 0);
}
// online re-fetch of a SAMPLE of encounter keys, WARN on drift (full
// coverage would be hundreds of live calls every run; a fixed sample
// still catches the fixture going stale).
if (OFFLINE) {
  skip("online PokeAPI encounter drift re-check", "--offline");
} else {
  const sampleKeys = ["23", "550", "basculin-blue-striped", "487", "giratina-origin", "646", "kyurem-black", "1007"];
  for (const key of sampleKeys) {
    try {
      const live = await httpsGetJson(`https://pokeapi.co/api/v2/pokemon/${key}/encounters`, { "User-Agent": UA });
      const liveVersions = new Set();
      for (const e of live) for (const vd of e.version_details) liveVersions.add(vd.version.name);
      const fixtureVersions = new Set(encountersFixture[key] ?? []);
      const same = liveVersions.size === fixtureVersions.size && [...liveVersions].every((v) => fixtureVersions.has(v));
      if (!same) report.push(`WARN PokeAPI encounters for "${key}" drifted from the fixture (fixture=${[...fixtureVersions].join(",")}, live=${[...liveVersions].join(",")})`);
      check(`online: PokeAPI encounters for "${key}" match the fixture (or WARN above)`, true);
    } catch (e) {
      check(`online: fetch PokeAPI encounters for "${key}"`, false, e.message);
    }
    await new Promise((r) => setTimeout(r, 120));
  }
}

// =========================================================================
// PART 5: mega-availability.json agreement for excluded Mega rows (C3).
// =========================================================================
{
  const megaExcluded = DATA.excluded.filter((e) => e.reason === "mega-availability");
  check("exactly 4 mega-availability excluded rows (Charizard X/Y, Mewtwo X/Y)", megaExcluded.length === 4, `got ${megaExcluded.length}`);
  for (const e of megaExcluded) {
    const gameLetter = e.template.includes("MX") ? "x" : "y";
    const slug = e.form;
    const present = (MEGA_AVAILABILITY.games[gameLetter] || []).some((r) => r.slug === slug);
    check(`excluded mega row ${slug} (${e.template}) agrees with mega-availability.json's games.${gameLetter}`, present, `slug=${slug}`);
    const otherGame = gameLetter === "x" ? "y" : "x";
    const notInOther = !(MEGA_AVAILABILITY.games[otherGame] || []).some((r) => r.slug === slug);
    check(`excluded mega row ${slug} is NOT ALSO listed under games.${otherGame} (C3 fix)`, notInOther);
  }
}

// =========================================================================
// PART 6+7: runtime checks -- Tauros vs form-registry behaviour, Partner
// rows vs formsForGame, in[g]=true => existsInGame, pinned cases,
// exclusivityMapForGame fold agreement, mutation smoke.
// =========================================================================
const { exclusivityForGame, exclusivityMapForGame, familyForGame } = await import(pathToFileURL(join(REPO_ROOT, "src", "lib", "exclusives.ts")).href);
const { getGame } = await import(pathToFileURL(join(REPO_ROOT, "src", "lib", "games.ts")).href);
const { existsInGame } = await import(pathToFileURL(join(REPO_ROOT, "src", "lib", "availability.ts")).href);
const { formsForGame, resolveForm } = await import(pathToFileURL(join(REPO_ROOT, "src", "lib", "forms", "registry.ts")).href);

{
  // Tauros breeds: the dataset's own in{} must agree with formsForGame's
  // observable behaviour (VERSION_EXCLUSIVE_FORMS is private to
  // registry.ts, so this checks the FACT it implements, not the constant
  // itself).
  const scarletForms = formsForGame(128, getGame("scarlet"));
  const violetForms = formsForGame(128, getGame("violet"));
  check("tauros-paldea-blaze-breed appears under Scarlet", scarletForms.includes("tauros-paldea-blaze-breed"));
  check("tauros-paldea-blaze-breed does NOT appear under Violet", !violetForms.includes("tauros-paldea-blaze-breed"));
  check("tauros-paldea-aqua-breed appears under Violet", violetForms.includes("tauros-paldea-aqua-breed"));
  check("tauros-paldea-aqua-breed does NOT appear under Scarlet", !scarletForms.includes("tauros-paldea-aqua-breed"));

  const svFam = DATA.families.find((f) => f.id === "scarlet-violet");
  const blazeRow = svFam.rows.find((r) => r.form === "tauros-paldea-blaze-breed");
  const aquaRow = svFam.rows.find((r) => r.form === "tauros-paldea-aqua-breed");
  check("dataset's tauros-paldea-blaze-breed row agrees with formsForGame (scarlet:true, violet:false)", blazeRow?.in.scarlet === true && blazeRow?.in.violet === false);
  check("dataset's tauros-paldea-aqua-breed row agrees with formsForGame (violet:true, scarlet:false)", aquaRow?.in.violet === true && aquaRow?.in.scarlet === false);
}
{
  // Partner Pikachu/Eevee vs M16's own extra-block handling.
  const lgpForms = formsForGame(25, getGame("lets-go-pikachu"));
  const lgeForms = formsForGame(25, getGame("lets-go-eevee"));
  check("pikachu-starter appears under Let's Go Pikachu", lgpForms.includes("pikachu-starter"));
  check("pikachu-starter does NOT appear under Let's Go Eevee", !lgeForms.includes("pikachu-starter"));
  const eeveeLgeForms = formsForGame(133, getGame("lets-go-eevee"));
  const eeveeLgpForms = formsForGame(133, getGame("lets-go-pikachu"));
  check("eevee-starter appears under Let's Go Eevee", eeveeLgeForms.includes("eevee-starter"));
  check("eevee-starter does NOT appear under Let's Go Pikachu", !eeveeLgpForms.includes("eevee-starter"));
}
{
  // in[g]=true => existsInGame(id, g) for every row (species id; form
  // rows are checked at the SPECIES level, since existsInGame has no
  // form granularity).
  let violations = 0;
  for (const fam of DATA.families) {
    for (const row of fam.rows) {
      for (const [gameId, val] of Object.entries(row.in)) {
        if (val !== true) continue;
        const game = getGame(gameId);
        if (!game) continue;
        if (!existsInGame(row.id, game)) { violations++; check(`in[${gameId}]=true => existsInGame(${row.id}, ${gameId})`, false, `species ${row.name}`); }
      }
    }
  }
  check(`every in[g]=true row's species exists in game g per existsInGame (0 violations)`, violations === 0);
}

// Pinned runtime cases (G8.6).
function pin(label, id, gameId, formSlug, expected) {
  const game = getGame(gameId);
  const actual = exclusivityForGame(id, game, formSlug);
  const ok = expected === null
    ? actual === null
    : (actual?.status === expected.status
        && (expected.formSlug === undefined || actual?.formSlug === expected.formSlug)
        // Opus review fix (medium item 2, scope pins): optional -- only
        // asserted when the caller supplies `expected.scope`, so every
        // pre-existing pin() call above stays exactly as strict as before.
        && (expected.scope === undefined || actual?.scope === expected.scope));
  check(`pinned: ${label}`, ok, `got ${JSON.stringify(actual)}`);
}
pin("Ekans@red exclusive, scope species", 23, "red", undefined, { status: "exclusive", scope: "species" });
pin("Ekans@blue trade-only", 23, "blue", undefined, { status: "trade-only" });
pin("Ekans@yellow trade-only", 23, "yellow", undefined, { status: "trade-only" });
pin("Raichu@yellow trade-only", 26, "yellow", undefined, { status: "trade-only" });
pin("Celebi@crystal exclusive", 251, "crystal", undefined, { status: "exclusive" });
pin("Seedot@ruby exclusive", 273, "ruby", undefined, { status: "exclusive" });
pin("Seedot@sapphire trade-only", 273, "sapphire", undefined, { status: "trade-only" });
pin("Meowth@emerald exclusive (context emerald-national-dex)", 52, "emerald", undefined, { status: "exclusive" });
{
  const meowthEmerald = exclusivityForGame(52, getGame("emerald"));
  check("pinned: Meowth@emerald context == emerald-national-dex", meowthEmerald?.context === "emerald-national-dex");
}
pin("Meowth@ruby trade-only", 52, "ruby", undefined, { status: "trade-only" });
pin("Tangela@platinum exclusive", 114, "platinum", undefined, { status: "exclusive" });
pin("Tangela@diamond trade-only", 114, "diamond", undefined, { status: "trade-only" });
pin("Giratina@diamond null (species-level)", 487, "diamond", undefined, null);
pin("Giratina@platinum null (species-level)", 487, "platinum", undefined, null);
pin("giratina-origin@platinum exclusive", 487, "platinum", "giratina-origin", { status: "exclusive", formSlug: "giratina-origin" });
pin("Vulpix(species)@moon trade-only, scope species", 37, "moon", undefined, { status: "trade-only", scope: "species" });
pin("Ponyta@sword trade-only", 77, "sword", undefined, { status: "trade-only" });
{
  const pinsirSword = exclusivityForGame(127, getGame("sword"));
  check("pinned: Pinsir@sword exclusive with context dlc:the-isle-of-armor", pinsirSword?.status === "exclusive" && pinsirSword?.context === "dlc:the-isle-of-armor");
}
{
  const baseSword = exclusivityForGame(550, getGame("sword"), "base");
  const baseShield = exclusivityForGame(550, getGame("shield"), "base");
  check("pinned: Basculin base@sword exclusive (C2)", baseSword?.status === "exclusive");
  check("pinned: Basculin base@shield trade-only (C2)", baseShield?.status === "trade-only");
  // Opus review fix (medium item 2): the C2 species-default "base" row's
  // status is a SINGLE-ROW fact (scope "form"), never the species-level
  // fold -- Basculin itself is species-level null in Sw/Sh (Red-Striped
  // and Blue-Striped disagree), so a caller must be able to tell this
  // exclusive/trade-only answer is about the base/default form only, not
  // "Basculin" as a whole (the exact false-species-wide-copy bug the
  // ExclusivityBanner fix addresses).
  check("pinned: Basculin base@sword scope == form (C2 single-row fact, not species-wide)", baseSword?.scope === "form");
  check("pinned: Basculin base@shield scope == form (C2 single-row fact, not species-wide)", baseShield?.scope === "form");
}
pin("Pikachu(species)@lets-go-pikachu null", 25, "lets-go-pikachu", undefined, null);
pin("pikachu-starter@lets-go-pikachu exclusive", 25, "lets-go-pikachu", "pikachu-starter", { status: "exclusive", formSlug: "pikachu-starter" });
pin("Kyurem(species)@scarlet null", 646, "scarlet", undefined, null);
pin("kyurem-white@scarlet exclusive, scope form", 646, "scarlet", "kyurem-white", { status: "exclusive", formSlug: "kyurem-white", scope: "form" });
pin("Gulpin@scarlet trade-only", 316, "scarlet", undefined, { status: "trade-only" });
pin("Koraidon@scarlet exclusive", 1007, "scarlet", undefined, { status: "exclusive" });

// M17c pins: Huntail/Gorebyss unobtainable in Platinum (adjudicated),
// Clamperl itself unchanged.
pin("Huntail@platinum trade-only, scope species", 367, "platinum", undefined, { status: "trade-only", scope: "species" });
pin("Huntail@diamond exclusive, scope species", 367, "diamond", undefined, { status: "exclusive", scope: "species" });
pin("Gorebyss@platinum trade-only, scope species", 368, "platinum", undefined, { status: "trade-only", scope: "species" });
pin("Gorebyss@diamond exclusive, scope species", 368, "diamond", undefined, { status: "exclusive", scope: "species" });
pin("Clamperl@platinum trade-only, scope species (unchanged)", 366, "platinum", undefined, { status: "trade-only", scope: "species" });
{
  const huntailPlatinum = exclusivityForGame(367, getGame("platinum"));
  check("pinned: Huntail@platinum obtainableIn == [diamond, pearl]", JSON.stringify(huntailPlatinum?.obtainableIn?.slice().sort()) === JSON.stringify(["diamond", "pearl"]));
  const huntailDiamond = exclusivityForGame(367, getGame("diamond"));
  check("pinned: Huntail@diamond notObtainableIn == [platinum]", JSON.stringify(huntailDiamond?.notObtainableIn) === JSON.stringify(["platinum"]));

  const gorebyssPlatinum = exclusivityForGame(368, getGame("platinum"));
  check("pinned: Gorebyss@platinum obtainableIn == [diamond, pearl]", JSON.stringify(gorebyssPlatinum?.obtainableIn?.slice().sort()) === JSON.stringify(["diamond", "pearl"]));
  const gorebyssDiamond = exclusivityForGame(368, getGame("diamond"));
  check("pinned: Gorebyss@diamond notObtainableIn == [platinum]", JSON.stringify(gorebyssDiamond?.notObtainableIn) === JSON.stringify(["platinum"]));

  const clamperlPlatinum = exclusivityForGame(366, getGame("platinum"));
  check("pinned: Clamperl@platinum obtainableIn == [diamond, pearl] (still trade-only)", JSON.stringify(clamperlPlatinum?.obtainableIn?.slice().sort()) === JSON.stringify(["diamond", "pearl"]));
}
{
  let anyNonNull = false;
  for (const id of [23, 25, 133, 487, 550, 646, 1, 150, 249]) {
    if (exclusivityForGame(id, getGame("legends-arceus")) !== null) anyNonNull = true;
    if (exclusivityForGame(id, getGame("legends-za")) !== null) anyNonNull = true;
  }
  check("pinned: several species @legends-arceus and @legends-za all null", !anyNonNull);
}

// exclusivityMapForGame equals the per-species fold of exclusivityForGame
// for every species in a sample of games.
{
  let mismatches = 0;
  for (const gameId of ["red", "gold", "ruby", "diamond", "black", "x", "sun", "sword", "scarlet"]) {
    const game = getGame(gameId);
    const map = exclusivityMapForGame(game);
    const fam = familyForGame(game);
    if (!fam) continue;
    const bySpecies = new Map();
    const famData = DATA.families.find((f) => f.id === fam.id);
    for (const row of famData.rows) {
      if (!bySpecies.has(row.id)) bySpecies.set(row.id, true);
    }
    for (const speciesId of bySpecies.keys()) {
      const direct = exclusivityForGame(speciesId, game);
      const viaMap = map.get(speciesId) ?? null;
      const directStatus = direct?.status ?? null;
      if (directStatus !== viaMap) { mismatches++; }
    }
  }
  check("exclusivityMapForGame agrees with exclusivityForGame for every species, across a 9-game sample", mismatches === 0, `${mismatches} mismatches`);
}

// Mutation smoke: flipping one `in` value changes the resolver's answer.
// Imports the SAME JSON module exclusives.ts itself imports (identical
// resolved URL -> same Node module-cache entry -> same in-memory object)
// so the mutation is visible to the resolver, not just to a second,
// independently-parsed copy.
{
  const liveDataUrl = pathToFileURL(join(REPO_ROOT, "src", "data", "species", "version-exclusives.json")).href;
  const { default: liveData } = await import(liveDataUrl, { with: { type: "json" } });
  const redBlueYellowFam = liveData.families.find((f) => f.id === "red-blue-yellow");
  const ekansRow = redBlueYellowFam?.rows.find((r) => r.id === 23);
  // Item 7 (Opus review): deleting the pinned Ekans row used to throw an
  // unhandled TypeError right here (ekansRow.in.blue on undefined),
  // losing the ENTIRE report accumulated so far -- guarded explicitly
  // (on top of the try/catch now wrapping all of PART 1-8) so a missing
  // row is its own clean FAIL line instead of a crash.
  if (!ekansRow) {
    check("mutation smoke: Ekans's row (id 23) exists in red-blue-yellow to mutate", false, "row not found -- was it deleted?");
  } else {
    const before = exclusivityForGame(23, getGame("red"));
    const original = { blue: ekansRow.in.blue, yellow: ekansRow.in.yellow };
    ekansRow.in.blue = true;
    ekansRow.in.yellow = true; // now true in every red-blue-yellow game -- no longer exclusive anywhere
    const after = exclusivityForGame(23, getGame("red"));
    ekansRow.in.blue = original.blue;
    ekansRow.in.yellow = original.yellow;
    check(
      "mutation smoke: flipping Ekans's in.blue/in.yellow to true changes @red from exclusive to null (resolver reads live data, not a frozen snapshot)",
      before?.status === "exclusive" && after === null
    );
  }
}

// =========================================================================
// PART 8: Serebii independent re-parse + discrepancy allowlist (G8.5).
// Independent of scripts/lib/serebii-parse.mjs (fresh regex/control flow).
// =========================================================================
{
  const SEREBII_PAGES = {
    "ruby-sapphire-emerald": { file: "rubysapphire.html", games: ["ruby", "sapphire"] },
    "firered-leafgreen": { file: "fireredleafgreen.html", games: ["firered", "leafgreen"] },
    "diamond-pearl-platinum": { file: "diamondpearl.html", games: ["diamond", "pearl"] },
    "heartgold-soulsilver": { file: "heartgoldsoulsilver.html", games: ["heartgold", "soulsilver"] },
    "black-white": { file: "blackwhite.html", games: ["black", "white"] },
    "black-2-white-2": { file: "black2white2.html", games: ["black-2", "white-2"] },
    "x-y": { file: "xy.html", games: ["x", "y"] },
    "omega-ruby-alpha-sapphire": { file: "omegarubyalphasapphire.html", games: ["omega-ruby", "alpha-sapphire"] },
    "sun-moon": { file: "sunmoon.html", games: ["sun", "moon"] },
    "ultra-sun-ultra-moon": { file: "ultrasunultramoon.html", games: ["ultra-sun", "ultra-moon"] },
    "lets-go-pikachu-lets-go-eevee": { file: "letsgopikachueevee.html", games: ["lets-go-pikachu", "lets-go-eevee"] },
    "sword-shield": { file: "swordshield.html", games: ["sword", "shield"] },
    "brilliant-diamond-shining-pearl": { file: "brilliantdiamondshiningpearl.html", games: ["brilliant-diamond", "shining-pearl"] },
    "scarlet-violet": { file: "scarletviolet.html", games: ["scarlet", "violet"] }
  };
  function normalizeName(raw) {
    return raw.toLowerCase().replace(/♀/g, "-f").replace(/♂/g, "-m").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  const nameToId = new Map(NATIONAL.map((e) => [normalizeName(e.name.replace(/-/g, " ")), e.id]));

  function independentSerebiiParse(html, gamePair) {
    const headingIdxs = [...html.matchAll(/Exclusive to /g)].map((m) => m.index);
    if (headingIdxs.length < gamePair.length) throw new Error("not enough 'Exclusive to' headings");
    const result = {};
    for (let i = 0; i < gamePair.length; i++) {
      const start = headingIdxs[i];
      const end = i + 1 < gamePair.length ? headingIdxs[i + 1] : html.length;
      const chunk = html.slice(start, end);
      const ids = new Set();
      let foundNumbered = false;
      for (const m of chunk.matchAll(/(?<!&)#0*(\d{1,4})\D/g)) {
        const id = parseInt(m[1], 10);
        if (id >= 1 && id <= NATIONAL_MAX) { ids.add(id); foundNumbered = true; }
      }
      if (!foundNumbered) {
        for (const m of chunk.matchAll(/<a href="\/pokedex-[a-z0-9-]+\/[^"]+"[^>]*>([^<]+)/g)) {
          const id = nameToId.get(normalizeName(m[1].trim()));
          if (id) ids.add(id);
        }
      }
      result[gamePair[i]] = ids;
    }
    return result;
  }

  const excludedIdSet = new Set(DATA.excluded.map((e) => e.id));
  let uncoveredDiscrepancies = 0;
  for (const [familyId, page] of Object.entries(SEREBII_PAGES)) {
    const fam = DATA.families.find((f) => f.id === familyId);
    let html;
    try {
      html = readFileSync(join(SEREBII_DIR, page.file), "utf8");
    } catch {
      check(`Serebii fixture readable for ${familyId}`, false);
      continue;
    }
    const parsed = independentSerebiiParse(html, page.games);
    const oursByGame = {};
    const oursByGameBaseOnly = {};
    for (const g of page.games) { oursByGame[g] = new Set(); oursByGameBaseOnly[g] = new Set(); }
    for (const row of fam.rows) {
      for (const g of page.games) {
        if (row.in[g] === true && page.games.some((g2) => g2 !== g && row.in[g2] === false)) {
          oursByGame[g].add(row.id);
          if (row.context === "base") oursByGameBaseOnly[g].add(row.id);
        }
      }
    }
    let famUncovered = 0;
    for (const g of page.games) {
      // Direction 1: Serebii has it, we don't ("serebii-extra").
      for (const id of parsed[g]) {
        if (oursByGame[g].has(id)) continue;
        if (excludedIdSet.has(id)) continue;
        const isListed = fam.serebiiDiscrepancies.some((d) => d.type === "serebii-extra" && d.game === g && d.id === id);
        if (!isListed) { famUncovered++; uncoveredDiscrepancies++; }
      }
      // Direction 2 (item 5, Opus review): WE have it, Serebii doesn't
      // ("serebii-omission") -- e.g. deleting a serebii-omission entry
      // from the dataset used to pass silently since only direction 1
      // was checked. Scoped to `context: "base"` rows for the same
      // structural reason the seeder's own computeSerebiiDiscrepancies
      // scopes it (no White Forest/DLC/National-Dex-postgame column on
      // Serebii's plain per-game pages).
      for (const id of oursByGameBaseOnly[g]) {
        if (parsed[g].has(id)) continue;
        const isListed = fam.serebiiDiscrepancies.some((d) => d.type === "serebii-omission" && d.game === g && d.id === id);
        if (!isListed) { famUncovered++; uncoveredDiscrepancies++; }
      }
    }
    check(`Serebii independent re-parse for ${familyId}: every discrepancy (both directions) is listed in serebiiDiscrepancies[]`, famUncovered === 0, famUncovered ? `${famUncovered} uncovered` : "");
  }
  check(`Serebii cross-check: 0 uncovered discrepancies across all 14 pages (independent re-parse)`, uncoveredDiscrepancies === 0);

  // Item 1 (Opus review): ONLY red-blue-yellow and gold-silver-crystal
  // genuinely have no Serebii page (redblue/goldsilver exclusives.shtml
  // are real 404s, re-confirmed live during the review round) --
  // rubysapphire/exclusives.shtml and fireredleafgreen/exclusives.shtml
  // are both live (200), so ruby-sapphire-emerald/firered-leafgreen must
  // NOT carry that disclosure and must have gone through the same
  // cross-check as every other page above.
  for (const familyId of ["red-blue-yellow", "gold-silver-crystal"]) {
    const fam = DATA.families.find((f) => f.id === familyId);
    check(`${familyId} discloses "no Serebii page" (confirmed 404 live)`, fam.serebiiDiscrepancies.some((d) => d.type === "no-serebii-page"));
  }
  for (const familyId of ["ruby-sapphire-emerald", "firered-leafgreen"]) {
    const fam = DATA.families.find((f) => f.id === familyId);
    check(`${familyId} does NOT disclose "no Serebii page" (its page is live, confirmed 200)`, !fam.serebiiDiscrepancies.some((d) => d.type === "no-serebii-page"));
    check(`${familyId} was actually cross-checked against its live Serebii page`, familyId in SEREBII_PAGES);
  }
}

// =========================================================================
// PART 9: UI contract (M17-C, G6). Offline-safe -- everything here is a
// structural check against committed source/message files, no network.
// =========================================================================
{
  // -----------------------------------------------------------------------
  // 9.1 Every new message key exists in BOTH catalogs, non-empty, with
  // identical {placeholder} sets between en/pt (a mismatched placeholder
  // would silently break next-intl's interpolation in one locale only).
  // -----------------------------------------------------------------------
  const EN_MESSAGES = readJson(join(REPO_ROOT, "messages", "en.json"));
  const PT_MESSAGES = readJson(join(REPO_ROOT, "messages", "pt.json"));

  function getPath(obj, path) {
    return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  function placeholderSet(str) {
    return new Set([...String(str).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
  }
  function setsEqual(a, b) {
    if (a.size !== b.size) return false;
    for (const v of a) if (!b.has(v)) return false;
    return true;
  }

  const NEW_MESSAGE_KEYS = [
    "detail.versionExclusive",
    "detail.tradeOnly",
    "detail.exclusiveContext.dlc",
    "detail.exclusiveContext.whiteForest",
    "detail.exclusiveContext.emeraldNationalDex",
    "dex.availabilityFilter",
    "dex.availabilityAll",
    "dex.availabilityNative",
    "dex.availabilityExclusive",
    "dex.availabilityTradeOnly",
    "dex.chipExclusive",
    "dex.chipTradeOnly"
  ];
  for (const key of NEW_MESSAGE_KEYS) {
    const enVal = getPath(EN_MESSAGES, key);
    const ptVal = getPath(PT_MESSAGES, key);
    const enOk = typeof enVal === "string" && enVal.trim().length > 0;
    const ptOk = typeof ptVal === "string" && ptVal.trim().length > 0;
    check(`en.messages "${key}" exists and is non-empty`, enOk, JSON.stringify(enVal));
    check(`pt.messages "${key}" exists and is non-empty`, ptOk, JSON.stringify(ptVal));
    if (enOk && ptOk) {
      const enPh = placeholderSet(enVal);
      const ptPh = placeholderSet(ptVal);
      check(
        `"${key}" carries identical {placeholder} sets in en/pt`,
        setsEqual(enPh, ptPh),
        `en={${[...enPh].join(",")}} pt={${[...ptPh].join(",")}}`
      );
    }
  }

  // -----------------------------------------------------------------------
  // 9.2 Bundle-size boundary: DexGrid.tsx and PokemonCard.tsx ("use client"
  // components) must never import src/lib/exclusives.ts or the raw
  // version-exclusives.json data file -- the same rule M16-C already
  // enforces for src/lib/forms.ts (see both files' own "review fix 9"
  // comments). Structural text checks, mirroring verify-capabilities.mjs's
  // own style for this kind of source-shape assertion.
  // -----------------------------------------------------------------------
  const DEX_GRID_SRC = readFileSync(join(REPO_ROOT, "src", "components", "DexGrid.tsx"), "utf8");
  const POKEMON_CARD_SRC = readFileSync(join(REPO_ROOT, "src", "components", "PokemonCard.tsx"), "utf8");
  const DETAIL_PAGE_SRC = readFileSync(join(REPO_ROOT, "src", "app", "[locale]", "pokemon", "[id]", "page.tsx"), "utf8");
  const EXCLUSIVITY_BANNER_PATH = join(REPO_ROOT, "src", "components", "detail", "ExclusivityBanner.tsx");
  let EXCLUSIVITY_BANNER_SRC = "";
  try {
    EXCLUSIVITY_BANNER_SRC = readFileSync(EXCLUSIVITY_BANNER_PATH, "utf8");
  } catch {
    // Optional per the brief -- if it doesn't exist, the detail page must
    // import exclusivityForGame directly instead (checked below against
    // the concatenation, which is just DETAIL_PAGE_SRC in that case).
  }
  // U2 D7: the regional dex grid moved from gen/[genId]/page.tsx to
  // pokedex/page.tsx (buildEntries replaces buildFormInfo; the per-dex
  // parameter is now named `dex`, not `pokedex`) -- re-pointed here.
  const GEN_PAGE_SRC = readFileSync(join(REPO_ROOT, "src", "app", "[locale]", "pokedex", "page.tsx"), "utf8");

  check("DexGrid.tsx does not import @/lib/exclusives", !/@\/lib\/exclusives/.test(DEX_GRID_SRC));
  check("DexGrid.tsx does not import version-exclusives.json", !/version-exclusives\.json/.test(DEX_GRID_SRC));
  check("PokemonCard.tsx does not import @/lib/exclusives", !/@\/lib\/exclusives/.test(POKEMON_CARD_SRC));
  check("PokemonCard.tsx does not import version-exclusives.json", !/version-exclusives\.json/.test(POKEMON_CARD_SRC));

  // -----------------------------------------------------------------------
  // 9.3 The detail page and the gen page DO import exclusivityForGame from
  // @/lib/exclusives. The detail page is allowed (per the brief) to do
  // this through its own owned src/components/detail/ExclusivityBanner.tsx
  // helper instead of importing it inline -- checked against the
  // concatenation of both files so either shape passes.
  // -----------------------------------------------------------------------
  const detailSurfaceSrc = DETAIL_PAGE_SRC + EXCLUSIVITY_BANNER_SRC;
  check(
    "detail page surface (page.tsx, or its own ExclusivityBanner helper) imports exclusivityForGame from @/lib/exclusives",
    /exclusivityForGame/.test(detailSurfaceSrc) && /from\s*"@\/lib\/exclusives"/.test(detailSurfaceSrc)
  );
  check(
    "pokedex page imports exclusivityForGame from @/lib/exclusives",
    /import\s*\{\s*exclusivityForGame\s*\}\s*from\s*"@\/lib\/exclusives"/.test(GEN_PAGE_SRC)
  );

  // -----------------------------------------------------------------------
  // 9.3b M18-1 (grid-card fix): the gen page's buildFormInfo must call the
  // GAME-AWARE primaryFormForDexInGame, not the plain (game-blind)
  // primaryFormForDex -- the latter can never see a `slug: "base"`
  // exclusion like fx-061 (Basculin's Red-Striped excluded from Ultra
  // Moon specifically), which is exactly the bug this milestone's grid
  // fix closed (the card kept showing Red-Striped under Ultra Moon even
  // after formsForGame/primaryFormForGame/resolveForm were all fixed,
  // because this ONE call site still went through the game-blind
  // function). Mutation-tested inline: reverting the call site's own text
  // to the pre-fix spelling must flip this check to FAIL, proving it
  // actually reads the file rather than trusting a cached assumption.
  // -----------------------------------------------------------------------
  {
    // U2: the pokedex page's buildEntries names its per-dex parameter
    // `dex` (not the old gen page's `pokedex`) -- same call shape,
    // updated spelling.
    const usesGameAwareHelper = /primaryFormForDexInGame\s*\(\s*entry\.id\s*,\s*dex\s*,\s*game\s*\)/.test(GEN_PAGE_SRC);
    const usesBareHelperOnly = /\bprimaryFormForDex\s*\(\s*entry\.id\s*,\s*dex\s*\)/.test(GEN_PAGE_SRC);
    check(
      "pokedex page's buildEntries calls the game-aware primaryFormForDexInGame(entry.id, dex, game), not the plain primaryFormForDex",
      usesGameAwareHelper && !usesBareHelperOnly
    );
    // Mutation direction 1: the pre-fix call site text (what this file
    // looked like before M18-1's grid fix) must NOT satisfy the
    // game-aware regex above -- if it did, the check above would pass
    // vacuously regardless of which function the page actually calls.
    const preFixSpelling = 'const formSlug = primaryFormForDex(entry.id, dex) ?? "base";';
    check(
      "mutation: the pre-M18-1 call site spelling (bare primaryFormForDex) fails the game-aware-helper check above (direction 1: false-negative catch)",
      !/primaryFormForDexInGame\s*\(\s*entry\.id\s*,\s*dex\s*,\s*game\s*\)/.test(preFixSpelling)
    );
    // Mutation direction 2: the CURRENT file's own call-site line does
    // satisfy it (no false positive from the mutation harness itself).
    const currentCallSiteLine = GEN_PAGE_SRC.split("\n").find((l) => /primaryFormForDexInGame\s*\(\s*entry\.id/.test(l)) ?? "";
    check(
      "mutation: the pokedex page's actual current call-site line satisfies the game-aware-helper check (direction 2: no false positive)",
      /primaryFormForDexInGame\s*\(\s*entry\.id\s*,\s*dex\s*,\s*game\s*\)/.test(currentCallSiteLine)
    );
  }

  // -----------------------------------------------------------------------
  // 9.4 The detail page passes the active form slug through to the
  // exclusivity resolution path (never a hardcoded "base" -- C2 depends on
  // the real per-form slug reaching the resolver).
  //
  // Opus review fix (BLOCKING item 1): the previous check,
  // `/formSlug=\{activeFormSlug\}/.test(DETAIL_PAGE_SRC)`, tested the
  // WHOLE page source rather than the <ExclusivityBanner> element itself
  // -- <HeaderDetails formSlug={activeFormSlug}> (an unrelated, pre-
  // existing component a few lines above) already satisfies that regex
  // against the whole file, so the check stayed green even when the
  // reviewer mutated ExclusivityBanner's OWN prop to a hardcoded
  // `formSlug={"base"}`. Anchored to the <ExclusivityBanner ... /> tag's
  // own extracted source instead: `elementSrc` must be found at all (a
  // rename of the component/prop must fail loudly, not silently pass
  // because the regex simply stops matching anything and `false` happens
  // to still be "false"), and the formSlug prop is tested INSIDE that
  // extracted snippet only.
  // -----------------------------------------------------------------------
  // -----------------------------------------------------------------------
  // 9.3c M18-1 (Opus review BLOCKING fix 1): the detail page's own
  // unavailable-form early return used to read
  // `if (isForm && !resolvedForm.available)`, which silently skipped the
  // `formNotInGame` panel whenever the resolved slug was "base" -- so
  // `?game=ultra-moon&form=base` rendered the full Red-Striped Basculin
  // page instead of the panel, even though
  // resolveForm(550, ultra-moon, "base") correctly reports
  // `available: false`. Two checks close this permanently:
  //   (i) STRUCTURAL, on the page source: the guard must read
  //       `!resolvedForm.available` with no `isForm &&` prefix anywhere
  //       immediately before it. Mutation-tested inline (both
  //       directions): re-adding the `isForm &&` prefix to the CURRENT
  //       line must flip this check to FAIL, and the current line itself
  //       must pass.
  //   (ii) BEHAVIORAL, on the REAL resolver: resolveForm(550, ultra-moon,
  //       "base").available must be false (this is the fact the guard
  //       depends on reaching the panel at all -- gates cannot render
  //       pages, so this is the closest a gate gets to the actual bug).
  // -----------------------------------------------------------------------
  {
    // Anchored to an actual `if (...)` statement, never a comment line --
    // a first pass here matched this very block's own explanatory
    // comment above the real guard (which also contains the substring
    // "!resolvedForm.available"), making the check vacuously pass
    // against a live mutation of the REAL guard. `if\s*\(` requires the
    // line to open a conditional, not merely mention the expression.
    //
    // Opus re-review fix: a plain `.find()` still has a gap -- a decoy
    // conditional ABOVE the real guard that also matches this pattern
    // (e.g. an unrelated `if (!resolvedForm.available) { }` no-op
    // inserted earlier in the file) would be the FIRST match `.find()`
    // returns, so a mutated REAL guard further down (`isForm &&`
    // re-added) would never even be inspected -- the check would pass
    // vacuously off the decoy. `.filter()` + `.every()` closes that: at
    // least one line must match this pattern at all, AND every line that
    // matches it must be clean (no `isForm &&` prefix) -- a single
    // violator anywhere fails the whole check, decoy or not.
    const guardLines = DETAIL_PAGE_SRC.split("\n").filter((l) => /^\s*if\s*\([^)]*!resolved\.available/.test(l));
    check(
      "detail page's unavailable-form guard reads `!resolved.available` with no `isForm &&` prefix (M18-1 Opus fix 1 -- base must not be swallowed)",
      guardLines.length > 0 && guardLines.every((l) => !/isForm\s*&&\s*!resolved\.available/.test(l)),
      guardLines.join(" || ")
    );
    // Mutation direction 1: the pre-fix spelling (what this line looked
    // like before the fix) must fail the check above -- if it didn't,
    // the check would pass vacuously regardless of which guard the page
    // actually has.
    const preFixGuardLine = "  if (isForm && !resolved.available) {";
    check(
      "mutation: the pre-M18-1 guard spelling (`isForm && !resolved.available`) fails the guard check above (direction 1: false-negative catch)",
      preFixGuardLine.length > 0 && /isForm\s*&&\s*!resolved\.available/.test(preFixGuardLine)
    );
    // Mutation direction 2: the current file's own guard line(s) pass (no
    // false positive from the mutation harness itself).
    check(
      "mutation: the detail page's actual current guard line(s) pass the check above (direction 2: no false positive)",
      guardLines.length > 0 && guardLines.every((l) => !/isForm\s*&&\s*!resolved\.available/.test(l))
    );
    // Behavioral pin: the exact resolver fact the guard depends on.
    const ultraMoonGame = getGame("ultra-moon");
    const resolvedBaseUltraMoon = ultraMoonGame ? resolveForm(550, ultraMoonGame, "base") : null;
    check(
      'resolver pin: resolveForm(550, ultra-moon, "base").available === false (Basculin\'s base/Red-Striped form is excluded from Ultra Moon by fx-061)',
      !!ultraMoonGame && resolvedBaseUltraMoon?.slug === "base" && resolvedBaseUltraMoon?.available === false,
      JSON.stringify(resolvedBaseUltraMoon)
    );
  }

  const exclusivityBannerElementMatch = DETAIL_PAGE_SRC.match(/<ExclusivityBanner[\s\S]*?\/>/);
  check(
    "detail page renders an <ExclusivityBanner ... /> element (found, not renamed/removed)",
    !!exclusivityBannerElementMatch
  );
  check(
    "detail page's <ExclusivityBanner> element passes the active form slug (resolved.slug), not a literal",
    !!exclusivityBannerElementMatch && /formSlug=\{resolved\.slug\}/.test(exclusivityBannerElementMatch[0])
  );
  if (EXCLUSIVITY_BANNER_SRC) {
    check(
      "ExclusivityBanner resolves exclusivityForGame(nationalId, game, formSlug) -- the received form slug, not a literal",
      /exclusivityForGame\(\s*nationalId\s*,\s*game\s*,\s*formSlug\s*\)/.test(EXCLUSIVITY_BANNER_SRC)
    );
  }
  check(
    "pokedex page computes per-entry exclusivity using each entry's own primary form slug (C2), not a species-wide default",
    /exclusivityForGame\(\s*entry\.id\s*,\s*game\s*,\s*formSlug\s*\)/.test(GEN_PAGE_SRC)
  );

  // -----------------------------------------------------------------------
  // 9.5 Legends games produce no status for any species. This is the SAME
  // fact PART 6/7's pinned cases already exercise via exclusivityForGame
  // for a handful of species (id list above) -- re-asserted here at the
  // exclusivityMapForGame level (what DexGrid actually consumes, and what
  // it uses to decide whether to render the availability <select> at
  // all: see 9.6).
  // -----------------------------------------------------------------------
  check(
    "exclusivityMapForGame(legends-arceus) is empty -- no family, so no chip/filter data ever reaches its grids",
    exclusivityMapForGame(getGame("legends-arceus")).size === 0
  );
  check(
    "exclusivityMapForGame(legends-za) is empty -- no family, so no chip/filter data ever reaches its grids",
    exclusivityMapForGame(getGame("legends-za")).size === 0
  );

  // -----------------------------------------------------------------------
  // 9.6 DexGrid's availability filter is wired to hide itself when there is
  // no exclusivity data for the active game (the implementer's judgement
  // call for Legends games, per the brief) -- structural check that the
  // gating condition exists and is keyed off the exclusivity prop, not a
  // hardcoded game-id check that could drift from src/lib/exclusives.ts.
  // -----------------------------------------------------------------------
  check(
    "DexGrid gates its availability <select> on there being ANY exclusivity data for the active game/dex",
    /hasExclusivityData/.test(DEX_GRID_SRC) && /Object\.keys\(exclusivity\)\.length\s*>\s*0/.test(DEX_GRID_SRC)
  );
  check(
    "PokemonCard renders chipExclusive/chipTradeOnly keyed off its exclusivity prop",
    /chipExclusive/.test(POKEMON_CARD_SRC) && /chipTradeOnly/.test(POKEMON_CARD_SRC)
  );

  // -----------------------------------------------------------------------
  // 9.7 M18-3 (item B): DLC pack names in pt.json (forms.dlcBadge.*,
  // tms.dlcMegaDimension, home.desc.9) must match a frozen, source-cited
  // provenance fixture -- not just "identical to en.json" left unexamined.
  // scripts/fixtures/dlc-names-2026-09-15.json records, per pack, the
  // Bulbapedia page fetched (MediaWiki API, UA below), its revid, and the
  // page's ENTIRE "In other languages" {{Langtable}} block verbatim.
  // Live-checked 2026-09-15: none of the five pages (The Isle of Armor,
  // The Crown Tundra, The Teal Mask, The Indigo Disk, Mega Dimension)
  // carry a `pt`/`pt_br` row -- only zh_yue/zh_cmn/fr/de/it/ko/es(/ru/th/
  // es_la/es_eu depending on the page) -- so every entry is
  // `source: "english-fallback"` (pt.json correctly keeps the English
  // proper noun) and the quoted Langtable block IS the absence proof.
  // -----------------------------------------------------------------------
  const DLC_NAMES_FX_PATH = join(REPO_ROOT, "scripts", "fixtures", "dlc-names-2026-09-15.json");
  const DLC_NAMES_FX = readJson(DLC_NAMES_FX_PATH);
  const DLC_PAGES_DIR = join(REPO_ROOT, "scripts", "fixtures", "bulba-pages-2026-09-15");
  const DLC_PT_PATHS = {
    "the-isle-of-armor": "forms.dlcBadge.the-isle-of-armor",
    "the-crown-tundra": "forms.dlcBadge.the-crown-tundra",
    "the-teal-mask": "forms.dlcBadge.the-teal-mask",
    "the-indigo-disk": "forms.dlcBadge.the-indigo-disk",
    "mega-dimension": "forms.dlcBadge.mega-dimension"
  };
  const DLC_PAGE_FILES = {
    "the-isle-of-armor": "The_Isle_of_Armor.json",
    "the-crown-tundra": "The_Crown_Tundra.json",
    "the-teal-mask": "The_Teal_Mask.json",
    "the-indigo-disk": "The_Indigo_Disk.json",
    "mega-dimension": "Mega_Dimension.json"
  };

  check(
    "dlc-names-2026-09-15.json fixture has exactly the 5 expected pack keys",
    JSON.stringify(DLC_NAMES_FX.map((e) => e.key).slice().sort()) ===
      JSON.stringify(Object.keys(DLC_PT_PATHS).slice().sort()),
    JSON.stringify(DLC_NAMES_FX.map((e) => e.key))
  );

  for (const entry of DLC_NAMES_FX) {
    const expectedPt = entry.source === "english-fallback" ? entry.en : entry.ptBR;
    const ptVal = getPath(PT_MESSAGES, DLC_PT_PATHS[entry.key]);
    check(
      `pt.json "${DLC_PT_PATHS[entry.key]}" matches the fixture's expected value (source: ${entry.source})`,
      ptVal === expectedPt,
      `pt="${ptVal}" expected="${expectedPt}"`
    );

    // The quote must appear byte-verbatim in the frozen page fixture --
    // proves the "no pt/pt_br row" claim is checkable, not asserted on
    // faith.
    const pageFile = DLC_PAGE_FILES[entry.key];
    let pageOk = false;
    let pageRevid;
    if (pageFile) {
      try {
        const pageFx = readJson(join(DLC_PAGES_DIR, pageFile));
        const wikitext = pageFx.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content ?? "";
        pageRevid = pageFx.query?.pages?.[0]?.revisions?.[0]?.revid;
        pageOk = typeof entry.quote === "string" && entry.quote.length > 0 && wikitext.includes(entry.quote);
      } catch {
        pageOk = false;
      }
    }
    check(`"${entry.key}" fixture quote is verbatim in the frozen bulba-pages-2026-09-15/${pageFile}`, pageOk);
    check(
      `"${entry.key}" fixture revid matches the frozen page's own revid`,
      pageRevid === entry.revid,
      `fixture.revid=${entry.revid} page.revid=${pageRevid}`
    );
    // NB-3 (Opus review round 2): this and the two checks above are
    // STATIC-TEXT assertions against the frozen 2026-09-15 page -- on
    // their own they can never detect Bulbapedia adding a genuine
    // Brazilian Portuguese name to a page AFTER that date. The online
    // re-fetch sub-block below (WARN-on-drift) is what actually
    // continues to guard the english-fallback conclusion over time;
    // read this check as "true of the frozen fixture," not as a
    // permanently-settled fact on its own.
    check(
      `"${entry.key}" quoted Langtable carries no pt/pt_br row (english-fallback proof)`,
      entry.source !== "english-fallback" || !/\|\s*pt(_br)?\s*=/.test(entry.quote)
    );
  }

  check(
    'home.desc.9 (pt.json) uses the same English pack names inline ("The Teal Mask", "The Indigo Disk")',
    typeof getPath(PT_MESSAGES, "home.desc.9") === "string" &&
      getPath(PT_MESSAGES, "home.desc.9").includes("The Teal Mask") &&
      getPath(PT_MESSAGES, "home.desc.9").includes("The Indigo Disk"),
    JSON.stringify(getPath(PT_MESSAGES, "home.desc.9"))
  );
  check(
    'tms.dlcMegaDimension (pt.json) matches the "mega-dimension" fixture entry',
    getPath(PT_MESSAGES, "tms.dlcMegaDimension") ===
      (DLC_NAMES_FX.find((e) => e.key === "mega-dimension")?.en ?? "__missing__"),
    JSON.stringify(getPath(PT_MESSAGES, "tms.dlcMegaDimension"))
  );

  if (OFFLINE) {
    skip("online re-fetch of the 5 DLC pack pages (dlc-names-2026-09-15.json)", "--offline");
  } else {
    for (const entry of DLC_NAMES_FX) {
      const title = entry.title;
      try {
        const url = new URL("https://bulbapedia.bulbagarden.net/w/api.php");
        url.searchParams.set("action", "query");
        url.searchParams.set("titles", title);
        url.searchParams.set("prop", "revisions");
        url.searchParams.set("rvslots", "main");
        url.searchParams.set("rvprop", "content|ids");
        url.searchParams.set("format", "json");
        url.searchParams.set("formatversion", "2");
        const json = await httpsGetJson(url.href, { "User-Agent": UA });
        const page = json.query?.pages?.[0];
        const rev = page?.revisions?.[0];
        const liveRevid = rev?.revid;
        const liveWikitext = rev?.slots?.main?.content ?? "";
        if (liveRevid !== entry.revid) {
          report.push(`WARN "${title}" revid moved (fixture=${entry.revid}, live=${liveRevid}) -- re-check the "In other languages" table for a new pt/pt_br row before trusting the english-fallback further.`);
        }
        check(
          `online: "${title}" still carries no pt/pt_br row in "In other languages"`,
          !/\|\s*pt(_br)?\s*=/.test(liveWikitext.split("==References==")[0]) || entry.source !== "english-fallback"
        );
      } catch (e) {
        check(`online: re-fetch "${title}" (DLC name)`, false, e.message);
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  }
}

} catch (err) {
  // Item 7 (Opus review): whatever ran before the crash is preserved in
  // `report` (every `check()` call already pushed its own PASS/FAIL
  // line); this adds ONE more FAIL documenting the crash itself instead
  // of losing the whole report to an unhandled exception.
  failures++;
  report.push(`FAIL uncaught exception during gate execution -- ${err && err.stack ? err.stack : err}`);
}

// =========================================================================
// Summary
// =========================================================================
console.log(report.join("\n"));
const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
console.log(`\n${checksRun} checks run, ${skipped} skipped${OFFLINE ? " (offline)" : ""}`);
console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
