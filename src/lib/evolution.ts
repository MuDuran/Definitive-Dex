// Pure evolution-chain filtering for a given generation.
//
// PokeAPI's /evolution-chain/{id} always returns the CURRENT (post-latest-gen)
// full chain. Older generations need two corrections applied to that chain:
//   - species that didn't exist yet in that gen must be hidden (e.g. Steelix
//     #208 doesn't exist in Gen 1; Crobat #169 doesn't exist until Gen 2)
//   - baby pre-evolutions added in a later gen (e.g. Pichu #172, added in
//     Gen 2 as Pikachu's pre-evolution) must be hidden too, which means the
//     chain's effective ROOT changes per generation (Pikachu becomes the
//     root in Gen 1; Azurill #298 only becomes the root once Gen 3 exists).
//
// Additionally, `evolution_details[]` holds ONE ENTRY PER VERSION GROUP --
// not one entry per species transition. `filterChainForGen` must pick the
// right entry out of that array per stage; see `pickDetail` below.
//
// This module is intentionally dependency-free at runtime: it's imported
// both by the app (via the TS build) and directly by
// scripts/verify-evolution.mjs under Node's native TypeScript support, so it
// must use only erasable TypeScript syntax (no enums/namespaces) and must not
// import anything that isn't itself erasable (no "@/" path aliases, no JSON
// imports, no non-type imports). version-groups.ts is a relative import of
// another erasable-TS, import-free module, so it's fine here.
//
// The "./version-groups.ts" import below needs its literal ".ts" extension
// because this file is loaded RAW by Node (scripts/verify-evolution.mjs,
// via --experimental-strip-types) and Node's ESM resolver requires an exact,
// existing extension for relative specifiers -- it will not infer ".ts" from
// an extensionless or ".js" specifier the way a bundler does. That in turn
// requires "allowImportingTsExtensions": true in tsconfig.json (safe there
// because the project already runs with "noEmit": true).

import type { ChainLink, EvolutionDetail } from "./pokeapi/types";
import { VERSION_GROUP_GEN } from "./version-groups.ts";

// Which region a Sinnoh-only Gen IV location-evolution site belongs to.
// HGSS (region "johto") doesn't have Mt. Coronet, Eterna Forest or Route
// 217 -- Bulbapedia: "The Ice Rock is not present in HeartGold and
// SoulSilver, so Eevee cannot evolve into Glaceon in these games" (same
// reasoning for Leafeon/Mt. Coronet's Magnezone). Hand-maintained like
// GEN_MAX_SPECIES_LOCAL above -- widen this table alongside new
// location-gated evolutions in later milestones (Gen V+ adds several).
const LOCATION_REGION: Record<string, string> = {
  "mt-coronet": "sinnoh",
  "eterna-forest": "sinnoh",
  "sinnoh-route-217": "sinnoh",
  // Gen V location-gated evolutions (Magnezone/Probopass via Chargestone
  // Cave, Leafeon via Pinwheel Forest, Glaceon via Twist Mountain) --
  // three sites gating four evolutions total. All four Unova games
  // (Black/White/Black 2/White 2) share region "unova" and all three
  // sites exist in every one of them, so this entry never actually
  // prunes anything today; it exists so the unknown-kind
  // gate's LOCATION_REGION-membership check passes and so a future
  // region split (there is none currently) has a documented place to
  // land.
  "chargestone-cave": "unova",
  "pinwheel-forest": "unova",
  "twist-mountain": "unova",
  // Gen VI location-gated evolutions, confirmed live against PokeAPI's
  // evolution-chain sweep (species 1-721 under x-y/omega-ruby-alpha-
  // sapphire, M11-d): Magnezone and Probopass evolve via Kalos Route 13
  // in X/Y and via New Mauville in Omega Ruby/Alpha Sapphire; Leafeon
  // evolves via Kalos Route 20 (X/Y) or Petalburg Woods (ORAS); Glaceon
  // evolves via Frost Cavern (X/Y) or Shoal Cave (ORAS). Each pair is
  // region-exclusive the same way the Gen IV Sinnoh sites are: reachable
  // under its own game's region, pruned under the other.
  "kalos-route-13": "kalos",
  "new-mauville": "hoenn",
  "kalos-route-20": "kalos",
  "petalburg-woods": "hoenn",
  "frost-cavern": "kalos",
  "shoal-cave": "hoenn",
  // Gen VII location-gated evolutions, confirmed live against PokeAPI's
  // evolution-chain sweep (species 1-809 under sun-moon/ultra-sun-ultra-
  // moon/lets-go-pikachu-lets-go-eevee, M12): Magnezone and Probopass
  // evolve via Blush Mountain, Leafeon via Lush Jungle, Glaceon (and
  // Crabrawler -> Crabominable, which shares the same location detail)
  // via Mount Lanakila -- all three sites are Alola locations, so all
  // three games' region ("alola" for Sun/Moon/Ultra Sun/Ultra Moon)
  // reach them; Let's Go Pikachu/Eevee's region is "kanto", so these
  // stages are correctly pruned there (none of these four species are in
  // letsgo-kanto's dex anyway, confirmed empty lookups against
  // src/data/dex/letsgo-kanto.json).
  // Fix round 2 (M12 Task d, review item 1): per Bulbapedia's "Special
  // magnetic field" article (Alola section, raw wikitext), the field is
  // present in "Blush Mountain{{sup/7|USUM}} and Vast Poni Canyon" --
  // i.e. Vast Poni Canyon has the field in ALL FOUR mainline Gen VII
  // games (Sun/Moon/Ultra Sun/Ultra Moon); Blush Mountain is an
  // ADDITIONAL site that only exists once Ultra Sun/Ultra Moon are
  // played, not a replacement for Vast Poni Canyon there. So there is no
  // clean per-game split of "the" site -- Vast Poni Canyon is simply
  // correct under every game. Blush Mountain is intentionally NOT
  // modelled as a per-game answer (the UI renders one location per
  // evolution, and Vast Poni Canyon is the universally-true one) -- see
  // LOCATION_OVERRIDE_BY_GAME below for how Magnezone/Probopass/Vikavolt
  // are pinned to it.
  "blush-mountain": "alola",
  "lush-jungle": "alola",
  "mount-lanakila": "alola",
  // Charjabug -> Vikavolt also evolves at Vast Poni Canyon's Magnetic
  // Field (same discovery pass as the three above).
  "vast-poni-canyon": "alola",
  "dusty-bowl": "galar",
  "tower-of-darkness": "galar",
  "tower-of-waters": "galar"
};

// Curated per-species, per-GAME location override for cases where
// PokeAPI's evolution_details genuinely cannot be disambiguated by
// version_group alone -- Magnezone (462), Probopass (476) and Vikavolt
// (738) all carry duplicate "sun-moon"-tagged location details (Blush
// Mountain AND Vast Poni Canyon) and ZERO "ultra-sun-ultra-moon"-tagged
// ones (confirmed live against PokeAPI's evolution-chain data), so
// `pickDetail`'s exact-match `.find()` returns whichever detail PokeAPI
// happens to list first -- which is NOT consistent across these three
// species (PokeAPI lists Vikavolt's two details in the opposite order
// from Magnezone's/Probopass's), so without this override the three
// species would render two DIFFERENT answers for the same game under
// the same mechanic, purely by array-order accident.
//
// Per Bulbapedia's "Special magnetic field" article (Alola section), the
// real answer is Vast Poni Canyon in ALL FOUR mainline games (Sun/Moon/
// Ultra Sun/Ultra Moon) -- Blush Mountain is an Ultra Sun/Ultra Moon-
// ADDITIONAL site (present alongside Vast Poni Canyon there, not instead
// of it), so it is never the one game-specific answer to give and is
// intentionally not modelled here; Vast Poni Canyon is true under every
// game, so pinning all three species to it for all four games makes the
// UI render one consistent, source-backed location per evolution. This
// table is applied in resolveChildren by gameId (not versionGroupName,
// which all four games don't fully share) after methodFromDetail
// resolves the method, so pickDetail's general selection logic is
// untouched and every other species/version group is unaffected. A
// gameId not covered by an entry here (or a species not listed) falls
// through to pickDetail's normal resolution.
const LOCATION_OVERRIDE_BY_GAME: Record<number, Record<string, string>> = {
  462: {
    sun: "vast-poni-canyon",
    moon: "vast-poni-canyon",
    "ultra-sun": "vast-poni-canyon",
    "ultra-moon": "vast-poni-canyon"
  }, // Magnezone
  476: {
    sun: "vast-poni-canyon",
    moon: "vast-poni-canyon",
    "ultra-sun": "vast-poni-canyon",
    "ultra-moon": "vast-poni-canyon"
  }, // Probopass
  738: {
    sun: "vast-poni-canyon",
    moon: "vast-poni-canyon",
    "ultra-sun": "vast-poni-canyon",
    "ultra-moon": "vast-poni-canyon"
  } // Vikavolt
};

