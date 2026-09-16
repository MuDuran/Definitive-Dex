import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";
import { TypeBadge } from "@/components/TypeBadge";
import { StatBlock } from "@/components/detail/StatBlock";
import { AbilityList } from "@/components/detail/AbilityList";
import { HeaderDetails } from "@/components/detail/HeaderDetails";
import { ExclusivityBanner } from "@/components/detail/ExclusivityBanner";
import { BattleFormsSection } from "@/components/detail/BattleFormsSection";
import { EvolutionChainView } from "@/components/detail/EvolutionChainView";
import { FlavorText } from "@/components/detail/FlavorText";
import { MoveTable } from "@/components/detail/MoveTable";
import { nationalEntry, dexNumberForGame, dexMembershipsForGame } from "@/lib/dex";
import { GEN_MAX_SPECIES } from "@/lib/gen-mechanics";
import { existsInGame } from "@/lib/availability";
import { statsForGen, abilitiesForGen } from "@/lib/gen-data";
import { pokemonTypesForGen } from "@/lib/history";
import { spriteForGame } from "@/lib/sprites";
import { effectiveness, typesForGen } from "@/lib/type-chart";
import { gameHasAbilities, gameQuery } from "@/lib/games";
import { formData, formLabel, formRegistryRow, formSpriteForGame, formsForGame, resolveForm, battleFormsForGame, battleOnlyFormsForGame, speciesStatsOverrideForGame } from "@/lib/forms";
import { RecordArtwork } from "@/components/design-preview/RecordArtwork";

export async function generateMetadata({ params }: PreviewPageProps & { params: Promise<{ locale: string; id: string }> }) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("recordTitle"), robots: { index: false, follow: false } };
}

