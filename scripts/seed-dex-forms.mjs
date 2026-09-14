// M16-B Job 1: per-dex form rows (registers non-base regional/battle-form
// PokeAPI varieties in the order & primary-form Bulbapedia's own dex lists
// give them).
//
// Source: Bulbapedia "List of Pokémon by <Region> Pokédex number" pages, one
// per PokedexId (kanto/sinnoh pages each back two PokedexIds via their
// Let's Go / Platinum expansion sections -- see FIXTURE_MAP below). Fixtures
// are frozen at scripts/fixtures/dex-lists-2026-09-13/<pokedexId>.json
// ({title, revid, wikitext}), built from live MediaWiki API fetches and
// pinned per the M16 plan's F2/F3/F7 decisions and the M16-0 spike review
// (REVIEW-a-b-c-f-g.md section 1: BUG-A..F).
//
// Both on-page syntaxes are parsed and merged per page:
//   1. inline {{rdex...}} / {{Rdex/<Region>...}} templates (single-form
//      species) -- tail-scanned positionally since Alola has per-island
//      columns and Hisui has trailing sub-area checkmarks.
//   2. table row groups `! {{MSP/<code>|<ndex>|<Name>|form=<X>}}` followed
//      by `| {{p|Name}}<br><small>label</small>` (multi-form species).
//
// Parser rules applied (see REVIEW-a-b-c-f-g.md for the underlying defect):
//   P1  <small>...</small> matched NON-GREEDILY ACROSS inner markup
//       (/<small>([\s\S]*?)<\/small>/i), "<br>" -> " / ". Exactly 5 rows in
//       the corpus have multi-line labels (3 Paldean Tauros breeds, 2
//       Urshifu Gigantamax) -- the gate asserts this count.
//   P2  the MSP `form=` code is the PRIMARY disambiguator, not the label
//       text alone (GZ -> darmanitan-galar-zen, Z -> darmanitan-zen; Gi vs
//       RGi -> Urshifu's two Gigantamax formes).
//   P3  entry-number cells use `font-family:monospace` WITH OR WITHOUT the
//       ",monospace" repeat -- hisui.json is the only page using the
//       single-word spelling; matching only the doubled spelling leaves
//       all 104 of hisui's table rows with entryNumber: null.
//   P4  no "partner" text-label branch. The only label containing "partner"
//       in the whole corpus is the cosmetic "Partner Cap" (Pikachu-in-a-cap)
//       -- F1 excludes cosmetic caps, so this must NEVER resolve to
//       pikachu-starter. pikachu-starter/eevee-starter are not dex-listed at
//       all (see `extra` below) -- letsgo-kanto's LGPE expansion section has
//       zero Partner Pikachu/Eevee rows on the page.
//   P5  Gigantamax slug is resolved from (formCode, species), not by
//       grabbing the first `-gmax` variety for the species -- Toxtricity has
//       two (amped/low-key) and Urshifu has two Gmax formes once P1/P2 stop
//       collapsing them into one "base" row.
//   P6  primary form per species = the first row for that species IN PAGE
//       ORDER, computed per-species (not from a global row index), after
//       re-sorting all of that dex's rows by entryNumber.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, "..");
const FIXTURE_DIR = path.join(REPO, "scripts/fixtures/dex-lists-2026-09-13");
const OUT_PATH = path.join(REPO, "src/data/forms/dex-forms.json");
const DRY_RUN = process.argv.includes("--dry-run");

const ALL_POKEDEX_IDS = [
  "kanto", "original-johto", "hoenn", "original-sinnoh", "extended-sinnoh",
  "updated-johto", "original-unova", "updated-unova", "kalos-central",
  "kalos-coastal", "kalos-mountain", "updated-hoenn", "original-alola",
  "updated-alola", "letsgo-kanto", "galar", "isle-of-armor", "crown-tundra",
  "hisui", "paldea", "kitakami", "blueberry", "lumiose-city", "hyperspace",
];

const POKEMON_TYPES = new Set([
  "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison",
  "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark",
  "steel", "fairy", "???",
]);

function loadFixture(pokedexId) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, `${pokedexId}.json`), "utf8"));
}

function loadDexJson(id) {
  return JSON.parse(fs.readFileSync(path.join(REPO, "src/data/dex", `${id}.json`), "utf8"));
}

// M16-A's registry.json (src/data/forms/registry.json) carries `kind` and
// `battleOnly` per slug -- read defensively (M16-A may not have run yet in
// a fresh checkout) since dex-forms.json must still be seedable without it.
function loadRegistryBySlug() {
  const p = path.join(REPO, "src/data/forms/registry.json");
  if (!fs.existsSync(p)) return new Map();
  const raw = JSON.parse(fs.readFileSync(p, "utf8"));
  return new Map(raw.map((r) => [r.slug, r]));
}

function isBattleFormSlug(slug, registryBySlug) {
  if (slug === "base") return false;
  const r = registryBySlug.get(slug);
  if (!r) return false; // unknown slug: not a registry-confirmed battle form
  return r.kind === "gigantamax" || r.battleOnly === true;
}

function loadVarietiesBySpecies() {
  // Committed fixture (a snapshot of PokeAPI variety data), NOT a session-
  // scoped temp path -- portable across machines/sessions/checkouts.
  const p = path.join(REPO, "scripts/fixtures/pokeapi-varieties-2026-09-13.json");
  const raw = JSON.parse(fs.readFileSync(p, "utf8"));
  const bySpecies = new Map();
  for (const v of raw) {
    if (!bySpecies.has(v.speciesId)) bySpecies.set(v.speciesId, []);
    bySpecies.get(v.speciesId).push(v);
  }
  return bySpecies;
}

