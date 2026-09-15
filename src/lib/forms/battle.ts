// M16-C review round 2 (fix E): split out of the old monolithic
// src/lib/forms.ts -- mega-availability.json/gigantamax.json/gen6-9.json/
// the Z-A stat-override file are only needed for battle-form (Mega/
// Primal/Gigantamax) resolution, which the detail PAGE (a server
// component -- src/app/[locale]/pokemon/[id]/page.tsx) already resolves
// server-side into slim BattleFormsSection props. Neither
// EvolutionChainView nor MoveTable (the two client components that still
// import from src/lib/forms) needs anything in this file, so keeping it
// separate from ./registry.ts and ./evolutions.ts keeps those two
// client bundles free of this data.
import type { Game } from "../games.ts";
import type { ModernStats, GenAbility } from "../gen-data.ts";
import formsGen3 from "@/data/forms/gen3.json";
import formsGen4 from "@/data/forms/gen4.json";
import formsGen5 from "@/data/forms/gen5.json";
import formsGen6 from "@/data/forms/gen6.json";
import formsGen7 from "@/data/forms/gen7.json";
import formsGen8 from "@/data/forms/gen8.json";
import formsGen9 from "@/data/forms/gen9.json";
import zaFormOverridesData from "@/data/forms/overrides/legends-za.json";
import plaFormOverridesData from "@/data/forms/overrides/legends-arceus.json";
import megaAvailabilityData from "@/data/forms/mega-availability.json";
import gigantamaxData from "@/data/forms/gigantamax.json";
import { formRegistryRow, formRegistryRowsForSpecies, formExceptionGate, dlcTagForForm } from "./registry.ts";
import type { FormRegistryRow } from "./registry.ts";
import { existsInGame } from "../availability.ts";
import type { Generation } from "../games.ts";

interface FormGenEntry {
  slug: string;
  types: string[];
  stats: ModernStats;
  abilities: GenAbility[];
}
// Cumulative per generation (seed-forms.mjs bakes in introducedGen <= gen
// filtering already -- confirmed live: gen6.json has 50 rows (Gen VI
// Megas/Primals only), gen7 70 (+ regional forms), gen8 107 (+ Galar/
// partner/alternate), gen9 161 (+ Paldea/Hisui/Z-A-new Megas)), so a plain
// per-gen map lookup is already gen-accurate with no extra introducedGen
// arithmetic needed at read time.
// M16b-C: widened from gens 6-9 to 3-9 -- gen3.json/gen4.json/gen5.json
// (M16b-A) hold the SAME cumulative-per-generation shape (Deoxys/
// Castform debut Gen III; Wormadam/Cherrim/Rotom/Giratina-Origin/
// Shaymin-Sky Gen IV; Basculin-blue/Darmanitan-Zen/Therians/Kyurem-
// fusions/Meloetta-Pirouette Gen V) as gen6-9.json already did -- without
// this, formData(slug, game) returned null for every Gen III-V
// alternate/battleOnly form (no entry for game.gen in 3|4|5), silently
// falling the caller back to the BASE form's stats/types/abilities for
// e.g. Deoxys-Attack under FireRed.
const FORMS_GEN_DATA: Partial<Record<Generation, Map<string, FormGenEntry>>> = {
  3: new Map((formsGen3 as FormGenEntry[]).map((e) => [e.slug, e])),
  4: new Map((formsGen4 as FormGenEntry[]).map((e) => [e.slug, e])),
  5: new Map((formsGen5 as FormGenEntry[]).map((e) => [e.slug, e])),
  6: new Map((formsGen6 as FormGenEntry[]).map((e) => [e.slug, e])),
  7: new Map((formsGen7 as FormGenEntry[]).map((e) => [e.slug, e])),
  8: new Map((formsGen8 as FormGenEntry[]).map((e) => [e.slug, e])),
  9: new Map((formsGen9 as FormGenEntry[]).map((e) => [e.slug, e]))
};

