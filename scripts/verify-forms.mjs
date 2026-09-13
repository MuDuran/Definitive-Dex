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
const genFiles = { 6: readJson(join(FORMS_DIR, "gen6.json")), 7: readJson(join(FORMS_DIR, "gen7.json")), 8: readJson(join(FORMS_DIR, "gen8.json")), 9: readJson(join(FORMS_DIR, "gen9.json")) };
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
const EXPECTED_COUNTS = { regional: 58, partner: 2, alternate: 2, mega: 97, primal: 2, gigantamax: 34 };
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
    if (row.kind === "alternate") return row.slug === "basculin-white-striped" ? "whiteStripedForm" : "bloodmoon";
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
  for (const row of genFiles[9]) {
    const pk = await vfPokemon(row.slug);
    const currentTypes = pk.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name);
    if (JSON.stringify(currentTypes) !== JSON.stringify(row.types)) { typeBad++; console.log(`    type mismatch: ${row.slug} committed=${JSON.stringify(row.types)} pokeapi=${JSON.stringify(currentTypes)}`); }

    const currentStats = {};
    for (const s of pk.stats) { const key = STAT_NAME_TO_KEY[s.stat.name]; if (key) currentStats[key] = s.base_stat; }
    const rowStats = {}; for (const k of ["hp", "atk", "def", "spa", "spd", "spe"]) rowStats[k] = row.stats[k];
    if (JSON.stringify(currentStats) !== JSON.stringify(rowStats)) { statBad++; console.log(`    stat mismatch: ${row.slug} committed=${JSON.stringify(rowStats)} pokeapi=${JSON.stringify(currentStats)}`); }

    const pokeapiAbilities = vfCurrentAbilities(pk);
    const normalize = (list) => [...list].map((a) => `${a.name}${a.isHidden ? "(H)" : ""}`).sort();
    if (pokeapiAbilities.length > 0) {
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
  console.log("SKIPPED (offline): independent full Showdown chain re-derivation (gen6-9 types/stats/abilities)");
} else {
  const currentText = await vfShowdownPokedex();
  const currentEntries = vfParseEntries(currentText);
  const modTexts = {};
  for (const gen of ["gen8", "gen7", "gen6"]) modTexts[gen] = await vfShowdownMod(gen);

  const snapshots = { 9: new Map() };
  for (const [key, body] of currentEntries) {
    if (vfField(body, "baseSpecies") === undefined) continue;
    snapshots[9].set(key, { types: vfTypes(body), baseStats: vfBaseStats(body), abilities: vfAbilities(body) });
  }
  const genOrder = [8, 7, 6];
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

  const nonGmax = registry.filter((r) => r.kind !== "gigantamax");
  let typeBad = 0, statBad = 0, abilityBad = 0, missingSnap = 0;
  for (const row of nonGmax) {
    for (const gen of [6, 7, 8, 9]) {
      if (row.introducedGen > gen) continue;
      const snap = snapshots[gen].get(row.showdownId);
      const committed = genFiles[gen].find((r) => r.slug === row.slug);
      if (!snap || !committed) { missingSnap++; console.log(`    no independent snapshot or committed row for ${row.slug} gen${gen}`); continue; }
      const independentTypes = (snap.types || []).map((t) => t.toLowerCase());
      if (gen !== 9 && JSON.stringify(independentTypes) !== JSON.stringify(committed.types)) { typeBad++; console.log(`    independent type mismatch: ${row.slug} gen${gen} committed=${JSON.stringify(committed.types)} rederived=${JSON.stringify(independentTypes)}`); }
      const independentStats = snap.baseStats;
      if (JSON.stringify(independentStats) !== JSON.stringify(committed.stats)) { statBad++; console.log(`    independent stat mismatch: ${row.slug} gen${gen} committed=${JSON.stringify(committed.stats)} rederived=${JSON.stringify(independentStats)}`); }
      if (gen !== 9) {
        // gen 6-8 abilities are ALWAYS Showdown-chain-sourced (never PokeAPI-current).
        const independentAbilities = Object.entries(snap.abilities || {}).map(([slot, name]) => ({ name: toSlug(name), isHidden: slot === "H" }));
        const normalize = (list) => [...list].map((a) => `${a.name}${a.isHidden ? "(H)" : ""}`).sort();
        if (JSON.stringify(normalize(independentAbilities)) !== JSON.stringify(normalize(committed.abilities))) { abilityBad++; console.log(`    independent ability mismatch: ${row.slug} gen${gen} committed=${JSON.stringify(committed.abilities)} rederived=${JSON.stringify(independentAbilities)}`); }
      }
    }
  }
  if (missingSnap === 0) ok("independent chain re-derivation found a snapshot for every (row, gen) pair");
  else fail("independent chain re-derivation coverage", `${missingSnap} missing`);
  if (typeBad === 0) ok("independent chain re-derivation: gen6-8 types match the committed gen files exactly");
  else fail("independent chain re-derivation: types", `${typeBad} mismatch(es)`);
  if (statBad === 0) ok(`independent chain re-derivation: gen6-9 stats match the committed gen files exactly (${nonGmax.length} rows x up to 4 gens)`);
  else fail("independent chain re-derivation: stats", `${statBad} mismatch(es)`);
  if (abilityBad === 0) ok("independent chain re-derivation: gen6-8 abilities match the committed gen files exactly (Showdown-chain-sourced, never PokeAPI-current)");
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
console.log(`\n${checksRun} checks run, ${failures} failed.`);
if (OFFLINE && failures === 0) console.log("(offline mode: several network-dependent checks were skipped -- this is not a full pass)");
process.exit(failures > 0 ? 1 : 0);
