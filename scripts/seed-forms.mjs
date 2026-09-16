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
// M18-5: after the per-gen ability rule above resolves gen9, a final
// override pass (applyAbilityPinsOverride, called from main()) re-applies
// scripts/fixtures/forms-ability-pins-2026-09-13.json's `correctedFromShowdown`
// pins for 5 Z-A Mega rows whose Showdown chain entry (at the pinned
// SHOWDOWN_SHA) still inherits the wrong ability -- see that function's own
// comment and scripts/lib/gen-config.mjs's SHOWDOWN_SHA annotation.
//
// Run with: npm run seed:forms (supports --dry-run, see scripts/lib/cache.mjs)

import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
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
// M16b-A label keys for the new "alternate" rows (both plain alternate and
// battleOnly:true rows use kind "alternate" -- see the header comment above
// buildExtraAlternateBattleOnlyRows). Every key here has a matching entry in
// src/data/forms/labels.json with EN + pt-BR strings and a Bulbapedia
// citation (or "english-fallback" where the cited page carries no |pt_br=
// line -- same project rule as the M16 labels). Keys are shared across
// species where the underlying game term is generic and identical in both
// languages (e.g. "originForme" for Dialga/Palkia/Giratina; "therianForme"
// for the four Therian formes), matching the existing "alolanForm" /
// "regionalFormGeneric" precedent for regional rows.
const M16B_ALTERNATE_LABEL_KEYS = {
  "deoxys-attack": "attackForme", "deoxys-defense": "defenseForme", "deoxys-speed": "speedForme",
  "wormadam-sandy": "sandyCloak", "wormadam-trash": "trashCloak",
  "rotom-heat": "heatRotom", "rotom-wash": "washRotom", "rotom-frost": "frostRotom", "rotom-fan": "fanRotom", "rotom-mow": "mowRotom",
  "dialga-origin": "originForme", "palkia-origin": "originForme", "giratina-origin": "originForme",
  "shaymin-sky": "skyForme",
  "basculin-blue-striped": "blueStripedForm",
  "greninja-battle-bond": "battleBond",
  "floette-eternal": "eternalFlower",
  "meowstic-female": "femaleForm", "indeedee-female": "femaleForm", "basculegion-female": "femaleForm", "oinkologne-female": "femaleForm",
  "pumpkaboo-small": "smallSize", "pumpkaboo-large": "largeSize", "pumpkaboo-super": "superSize",
  "gourgeist-small": "smallSize", "gourgeist-large": "largeSize", "gourgeist-super": "superSize",
  "zygarde-10": "tenPercentForme",
  "hoopa-unbound": "unbound",
  "oricorio-pom-pom": "pomPomStyle", "oricorio-pau": "pauStyle", "oricorio-sensu": "sensuStyle",
  "rockruff-own-tempo": "ownTempoForm",
  "lycanroc-midnight": "midnightForm", "lycanroc-dusk": "duskForm",
  "necrozma-dusk": "duskManeForm", "necrozma-dawn": "dawnWingsForm",
  "toxtricity-low-key": "lowKeyStyle",
  "urshifu-rapid-strike": "rapidStrikeStyle",
  "calyrex-ice": "iceRider", "calyrex-shadow": "shadowRider",
  "enamorus-therian": "therianForme", "tornadus-therian": "therianForme", "thundurus-therian": "therianForme", "landorus-therian": "therianForme",
  "kyurem-black": "blackKyurem", "kyurem-white": "whiteKyurem",
  "squawkabilly-yellow-plumage": "yellowPlumage", "squawkabilly-white-plumage": "whitePlumage",
  "gimmighoul-roaming": "roamingForm",
  "ogerpon-wellspring-mask": "wellspringMask", "ogerpon-hearthflame-mask": "hearthflameMask", "ogerpon-cornerstone-mask": "cornerstoneMask",
  // battleOnly:true rows (still kind "alternate")
  "castform-sunny": "sunnyForm", "castform-rainy": "rainyForm", "castform-snowy": "snowyForm",
  "darmanitan-zen": "zenMode",
  "meloetta-pirouette": "pirouetteForme",
  "wishiwashi-school": "schoolForm",
  "minior-red": "coreForm",
  "mimikyu-busted": "bustedForm",
  "cramorant-gulping": "gulpingForm", "cramorant-gorging": "gorgingForm",
  "eiscue-noice": "noiceFace",
  "morpeko-hangry": "hangryMode",
  "zacian-crowned": "crownedSword", "zamazenta-crowned": "crownedShield",
  "palafin-hero": "heroForm",
  "terapagos-terastal": "terastalForm", "terapagos-stellar": "stellarForm",
  "zygarde-complete": "completeForme",
  "greninja-ash": "ashGreninja",
  "necrozma-ultra": "ultraNecrozma",
  "aegislash-blade": "bladeForme"
};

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
  if (kind === "alternate") {
    if (slug === "basculin-white-striped") return "whiteStripedForm";
    if (slug === "ursaluna-bloodmoon") return "bloodmoon";
    if (M16B_ALTERNATE_LABEL_KEYS[slug]) return M16B_ALTERNATE_LABEL_KEYS[slug];
    throw new Error(`seed-forms: no M16b-A label.key mapping for alternate slug "${slug}" -- add one to M16B_ALTERNATE_LABEL_KEYS`);
  }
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

  // M16b-A: widened from ["gen8","gen7","gen6"] to also walk gen5/gen4/gen3
  // -- the new battle-only/alternate rows include Gen III formes (Deoxys,
  // Castform) and Gen IV/V formes (Rotom, Wormadam, origin formes, Shaymin
  // Sky, Kyurem fusions, Therians, Darmanitan Zen, Meloetta, Zygarde 10%,
  // Basculin Blue-Striped), which need gen3/4/5 snapshots the same way the
  // M16 regional/mega formes needed gen6-8. mods/gen3/pokedex.ts 404s at the
  // pinned SHA (confirmed live) -- fetchText's tolerate404 makes that an
  // empty mod (no overrides), so the gen3 snapshot correctly falls back to
  // whatever gen4 already resolved to.
  const CHAIN = SHOWDOWN_CHAIN.filter((g) => ["gen8", "gen7", "gen6", "gen5", "gen4", "gen3"].includes(g));
  const modEntries = {};
  for (const gen of CHAIN) {
    const text = await fetchText(`${RAW_BASE}/mods/${gen}/pokedex.ts`, `showdown-mods-${gen}-pokedex`);
    modEntries[gen] = text ? parseEntries(text) : new Map();
  }

  // Seed "gen9" (current) snapshot: every entry with a baseSpecies field,
  // PLUS the two M16b-A "pseudo-forme" base-species keys below -- these are
  // BASE species pokedex entries (no baseSpecies field of their own) that
  // two new registry rows still need chain data from: "minior" (the plain
  // key holds the Core stats the collapsed minior-red battleOnly row uses --
  // see the Minior trap note on SHOWDOWN_ID_FIXUPS) and "rockruff" (the base
  // entry that folds Own Tempo into its own ability list, for the
  // rockruff-own-tempo row's TYPES/STATS only -- its abilities are pinned to
  // PokeAPI separately, see ROCKRUFF_OWN_TEMPO_FORCE_POKEAPI_ABILITIES).
  const PSEUDO_FORME_KEYS = new Set(["minior", "rockruff"]);
  const snapshots = { gen9: new Map() };
  for (const [key, body] of currentEntries) {
    if (extractField(body, "baseSpecies") === undefined && !PSEUDO_FORME_KEYS.has(key)) continue;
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
    5: Object.fromEntries(snapshots.gen5 ?? snapshots.gen6),
    4: Object.fromEntries(snapshots.gen4 ?? snapshots.gen5 ?? snapshots.gen6),
    3: Object.fromEntries(snapshots.gen3 ?? snapshots.gen4 ?? snapshots.gen5 ?? snapshots.gen6),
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
  "tauros-paldea-aqua-breed": "taurospaldeaaqua",

  // M16b-A fixups -- verified live against the pinned-SHA pokedex.ts (every
  // key below was grepped out of the fetched text, not guessed):
  "necrozma-dusk": "necrozmaduskmane",
  "necrozma-dawn": "necrozmadawnwings",
  "ogerpon-wellspring-mask": "ogerponwellspring",
  "ogerpon-hearthflame-mask": "ogerponhearthflame",
  "ogerpon-cornerstone-mask": "ogerponcornerstone",
  "greninja-battle-bond": "greninjabond",
  "meowstic-female": "meowsticf",
  "indeedee-female": "indeedeef",
  "basculegion-female": "basculegionf",
  "oinkologne-female": "oinkolognef",
  "squawkabilly-yellow-plumage": "squawkabillyyellow",
  "squawkabilly-white-plumage": "squawkabillywhite",
  // Minior trap (see forms-battleonly-direction-2026-09-14.json): Showdown's
  // PLAIN "minior" key (baseForme "Red") holds the exposed-Core stats and is
  // this species' Showdown-canonical/default entry; "miniormeteor" is the
  // one flagged battleOnly there. Bulbapedia settles the real direction the
  // other way (Meteor = outside-battle default, matching PokeAPI's own
  // species.varieties is_default flag on minior-red-meteor) -- so the NEW
  // row here is battleOnly:true using PokeAPI slug "minior-red" (the "Red"
  // Core representative) mapped to Showdown's plain "minior" key.
  "minior-red": "minior",
  // rockruff-own-tempo: Own Tempo has no separate Showdown forme entry --
  // it is ability slot "S" on the BASE "rockruff" pokedex key (types/stats
  // identical across all of Rockruff's ability variants, so sourcing
  // types/stats from the base entry is correct; see the ability override at
  // ROCKRUFF_OWN_TEMPO_FORCE_POKEAPI_ABILITIES for why the ability list
  // itself does NOT come from this same chain lookup).
  "rockruff-own-tempo": "rockruff"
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
// M16b-A -- every remaining non-registry PokeAPI variety (species 1-1025)
// whose current types, stats or abilities (as (slot,name,isHidden) triples)
// differ from its species default, classified programmatically per plan
// pokedex-m16b-alternate-formes.md G1, reconciled against the M16b-0 Opus
// fact review (scratchpad m16b-0/REVIEW.md, 2026-09-14 -- see the counts
// table in that review's section 1.2). Kind is ALWAYS "alternate"; battleOnly
// is a boolean flag on top of it (never a separate `kind` value), matching
// the M16b-A brief.
//
// Final reconciled counts: 53 alternate + 21 battleOnly = 74 new rows
// (down from the raw classification pass's 82 = 62 alternate + 20
// battleOnly, after 3 documented judgment corrections the review required):
//   - Minior: the 7 "Core" colour PokeAPI varieties are the SAME data
//     (Showdown itself flags 6 of them `isCosmeticForme: true` off a single
//     `minior` entry) -- collapsed to ONE battleOnly row (minior-red) + 6
//     cosmetic dupes, not 7 separate alternate rows. (alternate -7,
//     battleOnly +1, cosmetic +6)
//   - Zygarde: zygarde-10 and zygarde-10-power-construct are the SAME stats,
//     differing only in ability slot (Aura Break vs Power Construct) --
//     Showdown's own pinned `zygarde10` entry already merges both abilities
//     into one entry (`abilities: {0:"Aura Break", S:"Power Construct"}`),
//     so this repo ships ONE row, not two. zygarde-50-power-construct is an
//     ability-only duplicate of the BASE species (not a distinct forme) and
//     is dropped entirely. (alternate -2, cosmetic +2)
//   - Cherrim Sunshine: DROPPED. It has no PokeAPI variety at all (species
//     421 has exactly one) -- Bulbapedia "Cherrim (Pokémon)" revid 4619731
//     confirms its stats differ from Overcast ONLY in Pokémon Legends:
//     Arceus (neither PokeAPI nor the pinned Showdown SHA model this; in
//     every other game the two forms share identical base stats, matching
//     what PokeAPI reports). A hand-curated PLA-only override was judged out
//     of scope for this pass per the review's offered alternative; disclosed
//     here rather than silently omitted.
//
// Two rows are real, distinct, in-battle-triggered PokeAPI varieties with NO
// sprite/visual difference from their base form -- ability-only distinctions
// Bulbapedia documents as separate "internal" forms (not a G1 data-diff on
// types/stats, only ability) -- flagged `visuallyIdentical: true` so M16b-C's
// grid does not render two identical sprites:
//   - greninja-battle-bond (Bulbapedia "Greninja (Pokémon)" revid 4628688:
//     "Greninja with the Ability Battle Bond are treated internally as a
//     distinct form.")
//   - rockruff-own-tempo (Bulbapedia "Rockruff (Pokémon)" revid 4619727:
//     "...Rockruff with the Ability Own Tempo... [is] internally considered
//     to be a distinct form.")
// ---------------------------------------------------------------------------
const M16B_EXCLUDE_TOTEM_CAP_COSPLAY_ETERNAMAX = (slug) =>
  slug.includes("totem") || slug.includes("-cap") || slug === "pikachu-cosplay" || slug === "eternatus-eternamax";

// Minior: collapse the 7 Core-colour varieties to one battleOnly row.
const MINIOR_CORE_NONREPRESENTATIVE_COLOURS = ["minior-orange", "minior-yellow", "minior-green", "minior-blue", "minior-indigo", "minior-violet"];
const MINIOR_CORE_REPRESENTATIVE = "minior-red";

// Zygarde: ship one merged 10% Forme row; drop the ability-variant duplicates.
const ZYGARDE_DROP_DUPLICATE_VARIETIES = ["zygarde-10-power-construct", "zygarde-50-power-construct"];

// Squawkabilly: Blue Plumage is byte-identical to the Green default (Guts);
// Yellow/White carry hidden Sheer Force. (REVIEW.md 1.3)
const SQUAWKABILLY_COSMETIC_VARIETIES = ["squawkabilly-blue-plumage"];

// Cherrim has no PokeAPI variety at all -- nothing to exclude from the walk,
// documented above for context only.

const VISUALLY_IDENTICAL_ALTERNATE_SLUGS = new Set(["greninja-battle-bond", "rockruff-own-tempo"]);

// rockruff-own-tempo has NO separate Showdown forme entry -- Own Tempo is
// folded into the BASE "rockruff" pokedex key as a 4th ability slot
// (`abilities: {0:"Keen Eye",1:"Vital Spirit",H:"Steadfast",S:"Own Tempo"}`,
// confirmed live at the pinned SHA). Types/stats for this row therefore come
// from the "rockruff" chain snapshot like any other row, but the ABILITY
// list cannot come from a generic per-showdownId lookup (that would also
// pull in the other 3 abilities) -- it is pinned directly to PokeAPI's
// current ability list for every applicable gen (Own Tempo Rockruff has no
// documented historical ability change, unlike the Hisui-forme hidden
// ability retcons the M16 chain-walk rule exists to guard against; there is
// also no separate Showdown key to source a per-gen history from).
const ROCKRUFF_OWN_TEMPO_FORCE_POKEAPI_ABILITIES = "rockruff-own-tempo";

// zygarde-10: Showdown's pinned `zygarde10` entry already merges BOTH
// abilities (Aura Break + Power Construct) at every gen it exists (verified
// live) -- this row always sources abilities from the Showdown chain, never
// PokeAPI's per-variety current list (which only carries one of the two).
// Post-review fix (item 2): darmanitan-zen and darmanitan-galar-zen's gen9
// row previously fell through to the "gen===9 && PokeAPI current abilities
// non-empty" shortcut, and PokeAPI's per-variety ability list for BOTH
// Zen Mode varieties mirrors the SPECIES list (Sheer Force / Zen Mode(H)
// for Unovan, Gorilla Tactics / Zen Mode(H) for Galarian) instead of the
// forme's own single ability -- a Darmanitan in Zen Mode necessarily has
// the Zen Mode ability; Sheer Force/Gorilla Tactics belong to Standard
// Mode. Confirmed both wrong independently: Bulbapedia "Darmanitan
// (Pokémon)" revid 4610781 gives every Zen Mode row `ab=Zen Mode` only,
// and Showdown's pinned-SHA `darmanitanzen`/`darmanitangalarzen` entries
// both read `abilities: {0: "Zen Mode"}` at gen 8 AND gen 9 (no gen9 mod
// override exists for either, so the current/master entry already IS the
// gen9 value) -- forcing the Showdown chain at every gen (never the
// PokeAPI-current shortcut) is correct for both rows, not just one.
const FORCE_SHOWDOWN_ABILITIES_ALL_GENS = new Set(["zygarde-10", "darmanitan-zen", "darmanitan-galar-zen"]);

// Post-review fix (item 7): Showdown's slot "S" (its own special/event-only
// ability slot) must never be silently promoted into a real 3rd/4th
// ability -- see the SLOT_S_ALLOWLIST comment at its point of use in
// buildGenFiles for the full citation trail. zygarde-10 is the one row
// that legitimately carries two non-hidden abilities this way (Bulbapedia
// presents "Aura Break or Power Construct" as two real abilities, not a
// hidden pair); rockruff-own-tempo needs no entry here because it never
// reaches the branch that reads slot letters at all (forcePokeapiAbilities
// takes it first).
const SLOT_S_ALLOWLIST = ["zygarde-10"];

// Coordinator ruling (post-review message, supersedes the earlier "drop
// Cherrim" call in this file's header comment): model cherrim-sunshine as a
// battleOnly + dataIdentical row using a NEW optional registry field,
// `formId` -- the PokeAPI pokemon-FORM id (10038), carried alongside the
// ordinary `pokemonId` (421, Cherrim's own, since cherrim-sunshine has no
// separate pokemon variety -- confirmed live: species 421 has exactly one
// PokeAPI variety, and GET /pokemon-form/cherrim-sunshine points its
// `pokemon` link back at /pokemon/421/). types/stats/abilities are sourced
// normally through the Showdown chain via showdownId "cherrimsunshine",
// which DOES exist as its own forme entry there (`battleOnly: "Cherrim"`,
// identical baseStats/abilities to the base `cherrim` entry at the pinned
// SHA) -- so buildGenFiles needs no special-case for this row beyond
// resolving `pokemon(row.slug)` correctly (see the dedicated fetch below;
// row.slug stays "cherrim-sunshine" for display/label purposes, but genfile
// building must fetch pokemon/421, not a nonexistent pokemon/cherrim-sunshine).
// Post-review fix (item 3): the blanket `dataIdentical: true` above was
// WRONG for one shipped game. Bulbapedia "Cherrim (Pokémon)" revid
// 4619731, verbatim: "In [[Pokémon Legends: Arceus]] only, Sunshine Form
// has different base stats from Overcast Form (to account for the lack of
// {{a|Flower Gift}} due to the game not featuring {{Abilities}}). In all
// other games, Overcast Form and Sunshine Form have the same base stats."
// -- followed by {{BaseStats|type=Grass|HP=70|Attack=90|Defense=70|SpAtk=87|
// SpDef=117|Speed=85}} (vs 70/60/70/87/78/85 everywhere else, including
// this row's own gen4-9 chain data, which is correct for every OTHER
// game). `dataIdentical` is therefore scoped with a new optional field,
// `dataIdenticalExcept` (a list of game ids where the claim does NOT
// hold), and the PLA-only stat block itself lives in a new
// src/data/forms/overrides/legends-arceus.json (same shape/precedent as
// the existing overrides/legends-za.json Bulbapedia-only `species`
// entries), never touching gen4-9.json (those remain correct for every
// non-PLA game).
async function buildCherrimSunshineRow() {
  const form = await pokemonForm("cherrim-sunshine");
  const gen = await versionGroupGen(form.version_group.name);
  return {
    slug: "cherrim-sunshine",
    pokemonId: 421,
    formId: form.id,
    speciesId: 421,
    kind: "alternate",
    battleOnly: true,
    dataIdenticalExcept: ["legends-arceus"],
    showdownId: "cherrimsunshine",
    introducedGen: gen,
    introducedVersionGroup: form.version_group.name,
    label: { key: "sunshineForm" }
  };
}

// Legends: Arceus override for cherrim-sunshine (item 3) -- Bulbapedia-only,
// no Showdown source exists (the pinned SHA has no Legends: Arceus mod at
// all, matching legends-za.json's own `species` pattern for the same
// "PokeAPI/Showdown are both silent, Bulbapedia is the only source"
// situation).
async function buildLegendsArceusOverrides() {
  return {
    source: {
      note: "Legends: Arceus (PLA) has no mod file in the pinned Pokemon Showdown SHA at all (Showdown does not model PLA's battle system) -- this override is asserted directly from Bulbapedia, the same pattern overrides/legends-za.json already uses for its own `species` entries (Medicham/Meditite)."
    },
    rows: [
      {
        slug: "cherrim-sunshine",
        speciesId: 421,
        stats: { hp: 70, atk: 90, def: 70, spa: 87, spd: 117, spe: 85 },
        source: {
          title: "Cherrim (Pokémon)",
          revid: 4619731,
          quote: "In [[Pokémon Legends: Arceus]] only, Sunshine Form has different base stats from Overcast Form (to account for the lack of {{a|Flower Gift}} due to the game not featuring {{Abilities}}). In all other games, Overcast Form and Sunshine Form have the same base stats.",
          statBlockQuote: "{{BaseStats\n|type=Grass\n|HP=70\n|Attack=90\n|Defense=70\n|SpAtk=87\n|SpDef=117\n|Speed=85}}"
        }
      }
    ]
  };
}

async function buildExtraAlternateBattleOnlyRows(alreadyRegisteredSlugs) {
  const rows = [];
  const cosmeticRows = []; // documented, not registered -- returned for cosmetic-forms.json
  const excludedCounts = { totem: 0, capCosplay: 0, eternamax: 0 };

  for (let speciesId = 1; speciesId <= 1025; speciesId++) {
    const sp = await speciesData(speciesId);
    if (sp.varieties.length <= 1) continue;
    const defaultVariety = sp.varieties.find((v) => v.is_default);
    const defaultPk = await pokemon(defaultVariety.pokemon.name);
    const defaultTypes = defaultPk.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name).join("/");
    const defaultAbilities = defaultPk.abilities.map((a) => `${a.slot}:${a.ability.name}:${a.is_hidden}`).sort().join("|");
    const defaultStats = defaultPk.stats.map((s) => `${s.stat.name}=${s.base_stat}`).sort().join(",");

    for (const v of sp.varieties) {
      if (v.is_default) continue;
      const slug = v.pokemon.name;
      if (alreadyRegisteredSlugs.has(slug)) continue; // already a registry row (regional/partner/alternate/mega/etc.)
      if (ZYGARDE_DROP_DUPLICATE_VARIETIES.includes(slug)) {
        // Ability-variant duplicates of an already-shipped row (zygarde-10)
        // or the base species (zygarde-50-power-construct) -- documented as
        // cosmetic per the review's ruling (cosmetic +2), not silently
        // dropped.
        cosmeticRows.push({
          slug, speciesId,
          reason: slug === "zygarde-10-power-construct"
            ? "ability-variant-duplicate-of-zygarde-10-merged-row"
            : "ability-variant-duplicate-of-base-species-zygarde-50",
          proof: { types: defaultTypes, note: "identical types/stats to its counterpart; differs only in which of Aura Break / Power Construct is listed -- Showdown's own zygarde10 entry already merges both abilities into ONE row (see FORCE_SHOWDOWN_ABILITIES_ALL_GENS)" }
        });
        continue;
      }
      if (M16B_EXCLUDE_TOTEM_CAP_COSPLAY_ETERNAMAX(slug)) {
        if (slug.includes("totem")) excludedCounts.totem++;
        else if (slug === "eternatus-eternamax") excludedCounts.eternamax++;
        else excludedCounts.capCosplay++;
        continue;
      }
      if (MINIOR_CORE_NONREPRESENTATIVE_COLOURS.includes(slug)) {
        cosmeticRows.push({ slug, speciesId, reason: "minior-core-colour-duplicate-of-minior-red", proof: { types: defaultTypes, note: "identical to minior-red (the Core representative); Showdown confirms isCosmeticForme:true" } });
        continue;
      }

      const pk = await pokemon(slug);
      const types = pk.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name).join("/");
      const abilities = pk.abilities.map((a) => `${a.slot}:${a.ability.name}:${a.is_hidden}`).sort().join("|");
      const stats = pk.stats.map((s) => `${s.stat.name}=${s.base_stat}`).sort().join(",");
      const dataIdentical = types === defaultTypes && abilities === defaultAbilities && stats === defaultStats;

      if (SQUAWKABILLY_COSMETIC_VARIETIES.includes(slug)) {
        cosmeticRows.push({ slug, speciesId, reason: "squawkabilly-blue-plumage-identical-to-green-default", proof: { types, abilities: pk.abilities.map((a) => a.ability.name) } });
        continue;
      }

      const formEntry = pk.forms[0];
      const form = await pokemonForm(formEntry.name);
      const isMiniorRepresentative = slug === MINIOR_CORE_REPRESENTATIVE;
      const battleOnly = isMiniorRepresentative ? true : Boolean(form.is_battle_only);

      if (!battleOnly && dataIdentical) {
        cosmeticRows.push({ slug, speciesId, reason: "data-identical-to-species-default", proof: { types, abilities: pk.abilities.map((a) => a.ability.name), stats } });
        continue;
      }

      const row = await rowFromSlug(slug, {
        speciesId,
        kind: "alternate",
        battleOnly,
        showdownId: isMiniorRepresentative ? "minior" : undefined
      });
      if (dataIdentical) row.dataIdentical = true; // battle-only + identical data (Mimikyu/Cramorant/Morpeko/Minior-adjacent)
      if (VISUALLY_IDENTICAL_ALTERNATE_SLUGS.has(slug)) row.visuallyIdentical = true;
      // Post-review nit (item 8): minior-red stands for all seven Core
      // colours -- without an explicit link, M16b-C has no way to know the
      // other six exist and render "Core Form" as though Red were the only
      // colour. `cosmeticVariants` names the cosmetic-forms.json slugs that
      // are colour-identical to this row.
      if (isMiniorRepresentative) row.cosmeticVariants = [...MINIOR_CORE_NONREPRESENTATIVE_COLOURS];
      rows.push(row);
    }
  }

  return { rows, cosmeticRows, excludedCounts };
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

