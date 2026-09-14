// M16-C review round 2 (fix E): split out of the old monolithic
// src/lib/forms.ts -- form-evolutions.json is the ONLY forms data
// EvolutionChainView's overlay needs beyond the registry/dex-forms
// resolvers in ./registry.ts; keeping it in its own module means a
// client component that imports both this file and ./registry.ts still
// never pulls in mega-availability.json/gigantamax.json/gen6-9.json (see
// ./battle.ts) or the Z-A learnset file (see ./learnsets.ts).
import type { Game } from "../games.ts";
import formEvolutionsData from "@/data/forms/form-evolutions.json";

export interface FormEvolutionRow {
  id: string;
  games: string[];
  /** `speciesId` is usually a real national dex id, but for the two
   * "cannot evolve" suppression rows (fe-067/fe-068 -- Partner Pikachu/
   * Eevee) it is instead the FORM's own PokeAPI pokemonId (10158/10159)
   * -- see formRegistryRowByPokemonId, which resolves either shape. */
  from: { speciesId: number; form?: string };
  /** null means "this parent form does not evolve at all" (M16-C review
   * fix 1) -- e.g. Partner Pikachu/Eevee, cited from Bulbapedia's
   * "cannot evolve" sentence. */
  to: { speciesId: number; form?: string } | null;
  method: { kind: string; [key: string]: unknown };
  note?: string;
  cannotEvolve?: boolean;
}
const FORM_EVOLUTIONS = (formEvolutionsData as { rows: FormEvolutionRow[] }).rows;

// Curated form-evolution rows (src/data/forms/form-evolutions.json) whose
// `games` includes this game -- overlays onto the species-level
// evolution chain for form-aware targets/sources (e.g. Pikachu -> Alolan
// Raichu in Sun/Moon; Meowth (Galar) -> Perrserker in Sword/Shield).
export function formEvolutionsForGame(game: Game): FormEvolutionRow[] {
  return FORM_EVOLUTIONS.filter((r) => r.games.includes(game.id));
}

// M16-C review round 2 (fix B/C): the UNFILTERED row set, regardless of
// game -- needed to answer "is this (parent-species, child-species) pair
// form-gated AT ALL" (any game) as opposed to "does a row license it FOR
// THIS game" (formEvolutionsForGame above). A pair can be form-gated in
// general (so it must never fall back to the form-blind species-level
// PokeAPI chain) while having zero rows for a *specific* game (which is
// then a curation gap to render as nothing, not a stale species-level
// guess) -- see EvolutionChainView.tsx's buildFormOverlay. Also used to
// resolve a page's own species wherever it sits in the chain (its
// ancestors' effective forms) by searching across every game's rows for
// the one that reaches the exact (species, form) the page is showing.
export function allFormEvolutions(): FormEvolutionRow[] {
  return FORM_EVOLUTIONS;
}
