// THE single source of truth for per-generation tables shared across the
// seed-*.mjs and verify-*.mjs scripts (national dex/move id caps, the
// pinned Pokemon Showdown commit + mod chain, and the generation list
// used by the type-chart scripts).
//
// This is the table to WIDEN in later milestones when a new generation
// lands: append new keys to GEN_MAX_SPECIES / GEN_MAX_MOVE_ID, extend
// SHOWDOWN_CHAIN, and extend TARGET_GENS (where applicable) HERE, not by
// re-adding scattered local copies of these constants across individual
// scripts.
//
// NOTE: src/lib/evolution.ts intentionally keeps its OWN local copy of
// the per-gen species cap table (documented constraint) -- do not import
// this module from there.

// TARGET_GENS (below) drives the active seeded/runtime data lane.
// GEN_MAX_SPECIES[6] = 721 (Volcanion) -- M11-a, Gen VI species range
// 650-721 (Chespin-Volcanion), confirmed live against PokeAPI
// /pokedex/{12,13,14,15} (kalos-central/coastal/mountain, updated-hoenn).
// GEN_MAX_SPECIES[7] = 809 (Melmetal) -- Gen VII range 722-809,
// confirmed live against PokeAPI /generation/7 and the Alola/Let's Go
// regional dexes.
// GEN_MAX_SPECIES[8] = 905 (Enamorus) -- Sword/Shield-era national ceiling,
// including the post-Crown-Tundra data lane and PLA species for later
// cross-generation consumers.
// GEN_MAX_SPECIES[9] = 1025 (Pecharunt) -- M15-0, Gen IX species range
// 906-1025, confirmed live 2026-09-12 against PokeAPI /generation/9
// (`.pokemon_species`: 120 entries, min 906, max 1025, contiguous --
// re-verified by fetching the endpoint and sorting the extracted ids).
// TARGET_GENS (below) includes 9 as of the M15-A5 flip, so every
// seeder/verifier that loops over TARGET_GENS (including callers that
// derive their own gen list from this table's own keys, filtered against
// TARGET_GENS -- see scripts/seed-moves.mjs's SEED_GENS) picks this key
// up like any other generation's.
export const GEN_MAX_SPECIES = {
  1: 151,
  2: 251,
  3: 386,
  4: 493,
  5: 649,
  6: 721,
  7: 809,
  8: 905,
  9: 1025
};

// GEN_MAX_MOVE_ID[4] = 467 (Shadow Force) -- confirmed live against
// PokeAPI /generation/4 `.moves`: exactly 113 moves introduced in
// Generation IV, ids 355-467, contiguous, no gaps (re-verified
// 2026-08-30; see scripts/seed-moves.mjs's live cap check for the
// same assertion baked into the seeder itself).
//
// GEN_MAX_MOVE_ID[5] = 559 (M10 Task b) -- confirmed live against
// PokeAPI /generation/5 `.moves`: exactly 92 moves introduced in
// Generation V, ids 468-559, contiguous, no gaps (seed-moves.mjs's
// verifyMoveCap() re-asserts this every run via GEN_MOVE_RANGE below,
// same pattern as gen 4).
// GEN_MAX_MOVE_ID[6] = 621 (M11 Task b) -- confirmed live against
// PokeAPI /generation/6 `.moves`: exactly 62 moves introduced in
// Generation VI, ids 560-621, contiguous, no gaps (verified 2026-09-08;
// matches Bulbapedia's Generation VI article, which states X/Y added 58
// new moves (bringing the running total to 617) and Omega Ruby/Alpha
// Sapphire added 4 more -- Precipice Blades, Origin Pulse, Dragon
// Ascent, Hyperspace Fury -- bringing the total to 621; 58+4=62 matches
// the live PokeAPI count exactly).
// GEN_MAX_MOVE_ID[7] = 742 -- M12, the 121 Gen VII moves (622-742).
// GEN_MAX_MOVE_ID[8] = 850 -- M13, the 108 Gen VIII moves (743-850),
// including later PLA records retained in the generic snapshot.
// GEN_MAX_MOVE_ID[9] = 919 (M15-0) -- confirmed live 2026-09-12 against
// PokeAPI /generation/9 `.moves`: exactly 69 moves introduced in
// Generation IX, ids 851-919, contiguous, no gaps. Live key as of the
// M15-A5 flip -- TARGET_GENS includes 9, same as GEN_MAX_SPECIES[9] above.
export const GEN_MAX_MOVE_ID = {
  1: 165,
  2: 251,
  3: 354,
  4: 467,
  5: 559,
  6: 621,
  7: 742,
  8: 850,
  9: 919
};

