import { KANTO_NODES } from "./catch-map-geometry.ts";
import type { CatchMapEncounter } from "@/lib/catch-map-types";

export type CatchMapUrlPatch = {
  game?: string;
  location?: string | null;
  area?: number;
  pokemon?: number;
  method?: string;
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
  if (dex) params.set("dex", dex);
  if (view) params.set("view", view);
  params.delete("form");
  return params.toString();
}

export function firstCatchMapLocation(rows: CatchMapEncounter[], pokemonId?: number) {
  if (pokemonId === undefined) return undefined;
  return rows.find((row) => row.pokemonId === pokemonId)?.nodeId;
}

export function catchMapLocationOnGameChange({
  datasetLoaded,
  initialLocation,
  selectedLocation,
}: {
  datasetLoaded: boolean;
  initialLocation?: string;
  selectedLocation: string;
}) {
  const explicitLocationIsValid = Boolean(initialLocation && KANTO_NODES.some((node) => node.id === initialLocation));
  return datasetLoaded || explicitLocationIsValid ? selectedLocation : null;
}
