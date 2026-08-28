const POKEMON_API_BASE = "https://pokeapi.co/api/v2";

export class PokeApiError extends Error {
  constructor(
    public status: number,
    path: string
  ) {
    super(`PokeAPI request failed (${status}): ${path}`);
    this.name = "PokeApiError";
  }
}

// Tiny fetch wrapper: base URL, JSON parsing and typed errors.
// Used from client components (TanStack Query) in this version.
export async function fetchPokeApi<T>(path: string): Promise<T> {
  const res = await fetch(`${POKEMON_API_BASE}${path}`, {
    headers: { Accept: "application/json" }
  });
  if (!res.ok) {
    throw new PokeApiError(res.status, path);
  }
  return (await res.json()) as T;
}