// M14-d fix round 2 (planner decision, item 5a): Legends: Arceus has no
// trading mechanic at all, so every trade-based evolution PokeAPI still
// tags under an old (gold-silver/diamond-pearl) version group is, for a
// PLA caller, resolved via its Bulbapedia-documented "In Legends: Arceus"
// item-exposure replacement instead. This is a targeted, per-species,
// per-game rewrite (same shape as LOCATION_OVERRIDE_BY_GAME above) applied
// AFTER methodFromDetail in resolvePickedMethod -- not a new EvoMethod
// kind, since the underlying mechanic (use an item) is already fully
// modelled as "useItem"; only which PokeAPI trigger it's tagged under
// differs between games.
//
// "linkingCord": four species with a bare `trade` (no held item) --
// Bulbapedia "Linking Cord": "It allows Kadabra, Machoke, Graveler, and
// Haunter to evolve into Alakazam, Machamp, Golem, and Gengar,
// respectively [in Legends: Arceus]."
// "sameItem": eight species whose mainline detail is `tradeItem` (a
// specific held item) -- Legends: Arceus simply "uses" that same item
// directly instead of trading while holding it. Verified individually on
// each species' Bulbapedia page's Legends: Arceus evolution prose: Scizor
// ("using a Metal Coat item"), Steelix ("exposed to a Metal Coat"),
// Rhyperior (Bulbapedia "Protector": "Causes Rhydon to evolve into
// Rhyperior when used on it in Pokémon Legends: Arceus"), Electivire
// ("evolves from Electabuzz when exposed to an Electirizer"), Magmortar
// ("evolves from Magmar when exposed to a Magmarizer"), Dusknoir
// ("evolves from Dusclops when exposed to a Reaper Cloth"), Porygon2
// (Bulbapedia "Up-Grade": "due to the absence of held items, the Upgrade
// simply needs to be used on Porygon to trigger the Evolution"),
// Porygon-Z ("evolves from Porygon2 when exposed to a Dubious Disc").
//
// Politoed (186), Slowking (199) and Kingdra (230) are intentionally
// EXCLUDED even though they're also trade-with-item evolutions elsewhere
// -- none of the three is a member of the Hisui dex
// (src/data/dex/hisui.json), so they're unreachable under PLA regardless
// and including an override for them would never be exercised (and would
// misleadingly imply they're obtainable).
// Keyed by the EVOLVED (child/target) species id -- resolvePickedMethod
// always receives targetSpeciesId, never the parent.
const PLA_TRADE_REWRITE: Record<number, "linkingCord" | "sameItem"> = {
  65: "linkingCord", // Alakazam (from Kadabra)
  68: "linkingCord", // Machamp (from Machoke)
  76: "linkingCord", // Golem (from Graveler)
  94: "linkingCord", // Gengar (from Haunter)
  208: "sameItem", // Steelix (from Onix)
  212: "sameItem", // Scizor (from Scyther)
  464: "sameItem", // Rhyperior (from Rhydon)
  466: "sameItem", // Electivire (from Electabuzz)
  467: "sameItem", // Magmortar (from Magmar)
  474: "sameItem", // Porygon-Z (from Porygon2)
  233: "sameItem", // Porygon2 (from Porygon)
  477: "sameItem" // Dusknoir (from Dusclops)
};

// M14-d fix round 2 (item 5b): Probopass in Legends: Arceus. PokeAPI tags
// its Thunder Stone alternative detail "scarlet-violet" (gen 9), which is
// simply wrong for PLA's purposes -- Bulbapedia "Probopass (Pokémon)":
// "From Pokémon Legends: Arceus onwards, Nosepass is also able to evolve
// into Probopass when exposed to a Thunder Stone" (the mechanic
// ORIGINATES in PLA; PokeAPI's version-group tag reflects only the most
// recent title it checked, a known PokeAPI limitation, not a Bulbapedia
// disagreement -- recorded here rather than silently worked around).
// Without this override, Probopass's only other candidate detail is a
// wrong-region Alola magnetic-field location (Hisui has none), which gets
// pruned by the ordinary region check, making Probopass entirely
// unreachable under PLA -- a real regression Bulbapedia contradicts.
// Applied as an unconditional override (bypassing methodFromDetail and the
// region-prune both) because no PokeAPI-tagged detail correctly describes
// this mechanic for this specific game.
const PLA_METHOD_OVERRIDE: Record<number, EvoMethod> = {
  476: { kind: "useItem", item: "thunder-stone" } // Probopass
};

// M14-e1: Legends: Arceus has no held-item mechanic at all (PLA_CAPS.
// hasHeldItems: false -- Bulbapedia "Pokémon Legends: Arceus" Features:
// "Abilities, held items, breeding, Eggs, and Pokérus have been
// removed"), so rendering a mainline "level up holding X" detail
// (`levelHoldingItem`) under this game is simply false: nothing can hold
// an item in PLA. Bulbapedia's own item pages document the actual PLA
// replacement mechanic for every held-item evolution reachable in the
// Hisui dex -- the item is USED ON the Pokémon directly (the same
// exposure mechanic PLA_TRADE_REWRITE's "sameItem" case already models
// for trade-item evolutions), with any day/night qualifier preserved.
// Verified live 2026-09-12 against each item's own Bulbapedia page:
//   - "Razor Claw": "the Razor Claw simply has to be used on Sneasel
//     during the night or Hisuian Sneasel during the day to evolve them"
//     -- Sneasel -> Weavile (night), Sneasel -> Sneasler (day).
//   - "Razor Fang": "the Razor Fang causes Gligar to evolve into
//     Gliscor when used during the night."
//   - "Oval Stone": "Happiny evolves into Chansey when exposed to an
//     Oval Stone during the day."
// These are the only three held-item mainline evolutions whose species
// are reachable in the Hisui dex (Feebas/Milotic's Prism Scale evolution
// is not: neither species is a hisui.json member) -- so this rewrite is
// applied generally (any `levelHoldingItem` detail selected for a
// legends-arceus caller), not species-keyed, since the underlying rule
// ("PLA never has held items; it always uses the item instead") is
// unconditional, and a species-keyed allowlist would silently render the
// old wrong wording for any future PokeAPI addition instead of failing
// loudly. `useItemDay`/`useItemNight` are new EvoMethod kinds (a plain
// `useItem` would drop the day/night qualifier Bulbapedia's wording
// requires); a `levelHoldingItem` with no time_of_day (none exist in the
// three cases above, but guarded for completeness) falls back to plain
// `useItem`.
function rewritePlaHeldItem(method: EvoMethod): EvoMethod {
  if (method.kind !== "levelHoldingItem" || method.item == null) return method;
  if (method.time === "day") return { kind: "useItemDay", item: method.item };
  if (method.time === "night") return { kind: "useItemNight", item: method.item };
  return { kind: "useItem", item: method.item };
}

// Curated version-locked evolution kinds: PokeAPI tags mutually-exclusive
// per-GAME evolution details/branches under ONE shared version_group when
// a version-group pairs two games whose evolution outcome genuinely
// differs (Sun vs Moon, Ultra Sun vs Ultra Moon) -- versionGroupName alone
// can't disambiguate them, only the specific gameId can. Two shapes seen
// in Gen VII, both confirmed live against PokeAPI:
//   - Rockruff (744) -> Lycanroc: ONE child with THREE evolution_details,
//     all tagged "sun-moon", differing only by time_of_day (day/night/
//     dusk) -- see VERSION_LOCKED_TIME, applied inside pickDetail.
//   - Cosmoem (790) -> Solgaleo/Lunala: TWO children, each with its OWN
//     single "sun-moon"-tagged detail -- there is no field on either
//     detail that says "only in Sun" vs "only in Moon", so without this
//     table BOTH branches render as reachable under every Gen VII game.
//     See VERSION_LOCKED_CHILD_GAMES, applied inside resolveChildren.
// Bulbapedia citations: "Rockruff (Pokémon)" ("In Generation VII, Rockruff
// only evolves into Midday Form Lycanroc in Pokémon Sun and Ultra Sun, and
// Midnight Form Lycanroc in Pokémon Moon and Ultra Moon"); "Cosmoem
// (Pokémon)" (evolves into Solgaleo in Sun/Ultra Sun, Lunala in Moon/Ultra
// Moon). Dusk Form (USUM-exclusive, Own Tempo ability) is intentionally
// NOT modelled here -- falls back to plain "level" as before, since forms
// stay species-level until M16 (see the existing methodFromDetail comment
// on Rockruff).
const VERSION_LOCKED_TIME: Record<string, "day" | "night"> = {
  sun: "day",
  "ultra-sun": "day",
  moon: "night",
  "ultra-moon": "night"
};

const VERSION_LOCKED_CHILD_GAMES: Record<string, string[]> = {
  solgaleo: ["sun", "ultra-sun", "sword"],
  lunala: ["moon", "ultra-moon", "shield"]
};

