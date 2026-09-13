"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useSpecies, useEvolutionChain } from "@/lib/pokeapi/hooks";
import { filterChainForGen, type EvoMethod, type EvoStage } from "@/lib/evolution";
import { DEX_DATA } from "@/lib/dex";
import { availableSpeciesIdsForGame } from "@/lib/availability";
import type { Game } from "@/lib/games";
import { Skeleton, ErrorRetry } from "./QueryState";

// Games with a hard/curated roster (Let's Go's closed dex and Sword/Shield's
// post-Crown-Tundra availability set) prune evolution chains by explicit
// species membership instead of the generation cap. The sets are computed
// here (not inside evolution.ts, which must stay free of "@/" imports) and
// passed through to filterChainForGen.
//
// Tidy (M12 Task d, review item 4): closed-dex sets are cached per game id in
// this module-level map instead of being rebuilt from DEX_DATA on every
// render. Curated sets are already cached by availability.ts.
const dexIdsCache = new Map<string, ReadonlySet<number> | undefined>();

function dexIdsForGame(game: Game): ReadonlySet<number> | undefined {
  // M14-d fix round 2 (item 4, reviewer finding 4/5): "curated" AND
  // "national-cap" (BDSP's flat 1..493 ceiling) both bound reachability
  // the same way -- availableSpeciesIdsForGame already caches both
  // internally (curatedSpecies / nationalCapCache in availability.ts), so
  // this is a cache hit on every render after the first, same as the
  // "curated" branch already was. Without this, BDSP fell through to
  // `undefined` and filterChainForGen would use its OWN internal
  // GEN_MAX_SPECIES_LOCAL[8]=905 cap instead of BDSP's real 493 boundary,
  // wrongly rendering Gen VIII-only species (e.g. Sylveon, #700) as
  // reachable from Eevee's chain under a BDSP game.
  if (game.availability?.kind === "curated" || game.availability?.kind === "national-cap") {
    return availableSpeciesIdsForGame(game);
  }
  if (!game.closedDex) return undefined;
  const cached = dexIdsCache.get(game.id);
  if (cached !== undefined) return cached;
  const ids = new Set<number>();
  for (const pokedex of game.pokedexes) {
    for (const entry of DEX_DATA[pokedex]) ids.add(entry.id);
  }
  dexIdsCache.set(game.id, ids);
  return ids;
}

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

// Translates a location slug ("mt-coronet" -> "Mt. Coronet"), falling back
// to a prettified slug (no live /location fetches -- only the slugs
// reachable for gens 1-5 are translated).
function locationLabel(slug: string, tLocations: ReturnType<typeof useTranslations>): string {
  return tLocations.has(slug) ? tLocations(slug) : prettify(slug);
}

// Translates a move-type slug ("fairy" -> "Fairy") using the existing
// "types" i18n namespace (the same one TypeBadge draws from), falling back
// to a prettified slug for any type it doesn't recognize.
function typeLabel(slug: string, tTypes: ReturnType<typeof useTranslations>): string {
  return tTypes.has(slug) ? tTypes(slug) : prettify(slug);
}

// No move-name i18n namespace exists yet, so moves/species always fall
// back to a prettified slug (same shape as itemLabel's fallback).
function moveLabel(slug: string): string {
  return prettify(slug);
}

function speciesLabel(slug: string): string {
  return prettify(slug);
}

function genderLabel(gender: "male" | "female" | undefined, tGender: ReturnType<typeof useTranslations>): string {
  if (!gender) return "";
  return tGender(gender);
}

