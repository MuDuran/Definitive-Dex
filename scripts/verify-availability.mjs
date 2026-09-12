// Independent QA gate for Sword/Shield post-Crown-Tundra availability.
// The pinned species snapshot and representative move cases deliberately
// live outside the generated runtime datasets.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GAMES } from "@/lib/games.ts";
import { dexMembershipsForGame, highlightedDexMembershipsForGame, requestedDexForGame, resolveDex } from "@/lib/dex.ts";
import { availableSpeciesIdsForGame, existsInGame } from "@/lib/availability.ts";
import { moveForGame, moveForGen, movesForGame } from "@/lib/moves.ts";

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, "..", "src", "data", "species", "sword-shield-availability.json");
const ORACLE_FILE = join(__dirname, "fixtures", "sword-shield-unavailable-oracle.json");
const MOVE_CASES_FILE = join(__dirname, "fixtures", "sword-shield-move-cases.json");
const data = JSON.parse(readFileSync(DATA_FILE, "utf8"));
const oracle = JSON.parse(readFileSync(ORACLE_FILE, "utf8"));
const moveCases = JSON.parse(readFileSync(MOVE_CASES_FILE, "utf8"));

let failures = 0;
const report = [];
function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

function sortedUnique(ids) {
  return Array.isArray(ids) && ids.every(Number.isInteger) && ids.every((id, index) => index === 0 || ids[index - 1] < id);
}

function sameSet(actual, expected) {
  return actual.size === expected.size && [...expected].every((id) => actual.has(id));
}

function exactKeys(candidate, expected) {
  if (candidate == null || typeof candidate !== "object" || Array.isArray(candidate)) return false;
  return JSON.stringify(Object.keys(candidate).sort()) === JSON.stringify([...expected].sort());
}

/**
 * Pure validation for the generated Sword/Shield species artifact.
 * Neither argument is sorted, spliced, annotated, or otherwise mutated.
 */
