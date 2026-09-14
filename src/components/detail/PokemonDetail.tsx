"use client";

import type { Game } from "@/lib/games";
import { EvolutionChainView } from "./EvolutionChainView";
import { FlavorText } from "./FlavorText";
import { MoveTable } from "./MoveTable";

// Orchestrates the client-fetched (TanStack Query, via lib/pokeapi/hooks)
// sections that come after the static stats/abilities: evolution chain,
// flavor text and the learnset. The height/weight/genus header details
// are a separate client component (HeaderDetails) rendered right under
// the header card in page.tsx, ahead of the static sections.
//
// M16-C: `activeFormSlug` ("base", or a src/lib/forms.ts registry slug)
// is threaded through to EvolutionChainView (the form-evolutions overlay)
// and MoveTable (per-form PokeAPI variety / Z-A form learnset).
export function PokemonDetail({
  nationalId,
  game,
  activeFormSlug
}: {
  nationalId: number;
  game: Game;
  activeFormSlug: string;
}) {
  return (
    <>
      <EvolutionChainView nationalId={nationalId} game={game} activeFormSlug={activeFormSlug} />
      <FlavorText nationalId={nationalId} game={game} />
      <MoveTable nationalId={nationalId} game={game} activeFormSlug={activeFormSlug} />
    </>
  );
}
