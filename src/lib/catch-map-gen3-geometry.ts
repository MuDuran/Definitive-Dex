import source from "@/data/catch-map/gen3-map-sections.json";
import { KANTO_NODES, KANTO_ROUTE_PATHS, KANTO_LANDMASS_PATHS, KANTO_COASTAL_INLET_PATH, type CatchMapNode, type CatchMapRoutePath } from "./catch-map-geometry.ts";
import gen3AreaSource from "@/data/catch-map/gen3-map-areas.json";

type Section = { id: string; name: string; x?: number; y?: number; width?: number; height?: number };
type SectionSource = { repositories: Record<string, { data: { map_sections: Section[] } }> };
const mapSource = source as SectionSource;
const areas = gen3AreaSource as unknown as Array<{ id:number; nodeId: string; region: string; location: string; sourceGames:string[]; playableGames?:string[]; regionByGame:Record<string,string>; nodeIdByGame:Record<string,string> }>;
const SEVII_GROUP: Record<string,"123"|"45"|"67"> = { "one-island":"123","two-island":"123","three-island":"123","three-isle-port":"123","kindle-road":"123","treasure-beach":"123","cape-brink":"123","bond-bridge":"123","mt-ember":"123","berry-forest":"123", "four-island":"45","five-island":"45","resort-gorgeous":"45","water-labyrinth":"45","five-isle-meadow":"45","memorial-pillar":"45","icefall-cave":"45","lost-cave":"45","navel-rock":"45", "six-island":"67","seven-island":"67","ruin-valley":"67","trainer-tower":"67","canyon-entrance":"67","sevault-canyon":"67","tanoby-ruins":"67","birth-island":"67","outcast-island":"67","green-path":"67","water-path":"67","altering-cave":"67","pattern-bush":"67" };
const SEVII_PAGE_SECTIONS: Record<"123"|"45"|"67", string[]> = {
  "123": ["ONE_ISLAND","TWO_ISLAND","THREE_ISLAND","THREE_ISLE_PORT","KINDLE_ROAD","TREASURE_BEACH","CAPE_BRINK","BOND_BRIDGE","MT_EMBER","BERRY_FOREST","EMBER_SPA"],
  "45": ["FOUR_ISLAND","FIVE_ISLAND","RESORT_GORGEOUS","WATER_LABYRINTH","FIVE_ISLE_MEADOW","MEMORIAL_PILLAR","NAVEL_ROCK","ICEFALL_CAVE","LOST_CAVE"],
  "67": ["SIX_ISLAND","SEVEN_ISLAND","OUTCAST_ISLAND","GREEN_PATH","WATER_PATH","RUIN_VALLEY","TRAINER_TOWER","CANYON_ENTRANCE","SEVAULT_CANYON","TANOBY_RUINS","SEVII_ISLE_22","SEVII_ISLE_23","SEVII_ISLE_24","PATTERN_BUSH","ALTERING_CAVE","BIRTH_ISLAND","TANOBY_CHAMBERS","TANOBY_KEY"]
};

