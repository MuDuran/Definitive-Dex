// QA gate for src/lib/games.ts's per-game `capabilities` shape
// (GameCapabilities / DEFAULT_CAPS), introduced in Milestone 8 step A.
//
// Fully offline: no network calls anywhere in this script. Reads
// src/lib/games.ts as plain text and parses it structurally -- each game
// object inside the GAMES array, and the DEFAULT_CAPS object, are
// extracted via brace-matching (never eval/import the TS), the same
// brace-walking technique used elsewhere in this scripts/ layer for
// parsing Showdown's TS data files (see seed-gen-data.mjs's/
// verify-moves.mjs's parseEntries()). This is deliberately more robust
// than a fixed-width text window around a regex match: it can't be
// fooled by an entry that happens to be longer/shorter than the window,
// and it resolves each game's ACTUAL capabilities value (DEFAULT_CAPS or
// a bespoke inline object) rather than assuming DEFAULT_CAPS from a
// curated table.
//
// Checks:
//   1. Every game object extracted from GAMES has a `capabilities` key.
//   2. DEFAULT_CAPS has exactly the 5 expected fields with the expected
//      values (hasAbilities/hasTms/hasHeldItems/hasHms: true, hasTrs:
//      false) -- and NO additional fields (exhaustiveness check).
//   3. Cross-check: for every game whose PARSED capabilities.hasTms is
//      true, a TM data file exists at src/data/tms/<versionGroupName>.json;
//      for any game whose PARSED capabilities.hasTms is false, that file
//      must NOT exist. Reuses the readdirSync-based file-listing approach
//      verify-tms.mjs uses. This reads hasTms from the parsed per-game
//      value (DEFAULT_CAPS or an inline object, resolved), not from a
//      hardcoded table -- a game with a bespoke capabilities object would
//      be checked correctly here.
//   4. gameHasAbilities()'s `gen >= 3` guard (abilities didn't exist
//      before Gen III) is still present in the source alongside the
//      capabilities.hasAbilities check, so a later edit can't silently
//      drop the guard while leaving capabilities.hasAbilities as the
//      sole gate.
//
// Run with: node scripts/verify-capabilities.mjs

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const GAMES_TS_PATH = join(__dirname, "..", "src", "lib", "games.ts");
const TMS_DIR = join(__dirname, "..", "src", "data", "tms");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";
// This gate makes no network calls at all -- OFFLINE is accepted (so
// `npm run verify:offline` can pass --offline to every gate uniformly)
// but has no effect here.
void OFFLINE;

let failures = 0;
const report = [];

function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

const gamesSource = readFileSync(GAMES_TS_PATH, "utf8");

// ---------------------------------------------------------------------
// Brace-matching helpers (never eval/import the TS source).
// ---------------------------------------------------------------------

// Returns the index of the character that closes the bracket opened at
// `openIdx` (text[openIdx] must be `open`), tracking nesting depth.
function findMatchingBracket(text, openIdx, open, close) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === open) depth++;
    else if (text[i] === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  throw new Error(`unbalanced ${open}${close} starting at index ${openIdx}`);
}

// Scans `body` and returns the text of every top-level `{ ... }` object
// (brace-matched, so nested objects inside -- e.g. an inline capabilities
// object -- don't confuse the split).
function extractTopLevelObjects(body) {
  const objs = [];
  let i = 0;
  while (i < body.length) {
    if (body[i] === "{") {
      const start = i;
      const end = findMatchingBracket(body, i, "{", "}");
      objs.push(body.slice(start, end + 1));
      i = end + 1;
    } else {
      i++;
    }
  }
  return objs;
}

// Extracts all top-level `key: true` / `key: false` pairs from a `{...}`
// object's inner text into a plain object. Used for both DEFAULT_CAPS and
// any inline capabilities object -- both have the same flat boolean shape.
function parseBooleanFields(objText) {
  const inner = objText.slice(1, -1); // strip outer { }
  const fields = {};
  for (const m of inner.matchAll(/\b([a-zA-Z0-9_]+):\s*(true|false)\b/g)) {
    fields[m[1]] = m[2] === "true";
  }
  return fields;
}

function extractString(objText, key) {
  const m = new RegExp(`\\b${key}:\\s*"([^"]*)"`).exec(objText);
  return m ? m[1] : undefined;
}

