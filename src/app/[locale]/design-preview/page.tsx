import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { DEX_DATA } from "@/lib/dex";
import { pokemonTypesForGen } from "@/lib/history";
import { primaryFormForDexInGame, formData, formLabel, formSpriteForGame, formRegistryRow } from "@/lib/forms";
import { FieldGuide } from "@/components/design-preview/FieldGuide";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";
import { exclusivityForGame } from "@/lib/exclusives";
import { TradeRequirements, type TradeEntry } from "@/components/design-preview/GameHub";

export async function generateMetadata({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("dexTitle"), robots: { index: false, follow: false } };
}

export default async function DesignPreview({ params, searchParams }: PreviewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { game, dex } = previewContext(await searchParams);
  const t = await getTranslations();
  // Review round 3, item 2 (decision 1: official artwork EVERYWHERE): every
  // card -- base or non-base form -- now leads with official artwork,
  // resolved server-side (never importing @/lib/forms into a client
  // component, per the D6(ii) bundle-size boundary) so the client-side
  // <Artwork> fallback chain in FieldGuide.tsx only ever swaps between two
  // already-resolved URLs on an onError. Previously only base-form cards
  // got official artwork; non-base cards fell back straight to the game
  // sprite, so ~20 of 317 Sun/Alola cards (every non-base form in that
  // dex) never showed official artwork at all.
  const entries = DEX_DATA[dex].map((entry) => {
    const formSlug = primaryFormForDexInGame(entry.id, dex, game) ?? "base";
    const form = formSlug !== "base" ? formData(formSlug, game) : null;
    const officialId = form ? (formRegistryRow(formSlug)?.pokemonId ?? entry.id) : entry.id;
    const spriteFallback = form ? formSpriteForGame(formSlug, game) : null;
    return { ...entry, formSlug, label: form ? formLabel(formSlug, locale === "pt" ? "pt" : "en", game.id) : "", types: form?.types ?? pokemonTypesForGen(entry.id, game.gen, entry.types), artwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${officialId}.png`, spriteFallback };
  }).sort((a, b) => a.entryNumber - b.entryNumber);
  const tradeEntries: TradeEntry[] = entries.flatMap((entry) => { const status = exclusivityForGame(entry.id, game, entry.formSlug); if (status?.status !== "trade-only") return []; return [{ ...entry, obtainableIn: status.obtainableIn.map((id) => t(`games.${id}`)) }]; });
  return <PreviewShell game={game} dex={dex}>
    {game.pokedexes.length > 1 && <nav aria-label={t("dex.dexTabsLabel")} className="mb-6 flex flex-wrap gap-2">{game.pokedexes.map((id) => <Link key={id} href={`/design-preview?game=${game.id}&dex=${id}`} aria-current={id === dex ? "page" : undefined} className={`flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${id === dex ? "border-guide-shell bg-guide-shell text-white" : "border-line bg-surface text-ink"}`}>{t(`dex.names.${id}`)}</Link>)}</nav>}
    {tradeEntries.length > 0 && <TradeRequirements game={game} dex={dex} entries={tradeEntries} />}
    <FieldGuide key={`${game.id}-${dex}`} entries={entries} gameId={game.id} dex={dex} gameName={t(`games.${game.id}`)} region={t(`home.region.${game.region}`)} />
  </PreviewShell>;
}