export function validateAvailabilityArtifact(candidate, pinnedOracle) {
  const diagnostics = [];
  const add = (code, path, message, expected, actual) => {
    diagnostics.push({ code, path, message, expected, actual });
  };

  const artifactKeys = ["availableSpeciesIds", "plaOnlyIds", "source", "sourceUnavailableIds"];
  const oracleKeys = ["captureDate", "description", "source", "sourceUnavailableIds"];
  if (!exactKeys(candidate, artifactKeys)) {
    add("artifact-schema", "$", "Availability artifact has unsupported fields or is missing required fields", [...artifactKeys].sort(), candidate && typeof candidate === "object" ? Object.keys(candidate).sort() : typeof candidate);
  }
  if (!exactKeys(pinnedOracle, oracleKeys)) {
    add("oracle-schema", "pinnedOracle", "Pinned oracle has unsupported fields or is missing required fields", [...oracleKeys].sort(), pinnedOracle && typeof pinnedOracle === "object" ? Object.keys(pinnedOracle).sort() : typeof pinnedOracle);
  }

  const expectedSource = "https://pokemondb.net/sword-shield/unobtainable";
  if (pinnedOracle?.source !== expectedSource) {
    add("oracle-source", "pinnedOracle.source", "Pinned oracle must retain the independent PokémonDB source URL", expectedSource, pinnedOracle?.source);
  }
  if (pinnedOracle?.captureDate !== "2026-09-11") {
    add("oracle-capture-date", "pinnedOracle.captureDate", "Pinned oracle capture date must remain frozen", "2026-09-11", pinnedOracle?.captureDate);
  }
  if (typeof pinnedOracle?.description !== "string" || !/frozen/i.test(pinnedOracle.description) || !/independent/i.test(pinnedOracle.description) || !/241/.test(pinnedOracle.description)) {
    add("oracle-description", "pinnedOracle.description", "Pinned oracle description must identify the frozen independent 241-row snapshot", "description containing frozen, independent, and 241", pinnedOracle?.description);
  }

  const oracleIds = Array.isArray(pinnedOracle?.sourceUnavailableIds) ? pinnedOracle.sourceUnavailableIds : [];
  if (oracleIds.length !== 241) {
    add("oracle-unavailable-count", "pinnedOracle.sourceUnavailableIds", "Pinned oracle must contain exactly 241 unavailable rows", 241, oracleIds.length);
  }
  if (!sortedUnique(oracleIds)) {
    add("oracle-unavailable-order", "pinnedOracle.sourceUnavailableIds", "Pinned oracle IDs must be sorted unique integers", "strictly ascending unique integers", oracleIds);
  }
  if (!oracleIds.every((id) => Number.isInteger(id) && id >= 1 && id <= 905)) {
    add("oracle-unavailable-bounds", "pinnedOracle.sourceUnavailableIds", "Pinned oracle IDs must be bounded to #1-905", "all IDs in [1,905]", oracleIds);
  }

  if (candidate?.source !== pinnedOracle?.source) {
    add("source", "source", "Artifact source must match the pinned oracle source", pinnedOracle?.source, candidate?.source);
  }

  const sourceUnavailableIds = Array.isArray(candidate?.sourceUnavailableIds) ? candidate.sourceUnavailableIds : [];
  if (!sortedUnique(sourceUnavailableIds)) {
    add("source-unavailable-order", "sourceUnavailableIds", "Serialized source unavailable IDs must be sorted unique integers", "strictly ascending unique integers", sourceUnavailableIds);
  }
  if (!sourceUnavailableIds.every((id) => Number.isInteger(id) && id >= 1 && id <= 905)) {
    add("source-unavailable-bounds", "sourceUnavailableIds", "Serialized source unavailable IDs must be bounded to #1-905", "all IDs in [1,905]", sourceUnavailableIds);
  }
  if (JSON.stringify(sourceUnavailableIds) !== JSON.stringify(oracleIds)) {
    add("source-unavailable-mismatch", "sourceUnavailableIds", "Serialized source list must exactly match the pinned independent snapshot", oracleIds, sourceUnavailableIds);
  }

  const availableIds = Array.isArray(candidate?.availableSpeciesIds) ? candidate.availableSpeciesIds : [];
  if (availableIds.length !== 664) {
    add("available-count", "availableSpeciesIds", "Artifact must contain exactly 664 available species", 664, availableIds.length);
  }
  if (!sortedUnique(availableIds)) {
    add("available-order", "availableSpeciesIds", "Available IDs must be sorted unique integers", "strictly ascending unique integers", availableIds);
  }
  if (!availableIds.every((id) => Number.isInteger(id) && id >= 1 && id <= 898)) {
    add("available-bounds", "availableSpeciesIds", "Available IDs must be bounded to #1-898", "all IDs in [1,898]", availableIds);
  }

  const expectedPlaOnly = [899, 900, 901, 902, 903, 904, 905];
  if (JSON.stringify(candidate?.plaOnlyIds) !== JSON.stringify(expectedPlaOnly)) {
    add("pla-only", "plaOnlyIds", "PLA-only IDs must be exactly #899-905", expectedPlaOnly, candidate?.plaOnlyIds);
  }

  const oracleUnavailable = new Set(oracleIds);
  const availableSet = new Set(availableIds);
  for (let id = 1; id <= 898; id++) {
    if (!oracleUnavailable.has(id) && !availableSet.has(id)) {
      add("missing-allowed-species", "availableSpeciesIds", `Missing allowed species #${id}`, id, null);
    }
    if (oracleUnavailable.has(id) && availableSet.has(id)) {
      add("admitted-unavailable-species", "availableSpeciesIds", `Admitted unavailable species #${id}`, null, id);
    }
  }

  return { ok: diagnostics.length === 0, diagnostics };
}

const dataBeforeValidation = JSON.stringify(data);
const oracleBeforeValidation = JSON.stringify(oracle);
const validation = validateAvailabilityArtifact(data, oracle);
const diagnosticFree = (code) => !validation.diagnostics.some((diagnostic) => diagnostic.code === code);