// Per-generation move-id range for the "live cap" assertion (verifyMoveCap
// in seed-moves.mjs / verify-moves.mjs): `min` is the lowest move id
// introduced in generation `gen`, `count` is how many moves that
// generation introduces (min..min+count-1 must be contiguous with no
// gaps, per PokeAPI /generation/{gen}). Gens 1-3 don't need this shape
// (their "introduced" range is just 1..GEN_MAX_MOVE_ID[gen], no lower
// bound to check). gen 5 added as part of M10 Task b -- the callers that
// loop over "which gens have a live-cap range" now read
// Object.keys(GEN_MOVE_RANGE) rather than TARGET_GENS, so this table
// (not TARGET_GENS) is what actually drives which gens get the live
// check, decoupled from the GENERATIONS flip switch.
// gen 6 added as part of M11 Task b, same live-cap shape as gen 4/5.
// Gen VII adds move ids 622-742 (121 moves), confirmed by the live
// PokeAPI /generation/7 list. Gen VIII adds ids 743-850 (108 moves),
// confirmed by /generation/8; the Sword/Shield usable subset is a
// separate curated roster consumed by the game-aware move resolver.
// gen 9 added as part of M15-0. Confirmed live 2026-09-12 against
// PokeAPI /generation/9: moves 851-919 (69 moves), contiguous, no gaps.
export const GEN_MOVE_RANGE = {
  4: { min: 355, count: 113 },
  5: { min: 468, count: 92 },
  6: { min: 560, count: 62 },
  7: { min: 622, count: 121 },
  8: { min: 743, count: 108 },
  9: { min: 851, count: 69 }
};