// Version groups whose evolution_details entries must NEVER participate in
// pickDetail's "nearest gen <= target" fallback -- they may only be
// selected by an EXACT version-group match (the caller's versionGroupName /
// evolutionVersionGroups list). Added M14-d.
//
// The trap this closes: PokeAPI tags Voltorb(100)->Electrode(101) with TWO
// evolution_details -- a red-blue (gen 1) level-30 detail, and a
// legends-arceus (gen 8) leaf-stone detail (base_form voltorb-hisui,
// evolved_form electrode-hisui). Without this table, BDSP (gen 8,
// version group "brilliant-diamond-shining-pearl") has no exact match for
// either detail, so pickDetail's ordinary "largest vgGen <= target gen"
// fallback picks the legends-arceus detail (vgGen 8) over the red-blue one
// (vgGen 1), silently serving Voltorb->Electrode via Leaf Stone to a game
// that has no such requirement (Bulbapedia: Electrode still evolves from
// Voltorb via level 30 in Brilliant Diamond and Shining Pearl, unchanged
// from Diamond/Pearl). This is the same "a version group is not a game"
// class of bug as Rockruff/Cosmoem (see the comments above), except here
// the ambiguity is between two DIFFERENT generations' worth of detail
// rather than two games sharing one version group.
//
// HISTORY -- widened, then reverted (M14-d fix round 2, reviewer FAIL):
// round 1's fix widened this to ALL SIX Gen VIII groups (sword-shield,
// the-isle-of-armor, the-crown-tundra, brilliant-diamond-shining-pearl,
// legends-arceus, lets-go-pikachu-lets-go-eevee), reasoning that no Gen
// VIII title's details are ever truthful for a DIFFERENT Gen VIII title.
// That reasoning was WRONG for Legends: Arceus specifically: PLA reuses
// several Sword/Shield-introduced mechanics wholesale where PokeAPI never
// gave PLA its OWN tagged detail -- e.g. Sylveon's evolution in PLA
// resolves via the sword-shield-tagged detail (known_move_type fairy, no
// affection requirement -- PLA has no Amie/affection stat), and Alolan
// Ninetales in PLA resolves via the-isle-of-armor's Ice Stone detail
// (base_form vulpix-alola/evolved_form ninetales-alola -- PLA's Vulpix in
// Alabaster Icelands genuinely IS the Alolan variety, and Alolan Vulpix's
// Ice Stone method is consistent across every game it appears in).
// Isolating those two groups therefore broke PLA (deleted Magnezone/
// Leafeon/Glaceon's fallback location entirely in one direction, AND wrongly
// forced Ninetales to Fire Stone / Sylveon to affection in another),
// something the PLA sweep's unknown-kind/unmapped-location gates could not
// see because the WRONG answers were still fully-modelled, valid EvoMethod
// values -- not "unknown". Reverted back to the ORIGINAL two-group list
// below (the M14 plan's decision 8) after reviewer verification: 0
// regressions across all 14,539 registered-game (chain x game)
// combinations, BDSP == Diamond/Pearl with 0 diffs (via the SEPARATE,
// narrowly-targeted LEGACY_MECHANICS_GAMES rule below, not by isolating
// Sword/Shield's tags), and PLA back to its full, correct transition set.
// The lesson generalizes the same way M12's "special magnetic field"
// lesson did: a version group is not a game, but ALSO isolating a whole
// generation's worth of groups from EVERY other same-generation game is
// too blunt an instrument when one of those "other" games (PLA) legitimately
// inherits several of that generation's mechanics wholesale.
//
// "legends-arceus": Confirmed live 2026-09-12 that 18 species carry a
// legends-arceus-tagged evolution_details entry (Wyrdeer, Overqwil,
// Basculegion, Ursaluna, Kleavor, Sneasler, Electrode, Arcanine, Samurott,
// Lilligant, Zoroark, Braviary, Sliggoo, Goodra, Avalugg, Decidueye,
// Quilava, Typhlosion) -- Electrode is the only one of these with ANOTHER
// non-legends-arceus detail on the same target species, so it's the only
// one the fallback could otherwise leak into a different game, but the
// isolation rule is written generally rather than special-cased to
// Electrode alone (any future legends-arceus-tagged detail added to
// PokeAPI gets the same protection automatically).
//
// "lets-go-pikachu-lets-go-eevee": no cached evolution_details entry
// actually carries this tag today (LGPE reuses red-blue's -- Pikachu's
// own evolution_details is red-blue only, and LGPE's evolution mechanics
// are otherwise identical to Gen I), so adding it here is a no-op against
// every existing chain (confirmed by the differential run described in
// the M14-d report) -- it's added defensively because LGPE is exactly the
// same "isolated, closed-dex, non-mainline" shape as PLA, and a future
// PokeAPI update that DOES tag an LGPE-specific detail should get the same
// protection without another audit.
//
// A game whose own version group IS isolated (PLA itself, or LGPE) is NOT
// blocked from the ordinary fallback when it has no exact-match detail --
// the exact-match branch in pickDetail always runs first and already
// handles "this exact version group has an answer"; this table only
// removes isolated-tagged candidates from OTHER callers' fallback pools.
// Pikachu->Raichu under PLA has no legends-arceus-tagged detail at all, so
// it falls through to the ordinary nearest-gen selection over Raichu's
// red-blue/sun-moon details exactly as before -- unaffected by this rule.
// M15-0: adds the three Gen IX version groups the plan flags -- Legends:
// Z-A (`legends-za`; its `use-move` details already appear on Overqwil in
// the cached evolution data) and its Mega Dimension DLC
// (`mega-dimension`), for the same reason PLA/LGPE are isolated (a
// distinct-mechanics spinoff should not leak details into another
// version group's fallback pool within the same generation); and
// `champions` (Pokemon Champions, id 32 -- never registered as a game at
// all, see src/lib/version-groups.ts's comment on its generation mapping)
// defensively, in case PokeAPI ever attaches an evolution_details entry
// to it. No registered game's fallback pool can reach any of these three
// today (no Gen IX game is registered yet -- GENERATIONS stays [1..8]
// this milestone), so this addition is inert/unreachable until M15-A/B,
// confirmed by the differential in this milestone's report.
const ISOLATED_VERSION_GROUPS = new Set([
  "legends-arceus",
  "lets-go-pikachu-lets-go-eevee",
  "legends-za",
  "mega-dimension",
  "champions"
]);

// M14-d fix round 2 (planner decision, item 2): BDSP's OWN evolution
// mechanics never advanced past what Diamond/Pearl (and Platinum/HGSS)
// already had -- Bulbapedia repeatedly documents BDSP as a faithful remake
// of Diamond/Pearl's mechanics ("Regional form" Trivia: "Pokémon Brilliant
// Diamond and Shining Pearl are the only core series games following the
// introduction of regional forms to not feature them" -- the same
// faithfulness applies to evolution methods generally, confirmed per-case
// below and in the M14-d report). Rather than isolating specific Gen
// VI-VIII version groups one by one (round 1's mistake, which conflated
// "not a BDSP mechanic" with "not a PLA mechanic" -- they are DIFFERENT
// games), this caps the EFFECTIVE generation pickDetail's fallback search
// uses for these two games specifically: no detail tagged to a version
// group newer than gen 4 is ever eligible, regardless of isolation. This
// only affects DETAIL SELECTION inside pickDetail -- filterChainForGen's
// own species-existence cap (GEN_MAX_SPECIES_LOCAL, via the `gen` argument
// callers still pass as 8) is untouched, so BDSP's own Gen IV-VIII species
// (up to its national-cap boundary) still exist and prune correctly; only
// the MECHANISM a stage resolves through is capped at Gen IV.
//
// KNOWN LIMITATION (documented, not silently dropped): BDSP genuinely DOES
// ship a small number of Gen V+ ADDITIONAL alternate evolution methods
// that PokeAPI's evolution-chain data never tags per-version-group at all
// (they're new item-based paths layered onto an existing Gen <= IV
// mechanic, not new triggers) -- confirmed present in BDSP by Showdown's
// pinned `gen8bdsp/pokedex.ts` (e.g. Feebas -> Milotic via trading while
// holding a Prism Scale, a Gen V addition PokeAPI tags "black-white" only,
// vgGen 5 > 4). Because this cap is a blunt generation ceiling rather than
// a per-mechanic curation, such alternates are NOT surfaced as
// `alternatives` under BDSP. This is INCOMPLETE, not FALSE: Milotic's
// Beauty method (min_beauty 170, the Diamond/Pearl-era mechanic, tagged
// "ruby-sapphire" at vgGen 3 <= 4) is genuinely still a valid, unchanged
// way to get Milotic in BDSP, so effectiveGen=4 selecting it is a true
// (if partial) answer, never a fabricated one.
const LEGACY_MECHANICS_GAMES = new Set(["brilliant-diamond", "shining-pearl"]);

// R3 (planner decision, M14-d fix round): games with NO regional forms at
// all must never resolve an evolution via a detail whose base_form or
// evolved_form names one -- Bulbapedia "Regional form" (Trivia section):
// "Pokémon Brilliant Diamond and Shining Pearl are the only core series
// games following the introduction of regional forms to not feature
// them." This is a DIFFERENT gap from R1/ISOLATED_VERSION_GROUPS: a
// species like Rattata->Raticate carries a sun-moon-tagged detail
// (base_form rattata-alola, evolved_form raticate-alola, levelNight) that
// is NOT Gen-VIII-tagged (sun-moon is gen 7, not isolated) and carries no
// `location` field either (so R2's region-aware skip below doesn't apply)
// -- it's a plain level-up detail that only differs from the real
// Kantonian one by which FORM it targets. Without this guard, BDSP's
// nearest-gen fallback (vgGen 7 <= 8) would still pick it over the correct
// red-blue-tagged Kantonian detail. Confirmed live: Raticate, Persian and
// (Alolan) Marowak all carry this exact shape. M14-e's registry entries
// use these literal game ids ("brilliant-diamond", "shining-pearl") for
// the two BDSP games; keyed by gameId the same style as
// VERSION_LOCKED_CHILD_GAMES above.
const GAMES_WITHOUT_REGIONAL_FORMS = new Set(["brilliant-diamond", "shining-pearl"]);

const REGIONAL_FORM_SUFFIX = /-(alola|galar|hisui|paldea)$/;