check("availability artifact validator accepts the checked-in artifact", validation.ok, validation.ok ? "" : JSON.stringify(validation.diagnostics));
check("availability validator is non-mutating", JSON.stringify(data) === dataBeforeValidation && JSON.stringify(oracle) === oracleBeforeValidation);
check("availability dataset has only the supported schema fields", diagnosticFree("artifact-schema"));
check("species oracle has only the supported provenance/schema fields", diagnosticFree("oracle-schema"));
check("species oracle source is the pinned PokémonDB URL", diagnosticFree("oracle-source"));
check("species oracle capture date is 2026-09-11", diagnosticFree("oracle-capture-date"));
check("species oracle describes the frozen independent 241-row snapshot", diagnosticFree("oracle-description"));
check("source oracle has the pinned 241 unavailable rows", diagnosticFree("oracle-unavailable-count"));
check("source oracle IDs are sorted, unique, and bounded", diagnosticFree("oracle-unavailable-order") && diagnosticFree("oracle-unavailable-bounds"));
check("serialized source list matches the pinned oracle", diagnosticFree("source-unavailable-mismatch"));
check("serialized source unavailable list is sorted, unique, and bounded", diagnosticFree("source-unavailable-order") && diagnosticFree("source-unavailable-bounds"));
check("serialized availability has exactly 664 species", diagnosticFree("available-count"));
check("serialized availability is sorted, unique, and bounded to #1-898", diagnosticFree("available-order") && diagnosticFree("available-bounds"));
check("availability is the exact #1-898 complement of the pinned unavailable oracle", diagnosticFree("missing-allowed-species") && diagnosticFree("admitted-unavailable-species"));
check("PLA-only list is exactly #899-905", diagnosticFree("pla-only"));

const missingAllowedMutation = structuredClone(data);
missingAllowedMutation.availableSpeciesIds = missingAllowedMutation.availableSpeciesIds.filter((id) => id !== 252);
const missingAllowedResult = validateAvailabilityArtifact(missingAllowedMutation, oracle);
const expectedMissingAllowedDiagnostic = {
  code: "missing-allowed-species",
  path: "availableSpeciesIds",
  message: "Missing allowed species #252",
  expected: 252,
  actual: null
};
check(
  "mutation: removing allowed #252 produces the specific missing diagnostic",
  missingAllowedResult.diagnostics.some((diagnostic) => JSON.stringify(diagnostic) === JSON.stringify(expectedMissingAllowedDiagnostic)),
  JSON.stringify(missingAllowedResult.diagnostics)
);

const admittedUnavailableMutation = structuredClone(data);
admittedUnavailableMutation.availableSpeciesIds.push(13);
admittedUnavailableMutation.availableSpeciesIds.sort((a, b) => a - b);
const admittedUnavailableResult = validateAvailabilityArtifact(admittedUnavailableMutation, oracle);
const expectedAdmittedUnavailableDiagnostic = {
  code: "admitted-unavailable-species",
  path: "availableSpeciesIds",
  message: "Admitted unavailable species #13",
  expected: null,
  actual: 13
};
check(
  "mutation: admitting unavailable #13 produces the specific admitted diagnostic",
  admittedUnavailableResult.diagnostics.some((diagnostic) => JSON.stringify(diagnostic) === JSON.stringify(expectedAdmittedUnavailableDiagnostic)),
  JSON.stringify(admittedUnavailableResult.diagnostics)
);

const oracleUnavailable = new Set(oracle.sourceUnavailableIds);
const expectedAvailable = new Set();
for (let id = 1; id <= 898; id++) {
  if (!oracleUnavailable.has(id)) expectedAvailable.add(id);
}

const sword = GAMES.find((game) => game.id === "sword");
const shield = GAMES.find((game) => game.id === "shield");
check("Sword and Shield games are registered", !!sword && !!shield);

