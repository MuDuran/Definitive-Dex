// M16-C review fix 9: a dependency-free heuristic for "is this a
// battle-form (Mega/Primal/Gigantamax) slug" -- deliberately standalone
// (no "@/data" or "@/lib/forms" import) so PokemonCard (a "use client"
// component) can guard against ever rendering a battle form without
// pulling forms.ts's full ~575 KB data layer (registry/dex-forms/
// mega-availability/gen6-9/citation prose) back into the client bundle
// just to police this one invariant -- see forms.ts/DexGrid.tsx/
// PokemonCard.tsx's own M16-C review fix 9 comments for the bundle-size
// finding this file exists to avoid reopening.
//
// Verified (scripts/verify-capabilities.mjs) against every one of
// registry.json's 195 rows: 0 misses among the 133 mega/primal/
// gigantamax slugs, 0 false positives among the other 62 (regional/
// partner/alternate) slugs. battleFormsForGame/formsForGame in
// src/lib/forms.ts remain the AUTHORITATIVE source of which forms are
// battle forms; this is defense-in-depth at the render boundary only --
// a slug-naming convention change there would need this pattern updated
// too, which the gate's own exhaustiveness check catches.
export function isBattleFormSlug(slug: string): boolean {
  return /-(mega(-x|-y|-z)?|primal|gmax)$/.test(slug);
}
