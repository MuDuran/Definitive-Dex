import { KANTO_NODES, type CatchMapNode } from "./catch-map-geometry.ts";
import type { CatchMapEncounter, CatchMapRegion } from "@/lib/catch-map-types";

export type CatchMapUrlPatch = {
  game?: string;
  location?: string | null;
  area?: number;
  pokemon?: number;
  method?: string;
  region?: string;
  islandGroup?: string | null;
};

export function patchCatchMapQuery(baseQuery: string, patch: CatchMapUrlPatch, dex?: string, view?: string) {
  const params = new URLSearchParams(baseQuery.startsWith("?") ? baseQuery.slice(1) : baseQuery);
  if (patch.game !== undefined) params.set("game", patch.game);
  if (patch.location === null) params.delete("location");
  else if (patch.location !== undefined) params.set("location", patch.location);
  if (patch.area === -1) params.delete("area");
  else if (patch.area !== undefined) params.set("area", String(patch.area));
  if (patch.pokemon === -1) params.delete("pokemon");
  else if (patch.pokemon !== undefined) params.set("pokemon", String(patch.pokemon));
  if (patch.method !== undefined) params.set("method", patch.method);
  if (patch.region !== undefined) params.set("region", patch.region);
  if (patch.islandGroup === null) params.delete("islandGroup");
  else if (patch.islandGroup !== undefined) params.set("islandGroup", patch.islandGroup);
  if (dex) params.set("dex", dex);
  if (view) params.set("view", view);
  params.delete("form");
  return params.toString();
}

export function firstCatchMapLocation(rows: CatchMapEncounter[], pokemonId?: number, region?: CatchMapRegion) {
  if (pokemonId === undefined) return undefined;
  return rows.find((row) => row.pokemonId === pokemonId && (region === undefined || (row.region ?? "kanto") === region))?.nodeId;
}

export function catchMapMethodForRegion(method: string, rows: readonly Pick<CatchMapEncounter, "method" | "region">[], region: CatchMapRegion) {
  return method === "all" || rows.some((row) => row.method === method && (row.region ?? "kanto") === region) ? method : "all";
}

export function catchMapHasAlternativeMethod(rows: readonly Pick<CatchMapEncounter, "nodeId" | "areaId" | "pokemonId" | "method">[], {
  location,
  area,
  pokemon,
  method,
}: { location: string; area?: number; pokemon?: number; method: string }) {
  return method !== "all" && rows.some((row) => row.nodeId === location
    && (area === undefined || row.areaId === area)
    && (pokemon === undefined || row.pokemonId === pokemon)
    && row.method !== method);
}

export function catchMapDexForGame(gameDexes: readonly string[], currentDex: string) {
  return gameDexes.includes(currentDex) ? currentDex : gameDexes[0];
}

export function catchMapLocationOnGameChange({
  datasetLoaded,
  initialLocation,
  selectedLocation,
  nodes = KANTO_NODES,
}: {
  datasetLoaded: boolean;
  initialLocation?: string;
  selectedLocation: string;
  nodes?: readonly CatchMapNode[];
}) {
  const explicitLocationIsValid = Boolean(initialLocation && nodes.some((node) => node.id === initialLocation));
  return datasetLoaded || explicitLocationIsValid ? selectedLocation : null;
}
