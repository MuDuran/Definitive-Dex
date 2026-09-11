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

// Mirrors src/lib/games.ts's Generation type, redeclared here (rather
// than imported) because this module must stay free of "@/" path
// aliases -- see the module comment above. Since it can't import
// Generation, it can't inherit a compile error automatically when
// GENERATIONS widens; LocalGeneration (and GEN_MAX_SPECIES_LOCAL below)
// has to be widened here by hand as part of that milestone. What the
// explicit Record annotation DOES buy: this object literal must have
// exactly these keys, so a typo or a dropped/duplicated entry is still
// a compile error rather than a silent gap.
type LocalGeneration = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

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
  8: 905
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
}

export interface EvoStage {
  speciesId: number;
  name: string;
  // How this stage evolves FROM the previous stage. Null for roots.
  method: EvoMethod | null;
  // Additional source-backed ways to reach this same species-level stage.
  // Present only for the narrowly modelled Kubfu -> Urshifu tower choice.
  alternatives?: EvoMethod[];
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
function pickDetail(
  details: EvolutionDetail[],
  gen: LocalGeneration,
  versionGroupName: string | string[],
  gameId?: string
): { detail: EvolutionDetail; exact: boolean } | undefined {
  if (details.length === 0) return undefined;

  const versionGroups = Array.isArray(versionGroupName) ? versionGroupName : [versionGroupName];
  const exactMatches = details.filter((d) => versionGroups.includes(d.version_group?.name));
  if (exactMatches.length > 0) {
    return { detail: preferVersionLockedTime(exactMatches, gameId), exact: true };
  }

  let bestGen = -Infinity;
  let bestCandidates: EvolutionDetail[] = [];
  for (const d of details) {
    const vgGen = VERSION_GROUP_GEN[d.version_group?.name];
    if (vgGen == null || vgGen > gen) continue;
    if (vgGen > bestGen) {
      bestGen = vgGen;
      bestCandidates = [d];
    } else if (vgGen === bestGen) {
      bestCandidates.push(d);
    }
  }
  if (bestCandidates.length > 0) {
    return { detail: preferVersionLockedTime(bestCandidates, gameId), exact: false };
  }

  const isDefault = details.find((d) => d.is_default);
  if (isDefault) return { detail: isDefault, exact: false };

  return { detail: details[0], exact: false };
}

type PickedDetail = { detail: EvolutionDetail | undefined; exact: boolean };

const KUBFU_TOWER_TRIGGER_ORDER = ["tower-of-darkness", "tower-of-waters"] as const;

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
  gameId?: string
): PickedDetail[] {
  const versionGroups = Array.isArray(versionGroupName) ? versionGroupName : [versionGroupName];
  if (
    parentSpeciesId === 891 &&
    targetSpeciesId === 892 &&
    versionGroups.includes("the-isle-of-armor")
  ) {
    const isleDetails = details.filter(
      (detail) => detail.version_group?.name === "the-isle-of-armor"
    );
    const ordered = KUBFU_TOWER_TRIGGER_ORDER.map((trigger) =>
      isleDetails.find((detail) => detail.trigger?.name === trigger)
    );
    if (ordered.every((detail): detail is EvolutionDetail => detail != null)) {
      return ordered.map((detail) => ({ detail, exact: true }));
    }
  }

  const picked = pickDetail(details, gen, versionGroupName, gameId);
  // Preserve the historical unknown-method stage for source links that have
  // no evolution details (notably Phione -> Manaphy). Downstream unknown-kind
  // gates intentionally account for this documented PokeAPI exception.
  return [picked ?? { detail: undefined, exact: false }];
}

function methodFromDetail(detail: EvolutionDetail | undefined, targetSpeciesId?: number): EvoMethod {
  if (!detail) return { kind: "unknown" };

  const trigger = detail.trigger?.name;

  // Generation VIII's form-dependent methods are represented by PokeAPI as
  // custom triggers with no item/quantity fields. Keep the UI species-level
  // (full form modeling is deferred) but preserve the actionable caveat.
  if (trigger === "spin") {
    return { kind: "spin", item: targetSpeciesId === 869 ? "sweet" : undefined };
  }
  if (trigger === "three-critical-hits") {
    return { kind: "criticalHits", hits: 3 };
  }
  if (trigger === "take-damage") {
    return {
      kind: "damageTaken",
      damage: detail.min_damage_taken ?? 49,
      location: targetSpeciesId === 867 ? "dusty-bowl" : undefined
    };
  }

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

  if (trigger === "level-up") {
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

  return { kind: "unknown" };
}

function toStage(link: ChainLink, method: EvoMethod | null, alternatives?: EvoMethod[]): EvoStage {
  const stage: EvoStage = {
    speciesId: speciesIdFromUrl(link.species.url),
    name: link.species.name,
    method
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
  const method = methodFromDetail(picked.detail, targetSpeciesId);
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
  return [{ link, stage: toStage(link, null) }];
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
      gameId
    );
    const methods = pickedDetails
      .map((picked) => resolvePickedMethod(picked, id, region, gameId))
      .filter((method): method is EvoMethod => method != null);
    if (methods.length === 0) continue;

    const [method, ...alternatives] = methods;
    kept.push({ link: child, stage: toStage(child, method, alternatives) });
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
export { LOCATION_REGION };
