import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { MoveCatalog } from "@/components/gen/MoveCatalog";
import { movesForGame, zaMovesForGame } from "@/lib/moves";
import { GENERATIONS, resolveGame, gameQuery, type Generation } from "@/lib/games";

// Move catalog subpage: the full generation-accurate move list (search,
// type filter, damage-class filter, pagination), backed by the seeded
// per-gen data in lib/moves.ts. No API calls -- same static-data pattern
// as the TM/HM table on the parent gen page.
export default async function MovesPage(
  props: PageProps<"/[locale]/gen/[genId]/moves">
) {
  const { locale, genId } = await props.params;
  const parsedGen = Number(genId);
  if (!(GENERATIONS as readonly number[]).includes(parsedGen)) {
    notFound();
  }
  const gen = parsedGen as Generation;
  setRequestLocale(locale);

  const search = await props.searchParams;
  const activeGame = resolveGame(gen, search.game);

  const t = await getTranslations();
  const moveCount =
    activeGame.moveSchema === "real-time" ? zaMovesForGame(activeGame).length : movesForGame(activeGame).length;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14">
      <Link
        href={`/gen/${gen}${gameQuery(activeGame)}`}
        className="inline-flex rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-accent hover:text-accent-deep"
      >
        ← {t("detail.backToDex")}
      </Link>

      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          {t("movesPage.title")}
        </h1>
        <p className="mt-2 text-ink-muted">
          {t("movesPage.note", {
            gen,
            game: t(`games.${activeGame.id}`)
          })}
        </p>
        <span className="mt-3 inline-block rounded-full bg-sunken px-3 py-1 text-xs text-ink-muted">
          {t("movesPage.count", { count: moveCount })}
        </span>

        {activeGame.moveCaveat && (
          <div className="mt-3 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
            {t(`caveats.${activeGame.moveCaveat}`)}
          </div>
        )}
      </div>

      <MoveCatalog game={activeGame} />
    </div>
  );
}
