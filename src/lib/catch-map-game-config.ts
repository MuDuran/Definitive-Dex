import type { CatchMapGameId, CatchMapRegion } from "@/lib/catch-map-types";

export const CATCH_MAP_GAME_CONFIG: Record<CatchMapGameId, {
  regions: readonly CatchMapRegion[];
  defaultRegion: CatchMapRegion;
  dex: "kanto" | "original-johto" | "hoenn";
  speciesCap: number;
}> = {
  red: { regions:["kanto"], defaultRegion:"kanto", dex:"kanto", speciesCap:151 },
  blue: { regions:["kanto"], defaultRegion:"kanto", dex:"kanto", speciesCap:151 },
  yellow: { regions:["kanto"], defaultRegion:"kanto", dex:"kanto", speciesCap:151 },
  gold: { regions:["johto","kanto"], defaultRegion:"johto", dex:"original-johto", speciesCap:251 },
  silver: { regions:["johto","kanto"], defaultRegion:"johto", dex:"original-johto", speciesCap:251 },
  crystal: { regions:["johto","kanto"], defaultRegion:"johto", dex:"original-johto", speciesCap:251 },
  ruby: { regions:["hoenn"], defaultRegion:"hoenn", dex:"hoenn", speciesCap:386 },
  sapphire: { regions:["hoenn"], defaultRegion:"hoenn", dex:"hoenn", speciesCap:386 },
  emerald: { regions:["hoenn"], defaultRegion:"hoenn", dex:"hoenn", speciesCap:386 },
  firered: { regions:["kanto","sevii"], defaultRegion:"kanto", dex:"kanto", speciesCap:386 },
  leafgreen: { regions:["kanto","sevii"], defaultRegion:"kanto", dex:"kanto", speciesCap:386 },
};

export function catchMapGameConfig(game: CatchMapGameId) {
  return CATCH_MAP_GAME_CONFIG[game];
}
