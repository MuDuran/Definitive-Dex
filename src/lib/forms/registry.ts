// M16-C review round 2 (fix E): split out of the old monolithic
// src/lib/forms.ts so a client component that only needs registry/dex-
// form/sprite/label resolution (EvolutionChainView, MoveTable) does not
// also pull in mega-availability.json/gigantamax.json/gen6-9.json/the
// Z-A stat-override file (src/lib/forms/battle.ts) or the Z-A learnset
// file (src/lib/forms/learnsets.ts) into its client bundle -- each of
// those is now its OWN module, included in a bundle only when something
// actually imports it. src/lib/forms.ts re-exports everything here for
// server-side callers (the pokemon/[id] page, scripts/verify-*.mjs) that
// don't care about bundle size.
import type { Game, GameId } from "../games.ts";
import type { PokedexId } from "../dex.ts";
import { dexEntry } from "../dex.ts";
import { existsInGame } from "../availability.ts";
import { VERSION_GROUP_GEN } from "../version-groups.ts";
import type { SpriteKey } from "../sprites.ts";
import { spriteKeyForGame } from "../sprites.ts";
import formsRegistryData from "@/data/forms/registry.json";
import formLabelsData from "@/data/forms/labels.json";
import dexFormsData from "@/data/forms/dex-forms.json";
import formAvailabilityExceptionsData from "@/data/forms/form-availability-exceptions.json";
import formSpritesDefault from "@/data/sprites/forms/default.json";
import formSpritesRS from "@/data/sprites/forms/ruby-sapphire.json";
import formSpritesEmerald from "@/data/sprites/forms/emerald.json";
import formSpritesFRLG from "@/data/sprites/forms/firered-leafgreen.json";
import formSpritesDP from "@/data/sprites/forms/diamond-pearl.json";
import formSpritesPlatinum from "@/data/sprites/forms/platinum.json";
import formSpritesHGSS from "@/data/sprites/forms/heartgold-soulsilver.json";
import formSpritesBW from "@/data/sprites/forms/black-white.json";
import formSpritesXY from "@/data/sprites/forms/x-y.json";
import formSpritesORAS from "@/data/sprites/forms/omegaruby-alphasapphire.json";
import formSpritesUSUM from "@/data/sprites/forms/ultra-sun-ultra-moon.json";
import formSpritesBDSP from "@/data/sprites/forms/brilliant-diamond-shining-pearl.json";
import formSpritesSV from "@/data/sprites/forms/scarlet-violet.json";

export type FormKind = "regional" | "partner" | "alternate" | "mega" | "primal" | "gigantamax";
export type FormRegistryRegion = "alola" | "galar" | "hisui" | "paldea";

export interface FormRegistryRow {
  slug: string;
  pokemonId: number;
  speciesId: number;
  kind: FormKind;
  region?: FormRegistryRegion;
  /** True on darmanitan-galar-zen and (M16b-A) 22 more alternate rows --
   * a battle-only form that never appears as its own dex row / form-
   * switch option (see formsForGame below), only in the generalised
   * "battle-only forms" group (battleOnlyFormsForGame, src/lib/forms/
   * battle.ts). */
  battleOnly?: boolean;
  showdownId: string;
  introducedGen: number;
  introducedVersionGroup: string;
  /** Mega rows only: "base" when the species itself is Z-A's dex primary
   * (e.g. Starmie), null/absent otherwise. Not consumed by any resolver
   * below yet -- recorded for the battle-forms UI section (M16-C
   * remaining work) to render a "debuts in Z-A" note. */
  zaDebut?: string | null;
  /** M16b-A: cherrim-sunshine only -- its PokeAPI pokemon-form id (10038)
   * used for sprite lookup (see the "12 buckets" note on formSpriteForGame
   * below); cherrim-sunshine is a PokeAPI pokemon-FORM (pokemonId ===
   * speciesId, 421), not its own variety, so this is the one row that
   * needs a second, forme-level id. */
  formId?: number;
  /** M16b-A: floette-eternal only -- floette-mega's registry counterpart:
   * Eternal Flower Floette's own "base" is this slug, not plain "base",
   * for any UI that needs to compare a battleOnly-adjacent row against
   * its species default. Not consumed by any resolver here yet. */
  baseForm?: string;
  /** M16b-A: true (mimikyu-busted, cramorant-gorging/gulping, morpeko-
   * hangry) when this battleOnly form's types/stats/abilities are 100%
   * IDENTICAL to its base form in every game -- the battle-forms UI
   * should render a "same stats as <base>" line instead of a full
   * type/stat/ability block for these. Mutually exclusive with
   * `dataIdenticalExcept` below (a row never carries both). */
  dataIdentical?: boolean;
  /** M16b-A: cherrim-sunshine only -- identical to its base form (Overcast
   * Form) in every game EXCEPT the games named here, where a real stat
   * override applies (src/data/forms/overrides/legends-arceus.json's
   * `rows`, keyed by showdownId, for legends-arceus). */
  dataIdenticalExcept?: string[];
  /** M16b-A: minior-red only -- six more color slugs (PokeAPI varieties)
   * that share minior-red's exact type/stat/ability data (Bulbapedia: all
   * seven Core colors are cosmetic-only) -- the battle-forms UI should
   * render an "also appears as N colour variants" note (a message key)
   * rather than seven separate rows. */
  cosmeticVariants?: string[];
  /** M16b-A: greninja-battle-bond and rockruff-own-tempo only -- a
   * switchable (non-battleOnly) alternate form whose types/stats/
   * abilities are identical to its base form (obtaining it is a real,
   * documented in-game fact -- e.g. Greninja's Battle Bond ability slot
   * -- but there is nothing to SEE beyond the ability/ownership itself).
   * The form switch should render a hint (a message key) instead of
   * implying a visual/stat difference the player would notice. */
  visuallyIdentical?: boolean;
  label: { key: string };
  /** Mega/Primal/Gigantamax rows only -- the proper-noun display name
   * (PokeAPI names.en), used verbatim in both locales per the brief
   * (mega/Gigantamax names are not translated). */
  displayName?: { en: string; source: string };
}

const FORM_REGISTRY = formsRegistryData as FormRegistryRow[];
const FORM_REGISTRY_BY_SLUG = new Map<string, FormRegistryRow>(FORM_REGISTRY.map((r) => [r.slug, r]));
const FORM_REGISTRY_BY_POKEMON_ID = new Map<number, FormRegistryRow>(FORM_REGISTRY.map((r) => [r.pokemonId, r]));

