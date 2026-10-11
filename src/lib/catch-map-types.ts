export type CatchMapGameId = "red" | "blue" | "yellow";

export type CatchMapArea = {
  id: number;
  name: string;
  location: string | null;
  nodeId: string;
};

export type CatchMapEncounter = {
  pokemonId: number;
  pokemonName: string;
  sprite: string | null;
  game: CatchMapGameId;
  areaId: number;
  nodeId: string;
  method: string;
  minLevel: number;
  maxLevel: number;
  chance: number;
  conditions: string[];
};

export type CatchMapDataset = {
  game: CatchMapGameId;
  areas: CatchMapArea[];
  encounters: CatchMapEncounter[];
  coveredSpecies: number[];
  emptySpecies: number[];
};
