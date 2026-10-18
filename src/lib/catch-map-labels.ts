import { KANTO_NODES, type CatchMapNode } from "./catch-map-geometry.ts";
import { catchMapNode } from "./catch-map-regions.ts";
import type { CatchMapArea } from "@/lib/catch-map-types.ts";

const PORTUGUESE = "pt";

export function catchMapNodeLabel(node: CatchMapNode, locale: string) {
  return locale === PORTUGUESE ? node.pt : node.en;
}

export function catchMapNodeShortLabel(node: CatchMapNode, locale: string) {
  return locale === PORTUGUESE ? node.shortPt ?? node.short ?? node.pt : node.short ?? node.en;
}

export function catchMapPokemonLabel(name: string) {
  if (name === "nidoran-f") return "Nidoran ♀";
  if (name === "nidoran-m") return "Nidoran ♂";
  if (name === "mr-mime") return "Mr. Mime";
  if (name === "ho-oh") return "Ho-Oh";
  if (name === "farfetchd") return "Farfetch’d";
  return name.split("-").map((part) => part ? part[0].toUpperCase() + part.slice(1) : part).join(" ");
}

function capitalizeWords(value: string, locale: string) {
  return value.split(/(\s+)/u).map((part) => {
    if (!part || /^\s+$/u.test(part)) return part;
    const [first, ...rest] = [...part];
    return `${first.toLocaleUpperCase(locale === PORTUGUESE ? "pt-BR" : "en-US")}${rest.join("")}`;
  }).join("");
}

function suffixLabel(suffix: string, locale: string): string {
  const floor = suffix.match(/^(b?)(\d+)f$/);
  if (floor) {
    if (locale === PORTUGUESE) return floor[1] ? `Subsolo ${floor[2]}` : `${floor[2]}º andar`;
    return floor[1] ? `B${floor[2]}F` : `${floor[2]}F`;
  }
  const floorRoom = suffix.match(/^(\d+)fsmall-room$/);
  if (floorRoom) return locale === PORTUGUESE ? `${floorRoom[1]}º andar · sala pequena` : `${floorRoom[1]}F small room`;
  const room = suffix.match(/^room-(\d+)$/);
  if (room) return locale === PORTUGUESE ? `Sala ${room[1]}` : `Room ${room[1]}`;
  const labels: Record<string, [string, string]> = {
    "high-tide": ["High tide", "Maré alta"], "low-tide": ["Low tide", "Maré baixa"],
    inside: ["Inside", "Interior"], outside: ["Outside", "Exterior"], summit: ["Summit", "Cume"],
    cave: ["Cave", "Caverna"], entrance: ["Entrance", "Entrada"], underwater: ["Underwater", "Submerso"],
    back: ["Back", "Fundos"], "backsmall-room": ["Back small room", "Sala pequena dos fundos"],
    "item-rooms": ["Item rooms", "Salas de itens"], "stevens-house": ["Steven's house", "Casa do Steven"],
    "fighting-dojo": ["Fighting Dojo", "Dojo de Luta"], "cinnabar-lab": ["Cinnabar Lab", "Laboratório de Cinnabar"],
    "prize-corner": ["Prize Corner", "Loja de Prêmios"],
    forest: ["Forest", "Floresta"], plains: ["Plains", "Planície"], peak: ["Peak", "Pico"], meadow: ["Meadow", "Prado"],
    mountain: ["Mountain", "Montanha"], wetland: ["Wetland", "Pantanal"], desert: ["Desert", "Deserto"], wasteland: ["Wasteland", "Terreno árido"],
    marshland: ["Marshland", "Brejo"], savannah: ["Savannah", "Savana"], swamp: ["Swamp", "Pântano"], "rocky-beach": ["Rocky Beach", "Praia Rochosa"],
    "1f-cave-behind-team-rocket": ["1F cave behind Team Rocket", "Caverna do 1º andar atrás da Equipe Rocket"],
  };
  if (labels[suffix]) return labels[suffix][locale === PORTUGUESE ? 1 : 0];
  if (suffix === "area") return locale === PORTUGUESE ? "Área" : "Area";
  if (suffix === "middle") return locale === PORTUGUESE ? "Central" : "Middle";
  if (["east", "west", "north", "south"].includes(suffix)) {
    const labels: Record<string, [string, string]> = {
      east: ["East", "Leste"], west: ["West", "Oeste"], north: ["North", "Norte"], south: ["South", "Sul"],
    };
    return labels[suffix][locale === PORTUGUESE ? 1 : 0];
  }
  const directional = suffix.match(/^(north|south)-towards-(.+)$/);
  if (directional) {
    const direction = suffixLabel(directional[1], locale);
    const targetSlug = directional[2].replace(/-city$/, "");
    const target = [...KANTO_NODES].find((node) => node.id === `${targetSlug}-city` || node.id === targetSlug) ?? catchMapNode(undefined, `${targetSlug}-city`) ?? catchMapNode(undefined, targetSlug);
    if (target) {
      const targetLabel = catchMapNodeLabel(target, locale);
      return locale === PORTUGUESE ? `${direction} (sentido ${targetLabel})` : `${direction} (toward ${targetLabel})`;
    }
  }
  const safari = suffix.match(/^area-(\d+)-(east|west|north|south)$/);
  if (safari) {
    const direction = suffixLabel(safari[2], locale);
    return locale === PORTUGUESE ? `Área ${safari[1]} · ${direction}` : `Area ${safari[1]} · ${direction}`;
  }
  if (suffix === "pokemon-center") return locale === PORTUGUESE ? "Centro Pokémon" : "Pokémon Center";
  if (suffix === "ss-anne-dock") return locale === PORTUGUESE ? "S.S. Anne · Doca" : "S.S. Anne dock";
  if (suffix === "silph-co-7f") return locale === PORTUGUESE ? "Silph Co. · 7º andar" : "Silph Co. · 7F";
  if (suffix === "bell-tower") return locale === PORTUGUESE ? "Torre de Lata" : "Tin Tower";
  const namedSite = catchMapNode(undefined, suffix);
  if (namedSite) return catchMapNodeLabel(namedSite, locale);
  return capitalizeWords(suffix.replace(/-/g, " "), locale);
}

