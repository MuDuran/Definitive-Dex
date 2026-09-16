// M16-A gate: validates src/data/forms/registry.json, gen{6,7,8,9}.json and
// overrides/legends-za.json.
//
// REVIEW FIX ROUND 2 (Opus 5 review, 2026-09-13): this gate was previously
// self-referential (it read the exact cache entries scripts/seed-forms.mjs
// itself wrote, so a poisoned/wrong cache entry that made it into the
// committed data would pass silently -- docs/HANDOFF.md's "self-referential-
// gate lesson, twice"). Fixed by giving every network call ITS OWN cache key
// prefix (`verify-forms-...`, never seed-forms.mjs's `pokemon-<slug>` /
// `showdown-pokedex` keys) and its OWN from-scratch Showdown parser (not
// imported from seed-forms.mjs). Also added: full gen6-8 type/stat/ability
// gating via an independent chain re-derivation (previously coverage-only),
// an explicit past_abilities pin for the 5 documented Hisui formes, a
// verbatim assertion of the Z-A override's 18 stat values against a fresh
// fetch of the pinned mod file, ability-pins-fixture value cross-checks,
// and a pt-BR "quote must contain the shipped string" content guard.
//
// Run with: npm run verify:forms (supports --offline)

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOWDOWN_SHA } from "./lib/gen-config.mjs";
import { CACHE_DIR, fetchTextCached, fetchJsonCached } from "./lib/cache.mjs";
// M18-5 section 16: the ONE deliberate exception to this file's own
// no-self-reference rule above -- applyAbilityPinsOverride is unit-driven
// directly (not re-implemented) so a change to its actual behavior is
// caught, not just a change to a source-text regex. This import is safe
// against the "self-referential gate" failure mode the header comment
// warns about because the function takes no network/cache dependency of
// its own beyond the shared, independently-fetched PokeAPI ability index
// and the static fixture file (both content-addressed, not seed-forms.mjs's
// own derived output) -- see section 16 below, which drives it against a
// synthetic row set this gate constructs itself, never against
// seed-forms.mjs's cached pokemon-* entries. Importing this module does
// NOT trigger a full seed run: seed-forms.mjs guards its own main() behind
// an entry-point check for exactly this reason.
import { applyAbilityPinsOverride, applyBaseFormPins } from "./seed-forms.mjs";

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";
const __dirname = dirname(fileURLToPath(import.meta.url));
const FORMS_DIR = join(__dirname, "..", "src", "data", "forms");
const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;
const API = "https://pokeapi.co/api/v2";
const BULBA_API = "https://bulbapedia.bulbagarden.net/w/api.php";
const UA = "DefinitiveDex/M16 (contact: s0ckzz@gmail.com)";

let failures = 0;
let checksRun = 0;
function ok(label) { checksRun++; console.log(`  OK  ${label}`); }
function fail(label, detail) { checksRun++; failures++; console.log(`FAIL  ${label}${detail ? " -- " + detail : ""}`); }

function readJson(path) { return JSON.parse(readFileSync(path, "utf8")); }

// ---------------------------------------------------------------------------
// Independent network layer -- distinct cache-key prefix from seed-forms.mjs
// on every single call, so this gate can never silently replay the seeder's
// own (possibly wrong/poisoned) cache entries.
// ---------------------------------------------------------------------------
async function vfPokemon(slug) {
  return fetchJsonCached(`${API}/pokemon/${slug}`, `verify-forms-pokemon-${slug}`);
}
async function vfShowdownPokedex() {
  return fetchTextCached(`${RAW_BASE}/pokedex.ts`, "verify-forms-showdown-pokedex", CACHE_DIR, { tolerate404: false });
}
async function vfShowdownMod(gen) {
  return fetchTextCached(`${RAW_BASE}/mods/${gen}/pokedex.ts`, `verify-forms-showdown-mods-${gen}-pokedex`, CACHE_DIR, { tolerate404: true });
}
async function vfAbilityIndex() {
  const data = await fetchJsonCached(`${API}/ability?limit=500`, "verify-forms-ability-index");
  return new Set(data.results.map((r) => r.name));
}
async function vfBulbapediaWikitext(title) {
  const url = new URL(BULBA_API);
  url.searchParams.set("action", "query");
  url.searchParams.set("prop", "revisions");
  url.searchParams.set("titles", title);
  url.searchParams.set("rvprop", "ids|content");
  url.searchParams.set("rvslots", "main");
  url.searchParams.set("format", "json");
  const key = `verify-forms-bulba-${title.replace(/[^a-z0-9]/gi, "_")}`;
  const cached = await fetchJsonCached(url.toString(), key).catch(() => null);
  let data = cached;
  if (!data) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    data = await res.json();
  }
  const page = Object.values(data.query.pages)[0];
  const rev = page?.revisions?.[0];
  return rev ? { revid: rev.revid, wikitext: rev.slots.main["*"] } : null;
}

