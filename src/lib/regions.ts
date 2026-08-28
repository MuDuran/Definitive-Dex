import type { Region } from "./games";

export interface RegionDex {
  /** PokeAPI pokedex name (kanto / johto / hoenn). */
  pokedexName: string;
  /** National id of the species right before this dex starts. */
  nationalOffset: number;
  speciesCount: number;
}

// Gen 1-3 regional dexes align with the National Dex, so offsets are
// fixed constants. Later generations get the same treatment when added.
export const REGION_DEX: Record<Region, RegionDex> = {
  kanto: { pokedexName: "kanto", nationalOffset: 0, speciesCount: 151 },
  johto: { pokedexName: "johto", nationalOffset: 151, speciesCount: 100 },
  hoenn: { pokedexName: "hoenn", nationalOffset: 251, speciesCount: 135 }
};

export function regionalNumber(nationalId: number, region: Region): number {
  return nationalId - REGION_DEX[region].nationalOffset;
}
