import areaData from "@/data/catch-map/gen5-map-areas.json";
import townMap from "@/data/catch-map/gen5-town-map.json";
import type { CatchMapGameId, CatchMapRegion } from "@/lib/catch-map-types";
import type { CatchMapGeometry } from "@/lib/catch-map-regions";
import type { CatchMapNode, CatchMapRoutePath } from "@/lib/catch-map-geometry";

type Area = { nodeId: string; sourceGames: CatchMapGameId[]; excludedFromNormalViews?: boolean };
type Anchor = { id: string; x: number; y: number };
type Point = readonly [number, number];

const areas = areaData as Area[];
const anchors = new Map((townMap.anchors as Anchor[]).map((anchor) => [anchor.id, anchor]));
const SCALE = townMap.scale as number;

const LABELS: Record<string, [string, string, string?]> = {
  "nuvema-town": ["Nuvema Town", "Cidade de Nuvema", "Nuvema"],
  "accumula-town": ["Accumula Town", "Cidade de Accumula", "Accumula"],
  "striaton-city": ["Striaton City", "Cidade de Striaton", "Striaton"],
  "nacrene-city": ["Nacrene City", "Cidade de Nacrene", "Nacrene"],
  "castelia-city": ["Castelia City", "Cidade de Castelia", "Castelia"],
  "nimbasa-city": ["Nimbasa City", "Cidade de Nimbasa", "Nimbasa"],
  "driftveil-city": ["Driftveil City", "Cidade de Driftveil", "Driftveil"],
  "mistralton-city": ["Mistralton City", "Cidade de Mistralton", "Mistralton"],
  "icirrus-city": ["Icirrus City", "Cidade de Icirrus", "Icirrus"],
  "opelucid-city": ["Opelucid City", "Cidade de Opelucid", "Opelucid"],
  "pokemon-league": ["Pokémon League", "Liga Pokémon", "League"],
  "lacunosa-town": ["Lacunosa Town", "Cidade de Lacunosa", "Lacunosa"],
  "undella-town": ["Undella Town", "Cidade de Undella", "Undella"],
  "black-city": ["Black City", "Cidade Negra", "Black City"],
  "white-forest": ["White Forest", "Floresta Branca", "White Forest"],
  "aspertia-city": ["Aspertia City", "Cidade de Aspertia", "Aspertia"],
  "floccesy-town": ["Floccesy Town", "Cidade de Floccesy", "Floccesy"],
  "virbank-city": ["Virbank City", "Cidade de Virbank", "Virbank"],
  "lentimas-town": ["Lentimas Town", "Cidade de Lentimas", "Lentimas"],
  "humilau-city": ["Humilau City", "Cidade de Humilau", "Humilau"],
  "celestial-tower": ["Celestial Tower", "Torre Celestial"],
  "celestial-tower-2": ["Celestial Tower", "Torre Celestial"],
  "ns-castle": ["N's Castle", "Castelo de N"],
  "challengers-cave": ["Challenger's Cave", "Caverna dos Desafiantes"],
  "route-1": ["Route 1", "Rota 1", "R1"], "route-2": ["Route 2", "Rota 2", "R2"],
  "route-3": ["Route 3", "Rota 3", "R3"], "route-4": ["Route 4", "Rota 4", "R4"],
  "route-5": ["Route 5", "Rota 5", "R5"], "route-6": ["Route 6", "Rota 6", "R6"],
  "route-7": ["Route 7", "Rota 7", "R7"], "route-8": ["Route 8", "Rota 8", "R8"],
  "route-9": ["Route 9", "Rota 9", "R9"], "route-10": ["Route 10", "Rota 10", "R10"],
  "route-11": ["Route 11", "Rota 11", "R11"], "route-12": ["Route 12", "Rota 12", "R12"],
  "route-13": ["Route 13", "Rota 13", "R13"], "route-14": ["Route 14", "Rota 14", "R14"],
  "route-15": ["Route 15", "Rota 15", "R15"], "route-16": ["Route 16", "Rota 16", "R16"],
  "route-17": ["Route 17", "Rota 17", "R17"], "route-18": ["Route 18", "Rota 18", "R18"],
  "route-19": ["Route 19", "Rota 19", "R19"], "route-20": ["Route 20", "Rota 20", "R20"],
  "route-21": ["Route 21", "Rota 21", "R21"], "route-22": ["Route 22", "Rota 22", "R22"],
  "route-23": ["Route 23", "Rota 23", "R23"],
};

