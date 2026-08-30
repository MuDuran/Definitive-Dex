// THE single source of truth for per-generation tables shared across the
// seed-*.mjs and verify-*.mjs scripts (national dex/move id caps, the
// pinned Pokemon Showdown commit + mod chain, and the generation list
// used by the type-chart scripts).
//
// This is the table to WIDEN in later milestones when Gen IV-IX support
// lands: append new keys to GEN_MAX_SPECIES / GEN_MAX_MOVE_ID, extend
// SHOWDOWN_CHAIN, and extend TARGET_GENS (where applicable) HERE, not by
// re-adding scattered local copies of these constants across individual
// scripts.
//
// NOTE: src/lib/evolution.ts intentionally keeps its OWN local copy of
// the per-gen species cap table (documented constraint) -- do not import
// this module from there.

export const GEN_MAX_SPECIES = { 1: 151, 2: 251, 3: 386, 4: 493 };

// GEN_MAX_MOVE_ID[4] = 467 (Shadow Force) -- confirmed live against
// PokeAPI /generation/4 `.moves`: exactly 113 moves introduced in
// Generation IV, ids 355-467, contiguous, no gaps (re-verified
// 2026-08-30; see scripts/seed-moves.mjs's live cap check for the
// same assertion baked into the seeder itself).
export const GEN_MAX_MOVE_ID = { 1: 165, 2: 251, 3: 354, 4: 467 };

// NATIONAL_MAX is deliberately NOT `Math.max(...Object.values(GEN_MAX_SPECIES))`
// anymore. It used to be, until M9a added GEN_MAX_SPECIES[4] = 493 for the
// three new Gen IV per-game dexes -- that would have silently widened
// NATIONAL_MAX from 386 to 493 and, with it, several exact-coverage
// assertions that are NOT ready to widen yet:
//   - verify-sprites.mjs: ruby-sapphire/emerald/default.json are asserted
//     to have EXACT coverage 1..NATIONAL_MAX (currently 386 real entries
//     each). Gen IV sprites don't exist until M9c.
//   - verify-stats.mjs: cross-validates ids 1..NATIONAL_MAX against
//     src/data/dex/{kanto,johto,hoenn}.json and pokemondb, which only
//     cover species 1-386. Gen IV stats don't land until M9b.
// Widening NATIONAL_MAX today would turn those into false FAILs (missing
// species 387-493), not a real strengthening. Per-generation species caps
// (needed to bound the new Gen IV dex entries, which DO include national
// ids up to 493) should be read from GEN_MAX_SPECIES directly, e.g.
// `Math.max(...Object.values(GEN_MAX_SPECIES))`, rather than from this
// constant. NATIONAL_MAX will be deliberately bumped to 493 in M9c, once
// sprites/stats actually cover the Gen IV species range.
export const NATIONAL_MAX = 386;

// Pinned Pokemon Showdown commit, obtained via:
// GET https://api.github.com/repos/smogon/pokemon-showdown/commits/master
export const SHOWDOWN_SHA = "bb179fbf8449e3c31632bd56f671ffb4404fa6e7";

// Real gen chain, newest to oldest. "gen9" is the current head and will
// be added here in Milestone 15.
export const SHOWDOWN_CHAIN = ["gen8", "gen7", "gen6", "gen5", "gen4", "gen3", "gen2", "gen1"];

// Generations this project seeds/verifies data for (used by the
// type-chart scripts).
export const TARGET_GENS = [1, 2, 3];
