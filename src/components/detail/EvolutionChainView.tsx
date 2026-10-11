"use client";

import Image from "next/image";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import type { PokedexId } from "@/lib/dex";
import { useSpecies, useEvolutionChain } from "@/lib/pokeapi/hooks";
import { filterChainForGen, type EvoMethod } from "@/lib/evolution";
// M18-3 (item A, Opus review round 2 fix 2): buildFormOverlay/
// dexIdsForGame and the OverlayStage/OverlayResult types moved to
// src/lib/evolution-overlay.ts (a plain, non-"use client" module) so
// scripts/verify-evolution.mjs can import and exercise the exact same
// overlay logic this component renders, instead of only asserting the
// underlying form-evolutions.json rows' shape. See that file's own
// header comment.
import { dexIdsForGame, buildFormOverlay, type OverlayStage } from "@/lib/evolution-overlay";
// M16-C review round 2 (fix E): imports ONLY the two submodules it
// needs (registry/dex-forms resolution + form-evolutions rows) --
// never "@/lib/forms" itself, which would also pull in
// mega-availability.json/gigantamax.json/gen6-9.json (src/lib/forms/
// battle.ts) and the Z-A learnset file (src/lib/forms/learnsets.ts)
// that this component reads no field of. See src/lib/forms.ts's own
// header comment for the full split.
import { formSpriteForGame, formLabel, formRegistryRow } from "@/lib/forms/registry";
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
// M16b-C: nature slug -> display label, both locales English proper nouns
// (no Bulbapedia-cited pt-BR term exists for nature names anywhere in
// src/data/forms/labels.json, and these are official in-game proper
// nouns, same treatment as Mega/Gigantamax displayName). Falls back to a
// prettified slug for safety, same guard shape as itemLabel/locationLabel.
function natureLabel(slug: string, tNatures: ReturnType<typeof useTranslations>): string {
  return tNatures.has(slug) ? tNatures(slug) : prettify(slug);
}

