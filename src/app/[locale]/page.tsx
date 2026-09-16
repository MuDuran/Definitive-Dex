import { setRequestLocale } from "next-intl/server";
import { GAMES } from "@/lib/games";
import { DEX_DATA } from "@/lib/dex";
import { GameCatalog } from "@/components/design-preview/GameCatalog";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";

// D4 (implementer's call): no generateMetadata override here -- the home
// page falls back to the root layout's default title ("Pokédex"), same in
// both locales.
export default async function GamesPage({ params, searchParams }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const { game, dex } = previewContext(await searchParams);
  const games = GAMES.map((item) => ({ id: item.id, gen: item.gen, region: item.region, dex: item.pokedexes[0], count: DEX_DATA[item.pokedexes[0]].length, dexCount: item.pokedexes.length }));
  return <PreviewShell game={game} dex={dex}><GameCatalog games={games} /></PreviewShell>;
}
