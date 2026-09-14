"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useSpecies, useEvolutionChain } from "@/lib/pokeapi/hooks";
import { filterChainForGen, type EvoMethod, type EvoStage } from "@/lib/evolution";
import { DEX_DATA } from "@/lib/dex";
import { availableSpeciesIdsForGame } from "@/lib/availability";
// M16-C review round 2 (fix E): imports ONLY the two submodules it
// needs (registry/dex-forms resolution + form-evolutions rows) --
// never "@/lib/forms" itself, which would also pull in
// mega-availability.json/gigantamax.json/gen6-9.json (src/lib/forms/
// battle.ts) and the Z-A learnset file (src/lib/forms/learnsets.ts)
// that this component reads no field of. See src/lib/forms.ts's own
// header comment for the full split.
import {
  formRegistryRowsForSpecies,
  formRegistryRowByPokemonId,
  formSpriteForGame,
  formLabel,
  primaryFormForGame
} from "@/lib/forms/registry";
import { formEvolutionsForGame, allFormEvolutions, type FormEvolutionRow } from "@/lib/forms/evolutions";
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

// ---------------------------------------------------------------------
// M16-C: form-evolutions overlay.
//
// filterChainForGen (evolution.ts) resolves the SPECIES-level chain only
// -- it has no notion of "which form of this species the player actually
// has". This overlay walks that species-level result and, for each
// non-root stage, checks src/data/forms/form-evolutions.json (via
// formEvolutionsForGame) for rows about a given (parent species+form,
// child species) pair.
//
// M16-C REVIEW FIX (round 2, Opus 5 FAIL -- fixes 1/2/3): the first cut
// of this overlay had two defects the reviewer caught with live browser
// evidence: (a) a row with no `from.form` was treated as a WILDCARD
// (matching every parent form), so a base-form-only transition leaked
// onto regional forms (Galarian Meowth wrongly showed BOTH Persian and
// Perrserker); (b) an UNCURATED species-level transition (no row at all
// mentions the pair) was kept unconditionally once found, so Perrserker
// also leaked onto Kantonian Meowth (PokeAPI's own detail is tagged to
// the Galar variety, but nothing here read that tag); (c) the chain ROOT
// always inherited the PAGE's active form even when the root was a
// different, unrelated species (Pichu rendered with Alolan Raichu's
// sprite on /pokemon/26?game=sun).
//
// FINAL coordinator ruling (supersedes every prior "catch-all"/"claimed
// by another form" heuristic this file went through during review): the
// M16-B data owner adds an explicit BASE row (no `from.form`) for every
// form-gated (parent-species, child-species) pair that needs one, so the
// runtime rule is purely PER-PAIR, symmetric between base and non-base
// parents:
//   1. A (parent-species, child-species) pair with NO form-evolutions
//      row AT ALL, in ANY game (see allFormEvolutions -- NOT the
//      game-filtered formEvolutionsForGame) -> the species-level PokeAPI
//      chain, completely unchanged from before M16 (this is the ONLY
//      case that ever consults `stage.method`, the pre-existing
//      species-level result).
//   2. A pair with >= 1 row in ANY game (a "form-gated" pair) -> ROWS
//      FOR *THIS* GAME ONLY decide it, for a base parent exactly the
//      same as a non-base one; the species-level chain is NEVER
//      consulted for a form-gated pair, even when the parent is base
//      (this is what stops Perrserker leaking onto Kantonian Meowth --
//      the pair (52,863) has a row, fe-020, so base Meowth must find
//      its OWN matching row too, not fall back to PokeAPI's form-blind
//      chain) and, per review round 2 fix B, even when a row exists for
//      the pair in SOME OTHER game but not this one (a form-gated pair
//      with no row for the CURRENT game renders nothing for that
//      child -- it must never revert to the form-blind species chain
//      just because this particular game lacks a curated row). A row
//      matches when its `from` names the parent's exact effective form
//      -- a BASE parent matches a row with NO `from.form`; a non-base
//      parent matches a row whose `from.form` (or, for the two "cannot
//      evolve" rows, pokemonId) resolves to that exact form. A matched
//      `to: null` row -> confirmed "does not evolve". The matched row's
//      `to.form` (review round 2 fix A -- a literal "base" is a valid
//      value, and a MISSING `to.form` also defaults to "base", NEVER to
//      a guessed `primaryFormForGame`) gives the child's form. No row
//      matches the parent's form -> render NOTHING for that child
//      (never guess, never claim "does not evolve") -- this is a gap
//      for a completeness gate to catch (scripts/verify-capabilities.mjs
//      for non-base parents; the M16-B data owner's own gate for base
//      ones), not for the UI to paper over.
//   3. Review round 2 fix C: the page's OWN species is anchored to its
//      active (possibly-switched) `?form=` WHEREVER it sits in the
//      chain -- root, mid-chain, or leaf -- not only when it happens to
//      be the chain root. Every ANCESTOR between the true chain root and
//      the page's species is then derived BACKWARDS from that anchor:
//      walking up the parent chain, each ancestor's effective form is
//      read off the `from` side of whichever row's `to` (across ANY
//      game, preferring a row valid for the CURRENT game when more than
//      one qualifies -- see resolveAncestorForm) produced the child's
//      already-known (species, form). This is what makes
//      /pokemon/53?game=sword (Persian, non-root) show the Kantonian
//      Meowth leg that actually reaches Persian instead of whatever
//      `primaryFormForGame` would have guessed for Meowth (Galarian, the
//      dex primary) -- which reaches Perrserker, not Persian. Every
//      OTHER (off-path, sibling) stage still starts at its own
//      `primaryFormForGame`/rule-2 resolution, unaffected by the anchor.
interface OverlayStage extends EvoStage {
  /** The concrete form slug ("base" or a registry slug) this stage
   * should render as -- sprite, form-label chip, and (via the matched
   * row, when one exists) the method reaching it. */
  formSlug: string;
}