// NATIONAL_MAX bumped 386 -> 493 in M9c part 2, now that Gen IV sprites
// (diamond-pearl, platinum, heartgold-soulsilver + a widened default.json)
// give this project real coverage of the whole 1-493 range. Audited every
// consumer across scripts/ before bumping (2026-08-30) -- see
// docs/HANDOFF.md M9c notes and the per-file findings below. The constant
// was overloaded: some callers meant "the highest national id this
// project covers" (correctly widens to 493), others meant "the species
// range THIS dataset/generation covers" (must NOT float just because the
// shared constant did) and needed to read GEN_MAX_SPECIES[N] directly
// instead:
//   - verify-sprites.mjs: default.json now asserts exact coverage
//     1..NATIONAL_MAX (493) -- correct, this file genuinely covers the
//     full range post-seed. ruby-sapphire/emerald are Gen III games and
//     were switched to bound against GEN_MAX_SPECIES[3] (386) directly --
//     they must NOT be expected to cover 387-493, they're Gen III sprite
//     sets that legitimately stop at 386.
//   - verify-dex.mjs / seed-dex.mjs: already bounded via
//     `Math.max(...Object.values(GEN_MAX_SPECIES))` (a deliberate M9a
//     workaround for this exact overload, predating this bump) --
//     unaffected either way, confirmed still green.
//   - verify-stats.mjs: THREE call sites used NATIONAL_MAX to mean "the
//     Gen III species cap" (filtering gen4.json down to the 387-493
//     "extra" range, and cross-checking gen3.json against gen4.json for
//     their overlapping 1-386 range) -- these silently break/crash once
//     NATIONAL_MAX no longer equals 386 (confirmed empirically: the
//     Gen-IV-range filters return an empty set, and the gen3/gen4
//     cross-check loop walks past gen3.json's end). Fixed to read
//     GEN_MAX_SPECIES[3] instead, which is what they actually meant --
//     zero behavior change for ids 1-386, no more crash for 387-493. This
//     is the one call site outside this task's owned files that
//     genuinely needed a source-level fix, not just a read; disclosed in
//     the M9c part 2 handoff/PR notes since verify-stats.mjs isn't an
//     owned file for this step.
//   - verify-evolution.mjs: its species sweep upper bound is NATIONAL_MAX
//     too, but its per-stage assertions already key off GEN_MAX_SPECIES
//     directly (unaffected). Bumping only widens which species' evolution
//     chains get swept (386 -> 493) -- confirmed still 0 violations after
//     the wider sweep (202 -> 246 unique chains), so left untouched. Its
//     one stale comment/label ("species 1-386") is now inaccurate text
//     but not a functional bug.
//   - seed-gen-data.mjs (not run by verify:all, only by `npm run
//     seed:gen`): four call sites have the same "meant GEN_MAX_SPECIES[3]"
//     shape as verify-stats.mjs's and will break on a future re-seed.
//     Left unfixed (out of scope for this step, no verify:all impact) --
//     flagged for whoever next runs `npm run seed:gen`.
//
// M10 Task a bump: 493 -> 649 (Gen V, Black/White's original-unova and
// Black2/White2's updated-unova dexes; national dex widened to 649).
// Re-audited every consumer the same way as the 386->493 bump above:
//   - seed-dex.mjs / verify-dex.mjs: unaffected, already bounded via
//     Math.max(...Object.values(GEN_MAX_SPECIES)) (widens itself to 649).
//   - verify-stats.mjs / verify-abilities.mjs / seed-gen-data.mjs: all
//     their per-generation bounds are hardcoded 386/493 literals or
//     GEN_MAX_SPECIES[3], not NATIONAL_MAX -- unaffected (Gen V stats/
//     abilities are a separate M10 task, out of scope here).
//   - verify-evolution.mjs: its species sweep upper bound is NATIONAL_MAX
//     (now walks 1-649 instead of 1-493); this only widens which chains
//     get swept and is a live/online-only check -- no assertion assumes
//     the old ceiling.
//   - verify-sprites.mjs: its default.json coverage check asserted exact
//     coverage 1..NATIONAL_MAX -- genuinely broken by this bump, since
//     Gen V sprites aren't seeded by this task (src/data/sprites/ is an
//     explicit must-not-touch file for this step, owned by a separate
//     M10 task). Fixed the one call site to read GEN_MAX_SPECIES[4]
//     directly instead (what it actually meant: "the range default.json
//     currently, genuinely covers"), same shape as the verify-stats.mjs
//     fix from the previous bump. Disclosed as the one out-of-owned-
//     files fix this step required.
//   - seed-sprites.mjs: MISSED in the first pass of this audit (reviewer
//     caught it) -- its `const TOTAL = NATIONAL_MAX` seeds default.json
//     over 1..NATIONAL_MAX, which would have re-seeded a Gen-V-sized
//     default.json (1..649) the moment anyone ran `npm run seed:sprites`,
//     directly contradicting verify-sprites.mjs's now-GEN_MAX_SPECIES[4]-
//     bounded check above -- the seeder and verifier could no longer both
//     be satisfied. Fixed to `const TOTAL = GEN_MAX_SPECIES[4]` (same
//     "highest *seeded* sprite generation, not the project's national-id
//     ceiling" reasoning as verify-sprites.mjs's fix), confirmed by
//     running the real seeder against the warm cache and diffing
//     src/data/sprites/ (empty diff -- see M10 Task a follow-up notes).
// M11-a bump: 649 -> 721 (Gen VI, X/Y's three Kalos dexes and ORAS's
// updated-hoenn). Audited every consumer the same way as the two prior
// bumps documented above:
//   - seed-dex.mjs / verify-dex.mjs: unaffected, already bounded via
//     Math.max(...Object.values(GEN_MAX_SPECIES)) (widens itself to 721).
//   - verify-stats.mjs / verify-abilities.mjs / seed-gen-data.mjs: Gen VI
//     stats/abilities are a separate M11 task (M11-b), out of scope for
//     this bump; their bounds are hardcoded literals or GEN_MAX_SPECIES[3],
//     not NATIONAL_MAX -- unaffected.
//   - verify-evolution.mjs: its species sweep upper bound is NATIONAL_MAX
//     (now walks 1-721 instead of 1-649); only widens which chains get
//     swept, a live/online-only check -- no assertion assumes the old
//     ceiling.
//   - verify-sprites.mjs / seed-sprites.mjs: both already read
//     GEN_MAX_SPECIES[5] directly (fixed at the 493->649 bump), not
//     NATIONAL_MAX -- unaffected; Gen VI sprites are out of scope here.
// Every seeder (seed:dex, seed:gen, seed:moves, seed:sprites, seed:tms,
// seed:type-chart) was re-run after this bump per docs/HANDOFF.md's
// "bump a shared constant -> run every seeder" rule; see the M11-a
// session record in HANDOFF.md for the result.
//
// M15-0 audit (2026-09-12): NOT bumped to 1025 this milestone -- doing so
// would make `npm run seed:dex` rewrite src/data/dex/national.json for
// real (seed-dex.mjs's `kept.length === NATIONAL_MAX` exact-equality
// assert; PokeAPI's live national dex already has all 1025 entries), a
// forbidden data change here. Deferred to M15-A1, alongside the
// paldea/kitakami/blueberry dex files. Full per-consumer audit table
// (seed-dex.mjs, verify-dex.mjs, verify-evolution.mjs, verify-sprites.mjs,
// verify-stats.mjs, seed-species-availability.mjs, src/lib/dex.ts) is in
// this milestone's session report, for docs/HANDOFF.md (M15-C).
//
// M15-A1 bump (2026-09-12): 905 -> 1025 (Gen IX, Pecharunt). Re-audited
// every consumer per docs/HANDOFF.md's "bump a shared constant -> run
// every seeder" rule:
//   - seed-dex.mjs: bounded via Math.max(...Object.values(GEN_MAX_SPECIES))
//     for its regional loops (unaffected -- self-widens); its national
//     entry uses NATIONAL_MAX directly for the exact-equality assert
//     (`kept.length === NATIONAL_MAX`) -- this is the intended effect:
//     re-seeding national.json for real, 1025 entries.
//   - verify-dex.mjs: national checks (count/contiguity/boundaries) key
//     off NATIONAL_MAX directly -- intended effect, now assert 1025 /
//     #1025 Pecharunt instead of 905 / #905 Enamorus.
//   - verify-evolution.mjs: species sweep upper bound is NATIONAL_MAX --
//     only widens which chains get swept (905 -> 1025); no assertion
//     assumes the old ceiling, confirmed by inspection.
//   - verify-seeders.mjs: re-run after every seeder per this file's own
//     protocol; green (see gate output in the session report).
//   - verify-sprites.mjs: reads GEN_MAX_SPECIES[8] directly (fixed at an
//     earlier bump), NOT NATIONAL_MAX -- unaffected; default.json
//     widening to cover Gen IX sprites is a separate task (M15-A3), left
//     untouched here.
//   - scripts/seed-species-availability.mjs: had its OWN local
//     `NATIONAL_MAX = 905` constant, entirely decoupled from this file's
//     export (never imported it) -- NOT bumped by this edit. Generalized
//     in this same milestone task (M15-A1 item 4) into a per-dataset
//     table where the Sword/Shield dataset keeps its own literal 905
//     roster-complement bound (byte-identical output preserved) and the
//     new scarlet-violet-post-indigo-disk dataset computes its complement
//     over 1..1025 explicitly, not by importing/bumping this constant.
export const NATIONAL_MAX = 1025;

