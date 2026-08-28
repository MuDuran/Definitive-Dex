import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { DexGrid } from "@/components/DexGrid";
import { TmList } from "@/components/gen/TmList";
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
const POKEDEX_REGION_KEY: Record<PokedexId, "kanto" | "johto" | "hoenn"> = {
  kanto: "kanto",
  "original-johto": "johto",
  hoenn: "hoenn"
};

// Regional dex page. The Pokédex grid is live; TM/HM tables, moves and
// the type chart land in the following milestones.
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

  const sections = [
    { title: t("nav.moves"), body: t("common.comingSoon") },
    { title: t("nav.typeChart"), body: t("common.comingSoon") }
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <p className="text-sm font-medium uppercase tracking-widest text-brand">
          {t(`home.gen.${gen}`)}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">
          {t(`home.region.${POKEDEX_REGION_KEY[activeGame.pokedex]}`)} Pokédex
        </h1>
        <p className="mt-3 text-ink-muted">
          {t("dex.gameSelected")}{" "}
          <strong className="text-ink">{t(`games.${activeGame.id}`)}</strong>
        </p>
      </div>

      <div className="mt-4 rounded-xl border border-line bg-accent-soft p-4 text-sm text-ink-muted">
        {t("dex.comingSoon")}
      </div>

      <DexGrid gen={gen} pokedex={activeGame.pokedex} game={activeGame} />

      <TmList game={activeGame} />

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {sections.map((s) => (
          <div
            key={s.title}
            className="rounded-2xl border border-dashed border-line-strong bg-surface p-6"
          >
            <h2 className="font-semibold text-ink">{s.title}</h2>
            <p className="mt-2 text-sm text-ink-faint">{s.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
