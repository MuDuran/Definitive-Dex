import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "@/components/TypeBadge";
import { StatBlock } from "@/components/detail/StatBlock";
import { AbilityList } from "@/components/detail/AbilityList";
import { HeaderDetails } from "@/components/detail/HeaderDetails";
import { PokemonDetail } from "@/components/detail/PokemonDetail";
import { dexEntry, findSpeciesName, type PokedexId } from "@/lib/dex";
import { getGame, getDefaultGame, gameHasAbilities } from "@/lib/games";
import { existsInGen, GEN_MAX_SPECIES } from "@/lib/gen-mechanics";
import { statsForGen, abilitiesForGen } from "@/lib/gen-data";
import { pokemonTypesForGen } from "@/lib/history";
import { spriteForGame } from "@/lib/sprites";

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

const POKEDEX_IDS: PokedexId[] = [
  "kanto",
  "original-johto",
  "hoenn",
  "original-sinnoh",
  "extended-sinnoh",
  "updated-johto"
];

// Highest national id seeded across every generation's data, used to
// bound the id param below. NOT a fixed literal: it tracks
// GEN_MAX_SPECIES (src/lib/gen-mechanics.ts) so a future generation
// widens this automatically once its entry is added there.
const MAX_SEEDED_NATIONAL_ID = Math.max(...Object.values(GEN_MAX_SPECIES));

// A species' seeded name/types from whichever pokédex happens to contain
// it. Every national id 1-493 originates in exactly one of the seeded
// pokédexes, so this always finds a record for a valid id -- even for a
// species that isn't part of the currently active game's own dex (e.g.
// Onix isn't in the Hoenn dex, but it's still findable via the
// Kanto/Johto dex, and its types don't depend on which dex we found it
// in). `findSpeciesName` covers the name half of this same lookup;
// `types` additionally needs the seeded entry itself.
function findAnySeededEntry(nationalId: number): { name: string; types: string[] } | null {
  const name = findSpeciesName(nationalId);
  if (!name) return null;
  for (const pokedex of POKEDEX_IDS) {
    const entry = dexEntry(pokedex, nationalId);
    if (entry) return { name, types: entry.types };
  }
  return null;
}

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

  const entry = findAnySeededEntry(parsedId);
  if (!entry) {
    notFound();
  }

  const search = await props.searchParams;
  const game = resolveGame(search);

  return { nationalId: parsedId, entry, game };
}

export async function generateMetadata(props: PageProps<"/[locale]/pokemon/[id]">) {
  const { entry } = await loadPageData(props);
  return { title: capitalize(entry.name) };
}

export default async function PokemonPage(props: PageProps<"/[locale]/pokemon/[id]">) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  const { nationalId, entry, game } = await loadPageData(props);
  const t = await getTranslations("detail");
  const tGames = await getTranslations("games");
  const backHref = `/gen/${game.gen}?game=${game.id}`;

  if (!existsInGen(nationalId, game.gen)) {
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

  // Only set when the species is actually part of the active game's own
  // pokédex (a returning species like Onix is missing from Hoenn's, even
  // though it exists in Gen 3 -- existsInGen above already confirmed that).
  const gameDexNumber = dexEntry(game.pokedexes[0], nationalId)?.entryNumber;
  const types = pokemonTypesForGen(nationalId, game.gen, entry.types);
  const sprite = spriteForGame(nationalId, game);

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
            ? `#${String(gameDexNumber).padStart(3, "0")}`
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
