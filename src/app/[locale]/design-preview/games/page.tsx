import { setRequestLocale, getTranslations } from "next-intl/server";
import { GAMES } from "@/lib/games";
import { DEX_DATA } from "@/lib/dex";
import { GameCatalog } from "@/components/design-preview/GameCatalog";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("gamesTitle"), robots: { index: false, follow: false } };
}

export default async function GamesPage({ params, searchParams }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const { game, dex } = previewContext(await searchParams);
  const games = GAMES.map((item) => ({ id: item.id, gen: item.gen, region: item.region, dex: item.pokedexes[0], count: DEX_DATA[item.pokedexes[0]].length, dexCount: item.pokedexes.length }));
  return <PreviewShell game={game} dex={dex}><GameCatalog games={games} /></PreviewShell>;
}
