// The game registry: the single source of truth mapping each playable
// game to its PokeAPI version group, region dex and curated TM/HM data.
// TM/HM data (src/data/tms/) is keyed by version group name, not by
// game id, so paired games (e.g. red/blue) share one file just like
// sprites. Adding Generation 4+ later means appending entries here +
// data files.

import type { PokedexId } from "./dex";

export const GENERATIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type Generation = (typeof GENERATIONS)[number];

export type GameId =
  | "x"
  | "y"
  | "omega-ruby"
  | "alpha-sapphire"
  | "red"
  | "blue"
  | "yellow"
  | "gold"
  | "silver"
  | "crystal"
  | "ruby"
  | "sapphire"
  | "emerald"
  | "firered"
  | "leafgreen"
  | "diamond"
  | "pearl"
  | "platinum"
  | "heartgold"
  | "soulsilver"
  | "black"
  | "white"
  | "black-2"
  | "white-2"
  | "sun"
  | "moon"
  | "ultra-sun"
  | "ultra-moon"
  | "lets-go-pikachu"
  | "lets-go-eevee"
  | "sword"
  | "shield"
  | "brilliant-diamond"
  | "shining-pearl"
  | "legends-arceus"
  | "scarlet"
  | "violet"
  | "legends-za";

// M15-A1: "paldea" added here, alongside `home.region.paldea` in both
// messages/en.json and messages/pt.json in the same commit -- the same
// pattern every prior region addition used (see the M15-0 note this
// replaces). This is the region for all three Scarlet/Violet dexes
// (paldea/kitakami/blueberry -- see src/lib/dex.ts's POKEDEX_REGION_KEY);
// no game is registered yet, so this is a types+i18n-only change until a
// later task adds GAMES entries.
export type Region = "kanto" | "johto" | "hoenn" | "sinnoh" | "unova" | "kalos" | "alola" | "galar" | "hisui" | "paldea";

// The 25 PokeAPI version-group names (4 of the 5 Gen IX ones -- all but
// "scarlet-violet", which M15-A5 put to real use -- not yet used by any
// registered game) for today's 36 games. Keyed off of, not derived from,
// the GAMES array below (that array is literal data, not a type-level
// source) -- so registering a new game whose version group isn't in this
// union is a compile error in src/lib/tms.ts's FILES_BY_VERSION_GROUP
// until this union (and that map) are both widened. This is the ONE
// narrowing this project makes to Game -- see the A4 note in
// docs/HANDOFF.md.
export type VersionGroupName =
  | "red-blue"
  | "yellow"
  | "gold-silver"
  | "crystal"
  | "ruby-sapphire"
  | "emerald"
  | "firered-leafgreen"
  | "diamond-pearl"
  | "platinum"
  | "heartgold-soulsilver"
  | "black-white"
  | "black-2-white-2"
  | "x-y"
  | "omega-ruby-alpha-sapphire"
  | "sun-moon"
  | "ultra-sun-ultra-moon"
  | "lets-go-pikachu-lets-go-eevee"
  | "sword-shield"
  | "brilliant-diamond-shining-pearl"
  | "legends-arceus"
  // M15-0 (types only): the five Gen IX version groups this project will
  // register games for (M15-A/M15-B). `champions` (PokeAPI version-group
  // 32, "Pokemon Champions") is deliberately NOT added here -- it is not
  // a core-series game and is never registered (see
  // src/lib/version-groups.ts's comment on its generation mapping).
  | "scarlet-violet"
  | "the-teal-mask"
  | "the-indigo-disk"
  | "legends-za"
  | "mega-dimension";

export type GameAvailability =
  | { kind: "generation-cap" }
  | { kind: "dex-union" }
  // M15-0 review (F2): "scarlet-violet-post-indigo-disk" was added here
  // speculatively, but src/lib/availability.ts's curated branch ignored
  // `rule.dataset` entirely and always returned the Sword/Shield set --
  // widening this union without a real second dataset file and a fixed
  // resolver would have let a future scarlet/violet GAMES entry silently
  // inherit Sword/Shield's curated species. Reverted at M15-0; M15-A1
  // re-adds this member in the same commit that seeds
  // src/data/species/scarlet-violet-availability.json and fixes
  // availability.ts's CURATED Record to key off `rule.dataset` for real
  // (see that file). No GAMES entry uses this member yet -- it is wired
  // and dataset-backed, but inert until a Scarlet/Violet game is
  // registered (a later task).
  | { kind: "curated"; dataset: "sword-shield-post-crown-tundra" }
  | { kind: "curated"; dataset: "scarlet-violet-post-indigo-disk" }
  // National-id ceiling below the generation cap (e.g. BDSP: ids 1..493
  // even though Gen VIII's own cap is 905) -- M14 (BDSP).
  | { kind: "national-cap"; max: number };

