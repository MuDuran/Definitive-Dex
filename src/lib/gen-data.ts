import gen1 from "@/data/gen/gen1.json";
import gen2 from "@/data/gen/gen2.json";
import gen3 from "@/data/gen/gen3.json";
import gen4 from "@/data/gen/gen4.json";
import gen5 from "@/data/gen/gen5.json";
import type { Generation } from "@/lib/games";

// Gen V's stats+abilities data is seeded and stored here (M10 Task b),
// but games.ts's GENERATIONS/Generation type stays [1,2,3,4] until the
// M10 flip milestone (moves/type-chart/evolution/dexes all need to land
// first -- see docs/HANDOFF.md). Data is allowed to lead the flip
// switch; the public API must not be. StagedGeneration is a strict
// superset of Generation used ONLY for the two lookup-table object
// literals below, so they can hold a "5" entry (satisfying
// Record<StagedGeneration, ...>'s exhaustiveness) while every EXPORTED
// function keeps the real, narrower `Generation` type on its signature
// -- so `statsForGen(id, 5)` is a compile error for every caller today,
// even though the gen5 data is sitting right there ready for the day
// GENERATIONS widens (at which point only this type alias needs to
// change, not the lookup tables or the resolver bodies).
type StagedGeneration = Generation | 5;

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
  5: (nationalId) => gen5ById.get(nationalId)?.stats ?? null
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
  5: (nationalId) => gen5ById.get(nationalId)?.abilities ?? null
};

export function abilitiesForGen(nationalId: number, gen: Generation): GenAbility[] | null {
  return ABILITIES_BY_GEN[gen](nationalId);
}
