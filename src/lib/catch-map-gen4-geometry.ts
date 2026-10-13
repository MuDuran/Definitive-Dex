import gen4Areas from "@/data/catch-map/gen4-map-areas.json";
import { KANTO_NODES, type CatchMapNode, type CatchMapRoutePath } from "./catch-map-geometry.ts";
import { JOHTO_NODES, JOHTO_ROUTE_PATHS, JOHTO_LANDMASS_PATHS, JOHTO_COASTAL_INLET_PATH, GEN2_KANTO_NODES, GEN2_KANTO_ROUTE_PATHS, GEN2_KANTO_LANDMASS_PATHS, GEN2_KANTO_COASTAL_INLET_PATH } from "./catch-map-johto-geometry.ts";
import type { CatchMapRegion } from "./catch-map-types.ts";

type Area = { nodeId:string; region:string; location:string; sourceGames:string[]; playableGames?:string[] };
const areas=gen4Areas as Area[];
const SINNOH_CITIES: Record<string,[number,number,string,string]>={
  "twinleaf-town":[3,21,"Twinleaf Town","Cidade de Twinleaf"],"sandgem-town":[5,20,"Sandgem Town","Cidade de Sandgem"],"jubilife-city":[5,17,"Jubilife City","Cidade de Jubilife"],"canalave-city":[1,17,"Canalave City","Cidade de Canalave"],"oreburgh-city":[8,17,"Oreburgh City","Cidade de Oreburgh"],"floaroma-town":[5,14,"Floaroma Town","Cidade de Floaroma"],"eterna-city":[9,10,"Eterna City","Cidade de Eterna"],"hearthome-city":[14,16,"Hearthome City","Cidade de Hearthome"],"solaceon-town":[17,14,"Solaceon Town","Cidade de Solaceon"],"veilstone-city":[22,12,"Veilstone City","Cidade de Veilstone"],"pastoria-city":[18,20,"Pastoria City","Cidade de Pastoria"],"celestic-town":[14,10,"Celestic Town","Cidade de Celestic"],"snowpoint-city":[11,1,"Snowpoint City","Cidade de Snowpoint"],"sunyshore-city":[26,18,"Sunyshore City","Cidade de Sunyshore"],"sinnoh-pokemon-league":[26,11,"Pokémon League","Liga Pokémon"],"fight-area":[19,7,"Fight Area","Área de Batalha"],"survival-area":[20,4,"Survival Area","Área de Sobrevivência"],"resort-area":[25,8,"Resort Area","Área de Resort"]
};