// M16-C review fix 1: some form-evolutions.json rows key `from.speciesId`
// on a FORM's own PokeAPI pokemonId (10158 = pikachu-starter, 10159 =
// eevee-starter) rather than a national species id -- the only way to
// unambiguously say "this rule is about the Partner form specifically",
// since Partner Pikachu/Eevee share their species' ordinary national id.
export function formRegistryRowByPokemonId(pokemonId: number): FormRegistryRow | null {
  return FORM_REGISTRY_BY_POKEMON_ID.get(pokemonId) ?? null;
}

// M16-C review fix 5: Paldean Tauros' three breeds are NOT all obtainable
// in both Scarlet and Violet, even though Scarlet and Violet share the
// same `paldea` pokedex (dex-forms.json's per-POKEDEX keying has no way
// to express a per-GAME split within one shared dex) -- Bulbapedia
// "Tauros (Pokémon)", revid 4610375, verbatim: "In Scarlet and Violet,
// the Blaze Breed is found exclusively in Pokémon Scarlet, while the
// Aqua Breed is found exclusively in Pokémon Violet. The Combat Breed is
// the most common of the three and is found in both versions." Applied
// as a post-filter in formsForGame below; every other modeled form is
// available in every game that carries its dex row, so this table is
// expected to stay small/exceptional rather than grow into a general
// mechanism.
const VERSION_EXCLUSIVE_FORMS: Partial<Record<string, GameId[]>> = {
  "tauros-paldea-blaze-breed": ["scarlet"],
  "tauros-paldea-aqua-breed": ["violet"]
};

interface DexFormsSpeciesEntry {
  rows: string[];
  primary: string;
}
interface DexFormsFile {
  dexes: Record<string, { species: Record<string, DexFormsSpeciesEntry> }>;
  extra?: Record<string, { slug: string; game: GameId }[]>;
}
const DEX_FORMS = dexFormsData as unknown as DexFormsFile;

// ---------------------------------------------------------------------
// M16b-C: form-availability-exceptions.json (G2 resolver).
//
// src/data/forms/form-availability-exceptions.json's own `_schema` block
// is the authoritative description of the 4 row kinds; this is the
// runtime that consumes it. Per the M16b-B review round 2's ruling (G2):
//   available(form, game) = speciesInGame(game) AND vgReachable(form, game)
//                           AND NOT excluded(form, game)
//   -- with an `includeGames` row overriding BOTH vgReachable and
//   excluded outright for the games it names (an affirmative fact, not
//   just "ordering allows it" -- e.g. Giratina Origin in Brilliant
//   Diamond/Shining Pearl, whose remade original (Diamond/Pearl) lacked
//   it).
// `perGameDefault`/`onlyFormInGame` rows (Deoxys only) are consumed
// separately by perGameDefaultFormSlug below, not by this three-part
// available() gate.
interface FormAvailabilityExceptionRow {
  id: string;
  slug: string;
  kind: "excludeGames" | "includeGames" | "perGameDefault" | "introducedVersionGroupOverride";
  speciesId: number;
  games?: GameId[];
  defaults?: Record<string, string>;
  onlyFormInGame?: Record<string, string>;
  correctedVersionGroup?: string;
  /** Present when this fact additionally requires a DLC pack (tag only,
   * never a gate -- see the M16b-C brief's "dlc is a tag, never a gate"
   * rule); surfaced to the UI by battleOnlyFormsForGame/formsForGame
   * callers via dlcTagForForm below. */
  dlc?: string;
}
// M16b-C review round 2 (F1): `verifiedNoExceptionNeeded` entries can ALSO
// carry a `dlc` tag (Urshifu-rapid-strike/Calyrex-ice/Ogerpon-cornerstone-
// mask/Terapagos-terastal, plus each one's own `alsoAppliesTo` siblings --
// 4 primary slugs + 7 siblings = 11 tagged slugs total) -- these rows have
// NO `games` array at all (unlike `rows[]`'s excludeGames/includeGames/dlc
// combination, which is per-game), because the fact is a permanent "this
// form requires owning the DLC" tag that applies wherever the form is
// otherwise available, not a per-game override.
interface VerifiedNoExceptionRow {
  slug: string;
  dlc?: string;
  alsoAppliesTo?: string[];
}
interface FormAvailabilityExceptionsFile {
  rows: FormAvailabilityExceptionRow[];
  verifiedNoExceptionNeeded?: VerifiedNoExceptionRow[];
}
const FORM_AVAILABILITY_EXCEPTIONS = (formAvailabilityExceptionsData as unknown as FormAvailabilityExceptionsFile).rows;
const EXCEPTIONS_BY_SLUG = new Map<string, FormAvailabilityExceptionRow[]>();
for (const row of FORM_AVAILABILITY_EXCEPTIONS) {
  const list = EXCEPTIONS_BY_SLUG.get(row.slug);
  if (list) list.push(row);
  else EXCEPTIONS_BY_SLUG.set(row.slug, [row]);
}
const PER_GAME_DEFAULT_BY_SPECIES = new Map<number, FormAvailabilityExceptionRow>(
  FORM_AVAILABILITY_EXCEPTIONS.filter((r) => r.kind === "perGameDefault").map((r) => [r.speciesId, r])
);
const VNEN_DLC_BY_SLUG = new Map<string, string>();
// M16b-C review round 2 (F5 follow-up): EVERY `verifiedNoExceptionNeeded`
// entry (33 rows -- not just the 4 `dlc`-tagged ones) is a citation-
// backed confirmation that a slug's plain registry.json
// introducedVersionGroup ALREADY gives the right per-game answer with no
// row needed -- e.g. meowstic-female's entry: "confirmed present in the
// Z-A dex... governed entirely by introducedVersionGroup". That is
// exactly the cross-generation-inheritance behaviour `vgReachable` below
// normally reserves for "mainline" games only (F5's own ruling: an
// explicit-`evolutionVersionGroups` game like Legends: Z-A gets NO
// automatic floor) -- so a VNEN-listed slug is the citation that licenses
// the floor for THAT SPECIFIC slug even under such a game, the same way
// an `includeGames` row licenses one specific game. Without this,
// removing the blanket floor (correctly, per F5, for e.g. Wormadam under
// Brilliant Diamond, which has NO such citation) would ALSO have wrongly
// taken down every one of these 33 already-confirmed-correct slugs
// (Meowstic-F/Indeedee-F/Toxtricity-Low-Key/Hoopa-Unbound/Basculegion-F/
// Oinkologne-F under Legends: Z-A among them) with no citation gap at
// all -- confirmed live during re-verification.
const VNEN_SLUGS = new Set<string>();
for (const row of (formAvailabilityExceptionsData as unknown as FormAvailabilityExceptionsFile).verifiedNoExceptionNeeded ?? []) {
  VNEN_SLUGS.add(row.slug);
  for (const sibling of row.alsoAppliesTo ?? []) VNEN_SLUGS.add(sibling);
  if (!row.dlc) continue;
  VNEN_DLC_BY_SLUG.set(row.slug, row.dlc);
  for (const sibling of row.alsoAppliesTo ?? []) VNEN_DLC_BY_SLUG.set(sibling, row.dlc);
}

