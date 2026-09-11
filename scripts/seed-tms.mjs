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
  const list = await fetchJson("https://pokeapi.co/api/v2/machine?limit=2000", "machine-list");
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

  console.log("\nSeed complete.");
}

main().catch((err) => {
  handleSeedResult(err, DRY_RUN);
});
