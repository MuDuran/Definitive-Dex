// Seeds every per-version-group move ROSTER file under
// src/data/moves/rosters/<vg>.json (M14-b). Supersedes the old
// single-purpose seed-move-availability.mjs (Sword/Shield only) -- this
// script reproduces sword-shield.json byte-identically (same source,
// same derivation) and adds three more version groups:
//
//   - sword-shield: unchanged from the old seeder (kept verbatim so a
//     re-run produces a byte-identical file -- see docs/HANDOFF.md).
//   - brilliant-diamond-shining-pearl: layers Showdown's
//     data/moves.ts -> mods/gen8/moves.ts -> mods/gen8bdsp/moves.ts and
//     asks "what does BDSP's overlay chain say is usable", the same
//     overlay-walk pattern verify-moves.mjs already uses for gen1-8
//     value cross-checks. A move is usable in BDSP iff (a) id<=826 (the
//     Sword/Shield-era boundary already used by the sword-shield roster
//     above) and (b) its EFFECTIVE isNonstandard after that overlay
//     chain (an overlay only changes isNonstandard if it explicitly
//     sets that key -- a flags/desc-only overlay entry for a move
//     inherits the prior layer's status rather than resetting it) is
//     null/absent. Of the 24 PLA-only ids in the 827-850 range, ONLY
//     power-shift (#829) actually carries an isNonstandard mark
//     ("Unobtainable", in base moves.ts) -- the other 23, including
//     direclaw (#827) and psyshield-bash (#828), carry NO isNonstandard
//     mark anywhere in the base/gen8/gen8bdsp chain (verified 2026-09-12
//     against the cached data/moves.ts). The id<=826 cutoff is
//     therefore the SOLE mechanism excluding those 23 moves from BDSP
//     (and from Sword/Shield, whose roster applies the same cutoff) --
//     removing it would raise BDSP's usable count from 512 to 535.
//   - legends-arceus: Bulbapedia's "List of moves in Pokémon Legends:
//     Arceus" table (177 rows) via the MediaWiki API, mapped by move
//     NAME (lowercased, non-alnum -> hyphen) to gen8.json ids -- see
//     scripts/seed-move-overrides.mjs for the VALUE half of this same
//     table (overrides + the frozen fixture).
//   - lets-go-pikachu-lets-go-eevee: the union of (a) every move
//     PokeAPI lists for version group lets-go-pikachu-lets-go-eevee
//     across every species in src/data/dex/letsgo-kanto.json (incl.
//     Meltan/Melmetal) and (b) every move key in Showdown's
//     data/mods/gen7letsgo/learnsets.ts. Rule applied: a move usable via
//     ANY method (level-up/TM/tutor/event/partner-power) counts as
//     usable, so the 13 partner-power signature moves (Zippy Zap, ...,
//     Veevee Volley) and the event-distribution move Celebrate are
//     included even though PokeAPI's per-species move list doesn't
//     surface them (granted by the partner-Pokemon mechanic / a
//     Mythical distribution, not a normal learn method). One Showdown/
//     PokeAPI naming alias was found and adjudicated: Showdown's
//     "visegrip" learnset key and PokeAPI's move id 11 "vice-grip" name
//     the same move (no missing-move gap).
//
// Run with: node scripts/seed-move-rosters.mjs [--dry-run]

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SHOWDOWN_SHA, GEN_MAX_MOVE_ID } from "./lib/gen-config.mjs";
import {
  CACHE_DIR,
  ensureCacheDir,
  isDryRun,
  handleSeedResult,
  writeOut,
  fetchJsonCached,
  fetchTextCached
} from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const ROSTERS_DIR = join(ROOT, "src", "data", "moves", "rosters");
const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;

// --- shared Showdown .ts entry parsing (same shape as the old
// seed-move-availability.mjs / verify-moves.mjs) ---------------------

