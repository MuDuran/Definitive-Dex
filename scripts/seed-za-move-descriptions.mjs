// U6 Part A -- seeds src/data/descriptions/moves/legends-za.json:
// Pokemon Legends: Z-A's own per-move description text, from Bulbapedia
// (PokeAPI has zero "legends-za" flavor text for any move -- U6 plan
// Facts section).
//
// SPIKE (done as part of this task, before batching): fetched
// "Thunderbolt (move)"'s wikitext (revid 4628623, 2026-09-19) and found
// its "==Description==" section is a `{{movedesc|<type>}}` header
// followed by one `{{movedescentry|<gameabbrev tokens>|<text>}}` row per
// game/era grouping, e.g.:
//   {{movedescentry|{{gameabbrev8|LA}}<br>{{gameabbrev9|SV}}|The user
//   attacks the target with a strong electric blast. ...}}
//   {{movedescentry|{{gameabbrev9|ZA}}|The user attacks with a strong
//   electric blast. This may also leave targets paralyzed.}}
// Legends: Z-A gets its OWN dedicated row (never observed sharing a row
// with another game, spot-checked on Thunderbolt/Splash/Tackle/Nihil
// Light) tagged with the literal game-abbreviation token
// `{{gameabbrev9|ZA}}` -- confirmed against `List of moves in Pokémon
// Legends: Z-A`'s own per-move TM/move-list template block, which uses
// the SAME "za" abbreviation for its `|tmza=`/`|tm#za=` TM-number fields
// (e.g. Thunderbolt's own infobox: `|tmza=yes|tm#za=067`), so "ZA" is
// this wiki's stable, project-wide abbreviation for this game, not a
// one-page coincidence. Parsing trap avoided: a naive "split on |" would
// break on the nested `{{gameabbrevN|XXX}}` templates inside a row (each
// contributes its own "|"), so this script scans with a small
// balanced-brace parser (see extractMovedescEntries below) instead of a
// regex split, then locates the ONE top-level "|" that separates the
// game-abbreviation prefix from the description text.
//
// Coverage: all 340 base moves in src/data/moves/legends-za.json (the
// existing, ALREADY-SHIPPED U5 dataset -- read-only here, never modified).
// Page title = "<displayName> (move)" (Bulbapedia's own move-article
// naming convention; verified live on Thunderbolt/Splash/Tackle and on
// Nihil Light -- the one base move with no PokeAPI id still has an
// ordinary Bulbapedia move page and its own Z-A row). A move whose page
// is missing, or whose Description section has no `{{gameabbrev*|ZA}}`
// row, is NOT invented -- it is omitted from the output file's `entries`
// and listed by name (with the reason) in this script's own fixture
// manifest; `moveDescription()` (src/lib/descriptions.ts) returns null
// for it, same disclosed-gap pattern as scripts/seed-descriptions.mjs's
// KNOWN_NO_TEXT_MOVES.
//
// Fetching: sequential, one page per move, 200ms delay between requests
// (polite -- same spirit as scripts/fetch-bulba-page.mjs's 150ms),
// MediaWiki API (action=query, prop=revisions, rvslots=main,
// rvprop=content|ids) with a UA that identifies this tool without a
// personal contact address. Every page's raw API response is cached in
// scripts/lib/cache.mjs's CACHE_DIR (fetchJsonCached, key
// `bulba-za-move-page-<slug>`) -- a second run over a warm cache touches
// the network zero times and reproduces byte-identical output.
//
// Provenance fixture (post-review size fix, 2026-09-19): this script used
// to also freeze each page's FULL wikitext under a dated fixture dir
// (scripts/fixtures/bulba-pages-2026-09-19/<slug>.json, 340 files,
// ~12.2 MB) as its committed audit trail. Opus review flagged that as too
// heavy for what it proves -- the only wikitext that actually matters is
// the one (rarely two) line(s) containing the matched `{{movedescentry|
// ...ZA...}}` template. Replaced with ONE compact fixture,
// scripts/fixtures/za-move-descriptions-pages-<date>.json, keyed by move
// name, each entry `{ title, revid, fetchedAt, matchedLines, zaText,
// found, reason? }` -- `matchedLines` is the byte-verbatim wikitext
// line(s) (an array, split on "\n", never modified/trimmed) spanning the
// matched template; that IS the provenance now, not a full page dump.
// This fixture is also this script's own PRIMARY "already have this"
// check (read before any network call): when it already covers a move
// (and `--refresh` was not passed), that move's cached
// {title,revid,matchedLines,zaText,found} is reused verbatim with ZERO
// network access and zero CACHE_DIR lookup -- so a run over an existing,
// complete fixture (the common case once this has been seeded once) is
// unconditionally network-free, `--dry-run` or not. `--refresh` forces
// every move to be re-fetched (through CACHE_DIR as before) regardless of
// what the fixture already has, honoring --dry-run itself if the
// CACHE_DIR is cold. The much smaller existing aggregate fixture
// (scripts/fixtures/za-move-descriptions-<date>.json -- name/displayName/
// pageTitle/revid/found/text summary, no wikitext at all) is unaffected
// and still written for the coverage-summary role it already had.
//
// Run with: npm run seed:za-move-descriptions (supports --dry-run,
// --refresh).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, ensureCacheDir, isDryRun, handleSeedResult, writeOut, DryRunNetworkNeeded } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const REFRESH = process.argv.includes("--refresh");
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const OUT_PATH = join(ROOT, "src", "data", "descriptions", "moves", "legends-za.json");
const FIXTURE_DATE = "2026-09-19";
const FIXTURE_PATH = join(ROOT, "scripts", "fixtures", `za-move-descriptions-${FIXTURE_DATE}.json`);
const PAGES_FIXTURE_PATH = join(ROOT, "scripts", "fixtures", `za-move-descriptions-pages-${FIXTURE_DATE}.json`);
const ZA_MOVES_PATH = join(ROOT, "src", "data", "moves", "legends-za.json");

