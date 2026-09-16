import { getDefaultGame, getGame } from "@/lib/games";
import { resolveDex } from "@/lib/dex";

export type PreviewPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function previewContext(query: Record<string, string | string[] | undefined>) {
  const raw = Array.isArray(query.game) ? query.game[0] : query.game;
  const game = getGame(raw) ?? getDefaultGame(1);
  return { game, dex: resolveDex(game, query.dex) };
}
