import { notFound } from "next/navigation";
import { permanentRedirect } from "@/i18n/routing";
import { GENERATIONS, resolveGame, type Generation } from "@/lib/games";
import { resolveDex } from "@/lib/dex";

// U2 D1: /gen/[genId]/type-chart is retired -- redirects to /type-chart.
export default async function GenTypeChartRedirect(
  props: PageProps<"/[locale]/gen/[genId]/type-chart">
) {
  const { locale, genId } = await props.params;
  const parsedGen = Number(genId);
  if (!(GENERATIONS as readonly number[]).includes(parsedGen)) {
    notFound();
  }
  const gen = parsedGen as Generation;
  const search = await props.searchParams;
  const game = resolveGame(gen, search.game);
  const dex = resolveDex(game, search.dex);
  permanentRedirect({
    href: { pathname: "/type-chart", query: { game: game.id, dex } },
    locale
  });
}
