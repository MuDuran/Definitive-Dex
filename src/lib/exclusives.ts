// M17-B: runtime resolver for src/data/species/version-exclusives.json
// (the G4/G5 API per the M17 plan, C1/C2-corrected).
//
// This module NEVER consults existsInGame -- scripts/verify-exclusives.mjs
// is the one place that cross-checks every `in[g]=true` row against it
// (G8's own rule). It also never touches VERSION_EXCLUSIVE_FORMS or any
// other forms/registry.ts mutable state; it only reads a form row's
// `kind` via formRegistryRow() to decide C1 eligibility.
import type { Game, GameId } from "./games.ts";
import { formRegistryRow } from "./forms/registry.ts";
import versionExclusivesData from "@/data/species/version-exclusives.json";

export type ExclusivityStatus = "exclusive" | "trade-only";

export interface Exclusivity {
  status: ExclusivityStatus;
  familyId: string;
  family: GameId[];
  obtainableIn: GameId[];
  notObtainableIn: GameId[];
  context: string;
  formSlug: string | null;
  /** M17-C review fix (Opus, medium item 2): whether `status` describes
   * the WHOLE species or just the one row/form it came from. "form" when
   * the caller passed a `formSlug` (a real form-level row, OR -- per C2
   * -- the species-default "base" row's own single-row status, which can
   * legitimately disagree with the species-level fold for a split
   * species like Basculin/Kyurem/Necrozma). "species" only when no
   * `formSlug` was given and the answer came from the eligible-species
   * OR-fold across every row. Callers that display a bare species name
   * (no form) need this to know whether that name is actually accurate --
   * a "form" scope on the species-default row means the species has
   * OTHER rows/forms this status does NOT apply to. */
  scope: "species" | "form";
}

// Narrow, local shape for the seeded JSON -- deliberately NOT widening
// GameId itself (the plan's own instruction): `games`/`in` keys are
// typed as GameId here via a cast at the import boundary, not by
// changing games.ts's GameId union.
interface ExclusivesRow {
  id: number;
  name: string;
  form: string | null;
  in: Partial<Record<GameId, boolean>>;
  context: string;
  template?: string;
  source?: string;
  bullet?: string;
  encounterException?: Record<string, { reason: string; bullet: string }>;
  encounterless?: { reason: string };
}
interface ExclusivesFamily {
  id: string;
  games: GameId[];
  section: string;
  rows: ExclusivesRow[];
  notes: string[];
  serebiiDiscrepancies: unknown[];
}
interface ExclusivesFile {
  _schema: unknown;
  source: unknown;
  families: ExclusivesFamily[];
  excluded: unknown[];
  adjudicated: unknown[];
}

const DATA = versionExclusivesData as unknown as ExclusivesFile;

// ---------------------------------------------------------------------
// Indices, built once at module load.
// ---------------------------------------------------------------------

// GameId -> the one family it belongs to (every non-Legends game is a
// member of exactly one family, per G1; Legends games are members of
// none, gated by the caller checking familyForGame's null return).
const FAMILY_BY_GAME = new Map<GameId, ExclusivesFamily>();
for (const family of DATA.families) {
  for (const g of family.games) FAMILY_BY_GAME.set(g, family);
}

// familyId -> speciesId -> its rows in that family (both the form:null
// row, if any, and every form row), in the seeded file's own row order.
const ROWS_BY_FAMILY_SPECIES = new Map<string, Map<number, ExclusivesRow[]>>();
for (const family of DATA.families) {
  const bySpecies = new Map<number, ExclusivesRow[]>();
  for (const row of family.rows) {
    const list = bySpecies.get(row.id);
    if (list) list.push(row);
    else bySpecies.set(row.id, [row]);
  }
  ROWS_BY_FAMILY_SPECIES.set(family.id, bySpecies);
}

// ---------------------------------------------------------------------
// C1: a form row's registry `kind` (regional rows count toward species-
// level eligibility even with no `form: null` row present; this project
// has no such case today, but the rule is general per the plan).
// ---------------------------------------------------------------------
function formKind(slug: string): string | null {
  return formRegistryRow(slug)?.kind ?? null;
}

function hasFormNullRow(rows: ExclusivesRow[]): boolean {
  return rows.some((r) => r.form === null);
}

// C1's eligibility rule: species-level fold is allowed only when the
// species has >=1 `form: null` row OR >=1 form row whose registry `kind`
// is "regional" in this family.
function speciesEligibleForFold(rows: ExclusivesRow[]): boolean {
  if (hasFormNullRow(rows)) return true;
  return rows.some((r) => r.form !== null && formKind(r.form) === "regional");
}

// ---------------------------------------------------------------------
// Core fold: given a per-game boolean map (either one row's own `in`, or
// the OR-fold of every eligible row) and the family's own game list,
// decide this active game's status -- or null when the species/row is
// present in every family game (not version-exclusive at all) or absent
// from every family game (a data error the gate catches, never expected
// at runtime).
// ---------------------------------------------------------------------
function statusFromFold(
  folded: Partial<Record<GameId, boolean>>,
  familyGames: GameId[],
  activeGame: GameId
): { status: ExclusivityStatus; obtainableIn: GameId[]; notObtainableIn: GameId[] } | null {
  const val = folded[activeGame];
  if (val === true) {
    const notObtainableIn = familyGames.filter((g) => g !== activeGame && folded[g] === false);
    if (notObtainableIn.length > 0) return { status: "exclusive", obtainableIn: [], notObtainableIn };
    return null;
  }
  if (val === false) {
    const obtainableIn = familyGames.filter((g) => g !== activeGame && folded[g] === true);
    if (obtainableIn.length > 0) return { status: "trade-only", obtainableIn, notObtainableIn: [] };
    return null;
  }
  return null;
}