export function catchMapAreaLabel(areaOrName: string | CatchMapArea, locale: string, game?: import("@/lib/catch-map-types").CatchMapGameId) {
  if (typeof areaOrName === "string") return capitalizeWords(areaOrName.replace(/-/g, " "), locale);
  const { name, location, nodeId } = areaOrName;
  const node = catchMapNode(game, nodeId);
  const prefix = node ? catchMapNodeLabel(node, locale) : capitalizeWords((location ?? name).replace(/^kanto-/, "").replace(/-/g, " "), locale);
  const locationSlug = (location ?? "").replace(/^kanto-/, "");
  const normalizedName = name.replace(/^kanto-/, "");
  const gen5RoomLabels: Record<string, [string, string]> = {
    "guidance-chamber": ["Guidance Chamber", "Câmara da Orientação"],
    "trial-chamber": ["Trial Chamber", "Câmara do Desafio"],
    "rocky-mountain-room": ["Rocky Mountain Room", "Sala da Montanha Rochosa"],
    "glacier-room": ["Glacier Room", "Sala Glacial"],
    "iron-room": ["Iron Room", "Sala de Ferro"],
  };
  if (gen5RoomLabels[locationSlug]) {
    const detail = gen5RoomLabels[locationSlug][locale === PORTUGUESE ? 1 : 0];
    return `${prefix} · ${detail}`;
  }
  const tanobyChamber = locationSlug.match(/^(monean|liptoo|weepth|dilford|scufib|rixy|viapos)-chamber$/);
  if (tanobyChamber) {
    const chamberName = capitalizeWords(`${tanobyChamber[1]} ${locale === PORTUGUESE ? "câmara" : "chamber"}`, locale);
    return `${prefix} · ${chamberName}`;
  }
  if (locationSlug === "tanoby-chambers") return `${prefix} · ${locale === PORTUGUESE ? "Câmaras Tanoby" : "Tanoby Chambers"}`;
  const suffix = locationSlug && normalizedName.startsWith(`${locationSlug}-`)
    ? normalizedName.slice(locationSlug.length + 1)
    : normalizedName === locationSlug ? "" : "";
  if (!suffix) return prefix;
  if (suffix === "area") {
    if (locale === PORTUGUESE) return node?.kind === "city" ? `Área da ${prefix}` : `Área de ${prefix}`;
    return `${prefix} area`;
  }
  const detail = suffixLabel(suffix, locale);
  if (locale === PORTUGUESE) return `${prefix} · ${detail}`;
  return `${prefix} · ${detail}`;
}