// No personal contact address (see scripts/fetch-official-icons.mjs's
// own header comment for the same choice, and why it deliberately
// doesn't reuse scripts/fetch-bulba-page.mjs's personal-email UA).
const UA = "PokedexProjectBot/U6 (local dev tool; no contact configured)";
const API_URL = "https://bulbapedia.bulbagarden.net/w/api.php";
const DELAY_MS = 200;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Same on-disk cache contract as scripts/lib/cache.mjs's fetchJsonCached
// (CACHE_DIR, `${key}.json`, --dry-run support via DryRunNetworkNeeded),
// reimplemented minimally here only to add the UA header that shared
// helper doesn't support (it takes no headers parameter) -- not a fork
// of its caching logic, just the same read-cache-else-fetch-then-write
// shape with one extra header.
async function fetchPageEnvelope(title, cacheKey) {
  const url = `${API_URL}?${new URLSearchParams({
    action: "query",
    titles: title,
    prop: "revisions",
    rvslots: "main",
    rvprop: "content|ids",
    format: "json",
    formatversion: "2"
  }).toString()}`;
  ensureCacheDir();
  const cachePath = join(CACHE_DIR, `${cacheKey}.json`);
  if (existsSync(cachePath)) return JSON.parse(readFileSync(cachePath, "utf8"));
  if (DRY_RUN) throw new DryRunNetworkNeeded(url);
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`fetch failed (${res.status}): ${url}`);
  const data = await res.json();
  writeFileSync(cachePath, JSON.stringify(data));
  await sleep(DELAY_MS);
  return data;
}

// Balanced-brace scan for every `{{movedescentry|...}}` block in a page's
// wikitext -- NOT a regex split on "|" (see this file's header comment on
// the parsing trap: nested `{{gameabbrevN|XXX}}` templates inside a row
// each contribute their own "|" and "{{"/"}}" pairs). Returns each
// entry's inner content PLUS its [start, end) character offsets in the
// original wikitext (start = the "{{movedescentry|" opening, end = right
// after the matching "}}"), so the caller can recover the verbatim
// source line(s) the match came from.
function extractMovedescEntries(wikitext) {
  const entries = [];
  const marker = "{{movedescentry|";
  let searchFrom = 0;
  for (;;) {
    const start = wikitext.indexOf(marker, searchFrom);
    if (start === -1) break;
    let i = start + marker.length;
    let depth = 1; // depth of the outer {{ }} we're already inside
    while (i < wikitext.length && depth > 0) {
      if (wikitext.startsWith("{{", i)) {
        depth++;
        i += 2;
      } else if (wikitext.startsWith("}}", i)) {
        depth--;
        if (depth === 0) break;
        i += 2;
      } else {
        i++;
      }
    }
    const end = Math.min(i + 2, wikitext.length);
    const content = wikitext.slice(start + marker.length, i);
    entries.push({ content, start, end });
    searchFrom = end;
  }
  return entries;
}

