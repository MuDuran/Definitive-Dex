// M16-A -- seeds the forms registry (src/data/forms/registry.json) and its
// per-generation data (src/data/forms/gen{6,7,8,9}.json) plus the Legends:
// Z-A Mega stat overrides (src/data/forms/overrides/legends-za.json).
//
// Registry scope (plan pokedex-m16-forms.md, F1 + M16-0 spike outcomes):
//   - regional: every PokeAPI non-default variety of the 58 regional-form
//     species (Bulbapedia "Regional form" revid 4624238, cross-checked at
//     verify time against scripts/fixtures/regional-forms-2026-09-13.json)
//     whose slug carries an alola/galar/hisui/paldea segment, excluding
//     totem/cap varieties. darmanitan-galar-zen is flagged battleOnly.
//   - partner: pikachu-starter, eevee-starter (LGPE).
//   - alternate: basculin-white-striped, ursaluna-bloodmoon (dex-listed,
//     non-regional).
//   - mega / primal: every Showdown forme (pinned SHA below) whose `forme`
//     field starts with "Mega" or "Primal" and num > 0, mapped 1:1 to a
//     live PokeAPI /pokemon slug.
//   - gigantamax: the 32 Showdown Gmax formes, expanded to the 34 PokeAPI
//     gmax varieties (Toxtricity Amped/Low-Key, Urshifu Single/Rapid
//     Strike each split into two PokeAPI varieties from one Showdown key).
//
// Per-gen ability rule: gen 9 takes PokeAPI's CURRENT ability list where
// non-empty, else the Showdown chain's gen9 snapshot; gens 6-8 ALWAYS take
// that generation's own Showdown chain snapshot (PokeAPI has no historical
// per-gen ability data, so it must never be applied to an earlier gen --
// see report: this was caught live via the Hisui formes' documented
// gen8->gen9 hidden-ability changes, e.g. growlithe-hisui H Justified (g8)
// -> Rock Head (g9)).
//
// Run with: npm run seed:forms (supports --dry-run, see scripts/lib/cache.mjs)

import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOWDOWN_SHA, SHOWDOWN_CHAIN } from "./lib/gen-config.mjs";
import { CACHE_DIR, isDryRun, writeOut, handleSeedResult, fetchTextCached, fetchJsonCached } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();
const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;
const API = "https://pokeapi.co/api/v2";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "src", "data", "forms");
const FIXTURES_DIR = join(__dirname, "fixtures");

