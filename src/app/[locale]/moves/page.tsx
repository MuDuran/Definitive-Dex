import { setRequestLocale, getTranslations } from "next-intl/server";
import { MoveCatalog } from "@/components/gen/MoveCatalog";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { GameBadge } from "@/components/design-preview/GameBadge";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";
// server-only: never import this module from a client component (see its
// own header comment) -- this page and moveDescriptionsForGame's other
// three callers (tms/page.tsx, pokemon/[id]/page.tsx, moves/[move]/page.tsx)
// are the sole Part B consumers.
import { moveDescriptionsForGame } from "@/lib/descriptions";
import { tooltipTextMap } from "@/lib/tooltip-text";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("movesTitle") };
}

// D5-d: reuses the production per-generation move catalogue (the same
// component /gen/[genId]/moves renders) inside the preview shell -- no
// base-path prop needed here since MoveCatalog links nowhere (it's a
// self-contained filter/table), unlike EvolutionChainView. Review item 7:
// the header panel above it matches the eyebrow/title/subtitle pattern
// every other section (GameCatalog/GameHub/MachineCatalog/WeaknessGuide)
// uses -- MoveCatalog itself is left untouched (production component, own
// control sizing; see docs/UI-DRAFT.md's disclosed U2 item).
export default async function PreviewMovesPage({ params, searchParams }: PreviewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { game, dex } = previewContext(await searchParams);
  const t = await getTranslations();
  const tGames = await getTranslations("games");
  const p = await getTranslations("preview.moves");
  const descriptions = tooltipTextMap(moveDescriptionsForGame(game), game, locale, (id) => tGames(id));
  return <PreviewShell game={game} dex={dex}>
    <div className="mb-6 flex flex-col gap-5 rounded-2xl border border-line bg-surface p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{p("eyebrow")}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{p("title")}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{p("subtitle", { game: t(`games.${game.id}`) })}</p>
      </div>
      <GameBadge game={game} dex={dex} align="end" />
    </div>
    <MoveCatalog key={game.id} game={game} dex={dex} descriptions={descriptions} />
  </PreviewShell>;
}
