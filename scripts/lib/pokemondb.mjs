// Shared helper: fetches and parses https://pokemondb.net/pokedex/all into
// a Map<nationalId, formRow[]>, for use as a third independent verification
// source (see docs/DATA-SOURCES.md "Verification policy").
//
// The page renders one giant <table id="pokedex"> with one <tr> per form
// (base form + every alternate forme/mega/regional variant), covering
// national dex ids far beyond our Gen I-III scope (~1200 rows total, up to
// the latest generation). We only ever need ids 1-386 for this project, but
// the parser itself is generation-agnostic.
//
// No DOM library is available (and none should be added — see AGENTS.md /
// task constraints), so this parses the table via regex over the known
// PokemonDB markup shape. If that markup ever changes enough to defeat this
// parsing, fetchPokemondbAll() throws rather than silently returning
// wrong/partial data.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const SOURCE_URL = "https://pokemondb.net/pokedex/all";
const CACHE_FILE =
  "C:\\Users\\muril\\AppData\\Local\\Temp\\claude\\C--Users-muril-Documents-Claude\\6bfa6c81-224d-459b-a26c-8b96e750da95\\scratchpad\\pokemondb-all.html";

// A handful of ids (currently just Deoxys, #386) have no single row that's
// free of a "Forme"/qualifier suffix -- every row names a specific forme.
// For those, prefer the row whose qualifier matches one of these labels
// (checked in order) as the "base" form.
const BASE_FORM_FALLBACK_LABELS = ["Normal Forme", "Normal Form", "Forme Normal"];

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&eacute;/g, "\u00e9")
    .replace(/&ntilde;/g, "\u00f1")
    .replace(/&nbsp;/g, " ")
    .trim();
}

async function fetchRawHtml() {
  if (existsSync(CACHE_FILE)) {
    return readFileSync(CACHE_FILE, "utf8");
  }
  const res = await fetch(SOURCE_URL, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) {
    throw new Error(`pokemondb.mjs: HTTP ${res.status} fetching ${SOURCE_URL}`);
  }
  const html = await res.text();
  mkdirSync(dirname(CACHE_FILE), { recursive: true });
  writeFileSync(CACHE_FILE, html, "utf8");
  return html;
}

function extractTableBody(html) {
  const tableMatch = html.match(/<table[^>]*id="pokedex"[^>]*>[\s\S]*?<\/table>/);
  if (!tableMatch) {
    throw new Error(
      "pokemondb.mjs: could not locate <table id=\"pokedex\"> in pokemondb.net/pokedex/all HTML -- page structure may have changed"
    );
  }
  const bodyMatch = tableMatch[0].match(/<tbody>([\s\S]*?)<\/tbody>/);
  if (!bodyMatch) {
    throw new Error("pokemondb.mjs: could not locate <tbody> inside the pokedex table");
  }
  return bodyMatch[1];
}

function parseRow(rowHtml) {
  const idMatch = rowHtml.match(/class="cell-num cell-fixed"\s+data-sort-value="(\d+)"/);
  if (!idMatch) return null; // not a data row
  const id = parseInt(idMatch[1], 10);

  const nameCellMatch = rowHtml.match(/<td class="cell-name">([\s\S]*?)<\/td>/);
  if (!nameCellMatch) {
    throw new Error(`pokemondb.mjs: row for id ${id} is missing its name cell`);
  }
  const nameCell = nameCellMatch[1];
  const nameLinkMatch = nameCell.match(/<a class="ent-name"[^>]*>([^<]+)<\/a>/);
  if (!nameLinkMatch) {
    throw new Error(`pokemondb.mjs: row for id ${id} is missing its ent-name link`);
  }
  const baseName = decodeEntities(nameLinkMatch[1]);
  const qualifierMatch = nameCell.match(/<small[^>]*>([^<]*)<\/small>/);
  const qualifier = qualifierMatch ? decodeEntities(qualifierMatch[1]) : null;
  const displayName = qualifier ? `${baseName} (${qualifier})` : baseName;

  const typeCellMatch = rowHtml.match(/<td class="cell-icon">([\s\S]*?)<\/td>/);
  if (!typeCellMatch) {
    throw new Error(`pokemondb.mjs: row for id ${id} (${displayName}) is missing its type cell`);
  }
  const types = [...typeCellMatch[1].matchAll(/class="type-icon type-([a-z-]+)"/g)].map((m) => m[1]);
  if (types.length === 0) {
    throw new Error(`pokemondb.mjs: row for id ${id} (${displayName}) has zero parsed types`);
  }

  const numCells = [...rowHtml.matchAll(/<td class="cell-num(?: cell-total)?">(\d+)<\/td>/g)].map((m) =>
    parseInt(m[1], 10)
  );
  // Expect exactly 7 numeric cells: total, hp, atk, def, spa, spd, spe.
  if (numCells.length !== 7) {
    throw new Error(
      `pokemondb.mjs: row for id ${id} (${displayName}) has ${numCells.length} numeric cells, expected 7 (total + 6 stats)`
    );
  }
  const [total, hp, atk, def, spa, spd, spe] = numCells;
  const stats = { hp, atk, def, spa, spd, spe };

  return { id, name: baseName, displayName, qualifier, types, stats, total };
}

