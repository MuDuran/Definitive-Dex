import { KANTO_NODES, KANTO_ROUTE_PATHS, KANTO_LANDMASS_PATHS, KANTO_COASTAL_INLET_PATH } from "./catch-map-geometry.ts";
import { GEN2_KANTO_NODES, GEN2_KANTO_ROUTE_PATHS, GEN2_KANTO_LANDMASS_PATHS, GEN2_KANTO_COASTAL_INLET_PATH, JOHTO_NODES, JOHTO_ROUTE_PATHS, JOHTO_LANDMASS_PATHS, JOHTO_COASTAL_INLET_PATH } from "./catch-map-johto-geometry.ts";
import type { CatchMapGameId, CatchMapRegion } from "./catch-map-types.ts";
import type { CatchMapNode, CatchMapRoutePath } from "./catch-map-geometry.ts";
import { HOENN_GEOMETRY, SEVII_GEOMETRY, FRLG_KANTO_GEOMETRY, catchMapGen3Geometry, catchMapGen3GroupForNode } from "./catch-map-gen3-geometry.ts";
import { catchMapGen4Geometry, GEN4_SINNOH_GEOMETRY, GEN4_JOHTO_GEOMETRY, GEN4_KANTO_GEOMETRY } from "./catch-map-gen4-geometry.ts";
import { catchMapGen5Geometry } from "./catch-map-gen5-geometry.ts";
import { CATCH_MAP_GAME_CONFIG } from "./catch-map-game-config.ts";
export { catchMapGen3GroupForNode };

export type CatchMapGeometry = {
  region: CatchMapRegion;
  nodes: CatchMapNode[];
  referenceNodes?: CatchMapNode[];
  referenceNodesOnTop?: boolean;
  referencePaths?: readonly { id: string; points: readonly (readonly [number, number])[]; en: string; pt: string; overWater?: boolean }[];
  decorativeRoads?: readonly (readonly (readonly [number, number])[])[];
  decorativeWaterways?: readonly (readonly (readonly [number, number])[])[];
  routes: readonly CatchMapRoutePath[];
  landmasses: readonly string[];
  inlet?: string;
  viewBox: string;
  mark: string;
};

export function catchMapGeometry(game: CatchMapGameId | undefined, region: CatchMapRegion = "kanto", islandGroup?: "123"|"45"|"67"): CatchMapGeometry {
  if (game === "ruby" || game === "sapphire" || game === "emerald") return catchMapGen3Geometry(game, "hoenn");
  if (game === "firered" || game === "leafgreen") return region === "sevii" ? catchMapGen3Geometry(game, "sevii", islandGroup) : FRLG_KANTO_GEOMETRY;
  if (game === "gold" || game === "silver" || game === "crystal") {
    return region === "johto"
      ? { region, nodes: JOHTO_NODES, routes: JOHTO_ROUTE_PATHS, landmasses: JOHTO_LANDMASS_PATHS, inlet: JOHTO_COASTAL_INLET_PATH, viewBox: "-1 -1 19 18", mark: "J" }
      : { region, nodes: GEN2_KANTO_NODES, routes: GEN2_KANTO_ROUTE_PATHS, landmasses: GEN2_KANTO_LANDMASS_PATHS, inlet: GEN2_KANTO_COASTAL_INLET_PATH, viewBox: "-1 -1 18 18", mark: "K" };
  }
  if (["diamond","pearl","platinum"].includes(game ?? "")) return catchMapGen4Geometry(game!, "sinnoh");
  if (game === "heartgold" || game === "soulsilver") return catchMapGen4Geometry(game, region === "kanto" ? "kanto" : "johto");
  if (game === "black" || game === "white" || game === "black-2" || game === "white-2") return catchMapGen5Geometry(game, region);
  if (!game && region === "sinnoh") return GEN4_SINNOH_GEOMETRY;
  if (!game && region === "johto") return GEN4_JOHTO_GEOMETRY;
  if (!game && region === "kanto") return GEN4_KANTO_GEOMETRY;
  return { region: "kanto", nodes: KANTO_NODES, routes: KANTO_ROUTE_PATHS, landmasses: KANTO_LANDMASS_PATHS, inlet: KANTO_COASTAL_INLET_PATH, viewBox: "-1 -1 18 18", mark: "K" };
}

export function catchMapNode(game: CatchMapGameId | undefined, nodeId: string) {
  if (!game) {
    return [...JOHTO_NODES, ...GEN2_KANTO_NODES, ...KANTO_NODES,...HOENN_GEOMETRY.nodes,...SEVII_GEOMETRY.nodes,...FRLG_KANTO_GEOMETRY.nodes,...GEN4_SINNOH_GEOMETRY.nodes,...GEN4_JOHTO_GEOMETRY.nodes,...GEN4_KANTO_GEOMETRY.nodes,...catchMapGen5Geometry("black").nodes,...catchMapGen5Geometry("black-2").nodes].find((candidate) => candidate.id === nodeId);
  }
  for (const region of CATCH_MAP_GAME_CONFIG[game].regions) {
    const node = catchMapGeometry(game, region).nodes.find((candidate) => candidate.id === nodeId);
    if (node) return node;
  }
  return undefined;
}

export function nearestCatchMapRoute(routes: readonly CatchMapRoutePath[], x: number, y: number): string | undefined {
  let nearest: { id: string; distance: number } | undefined;
  for (const route of routes) for (let index = 1; index < route.points.length; index++) {
    const [x1,y1]=route.points[index-1], [x2,y2]=route.points[index];
    const dx=x2-x1,dy=y2-y1,length=dx*dx+dy*dy;
    const projection=length===0?0:Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/length));
    const distance=Math.hypot(x-(x1+projection*dx),y-(y1+projection*dy));
    if (!nearest||distance<nearest.distance) nearest={id:route.locationId,distance};
  }
  return nearest?.id;
}

export function nearestInteractiveMapPath(
  routes: readonly CatchMapRoutePath[],
  referencePaths: NonNullable<CatchMapGeometry["referencePaths"]>,
  x: number,
  y: number,
): { kind: "location" | "referencePath"; id: string; distance: number } | undefined {
  let nearest: { kind: "location" | "referencePath"; id: string; distance: number } | undefined;
  const consider = (kind: "location" | "referencePath", id: string, points: readonly (readonly [number, number])[]) => {
    for (let index = 1; index < points.length; index++) {
      const [x1, y1] = points[index - 1];
      const [x2, y2] = points[index];
      const dx = x2 - x1, dy = y2 - y1, length = dx * dx + dy * dy;
      const projection = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length));
      const distance = Math.hypot(x - (x1 + projection * dx), y - (y1 + projection * dy));
      if (!nearest || distance < nearest.distance) nearest = { kind, id, distance };
    }
  };
  for (const route of routes) for (const points of [route.points, ...(route.branches ?? [])]) consider("location", route.locationId, points);
  for (const path of referencePaths) consider("referencePath", path.id, path.points);
  return nearest;
}