// --- Syntax 1: {{rdex...}} inline templates ---
function extractRdexCalls(wt) {
  const calls = [];
  const re = /\{\{(rdex[^|}]*)((?:\|[^{}]*?)*)\}\}/gi;
  let m;
  while ((m = re.exec(wt))) {
    const head = m[1];
    if (/^rdexh/i.test(head)) continue;
    const rest = m[2];
    const parts = rest.length ? rest.split("|").slice(1) : [];
    calls.push({ head, parts });
  }
  return calls;
}

function parseRdexRow(call) {
  const named = {};
  const positional = [];
  for (const p of call.parts) {
    const eq = p.indexOf("=");
    if (eq > -1 && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(p.slice(0, eq).trim())) {
      named[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
    } else {
      positional.push(p.trim());
    }
  }
  const trimmed = positional.slice();
  while (trimmed.length && /^[\s✔✓✗×xX\-–—]*$/.test(trimmed[trimmed.length - 1])) trimmed.pop();
  let i = trimmed.length - 1;
  const types = [];
  while (i >= 0 && POKEMON_TYPES.has(trimmed[i].toLowerCase())) { types.unshift(trimmed[i]); i--; }
  if (i >= 0 && /^\d+$/.test(trimmed[i])) i--; // ntypes
  const name = i >= 0 ? trimmed[i] : null;
  if (i >= 0) i--;
  let speciesId = null;
  if (i >= 0 && /^\d+$/.test(trimmed[i])) { speciesId = parseInt(trimmed[i], 10); i--; }
  let entryNumber = null;
  for (let j = 0; j <= i; j++) {
    if (trimmed[j] && /^\d+$/.test(trimmed[j])) { entryNumber = parseInt(trimmed[j], 10); break; }
  }
  return { entryNumber, speciesId, name, formLabel: named.formname || null };
}

// --- Syntax 2: table row groups. P1 (non-greedy <small> across markup) +
// P2 (carry formCode) + P3 (monospace with/without ",monospace") applied. ---
function buildTableRows(wt) {
  const lines = wt.split("\n");
  const out = [];
  let lastEntryNumber = null;
  const pending = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // P3: font-family:monospace, optionally followed by ",monospace"
    const hashCell = line.match(/font-family:monospace(?:,monospace)?"\s*\|\s*#0*(\d+)\s*$/);
    if (hashCell) { pending.push(parseInt(hashCell[1], 10)); continue; }
    const mm = line.match(/^!\s*\{\{MSP[^|}]*\|(\d+)\|([^|}]+?)(?:\|form=([^|}]*))?\}\}/);
    if (!mm) continue;
    let entryNumber;
    if (pending.length > 0) { entryNumber = pending[0]; lastEntryNumber = entryNumber; pending.length = 0; }
    else entryNumber = lastEntryNumber;
    const speciesId = parseInt(mm[1], 10);
    const name = mm[2].trim();
    const formCode = mm[3] ? mm[3].trim() : null; // P2
    let label = "base";
    for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
      const l2 = lines[j];
      if (/^\|\s*\{\{p\|/.test(l2)) {
        // P1: non-greedy across inner markup, <br> -> " / "
        const sm = l2.match(/<small>([\s\S]*?)<\/small>/i);
        if (sm) label = sm[1].replace(/<br\s*\/?>/gi, " / ").trim();
        break;
      }
      if (/^!/.test(l2)) break;
    }
    out.push({ entryNumber, speciesId, name, formLabel: label, formCode });
  }
  return out;
}

function mergedRowsFromWikitext(wt) {
  const unseenIdx = wt.search(/===+\s*Unseen numbers\s*===+/i);
  const cut = unseenIdx > -1 ? wt.slice(0, unseenIdx) : wt;
  const tableRows = buildTableRows(cut);
  const rdexRows = extractRdexCalls(cut).map(parseRdexRow).filter((r) => r.speciesId != null);
  const tableSpecies = new Set(tableRows.map((r) => r.speciesId));
  return [...tableRows, ...rdexRows.filter((r) => !tableSpecies.has(r.speciesId))];
}

// P5: resolve slug from (formCode, label, species) instead of grabbing the
// first "-gmax" variety. Falls back to label-only matching for rdex-syntax
// rows (which never carry a formCode).
const GMAX_BY_FORM_CODE = {
  // Urshifu: Gi = Single Strike Gmax, RGi = Rapid Strike Gmax (892)
  892: { Gi: "urshifu-single-strike-gmax", RGi: "urshifu-rapid-strike-gmax" },
  // Toxtricity: the Galar dex's single Gmax row is the Amped form (formCode "G"
  // for the Galarian/base split does not disambiguate Gmax; Bulbapedia's Galar
  // list only lists Toxtricity's Amped-form Gmax row -- see wikitext note below).
};

