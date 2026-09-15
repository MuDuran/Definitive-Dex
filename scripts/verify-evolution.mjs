// QA gate: validates src/lib/evolution.ts's filterChainForGen() against live
// PokeAPI data for Gens I-VIII.
//
// Run with: npm run verify:evolution
//   (which is `node --experimental-strip-types --import
//   ./scripts/lib/alias-hook.mjs scripts/verify-evolution.mjs` --
//   the alias hook is REQUIRED as of M18-3: this script dynamically
//   imports src/lib/evolution-overlay.ts, which itself imports
//   src/lib/dex.ts/availability.ts, both "@/..."-aliased. Before M18-3,
//   this script only dynamically imported evolution.ts/games.ts -- ZERO
//   "@/" imports between them -- so it could get away with a
//   self-reexec-with-strip-types-only fallback (loadEvolutionLib,
//   below) when run as plain `node scripts/verify-evolution.mjs`; that
//   fallback has no alias-hook and can no longer satisfy this file's
//   own import chain on its own. Running the bare `node
//   scripts/verify-evolution.mjs` command (skipping npm run) now fails
//   with ERR_MODULE_NOT_FOUND '@/data' the moment evolution-overlay.ts
//   loads -- use the npm script, or pass the same two flags by hand.)
//
// Four layers of checks:
//   1. Named cases -- hand-picked chains whose gen-by-gen shape is known
//      (babies added later, evolutions added later, branching, item/trade/
//      happiness/beauty/location/gender/stats/party-species/shed methods,
//      plus Gen VII's version-locked-by-GAME cases and Gen VIII's
//      version-locked Sword/Shield cases: Magnezone/
//      Probopass/Vikavolt's location override (plus a same-location
//      consistency guard across all three), Rockruff's day/night split,
//      Cosmoem's Solgaleo/Lunala split).
//   2. Sweep -- every species id 1-493: for each gen, every stage returned
//      by filterChainForGen must have a speciesId within that gen's cap.
//   3. Unknown-kind gate -- for every gen in GEN_MAX_SPECIES, resolves every
//      cached chain under that gen's own default version group and asserts
//      no stage's method.kind is "unknown". A newly-appearing PokeAPI field
//      shows up here as a named failure instead of silently degrading.
//   4. Let's Go Pikachu/Eevee dex gate -- every stage rendered under that
//      version group must be a member of letsgo-kanto's own dex (not just
//      the Gen VII species cap), and no stage may carry a held-item
//      requirement (LGPE's capabilities.hasHeldItems is false).
//
// Responses are cached to disk (scripts/lib/cache.mjs's CACHE_DIR, override
// with POKEAPI_CACHE_DIR) since the sweep touches ~250 unique evolution
// chains plus up to 493 species lookups.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { GEN_MAX_SPECIES, NATIONAL_MAX, TARGET_GENS } from "./lib/gen-config.mjs";
import { fetchJsonCached } from "./lib/cache.mjs";
import letsgoKantoDex from "../src/data/dex/letsgo-kanto.json" with { type: "json" };
import swordShieldAvailability from "../src/data/species/sword-shield-availability.json" with { type: "json" };
import scarletVioletAvailability from "../src/data/species/scarlet-violet-availability.json" with { type: "json" };
import lumioseCityDex from "../src/data/dex/lumiose-city.json" with { type: "json" };
import hyperspaceDex from "../src/data/dex/hyperspace.json" with { type: "json" };
// M16-C: cross-references the curated form-evolutions rows that now
// supersede the four RETIRED species-level rules below (see
// UNKNOWN_KIND_EXCEPTIONS) -- read-only, never duplicating
// verify-forms.mjs's own structural/content gate over this same file.
import formEvolutionsFile from "../src/data/forms/form-evolutions.json" with { type: "json" };
const formEvolutionRows = formEvolutionsFile.rows;

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

// Each generation's own default version group -- used as the
// versionGroupName argument for named cases below (the sweep/unknown-kind
// gate uses SWEEP_VGS instead, see below).
const GEN_DEFAULT_VG = { 1: "red-blue", 2: "gold-silver", 3: "ruby-sapphire", 4: "diamond-pearl" };

// Per-version-group sweep table for the sweep/unknown-kind gate below.
// GEN_DEFAULT_VG/GEN_DEFAULT_REGION (one entry per GEN) used to double as
// the sweep's driver table too, via `for (const gen of TARGET_GENS)` --
// that silently ran the gen 5 sweep pass with GEN_DEFAULT_VG[5] ===
// undefined once TARGET_GENS widened to include 5 (M10). A version group
// is the real unit filterChainForGen prunes against (not "a generation"),
// and a generation can have more than one that matters here -- gen 4's
// heartgold-soulsilver, unlike diamond-pearl, prunes Sinnoh-only evolution
// locations, so it needs its own sweep pass under region "johto" to catch
// an HGSS-specific regression the diamond-pearl pass alone can't see.
const SWEEP_VGS = {
  "red-blue": { gen: 1, region: "kanto" },
  "gold-silver": { gen: 2, region: "johto" },
  "ruby-sapphire": { gen: 3, region: "hoenn" },
  "diamond-pearl": { gen: 4, region: "sinnoh" },
  "heartgold-soulsilver": { gen: 4, region: "johto" },
  "black-white": { gen: 5, region: "unova" },
  "x-y": { gen: 6, region: "kalos" },
  "omega-ruby-alpha-sapphire": { gen: 6, region: "hoenn" },
  "sun-moon": { gen: 7, region: "alola" },
  "ultra-sun-ultra-moon": { gen: 7, region: "alola" },
  "lets-go-pikachu-lets-go-eevee": { gen: 7, region: "kanto" },
  "sword-shield": { gen: 8, region: "galar" },
  "the-isle-of-armor": { gen: 8, region: "galar" },
  "the-crown-tundra": { gen: 8, region: "galar" },
  // M15-A5: gives the generic unknown-kind/species-cap sweep gen 9
  // coverage (the structural "every gen in TARGET_GENS has >= 1
  // SWEEP_VGS entry" gate below), on top of the dedicated, more detailed
  // runSVSweep() pass already run separately for Scarlet/Violet.
  "scarlet-violet": { gen: 9, region: "paldea" }
};

// Sword/Shield's post-Crown-Tundra roster is a hard reachability boundary
// for evolution rendering: Gen VIII's national cap includes the
// Legends: Arceus-only species #899–905, none of which should leak into a
// Sword/Shield chain. The runtime passes this curated legal set through to
// filterChainForGen.
const SWORD_SHIELD_EVOLUTION_VGS = new Set([
  "sword-shield",
  "the-isle-of-armor",
  "the-crown-tundra"
]);
const SWORD_SHIELD_EVOLUTION_IDS = new Set(swordShieldAvailability.availableSpeciesIds);

// M15-A5: Scarlet/Violet's three version groups (scarlet-violet, the-teal-
// mask, the-indigo-disk) share the same curated post-Indigo-Disk
// reachability set SV_DEX_IDS uses elsewhere in this file (defined below,
// re-declared here as a plain reference since this function is called
// before SV_DEX_IDS's own declaration line runs at module load -- both
// are `const`s built from the same imported JSON, so no ordering issue in
// practice: this function is only ever CALLED from inside async gates
// that run after the whole module has finished evaluating).
const SCARLET_VIOLET_EVOLUTION_VGS = new Set(["scarlet-violet", "the-teal-mask", "the-indigo-disk"]);
const SCARLET_VIOLET_EVOLUTION_IDS = new Set(scarletVioletAvailability.availableSpeciesIds);

function evolutionIdsForVersionGroup(versionGroupName) {
  if (SWORD_SHIELD_EVOLUTION_VGS.has(versionGroupName)) return SWORD_SHIELD_EVOLUTION_IDS;
  if (SCARLET_VIOLET_EVOLUTION_VGS.has(versionGroupName)) return SCARLET_VIOLET_EVOLUTION_IDS;
  return undefined;
}

// M14-d/M14-e: PLA's closed Hisui dex (242 species) and BDSP's flat
// national-id cap (1-493, decision 1 -- a plain ceiling, not a curated
// roster). brilliant-diamond/shining-pearl/legends-arceus are now
// registered in GAMES (M14-e), but this script STILL builds these sets by
// hand rather than importing src/lib/availability.ts's own
// nationalCapSpecies/curatedSpecies helpers directly: even though this
// script now runs with the alias-hook (M18-3, `npm run verify:evolution`
// -- required for its own dynamic import of src/lib/evolution-overlay.ts,
// see the file header above) and so COULD resolve availability.ts's "@/"
// imports if it imported that module, keeping HISUI_DEX_IDS/
// BDSP_NATIONAL_CAP_IDS as this script's own hand-built, independently-
// sourced sets is still deliberate: it's an independent second source
// for the sweep to check the real code against, not a shortcut that
// would just re-trust availability.ts's own possibly-buggy definition of
// "the Hisui dex"/"the BDSP national cap". HISUI_DEX_IDS is read from the
// same committed src/data/dex/hisui.json
// file the registry's `pokedexes: ["hisui"]` entry itself points at (not
// an independent literal), and the version-group-name strings passed to
// filterChainForGen below ("brilliant-diamond-shining-pearl",
// "legends-arceus") match games.ts's registered `versionGroupName`
// values exactly -- so this stays a hand-verified independent source #2,
// not a magic-number regression, even though it isn't a live import of
// the GAMES array. This MUST stay semantically identical to
// availability.ts's `nationalCapSpecies(493)` (a plain 1..max Set, same
// as EvolutionChainView.tsx's dexIdsForGame now gets for any
// `national-cap` game via that same function) -- if
// availability.ts's national-cap semantics ever change, this literal has
// to be updated by hand to match.
const repoRootForDex = fileURLToPath(new URL("..", import.meta.url));
const hisuiDex = JSON.parse(readFileSync(join(repoRootForDex, "src/data/dex/hisui.json"), "utf8"));
const HISUI_DEX_IDS = new Set(hisuiDex.map((e) => e.id));
const BDSP_NATIONAL_CAP_IDS = new Set(Array.from({ length: 493 }, (_, i) => i + 1));

// M15-A4: SV's curated availability set (733 species ids, the same source
// EvolutionChainView.tsx's staged sweep uses per the plan) and the Z-A
// dex union (lumiose-city.json 232 + hyperspace.json 132 = 364, zero
// overlap, confirmed live).
const SV_DEX_IDS = new Set(scarletVioletAvailability.availableSpeciesIds);
const ZA_DEX_IDS = new Set([
  ...lumioseCityDex.map((e) => e.id),
  ...hyperspaceDex.map((e) => e.id)
]);

// Item 3b: pinned PLA sweep transition-line count -- see the derivation
// comment at runPLASweep's check() call site. Derived live 2026-09-12
// AFTER item 5's trade-evolution curation landed (242 printed lines, one
// per stage across every unique evolution chain reachable from the 242
// Hisui-dex species) -- coincidentally equal to the Hisui dex's own size,
// since every chain in it happens to contribute exactly as many printed
// stage-lines as roots consumed once shared chains are deduplicated (this
// is NOT a general law, just this dex's actual shape; a future change to
// the dex or a chain's branching would legitimately move this number).
//
// M14-e1: dropped to 241 -- Manaphy (a Hisui-dex species, #240) no longer
// prints its own stage-line: it used to render as a child "unknown" stage
// under Phione, now it's pruned entirely (see the Phione/Manaphy fix in
// evolution.ts and the UNKNOWN_KIND_EXCEPTIONS comment above), so its one
// line disappears from the count while every other chain is unaffected.
const PLA_SWEEP_PINNED_LINE_COUNT = 241;

// M15-A4: pinned SV/Z-A sweep transition-line counts, same derivation
// style as PLA_SWEEP_PINNED_LINE_COUNT (one printed line per stage across
// every unique evolution chain reachable from the dex, deduplicated by
// chain id). Derived live 2026-09-13: SV -- 733 available species, 380
// unique chains, 730 lines.
//
// M15-B4 correction (review F1): the Z-A sweep's `gen` argument used to be
// the M15-A4 staging literal `8` (legends-za wasn't registered yet, so
// there was no real gen to read); now it reads ZA_REGISTRY_GEN (9, off the
// real GAMES entry). Live re-derivation with gen=9 produces 364 lines for
// legends-za's 364 dex species (a clean 1:1 -- every species resolves
// exactly one line, 0 "unknown", 0 unmapped-location), not the 363 this
// task's brief assumed (which was carrying the stale gen=8 staging value
// forward). The extra line is Crabrawler(739) -> Crabominable(740)
// (Hyperspace #087/#088): PokeAPI's evolution_details for this pair
// include an Ice Stone detail tagged to the scarlet-violet version group,
// which gen=8's cap excluded (Crabrawler/Crabominable are Gen VII
// species) but gen=9 correctly includes -- Bulbapedia "Crabrawler
// (Pokémon)" Evolution data (re-fetched 2026-09-13, quoted verbatim):
// "In {{game4|SMUSUM}}, Crabrawler evolves into Crabominable when leveled
// up at Mount Lanakila. In {{g|Scarlet and Violet}}, Crabrawler evolves
// when exposed to an Ice Stone." -- rendering as "In Sun, Moon, Ultra Sun
// and Ultra Moon... In Scarlet and Violet, Crabrawler evolves when
// exposed to an Ice Stone.", with the evolution box itself tagging the
// Ice Stone method "{{gameIcon|Sc}}{{gameIcon|V}} onwards" (Scarlet/
// Violet onwards, i.e. Gen IX+ -- Z-A's own version group, gen 9,
// qualifies). Switching to the correct registry gen (9) resolves this
// stage like every other Gen-IX-onwards-gated detail. 364, not 363, is
// the truthful pin.
const SV_SWEEP_PINNED_LINE_COUNT = 730;
const ZA_SWEEP_PINNED_LINE_COUNT = 364;

// --- self-re-exec with --experimental-strip-types if this Node build needs it ---

async function loadEvolutionLib() {
  const modUrl = new URL("../src/lib/evolution.ts", import.meta.url);
  try {
    return await import(modUrl.href);
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    const needsFlag =
      !process.env.__EVOLUTION_VERIFY_REEXEC &&
      /strip.?types|Unknown file extension|\.ts/i.test(message);
    if (needsFlag) {
      const result = spawnSync(
        process.execPath,
        ["--experimental-strip-types", fileURLToPath(import.meta.url), ...process.argv.slice(2)],
        { stdio: "inherit", env: { ...process.env, __EVOLUTION_VERIFY_REEXEC: "1" } }
      );
      process.exit(result.status ?? 1);
    }
    throw err;
  }
}

const { filterChainForGen, LOCATION_REGION } = await loadEvolutionLib();

// M15-A5 review round (F4): the SV sweep's `gen` argument used to be the
// literal `9`, hand-copied from the registry rather than READ from it --
// a future edit to games.ts's "scarlet" entry (e.g. a hypothetical future
// generation renumbering) could drift from this literal silently. Now
// read directly off the real, imported GAMES array (games.ts has zero
// "@/" imports, same as evolution.ts, so the same strip-types dynamic
// import works here with no alias-hook needed).
const { GAMES: EVOLUTION_VERIFY_GAMES } = await import(new URL("../src/lib/games.ts", import.meta.url).href);
const SV_REGISTRY_GAME = EVOLUTION_VERIFY_GAMES.find((g) => g.id === "scarlet");
// SV_REGISTRY_GEN is read here (module init, before `check`/`report` exist
// yet -- see below) so every sweep function defined below can close over
// it; the actual PASS/FAIL assertions for this constant are emitted later
// once `check` is initialized (grep "SV_REGISTRY_GAME" further down).
const SV_REGISTRY_GEN = SV_REGISTRY_GAME?.gen ?? 9;
// M15-B4: legends-za is now registered -- same pattern as SV_REGISTRY_GAME/
// SV_REGISTRY_GEN above (read off the real GAMES array, not a hand-copied
// literal); the Z-A sweep previously staged this as a literal `8` ahead of
// registration (M15-A4).
const ZA_REGISTRY_GAME = EVOLUTION_VERIFY_GAMES.find((g) => g.id === "legends-za");
const ZA_REGISTRY_GEN = ZA_REGISTRY_GAME?.gen ?? 9;

// M18-3 (item A, Opus review round 2 fix 2): src/lib/evolution-overlay.ts
// (dexIdsForGame + buildFormOverlay, extracted out of the "use client"
// EvolutionChainView.tsx so this gate can drive the SAME pure overlay
// logic the UI renders) has zero "@/" imports, same constraint as
// evolution.ts/games.ts above, so the same dynamic-import-by-URL trick
// works here with no alias-hook needed.
const { buildFormOverlay: EVOLUTION_OVERLAY_BUILD } = await import(
  new URL("../src/lib/evolution-overlay.ts", import.meta.url).href
);

// --- caching fetch ---

const fetchSpecies = (id) =>
  fetchJsonCached(`https://pokeapi.co/api/v2/pokemon-species/${id}`, `species-${id}`);

const fetchChain = (id) =>
  fetchJsonCached(`https://pokeapi.co/api/v2/evolution-chain/${id}`, `evo-${id}`);

function chainIdFromUrl(url) {
  const match = url.match(/\/evolution-chain\/(\d+)\/?$/);
  return match ? Number(match[1]) : NaN;
}

async function getChainForSpeciesId(id) {
  const species = await fetchSpecies(id);
  const chainId = chainIdFromUrl(species.evolution_chain.url);
  const chain = await fetchChain(chainId);
  return { species, chainId, chain: chain.chain };
}

// --- tiny concurrency pool ---

async function mapPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// --- helpers ---

function flat(stages) {
  return stages.flat();
}

function findStage(stages, speciesId) {
  return flat(stages).find((s) => s.speciesId === speciesId);
}

function reverseKubfuDetails(link) {
  const copy = {
    ...link,
    evolution_details: [...link.evolution_details],
    evolves_to: link.evolves_to.map((child) => reverseKubfuDetails(child))
  };
  if (speciesIdFromChainLink(copy) === 891) {
    copy.evolves_to = copy.evolves_to.map((child) =>
      speciesIdFromChainLink(child) === 892
        ? { ...child, evolution_details: [...child.evolution_details].reverse() }
        : child
    );
  }
  return copy;
}

function methodsForStage(stage) {
  if (!stage?.method) return [];
  return [stage.method, ...(stage.alternatives ?? [])];
}

let failures = 0;
const report = [];

