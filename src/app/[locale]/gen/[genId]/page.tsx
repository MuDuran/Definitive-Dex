import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { DexGrid } from "@/components/DexGrid";
import { DexTabs } from "@/components/DexTabs";
import { TmList } from "@/components/gen/TmList";
import { movesForGame, zaMovesForGame } from "@/lib/moves";
import { typesForGen } from "@/lib/type-chart";
import { GENERATIONS, resolveGame, gameQuery, type Generation } from "@/lib/games";
import { POKEDEX_REGION_KEY, resolveDex } from "@/lib/dex";

// Regional dex page: the Pokédex grid, TM/HM table, and link cards to
// the moves catalog and type chart subpages.
export default async function GenPage(
  props: PageProps<"/[locale]/gen/[genId]">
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
  const activeDex = resolveDex(activeGame, search.dex);

  const t = await getTranslations();

  const moveCount =
    activeGame.moveSchema === "real-time" ? zaMovesForGame(activeGame).length : movesForGame(activeGame).length;
  const typeCount = typesForGen(gen).length;

  const sections = [
    {
      title: t("nav.moves"),
      body: t(activeGame.moveSchema === "real-time" ? "genPage.movesDescRealTime" : "genPage.movesDesc", {
        count: moveCount,
        gen,
        game: t(`games.${activeGame.id}`)
      }),
      href: `/gen/${gen}/moves${gameQuery(activeGame)}`
    },
    {
      title: t("nav.typeChart"),
      body: t("genPage.typeChartDesc", { count: typeCount, gen }),
      href: `/gen/${gen}/type-chart${gameQuery(activeGame)}`
    }
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <p className="text-sm font-medium uppercase tracking-widest text-brand">
          {t(`home.gen.${gen}`)}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">
          {activeGame.pokedexes.length > 1
            ? t("dex.headingNamed", { name: t(`dex.names.${activeDex}`) })
            : t("dex.headingRegion", {
                region: t(`home.region.${POKEDEX_REGION_KEY[activeDex]}`)
              })}
        </h1>
        <p className="mt-3 text-ink-muted">
          {t("dex.gameSelected")}{" "}
          <strong className="text-ink">{t(`games.${activeGame.id}`)}</strong>
        </p>
      </div>

      <DexTabs />

      {activeDex === "hisui" && (
        <p className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
          {t("caveats.hisuiDex")}
        </p>
      )}

      <DexGrid key={activeDex} gen={gen} pokedex={activeDex} game={activeGame} />

      <TmList game={activeGame} />

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {sections.map((s) => (
          <Link
            key={s.title}
            href={s.href}
            className="group rounded-2xl border border-line bg-surface p-6 shadow-sm transition-colors hover:border-line-strong"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-ink">{s.title}</h2>
              <span
                aria-hidden
                className="text-accent transition-transform group-hover:translate-x-1"
              >
                →
              </span>
            </div>
            <p className="mt-2 text-sm text-ink-faint">{s.body}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