// Splits one movedescentry's inner content into { abbrevPart, text } at
// the first TOP-LEVEL "|" (depth 0, i.e. outside any nested {{...}}).
function splitAtTopLevelPipe(content) {
  let depth = 0;
  for (let i = 0; i < content.length; i++) {
    if (content.startsWith("{{", i)) {
      depth++;
      i++;
      continue;
    }
    if (content.startsWith("}}", i)) {
      depth--;
      i++;
      continue;
    }
    if (content[i] === "|" && depth === 0) {
      return { abbrevPart: content.slice(0, i), text: content.slice(i + 1) };
    }
  }
  return null;
}

// Matches a gameabbrev template whose value ENDS in "ZA" -- Z-A's row is
// not always its own dedicated `{{gameabbrevN|ZA}}` template. Bulbapedia
// also concatenates multiple games' codes into one template value when
// they share identical description text, always oldest-game-first (e.g.
// Power Gem's row uses a single `{{gameabbrev9|SVZA}}` for "Scarlet/
// Violet AND Legends: Z-A", and other pages were observed using
// `{{gameabbrev8|SwShBDSPLA}}` for "Sword/Shield + BDSP + Legends:
// Arceus") -- so "ZA" as a trailing code fragment, not only as the
// template's entire value, must be recognized. A suffix match (not a
// substring match) avoids false positives from any OTHER 2-letter code
// that might contain "ZA" as an interior fragment; every known code in
// this wiki's vocabulary (Stad, Stad2, GSC, RSE, Colo, XD, FRLG,
// DPPtHGSS, PBR, BWB2W2, XYORAS, SMUSUMPE, SwShBDSPLA, SV, CHP) ends in
// something other than "ZA", and Z-A -- the newest game -- is always
// appended last when codes are concatenated, per this task's own sample.
const ZA_ABBREV_RE = /\{\{gameabbrev\d*\|[A-Za-z0-9]*ZA\}\}/;

// Plain-text conversion of Bulbapedia's move-description wikitext:
// [[Link|Display]] -> Display, [[Link]] -> Link, '''bold'''/''italic''
// markers dropped, <sc>/<small>/<sup>/<sub> tags dropped (contents kept),
// <br>/<br/> -> space, any leftover {{...}} template (footnote markers
// like {{sup/3|RS}} that can appear on a SHARED row -- not observed on a
// dedicated Z-A row in this task's own sample, but not assumed impossible
// either) dropped entirely, HTML entities decoded for the handful that
// appear in practice, whitespace collapsed and trimmed. Same spirit as
// src/components/detail/FlavorText.tsx's cleanFlavorText (control chars
// -> space, collapse, trim) but wikitext-aware, since this source is raw
// MediaWiki markup, not a PokeAPI flavor_text string.
function wikitextToPlainText(raw) {
  let text = raw;
  text = text.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1");
  text = text.replace(/\[\[([^\]]*)\]\]/g, "$1");
  text = text.replace(/'''''|'''|''/g, "");
  text = text.replace(/<\/?(sc|small|sup|sub)>/gi, "");
  text = text.replace(/<br\s*\/?>/gi, " ");
  text = text.replace(/\{\{[^{}]*\}\}/g, ""); // any leftover simple template
  text = text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–");
  text = text.replace(/\s+/g, " ").trim();
  return text;
}

