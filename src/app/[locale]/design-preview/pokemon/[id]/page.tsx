import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import {
  previewContext,
  type PreviewPageProps,
} from "@/components/design-preview/context";
import { TypeBadge } from "@/components/TypeBadge";
import { StatBlock } from "@/components/detail/StatBlock";
import { AbilityList } from "@/components/detail/AbilityList";
import { HeaderDetails } from "@/components/detail/HeaderDetails";
import { ExclusivityBanner } from "@/components/detail/ExclusivityBanner";
import { BattleFormsSection } from "@/components/detail/BattleFormsSection";
import { EvolutionChainView } from "@/components/detail/EvolutionChainView";
import { FlavorText } from "@/components/detail/FlavorText";
import { MoveTable } from "@/components/detail/MoveTable";
import {
  nationalEntry,
  dexNumberForGame,
  dexMembershipsForGame,
  highlightedDexMembershipsForGame,
} from "@/lib/dex";
import { GEN_MAX_SPECIES } from "@/lib/gen-mechanics";
import { existsInGame } from "@/lib/availability";
import { statsForGen, abilitiesForGen } from "@/lib/gen-data";
import { pokemonTypesForGen } from "@/lib/history";
import { spriteForGame } from "@/lib/sprites";
import { effectiveness, typesForGen } from "@/lib/type-chart";
import { gameHasAbilities, gameQuery } from "@/lib/games";
import {
  formData,
  formLabel,
  formRegistryRow,
  formSpriteForGame,
  formsForGame,
  resolveForm,
  battleFormsForGame,
  battleOnlyFormsForGame,
  speciesStatsOverrideForGame,
  dlcTagForForm,
} from "@/lib/forms";
import { RecordArtwork } from "@/components/design-preview/RecordArtwork";

export async function generateMetadata({
  params,
}: PreviewPageProps & { params: Promise<{ locale: string; id: string }> }) {
  setRequestLocale((await params).locale);
  const t = await getTranslations("preview.meta");
  return { title: t("recordTitle"), robots: { index: false, follow: false } };
}

