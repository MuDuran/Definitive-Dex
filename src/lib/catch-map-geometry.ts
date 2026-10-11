export type CatchMapNode = {
  id: string;
  x: number;
  y: number;
  kind: "route" | "city" | "site";
  en: string;
  pt: string;
  short?: string;
  shortPt?: string;
};

// Kanto route and town points follow pret/pokered's public town-map
// coordinates (data/maps/town_map_entries.asm). Dungeon/building markers
// are offset slightly from those geographic anchor points so each remains
// a practical target on the schematic.
export const KANTO_NODES: CatchMapNode[] = [
  { id:"pallet-town",x:2,y:11,kind:"city",en:"Pallet Town",pt:"Cidade de Pallet",short:"Pallet",shortPt:"Pallet" },
  { id:"viridian-city",x:2,y:8,kind:"city",en:"Viridian City",pt:"Cidade de Viridian",short:"Viridian",shortPt:"Viridian" },
  { id:"pewter-city",x:2,y:3,kind:"city",en:"Pewter City",pt:"Cidade de Pewter",short:"Pewter",shortPt:"Pewter" },
  { id:"cerulean-city",x:10,y:2,kind:"city",en:"Cerulean City",pt:"Cidade de Cerulean",short:"Cerulean",shortPt:"Cerulean" },
  { id:"lavender-town",x:14,y:5,kind:"city",en:"Lavender Town",pt:"Cidade de Lavender",short:"Lavender",shortPt:"Lavender" },
  { id:"vermilion-city",x:10,y:9,kind:"city",en:"Vermilion City",pt:"Cidade de Vermilion",short:"Vermilion",shortPt:"Vermilion" },
  { id:"celadon-city",x:7,y:5,kind:"city",en:"Celadon City",pt:"Cidade de Celadon",short:"Celadon",shortPt:"Celadon" },
  { id:"fuchsia-city",x:8,y:13,kind:"city",en:"Fuchsia City",pt:"Cidade de Fuchsia",short:"Fuchsia",shortPt:"Fuchsia" },
  { id:"cinnabar-island",x:2,y:15,kind:"city",en:"Cinnabar Island",pt:"Ilha Cinnabar",short:"Cinnabar",shortPt:"Cinnabar" },
  { id:"indigo-plateau",x:0,y:2,kind:"city",en:"Indigo Plateau",pt:"Planalto Índigo",short:"Indigo",shortPt:"Índigo" },
  { id:"saffron-city",x:10,y:5,kind:"city",en:"Saffron City",pt:"Cidade de Saffron",short:"Saffron",shortPt:"Saffron" },
  { id:"route-1",x:2,y:10,kind:"route",en:"Route 1",pt:"Rota 1",short:"R1" },
  { id:"route-2",x:2,y:6,kind:"route",en:"Route 2",pt:"Rota 2",short:"R2" },
  { id:"route-3",x:4,y:3,kind:"route",en:"Route 3",pt:"Rota 3",short:"R3" },
  { id:"route-4",x:8,y:2,kind:"route",en:"Route 4",pt:"Rota 4",short:"R4" },
  { id:"route-5",x:10,y:3,kind:"route",en:"Route 5",pt:"Rota 5",short:"R5" },
  { id:"route-6",x:10,y:8,kind:"route",en:"Route 6",pt:"Rota 6",short:"R6" },
  { id:"route-7",x:8,y:5,kind:"route",en:"Route 7",pt:"Rota 7",short:"R7" },
  { id:"route-8",x:13,y:5,kind:"route",en:"Route 8",pt:"Rota 8",short:"R8" },
  { id:"route-9",x:13,y:2,kind:"route",en:"Route 9",pt:"Rota 9",short:"R9" },
  { id:"route-10",x:14,y:4,kind:"route",en:"Route 10",pt:"Rota 10",short:"R10" },
  { id:"route-11",x:12,y:9,kind:"route",en:"Route 11",pt:"Rota 11",short:"R11" },
  { id:"route-12",x:14,y:9,kind:"route",en:"Route 12",pt:"Rota 12",short:"R12" },
  { id:"route-13",x:13,y:11,kind:"route",en:"Route 13",pt:"Rota 13",short:"R13" },
  { id:"route-14",x:11,y:12,kind:"route",en:"Route 14",pt:"Rota 14",short:"R14" },
  { id:"route-15",x:10,y:13,kind:"route",en:"Route 15",pt:"Rota 15",short:"R15" },
  { id:"route-16",x:5,y:5,kind:"route",en:"Route 16",pt:"Rota 16",short:"R16" },
  { id:"route-17",x:4,y:8,kind:"route",en:"Route 17",pt:"Rota 17",short:"R17" },
  { id:"route-18",x:6,y:13,kind:"route",en:"Route 18",pt:"Rota 18",short:"R18" },
  { id:"route-19",x:6,y:15,kind:"route",en:"Route 19",pt:"Rota 19",short:"R19" },
  { id:"route-20",x:4,y:15,kind:"route",en:"Route 20",pt:"Rota 20",short:"R20" },
  { id:"route-21",x:2,y:13,kind:"route",en:"Route 21",pt:"Rota 21",short:"R21" },
  { id:"route-22",x:0,y:8,kind:"route",en:"Route 22",pt:"Rota 22",short:"R22" },
  { id:"route-23",x:0,y:6,kind:"route",en:"Route 23",pt:"Rota 23",short:"R23" },
  { id:"route-24",x:10,y:1,kind:"route",en:"Route 24",pt:"Rota 24",short:"R24" },
  { id:"route-25",x:11,y:0,kind:"route",en:"Route 25",pt:"Rota 25",short:"R25" },
  { id:"viridian-forest",x:2.45,y:4.2,kind:"site",en:"Viridian Forest",pt:"Floresta de Viridian" },
  { id:"mt-moon",x:6,y:2.7,kind:"site",en:"Mt. Moon",pt:"Monte Lua" },
  { id:"rock-tunnel",x:14.65,y:3.1,kind:"site",en:"Rock Tunnel",pt:"Túnel da Rocha" },
  { id:"power-plant",x:15,y:4.7,kind:"site",en:"Power Plant",pt:"Usina de Energia" },
  { id:"ss-anne",x:9.4,y:9.6,kind:"site",en:"S.S. Anne",pt:"S.S. Anne" },
  { id:"victory-road",x:0.55,y:4.8,kind:"site",en:"Victory Road",pt:"Caminho da Vitória" },
  { id:"pokemon-league",x:0.6,y:1.35,kind:"site",en:"Pokémon League",pt:"Liga Pokémon" },
  { id:"underground-path",x:11.1,y:5.65,kind:"site",en:"Underground Path",pt:"Passagem Subterrânea" },
  { id:"pokemon-tower",x:14.65,y:5.8,kind:"site",en:"Pokémon Tower",pt:"Torre Pokémon" },
  { id:"safari-zone",x:8.5,y:12.25,kind:"site",en:"Safari Zone",pt:"Zona do Safári" },
  { id:"seafoam-islands",x:5,y:14.5,kind:"site",en:"Seafoam Islands",pt:"Ilhas Espuma" },
  { id:"pokemon-mansion",x:2.6,y:15.45,kind:"site",en:"Pokémon Mansion",pt:"Mansão Pokémon" },
  { id:"digletts-cave",x:3.1,y:4.7,kind:"site",en:"Diglett's Cave",pt:"Caverna dos Diglett" },
  { id:"cerulean-cave",x:9.25,y:1.3,kind:"site",en:"Cerulean Cave",pt:"Caverna de Cerulean" },
  { id:"fighting-dojo",x:10.55,y:5.4,kind:"site",en:"Fighting Dojo",pt:"Dojo de Luta" },
  { id:"silph-co",x:10.65,y:4.55,kind:"site",en:"Silph Co.",pt:"Silph Co." },
  { id:"celadon-mansion",x:7.55,y:4.55,kind:"site",en:"Celadon Mansion",pt:"Mansão de Celadon" },
  { id:"prize-corner",x:6.55,y:4.7,kind:"site",en:"Prize Corner",pt:"Cassino de Celadon" },
  { id:"cinnabar-lab",x:2.65,y:14.55,kind:"site",en:"Cinnabar Lab",pt:"Laboratório de Cinnabar" },
];

