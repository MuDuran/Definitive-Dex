"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchPokeApi } from "./client";
import type { Generation, Pokemon, PokemonSpecies } from "./types";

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
