import { catchMapGeometry, catchMapGen3GroupForNode } from "@/lib/catch-map-regions.ts";
import { getGame } from "@/lib/games.ts";
import { groupCatchMapSlots, type CatchMapEncounterGroup } from "@/lib/catch-map-groups.ts";
import type { CatchMapArea, CatchMapDataset, CatchMapRegion } from "@/lib/catch-map-types";
import type { CatchMapGameId } from "@/lib/catch-map-types";
import { catchMapNodeLabel } from "@/lib/catch-map-labels.ts";
import { CATCH_MAP_GAME_CONFIG } from "@/lib/catch-map-game-config.ts";

export type CatchMapSpeciesLocation = {
  nodeId: string;
  region: CatchMapRegion;
  areas: Array<{ area: CatchMapArea; groups: CatchMapEncounterGroup[] }>;
};

export function catchMapDetailMapHref(pokemonId: number, dex: string, view?: string, game?: CatchMapGameId, nodeId?: string, region?: CatchMapRegion) {
  const params = new URLSearchParams();
  if (game) params.set("game", game);
  params.set("dex", dex);
  if (view) params.set("view", view);
  params.set("pokemon", String(pokemonId));
  if (nodeId) params.set("location", nodeId);
  if (region) params.set("region", region);
  const islandGroup = region === "sevii" && nodeId ? catchMapGen3GroupForNode(nodeId) : undefined;
  if (islandGroup) params.set("islandGroup", islandGroup);
  return `/catch-map?${params.toString()}`;
}

export function catchMapDetailVersionHref(pokemonId: number, game: CatchMapGameId, view?: string) {
  const resolvedGame = getGame(game)!;
  const config = CATCH_MAP_GAME_CONFIG[game];
  const dex = config.dex;
  const params = new URLSearchParams({ game, dex });
  if (view) params.set("view", view);
  if (resolvedGame.gen === 2) params.set("region", "johto");
  return `/pokemon/${pokemonId}?${params.toString()}`;
}

/** Returns every recorded location for one species, retaining area-level groups. */
export function catchMapSpeciesLocations(dataset: CatchMapDataset, pokemonId: number, locale: string) {
  const rowsByNode = new Map<string, typeof dataset.encounters>();
  for (const row of dataset.encounters) {
    if (row.pokemonId !== pokemonId) continue;
    const region = row.region ?? "kanto";
    const key = `${region}:${row.nodeId}`;
    rowsByNode.set(key, [...(rowsByNode.get(key) ?? []), row]);
  }
  const game = dataset.game;
  const areaById = new Map(dataset.areas.map((area) => [area.id, area]));
  return [...rowsByNode.entries()]
    .filter(([key]) => {
      const [region,nodeId] = key.split(":");
      return catchMapGeometry(game,region as CatchMapRegion).nodes.some((node)=>node.id===nodeId);
    })
    .sort(([aKey], [bKey]) => {
      const [aRegion,aId]=aKey.split(":");
      const [bRegion,bId]=bKey.split(":");
      if (aRegion !== bRegion) return aRegion.localeCompare(bRegion);
      const a = catchMapGeometry(game,aRegion as CatchMapRegion).nodes.find((node)=>node.id===aId)!;
      const b = catchMapGeometry(game,bRegion as CatchMapRegion).nodes.find((node)=>node.id===bId)!;
      if (a.kind === "route" && b.kind !== "route") return -1;
      if (b.kind === "route" && a.kind !== "route") return 1;
      if (a.kind === "route" && b.kind === "route") return Number(a.id.slice(6)) - Number(b.id.slice(6));
      return catchMapNodeLabel(a, locale).localeCompare(catchMapNodeLabel(b, locale), locale);
    })
    .map(([key, rows]) => {
      const [region,nodeId]=key.split(":") as [CatchMapRegion,string];
      const rowsByArea = new Map<number, typeof rows>();
      for (const row of rows) rowsByArea.set(row.areaId, [...(rowsByArea.get(row.areaId) ?? []), row]);
      const areas = [...rowsByArea.entries()]
        .sort(([a], [b]) => a - b)
        .flatMap(([areaId, areaRows]) => {
          const area = areaById.get(areaId);
          return area ? [{ area, groups: groupCatchMapSlots(areaRows) }] : [];
        });
      return { nodeId, region, areas } satisfies CatchMapSpeciesLocation;
    });
}
