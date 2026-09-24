import { setRequestLocale, getTranslations } from "next-intl/server";
import { WeaknessGuide } from "@/components/design-preview/WeaknessGuide";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { getGame, type Generation } from "@/lib/games";
import { resolveDex } from "@/lib/dex";
import type { PreviewPageProps } from "@/components/design-preview/context";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("weaknessTitle") };
}
export default async function WeaknessPage({ params, searchParams }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const query = await searchParams;
  const rawGame = Array.isArray(query.game) ? (query.game.length === 1 ? query.game[0] : undefined) : query.game;
  const game = rawGame ? getGame(rawGame) : undefined;
  const rawGen = Array.isArray(query.gen) ? (query.gen.length === 1 ? query.gen[0] : undefined) : query.gen;
  const requestedGen = rawGen && /^[1-9]$/.test(rawGen) ? Number(rawGen) as Generation : 9;
  const dex = game ? resolveDex(game, query.dex) : undefined;
  const preserveQuery = rawGen ? `?gen=${encodeURIComponent(rawGen)}` : `?gen=${requestedGen}`;
  return <PreviewShell game={game} dex={dex} preserveQuery={!game ? preserveQuery : undefined}><WeaknessGuide key={game?.id ?? "standalone"} game={game} dex={dex} /></PreviewShell>;
}
