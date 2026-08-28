import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "@/components/TypeBadge";
import { StatBlock } from "@/components/detail/StatBlock";
import { AbilityList } from "@/components/detail/AbilityList";
import { HeaderDetails } from "@/components/detail/HeaderDetails";
import { PokemonDetail } from "@/components/detail/PokemonDetail";
import { DEX_DATA, type DexEntry } from "@/lib/dex";
import { getGame, getDefaultGame } from "@/lib/games";
import { existsInGen } from "@/lib/gen-mechanics";
import { statsForGen, abilitiesForGen } from "@/lib/gen-data";
import { REGION_DEX, dexNumberForGame } from "@/lib/regions";
import { pokemonTypesForGen } from "@/lib/history";
import type { Region } from "@/lib/games";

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

// Finds which regional dex (kanto/johto/hoenn) a national id belongs to,
// and the corresponding seeded entry. Gen 1-3 regional dexes fully cover
// national ids 1-386, so any valid id resolves to exactly one region.
function findEntry(nationalId: number): { region: Region; entry: DexEntry } | null {
  for (const region of Object.keys(REGION_DEX) as Region[]) {
    if (dexNumberForGame(nationalId, region) !== null) {
      const entry = DEX_DATA[region].find((e) => e.id === nationalId);
      if (entry) return { region, entry };
    }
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
  if (!Number.isInteger(parsedId) || parsedId < 1 || parsedId > 386) {
    notFound();
  }

  const found = findEntry(parsedId);
  if (!found) {
    notFound();
  }

  const search = await props.searchParams;
  const game = resolveGame(search);

  return { nationalId: parsedId, ...found, game };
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
        <p className="text-zinc-300">
          {t("notInGame", {
            name: capitalize(entry.name),
            game: tGames(game.id)
          })}
        </p>
        <Link
          href={backHref}
          className="mt-6 inline-block text-sm font-semibold text-red-500 hover:text-red-400"
        >
          ← {t("backToDex")}
        </Link>
      </div>
    );
  }

  const regionalDexNumber = dexNumberForGame(nationalId, game.region);
  const types = pokemonTypesForGen(nationalId, game.gen, entry.types);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-14">
      <Link
        href={backHref}
        className="text-sm font-semibold text-red-500 hover:text-red-400"
      >
        ← {t("backToDex")}
      </Link>

      <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8">
        <span className="font-mono text-sm text-zinc-500">
          {regionalDexNumber !== null
            ? `#${String(regionalDexNumber).padStart(3, "0")}`
            : `${t("nationalNumber")} #${String(nationalId).padStart(3, "0")}`}
        </span>

        {entry.sprite ? (
          <Image
            src={entry.sprite}
            alt={entry.name}
            width={160}
            height={160}
            className="h-40 w-40 object-contain"
          />
        ) : (
          <div className="h-40 w-40 rounded-full bg-zinc-800" />
        )}

        <h1 className="text-2xl font-bold text-white">{capitalize(entry.name)}</h1>

        <div className="flex flex-wrap justify-center gap-1.5">
          {types.map((type) => (
            <TypeBadge key={type} type={type} />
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
        const abilities = abilitiesForGen(nationalId, game.gen);
        return abilities ? <AbilityList abilities={abilities} /> : null;
      })()}

      <PokemonDetail nationalId={nationalId} game={game} />
    </div>
  );
}
