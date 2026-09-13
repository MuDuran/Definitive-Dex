// Seeds src/data/tms/<version-group>.json with the TM/HM roster (machine
// number, kind, and taught move) for each of the 10 Generation I-IV
// version groups this project supports.
//
// PokeAPI's /machine/{id} endpoint is the source of truth: each machine
// record ties one {item, move, version_group} triple together, where
// item.name is "tm01".."tm92"/"hm01".."hm08" and version_group.name is
// the game grouping (e.g. "red-blue", "gold-silver"). There is no bulk
// "machines for version group X" endpoint, so this script paginates
// /machine?limit=2000 to enumerate every machine id that exists, then
// fetches each /machine/{id} individually (cached under CACHE_DIR,
// CONCURRENCY-way parallel, same pattern as scripts/seed-moves.mjs) and
// filters down to the 10 version groups this project cares about:
// red-blue, yellow, gold-silver, crystal, ruby-sapphire, emerald,
// firered-leafgreen, diamond-pearl, platinum, heartgold-soulsilver.
//
// Bulbapedia's per-generation TM/HM lists (see docs/DATA-SOURCES.md)
// were used to sanity-check the expected roster shape:
// - Every Generation I-III game has exactly 50 TMs; HM count is 5 for
//   the Generation I games (red-blue, yellow), 7 for the Generation II
//   games (gold-silver, crystal), and 8 for the Generation III games
//   (ruby-sapphire, emerald) -- EXCEPT firered-leafgreen, which has
//   only 7 (HM01 Cut .. HM07 Waterfall). Per Bulbapedia "HM" ->
//   "HMs by generation" -> "Generation III" -> "Hoenn"/"Kanto"
//   (bulbapedia.bulbagarden.net), HM08 Dive is Ruby/Sapphire/Emerald-only
//   -- FireRed/LeafGreen has no body of water deep enough to use it and
//   never distributes it. PokeAPI nonetheless reports a
//   firered-leafgreen /machine/ record for HM08 because Gen III's
//   underlying ROM item-data tables are shared across the whole
//   generation; that record does not reflect an in-game-obtainable HM
//   and is excluded below via a curated allowlist-of-exclusions.
// - Every Generation IV game (diamond-pearl, platinum,
//   heartgold-soulsilver) has exactly 92 TMs and 8 HMs. Per Bulbapedia
//   "List_of_TMs" -> "Generation IV", the TM01-TM92 list "is consistent
//   across all Generation 4 games". Per Bulbapedia "HM" ->
//   "HMs by generation" -> "Generation IV", which splits into a
//   "Sinnoh" subsection (Diamond/Pearl/Platinum) and a
//   "Johto and Kanto" subsection (HeartGold/SoulSilver), the HM roster
//   is identical across all three EXCEPT HM05: Defog in
//   diamond-pearl/platinum, Whirlpool in heartgold-soulsilver ("Defog
//   lost its HM status in Johto for the return of Whirlpool"). Verified
//   live against PokeAPI /move/{defog,whirlpool,rock-climb}: unlike the
//   FRLG case above, PokeAPI reports this split correctly per version
//   group (defog -> diamond-pearl + platinum only; whirlpool ->
//   heartgold-soulsilver only, among this project's Gen IV groups) --
//   no EXCLUDES entry is needed for Generation IV.
// - Generation V (black-white, black-2-white-2 -- M10 Task c) has
//   exactly 95 TMs and 6 HMs, identical roster across both version
//   groups. Per Bulbapedia "List_of_TMs" -> "Generation V": "This list
//   of TMs is consistent across all Generation 5 games, including
//   Pokemon Black, White, Black 2, and White 2." Per Bulbapedia "HM" ->
//   "HMs by generation" -> "Generation V": "HMs were reduced to six in
//   Generation V; HM07 and HM08 no longer exist in the coding of Black
//   and White. Dive returns for use in Unova" -- HM01 Cut, HM02 Fly,
//   HM03 Surf, HM04 Strength, HM05 Waterfall, HM06 Dive (only the
//   in-game *locations* differ between BW and B2W2, not the roster).
//   TM70 Flash still exists as an ordinary TM (not an HM) in Gen V.
//   TM95 Snarl is the last TM slot. Verified live against PokeAPI
//   /machine: both black-white and black-2-white-2 report exactly 95
//   TM + 6 HM machine records apiece, with an identical
//   {item, move} roster between the two groups -- no phantom/extra
//   records like FRLG's HM08 Dive, so no EXCLUDES entry is needed for
//   Generation V either.
// - Generation VI (x-y, omega-ruby-alpha-sapphire -- M11 Task c) has
//   exactly 100 TMs and 5 HMs (x-y) / 7 HMs (omega-ruby-alpha-sapphire).
//   Per Bulbapedia "List_of_TMs" -> "Generation VI": "This list of TMs
//   is consistent across all Generation 6 games, including Pokemon X,
//   Y, Omega Ruby, and Alpha Sapphire" -- BUT the TM94 table row itself
//   carries per-game superscripts ({{sup/6|XY}} / {{sup/6|ORAS}})
//   showing TM94 is Rock Smash in X/Y and Secret Power in Omega
//   Ruby/Alpha Sapphire, contradicting that blurb -- verified live
//   against PokeAPI's raw /machine data too (x-y tm94 -> rock-smash,
//   omega-ruby-alpha-sapphire tm94 -> secret-power; every other TM01-100
//   slot matches byte-for-byte between the two groups). This mirrors the
//   FRLG HM08 case (Gen III): the generic "consistent across all
//   generation N games" intro text is imprecise, and the per-cell
//   footnote/table detail is what's actually authoritative. Per
//   Bulbapedia "HM" -> "HMs by generation" -> "Generation VI" ->
//   "Kalos" / "Hoenn": "HMs were reduced to five in Kalos like in
//   Generation I. The HMs are the same as Generation V, except HM06 was
//   removed" (x-y: HM01 Cut, HM02 Fly, HM03 Surf, HM04 Strength, HM05
//   Waterfall -- Rock Smash usable outside battle but not an HM); "HMs
//   were increased to seven in Hoenn. Rock Smash and Dive regained
//   their HM status" (omega-ruby-alpha-sapphire: HM01 Cut, HM02 Fly,
//   HM03 Surf, HM04 Strength, HM05 Waterfall, HM06 Rock Smash, HM07
//   Dive). Verified live against PokeAPI /machine: x-y reports exactly
//   100 TM + 5 HM records, omega-ruby-alpha-sapphire exactly 100 TM + 7
//   HM records -- no phantom/extra records for either group (unlike
//   FRLG's HM08 Dive), so no EXCLUDES entry is needed for Generation VI
//   either. The TM94 split is a real, asserted fact (see
//   verify-tms.mjs), not curated away.
// - Generation VII (M12 Stage 1) has no HMs or TRs. Sun/Moon and
//   Ultra Sun/Ultra Moon each expose exactly 100 TMs; Let's Go
//   Pikachu/Let's Go Eevee exposes exactly 60 TMs. These counts were
//   checked against PokeAPI /machine and Bulbapedia's generation VII
//   TM/HM lists. The three files are staged JSON only until activation.
//
// The script throws if a version group's fetched roster (after
// exclusions) doesn't match the expected TM/HM shape, rather than
// silently writing incomplete/incorrect data.
//
// Run with: node scripts/seed-tms.mjs

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, writeOut, handleSeedResult } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "src", "data", "tms");

