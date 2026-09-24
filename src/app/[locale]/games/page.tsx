import { setRequestLocale } from "next-intl/server";
import { GAME_GROUPS } from "@/lib/game-pairs";
import { DEX_DATA } from "@/lib/dex";
import { GameCatalog } from "@/components/design-preview/GameCatalog";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import type { PreviewPageProps } from "@/components/design-preview/context";
import { getGame } from "@/lib/games";
import { resolveDex } from "@/lib/dex";

export default async function GamesPage({ params, searchParams }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const query = await searchParams;
  const rawGame = Array.isArray(query.game) ? (query.game.length === 1 ? query.game[0] : undefined) : query.game;
  const game = rawGame ? getGame(rawGame) : undefined;
  const rawDex = Array.isArray(query.dex) ? (query.dex.length === 1 ? query.dex[0] : undefined) : query.dex;
  const dex = game ? resolveDex(game, rawDex) : undefined;
  const games = GAME_GROUPS.map((group) => {
    const primary = group.games[0];
    return { id: group.id, gameIds: group.games.map((item) => item.id), gen: group.gen, region: group.region, dex: primary.pokedexes[0], count: DEX_DATA[primary.pokedexes[0]].length, dexCount: primary.pokedexes.length };
  });
  return <PreviewShell game={game} dex={dex}><GameCatalog games={games} /></PreviewShell>;
}
