import { DEX_DATA } from "@/lib/dex.ts";
import { GEN_MAX_SPECIES } from "@/lib/gen-mechanics.ts";
import type { Game } from "@/lib/games.ts";
import swordShieldAvailability from "@/data/species/sword-shield-availability.json";

const generationCache = new Map<number, ReadonlySet<number>>();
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
  const rule = game.availability?.kind ?? "generation-cap";
  if (rule === "curated") return curatedSpecies;
  if (rule === "dex-union") return dexUnion(game);
  return generationSpecies(game.gen);
}

export function existsInGame(nationalId: number, game: Game): boolean {
  return availableSpeciesIdsForGame(game).has(nationalId);
}