for (const id of [151, 252, 253, 254, 255, 256, 257, 258, 259, 260, 819, 869]) {
  check(`Sword includes allowed #${id}`, !!sword && existsInGame(id, sword));
  check(`Shield includes allowed #${id}`, !!shield && existsInGame(id, shield));
}
for (const [id, label] of [
  [13, "Weedle"],
  [899, "Wyrdeer"],
  [900, "Kleavor"],
  [901, "Ursaluna"],
  [902, "Basculegion"],
  [903, "Sneasler"],
  [904, "Overqwil"],
  [905, "Enamorus"]
]) {
  check(`Sword excludes unavailable #${id} (${label})`, !!sword && !existsInGame(id, sword));
  check(`Shield excludes unavailable #${id} (${label})`, !!shield && !existsInGame(id, shield));
}

const expectedMoveCaseKeys = ["captureDate", "description", "plaOnlyMoveNames", "removedMoveNames", "source", "usableMoveNames"];
check("move cases fixture has exactly the supported fields", exactKeys(moveCases, expectedMoveCaseKeys));
check("move cases source is recorded", typeof moveCases.source === "string" && moveCases.source.includes("pokemondb.net"));
check("move cases capture date is recorded", moveCases.captureDate === "2026-09-11");
check("move cases description identifies representative non-exhaustive coverage", typeof moveCases.description === "string" && /representative/i.test(moveCases.description) && /not an exhaustive/i.test(moveCases.description));

const moveCategories = [moveCases.usableMoveNames, moveCases.removedMoveNames, moveCases.plaOnlyMoveNames];
const categoriesHaveStrings = moveCategories.every((names) => Array.isArray(names) && names.length > 0 && names.every((name) => typeof name === "string" && name.trim() === name && name.length > 0));
check("move cases categories are nonempty arrays of nonempty trimmed strings", categoriesHaveStrings);
check("move cases retain 3 usable, 3 removed, and 2 PLA-only samples", moveCases.usableMoveNames?.length === 3 && moveCases.removedMoveNames?.length === 3 && moveCases.plaOnlyMoveNames?.length === 2);
const allMoveCaseNames = moveCategories.flat();
check("move case names are unique and categories are disjoint", categoriesHaveStrings && new Set(allMoveCaseNames).size === allMoveCaseNames.length);

if (sword && shield) {
  const swordIds = availableSpeciesIdsForGame(sword);
  const shieldIds = availableSpeciesIdsForGame(shield);
  check("Sword and Shield resolve the same authoritative roster", sameSet(swordIds, expectedAvailable) && sameSet(shieldIds, expectedAvailable));
  check("Mew #151 is National-only (no regional dex memberships)", dexMembershipsForGame(sword, 151).length === 0);
  const overlappingMemberships = [
    { pokedex: "galar", entryNumber: 24 },
    { pokedex: "isle-of-armor", entryNumber: 9 },
    { pokedex: "crown-tundra", entryNumber: 5 }
  ];
  check(
    "Skwovet #819 memberships are ordered Galar/Armor/Crown",
    JSON.stringify(dexMembershipsForGame(sword, 819)) === JSON.stringify(overlappingMemberships)
  );

  check(
    "valid ?dex highlights exactly one overlapping membership",
    highlightedDexMembershipsForGame(sword, 819, "isle-of-armor").length === 1 &&
      highlightedDexMembershipsForGame(sword, 819, "isle-of-armor")[0].pokedex === "isle-of-armor"
  );
  check("invalid ?dex highlights no membership", highlightedDexMembershipsForGame(sword, 819, "bogus").length === 0);
  check("stale ?dex highlights no membership", highlightedDexMembershipsForGame(sword, 819, "kalos-coastal").length === 0);

  check("valid ?dex selects exactly the requested dex", requestedDexForGame(sword, "isle-of-armor") === "isle-of-armor");
  check("invalid ?dex has no highlighted dex", requestedDexForGame(sword, "bogus") === undefined);
  check("stale ?dex has no highlighted dex", requestedDexForGame(sword, "kalos-coastal") === undefined);
  check("invalid ?dex navigation falls back to Galar", resolveDex(sword, "bogus") === "galar");

  const usableNames = new Set(movesForGame(sword).map((move) => move.name));
  check("Sword/Shield catalog has exactly 679 usable moves from the pinned runtime snapshot", usableNames.size === 679, `got ${usableNames.size}`);
  for (const name of moveCases.usableMoveNames ?? []) {
    check(`representative usable move ${name} exists in generic Gen VIII and Sword`, !!moveForGen(name, 8) && !!moveForGame(name, sword) && usableNames.has(name));
  }
  for (const name of moveCases.removedMoveNames ?? []) {
    check(`representative removed move ${name} exists in generic Gen VIII but is filtered from Sword`, !!moveForGen(name, 8) && moveForGame(name, sword) === null && !usableNames.has(name));
  }
  for (const name of moveCases.plaOnlyMoveNames ?? []) {
    check(`representative PLA-only move ${name} exists in generic Gen VIII but is filtered from Sword`, !!moveForGen(name, 8) && moveForGame(name, sword) === null && !usableNames.has(name));
  }
}

