import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { TypeChart } from "@/components/gen/TypeChart";
import { typesForGen } from "@/lib/type-chart";
import { GENERATIONS, getGame, getDefaultGame, type Generation } from "@/lib/games";

// Type chart subpage: the full attacker x defender effectiveness table for
// a generation, backed by the committed per-gen chart in
// lib/type-chart.ts. No client state needed -- the table itself is a
// server component.
export default async function TypeChartPage(
  props: PageProps<"/[locale]/gen/[genId]/type-chart">
) {
  const { locale, genId } = await props.params;
  const parsedGen = Number(genId);
  if (!(GENERATIONS as readonly number[]).includes(parsedGen)) {
    notFound();
  }
  const gen = parsedGen as Generation;
  setRequestLocale(locale);

  const search = await props.searchParams;
  const rawGame = search.game;
  const gameParam = Array.isArray(rawGame) ? rawGame[0] : rawGame;
  const game = getGame(gameParam) ?? getDefaultGame(gen);
  const activeGame = game.gen === gen ? game : getDefaultGame(gen);

  const t = await getTranslations();
  const typeCount = typesForGen(gen as 1 | 2 | 3).length;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14">
      <Link
        href={`/gen/${gen}?game=${activeGame.id}`}
        className="inline-flex rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-accent hover:text-accent-deep"
      >
        ← {t("detail.backToDex")}
      </Link>

      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          {t("typeChart.title")}
        </h1>
        <p className="mt-2 text-ink-muted">
          {t("typeChart.note", { gen, count: typeCount })}
        </p>
      </div>

      <TypeChart gen={gen} />
    </div>
  );
}
