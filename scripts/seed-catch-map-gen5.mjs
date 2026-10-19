import fs from "node:fs";
import path from "node:path";
import { isDryRun, writeOut } from "./lib/cache.mjs";

const root = path.resolve(".");
const fixtureDir = "scripts/fixtures/catch-map-gen5-2026-10-18";
const correctionDir = "scripts/fixtures/catch-map-gen5-2026-10-19";
const source = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "pokemon-encounters.json"), "utf8"));
const metadataFile = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "location-areas.json"), "utf8"));
const blueBasculin = JSON.parse(fs.readFileSync(path.join(root, correctionDir, "blue-striped-basculin-encounters.json"), "utf8"));
const blueAreaMetadata = JSON.parse(fs.readFileSync(path.join(root, correctionDir, "location-areas.json"), "utf8"));
const hiddenGrottoChances = JSON.parse(fs.readFileSync(path.join(root, correctionDir, "hidden-grotto-chances.json"), "utf8"));
const swarmTable = JSON.parse(fs.readFileSync(path.join(root, correctionDir, "swarms.json"), "utf8"));
const sourceCommits = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "game-source-commits.json"), "utf8"));
const townMapCapture = JSON.parse(fs.readFileSync(path.join(root, fixtureDir, "bw2-town-map.json"), "utf8"));
const areaMetadata = [...metadataFile.areas, ...blueAreaMetadata.areas.filter((area) => !metadataFile.areas.some((existing) => existing.id === area.id))];
const games = ["black", "white", "black-2", "white-2"];
const invalidAreaIds = new Set([1176]);
const chanceCorrections = new Map(hiddenGrottoChances.corrections.map((row) => [`${row.game}|${row.areaId}|${row.pokemonId}`, row]));

function locationNode(location) {
  if (["glacier-room","iron-room","rocky-mountain-room"].includes(location)) return "underground-ruins";
  if (location === "guidance-chamber") return "mistralton-cave";
  if (location === "trial-chamber") return "victory-road";
  if (location === "celestial-tower") return "celestial-tower-2";
  if (location === "unova-victory-road-2" || location === "unova-victory-road") return "victory-road";
  if (location.startsWith("unova-route-")) return `route-${Number(location.slice("unova-route-".length))}`;
  if (location === "undella-bay") return "undella-bay";
  if (location === "nature-sanctuary") return "nature-sanctuary";
  return location;
}

const areaById = new Map(areaMetadata.map((area) => [area.id, area]));
const pokemonSources = source.pokemon.map((pokemon) => ({ ...pokemon, sourcePokemonId: pokemon.id, ...(pokemon.id === 550 ? { formSlug: "basculin-red-striped" } : {}) }));
pokemonSources.push({ id: 550, sourcePokemonId: blueBasculin.sourcePokemonId, formSlug: "basculin-blue-striped", records: blueBasculin.records });
const referencedIds = new Set(pokemonSources.flatMap((pokemon) => pokemon.records.map((row) => Number(row.location_area.url.split("/").filter(Boolean).at(-1)))));
if (referencedIds.size !== areaMetadata.length) throw new Error("Captured Gen V area metadata does not match the encounter fixture.");
for (const area of areaMetadata) {
  if (area.id === 1176) {
    const badRows = source.pokemon.flatMap((pokemon) => pokemon.records.flatMap((record) => Number(record.location_area.url.split("/").filter(Boolean).at(-1)) === 1176 ? record.version_details.flatMap((version) => version.encounter_details.map((detail) => `${pokemon.id}:${version.version.name}:${detail.method.name}:${detail.min_level}`)) : []));
    if (area.location !== "team-flare-secret-hq" || area.region !== "kalos" || JSON.stringify(badRows.sort()) !== JSON.stringify(["641:black:static:40", "642:white:static:40"])) throw new Error(`Unexpected source records or metadata for quarantined area 1176: ${JSON.stringify({ area, badRows })}`);
    continue;
  }
  if (area.region !== "unova") throw new Error(`Unexpected non-Unova Gen V area ${area.location} (${area.region}; area ${area.id})`);
}

