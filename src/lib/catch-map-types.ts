export type CatchMapGameId = "red" | "blue" | "yellow" | "gold" | "silver" | "crystal" | "ruby" | "sapphire" | "emerald" | "firered" | "leafgreen" | "diamond" | "pearl" | "platinum" | "heartgold" | "soulsilver" | "black" | "white" | "black-2" | "white-2";
export type CatchMapRegion = "kanto" | "johto" | "hoenn" | "sevii" | "sinnoh" | "unova";

export type CatchMapArea = {
  id: number;
  name: string;
  location: string | null;
  nodeId: string;
  region?: CatchMapRegion;
  sourceGames?: CatchMapGameId[];
  regionByGame?: Partial<Record<CatchMapGameId, CatchMapRegion>>;
  nodeIdByGame?: Partial<Record<CatchMapGameId, string>>;
};

export type CatchMapEncounter = {
  pokemonId: number;
  pokemonName: string;
  sprite: string | null;
  game: CatchMapGameId;
  region?: CatchMapRegion;
  areaId: number;
  nodeId: string;
  method: string;
  minLevel: number;
  maxLevel: number;
  chance: number;
  conditions: string[];
  sourcePokemonId?: number;
  formSlug?: string;
  sourceChance?: number;
  chanceBasis?: string;
  excludedFromNormalViews?: boolean;
};

export type CatchMapDataset = {
  game: CatchMapGameId;
  areas: CatchMapArea[];
  encounters: CatchMapEncounter[];
  coveredSpecies: number[];
  emptySpecies: number[];
  totalSpecies: number;
};