function check(label, ok, detail) {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` -- ${detail}` : ""}`);
  if (!ok) failures++;
}

// --- named cases ---

async function runNamedCases() {
  // Onix (species 95): onix -> steelix (trade + metal-coat)
  {
    const { chain } = await getChainForSpeciesId(95);
    const gen1 = filterChainForGen(chain, 1, GEN_DEFAULT_VG[1]);
    check(
      "Onix gen1 == [[onix]]",
      gen1.length === 1 && gen1[0].length === 1 && gen1[0][0].speciesId === 95,
      JSON.stringify(gen1)
    );

    const gen2 = filterChainForGen(chain, 2, GEN_DEFAULT_VG[2]);
    const steelix = findStage(gen2, 208);
    check(
      "Onix gen2 includes steelix (tradeItem/metal-coat)",
      !!steelix && steelix.method?.kind === "tradeItem" && steelix.method?.item === "metal-coat" && steelix.alternatives === undefined,
      JSON.stringify(steelix)
    );
  }

  // Phione (489) -> Manaphy (490): M14-e1 fix -- PokeAPI groups them into
  // one evolution_chain with Manaphy carrying ZERO evolution_details, but
  // Bulbapedia's Phione page states VERBATIM: "It is not known to evolve
  // into or from any other Pokémon, but can be obtained by breeding
  // Manaphy or another Phione with Ditto." (a breeding relationship, not
  // an evolution). The PREVIOUS behavior here (rendering an "unknown"/
  // "Special condition" stage for Manaphy) was corrected: a zero-details
  // child is now pruned entirely, so Manaphy does not appear as a child
  // of Phione at all.
  {
    const { chain } = await getChainForSpeciesId(489);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const manaphy = findStage(gen4, 490);
    check(
      'Phione -> Manaphy: Manaphy is pruned (not rendered as an \'unknown\'/Special-condition evolution) -- Bulbapedia: "It is not known to evolve into or from any other Pokémon"',
      manaphy == null,
      JSON.stringify(manaphy)
    );
    check(
      "Phione: renders as a root with no further stage",
      gen4.length === 1 && gen4[0].length === 1 && gen4[0][0].speciesId === 489,
      JSON.stringify(gen4)
    );
  }

  // Pikachu (species 25): pichu -> pikachu -> raichu
  {
    const { chain } = await getChainForSpeciesId(25);
    const gen1 = filterChainForGen(chain, 1, GEN_DEFAULT_VG[1]);
    check(
      "Pikachu gen1 roots at pikachu == [[pikachu],[raichu]]",
      gen1.length === 2 &&
        gen1[0].length === 1 &&
        gen1[0][0].speciesId === 25 &&
        gen1[0][0].method === null &&
        gen1[1].length === 1 &&
        gen1[1][0].speciesId === 26,
      JSON.stringify(gen1)
    );

    const gen2 = filterChainForGen(chain, 2, GEN_DEFAULT_VG[2]);
    const pikachuStage = findStage(gen2, 25);
    check(
      "Pikachu gen2 == [[pichu],[pikachu],[raichu]] with pichu->pikachu happiness",
      gen2.length === 3 &&
        gen2[0][0]?.speciesId === 172 &&
        gen2[1][0]?.speciesId === 25 &&
        gen2[2][0]?.speciesId === 26 &&
        !!pikachuStage?.method?.kind?.startsWith("happiness"),
      JSON.stringify(gen2)
    );
  }

  // Golbat (species 42): zubat -> golbat -> crobat (happiness)
  {
    const { chain } = await getChainForSpeciesId(42);
    const gen1 = filterChainForGen(chain, 1, GEN_DEFAULT_VG[1]);
    check(
      "Golbat gen1 == [[zubat],[golbat]]",
      gen1.length === 2 && gen1[0][0]?.speciesId === 41 && gen1[1][0]?.speciesId === 42,
      JSON.stringify(gen1)
    );

    const gen2 = filterChainForGen(chain, 2, GEN_DEFAULT_VG[2]);
    const crobat = findStage(gen2, 169);
    check(
      "Golbat gen2 adds crobat (happiness)",
      gen2.length === 3 && !!crobat && crobat.method?.kind?.startsWith("happiness"),
      JSON.stringify(crobat)
    );
  }

  // Eevee (species 133): branching chain
  {
    const { chain } = await getChainForSpeciesId(133);
    const gen1 = filterChainForGen(chain, 1, GEN_DEFAULT_VG[1]);
    check(
      "Eevee gen1 has 3 branches",
      gen1.length === 2 && gen1[1].length === 3,
      JSON.stringify(gen1.map((c) => c.length))
    );

    const gen2 = filterChainForGen(chain, 2, GEN_DEFAULT_VG[2]);
    const espeon = findStage(gen2, 196);
    const umbreon = findStage(gen2, 197);
    check(
      "Eevee gen2 has 5 branches, espeon happinessDay, umbreon happinessNight",
      gen2.length === 2 &&
        gen2[1].length === 5 &&
        espeon?.method?.kind === "happinessDay" &&
        umbreon?.method?.kind === "happinessNight",
      JSON.stringify({ branches: gen2[1]?.length, espeon, umbreon })
    );

    const gen3 = filterChainForGen(chain, 3, GEN_DEFAULT_VG[3]);
    check(
      "Eevee gen3 still has 5 branches",
      gen3.length === 2 && gen3[1].length === 5,
      JSON.stringify(gen3.map((c) => c.length))
    );
  }

  // Marill (species 183): azurill (298, gen3 baby) -> marill -> azumarill
  {
    const { chain } = await getChainForSpeciesId(183);
    const gen2 = filterChainForGen(chain, 2, GEN_DEFAULT_VG[2]);
    check(
      "Marill gen2 roots at marill",
      gen2[0]?.length === 1 && gen2[0][0].speciesId === 183 && gen2[0][0].method === null,
      JSON.stringify(gen2[0])
    );

    const gen3 = filterChainForGen(chain, 3, GEN_DEFAULT_VG[3]);
    check(
      "Marill gen3 roots at azurill",
      gen3[0]?.length === 1 && gen3[0][0].speciesId === 298 && gen3[0][0].method === null,
      JSON.stringify(gen3[0])
    );
  }

  // Feebas (species 349): feebas -> milotic (beauty)
  {
    const { chain } = await getChainForSpeciesId(349);
    const gen3 = filterChainForGen(chain, 3, GEN_DEFAULT_VG[3]);
    const milotic = findStage(gen3, 350);
    check(
      "Feebas gen3 milotic evolves via beauty",
      !!milotic && milotic.method?.kind === "beauty",
      JSON.stringify(milotic)
    );
  }

  // --- M9d: Gen IV evolution method kinds ---

  // Tyrogue (species 236): three-way physical-stats branch, gen2
  {
    const { chain } = await getChainForSpeciesId(236);
    const gen2 = filterChainForGen(chain, 2, GEN_DEFAULT_VG[2]);
    const hitmonlee = findStage(gen2, 106);
    const hitmonchan = findStage(gen2, 107);
    const hitmontop = findStage(gen2, 237);
    check(
      "Tyrogue gen2: Hitmonlee atk>def, Hitmonchan atk<def, Hitmontop atk=def",
      hitmonlee?.method?.kind === "stats" &&
        hitmonlee.method.stats === "atk>def" &&
        hitmonchan?.method?.kind === "stats" &&
        hitmonchan.method.stats === "atk<def" &&
        hitmontop?.method?.kind === "stats" &&
        hitmontop.method.stats === "atk=def",
      JSON.stringify({ hitmonlee, hitmonchan, hitmontop })
    );
  }

  // Shedinja (species 292): Nincada -> Ninjask + Shedinja (trigger: shed), gen3
  {
    const { chain } = await getChainForSpeciesId(292);
    const gen3 = filterChainForGen(chain, 3, GEN_DEFAULT_VG[3]);
    const shedinja = findStage(gen3, 292);
    check(
      "Shedinja gen3 evolves via shed",
      !!shedinja && shedinja.method?.kind === "shed",
      JSON.stringify(shedinja)
    );
  }

  // Gallade (species 475) / Froslass (species 478): use-item + gender, gen4
  {
    const { chain } = await getChainForSpeciesId(475);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const gallade = findStage(gen4, 475);
    check(
      "Gallade gen4 evolves via useItemGender male dawn-stone",
      !!gallade &&
        gallade.method?.kind === "useItemGender" &&
        gallade.method.item === "dawn-stone" &&
        gallade.method.gender === "male",
      JSON.stringify(gallade)
    );
  }
  {
    const { chain } = await getChainForSpeciesId(478);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const froslass = findStage(gen4, 478);
    check(
      "Froslass gen4 evolves via useItemGender female dawn-stone",
      !!froslass &&
        froslass.method?.kind === "useItemGender" &&
        froslass.method.item === "dawn-stone" &&
        froslass.method.gender === "female",
      JSON.stringify(froslass)
    );
  }

  // Magnezone (species 462): location method, and version-group-first
  // detail selection -- proven by asking for gen4 under sword-shield's own
  // version group name and getting sword-shield's useItem method back even
  // though sword-shield is a Gen VIII version group.
  {
    const { chain } = await getChainForSpeciesId(462);
    const gen4Diamond = filterChainForGen(chain, 4, "diamond-pearl");
    const magnezoneDiamond = findStage(gen4Diamond, 462);
    check(
      "Magnezone gen4/diamond-pearl evolves via location mt-coronet",
      !!magnezoneDiamond &&
        magnezoneDiamond.method?.kind === "location" &&
        magnezoneDiamond.method.location === "mt-coronet",
      JSON.stringify(magnezoneDiamond)
    );

    const gen4SwordShield = filterChainForGen(chain, 4, "sword-shield");
    const magnezoneSwordShield = findStage(gen4SwordShield, 462);
    check(
      "Magnezone filterChainForGen(chain, 4, 'sword-shield') proves VG-first selection: useItem thunder-stone",
      !!magnezoneSwordShield &&
        magnezoneSwordShield.method?.kind === "useItem" &&
        magnezoneSwordShield.method.item === "thunder-stone",
      JSON.stringify(magnezoneSwordShield)
    );
  }

  // Weavile (species 461): level up holding razor-claw at night, gen4
  {
    const { chain } = await getChainForSpeciesId(461);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const weavile = findStage(gen4, 461);
    check(
      "Weavile gen4 evolves via levelHoldingItem razor-claw at night",
      !!weavile &&
        weavile.method?.kind === "levelHoldingItem" &&
        weavile.method.item === "razor-claw" &&
        weavile.method.time === "night",
      JSON.stringify(weavile)
    );
  }

  // Chansey (species 113): Happiny -> Chansey, level up holding oval-stone by day, gen4
  {
    const { chain } = await getChainForSpeciesId(113);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const chansey = findStage(gen4, 113);
    check(
      "Chansey gen4 evolves via levelHoldingItem oval-stone by day",
      !!chansey &&
        chansey.method?.kind === "levelHoldingItem" &&
        chansey.method.item === "oval-stone" &&
        chansey.method.time === "day",
      JSON.stringify(chansey)
    );
  }

  // Burmy (species 412): Wormadam (female) / Mothim (male), gen4
  {
    const { chain } = await getChainForSpeciesId(413);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const wormadam = findStage(gen4, 413);
    const mothim = findStage(gen4, 414);
    check(
      "Wormadam female / Mothim male, both levelGender, gen4",
      !!wormadam &&
        wormadam.method?.kind === "levelGender" &&
        wormadam.method.gender === "female" &&
        !!mothim &&
        mothim.method?.kind === "levelGender" &&
        mothim.method.gender === "male",
      JSON.stringify({ wormadam, mothim })
    );
  }

  // Mamoswine (species 473): Piloswine -> Mamoswine, knownMove ancient-power, gen4
  {
    const { chain } = await getChainForSpeciesId(473);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const mamoswine = findStage(gen4, 473);
    check(
      "Mamoswine gen4 evolves via knownMove ancient-power",
      !!mamoswine && mamoswine.method?.kind === "knownMove" && mamoswine.method.move === "ancient-power",
      JSON.stringify(mamoswine)
    );
  }

  // Mantine (species 458 chain root -> Mantyke pruned pre-gen4): partySpecies
  // remoraid at gen4, and re-rooted at Mantine (Mantyke pruned) at gen2.
  {
    const { chain } = await getChainForSpeciesId(458);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const mantine4 = findStage(gen4, 226);
    check(
      "Mantine gen4 evolves via partySpecies remoraid",
      !!mantine4 && mantine4.method?.kind === "partySpecies" && mantine4.method.species === "remoraid",
      JSON.stringify(mantine4)
    );

    const gen2 = filterChainForGen(chain, 2, GEN_DEFAULT_VG[2]);
    check(
      "Mantine gen2 re-roots at Mantine (Mantyke pruned, doesn't exist until gen4)",
      gen2.length === 1 && gen2[0].length === 1 && gen2[0][0].speciesId === 226 && gen2[0][0].method === null,
      JSON.stringify(gen2)
    );
  }

  // Pikachu still the root at gen1 (regression -- unaffected by the M9d
  // detail-selection rewrite).
  {
    const { chain } = await getChainForSpeciesId(25);
    const gen1 = filterChainForGen(chain, 1, GEN_DEFAULT_VG[1]);
    check(
      "Pikachu still roots at gen1 after M9d rewrite (regression)",
      gen1[0]?.length === 1 && gen1[0][0].speciesId === 25 && gen1[0][0].method === null,
      JSON.stringify(gen1[0])
    );
  }

  // --- reviewer follow-up: HGSS has no Sinnoh location-evolution sites ---
  // (Ice Rock/Mt. Coronet/Eterna Forest don't exist there), so location
  // evolutions must be PRUNED (not shown with a Sinnoh-only location) when
  // the game's own region isn't Sinnoh and the detail wasn't an exact
  // version-group match.

  // Eevee (species 133) under gen4/heartgold-soulsilver/johto: still 5
  // branches (vaporeon/jolteon/flareon/espeon/umbreon), no location branch
  // (leafeon/glaceon pruned -- Eterna Forest/Route 217 don't exist in HGSS).
  {
    const { chain } = await getChainForSpeciesId(133);
    const gen4Johto = filterChainForGen(chain, 4, "heartgold-soulsilver", "johto");
    const branches = gen4Johto[1] ?? [];
    check(
      "Eevee gen4/heartgold-soulsilver/johto has exactly 5 branches, none location",
      gen4Johto.length === 2 &&
        branches.length === 5 &&
        branches.every((s) => s.method?.kind !== "location"),
      JSON.stringify(branches.map((s) => ({ name: s.name, kind: s.method?.kind })))
    );
  }

  // Eevee under gen4/diamond-pearl/sinnoh: still 7 branches (leafeon and
  // glaceon included -- Sinnoh has both sites).
  {
    const { chain } = await getChainForSpeciesId(133);
    const gen4Sinnoh = filterChainForGen(chain, 4, "diamond-pearl", "sinnoh");
    const branches = gen4Sinnoh[1] ?? [];
    check(
      "Eevee gen4/diamond-pearl/sinnoh still has 7 branches",
      gen4Sinnoh.length === 2 && branches.length === 7,
      JSON.stringify(branches.map((s) => s.name))
    );
  }

  // Magneton (species 82) under gen4/heartgold-soulsilver/johto: no
  // children at all -- Magnezone's only Gen IV evolution site is Mt.
  // Coronet, which doesn't exist in HGSS.
  {
    const { chain } = await getChainForSpeciesId(82);
    const gen4Johto = filterChainForGen(chain, 4, "heartgold-soulsilver", "johto");
    const magneton = findStage(gen4Johto, 82);
    const magnezone = findStage(gen4Johto, 462);
    check(
      "Magneton gen4/heartgold-soulsilver/johto has no children (Mt. Coronet doesn't exist in HGSS)",
      !!magneton && !magnezone,
      JSON.stringify({ columnsAfterMagneton: gen4Johto.length, magnezone })
    );
  }

  // --- Fix round (M12 Task d) ---

  // Magnezone/Probopass/Vikavolt (species 462/476/738): PokeAPI tags BOTH
  // Blush Mountain and Vast Poni Canyon "sun-moon" for each of these three
  // species (no "ultra-sun-ultra-moon"-tagged entry exists at all for any
  // of these transitions -- confirmed live), and PokeAPI does not even
  // list the two duplicate details in a consistent order across the three
  // species (Vikavolt's order is the reverse of Magnezone's/Probopass's).
  // Without LOCATION_OVERRIDE_BY_GAME, pickDetail's first-match-wins would
  // therefore give inconsistent, order-dependent answers per species. Per
  // Bulbapedia's "Special magnetic field" article, Vast Poni Canyon has
  // the field in ALL FOUR mainline games (Sun/Moon/Ultra Sun/Ultra Moon);
  // Blush Mountain is an Ultra Sun/Ultra Moon-ADDITIONAL site, never the
  // one game-specific answer, so every game for all three species must
  // resolve to Vast Poni Canyon.
  for (const id of [462, 476, 738]) {
    const { chain } = await getChainForSpeciesId(id);
    const sun = filterChainForGen(chain, 7, "sun-moon", "alola", "sun");
    const moon = filterChainForGen(chain, 7, "sun-moon", "alola", "moon");
    const ultraSun = filterChainForGen(chain, 7, "ultra-sun-ultra-moon", "alola", "ultra-sun");
    const ultraMoon = filterChainForGen(chain, 7, "ultra-sun-ultra-moon", "alola", "ultra-moon");
    const sunStage = findStage(sun, id);
    const moonStage = findStage(moon, id);
    const ultraSunStage = findStage(ultraSun, id);
    const ultraMoonStage = findStage(ultraMoon, id);
    check(
      `species #${id}: Sun evolves via Vast Poni Canyon`,
      sunStage?.method?.kind === "location" && sunStage.method.location === "vast-poni-canyon",
      JSON.stringify(sunStage)
    );
    check(
      `species #${id}: Moon evolves via Vast Poni Canyon`,
      moonStage?.method?.kind === "location" && moonStage.method.location === "vast-poni-canyon",
      JSON.stringify(moonStage)
    );
    check(
      `species #${id}: Ultra Sun evolves via Vast Poni Canyon`,
      ultraSunStage?.method?.kind === "location" && ultraSunStage.method.location === "vast-poni-canyon",
      JSON.stringify(ultraSunStage)
    );
    check(
      `species #${id}: Ultra Moon evolves via Vast Poni Canyon`,
      ultraMoonStage?.method?.kind === "location" && ultraMoonStage.method.location === "vast-poni-canyon",
      JSON.stringify(ultraMoonStage)
    );
  }

  // Durable guard (review item 1): for each Gen VII mainline game, the
  // three special-magnetic-field species (462/476/738) must all resolve
  // to the SAME location slug. The sweep and unknown-kind gates below
  // never pass a gameId, so per-game version-locking is only exercised by
  // these named cases -- this is precisely how Vikavolt's reversed
  // PokeAPI detail order slipped through review round 1, so this asserts
  // the class of bug (any future array-order accident across this trio)
  // rather than just this one instance.
  {
    const magneticFieldSpecies = [462, 476, 738];
    const gamesByVg = [
      { vg: "sun-moon", games: ["sun", "moon"] },
      { vg: "ultra-sun-ultra-moon", games: ["ultra-sun", "ultra-moon"] }
    ];
    for (const { vg, games } of gamesByVg) {
      for (const gameId of games) {
        const locations = [];
        for (const id of magneticFieldSpecies) {
          const { chain } = await getChainForSpeciesId(id);
          const stages = filterChainForGen(chain, 7, vg, "alola", gameId);
          const stage = findStage(stages, id);
          locations.push(stage?.method?.kind === "location" ? stage.method.location : undefined);
        }
        const allSame = locations.every((loc) => loc != null && loc === locations[0]);
        check(
          `Special magnetic field consistency: species 462/476/738 all resolve to the same location under ${gameId}`,
          allSame,
          JSON.stringify({ gameId, locations })
        );
      }
    }
  }

  // Rockruff (species 744) -> Lycanroc: all three evolution_details
  // (day/night/dusk) are tagged "sun-moon" with no other distinguishing
  // field -- version-locked by the SPECIFIC game, not the shared version
  // group. Bulbapedia: Sun/Ultra Sun -> Midday (day), Moon/Ultra Moon ->
  // Midnight (night).
  {
    const { chain } = await getChainForSpeciesId(744);
    const sun = filterChainForGen(chain, 7, "sun-moon", "alola", "sun");
    const moon = filterChainForGen(chain, 7, "sun-moon", "alola", "moon");
    const ultraSun = filterChainForGen(chain, 7, "ultra-sun-ultra-moon", "alola", "ultra-sun");
    const ultraMoon = filterChainForGen(chain, 7, "ultra-sun-ultra-moon", "alola", "ultra-moon");
    const lycanrocSun = findStage(sun, 745);
    const lycanrocMoon = findStage(moon, 745);
    const lycanrocUltraSun = findStage(ultraSun, 745);
    const lycanrocUltraMoon = findStage(ultraMoon, 745);
    check(
      "Rockruff: Sun evolves Lycanroc via levelDay (Midday Form)",
      lycanrocSun?.method?.kind === "levelDay" && lycanrocSun.method.level === 25 && lycanrocSun.alternatives === undefined,
      JSON.stringify(lycanrocSun)
    );
    check(
      "Rockruff: Moon evolves Lycanroc via levelNight (Midnight Form)",
      lycanrocMoon?.method?.kind === "levelNight" && lycanrocMoon.method.level === 25 && lycanrocMoon.alternatives === undefined,
      JSON.stringify(lycanrocMoon)
    );
    check(
      "Rockruff: Ultra Sun evolves Lycanroc via levelDay (Midday Form)",
      lycanrocUltraSun?.method?.kind === "levelDay" && lycanrocUltraSun.method.level === 25 && lycanrocUltraSun.alternatives === undefined,
      JSON.stringify(lycanrocUltraSun)
    );
    check(
      "Rockruff: Ultra Moon evolves Lycanroc via levelNight (Midnight Form)",
      lycanrocUltraMoon?.method?.kind === "levelNight" && lycanrocUltraMoon.method.level === 25 && lycanrocUltraMoon.alternatives === undefined,
      JSON.stringify(lycanrocUltraMoon)
    );
    // Regression: without a gameId (every Gen I-VI named case above, and
    // the sweep/unknown-kind gates below), behavior is UNCHANGED --
    // day always wins the tie, same as before this fix round.
    const noGameId = filterChainForGen(chain, 7, "sun-moon", "alola");
    const lycanrocNoGameId = findStage(noGameId, 745);
    check(
      "Rockruff: no gameId falls back to levelDay (unchanged pre-fix-round behavior)",
      lycanrocNoGameId?.method?.kind === "levelDay" && lycanrocNoGameId.alternatives === undefined,
      JSON.stringify(lycanrocNoGameId)
    );
  }

  // Cosmog (species 789) -> Cosmoem (790) -> Solgaleo/Lunala: Cosmoem has
  // TWO children, each with its OWN single "sun-moon"-tagged detail -- no
  // field disambiguates which branch belongs to which specific game, so
  // without VERSION_LOCKED_CHILD_GAMES both render as reachable under
  // every Gen VII game. Bulbapedia: Sun/Ultra Sun -> Solgaleo, Moon/Ultra
  // Moon -> Lunala.
  {
    const { chain } = await getChainForSpeciesId(789);
    const sun = filterChainForGen(chain, 7, "sun-moon", "alola", "sun");
    const moon = filterChainForGen(chain, 7, "sun-moon", "alola", "moon");
    const ultraSun = filterChainForGen(chain, 7, "ultra-sun-ultra-moon", "alola", "ultra-sun");
    const ultraMoon = filterChainForGen(chain, 7, "ultra-sun-ultra-moon", "alola", "ultra-moon");
    check(
      "Cosmoem: Sun reaches Solgaleo (791) only, not Lunala (792)",
      !!findStage(sun, 791) && !findStage(sun, 792),
      JSON.stringify(flat(sun).map((s) => s.name))
    );
    check(
      "Cosmoem: Moon reaches Lunala (792) only, not Solgaleo (791)",
      !!findStage(moon, 792) && !findStage(moon, 791),
      JSON.stringify(flat(moon).map((s) => s.name))
    );
    check(
      "Cosmoem: Ultra Sun reaches Solgaleo (791) only",
      !!findStage(ultraSun, 791) && !findStage(ultraSun, 792),
      JSON.stringify(flat(ultraSun).map((s) => s.name))
    );
    check(
      "Cosmoem: Ultra Moon reaches Lunala (792) only",
      !!findStage(ultraMoon, 792) && !findStage(ultraMoon, 791),
      JSON.stringify(flat(ultraMoon).map((s) => s.name))
    );
    // Regression: without a gameId, BOTH branches remain reachable --
    // unchanged pre-fix-round behavior (this is what every existing
    // named case and the sweep/unknown-kind gates still exercise).
    const noGameId = filterChainForGen(chain, 7, "sun-moon", "alola");
    check(
      "Cosmoem: no gameId keeps both Solgaleo and Lunala reachable (unchanged pre-fix-round behavior)",
      !!findStage(noGameId, 791) && !!findStage(noGameId, 792),
      JSON.stringify(flat(noGameId).map((s) => s.name))
    );
  }

  // --- Gen VIII mechanics (M13) ---
  // Sword/Shield's custom evolution triggers are preserved as actionable
  // methods while the form branches remain species-level. The curated
  // roster set keeps Legends: Arceus-only branches out of these checks.
  const swordShieldEvolutionGroups = ["sword-shield", "the-isle-of-armor", "the-crown-tundra"];

  // Kubfu (891) -> Urshifu (892) is the one species-level transition where
  // the Isle of Armor source supplies two simultaneous choices for the same
  // target. Keep both exact source details, in a fixed Darkness/Waters order,
  // while rejecting the later Scarlet/Violet scroll details and all other
  // ambiguous transitions from the alternatives field.
  {
    const { chain } = await getChainForSpeciesId(891);
    const direct = filterChainForGen(
      chain,
      8,
      "the-isle-of-armor",
      "galar",
      "sword",
      SWORD_SHIELD_EVOLUTION_IDS
    );
    const directUrshifu = findStage(direct, 892);
    check(
      "Kubfu: direct Isle of Armor resolution has one Urshifu stage with Darkness then Waters",
      directUrshifu?.method?.location === "tower-of-darkness" &&
        directUrshifu.alternatives?.length === 1 &&
        directUrshifu.alternatives[0]?.location === "tower-of-waters",
      JSON.stringify(directUrshifu)
    );
    check(
      "Kubfu: direct Isle of Armor resolution excludes Scarlet/Violet scroll leakage",
      directUrshifu?.method?.kind === "location" &&
        directUrshifu.alternatives?.every((method) => method.kind === "location") &&
        JSON.stringify([directUrshifu.method.location, ...(directUrshifu.alternatives ?? []).map((method) => method.location)]) ===
          JSON.stringify(["tower-of-darkness", "tower-of-waters"]),
      JSON.stringify(directUrshifu)
    );

    const reversed = filterChainForGen(
      reverseKubfuDetails(chain),
      8,
      "the-isle-of-armor",
      "galar",
      "shield",
      SWORD_SHIELD_EVOLUTION_IDS
    );
    const reversedUrshifu = findStage(reversed, 892);
    check(
      "Kubfu: Darkness then Waters order is independent of upstream detail order",
      JSON.stringify([reversedUrshifu?.method?.location, ...(reversedUrshifu?.alternatives ?? []).map((method) => method.location)]) ===
        JSON.stringify(["tower-of-darkness", "tower-of-waters"]),
      JSON.stringify(reversedUrshifu)
    );

    for (const gameId of ["sword", "shield"]) {
      const appCombined = filterChainForGen(
        chain,
        8,
        swordShieldEvolutionGroups,
        "galar",
        gameId,
        SWORD_SHIELD_EVOLUTION_IDS
      );
      const appUrshifu = findStage(appCombined, 892);
      check(
        `Kubfu: app ${gameId} combined evolution-version groups preserve both tower methods`,
        appUrshifu?.method?.location === "tower-of-darkness" &&
          appUrshifu.alternatives?.length === 1 &&
          appUrshifu.alternatives[0]?.location === "tower-of-waters",
        JSON.stringify(appUrshifu)
      );
    }
  }

  {
    const { chain } = await getChainForSpeciesId(868);
    const sword = filterChainForGen(
      chain,
      8,
      swordShieldEvolutionGroups,
      "galar",
      "sword",
      SWORD_SHIELD_EVOLUTION_IDS
    );
    const alcremie = findStage(sword, 869);
    check(
      "Milcery: Sword evolves into Alcremie via a Sweet-held spin",
      alcremie?.method?.kind === "spin" && alcremie.method.item === "sweet" && alcremie.alternatives == null,
      JSON.stringify(alcremie)
    );
  }

  {
    const { chain } = await getChainForSpeciesId(83);
    const sword = filterChainForGen(
      chain,
      8,
      swordShieldEvolutionGroups,
      "galar",
      "sword",
      SWORD_SHIELD_EVOLUTION_IDS
    );
    const sirfetchd = findStage(sword, 865);
    // M16-C RETIRED: the species-level "three-critical-hits" trigger
    // detection (which used to hardcode this exact Bulbapedia fact
    // unconditionally, regardless of which Farfetch'd form was active) is
    // removed from evolution.ts -- form-evolutions.json row fe-022 now
    // supplies this, form-gated, applied by EvolutionChainView's overlay
    // (UI-layer, not exercised by this script). The species-level
    // resolver intentionally falls through to "unknown" (see
    // UNKNOWN_KIND_EXCEPTIONS below); this test now asserts THAT, plus
    // that fe-022 itself still carries the expected shape.
    check(
      'Galarian Farfetch\'d: species-level resolver now falls through to "unknown" (three-critical-hits retired, see fe-022)',
      sirfetchd?.method?.kind === "unknown",
      JSON.stringify(sirfetchd)
    );
    const fe022 = formEvolutionRows.find((r) => r.id === "fe-022");
    check(
      "fe-022 (form-evolutions.json) covers Galarian Farfetch'd -> Sirfetch'd, criticalHits x3, sword/shield",
      fe022?.from?.speciesId === 83 &&
        fe022.from.form === "galar" &&
        fe022.to?.speciesId === 865 &&
        fe022.method?.kind === "criticalHits" &&
        fe022.method.hits === 3 &&
        JSON.stringify(fe022.games.slice().sort()) === JSON.stringify(["shield", "sword"]),
      JSON.stringify(fe022)
    );
  }

  // M18-3 (item A): Basculin White-Striped -> Basculegion is a single
  // species-level transition (PokeAPI chain 280) that curated
  // form-evolutions.json rows split into TWO distinct child FORMS by the
  // caught Basculin's gender -- fe-113 (male -> Basculegion base) and
  // fe-114 (female -> "basculegion-female"). Both rows must carry the
  // same `from` (550/white-striped), the same games (legends-arceus,
  // scarlet, violet), the same recoilDamage/294 method shape, and their
  // OWN distinct `to.form` + `method.gender` -- exactly what
  // EvolutionChainView's isGenderSplitAcrossForms branch (M18-3) keys
  // off of to render two separate cards instead of collapsing into one.
  // This gate only asserts the curated DATA's shape (the overlay render
  // itself is UI-layer, not exercised by this script, per the fe-022/
  // fe-060/fe-034 precedent above).
  {
    const fe113 = formEvolutionRows.find((r) => r.id === "fe-113");
    const fe114 = formEvolutionRows.find((r) => r.id === "fe-114");
    const sharedGames = JSON.stringify(["legends-arceus", "scarlet", "violet"]);
    check(
      "fe-113 (form-evolutions.json): Basculin White-Striped -> Basculegion base, recoilDamage 294, male",
      fe113?.from?.speciesId === 550 &&
        fe113.from.form === "white-striped" &&
        fe113.to?.speciesId === 902 &&
        (fe113.to.form === "base" || fe113.to.form === undefined) &&
        fe113.method?.kind === "recoilDamage" &&
        fe113.method.damage === 294 &&
        fe113.method.gender === "male" &&
        JSON.stringify(fe113.games.slice().sort()) === sharedGames,
      JSON.stringify(fe113)
    );
    check(
      "fe-114 (form-evolutions.json): Basculin White-Striped -> Basculegion-Female, recoilDamage 294, female",
      fe114?.from?.speciesId === 550 &&
        fe114.from.form === "white-striped" &&
        fe114.to?.speciesId === 902 &&
        fe114.to.form === "female" &&
        fe114.method?.kind === "recoilDamage" &&
        fe114.method.damage === 294 &&
        fe114.method.gender === "female" &&
        JSON.stringify(fe114.games.slice().sort()) === sharedGames,
      JSON.stringify(fe114)
    );
    check(
      "fe-113/fe-114: two DIFFERENT destination forms (base vs basculegion-female), same species, both gender-gated",
      fe113 && fe114 && (fe113.to.form ?? "base") !== fe114.to.form && fe113.method.gender !== fe114.method.gender,
      `fe113.to=${JSON.stringify(fe113?.to)} fe114.to=${JSON.stringify(fe114?.to)}`
    );
  }

  {
    const { chain } = await getChainForSpeciesId(562);
    const sword = filterChainForGen(
      chain,
      8,
      swordShieldEvolutionGroups,
      "galar",
      "sword",
      SWORD_SHIELD_EVOLUTION_IDS
    );
    const runerigus = findStage(sword, 867);
    // M16-C RETIRED: same shape as Sirfetch'd above -- the species-level
    // "take-damage" trigger detection (which hardcoded targetSpeciesId
    // === 867 to fill in "dusty-bowl") is removed; form-evolutions.json
    // rows fe-021 (sword/shield, dusty-bowl) and fe-021b (legends-za,
    // coulant-waterway) now supply this, form-gated and per-game.
    check(
      'Galarian Yamask: species-level resolver now falls through to "unknown" (take-damage retired, see fe-021/fe-021b)',
      runerigus?.method?.kind === "unknown",
      JSON.stringify(runerigus)
    );
    const fe021 = formEvolutionRows.find((r) => r.id === "fe-021");
    const fe021b = formEvolutionRows.find((r) => r.id === "fe-021b");
    check(
      "fe-021 (form-evolutions.json) covers Galarian Yamask -> Runerigus, damageTaken 49 @ dusty-bowl, sword/shield",
      fe021?.from?.speciesId === 562 &&
        fe021.from.form === "galar" &&
        fe021.to?.speciesId === 867 &&
        fe021.method?.kind === "damageTaken" &&
        fe021.method.damage === 49 &&
        fe021.method.location === "dusty-bowl" &&
        JSON.stringify(fe021.games.slice().sort()) === JSON.stringify(["shield", "sword"]),
      JSON.stringify(fe021)
    );
    check(
      "fe-021b (form-evolutions.json) covers the same transition under legends-za via coulant-waterway",
      fe021b?.from?.speciesId === 562 &&
        fe021b.from.form === "galar" &&
        fe021b.to?.speciesId === 867 &&
        fe021b.method?.kind === "damageTaken" &&
        fe021b.method.location === "coulant-waterway" &&
        JSON.stringify(fe021b.games) === JSON.stringify(["legends-za"]),
      JSON.stringify(fe021b)
    );
  }

  {
    const { chain } = await getChainForSpeciesId(789);
    const sword = filterChainForGen(
      chain,
      8,
      swordShieldEvolutionGroups,
      "galar",
      "sword",
      SWORD_SHIELD_EVOLUTION_IDS
    );
    const shield = filterChainForGen(
      chain,
      8,
      swordShieldEvolutionGroups,
      "galar",
      "shield",
      SWORD_SHIELD_EVOLUTION_IDS
    );
    check(
      "Cosmoem: Sword reaches Solgaleo only",
      !!findStage(sword, 791) && !findStage(sword, 792),
      JSON.stringify(flat(sword).map((s) => s.name))
    );
    check(
      "Cosmoem: Shield reaches Lunala only",
      !!findStage(shield, 792) && !findStage(shield, 791),
      JSON.stringify(flat(shield).map((s) => s.name))
    );
  }

  // --- M14-d: Legends: Arceus evolution methods + ISOLATED_VERSION_GROUPS ---
  //
  // Live-confirmed 2026-09-12 against PokeAPI evolution-chain data (see
  // scratchpad dumps referenced in the M14-d report). PLA_CAPS games don't
  // exist in GAMES yet (M14-e registers brilliant-diamond/shining-pearl/
  // legends-arceus) -- these cases build the game parameters from literals
  // the way earlier staging milestones did, exactly as filterChainForGen's
  // signature already supports (gen, versionGroupName, region, gameId,
  // dexIds).

  // Stantler (234) -> Wyrdeer (899): agile-style-move, used_move
  // psyshield-bash, min_move_count 20. Bulbapedia "Wyrdeer (Pokémon)":
  // evolves after using Psyshield Bash (an Agile Style move) 20 times.
  //
  // M16-C RETIRED: the species-level "agile-style-move" trigger detection
  // (old kind "agileStyleMove") is removed from evolution.ts -- the
  // unified `useMoveStyle {move,count,style}` kind (item 5) is now
  // sourced ONLY from form-evolutions.json row fe-060, applied by
  // EvolutionChainView's overlay. Falls through to "unknown" here.
  {
    const { chain } = await getChainForSpeciesId(234);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const wyrdeer = findStage(pla, 899);
    check(
      'Wyrdeer: species-level resolver now falls through to "unknown" (agileStyleMove retired, see fe-060)',
      wyrdeer?.method?.kind === "unknown",
      JSON.stringify(wyrdeer)
    );
    const fe060 = formEvolutionRows.find((r) => r.id === "fe-060");
    check(
      "fe-060 (form-evolutions.json) covers Stantler -> Wyrdeer, useMoveStyle psyshield-bash x20 agile, legends-arceus",
      fe060?.from?.speciesId === 234 &&
        !fe060.from.form &&
        fe060.to?.speciesId === 899 &&
        fe060.method?.kind === "useMoveStyle" &&
        fe060.method.move === "psyshield-bash" &&
        fe060.method.count === 20 &&
        fe060.method.style === "agile" &&
        JSON.stringify(fe060.games) === JSON.stringify(["legends-arceus"]),
      JSON.stringify(fe060)
    );
  }

  // Qwilfish (211) -> Overqwil (904): strong-style-move, used_move
  // barb-barrage, min_move_count 20, tagged legends-arceus -- MUST win over
  // the same species' scarlet-violet (known_move, no trigger tag we model)
  // and legends-za (use-move) details, both of which are excluded from
  // every Gen VIII game's fallback: scarlet-violet by vgGen 9 > 8, and
  // legends-za doubly so as of M15-0 -- it's both mapped in
  // VERSION_GROUP_GEN (vgGen 9 > 8, same exclusion as scarlet-violet) AND
  // listed in ISOLATED_VERSION_GROUPS (excluded from every OTHER version
  // group's fallback pool outright, the PLA/LGPE mechanism). Bulbapedia
  // "Overqwil (Pokémon)": evolves after using Barb Barrage (a Strong Style
  // move) 20 times.
  // M16-C RETIRED: the species-level "strong-style-move" trigger
  // detection (old kind "strongStyleMove") is removed from evolution.ts
  // -- the unified `useMoveStyle {move,count,style}` kind (item 5) is now
  // sourced ONLY from form-evolutions.json row fe-034 (legends-arceus),
  // applied by EvolutionChainView's overlay. Falls through to "unknown"
  // here (the still-valid "known_move"/"use-move" cases below, resolving
  // Overqwil's SV/Z-A methods, are UNAFFECTED by this removal).
  {
    const { chain } = await getChainForSpeciesId(211);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const overqwil = findStage(pla, 904);
    check(
      'Overqwil: PLA species-level resolver now falls through to "unknown" (strongStyleMove retired, see fe-034)',
      overqwil?.method?.kind === "unknown",
      JSON.stringify(overqwil)
    );
    const fe034 = formEvolutionRows.find((r) => r.id === "fe-034");
    check(
      "fe-034 (form-evolutions.json) covers Hisuian Qwilfish -> Overqwil, useMoveStyle barb-barrage x20 strong, legends-arceus",
      fe034?.from?.speciesId === 211 &&
        fe034.from.form === "hisui" &&
        fe034.to?.speciesId === 904 &&
        fe034.method?.kind === "useMoveStyle" &&
        fe034.method.move === "barb-barrage" &&
        fe034.method.count === 20 &&
        fe034.method.style === "strong" &&
        JSON.stringify(fe034.games) === JSON.stringify(["legends-arceus"]),
      JSON.stringify(fe034)
    );
  }

  // Basculin (550, white-striped form) -> Basculegion (902): recoil-damage,
  // min_damage_taken 294. Bulbapedia "Basculegion (Pokémon)": "leveled up
  // after losing at least 294 HP from recoil damage without fainting."
  {
    const { chain } = await getChainForSpeciesId(550);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const basculegion = findStage(pla, 902);
    check(
      "Basculegion: PLA evolves via recoilDamage 294",
      basculegion?.method?.kind === "recoilDamage" && basculegion.method.damage === 294,
      JSON.stringify(basculegion)
    );
  }

  // Ursaring (217) -> Ursaluna (901): use-item peat-block, time_of_day
  // "full-moon". Bulbapedia "Peat Block": "Causes Ursaring to evolve into
  // Ursaluna when used during a full moon." (Bulbapedia's own Effect text
  // does not additionally require "at night" -- PokeAPI's time_of_day
  // value is literally "full-moon", not "night"; recorded disagreement
  // with the CONTEXT brief's "at night during a full moon" phrasing, see
  // M14-d report section (d).)
  {
    const { chain } = await getChainForSpeciesId(217);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const ursaluna = findStage(pla, 901);
    check(
      "Ursaluna: PLA evolves via useItemFullMoon peat-block",
      ursaluna?.method?.kind === "useItemFullMoon" && ursaluna.method.item === "peat-block",
      JSON.stringify(ursaluna)
    );
  }

  // Scyther (123) -> Kleavor (900): use-item black-augurite, tagged
  // legends-arceus. Bulbapedia "Kleavor (Pokémon)": evolves using a Black
  // Augurite.
  //
  // CORRECTION vs the task brief: the brief (and the M14 plan's task
  // breakdown) assumed Scizor (212, the gold-silver trade+metal-coat
  // evolution) is pruned under PLA "since it's not in the Hisui dex" --
  // this is FALSE. Confirmed live against PokeAPI's own
  // /pokedex/hisui (242 entries) AND src/data/dex/hisui.json (seeded from
  // it in M14-a): Scizor (Hdex #074) and Weavile (Hdex #204, see the next
  // case) genuinely ARE Hisui-dex members. Bulbapedia's "Hisui Pokédex"
  // page confirms both are wild-encounterable there (Obsidian Fieldlands,
  // Crimson Mirelands), not merely dex-filler. So Scyther's chain
  // legitimately renders BOTH branches under PLA: Kleavor via
  // useItem/black-augurite, AND Scizor via useItem/metal-coat (item 5a's
  // PLA_TRADE_REWRITE: Legends: Arceus has no trading, so the mainline
  // tradeItem/metal-coat method is rewritten to Bulbapedia's documented
  // "exposed to a Metal Coat" item-use equivalent). Recorded here as a
  // disagreement with the task brief rather than silently matching the
  // brief's (incorrect) expectation that Scizor is pruned.
  {
    const { chain } = await getChainForSpeciesId(123);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const kleavor = findStage(pla, 900);
    const scizor = findStage(pla, 212);
    check(
      "Kleavor: PLA evolves via useItem black-augurite",
      kleavor?.method?.kind === "useItem" && kleavor.method.item === "black-augurite",
      JSON.stringify(kleavor)
    );
    check(
      "Scizor: NOT pruned under PLA (Hdex #074, genuinely wild-encounterable per Bulbapedia -- brief's assumption corrected), evolves via useItem metal-coat (no trading in PLA)",
      scizor?.method?.kind === "useItem" && scizor.method.item === "metal-coat",
      JSON.stringify(scizor)
    );
  }

  // Sneasel (215) -> Sneasler (903): level-up + held_item razor-claw +
  // time_of_day "day", tagged legends-arceus. M14-e1: PLA has no held-item
  // mechanic at all (PLA_CAPS.hasHeldItems: false) -- Bulbapedia "Razor
  // Claw": "the Razor Claw simply has to be used on Sneasel during the
  // night or Hisuian Sneasel during the day to evolve them" -- so
  // resolvePickedMethod rewrites the mainline levelHoldingItem detail into
  // useItemDay/useItemNight (rewritePlaHeldItem in evolution.ts), not the
  // literal "level up holding X" wording that never applied in this game.
  //
  // CORRECTION vs the task brief: same class of error as Scizor above --
  // Weavile (461) is Hdex #204, confirmed genuinely present (and
  // wild-encounterable per Bulbapedia) in the Hisui dex, NOT pruned.
  {
    const { chain } = await getChainForSpeciesId(215);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const sneasler = findStage(pla, 903);
    const weavile = findStage(pla, 461);
    check(
      "Sneasler: PLA evolves via useItemDay razor-claw (not levelHoldingItem -- PLA has no held items)",
      sneasler?.method?.kind === "useItemDay" && sneasler.method.item === "razor-claw",
      JSON.stringify(sneasler)
    );
    check(
      "Weavile: NOT pruned under PLA (Hdex #204, genuinely wild-encounterable per Bulbapedia -- brief's assumption corrected), evolves via useItemNight razor-claw",
      weavile?.method?.kind === "useItemNight" && weavile.method.item === "razor-claw",
      JSON.stringify(weavile)
    );
  }

  // Voltorb (100) -> Electrode (101): the named regression
  // ISOLATED_VERSION_GROUPS exists to prevent. Two evolution_details exist:
  // red-blue (gen1, level 30) and legends-arceus (gen8, leaf-stone, tagged
  // to a Hisuian base/evolved form). Without isolation, BDSP's nearest-gen
  // fallback (gen 8 <= 8) would pick the legends-arceus detail over the
  // gen-1 one. Bulbapedia "Electrode (Pokémon)": evolves from Voltorb at
  // level 30 in the mainline games (including Brilliant Diamond/Shining
  // Pearl); Hisuian Electrode evolves via Leaf Stone in Legends: Arceus.
  {
    const { chain } = await getChainForSpeciesId(100);
    const bdsp = filterChainForGen(
      chain,
      8,
      "brilliant-diamond-shining-pearl",
      "sinnoh",
      "brilliant-diamond",
      BDSP_NATIONAL_CAP_IDS
    );
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const electrodeBdsp = findStage(bdsp, 101);
    const electrodePla = findStage(pla, 101);
    check(
      "Electrode: BDSP evolves via level 30 (NOT Leaf Stone -- the ISOLATED_VERSION_GROUPS regression)",
      electrodeBdsp?.method?.kind === "level" && electrodeBdsp.method.level === 30,
      JSON.stringify(electrodeBdsp)
    );
    check(
      "Electrode: PLA evolves via useItem leaf-stone",
      electrodePla?.method?.kind === "useItem" && electrodePla.method.item === "leaf-stone",
      JSON.stringify(electrodePla)
    );
  }

  // Pikachu (25) -> Raichu (26) under PLA: no legends-arceus-tagged detail
  // exists at all, so a PLA-isolated game with no exact match falls
  // through to the ORDINARY nearest-gen fallback over Raichu's own
  // red-blue/sun-moon details (both non-isolated) -- proving isolation
  // doesn't break a game's own fallback when its own version group has no
  // exact answer. Bulbapedia: Pikachu evolves into Raichu via Thunder
  // Stone.
  {
    const { chain } = await getChainForSpeciesId(25);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const raichu = findStage(pla, 26);
    check(
      "Pikachu -> Raichu: PLA resolves via ordinary fallback (useItem thunder-stone), unaffected by isolation",
      raichu?.method?.kind === "useItem" && raichu.method.item === "thunder-stone",
      JSON.stringify(raichu)
    );
  }

  // --- M14-d fix round 2 (item 3b): PLA positive assertions -- the exact
  // cases fix round 1's over-wide isolation broke, now re-confirmed under
  // the reverted (narrow) ISOLATED_VERSION_GROUPS. Since PLA has no
  // legends-arceus-tagged detail for any of these five species, they all
  // resolve via the ORDINARY nearest-gen fallback over non-isolated
  // Gen VI-VIII details -- exactly the mechanism fix round 1 wrongly
  // blocked. ---

  // Magnemite -> Magneton -> Magnezone (81/82/462) under PLA: resolves via
  // the sword-shield-tagged Thunder Stone detail (vgGen 8, highest
  // non-isolated candidate <= gen 8) rather than any location (Hisui has
  // no magnetic-field location for this species at all -- see Probopass's
  // override below for the analogous, PokeAPI-mistagged case). Bulbapedia
  // "Magnezone (Pokémon)": Legends: Arceus locations list Magnezone as
  // obtained "through evolution" in the Coronet Highlands, consistent with
  // Magneton being exposed to a Thunder Stone there (the same Gen
  // VIII-introduced item method Sword/Shield uses) rather than a
  // dedicated magnetic-field site.
  {
    const { chain } = await getChainForSpeciesId(81);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const magnezone = findStage(pla, 462);
    check(
      "Magnezone: PLA evolves via useItem thunder-stone (ordinary fallback, NOT deleted by isolation)",
      magnezone?.method?.kind === "useItem" && magnezone.method.item === "thunder-stone",
      JSON.stringify(magnezone)
    );
  }

  // Eevee -> Leafeon/Glaceon (133/470/471) under PLA: resolves via the
  // sword-shield-tagged Leaf Stone / Ice Stone alternates (Hisui has no
  // Eterna Forest/Route 217 equivalent location at all). Bulbapedia
  // "Leafeon (Pokémon)"/"Glaceon (Pokémon)": obtainable in Legends: Arceus
  // via evolving Eevee with the respective evolutionary stone, the same
  // item-based method Sword/Shield introduced.
  {
    const { chain } = await getChainForSpeciesId(133);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const leafeon = findStage(pla, 470);
    const glaceon = findStage(pla, 471);
    check(
      "Leafeon: PLA evolves via useItem leaf-stone (ordinary fallback, NOT deleted by isolation)",
      leafeon?.method?.kind === "useItem" && leafeon.method.item === "leaf-stone",
      JSON.stringify(leafeon)
    );
    check(
      "Glaceon: PLA evolves via useItem ice-stone (ordinary fallback, NOT deleted by isolation)",
      glaceon?.method?.kind === "useItem" && glaceon.method.item === "ice-stone",
      JSON.stringify(glaceon)
    );
  }

  // Vulpix -> Ninetales (37/38) under PLA: PLA's Vulpix in Alabaster
  // Icelands genuinely IS the Alolan variety (Bulbapedia "Ninetales
  // (Pokémon)": Alolan Ninetales is obtainable in Legends: Arceus by
  // evolving Alolan Vulpix), and Alolan Vulpix's Ice Stone method
  // (originally the-isle-of-armor-tagged) is consistent across every game
  // it appears in -- so PLA must resolve via Ice Stone, NOT the Kantonian
  // Fire Stone detail (fix round 1's mistake).
  {
    const { chain } = await getChainForSpeciesId(37);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const ninetales = findStage(pla, 38);
    check(
      "Ninetales: PLA evolves via useItem ice-stone (Alolan variety, NOT Fire Stone)",
      ninetales?.method?.kind === "useItem" && ninetales.method.item === "ice-stone",
      JSON.stringify(ninetales)
    );
  }

  // Eevee -> Sylveon (700) under PLA: resolves via the sword-shield-tagged
  // detail (known_move_type fairy, NO min_affection field) rather than the
  // x-y-tagged one (which DOES require min_affection 2) -- PLA has no
  // Amie/affection stat at all, so the SwSh-simplified requirement (just
  // know a Fairy-type move) is the truthful answer, not fix round 1's
  // "affection" result. Bulbapedia "Sylveon (Pokémon)": "It evolves from
  // Eevee when leveled up while knowing a Fairy-type move and having two
  // hearts of affection or high friendship" -- with affection unavailable
  // in PLA, the SwSh-era knownMoveType-only mechanic is what actually
  // fires.
  {
    const { chain } = await getChainForSpeciesId(133);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const sylveon = findStage(pla, 700);
    check(
      "Sylveon: PLA evolves via knownMoveType fairy (NOT affection -- PLA has no Amie/affection stat)",
      sylveon?.method?.kind === "knownMoveType" && sylveon.method.moveType === "fairy",
      JSON.stringify(sylveon)
    );
  }

  // --- M14-d fix round 2 (item 5): PLA trade-evolution curation ---

  // Kadabra -> Alakazam (64/65) under PLA: bare `trade` rewritten to
  // useItem/linking-cord. Bulbapedia "Linking Cord": "It allows Kadabra,
  // Machoke, Graveler, and Haunter to evolve into Alakazam, Machamp,
  // Golem, and Gengar, respectively [in Legends: Arceus]."
  {
    const { chain } = await getChainForSpeciesId(64);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const alakazam = findStage(pla, 65);
    check(
      "Alakazam: PLA evolves via useItem linking-cord (no trading in PLA)",
      alakazam?.method?.kind === "useItem" && alakazam.method.item === "linking-cord",
      JSON.stringify(alakazam)
    );
  }

  // Nosepass -> Probopass (299/476) under PLA: PokeAPI's Thunder Stone
  // alternative is mistagged "scarlet-violet" (gen 9, so it never even
  // enters PLA's <=gen-8 candidate pool) -- PLA_METHOD_OVERRIDE forces the
  // correct answer regardless. Bulbapedia "Probopass (Pokémon)": "From
  // Pokémon Legends: Arceus onwards, Nosepass is also able to evolve into
  // Probopass when exposed to a Thunder Stone."
  {
    const { chain } = await getChainForSpeciesId(299);
    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const probopass = findStage(pla, 476);
    check(
      "Probopass: PLA evolves via useItem thunder-stone (PLA_METHOD_OVERRIDE -- PokeAPI mistags this scarlet-violet)",
      probopass?.method?.kind === "useItem" && probopass.method.item === "thunder-stone",
      JSON.stringify(probopass)
    );
  }

  // Regression fallout DISCOVERED by the M14-d differential (see the
  // report's section (b)): Dartrix (723) -> Decidueye (724) under
  // Sword/Shield used to WRONGLY resolve to level 36 because the
  // legends-arceus-tagged detail (min_level 36, region hisui -- the
  // Hisuian Decidueye evolution) beat the sun-moon-tagged detail (min_level
  // 34, the real mainline requirement) in the pre-isolation nearest-gen
  // fallback (gen8 > gen7). This is the SAME bug class as Electrode, just
  // discovered on an existing Sword/Shield transition instead of a new
  // one. Bulbapedia "Decidueye (Pokémon)": "It evolves from Dartrix
  // starting at level 34" (mainline); Hisuian Decidueye "evolves from
  // Dartrix starting at level 36" (Legends: Arceus only).
  {
    const { chain } = await getChainForSpeciesId(723);
    const sword = filterChainForGen(
      chain,
      8,
      swordShieldEvolutionGroups,
      "galar",
      "sword",
      SWORD_SHIELD_EVOLUTION_IDS
    );
    const decidueyeSword = findStage(sword, 724);
    check(
      "Decidueye: Sword/Shield correction -- evolves at level 34 (was wrongly 36 pre-isolation-fix)",
      decidueyeSword?.method?.kind === "level" && decidueyeSword.method.level === 34,
      JSON.stringify(decidueyeSword)
    );

    const pla = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS);
    const decidueyePla = findStage(pla, 724);
    check(
      "Decidueye: PLA (Hisuian) evolves at level 36 via its own exact-match legends-arceus detail",
      decidueyePla?.method?.kind === "level" && decidueyePla.method.level === 36,
      JSON.stringify(decidueyePla)
    );
  }

  // --- M14-d fix round (planner decisions R1/R2/R3): BDSP evolution
  // methods must match Diamond/Pearl exactly wherever Bulbapedia doesn't
  // say otherwise -- these are the 9 species the differential sweep
  // originally caught leaking Sword/Shield/Isle-of-Armor-exclusive or
  // Alolan-form-gated methods into a hypothetical BDSP caller. ---
  const bdspParams = (chainId) =>
    filterChainForGen(
      chainId,
      8,
      "brilliant-diamond-shining-pearl",
      "sinnoh",
      "brilliant-diamond",
      BDSP_NATIONAL_CAP_IDS
    );

  // Magnemite -> Magneton -> Magnezone (81/82/462): BDSP keeps the
  // Mt. Coronet magnetic-field method (R1 isolates sword-shield's Thunder
  // Stone alternate; R2's region-aware tiering then correctly reaches the
  // diamond-pearl-tagged Sinnoh location instead of a wrong-region Gen
  // VI/VII one). Bulbapedia "Magnezone (Pokémon)": "Evolve Magneton" (in
  // BDSP, using the special magnetic field, "consistent with the original
  // games").
  {
    const { chain } = await getChainForSpeciesId(81);
    const bdsp = bdspParams(chain);
    const magnezone = findStage(bdsp, 462);
    check(
      "Magnezone: BDSP evolves via location mt-coronet (NOT Thunder Stone)",
      magnezone?.method?.kind === "location" && magnezone.method.location === "mt-coronet",
      JSON.stringify(magnezone)
    );
  }

  // Nosepass -> Probopass (299/476): must be PRESENT under BDSP (not
  // pruned) via location mt-coronet -- this is the transition that used to
  // vanish entirely (a wrong-region Alola location detail won the old
  // fallback, then got region-pruned with nothing to fall back to).
  // Bulbapedia "Probopass (Pokémon)": evolves from Nosepass via the
  // special magnetic field, present in BDSP the same as Diamond/Pearl.
  {
    const { chain } = await getChainForSpeciesId(299);
    const bdsp = bdspParams(chain);
    const probopass = findStage(bdsp, 476);
    check(
      "Probopass: present (not pruned) under BDSP, evolves via location mt-coronet",
      probopass?.method?.kind === "location" && probopass.method.location === "mt-coronet",
      JSON.stringify(probopass)
    );
  }

  // Eevee -> Leafeon/Glaceon (133/470/471): BDSP keeps the Sinnoh location
  // methods (Eterna Forest's Moss Rock, Route 217's Ice Rock), not
  // Sword/Shield's Leaf/Ice Stone alternates. Bulbapedia "Eevee
  // (Pokémon)"/"Leafeon (Pokémon)"/"Glaceon (Pokémon)": faithful to
  // Diamond/Pearl's Moss Rock (Eterna Forest) / Ice Rock (Route 217)
  // requirement in Brilliant Diamond and Shining Pearl.
  {
    const { chain } = await getChainForSpeciesId(133);
    const bdsp = bdspParams(chain);
    const leafeon = findStage(bdsp, 470);
    const glaceon = findStage(bdsp, 471);
    check(
      "Leafeon: BDSP evolves via location eterna-forest (NOT Leaf Stone)",
      leafeon?.method?.kind === "location" && leafeon.method.location === "eterna-forest",
      JSON.stringify(leafeon)
    );
    check(
      "Glaceon: BDSP evolves via location sinnoh-route-217 (NOT Ice Stone)",
      glaceon?.method?.kind === "location" && glaceon.method.location === "sinnoh-route-217",
      JSON.stringify(glaceon)
    );
  }

  // Sandshrew -> Sandslash (27/28): BDSP has no regional forms at all
  // (Bulbapedia "Regional form", Trivia: "Pokémon Brilliant Diamond and
  // Shining Pearl are the only core series games following the
  // introduction of regional forms to not feature them") -- so the
  // the-isle-of-armor-tagged Ice Stone detail (base_form sandshrew-alola,
  // evolved_form sandslash-alola) must never apply; the Kantonian
  // red-blue-tagged level-22 detail is the only truthful answer.
  {
    const { chain } = await getChainForSpeciesId(27);
    const bdsp = bdspParams(chain);
    const sandslash = findStage(bdsp, 28);
    check(
      "Sandslash: BDSP evolves via level 22 (NOT Ice Stone -- no Alolan form in BDSP)",
      sandslash?.method?.kind === "level" && sandslash.method.level === 22,
      JSON.stringify(sandslash)
    );
  }

  // Vulpix -> Ninetales (37/38): same class as Sandslash -- BDSP's
  // Kantonian red-blue-tagged Fire Stone detail, not the Alolan Ice Stone
  // one.
  {
    const { chain } = await getChainForSpeciesId(37);
    const bdsp = bdspParams(chain);
    const ninetales = findStage(bdsp, 38);
    check(
      "Ninetales: BDSP evolves via useItem fire-stone (NOT Ice Stone -- no Alolan form in BDSP)",
      ninetales?.method?.kind === "useItem" && ninetales.method.item === "fire-stone",
      JSON.stringify(ninetales)
    );
  }

  // Slowpoke -> Slowbro/Slowking (79/80/199): BDSP's Kantonian details --
  // Slowbro has NO trade evolution at all (only a plain level-37
  // red-blue-tagged detail; the-isle-of-armor's Galarica Cuff detail is
  // Galarian-form-gated, base_form/evolved_form slowpoke-galar/
  // slowbro-galar, isolated by R1 and R3 alike); Slowking evolves via
  // trade holding King's Rock (gold-silver), not the Galarica Wreath
  // (also Galarian-form-gated). Verified against the raw PokeAPI data
  // directly (no separate Bulbapedia BDSP-specific citation needed --
  // these are simply the unmodified Diamond/Pearl-era mechanics BDSP is a
  // faithful remake of).
  {
    const { chain: slowbroChain } = await getChainForSpeciesId(79);
    const bdspSlowbro = bdspParams(slowbroChain);
    const slowbro = findStage(bdspSlowbro, 80);
    const slowking = findStage(bdspSlowbro, 199);
    check(
      "Slowbro: BDSP evolves via level 37 (NOT Galarica Cuff -- Galarian-form-gated, no such form in BDSP)",
      slowbro?.method?.kind === "level" && slowbro.method.level === 37,
      JSON.stringify(slowbro)
    );
    check(
      "Slowking: BDSP evolves via tradeItem kings-rock (NOT Galarica Wreath)",
      slowking?.method?.kind === "tradeItem" && slowking.method.item === "kings-rock",
      JSON.stringify(slowking)
    );
  }

  // Voltorb -> Electrode (100/101), re-asserted under the widened R1 list:
  // BDSP still resolves to level 30, unaffected by isolating the
  // additional Gen VIII groups.
  {
    const { chain } = await getChainForSpeciesId(100);
    const bdsp = bdspParams(chain);
    const electrode = findStage(bdsp, 101);
    check(
      "Electrode: BDSP evolves via level 30 (re-asserted under the widened ISOLATED_VERSION_GROUPS)",
      electrode?.method?.kind === "level" && electrode.method.level === 30,
      JSON.stringify(electrode)
    );
  }

  // Rattata -> Raticate (19/20), Meowth -> Persian (52/53), Cubone ->
  // (Alolan) Marowak (104/105): the species R3 (GAMES_WITHOUT_REGIONAL_FORMS)
  // actually exists for -- their Alolan-form detail is tagged "sun-moon"
  // (gen 7, NOT a Gen VIII group R1 isolates) and carries no `location`
  // field either (so R2 doesn't apply), only a base_form/evolved_form
  // regional-form suffix distinguishing it from the real Kantonian detail.
  // Confirmed live: R1+R2 alone do NOT protect these three (only R3 does)
  // -- Sandslash/Ninetales/Slowbro/Slowking above are fully covered by R1
  // alone (their alternates are the-isle-of-armor-tagged, already
  // isolated), which is a documented redundancy, not a gap: R3 is the sole
  // defense for this trio. Bulbapedia: Raticate evolves from Rattata at
  // level 20, Persian from Meowth at level 28, Marowak from Cubone at
  // level 28 -- all with no time-of-day or region requirement outside
  // Alola, matching BDSP as a faithful Sinnoh remake.
  {
    const { chain: raticateChain } = await getChainForSpeciesId(19);
    const raticate = findStage(bdspParams(raticateChain), 20);
    check(
      "Raticate: BDSP evolves via level 20 (NOT levelNight -- Alolan-form-gated detail excluded by R3)",
      raticate?.method?.kind === "level" && raticate.method.level === 20,
      JSON.stringify(raticate)
    );

    const { chain: persianChain } = await getChainForSpeciesId(52);
    const persian = findStage(bdspParams(persianChain), 53);
    check(
      "Persian: BDSP evolves via level 28 (NOT happiness -- Alolan-form-gated detail excluded by R3)",
      persian?.method?.kind === "level" && persian.method.level === 28,
      JSON.stringify(persian)
    );

    const { chain: marowakChain } = await getChainForSpeciesId(104);
    const marowak = findStage(bdspParams(marowakChain), 105);
    check(
      "Marowak: BDSP evolves via level 28 (NOT levelNight/Alolan -- Alolan-form-gated detail excluded by R3)",
      marowak?.method?.kind === "level" && marowak.method.level === 28,
      JSON.stringify(marowak)
    );
  }

  // Item 4b: a fabricated child whose EVERY evolution_details entry is
  // regional-form-gated (for a GAMES_WITHOUT_REGIONAL_FORMS game) must be
  // PRUNED from the chain entirely. M14-e1: this is now the SAME outcome
  // Manaphy's "PokeAPI supplies zero evolution_details at all" case gets
  // (previously the two were deliberately kept distinct -- Manaphy used
  // to render method.kind "unknown"/"Special condition" -- but that was a
  // real bug: Bulbapedia's Phione page says plainly "Phione does not
  // evolve", so a zero-details child is pruned just like an
  // all-form-gated one now).
  {
    const nullDetail = {
      base_form: null,
      evolved_form: null,
      gender: null,
      held_item: null,
      is_default: true,
      item: null,
      known_move: null,
      known_move_type: null,
      location: null,
      min_affection: null,
      min_beauty: null,
      min_damage_taken: null,
      min_happiness: null,
      min_level: null,
      min_move_count: null,
      min_steps: null,
      near_special_rock: false,
      needs_multiplayer: false,
      needs_overworld_rain: false,
      party_species: null,
      party_type: null,
      region: null,
      relative_physical_stats: null,
      time_of_day: "",
      trade_species: null,
      turn_upside_down: false,
      used_move: null
    };
    const fabricatedChain = {
      species: { name: "fakemon-root", url: "https://pokeapi.co/api/v2/pokemon-species/99999/" },
      evolution_details: [],
      evolves_to: [
        {
          species: { name: "fakemon-galar-form", url: "https://pokeapi.co/api/v2/pokemon-species/99998/" },
          evolves_to: [],
          evolution_details: [
            {
              ...nullDetail,
              trigger: { name: "level-up" },
              min_level: 20,
              base_form: { name: "fakemon-galar", url: "" },
              version_group: { name: "sword-shield", url: "" }
            }
          ]
        }
      ]
    };
    const bdspFabricated = filterChainForGen(
      fabricatedChain,
      8,
      "brilliant-diamond-shining-pearl",
      "sinnoh",
      "brilliant-diamond",
      new Set([99999, 99998])
    );
    const fabricatedStage = findStage(bdspFabricated, 99998);
    check(
      "R3 prune: a child whose only evolution_details are ALL regional-form-gated is DROPPED under BDSP (not rendered as 'unknown')",
      fabricatedStage === undefined,
      JSON.stringify(flat(bdspFabricated).map((s) => s.name))
    );

    // Manaphy-style (zero evolution_details, no regional form involved at
    // all) is pruned the same way -- reuses the real Phione/Manaphy chain
    // rather than another fabrication, since that's the actual case.
    const { chain: manaphyChain } = await getChainForSpeciesId(489);
    const gen4 = filterChainForGen(manaphyChain, 4, GEN_DEFAULT_VG[4]);
    const manaphy = findStage(gen4, 490);
    check(
      "Manaphy's genuine zero-evolution_details case is pruned, same as the R3 all-form-gated case above (not rendered as 'unknown')",
      manaphy == null,
      JSON.stringify(manaphy)
    );
  }

  // Sweep-wide (not just named): under BDSP, no resolved method anywhere
  // may carry a Galar/Alola/Hisui-exclusive item (thunder-stone on
  // Magnezone specifically, galarica-cuff, galarica-wreath, or an
  // ice-stone evolution) -- proves the fix class, not just the instances
  // above.
  {
    const FORBIDDEN_BDSP_ITEMS = new Set(["galarica-cuff", "galarica-wreath"]);
    const ids = Array.from({ length: 493 }, (_, i) => i + 1);
    const seenChains = new Set();
    const offenders = [];
    for (const id of ids) {
      let chain;
      try {
        const result = await getChainForSpeciesId(id);
        chain = result.chain;
        if (seenChains.has(result.chainId)) continue;
        seenChains.add(result.chainId);
      } catch {
        continue;
      }
      const bdsp = bdspParams(chain);
      for (const stage of flat(bdsp)) {
        for (const method of methodsForStage(stage)) {
          if (method.kind === "useItem" && method.item === "thunder-stone" && stage.speciesId === 462) {
            offenders.push(`Magnezone (#462) resolved via thunder-stone under BDSP`);
          }
          if (method.kind === "useItem" && FORBIDDEN_BDSP_ITEMS.has(method.item)) {
            offenders.push(`species ${stage.name} (#${stage.speciesId}) resolved via ${method.item} under BDSP`);
          }
          if (method.kind === "useItem" && method.item === "ice-stone") {
            // BDSP has no Ice Stone evolution at all -- Glaceon resolves
            // via the eterna-forest/sinnoh-route-217 location (asserted by
            // name above), and Sandslash/Ninetales's Alolan Ice Stone
            // detail must never apply (R3). Any ice-stone hit under BDSP,
            // for any species, is an offender.
            offenders.push(`species ${stage.name} (#${stage.speciesId}) resolved via ice-stone under BDSP`);
          }
        }
      }
    }
    check(
      "BDSP sweep-wide: no resolved method carries a Galar/Alola/Hisui-exclusive item (thunder-stone Magnezone, galarica-cuff/wreath, ice-stone)",
      offenders.length === 0,
      offenders.length === 0 ? undefined : offenders.slice(0, 10).join("; ")
    );
  }

  // Milotic (species 349 -> 350), reviewer fix round item 4 -- named cases
  // per game group, citations in evolution.ts's MILOTIC_* comment.
  {
    const { chain } = await getChainForSpeciesId(349);

    // M17-A: the 5th argument is a GameId (see filterChainForGen's own
    // signature), not the version-group name -- "ruby-sapphire" was the
    // combined GameId before the split; "ruby"/"sapphire" are the real
    // GameIds now (the 3rd argument, versionGroupName, is unaffected by
    // the split). Reviewer fix: the check's label claims "Ruby/Sapphire"
    // but only exercised "ruby" -- loop over both so the label is true.
    for (const gameId of ["ruby", "sapphire"]) {
      const rubySapphire = findStage(filterChainForGen(chain, 3, "ruby-sapphire", "hoenn", gameId), 350);
      check(
        `Milotic: ${gameId === "ruby" ? "Ruby" : "Sapphire"} unchanged -- beauty (Contests/Pokéblocks exist)`,
        rubySapphire?.method?.kind === "beauty" && rubySapphire.alternatives === undefined,
        JSON.stringify(rubySapphire)
      );
    }

    const bdsp = findStage(
      filterChainForGen(chain, 8, "brilliant-diamond-shining-pearl", "sinnoh", "brilliant-diamond", BDSP_NATIONAL_CAP_IDS),
      350
    );
    check(
      "Milotic: BDSP unchanged -- beauty only (Prism Scale confirmed ABSENT from BDSP; Poffins/Super Contests make Beauty legitimate)",
      bdsp?.method?.kind === "beauty" && bdsp.alternatives === undefined,
      JSON.stringify(bdsp)
    );

    // Fix round 2: Beauty never stops being a valid trigger (Bulbapedia:
    // "a Feebas that has enough Beauty condition points will still evolve
    // when it is leveled up" even where Contests are absent) -- every
    // Gen V+ game with Prism Scale obtainable gets BOTH, the ORAS shape.
    const assertBeautyPlusPrism = (label, groups, region, gameId, dexIds) => {
      const stage = findStage(filterChainForGen(chain, 8, groups, region, gameId, dexIds), 350);
      check(
        label,
        stage?.method?.kind === "beauty" &&
          stage.alternatives?.length === 1 &&
          stage.alternatives[0].kind === "tradeItem" &&
          stage.alternatives[0].item === "prism-scale",
        JSON.stringify(stage)
      );
    };
    assertBeautyPlusPrism("Milotic: Black fixed -- beauty OR tradeItem prism-scale (was trade-only via exact match)", "black-white", "unova", "black");
    assertBeautyPlusPrism("Milotic: White fixed -- beauty OR tradeItem prism-scale (was trade-only via exact match)", "black-white", "unova", "white");
    assertBeautyPlusPrism("Milotic: X fixed -- beauty OR tradeItem prism-scale (no Contests, but Beauty is never disabled)", ["x-y"], "kalos", "x");
    assertBeautyPlusPrism(
      "Milotic: Sword fixed -- beauty OR tradeItem prism-scale (no Contests, but Beauty is never disabled)",
      ["sword-shield", "the-isle-of-armor", "the-crown-tundra"],
      "galar",
      "sword",
      evolutionIdsForVersionGroup("sword-shield")
    );
    assertBeautyPlusPrism("Milotic: Omega Ruby unchanged shape -- beauty OR tradeItem prism-scale (Contests returned AND Prism Scale obtainable via Trade)", ["omega-ruby-alpha-sapphire"], "hoenn", "omega-ruby");

    const pla = findStage(filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", HISUI_DEX_IDS), 350);
    check(
      'Milotic: Legends: Arceus -- absent (Feebas/Milotic are not Hisui-dex members; Bulbapedia lists PLA "Unobtainable")',
      pla == null,
      JSON.stringify(pla)
    );

    // M15-B4: unlike PLA, Feebas(349)/Milotic(350) ARE members of Z-A's
    // dex union (lumiose-city ∪ hyperspace) -- Bulbapedia's Legends: Z-A
    // "Trade Evolution" note ("With the exception of Milotic, all
    // trade-Evolution Pokémon...") implies Milotic itself IS reachable in
    // Z-A via its ordinary beauty/prism-scale methods, not via trade.
    const za = findStage(
      filterChainForGen(chain, ZA_REGISTRY_GEN, ["legends-za", "mega-dimension"], "kalos", "legends-za", ZA_DEX_IDS),
      350
    );
    check(
      "Milotic: Legends: Z-A -- beauty OR tradeItem prism-scale (Feebas/Milotic ARE Z-A dex members, unlike PLA)",
      za?.method?.kind === "beauty" &&
        za.alternatives?.length === 1 &&
        za.alternatives[0].kind === "tradeItem" &&
        za.alternatives[0].item === "prism-scale",
      JSON.stringify(za)
    );
  }
}