// Route centers below follow the pinned Platinum town-map grid (x, z−6) and
// the connected town/route topology reviewed against the original map.
const SINNOH_ROUTE_POINTS:Record<number,readonly (readonly [number,number])[]>={
  201:[[3,21],[3,20],[5,20]],202:[[5,20],[5,17]],203:[[5,17],[8,17]],204:[[5,17],[5,14]],205:[[5,14],[6,14],[6,12],[8,12],[8,10],[9,10]],206:[[9,10],[9,16]],207:[[8,17],[8,16],[9,16],[11,16]],208:[[11,16],[14,16]],209:[[14,16],[17,16],[17,14]],210:[[17,14],[17,12],[17,10],[14,10]],211:[[9,10],[11,10],[14,10]],212:[[14,16],[14,20],[18,20]],213:[[18,20],[20,20],[20,19],[22,19],[22,18]],214:[[22,12],[22,18]],215:[[22,12],[17,12]],216:[[11,10],[11,6],[9,6]],217:[[9,6],[9,1],[11,1]],218:[[5,17],[1,17]],219:[[5,20],[5,21.5]],220:[[5,21.5],[5,23.5],[7,23.5],[7,22.5]],221:[[7,22.5],[7,22],[9,22]],222:[[22,18],[26,18]],223:[[26,18],[26,11]],224:[[26,11],[28,11],[28,9]],225:[[19,7],[19,4],[20,4]],226:[[20,4],[23,4]],227:[[23,4],[23,2]],228:[[23,4],[24,4],[24,7]],229:[[24,7],[25,7],[25,8]],230:[[19,7],[24,7]]
};
function orthogonal(points:readonly (readonly [number,number])[]):Array<readonly [number,number]>{
  return points.slice(1).reduce<Array<readonly [number,number]>>((result,point)=>{const prior=result[result.length-1];if(prior[0]!==point[0]&&prior[1]!==point[1])result.push([point[0],prior[1]]);result.push(point);return result;},[points[0]]);
}
const SINNOH_ROUTES:CatchMapRoutePath[]=Object.entries(SINNOH_ROUTE_POINTS).map(([number,points])=>({locationId:`route-${number}`,points:orthogonal(points),overWater:[220,223,226,230].includes(Number(number))}));
function routeMarker(route:CatchMapRoutePath):[number,number]{
  const candidates:Array<{length:number;clearance:number;point:[number,number]}> = [];
  const sinnohTargets=[...Object.entries(SINNOH_CITIES).map(([id,[x,y]])=>({id,x,y})),...new Map(areas.filter((area)=>area.region==="sinnoh"&&!area.nodeId.startsWith("route-")).map((area)=>{const city=SINNOH_CITIES[area.nodeId],point=city?[city[0],city[1]]:SITE_ANCHORS[area.nodeId];return point? [area.nodeId,{id:area.nodeId,x:point[0],y:point[1]}] as const:undefined;}).filter((entry):entry is readonly [string,{id:string;x:number;y:number}]=>Boolean(entry)).map(([id,target])=>[id,target])).values()];
  for(let i=1;i<route.points.length;i++){
    const [x1,y1]=route.points[i-1],[x2,y2]=route.points[i],length=Math.hypot(x2-x1,y2-y1);if(!length)continue;
    for(const fraction of [.25,.5,.75]){
      const point:[number,number]=[x1+(x2-x1)*fraction,y1+(y2-y1)*fraction];let clearance=Infinity;
      for(const other of SINNOH_ROUTES)if(other!==route)for(let j=1;j<other.points.length;j++){
        const [ax,ay]=other.points[j-1],[bx,by]=other.points[j],dx=bx-ax,dy=by-ay,square=dx*dx+dy*dy,t=square?Math.max(0,Math.min(1,((point[0]-ax)*dx+(point[1]-ay)*dy)/square)):0;
        clearance=Math.min(clearance,Math.hypot(point[0]-(ax+t*dx),point[1]-(ay+t*dy)));
      }
      for(const target of sinnohTargets)clearance=Math.min(clearance,Math.hypot(point[0]-target.x,point[1]-target.y));
      candidates.push({length,clearance,point});
    }
  }
  candidates.sort((a,b)=>b.clearance-a.clearance||b.length-a.length);
  if(!candidates.length)throw new Error(`Gen IV route has no selectable segment: ${route.locationId}`);return candidates[0].point;
}
function clearRouteProbe(route:CatchMapRoutePath,routes:readonly CatchMapRoutePath[],targets:readonly CatchMapNode[]):[number,number]{
  const candidates:Array<{clearance:number;length:number;point:[number,number]}>=[];
  for(let i=1;i<route.points.length;i++){
    const [x1,y1]=route.points[i-1],[x2,y2]=route.points[i],length=Math.hypot(x2-x1,y2-y1);if(!length)continue;
    for(const fraction of [.25,.5,.75]){
      const point:[number,number]=[x1+(x2-x1)*fraction,y1+(y2-y1)*fraction];let clearance=Infinity;
      for(const other of routes)if(other!==route)for(let j=1;j<other.points.length;j++){
        const [ax,ay]=other.points[j-1],[bx,by]=other.points[j],dx=bx-ax,dy=by-ay,square=dx*dx+dy*dy,t=square?Math.max(0,Math.min(1,((point[0]-ax)*dx+(point[1]-ay)*dy)/square)):0;
        clearance=Math.min(clearance,Math.hypot(point[0]-(ax+t*dx),point[1]-(ay+t*dy)));
      }
      for(const target of targets)clearance=Math.min(clearance,Math.hypot(point[0]-target.x,point[1]-target.y));
      candidates.push({clearance,length,point});
    }
  }
  candidates.sort((a,b)=>b.clearance-a.clearance||b.length-a.length);
  if(!candidates.length)throw new Error(`Gen IV route has no selectable probe: ${route.locationId}`);return candidates[0].point;
}
const SITE_ANCHORS:Record<string,[number,number]>={
  "route-201":[3,20],"route-202":[5,18.5],"route-203":[6.5,17],"route-204":[5,15.5],"route-205":[7,12],"route-206":[9,13],"route-207":[9,16],"route-208":[12.5,16],"route-209":[17,15],"route-210":[17,11],"route-211":[11,10],"route-212":[14,18],"route-213":[21,19],"route-214":[22,15],"route-215":[19.5,12],"route-216":[11,8],"route-217":[9,3.5],"route-218":[3,17],"route-219":[5,20.75],"route-220":[6,22.5],"route-221":[8.5,22.5],"route-222":[24,18],"route-223":[26,14.5],"route-224":[28,10],"route-225":[19,5.5],"route-226":[21.5,4],"route-227":[23,3],"route-228":[23.5,4],"route-229":[25,7.5],"route-230":[21.5,7],
  // Named sites use the nearest named map block/connected landmark. Dense
  // cave, lake, and facility markers are offset deliberately for clear taps.
  "mt-coronet":[12,12],"victory-road":[26,10],"roaming-sinnoh-area":[17,9],"great-marsh":[19,19.9],"trophy-garden":[15,17],"old-chateau":[7.2,10],"eterna-forest":[7,10.9],"stark-mountain":[24,3],"sinnoh-pokemart":[6.4,18.8],"sinnoh-hall-of-origin-1":[27,10],"hall-of-origin":[27,10],"spear-pillar":[12,9],"distortion-world":[13,9],"lake-verity":[2,20],"lake-acuity":[10,2],"lake-valor":[20,16],"acuity-lakefront":[10,1],"valor-lakefront":[21,17],"sendoff-spring":[23,17],"turnback-cave":[23,16],"sinjoh-ruins":[16,1],"newmoon-island":[4,2],"flower-paradise":[28,1],"embedded-tower":[-1.7,8.5],"oreburgh-mine":[9,18],"oreburgh-gate":[7.7,18],"wayward-cave":[8.2,13],"ravaged-path":[4.2,16],"iron-island":[3,9],"snowpoint-temple":[11,0],"floaroma-meadow":[4,14],"valley-windworks":[7,14],"fuego-ironworks":[5,12],"solaceon-ruins":[18,14],"maniac-tunnel":[20,14],"ruin-maniac-cave":[22.8,14],"lost-tower":[16.2,15],"snowpoint-city-north-west-house":[10,1],"roaming-johto-area":[9,7],"roaming-kanto-area":[15.5,1.5],"safari-zone-gate":[-2,5],"johto-safari-zone":[-2,4.2],"team-rocket-hq":[13,3],"johto-pokemart":[10,8],"bug-catching-contest":[6,6],"power-plant":[13.8,2]
};
const SINNOH_LAND=[
  "M0 16H2V14H4V12H5V10H8V8H9V1H10V-1H12V1H13V6H15V9H18V11H23V13H24V15H25V16H28V20H23V21H18V22H10V23H6V22H6V21H6V20.4H4.5V22H3V22H2V19H0Z",
  "M25 10H27V9H29V12H25Z",
  // The Battle Zone has two sea crossings: Route 226 through the central
  // channel and Route 230 along the southern bay. Even-odd subpaths keep the
  // small holes visible without pushing nearby land routes off the island.
  "M18 3H19V1H24V2H26V4H27V8H26V9H24V10H20V9H18Z M20.15 3.55H22.85V4.45H20.15Z M19.45 6.55H23.55V7.45H19.45Z",
  "M2.2 8.2H3.8V9.8H2.2Z",
  "M3.5 1.5H4.5V2.5H3.5Z",
  "M27.5 0.5H28.5V1.5H27.5Z"
] as const;