const areaRows = [...referencedIds].sort((a, b) => a - b).map((id) => {
  const area = areaById.get(id);
  if (!area?.location) throw new Error(`Missing location metadata for Gen V area ${id}`);
  const sourceGames = games.filter((game) => source.pokemon.some((pokemon) => pokemon.records.some((row) => Number(row.location_area.url.split("/").filter(Boolean).at(-1)) === id && row.version_details.some((version) => version.version.name === game))));
  return { id, name: area.name, location: area.location, nodeId: locationNode(area.location), region: "unova", sourceGames, regionByGame: Object.fromEntries(sourceGames.map((game) => [game, "unova"])), nodeIdByGame: Object.fromEntries(sourceGames.map((game) => [game, locationNode(area.location)])), ...(invalidAreaIds.has(id) ? { excludedFromNormalViews: true } : {}) };
});
const coverage = Object.fromEntries(games.map((game) => [game, new Set()]));
const encounters = [];
for (const pokemon of pokemonSources) for (const record of pokemon.records) {
  const areaId = Number(record.location_area.url.split("/").filter(Boolean).at(-1));
  const area = areaRows.find((row) => row.id === areaId);
  if (!area) throw new Error(`No mapped Gen V area ${areaId}`);
  for (const version of record.version_details) for (const detail of version.encounter_details) {
    const game = version.version.name;
    const conditions = detail.condition_values.map((condition) => condition.name);
    if (pokemon.id === 494 && area.location === "liberty-garden" && ["black", "white"].includes(game)) conditions.push("event-liberty-pass-required");
    const quarantined = invalidAreaIds.has(areaId);
    if (!quarantined) coverage[game].add(pokemon.id);
    const rateCorrection = detail.method.name === "hidden-grotto" ? chanceCorrections.get(`${game}|${areaId}|${pokemon.id}`) : undefined;
    if (rateCorrection && rateCorrection.sourceChance !== detail.chance) throw new Error(`Hidden Grotto correction no longer matches source ${game}/${areaId}/#${pokemon.id}: ${detail.chance} vs ${rateCorrection.sourceChance}`);
    encounters.push({ pokemonId: pokemon.id, game, areaId, nodeId: area.nodeId, region: "unova", method: detail.method.name, minLevel: detail.min_level, maxLevel: detail.max_level, chance: rateCorrection?.chance ?? detail.chance, ...(rateCorrection ? { sourceChance: rateCorrection.sourceChance, chanceBasis: hiddenGrottoChances.chanceBasis } : {}), conditions: [...new Set(conditions)].sort(), ...(pokemon.formSlug ? { sourcePokemonId: pokemon.sourcePokemonId, formSlug: pokemon.formSlug } : {}), ...(quarantined ? { excludedFromNormalViews: true } : {}) });
  }
}
const swarmInputs = [
  ...swarmTable.blackWhiteRows.map((row) => ({ ...row, levels: swarmTable.blackWhiteLevels, versions: row.games ?? ["black", "white"] })),
  ...swarmTable.black2White2Rows.map((row) => ({ ...row, levels: swarmTable.black2White2Levels, versions: row.games ?? ["black-2", "white-2"] })),
];
const swarmRows = [];
for (const row of swarmInputs) for (const game of row.versions) {
  if (!games.includes(game)) throw new Error(`Unexpected swarm game ${game}`);
  const candidates = areaRows.filter((area) => area.location === row.location && (row.areaName === undefined || area.name === row.areaName));
  const area = candidates.find((candidate) => !candidate.name.includes("hidden-grotto"));
  if (!area) throw new Error(`No source-mapped area for swarm ${row.location}${row.areaName ? ` (${row.areaName})` : ""}`);
  const conditions = [...swarmTable.conditions, ...(row.conditions ?? [])].sort();
  swarmRows.push({ pokemonId: row.pokemonId, game, areaId: area.id, nodeId: area.nodeId, region: "unova", method: swarmTable.method, minLevel: row.levels.min, maxLevel: row.levels.max, chance: swarmTable.rate, conditions });
  coverage[game].add(row.pokemonId);
  area.sourceGames = [...new Set([...(area.sourceGames ?? []), game])].sort();
  area.regionByGame[game] = "unova";
  area.nodeIdByGame[game] = area.nodeId;
}
if (games.some((game) => swarmRows.filter((row) => row.game === game).length !== (game === "black" || game === "white" ? 17 : 19))) throw new Error("The curated Gen V swarm table must yield 17 original-version and 19 sequel rows per game.");
encounters.push(...swarmRows);
for (const area of areaRows) area.playableGames = games.filter((game) => encounters.some((row) => row.areaId === area.id && row.game === game && !row.excludedFromNormalViews));
encounters.sort((a, b) => a.game.localeCompare(b.game) || a.nodeId.localeCompare(b.nodeId) || a.areaId - b.areaId || a.pokemonId - b.pokemonId || a.method.localeCompare(b.method) || a.minLevel - b.minLevel || a.maxLevel - b.maxLevel || a.conditions.join(",").localeCompare(b.conditions.join(",")));

