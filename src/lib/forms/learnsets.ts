// M16-C review round 2 (fix E): split out of the old monolithic
// src/lib/forms.ts -- the Z-A per-form learnset file/helpers are only
// needed by MoveTable (a client component), and keeping them separate
// from ./evolutions.ts and ./battle.ts means MoveTable's own import
// (this file + ./registry.ts's formLearnsetVariety) never pulls in
// form-evolutions.json or mega-availability.json/gigantamax.json/
// gen6-9.json.
import type { GameId } from "../games.ts";
// Already imported at runtime by src/lib/learnsets.ts (base-form
// blocks) -- re-importing here for the `forms` block (form-keyed Z-A
// learnsets) shares the same module instance, no double-fetch/parse.
import legendsZaLearnsetsFile from "@/data/learnsets/legends-za.json";
import type { ZaLevelUpEntry } from "../learnsets.ts";

// M15-B4 (B3 finding (c)): species with a NON-regional alternate form
// under Legends: Z-A whose Z-A learnset materially differs from the
// shipped base-form learnset (src/data/learnsets/legends-za.json is
// base-form-only, per that file's own `source` note) but that has no
// registered form row at all (they aren't Alolan/Galarian/Hisuian/
// Paldean regional forms -- they're gender/forme differences the M16
// registry doesn't model, see the plan's M16b backlog): Meowstic (678,
// female form), Indeedee (876, female form), Toxtricity (849, Low Key
// form), Hoopa (720, Unbound form), Floette (670, Eternal Flower form).
// All five confirmed present in the Z-A dex (lumiose-city ∪ hyperspace).
export const ZA_ALT_FORM_LEARNSET_SPECIES_IDS: ReadonlySet<number> = new Set([670, 678, 720, 849, 876]);

// True when a species needs Z-A's `caveats.zaLearnsetBaseForm` banner --
// i.e. it has a non-regional alternate Z-A form (the set above) whose
// learnset the shipped dataset can't split out by form, so the moves
// shown are genuinely the base form's. None of these five species has
// any OTHER registered form (regional or otherwise), so there is no
// double-banner risk to guard against any more (M16-C: the old
// regionalFormCaveatFor guard this function used to defer to is
// retired -- it never actually matched any of these five species in the
// first place).
export function zaLearnsetBaseFormCaveatApplies(gameId: GameId, nationalId: number): boolean {
  if (gameId !== "legends-za") return false;
  return ZA_ALT_FORM_LEARNSET_SPECIES_IDS.has(nationalId);
}

interface ZaFormLearnsetBlock {
  slug: string;
  speciesId: number;
  pageTitle: string;
  block: string;
  levelUp: ZaLevelUpEntry[];
  tm: string[];
}
const ZA_FORM_LEARNSETS = (legendsZaLearnsetsFile as { forms?: ZaFormLearnsetBlock[] }).forms ?? [];
const ZA_FORM_LEARNSET_BY_SLUG = new Map(ZA_FORM_LEARNSETS.map((f) => [f.slug, f]));

// This form's block from src/data/learnsets/legends-za.json's `forms`
// array (16 regional-form blocks), or null when this slug has no
// captured Z-A learnset of its own (every non-regional-form slug, and
// any regional form outside Z-A's dex).
export function zaFormLearnset(slug: string): ZaFormLearnsetBlock | null {
  return ZA_FORM_LEARNSET_BY_SLUG.get(slug) ?? null;
}