interface ZaOverridesFile {
  abilities: "none";
  rows: { showdownId: string; stats: ModernStats }[];
  species: { speciesId: number; slug: string; stats: ModernStats }[];
}
const ZA_OVERRIDES = zaFormOverridesData as ZaOverridesFile;
const ZA_MEGA_OVERRIDE_STATS_BY_SHOWDOWN_ID = new Map(ZA_OVERRIDES.rows.map((r) => [r.showdownId, r.stats]));
const ZA_SPECIES_OVERRIDE_STATS_BY_ID = new Map(ZA_OVERRIDES.species.map((s) => [s.speciesId, s.stats]));

// M16b-A/C: Legends: Arceus has no mod file in the pinned Showdown SHA at
// all (Showdown doesn't model PLA's battle system) -- overrides/legends-
// arceus.json asserts this one stat block directly from Bulbapedia
// instead (same pattern as the Z-A `species` overrides above). Bulbapedia
// "Cherrim (Pokémon)": Sunshine Form has DIFFERENT base stats from
// Overcast Form only in Legends: Arceus (no Flower Gift there, since PLA
// has no Abilities) -- registry.json's cherrim-sunshine row records this
// as `dataIdenticalExcept: ["legends-arceus"]`.
interface PlaOverridesFile {
  rows: { slug: string; speciesId: number; stats: ModernStats }[];
}
const PLA_OVERRIDES = plaFormOverridesData as PlaOverridesFile;
const PLA_FORM_OVERRIDE_STATS_BY_SLUG = new Map(PLA_OVERRIDES.rows.map((r) => [r.slug, r.stats]));

interface MegaAvailabilityRow {
  slug: string;
  stone?: string;
  dlc?: string;
  mysteryGift?: boolean;
}
interface MegaAvailabilityFile {
  games: Record<string, MegaAvailabilityRow[]>;
  rayquaza: { slug: string; games: string[]; dlc?: string };
}
const MEGA_AVAILABILITY = megaAvailabilityData as unknown as MegaAvailabilityFile;

interface GigantamaxRow {
  ndex: number;
  species: string;
  formLabel: string | null;
  slugs: string[];
  games: string[];
}
const GIGANTAMAX_ROWS = (gigantamaxData as { rows: GigantamaxRow[] }).rows;

export interface FormTypeData {
  types: string[];
  stats: ModernStats;
  /** null only means "this gen's data has no ability concept" (never
   * actually hit here -- every forms/gen{6-9}.json entry carries a real
   * (possibly empty) abilities array); an empty array means "no
   * abilities" -- e.g. every Mega/Primal under legends-za
   * (Bulbapedia-cited: Legends: Z-A has no Abilities at all, see
   * overrides/legends-za.json's `abilitiesRuleCitation`). Callers should
   * also gate on `game.capabilities.hasAbilities` (already false for
   * legends-za) before rendering an abilities section at all. */
  abilities: GenAbility[] | null;
}

// Per-form types/stats/abilities for a NON-base form slug in this game's
// generation, honoring the Legends: Z-A Mega/Primal stat overrides and
// "abilities: none" rule. Returns null for "base" (callers should use the
// ordinary species-level statsForGen/abilitiesForGen/pokemonTypesForGen
// resolvers -- together with speciesStatsOverrideForGame below for the 2
// Z-A base-species overrides) or for a form not yet introduced in this
// game's generation.
export function formData(slug: string, game: Game): FormTypeData | null {
  if (slug === "base") return null;
  const row = formRegistryRow(slug);
  if (!row || game.gen < row.introducedGen) return null;
  const entry = FORMS_GEN_DATA[game.gen]?.get(slug);
  if (!entry) return null;
  let stats = entry.stats;
  let abilities: GenAbility[] | null = entry.abilities;
  if (game.id === "legends-za") {
    const overrideStats = ZA_MEGA_OVERRIDE_STATS_BY_SHOWDOWN_ID.get(row.showdownId);
    if (overrideStats) stats = overrideStats;
    if (row.kind === "mega" || row.kind === "primal") abilities = [];
  }
  if (game.id === "legends-arceus") {
    const plaStats = PLA_FORM_OVERRIDE_STATS_BY_SLUG.get(slug);
    if (plaStats) stats = plaStats;
  }
  return { types: entry.types, stats, abilities };
}