// ---------------------------------------------------------------------
// M14-a/M14-e: offline, resolver-level checks for the two new
// GameAvailability rules (national-cap, dex-union) added in M14-0.
// M14-e registered brilliant-diamond/shining-pearl/legends-arceus in
// GAMES, so these now read the REAL registry entries instead of the
// synthetic test doubles M14-a used ahead of registration -- the pinned
// expected numbers (493, 242, the specific species checks) are unchanged.
// ---------------------------------------------------------------------
{
  const bdsp = GAMES.find((g) => g.id === "brilliant-diamond");
  check('GAMES has a "brilliant-diamond" entry', !!bdsp);
  const pla = GAMES.find((g) => g.id === "legends-arceus");
  check('GAMES has a "legends-arceus" entry', !!pla);

  // national-cap: BDSP's rule (M14 plan decision 1) -- a flat 1..493
  // ceiling well below Gen VIII's own 905 species cap.
  check("national-cap: #1 is in (brilliant-diamond, max 493)", existsInGame(1, bdsp));
  check("national-cap: #493 is in (brilliant-diamond, max 493)", existsInGame(493, bdsp));
  check("national-cap: #494 is out (brilliant-diamond, max 493)", !existsInGame(494, bdsp));
  check("national-cap: #899 is out (brilliant-diamond, max 493)", !existsInGame(899, bdsp));
  const bdspAvailable = availableSpeciesIdsForGame(bdsp);
  check("national-cap: available set size == 493", bdspAvailable.size === 493, `got ${bdspAvailable.size}`);

  // dex-union over ["hisui"]: PLA's rule (M14 plan decision 2) -- the
  // Hisui dex is the game's complete, closed roster.
  check("dex-union(hisui): Rowlet (#722) is in", existsInGame(722, pla));
  check("dex-union(hisui): Bulbasaur (#1) is out", !existsInGame(1, pla));
  check("dex-union(hisui): Wyrdeer (#899) is in", existsInGame(899, pla));
  const plaAvailable = availableSpeciesIdsForGame(pla);
  const hisuiDexPath = join(__dirname, "..", "src", "data", "dex", "hisui.json");
  const hisuiDex = JSON.parse(readFileSync(hisuiDexPath, "utf8"));
  check(
    "dex-union(hisui): available set size == hisui.json length",
    plaAvailable.size === hisuiDex.length,
    `available=${plaAvailable.size} hisui.json=${hisuiDex.length}`
  );
  // Pinned literal (review follow-up): the check above compares against
  // hisui.json's OWN length, so a dropped row would keep both sides in
  // lockstep and stay green. Pin the independently-known expected count
  // (== verify-dex.mjs's `expectedCount: 242` for the hisui dex) so a
  // shrunk/grown hisui.json is caught even though it agrees with itself.
  check(
    "dex-union(hisui): available set size == 242 (pinned, == verify-dex expectedCount)",
    plaAvailable.size === 242,
    `got ${plaAvailable.size}`
  );

  // Caching: availableSpeciesIdsForGame must return the SAME Set
  // instance on repeat calls for the same game shape (src/lib/
  // availability.ts caches by game.gen / game.availability.max /
  // game.pokedexes.join("|") depending on rule kind).
  check(
    "availableSpeciesIdsForGame caches: national-cap repeat call returns the same Set instance",
    availableSpeciesIdsForGame(bdsp) === bdspAvailable
  );
  check(
    "availableSpeciesIdsForGame caches: dex-union repeat call returns the same Set instance",
    availableSpeciesIdsForGame(pla) === plaAvailable
  );
  // A second, distinct game object with the identical rule shape must
  // also hit the same cache entry (cached by rule content, not by
  // object identity).
  const bdspClone = { ...bdsp, availability: { kind: "national-cap", max: 493 } };
  check(
    "availableSpeciesIdsForGame caches: a distinct object with the same national-cap max reuses the cached Set",
    availableSpeciesIdsForGame(bdspClone) === bdspAvailable
  );
}