const CONCURRENCY = 8;

// Version groups this project supports, and the expected TM/HM/TR counts
// for each. TR (Technical Record) is a Gen VIII mechanic -- always 0 here
// through the staged Gen VII groups, but the field exists so a later
// milestone can widen this table without reshaping it.
//
// NOTE: this table is intentionally duplicated in verify-tms.mjs's FILES
// table (rather than imported from here). verify-tms.mjs is meant to be
// an INDEPENDENT check on the seeded output -- a bug in this seeder that
// also corrupted TARGET_GROUPS wouldn't be caught if the verifier trusted
// the same shared constant. Keep the two tables in sync by hand; a
// mismatch between them is a real signal, not duplication to clean up.
const TARGET_GROUPS = {
  "red-blue": { tm: 50, hm: 5, tr: 0 },
  yellow: { tm: 50, hm: 5, tr: 0 },
  "gold-silver": { tm: 50, hm: 7, tr: 0 },
  crystal: { tm: 50, hm: 7, tr: 0 },
  "ruby-sapphire": { tm: 50, hm: 8, tr: 0 },
  emerald: { tm: 50, hm: 8, tr: 0 },
  "firered-leafgreen": { tm: 50, hm: 7, tr: 0 },
  "diamond-pearl": { tm: 92, hm: 8, tr: 0 },
  platinum: { tm: 92, hm: 8, tr: 0 },
  "heartgold-soulsilver": { tm: 92, hm: 8, tr: 0 },
  "black-white": { tm: 95, hm: 6, tr: 0 },
  "black-2-white-2": { tm: 95, hm: 6, tr: 0 },
  "x-y": { tm: 100, hm: 5, tr: 0 },
  "omega-ruby-alpha-sapphire": { tm: 100, hm: 7, tr: 0 },
  "sun-moon": { tm: 100, hm: 0, tr: 0 },
  "ultra-sun-ultra-moon": { tm: 100, hm: 0, tr: 0 },
  "lets-go-pikachu-lets-go-eevee": { tm: 60, hm: 0, tr: 0 },
  "sword-shield": { tm: 100, hm: 0, tr: 100 }
};

// Curated exclusions: machines PokeAPI reports for a version group that
// are not actually obtainable in those games. See the header comment
// for the FRLG HM08 Dive rationale (Bulbapedia "List of TMs and HMs
// (Generation III)").
const EXCLUDES = {
  "firered-leafgreen": ["hm08"]
};