interface OverlayResult {
  columns: OverlayStage[][];
  /** True when at least one child of a FORM-GATED pair (base or
   * non-base parent alike) was pruned because no row licensed the
   * parent's exact form (rule 2's "no row matches" case). This is a
   * genuine curation GAP, not a confirmed "does not evolve" fact -- the
   * caller must never render the `noEvolution` message when this is
   * true, since that would be a false statement. The gap itself is
   * surfaced by a completeness gate (scripts/verify-capabilities.mjs for
   * non-base parents, the M16-B data owner's own gate for base ones),
   * not by the UI. */
  hadGapPrune: boolean;
}

// Resolves a form-evolutions row's `from`/`to`.form value -- a REGION KEY
// (matches a regional-form registry row's own `region` field, e.g.
// "galar"/"hisui"/"alola"/"paldea") OR a SLUG or slug-SUFFIX (e.g.
// "white-striped" for basculin-white-striped, an "alternate"-kind row
// with no `region` at all) -- to the concrete registered slug for this
// species. Returns "base" when `form` itself is undefined/unresolvable
// (also used as the trivial "no form" comparison value).
function resolveRowFormSlug(speciesId: number, form: string | undefined): string {
  if (!form) return "base";
  const rows = formRegistryRowsForSpecies(speciesId);
  // `form` matches a REGION key ("alola"/"galar"/"hisui"/"paldea"), a
  // KIND value (e.g. "partner" -- fe-067/fe-068's current shape,
  // {speciesId, form: "partner"}, no region of their own), or a bare
  // slug/slug-suffix (e.g. "white-striped").
  const match = rows.find((r) => r.region === form || r.kind === form || r.slug === form || r.slug.endsWith(`-${form}`));
  return match ? match.slug : "base";
}

// The species id a row's `from` refers to -- resolving a form's own
// PokeAPI pokemonId (fe-067/fe-068) to its national species id when
// keyed that way, else the `from.speciesId` as-is.
function fromSpeciesId(from: { speciesId: number }): number {
  return formRegistryRowByPokemonId(from.speciesId)?.speciesId ?? from.speciesId;
}

// True when `row.from` names EXACTLY (parentSpeciesId, parentForm) --
// either via a form's own pokemonId (unambiguous) or a real national id
// plus a resolved `from.form` string. A row with NO `from.form` at all
// (and not pokemonId-keyed) means the BASE form and ONLY the base form
// (rule 2 above) -- no catch-all, no guessing.
function rowAppliesToForm(
  from: { speciesId: number; form?: string },
  parentSpeciesId: number,
  parentForm: string
): boolean {
  const asForm = formRegistryRowByPokemonId(from.speciesId);
  if (asForm) return asForm.speciesId === parentSpeciesId && asForm.slug === parentForm;
  if (from.speciesId !== parentSpeciesId) return false;
  if (!from.form) return parentForm === "base";
  return resolveRowFormSlug(parentSpeciesId, from.form) === parentForm;
}

