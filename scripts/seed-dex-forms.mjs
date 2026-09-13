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

// Returns an ARRAY of slugs (a row can fan out to more than one PokeAPI
// variety -- Toxtricity's single undifferentiated Gigantamax dex row covers
// both its Amped and Low Key Gmax varieties), the literal string "base", or
// null for unmodeled. Never returns "darmanitan-zen": M16-A's registry.json
// registers only darmanitan-galar-standard/darmanitan-galar-zen (checked
// live against registry.json 2026-09-13) -- the plain, non-Galarian Zen
// Mode forme has no registry row, no per-gen data, no label and no sprite,
// so it is UNMODELED everywhere, never just "modeled only where it
// co-occurs with the Galarian split" (that theory shipped a dangling slug --
// see M16-B review fix 1).
function slugFor(speciesId, label, formCode, varietiesBySpecies) {
  if (label === "base" || label == null) return "base";
  const norm = label.toLowerCase();
  const vs = varietiesBySpecies.get(speciesId) || [];
  const has = (suffix) => vs.find((v) => v.slug.endsWith(suffix));

  // Darmanitan: "Standard Mode" is the species' plain/default appearance
  // (no separate PokeAPI variety exists for it, same situation as
  // Toxtricity's "Amped Form" below) -> base. "Zen Mode" with form=GZ (or
  // an explicit "Galarian" qualifier) is the registered Galarian Zen
  // variety. Plain "Zen Mode" (form=Z, no Galarian qualifier) has NO
  // registry row -- always unmodeled, regardless of which dex it's on.
  if (speciesId === 555) {
    if (norm.includes("standard")) return "base";
    if (norm.includes("zen")) {
      if (formCode === "GZ" || norm.includes("galar")) {
        const v = vs.find((v) => v.slug.includes("galar-zen")); if (v) return [v.slug];
      }
      return null; // unmodeled: plain, non-Galarian Zen Mode (no registry row)
    }
  }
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
  const isPartnerCap = /partner cap/i.test(label);
  // slug is "base", an array of 1+ slugs (fan-out), or null (unmodeled).
  const slug = isPartnerCap ? null : slugFor(r.speciesId, label, r.formCode, varietiesBySpecies);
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
        if (r.slug == null) {
          unmodeledList.push({ speciesId, label: r.formLabel, formCode: r.formCode });
          continue;
        }
        // r.slug is an array of 1+ fanned-out slugs (e.g. Toxtricity's one
        // undifferentiated Gmax row -> both toxtricity-amped-gmax and
        // toxtricity-low-key-gmax), each in the SAME page-order position.
        for (const s of r.slug) {
          if (seen.has(s)) continue;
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