let cachedMap = null;

/**
 * Fetches (or reads from cache) pokemondb.net/pokedex/all and parses it into
 * a Map<nationalId, formRow[]>. Each formRow is:
 *   { id, name, displayName, qualifier, types: string[], stats: {hp,atk,def,spa,spd,spe}, total }
 * `name` is always the species' base name (no qualifier); `qualifier` is the
 * forme/variant label (e.g. "Attack Forme"), or null for the base form.
 *
 * @param {{ minId?: number, maxId?: number }} [opts] restrict returned ids
 *   (default: 1-386, this project's Gen I-III scope).
 */
export async function fetchPokemondbAll(opts = {}) {
  const { minId = 1, maxId = 386 } = opts;

  if (!cachedMap) {
    const html = await fetchRawHtml();
    const tbody = extractTableBody(html);
    const rowsHtml = tbody.match(/<tr>[\s\S]*?<\/tr>/g);
    if (!rowsHtml || rowsHtml.length === 0) {
      throw new Error("pokemondb.mjs: parsed zero <tr> rows from the pokedex table body");
    }
    const map = new Map();
    for (const rowHtml of rowsHtml) {
      const row = parseRow(rowHtml);
      if (!row) continue;
      if (!map.has(row.id)) map.set(row.id, []);
      map.get(row.id).push(row);
    }
    if (map.size === 0) {
      throw new Error("pokemondb.mjs: parsed zero valid rows -- page structure may have changed");
    }
    cachedMap = map;
  }

  if (minId === 1 && maxId === Infinity) return cachedMap;

  const filtered = new Map();
  for (const [id, rows] of cachedMap) {
    if (id >= minId && id <= maxId) filtered.set(id, rows);
  }
  return filtered;
}

/**
 * Picks the "base" form row for a national id from the array returned by
 * fetchPokemondbAll() (i.e. the array a Map entry holds): the row with no
 * qualifier (no parenthetical/suffix), e.g. plain "Bulbasaur" rather than
 * "Deoxys (Attack Forme)".
 *
 * A very small number of species (currently just Deoxys, #386) have no
 * qualifier-free row at all -- every row names a specific forme. For those,
 * we fall back to whichever row's qualifier matches a known "this is the
 * default forme" label (see BASE_FORM_FALLBACK_LABELS). If neither exists,
 * throws rather than guessing.
 */
export function pickBaseForm(formRows) {
  if (!Array.isArray(formRows) || formRows.length === 0) {
    throw new Error("pokemondb.mjs: pickBaseForm() called with no rows");
  }
  const unqualified = formRows.find((r) => !r.qualifier);
  if (unqualified) return unqualified;

  for (const label of BASE_FORM_FALLBACK_LABELS) {
    const fallback = formRows.find((r) => r.qualifier === label);
    if (fallback) return fallback;
  }

  throw new Error(
    `pokemondb.mjs: no base form found for id ${formRows[0].id} (${formRows[0].name}) -- ` +
      `all ${formRows.length} row(s) carry qualifiers [${formRows.map((r) => r.qualifier).join(", ")}] ` +
      `and none match a known fallback label`
  );
}
