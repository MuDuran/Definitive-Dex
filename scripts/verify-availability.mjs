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
// M14-a: offline, resolver-level checks for the two new GameAvailability
// rules (national-cap, dex-union) added in M14-0. Synthetic Game test
// doubles are built from a REAL game's capabilities (so the shape stays
// honest without hand-duplicating GameCapabilities) -- these test
// doubles are never pushed into GAMES; that stays M14-e's job.
// ---------------------------------------------------------------------
{
  const capabilitiesShape = sword?.capabilities ?? shield?.capabilities;
  check("a real game exists to borrow capabilities shape from", !!capabilitiesShape);

  // national-cap: BDSP's rule (M14 plan decision 1) -- a flat 1..493
  // ceiling well below Gen VIII's own 905 species cap.
  const bdspTestDouble = {
    id: "test-national-cap-bdsp",
    gen: 8,
    region: "sinnoh",
    pokedexes: ["original-sinnoh"],
    versionGroupId: 23,
    versionGroupName: "brilliant-diamond-shining-pearl",
    flavorVersions: [],
    capabilities: capabilitiesShape,
    availability: { kind: "national-cap", max: 493 }
  };
  check("national-cap: #1 is in (BDSP test double, max 493)", existsInGame(1, bdspTestDouble));
  check("national-cap: #493 is in (BDSP test double, max 493)", existsInGame(493, bdspTestDouble));
  check("national-cap: #494 is out (BDSP test double, max 493)", !existsInGame(494, bdspTestDouble));
  check("national-cap: #899 is out (BDSP test double, max 493)", !existsInGame(899, bdspTestDouble));
  const bdspAvailable = availableSpeciesIdsForGame(bdspTestDouble);
  check("national-cap: available set size == 493", bdspAvailable.size === 493, `got ${bdspAvailable.size}`);

  // dex-union over ["hisui"]: PLA's rule (M14 plan decision 2) -- the
  // Hisui dex is the game's complete, closed roster.
  const plaTestDouble = {
    id: "test-dex-union-pla",
    gen: 8,
    region: "hisui",
    pokedexes: ["hisui"],
    versionGroupId: 24,
    versionGroupName: "legends-arceus",
    flavorVersions: [],
    capabilities: capabilitiesShape,
    availability: { kind: "dex-union" },
    closedDex: true
  };
  check("dex-union(hisui): Rowlet (#722) is in", existsInGame(722, plaTestDouble));
  check("dex-union(hisui): Bulbasaur (#1) is out", !existsInGame(1, plaTestDouble));
  check("dex-union(hisui): Wyrdeer (#899) is in", existsInGame(899, plaTestDouble));
  const plaAvailable = availableSpeciesIdsForGame(plaTestDouble);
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
    availableSpeciesIdsForGame(bdspTestDouble) === bdspAvailable
  );
  check(
    "availableSpeciesIdsForGame caches: dex-union repeat call returns the same Set instance",
    availableSpeciesIdsForGame(plaTestDouble) === plaAvailable
  );
  // A second, distinct game object with the identical rule shape must
  // also hit the same cache entry (cached by rule content, not by
  // object identity).
  const bdspTestDoubleClone = { ...bdspTestDouble, availability: { kind: "national-cap", max: 493 } };
  check(
    "availableSpeciesIdsForGame caches: a distinct object with the same national-cap max reuses the cached Set",
    availableSpeciesIdsForGame(bdspTestDoubleClone) === bdspAvailable
  );
}

console.log(report.join("\n"));
console.log(`\n${report.length} checks run`);
if (failures) {
  console.log(`\n${failures} CHECK(S) FAILED`);
  process.exit(1);
}
console.log("\nALL CHECKS PASSED");
