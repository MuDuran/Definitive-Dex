import { setRequestLocale } from "next-intl/server";
import { GAME_GROUPS } from "@/lib/game-pairs";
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
  // U4 (feedback item 3): one summary per version-group pair, not per
  // game -- see game-pairs.ts. A group's games share pokedexes, so its
  // first member's own dex/pokedex count describe the whole group.
  const games = GAME_GROUPS.map((group) => {
    const primary = group.games[0];
    return { id: group.id, gameIds: group.games.map((item) => item.id), gen: group.gen, region: group.region, dex: primary.pokedexes[0], count: DEX_DATA[primary.pokedexes[0]].length, dexCount: primary.pokedexes.length };
  });
  return <PreviewShell game={game} dex={dex}><GameCatalog games={games} /></PreviewShell>;
}
