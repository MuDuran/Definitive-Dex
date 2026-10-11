import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { GameBadge } from "@/components/design-preview/GameBadge";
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
import { gameHasAbilities, gameQuery, getGamesByGen, getGame, GAMES, type Generation } from "@/lib/games";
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
// server-only: see moves/page.tsx's own comment on this import.
import { abilityDescriptionsForGame, moveDescriptionsForGame } from "@/lib/descriptions";
import { tooltipTextMap } from "@/lib/tooltip-text";
import { PokemonContextSelector } from "@/components/detail/PokemonContextSelector";
import type { DexView } from "@/lib/dex-views";
import { CatchMap } from "@/components/design-preview/CatchMap";
import { catchMapDataset, catchMapGames, isCatchMapGame } from "@/lib/catch-map";

type RecordPageProps = PreviewPageProps & {
  params: Promise<{ locale: string; id: string }>;
};

const MAX_ID = Math.max(...Object.values(GEN_MAX_SPECIES));
const nameOf = (name: string) =>
  name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const queryStringValue = (value: string | string[] | undefined) =>
  Array.isArray(value) ? (value.length === 1 ? value[0] : undefined) : value;

// D4 (Opus review fix): shared by generateMetadata and the page component --
// id validation, species/game/dex/form resolution happen exactly once, so
// the browser tab/history title and the rendered page can never disagree
// about which record this is. Returns a discriminated result instead of
// calling notFound() itself: generateMetadata runs as its own, separate
// rendering pass, and an invalid id/entry/form there should fall back to a
// generic title rather than throw -- only the PAGE BODY (below) actually
// calls notFound(), which is what correctly renders inside
// [locale]/not-found.tsx's shell.
type RecordResult =
  | {
      ok: true;
      unavailable: false;
      locale: string;
      parsed: number;
      entry: NonNullable<ReturnType<typeof nationalEntry>>;
      game: ReturnType<typeof previewContext>["game"];
      dex: ReturnType<typeof previewContext>["dex"];
      query: Record<string, string | string[] | undefined>;
      resolved: NonNullable<ReturnType<typeof resolveForm>>;
      isForm: boolean;
      data: ReturnType<typeof formData>;
      generationContext: boolean;
    }
  | { ok: true; unavailable: true; locale: string; parsed: number; entry: NonNullable<ReturnType<typeof nationalEntry>>; generation: Generation; rawForm?: string }
  | { ok: false; locale: string };

async function loadRecord(props: RecordPageProps): Promise<RecordResult> {
  const { locale, id } = await props.params;
  const query = await props.searchParams;
  const parsed = Number(id);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_ID) {
    return { ok: false, locale };
  }
  const entry = nationalEntry(parsed);
  if (!entry) return { ok: false, locale };
  const rawGame = queryStringValue(query.game);
  const rawGen = queryStringValue(query.gen);
  const rawForm = queryStringValue(query.form);
  const parsedGen = rawGen && /^[1-9]$/.test(rawGen) ? Number(rawGen) as Generation : 9;
  const generationContext = !rawGame || !getGame(rawGame);
  const game = generationContext
    ? getGamesByGen(parsedGen).find((candidate) => existsInGame(parsed, candidate))
    : getGame(rawGame);
  if (!game && generationContext) return { ok: true, unavailable: true, locale, parsed, entry, generation: parsedGen, rawForm };
  if (!game) return { ok: false, locale };
  const dex = previewContext({ game: game.id, dex: query.dex }).dex;
  const resolved = resolveForm(parsed, game, rawForm, dex);
  if (!resolved) return { ok: false, locale };
  const isForm = resolved.slug !== "base";
  const data = isForm ? formData(resolved.slug, game) : null;
  return { ok: true, unavailable: false, locale, parsed, entry, game, dex, query, resolved, isForm, data, generationContext };
}

export async function generateMetadata(props: RecordPageProps) {
  const result = await loadRecord(props);
  setRequestLocale(result.locale);
  if (!result.ok) return {};
  if (result.unavailable) return { title: nameOf(result.entry.name) };
  const { entry, game, resolved, data } = result;
  const t = await getTranslations("detail");
  const title = data
    ? t("nameWithForm", {
        name: nameOf(entry.name),
        form: formLabel(resolved.slug, result.locale === "pt" ? "pt" : "en", game.id),
      })
    : nameOf(entry.name);
  return { title };
}