// Review fix round: Showdown ability display names ("Soul-Heart", "Power of
// Alchemy") must be stored as PokeAPI ability SLUGS ("soul-heart",
// "power-of-alchemy"), matching src/data/gen/*.json's GenAbility shape --
// never a pre-prettified display string (that was the source of the
// grimer-alola/muk-alola "Power of Alchemy" vs "Power Of Alchemy" and
// ursaluna-bloodmoon "Minds Eye" (should be "Mind's Eye") bugs). Converted
// via the same slugification seed-gen-data.mjs uses for the same purpose,
// then verified to actually exist in a live-fetched PokeAPI /ability index
// -- an unmapped name is a loud, hard failure, not a silent guess.
function nameToAbilitySlug(name) {
  return name.trim().toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
let ABILITY_SLUG_SET = null;
async function loadAbilityIndex() {
  if (ABILITY_SLUG_SET) return ABILITY_SLUG_SET;
  const data = await fetchJsonCached(`${API}/ability?limit=500`, "seed-forms-ability-index");
  ABILITY_SLUG_SET = new Set(data.results.map((r) => r.name));
  return ABILITY_SLUG_SET;
}
async function showdownAbilityNameToSlug(name) {
  const slug = nameToAbilitySlug(name);
  const known = await loadAbilityIndex();
  if (!known.has(slug)) {
    throw new Error(`seed-forms: unmapped Showdown ability name "${name}" (guessed slug "${slug}" not in the live PokeAPI ability index) -- add a fixup, do not guess`);
  }
  return slug;
}

// Fix round 2 (coordinator, post-review): registry rows carry only a
// label.key into src/data/forms/labels.json (no hardcoded label.en/pt --
// see labelKeyFor below); battle-form rows (mega/primal/gigantamax) ALSO
// carry a `displayName` (the PokeAPI `names.en` proper noun, used verbatim
// in both locales per the labels.json editorial rule -- these are names
// like "Mega Charizard X", not translatable form-kind vocabulary).
function labelKeyFor(kind, slug, region, showdownId) {
  if (kind === "regional") {
    if (slug === "darmanitan-galar-zen") return "zenMode";
    if (slug === "tauros-paldea-combat-breed") return "combatBreed";
    if (slug === "tauros-paldea-blaze-breed") return "blazeBreed";
    if (slug === "tauros-paldea-aqua-breed") return "aquaBreed";
    if (region === "alola") return "alolanForm";
    if (region === "galar") return "galarianForm";
    if (region === "hisui") return "hisuianForm";
    if (region === "paldea") return "paldeanForm"; // wooper-paldea
  }
  if (kind === "partner") return slug === "pikachu-starter" ? "partnerPikachu" : "partnerEevee";
  if (kind === "alternate") return slug === "basculin-white-striped" ? "whiteStripedForm" : "bloodmoon";
  if (kind === "mega") return showdownId.endsWith("megaz") ? "megaEvolutionZ" : "megaEvolution";
  if (kind === "primal") return "primalReversion";
  if (kind === "gigantamax") return "gigantamax";
  throw new Error(`seed-forms: no label.key mapping for kind="${kind}" slug="${slug}"`);
}

// zaDebut: for the 49 Legends: Z-A-era Mega rows (PokeAPI
// introducedVersionGroup === "mega-dimension"), which of the two release
// vehicles (the Z-A base game vs. the later Mega Dimension DLC) actually
// introduced that specific Mega -- derived from each Mega's own Bulbapedia
// species-page "was introduced in" sentence, cited verbatim in
// scripts/fixtures/forms-za-debut-2026-09-13.json. `introducedVersionGroup`
// itself stays PokeAPI's single "mega-dimension" value for all 49 (that is
// genuinely what PokeAPI reports) and must NOT be used by M16-B/C as a
// base-game-vs-DLC signal -- this field is the correct one for that.
let ZA_DEBUT_FIXTURE = null;
function loadZADebutFixture() {
  if (!ZA_DEBUT_FIXTURE) {
    ZA_DEBUT_FIXTURE = JSON.parse(readFileSync(join(FIXTURES_DIR, "forms-za-debut-2026-09-13.json"), "utf8"));
  }
  return ZA_DEBUT_FIXTURE;
}
function zaDebutFor(slug, introducedVersionGroup) {
  if (introducedVersionGroup !== "mega-dimension") return null;
  const entry = loadZADebutFixture().rows[slug];
  if (!entry) throw new Error(`seed-forms: no zaDebut fixture entry for Z-A-era row "${slug}" -- add one to scripts/fixtures/forms-za-debut-2026-09-13.json`);
  return entry.zaDebut;
}

// ---------------------------------------------------------------------------
// Showdown pokedex.ts parsing -- copied from scripts/seed-gen-data.mjs's own
// brace-matching parser per the task brief ("reuse its parse logic by import
// or copy; do NOT change seed-gen-data.mjs"). Kept as an exact copy so this
// file's chain walk is trivially comparable to that script's.
// ---------------------------------------------------------------------------
function parseEntries(text) {
  const entries = new Map();
  const re = /\n\t([a-zA-Z0-9]+): \{/g;
  let m;
  while ((m = re.exec(text))) {
    const key = m[1];
    const start = m.index + m[0].length - 1;
    let depth = 0;
    let i = start;
    for (; i < text.length; i++) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) throw new Error(`unbalanced braces parsing entry "${key}"`);
    entries.set(key, text.slice(start, i + 1));
  }
  return entries;
}
function extractField(body, name) {
  const m = new RegExp(`\\b${name}:\\s*"([^"]*)"`).exec(body);
  return m ? m[1] : undefined;
}
function extractNum(body) {
  const m = /\bnum:\s*(-?\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}
function extractTypes(body) {
  const m = /types:\s*\[([^\]]*)\]/.exec(body);
  if (!m) return undefined;
  return m[1].split(",").map((s) => s.trim().replace(/"/g, "")).filter(Boolean);
}
function extractBaseStats(body) {
  const m = /baseStats:\s*\{([^}]+)\}/.exec(body);
  if (!m) return undefined;
  const stats = {};
  const statRe = /(\w+):\s*(-?\d+)/g;
  let sm;
  while ((sm = statRe.exec(m[1]))) stats[sm[1]] = Number(sm[2]);
  return stats;
}
function extractAbilities(body) {
  const m = /abilities:\s*\{([^}]+)\}/.exec(body);
  if (!m) return undefined;
  const abilities = {};
  const abRe = /(\w+):\s*"([^"]+)"/g;
  let am;
  while ((am = abRe.exec(m[1]))) abilities[am[1]] = am[2];
  return abilities;
}