// M16b-A (coordinator ruling): Mega Floette can only be Mega Evolved from
// Eternal Flower Floette (the Gen VI event-exclusive variety), never from
// the four regular colour varieties -- a NEW optional registry field,
// `baseForm`, records which non-default variety a battle-form row's base
// actually is, when it is not simply "the species default". Bulbapedia
// "Floette (Pokémon)" documents Eternal Flower Floette as the sole Mega
// Evolution-capable Floette; PokeAPI's floette-mega variety itself carries
// no species/base-variety link at all (a flat `pokemon` entity), so this is
// asserted directly rather than derived.
//
// Post-review addition (2026-09-14, M16b-C found duplicate "Mega Meowstic"
// rows): meowstic-female-mega ALSO needs a baseForm -- meowstic-female,
// not the species default (meowstic-male) -- since PokeAPI/Showdown split
// Mega Meowstic into two varieties purely by gender-of-origin (see the
// fixture note below: Mega Evolution itself is NOT gender-exclusive here,
// unlike Floette; only the SPLIT is gender-based). meowstic-male-mega is
// deliberately left OUT of this map: its base IS the species default
// (meowstic-male, PokeAPI's is_default variety), so per this map's own
// convention ("only when the base is NOT the species default") it carries
// no baseForm field at all -- the same as every other non-gender-split
// mega row. Every citation lives in
// scripts/fixtures/forms-baseform-2026-09-14.json (title/revid/verbatim
// quote for both rows, including the documented reasoning for
// meowstic-male-mega's no-field choice).
const BASE_FORM_OVERRIDES = {
  "floette-mega": "floette-eternal",
  "meowstic-female-mega": "meowstic-female"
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
      if (BASE_FORM_OVERRIDES[slug]) row.baseForm = BASE_FORM_OVERRIDES[slug];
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
  const output = { 3: [], 4: [], 5: [], 6: [], 7: [], 8: [], 9: [] };
  for (const row of nonGmax) {
    // A row with `formId` (cherrim-sunshine) has no /pokemon/{slug} endpoint
    // of its own -- fetch its pokemonId's real pokemon entity instead.
    const pk = row.formId ? await pokemon(String(row.pokemonId)) : await pokemon(row.slug);
    const pokeapiCurrentAbilities = currentAbilitiesFor(pk);
    const pokeapiCurrentTypes = pk.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name);

    // M16b-A: two documented per-row overrides to the general ability rule
    // above (see the comment above ROCKRUFF_OWN_TEMPO_FORCE_POKEAPI_ABILITIES
    // and buildExtraAlternateBattleOnlyRows for why):
    //   - rockruff-own-tempo: Showdown folds Own Tempo into the BASE
    //     "rockruff" key alongside 3 other abilities that do NOT belong to
    //     this row -- a generic per-showdownId lookup would wrongly pull in
    //     all four, so this row ALWAYS uses PokeAPI's current (single)
    //     ability list instead of the chain snapshot's `abilities` field.
    //   - zygarde-10: Showdown's pinned `zygarde10` entry already merges
    //     BOTH abilities (Aura Break + Power Construct) into one entry at
    //     every gen it exists (verified live) -- this row ALWAYS uses the
    //     Showdown chain (never the gen9-PokeAPI-current shortcut), since
    //     PokeAPI's own per-variety ability list only carries one of the two.
    const forcePokeapiAbilities = row.slug === ROCKRUFF_OWN_TEMPO_FORCE_POKEAPI_ABILITIES;
    const forceShowdownAbilities = FORCE_SHOWDOWN_ABILITIES_ALL_GENS.has(row.slug);

    for (const gen of [3, 4, 5, 6, 7, 8, 9]) {
      if (row.introducedGen > gen) continue;
      const snap = chain[gen][row.showdownId];
      if (!snap) {
        console.warn(`  [seed-forms] WARNING: no gen${gen} chain snapshot for ${row.slug} (showdownId ${row.showdownId})`);
        continue;
      }
      let abilitiesBySlot; // slot -> Showdown display name OR (pokeapi path) already-a-slug
      let abilitiesArePokeapiSlugs;
      if (forcePokeapiAbilities) {
        abilitiesBySlot = pokeapiCurrentAbilities;
        abilitiesArePokeapiSlugs = true;
      } else if (forceShowdownAbilities) {
        abilitiesBySlot = snap.abilities || {};
        abilitiesArePokeapiSlugs = false;
      } else if (gen === 9 && Object.keys(pokeapiCurrentAbilities).length > 0) {
        abilitiesBySlot = pokeapiCurrentAbilities;
        abilitiesArePokeapiSlugs = true;
      } else {
        // Showdown-sourced (gens 3-8 always; gen 9 fallback when PokeAPI is
        // empty) -- display names, must be converted to PokeAPI slugs below.
        abilitiesBySlot = snap.abilities || {};
        abilitiesArePokeapiSlugs = false;
      }
      const abilities = [];
      for (const [slot, name] of Object.entries(abilitiesBySlot)) {
        // Post-review fix (item 1): Hidden Abilities do not exist before
        // Generation V -- Showdown's pokedex mods keep the "H" slot at
        // every gen because Showdown enforces HA legality in its formats
        // layer, not its pokedex, but this project's own gen<5 data (see
        // seed-gen-data.mjs) never carries one. Without this, gen3/gen4
        // wrongly gave Wormadam Sandy/Trash a second (Gen V Dream World)
        // ability, "Overcoat", four gens before it could exist.
        if (gen < 5 && slot === "H") continue;
        // Post-review fix (item 7): Showdown's slot "S" is its own
        // special/event-only slot, not a real 3rd/4th ability -- promoting
        // it silently would be exactly as wrong as the un-gated Hidden
        // Ability leak above. Two rows genuinely need it (documented,
        // named exceptions): zygarde-10 (Bulbapedia presents "Aura Break or
        // Power Construct" as two real non-hidden abilities on ONE row,
        // already handled by forceShowdownAbilities reaching this same
        // branch) and rockruff-own-tempo (handled entirely via
        // forcePokeapiAbilities above, never reaches this branch). Every
        // OTHER slot-"S" is dropped -- discovered live on
        // basculin-blue-striped's gen5 Showdown entry (S: "Reckless"):
        // Bulbapedia "Basculin (Pokémon)" revid 4626363, verbatim: "Blue-
        // Striped Basculin initially had access to another set of
        // Abilities in Black and White, ... (having Reckless instead of
        // Rock Head). ... Starting with B2W2, Blue-Striped Basculin's
        // first Ability was changed to Rock Head." Reckless REPLACED Rock
        // Head in Black/White and was retired at B2W2 -- it never
        // coexisted with Rock Head as a real 4th ability the way this
        // project's single gen5.json bucket (which covers Generation V as
        // a whole, Black/White + Black 2/White 2, matching every other
        // gen bucket's one-file-per-generation granularity) would imply if
        // slot S were kept. gen5.json therefore carries the POST-B2W2
        // (rock-head/adaptability/mold-breaker(H)) state, consistent with
        // how this project's Showdown-chain-derived gen buckets already
        // represent "current knowledge as of the pinned commit" rather
        // than a version-group-by-version-group history within one gen.
        if (slot === "S" && !SLOT_S_ALLOWLIST.includes(row.slug)) continue;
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
// M18-5 -- final override pass: applies the M16-adjudicated ability pins
// (scripts/fixtures/forms-ability-pins-2026-09-13.json `correctedFromShowdown`)
// over whatever buildGenFiles's chain-walk/PokeAPI-current derivation just
// produced for gen9. This exists because, at the pinned SHOWDOWN_SHA (see
// scripts/lib/gen-config.mjs's comment there), Showdown's data/pokedex.ts
// still gives these 5 Z-A Mega formes their PRECEDING Mega's ability instead
// of their own real one (absol-mega-z/garchomp-mega-z/lucario-mega-z inherit
// their non-Z Mega's ability; golisopod-mega/baxcalibur-mega inherit their
// base species' ability) -- Bulbapedia's species-INFOBOX `abilitym`/
// `abilitym2` lines say otherwise for all 5 (M16 fixture, cited per-row).
// Re-running the fixture's own ability-name -> PokeAPI-slug resolution (the
// same showdownAbilityNameToSlug helper every other ability in this file
// goes through) keeps this pass honest against a live ability index rather
// than hardcoding the already-known slugs.
//
// Runs AFTER buildGenFiles so it always wins regardless of which upstream
// path (Showdown chain vs PokeAPI-current) produced the pre-override gen9
// value; only touches genFiles[9] (the fixture is gen9/Z-A-Mega-only by
// construction -- every entry's slug is one of the 5 rows above).
//
// gen9.json's on-disk shape is a plain top-level array (JSON.stringify(rows)),
// not an object -- there is no existing `_meta`/provenance object anywhere in
// this seeder's output to add an `abilityPinsApplied` field to, and inventing
// one here would break every consumer that treats gen9.json as a bare
// Array<Row> (src/data/forms/*.json's shape is load-bearing, see
// docs/DATA-SOURCES.md). So provenance is recorded as a console log line
// only (`abilityPinsApplied: [...]`, matching the plan's own fallback:
// "otherwise log only and say so") -- verify-forms.mjs's new structural
// check (section 16) instead asserts this function exists, is imported off
// the fixture file, and is actually called, so a silently-deleted override
// pass still fails the gate even though nothing on disk records it.
// Exported (not called by any other project script yet) so
// scripts/verify-forms.mjs's structural gate can unit-drive it directly
// against a synthetic row set, rather than trusting only a source-text
// regex -- see that gate's section 16.
export async function applyAbilityPinsOverride(genFiles) {
  const fixture = JSON.parse(readFileSync(join(FIXTURES_DIR, "forms-ability-pins-2026-09-13.json"), "utf8"));
  const gen9BySlug = new Map(genFiles[9].map((r) => [r.slug, r]));
  const applied = [];
  for (const entry of fixture.correctedFromShowdown) {
    const row = gen9BySlug.get(entry.slug);
    if (!row) {
      console.warn(`  [seed-forms] WARNING: ability-pins fixture entry "${entry.slug}" has no gen9 row to override against -- skipped`);
      continue;
    }
    const before = JSON.stringify(row.abilities);
    // Opus review note: this pass replaces the WHOLE abilities array with
    // one non-hidden entry -- correct today because all 5 pinned rows are
    // adjudicated (Bulbapedia infobox `abilitym`/`abilitym2`) to have
    // exactly one non-hidden Mega ability and no hidden slot (Baxcalibur-
    // Mega included: its citedAbility is Thermal Exchange only, dropping
    // Showdown's extra Ice Body -- see forms-ability-pins-2026-09-13.json's
    // own note on that row). If a FUTURE fixture entry ever needs a hidden
    // ability alongside the pinned non-hidden one, this single-entry
    // overwrite would silently drop it -- guarded below so that case is a
    // loud failure, not a silent data loss, until this function is
    // extended to carry a hidden slot too.
    if (row.abilities.length > 1) {
      throw new Error(`seed-forms: ability-pins override for "${entry.slug}" expected the pre-pin row to carry at most 1 ability entry, found ${row.abilities.length} (${JSON.stringify(row.abilities)}) -- this override pass only writes a single non-hidden ability and would silently drop the rest; extend applyAbilityPinsOverride to handle a hidden slot before proceeding`);
    }
    const pinnedSlug = await showdownAbilityNameToSlug(entry.citedAbility);
    row.abilities = [{ name: pinnedSlug, isHidden: false }];
    applied.push(entry.slug);
    console.log(`  [seed-forms] ability pin applied: ${entry.slug} ${before} -> ${JSON.stringify(row.abilities)} (Bulbapedia "${entry.bulbapediaTitle}" revid ${entry.revid})`);
  }
  console.log(`[seed-forms] abilityPinsApplied (${applied.length}/${fixture.correctedFromShowdown.length}): ${JSON.stringify(applied)} (fixture: forms-ability-pins-2026-09-13.json)`);
  return applied;
}

// M18-5 (coordinator amendment) -- registry-wide baseForm override pass,
// driven directly off the two cited fixtures verify-forms.mjs already
// merges into its own EXPECTED_BASE_FORM_ROWS (forms-baseform-2026-09-14.json:
// floette-mega, meowstic-female-mega; forms-baseform-2026-09-15.json:
// urshifu-rapid-strike-gmax, toxtricity-low-key-gmax).
//
// BASE_FORM_OVERRIDES above (a hand-maintained slug->value map applied
// inline inside buildBattleForms, for mega/primal/gigantamax rows alike)
// already derives floette-mega and meowstic-female-mega correctly -- that
// mechanism is untouched. It was NEVER given entries for the two
// gigantamax rows, though (nothing else in this file adds baseForm to a
// gigantamax-kind row), which is exactly the gap a real re-seed exposed:
// registry.json shipped urshifu-rapid-strike-gmax/toxtricity-low-key-gmax
// with baseForm (added by hand alongside M18-2/M18-3's registry.ts changes,
// per the citations already sitting in forms-baseform-2026-09-15.json), but
// nothing in the seeder reproduced it.
//
// Rather than hand-add two more entries to BASE_FORM_OVERRIDES (a second,
// undated, uncited place the same 4 slug->value pairs would need to be kept
// in sync), this pass makes the two fixture files themselves the single
// source of truth for every baseForm row: it applies BOTH fixtures' values
// to the registry, unconditionally, right after the registry is fully
// assembled. For floette-mega/meowstic-female-mega this is a no-op
// (BASE_FORM_OVERRIDES already set the identical value -- verified
// idempotent, see report) since the fixture and that map agree by
// construction (verify-forms.mjs already asserts they agree); for the two
// gigantamax rows this is what actually derives the field.
export async function applyBaseFormPins(registry) {
  const fixture1 = JSON.parse(readFileSync(join(FIXTURES_DIR, "forms-baseform-2026-09-14.json"), "utf8"));
  const fixture2 = JSON.parse(readFileSync(join(FIXTURES_DIR, "forms-baseform-2026-09-15.json"), "utf8"));
  const fixtureRows = { ...fixture1.rows, ...fixture2.rows };
  const bySlug = new Map(registry.map((r) => [r.slug, r]));
  const applied = [];
  for (const [slug, entry] of Object.entries(fixtureRows)) {
    const row = bySlug.get(slug);
    if (!row) {
      console.warn(`  [seed-forms] WARNING: baseForm fixture entry "${slug}" has no registry row to override against -- skipped`);
      continue;
    }
    const before = row.baseForm;
    row.baseForm = entry.baseForm;
    applied.push(slug);
    const changedNote = before === entry.baseForm ? "(unchanged, already correct)" : `${before ?? "(none)"} -> ${entry.baseForm}`;
    console.log(`  [seed-forms] baseForm pin applied: ${slug} ${changedNote} (Bulbapedia "${entry.title}" revid ${entry.revid})`);
  }
  console.log(`[seed-forms] baseFormPinsApplied (${applied.length}/${Object.keys(fixtureRows).length}): ${JSON.stringify(applied)} (fixtures: forms-baseform-2026-09-14.json, forms-baseform-2026-09-15.json)`);
  return applied;
}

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
  const alternateBase = regionalPartnerAlternate.filter((r) => r.kind === "alternate");

  console.log("Building M16b-A extra alternate/battleOnly registry rows ...");
  const alreadyRegisteredSlugs = new Set([
    ...regional.map((r) => r.slug), ...partner.map((r) => r.slug), ...alternateBase.map((r) => r.slug),
    ...battleForms.mega.map((r) => r.slug), ...battleForms.primal.map((r) => r.slug), ...battleForms.gigantamax.map((r) => r.slug)
  ]);
  const extra = await buildExtraAlternateBattleOnlyRows(alreadyRegisteredSlugs);
  const cherrimSunshine = await buildCherrimSunshineRow();
  const alternate = [...alternateBase, ...extra.rows, cherrimSunshine];
  const extraBattleOnlyCount = extra.rows.filter((r) => r.battleOnly).length;
  console.log(`M16b-A extra rows: ${extra.rows.length} (battleOnly ${extraBattleOnlyCount}, alternate-not-battle ${extra.rows.length - extraBattleOnlyCount}); ` +
    `cosmetic (documented only) ${extra.cosmeticRows.length}; excluded totem ${extra.excludedCounts.totem}, cap/cosplay ${extra.excludedCounts.capCosplay}, eternamax ${extra.excludedCounts.eternamax}`);

  const KIND_ORDER = { regional: 0, partner: 1, alternate: 2, mega: 3, primal: 4, gigantamax: 5 };
  const registry = [...regional, ...partner, ...alternate, ...battleForms.mega, ...battleForms.primal, ...battleForms.gigantamax]
    .sort((a, b) => (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) || (a.speciesId - b.speciesId) || a.slug.localeCompare(b.slug));

  console.log(`Registry: ${registry.length} rows ` +
    `(regional ${regional.length}, partner ${partner.length}, alternate ${alternate.length}, ` +
    `mega ${battleForms.mega.length}, primal ${battleForms.primal.length}, gigantamax ${battleForms.gigantamax.length})`);

  console.log("Applying M18-5 baseForm pins pass (forms-baseform-2026-09-14.json + forms-baseform-2026-09-15.json) ...");
  await applyBaseFormPins(registry);

  console.log("Building per-gen data files (gens 3-9) ...");
  const genFiles = await buildGenFiles(registry, chain);

  console.log("Applying M18-5 ability-pins override pass (forms-ability-pins-2026-09-13.json) ...");
  await applyAbilityPinsOverride(genFiles);

  console.log("Building Legends: Z-A overrides ...");
  const zaOverrides = await buildZAOverrides();

  console.log("Building Legends: Arceus overrides ...");
  const arceusOverrides = await buildLegendsArceusOverrides();

  console.log("Building cosmetic-forms.json (documented, not rendered) ...");
  const cosmeticForms = {
    _purpose: "M16b-A: PokeAPI varieties with data (types/stats/abilities) identical to their species default -- or, for the two rows without a separate variety noted below, identical across the forms they carry on one variety. Documented for audit, never rendered as a distinct forme.",
    generatedAt: "2026-09-14",
    rows: extra.cosmeticRows
  };

  writeOut(join(OUT_DIR, "registry.json"), JSON.stringify(registry, null, 2) + "\n", DRY_RUN);
  for (const gen of [3, 4, 5, 6, 7, 8, 9]) {
    writeOut(join(OUT_DIR, `gen${gen}.json`), JSON.stringify(genFiles[gen], null, 2) + "\n", DRY_RUN);
    console.log(`gen${gen}.json: ${genFiles[gen].length} rows`);
  }
  writeOut(join(OUT_DIR, "overrides", "legends-za.json"), JSON.stringify(zaOverrides, null, 2) + "\n", DRY_RUN);
  writeOut(join(OUT_DIR, "overrides", "legends-arceus.json"), JSON.stringify(arceusOverrides, null, 2) + "\n", DRY_RUN);
  writeOut(join(OUT_DIR, "cosmetic-forms.json"), JSON.stringify(cosmeticForms, null, 2) + "\n", DRY_RUN);

  console.log("Done.");
}

// M18-5: guarded so verify-forms.mjs can `import { applyAbilityPinsOverride }
// from "./seed-forms.mjs"` (section 16's unit-drive check) without that
// import itself triggering a full network-fetching seed run as a side
// effect -- main() only runs when this file is the actual entry point
// (`npm run seed:forms` / a direct `node scripts/seed-forms.mjs` invocation).
const isDirectRun = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isDirectRun) {
  main().catch((err) => handleSeedResult(err, DRY_RUN));
}