const HGSS_EXTRA:CatchMapNode[]=[
  {id:"route-47",x:-1,y:9,kind:"route",en:"Route 47",pt:"Rota 47",short:"R47"},{id:"route-48",x:-3,y:6,kind:"route",en:"Route 48",pt:"Rota 48",short:"R48"},
  {id:"johto-safari-zone",x:-2,y:4.2,kind:"site",en:"Johto Safari Zone",pt:"Zona do Safári de Johto"},{id:"safari-zone-gate",x:-2,y:5,kind:"site",en:"Safari Zone Gate",pt:"Entrada da Zona do Safári"},{id:"embedded-tower",x:-1.7,y:8.5,kind:"site",en:"Embedded Tower",pt:"Torre Encoberta"},
  {id:"sinjoh-ruins",x:17.2,y:0.5,kind:"site",en:"Sinjoh Ruins",pt:"Ruínas de Sinjoh"},{id:"team-rocket-hq",x:13,y:3,kind:"site",en:"Team Rocket HQ",pt:"QG da Equipe Rocket"},{id:"johto-pokemart",x:10,y:8,kind:"site",en:"Poké Mart delivery",pt:"Entrega no Poké Mart"},{id:"bug-catching-contest",x:5.5,y:5.5,kind:"site",en:"Bug-Catching Contest",pt:"Concurso de Captura de Insetos"},{id:"roaming-johto-area",x:9,y:7,kind:"site",en:"Roaming across Johto",pt:"Viajando por Johto"},{id:"roaming-kanto-area",x:15.5,y:1.5,kind:"site",en:"Roaming across Kanto",pt:"Viajando por Kanto"},
];
const HGSS_JOHTO_ROUTE_POINTS:Record<string,readonly (readonly [number,number])[]>={
  "route-29":[[16,12],[15,12],[14,12],[11,12]],"route-31":[[10,8],[10,5],[9,5]],"route-36":[[6,6],[7,6],[7,5],[9,5]],"route-37":[[7,5],[7,3]],"route-43":[[13,3],[13,1]],"route-45":[[16,3],[16,6],[16,8],[15,8],[15,10.5]],"route-46":[[15,10.5],[15,12]],"route-47":[[1,10],[-1,10],[-1,8],[-3,8],[-3,7]],"route-48":[[-3,7],[-3,5],[-2,5]]
};
const HGSS_JOHTO_ROUTE_PROBES:Record<string,[number,number]>={"route-29":[12.5,12],"route-31":[10,6.5],"route-36":[8,5],"route-37":[7,4],"route-43":[13,2],"route-45":[16,6.5],"route-46":[15,11.25],"route-47":[-1,9],"route-48":[-3,6]};
const HGSS_ROUTES:CatchMapRoutePath[]=JOHTO_ROUTE_PATHS.map((route)=>HGSS_JOHTO_ROUTE_POINTS[route.locationId]?{...route,points:orthogonal(HGSS_JOHTO_ROUTE_POINTS[route.locationId])}:route);
HGSS_ROUTES.push(...["route-47","route-48"].map((locationId)=>({locationId,points:orthogonal(HGSS_JOHTO_ROUTE_POINTS[locationId])})));
const HGSS_KANTO_NODES:CatchMapNode[]=[...GEN2_KANTO_NODES,...KANTO_NODES.filter((node)=>!GEN2_KANTO_NODES.some((old)=>old.id===node.id)),{id:"roaming-kanto-area",x:16.4,y:1.2,kind:"site",en:"Roaming across Kanto",pt:"Viajando por Kanto"}];
const HGSS_JOHTO_LAND=[...JOHTO_LANDMASS_PATHS,"M-4 4H-2V5H-1V6H0V10H-1V11H-3V10H-4Z"] as const;
type Gen4Geometry={region:CatchMapRegion;nodes:CatchMapNode[];referenceNodes?:CatchMapNode[];referenceNodesOnTop?:boolean;decorativeRoads?:readonly (readonly (readonly [number,number])[])[];routes:readonly CatchMapRoutePath[];landmasses:readonly string[];inlet?:string;viewBox:string;mark:string};
const gameGeometry=new Map<string,Gen4Geometry>();

