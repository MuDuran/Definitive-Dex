import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/routing";
import type { PokedexId } from "@/lib/dex";
import { pokemonTypesForGen } from "@/lib/history";
import { primaryFormForDexInGame, primaryFormForGame, formData, formLabel, formSpriteForGame, formRegistryRow } from "@/lib/forms";
import { exclusivityForGame } from "@/lib/exclusives";
import { getGame } from "@/lib/games";
import { FieldGuide } from "@/components/design-preview/FieldGuide";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { GameBadge } from "@/components/design-preview/GameBadge";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";
import { TradeRequirements, type TradeEntry } from "@/components/design-preview/GameHub";
import { NATIONAL } from "@/lib/dex";
import { AllSpeciesCatalog } from "@/components/design-preview/AllSpeciesCatalog";
import { canonicalDexUrl, entriesForDexView, GAME_DEX_VIEWS, resolveDexView, supportsDexView, type DexView } from "@/lib/dex-views";
import { redirect } from "next/navigation";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("dexTitle") };
}

// Review round 3, item 2 (decision 1: official artwork EVERYWHERE): every
// card -- base or non-base form -- leads with official artwork, resolved
// server-side (never importing @/lib/forms or @/lib/exclusives into a
// client component, per the bundle-size boundary) so the client-side
// <Artwork> fallback chain in FieldGuide.tsx only ever swaps between two
// already-resolved URLs on an onError.
//
// D7 (verify-capabilities.mjs's re-pointed structural check): factored out
// of the page body as its own named function -- mirrors the old gen page's
// buildFormInfo -- so the gate can extract this function's body and assert
// it derives `formSlug` from a real primaryFormForDexInGame(...) call, with
// no hardcoded battle-form slug literal anywhere inside it.
function buildEntries(dex: PokedexId, game: import("@/lib/games").Game, locale: string, view: DexView = "regional") {
  return entriesForDexView(game, view, dex)
    .map((entry) => {
      const formSlug = (view === "regional" ? primaryFormForDexInGame(entry.id, dex, game) : primaryFormForGame(entry.id, game)) ?? "base";
      const form = formSlug !== "base" ? formData(formSlug, game) : null;
      const officialId = form ? (formRegistryRow(formSlug)?.pokemonId ?? entry.id) : entry.id;
      const spriteFallback = form ? formSpriteForGame(formSlug, game) : null;
      // D5a: species-level exclusivity status for THIS entry's own primary
      // form (per-entry, not species-wide) -- same resolution the record
      // page's ExclusivityBanner performs, reused here so the grid card can
      // show the same chip. Legends games carry no exclusives family, so
      // this is always undefined there (FieldGuide hides the availability
      // filter when nothing in the dex carries a status).
      const exclusivity = exclusivityForGame(entry.id, game, formSlug)?.status;
      return {
        ...entry,
        formSlug,
        label: form ? formLabel(formSlug, locale === "pt" ? "pt" : "en", game.id) : "",
        types: form?.types ?? pokemonTypesForGen(entry.id, game.gen, entry.types),
        artwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${officialId}.png`,
        spriteFallback,
        exclusivity
      };
    })
    .sort((a, b) => a.entryNumber - b.entryNumber);
}

export default async function PokedexPage({ params, searchParams }: PreviewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;
  const hasGameContext = query.game !== undefined;
  if (!hasGameContext) {
    const hasViewWithoutGame = query.view !== undefined || query.dex !== undefined;
    const t = await getTranslations("dex");
    return <PreviewShell><AllSpeciesCatalog entries={NATIONAL} notice={hasViewWithoutGame ? t("viewRequiresGame") : undefined} /></PreviewShell>;
  }
  const gameId = typeof query.game === "string" ? query.game : undefined;
  if (Array.isArray(query.game)) {
    const t = await getTranslations("dex");
    return <PreviewShell><p role="alert" className="rounded-xl border border-line bg-surface p-6">{t("invalidGame")}</p></PreviewShell>;
  }
  const game = getGame(gameId);
  if (!game) {
    const t = await getTranslations("dex");
    return <PreviewShell><p role="alert" className="rounded-xl border border-line bg-surface p-6">{t("invalidGame")}</p></PreviewShell>;
  }
  const { dex: resolvedDex } = previewContext(query);
  const dex = game.pokedexes.includes(resolvedDex) ? resolvedDex : game.pokedexes[0];
  const resolution = resolveDexView(game, query.view, query.dex);
  if (resolution.conflict || resolution.invalidDex) {
    const correction = resolution.conflict ? "view-dex" : "dex";
    redirect(canonicalDexUrl(locale, {
      ...query,
      correction,
      ...(resolution.invalidDex ? { correctionDex: Array.isArray(query.dex) ? query.dex.join(", ") : query.dex ?? "" } : {}),
    }, true));
  }
  const { view } = resolution;
  const correction = typeof query.correction === "string" ? query.correction : undefined;
  const contract = GAME_DEX_VIEWS[game.id];
  const oldOrderView = contract.national.status === "present" && contract.national.kind === "old-order";
  const t = await getTranslations();
  const viewNoticeKey = resolution.warning === "unsupported-national"
    ? contract.national.status === "absent" ? "nationalAbsent" : "nationalUnverified"
    : resolution.warning === "unsupported-compatible" ? "compatibleUnverified"
      : resolution.warning === "invalid-view" ? "invalidView" : undefined;
  const entries = buildEntries(dex, game, locale, view);
  const tradeEntries: TradeEntry[] = view === "regional" ? entries.flatMap((entry) => {
    const status = exclusivityForGame(entry.id, game, entry.formSlug);
    if (status?.status !== "trade-only") return [];
    return [{ ...entry, obtainableIn: status.obtainableIn.map((id) => t(`games.${id}`)) }];
  }) : [];
  return (
    <PreviewShell game={game} dex={dex} view={view}>
      <div className="mb-6 rounded-2xl border border-line bg-surface p-3">
        {/* N1 (Opus review, U7 follow-up): the removed "Pokémon index / A
            world to discover." hero card was this page's only <h1> --
            without it, the page has no heading at all. A visually-hidden
            one restores a real heading without bringing back the hero
            card the user asked to remove. */}
        <h1 className="sr-only">{t("preview.guide.catalog")}</h1>
        <GameBadge game={game} dex={dex} view={view} />
      </div>
      <nav aria-label={t("dex.viewsLabel")} className="mb-5 flex flex-wrap gap-2">
        <Link href={`/pokedex?game=${game.id}&dex=${dex}`} aria-current={view === "regional" ? "page" : undefined} className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold ${view === "regional" ? "border-guide-shell bg-guide-shell text-white" : "border-line bg-surface text-ink"}`}>{t("dex.viewRegional")}</Link>
        {supportsDexView(game, "national") && <Link href={`/pokedex?game=${game.id}&view=national`} aria-current={view === "national" ? "page" : undefined} className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold ${view === "national" ? "border-guide-shell bg-guide-shell text-white" : "border-line bg-surface text-ink"}`}>{oldOrderView ? t("dex.viewOldOrder") : t("dex.viewNational")}</Link>}
        {supportsDexView(game, "compatible") && <Link href={`/pokedex?game=${game.id}&view=compatible`} aria-current={view === "compatible" ? "page" : undefined} className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold ${view === "compatible" ? "border-guide-shell bg-guide-shell text-white" : "border-line bg-surface text-ink"}`}>{t("dex.viewCompatible")}</Link>}
      </nav>
      {correction === "view-dex" && <p className="mb-5 rounded-lg border border-line bg-surface p-3 text-sm text-ink-muted" role="status">{t("dex.viewOverridesDex")}</p>}
      {correction === "dex" && <p className="mb-5 rounded-lg border border-line bg-surface p-3 text-sm text-ink-muted" role="status">{t("dex.invalidDexShown", { dex: typeof query.correctionDex === "string" ? query.correctionDex : "" })}</p>}
      {viewNoticeKey && <p className="mb-5 rounded-lg border border-line bg-surface p-3 text-sm text-ink-muted" role="status">{t(`dex.${viewNoticeKey}`)} {t("dex.regionalShownInstead")}</p>}
      {resolution.invalidDex && view === "regional" && <p className="mb-5 rounded-lg border border-line bg-surface p-3 text-sm text-ink-muted" role="status">{t("dex.invalidDexShown", { dex: Array.isArray(query.dex) ? query.dex.join(", ") : query.dex ?? "" })}</p>}
      {game.pokedexes.length > 1 && view === "regional" && (
        <nav aria-label={t("dex.dexTabsLabel")} className="mb-6 flex flex-wrap gap-2">
          {game.pokedexes.map((id) => (
            <Link
              key={id}
              href={`/pokedex?game=${game.id}&dex=${id}`}
              aria-current={id === dex ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${id === dex ? "border-guide-shell bg-guide-shell text-white" : "border-line bg-surface text-ink"}`}
            >
              {t(`dex.names.${id}`)}
            </Link>
          ))}
        </nav>
      )}
      <FieldGuide
        key={`${game.id}-${dex}-${view}`}
        entries={entries}
        gameId={game.id}
        dex={dex}
        view={view}
        oldOrderView={oldOrderView}
        gameName={t(`games.${game.id}`)}
        region={t(`home.region.${game.region}`)}
        // The key is required: this element is created here in the server
        // component and crosses into FieldGuide (a client component) as a
        // prop, not as JSX children -- without a stable key, React's dev
        // mode warns "Each child in a list should have a unique key prop"
        // once it resolves on the client.
        beforeGrid={tradeEntries.length > 0 && <TradeRequirements key="trade-requirements" game={game} dex={dex} entries={tradeEntries} />}
      />
    </PreviewShell>
  );
}