// M16b-B widening (2026-09-14): as of M16b-A's concurrent registry.json,
// darmanitan-zen (plain Unova Zen Mode, introducedGen 5) is now a real
// alternate-kind row -- the M16 comment below describing it as always
// dangling is stale and superseded.
//
// Returns one of:
//   - the literal string "base"
//   - an ARRAY of slugs (a row can fan out to more than one PokeAPI variety
//     -- e.g. Toxtricity's single undifferentiated Gigantamax dex row)
//   - the literal string "covered" -- Mega/Primal rows, already modeled via
//     mega-availability.json; must NOT be written to dex-forms.json at all
//     (neither as a slug row nor as an unmodeled row)
//   - an unmodeled marker object { class: "cosmetic" | "cap" | "excluded" }
//   - null, meaning "this label was not recognized" (a bug -- the run()
//     loop logs any row that still falls through to null so it can be
//     triaged instead of silently mis-tagged)
const MEGA_PRIMAL_LABELS = /^mega\b|^primal reversion$/i;
// Bare species-name dex rows: Bulbapedia's Kyogre/Groudon/Rotom/Kyurem pages
// list the plain species name as the "default form" label text (rather than
// leaving the label column blank) alongside their Primal/appliance/fusion
// rows -- these always mean the species' base/default form.
const BARE_SPECIES_NAME_LABELS = new Set(["kyogre", "groudon", "rotom", "kyurem"]);