function methodLabel(
  method: EvoMethod,
  t: ReturnType<typeof useTranslations>,
  tItems: ReturnType<typeof useTranslations>,
  tLocations: ReturnType<typeof useTranslations>,
  tGender: ReturnType<typeof useTranslations>,
  tTypes: ReturnType<typeof useTranslations>,
  tNatures: ReturnType<typeof useTranslations>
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
    // M16-C (item 5): unified replacement for the old separate
    // agileStyleMove/strongStyleMove kinds -- `style` selects which
    // evolutionMethods.useMoveStyle {style} variant renders (Bulbapedia
    // "Agile Style"/"Strong Style" terminology). Sourced only from a
    // form-evolutions.json row via buildFormOverlay below -- evolution.ts's
    // methodFromDetail never produces this kind itself.
    case "useMoveStyle":
      return t("useMoveStyle", {
        move: method.move ? moveLabel(method.move) : "",
        count: method.count ?? 0,
        style: method.style === "agile" ? t("styleAgile") : t("styleStrong")
      });
    // M16-C (item 5): Legends: Z-A's Overqwil mechanic (form-evolutions.json
    // row fe-036) -- "land N hits with <move>" is a materially different
    // requirement from "use the move N times" (useMove), so it gets its
    // own key rather than reusing useMove's wording.
    case "landHitsWithMove":
      return t("landHitsWithMove", {
        move: method.move ? moveLabel(method.move) : "",
        count: method.count ?? 0
      });
    case "recoilDamage":
      // M16b-C: fe-113/fe-114 (Basculegion) render two DIFFERENT lines
      // for the same White-Striped Basculin -> Basculegion recoil-damage
      // requirement -- one per destination gender (fe-113 male ->
      // Basculegion base, fe-114 female -> Basculegion female form) --
      // so a `gender` on this method (only ever set by those two curated
      // rows) must be rendered, not silently dropped.
      return method.gender
        ? t("recoilDamageGender", { damage: method.damage ?? 0, gender: genderLabel(method.gender, tGender) })
        : t("recoilDamage", { damage: method.damage ?? 0 });
    case "levelDusk":
      return t("levelDusk", { level: method.level ?? 0 });
    case "nature":
      return t("nature", {
        level: method.level ?? 0,
        natures: (method.natures ?? []).map((n) => natureLabel(n, tNatures)).join(t("natureListSeparator"))
      });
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
  currentId,
  currentFormSlug,
  locale,
  detailBasePath,
  dex,
  view,
  generationContext,
  artwork
}: {
  stage: OverlayStage;
  game: Game;
  currentId: number;
  // M18-3 (item A): needed so that when a species now renders as MORE
  // THAN ONE card (Basculegion's male/female split -- see
  // isGenderSplitAcrossForms above), only the card matching the page's
  // OWN active form is treated as "this is the page you're on" (no
  // link); the sibling card (the other gender's destination) must still
  // link out, even though it shares the same `currentId` species id.
  currentFormSlug: string;
  locale: "en" | "pt";
  detailBasePath: string;
  dex?: PokedexId;
  view?: "national" | "compatible";
  generationContext?: number;
  /** U1 review item 10: "official" (design-preview only) swaps the card
   * image for official artwork (species id for a base stage, the
   * stage's own form registry pokemonId otherwise), falling back to the
   * same game sprite production always shows on any load error -- same
   * onError-chain pattern as RecordArtwork.tsx. Production never passes
   * this, so it always defaults to "sprite" (byte-identical to pre-U1). */
  artwork: "sprite" | "official";
}) {
  const isForm = stage.formSlug !== "base";
  const sprite = isForm ? (formSpriteForGame(stage.formSlug, game) ?? spriteUrl(stage.speciesId)) : spriteUrl(stage.speciesId);
  const officialId = isForm ? (formRegistryRow(stage.formSlug)?.pokemonId ?? stage.speciesId) : stage.speciesId;
  const official = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${officialId}.png`;
  const [imgSrc, setImgSrc] = useState(artwork === "official" ? official : sprite);
  const content = (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-3 shadow-sm">
      <div className="screen flex h-20 w-20 items-center justify-center rounded-xl">
        <Image
          src={imgSrc}
          unoptimized={imgSrc === sprite}
          alt={stage.name}
          width={64}
          height={64}
          className="h-16 w-16 object-contain"
          onError={() => setImgSrc(sprite)}
        />
      </div>
      <span className="text-sm font-medium capitalize text-ink">
        {stage.name.replace(/-/g, " ")}
      </span>
      {isForm && (
        <span className="rounded-full bg-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
          {formLabel(stage.formSlug, locale)}
        </span>
      )}
    </div>
  );

  if (stage.speciesId === currentId && stage.formSlug === currentFormSlug) {
    return content;
  }

  // M18-3 (item A): link to the CARD'S OWN destination form, not just
  // the bare species -- otherwise Basculegion's two cards (base/male,
  // basculegion-female) would both point at the same `?form`-less page.
  // Every other stage keeps the pre-M18-3 species-only link (unaffected
  // -- `formSlug` for those is always "base" or the sole form a plain
  // form-gated pair resolves to, exactly the destination the card
  // already shows).
  const query = new URLSearchParams(generationContext ? { gen: String(generationContext) } : { game: game.id });
  if (!generationContext && dex) query.set("dex", dex);
  if (!generationContext && view) query.set("view", view);
  if (stage.formSlug !== "base") query.set("form", stage.formSlug);
  const href = `${detailBasePath}/${stage.speciesId}?${query.toString()}`;

  return (
    <Link href={href} className="rounded-xl transition-shadow hover:shadow-md">
      {content}
    </Link>
  );
}

export function EvolutionChainView({
  nationalId,
  game,
  activeFormSlug,
  detailBasePath = "/pokemon",
  dex,
  view,
  generationContext,
  artwork = "sprite"
}: {
  nationalId: number;
  game: Game;
  /** The species' currently active/displayed form on this page (see
   * src/lib/forms.ts's resolveForm) -- "base" for a species with no
   * modeled forms, or when the base form is what's displayed. Drives the
   * form-evolutions overlay's root form (see buildFormOverlay above). */
  activeFormSlug: string;
  detailBasePath?: string;
  dex?: PokedexId;
  view?: "national" | "compatible";
  generationContext?: number;
  /** U1 review item 10: design-preview-only switch to official artwork
   * cards (falls back to the game sprite on load error). Defaults to
   * "sprite" -- production's pre-existing behaviour, unchanged. */
  artwork?: "sprite" | "official";
}) {
  const t = useTranslations("detail");
  const tMethod = useTranslations("evolutionMethods");
  const tItems = useTranslations("items");
  const tLocations = useTranslations("locations");
  const tGender = useTranslations("gender");
  const tTypes = useTranslations("types");
  const tNatures = useTranslations("natures");
  const locale = useLocale() as "en" | "pt";

  const speciesQuery = useSpecies(nationalId);
  const chainQuery = useEvolutionChain(speciesQuery.data?.evolution_chain.url);

  const isPending = speciesQuery.isPending || chainQuery.isPending;
  const isError = speciesQuery.isError || chainQuery.isError;

  if (isPending) {
    return (
      <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{t("evolutionTitle")}</h2>
        <div className="mt-4 flex justify-center gap-6">
          <Skeleton className="h-20 w-20" />
          <Skeleton className="h-20 w-20" />
        </div>
      </section>
    );
  }

  if (isError) {
    return (
      <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{t("evolutionTitle")}</h2>
        <div className="mt-4">
          <ErrorRetry
            onRetry={() => {
              speciesQuery.refetch();
              chainQuery.refetch();
            }}
          />
        </div>
      </section>
    );
  }

  const speciesColumns = filterChainForGen(
    chainQuery.data!.chain,
    game.gen,
    game.evolutionVersionGroups ?? [game.versionGroupName],
    game.region,
    game.id,
    dexIdsForGame(game)
  );
  const { columns, hadGapPrune } = buildFormOverlay(speciesColumns, game, nationalId, activeFormSlug);
  const collapsed = columns.length <= 1 && (columns[0]?.length ?? 0) <= 1;

  // Review round 2 fix D: a chain that collapsed to a lone root because
  // the overlay pruned every child of a FORM-GATED pair (a curation
  // GAP, not a genuine fact) must not render an "Evolution" heading over
  // an otherwise-empty box -- that heading-with-nothing-under-it asserted
  // nothing true, and rendering "does not evolve" instead would be a
  // false statement (item 10). Hide the section ENTIRELY -- no heading
  // either -- in that case. A species whose species-level chain never
  // branches at all (it genuinely never evolves, in any form, in any
  // game) is NOT a gap -- it keeps the pre-M16 heading + "does not
  // evolve" text, unchanged.
  if (collapsed && hadGapPrune) {
    return null;
  }

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">{t("evolutionTitle")}</h2>
      {collapsed ? (
        <p className="mt-4 text-sm text-ink-muted">{t("noEvolution")}</p>
      ) : (
        <div className="mt-4 flex flex-wrap items-start justify-center gap-6">
          {columns.map((stages, colIndex) => (
            <div key={colIndex} className="flex flex-col items-center gap-4">
              {stages.map((stage) => (
                <div key={`${stage.speciesId}-${stage.formSlug}`} className="flex items-center gap-3">
                  {colIndex > 0 && stage.method && (
                    <div className="flex flex-col items-center gap-1 text-ink-muted">
                      <span aria-hidden>→</span>
                      <span className="max-w-24 text-center text-xs leading-tight text-ink-faint">
                        {/* M16b-C: dedupe before joining -- Burmy's 3
                            cloaks (Plant/Sandy/Trash) all evolve via the
                            textually IDENTICAL "Level 20 (female)"
                            method (the cloak is decided by which Burmy
                            you already have, not by anything the
                            evolution method itself encodes), so the
                            allMatches "or" list built for genuinely
                            DIFFERENT conditions (Toxtricity's nature
                            split) must not repeat the same label 3
                            times when multiple matched rows happen to
                            render identically. */}
                        {[...new Set(
                          [stage.method, ...(stage.alternatives ?? [])].map((method) =>
                            methodLabel(method, tMethod, tItems, tLocations, tGender, tTypes, tNatures)
                          )
                        )].join(` ${tMethod("or")} `)}
                      </span>
                      {stage.method.patch && (
                        <span className="rounded-full bg-sunken px-1.5 py-0.5 text-[9px] font-semibold text-ink-faint">
                          {tMethod("patchNote", { patch: stage.method.patch })}
                        </span>
                      )}
                    </div>
                  )}
                  <StageCard
                    stage={stage}
                    game={game}
                    currentId={nationalId}
                    currentFormSlug={activeFormSlug}
                    locale={locale}
                    detailBasePath={detailBasePath}
                    dex={dex}
                    view={view}
                    generationContext={generationContext}
                    artwork={artwork}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
