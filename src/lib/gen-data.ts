import gen1 from "@/data/gen/gen1.json";
import gen2 from "@/data/gen/gen2.json";
import gen3 from "@/data/gen/gen3.json";

// Historical base-stat (and, for gen3, ability) resolution for
// Generations I-III.
//
// PokeAPI only returns CURRENT base stats and abilities, which are
// wrong for old gens (base stats changed in later gens; abilities as
// shown can reflect later-gen changes, e.g. Gengar was Levitate in Gen
// 3 but Cursed Body now). So this reads from curated per-generation
// data (src/data/gen/gen{1,2,3}.json, seeded from Pokemon Showdown's
// data files — see scripts/seed-gen-data.mjs) instead of the API.

export interface Gen1Stats {
  hp: number;
  atk: number;
  def: number;
  spe: number;
  spc: number;
}

export interface ModernStats {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

interface Gen1Entry {
  id: number;
  name: string;
  stats: Gen1Stats;
}

interface Gen2Entry {
  id: number;
  name: string;
  stats: ModernStats;
}

export interface GenAbility {
  name: string;
  isHidden: boolean;
}

interface Gen3Entry {
  id: number;
  name: string;
  stats: ModernStats;
  abilities: GenAbility[];
}

const gen1ById = new Map<number, Gen1Entry>((gen1 as Gen1Entry[]).map((p) => [p.id, p]));
const gen2ById = new Map<number, Gen2Entry>((gen2 as Gen2Entry[]).map((p) => [p.id, p]));
const gen3ById = new Map<number, Gen3Entry>((gen3 as Gen3Entry[]).map((p) => [p.id, p]));

// Per-generation ability data files, keyed by generation number. Only
// gen3 exists today (abilities didn't exist before Gen III); adding a
// gen4.json later is purely a data+import change here, not a logic
// change to abilitiesForGen below.
const ABILITIES_BY_ID_PER_GEN = new Map<number, Map<number, GenAbility[]>>([
  [3, new Map((gen3 as Gen3Entry[]).map((p) => [p.id, p.abilities]))]
]);

export function statsForGen(nationalId: number, gen: 1): Gen1Stats | null;
export function statsForGen(nationalId: number, gen: 2 | 3): ModernStats | null;
export function statsForGen(nationalId: number, gen: number): Gen1Stats | ModernStats | null {
  if (gen === 1) return gen1ById.get(nationalId)?.stats ?? null;
  if (gen === 2) return gen2ById.get(nationalId)?.stats ?? null;
  if (gen === 3) return gen3ById.get(nationalId)?.stats ?? null;
  return null;
}

// Abilities didn't exist before Generation 3. Table-driven by
// ABILITIES_BY_ID_PER_GEN so a future gen's data file is a registry
// addition, not a new branch here; a gen with no registered data file
// (e.g. gen >= 4 today) resolves to null gracefully.
export function abilitiesForGen(nationalId: number, gen: number): GenAbility[] | null {
  if (gen < 3) return null;
  return ABILITIES_BY_ID_PER_GEN.get(gen)?.get(nationalId) ?? null;
}
