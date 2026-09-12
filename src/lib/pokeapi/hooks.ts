"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchPokeApi } from "./client";
import type { EvolutionChain, Generation, Pokemon, PokemonSpecies } from "./types";

export function useGeneration(genId: number) {
  return useQuery({
    queryKey: ["generation", genId],
    queryFn: () => fetchPokeApi<Generation>(`/generation/${genId}`)
  });
}

// M14-e1 review (F2): accepts either a national id (the ordinary case,
// every game) or a PokeAPI pokemon slug/variety name (e.g.
// "growlithe-hisui") -- PokeAPI's `/pokemon/{id_or_name}` endpoint
// resolves both the same way, and a variety slug is exactly what
// src/lib/forms.ts's `learnsetVarietyForGame` returns for the handful of
// species whose Legends: Arceus learnset actually lives on a named
// variety rather than the default/national-id pokemon. Query key includes
// the raw value either way, so a variety and its species' national id
// cache independently (they're genuinely different PokeAPI resources).
export function usePokemon(idOrName: number | string) {
  return useQuery({
    queryKey: ["pokemon", idOrName],
    queryFn: () => fetchPokeApi<Pokemon>(`/pokemon/${idOrName}`)
  });
}

export function useSpecies(nationalId: number) {
  return useQuery({
    queryKey: ["pokemon-species", nationalId],
    queryFn: () =>
      fetchPokeApi<PokemonSpecies>(`/pokemon-species/${nationalId}`)
  });
}

// Dependent query: species responses hand back an absolute
// evolution_chain.url (e.g. "https://pokeapi.co/api/v2/evolution-chain/2/").
// Extract the id so the query key stays stable/cacheable, and re-derive the
// path for fetchPokeApi (which only takes paths, not absolute URLs).
function evolutionChainIdFromUrl(url: string): number {
  const match = url.match(/\/evolution-chain\/(\d+)\/?$/);
  return match ? Number(match[1]) : NaN;
}

export function useEvolutionChain(url: string | undefined) {
  const id = url ? evolutionChainIdFromUrl(url) : NaN;
  return useQuery({
    queryKey: ["evolution-chain", id],
    queryFn: () => fetchPokeApi<EvolutionChain>(`/evolution-chain/${id}`),
    enabled: !!url
  });
}
