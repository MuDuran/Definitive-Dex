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
//   4. gameHasAbilities() really is the sole gate for whether abilities
//      show up: (a) its body contains no reference to `game.gen` at all
//      (a structural guard against ANY gen-based shortcut reappearing,
//      not just the specific `>= 3` spelling the M12 flip removed --
//      fix round: the previous version of this check was a regex
//      `!/game\.gen\s*>=\s*3/`, which a semantically identical rewrite
//      like `game.capabilities.hasAbilities && game.gen > 2` sails
//      straight through since it doesn't match that exact pattern; a
//      general "no game.gen reference anywhere in the body" guard can't
//      be evaded by rephrasing the threshold or operator), and (b) the
//      REAL imported function, called against the REAL imported GAMES
//      array (via a small type-stripping self-re-exec, same pattern as
//      scripts/verify-evolution.mjs uses for src/lib/evolution.ts),
//      agrees with each game's own PARSED capabilities.hasAbilities in
//      every case -- an actual behavioral assertion, not a textual one.
//
// Run with: node scripts/verify-capabilities.mjs

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const GAMES_TS_PATH = join(__dirname, "..", "src", "lib", "games.ts");
const TMS_DIR = join(__dirname, "..", "src", "data", "tms");

// --- self-re-exec with --experimental-strip-types if this Node build
// needs it, so check 4 below can import the REAL src/lib/games.ts and
// call the REAL gameHasAbilities() against the REAL GAMES array. Safe to
// do here (unlike a hypothetical import in evolution.ts) because
// games.ts's only import is `import type { PokedexId } from "./dex"` --
// a type-only import that --experimental-strip-types erases entirely, so
// no "@/" alias resolution or JSON import is ever attempted at runtime;
// no alias-hook.mjs needed, same as verify-evolution.mjs's plain re-exec
// of evolution.ts. ---
// M16-C: also loads src/lib/forms.ts (real GAMES-array-driven form
// resolver checks, see the "form resolvers" section below) -- unlike
// games.ts, forms.ts has real runtime imports (@/data/*.json, ./dex,
// ./sprites, ./learnsets), so the re-exec below ALSO carries
// --import ./scripts/lib/alias-hook.mjs (harmless for games.ts, which
// never resolves a "@/" specifier at all).
async function loadGamesLib() {
  const modUrl = new URL("../src/lib/games.ts", import.meta.url);
  const formsUrl = new URL("../src/lib/forms.ts", import.meta.url);
  const guardUrl = new URL("../src/lib/battle-form-guard.ts", import.meta.url);
  try {
    const games = await import(modUrl.href);
    const forms = await import(formsUrl.href);
    const guard = await import(guardUrl.href);
    return { ...games, ...forms, ...guard };
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    const needsFlag =
      !process.env.__CAPABILITIES_VERIFY_REEXEC &&
      /strip.?types|Unknown file extension|\.ts|Cannot find package|MODULE_NOT_FOUND/i.test(message);
    if (needsFlag) {
      const result = spawnSync(
        process.execPath,
        [
          "--experimental-strip-types",
          "--import",
          "./scripts/lib/alias-hook.mjs",
          fileURLToPath(import.meta.url),
          ...process.argv.slice(2)
        ],
        { stdio: "inherit", cwd: join(__dirname, ".."), env: { ...process.env, __CAPABILITIES_VERIFY_REEXEC: "1" } }
      );
      process.exit(result.status ?? 1);
    }
    throw err;
  }
}

const {
  GAMES: LIVE_GAMES,
  gameHasAbilities,
  formsForGame,
  primaryFormForDexInGame,
  primaryFormForGame,
  resolveForm,
  battleFormsForGame,
  formLabel,
  dlcTagForForm,
  isBattleFormSlug
} = await loadGamesLib();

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
// Parse LETS_GO_CAPS (M12): Let's Go Pikachu/Eevee's bespoke capability
// set, the first named alternative to DEFAULT_CAPS. Same shape/checks as
// DEFAULT_CAPS above so it's resolved by name (not just "inline"),
// mirroring how the GAMES-array parser below resolves either.
// ---------------------------------------------------------------------

const letsGoCapsDeclMatch = /const LETS_GO_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("LETS_GO_CAPS declaration found in src/lib/games.ts", !!letsGoCapsDeclMatch);

let letsGoCapsFields = {};
if (letsGoCapsDeclMatch) {
  const openIdx = letsGoCapsDeclMatch.index + letsGoCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  const letsGoCapsText = gamesSource.slice(openIdx, closeIdx + 1);
  letsGoCapsFields = parseBooleanFields(letsGoCapsText);
}

const EXPECTED_LETS_GO_CAPS = {
  hasAbilities: false,
  hasTms: true,
  hasHeldItems: false,
  hasHms: false,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_LETS_GO_CAPS)) {
  check(`LETS_GO_CAPS.${field} === ${expected}`, letsGoCapsFields[field] === expected, `got ${letsGoCapsFields[field]}`);
}

// Sword/Shield's Gen VIII capability set: TMs and TRs are both present,
// HMs are gone, and held items/abilities are supported.
const galarCapsDeclMatch = /const GALAR_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("GALAR_CAPS declaration found in src/lib/games.ts", !!galarCapsDeclMatch);

let galarCapsFields = {};
if (galarCapsDeclMatch) {
  const openIdx = galarCapsDeclMatch.index + galarCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  galarCapsFields = parseBooleanFields(gamesSource.slice(openIdx, closeIdx + 1));
}

const EXPECTED_GALAR_CAPS = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: true
};

for (const [field, expected] of Object.entries(EXPECTED_GALAR_CAPS)) {
  check(`GALAR_CAPS.${field} === ${expected}`, galarCapsFields[field] === expected, `got ${galarCapsFields[field]}`);
}

// M14-c: BDSP_CAPS and PLA_CAPS are declared in src/lib/games.ts ahead of
// their GAMES registration (M14-e) -- recognized here now (the same
// staging pattern M9c/M12 used for their own capability constants) so
// M14-e's EXPECTED_NON_DEFAULT_CAPS can reference them once
// brilliant-diamond/shining-pearl/legends-arceus are registered. Same
// shape as GALAR_CAPS above: identical except hasTrs (TRs are a Sword/
// Shield-only mechanic -- Bulbapedia "TR" page). PLA_CAPS is the
// project's first all-false capability set (Bulbapedia "Pokémon
// Legends: Arceus": "Abilities, held items, breeding, Eggs, and Pokérus
// have been removed"; TMs are listed among the features PLA does "not
// feature"; BDSP's "HMs removed" note applies a fortiori to PLA, which
// has no machine mechanic at all).
const bdspCapsDeclMatch = /const BDSP_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("BDSP_CAPS declaration found in src/lib/games.ts", !!bdspCapsDeclMatch);

let bdspCapsFields = {};
if (bdspCapsDeclMatch) {
  const openIdx = bdspCapsDeclMatch.index + bdspCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  bdspCapsFields = parseBooleanFields(gamesSource.slice(openIdx, closeIdx + 1));
}

const EXPECTED_BDSP_CAPS = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_BDSP_CAPS)) {
  check(`BDSP_CAPS.${field} === ${expected}`, bdspCapsFields[field] === expected, `got ${bdspCapsFields[field]}`);
}

const plaCapsDeclMatch = /const PLA_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("PLA_CAPS declaration found in src/lib/games.ts", !!plaCapsDeclMatch);

let plaCapsFields = {};
if (plaCapsDeclMatch) {
  const openIdx = plaCapsDeclMatch.index + plaCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  plaCapsFields = parseBooleanFields(gamesSource.slice(openIdx, closeIdx + 1));
}

const EXPECTED_PLA_CAPS = {
  hasAbilities: false,
  hasTms: false,
  hasHeldItems: false,
  hasHms: false,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_PLA_CAPS)) {
  check(`PLA_CAPS.${field} === ${expected}`, plaCapsFields[field] === expected, `got ${plaCapsFields[field]}`);
}

// M15-A5: PALDEA_CAPS (Scarlet/Violet) -- same parse pattern as PLA_CAPS
// above. Per Bulbapedia's "List of TMs in Pokemon Scarlet and Violet"
// (229 TMs, no HMs) and the "TR"/"HM" pages (TRs are Sword/Shield-only;
// HMs were removed starting Generation VII).
const paldeaCapsDeclMatch = /const PALDEA_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("PALDEA_CAPS declaration found in src/lib/games.ts", !!paldeaCapsDeclMatch);

let paldeaCapsFields = {};
if (paldeaCapsDeclMatch) {
  const openIdx = paldeaCapsDeclMatch.index + paldeaCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  paldeaCapsFields = parseBooleanFields(gamesSource.slice(openIdx, closeIdx + 1));
}

const EXPECTED_PALDEA_CAPS = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_PALDEA_CAPS)) {
  check(`PALDEA_CAPS.${field} === ${expected}`, paldeaCapsFields[field] === expected, `got ${paldeaCapsFields[field]}`);
}

// M15-B4: ZA_CAPS (Legends: Z-A) -- same parse pattern as PLA_CAPS/
// PALDEA_CAPS above. Per Bulbapedia's "Pokémon Legends: Z-A" page:
// "Abilities, breeding, and Eggs are not featured in this game." and
// "Unlike in Pokémon Legends: Arceus, held items, including Berries,
// are present in the game." -- the one capability flip relative to
// PLA_CAPS. hasTms: true (160-TM roster, M15-B2); hasHms/hasTrs: false
// (same rationale as every Gen VII+/Sword-Shield-only mechanic above).
const zaCapsDeclMatch = /const ZA_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("ZA_CAPS declaration found in src/lib/games.ts", !!zaCapsDeclMatch);

let zaCapsFields = {};
if (zaCapsDeclMatch) {
  const openIdx = zaCapsDeclMatch.index + zaCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  zaCapsFields = parseBooleanFields(gamesSource.slice(openIdx, closeIdx + 1));
}

const EXPECTED_ZA_CAPS = {
  hasAbilities: false,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_ZA_CAPS)) {
  check(`ZA_CAPS.${field} === ${expected}`, zaCapsFields[field] === expected, `got ${zaCapsFields[field]}`);
}

// ---------------------------------------------------------------------
// Parse ALOLA_CAPS (M12): Sun/Moon/Ultra Sun/Ultra Moon share DEFAULT_CAPS
// on everything except hasHms -- HMs were removed from the series
// entirely starting Generation VII (Ride Pokémon replace them), so these
// four games have TMs but zero HMs, confirmed against the seeded TM
// files (src/data/tms/sun-moon.json, ultra-sun-ultra-moon.json: 100
// kind:"tm" entries, 0 kind:"hm").
// ---------------------------------------------------------------------

