// Regional-form caveat mechanism (M14-e1, hardened in the M14-e1 review;
// generalized to multiple form sets and multiple games per set in the
// M15-A5 review round). Central home for everything that reads
// src/data/forms/*.json, so no component hand-rolls its own game-id
// literal or id-set lookup.

import type { GameId } from "./games";
import hisuiFormSpecies from "@/data/forms/hisui-form-species.json";
import galarFormSpecies from "@/data/forms/galar-form-species.json";
import paldeaFormSpecies from "@/data/forms/paldea-form-species.json";
import alolaFormSpecies from "@/data/forms/alola-form-species.json";

export interface HisuiFormEntry {
  id: number;
  /** PokeAPI pokemon slug whose OWN data (learnset, in practice) is the
   * truthful source for this species under legends-arceus -- e.g.
   * "growlithe-hisui". See learnsetVarietyForGame below. */
  variety: string;
}

const HISUI_FORM_ENTRIES = hisuiFormSpecies as HisuiFormEntry[];
const HISUI_FORM_VARIETY_BY_ID = new Map(HISUI_FORM_ENTRIES.map((e) => [e.id, e.variety]));

export const HISUI_FORM_SPECIES_IDS: ReadonlySet<number> = new Set(HISUI_FORM_ENTRIES.map((e) => e.id));
export const GALAR_FORM_SPECIES_IDS: ReadonlySet<number> = new Set(galarFormSpecies as number[]);
// M15-A5: Paldean-form caveat, same plain-id-array shape as
// GALAR_FORM_SPECIES_IDS above (no learnset-variety redirect needed --
// see scripts/seed-form-species.mjs's paldea-form-species target
// comment). Two species: Wooper (194, Paldean Wooper) and Tauros (128,
// the three Paldean Tauros breeds), derived live against the three SV
// dexes and cross-checked against the Bulbapedia regional-forms fixture.
export const PALDEA_FORM_SPECIES_IDS: ReadonlySet<number> = new Set(paldeaFormSpecies as number[]);
// M15-A5 review round: Alolan-form caveat. Unlike the three sets above
// (each scoped to one game family's own dex), this file's underlying
// seed target stores the FULL, un-intersected 18-id Alolan-form list --
// see scripts/seed-form-species.mjs's alola-form-species target comment
// for why (it must serve both the Alola games and Scarlet/Violet, which
// have different dexes). The per-game narrowing happens implicitly here:
// regionalFormCaveatFor below only ever fires for a game whose OWN dex
// membership already gates which species reach this page at all (a
// species not in a game's dex never resolves a game-specific dex number
// to begin with), so no separate per-game intersection step is needed on
// top of this shared, full list.
export const ALOLA_FORM_SPECIES_IDS: ReadonlySet<number> = new Set(alolaFormSpecies as number[]);

export type FormSet = "alola" | "galar" | "hisui" | "paldea";

const FORM_SPECIES_IDS: Record<FormSet, ReadonlySet<number>> = {
  alola: ALOLA_FORM_SPECIES_IDS,
  galar: GALAR_FORM_SPECIES_IDS,
  hisui: HISUI_FORM_SPECIES_IDS,
  paldea: PALDEA_FORM_SPECIES_IDS
};

// The dedicated singular caveat key for a game where only ONE form set is
// ever checked (every game before this review round, plus the Alola
// games newly added here) -- these read EXACTLY the same
// messages/*.json string as before for hisuiForm/galarForm (unchanged
// behavior, per the M15-A5 review's explicit requirement), and the new
// alolaForm key follows the identical single-form shape.
//
// NO "paldea" entry (M15-A5 review round, F5): "paldea" is only ever a
// candidate form set for scarlet/violet (see the game-caveat table
// further below in this file), and both of those are GENERIC_CAVEAT_GAMES
// -- so the branch in
// regionalFormCaveatFor that reads this table (`!GENERIC_CAVEAT_GAMES.
// has(gameId) && matched.length === 1`) can never fire with `paldea` as
// the matched set. A `paldeaForm` entry here (and the matching
// `caveats.paldeaForm` message key) was dead, unreachable code before
// this fix -- deleted from both locales and from this table, not merely
// left in place "for completeness".
const SINGLE_FORM_KEY: Partial<Record<FormSet, "hisuiForm" | "galarForm" | "alolaForm">> = {
  hisui: "hisuiForm",
  galar: "galarForm",
  alola: "alolaForm"
};

// Fixed, deterministic ordering for the multi-form-set case (Scarlet/
// Violet) -- both which sets are checked (REGIONAL_FORM_CAVEAT_GAMES
// below) and the order matched sets are reported in (so the same species
// always renders its caveat's {forms} list in the same order).
const FORM_SET_ORDER: FormSet[] = ["paldea", "hisui", "galar", "alola"];

