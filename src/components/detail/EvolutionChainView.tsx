"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useSpecies, useEvolutionChain } from "@/lib/pokeapi/hooks";
import { filterChainForGen, type EvoMethod, type EvoStage } from "@/lib/evolution";
import type { Game } from "@/lib/games";
import { Skeleton, ErrorRetry } from "./QueryState";

function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function spriteUrl(speciesId: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${speciesId}.png`;
}

// Translates an item slug into its label ("thunder-stone" -> "Thunder
// Stone"), falling back to a prettified slug when no translation exists
// (same guard pattern as TypeBadge).
function itemLabel(slug: string, tItems: ReturnType<typeof useTranslations>): string {
  return tItems.has(slug) ? tItems(slug) : prettify(slug);
}

// Translates an evolution method into its label. `t` is scoped to
// "evolutionMethods" already.
function methodLabel(
  method: EvoMethod,
  t: ReturnType<typeof useTranslations>,
  tItems: ReturnType<typeof useTranslations>
): string {
  switch (method.kind) {
    case "level":
      return t("level", { level: method.level ?? 0 });
    case "useItem":
      return t("useItem", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "trade":
      return t("trade");
    case "tradeItem":
      return t("tradeItem", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "happiness":
      return t("happiness");
    case "happinessDay":
      return t("happinessDay");
    case "happinessNight":
      return t("happinessNight");
    case "beauty":
      return t("beauty");
    default:
      return t("unknown");
  }
}

function StageCard({
  stage,
  game,
  currentId
}: {
  stage: EvoStage;
  game: Game;
  currentId: number;
}) {
  const content = (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-3 shadow-sm">
      <div className="screen flex h-20 w-20 items-center justify-center rounded-xl">
        <Image
          src={spriteUrl(stage.speciesId)}
          alt={stage.name}
          width={64}
          height={64}
          className="h-16 w-16 object-contain"
        />
      </div>
      <span className="text-sm font-medium capitalize text-ink">
        {stage.name.replace(/-/g, " ")}
      </span>
    </div>
  );

  if (stage.speciesId === currentId) {
    return content;
  }

  return (
    <Link
      href={`/pokemon/${stage.speciesId}?game=${game.id}`}
      className="rounded-xl transition-shadow hover:shadow-md"
    >
      {content}
    </Link>
  );
}

export function EvolutionChainView({
  nationalId,
  game
}: {
  nationalId: number;
  game: Game;
}) {
  const t = useTranslations("detail");
  const tMethod = useTranslations("evolutionMethods");
  const tItems = useTranslations("items");

  const speciesQuery = useSpecies(nationalId);
  const chainQuery = useEvolutionChain(speciesQuery.data?.evolution_chain.url);

  const isPending = speciesQuery.isPending || chainQuery.isPending;
  const isError = speciesQuery.isError || chainQuery.isError;

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">{t("evolutionTitle")}</h2>

      {isPending ? (
        <div className="mt-4 flex justify-center gap-6">
          <Skeleton className="h-20 w-20" />
          <Skeleton className="h-20 w-20" />
        </div>
      ) : isError ? (
        <div className="mt-4">
          <ErrorRetry
            onRetry={() => {
              speciesQuery.refetch();
              chainQuery.refetch();
            }}
          />
        </div>
      ) : (
        (() => {
          const columns = filterChainForGen(chainQuery.data!.chain, game.gen);

          if (columns.length <= 1 && (columns[0]?.length ?? 0) <= 1) {
            return <p className="mt-4 text-sm text-ink-muted">{t("noEvolution")}</p>;
          }

          return (
            <div className="mt-4 flex flex-wrap items-start justify-center gap-6">
              {columns.map((stages, colIndex) => (
                <div key={colIndex} className="flex flex-col items-center gap-4">
                  {stages.map((stage) => (
                    <div key={stage.speciesId} className="flex items-center gap-3">
                      {colIndex > 0 && stage.method && (
                        <div className="flex flex-col items-center gap-1 text-ink-muted">
                          <span aria-hidden>→</span>
                          <span className="max-w-24 text-center text-xs text-ink-faint">
                            {methodLabel(stage.method, tMethod, tItems)}
                          </span>
                        </div>
                      )}
                      <StageCard stage={stage} game={game} currentId={nationalId} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          );
        })()
      )}
    </section>
  );
}
