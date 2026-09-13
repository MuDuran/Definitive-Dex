// Seeds the regional Pokédex JSON files (entryNumber, id, name, types)
// used by the dex grid. A regional Pokédex is NOT "species whose region
// of origin is X" — it is the actual list of species catchable in that
// game, which includes returning species from earlier generations (e.g.
// Onix, a Gen 1 species, is Johto Pokédex #62 in Gold/Silver/Crystal).
// So this seeds straight from PokeAPI's /pokedex/{name} endpoint, which
// already encodes the real per-game entry list and entry numbers.
//
// Sprites are NOT stored here anymore — they live in their own per-game
// dataset (see src/lib/sprites.ts, spriteForGame()).
//
// Run with: npm run seed:dex
//
// Sources (verified live against PokeAPI, see docs for T9):
//   kanto (id 2):          151 entries, #1 bulbasaur -> #151 mew
//   original-johto (id 3): 251 entries, #1 chikorita -> #251 celebi
//   hoenn (id 4):          202 entries, #1 treecko   -> #202 deoxys
// Do NOT use "updated-hoenn" (that's the ORAS/Gen 6 Hoenn dex).
//
// Gen IV additions (M9a), cross-checked live against PokeAPI + pokemondb.net
// (docs/DATA-SOURCES.md third source) + Bulbapedia (per-dex "Pokédex" pages):
//   original-sinnoh (id 5):  151 entries, #1 turtwig -> #151 manaphy (D/P)
//   extended-sinnoh (id 6):  210 entries, #1 turtwig -> #210 giratina (Platinum)
//   updated-johto (id 7):    256 entries, #1 chikorita -> #256 celebi (HG/SS)
// (Doc nit fixed M9d: these three were previously mislabeled 7/8/9 --
// PokeAPI ids 8/9 are actually original-unova/updated-unova. Re-verified
// live against `GET /api/v2/pokedex/{5,6,7,8,9}` before writing this.)
//
// Gen V additions (M10 Task a), cross-checked live against PokeAPI +
// pokemondb.net (docs/DATA-SOURCES.md third source) + Bulbapedia:
//   original-unova (id 8): 156 entries, #000 victini -> #155 genesect (B/W)
//   updated-unova (id 9):  301 entries, #000 victini -> #300 genesect (B2/W2)
// Both start at #000, not #001 -- a real, cited numbering fact (see the
// POKEDEXES table below), not an off-by-one bug.
//
// National dex (M9d, national-dex fallback): PokeAPI `/pokedex/national`
// (id 1) has 1025 entries as of this writing; only entries with
// entry_number <= NATIONAL_MAX (gen-config.mjs) are kept, since this
// project's data only covers species up to that ceiling. The national
// dex's entry_number equals the species' national id for every entry
// (asserted below) -- unlike the six regional dexes, where entryNumber is
// a per-game position distinct from the species' national id.

import { mkdirSync, writeFileSync, readFileSync, existsSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GEN_MAX_SPECIES, NATIONAL_MAX } from "./lib/gen-config.mjs";
import { CACHE_DIR, isDryRun, DryRunNetworkNeeded, writeOut, handleSeedResult } from "./lib/cache.mjs";

const DRY_RUN = isDryRun();

// The bound for validating a species' national id while seeding a dex.
// NOT the same as gen-config's NATIONAL_MAX -- that constant is the
// project's national-id ceiling (721 today, but it changes as
// generations land -- see the comment on NATIONAL_MAX in gen-config.mjs
// and its "staged and unflipped" note), not "the range this dataset
// covers". The Gen IV/V per-game dexes seeded below legitimately include
// national ids up to each generation's own species cap (e.g. Manaphy
// #490 closes out original-sinnoh, Genesect #649 closes out
// updated-unova), so this script bounds against the widest known
// species cap instead.
const MAX_SEEDABLE_NATIONAL_ID = Math.max(...Object.values(GEN_MAX_SPECIES));

const BASE = "https://pokeapi.co/api/v2";
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "src", "data", "dex");
const CACHE = CACHE_DIR;

const POOL_SIZE = 8;

