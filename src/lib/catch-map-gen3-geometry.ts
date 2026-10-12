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

const LABELS: Record<string, [string,string]> = {
  "littleroot-town":["Littleroot Town","Cidade de Littleroot"], "petalburg-city":["Petalburg City","Cidade de Petalburg"], "rustboro-city":["Rustboro City","Cidade de Rustboro"], "dewford-town":["Dewford Town","Cidade de Dewford"], "slateport-city":["Slateport City","Cidade de Slateport"], "mauville-city":["Mauville City","Cidade de Mauville"], "verdanturf-town":["Verdanturf Town","Cidade de Verdanturf"], "fallarbor-town":["Fallarbor Town","Cidade de Fallarbor"], "lavaridge-town":["Lavaridge Town","Cidade de Lavaridge"], "fortree-city":["Fortree City","Cidade de Fortree"], "lilycove-city":["Lilycove City","Cidade de Lilycove"], "mossdeep-city":["Mossdeep City","Cidade de Mossdeep"], "sootopolis-city":["Sootopolis City","Cidade de Sootopolis"], "ever-grande-city":["Ever Grande City","Cidade de Ever Grande"], "pacifidlog-town":["Pacifidlog Town","Cidade de Pacifidlog"],
  "petalburg-woods":["Petalburg Woods","Bosque de Petalburg"], "rusturf-tunnel":["Rusturf Tunnel","Túnel Rusturf"], "granite-cave":["Granite Cave","Caverna Granito"], "fiery-path":["Fiery Path","Trilha Ígnea"], "jagged-pass":["Jagged Pass","Trilha Íngreme"], "meteor-falls":["Meteor Falls","Cachoeira Meteoro"], "desert-underpass":["Desert Underpass","Passagem do Deserto"], "mt-pyre":["Mt. Pyre","Monte Pyre"], "shoal-cave":["Shoal Cave","Caverna da Praia"], "abandoned-ship":["Abandoned Ship","Navio Abandonado"], "new-mauville":["New Mauville","Nova Mauville"], "magma-hideout":["Magma Hideout","Esconderijo Magma"], "team-aqua-hideout":["Aqua Hideout","Esconderijo Aqua"], "team-magma-hideout":["Magma Hideout","Esconderijo Magma"], "seafloor-cavern":["Seafloor Cavern","Caverna do Fundo do Mar"], "cave-of-origin":["Cave of Origin","Caverna da Origem"], "sky-pillar":["Sky Pillar","Pilar Celeste"], "safari-zone":["Safari Zone","Zona do Safári"], "mirage-tower":["Mirage Tower","Torre Miragem"], "mirage-island":["Mirage Island","Ilha Miragem"], "southern-island":["Southern Island","Ilha do Sul"], "desert-ruins":["Desert Ruins","Ruínas do Deserto"], "island-cave":["Island Cave","Caverna da Ilha"], "ancient-tomb":["Ancient Tomb","Tumba Antiga"], "terra-cave":["Terra Cave · variable entrance","Caverna Terra · entrada variável"], "marine-cave":["Marine Cave · variable entrance","Caverna Marinha · entrada variável"], "birth-island":["Birth Island · event site inset","Ilha Berço · local de evento"], "faraway-island":["Faraway Island · event site inset","Ilha Remota · local de evento"], "navel-rock":["Navel Rock · event site inset","Umbigo da Rocha · local de evento"], "roaming-hoenn-area":["Roaming across Hoenn","Viajando por Hoenn"], "roaming-kanto-area":["Roaming across Kanto","Viajando por Kanto"], "battle-frontier":["Battle Frontier","Fronteira de Batalha"], "victory-road":["Victory Road","Caminho da Vitória"], "altering-cave":["Altering Cave","Caverna Alteração"], "artisan-cave":["Artisan Cave · Battle Frontier","Caverna Artesão · Fronteira de Batalha"],
  "one-island":["One Island","Ilha Um"], "two-island":["Two Island","Ilha Dois"], "three-island":["Three Island","Ilha Três"], "four-island":["Four Island","Ilha Quatro"], "five-island":["Five Island","Ilha Cinco"], "six-island":["Six Island","Ilha Seis"], "seven-island":["Seven Island","Ilha Sete"], "three-isle-port":["Three Isle Port","Porto da Ilha Três"], "kindle-road":["Kindle Road","Trilha Kindle"], "treasure-beach":["Treasure Beach","Praia do Tesouro"], "cape-brink":["Cape Brink","Cabo Limite"], "bond-bridge":["Bond Bridge","Ponte do Vínculo"], "water-path":["Water Path","Caminho da Água"], "ruin-valley":["Ruin Valley","Vale das Ruínas"], "canyon-entrance":["Canyon Entrance","Entrada do Cânion"], "sevault-canyon":["Sevault Canyon","Cânion Sevault"], "tanoby-ruins":["Tanoby Ruins","Ruínas Tanoby"], "berry-forest":["Berry Forest","Floresta das Frutas"], "icefall-cave":["Icefall Cave","Caverna da Geada"], "lost-cave":["Lost Cave","Caverna Perdida"], "pattern-bush":["Pattern Bush","Bosque Padrão"], "trainer-tower":["Trainer Tower","Torre dos Treinadores"], "resort-gorgeous":["Resort Gorgeous","Resort Magnífico"], "water-labyrinth":["Water Labyrinth","Labirinto Aquático"], "five-isle-meadow":["Five Isle Meadow","Prado da Ilha Cinco"], "memorial-pillar":["Memorial Pillar","Pilar Memorial"], "outcast-island":["Outcast Island","Ilha Deserta"], "green-path":["Green Path","Trilha Verde"], "mt-ember":["Mt. Ember","Monte Brasa"], "event-transfer-marker":["Event distribution or transfer","Distribuição ou transferência de evento"],
};

