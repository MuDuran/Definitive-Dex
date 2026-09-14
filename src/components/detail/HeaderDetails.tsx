"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePokemon, useSpecies } from "@/lib/pokeapi/hooks";
import { Skeleton, ErrorRetry } from "./QueryState";

// Height/weight (and genus) come straight from the API — they haven't
// changed across Gen 1-3 remakes — so this is the one part of the header
// that needs the client fetch. Everything else (sprite/number/name/types)
// is resolved from the seeded data and stays server-rendered in page.tsx.
//
// M16-C (item 4): for a non-base active form, height/weight come from
// THAT FORM'S own PokeAPI `/pokemon/<slug>` record (e.g. Alolan Raichu is
// shorter and lighter than Kantonian Raichu) -- `formSlug` is the form's
// registry slug (== its PokeAPI variety name, per src/lib/forms.ts). Genus
// stays species-level (PokeAPI's `/pokemon-species` genus text does not
// vary per form/variety).
export function HeaderDetails({ nationalId, formSlug }: { nationalId: number; formSlug: string }) {
  const t = useTranslations("detail");
  const locale = useLocale();

  const pokemonQuery = usePokemon(formSlug !== "base" ? formSlug : nationalId);
  const speciesQuery = useSpecies(nationalId);

  if (pokemonQuery.isPending || speciesQuery.isPending) {
    return (
      <div className="mt-4 flex justify-center gap-6">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-20" />
      </div>
    );
  }

  if (pokemonQuery.isError || speciesQuery.isError) {
    return (
      <div className="mt-4">
        <ErrorRetry
          onRetry={() => {
            pokemonQuery.refetch();
            speciesQuery.refetch();
          }}
        />
      </div>
    );
  }

  const pokemon = pokemonQuery.data;
  const species = speciesQuery.data;
  const heightM = (pokemon.height / 10).toFixed(1);
  const weightKg = (pokemon.weight / 10).toFixed(1);
  const genus =
    species.genera.find((g) => g.language.name === locale)?.genus ??
    species.genera.find((g) => g.language.name === "en")?.genus;

  return (
    <div className="mt-4 flex flex-col items-center gap-2 text-sm text-ink-muted">
      {genus ? <p className="text-ink-muted">{genus}</p> : null}
      <div className="flex gap-6">
        <span>
          {t("height")}: <span className="text-ink">{heightM} m</span>
        </span>
        <span>
          {t("weight")}: <span className="text-ink">{weightKg} kg</span>
        </span>
      </div>
    </div>
  );
}
