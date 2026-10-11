import { KANTO_NODES } from "@/lib/catch-map-geometry.ts";
import { groupCatchMapSlots, type CatchMapEncounterGroup } from "@/lib/catch-map-groups.ts";
import type { CatchMapArea, CatchMapDataset } from "@/lib/catch-map-types";
import type { CatchMapGameId } from "@/lib/catch-map-types";
import { catchMapNodeLabel } from "@/lib/catch-map-labels.ts";

export type CatchMapSpeciesLocation = {
  nodeId: string;
  areas: Array<{ area: CatchMapArea; groups: CatchMapEncounterGroup[] }>;
};

export function catchMapDetailMapHref(pokemonId: number, dex: string, view?: string, game?: CatchMapGameId, nodeId?: string) {
  const params = new URLSearchParams();
  if (game) params.set("game", game);
  params.set("dex", dex);
  if (view) params.set("view", view);
  params.set("pokemon", String(pokemonId));
  if (nodeId) params.set("location", nodeId);
  return `/catch-map?${params.toString()}`;
}

export function catchMapDetailVersionHref(pokemonId: number, game: CatchMapGameId, view?: string) {
  const params = new URLSearchParams({ game, dex: "kanto" });
  if (view) params.set("view", view);
  return `/pokemon/${pokemonId}?${params.toString()}`;
}

/** Returns every recorded location for one species, retaining area-level groups. */
export function catchMapSpeciesLocations(dataset: CatchMapDataset, pokemonId: number, locale: string) {
  const rowsByNode = new Map<string, typeof dataset.encounters>();
  for (const row of dataset.encounters) {
    if (row.pokemonId !== pokemonId) continue;
    rowsByNode.set(row.nodeId, [...(rowsByNode.get(row.nodeId) ?? []), row]);
  }

  const nodeById = new Map(KANTO_NODES.map((node) => [node.id, node]));
  const areaById = new Map(dataset.areas.map((area) => [area.id, area]));
  return [...rowsByNode.entries()]
    .filter(([nodeId]) => nodeById.has(nodeId))
    .sort(([aId], [bId]) => {
      const a = nodeById.get(aId)!;
      const b = nodeById.get(bId)!;
      if (a.kind === "route" && b.kind !== "route") return -1;
      if (b.kind === "route" && a.kind !== "route") return 1;
      if (a.kind === "route" && b.kind === "route") return Number(a.id.slice(6)) - Number(b.id.slice(6));
      return catchMapNodeLabel(a, locale).localeCompare(catchMapNodeLabel(b, locale), locale);
    })
    .map(([nodeId, rows]) => {
      const rowsByArea = new Map<number, typeof rows>();
      for (const row of rows) rowsByArea.set(row.areaId, [...(rowsByArea.get(row.areaId) ?? []), row]);
      const areas = [...rowsByArea.entries()]
        .sort(([a], [b]) => a - b)
        .flatMap(([areaId, areaRows]) => {
          const area = areaById.get(areaId);
          return area ? [{ area, groups: groupCatchMapSlots(areaRows) }] : [];
        });
      return { nodeId, areas } satisfies CatchMapSpeciesLocation;
    });
}
