"use client";

import { useTranslations } from "next-intl";
import { TypeBadge } from "@/components/TypeBadge";
import { usePokemon } from "@/lib/pokeapi/hooks";
import { moveForGen, type GenMove } from "@/lib/moves";
import type { Game, Generation } from "@/lib/games";
import { Skeleton, ErrorRetry } from "./QueryState";

function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// `moveForGen`'s curated data can carry an "unknown" type for moves that
// predate the Dark/Steel split (e.g. Curse in Gen 2). "unknown" has no
// entry in lib/type-colors and no `types.unknown` translation key, so
// TypeBadge (which always looks up a type label) can't render it — this
// renders a plain neutral badge instead, kept local to this table rather
// than teaching TypeBadge about a type that isn't a real Pokémon type.
function MoveType({ type }: { type: string }) {
  if (type === "unknown") {
    return (
      <span className="inline-block rounded-full border border-white/10 bg-zinc-700 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
        —
      </span>
    );
  }
  return <TypeBadge type={type} />;
}

const LEARN_METHOD_ORDER = ["level-up", "machine", "tutor", "egg"] as const;

interface MoveEntry {
  name: string;
  level: number;
  data: GenMove | null;
}

function buildGroups(
  moves: {
    move: { name: string };
    version_group_details: {
      level_learned_at: number;
      move_learn_method: { name: string };
      version_group: { name: string };
    }[];
  }[],
  game: Game
): Map<string, MoveEntry[]> {
  const groups = new Map<string, MoveEntry[]>();

  for (const move of moves) {
    for (const detail of move.version_group_details) {
      if (detail.version_group.name !== game.versionGroupName) continue;
      const method = detail.move_learn_method.name;
      if (!LEARN_METHOD_ORDER.includes(method as (typeof LEARN_METHOD_ORDER)[number])) continue;
      if (!groups.has(method)) groups.set(method, []);
      groups.get(method)!.push({
        name: move.move.name,
        level: detail.level_learned_at,
        data: moveForGen(move.move.name, game.gen as Generation)
      });
    }
  }

  return groups;
}

export function MoveTable({ nationalId, game }: { nationalId: number; game: Game }) {
  const t = useTranslations("detail");
  const tGames = useTranslations("games");
  const tMethods = useTranslations("learnMethods");
  const tClass = useTranslations("damageClass");

  const pokemonQuery = usePokemon(nationalId);

  if (pokemonQuery.isPending) {
    return (
      <section className="mt-8 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <h2 className="text-lg font-semibold text-white">{t("movesTitle")}</h2>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-full" />
        </div>
      </section>
    );
  }

  if (pokemonQuery.isError) {
    return (
      <section className="mt-8">
        <h2 className="mb-4 text-lg font-semibold text-white">{t("movesTitle")}</h2>
        <ErrorRetry onRetry={() => pokemonQuery.refetch()} />
      </section>
    );
  }

  const groups = buildGroups(pokemonQuery.data.moves, game);
  const orderedMethods = LEARN_METHOD_ORDER.filter((method) => {
    if (method === "egg" && game.gen === 1) return false;
    return (groups.get(method)?.length ?? 0) > 0;
  });

  return (
    <section className="mt-8 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
      <h2 className="text-lg font-semibold text-white">{t("movesTitle")}</h2>
      <p className="mt-1 text-xs text-zinc-500">
        {t("movesGameNote", { game: tGames(game.id) })}
      </p>

      {orderedMethods.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-400">—</p>
      ) : (
        <div className="mt-4 space-y-6">
          {orderedMethods.map((method) => {
            const entries = [...(groups.get(method) ?? [])];
            if (method === "level-up") {
              entries.sort((a, b) => a.level - b.level);
            }

            return (
              <div key={method}>
                <h3 className="text-sm font-semibold text-zinc-300">
                  {tMethods(method)}
                </h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-max border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-500">
                        {method === "level-up" && (
                          <th className="py-2 pr-4">{t("level")}</th>
                        )}
                        <th className="py-2 pr-4">{t("move")}</th>
                        <th className="py-2 pr-4">{t("type")}</th>
                        <th className="py-2 pr-4">{t("category")}</th>
                        <th className="py-2 pr-4 text-right">{t("power")}</th>
                        <th className="py-2 pr-4 text-right">{t("accuracy")}</th>
                        <th className="py-2 text-right">{t("pp")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((entry) => (
                        <tr
                          key={`${method}-${entry.name}`}
                          className="border-b border-zinc-800/60 text-zinc-200"
                        >
                          {method === "level-up" && (
                            <td className="py-2 pr-4 font-mono text-zinc-400">
                              {tMethods("atLevel", { level: entry.level })}
                            </td>
                          )}
                          <td className="py-2 pr-4">{prettify(entry.name)}</td>
                          {entry.data ? (
                            <>
                              <td className="py-2 pr-4">
                                <MoveType type={entry.data.type} />
                              </td>
                              <td className="py-2 pr-4">
                                {tClass(entry.data.damageClass)}
                              </td>
                              <td className="py-2 pr-4 text-right font-mono">
                                {entry.data.power ?? "—"}
                              </td>
                              <td className="py-2 pr-4 text-right font-mono">
                                {entry.data.accuracy != null
                                  ? `${entry.data.accuracy}%`
                                  : "—"}
                              </td>
                              <td className="py-2 text-right font-mono">
                                {entry.data.pp}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="py-2 pr-4">—</td>
                              <td className="py-2 pr-4">—</td>
                              <td className="py-2 pr-4 text-right">—</td>
                              <td className="py-2 pr-4 text-right">—</td>
                              <td className="py-2 text-right">—</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