// Curated supplements: machines Bulbapedia documents as obtainable in a
// version group that PokeAPI's raw /machine data is missing (the mirror
// image of EXCLUDES above). Escape hatch only -- empty today. Not needed
// for Generation V: PokeAPI's black-white/black-2-white-2 machine data
// matched Bulbapedia's 95 TM + 6 HM roster exactly (see the header
// comment), so no version group has ever needed this. Shape, if used:
// { [group]: [{ machine: "tm95", number: 95, kind: "tm", move: "snarl" }] }.
const SUPPLEMENTS = {};

async function fetchJson(url, cacheKey) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, `${cacheKey}.json`);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  if (DRY_RUN) {
    throw new DryRunNetworkNeeded(url);
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`fetch ${url} -> HTTP ${res.status}`);
  }
  const json = await res.json();
  writeFileSync(cachePath, JSON.stringify(json));
  return json;
}

async function fetchAllMachineIds() {
  // A hardcoded limit (this used to be `?limit=2000`) silently truncates
  // once PokeAPI's total machine count exceeds it -- live-verified
  // 2026-09-12 that it already had (count 2372, not 2000): the previous
  // fixed limit was UNDER-fetching by 372 records (all Gen IX/Scarlet-
  // Violet/DLC/Legends: Z-A machines, which happen to not matter to any
  // version group this project targets today, but a silent truncation
  // bug is a silent truncation bug regardless of whether today's blast
  // radius happens to be zero). Fixed by reading the real `count` from a
  // cheap `?limit=1` request first, then requesting exactly that many.
  const countProbe = await fetchJson("https://pokeapi.co/api/v2/machine?limit=1", "machine-count");
  const count = countProbe.count;
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`PokeAPI /machine?limit=1 returned an unusable count: ${JSON.stringify(count)}`);
  }
  const list = await fetchJson(`https://pokeapi.co/api/v2/machine?limit=${count}`, "machine-list");
  if (list.results.length !== count) {
    throw new Error(`PokeAPI /machine?limit=${count} returned ${list.results.length} results, expected exactly ${count}`);
  }
  return list.results.map((r) => {
    const parts = r.url.split("/").filter(Boolean);
    return parts[parts.length - 1];
  });
}

