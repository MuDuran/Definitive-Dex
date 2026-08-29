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

export const GEN_MAX_SPECIES = { 1: 151, 2: 251, 3: 386 };

export const GEN_MAX_MOVE_ID = { 1: 165, 2: 251, 3: 354 };

export const NATIONAL_MAX = Math.max(...Object.values(GEN_MAX_SPECIES));

// Pinned Pokemon Showdown commit, obtained via:
// GET https://api.github.com/repos/smogon/pokemon-showdown/commits/master
export const SHOWDOWN_SHA = "bb179fbf8449e3c31632bd56f671ffb4404fa6e7";

// Real gen chain, newest to oldest. "gen9" is the current head and will
// be added here in Milestone 15.
export const SHOWDOWN_CHAIN = ["gen8", "gen7", "gen6", "gen5", "gen4", "gen3", "gen2", "gen1"];

// Generations this project seeds/verifies data for (used by the
// type-chart scripts).
export const TARGET_GENS = [1, 2, 3];
