// Server-only resolver: the complete encounter JSON and historic sprite
// tables stay out of the browser bundle. Client components receive only the
// selected game's normalized rows and the names/sprites those rows render.
import data from "@/data/catch-map/kanto.json";
import national from "@/data/dex/national.json";
import { getGame } from "@/lib/games";
import { spriteForGame } from "@/lib/sprites";
import { buildCatchMapReverseIndex } from "@/lib/catch-map-groups";
import type { CatchMapDataset, CatchMapGameId } from "@/lib/catch-map-types";

const GAME_IDS = ["red", "blue", "yellow"] as const satisfies readonly CatchMapGameId[];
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
  const mapData = data as typeof data & {
    areas: CatchMapDataset["areas"];
    encounters: Omit<CatchMapDataset["encounters"][number], "pokemonName" | "sprite">[];
    coverage: Record<CatchMapGameId, { recordedSpecies: number[]; emptySpecies: number[] }>;
  };
  return {
    game: gameId,
    areas: mapData.areas,
    encounters: mapData.encounters.filter((row) => row.game === gameId).map((row) => ({
      ...row,
      game: row.game as CatchMapGameId,
      pokemonName: nameById.get(row.pokemonId) ?? `#${row.pokemonId}`,
      sprite: spriteForGame(row.pokemonId, game),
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
