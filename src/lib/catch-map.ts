// Server-only resolver: the complete encounter JSON and historic sprite
// tables stay out of the browser bundle. Client components receive only the
// selected game's normalized rows and the names/sprites those rows render.
import data from "@/data/catch-map/kanto.json";
import johtoData from "@/data/catch-map/johto.json";
import gen3Data from "@/data/catch-map/gen3.json";
import gen4Data from "@/data/catch-map/gen4.json";
import gen5Data from "@/data/catch-map/gen5.json";
import national from "@/data/dex/national.json";
import { getGame } from "@/lib/games";
import { spriteForGame } from "@/lib/sprites";
import { buildCatchMapReverseIndex } from "@/lib/catch-map-groups";
import type { CatchMapDataset, CatchMapGameId, CatchMapArea, CatchMapEncounter } from "@/lib/catch-map-types";
import { CATCH_MAP_GAME_CONFIG } from "@/lib/catch-map-game-config";
import { filterCatchMapAreasForNormalEncounters } from "@/lib/catch-map-filter";
import { formSpriteForGame, primaryFormForGame } from "@/lib/forms/registry.ts";

const GAME_IDS = Object.keys(CATCH_MAP_GAME_CONFIG) as CatchMapGameId[];
const nameById = new Map((national as { id: number; name: string }[]).map(({ id, name }) => [id, name]));

export function isCatchMapGame(value: unknown): value is CatchMapGameId {
  return typeof value === "string" && GAME_IDS.includes(value as CatchMapGameId);
}

export function catchMapGames() {
  return GAME_IDS.map((id) => ({ id, game: getGame(id)! }));
}

export function catchMapDataset(gameId: CatchMapGameId): CatchMapDataset {
  const game = getGame(gameId);
  if (!game) throw new Error(`Unknown supported catch-map game: ${gameId}`);
  const rawData = game.gen === 5 ? gen5Data : game.gen === 4 ? gen4Data : game.gen === 3 ? gen3Data : game.gen === 2 ? johtoData : data;
  const mapData = rawData as unknown as {
    areas: CatchMapDataset["areas"];
    encounters: (Omit<CatchMapDataset["encounters"][number], "pokemonName" | "sprite"> & { excludedFromNormalViews?: boolean })[];
    coverage: Record<CatchMapGameId, { recordedSpecies: number[]; emptySpecies: number[] }>;
  };
  const sourceGame = gameId;
  const totalSpecies = CATCH_MAP_GAME_CONFIG[gameId].speciesCap;
  const sourceAreas = mapData.areas as Array<CatchMapArea & { sourceGames?: CatchMapGameId[]; regionByGame?: Partial<Record<CatchMapGameId, CatchMapDataset["areas"][number]["region"]>>; nodeIdByGame?: Partial<Record<CatchMapGameId, string>> }>;
  const sourceRows = mapData.encounters.filter((row) => row.game === sourceGame);
  const normalRows = sourceRows.filter((row) => !row.excludedFromNormalViews);
  const availableAreas = filterCatchMapAreasForNormalEncounters(sourceAreas, sourceRows, sourceGame);
  const areas = availableAreas.filter((area) => !area.sourceGames || area.sourceGames.includes(gameId)).map((area) => ({
    ...area,
    region: area.regionByGame?.[gameId] ?? area.region ?? "kanto",
    nodeId: area.nodeIdByGame?.[gameId] ?? area.nodeId,
  }));
  return {
    game: gameId,
    totalSpecies,
    areas: areas as CatchMapDataset["areas"],
    encounters: (normalRows as unknown as Omit<CatchMapEncounter, "pokemonName" | "sprite">[]).map((row) => ({
      ...row,
      game: row.game as CatchMapGameId,
      region: (row.region ?? "kanto") as CatchMapDataset["encounters"][number]["region"],
      pokemonName: nameById.get(row.pokemonId) ?? `#${row.pokemonId}`,
      sprite: row.pokemonId === 386
        ? formSpriteForGame(primaryFormForGame(row.pokemonId, game), game) ?? spriteForGame(row.pokemonId, game)
        : row.pokemonId === 487 && row.game === "platinum" && row.nodeId === "distortion-world"
          ? formSpriteForGame("giratina-origin", game) ?? spriteForGame(row.pokemonId, game)
        : spriteForGame(row.pokemonId, game),
    })),
    coveredSpecies: mapData.coverage[gameId].recordedSpecies,
    emptySpecies: mapData.coverage[gameId].emptySpecies,
  };
}

export function catchMapReverseIndex(gameId: CatchMapGameId) {
  return buildCatchMapReverseIndex(catchMapDataset(gameId).encounters);
}

export function catchMapCoverage(gameId: CatchMapGameId) {
  return catchMapDataset(gameId).emptySpecies;
}