// Curated, orthogonal Hoenn roads. Points use the captured region-map grid as
// a loose geographic frame; route ownership and map-section names still come
// from the committed source snapshot. Shared endpoints are deliberate towns
// or route junctions. Each route is its own selectable path.
const HOENN_ROUTE_POINTS: Record<number, readonly (readonly [number,number])[]> = {
  101:[[4.5,11.5],[4.5,9.5]],
  102:[[4.5,9.5],[3,9.5],[1.5,9.5]],
  103:[[4.5,9.5],[4.5,8],[7.5,8],[7.5,7],[8.5,7]],
  104:[[1.5,9.5],[1.5,7.5],[0.5,7.5],[0.5,6]],
  105:[[0.5,7.5],[0.5,10],[0.5,12.5]],
  106:[[0.5,12.5],[0.5,13.5],[0,13.5],[0,14.5],[2.5,14.5]],
  107:[[2.5,14.5],[2.5,15.5],[5,15.5],[5,14.5]],
  108:[[5,14.5],[8.5,14.5],[8.5,13.5],[8.5,12.5]],
  109:[[8.5,11],[8.5,12.5]],
  110:[[8.5,11],[8.5,10],[8.5,8.5],[8.5,7],[8.5,6.5]],
  111:[[8.5,6.5],[8.5,5],[8.5,3.5],[8.5,2]],
  112:[[5.5,3.5],[7,3.5],[8.5,3.5]],
  113:[[3.5,0.5],[4.5,0.5],[8.5,0.5],[8.5,2]],
  114:[[3.5,0.5],[1.5,0.5],[1.5,1.5]],
  115:[[1.5,1.5],[1.5,4],[0.5,4],[0.5,6]],
  116:[[0.5,6],[4.5,6],[4.5,6.5]],
  117:[[4.5,6.5],[6.5,6.5],[8.5,6.5]],
  118:[[8.5,6.5],[12.5,6.5],[12.5,7.5]],
  119:[[12.5,7.5],[13.5,7.5],[13.5,5.5],[11.5,5.5],[11.5,0.5],[12.5,0.5]],
  120:[[12.5,0.5],[12.5,1.5],[13.5,1.5],[13.5,3.5],[14.5,3.5]],
  121:[[14.5,3.5],[16.5,3.5],[18.5,3.5]],
  122:[[16.5,3.5],[16.5,4],[15.5,4],[15.5,5.5],[16.5,5.5]],
  123:[[12.5,7.5],[12.5,8.5],[16.5,8.5],[16.5,5.5]],
  124:[[18.5,3.5],[21,3.5],[23,3.5],[23,5.5],[24,5.5],[24.8,5.5]],
  125:[[24,5.5],[24,3.5]],
  126:[[22.5,7.5],[24,7.5],[25.5,7.5]],
  127:[[25.5,5.5],[25.5,7.5],[25.5,8.5]],
  128:[[25.5,8.5],[26.5,8.5],[28.5,8.5]],
  129:[[26.5,8.5],[26.5,10.5],[25,10.5]],
  130:[[25,10.5],[22.5,10.5]],
  131:[[22.5,10.5],[20,10.5],[17.5,10.5]],
  132:[[17.5,10.5],[17.5,11.5],[16.5,11.5],[16.5,10.5]],
  133:[[16.5,10.5],[15,10.5],[13.5,10.5]],
  134:[[13.5,10.5],[9.5,10.5],[9.5,11],[8.5,11]],
};