// The introduced-version-group a slug is actually OBTAINABLE from --
// registry.json's own `introducedVersionGroup` (PokeAPI's pokemon-form.
// version_group, where the form DATA first appears), unless an
// `introducedVersionGroupOverride` row corrects it (floette-eternal:
// data debuted in x-y, but per Bulbapedia was "not legitimately
// obtainable until Legends: Z-A" -- see fx-022/fx-023).
function obtainableVersionGroup(row: FormRegistryRow): string {
  const override = EXCEPTIONS_BY_SLUG.get(row.slug)?.find((r) => r.kind === "introducedVersionGroupOverride");
  return override?.correctedVersionGroup ?? row.introducedVersionGroup;
}

// M16b-C review correction: the per-generation, IN-GAME-RELEASE-ORDER
// list of version groups, as PokeAPI's own /generation/{n}/ resource
// returns them (its `version_groups` array -- confirmed live 2026-09-14,
// NOT the same order as each version-group's own global numeric `id`,
// which is unreliable even WITHIN one generation: firered-leafgreen's id
// is 21, higher than black-white's 11, despite being 4 generations
// earlier). Only generations 1-7 are listed -- every Gen VIII/IX game in
// games.ts already declares its own explicit `evolutionVersionGroups`
// array (sword/shield, brilliant-diamond/shining-pearl, legends-arceus,
// scarlet/violet, legends-za), so vgReachable below never falls through
// to this table for them; entries here that name a version group with no
// matching `versionGroupName` anywhere in games.ts (colosseum/xd,
// red-green-japan/blue-japan, lets-go-pikachu-lets-go-eevee is used) are
// harmless -- they just never match a real game.
const GENERATION_VERSION_GROUP_ORDER: readonly (readonly string[])[] = [
  ["red-blue", "yellow", "red-green-japan", "blue-japan"],
  ["gold-silver", "crystal"],
  ["ruby-sapphire", "emerald", "firered-leafgreen", "colosseum", "xd"],
  ["diamond-pearl", "platinum", "heartgold-soulsilver"],
  ["black-white", "black-2-white-2"],
  ["x-y", "omega-ruby-alpha-sapphire"],
  ["sun-moon", "ultra-sun-ultra-moon", "lets-go-pikachu-lets-go-eevee"]
];

// True when `versionGroup` is reachable from this game:
//   - when the game declares `evolutionVersionGroups` (a base game plus
//     every DLC/expansion's own version group folded in cumulatively,
//     e.g. Scarlet/Violet's ["scarlet-violet","the-teal-mask","the-
//     indigo-disk"]): plain membership in that array, full stop -- NEVER
//     a generation-floor fallback for these 5 games (SwSh/BDSP/PLA/SV/
//     Z-A), even across generations (M16b-C review round 2 coordinator
//     correction: the previous version of this file's `formExceptionGate`
//     wrongly fell back to a bare `game.gen >= introducedGen` check,
//     which this array exists specifically to replace).
//   - otherwise (every other game): `versionGroup`'s own generation
//     (VERSION_GROUP_GEN, src/lib/version-groups.ts -- the SAME PokeAPI-
//     sourced table src/lib/evolution.ts's methodFromDetail already
//     trusts) decides first -- a version group from a STRICTLY EARLIER
//     generation than the game's own is always reachable (an entire
//     later generation inherits everything earlier ones had; Deoxys,
//     introduced Generation III, is reachable from every Generation IV+
//     game with no per-game curation needed), a STRICTLY LATER
//     generation is never reachable (the form doesn't exist yet). Only
//     when they're the SAME generation does this fall through to
//     GENERATION_VERSION_GROUP_ORDER's real PokeAPI release-order list
//     for that generation (never the raw global versionGroupId, proven
//     unreliable even within one generation -- firered-leafgreen's id is
//     21, higher than black-white's 11) -- reachable when the game's own
//     position in that list is at or after the form's. This is what
//     correctly includes e.g. Castform (introduced "ruby-sapphire",
//     index 0) under Emerald (index 1) and FireRed/LeafGreen (index 2)
//     -- a plain continuing mechanic, not a new-content addition -- while
//     still excluding Necrozma Ultra (introduced "ultra-sun-ultra-moon",
//     index 1) from Sun/Moon (index 0): both Generation VII, but Ultra
//     Sun/Ultra Moon's own index is strictly later. A version group
//     missing from VERSION_GROUP_GEN or its generation's order list
//     (should not happen for any valid registry row) is unreachable from
//     anywhere -- fails closed, never silently permissive.
// M16b-C review round 2 (F5): a game with an explicit `evolutionVersionGroups`
// array, a curated/dex-union/national-cap `availability` rule, or a
// `closedDex` roster (BDSP/PLA/SwSh/SV/Z-A, and Let's Go) has ALREADY
// opted out of the plain "every game in this generation has everything"
// assumption the mainline-game floor below makes -- these games are
// explicitly, individually curated, so a Generation IV forme is NOT
// automatically in a Generation VIII remake/spin-off UNLESS an
// `includeGames` row (or, for a same-generation fact, membership in the
// game's own `evolutionVersionGroups`) says so. The previous version of
// this function applied the cross-generation floor unconditionally,
// which made `includeGames` rows like fx-007/fx-013 (Rotom appliances/
// Giratina Origin under Brilliant Diamond/Shining Pearl) inert --
// deleting them changed nothing, because "diamond-pearl" < game.gen (8)
// already granted it regardless. Confirmed by the review's mutation 6.
function usesExplicitAvailability(game: Game): boolean {
  return !!game.evolutionVersionGroups || !!game.availability || !!game.closedDex;
}