async function fetchAll(ids) {
  const results = new Array(ids.length);
  let next = 0;
  async function worker() {
    while (next < ids.length) {
      const i = next++;
      results[i] = await fetchJson(`https://pokeapi.co/api/v2/machine/${ids[i]}`, `machine-${ids[i]}`);
    }
  }
  const workers = Array.from({ length: Math.min(CONCURRENCY, ids.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function parseItem(itemName) {
  // "tr##" (Technical Record, Gen VIII) is dormant today -- no TR games
  // are seeded yet -- but the parsing branch is real so a later
  // milestone can widen TARGET_GROUPS without touching this function.
  const match = /^(tm|hm|tr)(\d+)$/.exec(itemName);
  if (!match) {
    throw new Error(`unrecognized machine item name "${itemName}"`);
  }
  return { kind: match[1], number: parseInt(match[2], 10) };
}

// ---------------------------------------------------------------------
// Bulbapedia-sourced branch: version groups PokeAPI's /machine has no
// (usable) records for.
//
// M14-c (Brilliant Diamond/Shining Pearl): live-verified 2026-09-12 that
// PokeAPI's raw /machine data for version_group "brilliant-diamond-
// shining-pearl" is NOT absent, but is a stray, incomplete, and
// misleadingly-labeled 17-record fragment -- 9 "tm##" records (TM10,
// TM21, TM27, TM43, TM49, TM62, TM63, TM78, TM83) plus 8 "hm01".."hm08"
// records reusing Diamond/Pearl's HM item ids. Cross-referencing
// Bulbapedia's "TM" page (below) explains exactly why: those are the
// ONLY 9 TM slots in BDSP that teach a different move than Diamond/Pearl
// did, and BDSP's TM93-TM100 (which do NOT exist in PokeAPI's own "tm"
// numbering scheme at all) are Diamond/Pearl's HM01-HM08 moves renumbered
// as TMs -- PokeAPI's data was evidently never updated to relabel those 8
// records from "hm0N" to "tm9N+92", and it has no records at all for the
// 83 TM slots that stayed the same as Diamond/Pearl. This fragment is
// therefore useless as a roster source on its own (it's neither the full
// 100-slot roster nor internally consistent with "BDSP has zero HMs"),
// and is NOT used below -- BDSP is seeded entirely from Bulbapedia
// instead, per the plan.
//
// Derivation, from Bulbapedia "TM" page, section "Brilliant Diamond and
// Shining Pearl" (discovered via `action=parse&page=TM&prop=sections`
// rather than a hardcoded section index -- it was 15 on 2026-09-12, but
// Bulbapedia's page structure is not guaranteed to keep that index
// stable): "TMs stayed the same as in Diamond and Pearl, except [TM10,
// TM21, TM27, TM43, TM49, TM62, TM63, TM78, and TM83] ... The eight HMs
// from Diamond and Pearl are now TM93 through TM100, in the same order."
// That prose names WHICH slots differ but not what they changed TO, so
// this script fetches each of those 17 affected TM numbers' own
// Bulbapedia item page (e.g. "TM010") and parses the move name from that
// page's own "Generation VIII" section's Brilliant Diamond/Shining Pearl
// {{TMtable/header|MoveName|Type}} row -- a second, independent
// Bulbapedia source per changed slot, not a re-read of the same section.
// The 83 unchanged TM slots (TM01-92 minus the 9 above) are taken
// directly from the already-seeded, already-gated diamond-pearl.json
// (Generation IV's own TM list, which Bulbapedia's "List_of_TMs"
// Generation IV section documents as "consistent across all Generation 4
// games" and which this project's own verify-tms.mjs hard-asserts).
//
// Every one of these 17 values was cross-checked live against a second,
// fully independent source -- pokemondb.net/brilliant-diamond-shining-
// pearl/tms's 100-row table -- with zero disagreements (see
// docs/DATA-SOURCES.md and scripts/verify-tms.mjs's pokemondb diff
// check).
const BULBAPEDIA_API = "https://bulbapedia.bulbagarden.net/w/api.php";
const BULBAPEDIA_USER_AGENT = "PokedexProject/1.0 (definitive-dex data seeder; contact: s0ckzz@gmail.com)";

// TM slots BDSP changes relative to Diamond/Pearl (per the TM page prose
// above) -- fetched individually below to discover WHAT they changed to.
const BDSP_CHANGED_TM_NUMBERS = [10, 21, 27, 43, 49, 62, 63, 78, 83];
// Diamond/Pearl's HM01-08 become BDSP's TM93-100, "in the same order"
// (per the same prose) -- fetched individually below as an independent
// check on that claim (rather than trusting the prose's ordering alone).
const BDSP_FORMER_HM_TM_NUMBERS = [93, 94, 95, 96, 97, 98, 99, 100];

async function fetchBulbapediaJson(params, cacheKey) {
  const url = `${BULBAPEDIA_API}?${new URLSearchParams({ format: "json", ...params }).toString()}`;
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, `${cacheKey}.json`);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  if (DRY_RUN) {
    throw new DryRunNetworkNeeded(url);
  }
  const res = await fetch(url, { headers: { "User-Agent": BULBAPEDIA_USER_AGENT } });
  if (!res.ok) {
    throw new Error(`fetch ${url} -> HTTP ${res.status}`);
  }
  const json = await res.json();
  writeFileSync(cachePath, JSON.stringify(json));
  return json;
}

// Discovers the BDSP section's index on Bulbapedia's "TM" page rather
// than hardcoding it (it was 15 on 2026-09-12, but is not pinned).
async function discoverBdspSectionIndex() {
  const data = await fetchBulbapediaJson({ action: "parse", page: "TM", prop: "sections" }, "bulbapedia-tm-sections");
  const section = data.parse.sections.find((s) => s.line === "Brilliant Diamond and Shining Pearl");
  if (!section) {
    throw new Error('Bulbapedia "TM" page has no "Brilliant Diamond and Shining Pearl" section anymore');
  }
  return section.index;
}

// Parses the move name a given Bulbapedia TM item page (e.g. "TM010")
// documents for BDSP, from that page's Generation VIII section's
// Brilliant Diamond/Shining Pearl {{TMtable/header|MoveName|Type}} row.
// A plain Bulbapedia move name is Title Case with only letters, digits,
// spaces, apostrophes ('/'), periods, or hyphens (e.g. "Dazzling Gleam",
// "Nasty Plot", "King's Shield"). If the captured text contains anything
// else -- most importantly template syntax like "{{m|Work Up}}" (a move
// LINK template, which the plain "In [[Pokémon Brilliant Diamond and
// Shining Pearl]], TMs..." row never uses, but a differently-formatted
// row elsewhere on the page might) -- that's a sign the anchor matched
// the wrong spot on the page, and this must throw rather than slugify
// mangled template syntax into a wrong-looking-but-plausible move name.
const PLAIN_MOVE_NAME_RE = /^[A-Za-z0-9 '’.-]+$/;

async function fetchBdspTmMoveFromItemPage(tmNumber) {
  const page = `TM${String(tmNumber).padStart(3, "0")}`;
  const data = await fetchBulbapediaJson(
    { action: "parse", page, prop: "wikitext" },
    `bulbapedia-${page}`
  );
  const wikitext = data.parse.wikitext["*"];
  // Anchor on the exact prose sentence that immediately precedes BDSP's
  // own {{TMtable/header|...}} row (e.g. "In [[Pokémon Brilliant Diamond
  // and Shining Pearl]], TMs can only be used once.") rather than the
  // looser substring "Brilliant Diamond" -- that looser anchor could
  // match an earlier, unrelated mention of the game name on the same
  // page (e.g. a cross-reference in a different generation's section)
  // and then parse the WRONG {{TMtable/header|...}} row.
  const ANCHOR = "In [[Pokémon Brilliant Diamond and Shining Pearl]]";
  const bdspIdx = wikitext.indexOf(ANCHOR);
  if (bdspIdx === -1) {
    throw new Error(`Bulbapedia "${page}" page has no "${ANCHOR}" anchor`);
  }
  const segment = wikitext.slice(bdspIdx, bdspIdx + 500);
  const match = /\{\{TMtable\/header\|([^|}]+)\|/.exec(segment);
  if (!match) {
    throw new Error(`could not parse BDSP move name from Bulbapedia "${page}" page`);
  }
  const rawName = match[1].trim();
  if (!PLAIN_MOVE_NAME_RE.test(rawName)) {
    throw new Error(
      `Bulbapedia "${page}" page's BDSP TMtable/header captured "${rawName}", which isn't a plain move name (contains template syntax or unexpected characters) -- the anchor likely matched the wrong row; investigate before seeding`
    );
  }
  // Normalize the validated Title Case name to a PokeAPI move slug
  // (lowercase, hyphen-separated, apostrophes/periods dropped).
  return rawName
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function seedBrilliantDiamondShiningPearl() {
  const sectionIndex = await discoverBdspSectionIndex();
  console.log(`Bulbapedia "TM" page "Brilliant Diamond and Shining Pearl" section index: ${sectionIndex}`);
  const sectionData = await fetchBulbapediaJson(
    { action: "parse", page: "TM", section: String(sectionIndex), prop: "wikitext" },
    "bulbapedia-tm-bdsp-wikitext"
  );
  const wikitext = sectionData.parse.wikitext["*"];
  // Live-verified 2026-09-12: this section's actual wording is "The
  // eight HMs from Diamond and Pearl are now TM93 through TM100, in the
  // same order" -- not the plan's paraphrase ("HMs have been removed;
  // the Pokétch has a new Hidden Moves app", which describes the BDSP
  // game more broadly, not this specific TM-page section). Either
  // phrasing establishes zero HMs; this checks for the phrasing this
  // section actually contains, so a real drift (Bulbapedia rewording the
  // section entirely) still fails loudly instead of silently.
  if (!/now TM93 through TM100/i.test(wikitext)) {
    throw new Error(
      'Bulbapedia "TM" page BDSP section no longer contains "now TM93 through TM100" -- re-derive BDSP_FORMER_HM_TM_NUMBERS and this check'
    );
  }
  for (const n of BDSP_CHANGED_TM_NUMBERS) {
    if (!wikitext.includes(`[[TM${n}]]`)) {
      throw new Error(`Bulbapedia "TM" page BDSP section no longer lists TM${n} as a changed slot -- re-derive BDSP_CHANGED_TM_NUMBERS`);
    }
  }

  // Baseline: Diamond/Pearl's own TM01-92 (already seeded + gated).
  const dpPath = join(OUT_DIR, "diamond-pearl.json");
  if (!existsSync(dpPath)) {
    throw new Error("src/data/tms/diamond-pearl.json must exist before seeding BDSP (BDSP's baseline is Diamond/Pearl's TM list)");
  }
  const dp = JSON.parse(readFileSync(dpPath, "utf8"));
  const dpTms = dp.filter((e) => e.kind === "tm").sort((a, b) => a.number - b.number);
  if (dpTms.length !== 92) {
    throw new Error(`diamond-pearl.json: expected 92 TMs as BDSP's baseline, found ${dpTms.length}`);
  }

  const changedMoves = new Map();
  for (const n of BDSP_CHANGED_TM_NUMBERS) {
    changedMoves.set(n, await fetchBdspTmMoveFromItemPage(n));
  }
  const formerHmMoves = [];
  for (const n of BDSP_FORMER_HM_TM_NUMBERS) {
    formerHmMoves.push(await fetchBdspTmMoveFromItemPage(n));
  }

  // Independent check on "in the same order": Diamond/Pearl's own
  // HM01-08 list, compared to what each individual TM093-TM100 Bulbapedia
  // page reported.
  const dpHms = dp.filter((e) => e.kind === "hm").sort((a, b) => a.number - b.number);
  if (dpHms.length !== 8) {
    throw new Error(`diamond-pearl.json: expected 8 HMs to derive BDSP TM93-100 from, found ${dpHms.length}`);
  }
  const dpHmMoves = dpHms.map((e) => e.move);
  if (JSON.stringify(dpHmMoves) !== JSON.stringify(formerHmMoves)) {
    throw new Error(
      `BDSP TM93-100 (${JSON.stringify(formerHmMoves)}) does not match Diamond/Pearl's HM01-08 in order (${JSON.stringify(dpHmMoves)}) -- Bulbapedia's "in the same order" claim did not hold; investigate before seeding`
    );
  }

  const entries = [];
  for (const tm of dpTms) {
    const move = changedMoves.get(tm.number) ?? tm.move;
    entries.push({ machine: `tm${String(tm.number).padStart(2, "0")}`, number: tm.number, kind: "tm", move });
  }
  formerHmMoves.forEach((move, i) => {
    const number = 93 + i;
    entries.push({ machine: `tm${number}`, number, kind: "tm", move });
  });

  if (entries.length !== 100) {
    throw new Error(`brilliant-diamond-shining-pearl: expected 100 TMs, built ${entries.length}`);
  }

  return entries;
}

// ---------------------------------------------------------------------
// M15-A3 (Scarlet/Violet, post-Indigo-Disk): unlike every prior version
// group above, PokeAPI's /machine data for Scarlet/Violet is split
// across THREE version groups -- "scarlet-violet" (the base game,
// re-fetched from a live PokeAPI that has already absorbed both DLC
// waves: 229 records, TM01-TM229, live-verified 2026-09-12), plus two
// DLC "re-record" version groups that duplicate a subset of those same
// {item, move} triples under their own version_group name:
// "the-teal-mask" (35 records, TM67-TM69 and TM132/TM170/TM172-TM201)
// and "the-indigo-disk" (133 records, scattered TM02-TM229). There is
// no single-version-group shortcut the way every earlier generation had
// -- the roster is built as a union over all three, keyed by TM slot,
// asserting each slot's move agrees across every version group that
// carries a record for it (if PokeAPI itself disagreed across the three,
// Bulbapedia would adjudicate and the disagreement would be recorded
// here -- live-verified 2026-09-12 that this never happens: the three
// groups agree on all 229 overlapping slots, so no adjudication was
// needed).
//
// Cross-checked against two independent second/third sources during
// seeding, both matching PokeAPI's union on all 229 slots with zero
// mismatches (see scripts/verify-tms.mjs's live diff checks, which
// re-run this comparison on every `npm run verify:tms` / `verify:all`
// rather than trusting a one-time seed-time check):
//   - Bulbapedia "List of TMs in Pokémon Scarlet and Violet"
//     ({{Tmlist/loc9|NNN|Move|Type|...}} rows, fetched via the MediaWiki
//     API, 229 rows, TM001 Take Down .. TM229 Upper Hand, TM171 Tera
//     Blast). This page's Location column carries per-row
//     {{sup/9|TM}}/{{sup/9|ID}}/{{sup/9|S}}/{{sup/9|V}} footnote tags --
//     M15-A3 review (F2) corrected an earlier draft of this comment that
//     claimed these were plain location-provenance markers unrelated to
//     DLC: Bulbapedia's own Template:Sup/9 (fetched live) expands TM ->
//     "[[The Teal Mask]]" and ID -> "[[The Indigo Disk]]", i.e. these ARE
//     DLC-location markers. Live-verified 2026-09-13: the page's 133
//     ID-tagged rows are SET-IDENTICAL to PokeAPI's 133 the-indigo-disk
//     slots, and PokeAPI's 35 the-teal-mask slots are a strict subset of
//     the page's 140 TM-tagged rows (every teal-mask slot is TM-tagged,
//     but 105 additional slots are ALSO TM-tagged despite not being
//     among PokeAPI's 35 -- i.e. this tag marks "obtainable in [DLC]",
//     not "debuted in [DLC]", so it can't be read as a simple new/carried-
//     over split on its own). Deriving a clean per-slot debut-DLC
//     classification from this is plausible (both this page and PokeAPI's
//     three-version-group split carry the raw material) but was not done
//     here -- deliberately DEFERRED, not "no source states it": a future
//     milestone can add a `dlc`/obtainability field once that derivation
//     is worked out and cross-checked, rather than rushing it into this
//     one. This roster does NOT carry a `dlc` field today.
//   - pokemondb.net/scarlet-violet/tms (229-row HTML table, same
//     TM001/TM171/TM229 spot-checks).
//
// The move-name-to-slug crosswalk needs no normalization step here
// (unlike BDSP's Bulbapedia-move-name-to-slug path): PokeAPI's own
// /machine records already carry the PokeAPI move slug directly.
const SV_VERSION_GROUPS = ["scarlet-violet", "the-teal-mask", "the-indigo-disk"];
const SV_EXPECTED_COUNT = 229;

function seedScarletViolet(machines) {
  const bySlot = new Map();
  for (const machine of machines) {
    const vg = machine.version_group.name;
    if (!SV_VERSION_GROUPS.includes(vg)) continue;
    const item = machine.item.name;
    if (!bySlot.has(item)) bySlot.set(item, new Map());
    bySlot.get(item).set(vg, machine.move.name);
  }

  const disagreements = [];
  const entries = [];
  for (const [item, byVgMove] of bySlot) {
    const moves = new Set(byVgMove.values());
    if (moves.size > 1) {
      disagreements.push({ item, byVgMove: Object.fromEntries(byVgMove) });
      continue;
    }
    const { kind, number } = parseItem(item);
    if (kind !== "tm") {
      throw new Error(`scarlet-violet: unexpected non-TM machine "${item}" among the three version groups`);
    }
    entries.push({ machine: item, number, kind, move: [...moves][0] });
  }

  if (disagreements.length > 0) {
    // Per the project's source hierarchy, Bulbapedia would adjudicate a
    // genuine PokeAPI-internal disagreement -- none exists as of
    // 2026-09-12 (see header comment), so this throws loudly rather than
    // silently picking a side; a future PokeAPI data change reintroducing
    // a split here needs a human to re-derive the Bulbapedia-adjudicated
    // value and record it, the same way the FRLG HM08 / TM94 / BDSP cases
    // above were each individually curated.
    throw new Error(
      `scarlet-violet: ${disagreements.length} TM slot(s) disagree across scarlet-violet/the-teal-mask/the-indigo-disk -- Bulbapedia must adjudicate before seeding: ${JSON.stringify(disagreements)}`
    );
  }

  entries.sort((a, b) => a.number - b.number);
  if (entries.length !== SV_EXPECTED_COUNT) {
    throw new Error(`scarlet-violet: expected ${SV_EXPECTED_COUNT} TMs (union of all three version groups), built ${entries.length}`);
  }
  const numbers = new Set(entries.map((e) => e.number));
  for (let n = 1; n <= SV_EXPECTED_COUNT; n++) {
    if (!numbers.has(n)) throw new Error(`scarlet-violet: missing TM${n} from the union`);
  }
  return entries;
}

// ---------------------------------------------------------------------
// M15-B2 (Legends: Z-A): unlike scarlet-violet's three-version-group
// OVERLAPPING union above, Z-A's roster is a union of exactly two
// DISJOINT version groups -- live-verified 2026-09-13 by probing
// /machine/{id} across the id range: "legends-za" holds machine ids
// 2213-2319 (tm01-tm107, 107 records) and "mega-dimension" (the Mega
// Dimension DLC, live only as its own PokeAPI version group -- not a
// separate game, see src/lib/tms.ts) holds ids 2320-2372 (tm108-tm160,
// 53 records). No TM slot appears in both groups, so the "assert no
// slot disagreement" check below is expected to never fire for this
// group (unlike scarlet-violet, where it's a live possibility) -- kept
// anyway as a structural guarantee rather than assuming the split stays
// clean forever.
//
// Machine labels are used verbatim as PokeAPI returns them (tm01..tm160,
// width matching PokeAPI's own zero-padding -- 2-digit throughout, per
// scripts/verify-tms.mjs's "labels are widths as PokeAPI stores them,
// not a display convention" precedent for scarlet-violet).
//
// Cross-checked against Bulbapedia's "List of TMs in Pokémon Legends:
// Z-A" (160 {{Tmlist/locZA|NNN|Move|Type|Category|Power|Cooldown|
// Wind-up|Location|Price?}} rows) for full slot->move equality, and
// against src/data/moves/legends-za.json (M15-B2's move dataset, same
// milestone) for Power/Cooldown/Wind-up agreement -- see
// scripts/verify-tms.mjs's live diff checks, which is also where the
// documented TM108 Comet Punch cell-shift disagreement (this page's
// Cooldown/Wind-up columns hold the move list's Duration/Cooldown
// values instead, per the M15-B0 spike) is recorded as an adjudicated
// exception (the move dataset is authoritative).
const ZA_VERSION_GROUPS = ["legends-za", "mega-dimension"];
const ZA_EXPECTED_COUNT = 160;

function seedLegendsZa(machines) {
  const bySlot = new Map();
  for (const machine of machines) {
    const vg = machine.version_group.name;
    if (!ZA_VERSION_GROUPS.includes(vg)) continue;
    const item = machine.item.name;
    if (!bySlot.has(item)) bySlot.set(item, new Map());
    bySlot.get(item).set(vg, machine.move.name);
  }

  const disagreements = [];
  const entries = [];
  for (const [item, byVgMove] of bySlot) {
    const moves = new Set(byVgMove.values());
    if (moves.size > 1) {
      disagreements.push({ item, byVgMove: Object.fromEntries(byVgMove) });
      continue;
    }
    const { kind, number } = parseItem(item);
    if (kind !== "tm") {
      throw new Error(`legends-za: unexpected non-TM machine "${item}" among legends-za/mega-dimension`);
    }
    // M15-B2 review (F3): tag each entry with the PokeAPI version group
    // it actually came from, so tm108-tm160 (exclusively sourced from
    // "mega-dimension") carry `dlc: "mega-dimension"` -- a slot can only
    // ever have one source vg here (the disagreement branch above throws
    // before reaching this line otherwise), so `[...byVgMove.keys()][0]`
    // is unambiguous.
    const vg = [...byVgMove.keys()][0];
    const entry = { machine: item, number, kind, move: [...moves][0] };
    if (vg === "mega-dimension") entry.dlc = "mega-dimension";
    entries.push(entry);
  }

  if (disagreements.length > 0) {
    throw new Error(
      `legends-za: ${disagreements.length} TM slot(s) disagree across legends-za/mega-dimension -- Bulbapedia must adjudicate before seeding: ${JSON.stringify(disagreements)}`
    );
  }

  entries.sort((a, b) => a.number - b.number);
  if (entries.length !== ZA_EXPECTED_COUNT) {
    throw new Error(`legends-za: expected ${ZA_EXPECTED_COUNT} TMs (union of legends-za + mega-dimension), built ${entries.length}`);
  }
  const numbers = new Set(entries.map((e) => e.number));
  for (let n = 1; n <= ZA_EXPECTED_COUNT; n++) {
    if (!numbers.has(n)) throw new Error(`legends-za: missing TM${n} from the union`);
  }
  return entries;
}

async function main() {
  const ids = await fetchAllMachineIds();
  console.log(`Fetching ${ids.length} machines from PokeAPI (cache: ${CACHE_DIR}) ...`);
  const machines = await fetchAll(ids);
  console.log("Fetch complete.");

  const byGroup = new Map(Object.keys(TARGET_GROUPS).map((g) => [g, []]));

  for (const machine of machines) {
    const vg = machine.version_group.name;
    if (!byGroup.has(vg)) continue;
    const { kind, number } = parseItem(machine.item.name);
    byGroup.get(vg).push({
      machine: machine.item.name.toLowerCase(),
      number,
      kind,
      move: machine.move.name
    });
  }

  mkdirSync(OUT_DIR, { recursive: true });

  const KIND_ORDER = { tm: 0, tr: 1, hm: 2 };

  for (const [group, expectedCounts] of Object.entries(TARGET_GROUPS)) {
    const rawEntries = byGroup.get(group);
    if (!rawEntries || rawEntries.length === 0) {
      throw new Error(`no machines found for version group "${group}"`);
    }

    const excluded = new Set(EXCLUDES[group] ?? []);
    const entries = rawEntries.filter((e) => !excluded.has(e.machine)).concat(SUPPLEMENTS[group] ?? []);

    entries.sort((a, b) => {
      if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
      return a.number - b.number;
    });

    const tmCount = entries.filter((e) => e.kind === "tm").length;
    const hmCount = entries.filter((e) => e.kind === "hm").length;
    const trCount = entries.filter((e) => e.kind === "tr").length;
    if (tmCount !== expectedCounts.tm) {
      throw new Error(`${group}: expected ${expectedCounts.tm} TMs, found ${tmCount}`);
    }
    if (hmCount !== expectedCounts.hm) {
      throw new Error(`${group}: expected ${expectedCounts.hm} HMs, found ${hmCount}`);
    }
    if (trCount !== expectedCounts.tr) {
      throw new Error(`${group}: expected ${expectedCounts.tr} TRs, found ${trCount}`);
    }

    writeOut(join(OUT_DIR, `${group}.json`), JSON.stringify(entries), DRY_RUN);
    console.log(`${group}.json: ${tmCount} TMs, ${hmCount} HMs, ${trCount} TRs`);
  }

  // Brilliant Diamond/Shining Pearl: Bulbapedia-sourced, not PokeAPI --
  // see seedBrilliantDiamondShiningPearl()'s header comment for why.
  const bdspEntries = await seedBrilliantDiamondShiningPearl();
  const bdspTmCount = bdspEntries.filter((e) => e.kind === "tm").length;
  const bdspHmCount = bdspEntries.filter((e) => e.kind === "hm").length;
  const bdspTrCount = bdspEntries.filter((e) => e.kind === "tr").length;
  if (bdspTmCount !== 100 || bdspHmCount !== 0 || bdspTrCount !== 0) {
    throw new Error(
      `brilliant-diamond-shining-pearl: expected 100 TMs, 0 HMs, 0 TRs, got ${bdspTmCount} TMs, ${bdspHmCount} HMs, ${bdspTrCount} TRs`
    );
  }
  writeOut(join(OUT_DIR, "brilliant-diamond-shining-pearl.json"), JSON.stringify(bdspEntries), DRY_RUN);
  console.log(`brilliant-diamond-shining-pearl.json: ${bdspTmCount} TMs, ${bdspHmCount} HMs, ${bdspTrCount} TRs`);

  // Scarlet/Violet (M15-A3): PokeAPI-sourced, unioned across three
  // version groups -- see seedScarletViolet()'s header comment.
  const svEntries = seedScarletViolet(machines);
  writeOut(join(OUT_DIR, "scarlet-violet.json"), JSON.stringify(svEntries), DRY_RUN);
  console.log(`scarlet-violet.json: ${svEntries.length} TMs, 0 HMs, 0 TRs (union of scarlet-violet/the-teal-mask/the-indigo-disk)`);

  // Legends: Z-A (M15-B2): PokeAPI-sourced, unioned across two disjoint
  // version groups -- see seedLegendsZa()'s header comment.
  const zaEntries = seedLegendsZa(machines);
  writeOut(join(OUT_DIR, "legends-za.json"), JSON.stringify(zaEntries), DRY_RUN);
  console.log(`legends-za.json: ${zaEntries.length} TMs, 0 HMs, 0 TRs (union of legends-za + mega-dimension)`);

  console.log("\nSeed complete.");
}

main().catch((err) => {
  handleSeedResult(err, DRY_RUN);
});
