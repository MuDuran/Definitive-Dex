import type { Generation } from "@/lib/games";

// Highest national dex id that exists in each generation's Pokédex.
export const GEN_MAX_SPECIES: Record<Generation, number> = {
  1: 151,
  2: 251,
  3: 386,
  4: 493,
  5: 649,
  6: 721,
  7: 809,
  8: 905,
  9: 1025
};

export function existsInGen(nationalId: number, gen: Generation): boolean {
  return nationalId >= 1 && nationalId <= GEN_MAX_SPECIES[gen];
}

// The physical/special split by move (rather than by type) started in
// Generation 4. In Generations 1-3, a damaging move's category is
// determined entirely by its type.
const SPECIAL_TYPES = new Set([
  "fire",
  "water",
  "grass",
  "electric",
  "psychic",
  "ice",
  "dragon",
  "dark"
]);

export type DamageClass = "physical" | "special" | "status";

export function damageClassForGen(
  moveType: string,
  currentClass: string,
  gen: number
): DamageClass {
  if (currentClass === "status") return "status";
  if (gen >= 4) {
    return currentClass === "physical" || currentClass === "special" ? currentClass : "status";
  }
  return SPECIAL_TYPES.has(moveType) ? "special" : "physical";
}