// The Legends: Z-A base-species stat override (Medicham 308, Meditite
// 307 -- see overrides/legends-za.json's `species` block) applied to the
// BASE form's stat block under legends-za. Null for every other game and
// every other species (the base stat block should keep using
// statsForGen unmodified).
export function speciesStatsOverrideForGame(speciesId: number, game: Game): ModernStats | null {
  if (game.id !== "legends-za") return null;
  return ZA_SPECIES_OVERRIDE_STATS_BY_ID.get(speciesId) ?? null;
}

export interface BattleFormEntry {
  slug: string;
  kind: "mega" | "primal" | "gigantamax";
  displayName: string | null;
  labelKey: string;
  stone?: string;
  /** Set (to a DLC's game id, e.g. "mega-dimension") when this form is
   * only obtainable through that DLC in this game. */
  dlc?: string;
  mysteryGift?: boolean;
  data: FormTypeData | null;
}
export interface BattleFormsForGame {
  megas: BattleFormEntry[];
  gigantamax: BattleFormEntry[];
}

// The Mega Evolution/Primal Reversion and Gigantamax forms this SPECIES
// can use in THIS game, each with its resolved per-game type/stat/
// ability data (null for Gigantamax -- Bulbapedia: Gigantamax changes no
// types/stats/abilities, only size and (unmodeled) G-Max Move access).
// Rayquaza is folded in from mega-availability.json's standalone
// `rayquaza` entry (no stone -- Dragon Ascent is the requirement,
// rendered by the caller via a dedicated message key), never duplicated
// if it also happened to appear in the per-game array.
export function battleFormsForGame(speciesId: number, game: Game, activeFormSlug: string = "base"): BattleFormsForGame {
  const rows = MEGA_AVAILABILITY.games[game.id] ?? [];
  const megas: BattleFormEntry[] = [];
  // M16b-C review round 2 (F2/F6): battleFormsForGame was species-keyed
  // only -- a mega row with no notion of WHICH form of the species it
  // Mega Evolves from rendered on every form's page. registry.json's
  // `baseForm` (set on floette-mega -> "floette-eternal") names the
  // EXACT form a mega attaches to; absent, it means the species' plain
  // base form (every other mega). Skip a row whose resolved requirement
  // doesn't match the page's actual activeFormSlug -- this is what stops
  // Mega Floette showing on ordinary Floette (F2) and, once registry.json
  // gives meowstic-female-mega its own `baseForm: "meowstic-female"`,
  // what stops the SAME "Mega Meowstic" row appearing on both the base
  // (male) and female pages at once (F6) -- meowstic-male-mega (no
  // baseForm) then shows only on base, meowstic-female-mega only on
  // meowstic-female, never both together.
  const matchesActiveForm = (reg: FormRegistryRow) => (reg.baseForm ?? "base") === activeFormSlug;
  for (const r of rows) {
    const reg = formRegistryRow(r.slug);
    if (!reg || reg.speciesId !== speciesId || !matchesActiveForm(reg)) continue;
    megas.push({
      slug: r.slug,
      kind: reg.kind as "mega" | "primal",
      displayName: reg.displayName?.en ?? null,
      labelKey: reg.label.key,
      stone: r.stone,
      dlc: r.dlc,
      mysteryGift: r.mysteryGift,
      data: formData(r.slug, game)
    });
  }
  const ray = MEGA_AVAILABILITY.rayquaza;
  if (ray?.games.includes(game.id) && !megas.some((m) => m.slug === ray.slug)) {
    const reg = formRegistryRow(ray.slug);
    if (reg && reg.speciesId === speciesId && matchesActiveForm(reg)) {
      megas.push({
        slug: ray.slug,
        kind: "mega",
        displayName: reg.displayName?.en ?? null,
        labelKey: reg.label.key,
        dlc: game.id === "legends-za" ? ray.dlc : undefined,
        data: formData(ray.slug, game)
      });
    }
  }

  // M16-C review fix 4 (superseded by M18-2, see below): Gigantamax is
  // per-FORM, not per-species -- Bulbapedia "Meowth (Pokémon)", revid
  // 4626291: "Kantonian Meowth can Gigantamax into Gigantamax Meowth if
  // it has the Gigantamax Factor." Its Alolan/Galarian counterparts
  // cannot. Also consumes each row's OWN `games` array instead of a
  // hardcoded sword/shield literal (the data already records this, no
  // other games carry Gigantamax today, but a future one should not
  // require a code change here).
  //
  // M18-2: the old blanket `activeFormSlug === "base"` guard assumed every
  // gigantamax.json row belongs to the species' base form. That's true for
  // Meowth/Pikachu/Eevee's single-slug rows (no registry slug of theirs
  // carries a `baseForm`, so they still only match "base" below -- same
  // effective behaviour as before) but wrong for Urshifu, which Bulbapedia
  // documents as having a SEPARATE Gigantamax form per battle style
  // (Single Strike / Rapid Strike -- "Gigantamax" article, revid 4624145,
  // frozen in scripts/fixtures/gigantamax-2026-09-13.json: "Urshifu has two
  // Gigantamax forms depending on its form (though Alcremie and Toxtricity
  // have one Gigantamax form regardless of their form)"), and for
  // Toxtricity, whose single row's two `slugs` (Amped/Low Key) must each
  // still resolve on their own page. registry.json's `baseForm` on
  // urshifu-rapid-strike-gmax ("urshifu-rapid-strike") and
  // toxtricity-low-key-gmax ("toxtricity-low-key") names the exact form
  // slug each keeps its own Gigantamax row for (mirrors the mega
  // `baseForm` convention above); a row's OTHER slugs carry no `baseForm`
  // at all and so still resolve to the species default ("base"). A row
  // renders on the active form iff ANY of its `slugs` maps to a registry
  // row whose `baseForm ?? "base"` equals `activeFormSlug` -- Urshifu's two
  // rows then split one per style, and Toxtricity's one row renders on
  // BOTH the Amped/base page and the Low Key page (never twice on the same
  // page: `slugs.find` stops at the first match, and no row has two slugs
  // that could both match the same activeFormSlug). Regional/partner forms
  // (Meowth-Galar/Alola, Pikachu's regional caps, Eevee-partner) still show
  // nothing: no gigantamax slug in the registry carries their `baseForm`.
  const gigantamax: BattleFormEntry[] = [];
  for (const row of GIGANTAMAX_ROWS) {
    if (row.ndex !== speciesId || !row.games.includes(game.id)) continue;
    // One line per Bulbapedia ROW, not per PokeAPI slug -- Toxtricity is
    // the one species with 2 slugs (Amped/Low Key) under a single row, so
    // this must not render twice even though `matchedSlug` below can be
    // either one depending on activeFormSlug.
    const matchedSlug = row.slugs.find((slug) => {
      const reg = formRegistryRow(slug);
      return !!reg && (reg.baseForm ?? "base") === activeFormSlug;
    });
    if (!matchedSlug) continue;
    gigantamax.push({
      slug: matchedSlug,
      kind: "gigantamax",
      displayName: `Gigantamax ${row.species}${row.formLabel ? ` ${row.formLabel}` : ""}`,
      labelKey: "gigantamax",
      data: null
    });
  }
  return { megas, gigantamax };
}