// --- Fix round (M12 Task d), item 1: Let's Go Pikachu/Eevee dex gate ---
//
// `filterChainForGen` used to cap Let's Go's evolution chains at the Gen
// VII species cap (809) instead of the game's own dex (153: Kanto 1-151
// plus Meltan/Melmetal) -- so Eevee rendered Espeon/Umbreon/Sylveon,
// Onix rendered a "Trade holding Metal Coat" branch to Steelix (a held
// item, on a game whose capabilities.hasHeldItems is false), and several
// other Gen II+ evolutions leaked through. Fixed by passing dexIds
// (letsgo-kanto's own species set) to filterChainForGen. This gate
// re-derives that same set independently from the seeded dex JSON
// (not by importing evolution.ts's internals) and sweeps every cached
// chain: every stage rendered under lets-go-pikachu-lets-go-eevee must be
// a member of letsgo-kanto's dex, and no stage may carry a held-item
// requirement (levelHoldingItem/tradeItem) -- LGPE's capabilities.hasHeldItems
// is false, so that mechanic cannot exist there at all.
const LGPE_DEX_IDS = new Set(letsgoKantoDex.map((e) => e.id));

async function runLetsGoDexGate() {
  const ids = Array.from({ length: NATIONAL_MAX }, (_, i) => i + 1);
  const seenChains = new Set();
  let violations = 0;
  const offenders = [];

  await mapPool(ids, 8, async (id) => {
    let chain;
    try {
      const result = await getChainForSpeciesId(id);
      chain = result.chain;
      if (seenChains.has(result.chainId)) return;
      seenChains.add(result.chainId);
    } catch {
      return;
    }

    const stages = flat(
      filterChainForGen(chain, 7, "lets-go-pikachu-lets-go-eevee", "kanto", "lets-go-pikachu", LGPE_DEX_IDS)
    );
    for (const stage of stages) {
      if (!LGPE_DEX_IDS.has(stage.speciesId)) {
        violations++;
        offenders.push(
          `species ${stage.name} (#${stage.speciesId}) rendered under lets-go-pikachu but is not in letsgo-kanto's dex`
        );
      }
      for (const method of methodsForStage(stage)) {
        if (method.kind === "levelHoldingItem" || method.kind === "tradeItem") {
          violations++;
          offenders.push(
            `species ${stage.name} (#${stage.speciesId}) rendered under lets-go-pikachu with a held-item requirement (${method.kind}, item=${method.item}) -- capabilities.hasHeldItems is false for this game`
          );
        }
      }
    }
  });

  check(
    "Let's Go Pikachu/Eevee dex gate: every evolution branch stays within letsgo-kanto's dex and carries no held-item requirement",
    violations === 0,
    violations === 0 ? undefined : `${violations} violation(s): ${offenders.slice(0, 10).join("; ")}`
  );

  return { violations, offenders };
}

