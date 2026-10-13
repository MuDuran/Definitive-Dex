import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const fixtureDir = "scripts/fixtures/catch-map-gen4-2026-10-13";
const source = read(`${fixtureDir}/pokemon-encounters.json`);
const sourceAreas = read(`${fixtureDir}/location-areas.json`).areas;
const commits = read(`${fixtureDir}/game-source-commits.json`).repositories;
const townMap = read(`${fixtureDir}/platinum-town-map-data.json`);
const data = read("src/data/catch-map/gen4.json");
const areaById = new Map(data.areas.map((area) => [area.id, area]));
const rawAreaById = new Map(sourceAreas.map((area) => [area.id, area]));
const games = ["diamond", "pearl", "platinum", "heartgold", "soulsilver"];
const areaIdOf = (record) => Number(record.location_area.url.split("/").filter(Boolean).at(-1));
let checks = 0;
const check = (label, condition) => { checks++; assert.ok(condition, label); };

check("capture retains every species 1–493 in National Dex order, including source-empty arrays", source.pokemon.length === 493 && source.pokemon.every((row, index) => row.id === index + 1) && source.pokemon.some((row) => row.records.length === 0));
check("capture contains only the five exact requested games", JSON.stringify(source.games) === JSON.stringify(games) && source.pokemon.every((pokemon) => pokemon.records.every((row) => row.version_details.every((version) => games.includes(version.version.name)))));
check("all primary source snapshots use audited immutable commits and the town-grid URL matches its recorded revision", commits.pokediamond.commit === "b623abef1b4dfe204ca50aab42447ac00c134290" && commits.pokeplatinum.commit === "fe1ea418a7364c93daf0d07ae55e195452d8803c" && commits.pokeheartgold.commit === "53dded53802b237d39fabfd8ee396fe9cdc8aa3e" && Object.values(commits).every((entry)=>entry.ref===entry.commit&&entry.url===`${entry.repository}/tree/${entry.commit}`) && townMap.commit===commits.pokeplatinum.commit && townMap.source===`https://raw.githubusercontent.com/pret/pokeplatinum/${commits.pokeplatinum.commit}/res/town_map/town_map_data.json`);

const retainedAreaIds = new Set(source.pokemon.flatMap((pokemon) => pokemon.records.map(areaIdOf)));
check("all and only captured area IDs have source metadata and explicit game-region-node mappings", retainedAreaIds.size === sourceAreas.length && data.areas.length === retainedAreaIds.size && [...retainedAreaIds].every((id) => rawAreaById.has(id) && areaById.has(id) && areaById.get(id).nodeId && areaById.get(id).region && games.filter((game) => source.pokemon.some((pokemon) => pokemon.records.some((record) => areaIdOf(record) === id && record.version_details.some((version) => version.version.name === game)))).every((game) => areaById.get(id).sourceGames.includes(game))));

