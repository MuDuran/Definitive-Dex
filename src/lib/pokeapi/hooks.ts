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

export function usePokemon(nationalId: number) {
  return useQuery({
    queryKey: ["pokemon", nationalId],
    queryFn: () => fetchPokeApi<Pokemon>(`/pokemon/${nationalId}`)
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