// --- sweep: species 1-493 ---

async function runSweep() {
  const ids = Array.from({ length: NATIONAL_MAX }, (_, i) => i + 1);
  const seenChains = new Set();
  let chainsFetched = 0;
  let sweepFailures = 0;
  const oddities = [];

  await mapPool(ids, 8, async (id) => {
    let chain;
    try {
      const result = await getChainForSpeciesId(id);
      chain = result.chain;
      if (seenChains.has(result.chainId)) return;
      seenChains.add(result.chainId);
      chainsFetched++;
    } catch (err) {
      sweepFailures++;
      oddities.push(`species ${id}: fetch error -- ${err.message}`);
      return;
    }

    for (const [vg, { gen, region }] of Object.entries(SWEEP_VGS)) {
      const cap = GEN_MAX_SPECIES[gen];
      let stages;
      try {
        stages = flat(filterChainForGen(chain, gen, vg, region, undefined, evolutionIdsForVersionGroup(vg)));
      } catch (err) {
        sweepFailures++;
        oddities.push(`chain for species ${id} ${vg} (gen${gen}): threw -- ${err.message}`);
        continue;
      }
      for (const stage of stages) {
        if (!(stage.speciesId >= 1 && stage.speciesId <= cap)) {
          sweepFailures++;
          oddities.push(
            `chain for species ${id} ${vg} (gen${gen}): stage ${stage.name} (#${stage.speciesId}) out of cap ${cap}`
          );
        }
      }
    }
  });

  check(
    `Sweep: species 1-${NATIONAL_MAX} -> ${chainsFetched} unique chains, all stages within gen caps`,
    sweepFailures === 0,
    sweepFailures === 0 ? undefined : `${sweepFailures} violation(s): ${oddities.slice(0, 10).join("; ")}`
  );

  return { chainsFetched, sweepFailures, oddities };
}

