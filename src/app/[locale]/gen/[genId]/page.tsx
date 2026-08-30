import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { DexGrid } from "@/components/DexGrid";
import { TmList } from "@/components/gen/TmList";
import { movesForGen } from "@/lib/moves";
import { typesForGen } from "@/lib/type-chart";
import {
  GENERATIONS,
  getGame,
  getDefaultGame,
  type Generation
} from "@/lib/games";
import type { PokedexId } from "@/lib/dex";

// The regional-dex heading still keys off the existing home.region.*
// messages (kanto/johto/hoenn), which predate the pokedex/region split.
// Map each pokédex to the message key that already exists for it.
const POKEDEX_REGION_KEY: Record<PokedexId, "kanto" | "johto" | "hoenn" | "sinnoh"> = {
  kanto: "kanto",
  "original-johto": "johto",
  hoenn: "hoenn",
  "original-sinnoh": "sinnoh",
  "extended-sinnoh": "sinnoh",
  "updated-johto": "johto"
};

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
  const rawGame = search.game;
  const gameParam = Array.isArray(rawGame) ? rawGame[0] : rawGame;
  const game = getGame(gameParam) ?? getDefaultGame(gen);
  const activeGame = game.gen === gen ? game : getDefaultGame(gen);

  const t = await getTranslations();

  const moveCount = movesForGen(gen).length;
  const typeCount = typesForGen(gen).length;

  const sections = [
    {
      title: t("nav.moves"),
      body: t("genPage.movesDesc", {
        count: moveCount,
        gen,
        game: t(`games.${activeGame.id}`)
      }),
      href: `/gen/${gen}/moves?game=${activeGame.id}`
    },
    {
      title: t("nav.typeChart"),
      body: t("genPage.typeChartDesc", { count: typeCount, gen }),
      href: `/gen/${gen}/type-chart?game=${activeGame.id}`
    }
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <p className="text-sm font-medium uppercase tracking-widest text-brand">
          {t(`home.gen.${gen}`)}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">
          {t(`home.region.${POKEDEX_REGION_KEY[activeGame.pokedexes[0]]}`)} Pokédex
        </h1>
        <p className="mt-3 text-ink-muted">
          {t("dex.gameSelected")}{" "}
          <strong className="text-ink">{t(`games.${activeGame.id}`)}</strong>
        </p>
      </div>

      <DexGrid gen={gen} pokedex={activeGame.pokedexes[0]} game={activeGame} />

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
