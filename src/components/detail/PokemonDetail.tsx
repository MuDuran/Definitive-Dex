"use client";

import type { Game } from "@/lib/games";
import type { PokedexId } from "@/lib/dex";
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
  activeFormSlug,
  detailBasePath = "/pokemon",
  dex
}: {
  nationalId: number;
  game: Game;
  activeFormSlug: string;
  /** Base route used by links inside the detail record (production or preview). */
  detailBasePath?: string;
  /** Preserve the selected regional dex when following evolution links. */
  dex?: PokedexId;
}) {
  return (
    <>
      <EvolutionChainView
        nationalId={nationalId}
        game={game}
        activeFormSlug={activeFormSlug}
        detailBasePath={detailBasePath}
        dex={dex}
      />
      <FlavorText nationalId={nationalId} game={game} />
      {/* U5 Part B: MoveTable gained a required `dex` prop (its move-name
          cells now link to /moves/[move]?game=&dex=) -- this component is
          itself orphaned (no route imports it, see FlavorText.tsx's own
          comment), so there is no real caller-supplied dex to thread
          through; falling back to the game's own primary dex keeps this
          file type-checking without inventing a load-bearing default. */}
      <MoveTable nationalId={nationalId} game={game} activeFormSlug={activeFormSlug} dex={dex ?? game.pokedexes[0]} />
    </>
  );
}
