import { KANTO_NODES, type CatchMapNode } from "./catch-map-geometry.ts";
import type { CatchMapArea } from "@/lib/catch-map-types";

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
    const target = KANTO_NODES.find((node) => node.id === `${targetSlug}-city` || node.id === targetSlug);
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
  const namedSite = KANTO_NODES.find((node) => node.id === suffix);
  if (namedSite) return catchMapNodeLabel(namedSite, locale);
  return capitalizeWords(suffix.replace(/-/g, " "), locale);
}

export function catchMapAreaLabel(areaOrName: string | CatchMapArea, locale: string) {
  if (typeof areaOrName === "string") return capitalizeWords(areaOrName.replace(/-/g, " "), locale);
  const { name, location, nodeId } = areaOrName;
  const node = KANTO_NODES.find((item) => item.id === nodeId);
  const prefix = node ? catchMapNodeLabel(node, locale) : capitalizeWords((location ?? name).replace(/^kanto-/, "").replace(/-/g, " "), locale);
  const locationSlug = (location ?? "").replace(/^kanto-/, "");
  const normalizedName = name.replace(/^kanto-/, "");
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
  if (["time-of-day", "time", "weather", "rain", "pressure", "min-humidity", "max-humidity", "swarm", "radio", "season", "day", "night"].includes(condition)) return translated(condition);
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