// Pinned Pokemon Showdown commit, obtained via:
// GET https://api.github.com/repos/smogon/pokemon-showdown/commits/master
//
// M18-5: at this pinned SHA, data/pokedex.ts still gives 5 Legends: Z-A Mega
// formes the wrong ability -- absol-mega-z, garchomp-mega-z, lucario-mega-z
// (each inherits its non-Z Mega's ability instead of its own) and
// golisopod-mega, baxcalibur-mega (each inherits its base species' ability).
// M16 adjudicated the real values against Bulbapedia species-INFOBOX
// `abilitym`/`abilitym2` lines (scripts/fixtures/forms-ability-pins-2026-09-13.json
// `correctedFromShowdown`) and shipped the corrected values in
// src/data/forms/gen9.json; scripts/seed-forms.mjs now reproduces that on
// every re-seed via a final override pass (applyAbilityPinsOverride, applied
// after the per-gen ability derivation -- see that file's header comment and
// the function itself) instead of relying on the SHA alone. The SHA is
// deliberately NOT bumped to chase an upstream fix to these 5 formes:
// bumping it re-derives every OTHER generation's rollback data too (the
// gen3-8 Showdown chain walk in seed-forms.mjs, the move/type-chart/learnset
// seeders that also import this constant) purely to pick up 5 ability
// values already pinned independently -- out of scope for this fix, and
// each of those seeders would need its own from-scratch re-verification
// against the new commit. Showdown's master has since corrected these same
// five values (per the M18-5 planning note) -- when the SHA is next bumped
// for an unrelated reason, this override pass still applies harmlessly (the
// pin already matches the corrected upstream value).
export const SHOWDOWN_SHA = "bb179fbf8449e3c31632bd56f671ffb4404fa6e7";