const MAX_ID = Math.max(...Object.values(GEN_MAX_SPECIES));
const nameOf = (name: string) =>
  name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default async function PreviewPokemonPage({
  params,
  searchParams,
}: PreviewPageProps & { params: Promise<{ locale: string; id: string }> }) {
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
  if (!existsInGame(parsed, game)) {
    return (
      <PreviewShell game={game} dex={dex} activeFormSlug={resolved.slug}>
        <div className="rounded-2xl border border-line bg-surface p-10 text-center">
          <h1 className="text-2xl font-semibold">{nameOf(entry.name)}</h1>
          <p className="mt-3 text-ink-muted">
            {t("detail.notInGame", {
              name: nameOf(entry.name),
              game: t(`games.${game.id}`),
            })}
          </p>
          <Link
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-white"
            href={back}
          >
            ← {t("detail.backToDex")}
          </Link>
        </div>
      </PreviewShell>
    );
  }
  if (!resolved.available) {
    const form =
      resolved.slug === "base"
        ? t("detail.baseFormLabel")
        : formLabel(resolved.slug, locale === "pt" ? "pt" : "en", game.id);
    return (
      <PreviewShell game={game} dex={dex} activeFormSlug={resolved.slug}>
        <div className="rounded-2xl border border-line bg-surface p-10 text-center">
          <h1 className="text-2xl font-semibold">{nameOf(entry.name)}</h1>
          <p className="mt-3 text-ink-muted">
            {t("detail.formNotInGame", { form, game: t(`games.${game.id}`) })}
          </p>
          <Link
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-white"
            href={back}
          >
            ← {t("detail.backToDex")}
          </Link>
        </div>
      </PreviewShell>
    );
  }
  const types =
    data?.types ?? pokemonTypesForGen(parsed, game.gen, entry.types);
  const sprite =
    (isForm ? formSpriteForGame(resolved.slug, game) : null) ??
    spriteForGame(parsed, game);
  const artworkId = isForm
    ? (formRegistryRow(resolved.slug)?.pokemonId ?? parsed)
    : parsed;
  const artwork = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${artworkId}.png`;
  const displayName = data
    ? t("detail.nameWithForm", {
        name: nameOf(entry.name),
        form: formLabel(resolved.slug, locale === "pt" ? "pt" : "en", game.id),
      })
    : nameOf(entry.name);
  const gameNumber = dexNumberForGame(game, parsed)?.entryNumber;
  const stats =
    data?.stats ??
    speciesStatsOverrideForGame(parsed, game) ??
    (game.gen === 1 ? statsForGen(parsed, 1) : statsForGen(parsed, game.gen));
  const abilities = data?.abilities ?? abilitiesForGen(parsed, game.gen);
  const battle = battleFormsForGame(parsed, game, resolved.slug);
  const matchups = typesForGen(game.gen).map((type) => ({
    type,
    multiplier: types.reduce(
      (m, defender) => m * effectiveness(type, defender, game.gen),
      1,
    ),
  }));
  const weaknesses = matchups
    .filter((item) => item.multiplier > 1)
    .sort((a, b) => b.multiplier - a.multiplier);
  const resistances = matchups
    .filter((item) => item.multiplier > 0 && item.multiplier < 1)
    .sort((a, b) => a.multiplier - b.multiplier);
  const immunities = matchups.filter((item) => item.multiplier === 0);
  const availableForms = formsForGame(parsed, game);
  const battleOnly = battleOnlyFormsForGame(parsed, game);
  const hasFormsSection =
    availableForms.length >= 2 ||
    battle.megas.length > 0 ||
    battle.gigantamax.length > 0 ||
    battleOnly.length > 0;
  const memberships = dexMembershipsForGame(game, parsed);
  const highlighted = new Set(
    highlightedDexMembershipsForGame(game, parsed, query.dex).map(
      (item) => item.pokedex,
    ),
  );
  const r = await getTranslations("preview.record");
  return (
    <PreviewShell game={game} dex={dex} activeFormSlug={resolved.slug}>
      <Link
        href={back}
        className="mb-5 inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-guide-shell"
      >
        ← {t("detail.backToDex")}
      </Link>
      <nav
        aria-label={r("sections")}
        className="sticky top-2 z-10 mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-2 shadow-sm"
      >
        {[
          ["overview", r("overview")],
          ["evolution", t("detail.evolutionTitle")],
          ...(hasFormsSection ? [["forms", r("forms")]] : []),
          ["moves", r("moves")],
        ].map(([anchor, label]) => (
          <a
            key={anchor}
            href={`#${anchor}`}
            className="min-h-11 shrink-0 rounded-lg px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-sunken"
          >
            {label}
          </a>
        ))}
      </nav>
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,.75fr)]">
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <div className="flex items-center gap-3 text-xs font-mono text-ink-muted">
            <span>
              {gameNumber !== undefined
                ? `#${String(gameNumber).padStart(3, "0")}`
                : r("nationalNumberShort", {
                    number: String(parsed).padStart(3, "0"),
                  })}
            </span>
            <span>·</span>
            <span>{t(`games.${game.id}`)}</span>
          </div>
          <div className="mt-5 grid min-w-0 items-center gap-6 sm:grid-cols-[220px_minmax(0,1fr)]">
            <div className="screen flex h-56 items-center justify-center rounded-2xl">
              <RecordArtwork
                artwork={artwork}
                sprite={sprite}
                alt={displayName}
                unavailableText={r("artworkUnavailable")}
              />
            </div>
            <div className="min-w-0">
              <h1 className="break-words text-4xl font-black tracking-tight sm:text-5xl">
                {displayName}
              </h1>
              <div className="mt-4 flex flex-wrap gap-2">
                {types.map((type) => (
                  <TypeBadge key={type} type={type} variant="solid" />
                ))}
              </div>
              <p className="mt-5 text-sm leading-6 text-ink-muted">
                {t(`home.gen.${game.gen}`)} · {t(`home.region.${game.region}`)}
              </p>
              <HeaderDetails nationalId={parsed} formSlug={resolved.slug} />
            </div>
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-6">
          <h2 className="text-lg font-semibold">{r("coreStats")}</h2>
          {stats && <StatBlock stats={stats} gen={game.gen} compact />}
          <div className="mt-5 border-t border-line pt-5">
            <h3 className="text-sm font-semibold text-ink-muted">
              {r("weaknesses")}
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {weaknesses.length ? (
                weaknesses.map(({ type, multiplier }) => (
                  <span
                    key={type}
                    className="inline-flex items-center gap-1 rounded-lg bg-sunken px-2 py-1 text-xs font-semibold"
                  >
                    <TypeBadge type={type} /> {multiplier}×
                  </span>
                ))
              ) : (
                <span className="text-sm text-ink-muted">
                  {r("noWeaknesses")}
                </span>
              )}
            </div>
            <h3 className="mt-5 text-sm font-semibold text-ink-muted">
              {r("resistances")}
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {resistances.length ? (
                resistances.map(({ type, multiplier }) => (
                  <span
                    key={type}
                    className="inline-flex items-center gap-1 rounded-lg bg-sunken px-2 py-1 text-xs font-semibold"
                  >
                    <TypeBadge type={type} /> {multiplier}×
                  </span>
                ))
              ) : (
                <span className="text-sm text-ink-muted">
                  {r("noResistances")}
                </span>
              )}
            </div>
            <h3 className="mt-5 text-sm font-semibold text-ink-muted">
              {r("immunities")}
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {immunities.length ? (
                immunities.map(({ type }) => (
                  <span
                    key={type}
                    className="inline-flex items-center rounded-lg bg-sunken px-2 py-1 text-xs font-semibold"
                  >
                    <TypeBadge type={type} />
                  </span>
                ))
              ) : (
                <span className="text-sm text-ink-muted">
                  {r("noImmunities")}
                </span>
              )}
            </div>
            <p className="mt-4 text-xs text-ink-faint">{r("typeOnlyNote")}</p>
          </div>
        </div>
      </section>
      <ExclusivityBanner
        nationalId={parsed}
        game={game}
        formSlug={resolved.slug}
        displayName={displayName}
        locale={locale === "pt" ? "pt" : "en"}
      />
      <section
        id="overview"
        className="scroll-mt-24 mt-5 grid gap-5 lg:grid-cols-2"
      >
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-6">
          <h2 className="text-xl font-semibold">{r("overview")}</h2>
          {memberships.length === 0 && (
            <p className="mt-3 text-sm leading-6 text-ink-muted">
              {t("detail.notInGameDex", {
                name: nameOf(entry.name),
                game: t(`games.${game.id}`),
              })}
            </p>
          )}
          <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-lg bg-sunken p-3">
              <span className="block text-xs text-ink-muted">
                {r("nationalNumber")}
              </span>
              <strong>#{String(parsed).padStart(3, "0")}</strong>
            </div>
            {memberships.length > 0 && (
              <div className="rounded-lg bg-sunken p-3 sm:col-span-2">
                <span className="block text-xs text-ink-muted">
                  {t("detail.dexMemberships")}
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {memberships.map((membership) => (
                    <Link
                      key={membership.pokedex}
                      href={`/design-preview?game=${game.id}&dex=${membership.pokedex}`}
                      aria-current={
                        highlighted.has(membership.pokedex) ? "page" : undefined
                      }
                      className={`max-w-full rounded-full px-3 py-1 text-xs font-semibold ${highlighted.has(membership.pokedex) ? "bg-brand text-white" : "border border-line text-ink-muted"}`}
                    >
                      {t(`dex.names.${membership.pokedex}`)} #
                      {String(membership.entryNumber).padStart(3, "0")}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        {gameHasAbilities(game) && abilities && abilities.length > 0 && (
          <AbilityList abilities={abilities} />
        )}
        {game.id === "legends-za" && data?.abilities?.length === 0 && (
          <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-muted">
            {t("detail.zaNoAbilities")}
          </div>
        )}
        <FlavorText nationalId={parsed} game={game} />
      </section>
      <div id="evolution" className="scroll-mt-24">
        <EvolutionChainView
          nationalId={parsed}
          game={game}
          activeFormSlug={resolved.slug}
          detailBasePath="/design-preview/pokemon"
          dex={dex}
          artwork="official"
        />
      </div>
      {hasFormsSection && (
        <section id="forms" className="scroll-mt-24">
          {availableForms.length >= 2 && (
            <div className="min-w-0 rounded-2xl border border-line bg-surface p-6">
              <h2 className="text-xl font-semibold">{r("forms")}</h2>
              <div className="mt-4 flex min-w-0 flex-wrap gap-2">
                {availableForms.map((slug) => {
                  const dlc =
                    slug !== "base" ? dlcTagForForm(slug, game) : undefined;
                  return (
                    <Link
                      key={slug}
                      href={`/design-preview/pokemon/${parsed}${gameQuery(game, dex)}${slug === "base" ? "&form=base" : `&form=${slug}`}`}
                      className={`flex min-h-11 min-w-0 max-w-full flex-wrap items-center rounded-lg border px-3 py-2 text-sm ${slug === resolved.slug ? "border-guide-shell bg-guide-shell text-white" : "border-line text-ink-muted"}`}
                    >
                      {slug === "base"
                        ? t("detail.baseFormLabel")
                        : formLabel(
                            slug,
                            locale === "pt" ? "pt" : "en",
                            game.id,
                          )}
                      {dlc && (
                        <span className="ml-1 text-[10px] uppercase opacity-80">
                          ·{" "}
                          {t.has(`forms.dlcBadge.${dlc}`)
                            ? t(`forms.dlcBadge.${dlc}` as never)
                            : dlc}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
              {isForm && formRegistryRow(resolved.slug)?.visuallyIdentical && (
                <p className="mt-3 text-xs text-ink-faint">
                  {t("detail.visuallyIdenticalHint")}
                </p>
              )}
            </div>
          )}
          <BattleFormsSection
            megas={battle.megas}
            gigantamax={battle.gigantamax}
            battleOnly={battleOnly}
            gameId={game.id}
            hasAbilities={gameHasAbilities(game)}
            locale={locale === "pt" ? "pt" : "en"}
          />
        </section>
      )}
      <section id="moves" className="scroll-mt-24">
        <MoveTable
          nationalId={parsed}
          game={game}
          activeFormSlug={resolved.slug}
        />
      </section>
    </PreviewShell>
  );
}
