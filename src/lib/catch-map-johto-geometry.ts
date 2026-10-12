import type { CatchMapNode, CatchMapRoutePath } from "./catch-map-geometry.ts";

// A schematic based on the original Game Boy Color world map. These anchors
// are intentionally approximate; they place every GSC encounter area on a
// selectable route, town, or landmark.
export const JOHTO_NODES: CatchMapNode[] = [
  { id:"new-bark-town",x:16,y:12,kind:"city",en:"New Bark Town",pt:"Cidade de New Bark" },
  { id:"route-29",x:14,y:12,kind:"route",en:"Route 29",pt:"Rota 29",short:"R29" },
  { id:"cherrygrove-city",x:11,y:12,kind:"city",en:"Cherrygrove City",pt:"Cidade de Cherrygrove" },
  { id:"route-30",x:11,y:10,kind:"route",en:"Route 30",pt:"Rota 30",short:"R30" },
  { id:"route-31",x:9,y:6.5,kind:"route",en:"Route 31",pt:"Rota 31",short:"R31" },
  { id:"violet-city",x:9,y:5,kind:"city",en:"Violet City",pt:"Cidade de Violet" },
  { id:"sprout-tower",x:8,y:4,kind:"site",en:"Sprout Tower",pt:"Torre Brotinho" },
  { id:"route-32",x:9,y:9,kind:"route",en:"Route 32",pt:"Rota 32",short:"R32" },
  { id:"union-cave",x:9,y:10,kind:"site",en:"Union Cave",pt:"Caverna Union" },
  { id:"route-33",x:8,y:12,kind:"route",en:"Route 33",pt:"Rota 33",short:"R33" },
  { id:"azalea-town",x:7,y:13,kind:"city",en:"Azalea Town",pt:"Cidade de Azalea" },
  { id:"slowpoke-well",x:8,y:14,kind:"site",en:"Slowpoke Well",pt:"Poço Slowpoke" },
  { id:"ilex-forest",x:5.2,y:12.5,kind:"site",en:"Ilex Forest",pt:"Floresta Ilex" },
  { id:"route-34",x:6,y:11,kind:"route",en:"Route 34",pt:"Rota 34",short:"R34" },
  { id:"goldenrod-city",x:5,y:9,kind:"city",en:"Goldenrod City",pt:"Cidade de Goldenrod" },
  { id:"route-35",x:6,y:7,kind:"route",en:"Route 35",pt:"Rota 35",short:"R35" },
  { id:"national-park",x:6,y:6,kind:"site",en:"National Park",pt:"Parque Nacional" },
  { id:"route-36",x:7,y:5,kind:"route",en:"Route 36",pt:"Rota 36",short:"R36" },
  { id:"route-37",x:8,y:4,kind:"route",en:"Route 37",pt:"Rota 37",short:"R37" },
  { id:"ecruteak-city",x:7,y:3,kind:"city",en:"Ecruteak City",pt:"Cidade de Ecruteak" },
  { id:"burned-tower",x:6,y:2,kind:"site",en:"Burned Tower",pt:"Torre Queimada" },
  { id:"tin-tower",x:8,y:2,kind:"site",en:"Tin Tower",pt:"Torre de Lata" },
  { id:"route-38",x:5,y:3,kind:"route",en:"Route 38",pt:"Rota 38",short:"R38" },
  { id:"route-39",x:4,y:4,kind:"route",en:"Route 39",pt:"Rota 39",short:"R39" },
  { id:"olivine-city",x:3,y:5,kind:"city",en:"Olivine City",pt:"Cidade de Olivine" },
  { id:"route-40",x:3,y:7,kind:"route",en:"Route 40",pt:"Rota 40",short:"R40" },
  { id:"route-41",x:2,y:9,kind:"route",en:"Route 41",pt:"Rota 41",short:"R41" },
  { id:"cianwood-city",x:1,y:10,kind:"city",en:"Cianwood City",pt:"Cidade de Cianwood" },
  { id:"route-42",x:9,y:3,kind:"route",en:"Route 42",pt:"Rota 42",short:"R42" },
  { id:"mt-mortar",x:10,y:4,kind:"site",en:"Mt. Mortar",pt:"Monte Mortar" },
  { id:"mahogany-town",x:13,y:3,kind:"city",en:"Mahogany Town",pt:"Cidade de Mahogany" },
  { id:"route-43",x:14,y:2,kind:"route",en:"Route 43",pt:"Rota 43",short:"R43" },
  { id:"lake-of-rage",x:13,y:1,kind:"site",en:"Lake of Rage",pt:"Lago da Fúria" },
  { id:"route-44",x:15,y:3,kind:"route",en:"Route 44",pt:"Rota 44",short:"R44" },
  { id:"ice-path",x:16,y:4,kind:"site",en:"Ice Path",pt:"Caminho de Gelo" },
  { id:"blackthorn-city",x:16,y:3,kind:"city",en:"Blackthorn City",pt:"Cidade de Blackthorn" },
  { id:"route-45",x:16,y:8,kind:"route",en:"Route 45",pt:"Rota 45",short:"R45" },
  { id:"route-46",x:15,y:11,kind:"route",en:"Route 46",pt:"Rota 46",short:"R46" },
  { id:"dark-cave",x:9.5,y:5.5,kind:"site",en:"Dark Cave",pt:"Caverna Escura" },
  { id:"ruins-of-alph",x:8,y:7,kind:"site",en:"Ruins of Alph",pt:"Ruínas de Alph" },
  { id:"whirl-islands",x:1,y:6,kind:"site",en:"Whirl Islands",pt:"Ilhas Redemoinho" },
  { id:"dragons-den",x:16.5,y:1,kind:"site",en:"Dragon's Den",pt:"Covil do Dragão" },
  { id:"tohjo-falls",x:14.5,y:13,kind:"site",en:"Tohjo Falls",pt:"Cachoeira Tohjo" },
  { id:"roaming-johto-area",x:9,y:7,kind:"site",en:"Johto roaming area",pt:"Área de roaming de Johto" },
];