const LABELS: Record<string, [string,string]> = {
  "littleroot-town":["Littleroot Town","Cidade de Littleroot"], "petalburg-city":["Petalburg City","Cidade de Petalburg"], "rustboro-city":["Rustboro City","Cidade de Rustboro"], "dewford-town":["Dewford Town","Cidade de Dewford"], "slateport-city":["Slateport City","Cidade de Slateport"], "mauville-city":["Mauville City","Cidade de Mauville"], "verdanturf-town":["Verdanturf Town","Cidade de Verdanturf"], "fallarbor-town":["Fallarbor Town","Cidade de Fallarbor"], "lavaridge-town":["Lavaridge Town","Cidade de Lavaridge"], "fortree-city":["Fortree City","Cidade de Fortree"], "lilycove-city":["Lilycove City","Cidade de Lilycove"], "mossdeep-city":["Mossdeep City","Cidade de Mossdeep"], "sootopolis-city":["Sootopolis City","Cidade de Sootopolis"], "ever-grande-city":["Ever Grande City","Cidade de Ever Grande"], "pacifidlog-town":["Pacifidlog Town","Cidade de Pacifidlog"],
  "petalburg-woods":["Petalburg Woods","Bosque de Petalburg"], "rusturf-tunnel":["Rusturf Tunnel","Túnel Rusturf"], "granite-cave":["Granite Cave","Caverna Granito"], "fiery-path":["Fiery Path","Trilha Ígnea"], "jagged-pass":["Jagged Pass","Trilha Íngreme"], "meteor-falls":["Meteor Falls","Cachoeira Meteoro"], "desert-underpass":["Desert Underpass","Passagem do Deserto"], "mt-pyre":["Mt. Pyre","Monte Pyre"], "shoal-cave":["Shoal Cave","Caverna da Praia"], "abandoned-ship":["Abandoned Ship","Navio Abandonado"], "new-mauville":["New Mauville","Nova Mauville"], "magma-hideout":["Magma Hideout","Esconderijo Magma"], "team-aqua-hideout":["Aqua Hideout","Esconderijo Aqua"], "team-magma-hideout":["Magma Hideout","Esconderijo Magma"], "seafloor-cavern":["Seafloor Cavern","Caverna do Fundo do Mar"], "cave-of-origin":["Cave of Origin","Caverna da Origem"], "sky-pillar":["Sky Pillar","Pilar Celeste"], "safari-zone":["Safari Zone","Zona do Safári"], "mirage-tower":["Mirage Tower","Torre Miragem"], "mirage-island":["Mirage Island","Ilha Miragem"], "southern-island":["Southern Island","Ilha do Sul"], "desert-ruins":["Desert Ruins","Ruínas do Deserto"], "island-cave":["Island Cave","Caverna da Ilha"], "ancient-tomb":["Ancient Tomb","Tumba Antiga"], "terra-cave":["Terra Cave · variable entrance","Caverna Terra · entrada variável"], "marine-cave":["Marine Cave · variable entrance","Caverna Marinha · entrada variável"], "birth-island":["Birth Island · event site inset","Ilha Berço · local de evento"], "faraway-island":["Faraway Island · event site inset","Ilha Remota · local de evento"], "navel-rock":["Navel Rock · event site inset","Umbigo da Rocha · local de evento"], "roaming-hoenn-area":["Roaming across Hoenn","Viajando por Hoenn"], "roaming-kanto-area":["Roaming across Kanto","Viajando por Kanto"], "battle-frontier":["Battle Frontier","Fronteira de Batalha"], "victory-road":["Victory Road","Caminho da Vitória"], "altering-cave":["Altering Cave","Caverna Alteração"], "artisan-cave":["Artisan Cave · Battle Frontier","Caverna Artesão · Fronteira de Batalha"],
  "one-island":["One Island","Ilha Um"], "two-island":["Two Island","Ilha Dois"], "three-island":["Three Island","Ilha Três"], "four-island":["Four Island","Ilha Quatro"], "five-island":["Five Island","Ilha Cinco"], "six-island":["Six Island","Ilha Seis"], "seven-island":["Seven Island","Ilha Sete"], "three-isle-port":["Three Isle Port","Porto da Ilha Três"], "kindle-road":["Kindle Road","Trilha Kindle"], "treasure-beach":["Treasure Beach","Praia do Tesouro"], "cape-brink":["Cape Brink","Cabo Limite"], "bond-bridge":["Bond Bridge","Ponte do Vínculo"], "water-path":["Water Path","Caminho da Água"], "ruin-valley":["Ruin Valley","Vale das Ruínas"], "canyon-entrance":["Canyon Entrance","Entrada do Cânion"], "sevault-canyon":["Sevault Canyon","Cânion Sevault"], "tanoby-ruins":["Tanoby Ruins","Ruínas Tanoby"], "berry-forest":["Berry Forest","Floresta das Frutas"], "icefall-cave":["Icefall Cave","Caverna da Geada"], "lost-cave":["Lost Cave","Caverna Perdida"], "pattern-bush":["Pattern Bush","Bosque Padrão"], "trainer-tower":["Trainer Tower","Torre dos Treinadores"], "resort-gorgeous":["Resort Gorgeous","Resort Magnífico"], "water-labyrinth":["Water Labyrinth","Labirinto Aquático"], "five-isle-meadow":["Five Isle Meadow","Prado da Ilha Cinco"], "memorial-pillar":["Memorial Pillar","Pilar Memorial"], "outcast-island":["Outcast Island","Ilha Deserta"], "green-path":["Green Path","Trilha Verde"], "mt-ember":["Mt. Ember","Monte Brasa"], "event-transfer-marker":["Event distribution or transfer","Distribuição ou transferência de evento"],
};

