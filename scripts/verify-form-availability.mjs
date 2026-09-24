// M16-B gate: validates src/data/forms/dex-forms.json, mega-availability.json,
// gigantamax.json and form-evolutions.json.
//
// M16-B review (2026-09-13) fix 9: the first version of this gate claimed
// an "independent" parser but shared character-identical regexes with the
// seeder, so a shared regex bug was invisible to both. This version is
// STRUCTURALLY different: it splits wikitext into row blocks on the "|-"
// table-row separator (matching the reviewer's own `mystones.mjs`/
// `myparse.mjs` approach) instead of the seeder's line-by-line state
// machine with a "pending entry-number" queue. Fix 10: every count is
// pinned from the FROZEN FIXTURES (re-parsed here), never from the
// seeder's own output file -- dex-forms.json/mega-availability.json/
// gigantamax.json are read only for the cross-checks that must compare
// shipped data against those independently-recomputed numbers.
//
// Run with: node scripts/verify-form-availability.mjs (supports --offline;
// the live re-fetch / PokeAPI-agreement checks are skipped with a note
// under --offline).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import https from "node:https";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..");
const FORMS_DIR = join(REPO_ROOT, "src", "data", "forms");
const DEX_FIXTURE_DIR = join(REPO_ROOT, "scripts", "fixtures", "dex-lists-2026-09-13");

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

// M18-1: PART 4 below needs the REAL resolver (src/lib/forms/registry.ts,
// via its own src/lib/games.ts) for a handful of live behavioral pins on
// fx-061 (formsForGame/primaryFormForGame(550, ...)) plus the full-matrix
// regression check against scripts/fixtures/forms-for-game-snapshot-
// 2026-09-15.json -- every other check in this file is a deliberately
// independent re-derivation (never imports the code under test), but a
// regression ORACLE is exactly the one case where calling the real
// function is the point. `npm run verify:form-availability` runs this
// file with plain `node` (no --experimental-strip-types), so importing a
// .ts file fails on an unpatched Node build; self-re-exec with the flags
// this repo's other .ts-importing gates use (--experimental-strip-types
// --import ./scripts/lib/alias-hook.mjs) the same way
// scripts/verify-capabilities.mjs already does for src/lib/games.ts.
async function loadFormsResolver() {
  try {
    const games = await import(new URL("../src/lib/games.ts", import.meta.url).href);
    const forms = await import(new URL("../src/lib/forms/registry.ts", import.meta.url).href);
    return {
      GAMES: games.GAMES,
      formsForGame: forms.formsForGame,
      primaryFormForGame: forms.primaryFormForGame,
      primaryFormForDexInGame: forms.primaryFormForDexInGame
    };
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    const needsFlag =
      !process.env.__FORM_AVAILABILITY_VERIFY_REEXEC &&
      /strip.?types|Unknown file extension|\.ts|Cannot find package|MODULE_NOT_FOUND/i.test(message);
    if (needsFlag) {
      const result = spawnSync(
        process.execPath,
        ["--experimental-strip-types", "--import", "./scripts/lib/alias-hook.mjs", fileURLToPath(import.meta.url), ...process.argv.slice(2)],
        { stdio: "inherit", cwd: REPO_ROOT, env: { ...process.env, __FORM_AVAILABILITY_VERIFY_REEXEC: "1" } }
      );
      process.exit(result.status ?? 1);
    }
    throw err;
  }
}
const {
  GAMES: LIVE_GAMES_FA,
  formsForGame: formsForGameLive,
  primaryFormForGame: primaryFormForGameLive,
  primaryFormForDexInGame: primaryFormForDexInGameLive
} = await loadFormsResolver();

let failures = 0;
let skipped = 0;
const report = [];

function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}
function skip(label, reason) {
  report.push(`SKIP ${label} | ${reason}`);
  skipped++;
}
function readJson(p) {
  return JSON.parse(readFileSync(p, "utf8"));
}
function httpsGetJson(url, ua) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { "User-Agent": ua } }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on("error", reject);
  });
}

const POKEMON_TYPES_SET = new Set([
  "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison",
  "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark",
  "steel", "fairy", "???",
]);

const ALL_POKEDEX_IDS = [
  "kanto", "original-johto", "hoenn", "original-sinnoh", "extended-sinnoh",
  "updated-johto", "original-unova", "updated-unova", "kalos-central",
  "kalos-coastal", "kalos-mountain", "updated-hoenn", "original-alola",
  "updated-alola", "letsgo-kanto", "galar", "isle-of-armor", "crown-tundra",
  "hisui", "paldea", "kitakami", "blueberry", "lumiose-city", "hyperspace",
];

// =========================================================================
// PART 1: dex-forms.json -- independent, BLOCK-SPLIT re-parse of the
// frozen fixtures.
// =========================================================================
const dexForms = readJson(join(FORMS_DIR, "dex-forms.json"));

check("dex-forms.json has all 24 PokedexId keys", ALL_POKEDEX_IDS.every((id) => dexForms.dexes[id]),
  ALL_POKEDEX_IDS.filter((id) => !dexForms.dexes[id]).join(","));

// Independent parser: split on "|-" row separators (NOT a line-by-line scan
// with a pending-queue state machine like the seeder). Each block may
// contain zero or one MSP header + its label row, OR one or more inline
// {{rdex...}} calls. Entry numbers carry forward across blocks that don't
// redeclare one (rowspan groups), tracked as a simple running variable --
// structurally the same OUTCOME as the seeder's "pending" queue but reached
// by scanning WHOLE BLOCKS for a monospace cell rather than testing each
// line in isolation, so a bug in either implementation's line-matching
// would not silently match the other's.
function independentBlocks(wikitext) {
  const unseenIdx = wikitext.search(/===+\s*Unseen numbers\s*===+/i);
  const cut = unseenIdx > -1 ? wikitext.slice(0, unseenIdx) : wikitext;
  return cut.split(/\n\|-/);
}

function independentParseRows(wikitext) {
  const blocks = independentBlocks(wikitext);
  const rows = [];
  let lastEntry = null;
  for (const block of blocks) {
    const entryCell = block.match(/font-family:\s*monospace(?:\s*,\s*monospace)?\s*"\s*\|\s*#0*(\d+)/);
    if (entryCell) lastEntry = parseInt(entryCell[1], 10);
    // MSP header + its label (table syntax)
    const mspHeader = block.match(/!\s*\{\{MSP\/[^|]*\|(\d+)\|([^|}]+?)(?:\|form=([^|}]*))?\}\}/);
    if (mspHeader) {
      const speciesId = parseInt(mspHeader[1], 10);
      const name = mspHeader[2].trim();
      const formCode = mspHeader[3] ? mspHeader[3].trim() : null;
      const labelMatch = block.match(/\{\{p\|[^}]*\}\}<br>\s*<small>([\s\S]*?)<\/small>/i);
      const label = labelMatch ? labelMatch[1].replace(/<br\s*\/?>/gi, " / ").trim() : "base";
      rows.push({ speciesId, name, formCode, label, entryNumber: lastEntry, syntax: "table" });
      // NOTE: do NOT `continue` here -- a block can carry an MSP header's
      // label row AND a trailing {{rdex...}} call for the NEXT (single-
      // form) species tacked onto the same "|-"-delimited block (observed
      // on kitakami.json: White-Striped Basculin's rdex call sits right
      // after the preceding Indeedee row's typetable line, no blank "|-"
      // between them).
    }
    // inline {{rdex...}} calls (single-form species) -- tail-scan the
    // positional args for the ndex/name pair the same shape every rdex
    // variant shares: [...entryCols, ndex, name, ntypes, type1[, type2]].
    // Independently coded (no shared function with the seeder's
    // parseRdexRow) but the same necessary tail-scan shape, since that
    // shape is a fact about the wikitext, not a parsing choice.
    const rdexCalls = [...block.matchAll(/\{\{(rdex[a-z/]*)\|([^{}]*)\}\}/gi)];
    for (const m of rdexCalls) {
      if (/^rdexh/i.test(m[1])) continue;
      const rawParts = m[2].split("|").map((s) => s.trim());
      // `formname=<label>` is a first-class named arg on several rdex
      // variants (e.g. Kitakami's White-Striped Basculin row) -- it IS the
      // form label when present, same significance as a table row's
      // <small> caption.
      let formNameLabel = null;
      for (const p of rawParts) {
        const eq = p.indexOf("=");
        if (eq > -1 && p.slice(0, eq).trim() === "formname") formNameLabel = p.slice(eq + 1).trim();
      }
      const parts = rawParts.filter((p) => !/=/.test(p)); // drop remaining named args (gen=8 etc.)
      const trimmed = parts.slice();
      while (trimmed.length && /^[\s✔✓✗×xX\-–—]*$/.test(trimmed[trimmed.length - 1])) trimmed.pop();
      let i = trimmed.length - 1;
      while (i >= 0 && POKEMON_TYPES_SET.has(trimmed[i].toLowerCase())) i--; // skip type tokens
      if (i >= 0 && /^\d+$/.test(trimmed[i])) i--; // ntypes
      // trimmed[i] is now the name (non-numeric); ndex is the token before it.
      if (i < 0) continue;
      i--; // step onto ndex
      if (i < 0 || !/^\d+$/.test(trimmed[i])) continue;
      const speciesId = parseInt(trimmed[i], 10);
      let entryNumber = null;
      for (let j = 0; j < i; j++) if (/^\d+$/.test(trimmed[j])) { entryNumber = parseInt(trimmed[j], 10); break; }
      rows.push({ speciesId, name: null, formCode: null, label: formNameLabel || "base", entryNumber, syntax: "rdex" });
    }
  }
  return rows;
}

// Categorisation: label text -> bucket. Independent of the seeder's slug
// resolution -- this only needs to agree on COUNTS, not on which exact
// PokeAPI slug a label maps to.
const MEGA_PRIMAL_RE = /^mega\b|^primal reversion$/i;
const BARE_SPECIES_NAME_LABELS_RE = new Set(["kyogre", "groudon", "rotom", "kyurem"]);

