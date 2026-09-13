import gen1 from "@/data/gen/gen1.json";
import gen2 from "@/data/gen/gen2.json";
import gen3 from "@/data/gen/gen3.json";
import gen4 from "@/data/gen/gen4.json";
import gen5 from "@/data/gen/gen5.json";
import gen6 from "@/data/gen/gen6.json";
import gen7 from "@/data/gen/gen7.json";
import gen8 from "@/data/gen/gen8.json";
import gen9 from "@/data/gen/gen9.json";
import type { Generation } from "@/lib/games";

// M15-A2 staging lane (same pattern M10/M11/M12 used ahead of their own
// flips): Gen IX's stats/abilities data is real and seeded
// (src/data/gen/gen9.json), but `GENERATIONS`/`TARGET_GENS` stay [1..8]
// until the M15-A5 runtime flip. `StagedGeneration` lets the Records
// below carry a real key 9 without widening `Generation` itself --
// nothing outside this staging lane constructs a `9` to pass to
// `statsForGen`/`abilitiesForGen` today, since every caller's own `gen`
// value is still typed `Generation` (route params validate against
// `GENERATIONS` first, per every prior flip's precedent).
export type StagedGeneration = Generation | 9;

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
// Gen 4 and Gen 5 both share gen3's entry shape (ModernStats +
// abilities: GenAbility[]) -- Gen 5 additionally has real isHidden:true
// entries (hidden abilities go live at gen 5), which GenAbility already
// models.
const gen4ById = new Map<number, Gen3Entry>((gen4 as Gen3Entry[]).map((p) => [p.id, p]));
const gen5ById = new Map<number, Gen3Entry>((gen5 as Gen3Entry[]).map((p) => [p.id, p]));
const gen6ById = new Map<number, Gen3Entry>((gen6 as Gen3Entry[]).map((p) => [p.id, p]));
const gen7ById = new Map<number, Gen3Entry>((gen7 as Gen3Entry[]).map((p) => [p.id, p]));
const gen8ById = new Map<number, Gen3Entry>((gen8 as Gen3Entry[]).map((p) => [p.id, p]));
const gen9ById = new Map<number, Gen3Entry>((gen9 as Gen3Entry[]).map((p) => [p.id, p]));

// One stats lookup per generation, keyed by the SAME Generation type
// `GENERATIONS` (src/lib/games.ts) produces. Record<Generation, ...> is
// load-bearing here: it's what turns "widen GENERATIONS to add a gen"
// into a compile error on this object literal (a missing key) instead
// of a silently-added `if` branch that nobody remembers to write. See
// docs/HANDOFF.md -- this project has shipped that exact bug before.
const STATS_BY_GEN: Record<StagedGeneration, (nationalId: number) => Gen1Stats | ModernStats | null> = {
  1: (nationalId) => gen1ById.get(nationalId)?.stats ?? null,
  2: (nationalId) => gen2ById.get(nationalId)?.stats ?? null,
  3: (nationalId) => gen3ById.get(nationalId)?.stats ?? null,
  4: (nationalId) => gen4ById.get(nationalId)?.stats ?? null,
  5: (nationalId) => gen5ById.get(nationalId)?.stats ?? null,
  6: (nationalId) => gen6ById.get(nationalId)?.stats ?? null,
  7: (nationalId) => gen7ById.get(nationalId)?.stats ?? null,
  8: (nationalId) => gen8ById.get(nationalId)?.stats ?? null,
  // Staged (M15-A2): not yet reachable via statsForGen's public
  // `Generation`-typed signature until the M15-A5 flip.
  9: (nationalId) => gen9ById.get(nationalId)?.stats ?? null
};

export function statsForGen(nationalId: number, gen: 1): Gen1Stats | null;
export function statsForGen(nationalId: number, gen: Exclude<Generation, 1>): ModernStats | null;
export function statsForGen(nationalId: number, gen: Generation): Gen1Stats | ModernStats | null {
  return STATS_BY_GEN[gen](nationalId);
}

// Abilities didn't exist before Generation 3, so gens 1-2 deliberately
// resolve to null here (matching today's `gen < 3` behavior) rather than
// having a real lookup. They still each need an entry below, though:
// Record<Generation, ...> requires every key GENERATIONS produces, so
// when a generation is added to GENERATIONS this object literal is
// missing a key and fails to compile until someone adds its resolver
// (real data, or NO_ABILITIES if it turns out that gen has none either).
const NO_ABILITIES = () => null;

const ABILITIES_BY_GEN: Record<StagedGeneration, (nationalId: number) => GenAbility[] | null> = {
  1: NO_ABILITIES,
  2: NO_ABILITIES,
  3: (nationalId) => gen3ById.get(nationalId)?.abilities ?? null,
  4: (nationalId) => gen4ById.get(nationalId)?.abilities ?? null,
  5: (nationalId) => gen5ById.get(nationalId)?.abilities ?? null,
  6: (nationalId) => gen6ById.get(nationalId)?.abilities ?? null,
  7: (nationalId) => gen7ById.get(nationalId)?.abilities ?? null,
  8: (nationalId) => gen8ById.get(nationalId)?.abilities ?? null,
  // Staged (M15-A2): see the StagedGeneration comment above.
  9: (nationalId) => gen9ById.get(nationalId)?.abilities ?? null
};

export function abilitiesForGen(nationalId: number, gen: Generation): GenAbility[] | null {
  return ABILITIES_BY_GEN[gen](nationalId);
}