function extractNumber(objText, key) {
  const m = new RegExp(`\\b${key}:\\s*(-?\\d+)\\b`).exec(objText);
  return m ? Number(m[1]) : undefined;
}

// ---------------------------------------------------------------------
// Parse DEFAULT_CAPS.
// ---------------------------------------------------------------------

const defaultCapsDeclMatch = /const DEFAULT_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("DEFAULT_CAPS declaration found in src/lib/games.ts", !!defaultCapsDeclMatch);

let defaultCapsFields = {};
if (defaultCapsDeclMatch) {
  const openIdx = defaultCapsDeclMatch.index + defaultCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  const defaultCapsText = gamesSource.slice(openIdx, closeIdx + 1);
  defaultCapsFields = parseBooleanFields(defaultCapsText);
}

const EXPECTED_DEFAULT_CAPS = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: true,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_DEFAULT_CAPS)) {
  check(`DEFAULT_CAPS.${field} === ${expected}`, defaultCapsFields[field] === expected, `got ${defaultCapsFields[field]}`);
}

// Exhaustiveness: DEFAULT_CAPS must have EXACTLY the 5 expected keys --
// no additions (a new capability field added to DEFAULT_CAPS without
// this gate being taught about it should fail loudly, not pass silently).
const defaultCapsKeys = Object.keys(defaultCapsFields).sort();
const expectedKeys = Object.keys(EXPECTED_DEFAULT_CAPS).sort();
check(
  "DEFAULT_CAPS has exactly the 5 expected keys (no additions)",
  JSON.stringify(defaultCapsKeys) === JSON.stringify(expectedKeys),
  `got [${defaultCapsKeys.join(", ")}], expected [${expectedKeys.join(", ")}]`
);

// ---------------------------------------------------------------------
// Parse the GAMES array: brace-match each top-level game object, then
// extract id / gen / versionGroupName / capabilities from each.
// ---------------------------------------------------------------------

