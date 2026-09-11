// QA gate: validates src/lib/evolution.ts's filterChainForGen() against live
// PokeAPI data for Gens I-VIII.
//
// Run with: node scripts/verify-evolution.mjs
//   (or, when this Node build doesn't strip TypeScript types by default,
//   this script re-execs itself with --experimental-strip-types
//   automatically -- no manual flag needed either way.)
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
  "the-crown-tundra": { gen: 8, region: "galar" }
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

function evolutionIdsForVersionGroup(versionGroupName) {
  return SWORD_SHIELD_EVOLUTION_VGS.has(versionGroupName)
    ? SWORD_SHIELD_EVOLUTION_IDS
    : undefined;
}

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

  // Phione (489) -> Manaphy (490): retain the source link even though
  // PokeAPI supplies no evolution detail. This documented exception must not
  // disappear when empty details are normalized by the resolver.
  {
    const { chain } = await getChainForSpeciesId(489);
    const gen4 = filterChainForGen(chain, 4, GEN_DEFAULT_VG[4]);
    const manaphy = findStage(gen4, 490);
    check(
      "Phione -> Manaphy retains the empty-detail unknown stage",
      !!manaphy && manaphy.method?.kind === "unknown" && manaphy.alternatives == null,
      JSON.stringify(manaphy)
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
    check(
      "Galarian Farfetch'd: Sword evolves into Sirfetch'd after three critical hits",
      sirfetchd?.method?.kind === "criticalHits" && sirfetchd.method.hits === 3,
      JSON.stringify(sirfetchd)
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
    check(
      "Galarian Yamask: Sword exposes the 49-damage Dusty Bowl requirement",
      runerigus?.method?.kind === "damageTaken" &&
        runerigus.method.damage === 49 &&
        runerigus.method.location === "dusty-bowl",
      JSON.stringify(runerigus)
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
// KNOWN EXCEPTION -- species 490 (Manaphy): PokeAPI groups Phione (489) and
// Manaphy (490) into one evolution_chain, but Manaphy's evolution_details is
// a genuinely EMPTY array -- no trigger, no version_group, nothing to model.
// This isn't an unmodelled *kind*; it's PokeAPI declining to describe a
// mechanism at all, because there isn't a real "Phione evolves into Manaphy"
// relationship in the games (Manaphy's egg + an egg move produces Phione,
// which isn't an evolution). Neither species has a detail route in this app
// yet (see docs/HANDOFF.md's "seven species with data but no route" open
// decision), so this doesn't reach the UI today. Flagged here rather than
// silently special-cased so it stays visible if that changes.
const UNKNOWN_KIND_EXCEPTIONS = new Set([490]);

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

// --- run ---

let sweepStats = { chainsFetched: 0, sweepFailures: 0, oddities: [] };
let unknownStats = { unknownCount: 0, offenders: [] };
let lgpeStats = { violations: 0, offenders: [] };
if (OFFLINE) {
  report.push("SKIPPED (offline): named-case checks against PokeAPI evolution-chain data");
  report.push(`SKIPPED (offline): sweep of species 1-${NATIONAL_MAX} against PokeAPI evolution-chain data`);
  report.push("SKIPPED (offline): unknown-kind gate against PokeAPI evolution-chain data");
  report.push("SKIPPED (offline): Let's Go Pikachu/Eevee dex gate against PokeAPI evolution-chain data");
} else {
  await runNamedCases();
  sweepStats = await runSweep();
  unknownStats = await runUnknownKindGate();
  lgpeStats = await runLetsGoDexGate();
}

console.log(report.join("\n"));
console.log(
  `\nSweep stats: ${sweepStats.chainsFetched} unique evolution chains checked across species 1-${NATIONAL_MAX}, ${sweepStats.sweepFailures} violation(s).`
);
console.log(`Unknown-kind gate: ${unknownStats.unknownCount} offender(s).`);
console.log(`Let's Go Pikachu/Eevee dex gate: ${lgpeStats.violations} violation(s).`);

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
if (OFFLINE && checksRun === 0) {
  console.log("OFFLINE: no local checks for this gate — nothing verified");
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