function vgReachable(game: Game, versionGroup: string, slug: string): boolean {
  const formGen = VERSION_GROUP_GEN[versionGroup];
  if (formGen == null) return false;
  if (formGen > game.gen) return false; // never reachable from the future, either kind of game

  if (formGen < game.gen) {
    // Cross-generation: an entire earlier generation's content is
    // unconditionally inherited by a "mainline" game (no
    // evolutionVersionGroups/curated availability/closedDex -- Castform
    // under Emerald/FireRed/LeafGreen, Deoxys under every Gen IV+
    // mainline game). An explicitly-curated game (BDSP/PLA/SwSh/SV/Z-A,
    // Let's Go) gets NO such automatic floor -- an earlier-generation
    // fact needs its own `includeGames` row (formExceptionGate checks
    // that BEFORE ever calling this function) or a
    // `verifiedNoExceptionNeeded` citation confirming the plain
    // introducedVersionGroup is already correct for THIS slug specifically
    // (Meowstic-F/Indeedee-F/Toxtricity-Low-Key/Hoopa-Unbound/etc. under
    // Legends: Z-A/PLA/SV -- 33 citation-confirmed slugs) -- otherwise
    // it is NOT reachable (Wormadam Sandy/Trash have no such row or
    // citation, so they are correctly absent under Brilliant Diamond/
    // Shining Pearl -- a real, reported data gap, not a bug).
    if (!usesExplicitAvailability(game)) return true;
    return VNEN_SLUGS.has(slug);
  }

  // Same generation as the game itself: this is exactly the
  // within-generation precision `evolutionVersionGroups` exists for --
  // applies uniformly whether or not the slug has a VNEN citation, and
  // regardless of mainline-vs-curated (a mainline game simply never has
  // an `evolutionVersionGroups` array, so it always falls to the order
  // table below).
  if (game.evolutionVersionGroups) return game.evolutionVersionGroups.includes(versionGroup);
  const order = GENERATION_VERSION_GROUP_ORDER[game.gen - 1];
  if (!order) return false;
  const formIndex = order.indexOf(versionGroup);
  const gameIndex = order.indexOf(game.versionGroupName);
  if (formIndex === -1 || gameIndex === -1) return false;
  return gameIndex >= formIndex;
}

// M18-1: a `slug: "base"` row (fx-061 is the first one) is keyed by
// `speciesId` -- it names ONE species' own default form specifically,
// never a shared "base" fact across every species. `excludedByException`/
// `includedByException` are called both for real registry slugs (never
// ambiguous -- a registry slug already belongs to exactly one species) and
// for the literal string "base" (formsForGame's 3 "base" call sites); for
// the latter, a row only matches when its own `speciesId` equals the
// species actually being resolved, and a base row with no `speciesId` at
// all is ignored outright (invalid per `_schema`, caught by the
// verify-form-availability.mjs gate, never silently treated as universal).
function excludedByException(slug: string, game: Game, speciesId?: number): boolean {
  return (EXCEPTIONS_BY_SLUG.get(slug) ?? []).some((r) => {
    if (r.kind !== "excludeGames" || !r.games?.includes(game.id)) return false;
    if (slug === "base") return r.speciesId != null && r.speciesId === speciesId;
    return true;
  });
}
function includedByException(slug: string, game: Game, speciesId?: number): boolean {
  return (EXCEPTIONS_BY_SLUG.get(slug) ?? []).some((r) => {
    if (r.kind !== "includeGames" || !r.games?.includes(game.id)) return false;
    if (slug === "base") return r.speciesId != null && r.speciesId === speciesId;
    return true;
  });
}

// The DLC tag (mega-dimension/the-teal-mask/...) an includeGames/
// excludeGames-adjacent exceptions row records for this slug, when this
// exact game is the one that row's `dlc` applies to. Mirrors mega-
// availability.json's own per-row `dlc` field (see BattleFormEntry.dlc,
// src/lib/forms/battle.ts) -- a UI badge, never a gate (M16b-C brief).
// M16b-C review round 2 (F1): reads BOTH `rows[]` (per-game excludeGames/
// includeGames/dlc combinations -- one real case, basculin-white-striped's
// `the-teal-mask` tag on its scarlet/violet games) AND
// `verifiedNoExceptionNeeded[]` (permanent, game-list-free tags -- Urshifu-
// rapid-strike/Calyrex-ice/Ogerpon-cornerstone-mask/Terapagos-terastal and
// each one's siblings). A `rows[]` tag is per-game (only applies to the
// games it names); a `verifiedNoExceptionNeeded` tag has no `games` at all
// -- it is a permanent per-form fact, so it applies unconditionally
// wherever the caller already knows the form is available.
// A `dlc` tag's OWN value is itself a real version-group name (the same
// strings vgReachable/`game.evolutionVersionGroups` already use --
// "the-teal-mask"/"the-isle-of-armor"/"the-crown-tundra"/"the-indigo-
// disk"/"mega-dimension"), so a game whose own `evolutionVersionGroups`
// array does NOT include that value is not actually gated by that DLC at
// all, even when an exceptions row's `games` list happens to include the
// game for an unrelated reason. Found live re-verifying fx-025
// (basculin-white-striped): its `games` list is
// ["legends-arceus","scarlet","violet"] (the includeGames FACT spans all
// three), but its own note is explicit that "`dlc` applies only to the
// scarlet/violet portion of `games` -- legends-arceus is base-game
// Legends: Arceus, not DLC-gated" -- Legends: Arceus's own
// evolutionVersionGroups is `["legends-arceus"]`, which doesn't contain
// "the-teal-mask", so this check filters it out generically (no
// per-slug/per-game special case needed) while leaving scarlet/violet's
// badge (whose own array DOES contain "the-teal-mask") intact. A game
// with no `evolutionVersionGroups` array at all (a "mainline" game) has
// no such array to check against, so the tag is trusted as-is.
export function dlcTagForForm(slug: string, game: Game): string | undefined {
  const row = (EXCEPTIONS_BY_SLUG.get(slug) ?? []).find((r) => r.dlc && r.games?.includes(game.id));
  const dlc = row?.dlc ?? VNEN_DLC_BY_SLUG.get(slug);
  if (!dlc) return undefined;
  if (game.evolutionVersionGroups && !game.evolutionVersionGroups.includes(dlc)) return undefined;
  return dlc;
}

// G2's full available() gate for a single form FACT, independent of
// species-level presence (callers must ALSO check existsInGame -- see
// formsForGame/battleOnlyFormsForGame, both of which do): includeGames
// overrides everything (an affirmative curated fact), else excludeGames
// vetoes, else plain vgReachable decides. Reworked M16b-C review round 2
// (coordinator correction): the previous version defaulted to a bare
// "game.gen >= introducedGen" generation floor for every slug outside a
// small hardcoded Necrozma-only exception -- WRONG per the reviewed
// rule ("never a bare gen >= introducedGen floor"). With
// GENERATION_VERSION_GROUP_ORDER now giving vgReachable a real same-
// generation release-order comparison instead of a brittle exact-VG
// match, the plain vgReachable(game, obtainableVersionGroup(row)) call
// alone already gets BOTH ends right with no per-slug special case:
// Castform (introduced "ruby-sapphire") IS reachable from Emerald/
// FireRed/LeafGreen (later same-generation release order), and Necrozma
// Ultra (introduced "ultra-sun-ultra-moon") is NOT reachable from Sun/
// Moon (earlier same-generation release order) -- confirmed against
// form-availability-exceptions.json's own `verifiedNoExceptionNeeded`
// entries for both cases (necrozma-dusk's entry states "USUM only";
// castform-rainy's entry states no override is needed beyond
// registry.json's introducedVersionGroup at all). No hardcoded slug
// list remains.
export function formExceptionGate(row: FormRegistryRow, game: Game): boolean {
  if (includedByException(row.slug, game)) return true;
  if (excludedByException(row.slug, game)) return false;
  return vgReachable(game, obtainableVersionGroup(row), row.slug);
}