const output = {
  _schema: 1,
  source: source.source,
  sourceFixture: `${fixtureDir}/`,
  sourceGames: games,
  sourceSpecies: Array.from({ length: 649 }, (_, index) => index + 1),
  generatedAt: "2026-10-19",
  sourceSupplements: [`${correctionDir}/`],
  sourceNotes: [
    "Exact Black, White, Black 2, and White 2 source slots and location areas are retained from the dated PokeAPI capture. Coverage is limited to this endpoint and is not a complete obtaining guide.",
    `Gen V city landmarks use the captured town-map positions from ${townMapCapture.source} at immutable commit ${townMapCapture.commit}; the map remains schematic and the route markers inform authored connections only.`,
    `BW2 map and encounter review is pinned to ${sourceCommits.repositories.pokebw2.url}.`,
    `BW source review is pinned to ${sourceCommits.repositories.pokeblack.url}; that partial decompilation does not expose a complete town-map coordinate capture.`,
    "PokeAPI assigns area 1176 (Team Flare Secret HQ, Kalos) to #641 Tornadus in Black and #642 Thundurus in White, both Lv. 40 and with no condition metadata. The raw source rows and area are retained but quarantined from normal views and coverage; no Unova roaming route is inferred.",
    "White Forest population and NPC encounter tables, plus Dream World, Dream Radar, and Entree Forest mechanics, are not represented by these endpoint rows. The empty White Forest API capture does not mean its in-game population is absent.",
    "Victini #494 appears at Liberty Garden in Black and White. Access requires the Liberty Pass event distribution, documented in Nintendo's 2011 Black/White release notice (https://www.nintendo.com/en-gb/News/2011/One-of-a-kind-Pokemon-available-to-early-owners-of-Pokemon-Black-Version-and-Pokemon-White-Version-253433.html); this correction is separate from the API's empty condition list.",
    "PokeAPI has no encounter rows for Keldeo #647, Meloetta #648, or Genesect #649 in these four versions. An empty API capture does not establish unavailability.",
    "Nature Sanctuary #612 static Lv. 60 in Black 2/White 2, Floccesy-area #443 gift Lv. 1 in Black 2, and Marvelous Bridge #129 gift Lv. 5 in all four games can have special in-game eligibility or shiny behavior beyond PokeAPI's missing conditions or null pokemon_details. Those details are not inferred here.",
    "Hidden Grotto encounter slots retain source method, level, and conditions, but cycle timing, reroll rules, and ability effects are not simulated.",
    `Hidden Grotto Pokémon rates are corrected to the conditional Pokémon-roll denominator for fractional encounter tables, following ${hiddenGrottoChances.sources.join(", ")}. Original PokeAPI chance values are retained per corrected row as sourceChance.`,
    `Swarms are a separate 40% encounter method with their own exact-game location, level range, daily swarm, and National Dex requirements; the tables are cited in ${swarmTable.sources.blackWhite.join(", ")} and ${swarmTable.sources.black2White2.join(", ")}. Black/White Route 8 Croagunk is unavailable in winter because the puddles freeze.`,
    "Slot chances describe recorded wild encounter slots only. Static, gift, trade, and event encounters do not display a wild encounter percentage.",
    "Season, time, and other source conditions stay separate from encounter method. The map does not simulate the in-game calendar.",
  ],
  coverage: Object.fromEntries(games.map((game) => [game, { recordedSpecies: [...coverage[game]].sort((a, b) => a - b), emptySpecies: Array.from({ length: 649 }, (_, index) => index + 1).filter((id) => !coverage[game].has(id)) }])),
  areas: areaRows,
  encounters,
  caveats: ["An empty API encounter set means this source capture did not record a method for the species; it does not prove that the species is unobtainable.", "Hidden Grotto schedules and game-specific eligibility beyond captured API conditions are not simulated.", "Daily swarm activation and selection are not simulated; swarm rows are conditional on the game reporting that location's swarm."],
};
const townMapAnchors = townMapCapture.files.filter((file) => !file.path.endsWith("/order.json") && !file.path.endsWith("/place.schema.json"))
  .map((file) => ({ id: path.basename(file.path, ".json").replaceAll("_", "-"), x: file.data.position?.x, y: file.data.position?.y }))
  .filter((row) => Number.isFinite(row.x) && Number.isFinite(row.y));
fs.mkdirSync(path.join(root, "src/data/catch-map"), { recursive: true });
writeOut(path.join(root, "src/data/catch-map/gen5.json"), JSON.stringify(output, null, 2) + "\n", isDryRun());
writeOut(path.join(root, "src/data/catch-map/gen5-map-areas.json"), JSON.stringify(areaRows, null, 2) + "\n", isDryRun());
writeOut(path.join(root, "src/data/catch-map/gen5-town-map.json"), JSON.stringify({ source: townMapCapture.source, commit: townMapCapture.commit, scale: 8, anchors: townMapAnchors }, null, 2) + "\n", isDryRun());
console.log(`Seeded ${encounters.length} exact-game Gen V slots across ${areaRows.length} areas; coverage: ${games.map((game) => `${game} ${coverage[game].size}/649`).join(", ")}.`);
