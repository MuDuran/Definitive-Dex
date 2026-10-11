import { KANTO_NODES } from "./catch-map-geometry.ts";
import type { CatchMapEncounter } from "@/lib/catch-map-types";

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