// Gen V additions (M10 Task a), cross-checked live against PokeAPI +
// pokemondb.net (docs/DATA-SOURCES.md third source) + Bulbapedia ("List
// of Pokemon by Unova Pokedex number in Pokemon Black and White" /
// "... in Pokemon Black 2 and White 2"):
//   original-unova (id 8):  156 entries, #000 victini -> #155 genesect (B/W)
//   updated-unova (id 9):   301 entries, #000 victini -> #300 genesect (B2/W2)
// Both Unova dexes start at #000 (Victini), not #001 -- confirmed
// identical across PokeAPI's raw `entry_number`, pokemondb's `<small>
// #000</small>` cell, and Bulbapedia's "#000 - #051 Victini - Scolipede"
// subsection heading. This is a real, cited numbering fact, not an
// off-by-one bug -- `entriesStartAtZero` below makes the seeder's
// contiguity check honest about it instead of assuming every dex is
// 1-indexed.
// Gen VI additions (M11-a), cross-checked live against PokeAPI +
// pokemondb.net (docs/DATA-SOURCES.md third source):
//   kalos-central (id 12):  153 entries, #1 chespin  -> #153 volcanion (X/Y)
//   kalos-coastal (id 13):  153 entries, #1 drifloon -> #153 moltres   (X/Y)
//   kalos-mountain (id 14): 151 entries, #1 diglett   -> #151 mewtwo   (X/Y)
//   updated-hoenn (id 15):  211 entries, #1 treecko   -> #211 deoxys   (ORAS)
// All four are 1-indexed (unlike the two Unova dexes above). pokemondb
// renders the three Kalos dexes as three sections on one page
// (pokemondb.net/pokedex/game/x-y, §dex-central-kalos/coastal-kalos/
// mountain-kalos); updated-hoenn is pokemondb.net/pokedex/game/
// omega-ruby-alpha-sapphire, a single-section page (0 dex-h2 markers).
// Gen VII additions (M12 Stage 1), cross-checked live against PokeAPI /
// pokedex/{16,21,26}, PokémonDB's Sun/Moon, Ultra Sun/Ultra Moon, and
// Let's Go Pikachu/Eevee tables, with Bulbapedia as the tiebreaker:
//   original-alola (id 16): 302 entries, #001 rowlet -> #302 marshadow
//   updated-alola (id 21): 403 entries, #001 rowlet -> #403 zeraora
//   letsgo-kanto (id 26):  153 entries, #001 bulbasaur -> #153 melmetal
// All three are 1-indexed. They remain staged JSON only until the Gen VII
// runtime activation milestone.
const POKEDEXES = {
  kanto: { expectedCount: 151, outFile: "kanto.json" },
  "original-johto": { expectedCount: 251, outFile: "original-johto.json" },
  hoenn: { expectedCount: 202, outFile: "hoenn.json" },
  "original-sinnoh": { expectedCount: 151, outFile: "original-sinnoh.json" },
  "extended-sinnoh": { expectedCount: 210, outFile: "extended-sinnoh.json" },
  "updated-johto": { expectedCount: 256, outFile: "updated-johto.json" },
  "original-unova": { expectedCount: 156, outFile: "original-unova.json", entriesStartAtZero: true },
  "updated-unova": { expectedCount: 301, outFile: "updated-unova.json", entriesStartAtZero: true },
  "kalos-central": { expectedCount: 153, outFile: "kalos-central.json" },
  "kalos-coastal": { expectedCount: 153, outFile: "kalos-coastal.json" },
  "kalos-mountain": { expectedCount: 151, outFile: "kalos-mountain.json" },
  "updated-hoenn": { expectedCount: 211, outFile: "updated-hoenn.json" },
  "original-alola": { expectedCount: 302, outFile: "original-alola.json" },
  "updated-alola": { expectedCount: 403, outFile: "updated-alola.json" },
  "letsgo-kanto": { expectedCount: 153, outFile: "letsgo-kanto.json" },
  galar: { expectedCount: 400, outFile: "galar.json" },
  "isle-of-armor": { expectedCount: 211, outFile: "isle-of-armor.json" },
  "crown-tundra": { expectedCount: 210, outFile: "crown-tundra.json" },
  // Legends: Arceus (M14-a), cross-checked live against PokeAPI
  // /pokedex/hisui (id 30) + pokemondb.net/pokedex/game/legends-arceus
  // (docs/DATA-SOURCES.md third source) + Bulbapedia's "List of Pokémon
  // by Hisui Pokédex number": 242 entries, #1 rowlet -> #242 darkrai,
  // one section on pokemondb's page (like every pre-Gen-VI-shaped
  // single-dex game). `types` here are each species' CURRENT default-
  // form types from PokeAPI (Hisuian-form type divergence, e.g. Hisuian
  // Growlithe/Arcanine being Fire/Rock, is a documented M16 gap, not
  // hand-edited here -- see the M14 plan's "Out of scope" section).
  hisui: { expectedCount: 242, outFile: "hisui.json" },
  // Scarlet/Violet (M15-A1), cross-checked live against PokeAPI
  // /pokedex/{31,32,33} (2026-09-12) + pokemondb.net
  // /pokedex/game/scarlet-violet(/teal-mask|/indigo-disk) (single-section
  // pages, docs/DATA-SOURCES.md third source) + Bulbapedia's "List of
  // Pokémon by Paldea/Kitakami/Blueberry Pokédex number":
  //   paldea (id 31):    400 entries, #1 sprigatito -> #400 miraidon
  //   kitakami (id 32):  200 entries, #1 spinarak    -> #200 ogerpon
  //   blueberry (id 33): 243 entries, #1 doduo       -> #243 pecharunt
  // All three are 1-indexed.
  paldea: { expectedCount: 400, outFile: "paldea.json" },
  kitakami: { expectedCount: 200, outFile: "kitakami.json" },
  blueberry: { expectedCount: 243, outFile: "blueberry.json" },
  // Legends: Z-A (M15-B1, staged -- no game registers these yet), cross-
  // checked live (2026-09-12/13) against PokeAPI /pokedex/{34,35} +
  // Bulbapedia's "List of Pokémon by Lumiose Pokédex number" / "...by
  // Hyperspace Pokédex number" + pokemondb.net/pokedex/game/legends-z-a
  // (/mega-dimension for Hyperspace) -- all three agree on order and
  // species for every entry (see scripts/verify-dex.mjs). Correction to
  // the M15-B0 spike note: pokemondb DOES have Z-A pages; the slug is
  // "legends-z-a" (hyphenated), not "legends-za" (which 404s).
  //   lumiose-city (id 34): 232 entries, #1 chikorita   -> #232 mewtwo
  //   hyperspace   (id 35): 132 entries, #1 mankey      -> #132 zeraora
  // Both are 1-indexed. The two dexes share NO species (0 overlap); per
  // Bulbapedia's "Pokémon Legends: Z-A" §Connectivity, only species in
  // one of these two dexes can be transferred into the game (a closed
  // dex-union, like Legends: Arceus) -- see verify-availability.mjs.
  "lumiose-city": { expectedCount: 232, outFile: "lumiose-city.json" },
  hyperspace: { expectedCount: 132, outFile: "hyperspace.json" }
};

mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE, { recursive: true });

// Old johto.json used the "species whose region of origin is johto"
// model. It's replaced by original-johto.json; remove the stale file.
const staleJohto = join(OUT, "johto.json");
if (existsSync(staleJohto)) {
  if (DRY_RUN) {
    console.log(`[dry-run] would remove stale ${staleJohto}`);
  } else {
    unlinkSync(staleJohto);
    console.log("Removed stale src/data/dex/johto.json (replaced by original-johto.json).");
  }
}

try {

function speciesIdFromUrl(url) {
  const match = url.match(/\/pokemon-species\/(\d+)\/?$/);
  if (!match) {
    throw new Error(`Could not parse species id from url: ${url}`);
  }
  return Number(match[1]);
}

// Reuse a previously cached /pokemon/{id} response if present. Two
// naming schemes are checked: this script's own "pokemon-{id}.json",
// and the plain "{id}.json" scheme already populated in the shared
// scratch cache by other seeding work.
async function fetchPokemon(id) {
  const ownCachePath = join(CACHE, `pokemon-${id}.json`);
  if (existsSync(ownCachePath)) {
    return JSON.parse(readFileSync(ownCachePath, "utf8"));
  }
  const sharedCachePath = join(CACHE, `${id}.json`);
  if (existsSync(sharedCachePath)) {
    return JSON.parse(readFileSync(sharedCachePath, "utf8"));
  }
  if (DRY_RUN) {
    throw new DryRunNetworkNeeded(`${BASE}/pokemon/${id}`);
  }
  const res = await fetch(`${BASE}/pokemon/${id}`);
  if (!res.ok) {
    throw new Error(`pokemon/${id} -> HTTP ${res.status}`);
  }
  const data = await res.json();
  writeFileSync(ownCachePath, JSON.stringify(data));
  return data;
}

// Fetches a /pokedex/{name} list endpoint, cache-backed (keyed
// `pokedex-{name}`) same as fetchPokemon above -- so a warm cache lets
// --dry-run run this seeder's whole body instead of aborting at the
// first statement.
async function fetchPokedex(name) {
  const cachePath = join(CACHE, `pokedex-${name}.json`);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  if (DRY_RUN) {
    throw new DryRunNetworkNeeded(`${BASE}/pokedex/${name}`);
  }
  const res = await fetch(`${BASE}/pokedex/${name}`);
  if (!res.ok) {
    throw new Error(`pokedex/${name} -> HTTP ${res.status}`);
  }
  const data = await res.json();
  writeFileSync(cachePath, JSON.stringify(data));
  return data;
}

for (const [pokedexName, { expectedCount, outFile, entriesStartAtZero }] of Object.entries(POKEDEXES)) {
  const dex = await fetchPokedex(pokedexName);
  const rawEntries = dex.pokemon_entries;

  if (rawEntries.length !== expectedCount) {
    throw new Error(
      `${pokedexName}: expected ${expectedCount} entries, PokeAPI returned ${rawEntries.length}`
    );
  }

  const parsed = rawEntries.map((e) => {
    const id = speciesIdFromUrl(e.pokemon_species.url);
    if (id > MAX_SEEDABLE_NATIONAL_ID) {
      throw new Error(
        `${pokedexName}: species "${e.pokemon_species.name}" has national id ${id} > ${MAX_SEEDABLE_NATIONAL_ID}`
      );
    }
    return {
      entryNumber: e.entry_number,
      id,
      name: e.pokemon_species.name
    };
  });

  const out = [];
  for (let i = 0; i < parsed.length; i += POOL_SIZE) {
    const chunk = parsed.slice(i, i + POOL_SIZE);
    const results = await Promise.all(
      chunk.map(async (entry) => {
        const p = await fetchPokemon(entry.id);
        return {
          entryNumber: entry.entryNumber,
          id: entry.id,
          name: entry.name,
          types: p.types.map((t) => t.type.name)
        };
      })
    );
    out.push(...results);
    process.stdout.write(
      `  ${pokedexName}: ${Math.min(i + POOL_SIZE, parsed.length)}/${parsed.length}\r`
    );
  }

  out.sort((a, b) => a.entryNumber - b.entryNumber);

  // Sanity: entryNumber must be contiguous with no gaps/dupes. Every dex
  // except the two Unova ones is 1-indexed (1..N); original-unova and
  // updated-unova are genuinely 0-indexed (#000 Victini leads both --
  // see the POKEDEXES comment above), so the expected value shifts by
  // one accordingly.
  const expectedFirst = entriesStartAtZero ? 0 : 1;
  for (let i = 0; i < out.length; i++) {
    const expected = i + expectedFirst;
    if (out[i].entryNumber !== expected) {
      throw new Error(
        `${pokedexName}: entryNumber gap/dupe at index ${i} (got ${out[i].entryNumber}, expected ${expected})`
      );
    }
  }

  writeOut(join(OUT, outFile), JSON.stringify(out), DRY_RUN);
  console.log(`${pokedexName}: ${out.length} entries -> src/data/dex/${outFile}`);
}

// ---------------------------------------------------------------------
// National dex (M9d): the fallback dataset used to render a detail page
// for species that have data but aren't part of ANY of the six regional
// dexes above (Heatran, Regigigas, Cresselia, Phione, Darkrai, Shaymin,
// Arceus -- Bulbapedia: excluded from the Sinnoh dex even in Platinum).
// Unlike the six regional dexes, entryNumber here is not a per-game
// position -- PokeAPI's national dex entry_number equals the species'
// national id for every entry, asserted below rather than assumed.
{
  const dex = await fetchPokedex("national");
  const kept = dex.pokemon_entries.filter((e) => e.entry_number <= NATIONAL_MAX);

  if (kept.length !== NATIONAL_MAX) {
    throw new Error(`national: expected ${NATIONAL_MAX} entries <= NATIONAL_MAX, got ${kept.length}`);
  }

  const parsed = kept.map((e) => {
    const id = speciesIdFromUrl(e.pokemon_species.url);
    if (id !== e.entry_number) {
      throw new Error(
        `national: entry_number ${e.entry_number} != species id ${id} for "${e.pokemon_species.name}"`
      );
    }
    return { entryNumber: e.entry_number, id, name: e.pokemon_species.name };
  });

  const out = [];
  for (let i = 0; i < parsed.length; i += POOL_SIZE) {
    const chunk = parsed.slice(i, i + POOL_SIZE);
    const results = await Promise.all(
      chunk.map(async (entry) => {
        const p = await fetchPokemon(entry.id);
        return {
          entryNumber: entry.entryNumber,
          id: entry.id,
          name: entry.name,
          types: p.types.map((t) => t.type.name)
        };
      })
    );
    out.push(...results);
    process.stdout.write(`  national: ${Math.min(i + POOL_SIZE, parsed.length)}/${parsed.length}\r`);
  }

  out.sort((a, b) => a.id - b.id);

  for (let i = 0; i < out.length; i++) {
    if (out[i].id !== i + 1) {
      throw new Error(`national: id gap/dupe at index ${i} (got ${out[i].id}, expected ${i + 1})`);
    }
  }

  writeOut(join(OUT, "national.json"), JSON.stringify(out), DRY_RUN);
  console.log(`national: ${out.length} entries -> src/data/dex/national.json`);
}

console.log("Seed complete.");

} catch (err) {
  handleSeedResult(err, DRY_RUN);
}