export function catchMapConditionLabel(condition: string, locale: string, translated: (condition: string) => string) {
  const message = translated(condition);
  if (message !== condition) return message;
  const safariBlocks = condition.match(/^johto-safari-blocks-(forest|plains|peak|water)-min-(\d+)$/);
  if (safariBlocks) {
    const biome = ({forest:["Forest","Floresta"],plains:["Plains","Planície"],peak:["Peak","Pico"],water:["Waterfront","Orla"]} as const)[safariBlocks[1] as "forest"|"plains"|"peak"|"water"];
    return locale === PORTUGUESE ? `Pontos de blocos (${biome[1]}): ${safariBlocks[2]} ou mais; o valor aumenta com os dias da área` : `${biome[0]} block points: ${safariBlocks[2]} or more; point values rise as the area ages`;
  }
  const marshSlot = condition.match(/^great-marsh-daily-slot-(\d+)-of-32$/);
  if (marshSlot) return locale === PORTUGUESE ? `Encontro diário do Grande Pântano · posição ${marshSlot[1]} de 32` : `Great Marsh daily encounter · slot ${marshSlot[1]} of 32`;
  const honeyGroup = condition.match(/^honey-tree-group-([abc])$/);
  if (honeyGroup) return locale === PORTUGUESE ? `Grupo de árvores de mel ${honeyGroup[1].toUpperCase()}` : `Honey Tree group ${honeyGroup[1].toUpperCase()}`;
  if (condition === "great-marsh-daily-slot-none") return locale === PORTUGUESE ? "Sem encontro diário do Grande Pântano" : "No Great Marsh daily encounter";
  if (condition === "johto-safari-blocks-inactive") return locale === PORTUGUESE ? "Sem requisitos de blocos do Safari" : "No Safari block threshold";
  if (condition === "unreleased-event-item-azure-flute") return locale === PORTUGUESE ? "Flauta Azure nunca distribuída para estes jogos; encontro indisponível" : "Azure Flute was never distributed for these games; encounter unavailable";
  if (["time-of-day", "time", "weather", "rain", "pressure", "min-humidity", "max-humidity", "swarm", "radio", "season", "day", "night", "time-morning", "time-day", "time-night", "swarm-no", "swarm-yes", "weekday-friday", "weekday-tuesday-thursday-saturday", "story-progress-awakened-beasts", "other-virtual-console", "always-shiny"].includes(condition)) return translated(condition);
  if (condition.startsWith("trade-")) {
    const name = condition.slice(6).replace(/-/g, " ");
    return locale === PORTUGUESE ? `Troca por ${name}` : `Trade for ${name}`;
  }
  if (condition.startsWith("coins-")) {
    const coins = condition.slice(6);
    return locale === PORTUGUESE ? `Cassino: ${coins} fichas` : `Game Corner: ${coins} coins`;
  }
  if (condition.startsWith("item-")) {
    const key = condition.slice(5);
    const translatedItem = translated(`item-${key}`);
    return translatedItem === `item-${key}` ? catchMapAreaLabel(key, locale) : translatedItem;
  }
  return catchMapAreaLabel(condition, locale);
}
