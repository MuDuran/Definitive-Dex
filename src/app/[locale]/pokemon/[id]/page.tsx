import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "@/components/TypeBadge";
import { StatBlock } from "@/components/detail/StatBlock";
import { AbilityList } from "@/components/detail/AbilityList";
import { HeaderDetails } from "@/components/detail/HeaderDetails";
import { PokemonDetail } from "@/components/detail/PokemonDetail";
import { BattleFormsSection } from "@/components/detail/BattleFormsSection";
import { ExclusivityBanner } from "@/components/detail/ExclusivityBanner";
import { nationalEntry, dexMembershipsForGame, dexNumberForGame, highlightedDexMembershipsForGame, resolveDex } from "@/lib/dex";
import { getGame, getDefaultGame, gameHasAbilities, gameQuery } from "@/lib/games";
import { GEN_MAX_SPECIES } from "@/lib/gen-mechanics";
import { existsInGame } from "@/lib/availability";
import { statsForGen, abilitiesForGen } from "@/lib/gen-data";
import { pokemonTypesForGen } from "@/lib/history";
import { spriteForGame } from "@/lib/sprites";
import {
  resolveForm,
  formsForGame,
  formData,
  formSpriteForGame,
  formLabel,
  formRegistryRow,
  dlcTagForForm,
  speciesStatsOverrideForGame,
  battleFormsForGame,
  battleOnlyFormsForGame
} from "@/lib/forms";

// Pokémon detail page. Handles id validation, game-context resolution and
// the "doesn't exist in this game" fork; renders the generation-accurate
// header, stats and abilities server-side from the seeded per-gen data
// (see lib/gen-data.ts), and hands off to the client PokemonDetail
// subtree (evolution, flavor text, moves, plus the height/weight/genus
// header details) for the parts that come from the live PokeAPI.