const ROUTE_PATHS: Record<number, readonly Point[]> = {
  1: [[232,158],[232,148],[232,138]],
  2: [[232,138],[232,127],[231,127],[228,127],[228,118]],
  3: [[228,118],[214,118],[203,118]],
  4: [[132,130],[132,117],[132,91]],
  5: [[132,91],[118,91],[111,91]],
  6: [[74,91],[74,80],[57,80],[42,80]],
  7: [[40,67],[40,55],[57,55],[72,55]],
  8: [[74,43],[87,43],[87,44],[96,44],[96,41]],
  9: [[112,41],[112,44],[120,44],[132,44],[132,43]],
  10: [[132,43],[132,30],[140,30],[151,30],[151,20],[160,20]],
  11: [[132,43],[143,43],[153,43]],
  12: [[168,41],[177,41],[177,42],[190,42],[190,43]],
  13: [[190,43],[190,54],[206,54],[206,67],[224,67]],
  14: [[224,67],[224,80],[207,80],[207,91],[190,91]],
  15: [[190,91],[176,91],[168,91]],
  16: [[151,91],[151,92],[144,92],[144,91],[132,91]],
  17: [[232,151],[224,151],[224,159],[216,159],[211,159]],
  18: [[211,159],[204,159],[198,159]],
  19: [[14,153],[12,153],[12,135],[12,127],[33,127]],
  20: [[33,127],[33,129],[51,129],[69,129],[69,127]],
  21: [[224,67],[230,67],[230,61],[234,61],[234,53],[234,48],[235,48],[235,36]],
  22: [[235,36],[219,36],[208,36]],
  23: [[208,36],[208,30],[195,30],[195,16],[184,16]],
};

const BRIDGE_PATHS: Record<string, readonly Point[]> = {
  "driftveil-drawbridge": [[111,91],[111,89],[103,89],[95,89],[95,91]],
  "village-bridge": [[153,43],[153,41],[161,41],[168,41]],
  "marvelous-bridge": [[168,91],[168,89],[159,89],[151,89],[151,91]],
};

const REFERENCE_NODES = [
  "nuvema-town", "accumula-town", "striaton-city", "nacrene-city", "castelia-city", "nimbasa-city",
  "driftveil-city", "mistralton-city", "icirrus-city", "opelucid-city", "pokemon-league", "lacunosa-town",
  "undella-town", "anville-town", "black-city", "white-forest", "aspertia-city", "floccesy-town",
  "virbank-city", "lentimas-town", "humilau-city", "route-10", "victory-road",
];

const CITY_IDS = new Set(REFERENCE_NODES.filter((id) => !id.startsWith("route-") && id !== "victory-road"));
const BRIDGE_IDS = new Set(Object.keys(BRIDGE_PATHS));

function point(x: number, y: number): [number, number] {
  return [x / SCALE, y / SCALE];
}

function nodePosition(id: string, game: CatchMapGameId): [number, number] | undefined {
  if (id === "route-1") return point(232, 144); // shifted one route segment north to clear the Route 17 junction.
  if (id === "route-17") return point(217, 159); // one-grid projection adjustment clears the Route 18 junction.
  if (id === "route-21") return point(230, 67); // short marker offset clears the Undella Bay and Seaside Cave targets.
  if (id === "route-10") return point(140, 30); // BW map position inferred from the original map image.
  if (id === "victory-road" && (game === "black" || game === "white")) return point(160, 20); // BW entrance inferred.

  const inferredRaw: Record<string, Point> = {
    "nature-sanctuary": [48, 168], // remote inset; source has no town-map coordinate.
    "challengers-cave": [116, 51], // Route 9 vicinity; schematic inference.
    "cold-storage": [78, 104], // Driftveil vicinity; schematic inference.
    "underground-ruins": [72, 77], // near Clay Tunnel; schematic inference.
  };
  const inferred = inferredRaw[id];
  if (inferred) return point(inferred[0], inferred[1]);

  const anchorId = id === "celestial-tower" ? "celestial-tower-2" : id;
  const anchor = anchors.get(anchorId);
  return anchor ? point(anchor.x, anchor.y) : undefined;
}

