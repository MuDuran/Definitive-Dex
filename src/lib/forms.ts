// Central barrel for everything that reads src/data/forms/*.json.
//
// M16-C review round 2 (fix E): this used to be ONE file importing all
// 16 forms-related JSON files (registry/dex-forms/mega-availability/
// gigantamax/gen6-9/form-evolutions/labels/sprites/Z-A overrides/Z-A
// learnsets) -- fine for a SERVER component (this file's own biggest
// consumer, src/app/[locale]/pokemon/[id]/page.tsx, never ships its
// imports to the client at all), but it meant the two CLIENT components
// that also import from "@/lib/forms" (EvolutionChainView, MoveTable)
// pulled the entire ~575 KB of forms data -- including citation-heavy
// JSON neither one reads a single field of, like mega-availability.json
// and gigantamax.json -- into their shared client bundle chunk, because
// bundlers include an ES module's full top-level import graph as one
// unit once ANY export of it is referenced.
//
// The implementation now lives in 4 focused submodules under
// src/lib/forms/, split by which data file(s) each actually needs:
//   ./registry.ts    -- registry.json, dex-forms.json, labels.json,
//                        sprite files (formsForGame, primaryForm*
//                        [primaryFormForDex, primaryFormForGame, and
//                        M18-1's primaryFormForDexInGame -- the
//                        game-aware per-dex primary a grid page needs so
//                        an excluded-base fact like fx-061 (Basculin
//                        under Ultra Moon) is seen even by a caller that
//                        only has one dex, not a whole game, in hand],
//                        resolveForm, formSpriteForGame, formLabel,
//                        formLearnsetVariety, formRegistryRow*)
//   ./evolutions.ts   -- form-evolutions.json (formEvolutionsForGame,
//                        allFormEvolutions)
//   ./battle.ts       -- mega-availability.json, gigantamax.json,
//                        gen6-9.json, the Z-A stat-override file
//                        (formData, speciesStatsOverrideForGame,
//                        battleFormsForGame)
//   ./learnsets.ts    -- the Z-A per-form learnset file (zaFormLearnset)
//
// EvolutionChainView now imports ONLY ./registry.ts + ./evolutions.ts
// (never ./battle.ts or ./learnsets.ts); MoveTable imports ONLY
// ./registry.ts's formLearnsetVariety + ./learnsets.ts (never
// ./evolutions.ts or ./battle.ts). This file re-exports everything from
// all 4 submodules unchanged, so every existing SERVER-side import
// (the detail page, scripts/verify-*.mjs via the alias-hook loader)
// keeps working with no call-site changes at all.
export * from "./forms/registry.ts";
export * from "./forms/evolutions.ts";
export * from "./forms/battle.ts";
export * from "./forms/learnsets.ts";