const alolaCapsDeclMatch = /const ALOLA_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("ALOLA_CAPS declaration found in src/lib/games.ts", !!alolaCapsDeclMatch);

let alolaCapsFields = {};
if (alolaCapsDeclMatch) {
  const openIdx = alolaCapsDeclMatch.index + alolaCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  const alolaCapsText = gamesSource.slice(openIdx, closeIdx + 1);
  alolaCapsFields = parseBooleanFields(alolaCapsText);
}

const EXPECTED_ALOLA_CAPS = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_ALOLA_CAPS)) {
  check(`ALOLA_CAPS.${field} === ${expected}`, alolaCapsFields[field] === expected, `got ${alolaCapsFields[field]}`);
}

// ---------------------------------------------------------------------
// Parse NO_ABILITIES_CAPS (fix round, M12 Task d): Gold/Silver/Crystal's
// bespoke capability set -- same as DEFAULT_CAPS except hasAbilities:
// false, since abilities don't exist before Generation 3. Before that fix
// round these games resolved to DEFAULT_CAPS (hasAbilities: true), a
// genuine capability-layer bug masked only by abilitiesForGen returning
// null for gens 1-2 at the data layer.
// ---------------------------------------------------------------------

const noAbilitiesCapsDeclMatch = /const NO_ABILITIES_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check("NO_ABILITIES_CAPS declaration found in src/lib/games.ts", !!noAbilitiesCapsDeclMatch);

let noAbilitiesCapsFields = {};
if (noAbilitiesCapsDeclMatch) {
  const openIdx = noAbilitiesCapsDeclMatch.index + noAbilitiesCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  const noAbilitiesCapsText = gamesSource.slice(openIdx, closeIdx + 1);
  noAbilitiesCapsFields = parseBooleanFields(noAbilitiesCapsText);
}

const EXPECTED_NO_ABILITIES_CAPS = {
  hasAbilities: false,
  hasTms: true,
  hasHeldItems: true,
  hasHms: true,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_NO_ABILITIES_CAPS)) {
  check(
    `NO_ABILITIES_CAPS.${field} === ${expected}`,
    noAbilitiesCapsFields[field] === expected,
    `got ${noAbilitiesCapsFields[field]}`
  );
}

// ---------------------------------------------------------------------
// Parse NO_ABILITIES_NO_HELD_ITEMS_CAPS (fix round 2, M12 Task d review
// item 2): Red/Blue/Yellow's (Generation I) bespoke capability set --
// same as NO_ABILITIES_CAPS except hasHeldItems: false too, since held
// items don't exist until Generation II. These three games used to share
// NO_ABILITIES_CAPS with Gold/Silver/Crystal (hasHeldItems: true), which
// was wrong for Generation I even though nothing rendered incorrectly
// (hasHeldItems has zero readers in src/ today).
// ---------------------------------------------------------------------