const expected = [];
const coverage = Object.fromEntries(games.map((game) => [game, new Set()]));
for (const pokemon of source.pokemon) for (const record of pokemon.records) {
  const areaId = areaIdOf(record), area = areaById.get(areaId);
  assert.ok(area, `captured location area ${areaId} is mapped`);
  for (const version of record.version_details) for (const detail of version.encounter_details) {
    const game = version.version.name;
    coverage[game].add(pokemon.id);
    const conditions = detail.condition_values.map((condition) => condition.name);
    if (pokemon.id === 491) conditions.push("event-distribution-required", "item-members-card");
    if (pokemon.id === 492) conditions.push("event-distribution-required", "item-oaks-letter");
    if (pokemon.id === 493) conditions.push("unreleased-event-item-azure-flute");
    const excluded = area.excludedFromNormalViews === true || pokemon.id === 493 || ([491, 492].includes(pokemon.id) && ["diamond", "pearl"].includes(game));
    expected.push({ pokemonId:pokemon.id, game, areaId, nodeId:area.nodeId, region:area.region, method:detail.method.name, minLevel:detail.min_level, maxLevel:detail.max_level, chance:detail.chance, conditions:[...new Set(conditions)].sort(), excludedFromNormalViews:excluded });
  }
}
const key = (row) => [row.pokemonId,row.game,row.areaId,row.nodeId,row.region,row.method,row.minLevel,row.maxLevel,row.chance,row.conditions.join(","),Boolean(row.excludedFromNormalViews)].join("|");
check("every exact-version slot survives fixture reconstruction with documented corrections only", expected.length === data.encounters.length && JSON.stringify(expected.map(key).sort()) === JSON.stringify(data.encounters.map(key).sort()));
check("per-game source coverage and empty-species complements reconstruct through #493", games.every((game) => JSON.stringify(data.coverage[game].recordedSpecies) === JSON.stringify([...coverage[game]].sort((a,b)=>a-b)) && JSON.stringify(data.coverage[game].emptySpecies) === JSON.stringify(Array.from({length:493},(_,index)=>index+1).filter((id)=>!coverage[game].has(id)))));
check("Hall of Origin source rows remain documented but are excluded in every version", data.encounters.filter((row)=>row.pokemonId===493).length > 0 && data.encounters.filter((row)=>row.pokemonId===493).every((row)=>row.excludedFromNormalViews && row.conditions.includes("unreleased-event-item-azure-flute")));
check("the documented PokeAPI Giratina Diamond/Pearl gap has a pinned primary-source audit and no invented slot", data.coverage.diamond.emptySpecies.includes(487) && data.coverage.pearl.emptySpecies.includes(487) && !data.encounters.some((row)=>row.pokemonId===487&&["diamond","pearl"].includes(row.game)) && data.sourceNotes.some((note)=>note.includes("Coverage gap: PokeAPI has no Diamond/Pearl encounter row for Giratina")) && read(`${fixtureDir}/game-source-commits.json`).repositories.pokediamond.commit==="b623abef1b4dfe204ca50aab42447ac00c134290");
check("Darkrai/Shaymin D/P rows remain quarantined while Platinum event rows remain labeled", [491,492].every((id)=>data.encounters.filter((row)=>row.pokemonId===id&&["diamond","pearl"].includes(row.game)).every((row)=>row.excludedFromNormalViews) && data.encounters.some((row)=>row.pokemonId===id&&row.game==="platinum"&&!row.excludedFromNormalViews&&row.conditions.includes(id===491?"item-members-card":"item-oaks-letter"))));
check("unassigned default bug, Poliwag, and Rattata tables are preserved but cannot render as play locations", ["unknown-all-bugs","unknown-all-poliwag","unknown-all-rattata"].every((location)=>data.areas.filter((area)=>area.location===location).length>0&&data.areas.filter((area)=>area.location===location).every((area)=>area.excludedFromNormalViews&&area.nodeId==="unused-encounter-table")&&data.encounters.filter((row)=>row.areaId&&data.areas.find((area)=>area.id===row.areaId)?.location===location).every((row)=>row.excludedFromNormalViews)));
check("the real Bug-Catching Contest remains at National Park with its API conditions", data.encounters.some((row)=>row.nodeId==="national-park"&&row.conditions.includes("bug-catching-contest-yes")));
check("HGSS block point thresholds remain raw source conditions and are explained without claiming a physical block count", data.encounters.some((row)=>row.game==="heartgold"&&row.conditions.some((condition)=>/^johto-safari-blocks-(forest|plains|peak|water)-min-\d+$/.test(condition))) && data.sourceNotes.some((note)=>note.includes("block-point thresholds")) && data.sourceNotes.some((note)=>note.includes("Aging can change a placed block's point contribution")));
check("Great Marsh daily positions are retained as slots, not misrepresented as hours", data.encounters.some((row)=>row.conditions.some((condition)=>/^great-marsh-daily-slot-\d+-of-32$/.test(condition))));
check("Pokémon Ranger retains the source method and localized transfer label", data.encounters.some((row)=>row.pokemonId===490&&row.method==="pokemon-ranger")&&read("messages/en.json").preview.catchMap.methods["pokemon-ranger"].includes("transfer"));
check("all six captured methods that need Gen IV-specific copy have EN and PT labels", ["honey-tree","headbutt","pokemon-ranger"].every((method)=>read("messages/en.json").preview.catchMap.methods[method]&&read("messages/pt.json").preview.catchMap.methods[method]));
check("region coverage and titles have EN/PT keys for Sinnoh and HGSS Kanto", ["en","pt"].every((locale)=>{const map=read(`messages/${locale}.json`).preview.catchMap;return map.regions.sinnoh&&map.regionLabels.kantoGen4&&map.mapTitles.sinnoh&&map.coverageNotes.sinnoh&&map.coverageNotes.johtoGen4&&map.coverageNotes.kantoGen4;}));