export interface Game {
  /**
   * Stable id used in URLs (?game=red). TM data is NOT keyed by this id
   * -- it's keyed by versionGroupName in src/data/tms/, shared between
   * paired games (e.g. red and blue both use red-blue.json).
   */
  id: GameId;
  gen: Generation;
  /** Region whose Pokédex this game uses (kanto / johto / hoenn). */
  region: Region;
  /**
   * PokeAPI pokédex(es) this game's actual entry list/numbers come from
   * (src/lib/dex.ts). Distinct from `region`: a regional Pokédex
   * includes returning species from earlier generations (e.g. Onix is
   * in the Johto dex), so this is NOT always "region's own species".
   * Every game today has exactly one; `pokedexes[0]` is the primary/
   * only dex used for single-dex UI (DexGrid, dex-number lookups, etc).
   * A later generation may have games with more than one regional dex.
   */
  pokedexes: PokedexId[];
  /** PokeAPI version-group id — source of this game's per-move data. */
  versionGroupId: number;
  /** PokeAPI version-group name — used to filter a Pokémon's learnset. */
  versionGroupName: VersionGroupName;
  /** PokeAPI version names whose flavor text this game shows. */
  flavorVersions: string[];
  /** Which mechanics this game's UI should surface (TMs, HMs, TRs, abilities, held items). */
  capabilities: GameCapabilities;
  /** Species reachability rule for this game. Omitted means generation cap. */
  availability?: GameAvailability;
  /**
   * When set, this game's usable move roster is restricted to the ids
   * listed in `src/data/moves/rosters/<value>.json`'s `usableMoveIds`
   * (a curated subset of the generation's full move list -- e.g.
   * Sword/Shield excludes removed and Legends: Arceus-only moves).
   * Omitted means every move in the game's generation is usable.
   * Applied by src/lib/moves.ts AFTER `moveOverrides` below (see that
   * field's doc for the two-step resolution order).
   */
  moveRoster?: VersionGroupName;
  /**
   * When set, this game's move VALUES (power/accuracy/pp/type/
   * damageClass) are patched from `src/data/moves/overrides/<value>.json`
   * before roster filtering -- e.g. Let's Go Pikachu/Eevee rebalances
   * Absorb/Mega Drain/Solar Beam/Sky Attack relative to the mainline
   * Gen VII numbers `moves/gen7.json` ships. Omitted means the
   * generation's mainline values are used unmodified. src/lib/moves.ts's
   * `moveForGame`/`movesForGame` resolve generation value -> apply
   * `moveOverrides` (if any) -> filter by `moveRoster` (if any).
   */
  moveOverrides?: VersionGroupName;
  /**
   * Message key under `caveats.*` for a banner noting a known move-data
   * gap for this game that `moveOverrides`/`moveRoster` don't (yet, or
   * can't) fully close -- e.g. `"plaStyles"` for Legends: Arceus (Agile/
   * Strong Style values aren't modelled, and move-shop tutor moves aren't
   * listed). Rendered by MoveTable.tsx and the gen moves subpage. Omitted
   * means no banner.
   */
  moveCaveat?: "plaStyles" | "zaMoves";
  /** Version groups that can contribute evolution details for this game. */
  evolutionVersionGroups?: string[];
  /**
   * True when this game's own dex (`pokedexes[]`) is a hard ceiling on
   * which species can exist in it AT ALL -- not merely a display/numbering
   * list. Fix round (M12 Task d): Let's Go Pikachu/Eevee only include the
   * first 151 Kanto species (plus Meltan/Melmetal), so an evolution branch
   * whose target is outside that list is genuinely unreachable, not just
   * absent from a regional Pokédex the way Hoenn's dex omits species that
   * still exist in-generation and can be traded in (see dex.ts's National
   * Dex fallback). `filterChainForGen`'s caller (EvolutionChainView.tsx)
   * uses this flag to decide whether to prune evolution chains by this
   * game's own dex membership instead of by the generation species cap.
   * Every other game omits this field (defaults to false/undefined).
   */
  closedDex?: boolean;
  /**
   * M15-0 (type only, no GAMES entry sets this yet): which move-data
   * shape this game's UI should render. Legends: Z-A's moves are a
   * genuinely different system from every other game -- Bulbapedia's
   * "List of moves in Pokemon Legends: Z-A" columns are Power/Duration/
   * Cooldown/Frames/Range, with NO accuracy and NO PP -- so `GenMove`'s
   * {power, accuracy, pp} shape cannot represent them (M15 plan decision
   * Z1). `"real-time"` switches the move catalog/TM table/detail move
   * table to Z-A's columns and its own data source
   * (`src/data/moves/legends-za.json`, M15-B). Omitted (or `"turn-based"`)
   * means every other game's ordinary power/accuracy/PP move table.
   */
  moveSchema?: "turn-based" | "real-time";
}

export interface GameCapabilities {
  hasAbilities: boolean;
  hasTms: boolean;
  hasHeldItems: boolean;
  hasHms: boolean;
  hasTrs: boolean;
}

// Every Gen III-VI game shares this capability set (Gen I uses
// NO_ABILITIES_NO_HELD_ITEMS_CAPS and Gen II uses NO_ABILITIES_CAPS
// below -- see their comments). Capabilities became the
// sole gating mechanism for abilities as of the M12 flip --
// gameHasAbilities below no longer needs a `gen >= 3` shortcut alongside
// it, since capabilities.hasAbilities is now correct by construction for
// every generation, not just Let's Go Pikachu/Eevee.
const DEFAULT_CAPS: GameCapabilities = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: true,
  hasTrs: false
};