// Games that ALWAYS render the generic, forms-naming "regionalForm"
// caveat text -- even when only one of their checked form sets matches a
// given species -- rather than that set's own dedicated singular key.
// Scarlet/Violet are the only such games: every other configured game
// checks exactly one form set (so this distinction is moot for them; a
// bare `matched.length === 1` check would misfire here, since a species
// like Alolan-only Exeggutor under Scarlet/Violet would otherwise
// wrongly resolve to the "alolaForm" key, which is hardcoded to say "In
// Sun/Moon/Ultra Sun/Ultra Moon" -- caught during this review round's
// own browser acceptance pass on /pokemon/103?game=scarlet).
// M15-B4: legends-za joins scarlet/violet here for the same reason --
// its Lumiose/Hyperspace dexes carry Alolan, Galarian AND Hisuian forms
// under the same slots (B3 finding), so a bare `matched.length === 1`
// check would misfire (e.g. Hisuian-only Qwilfish (211) would otherwise
// wrongly resolve to "hisuiForm", hardcoded to say "In Legends: Arceus").
const GENERIC_CAVEAT_GAMES = new Set<GameId>(["scarlet", "violet", "legends-za"]);

// M14-e1 review nit (a), generalized M15-A5: which form set(s) a game's
// detail page must check for the regional-form caveat. A single-element
// list is the ORIGINAL shape (legends-arceus/sword/shield, now also
// sun/moon/ultra-sun/ultra-moon) -- exactly one form set possible, so the
// caveat always resolves to that set's own dedicated singular key text,
// unchanged from before this review round. Scarlet/Violet are the first
// multi-element entries: Bulbapedia's "Terarium" article (The Indigo
// Disk's Blueberry Academy facility) states VERBATIM (re-fetched and
// quoted exactly 2026-09-13, correcting the M15-A5 review round's F2
// finding -- the prior comment here inserted an "and" and silently
// dropped the sentence's own trailing clause): "Each biome has different
// climates, ecosystems, and wild Pokémon, even including foreign
// regional form Pokémon such as Alolan Exeggutor, Galarian Slowpoke,
// Hisuian Qwilfish, and first partner Pokémon." -- so Alolan, Galarian
// and Hisuian forms (not just Paldean ones) are genuinely catchable in
// Scarlet/Violet, on top of the base game's own Paldean forms. Gated in
// scripts/verify-capabilities.mjs so a future game that should carry one
// of these caveats can't be registered without updating this table (or
// the gate fails).
export const REGIONAL_FORM_CAVEAT_GAMES: Partial<Record<GameId, FormSet[]>> = {
  "legends-arceus": ["hisui"],
  sword: ["galar"],
  shield: ["galar"],
  // Alolan forms have been obtainable in every mainline Alola game since
  // Generation VII with NO caveat modelled at all until this review round
  // -- a shipped gap, closed here (M15-A5 review, item 2).
  sun: ["alola"],
  moon: ["alola"],
  "ultra-sun": ["alola"],
  "ultra-moon": ["alola"],
  scarlet: FORM_SET_ORDER,
  violet: FORM_SET_ORDER,
  // M15-B4 -- computed as (lumiose-city union hyperspace species ids)
  // intersected with each form set (B3's "Z-A's Lumiose/Hyperspace lists
  // carry Alolan/Galarian/Hisuian forms under the same slots" finding).
  // Resulting counts -- alola 4 (Raichu 26, Meowth 52, Persian 53,
  // Marowak 105); galar 8 (Meowth 52, Slowpoke 79, Slowbro 80, Farfetchd
  // 83, Mr. Mime 122, Slowking 199, Yamask/Runerigus 562, Stunfisk 618);
  // hisui 4 (Qwilfish 211, Sliggoo 705, Goodra 706, Avalugg 713) -- 15
  // distinct species union (Meowth is the only species in two sets). No
  // paldea overlap (Z-A's dex has 0 of the 2 Paldean-form species), so
  // paldea is omitted here, same as every non-Scarlet/Violet game (see
  // SINGLE_FORM_KEY's "no paldeaForm entry" comment -- paldea is never a
  // candidate set outside Scarlet/Violet). legends-za is also in
  // GENERIC_CAVEAT_GAMES above, for the same reason scarlet/violet are.
  "legends-za": ["hisui", "galar", "alola"]
};

// Discriminated union (M15-A5 review round nit): `forms` only exists on
// (and is only meaningful for) the "regionalForm" variant, so the type
// itself now says so -- a caller can't accidentally read `.forms` off a
// `{ key: "hisuiForm" }` result and get `undefined` silently.
export type RegionalFormCaveat =
  | { key: "hisuiForm" | "galarForm" | "alolaForm" }
  | {
      key: "regionalForm";
      /**
       * The matched form set(s), in FORM_SET_ORDER, for the caller to
       * render into that message's `{forms}` parameter via a
       * locale-correct joined list (e.g. Intl.ListFormat) of translated
       * adjectives -- see messages/*.json's `regionalFormNames` and the
       * pokemon/[id] page's caveat-rendering block.
       */
      forms: FormSet[];
    };