// Own, from-scratch Showdown pokedex.ts parser -- structurally similar to
// seed-forms.mjs's (both walk a brace-balanced TS object literal, there's
// only one sane way to do that) but written independently for this file,
// against this file's own cache keys.
function vfParseEntries(text) {
  const entries = new Map();
  const re = /\n\t([a-zA-Z0-9]+): \{/g;
  let m;
  while ((m = re.exec(text))) {
    const key = m[1];
    let depth = 1;
    let i = m.index + m[0].length;
    while (depth > 0 && i < text.length) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") depth--;
      i++;
    }
    entries.set(key, text.slice(m.index + m[0].length, i - 1));
  }
  return entries;
}
function vfField(body, name) {
  const m = new RegExp(`\\b${name}:\\s*"([^"]*)"`).exec(body);
  return m ? m[1] : undefined;
}
function vfNum(body) {
  const m = /\bnum:\s*(-?\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}
function vfTypes(body) {
  const m = /types:\s*\[([^\]]*)\]/.exec(body);
  if (!m) return undefined;
  return m[1].split(",").map((s) => s.trim().replace(/"/g, "")).filter(Boolean);
}
function vfBaseStats(body) {
  const m = /baseStats:\s*\{([^}]+)\}/.exec(body);
  if (!m) return undefined;
  const stats = {};
  const re = /(\w+):\s*(-?\d+)/g;
  let sm;
  while ((sm = re.exec(m[1]))) stats[sm[1]] = Number(sm[2]);
  return stats;
}
function vfAbilities(body) {
  const m = /abilities:\s*\{([^}]+)\}/.exec(body);
  if (!m) return undefined;
  const abilities = {};
  const re = /(\w+):\s*"([^"]+)"/g;
  let am;
  while ((am = re.exec(m[1]))) abilities[am[1]] = am[2];
  return abilities;
}
function vfNameToAbilitySlug(name) {
  return name.trim().toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// ---------------------------------------------------------------------------
// Load committed data
// ---------------------------------------------------------------------------
const registry = readJson(join(FORMS_DIR, "registry.json"));
const genFiles = {
  3: readJson(join(FORMS_DIR, "gen3.json")), 4: readJson(join(FORMS_DIR, "gen4.json")), 5: readJson(join(FORMS_DIR, "gen5.json")),
  6: readJson(join(FORMS_DIR, "gen6.json")), 7: readJson(join(FORMS_DIR, "gen7.json")), 8: readJson(join(FORMS_DIR, "gen8.json")), 9: readJson(join(FORMS_DIR, "gen9.json"))
};
const zaOverrides = readJson(join(FORMS_DIR, "overrides", "legends-za.json"));
const labels = readJson(join(FORMS_DIR, "labels.json"));
const regionalFixture = readJson(join(__dirname, "fixtures", "regional-forms-2026-09-13.json"));
const abilityPinsFixture = readJson(join(__dirname, "fixtures", "forms-ability-pins-2026-09-13.json"));
const zaDebutFixture = readJson(join(__dirname, "fixtures", "forms-za-debut-2026-09-13.json"));

// ===========================================================================
// 1. Row counts per kind, pinned.
// ===========================================================================
// Fix round 1: scope predicate corrected to a Mega/Primal SEGMENT match
// (not just a leading prefix), which also brings in magearna-original-mega,
// tatsugiri-curly/droopy/stretchy-mega, AND meowstic-male-mega/
// meowstic-female-mega (forme "M-Mega"/"F-Mega" -- not named in the
// coordinator's fix-round message, which expected 95; see report). Live
// re-derivation below confirms 97, not 95.
// M16b-A: alternate 2 (M16) + 75 new (74 from buildExtraAlternateBattleOnlyRows
// [53 alternate-not-battle + 21 battleOnly] + 1 cherrim-sunshine) = 77.
const EXPECTED_COUNTS = { regional: 58, partner: 2, alternate: 77, mega: 97, primal: 2, gigantamax: 34 };
const byKind = {};
for (const row of registry) byKind[row.kind] = (byKind[row.kind] || 0) + 1;
for (const [kind, expected] of Object.entries(EXPECTED_COUNTS)) {
  if (byKind[kind] === expected) ok(`registry ${kind} count === ${expected}`);
  else fail(`registry ${kind} count`, `expected ${expected}, got ${byKind[kind] || 0}`);
}
const expectedTotal = Object.values(EXPECTED_COUNTS).reduce((a, b) => a + b, 0);
if (registry.length === expectedTotal) ok(`registry total === ${expectedTotal}`);
else fail("registry total", `expected ${expectedTotal}, got ${registry.length}`);

const byRegion = {};
for (const row of registry.filter((r) => r.kind === "regional")) byRegion[row.region] = (byRegion[row.region] || 0) + 1;
const EXPECTED_REGIONS = { alola: 18, galar: 20, hisui: 16, paldea: 4 };
for (const [region, expected] of Object.entries(EXPECTED_REGIONS)) {
  if (byRegion[region] === expected) ok(`regional/${region} count === ${expected}`);
  else fail(`regional/${region} count`, `expected ${expected}, got ${byRegion[region] || 0}`);
}

const zenRow = registry.find((r) => r.slug === "darmanitan-galar-zen");
if (zenRow && zenRow.battleOnly === true) ok("darmanitan-galar-zen carries battleOnly: true");
else fail("darmanitan-galar-zen battleOnly flag", zenRow ? "missing/false" : "row not found");

// ===========================================================================
// 2. Regional speciesId cross-check against the independent Bulbapedia fixture.
// ===========================================================================
{
  const fixtureIds = {
    alola: new Set(regionalFixture.alolaFormSpeciesIds),
    galar: new Set(regionalFixture.galarFormSpeciesIds),
    hisui: new Set(regionalFixture.hisuiFormSpeciesIds),
    paldea: new Set(regionalFixture.paldeaFormSpeciesIds)
  };
  let bad = 0;
  for (const row of registry.filter((r) => r.kind === "regional")) {
    if (!fixtureIds[row.region]?.has(row.speciesId)) { bad++; console.log(`    mismatch: ${row.slug} speciesId ${row.speciesId} not in fixture region ${row.region}`); }
  }
  if (bad === 0) ok("every regional row's speciesId is in scripts/fixtures/regional-forms-2026-09-13.json");
  else fail("regional speciesId cross-check", `${bad} row(s) not found in independent fixture`);
}

// M16b-A label.key expectations for the 75 new "alternate" rows (independent
// of seed-forms.mjs's M16B_ALTERNATE_LABEL_KEYS -- written fresh here per
// this file's own N2 rule, so a bug in either copy is still caught by
// comparing against registry.json's actual persisted values).
const M16B_LABEL_KEYS = {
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
  "aegislash-blade": "bladeForme",
  "cherrim-sunshine": "sunshineForm"
};

// ===========================================================================
// 3. Registry schema: label.{key} only (no en/pt), displayName shape for
//    battle-form rows, zaDebut shape for mega rows.
// ===========================================================================
{
  let badLabelShape = 0, badDisplayName = 0, badZaDebut = 0, unknownLabelKey = 0;
  for (const row of registry) {
    const labelKeys = Object.keys(row.label || {});
    if (labelKeys.length !== 1 || labelKeys[0] !== "key" || typeof row.label.key !== "string") { badLabelShape++; console.log(`    bad label shape: ${row.slug} -> ${JSON.stringify(row.label)}`); }
    else if (!(row.label.key in labels)) { unknownLabelKey++; console.log(`    unknown label.key: ${row.slug} -> "${row.label.key}"`); }

    const isBattleForm = row.kind === "mega" || row.kind === "primal" || row.kind === "gigantamax";
    if (isBattleForm) {
      const dn = row.displayName;
      if (!dn || typeof dn.en !== "string" || dn.source !== "pokeapi-names-en") { badDisplayName++; console.log(`    bad/missing displayName: ${row.slug}`); }
    } else if (row.displayName) {
      badDisplayName++; console.log(`    unexpected displayName on non-battle-form row: ${row.slug}`);
    }

    if (row.kind === "mega") {
      const isZAEra = row.introducedVersionGroup === "mega-dimension";
      if (isZAEra && row.zaDebut !== "base" && row.zaDebut !== "mega-dimension") { badZaDebut++; console.log(`    bad zaDebut for Z-A-era mega ${row.slug}: ${JSON.stringify(row.zaDebut)}`); }
      if (!isZAEra && row.zaDebut !== null) { badZaDebut++; console.log(`    non-Z-A-era mega ${row.slug} should have zaDebut: null, got ${JSON.stringify(row.zaDebut)}`); }
    } else if ("zaDebut" in row) {
      badZaDebut++; console.log(`    unexpected zaDebut field on non-mega row: ${row.slug}`);
    }
  }
  if (badLabelShape === 0) ok(`every registry row's label is exactly { key } (${registry.length} rows)`);
  else fail("registry label shape", `${badLabelShape} row(s) with wrong shape (must be {key} only, no en/pt)`);
  if (unknownLabelKey === 0) ok("every registry row's label.key exists in labels.json");
  else fail("registry label.key reachability", `${unknownLabelKey} row(s) reference an unknown key`);
  if (badDisplayName === 0) ok("every battle-form row carries displayName{en, source:\"pokeapi-names-en\"}, and no other row does");
  else fail("registry displayName shape", `${badDisplayName} row(s) wrong`);
  if (badZaDebut === 0) ok("every mega row's zaDebut matches the Z-A-era/non-Z-A-era rule");
  else fail("registry zaDebut shape", `${badZaDebut} row(s) wrong`);

  // N2 (re-review fix): assert label.key CORRECTNESS, not just shape/
  // reachability -- an independent kind/region -> expected-key rule
  // (written fresh here, not imported from seed-forms.mjs's labelKeyFor),
  // so e.g. swapping growlithe-hisui's key to "alolanForm" (a value that is
  // itself a perfectly valid, reachable key) is now caught.
  function expectedLabelKeyFor(row) {
    if (row.kind === "regional") {
      if (row.slug === "darmanitan-galar-zen") return "zenMode";
      if (row.slug === "tauros-paldea-combat-breed") return "combatBreed";
      if (row.slug === "tauros-paldea-blaze-breed") return "blazeBreed";
      if (row.slug === "tauros-paldea-aqua-breed") return "aquaBreed";
      if (row.region === "alola") return "alolanForm";
      if (row.region === "galar") return "galarianForm";
      if (row.region === "hisui") return "hisuianForm";
      if (row.region === "paldea") return "paldeanForm";
    }
    if (row.kind === "partner") return row.slug === "pikachu-starter" ? "partnerPikachu" : "partnerEevee";
    if (row.kind === "alternate") {
      if (row.slug === "basculin-white-striped") return "whiteStripedForm";
      if (row.slug === "ursaluna-bloodmoon") return "bloodmoon";
      if (M16B_LABEL_KEYS[row.slug]) return M16B_LABEL_KEYS[row.slug];
      return null;
    }
    if (row.kind === "mega") return row.showdownId.endsWith("megaz") ? "megaEvolutionZ" : "megaEvolution";
    if (row.kind === "primal") return "primalReversion";
    if (row.kind === "gigantamax") return "gigantamax";
    return null;
  }
  let wrongLabelKey = 0;
  for (const row of registry) {
    const expected = expectedLabelKeyFor(row);
    if (row.label?.key !== expected) { wrongLabelKey++; console.log(`    wrong label.key: ${row.slug} has "${row.label?.key}", expected "${expected}"`); }
  }
  if (wrongLabelKey === 0) ok(`every registry row's label.key matches the independent kind/region -> key rule (${registry.length} rows)`);
  else fail("registry label.key correctness", `${wrongLabelKey} row(s) wrong`);

  const labelKeysUsed = new Set(registry.map((r) => r.label.key));
  const REQUIRED_ROW_TARGETED_KEYS = [
    "alolanForm", "galarianForm", "hisuianForm", "paldeanForm",
    "whiteStripedForm", "bloodmoon", "combatBreed", "blazeBreed", "aquaBreed",
    "partnerPikachu", "partnerEevee", "zenMode",
    "megaEvolution", "megaEvolutionZ", "primalReversion", "gigantamax"
  ];
  const missingRowTargets = REQUIRED_ROW_TARGETED_KEYS.filter((k) => !labelKeysUsed.has(k));
  if (missingRowTargets.length === 0) ok(`all ${REQUIRED_ROW_TARGETED_KEYS.length} row-targeted label keys are reached by at least one registry row`);
  else fail("label key reachability (row-targeted set)", `unreached: ${JSON.stringify(missingRowTargets)}`);
}

// ===========================================================================
// 4. zaDebut fixture cross-check: exactly the 49 Z-A-era mega rows, split
//    base/mega-dimension matches the fixture, and the fixture's own count
//    is pinned.
// ===========================================================================
{
  const zaEraRows = registry.filter((r) => r.kind === "mega" && r.introducedVersionGroup === "mega-dimension");
  if (zaEraRows.length === 49) ok("exactly 49 Legends: Z-A-era mega rows (introducedVersionGroup === \"mega-dimension\")");
  else fail("Z-A-era mega row count", `expected 49, got ${zaEraRows.length}`);

  let mismatched = 0;
  for (const row of zaEraRows) {
    const fixtureEntry = zaDebutFixture.rows[row.slug];
    if (!fixtureEntry || fixtureEntry.zaDebut !== row.zaDebut) { mismatched++; console.log(`    zaDebut mismatch: ${row.slug} registry=${row.zaDebut} fixture=${fixtureEntry?.zaDebut}`); }
    if (fixtureEntry && !(fixtureEntry.source?.revid > 4_000_000 && typeof fixtureEntry.source?.quote === "string" && fixtureEntry.source.quote.length > 10)) {
      mismatched++; console.log(`    zaDebut fixture citation implausible for ${row.slug}`);
    }
  }
  if (mismatched === 0) ok("every Z-A-era mega row's zaDebut matches its cited fixture entry, each with a plausible revid+quote");
  else fail("zaDebut fixture cross-check", `${mismatched} mismatch(es)`);

  const baseCount = Object.values(zaDebutFixture.rows).filter((r) => r.zaDebut === "base").length;
  const mdCount = Object.values(zaDebutFixture.rows).filter((r) => r.zaDebut === "mega-dimension").length;
  if (baseCount === 26 && mdCount === 23) ok(`zaDebut fixture split pinned: base=26, mega-dimension=23 (of 49)`);
  else fail("zaDebut fixture split", `expected base=26/mega-dimension=23, got base=${baseCount}/mega-dimension=${mdCount}`);
}

// ===========================================================================
// 5. Live PokeAPI resolution (own cache keys) + is_default check, and
//    displayName verified against a fresh live fetch.
// ===========================================================================
if (OFFLINE) {
  console.log(`SKIPPED (offline): live PokeAPI resolution + is_default + displayName check for all ${registry.length} rows`);
} else {
  let bad = 0, badDisplay = 0;
  for (const row of registry) {
    // M16b-A: a `formId` row (cherrim-sunshine) has no /pokemon/{slug}
    // endpoint of its own -- it is a pokemon-FORM on an existing pokemon
    // (pokemonId). Resolve it via /pokemon-form/{slug} + confirm that form
    // points back at the row's own pokemonId, instead of /pokemon/{slug}.
    if (row.formId) {
      let form;
      try { form = await fetchJsonCached(`${API}/pokemon-form/${row.slug}`, `verify-forms-pokemon-form-${row.slug}`); } catch (e) { bad++; console.log(`    ${row.slug}: fetch failed (${e.message})`); continue; }
      const linkedPokemonId = Number(form.pokemon.url.match(/\/(\d+)\/?$/)[1]);
      if (form.id !== row.formId || linkedPokemonId !== row.pokemonId || !form.is_battle_only) {
        bad++; console.log(`    ${row.slug}: formId=${form.id} (expected ${row.formId}), linkedPokemonId=${linkedPokemonId} (expected ${row.pokemonId}), is_battle_only=${form.is_battle_only}`);
      }
      continue;
    }
    let pk;
    try { pk = await vfPokemon(row.slug); } catch (e) { bad++; console.log(`    ${row.slug}: fetch failed (${e.message})`); continue; }
    const speciesId = Number(pk.species.url.match(/\/(\d+)\/?$/)[1]);
    if (pk.is_default !== false || speciesId !== row.speciesId) { bad++; console.log(`    ${row.slug}: is_default=${pk.is_default}, speciesId=${speciesId}`); }
    if (row.displayName) {
      const formData = await fetchJsonCached(`${API}/pokemon-form/${pk.forms[0].name}`, `verify-forms-pokemon-form-${pk.forms[0].name}`);
      const liveEn = (formData.names.find((n) => n.language.name === "en") || {}).name || null;
      if (liveEn !== row.displayName.en) { badDisplay++; console.log(`    displayName mismatch: ${row.slug} committed="${row.displayName.en}" live="${liveEn}"`); }
    }
  }
  if (bad === 0) ok(`every registry slug resolves live to PokeAPI with is_default=false and matching speciesId (${registry.length} rows)`);
  else fail("live PokeAPI resolution", `${bad} row(s) failed`);
  if (badDisplay === 0) ok("every battle-form row's displayName.en matches a fresh live PokeAPI pokemon-form fetch");
  else fail("displayName live cross-check", `${badDisplay} mismatch(es)`);
}

// ===========================================================================
// 6. Independent re-derivation of the Showdown mega/primal/gmax bijection
//    (own cache key, own parser).
// ===========================================================================
if (OFFLINE) {
  console.log("SKIPPED (offline): independent Showdown pokedex.ts re-derivation of the mega/primal/gmax bijection");
} else {
  const text = await vfShowdownPokedex();
  const entries = vfParseEntries(text);
  const battleForms = [];
  for (const [key, body] of entries) {
    const num = vfNum(body);
    const forme = vfField(body, "forme");
    if (!(num > 0) || !forme) continue;
    if (/(^|-)Mega($|-)/.test(forme) || /(^|-)Primal($|-)/.test(forme) || forme === "Gmax") battleForms.push({ key, num, forme });
  }
  const showdownMegaIds = new Set(battleForms.filter((x) => /(^|-)Mega($|-)/.test(x.forme)).map((x) => x.key));
  const showdownPrimalIds = new Set(battleForms.filter((x) => /(^|-)Primal($|-)/.test(x.forme)).map((x) => x.key));
  const showdownGmaxIds = new Set(battleForms.filter((x) => x.forme === "Gmax").map((x) => x.key));

  function checkBijection(label, registryIds, showdownIds) {
    const rset = new Set(registryIds);
    const missingInRegistry = [...showdownIds].filter((k) => !rset.has(k));
    const extraInRegistry = [...rset].filter((k) => !showdownIds.has(k));
    const dupCount = registryIds.length - rset.size;
    if (missingInRegistry.length === 0 && extraInRegistry.length === 0 && dupCount === 0 && rset.size === showdownIds.size) {
      ok(`${label}: registry showdownId set is an exact bijection with live Showdown (${showdownIds.size})`);
    } else {
      fail(`${label} bijection`, `missing=${missingInRegistry.length} extra=${extraInRegistry.length} dup=${dupCount}`);
    }
  }
  checkBijection("mega", registry.filter((r) => r.kind === "mega").map((r) => r.showdownId), showdownMegaIds);
  checkBijection("primal", registry.filter((r) => r.kind === "primal").map((r) => r.showdownId), showdownPrimalIds);

  const rGmaxSet = new Set(registry.filter((r) => r.kind === "gigantamax").map((r) => r.showdownId));
  const gmaxMissing = [...showdownGmaxIds].filter((k) => !rGmaxSet.has(k));
  const gmaxExtra = [...rGmaxSet].filter((k) => !showdownGmaxIds.has(k));
  if (gmaxMissing.length === 0 && gmaxExtra.length === 0) ok(`gigantamax: every registry showdownId is a live Showdown Gmax key and every Showdown Gmax key (${showdownGmaxIds.size}) is covered`);
  else fail("gigantamax coverage", `missing=${gmaxMissing.length} extra=${gmaxExtra.length}`);
}

// ===========================================================================
// 7. Per-gen coverage (which slugs appear).
// ===========================================================================
{
  const nonGmax = registry.filter((r) => r.kind !== "gigantamax");
  for (const gen of [6, 7, 8, 9]) {
    const expectedSlugs = new Set(nonGmax.filter((r) => r.introducedGen <= gen).map((r) => r.slug));
    const actualSlugs = new Set(genFiles[gen].map((r) => r.slug));
    const missing = [...expectedSlugs].filter((s) => !actualSlugs.has(s));
    const extra = [...actualSlugs].filter((s) => !expectedSlugs.has(s));
    if (missing.length === 0 && extra.length === 0 && expectedSlugs.size === actualSlugs.size) ok(`gen${gen}.json coverage === registry rows with introducedGen <= ${gen} (${expectedSlugs.size})`);
    else fail(`gen${gen}.json coverage`, `missing=${missing.length} extra=${extra.length}`);
  }
}

// ===========================================================================
// 8. Schema: gen file types are lowercase slugs, ability names are PokeAPI
//    ability slugs (never a display string).
// ===========================================================================
if (OFFLINE) {
  console.log("SKIPPED (offline): gen file schema (lowercase types / ability-slug check against the live PokeAPI ability index)");
} else {
  const abilitySlugSet = await vfAbilityIndex();
  let typeBad = 0, abilityShapeBad = 0;
  for (const gen of [6, 7, 8, 9]) {
    for (const row of genFiles[gen]) {
      for (const t of row.types) {
        if (t !== t.toLowerCase() || !/^[a-z-]+$/.test(t)) { typeBad++; console.log(`    gen${gen} ${row.slug}: type "${t}" is not a lowercase slug`); }
      }
      for (const a of row.abilities) {
        if (!abilitySlugSet.has(a.name)) { abilityShapeBad++; console.log(`    gen${gen} ${row.slug}: ability "${a.name}" is not a known PokeAPI ability slug`); }
      }
    }
  }
  if (typeBad === 0) ok("every gen file's types are lowercase PokeAPI type slugs");
  else fail("gen file type schema", `${typeBad} bad value(s)`);
  if (abilityShapeBad === 0) ok("every gen file's ability names are real PokeAPI ability slugs (matches src/data/gen/*.json's GenAbility shape)");
  else fail("gen file ability schema", `${abilityShapeBad} bad value(s)`);
}

// ===========================================================================
// 9. gen9.json types/stats/abilities equal PokeAPI current for every row
//    (abilities per the documented rule, ability-pins fixture as allowlist).
// ===========================================================================
function vfCurrentAbilities(pk) {
  if (!pk.abilities || pk.abilities.length === 0) return [];
  return pk.abilities.map((a) => ({ name: a.ability.name, isHidden: a.is_hidden }));
}
const noCitationSlugs = new Set(abilityPinsFixture.checkedNoAbilityFieldFound.map((x) => x.slug));

if (OFFLINE) {
  console.log("SKIPPED (offline): gen9.json types/stats/abilities == PokeAPI current cross-check");
} else {
  let typeBad = 0, statBad = 0, abilityBad = 0;
  const STAT_NAME_TO_KEY = { hp: "hp", attack: "atk", defense: "def", "special-attack": "spa", "special-defense": "spd", speed: "spe" };
  // M16b-A rows that diverge from a straight "current PokeAPI == gen9.json"
  // equality by design, each cited above at its definition:
  //   - cherrim-sunshine has no /pokemon/{slug} of its own (formId row).
  //   - zygarde-10's registry row MERGES two PokeAPI varieties' abilities
  //     (Aura Break + Power Construct) into one row, sourced from Showdown's
  //     already-merged `zygarde10` entry -- the live PokeAPI pokemon for
  //     THIS specific variety slug only ever shows one of the two.
  //   - darmanitan-zen / darmanitan-galar-zen (post-review fix, item 2):
  //     PokeAPI's per-variety ability list for both Zen Mode varieties
  //     mirrors the SPECIES' ability list (Sheer Force/Gorilla Tactics +
  //     Zen Mode as hidden) instead of the forme's own single real ability
  //     -- Bulbapedia and the pinned Showdown chain both agree the ability
  //     is Zen Mode alone (see FORCE_SHOWDOWN_ABILITIES_ALL_GENS in
  //     seed-forms.mjs for the full citation), so these rows correctly
  //     diverge from "current PokeAPI" by design, same shape as zygarde-10.
  const registryBySlug = new Map(registry.map((r) => [r.slug, r]));
  const GEN9_ABILITY_MERGE_ALLOWLIST = new Set(["zygarde-10", "darmanitan-zen", "darmanitan-galar-zen"]);
  for (const row of genFiles[9]) {
    const regRow = registryBySlug.get(row.slug);
    if (regRow?.formId) continue; // cherrim-sunshine: covered by the formId live-resolution check instead
    const pk = await vfPokemon(row.slug);
    const currentTypes = pk.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name);
    if (JSON.stringify(currentTypes) !== JSON.stringify(row.types)) { typeBad++; console.log(`    type mismatch: ${row.slug} committed=${JSON.stringify(row.types)} pokeapi=${JSON.stringify(currentTypes)}`); }

    const currentStats = {};
    for (const s of pk.stats) { const key = STAT_NAME_TO_KEY[s.stat.name]; if (key) currentStats[key] = s.base_stat; }
    const rowStats = {}; for (const k of ["hp", "atk", "def", "spa", "spd", "spe"]) rowStats[k] = row.stats[k];
    if (JSON.stringify(currentStats) !== JSON.stringify(rowStats)) { statBad++; console.log(`    stat mismatch: ${row.slug} committed=${JSON.stringify(rowStats)} pokeapi=${JSON.stringify(currentStats)}`); }

    const pokeapiAbilities = vfCurrentAbilities(pk);
    const normalize = (list) => [...list].map((a) => `${a.name}${a.isHidden ? "(H)" : ""}`).sort();
    if (GEN9_ABILITY_MERGE_ALLOWLIST.has(row.slug)) {
      // no-op: documented ability merge, see comment above.
    } else if (pokeapiAbilities.length > 0) {
      if (JSON.stringify(normalize(pokeapiAbilities)) !== JSON.stringify(normalize(row.abilities))) { abilityBad++; console.log(`    ability mismatch: ${row.slug} committed=${JSON.stringify(row.abilities)} pokeapi=${JSON.stringify(pokeapiAbilities)}`); }
    } else if (!noCitationSlugs.has(row.slug)) {
      abilityBad++; console.log(`    ability rule violation: ${row.slug} has empty PokeAPI abilities but is not documented in forms-ability-pins-2026-09-13.json`);
    }
  }
  if (typeBad === 0) ok(`gen9.json types === PokeAPI current for every row (${genFiles[9].length})`);
  else fail("gen9.json types vs PokeAPI current", `${typeBad} mismatch(es)`);
  if (statBad === 0) ok(`gen9.json stats === PokeAPI current for every row (${genFiles[9].length})`);
  else fail("gen9.json stats vs PokeAPI current", `${statBad} mismatch(es)`);
  if (abilityBad === 0) ok(`gen9.json abilities follow the documented rule for every row (${genFiles[9].length})`);
  else fail("gen9.json abilities rule", `${abilityBad} violation(s)`);
}