export default async function PreviewPokemonPage(props: RecordPageProps) {
  const result = await loadRecord(props);
  if (!result.ok) notFound();
  const { locale, parsed, entry } = result;
  setRequestLocale(locale);
  const t = await getTranslations();
  if (result.unavailable) {
    const r = await getTranslations("preview.record");
    const games = await getTranslations("games");
    const types = pokemonTypesForGen(parsed, result.generation, entry.types);
    const stats = result.generation === 1 ? statsForGen(parsed, 1) : statsForGen(parsed, result.generation);
    return (
      <PreviewShell preserveQuery={`?gen=${result.generation}`}>
        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <PokemonContextSelector generation={result.generation} games={GAMES.map(({ id, gen }) => ({ id, gen, name: games(id) }))} contextLabel={t(`home.gen.${result.generation}`)} formQuery={result.rawForm} />
          <p className="text-sm font-semibold text-guide-shell">{t(`home.gen.${result.generation}`)}</p>
          <h1 className="mt-2 text-3xl font-black">{nameOf(entry.name)}</h1>
          <p role="status" className="mt-4 max-w-2xl text-sm leading-6 text-ink-muted">{r("generationUnavailable", { gen: result.generation })}</p>
          <p className="mt-5 font-mono text-xs text-ink-muted">{r("nationalNumberShort", { number: String(parsed).padStart(3, "0") })}</p>
          <div className="mt-4 flex flex-wrap gap-2">{types.map((type) => <TypeBadge key={type} type={type} variant="solid" />)}</div>
          <div className="mt-6 max-w-xl rounded-xl border border-line p-4">
            <h2 className="mb-3 font-semibold">{r("coreStats")}</h2>
            {stats && <StatBlock stats={stats} gen={result.generation} compact />}
          </div>
          <Link className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-white" href="/pokedex">← {t("detail.backToDex")}</Link>
        </section>
      </PreviewShell>
    );
  }
  const { game, dex, query, resolved, isForm, data, generationContext } = result;
  const rawView = queryStringValue(query.view);
  const selectedView: DexView | undefined = rawView === "national" || rawView === "compatible" || rawView === "regional" ? rawView : undefined;
  const viewQuery = selectedView === "national" || selectedView === "compatible" ? `&view=${selectedView}` : "";
  const back = generationContext ? "/pokedex" : `/pokedex?game=${game.id}${selectedView === "national" ? "" : `&dex=${dex}`}${viewQuery}`;
  if (!generationContext && !existsInGame(parsed, game)) {
    return (
      <PreviewShell game={game} dex={dex} view={selectedView === "national" || selectedView === "compatible" ? selectedView : "regional"} activeFormSlug={resolved.slug}>
        <PokemonContextSelector generation={game.gen} gameId={game.id} games={GAMES.map(({ id, gen }) => ({ id, gen, name: t(`games.${id}`) }))} contextLabel={t(`games.${game.id}`)} formQuery={queryStringValue(query.form)} />
        <div className="rounded-2xl border border-line bg-surface p-10 text-center">
          <h1 className="text-2xl font-semibold">{nameOf(entry.name)}</h1>
          <div className="mt-4 flex justify-center">
            <GameBadge game={game} dex={dex} view={selectedView} activeFormSlug={resolved.slug} />
          </div>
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
      <PreviewShell game={game} dex={dex} view={selectedView === "national" || selectedView === "compatible" ? selectedView : "regional"} activeFormSlug={resolved.slug}>
        <PokemonContextSelector generation={game.gen} gameId={game.id} games={GAMES.map(({ id, gen }) => ({ id, gen, name: t(`games.${id}`) }))} contextLabel={t(`games.${game.id}`)} formQuery={queryStringValue(query.form)} />
        <div className="rounded-2xl border border-line bg-surface p-10 text-center">
          <h1 className="text-2xl font-semibold">{nameOf(entry.name)}</h1>
          <div className="mt-4 flex justify-center">
            <GameBadge game={game} dex={dex} view={selectedView} activeFormSlug={resolved.slug} />
          </div>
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
  const gameDex = dexNumberForGame(game, parsed);
  const gameNumber = generationContext ? undefined : gameDex?.entryNumber;
  const stats =
    data?.stats ??
    (!generationContext ? speciesStatsOverrideForGame(parsed, game) : null) ??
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
  const contextLabel = generationContext
    ? r("generationRepresentativeLabel", { gen: game.gen, game: t(`games.${game.id}`) })
    : t(`games.${game.id}`);
  // U6 item 6: computed here (server-only lib), handed down as plain data --
  // AbilityList/BattleFormsSection/MoveTable never import descriptions.ts
  // themselves. abilityDescriptionsForGame already returns {} for a game
  // without abilities (gameHasAbilities(game) === false), so no extra gate
  // is needed before passing it to AbilityList/BattleFormsSection below.
  //
  // Post-review fix: filtered down to only the ability names actually
  // rendered on THIS page -- species abilities (`abilities`) plus
  // mega/primal and battle-only form abilities (`battle.megas`/
  // `battleOnly`'s own `.data.abilities`; Gigantamax never carries
  // abilities, per BattleFormsSection.tsx) -- rather than handing every
  // ability description for the whole game down to the client. The move
  // map below is intentionally left unfiltered: MoveTable's rows come
  // from a client-side PokeAPI fetch, so the server can't know ahead of
  // time which moves it will render.
  const renderedAbilityNames = new Set<string>();
  for (const a of abilities ?? []) renderedAbilityNames.add(a.name);
  for (const mega of battle.megas) for (const a of mega.data?.abilities ?? []) renderedAbilityNames.add(a.name);
  for (const form of battleOnly) for (const a of form.data?.abilities ?? []) renderedAbilityNames.add(a.name);
  const abilityDescriptions = Object.fromEntries(
    Object.entries(
      tooltipTextMap(abilityDescriptionsForGame(game), game, locale, (id) => t(`games.${id}`))
    ).filter(([name]) => renderedAbilityNames.has(name))
  );
  const moveDescriptions = tooltipTextMap(moveDescriptionsForGame(game), game, locale, (id) => t(`games.${id}`));
  const catchMapGame = !generationContext && !isForm && isCatchMapGame(game.id) ? game.id : undefined;
  const catchMapSupported = catchMapGame !== undefined;
  const catchMapData = catchMapGame ? catchMapDataset(catchMapGame) : undefined;
  const rawCatchMapMethod = queryStringValue(query.method);
  const initialCatchMapMethod = rawCatchMapMethod === "all" || (
    rawCatchMapMethod !== undefined && catchMapData?.encounters.some((row) => row.method === rawCatchMapMethod) === true
  ) ? rawCatchMapMethod : undefined;
  const catchMapDetail = await getTranslations("preview.catchMap");
  return (
    <PreviewShell game={generationContext ? undefined : game} dex={generationContext ? undefined : dex} view={selectedView === "national" || selectedView === "compatible" ? selectedView : "regional"} activeFormSlug={resolved.slug} preserveQuery={generationContext ? `?gen=${game.gen}` : undefined}>
      <PokemonContextSelector generation={game.gen} gameId={generationContext ? undefined : game.id} games={GAMES.map(({ id, gen }) => ({ id, gen, name: t(`games.${id}`) }))} contextLabel={contextLabel} formQuery={queryStringValue(query.form)} />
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
          ["where-to-find", catchMapDetail("whereToFind")],
          ...(!generationContext ? [["evolution", t("detail.evolutionTitle")]] : []),
          ...(!generationContext && hasFormsSection ? [["forms", r("forms")]] : []),
          ...(!generationContext ? [["moves", r("moves")]] : []),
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs font-mono text-ink-muted">
              <span>
                {gameNumber !== undefined
                  ? game.pokedexes.length > 1 && gameDex
                    ? t("detail.dexNumberIn", {
                        number: `#${String(gameNumber).padStart(3, "0")}`,
                        dex: t(`dex.names.${gameDex.pokedex}`),
                      })
                    : `#${String(gameNumber).padStart(3, "0")}`
                  : r("nationalNumberShort", {
                      number: String(parsed).padStart(3, "0"),
                    })}
              </span>
            </div>
            {generationContext ? <span className="text-sm font-semibold text-ink-muted">{contextLabel}</span> : <GameBadge game={game} dex={dex} view={selectedView} activeFormSlug={resolved.slug} align="end" />}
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
                {generationContext ? t(`home.gen.${game.gen}`) : <>{t(`home.gen.${game.gen}`)} · {t(`home.region.${game.region}`)}</>}
              </p>
              <HeaderDetails nationalId={parsed} formSlug={resolved.slug} />
            </div>
          </div>
          {!generationContext && <FlavorText nationalId={parsed} game={game} embedded />}
          <section id="overview" className="scroll-mt-24 mt-6 border-t border-line pt-5">
            <h2 className="text-xl font-semibold">{r("overview")}</h2>
            {!generationContext && memberships.length === 0 && (
              <p className="mt-3 text-sm leading-6 text-ink-muted">
                {t("detail.notInGameDex", {
                  name: nameOf(entry.name),
                  game: t(`games.${game.id}`),
                })}
              </p>
            )}
            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg bg-sunken p-3">
                <span className="block text-xs text-ink-muted">
                  {r("nationalNumber")}
                </span>
                <strong>#{String(parsed).padStart(3, "0")}</strong>
              </div>
              {!generationContext && memberships.length > 0 && (
                <div className="rounded-lg bg-sunken p-3 sm:col-span-2">
                  <span className="block text-xs text-ink-muted">
                    {t("detail.dexMemberships")}
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {memberships.map((membership) => (
                      <Link
                        key={membership.pokedex}
                        href={`/pokedex?game=${game.id}${selectedView === "national" ? "" : `&dex=${membership.pokedex}`}${viewQuery}`}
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
            {gameHasAbilities(game) && abilities && abilities.length > 0 && (
              <AbilityList abilities={abilities} descriptions={abilityDescriptions} embedded />
            )}
            {game.id === "legends-za" && data?.abilities?.length === 0 && (
              <div className="mt-4 text-sm text-ink-muted">
                {t("detail.zaNoAbilities")}
              </div>
            )}
          </section>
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
      {!generationContext && <ExclusivityBanner
        nationalId={parsed}
        game={game}
        formSlug={resolved.slug}
        displayName={displayName}
        locale={locale === "pt" ? "pt" : "en"}
      />}
      <section id="where-to-find" className="scroll-mt-24 mt-6">
        <div className="mb-3"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{catchMapDetail("eyebrow")}</p><h2 className="mt-1 text-2xl font-semibold">{catchMapDetail("whereToFind")}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-ink-muted">{catchMapSupported ? catchMapDetail("detailIntro", { name: displayName }) : catchMapDetail("detailChooseGame")}</p></div>
        <CatchMap
          key={`${locale}:${catchMapGame ?? ""}:${dex}:${selectedView ?? "regional"}:${resolved.slug}:${queryStringValue(query.location) ?? ""}:${queryStringValue(query.area) ?? ""}:${queryStringValue(query.method) ?? ""}:${parsed}`}
          dataset={catchMapData}
          games={catchMapGames()}
          initialGame={catchMapGame}
          initialLocation={queryStringValue(query.location)}
          initialArea={Number(queryStringValue(query.area)) || undefined}
          initialMethod={initialCatchMapMethod}
          initialPokemon={parsed}
          focusedPokemon={parsed}
          dex={dex}
          view={selectedView}

          compact
        />
      </section>
      {!generationContext && <div id="evolution" className="scroll-mt-24">
        <EvolutionChainView
          nationalId={parsed}
          game={game}
          activeFormSlug={resolved.slug}
          dex={dex}
          view={selectedView === "national" || selectedView === "compatible" ? selectedView : undefined}
          generationContext={generationContext ? game.gen : undefined}
          artwork="official"
        />
      </div>}
      {!generationContext && hasFormsSection && (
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
                      href={`/pokemon/${parsed}${generationContext ? `?gen=${game.gen}` : `${selectedView === "national" ? `?game=${game.id}` : gameQuery(game, dex)}${viewQuery}`}${slug === "base" ? "&form=base" : `&form=${slug}`}`}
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
            descriptions={abilityDescriptions}
          />
        </section>
      )}
      {(!generationContext || existsInGame(parsed, game)) && <section id="moves" className="scroll-mt-24">
        {generationContext && <p className="mb-3 text-sm font-semibold text-ink-muted">{t("detail.generationMoveTableLabel", { game: t(`games.${game.id}`), versionGroup: game.versionGroupName })}</p>}
        <MoveTable
          nationalId={parsed}
          game={game}
          activeFormSlug={resolved.slug}
          dex={dex}
          descriptions={moveDescriptions}
        />
      </section>}
    </PreviewShell>
  );
}