async function fetchText(url, key) {
  return fetchTextCached(url, key, CACHE_DIR, { tolerate404: true });
}

// ---------------------------------------------------------------------------
// Chain walk scoped to FORME entries (those carrying a `baseSpecies` field --
// the opposite filter from seed-gen-data.mjs's species walk). current ->
// gen8 -> gen7 -> gen6 mods, `inherit: true` + wholesale nested replace,
// per SHOWDOWN_CHAIN (only the gen6-8 prefix is relevant here -- forme
// entries this old don't need gen5-and-earlier snapshots).
// ---------------------------------------------------------------------------
async function buildFormeChain() {
  const currentText = await fetchText(`${RAW_BASE}/pokedex.ts`, "showdown-pokedex");
  if (!currentText) throw new Error("failed to fetch data/pokedex.ts");
  const currentEntries = parseEntries(currentText);

  const CHAIN = SHOWDOWN_CHAIN.filter((g) => ["gen8", "gen7", "gen6"].includes(g));
  const modEntries = {};
  for (const gen of CHAIN) {
    const text = await fetchText(`${RAW_BASE}/mods/${gen}/pokedex.ts`, `showdown-mods-${gen}-pokedex`);
    modEntries[gen] = text ? parseEntries(text) : new Map();
  }

  // Seed "gen9" (current) snapshot: every entry with a baseSpecies field.
  const snapshots = { gen9: new Map() };
  for (const [key, body] of currentEntries) {
    if (extractField(body, "baseSpecies") === undefined) continue;
    snapshots.gen9.set(key, {
      types: extractTypes(body),
      baseStats: extractBaseStats(body),
      abilities: extractAbilities(body)
    });
  }

  // Roll back through gen8 -> gen7 -> gen6, cloning forward and applying
  // each mod's overrides (wholesale nested replace, matching Showdown's own
  // `inherit: true` semantics -- a key present in the mod entry replaces the
  // whole nested object, a key absent stays whatever the later gen had).
  let prevGenKey = "gen9";
  for (const gen of CHAIN) {
    const snap = new Map();
    for (const [key, val] of snapshots[prevGenKey]) snap.set(key, { ...val });
    const mod = modEntries[gen];
    for (const [key, body] of mod) {
      if (!snap.has(key)) continue; // mod entry for a forme that doesn't exist as of gen9 (renamed/removed) -- not in scope
      const cur = snap.get(key);
      const types = extractTypes(body);
      const baseStats = extractBaseStats(body);
      const abilities = extractAbilities(body);
      snap.set(key, {
        types: types ?? cur.types,
        baseStats: baseStats ?? cur.baseStats,
        abilities: abilities ?? cur.abilities
      });
    }
    snapshots[gen] = snap;
    prevGenKey = gen;
  }

  return {
    9: Object.fromEntries(snapshots.gen9),
    8: Object.fromEntries(snapshots.gen8),
    7: Object.fromEntries(snapshots.gen7),
    6: Object.fromEntries(snapshots.gen6),
    // exposed for the mega/primal/gigantamax registry builder below
    _currentEntries: currentEntries
  };
}

