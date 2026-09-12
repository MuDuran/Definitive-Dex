// Regional-form caveat mechanism (M14-e1, hardened in the M14-e1 review).
// Central home for everything that reads src/data/forms/*.json, so no
// component hand-rolls its own game-id literal or id-set lookup.

import type { GameId } from "./games";
import hisuiFormSpecies from "@/data/forms/hisui-form-species.json";
import galarFormSpecies from "@/data/forms/galar-form-species.json";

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

// M14-e1 review nit (a): named table replacing the
// `game.id === "sword" || game.id === "shield"` literal that used to live
// in the detail page. Gated in scripts/verify-capabilities.mjs so a future
// game that should carry one of these caveats can't be registered without
// updating this table (or the gate fails).
export const REGIONAL_FORM_CAVEAT_GAMES: Partial<Record<GameId, "hisuiForm" | "galarForm">> = {
  "legends-arceus": "hisuiForm",
  sword: "galarForm",
  shield: "galarForm"
};

export function regionalFormCaveatFor(gameId: GameId, nationalId: number): "hisuiForm" | "galarForm" | null {
  const key = REGIONAL_FORM_CAVEAT_GAMES[gameId];
  if (key === "hisuiForm" && HISUI_FORM_SPECIES_IDS.has(nationalId)) return "hisuiForm";
  if (key === "galarForm" && GALAR_FORM_SPECIES_IDS.has(nationalId)) return "galarForm";
  return null;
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