// Returns which regional-form caveat (if any) this game+species combo
// should show.
//
// GENERIC_CAVEAT_GAMES (scarlet/violet) ALWAYS resolve to the generic
// "regionalForm" key, naming every matched form set -- even when only
// one form set matches (e.g. Wooper's Paldean-only match under Scarlet
// renders "regionalForm" with forms=["paldea"], NOT a "paldeaForm" key;
// see SINGLE_FORM_KEY's own comment for why that key doesn't exist).
// Every other configured game checks exactly one form set, so it always
// resolves to that set's own dedicated singular key (hisuiForm/
// galarForm/alolaForm) -- unchanged behavior from before this review
// round for hisuiForm/galarForm, and the same shape for the new
// alolaForm key.
export function regionalFormCaveatFor(gameId: GameId, nationalId: number): RegionalFormCaveat | null {
  const candidateSets = REGIONAL_FORM_CAVEAT_GAMES[gameId];
  if (!candidateSets) return null;
  const matched = FORM_SET_ORDER.filter(
    (set) => candidateSets.includes(set) && FORM_SPECIES_IDS[set].has(nationalId)
  );
  if (matched.length === 0) return null;
  if (!GENERIC_CAVEAT_GAMES.has(gameId) && matched.length === 1) {
    const key = SINGLE_FORM_KEY[matched[0]];
    if (key) return { key };
  }
  return { key: "regionalForm", forms: matched };
}

// M14-e1 review, F3: Basculin (550, White-Striped in Hisui) is NOT a
// member of HISUI_FORM_ENTRIES above -- PokeAPI's varieties for species
// 550 are "basculin-red-striped" / "basculin-blue-striped" /
// "basculin-white-striped" (confirmed live), none of which contain a
// "hisui" name segment, so the seeder's predicate correctly does not
// match it. But the SAME underlying problem F2 fixes for the 16 Hisuian-
// form species also applies here: PokeAPI attaches this species' entire
// Legends: Arceus learnset to the "basculin-white-striped" variety (13
// moves), NOT the default "basculin-red-striped" variety (0 PLA moves,
// confirmed live) -- so MoveTable would render an empty table for
// Basculin under legends-arceus without this override, exactly like the
// bug F2 describes.
//
// Bulbapedia's "Basculin (Pokémon)" page: White-Striped Basculin "is
// sometimes considered a [Hisuian form]", and "In Hisui, White-Striped
// Basculin has a similar appearance to the other two forms of Basculin"
// -- i.e. its TYPES/STATS genuinely match the other varieties (confirmed
// live: identical `types`/`stats` payloads for red-striped and
// white-striped), so unlike the 16 species above, Basculin does NOT need
// the hisuiForm CAVEAT BANNER (nothing shown on its base-form card is
// actually wrong) -- it only needs its MOVES redirected to the variety
// that actually carries them. Kept as a separate override table rather
// than added to HISUI_FORM_ENTRIES/HISUI_FORM_SPECIES_IDS so it doesn't
// also start rendering the (in this case inapplicable) caveat banner.
const LEARNSET_VARIETY_OVERRIDES: Partial<Record<number, string>> = {
  550: "basculin-white-striped"
};

// Returns the PokeAPI pokemon slug MoveTable should query for this
// species under this game, or null when the ordinary national-id lookup
// is already correct (every game other than legends-arceus, and every
// legends-arceus species not listed above).
export function learnsetVarietyForGame(nationalId: number, gameId: GameId): string | null {
  if (gameId !== "legends-arceus") return null;
  return HISUI_FORM_VARIETY_BY_ID.get(nationalId) ?? LEARNSET_VARIETY_OVERRIDES[nationalId] ?? null;
}

// M15-B4 (B3 finding (c)): species with a NON-regional alternate form
// under Legends: Z-A whose Z-A learnset materially differs from the
// shipped base-form learnset (src/data/learnsets/legends-za.json is
// base-form-only, per that file's own `source` note) but that are NOT
// covered by REGIONAL_FORM_CAVEAT_GAMES above (they aren't Alolan/
// Galarian/Hisuian regional forms -- they're gender/forme differences):
// Meowstic (678, female form), Indeedee (876, female form), Toxtricity
// (849, Low Key form), Hoopa (720, Unbound form), Floette (670, Eternal
// Flower form). All five confirmed present in the Z-A dex (lumiose-city
// ∪ hyperspace). Kept separate from HISUI_FORM_SPECIES_IDS/etc. since
// none of them render a "regionalForm"/"hisuiForm" banner -- they need
// their own truthful `caveats.zaLearnsetBaseForm` text instead.
export const ZA_ALT_FORM_LEARNSET_SPECIES_IDS: ReadonlySet<number> = new Set([670, 678, 720, 849, 876]);

// True when a species needs Z-A's `caveats.zaLearnsetBaseForm` banner --
// i.e. it has a non-regional alternate Z-A form (the set above) AND
// regionalFormCaveatFor doesn't ALREADY cover it (that caveat's own text
// already says "moves shown are the base form's", so showing both would
// be a double banner saying the same thing twice -- see M15-B4's report).
export function zaLearnsetBaseFormCaveatApplies(gameId: GameId, nationalId: number): boolean {
  if (gameId !== "legends-za") return false;
  if (regionalFormCaveatFor(gameId, nationalId)) return false;
  return ZA_ALT_FORM_LEARNSET_SPECIES_IDS.has(nationalId);
}
