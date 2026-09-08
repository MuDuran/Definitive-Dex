"use client";

import { useSearchParams } from "next/navigation";
import { usePathname } from "@/i18n/routing";
import { GENERATIONS, getGamesByGen, getGame, type Game, type Generation } from "./games";
import { resolveDex, type PokedexId } from "./dex";

export interface GameContext {
  gen: Generation;
  games: Game[];
  activeGame: Game;
  activeDex: PokedexId;
}

// Derives the current generation + active game from the URL. The
// generation is read from the path when present (/gen/2, /gen/2/moves,
// /gen/2/type-chart) so it stays in sync while navigating; otherwise it
// falls back to the selected game's own generation, defaulting to Gen 1.
export function useGameContext(): GameContext {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const selected = getGame(searchParams.get("game"));

  const pathMatch = pathname.match(/^\/gen\/(\d+)(?:\/|$)/);
  const pathGen = pathMatch ? Number(pathMatch[1]) : undefined;
  const gen: Generation =
    pathGen && (GENERATIONS as readonly number[]).includes(pathGen)
      ? (pathGen as Generation)
      : (selected?.gen ?? 1);

  const games = getGamesByGen(gen);
  const activeGame = selected && selected.gen === gen ? selected : games[0];
  // Computed after activeGame so a stale ?dex= from a previous game
  // falls back to activeGame's own default dex on a game change.
  const activeDex = resolveDex(activeGame, searchParams.get("dex"));

  return { gen, games, activeGame, activeDex };
}
