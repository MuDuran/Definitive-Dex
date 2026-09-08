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
  "shoal-cave": "hoenn"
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
type LocalGeneration = 1 | 2 | 3 | 4 | 5 | 6;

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
  6: 721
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
}

export interface EvoStage {
  speciesId: number;
  name: string;
  // How this stage evolves FROM the previous stage. Null for roots.
  method: EvoMethod | null;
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

// Picks the evolution_details[] entry to use for a stage, given the target
// generation and the game's own version group. evolution_details holds one
// entry PER VERSION GROUP the transition is valid in, so selecting [0] is
// wrong in principle (it's whichever version group PokeAPI happens to list
// first). Selection order:
//   (a) the detail whose version_group matches versionGroupName exactly --
//       even if that version group belongs to a later generation than
//       `gen` (this is what lets a caller ask "what does this look like
//       under Sword/Shield's rules" regardless of the gen cap being used
//       for chain pruning).
//   (b) else the detail whose version group maps to the largest generation
//       that is <= gen (closest-below match, so Gen IV shows Gen IV's own
//       method rather than a Gen VIII one leaking through).
//   (c) else the detail with is_default: true.
//   (d) else details[0].
function pickDetail(
  details: EvolutionDetail[],
  gen: LocalGeneration,
  versionGroupName: string
): { detail: EvolutionDetail; exact: boolean } | undefined {
  if (details.length === 0) return undefined;

  const exact = details.find((d) => d.version_group?.name === versionGroupName);
  if (exact) return { detail: exact, exact: true };

  let best: EvolutionDetail | undefined;
  let bestGen = -Infinity;
  for (const d of details) {
    const vgGen = VERSION_GROUP_GEN[d.version_group?.name];
    if (vgGen == null || vgGen > gen) continue;
    if (vgGen > bestGen) {
      bestGen = vgGen;
      best = d;
    }
  }
  if (best) return { detail: best, exact: false };

  const isDefault = details.find((d) => d.is_default);
  if (isDefault) return { detail: isDefault, exact: false };

  return { detail: details[0], exact: false };
}

function methodFromDetail(detail: EvolutionDetail | undefined): EvoMethod {
  if (!detail) return { kind: "unknown" };

  const trigger = detail.trigger?.name;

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

function toStage(link: ChainLink, method: EvoMethod | null): EvoStage {
  return {
    speciesId: speciesIdFromUrl(link.species.url),
    name: link.species.name,
    method
  };
}

// Resolves the effective root(s) of the chain for this generation's cap.
// If the literal chain root didn't exist yet (a baby pre-evo added in a
// later gen), it's dropped and its surviving children are promoted to
// roots (method reset to null). This recurses in case of multi-level baby
// chains, though in practice at most one level is ever dropped.
function resolveRoots(link: ChainLink, cap: number): { link: ChainLink; stage: EvoStage }[] {
  const id = speciesIdFromUrl(link.species.url);
  if (id > cap) {
    return link.evolves_to.flatMap((child) => resolveRoots(child, cap));
  }
  return [{ link, stage: toStage(link, null) }];
}

// Resolves the kept children of a node for this generation's cap. A child
// that didn't exist yet in this gen (a future evolution) is pruned along
// with its entire subtree. A child whose selected detail is a "location"
// method tied to a region other than the caller's `region` is pruned too --
// e.g. Mt. Coronet only exists in Sinnoh, so under HGSS (region "johto")
// Magneton has no evolution at all, and Eevee can't reach Leafeon/Glaceon --
// UNLESS that detail was an exact version-group match (an explicit "this IS
// how it works under this exact game" answer should never be second-guessed
// by the region heuristic).
function resolveChildren(
  link: ChainLink,
  cap: number,
  gen: LocalGeneration,
  versionGroupName: string,
  region: string | undefined
): { link: ChainLink; stage: EvoStage }[] {
  const kept: { link: ChainLink; stage: EvoStage }[] = [];
  for (const child of link.evolves_to) {
    const id = speciesIdFromUrl(child.species.url);
    if (id > cap) continue;
    const picked = pickDetail(child.evolution_details, gen, versionGroupName);
    const method = methodFromDetail(picked?.detail);
    if (
      method.kind === "location" &&
      picked &&
      !picked.exact &&
      method.location != null &&
      region != null &&
      LOCATION_REGION[method.location] != null &&
      LOCATION_REGION[method.location] !== region
    ) {
      continue;
    }
    kept.push({ link: child, stage: toStage(child, method) });
  }
  return kept;
}

export function filterChainForGen(
  chain: ChainLink,
  gen: LocalGeneration,
  versionGroupName: string,
  region?: string
): EvoStage[][] {
  const cap = GEN_MAX_SPECIES_LOCAL[gen];

  let current = resolveRoots(chain, cap);
  const columns: EvoStage[][] = [];

  while (current.length > 0) {
    columns.push(current.map((entry) => entry.stage));
    current = current.flatMap((entry) => resolveChildren(entry.link, cap, gen, versionGroupName, region));
  }

  return columns;
}

// Exported so scripts/verify-evolution.mjs's unknown-kind sweep can assert
// every "location" slug it encounters is a known key here -- a new Gen V+
// location-gated evolution that isn't added to this table would otherwise
// silently bypass the region pruning instead of failing loudly.
export { LOCATION_REGION };