// ---------------------------------------------------------------------------
// Regional / partner / alternate registry rows (live PokeAPI).
// ---------------------------------------------------------------------------
const REGIONAL_SPECIES = {
  // Bulbapedia "Regional form" revid 4624238 (scripts/fixtures/regional-forms-2026-09-13.json).
  alola: [19, 20, 26, 27, 28, 37, 38, 50, 51, 52, 53, 74, 75, 76, 88, 89, 103, 105],
  galar: [52, 77, 78, 79, 80, 83, 110, 122, 144, 145, 146, 199, 222, 263, 264, 554, 555, 562, 618],
  hisui: [58, 59, 100, 101, 157, 211, 215, 503, 549, 570, 571, 628, 705, 706, 713, 724],
  paldea: [128, 194]
};
const PARTNER_ALTERNATE = [
  { speciesId: 25, slug: "pikachu-starter", kind: "partner" },
  { speciesId: 133, slug: "eevee-starter", kind: "partner" },
  { speciesId: 550, slug: "basculin-white-striped", kind: "alternate" },
  { speciesId: 901, slug: "ursaluna-bloodmoon", kind: "alternate" }
];
// Showdown's internal forme id is NOT always "strip every hyphen" -- verified
// live against the pinned-SHA pokedex.ts: Darmanitan-Galar-Standard drops the
// "standard" suffix entirely (it's the implicit default Galarian forme key)
// and the three Paldean Tauros breeds drop the "breed" suffix.
const SHOWDOWN_ID_FIXUPS = {
  "darmanitan-galar-standard": "darmanitangalar",
  "tauros-paldea-combat-breed": "taurospaldeacombat",
  "tauros-paldea-blaze-breed": "taurospaldeablaze",
  "tauros-paldea-aqua-breed": "taurospaldeaaqua"
};
function showdownIdFor(slug) {
  return SHOWDOWN_ID_FIXUPS[slug] || slug.replace(/-/g, "");
}

const GEN_NUM = {
  "generation-i": 1, "generation-ii": 2, "generation-iii": 3, "generation-iv": 4,
  "generation-v": 5, "generation-vi": 6, "generation-vii": 7, "generation-viii": 8, "generation-ix": 9
};
async function pokemon(slug) {
  return fetchJsonCached(`${API}/pokemon/${slug}`, `pokemon-${slug}`);
}
async function pokemonForm(name) {
  return fetchJsonCached(`${API}/pokemon-form/${name}`, `pokemon-form-${name}`);
}
async function versionGroupGen(vgName) {
  const vg = await fetchJsonCached(`${API}/version-group/${vgName}`, `vg-${vgName}`);
  return GEN_NUM[vg.generation.name];
}
async function speciesData(id) {
  return fetchJsonCached(`${API}/pokemon-species/${id}`, `species-${id}`);
}

