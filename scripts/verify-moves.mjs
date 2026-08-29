// Independent cross-check of src/data/moves/gen{1,2,3}.json (seeded by
// scripts/seed-moves.mjs from PokeAPI) against Pokemon Showdown's data
// files (source #2), pinned to a specific commit so this is
// reproducible.
//
// Mirrors the overlay-chain approach used by scripts/seed-gen-data.mjs:
// Showdown's data/moves.ts holds CURRENT move data; each
// data/mods/genN/moves.ts holds only the fields that changed going
// from generation N+1 down to generation N, via `inherit: true` plus
// overridden top-level keys. We walk current -> gen8 -> gen7 -> ... ->
// gen1, snapshotting the resolved map after applying the gen3, gen2,
// and gen1 overlays. Never eval/import the fetched TS -- everything is
// extracted via regex/brace matching.
//
// Run with: node scripts/verify-moves.mjs

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOWDOWN_SHA, SHOWDOWN_CHAIN, GEN_MAX_MOVE_ID } from "./lib/gen-config.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MOVES_DIR = join(__dirname, "..", "src", "data", "moves");

const RAW_BASE = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_SHA}/data`;

const CHAIN = SHOWDOWN_CHAIN;

// Disputes adjudicated (via Bulbapedia, see docs/DATA-SOURCES.md) in
// favor of OUR seeded data -- Showdown's data-file value is itself a
// representation artifact, not a real historical fact. Any remaining
// dispute NOT in this list must be fixed via
// src/data/history/move-overrides.json instead (that file adjudicates
// disputes the other way, in favor of Showdown/PokeAPI's corrected
// value). Every entry here must cite its reason inline.
const ADJUDICATED_SKIP = [
  {
    name: "bide",
    field: "type",
    gens: [1],
    reason:
      "Bulbapedia: Bide is Normal-type in every generation (no historical tooltip on the type field). Showdown's gen1 mod stores '???' as an internal no-STAB engine quirk for Gen I Bide, not a real historical type value."
  },
  {
    name: "curse",
    field: "type",
    gens: [2, 3],
    reason:
      "Both sides agree Curse was typeless in Gens II-III (Bulbapedia's own game-data rows show '???' for these generations). We store the display string 'unknown', Showdown's data file stores '???' -- same fact, different label, not a real disagreement. The UI's type-badge mapping needs an 'unknown' entry to render this correctly (component change, out of scope here -- flagged in docs/DATA-SOURCES.md)."
  },
  {
    name: "nature-power",
    field: "accuracy",
    gens: [3],
    reason:
      "Bulbapedia infobox: Nature Power's accuracy is '—' in every generation (it calls another move and inherits that move's accuracy at resolution time, it has no accuracy stat of its own). Showdown's gen3 mod value of 95 does not correspond to any documented in-game data."
  },
  {
    name: "hidden-power",
    field: "power",
    gens: [2, 3],
    reason:
      "Bulbapedia infobox: Hidden Power's base power (31-70) was computed per-Pokemon from its IVs in Gens II-V -- there is no single correct number. move-overrides.json intentionally sets this to null (no fixed base power) rather than PokeAPI's misleading sentinel of 1 or Showdown's hardcoded 70 (a damage-calc engine convenience default, not real per-generation game data)."
  }
];

async function fetchText(url) {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`fetch ${url} -> HTTP ${res.status}`);
  return res.text();
}

// Extracts top-level `key: { ... },` move blocks via brace matching.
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

function extractNum(body) {
  const m = /\bnum:\s*(-?\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}

function extractBasePower(body) {
  const m = /\bbasePower:\s*(-?\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}

function extractAccuracy(body) {
  const m = /\baccuracy:\s*(true|\d+)/.exec(body);
  if (!m) return undefined;
  return m[1] === "true" ? "always" : Number(m[1]);
}

function extractPP(body) {
  const m = /\bpp:\s*(\d+)/.exec(body);
  return m ? Number(m[1]) : undefined;
}

function extractType(body) {
  const m = /\btype:\s*"([^"]+)"/.exec(body);
  return m ? m[1].toLowerCase() : undefined;
}

function extractCategory(body) {
  const m = /\bcategory:\s*"([^"]+)"/.exec(body);
  return m ? m[1].toLowerCase() : undefined;
}

function extractFields(body) {
  return {
    basePower: extractBasePower(body),
    accuracy: extractAccuracy(body),
    pp: extractPP(body),
    type: extractType(body),
    category: extractCategory(body)
  };
}

// Normalizes a Showdown value to our representation: basePower 0 (status
// moves) AND basePower 1 (Showdown's internal sentinel for moves with a
// custom damage formula -- Sonic Boom, Dragon Rage, Night Shade, Seismic
// Toss, Counter, Psywave, Super Fang, etc. -- confirmed by inspecting
// their mod entries, none of which carry a damageCallback-overriding
// basePower other than 1) both map to null, same as PokeAPI's power
// field (which is null for every one of these moves, no real move has
// a genuine base power of 0 or 1). Accuracy "always" (Showdown `true`)
// maps to null, same as PokeAPI's always-hit convention.
function toOurPower(basePower) {
  if (basePower === undefined) return undefined;
  return basePower === 0 || basePower === 1 ? null : basePower;
}
function toOurAccuracy(accuracy) {
  if (accuracy === undefined) return undefined;
  return accuracy === "always" ? null : accuracy;
}

const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

async function main() {
  console.log(`Pinned Pokemon Showdown commit: ${SHOWDOWN_SHA}`);

  const report = [];
  const failures = [];
  const disputes = [];
  const adjudicatedNotes = [];
  let unchangedPass = 0;
  let changedChecked = 0;
  let categoryGapCount = 0;

  if (OFFLINE) {
    console.log("SKIPPED (offline): fetching Pokemon Showdown data/moves.ts + mods/*/moves.ts");
    report.push("SKIPPED (offline): per-move cross-check against Pokemon Showdown data (gens 1-3)");
  } else {
    console.log("Fetching current (latest-gen) moves.ts ...");
    const currentText = await fetchText(`${RAW_BASE}/moves.ts`);
    if (!currentText) throw new Error("failed to fetch data/moves.ts");
    const currentEntries = parseEntries(currentText);

    const modTexts = {};
    for (const gen of CHAIN) {
      console.log(`Fetching mods/${gen}/moves.ts ...`);
      modTexts[gen] = await fetchText(`${RAW_BASE}/mods/${gen}/moves.ts`);
      if (modTexts[gen] === null) console.log(`  (no moves.ts for ${gen} in this checkout -- skipping)`);
    }

    const resolved = new Map(); // num -> { basePower, accuracy, pp, type, category }
    const keyToNum = new Map();

    for (const [key, body] of currentEntries) {
      const num = extractNum(body);
      if (num === undefined || num < 1) continue;
      keyToNum.set(key, num);
      if (!resolved.has(num)) resolved.set(num, extractFields(body));
    }

    function applyMod(genName) {
      const text = modTexts[genName];
      if (!text) return;
      const entries = parseEntries(text);
      for (const [key, body] of entries) {
        const num = keyToNum.get(key);
        if (num === undefined) continue;
        const current = resolved.get(num) ?? {};
        const fields = extractFields(body);
        resolved.set(num, {
          basePower: fields.basePower ?? current.basePower,
          accuracy: fields.accuracy ?? current.accuracy,
          pp: fields.pp ?? current.pp,
          type: fields.type ?? current.type,
          category: fields.category ?? current.category
        });
      }
    }

    function cloneSnapshot() {
      const copy = new Map();
      for (const [num, v] of resolved) copy.set(num, { ...v });
      return copy;
    }

    const snapshots = {};
    for (const genName of CHAIN) {
      applyMod(genName);
      if (genName === "gen3") snapshots[3] = cloneSnapshot();
      if (genName === "gen2") snapshots[2] = cloneSnapshot();
      if (genName === "gen1") snapshots[1] = cloneSnapshot();
    }

    for (const g of [1, 2, 3]) {
      const ours = JSON.parse(readFileSync(join(MOVES_DIR, `gen${g}.json`), "utf8"));
      const oursById = new Map(ours.map((m) => [m.id, m]));
      if (ours.length !== GEN_MAX_MOVE_ID[g]) {
        failures.push(`gen${g}.json has ${ours.length} entries, expected ${GEN_MAX_MOVE_ID[g]}`);
      }

      for (let id = 1; id <= GEN_MAX_MOVE_ID[g]; id++) {
        const ourMove = oursById.get(id);
        const sd = snapshots[g].get(id);
        if (!ourMove) {
          failures.push(`gen${g}: our data missing move id ${id}`);
          continue;
        }
        if (!sd) {
          // No Showdown move with this num -- can't cross-check, skip.
          continue;
        }

        const sdPower = toOurPower(sd.basePower);
        const sdAccuracy = toOurAccuracy(sd.accuracy);
        const sdType = sd.type;
        const sdPP = sd.pp;
        const sdCategory = sd.category;

        const rawDiffs = [];
        if (sdType !== undefined && sdType !== ourMove.type) {
          rawDiffs.push({ field: "type", text: `type ours=${ourMove.type} showdown=${sdType}` });
        }
        if (sdPower !== undefined && sdPower !== ourMove.power) {
          rawDiffs.push({ field: "power", text: `power ours=${ourMove.power} showdown=${sdPower}` });
        }
        if (sdAccuracy !== undefined && sdAccuracy !== ourMove.accuracy) {
          rawDiffs.push({ field: "accuracy", text: `accuracy ours=${ourMove.accuracy} showdown=${sdAccuracy}` });
        }
        if (sdPP !== undefined && sdPP !== ourMove.pp) {
          rawDiffs.push({ field: "pp", text: `pp ours=${ourMove.pp} showdown=${sdPP}` });
        }

        // ADJUDICATED: some disputes are settled in favor of OUR data --
        // Showdown's cross-check value is itself the artifact (a data-file
        // representation quirk, not a real historical fact). These are
        // skipped from failure and printed as a NOTE instead. See
        // docs/DATA-SOURCES.md, "Adjudicated move-data disputes".
        const diffs = [];
        for (const d of rawDiffs) {
          const adjudication = ADJUDICATED_SKIP.find(
            (a) => a.name === ourMove.name && a.field === d.field && a.gens.includes(g)
          );
          if (adjudication) {
            adjudicatedNotes.push(`  NOTE gen${g} ${ourMove.name.padEnd(16)} ${d.text} -- ${adjudication.reason}`);
          } else {
            diffs.push(d.text);
          }
        }
        // NOTE: category is intentionally NOT cross-checked against
        // Showdown's `category` field. Investigation (see script header
        // comment) showed Showdown's data/moves.ts + mods/genN/moves.ts
        // never override `category` for the type-driven gen1-3 physical/
        // special split (e.g. fire-punch, gust, razor-leaf, bite, ...);
        // the field always holds the CURRENT (post-gen4, move-based)
        // category. Showdown's battle engine applies the real gen1-3
        // type-derived split in code elsewhere, not in this data file.
        // Comparing our damageClass to this field produces ~130 false
        // "disagreements" that are a representation gap in the source,
        // not real data disputes -- so damageClass is validated by
        // construction (it's mechanically derived from the resolved
        // type via the same rule as src/lib/gen-mechanics.ts) instead.
        if (sdCategory !== undefined && sdCategory !== ourMove.damageClass) {
          categoryGapCount++;
        }

        // Is this move historically different from its current (gen-latest)
        // values, by our own data? Used only for the aggregate summary.
        const currentEntryBody = [...currentEntries.entries()].find(([k]) => keyToNum.get(k) === id);
        let historicallyChanged = false;
        if (currentEntryBody) {
          const cur = extractFields(currentEntryBody[1]);
          const curPower = toOurPower(cur.basePower);
          const curAccuracy = toOurAccuracy(cur.accuracy);
          historicallyChanged =
            cur.type !== ourMove.type ||
            curPower !== ourMove.power ||
            curAccuracy !== ourMove.accuracy ||
            cur.pp !== ourMove.pp ||
            cur.category !== ourMove.damageClass;
        }

        if (diffs.length > 0) {
          const line = `FAIL gen${g} ${ourMove.name.padEnd(16)} ${diffs.join(", ")}`;
          report.push(line);
          failures.push(line);
          disputes.push({ gen: g, name: ourMove.name, diffs });
        } else if (historicallyChanged) {
          changedChecked++;
        } else {
          unchangedPass++;
        }
      }
    }
  }

  // Known hard assertions (verified against seeded data before writing
  // these -- see report).
  const hard = [
    { gen: 1, name: "blizzard", field: "accuracy", expect: 90 },
    { gen: 2, name: "blizzard", field: "accuracy", expect: 70 },
    { gen: 1, name: "wing-attack", field: "power", expect: 35 },
    { gen: 2, name: "wing-attack", field: "power", expect: 60 },
    { gen: 1, name: "bite", field: "type", expect: "normal" },
    { gen: 1, name: "karate-chop", field: "type", expect: "normal" },
    { gen: 2, name: "karate-chop", field: "type", expect: "fighting" },
    { gen: 1, name: "charm", field: "type", expect: undefined }, // doesn't exist yet
    { gen: 2, name: "charm", field: "type", expect: "normal" },
    { gen: 3, name: "charm", field: "type", expect: "normal" },
    { gen: 1, name: "thunder", field: "accuracy", expect: 70 },
    { gen: 1, name: "rock-throw", field: "accuracy", expect: 65 },
    { gen: 2, name: "rock-throw", field: "accuracy", expect: 90 },
    { gen: 1, name: "dig", field: "power", expect: 100 },
    { gen: 2, name: "dig", field: "power", expect: 60 },
    { gen: 3, name: "dig", field: "power", expect: 60 },

    // ADJUDICATED (Bulbapedia-settled via move-overrides.json -- see
    // docs/DATA-SOURCES.md "Adjudicated move-data disputes"). These
    // pin down the override values explicitly so a regression in
    // move-overrides.json or its application fails loudly here instead
    // of only surfacing as a generic Showdown cross-check diff.
    { gen: 1, name: "rest", field: "pp", expect: 10 },
    { gen: 3, name: "rest", field: "pp", expect: 10 },
    { gen: 1, name: "soft-boiled", field: "pp", expect: 10 },
    { gen: 2, name: "milk-drink", field: "pp", expect: 10 },
    { gen: 3, name: "slack-off", field: "pp", expect: 10 },
    { gen: 1, name: "struggle", field: "pp", expect: 10 },
    { gen: 2, name: "struggle", field: "pp", expect: 1 },
    { gen: 1, name: "struggle", field: "accuracy", expect: 100 },
    { gen: 1, name: "mimic", field: "accuracy", expect: 100 },
    { gen: 3, name: "mimic", field: "accuracy", expect: null },
    { gen: 2, name: "bide", field: "accuracy", expect: 100 },
    { gen: 2, name: "mind-reader", field: "pp", expect: 5 },
    { gen: 2, name: "mind-reader", field: "accuracy", expect: 100 },
    { gen: 2, name: "nightmare", field: "accuracy", expect: null },
    { gen: 2, name: "foresight", field: "accuracy", expect: 100 },
    { gen: 2, name: "lock-on", field: "accuracy", expect: 100 },
    { gen: 2, name: "pain-split", field: "accuracy", expect: 100 },
    { gen: 3, name: "pain-split", field: "accuracy", expect: null },
    { gen: 3, name: "odor-sleuth", field: "accuracy", expect: 100 },
    { gen: 3, name: "memento", field: "accuracy", expect: null },
    { gen: 3, name: "luster-purge", field: "power", expect: 70 },
    { gen: 3, name: "mist-ball", field: "power", expect: 70 },
    { gen: 2, name: "hidden-power", field: "power", expect: null },
    { gen: 3, name: "hidden-power", field: "power", expect: null },
    { gen: 1, name: "bide", field: "type", expect: "normal" },
    { gen: 2, name: "curse", field: "type", expect: "unknown" },
    { gen: 3, name: "curse", field: "type", expect: "unknown" },
    { gen: 3, name: "nature-power", field: "accuracy", expect: null }
  ];

  console.log("\nHard assertions:");
  let hardFail = 0;
  for (const h of hard) {
    const list = JSON.parse(readFileSync(join(MOVES_DIR, `gen${h.gen}.json`), "utf8"));
    const move = list.find((m) => m.name === h.name);
    const actual = move ? move[h.field] : undefined;
    const ok = actual === h.expect;
    console.log(
      `  ${ok ? "PASS" : "FAIL"} gen${h.gen} ${h.name}.${h.field} = ${actual} (expected ${h.expect})`
    );
    if (!ok) hardFail++;
  }

  console.log("\nPer-move disagreements:");
  if (report.length === 0) {
    console.log("  (none)");
  } else {
    console.log(report.join("\n"));
  }

  console.log("\nAdjudicated (Bulbapedia-settled, in favor of our data -- see docs/DATA-SOURCES.md):");
  if (adjudicatedNotes.length === 0) {
    console.log("  (none)");
  } else {
    console.log(adjudicatedNotes.join("\n"));
  }

  console.log("\nSummary:");
  console.log(`  moves with a historical difference from current, matching Showdown: ${changedChecked}`);
  console.log(`  moves unchanged from current, matching Showdown: ${unchangedPass}`);
  console.log(`  disagreements (genuine disputes): ${disputes.length}`);
  console.log(`  adjudicated (Showdown-side artifacts, skipped as PASS): ${adjudicatedNotes.length}`);
  console.log(
    `  category not cross-checked (Showdown data-file representation gap, see script header): ${categoryGapCount} moves`
  );
  console.log(`  hard-assertion failures: ${hardFail}`);

  const perMoveChecksRun = unchangedPass + changedChecked + disputes.length;
  const checksRun = hard.length + perMoveChecksRun;
  const skippedCount = report.filter((l) => l.startsWith("SKIPPED")).length;
  console.log(`\n${checksRun} checks run, ${skippedCount} skipped (offline)`);
  if (OFFLINE && checksRun === 0) {
    console.log("OFFLINE: no local checks for this gate — nothing verified");
  }

  const totalFailures = failures.length + hardFail;
  if (totalFailures === 0) {
    console.log("\nALL CHECKS PASSED");
    process.exit(0);
  } else {
    console.log(`\n${totalFailures} CHECK(S) FAILED`);
    if (disputes.length > 0) {
      console.log("\nGenuine source disputes needing Bulbapedia adjudication:");
      for (const d of disputes) {
        console.log(`  gen${d.gen} ${d.name}: ${d.diffs.join(", ")}`);
      }
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