// HMs were removed from the series entirely starting Generation VII --
// Alola's field-move needs (Cut, Surf, Fly, etc.) are handled by Ride
// Pokémon instead, so Sun/Moon/Ultra Sun/Ultra Moon have TM01-TM100 and
// NO HMs at all, confirmed by the seeded TM data (src/data/tms/sun-moon.json
// and ultra-sun-ultra-moon.json each contain exactly 100 kind:"tm"
// entries and zero kind:"hm" entries) and by Bulbapedia's "List of TMs"
// Generation VII section. This is true for the mainline Alola games too,
// not just Let's Go -- caught by verify-capabilities.mjs's cross-check
// against the actual TM file content when this was first set to
// DEFAULT_CAPS (which claims hasHms: true).
const ALOLA_CAPS: GameCapabilities = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: false
};

// Let's Go Pikachu/Eevee (M12): no abilities, no held items, no HMs (same
// Ride Pokémon replacement as the rest of Gen VII, see ALOLA_CAPS above),
// no TRs (TRs don't exist until Gen VIII) -- but it DOES have TMs (60 of
// them, TM01-TM60, per Bulbapedia's "List of TMs" Generation VII
// section). This is the first game in the project whose capabilities
// genuinely diverge from DEFAULT_CAPS on hasAbilities/hasHeldItems,
// which is why gameHasAbilities dropped its `gen >= 3` shortcut below:
// this is the first game where that shortcut and
// capabilities.hasAbilities disagree.
const LETS_GO_CAPS: GameCapabilities = {
  hasAbilities: false,
  hasTms: true,
  hasHeldItems: false,
  hasHms: false,
  hasTrs: false
};

const GALAR_CAPS: GameCapabilities = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: true
};

// Brilliant Diamond/Shining Pearl (M14-c): identical shape to GALAR_CAPS
// except hasTrs -- TRs are a Sword/Shield-only mechanic (Bulbapedia
// "TR" page: "A Technical Record ... is a type of item introduced in
// Generation VIII" and lists BDSP among the games where TMs, not TRs,
// serve this role: "This makes them functionally similar to TMs in
// Pokémon Brilliant Diamond and Shining Pearl, Scarlet and Violet, and
// every Pokémon game prior to Generation V"). No GAMES entry uses this
// yet (M14-e registers brilliant-diamond/shining-pearl); declared as its
// own named constant now (rather than inline on those future entries) so
// scripts/verify-capabilities.mjs can be extended to recognize it ahead
// of that registration, the same staging pattern M9c/M12 used for their
// own capability constants. hasHms: false because BDSP replaces HMs with
// the Pokétch's Hidden Moves app (Bulbapedia "Pokémon Brilliant Diamond
// and Shining Pearl" page, "New features" section: "HMs have been
// removed; instead, the Pokétch has a new 'Hidden Moves' app allowing
// the player to call wild Pokémon to perform field moves corresponding
// to the original game's HMs").
export const BDSP_CAPS: GameCapabilities = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: false
};

// Legends: Arceus (M14-c): the first ALL-false capability set. Per
// Bulbapedia "Pokémon Legends: Arceus" page, "Features" ->
// "Pokémon mechanics" section: "Abilities, held items, breeding, Eggs,
// and Pokérus have been removed." -- hasAbilities/hasHeldItems: false.
// The same page's "Trivia" section (NOT "Features"/"In development" --
// corrected after review) lists "TMs" among the items in its "To not
// feature:" bullet list, alongside Link battles, Event-exclusive
// Pokémon, Master Balls, etc. -- hasTms: false. No separate HM bullet
// exists on that list because BDSP's own "HMs removed" fact (see
// BDSP_CAPS above) applies a fortiori to PLA, which has no machine
// mechanic of any kind -- hasHms: false. hasTrs stays
// false: TRs are the Sword/Shield-only mechanic BDSP_CAPS' comment
// documents, and PLA predates and is unrelated to it. No GAMES entry
// uses this yet (M14-e registers legends-arceus); declared now so
// scripts/verify-capabilities.mjs can be extended ahead of that
// registration, same staging pattern as BDSP_CAPS above. This is the
// first `hasTms: false` game the project ships -- src/lib/tms.ts maps
// "legends-arceus" to a permanent `[]`, and
// scripts/verify-tms.mjs/verify-capabilities.mjs's hasTms<->file
// cross-checks accept "false <-> no file" for it.
export const PLA_CAPS: GameCapabilities = {
  hasAbilities: false,
  hasTms: false,
  hasHeldItems: false,
  hasHms: false,
  hasTrs: false
};

// Scarlet/Violet (M15-A5): identical shape to GALAR_CAPS/BDSP_CAPS
// (hasAbilities/hasTms/hasHeldItems true, hasTrs false) except hasHms,
// which stays false like every Gen VII+ game (HMs were removed starting
// Generation VII -- see ALOLA_CAPS's comment; Scarlet/Violet's open-world
// design replaces HM field moves with the player's mount, Koraidon/
// Miraidon). hasTms: true / hasHms: false confirmed live against
// Bulbapedia's "List of TMs in Pokemon Scarlet and Violet" page (its
// TM table has exactly 229 distinct TM rows, TM001-TM229, and zero HM
// rows/templates anywhere on the page -- re-verified 2026-09-13 by
// counting {{Tmlist/loc9|...}} template invocations in the page's own
// wikitext). hasTrs: false confirmed by Bulbapedia's "TR" page (M15-A5
// review round F1 fix -- re-fetched and quoted VERBATIM 2026-09-13,
// correcting an earlier paraphrase that did not exist on the page):
// "This makes them functionally similar to TMs in Pokémon Brilliant
// Diamond and Shining Pearl, Scarlet and Violet, and every Pokémon game
// prior to Generation V." Declared as its own named constant per
// precedent (ALOLA_CAPS/GALAR_CAPS/BDSP_CAPS all have identical-looking
// sibling shapes but are kept separate, not aliased, since each
// documents a different generation's own facts).
export const PALDEA_CAPS: GameCapabilities = {
  hasAbilities: true,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: false
};