// ===========================================================================
// 10. Ability-pins fixture: value cross-checks (not just an allowlist of
//     slugs) + revid plausibility. This is what catches "corrupt a pin's
//     resolvedAbilityValue" and "set revid to 1".
// ===========================================================================
{
  let bad = 0;
  const gen9BySlug = new Map(genFiles[9].map((r) => [r.slug, r]));
  function abilitiesToDisplayString(abilities) {
    return abilities.map((a) => `${a.name}${a.isHidden ? " (H)" : ""}`).sort().join(", ");
  }
  for (const entry of abilityPinsFixture.checkedNoAbilityFieldFound) {
    const row = gen9BySlug.get(entry.slug);
    if (!row) { bad++; console.log(`    ability-pins fixture references unknown slug ${entry.slug}`); continue; }
    // resolvedAbilityValue is a human-readable rendering; cross-check it names
    // the same ability slugs as the shipped gen9 row (order-independent).
    const shippedNames = new Set(row.abilities.map((a) => a.name));
    const pinNamesGuessed = entry.resolvedAbilityValue.split(",").map((s) => vfNameToAbilitySlug(s.replace(/\(0\)|\(H\)/g, "")));
    const allPresent = pinNamesGuessed.every((n) => shippedNames.has(n));
    if (!allPresent) { bad++; console.log(`    ability-pins mismatch: ${entry.slug} resolvedAbilityValue="${entry.resolvedAbilityValue}" vs shipped ${abilitiesToDisplayString(row.abilities)}`); }
    if (!(entry.revid > 4_000_000)) { bad++; console.log(`    ability-pins implausible revid for ${entry.slug}: ${entry.revid}`); }
  }
  for (const entry of abilityPinsFixture.correctedFromShowdown) {
    const row = gen9BySlug.get(entry.slug);
    if (!row) { bad++; console.log(`    ability-pins fixture references unknown slug ${entry.slug}`); continue; }
    const shippedNames = new Set(row.abilities.map((a) => a.name));
    if (!shippedNames.has(vfNameToAbilitySlug(entry.citedAbility))) { bad++; console.log(`    ability-pins citedAbility mismatch: ${entry.slug} cited="${entry.citedAbility}" shipped=${abilitiesToDisplayString(row.abilities)}`); }
    if (!(entry.revid > 4_000_000)) { bad++; console.log(`    ability-pins implausible revid for ${entry.slug}: ${entry.revid}`); }
  }
  if (bad === 0) ok(`ability-pins fixture values cross-check the shipped gen9.json abilities, all revids plausible (${abilityPinsFixture.checkedNoAbilityFieldFound.length + abilityPinsFixture.correctedFromShowdown.length} entries)`);
  else fail("ability-pins fixture value cross-check", `${bad} problem(s)`);
}