function capitalize(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Highest national id seeded across every generation's data, used to
// bound the id param below. NOT a fixed literal: it tracks
// GEN_MAX_SPECIES (src/lib/gen-mechanics.ts) so a future generation
// widens this automatically once its entry is added there.
const MAX_SEEDED_NATIONAL_ID = Math.max(...Object.values(GEN_MAX_SPECIES));

function resolveGame(search: Record<string, string | string[] | undefined>) {
  const raw = search.game;
  const gameParam = Array.isArray(raw) ? raw[0] : raw;
  return getGame(gameParam) ?? getDefaultGame(1);
}

async function loadPageData(props: PageProps<"/[locale]/pokemon/[id]">) {
  const { id } = await props.params;
  const parsedId = Number(id);
  if (!Number.isInteger(parsedId) || parsedId < 1 || parsedId > MAX_SEEDED_NATIONAL_ID) {
    notFound();
  }

  const entry = nationalEntry(parsedId);
  if (!entry) {
    notFound();
  }

  const search = await props.searchParams;
  const game = resolveGame(search);
  const dex = resolveDex(game, search.dex);
  const rawForm = Array.isArray(search.form) ? search.form[0] : search.form;

  return { nationalId: parsedId, entry, game, dex, rawDex: search.dex, rawForm };
}

export async function generateMetadata(props: PageProps<"/[locale]/pokemon/[id]">) {
  const { entry } = await loadPageData(props);
  return { title: capitalize(entry.name) };
}

export default async function PokemonPage(props: PageProps<"/[locale]/pokemon/[id]">) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  const { nationalId, entry, game, dex, rawDex, rawForm } = await loadPageData(props);
  const t = await getTranslations("detail");
  const tGames = await getTranslations("games");
  const tDex = await getTranslations("dex");
  const tForms = await getTranslations("forms");
  // Carries the arriving ?dex= (or its resolved fallback) back to the
  // regional dex page, so following the back link from a
  // ?dex=kalos-coastal detail page returns to the Coastal tab rather
  // than resetting to the game's default dex.
  const backHref = `/gen/${game.gen}${gameQuery(game, dex)}#dex`;

  if (!existsInGame(nationalId, game)) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-14 text-center">
        <div className="rounded-2xl border border-line bg-surface p-8 shadow-sm">
          <p className="text-ink-muted">
            {t("notInGame", {
              name: capitalize(entry.name),
              game: tGames(game.id)
            })}
          </p>
          <Link
            href={backHref}
            className="mt-6 inline-block text-sm font-semibold text-accent hover:text-accent-deep"
          >
            ← {t("backToDex")}
          </Link>
        </div>
      </div>
    );
  }

  // Only set when the species is actually part of one of the active
  // game's own pokédexes (a returning species like Onix is missing from
  // Hoenn's, even though it exists in Gen 3 -- existsInGame above already
  // confirmed that). Undefined here means the species exists in this
  // game but isn't part of any of this game's regional dexes (the
  // Sinnoh-excluded species, e.g. Arceus in Platinum) -- rendered
  // with the National number and a banner below instead of a game number.
  //
  // NOTE: dexNumberForGame always picks the FIRST pokedex (in
  // game.pokedexes order) that contains this species, regardless of the
  // page's own resolved `dex` (the arriving ?dex= tab) -- e.g. a species
  // present in both Central and Coastal Kalos always reports its Central
  // number here even when arriving via ?dex=kalos-coastal. This mirrors
  // the existing single-dex behavior and keeps the detail page's own
  // "#NNN" number stable regardless of which dex tab the user arrived
  // from.
  const gameDex = dexNumberForGame(game, nationalId);
  const memberships = dexMembershipsForGame(game, nationalId);
  const highlightedMemberships = highlightedDexMembershipsForGame(game, nationalId, rawDex);
  const highlightedPokedexes = new Set(highlightedMemberships.map((membership) => membership.pokedex));
  const gameDexNumber = gameDex?.entryNumber;

  // M16-C: which form of this species the player actually has in this
  // game (?form=<slug>, defaulting to the arriving/resolved ?dex='s own
  // primary form -- see src/lib/forms.ts's resolveForm). An unknown slug
  // (belongs to no registered form, or to a different species) 404s;
  // a known slug this game doesn't have renders the existing
  // "not in this game" panel below with a form-specific message instead
  // of the ordinary species-level one.
  const resolvedForm = resolveForm(nationalId, game, rawForm, dex);
  if (!resolvedForm) {
    notFound();
  }
  const activeFormSlug = resolvedForm.slug;
  const isForm = activeFormSlug !== "base";
  const activeFormData = isForm ? formData(activeFormSlug, game) : null;

  // M18-1 (Opus review fix 1): this guard used to read `isForm &&
  // !resolvedForm.available`, which silently skipped the panel whenever
  // the resolved slug was "base" -- exactly the new case fx-061
  // introduces (resolveForm(550, ultra-moon, "base") correctly returns
  // {slug: "base", available: false}, but the page rendered the full
  // Red-Striped Basculin page under ?game=ultra-moon&form=base instead
  // of this panel). Dropped `isForm &&` entirely: ANY unavailable
  // resolved form -- "base" included -- must render this panel.
  // `formLabel("base", ...)` always returns "" (registry.ts's formLabel:
  // "Returns '' for 'base'"), so the base case names the form via the
  // existing `detail.baseFormLabel` ("Standard Form"/"Forma Padrão",
  // already used the same way at this file's own form-switch renderer
  // below) instead of an empty string.
  if (!resolvedForm.available) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-14 text-center">
        <div className="rounded-2xl border border-line bg-surface p-8 shadow-sm">
          <p className="text-ink-muted">
            {t("formNotInGame", {
              form: isForm ? formLabel(activeFormSlug, locale as "en" | "pt", game.id) : t("baseFormLabel"),
              game: tGames(game.id)
            })}
          </p>
          <Link
            href={backHref}
            className="mt-6 inline-block text-sm font-semibold text-accent hover:text-accent-deep"
          >
            ← {t("backToDex")}
          </Link>
        </div>
      </div>
    );
  }

  const types = activeFormData ? activeFormData.types : pokemonTypesForGen(nationalId, game.gen, entry.types);
  const sprite = isForm ? (formSpriteForGame(activeFormSlug, game) ?? spriteForGame(nationalId, game)) : spriteForGame(nationalId, game);
  const activeFormLabel = isForm ? formLabel(activeFormSlug, locale as "en" | "pt", game.id) : "";
  const displayName = activeFormLabel ? t("nameWithForm", { name: capitalize(entry.name), form: activeFormLabel }) : capitalize(entry.name);

  const availableForms = formsForGame(nationalId, game);
  const battleForms = battleFormsForGame(nationalId, game, activeFormSlug);
  const battleOnlyForms = battleOnlyFormsForGame(nationalId, game);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-14">
      <Link
        href={backHref}
        className="inline-flex rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-accent hover:text-accent-deep"
      >
        ← {t("backToDex")}
      </Link>

      <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface p-8 shadow-sm">
        <span className="font-mono text-sm text-ink-faint">
          {gameDexNumber !== undefined
            ? game.pokedexes.length > 1 && gameDex
              ? t("dexNumberIn", {
                  number: `#${String(gameDexNumber).padStart(3, "0")}`,
                  dex: tDex(`names.${gameDex.pokedex}`)
                })
              : `#${String(gameDexNumber).padStart(3, "0")}`
            : `${t("nationalNumber")} #${String(nationalId).padStart(3, "0")}`}
        </span>

        <div className="screen flex h-44 w-44 items-center justify-center rounded-2xl">
          {sprite ? (
            <Image
              src={sprite}
              alt={entry.name}
              width={160}
              height={160}
              className="h-40 w-40 object-contain"
            />
          ) : (
            <div className="h-40 w-40 rounded-full bg-sunken" />
          )}
        </div>

        <h1 className="text-2xl font-bold text-ink">{displayName}</h1>

        <div className="flex flex-wrap justify-center gap-1.5">
          {types.map((type) => (
            <TypeBadge key={type} type={type} variant="solid" />
          ))}
        </div>

        <HeaderDetails nationalId={nationalId} formSlug={activeFormSlug} />

        {availableForms.length >= 2 && (
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {availableForms.map((slug) => {
              const active = slug === activeFormSlug;
              const href = `/pokemon/${nationalId}${gameQuery(game, dex)}${slug !== "base" ? `&form=${slug}` : ""}`;
              // M16b-C review round 2 (F1): a switchable form can also
              // carry a `dlc` tag (basculin-white-striped's the-teal-mask
              // under scarlet/violet is the one real case today) -- the
              // form switch has no other channel for this fact, so it's
              // read directly per-chip via the same dlcTagForForm()
              // parallel lookup BattleFormsSection uses for battle-only/
              // mega rows, rather than changing formsForGame's return
              // shape away from a plain string[] (every other caller,
              // including scripts/verify-*.mjs, relies on that shape).
              const dlc = slug !== "base" ? dlcTagForForm(slug, game) : undefined;
              return (
                <Link
                  key={slug}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={active
                    ? "rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white"
                    : "rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-muted hover:border-line-strong"}
                >
                  {slug === "base" ? t("baseFormLabel") : formLabel(slug, locale as "en" | "pt", game.id)}
                  {dlc && (
                    <span className="ml-1 text-[9px] font-semibold uppercase opacity-80">
                      · {tForms.has(`dlcBadge.${dlc}`) ? tForms(`dlcBadge.${dlc}` as never) : dlc}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
        {/* M16b-C: a `visuallyIdentical` registry row (greninja-battle-
            bond, rockruff-own-tempo) is a real, documented in-game fact
            with nothing to SEE -- disclose that instead of letting the
            switch imply a visual/stat difference that isn't there. */}
        {isForm && formRegistryRow(activeFormSlug)?.visuallyIdentical && (
          <p className="mt-2 text-center text-xs text-ink-faint">{t("visuallyIdenticalHint")}</p>
        )}
      </div>

      {memberships.length > 0 && (
        <div className="mt-4 rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("dexMemberships")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {memberships.map((membership) => {
              const active = highlightedPokedexes.has(membership.pokedex);
              return (
                <Link
                  key={membership.pokedex}
                  href={`/gen/${game.gen}${gameQuery(game, membership.pokedex)}#dex`}
                  aria-current={active ? "page" : undefined}
                  className={active
                    ? "rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white"
                    : "rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-muted hover:border-line-strong"}
                >
                  {tDex(`names.${membership.pokedex}`)} #{String(membership.entryNumber).padStart(3, "0")}
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {gameDexNumber === undefined && (
        <div className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
          {t("notInGameDex", {
            name: capitalize(entry.name),
            game: tGames(game.id)
          })}
        </div>
      )}

      <ExclusivityBanner
        nationalId={nationalId}
        game={game}
        formSlug={activeFormSlug}
        displayName={displayName}
        locale={locale as "en" | "pt"}
      />

      {(() => {
        // M16-C: a non-base active form's own per-gen stats (Z-A Mega/
        // Primal overrides already folded in by formData); the base
        // form uses the ordinary species-level statsForGen, overlaid by
        // speciesStatsOverrideForGame for the two Z-A base-species
        // overrides (Medicham/Meditite, +Attack for losing Pure Power).
        if (activeFormData) {
          return <StatBlock stats={activeFormData.stats} gen={game.gen} />;
        }
        const baseOverride = speciesStatsOverrideForGame(nationalId, game);
        const stats = baseOverride ?? (game.gen === 1 ? statsForGen(nationalId, 1) : statsForGen(nationalId, game.gen));
        return stats ? <StatBlock stats={stats} gen={game.gen} /> : null;
      })()}

      {(() => {
        if (!gameHasAbilities(game)) return null;
        const abilities = activeFormData ? activeFormData.abilities : abilitiesForGen(nationalId, game.gen);
        return abilities && abilities.length > 0 ? <AbilityList abilities={abilities} /> : null;
      })()}

      {activeFormData && activeFormData.abilities?.length === 0 && game.id === "legends-za" && (
        <div className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
          {t("zaNoAbilities")}
        </div>
      )}

      <BattleFormsSection
        megas={battleForms.megas}
        gigantamax={battleForms.gigantamax}
        battleOnly={battleOnlyForms}
        gameId={game.id}
        hasAbilities={gameHasAbilities(game)}
        locale={locale as "en" | "pt"}
      />

      <PokemonDetail nationalId={nationalId} game={game} activeFormSlug={activeFormSlug} />
    </div>
  );
}