// Deoxys-only (Generation III): the single form each Gen III game holds,
// per fx-001's `defaults` map -- consulted by primaryFormForGame/
// resolveForm BEFORE the ordinary dex-primary/base fallback so e.g.
// ?game=firered defaults to Attack Forme (dex-forms.json's own `primary`
// for hoenn/updated-hoenn is "base", correct for every OTHER Gen III-IX
// game but wrong for FireRed/LeafGreen/Emerald specifically).
function perGameDefaultFormSlug(speciesId: number, game: Game): string | null {
  const row = PER_GAME_DEFAULT_BY_SPECIES.get(speciesId);
  return row?.defaults?.[game.id] ?? null;
}

const FORM_SPRITES_DEFAULT = formSpritesDefault as Record<string, string>;
// M16b-C: widened from 4 to all 12 real PokeAPI form-art sprite buckets
// (src/data/sprites/forms/*.json minus default.json -- see that
// directory's own file list) -- Gen III-V's new alternate/battleOnly
// forms (Deoxys/Castform/Rotom/Giratina/Shaymin/Therians/Kyurem/
// Basculin-blue/...) need their OWN per-game art the same way the 4
// already-wired Gen VI+ buckets did, or every one of them would silently
// render current (SV-era) PokeAPI art under e.g. ?game=ruby-sapphire.
const FORM_SPRITE_FILES: Partial<Record<SpriteKey, Record<string, string>>> = {
  "ruby-sapphire": formSpritesRS as Record<string, string>,
  emerald: formSpritesEmerald as Record<string, string>,
  "firered-leafgreen": formSpritesFRLG as Record<string, string>,
  "diamond-pearl": formSpritesDP as Record<string, string>,
  platinum: formSpritesPlatinum as Record<string, string>,
  "heartgold-soulsilver": formSpritesHGSS as Record<string, string>,
  "black-white": formSpritesBW as Record<string, string>,
  "x-y": formSpritesXY as Record<string, string>,
  "omegaruby-alphasapphire": formSpritesORAS as Record<string, string>,
  "ultra-sun-ultra-moon": formSpritesUSUM as Record<string, string>,
  "brilliant-diamond-shining-pearl": formSpritesBDSP as Record<string, string>,
  "scarlet-violet": formSpritesSV as Record<string, string>
};