// ===========================================================================
// 11. Independent full chain re-derivation for gen6/7/8/9: type/stat/ability
//     equality for every non-gigantamax row, own parser + own cache keys.
//     Includes an explicit past_abilities pin for the 5 documented Hisui
//     formes so the gen8-vs-gen9 hidden-ability split is asserted, not
//     incidental.
// ===========================================================================
if (OFFLINE) {
  console.log("SKIPPED (offline): independent full Showdown chain re-derivation (gen3-9 types/stats/abilities)");
} else {
  const currentText = await vfShowdownPokedex();
  const currentEntries = vfParseEntries(currentText);
  const modTexts = {};
  // Post-review fix (item 4): widened from gen8/7/6 to also walk gen5/4/3 --
  // gens 3-5 were the data M16b-A newly created and had NO independent
  // content gate at all (only a coverage-count check), proven by mutation
  // (a wrong type in gen4.json and a wrong stat in gen5.json both passed
  // every prior check). mods/gen3 404s at the pinned SHA (vfShowdownMod's
  // tolerate404 handles it -- same as the seeder's own chain walk).
  for (const gen of ["gen8", "gen7", "gen6", "gen5", "gen4", "gen3"]) modTexts[gen] = await vfShowdownMod(gen);

  // M16b-A: minior-red and rockruff-own-tempo source types/stats from BASE
  // species pokedex entries ("minior", "rockruff" -- no baseSpecies field of
  // their own), not forme entries -- see seed-forms.mjs's matching
  // PSEUDO_FORME_KEYS. The independent re-derivation must include them too.
  const vfPseudoFormeKeys = new Set(["minior", "rockruff"]);
  const snapshots = { 9: new Map() };
  for (const [key, body] of currentEntries) {
    if (vfField(body, "baseSpecies") === undefined && !vfPseudoFormeKeys.has(key)) continue;
    snapshots[9].set(key, { types: vfTypes(body), baseStats: vfBaseStats(body), abilities: vfAbilities(body) });
  }
  const genOrder = [8, 7, 6, 5, 4, 3];
  let prev = 9;
  for (const gen of genOrder) {
    const snap = new Map();
    for (const [k, v] of snapshots[prev]) snap.set(k, { ...v });
    const modEntries = modTexts[`gen${gen}`] ? vfParseEntries(modTexts[`gen${gen}`]) : new Map();
    for (const [key, body] of modEntries) {
      if (!snap.has(key)) continue;
      const cur = snap.get(key);
      snap.set(key, { types: vfTypes(body) ?? cur.types, baseStats: vfBaseStats(body) ?? cur.baseStats, abilities: vfAbilities(body) ?? cur.abilities });
    }
    snapshots[gen] = snap;
    prev = gen;
  }

  const abilitySlugSet = await vfAbilityIndex();
  function toSlug(name) {
    const slug = vfNameToAbilitySlug(name);
    if (!abilitySlugSet.has(slug)) throw new Error(`verify-forms: independent re-derivation found an unmapped Showdown ability name "${name}" (guessed "${slug}")`);
    return slug;
  }

  // Post-review fix (item 4): the independent gate must apply the SAME
  // domain-correctness rules the seeder does (seed-forms.mjs's
  // buildGenFiles), not a naive "chain says X" comparison -- otherwise it
  // would just re-encode the seeder's own bugs as the "independently
  // verified" expectation. Two documented rules, both re-derived here from
  // scratch (own reasoning, not imported):
  //   - Hidden Abilities do not exist before Generation V (item 1).
  //   - Showdown's slot "S" is not a real ability unless explicitly named
  //     here (item 7) -- zygarde-10 is the one legitimate case.
  const VF_FORCE_SHOWDOWN_GEN9 = new Set(["zygarde-10", "darmanitan-zen", "darmanitan-galar-zen"]);
  const VF_SLOT_S_ALLOWLIST = new Set(["zygarde-10"]);
  function vfNormalizeAbilities(rawAbilitiesBySlot, gen, slug) {
    const out = [];
    for (const [slot, name] of Object.entries(rawAbilitiesBySlot || {})) {
      if (gen < 5 && slot === "H") continue;
      if (slot === "S" && !VF_SLOT_S_ALLOWLIST.has(slug)) continue;
      out.push({ name: toSlug(name), isHidden: slot === "H" });
    }
    return out;
  }

  const nonGmax = registry.filter((r) => r.kind !== "gigantamax");
  let typeBad = 0, statBad = 0, abilityBad = 0, missingSnap = 0;
  for (const row of nonGmax) {
    for (const gen of [3, 4, 5, 6, 7, 8, 9]) {
      if (row.introducedGen > gen) continue;
      const snap = snapshots[gen].get(row.showdownId);
      const committed = genFiles[gen].find((r) => r.slug === row.slug);
      if (!snap || !committed) { missingSnap++; console.log(`    no independent snapshot or committed row for ${row.slug} gen${gen}`); continue; }
      const independentTypes = (snap.types || []).map((t) => t.toLowerCase());
      if (gen !== 9 && JSON.stringify(independentTypes) !== JSON.stringify(committed.types)) { typeBad++; console.log(`    independent type mismatch: ${row.slug} gen${gen} committed=${JSON.stringify(committed.types)} rederived=${JSON.stringify(independentTypes)}`); }
      const independentStats = snap.baseStats;
      if (JSON.stringify(independentStats) !== JSON.stringify(committed.stats)) { statBad++; console.log(`    independent stat mismatch: ${row.slug} gen${gen} committed=${JSON.stringify(committed.stats)} rederived=${JSON.stringify(independentStats)}`); }
      const checkAbilitiesThisGen = gen !== 9 || VF_FORCE_SHOWDOWN_GEN9.has(row.slug);
      if (checkAbilitiesThisGen && row.slug !== "rockruff-own-tempo") {
        // gen 3-8 abilities are ALWAYS Showdown-chain-sourced (never
        // PokeAPI-current); gen 9 is ALSO chain-sourced for the 3 rows in
        // VF_FORCE_SHOWDOWN_GEN9 -- EXCEPT rockruff-own-tempo, which is
        // pinned to PokeAPI's own (single) ability at every gen because
        // Showdown folds Own Tempo into the base "rockruff" entry's
        // 4-ability list (see ROCKRUFF_OWN_TEMPO_FORCE_POKEAPI_ABILITIES in
        // seed-forms.mjs) -- comparing against the full base-entry ability
        // list here would be an apples-to-oranges mismatch by design, not a
        // real defect.
        const independentAbilities = vfNormalizeAbilities(snap.abilities, gen, row.slug);
        const normalize = (list) => [...list].map((a) => `${a.name}${a.isHidden ? "(H)" : ""}`).sort();
        if (JSON.stringify(normalize(independentAbilities)) !== JSON.stringify(normalize(committed.abilities))) { abilityBad++; console.log(`    independent ability mismatch: ${row.slug} gen${gen} committed=${JSON.stringify(committed.abilities)} rederived=${JSON.stringify(independentAbilities)}`); }
      }
    }
  }
  if (missingSnap === 0) ok("independent chain re-derivation found a snapshot for every (row, gen) pair");
  else fail("independent chain re-derivation coverage", `${missingSnap} missing`);
  if (typeBad === 0) ok("independent chain re-derivation: gen3-8 types match the committed gen files exactly");
  else fail("independent chain re-derivation: types", `${typeBad} mismatch(es)`);
  if (statBad === 0) ok(`independent chain re-derivation: gen3-9 stats match the committed gen files exactly (${nonGmax.length} rows x up to 7 gens)`);
  else fail("independent chain re-derivation: stats", `${statBad} mismatch(es)`);
  if (abilityBad === 0) ok("independent chain re-derivation: gen3-8 (+ 3 forced-gen9 rows) abilities match the committed gen files exactly (Showdown-chain-sourced, never PokeAPI-current), with gen<5 Hidden Abilities and undeclared slot-S promotions correctly excluded");
  else fail("independent chain re-derivation: abilities", `${abilityBad} mismatch(es)`);

  // Explicit past_abilities pin: the 5 Hisui formes whose hidden ability
  // genuinely changed gen8 -> gen9 (PokeAPI past_abilities), asserted as
  // literal expected constants so this fact can never regress silently.
  const HISUI_PAST_ABILITIES = {
    "growlithe-hisui": { gen8: "justified", gen9: "rock-head" },
    "arcanine-hisui": { gen8: "justified", gen9: "rock-head" },
    "typhlosion-hisui": { gen8: "flash-fire", gen9: "frisk" },
    "samurott-hisui": { gen8: "shell-armor", gen9: "sharpness" },
    "decidueye-hisui": { gen8: "long-reach", gen9: "scrappy" }
  };
  let pastAbilityBad = 0;
  for (const [slug, expected] of Object.entries(HISUI_PAST_ABILITIES)) {
    const g8 = genFiles[8].find((r) => r.slug === slug);
    const g9 = genFiles[9].find((r) => r.slug === slug);
    const g8Hidden = g8?.abilities.find((a) => a.isHidden)?.name;
    const g9Hidden = g9?.abilities.find((a) => a.isHidden)?.name;
    if (g8Hidden !== expected.gen8 || g9Hidden !== expected.gen9) {
      pastAbilityBad++;
      console.log(`    past_abilities pin failed: ${slug} gen8=${g8Hidden} (expected ${expected.gen8}) gen9=${g9Hidden} (expected ${expected.gen9})`);
    }
  }
  if (pastAbilityBad === 0) ok("past_abilities pin: all 5 Hisui formes' gen8->gen9 hidden-ability change is exactly as documented");
  else fail("past_abilities pin", `${pastAbilityBad} mismatch(es)`);
}

// ===========================================================================
// 12. Z-A override: verbatim stat-value assertion against a fresh fetch of
//     the pinned mod file (own cache key), plus the species-override scan
//     count pin (item 10) and the Medicham citation verbatim re-check.
// ===========================================================================
{
  const EXPECTED_ZA = ["starmiemega", "mawilemega", "medichammega"];
  const gotIds = zaOverrides.rows.map((r) => r.showdownId).sort();
  if (zaOverrides.rows.length === 3 && JSON.stringify(gotIds) === JSON.stringify([...EXPECTED_ZA].sort())) ok("overrides/legends-za.json has exactly the 3 expected rows (starmie/mawile/medicham mega)");
  else fail("overrides/legends-za.json row set", `got ${JSON.stringify(gotIds)}`);

  if (zaOverrides.abilities === "none") ok("overrides/legends-za.json documents abilities: \"none\"");
  else fail("overrides/legends-za.json abilities rule", `expected "none", got ${JSON.stringify(zaOverrides.abilities)}`);
}

if (OFFLINE) {
  console.log("SKIPPED (offline): Z-A override verbatim stat assertion against a fresh mod-file fetch, and Medicham citation re-check");
} else {
  const text = await fetchTextCached(`${RAW_BASE}/mods/gen9legends/pokedex.ts`, "verify-forms-showdown-mods-gen9legends-pokedex", CACHE_DIR, { tolerate404: false });
  const entries = vfParseEntries(text);
  let bad = 0;
  for (const row of zaOverrides.rows) {
    const body = entries.get(row.showdownId);
    const liveStats = body ? vfBaseStats(body) : null;
    if (JSON.stringify(liveStats) !== JSON.stringify(row.stats)) { bad++; console.log(`    Z-A override stat mismatch: ${row.showdownId} committed=${JSON.stringify(row.stats)} live=${JSON.stringify(liveStats)}`); }
  }
  if (bad === 0) ok("overrides/legends-za.json's 3 stat blocks (18 values) match a fresh fetch of the pinned mods/gen9legends/pokedex.ts exactly");
  else fail("Z-A override verbatim stat assertion", `${bad} mismatch(es)`);

  // Citation verbatim + revid-plausibility re-check for ALL THREE Z-A
  // override citations (item 4 fixed Medicham; this closes mutation 8's gap,
  // where only Medicham was checked and Starmie/Mawile citations could be
  // silently replaced with nonsense + a bogus revid).
  const CITATION_PAGE_TITLES = { "starmie-mega": "Starmie (Pokémon)", "mawile-mega": "Mawile (Pokémon)", "medicham-mega": "Medicham (Pokémon)" };
  let citationBad = 0;
  for (const [key, pageTitle] of Object.entries(CITATION_PAGE_TITLES)) {
    const citation = zaOverrides.source.bulbapediaCitations[key];
    if (!citation || !(citation.revid > 4_000_000)) { citationBad++; console.log(`    implausible revid for ${key}: ${citation?.revid}`); continue; }
    const page = await vfBulbapediaWikitext(pageTitle);
    if (!page || !page.wikitext.includes(citation.quote)) { citationBad++; console.log(`    citation not verbatim: ${key} (${pageTitle})`); }
  }
  if (citationBad === 0) ok("all 3 Z-A override citations (starmie/mawile/medicham) are byte-verbatim substrings of a fresh live fetch, with plausible revids");
  else fail("Z-A override citation verbatim + revid check", `${citationBad} problem(s)`);

  // Species override (item 10): scan every cached bulbapedia-za-learnset-*
  // page for a base-forme (non-Mega-subsection) "Pokémon Legends: Z-A"
  // stat block, pin the count, AND (N1, re-review fix) parse the actual
  // {{BaseStats}}/{{Stats}} block that follows each heading and assert its
  // values equal the committed overrides/legends-za.json `species` stats --
  // previously only the hit COUNT was pinned, so reverting a shipped value
  // (e.g. Meditite Atk 56 -> 40, the mainline value) passed silently.
  const cacheFiles = readdirSync(CACHE_DIR).filter((f) => f.startsWith("bulbapedia-za-learnset-") && f.endsWith(".json"));
  const baseFormeHits = [];
  const STAT_FIELD_TO_KEY = { HP: "hp", Attack: "atk", Defense: "def", SpAtk: "spa", SpDef: "spd", Speed: "spe" };
  for (const f of cacheFiles) {
    const raw = readJson(join(CACHE_DIR, f));
    const wt = raw?.parse?.wikitext?.["*"];
    if (!wt) continue;
    const headingRe = /======\s*'?'?'?Pok[ée]mon Legends: Z-A'?'?'?\s*======/g;
    let m;
    while ((m = headingRe.exec(wt))) {
      const before = wt.slice(0, m.index);
      const subs = [...before.matchAll(/=====\s*'?'?'?([^=']+?)'?'?'?\s*=====/g)];
      const enclosing = subs.length ? subs[subs.length - 1][1].trim() : null;
      // No enclosing =====X===== subsection at all (single-forme species,
      // e.g. Meditite) is a base-forme hit too -- only an explicit
      // "=====Mega X=====" wrapper excludes it.
      if (!enclosing || !/mega/i.test(enclosing)) {
        const after = wt.slice(m.index, m.index + 800);
        const statsMatch = /\{\{(?:BaseStats|Stats)\s*\|([^}]+)\}\}/.exec(after);
        const parsedStats = {};
        if (statsMatch) {
          const fieldRe = /(HP|Attack|Defense|SpAtk|SpDef|Speed)\s*=\s*(\d+)/g;
          let fm;
          while ((fm = fieldRe.exec(statsMatch[1]))) parsedStats[STAT_FIELD_TO_KEY[fm[1]]] = Number(fm[2]);
        }
        baseFormeHits.push({ file: f, title: raw.parse.title, enclosing, parsedStats });
      }
    }
  }
  if (baseFormeHits.length === 2) ok(`species-level Z-A base-stat-block scan of all ${cacheFiles.length} cached species pages found exactly 2 hits (Medicham, Meditite)`);
  else fail("species-level Z-A base-stat-block scan count", `expected 2, got ${baseFormeHits.length}: ${JSON.stringify(baseFormeHits.map((h) => h.title))}`);

  const speciesIds = (zaOverrides.species || []).map((s) => s.speciesId).sort();
  if (JSON.stringify(speciesIds) === JSON.stringify([307, 308])) ok("overrides/legends-za.json's species section has exactly Meditite (307) and Medicham (308)");
  else fail("overrides/legends-za.json species section", `expected [307,308], got ${JSON.stringify(speciesIds)}`);

  // N1 (re-review fix): assert the committed `species` stat VALUES equal
  // what was actually scanned off the Bulbapedia page, per row.
  let speciesStatBad = 0;
  for (const hit of baseFormeHits) {
    const committed = (zaOverrides.species || []).find((s) => hit.title.startsWith(s.slug[0].toUpperCase() + s.slug.slice(1)));
    if (!committed) { speciesStatBad++; console.log(`    scanned Z-A base-stat hit "${hit.title}" has no matching overrides/legends-za.json species row`); continue; }
    const STAT_KEYS = ["hp", "atk", "def", "spa", "spd", "spe"];
    const scanned = {}; for (const k of STAT_KEYS) scanned[k] = hit.parsedStats[k];
    const committedStats = {}; for (const k of STAT_KEYS) committedStats[k] = committed.stats[k];
    if (JSON.stringify(scanned) !== JSON.stringify(committedStats)) {
      speciesStatBad++;
      console.log(`    species override stat mismatch: ${committed.slug} committed=${JSON.stringify(committedStats)} scanned-from-Bulbapedia=${JSON.stringify(scanned)}`);
    }
  }
  if (speciesStatBad === 0) ok("overrides/legends-za.json's species stat VALUES (Medicham, Meditite) match the Bulbapedia blocks scanned above exactly");
  else fail("species override stat value cross-check", `${speciesStatBad} mismatch(es)`);
}