// M16b-B review fix (blocker 3, 2026-09-14): Bulbapedia's Generation III
// Hoenn page (revid 4582017) disambiguates Castform's and Deoxys's forme
// rows with an MSP `form=` code and NO `<small>...</small>` label at all
// (unlike every other dex/species in the corpus, which always carries a
// label when a formCode is present) -- buildTableRows' P1 label scan finds
// nothing and defaults formLabel to "base", so slugFor's `label === "base"`
// shortcut fired before formCode was ever consulted, and the whole species
// silently collapsed to a single "base" row (dropped from BOTH `species`
// and `unmodeled` -- no provenance disclosure at all, not just a mapping
// gap). original-johto's 25 Unown letter rows (form=B..Z) have the exact
// same label-less shape and hit the same bug, but Unown is cosmetic, not a
// dropped modeled forme -- scanned live against all 24 fixtures, these are
// the ONLY three species this shape affects (`form=` present, no `<small>`
// label): 351, 386, 201. Handled here, ahead of the base shortcut, so nothing
// else in the corpus (which always carries a label whenever formCode is set)
// changes behavior.
function slugFor(speciesId, label, formCode, varietiesBySpecies) {
  if (label === "base" && formCode && (speciesId === 351 || speciesId === 386 || speciesId === 201)) {
    const vs0 = varietiesBySpecies.get(speciesId) || [];
    if (speciesId === 351) {
      if (formCode === "S") { const v = vs0.find((v) => v.slug.includes("-sunny")); if (v) return [v.slug]; }
      if (formCode === "R") { const v = vs0.find((v) => v.slug.includes("-rainy")); if (v) return [v.slug]; }
      if (formCode === "H") { const v = vs0.find((v) => v.slug.includes("-snowy")); if (v) return [v.slug]; }
    }
    if (speciesId === 386) {
      if (formCode === "A") { const v = vs0.find((v) => v.slug.includes("-attack")); if (v) return [v.slug]; }
      if (formCode === "D") { const v = vs0.find((v) => v.slug.includes("-defense")); if (v) return [v.slug]; }
      if (formCode === "S") { const v = vs0.find((v) => v.slug.includes("-speed")); if (v) return [v.slug]; }
    }
    if (speciesId === 201) return { class: "cosmetic" }; // Unown letter forms (identical data)
  }
  if (label === "base" || label == null) return "base";
  const norm = label.toLowerCase();
  const vs = varietiesBySpecies.get(speciesId) || [];
  const has = (suffix) => vs.find((v) => v.slug.endsWith(suffix));

  if (MEGA_PRIMAL_LABELS.test(label)) return "covered";
  if (BARE_SPECIES_NAME_LABELS.has(norm)) return "base";

  // Darmanitan: "Standard Mode" -> base. "Zen Mode" with form=GZ (or an
  // explicit "Galarian" qualifier) -> the Galarian Zen variety. Plain "Zen
  // Mode" (form=Z, Unova dex, no Galarian qualifier) -> the (now-modeled)
  // plain darmanitan-zen variety (introducedGen 5, black-white).
  if (speciesId === 555) {
    if (norm.includes("standard")) return "base";
    if (norm.includes("zen")) {
      if (formCode === "GZ" || norm.includes("galar")) {
        const v = vs.find((v) => v.slug.includes("galar-zen")); if (v) return [v.slug];
      }
      const v = vs.find((v) => v.slug === "darmanitan-zen"); if (v) return [v.slug];
      return null;
    }
  }
  // Castform's three weather battle forms (registry: castform-rainy/-snowy/
  // -sunny, all battleOnly). "Normal" (bare, RSE-era label) -> base.
  if (speciesId === 351) {
    if (norm === "normal") return "base";
    if (norm.includes("rainy")) { const v = has("-rainy"); if (v) return [v.slug]; }
    if (norm.includes("snowy")) { const v = has("-snowy"); if (v) return [v.slug]; }
    if (norm.includes("sunny")) { const v = has("-sunny"); if (v) return [v.slug]; }
  }
  // Deoxys: Gen III per-game defaults are an availability-exceptions
  // concern (form-availability-exceptions.json), not a mapping concern --
  // every Deoxys forme dex row maps to its own slug or base here.
  if (speciesId === 386) {
    if (norm.includes("normal")) return "base";
    if (norm.includes("attack")) { const v = has("-attack"); if (v) return [v.slug]; }
    if (norm.includes("defense")) { const v = has("-defense"); if (v) return [v.slug]; }
    if (norm.includes("speed")) { const v = has("-speed"); if (v) return [v.slug]; }
  }
  // Burmy (412) has NO PokeAPI varieties -- its cloak is a pure cosmetic
  // display flag on the single species entry, unlike Wormadam (413) whose
  // Sandy/Trash Cloak ARE separate varieties with different types/stats.
  // Mapping Burmy's own cloak rows to Wormadam's slugs was the M16-0 spike
  // bug this review flagged -- do not repeat it here.
  if (speciesId === 412) return { class: "cosmetic" }; // Plant/Sandy/Trash Cloak (Burmy itself)
  if (speciesId === 413) {
    if (norm.includes("plant")) return "base";
    if (norm.includes("sandy")) { const v = has("-sandy"); if (v) return [v.slug]; }
    if (norm.includes("trash")) { const v = has("-trash"); if (v) return [v.slug]; }
  }
  // Cherrim: registry's cherrim-sunshine is a battle-only pokemon-form
  // (formId, not a species variety), so it has NO entry in the varieties
  // fixture (varietiesBySpecies.get(421) is empty) -- return the literal
  // slug directly; the run() loop's registry gate still validates it exists.
  if (speciesId === 421) {
    if (norm.includes("overcast")) return "base";
    if (norm.includes("sunshine")) return ["cherrim-sunshine"];
  }
  // Rotom appliances (base "Rotom" handled by BARE_SPECIES_NAME_LABELS above).
  if (speciesId === 479) {
    if (norm.includes("heat")) { const v = has("-heat"); if (v) return [v.slug]; }
    if (norm.includes("wash")) { const v = has("-wash"); if (v) return [v.slug]; }
    if (norm.includes("frost")) { const v = has("-frost"); if (v) return [v.slug]; }
    if (norm.includes("fan")) { const v = has("-fan"); if (v) return [v.slug]; }
    if (norm.includes("mow")) { const v = has("-mow"); if (v) return [v.slug]; }
  }
  // Shellos/Gastrodon: East/West Sea are cosmetic color variants (identical
  // types/stats/abilities) -- G1 cosmetic list.
  if (speciesId === 422 || speciesId === 423) return { class: "cosmetic" };
  // Legendary beast/genie/dragon Origin/Sky/Therian pairs.
  if (speciesId === 483) { if (norm.includes("origin")) { const v = has("-origin"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 484) { if (norm.includes("origin")) { const v = has("-origin"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 487) { if (norm.includes("altered")) return "base"; if (norm.includes("origin")) { const v = has("-origin"); if (v) return [v.slug]; } }
  if (speciesId === 492) { if (norm.includes("land")) return "base"; if (norm.includes("sky")) { const v = has("-sky"); if (v) return [v.slug]; } }
  // Arceus / Silvally / Genesect: held-item type/drive changes, G1-excluded
  // (identical stats, only type differs via an item, out of scope like Terastal).
  // Arceus: Bulbapedia labels every row (incl. the plain Normal-type default)
  // with the bare text "Arceus", disambiguated only by formCode -- no
  // formCode (or formCode "Normal") is the default; every type formCode is
  // a held-Plate type change, G1-excluded (identical stats).
  if (speciesId === 493) { if (!formCode || /^normal$/i.test(formCode)) return "base"; return { class: "excluded" }; }
  if (speciesId === 773) return { class: "excluded" }; // Silvally "Type: X"
  if (speciesId === 649) return { class: "excluded" }; // Genesect drives
  // Gender-cosmetic pairs with no registry alternate row (identical data).
  if (speciesId === 521 || speciesId === 592 || speciesId === 593 || speciesId === 668) return { class: "cosmetic" };
  // Basculin: Blue-Striped is the new M16b-B alternate; White-Striped was
  // already modeled pre-M16b (M16, generic "white-striped" branch below) --
  // handle both explicitly here so this block doesn't shadow that one.
  if (speciesId === 550) {
    if (norm.includes("blue-striped")) { const v = vs.find((v) => v.slug.includes("blue-striped")); if (v) return [v.slug]; }
    if (norm.includes("white-striped")) { const v = vs.find((v) => v.slug.includes("white-striped")); if (v) return [v.slug]; }
    if (norm.includes("red-striped")) return "base";
  }
  if (speciesId === 585 || speciesId === 586) return { class: "cosmetic" }; // Deerling/Sawsbuck seasons
  if (speciesId === 641 || speciesId === 642 || speciesId === 645 || speciesId === 905) {
    if (norm.includes("incarnate")) return "base";
    if (norm.includes("therian")) { const v = has("-therian"); if (v) return [v.slug]; }
  }
  if (speciesId === 646) {
    if (norm.includes("black")) { const v = has("-black"); if (v) return [v.slug]; }
    if (norm.includes("white")) { const v = has("-white"); if (v) return [v.slug]; }
  }
  if (speciesId === 647) { if (norm.includes("ordinary")) return "base"; if (norm.includes("resolute")) return { class: "cosmetic" }; }
  if (speciesId === 648) { if (norm.includes("aria")) return "base"; if (norm.includes("pirouette")) { const v = has("-pirouette"); if (v) return [v.slug]; } }
  if (speciesId === 666) return { class: "cosmetic" }; // Vivillon patterns
  if (speciesId === 669 || speciesId === 671) return { class: "cosmetic" }; // Flabébé/Florges colors
  if (speciesId === 670) {
    // M16b-B review fix (blocker 2): Red Flower is the PokeAPI DEFAULT
    // variety (same role as Basculin's Red-Striped/Squawkabilly's Green) --
    // it must map to "base", not fall into the cosmetic catch-all below,
    // or every Floette dex entry loses its base row entirely (Eternal
    // Flower ends up the only, and therefore primary, row -- exactly
    // backwards from fx-022/fx-023's "Eternal is never obtainable outside
    // Legends: Z-A").
    if (norm.includes("red")) return "base";
    if (norm.includes("eternal")) { const v = has("-eternal"); if (v) return [v.slug]; }
    return { class: "cosmetic" }; // Floette's other 3 colors (Blue/Orange/White/Yellow)
  }
  if (speciesId === 676) return { class: "cosmetic" }; // Furfrou trims
  if (speciesId === 678) { if (norm.includes("female")) { const v = has("-female"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 681) { if (norm.includes("blade")) { const v = has("-blade"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 716) return { class: "cosmetic" }; // Xerneas modes
  if (speciesId === 718) {
    if (norm.includes("10%")) { const v = has("-10"); if (v) return [v.slug]; }
    if (norm.includes("50%")) return "base";
    if (norm.includes("complete")) { const v = has("-complete"); if (v) return [v.slug]; }
  }
  if (speciesId === 720) { if (norm.includes("confined")) return "base"; if (norm.includes("unbound")) { const v = has("-unbound"); if (v) return [v.slug]; } }
  if (speciesId === 741) {
    if (norm.includes("baile")) return "base";
    if (norm.includes("pa'u") || norm.includes("pau")) { const v = has("-pau"); if (v) return [v.slug]; }
    if (norm.includes("pom-pom") || norm.includes("pom pom")) { const v = has("-pom-pom"); if (v) return [v.slug]; }
    if (norm.includes("sensu")) { const v = has("-sensu"); if (v) return [v.slug]; }
  }
  if (speciesId === 745) {
    if (norm.includes("midday")) return "base";
    if (norm.includes("midnight")) { const v = has("-midnight"); if (v) return [v.slug]; }
    if (norm.includes("dusk")) { const v = has("-dusk"); if (v) return [v.slug]; }
  }
  if (speciesId === 746) { if (norm.includes("school")) { const v = has("-school"); if (v) return [v.slug]; } return "base"; }
  // Minior (774): Bulbapedia's Form-data section documents seven Core
  // colours (Blue/Green/Indigo/Orange/Red/Violet/Yellow) as "otherwise
  // identical" -- data-identical to each other -- so all seven collapse to
  // the single registered minior-red battleOnly slug (M16b-0 review
  // classification fix). Known limitation, disclosed here rather than
  // silently: only the Red colour's label text survives into the shipped
  // slug name, and the other six colours never appear in `unmodeled`
  // either (a colour-collapse is not a dropped/cosmetic row -- it's 6
  // labels correctly resolving to the SAME already-registered slug, deduped
  // by run()'s per-species `seen` set same as every other multi-label ->
  // one-slug case in this file, e.g. Toxtricity's Gmax fan-in).
  if (speciesId === 774) {
    if (norm.includes("meteor")) return "base";
    if (/(blue|green|indigo|orange|red|violet|yellow) core/i.test(label)) { const v = vs.find((v) => v.slug === "minior-red"); if (v) return [v.slug]; }
  }
  if (speciesId === 778) { if (norm.includes("busted")) { const v = has("-busted"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 800) {
    if (norm.includes("dawn")) { const v = has("-dawn"); if (v) return [v.slug]; }
    if (norm.includes("dusk")) { const v = has("-dusk"); if (v) return [v.slug]; }
    if (norm.includes("ultra")) { const v = has("-ultra"); if (v) return [v.slug]; }
  }
  if (speciesId === 801) return { class: "cosmetic" }; // Magearna Original Color
  if (speciesId === 845) {
    if (norm.includes("gorging")) { const v = has("-gorging"); if (v) return [v.slug]; }
    if (norm.includes("gulping")) { const v = has("-gulping"); if (v) return [v.slug]; }
  }
  if (speciesId === 849 && norm.includes("low key")) { const v = has("-low-key"); if (v) return [v.slug]; }
  // Alcremie creams are cosmetic, but Galar's Gigantamax row for this
  // species is real (alcremie-gmax, gigantamax kind) and must fall through
  // to the generic "gigantamax" branch below, not get shadowed here.
  if (speciesId === 869 && !norm.includes("gigantamax")) return { class: "cosmetic" };
  // "noice face".includes("ice face") is true (substring collision) --
  // check "noice" first.
  if (speciesId === 875) { if (norm.includes("noice")) { const v = has("-noice"); if (v) return [v.slug]; } if (norm.includes("ice face")) return "base"; }
  if (speciesId === 876) { if (norm.includes("female")) { const v = has("-female"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 877) { if (norm.includes("full belly")) return "base"; if (norm.includes("hangry")) { const v = has("-hangry"); if (v) return [v.slug]; } }
  if (speciesId === 888) { if (norm.includes("crowned")) { const v = has("-crowned"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 889) { if (norm.includes("crowned")) { const v = has("-crowned"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 890) return { class: "excluded" }; // Eternatus Eternamax (unobtainable)
  // Urshifu styles (NOT Gigantamax -- "Gigantamax / Rapid Strike Style" /
  // "Gigantamax / Single Strike Style" multi-line labels are handled by the
  // pre-existing GMAX_BY_FORM_CODE / norm.includes("gigantamax") branches
  // further below; excluding "gigantamax" here keeps this from shadowing them).
  if (speciesId === 892 && !norm.includes("gigantamax")) {
    if (norm.includes("rapid strike")) { const v = has("-rapid-strike"); if (v) return [v.slug]; }
    if (norm.includes("single strike")) return "base";
  }
  if (speciesId === 893) return { class: "cosmetic" }; // Zarude Dada
  if (speciesId === 898) {
    if (norm.includes("ice rider")) { const v = has("-ice"); if (v) return [v.slug]; }
    if (norm.includes("shadow rider")) { const v = has("-shadow"); if (v) return [v.slug]; }
  }
  if (speciesId === 902) { if (norm.includes("female")) { const v = has("-female"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 916) { if (norm.includes("female")) { const v = has("-female"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 925) return { class: "cosmetic" }; // Dudunsparce segment count
  if (speciesId === 931) {
    if (norm.includes("green")) return "base";
    if (norm.includes("white")) { const v = has("-white-plumage"); if (v) return [v.slug]; }
    if (norm.includes("yellow")) { const v = has("-yellow-plumage"); if (v) return [v.slug]; }
    if (norm.includes("blue")) return { class: "cosmetic" }; // no registry alternate row for Blue
  }
  if (speciesId === 964) { if (norm.includes("hero")) { const v = has("-hero"); if (v) return [v.slug]; } return "base"; }
  if (speciesId === 978) return { class: "cosmetic" }; // Tatsugiri
  if (speciesId === 999) { if (norm.includes("chest")) return "base"; if (norm.includes("roaming")) { const v = has("-roaming"); if (v) return [v.slug]; } }
  if (speciesId === 1007) return { class: "cosmetic" }; // Koraidon Apex Build
  if (speciesId === 1008) return { class: "cosmetic" }; // Miraidon Ultimate Mode
  if (speciesId === 1017) {
    if (norm.includes("teal")) return "base";
    if (norm.includes("cornerstone")) { const v = has("-cornerstone-mask"); if (v) return [v.slug]; }
    if (norm.includes("hearthflame")) { const v = has("-hearthflame-mask"); if (v) return [v.slug]; }
    if (norm.includes("wellspring")) { const v = has("-wellspring-mask"); if (v) return [v.slug]; }
  }
  if (speciesId === 1024) {
    if (norm.includes("normal")) return "base";
    if (norm.includes("stellar")) { const v = has("-stellar"); if (v) return [v.slug]; }
    if (norm.includes("terastal")) { const v = has("-terastal"); if (v) return [v.slug]; }
  }
  // Unown: 28 letter forms (incl. "!" and "?"), cosmetic (identical data).
  if (speciesId === 201) return { class: "cosmetic" };
  // Pikachu caps + Cosplay Pikachu: cosmetic cap variants, class "cap".
  if (speciesId === 25 && /cap|cosplay/i.test(label)) return { class: "cap" };
  // Urshifu Gigantamax split (P2 + P1 multi-line label "Gigantamax / Single
  // Strike Style" / "Gigantamax / Rapid Strike Style").
  if (speciesId === 892 && GMAX_BY_FORM_CODE[892][formCode]) return [GMAX_BY_FORM_CODE[892][formCode]];
  if (speciesId === 892 && norm.includes("gigantamax")) {
    if (norm.includes("single")) return ["urshifu-single-strike-gmax"];
    if (norm.includes("rapid")) return ["urshifu-rapid-strike-gmax"];
  }
  // Paldean Tauros breeds (P1 multi-line label "Paldean Form / X Breed").
  if (speciesId === 128) {
    if (norm.includes("combat")) { const v = vs.find((v) => v.slug.includes("combat-breed")); if (v) return [v.slug]; }
    if (norm.includes("blaze")) { const v = vs.find((v) => v.slug.includes("blaze-breed")); if (v) return [v.slug]; }
    if (norm.includes("aqua")) { const v = vs.find((v) => v.slug.includes("aqua-breed")); if (v) return [v.slug]; }
  }
  // Toxtricity: "Amped Form" is the species' plain/default appearance (no
  // separate PokeAPI variety -- Amped IS the default species entry), so it
  // maps to base. The Galar dex's single undifferentiated Gigantamax row
  // (form=Gi, no Amped/Low Key distinction in the wikitext -- verified
  // against raw/galar.json line ~806) covers BOTH Gmax varieties, matching
  // gigantamax.json's own two-slug listing for this species (fix 21: the
  // two files must agree).
  if (speciesId === 849) {
    if (norm.includes("amped")) return "base";
    if (norm.includes("gigantamax")) return ["toxtricity-amped-gmax", "toxtricity-low-key-gmax"];
    // "Low Key Form" (non-Gmax) is out of scope per F1 (not alola/galar/
    // hisui/paldea/white-striped/bloodmoon/gmax) -- falls through to
    // unmodeled below, same as any other out-of-scope alternate form.
  }

  if (norm.includes("alolan") || norm === "alola form") { const v = has("-alola"); if (v) return [v.slug]; }
  if (norm.includes("galarian") || norm === "galar form") {
    const v = has("-galar") || vs.find((v) => v.slug.includes("galar") && !v.slug.includes("zen"));
    if (v) return [v.slug];
  }
  if (norm.includes("hisuian") || norm === "hisui form") { const v = has("-hisui"); if (v) return [v.slug]; }
  if (norm.includes("paldean") || norm === "paldea form") { const v = has("-paldea"); if (v) return [v.slug]; }
  if (norm.includes("white-striped")) { const v = vs.find((v) => v.slug.includes("white-striped")); if (v) return [v.slug]; }
  if (norm.includes("bloodmoon")) { const v = vs.find((v) => v.slug.includes("bloodmoon")); if (v) return [v.slug]; }
  if (norm.includes("gigantamax")) { const v = vs.find((v) => v.slug.endsWith("-gmax")); if (v) return [v.slug]; }
  // P4: no "partner" branch here -- Partner Cap is unmodeled by design.
  return null; // unmodeled
}

function toRow(r, varietiesBySpecies) {
  const label = r.formLabel && r.formLabel !== "" ? r.formLabel : "base";
  // slug is "base", an array of 1+ slugs (fan-out), "covered" (Mega/Primal,
  // skip entirely), an unmodeled classification object, or null (bug --
  // unrecognized label, logged by run() for triage). Partner Cap routes
  // through the generic Pikachu speciesId===25 "cap" branch in slugFor.
  const slug = slugFor(r.speciesId, label, r.formCode, varietiesBySpecies);
  return { entryNumber: r.entryNumber, speciesId: r.speciesId, name: r.name, formLabel: label, formCode: r.formCode || null, slug };
}

function buildRowsForPokedex(pokedexId) {
  const page = loadFixture(pokedexId);
  let wt = page.wikitext;
  if (pokedexId === "kanto") {
    const idx = wt.search(/===+\s*\[*Let's Go, Pikachu/i);
    wt = idx > -1 ? wt.slice(0, idx) : wt;
  } else if (pokedexId === "letsgo-kanto") {
    const idx = wt.search(/===+\s*\[*Let's Go, Pikachu/i);
    const mainWt = idx > -1 ? wt.slice(0, idx) : wt;
    const lgWt = idx > -1 ? wt.slice(idx) : "";
    return { rows: [...mergedRowsFromWikitext(mainWt), ...mergedRowsFromWikitext(lgWt)], page };
  } else if (pokedexId === "original-sinnoh") {
    const idx = wt.search(/===+\s*Platinum expansion\s*===+/i);
    wt = idx > -1 ? wt.slice(0, idx) : wt;
  } else if (pokedexId === "extended-sinnoh") {
    const idx = wt.search(/===+\s*Platinum expansion\s*===+/i);
    const dpWt = idx > -1 ? wt.slice(0, idx) : wt;
    const platWt = idx > -1 ? wt.slice(idx) : "";
    return { rows: [...mergedRowsFromWikitext(dpWt), ...mergedRowsFromWikitext(platWt)], page };
  }
  return { rows: mergedRowsFromWikitext(wt), page };
}

function run() {
  const varietiesBySpecies = loadVarietiesBySpecies();
  const registryBySlug = loadRegistryBySlug();
  const dexes = {};
  const unmodeled = {};

  for (const pokedexId of ALL_POKEDEX_IDS) {
    const { rows: rawRows, page } = buildRowsForPokedex(pokedexId);
    const rows = rawRows.map((r) => toRow(r, varietiesBySpecies));

    // Species parity check against src/data/dex/<id>.json
    const dexJson = loadDexJson(pokedexId);
    const repoSpeciesSet = new Set(dexJson.map((e) => e.id));
    const parsedSpeciesSet = new Set(rows.map((r) => r.speciesId));
    const missing = [...repoSpeciesSet].filter((s) => !parsedSpeciesSet.has(s));
    const extra = [...parsedSpeciesSet].filter((s) => !repoSpeciesSet.has(s));
    if (missing.length || extra.length) {
      console.error(`[${pokedexId}] species parity mismatch: missing=${JSON.stringify(missing)} extra=${JSON.stringify(extra)}`);
    }

    // P6: re-sort by entryNumber (stable), then group per species in that
    // order to find each species' rows (list order) and primary (first row).
    const sorted = rows
      .map((r, idx) => ({ ...r, _idx: idx }))
      .sort((a, b) => {
        const ae = a.entryNumber ?? Infinity, be = b.entryNumber ?? Infinity;
        if (ae !== be) return ae - be;
        return a._idx - b._idx;
      });

    const bySpecies = new Map();
    for (const r of sorted) {
      if (!bySpecies.has(r.speciesId)) bySpecies.set(r.speciesId, []);
      bySpecies.get(r.speciesId).push(r);
    }

    // Fix 4 (M16-B review): `rows` must include a literal "base" entry
    // wherever the dex page carries an actual base-form row for that
    // species, positioned in PAGE ORDER alongside any modeled slugs --
    // otherwise "Kantonian Meowth is a Galar-dex row" and "Growlithe's only
    // Hisui-dex row is the Hisuian form" are indistinguishable (both would
    // ship rows without "base"). `primary` is the first entry of the full
    // page-order list (base or a modeled slug), never computed separately.
    // A species gets an entry in `species` only if it has at least one
    // IN-SCOPE non-base modeled slug (matching prior behaviour) -- a
    // species whose only page rows are base + out-of-scope/unmodeled forms
    // is tracked purely via `unmodeled`, with no `species` entry at all.
    const species = {};
    const unmodeledList = [];
    for (const [speciesId, list] of bySpecies) {
      const orderedRows = [];
      const seen = new Set();
      let hasModeledSlug = false;
      for (const r of list) {
        if (r.slug === "base") {
          if (!seen.has("base")) { orderedRows.push("base"); seen.add("base"); }
          continue;
        }
        // "covered": Mega/Primal rows, already modeled via
        // mega-availability.json -- never written to dex-forms.json.
        if (r.slug === "covered") continue;
        // Unmodeled classification object (M16b-B widening): cosmetic/cap/
        // excluded rows are disclosed in `unmodeled`, tagged with their class.
        if (r.slug && typeof r.slug === "object" && !Array.isArray(r.slug)) {
          unmodeledList.push({ speciesId, label: r.formLabel, formCode: r.formCode, class: r.slug.class });
          continue;
        }
        if (r.slug == null) {
          // Genuinely unrecognized label -- a mapping bug, not an
          // intentional exclusion. Surfaced loudly instead of silently
          // filed as unmodeled so it gets triaged (M16b-B G-final gate:
          // `unmodeled` must contain ONLY classed rows).
          console.error(`[UNRECOGNIZED LABEL] species=${speciesId} label=${JSON.stringify(r.formLabel)} formCode=${JSON.stringify(r.formCode)} dex=${pokedexId}`);
          unmodeledList.push({ speciesId, label: r.formLabel, formCode: r.formCode, class: "unclassified" });
          continue;
        }
        // r.slug is an array of 1+ fanned-out slugs (e.g. Toxtricity's one
        // undifferentiated Gmax row -> both toxtricity-amped-gmax and
        // toxtricity-low-key-gmax), each in the SAME page-order position.
        for (const s of r.slug) {
          if (seen.has(s)) continue;
          // Registry gate: M16b-A extends registry.json concurrently. If a
          // mapped slug isn't registered yet, skip it (do not add to rows,
          // do not count as modeled, do not file as unmodeled either --
          // it's neither cosmetic nor excluded, just not-yet-registered)
          // and note it so both tracks can converge; the final run must
          // have zero such notes.
          if (!registryBySlug.has(s)) {
            console.warn(`[SKIP: not yet in registry] slug=${s} species=${speciesId} dex=${pokedexId}`);
            continue;
          }
          seen.add(s);
          orderedRows.push(s);
          hasModeledSlug = true;
        }
      }
      if (!hasModeledSlug) continue; // no in-scope non-base form rows for this species
      // M16-B round-2 review fix R1: `primary` must never be a battle-only
      // form (F4: "Battle forms never appear in grids or dex counts" -- the
      // grid card renders the primary form's sprite). Skip gigantamax and
      // battleOnly registry slugs when choosing primary; if EVERY row for
      // this species is a battle form (galar Alcremie: only cosmetic cream
      // rows + one Gmax row, all cosmetics unmodeled; isle-of-armor Urshifu:
      // only Single/Rapid Strike Style -- M16b backlog -- + two Gmax rows),
      // there is no non-battle row to choose from at all, so `primary`
      // becomes "base" and an explicit "base" entry is added to `rows`
      // (synthetic, since the page itself has no plain base row -- an
      // intentional representation of "this species IS in this dex", not
      // an accidental omission).
      let primary = orderedRows.find((s) => !isBattleFormSlug(s, registryBySlug));
      if (!primary) {
        primary = "base";
        if (!orderedRows.includes("base")) orderedRows.unshift("base");
      }
      species[String(speciesId)] = { rows: orderedRows, primary };
    }

    dexes[pokedexId] = { title: page.title, revid: page.revid, species };
    if (unmodeledList.length) unmodeled[pokedexId] = unmodeledList;
  }

  const output = {
    source: "Bulbapedia 'List of Pokémon by <Region> Pokédex number' pages (MediaWiki API, action=query&prop=revisions&rvslots=main), fixtures frozen at scripts/fixtures/dex-lists-2026-09-13/",
    capturedAt: "2026-09-13",
    dexes,
    unmodeled,
    extra: {
      "letsgo-kanto": [
        {
          slug: "pikachu-starter",
          game: "lets-go-pikachu",
          source: {
            title: "Partner Pokémon (Let's Go, Pikachu! and Let's Go, Eevee!)",
            revid: 4619943,
            quote: "refers to the special Pikachu or Eevee the player receives as their first partner Pokémon in Let's Go, Pikachu! or Let's Go, Eevee! respectively.",
          },
        },
        {
          slug: "eevee-starter",
          game: "lets-go-eevee",
          source: {
            title: "Partner Pokémon (Let's Go, Pikachu! and Let's Go, Eevee!)",
            revid: 4619943,
            quote: "refers to the special Pikachu or Eevee the player receives as their first partner Pokémon in Let's Go, Pikachu! or Let's Go, Eevee! respectively.",
          },
        },
      ],
    },
  };

  if (!DRY_RUN) {
    fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2) + "\n");
    console.log("Wrote", OUT_PATH);
  } else {
    console.log(JSON.stringify(output).length, "bytes (dry run, not written)");
  }

  // Report counts for visibility. "modeled rows" counts only in-scope
  // non-base slugs (the historical F1 metric) -- "base" entries added by
  // fix 4 are a schema addition for disambiguation, not new in-scope forms,
  // so they are excluded here to keep the pinned counts meaningful.
  for (const pokedexId of ALL_POKEDEX_IDS) {
    const d = dexes[pokedexId];
    const count = Object.values(d.species).reduce((sum, s) => sum + s.rows.filter((r) => r !== "base").length, 0);
    console.log(pokedexId, "modeled rows:", count);
  }
}

run();
