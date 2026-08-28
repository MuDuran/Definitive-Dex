import changes from "@/data/history/type-changes.json";

// Historical type resolution for Generations I-III.
//
// PokeAPI only returns CURRENT types; its past_types field is broken
// (empty for Gyarados, nonsense for Clefairy). So the per-generation
// state comes from a curated, cross-validated correction table
// (src/data/history/type-changes.json, see docs/DATA-SOURCES.md).
//
// Rule: a correction { changedInGen, type(s)Before } means the species
// had the "before" type in every generation prior to changedInGen, and
// the current API type from changedInGen onward.

const pokemonById = new Map(
  changes.pokemon.map((p) => [p.id, p])
);
const movesByName = new Map(
  changes.moves.map((m) => [m.name, m])
);

// Types of a Pokémon in a given generation (1-3 for now).
export function pokemonTypesForGen(
  nationalId: number,
  gen: number,
  currentTypes: string[]
): string[] {
  const correction = pokemonById.get(nationalId);
  if (!correction) return currentTypes;
  return gen < correction.changedInGen ? correction.typesBefore : currentTypes;
}

// Type of a move in a given generation. `currentType` comes from the API.
export function moveTypeForGen(
  moveName: string,
  gen: number,
  currentType: string
): string {
  const correction = movesByName.get(moveName);
  if (!correction) return currentType;
  return gen < correction.changedInGen ? correction.typeBefore : currentType;
}