// ===========================================================================
// 13. Labels: required keys, reachability already checked in section 3;
//     content guard -- pt must be a substring of its own cited quote (or
//     source === "english-fallback" implies pt === en). This is what
//     catches an invented pt-BR translation that merely avoids the old
//     literal "Forma de Hisui" substring guard.
// ===========================================================================
{
  const REQUIRED_LABEL_KEYS = [
    "alolanForm", "galarianForm", "paldeanForm", "hisuianForm", "regionalFormGeneric",
    "whiteStripedForm", "bloodmoon", "combatBreed", "blazeBreed", "aquaBreed",
    "partnerPikachu", "partnerEevee", "zenMode", "megaEvolution", "megaEvolutionZ", "gigantamax", "primalReversion"
  ];
  const missingKeys = REQUIRED_LABEL_KEYS.filter((k) => !(k in labels));
  const badShape = REQUIRED_LABEL_KEYS.filter((k) => labels[k] && (!labels[k].en || !labels[k].pt || !labels[k].source));
  if (missingKeys.length === 0 && badShape.length === 0) ok(`labels.json has all ${REQUIRED_LABEL_KEYS.length} required keys with en+pt+source`);
  else fail("labels.json required keys", `missing=${JSON.stringify(missingKeys)} badShape=${JSON.stringify(badShape)}`);

  let contentBad = 0;
  for (const key of REQUIRED_LABEL_KEYS) {
    const entry = labels[key];
    if (!entry) continue;
    if (entry.source === "english-fallback") {
      if (entry.pt !== entry.en) { contentBad++; console.log(`    ${key}: source is english-fallback but pt ("${entry.pt}") !== en ("${entry.en}")`); }
      continue;
    }
    const quote = entry.source?.quote;
    if (typeof quote !== "string" || !quote.includes(entry.pt)) { contentBad++; console.log(`    ${key}: pt "${entry.pt}" is not a substring of its own cited quote`); }
  }
  if (contentBad === 0) ok("every label's pt string is either the english-fallback en value, or a verbatim substring of its own cited quote");
  else fail("labels.json content guard", `${contentBad} violation(s)`);

  const flatText = JSON.stringify(labels);
  if (!flatText.includes("Forma de Hisui")) ok('no label pt string equals "Forma de Hisui" anywhere in labels.json');
  else fail("labels.json Hisui invented-translation guard", 'found the string "Forma de Hisui"');
}