// The ordered list of forms (slugs, "base" included when applicable)
// available for this species in this game.
//
// M16b-C review round 2 (coordinator correction): REWRITTEN. The
// previous version used dex-forms.json row PRESENCE as the availability
// gate itself (only excludeGames could ever remove a dex-listed slug;
// includeGames could only ADD a slug when the species had SOME dex
// membership at all) -- wrong per the reviewed G2 rule, and the direct
// cause of the "Deoxys/Rotom/Giratina/rockruff-own-tempo unavailable"
// findings from the first pass. The correct rule, per the coordinator:
//   availability = existsInGame(speciesId, game)   -- species-in-game,
//                    NOT regional-dex membership (Diamond/Platinum/
//                    FireRed/etc. have no `availability` rule at all,
//                    so existsInGame falls back to a flat National-dex
//                    generation cap -- see availability.ts -- which is
//                    exactly why Deoxys, absent from every Sinnoh/Kanto
//                    dex-forms.json row, must still get all 4 formes
//                    there with a base primary)
//                  ∧ formExceptionGate(row, game)  -- vgReachable ∧
//                    ¬excludeGames, with includeGames overriding both
// dex-forms.json is consulted ONLY for per-dex ORDERING/PRIMARY now (as
// the brief's own correction states) -- ordering species that already
// resolved every dex-form row instead of forcing every switchable form
// into game.pokedexes' declared order at all.
export function formsForGame(speciesId: number, game: Game): string[] {
  if (!existsInGame(speciesId, game)) return [];
  // M16b-C (G3, Deoxys only): fx-001's `onlyFormInGame` means the 3
  // Generation III games besides the one holding the default forme have
  // NO in-game way to change form at all (changeable only by trading to
  // a DIFFERENT Gen III game) -- without this early return, the general
  // rule below would offer all 4 Deoxys formes under every Gen III game
  // (each independently vgReachable from "ruby-sapphire", Gen III's
  // first version group), which is correct from Generation IV onward
  // per fx-001's note but wrong within Gen III itself.
  const onlyForm = PER_GAME_DEFAULT_BY_SPECIES.get(speciesId)?.onlyFormInGame?.[game.id];
  if (onlyForm) return [onlyForm];

  const seen = new Set<string>();
  const result: string[] = [];
  const add = (slug: string) => {
    if (!seen.has(slug)) {
      // M16-C review fix 5: a version-exclusive form never appears for a
      // game not in its allowlist (see VERSION_EXCLUSIVE_FORMS).
      const exclusiveTo = VERSION_EXCLUSIVE_FORMS[slug];
      if (exclusiveTo && !exclusiveTo.includes(game.id)) return;
      seen.add(slug);
      result.push(slug);
    }
  };
  // M16b-C review round 2 fix: `kind === "partner"` (Partner Pikachu/
  // Eevee, pikachu-starter/eevee-starter) must ALSO be excluded from the
  // general vgReachable-driven pass below -- they are exclusively a
  // fixed per-game roster addition via the dedicated `extra` block later
  // in this function (scoped to game.id === "lets-go-pikachu"/"lets-go-
  // eevee" directly). Without this exclusion, Pass 2's generic
  // "every OTHER registered form of this species" scan would leak Partner
  // Eevee into any later game with plain Eevee (Scarlet/Violet included)
  // once cross-generation vgReachable correctly started inheriting
  // "lets-go-pikachu-lets-go-eevee" (Generation VII) content forward --
  // caught live via a diagnostic sweep of every game's reachable rows.
  const isSwitchable = (reg: FormRegistryRow | undefined): reg is FormRegistryRow =>
    !!reg && !reg.battleOnly && reg.kind !== "mega" && reg.kind !== "primal" && reg.kind !== "gigantamax" && reg.kind !== "partner";

  // Pass 1: dex-forms.json membership FOR THIS EXACT GAME'S OWN
  // POKEDEXES -- M16b-C review round 2 (R2-1 fix, coordinator ruling): a
  // dex-forms.json row is itself a per-game citation (the revid-pinned
  // Bulbapedia dex-list fixtures each pokedex was built from), so it is
  // affirmative evidence of availability on its own, vetoed only by
  // `excludeGames` -- it must NOT be re-gated through formExceptionGate's
  // vgReachable/includeGames machinery (that machinery is for Pass 2's
  // "no dex row at all" scan below). The previous version called
  // formExceptionGate here too, which -- after the F5 tightening removed
  // vgReachable's automatic cross-generation floor for curated/closedDex/
  // evolutionVersionGroups games -- wrongly demanded an includeGames/
  // verifiedNoExceptionNeeded row for every regional form's OWN dex
  // listing (e.g. every Alolan form under Sword/Shield/Scarlet/Violet,
  // all 16 Legends: Z-A regional forms with a captured learnset block),
  // none of which had ever been curated that way since dex membership
  // was already their evidence. `excludedByException` still applies
  // (e.g. fx-002: Rotom's appliance rows would exist on a shared dex
  // Diamond/Pearl happen to also read, but are excluded there) --
  // excludeGames is the ONE thing that can override even a dex-listed
  // fact, per the reviewed formula's outer `∧ ¬excludeGames`.
  // M16b-C review round 3 (R3-1 fix, final "base" rule from the
  // coordinator): base is available when ANY of the game's dexes
  // supports it -- either a dex-forms.json row literally lists "base",
  // OR the species is a plain member of that dex's own species list
  // (src/data/dex/<id>.json) with NO dex-forms row for it at all there
  // (an older/plainer dex list that was never given per-form rows for
  // this species, e.g. Blueberry's `sandshrew`/`slowpoke`/`qwilfish`
  // rows omit "base" even though the Kantonian form is a genuine
  // Blueberry Pokedex member -- confirmed against Isle of Armor's row
  // for the same species, which gets the shape right). Base is withheld
  // ONLY when EVERY dex of the game that lists the species at all
  // carries a dex-forms row that deliberately excludes "base" (Red-
  // Striped Basculin under Legends: Arceus/Kitakami; every Hisui-
  // exclusive PLA species -- none of THEIR dexes has a plain-membership
  // fallback for the missing base form, unlike Blueberry's Kantonian
  // formes above).
  let speciesListedAnywhere = false;
  let anyBaseEvidence = false;
  for (const pokedexId of game.pokedexes) {
    const dex = DEX_FORMS.dexes[pokedexId];
    const entry = dex?.species[String(speciesId)];
    if (!entry) {
      if (dexEntry(pokedexId, speciesId)) {
        speciesListedAnywhere = true;
        anyBaseEvidence = true;
      }
      continue;
    }
    speciesListedAnywhere = true;
    if (entry.rows.includes("base")) anyBaseEvidence = true;
    for (const slug of entry.rows) {
      if (slug === "base") {
        // M18-1: a literal dex-forms.json "base" row is still vetoable by
        // a species-scoped excludeGames row on the "base" slug (fx-061) --
        // without this check, Basculin's updated-alola dex row (which
        // lists "base" literally) would add it unconditionally here,
        // bypassing the exclusion entirely (the bug this milestone fixes).
        if (!excludedByException("base", game, speciesId)) add("base");
        continue;
      }
      const reg = FORM_REGISTRY_BY_SLUG.get(slug);
      if (!isSwitchable(reg)) continue;
      if (!excludedByException(slug, game)) add(slug);
    }
  }
  // Not yet added via a literal dex-forms "base" row above, but there IS
  // supporting evidence (plain species-list membership with no dex-forms
  // row at all in that specific dex) -- add it now.
  if (anyBaseEvidence && !excludedByException("base", game, speciesId)) add("base");
  const hasAnyDexRow = speciesListedAnywhere;

  // Pass 2: every OTHER registered switchable form of this species, not
  // already covered by dex ordering above, decided purely by
  // formExceptionGate -- this is what makes Rotom's 5 appliances/
  // Giratina Origin/Shaymin Sky/Hoopa Unbound/rockruff-own-tempo (none
  // of which have a dex-forms.json row under every game that legitimately
  // has them) reachable, and what gives Deoxys all 4 formes under every
  // Generation IV+ game (dex-forms.json's only Deoxys rows are "hoenn"/
  // "updated-hoenn", neither of which Diamond/Platinum/BDSP/etc. use).
  for (const reg of formRegistryRowsForSpecies(speciesId)) {
    if (!isSwitchable(reg) || seen.has(reg.slug)) continue;
    if (formExceptionGate(reg, game)) add(reg.slug);
  }

  // LGPE's Partner Pikachu/Eevee (dex-forms.json's `extra` block) --
  // unaffected by the G2 rewrite above (these two have no
  // introducedVersionGroup-gated fact of their own; they are a fixed
  // per-game roster addition, same as before).
  const extra = DEX_FORMS.extra?.["letsgo-kanto"];
  if (extra && (game.pokedexes as string[]).includes("letsgo-kanto")) {
    for (const row of extra) {
      if (row.game !== game.id) continue;
      const reg = FORM_REGISTRY_BY_SLUG.get(row.slug);
      if (reg?.speciesId === speciesId) add(row.slug);
    }
  }

  // M16b-C review round 2 (R2-2 fix): "base" is only implicitly added
  // when NO dex-forms.json row exists for this species in ANY of this
  // game's pokedexes at all (the National-fallback case, e.g. Deoxys
  // under Diamond -- an older/incomplete dex list that was never given a
  // row for this species' forms at all) -- NEVER when a dex row DOES
  // exist for this species here but its own `rows` array deliberately
  // excludes "base". The previous version unconditionally pushed "base"
  // whenever it wasn't already `seen`, which wrongly offered e.g. Red-
  // Striped Basculin under Legends: Arceus (fx-038's own cited quote:
  // "Unobtainable (Red/Blue-Striped Forms)" -- Hisui's dex row is
  // `["basculin-white-striped"]`, deliberately with no "base") and every
  // Hisui-exclusive PLA species (growlithe-hisui, voltorb-hisui, etc.,
  // whose base/non-Hisuian form was never in Hisui at all). An
  // `excludeGames`/`includeGames` row explicitly naming the literal slug
  // "base" (none exist today, but the mechanism generalizes) still wins
  // either way, exactly like any other slug.
  if (!seen.has("base")) {
    if (excludedByException("base", game, speciesId)) {
      // explicit veto -- never add, regardless of hasAnyDexRow
    } else if (includedByException("base", game, speciesId) || !hasAnyDexRow) {
      result.unshift("base");
    }
  }

  // M16b-C review round 2 (R2-N2 nit): "base" leads the switch order
  // whenever it's present, regardless of WHERE a dex row happened to
  // list it (Zygarde's dex-forms.json row is `["zygarde-10","base",
  // "zygarde-complete"]`, Oricorio's is `["oricorio-pom-pom","oricorio-
  // pau","base","oricorio-sensu"]` -- Bulbapedia table order, not a
  // switch-order signal, same reasoning as F3's default-form fix). Every
  // other slug keeps its existing relative order.
  const baseIndex = result.indexOf("base");
  if (baseIndex > 0) {
    result.splice(baseIndex, 1);
    result.unshift("base");
  }

  return result;
}