function labelFor(id: string): [string, string, string?] {
  return LABELS[id] ?? [
    id.replace(/-/g, " ").replace(/\b\w/g, (character) => character.toUpperCase()),
    id.replace(/-/g, " ").replace(/\b\w/g, (character) => character.toUpperCase()),
  ];
}

function makeNode(id: string, game: CatchMapGameId): CatchMapNode {
  const position = nodePosition(id, game);
  if (!position) throw new Error(`No source-backed or documented inferred Gen V anchor for ${game} ${id}`);
  const [en, pt, short] = labelFor(id);
  const kind = id.startsWith("route-") || BRIDGE_IDS.has(id) ? "route" : CITY_IDS.has(id) ? "city" : "site";
  return { id, x: position[0], y: position[1], kind, en, pt, ...(short ? { short } : {}) };
}

function scaledPath(points: readonly Point[]): [number, number][] {
  return points.map(([x, y]) => point(x, y));
}

function scaledLandmass(points: readonly Point[]): string {
  const stepped: Point[] = [];
  points.forEach((start, index) => {
    const end = points[(index + 1) % points.length];
    stepped.push(start);
    if (start[0] !== end[0] && start[1] !== end[1]) {
      const bendX = Math.round((start[0] + end[0]) / 2);
      stepped.push([bendX, start[1]], [bendX, end[1]]);
    }
  });
  return `M${stepped.map(([x, y]) => `${x / SCALE} ${y / SCALE}`).join("L")}Z`;
}