// ===========================================================================
// 14. M16b-A gates: gen3-5 coverage, per-kind counts (battleOnly/cosmetic),
//     baseForm (floette-mega), battle-only direction fixture cross-check +
//     byte-verbatim re-fetch, cosmetic-forms.json live equality re-check,
//     and M16b-A label key coverage/content.
// ===========================================================================
{
  for (const gen of [3, 4, 5]) {
    const expectedCount = registry.filter((r) => r.kind !== "gigantamax" && r.introducedGen <= gen).length;
    if (genFiles[gen].length === expectedCount) ok(`gen${gen}.json coverage === registry rows with introducedGen <= ${gen} (${expectedCount})`);
    else fail(`gen${gen}.json coverage`, `expected ${expectedCount}, got ${genFiles[gen].length}`);
  }

  const alternateKindRows = registry.filter((r) => r.kind === "alternate");
  const battleOnlyRows = alternateKindRows.filter((r) => r.battleOnly);
  const nonBattleAlternateRows = alternateKindRows.filter((r) => !r.battleOnly);
  // 2 pre-M16b (basculin-white-striped, ursaluna-bloodmoon) + 53 new
  // non-battle + 21 new battleOnly + 1 cherrim-sunshine (battleOnly) = 77.
  if (nonBattleAlternateRows.length === 55) ok(`alternate (non-battle) count === 55 (2 pre-M16b + 53 new)`);
  else fail("alternate (non-battle) count", `expected 55, got ${nonBattleAlternateRows.length}`);
  if (battleOnlyRows.length === 22) ok(`alternate battleOnly:true count === 22 (21 new + cherrim-sunshine)`);
  else fail("alternate battleOnly count", `expected 22, got ${battleOnlyRows.length}`);

  const cosmeticForms = JSON.parse(readFileSync(join(FORMS_DIR, "cosmetic-forms.json"), "utf8"));
  if (cosmeticForms.rows.length === 35) ok(`cosmetic-forms.json has exactly 35 documented rows (27 original + 6 Minior colours + 2 Zygarde ability variants)`);
  else fail("cosmetic-forms.json row count", `expected 35, got ${cosmeticForms.rows.length}`);

  // Post-review addition (2026-09-14): widened from "floette-mega is the
  // sole documented case" to a fixture-driven check covering every
  // baseForm row -- M16b-C found duplicate "Mega Meowstic" rows because
  // meowstic-female-mega had no baseForm (meowstic-male-mega deliberately
  // still carries none, its base IS the species default; see
  // BASE_FORM_OVERRIDES's comment in seed-forms.mjs and the fixture note
  // below for why the two Meowstic megas are handled asymmetrically).
  const baseFormFixturePath = join(__dirname, "fixtures", "forms-baseform-2026-09-14.json");
  // M18-2: urshifu-rapid-strike-gmax/toxtricity-low-key-gmax gained their own
  // baseForm this milestone -- citations live in a SEPARATE dated fixture
  // (forms-baseform-2026-09-15.json) rather than editing the frozen 09-14
  // one; merged here so the generic check below (and its byte-verbatim
  // re-fetch) covers all 4 baseForm rows uniformly.
  const baseFormFixture2Path = join(__dirname, "fixtures", "forms-baseform-2026-09-15.json");
  const baseFormFixture = JSON.parse(readFileSync(baseFormFixturePath, "utf8"));
  const baseFormFixture2 = JSON.parse(readFileSync(baseFormFixture2Path, "utf8"));
  baseFormFixture.rows = { ...baseFormFixture.rows, ...baseFormFixture2.rows };
  const EXPECTED_BASE_FORM_ROWS = {
    "floette-mega": "floette-eternal",
    "meowstic-female-mega": "meowstic-female",
    "urshifu-rapid-strike-gmax": "urshifu-rapid-strike",
    "toxtricity-low-key-gmax": "toxtricity-low-key"
  };
  for (const [slug, expectedBaseForm] of Object.entries(EXPECTED_BASE_FORM_ROWS)) {
    const row = registry.find((r) => r.slug === slug);
    const baseFormRowExists = registry.some((r) => r.slug === expectedBaseForm);
    const fixtureEntry = baseFormFixture.rows[slug];
    if (row?.baseForm === expectedBaseForm && baseFormRowExists && fixtureEntry?.baseForm === expectedBaseForm) {
      ok(`${slug}.baseForm === "${expectedBaseForm}" (registry row exists, fixture agrees)`);
    } else {
      fail(`${slug} baseForm`, `registry baseForm=${row?.baseForm}, ${expectedBaseForm} present=${baseFormRowExists}, fixture baseForm=${fixtureEntry?.baseForm}`);
    }
  }
  // meowstic-male-mega must carry NO baseForm (documented choice: its base
  // is the species default, so per this map's own convention it needs no
  // override) -- asserted explicitly, not just implied by the "no other
  // row" check below, so a future accidental removal is caught either way.
  const meowsticMaleMega = registry.find((r) => r.slug === "meowstic-male-mega");
  if (meowsticMaleMega && meowsticMaleMega.baseForm === undefined) {
    ok("meowstic-male-mega carries no baseForm (documented: its base is the species default)");
  } else {
    fail("meowstic-male-mega baseForm", `expected no baseForm field, got ${JSON.stringify(meowsticMaleMega?.baseForm)}`);
  }
  const otherBaseForm = registry.filter((r) => !(r.slug in EXPECTED_BASE_FORM_ROWS) && r.baseForm).length;
  if (otherBaseForm === 0) ok(`no other registry row carries baseForm (${Object.keys(EXPECTED_BASE_FORM_ROWS).join(", ")} are the only documented cases)`);
  else fail("unexpected baseForm usage", `${otherBaseForm} other row(s) carry baseForm`);

  // Post-review fix (item 3): cherrim-sunshine's data-equality claim must be
  // scoped away from Legends: Arceus, where its stats genuinely differ, and
  // the PLA-only stat block must exist in its own cited override file.
  const cherrimRow = registry.find((r) => r.slug === "cherrim-sunshine");
  if (cherrimRow?.dataIdentical === undefined && Array.isArray(cherrimRow?.dataIdenticalExcept) && cherrimRow.dataIdenticalExcept.includes("legends-arceus")) {
    ok('cherrim-sunshine carries dataIdenticalExcept: ["legends-arceus"], not a blanket dataIdentical: true');
  } else {
    fail("cherrim-sunshine dataIdentical scoping", `dataIdentical=${cherrimRow?.dataIdentical}, dataIdenticalExcept=${JSON.stringify(cherrimRow?.dataIdenticalExcept)}`);
  }
  let arceusOverrides;
  try {
    arceusOverrides = JSON.parse(readFileSync(join(FORMS_DIR, "overrides", "legends-arceus.json"), "utf8"));
  } catch (e) {
    fail("overrides/legends-arceus.json", `could not load -- ${e.message}`);
    arceusOverrides = { rows: [] };
  }
  const cherrimArceus = arceusOverrides.rows?.find((r) => r.slug === "cherrim-sunshine");
  const EXPECTED_PLA_CHERRIM_STATS = { hp: 70, atk: 90, def: 70, spa: 87, spd: 117, spe: 85 };
  if (cherrimArceus && JSON.stringify(cherrimArceus.stats) === JSON.stringify(EXPECTED_PLA_CHERRIM_STATS)) {
    ok("overrides/legends-arceus.json carries cherrim-sunshine's PLA-only stats (70/90/70/87/117/85)");
  } else {
    fail("overrides/legends-arceus.json cherrim-sunshine stats", `got ${JSON.stringify(cherrimArceus?.stats)}`);
  }

  // Post-review nit (item 8): the fixture's coverage claim is "every battle
  // pair", not "every kind:alternate battle pair" -- darmanitan-galar-zen
  // (kind: "regional", an M16 row) is also battleOnly:true and belongs
  // here too. Checked registry-wide, not just within alternateKindRows.
  const allBattleOnlyRows = registry.filter((r) => r.battleOnly);
  if (allBattleOnlyRows.length === 23) ok(`registry-wide battleOnly:true count === 23 (22 alternate + darmanitan-galar-zen)`);
  else fail("registry-wide battleOnly count", `expected 23, got ${allBattleOnlyRows.length}`);

  const directionFixturePath = join(__dirname, "fixtures", "forms-battleonly-direction-2026-09-14.json");
  const directionFixture = JSON.parse(readFileSync(directionFixturePath, "utf8"));
  let missingDirectionEntry = 0;
  for (const row of allBattleOnlyRows) {
    if (!directionFixture.rows[row.slug]) { missingDirectionEntry++; console.log(`    no battle-only direction fixture entry for ${row.slug}`); }
  }
  if (missingDirectionEntry === 0) ok(`every battleOnly:true row registry-wide (${allBattleOnlyRows.length}) has a forms-battleonly-direction-2026-09-14.json entry`);
  else fail("battle-only direction fixture coverage", `${missingDirectionEntry} missing`);

  // Minior-specific direction assertion: the registry row must use the
  // Showdown key that holds the EXPOSED CORE stats ("minior", per the trap),
  // not "miniorred"/"miniormeteor" -- and its stats must match the Core
  // numbers (atk=100, not atk=60) at gen9.
  const miniorRow = registry.find((r) => r.slug === "minior-red");
  const miniorGen9 = genFiles[9].find((r) => r.slug === "minior-red");
  if (miniorRow?.showdownId === "minior" && miniorGen9?.stats?.atk === 100 && miniorGen9?.stats?.def === 60) {
    ok("minior-red uses the Showdown \"minior\" key (Core stats, atk=100/def=60) per the direction fixture's showdownTrapNote");
  } else {
    fail("Minior direction", `showdownId=${miniorRow?.showdownId}, gen9 atk=${miniorGen9?.stats?.atk}, def=${miniorGen9?.stats?.def}`);
  }

  if (OFFLINE) {
    console.log("SKIPPED (offline): battle-only direction fixture byte-verbatim re-fetch, and cosmetic-forms.json live equality re-check");
  } else {
    // Byte-verbatim re-fetch: every fixture row's `quote` (and, where
    // present, `statCompareQuote`/`statBlockQuote`) must be an EXACT
    // substring of a FRESH fetch of the cited Bulbapedia revision's
    // wikitext -- this is the gate the M16b-0 review demanded after finding
    // the spike's quotes were de-formatted, not verbatim.
    const wikitextCacheByTitle = new Map();
    let quoteBad = 0;
    for (const [slug, entry] of Object.entries(directionFixture.rows)) {
      if (!wikitextCacheByTitle.has(entry.title)) wikitextCacheByTitle.set(entry.title, await vfBulbapediaWikitext(entry.title));
      const fetched = wikitextCacheByTitle.get(entry.title);
      if (!fetched) { quoteBad++; console.log(`    ${slug}: could not fetch "${entry.title}"`); continue; }
      const quoteFields = ["quote", "statCompareQuote", "statCompareQuote_meteor", "statCompareQuote_core", "statBlockQuote"];
      for (const field of quoteFields) {
        const q = entry[field];
        if (typeof q !== "string") continue;
        if (!fetched.wikitext.includes(q)) { quoteBad++; console.log(`    ${slug}.${field} is NOT a byte-verbatim substring of the freshly fetched "${entry.title}" (revid ${fetched.revid}, fixture cites ${entry.revid})`); }
      }
      if (fetched.revid !== entry.revid) console.log(`    note: ${slug} fixture revid ${entry.revid} != current live revid ${fetched.revid} (page has been edited since; quote substring check above still applies to CURRENT text)`);
    }
    if (quoteBad === 0) ok(`every forms-battleonly-direction-2026-09-14.json quote is a byte-verbatim substring of a fresh Bulbapedia fetch (${Object.keys(directionFixture.rows).length} rows)`);
    else fail("battle-only direction fixture byte-verbatim check", `${quoteBad} bad quote(s)`);

    // Post-review fix (item 3): overrides/legends-arceus.json's citation
    // must also be byte-verbatim against a fresh fetch, same rule as above.
    if (cherrimArceus?.source) {
      const title = cherrimArceus.source.title;
      if (!wikitextCacheByTitle.has(title)) wikitextCacheByTitle.set(title, await vfBulbapediaWikitext(title));
      const fetched = wikitextCacheByTitle.get(title);
      let arceusQuoteBad = 0;
      if (!fetched) { arceusQuoteBad++; console.log(`    legends-arceus.json cherrim-sunshine: could not fetch "${title}"`); }
      else {
        for (const field of ["quote", "statBlockQuote"]) {
          const q = cherrimArceus.source[field];
          if (typeof q !== "string") continue;
          if (!fetched.wikitext.includes(q)) { arceusQuoteBad++; console.log(`    legends-arceus.json cherrim-sunshine.source.${field} is NOT byte-verbatim against a fresh fetch of "${title}" (revid ${fetched.revid})`); }
        }
      }
      if (arceusQuoteBad === 0) ok("overrides/legends-arceus.json's cherrim-sunshine citation (quote + statBlockQuote) is byte-verbatim against a fresh fetch");
      else fail("overrides/legends-arceus.json byte-verbatim check", `${arceusQuoteBad} bad quote(s)`);
    } else {
      fail("overrides/legends-arceus.json cherrim-sunshine citation", "missing source object");
    }

    // Post-review addition (2026-09-14): forms-baseform-2026-09-14.json's
    // citations (floette-mega, meowstic-female-mega) must also be
    // byte-verbatim against a fresh fetch, same rule as every other fixture.
    let baseFormQuoteBad = 0;
    for (const [slug, entry] of Object.entries(baseFormFixture.rows)) {
      if (!wikitextCacheByTitle.has(entry.title)) wikitextCacheByTitle.set(entry.title, await vfBulbapediaWikitext(entry.title));
      const fetched = wikitextCacheByTitle.get(entry.title);
      if (!fetched) { baseFormQuoteBad++; console.log(`    forms-baseform-2026-09-14.json ${slug}: could not fetch "${entry.title}"`); continue; }
      for (const field of ["quote", "secondQuote"]) {
        const q = entry[field];
        if (typeof q !== "string") continue;
        if (!fetched.wikitext.includes(q)) { baseFormQuoteBad++; console.log(`    forms-baseform-2026-09-14.json ${slug}.${field} is NOT byte-verbatim against a fresh fetch of "${entry.title}" (revid ${fetched.revid}, fixture cites ${entry.revid})`); }
      }
    }
    if (baseFormQuoteBad === 0) ok(`every forms-baseform-2026-09-14.json + forms-baseform-2026-09-15.json quote is a byte-verbatim substring of a fresh Bulbapedia fetch (${Object.keys(baseFormFixture.rows).length} rows)`);
    else fail("baseForm fixture byte-verbatim check", `${baseFormQuoteBad} bad quote(s)`);

    // Cosmetic-forms.json equality re-check for 10 random rows: re-fetch
    // live and confirm types/stats/abilities really do match what the proof
    // claims (the "documented, not rendered" claim must hold up live, not
    // just at seed time).
    // Post-review fix (item 6): checking a random 10-of-35 sample missed a
    // corrupted proof about 71% of the time (proven by mutation) and made
    // the gate non-deterministic run to run. All 35 rows are cached PokeAPI
    // lookups (no measurable time cost) -- check every one, deterministically.
    const sample = cosmeticForms.rows;
    // Post-review fix (item 6, continued): every row's `reason` now maps to
    // an EXPLICIT comparison target -- either "the species default variety"
    // (26 rows, incl. squawkabilly-blue-plumage and the zygarde-50 ability
    // duplicate, both of which really are compared against their species
    // default) or a named SIBLING slug (the 6 Minior colours vs
    // "minior-red", and zygarde-10-power-construct vs "zygarde-10") --
    // instead of silently skipping the 8 rows that were never a species-
    // default comparison at all. Every one of the 35 rows now gets a real
    // live assertion, not just a fetch.
    const REASON_SIBLING_TARGET = {
      "minior-core-colour-duplicate-of-minior-red": "minior-red",
      "ability-variant-duplicate-of-zygarde-10-merged-row": "zygarde-10"
    };
    let cosmeticBad = 0;
    const cmp = (p) => ({
      types: p.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name).join("/"),
      abilities: p.abilities.map((a) => `${a.slot}:${a.ability.name}:${a.is_hidden}`).sort().join("|"),
      stats: p.stats.map((s) => `${s.stat.name}=${s.base_stat}`).sort().join(",")
    });
    for (const row of sample) {
      let pk;
      try { pk = await vfPokemon(row.slug); } catch (e) { cosmeticBad++; console.log(`    cosmetic re-check: ${row.slug} fetch failed (${e.message})`); continue; }
      let targetPk, targetLabel;
      const siblingSlug = REASON_SIBLING_TARGET[row.reason];
      if (siblingSlug) {
        targetPk = await vfPokemon(siblingSlug);
        targetLabel = siblingSlug;
      } else {
        const sp = await fetchJsonCached(`${API}/pokemon-species/${row.speciesId}`, `verify-forms-species-${row.speciesId}`);
        const defaultVarietyName = sp.varieties.find((v) => v.is_default)?.pokemon.name;
        targetPk = await vfPokemon(defaultVarietyName);
        targetLabel = `${defaultVarietyName} (species default)`;
      }
      const a = cmp(pk), b = cmp(targetPk);
      // The two "ability-variant-duplicate" rows are, by definition, NOT
      // ability-identical to their target (that is the whole reason they
      // are duplicates rather than the same row) -- their claim is
      // types+stats equality only; asserting ability equality for them
      // would be asserting something the proof itself never claimed.
      const isAbilityVariantDuplicate = row.reason.startsWith("ability-variant-duplicate-of-");
      const mismatch = isAbilityVariantDuplicate
        ? (a.types !== b.types || a.stats !== b.stats)
        : (a.types !== b.types || a.abilities !== b.abilities || a.stats !== b.stats);
      if (mismatch) {
        cosmeticBad++; console.log(`    cosmetic re-check FAILED live: ${row.slug} no longer data-identical (${isAbilityVariantDuplicate ? "types+stats" : "types+abilities+stats"}) to ${targetLabel} (types ${a.types} vs ${b.types}, abilities ${a.abilities} vs ${b.abilities}, stats ${a.stats} vs ${b.stats})`);
      }
      // Post-review fix (item 6, mutation M3): the check above re-derives
      // equality independently and never reads the row's own `proof`
      // field, so a corrupted `proof` (while live equality still genuinely
      // holds) previously passed silently. Assert the STORED proof matches
      // what was just fetched live, closing that gap.
      if (row.proof?.types !== undefined && row.proof.types !== a.types) {
        cosmeticBad++; console.log(`    cosmetic proof FIELD mismatch: ${row.slug}.proof.types="${row.proof.types}" but live types="${a.types}"`);
      }
      if (row.proof?.stats !== undefined && row.proof.stats !== a.stats) {
        cosmeticBad++; console.log(`    cosmetic proof FIELD mismatch: ${row.slug}.proof.stats="${row.proof.stats}" but live stats="${a.stats}"`);
      }
      if (Array.isArray(row.proof?.abilities)) {
        const liveAbilityNames = pk.abilities.map((ab) => ab.ability.name).sort();
        const proofAbilityNames = [...row.proof.abilities].sort();
        if (JSON.stringify(liveAbilityNames) !== JSON.stringify(proofAbilityNames)) {
          cosmeticBad++; console.log(`    cosmetic proof FIELD mismatch: ${row.slug}.proof.abilities=${JSON.stringify(proofAbilityNames)} but live abilities=${JSON.stringify(liveAbilityNames)}`);
        }
      }
    }
    if (cosmeticBad === 0) ok(`cosmetic-forms.json equality proof re-checked live for all ${sample.length} rows (26 vs species default, 6 minior colours vs minior-red, 1 zygarde-10-power-construct vs zygarde-10, 1 zygarde-50-power-construct vs species default)`);
    else fail("cosmetic-forms.json live re-check", `${cosmeticBad} bad`);
  }

  // M16b-A label keys: every key referenced by a new registry row must exist
  // with en+pt+source, and (matching the section-13 content guard) a
  // "english-fallback"/"english-fallback-unverified" source implies pt===en.
  const m16bLabelKeysUsed = [...new Set(registry.filter((r) => M16B_LABEL_KEYS[r.slug]).map((r) => r.label.key))];
  const m16bMissing = m16bLabelKeysUsed.filter((k) => !(k in labels));
  const m16bBadShape = m16bLabelKeysUsed.filter((k) => labels[k] && (!labels[k].en || !labels[k].pt || !labels[k].source));
  if (m16bMissing.length === 0 && m16bBadShape.length === 0) ok(`all ${m16bLabelKeysUsed.length} M16b-A label keys used by the registry exist in labels.json with en+pt+source`);
  else fail("M16b-A label keys", `missing=${JSON.stringify(m16bMissing)} badShape=${JSON.stringify(m16bBadShape)}`);

  let m16bContentBad = 0;
  for (const key of m16bLabelKeysUsed) {
    const entry = labels[key];
    if (!entry) continue;
    if (entry.source === "english-fallback" || entry.source === "english-fallback-unverified") {
      if (entry.pt !== entry.en) { m16bContentBad++; console.log(`    ${key}: fallback source but pt !== en`); }
      continue;
    }
    if (typeof entry.source?.quote !== "string" || !entry.source.quote.includes(entry.pt)) { m16bContentBad++; console.log(`    ${key}: pt "${entry.pt}" is not a substring of its own cited quote`); }
  }
  if (m16bContentBad === 0) ok("every M16b-A label's pt string is either its english-fallback en value, or a verbatim substring of its own cited quote");
  else fail("M16b-A labels content guard", `${m16bContentBad} violation(s)`);

  const unverifiedFallbackCount = m16bLabelKeysUsed.filter((k) => labels[k]?.source === "english-fallback-unverified").length;
  console.log(`    (disclosure, not a failure) ${unverifiedFallbackCount} of ${m16bLabelKeysUsed.length} M16b-A label keys are english-fallback-unverified -- pending a dedicated per-species Bulbapedia pt_br pass, reported as an open item)`);

  if (OFFLINE) {
    console.log("SKIPPED (offline): M16b-A label citation byte-verbatim re-fetch, and femaleForm/ownTempoForm/tenPercentForme/completeForme/coreForm/unbound confirmed-absence re-check");
  } else {
    // Byte-verbatim re-fetch: every M16b-A label's cited quote (including a
    // `zaVariant`'s own quote, where present) must be an EXACT substring of
    // a FRESH fetch of the cited page -- same rule/gate shape as the
    // battle-only direction fixture check above.
    const labelWikitextCache = new Map();
    let labelQuoteBad = 0;
    for (const key of m16bLabelKeysUsed) {
      const entry = labels[key];
      if (!entry || typeof entry.source !== "object") continue;
      for (const [field, src] of [["source", entry.source], ["zaVariant.source", entry.zaVariant?.source]]) {
        if (!src) continue;
        if (!labelWikitextCache.has(src.title)) labelWikitextCache.set(src.title, await vfBulbapediaWikitext(src.title));
        const fetched = labelWikitextCache.get(src.title);
        if (!fetched) { labelQuoteBad++; console.log(`    ${key}.${field}: could not fetch "${src.title}"`); continue; }
        if (!fetched.wikitext.includes(src.quote)) {
          labelQuoteBad++;
          console.log(`    ${key}.${field} is NOT a byte-verbatim substring of a fresh fetch of "${src.title}" (revid ${fetched.revid}, cited ${src.revid})`);
        }
      }
    }
    if (labelQuoteBad === 0) ok(`every M16b-A label citation (incl. zaVariant) is a byte-verbatim substring of a fresh Bulbapedia fetch`);
    else fail("M16b-A label citation byte-verbatim check", `${labelQuoteBad} bad quote(s)`);

    // Confirmed-absence re-check: femaleForm/ownTempoForm's "english-fallback"
    // claim (no pt_br/pt line at all) must still hold live, not just at
    // citation time -- re-fetch each cited page and assert no |pt_br= or
    // |pt= line exists for the relevant form-name context.
    const ABSENCE_PAGES = {
      femaleForm: ["Meowstic (Pokémon)", "Indeedee (Pokémon)", "Basculegion (Pokémon)", "Oinkologne (Pokémon)"],
      ownTempoForm: ["Rockruff (Pokémon)"],
      // Post-review fixes (M16b-C reviewer, 2026-09-14): each of these
      // keys' previous citation was a real pt_br string, but for the WRONG
      // (species-baked-in / colour-specific) form name -- fixed to
      // english-fallback with the absence of a generic term confirmed
      // live. Species-baked-in checks (BAKED_IN_TOKEN_CHECKS below) share
      // one generic implementation: find every pt line containing the
      // key's distinguishing TOKEN, assert none of them omit the species
      // name (i.e. every attested line bakes it in, so no bare/generic
      // line exists to cite instead).
      tenPercentForme: ["Zygarde (Pokémon)"],
      completeForme: ["Zygarde (Pokémon)"],
      coreForm: ["Minior (Pokémon)"],
      unbound: ["Hoopa (Pokémon)"]
    };
    // key -> { species, token, expectedCount } -- `token` identifies which
    // pt lines are "about this forme" on a multi-forme page (e.g. Zygarde's
    // page has 3 forme pt lines; `token` isolates the one(s) for this key);
    // `expectedCount` pins how many such lines should exist (so a NEW line
    // appearing, generic or not, is still caught).
    const BAKED_IN_TOKEN_CHECKS = {
      tenPercentForme: { species: "Zygarde", token: "10%", expectedCount: 1 },
      completeForme: { species: "Zygarde", token: "Completa", expectedCount: 1 },
      coreForm: { species: null, token: "Núcleo", expectedCount: 7 }, // Minior: colour-qualified, not species-qualified -- see below
      unbound: { species: "Hoopa", token: "Libertado", expectedCount: 1 }
    };
    const MINIOR_CORE_COLOURS_PT = ["Vermelho", "Laranja", "Amarelo", "Verde", "Azul", "Anil", "Violeta"];
    let absenceBad = 0;
    for (const [key, titles] of Object.entries(ABSENCE_PAGES)) {
      if (labels[key]?.source !== "english-fallback") continue;
      for (const title of titles) {
        if (!labelWikitextCache.has(title)) labelWikitextCache.set(title, await vfBulbapediaWikitext(title));
        const fetched = labelWikitextCache.get(title);
        if (!fetched) { absenceBad++; console.log(`    ${key}: could not fetch "${title}" to re-verify absence`); continue; }
        if (key === "ownTempoForm") {
          // Exactly ONE |pt_br= line is expected: the species' own name
          // (identical to English) -- a SECOND occurrence would mean a
          // form-specific translation now exists and should be cited
          // instead of english-fallback.
          const occurrences = (fetched.wikitext.match(/\|pt(_br)?=/g) || []).length;
          if (occurrences !== 1) {
            absenceBad++; console.log(`    ${key}: "${title}" now has ${occurrences} |pt=/|pt_br= line(s) (expected exactly 1, the species name) -- re-check and cite the new one instead of english-fallback`);
          }
        }
        const bic = BAKED_IN_TOKEN_CHECKS[key];
        if (bic) {
          const lines = fetched.wikitext.match(new RegExp(`\\|pt(_br)?=[^\\n]*${bic.token}[^\\n]*`, "g")) || [];
          const bareLine = key === "coreForm"
            ? lines.find((line) => !MINIOR_CORE_COLOURS_PT.some((colour) => line.includes(colour)))
            : lines.find((line) => !line.includes(bic.species));
          if (lines.length !== bic.expectedCount || bareLine) {
            absenceBad++;
            console.log(`    ${key}: "${title}" pt "${bic.token}" line(s) changed -- found ${JSON.stringify(lines)} (expected exactly ${bic.expectedCount})${bareLine ? "; a species/colour-agnostic line now exists -- cite it instead of english-fallback" : ""}`);
          }
        }
      }
    }
    if (absenceBad === 0) ok(`femaleForm/ownTempoForm/tenPercentForme/completeForme/coreForm/unbound's confirmed-absent pt_br claims re-checked live`);
    else fail("M16b-A confirmed-absence re-check", `${absenceBad} bad`);
  }
}

