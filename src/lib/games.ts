// The game registry: the single source of truth mapping each playable
// game to its PokeAPI version group, region dex and curated TM/HM data.
// TM/HM data (src/data/tms/) is keyed by version group name, not by
// game id, so paired games (e.g. red/blue) share one file just like
// sprites. Adding Generation 4+ later means appending entries here +
// data files.

import type { PokedexId } from "./dex";

export const GENERATIONS = [1, 2, 3, 4, 5] as const;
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
  | "leafgreen"
  | "diamond"
  | "pearl"
  | "platinum"
  | "heartgold"
  | "soulsilver"
  | "black"
  | "white"
  | "black-2"
  | "white-2";

export type Region = "kanto" | "johto" | "hoenn" | "sinnoh" | "unova";

// The 12 PokeAPI version-group names used by today's 19 games. Keyed
// off of, not derived from, the GAMES array below (that array is
// literal data, not a type-level source) -- so registering a new game
// whose version group isn't in this union is a compile error in
// src/lib/tms.ts's FILES_BY_VERSION_GROUP until this union (and that
// map) are both widened. This is the ONE narrowing this project makes
// to Game -- see the A4 note in docs/HANDOFF.md.
export type VersionGroupName =
  | "red-blue"
  | "yellow"
  | "gold-silver"
  | "crystal"
  | "ruby-sapphire"
  | "emerald"
  | "firered-leafgreen"
  | "diamond-pearl"
  | "platinum"
  | "heartgold-soulsilver"
  | "black-white"
  | "black-2-white-2";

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
   * PokeAPI pokédex(es) this game's actual entry list/numbers come from
   * (src/lib/dex.ts). Distinct from `region`: a regional Pokédex
   * includes returning species from earlier generations (e.g. Onix is
   * in the Johto dex), so this is NOT always "region's own species".
   * Every game today has exactly one; `pokedexes[0]` is the primary/
   * only dex used for single-dex UI (DexGrid, dex-number lookups, etc).
   * A later generation may have games with more than one regional dex.
   */
  pokedexes: PokedexId[];
  /** PokeAPI version-group id — source of this game's per-move data. */
  versionGroupId: number;
  /** PokeAPI version-group name — used to filter a Pokémon's learnset. */
  versionGroupName: VersionGroupName;
  /** PokeAPI version names whose flavor text this game shows. */
  flavorVersions: string[];
  /** Which mechanics this game's UI should surface (TMs, HMs, TRs, abilities, held items). */
  capabilities: GameCapabilities;
}

export interface GameCapabilities {
  hasAbilities: boolean;
  hasTms: boolean;
  hasHeldItems: boolean;
  hasHms: boolean;
  hasTrs: boolean;
}

// Every Gen I-III game shares this capability set today. Capabilities
// become the sole gating mechanism for abilities (in place of the
// `gen >= 3` check in gameHasAbilities below) starting in a later
// milestone, once per-game differences actually exist.
const DEFAULT_CAPS: GameCapabilities = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: true,
  hasTrs: false
};

export const GAMES: Game[] = [
  {
    id: "red",
    gen: 1,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 1,
    versionGroupName: "red-blue",
    flavorVersions: ["red"]
  },
  {
    id: "blue",
    gen: 1,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 1,
    versionGroupName: "red-blue",
    flavorVersions: ["blue"]
  },
  {
    id: "yellow",
    gen: 1,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 2,
    versionGroupName: "yellow",
    flavorVersions: ["yellow"]
  },
  {
    id: "gold",
    gen: 2,
    region: "johto",
    pokedexes: ["original-johto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 3,
    versionGroupName: "gold-silver",
    flavorVersions: ["gold"]
  },
  {
    id: "silver",
    gen: 2,
    region: "johto",
    pokedexes: ["original-johto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 3,
    versionGroupName: "gold-silver",
    flavorVersions: ["silver"]
  },
  {
    id: "crystal",
    gen: 2,
    region: "johto",
    pokedexes: ["original-johto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 4,
    versionGroupName: "crystal",
    flavorVersions: ["crystal"]
  },
  {
    id: "ruby-sapphire",
    gen: 3,
    region: "hoenn",
    pokedexes: ["hoenn"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 5,
    versionGroupName: "ruby-sapphire",
    flavorVersions: ["ruby", "sapphire"]
  },
  {
    id: "emerald",
    gen: 3,
    region: "hoenn",
    pokedexes: ["hoenn"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 6,
    versionGroupName: "emerald",
    flavorVersions: ["emerald"]
  },
  {
    id: "firered",
    gen: 3,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 21,
    versionGroupName: "firered-leafgreen",
    flavorVersions: ["firered"]
  },
  {
    id: "leafgreen",
    gen: 3,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 21,
    versionGroupName: "firered-leafgreen",
    flavorVersions: ["leafgreen"]
  },
  {
    id: "diamond",
    gen: 4,
    region: "sinnoh",
    pokedexes: ["original-sinnoh"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 8,
    versionGroupName: "diamond-pearl",
    flavorVersions: ["diamond"]
  },
  {
    id: "pearl",
    gen: 4,
    region: "sinnoh",
    pokedexes: ["original-sinnoh"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 8,
    versionGroupName: "diamond-pearl",
    flavorVersions: ["pearl"]
  },
  {
    id: "platinum",
    gen: 4,
    region: "sinnoh",
    pokedexes: ["extended-sinnoh"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 9,
    versionGroupName: "platinum",
    flavorVersions: ["platinum"]
  },
  {
    id: "heartgold",
    gen: 4,
    // HeartGold/SoulSilver are Johto games (they use the updated-johto
    // dex), not Sinnoh -- unlike DP/Platinum above.
    region: "johto",
    pokedexes: ["updated-johto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 10,
    versionGroupName: "heartgold-soulsilver",
    flavorVersions: ["heartgold"]
  },
  {
    id: "soulsilver",
    gen: 4,
    region: "johto",
    pokedexes: ["updated-johto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 10,
    versionGroupName: "heartgold-soulsilver",
    flavorVersions: ["soulsilver"]
  },
  {
    id: "black",
    gen: 5,
    region: "unova",
    pokedexes: ["original-unova"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 11,
    versionGroupName: "black-white",
    flavorVersions: ["black"]
  },
  {
    id: "white",
    gen: 5,
    region: "unova",
    pokedexes: ["original-unova"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 11,
    versionGroupName: "black-white",
    flavorVersions: ["white"]
  },
  {
    id: "black-2",
    gen: 5,
    region: "unova",
    pokedexes: ["updated-unova"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 14,
    versionGroupName: "black-2-white-2",
    flavorVersions: ["black-2"]
  },
  {
    id: "white-2",
    gen: 5,
    region: "unova",
    pokedexes: ["updated-unova"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 14,
    versionGroupName: "black-2-white-2",
    flavorVersions: ["white-2"]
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

// Whether a game's UI should show abilities. Abilities didn't exist
// before Generation 3, so the `gen >= 3` check stays authoritative
// alongside capabilities.hasAbilities for now; capabilities becomes the
// sole mechanism once per-game differences actually exist.
export function gameHasAbilities(game: Game): boolean {
  return game.capabilities.hasAbilities && game.gen >= 3;
}