// Legends: Z-A (M15-B4). Per Bulbapedia "Pokémon Legends: Z-A" ->
// "Pokémon mechanics" (verbatim): "Abilities, breeding, and Eggs are not
// featured in this game." -- hasAbilities: false. Same page's
// "Features" section (verbatim): "Unlike in Pokémon Legends: Arceus,
// held items, including Berries, are present in the game." --
// hasHeldItems: true (the one capability flip relative to PLA_CAPS).
// hasTms: true -- Z-A ships a 160-TM roster (src/data/tms/legends-za.json,
// M15-B2) confirmed against Bulbapedia's "List of TMs in Pokémon
// Legends: Z-A". hasHms/hasTrs: false -- HMs were removed starting
// Generation VII (see ALOLA_CAPS) and TRs are the Sword/Shield-only
// mechanic (see PLA_CAPS/BDSP_CAPS); neither page mentions either
// mechanic for Z-A.
export const ZA_CAPS: GameCapabilities = {
  hasAbilities: false,
  hasTms: true,
  hasHeldItems: true,
  hasHms: false,
  hasTrs: false
};

// Fix round (M12 Task d): the six Gen I-II games were resolving to
// DEFAULT_CAPS (hasAbilities: true) even though abilities don't exist
// until Generation 3 -- gameHasAbilities' comment below used to claim
// "every Gen I-II game's capabilities.hasAbilities is already false",
// which was FALSE (verified by reading DEFAULT_CAPS' own value). Nothing
// rendered incorrectly only because abilitiesForGen(n, 1|2) returns null
// at the data layer (src/lib/gen-data.ts's NO_ABILITIES resolver) -- a
// data-level accident, not the capability gate this milestone's docs
// describe. Gives Gold/Silver/Crystal (Generation II) their own
// capability set so `capabilities.hasAbilities` is correct by
// construction rather than by coincidence. Held items DO exist in
// Generation II (debuted there), so hasHeldItems stays true here -- see
// NO_ABILITIES_NO_HELD_ITEMS_CAPS below for Generation I, which predates
// held items entirely.
const NO_ABILITIES_CAPS: GameCapabilities = {
  hasAbilities: false,
  hasTms: true,
  hasHeldItems: true,
  hasHms: true,
  hasTrs: false
};

// Fix round 2 (M12 Task d, review item 2): Red/Blue/Yellow (Generation I)
// were sharing NO_ABILITIES_CAPS with Gold/Silver/Crystal, which sets
// hasHeldItems: true -- but held items don't exist until Generation II
// (Bulbapedia: "Held items ... were introduced in Generation II").
// Nothing renders wrong today (hasHeldItems has zero readers in src/ as
// of this review), but this milestone's whole point is capabilities
// correct by construction, not by the coincidence of an unused flag --
// so Generation I gets its own capability set with hasHeldItems: false,
// verified by verify-capabilities.mjs's allowlist.
const NO_ABILITIES_NO_HELD_ITEMS_CAPS: GameCapabilities = {
  hasAbilities: false,
  hasTms: true,
  hasHeldItems: false,
  hasHms: true,
  hasTrs: false
};