export interface BattleOnlyFormEntry {
  slug: string;
  labelKey: string;
  data: FormTypeData | null;
  /** True (mimikyu-busted, cramorant-gorging/gulping, morpeko-hangry)
   * when `data` is intentionally not shown as its own stat block -- the
   * UI should render a "same stats as base" line instead (registry.json's
   * `dataIdentical`, see FormRegistryRow). */
  dataIdentical: boolean;
  /** Set (cherrim-sunshine only) when this form's data equals the base
   * form's EXCEPT under the games listed here -- registry.json's
   * `dataIdenticalExcept`; `data` above already carries the correct,
   * per-game-overridden stat block regardless (see formData's
   * legends-arceus branch), this is only for the UI's own "identical
   * except in <game>" caption. */
  dataIdenticalExcept?: string[];
  /** Minior-red only -- the 6 other Core colour slugs sharing this row's
   * exact data (registry.json's `cosmeticVariants`), for an "also
   * appears as N colour variants" note. */
  cosmeticVariants?: string[];
  /** Present when this exact game only reaches this form through a DLC
   * pack (form-availability-exceptions.json's `dlc` field) -- a tag, not
   * a gate (M16b-C brief): the row is already included in the result
   * when this is set. */
  dlc?: string;
}

// M16b-A/C: the "battle-only forms" group -- every registry row whose
// `battleOnly` flag is set (Castform's 3 weather forms, Cherrim
// Sunshine, Darmanitan-Galar Zen Mode, Aegislash Blade, Zygarde
// Complete, Wishiwashi School, Minior Core, Mimikyu Busted, Necrozma
// Ultra, Cramorant's 2 gorge states, Eiscue Noice, Morpeko Hangry,
// Zacian/Zamazenta Crowned, Palafin Hero, Terapagos Terastal/Stellar --
// 23 rows total) for this species, gated by G2's full available() rule
// (formExceptionGate, src/lib/forms/registry.ts) since these are NEVER
// dex-forms.json rows (formsForGame explicitly skips every `battleOnly`
// row -- see that function's own comment) and so have no other per-game
// gate at all. Distinguishes e.g. Necrozma Ultra appearing under Ultra
// Sun/Ultra Moon but NOT Sun/Moon (same generation, different version
// group) the same way formExceptionGate's vgReachable already does for
// switchable alternate forms.
export function battleOnlyFormsForGame(speciesId: number, game: Game): BattleOnlyFormEntry[] {
  // M16b-C review round 2 (coordinator correction): battleOnly rows are
  // NEVER dex-forms.json rows (formsForGame explicitly skips them), so
  // this is the only place their species-in-game check happens at all --
  // must be the same existsInGame() the corrected formsForGame now uses,
  // not an implicit assumption inherited from a dex-row loop.
  if (!existsInGame(speciesId, game)) return [];
  // M16b-C review round 2 (N5): sort by PokeAPI `pokemonId` ascending
  // rather than trusting registry.json's own row order -- Terapagos's
  // two rows are listed Stellar-then-Terastal there, but Terastal Form
  // is the in-game FIRST state (Stellar only reached afterward via Tera
  // Raid), and pokemonId ascending (terapagos-terastal 10276 <
  // terapagos-stellar 10277) happens to match PokeAPI's own variety
  // ordering (assigned roughly in in-game/reveal order) for every
  // other multi-row battleOnly species too (Necrozma's dusk/dawn/ultra;
  // Cramorant's gulping/gorging) -- a general fix, not a Terapagos-only
  // special case.
  const rows = formRegistryRowsForSpecies(speciesId)
    .filter((r) => r.battleOnly)
    .sort((a, b) => a.pokemonId - b.pokemonId);
  const result: BattleOnlyFormEntry[] = [];
  for (const row of rows) {
    if (!formExceptionGate(row, game)) continue;
    result.push({
      slug: row.slug,
      labelKey: row.label.key,
      data: formData(row.slug, game),
      dataIdentical: row.dataIdentical === true,
      dataIdenticalExcept: row.dataIdenticalExcept,
      cosmeticVariants: row.cosmeticVariants,
      dlc: dlcTagForForm(row.slug, game)
    });
  }
  return result;
}