const MAX_ID = Math.max(...Object.values(GEN_MAX_SPECIES));
const nameOf = (name: string) => name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default async function PreviewPokemonPage({ params, searchParams }: PreviewPageProps & { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const query = await searchParams;
  const parsed = Number(id);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_ID) notFound();
  const entry = nationalEntry(parsed);
  if (!entry) notFound();
  const { game, dex } = previewContext(query);
  const rawForm = Array.isArray(query.form) ? query.form[0] : query.form;
  const resolved = resolveForm(parsed, game, rawForm, dex);
  if (!resolved) notFound();
  const isForm = resolved.slug !== "base";
  const data = isForm ? formData(resolved.slug, game) : null;
  const t = await getTranslations();
  const back = `/design-preview?game=${game.id}&dex=${dex}`;
  if (!existsInGame(parsed, game) || !resolved.available) {
    return <PreviewShell game={game} dex={dex} activeFormSlug={resolved.slug}><div className="rounded-2xl border border-line bg-surface p-10 text-center"><h1 className="text-2xl font-semibold">{nameOf(entry.name)}</h1><p className="mt-3 text-ink-muted">{t("detail.notInGame", { name: nameOf(entry.name), game: t(`games.${game.id}`) })}</p><Link className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-white" href={back}>← {t("detail.backToDex")}</Link></div></PreviewShell>;
  }
  const types = data?.types ?? pokemonTypesForGen(parsed, game.gen, entry.types);
  const sprite = (isForm ? formSpriteForGame(resolved.slug, game) : null) ?? spriteForGame(parsed, game);
  const artworkId = isForm ? (formRegistryRow(resolved.slug)?.pokemonId ?? parsed) : parsed;
  const artwork = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${artworkId}.png`;
  const displayName = data ? t("detail.nameWithForm", { name: nameOf(entry.name), form: formLabel(resolved.slug, locale === "pt" ? "pt" : "en", game.id) }) : nameOf(entry.name);
  const gameNumber = dexNumberForGame(game, parsed)?.entryNumber;
  const stats = data?.stats ?? speciesStatsOverrideForGame(parsed, game) ?? (game.gen === 1 ? statsForGen(parsed, 1) : statsForGen(parsed, game.gen));
  const abilities = data?.abilities ?? abilitiesForGen(parsed, game.gen);
  const battle = battleFormsForGame(parsed, game, resolved.slug);
  const weak = typesForGen(game.gen).map((type) => ({ type, multiplier: types.reduce((m, defender) => m * effectiveness(type, defender, game.gen), 1) })).filter((item) => item.multiplier !== 1).sort((a, b) => b.multiplier - a.multiplier);
  const r = await getTranslations("preview.record");
  return <PreviewShell game={game} dex={dex} activeFormSlug={resolved.slug}>
    <Link href={back} className="mb-5 inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-guide-shell">← {t("detail.backToDex")}</Link>
    <nav aria-label={r("sections")} className="sticky top-2 z-10 mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-2 shadow-sm">
      {[["overview", r("overview")], ["evolution", t("detail.evolutionTitle")], ["forms", r("forms")], ["moves", r("moves")]].map(([anchor, label]) => <a key={anchor} href={`#${anchor}`} className="min-h-11 shrink-0 rounded-lg px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-sunken">{label}</a>)}
    </nav>
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,.75fr)]">
       <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8"><div className="flex items-center gap-3 text-xs font-mono text-ink-muted"><span>{gameNumber !== undefined ? `#${String(gameNumber).padStart(3, "0")}` : r("nationalNumberShort", { number: String(parsed).padStart(3, "0") })}</span><span>·</span><span>{t(`games.${game.id}`)}</span></div><div className="mt-5 grid items-center gap-6 sm:grid-cols-[220px_1fr]"><div className="screen flex h-56 items-center justify-center rounded-2xl"><RecordArtwork artwork={artwork} sprite={sprite} alt={displayName} unavailableText={r("artworkUnavailable")} /></div><div><h1 className="text-4xl font-black tracking-tight sm:text-5xl">{displayName}</h1><div className="mt-4 flex flex-wrap gap-2">{types.map((type) => <TypeBadge key={type} type={type} variant="solid" />)}</div><p className="mt-5 text-sm leading-6 text-ink-muted">{t(`home.gen.${game.gen}`)} · {t(`home.region.${game.region}`)}</p><HeaderDetails nationalId={parsed} formSlug={resolved.slug} /></div></div></div>
      <div className="rounded-2xl border border-line bg-surface p-6"><h2 className="text-lg font-semibold">{r("coreStats")}</h2>{stats && <StatBlock stats={stats} gen={game.gen} />}<div className="mt-5 border-t border-line pt-5"><h3 className="text-sm font-semibold text-ink-muted">{r("weaknesses")}</h3><div className="mt-3 flex flex-wrap gap-2">{weak.length ? weak.map(({ type, multiplier }) => <span key={type} className="inline-flex items-center gap-1 rounded-lg bg-sunken px-2 py-1 text-xs font-semibold"><TypeBadge type={type} /> {multiplier}×</span>) : <span className="text-sm text-ink-muted">{r("noWeaknesses")}</span>}</div></div></div>
    </section>
    <ExclusivityBanner nationalId={parsed} game={game} formSlug={resolved.slug} displayName={displayName} locale={locale === "pt" ? "pt" : "en"} />
    <section id="overview" className="scroll-mt-24 mt-5 grid gap-5 lg:grid-cols-2"><div className="rounded-2xl border border-line bg-surface p-6"><h2 className="text-xl font-semibold">{r("overview")}</h2><p className="mt-3 text-sm leading-6 text-ink-muted">{r("overviewText")}</p><div className="mt-5 grid grid-cols-2 gap-3 text-sm"><div className="rounded-lg bg-sunken p-3"><span className="block text-xs text-ink-muted">{r("nationalNumber")}</span><strong>#{String(parsed).padStart(3, "0")}</strong></div><div className="rounded-lg bg-sunken p-3"><span className="block text-xs text-ink-muted">{r("dexRecords")}</span><strong>{dexMembershipsForGame(game, parsed).length}</strong></div></div></div>{gameHasAbilities(game) && abilities && abilities.length > 0 && <AbilityList abilities={abilities} />}</section>
    <div id="evolution" className="scroll-mt-24"><EvolutionChainView nationalId={parsed} game={game} activeFormSlug={resolved.slug} detailBasePath="/design-preview/pokemon" dex={dex} artwork="official" /><FlavorText nationalId={parsed} game={game} /></div>
    <section id="forms" className="scroll-mt-24">{formsForGame(parsed, game).length > 1 && <div className="rounded-2xl border border-line bg-surface p-6"><h2 className="text-xl font-semibold">{r("forms")}</h2><div className="mt-4 flex flex-wrap gap-2">{formsForGame(parsed, game).map((slug) => <Link key={slug} href={`/design-preview/pokemon/${parsed}${gameQuery(game, dex)}${slug === "base" ? "&form=base" : `&form=${slug}`}`} className={`flex min-h-11 items-center rounded-lg border px-3 py-2 text-sm ${slug === resolved.slug ? "border-guide-shell bg-guide-shell text-white" : "border-line text-ink-muted"}`}>{slug === "base" ? t("detail.baseFormLabel") : formLabel(slug, locale === "pt" ? "pt" : "en", game.id)}</Link>)}</div></div>}<BattleFormsSection megas={battle.megas} gigantamax={battle.gigantamax} battleOnly={battleOnlyFormsForGame(parsed, game)} gameId={game.id} hasAbilities={gameHasAbilities(game)} locale={locale === "pt" ? "pt" : "en"} /></section>
    <section id="moves" className="scroll-mt-24"><MoveTable nationalId={parsed} game={game} activeFormSlug={resolved.slug} /></section>
  </PreviewShell>;
}
