// M16-C review round 2 (fix E): split out of the old monolithic
// src/lib/forms.ts -- the Z-A per-form learnset file/helpers are only
// needed by MoveTable (a client component), and keeping them separate
// from ./evolutions.ts and ./battle.ts means MoveTable's own import
// (this file + ./registry.ts's formLearnsetVariety) never pulls in
// form-evolutions.json or mega-availability.json/gigantamax.json/
// gen6-9.json.
// Already imported at runtime by src/lib/learnsets.ts (base-form
// blocks) -- re-importing here for the `forms` block (form-keyed Z-A
// learnsets) shares the same module instance, no double-fetch/parse.
import legendsZaLearnsetsFile from "@/data/learnsets/legends-za.json";
import type { ZaLevelUpEntry } from "../learnsets.ts";

// M15-B4 (B3 finding (c)) / M16b-C: species with a NON-regional
// alternate form under Legends: Z-A -- Meowstic (678, female form),
// Indeedee (876, female form), Toxtricity (849, Low Key form), Hoopa
// (720, Unbound form), Floette (670, Eternal Flower form) -- used to have
// no captured Z-A learnset of their own (src/data/learnsets/legends-
// za.json's `forms` block was regional-forms-only), so MoveTable fell
// back to a `caveats.zaLearnsetBaseForm` banner disclosing that the
// moves shown were the BASE form's. M16b-A added all 5 blocks (see that
// file's `forms` array -- 26 entries total now), so `zaFormLearnset`
// below resolves every one of them directly like any regional form;
// ZA_ALT_FORM_LEARNSET_SPECIES_IDS, zaLearnsetBaseFormCaveatApplies and
// the banner itself (MoveTable.tsx) are retired as of M16b-C.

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
// array (26 blocks: 16 regional forms + 5 alt-form species + Ursaluna
// Bloodmoon/Sliggoo-Goodra-Hisui/Avalugg-Hisui/Qwilfish-Hisui's own
// pre-M16b rows), or null when this slug has no captured Z-A learnset of
// its own (every species with no registered Z-A-relevant form at all).
export function zaFormLearnset(slug: string): ZaFormLearnsetBlock | null {
  return ZA_FORM_LEARNSET_BY_SLUG.get(slug) ?? null;
}