// --- unknown-kind gate: for every gen, no stage's method.kind may be
// "unknown" when resolved under that gen's own default version group. This
// is the completeness gate M9d exists to satisfy -- an unmodelled PokeAPI
// field must fail here by name (species + gen + raw detail) instead of
// silently degrading to the "Special condition" UI fallback. ---
//
// FORMER KNOWN EXCEPTION -- species 490 (Manaphy), retired M14-e1:
// PokeAPI groups Phione (489) and Manaphy (490) into one evolution_chain,
// but Manaphy's evolution_details is a genuinely EMPTY array -- no
// trigger, no version_group, nothing to model. This USED TO be rendered
// as method.kind "unknown" ("Special condition"), allowlisted here as a
// documented exception -- but that became user-visible and simply wrong
// once M14 gave PLA/BDSP UI a Phione/Manaphy chain to render: Bulbapedia's
// Phione page states VERBATIM: "It is not known to evolve into or from
// any other Pokémon, but can be obtained by breeding Manaphy or another
// Phione with Ditto." (a breeding relationship, not an evolution).
// pickDetailsForStage in
// evolution.ts now prunes a zero-evolution_details child entirely instead
// of returning an "unknown" stage for it, so Manaphy no longer appears as
// a child of Phione at all, and this allowlist is empty -- kept as a named
// constant (rather than deleted outright) so a REGRESSION back to
// "unknown" for any species fails this gate loudly rather than silently
// needing a new exception added.
// M16-C additions: four species whose species-level resolver was
// INTENTIONALLY retired to "unknown" -- each is now sourced from a
// form-evolutions.json row (applied by EvolutionChainView's UI-layer
// overlay, which this script cannot exercise directly) instead of a
// forms-not-modelled species-level workaround in evolution.ts:
//   - 865 (Sirfetch'd) -- was "three-critical-hits" (only Galarian
//     Farfetch'd evolves this way); see fe-022.
//   - 867 (Runerigus) -- was "take-damage" (only Galarian Yamask evolves
//     this way); see fe-021/fe-021b.
//   - 899 (Wyrdeer) -- was the old species-level "agileStyleMove" kind,
//     unified into the new "useMoveStyle" kind; see fe-060.
//   - 904 (Overqwil) -- was the old species-level "strongStyleMove" kind
//     under legends-arceus specifically (its scarlet-violet/legends-za
//     methods are UNCHANGED, still resolve to real kinds, never hit
//     "unknown"); see fe-034.
// See the four corresponding named-case updates above (search "M16-C
// RETIRED") for the direct assertions this pairs with.
const UNKNOWN_KIND_EXCEPTIONS = new Set([865, 867, 899, 904]);

// Every "location" slug encountered anywhere in the sweep must be a known
// key of LOCATION_REGION -- otherwise a newly-appearing Gen V+ location
// evolution would silently bypass the region-pruning fix instead of failing
// loudly (the exact bug this gate exists to catch, one layer up).
let unmappedLocationCount = 0;
const unmappedLocationOffenders = [];

