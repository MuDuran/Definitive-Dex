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

interface Gen3Entry {
  id: number;
  name: string;
  stats: ModernStats;
  abilities: string[];
}

const gen1ById = new Map<number, Gen1Entry>((gen1 as Gen1Entry[]).map((p) => [p.id, p]));
const gen2ById = new Map<number, Gen2Entry>((gen2 as Gen2Entry[]).map((p) => [p.id, p]));
const gen3ById = new Map<number, Gen3Entry>((gen3 as Gen3Entry[]).map((p) => [p.id, p]));

export function statsForGen(nationalId: number, gen: 1): Gen1Stats | null;
export function statsForGen(nationalId: number, gen: 2 | 3): ModernStats | null;
export function statsForGen(nationalId: number, gen: number): Gen1Stats | ModernStats | null {
  if (gen === 1) return gen1ById.get(nationalId)?.stats ?? null;
  if (gen === 2) return gen2ById.get(nationalId)?.stats ?? null;
  if (gen === 3) return gen3ById.get(nationalId)?.stats ?? null;
  return null;
}

// Abilities didn't exist before Generation 3.
export function abilitiesForGen(nationalId: number, gen: number): string[] | null {
  if (gen < 3) return null;
  if (gen === 3) return gen3ById.get(nationalId)?.abilities ?? null;
  return null;
}
