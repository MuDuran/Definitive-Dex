// QA gate for U6 Part A's ability/move description dataset
// (src/data/descriptions/moves/<vg>.json x22, src/data/descriptions/
// abilities/<vg>.json x15, public/type-icons/*.png x18, public/
// category-icons/*.png x3) and src/lib/descriptions.ts.
//
// Checks (per the U6 plan's "Gate verify:descriptions" section):
//   1. Structural: every expected file exists, JSON shape
//      ({source,capturedAt,versionGroup,entries}), every entry's text is
//      a non-empty string, every `from` is a version group this file's
//      own candidate pool could have produced (21 for moves + the
//      literal "legends-za" for that one file only; 15 for abilities),
//      keys sorted, LF-only with exactly one trailing newline.
//   2. Coverage: every move `movesForGame`/`zaMovesForGame` (src/lib/
//      moves.ts) says is usable in a registered game resolves to a
//      non-null `moveDescription`; every ability of every
//      `gameHasAbilities` game resolves to a non-null `abilityDescription`
//      -- driven through src/lib/descriptions.ts's real exported
//      functions (alias-hook dynamic import), not by re-reading the JSON
//      files directly, so this also exercises the lib's own gating logic.
//   3. Pinned per-file entry counts -- drift detector.
//   4. Fixture manifest equality (scripts/fixtures/descriptions-<date>.json
//      and scripts/fixtures/za-move-descriptions-<date>.json, discovered
//      by directory listing, same N5 pattern verify-learnsets.mjs uses).
//   4b. Z-A compact "pages" fixture (scripts/fixtures/
//      za-move-descriptions-pages-<date>.json -- byte-verbatim matched
//      wikitext line(s) per move, replacing an earlier ~12.2 MB
//      full-page-dump directory per Opus review): every found row's
//      `matchedLines` is independently re-parsed by THIS gate's own
//      token-array parser (not the seeder's raw-index brace scanner) and
//      the result cross-checked against both the fixture's own `zaText`
//      and the committed legends-za.json text, for all 340 rows.
//   5. Consistency oracle for a fixed, NAMED sample (moves: tackle,
//      thunderbolt, curse, hidden-power, raging-fury, body-press;
//      abilities: intimidate, shed-skin, levitate, protosynthesis) across
//      several version groups including two REAL fallback cases found by
//      looking the data up first (see NAMED-CASE EVIDENCE below) --
//      online: independently re-derives from a LIVE re-fetch of the raw
//      PokeAPI record under a cache key distinct from the seeder's own;
//      offline: re-derives from the SAME local cache the seeder read (a
//      drift detector, not an independent oracle -- disclosed, same
//      distinction verify-learnset-index.mjs's own header comment makes).
//      Both branches use THIS gate's own, independently-written
//      `resolveOracle` (a fresh implementation of the fallback-order
//      algorithm, not an import of the seeder's `resolveDescription`).
//   5b. Full offline drift check (--offline only): unlike the 10 NAMED
//      cases above, re-derives EVERY entry in every move- and ability-
//      description file (except legends-za, which is Bulbapedia-derived)
//      from the seeder's own local cache using this gate's own
//      resolveOracle (plus its effect_entries[en].short_effect fallback
//      for the rare ability with no flavor text anywhere) and compares
//      {text, from} exactly. Explicitly a DRIFT DETECTOR OVER THE
//      SEEDER'S OWN CACHE, not an independent oracle -- an edited text
//      outside the 10 named cases is caught here. Kept fast by caching
//      each unique move id / ability name's cache record.
//   6. Official icons: all 21 files exist; manifest sha256/size fields
//      match the on-disk files; type icons are 60x60, category icons are
//      50x40 (read directly from each PNG's IHDR chunk, no image
//      library); docs/OFFICIAL-ICONS.md names every one of the 21 files.
//   7. Z-A move descriptions: legends-za.json entries cross-checked
//      against scripts/fixtures/za-move-descriptions-<date>.json's own
//      per-move found/text record; coverage count matches.
//   8. Every generated/committed file from this task has no CR bytes and
//      exactly one trailing newline.
//
// NAMED-CASE EVIDENCE (looked up in the actual seeded data BEFORE being
// asserted here, not from memory or the plan's prose):
//   - red-blue has ZERO native flavor text for ANY move (matches the
//     plan's own measured fact) -- tackle/red-blue.json resolves to
//     {"text":"A full-body charge attack.","from":"crystal"} (looked up
//     directly; crystal, not gold-silver, is the actual winner --
//     "later vg first" within gen 2 prefers crystal over gold-silver).
//   - brilliant-diamond-shining-pearl has ZERO native ability flavor
//     text (matches the plan's fact) -- intimidate/
//     brilliant-diamond-shining-pearl.json resolves to
//     {"from":"sword-shield"} (looked up directly).
//   - legends-arceus DOES have native move flavor text (unlike BDSP) --
//     thunderbolt/legends-arceus.json resolves to
//     {"from":"legends-arceus"} (looked up directly).
//
// Run with: node --experimental-strip-types --import
// ./scripts/lib/alias-hook.mjs scripts/verify-descriptions.mjs [--offline]

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchJsonCached, CACHE_DIR } from "./lib/cache.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const MOVES_DIR = join(ROOT, "src", "data", "descriptions", "moves");
const ABILITIES_DIR = join(ROOT, "src", "data", "descriptions", "abilities");
const FIXTURES_DIR = join(ROOT, "scripts", "fixtures");
const TYPE_ICON_DIR = join(ROOT, "public", "type-icons");
const CATEGORY_ICON_DIR = join(ROOT, "public", "category-icons");
const MANIFEST_PATH = join(ROOT, "public", "official-icons-manifest.json");
const DOCS_PATH = join(ROOT, "docs", "OFFICIAL-ICONS.md");
const ZA_MOVES_PATH = join(ROOT, "src", "data", "moves", "legends-za.json");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