function slugifyTitle(title) {
  return title.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

// Recovers the verbatim source line(s) spanning [start, end) in `text`,
// as an array split on "\n" (no trimming -- byte-exact, including any
// leading "|"/indentation the wikitext line itself carries). A matched
// template that happens to span more than one physical line (not
// observed in this task's own 340-move sample, but not assumed
// impossible) yields more than one array entry.
function linesForRange(text, start, end) {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1; // 0 if no prior "\n"
  let lineEnd = text.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = text.length;
  return text.slice(lineStart, lineEnd).split("\n");
}

// Fetches one move's page fresh (network, through the CACHE_DIR envelope
// cache) and extracts { title, revid, fetchedAt, matchedLines, zaText,
// found, reason }.
async function fetchOneMoveDescriptionFresh(move) {
  const pageTitle = `${move.displayName} (move)`;
  const slug = slugifyTitle(pageTitle);
  const cacheKey = `bulba-za-move-page-${slug}`;
  const data = await fetchPageEnvelope(pageTitle, cacheKey);
  const page = data.query?.pages?.[0];
  if (!page || page.missing) {
    return { title: pageTitle, revid: null, fetchedAt: FIXTURE_DATE, matchedLines: [], zaText: null, found: false, reason: "page not found" };
  }
  const rev = page.revisions?.[0];
  const wikitext = rev?.slots?.main?.content;
  if (!wikitext) {
    return { title: page.title, revid: rev?.revid ?? null, fetchedAt: FIXTURE_DATE, matchedLines: [], zaText: null, found: false, reason: "no wikitext content" };
  }
  const rows = extractMovedescEntries(wikitext);
  for (const row of rows) {
    const split = splitAtTopLevelPipe(row.content);
    if (!split) continue;
    if (ZA_ABBREV_RE.test(split.abbrevPart)) {
      const zaText = wikitextToPlainText(split.text);
      if (zaText.length === 0) continue;
      const matchedLines = linesForRange(wikitext, row.start, row.end);
      return { title: page.title, revid: rev.revid, fetchedAt: FIXTURE_DATE, matchedLines, zaText, found: true, reason: null };
    }
  }
  return { title: page.title, revid: rev.revid, fetchedAt: FIXTURE_DATE, matchedLines: [], zaText: null, found: false, reason: "no {{gameabbrevN|ZA}} row in Description section" };
}

function loadExistingPagesFixture() {
  if (!existsSync(PAGES_FIXTURE_PATH)) return new Map();
  const raw = JSON.parse(readFileSync(PAGES_FIXTURE_PATH, "utf8"));
  return new Map(Object.entries(raw.moves ?? {}));
}

async function main() {
  const zaMovesFile = JSON.parse(readFileSync(ZA_MOVES_PATH, "utf8"));
  const baseMoves = zaMovesFile.moves; // already only the 340 base moves (U5 dataset)
  console.log(`Legends: Z-A base moves to fetch: ${baseMoves.length}`);

  const existingPages = loadExistingPagesFixture();
  if (existingPages.size > 0) {
    console.log(`Compact pages fixture already covers ${existingPages.size} move(s)${REFRESH ? " (--refresh: re-fetching all anyway)" : " (reused, zero network)"}`);
  }

  const pageResultsByName = new Map(); // name -> {title, revid, fetchedAt, matchedLines, zaText, found, reason}
  let reused = 0;
  let fetched = 0;
  for (const move of baseMoves) {
    const cached = !REFRESH ? existingPages.get(move.name) : undefined;
    let result;
    if (cached) {
      result = cached;
      reused++;
    } else {
      result = await fetchOneMoveDescriptionFresh(move);
      fetched++;
    }
    pageResultsByName.set(move.name, result);
    console.log(`  ${result.found ? "OK  " : "MISS"} ${move.displayName.padEnd(24)} revid=${result.revid ?? "-"} ${cached ? "[cached]" : "[fetched]"}${result.found ? "" : ` (${result.reason})`}`);
  }
  console.log(`\nReused from compact fixture: ${reused}, freshly fetched: ${fetched}`);

  const foundNames = baseMoves.filter((m) => pageResultsByName.get(m.name)?.found).map((m) => m.name);
  const missingMoves = baseMoves.filter((m) => !pageResultsByName.get(m.name)?.found);

  // --- src/data/descriptions/moves/legends-za.json ---
  const entries = {};
  for (const name of foundNames) entries[name] = { text: pageResultsByName.get(name).zaText, from: "legends-za" };
  const sortedEntries = {};
  for (const key of Object.keys(entries).sort()) sortedEntries[key] = entries[key];

  const outFile = {
    source:
      "Bulbapedia per-move page Description sections (MediaWiki API, action=query, prop=revisions, fetched " +
      FIXTURE_DATE +
      "), row tagged {{gameabbrevN|ZA}} -- see scripts/seed-za-move-descriptions.mjs's header comment for the spike finding (template shape, abbreviation) and scripts/fixtures/za-move-descriptions-pages-" +
      FIXTURE_DATE +
      ".json for the per-move verbatim-line citation trail.",
    capturedAt: FIXTURE_DATE,
    versionGroup: "legends-za",
    entries: sortedEntries
  };
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeOut(OUT_PATH, JSON.stringify(outFile) + "\n", DRY_RUN);
  console.log(`\n${OUT_PATH}: ${foundNames.length} entries (${missingMoves.length} moves with no Z-A row)`);

  // --- scripts/fixtures/za-move-descriptions-<date>.json (unchanged
  // aggregate coverage-summary fixture -- name/displayName/pageTitle/
  // revid/found/text, no wikitext) ---
  const fixture = {
    source: "Bulbapedia per-move page Description sections, MediaWiki API action=query prop=revisions, fetched " + FIXTURE_DATE,
    fetchedAt: FIXTURE_DATE,
    totalBaseMoves: baseMoves.length,
    found: foundNames.length,
    missing: missingMoves.length,
    missingMoves: missingMoves.map((m) => {
      const r = pageResultsByName.get(m.name);
      return { name: m.name, displayName: m.displayName, pageTitle: r.title, revid: r.revid, reason: r.reason };
    }),
    entries: baseMoves.map((m) => {
      const r = pageResultsByName.get(m.name);
      return { name: m.name, displayName: m.displayName, pageTitle: r.title, revid: r.revid, found: r.found, text: r.zaText };
    })
  };
  mkdirSync(dirname(FIXTURE_PATH), { recursive: true });
  writeOut(FIXTURE_PATH, JSON.stringify(fixture, null, 2) + "\n", DRY_RUN);
  console.log(`${FIXTURE_PATH}: ${baseMoves.length} rows frozen`);

  // --- scripts/fixtures/za-move-descriptions-pages-<date>.json (NEW,
  // compact -- replaces the old 12.2 MB bulba-pages-<date>/ directory of
  // full page dumps; see this file's header comment) ---
  const pagesOut = {};
  for (const name of [...pageResultsByName.keys()].sort()) {
    const r = pageResultsByName.get(name);
    pagesOut[name] = {
      title: r.title,
      revid: r.revid,
      fetchedAt: r.fetchedAt,
      matchedLines: r.matchedLines,
      zaText: r.zaText,
      found: r.found,
      ...(r.found ? {} : { reason: r.reason })
    };
  }
  const pagesFixture = {
    source:
      "Bulbapedia per-move page Description sections -- compact provenance (verbatim matched wikitext line(s) only, NOT the full page) for every one of the 340 base moves, fetched " +
      FIXTURE_DATE +
      ". Replaces the earlier scripts/fixtures/bulba-pages-" +
      FIXTURE_DATE +
      "/ directory (340 full-page dumps, ~12.2 MB) per Opus review -- the matched line(s) are the provenance that actually matters.",
    fetchedAt: FIXTURE_DATE,
    count: Object.keys(pagesOut).length,
    moves: pagesOut
  };
  writeOut(PAGES_FIXTURE_PATH, JSON.stringify(pagesFixture, null, 2) + "\n", DRY_RUN);
  console.log(`${PAGES_FIXTURE_PATH}: ${Object.keys(pagesOut).length} rows frozen`);

  console.log(`\nMoves with NO Z-A description row (${missingMoves.length}): ${JSON.stringify(missingMoves.map((m) => m.displayName))}`);
  console.log("\nSeed complete.");
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
