import { notFound } from "next/navigation";
import { permanentRedirect } from "@/i18n/routing";
import { GENERATIONS, resolveGame, type Generation } from "@/lib/games";
import { resolveDex } from "@/lib/dex";

// U2 D1: the old regional-dex page is retired -- this route now only
// resolves the legacy /gen/[genId] URL (?game=/?dex= included) onto its
// production replacement at /pokedex and permanently redirects there.
export default async function GenRedirect(
  props: PageProps<"/[locale]/gen/[genId]">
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
    href: { pathname: "/pokedex", query: { game: game.id, dex } },
    locale
  });
}