// ===========================================================================
// 15. M18-2 gates: gigantamax.json row/registry-baseForm shape (Urshifu's
//     two rows, Toxtricity's one two-slug row), and the battleFormsForGame
//     resolver regression snapshot (only the 6 documented keys may change
//     from the pre-M18-2, HEAD-a4887a1 snapshot).
// ===========================================================================
{
  const gmax = readJson(join(FORMS_DIR, "gigantamax.json"));
  const registryBySlug = new Map(registry.map((r) => [r.slug, r]));

  // Opus review (post-M18-2): the new resolver looks up each gigantamax.json
  // slug via formRegistryRow and silently DROPS the row if that lookup
  // fails (the old activeFormSlug === "base" guard rendered a row
  // regardless of whether its slug even existed in the registry). A future
  // registry deletion/rename would therefore make a Gigantamax row vanish
  // from every page with no test failure -- pin that every slug named by
  // every gigantamax.json row resolves to a real registry row today (34
  // gigantamax registry rows total per EXPECTED_COUNTS above).
  const allGmaxSlugs = gmax.rows.flatMap((r) => r.slugs);
  const missingGmaxRegistryRows = allGmaxSlugs.filter((slug) => !registryBySlug.has(slug));
  if (missingGmaxRegistryRows.length === 0) {
    ok(`every gigantamax.json slug (${allGmaxSlugs.length} across ${gmax.rows.length} rows) resolves to a registry row -- none silently drop out of battleFormsForGame`);
  } else {
    fail("gigantamax.json slug -> registry row coverage", `${missingGmaxRegistryRows.length} slug(s) with no registry row: ${JSON.stringify(missingGmaxRegistryRows)}`);
  }

  // baseForm on a gigantamax registry row must name a registry slug of the
  // SAME species with kind: "alternate" (mirrors what floette-mega/
  // meowstic-female-mega already require of mega rows -- see section 14's
  // EXPECTED_BASE_FORM_ROWS, which now also lists these two).
  let gmaxBaseFormTargetBad = 0;
  for (const [slug, expectedBaseForm] of [
    ["urshifu-rapid-strike-gmax", "urshifu-rapid-strike"],
    ["toxtricity-low-key-gmax", "toxtricity-low-key"]
  ]) {
    const row = registryBySlug.get(slug);
    const target = registryBySlug.get(expectedBaseForm);
    if (row?.baseForm !== expectedBaseForm) { gmaxBaseFormTargetBad++; console.log(`    ${slug}.baseForm !== "${expectedBaseForm}" (got ${JSON.stringify(row?.baseForm)})`); continue; }
    if (!target || target.kind !== "alternate" || target.speciesId !== row.speciesId) {
      gmaxBaseFormTargetBad++;
      console.log(`    ${slug}.baseForm target "${expectedBaseForm}" is not a same-species kind:"alternate" registry row (found kind=${target?.kind}, speciesId=${target?.speciesId} vs row speciesId=${row.speciesId})`);
    }
  }
  if (gmaxBaseFormTargetBad === 0) ok(`gigantamax baseForm rows (urshifu-rapid-strike-gmax, toxtricity-low-key-gmax) each name a same-species kind:"alternate" registry slug`);
  else fail("gigantamax baseForm target shape", `${gmaxBaseFormTargetBad} bad`);

  // Urshifu: exactly 2 gigantamax.json rows, each with exactly 1 slug and a
  // non-null, style-specific formLabel; exactly one of the two slugs
  // (urshifu-rapid-strike-gmax) carries a baseForm, the other
  // (urshifu-single-strike-gmax, the species' base/default style) carries
  // none -- same convention meowstic-male-mega/meowstic-female-mega use.
  const urshifuRows = gmax.rows.filter((r) => r.ndex === 892);
  const urshifuOk =
    urshifuRows.length === 2 &&
    urshifuRows.every((r) => r.formLabel && r.slugs.length === 1) &&
    urshifuRows.some((r) => registryBySlug.get(r.slugs[0])?.baseForm === "urshifu-rapid-strike") &&
    urshifuRows.some((r) => registryBySlug.get(r.slugs[0])?.baseForm === undefined);
  if (urshifuOk) ok(`Urshifu: 2 gigantamax.json rows (Single Strike/Rapid Strike), each 1 slug, exactly one carrying baseForm`);
  else fail("Urshifu gigantamax row shape", JSON.stringify(urshifuRows));

  // Toxtricity: exactly 1 gigantamax.json row with exactly 2 slugs -- one
  // with no baseForm (toxtricity-amped-gmax, species default) and one with
  // baseForm "toxtricity-low-key" (toxtricity-low-key-gmax).
  const toxtricityRows = gmax.rows.filter((r) => r.ndex === 849);
  const toxSlugBaseForms = toxtricityRows[0]?.slugs.map((s) => registryBySlug.get(s)?.baseForm) ?? [];
  const toxtricityOk =
    toxtricityRows.length === 1 &&
    toxtricityRows[0].slugs.length === 2 &&
    toxSlugBaseForms.filter((b) => b === undefined).length === 1 &&
    toxSlugBaseForms.filter((b) => b === "toxtricity-low-key").length === 1;
  if (toxtricityOk) ok(`Toxtricity: 1 gigantamax.json row, 2 slugs, exactly one base slug and one baseForm ("toxtricity-low-key") slug`);
  else fail("Toxtricity gigantamax row shape", JSON.stringify({ toxtricityRows, toxSlugBaseForms }));

  // Control species: no baseForm anywhere else among gigantamax rows
  // (Meowth/Charizard/Pikachu single-slug rows stay base-only; Meowth's
  // regional forms carry no gigantamax slug at all).
  const otherGmaxWithBaseForm = registry.filter(
    (r) => r.kind === "gigantamax" && r.baseForm && r.slug !== "urshifu-rapid-strike-gmax" && r.slug !== "toxtricity-low-key-gmax"
  );
  if (otherGmaxWithBaseForm.length === 0) ok(`no other gigantamax registry row carries baseForm (meowth-gmax/charizard-gmax/pikachu-gmax/etc. stay base-only)`);
  else fail("unexpected gigantamax baseForm usage", JSON.stringify(otherGmaxWithBaseForm.map((r) => r.slug)));
  const meowthRegionalHasGmax = registry.some((r) => r.kind === "gigantamax" && (r.slug.includes("meowth-galar") || r.slug.includes("meowth-alola")));
  if (!meowthRegionalHasGmax) ok(`meowth-galar/meowth-alola have no gigantamax registry row (regional Meowth cannot Gigantamax)`);
  else fail("Meowth regional gigantamax control", "found a gigantamax row for a Meowth regional slug");

  // battleFormsForGame resolver regression: the M18-2 change (per-row
  // baseForm matching replacing the old activeFormSlug === "base" guard)
  // must change ONLY the 6 documented (speciesId, game, formSlug) keys
  // below, against the snapshot taken at HEAD (a4887a1) before the change.
  // Any other key drifting means the resolver change had an unintended
  // side effect somewhere else in the mega/gigantamax matching logic.
  const snapshotPath = join(__dirname, "fixtures", "battle-forms-snapshot-2026-09-15.json");
  let snapshot;
  try {
    snapshot = readJson(snapshotPath);
  } catch (e) {
    fail("battle-forms-snapshot-2026-09-15.json", `could not load -- ${e.message}`);
    snapshot = null;
  }
  if (snapshot) {
    const ALLOWED_CHANGED_KEYS = new Set([
      "892|sword|base", // Urshifu base (Single Strike): loses urshifu-rapid-strike-gmax
      "892|shield|base",
      "892|sword|urshifu-rapid-strike", // Urshifu Rapid Strike: gains urshifu-rapid-strike-gmax
      "892|shield|urshifu-rapid-strike",
      "849|sword|toxtricity-low-key", // Toxtricity Low Key: gains toxtricity-low-key-gmax
      "849|shield|toxtricity-low-key"
    ]);
    const { battleFormsForGame } = await import("../src/lib/forms/battle.ts");
    const { GAMES } = await import("../src/lib/games.ts");
    const battleKinds = new Set(["mega", "primal", "gigantamax"]);
    const speciesWithBattleForms = new Set(registry.filter((r) => battleKinds.has(r.kind)).map((r) => r.speciesId));
    const rowsBySpecies = new Map();
    for (const r of registry) {
      if (!rowsBySpecies.has(r.speciesId)) rowsBySpecies.set(r.speciesId, []);
      rowsBySpecies.get(r.speciesId).push(r);
    }
    let regressionBad = 0;
    let checkedKeys = 0;
    const actuallyChanged = [];
    for (const speciesId of speciesWithBattleForms) {
      const rows = rowsBySpecies.get(speciesId) ?? [];
      const formSlugs = ["base", ...rows.map((r) => r.slug)];
      for (const game of GAMES) {
        for (const formSlug of formSlugs) {
          const key = `${speciesId}|${game.id}|${formSlug}`;
          const before = snapshot.entries[key];
          if (!before) { regressionBad++; console.log(`    snapshot missing key ${key} (registry/game list drifted since the snapshot was taken)`); continue; }
          checkedKeys++;
          const after = battleFormsForGame(speciesId, game, formSlug);
          const afterMegas = after.megas.map((m) => m.slug).sort();
          const afterGmax = after.gigantamax.map((g) => g.slug).sort();
          const changed = JSON.stringify(afterMegas) !== JSON.stringify(before.megas) || JSON.stringify(afterGmax) !== JSON.stringify(before.gigantamax);
          if (changed) actuallyChanged.push(key);
          if (changed && !ALLOWED_CHANGED_KEYS.has(key)) {
            regressionBad++;
            console.log(`    UNEXPECTED regression at ${key}: before=${JSON.stringify(before)} after=${JSON.stringify({ megas: afterMegas, gigantamax: afterGmax })}`);
          }
        }
      }
    }
    const missingAllowed = [...ALLOWED_CHANGED_KEYS].filter((k) => !actuallyChanged.includes(k));
    if (missingAllowed.length > 0) { regressionBad++; console.log(`    expected key(s) did NOT change: ${JSON.stringify(missingAllowed)}`); }
    if (regressionBad === 0) {
      ok(`battleFormsForGame snapshot regression: ${checkedKeys} keys checked, only the 6 documented Urshifu/Toxtricity keys changed`);
    } else {
      fail("battleFormsForGame snapshot regression", `${regressionBad} problem(s) (see log above); actually-changed keys: ${JSON.stringify(actuallyChanged)}`);
    }

    // Opus review (post-M18-2): the loop above only fails on a key it
    // enumerates but the snapshot is MISSING -- it never notices the
    // reverse (a fixture entry that no longer gets enumerated at all,
    // e.g. because a species/game/form combination silently dropped out
    // of scope), and never asserts the fixture's own declared `keyCount`.
    // Pin all three counts equal so a shrinking enumeration or a corrupted
    // `keyCount` fails loudly instead of just quietly checking fewer keys.
    const snapshotEntryCount = Object.keys(snapshot.entries).length;
    if (checkedKeys === snapshot.keyCount && checkedKeys === snapshotEntryCount && snapshot.keyCount === snapshotEntryCount) {
      ok(`battle-forms-snapshot-2026-09-15.json key count is consistent: enumerated ${checkedKeys} === snapshot.keyCount ${snapshot.keyCount} === Object.keys(snapshot.entries).length ${snapshotEntryCount}`);
    } else {
      fail(
        "battle-forms-snapshot-2026-09-15.json key count",
        `enumerated ${checkedKeys}, snapshot.keyCount ${snapshot.keyCount}, Object.keys(snapshot.entries).length ${snapshotEntryCount}`
      );
    }
  }
}