export function catchMapGen5Geometry(game: CatchMapGameId, region: CatchMapRegion = "unova"): CatchMapGeometry {
  if (region !== "unova") throw new Error(`Gen V catch map has no region ${region}`);

  const selectableIds = new Set(
    areas.filter((area) => area.sourceGames.includes(game) && !area.excludedFromNormalViews).map((area) => area.nodeId),
  );
  const original = game === "black" || game === "white";
  const sequel = game === "black-2" || game === "white-2";
  const nodes = [...selectableIds].map((id) => makeNode(id, game));
  const referenceNodes = REFERENCE_NODES
    .filter((id) => !selectableIds.has(id)
      && (id !== "route-10" || original)
      && (id !== "victory-road" || original)
      && (id !== "black-city" || game === "black" || game === "black-2")
      && (id !== "white-forest" || game === "white" || game === "white-2")
      && (!["aspertia-city", "floccesy-town", "virbank-city", "lentimas-town", "humilau-city"].includes(id) || sequel))
    .map((id) => makeNode(id, game));

  const routes: CatchMapRoutePath[] = [];
  for (const [numberText, rawPoints] of Object.entries(ROUTE_PATHS)) {
    const number = Number(numberText);
    const locationId = `route-${number}`;
    if (!selectableIds.has(locationId) || (number === 10 && !original)) continue;
    routes.push({ locationId, points: scaledPath(rawPoints), ...([17,18,21].includes(number) ? { overWater: true } : {}) });
  }
  for (const [locationId, rawPoints] of Object.entries(BRIDGE_PATHS)) {
    if (selectableIds.has(locationId)) routes.push({ locationId, points: scaledPath(rawPoints) });
  }

  const landmasses = [
    scaledLandmass([[22,20],[38,8],[81,15],[125,7],[175,0],[213,12],[247,24],[254,64],[248,100],[233,110],[215,105],[192,108],[175,105],[151,108],[134,110],[110,111],[88,106],[64,109],[31,104],[20,80]]),
    scaledLandmass([[121,101],[146,102],[148,117],[147,140],[140,150],[119,149],[115,136],[118,116]]),
    scaledLandmass([[190,104],[248,98],[252,122],[252,172],[236,177],[223,171],[223,143],[213,135],[202,129],[190,130]]),
    ...(!original ? [scaledLandmass([[0,100],[85,100],[90,121],[83,145],[69,151],[51,146],[35,145],[24,170],[0,174]])] : []),
    scaledLandmass([[68,138],[80,138],[82,151],[68,153]]),
    scaledLandmass([[196,151],[207,151],[211,166],[198,169]]),
    scaledLandmass([[211,146],[219,145],[221,156],[211,158]]),
    scaledLandmass([[43,160],[53,160],[55,177],[43,178]]), // remote Nature Sanctuary inset.
    scaledLandmass([[0,24],[17,24],[21,30],[17,37],[0,37]]), // schematic Anville island.
  ];

  const decorativeRoads = [
    scaledPath([[132,130],[143,130],[143,121],[163,121],[190,121]]), // Skyarrow Bridge crossing, no encounter area.
    scaledPath([[190,121],[194,121],[194,125],[203,125],[203,118]]), // Pinwheel Forest to Nacrene.
    scaledPath([[96,41],[104,41],[112,41]]), // Tubeline Bridge, no encounter area.
    scaledPath([[95,91],[74,91]]), // west end of Driftveil Drawbridge to Driftveil.
    scaledPath([[42,80],[40,80],[40,67]]), // Chargestone Cave to Mistralton.
    scaledPath([[72,55],[74,55],[74,43]]), // Twist Mountain to Icirrus.
    ...(original ? [scaledPath([[160,20],[160,15],[170,15]])] : [scaledPath([[184,16],[170,16],[170,15]])]),
  ];
  const decorativeWaterways = [scaledPath([[216,159],[214,159],[214,151]])]; // Route 17 branch toward P2 Laboratory.
  const referencePaths = [
    { id: "skyarrow-bridge", points: decorativeRoads[0], en: "Skyarrow Bridge", pt: "Ponte Skyarrow" },
    { id: "pinwheel-nacrene-connection", points: decorativeRoads[1], en: "Pinwheel Forest–Nacrene connection", pt: "Ligação Floresta Pinwheel–Nacrene" },
    { id: "tubeline-bridge", points: decorativeRoads[2], en: "Tubeline Bridge", pt: "Ponte Tubeline" },
    { id: "driftveil-drawbridge-connection", points: decorativeRoads[3], en: "Driftveil–Drawbridge connection", pt: "Ligação Driftveil–Ponte Levadiça" },
    { id: "chargestone-mistralton-connection", points: decorativeRoads[4], en: "Chargestone–Mistralton connection", pt: "Ligação Chargestone–Mistralton" },
    { id: "twist-icirrus-connection", points: decorativeRoads[5], en: "Twist Mountain–Icirrus connection", pt: "Ligação Monte Twist–Icirrus" },
    { id: "victory-road-league-connection", points: decorativeRoads[6], en: "Victory Road–Pokémon League connection", pt: "Ligação Caminho da Vitória–Liga Pokémon" },
    { id: "route-17-p2-connection", points: decorativeWaterways[0], en: "Route 17–P2 Laboratory connection", pt: "Ligação Rota 17–Laboratório P2", overWater: true },
  ] as const;
  const inlets = [
    "M12.125 2.5H12.625V4.5H13V6.25H13.5V8H13.25V10H13.875V11.875H13.5V13.75H12.75V11.5H12.125V9.5H12.5V7.5H12.125Z",
    "M19.25 1.875H19.75V3.5H20.125V5.5H20.5V7.5H20.125V9.5H20.5V11.75H20V13.75H19.25V11.5H19.75V9.25H19.25V7.25H19.625V5.25H19.25Z",
  ].join("");

  return {
    region: "unova", nodes, referenceNodes, routes, decorativeRoads, decorativeWaterways, referencePaths, inlet: inlets,
    referenceNodesOnTop: true, landmasses, viewBox: "-1 -1 33 24", mark: "U",
  };
}