const gamesArrayDeclMatch = /export const GAMES: Game\[\] = (\[)/.exec(gamesSource);
check("GAMES array declaration found in src/lib/games.ts", !!gamesArrayDeclMatch);

let parsedGames = [];
if (gamesArrayDeclMatch) {
  const arrayOpenIdx = gamesArrayDeclMatch.index + gamesArrayDeclMatch[0].length - 1;
  const arrayCloseIdx = findMatchingBracket(gamesSource, arrayOpenIdx, "[", "]");
  const arrayBody = gamesSource.slice(arrayOpenIdx + 1, arrayCloseIdx);
  const gameObjectTexts = extractTopLevelObjects(arrayBody);

  check("GAMES array contains at least one game entry", gameObjectTexts.length > 0);

  parsedGames = gameObjectTexts.map((text) => {
    const id = extractString(text, "id");
    const gen = extractNumber(text, "gen");
    const versionGroupName = extractString(text, "versionGroupName");

    const capMatch = /\bcapabilities:\s*(DEFAULT_CAPS|\{)/.exec(text);
    let capabilities;
    let capabilitiesRaw;
    if (capMatch) {
      if (capMatch[1] === "DEFAULT_CAPS") {
        capabilitiesRaw = "DEFAULT_CAPS";
        capabilities = defaultCapsFields;
      } else {
        capabilitiesRaw = "inline";
        const openIdx = capMatch.index + capMatch[0].length - 1;
        const closeIdx = findMatchingBracket(text, openIdx, "{", "}");
        capabilities = parseBooleanFields(text.slice(openIdx, closeIdx + 1));
      }
    }

    return { id, gen, versionGroupName, capabilities, capabilitiesRaw, sourceText: text };
  });
}

// ---------------------------------------------------------------------
// 1. Every parsed game object has a `capabilities` key.
// ---------------------------------------------------------------------

for (const g of parsedGames) {
  check(
    `${g.id ?? "<unknown id>"}: has an id`,
    !!g.id
  );
  check(
    `${g.id ?? "<unknown id>"}: has a capabilities value (DEFAULT_CAPS or inline object)`,
    !!g.capabilities && g.capabilitiesRaw !== undefined,
    g.capabilitiesRaw ?? "none found"
  );
}

// ---------------------------------------------------------------------
// HARD table: the 10 Gen I-III games currently expected in GAMES,
// transcribed by hand (independent source #2 for id/gen/versionGroupName
// -- capabilities themselves are read from the PARSED source, not this
// table, per check 3 below).
// ---------------------------------------------------------------------

const HARD_GAMES = [
  { id: "red", versionGroupName: "red-blue", gen: 1 },
  { id: "blue", versionGroupName: "red-blue", gen: 1 },
  { id: "yellow", versionGroupName: "yellow", gen: 1 },
  { id: "gold", versionGroupName: "gold-silver", gen: 2 },
  { id: "silver", versionGroupName: "gold-silver", gen: 2 },
  { id: "crystal", versionGroupName: "crystal", gen: 2 },
  { id: "ruby-sapphire", versionGroupName: "ruby-sapphire", gen: 3 },
  { id: "emerald", versionGroupName: "emerald", gen: 3 },
  { id: "firered", versionGroupName: "firered-leafgreen", gen: 3 },
  { id: "leafgreen", versionGroupName: "firered-leafgreen", gen: 3 },
  { id: "diamond", versionGroupName: "diamond-pearl", gen: 4 },
  { id: "pearl", versionGroupName: "diamond-pearl", gen: 4 },
  { id: "platinum", versionGroupName: "platinum", gen: 4 },
  { id: "heartgold", versionGroupName: "heartgold-soulsilver", gen: 4 },
  { id: "soulsilver", versionGroupName: "heartgold-soulsilver", gen: 4 },
  { id: "black", versionGroupName: "black-white", gen: 5 },
  { id: "white", versionGroupName: "black-white", gen: 5 },
  { id: "black-2", versionGroupName: "black-2-white-2", gen: 5 },
  { id: "white-2", versionGroupName: "black-2-white-2", gen: 5 },
  { id: "x", versionGroupName: "x-y", gen: 6 },
  { id: "y", versionGroupName: "x-y", gen: 6 },
  { id: "omega-ruby", versionGroupName: "omega-ruby-alpha-sapphire", gen: 6 },
  { id: "alpha-sapphire", versionGroupName: "omega-ruby-alpha-sapphire", gen: 6 }
];

const parsedById = new Map(parsedGames.map((g) => [g.id, g]));

check(
  `GAMES array contains exactly the ${HARD_GAMES.length} expected game ids (update HARD_GAMES when registering games)`,
  parsedGames.length === HARD_GAMES.length &&
    HARD_GAMES.every((h) => parsedById.has(h.id)) &&
    parsedGames.every((g) => HARD_GAMES.some((h) => h.id === g.id)),
  `got [${parsedGames.map((g) => g.id).join(", ")}]`
);

// A game with a bespoke inline capabilities object (rather than
// DEFAULT_CAPS) is expected once LGPE/PLA (M12/M14) register games
// whose capabilities genuinely differ -- so "resolves to DEFAULT_CAPS"
// can't be a blanket assertion over HARD_GAMES forever. Every game
// whose PARSED capabilities is inline must be listed here, and every
// listed id must actually be inline -- checked both directions, same
// shape as the EXPECTED_NO_* allowlists above. Empty today.
const EXPECTED_INLINE_CAPS = [];

for (const h of HARD_GAMES) {
  const g = parsedById.get(h.id);
  if (!check(`games.ts has an entry for id "${h.id}"`, !!g)) continue;
  check(`${h.id}: versionGroupName === "${h.versionGroupName}"`, g.versionGroupName === h.versionGroupName, `got ${g.versionGroupName}`);
  check(`${h.id}: gen === ${h.gen}`, g.gen === h.gen, `got ${g.gen}`);

  const listedInline = EXPECTED_INLINE_CAPS.includes(h.id);
  const expectedRaw = listedInline ? "inline" : "DEFAULT_CAPS";
  check(
    `${h.id}: capabilities resolves to ${expectedRaw} (${listedInline ? "listed" : "not listed"} in EXPECTED_INLINE_CAPS -- update that list when registering a game with bespoke capabilities)`,
    g.capabilitiesRaw === expectedRaw,
    `got ${g.capabilitiesRaw}`
  );
}

for (const id of EXPECTED_INLINE_CAPS) {
  check(`EXPECTED_INLINE_CAPS entry "${id}" exists in GAMES`, parsedById.has(id));
}

// ---------------------------------------------------------------------
// 3. hasTms cross-check against src/data/tms/*.json file existence --
//    using each game's PARSED capabilities.hasTms, not a hardcoded table.
// ---------------------------------------------------------------------

const tmsFileNames = new Set(
  readdirSync(TMS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length))
);

// Group by versionGroupName since paired games (e.g. red/blue) share one
// TM file -- assert consistency (no version group is claimed hasTms:true
// by one game and hasTms:false by its pair) before checking file
// existence per version group.
const vgHasTms = new Map();
const vgConsistencyIssues = [];
for (const g of parsedGames) {
  if (!g.versionGroupName || !g.capabilities) continue;
  const hasTms = g.capabilities.hasTms;
  if (!vgHasTms.has(g.versionGroupName)) {
    vgHasTms.set(g.versionGroupName, hasTms);
  } else if (vgHasTms.get(g.versionGroupName) !== hasTms) {
    vgConsistencyIssues.push(`${g.versionGroupName}: ${g.id} has hasTms=${hasTms} but a paired game disagrees`);
  }
}
check(
  "no version group has games disagreeing on hasTms",
  vgConsistencyIssues.length === 0,
  vgConsistencyIssues.join("; ")
);

for (const [vg, hasTms] of vgHasTms) {
  if (hasTms) {
    check(`${vg}: hasTms=true (parsed) -> src/data/tms/${vg}.json exists`, tmsFileNames.has(vg));
  } else {
    check(`${vg}: hasTms=false (parsed) -> src/data/tms/${vg}.json does NOT exist`, !tmsFileNames.has(vg));
  }
}

// ---------------------------------------------------------------------
// 3b. Explicit per-capability allowlists, replacing the old hardcoded
// "today's baseline" assertions ("no game declares hasTms:false", "every
// game has abilities/HMs", "no game declares TRs"). Those baselines
// break BY DESIGN once LGPE (no abilities/held items, M12) and Legends
// Arceus (no TMs, M14) are registered -- an allowlist that must be
// updated in the same PR that registers such a game is the point, a
// silent pass/fail flip is not. Every game whose PARSED capabilities
// flag is false/true (see `expectedWhenListed` per call) must appear in
// the matching allowlist below, and every id in an allowlist must
// actually have that flag -- checked both directions. All four are
// empty today: no game diverges from the Gen I-IV baseline yet.
// ---------------------------------------------------------------------

const EXPECTED_NO_TMS = [];
const EXPECTED_NO_ABILITIES = [];
const EXPECTED_NO_HMS = [];
const EXPECTED_TRS = [];

function checkAllowlist(capField, allowlist, expectedWhenListed) {
  const listedSet = new Set(allowlist);
  for (const g of parsedGames) {
    if (!g.capabilities) continue;
    const value = g.capabilities[capField];
    const listed = listedSet.has(g.id);
    const expected = listed ? expectedWhenListed : !expectedWhenListed;
    check(
      `${g.id}: capabilities.${capField} === ${expected} (${listed ? "listed" : "not listed"} in EXPECTED list for ${capField})`,
      value === expected,
      `got ${value}`
    );
  }
  for (const id of allowlist) {
    check(`allowlist entry "${id}" (for ${capField}) exists in GAMES`, parsedById.has(id));
  }
}

checkAllowlist("hasTms", EXPECTED_NO_TMS, false);
checkAllowlist("hasAbilities", EXPECTED_NO_ABILITIES, false);
checkAllowlist("hasHms", EXPECTED_NO_HMS, false);
checkAllowlist("hasTrs", EXPECTED_TRS, true);

// ---------------------------------------------------------------------
// 3c. Cross-check capabilities against the actual TM/HM data content
// (kind:"tr" / kind:"hm" entries), grouped by version group since TM
// files are keyed by version group, not by individual game.
// ---------------------------------------------------------------------

function loadTmFile(vg) {
  if (!tmsFileNames.has(vg)) return [];
  return JSON.parse(readFileSync(join(TMS_DIR, `${vg}.json`), "utf8"));
}

const vgToGames = new Map();
for (const g of parsedGames) {
  if (!g.versionGroupName) continue;
  if (!vgToGames.has(g.versionGroupName)) vgToGames.set(g.versionGroupName, []);
  vgToGames.get(g.versionGroupName).push(g);
}

for (const [vg, games] of vgToGames) {
  const entries = loadTmFile(vg);
  const hasTrEntries = entries.some((e) => e.kind === "tr");
  const hasHmEntries = entries.some((e) => e.kind === "hm");

  for (const g of games) {
    if (!g.capabilities) continue;
    check(
      `${g.id} (${vg}): capabilities.hasTrs === ${g.capabilities.hasTrs}, TM file has kind:"tr" entries === ${hasTrEntries}`,
      g.capabilities.hasTrs === hasTrEntries,
      `hasTrs=${g.capabilities.hasTrs} fileHasTr=${hasTrEntries}`
    );
    check(
      `${g.id} (${vg}): capabilities.hasHms === ${g.capabilities.hasHms}, TM file has kind:"hm" entries === ${hasHmEntries}`,
      g.capabilities.hasHms === hasHmEntries,
      `hasHms=${g.capabilities.hasHms} fileHasHm=${hasHmEntries}`
    );
  }
}

// ---------------------------------------------------------------------
// 4. gameHasAbilities()'s `gen >= 3` guard is still present alongside
//    capabilities.hasAbilities.
// ---------------------------------------------------------------------

const gameHasAbilitiesDeclMatch = /export function gameHasAbilities\(game: Game\): boolean (\{)/.exec(gamesSource);
check("gameHasAbilities() function found in src/lib/games.ts", !!gameHasAbilitiesDeclMatch);

if (gameHasAbilitiesDeclMatch) {
  const openIdx = gameHasAbilitiesDeclMatch.index + gameHasAbilitiesDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  const body = gamesSource.slice(openIdx + 1, closeIdx);
  check(
    "gameHasAbilities() checks game.capabilities.hasAbilities",
    /game\.capabilities\.hasAbilities/.test(body),
    body.trim()
  );
  check(
    "gameHasAbilities() still guards with game.gen >= 3",
    /game\.gen\s*>=\s*3/.test(body),
    body.trim()
  );
  check(
    "gameHasAbilities() combines both with &&",
    /game\.capabilities\.hasAbilities\s*&&\s*game\.gen\s*>=\s*3/.test(body),
    body.trim()
  );
}
// ---------------------------------------------------------------------
// dex.names i18n totality: every PokedexId (src/lib/dex.ts) must have a
// matching key in messages/en.json's and messages/pt.json's dex.names --
// checked both directions so a typo'd or stale key fails loudly, same
// shape as the GAMES-ids check above. Structural (text-parsed), not a
// TS import, to keep this gate dependency-free like the rest of the file.
// ---------------------------------------------------------------------

const DEX_TS_PATH = join(__dirname, "..", "src", "lib", "dex.ts");
const EN_MESSAGES_PATH = join(__dirname, "..", "messages", "en.json");
const PT_MESSAGES_PATH = join(__dirname, "..", "messages", "pt.json");

const dexSource = readFileSync(DEX_TS_PATH, "utf8");
const pokedexIdMatch = /export type PokedexId =\r?\n([\s\S]*?);/.exec(dexSource);
check("PokedexId union found in src/lib/dex.ts", !!pokedexIdMatch);

if (pokedexIdMatch) {
  const pokedexIds = [...pokedexIdMatch[1].matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
  check("PokedexId union is non-empty", pokedexIds.length > 0);

  for (const [label, path] of [
    ["messages/en.json", EN_MESSAGES_PATH],
    ["messages/pt.json", PT_MESSAGES_PATH]
  ]) {
    const messages = JSON.parse(readFileSync(path, "utf8"));
    const dexNames = messages.dex?.names ?? {};
    const nameKeys = Object.keys(dexNames);
    const missing = pokedexIds.filter((id) => !(id in dexNames));
    const extra = nameKeys.filter((k) => !pokedexIds.includes(k));
    check(
      `${label}'s dex.names has exactly the ${pokedexIds.length} PokedexId keys`,
      missing.length === 0 && extra.length === 0,
      `missing=[${missing.join(",")}] extra=[${extra.join(",")}]`
    );
  }
}


// ---------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------

console.log(report.join("\n"));

// No network calls in this gate, so there is nothing to skip offline --
// --offline / VERIFY_OFFLINE are accepted (for a uniform verify:offline
// chain) but never change what runs here.
const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
console.log(`\n${checksRun} checks run, 0 skipped (offline)`);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