// The parent's effective form implied by a row's `from` side -- a form's
// own pokemonId (unambiguous), else a resolved `from.form` string, else
// (no `from.form` at all) "base". Shared by the forward per-game matcher
// (rowAppliesToForm, boolean form) and the backward ancestor resolver
// below (this one, value form) -- kept separate because the forward
// matcher must compare against an ALREADY-KNOWN parent form while the
// backward resolver DERIVES the parent form from the row itself.
function parentFormOfRow(from: { speciesId: number; form?: string }, parentSpeciesId: number): string {
  const asForm = formRegistryRowByPokemonId(from.speciesId);
  if (asForm) return asForm.slug;
  return resolveRowFormSlug(parentSpeciesId, from.form);
}

// Review round 2 fix C: given a child's already-known (speciesId, form)
// -- the page's own anchored species, or an ancestor resolved on a
// previous iteration of the backward walk -- finds the row that
// produced it from `parentSpeciesId` and returns that row's implied
// parent form + method. Searches EVERY game's rows (allFormEvolutions),
// not just the current game's: the page's active form can be one this
// specific game has no curated row for at all (e.g. base Raichu under
// Sun -- no Sun-specific "outside of Alola" row exists, only Sword/
// Shield/Scarlet/Violet/LGPE's fe-069 and Legends:Z-A's fe-069b do, yet
// the mechanic itself -- Thunder Stone outside Alola -- is the same one;
// the form switcher already lets a page show ANY modeled form of a
// species under ANY game regardless of whether that exact form is
// "natively" reachable there, and the evolution arrow into a
// user-forced form follows the same principle). When more than one game
// has a qualifying row, a row valid for the CURRENT game is preferred
// (keeps the common case -- an ancestor on the path within its own
// game's curated rows -- using that exact game's row and citation).
// Returns null when no row anywhere reaches this exact child form from
// this parent species (the pair may still be form-gated for a
// DIFFERENT child form, or not gated at all).
function resolveAncestorForm(
  childId: number,
  childForm: string,
  parentSpeciesId: number,
  game: Game
): { parentForm: string; method: FormEvolutionRow["method"] } | null {
  const candidates = allFormEvolutions().filter(
    (r) =>
      r.to !== null &&
      r.to.speciesId === childId &&
      fromSpeciesId(r.from) === parentSpeciesId &&
      resolveRowFormSlug(childId, r.to.form) === childForm
  );
  if (candidates.length === 0) return null;
  // M16b-C: Basculegion (902) has THREE rows resolving to the exact same
  // (parent 550/white-striped, child 902/"base") pair -- fe-064 (a
  // pre-M16b row with no `to.form` and no `method.gender`, predating the
  // M16b-A gender split) alongside fe-113 (the M16b-B gender-specific
  // "base"/male row). Both are valid-for-game candidates, so a plain
  // `.find()` in file order picked fe-064 first and silently dropped
  // fe-113's `gender: "male"` field -- the exact same class of bug the
  // Toxtricity `allMatches` fix addressed for the OFF-PATH render, but
  // this is the ANCHORED path (the page's own species), which must
  // still resolve to exactly ONE method, not a joined list. Prefer a
  // candidate whose method carries a `gender` field (strictly more
  // specific/informative for the SAME transition) over one that
  // doesn't, before falling back to plain file order.
  const withGender = candidates.filter((r) => "gender" in r.method && r.method.gender != null);
  const pool = withGender.length > 0 ? withGender : candidates;
  const chosen = pool.find((r) => r.games.includes(game.id)) ?? pool[0];
  return { parentForm: parentFormOfRow(chosen.from, parentSpeciesId), method: chosen.method };
}

