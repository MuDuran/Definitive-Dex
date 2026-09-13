// Legends: Z-A's per-species learnset dataset (M15-B3 seed, M15-B4
// wiring). PokeAPI has NO Z-A learnsets at all (M15-B0 spike) -- this
// file is the ONLY source MoveTable reads for `legends-za` (see that
// component's real-time branch), never falling back to a PokeAPI fetch
// for this game's moves.
//
// The dataset is BASE-FORM-ONLY (src/data/learnsets/legends-za.json's
// own `source` note): Bulbapedia's Lumiose/Hyperspace species lists
// carry alternate (Alolan/Galarian/Hisuian/gender/forme) Z-A learnsets
// under the SAME slot as the base form, and only the base-form block was
// captured (M15-B3 finding (c)). See src/lib/forms.ts's
// ZA_ALT_FORM_LEARNSET_SPECIES_IDS / regionalFormCaveatFor for the
// species-level caveat this gap requires.
import legendsZaLearnsets from "@/data/learnsets/legends-za.json";
import type { Game } from "@/lib/games";

export type ZaLearnMethod = number | "Evo." | "Rem.";

export interface ZaLevelUpEntry {
  move: string;
  /** A level number, or "Evo." (learned on evolution) / "Rem." (Move
   * Reminder-only -- not learned by leveling at all). */
  learn: ZaLearnMethod;
  /** The level at which this move's Plus variant unlocks. Not rendered
   * as its own "Plus" move -- MoveTable's "Plus level" column shows this
   * number. Confirmed: "Rem." (Move Reminder-only) rows still carry a
   * real `plus` level (the Plus variant unlocks independently of how the
   * base move itself is learned), so this field is always rendered when
   * present, "Rem." rows included. */
  plus?: number;
  /** Present only for the ~22 rows Bulbapedia tags with a
   * `{{tt|*|Version 2.0.0 onwards}}`-style footnote (the number itself
   * has already been stripped into `learn` -- see the M15-B3 finding). */
  note?: string;
}

export interface ZaSpeciesLearnset {
  id: number;
  name: string;
  pageTitle: string;
  block: string;
  levelUp: ZaLevelUpEntry[];
  /** TM machine ids ("tm01".."tm160"), no HM/TR entries (Z-A has none). */
  tm: string[];
}

interface ZaLearnsetFile {
  source: string;
  capturedAt: string;
  species: ZaSpeciesLearnset[];
}

const ZA_LEARNSETS = legendsZaLearnsets as ZaLearnsetFile;
const ZA_LEARNSETS_BY_ID = new Map<number, ZaSpeciesLearnset>(ZA_LEARNSETS.species.map((s) => [s.id, s]));

/** All national ids this dataset has a Z-A learnset for (364 -- the
 * lumiose-city ∪ hyperspace dex union). Used by
 * scripts/verify-learnsets.mjs to assert full dex-union coverage. */
export const ZA_LEARNSET_SPECIES_IDS: ReadonlySet<number> = new Set(ZA_LEARNSETS.species.map((s) => s.id));

/** Returns this species' Z-A learnset (base-form only), or null if the
 * species isn't in Z-A's dex union at all. Gated on
 * `game.moveSchema === "real-time"`, same as zaMovesForGame/
 * zaMoveForGame in src/lib/moves.ts -- a turn-based game can never be
 * accidentally routed through Z-A's learnset data. */
export function zaLearnsetForSpecies(nationalId: number, game: Game): ZaSpeciesLearnset | null {
  if (game.moveSchema !== "real-time") return null;
  return ZA_LEARNSETS_BY_ID.get(nationalId) ?? null;
}