function parseEntries(text) {
  const entries = new Map();
  const re = /\n\t([A-Za-z0-9]+): \{/g;
  let match;
  while ((match = re.exec(text))) {
    const key = match[1];
    const start = match.index + match[0].length - 1;
    let depth = 0;
    let end = start;
    for (; end < text.length; end++) {
      if (text[end] === "{") depth++;
      else if (text[end] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) throw new Error(`unbalanced braces parsing move "${key}"`);
    entries.set(key, text.slice(start, end + 1));
  }
  return entries;
}

function field(body, name) {
  const match = new RegExp(`\\b${name}:\\s*([^,\\n}]+)`).exec(body);
  return match ? match[1].trim().replace(/["']/g, "") : undefined;
}

function hasField(body, name) {
  return new RegExp(`\\b${name}\\s*:`).test(body);
}

async function fetchText(url, cacheKey) {
  return fetchTextCached(url, cacheKey);
}

// --- sword-shield (unchanged from the old seed-move-availability.mjs)

async function seedSwordShield() {
  const [baseText, gen8Text] = await Promise.all([
    fetchText(`${RAW_BASE}/moves.ts`, "showdown-moves"),
    fetchText(`${RAW_BASE}/mods/gen8/moves.ts`, "showdown-gen8-moves")
  ]);
  const base = parseEntries(baseText);
  const overlay = parseEntries(gen8Text);
  const byId = new Map();

  for (const [key, body] of base) {
    const num = Number(field(body, "num"));
    if (!Number.isInteger(num) || num < 1 || num > GEN_MAX_MOVE_ID[8]) continue;
    if (/\bplaceholderFor\s*:/.test(body)) continue;
    byId.set(num, { key, body });
  }

  const usableMoveIds = [];
  const removed = [];
  for (const [id, { key, body }] of byId) {
    const currentStatus = field(body, "isNonstandard");
    const gen8Body = overlay.get(key);
    const gen8Status = gen8Body ? field(gen8Body, "isNonstandard") : undefined;

    // 826 = last pre-PLA move id (Sword/Shield ceiling); GEN_MAX_MOVE_ID[8]=850
    // includes PLA. Kept as a literal here (not gen-config.mjs) -- out of
    // scope for this task per M14-b review.
    const usable = gen8Status === "null" || (currentStatus === undefined && id <= 826);
    if (usable) usableMoveIds.push(id);
    else removed.push(id);
  }

  usableMoveIds.sort((a, b) => a - b);
  removed.sort((a, b) => a - b);
  const expectedMax = GEN_MAX_MOVE_ID[8];
  if (usableMoveIds.length === 0 || usableMoveIds.some((id) => id > expectedMax)) {
    throw new Error("Sword/Shield availability table was empty or exceeded the Gen VIII move cap");
  }

  return {
    file: "sword-shield.json",
    data: {
      source: `Pokemon Showdown ${SHOWDOWN_SHA}`,
      maxMoveId: expectedMax,
      usableMoveIds,
      excludedMoveIds: removed
    }
  };
}

// --- scarlet-violet (M15-A2) ------------------------------------------
//
// Unlike sword-shield/BDSP, there is no separate mods/gen9/moves.ts
// overlay to layer: Showdown's base data/moves.ts IS the current/latest
// generation's data (gen 9 today), so this roster reads that single file
// directly. ROSTER SEMANTIC (M15-A2 review F2): "usable" here means
// "selectable in battle by a Pokemon a player can actually obtain in
// Scarlet/Violet" -- NOT "present in the game's move-data table". A move
// can be fully coded (real power/accuracy/PP, even callable by
// Metronome) while still being excluded because no legally obtainable
// Pokemon can be taught it (Showdown's own isNonstandard:"Unobtainable"
// tag, e.g. Cut, Hold Hands, Hold Back, Burn Up, Corrosive Gas, and the
// two Paldean-Tauros-locked Torque moves used in this milestone's roster
// -- see verify-moves.mjs's SV_SPOT_CHECK for the per-move citations).
//
// isNonstandard census, re-run against the pinned SHOWDOWN_SHA snapshot
// with this file's own parseEntries()/field() (2026-09-13), SCOPED TO
// num 1..919 (GEN_MAX_MOVE_ID[9] -- the actual range this roster and
// gen9.json cover; a file-wide, unscoped count also picks up CAP moves,
// Nihil Light, and higher-numbered Past entries that are irrelevant
// here): "Past" (206), "LGPE" (13), "Unobtainable" (12). (A file-wide
// count, for reference, additionally has "CAP" 3, "Future" 1 -- Nihil
// Light, num 920, already excluded independently by the id<=919 cutoff
// below -- and "Past" rises to 239 once ids above 919 are included.) A
// move is usable in Scarlet/Violet (Gen IX) iff (a) its num is within
// 1..919 (GEN_MAX_MOVE_ID[9]) and (b) isNonstandard is absent (undefined)
// on its base moves.ts entry -- null/absent means "usable in the current
// game", matching the same convention seedSwordShield()/seedBdsp() apply
// to their own overlay layers above.
async function seedScarletViolet() {
  const baseText = await fetchText(`${RAW_BASE}/moves.ts`, "showdown-moves");
  const base = parseEntries(baseText);
  const usableMoveIds = [];
  const removed = [];

  for (const [, body] of base) {
    const num = Number(field(body, "num"));
    if (!Number.isInteger(num) || num < 1 || num > GEN_MAX_MOVE_ID[9]) continue;
    if (/\bplaceholderFor\s*:/.test(body)) continue;
    const status = field(body, "isNonstandard");
    if (status === undefined) usableMoveIds.push(num);
    else removed.push(num);
  }

  usableMoveIds.sort((a, b) => a - b);
  removed.sort((a, b) => a - b);
  const expectedMax = GEN_MAX_MOVE_ID[9];
  if (usableMoveIds.length === 0 || usableMoveIds.some((id) => id > expectedMax)) {
    throw new Error("Scarlet/Violet availability table was empty or exceeded the Gen IX move cap");
  }

  return {
    file: "scarlet-violet.json",
    data: {
      source: `Pokemon Showdown ${SHOWDOWN_SHA}`,
      maxMoveId: expectedMax,
      usableMoveIds,
      excludedMoveIds: removed
    }
  };
}

// --- brilliant-diamond-shining-pearl ---------------------------------

async function seedBdsp() {
  const [baseText, gen8Text, bdspText] = await Promise.all([
    fetchText(`${RAW_BASE}/moves.ts`, "showdown-moves"),
    fetchText(`${RAW_BASE}/mods/gen8/moves.ts`, "showdown-gen8-moves"),
    fetchText(`${RAW_BASE}/mods/gen8bdsp/moves.ts`, "showdown-gen8bdsp-moves")
  ]);
  const base = parseEntries(baseText);
  const gen8 = parseEntries(gen8Text);
  const bdsp = parseEntries(bdspText);

  // Mutation-tested elsewhere (verify-moves.mjs): gen8bdsp/moves.ts must
  // never carry a basePower/accuracy/pp value key -- BDSP inherits Gen
  // VIII values unchanged. Assert it here too so the seeder itself fails
  // loudly if that ever stops being true.
  for (const [key, body] of bdsp) {
    if (hasField(body, "basePower") || /\baccuracy\s*:\s*\d/.test(body) || /\bpp\s*:\s*\d/.test(body)) {
      throw new Error(`gen8bdsp/moves.ts unexpectedly sets a value field on "${key}" -- BDSP value-override assumption is broken`);
    }
  }

  const byId = new Map();
  for (const [key, body] of base) {
    const num = Number(field(body, "num"));
    if (!Number.isInteger(num) || num < 1 || num > GEN_MAX_MOVE_ID[8]) continue;
    if (/\bplaceholderFor\s*:/.test(body)) continue;
    byId.set(num, key);
  }

  const usable = [];
  const excluded = [];
  for (const [id, key] of byId) {
    const baseBody = base.get(key);
    let effective = field(baseBody, "isNonstandard");
    const gen8Body = gen8.get(key);
    if (gen8Body && hasField(gen8Body, "isNonstandard")) effective = field(gen8Body, "isNonstandard");
    const bdspBody = bdsp.get(key);
    if (bdspBody && hasField(bdspBody, "isNonstandard")) effective = field(bdspBody, "isNonstandard");

    // 826 = last pre-PLA move id (Sword/Shield ceiling); GEN_MAX_MOVE_ID[8]=850
    // includes PLA. Mirrors the sword-shield roster's id<=826 boundary --
    // this is the SOLE mechanism excluding 23 of the 24 PLA-only ids
    // (827-850), none of which carry an isNonstandard mark of their own
    // (see this file's header comment).
    const isUsable = id <= 826 && (effective === undefined || effective === "null");
    if (isUsable) usable.push(id);
    else excluded.push(id);
  }
  usable.sort((a, b) => a - b);
  excluded.sort((a, b) => a - b);

  return {
    file: "brilliant-diamond-shining-pearl.json",
    data: {
      source:
        `Pokemon Showdown ${SHOWDOWN_SHA} (data/moves.ts base -> mods/gen8/moves.ts -> mods/gen8bdsp/moves.ts overlay chain). ` +
        "Derivation: a move (num 1..850, excluding num-sharing placeholder aliases) is usable in BDSP iff (a) id<=826 " +
        "(Sword/Shield-era boundary; ids 827-850 are Legends: Arceus-only additions -- of the 24 PLA-only ids in " +
        'that range, ONLY power-shift #829 carries an isNonstandard mark at all ("Unobtainable", in base moves.ts); ' +
        "the other 23, including direclaw #827 and psyshield-bash #828, carry NO isNonstandard mark anywhere in the " +
        "base/gen8/gen8bdsp chain, so the id<=826 cutoff -- the same one src/data/moves/rosters/sword-shield.json " +
        "already applies -- is the SOLE mechanism excluding those 23 moves from BDSP; removing it would raise " +
        "BDSP's usable count from 512 to 535) AND (b) its effective isNonstandard after layering " +
        "base->gen8->gen8bdsp (an overlay only overrides isNonstandard if it explicitly sets that key; a " +
        "flags/desc-only overlay entry inherits the prior layer's status) resolves to null/absent. " +
        "gen8bdsp/moves.ts has 228 overlay entries: 198 marked " +
        'isNonstandard:"Past", 28 marked isNonstandard:null (explicit BDSP restorations), 2 (dragonhammer, ' +
        "metronome) that only tweak flags/desc and inherit their prior status.",
      maxMoveId: GEN_MAX_MOVE_ID[8],
      usableMoveIds: usable,
      excludedMoveIds: excluded
    }
  };
}

// --- legends-arceus (roster half; overrides + fixture live in
// seed-move-overrides.mjs, which shares the same Bulbapedia fetch) ----

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function fetchPlaTable() {
  const url =
    "https://bulbapedia.bulbagarden.net/w/api.php?action=parse&page=List_of_moves_in_Pok%C3%A9mon_Legends%3A_Arceus&prop=wikitext&format=json";
  const j = await fetchJsonCached(url, "bulbapedia-pla-moves");
  if (j.error) throw new Error(`Bulbapedia API error: ${JSON.stringify(j.error)}`);
  const wikitext = j.parse.wikitext["*"];
  const rows = wikitext.split(/\|-style='background:#fff;'/).slice(1);

  // Strict numeric cell parser: "—"/"" means "no value" (null) for the
  // power/accuracy columns; anything else that doesn't parse cleanly to
  // a finite number (a stray footnote marker, a ref tag, a typo, etc.)
  // is a data-integrity problem, not a silently-swallowed null -- throw
  // with the row/cell identified rather than let Number(...) produce
  // NaN -> JSON.stringify(NaN) === "null" and hide the failure.
  function num(rowLabel, cellLabel, s, { allowDash } = {}) {
    const trimmed = s.trim();
    if (allowDash && (trimmed === "—" || trimmed === "")) return null;
    const value = Number(trimmed.replace("%", ""));
    if (!Number.isFinite(value)) {
      throw new Error(`Legends: Arceus move table: unparseable ${cellLabel} cell "${s}" in row ${rowLabel}`);
    }
    return value;
  }

  const parsed = [];
  for (const row of rows) {
    const lines = row.split("\n").map((l) => l.trim()).filter((l) => l.length);
    let idx = null, name = null, type = null, category = null;
    let pp = null, powerStd = null, powerAgile = null, powerStrong = null, accStdAgile = null, accStrong = null;
    let cellCount = 0;
    const rowLabel = () => (idx !== null ? `#${idx}` : name ? name : JSON.stringify(lines.slice(0, 2)));
    for (const line of lines) {
      const body = line.startsWith("|") ? line.slice(1).trim() : line;
      if (body.startsWith("{{m|")) {
        const m = /\{\{m\|([^}|]+)/.exec(body);
        name = m ? m[1].trim() : null;
        continue;
      }
      if (body.startsWith("{{typetable|")) {
        const m = /\{\{typetable\|([^}|]+)/.exec(body);
        type = m ? m[1].trim() : null;
        continue;
      }
      if (body.startsWith("{{statustable|")) {
        const m = /\{\{statustable\|([^}|]+)/.exec(body);
        category = m ? m[1].trim() : null;
        continue;
      }
      if (line.startsWith("|")) {
        cellCount++;
        if (cellCount === 1) idx = num(rowLabel(), "#", body);
        else if (cellCount === 2) pp = num(rowLabel(), "PP", body);
        else if (cellCount === 3) powerStd = num(rowLabel(), "Power (Standard)", body, { allowDash: true });
        else if (cellCount === 4) powerAgile = num(rowLabel(), "Power (Agile)", body, { allowDash: true });
        else if (cellCount === 5) powerStrong = num(rowLabel(), "Power (Strong)", body, { allowDash: true });
        else if (cellCount === 6) accStdAgile = num(rowLabel(), "Accuracy (Standard/Agile)", body, { allowDash: true });
        else if (cellCount === 7) accStrong = num(rowLabel(), "Accuracy (Strong)", body, { allowDash: true });
      }
    }
    if (idx === null || name === null) throw new Error(`Failed to parse a Legends: Arceus move-table row: ${JSON.stringify(lines.slice(0, 4))}`);
    parsed.push({ idx, name, type, category, pp, powerStd, powerAgile, powerStrong, accStdAgile, accStrong });
  }
  if (parsed.length !== 177) {
    throw new Error(`Legends: Arceus move table row count changed: expected 177, got ${parsed.length} -- re-verify before proceeding`);
  }
  return parsed;
}

async function seedLegendsArceus(gen8ById) {
  const rows = await fetchPlaTable();
  const gen8ByName = new Map([...gen8ById.values()].map((m) => [m.name, m]));
  const unmapped = [];
  const mapped = [];
  for (const row of rows) {
    const slug = slugify(row.name);
    const gm = gen8ByName.get(slug);
    if (!gm) unmapped.push(row.name);
    else mapped.push({ ...row, id: gm.id, slug });
  }
  if (unmapped.length > 0) {
    throw new Error(`Legends: Arceus move names failed to map to gen8.json: ${unmapped.join(", ")}`);
  }

  const usableMoveIds = mapped.map((m) => m.id).sort((a, b) => a - b);
  const usableSet = new Set(usableMoveIds);
  const excludedMoveIds = [...gen8ById.keys()].filter((id) => !usableSet.has(id)).sort((a, b) => a - b);

  return {
    file: "legends-arceus.json",
    data: {
      source:
        "Bulbapedia: List of moves in Pokémon Legends: Arceus (MediaWiki API, action=parse, prop=wikitext) - " +
        "https://bulbapedia.bulbagarden.net/wiki/List_of_moves_in_Pok%C3%A9mon_Legends:_Arceus ; 177 rows, mapped " +
        "by name to gen8.json ids via lowercase+hyphen slugify (0 unmapped).",
      maxMoveId: GEN_MAX_MOVE_ID[8],
      usableMoveIds,
      excludedMoveIds
    },
    mapped
  };
}

// --- lets-go-pikachu-lets-go-eevee (roster half; overrides live in
// seed-move-overrides.mjs) --------------------------------------------

async function seedLetsGo(gen7ById) {
  const dex = JSON.parse(readFileSync(join(ROOT, "src", "data", "dex", "letsgo-kanto.json"), "utf8"));
  const gen7ByName = new Map([...gen7ById.values()].map((m) => [m.name, m]));

  const unionMoveNames = new Set();
  for (const p of dex) {
    const data = await fetchJsonCached(`https://pokeapi.co/api/v2/pokemon/${p.id}`, `pokemon-${p.id}`);
    for (const mEntry of data.moves) {
      const inLGPE = mEntry.version_group_details.some((vgd) => vgd.version_group.name === "lets-go-pikachu-lets-go-eevee");
      if (inLGPE) unionMoveNames.add(mEntry.move.name);
    }
  }
  const pokeapiIds = new Set([...unionMoveNames].map((n) => gen7ByName.get(n)?.id).filter((id) => id !== undefined));

  const learnsetsText = await fetchText(`${RAW_BASE}/mods/gen7letsgo/learnsets.ts`, "showdown-gen7letsgo-learnsets");
  const moveKeys = new Set();
  const re = /\n\t\t\t([a-z0-9]+): \[/g;
  let m;
  while ((m = re.exec(learnsetsText))) moveKeys.add(m[1]);
  const byShowdownKey = new Map([...gen7ById.values()].map((mv) => [mv.name.replace(/-/g, ""), mv]));
  const learnsetIds = new Set([...moveKeys].map((k) => byShowdownKey.get(k)?.id).filter((id) => id !== undefined));

  const finalIds = new Set([...pokeapiIds, ...learnsetIds]);
  const usableMoveIds = [...finalIds].sort((a, b) => a - b);
  const allGen7Ids = [...gen7ById.keys()];
  const excludedMoveIds = allGen7Ids.filter((id) => !finalIds.has(id)).sort((a, b) => a - b);

  return {
    file: "lets-go-pikachu-lets-go-eevee.json",
    data: {
      source:
        "Union of (a) PokeAPI /pokemon/{id} move lists for version group lets-go-pikachu-lets-go-eevee across every " +
        "species in src/data/dex/letsgo-kanto.json (153 species incl. Meltan/Melmetal, cache-backed) and (b) Pokemon " +
        `Showdown ${SHOWDOWN_SHA} data/mods/gen7letsgo/learnsets.ts move keys. Rule applied: a move usable via ANY ` +
        "in-game method (level-up/TM/tutor/event/partner-power) counts as usable -- 13 Let's Go partner-power " +
        "signature moves (Zippy Zap, Splishy Splash, Floaty Fall, Pika Papow, Bouncy Bubble, Buzzy Buzz, Sizzly " +
        "Slide, Glitzy Glow, Baddy Bad, Sappy Seed, Freezy Frost, Sparkly Swirl, Veevee Volley) plus the event " +
        "move Celebrate are included even though PokeAPI's per-species move list doesn't surface them. One naming " +
        "alias adjudicated: Showdown's 'visegrip' learnset key and PokeAPI's move id 11 'vice-grip' name the same " +
        "move (not a missing-move gap).",
      maxMoveId: GEN_MAX_MOVE_ID[7],
      usableMoveIds,
      excludedMoveIds
    }
  };
}

async function main() {
  ensureCacheDir(CACHE_DIR);
  const gen8 = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", "gen8.json"), "utf8"));
  const gen8ById = new Map(gen8.map((m) => [m.id, m]));
  const gen7 = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", "gen7.json"), "utf8"));
  const gen7ById = new Map(gen7.map((m) => [m.id, m]));

  const results = [];
  results.push(await seedSwordShield());
  results.push(await seedBdsp());
  const pla = await seedLegendsArceus(gen8ById);
  results.push(pla);
  results.push(await seedLetsGo(gen7ById));
  results.push(await seedScarletViolet());

  for (const { file, data } of results) {
    const outPath = join(ROSTERS_DIR, file);
    // Byte-identical guard for sword-shield.json (M14-b must not change
    // it) -- a mismatch here means the derivation regressed and must
    // stop the seeder, not just warn and write a changed file anyway.
    if (file === "sword-shield.json" && existsSync(outPath)) {
      const existing = readFileSync(outPath, "utf8");
      const next = JSON.stringify(data);
      if (existing !== next) {
        throw new Error("sword-shield.json roster would change -- M14-b must not modify it; investigate before re-running");
      }
    }
    writeOut(outPath, JSON.stringify(data), DRY_RUN);
    console.log(`rosters/${file}: ${data.usableMoveIds.length} usable, ${(data.excludedMoveIds ?? []).length} excluded`);
  }
}

// Guarded so seed-move-overrides.mjs can `import { fetchPlaTable }` from
// this file (they share the same Bulbapedia fetch) without triggering a
// second full roster reseed as a module-load side effect.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => handleSeedResult(error, DRY_RUN));
}