// The row (among several rows for the same species) whose own value for
// `activeGame` matches the folded result's determining side -- used only
// to pick a representative `context` when multiple rows were OR-folded
// together. Falls back to the first row when every row agrees (the
// common case: a species almost always has exactly one row per family).
function representativeContext(rows: ExclusivesRow[], activeGame: GameId, foldedVal: boolean | undefined): string {
  const match = rows.find((r) => r.in[activeGame] === foldedVal);
  return (match ?? rows[0]).context;
}

function orFold(rows: ExclusivesRow[], familyGames: GameId[]): Partial<Record<GameId, boolean>> {
  const folded: Partial<Record<GameId, boolean>> = {};
  for (const g of familyGames) {
    folded[g] = rows.some((r) => r.in[g] === true);
  }
  return folded;
}

// ---------------------------------------------------------------------
// Public API (G5)
// ---------------------------------------------------------------------

export function familyForGame(game: Game): { id: string; games: GameId[] } | null {
  const family = FAMILY_BY_GAME.get(game.id);
  if (!family) return null;
  return { id: family.id, games: family.games };
}

// Returns this species' (or, when `formSlug` is given, this exact form
// row's) exclusivity in `game`, or null when: `game` belongs to no
// family (Legends: Arceus / Legends: Z-A); the species has no row at
// all in the family; or the species/row is present in every family game
// (ordinarily obtainable everywhere, not version-exclusive).
//
// `formSlug` semantics (C2): "base" resolves to the species' own
// `form: null` row's SINGLE-ROW status (never the species-level fold --
// Basculin's base page in Sword is exclusive even though species-level
// Basculin is null in Sw/Sh once the Blue-Striped row is folded in). Any
// other slug resolves to that exact form row's single-row status. With
// no `formSlug` at all, this is the SPECIES-LEVEL query: eligible
// species (C1) fold every one of their rows together; ineligible
// species (Giratina Origin, Kyurem Black/White, Necrozma's fusions,
// Deoxys A/D in FR/LG, Partner Pikachu/Eevee -- alternate/partner-only,
// no form:null row) always resolve to null at species level, whatever
// their own form row's status is.
export function exclusivityForGame(nationalId: number, game: Game, formSlug?: string): Exclusivity | null {
  const family = FAMILY_BY_GAME.get(game.id);
  if (!family) return null;
  const rows = ROWS_BY_FAMILY_SPECIES.get(family.id)?.get(nationalId);
  if (!rows || rows.length === 0) return null;

  if (formSlug !== undefined) {
    const targetForm = formSlug === "base" ? null : formSlug;
    const row = rows.find((r) => r.form === targetForm);
    if (!row) return null;
    const result = statusFromFold(row.in, family.games, game.id);
    if (!result) return null;
    // M17-C review fix (Opus, medium item 2): a row with a real form
    // slug (row.form !== null, e.g. giratina-origin, kyurem-white) is
    // always scope "form" -- it can never claim to speak for the whole
    // species. A `form: null` ("base") row queried explicitly is scope
    // "form" ONLY when the species has OTHER rows too (C2's species-
    // default-of-a-split-species case, e.g. Basculin/Kyurem/Necrozma,
    // where the base row's own answer can legitimately disagree with a
    // sibling row and so does NOT represent the species as a whole).
    // When a `form: null` row is the species' ONLY row in this family
    // (Ekans, Pinsir, Koraidon, ...), querying it via an explicit "base"
    // formSlug (which every detail-page caller does, even for a species
    // with zero registered forms) is trivially identical to the species-
    // level fold below -- there is nothing else for it to disagree with
    // -- so it is scope "species", not "form" (this is NOT the C2 case:
    // C2 is specifically about SPLIT species).
    const scope = row.form !== null || rows.length > 1 ? "form" : "species";
    return { ...result, familyId: family.id, family: family.games, context: row.context, formSlug: row.form, scope };
  }

  if (!speciesEligibleForFold(rows)) return null;
  const folded = orFold(rows, family.games);
  const result = statusFromFold(folded, family.games, game.id);
  if (!result) return null;
  const context = representativeContext(rows, game.id, folded[game.id]);
  return { ...result, familyId: family.id, family: family.games, context, formSlug: null, scope: "species" };
}

const SPECIES_MAP_CACHE = new Map<GameId, ReadonlyMap<number, ExclusivityStatus>>();

// Species-level exclusivity for every species with a row in `game`'s
// family, cached per game (for dex-grid chips, which need this for
// every species on the page, not one at a time). Only species-level
// (eligible-fold) statuses are included -- form-level-only species
// (ineligible per C1) are absent from this map, matching
// `exclusivityForGame(id, game)` (no formSlug) returning null for them.
export function exclusivityMapForGame(game: Game): ReadonlyMap<number, ExclusivityStatus> {
  const cached = SPECIES_MAP_CACHE.get(game.id);
  if (cached) return cached;

  const map = new Map<number, ExclusivityStatus>();
  const family = FAMILY_BY_GAME.get(game.id);
  if (family) {
    const bySpecies = ROWS_BY_FAMILY_SPECIES.get(family.id);
    if (bySpecies) {
      for (const [speciesId, rows] of bySpecies) {
        if (!speciesEligibleForFold(rows)) continue;
        const folded = orFold(rows, family.games);
        const result = statusFromFold(folded, family.games, game.id);
        if (result) map.set(speciesId, result.status);
      }
    }
  }
  const readonlyMap: ReadonlyMap<number, ExclusivityStatus> = map;
  SPECIES_MAP_CACHE.set(game.id, readonlyMap);
  return readonlyMap;
}