// Translates an evolution method into its label. `t` is scoped to
// "evolutionMethods" already.
function methodLabel(
  method: EvoMethod,
  t: ReturnType<typeof useTranslations>,
  tItems: ReturnType<typeof useTranslations>,
  tLocations: ReturnType<typeof useTranslations>,
  tGender: ReturnType<typeof useTranslations>,
  tTypes: ReturnType<typeof useTranslations>
): string {
  switch (method.kind) {
    case "spin":
      return t("spin", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "criticalHits":
      return t("criticalHits", { hits: method.hits ?? 3 });
    case "damageTaken":
      return t("damageTaken", {
        damage: method.damage ?? 49,
        location: method.location ? locationLabel(method.location, tLocations) : ""
      });
    case "level":
      return t("level", { level: method.level ?? 0 });
    case "levelDay":
      return t("levelDay", { level: method.level ?? 0 });
    case "levelNight":
      return t("levelNight", { level: method.level ?? 0 });
    case "useItem":
      return t("useItem", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "useItemGender":
      return t("useItemGender", {
        item: method.item ? itemLabel(method.item, tItems) : "",
        gender: genderLabel(method.gender, tGender)
      });
    case "trade":
      return t("trade");
    case "tradeItem":
      return t("tradeItem", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "tradeSpecies":
      return t("tradeSpecies", { species: method.species ? speciesLabel(method.species) : "" });
    case "happiness":
      return t("happiness");
    case "happinessDay":
      return t("happinessDay");
    case "happinessNight":
      return t("happinessNight");
    case "beauty":
      return t("beauty");
    case "levelHoldingItem": {
      const item = method.item ? itemLabel(method.item, tItems) : "";
      if (method.time === "day") return t("levelHoldingItemDay", { item });
      if (method.time === "night") return t("levelHoldingItemNight", { item });
      return t("levelHoldingItem", { item });
    }
    case "knownMove":
      return t("knownMove", { move: method.move ? moveLabel(method.move) : "" });
    case "knownMoveType":
      return t("knownMoveType", { type: method.moveType ? typeLabel(method.moveType, tTypes) : "" });
    case "location":
      return t("location", { location: method.location ? locationLabel(method.location, tLocations) : "" });
    case "levelGender":
      return t("levelGender", { level: method.level ?? 0, gender: genderLabel(method.gender, tGender) });
    case "stats":
      if (method.stats === "atk>def") return t("statsAtkGtDef", { level: method.level ?? 0 });
      if (method.stats === "atk<def") return t("statsAtkLtDef", { level: method.level ?? 0 });
      return t("statsAtkEqDef", { level: method.level ?? 0 });
    case "partySpecies":
      return t("partySpecies", { species: method.species ? speciesLabel(method.species) : "" });
    case "shed":
      return t("shed");
    case "affection":
      return t("affection", {
        hearts: method.affection ?? 0,
        type: method.moveType ? typeLabel(method.moveType, tTypes) : ""
      });
    case "upsideDown":
      return t("upsideDown", { level: method.level ?? 0 });
    case "rain":
      return t("rain", { level: method.level ?? 0 });
    case "partyType":
      return t("partyType", { type: method.partyType ? typeLabel(method.partyType, tTypes) : "", level: method.level ?? 0 });
    case "agileStyleMove":
      return t("agileStyleMove", {
        move: method.move ? moveLabel(method.move) : "",
        count: method.count ?? 0
      });
    case "strongStyleMove":
      return t("strongStyleMove", {
        move: method.move ? moveLabel(method.move) : "",
        count: method.count ?? 0
      });
    case "recoilDamage":
      return t("recoilDamage", { damage: method.damage ?? 0 });
    case "useItemFullMoon":
      return t("useItemFullMoon", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "useItemDay":
      return t("useItemDay", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "useItemNight":
      return t("useItemNight", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "useMove":
      return t("useMove", {
        move: method.move ? moveLabel(method.move) : "",
        count: method.count ?? 0
      });
    case "defeatedBisharp":
      return t("defeatedBisharp", { item: method.item ? itemLabel(method.item, tItems) : "" });
    case "gimmighoulCoins":
      return t("gimmighoulCoins");
    case "levelMultiplayer":
      return t("levelMultiplayer", { level: method.level ?? 0 });
    case "steps":
      return t("steps", { count: method.count ?? 0 });
    case "levelBattle":
      return t("levelBattle", { level: method.level ?? 0 });
    case "unknown":
      return t("unknown");
    default:
      // Exhaustiveness check (item 3c): every EvoMethod["kind"] must have
      // its own case above (verified structurally against evolutionMethods
      // keys in both locales by scripts/verify-evolution.mjs) -- a newly
      // added kind that isn't cased here is a COMPILE ERROR, not a silent
      // "unknown" fallback. Switching over `method.kind` (rather than
      // `method` itself) is what lets TypeScript narrow the default
      // branch's argument to `never` -- narrowing the discriminant
      // property, not the containing object, is how exhaustiveness checks
      // on a `switch (obj.discriminant)` actually work.
      return assertNever(method.kind);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled EvoMethod kind: ${JSON.stringify(value)}`);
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
  const tLocations = useTranslations("locations");
  const tGender = useTranslations("gender");
  const tTypes = useTranslations("types");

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
          const columns = filterChainForGen(
            chainQuery.data!.chain,
            game.gen,
            game.evolutionVersionGroups ?? [game.versionGroupName],
            game.region,
            game.id,
            dexIdsForGame(game)
          );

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
                          <span className="max-w-24 text-center text-xs leading-tight text-ink-faint">
                            {[stage.method, ...(stage.alternatives ?? [])]
                              .map((method) => methodLabel(method, tMethod, tItems, tLocations, tGender, tTypes))
                              .join(` ${tMethod("or")} `)}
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