// The primary (default-displayed) form slug for a species in one specific
// pokedex, or null when the species isn't a member of that pokedex at
// all. A pokedex membership with no modeled form row resolves to "base".
// M16b-C review round 2 (F3): dex-forms.json's own `primary` is Bulbapedia
// PAGE ORDER (whichever forme its dex-list table happens to print first),
// which is real evidence of the default ONLY for `kind: "regional"`/
// `"partner"` rows (the M16 rule those forms were built for -- a region's
// dex genuinely only ever lists its own local forme, so "the row that's
// there" IS the default). For a `kind: "alternate"` row -- these formes
// coexist with the species' own base form in the SAME dex list, and nothing
// about table order encodes which one the game actually defaults to -- the
// species' plain "base" form is the default instead (confirmed for both
// counter-examples: Zygarde defaults to 50% Forme, Oricorio to Baile Style,
// in every game that has them), UNLESS registry.json's `zaDebut`/this
// module's other exceptions machinery says otherwise for that exact game
// (perGameDefault/onlyFormInGame -- consulted by primaryFormForGame
// BEFORE it ever reaches this function, so a species with one of those,
// e.g. Deoxys, never depends on this fallback at all).
export function primaryFormForDex(speciesId: number, pokedexId: PokedexId): string | null {
  const dex = DEX_FORMS.dexes[pokedexId];
  const entry = dex?.species[String(speciesId)];
  if (entry) {
    if (entry.primary === "base") return "base";
    const reg = FORM_REGISTRY_BY_SLUG.get(entry.primary);
    // Guard: only override to "base" when this dex's OWN row list
    // actually includes it as an option -- Hisuian/Kitakami Basculin's
    // row is `["basculin-white-striped"]` with NO "base" at all (there
    // is no Red-Striped Basculin to default to in that dex), so the
    // registered primary must stand even though basculin-white-striped
    // is also `kind: "alternate"`.
    if (reg && reg.kind === "alternate" && entry.rows.includes("base")) return "base";
    return entry.primary;
  }
  return dexEntry(pokedexId, speciesId) ? "base" : null;
}

// The primary form for a game overall: the first of the game's own
// pokedexes (in declared order) that has this species, per
// primaryFormForDex -- falls back to "base" (matches formsForGame's own
// fallback) when the species is in the game's generation but member of
// none of its regional dexes (the National-fallback case already handled
// elsewhere on the page).
// M18-1: when the computed default is "base" but "base" is specifically
// excluded for this species+game (fx-061: Basculin's base/Red-Striped
// form under ultra-moon), the default must fall back to the first slug
// formsForGame actually offers for this game (Blue-Striped) -- never to a
// form that isn't available, and never silently defaulting to an
// unavailable "base" the way primaryFormForDex's own dex-primary lookup
// would otherwise do. When formsForGame is empty (should not happen for a
// species with a registry row, but keeps this total), today's behaviour
// -- returning "base" unchanged -- is preserved rather than inventing a
// slug nothing vouches for.
function fallbackForExcludedBaseDefault(speciesId: number, game: Game, slug: string): string {
  if (slug !== "base" || !excludedByException("base", game, speciesId)) return slug;
  const available = formsForGame(speciesId, game);
  return available.length > 0 ? available[0] : slug;
}

// M18-1 (grid-card fix): a per-dex primary computed WITHOUT a `game` --
// primaryFormForDex above -- can never see a `slug: "base"` exclusion
// (fx-061), because that exclusion is per-game. This is exactly the gap
// the gen/[genId] grid page hit: it calls primaryFormForDex directly (one
// dex, no game), so its card for Basculin under Ultra Moon kept resolving
// "base" (Red-Striped) even after formsForGame/primaryFormForGame/
// resolveForm were all fixed. This wrapper applies the identical
// excluded-base fallback those three already use, but PREFERS a
// replacement slug that this exact dex's own `rows` also lists (falling
// back to formsForGame's first slug when the dex's rows don't help, and
// to the plain dex primary when formsForGame has nothing at all) --
// giving a per-dex caller the same game-aware correctness `formsForGame`/
// `primaryFormForGame` have, without inventing a slug this dex never
// actually lists.
export function primaryFormForDexInGame(speciesId: number, pokedexId: PokedexId, game: Game): string | null {
  const primary = primaryFormForDex(speciesId, pokedexId);
  if (primary == null) return null;
  if (primary !== "base" || !excludedByException("base", game, speciesId)) return primary;
  const available = formsForGame(speciesId, game);
  if (available.length === 0) return primary; // nothing to fall back to -- keep today's "base"
  const dexRows = DEX_FORMS.dexes[pokedexId]?.species[String(speciesId)]?.rows;
  const dexPreferred = dexRows ? available.find((slug) => dexRows.includes(slug)) : undefined;
  return dexPreferred ?? available[0];
}

export function primaryFormForGame(speciesId: number, game: Game): string {
  // M16b-C (G3): a perGameDefault exceptions row (Deoxys only) wins over
  // the ordinary dex-primary/base fallback below -- dex-forms.json's own
  // `primary` for hoenn/updated-hoenn is "base" (correct everywhere
  // EXCEPT the 3 Gen III games that hold a non-base forme by default).
  const forced = perGameDefaultFormSlug(speciesId, game);
  if (forced) return forced;
  for (const pokedexId of game.pokedexes) {
    const primary = primaryFormForDex(speciesId, pokedexId);
    if (primary) return fallbackForExcludedBaseDefault(speciesId, game, primary);
  }
  return fallbackForExcludedBaseDefault(speciesId, game, "base");
}

export interface ResolvedForm {
  slug: string;
  available: boolean;
}