function isRegionalFormDetail(detail: EvolutionDetail): boolean {
  return (
    (detail.base_form != null && REGIONAL_FORM_SUFFIX.test(detail.base_form.name)) ||
    (detail.evolved_form != null && REGIONAL_FORM_SUFFIX.test(detail.evolved_form.name))
  );
}

// Mirrors src/lib/games.ts's Generation type, redeclared here (rather
// than imported) because this module must stay free of "@/" path
// aliases -- see the module comment above. Since it can't import
// Generation, it can't inherit a compile error automatically when
// GENERATIONS widens; LocalGeneration (and GEN_MAX_SPECIES_LOCAL below)
// has to be widened here by hand as part of that milestone. What the
// explicit Record annotation DOES buy: this object literal must have
// exactly these keys, so a typo or a dropped/duplicated entry is still
// a compile error rather than a silent gap.
type LocalGeneration = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

// Highest national dex id that exists in each generation's Pokédex.
// Duplicated from src/lib/gen-mechanics.ts (GEN_MAX_SPECIES) rather than
// imported, so this module keeps zero runtime imports and can be loaded by
// plain Node for the verify script.
const GEN_MAX_SPECIES_LOCAL: Record<LocalGeneration, number> = {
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

export interface EvoMethod {
  kind:
    | "level"
    | "useItem"
    | "useItemGender"
    | "trade"
    | "tradeItem"
    | "tradeSpecies"
    | "happiness"
    | "happinessDay"
    | "happinessNight"
    | "beauty"
    | "levelHoldingItem"
    | "knownMove"
    | "knownMoveType"
    | "location"
    | "levelGender"
    | "stats"
    | "partySpecies"
    | "shed"
    | "affection"
    | "upsideDown"
    | "rain"
    | "partyType"
    | "spin"
    | "criticalHits"
    | "damageTaken"
    | "levelDay"
    | "levelNight"
    | "recoilDamage"
    | "useItemFullMoon"
    | "useItemDay"
    | "useItemNight"
    | "useMove"
    | "defeatedBisharp"
    | "gimmighoulCoins"
    | "levelMultiplayer"
    | "steps"
    | "levelBattle"
    // M16-C (item 5): two new curated-row-only kinds below -- evolution.ts's
    // own methodFromDetail never PRODUCES either of these (no PokeAPI
    // trigger maps to them) -- they exist purely as the shape
    // EvolutionChainView's form-evolutions overlay constructs from a
    // row's own `method` field (src/data/forms/form-evolutions.json).
    // Retired in the same commit: the old species-level agile/strong
    // style-move kinds (see the REMOVED comment above methodFromDetail)
    // -- their two cases are now unified into the first kind below, with
    // an explicit `style` field instead of two separate kind literals.
    | "useMoveStyle"
    | "landHitsWithMove"
    // M16b-C: two more curated-row-only kinds, same rationale as
    // useMoveStyle/landHitsWithMove above -- evolution.ts's own
    // methodFromDetail never produces either (no PokeAPI trigger maps to
    // them). EvolutionChainView's form-evolutions overlay constructs them
    // straight from a form-evolutions.json row's own `method` field.
    // levelDusk: Rockruff (Own Tempo) -> Lycanroc-Dusk (form-evolutions.json
    // fe-104) -- levels up during a dusk time window whose exact real-time
    // span differs per game (see the row's source quote), modeled at the
    // same granularity as levelDay/levelNight (no exact-hour param).
    // nature: Toxel -> Toxtricity (fe-109/fe-110) -- which of two nature
    // sets the target's Nature falls into decides the destination form,
    // `natures` carries the row's own nature-slug list, `level` behaves
    // like the plain level kind's.
    | "levelDusk"
    | "nature"
    | "unknown";
  level?: number;
  item?: string;
  move?: string;
  moveType?: string;
  location?: string;
  gender?: "male" | "female";
  time?: "day" | "night";
  stats?: "atk>def" | "atk<def" | "atk=def";
  species?: string;
  partyType?: string;
  affection?: number;
  hits?: number;
  damage?: number;
  // useMoveStyle/landHitsWithMove/useMove: `move` is the used_move slug,
  // `count` is min_move_count (or the curated row's own count for
  // landHitsWithMove, which PokeAPI doesn't tag with a trigger at all).
  count?: number;
  // useMoveStyle only: which Legends: Arceus move style this transition
  // requires -- drives evolutionMethods.useMoveStyle's {style} param.
  style?: "agile" | "strong";
  // "nature" only: the curated row's own list of nature slugs that route
  // to this destination form (form-evolutions.json's `method.natures`).
  natures?: string[];
  // M16-C (item 5): optional on ANY method -- a curated row's own
  // "this changed as of game patch X" qualifier (e.g. form-evolutions.json
  // fe-035's Overqwil-under-Scarlet/Violet row, patch "3.0.0"). Never
  // produced by methodFromDetail (PokeAPI has no patch-version field);
  // only ever set by EvolutionChainView's overlay from a row's own
  // `patch` field.
  patch?: string;
}

export interface EvoStage {
  speciesId: number;
  name: string;
  // How this stage evolves FROM the previous stage. Null for roots.
  method: EvoMethod | null;
  // Additional source-backed ways to reach this same species-level stage.
  // Present only for the narrowly modelled Kubfu -> Urshifu tower choice.
  alternatives?: EvoMethod[];
  // M16-C: the species id of the stage this one evolved FROM (null for
  // roots) -- `columns` is a flat per-depth breadth-first structure with
  // no other way to recover which parent produced which child once
  // multiple parents/children are in play at the same depth (e.g. a
  // branching chain). Added so EvolutionChainView's form-evolutions
  // overlay can look up a form-evolutions.json row by the EXACT
  // (parentSpeciesId, stage.speciesId) pair, not just "some species at
  // the previous depth".
  parentSpeciesId: number | null;
}

function speciesIdFromUrl(url: string): number {
  const match = url.match(/\/pokemon-species\/(\d+)\/?$/);
  return match ? Number(match[1]) : NaN;
}

// PokeAPI's gender field on an evolution-detail: 1 = female, 2 = male.
function genderFromDetail(gender: number | null): "male" | "female" | undefined {
  if (gender === 1) return "female";
  if (gender === 2) return "male";
  return undefined;
}

function timeFromDetail(timeOfDay: string): "day" | "night" | undefined {
  if (timeOfDay === "day") return "day";
  if (timeOfDay === "night") return "night";
  return undefined;
}

function statsFromDetail(rps: number | null): "atk>def" | "atk<def" | "atk=def" | undefined {
  if (rps === 1) return "atk>def";
  if (rps === -1) return "atk<def";
  if (rps === 0) return "atk=def";
  return undefined;
}

// Among two or more candidate details tied for selection, prefers the one
// whose time_of_day matches this gameId's VERSION_LOCKED_TIME entry (see
// that table's comment) -- falls back to the first candidate when gameId
// is absent, unrecognized, or none of the candidates match, which is
// EXACTLY the old "first found wins" behavior. This is what keeps
// pickDetail byte-identical for every caller that doesn't pass a gameId
// (every Gen I-VI call site, and every Gen VII call site that only cares
// about the version group in general, e.g. the sweep/unknown-kind gates).
function preferVersionLockedTime(
  candidates: EvolutionDetail[],
  gameId: string | undefined
): EvolutionDetail {
  if (candidates.length > 1 && gameId != null) {
    const lockedTime = VERSION_LOCKED_TIME[gameId];
    if (lockedTime != null) {
      const timed = candidates.find((d) => d.time_of_day === lockedTime);
      if (timed) return timed;
    }
  }
  return candidates[0];
}

// Picks the evolution_details[] entry to use for a stage, given the target
// generation and the game's own version group. evolution_details holds one
// entry PER VERSION GROUP the transition is valid in, so selecting [0] is
// wrong in principle (it's whichever version group PokeAPI happens to list
// first). Selection order:
//   (a) the detail whose version_group matches versionGroupName exactly --
//       even if that version group belongs to a later generation than
//       `gen` (this is what lets a caller ask "what does this look like
//       under Sword/Shield's rules" regardless of the gen cap being used
//       for chain pruning). When MORE THAN ONE detail matches exactly
//       (Rockruff's day/night/dusk trio, all tagged "sun-moon"),
//       `preferVersionLockedTime` disambiguates by the caller's gameId.
//   (b) else the detail whose version group maps to the largest generation
//       that is <= gen (closest-below match, so Gen IV shows Gen IV's own
//       method rather than a Gen VIII one leaking through). Ties at that
//       generation are disambiguated the same way as (a).
//   (c) else the detail with is_default: true.
//   (d) else details[0].
//
// R2/R3 additions (planner decision, M14-d fix round), applied ONLY in the
// non-exact fallback path (b) -- the exact-match branch (a) and the
// "exact match is never second-guessed" rule are unchanged:
//   - R2 (region-aware tiers): candidates are grouped into tiers by vgGen,
//     evaluated from highest to lowest. Within a tier, a `location`-kind
//     candidate (detail.location set) whose LOCATION_REGION is a KNOWN key
//     that does not equal the caller's `region` is skipped in favor of the
//     NEXT-NEAREST tier, instead of being selected here and pruned
//     afterward by resolvePickedMethod's region check. This is what lets
//     BDSP (region "sinnoh") skip past Gen VI/VII Alola/Kalos/Hoenn/Unova
//     location details and land on the correct Gen IV diamond-pearl-tagged
//     Sinnoh location instead. If EVERY candidate in a tier is
//     region-mismatched, the tier is skipped entirely and the search
//     continues at the next-lower tier; if no tier ever has an eligible
//     candidate, this falls through to (c)/(d) exactly as before (and
//     resolvePickedMethod's existing post-hoc region prune still catches
//     that case -- e.g. Magneton has no evolution under HeartGold/
//     SoulSilver at all, unchanged).
//   - R3 (regional-form exclusion): when `gameId` is a member of
//     GAMES_WITHOUT_REGIONAL_FORMS, any detail whose base_form/
//     evolved_form names a regional variety is removed from consideration
//     BEFORE exact-match or fallback selection even runs (see
//     isRegionalFormDetail's comment) -- this closes a leak R1's isolation
//     table doesn't reach: Alolan-form-gated details tagged under an
//     ordinary (non-isolated) Gen <= VII version group, e.g. Rattata's
//     Alolan Raticate detail (sun-moon, gen 7).
function pickDetail(
  details: EvolutionDetail[],
  gen: LocalGeneration,
  versionGroupName: string | string[],
  gameId?: string,
  region?: string
): { detail: EvolutionDetail; exact: boolean } | undefined {
  if (details.length === 0) return undefined;

  const usableDetails =
    gameId != null && GAMES_WITHOUT_REGIONAL_FORMS.has(gameId)
      ? details.filter((d) => !isRegionalFormDetail(d))
      : details;
  if (usableDetails.length === 0) return undefined;

  const versionGroups = Array.isArray(versionGroupName) ? versionGroupName : [versionGroupName];
  const exactMatches = usableDetails.filter((d) => versionGroups.includes(d.version_group?.name));
  if (exactMatches.length > 0) {
    return { detail: preferVersionLockedTime(exactMatches, gameId), exact: true };
  }

  // LEGACY_MECHANICS_GAMES (item 2): BDSP's fallback search is capped at
  // gen 4 regardless of the `gen` argument callers pass for species-cap
  // purposes (see that table's comment). Every other caller is unaffected
  // (effectiveGen === gen).
  const effectiveGen: LocalGeneration =
    gameId != null && LEGACY_MECHANICS_GAMES.has(gameId) ? 4 : gen;

  const tiersByGen = new Map<number, EvolutionDetail[]>();
  for (const d of usableDetails) {
    // ISOLATED_VERSION_GROUPS entries never participate in the fallback --
    // only the exact-match branch above may select them. See that table's
    // comment for the Voltorb/Electrode BDSP regression this prevents.
    if (ISOLATED_VERSION_GROUPS.has(d.version_group?.name)) continue;
    const vgGen = VERSION_GROUP_GEN[d.version_group?.name];
    if (vgGen == null || vgGen > effectiveGen) continue;
    const tier = tiersByGen.get(vgGen);
    if (tier) tier.push(d);
    else tiersByGen.set(vgGen, [d]);
  }

  // Highest-tier candidate ignoring region-eligibility entirely -- the
  // pre-R2 behavior. Kept as the fallback-of-last-resort so that when NO
  // tier has a region-safe candidate (e.g. HeartGold/SoulSilver has no
  // Sinnoh-region candidate for Magneton/Eevee at all), pickDetail still
  // returns the same detail it always did, exact: false, leaving
  // resolvePickedMethod's existing post-hoc region prune to correctly drop
  // the branch (Magneton has no evolution in HGSS, unchanged). Without
  // this, falling through to isDefault/usableDetails[0] below would search
  // the FULL detail list again -- including gen-8-tagged, isolated
  // candidates that are wrong for every non-exact-match game -- which is
  // exactly the regression this fallback prevents.
  let highestTierIgnoringRegion: { detail: EvolutionDetail; exact: false } | undefined;

  const descendingGens = Array.from(tiersByGen.keys()).sort((a, b) => b - a);
  for (const vgGen of descendingGens) {
    const tierCandidates = tiersByGen.get(vgGen)!;
    if (highestTierIgnoringRegion === undefined) {
      highestTierIgnoringRegion = { detail: preferVersionLockedTime(tierCandidates, gameId), exact: false };
    }
    const eligible =
      region != null
        ? tierCandidates.filter((d) => {
            if (d.location == null) return true;
            const detailRegion = LOCATION_REGION[d.location.name];
            return detailRegion == null || detailRegion === region;
          })
        : tierCandidates;
    if (eligible.length > 0) {
      return { detail: preferVersionLockedTime(eligible, gameId), exact: false };
    }
    // Every candidate at this tier is a known-wrong-region location --
    // don't settle here, keep looking at the next-nearest tier.
  }

  if (highestTierIgnoringRegion) return highestTierIgnoringRegion;

  const isDefault = usableDetails.find((d) => d.is_default);
  if (isDefault) return { detail: isDefault, exact: false };

  return { detail: usableDetails[0], exact: false };
}

type PickedDetail = { detail: EvolutionDetail | undefined; exact: boolean };

const KUBFU_TOWER_TRIGGER_ORDER = ["tower-of-darkness", "tower-of-waters"] as const;
// Ordered so Single Strike (darkness) always renders before Rapid Strike
// (waters), matching KUBFU_TOWER_TRIGGER_ORDER's convention.
const KUBFU_SCROLL_ITEM_ORDER = ["scroll-of-darkness", "scroll-of-waters"] as const;

// M15-A4 fix round (reviewer item 3): Kubfu -> Urshifu is version-group-
// aware, not just version-locked to Isle of Armor. Bulbapedia "Urshifu
// (Pokémon)": under Sword/Shield (Isle of Armor DLC) Kubfu evolves by
// mastering one of the two Towers of Two Fists; under Scarlet/Violet the
// true method is USING a Scroll of Darkness/Scroll of Waters directly (no
// tower). PokeAPI tags the tower pair "the-isle-of-armor" and the scroll
// pair "scarlet-violet" ONLY -- live-confirmed 2026-09-12 (evo-470.json):
// no OTHER Sword/Shield-family group (sword-shield, the-crown-tundra) or
// SV-DLC group (the-teal-mask, the-indigo-disk) ever carries a Kubfu/
// Urshifu detail. The original version had each family's caller-side
// guard list padded with those never-tagged siblings (matching the
// runtime caller's OWN evolutionVersionGroups array, which legitimately
// includes them for OTHER species) -- but that made every guard element
// except the one real tag dead weight: dropping any of the padding
// members from the guard changed nothing, because the OTHER members
// still matched. A single table now drives both the entry guard AND the
// detail filter/order from the SAME one-element list per family, so the
// list has no members left that aren't load-bearing -- removing the
// (only) element is the only way to stop matching.
interface KubfuFamily {
  callerGroups: readonly string[];
  detailGroup: string;
  order: readonly string[];
  matchField: "trigger" | "item";
}
const KUBFU_FAMILIES: readonly KubfuFamily[] = [
  { callerGroups: ["the-isle-of-armor"], detailGroup: "the-isle-of-armor", order: KUBFU_TOWER_TRIGGER_ORDER, matchField: "trigger" },
  { callerGroups: ["scarlet-violet"], detailGroup: "scarlet-violet", order: KUBFU_SCROLL_ITEM_ORDER, matchField: "item" }
];

// M15-A4 fix round (item 5, reviewer-requested): Poltchageist(1012) ->
// Sinistcha(1013) has the exact same "or" shape as Kubfu -- PokeAPI
// carries two simultaneous the-teal-mask-tagged use-item details on the
// SAME target species, both is_default: true, with no base_form/
// evolved_form or other field to disambiguate them (live-confirmed,
// evo-539.json). Bulbapedia "Poltchageist (Pokémon)": "Counterfeit Form
// ... requires an Unremarkable Teacup to evolve into Unremarkable Form
// Sinistcha" / "Artisan Form ... requires a Masterpiece Teacup to evolve
// into Masterpiece Form Sinistcha" -- Unremarkable ordered first to match
// that prose order.
const SINISTCHA_ITEM_ORDER = ["unremarkable-teacup", "masterpiece-teacup"] as const;

// M15-A4 fix round 2 (reviewer re-review, truth fix corrected): Feebas
// (349) -> Milotic(350). PokeAPI carries exactly THREE evolution_details:
// a beauty170 detail tagged "ruby-sapphire" (vgGen 3), a trade/held_item
// prism-scale detail tagged "black-white" (vgGen 5), and a SECOND
// beauty170 detail tagged "omega-ruby-alpha-sapphire" (vgGen 6) --
// live-confirmed, evo-178.json.
//
// Fix round 1 wrongly modeled Beauty as UNAVAILABLE in every Contest-less
// game. Bulbapedia "Feebas (Pokémon)" §Evolution data, verbatim: "Feebas
// evolves into Milotic when leveled up with its Beauty condition high
// enough. Starting from Generation V, it also evolves into Milotic when
// traded while holding a Prism Scale." and, critically: "In games in
// which Pokémon Contests are absent, condition stats are hidden, but a
// Feebas that has enough Beauty condition points will still evolve when
// it is leveled up." Beauty is a REAL hidden stat that never stops being
// checked -- Contests are merely the (in-game) way to RAISE it, not a
// precondition for the evolution trigger itself. So Prism Scale, from
// Generation V onward, is always an ADDITIONAL alternative alongside
// Beauty, never a replacement -- the correct shape for every Gen V+ game
// is "beauty OR tradeItem prism-scale" (the ORAS shape), collapsing fix
// round 1's two separate tables (a Contest-less "prism-scale only" set
// and a Contest-having "beauty+alt" set) into ONE: every Gen V+ game
// with Prism Scale obtainable gets both.
//   - Ruby/Sapphire, Emerald, Diamond/Pearl/Platinum, HeartGold/
//     SoulSilver, FireRed/LeafGreen: pre-Generation-V -- Prism Scale
//     doesn't exist yet ("Starting from Generation V"). Beauty only,
//     unchanged (exact/nearest-tier already serves it; not in the set
//     below).
//   - Black/White/Black 2/White 2, X/Y, Omega Ruby/Alpha Sapphire, Sun/
//     Moon/Ultra Sun/Ultra Moon, Sword/Shield, Scarlet/Violet: Prism
//     Scale is obtainable in every one of these (Bulbapedia "Prism Scale"
//     Acquisition table lists a route for BW/B2W2/XY/ORAS(Trade)/
//     SMUSUM/SwSh/SV) -> MILOTIC_BEAUTY_PLUS_PRISM_SCALE_GAMES renders
//     beauty first, tradeItem prism-scale as the alternative, for ALL of
//     them -- including Black/White/Black 2/White 2, which fix round 1
//     left alone because "black-white" exact-matches the trade detail
//     alone; that exact match is now overridden by this table so Beauty
//     (still genuinely valid per the quote above) isn't silently dropped
//     there either. (Scarlet/Violet have no registered game yet this
//     milestone -- "scarlet"/"violet" are added defensively, inert until
//     A5, exercised today by the staged SV sweep via gameId "scarlet".)
//   - Brilliant Diamond/Shining Pearl: Prism Scale is ABSENT from that
//     same Acquisition table -- no row exists for BDSP at all, unlike
//     every other Gen V+ game -- so the item genuinely cannot be obtained
//     there (not merely inconvenient); showing a prism-scale alternative
//     would be fabricating an item that doesn't exist in this game.
//     LEGACY_MECHANICS_GAMES's existing gen-4 cap already serves plain
//     "beauty" (BDSP's Super Contests/Poffins make it legitimately
//     raisable, matching Diamond/Pearl) -- left unchanged, NOT added to
//     the set below.
//   - Legends: Arceus: Feebas/Milotic are not members of the Hisui dex at
//     all (confirmed: src/data/dex/hisui.json has no id 349/350) --
//     Bulbapedia "Milotic (Pokémon)" availability table lists Legends:
//     Arceus as "Unobtainable" -- the transition never renders under that
//     game regardless of this table.
//   - Legends: Z-A: Bulbapedia "Trade Evolution" §Legends: Z-A, verbatim:
//     "With the exception of Milotic, all trade-Evolution Pokémon that
//     exist in this game can be found in their fully evolved stage in
//     Hyperspace Lumiose." -- Milotic is the one species NOT obtainable
//     pre-evolved, so its evolution mechanic genuinely exists there;
//     Prism Scale is confirmed obtainable ("Prism Scale" Acquisition
//     table: reward for Side Mission 160, "Feebas's New Friends") -> in
//     the set below (inert until Z-A is registered, per B4; both
//     Feebas(349) and Milotic(350) ARE members of the lumiose-city/
//     hyperspace dex union, exercised today by the Z-A sweep).
const MILOTIC_BEAUTY_PLUS_PRISM_SCALE_GAMES = new Set([
  "black",
  "white",
  "black-2",
  "white-2",
  "x",
  "y",
  "omega-ruby",
  "alpha-sapphire",
  "sun",
  "moon",
  "ultra-sun",
  "ultra-moon",
  "sword",
  "shield",
  "scarlet",
  "violet",
  "legends-za"
]);

// PokeAPI has two simultaneous, source-backed Isle of Armor details for
// Kubfu -> Urshifu. This is the only transition for which the species-level
// UI intentionally preserves more than one detail: both tower choices lead
// to forms of the same species. Requiring the exact version group and both
// expected triggers prevents later Scarlet/Violet scroll-item details (or
// another ambiguous transition) from leaking into `alternatives`.
function pickDetailsForStage(
  details: EvolutionDetail[],
  parentSpeciesId: number,
  targetSpeciesId: number,
  gen: LocalGeneration,
  versionGroupName: string | string[],
  gameId?: string,
  region?: string
): PickedDetail[] {
  const versionGroups = Array.isArray(versionGroupName) ? versionGroupName : [versionGroupName];
  if (parentSpeciesId === 891 && targetSpeciesId === 892) {
    for (const family of KUBFU_FAMILIES) {
      if (!versionGroups.some((vg) => family.callerGroups.includes(vg))) continue;
      const familyDetails = details.filter((detail) => detail.version_group?.name === family.detailGroup);
      const ordered = family.order.map((key) =>
        familyDetails.find((detail) =>
          (family.matchField === "trigger" ? detail.trigger?.name : detail.item?.name) === key
        )
      );
      if (ordered.every((detail): detail is EvolutionDetail => detail != null)) {
        return ordered.map((detail) => ({ detail, exact: true }));
      }
      break;
    }
  } else if (
    parentSpeciesId === 1012 &&
    targetSpeciesId === 1013 &&
    versionGroups.includes("the-teal-mask")
  ) {
    const tealMaskDetails = details.filter((detail) => detail.version_group?.name === "the-teal-mask");
    const ordered = SINISTCHA_ITEM_ORDER.map((item) =>
      tealMaskDetails.find((detail) => detail.item?.name === item)
    );
    if (ordered.every((detail): detail is EvolutionDetail => detail != null)) {
      return ordered.map((detail) => ({ detail, exact: true }));
    }
  } else if (
    parentSpeciesId === 349 &&
    targetSpeciesId === 350 &&
    gameId != null &&
    MILOTIC_BEAUTY_PLUS_PRISM_SCALE_GAMES.has(gameId)
  ) {
    const beautyDetail = details.find(
      (detail) => detail.version_group?.name === "omega-ruby-alpha-sapphire" && detail.min_beauty != null
    ) ?? details.find((detail) => detail.version_group?.name === "ruby-sapphire" && detail.min_beauty != null);
    const prismScaleDetail = details.find(
      (detail) => detail.version_group?.name === "black-white" && detail.held_item?.name === "prism-scale"
    );
    if (beautyDetail && prismScaleDetail) {
      return [
        { detail: beautyDetail, exact: true },
        { detail: prismScaleDetail, exact: true }
      ];
    }
  }

  const picked = pickDetail(details, gen, versionGroupName, gameId, region);
  if (picked === undefined) {
    if (details.length === 0) {
      // M14-e1 fix: a child chain-link with ZERO evolution_details (only
      // known case: Phione -> Manaphy) does not mean "PokeAPI knows this
      // evolves by some undocumented method" -- Bulbapedia's Phione page
      // states verbatim: "It is not known to evolve into or from any
      // other Pokémon, but can be obtained by breeding Manaphy or another
      // Phione with Ditto." (a breeding relationship, not an evolution).
      // Rendering this as an "unknown"/"Special condition"
      // evolution stage (the previous behavior, now became user-visible
      // once M14 gave PLA/BDSP UI a Phione/Manaphy chain to render) was
      // simply wrong, not merely incomplete. Prune the child entirely --
      // the same "this evolution doesn't happen" treatment R3 already
      // uses just below for a details[] that real methods but all
      // game-inapplicable -- so Manaphy renders as a root species and
      // Phione's chain shows no further stage ("does not evolve").
      // scripts/verify-evolution.mjs's former "documented PokeAPI
      // exception" allowlist for this pair is removed accordingly (an
      // empty-details child is no longer expected to surface as an
      // unknown-kind stage anywhere).
      return [];
    }
    // M14-d fix round 2 (item 4): `details` was non-empty, but R3
    // (GAMES_WITHOUT_REGIONAL_FORMS) stripped EVERY candidate for this
    // gameId -- every real evolution_details entry named a regional form
    // this game doesn't have. That is a DIFFERENT situation from Manaphy's
    // "PokeAPI describes no mechanism at all": here PokeAPI DOES describe
    // a mechanism, it's just not a truthful one for this specific game.
    // Render this as "this evolution doesn't happen in this game" (prune
    // the child entirely) rather than a false "Special condition" --
    // resolveChildren drops any stage this function returns nothing for,
    // the same way a dex/gen-cap exists() failure already does.
    return [];
  }
  return [picked];
}

function methodFromDetail(detail: EvolutionDetail | undefined, targetSpeciesId?: number): EvoMethod {
  if (!detail) return { kind: "unknown" };

  const trigger = detail.trigger?.name;

  // Milcery(853)->Alcremie(869): "spin" custom trigger, no form dependency
  // (Alcremie's cream/color varieties are cosmetic, out of M16 scope per
  // the forms plan) -- kept as a species-level rule, unlike the two
  // REMOVED cases below, because no form-evolutions.json row models it.
  if (trigger === "spin") {
    return { kind: "spin", item: targetSpeciesId === 869 ? "sweet" : undefined };
  }

  // M16-C REMOVED (form-evolutions.json now covers these, source-backed
  // and form-gated, applied by EvolutionChainView's overlay):
  //   - "three-critical-hits" (Galarian Farfetch'd(83,form:galar)->
  //     Sirfetch'd(865)) -- was rendered for EVERY Farfetch'd regardless
  //     of form, which is false: only the Galarian variety evolves this
  //     way. Now src/data/forms/form-evolutions.json row fe-022 (games
  //     sword/shield, kind criticalHits) supplies the real, form-gated
  //     answer; this species-level resolver intentionally falls through
  //     to `unknown` below (see UNKNOWN_KIND_EXCEPTIONS in
  //     scripts/verify-evolution.mjs for the species-level acknowledgment
  //     that species 865 is now sourced elsewhere).
  //   - "take-damage" (Galarian Yamask(562,form:galar)->Runerigus(867))
  //     -- same shape/reasoning: only the Galarian variety evolves this
  //     way, not the Unovan one (which trades into Cofagrigus instead,
  //     unaffected). Now form-evolutions.json rows fe-021 (sword/shield)
  //     and fe-021b (legends-za, "coulant-waterway" instead of
  //     "dusty-bowl") supply the real, form-gated, per-game answer.
  // Both used to hardcode a species id inside this generic function
  // (targetSpeciesId === 867's `location: "dusty-bowl"`) specifically
  // because there was no other way to know it was the Galarian variety --
  // the exact kind of forms-not-modelled workaround this milestone
  // retires.

  // Kubfu's Isle of Armor evolution is represented by custom triggers
  // rather than a normal item/location field. Treat the selected tower as
  // a location-style method so the UI can render the concrete requirement
  // and the location-region guard can still validate it as Galar-only.
  if (trigger === "tower-of-darkness" || trigger === "tower-of-waters") {
    return { kind: "location", location: trigger };
  }

  if (trigger === "shed") {
    return { kind: "shed" };
  }

  // M16-C REMOVED: Legends: Arceus's Agile Style / Strong Style
  // move-mastery triggers ("agile-style-move"/"strong-style-move") used
  // to be modelled here as species-level kinds "agileStyleMove"/
  // "strongStyleMove" for exactly two species -- Stantler(234)->
  // Wyrdeer(899) and Qwilfish(211,form:hisui)->Overqwil(904) -- both now
  // curated as form-evolutions.json rows (fe-060, fe-034) using the
  // unified `useMoveStyle {move,count,style}` kind (item 5 of the M16
  // brief), applied by EvolutionChainView's overlay. Wyrdeer isn't a
  // "form" species at all (the row's `from` has no `form` field, so the
  // overlay applies it unconditionally) -- it moved here anyway because
  // the OLD species-level "agileStyleMove" kind is retired in favor of
  // the new unified kind, not because Stantler needed form-gating.
  // Falls through to `unknown` below; both species are acknowledged in
  // scripts/verify-evolution.mjs's UNKNOWN_KIND_EXCEPTIONS.

  // Legends: Arceus's recoil-damage trigger. Live-confirmed 2026-09-12:
  // Basculin(550, white-striped form)->Basculegion(902) requires
  // min_damage_taken 294 recoil damage without fainting (Bulbapedia
  // "Basculegion (Pokémon)": "recoil damage ... without fainting").
  if (trigger === "recoil-damage") {
    return { kind: "recoilDamage", damage: detail.min_damage_taken ?? 294 };
  }

  // Scarlet/Violet's "use a move N times" trigger. Live-confirmed
  // 2026-09-12 (evo-24.json): Primeape(57)->Annihilape(979) is
  // scarlet-violet, used_move rage-fist, min_move_count 20 -- Bulbapedia
  // "Annihilape (Pokémon)": "after using Rage Fist 20 times". This is a
  // DIFFERENT PokeAPI trigger name ("use-move") from Legends: Arceus's
  // "agile-style-move"/"strong-style-move" (same shape, different trigger
  // string, so handled separately rather than merged) -- also reused
  // as-is by Legends: Z-A's Qwilfish(211)->Overqwil(904) legends-za-tagged
  // detail (evo-106.json: use-move, barb-barrage, min_move_count 20).
  if (trigger === "use-move") {
    return {
      kind: "useMove",
      move: detail.used_move?.name,
      count: detail.min_move_count ?? undefined
    };
  }

  // Kingambit's "defeat three Bisharp holding a Leader's Crest" trigger.
  // Live-confirmed 2026-09-12 (evo-317.json): Bisharp(625)->Kingambit(983)
  // is scarlet-violet, trigger "three-defeated-bisharp", with NO item/held
  // item field on the detail itself (the Leader's Crest requirement is
  // Bulbapedia-documented prose, not a PokeAPI-modeled field) --
  // Bulbapedia "Kingambit (Pokémon)": "Level up after defeating three
  // Bisharp that hold a Leader's Crest." Rendered as a fixed-shape method;
  // the item name is supplied by the i18n label, not this detail.
  if (trigger === "three-defeated-bisharp") {
    return { kind: "defeatedBisharp", item: "leaders-crest" };
  }

  // Gholdengo's "999 Gimmighoul Coins" trigger. Live-confirmed 2026-09-12
  // (evo-528.json): Gimmighoul(999)->Gholdengo(1000) is scarlet-violet,
  // trigger "gimmighoul-coins", with no coin-count field on the detail
  // (PokeAPI does not model the "999" quantity) -- Bulbapedia "Gholdengo
  // (Pokémon)": "Level up with 999 Gimmighoul Coins in the Bag." The fixed
  // "999" is supplied by the i18n label, not this detail.
  if (trigger === "gimmighoul-coins") {
    return { kind: "gimmighoulCoins" };
  }

  if (trigger === "level-up") {
    // Palafin's Union Circle multiplayer requirement. Live-confirmed
    // 2026-09-12 (evo-504.json): Finizen(963)->Palafin(964) is
    // scarlet-violet, level-up, min_level 38, needs_multiplayer: true --
    // Bulbapedia "Palafin (Pokémon)" infobox, verbatim: "Level 38 while in
    // a Union Circle group." Checked before the generic min_level branches
    // below so the multiplayer qualifier isn't silently dropped.
    if (detail.needs_multiplayer) {
      return { kind: "levelMultiplayer", level: detail.min_level ?? undefined };
    }
    if (detail.held_item) {
      return {
        kind: "levelHoldingItem",
        item: detail.held_item.name,
        time: timeFromDetail(detail.time_of_day)
      };
    }
    // Affection (min_affection) must be checked before known_move/
    // known_move_type below -- Sylveon's evolution detail carries BOTH
    // min_affection and known_move_type: fairy, and the affection
    // requirement is the actual gate (Bulbapedia: Eevee needs 2+ hearts
    // of affection AND knows a Fairy-type move). Checking known_move_type
    // first would silently drop the affection requirement and render
    // Sylveon as a plain knownMoveType evolution.
    if (detail.min_affection != null) {
      return {
        kind: "affection",
        affection: detail.min_affection ?? undefined,
        moveType: detail.known_move_type?.name
      };
    }
    if (detail.known_move) {
      return { kind: "knownMove", move: detail.known_move.name };
    }
    if (detail.known_move_type) {
      return { kind: "knownMoveType", moveType: detail.known_move_type.name };
    }
    if (detail.turn_upside_down) {
      return { kind: "upsideDown", level: detail.min_level ?? undefined };
    }
    if (detail.location) {
      return { kind: "location", location: detail.location.name };
    }
    if (detail.needs_overworld_rain) {
      return { kind: "rain", level: detail.min_level ?? undefined };
    }
    if (detail.party_species) {
      return { kind: "partySpecies", species: detail.party_species.name };
    }
    if (detail.party_type) {
      return { kind: "partyType", partyType: detail.party_type.name, level: detail.min_level ?? undefined };
    }
    if (detail.relative_physical_stats != null) {
      return {
        kind: "stats",
        stats: statsFromDetail(detail.relative_physical_stats),
        level: detail.min_level ?? undefined
      };
    }
    if (detail.min_level != null && detail.gender != null) {
      return { kind: "levelGender", level: detail.min_level, gender: genderFromDetail(detail.gender) };
    }
    // Scarlet/Violet's "walk 1000 steps using the Let's Go! feature"
    // mechanic -- surfaced by the M15-A4 SV sweep (not in the original
    // brief). Live-confirmed 2026-09-12: Pawmo(922)->Pawmot(923),
    // Bramblin(946)->Brambleghast(947), Rellor(953)->Rabsca(954) each
    // carry a level-up detail with min_level null but min_steps: 1000.
    // Bulbapedia (each species' own page, identical wording):
    // "evolves ... when leveled up while outside of its Poké Ball after
    // the player walks 1000 steps using the Let's Go! feature." Checked
    // before the plain min_level branch below since these details never
    // set min_level at all (min_steps is the only gate).
    if (detail.min_steps != null) {
      return { kind: "steps", count: detail.min_steps };
    }
    if (detail.min_level != null) {
      // Rockruff (Gen VII): its three Sun/Moon/USUM/LGPE evolution_details
      // entries (into the same species, "lycanroc", just different
      // 10000+ forms this project doesn't split out -- see M16) are
      // level-up-at-25 gated purely by time_of_day (day/night/dusk),
      // with no other distinguishing field -- confirmed live against
      // PokeAPI. Day/night get their own kind (same shape as the
      // existing happinessDay/happinessNight split); dusk (USUM-only
      // Own Tempo form) falls back to plain "level" since timeFromDetail
      // only models day/night.
      const time = timeFromDetail(detail.time_of_day);
      if (time === "day") return { kind: "levelDay", level: detail.min_level };
      if (time === "night") return { kind: "levelNight", level: detail.min_level };
      return { kind: "level", level: detail.min_level };
    }
    if (detail.min_happiness != null) {
      if (detail.time_of_day === "day") return { kind: "happinessDay" };
      if (detail.time_of_day === "night") return { kind: "happinessNight" };
      return { kind: "happiness" };
    }
    if (detail.min_beauty != null) {
      return { kind: "beauty" };
    }
    return { kind: "unknown" };
  }

  if (trigger === "use-item") {
    if (detail.gender != null) {
      return { kind: "useItemGender", item: detail.item?.name, gender: genderFromDetail(detail.gender) };
    }
    // Legends: Arceus's Ursaring(217)->Ursaluna(901): use-item peat-block,
    // time_of_day "full-moon". Bulbapedia "Ursaluna (Pokémon)" / "Peat
    // Block": use the item at night during a full moon.
    if (detail.time_of_day === "full-moon") {
      return { kind: "useItemFullMoon", item: detail.item?.name };
    }
    return { kind: "useItem", item: detail.item?.name };
  }

  if (trigger === "trade") {
    if (detail.trade_species) {
      return { kind: "tradeSpecies", species: detail.trade_species.name };
    }
    if (detail.held_item) {
      return { kind: "tradeItem", item: detail.held_item.name };
    }
    return { kind: "trade" };
  }

  // Scarlet/Violet's Tandemaus(924)->Maushold(925) -- surfaced by the
  // M15-A4 SV sweep (not in the original brief). PokeAPI uses a custom
  // trigger literally named "other" (min_level 25, no other field set).
  // Bulbapedia "Tandemaus (Pokémon)": "It evolves into Maushold when
  // leveled up in a battle starting at level 25." (a battle-only
  // qualifier the ordinary "level-up" trigger doesn't carry -- distinct
  // from plain "level", hence its own kind rather than reusing it).
  // Live-confirmed against evo-485.json.
  if (trigger === "other" && detail.min_level != null) {
    return { kind: "levelBattle", level: detail.min_level };
  }

  return { kind: "unknown" };
}

function toStage(
  link: ChainLink,
  method: EvoMethod | null,
  parentSpeciesId: number | null,
  alternatives?: EvoMethod[]
): EvoStage {
  const stage: EvoStage = {
    speciesId: speciesIdFromUrl(link.species.url),
    name: link.species.name,
    method,
    parentSpeciesId
  };
  if (alternatives && alternatives.length > 0) stage.alternatives = alternatives;
  return stage;
}

function resolvePickedMethod(
  picked: PickedDetail,
  targetSpeciesId: number,
  region: string | undefined,
  gameId: string | undefined
): EvoMethod | null {
  // M14-d fix round 2 (item 5b): an unconditional, per-species/per-game
  // forced answer for a mechanic no PokeAPI-tagged detail correctly
  // describes for THIS game -- bypasses methodFromDetail and the
  // region-prune below entirely. See PLA_METHOD_OVERRIDE's comment
  // (Probopass/Legends: Arceus).
  if (gameId === "legends-arceus") {
    const forced = PLA_METHOD_OVERRIDE[targetSpeciesId];
    if (forced) return { ...forced };
  }

  let method = methodFromDetail(picked.detail, targetSpeciesId);

  // M14-e1: Legends: Arceus has no held-item mechanic -- rewrite a
  // "level up holding X" detail into its Bulbapedia-documented
  // item-exposure equivalent. See rewritePlaHeldItem's comment.
  if (gameId === "legends-arceus") {
    method = rewritePlaHeldItem(method);
  }

  // M14-d fix round 2 (item 5a): Legends: Arceus has no trading -- rewrite
  // a trade-based method into its Bulbapedia-documented item-exposure
  // equivalent. See PLA_TRADE_REWRITE's comment for citations.
  if (gameId === "legends-arceus" && (method.kind === "trade" || method.kind === "tradeItem")) {
    const rewrite = PLA_TRADE_REWRITE[targetSpeciesId];
    if (rewrite === "linkingCord") {
      return { kind: "useItem", item: "linking-cord" };
    }
    if (rewrite === "sameItem" && method.kind === "tradeItem" && method.item != null) {
      return { kind: "useItem", item: method.item };
    }
  }

  if (method.kind === "location" && method.location != null && gameId != null) {
    const override = LOCATION_OVERRIDE_BY_GAME[targetSpeciesId]?.[gameId];
    if (override) method.location = override;
  }
  if (
    method.kind === "location" &&
    !picked.exact &&
    method.location != null &&
    region != null &&
    LOCATION_REGION[method.location] != null &&
    LOCATION_REGION[method.location] !== region
  ) {
    return null;
  }
  return method;
}

// Resolves the effective root(s) of the chain for this generation (or, if
// `exists` was built from a dexIds set, this GAME's own dex -- see
// filterChainForGen). If the literal chain root didn't exist yet (a baby
// pre-evo added in a later gen), it's dropped and its surviving children
// are promoted to roots (method reset to null). This recurses in case of
// multi-level baby chains, though in practice at most one level is ever
// dropped.
function resolveRoots(
  link: ChainLink,
  exists: (id: number) => boolean
): { link: ChainLink; stage: EvoStage }[] {
  const id = speciesIdFromUrl(link.species.url);
  if (!exists(id)) {
    return link.evolves_to.flatMap((child) => resolveRoots(child, exists));
  }
  return [{ link, stage: toStage(link, null, null) }];
}

// Resolves the kept children of a node. A child that doesn't `exist` (a
// future evolution under the gen cap, or -- when `exists` is dexIds-backed
// -- a species outside the active game's own dex, see filterChainForGen)
// is pruned along with its entire subtree. A child whose selected detail is
// a "location" method tied to a region other than the caller's `region` is
// pruned too -- e.g. Mt. Coronet only exists in Sinnoh, so under HGSS
// (region "johto") Magneton has no evolution at all, and Eevee can't reach
// Leafeon/Glaceon -- UNLESS that detail was an exact version-group match
// (an explicit "this IS how it works under this exact game" answer should
// never be second-guessed by the region heuristic). A child listed in
// VERSION_LOCKED_CHILD_GAMES but not reachable under the caller's `gameId`
// (Cosmoem's Solgaleo/Lunala fork) is pruned unconditionally -- this is a
// per-GAME split PokeAPI's version_group can't express at all, so there's
// no "exact match" escape hatch the way there is for region pruning.
function resolveChildren(
  link: ChainLink,
  exists: (id: number) => boolean,
  gen: LocalGeneration,
  versionGroupName: string | string[],
  region: string | undefined,
  gameId: string | undefined
): { link: ChainLink; stage: EvoStage }[] {
  const kept: { link: ChainLink; stage: EvoStage }[] = [];
  const parentSpeciesId = speciesIdFromUrl(link.species.url);
  for (const child of link.evolves_to) {
    const id = speciesIdFromUrl(child.species.url);
    if (!exists(id)) continue;

    const lockedGames = VERSION_LOCKED_CHILD_GAMES[child.species.name];
    if (lockedGames && gameId != null && !lockedGames.includes(gameId)) continue;

    const pickedDetails = pickDetailsForStage(
      child.evolution_details,
      parentSpeciesId,
      id,
      gen,
      versionGroupName,
      gameId,
      region
    );
    const methods = pickedDetails
      .map((picked) => resolvePickedMethod(picked, id, region, gameId))
      .filter((method): method is EvoMethod => method != null);
    if (methods.length === 0) continue;

    const [method, ...alternatives] = methods;
    kept.push({ link: child, stage: toStage(child, method, parentSpeciesId, alternatives) });
  }
  return kept;
}

export function filterChainForGen(
  chain: ChainLink,
  gen: LocalGeneration,
  versionGroupName: string | string[],
  region?: string,
  gameId?: string,
  dexIds?: ReadonlySet<number>
): EvoStage[][] {
  const cap = GEN_MAX_SPECIES_LOCAL[gen];
  // Reachability boundary: normally "does this species exist by this
  // generation's cap" -- but for a game whose own dex is a genuine hard
  // ceiling on what can exist in it AT ALL (Let's Go Pikachu/Eevee's 153,
  // vs the Gen VII cap of 809; see the EvolutionChainView.tsx caller),
  // `dexIds` replaces the cap check entirely. This is deliberately NOT the
  // same concept as a Gen I-VI game's own regional dex (Hoenn's 202 vs Gen
  // III's 386 cap) -- those species genuinely exist in-generation and can
  // still be traded in and evolved even though they aren't in the local
  // dex (see dex.ts's National Dex fallback); Let's Go's data simply does
  // not include anything outside its own 153, full stop. Only a caller
  // that knows this distinction (EvolutionChainView.tsx, via a per-game
  // flag) should ever pass dexIds.
  const exists = dexIds ? (id: number) => dexIds.has(id) : (id: number) => id <= cap;

  let current = resolveRoots(chain, exists);
  const columns: EvoStage[][] = [];

  while (current.length > 0) {
    columns.push(current.map((entry) => entry.stage));
    current = current.flatMap((entry) =>
      resolveChildren(entry.link, exists, gen, versionGroupName, region, gameId)
    );
  }

  return columns;
}

// Exported so scripts/verify-evolution.mjs's unknown-kind sweep can assert
// every "location" slug it encounters is a known key here -- a new Gen V+
// location-gated evolution that isn't added to this table would otherwise
// silently bypass the region pruning instead of failing loudly.
export { LOCATION_REGION, ISOLATED_VERSION_GROUPS };