export const JOHTO_ROUTE_PATHS: readonly CatchMapRoutePath[] = [
  { locationId:"route-29",points:[[16,12],[14,12],[11,12]] },
  { locationId:"route-30",points:[[11,12],[11,10],[10,10],[10,8]] },
  { locationId:"route-31",points:[[10,8],[9,8],[9,6.5],[9,5]] },
  { locationId:"route-32",points:[[9,5],[9,7],[9,9],[9,10]] },
  { locationId:"route-33",points:[[9,10],[8,10],[8,12],[7,12],[7,13]] },
  { locationId:"route-34",points:[[7,13],[6,13],[6,11],[5,11],[5,9]] },
  { locationId:"route-35",points:[[5,9],[6,9],[6,7],[6,6]] },
  { locationId:"route-36",points:[[6,6],[7,6],[7,5]] },
  { locationId:"route-37",points:[[7,5],[8,5],[8,4],[8,3],[7,3]] },
  { locationId:"route-38",points:[[7,3],[5,3]] },
  { locationId:"route-39",points:[[5,3],[4,3],[4,4],[3,4],[3,5]] },
  { locationId:"route-40",overWater:true,points:[[3,5],[3,7],[2,7],[2,8]] },
  { locationId:"route-41",overWater:true,points:[[2,8],[2,9],[1,9],[1,10]] },
  { locationId:"route-42",points:[[7,3],[9,3],[13,3]] },
  { locationId:"route-43",points:[[13,3],[14,3],[14,2],[13,2],[13,1]] },
  { locationId:"route-44",points:[[13,3],[15,3],[16,3]] },
  { locationId:"route-45",points:[[16,3],[16,6],[16,8],[15,8],[15,11]] },
  { locationId:"route-46",points:[[15,11],[15,12],[16,12]] },
];

export const JOHTO_LANDMASS_PATHS = [
  "M 5 3 H 7 V 2 H 10 V 1 H 13 V 0 H 16 V 1 H 18 V 4 H 17 V 6 H 18 V 9 H 17 V 11 H 18 V 14 H 16 V 15 H 12 V 14 H 9 V 15 H 6 V 14 H 4 V 12 H 5 V 10 H 3 V 8 H 4 V 6 H 3 V 4 H 5 Z",
  "M 0 9 H 2 V 10 H 3 V 12 H 2 V 13 H 0 Z",
  "M 1 5 H 2 V 6 H 1 Z",
  "M 2 4 H 3 V 5 H 2 Z",
  "M 3 3 H 4 V 4 H 3 Z",
] as const;
export const JOHTO_COASTAL_INLET_PATH = "M 6 3 H 10 V 4 H 9 V 6 H 8 V 8 H 7 V 10 H 6 V 8 H 5 V 6 H 6 V 4 Z";

// Gen II's Kanto is a smaller postgame region. It reuses familiar map
// landmarks while adding Routes 26–28 and dropping inaccessible facilities.
export { KANTO_NODES as KANTO_BASE_NODES, KANTO_ROUTE_PATHS as KANTO_BASE_ROUTE_PATHS, KANTO_LANDMASS_PATHS as KANTO_BASE_LANDMASS_PATHS, KANTO_COASTAL_INLET_PATH as KANTO_BASE_COASTAL_INLET_PATH } from "./catch-map-geometry.ts";
import { KANTO_NODES as baseNodes, KANTO_ROUTE_PATHS as baseRoutes, KANTO_LANDMASS_PATHS as baseLand, KANTO_COASTAL_INLET_PATH as baseInlet } from "./catch-map-geometry.ts";
export const GEN2_KANTO_NODES: CatchMapNode[] = [
  ...baseNodes.filter((node) => !["safari-zone","cerulean-cave","pokemon-tower","pokemon-mansion","cinnabar-lab","ss-anne"].includes(node.id)),
  { id:"route-26",x:0,y:10,kind:"route",en:"Route 26",pt:"Rota 26",short:"R26" },
  { id:"route-27",x:1,y:13,kind:"route",en:"Route 27",pt:"Rota 27",short:"R27" },
  { id:"route-28",x:1,y:4,kind:"route",en:"Route 28",pt:"Rota 28",short:"R28" },
  { id:"mt-silver",x:0.4,y:5.3,kind:"site",en:"Mt. Silver",pt:"Monte Silver" },
];
export const GEN2_KANTO_ROUTE_PATHS: readonly CatchMapRoutePath[] = [
  ...baseRoutes,
  { locationId:"route-26",points:[[0,8],[0,10],[1,10]] },
  { locationId:"route-27",overWater:true,points:[[1,10],[1,13],[2,13]] },
  { locationId:"route-28",points:[[0,4],[1,4]] },
];
export const GEN2_KANTO_LANDMASS_PATHS = baseLand;
export const GEN2_KANTO_COASTAL_INLET_PATH = baseInlet;