async function runUnknownKindGate() {
  const ids = Array.from({ length: NATIONAL_MAX }, (_, i) => i + 1);
  const seenChains = new Set();
  let unknownCount = 0;
  const offenders = [];

  await mapPool(ids, 8, async (id) => {
    let chain;
    try {
      const result = await getChainForSpeciesId(id);
      chain = result.chain;
      if (seenChains.has(result.chainId)) return;
      seenChains.add(result.chainId);
    } catch {
      return;
    }

    for (const [vg, { gen, region }] of Object.entries(SWEEP_VGS)) {
      const stages = flat(filterChainForGen(chain, gen, vg, region, undefined, evolutionIdsForVersionGroup(vg)));
      for (const stage of stages) {
        for (const method of methodsForStage(stage)) {
          if (method.kind === "location" && !(method.location in LOCATION_REGION)) {
            unmappedLocationCount++;
            unmappedLocationOffenders.push(
              `species ${stage.name} (#${stage.speciesId}) ${vg} (gen${gen}): location "${method.location}" is not a key of LOCATION_REGION`
            );
          }
          if (method.kind === "unknown") {
            if (UNKNOWN_KIND_EXCEPTIONS.has(stage.speciesId)) continue;
            unknownCount++;
            const rawDetail = findRawDetail(chain, stage.speciesId);
            offenders.push(
              `species ${stage.name} (#${stage.speciesId}) ${vg} (gen${gen}): method.kind="unknown" -- raw detail: ${JSON.stringify(rawDetail)}`
            );
          }
        }
      }
    }
  });

  check(
    `Unknown-kind gate: no stage resolves to method.kind "unknown" across version groups ${Object.keys(SWEEP_VGS).join(",")}`,
    unknownCount === 0,
    unknownCount === 0 ? undefined : `${unknownCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );

  check(
    "Unknown-kind gate: every 'location' slug encountered is a key of evolution.ts's LOCATION_REGION",
    unmappedLocationCount === 0,
    unmappedLocationCount === 0
      ? undefined
      : `${unmappedLocationCount} offender(s): ${unmappedLocationOffenders.slice(0, 10).join("; ")}`
  );

  return { unknownCount, offenders };
}

// Finds the raw evolution_details[0] for a given target species id anywhere
// in a chain -- used only to enrich unknown-kind gate failure messages.
function findRawDetail(link, targetId) {
  const id = speciesIdFromChainLink(link);
  if (id === targetId) return link.evolution_details[0] ?? null;
  for (const child of link.evolves_to) {
    const found = findRawDetail(child, targetId);
    if (found !== undefined) return found;
  }
  return undefined;
}

function speciesIdFromChainLink(link) {
  const match = link.species.url.match(/\/pokemon-species\/(\d+)\/?$/);
  return match ? Number(match[1]) : NaN;
}

// --- M14-d: Legends: Arceus sweep ---
//
// Every species in the Hisui dex (242 species, region "hisui", VG
// "legends-arceus"), pruned by the closed Hisui dex (dexIds, same
// closedDex semantics EvolutionChainView.tsx already applies to Let's
// Go). Asserts 0 unknown-kind, 0 unmapped-location, AND PRINTS every
// resolved transition -- the M12 "do not trust a clean sweep" lesson: a
// 0/0 result can still hide a silently-collapsed requirement, so every
// transition must be eyeballed, not just gate-counted.
async function runPLASweep(hisuiDexIds) {
  const ids = Array.from(hisuiDexIds).sort((a, b) => a - b);
  const seenChains = new Set();
  let unknownCount = 0;
  let unmappedCount = 0;
  let tradeKindCount = 0;
  const lines = [];
  const offenders = [];
  const tradeOffenders = [];

  for (const id of ids) {
    let chain;
    try {
      const result = await getChainForSpeciesId(id);
      chain = result.chain;
      if (seenChains.has(result.chainId)) continue;
      seenChains.add(result.chainId);
    } catch (err) {
      lines.push(`species ${id}: fetch error -- ${err.message}`);
      continue;
    }

    const stages = filterChainForGen(chain, 8, "legends-arceus", "hisui", "legends-arceus", hisuiDexIds);
    for (const stage of flat(stages)) {
      const methods = methodsForStage(stage);
      const methodStr = stage.method
        ? methods.map((m) => JSON.stringify(m)).join(` OR `)
        : "ROOT";
      lines.push(`  ${stage.name} (#${stage.speciesId}): ${methodStr}`);
      for (const method of methods) {
        if (method.kind === "unknown") {
          if (UNKNOWN_KIND_EXCEPTIONS.has(stage.speciesId)) continue;
          unknownCount++;
          offenders.push(`species ${stage.name} (#${stage.speciesId}): method.kind="unknown"`);
        }
        if (method.kind === "location" && !(method.location in LOCATION_REGION)) {
          unmappedCount++;
          offenders.push(
            `species ${stage.name} (#${stage.speciesId}): location "${method.location}" is not a key of LOCATION_REGION`
          );
        }
        // Item 5: PLA has no trading at all -- every trade/tradeItem/
        // tradeSpecies-kind transition PokeAPI's raw data would otherwise
        // carry must have been rewritten (PLA_TRADE_REWRITE) or the
        // species must not exist in the Hisui dex to begin with (already
        // excluded from this sweep). A survivor here means a trade-based
        // species reachable under PLA has no rewrite entry yet.
        if (method.kind === "trade" || method.kind === "tradeItem" || method.kind === "tradeSpecies") {
          tradeKindCount++;
          tradeOffenders.push(
            `species ${stage.name} (#${stage.speciesId}): unrewritten ${method.kind} kind under PLA`
          );
        }
      }
      if (!hisuiDexIds.has(stage.speciesId)) {
        offenders.push(`species ${stage.name} (#${stage.speciesId}) rendered under PLA but not in the Hisui dex`);
      }
    }
  }

  console.log(`\n--- PLA sweep: every resolved transition (${lines.length} lines, ${ids.length} Hisui-dex species) ---`);
  console.log(lines.join("\n"));

  check(
    "PLA sweep: no stage resolves to method.kind \"unknown\"",
    unknownCount === 0,
    unknownCount === 0 ? undefined : `${unknownCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );
  check(
    "PLA sweep: every 'location' slug encountered is a key of LOCATION_REGION",
    unmappedCount === 0,
    unmappedCount === 0 ? undefined : `${unmappedCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );
  check(
    "PLA sweep: no stage resolves to trade/tradeItem/tradeSpecies (Legends: Arceus has no trading -- item 5)",
    tradeKindCount === 0,
    tradeKindCount === 0 ? undefined : `${tradeKindCount} offender(s): ${tradeOffenders.slice(0, 10).join("; ")}`
  );
  // Pinned transition count (item 3b): derivation -- one printed line per
  // stage across every unique evolution chain reachable from the 242
  // Hisui-dex species (roots + every evolved stage, deduplicated by chain
  // id so a shared chain like Eevee's is only walked once from whichever
  // Hisui-dex id is iterated first). This number moves only if the Hisui
  // dex, a chain's shape, or the pruning rules change -- NOT with normal
  // PokeAPI data churn -- so a diff here means investigate, don't just
  // update the constant.
  check(
    `PLA sweep: pinned transition-line count is ${PLA_SWEEP_PINNED_LINE_COUNT}`,
    lines.length === PLA_SWEEP_PINNED_LINE_COUNT,
    `actual=${lines.length}`
  );

  return { unknownCount, unmappedCount, tradeKindCount, offenders };
}

// --- M14-d: BDSP sweep (national ids 1-493) ---
//
// BDSP is NOT a closedDex game (decision 1: national ids 1-493 is a flat
// CAP, not a curated roster) -- so the `exists` boundary passed to
// filterChainForGen is a plain 1..493 Set built the same way the runtime
// would build a national-cap availability boundary (per the M14 plan's
// GameAvailability "national-cap" kind), NOT the region's own dex file.
// Asserts 0 unknown-kind, 0 unmapped-location, AND (item 3a, gated as a
// real failing check) that every resolved BDSP transition is byte-identical
// to the SAME chain resolved under Diamond/Pearl -- printing every case
// where they differ instead of assuming a clean inheritance.
async function runBDSPSweep(bdspCapIds) {
  const ids = Array.from(bdspCapIds);
  const seenChains = new Set();
  let unknownCount = 0;
  let unmappedCount = 0;
  const offenders = [];
  const diffsFromDP = [];

  await mapPool(ids, 8, async (id) => {
    let chain;
    try {
      const result = await getChainForSpeciesId(id);
      chain = result.chain;
      if (seenChains.has(result.chainId)) return;
      seenChains.add(result.chainId);
    } catch {
      return;
    }

    const bdspStages = filterChainForGen(
      chain,
      8,
      "brilliant-diamond-shining-pearl",
      "sinnoh",
      "brilliant-diamond",
      bdspCapIds
    );
    const dpStages = filterChainForGen(chain, 4, "diamond-pearl", "sinnoh", "diamond");

    for (const stage of flat(bdspStages)) {
      for (const method of methodsForStage(stage)) {
        if (method.kind === "unknown") {
          if (UNKNOWN_KIND_EXCEPTIONS.has(stage.speciesId)) continue;
          unknownCount++;
          offenders.push(`species ${stage.name} (#${stage.speciesId}): method.kind="unknown"`);
        }
        if (method.kind === "location" && !(method.location in LOCATION_REGION)) {
          unmappedCount++;
          offenders.push(
            `species ${stage.name} (#${stage.speciesId}): location "${method.location}" is not a key of LOCATION_REGION`
          );
        }
      }
    }

    if (JSON.stringify(bdspStages) !== JSON.stringify(dpStages)) {
      diffsFromDP.push({ speciesId: id, dp: dpStages, bdsp: bdspStages });
    }
  });

  check(
    "BDSP sweep (1-493): no stage resolves to method.kind \"unknown\"",
    unknownCount === 0,
    unknownCount === 0 ? undefined : `${unknownCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );
  check(
    "BDSP sweep (1-493): every 'location' slug encountered is a key of LOCATION_REGION",
    unmappedCount === 0,
    unmappedCount === 0 ? undefined : `${unmappedCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );

  // M14-d fix round 2 (item 3a): this used to be printed-only, not gated,
  // while the leak (sword-shield/isle-of-armor-tagged alternate-item
  // details winning BDSP's nearest-gen fallback) was still open. It is now
  // closed by LEGACY_MECHANICS_GAMES (item 2) -- promote this to a real
  // failing check. Any future diff here is a genuine regression, not a
  // documented, deferred finding.
  if (diffsFromDP.length > 0) {
    console.log(`\n--- BDSP vs Diamond/Pearl: ${diffsFromDP.length} chain(s) differ ---`);
    for (const d of diffsFromDP) {
      console.log(`  species #${d.speciesId}: DP=${JSON.stringify(d.dp)}`);
      console.log(`                 BDSP=${JSON.stringify(d.bdsp)}`);
    }
  }
  check(
    "BDSP sweep (1-493): every transition resolves identically to Diamond/Pearl's own",
    diffsFromDP.length === 0,
    diffsFromDP.length === 0
      ? undefined
      : `${diffsFromDP.length} chain(s) differ: ${diffsFromDP
          .slice(0, 5)
          .map((d) => `#${d.speciesId}`)
          .join(", ")}`
  );

  return { unknownCount, unmappedCount, offenders, diffsFromDP };
}

// --- M15-A5: Scarlet/Violet sweep (real registry entries) ---
//
// TARGET_GENS now includes 9 and "scarlet"/"violet" are registered GAMES
// entries (see src/lib/games.ts) -- this sweep passes the real gen (9) to
// filterChainForGen, same shape as every other generation's sweep.
// `dexIds` (the SV curated availability set, 733 species ids from
// scarlet-violet-availability.json) still narrows the sweep to the
// species SV actually contains, same as before the flip -- that's an
// availability-curation concern, not a staging workaround.
async function runSVSweep(svDexIds) {
  const ids = Array.from(svDexIds).sort((a, b) => a - b);
  const seenChains = new Set();
  let unknownCount = 0;
  let unmappedCount = 0;
  const offenders = [];
  const lines = [];
  const byName = new Map();

  for (const id of ids) {
    let chain;
    try {
      const result = await getChainForSpeciesId(id);
      chain = result.chain;
      if (seenChains.has(result.chainId)) continue;
      seenChains.add(result.chainId);
    } catch (err) {
      lines.push(`species ${id}: fetch error -- ${err.message}`);
      continue;
    }

    const stages = filterChainForGen(
      chain,
      SV_REGISTRY_GEN,
      ["scarlet-violet", "the-teal-mask", "the-indigo-disk"],
      "paldea",
      "scarlet",
      svDexIds
    );
    for (const stage of flat(stages)) {
      byName.set(stage.speciesId, stage);
      const methods = methodsForStage(stage);
      const methodStr = stage.method ? methods.map((m) => JSON.stringify(m)).join(" OR ") : "ROOT";
      lines.push(`  ${stage.name} (#${stage.speciesId}): ${methodStr}`);
      for (const method of methods) {
        if (method.kind === "unknown") {
          if (UNKNOWN_KIND_EXCEPTIONS.has(stage.speciesId)) continue;
          unknownCount++;
          offenders.push(`species ${stage.name} (#${stage.speciesId}): method.kind="unknown"`);
        }
        if (method.kind === "location" && !(method.location in LOCATION_REGION)) {
          unmappedCount++;
          offenders.push(
            `species ${stage.name} (#${stage.speciesId}): location "${method.location}" is not a key of LOCATION_REGION`
          );
        }
      }
    }
  }

  console.log(`\n--- SV sweep: every resolved transition (${lines.length} lines, ${ids.length} SV-available species) ---`);
  console.log(lines.join("\n"));

  check(
    'SV sweep: no stage resolves to method.kind "unknown" (Manaphy exception: pruned entirely, same as PLA/M14-e1 -- never reaches this loop)',
    unknownCount === 0,
    unknownCount === 0 ? undefined : `${unknownCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );
  check(
    "SV sweep: every 'location' slug encountered is a key of LOCATION_REGION",
    unmappedCount === 0,
    unmappedCount === 0 ? undefined : `${unmappedCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );
  // Pinned transition-line count (same derivation style as PLA_SWEEP_PINNED_
  // LINE_COUNT): one printed line per stage across every unique evolution
  // chain reachable from the 733 SV-available species, deduplicated by
  // chain id. Derived live 2026-09-13: 380 unique chains, 730 lines.
  check(
    `SV sweep: pinned transition-line count is ${SV_SWEEP_PINNED_LINE_COUNT}`,
    lines.length === SV_SWEEP_PINNED_LINE_COUNT,
    `actual=${lines.length}`
  );

  // Positive assertions -- named Gen IX-native transitions plus two
  // pre-existing species whose SV method needed live confirmation.
  const assertMethod = (label, speciesId, expected) => {
    const stage = byName.get(speciesId);
    const actual = stage?.method;
    check(
      label,
      JSON.stringify(actual) === JSON.stringify(expected),
      `actual=${JSON.stringify(actual)} expected=${JSON.stringify(expected)}`
    );
  };
  assertMethod("SV: Annihilape useMove rage-fist x20", 979, { kind: "useMove", move: "rage-fist", count: 20 });
  assertMethod("SV: Kingambit defeatedBisharp (leaders-crest)", 983, { kind: "defeatedBisharp", item: "leaders-crest" });
  assertMethod("SV: Pawmot steps x1000 (Let's Go!)", 923, { kind: "steps", count: 1000 });
  assertMethod("SV: Brambleghast steps x1000 (Let's Go!)", 947, { kind: "steps", count: 1000 });
  assertMethod("SV: Rabsca steps x1000 (Let's Go!)", 954, { kind: "steps", count: 1000 });
  assertMethod("SV: Maushold levelBattle 25", 925, { kind: "levelBattle", level: 25 });
  assertMethod("SV: Gholdengo gimmighoulCoins", 1000, { kind: "gimmighoulCoins" });
  assertMethod("SV: Palafin levelMultiplayer 38", 964, { kind: "levelMultiplayer", level: 38 });
  assertMethod("SV: Dudunsparce knownMove hyper-drill", 982, { kind: "knownMove", move: "hyper-drill" });
  assertMethod("SV: Hydrapple knownMove dragon-cheer", 1019, { kind: "knownMove", move: "dragon-cheer" });
  assertMethod("SV: Dipplin useItem syrupy-apple", 1011, { kind: "useItem", item: "syrupy-apple" });
  assertMethod("SV: Armarouge useItem auspicious-armor", 936, { kind: "useItem", item: "auspicious-armor" });
  assertMethod("SV: Ceruledge useItem malicious-armor", 937, { kind: "useItem", item: "malicious-armor" });
  {
    const sinistcha = byName.get(1013);
    check(
      "SV: Sinistcha useItem unremarkable-teacup (Counterfeit Form) OR masterpiece-teacup (Artisan Form)",
      sinistcha?.method?.kind === "useItem" &&
        sinistcha.method.item === "unremarkable-teacup" &&
        sinistcha.alternatives?.length === 1 &&
        sinistcha.alternatives[0].kind === "useItem" &&
        sinistcha.alternatives[0].item === "masterpiece-teacup",
      JSON.stringify(sinistcha)
    );
  }
  assertMethod("SV: Overqwil knownMove barb-barrage (NOT useMove -- that's Z-A's mechanic)", 904, {
    kind: "knownMove",
    move: "barb-barrage"
  });
  assertMethod("SV: Magnezone useItem thunder-stone (PokeAPI already tags this exactly -- no override needed)", 462, {
    kind: "useItem",
    item: "thunder-stone"
  });
  assertMethod("SV: Probopass useItem thunder-stone (PokeAPI already tags this exactly -- no override needed)", 476, {
    kind: "useItem",
    item: "thunder-stone"
  });

  // Kubfu scrolls-under-SV vs towers-under-Sword, both directions, run
  // against the SAME chain data inside this sweep's context.
  {
    const { chain } = await getChainForSpeciesId(891);
    const svKubfu = filterChainForGen(
      chain,
      SV_REGISTRY_GEN,
      ["scarlet-violet", "the-teal-mask", "the-indigo-disk"],
      "paldea",
      "scarlet",
      svDexIds
    );
    const urshifuSV = findStage(svKubfu, 892);
    check(
      "SV: Kubfu -> Urshifu resolves via scroll-of-darkness / scroll-of-waters (NOT towers)",
      urshifuSV?.method?.kind === "useItem" &&
        urshifuSV.method.item === "scroll-of-darkness" &&
        urshifuSV.alternatives?.length === 1 &&
        urshifuSV.alternatives[0].kind === "useItem" &&
        urshifuSV.alternatives[0].item === "scroll-of-waters",
      JSON.stringify(urshifuSV)
    );

    const swordKubfu = filterChainForGen(
      chain,
      8,
      ["sword-shield", "the-isle-of-armor", "the-crown-tundra"],
      "galar",
      "sword"
    );
    const urshifuSword = findStage(swordKubfu, 892);
    check(
      "Sword: Kubfu -> Urshifu still resolves via tower-of-darkness / tower-of-waters (unaffected by the SV branch)",
      urshifuSword?.method?.kind === "location" &&
        urshifuSword.method.location === "tower-of-darkness" &&
        urshifuSword.alternatives?.length === 1 &&
        urshifuSword.alternatives[0].kind === "location" &&
        urshifuSword.alternatives[0].location === "tower-of-waters",
      JSON.stringify(urshifuSword)
    );
  }

  return { unknownCount, unmappedCount, offenders, lines, byName };
}

// --- M15-A4: pre-existing (Gen <=8) species whose SV method differs from
// Sword/Shield's -- computed by diffing the SV sweep's own resolved
// methods against the same chains resolved under sword-shield, but ONLY
// for species reachable in BOTH games (the intersection of SV_DEX_IDS and
// SWORD_SHIELD_EVOLUTION_IDS). A species missing from ONE game's roster
// entirely (e.g. the Hoppip line, which was never added to Sword/Shield's
// own Galar-area dexes at all) is not a "differs" case -- it's a "doesn't
// exist there" case, out of scope for this comparison and excluded so it
// doesn't drown the real signal.
async function runSVvsSwordShieldDiff(svDexIds, svByName) {
  const swshIds = evolutionIdsForVersionGroup("sword-shield");
  const diffs = [];
  for (const [speciesId, svStage] of svByName.entries()) {
    if (speciesId > 905) continue; // Gen IX natives have no Sword/Shield method to diff against
    if (!swshIds.has(speciesId)) continue; // not reachable in Sword/Shield at all -- not a "differs" case
    const { chain } = await getChainForSpeciesId(speciesId);
    const swshStages = filterChainForGen(
      chain,
      8,
      ["sword-shield", "the-isle-of-armor", "the-crown-tundra"],
      "galar",
      "sword",
      swshIds
    );
    const swshStage = findStage(swshStages, speciesId);
    const svMethod = JSON.stringify(svStage.method);
    const swshMethod = JSON.stringify(swshStage?.method ?? null);
    if (svMethod !== swshMethod) {
      diffs.push({ speciesId, name: svStage.name, sv: svStage.method, swsh: swshStage?.method ?? null });
    }
  }
  // Pinned (reviewer nit): Kubfu/Urshifu is the ONLY pre-existing (<=905)
  // species reachable in both SV and Sword/Shield whose method differs --
  // a name appearing or disappearing here without a matching evolution.ts
  // change (or a cited correction) is a real regression, not data churn.
  check(
    'SV vs Sword/Shield: pinned diff set is exactly ["urshifu"]',
    JSON.stringify(diffs.map((d) => d.name).sort()) === JSON.stringify(["urshifu"]),
    JSON.stringify(diffs.map((d) => d.name))
  );
  return diffs;
}

// --- M15-A4: Legends: Z-A sweep (VGs legends-za/mega-dimension) ---
//
// dexIds = the union of src/data/dex/lumiose-city.json (232) and
// hyperspace.json (132) -- B1's seeded Z-A dexes, 364 species total with
// zero overlap (confirmed live). Same gen-8-staging rationale as the SV
// sweep above (no Gen IX game registered yet).
async function runZASweep(zaDexIds) {
  const ids = Array.from(zaDexIds).sort((a, b) => a - b);
  const seenChains = new Set();
  let unknownCount = 0;
  let unmappedCount = 0;
  const offenders = [];
  const lines = [];
  const byName = new Map();
  const tradeKindHits = [];

  for (const id of ids) {
    let chain;
    try {
      const result = await getChainForSpeciesId(id);
      chain = result.chain;
      if (seenChains.has(result.chainId)) continue;
      seenChains.add(result.chainId);
    } catch (err) {
      lines.push(`species ${id}: fetch error -- ${err.message}`);
      continue;
    }

    const stages = filterChainForGen(chain, ZA_REGISTRY_GEN, ["legends-za", "mega-dimension"], "kalos", "legends-za", zaDexIds);
    for (const stage of flat(stages)) {
      byName.set(stage.speciesId, stage);
      const methods = methodsForStage(stage);
      const methodStr = stage.method ? methods.map((m) => JSON.stringify(m)).join(" OR ") : "ROOT";
      lines.push(`  ${stage.name} (#${stage.speciesId}): ${methodStr}`);
      for (const method of methods) {
        if (method.kind === "unknown") {
          if (UNKNOWN_KIND_EXCEPTIONS.has(stage.speciesId)) continue;
          unknownCount++;
          offenders.push(`species ${stage.name} (#${stage.speciesId}): method.kind="unknown"`);
        }
        if (method.kind === "location" && !(method.location in LOCATION_REGION)) {
          unmappedCount++;
          offenders.push(
            `species ${stage.name} (#${stage.speciesId}): location "${method.location}" is not a key of LOCATION_REGION`
          );
        }
        // NOT rewritten (unlike PLA's item 5): trade/tradeItem IS the
        // verified-correct rendering for Z-A, not an open gap. Bulbapedia
        // "Trade Evolution" §Legends: Z-A, verbatim: "With the exception
        // of Milotic, all trade-Evolution Pokémon that exist in this game
        // can be found in their fully evolved stage in Hyperspace
        // Lumiose. Additionally, there is an in-game trade in which the
        // player gives away Porygon and receives Porygon holding an
        // Upgrade, causing it to evolve into Porygon2." Z-A therefore
        // still has a real trade mechanic (an NPC in-game trade for
        // Porygon->Porygon2, and -- per the earlier-fetched Legends: Z-A
        // Connectivity section plus "Generation IX"'s "trade with other
        // players in Pokémon HOME" -- HOME-mediated trading for the
        // others); most of these species are simply also catchable
        // pre-evolved, which is a separate availability fact, not a
        // different evolution METHOD. Rendering PokeAPI's raw trade/
        // tradeItem kind is therefore the truthful answer, same as any
        // older game -- no per-species rewrite table (PLA_TRADE_REWRITE's
        // shape) is needed or would be correct here.
        if (method.kind === "trade" || method.kind === "tradeItem" || method.kind === "tradeSpecies") {
          tradeKindHits.push(`${stage.name} #${stage.speciesId}: ${method.kind}${method.item ? " " + method.item : ""}`);
        }
      }
    }
  }

  console.log(`\n--- Z-A sweep: every resolved transition (${lines.length} lines, ${ids.length} Z-A-dex species) ---`);
  console.log(lines.join("\n"));

  check(
    'Z-A sweep: no stage resolves to method.kind "unknown"',
    unknownCount === 0,
    unknownCount === 0 ? undefined : `${unknownCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );
  check(
    "Z-A sweep: every 'location' slug encountered is a key of LOCATION_REGION",
    unmappedCount === 0,
    unmappedCount === 0 ? undefined : `${unmappedCount} offender(s): ${offenders.slice(0, 10).join("; ")}`
  );
  check(
    `Z-A sweep: pinned transition-line count is ${ZA_SWEEP_PINNED_LINE_COUNT}`,
    lines.length === ZA_SWEEP_PINNED_LINE_COUNT,
    `actual=${lines.length}`
  );

  const overqwil = byName.get(904);
  check(
    "Z-A: Overqwil useMove barb-barrage x20 (NOT strongStyleMove/knownMove)",
    JSON.stringify(overqwil?.method) === JSON.stringify({ kind: "useMove", move: "barb-barrage", count: 20 }),
    JSON.stringify(overqwil?.method)
  );

  // Structural: PLA_TRADE_REWRITE must never fire for a Z-A caller. This is
  // true by construction (resolvePickedMethod only reads PLA_TRADE_REWRITE
  // inside an `if (gameId === "legends-arceus" && ...)` guard), but
  // asserted here as data too: every trade-kind hit above must be the RAW
  // PokeAPI kind (trade/tradeItem with its ORIGINAL item), never
  // "useItem" with "linking-cord" or a PLA_TRADE_REWRITE "sameItem" target
  // (that would mean the guard leaked).
  const leakedPlaRewrite = tradeKindHits.some((h) => h.includes("linking-cord"));
  check(
    "Z-A: no PLA_TRADE_REWRITE leakage (no linking-cord rewrite fired under gameId legends-za)",
    !leakedPlaRewrite,
    tradeKindHits.join("; ")
  );

  console.log(`\n--- Z-A sweep: ${tradeKindHits.length} trade-kind transition(s) (verified-correct, PokeAPI's raw trade/tradeItem kind is the truthful Z-A rendering -- see report) ---`);
  console.log(tradeKindHits.join("\n"));

  return { unknownCount, unmappedCount, offenders, lines, byName, tradeKindHits };
}

// --- structural cap gate (offline-safe) ---
//
// src/lib/evolution.ts intentionally hand-copies LocalGeneration and
// GEN_MAX_SPECIES_LOCAL (see the module comment at its top) instead of
// importing gen-config.mjs, because it's loaded raw by Node's TS
// type-stripping and must stay free of "@/" imports / JSON imports. That
// means nothing type-checks it against the single source of truth
// (gen-config.mjs's GEN_MAX_SPECIES/TARGET_GENS) -- a manual edit there
// that isn't mirrored everywhere else silently desyncs. This block reads
// the relevant source files as plain text and regex-parses out each
// hand-maintained copy, then asserts they all agree. Runs even under
// --offline: it never touches the network.
//
// Staging rule (added M10 Task a follow-up): gen-config.mjs's
// GEN_MAX_SPECIES may legitimately LEAD games.ts's GENERATIONS by one
// generation while that generation's non-dex data (moves, stats,
// abilities, type chart, evolution overrides, ...) is still landing --
// e.g. Gen V's species cap (649) is seeded for the dex work before Gen V
// is a playable generation. TARGET_GENS is the flip switch: it stays at
// the OLD generation list until everything for the new generation is
// ready, at which point widening it is what forces GENERATIONS and both
// hand-kept TS literals to move together (the compile-error checklist
// HANDOFF.md describes). So the TS-literal-vs-gen-config comparisons
// below are restricted to the keys in TARGET_GENS (ignoring any
// gen-config keys beyond it, which are staged/unflipped), while the
// key-SET of each literal is still asserted to equal TARGET_GENS exactly
// -- so once TARGET_GENS itself widens, every literal that hasn't moved
// yet still fails loudly instead of silently diffing against a
// leading gen-config value.
function runStructuralCapGate() {
  const repoRoot = fileURLToPath(new URL("..", import.meta.url));
  const read = (relPath) => readFileSync(join(repoRoot, relPath), "utf8");

  // evolution.ts: GEN_MAX_SPECIES_LOCAL literal, e.g.
  //   const GEN_MAX_SPECIES_LOCAL: Record<LocalGeneration, number> = { 1: 151, 2: 251, 3: 386, 4: 493 };
  const evolutionSrc = read("src/lib/evolution.ts");
  const componentSrc = read("src/components/detail/EvolutionChainView.tsx");
  const englishMessages = JSON.parse(read("messages/en.json"));
  const portugueseMessages = JSON.parse(read("messages/pt.json"));
  check(
    "Structural: EvolutionChainView joins primary and alternative methods with the localized conjunction",
    componentSrc.includes("...(stage.alternatives ?? [])") && componentSrc.includes('tMethod("or")')
  );
  check(
    "Structural: evolution conjunction is localized as en=or and pt=ou",
    englishMessages.evolutionMethods?.or === "or" && portugueseMessages.evolutionMethods?.or === "ou"
  );
  check(
    "Structural: Kubfu tower labels are exact in English and Portuguese",
    englishMessages.locations?.["tower-of-darkness"] === "Tower of Darkness" &&
      englishMessages.locations?.["tower-of-waters"] === "Tower of Waters" &&
      portugueseMessages.locations?.["tower-of-darkness"] === "Torre da Escuridão" &&
      portugueseMessages.locations?.["tower-of-waters"] === "Torre das Águas"
  );
  const capMatch = evolutionSrc.match(
    /GEN_MAX_SPECIES_LOCAL:\s*Record<LocalGeneration,\s*number>\s*=\s*\{([^}]*)\}/
  );
  if (!capMatch) {
    check("Structural: GEN_MAX_SPECIES_LOCAL literal found in evolution.ts", false);
  } else {
    const localCaps = {};
    for (const m of capMatch[1].matchAll(/(\d+)\s*:\s*(\d+)/g)) {
      localCaps[Number(m[1])] = Number(m[2]);
    }
    const localGens = Object.keys(localCaps).map(Number).sort((a, b) => a - b);
    const expectedGens = [...TARGET_GENS].sort((a, b) => a - b);
    // Values are compared only for the TARGET_GENS-flipped generations --
    // gen-config's GEN_MAX_SPECIES may already carry a staged, unflipped
    // key beyond TARGET_GENS (see the staging-rule comment above), which
    // this literal isn't expected to mirror yet.
    const valuesMatch = expectedGens.every((g) => localCaps[g] === GEN_MAX_SPECIES[g]);
    check(
      "Structural: evolution.ts GEN_MAX_SPECIES_LOCAL matches gen-config.mjs GEN_MAX_SPECIES (restricted to TARGET_GENS)",
      valuesMatch,
      `local=${JSON.stringify(localCaps)} gen-config=${JSON.stringify(GEN_MAX_SPECIES)} TARGET_GENS=[${expectedGens.join(",")}]`
    );
    check(
      "Structural: evolution.ts GEN_MAX_SPECIES_LOCAL key set matches gen-config.mjs TARGET_GENS",
      JSON.stringify(localGens) === JSON.stringify(expectedGens),
      `local keys=[${localGens.join(",")}] TARGET_GENS=[${expectedGens.join(",")}]`
    );
  }

  // evolution.ts: LocalGeneration union literal, e.g. "type LocalGeneration = 1 | 2 | 3 | 4;"
  const unionMatch = evolutionSrc.match(/type LocalGeneration\s*=\s*([0-9|\s]+);/);
  if (!unionMatch) {
    check("Structural: LocalGeneration union literal found in evolution.ts", false);
  } else {
    const localGensFromUnion = [...unionMatch[1].matchAll(/\d+/g)]
      .map((m) => Number(m[0]))
      .sort((a, b) => a - b);
    const expectedGens = [...TARGET_GENS].sort((a, b) => a - b);
    check(
      "Structural: evolution.ts LocalGeneration union matches gen-config.mjs TARGET_GENS",
      JSON.stringify(localGensFromUnion) === JSON.stringify(expectedGens),
      `LocalGeneration=[${localGensFromUnion.join(",")}] TARGET_GENS=[${expectedGens.join(",")}]`
    );
  }

  // M15-A5 review round (F4): the SV sweep's `gen` argument is read off
  // the real, imported GAMES registry (SV_REGISTRY_GAME/SV_REGISTRY_GEN,
  // computed at module init above) rather than a hand-copied literal --
  // assert that read actually succeeded and produced the true value, so
  // a games.ts regression (missing "scarlet" entry, or its gen changing)
  // fails this gate loudly instead of the sweep silently running against
  // a stale gen. This is also the mutation-test target: flipping
  // "scarlet"'s gen from 9 to 8 in games.ts must fail this exact check.
  check("games.ts has a \"scarlet\" GAMES entry (needed for the SV sweep's gen)", !!SV_REGISTRY_GAME);
  check(
    "Structural: games.ts's \"scarlet\" entry has gen === 9 (SV sweep reads this, not a literal)",
    SV_REGISTRY_GAME?.gen === 9,
    `got gen=${SV_REGISTRY_GAME?.gen}`
  );

  // M15-B4: same registry-read assertion for legends-za (mutation target:
  // flipping "legends-za"'s gen from 9 to 8 in games.ts must fail this
  // exact check).
  check("games.ts has a \"legends-za\" GAMES entry (needed for the Z-A sweep's gen)", !!ZA_REGISTRY_GAME);
  check(
    "Structural: games.ts's \"legends-za\" entry has gen === 9 (Z-A sweep reads this, not a literal)",
    ZA_REGISTRY_GAME?.gen === 9,
    `got gen=${ZA_REGISTRY_GAME?.gen}`
  );

  // games.ts: GENERATIONS = [...] literal.
  const gamesSrc = read("src/lib/games.ts");
  const generationsMatch = gamesSrc.match(/GENERATIONS\s*=\s*\[([^\]]*)\]/);
  if (!generationsMatch) {
    check("Structural: GENERATIONS literal found in games.ts", false);
  } else {
    const generationsGens = [...generationsMatch[1].matchAll(/\d+/g)]
      .map((m) => Number(m[0]))
      .sort((a, b) => a - b);
    const expectedGens = [...TARGET_GENS].sort((a, b) => a - b);
    check(
      "Structural: games.ts GENERATIONS matches gen-config.mjs TARGET_GENS",
      JSON.stringify(generationsGens) === JSON.stringify(expectedGens),
      `GENERATIONS=[${generationsGens.join(",")}] TARGET_GENS=[${expectedGens.join(",")}]`
    );
  }

  // gen-mechanics.ts: GEN_MAX_SPECIES record literal.
  const genMechanicsSrc = read("src/lib/gen-mechanics.ts");
  const mechMatch = genMechanicsSrc.match(/GEN_MAX_SPECIES:\s*Record<Generation,\s*number>\s*=\s*\{([^}]*)\}/);
  if (!mechMatch) {
    check("Structural: GEN_MAX_SPECIES literal found in gen-mechanics.ts", false);
  } else {
    const mechCaps = {};
    for (const m of mechMatch[1].matchAll(/(\d+)\s*:\s*(\d+)/g)) {
      mechCaps[Number(m[1])] = Number(m[2]);
    }
    const mechGens = Object.keys(mechCaps).map(Number).sort((a, b) => a - b);
    const expectedGens = [...TARGET_GENS].sort((a, b) => a - b);
    // Same staging rule as evolution.ts above: compare values only for
    // the TARGET_GENS-flipped generations.
    const valuesMatch = expectedGens.every((g) => mechCaps[g] === GEN_MAX_SPECIES[g]);
    check(
      "Structural: gen-mechanics.ts GEN_MAX_SPECIES matches gen-config.mjs GEN_MAX_SPECIES (restricted to TARGET_GENS)",
      valuesMatch,
      `gen-mechanics=${JSON.stringify(mechCaps)} gen-config=${JSON.stringify(GEN_MAX_SPECIES)} TARGET_GENS=[${expectedGens.join(",")}]`
    );
    check(
      "Structural: gen-mechanics.ts GEN_MAX_SPECIES key set matches gen-config.mjs TARGET_GENS",
      JSON.stringify(mechGens) === JSON.stringify(expectedGens),
      `gen-mechanics keys=[${mechGens.join(",")}] TARGET_GENS=[${expectedGens.join(",")}]`
    );
  }

  // src/lib/version-groups.ts's VERSION_GROUP_GEN vs scripts/seed-moves.mjs's
  // VG_GEN -- the M9d task explicitly calls these two "sibling tables" that
  // must be kept in sync by hand (version-groups.ts can't import
  // seed-moves.mjs, and vice versa). Parses each object literal's
  // "key": value / key: value entries (quoted or bare identifier keys, since
  // "x-y" needs quotes but crystal doesn't) and asserts identical key sets
  // and values.
  function parseVgGenLiteral(src, declName) {
    const match = src.match(new RegExp(`${declName}[^{]*=\\s*\\{([\\s\\S]*?)\\n\\};`));
    if (!match) return null;
    const table = {};
    for (const m of match[1].matchAll(/["']?([\w-]+)["']?\s*:\s*(\d+)/g)) {
      table[m[1]] = Number(m[2]);
    }
    return table;
  }

  const versionGroupsSrc = read("src/lib/version-groups.ts");
  const seedMovesSrc = read("scripts/seed-moves.mjs");
  const versionGroupsTable = parseVgGenLiteral(versionGroupsSrc, "VERSION_GROUP_GEN");
  const vgGenTable = parseVgGenLiteral(seedMovesSrc, "VG_GEN");

  if (!versionGroupsTable) {
    check("Structural: VERSION_GROUP_GEN literal found in version-groups.ts", false);
  } else if (!vgGenTable) {
    check("Structural: VG_GEN literal found in seed-moves.mjs", false);
  } else {
    const vgKeys = Object.keys(versionGroupsTable).sort();
    const seedKeys = Object.keys(vgGenTable).sort();
    const keysMatch =
      vgKeys.length === seedKeys.length && vgKeys.every((k, i) => k === seedKeys[i]);
    const valuesMatch = vgKeys.every((k) => versionGroupsTable[k] === vgGenTable[k]);
    check(
      "Structural: version-groups.ts VERSION_GROUP_GEN matches seed-moves.mjs VG_GEN",
      keysMatch && valuesMatch,
      `version-groups=${JSON.stringify(versionGroupsTable)} seed-moves=${JSON.stringify(vgGenTable)}`
    );
  }

  // M14-d fix round 2 (reverted after reviewer FAIL on fix round 1's
  // six-group widening -- see evolution.ts's ISOLATED_VERSION_GROUPS
  // HISTORY comment): must exist and contain EXACTLY these two groups --
  // the M14 plan's decision 8 -- no more, no fewer. This is a plan-level
  // decision, not something this gate should silently accept a
  // wider/narrower set for; a mismatch here means the isolation table
  // drifted from spec. BDSP's Gen VI-VIII-mechanic leak is instead closed
  // by the separate, narrowly-targeted LEGACY_MECHANICS_GAMES rule
  // (checked below), which does not touch Sword/Shield's or Legends:
  // Arceus's own fallback pools at all.
  {
    const isolatedMatch = evolutionSrc.match(/ISOLATED_VERSION_GROUPS\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
    if (!isolatedMatch) {
      check("Structural: ISOLATED_VERSION_GROUPS literal found in evolution.ts", false);
    } else {
      const found = Array.from(isolatedMatch[1].matchAll(/["']([\w-]+)["']/g)).map((m) => m[1]).sort();
      // M15-0: widened to five -- legends-arceus/lets-go-pikachu-lets-go-eevee
      // (M14-d) plus legends-za/mega-dimension/champions (M15-0, see
      // evolution.ts's comment on this Set for why). Still an EXACT list,
      // not a superset check -- mutation-tested by both directions (drop
      // one of the five -> FAIL; add a sixth, unlisted entry -> FAIL).
      const expected = [
        "legends-arceus",
        "lets-go-pikachu-lets-go-eevee",
        "legends-za",
        "mega-dimension",
        "champions"
      ].sort();
      check(
        "Structural: ISOLATED_VERSION_GROUPS contains exactly the five documented version groups",
        JSON.stringify(found) === JSON.stringify(expected),
        `found=${JSON.stringify(found)}`
      );
    }
  }

  // M14-d fix round 2 (item 2): LEGACY_MECHANICS_GAMES must exist and
  // contain EXACTLY the two BDSP game ids.
  {
    const legacyMatch = evolutionSrc.match(/LEGACY_MECHANICS_GAMES\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
    if (!legacyMatch) {
      check("Structural: LEGACY_MECHANICS_GAMES literal found in evolution.ts", false);
    } else {
      const found = Array.from(legacyMatch[1].matchAll(/["']([\w-]+)["']/g)).map((m) => m[1]).sort();
      const expected = ["brilliant-diamond", "shining-pearl"].sort();
      check(
        "Structural: LEGACY_MECHANICS_GAMES contains exactly brilliant-diamond and shining-pearl",
        JSON.stringify(found) === JSON.stringify(expected),
        `found=${JSON.stringify(found)}`
      );
    }
  }

  // Item 3c: every EvoMethod["kind"] literal must have (a) its own `case`
  // in EvolutionChainView.tsx's methodLabel switch, and (b) an
  // `evolutionMethods.<kind>` key in BOTH messages/en.json and
  // messages/pt.json. Regex-parsed the same way every other structural
  // check in this gate reads its hand-kept source of truth as plain text
  // (this module can't import evolution.ts's types, and methodLabel isn't
  // itself exported for a runtime import). A newly added EvoMethod kind
  // that isn't cased/translated everywhere fails here by name instead of
  // silently rendering "Special condition" (methodLabel's assertNever
  // default also makes an uncased kind a compile error, belt-and-suspenders
  // with this runtime/data check).
  {
    const kindUnionMatch = evolutionSrc.match(/export interface EvoMethod \{\s*kind:\s*([\s\S]*?);/);
    // methodLabel's body contains its own nested braces (the
    // levelHoldingItem case's block), so a non-greedy regex up to the
    // first "}\n" stops early -- find the matching closing brace by
    // counting instead, the same way a bracket-matching parser would.
    const methodLabelStart = componentSrc.indexOf("function methodLabel(");
    let methodLabelBody = null;
    if (methodLabelStart !== -1) {
      const bodyOpenIdx = componentSrc.indexOf("{", methodLabelStart);
      let depth = 0;
      let endIdx = -1;
      for (let i = bodyOpenIdx; i < componentSrc.length; i++) {
        if (componentSrc[i] === "{") depth++;
        else if (componentSrc[i] === "}") {
          depth--;
          if (depth === 0) {
            endIdx = i;
            break;
          }
        }
      }
      if (endIdx !== -1) methodLabelBody = componentSrc.slice(methodLabelStart, endIdx + 1);
    }
    if (!kindUnionMatch) {
      check("Structural: EvoMethod kind union found in evolution.ts", false);
    } else if (!methodLabelBody) {
      check("Structural: methodLabel function found in EvolutionChainView.tsx", false);
    } else {
      const kinds = Array.from(kindUnionMatch[1].matchAll(/"([\w]+)"/g)).map((m) => m[1]).sort();
      const cases = Array.from(methodLabelBody.matchAll(/case "([\w]+)":/g))
        .map((m) => m[1])
        .sort();
      const uniqueCases = Array.from(new Set(cases)).sort();
      check(
        "Structural: methodLabel has exactly one case per EvoMethod kind (no extras, no duplicates, no gaps)",
        JSON.stringify(kinds) === JSON.stringify(uniqueCases) && cases.length === uniqueCases.length,
        `kinds=${JSON.stringify(kinds)} cases=${JSON.stringify(cases)}`
      );

      // "stats" fans out into three variant keys (statsAtkGtDef/
      // statsAtkLtDef/statsAtkEqDef) rather than a single "stats" key --
      // methodLabel's "stats" case never calls t("stats") directly, so
      // there is no plain evolutionMethods.stats key by design. Every
      // other kind uses its own bare name as the key.
      const KIND_KEY_ALIASES = {
        stats: ["statsAtkGtDef", "statsAtkLtDef", "statsAtkEqDef"]
      };
      const requiredKeysFor = (kind) => KIND_KEY_ALIASES[kind] ?? [kind];

      const enKeys = Object.keys(englishMessages.evolutionMethods ?? {});
      const ptKeys = Object.keys(portugueseMessages.evolutionMethods ?? {});
      const missingEn = kinds.filter((k) => !requiredKeysFor(k).every((key) => enKeys.includes(key)));
      const missingPt = kinds.filter((k) => !requiredKeysFor(k).every((key) => ptKeys.includes(key)));
      check(
        "Structural: every EvoMethod kind has an evolutionMethods.<kind> key in messages/en.json",
        missingEn.length === 0,
        missingEn.length === 0 ? undefined : `missing: ${missingEn.join(", ")}`
      );
      check(
        "Structural: every EvoMethod kind has an evolutionMethods.<kind> key in messages/pt.json",
        missingPt.length === 0,
        missingPt.length === 0 ? undefined : `missing: ${missingPt.join(", ")}`
      );
    }
  }
}

runStructuralCapGate();

// Every gen in TARGET_GENS must be covered by at least one SWEEP_VGS entry
// -- otherwise widening TARGET_GENS without adding a matching sweep VG
// would silently stop sweeping/gating that generation at all (the exact
// failure mode GEN_DEFAULT_VG[5] === undefined caused before this table
// existed).
{
  const coveredGens = new Set(Object.values(SWEEP_VGS).map((v) => v.gen));
  const missingGens = TARGET_GENS.filter((g) => !coveredGens.has(g));
  check(
    `Structural: every gen in TARGET_GENS (${TARGET_GENS.join(",")}) has >= 1 SWEEP_VGS entry`,
    missingGens.length === 0,
    missingGens.length === 0 ? undefined : `gen(s) with no sweep VG: ${missingGens.join(", ")}`
  );
}

// M18-3 (item A, Opus review round 2 fix 2): drives the REAL, imported
// buildFormOverlay (src/lib/evolution-overlay.ts -- the exact function
// EvolutionChainView.tsx renders from) against frozen PokeAPI
// evolution-chain fixtures for Basculin (chain 280), Lechonk (chain
// 481), Burmy (chain 213) and Toxel (chain 446), under
// scripts/fixtures/evolution-chains-2026-09-15/. This is real coverage
// of the overlay's rendering DECISION (how many stages a species
// produces, and with what formSlug/gender), not just of
// form-evolutions.json's own row shape (the +3 named-case checks
// added earlier in this file). Offline-safe: the fixtures are frozen
// JSON, no network involved; an online-only sub-block below re-fetches
// each chain and WARNs (never fails) on drift, same convention as the
// Bulbapedia re-fetch checks elsewhere in this repo.
async function runOverlayGenderSplitChecks() {
  const fixtureDir = fileURLToPath(new URL("./fixtures/evolution-chains-2026-09-15/", import.meta.url));
  function loadChainFixture(name) {
    return JSON.parse(readFileSync(join(fixtureDir, `${name}.json`), "utf8"));
  }
  const scarletGame = EVOLUTION_VERIFY_GAMES.find((g) => g.id === "scarlet");
  const legendsArceusGame = EVOLUTION_VERIFY_GAMES.find((g) => g.id === "legends-arceus");
  const diamondGame = EVOLUTION_VERIFY_GAMES.find((g) => g.id === "diamond");

  function overlayFor(fixtureName, game, pageSpeciesId, pageFormSlug) {
    const fx = loadChainFixture(fixtureName);
    const speciesColumns = filterChainForGen(
      fx.chain.chain,
      game.gen,
      game.evolutionVersionGroups ?? [game.versionGroupName],
      game.region,
      game.id
    );
    return EVOLUTION_OVERLAY_BUILD(speciesColumns, game, pageSpeciesId, pageFormSlug);
  }

  // Basculegion (902): 2 stages, base/male + female/female.
  {
    const { columns } = overlayFor("basculin-280", scarletGame, 550, "basculin-white-striped");
    const stages = columns.flat().filter((s) => s.speciesId === 902);
    check(
      "overlay (scarlet, frozen chain 280): Basculin White-Striped -> Basculegion renders 2 stages (base/male, female/female)",
      stages.length === 2 &&
        new Set(stages.map((s) => s.formSlug)).size === 2 &&
        new Set(stages.map((s) => s.method?.gender)).size === 2,
      JSON.stringify(stages.map((s) => ({ formSlug: s.formSlug, gender: s.method?.gender })))
    );
    const { columns: plaColumns } = overlayFor("basculin-280", legendsArceusGame, 550, "basculin-white-striped");
    const plaStages = plaColumns.flat().filter((s) => s.speciesId === 902);
    check(
      "overlay (legends-arceus, frozen chain 280): Basculin White-Striped -> Basculegion renders 2 stages",
      plaStages.length === 2,
      JSON.stringify(plaStages.map((s) => s.formSlug))
    );
  }

  // Oinkologne (916): 2 stages, base/male + female/female.
  {
    const { columns } = overlayFor("lechonk-481", scarletGame, 915, "base");
    const stages = columns.flat().filter((s) => s.speciesId === 916);
    check(
      "overlay (scarlet, frozen chain 481): Lechonk -> Oinkologne renders 2 stages (base/male, female/female)",
      stages.length === 2 &&
        new Set(stages.map((s) => s.formSlug)).size === 2 &&
        new Set(stages.map((s) => s.method?.gender)).size === 2,
      JSON.stringify(stages.map((s) => ({ formSlug: s.formSlug, gender: s.method?.gender })))
    );
  }

  // Wormadam (413) via Burmy under Diamond: exactly 1 stage, 2
  // alternatives (3 cloak conditions total) -- the gender-split
  // predicate must NOT fire here (fe-096/097/098 all carry the SAME
  // gender: "female", so they fail the pairwise-distinct requirement).
  {
    const { columns } = overlayFor("burmy-213", diamondGame, 412, "base");
    const stages = columns.flat().filter((s) => s.speciesId === 413);
    check(
      'overlay (diamond, frozen chain 213): Burmy -> Wormadam renders exactly 1 stage (gender-split predicate correctly does NOT fire -- fe-096/097/098 all carry the SAME gender:"female")',
      stages.length === 1 && (stages[0]?.alternatives ?? []).length === 2,
      JSON.stringify(stages.map((s) => ({ formSlug: s.formSlug, altCount: (s.alternatives ?? []).length })))
    );
  }

  // Toxtricity (869) via Toxel: exactly 1 stage, 1 alternative (2 nature
  // conditions total) -- fe-109/fe-110 carry no `gender` field at all,
  // so the gender-split predicate was never eligible to fire here in
  // the first place; unaffected by this milestone.
  {
    const { columns } = overlayFor("toxel-446", scarletGame, 848, "base");
    const stages = columns.flat().filter((s) => s.speciesId === 849);
    check(
      "overlay (scarlet, frozen chain 446): Toxel -> Toxtricity renders exactly 1 stage (nature-split predicate unaffected by the gender-split branch)",
      stages.length === 1 && (stages[0]?.alternatives ?? []).length === 1,
      JSON.stringify(stages.map((s) => ({ formSlug: s.formSlug, altCount: (s.alternatives ?? []).length })))
    );
  }

  // Opus review round 2 (fix 2): these three checks are EXECUTABLE
  // DOCUMENTATION, not mutation tests of evolution-overlay.ts itself --
  // relabeled "doc:" (was "mutation direction N:") because they
  // re-implement both the OLD (round-1) and CURRENT predicates inline,
  // over hardcoded rows, and always pass regardless of what
  // evolution-overlay.ts's real `isGenderSplitAcrossForms` actually
  // does (there's no runtime seam to swap the real function's internal
  // predicate, so these can't be true mutation tests of it). Their
  // purpose is narrower and still worth keeping: they record WHY the
  // pairwise-distinct-gender rule was chosen over the round-1 "every
  // group has some gender" rule, in a form that would visibly need
  // updating (not silently rot) if fe-096/097/098's or fe-113/114's
  // `gender` values ever changed underneath this reasoning. The ACTUAL
  // regression coverage for the predicate lives entirely in the four
  // `runOverlayGenderSplitChecks()` assertions above, which drive the
  // real, imported `buildFormOverlay` against frozen chain fixtures --
  // THOSE are what would fail if isGenderSplitAcrossForms regressed to
  // its round-1 shape (Burmy would jump from 1 stage to 3).
  {
    const fe096 = formEvolutionRows.find((r) => r.id === "fe-096");
    const fe097 = formEvolutionRows.find((r) => r.id === "fe-097");
    const fe098 = formEvolutionRows.find((r) => r.id === "fe-098");
    const burmyGroups = [[fe096], [fe097], [fe098]];
    const oldBuggyPredicate =
      burmyGroups.length > 1 && burmyGroups.every((group) => group.every((r) => r?.method?.gender != null));
    const newPredicate = (() => {
      const genders = burmyGroups.map((group) => group[0]?.method?.gender);
      return (
        burmyGroups.length > 1 &&
        genders.every((g) => typeof g === "string") &&
        new Set(genders).size === genders.length
      );
    })();
    check(
      "doc: the OLD (pre-round-2) \"every group has some gender\" predicate WOULD wrongly classify Burmy (fe-096/097/098, all gender:\"female\") as a gender split -- inline reproduction, not a test of evolution-overlay.ts itself; see runOverlayGenderSplitChecks above for the real coverage",
      oldBuggyPredicate === true,
      `oldBuggyPredicate=${oldBuggyPredicate}`
    );
    check(
      "doc: the CURRENT pairwise-distinct-gender predicate correctly rejects Burmy as a gender split -- inline reproduction, not a test of evolution-overlay.ts itself",
      newPredicate === false,
      `newPredicate=${newPredicate}`
    );
    // Same reasoning for Basculegion (male/female, genuinely distinct) --
    // records that the discriminator doesn't just reject everything:
    // both old and new predicates correctly say "split" for a real
    // gender-distinct pair.
    const fe113 = formEvolutionRows.find((r) => r.id === "fe-113");
    const fe114 = formEvolutionRows.find((r) => r.id === "fe-114");
    const basculegionGroups = [[fe113], [fe114]];
    const newPredicateBasculegion = (() => {
      const genders = basculegionGroups.map((group) => group[0]?.method?.gender);
      return (
        basculegionGroups.length > 1 &&
        genders.every((g) => typeof g === "string") &&
        new Set(genders).size === genders.length
      );
    })();
    check(
      "doc: the current predicate correctly ACCEPTS Basculegion (fe-113 male / fe-114 female, pairwise distinct) as a gender split -- inline reproduction, not a test of evolution-overlay.ts itself",
      newPredicateBasculegion === true,
      `newPredicateBasculegion=${newPredicateBasculegion}`
    );
  }

  // Online-only: re-fetch each frozen chain and WARN (never fail) if
  // PokeAPI's data has drifted since 2026-09-15 -- same convention as
  // every other Bulbapedia/PokeAPI re-fetch check in this repo.
  if (!OFFLINE) {
    const liveChecks = [
      { name: "basculin-280", id: 280 },
      { name: "lechonk-481", id: 481 },
      { name: "burmy-213", id: 213 },
      { name: "toxel-446", id: 446 }
    ];
    for (const { name, id } of liveChecks) {
      try {
        const live = await fetchChain(id);
        // fetchChain returns the FULL raw evolution-chain API response
        // (of which `.chain` is only the tree sub-object); the frozen
        // fixture stores that same full raw response under its own
        // `.chain` key (`{fetchedAt, chainId, chain: <raw API response>}`)
        // -- compare like-for-like against the full object, not the
        // tree alone, or every chain would spuriously "drift" on the
        // (stable) surrounding fields (id, baby_trigger_item, etc.).
        const frozen = loadChainFixture(name).chain;
        const same = JSON.stringify(live) === JSON.stringify(frozen);
        // Opus review round 2 (fix 3): the check's own `ok`/detail now
        // carry the ACTUAL comparison result (previously hardcoded
        // `true` regardless of `same`, which made this check vacuous --
        // it always "passed" whether or not the live payload matched).
        // `ok` still evaluates to `true` on a drift (never fails the
        // gate over drift alone -- same non-fatal convention as every
        // other Bulbapedia/PokeAPI re-fetch WARN in this repo), but the
        // label and detail now visibly say "matches" vs. "has DRIFTED",
        // and the drift is ALSO reported as its own WARN line above.
        // Only a genuine fetch/network error (the catch block below)
        // fails this check.
        if (!same) {
          report.push(`WARN evolution-chain ${id} ("${name}") has drifted from the frozen 2026-09-15 fixture -- re-check Basculegion/Oinkologne/Burmy/Toxtricity overlay behaviour before trusting this fixture further.`);
        }
        check(
          `online: evolution-chain ${id} ("${name}") ${same ? "matches" : "has DRIFTED from"} the frozen fixture (drift WARNs above, never fails this check; only a fetch error does)`,
          true,
          `same=${same}`
        );
      } catch (e) {
        check(`online: re-fetch evolution-chain ${id} ("${name}")`, false, e.message);
      }
    }
  }
}

// --- run ---

let sweepStats = { chainsFetched: 0, sweepFailures: 0, oddities: [] };
let unknownStats = { unknownCount: 0, offenders: [] };
let lgpeStats = { violations: 0, offenders: [] };
let plaStats = { unknownCount: 0, unmappedCount: 0, offenders: [] };
let bdspStats = { unknownCount: 0, unmappedCount: 0, offenders: [], diffsFromDP: [] };
let svStats = { unknownCount: 0, unmappedCount: 0, offenders: [], lines: [], byName: new Map() };
let svVsSwshDiffs = [];
let zaStats = { unknownCount: 0, unmappedCount: 0, offenders: [], lines: [], byName: new Map(), tradeKindHits: [] };
if (OFFLINE) {
  report.push("SKIPPED (offline): named-case checks against PokeAPI evolution-chain data");
  report.push(`SKIPPED (offline): sweep of species 1-${NATIONAL_MAX} against PokeAPI evolution-chain data`);
  report.push("SKIPPED (offline): unknown-kind gate against PokeAPI evolution-chain data");
  report.push("SKIPPED (offline): Let's Go Pikachu/Eevee dex gate against PokeAPI evolution-chain data");
  report.push("SKIPPED (offline): PLA sweep (Hisui dex) against PokeAPI evolution-chain data");
  report.push("SKIPPED (offline): BDSP sweep (1-493) against PokeAPI evolution-chain data");
  report.push("SKIPPED (offline): SV sweep (733-id availability set) against PokeAPI evolution-chain data");
  report.push("SKIPPED (offline): Z-A sweep (lumiose-city/hyperspace union) against PokeAPI evolution-chain data");
} else {
  await runNamedCases();
  sweepStats = await runSweep();
  unknownStats = await runUnknownKindGate();
  lgpeStats = await runLetsGoDexGate();
  plaStats = await runPLASweep(HISUI_DEX_IDS);
  bdspStats = await runBDSPSweep(BDSP_NATIONAL_CAP_IDS);
  svStats = await runSVSweep(SV_DEX_IDS);
  svVsSwshDiffs = await runSVvsSwordShieldDiff(SV_DEX_IDS, svStats.byName);
  zaStats = await runZASweep(ZA_DEX_IDS);
}

// M18-3 (item A, Opus review round 2 fix 2): unconditional (both online
// and offline) -- unlike everything else in the if/else above, this
// uses frozen fixtures only, no live PokeAPI fetch, so it runs the same
// way regardless of --offline (only its own internal re-fetch/WARN
// sub-block is online-only).
await runOverlayGenderSplitChecks();

console.log(report.join("\n"));
console.log(
  `\nSweep stats: ${sweepStats.chainsFetched} unique evolution chains checked across species 1-${NATIONAL_MAX}, ${sweepStats.sweepFailures} violation(s).`
);
console.log(`Unknown-kind gate: ${unknownStats.unknownCount} offender(s).`);
console.log(`Let's Go Pikachu/Eevee dex gate: ${lgpeStats.violations} violation(s).`);
console.log(`PLA sweep: ${plaStats.unknownCount} unknown-kind, ${plaStats.unmappedCount} unmapped-location.`);
console.log(
  `BDSP sweep: ${bdspStats.unknownCount} unknown-kind, ${bdspStats.unmappedCount} unmapped-location, ${bdspStats.diffsFromDP.length} diff(s) from Diamond/Pearl (gated; must be 0).`
);
console.log(`SV sweep: ${svStats.unknownCount} unknown-kind, ${svStats.unmappedCount} unmapped-location.`);
console.log(`Z-A sweep: ${zaStats.unknownCount} unknown-kind, ${zaStats.unmappedCount} unmapped-location, ${zaStats.tradeKindHits.length} trade-kind (verified-correct, see Bulbapedia "Trade Evolution" citation).`);

if (svVsSwshDiffs.length > 0) {
  console.log(`\n--- SV vs Sword/Shield: ${svVsSwshDiffs.length} pre-existing (<=905) species whose method differs ---`);
  for (const d of svVsSwshDiffs) {
    console.log(`  #${d.speciesId} ${d.name}: SwSh=${JSON.stringify(d.swsh)}  SV=${JSON.stringify(d.sv)}`);
  }
} else if (!OFFLINE) {
  console.log("\nSV vs Sword/Shield: 0 pre-existing species differ.");
}

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
