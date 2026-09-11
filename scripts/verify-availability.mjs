// Independent QA gate for Sword/Shield post-Crown-Tundra availability.
// The pinned oracle is deliberately outside the generated runtime dataset.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GAMES } from "@/lib/games.ts";
import { dexMembershipsForGame, highlightedDexMembershipsForGame, requestedDexForGame, resolveDex } from "@/lib/dex.ts";
import { availableSpeciesIdsForGame, existsInGame } from "@/lib/availability.ts";
import { moveForGame, movesForGame } from "@/lib/moves.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, "..", "src", "data", "species", "sword-shield-availability.json");
const ORACLE_FILE = join(__dirname, "fixtures", "sword-shield-unavailable-oracle.json");
const MOVE_ORACLE_FILE = join(__dirname, "fixtures", "sword-shield-move-oracle.json");
const data = JSON.parse(readFileSync(DATA_FILE, "utf8"));
const oracle = JSON.parse(readFileSync(ORACLE_FILE, "utf8"));
const moveOracle = JSON.parse(readFileSync(MOVE_ORACLE_FILE, "utf8"));

let failures = 0;
const report = [];
function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

function sortedUnique(ids) {
  return Array.isArray(ids) && ids.every(Number.isInteger) && [...ids].sort((a, b) => a - b).every((id, i, sorted) => i === 0 || sorted[i - 1] < id);
}

function sameSet(actual, expected) {
  return actual.size === expected.size && [...expected].every((id) => actual.has(id));
}

const oracleUnavailable = new Set(oracle.sourceUnavailableIds);
const expectedAvailable = new Set();
for (let id = 1; id <= 898; id++) {
  if (!oracleUnavailable.has(id)) expectedAvailable.add(id);
}

const sword = GAMES.find((game) => game.id === "sword");
const shield = GAMES.find((game) => game.id === "shield");
check("Sword and Shield games are registered", !!sword && !!shield);

// Compare the generated source and roster bidirectionally with the pinned
// independent oracle, so implementation constants cannot mask omissions.
const ids = data.availableSpeciesIds;
const idSet = new Set(ids);
check("source oracle has the pinned 241 unavailable rows", oracle.sourceUnavailableIds.length === 241);
check("serialized source list matches the pinned oracle", JSON.stringify(data.sourceUnavailableIds) === JSON.stringify(oracle.sourceUnavailableIds));
check("serialized source unavailable list is sorted and unique", sortedUnique(data.sourceUnavailableIds));
check("serialized availability has exactly 664 species", ids.length === 664, `got ${ids.length}`);
check("serialized availability is sorted, unique, and bounded to #1-898", sortedUnique(ids) && ids.every((id) => id >= 1 && id <= 898));
check("availability is the exact complement of the pinned unavailable oracle", sameSet(idSet, expectedAvailable));
check("availability dataset has only the supported schema fields", JSON.stringify(Object.keys(data).sort()) === JSON.stringify(["availableSpeciesIds", "plaOnlyIds", "source", "sourceUnavailableIds"]));
check("PLA-only list is exactly #899-905", JSON.stringify(data.plaOnlyIds) === JSON.stringify([899, 900, 901, 902, 903, 904, 905]));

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
  check(
    "invalid ?dex highlights no membership",
    highlightedDexMembershipsForGame(sword, 819, "bogus").length === 0
  );
  check(
    "stale ?dex highlights no membership",
    highlightedDexMembershipsForGame(sword, 819, "kalos-coastal").length === 0
  );

  const removedAllowed = new Set(expectedAvailable);
  removedAllowed.delete(252);
  const admittedUnavailable = new Set(expectedAvailable);
  admittedUnavailable.add(13);
  check("mutation: removing allowed #252 fails the oracle comparison", !sameSet(removedAllowed, expectedAvailable));
  check("mutation: admitting unavailable #13 fails the oracle comparison", !sameSet(admittedUnavailable, expectedAvailable));

  check("valid ?dex selects exactly the requested dex", requestedDexForGame(sword, "isle-of-armor") === "isle-of-armor");
  check("invalid ?dex has no highlighted dex", requestedDexForGame(sword, "bogus") === undefined);
  check("stale ?dex has no highlighted dex", requestedDexForGame(sword, "kalos-coastal") === undefined);
  check("invalid ?dex navigation falls back to Galar", resolveDex(sword, "bogus") === "galar");

  const usableNames = new Set(movesForGame(sword).map((move) => move.name));
  check("Sword/Shield catalog has exactly 679 usable moves", usableNames.size === 679, `got ${usableNames.size}`);
  check("move oracle source is recorded", typeof moveOracle.source === "string" && moveOracle.source.includes("pokemondb.net"));
  for (const name of moveOracle.usableMoveNames) {
    check(`oracle usable move ${name} is in the Sword catalog`, !!moveForGame(name, sword) && usableNames.has(name));
  }
  for (const name of [...moveOracle.removedMoveNames, ...moveOracle.plaOnlyMoveNames]) {
    check(`oracle unavailable move ${name} is absent for Sword`, moveForGame(name, sword) === null && !usableNames.has(name));
  }
}

console.log(report.join("\n"));
console.log(`\n${report.length} checks run`);
if (failures) {
  console.log(`\n${failures} CHECK(S) FAILED`);
  process.exit(1);
}
console.log("\nALL CHECKS PASSED");