function buildFormOverlay(
  columns: EvoStage[][],
  game: Game,
  pageSpeciesId: number,
  pageFormSlug: string
): OverlayResult {
  const rows = formEvolutionsForGame(game);
  const stageById = new Map<number, EvoStage>();
  for (const stages of columns) {
    for (const stage of stages) stageById.set(stage.speciesId, stage);
  }

  const effectiveForm = new Map<number, string>();
  // The method for the INCOMING edge into a pre-seeded node (an ancestor
  // on the root->page-species path, or the page species itself when it
  // isn't the root) -- computed once by the backward walk below so the
  // forward pass can render it directly instead of re-deriving it (which
  // could disagree, e.g. pick a different game's row than the one the
  // backward walk actually anchored to).
  const forcedMethod = new Map<number, FormEvolutionRow["method"]>();

  // Review round 2 fix C: anchor the page's own species to its active
  // form WHEREVER it sits in the chain, then walk backwards to the true
  // root, deriving each ancestor's effective form from the row that
  // reaches the already-known child (species, form) below it.
  if (stageById.has(pageSpeciesId)) {
    effectiveForm.set(pageSpeciesId, pageFormSlug);
    let childId = pageSpeciesId;
    let childForm = pageFormSlug;
    let parentId = stageById.get(pageSpeciesId)!.parentSpeciesId;
    while (parentId != null) {
      const resolved = resolveAncestorForm(childId, childForm, parentId, game);
      const parentForm = resolved ? resolved.parentForm : primaryFormForGame(parentId, game);
      if (resolved) forcedMethod.set(childId, resolved.method);
      effectiveForm.set(parentId, parentForm);
      childId = parentId;
      childForm = parentForm;
      const parentStage = stageById.get(parentId);
      parentId = parentStage ? parentStage.parentSpeciesId : null;
    }
  }

  const prunedIds = new Set<number>();
  const result: OverlayStage[][] = [];
  let hadGapPrune = false;

  for (const stages of columns) {
    const kept: OverlayStage[] = [];
    for (const stage of stages) {
      const parentId = stage.parentSpeciesId;

      if (parentId != null && prunedIds.has(parentId)) {
        prunedIds.add(stage.speciesId);
        continue;
      }

      if (parentId == null) {
        // A root already anchored by the backward walk (it IS the page
        // species, e.g. the ordinary case where the page species is the
        // chain root) keeps that form; any other root (e.g. Pichu, when
        // the page species is Raichu) starts at its own dex primary.
        const formSlug = effectiveForm.get(stage.speciesId) ?? primaryFormForGame(stage.speciesId, game);
        effectiveForm.set(stage.speciesId, formSlug);
        kept.push({ ...stage, formSlug });
        continue;
      }

      // Fix C: this node is on the root->page-species path (the page's
      // own species, or an ancestor between it and the root) -- its
      // form and incoming method were already pinned by the backward
      // walk above. Render them directly; never re-run rule 1/2 gap
      // logic on a node the anchor has already resolved (that logic is
      // for the OTHER, off-path stages only).
      if (stage.speciesId === pageSpeciesId || forcedMethod.has(stage.speciesId)) {
        const formSlug = effectiveForm.get(stage.speciesId)!;
        const forced = forcedMethod.get(stage.speciesId);
        const method = forced ? (forced as unknown as EvoMethod) : stage.method;
        kept.push({ ...stage, method, formSlug });
        continue;
      }

      const parentForm = effectiveForm.get(parentId) ?? primaryFormForGame(parentId, game);

      // A matched "cannot evolve" row (`to: null`) prunes every child of
      // this (parent, form) and IS a confirmed "does not evolve" fact
      // (never a gap) -- e.g. Partner Pikachu's fe-067.
      const cannotEvolveRow = rows.find((r) => r.to === null && rowAppliesToForm(r.from, parentId, parentForm));
      if (cannotEvolveRow) {
        prunedIds.add(stage.speciesId);
        continue;
      }

      // Rule 1: does ANY row, in ANY game (fix B -- NOT just this game),
      // target this exact child from this exact parent species (for any
      // form)? If not, this pair is genuinely uncurated everywhere --
      // fall straight through to the species-level chain's own
      // already-resolved method, completely unchanged from before M16
      // (an "unknown" species-level method -- the 4 retired evolution.ts
      // rules -- Sirfetch'd/Runerigus/Wyrdeer/Overqwil-PLA, see
      // evolution.ts's own comments -- is still pruned, as it always
      // was).
      const isPairGatedAnyGame = allFormEvolutions().some(
        (r) => r.to !== null && r.to.speciesId === stage.speciesId && fromSpeciesId(r.from) === parentId
      );

      if (!isPairGatedAnyGame) {
        if (stage.method?.kind === "unknown") {
          prunedIds.add(stage.speciesId);
          continue;
        }
        const childForm = primaryFormForGame(stage.speciesId, game);
        effectiveForm.set(stage.speciesId, childForm);
        kept.push({ ...stage, formSlug: childForm });
        continue;
      }

      // Rule 2: a form-gated pair -- ONLY rows valid for THIS game
      // decide it (fix B), for base and non-base parents alike; the
      // species-level chain is never consulted here, and a pair gated
      // in some OTHER game but not this one is a gap for THIS game, not
      // a fallback to the form-blind species chain.
      const rowsForPair = rows.filter(
        (r) => r.to !== null && r.to.speciesId === stage.speciesId && fromSpeciesId(r.from) === parentId
      );

      if (rowsForPair.length === 0) {
        prunedIds.add(stage.speciesId);
        hadGapPrune = true;
        continue;
      }

      // M16b-C: Toxtricity (fe-109/fe-110) is the first NATURE-split
      // pair -- both rows share the SAME `from` (no `from.form`, i.e.
      // "base Toxel") but lead to DIFFERENT `to.form` values (base/Amped
      // vs low-key), so more than one row can legitimately match the
      // SAME parent form here, unlike every other form-gated pair this
      // overlay was built for (one parent form -> one specific child
      // form). The stage/columns model is keyed by species id ONLY (one
      // card per species per column, see the render loop's `key={stage.
      // speciesId}`), so rendering two full SEPARATE Toxtricity cards
      // would need a deeper restructure this milestone doesn't attempt.
      // Instead: render the FIRST match's form/sprite as the card (base/
      // Amped, arbitrary but consistent with primaryFormForGame's own
      // convention of preferring "base") and fold every OTHER matching
      // row's method into `alternatives` -- the existing "X or Y" method
      // line (see the render loop below, already built for the Kubfu ->
      // Urshifu tower-choice case) so the OTHER destination's condition
      // is still disclosed in full, not silently dropped like a plain
      // `.find()` would have done.
      // M16b-C: Basculegion (902) additionally has a pre-M16b row
      // (fe-064, `to.form` absent, method has no `gender`) that resolves
      // to the SAME child form ("base") as the newer, gender-specific
      // fe-113 -- a genuine duplicate for that one child form, not a
      // second real destination the way Toxtricity's nature split is.
      // Group matches by their RESOLVED child form first: within a
      // group that has any gender-bearing row, keep only those (drops
      // fe-064 wherever fe-113/fe-114 already cover its exact child
      // form); a group with no gender-bearing row is kept as-is. Groups
      // for genuinely DIFFERENT child forms (Toxtricity) are untouched.
      const rawMatches = rowsForPair.filter((r) => rowAppliesToForm(r.from, parentId, parentForm));
      const matchesByChildForm = new Map<string, typeof rawMatches>();
      for (const r of rawMatches) {
        const cf = r.to ? resolveRowFormSlug(stage.speciesId, r.to.form) : "__no-to__";
        const list = matchesByChildForm.get(cf);
        if (list) list.push(r);
        else matchesByChildForm.set(cf, [r]);
      }
      const allMatches = [...matchesByChildForm.values()].flatMap((group) => {
        const withGender = group.filter((r) => "gender" in r.method && r.method.gender != null);
        return withGender.length > 0 ? withGender : group;
      });
      const matched = allMatches[0];
      if (matched && matched.to) {
        // Fix A: the child's form comes ONLY from the row's own
        // `to.form` (a literal "base" is valid data; a MISSING
        // `to.form` also resolves to "base" via resolveRowFormSlug's
        // own `!form` fallback) -- never a guessed `primaryFormForGame`.
        const childForm = resolveRowFormSlug(stage.speciesId, matched.to.form);
        effectiveForm.set(stage.speciesId, childForm);
        const alternatives = allMatches.slice(1).map((r) => r.method as unknown as EvoMethod);
        kept.push({
          ...stage,
          method: matched.method as unknown as EvoMethod,
          alternatives: alternatives.length > 0 ? alternatives : undefined,
          formSlug: childForm
        });
        continue;
      }

      // No row licenses the parent's current form -- render NOTHING
      // (never guess, never claim "does not evolve") and flag the gap;
      // the completeness gates (scripts/verify-capabilities.mjs for
      // non-base parents, the M16-B data owner's own gate for base ones)
      // are what actually surface this to developers.
      prunedIds.add(stage.speciesId);
      hadGapPrune = true;
    }
    if (kept.length > 0) result.push(kept);
  }
  return { columns: result, hadGapPrune };
}

function StageCard({
  stage,
  game,
  currentId,
  locale
}: {
  stage: OverlayStage;
  game: Game;
  currentId: number;
  locale: "en" | "pt";
}) {
  const isForm = stage.formSlug !== "base";
  const sprite = isForm ? (formSpriteForGame(stage.formSlug, game) ?? spriteUrl(stage.speciesId)) : spriteUrl(stage.speciesId);
  const content = (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-3 shadow-sm">
      <div className="screen flex h-20 w-20 items-center justify-center rounded-xl">
        <Image
          src={sprite}
          alt={stage.name}
          width={64}
          height={64}
          className="h-16 w-16 object-contain"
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
  game,
  activeFormSlug
}: {
  nationalId: number;
  game: Game;
  /** The species' currently active/displayed form on this page (see
   * src/lib/forms.ts's resolveForm) -- "base" for a species with no
   * modeled forms, or when the base form is what's displayed. Drives the
   * form-evolutions overlay's root form (see buildFormOverlay above). */
  activeFormSlug: string;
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
                <div key={stage.speciesId} className="flex items-center gap-3">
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
                  <StageCard stage={stage} game={game} currentId={nationalId} locale={locale} />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
