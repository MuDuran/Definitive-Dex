import { DEX_DATA } from "@/lib/dex.ts";
import { GEN_MAX_SPECIES } from "@/lib/gen-mechanics.ts";
import type { Game } from "@/lib/games.ts";
import swordShieldAvailability from "@/data/species/sword-shield-availability.json";

const generationCache = new Map<number, ReadonlySet<number>>();
const nationalCapCache = new Map<number, ReadonlySet<number>>();
const dexUnionCache = new Map<string, ReadonlySet<number>>();
const curatedSpecies = new Set<number>(swordShieldAvailability.availableSpeciesIds);

function generationSpecies(gen: number): ReadonlySet<number> {
  const cached = generationCache.get(gen);
  if (cached) return cached;
  const max = GEN_MAX_SPECIES[gen as keyof typeof GEN_MAX_SPECIES];
  const ids = new Set<number>();
  for (let id = 1; id <= max; id++) ids.add(id);
  generationCache.set(gen, ids);
  return ids;
}

// A flat 1..max national-id ceiling, below the generation's own cap
// (e.g. BDSP: 1..493 even though Gen VIII's GEN_MAX_SPECIES is 905).
// Cached per max value, the same pattern as generationSpecies above.
function nationalCapSpecies(max: number): ReadonlySet<number> {
  const cached = nationalCapCache.get(max);
  if (cached) return cached;
  const ids = new Set<number>();
  for (let id = 1; id <= max; id++) ids.add(id);
  nationalCapCache.set(max, ids);
  return ids;
}

function dexUnion(game: Game): ReadonlySet<number> {
  const key = game.pokedexes.join("|");
  const cached = dexUnionCache.get(key);
  if (cached) return cached;
  const ids = new Set<number>();
  for (const pokedex of game.pokedexes) {
    for (const entry of DEX_DATA[pokedex]) ids.add(entry.id);
  }
  dexUnionCache.set(key, ids);
  return ids;
}

export function availableSpeciesIdsForGame(game: Game): ReadonlySet<number> {
  const rule = game.availability;
  if (rule?.kind === "curated") return curatedSpecies;
  if (rule?.kind === "dex-union") return dexUnion(game);
  if (rule?.kind === "national-cap") return nationalCapSpecies(rule.max);
  return generationSpecies(game.gen);
}

export function existsInGame(nationalId: number, game: Game): boolean {
  return availableSpeciesIdsForGame(game).has(nationalId);
}
