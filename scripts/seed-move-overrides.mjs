// Seeds every per-version-group move OVERRIDE file under
// src/data/moves/overrides/<vg>.json (M14-b): legends-arceus and
// lets-go-pikachu-lets-go-eevee. Rosters for the same two version
// groups are seeded by scripts/seed-move-rosters.mjs, which this file's
// legends-arceus half shares its Bulbapedia fetch with (fetchPlaTable).
//
//   - legends-arceus: for every roster move, the STANDARD column values
//     (power/accuracy/pp/type/damageClass) from Bulbapedia's move table,
//     written only where they differ from gen8.json's value for that
//     id. Also freezes the FULL table (all columns, incl. Agile/Strong)
//     as a dated fixture at scripts/fixtures/legends-arceus-moves-<date>.json
//     so verify-moves.mjs can diff the generated override against a
//     frozen capture and catch silent drift if Bulbapedia's page is
//     re-fetched and has changed.
//   - lets-go-pikachu-lets-go-eevee: every Showdown
//     data/mods/gen7letsgo/moves.ts entry that sets an explicit
//     basePower/accuracy/pp value key (4 of 18 total overlay entries),
//     cross-checked against each move's own Bulbapedia page.
//
// Run with: node scripts/seed-move-overrides.mjs [--dry-run]

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOWDOWN_SHA } from "./lib/gen-config.mjs";
import { CACHE_DIR, ensureCacheDir, isDryRun, handleSeedResult, writeOut, fetchTextCached } from "./lib/cache.mjs";
import { fetchPlaTable } from "./seed-move-rosters.mjs";

