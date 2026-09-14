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
import type { SpriteKey } from "../sprites.ts";
import { spriteKeyForGame } from "../sprites.ts";
import formsRegistryData from "@/data/forms/registry.json";
import formLabelsData from "@/data/forms/labels.json";
import dexFormsData from "@/data/forms/dex-forms.json";
import formSpritesDefault from "@/data/sprites/forms/default.json";
import formSpritesXY from "@/data/sprites/forms/x-y.json";
import formSpritesORAS from "@/data/sprites/forms/omegaruby-alphasapphire.json";
import formSpritesUSUM from "@/data/sprites/forms/ultra-sun-ultra-moon.json";
import formSpritesSV from "@/data/sprites/forms/scarlet-violet.json";

export type FormKind = "regional" | "partner" | "alternate" | "mega" | "primal" | "gigantamax";
export type FormRegistryRegion = "alola" | "galar" | "hisui" | "paldea";

export interface FormRegistryRow {
  slug: string;
  pokemonId: number;
  speciesId: number;
  kind: FormKind;
  region?: FormRegistryRegion;
  /** True only for darmanitan-galar-zen: a battle-only form that never
   * appears as its own dex row / form-switch option. */
  battleOnly?: boolean;
  showdownId: string;
  introducedGen: number;
  introducedVersionGroup: string;
  /** Mega rows only: "base" when the species itself is Z-A's dex primary
   * (e.g. Starmie), null/absent otherwise. Not consumed by any resolver
   * below yet -- recorded for the battle-forms UI section (M16-C
   * remaining work) to render a "debuts in Z-A" note. */
  zaDebut?: string | null;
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

const FORM_SPRITES_DEFAULT = formSpritesDefault as Record<string, string>;
const FORM_SPRITE_FILES: Partial<Record<SpriteKey, Record<string, string>>> = {
  "x-y": formSpritesXY as Record<string, string>,
  "omegaruby-alphasapphire": formSpritesORAS as Record<string, string>,
  "ultra-sun-ultra-moon": formSpritesUSUM as Record<string, string>,
  "scarlet-violet": formSpritesSV as Record<string, string>
};

// The ordered list of forms (slugs, "base" included when applicable)
// available for this species in this game: the union, in first-seen
// order over game.pokedexes, of each pokedex's dex-forms row for the
// species -- or, when a pokedex contains the species with NO modeled
// form row at all, a bare "base" contribution (the species is a member
// of that dex's plain species list, e.g. src/data/dex/*.json, and has no
// registered alternate form there). Battle-only rows (darmanitan-galar-
// zen) never appear here. LGPE's Partner Pikachu/Eevee are appended from
// dex-forms.json's `extra` block for the matching game.
export function formsForGame(speciesId: number, game: Game): string[] {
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
  for (const pokedexId of game.pokedexes) {
    const dex = DEX_FORMS.dexes[pokedexId];
    const entry = dex?.species[String(speciesId)];
    if (entry) {
      for (const slug of entry.rows) {
        if (slug !== "base") {
          const reg = FORM_REGISTRY_BY_SLUG.get(slug);
          // Battle-only rows (darmanitan-galar-zen) and battle forms
          // (Mega/Primal/Gigantamax -- some dex-forms rows, e.g. Galar's
          // Meowth row, list a gmax slug alongside its ordinary forms)
          // are never a switchable dex-form option; battleFormsForGame
          // is their own, separate resolver.
          if (reg?.battleOnly || reg?.kind === "mega" || reg?.kind === "primal" || reg?.kind === "gigantamax") continue;
        }
        add(slug);
      }
    } else if (dexEntry(pokedexId, speciesId)) {
      add("base");
    }
  }
  const extra = DEX_FORMS.extra?.["letsgo-kanto"];
  if (extra && (game.pokedexes as string[]).includes("letsgo-kanto")) {
    for (const row of extra) {
      if (row.game !== game.id) continue;
      const reg = FORM_REGISTRY_BY_SLUG.get(row.slug);
      if (reg?.speciesId === speciesId) add(row.slug);
    }
  }
  return result;
}

// The primary (default-displayed) form slug for a species in one specific
// pokedex, or null when the species isn't a member of that pokedex at
// all. A pokedex membership with no modeled form row resolves to "base".
export function primaryFormForDex(speciesId: number, pokedexId: PokedexId): string | null {
  const dex = DEX_FORMS.dexes[pokedexId];
  const entry = dex?.species[String(speciesId)];
  if (entry) return entry.primary;
  return dexEntry(pokedexId, speciesId) ? "base" : null;
}

// The primary form for a game overall: the first of the game's own
// pokedexes (in declared order) that has this species, per
// primaryFormForDex -- falls back to "base" (matches formsForGame's own
// fallback) when the species is in the game's generation but member of
// none of its regional dexes (the National-fallback case already handled
// elsewhere on the page).
export function primaryFormForGame(speciesId: number, game: Game): string {
  for (const pokedexId of game.pokedexes) {
    const primary = primaryFormForDex(speciesId, pokedexId);
    if (primary) return primary;
  }
  return "base";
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
  const slug =
    formParam ||
    (requestedDexId ? primaryFormForDex(speciesId, requestedDexId) : null) ||
    primaryFormForGame(speciesId, game);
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
  return FORM_REGISTRY_BY_SLUG.has(slug) ? slug : null;
}

// A form's display label: Mega/Primal/Gigantamax rows use their English
// proper-noun `displayName` in BOTH locales (per the brief -- these are
// proper nouns, not translated); every other kind resolves its
// registry `label.key` through labels.json's cited pt-BR/en pair.
// Returns "" for "base" (callers should not render a form-label chip for
// the base form at all).
export function formLabel(slug: string, locale: "en" | "pt"): string {
  if (slug === "base") return "";
  const row = FORM_REGISTRY_BY_SLUG.get(slug);
  if (!row) return slug;
  if (row.displayName && (row.kind === "mega" || row.kind === "primal" || row.kind === "gigantamax")) {
    return row.displayName.en;
  }
  const label = (formLabelsData as unknown as Record<string, { en: string; pt: string } | undefined>)[row.label.key];
  if (!label) return row.label.key;
  return locale === "pt" ? label.pt : label.en;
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