function title(id: string) { return id.split("-").map((part) => part === "mt" ? "Mt." : part[0]?.toUpperCase()+part.slice(1)).join(" "); }
function label(id: string): [string,string] { return LABELS[id] ?? (id.startsWith("route-") ? [`Route ${id.slice(6)}`,`Rota ${id.slice(6)}`] : [title(id),title(id)]); }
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
    const offsets: Record<string,[number,number]>={"jagged-pass":[7.2,2.5],"fiery-path":[5.4,4.5],"magma-hideout":[7.5,4.2],"cave-of-origin":[22.5,9.3],"mirage-island":[26,15],"mirage-tower":[27.4,13.4],"desert-underpass":[28.5,14.8]};
    offsets["team-magma-hideout"]=[19.5,3.5];
    if (offsets[id]) [x,y]=offsets[id];
  }
  if (inset && region === "hoenn") {
    const insets: Record<string,[number,number]>={"roaming-hoenn-area":[26.5,14],"event-transfer-marker":[26.5,12],"terra-cave":[26.5,10],"marine-cave":[26.5,8],"birth-island":[26.5,6],"faraway-island":[26.5,4],"navel-rock":[26.5,2],"artisan-cave":[28,14],"altering-cave":[28,12]};
    if (insets[id]) [x,y]=insets[id];
  }
  // Position non-geographic event/roaming markers in a clearly schematic inset.
  if (id === "roaming-hoenn-area") { x=26.2; y=14.2; }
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
  if (region==="sevii") for (const id of ["kindle-road","treasure-beach","cape-brink","bond-bridge","five-isle-meadow","outcast-island","green-path","water-path","ruin-valley","canyon-entrance","sevault-canyon"]) {
    if ((!selectedGroup||SEVII_GROUP[id]===selectedGroup) && sectionRows(region).some((row)=>row.id===sectionId(id,region))) seen.set(id,id);
  }
  return [...seen].map(([id,location])=>nodeFor(id,region,location));
}
function routePaths(nodes: CatchMapNode[], region: "hoenn"|"sevii"): CatchMapRoutePath[] {
  return nodes.filter((node)=>node.kind==="route").map((node)=>{
    const section = sectionRows(region).find((row)=>row.id===sectionId(node.id,region));
    const width=section?.width ?? 1, height=section?.height ?? 1;
    const points: readonly (readonly [number,number])[] = width>height ? [[node.x-width/2,node.y],[node.x+width/2,node.y]] : [[node.x,node.y-height/2],[node.x,node.y+height/2]];
    const routeNumber=Number(node.id.slice(6));
    const overWater=region==="sevii" ? node.id==="water-path" : [105,106,107,108,109,122].includes(routeNumber)||routeNumber>=124;
    return { locationId:node.id,points,overWater };
  });
}
function landmassPaths(region: "hoenn"|"sevii", selectedGroup?:"123"|"45"|"67") {
  const rows = sectionRows(region).filter((row)=>row.x!==undefined&&row.y!==undefined&&row.width&&row.height&&!(row.x===0&&row.y===0)&&!row.id.includes("UNDERWATER")&&(!row.id.includes("ROUTE") || region==="sevii" || Number(row.id.match(/\d+/)?.[0]??0)<124));
  if (region==="hoenn") return [rows.map((row)=>`M${row.x} ${row.y}h${row.width}v${row.height}h-${row.width}z`).join("")];
  const groups=selectedGroup?[selectedGroup]:["123","45","67"] as const;
  return groups.map((group)=>rows.filter((row)=>SEVII_PAGE_SECTIONS[group].some((section)=>row.id===`MAPSEC_${section}`)).map((row)=>`M${row.x} ${row.y}h${row.width}v${row.height}h-${row.width}z`).join(""));
}
function makeGeometry(region: "hoenn"|"sevii", game?:string, group?:"123"|"45"|"67") {
  const nodes=regionNodes(region,game,group);
  const viewBox=region==="hoenn"?"-1 -1 30 17":group?"-1 -1 22 17":"-1 -1 27 54";
  return { region,nodes,routes:routePaths(nodes,region),landmasses:landmassPaths(region,group),inlet:undefined,viewBox,mark:region==="hoenn"?"H":"S" };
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