// Real Gen VIII-era chain, newest to oldest for this release.
//
// M15-0: confirmed live (GitHub contents API at the pinned SHOWDOWN_SHA)
// that Generation IX has NO mods/gen9 directory -- Showdown's gen 9 data
// lives at the repo's HEAD, data/pokedex.ts, which scripts/seed-gen-data.mjs
// already fetches unconditionally (as `currentText`) before this CHAIN is
// even walked, since every existing generation's rollback starts from
// that same "current" snapshot. So the "head layer" this array's old
// comment anticipated needs no new CHAIN entry: appending a literal
// "head" or "gen9" string here would only make the mods-fetch loop 404
// against a path that doesn't exist (mods/head/pokedex.ts or
// mods/gen9/pokedex.ts -- tolerated, but pointless). seed-gen-data.mjs
// captures the Gen IX state as `snapshots.gen9` right before this CHAIN's
// rollback begins; see that script's comment at the capture site. This
// array itself stays exactly the real Gen VIII-and-older mod chain.
// `mods/gen9dlc1` and `mods/gen9predlc` exist upstream too but are PRE-DLC
// snapshots -- explicitly NOT used for the post-Indigo-Disk SV state this
// project targets (M15-A assumption).
export const SHOWDOWN_CHAIN = ["gen8", "gen7", "gen6", "gen5", "gen4", "gen3", "gen2", "gen1"];

// Generations this project seeds/verifies data for. Widened to include 9
// as part of the M15-A5 flip (games.ts's GENERATIONS is now [1..9] too --
// verify-evolution.mjs's structural gate hard-asserts the two stay
// equal). Drives seed-moves.mjs / seed-type-chart.mjs / verify-moves.mjs /
// verify-type-chart.mjs. The M15-A2-staging-only STAGED_GENS knob (a
// superset used to seed/verify gen 9's data ahead of the runtime flip,
// the same staging pattern M10/M11/M12 each used for their own
// generation) was deleted again at this flip -- every former
// STAGED_GENS caller now reads TARGET_GENS directly.
export const TARGET_GENS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// Regional dex JSON files (src/data/dex/*.json) that provide national-id
// -> name coverage for the species range a generation ADDS (gen 3's entry
// covers the whole 1-386 base range since gens 1-3 share one dex-name
// pool; gen 4/5's entries cover only their own new range, 387-493 /
// 494-649). Used by seed-gen-data.mjs's per-gen id/name cross-validation
// loop (buildGen refactor, M11-0). "johto" was renamed to
// "original-johto" in M8a to disambiguate from Gen IV's "updated-johto".
// Gen VIII's entry gains "hisui" (M14-a): Legends: Arceus' regional dex
// adds species-range coverage (e.g. Rowlet/Cyndaquil/Oshawott lines,
// Hisui-native species like Wyrdeer/Kleavor/Basculegion) beyond the
// Sword/Shield-era trio seeded here already. Confirmed this table's only
// consumer (seed-gen-data.mjs's per-gen id/name cross-validation loop)
// still works after the widen by running `npm run verify:seeders`.
// Gen 9 entry: all five region dex JSON files it needs
// (paldea/kitakami/blueberry for Scarlet/Violet + DLC, seeded M15-A1;
// lumiose-city/hyperspace for Legends: Z-A, seeded M15-B1) now exist.
// TARGET_GENS includes 9 as of the M15-A5 flip, so this table's only
// consumer -- seed-gen-data.mjs's per-gen id/name cross-validation loop,
// which iterates `TARGET_GENS.filter(g => g >= 3)` -- now genuinely
// reads this gen-9 entry and cross-validates paldea/kitakami/blueberry
// species names the same way every other generation's entry always has
// (Legends: Z-A's own species-availability wiring is a separate,
// still-pending task -- lumiose-city/hyperspace are listed here but
// legends-za is not yet a registered game).
export const GEN_DEX_REGIONS = {
  3: ["kanto", "original-johto", "hoenn"],
  4: ["original-sinnoh", "extended-sinnoh", "updated-johto"],
  5: ["original-unova", "updated-unova"],
  6: ["kalos-central", "kalos-coastal", "kalos-mountain", "updated-hoenn"],
  7: ["original-alola", "updated-alola", "letsgo-kanto"],
  8: ["galar", "isle-of-armor", "crown-tundra", "hisui"],
  9: ["paldea", "kitakami", "blueberry", "lumiose-city", "hyperspace"]
};