function uniqueNodes(game:string,region:string,base:CatchMapNode[],extra:CatchMapNode[],anchors:Record<string,[number,number]>,cities:Record<string,[number,number,string,string]>={}){
  const known=new Map([...base,...extra].map((node)=>[node.id,{...node}]));
  const wanted=[...new Set(areas.filter((area)=>area.region===region&&(area.playableGames??area.sourceGames).includes(game)).map((area)=>area.nodeId))];
  const routeAnchors=new Map(SINNOH_ROUTES.map((route)=>[route.locationId,routeMarker(route)]));
  for(const id of wanted){
    const city=cities[id],position=routeAnchors.get(id)??anchors[id];
    if(known.has(id))continue;
    if(!position)throw new Error(`Gen IV ${region} area node lacks a curated map anchor: ${id}`);
    const title=id.replace(/-/g," ").replace(/\b\w/g,(letter)=>letter.toUpperCase());
    known.set(id,{id,x:position[0],y:position[1],kind:id.startsWith("route-")?"route":"site",en:city?.[2]??title,pt:city?.[3]??title,short:id.startsWith("route-")?`R${id.slice(6)}`:undefined});
  }
  if(region==="johto"&&(game==="heartgold"||game==="soulsilver")&&known.has("tin-tower")){known.get("tin-tower")!.en="Bell Tower";known.get("tin-tower")!.pt="Torre do Sino";}
  if(region==="johto"&&known.has("dark-cave")){known.get("dark-cave")!.x=10;known.get("dark-cave")!.y=5.5;}
  if(region==="johto"&&known.has("sprout-tower")){known.get("sprout-tower")!.x=8;known.get("sprout-tower")!.y=4;}
  if(region==="johto"&&known.has("ice-path")){known.get("ice-path")!.x=17;known.get("ice-path")!.y=4;}
  if(region==="johto"&&known.has("team-rocket-hq")){known.get("team-rocket-hq")!.x=14;known.get("team-rocket-hq")!.y=2.1;}
  if(region==="johto"&&known.has("sinjoh-ruins")){known.get("sinjoh-ruins")!.x=17.5;known.get("sinjoh-ruins")!.y=0;}
  if(region==="johto"&&known.has("roaming-johto-area")){known.get("roaming-johto-area")!.x=10.8;known.get("roaming-johto-area")!.y=7.3;}
  if(region==="johto")for(const[id,[x,y]]of Object.entries(HGSS_JOHTO_ROUTE_PROBES)){if(known.has(id)){known.get(id)!.x=x;known.get(id)!.y=y;}}
  if(region==="kanto"&&known.has("mt-silver")){known.get("mt-silver")!.x=1.4;known.get("mt-silver")!.y=5.5;}
  if(region==="kanto"&&known.has("victory-road")){known.get("victory-road")!.x=0;known.get("victory-road")!.y=5;}
  if(region==="kanto"&&known.has("cerulean-cave")){known.get("cerulean-cave")!.x=9;known.get("cerulean-cave")!.y=3;}
  if(region==="kanto"&&known.has("digletts-cave")){known.get("digletts-cave")!.x=3.3;known.get("digletts-cave")!.y=5.2;}
  return [...known.values()].filter((node)=>wanted.includes(node.id));
}
function make(game:string,region:"sinnoh"|"johto"|"kanto"){
  let nodes:CatchMapNode[],routes:readonly CatchMapRoutePath[],landmasses:readonly string[],inlet:string|undefined,viewBox:string,mark:string;
  if(region==="sinnoh"){
    const cityNodes=Object.entries(SINNOH_CITIES).map(([id,[x,y,en,pt]])=>({id,x,y,kind:"city" as const,en,pt}));
    nodes=uniqueNodes(game,region,cityNodes,[],SITE_ANCHORS,SINNOH_CITIES);routes=SINNOH_ROUTES.filter((route)=>nodes.some((node)=>node.id===route.locationId));landmasses=SINNOH_LAND;viewBox="-1 -1 30 25";mark="S";
  }else if(region==="johto"){
    nodes=uniqueNodes(game,region,JOHTO_NODES,HGSS_EXTRA,SITE_ANCHORS);routes=HGSS_ROUTES.filter((route)=>nodes.some((node)=>node.id===route.locationId));landmasses=HGSS_JOHTO_LAND;inlet=JOHTO_COASTAL_INLET_PATH;viewBox="-4 -1 23 18";mark="J";
  }else{
    nodes=uniqueNodes(game,region,HGSS_KANTO_NODES,[],SITE_ANCHORS);routes=GEN2_KANTO_ROUTE_PATHS.filter((route)=>nodes.some((node)=>node.id===route.locationId));landmasses=GEN2_KANTO_LANDMASS_PATHS;inlet=GEN2_KANTO_COASTAL_INLET_PATH;viewBox="-1 -1 18 18";mark="K";
  }
  for(const route of routes){const node=nodes.find((candidate)=>candidate.id===route.locationId);if(node){const[probeX,probeY]=clearRouteProbe(route,routes,nodes.filter((candidate)=>candidate.kind!=="route"));node.x=probeX;node.y=probeY;}}
  const referenceNodes=region==="sinnoh"?Object.entries(SINNOH_CITIES).map(([id,[x,y,en,pt]])=>({id,x,y,kind:"city" as const,en,pt})).filter((node)=>!nodes.some((selectable)=>selectable.id===node.id)):region==="johto"?JOHTO_NODES.filter((node)=>node.kind==="city"&&!nodes.some((selectable)=>selectable.id===node.id)):HGSS_KANTO_NODES.filter((node)=>node.kind==="city"&&!nodes.some((selectable)=>selectable.id===node.id));
  const decorativeRoads:Gen4Geometry["decorativeRoads"]=game==="heartgold"||game==="soulsilver"?region==="kanto"?[[[0,8],[0,4],[0,2]] as const]:undefined:undefined;
  return {region:region as CatchMapRegion,nodes,routes,referenceNodes,referenceNodesOnTop:true,decorativeRoads,landmasses,inlet,viewBox,mark};
}
export function catchMapGen4Geometry(game:string,region:"sinnoh"|"johto"|"kanto"){
  const key=`${game}:${region}`;if(!gameGeometry.has(key))gameGeometry.set(key,make(game,region));return gameGeometry.get(key)!;
}
export const GEN4_SINNOH_GEOMETRY=catchMapGen4Geometry("diamond","sinnoh");
export const GEN4_JOHTO_GEOMETRY=catchMapGen4Geometry("heartgold","johto");
export const GEN4_KANTO_GEOMETRY=catchMapGen4Geometry("heartgold","kanto");
