// The game registry: the single source of truth mapping each playable
// game to its PokeAPI version group, region dex and curated TM/HM file.
// Adding Generation 4+ later means appending entries here + data files.

export const GENERATIONS = [1, 2, 3] as const;
export type Generation = (typeof GENERATIONS)[number];

export type GameId =
  | "red"
  | "blue"
  | "yellow"
  | "gold"
  | "silver"
  | "crystal"
  | "ruby-sapphire"
  | "emerald"
  | "firered"
  | "leafgreen";

export type Region = "kanto" | "johto" | "hoenn";

export interface Game {
  /** Stable id used in URLs (?game=red) and as the TM data file name. */
  id: GameId;
  gen: Generation;
  /** Region whose Pokédex this game uses (kanto / johto / hoenn). */
  region: Region;
  /** PokeAPI version-group id — source of this game's per-move data. */
  versionGroupId: number;
}

export const GAMES: Game[] = [
  { id: "red", gen: 1, region: "kanto", versionGroupId: 1 },
  { id: "blue", gen: 1, region: "kanto", versionGroupId: 1 },
  { id: "yellow", gen: 1, region: "kanto", versionGroupId: 2 },
  { id: "gold", gen: 2, region: "johto", versionGroupId: 3 },
  { id: "silver", gen: 2, region: "johto", versionGroupId: 3 },
  { id: "crystal", gen: 2, region: "johto", versionGroupId: 4 },
  { id: "ruby-sapphire", gen: 3, region: "hoenn", versionGroupId: 5 },
  { id: "emerald", gen: 3, region: "hoenn", versionGroupId: 6 },
  { id: "firered", gen: 3, region: "kanto", versionGroupId: 21 },
  { id: "leafgreen", gen: 3, region: "kanto", versionGroupId: 21 }
];

export function getGamesByGen(gen: Generation): Game[] {
  return GAMES.filter((g) => g.gen === gen);
}

export function getGame(id: string | null | undefined): Game | undefined {
  return GAMES.find((g) => g.id === id);
}

export function getDefaultGame(gen: Generation): Game {
  return getGamesByGen(gen)[0];
}