const DRY_RUN = isDryRun();
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const OVERRIDES_DIR = join(ROOT, "src", "data", "moves", "overrides");
const FIXTURE_DATE = "2026-09-12";
const FIXTURE_PATH = join(ROOT, "scripts", "fixtures", `legends-arceus-moves-${FIXTURE_DATE}.json`);
const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseEntries(text) {
  const entries = new Map();
  const re = /\n\t([A-Za-z0-9]+): \{/g;
  let match;
  while ((match = re.exec(text))) {
    const key = match[1];
    const start = match.index + match[0].length - 1;
    let depth = 0;
    let end = start;
    for (; end < text.length; end++) {
      if (text[end] === "{") depth++;
      else if (text[end] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    entries.set(key, text.slice(start, end + 1));
  }
  return entries;
}

function hasField(body, name) {
  return new RegExp(`\\b${name}\\s*:`).test(body);
}

function field(body, name) {
  const match = new RegExp(`\\b${name}:\\s*([^,\\n}]+)`).exec(body);
  return match ? match[1].trim().replace(/["']/g, "") : undefined;
}

const CATEGORY_TO_DAMAGE_CLASS = { Physical: "physical", Special: "special", Status: "status" };

async function seedLegendsArceusOverrides(gen8ById) {
  const rows = await fetchPlaTable();
  const gen8ByName = new Map([...gen8ById.values()].map((m) => [m.name, m]));

  const mapped = rows.map((row) => {
    const gm = gen8ByName.get(slugify(row.name));
    if (!gm) throw new Error(`Legends: Arceus move "${row.name}" failed to map to gen8.json (should have been caught by seed-move-rosters.mjs)`);
    return { ...row, id: gm.id };
  });

  const overrideMoves = mapped
    .map((row) => {
      const base = gen8ById.get(row.id);
      const type = row.type.toLowerCase();
      const damageClass = CATEGORY_TO_DAMAGE_CLASS[row.category];
      const entry = { id: row.id, name: base.name };
      if (type !== base.type) entry.type = type;
      if (row.powerStd !== base.power) entry.power = row.powerStd;
      if (row.accStdAgile !== base.accuracy) entry.accuracy = row.accStdAgile;
      if (row.pp !== base.pp) entry.pp = row.pp;
      if (damageClass !== base.damageClass) entry.damageClass = damageClass;
      return entry;
    })
    .sort((a, b) => a.id - b.id);

  const fixture = mapped
    .map((row) => ({
      plaIndex: row.idx,
      id: row.id,
      name: gen8ById.get(row.id).name,
      displayName: row.name,
      type: row.type.toLowerCase(),
      category: row.category,
      pp: row.pp,
      powerStandard: row.powerStd,
      powerAgile: row.powerAgile,
      powerStrong: row.powerStrong,
      accuracyStandardAgile: row.accStdAgile,
      accuracyStrong: row.accStrong
    }))
    .sort((a, b) => a.id - b.id);

  return {
    override: {
      file: "legends-arceus.json",
      data: {
        source:
          "Bulbapedia: List of moves in Pokémon Legends: Arceus (MediaWiki API, action=parse, prop=wikitext), Standard " +
          "column values only (Agile/Strong frozen separately in scripts/fixtures/legends-arceus-moves-" +
          FIXTURE_DATE +
          ".json) - https://bulbapedia.bulbagarden.net/wiki/List_of_moves_in_Pok%C3%A9mon_Legends:_Arceus",
        moves: overrideMoves
      }
    },
    fixture: {
      source:
        "Bulbapedia: List of moves in Pokémon Legends: Arceus, full table capture (MediaWiki API action=parse " +
        "prop=wikitext, fetched " +
        FIXTURE_DATE +
        ") - https://bulbapedia.bulbagarden.net/wiki/List_of_moves_in_Pok%C3%A9mon_Legends:_Arceus",
      rowCount: fixture.length,
      moves: fixture
    }
  };
}

async function seedLetsGoOverrides(gen7ById) {
  const gen7ByName = new Map([...gen7ById.values()].map((m) => [m.name, m]));
  const text = await fetchTextCached(`${RAW_BASE}/mods/gen7letsgo/moves.ts`, "showdown-gen7letsgo-moves");
  const entries = parseEntries(text);

  // Showdown-key -> gen7.json name for the 4 known value-changed moves
  // (see this file's header comment and docs/HANDOFF.md for the
  // Bulbapedia cross-check citations recorded in the source string
  // below).
  const KEY_TO_NAME = { absorb: "absorb", megadrain: "mega-drain", solarbeam: "solar-beam", skyattack: "sky-attack" };

  const moves = [];
  for (const [key, body] of entries) {
    const hasBP = hasField(body, "basePower");
    const hasAcc = hasField(body, "accuracy");
    const hasPP = hasField(body, "pp");
    if (!hasBP && !hasAcc && !hasPP) continue;
    const name = KEY_TO_NAME[key];
    if (!name) throw new Error(`gen7letsgo/moves.ts has an unexpected value-bearing entry "${key}" -- update KEY_TO_NAME and re-verify against Bulbapedia`);
    const base = gen7ByName.get(name);
    const entry = { id: base.id, name: base.name };
    if (hasBP) {
      const p = Number(field(body, "basePower"));
      if (p !== base.power) entry.power = p;
    }
    if (hasAcc) {
      const raw = field(body, "accuracy");
      const a = raw === "true" ? null : Number(raw);
      if (a !== base.accuracy) entry.accuracy = a;
    }
    if (hasPP) {
      const pp = Number(field(body, "pp"));
      if (pp !== base.pp) entry.pp = pp;
    }
    moves.push(entry);
  }
  moves.sort((a, b) => a.id - b.id);

  return {
    file: "lets-go-pikachu-lets-go-eevee.json",
    data: {
      source:
        `Pokemon Showdown ${SHOWDOWN_SHA} data/mods/gen7letsgo/moves.ts -- every entry with an explicit ` +
        "basePower/accuracy/pp value key (4 of 18 total gen7letsgo overlay entries; the other 14 only touch " +
        "flags/isNonstandard/etc). Cross-checked against each move's individual Bulbapedia page (Let's Go " +
        "tooltip/prose section): Absorb https://bulbapedia.bulbagarden.net/wiki/Absorb_(move) (mainline 20 " +
        "power/25 PP, Let's Go 40 power/15 PP); Mega Drain " +
        "https://bulbapedia.bulbagarden.net/wiki/Mega_Drain_(move) (mainline 40/15, Let's Go 75/10, 'functionally " +
        "identical to Giga Drain'); Solar Beam https://bulbapedia.bulbagarden.net/wiki/Solar_Beam_(move) " +
        "(mainline 120, Let's Go 200); Sky Attack https://bulbapedia.bulbagarden.net/wiki/Sky_Attack_(move) " +
        "(mainline 140, Let's Go 200). No disagreement found between Showdown and Bulbapedia for these 4 moves. " +
        "Accuracy is unchanged from mainline gen7.json for all four. NOTE: exhaustiveness beyond these 4 " +
        "Showdown-flagged entries was NOT independently established -- a broader per-move Bulbapedia sweep of the " +
        "full 226-move LGPE roster for additional undocumented value changes was not performed (see M14-b report).",
      moves
    }
  };
}

async function main() {
  ensureCacheDir(CACHE_DIR);
  const gen8 = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", "gen8.json"), "utf8"));
  const gen8ById = new Map(gen8.map((m) => [m.id, m]));
  const gen7 = JSON.parse(readFileSync(join(ROOT, "src", "data", "moves", "gen7.json"), "utf8"));
  const gen7ById = new Map(gen7.map((m) => [m.id, m]));

  const pla = await seedLegendsArceusOverrides(gen8ById);
  const lgpe = await seedLetsGoOverrides(gen7ById);

  writeOut(join(OVERRIDES_DIR, pla.override.file), JSON.stringify(pla.override.data), DRY_RUN);
  writeOut(FIXTURE_PATH, JSON.stringify(pla.fixture, null, 2), DRY_RUN);
  writeOut(join(OVERRIDES_DIR, lgpe.file), JSON.stringify(lgpe.data), DRY_RUN);

  console.log(`overrides/${pla.override.file}: ${pla.override.data.moves.length} entries`);
  console.log(`fixtures/legends-arceus-moves-${FIXTURE_DATE}.json: ${pla.fixture.moves.length} rows`);
  console.log(`overrides/${lgpe.file}: ${lgpe.data.moves.length} entries`);
}

main().catch((error) => handleSeedResult(error, DRY_RUN));