// ===========================================================================
// 16. M18-5: seed-forms.mjs applies the ability-pins fixture as a final
//     override pass (structural check on its source text -- import +
//     override-loop presence, mutation-tested by the harness comment below),
//     PLUS a unit-drive of the exported override function itself against a
//     synthetic row set (Showdown-wrong values in, pinned values out) so a
//     change to the function's actual behavior fails here even if the
//     source-text shape survives. Independent of section 10 above, which
//     only cross-checks the shipped gen9.json values against the fixture
//     (would not catch the override pass being deleted from seed-forms.mjs
//     entirely, since a stale committed gen9.json would still carry the
//     right values by coincidence -- exactly the scenario this section
//     exists to catch. Mutation-tested by hand: commenting out the
//     `import { SHOWDOWN_SHA, SHOWDOWN_CHAIN }` line's neighbour -- the
//     fixture-filename reference itself -- in a scratch copy of
//     seed-forms.mjs made this check FAIL as expected; restored, it passes).
// ===========================================================================
{
  const seederSource = readFileSync(join(__dirname, "seed-forms.mjs"), "utf8");
  const FIXTURE_FILENAME = "forms-ability-pins-2026-09-13.json";
  // Opus review fix: a plain `.includes(FIXTURE_FILENAME)` is satisfied by
  // the header/comment prose alone -- renaming ONLY the actual
  // `readFileSync(join(FIXTURES_DIR, "..."))` argument (leaving the
  // filename mentioned in a comment nearby) still passed this check. Scope
  // the regex to the real load expression so only that argument matters.
  const importsFixture = /join\(FIXTURES_DIR,\s*"forms-ability-pins-2026-09-13\.json"\)/.test(seederSource);
  const hasOverrideLoop = /correctedFromShowdown/.test(seederSource) && /function\s+applyAbilityPinsOverride/.test(seederSource);
  const callsOverridePass = /applyAbilityPinsOverride\s*\(\s*genFiles\s*\)/.test(seederSource);
  if (importsFixture) ok(`seed-forms.mjs source references the ability-pins fixture filename ("${FIXTURE_FILENAME}")`);
  else fail("seed-forms.mjs ability-pins fixture reference", `"${FIXTURE_FILENAME}" not found in seed-forms.mjs source`);
  if (hasOverrideLoop) ok("seed-forms.mjs defines applyAbilityPinsOverride() and reads correctedFromShowdown");
  else fail("seed-forms.mjs override function", "applyAbilityPinsOverride()/correctedFromShowdown not found in source");
  if (callsOverridePass) ok("seed-forms.mjs's main() actually calls applyAbilityPinsOverride(genFiles)");
  else fail("seed-forms.mjs override pass call site", "applyAbilityPinsOverride(genFiles) not called from main()");

  // Unit-drive the real exported function against a synthetic row set built
  // from the fixture's own showdownId/citedAbility fields -- deliberately
  // WRONG ability values in (as if the Showdown chain/PokeAPI-current had
  // resolved to something else), pinned values expected out.
  const fixture = abilityPinsFixture;
  const synthetic = { 9: fixture.correctedFromShowdown.map((entry) => ({ slug: entry.slug, abilities: [{ name: "definitely-wrong-placeholder-ability", isHidden: false }] })) };
  let driveBad = 0;
  try {
    const appliedSlugs = await applyAbilityPinsOverride(synthetic);
    const bySlug = new Map(synthetic[9].map((r) => [r.slug, r]));
    for (const entry of fixture.correctedFromShowdown) {
      const row = bySlug.get(entry.slug);
      const expectedSlug = vfNameToAbilitySlug(entry.citedAbility);
      const got = row?.abilities?.[0]?.name;
      if (got !== expectedSlug) { driveBad++; console.log(`    unit-drive mismatch: ${entry.slug} expected ability "${expectedSlug}", got "${got}"`); }
    }
    if (!Array.isArray(appliedSlugs) || appliedSlugs.length !== fixture.correctedFromShowdown.length) {
      driveBad++; console.log(`    unit-drive: applyAbilityPinsOverride returned ${JSON.stringify(appliedSlugs)}, expected ${fixture.correctedFromShowdown.length} applied slugs`);
    }
  } catch (err) {
    driveBad++; console.log(`    unit-drive threw: ${err.message}`);
  }
  if (driveBad === 0) ok(`applyAbilityPinsOverride() unit-driven against a synthetic row set: Showdown-wrong values in -> pinned values out (${fixture.correctedFromShowdown.length} rows)`);
  else fail("applyAbilityPinsOverride() unit-drive", `${driveBad} problem(s)`);
}

// ===========================================================================
// 17. M18-5 (coordinator amendment): seed-forms.mjs applies BOTH cited
//     baseForm fixtures (forms-baseform-2026-09-14.json,
//     forms-baseform-2026-09-15.json -- the same two files merged into
//     section 3's EXPECTED_BASE_FORM_ROWS above) as a registry-wide override
//     pass, so a re-seed reproduces all 4 documented baseForm rows
//     (floette-mega, meowstic-female-mega, urshifu-rapid-strike-gmax,
//     toxtricity-low-key-gmax) -- not just the first 2, which
//     BASE_FORM_OVERRIDES already derived inline before this pass existed.
//     Same structure as section 16: a structural check on the seeder's
//     source text (references both fixture filenames, defines/calls the
//     pass), PLUS a direct unit-drive of the exported applyBaseFormPins
//     against a synthetic row set (rows with no baseForm in, fixture
//     values out) -- independent of section 3's shipped-registry.json
//     cross-check, so deleting the pass fails here even if the committed
//     file still happens to carry the right values.
// ===========================================================================
{
  const seederSource = readFileSync(join(__dirname, "seed-forms.mjs"), "utf8");
  const BASEFORM_FIXTURE_1 = "forms-baseform-2026-09-14.json";
  const BASEFORM_FIXTURE_2 = "forms-baseform-2026-09-15.json";
  // Opus review fix (same tightening as section 16 above): scope to the
  // real load expressions, not a plain substring match that a header
  // comment alone could satisfy.
  const importsFixture1 = /join\(FIXTURES_DIR,\s*"forms-baseform-2026-09-14\.json"\)/.test(seederSource);
  const importsFixture2 = /join\(FIXTURES_DIR,\s*"forms-baseform-2026-09-15\.json"\)/.test(seederSource);
  const hasPinsFunction = /function\s+applyBaseFormPins/.test(seederSource);
  const callsPinsPass = /applyBaseFormPins\s*\(\s*registry\s*\)/.test(seederSource);
  if (importsFixture1 && importsFixture2) ok(`seed-forms.mjs source references both baseForm fixture filenames ("${BASEFORM_FIXTURE_1}", "${BASEFORM_FIXTURE_2}")`);
  else fail("seed-forms.mjs baseForm fixture references", `"${BASEFORM_FIXTURE_1}" found=${importsFixture1}, "${BASEFORM_FIXTURE_2}" found=${importsFixture2}`);
  if (hasPinsFunction) ok("seed-forms.mjs defines applyBaseFormPins()");
  else fail("seed-forms.mjs baseForm pins function", "applyBaseFormPins() not found in source");
  if (callsPinsPass) ok("seed-forms.mjs's main() actually calls applyBaseFormPins(registry)");
  else fail("seed-forms.mjs baseForm pins call site", "applyBaseFormPins(registry) not called from main()");

  // Unit-drive the real exported function against a synthetic registry --
  // every fixture-listed slug present but with NO baseForm field at all (as
  // if buildBattleForms/BASE_FORM_OVERRIDES had never set one), fixture
  // values expected out for all 4. Re-reads both fixture files directly
  // (section 3's own baseFormFixture/baseFormFixture2 are block-scoped to
  // that section, not visible here).
  const baseFormFixtureMerged = {
    ...JSON.parse(readFileSync(join(__dirname, "fixtures", "forms-baseform-2026-09-14.json"), "utf8")).rows,
    ...JSON.parse(readFileSync(join(__dirname, "fixtures", "forms-baseform-2026-09-15.json"), "utf8")).rows
  };
  const synthetic = Object.keys(baseFormFixtureMerged).map((slug) => ({ slug, kind: "mega-or-gigantamax-placeholder" }));
  let driveBad = 0;
  try {
    const appliedSlugs = await applyBaseFormPins(synthetic);
    const bySlug = new Map(synthetic.map((r) => [r.slug, r]));
    for (const [slug, entry] of Object.entries(baseFormFixtureMerged)) {
      const row = bySlug.get(slug);
      if (row?.baseForm !== entry.baseForm) { driveBad++; console.log(`    unit-drive mismatch: ${slug} expected baseForm "${entry.baseForm}", got "${row?.baseForm}"`); }
    }
    if (!Array.isArray(appliedSlugs) || appliedSlugs.length !== Object.keys(baseFormFixtureMerged).length) {
      driveBad++; console.log(`    unit-drive: applyBaseFormPins returned ${JSON.stringify(appliedSlugs)}, expected ${Object.keys(baseFormFixtureMerged).length} applied slugs`);
    }
  } catch (err) {
    driveBad++; console.log(`    unit-drive threw: ${err.message}`);
  }
  if (driveBad === 0) ok(`applyBaseFormPins() unit-driven against a synthetic row set: no baseForm in -> fixture values out (${Object.keys(baseFormFixtureMerged).length} rows)`);
  else fail("applyBaseFormPins() unit-drive", `${driveBad} problem(s)`);
}

// ===========================================================================
console.log(`\n${checksRun} checks run, ${failures} failed.`);
if (OFFLINE && failures === 0) console.log("(offline mode: several network-dependent checks were skipped -- this is not a full pass)");
process.exit(failures > 0 ? 1 : 0);