let failures = 0;
const report = [];
function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

function findFixturePath(prefix) {
  const re = new RegExp(`^${prefix}-\\d{4}-\\d{2}-\\d{2}\\.json$`);
  const candidates = readdirSync(FIXTURES_DIR).filter((f) => re.test(f));
  if (candidates.length === 0) return null;
  candidates.sort();
  return join(FIXTURES_DIR, candidates[candidates.length - 1]);
}

async function main() {
  const { GAMES, gameHasAbilities } = await import(new URL("../src/lib/games.ts", import.meta.url).href);
  const { VERSION_GROUP_GEN } = await import(new URL("../src/lib/version-groups.ts", import.meta.url).href);
  const { movesForGame, zaMovesForGame } = await import(new URL("../src/lib/moves.ts", import.meta.url).href);
  const { moveDescription, abilityDescription, moveDescriptionsForGame, abilityDescriptionsForGame } = await import(
    new URL("../src/lib/descriptions.ts", import.meta.url).href
  );

  function turnBasedVersionGroups() {
    const seen = new Set();
    const order = [];
    for (const game of GAMES) {
      if (game.moveSchema === "real-time") continue;
      if (seen.has(game.versionGroupName)) continue;
      seen.add(game.versionGroupName);
      order.push(game.versionGroupName);
    }
    return order;
  }
  const MOVE_VGS = turnBasedVersionGroups();
  function abilityVersionGroups() {
    const hasAbilitiesByVg = new Map();
    for (const game of GAMES) {
      if (game.moveSchema === "real-time") continue;
      if (!hasAbilitiesByVg.has(game.versionGroupName)) hasAbilitiesByVg.set(game.versionGroupName, false);
      if (gameHasAbilities(game)) hasAbilitiesByVg.set(game.versionGroupName, true);
    }
    return MOVE_VGS.filter((vg) => hasAbilitiesByVg.get(vg) === true);
  }
  const ABILITY_VGS = abilityVersionGroups();

  // --- 1. Structural ------------------------------------------------
  const moveFilesOnDisk = readdirSync(MOVES_DIR).filter((f) => f.endsWith(".json")).sort();
  const expectedMoveFiles = [...MOVE_VGS, "legends-za"].sort();
  check(
    `exactly ${expectedMoveFiles.length} move description files (21 turn-based + legends-za)`,
    JSON.stringify(moveFilesOnDisk) === JSON.stringify(expectedMoveFiles.map((f) => `${f}.json`)),
    `got ${moveFilesOnDisk.join(",")}`
  );
  const abilityFilesOnDisk = readdirSync(ABILITIES_DIR).filter((f) => f.endsWith(".json")).sort();
  const expectedAbilityFiles = [...ABILITY_VGS].sort();
  check(
    `exactly ${expectedAbilityFiles.length} ability description files`,
    JSON.stringify(abilityFilesOnDisk) === JSON.stringify(expectedAbilityFiles.map((f) => `${f}.json`)),
    `got ${abilityFilesOnDisk.join(",")}`
  );

  const moveData = new Map();
  const abilityData = new Map();
  const generatedFiles = [];

  for (const vg of [...MOVE_VGS, "legends-za"]) {
    const path = join(MOVES_DIR, `${vg}.json`);
    generatedFiles.push(path);
    let data;
    try {
      data = JSON.parse(readFileSync(path, "utf8"));
    } catch (e) {
      check(`moves/${vg}.json exists and parses`, false, String(e));
      continue;
    }
    moveData.set(vg, data);
    check(`moves/${vg}.json: versionGroup === filename`, data.versionGroup === vg, `got "${data.versionGroup}"`);
    const names = Object.keys(data.entries);
    check(`moves/${vg}.json: entries keys sorted`, JSON.stringify(names) === JSON.stringify([...names].sort()));
    const allowedFrom = vg === "legends-za" ? new Set(["legends-za"]) : new Set(MOVE_VGS);
    let badText = 0;
    let badFrom = 0;
    for (const name of names) {
      const entry = data.entries[name];
      if (typeof entry.text !== "string" || entry.text.length === 0) badText++;
      if (!allowedFrom.has(entry.from)) badFrom++;
    }
    check(`moves/${vg}.json: every text is a non-empty string`, badText === 0, `${badText} bad`);
    check(`moves/${vg}.json: every "from" is in this file's candidate pool`, badFrom === 0, `${badFrom} bad`);
  }

  for (const vg of ABILITY_VGS) {
    const path = join(ABILITIES_DIR, `${vg}.json`);
    generatedFiles.push(path);
    let data;
    try {
      data = JSON.parse(readFileSync(path, "utf8"));
    } catch (e) {
      check(`abilities/${vg}.json exists and parses`, false, String(e));
      continue;
    }
    abilityData.set(vg, data);
    check(`abilities/${vg}.json: versionGroup === filename`, data.versionGroup === vg, `got "${data.versionGroup}"`);
    const names = Object.keys(data.entries);
    check(`abilities/${vg}.json: entries keys sorted`, JSON.stringify(names) === JSON.stringify([...names].sort()));
    let badText = 0;
    let badFrom = 0;
    for (const name of names) {
      const entry = data.entries[name];
      if (typeof entry.text !== "string" || entry.text.length === 0) badText++;
      if (!ABILITY_VGS.includes(entry.from)) badFrom++;
    }
    check(`abilities/${vg}.json: every text is a non-empty string`, badText === 0, `${badText} bad`);
    check(`abilities/${vg}.json: every "from" is in this file's candidate pool`, badFrom === 0, `${badFrom} bad`);
  }

  // --- 2. Coverage, driven through the real lib -----------------------
  let moveCoverageFailures = 0;
  const moveCoverageDetails = [];
  let abilityCoverageFailures = 0;
  const abilityCoverageDetails = [];
  for (const game of GAMES) {
    if (game.moveSchema === "real-time") {
      for (const move of zaMovesForGame(game)) {
        const d = moveDescription(move.name, game);
        if (!d) {
          moveCoverageFailures++;
          moveCoverageDetails.push(`${game.id}/${move.name}`);
        }
      }
    } else {
      for (const move of movesForGame(game)) {
        const d = moveDescription(move.name, game);
        if (!d) {
          moveCoverageFailures++;
          moveCoverageDetails.push(`${game.id}/${move.name}`);
        }
      }
    }
    if (gameHasAbilities(game)) {
      const gen = game.gen;
      const genData = JSON.parse(readFileSync(join(ROOT, "src", "data", "gen", `gen${gen}.json`), "utf8"));
      const abilityNames = new Set();
      for (const species of genData) for (const a of species.abilities ?? []) abilityNames.add(a.name);
      for (const name of abilityNames) {
        const d = abilityDescription(name, game);
        if (!d) {
          abilityCoverageFailures++;
          abilityCoverageDetails.push(`${game.id}/${name}`);
        }
      }
    } else {
      check(`${game.id}: abilityDescriptionsForGame === {} (no abilities)`, Object.keys(abilityDescriptionsForGame(game)).length === 0);
    }
  }
  check(
    "every move usable in every registered game (movesForGame/zaMovesForGame) resolves to a non-null moveDescription",
    moveCoverageFailures === 0,
    moveCoverageDetails.slice(0, 10).join("; ")
  );
  check(
    "every ability of every gameHasAbilities game resolves to a non-null abilityDescription",
    abilityCoverageFailures === 0,
    abilityCoverageDetails.slice(0, 10).join("; ")
  );

  // Known, disclosed non-coverage: the five gen9 "Torque" moves have zero
  // upstream PokeAPI text and are correctly UNUSABLE in every registered
  // game today (not in scarlet-violet's own moveRoster, and not part of
  // Z-A's separate 340-move roster either) -- so moveDescription's null
  // return for them never surfaces through moveDescriptionsForGame/
  // movesForGame for any real game. Asserted explicitly here rather than
  // left as an unstated assumption behind check 2's clean pass.
  {
    const scarletGame = GAMES.find((g) => g.id === "scarlet");
    const torqueMoves = ["blazing-torque", "combat-torque", "magical-torque", "noxious-torque", "wicked-torque"];
    const stillUnusable = torqueMoves.every((name) => !movesForGame(scarletGame).some((m) => m.name === name));
    check("the 5 no-upstream-text Torque moves remain unusable in Scarlet (moveRoster), so they never break move coverage", stillUnusable);
  }

  // `moveDescriptionsForGame` cross-check: its key set must exactly equal
  // "every name where moveDescription(name, game) is non-null", for a
  // representative game per generation/schema (not all 37 -- the loop
  // above already proved per-move non-null coverage for all of them; this
  // additionally proves the BULK function's own key set matches its
  // single-lookup sibling, not just that each key it DOES return is
  // valid).
  {
    const sampleGameIds = ["red", "crystal", "emerald", "platinum", "black", "x", "sun", "sword", "brilliant-diamond", "legends-arceus", "scarlet", "legends-za"];
    const mismatchGames = [];
    for (const id of sampleGameIds) {
      const game = GAMES.find((g) => g.id === id);
      if (!game) continue;
      const bulk = moveDescriptionsForGame(game);
      const universe = game.moveSchema === "real-time" ? zaMovesForGame(game) : movesForGame(game);
      let ok = true;
      for (const move of universe) {
        const single = moveDescription(move.name, game);
        if ((single !== null) !== Object.hasOwn(bulk, move.name)) ok = false;
        if (single !== null && bulk[move.name]?.text !== single.text) ok = false;
      }
      if (Object.keys(bulk).length !== universe.filter((m) => moveDescription(m.name, game) !== null).length) ok = false;
      if (!ok) mismatchGames.push(id);
    }
    check("moveDescriptionsForGame's key set/values match moveDescription per-name for a representative game sample", mismatchGames.length === 0, mismatchGames.join(","));
  }

  // --- 3. Pinned per-file entry counts (drift detector) ----------------
  // Looked up from this task's own seed run (scripts/fixtures/
  // descriptions-2026-09-19.json / za-move-descriptions-2026-09-19.json),
  // not invented.
  const PINNED_MOVE_COUNTS = {
    "red-blue": 165, yellow: 165, "gold-silver": 251, crystal: 251,
    "ruby-sapphire": 354, emerald: 354, "firered-leafgreen": 354,
    "diamond-pearl": 467, platinum: 467, "heartgold-soulsilver": 467,
    "black-white": 559, "black-2-white-2": 559, "x-y": 621,
    "omega-ruby-alpha-sapphire": 621, "sun-moon": 742, "ultra-sun-ultra-moon": 742,
    "lets-go-pikachu-lets-go-eevee": 742, "sword-shield": 850,
    "brilliant-diamond-shining-pearl": 850, "legends-arceus": 850,
    "scarlet-violet": 914 // 919 gen9 moves minus the 5 no-upstream-text Torque moves
  };
  const PINNED_ABILITY_COUNTS = {
    "ruby-sapphire": 76, emerald: 76, "firered-leafgreen": 76,
    "diamond-pearl": 123, platinum: 123, "heartgold-soulsilver": 123,
    "black-white": 164, "black-2-white-2": 164, "x-y": 186,
    "omega-ruby-alpha-sapphire": 186, "sun-moon": 221, "ultra-sun-ultra-moon": 221,
    "sword-shield": 248, "brilliant-diamond-shining-pearl": 248, "scarlet-violet": 284
  };
  for (const vg of MOVE_VGS) {
    const data = moveData.get(vg);
    if (!data) continue;
    check(`pinned: moves/${vg}.json count === ${PINNED_MOVE_COUNTS[vg]}`, Object.keys(data.entries).length === PINNED_MOVE_COUNTS[vg], `got ${Object.keys(data.entries).length}`);
  }
  for (const vg of ABILITY_VGS) {
    const data = abilityData.get(vg);
    if (!data) continue;
    check(`pinned: abilities/${vg}.json count === ${PINNED_ABILITY_COUNTS[vg]}`, Object.keys(data.entries).length === PINNED_ABILITY_COUNTS[vg], `got ${Object.keys(data.entries).length}`);
  }

  // --- 4. Fixture manifest equality ------------------------------------
  const fixturePath = findFixturePath("descriptions");
  let fixture = null;
  if (fixturePath) {
    try {
      fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
    } catch {
      fixture = null;
    }
  }
  check(`descriptions fixture manifest exists (discovered: ${fixturePath ?? "none found"})`, fixture !== null);
  if (fixture) {
    let mismatches = 0;
    const details = [];
    for (const vg of MOVE_VGS) {
      const data = moveData.get(vg);
      const entry = fixture.moves?.[vg];
      if (!data || !entry) {
        mismatches++;
        details.push(`${vg}: missing`);
        continue;
      }
      const count = Object.keys(data.entries).length;
      const expectedCount = entry.count - (entry.noTextMoveNames?.length ?? 0);
      if (count !== expectedCount) {
        mismatches++;
        details.push(`${vg}: fixture implies ${expectedCount}, got ${count}`);
      }
    }
    check("fixture: per-VG move entry counts match generated files", mismatches === 0, details.slice(0, 10).join("; "));

    let abilityMismatches = 0;
    const abilityDetails = [];
    for (const vg of ABILITY_VGS) {
      const data = abilityData.get(vg);
      const entry = fixture.abilities?.[vg];
      if (!data || !entry) {
        abilityMismatches++;
        abilityDetails.push(`${vg}: missing`);
        continue;
      }
      const count = Object.keys(data.entries).length;
      if (count !== entry.count) {
        abilityMismatches++;
        abilityDetails.push(`${vg}: fixture says ${entry.count}, got ${count}`);
      }
    }
    check("fixture: per-VG ability entry counts match generated files", abilityMismatches === 0, abilityDetails.slice(0, 10).join("; "));
  }

  const zaFixturePath = findFixturePath("za-move-descriptions");
  let zaFixture = null;
  if (zaFixturePath) {
    try {
      zaFixture = JSON.parse(readFileSync(zaFixturePath, "utf8"));
    } catch {
      zaFixture = null;
    }
  }
  check(`za-move-descriptions fixture manifest exists (discovered: ${zaFixturePath ?? "none found"})`, zaFixture !== null);
  const zaData = moveData.get("legends-za");
  if (zaFixture && zaData) {
    check("legends-za.json entry count === fixture's found count", Object.keys(zaData.entries).length === zaFixture.found, `got ${Object.keys(zaData.entries).length}, fixture says ${zaFixture.found}`);
    let mismatches = 0;
    for (const row of zaFixture.entries) {
      if (row.found) {
        const entry = zaData.entries[row.name];
        if (!entry || entry.text !== row.text) mismatches++;
      } else if (zaData.entries[row.name]) {
        mismatches++;
      }
    }
    check("legends-za.json entries match fixture rows exactly (found -> present with same text, missing -> absent)", mismatches === 0, `${mismatches} mismatches`);
  }

  // --- 4b. Z-A compact "pages" fixture -- re-parsed independently -----
  // scripts/fixtures/za-move-descriptions-pages-<date>.json holds, per
  // move, the byte-verbatim matched wikitext line(s) (`matchedLines`) that
  // scripts/seed-za-move-descriptions.mjs extracted its Z-A description
  // from -- replacing an earlier, much heavier per-page full-wikitext
  // dump (Opus review, 2026-09-19: "too heavy for what it proves"). This
  // gate does NOT trust the fixture's own pre-computed `zaText` at face
  // value -- it re-parses `matchedLines` with its OWN, independently
  // written implementation below (a token-array walk, not the seeder's
  // raw-index brace scanner -- same "genuinely different algorithm"
  // discipline as verify-learnsets.mjs's extractBlocksByOffset vs the
  // seeder's extractBlocksByRow) and compares the RESULT against the
  // committed legends-za.json text, so a bug that corrupted BOTH the
  // fixture's `zaText` and the committed file identically would still be
  // caught by this cross-check failing to agree with a correctly-parsed
  // independent derivation.
  function tokenize(text) {
    return text.split(/(\{\{|\}\}|\|)/).filter((t) => t.length > 0);
  }
  // Independently finds the FIRST top-level `{{movedescentry|...}}`
  // template in `joined` via token-array depth tracking (push/pop on a
  // counter per "{{"/"}}" token) rather than the seeder's raw
  // index-and-startsWith walk.
  function reparseMovedescEntry(joined) {
    const marker = "{{movedescentry|";
    const idx = joined.indexOf(marker);
    if (idx === -1) return null;
    const tokens = tokenize(joined.slice(idx + 2)); // skip the entry's own leading "{{"
    let depth = 1; // already inside the movedescentry template
    let out = "";
    let consumedMarkerPipe = false;
    for (const tok of tokens) {
      if (!consumedMarkerPipe) {
        // first token stream starts with "movedescentry" text then "|" --
        // skip everything up through that first top-level "|".
        if (tok === "|" && depth === 1) {
          consumedMarkerPipe = true;
          continue;
        }
        continue;
      }
      if (tok === "{{") {
        depth++;
        out += tok;
      } else if (tok === "}}") {
        depth--;
        if (depth === 0) break;
        out += tok;
      } else {
        out += tok;
      }
    }
    return out;
  }
  function reparseSplitTopLevelPipe(content) {
    const tokens = tokenize(content);
    let depth = 0;
    let out = "";
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok === "{{") {
        depth++;
        out += tok;
      } else if (tok === "}}") {
        depth--;
        out += tok;
      } else if (tok === "|" && depth === 0) {
        return { abbrevPart: out, text: tokens.slice(i + 1).join("") };
      } else {
        out += tok;
      }
    }
    return null;
  }
  const ZA_ABBREV_RE_GATE = /\{\{gameabbrev\d*\|[A-Za-z0-9]*ZA\}\}/;
  function reparseWikitextToPlainText(raw) {
    let t = raw;
    t = t.replaceAll(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1").replaceAll(/\[\[([^\]]*)\]\]/g, "$1");
    t = t.replaceAll(/'''''|'''|''/g, "");
    t = t.replaceAll(/<\/?(sc|small|sup|sub)>/gi, "");
    t = t.replaceAll(/<br\s*\/?>/gi, " ");
    t = t.replaceAll(/\{\{[^{}]*\}\}/g, "");
    t = t.replaceAll("&nbsp;", " ").replaceAll("&amp;", "&").replaceAll("&mdash;", "—").replaceAll("&ndash;", "–");
    return t.replaceAll(/\s+/g, " ").trim();
  }

  const pagesFixturePath = findFixturePath("za-move-descriptions-pages");
  let pagesFixture = null;
  if (pagesFixturePath) {
    try {
      pagesFixture = JSON.parse(readFileSync(pagesFixturePath, "utf8"));
    } catch {
      pagesFixture = null;
    }
  }
  check(`za-move-descriptions-pages compact fixture exists (discovered: ${pagesFixturePath ?? "none found"})`, pagesFixture !== null);
  if (pagesFixture && zaData) {
    check("za-move-descriptions-pages fixture count === 340", pagesFixture.count === 340, `got ${pagesFixture.count}`);
    let reparseFailures = 0;
    let crossCheckFailures = 0;
    const reparseDetails = [];
    for (const [name, row] of Object.entries(pagesFixture.moves)) {
      if (!row.found) {
        if (zaData.entries[name]) {
          reparseFailures++;
          reparseDetails.push(`${name}: fixture says not found but legends-za.json has an entry`);
        }
        continue;
      }
      const joined = row.matchedLines.join("\n");
      const entryContent = reparseMovedescEntry(joined);
      const split = entryContent !== null ? reparseSplitTopLevelPipe(entryContent) : null;
      const isZaRow = !!split && ZA_ABBREV_RE_GATE.test(split.abbrevPart);
      const reparsedText = isZaRow ? reparseWikitextToPlainText(split.text) : null;
      if (!isZaRow || reparsedText === null || reparsedText.length === 0) {
        reparseFailures++;
        reparseDetails.push(`${name}: gate's independent re-parse of matchedLines found no valid ZA row`);
        continue;
      }
      if (reparsedText !== row.zaText) {
        crossCheckFailures++;
        reparseDetails.push(`${name}: gate re-parse "${reparsedText}" !== fixture's own zaText "${row.zaText}"`);
      }
      const committed = zaData.entries[name];
      if (!committed || committed.text !== reparsedText) {
        crossCheckFailures++;
        reparseDetails.push(`${name}: gate re-parse "${reparsedText}" !== committed legends-za.json text "${committed?.text}"`);
      }
    }
    check(
      "every found row's matchedLines independently re-parses to a valid {{gameabbrevN|*ZA}} row (gate's own parser, not the seeder's)",
      reparseFailures === 0,
      reparseDetails.filter((d) => d.includes("no valid")).slice(0, 10).join("; ")
    );
    check(
      "gate's independent re-parse of matchedLines === fixture's own zaText === committed legends-za.json text, for all 340 rows",
      crossCheckFailures === 0,
      reparseDetails.filter((d) => !d.includes("no valid")).slice(0, 10).join("; ")
    );
  }

  // --- 5. Consistency oracle -------------------------------------------
  const CONTROL_CHARS = new RegExp("[" + String.fromCharCode(12) + String.fromCharCode(10) + String.fromCharCode(173) + "]", "g");
  function cleanText(text) {
    return text.replace(CONTROL_CHARS, " ").replace(/ {2,}/g, " ").trim();
  }
  function flavorTextByVg(record) {
    const map = new Map();
    for (const entry of record.flavor_text_entries ?? []) {
      if (entry.language?.name !== "en") continue;
      const vg = entry.version_group?.name;
      if (!vg || map.has(vg)) continue;
      map.set(vg, entry.flavor_text);
    }
    return map;
  }
  function buildFallbackOrder(orderedVgs, targetVg) {
    const gensPresent = [...new Set(orderedVgs.map((vg) => VERSION_GROUP_GEN[vg]))].sort((a, b) => a - b);
    function laterFirstWithinGen(gen) {
      return orderedVgs.filter((vg) => VERSION_GROUP_GEN[vg] === gen).slice().reverse();
    }
    const targetGen = VERSION_GROUP_GEN[targetVg];
    const order = [];
    order.push(...laterFirstWithinGen(targetGen).filter((vg) => vg !== targetVg));
    for (const g of gensPresent.filter((g) => g < targetGen).sort((a, b) => b - a)) order.push(...laterFirstWithinGen(g));
    for (const g of gensPresent.filter((g) => g > targetGen).sort((a, b) => a - b)) order.push(...laterFirstWithinGen(g));
    return order;
  }
  function resolveOracle(record, targetVg, orderedVgs) {
    const byVg = flavorTextByVg(record);
    if (byVg.has(targetVg)) return { text: cleanText(byVg.get(targetVg)), from: targetVg };
    for (const candidate of buildFallbackOrder(orderedVgs, targetVg)) {
      if (byVg.has(candidate)) return { text: cleanText(byVg.get(candidate)), from: candidate };
    }
    return null;
  }

  const MOVE_CASES = [
    { name: "tackle", vg: "red-blue" },
    { name: "thunderbolt", vg: "legends-arceus" },
    { name: "curse", vg: "scarlet-violet" },
    { name: "hidden-power", vg: "scarlet-violet" },
    { name: "raging-fury", vg: "legends-arceus" },
    { name: "body-press", vg: "scarlet-violet" }
  ];
  const ABILITY_CASES = [
    { name: "intimidate", vg: "brilliant-diamond-shining-pearl" },
    { name: "shed-skin", vg: "scarlet-violet" },
    { name: "levitate", vg: "scarlet-violet" },
    { name: "protosynthesis", vg: "scarlet-violet" }
  ];

  async function getMoveRecordId(name) {
    const gen9 = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", "gen9.json"), "utf8"));
    let found = gen9.find((m) => m.name === name);
    if (found) return found.id;
    for (let g = 1; g <= 8; g++) {
      const data = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", `gen${g}.json`), "utf8"));
      found = data.find((m) => m.name === name);
      if (found) return found.id;
    }
    return null;
  }

  if (OFFLINE) {
    report.push("SKIPPED (offline): consistency oracle live re-fetch -- using the seeder's own local cache instead (a drift detector, not an independent oracle -- see this file's header comment)");
    for (const { name, vg } of MOVE_CASES) {
      const id = await getMoveRecordId(name);
      const cachePath = join(CACHE_DIR, `move-${id}.json`);
      if (!existsSync(cachePath)) {
        check(`oracle (offline drift check): move "${name}" cache entry exists`, false);
        continue;
      }
      const record = JSON.parse(readFileSync(cachePath, "utf8"));
      const expected = resolveOracle(record, vg, MOVE_VGS);
      const actual = moveData.get(vg)?.entries[name];
      check(`oracle (offline drift check): move "${name}"/${vg}`, expected && actual && expected.text === actual.text && expected.from === actual.from, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
    for (const { name, vg } of ABILITY_CASES) {
      const cachePath = join(CACHE_DIR, `ability-${name}.json`);
      if (!existsSync(cachePath)) {
        check(`oracle (offline drift check): ability "${name}" cache entry exists`, false);
        continue;
      }
      const record = JSON.parse(readFileSync(cachePath, "utf8"));
      const expected = resolveOracle(record, vg, ABILITY_VGS);
      const actual = abilityData.get(vg)?.entries[name];
      // effect_entries fallback (short_effect) is not modeled by
      // resolveOracle above -- only asserted for cases where a flavor
      // text candidate exists (true for all 4 named cases here).
      check(`oracle (offline drift check): ability "${name}"/${vg}`, expected && actual && expected.text === actual.text && expected.from === actual.from, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  } else {
    for (const { name, vg } of MOVE_CASES) {
      const id = await getMoveRecordId(name);
      const record = await fetchJsonCached(`https://pokeapi.co/api/v2/move/${id}/`, `descriptions-oracle-move-${id}`);
      const expected = resolveOracle(record, vg, MOVE_VGS);
      const actual = moveData.get(vg)?.entries[name];
      check(`oracle (online, independent live fetch): move "${name}"/${vg}`, expected && actual && expected.text === actual.text && expected.from === actual.from, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
    for (const { name, vg } of ABILITY_CASES) {
      const record = await fetchJsonCached(`https://pokeapi.co/api/v2/ability/${name}/`, `descriptions-oracle-ability-${name}`);
      const expected = resolveOracle(record, vg, ABILITY_VGS);
      const actual = abilityData.get(vg)?.entries[name];
      check(`oracle (online, independent live fetch): ability "${name}"/${vg}`, expected && actual && expected.text === actual.text && expected.from === actual.from, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  }

  // --- 5b. Full offline drift check (every PokeAPI-derived entry) -------
  // The named-case oracle above (10 cases) only catches an edited text if
  // it happens to land on one of those names/vgs. This check re-derives
  // EVERY entry in every move-description file (except legends-za.json,
  // which is Bulbapedia-derived, not PokeAPI) and every ability-
  // description file from the seeder's own local cache (CACHE_DIR) using
  // this gate's own resolveOracle, and compares {text, from} exactly
  // against what's committed. This is a DRIFT DETECTOR OVER THE SEEDER'S
  // OWN CACHE -- not an independent oracle (that's what the online named-
  // case branch above does via a live re-fetch) -- same disclosure as
  // this file's header comment and the named-case oracle's own inline
  // note. Runs only under --offline. Kept fast (target < 5s) by resolving
  // each move id / ability name's raw cache record at most once, cached
  // in a Map and shared across every version group that references it --
  // ~919 unique moves and ~284 unique abilities, not one cache read per
  // (name, vg) pair.
  if (OFFLINE) {
    const moveIdByName = new Map();
    const gen9Moves = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", "gen9.json"), "utf8"));
    for (const m of gen9Moves) moveIdByName.set(m.name, m.id);
    function idForMoveName(name) {
      if (moveIdByName.has(name)) return moveIdByName.get(name);
      for (let g = 8; g >= 1; g--) {
        const data = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", `gen${g}.json`), "utf8"));
        const found = data.find((m) => m.name === name);
        if (found) {
          moveIdByName.set(name, found.id);
          return found.id;
        }
      }
      return null;
    }

    const moveCacheById = new Map();
    let driftMismatches = 0;
    let driftMissing = 0;
    const driftDetails = [];
    for (const vg of MOVE_VGS) {
      const data = moveData.get(vg);
      if (!data) continue;
      for (const name of Object.keys(data.entries)) {
        const id = idForMoveName(name);
        if (id === null) {
          driftMissing++;
          driftDetails.push(`move ${name}: no id found in any gen<N>.json`);
          continue;
        }
        let record = moveCacheById.get(id);
        if (record === undefined) {
          const cachePath = join(CACHE_DIR, `move-${id}.json`);
          record = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : null;
          moveCacheById.set(id, record);
        }
        if (!record) {
          driftMissing++;
          driftDetails.push(`move ${name} (id ${id}): no cache entry`);
          continue;
        }
        const expected = resolveOracle(record, vg, MOVE_VGS);
        const actual = data.entries[name];
        if (!expected || expected.text !== actual.text || expected.from !== actual.from) {
          driftMismatches++;
          driftDetails.push(`move ${name}/${vg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
        }
      }
    }

    const abilityCacheByName = new Map();
    for (const vg of ABILITY_VGS) {
      const data = abilityData.get(vg);
      if (!data) continue;
      for (const name of Object.keys(data.entries)) {
        let record = abilityCacheByName.get(name);
        if (record === undefined) {
          const cachePath = join(CACHE_DIR, `ability-${name}.json`);
          record = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : null;
          abilityCacheByName.set(name, record);
        }
        if (!record) {
          driftMissing++;
          driftDetails.push(`ability ${name}: no cache entry`);
          continue;
        }
        let expected = resolveOracle(record, vg, ABILITY_VGS);
        if (expected === null) {
          // No flavor text anywhere for this ability -- the seeder falls
          // back to effect_entries[en].short_effect with `from` set to
          // the TARGET vg itself (src/seed-descriptions.mjs's own
          // usedEffectFallback path). resolveOracle only models the
          // flavor-text fallback chain, so replicate that one extra step
          // here rather than silently skipping the comparison.
          const effect = (record.effect_entries ?? []).find((e) => e.language?.name === "en")?.short_effect ?? null;
          if (effect !== null) expected = { text: cleanText(effect), from: vg };
        }
        const actual = data.entries[name];
        if (!expected || expected.text !== actual.text || expected.from !== actual.from) {
          driftMismatches++;
          driftDetails.push(`ability ${name}/${vg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
        }
      }
    }

    check(
      "full offline drift check: every entry in every move/ability description file (except legends-za, which is Bulbapedia-derived) re-derives via this gate's own resolveOracle to the same {text,from} as committed, using the seeder's own local cache (drift detector, not an independent oracle)",
      driftMismatches === 0 && driftMissing === 0,
      driftDetails.slice(0, 10).join("; ")
    );
  }

  // --- 6. Official icons -------------------------------------------------
  const TYPES = [
    "normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost",
    "steel", "fire", "water", "grass", "electric", "psychic", "ice", "dragon",
    "dark", "fairy"
  ];
  const CATEGORIES = ["physical", "special", "status"];

  function readPngSize(buf) {
    if (buf.length < 24) return null;
    const signature = buf.subarray(0, 8);
    const expected = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (!signature.equals(expected)) return null;
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return { width, height };
  }

  let manifest = null;
  if (existsSync(MANIFEST_PATH)) {
    try {
      manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    } catch {
      manifest = null;
    }
  }
  check("public/official-icons-manifest.json exists and parses", manifest !== null);
  check("official-icons-manifest.json has 21 entries", manifest?.files?.length === 21, `got ${manifest?.files?.length}`);

  const manifestByPath = new Map((manifest?.files ?? []).map((e) => [e.localPath, e]));

  for (const type of TYPES) {
    const path = join(TYPE_ICON_DIR, `${type}.png`);
    const localPath = `public/type-icons/${type}.png`;
    if (!check(`public/type-icons/${type}.png exists`, existsSync(path))) continue;
    const buf = readFileSync(path);
    const size = readPngSize(buf);
    check(`type-icons/${type}.png is 60x60`, size?.width === 60 && size?.height === 60, JSON.stringify(size));
    const entry = manifestByPath.get(localPath);
    check(`manifest has an entry for ${localPath}`, !!entry);
    if (entry) {
      const sha = createHash("sha256").update(buf).digest("hex");
      check(`manifest sha256 matches on-disk file for ${localPath}`, entry.sha256 === sha, `manifest=${entry.sha256} disk=${sha}`);
      check(`manifest width/height matches on-disk file for ${localPath}`, entry.width === size?.width && entry.height === size?.height);
    }
  }
  for (const cat of CATEGORIES) {
    const path = join(CATEGORY_ICON_DIR, `${cat}.png`);
    const localPath = `public/category-icons/${cat}.png`;
    if (!check(`public/category-icons/${cat}.png exists`, existsSync(path))) continue;
    const buf = readFileSync(path);
    const size = readPngSize(buf);
    check(`category-icons/${cat}.png is 50x40`, size?.width === 50 && size?.height === 40, JSON.stringify(size));
    const entry = manifestByPath.get(localPath);
    check(`manifest has an entry for ${localPath}`, !!entry);
    if (entry) {
      const sha = createHash("sha256").update(buf).digest("hex");
      check(`manifest sha256 matches on-disk file for ${localPath}`, entry.sha256 === sha, `manifest=${entry.sha256} disk=${sha}`);
      check(`manifest width/height matches on-disk file for ${localPath}`, entry.width === size?.width && entry.height === size?.height);
    }
  }

  let docsText = null;
  if (existsSync(DOCS_PATH)) docsText = readFileSync(DOCS_PATH, "utf8");
  check("docs/OFFICIAL-ICONS.md exists", docsText !== null);
  if (docsText) {
    let missingFromDocs = 0;
    for (const entry of manifest?.files ?? []) {
      if (!docsText.includes(entry.title)) missingFromDocs++;
    }
    check("docs/OFFICIAL-ICONS.md names every one of the 21 manifest files", missingFromDocs === 0, `${missingFromDocs} missing`);
  }

  // --- 7. Z-A coverage summary -------------------------------------------
  if (zaFixture) {
    const zaMovesFile = JSON.parse(readFileSync(ZA_MOVES_PATH, "utf8"));
    check("za-move-descriptions fixture totalBaseMoves === 340", zaFixture.totalBaseMoves === 340, `got ${zaFixture.totalBaseMoves}`);
    check("za-move-descriptions fixture totalBaseMoves === legends-za.json move count", zaFixture.totalBaseMoves === zaMovesFile.moves.length);
  }

  // --- 8. LF-only, single trailing newline --------------------------------
  const allGeneratedPaths = [...generatedFiles, fixturePath, zaFixturePath, pagesFixturePath, MANIFEST_PATH].filter(Boolean);
  for (const path of allGeneratedPaths) {
    if (path.endsWith(".png")) continue;
    const raw = readFileSync(path, "utf8");
    const hasCr = raw.includes("\r");
    const endsWithSingleNewline = raw.endsWith("\n") && !raw.endsWith("\n\n");
    check(`${path.split(/[\\/]/).pop()}: no CR bytes (LF only)`, !hasCr);
    check(`${path.split(/[\\/]/).pop()}: exactly one trailing newline`, endsWithSingleNewline);
  }
  check("docs/OFFICIAL-ICONS.md: no CR bytes (LF only)", docsText !== null && !docsText.includes("\r"));
  check("docs/OFFICIAL-ICONS.md: exactly one trailing newline", docsText !== null && docsText.endsWith("\n") && !docsText.endsWith("\n\n"));

  // --- Summary ---
  console.log(report.join("\n"));
  const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
  const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
  console.log(`\n${checksRun} checks run, ${skippedCount} skipped${OFFLINE ? " (offline)" : ""}`);
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
