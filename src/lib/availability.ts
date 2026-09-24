import { DEX_DATA } from "@/lib/dex.ts";
import { GEN_MAX_SPECIES } from "@/lib/gen-mechanics.ts";
import type { Game, GameAvailability } from "@/lib/games.ts";
import swordShieldAvailability from "@/data/species/sword-shield-availability.json";
import scarletVioletAvailability from "@/data/species/scarlet-violet-availability.json";

const generationCache = new Map<number, ReadonlySet<number>>();
const nationalCapCache = new Map<number, ReadonlySet<number>>();
const dexUnionCache = new Map<string, ReadonlySet<number>>();
const swordShieldCuratedSpecies = new Set<number>(swordShieldAvailability.availableSpeciesIds);
const scarletVioletCuratedSpecies = new Set<number>(scarletVioletAvailability.availableSpeciesIds);

// M15-0 review (F2): the resolver used to ignore `rule.dataset` entirely
// and always return `curatedSpecies` -- harmless while the curated union
// had exactly one member, but a silent Sword/Shield-species leak waiting
// to happen the moment a second curated dataset was registered. This
// Record is total over GameAvailability's curated dataset union (a
// missing key is a compile error, not a silent fallback), so a future
// dataset addition is forced to supply its own species set here in the
// same commit. M15-A1 wires the second member for real
// ("scarlet-violet-post-indigo-disk", backed by
// src/data/species/scarlet-violet-availability.json) -- confirmed each
// key now resolves to its OWN dataset, not a shared fallback, via
// scripts/verify-availability.mjs's synthetic SV game double.
type CuratedDataset = Extract<GameAvailability, { kind: "curated" }>["dataset"];
const CURATED: Record<CuratedDataset, ReadonlySet<number>> = {
  "sword-shield-post-crown-tundra": swordShieldCuratedSpecies,
  "scarlet-violet-post-indigo-disk": scarletVioletCuratedSpecies
};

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
  if (rule?.kind === "curated") return CURATED[rule.dataset];
  if (rule?.kind === "dex-union") return dexUnion(game);
  if (rule?.kind === "national-cap") return nationalCapSpecies(rule.max);
  // Closed regional rosters are genuine compatibility boundaries. Most
  // regional dexes merely omit compatible species, so this only applies to
  // titles explicitly marked closed (currently Let's Go).
  if (game.closedDex) return dexUnion(game);
  return generationSpecies(game.gen);
}

export function existsInGame(nationalId: number, game: Game): boolean {
  return availableSpeciesIdsForGame(game).has(nationalId);
}
