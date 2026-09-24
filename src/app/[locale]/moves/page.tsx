import { setRequestLocale, getTranslations } from "next-intl/server";
import { MoveCatalog } from "@/components/gen/MoveCatalog";
import { MoveContextSelector } from "@/components/gen/MoveContextSelector";
import { GameBadge } from "@/components/design-preview/GameBadge";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { getDefaultGame, getGame, GAMES, type Generation } from "@/lib/games";
import type { PreviewPageProps } from "@/components/design-preview/context";
import { moveDescriptionsForGame } from "@/lib/descriptions";
import { tooltipTextMap } from "@/lib/tooltip-text";
import { movesForMethod, type LearnMethod } from "@/lib/learnset-index";
import { resolveDex } from "@/lib/dex";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.moveDirectory");
  return { title: t("title") };
}

export default async function PreviewMovesPage({ params, searchParams }: PreviewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;
  const one = (value: string | string[] | undefined) => typeof value === "string" ? value : undefined;
  const requestedGame = getGame(one(query.game));
  const rawGen = one(query.gen);
  const generation = (requestedGame?.gen ?? (rawGen && /^[1-9]$/.test(rawGen) ? Number(rawGen) : 9)) as Generation;
  const game = requestedGame ?? getDefaultGame(generation);
  const dexParam = one(query.dex);
  const dex = resolveDex(game, dexParam);
  const methodParam = one(query.method);
  const method = ["level-up", "machine", "tutor", "egg"].includes(methodParam ?? "") ? methodParam! : "all";
  const allowedMoves = method === "all" ? undefined : await movesForMethod(game, method as LearnMethod);
  const tGames = await getTranslations("games");
  const descriptions = tooltipTextMap(moveDescriptionsForGame(game), game, locale, (id) => tGames(id));
  const translatedGames = GAMES.map((item) => ({ ...item, name: tGames(item.id) }));
  const moveQuery = new URLSearchParams();
  if (requestedGame) {
    moveQuery.set("game", game.id);
    moveQuery.set("dex", dex);
  } else if (rawGen) {
    moveQuery.set("gen", String(generation));
  }
  if (method !== "all") moveQuery.set("method", method);
  const preserveQuery = `?${moveQuery.toString()}`;
  return <PreviewShell game={requestedGame ? game : undefined} dex={requestedGame ? dex : undefined} preserveQuery={preserveQuery}>
    <div className="mb-6 flex flex-col gap-5 rounded-2xl border border-line bg-surface p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{(await getTranslations("preview.moveDirectory"))("eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{(await getTranslations("preview.moveDirectory"))("title")}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{requestedGame ? (await getTranslations("preview.moveDirectory"))("gameSubtitle", { game: tGames(game.id) }) : (await getTranslations("preview.moveDirectory"))("generationSubtitle", { gen: generation, versionGroup: game.versionGroupName })}</p></div>{requestedGame && <GameBadge game={game} dex={dex} align="end" />}</div>
    <MoveContextSelector game={{ ...game, name: tGames(game.id) }} generation={generation} games={translatedGames} method={method} generationOnly={!requestedGame} />
    <MoveCatalog key={game.id} game={game} dex={dex} descriptions={descriptions} method={method} allowedMoves={allowedMoves} />
  </PreviewShell>;
}
