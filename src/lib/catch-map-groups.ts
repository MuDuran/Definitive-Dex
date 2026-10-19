import type { CatchMapEncounter } from "@/lib/catch-map-types";

export type CatchMapEncounterGroup = {
  areaId: number;
  method: string;
  conditions: string[];
  minLevel: number;
  maxLevel: number;
  chance: number;
  formSlug?: string;
  slots: CatchMapEncounter[];
};

export type CatchMapReverseIndex = {
  byNode: Map<string, CatchMapEncounter[]>;
  bySpecies: Map<number, CatchMapEncounter[]>;
};

export function buildCatchMapReverseIndex(rows: CatchMapEncounter[]): CatchMapReverseIndex {
  const byNode = new Map<string, CatchMapEncounter[]>();
  const bySpecies = new Map<number, CatchMapEncounter[]>();
  for (const row of rows) {
    byNode.set(row.nodeId, [...(byNode.get(row.nodeId) ?? []), row]);
    bySpecies.set(row.pokemonId, [...(bySpecies.get(row.pokemonId) ?? []), row]);
  }
  return { byNode, bySpecies };
}

// PokeAPI returns one row per level slot. Roll those rows up only when
// species, area, game, method, form, and the complete condition set are equal.
export function groupCatchMapSlots(rows: CatchMapEncounter[]): CatchMapEncounterGroup[] {
  const groups = new Map<string, CatchMapEncounterGroup>();
  for (const row of rows) {
    const key = `${row.pokemonId}|${row.areaId}|${row.game}|${row.method}|${row.conditions.join(",")}|${row.formSlug ?? ""}`;
    const group = groups.get(key);
    if (group) {
      group.minLevel = Math.min(group.minLevel, row.minLevel);
      group.maxLevel = Math.max(group.maxLevel, row.maxLevel);
      group.chance += row.chance;
      group.slots.push(row);
    } else {
      groups.set(key, { areaId: row.areaId, method: row.method, conditions: row.conditions, minLevel: row.minLevel, maxLevel: row.maxLevel, chance: row.chance, ...(row.formSlug ? { formSlug: row.formSlug } : {}), slots: [row] });
    }
  }
  return [...groups.values()].sort((a, b) => a.areaId - b.areaId || a.method.localeCompare(b.method) || a.minLevel - b.minLevel || a.conditions.join(",").localeCompare(b.conditions.join(",")));
}
