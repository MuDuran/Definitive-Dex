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

// Default config == Sword/Shield's exact historical shape (byte-identical
// behavior to the pre-M15-A1, SS-only version of this validator). A second
// dataset (Scarlet/Violet, below) passes its own config rather than
// widening these literals -- each dataset keeps its own pinned numbers,
// independent of the other's.
const SWORD_SHIELD_CONFIG = {
  expectedSource: "https://pokemondb.net/sword-shield/unobtainable",
  expectedCaptureDate: "2026-09-11",
  expectedUnavailableCount: 241,
  oracleIdBound: 905,
  availableCount: 664,
  availableBound: 898,
  plaOnly: [899, 900, 901, 902, 903, 904, 905]
};

/**
 * Pure validation for a generated curated-availability species artifact
 * against its pinned, independent oracle. Neither argument is sorted,
 * spliced, annotated, or otherwise mutated. `config` carries the
 * dataset-specific pinned numbers (source URL, capture date, expected row
 * counts, id bounds, and whether a Sword/Shield-style `plaOnlyIds` field
 * is expected) -- defaulting to Sword/Shield's own shape so every
 * pre-existing call site (which never passed a third argument) is
 * unaffected.
 */
export function validateAvailabilityArtifact(candidate, pinnedOracle, config = SWORD_SHIELD_CONFIG) {
  const { expectedSource, expectedCaptureDate, expectedUnavailableCount, oracleIdBound, availableCount, availableBound, plaOnly } = config;
  const diagnostics = [];
  const add = (code, path, message, expected, actual) => {
    diagnostics.push({ code, path, message, expected, actual });
  };

  const artifactKeys = plaOnly
    ? ["availableSpeciesIds", "plaOnlyIds", "source", "sourceUnavailableIds"]
    : ["availableSpeciesIds", "source", "sourceUnavailableIds"];
  const oracleKeys = ["captureDate", "description", "source", "sourceUnavailableIds"];
  if (!exactKeys(candidate, artifactKeys)) {
    add("artifact-schema", "$", "Availability artifact has unsupported fields or is missing required fields", [...artifactKeys].sort(), candidate && typeof candidate === "object" ? Object.keys(candidate).sort() : typeof candidate);
  }
  if (!exactKeys(pinnedOracle, oracleKeys)) {
    add("oracle-schema", "pinnedOracle", "Pinned oracle has unsupported fields or is missing required fields", [...oracleKeys].sort(), pinnedOracle && typeof pinnedOracle === "object" ? Object.keys(pinnedOracle).sort() : typeof pinnedOracle);
  }

  if (pinnedOracle?.source !== expectedSource) {
    add("oracle-source", "pinnedOracle.source", "Pinned oracle must retain the independent PokémonDB source URL", expectedSource, pinnedOracle?.source);
  }
  if (pinnedOracle?.captureDate !== expectedCaptureDate) {
    add("oracle-capture-date", "pinnedOracle.captureDate", "Pinned oracle capture date must remain frozen", expectedCaptureDate, pinnedOracle?.captureDate);
  }
  if (typeof pinnedOracle?.description !== "string" || !/frozen/i.test(pinnedOracle.description) || !/independent/i.test(pinnedOracle.description) || !new RegExp(String(expectedUnavailableCount)).test(pinnedOracle.description)) {
    add("oracle-description", "pinnedOracle.description", `Pinned oracle description must identify the frozen independent ${expectedUnavailableCount}-row snapshot`, `description containing frozen, independent, and ${expectedUnavailableCount}`, pinnedOracle?.description);
  }

  const oracleIds = Array.isArray(pinnedOracle?.sourceUnavailableIds) ? pinnedOracle.sourceUnavailableIds : [];
  if (oracleIds.length !== expectedUnavailableCount) {
    add("oracle-unavailable-count", "pinnedOracle.sourceUnavailableIds", `Pinned oracle must contain exactly ${expectedUnavailableCount} unavailable rows`, expectedUnavailableCount, oracleIds.length);
  }
  if (!sortedUnique(oracleIds)) {
    add("oracle-unavailable-order", "pinnedOracle.sourceUnavailableIds", "Pinned oracle IDs must be sorted unique integers", "strictly ascending unique integers", oracleIds);
  }
  if (!oracleIds.every((id) => Number.isInteger(id) && id >= 1 && id <= oracleIdBound)) {
    add("oracle-unavailable-bounds", "pinnedOracle.sourceUnavailableIds", `Pinned oracle IDs must be bounded to #1-${oracleIdBound}`, `all IDs in [1,${oracleIdBound}]`, oracleIds);
  }

  if (candidate?.source !== pinnedOracle?.source) {
    add("source", "source", "Artifact source must match the pinned oracle source", pinnedOracle?.source, candidate?.source);
  }

  const sourceUnavailableIds = Array.isArray(candidate?.sourceUnavailableIds) ? candidate.sourceUnavailableIds : [];
  if (!sortedUnique(sourceUnavailableIds)) {
    add("source-unavailable-order", "sourceUnavailableIds", "Serialized source unavailable IDs must be sorted unique integers", "strictly ascending unique integers", sourceUnavailableIds);
  }
  if (!sourceUnavailableIds.every((id) => Number.isInteger(id) && id >= 1 && id <= oracleIdBound)) {
    add("source-unavailable-bounds", "sourceUnavailableIds", `Serialized source unavailable IDs must be bounded to #1-${oracleIdBound}`, `all IDs in [1,${oracleIdBound}]`, sourceUnavailableIds);
  }
  if (JSON.stringify(sourceUnavailableIds) !== JSON.stringify(oracleIds)) {
    add("source-unavailable-mismatch", "sourceUnavailableIds", "Serialized source list must exactly match the pinned independent snapshot", oracleIds, sourceUnavailableIds);
  }

  const availableIds = Array.isArray(candidate?.availableSpeciesIds) ? candidate.availableSpeciesIds : [];
  if (availableIds.length !== availableCount) {
    add("available-count", "availableSpeciesIds", `Artifact must contain exactly ${availableCount} available species`, availableCount, availableIds.length);
  }
  if (!sortedUnique(availableIds)) {
    add("available-order", "availableSpeciesIds", "Available IDs must be sorted unique integers", "strictly ascending unique integers", availableIds);
  }
  if (!availableIds.every((id) => Number.isInteger(id) && id >= 1 && id <= availableBound)) {
    add("available-bounds", "availableSpeciesIds", `Available IDs must be bounded to #1-${availableBound}`, `all IDs in [1,${availableBound}]`, availableIds);
  }

  if (plaOnly) {
    if (JSON.stringify(candidate?.plaOnlyIds) !== JSON.stringify(plaOnly)) {
      add("pla-only", "plaOnlyIds", `PLA-only IDs must be exactly #${plaOnly[0]}-${plaOnly[plaOnly.length - 1]}`, plaOnly, candidate?.plaOnlyIds);
    }
  }

  const oracleUnavailable = new Set(oracleIds);
  const availableSet = new Set(availableIds);
  for (let id = 1; id <= availableBound; id++) {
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
// M15-A1: Scarlet/Violet post-Indigo-Disk curated availability. Second
// user of validateAvailabilityArtifact/generalized DATASETS pattern
// (scripts/seed-species-availability.mjs) -- config is entirely separate
// from Sword/Shield's, no shared pinned numbers.
// ---------------------------------------------------------------------
const SV_DATA_FILE = join(__dirname, "..", "src", "data", "species", "scarlet-violet-availability.json");
const SV_ORACLE_FILE = join(__dirname, "fixtures", "scarlet-violet-unavailable-oracle.json");
const svData = JSON.parse(readFileSync(SV_DATA_FILE, "utf8"));
const svOracle = JSON.parse(readFileSync(SV_ORACLE_FILE, "utf8"));

const SCARLET_VIOLET_CONFIG = {
  expectedSource: "https://pokemondb.net/scarlet-violet/unobtainable",
  expectedCaptureDate: "2026-09-12",
  expectedUnavailableCount: 292,
  oracleIdBound: 1025,
  availableCount: 733,
  availableBound: 1025,
  plaOnly: null
};

{
  const svDataBeforeValidation = JSON.stringify(svData);
  const svOracleBeforeValidation = JSON.stringify(svOracle);
  const svValidation = validateAvailabilityArtifact(svData, svOracle, SCARLET_VIOLET_CONFIG);
  const svDiagnosticFree = (code) => !svValidation.diagnostics.some((diagnostic) => diagnostic.code === code);

  check("SV availability artifact validator accepts the checked-in artifact", svValidation.ok, svValidation.ok ? "" : JSON.stringify(svValidation.diagnostics));
  check("SV availability validator is non-mutating", JSON.stringify(svData) === svDataBeforeValidation && JSON.stringify(svOracle) === svOracleBeforeValidation);
  check("SV availability dataset has only the supported schema fields (no plaOnlyIds)", svDiagnosticFree("artifact-schema"));
  check("SV species oracle has only the supported provenance/schema fields", svDiagnosticFree("oracle-schema"));
  check("SV species oracle source is the pinned PokémonDB URL", svDiagnosticFree("oracle-source"));
  check("SV species oracle capture date is 2026-09-12", svDiagnosticFree("oracle-capture-date"));
  check("SV species oracle describes the frozen independent 292-row snapshot", svDiagnosticFree("oracle-description"));
  check("SV source oracle has the pinned 292 unavailable rows", svDiagnosticFree("oracle-unavailable-count"));
  check("SV source oracle IDs are sorted, unique, and bounded to #1-1025", svDiagnosticFree("oracle-unavailable-order") && svDiagnosticFree("oracle-unavailable-bounds"));
  check("SV serialized source list matches the pinned oracle", svDiagnosticFree("source-unavailable-mismatch"));
  check("SV serialized source unavailable list is sorted, unique, and bounded", svDiagnosticFree("source-unavailable-order") && svDiagnosticFree("source-unavailable-bounds"));
  check("SV serialized availability has exactly 733 species", svDiagnosticFree("available-count"));
  check("SV serialized availability is sorted, unique, and bounded to #1-1025", svDiagnosticFree("available-order") && svDiagnosticFree("available-bounds"));
  check("SV availability is the exact #1-1025 complement of the pinned unavailable oracle", svDiagnosticFree("missing-allowed-species") && svDiagnosticFree("admitted-unavailable-species"));

  // Mutation tests, both directions (same shape as the Sword/Shield
  // mutation tests above, but against the SV artifact/config/oracle).
  const svMissingAllowedMutation = structuredClone(svData);
  svMissingAllowedMutation.availableSpeciesIds = svMissingAllowedMutation.availableSpeciesIds.filter((id) => id !== 906);
  const svMissingAllowedResult = validateAvailabilityArtifact(svMissingAllowedMutation, svOracle, SCARLET_VIOLET_CONFIG);
  check(
    "SV mutation: removing allowed Sprigatito #906 produces the specific missing diagnostic",
    svMissingAllowedResult.diagnostics.some(
      (d) => d.code === "missing-allowed-species" && d.expected === 906 && d.actual === null
    ),
    JSON.stringify(svMissingAllowedResult.diagnostics)
  );

  const svAdmittedUnavailableMutation = structuredClone(svData);
  svAdmittedUnavailableMutation.availableSpeciesIds.push(251);
  svAdmittedUnavailableMutation.availableSpeciesIds.sort((a, b) => a - b);
  const svAdmittedUnavailableResult = validateAvailabilityArtifact(svAdmittedUnavailableMutation, svOracle, SCARLET_VIOLET_CONFIG);
  check(
    "SV mutation: admitting unavailable Celebi #251 produces the specific admitted diagnostic",
    svAdmittedUnavailableResult.diagnostics.some(
      (d) => d.code === "admitted-unavailable-species" && d.expected === null && d.actual === 251
    ),
    JSON.stringify(svAdmittedUnavailableResult.diagnostics)
  );

  const svCorruptOracleMutation = structuredClone(svOracle);
  svCorruptOracleMutation.sourceUnavailableIds = svCorruptOracleMutation.sourceUnavailableIds.slice(1);
  const svCorruptOracleResult = validateAvailabilityArtifact(svData, svCorruptOracleMutation, SCARLET_VIOLET_CONFIG);
  check(
    "SV mutation: corrupting the oracle (dropping a row) fails validation",
    !svCorruptOracleResult.ok,
    JSON.stringify(svCorruptOracleResult.diagnostics)
  );

  // Named checks against the live-derived artifact.
  const svUnavailable = new Set(svOracle.sourceUnavailableIds);
  const svAvailable = new Set(svData.availableSpeciesIds);
  check("Sprigatito #906 is available in Scarlet/Violet", svAvailable.has(906) && !svUnavailable.has(906));
  // Adjudication (Pecharunt): pokemondb.net/scarlet-violet/unobtainable's
  // 292-row list does NOT include Pecharunt (#1025). Confirmed against
  // Bulbapedia's "List of Pokémon by availability" (MediaWiki API,
  // wikitext): its per-species row is verbatim
  // `{{Avail-9|1025|Pecharunt|EVD|EVD|-}}` -- "EVD" for both Scarlet and
  // Violet, not "unobtainable". That page's own key defines "EV" as "The
  // Pokémon can be caught in-game, but only via event distribution (such
  // as [[Poké Portal News]]) or using an item obtained exclusively via
  // event distribution (such as the [[Eon Ticket]])" and "D" as a suffix
  // meaning "it can only be obtained through that method in paid DLC".
  // Pecharunt (Pokémon)'s own page names the concrete method: `area=
  // [[Loyalty Plaza]] <small>(requires [[Mythical Pecha Berry]])</small>
  // ([[List of in-game event Pokémon in Pokémon Scarlet and
  // Violet#Pecharunt|Only one]])` under The Hidden Treasure of Area Zero.
  // So pokemondb's treatment (available, not on the unobtainable list)
  // agrees with Bulbapedia's own EVD classification -- both sources rule
  // Pecharunt "available", just via a restricted, event-gated, paid-DLC
  // in-game method rather than open catching. Recorded here rather than
  // silently resolved, per this task's data provenance rule.
  check("Pecharunt #1025 is available in Scarlet/Violet (event Mythical, adjudicated available per pokemondb)", svAvailable.has(1025) && !svUnavailable.has(1025));
  // Disagreement note: the task brief suggested Bulbasaur as a
  // "well-known SV-unavailable species" example. Live-checked against
  // pokemondb.net/scarlet-violet/unobtainable: Bulbasaur (#1) is NOT on
  // the 292-row unavailable list (Indigo Disk's Terarium restored the
  // original starter lines' transferability) -- so Bulbasaur is
  // available, not unavailable. Celebi (#251) is used instead below as
  // the actually-verified unavailable example.
  check("Bulbasaur #1 is available in Scarlet/Violet (brief's suggested example was wrong; live-verified)", svAvailable.has(1) && !svUnavailable.has(1));
  check("Celebi #251 is unavailable in Scarlet/Violet (live-verified unavailable example)", !svAvailable.has(251) && svUnavailable.has(251));

  // All 251 Gen I-II ids checked against the page (exhaustive, not
  // spot-checked): each id's availability must be the exact complement
  // of the pinned oracle's unavailable set.
  let gen1Gen2Mismatches = 0;
  for (let id = 1; id <= 251; id++) {
    const shouldBeAvailable = !svUnavailable.has(id);
    if (svAvailable.has(id) !== shouldBeAvailable) gen1Gen2Mismatches++;
  }
  check("all 251 Gen I-II species ids resolve to the exact complement of the SV unavailable oracle", gen1Gen2Mismatches === 0, `${gen1Gen2Mismatches} mismatch(es)`);

  // Synthetic Game double resolving via existsInGame/availableSpeciesIdsForGame,
  // the same pattern M14-a used ahead of any Scarlet/Violet game being
  // registered in GAMES.
  const svGameDouble = {
    id: "scarlet-test-double",
    gen: 9,
    region: "paldea",
    pokedexes: ["paldea"],
    versionGroupId: 25,
    versionGroupName: "scarlet-violet",
    flavorVersions: [],
    capabilities: {},
    availability: { kind: "curated", dataset: "scarlet-violet-post-indigo-disk" }
  };
  check("synthetic SV game double resolves Sprigatito #906 as available via existsInGame", existsInGame(906, svGameDouble));
  check("synthetic SV game double resolves Bulbasaur #1 as available via existsInGame", existsInGame(1, svGameDouble));
  check("synthetic SV game double resolves Celebi #251 as unavailable via existsInGame", !existsInGame(251, svGameDouble));
  const svGameDoubleAvailable = availableSpeciesIdsForGame(svGameDouble);
  check("synthetic SV game double's available set size == 733 (pinned)", svGameDoubleAvailable.size === 733, `got ${svGameDoubleAvailable.size}`);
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
// M15-B1: Legends: Z-A dex-union double over ["lumiose-city",
// "hyperspace"] -- staged ahead of any Z-A game being registered in
// GAMES, same synthetic-double pattern M14-a used for PLA and M15-A1
// used for SV before their own registration milestones. dexUnion()
// unions ALL pokedexes on `game.pokedexes` (src/lib/availability.ts),
// so a two-entry pokedexes array is enough -- no change to
// src/lib/availability.ts itself.
//
// Overlap count: the two seeded dexes share 0 species (verify-dex.mjs
// asserts this directly against the seeded data), so the union size is
// exactly 232 + 132 - 0 == 364.
//
// CORRECTION to this task's brief: Bulbasaur (#1) is genuinely IN the
// lumiose-city dex (confirmed against PokeAPI, Bulbapedia, and
// pokemondb -- see verify-dex.mjs), not out. The brief's guess was
// wrong; the check below asserts the verified fact instead.
// ---------------------------------------------------------------------
{
  const zaDouble = {
    id: "legends-za-test-double",
    gen: 9,
    region: "kalos",
    pokedexes: ["lumiose-city", "hyperspace"],
    // 26 is the-teal-mask; legends-za's real PokeAPI version-group id is
    // 30 (31 is mega-dimension, the DLC) -- coordinator review fix.
    versionGroupId: 30,
    versionGroupName: "legends-za",
    flavorVersions: [],
    // Z-A capabilities per the plan's ZA_CAPS shape. B4 replaces this
    // whole synthetic double with the real GAMES registry entry.
    capabilities: { hasAbilities: false, hasTms: true, hasHeldItems: true, hasHms: false, hasTrs: false },
    availability: { kind: "dex-union" }
  };
  check("dex-union(lumiose-city+hyperspace): Chikorita (#152) is in", existsInGame(152, zaDouble));
  check("dex-union(lumiose-city+hyperspace): Mankey (#56) is in", existsInGame(56, zaDouble));
  check("dex-union(lumiose-city+hyperspace): Zeraora (#807) is in", existsInGame(807, zaDouble));
  check("dex-union(lumiose-city+hyperspace): Sprigatito (#906) is out", !existsInGame(906, zaDouble));
  check("dex-union(lumiose-city+hyperspace): Bulbasaur (#1) is in (verified live -- see comment above)", existsInGame(1, zaDouble));

  const zaAvailable = availableSpeciesIdsForGame(zaDouble);
  const lumioseDexPath = join(__dirname, "..", "src", "data", "dex", "lumiose-city.json");
  const hyperspaceDexPath = join(__dirname, "..", "src", "data", "dex", "hyperspace.json");
  const lumioseDex = JSON.parse(readFileSync(lumioseDexPath, "utf8"));
  const hyperspaceDex = JSON.parse(readFileSync(hyperspaceDexPath, "utf8"));
  const lumioseIds = new Set(lumioseDex.map((e) => e.id));
  const hyperspaceIds = new Set(hyperspaceDex.map((e) => e.id));
  const overlapCount = [...lumioseIds].filter((id) => hyperspaceIds.has(id)).length;
  check("dex-union(lumiose-city+hyperspace): the two dexes overlap by 0 species", overlapCount === 0, `got ${overlapCount}`);
  check(
    "dex-union(lumiose-city+hyperspace): available set size == lumiose-city.json length + hyperspace.json length - overlap",
    zaAvailable.size === lumioseDex.length + hyperspaceDex.length - overlapCount,
    `available=${zaAvailable.size} lumiose=${lumioseDex.length} hyperspace=${hyperspaceDex.length} overlap=${overlapCount}`
  );
  // Pinned literal (same follow-up as the PLA hisui double above): pin
  // the independently-known expected union size (364 == 232 + 132 - 0,
  // both counts == verify-dex.mjs's expectedCount for these two dexes)
  // so a shrunk/grown dex file is caught even though it'd agree with
  // itself.
  check("dex-union(lumiose-city+hyperspace): available set size == 364 (pinned)", zaAvailable.size === 364, `got ${zaAvailable.size}`);

  check(
    "availableSpeciesIdsForGame caches: Z-A dex-union repeat call returns the same Set instance",
    availableSpeciesIdsForGame(zaDouble) === zaAvailable
  );
  // A second, distinct game object with the identical pokedexes array
  // shape must also hit the same cache entry (cached by
  // `pokedexes.join("|")`, not by object identity).
  const zaClone = { ...zaDouble, id: "legends-za-test-double-2" };
  check(
    "availableSpeciesIdsForGame caches: a distinct object with the same pokedexes array reuses the cached Set",
    availableSpeciesIdsForGame(zaClone) === zaAvailable
  );

  // Mutation test both directions: dropping a row from either dex must
  // shrink the union (both individually and combined), proving the
  // check above isn't vacuously true. Simulated in-memory -- no file is
  // actually mutated, and the shared cache is bypassed with a fresh
  // pokedexes key each time so the mutated union isn't cached over the
  // real one.
  {
    const mutatedLumiose = lumioseDex.slice(1); // drop lumiose-city's #1 row (chikorita/#152)
    const mutatedIds = new Set(mutatedLumiose.map((e) => e.id));
    for (const id of hyperspaceIds) mutatedIds.add(id);
    const expectedShrunkSize = lumioseDex.length - 1 + hyperspaceDex.length - overlapCount;
    check(
      "mutation test: dropping a row from lumiose-city shrinks the union by 1 (232+132-0 -> 231+132-0)",
      mutatedIds.size === expectedShrunkSize && mutatedIds.size === zaAvailable.size - 1,
      `mutated=${mutatedIds.size} expected=${expectedShrunkSize} original=${zaAvailable.size}`
    );
  }
  {
    const mutatedHyperspace = hyperspaceDex.slice(0, -1); // drop hyperspace's last row (zeraora/#807)
    const mutatedIds = new Set(lumioseIds);
    for (const e of mutatedHyperspace) mutatedIds.add(e.id);
    const expectedShrunkSize = lumioseDex.length + hyperspaceDex.length - 1 - overlapCount;
    check(
      "mutation test: dropping a row from hyperspace shrinks the union by 1 (232+132-0 -> 232+131-0)",
      mutatedIds.size === expectedShrunkSize && mutatedIds.size === zaAvailable.size - 1,
      `mutated=${mutatedIds.size} expected=${expectedShrunkSize} original=${zaAvailable.size}`
    );
  }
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
  const FIXTURE_PATH = join(__dirname, "fixtures", "regional-forms-2026-09-13.json");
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

// ---------------------------------------------------------------------
// M15-A5: paldea-form-species.json (the Paldean-form caveat mechanism),
// same shape/gate pattern as the hisui/galar block above.
// ---------------------------------------------------------------------
{
  const paldeaFormPath = join(__dirname, "..", "src", "data", "forms", "paldea-form-species.json");
  const paldeaForm = JSON.parse(readFileSync(paldeaFormPath, "utf8"));
  const isSortedUniqueIntArray = (arr) =>
    Array.isArray(arr) && arr.every(Number.isInteger) && arr.every((id, i) => i === 0 || arr[i - 1] < id);
  check("paldea-form-species.json is a sorted, deduplicated array of ids", isSortedUniqueIntArray(paldeaForm));

  const svDexIds = new Set(
    ["paldea", "kitakami", "blueberry"].flatMap((f) =>
      JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "dex", `${f}.json`), "utf8")).map((e) => e.id)
    )
  );

  const FIXTURE_PATH = join(__dirname, "fixtures", "regional-forms-2026-09-13.json");
  const fixture = JSON.parse(readFileSync(FIXTURE_PATH, "utf8"));
  const expectedPaldeaFromFixture = (fixture.paldeaFormSpeciesIds ?? []).filter((id) => svDexIds.has(id));
  check(
    "paldea-form-species.json ids equal the Bulbapedia fixture ∩ the three SV dexes (independent source)",
    sameSet(new Set(paldeaForm), new Set(expectedPaldeaFromFixture)),
    `got=${JSON.stringify(paldeaForm)} fixture∩dex=${JSON.stringify(expectedPaldeaFromFixture)}`
  );
  check(
    "every paldea-form-species.json id is a member of one of the three SV dexes",
    paldeaForm.every((id) => svDexIds.has(id)),
    `offenders=${JSON.stringify(paldeaForm.filter((id) => !svDexIds.has(id)))}`
  );
  check("paldea-form-species.json includes Wooper (194)", paldeaForm.includes(194));
  check("paldea-form-species.json includes Tauros (128)", paldeaForm.includes(128));

  if (OFFLINE) {
    report.push("SKIPPED (offline): paldea-form-species live PokeAPI re-derivation cross-check");
  } else {
    const regex = /(^|-)paldea(-|$)/;
    const found = [];
    const list = Array.from(svDexIds).sort((a, b) => a - b);
    let idx = 0;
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
    const livePaldea = found.sort((a, b) => a - b);
    check(
      "live PokeAPI re-derivation of paldea-form-species matches the committed file",
      sameSet(new Set(livePaldea), new Set(paldeaForm)),
      `live=${JSON.stringify(livePaldea)} committed=${JSON.stringify(paldeaForm)}`
    );
  }
}

// ---------------------------------------------------------------------
// M15-A5 review round: alola-form-species.json (the Alolan-form caveat
// mechanism, closing the shipped Sun/Moon/Ultra Sun/Ultra Moon gap and
// extending to Scarlet/Violet's Terarium). Unlike hisui/galar/paldea
// above, this file is the FULL, un-intersected 18-id list (it serves two
// different game families with two different dex unions) -- so its
// fixture cross-check intersects against the SAME dex union the seeder
// used (original-alola/updated-alola/letsgo-kanto/paldea/kitakami/
// blueberry), not a single game's own dex.
// ---------------------------------------------------------------------
{
  const alolaFormPath = join(__dirname, "..", "src", "data", "forms", "alola-form-species.json");
  const alolaForm = JSON.parse(readFileSync(alolaFormPath, "utf8"));
  const isSortedUniqueIntArray = (arr) =>
    Array.isArray(arr) && arr.every(Number.isInteger) && arr.every((id, i) => i === 0 || arr[i - 1] < id);
  check("alola-form-species.json is a sorted, deduplicated array of ids", isSortedUniqueIntArray(alolaForm));

  const alolaCandidateDexIds = new Set(
    ["original-alola", "updated-alola", "letsgo-kanto", "paldea", "kitakami", "blueberry"].flatMap((f) =>
      JSON.parse(readFileSync(join(__dirname, "..", "src", "data", "dex", `${f}.json`), "utf8")).map((e) => e.id)
    )
  );

  const FIXTURE_PATH2 = join(__dirname, "fixtures", "regional-forms-2026-09-13.json");
  const fixture2 = JSON.parse(readFileSync(FIXTURE_PATH2, "utf8"));
  const expectedAlolaFromFixture = (fixture2.alolaFormSpeciesIds ?? []).filter((id) => alolaCandidateDexIds.has(id));
  check(
    "alola-form-species.json ids equal the Bulbapedia fixture ∩ the Alola-form candidate dex union (independent source)",
    sameSet(new Set(alolaForm), new Set(expectedAlolaFromFixture)),
    `got=${JSON.stringify(alolaForm)} fixture∩dex=${JSON.stringify(expectedAlolaFromFixture)}`
  );
  check(
    "every alola-form-species.json id is a member of the Alolan-form candidate dex union",
    alolaForm.every((id) => alolaCandidateDexIds.has(id)),
    `offenders=${JSON.stringify(alolaForm.filter((id) => !alolaCandidateDexIds.has(id)))}`
  );
  check("alola-form-species.json does NOT include Pikachu (25) -- the cap-form false positive", !alolaForm.includes(25));
  check("alola-form-species.json includes Alolan Exeggutor's national id (103)", alolaForm.includes(103));

  if (OFFLINE) {
    report.push("SKIPPED (offline): alola-form-species live PokeAPI re-derivation cross-check");
  } else {
    const regex = /(^|-)alola(-|$)/;
    const found = [];
    const list = Array.from(alolaCandidateDexIds)
      .filter((id) => id !== 25)
      .sort((a, b) => a - b);
    let idx = 0;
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
    const liveAlola = found.sort((a, b) => a - b);
    check(
      "live PokeAPI re-derivation of alola-form-species (Pikachu excluded) matches the committed file",
      sameSet(new Set(liveAlola), new Set(alolaForm)),
      `live=${JSON.stringify(liveAlola)} committed=${JSON.stringify(alolaForm)}`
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