async function rowFromSlug(slug, { speciesId, kind, region, battleOnly, showdownId }) {
  const pk = await pokemon(slug);
  const formEntry = pk.forms[0];
  const form = await pokemonForm(formEntry.name);
  const gen = await versionGroupGen(form.version_group.name);
  const resolvedShowdownId = showdownId ?? showdownIdFor(slug);
  const isBattleForm = kind === "mega" || kind === "primal" || kind === "gigantamax";
  const displayNameEn = (form.names.find((n) => n.language.name === "en") || {}).name || null;
  return {
    slug,
    pokemonId: pk.id,
    speciesId: speciesId ?? Number(pk.species.url.match(/\/(\d+)\/?$/)[1]),
    kind,
    ...(region ? { region } : {}),
    ...(battleOnly ? { battleOnly: true } : {}),
    showdownId: resolvedShowdownId,
    introducedGen: gen,
    introducedVersionGroup: form.version_group.name,
    ...(kind === "mega" ? { zaDebut: zaDebutFor(slug, form.version_group.name) } : {}),
    label: { key: labelKeyFor(kind, slug, region, resolvedShowdownId) },
    ...(isBattleForm ? { displayName: { en: displayNameEn, source: "pokeapi-names-en" } } : {})
  };
}

async function buildRegionalPartnerAlternate() {
  const rows = [];
  for (const [region, ids] of Object.entries(REGIONAL_SPECIES)) {
    for (const speciesId of ids) {
      const sp = await speciesData(speciesId);
      for (const v of sp.varieties) {
        if (v.is_default) continue;
        const slug = v.pokemon.name;
        if (!slug.includes(`-${region}`)) continue;
        if (slug.includes("totem") || slug.includes("-cap")) continue;
        rows.push(await rowFromSlug(slug, {
          speciesId, kind: "regional", region,
          battleOnly: slug === "darmanitan-galar-zen"
        }));
      }
    }
  }
  for (const s of PARTNER_ALTERNATE) {
    rows.push(await rowFromSlug(s.slug, { speciesId: s.speciesId, kind: s.kind }));
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Mega / Primal / Gigantamax registry rows, mapped from the SAME pinned-SHA
// Showdown pokedex.ts this file already fetched for the forme chain.
// ---------------------------------------------------------------------------
function kebabBaseSpecies(baseSpecies) {
  const map = {
    "Nidoran-F": "nidoran-f", "Nidoran-M": "nidoran-m",
    "Mr. Mime": "mr-mime", "Mime Jr.": "mime-jr", "Mr. Rime": "mr-rime",
    "Farfetch'd": "farfetchd", "Sirfetch'd": "sirfetchd",
    "Type: Null": "type-null", "Tapu Koko": "tapu-koko", "Tapu Lele": "tapu-lele",
    "Tapu Bulu": "tapu-bulu", "Tapu Fini": "tapu-fini",
    "Flabébé": "flabebe", "Porygon-Z": "porygon-z",
    "Ho-Oh": "ho-oh", "Jangmo-o": "jangmo-o", "Hakamo-o": "hakamo-o", "Kommo-o": "kommo-o"
  };
  return map[baseSpecies] || baseSpecies.toLowerCase().replace(/['.]/g, "").replace(/\s+/g, "-");
}

// Fix round 1 (coordinator, post-M16-A): the scope predicate was
// "forme starts with Mega/Primal", which wrongly excluded forme values
// that carry Mega/Primal as a NON-LEADING segment -- magearna-original-mega
// (forme "Original-Mega"), tatsugiri-curly/droopy/stretchy-mega (forme
// "Curly-Mega"/"Droopy-Mega"/"Stretchy-Mega"). Corrected to a segment match:
// Mega or Primal as a whole hyphen-delimited token anywhere in the forme.
const MEGA_SEGMENT_RE = /(^|-)Mega($|-)/;
const PRIMAL_SEGMENT_RE = /(^|-)Primal($|-)/;

// This segment rule ALSO newly matches Meowstic's two megas, forme "M-Mega"
// and "F-Mega" (num 678, both > 0) -- not mentioned in the coordinator's
// fix-round message (which said "mega 95"), but they satisfy the exact same
// corrected predicate the message specifies, and PokeAPI already has a slug
// for both (see report: this matches the ORIGINAL M16-A brief's own
// anticipated fixup note verbatim: "meowstic-male-mega <-> meowsticmmega;
// meowstic-female-mega <-> meowsticfmega"). Included per the literal
// predicate; flagged in the report rather than silently dropped to force
// the stated count of 95.
const SLUG_FIXUPS_BY_KEY = {
  meowsticmmega: "meowstic-male-mega",
  meowsticfmega: "meowstic-female-mega"
};

async function buildBattleForms(currentEntries) {
  const mega = [], primal = [], gigantamax = [];
  for (const [key, body] of currentEntries) {
    const num = extractNum(body);
    if (!(num > 0)) continue;
    const forme = extractField(body, "forme");
    if (!forme) continue;
    const isMega = MEGA_SEGMENT_RE.test(forme);
    const isPrimal = PRIMAL_SEGMENT_RE.test(forme);
    const isGmax = forme === "Gmax";
    if (!isMega && !isPrimal && !isGmax) continue;
    const baseSpecies = extractField(body, "baseSpecies");
    const base = kebabBaseSpecies(baseSpecies);

    let candidateSlugs;
    if (key === "toxtricitygmax") candidateSlugs = ["toxtricity-amped-gmax", "toxtricity-low-key-gmax"];
    else if (key === "urshifugmax") candidateSlugs = ["urshifu-single-strike-gmax", "urshifu-rapid-strike-gmax"];
    else if (SLUG_FIXUPS_BY_KEY[key]) candidateSlugs = [SLUG_FIXUPS_BY_KEY[key]];
    else candidateSlugs = [`${base}-${forme.toLowerCase()}`];

    for (const slug of candidateSlugs) {
      try {
        await pokemon(slug);
      } catch {
        console.warn(`  [seed-forms] WARNING: could not resolve PokeAPI slug for Showdown forme "${key}" (tried "${slug}")`);
        continue;
      }
      const row = await rowFromSlug(slug, {
        kind: isMega ? "mega" : isPrimal ? "primal" : "gigantamax",
        showdownId: key
      });
      if (isMega) mega.push(row);
      else if (isPrimal) primal.push(row);
      else gigantamax.push(row);
    }
  }
  return { mega, primal, gigantamax };
}

// ---------------------------------------------------------------------------
// Legends: Z-A Mega stat overrides (mods/gen9legends/pokedex.ts) PLUS
// base-species (non-Mega) stat overrides (item 10, review fix round 2):
// Bulbapedia's cached Z-A learnset run (`bulbapedia-za-learnset-*`, 367
// species pages) was scanned for a "Pokémon Legends: Z-A" base-stat block on
// the BASE (non-Mega) forme -- found exactly 2: Medicham (Attack 60->84,
// revid 4626133) and Meditite (Attack 40->56, revid 4611117; NOT asked for
// by the coordinator's message, which named only Medicham -- found by this
// seeder's own scan and included since it is the same real, cited fact
// pattern, one evolutionary stage earlier). Showdown's gen9legends mod does
// NOT model either (it only overlays the 3 Mega formes), so these two are
// asserted directly from the Bulbapedia citation, not from Showdown data.
// ---------------------------------------------------------------------------
const SPECIES_OVERRIDES = [
  {
    speciesId: 308,
    slug: "medicham",
    stats: { hp: 60, atk: 84, def: 75, spa: 60, spd: 75, spe: 80 },
    source: { title: "Medicham (Pokémon)", revid: 4626133, quote: "Medicham received 24 extra points in its base Attack stat in {{g|Legends: Z-A}}. This is due to the absence of {{Abilities}} in this game, which caused Medicham to lose access to {{a|Pure Power}}." }
  },
  {
    speciesId: 307,
    slug: "meditite",
    stats: { hp: 30, atk: 56, def: 55, spa: 40, spd: 55, spe: 60 },
    source: { title: "Meditite (Pokémon)", revid: 4611117, quote: "Meditite received 16 extra points in its base Attack stat in [[Pokemon Legends: Z-A]]. This is likely due to the absence of [[Ability|Abilities]] in this game, which caused Meditite to lose access to {{a|Pure Power}}." }
  }
];

async function buildZAOverrides() {
  const text = await fetchText(`${RAW_BASE}/mods/gen9legends/pokedex.ts`, "showdown-mods-gen9legends-pokedex");
  if (!text) throw new Error("failed to fetch data/mods/gen9legends/pokedex.ts");
  const entries = parseEntries(text);
  const rows = [];
  for (const [key, body] of entries) {
    const baseStats = extractBaseStats(body);
    if (!baseStats) continue;
    rows.push({ showdownId: key, stats: baseStats });
  }
  return {
    source: {
      title: "Pokemon Showdown data/mods/gen9legends/pokedex.ts",
      sha: SHOWDOWN_SHA,
      note: "mods/gen9legends IS Pokemon Legends: Z-A (Champions has its own mods/champions); confirmed by the M16-0 spike and re-fetched live by this seeder. It models only the 3 Mega formes below -- the 2 base-species overrides in `species` are asserted directly from Bulbapedia, not from this mod file (see item 10 in the M16-A review).",
      bulbapediaCitations: {
        "starmie-mega": { title: "Starmie (Pokémon)", revid: 4622692, quote: "Mega Starmie has 40 extra points in its base Attack stat in {{g|Legends: Z-A}}. This is due to the absence of {{Abilities}} in this game, meaning that Mega Starmie doesn't have access to {{a|Huge Power}}." },
        "mawile-mega": { title: "Mawile (Pokémon)", revid: 4610418, quote: "Mega Mawile received 42 extra points in its base Attack stat in [[Pokemon Legends: Z-A]]. This is due to the absence of [[Ability|Abilities]] in this game, which caused Mega Mawile to lose access to {{a|Huge Power}}." },
        "medicham-mega": { title: "Medicham (Pokémon)", revid: 4626133, quote: "Mega Medicham received 40 extra points in its base Attack stat in [[Pokemon Legends: Z-A]]. This is due to the absence of [[Ability|Abilities]] in this game, which caused Mega Medicham to lose access to {{a|Pure Power}}." }
      }
    },
    abilities: "none",
    abilitiesRuleCitation: {
      title: "Starmie (Pokémon)",
      revid: 4622692,
      quote: "This is due to the absence of {{Abilities}} in this game, meaning that Mega Starmie doesn't have access to {{a|Huge Power}}."
    },
    rows,
    species: SPECIES_OVERRIDES
  };
}

// ---------------------------------------------------------------------------
// Per-gen data files.
// ---------------------------------------------------------------------------
// Ability-name/type shape MUST match src/data/gen/*.json (species files):
// ability names are PokeAPI SLUGS, types are lowercase -- never a
// pre-prettified display string (the UI layer, e.g. AbilityList.tsx,
// prettifies/translates at render time; feeding it an already-prettified
// string double-processes it and was the source of the shipped
// grimer-alola/muk-alola "Power Of Alchemy" and ursaluna-bloodmoon
// "Minds Eye" display bugs -- see report).
function currentAbilitiesFor(pk) {
  if (!pk.abilities || pk.abilities.length === 0) return {};
  const out = {};
  let normalIdx = 0;
  for (const a of pk.abilities) {
    if (a.is_hidden) out.H = a.ability.name; // already a PokeAPI slug
    else out[String(normalIdx++)] = a.ability.name;
  }
  return out;
}

async function buildGenFiles(registry, chain) {
  const nonGmax = registry.filter((r) => r.kind !== "gigantamax");
  const output = { 6: [], 7: [], 8: [], 9: [] };
  for (const row of nonGmax) {
    const pk = await pokemon(row.slug);
    const pokeapiCurrentAbilities = currentAbilitiesFor(pk);
    const pokeapiCurrentTypes = pk.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name);

    for (const gen of [6, 7, 8, 9]) {
      if (row.introducedGen > gen) continue;
      const snap = chain[gen][row.showdownId];
      if (!snap) {
        console.warn(`  [seed-forms] WARNING: no gen${gen} chain snapshot for ${row.slug} (showdownId ${row.showdownId})`);
        continue;
      }
      let abilitiesBySlot; // slot -> Showdown display name OR (gen9 pokeapi path) already-a-slug
      let abilitiesArePokeapiSlugs;
      if (gen === 9 && Object.keys(pokeapiCurrentAbilities).length > 0) {
        abilitiesBySlot = pokeapiCurrentAbilities;
        abilitiesArePokeapiSlugs = true;
      } else {
        // Showdown-sourced (gens 6-8 always; gen 9 fallback when PokeAPI is
        // empty) -- display names, must be converted to PokeAPI slugs below.
        abilitiesBySlot = snap.abilities || {};
        abilitiesArePokeapiSlugs = false;
      }
      const abilities = [];
      for (const [slot, name] of Object.entries(abilitiesBySlot)) {
        const slugName = abilitiesArePokeapiSlugs ? name : await showdownAbilityNameToSlug(name);
        abilities.push({ name: slugName, isHidden: slot === "H" });
      }
      output[gen].push({
        slug: row.slug,
        types: gen === 9 ? pokeapiCurrentTypes : (snap.types ? snap.types.map((t) => t.toLowerCase()) : pokeapiCurrentTypes),
        stats: snap.baseStats,
        abilities
      });
    }
  }
  return output;
}

// ---------------------------------------------------------------------------
async function main() {
  console.log(`Pinned Pokemon Showdown commit: ${SHOWDOWN_SHA}`);
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(join(OUT_DIR, "overrides"), { recursive: true });

  console.log("Building forme chain (current -> gen8 -> gen7 -> gen6) ...");
  const chain = await buildFormeChain();

  console.log("Building regional/partner/alternate registry rows ...");
  const regionalPartnerAlternate = await buildRegionalPartnerAlternate();

  console.log("Building mega/primal/gigantamax registry rows ...");
  const battleForms = await buildBattleForms(chain._currentEntries);

  const regional = regionalPartnerAlternate.filter((r) => r.kind === "regional");
  const partner = regionalPartnerAlternate.filter((r) => r.kind === "partner");
  const alternate = regionalPartnerAlternate.filter((r) => r.kind === "alternate");

  const KIND_ORDER = { regional: 0, partner: 1, alternate: 2, mega: 3, primal: 4, gigantamax: 5 };
  const registry = [...regional, ...partner, ...alternate, ...battleForms.mega, ...battleForms.primal, ...battleForms.gigantamax]
    .sort((a, b) => (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) || (a.speciesId - b.speciesId) || a.slug.localeCompare(b.slug));

  console.log(`Registry: ${registry.length} rows ` +
    `(regional ${regional.length}, partner ${partner.length}, alternate ${alternate.length}, ` +
    `mega ${battleForms.mega.length}, primal ${battleForms.primal.length}, gigantamax ${battleForms.gigantamax.length})`);

  console.log("Building per-gen data files ...");
  const genFiles = await buildGenFiles(registry, chain);

  console.log("Building Legends: Z-A overrides ...");
  const zaOverrides = await buildZAOverrides();

  writeOut(join(OUT_DIR, "registry.json"), JSON.stringify(registry, null, 2) + "\n", DRY_RUN);
  for (const gen of [6, 7, 8, 9]) {
    writeOut(join(OUT_DIR, `gen${gen}.json`), JSON.stringify(genFiles[gen], null, 2) + "\n", DRY_RUN);
    console.log(`gen${gen}.json: ${genFiles[gen].length} rows`);
  }
  writeOut(join(OUT_DIR, "overrides", "legends-za.json"), JSON.stringify(zaOverrides, null, 2) + "\n", DRY_RUN);

  console.log("Done.");
}

main().catch((err) => handleSeedResult(err, DRY_RUN));