// Resolves a `?form=` query value (or its default, when absent) to a
// concrete form slug plus whether it's actually available in this game.
// Returns null for an unknown slug (the caller should 404) or a slug that
// belongs to a different species. `requestedDexId` is the page's already-
// resolved `?dex=` (or its own game-level fallback); passing it lets the
// default resolve to that dex's own primary form rather than the game's
// first dex, per the brief's F3 rule.
export function resolveForm(
  speciesId: number,
  game: Game,
  formParam: string | null | undefined,
  requestedDexId?: PokedexId
): ResolvedForm | null {
  // M16b-C (G3): a perGameDefault exceptions row (Deoxys) must win over
  // even a requested dex's own primary -- dex-level primary can't
  // distinguish FireRed from LeafGreen (both resolve through the same
  // "hoenn"/"updated-hoenn" dex primary, "base"), but the two hold a
  // DIFFERENT default forme per fx-001.
  const forcedDefault = perGameDefaultFormSlug(speciesId, game);
  // M18-1: the fallback-for-excluded-base rule applies to every branch of
  // the DEFAULT chain (dex-primary and game-primary alike -- a requested
  // dex's own primary can be "base" and excluded exactly the same way the
  // game-wide primary can, e.g. ?dex=updated-alola&game=ultra-moon), but
  // NEVER to an explicit `formParam` -- a caller who asks for
  // ?form=base explicitly must still get "base" back (with
  // available: false, rendering the formNotInGame panel), not a silent
  // substitution.
  // M18-1 (Opus review fix 4): `forcedDefault` participates in this same
  // `||` chain before the fallback wrap below, so a hypothetical future
  // perGameDefault row whose own `defaults[gameId]` is literally "base"
  // (fx-001's today are never "base" for a game where that species' base
  // is separately excluded, so this is dormant, not live) would ALSO be
  // subject to fallbackForExcludedBaseDefault -- by design: a
  // perGameDefault fact is not exempt from a base exclusion just because
  // it's the more specific rule; both express real per-game facts and an
  // excluded base is excluded regardless of which mechanism computed it.
  const defaultSlug =
    forcedDefault ||
    (requestedDexId ? primaryFormForDex(speciesId, requestedDexId) : null) ||
    primaryFormForGame(speciesId, game);
  const slug = formParam || fallbackForExcludedBaseDefault(speciesId, game, defaultSlug);
  // M16b-C: a perGameDefault row (Deoxys) is, by construction, the
  // confirmed-obtainable fact for this exact game -- fx-001 exists
  // precisely because Deoxys IS legitimately catchable in FireRed/
  // LeafGreen/Emerald. formsForGame's own `onlyFormInGame` early return
  // already makes this consistent with the general check below (it
  // returns exactly `[forcedDefault]`), but resolving it directly here
  // avoids a redundant existsInGame + registry scan for the common case
  // and stays correct even if that early return's shape ever changes.
  if (slug === forcedDefault) {
    return { slug, available: true };
  }
  if (slug === "base") {
    return { slug: "base", available: formsForGame(speciesId, game).includes("base") };
  }
  const row = FORM_REGISTRY_BY_SLUG.get(slug);
  if (!row || row.speciesId !== speciesId) return null;
  return { slug, available: formsForGame(speciesId, game).includes(slug) };
}

// The sprite URL for a non-base form under this game: the game's own
// sprite bucket's form sub-bucket (x-y/omegaruby-alphasapphire/ultra-sun-
// ultra-moon/scarlet-violet -- the only 4 with real PokeAPI form art),
// else forms/default.json (current PokeAPI art -- every other game,
// Gen VIII/IX games and Let's Go included, falls through to this, same
// as species art does in sprites.ts), else null.
export function formSpriteForGame(slug: string, game: Game): string | null {
  if (slug === "base") return null;
  const key = spriteKeyForGame(game);
  if (key) {
    const url = FORM_SPRITE_FILES[key]?.[slug];
    if (url) return url;
  }
  return FORM_SPRITES_DEFAULT[slug] ?? null;
}

// The PokeAPI pokemon slug MoveTable should query for a non-base form
// (every modeled form's `slug` IS its PokeAPI variety slug -- seed-
// forms.mjs derived the registry from PokeAPI varieties directly, see
// docs/HANDOFF.md's M16-A note). Folds the old Basculin white-striped
// special case: under legends-arceus, the Hisui dex's primary form for
// Basculin (550) is now "basculin-white-striped" itself (a real
// registry row, kind "alternate"), so the primary-form mechanism alone
// makes MoveTable query the right variety -- no override table needed.
export function formLearnsetVariety(slug: string): string | null {
  if (slug === "base") return null;
  const row = FORM_REGISTRY_BY_SLUG.get(slug);
  if (!row) return null;
  // M16b-C: a `formId` row (cherrim-sunshine only) is a PokeAPI pokemon-
  // FORM, not its own "pokemon" resource (confirmed live: GET /pokemon/
  // cherrim-sunshine is a 404) -- MoveTable's usePokemon(learnsetVariety
  // ?? nationalId) call must fall back to the BASE species record for
  // these, same as HeaderDetails now does (see that component's own
  // comment), or the query 404s outright for this one form.
  if (row.formId) return null;
  return slug;
}

// A form's display label: Mega/Primal/Gigantamax rows use their English
// proper-noun `displayName` in BOTH locales (per the brief -- these are
// proper nouns, not translated); every other kind resolves its
// registry `label.key` through labels.json's cited pt-BR/en pair.
// Returns "" for "base" (callers should not render a form-label chip for
// the base form at all).
interface FormLabelEntry {
  en: string;
  pt: string;
  /** M16b-C: Pumpkaboo/Gourgeist's Size labels (smallSize/largeSize/
   * superSize) only -- labels.json's own schema note: Legends: Z-A
   * renamed "Size" to "Variety" (Bulbapedia "Pumpkaboo (Pokémon)" revid
   * 4611261, cross-checked identical on Gourgeist), with "Super Size"
   * specifically becoming "Jumbo Variety" (not "Super Variety"). "The UI
   * picks `zaVariant` when the active game is legends-za, the top-level
   * en/pt otherwise" -- that note's own words, now wired up here. */
  zaVariant?: { en: string; pt: string };
}

// `gameId` is optional (every OTHER call site -- MoveTable/
// EvolutionChainView -- has no need for the Z-A "Variety" renaming, only
// the pokemon/[id] page's own form switch/title and BattleFormsSection
// do) so this stays a drop-in superset of the pre-M16b-C signature.
export function formLabel(slug: string, locale: "en" | "pt", gameId?: GameId): string {
  if (slug === "base") return "";
  const row = FORM_REGISTRY_BY_SLUG.get(slug);
  if (!row) return slug;
  if (row.displayName && (row.kind === "mega" || row.kind === "primal" || row.kind === "gigantamax")) {
    return row.displayName.en;
  }
  const label = (formLabelsData as unknown as Record<string, FormLabelEntry | undefined>)[row.label.key];
  if (!label) return row.label.key;
  const variant = gameId === "legends-za" ? label.zaVariant : undefined;
  const resolved = variant ?? label;
  return locale === "pt" ? resolved.pt : resolved.en;
}

// Every registry row for a species, in registry order -- used by the
// page to look up a form's own `kind`/`region`/`introducedGen` without a
// second registry scan.
export function formRegistryRowsForSpecies(speciesId: number): FormRegistryRow[] {
  return FORM_REGISTRY.filter((r) => r.speciesId === speciesId);
}

export function formRegistryRow(slug: string): FormRegistryRow | null {
  return FORM_REGISTRY_BY_SLUG.get(slug) ?? null;
}