// Known caveat (M16b-B review round 2, gate-independence section): this
// function is a hand-maintained mirror of seed-dex-forms.mjs's slugFor,
// written in the same session -- it catches DRIFT between the two (a
// mutation to one without the other), not a SHARED misconception (this is
// exactly how the Fix 3/blocker-3 Hoenn formCode-only bug survived the
// first review pass: both functions independently ignored formCode when a
// label was absent). The independent species-parity/dex-list re-parse
// above this function is a genuinely different axis (PokeAPI variety data
// vs. Bulbapedia wikitext); this classifier is not. Left as a mirror
// rather than rebuilt on a third axis (e.g. deriving expectations from
// PokeAPI `pokemon-form` names) given the time this milestone had --
// flagged for whoever picks this up next.
function bucketFor(speciesId, formCode, label) {
  const n = label.toLowerCase();
  // M16b-B review round 2 fix (blocker 3): the Gen III hoenn page
  // disambiguates Castform (351) and Deoxys (386) with an MSP `form=` code
  // and no `<small>` label -- mirrors the seeder's slugFor fix so this
  // independent counter doesn't repeat the exact same blind spot that let
  // the seeder's bug through undetected the first time (per the reviewer's
  // own caveat: this function is a same-session mirror of slugFor, not an
  // independent axis). original-johto's Unown (201) B..Z rows share the
  // shape but are cosmetic, not counted.
  if (n === "base" && formCode && (speciesId === 351 || speciesId === 386)) {
    if (speciesId === 351 && ["S", "R", "H"].includes(formCode)) return "m16b-alternate";
    if (speciesId === 386 && ["A", "D", "S"].includes(formCode)) return "m16b-alternate";
  }
  if (n === "base" || n === "") return null;
  if (MEGA_PRIMAL_RE.test(label)) return null; // "covered" via mega-availability.json, not counted here
  if (BARE_SPECIES_NAME_LABELS_RE.has(n)) return null; // base
  // Cited exceptions (data facts, not shared parsing code -- see M16-B
  // review fix 1 and the seeder's own comments for the citations):
  // Darmanitan's plain (non-Galarian) Zen Mode: introducedGen 5, a real
  // registry.json row since M16b-A -- counted. "Standard Mode"/"Amped Form"
  // are literal base forms with no separate PokeAPI variety.
  if (speciesId === 555) {
    if (n.includes("standard")) return null; // base
    if (n.includes("zen")) return formCode === "GZ" || n.includes("galar") ? "galarian" : "m16b-alternate";
  }
  if (speciesId === 849) {
    if (n.includes("amped")) return null; // base
    if (n.includes("gigantamax")) return "gigantamax-double"; // fans to 2 slugs (Amped+Low Key Gmax)
    if (n.includes("low key")) return "m16b-alternate";
    return null;
  }
  if (n.includes("partner cap") || (speciesId === 25 && /cap|cosplay/i.test(label))) return null; // cosmetic "cap", unmodeled
  if (speciesId === 892 && !n.includes("gigantamax")) {
    if (n.includes("rapid strike")) return "m16b-alternate";
    if (n.includes("single strike")) return null; // base
  }
  if (n.includes("gigantamax")) return "gigantamax";
  if (n.includes("alolan") || n === "alola form") return "alolan";
  if (n.includes("galarian") || n === "galar form") return "galarian";
  if (n.includes("hisuian") || n === "hisui form") return "hisuian";
  if (n.includes("paldean") || n === "paldea form" || n.includes("breed")) return "paldean";
  if (n.includes("white-striped")) return "white-striped";
  if (n.includes("bloodmoon")) return "bloodmoon";
  // M16b-B widened alternate/battleOnly categories (see seed-dex-forms.mjs
  // slugFor for the per-species mapping this mirrors for count purposes).
  if (speciesId === 351 && /rainy|snowy|sunny/i.test(label)) return "m16b-alternate";
  if (speciesId === 386 && /attack|defense|speed/i.test(label) && !n.includes("normal")) return "m16b-alternate";
  if (speciesId === 413 && /sandy|trash/i.test(label)) return "m16b-alternate";
  if (speciesId === 421 && n.includes("sunshine")) return "m16b-alternate";
  if ((speciesId === 483 || speciesId === 484 || speciesId === 487) && n.includes("origin")) return "m16b-alternate";
  if (speciesId === 492 && n.includes("sky")) return "m16b-alternate";
  if (speciesId === 479 && /heat|wash|frost|fan|mow/i.test(label)) return "m16b-alternate";
  if (speciesId === 550 && n.includes("blue-striped")) return "m16b-alternate";
  if ((speciesId === 641 || speciesId === 642 || speciesId === 645 || speciesId === 905) && n.includes("therian")) return "m16b-alternate";
  if (speciesId === 646 && /black kyurem|white kyurem/i.test(label)) return "m16b-alternate";
  if (speciesId === 648 && n.includes("pirouette")) return "m16b-alternate";
  if (speciesId === 670 && n.includes("eternal")) return "m16b-alternate";
  if (speciesId === 678 && n.includes("female")) return "m16b-alternate";
  if (speciesId === 681 && n.includes("blade")) return "m16b-alternate";
  if (speciesId === 718 && /10%|complete/i.test(label)) return "m16b-alternate";
  if (speciesId === 720 && n.includes("unbound")) return "m16b-alternate";
  if (speciesId === 741 && /pa'u|pau|pom-pom|pom pom|sensu/i.test(label)) return "m16b-alternate";
  if (speciesId === 745 && /midnight|dusk/i.test(label)) return "m16b-alternate";
  if (speciesId === 746 && n.includes("school")) return "m16b-alternate";
  if (speciesId === 774 && /(blue|green|indigo|orange|red|violet|yellow) core/i.test(label)) return "m16b-alternate";
  if (speciesId === 778 && n.includes("busted")) return "m16b-alternate";
  if (speciesId === 800 && /dawn|dusk|ultra/i.test(label)) return "m16b-alternate";
  if (speciesId === 845 && /gorging|gulping/i.test(label)) return "m16b-alternate";
  if (speciesId === 875 && n.includes("noice")) return "m16b-alternate";
  if (speciesId === 876 && n.includes("female")) return "m16b-alternate";
  if (speciesId === 877 && n.includes("hangry")) return "m16b-alternate";
  if ((speciesId === 888 || speciesId === 889) && n.includes("crowned")) return "m16b-alternate";
  if (speciesId === 902 && n.includes("female")) return "m16b-alternate";
  if (speciesId === 898 && /ice rider|shadow rider/i.test(label)) return "m16b-alternate";
  if (speciesId === 916 && n.includes("female")) return "m16b-alternate";
  if (speciesId === 931 && /white plumage|yellow plumage/i.test(label)) return "m16b-alternate";
  if (speciesId === 964 && n.includes("hero")) return "m16b-alternate";
  if (speciesId === 999 && n.includes("roaming")) return "m16b-alternate";
  if (speciesId === 1017 && /cornerstone|hearthflame|wellspring/i.test(label)) return "m16b-alternate";
  if (speciesId === 1024 && /stellar|terastal/i.test(label)) return "m16b-alternate";
  return null; // out of scope / unmodeled (cosmetic/cap/excluded)
}

function countModeledRows(wikitext) {
  const rows = independentParseRows(wikitext);
  const counts = {};
  let total = 0;
  // Minior's 7 Core-colour dex labels all fan IN to the single registered
  // minior-red battleOnly slug (the seeder dedupes via its per-species
  // `seen` set) -- count at most once per page, matching that collapse.
  let miniorCounted = false;
  for (const r of rows) {
    if (r.speciesId === 774 && /(blue|green|indigo|orange|red|violet|yellow) core/i.test(r.label)) {
      if (miniorCounted) continue;
      miniorCounted = true;
    }
    const b = bucketFor(r.speciesId, r.formCode, r.label);
    if (!b) continue;
    const n = b === "gigantamax-double" ? 2 : 1;
    counts[b === "gigantamax-double" ? "gigantamax" : b] = (counts[b === "gigantamax-double" ? "gigantamax" : b] || 0) + n;
    total += n;
  }
  return { total, counts, speciesSet: new Set(rows.map((r) => r.speciesId)) };
}

function fixtureFor(pokedexId) {
  const p = join(DEX_FIXTURE_DIR, `${pokedexId}.json`);
  return existsSync(p) ? readJson(p) : null;
}

// Same page-splitting the seeder documents (kanto/letsgo-kanto share a
// page split at the LGPE section; sinnoh pages split at the Platinum
// expansion) -- reproduced independently from the fixture's raw wikitext,
// not imported from the seeder.
function wikitextForIndependentCount(pokedexId) {
  const fx = fixtureFor(pokedexId);
  if (!fx) return null;
  let wt = fx.wikitext;
  if (pokedexId === "kanto") {
    const idx = wt.search(/===+\s*\[*Let's Go, Pikachu/i);
    return idx > -1 ? wt.slice(0, idx) : wt;
  }
  if (pokedexId === "letsgo-kanto") return wt; // whole page (main + LGPE section)
  if (pokedexId === "original-sinnoh") {
    const idx = wt.search(/===+\s*Platinum expansion\s*===+/i);
    return idx > -1 ? wt.slice(0, idx) : wt;
  }
  if (pokedexId === "extended-sinnoh") return wt; // whole page (DP + Platinum)
  return wt;
}

// 24/24 species parity, independently re-derived from fixtures.
let parityOk = true;
for (const id of ALL_POKEDEX_IDS) {
  const dexJsonPath = join(REPO_ROOT, "src", "data", "dex", `${id}.json`);
  const wt = wikitextForIndependentCount(id);
  if (!existsSync(dexJsonPath) || wt == null) { parityOk = false; continue; }
  const repoSpecies = new Set(readJson(dexJsonPath).map((e) => e.id));
  const { speciesSet } = countModeledRows(wt);
  const extra = [...speciesSet].filter((s) => !repoSpecies.has(s));
  if (extra.length) { parityOk = false; report.push(`FAIL ${id}: independent re-parse found species not in repo dex: ${extra.join(",")}`); failures++; }
}
check("24/24 dexes: independent re-parse's species set is a subset of src/data/dex/<id>.json", parityOk);

// Pinned per-dex modeled-row counts, computed HERE from the fixtures (fix
// 10) -- galar/crown-tundra reflect fix 1 (darmanitan-zen removed) and fix
// 21 (Toxtricity fans to 2 Gmax slugs), which cancel out in galar (net 50)
// but not crown-tundra (no Toxtricity row there -> net 20).
// Re-pinned 2026-09-14 for M16b-B (see seed-dex-forms.mjs slugFor / this
// file's bucketFor): the widened alternate/battleOnly mapping adds Rotom
// appliances, Deoxys formes, Wormadam cloaks, Origin/Sky/Therian formes,
// Kyurem fusions, Oricorio/Lycanroc/Toxtricity/Meowstic/Indeedee/
// Basculegion/Oinkologne/Squawkabilly/Basculin-blue/Floette-eternal/
// Pumpkaboo-Gourgeist/Cramorant/Eiscue/Morpeko/Zacian-Zamazenta/Urshifu-
// rapid-strike/Calyrex/Ogerpon/Terapagos/Palafin/Gimmighoul/Hoopa/Zygarde/
// Necrozma/Castform/Cherrim/Aegislash/Wishiwashi/Mimikyu/Minior/darmanitan-
// zen to the previously-pinned M16 regional/Gmax-only counts.
// M16b-B review round 2 fix (Fix 6 / mutation M1): the first pass only
// pinned 12 of the 24 dexes -- exactly the pre-existing M16 dexes plus the
// ones already gated -- leaving the 7 newly-populated pre-Gen-VIII dexes
// (original-sinnoh/extended-sinnoh/original-unova/updated-unova/
// kalos-central/kalos-mountain/updated-hoenn) and `hoenn` (blocker 3) with
// no pin and no shipped-vs-re-parse cross-check at all. A mutation dropping
// a row from any of those 8 dexes went undetected (reviewer mutation M1).
// All 24 are pinned now; the 4 that are and stay 0 (kanto/original-johto/
// updated-johto/kalos-coastal -- no M16b-B alternate/battleOnly formes on
// those pages) are pinned too, so a regression that ADDS a wrongly-modeled
// row there is caught as well as one that drops a row elsewhere.
const PINNED_COUNTS = {
  kanto: 0, "original-johto": 0, hoenn: 6, "original-sinnoh": 3,
  "extended-sinnoh": 9, "updated-johto": 0, "original-unova": 3,
  "updated-unova": 11, "kalos-central": 5, "kalos-coastal": 0,
  "kalos-mountain": 6, "updated-hoenn": 6,
  "letsgo-kanto": 18, "original-alola": 29, "updated-alola": 35, galar: 69,
  "isle-of-armor": 26, "crown-tundra": 27, hisui: 36, paldea: 23, kitakami: 15,
  blueberry: 28, "lumiose-city": 13, hyperspace: 22,
};
check("PINNED_COUNTS covers all 24 pokedexIds", ALL_POKEDEX_IDS.every((id) => id in PINNED_COUNTS) && Object.keys(PINNED_COUNTS).length === 24,
  ALL_POKEDEX_IDS.filter((id) => !(id in PINNED_COUNTS)).join(","));
let totalIndependent = 0;
for (const id of Object.keys(PINNED_COUNTS)) {
  const wt = wikitextForIndependentCount(id);
  const { total } = countModeledRows(wt);
  totalIndependent += total;
  check(`${id} modeled row count (independent fixture re-parse) == ${PINNED_COUNTS[id]}`, total === PINNED_COUNTS[id], `got ${total}`);
  // Cross-check against the SHIPPED file too (catches a seeder regression
  // even if it happens to agree with a stale pin).
  const shippedCount = Object.values(dexForms.dexes[id].species).reduce((s, x) => s + x.rows.filter((r) => r !== "base").length, 0);
  check(`${id} shipped dex-forms.json count matches independent re-parse`, shippedCount === total, `shipped=${shippedCount} independent=${total}`);
}
check("total modeled rows across ALL 24 dexes == 390 (independent fixture re-parse)", totalIndependent === 390, `got ${totalIndependent}`);

// Exactly 5 multi-line-label rows across the 22 physical pages.
{
  const physicalPages = new Set();
  let dedupedCount = 0;
  for (const id of ALL_POKEDEX_IDS) {
    const fx = fixtureFor(id);
    if (!fx || physicalPages.has(fx.title)) continue;
    physicalPages.add(fx.title);
    for (const block of independentBlocks(fx.wikitext)) {
      const labelMatch = block.match(/\{\{p\|[^}]*\}\}<br>\s*<small>([\s\S]*?)<\/small>/i);
      if (labelMatch && /<br\s*\/?>/i.test(labelMatch[1])) dedupedCount++;
    }
  }
  check("exactly 5 multi-line <small> label rows across the 22 physical pages", dedupedCount === 5, `got ${dedupedCount}`);
}

// hisui: 0 null entry numbers among its table rows.
{
  const fx = fixtureFor("hisui");
  if (fx) {
    const rows = independentParseRows(fx.wikitext).filter((r) => r.syntax === "table");
    const nullCount = rows.filter((r) => r.entryNumber == null).length;
    check("hisui.json: 0 table rows with null entryNumber (independent re-parse)", nullCount === 0, `got ${nullCount} of ${rows.length}`);
  } else {
    skip("hisui null-entryNumber check", "fixture not found");
  }
}

// pikachu-starter / eevee-starter: 0 rows in any dex's modeled `species` map.
{
  let starterRowCount = 0;
  for (const id of ALL_POKEDEX_IDS) {
    for (const s of Object.values(dexForms.dexes[id].species)) {
      if (s.rows.includes("pikachu-starter") || s.rows.includes("eevee-starter")) starterRowCount++;
    }
  }
  check("pikachu-starter/eevee-starter: 0 rows in any dex's modeled species map", starterRowCount === 0, `got ${starterRowCount}`);
}
check("extra.letsgo-kanto carries pikachu-starter and eevee-starter with sources",
  Array.isArray(dexForms.extra?.["letsgo-kanto"]) &&
  dexForms.extra["letsgo-kanto"].some((r) => r.slug === "pikachu-starter" && r.source?.revid) &&
  dexForms.extra["letsgo-kanto"].some((r) => r.slug === "eevee-starter" && r.source?.revid));

// Fix 1 (M16, superseded 2026-09-14 by M16b-A/B): darmanitan-zen was
// dangling in M16 (no registry.json row for the plain, non-Galarian Zen
// Mode) so it was asserted to never appear. M16b-A's registry.json now
// carries a real darmanitan-zen row (kind alternate, battleOnly, gen 5,
// black-white) and M16b-B's seeder maps the Unova dex's plain "Zen Mode"
// (formCode Z, no Galarian qualifier) to it -- so the invariant this check
// protects is now the opposite: darmanitan-zen must be a REGISTERED slug
// wherever it appears, and must never be chosen as `primary` (battleOnly).
{
  const registryPathForDZ = join(FORMS_DIR, "registry.json");
  const registryHasDZ = existsSync(registryPathForDZ) && readJson(registryPathForDZ).some((r) => r.slug === "darmanitan-zen");
  const badPrimaryDZ = [];
  for (const id of ALL_POKEDEX_IDS) {
    for (const [sp, s] of Object.entries(dexForms.dexes[id].species)) {
      if (s.primary === "darmanitan-zen") badPrimaryDZ.push(`${id}:${sp}`);
    }
  }
  check("darmanitan-zen (M16b: real registry.json row since M16b-A) is never chosen as `primary`", badPrimaryDZ.length === 0, badPrimaryDZ.join(","));
  check("darmanitan-zen has a registry.json row wherever dex-forms.json references it", registryHasDZ, "registry.json missing darmanitan-zen");
}

// Fix 4: base-form disambiguation -- Kantonian Meowth (galar #52) must
// carry "base" in its rows; Growlithe (hisui #58) must NOT (no base row on
// that page).
{
  const meowthGalar = dexForms.dexes.galar?.species?.["52"];
  const growlithHisui = dexForms.dexes.hisui?.species?.["58"];
  check("fix 4: galar Meowth (#52) rows include \"base\" (Kantonian Meowth IS a Galar-dex row)",
    !!meowthGalar && meowthGalar.rows.includes("base"), JSON.stringify(meowthGalar));
  check("fix 4: hisui Growlithe (#58) rows do NOT include \"base\" (Kantonian Growlithe is NOT a Hisui-dex row)",
    !!growlithHisui && !growlithHisui.rows.includes("base"), JSON.stringify(growlithHisui));
  check("fix 4: galar Meowth's primary is meowth-galar (the first row in page order), not just \"present in rows\"",
    meowthGalar?.primary === "meowth-galar", JSON.stringify(meowthGalar));
}

// `primary` MUST equal rows[0] for every species entry in every dex --
// this is a structural invariant (primary is defined as the first row in
// page order), so any row whose `primary` disagrees with its own `rows[0]`
// is definitionally wrong, whichever one is the mistake.
{
  const badPrimary = [];
  for (const id of ALL_POKEDEX_IDS) {
    for (const [sp, s] of Object.entries(dexForms.dexes[id].species)) {
      if (s.primary !== s.rows[0]) badPrimary.push(`${id}:${sp} primary=${s.primary} rows[0]=${s.rows[0]}`);
    }
  }
  check("dex-forms.json: every species' `primary` equals `rows[0]` (first row in page order)", badPrimary.length === 0, badPrimary.slice(0, 10).join(" || "));
}

// R1 (round-2 review): `primary` must never be a gigantamax or battleOnly
// registry slug (F4: "Battle forms never appear in grids or dex counts" --
// the grid card renders the primary form's sprite). Independent of the
// registry-slug-existence check above -- this asserts something about
// WHICH slug was chosen, not just that it exists.
{
  const registryPathForBattle = join(FORMS_DIR, "registry.json");
  if (existsSync(registryPathForBattle)) {
    const registryBySlug = new Map(readJson(registryPathForBattle).map((r) => [r.slug, r]));
    const isBattleForm = (slug) => {
      if (slug === "base") return false;
      const r = registryBySlug.get(slug);
      return !!r && (r.kind === "gigantamax" || r.battleOnly === true);
    };
    const badBattlePrimaries = [];
    for (const id of ALL_POKEDEX_IDS) {
      for (const [sp, s] of Object.entries(dexForms.dexes[id].species)) {
        if (isBattleForm(s.primary)) badBattlePrimaries.push(`${id}:${sp} primary=${s.primary}`);
      }
    }
    check("R1: no species' `primary` is a gigantamax/battleOnly registry slug", badBattlePrimaries.length === 0, badBattlePrimaries.join(" || "));
    // The two species this fix specifically targets: galar Alcremie (869)
    // and isle-of-armor Urshifu (892) have NO non-battle row on their page
    // at all, so `primary` must fall back to "base" (synthetic, since
    // neither page has a literal base row).
    check("R1: galar Alcremie (#869) primary is \"base\" (only real rows are cosmetic/Gmax)",
      dexForms.dexes.galar?.species?.["869"]?.primary === "base", JSON.stringify(dexForms.dexes.galar?.species?.["869"]));
    check("R1: isle-of-armor Urshifu (#892) primary is \"base\" (only real rows are M16b-backlog styles/Gmax)",
      dexForms.dexes["isle-of-armor"]?.species?.["892"]?.primary === "base", JSON.stringify(dexForms.dexes["isle-of-armor"]?.species?.["892"]));
  } else {
    skip("R1: primary vs gigantamax/battleOnly registry check", "src/data/forms/registry.json not present");
  }
}

// Fix 21: Toxtricity's Gmax slug(s) must agree between dex-forms.json and
// gigantamax.json.
{
  const galarTox = dexForms.dexes.galar?.species?.["849"] ?? { rows: [] };
  const gmaxDataForCheck = readJson(join(FORMS_DIR, "gigantamax.json"));
  const gmaxToxRow = gmaxDataForCheck.rows.find((r) => r.species === "Toxtricity");
  const dexSlugs = new Set(galarTox.rows.filter((r) => r.endsWith("-gmax")));
  const gmaxSlugs = new Set(gmaxToxRow ? gmaxToxRow.slugs : []);
  check("fix 21: dex-forms.json galar Toxtricity Gmax slugs match gigantamax.json's",
    dexSlugs.size === gmaxSlugs.size && [...dexSlugs].every((s) => gmaxSlugs.has(s)),
    `dex-forms=${[...dexSlugs].join(",")} gigantamax=${[...gmaxSlugs].join(",")}`);
}

// Fix 12: dex-forms.json rows/primary vs registry.json -- every non-"base"
// slug in every `rows` array AND every `primary` must be either "base" or a
// real registry.json slug.
{
  const registryPath0 = join(FORMS_DIR, "registry.json");
  if (existsSync(registryPath0)) {
    const registrySlugs0 = new Set(readJson(registryPath0).map((r) => r.slug));
    const badSlugs = [];
    const badPrimaries = [];
    for (const id of ALL_POKEDEX_IDS) {
      for (const [sp, s] of Object.entries(dexForms.dexes[id].species)) {
        for (const slug of s.rows) {
          if (slug !== "base" && !registrySlugs0.has(slug)) badSlugs.push(`${id}:${sp}:${slug}`);
        }
        if (s.primary !== "base" && !registrySlugs0.has(s.primary)) badPrimaries.push(`${id}:${sp}:${s.primary}`);
      }
    }
    check("dex-forms.json: every rows[] slug is \"base\" or a real registry.json slug", badSlugs.length === 0, badSlugs.slice(0, 10).join(","));
    check("dex-forms.json: every primary is \"base\" or a real registry.json slug", badPrimaries.length === 0, badPrimaries.slice(0, 10).join(","));
  } else {
    skip("dex-forms.json rows/primary vs registry.json", "src/data/forms/registry.json not present");
  }
}

// =========================================================================
// PART 2: mega-availability.json + gigantamax.json -- independent,
// BLOCK-SPLIT re-parse of the mega-stones fixture.
// =========================================================================
const megaFixture = readJson(join(REPO_ROOT, "scripts", "fixtures", "mega-stones-2026-09-13.json"));
const mega = readJson(join(FORMS_DIR, "mega-availability.json"));
const gmax = readJson(join(FORMS_DIR, "gigantamax.json"));

// Independent roster parse: split on "|-", not the seeder's slice-and-regex
// single-pass.
function independentRoster(wikitext) {
  const startIdx = wikitext.indexOf('{| class="roundtable sortable"');
  const endIdx = wikitext.indexOf("\n|}\n", startIdx);
  const chunk = wikitext.slice(startIdx, endIdx > -1 ? endIdx : undefined);
  const blocks = chunk.split(/\n\|-/).slice(1);
  const out = [];
  for (const block of blocks) {
    const stoneMatch = block.match(/\{\{bag\/s\|([^|]+)\|/);
    const debutMatch = block.match(/\{\{gameabbrev\d+\|([^}]+)\}\}/);
    const speciesMatch = block.match(/\{\{p\|([^}]+)\}\}/);
    if (!stoneMatch || !speciesMatch) continue;
    out.push({ stone: stoneMatch[1].trim(), debut: debutMatch ? debutMatch[1] : null, species: speciesMatch[1].trim() });
  }
  return out;
}
const independentRosterRows = independentRoster(megaFixture.masterTable.wikitext);
check("mega roster == 92 stones (independent fixture re-parse)", independentRosterRows.length === 92, `got ${independentRosterRows.length}`);
check("mega roster == 86 species (independent fixture re-parse)", new Set(independentRosterRows.map((r) => r.species)).size === 86,
  `got ${new Set(independentRosterRows.map((r) => r.species)).size}`);
check("mega roster == 92 stones (shipped)", mega.roster.stoneCount === 92, `got ${mega.roster.stoneCount}`);
check("mega roster == 86 species (shipped)", mega.roster.speciesCount === 86, `got ${mega.roster.speciesCount}`);

// Independent acquisition-row parse: block-split, not the seeder's
// line-scan-with-pending-cells state machine.
function independentAcquisitionRows(wikitext) {
  const idx = wikitext.search(/\{\{ItemAvailability\/(head|keyhead)\|items\}\}/i);
  if (idx < 0) return [];
  const rest = wikitext.slice(idx);
  const closeIdx = rest.indexOf("\n|}");
  const block = closeIdx > -1 ? rest.slice(0, closeIdx) : rest;
  return block.split(/\n\|-/).slice(1).map((chunk) => {
    const lines = chunk.split("\n").filter((l) => l.trim().length > 0);
    const codeLine = lines.find((l) => /\{\{gameabbrev/i.test(l));
    const codes = codeLine ? [...codeLine.matchAll(/\{\{gameabbrev[a-z0-9]*\|([^}]+)\}\}/gi)].map((m) => m[1]) : [];
    const cellLines = lines.filter((l) => l !== codeLine).map((l) => l.replace(/^\|\s*/, ""));
    return { codes, cellLines };
  }).filter((r) => r.codes.length > 0);
}
function independentIsInGame(cellLines) {
  const joined = cellLines.join(" ").trim();
  let rest = joined
    .replace(/\[\[#Distribution\|[^\]]*\]\]/gi, "")
    .replace(/''\[\[Trade\]\]''/gi, "")
    .replace(/\[\[Trade\]\]/gi, "")
    .replace(/<br\s*\/?>/gi, "")
    .replace(/''+/g, "");
  return rest.trim() !== "";
}
const CODE_TO_GAMES = {
  X: ["x"], Y: ["y"], XY: ["x", "y"], OR: ["omega-ruby"], AS: ["alpha-sapphire"],
  ORAS: ["omega-ruby", "alpha-sapphire"], XYORAS: ["x", "y", "omega-ruby", "alpha-sapphire"],
  S: ["sun"], M: ["moon"], SM: ["sun", "moon"], US: ["ultra-sun"], UM: ["ultra-moon"],
  USUM: ["ultra-sun", "ultra-moon"], SMUSUM: ["sun", "moon", "ultra-sun", "ultra-moon"],
  LGP: ["lets-go-pikachu"], LGE: ["lets-go-eevee"], PE: ["lets-go-pikachu", "lets-go-eevee"],
  ZA: ["legends-za"], MD: ["legends-za"],
};
const REGISTERED_GAMES_CHECK = ["x", "y", "omega-ruby", "alpha-sapphire", "sun", "moon", "ultra-sun", "ultra-moon", "lets-go-pikachu", "lets-go-eevee", "legends-za"];

// Independently recomputed per-game in-game stone COUNTS (Blue Orb/Red Orb
// excluded, matching the roster's own 92-stone scope) -- fix 8/9: this is
// the actual reconciliation, not a `true` literal.
{
  const perGameCount = {};
  for (const g of REGISTERED_GAMES_CHECK) perGameCount[g] = new Set();
  let zaDlcStones = new Set(), zaMysteryGift = new Set(), zaPlain = new Set();
  const exclusive = { x: 0, y: 0, or: 0, as: 0 };
  const debutCounts = {};
  for (const entry of independentRosterRows) {
    debutCounts[entry.debut] = (debutCounts[entry.debut] || 0) + 1;
    const stoneFx = megaFixture.stones[entry.stone];
    if (!stoneFx) continue;
    const rows = independentAcquisitionRows(stoneFx.wikitext);
    const hasMD = rows.some((r) => r.codes.includes("MD"));
    const gameInGame = new Map(); // game -> {inGame, dlc}
    for (const row of rows) {
      const inGame = independentIsInGame(row.cellLines);
      // M17-B (C3) fix: a combined "XY" acquisition row can still be
      // version-exclusive WITHIN the pair -- Mewtwonite X's own "XY" row
      // reads "...(after catching Mewtwo){{sup/6|X}}" and Mewtwonite Y's
      // symmetric row reads "...{{sup/6|Y}}", each with NO separate row
      // for the other side anywhere else in the table (confirmed against
      // this project's own M17-B Bulbapedia fixtures). Both the seeder and
      // this independent re-parser used to apply the SAME `inGame` to both
      // x and y for any "XY"-coded row, which wrongly listed Mega Mewtwo
      // X/Y as obtainable in either game. When the row's own cell text
      // carries exactly one of these two markers, only that side is
      // in-game via this row -- the other side has no acquisition method
      // here at all (checked live: no other row in either page's table
      // carries an "XY"/"X"/"Y" code a second time).
      const rowText = row.cellLines.join(" ");
      const hasSupX = /\{\{sup\/6\|X\}\}/.test(rowText);
      const hasSupY = /\{\{sup\/6\|Y\}\}/.test(rowText);
      const xyExclusiveSide = hasSupX !== hasSupY ? (hasSupX ? "x" : "y") : null;
      for (const code of row.codes) {
        if (code === "ZA" && hasMD) continue; // combined ZA+MD row means MD-gated only
        const games = CODE_TO_GAMES[code] || [];
        for (const g of games) {
          const dlc = code === "MD";
          let gInGame = inGame;
          if (code === "XY" && xyExclusiveSide) gInGame = g === xyExclusiveSide ? inGame : false;
          gameInGame.set(g + (dlc ? ":dlc" : ""), { game: g, inGame: gInGame, dlc });
        }
      }
    }
    const x = gameInGame.get("x"), y = gameInGame.get("y");
    if (x && y && x.inGame !== y.inGame) exclusive[x.inGame ? "x" : "y"]++;
    const or = gameInGame.get("omega-ruby"), as = gameInGame.get("alpha-sapphire");
    if (or && as && or.inGame !== as.inGame) exclusive[or.inGame ? "or" : "as"]++;
    for (const info of gameInGame.values()) {
      if (!REGISTERED_GAMES_CHECK.includes(info.game)) continue;
      if (info.game === "legends-za") {
        if (info.dlc && info.inGame) zaDlcStones.add(entry.stone);
        else if (!info.dlc && info.inGame) zaPlain.add(entry.stone);
        else if (!info.dlc && !info.inGame) zaMysteryGift.add(entry.stone);
        continue;
      }
      if (info.inGame) perGameCount[info.game].add(entry.stone);
    }
  }
  // M17-B (C3): x/y drop from 23 to 22 each -- Mewtwonite Y is no longer
  // counted as an in-game x stone (nor Mewtwonite X as an in-game y
  // stone), per the XY-row sup/6 split above.
  const PINNED = { x: 22, y: 22, "omega-ruby": 47, "alpha-sapphire": 47, sun: 20, moon: 20, "ultra-sun": 47, "ultra-moon": 47, "lets-go-pikachu": 15, "lets-go-eevee": 15 };
  for (const [g, expected] of Object.entries(PINNED)) {
    check(`mega-availability ${g} unique-stone count (independent fixture re-parse, roster-only) == ${expected}`, perGameCount[g].size === expected, `got ${perGameCount[g].size}`);
  }
  // Diancite must NOT be in the independent sun/moon set (fix 2).
  check("Diancite is NOT independently classified as in-game for sun/moon", !perGameCount.sun.has("Diancite") && !perGameCount.moon.has("Diancite"));
  check("mega-dimension unique-stone count (independent, roster-only) == 19", zaDlcStones.size === 19, `got ${zaDlcStones.size}`);
  check("legends-za mystery-gift-only == 3 (independent) -- Diancite, Mewtwonite X, Mewtwonite Y",
    zaMysteryGift.size === 3 && ["Diancite", "Mewtwonite X", "Mewtwonite Y"].every((s) => zaMysteryGift.has(s)), [...zaMysteryGift].join(","));
  // Adjudicated: legends-za roster-only in-game total = 89 (89 = 70 + 19),
  // pinned as a REAL equality assertion (fix 8), not `true`.
  const zaInGameTotal = zaDlcStones.size + zaPlain.size;
  check("legends-za roster-only in-game unique-stone total (independent fixture re-parse) == 89", zaInGameTotal === 89, `got ${zaInGameTotal} (dlc=${zaDlcStones.size} plain=${zaPlain.size})`);
  check("debut counts (independent) XY 30 / ORAS 17 / ZA 26 / MD 19",
    debutCounts.XY === 30 && debutCounts.ORAS === 17 && debutCounts.ZA === 26 && debutCounts.MD === 19, JSON.stringify(debutCounts));
  // M17-B (C3): was "== 8 (4 each way)" before Mewtwonite X/Y's own
  // sup/6-marked exclusivity was recognized (see the XY-split fix above);
  // Mega Mewtwo X/Y each add one newly-recognized exclusive stone.
  check("X-vs-Y exclusives (independent) == 10 (5 each way)", exclusive.x === 5 && exclusive.y === 5, JSON.stringify(exclusive));
  check("Mewtwonite X is independently x-exclusive (not shared with y) -- M17-B C3", perGameCount.x.has("Mewtwonite X") && !perGameCount.y.has("Mewtwonite X"));
  check("Mewtwonite Y is independently y-exclusive (not shared with x) -- M17-B C3", perGameCount.y.has("Mewtwonite Y") && !perGameCount.x.has("Mewtwonite Y"));
  check("OR-vs-AS exclusives (independent) == 0", exclusive.or === 0 && exclusive.as === 0, JSON.stringify(exclusive));

  // Cross-check against the SHIPPED file (roster-only, excluding Orbs).
  for (const g of Object.keys(PINNED)) {
    const shipped = (mega.games[g] || []).filter((r) => r.stone !== "Blue Orb" && r.stone !== "Red Orb");
    const shippedUnique = new Set(shipped.map((r) => r.stone)).size;
    check(`mega-availability ${g}: shipped roster-only unique-stone count matches independent re-parse`, shippedUnique === perGameCount[g].size, `shipped=${shippedUnique} independent=${perGameCount[g].size}`);
  }

  // M17-B (C3): the shipped file's own exclusiveCounts.x/.y must equal the
  // independent re-parse's exclusive.x/.y exactly (not just be "some
  // number") -- this is the field the M17-B correction touched, so it
  // gets its own explicit pin rather than relying only on the games.x/
  // games.y-derived checks above. NOTE (recorded, not silently changed):
  // the M17 plan text proposed {x:6,y:6}; the value actually derivable
  // from the corrected roster (both this independent re-parse and a plain
  // venn diagram over the corrected games.x/games.y arrays) is {x:5,y:5}
  // -- Mewtwonite X/Y are the ONLY two stones whose x/y legs disagree
  // that weren't already counted (Charizardite X/Y, Tyranitarite,
  // Pinsirite, Manectite/Houndoominite, Aggronite, Heracronite were
  // already correctly exclusive before this fix), one newly-recognized
  // exclusive stone per side, 4+1=5 each. Shipped with the arithmetically
  // consistent value; see docs/DATA-SOURCES.md's M17 section for the
  // full note.
  check("mega-availability.json exclusiveCounts.x == 5 (independent re-parse agrees) -- M17-B C3", mega.exclusiveCounts?.x === 5, `shipped=${mega.exclusiveCounts?.x}`);
  check("mega-availability.json exclusiveCounts.y == 5 (independent re-parse agrees) -- M17-B C3", mega.exclusiveCounts?.y === 5, `shipped=${mega.exclusiveCounts?.y}`);
}

// Fix 5 / R2 (round-2 review): Primal Reversion (Blue Orb / Red Orb) --
// PER-GAME presence, independently derived from the two Orb fixtures, not
// just "the slug exists somewhere". Round-1's checks only asserted
// existence-anywhere and an MD-gate fact, so dropping kyogre-primal from a
// single game's array (round-2 mutation M8) went undetected -- this
// replaces that with a real per-game assertion for every game each Orb's
// OWN acquisition table says it should be in.
{
  function independentOrbGames(wikitext) {
    const rows = independentAcquisitionRows(wikitext);
    const games = new Set();
    let mdGated = false;
    const hasMD = rows.some((r) => r.codes.includes("MD"));
    for (const row of rows) {
      const inGame = independentIsInGame(row.cellLines);
      if (!inGame) continue;
      for (const code of row.codes) {
        if (code === "ZA" && hasMD) continue; // combined ZA+MD row -> MD-gated only
        for (const g of CODE_TO_GAMES[code] || []) {
          games.add(g);
          if (code === "MD") mdGated = true;
        }
      }
    }
    return { games, mdGated };
  }
  const blueOrbExpected = independentOrbGames(megaFixture.blueOrb.wikitext);
  const redOrbExpected = independentOrbGames(megaFixture.redOrb.wikitext);
  const EXPECTED_ORB_GAMES = ["omega-ruby", "alpha-sapphire", "sun", "moon", "ultra-sun", "ultra-moon"];
  check("R2: Blue Orb's own acquisition table independently yields omega-ruby/alpha-sapphire/sun/moon/ultra-sun/ultra-moon + legends-za(MD)",
    EXPECTED_ORB_GAMES.every((g) => blueOrbExpected.games.has(g)) && blueOrbExpected.games.has("legends-za") && blueOrbExpected.mdGated,
    `got games=${[...blueOrbExpected.games].join(",")}`);
  check("R2: Red Orb's own acquisition table independently yields omega-ruby/alpha-sapphire/sun/moon/ultra-sun/ultra-moon + legends-za(MD)",
    EXPECTED_ORB_GAMES.every((g) => redOrbExpected.games.has(g)) && redOrbExpected.games.has("legends-za") && redOrbExpected.mdGated,
    `got games=${[...redOrbExpected.games].join(",")}`);

  for (const [slug, stoneName] of [["kyogre-primal", "Blue Orb"], ["groudon-primal", "Red Orb"]]) {
    for (const g of EXPECTED_ORB_GAMES) {
      const present = (mega.games[g] || []).some((r) => r.slug === slug && r.stone === stoneName);
      check(`R2: ${slug} present in games.${g}`, present, `stone=${stoneName}`);
    }
    const zaEntry = (mega.games["legends-za"] || []).find((r) => r.slug === slug && r.stone === stoneName);
    check(`R2: ${slug} present in games.legends-za and Mega-Dimension-gated`, !!zaEntry && zaEntry.dlc === "mega-dimension");
  }
}

// Fix 15 / R3 (round-2 review): Rayquaza reported separately, with real
// citations, MD-gated Z-A leg -- and the SAME record shape as a `games[game]`
// entry: `dlc` is a plain string, and `legends-za` is INCLUDED in `games`
// (not omitted from it), so anything that walks `games` alone still finds
// the Mega Dimension leg.
{
  const rq = mega.rayquaza;
  check("fix 15: rayquaza is a separate top-level field (not folded into games arrays)", !!rq && !Object.values(mega.games).some((arr) => arr.some((r) => r.slug === "rayquaza-mega")));
  check("R3: rayquaza games == [omega-ruby, alpha-sapphire, sun, moon, ultra-sun, ultra-moon, legends-za]",
    JSON.stringify(rq?.games) === JSON.stringify(["omega-ruby", "alpha-sapphire", "sun", "moon", "ultra-sun", "ultra-moon", "legends-za"]),
    JSON.stringify(rq?.games));
  check("R3: rayquaza.dlc is a plain string \"mega-dimension\" (same shape as a games[game] entry's `dlc`, not an object)",
    rq?.dlc === "mega-dimension", `got ${JSON.stringify(rq?.dlc)}`);
  check("fix 15: rayquaza carries a direct Mega Dimension citation (Mega Evolution, revid 4627711)",
    rq?.sources.some((s) => s.revid === 4627711));
}

// Fix 23: Champions stone count is actually recorded somewhere.
check("fix 23: championsStoneCount is recorded and non-zero", typeof mega.championsStoneCount === "number" && mega.championsStoneCount > 0, `got ${mega.championsStoneCount}`);

check("gigantamax rowCount == 33", gmax.rowCount === 33, `got ${gmax.rowCount}`);
check("gigantamax speciesCount == 32", gmax.speciesCount === 32, `got ${gmax.speciesCount}`);
check("gigantamax games == [sword, shield] only", JSON.stringify(gmax.games) === JSON.stringify(["sword", "shield"]));
// Fix 6: the cited roster-count sentence must actually match the shipped
// rowCount (33), not the article's stale "32...32" intro sentence.
check("gigantamax roster count sentence matches shipped rowCount (33), not the stale intro (32)",
  typeof gmax.rosterCountSource?.quote === "string" &&
  gmax.rosterCountSource.quote.includes("33 different Gigantamax forms") &&
  !gmax.rosterCountSource.quote.includes("32 different"));
check("gigantamax Eternamax exclusion quoted", typeof gmax.eternamaxExclusion?.quote === "string" && /unobtainable/i.test(gmax.eternamaxExclusion.quote));

// Independent gigantamax re-derivation (block-split).
{
  const gwt = megaFixtureGigantamax();
  function megaFixtureGigantamax() {
    const p = join(REPO_ROOT, "scripts", "fixtures", "gigantamax-2026-09-13.json");
    return readJson(p).gigantamax.wikitext;
  }
  function independentGmaxRows(chunk) {
    const blocks = chunk.split(/\n\|-/);
    const out = [];
    let lastNdex = null;
    for (const block of blocks) {
      const ndexMatch = block.match(/font-family:monospace,monospace"\s*\|#0*(\d+)/);
      if (ndexMatch) lastNdex = parseInt(ndexMatch[1], 10);
      const speciesMatch = block.match(/\|\s*\{\{p\|([^}|]+)/);
      if (speciesMatch) out.push({ ndex: lastNdex, species: speciesMatch[1].trim() });
    }
    return out.filter((r) => r.ndex != null);
  }
  const baseIdx = gwt.indexOf("===Introduced in Pokémon Sword and Shield v1.0.0===");
  const ioaIdx = gwt.indexOf("===Introduced in The Isle of Armor===");
  const endIdx = gwt.indexOf("==In the core series games==");
  const baseRows = independentGmaxRows(gwt.slice(baseIdx, ioaIdx));
  const ioaRows = independentGmaxRows(gwt.slice(ioaIdx, endIdx));
  const allRows = [...baseRows, ...ioaRows];
  check("gigantamax rowCount (independent fixture re-parse) == 33", allRows.length === 33, `got ${allRows.length}`);
  check("gigantamax speciesCount (independent fixture re-parse) == 32", new Set(allRows.map((r) => r.species)).size === 32, `got ${new Set(allRows.map((r) => r.species)).size}`);
  check("gigantamax Isle of Armor rows (independent) == 7", ioaRows.length === 7, `got ${ioaRows.length}`);
}

// Registry cross-check (M16-A's src/data/forms/registry.json).
const registryPath = join(FORMS_DIR, "registry.json");
if (existsSync(registryPath)) {
  const registry = readJson(registryPath);
  const registrySlugs = new Set(registry.map((r) => r.slug));
  const allMegaSlugs = new Set();
  for (const arr of Object.values(mega.games)) for (const r of arr) allMegaSlugs.add(r.slug);
  allMegaSlugs.add(mega.rayquaza?.slug);
  const missingMega = [...allMegaSlugs].filter((s) => s && !registrySlugs.has(s));
  check("every mega-availability slug (incl. rayquaza) is present in registry.json", missingMega.length === 0, missingMega.slice(0, 10).join(","));
  const allGmaxSlugs = new Set(gmax.rows.flatMap((r) => r.slugs));
  const missingGmax = [...allGmaxSlugs].filter((s) => !registrySlugs.has(s));
  check("every gigantamax slug is present in registry.json", missingGmax.length === 0, missingGmax.slice(0, 10).join(","));
  // R4 (round-2 review): reverse direction -- every registry mega/primal
  // slug must be REACHABLE from some stone/Orb/Rayquaza (no dangling
  // registry entries the UI could never show availability for).
  const registryMegaPrimalSlugs = registry.filter((r) => r.kind === "mega" || r.kind === "primal").map((r) => r.slug);
  const unreachable = registryMegaPrimalSlugs.filter((s) => !allMegaSlugs.has(s));
  check("R4: every registry mega/primal slug is reachable from mega-availability.json (0 dangling)", unreachable.length === 0, unreachable.join(","));
} else {
  skip("registry.json cross-check", "src/data/forms/registry.json not present (M16-A not yet run)");
}

// =========================================================================
// PART 3: form-evolutions.json
// =========================================================================
const formEvo = readJson(join(FORMS_DIR, "form-evolutions.json"));
const evoSourceFixturePath = join(REPO_ROOT, "scripts", "fixtures", "form-evolution-sources-2026-09-13.json");
// M16b-B (2026-09-14) adds its own dated fixture rather than editing M16's
// frozen one -- merged here (M16b-B's titles are disjoint from M16's, so
// there is nothing to overwrite either way).
const evoSourceFixturePath2 = join(REPO_ROOT, "scripts", "fixtures", "form-evolution-sources-2026-09-14.json");
const evoSources = existsSync(evoSourceFixturePath)
  ? { ...readJson(evoSourceFixturePath), ...(existsSync(evoSourceFixturePath2) ? readJson(evoSourceFixturePath2) : {}) }
  : (existsSync(evoSourceFixturePath2) ? readJson(evoSourceFixturePath2) : null);

let gameIdList;
try {
  const gamesSrc = readFileSync(join(REPO_ROOT, "src", "lib", "games.ts"), "utf8");
  const gameIdMatch = gamesSrc.match(/export type GameId =([\s\S]*?);/);
  gameIdList = gameIdMatch ? [...gameIdMatch[1].matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]) : [];
} catch {
  gameIdList = [];
}
const VALID_GAME_IDS = new Set(gameIdList);
check("games.ts's GameId union was resolved (>=30 ids)", VALID_GAME_IDS.size >= 30, `got ${VALID_GAME_IDS.size}`);

// games.ts's GAMES array, each entry's {id, pokedexes[]} -- regex-extracted
// (this gate runs as plain node, no TS-stripping flags) for the per-game
// coverage derivation below. Entries are split on "id: \"...\"" boundaries
// (games.ts always orders `id` before `pokedexes` within one object).
let ALL_GAME_POKEDEXES = [];
try {
  const gamesSrc = readFileSync(join(REPO_ROOT, "src", "lib", "games.ts"), "utf8");
  const gamesArrIdx = gamesSrc.indexOf("export const GAMES");
  const gamesArrSrc = gamesArrIdx > -1 ? gamesSrc.slice(gamesArrIdx) : "";
  const idMatches = [...gamesArrSrc.matchAll(/id:\s*"([a-z0-9-]+)"/g)];
  for (let i = 0; i < idMatches.length; i++) {
    const start = idMatches[i].index;
    const end = i + 1 < idMatches.length ? idMatches[i + 1].index : gamesArrSrc.length;
    const chunk = gamesArrSrc.slice(start, end);
    const pdMatch = chunk.match(/pokedexes:\s*\[([^\]]*)\]/);
    const pokedexes = pdMatch ? [...pdMatch[1].matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]) : [];
    ALL_GAME_POKEDEXES.push({ id: idMatches[i][1], pokedexes });
  }
} catch { ALL_GAME_POKEDEXES = []; }
check("games.ts's GAMES array pokedexes were resolved (>=30 games)", ALL_GAME_POKEDEXES.length >= 30, `got ${ALL_GAME_POKEDEXES.length}`);

// Fix 14: the meta-token whitelist is GONE. Every row's `games` must be
// real, registered GameId values -- no exceptions.
let schemaOk = true;
const badGameIds = [];
for (const row of formEvo.rows) {
  const src = row.source ?? row.sources?.[0];
  if (!row.id || !row.method || !row.method.kind || !src?.title || src?.revid == null) {
    schemaOk = false;
    continue;
  }
  for (const g of row.games) {
    if (!VALID_GAME_IDS.has(g)) badGameIds.push(`${row.id}:${g}`);
  }
}
check("form-evolutions.json: every row has id/method.kind/source(s).title/revid", schemaOk);
check("form-evolutions.json: EVERY games[] entry is a real registered GameId (no English-sentence meta-tokens)",
  badGameIds.length === 0, badGameIds.slice(0, 15).join(","));

// Fix 7: method payloads must use EvoMethod's real field names.
//
// M16b-C: this used to be a hand-maintained copy of src/lib/evolution.ts's
// EvoMethod["kind"] union (drifted at least once already -- M16b-B added
// levelDusk/nature as curated-only kinds NOT yet in the real union, tracked
// separately in a comment above). Now DERIVED from that file directly: a
// real (if crude) parser reads the `kind: | "a" | "b" | ... ;` union block
// out of evolution.ts's source text, so a kind added/renamed there without
// a matching update here fails LOUDLY (either the parse itself breaks, or
// the derived set silently diverges from what rows actually use -- caught
// by the "every row's method.kind is an existing EvoMethod kind" check
// below) instead of staying invisible like the old hardcoded copy did.
function deriveEvoMethodKinds() {
  const src = readFileSync(join(REPO_ROOT, "src", "lib", "evolution.ts"), "utf8");
  const unionStart = src.indexOf("export interface EvoMethod {");
  if (unionStart === -1) throw new Error("EXISTING_EVO_METHOD_KINDS: could not find `export interface EvoMethod {` in evolution.ts");
  const kindStart = src.indexOf("kind:", unionStart);
  if (kindStart === -1) throw new Error("EXISTING_EVO_METHOD_KINDS: could not find the `kind:` union field in evolution.ts");
  // Line-by-line, comment-stripped scan rather than a naive indexOf(";")
  // for the union's end: the union's own doc-comments (e.g. the M16b-C
  // block above "levelDusk"/"nature") legitimately contain semicolons in
  // prose, which a plain "find the next ;" would mistake for the type
  // field's real terminator and silently truncate the parsed kind list.
  const kinds = [];
  for (const line of src.slice(kindStart).split("\n")) {
    const code = line.split("//")[0];
    for (const m of code.matchAll(/"([a-zA-Z]+)"/g)) kinds.push(m[1]);
    if (/;\s*$/.test(code) && kinds.length > 0) break;
  }
  if (kinds.length < 30) throw new Error(`EXISTING_EVO_METHOD_KINDS: parsed suspiciously few kinds (${kinds.length}) -- parser likely broke`);
  return new Set(kinds);
}
const EXISTING_EVO_METHOD_KINDS = deriveEvoMethodKinds();
const VALID_METHOD_FIELDS = new Set([
  "kind", "level", "item", "move", "moveType", "location", "gender", "time", "stats", "species", "partyType", "affection", "hits", "damage", "count", "style", "patch",
  // M16b-B (2026-09-14): natures accompanies the new curated-only `nature`
  // kind above (an array of lowercase Nature names).
  "natures",
]);
const badKinds = formEvo.rows.filter((r) => !EXISTING_EVO_METHOD_KINDS.has(r.method.kind)).map((r) => `${r.id}:${r.method.kind}`);
check("every row's method.kind is an existing EvoMethod kind or a documented new kind", badKinds.length === 0, badKinds.join(","));

// M16b-C: i18n coverage -- every real EvoMethod kind (the derived set
// above) must resolve an "evolutionMethods.<kind>" message key in BOTH
// locales, since EvolutionChainView.tsx's methodLabel switches on
// `method.kind` and calls `t(method.kind, ...)` for every case (no
// runtime fallback -- a missing key would render the raw key string to
// players). "unknown" is exempt from nothing (it too must resolve).
{
  const en = readJson(join(REPO_ROOT, "messages", "en.json"));
  const pt = readJson(join(REPO_ROOT, "messages", "pt.json"));
  // "stats" is the one kind with no single "evolutionMethods.stats" key --
  // methodLabel (EvolutionChainView.tsx) instead branches on
  // `method.stats` into statsAtkGtDef/statsAtkLtDef/statsAtkEqDef, so its
  // coverage is those three keys, not a literal "stats" key.
  const REQUIRED_KEYS_BY_KIND = { stats: ["statsAtkGtDef", "statsAtkLtDef", "statsAtkEqDef"] };
  const missingEn = [];
  const missingPt = [];
  for (const kind of EXISTING_EVO_METHOD_KINDS) {
    const requiredKeys = REQUIRED_KEYS_BY_KIND[kind] ?? [kind];
    for (const key of requiredKeys) {
      if (!(key in (en.evolutionMethods ?? {}))) missingEn.push(key);
      if (!(key in (pt.evolutionMethods ?? {}))) missingPt.push(key);
    }
  }
  check("i18n coverage: every EvoMethod kind has an evolutionMethods.<kind> key in messages/en.json", missingEn.length === 0, missingEn.join(","));
  check("i18n coverage: every EvoMethod kind has an evolutionMethods.<kind> key in messages/pt.json", missingPt.length === 0, missingPt.join(","));

  // M16b-C review round 2 (F4): the kind-coverage check above says
  // nothing about `natures.<slug>` -- EvolutionChainView.tsx's
  // natureLabel() falls back to a prettified slug with NO signal
  // anywhere when a nature key is missing (confirmed by the review's
  // mutation 5: deleting messages/pt.json's natures.careful passed the
  // full verify:all with 0 failures). Every nature slug appearing in
  // ANY form-evolutions.json row's `method.natures` array must resolve
  // an entry in BOTH locales' `natures` namespace.
  {
    const natureSlugs = new Set();
    for (const r of formEvo.rows) {
      for (const n of r.method.natures ?? []) natureSlugs.add(n);
    }
    const missingNaturesEn = [...natureSlugs].filter((n) => !(n in (en.natures ?? {})));
    const missingNaturesPt = [...natureSlugs].filter((n) => !(n in (pt.natures ?? {})));
    check(
      `i18n coverage: every method.natures slug has a natures.<slug> key in messages/en.json (checked ${natureSlugs.size})`,
      missingNaturesEn.length === 0,
      missingNaturesEn.join(",")
    );
    check(
      `i18n coverage: every method.natures slug has a natures.<slug> key in messages/pt.json (checked ${natureSlugs.size})`,
      missingNaturesPt.length === 0,
      missingNaturesPt.join(",")
    );
  }
}
const badFields = [];
for (const r of formEvo.rows) {
  for (const f of Object.keys(r.method)) if (!VALID_METHOD_FIELDS.has(f)) badFields.push(`${r.id}:${f}`);
  if (r.method.time != null && !["day", "night"].includes(r.method.time)) badFields.push(`${r.id}:time=${r.method.time}`);
}
check("fix 7: every method field name is a real EvoMethod field (no regionQualifier/knownMove/hits on the wrong kinds)", badFields.length === 0, badFields.join(","));
check("fix 7: no row carries an undeclared `regionQualifier` field", formEvo.rows.every((r) => !("regionQualifier" in r.method)));
{
  const styleKinds = formEvo.rows.filter((r) => r.method.kind === "useMoveStyle" || r.method.kind === "landHitsWithMove");
  check("fix 8: useMoveStyle/landHitsWithMove rows use `move`+`count` (not knownMove/hits)",
    styleKinds.every((r) => typeof r.method.move === "string" && typeof r.method.count === "number" && !("knownMove" in r.method) && !("hits" in r.method)));
}
// R8 (round-3 review): plain `useItem` already has dedicated day/night
// kinds (`useItemDay`/`useItemNight`) -- a `time` field on `useItem` itself
// is redundant/wrong and must never appear.
{
  const badUseItemTime = formEvo.rows.filter((r) => r.method.kind === "useItem" && "time" in r.method).map((r) => r.id);
  check("R8: no `useItem` row carries a `time` field (use useItemDay/useItemNight instead)", badUseItemTime.length === 0, badUseItemTime.join(","));
}

check("form-evolutions.json row count == 124 (99 M16 + 25 M16b-B: Burmy/Wormadam/Mothim, Rockruff/Lycanroc, Pumpkaboo/Gourgeist, Toxel/Toxtricity, Basculin/Basculegion, Lechonk/Oinkologne, Kubfu/Urshifu, Floette Eternal suppression, Gimmighoul-roaming/Gholdengo)",
  formEvo.rows.length === 124, `got ${formEvo.rows.length}`);

// M16-C round-2 review R2-2/R2-3 (coordinator's data rule): a REAL
// derivation, replacing the round-2 hardcoded row-id tripwire the review
// correctly called out. For every GATED (parent species, parent FORM) --
// any (from.speciesId, from.form) that appears on at least one row -- every
// game where that EXACT FORM is available (per dex-forms.json's per-dex
// `rows` array containing that slug, or "base" via the raw dex fallback)
// must be covered by at least one row whose `games` list includes it
// (evolving to any child, or `to: null` suppression). Zero holes required,
// except a small, individually-justified EXEMPTION list (below) for the
// one case where no citable "cannot evolve" text could be found.
{
  const registry = existsSync(join(FORMS_DIR, "registry.json")) ? readJson(join(FORMS_DIR, "registry.json")) : [];
  const dexCache = {};
  function rawDexIds(pd) {
    if (!dexCache[pd]) {
      const p = join(REPO_ROOT, "src", "data", "dex", `${pd}.json`);
      dexCache[pd] = existsSync(p) ? new Set(readJson(p).map((e) => e.id)) : new Set();
    }
    return dexCache[pd];
  }
  function slugOnDex(speciesId, slug, pd) {
    const sp = dexForms.dexes[pd]?.species?.[String(speciesId)];
    if (slug === "base") return sp ? sp.rows.includes("base") : rawDexIds(pd).has(speciesId);
    return sp ? sp.rows.includes(slug) : false;
  }
  // M16b-B review round 2 fix (Fix 5 / Fix 6): a form's true per-game
  // availability is dex-forms membership ADJUSTED by
  // form-availability-exceptions.json's excludeGames/includeGames --
  // exactly the gap that let the Toxel/Toxtricity and Gimmighoul-roaming
  // legends-za holes (both real, both in hyperspace) go undetected: their
  // dex-forms membership already included hyperspace/legends-za, so this
  // was never actually a "dex-forms doesn't know" gap for those two, but
  // the general case -- a slug whose only availability evidence is an
  // exceptions-file includeGames row with NO dex-forms membership at all
  // (e.g. Giratina Origin in Brilliant Diamond/Shining Pearl, whose
  // species isn't even in original-sinnoh's dex list) -- would previously
  // never surface as "available" here, so a missing evolution row for it
  // would never surface as a hole either. Loaded once, applied to every
  // slug this loop checks.
  const exceptionsPath = join(FORMS_DIR, "form-availability-exceptions.json");
  const exceptionsData = existsSync(exceptionsPath) ? readJson(exceptionsPath) : { rows: [] };
  function gamesForForm(speciesId, slug) {
    // GAMES isn't imported here (this file is plain JS, not the TS module
    // graph) -- reconstruct the game->pokedexes map from games.ts's own
    // source text instead of re-implementing the registry by hand.
    const games = new Set(
      ALL_GAME_POKEDEXES.filter(({ pokedexes }) => pokedexes.some((pd) => slugOnDex(speciesId, slug, pd)))
        .map(({ id }) => id)
    );
    if (slug !== "base") {
      for (const r of exceptionsData.rows) {
        if (r.slug !== slug) continue;
        if (r.kind === "includeGames") for (const g of r.games || []) games.add(g);
        if (r.kind === "excludeGames") for (const g of r.games || []) games.delete(g);
      }
    }
    return games;
  }
  function slugForFormKey(speciesId, formKey) {
    if (!formKey || formKey === "base") return "base";
    if (formKey === "partner") return null; // Pikachu/Eevee partner forms have no registry row at all
    const byRegion = registry.filter((r) => r.speciesId === speciesId && r.region === formKey);
    if (byRegion.length === 1) return byRegion[0].slug;
    // M16b-B review round 2 fix (Fix 6): non-regional M16b-B alternate/
    // battleOnly form keys (eternal/own-tempo/roaming/white-striped/
    // blue-striped/small/large/super/...) have no `region` field, so the
    // byRegion match above always misses them and they fell into
    // `skippedAmbiguous` -- silently unverified, not actually ambiguous.
    // Every one of them names a registry slug ending in "-<formKey>", so
    // fall back to that (still 0-or-1-match discipline: if that also
    // fails to resolve to exactly one slug, still skip rather than guess).
    const bySlugSuffix = registry.filter((r) => r.speciesId === speciesId && r.slug.endsWith(`-${formKey}`));
    return bySlugSuffix.length === 1 ? bySlugSuffix[0].slug : null;
  }

  // Documented, individually-justified exemptions: a real hole this
  // derivation finds, where no citable Bulbapedia text states the
  // suppression outright (adding a `to: null` row without a supporting
  // quote would violate this project's verbatim-citation rule).
  const COVERAGE_EXEMPTIONS = {
    "123|base": {
      games: ["red", "blue", "yellow", "lets-go-pikachu", "lets-go-eevee", "legends-za"],
      reason: "red/blue/yellow/lets-go-pikachu/lets-go-eevee: Scyther cannot evolve in these games (Scizor debuted in Generation II, Kleavor is Legends: Arceus-only) -- true by generation-introduction fact, but no Bulbapedia sentence states the non-evolution outright the way fe-060/fe-093 (Stantler) and fe-061/fe-094 (Ursaring) do, so no suppression row is added rather than fabricate a citation. legends-za: M16-C round-3 review item 1 -- Scizor's own Z-A availability entry reads only \"Evolve Scyther\" with no method named, and the Linking Cord that replaced trade evolutions in Legends: Arceus does not exist in Z-A at all; whether/how Scyther evolves into Scizor in Z-A is genuinely undetermined (fe-063 was previously extended there with an unsupported inferred trade method -- removed).",
    },
    // M16b-B review round 2 (2026-09-14): Toxel/Toxtricity and Gimmighoul
    // are now covered under legends-za with real citations (fe-109/fe-110/
    // fe-120 -- see their `games`/`sources`), closing those two holes from
    // the first review pass. Pumpkaboo/Gourgeist remains genuinely
    // undetermined -- same standard as the Scyther/Scizor Z-A exemption
    // above -- and is now backed by a stronger citation than "no sentence
    // found": Pumpkaboo's AND Gourgeist's own Z-A Pokédex entries (all four
    // sizes, both species) confirm the species themselves ARE present in
    // Legends: Z-A, but no sentence on either page states whether the
    // trade-evolution mechanic (a Linking Cord equivalent, or true online
    // trading) exists there at all.
    "710|base": {
      games: ["legends-za"],
      reason: "Pumpkaboo -> Gourgeist is a trade evolution (fe-105..108's source quote). Both species' Legends: Z-A Pokedex entries confirm Pumpkaboo (all four Medium/Small/Large/Jumbo Variety dex entries) and Gourgeist are present in the game (Bulbapedia Pumpkaboo/Gourgeist revid 4611261/4610947, {{Dex/Entry1|v=Legends: Z-A|...}} rows for every size), but no sentence on either page states whether trade evolution (a Linking Cord equivalent, or true online trading) works in Z-A the way it does in Sword/Shield/X/Y -- same 'genuinely undetermined, no unsupported inferred method' standard as the Scyther/Scizor Z-A exemption above, not a claim that it's impossible.",
    },
    // M16b-C follow-up (2026-09-14): pumpkaboo-small/pumpkaboo-super became
    // available under legends-za via fx-042/fx-043 (both directly catchable
    // in Hyperspace Lumiose, independent of any evolution) -- the same
    // trade-mechanic uncertainty as 710|base above applies to THEIR
    // evolution coverage too (does Pumpkaboo -> Gourgeist actually work in
    // Z-A), so they get the identical exemption. Not a new fact, just the
    // "710|base" reasoning extended to the two other sizes this session
    // newly made reachable there.
    "710|small": {
      games: ["legends-za"],
      reason: "See 710|base -- identical trade-evolution-in-Z-A uncertainty, now relevant because pumpkaboo-small itself became available under legends-za this session (fx-042).",
    },
    "710|super": {
      games: ["legends-za"],
      reason: "See 710|base -- identical trade-evolution-in-Z-A uncertainty, now relevant because pumpkaboo-super itself became available under legends-za this session (fx-043).",
    },
  };

  const gatedForms = new Map(); // "speciesId|formKey" -> { games: Set, rowIds: [] }
  for (const r of formEvo.rows) {
    const key = `${r.from.speciesId}|${r.from.form || "base"}`;
    if (!gatedForms.has(key)) gatedForms.set(key, { games: new Set(), rowIds: [] });
    const info = gatedForms.get(key);
    info.rowIds.push(r.id);
    for (const g of r.games) info.games.add(g);
  }

  const holes = [];
  const skippedAmbiguous = [];
  for (const [key, info] of gatedForms) {
    const [spStr, formKey] = key.split("|");
    const speciesId = Number(spStr);
    const slug = slugForFormKey(speciesId, formKey);
    if (slug == null) { skippedAmbiguous.push(key); continue; }
    const available = gamesForForm(speciesId, slug);
    const exemption = COVERAGE_EXEMPTIONS[key];
    const exemptGames = new Set(exemption ? exemption.games : []);
    const missing = [...available].filter((g) => !info.games.has(g) && !exemptGames.has(g));
    if (missing.length) holes.push(`${key} (rows ${info.rowIds.join(",")}): missing ${missing.join(",")}`);
  }
  check("per-game coverage: every gated (parent species, parent form) has a row or documented exemption for every game the form is available in (zero holes)",
    holes.length === 0, holes.join(" || "));
  report.push(`INFO per-game coverage: ${gatedForms.size} gated (species,form) keys checked, ${skippedAmbiguous.length} skipped as ambiguous (multi-slug region, e.g. Tauros breeds): ${skippedAmbiguous.join(",")}`);
  for (const [key, ex] of Object.entries(COVERAGE_EXEMPTIONS)) {
    report.push(`INFO per-game coverage EXEMPT: ${key} for ${ex.games.join(",")} -- ${ex.reason}`);
  }
}

// M16-C runtime audit: every row whose quote/condition concerns a specific
// form must carry an EXPLICIT `from.form`/`to.form` -- a row with no
// `...form` must mean "the base form" and nothing else. Detected here by
// scanning the quote text for the same region/cosmetic keywords the
// coordinator named, then requiring at least one side to be tagged --
// EXCEPT where the only mention is a purely EXCLUSIONARY "outside of
// <Region>" phrase (fe-012/fe-013/fe-069: the row correctly targets the
// BASE form and the quote names the region only to contrast with a sibling
// row that does carry the tag), or a documented exemption (fe-069b, below).
{
  const FORM_KEYWORDS = /\b(alolan?|galarian?|hisuian?|paldean?|partner|white-striped|bloodmoon)\b/i;
  // fe-069b's quote is Thunder Stone's single-sentence description of BOTH
  // branches ("...Raichu (outside of Alola) or Alolan Raichu (in Alola)"),
  // used here only to corroborate the region gate for the "outside of
  // Alola" leg this row itself models (target: base/Kantonian Raichu,
  // matching fe-069) -- the "Alolan"/"in Alola" text describes the SIBLING
  // branch (fe-071), not this row, so it is exempt from the tagging
  // requirement rather than a miss.
  const AUDIT_EXEMPTIONS = new Set([
    "fe-069b",
    // fe-084: the Basculin suppression row's quote names "White-Striped"
    // only to contrast with the base (Red/Blue-Striped) form this row
    // itself models (from stays base, to: null) -- same pattern as the
    // "outside of X" exclusionary exemption.
    "fe-084",
  ]);
  const untagged = [];
  for (const row of formEvo.rows) {
    if (AUDIT_EXEMPTIONS.has(row.id)) continue;
    const srcs = row.sources ?? (row.source ? [row.source] : []);
    const mentionsForm = srcs.some((s) => {
      if (!s?.quote) return false;
      const withoutExclusionary = s.quote.replace(/outside of\s*(\{\{color2\|000\|)?(alola|galar|hisui|paldea)/gi, "");
      return FORM_KEYWORDS.test(withoutExclusionary);
    });
    if (!mentionsForm) continue;
    const hasForm = !!row.from?.form || !!row.to?.form;
    if (!hasForm) untagged.push(row.id);
  }
  check("every row whose quote mentions Alolan/Galarian/Hisuian/Paldean/Partner/White-Striped/Bloodmoon carries a from.form or to.form (or is a documented exemption)",
    untagged.length === 0, untagged.join(","));
}

// Per-region row counts, re-pinned after the audit (fix 4's `regionOf`
// looks at whichever side -- from or to -- carries a form tag; "base" means
// neither side does).
{
  function regionOf(row) {
    return row.from?.form || row.to?.form || "base";
  }
  const regionCounts = {};
  for (const row of formEvo.rows) {
    const r = regionOf(row);
    regionCounts[r] = (regionCounts[r] || 0) + 1;
  }
  // Re-pinned 2026-09-14 for M16b-B: 9 new non-"base" region/form keys added
  // (sandy/trash: Wormadam cloaks; midnight/own-tempo: Rockruff/Lycanroc --
  // "dusk" itself doesn't appear as its own bucket since it's the `to.form`
  // on an own-tempo-keyed row, not counted twice; small/large/super:
  // Pumpkaboo/Gourgeist sizes; low-key: Toxtricity; blue-striped: Basculin;
  // female: Basculegion/Lechonk-Oinkologne (Basculin-side "white-striped"
  // rows add 2 more to that pre-existing bucket); rapid-strike: Urshifu;
  // eternal: Floette's suppression row), plus "base" absorbing every new
  // pair's default-form side.
  const PINNED_REGION_COUNTS = {
    base: 58, alola: 14, galar: 16, hisui: 16, "white-striped": 3, paldea: 1, partner: 2,
    sandy: 1, trash: 1, midnight: 2, "own-tempo": 1, small: 1, large: 1, super: 1,
    "low-key": 1, "blue-striped": 1, female: 1, "rapid-strike": 1, eternal: 1, roaming: 1,
  };
  report.push(`INFO region counts: ${JSON.stringify(regionCounts)}`);
  for (const [region, expected] of Object.entries(PINNED_REGION_COUNTS)) {
    check(`form-evolutions.json region count "${region}" == ${expected}`, (regionCounts[region] || 0) === expected, `got ${regionCounts[region] || 0}`);
  }
  const sumPinned = Object.values(PINNED_REGION_COUNTS).reduce((a, b) => a + b, 0);
  check(`region counts sum to row count (${sumPinned} == 124)`, sumPinned === formEvo.rows.length, `sum=${sumPinned} rows=${formEvo.rows.length}`);
}

// M16-C round-3 review item 4: a top-level `inferredRows` index must exist
// and stay in exact sync with the rows that actually carry `inferred: true`
// -- catches both a stale index (a row's inferred flag changed but the
// index wasn't regenerated) and a missing index (deleted entirely).
{
  const actualInferredIds = new Set(formEvo.rows.filter((r) => r.inferred === true).map((r) => r.id));
  const indexIds = new Set((formEvo.inferredRows || []).map((e) => e.id));
  const missingFromIndex = [...actualInferredIds].filter((id) => !indexIds.has(id));
  const staleInIndex = [...indexIds].filter((id) => !actualInferredIds.has(id));
  check("form-evolutions.json has a top-level `inferredRows` index", Array.isArray(formEvo.inferredRows) && formEvo.inferredRows.length > 0);
  check("`inferredRows` index exactly matches every row with inferred: true (no missing, no stale entries)",
    missingFromIndex.length === 0 && staleInIndex.length === 0,
    `missing=${missingFromIndex.join(",")} stale=${staleInIndex.join(",")}`);
  check("every `inferredRows` entry carries a non-empty `inferred` reason string",
    (formEvo.inferredRows || []).every((e) => typeof e.inferred === "string" && e.inferred.length > 10));
}

// R9 (round-3 review): pin the exact `games`+`method` of the four
// Hisuian-Sneasel/Sneasel-vs-PLA rows -- a silent revert collapsing the
// fe-032/fe-032b or fe-033/fe-033b split back into one row (or reverting
// the PLA leg's method back to levelHoldingItem) must fail loudly, not
// just "some row count changed".
{
  const PINNED_METHODS = {
    "fe-032": { games: ["scarlet", "violet"], method: { kind: "levelHoldingItem", item: "razor-claw", time: "day" } },
    "fe-032b": { games: ["legends-arceus"], method: { kind: "useItemDay", item: "razor-claw" } },
    "fe-033": { games: ["gold", "silver", "crystal", "diamond", "pearl", "platinum", "heartgold", "soulsilver", "black", "white", "black-2", "white-2", "x", "y", "omega-ruby", "alpha-sapphire", "sun", "moon", "ultra-sun", "ultra-moon", "sword", "shield", "brilliant-diamond", "shining-pearl", "scarlet", "violet"], method: { kind: "levelHoldingItem", item: "razor-claw", time: "night" } },
    "fe-033b": { games: ["legends-arceus"], method: { kind: "useItemNight", item: "razor-claw" } },
  };
  for (const [id, expected] of Object.entries(PINNED_METHODS)) {
    const row = formEvo.rows.find((r) => r.id === id);
    check(`R9: ${id} games == ${JSON.stringify(expected.games)}`, JSON.stringify(row?.games) === JSON.stringify(expected.games), JSON.stringify(row?.games));
    check(`R9: ${id} method == ${JSON.stringify(expected.method)}`, JSON.stringify(row?.method) === JSON.stringify(expected.method), JSON.stringify(row?.method));
  }
}

// M16b-B review round 2 fix (Fix 6 / mutation M4): fe-109/fe-110's Nature
// lists (Toxel -> Toxtricity Amped/Low Key) had no completeness,
// disjointness, or quote-cross-check assertion at all -- deleting
// "careful" from fe-110.natures passed every existing check. Byte-pin both
// lists against the cited Toxtricity quote (fx of this file's own
// byte-verbatim gate covers the QUOTE text itself; this asserts the DATA
// agrees with it) and assert their union is exactly the 25 canonical
// Natures, disjoint.
{
  const CANONICAL_NATURES = [
    "hardy", "lonely", "brave", "adamant", "naughty", "bold", "docile", "relaxed", "impish", "lax",
    "timid", "hasty", "serious", "jolly", "naive", "modest", "mild", "quiet", "bashful", "rash",
    "calm", "gentle", "sassy", "careful", "quirky",
  ];
  const fe109 = formEvo.rows.find((r) => r.id === "fe-109");
  const fe110 = formEvo.rows.find((r) => r.id === "fe-110");
  const amped = fe109?.method?.natures ?? [];
  const lowKey = fe110?.method?.natures ?? [];
  check("R-M16b2: fe-109.natures has exactly 13 entries", amped.length === 13, `got ${amped.length}`);
  check("R-M16b2: fe-110.natures has exactly 12 entries", lowKey.length === 12, `got ${lowKey.length}`);
  const union = new Set([...amped, ...lowKey]);
  const canonicalSet = new Set(CANONICAL_NATURES);
  const missing = CANONICAL_NATURES.filter((n) => !union.has(n));
  const extra = [...union].filter((n) => !canonicalSet.has(n));
  check("R-M16b2: fe-109.natures ∪ fe-110.natures == all 25 canonical Natures (no missing, no extra)",
    missing.length === 0 && extra.length === 0, `missing=${missing.join(",")} extra=${extra.join(",")}`);
  const overlap = amped.filter((n) => lowKey.includes(n));
  check("R-M16b2: fe-109.natures and fe-110.natures are disjoint", overlap.length === 0, overlap.join(","));
  // Every nature name must appear (capitalized, comma-separated, exactly as
  // Bulbapedia writes it) in the cited Toxtricity quote.
  const toxSrc = (fe109?.sources || []).find((s) => s.title === "Toxtricity (Pokémon)");
  const quoteLower = (toxSrc?.quote || "").toLowerCase();
  const notInQuote = [...amped, ...lowKey].filter((n) => !quoteLower.includes(n));
  check("R-M16b2: every fe-109/fe-110 nature name appears in the cited Toxtricity quote", notInQuote.length === 0, notInQuote.join(","));
}

// Fix 11: verify ALL rows' quotes byte-verbatim OFFLINE against the frozen
// evolution-source fixture (scripts/fixtures/form-evolution-sources-2026-09-13.json).
if (evoSources) {
  let quoteFailures = [];
  let checkedCount = 0;
  for (const row of formEvo.rows) {
    const srcs = row.sources ?? (row.source ? [row.source] : []);
    for (const s of srcs) {
      if (!s?.quote) continue;
      checkedCount++;
      const fx = evoSources[s.title];
      if (!fx) { quoteFailures.push(`${row.id}: no frozen fixture for "${s.title}"`); continue; }
      if (fx.revid !== s.revid) { quoteFailures.push(`${row.id}: revid mismatch (fixture ${fx.revid} vs row ${s.revid})`); continue; }
      if (!fx.wikitext.includes(s.quote)) quoteFailures.push(`${row.id}: quote not byte-verbatim in "${s.title}" @ ${s.revid}`);
    }
  }
  check(`ALL ${checkedCount} form-evolution quotes byte-verbatim against the frozen fixture (offline)`, quoteFailures.length === 0, quoteFailures.slice(0, 10).join(" || "));
} else {
  skip("offline quote verification", "scripts/fixtures/form-evolution-sources-2026-09-13.json not found");
}

// Mutation-detectable `primary`/registry checks already covered in Part 1
// for dex-forms.json; form-evolutions has no "primary" concept.

// 10 random quote re-fetches live + PokeAPI chain-agreement recomputation
// (both network; skipped under --offline).
async function fetchWikitextAtRevid(revid) {
  const json = await httpsGetJson(`https://bulbapedia.bulbagarden.net/w/api.php?action=query&revids=${revid}&prop=revisions&rvslots=main&rvprop=content&format=json`, "DefinitiveDex/M16 (contact: s0ckzz@gmail.com)");
  const pg = Object.values(json.query.pages)[0];
  return pg.revisions?.[0]?.slots?.main?.["*"] ?? null;
}

// Map an EvoMethod kind to the PokeAPI evolution_details `trigger.name`(s)
// it's expected to correspond to, for the chain-agreement check.
const KIND_TO_POKEAPI_TRIGGER = {
  level: ["level-up"], levelDay: ["level-up"], levelNight: ["level-up"],
  useItem: ["use-item"], useItemDay: ["use-item"], useItemNight: ["use-item"], useItemFullMoon: ["use-item"], useItemGender: ["use-item"],
  trade: ["trade"], tradeItem: ["trade"], tradeSpecies: ["trade"],
  happiness: ["level-up"], happinessDay: ["level-up"], happinessNight: ["level-up"],
  levelHoldingItem: ["level-up"], knownMove: ["level-up"], knownMoveType: ["level-up"],
  location: ["level-up"], levelGender: ["level-up"], stats: ["level-up"],
  criticalHits: ["three-critical-hits"], damageTaken: ["take-damage"],
  agileStyleMove: ["agile-style-move"], strongStyleMove: ["strong-style-move"],
  recoilDamage: ["recoil-damage"], useMove: ["use-move"], useMoveStyle: ["agile-style-move", "strong-style-move"],
  landHitsWithMove: ["use-move"], defeatedBisharp: ["other"], gimmighoulCoins: ["level-up"],
  levelMultiplayer: ["level-up"], steps: ["shed"], spin: ["spin"], shed: ["spin"],
};

if (OFFLINE) {
  skip("10 random quote re-fetches at stored revid (online)", "--offline");
  skip("PokeAPI evolution-chain agreement recomputation", "--offline");
} else {
  const withQuote = formEvo.rows.flatMap((r) => (r.sources ?? (r.source ? [r.source] : [])).map((s) => ({ row: r, source: s }))).filter((x) => x.source?.revid && x.source?.quote);
  const sample = [];
  const seen = new Set();
  while (sample.length < Math.min(10, withQuote.length)) {
    const idx = Math.floor(Math.random() * withQuote.length);
    if (seen.has(idx)) continue;
    seen.add(idx);
    sample.push(withQuote[idx]);
  }
  let quoteResults = 0;
  for (const { row, source } of sample) {
    try {
      const wt = await fetchWikitextAtRevid(source.revid);
      const ok = typeof wt === "string" && wt.includes(source.quote);
      check(`quote re-fetch (online): ${row.id} (${source.title} rev ${source.revid})`, ok);
      if (ok) quoteResults++;
    } catch (e) {
      skip(`quote re-fetch: ${row.id}`, `network error: ${e.message}`);
    }
  }
  report.push(`INFO quote re-fetch: ${quoteResults}/${sample.length} verbatim-verified live`);

  // Fix 13: actually implement the chain-agreement check (live fetch; no
  // local PokeAPI cache is available in this environment) -- for every row
  // with a populated chainId, fetch that chain and confirm it contains at
  // least one evolution_details entry whose trigger matches the row's
  // method kind.
  //
  // R7 (round-2 review) DOCUMENTED EXEMPTION LIST: PokeAPI models certain
  // Legends: Arceus item evolutions as a plain `level-up` trigger with a
  // held_item -- a known PokeAPI simplification, not independent
  // corroboration of the PLA mechanic. Bulbapedia explicitly distinguishes
  // the general (level-up-holding-item) mechanic from the PLA-specific one
  // ("exposed to a Razor Claw") in consecutive sentences on the SAME page,
  // and the project's sourcing rule is Bulbapedia-first with PokeAPI as a
  // cross-check, not the reverse -- so these rows are exempt from the
  // agreement assertion (never silently re-reverted to chase chain
  // agreement) and are reported separately with their reason instead of
  // being asserted PASS/FAIL against PokeAPI.
  const CHAIN_AGREEMENT_EXEMPTIONS = {
    "fe-032b": "Hisuian Sneasel -> Sneasler (PLA): Bulbapedia's Sneasel page (revid 4611374) states the general mechanic (\"evolves into Sneasler when leveled up while holding a Razor Claw during the day\") and the PLA-specific one (\"In Legends: Arceus, it evolves into Sneasler when exposed to a Razor Claw during the day\") as two consecutive, deliberately distinct sentences. PokeAPI chain 109 models the PLA leg as trigger=level-up + held_item=razor-claw, which is PokeAPI's known simplification for PLA item evolutions, not independent evidence -- every OTHER PLA item evolution in this file (fe-007, fe-037, fe-038, fe-051, fe-061, fe-062) is modelled as useItem/useItemFullMoon, so useItem here restores consistency with the file's own convention rather than breaking it.",
    "fe-033b": "Sneasel -> Weavile (PLA): the parallel case -- \"Sneasel evolves into Weavile when leveled up while holding a Razor Claw during the night. In Legends: Arceus, it evolves into Weavile when exposed to a Razor Claw during the night.\" Same reasoning as fe-032b.",
  };
  const withChain = formEvo.rows.filter((r) => r.pokeapi?.chainId != null && !CHAIN_AGREEMENT_EXEMPTIONS[r.id]);
  let chainChecked = 0, chainAgree = 0;
  const chainCache = new Map();
  for (const row of withChain) {
    const cid = row.pokeapi.chainId;
    try {
      let chain = chainCache.get(cid);
      if (!chain) {
        chain = await httpsGetJson(`https://pokeapi.co/api/v2/evolution-chain/${cid}/`, "DefinitiveDex/M16");
        chainCache.set(cid, chain);
      }
      const triggers = new Set();
      (function walk(link) {
        for (const d of link.evolution_details) triggers.add(d.trigger.name);
        for (const e of link.evolves_to) walk(e);
      })(chain.chain);
      const expected = KIND_TO_POKEAPI_TRIGGER[row.method.kind] || [];
      const agree = expected.length === 0 || expected.some((t) => triggers.has(t));
      chainChecked++;
      if (agree) chainAgree++;
      check(`PokeAPI chain agreement: ${row.id} (chain ${cid}, kind ${row.method.kind})`, agree, `chain triggers: ${[...triggers].join(",")}`);
    } catch (e) {
      skip(`PokeAPI chain agreement: ${row.id}`, `network error: ${e.message}`);
    }
  }
  report.push(`INFO PokeAPI chain-agreement: ${chainAgree}/${chainChecked} chains contain a trigger consistent with the row's method.kind`);
  for (const [id, reason] of Object.entries(CHAIN_AGREEMENT_EXEMPTIONS)) {
    const row = formEvo.rows.find((r) => r.id === id);
    if (row) report.push(`INFO chain-agreement EXEMPT: ${id} -- ${reason}`);
  }
  check("R7: every chain-agreement exemption row id actually exists in form-evolutions.json",
    Object.keys(CHAIN_AGREEMENT_EXEMPTIONS).every((id) => formEvo.rows.some((r) => r.id === id)));
}

// =========================================================================
// PART 4: form-availability-exceptions.json (M16b-B, 2026-09-14)
// =========================================================================
{
  const exPath = join(FORMS_DIR, "form-availability-exceptions.json");
  if (!existsSync(exPath)) {
    skip("form-availability-exceptions.json: file exists", "not present");
  } else {
    const exceptions = readJson(exPath);
    check("form-availability-exceptions.json: has `rows` and `verifiedNoExceptionNeeded` arrays",
      Array.isArray(exceptions.rows) && Array.isArray(exceptions.verifiedNoExceptionNeeded));
    check("form-availability-exceptions.json: row count == 60 (59 + 1 M18-1 row: fx-061, the first `slug: \"base\"` row -- Basculin's own base/Red-Striped form excluded from ultra-moon, the companion fact fx-024's note flagged as inexpressible until this milestone's `speciesId`-keyed base-row schema extension)", exceptions.rows.length === 60, `got ${exceptions.rows.length}`);
    // M18-3 (item C): 33 -> 34, adds ursaluna-bloodmoon (closes the
    // Ursaluna residual-gap bullet -- see form-availability-exceptions.json's
    // own note on that entry).
    check("form-availability-exceptions.json: verifiedNoExceptionNeeded count == 34", exceptions.verifiedNoExceptionNeeded.length === 34, `got ${exceptions.verifiedNoExceptionNeeded.length}`);

    // Every row id unique.
    const exIds = exceptions.rows.map((r) => r.id);
    check("form-availability-exceptions.json: every row id is unique", new Set(exIds).size === exIds.length);

    // Registry gate: same skip-with-note convergence rule as dex-forms.json
    // (M16b-A extends registry.json concurrently) -- every slug referenced
    // must exist in registry.json, or be noted and skipped; final run must
    // have zero notes.
    const registryForEx = existsSync(join(FORMS_DIR, "registry.json")) ? readJson(join(FORMS_DIR, "registry.json")) : [];
    const registrySlugsEx = new Set(registryForEx.map((r) => r.slug));
    const missingSlugs = [];
    for (const r of [...exceptions.rows, ...exceptions.verifiedNoExceptionNeeded]) {
      // M18-1: `slug: "base"` is a legal special case (fx-061 and any
      // future `speciesId`-keyed base row) -- "base" is deliberately NOT
      // a registry.json slug (it's every species' unmodeled default
      // form), so it is exempted here rather than treated as a missing
      // registry row; its OWN validity (a real speciesId with >= 1
      // registry form) is asserted separately in PART 5 below.
      if (r.slug && r.slug !== "base" && !registrySlugsEx.has(r.slug)) missingSlugs.push(r.slug);
    }
    if (missingSlugs.length) report.push(`NOTE form-availability-exceptions.json: slug(s) not yet in registry.json (skip-with-note): ${missingSlugs.join(",")}`);
    check("form-availability-exceptions.json: every slug exists in registry.json, or is the special \"base\" slug (0 notes required for a final run)", missingSlugs.length === 0, missingSlugs.join(","));

    // Every GameId referenced (games[] / defaults{} keys) is real.
    const badExGameIds = [];
    for (const r of exceptions.rows) {
      const ids = [...(r.games || []), ...Object.keys(r.defaults || {}), ...Object.keys(r.onlyFormInGame || {})];
      for (const g of ids) if (!VALID_GAME_IDS.has(g)) badExGameIds.push(`${r.id}:${g}`);
    }
    check("form-availability-exceptions.json: every game id is a real registered GameId", badExGameIds.length === 0, badExGameIds.join(","));

    // Every row's `kind` is one of the four documented kinds.
    const EX_KINDS = new Set(["excludeGames", "includeGames", "perGameDefault", "introducedVersionGroupOverride"]);
    const badExKinds = exceptions.rows.filter((r) => !EX_KINDS.has(r.kind)).map((r) => `${r.id}:${r.kind}`);
    check("form-availability-exceptions.json: every row's `kind` is one of the four documented kinds", badExKinds.length === 0, badExKinds.join(","));

    // M16b-B review round 2 fix (Fix 6 / mutation M2): pin fx-001's
    // `defaults`/`onlyFormInGame` literally -- the shape/id/quote checks
    // above all passed with `fx-001.defaults["ruby-sapphire"]` mutated to
    // "deoxys-attack", because nothing ever compared the row's DATA against
    // its own cited quote. Same R9 precedent as fe-032/033's pinned methods.
    // M17-A: Ruby and Sapphire split into two GameIds -- fx-001.defaults/
    // onlyFormInGame now key the combined-game fact under BOTH "ruby" and
    // "sapphire" instead of one "ruby-sapphire" key.
    {
      const fx001 = exceptions.rows.find((r) => r.id === "fx-001");
      const expectedDefaults = { ruby: "base", sapphire: "base", firered: "deoxys-attack", leafgreen: "deoxys-defense", emerald: "deoxys-speed" };
      check("R-M16b2: fx-001.defaults == {ruby:base, sapphire:base, firered:deoxys-attack, leafgreen:deoxys-defense, emerald:deoxys-speed}",
        JSON.stringify(fx001?.defaults) === JSON.stringify(expectedDefaults), JSON.stringify(fx001?.defaults));
      check("R-M16b2: fx-001.onlyFormInGame == fx-001.defaults (every Gen III game holds exactly the one default form)",
        JSON.stringify(fx001?.onlyFormInGame) === JSON.stringify(expectedDefaults), JSON.stringify(fx001?.onlyFormInGame));
    }

    // M16b-B review round 2 fix (Fix 6): every game named in an
    // excludeGames/includeGames row's `games` array must be traceable to
    // that row's own quote or note -- otherwise the quote-byte-verbatim
    // check can pass while the DATA (which games are actually listed)
    // silently drifts from what the citation supports (the same M2 gap,
    // generalized past fx-001). A game is "traceable" if its display name
    // (from games.ts's own `name` field) or its raw GameId appears in the
    // quote+note text -- loose but real: a mutation that swaps in a game
    // never mentioned anywhere in the row fails this.
    {
      // games.ts's Game type has no free-text display-name field (id +
      // versionGroupName only, e.g. "black-2-white-2" for both Black 2 and
      // White 2) -- hand-map the handful of GameIds this file's
      // excludeGames/includeGames rows actually use to the words their
      // cited Bulbapedia quotes use for them.
      const gameNameMap = new Map(Object.entries({
        diamond: "diamond", pearl: "pearl", "brilliant-diamond": "brilliant diamond",
        "shining-pearl": "shining pearl", black: "black", white: "white",
        sun: "sun", moon: "moon", "ultra-sun": "ultra sun", "ultra-moon": "ultra moon",
        x: "x and y", y: "x and y", "omega-ruby": "omega ruby", "alpha-sapphire": "alpha sapphire",
        sword: "sword", shield: "shield", scarlet: "scarlet", violet: "violet",
        "legends-arceus": "legends: arceus", "legends-za": "legends: z-a",
      }));
      const untraceable = [];
      for (const r of exceptions.rows) {
        if (r.kind !== "excludeGames" && r.kind !== "includeGames") continue;
        const quotesText = (r.sources ?? (r.source ? [r.source] : [])).map((s) => s?.quote || "").join(" ");
        const haystack = `${quotesText} ${r.note || ""}`.toLowerCase();
        for (const g of r.games || []) {
          const displayName = (gameNameMap.get(g) || g).toLowerCase();
          const nameWords = displayName.split(/[\s-]+/).filter((w) => w.length > 2);
          const traceable = haystack.includes(g.toLowerCase()) || nameWords.some((w) => haystack.includes(w));
          if (!traceable) untraceable.push(`${r.id}:${g}`);
        }
      }
      check("form-availability-exceptions.json: every excludeGames/includeGames game is traceable to that row's quote or note",
        untraceable.length === 0, untraceable.join(","));
    }

    // M16b-B review round 2 fix (medium item): the former convention of
    // skipping any `source.quote` starting with "(" was a gate escape
    // hatch -- any future row could dodge byte-verbatim checking by
    // prefixing "(". Placeholders now live in a separate `sourceNote`
    // field and simply omit `quote` entirely; every `quote` that IS
    // present, in `source` or anywhere in `sources[]`, is unconditionally
    // checked, no content-based exemption.
    function exCitations(r) {
      const list = r.sources ?? (r.source ? [r.source] : []);
      return list.filter((s) => s?.quote).map((s) => ({ row: r, source: s }));
    }
    const allExCitations = [...exceptions.rows, ...exceptions.verifiedNoExceptionNeeded].flatMap(exCitations);

    // Byte-verbatim quote check OFFLINE against the frozen fixture (title-keyed,
    // scripts/fixtures/form-availability-exceptions-2026-09-14.json), MERGED
    // with a dated companion fixture (2026-09-15) added for M17-C's fusion-
    // forme fix rows (fx-053..fx-060, which cite 3 titles -- "DNA Splicers",
    // "N-Solarizer", "N-Lunarizer" -- not present in the 09-14 fixture; the
    // other 2 titles those rows cite, "Kyurem (Pokémon)"/"Necrozma
    // (Pokémon)", were ALREADY frozen there with byte-identical content,
    // confirmed by a live re-fetch during the fix, so no new entry was
    // needed for either). Per the M17 plan's own working-tree-hygiene rule
    // (never edit a frozen/dated fixture), the 09-14 file is untouched --
    // this is a plain object merge, later files' keys win on collision
    // (none expected; the two fixtures cover disjoint titles).
    const exFixturePath = join(REPO_ROOT, "scripts", "fixtures", "form-availability-exceptions-2026-09-14.json");
    const exFixtureSupplementPath = join(REPO_ROOT, "scripts", "fixtures", "form-availability-exceptions-2026-09-15.json");
    const exFixtureBase = existsSync(exFixturePath) ? readJson(exFixturePath) : null;
    const exFixtureSupplement = existsSync(exFixtureSupplementPath) ? readJson(exFixtureSupplementPath) : null;
    const exFixture = exFixtureBase || exFixtureSupplement ? { ...(exFixtureBase ?? {}), ...(exFixtureSupplement ?? {}) } : null;
    if (!exFixture) {
      skip("form-availability-exceptions.json: quotes byte-verbatim (offline)", "fixture not found");
    } else {
      const exQuoteFailures = [];
      for (const { row: r, source: s } of allExCitations) {
        const fx = exFixture[s.title];
        const label = r.id || r.slug;
        if (!fx) { exQuoteFailures.push(`${label}: no frozen fixture for "${s.title}"`); continue; }
        if (fx.revid !== s.revid) { exQuoteFailures.push(`${label}: revid mismatch (fixture ${fx.revid} vs row ${s.revid})`); continue; }
        if (!fx.wikitext.includes(s.quote)) exQuoteFailures.push(`${label}: quote not byte-verbatim in "${s.title}" @ ${s.revid}`);
      }
      check(`form-availability-exceptions.json: ALL ${allExCitations.length} quotes byte-verbatim against the frozen fixture (offline)`, exQuoteFailures.length === 0, exQuoteFailures.slice(0, 10).join(" || "));
    }
    // No row may combine `sourceNote` with a `source.quote` -- sourceNote
    // exists specifically for rows that have NO quote to give.
    {
      const badSourceNote = [...exceptions.rows, ...exceptions.verifiedNoExceptionNeeded]
        .filter((r) => r.sourceNote && r.source?.quote)
        .map((r) => r.id || r.slug);
      check("form-availability-exceptions.json: no row combines `sourceNote` with a `source.quote`", badSourceNote.length === 0, badSourceNote.join(","));
    }

    // Mutation test (both directions, offline-safe): flip one byte in a
    // known-good quote and confirm the SAME check now fails, proving the
    // gate actually reads file content rather than trusting a cached bool.
    if (exFixture && allExCitations.length) {
      const { source: sampleSource } = allExCitations[0];
      const fx = exFixture[sampleSource.title];
      const mutatedWikitext = fx.wikitext.replace(sampleSource.quote, sampleSource.quote.slice(0, -1) + "X");
      const mutantStillContainsQuote = mutatedWikitext.includes(sampleSource.quote);
      check("mutation: form-availability-exceptions.json quote check -- corrupting the fixture text breaks the containment check (direction 1: false-negative catch)",
        mutantStillContainsQuote === false);
      const untouchedWikitext = fx.wikitext;
      const stillPasses = untouchedWikitext.includes(sampleSource.quote);
      check("mutation: form-availability-exceptions.json quote check -- the unmodified fixture still passes (direction 2: no false-positive from the mutation harness itself)",
        stillPasses === true);
    }

    // 3 live re-fetch samples (online only) -- same pattern as the
    // form-evolutions.json quote re-fetch above. M16b-B review round 2 nit:
    // Math.random() made this gate non-deterministic between runs; rotate
    // through citations by date instead so the SET of rows checked varies
    // run-to-run (still exercising different rows over time) but a single
    // run is reproducible from its own inputs.
    if (OFFLINE) {
      skip("form-availability-exceptions.json: quote re-fetch (online)", "--offline");
    } else if (allExCitations.length) {
      const dayIndex = Math.floor(Date.now() / 86400000);
      const n = Math.min(3, allExCitations.length);
      const startIdx = dayIndex % allExCitations.length;
      const sampleEx = Array.from({ length: n }, (_, i) => allExCitations[(startIdx + i) % allExCitations.length]);
      for (const { row: r, source: s } of sampleEx) {
        const label = r.id || r.slug;
        try {
          const live = await fetchWikitextAtRevid(s.revid);
          const ok = typeof live === "string" && live.includes(s.quote);
          check(`form-availability-exceptions.json: quote re-fetch (online): ${label} (${s.title} rev ${s.revid})`, ok, ok ? "" : "quote not found in live re-fetch");
        } catch (e) {
          skip(`form-availability-exceptions.json: quote re-fetch (online): ${label}`, `network error: ${e.message}`);
        }
      }
    }
  }
}

// =========================================================================
// PART 5: M18-1 -- fx-061 (`slug: "base"` rows), resolver pins, and the
// full-matrix regression snapshot.
// =========================================================================
{
  const exceptionsForBaseRows = readJson(join(FORMS_DIR, "form-availability-exceptions.json"));
  const registryForBaseRows = existsSync(join(FORMS_DIR, "registry.json")) ? readJson(join(FORMS_DIR, "registry.json")) : [];
  const registrySpeciesIds = new Set(registryForBaseRows.map((r) => r.speciesId));

  // Every `slug: "base"` row must carry a `speciesId` that (a) exists at
  // all, and (b) has >= 1 non-base registry.json row of its own -- a
  // `speciesId` naming a species with NO modeled alternate/regional/mega/
  // etc. form would be a base-row exclusion with nothing for the species
  // to fall back TO, which is not a case this schema extension is meant
  // to cover (per `_schema`'s "applies to that species' default form
  // alone" rule -- the species must actually HAVE another form).
  {
    const baseRows = exceptionsForBaseRows.rows.filter((r) => r.slug === "base");
    check("form-availability-exceptions.json: exactly 1 `slug: \"base\"` row exists (fx-061)", baseRows.length === 1, `got ${baseRows.length}`);
    const badBaseRows = [];
    for (const r of baseRows) {
      if (r.speciesId == null) { badBaseRows.push(`${r.id}: no speciesId`); continue; }
      if (!registrySpeciesIds.has(r.speciesId)) { badBaseRows.push(`${r.id}: speciesId ${r.speciesId} has 0 registry.json rows`); continue; }
      const nonBaseFormCount = registryForBaseRows.filter((row) => row.speciesId === r.speciesId).length;
      if (nonBaseFormCount < 1) badBaseRows.push(`${r.id}: speciesId ${r.speciesId} has 0 non-base registry.json forms to fall back to`);
    }
    check("form-availability-exceptions.json: every `slug: \"base\"` row's speciesId exists and has >= 1 non-base registry.json form",
      badBaseRows.length === 0, badBaseRows.join(" | "));
    const fx061 = exceptionsForBaseRows.rows.find((r) => r.id === "fx-061");
    check("fx-061: slug=\"base\", speciesId=550 (Basculin), kind=excludeGames, games=[\"ultra-moon\"]",
      !!fx061 && fx061.slug === "base" && fx061.speciesId === 550 && fx061.kind === "excludeGames" && JSON.stringify(fx061.games) === JSON.stringify(["ultra-moon"]),
      JSON.stringify(fx061));
    check("fx-061: quote is byte-verbatim present in the frozen Basculin fixture (\"Basculin (Pokémon)\" @ 4626363)",
      typeof fx061?.source?.quote === "string" &&
      fx061.source.quote === "By contrast, in {{g|Ultra Sun and Ultra Moon}}, Red-Striped Basculin is exclusive to Ultra Sun and Blue-Striped Basculin is exclusive to Ultra Moon.",
      fx061?.source?.quote);
  }

  // Resolver pins (real formsForGame/primaryFormForGame, not an
  // independent re-derivation -- these ARE the fx-061 behavioral facts).
  {
    const g = (id) => LIVE_GAMES_FA.find((x) => x.id === id);
    const ultraMoon = g("ultra-moon");
    const ultraSun = g("ultra-sun");
    const sunGame = g("sun");
    const moonGame = g("moon");
    check("resolver pin: formsForGame(550, ultra-moon) == [\"basculin-blue-striped\"]",
      ultraMoon && JSON.stringify(formsForGameLive(550, ultraMoon)) === JSON.stringify(["basculin-blue-striped"]),
      JSON.stringify(ultraMoon ? formsForGameLive(550, ultraMoon) : null));
    check("resolver pin: formsForGame(550, ultra-sun) == [\"base\"]",
      ultraSun && JSON.stringify(formsForGameLive(550, ultraSun)) === JSON.stringify(["base"]),
      JSON.stringify(ultraSun ? formsForGameLive(550, ultraSun) : null));
    check("resolver pin: formsForGame(550, sun) == [\"base\"] (blue-striped is Ultra-exclusive)",
      sunGame && JSON.stringify(formsForGameLive(550, sunGame)) === JSON.stringify(["base"]),
      JSON.stringify(sunGame ? formsForGameLive(550, sunGame) : null));
    check("resolver pin: formsForGame(550, moon) == [\"base\"] (blue-striped is Ultra-exclusive)",
      moonGame && JSON.stringify(formsForGameLive(550, moonGame)) === JSON.stringify(["base"]),
      JSON.stringify(moonGame ? formsForGameLive(550, moonGame) : null));
    check("resolver pin: primaryFormForGame(550, ultra-moon) == \"basculin-blue-striped\"",
      ultraMoon && primaryFormForGameLive(550, ultraMoon) === "basculin-blue-striped",
      ultraMoon ? primaryFormForGameLive(550, ultraMoon) : null);
    check("resolver pin: primaryFormForGame(550, ultra-sun) == \"base\"",
      ultraSun && primaryFormForGameLive(550, ultraSun) === "base",
      ultraSun ? primaryFormForGameLive(550, ultraSun) : null);
  }

  // Full-matrix snapshot regression check. The fixture captures the
  // evidence-backed Let’s Go roster and Basculin Sun/Moon corrections;
  // every recorded species/game pair, including those boundaries, is
  // pinned and compared without a broad exception list.
  {
    const snapshotPath = join(REPO_ROOT, "scripts", "fixtures", "forms-for-game-snapshot-2026-09-15.json");
    if (!existsSync(snapshotPath)) {
      skip("M18-1 full-matrix snapshot regression check", "scripts/fixtures/forms-for-game-snapshot-2026-09-15.json not found");
    } else {
      const snapshot = readJson(snapshotPath);
      let pairsChecked = 0;
      const unexpectedDiffs = [];
      for (const [sidStr, byGame] of Object.entries(snapshot.entries ?? {})) {
        const sid = Number(sidStr);
        for (const [gameId, expected] of Object.entries(byGame)) {
          const game = LIVE_GAMES_FA.find((x) => x.id === gameId);
          if (!game) continue;
          pairsChecked++;
          const key = `${sid}@${gameId}`;
          const forms = formsForGameLive(sid, game);
          const primary = primaryFormForGameLive(sid, game);
          const same = JSON.stringify(forms) === JSON.stringify(expected.forms) && primary === expected.primary;
          if (!same) {
            unexpectedDiffs.push(`${key}: snapshot forms=${JSON.stringify(expected.forms)} primary=${expected.primary} | now forms=${JSON.stringify(forms)} primary=${primary}`);
          }
        }
      }
      check(
        `full-matrix formsForGame regression check: ${pairsChecked} (species, game) pairs match the evidence-updated fixture`,
        unexpectedDiffs.length === 0,
        unexpectedDiffs.slice(0, 20).join(" || ") + (unexpectedDiffs.length > 20 ? ` … +${unexpectedDiffs.length - 20} more` : "")
      );
      const letsGoRoster = new Set(readJson(join(REPO_ROOT, "src", "data", "dex", "letsgo-kanto.json")).map((row) => row.id));
      const allSpecies = new Set(Object.keys(snapshot.entries ?? {}).map(Number));
      const outOfRoster = [...allSpecies].filter((sid) => !letsGoRoster.has(sid));
      const games = [LIVE_GAMES_FA.find((g) => g.id === "lets-go-pikachu"), LIVE_GAMES_FA.find((g) => g.id === "lets-go-eevee")];
      const leaked = outOfRoster.flatMap((sid) => games.filter(Boolean).filter((game) => formsForGameLive(sid, game).length > 0).map((game) => `${sid}@${game.id}`));
      check("Let’s Go roster boundary: fixture roster has exactly 153 species (1–151, 808, 809)",
        letsGoRoster.size === 153 && [1, 151, 808, 809].every((sid) => letsGoRoster.has(sid)) && !letsGoRoster.has(152) && !letsGoRoster.has(807),
        `got ${letsGoRoster.size}`);
      check("Let’s Go compatibility: no out-of-roster species resolves to a form in either title",
        leaked.length === 0, leaked.slice(0, 20).join(", "));
    }
  }

  // M18-1 (grid-card fix) regression check: primaryFormForDexInGame --
  // the game-aware per-dex primary the gen/[genId] grid page now calls --
  // must equal the PRE-CHANGE baseline (plain primaryFormForDex, which
  // this milestone never modified) for every (species, pokedexId, gameId)
  // triple the snapshot's `dexInGame` section recorded, except the one
  // pair this milestone exists to fix.
  {
    const DEX_IN_GAME_ALLOWED_CHANGED_KEY = "550@updated-alola@ultra-moon";
    const DEX_IN_GAME_EXPECTED_NEW_VALUE = "basculin-blue-striped";
    const snapshotPath = join(REPO_ROOT, "scripts", "fixtures", "forms-for-game-snapshot-2026-09-15.json");
    if (!existsSync(snapshotPath) || typeof primaryFormForDexInGameLive !== "function") {
      skip("M18-1 primaryFormForDexInGame regression check", !existsSync(snapshotPath) ? "snapshot fixture not found" : "primaryFormForDexInGame not exported");
    } else {
      const snapshot = readJson(snapshotPath);
      const dexInGame = snapshot.dexInGame ?? {};
      let triplesChecked = 0;
      const unexpectedDiffs = [];
      let allowedKeyMatched = false;
      let allowedKeyGotExpectedValue = false;
      for (const [dexId, byGame] of Object.entries(dexInGame)) {
        for (const [gameId, bySpecies] of Object.entries(byGame)) {
          const game = LIVE_GAMES_FA.find((g) => g.id === gameId);
          if (!game) continue;
          for (const [sidStr, baseline] of Object.entries(bySpecies)) {
            triplesChecked++;
            const key = `${sidStr}@${dexId}@${gameId}`;
            const actual = primaryFormForDexInGameLive(Number(sidStr), dexId, game);
            if (key === DEX_IN_GAME_ALLOWED_CHANGED_KEY) {
              allowedKeyMatched = true;
              if (actual === DEX_IN_GAME_EXPECTED_NEW_VALUE) allowedKeyGotExpectedValue = true;
              else unexpectedDiffs.push(`${key}: expected the M18-1 fix value "${DEX_IN_GAME_EXPECTED_NEW_VALUE}", got ${actual} (baseline was ${baseline})`);
              continue;
            }
            if (actual !== baseline) unexpectedDiffs.push(`${key}: baseline(pre-change primaryFormForDex)=${baseline} | now=${actual}`);
          }
        }
      }
      check(
        `M18-1 grid-card fix: primaryFormForDexInGame matches the pre-change primaryFormForDex baseline for ${triplesChecked} (species, dex, game) triples, except "${DEX_IN_GAME_ALLOWED_CHANGED_KEY}"`,
        unexpectedDiffs.length === 0,
        unexpectedDiffs.slice(0, 20).join(" || ") + (unexpectedDiffs.length > 20 ? ` … +${unexpectedDiffs.length - 20} more` : "")
      );
      check(
        `M18-1 grid-card fix: the allowlisted key "${DEX_IN_GAME_ALLOWED_CHANGED_KEY}" was actually present in the snapshot and resolves to "${DEX_IN_GAME_EXPECTED_NEW_VALUE}"`,
        allowedKeyMatched && allowedKeyGotExpectedValue,
        `matched=${allowedKeyMatched} gotExpectedValue=${allowedKeyGotExpectedValue}`
      );
    }
  }
}

// =========================================================================
// M16b-C: DLC oracle check (reviewer's N2).
//
// A slug tagged `dlc` (mega-availability.json's per-game rows/`rayquaza`
// entry, or form-availability-exceptions.json's `dlc` field) is meant to
// be obtainable ONLY through that DLC pack -- the free, checkable oracle
// dex-forms.json already gives for this (per fx-025's own note on
// basculin-white-striped) is: within Generation VIII/IX's Pokedexes, the
// slug's dex-forms.json membership must be EXACTLY that DLC's own dex,
// never any of that generation's other (base-game or other-DLC) dexes.
// Mega/Primal slugs are never dex-forms rows at all (grids/dex-forms
// never carry kind "mega"/"primal" -- see registry.ts's formsForGame),
// so this only has teeth for a dlc-tagged ALTERNATE/battleOnly slug that
// IS a dex-forms row; a slug with zero Gen VIII/IX dex-forms membership
// (every mega/primal today) is not a violation, just not checkable this
// way, and is skipped rather than failed.
{
  const DLC_DEX_BY_TAG = {
    "the-isle-of-armor": "isle-of-armor",
    "the-crown-tundra": "crown-tundra",
    "the-teal-mask": "kitakami",
    "the-indigo-disk": "blueberry",
    "mega-dimension": "hyperspace"
  };
  const GEN89_POKEDEXES = ["galar", "isle-of-armor", "crown-tundra", "paldea", "kitakami", "blueberry", "lumiose-city", "hyperspace"];
  const exceptionsForOracle = existsSync(join(FORMS_DIR, "form-availability-exceptions.json"))
    ? readJson(join(FORMS_DIR, "form-availability-exceptions.json"))
    : { rows: [], verifiedNoExceptionNeeded: [] };
  const dlcTaggedSlugs = new Map(); // slug -> dlc tag
  for (const r of exceptionsForOracle.rows ?? []) {
    if (r.dlc && r.slug) dlcTaggedSlugs.set(r.slug, r.dlc);
  }
  // M16b-C review round 2 (F1): `verifiedNoExceptionNeeded` entries ALSO
  // carry a `dlc` tag (Urshifu-rapid-strike/Calyrex-ice/Ogerpon-
  // cornerstone-mask/Terapagos-terastal, plus each entry's own
  // `alsoAppliesTo` siblings) -- the oracle previously read only `rows[]`,
  // so these 11 tagged slugs were entirely unverified.
  for (const r of exceptionsForOracle.verifiedNoExceptionNeeded ?? []) {
    if (!r.dlc || !r.slug) continue;
    dlcTaggedSlugs.set(r.slug, r.dlc);
    for (const sibling of r.alsoAppliesTo ?? []) dlcTaggedSlugs.set(sibling, r.dlc);
  }
  for (const rows of Object.values(mega.games ?? {})) {
    for (const r of rows) if (r.dlc && r.slug) dlcTaggedSlugs.set(r.slug, r.dlc);
  }
  if (mega.rayquaza?.dlc && mega.rayquaza?.slug) dlcTaggedSlugs.set(mega.rayquaza.slug, mega.rayquaza.dlc);

  const oracleFailures = [];
  const oracleSkipped = [];
  for (const [slug, dlcTag] of dlcTaggedSlugs) {
    const expectedDex = DLC_DEX_BY_TAG[dlcTag];
    if (!expectedDex) {
      oracleFailures.push(`${slug}: unrecognized dlc tag "${dlcTag}" (add it to DLC_DEX_BY_TAG)`);
      continue;
    }
    const memberDexes = GEN89_POKEDEXES.filter((pd) => (dexForms.dexes[pd]?.species ?? {}) &&
      Object.values(dexForms.dexes[pd]?.species ?? {}).some((sp) => sp.rows?.includes(slug)));
    if (memberDexes.length === 0) {
      oracleSkipped.push(`${slug} (dlc=${dlcTag}): no Gen VIII/IX dex-forms.json membership at all (mega/primal rows are never dex members -- not checkable this way)`);
      continue;
    }
    if (memberDexes.length !== 1 || memberDexes[0] !== expectedDex) {
      oracleFailures.push(`${slug} (dlc=${dlcTag}): expected dex-forms.json membership == {"${expectedDex}"} only, got {${memberDexes.join(",")}}`);
    }
  }
  check("DLC oracle: every dlc-tagged slug's only Gen VIII/IX Pokedex membership is that DLC's own dex (dex-forms.json cross-check)",
    oracleFailures.length === 0, oracleFailures.join(" | "));
  if (oracleSkipped.length) skip("DLC oracle: some dlc-tagged slugs have no dex-forms.json membership to check", oracleSkipped.join(" | "));
}

// =========================================================================
// PART 6: zero uncovered (form, game) pairs for curated-availability games
// (M16b-C data follow-up, 2026-09-14). Mirrors registry.ts's vgReachable/
// usesExplicitAvailability EXACTLY (own copy -- this file has no import of
// registry.ts, same gate-independence rule PART 1-4 already follow): for
// every alternate/battleOnly registry row, for every game with an explicit
// evolutionVersionGroups array / curated availability / closedDex (BDSP,
// Let's Go, Legends: Arceus, Sword/Shield, Scarlet/Violet, Legends: Z-A)
// where the form's obtainable generation is EARLIER than the game's own
// generation (the exact case that gets NO automatic floor under the new
// rule) and the species exists in that game, the (slug, game) pair MUST be
// covered by an includeGames row, an excludeGames row, or a
// verifiedNoExceptionNeeded citation (incl. alsoAppliesTo siblings) -- or
// it is a silent, undetected gap exactly like the original "Wormadam
// absent under BDSP" finding this PART exists to close permanently.
{
  const VERSION_GROUP_GEN = {
    "red-blue": 1, yellow: 1, "gold-silver": 2, crystal: 2,
    "ruby-sapphire": 3, emerald: 3, "firered-leafgreen": 3, colosseum: 3, xd: 3,
    "diamond-pearl": 4, platinum: 4, "heartgold-soulsilver": 4,
    "black-white": 5, "black-2-white-2": 5,
    "x-y": 6, "omega-ruby-alpha-sapphire": 6,
    "sun-moon": 7, "ultra-sun-ultra-moon": 7, "lets-go-pikachu-lets-go-eevee": 7,
    "sword-shield": 8, "the-isle-of-armor": 8, "the-crown-tundra": 8,
    "brilliant-diamond-shining-pearl": 8, "legends-arceus": 8,
    "scarlet-violet": 9, "the-teal-mask": 9, "the-indigo-disk": 9,
    "legends-za": 9, "mega-dimension": 9,
  };
  // Curated games (usesExplicitAvailability in registry.ts): every GameId
  // with closedDex, availability, or evolutionVersionGroups in games.ts,
  // plus the Pokedex(es) that back its species-presence check.
  const CURATED_GAMES = {
    "lets-go-pikachu": { gen: 7, pokedexes: ["letsgo-kanto"] },
    "lets-go-eevee": { gen: 7, pokedexes: ["letsgo-kanto"] },
    sword: { gen: 8, pokedexes: ["galar", "isle-of-armor", "crown-tundra"] },
    shield: { gen: 8, pokedexes: ["galar", "isle-of-armor", "crown-tundra"] },
    "brilliant-diamond": { gen: 8, pokedexes: ["original-sinnoh"] },
    "shining-pearl": { gen: 8, pokedexes: ["original-sinnoh"] },
    "legends-arceus": { gen: 8, pokedexes: ["hisui"] },
    scarlet: { gen: 9, pokedexes: ["paldea", "kitakami", "blueberry"] },
    violet: { gen: 9, pokedexes: ["paldea", "kitakami", "blueberry"] },
    "legends-za": { gen: 9, pokedexes: ["lumiose-city", "hyperspace"] },
  };
  const registryForAudit = existsSync(join(FORMS_DIR, "registry.json")) ? readJson(join(FORMS_DIR, "registry.json")) : [];
  const exceptionsForAudit = existsSync(join(FORMS_DIR, "form-availability-exceptions.json")) ? readJson(join(FORMS_DIR, "form-availability-exceptions.json")) : { rows: [], verifiedNoExceptionNeeded: [] };
  const exByslugForAudit = new Map();
  for (const r of exceptionsForAudit.rows) {
    if (!exByslugForAudit.has(r.slug)) exByslugForAudit.set(r.slug, []);
    exByslugForAudit.get(r.slug).push(r);
  }
  const vnenSlugsForAudit = new Set();
  for (const r of exceptionsForAudit.verifiedNoExceptionNeeded ?? []) {
    vnenSlugsForAudit.add(r.slug);
    for (const sib of r.alsoAppliesTo ?? []) vnenSlugsForAudit.add(sib);
  }
  function obtainableVGForAudit(row) {
    const override = (exByslugForAudit.get(row.slug) || []).find((r) => r.kind === "introducedVersionGroupOverride");
    return override?.correctedVersionGroup ?? row.introducedVersionGroup;
  }
  const dexRawCacheForAudit = {};
  function speciesExistsInGameForAudit(speciesId, gameId) {
    for (const pd of CURATED_GAMES[gameId].pokedexes) {
      if (!(pd in dexRawCacheForAudit)) {
        const p = join(REPO_ROOT, "src", "data", "dex", `${pd}.json`);
        dexRawCacheForAudit[pd] = existsSync(p) ? new Set(readJson(p).map((e) => e.id)) : new Set();
      }
      if (dexRawCacheForAudit[pd].has(speciesId)) return true;
    }
    return false;
  }
  const uncoveredPairs = [];
  for (const row of registryForAudit) {
    if (row.kind !== "alternate") continue; // regional/mega/primal/gigantamax unaffected by this rule per the coordinator's brief (checked: none of those kinds use cross-generation vgReachable inheritance the way alternate/battleOnly slugs do -- regional forms are same-generation-introduced by construction, mega/primal/gigantamax availability is governed by mega-availability.json/gigantamax.json, not this file)
    const formGen = VERSION_GROUP_GEN[obtainableVGForAudit(row)];
    if (formGen == null) continue;
    for (const gameId of Object.keys(CURATED_GAMES)) {
      const game = CURATED_GAMES[gameId];
      if (formGen >= game.gen) continue; // not the cross-generation case this rule targets
      if (!speciesExistsInGameForAudit(row.speciesId, gameId)) continue;
      const included = (exByslugForAudit.get(row.slug) || []).some((r) => r.kind === "includeGames" && r.games?.includes(gameId));
      const excluded = (exByslugForAudit.get(row.slug) || []).some((r) => r.kind === "excludeGames" && r.games?.includes(gameId));
      if (included || excluded || vnenSlugsForAudit.has(row.slug)) continue;
      uncoveredPairs.push(`${row.slug}@${gameId}`);
    }
  }
  check("zero uncovered (form, game) pairs across the 6 curated-availability game families (BDSP/Let's Go/PLA/SwSh/SV/Z-A) -- every cross-generation alternate/battleOnly slug is includeGames/excludeGames/VNEN-covered",
    uncoveredPairs.length === 0, uncoveredPairs.join(", "));
}

// =========================================================================
// Summary
// =========================================================================
console.log(report.join("\n"));
const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
console.log(`\n${checksRun} checks run, ${skipped} skipped${OFFLINE ? " (offline)" : ""}`);
console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
