import { notFound } from "next/navigation";
import { permanentRedirect } from "@/i18n/routing";
import { GENERATIONS, resolveGame, type Generation } from "@/lib/games";
import { resolveDex } from "@/lib/dex";

// U2 D1: /gen/[genId]/moves is retired -- redirects to /moves.
export default async function GenMovesRedirect(
  props: PageProps<"/[locale]/gen/[genId]/moves">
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
    href: { pathname: "/moves", query: { game: game.id, dex } },
    locale
  });
}
