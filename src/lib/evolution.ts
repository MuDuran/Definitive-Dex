// Pure evolution-chain filtering for a given generation.
//
// PokeAPI's /evolution-chain/{id} always returns the CURRENT (post-latest-gen)
// full chain. Older generations need two corrections applied to that chain:
//   - species that didn't exist yet in that gen must be hidden (e.g. Steelix
//     #208 doesn't exist in Gen 1; Crobat #169 doesn't exist until Gen 2)
//   - baby pre-evolutions added in a later gen (e.g. Pichu #172, added in
//     Gen 2 as Pikachu's pre-evolution) must be hidden too, which means the
//     chain's effective ROOT changes per generation (Pikachu becomes the
//     root in Gen 1; Azurill #298 only becomes the root once Gen 3 exists).
//
// This module is intentionally dependency-free at runtime: it's imported
// both by the app (via the TS build) and directly by
// scripts/verify-evolution.mjs under Node's native TypeScript support, so it
// must use only erasable TypeScript syntax (no enums/namespaces) and must not
// import anything that isn't itself erasable (no "@/" path aliases, no JSON
// imports, no non-type imports).

import type { ChainLink, EvolutionDetail } from "./pokeapi/types";

// Mirrors src/lib/games.ts's Generation type, redeclared here (rather
// than imported) because this module must stay free of "@/" path
// aliases -- see the module comment above. Since it can't import
// Generation, it can't inherit a compile error automatically when
// GENERATIONS widens; LocalGeneration (and GEN_MAX_SPECIES_LOCAL below)
// has to be widened here by hand as part of that milestone. What the
// explicit Record annotation DOES buy: this object literal must have
// exactly these keys, so a typo or a dropped/duplicated entry is still
// a compile error rather than a silent gap.
type LocalGeneration = 1 | 2 | 3 | 4;

// Highest national dex id that exists in each generation's Pokédex.
// Duplicated from src/lib/gen-mechanics.ts (GEN_MAX_SPECIES) rather than
// imported, so this module keeps zero runtime imports and can be loaded by
// plain Node for the verify script.
const GEN_MAX_SPECIES_LOCAL: Record<LocalGeneration, number> = { 1: 151, 2: 251, 3: 386, 4: 493 };

export interface EvoMethod {
  kind:
    | "level"
    | "useItem"
    | "trade"
    | "tradeItem"
    | "happiness"
    | "happinessDay"
    | "happinessNight"
    | "beauty"
    | "unknown";
  level?: number;
  item?: string;
}

export interface EvoStage {
  speciesId: number;
  name: string;
  // How this stage evolves FROM the previous stage. Null for roots.
  method: EvoMethod | null;
}

function speciesIdFromUrl(url: string): number {
  const match = url.match(/\/pokemon-species\/(\d+)\/?$/);
  return match ? Number(match[1]) : NaN;
}

function methodFromDetails(details: EvolutionDetail[]): EvoMethod {
  const detail = details[0];
  if (!detail) return { kind: "unknown" };

  const trigger = detail.trigger?.name;

  if (trigger === "level-up") {
    if (detail.min_level != null) {
      return { kind: "level", level: detail.min_level };
    }
    if (detail.min_happiness != null) {
      if (detail.time_of_day === "day") return { kind: "happinessDay" };
      if (detail.time_of_day === "night") return { kind: "happinessNight" };
      return { kind: "happiness" };
    }
    if (detail.min_beauty != null) {
      return { kind: "beauty" };
    }
    return { kind: "unknown" };
  }

  if (trigger === "use-item") {
    return { kind: "useItem", item: detail.item?.name };
  }

  if (trigger === "trade") {
    if (detail.held_item) {
      return { kind: "tradeItem", item: detail.held_item.name };
    }
    return { kind: "trade" };
  }

  return { kind: "unknown" };
}

function toStage(link: ChainLink, method: EvoMethod | null): EvoStage {
  return {
    speciesId: speciesIdFromUrl(link.species.url),
    name: link.species.name,
    method
  };
}

// Resolves the effective root(s) of the chain for this generation's cap.
// If the literal chain root didn't exist yet (a baby pre-evo added in a
// later gen), it's dropped and its surviving children are promoted to
// roots (method reset to null). This recurses in case of multi-level baby
// chains, though in practice at most one level is ever dropped.
function resolveRoots(link: ChainLink, cap: number): { link: ChainLink; stage: EvoStage }[] {
  const id = speciesIdFromUrl(link.species.url);
  if (id > cap) {
    return link.evolves_to.flatMap((child) => resolveRoots(child, cap));
  }
  return [{ link, stage: toStage(link, null) }];
}

// Resolves the kept children of a node for this generation's cap. A child
// that didn't exist yet in this gen (a future evolution) is pruned along
// with its entire subtree.
function resolveChildren(
  link: ChainLink,
  cap: number
): { link: ChainLink; stage: EvoStage }[] {
  const kept: { link: ChainLink; stage: EvoStage }[] = [];
  for (const child of link.evolves_to) {
    const id = speciesIdFromUrl(child.species.url);
    if (id > cap) continue;
    kept.push({ link: child, stage: toStage(child, methodFromDetails(child.evolution_details)) });
  }
  return kept;
}

export function filterChainForGen(chain: ChainLink, gen: LocalGeneration): EvoStage[][] {
  const cap = GEN_MAX_SPECIES_LOCAL[gen];

  let current = resolveRoots(chain, cap);
  const columns: EvoStage[][] = [];

  while (current.length > 0) {
    columns.push(current.map((entry) => entry.stage));
    current = current.flatMap((entry) => resolveChildren(entry.link, cap));
  }

  return columns;
}