export const GAMES: Game[] = [
  {
    id: "red",
    gen: 1,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: NO_ABILITIES_NO_HELD_ITEMS_CAPS,
    versionGroupId: 1,
    versionGroupName: "red-blue",
    flavorVersions: ["red"]
  },
  {
    id: "blue",
    gen: 1,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: NO_ABILITIES_NO_HELD_ITEMS_CAPS,
    versionGroupId: 1,
    versionGroupName: "red-blue",
    flavorVersions: ["blue"]
  },
  {
    id: "yellow",
    gen: 1,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: NO_ABILITIES_NO_HELD_ITEMS_CAPS,
    versionGroupId: 2,
    versionGroupName: "yellow",
    flavorVersions: ["yellow"]
  },
  {
    id: "gold",
    gen: 2,
    region: "johto",
    pokedexes: ["original-johto"],
    capabilities: NO_ABILITIES_CAPS,
    versionGroupId: 3,
    versionGroupName: "gold-silver",
    flavorVersions: ["gold"]
  },
  {
    id: "silver",
    gen: 2,
    region: "johto",
    pokedexes: ["original-johto"],
    capabilities: NO_ABILITIES_CAPS,
    versionGroupId: 3,
    versionGroupName: "gold-silver",
    flavorVersions: ["silver"]
  },
  {
    id: "crystal",
    gen: 2,
    region: "johto",
    pokedexes: ["original-johto"],
    capabilities: NO_ABILITIES_CAPS,
    versionGroupId: 4,
    versionGroupName: "crystal",
    flavorVersions: ["crystal"]
  },
  // M17-A: Ruby and Sapphire were previously registered as one combined
  // "ruby-sapphire" GameId (matching the shared PokeAPI version group).
  // User decision 2026-09-15 split them into two selectable games so the
  // upcoming version-exclusives feature (M17-B/C) can badge species that
  // are exclusive to one of the pair (e.g. Seedot vs Lotad) -- something a
  // single combined game id cannot represent. Both entries are otherwise
  // identical to the old combined one (same dex, capabilities, version
  // group id/name) and differ only in `id` and `flavorVersions`.
  // `versionGroupName`/`versionGroupId` stay "ruby-sapphire"/5 on both --
  // that's the PokeAPI version-group these two games share, not a GameId,
  // and every version-group-keyed file (TM data, sprite bucket, evolution
  // `version_group` matching) is untouched by this split.
  //
  // Legacy alias: `getGame("ruby-sapphire")` below still resolves (to this
  // Ruby entry) so any link/bookmark using the old combined id
  // (`?game=ruby-sapphire`) keeps working after this split -- pinned by
  // scripts/verify-dex-routing.mjs.
  {
    id: "ruby",
    gen: 3,
    region: "hoenn",
    pokedexes: ["hoenn"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 5,
    versionGroupName: "ruby-sapphire",
    flavorVersions: ["ruby"]
  },
  {
    id: "sapphire",
    gen: 3,
    region: "hoenn",
    pokedexes: ["hoenn"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 5,
    versionGroupName: "ruby-sapphire",
    flavorVersions: ["sapphire"]
  },
  {
    id: "emerald",
    gen: 3,
    region: "hoenn",
    pokedexes: ["hoenn"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 6,
    versionGroupName: "emerald",
    flavorVersions: ["emerald"]
  },
  {
    id: "firered",
    gen: 3,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 21,
    versionGroupName: "firered-leafgreen",
    flavorVersions: ["firered"]
  },
  {
    id: "leafgreen",
    gen: 3,
    region: "kanto",
    pokedexes: ["kanto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 21,
    versionGroupName: "firered-leafgreen",
    flavorVersions: ["leafgreen"]
  },
  {
    id: "diamond",
    gen: 4,
    region: "sinnoh",
    pokedexes: ["original-sinnoh"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 8,
    versionGroupName: "diamond-pearl",
    flavorVersions: ["diamond"]
  },
  {
    id: "pearl",
    gen: 4,
    region: "sinnoh",
    pokedexes: ["original-sinnoh"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 8,
    versionGroupName: "diamond-pearl",
    flavorVersions: ["pearl"]
  },
  {
    id: "platinum",
    gen: 4,
    region: "sinnoh",
    pokedexes: ["extended-sinnoh"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 9,
    versionGroupName: "platinum",
    flavorVersions: ["platinum"]
  },
  {
    id: "heartgold",
    gen: 4,
    // HeartGold/SoulSilver are Johto games (they use the updated-johto
    // dex), not Sinnoh -- unlike DP/Platinum above.
    region: "johto",
    pokedexes: ["updated-johto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 10,
    versionGroupName: "heartgold-soulsilver",
    flavorVersions: ["heartgold"]
  },
  {
    id: "soulsilver",
    gen: 4,
    region: "johto",
    pokedexes: ["updated-johto"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 10,
    versionGroupName: "heartgold-soulsilver",
    flavorVersions: ["soulsilver"]
  },
  {
    id: "black",
    gen: 5,
    region: "unova",
    pokedexes: ["original-unova"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 11,
    versionGroupName: "black-white",
    flavorVersions: ["black"]
  },
  {
    id: "white",
    gen: 5,
    region: "unova",
    pokedexes: ["original-unova"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 11,
    versionGroupName: "black-white",
    flavorVersions: ["white"]
  },
  {
    id: "black-2",
    gen: 5,
    region: "unova",
    pokedexes: ["updated-unova"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 14,
    versionGroupName: "black-2-white-2",
    flavorVersions: ["black-2"]
  },
  {
    id: "white-2",
    gen: 5,
    region: "unova",
    pokedexes: ["updated-unova"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 14,
    versionGroupName: "black-2-white-2",
    flavorVersions: ["white-2"]
  },
  {
    id: "x",
    gen: 6,
    region: "kalos",
    pokedexes: ["kalos-central", "kalos-coastal", "kalos-mountain"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 15,
    versionGroupName: "x-y",
    flavorVersions: ["x"]
  },
  {
    id: "y",
    gen: 6,
    region: "kalos",
    pokedexes: ["kalos-central", "kalos-coastal", "kalos-mountain"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 15,
    versionGroupName: "x-y",
    flavorVersions: ["y"]
  },
  {
    id: "omega-ruby",
    gen: 6,
    region: "hoenn",
    pokedexes: ["updated-hoenn"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 16,
    versionGroupName: "omega-ruby-alpha-sapphire",
    flavorVersions: ["omega-ruby"]
  },
  {
    id: "alpha-sapphire",
    gen: 6,
    region: "hoenn",
    pokedexes: ["updated-hoenn"],
    capabilities: DEFAULT_CAPS,
    versionGroupId: 16,
    versionGroupName: "omega-ruby-alpha-sapphire",
    flavorVersions: ["alpha-sapphire"]
  },
  {
    id: "sun",
    gen: 7,
    region: "alola",
    pokedexes: ["original-alola"],
    capabilities: ALOLA_CAPS,
    availability: { kind: "national-cap", max: 802 },
    versionGroupId: 17,
    versionGroupName: "sun-moon",
    flavorVersions: ["sun"]
  },
  {
    id: "moon",
    gen: 7,
    region: "alola",
    pokedexes: ["original-alola"],
    capabilities: ALOLA_CAPS,
    availability: { kind: "national-cap", max: 802 },
    versionGroupId: 17,
    versionGroupName: "sun-moon",
    flavorVersions: ["moon"]
  },
  {
    id: "ultra-sun",
    gen: 7,
    region: "alola",
    pokedexes: ["updated-alola"],
    capabilities: ALOLA_CAPS,
    availability: { kind: "national-cap", max: 807 },
    versionGroupId: 18,
    versionGroupName: "ultra-sun-ultra-moon",
    flavorVersions: ["ultra-sun"]
  },
  {
    id: "ultra-moon",
    gen: 7,
    region: "alola",
    pokedexes: ["updated-alola"],
    capabilities: ALOLA_CAPS,
    availability: { kind: "national-cap", max: 807 },
    versionGroupId: 18,
    versionGroupName: "ultra-sun-ultra-moon",
    flavorVersions: ["ultra-moon"]
  },
  {
    id: "lets-go-pikachu",
    gen: 7,
    region: "kanto",
    pokedexes: ["letsgo-kanto"],
    capabilities: LETS_GO_CAPS,
    closedDex: true,
    moveRoster: "lets-go-pikachu-lets-go-eevee",
    moveOverrides: "lets-go-pikachu-lets-go-eevee",
    versionGroupId: 19,
    versionGroupName: "lets-go-pikachu-lets-go-eevee",
    flavorVersions: ["lets-go-pikachu"]
  },
  {
    id: "lets-go-eevee",
    gen: 7,
    region: "kanto",
    pokedexes: ["letsgo-kanto"],
    capabilities: LETS_GO_CAPS,
    closedDex: true,
    moveRoster: "lets-go-pikachu-lets-go-eevee",
    moveOverrides: "lets-go-pikachu-lets-go-eevee",
    versionGroupId: 19,
    versionGroupName: "lets-go-pikachu-lets-go-eevee",
    flavorVersions: ["lets-go-eevee"]
  },
  {
    id: "sword",
    gen: 8,
    region: "galar",
    pokedexes: ["galar", "isle-of-armor", "crown-tundra"],
    capabilities: GALAR_CAPS,
    availability: { kind: "curated", dataset: "sword-shield-post-crown-tundra" },
    moveRoster: "sword-shield",
    evolutionVersionGroups: ["sword-shield", "the-isle-of-armor", "the-crown-tundra"],
    versionGroupId: 20,
    versionGroupName: "sword-shield",
    flavorVersions: ["sword"]
  },
  {
    id: "shield",
    gen: 8,
    region: "galar",
    pokedexes: ["galar", "isle-of-armor", "crown-tundra"],
    capabilities: GALAR_CAPS,
    availability: { kind: "curated", dataset: "sword-shield-post-crown-tundra" },
    moveRoster: "sword-shield",
    evolutionVersionGroups: ["sword-shield", "the-isle-of-armor", "the-crown-tundra"],
    versionGroupId: 20,
    versionGroupName: "sword-shield",
    flavorVersions: ["shield"]
  },
  // Brilliant Diamond/Shining Pearl (M14-e): reuse the existing
  // original-sinnoh dex (PokeAPI ties BDSP to pokedex id 5, the same one
  // Diamond/Pearl use -- see M14-a). Availability is a flat national-id
  // cap of 493 (Gen IV's own species count), NOT the region dex size --
  // mythicals (Darkrai, Shaymin, Arceus, Manaphy/Phione) are obtainable
  // via events/Ramanas Park/egg and render through the National fallback
  // banner exactly as Platinum does today (see GameAvailability's doc and
  // plan decision 1). flavorVersions falls back to Diamond/Pearl's own
  // flavor text: PokeAPI has no `brilliant-diamond`/`shining-pearl`
  // flavor-text entries for any sampled species (confirmed live against
  // /pokemon-species/387 -- Turtwig has only a `legends-arceus` entry
  // among the three new games), and Bulbapedia's per-species pages list
  // BDSP under the Diamond/Pearl Pokédex entry verbatim (cross-checked on
  // Turtwig, Piplup and Chimchar's Bulbapedia pages: each game's own
  // "Pokédex entries" table shows one shared entry for Diamond/Pearl/
  // Brilliant Diamond/Shining Pearl, with Platinum's differing separately)
  // -- so `flavorVersions` lists the BDSP version name first (for a
  // BDSP-specific override to take priority if PokeAPI ever adds one) and
  // falls back to the paired Gen IV version.
  {
    id: "brilliant-diamond",
    gen: 8,
    region: "sinnoh",
    pokedexes: ["original-sinnoh"],
    capabilities: BDSP_CAPS,
    availability: { kind: "national-cap", max: 493 },
    moveRoster: "brilliant-diamond-shining-pearl",
    evolutionVersionGroups: ["brilliant-diamond-shining-pearl"],
    versionGroupId: 23,
    versionGroupName: "brilliant-diamond-shining-pearl",
    flavorVersions: ["brilliant-diamond", "diamond"]
  },
  {
    id: "shining-pearl",
    gen: 8,
    region: "sinnoh",
    pokedexes: ["original-sinnoh"],
    capabilities: BDSP_CAPS,
    availability: { kind: "national-cap", max: 493 },
    moveRoster: "brilliant-diamond-shining-pearl",
    evolutionVersionGroups: ["brilliant-diamond-shining-pearl"],
    versionGroupId: 23,
    versionGroupName: "brilliant-diamond-shining-pearl",
    flavorVersions: ["shining-pearl", "pearl"]
  },
  // Legends: Arceus (M14-e): its own closed dex (the "hisui" pokedex,
  // PokeAPI id 30, 242 entries) -- `closedDex: true` means nothing
  // outside that dex can be traded/obtained (plan decision 2), unlike
  // BDSP's national-cap or Sword/Shield's curated post-game dataset.
  // `moveCaveat: "plaStyles"` drives the MoveTable/moves-page banner
  // noting Agile/Strong Style values and move-shop tutor moves aren't
  // modelled (Standard Style values only, per the Bulbapedia "List of
  // moves in Pokémon Legends: Arceus" table). No sprite key: PokeAPI has
  // no "legends-arceus" bucket under sprites.versions["generation-viii"]
  // for any sampled id (see sprites.ts's GAME_SPRITE_KEY comment) -- PLA
  // permanently falls through to default.json art.
  {
    id: "legends-arceus",
    gen: 8,
    region: "hisui",
    pokedexes: ["hisui"],
    capabilities: PLA_CAPS,
    availability: { kind: "dex-union" },
    closedDex: true,
    moveRoster: "legends-arceus",
    moveOverrides: "legends-arceus",
    moveCaveat: "plaStyles",
    evolutionVersionGroups: ["legends-arceus"],
    versionGroupId: 24,
    versionGroupName: "legends-arceus",
    flavorVersions: ["legends-arceus"]
  },
  // Scarlet/Violet (M15-A5): registered post-Indigo-Disk (the curated
  // availability dataset "scarlet-violet-post-indigo-disk" already
  // includes every species reachable via the base game + both DLC waves
  // -- see src/data/species/scarlet-violet-availability.json, M15-A1).
  // Three pokedexes in dex-number-precedence order: "paldea" (base game,
  // #1-400), "kitakami" (The Teal Mask, #1-200 local numbering) and
  // "blueberry" (The Indigo Disk, #1-243 local numbering) -- see
  // src/lib/dex.ts for how DexTabs resolves a species' number per dex.
  // PALDEA_CAPS: see that constant's own comment above for the
  // Bulbapedia citations (no HMs, no TRs).
  //
  // Flavor-text finding (M15-A5, live-checked 2026-09-13 against
  // /pokemon-species/(1, 906, 1025, 194, 349, 25)): PokeAPI has "scarlet"/
  // "violet" flavor_text_entries ONLY for the 120 Gen IX-native species
  // (906-1025) -- species 1 (Bulbasaur), 194 (Wooper), 349 (Feebas) and
  // 25 (Pikachu), all of which ARE reachable in Scarlet/Violet per the
  // curated availability dataset, have NO scarlet/violet flavor text at
  // all in PokeAPI's data. No truthful flavorVersions value covers those
  // pre-Gen-IX species, so this project's existing "any English entry"
  // fallback (src/lib/gen-data.ts's flavor-text resolver) is relied upon
  // for them, same mechanism every other game already falls back on when
  // its own flavorVersions has no entry for a given species. RECORDED
  // LIMITATION for M15-C: every non-Gen-IX species' flavor text shown
  // under Scarlet/Violet is borrowed from a different, unnamed game via
  // that fallback, not genuinely Scarlet/Violet's own text -- because no
  // such text exists to show.
  {
    id: "scarlet",
    gen: 9,
    region: "paldea",
    pokedexes: ["paldea", "kitakami", "blueberry"],
    capabilities: PALDEA_CAPS,
    availability: { kind: "curated", dataset: "scarlet-violet-post-indigo-disk" },
    moveRoster: "scarlet-violet",
    evolutionVersionGroups: ["scarlet-violet", "the-teal-mask", "the-indigo-disk"],
    versionGroupId: 25,
    versionGroupName: "scarlet-violet",
    flavorVersions: ["scarlet"]
  },
  {
    id: "violet",
    gen: 9,
    region: "paldea",
    pokedexes: ["paldea", "kitakami", "blueberry"],
    capabilities: PALDEA_CAPS,
    availability: { kind: "curated", dataset: "scarlet-violet-post-indigo-disk" },
    moveRoster: "scarlet-violet",
    evolutionVersionGroups: ["scarlet-violet", "the-teal-mask", "the-indigo-disk"],
    versionGroupId: 25,
    versionGroupName: "scarlet-violet",
    flavorVersions: ["violet"]
  },
  // Legends: Z-A (M15-B4). No sprite key is registered in
  // src/lib/sprites.ts for this game -- PokeAPI ships no Z-A sprite
  // bucket at all (M15-B0 spike), so this game falls back to the
  // `default.json` bucket like every other keyless game (see
  // sprites.ts's own comment). Flavor: PokeAPI has NO "legends-za"
  // flavor_text_entries anywhere (M15-B0 spike, confirmed on Chikorita
  // #152) -- flavorVersions still lists it (truthful: it IS this game's
  // own version name) so that the existing "any English entry" fallback
  // (src/lib/gen-data.ts) fires for every species, same mechanism
  // Scarlet/Violet relies on for its pre-Gen-IX species (see PALDEA_CAPS'
  // comment above). moveSchema "real-time" means moveRoster/moveOverrides
  // are intentionally omitted -- Z-A's move data is its own dataset
  // (src/data/moves/legends-za.json), not a filter/patch over GenMove.
  {
    id: "legends-za",
    gen: 9,
    region: "kalos",
    pokedexes: ["lumiose-city", "hyperspace"],
    capabilities: ZA_CAPS,
    availability: { kind: "dex-union" },
    closedDex: true,
    moveSchema: "real-time",
    // Reuses the existing moveCaveat banner plumbing (moves subpage +
    // MoveTable already render `caveats.${game.moveCaveat}` verbatim) --
    // see messages/*.json's `caveats.zaMoves` for the exact text.
    moveCaveat: "zaMoves",
    evolutionVersionGroups: ["legends-za", "mega-dimension"],
    versionGroupId: 30,
    versionGroupName: "legends-za",
    flavorVersions: ["legends-za"]
  }
];

export function getGamesByGen(gen: Generation): Game[] {
  return GAMES.filter((g) => g.gen === gen);
}

// M17-A legacy alias: "ruby-sapphire" was the combined GameId before this
// split (see the GAMES array comment above) and shipped in URLs as
// `?game=ruby-sapphire`. Those links must keep resolving rather than
// silently falling back to gen 3's default game, so the old id is mapped
// to the new Ruby entry here -- not by keeping "ruby-sapphire" in GameId/
// GAMES. resolveGame() calls this function, so `?game=ruby-sapphire` is
// aliased for it too. Pinned by scripts/verify-dex-routing.mjs.
const LEGACY_GAME_ID_ALIASES: Record<string, GameId> = {
  "ruby-sapphire": "ruby"
};

export function getGame(id: string | null | undefined): Game | undefined {
  // Object.hasOwn (not `id in LEGACY_GAME_ID_ALIASES`) so a lookup for an
  // inherited Object.prototype key (e.g. "toString", "constructor") can
  // never spuriously take the alias branch.
  const resolvedId = id != null && Object.hasOwn(LEGACY_GAME_ID_ALIASES, id) ? LEGACY_GAME_ID_ALIASES[id] : id;
  return GAMES.find((g) => g.id === resolvedId);
}

export function getDefaultGame(gen: Generation): Game {
  return getGamesByGen(gen)[0];
}

// Whether a game's UI should show abilities. Capabilities is now the
// sole gating mechanism (the M12 flip, hardened in the fix round):
// Red/Blue/Yellow use NO_ABILITIES_NO_HELD_ITEMS_CAPS and Gold/Silver/
// Crystal use NO_ABILITIES_CAPS (both have capabilities.hasAbilities:
// false, since abilities didn't exist before Generation 3; they differ
// only on hasHeldItems) and Let's Go Pikachu/Eevee (Gen VII) uses
// LETS_GO_CAPS (also hasAbilities: false) -- so a `game.gen >= 3`
// shortcut here would wrongly force abilities back on for Let's Go
// Pikachu/Eevee. FIX ROUND NOTE: before this round, Gen I-II games
// actually resolved to DEFAULT_CAPS (hasAbilities: true) despite this
// comment's prior claim that they were "already false" -- verified false
// by reading DEFAULT_CAPS' own value. Nothing rendered incorrectly only
// because abilitiesForGen(nationalId, 1 | 2) returns null at the data
// layer (src/lib/gen-data.ts), which is a data-level accident, not the
// capability gate this milestone's docs describe -- fixed by giving Gen
// I-II their own capability sets above instead of relying on that
// accident.
export function gameHasAbilities(game: Game): boolean {
  return game.capabilities.hasAbilities;
}

// Resolves the active game for a generation from a raw `?game=` search
// param, defaulting to that generation's default game when the param is
// missing/unknown or belongs to a different generation. Centralizes the
// 4-line block duplicated across gen/moves/type-chart pages.
export function resolveGame(gen: Generation, raw: string | string[] | null | undefined): Game {
  const rawGame = Array.isArray(raw) ? raw[0] : raw;
  const game = getGame(rawGame) ?? getDefaultGame(gen);
  return game.gen === gen ? game : getDefaultGame(gen);
}

// Builds the `?game=` query string for a link, optionally appending
// `&dex=` when the target dex isn't the game's own default (single-dex
// games never get a `dex` param, so Gen I-V URLs stay byte-identical).
export function gameQuery(game: Game, dex?: PokedexId): string {
  let query = `?game=${game.id}`;
  if (dex && game.pokedexes.length > 1 && dex !== game.pokedexes[0]) {
    query += `&dex=${dex}`;
  }
  return query;
}