// ---------------------------------------------------------------------
// M14-e1 (hardened in the M14-e1 review, F1): hisui-form-species.json /
// galar-form-species.json (the Hisuian/Galarian-form caveat mechanism).
//
// F1 finding: the ORIGINAL version of this gate re-derived its "live"
// cross-check with the exact same `.endsWith("-hisui"/"-galar")`
// predicate the seeder itself used -- so it could never catch a bug IN
// that predicate (and didn't: it missed Darmanitan/555, whose varieties
// are "darmanitan-galar-standard"/"darmanitan-galar-zen", not something
// ending in "-galar"). This gate is now genuinely independent: its pinned
// assertion is checked against scripts/fixtures/regional-forms-<date>.json,
// a FROZEN enumeration of Bulbapedia's "Regional form" article's own list
// table (parsed from that page's wikitext by a human/one-off script run,
// not by re-running the seeder's PokeAPI-varieties predicate) intersected
// with the relevant dex id sets. The live PokeAPI re-derivation below
// (skippable with --offline) is a THIRD, corroborating source using the
// corrected segment-boundary predicate -- kept because it catches PokeAPI
// data churn the frozen fixture wouldn't, but no longer the only check.
// ---------------------------------------------------------------------
{
  const hisuiFormPath = join(__dirname, "..", "src", "data", "forms", "hisui-form-species.json");
  const galarFormPath = join(__dirname, "..", "src", "data", "forms", "galar-form-species.json");
  const hisuiForm = JSON.parse(readFileSync(hisuiFormPath, "utf8"));
  const galarForm = JSON.parse(readFileSync(galarFormPath, "utf8"));
  const hisuiFormIds = hisuiForm.map((e) => e.id);

  const isSortedUniqueIntArray = (arr) =>
    Array.isArray(arr) && arr.every(Number.isInteger) && arr.every((id, i) => i === 0 || arr[i - 1] < id);
  check(
    "hisui-form-species.json is an array of {id, variety}, sorted/deduplicated by id",
    Array.isArray(hisuiForm) &&
      hisuiForm.every((e) => Number.isInteger(e.id) && typeof e.variety === "string" && e.variety.length > 0) &&
      isSortedUniqueIntArray(hisuiFormIds)
  );
  check(
    "every hisui-form-species.json variety contains a 'hisui' name segment (matches the seeder's corrected predicate)",
    hisuiForm.every((e) => /(^|-)hisui(-|$)/.test(e.variety)),
    `offenders=${JSON.stringify(hisuiForm.filter((e) => !/(^|-)hisui(-|$)/.test(e.variety)))}`
  );
  check("galar-form-species.json is a sorted, deduplicated array of ids", isSortedUniqueIntArray(galarForm));

  const hisuiDex = JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "dex", "hisui.json"), "utf8"));
  const hisuiDexIds = new Set(hisuiDex.map((e) => e.id));
  const galarDexIds = new Set(
    ["galar", "isle-of-armor", "crown-tundra"].flatMap((f) =>
      JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "dex", `${f}.json`), "utf8")).map((e) => e.id)
    )
  );

  // Independent source: the frozen Bulbapedia fixture, intersected with
  // the relevant dex id sets (a Bulbapedia-listed regional form whose
  // species isn't in this project's dex data shouldn't be expected to
  // appear in the seeded file either -- see F1's discussion).
  const FIXTURE_PATH = join(__dirname, "fixtures", "regional-forms-2026-09-12.json");
  const fixture = JSON.parse(readFileSync(FIXTURE_PATH, "utf8"));
  check("regional-forms fixture is present and has a source URL + capture date", !!fixture.source && !!fixture.captureDate);
  const expectedHisuiFromFixture = fixture.hisuiFormSpeciesIds.filter((id) => hisuiDexIds.has(id));
  const expectedGalarFromFixture = fixture.galarFormSpeciesIds.filter((id) => galarDexIds.has(id));
  check(
    "hisui-form-species.json ids equal the Bulbapedia fixture ∩ hisui.json (independent source)",
    sameSet(new Set(hisuiFormIds), new Set(expectedHisuiFromFixture)),
    `got=${JSON.stringify(hisuiFormIds)} fixture∩dex=${JSON.stringify(expectedHisuiFromFixture)}`
  );
  check(
    "galar-form-species.json ids equal the Bulbapedia fixture ∩ the three Galar dexes (independent source)",
    sameSet(new Set(galarForm), new Set(expectedGalarFromFixture)),
    `got=${JSON.stringify(galarForm)} fixture∩dex=${JSON.stringify(expectedGalarFromFixture)}`
  );
  // Named regression check for the specific F1 bug (Darmanitan/555).
  check("galar-form-species.json includes Darmanitan (555) -- the F1 regression", galarForm.includes(555));

  // Every id in these lists must actually be a member of the relevant
  // dex(es) -- a stale id (species removed from the dex, or never
  // belonged) would misfire the detail-page caveat for a game where the
  // species doesn't even appear.
  check(
    "every hisui-form-species.json id is a member of src/data/dex/hisui.json",
    hisuiFormIds.every((id) => hisuiDexIds.has(id)),
    `offenders=${JSON.stringify(hisuiFormIds.filter((id) => !hisuiDexIds.has(id)))}`
  );
  check(
    "every galar-form-species.json id is a member of one of the three Galar dexes",
    galarForm.every((id) => galarDexIds.has(id)),
    `offenders=${JSON.stringify(galarForm.filter((id) => !galarDexIds.has(id)))}`
  );

  if (OFFLINE) {
    report.push("SKIPPED (offline): hisui/galar-form-species live PokeAPI re-derivation cross-check");
  } else {
    // Corrected segment-boundary predicate (matches scripts/seed-form-
    // species.mjs's fix) -- NOT `.endsWith(...)`, so this re-derivation
    // itself would have caught the F1 bug rather than reproducing it.
    const rederiveFormIds = async (ids, segment) => {
      const regex = new RegExp(`(^|-)${segment}(-|$)`);
      const found = [];
      let idx = 0;
      const list = Array.from(ids);
      async function worker() {
        while (idx < list.length) {
          const id = list[idx++];
          const res = await fetch(`https://pokeapi.co/api/v2/pokemon-species/${id}`);
          if (!res.ok) continue;
          const species = await res.json();
          if (species.varieties.some((v) => regex.test(v.pokemon.name))) found.push(id);
        }
      }
      await Promise.all(Array.from({ length: 8 }, worker));
      return found.sort((a, b) => a - b);
    };
    const liveHisui = await rederiveFormIds(hisuiDexIds, "hisui");
    const liveGalar = await rederiveFormIds(galarDexIds, "galar");
    check(
      "live PokeAPI re-derivation (corrected predicate) of hisui-form-species matches the committed file",
      sameSet(new Set(liveHisui), new Set(hisuiFormIds)),
      `live=${JSON.stringify(liveHisui)} committed=${JSON.stringify(hisuiFormIds)}`
    );
    check(
      "live PokeAPI re-derivation (corrected predicate) of galar-form-species matches the committed file",
      sameSet(new Set(liveGalar), new Set(galarForm)),
      `live=${JSON.stringify(liveGalar)} committed=${JSON.stringify(galarForm)}`
    );
  }
}

console.log(report.join("\n"));
console.log(`\n${report.length} checks run`);
if (failures) {
  console.log(`\n${failures} CHECK(S) FAILED`);
  process.exit(1);
}
console.log("\nALL CHECKS PASSED");