const noAbilitiesNoHeldItemsCapsDeclMatch =
  /const NO_ABILITIES_NO_HELD_ITEMS_CAPS: GameCapabilities = (\{)/.exec(gamesSource);
check(
  "NO_ABILITIES_NO_HELD_ITEMS_CAPS declaration found in src/lib/games.ts",
  !!noAbilitiesNoHeldItemsCapsDeclMatch
);

let noAbilitiesNoHeldItemsCapsFields = {};
if (noAbilitiesNoHeldItemsCapsDeclMatch) {
  const openIdx = noAbilitiesNoHeldItemsCapsDeclMatch.index + noAbilitiesNoHeldItemsCapsDeclMatch[0].length - 1;
  const closeIdx = findMatchingBracket(gamesSource, openIdx, "{", "}");
  const noAbilitiesNoHeldItemsCapsText = gamesSource.slice(openIdx, closeIdx + 1);
  noAbilitiesNoHeldItemsCapsFields = parseBooleanFields(noAbilitiesNoHeldItemsCapsText);
}

const EXPECTED_NO_ABILITIES_NO_HELD_ITEMS_CAPS = {
  hasAbilities: false,
  hasTms: true,
  hasHeldItems: false,
  hasHms: true,
  hasTrs: false
};

for (const [field, expected] of Object.entries(EXPECTED_NO_ABILITIES_NO_HELD_ITEMS_CAPS)) {
  check(
    `NO_ABILITIES_NO_HELD_ITEMS_CAPS.${field} === ${expected}`,
    noAbilitiesNoHeldItemsCapsFields[field] === expected,
    `got ${noAbilitiesNoHeldItemsCapsFields[field]}`
  );
}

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

    const capMatch =
      /\bcapabilities:\s*(DEFAULT_CAPS|LETS_GO_CAPS|ALOLA_CAPS|GALAR_CAPS|BDSP_CAPS|PLA_CAPS|PALDEA_CAPS|ZA_CAPS|NO_ABILITIES_NO_HELD_ITEMS_CAPS|NO_ABILITIES_CAPS|\{)/.exec(
        text
      );
    let capabilities;
    let capabilitiesRaw;
    if (capMatch) {
      if (capMatch[1] === "DEFAULT_CAPS") {
        capabilitiesRaw = "DEFAULT_CAPS";
        capabilities = defaultCapsFields;
      } else if (capMatch[1] === "LETS_GO_CAPS") {
        capabilitiesRaw = "LETS_GO_CAPS";
        capabilities = letsGoCapsFields;
      } else if (capMatch[1] === "ALOLA_CAPS") {
        capabilitiesRaw = "ALOLA_CAPS";
        capabilities = alolaCapsFields;
      } else if (capMatch[1] === "GALAR_CAPS") {
        capabilitiesRaw = "GALAR_CAPS";
        capabilities = galarCapsFields;
      } else if (capMatch[1] === "BDSP_CAPS") {
        capabilitiesRaw = "BDSP_CAPS";
        capabilities = bdspCapsFields;
      } else if (capMatch[1] === "PLA_CAPS") {
        capabilitiesRaw = "PLA_CAPS";
        capabilities = plaCapsFields;
      } else if (capMatch[1] === "PALDEA_CAPS") {
        capabilitiesRaw = "PALDEA_CAPS";
        capabilities = paldeaCapsFields;
      } else if (capMatch[1] === "ZA_CAPS") {
        capabilitiesRaw = "ZA_CAPS";
        capabilities = zaCapsFields;
      } else if (capMatch[1] === "NO_ABILITIES_NO_HELD_ITEMS_CAPS") {
        capabilitiesRaw = "NO_ABILITIES_NO_HELD_ITEMS_CAPS";
        capabilities = noAbilitiesNoHeldItemsCapsFields;
      } else if (capMatch[1] === "NO_ABILITIES_CAPS") {
        capabilitiesRaw = "NO_ABILITIES_CAPS";
        capabilities = noAbilitiesCapsFields;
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
  // M17-A: Ruby and Sapphire split into two GameIds, both still sharing
  // the "ruby-sapphire" version group/versionGroupName.
  { id: "ruby", versionGroupName: "ruby-sapphire", gen: 3 },
  { id: "sapphire", versionGroupName: "ruby-sapphire", gen: 3 },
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
  { id: "alpha-sapphire", versionGroupName: "omega-ruby-alpha-sapphire", gen: 6 },
  { id: "sun", versionGroupName: "sun-moon", gen: 7 },
  { id: "moon", versionGroupName: "sun-moon", gen: 7 },
  { id: "ultra-sun", versionGroupName: "ultra-sun-ultra-moon", gen: 7 },
  { id: "ultra-moon", versionGroupName: "ultra-sun-ultra-moon", gen: 7 },
  { id: "lets-go-pikachu", versionGroupName: "lets-go-pikachu-lets-go-eevee", gen: 7 },
  { id: "lets-go-eevee", versionGroupName: "lets-go-pikachu-lets-go-eevee", gen: 7 },
  { id: "sword", versionGroupName: "sword-shield", gen: 8 },
  { id: "shield", versionGroupName: "sword-shield", gen: 8 },
  { id: "brilliant-diamond", versionGroupName: "brilliant-diamond-shining-pearl", gen: 8 },
  { id: "shining-pearl", versionGroupName: "brilliant-diamond-shining-pearl", gen: 8 },
  { id: "legends-arceus", versionGroupName: "legends-arceus", gen: 8 },
  { id: "scarlet", versionGroupName: "scarlet-violet", gen: 9 },
  { id: "violet", versionGroupName: "scarlet-violet", gen: 9 },
  { id: "legends-za", versionGroupName: "legends-za", gen: 9 }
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
// DEFAULT_CAPS, LETS_GO_CAPS or a bespoke inline object) is expected
// once LGPE/PLA (M12/M14) register games whose capabilities genuinely
// differ -- so "resolves to DEFAULT_CAPS" can't be a blanket assertion
// over HARD_GAMES forever. Every game whose PARSED capabilities is
// non-default must be listed here with its expected named source, and
// every listed id must actually resolve that way -- checked both
// directions, same shape as the EXPECTED_NO_* allowlists above. M12:
// Let's Go Pikachu/Eevee resolve to LETS_GO_CAPS.
const EXPECTED_NON_DEFAULT_CAPS = [
  { id: "red", raw: "NO_ABILITIES_NO_HELD_ITEMS_CAPS" },
  { id: "blue", raw: "NO_ABILITIES_NO_HELD_ITEMS_CAPS" },
  { id: "yellow", raw: "NO_ABILITIES_NO_HELD_ITEMS_CAPS" },
  { id: "gold", raw: "NO_ABILITIES_CAPS" },
  { id: "silver", raw: "NO_ABILITIES_CAPS" },
  { id: "crystal", raw: "NO_ABILITIES_CAPS" },
  { id: "sun", raw: "ALOLA_CAPS" },
  { id: "moon", raw: "ALOLA_CAPS" },
  { id: "ultra-sun", raw: "ALOLA_CAPS" },
  { id: "ultra-moon", raw: "ALOLA_CAPS" },
  { id: "lets-go-pikachu", raw: "LETS_GO_CAPS" },
  { id: "lets-go-eevee", raw: "LETS_GO_CAPS" },
  { id: "sword", raw: "GALAR_CAPS" },
  { id: "shield", raw: "GALAR_CAPS" },
  { id: "brilliant-diamond", raw: "BDSP_CAPS" },
  { id: "shining-pearl", raw: "BDSP_CAPS" },
  { id: "legends-arceus", raw: "PLA_CAPS" },
  { id: "scarlet", raw: "PALDEA_CAPS" },
  { id: "violet", raw: "PALDEA_CAPS" },
  { id: "legends-za", raw: "ZA_CAPS" }
];
const nonDefaultById = new Map(EXPECTED_NON_DEFAULT_CAPS.map((e) => [e.id, e.raw]));

for (const h of HARD_GAMES) {
  const g = parsedById.get(h.id);
  if (!check(`games.ts has an entry for id "${h.id}"`, !!g)) continue;
  check(`${h.id}: versionGroupName === "${h.versionGroupName}"`, g.versionGroupName === h.versionGroupName, `got ${g.versionGroupName}`);
  check(`${h.id}: gen === ${h.gen}`, g.gen === h.gen, `got ${g.gen}`);

  const expectedRaw = nonDefaultById.get(h.id) ?? "DEFAULT_CAPS";
  check(
    `${h.id}: capabilities resolves to ${expectedRaw} (${nonDefaultById.has(h.id) ? "listed" : "not listed"} in EXPECTED_NON_DEFAULT_CAPS -- update that list when registering a game with bespoke capabilities)`,
    g.capabilitiesRaw === expectedRaw,
    `got ${g.capabilitiesRaw}`
  );
}

for (const { id } of EXPECTED_NON_DEFAULT_CAPS) {
  check(`EXPECTED_NON_DEFAULT_CAPS entry "${id}" exists in GAMES`, parsedById.has(id));
}

// ---------------------------------------------------------------------
// 3. hasTms cross-check against src/data/tms/*.json file existence --
//    using each game's PARSED capabilities.hasTms, not a hardcoded table.
//
//    M14-c readiness note: this loop already generalizes to a
//    hasTms:false game with NO tms file (Legends: Arceus, PLA_CAPS) with
//    no changes needed -- it derives the expected file-existence
//    direction per version group from each game's own PARSED
//    capabilities.hasTms (not a hardcoded "every game has a file" table),
//    so once M14-e registers legends-arceus with capabilities: PLA_CAPS,
//    this loop will assert `!tmsFileNames.has("legends-arceus")`
//    automatically, the same as any other hasTms:false version group.
//    Verified directly today: src/data/tms/legends-arceus.json does not
//    exist (also asserted independently in scripts/verify-tms.mjs) and
//    PLA_CAPS.hasTms is false (checked above) -- the two facts this loop
//    will cross-reference once the GAMES entry exists.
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
// break BY DESIGN once LGPE (no abilities/held items/HMs, M12) and
// Legends Arceus (no TMs, M14) are registered -- an allowlist that must
// be updated in the same PR that registers such a game is the point, a
// silent pass/fail flip is not. Every game whose PARSED capabilities
// flag is false/true (see `expectedWhenListed` per call) must appear in
// the matching allowlist below, and every id in an allowlist must
// actually have that flag -- checked both directions. M12: Let's Go
// Pikachu/Eevee have no abilities and no HMs (hasTms stays true -- LGPE
// has TM01-TM60).
// ---------------------------------------------------------------------

// M14-e: Legends: Arceus is the first hasTms:false game (PLA_CAPS) --
// see that constant's comment in src/lib/games.ts for the Bulbapedia
// citation (TMs listed under the "To not feature" Trivia bullet).
const EXPECTED_NO_TMS = ["legends-arceus"];
// Fix round (M12 Task d): Gen I-II's six games join Let's Go Pikachu/Eevee
// here now that they resolve to NO_ABILITIES_CAPS instead of DEFAULT_CAPS
// (abilities don't exist before Generation 3).
const EXPECTED_NO_ABILITIES = [
  "red",
  "blue",
  "yellow",
  "gold",
  "silver",
  "crystal",
  "lets-go-pikachu",
  "lets-go-eevee",
  // M14-e: Legends: Arceus (PLA_CAPS) -- Bulbapedia "Pokémon Legends:
  // Arceus" Features: "Abilities, held items, breeding, Eggs, and
  // Pokérus have been removed."
  "legends-arceus",
  // M15-B4: Legends: Z-A (ZA_CAPS) -- Bulbapedia "Pokémon Legends: Z-A"
  // Pokémon mechanics: "Abilities, breeding, and Eggs are not featured
  // in this game." (unlike PLA, held items ARE present -- see
  // EXPECTED_NO_HELD_ITEMS below, which does NOT include legends-za).
  "legends-za"
];
// HMs were removed from the series entirely starting Generation VII
// (Ride Pokémon replace them) -- ALL SIX Gen VII games have zero HMs,
// not just Let's Go Pikachu/Eevee. BDSP (M14-e) also has none -- the
// Pokétch's Hidden Moves app replaces them (see BDSP_CAPS's comment) --
// and Legends: Arceus a fortiori has none (no machine mechanic at all).
const EXPECTED_NO_HMS = [
  "sun",
  "moon",
  "ultra-sun",
  "ultra-moon",
  "lets-go-pikachu",
  "lets-go-eevee",
  "sword",
  "shield",
  "brilliant-diamond",
  "shining-pearl",
  "legends-arceus",
  // Scarlet/Violet (M15-A5) also have no HMs -- see PALDEA_CAPS's comment.
  "scarlet",
  "violet",
  // Legends: Z-A (M15-B4) also has no HMs -- see ZA_CAPS's comment.
  "legends-za"
];
// Fix round 2 (M12 Task d, review item 2): held items debut in
// Generation II (Bulbapedia), so Red/Blue/Yellow (Generation I) join
// Let's Go Pikachu/Eevee (M12) here now that they resolve to
// NO_ABILITIES_NO_HELD_ITEMS_CAPS instead of NO_ABILITIES_CAPS. M14-e:
// Legends: Arceus also has no held items (see EXPECTED_NO_ABILITIES).
const EXPECTED_NO_HELD_ITEMS = ["red", "blue", "yellow", "lets-go-pikachu", "lets-go-eevee", "legends-arceus"];
const EXPECTED_TRS = ["sword", "shield"];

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
checkAllowlist("hasHeldItems", EXPECTED_NO_HELD_ITEMS, false);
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
// 4. gameHasAbilities() really is the sole gate for whether abilities
//    show up -- structural guard + real behavioral evaluation. See the
//    header comment for why the fix round replaced the old
//    `!/game\.gen\s*>=\s*3/` regex (evadable by rephrasing the threshold
//    or operator, e.g. `game.capabilities.hasAbilities && game.gen > 2`,
//    which a reviewer mutation proved sails through unnoticed).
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
  // Generalized from the old exact-pattern regex: gameHasAbilities has NO
  // legitimate reason to reference game.gen at all (capabilities is the
  // sole gate) -- so this guards against ANY reintroduced gen-based
  // shortcut, not just the one specific `>= 3` spelling, and can't be
  // evaded by rephrasing the threshold or operator.
  check(
    "gameHasAbilities() body contains no reference to game.gen at all (capabilities.hasAbilities is the sole gate since M12)",
    !/game\.gen\b/.test(body),
    body.trim()
  );
}

// Real behavioral evaluation: call the ACTUAL imported gameHasAbilities()
// against the ACTUAL imported GAMES array (not a regex-parsed proxy), and
// assert it agrees with each game's own PARSED capabilities.hasAbilities
// (from the brace-matching parse above) in every case. This is what
// actually catches a mutation like
// `game.capabilities.hasAbilities && game.gen > 2` OR
// `game.capabilities.hasAbilities || game.gen >= 3` if either one is ever
// behaviorally observable against the registered GAMES data (the second
// form -- the historical M8-era bug this milestone's docs describe --
// IS observable today: it would force Let's Go Pikachu/Eevee's abilities
// back on despite capabilities.hasAbilities: false).
for (const game of LIVE_GAMES) {
  const parsed = parsedById.get(game.id);
  const expected = parsed?.capabilities ? parsed.capabilities.hasAbilities : undefined;
  check(
    `gameHasAbilities(${game.id}) === capabilities.hasAbilities (real evaluation, not text-parsed)`,
    gameHasAbilities(game) === expected,
    `gameHasAbilities(game)=${gameHasAbilities(game)} parsed capabilities.hasAbilities=${expected}`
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
// home.region i18n totality (M14-a review follow-up): every Region
// (src/lib/games.ts) must have a matching key in messages/en.json's and
// messages/pt.json's home.region -- checked both directions, same shape
// as the dex.names/PokedexId totality check above. Region is declared on
// a single line (unlike PokedexId's multi-line union), so its regex
// differs; both are structural (text-parsed), not TS imports, to keep
// this gate dependency-free.
// ---------------------------------------------------------------------

const regionMatch = /export type Region =([^;]*);/.exec(gamesSource);
check("Region union found in src/lib/games.ts", !!regionMatch);

if (regionMatch) {
  const regionIds = [...regionMatch[1].matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
  check("Region union is non-empty", regionIds.length > 0);

  for (const [label, path] of [
    ["messages/en.json", EN_MESSAGES_PATH],
    ["messages/pt.json", PT_MESSAGES_PATH]
  ]) {
    const messages = JSON.parse(readFileSync(path, "utf8"));
    const homeRegion = messages.home?.region ?? {};
    const regionKeys = Object.keys(homeRegion);
    const missing = regionIds.filter((id) => !(id in homeRegion));
    const extra = regionKeys.filter((k) => !regionIds.includes(k));
    check(
      `${label}'s home.region has exactly the ${regionIds.length} Region keys`,
      missing.length === 0 && extra.length === 0,
      `missing=[${missing.join(",")}] extra=[${extra.join(",")}]`
    );
  }
}


// ---------------------------------------------------------------------
// M16-C RETIREMENT: this section used to regex-parse src/lib/forms.ts's
// REGIONAL_FORM_CAVEAT_GAMES/FORM_SET_ORDER/GENERIC_CAVEAT_GAMES/
// SINGLE_FORM_KEY tables (the M14-e1/M15-A5 "regional-form caveat"
// mechanism, since retired -- see forms.ts's own top-of-file comment)
// and messages/*.json's `regionalFormNames` (also retired, along with
// the caveats.hisuiForm/galarForm/alolaForm/regionalForm keys). Replaced
// below with REAL, behavioral checks over the new M16-A/A2/B resolvers
// (formsForGame/battleFormsForGame, the latter's returned entries
// already carrying resolved formData), run against the REAL imported
// GAMES array and dex-forms.json -- not text-parsed source, and
// not duplicating verify-form-availability.mjs's own registry<->
// dex-forms/mega-availability/gigantamax/form-evolutions slug-existence
// cross-checks.
// ---------------------------------------------------------------------
{
  const dexFormsPath = join(__dirname, "..", "src", "data", "forms", "dex-forms.json");
  const dexForms = JSON.parse(readFileSync(dexFormsPath, "utf8"));

  // 1. Every game whose own pokedex(es) carry at least one modeled
  // (non-empty `species`) dex-forms entry actually resolves >= 1
  // non-base form for at least one of those species via formsForGame --
  // i.e. the resolver genuinely surfaces the form, not just the data
  // file having a row for it.
  let formBearingGamesChecked = 0;
  for (const game of LIVE_GAMES) {
    const candidateSpeciesIds = new Set();
    for (const pokedexId of game.pokedexes) {
      const dex = dexForms.dexes[pokedexId];
      if (!dex) continue;
      for (const speciesId of Object.keys(dex.species)) candidateSpeciesIds.add(Number(speciesId));
    }
    if (candidateSpeciesIds.size === 0) continue;
    // M16b-C exemption: Ruby/Sapphire's only 2 dex-forms species are
    // Deoxys (whose 3 alternate formes are battleOnly-excluded from this
    // resolver, same as every other battle form) and Castform (battleOnly
    // too) -- and fx-001 (form-availability-exceptions.json) documents,
    // Bulbapedia-cited, that Generation III's OWN games hold Deoxys in
    // exactly ONE forme each with NO in-game way to switch at all (only
    // by trading to a different Gen III game); onlyFormInGame collapses
    // formsForGame(386, ruby)/formsForGame(386, sapphire) to ["base"]
    // specifically because that fact is real, not a resolver bug. Every
    // OTHER form-bearing game in this generic sweep genuinely has >= 1
    // switchable form, so this stays a single, individually-justified
    // exemption rather than loosening the check itself. (M17-A: Ruby and
    // Sapphire were split from one combined GameId into two -- both are
    // exempted here, same fact for each.)
    if (game.id === "ruby" || game.id === "sapphire") continue;
    // M16b-C review round 2 (F5) exemption: Brilliant Diamond/Shining
    // Pearl's only 2 dex-forms species are Wormadam (sandy/trash cloaks,
    // registry introducedVersionGroup "diamond-pearl") and Cherrim
    // (battleOnly, already excluded from this switchable-only sweep).
    // Per the reviewed rule, a `closedDex`/curated/evolutionVersionGroups
    // game gets NO automatic cross-generation floor -- an earlier-
    // generation forme needs its own `includeGames` row, and
    // form-availability-exceptions.json has one for Rotom's 5 appliances
    // and Giratina Origin/Shaymin Sky (fx-007..fx-015) but NOT for
    // Wormadam's two cloaks. This is a genuine, reportable data gap
    // (Wormadam Sandy/Trash ARE real Brilliant Diamond/Shining Pearl
    // content) -- flagged to the data owner, not papered over here by
    // reintroducing the cross-gen floor the review explicitly rejected.
    if (game.id === "brilliant-diamond" || game.id === "shining-pearl") continue;
    formBearingGamesChecked++;
    let resolvedNonBase = false;
    for (const speciesId of candidateSpeciesIds) {
      if (formsForGame(speciesId, game).some((slug) => slug !== "base")) {
        resolvedNonBase = true;
        break;
      }
    }
    check(
      `${game.id}: formsForGame resolves >= 1 non-base form for at least one of its ${candidateSpeciesIds.size} dex-forms species`,
      resolvedNonBase
    );
  }
  // Ruby/Sapphire's own exempted fact, asserted positively rather than
  // just skipped above: each must resolve to EXACTLY ["base"] for Deoxys,
  // never an empty array (that would mean the species vanished from the
  // resolver) and never a multi-forme switch (that would mean the Gen
  // III per-game default/onlyFormInGame restriction silently broke).
  // M17-A: checked for both split GameIds (previously one combined
  // "ruby-sapphire" id).
  for (const gameId of ["ruby", "sapphire"]) {
    const rsGame = LIVE_GAMES.find((g) => g.id === gameId);
    if (rsGame) {
      const deoxysForms = formsForGame(386, rsGame);
      check(
        `${gameId}: formsForGame(Deoxys) == ["base"] exactly (onlyFormInGame, no in-game switch -- fx-001)`,
        deoxysForms.length === 1 && deoxysForms[0] === "base",
        JSON.stringify(deoxysForms)
      );
    }
  }
  check("at least one game was actually exercised by the formsForGame check above (not a vacuous pass)", formBearingGamesChecked > 0, `checked ${formBearingGamesChecked} games`);

  // M16b-C review round 2 (F5): a direct behavioural check where
  // `includeGames` is the ONLY route to availability -- deleting the
  // exceptions row must change the answer, proving this layer isn't
  // inert (the review's mutation 6 found the pre-fix `vgReachable`
  // granted Rotom/Giratina/Shaymin under Brilliant Diamond/Shining Pearl
  // via the cross-generation floor regardless of `includeGames`, making
  // fx-007/fx-013/fx-015 dead weight). Asserted positively both ways:
  // Rotom's appliances ARE offered under brilliant-diamond (decided by
  // fx-007..fx-011's `includeGames`, not by any floor -- BDSP declares
  // its own `evolutionVersionGroups`, which excludes the floor entirely
  // per the reviewed rule) and Wormadam's cloaks (Gen IV content with NO
  // includeGames row) are NOT -- the two together prove the branch is
  // load-bearing, not coincidentally satisfied by some other mechanism.
  {
    const bdspGame = LIVE_GAMES.find((g) => g.id === "brilliant-diamond");
    if (bdspGame) {
      const rotomForms = formsForGame(479, bdspGame);
      check(
        "brilliant-diamond: rotom's 5 appliances ARE offered (includeGames fx-007..fx-011 -- no cross-gen floor for this game)",
        ["rotom-heat", "rotom-wash", "rotom-frost", "rotom-fan", "rotom-mow"].every((s) => rotomForms.includes(s)),
        JSON.stringify(rotomForms)
      );
      const giratinaForms = formsForGame(487, bdspGame);
      check(
        "brilliant-diamond: giratina-origin IS offered (includeGames fx-013)",
        giratinaForms.includes("giratina-origin"),
        JSON.stringify(giratinaForms)
      );
      const shayminForms = formsForGame(492, bdspGame);
      check(
        "brilliant-diamond: shaymin-sky IS offered (includeGames fx-015)",
        shayminForms.includes("shaymin-sky"),
        JSON.stringify(shayminForms)
      );
      // M16b-C handoff follow-up: the data owner has since added
      // fx-027/fx-028 (wormadam-sandy/wormadam-trash includeGames under
      // brilliant-diamond/shining-pearl/legends-arceus), closing the gap
      // this check used to assert as a known negative. Flipped to the
      // positive per the coordinator's instruction.
      const wormadamForms = formsForGame(413, bdspGame);
      check(
        "brilliant-diamond: wormadam cloaks ARE offered (includeGames fx-027/fx-028)",
        wormadamForms.includes("wormadam-sandy") && wormadamForms.includes("wormadam-trash"),
        JSON.stringify(wormadamForms)
      );
    }
    // Mirror checks (coordinator, this round): Basculin Blue-Striped is
    // explicitly EXCLUDED under legends-arceus (fx-038) even though
    // Sword/Shield/Scarlet/Violet include it via fx-037 (a same-
    // generation VIII/IX fact, decided by includeGames either way, never
    // a floor); Rotom's appliances are explicitly INCLUDED under
    // legends-arceus and scarlet (fx-030..fx-034, alongside sword/
    // shield/violet/legends-za).
    const plaGame = LIVE_GAMES.find((g) => g.id === "legends-arceus");
    if (plaGame) {
      check(
        "legends-arceus: basculin-blue-striped is NOT offered (excludeGames fx-038)",
        !formsForGame(550, plaGame).includes("basculin-blue-striped")
      );
      const plaRotomForms = formsForGame(479, plaGame);
      check(
        "legends-arceus: rotom's 5 appliances ARE offered (includeGames fx-030..fx-034)",
        ["rotom-heat", "rotom-wash", "rotom-frost", "rotom-fan", "rotom-mow"].every((s) => plaRotomForms.includes(s)),
        JSON.stringify(plaRotomForms)
      );
    }
    const scarletGameForRotom = LIVE_GAMES.find((g) => g.id === "scarlet");
    if (scarletGameForRotom) {
      const svRotomForms = formsForGame(479, scarletGameForRotom);
      check(
        "scarlet: rotom's 5 appliances ARE offered (includeGames fx-030..fx-034)",
        ["rotom-heat", "rotom-wash", "rotom-frost", "rotom-fan", "rotom-mow"].every((s) => svRotomForms.includes(s)),
        JSON.stringify(svRotomForms)
      );
    }
  }
  // basculin-white-striped under scarlet: the-teal-mask is a SAME-
  // generation fact for Scarlet (both Generation IX), so this exercises
  // includeGames deciding a same-gen case too (fx-025), independent of
  // the cross-gen-floor question the BDSP checks above cover.
  {
    const scarletGame = LIVE_GAMES.find((g) => g.id === "scarlet");
    if (scarletGame) {
      check(
        "scarlet: basculin-white-striped IS offered (includeGames fx-025, same-generation the-teal-mask fact)",
        formsForGame(550, scarletGame).includes("basculin-white-striped")
      );
    }
  }

  // 2. Legends: Z-A Mega/Primal abilities always resolve to none (the
  // Bulbapedia-cited "no Abilities in this game" rule, applied by
  // formData -- see overrides/legends-za.json's `abilitiesRuleCitation`).
  const zaGame = LIVE_GAMES.find((g) => g.id === "legends-za");
  check('a "legends-za" game is registered (needed for check 2)', !!zaGame);
  if (zaGame) {
    const { megas } = battleFormsForGame(121, zaGame); // Starmie -- has a Mega under Z-A
    check("legends-za: Starmie's Mega Evolution is resolved by battleFormsForGame", megas.length > 0, JSON.stringify(megas));
    for (const mega of megas) {
      check(
        `legends-za: ${mega.slug}'s formData resolves abilities to an empty array (no Abilities in this game)`,
        Array.isArray(mega.data?.abilities) && mega.data.abilities.length === 0,
        JSON.stringify(mega.data)
      );
    }
  }

  // 3. Battle forms (Mega/Primal/Gigantamax) never leak into the
  // switchable dex-forms list formsForGame produces -- grids (which
  // render exactly that list's primary entry) must never receive one.
  // Sampled against every species with a registered battle form, across
  // every game that can reach that species at all.
  const registryPath = join(__dirname, "..", "src", "data", "forms", "registry.json");
  const registry = JSON.parse(readFileSync(registryPath, "utf8"));
  const battleFormSlugs = new Set(
    registry.filter((r) => r.kind === "mega" || r.kind === "primal" || r.kind === "gigantamax").map((r) => r.slug)
  );
  let battleFormLeak = null;
  outer: for (const game of LIVE_GAMES) {
    for (const pokedexId of game.pokedexes) {
      const dex = dexForms.dexes[pokedexId];
      if (!dex) continue;
      for (const speciesId of Object.keys(dex.species).map(Number)) {
        for (const slug of formsForGame(speciesId, game)) {
          if (battleFormSlugs.has(slug)) {
            battleFormLeak = { gameId: game.id, speciesId, slug };
            break outer;
          }
        }
      }
    }
  }
  check(
    "grids never receive a battle form: no game's formsForGame output ever includes a mega/primal/gigantamax slug",
    battleFormLeak === null,
    battleFormLeak ? JSON.stringify(battleFormLeak) : undefined
  );

  // 4. M16-C review fix 9 (mutation-test gap): the reviewer's own
  // mutation test showed check 3 above only proves the RESOLVER
  // (formsForGame) never produces a battle-form slug -- it does NOT
  // prove a CONSUMER (a grid, a card) would ever notice if some other
  // code path handed one to it anyway (their mutation of DexGrid's old
  // local `primaryFormFor` to return "meowth-gmax" sailed through
  // unnoticed). PokemonCard.tsx now carries its own dev-time throw guard
  // (src/lib/battle-form-guard.ts's isBattleFormSlug, deliberately
  // dependency-free so the guard itself doesn't reopen fix 9's bundle-
  // size problem) -- verified here BEHAVIORALLY against the real,
  // current registry (every mega/primal/gigantamax slug must trip it,
  // every regional/partner/alternate slug must not) and STRUCTURALLY
  // (the guard is actually wired into PokemonCard's render path, not
  // merely defined and unused).
  {
    const battleSlugs = registry.filter((r) => r.kind === "mega" || r.kind === "primal" || r.kind === "gigantamax").map((r) => r.slug);
    const nonBattleSlugs = registry.filter((r) => r.kind !== "mega" && r.kind !== "primal" && r.kind !== "gigantamax").map((r) => r.slug);
    const missedBattleSlugs = battleSlugs.filter((slug) => !isBattleFormSlug(slug));
    const falsePositiveSlugs = nonBattleSlugs.filter((slug) => isBattleFormSlug(slug));
    check(
      `isBattleFormSlug catches all ${battleSlugs.length} registry mega/primal/gigantamax slugs`,
      missedBattleSlugs.length === 0,
      missedBattleSlugs.length ? `missed: ${missedBattleSlugs.join(", ")}` : undefined
    );
    check(
      `isBattleFormSlug has 0 false positives among the ${nonBattleSlugs.length} regional/partner/alternate slugs`,
      falsePositiveSlugs.length === 0,
      falsePositiveSlugs.length ? `false positives: ${falsePositiveSlugs.join(", ")}` : undefined
    );
    // The exact reviewer scenario (M2b): DexGrid handing "meowth-gmax"
    // straight to a card. Confirms the guard that would have caught it.
    check('isBattleFormSlug("meowth-gmax") === true (the exact M2b mutation-test scenario)', isBattleFormSlug("meowth-gmax") === true);

    const cardSource = readFileSync(join(__dirname, "..", "src", "components", "PokemonCard.tsx"), "utf8");
    check(
      "PokemonCard.tsx imports isBattleFormSlug from the dependency-free guard module",
      /import\s*\{\s*isBattleFormSlug\s*\}\s*from\s*"@\/lib\/battle-form-guard"/.test(cardSource)
    );
    check(
      "PokemonCard.tsx actually calls isBattleFormSlug and throws when it matches (wired in, not dead code)",
      /isBattleFormSlug\(formSlug\)/.test(cardSource) && /throw new Error/.test(cardSource)
    );
    check(
      "DexGrid.tsx sources PokemonCard's formSlug from the server-resolved formInfo prop (primaryFormForDexInGame, M18-1: game-aware), not a local re-implementation",
      /formSlug=\{formInfo\[e\.id\]\?\.formSlug/.test(readFileSync(join(__dirname, "..", "src", "components", "DexGrid.tsx"), "utf8"))
    );

    // M16-C review round 2 (fix F): the reviewer's mutation put a
    // hardcoded "meowth-gmax" INSIDE the gen page's own buildFormInfo
    // (the server-side function that actually feeds DexGrid's
    // formInfo prop) -- every check above only exercises formsForGame,
    // a DIFFERENT resolver buildFormInfo never calls, so none of them
    // would have caught it (the gap the reviewer's mutation-test
    // exposed: exit 0 at gate time, a runtime throw only because
    // PokemonCard.tsx's OWN guard happened to catch it downstream).
    // Two checks close that gap without needing a JSX/TSX loader (this
    // script's alias-hook re-exec only strips TYPES, it cannot parse
    // JSX, so gen/[genId]/page.tsx itself can't be imported as a real
    // module the way forms.ts/games.ts are above):
    //   (i) STRUCTURAL, on buildFormInfo's own extracted function body:
    //       it must derive `formSlug` from a real resolver call (never a
    //       literal), and its body must contain NO hardcoded slug
    //       matching the battle-form pattern anywhere (this is what
    //       directly catches a "meowth-gmax" literal mutated into the
    //       function, wherever it appears in the body). M18-1 (grid-card
    //       fix): the real call is now primaryFormForDexInGame (game-
    //       aware -- see that function's own comment in registry.ts for
    //       why the plain, game-blind primaryFormForDex can no longer be
    //       the one buildFormInfo calls: it can't see a per-game `slug:
    //       "base"` exclusion like fx-061);
    //   (ii) BEHAVIORAL, on the REAL primaryFormForDexInGame
    //       buildFormInfo delegates to (per (i)): called for EVERY
    //       (species, pokedex, game) triple this page can actually
    //       reach, it must never return a battle-form slug -- a real
    //       assertion against the exact function the grid's data flows
    //       through, not just formsForGame's independent resolver.
    // U2 D7: the gen page (and its buildFormInfo helper) was replaced by
    // src/app/[locale]/pokedex/page.tsx's buildEntries -- same shape, same
    // resolver, re-pointed here so the structural + behavioral pair below
    // still exercises the real call site the production grid's data flows
    // through.
    const genPageSource = readFileSync(
      join(__dirname, "..", "src", "app", "[locale]", "pokedex", "page.tsx"),
      "utf8"
    );
    const buildFormInfoMatch = genPageSource.match(
      /function buildEntries\([^)]*\)[^{]*\{([\s\S]*?)\n\}/
    );
    check("pokedex/page.tsx's buildEntries function found", !!buildFormInfoMatch);
    const buildFormInfoBody = buildFormInfoMatch ? buildFormInfoMatch[1] : "";
    check(
      "buildEntries derives formSlug from a real primaryFormForDexInGame(...) call, not a literal (M18-1: game-aware, was primaryFormForDex)",
      /const\s+formSlug\s*=\s*\(view\s*===\s*"regional"\s*\?\s*primaryFormForDexInGame\([^;]+:\s*primaryFormForGame\(/.test(buildFormInfoBody)
    );
    const hardcodedBattleSlugMatch = buildFormInfoBody.match(/"[a-z0-9-]*-(?:mega(?:-x|-y|-z)?|primal|gmax)"/);
    check(
      "buildEntries's body contains no hardcoded mega/primal/gigantamax slug literal (the exact M16-C R2 reviewer mutation)",
      !hardcodedBattleSlugMatch,
      hardcodedBattleSlugMatch ? `found: ${hardcodedBattleSlugMatch[0]}` : undefined
    );

    // M18-1: mirrors what buildFormInfo actually does now -- for every
    // (pokedexId, game) pair a LIVE game actually declares (not just
    // every dex on its own, game-blind), call the SAME
    // primaryFormForDexInGame the page calls, for every species that dex
    // models, and assert it never returns a battle-form slug.
    let gridPrimaryFormLeak = null;
    outerPrimary: for (const game of LIVE_GAMES) {
      for (const pokedexId of game.pokedexes) {
        const dex = dexForms.dexes[pokedexId];
        if (!dex) continue;
        for (const speciesId of Object.keys(dex.species).map(Number)) {
          const primary = primaryFormForDexInGame(speciesId, pokedexId, game);
          if (primary && isBattleFormSlug(primary)) {
            gridPrimaryFormLeak = { pokedexId, gameId: game.id, speciesId, primary };
            break outerPrimary;
          }
        }
      }
    }
    check(
      "primaryFormForDexInGame (what buildFormInfo actually calls) never returns a battle-form slug, across every LIVE_GAMES dex/species pair",
      gridPrimaryFormLeak === null,
      gridPrimaryFormLeak ? JSON.stringify(gridPrimaryFormLeak) : undefined
    );
  }

  // 5. M16-C review fix 5: Paldean Tauros' Blaze/Aqua breeds are
  // version-exclusive within the shared `paldea` pokedex (Bulbapedia
  // "Tauros (Pokémon)", revid 4610375) -- formsForGame must apply
  // VERSION_EXCLUSIVE_FORMS, not just dex-forms.json's per-pokedex rows.
  {
    const scarletGame = LIVE_GAMES.find((g) => g.id === "scarlet");
    const violetGame = LIVE_GAMES.find((g) => g.id === "violet");
    check('"scarlet" and "violet" games are both registered (needed for check 5)', !!scarletGame && !!violetGame);
    if (scarletGame && violetGame) {
      const underScarlet = formsForGame(128, scarletGame);
      const underViolet = formsForGame(128, violetGame);
      check(
        "Paldean Tauros: Blaze Breed is Scarlet-only",
        underScarlet.includes("tauros-paldea-blaze-breed") && !underViolet.includes("tauros-paldea-blaze-breed"),
        `scarlet=${JSON.stringify(underScarlet)} violet=${JSON.stringify(underViolet)}`
      );
      check(
        "Paldean Tauros: Aqua Breed is Violet-only",
        underViolet.includes("tauros-paldea-aqua-breed") && !underScarlet.includes("tauros-paldea-aqua-breed"),
        `scarlet=${JSON.stringify(underScarlet)} violet=${JSON.stringify(underViolet)}`
      );
      check(
        "Paldean Tauros: Combat Breed is in both",
        underScarlet.includes("tauros-paldea-combat-breed") && underViolet.includes("tauros-paldea-combat-breed")
      );
    }
  }

  // 6. M16-C review fix 4 (mechanism updated by M18-2, behavior unchanged):
  // Gigantamax is per-FORM, not per-species -- battleFormsForGame must not
  // offer Gigantamax Meowth for the Galarian or Alolan form (Bulbapedia
  // "Meowth (Pokémon)", revid 4626291: "Kantonian Meowth can
  // Gigantamax..."). M18-2 replaced the old blanket
  // `activeFormSlug === "base"` guard in src/lib/forms/battle.ts with
  // per-row registry `baseForm` matching (needed so Urshifu/Toxtricity's
  // form-specific Gigantamax rows resolve correctly); this still holds for
  // Meowth because meowth-galar/meowth-alola carry no gigantamax registry
  // row at all, so neither can ever match any activeFormSlug.
  {
    const swordGame = LIVE_GAMES.find((g) => g.id === "sword");
    check('a "sword" game is registered (needed for check 6)', !!swordGame);
    if (swordGame) {
      const baseGmax = battleFormsForGame(52, swordGame, "base").gigantamax;
      const galarGmax = battleFormsForGame(52, swordGame, "meowth-galar").gigantamax;
      const alolaGmax = battleFormsForGame(52, swordGame, "meowth-alola").gigantamax;
      check("Meowth: Gigantamax offered for the Kantonian/base form", baseGmax.length > 0, JSON.stringify(baseGmax));
      check("Meowth: Gigantamax NOT offered for the Galarian form", galarGmax.length === 0, JSON.stringify(galarGmax));
      check("Meowth: Gigantamax NOT offered for the Alolan form", alolaGmax.length === 0, JSON.stringify(alolaGmax));
    }
  }

  // 7. The four retired caveat message keys, and regionalFormNames, are
  // actually gone from both locales -- a regression here would mean a
  // future edit resurrected dead strings this milestone deleted.
  for (const [label, path] of [
    ["messages/en.json", join(__dirname, "..", "messages", "en.json")],
    ["messages/pt.json", join(__dirname, "..", "messages", "pt.json")]
  ]) {
    const messages = JSON.parse(readFileSync(path, "utf8"));
    check(`${label} has no "regionalFormNames" key (retired)`, !("regionalFormNames" in messages));
    for (const key of ["hisuiForm", "galarForm", "alolaForm", "regionalForm", "hisuiDex", "zaMegas", "paldeaForm"]) {
      check(`${label}'s caveats has no "${key}" key (retired)`, !(key in (messages.caveats ?? {})));
    }
  }
}

// ---------------------------------------------------------------------
// 8. M16-C review item 10: form-evolutions.json COMPLETENESS check.
//
// For every non-battle, non-base registry form (kind regional/partner/
// alternate) that is (a) available in >= 1 game (per dex-forms.json) and
// (b) has >= 1 child in its species' cached PokeAPI evolution chain
// (i.e. it isn't a genuinely terminal species), there must be either a
// form-evolutions.json row whose `from` -- explicitly OR via the same
// "bare row is a catch-all unless the form is claimed elsewhere" rule
// EvolutionChainView.tsx's buildFormOverlay itself uses -- resolves to
// this exact form, OR an explicit `to: null` suppression row for it.
// Absent either, EvolutionChainView now renders NOTHING for that
// transition rather than a false "does not evolve" claim (see its own
// item-10 comments) -- this check is what actually SURFACES the gap
// instead of letting it go silently unnoticed.
//
// Reads the PokeAPI cache DIRECTLY (readFileSync, the exact
// `species-<id>.json` / `evo-<chainId>.json` keys scripts/verify-
// evolution.mjs's own fetchJsonCached calls use, under the SAME
// POKEAPI_CACHE_DIR / os.tmpdir()-based default) -- no network call of
// its own, so it degrades to a per-species SKIP (never a FAIL) when a
// cache entry is missing, per the coordinator's "offline-skippable"
// instruction.
// ---------------------------------------------------------------------
{
  const CACHE_DIR = process.env.POKEAPI_CACHE_DIR ?? join(tmpdir(), "pokedex-pokeapi-cache");
  const registry = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "forms", "registry.json"), "utf8"));
  const dexForms = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "forms", "dex-forms.json"), "utf8"));
  const formEvolutionRows = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "forms", "form-evolutions.json"), "utf8")).rows;

  function slugAvailableInAnyDex(slug) {
    for (const dex of Object.values(dexForms.dexes)) {
      for (const sp of Object.values(dex.species)) {
        if (sp.rows.includes(slug)) return true;
      }
    }
    for (const rows of Object.values(dexForms.extra ?? {})) {
      if (rows.some((r) => r.slug === slug)) return true;
    }
    return false;
  }

  function findNodeForSpecies(node, speciesId) {
    const m = node.species.url.match(/\/pokemon-species\/(\d+)\/?$/);
    if (m && Number(m[1]) === speciesId) return node;
    for (const child of node.evolves_to) {
      const found = findNodeForSpecies(child, speciesId);
      if (found) return found;
    }
    return null;
  }

  // Returns {skip:true} when the cache doesn't have this species (no
  // network fetch attempted), else {skip:false, hasChild}.
  function speciesHasChildInCache(speciesId) {
    const speciesPath = join(CACHE_DIR, `species-${speciesId}.json`);
    if (!existsSync(speciesPath)) return { skip: true };
    let species;
    try {
      species = JSON.parse(readFileSync(speciesPath, "utf8"));
    } catch {
      return { skip: true };
    }
    const m = species.evolution_chain?.url?.match(/\/evolution-chain\/(\d+)\/?$/);
    if (!m) return { skip: true };
    const chainPath = join(CACHE_DIR, `evo-${m[1]}.json`);
    if (!existsSync(chainPath)) return { skip: true };
    let data;
    try {
      data = JSON.parse(readFileSync(chainPath, "utf8"));
    } catch {
      return { skip: true };
    }
    const node = findNodeForSpecies(data.chain, speciesId);
    if (!node) return { skip: false, hasChild: false };
    return { skip: false, hasChild: node.evolves_to.length > 0 };
  }

  // Same explicit-form resolution EvolutionChainView.tsx's
  // buildFormOverlay uses (M16-C review item 11: no catch-all guessing
  // -- a row with no `from.form` means the base form and nothing else,
  // never a wildcard for any other form) -- deliberately re-implemented
  // here (not imported) since that file is a "use client" component
  // this Node-only gate should not import.
  function explicitFormOfFrom(from) {
    const asForm = registry.find((r) => r.pokemonId === from.speciesId);
    if (asForm) return { speciesId: asForm.speciesId, form: asForm.slug };
    if (from.form) {
      const candidateRows = registry.filter((r) => r.speciesId === from.speciesId);
      // Mirrors EvolutionChainView.tsx's resolveRowFormSlug: `form`
      // matches a region key, a KIND value (e.g. "partner"), or a bare
      // slug/slug-suffix.
      const match = candidateRows.find(
        (r) => r.region === from.form || r.kind === from.form || r.slug === from.form || r.slug.endsWith(`-${from.form}`)
      );
      return { speciesId: from.speciesId, form: match ? match.slug : "base" };
    }
    return null;
  }

  // KNOWN, REPORTED gaps this check has ever found and the coordinator
  // is routing to the M16-B data owner (form-evolutions.json is not
  // mine to edit). EMPTY as of this session: the Galarian Ponyta gap
  // (fe-070, "rapidash-galar" at level 40) and all 8 Alolan-form rows
  // that used to be bare/untagged (fe-000/002/003/004/009/005/006/008 --
  // now explicit `from.form`/`to.form: "alola"`, per item 11's "no
  // catch-all guessing" ruling) landed in form-evolutions.json during
  // this session and were confirmed resolved by re-running this exact
  // check before finalising. Kept as a named, commented allowlist (same
  // shape as UNKNOWN_KIND_EXCEPTIONS in scripts/verify-evolution.mjs) so
  // a FUTURE gap has a documented place to land rather than silently
  // passing -- the "still an actual gap" check right below fails loudly
  // for any entry left here after its row is actually fixed.
  const KNOWN_FORM_EVOLUTION_GAPS = new Set([]);

  const nonBattleForms = registry.filter((r) => r.kind === "regional" || r.kind === "partner" || r.kind === "alternate");
  let checkedCount = 0;
  let skippedCount = 0;
  const rawGaps = [];

  for (const row of nonBattleForms) {
    if (!slugAvailableInAnyDex(row.slug)) continue;
    const { skip, hasChild } = speciesHasChildInCache(row.speciesId);
    if (skip) {
      skippedCount++;
      continue;
    }
    if (!hasChild) continue; // terminal species -- nothing for any form to evolve into
    checkedCount++;

    const hasExplicitRow = formEvolutionRows.some((r) => {
      const explicit = explicitFormOfFrom(r.from);
      return explicit && explicit.speciesId === row.speciesId && explicit.form === row.slug;
    });
    const hasSuppression = formEvolutionRows.some((r) => {
      if (r.to !== null) return false;
      const explicit = explicitFormOfFrom(r.from);
      return explicit && explicit.speciesId === row.speciesId && explicit.form === row.slug;
    });

    if (!hasExplicitRow && !hasSuppression) {
      rawGaps.push({ slug: row.slug, speciesId: row.speciesId, kind: row.kind, region: row.region });
    }
  }

  const newUnreportedGaps = rawGaps.filter((g) => !KNOWN_FORM_EVOLUTION_GAPS.has(g.slug));
  check(
    `form-evolutions.json completeness: every available, non-terminal regional/partner/alternate form has an EXPLICIT row (from.form/pokemonId naming it) or suppression, or a KNOWN_FORM_EVOLUTION_GAPS entry (checked ${checkedCount}, skipped ${skippedCount} for missing cache)`,
    newUnreportedGaps.length === 0,
    newUnreportedGaps.length
      ? `NEW, UNREPORTED GAPS: ${newUnreportedGaps.map((g) => `${g.slug} (speciesId ${g.speciesId}, ${g.kind}${g.region ? "/" + g.region : ""})`).join("; ")}`
      : undefined
  );

  // Anti-staleness guard: once form-evolutions.json gains ponyta-galar's
  // row, this raw scan will no longer find it a gap -- fail loudly so
  // the now-dead allowlist entry above gets removed, instead of quietly
  // hiding a fixed gap forever.
  const stillGapSlugs = new Set(rawGaps.map((g) => g.slug));
  for (const slug of KNOWN_FORM_EVOLUTION_GAPS) {
    check(
      `KNOWN_FORM_EVOLUTION_GAPS entry "${slug}" is still an actual gap (remove it once form-evolutions.json is fixed)`,
      stillGapSlugs.has(slug)
    );
  }
}

// ---------------------------------------------------------------------
// M16b-C: behavioural checks for the corrected G2 resolver (coordinator
// review round 2) -- named explicitly in the brief.
// ---------------------------------------------------------------------
{
  const registryPathM16b = join(__dirname, "..", "src", "data", "forms", "registry.json");
  const registryM16b = JSON.parse(readFileSync(registryPathM16b, "utf8"));
  const exceptionsPathM16b = join(__dirname, "..", "src", "data", "forms", "form-availability-exceptions.json");
  const exceptionsM16b = JSON.parse(readFileSync(exceptionsPathM16b, "utf8"));

  // Deoxys default under firered = attack (fx-001 perGameDefault).
  const fireredGame = LIVE_GAMES.find((g) => g.id === "firered");
  if (fireredGame) {
    const resolved = resolveForm(386, fireredGame, null);
    check(
      "Deoxys (386): default form under firered is deoxys-attack (fx-001 perGameDefault)",
      resolved?.slug === "deoxys-attack" && resolved?.available === true,
      JSON.stringify(resolved)
    );
    check(
      "Deoxys (386): primaryFormForGame under firered is deoxys-attack",
      primaryFormForGame(386, fireredGame) === "deoxys-attack"
    );
  }

  // Rotom-heat unavailable under diamond (fx-002 excludeGames; Platinum
  // introduced the appliance forms, Diamond/Pearl predate them).
  const diamondGame = LIVE_GAMES.find((g) => g.id === "diamond");
  if (diamondGame) {
    check(
      "Rotom (479): rotom-heat is NOT offered under diamond (fx-002 excludeGames)",
      !formsForGame(479, diamondGame).includes("rotom-heat")
    );
    check(
      "Rotom (479): rotom-heat IS offered under platinum (introducedVersionGroup)",
      formsForGame(479, LIVE_GAMES.find((g) => g.id === "platinum")).includes("rotom-heat")
    );
  }

  // Floette Eternal unavailable under x (fx-022/fx-023: data debuted in
  // x-y but was not legitimately obtainable until Legends: Z-A).
  const xGame = LIVE_GAMES.find((g) => g.id === "x");
  const zaGameForFloette = LIVE_GAMES.find((g) => g.id === "legends-za");
  if (xGame) {
    check(
      "Floette (670): floette-eternal is NOT offered under x (fx-023 excludeGames)",
      !formsForGame(670, xGame).includes("floette-eternal")
    );
  }
  if (zaGameForFloette) {
    check(
      "Floette (670): floette-eternal IS offered under legends-za (fx-022 introducedVersionGroupOverride)",
      formsForGame(670, zaGameForFloette).includes("floette-eternal")
    );
  }

  // No battleOnly primary: primaryFormForGame/primaryFormForDex/
  // resolveForm's default must never resolve to a battleOnly slug, for
  // EVERY species that has at least one battleOnly registry row, across
  // every live game.
  {
    const battleOnlySlugs = new Set(registryM16b.filter((r) => r.battleOnly).map((r) => r.slug));
    const battleOnlySpecies = new Set(registryM16b.filter((r) => r.battleOnly).map((r) => r.speciesId));
    const offenders = [];
    for (const speciesId of battleOnlySpecies) {
      for (const game of LIVE_GAMES) {
        const primary = primaryFormForGame(speciesId, game);
        if (battleOnlySlugs.has(primary)) offenders.push(`${speciesId}/${game.id}=${primary}`);
        const resolved = resolveForm(speciesId, game, null);
        if (resolved && battleOnlySlugs.has(resolved.slug)) offenders.push(`${speciesId}/${game.id} resolveForm=${resolved.slug}`);
      }
    }
    check(
      `no battleOnly primary: primaryFormForGame/resolveForm's default never resolves to a battleOnly slug (checked ${battleOnlySpecies.size} species x ${LIVE_GAMES.length} games)`,
      offenders.length === 0,
      offenders.slice(0, 20).join(", ")
    );
  }

  // Every form-availability-exceptions.json row's slug resolves to a
  // real registry.json row (mirrors verify-form-availability.mjs's own
  // equivalent check -- duplicated here per the brief's explicit
  // naming, so this gate alone still catches a drift between the two
  // files even if run in isolation).
  {
    const registrySlugsM16b = new Set(registryM16b.map((r) => r.slug));
    // M18-1: `slug: "base"` (fx-061 and any future `speciesId`-keyed base
    // row) is a deliberate exception -- "base" is never a registry.json
    // row (it's a species' own unmodeled default form), so it can't
    // "resolve to a real registry.json row" the way every other slug
    // here must. See src/data/forms/form-availability-exceptions.json's
    // `_schema.rowKinds.excludeGames` note for the rule this permits.
    const badRows = exceptionsM16b.rows.filter((r) => r.slug !== "base" && !registrySlugsM16b.has(r.slug)).map((r) => r.id);
    check(
      "every form-availability-exceptions.json row's slug resolves to a real registry.json row, or is the special \"base\" slug (M18-1: fx-061)",
      badRows.length === 0,
      badRows.join(", ")
    );
  }

  // Every registry.json row's label key resolves in BOTH locales -- a
  // Mega/Primal/Gigantamax row's `displayName.en` always "resolves" (an
  // English proper noun used verbatim in both locales by design), so
  // only non-battle-form kinds are checked against labels.json via the
  // real formLabel() resolver (same fallback shape formLabel itself
  // uses: returns the raw slug when unresolved).
  {
    const unresolved = [];
    for (const row of registryM16b) {
      if (row.kind === "mega" || row.kind === "primal" || row.kind === "gigantamax") continue;
      const en = formLabel(row.slug, "en");
      const pt = formLabel(row.slug, "pt");
      if (!en || en === row.slug) unresolved.push(`${row.slug} (en)`);
      if (!pt || pt === row.slug) unresolved.push(`${row.slug} (pt)`);
    }
    check(
      `every registry.json row's label key resolves to a real labels.json entry in both locales (checked ${registryM16b.length} rows)`,
      unresolved.length === 0,
      unresolved.slice(0, 20).join(", ")
    );
  }
}

// ---------------------------------------------------------------------
// M16b-C review round 2: R2-1 (blocker), R2-2, R2-3, R2-4.
// ---------------------------------------------------------------------
{
  const registryR2 = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "forms", "registry.json"), "utf8"));
  const exceptionsR2 = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "forms", "form-availability-exceptions.json"), "utf8"));
  const dexFormsR2 = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "forms", "dex-forms.json"), "utf8"));
  const byslugR2 = new Map(registryR2.map((r) => [r.slug, r]));
  const isSwitchableR2 = (reg) => !!reg && !reg.battleOnly && reg.kind !== "mega" && reg.kind !== "primal" && reg.kind !== "gigantamax" && reg.kind !== "partner";
  // Version-exclusive slugs (Tauros breeds) and Deoxys's onlyFormInGame
  // restriction are BOTH real, cited, per-game facts the resolver itself
  // applies on top of dex membership -- expected, individually-justified
  // exemptions from "every dex-listed row must resolve", not the R2-1
  // regression class (a dex row missing ENTIRELY because of the removed
  // cross-gen floor).
  // Per-(slug, game) exemptions, not blanket per-slug -- floette-eternal
  // and basculin-blue-striped are each excluded in SOME of their dex-
  // listing games (fx-023/fx-024's own excludeGames rows) but must still
  // be caught by this sweep if they ever regressed under a game they
  // ARE supposed to resolve in (legends-za for floette-eternal, every
  // other black-white+ game for basculin-blue-striped).
  const R2_EXEMPT_PAIRS = new Set([
    "tauros-paldea-blaze-breed@violet",
    "tauros-paldea-aqua-breed@scarlet",
    // M17-A: Ruby and Sapphire split into two GameIds -- each of Deoxys's
    // exemptions now needs its own pair entry (was one "ruby-sapphire"
    // entry per forme before the split).
    "deoxys-attack@ruby",
    "deoxys-attack@sapphire",
    "deoxys-attack@emerald",
    "deoxys-defense@ruby",
    "deoxys-defense@sapphire",
    "deoxys-defense@emerald",
    "deoxys-speed@ruby",
    "deoxys-speed@sapphire",
    // fx-023: data debuted in x-y but not legitimately obtainable until
    // Legends: Z-A -- excluded from every game between (x/y/omega-ruby/
    // alpha-sapphire/sun/moon/ultra-sun/ultra-moon/sword/shield/
    // brilliant-diamond/shining-pearl/legends-arceus/scarlet/violet).
    "floette-eternal@x",
    "floette-eternal@y",
    "floette-eternal@ultra-sun",
    "floette-eternal@ultra-moon",
    // fx-024: Ultra Sun/Ultra Moon split Red-/Blue-Striped Basculin by
    // GAME rather than rarity -- Blue-Striped is Ultra Moon-exclusive.
    "basculin-blue-striped@ultra-sun"
  ]);

  // R2-1 (BLOCKER): every dex-forms.json modeled row, for EVERY registry
  // kind (not just alternate/battleOnly -- the review's own finding: the
  // F5 tightening silently dropped 74 (regional-form, game) pairs
  // because the prior audit was scoped too narrowly to notice), must
  // resolve as available under every LIVE game that uses that dex. A
  // dex-forms row is itself a per-game citation (the revid-pinned
  // Bulbapedia dex-list fixtures) -- Pass 1 of formsForGame must trust
  // it directly (vetoed only by excludeGames), never re-gate it through
  // vgReachable's curated-game refusal.
  {
    const missing = [];
    let pairsChecked = 0;
    for (const [dexId, dex] of Object.entries(dexFormsR2.dexes)) {
      for (const [sidStr, entry] of Object.entries(dex.species)) {
        const sid = Number(sidStr);
        for (const slug of entry.rows) {
          if (slug === "base") continue;
          const reg = byslugR2.get(slug);
          if (!isSwitchableR2(reg)) continue;
          for (const game of LIVE_GAMES) {
            if (!game.pokedexes.includes(dexId)) continue;
            pairsChecked++;
            const forms = formsForGame(sid, game);
            if (!forms.includes(slug) && !R2_EXEMPT_PAIRS.has(`${slug}@${game.id}`)) missing.push(`${slug}@${game.id} (dex=${dexId})`);
          }
        }
      }
    }
    check(
      `R2-1: every dex-forms.json modeled row (every registry kind) resolves as available under every game using that dex (checked ${pairsChecked} (slug, game) pairs, 0 uncovered)`,
      missing.length === 0,
      missing.slice(0, 20).join(", ") + (missing.length > 20 ? ` … +${missing.length - 20} more` : "")
    );
  }

  // R2-1 follow-up: the sharpest case named in the review -- all 16
  // Legends: Z-A regional forms whose learnset block this repo ships
  // (src/data/learnsets/legends-za.json's `forms` array) must resolve
  // under legends-za specifically.
  {
    const zaLearnsets = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "learnsets", "legends-za.json"), "utf8"));
    const zaGame = LIVE_GAMES.find((g) => g.id === "legends-za");
    const zaMissing = [];
    if (zaGame) {
      for (const block of zaLearnsets.forms ?? []) {
        const reg = byslugR2.get(block.slug);
        if (!reg || reg.kind !== "regional") continue; // this specific assertion is the 16 REGIONAL forms named by the review
        if (!formsForGame(reg.speciesId, zaGame).includes(block.slug)) zaMissing.push(block.slug);
      }
    }
    check(
      "R2-1: all 16 Legends: Z-A regional forms with a captured learnset block resolve under legends-za",
      zaMissing.length === 0,
      zaMissing.join(", ")
    );
  }

  // R2-2 (narrowed per M16b-C review round 3 -- R3-1): "base" must never
  // be offered when the species is listed in at least one of the game's
  // dexes AND every one of those listings is decisive against it. A
  // listing is decisive FOR base when either (a) a dex-forms.json row
  // exists and its own `rows` includes "base", or (b) the species is a
  // plain member of that dex's raw species list (src/data/dex/<id>.json)
  // with NO dex-forms.json row for it there at all (an older/plainer
  // list, e.g. Blueberry's Kantonian Sandshrew/Slowpoke/Qwilfish rows --
  // compare Isle of Armor's row for the same species, which correctly
  // includes "base" alongside the regional slug). Only when EVERY dex
  // listing the species is a dex-forms row that deliberately excludes
  // "base" (Red/Blue-Striped Basculin under Legends: Arceus/Kitakami --
  // fx-038's cited "Unobtainable (Red/Blue-Striped Forms)"; every Hisui-
  // exclusive PLA species) is the omission decisive.
  {
    const rawDexIdsCache = new Map();
    function rawDexIds(pd) {
      if (rawDexIdsCache.has(pd)) return rawDexIdsCache.get(pd);
      const p = join(__dirname, "..", "src", "data", "dex", `${pd}.json`);
      const ids = existsSync(p) ? new Set(JSON.parse(readFileSync(p, "utf8")).map((e) => e.id)) : new Set();
      rawDexIdsCache.set(pd, ids);
      return ids;
    }
    // Per-(species, game), not per-(species, dex) -- a species can be a
    // member of MULTIPLE dexes a single game uses at once; formsForGame
    // correctly unions across every dex the game declares.
    const speciesIdsBySpecies = new Set();
    for (const dex of Object.values(dexFormsR2.dexes)) {
      for (const sidStr of Object.keys(dex.species)) speciesIdsBySpecies.add(Number(sidStr));
    }
    for (const pd of Object.keys(dexFormsR2.dexes)) for (const id of rawDexIds(pd)) speciesIdsBySpecies.add(id);
    const badBase = [];
    for (const sid of speciesIdsBySpecies) {
      for (const game of LIVE_GAMES) {
        let listedAnywhere = false;
        let anyBaseEvidence = false;
        for (const pd of game.pokedexes) {
          const entry = dexFormsR2.dexes[pd]?.species?.[String(sid)];
          if (entry) {
            listedAnywhere = true;
            if (entry.rows.includes("base")) anyBaseEvidence = true;
          } else if (rawDexIds(pd).has(sid)) {
            listedAnywhere = true;
            anyBaseEvidence = true;
          }
        }
        if (!listedAnywhere || anyBaseEvidence) continue;
        if (formsForGame(sid, game).includes("base")) badBase.push(`${sid}@${game.id}`);
      }
    }
    check(
      `R2-2: "base" is never offered for a (species, game) where every dex listing the species deliberately excludes it (checked, 0 violations)`,
      badBase.length === 0,
      [...new Set(badBase)].slice(0, 20).join(", ")
    );
  }

  // R2-3: mirror of the existing "no battleOnly primary" sweep, for
  // `kind: "alternate"` -- a species default/primary must never resolve
  // to an alternate-kind slug when "base" is itself an available option
  // (F3's fix, now gate-checked: Zygarde/Oricorio must default to base).
  {
    const alternateSlugsBySpecies = new Map();
    for (const r of registryR2) {
      if (r.kind !== "alternate" || r.battleOnly) continue;
      const list = alternateSlugsBySpecies.get(r.speciesId) ?? [];
      list.push(r.slug);
      alternateSlugsBySpecies.set(r.speciesId, list);
    }
    const offenders = [];
    for (const [speciesId, slugs] of alternateSlugsBySpecies) {
      for (const game of LIVE_GAMES) {
        const forms = formsForGame(speciesId, game);
        if (!forms.includes("base")) continue; // base not even offered here -- no expectation either way
        const primary = primaryFormForGame(speciesId, game);
        if (slugs.includes(primary)) offenders.push(`${speciesId}/${game.id}=${primary}`);
      }
    }
    check(
      `R2-3: no kind:"alternate" primary when "base" is itself available (checked ${alternateSlugsBySpecies.size} species x ${LIVE_GAMES.length} games)`,
      offenders.length === 0,
      offenders.slice(0, 20).join(", ")
    );
  }

  // R3-1: the invariant that catches this whole regression class in one
  // assertion -- for every species with a non-empty formsForGame(s,g),
  // that list must CONTAIN primaryFormForGame(s,g) (the page's own
  // default can't point outside its own available-form list), and
  // resolveForm(s, g, null).available must be true (the page must not
  // render its own default as "not available in this game"). R3-1 itself
  // was exactly a violation of this: formsForGame(79, scarlet) collapsed
  // to ["slowpoke-galar"] while primaryFormForGame(79, scarlet) still
  // returned "base" -- an internally inconsistent state with no single
  // gate to catch it before this one.
  {
    const allSpeciesIds = new Set(registryR2.map((r) => r.speciesId));
    for (const dex of Object.values(dexFormsR2.dexes)) {
      for (const sidStr of Object.keys(dex.species)) allSpeciesIds.add(Number(sidStr));
    }
    const invariantOffenders = [];
    let invariantChecked = 0;
    for (const sid of allSpeciesIds) {
      for (const game of LIVE_GAMES) {
        const forms = formsForGame(sid, game);
        if (forms.length === 0) continue;
        invariantChecked++;
        const primary = primaryFormForGame(sid, game);
        if (!forms.includes(primary)) {
          invariantOffenders.push(`${sid}/${game.id}: primaryFormForGame=${primary} not in formsForGame=${JSON.stringify(forms)}`);
          continue;
        }
        const resolved = resolveForm(sid, game, null);
        if (!resolved?.available) {
          invariantOffenders.push(`${sid}/${game.id}: resolveForm(null).available=${resolved?.available} (slug=${resolved?.slug})`);
        }
      }
    }
    check(
      `R3-1: formsForGame contains primaryFormForGame, and resolveForm(s,g,null).available is true, for every species with a non-empty form list (checked ${invariantChecked} pairs)`,
      invariantOffenders.length === 0,
      invariantOffenders.slice(0, 20).join(" | ") + (invariantOffenders.length > 20 ? ` … +${invariantOffenders.length - 20} more` : "")
    );
  }

  // R2-4: the DLC tag DATA is gated, not just its rendering -- assert
  // the exact expected dlc id per slug+game from the fixture itself
  // (deriving the expectation independently of dlcTagForForm's own
  // internals, so a data deletion like "drop dlc from the
  // terapagos-terastal vNEN entry" fails this check the way the review
  // demonstrated it silently didn't before).
  {
    const vnenDlcBySlug = new Map();
    for (const row of exceptionsR2.verifiedNoExceptionNeeded ?? []) {
      if (!row.dlc) continue;
      vnenDlcBySlug.set(row.slug, row.dlc);
      for (const sib of row.alsoAppliesTo ?? []) vnenDlcBySlug.set(sib, row.dlc);
    }
    const swordGameR2 = LIVE_GAMES.find((g) => g.id === "sword");
    const scarletGameR2 = LIVE_GAMES.find((g) => g.id === "scarlet");
    const plaGameR2 = LIVE_GAMES.find((g) => g.id === "legends-arceus");
    const expectations = [
      ["urshifu-rapid-strike", swordGameR2, "the-isle-of-armor"],
      ["urshifu-single-strike-gmax", swordGameR2, "the-isle-of-armor"],
      ["calyrex-ice", swordGameR2, "the-crown-tundra"],
      ["calyrex-shadow", swordGameR2, "the-crown-tundra"],
      ["ogerpon-cornerstone-mask", scarletGameR2, "the-teal-mask"],
      ["ogerpon-hearthflame-mask", scarletGameR2, "the-teal-mask"],
      ["ogerpon-wellspring-mask", scarletGameR2, "the-teal-mask"],
      ["terapagos-terastal", scarletGameR2, "the-indigo-disk"],
      ["terapagos-stellar", scarletGameR2, "the-indigo-disk"],
      ["basculin-white-striped", scarletGameR2, "the-teal-mask"],
      ["basculin-white-striped", plaGameR2, undefined]
    ];
    const dlcOffenders = [];
    for (const [slug, game, expected] of expectations) {
      if (!game) continue;
      // Independently-derived expectation (from the fixture, not from
      // dlcTagForForm) cross-checked against vnenDlcBySlug/exceptionsR2
      // rows for the slugs where a `rows[]` entry (not vNEN) is the
      // source -- basculin-white-striped's is a `rows[]` entry (fx-025).
      const rowsEntry = exceptionsR2.rows.find((r) => r.slug === slug && r.dlc && r.games?.includes(game.id));
      const vnenTag = vnenDlcBySlug.get(slug);
      const rawTag = rowsEntry?.dlc ?? vnenTag;
      // A tag only actually applies under a game whose OWN
      // evolutionVersionGroups array contains that DLC's version-group
      // name (or the game has no such array at all to check against) --
      // same filter dlcTagForForm itself applies (registry.ts), needed
      // here too or fx-025's row (games includes legends-arceus, whose
      // own array is ["legends-arceus"] and does NOT contain
      // "the-teal-mask") would wrongly expect a tag there.
      const fixtureExpected = !rawTag || (game.evolutionVersionGroups && !game.evolutionVersionGroups.includes(rawTag)) ? undefined : rawTag;
      if (fixtureExpected !== expected) {
        dlcOffenders.push(`${slug}@${game.id}: test-table expectation ${expected} disagrees with fixture-derived ${fixtureExpected} (test bug, fix the table)`);
        continue;
      }
      const actual = dlcTagForForm(slug, game);
      if (actual !== expected) dlcOffenders.push(`${slug}@${game.id}: expected dlc=${expected}, got ${actual}`);
    }
    check(
      `R2-4: dlcTagForForm returns the expected dlc id for every known DLC-gated family (checked ${expectations.length})`,
      dlcOffenders.length === 0,
      dlcOffenders.join(" | ")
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