function title(id: string) { return id.split("-").map((part) => part === "mt" ? "Mt." : part[0]?.toUpperCase()+part.slice(1)).join(" "); }
function label(id: string): [string,string] { return LABELS[id] ?? (id.startsWith("route-") ? [`Route ${id.slice(6)}`,`Rota ${id.slice(6)}`] : [title(id),title(id)]); }
const HOENN_CITIES: CatchMapNode[] = [
  ["littleroot-town",4.5,11.5],["oldale-town",4.5,9.5],["petalburg-city",1.5,9.5],
  ["rustboro-city",0.5,6],["dewford-town",2.5,14.5],["slateport-city",8.5,11],
  ["mauville-city",8.5,6.5],["verdanturf-town",4.5,6.5],["fallarbor-town",3.5,0.5],
  ["lavaridge-town",5.5,3.5],["fortree-city",12.5,0.5],["lilycove-city",18.5,3.5],
  ["mossdeep-city",25,5.5],["sootopolis-city",21.5,7.5],["ever-grande-city",27.5,9.3],
  ["pacifidlog-town",17.5,10.5],
].map(([id,x,y])=>{ const [en,pt]=label(String(id)); return {id:String(id),x:Number(x),y:Number(y),kind:"city" as const,en,pt}; });
function sectionId(nodeId: string, region: "hoenn" | "sevii") {
  if (nodeId.startsWith("route-")) return `MAPSEC_ROUTE_${nodeId.slice(6).toUpperCase()}`;
  if (region === "hoenn") {
    const overrides: Record<string,string> = { "battle-frontier":"BATTLE_FRONTIER", "victory-road":"VICTORY_ROAD", "safari-zone":"SAFARI_ZONE", "roaming-hoenn-area":"", "artisan-cave":"", "terra-cave":"", "marine-cave":"", "faraway-island":"", "birth-island":"", "navel-rock":"", "altering-cave":"", "mirage-tower":"", "desert-underpass":"", "magma-hideout":"MAGMA_HIDEOUT", "team-magma-hideout":"AQUA_HIDEOUT_OLD", "team-aqua-hideout":"AQUA_HIDEOUT" };
    if (Object.hasOwn(overrides,nodeId)) return overrides[nodeId] ? `MAPSEC_${overrides[nodeId]}` : "";
    return `MAPSEC_${nodeId.replace(/-town$/, "_TOWN").replace(/-city$/, "_CITY").replace(/-/g,"_").toUpperCase()}`;
  }
  const overrides: Record<string,string> = { "one-island":"ONE_ISLAND", "two-island":"TWO_ISLAND", "three-island":"THREE_ISLAND", "four-island":"FOUR_ISLAND", "five-island":"FIVE_ISLAND", "six-island":"SIX_ISLAND", "seven-island":"SEVEN_ISLAND", "navel-rock":"NAVEL_ROCK", "birth-island":"BIRTH_ISLAND", "mt-ember":"MT_EMBER", "trainer-tower":"TRAINER_TOWER", "tanoby-ruins":"TANOBY_RUINS", "faraway-island":"", "roaming-kanto-area":"" };
  if (Object.hasOwn(overrides,nodeId)) return overrides[nodeId] ? `MAPSEC_${overrides[nodeId]}` : "";
  return `MAPSEC_${nodeId.replace(/-/g,"_").toUpperCase()}`;
}
function sectionRows(region: "hoenn"|"sevii") { return mapSource.repositories[region === "hoenn" ? "emerald" : "firered"].data.map_sections; }
function nodeFor(id: string, region: "hoenn"|"sevii", sourceLocation?: string): CatchMapNode {
  const rows = sectionRows(region);
  const fallbackSectionId=sectionId(sourceLocation ?? id,region);
  const section = rows.find((row) => row.id === sectionId(id,region)) ?? (fallbackSectionId ? rows.find((row)=>row.id.endsWith(fallbackSectionId.replace("MAPSEC_",""))) : undefined);
  const inset = !section || section.x === undefined || section.y === undefined || section.x === 0 && section.y === 0;
  let x = inset ? (region === "hoenn" ? 27 : 17) : section!.x! + Math.max(0,(section!.width ?? 1)/2);
  let y = inset ? (region === "hoenn" ? 14 : 1) : section!.y! + Math.max(0,(section!.height ?? 1)/2);
  if (region === "sevii") {
    const group=SEVII_GROUP[id] ?? "123";
    if (inset) {
      const insetPoints: Record<string,[number,number]>={"mt-ember":[0.7,7.3],"berry-forest":[18.2,11.4],"icefall-cave":[2.5,3.4],"lost-cave":[18.5,9.6],"altering-cave":[15.8,1.7],"pattern-bush":[3.2,12.8]};
      [x,y]=insetPoints[id] ?? (group==="123"?[2,4]:group==="45"?[10,8]:[7,12]);
    }
  }
  if (region === "hoenn") {
    const city = HOENN_CITIES.find((candidate)=>candidate.id===id);
    if (city) { x=city.x; y=city.y; }
    const offsets: Record<string,[number,number]>={"jagged-pass":[7.2,2.5],"fiery-path":[5.4,4.5],"magma-hideout":[7.5,4.2],"mt-pyre":[17.5,4.5],"cave-of-origin":[21.8,8.3],"mirage-island":[26,15],"mirage-tower":[27.4,13.4],"desert-underpass":[28.5,14.8]};
    offsets["team-magma-hideout"]=[19.5,3.5];
    if (offsets[id]) [x,y]=offsets[id];
  }
  if (inset && region === "hoenn") {
    const insets: Record<string,[number,number]>={"roaming-hoenn-area":[29.2,14],"event-transfer-marker":[29.2,12],"terra-cave":[29.2,10],"marine-cave":[29.2,8],"birth-island":[29.2,6],"faraway-island":[29.2,4],"navel-rock":[29.2,2],"artisan-cave":[27.8,15.4],"altering-cave":[27.8,13.4]};
    if (insets[id]) [x,y]=insets[id];
  }
  // Position non-geographic event/roaming markers in a clearly schematic inset.
  if (id === "roaming-hoenn-area") { x=29.2; y=14; }
  if (id === "roaming-kanto-area") { x=16.5; y=1.2; }
  const [en,pt] = label(id);
  const namedRoutes=new Set(["kindle-road","treasure-beach","cape-brink","bond-bridge","water-path","green-path","canyon-entrance","sevault-canyon","five-isle-meadow","outcast-island","ruin-valley"]);
  const kind: CatchMapNode["kind"] = id.startsWith("route-") || region==="sevii"&&namedRoutes.has(id) ? "route" : /town|city$/.test(id) || /^(one|two|three|four|five|six|seven)-island$/.test(id) ? "city" : "site";
  return { id,x,y,kind,en,pt,short:id.startsWith("route-")?`R${id.slice(6)}`:namedRoutes.has(id)?title(id):undefined,shortPt:id.startsWith("route-")?`R${id.slice(6)}`:namedRoutes.has(id)?title(id):undefined };
}