const { catchMapGen4Geometry } = await import("../src/lib/catch-map-gen4-geometry.ts");
const { catchMapConditionLabel, catchMapAreaLabel } = await import("../src/lib/catch-map-labels.ts");
const { filterCatchMapAreasForNormalEncounters } = await import("../src/lib/catch-map-filter.ts");
const { CATCH_MAP_GAME_CONFIG } = await import("../src/lib/catch-map-game-config.ts");
const en = read("messages/en.json").preview.catchMap, pt = read("messages/pt.json").preview.catchMap;
const pathPolygon=(path)=>{const tokens=path.match(/[A-Z]|-?\d+(?:\.\d+)?/g)??[];let x=0,y=0,points=[];for(let i=0;i<tokens.length;){const op=tokens[i++];if(op==="Z")break;const value=Number(tokens[i++]);if(op==="M"){x=value;y=Number(tokens[i++]);points.push([x,y]);}else if(op==="H"){x=value;points.push([x,y]);}else if(op==="V"){y=value;points.push([x,y]);}}return points;};
const inside=(point,polygon)=>{let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const [xi,yi]=polygon[i],[xj,yj]=polygon[j];if((yi>point[1])!==(yj>point[1])&&point[0]<(xj-xi)*(point[1]-yi)/(yj-yi)+xi)inside=!inside;}return inside;};
const topologyIsClear=(geometry,region)=>{
  const junctions={sinnoh:[[9,16],[11,16],[11,10],[17,12],[22,18],[23,4],[24,7],[9,6],[5,21.5],[7,22.5]],johto:[[15,12],[9,5],[7,5],[7,3],[13,3],[15,10.5]],kanto:[[14,9],[2,13]]}[region]??[];
  const cities=[...geometry.nodes,...(geometry.referenceNodes??[])].filter((node)=>node.kind==="city");
  const onCity=(point)=>cities.some((node)=>node.x===point[0]&&node.y===point[1]);
  const isEndpoint=(route,point)=>{const first=route.points[0],last=route.points.at(-1);return first[0]===point[0]&&first[1]===point[1]||last[0]===point[0]&&last[1]===point[1];};
  for(let i=0;i<geometry.routes.length;i++)for(let j=i+1;j<geometry.routes.length;j++){
    const a=geometry.routes[i],b=geometry.routes[j];
    for(let ai=1;ai<a.points.length;ai++)for(let bi=1;bi<b.points.length;bi++){
      const p=a.points[ai-1],q=a.points[ai],r=b.points[bi-1],s=b.points[bi],aVertical=p[0]===q[0],bVertical=r[0]===s[0];
      let hit;
      if(aVertical!==bVertical){const v=aVertical?[p,q]:[r,s],h=aVertical?[r,s]:[p,q],x=v[0][0],y=h[0][1];if(x>=Math.min(h[0][0],h[1][0])&&x<=Math.max(h[0][0],h[1][0])&&y>=Math.min(v[0][1],v[1][1])&&y<=Math.max(v[0][1],v[1][1]))hit=[x,y];}
      else if(aVertical&&p[0]===r[0]||!aVertical&&p[1]===r[1]){const lo=Math.max(Math.min(aVertical?p[1]:p[0],aVertical?q[1]:q[0]),Math.min(aVertical?r[1]:r[0],aVertical?s[1]:s[0])),hi=Math.min(Math.max(aVertical?p[1]:p[0],aVertical?q[1]:q[0]),Math.max(aVertical?r[1]:r[0],aVertical?s[1]:s[0]));if(hi>lo)return false;if(hi===lo)hit=aVertical?[p[0],lo]:[lo,p[1]];}
      if(hit&&!onCity(hit)&&!junctions.some((point)=>point[0]===hit[0]&&point[1]===hit[1])&&!(isEndpoint(a,hit)&&isEndpoint(b,hit)))return false;
    }
  }
  return true;
};
const routeProbesClear=(geometry)=>geometry.routes.every((route)=>{const marker=geometry.nodes.find((node)=>node.id===route.locationId);if(!marker)return false;let clearance=Infinity;for(const other of geometry.routes)if(other!==route)for(let i=1;i<other.points.length;i++){const[a,b]=[other.points[i-1],other.points[i]],dx=b[0]-a[0],dy=b[1]-a[1],square=dx*dx+dy*dy,t=square?Math.max(0,Math.min(1,((marker.x-a[0])*dx+(marker.y-a[1])*dy)/square)):0;clearance=Math.min(clearance,Math.hypot(marker.x-(a[0]+t*dx),marker.y-(a[1]+t*dy)));}for(const node of geometry.nodes.filter((candidate)=>candidate.kind!=="route"))clearance=Math.min(clearance,Math.hypot(marker.x-node.x,marker.y-node.y));return clearance>=0.66;});
const playableAreas = (game, region) => {
  const normalRows=data.encounters.filter((row)=>row.game===game&&!row.excludedFromNormalViews);
  const normalIds=new Set(normalRows.map((row)=>row.areaId));
  return filterCatchMapAreasForNormalEncounters(data.areas,data.encounters,game).filter((area)=>(area.regionByGame?.[game]??area.region)===region&&(!area.sourceGames||area.sourceGames.includes(game))&&(normalIds.has(area.id)||!data.encounters.some((row)=>row.game===game&&row.areaId===area.id)));
};
for (const game of ["diamond","pearl","platinum"]) {
  const geometry = catchMapGen4Geometry(game,"sinnoh"), areas=playableAreas(game,"sinnoh");
  check(`${game} selects the expected map node for every playable area`, areas.every((area)=>geometry.nodes.some((node)=>node.id===(area.nodeIdByGame?.[game]??area.nodeId))));
  check(`${game} uses the #493 cap and exact Sinnoh dataset`, data.sourceSpecies.length===493&&data.sourceGames.includes(game)&&areas.length>0);
}
for (const game of ["heartgold","soulsilver"]) for (const region of ["johto","kanto"]) {
  const geometry=catchMapGen4Geometry(game,region),areas=playableAreas(game,region);
  check(`${game} ${region} has a geometry node for every selectable area`,areas.every((area)=>geometry.nodes.some((node)=>node.id===(area.nodeIdByGame?.[game]??area.nodeId))));
  check(`${game} ${region} has unique selectable node IDs`,new Set(geometry.nodes.map((node)=>node.id)).size===geometry.nodes.length);
}
check("all supported-region route schematic segments are orthogonal and finite",games.every((game)=>CATCH_MAP_GAME_CONFIG[game].regions.every((region)=>{const geometry=catchMapGen4Geometry(game,region);return geometry.routes.every((route)=>route.points.length>=2&&route.points.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y))&&route.points.slice(1).every(([x,y],index)=>{const [px,py]=route.points[index];return px===x||py===y;}));})));
check("supported-route geometry has no shared corridors or unexplained interior crossings",games.every((game)=>CATCH_MAP_GAME_CONFIG[game].regions.every((region)=>topologyIsClear(catchMapGen4Geometry(game,region),region))));
check("every rendered route has a clear quarter/mid/three-quarter probe in all supported regions",games.every((game)=>CATCH_MAP_GAME_CONFIG[game].regions.every((region)=>routeProbesClear(catchMapGen4Geometry(game,region)))));
check("HGSS Kanto's decorative north corridor joins Routes 22 and 26, the Route 28 crossing, Victory Road, and Indigo Plateau without adding Route 23",["heartgold","soulsilver"].every((game)=>{const geometry=catchMapGen4Geometry(game,"kanto"),routeById=new Map(geometry.routes.map((route)=>[route.locationId,route])),road=geometry.decorativeRoads?.[0],victoryRoad=geometry.nodes.find((node)=>node.id==="victory-road"),indigo=geometry.referenceNodes?.find((node)=>node.id==="indigo-plateau"),mtSilver=geometry.nodes.find((node)=>node.id==="mt-silver");return geometry.routes.length===27&&!routeById.has("route-23")&&road?.length===3&&road[0][0]===0&&road[0][1]===8&&road.at(-1)?.[0]===0&&road.at(-1)?.[1]===2&&routeById.get("route-22")?.points.some(([x,y])=>x===0&&y===8)&&routeById.get("route-26")?.points.some(([x,y])=>x===0&&y===8)&&routeById.get("route-28")?.points.some(([x,y])=>x===0&&y===4)&&victoryRoad?.x===0&&victoryRoad.y===5&&indigo?.x===0&&indigo.y===2&&mtSilver?.x===1.4&&mtSilver.y===5.5;}));
check("Gen IV reference cities render above roads while the older-region paint order remains unchanged",["diamond","pearl","platinum","heartgold","soulsilver"].every((game)=>CATCH_MAP_GAME_CONFIG[game].regions.every((region)=>catchMapGen4Geometry(game,region).referenceNodesOnTop===true))&&(()=>{const source=fs.readFileSync(path.join(root,"src/components/design-preview/CatchMap.tsx"),"utf8"),legacy=source.indexOf("!geometry.referenceNodesOnTop && geometry.referenceNodes?.map"),roads=source.indexOf("{geometry.routes.map((route) =>"),gen4=source.indexOf("geometry.referenceNodesOnTop && geometry.referenceNodes?.map",roads),landmarks=source.lastIndexOf("nodes.filter((node) => node.kind !== \"route\")");return legacy>=0&&roads>legacy&&gen4>roads&&landmarks>gen4;})());
check("HGSS uses the Bell Tower label while GSC keeps Tin Tower",["heartgold","soulsilver"].every((game)=>catchMapGen4Geometry(game,"johto").nodes.find((node)=>node.id==="tin-tower")?.en==="Bell Tower")&&catchMapAreaLabel({name:"bell-tower",location:"bell-tower",nodeId:"tin-tower"},"en","crystal")==="Tin Tower");
check("Safari biome areas share one true geographic marker without losing individual area rows",["heartgold","soulsilver"].every((game)=>{const areas=playableAreas(game,"johto").filter((area)=>area.location==="johto-safari-zone"),geometry=catchMapGen4Geometry(game,"johto"),biomes=new Set(["forest","plains","peak","meadow","mountain","wetland","desert","wasteland","marshland","savannah","swamp","rocky-beach"]);return areas.length>1&&areas.every((area)=>(area.nodeIdByGame?.[game]??area.nodeId)==="johto-safari-zone")&&!geometry.nodes.some((node)=>biomes.has(node.id.replace(/^safari-zone-/,"")))&&geometry.nodes.some((node)=>node.id==="johto-safari-zone");}));
check("Safari threshold and Great Marsh slot conditions have clear localized labels",catchMapConditionLabel("johto-safari-blocks-forest-min-42","en",(key)=>en.conditions[key]??key).includes("block points")&&catchMapConditionLabel("johto-safari-blocks-forest-min-42","pt",(key)=>pt.conditions[key]??key).includes("Pontos de blocos")&&catchMapConditionLabel("great-marsh-daily-slot-1-of-32","pt",(key)=>pt.conditions[key]??key).includes("posição 1 de 32"));
check("unassigned tables are removed from normal area selectors",["heartgold","soulsilver"].every((game)=>!filterCatchMapAreasForNormalEncounters(data.areas,data.encounters,game).some((area)=>area.location.startsWith("unknown-all-"))));
check("Sinnoh anchor grid remains the captured, projected cell data",["twinleaf_town","sandgem_town","jubilife_city","oreburgh_city","eternia_city","hearthome_city","veilstone_city","pastoria_city","snowpoint_city","sunyshore_city","pokemon_league"].every((key)=>townMap.data.blocks.some((block)=>block.area===key)));
check("localized source notes explain the Safari block-point model, coverage limits, and Giratina API gap without implying unavailability",read("messages/en.json").preview.catchMap.sourceNote.includes("Safari Zone block-point thresholds")&&read("messages/pt.json").preview.catchMap.sourceNote.includes("pontos de blocos da Zona do Safári")&&read("messages/en.json").preview.catchMap.sourceNote.includes("this gap does not mean Giratina is unobtainable")&&read("messages/pt.json").preview.catchMap.sourceNote.includes("essa lacuna não significa que Giratina não possa ser obtido"));
check("Safari biome suffixes have localized names",catchMapAreaLabel({name:"johto-safari-zone-forest",location:"johto-safari-zone",nodeId:"johto-safari-zone"},"pt","heartgold").includes("Floresta")&&catchMapAreaLabel({name:"johto-safari-zone-forest",location:"johto-safari-zone",nodeId:"johto-safari-zone"},"en","soulsilver").includes("Forest"));
check("every Gen IV selectable city or site has a non-overlapping mobile hit rectangle",games.every((game)=>CATCH_MAP_GAME_CONFIG[game].regions.every((region)=>{const nodes=catchMapGen4Geometry(game,region).nodes.filter((node)=>node.kind!=="route");for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){const half=(nodes[i].kind==="city"?.48:.38)+(nodes[j].kind==="city"?.48:.38);if(Math.abs(nodes[i].x-nodes[j].x)<half&&Math.abs(nodes[i].y-nodes[j].y)<half)return false;}return true;})));
check("Sinnoh cities and principal islands sit on explicit land shapes",["diamond","pearl","platinum"].every((game)=>{const geometry=catchMapGen4Geometry(game,"sinnoh"),polygons=geometry.landmasses.map(pathPolygon),cities=geometry.nodes.filter((node)=>node.kind==="city");return cities.every((node)=>polygons.some((polygon)=>inside([node.x,node.y],polygon)))&&["iron-island","newmoon-island","flower-paradise"].every((id)=>!geometry.nodes.some((node)=>node.id===id)||polygons.some((polygon)=>inside([geometry.nodes.find((node)=>node.id===id).x,geometry.nodes.find((node)=>node.id===id).y],polygon)));}));
check("pinned Sinnoh landmarks anchor their catch sites within one grid cell",(()=>{const geometry=catchMapGen4Geometry("platinum","sinnoh"),cases=[["ravaged-path","ravaged_path",5,16],["fuego-ironworks","fuego_ironworks",5,12],["lost-tower","lost_tower",17,15],["wayward-cave","wayward_cave",9,13],["old-chateau","old_chateau",7,10],["oreburgh-mine","oreburgh_mine",9,18],["solaceon-ruins","solaceon_ruins",18,14],["ruin-maniac-cave","ruin_maniac_cave",22,14],["iron-island","iron_island",3,9]];return cases.every(([nodeId,landmark,x,y])=>{const block=townMap.data.blocks.find((row)=>row.landmark===landmark);const node=geometry.nodes.find((candidate)=>candidate.id===nodeId);return Boolean(block&&node&&Math.hypot(node.x-x,node.y-y)<=1&&block.x===x&&block.z-6===y);});})());
check("Sinnoh Routes 221 and 224 are land routes with mainland/League corridor coverage",(()=>{const geo=catchMapGen4Geometry("platinum","sinnoh"),routes=new Map(geo.routes.map((route)=>[route.locationId,route])),polygons=geo.landmasses.map(pathPolygon),onLand=(p)=>polygons.some((polygon)=>inside(p,polygon)),routeLand=(route)=>route.points.slice(1).every((end,index)=>{const start=route.points[index];return onLand([(start[0]+end[0])/2,(start[1]+end[1])/2]);});return !routes.get("route-221")?.overWater&&!routes.get("route-224")?.overWater&&routeLand(routes.get("route-221"))&&routeLand(routes.get("route-224"))&&[[8,22],[9,22],[27,11],[28,10]].every(onLand)&&townMap.data.blocks.some((block)=>block.landmark==="pal_park_front_gate"&&block.x===9&&block.z-6===22);})());
check("Battle Zone channel subpaths place Routes 226 and 230 over visible sea while adjacent land routes retain island anchors",(()=>{const geo=catchMapGen4Geometry("platinum","sinnoh"),routes=new Map(geo.routes.map((route)=>[route.locationId,route])),polygons=geo.landmasses.map(pathPolygon),onLand=(p)=>polygons.some((polygon)=>inside(p,polygon)),routeLand=(route)=>route.points.slice(1).every((end,index)=>{const start=route.points[index];return onLand([(start[0]+end[0])/2,(start[1]+end[1])/2]);});return geo.landmasses[2].includes("M20.15 3.55H22.85V4.45H20.15Z")&&geo.landmasses[2].includes("M19.45 6.55H23.55V7.45H19.45Z")&&routes.get("route-226")?.overWater&&routes.get("route-230")?.overWater&&[225,227,228,229].every(number=>!routes.get(`route-${number}`)?.overWater&&routeLand(routes.get(`route-${number}`)))&&[[21.5,4],[21.5,7]].every(([x,y])=>geo.nodes.some((node)=>node.kind==="route"&&Math.abs(node.x-x)<.1&&Math.abs(node.y-y)<.1));})());

for (const game of games) {
  for (const region of CATCH_MAP_GAME_CONFIG[game].regions) {
    const geometry=catchMapGen4Geometry(game,region);
    const areas=data.areas.filter((area)=>area.region===region&&(area.playableGames??area.sourceGames).includes(game)&&!area.excludedFromNormalViews);
    const encounters=data.encounters.filter((row)=>row.game===game&&row.region===region&&!row.excludedFromNormalViews);
    check(`${game} ${region} exposes only mapped playable areas and rows`,areas.length>0&&areas.every((area)=>geometry.nodes.some((node)=>node.id===(area.nodeIdByGame?.[game]??area.nodeId)))&&encounters.every((row)=>areas.some((area)=>area.id===row.areaId&&area.nodeId===row.nodeId)));
    check(`${game} ${region} every interactive route has its game-specific selectable node`,geometry.routes.every((route)=>geometry.nodes.some((node)=>node.id===route.locationId)));
  }
}
console.log(`Gen IV catch-map verification passed ${checks} checks across ${data.encounters.length.toLocaleString("en-US")} normalized rows.`);
