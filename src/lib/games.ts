// The game registry: the single source of truth mapping each playable
// game to its PokeAPI version group, region dex and curated TM/HM data.
// TM/HM data (src/data/tms/) is keyed by version group name, not by
// game id, so paired games (e.g. red/blue) share one file just like
// sprites. Adding Generation 4+ later means appending entries here +
// data files.

import type { PokedexId } from "./dex";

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
  /**
   * Stable id used in URLs (?game=red). TM data is NOT keyed by this id
   * -- it's keyed by versionGroupName in src/data/tms/, shared between
   * paired games (e.g. red and blue both use red-blue.json).
   */
  id: GameId;
  gen: Generation;
  /** Region whose Pokédex this game uses (kanto / johto / hoenn). */
  region: Region;
  /**
   * PokeAPI pokédex this game's actual entry list/numbers come from
   * (src/lib/dex.ts). Distinct from `region`: a regional Pokédex
   * includes returning species from earlier generations (e.g. Onix is
   * in the Johto dex), so this is NOT always "region's own species".
   */
  pokedex: PokedexId;
  /** PokeAPI version-group id — source of this game's per-move data. */
  versionGroupId: number;
  /** PokeAPI version-group name — used to filter a Pokémon's learnset. */
  versionGroupName: string;
  /** PokeAPI version names whose flavor text this game shows. */
  flavorVersions: string[];
}

export const GAMES: Game[] = [
  {
    id: "red",
    gen: 1,
    region: "kanto",
    pokedex: "kanto",
    versionGroupId: 1,
    versionGroupName: "red-blue",
    flavorVersions: ["red"]
  },
  {
    id: "blue",
    gen: 1,
    region: "kanto",
    pokedex: "kanto",
    versionGroupId: 1,
    versionGroupName: "red-blue",
    flavorVersions: ["blue"]
  },
  {
    id: "yellow",
    gen: 1,
    region: "kanto",
    pokedex: "kanto",
    versionGroupId: 2,
    versionGroupName: "yellow",
    flavorVersions: ["yellow"]
  },
  {
    id: "gold",
    gen: 2,
    region: "johto",
    pokedex: "original-johto",
    versionGroupId: 3,
    versionGroupName: "gold-silver",
    flavorVersions: ["gold"]
  },
  {
    id: "silver",
    gen: 2,
    region: "johto",
    pokedex: "original-johto",
    versionGroupId: 3,
    versionGroupName: "gold-silver",
    flavorVersions: ["silver"]
  },
  {
    id: "crystal",
    gen: 2,
    region: "johto",
    pokedex: "original-johto",
    versionGroupId: 4,
    versionGroupName: "crystal",
    flavorVersions: ["crystal"]
  },
  {
    id: "ruby-sapphire",
    gen: 3,
    region: "hoenn",
    pokedex: "hoenn",
    versionGroupId: 5,
    versionGroupName: "ruby-sapphire",
    flavorVersions: ["ruby", "sapphire"]
  },
  {
    id: "emerald",
    gen: 3,
    region: "hoenn",
    pokedex: "hoenn",
    versionGroupId: 6,
    versionGroupName: "emerald",
    flavorVersions: ["emerald"]
  },
  {
    id: "firered",
    gen: 3,
    region: "kanto",
    pokedex: "kanto",
    versionGroupId: 21,
    versionGroupName: "firered-leafgreen",
    flavorVersions: ["firered"]
  },
  {
    id: "leafgreen",
    gen: 3,
    region: "kanto",
    pokedex: "kanto",
    versionGroupId: 21,
    versionGroupName: "firered-leafgreen",
    flavorVersions: ["leafgreen"]
  }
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