function regionNodes(region: "hoenn"|"sevii", selectedGame?: string, selectedGroup?:"123"|"45"|"67") {
  const seen = new Map<string,string>();
  for (const area of areas) for (const sourceGame of area.playableGames ?? area.sourceGames) {
    if ((!selectedGame || sourceGame===selectedGame) && area.regionByGame[sourceGame]===region) {
      const nodeId=area.nodeIdByGame[sourceGame];
      if (region==="sevii"&&selectedGroup&&SEVII_GROUP[nodeId]!==selectedGroup) continue;
      if (!seen.has(nodeId)) seen.set(nodeId,area.location);
    }
  }
  if (region === "hoenn") {
    for (let route=101;route<=134;route++) if (!seen.has(`route-${route}`)) seen.set(`route-${route}`,`route-${route}`);
  }
  if (region==="sevii") for (const id of ["kindle-road","treasure-beach","cape-brink","bond-bridge","five-isle-meadow","outcast-island","green-path","water-path","ruin-valley","canyon-entrance","sevault-canyon"]) {
    if ((!selectedGroup||SEVII_GROUP[id]===selectedGroup) && sectionRows(region).some((row)=>row.id===sectionId(id,region))) seen.set(id,id);
  }
  return [...seen].map(([id,location])=>nodeFor(id,region,location));
}
function routePaths(nodes: CatchMapNode[], region: "hoenn"|"sevii"): CatchMapRoutePath[] {
  return nodes.filter((node)=>node.kind==="route").map((node)=>{
    const section = sectionRows(region).find((row)=>row.id===sectionId(node.id,region));
    const width=section?.width ?? 1, height=section?.height ?? 1;
    const routeNumber=Number(node.id.slice(6));
    const points: readonly (readonly [number,number])[] = region === "hoenn"
      ? HOENN_ROUTE_POINTS[routeNumber]
      : width>height ? [[node.x-width/2,node.y],[node.x+width/2,node.y]] : [[node.x,node.y-height/2],[node.x,node.y+height/2]];
    const branches = region === "hoenn" && routeNumber === 124
      ? [[[23,5.5],[22.5,5.5],[22.5,7.5]] as const]
      : undefined;
    const overWater=region==="sevii" ? node.id==="water-path" : [105,106,107,108,109,122].includes(routeNumber)||routeNumber>=124;
    return { locationId:node.id,points,branches,overWater };
  });
}
function landmassPaths(region: "hoenn"|"sevii", selectedGroup?:"123"|"45"|"67") {
  const rows = sectionRows(region).filter((row)=>row.x!==undefined&&row.y!==undefined&&row.width&&row.height&&!(row.x===0&&row.y===0)&&!row.id.includes("UNDERWATER")&&(!row.id.includes("ROUTE") || region==="sevii" || Number(row.id.match(/\d+/)?.[0]??0)<124));
  if (region==="hoenn") return [
    "M0 5H2V3H1V0H12V1H14V2H17V1H18V3H20V5H19V7H18V9H19V9.5H18V10H9V11H6V12H4V11H2V10H0V8Z M15.5 4H16V3.8H17.4V4.1H18.1V4.9H17.5V5.2H16.5V5.5H15.5Z",
    "M1.7 13.6H3.3V14H4V15H3V15.5H1.5V14.5H1Z",
    "M16.7 10H18.3V10.4H18.5V11.2H17.2V11H16.7Z",
    "M23.7 4.6H25.7V4.9H26.5V6H25.5V6.4H24V6H23.7Z",
    "M20.4 6.7H21.2V6.5H22.3V7H22.8V8H22V8.5H20.6V8H20.3Z",
    "M26.5 8.1H27.8V8.4H28.5V9.8H27.5V10H26.5Z",
    "M21 11.4H22V11.1H23.8V12H24V13H23H21.2Z",
  ];
  const groups=selectedGroup?[selectedGroup]:["123","45","67"] as const;
  return groups.map((group)=>rows.filter((row)=>SEVII_PAGE_SECTIONS[group].some((section)=>row.id===`MAPSEC_${section}`)).map((row)=>`M${row.x} ${row.y}h${row.width}v${row.height}h-${row.width}z`).join(""));
}
function makeGeometry(region: "hoenn"|"sevii", game?:string, group?:"123"|"45"|"67") {
  const nodes=regionNodes(region,game,group);
  const referenceNodes=region==="hoenn"?HOENN_CITIES.filter((city)=>!nodes.some((node)=>node.id===city.id)):[];
  const routes=routePaths(nodes,region);
  if (region === "hoenn") for (const route of routes) {
    const node=nodes.find((candidate)=>candidate.id===route.locationId)!;
    const routeLines=[route.points,...(route.branches??[])];
    const candidates=routeLines.flatMap((line)=>line.slice(1).map((point,index)=>[(line[index][0]+point[0])/2,(line[index][1]+point[1])/2] as const));
    const clearances=candidates.map(([x,y])=>{
      const other=Math.min(...routes.filter((candidate)=>candidate!==route).flatMap((candidate)=>[candidate.points,...(candidate.branches??[])].flatMap((line)=>line.slice(1).map((point,index)=>{
        const [x1,y1]=line[index],[x2,y2]=point,dx=x2-x1,dy=y2-y1,t=Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy)));return Math.hypot(x-(x1+t*dx),y-(y1+t*dy));
      }))));
      const landmark=[...nodes,...referenceNodes].filter((candidate)=>candidate.kind!=="route").every((candidate)=>Math.abs(x-candidate.x)>(candidate.kind==="city"?.48:.38)||Math.abs(y-candidate.y)>(candidate.kind==="city"?.48:.38));
      return {x,y,other,landmark};
    }).filter((candidate)=>candidate.other>=.66&&candidate.landmark).sort((a,b)=>b.other-a.other);
    if (clearances[0]) { node.x=clearances[0].x; node.y=clearances[0].y; }
  }
  const viewBox=region==="hoenn"?"-1 -1 32 18":group?"-1 -1 22 17":"-1 -1 27 54";
  return { region,nodes,routes,referenceNodes,landmasses:landmassPaths(region,group),inlet:undefined,viewBox,mark:region==="hoenn"?"H":"S" };
}
export const HOENN_GEOMETRY = makeGeometry("hoenn");
export const SEVII_GEOMETRY = makeGeometry("sevii");
const gameGeometryCache = new Map<string, ReturnType<typeof makeGeometry>>();
export function catchMapGen3Geometry(game: string, region: "hoenn"|"sevii", group?:"123"|"45"|"67") {
  const key=`${game}:${region}:${group??"all"}`;
  if (!gameGeometryCache.has(key)) gameGeometryCache.set(key,makeGeometry(region,game,group));
  return gameGeometryCache.get(key)!;
}
export function catchMapGen3GroupForNode(nodeId:string):"123"|"45"|"67"|undefined { return SEVII_GROUP[nodeId]; }
export const FRLG_KANTO_NODES: CatchMapNode[] = [...KANTO_NODES,
  { id:"roaming-kanto-area",x:16.5,y:1.2,kind:"site",en:"Roaming across Kanto",pt:"Viajando por Kanto" },
  { id:"event-transfer-marker",x:16.4,y:15.8,kind:"site",en:"Event distribution or transfer",pt:"Distribuição ou transferência de evento" },
];
export const FRLG_KANTO_GEOMETRY = { region:"kanto" as const,nodes:FRLG_KANTO_NODES,routes:KANTO_ROUTE_PATHS,landmasses:KANTO_LANDMASS_PATHS,inlet:KANTO_COASTAL_INLET_PATH,viewBox:"-1 -1 18 18",mark:"K" };
