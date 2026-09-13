import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "@/components/TypeBadge";
import { StatBlock } from "@/components/detail/StatBlock";
import { AbilityList } from "@/components/detail/AbilityList";
import { HeaderDetails } from "@/components/detail/HeaderDetails";
import { PokemonDetail } from "@/components/detail/PokemonDetail";
import { nationalEntry, dexMembershipsForGame, dexNumberForGame, highlightedDexMembershipsForGame, resolveDex } from "@/lib/dex";
import { getGame, getDefaultGame, gameHasAbilities, gameQuery } from "@/lib/games";
import { GEN_MAX_SPECIES } from "@/lib/gen-mechanics";
import { existsInGame } from "@/lib/availability";
import { statsForGen, abilitiesForGen } from "@/lib/gen-data";
import { pokemonTypesForGen } from "@/lib/history";
import { spriteForGame } from "@/lib/sprites";
import { regionalFormCaveatFor, zaLearnsetBaseFormCaveatApplies } from "@/lib/forms";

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

  return { nationalId: parsedId, entry, game, dex, rawDex: search.dex };
}

export async function generateMetadata(props: PageProps<"/[locale]/pokemon/[id]">) {
  const { entry } = await loadPageData(props);
  return { title: capitalize(entry.name) };
}

export default async function PokemonPage(props: PageProps<"/[locale]/pokemon/[id]">) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  const { nationalId, entry, game, dex, rawDex } = await loadPageData(props);
  const t = await getTranslations("detail");
  const tGames = await getTranslations("games");
  const tDex = await getTranslations("dex");
  const tCaveats = await getTranslations("caveats");
  const tFormNames = await getTranslations("regionalFormNames");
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
  const types = pokemonTypesForGen(nationalId, game.gen, entry.types);
  const sprite = spriteForGame(nationalId, game);

  // Hisuian/Galarian-form caveat (M14-e1, see src/lib/forms.ts): this
  // species' Hisui/Galar dex entry is actually a regional form, but the
  // page below renders the BASE form's types/stats/abilities/sprite/
  // evolution (form data is out of scope until M16). Game-gated (not just
  // dex-membership-gated) so a species that has both forms doesn't wrongly
  // show the note for a game whose dex isn't the one carrying that form --
  // e.g. Growlithe exists in Sword/Shield's own Galar dex too, but as its
  // ordinary Kantonian form there, not Hisuian.
  const formCaveat = regionalFormCaveatFor(game.id, nationalId);
  // M15-B4 (B3 finding (c)): a non-regional alternate-form species (see
  // ZA_ALT_FORM_LEARNSET_SPECIES_IDS's own comment) whose Z-A learnset
  // isn't captured by the shipped base-form-only dataset. Never fires
  // together with formCaveat (zaLearnsetBaseFormCaveatApplies already
  // excludes species formCaveat covers, since that banner's own text
  // already says "moves shown are the base form's" -- showing both would
  // be a double banner making the same claim twice).
  const zaLearnsetCaveat = zaLearnsetBaseFormCaveatApplies(game.id, nationalId);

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

        <h1 className="text-2xl font-bold text-ink">{capitalize(entry.name)}</h1>

        <div className="flex flex-wrap justify-center gap-1.5">
          {types.map((type) => (
            <TypeBadge key={type} type={type} variant="solid" />
          ))}
        </div>

        <HeaderDetails nationalId={nationalId} />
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

      {formCaveat && (
        <div className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
          {formCaveat.key === "regionalForm"
            ? tCaveats("regionalForm", {
                game: tGames(game.id),
                forms: new Intl.ListFormat(locale, { type: "conjunction" }).format(
                  formCaveat.forms.map((set) => tFormNames(set))
                ),
                count: formCaveat.forms.length
              })
            : tCaveats(formCaveat.key)}
        </div>
      )}

      {zaLearnsetCaveat && (
        <div className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
          {tCaveats("zaLearnsetBaseForm", { game: tGames(game.id) })}
        </div>
      )}

      {/* M15-B4: a single Z-A-wide line, not gated to Mega-capable
          species -- Z-A adds 26 new Mega Evolutions (M16 scope) plus the
          existing ones; a single truthful "Mega Evolution is not modeled
          yet" line for every legends-za page is simpler and no less
          truthful than trying to detect which of the 364 Z-A species can
          Mega Evolve without a seeded Mega-eligibility dataset (M16). */}
      {game.id === "legends-za" && (
        <div className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
          {tCaveats("zaMegas")}
        </div>
      )}

      {(() => {
        const stats =
          game.gen === 1
            ? statsForGen(nationalId, 1)
            : statsForGen(nationalId, game.gen);
        return stats ? <StatBlock stats={stats} gen={game.gen} /> : null;
      })()}

      {(() => {
        if (!gameHasAbilities(game)) return null;
        const abilities = abilitiesForGen(nationalId, game.gen);
        return abilities ? <AbilityList abilities={abilities} /> : null;
      })()}

      <PokemonDetail nationalId={nationalId} game={game} />
    </div>
  );
}