export const KANTO_CONNECTIONS: [string, string][] = [
  ["pallet-town","route-1"],["route-1","viridian-city"],["viridian-city","route-2"],["route-2","pewter-city"],
  ["pewter-city","route-3"],["route-3","mt-moon"],["mt-moon","route-4"],["route-4","cerulean-city"],
  ["cerulean-city","route-24"],["route-24","route-25"],["cerulean-city","route-5"],["route-5","saffron-city"],
  ["saffron-city","route-6"],["route-6","vermilion-city"],["saffron-city","route-7"],["route-7","celadon-city"],
  ["saffron-city","route-8"],["route-8","lavender-town"],["cerulean-city","route-9"],["route-9","route-10"],
  ["route-10","lavender-town"],["vermilion-city","route-11"],["route-11","lavender-town"],["lavender-town","route-12"],
  ["route-12","route-13"],["route-13","route-14"],["route-14","route-15"],["route-15","fuchsia-city"],
  ["celadon-city","route-16"],["route-16","route-17"],["route-17","route-18"],["route-18","fuchsia-city"],
  ["fuchsia-city","route-19"],["route-19","route-20"],["route-20","cinnabar-island"],["pallet-town","route-21"],
  ["route-21","cinnabar-island"],["viridian-city","route-22"],["route-22","route-23"],["route-23","indigo-plateau"],
];

export const CATCH_MAP_PROVENANCE = "Kanto town and route coordinates adapted from pret/pokered data/maps/town_map_entries.asm (https://github.com/pret/pokered/blob/master/data/maps/town_map_entries.asm). Dungeon markers use nearby positions from that same town map table.";
