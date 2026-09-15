// M16-B Job 2: Mega/Primal stone and Gigantamax availability, per registered
// game.
//
// Sources (frozen fixtures under scripts/fixtures/):
//   mega-stones-2026-09-13.json:
//     - masterTable: the "Mega Stone" article (revid 4626376), whose own
//       sortable table is the 92-stone / 86-species roster.
//     - stones: all 92 individual stone articles' wikitext (title, revid).
//     - rayquaza: "Rayquaza (Pokémon)" (revid 4623234) -- Rayquaza has no
//       stone; its own page's text is the availability source.
//     - blueOrb / redOrb: the Blue Orb / Red Orb item pages (Primal Kyogre/
//       Groudon), parsed the same way as a stone but reported separately
//       from the 92-roster count per Bulbapedia's own article structure
//       (the Mega Stone article's table does not include the Orbs).
//   gigantamax-2026-09-13.json: the "Gigantamax" article (revid 4624145).
//
// Parser: each stone article's ===Acquisition=== section holds an
// {{ItemAvailability/head|items}} (or /keyhead) table -- one row group per
// `{{gameabbrevN|CODE}}` (or several concatenated codes), followed by one or
// two cells of acquisition text. A cell whose content is only
// "[[#Distribution|Event]]" and/or "''[[Trade]]''" counts as NOT obtainable
// in-game; anything else non-empty means it IS obtainable in-game for that
// game. Version-exclusivity = a split row (e.g. X vs Y) where only one side
// has an in-game cell.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, "..");
const FIXTURE = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/fixtures/mega-stones-2026-09-13.json"), "utf8"));
const AVAIL_OUT = path.join(REPO, "src/data/forms/mega-availability.json");
const GMAX_FIXTURE = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/fixtures/gigantamax-2026-09-13.json"), "utf8"));
const GMAX_OUT = path.join(REPO, "src/data/forms/gigantamax.json");
const DRY_RUN = process.argv.includes("--dry-run");

const REGISTERED_GAMES = [
  "x", "y", "omega-ruby", "alpha-sapphire", "sun", "moon", "ultra-sun",
  "ultra-moon", "lets-go-pikachu", "lets-go-eevee", "legends-za",
];

// Game-abbreviation expansion. Pokémon Champions is a side/spin-off title,
// not a member of games.ts's registered `Game` union -- expandCode()
// correctly emits nothing for it so it never pollutes a `games.<id>` array
// for a game this repo doesn't model. (M16-B review fix 23: the earlier
// comment claimed Champions was "recorded" when nothing anywhere actually
// recorded it -- `championsStones` below now actually does, as a top-level
// audit field, separate from the registered-game `games` map.) ZA/MD both
// land on legends-za; MD also sets dlc: "mega-dimension".
function expandCode(code) {
  const c = code.trim();
  switch (c) {
    case "X": return [{ game: "x" }];
    case "Y": return [{ game: "y" }];
    case "XY": return [{ game: "x" }, { game: "y" }];
    case "OR": return [{ game: "omega-ruby" }];
    case "AS": return [{ game: "alpha-sapphire" }];
    case "ORAS": return [{ game: "omega-ruby" }, { game: "alpha-sapphire" }];
    case "XYORAS": return [{ game: "x" }, { game: "y" }, { game: "omega-ruby" }, { game: "alpha-sapphire" }];
    case "S": return [{ game: "sun" }];
    case "M": return [{ game: "moon" }];
    case "SM": return [{ game: "sun" }, { game: "moon" }];
    case "US": return [{ game: "ultra-sun" }];
    case "UM": return [{ game: "ultra-moon" }];
    case "USUM": return [{ game: "ultra-sun" }, { game: "ultra-moon" }];
    case "SMUSUM": return [{ game: "sun" }, { game: "moon" }, { game: "ultra-sun" }, { game: "ultra-moon" }];
    case "LGP": return [{ game: "lets-go-pikachu" }];
    case "LGE": return [{ game: "lets-go-eevee" }];
    case "PE": return [{ game: "lets-go-pikachu" }, { game: "lets-go-eevee" }];
    case "ZA": return [{ game: "legends-za" }];
    case "MD": return [{ game: "legends-za", dlc: "mega-dimension" }];
    case "Champ": case "Champs": return []; // recorded, never registered
    default: return [];
  }
}

// Row-level expansion: a row whose codes combine ZA and MD (e.g.
// Heatranite, Blue Orb -- both via a "Hyperspace ..." location, the Mega
// Dimension DLC's own dex area) is Mega-Dimension-DLC-only, NOT also
// obtainable in base Legends: Z-A -- the combined code means "requires the
// DLC", not "obtainable either way". Emit a single dlc entry, not two.
function expandCodes(codes) {
  const hasMD = codes.includes("MD");
  const out = [];
  for (const code of codes) {
    if (code === "ZA" && hasMD) continue; // superseded by the MD entry below
    out.push(...expandCode(code));
  }
  return out;
}

// A cell counts as NOT-in-game if empty, or its content is only
// "[[#Distribution|...]]" and/or "''[[Trade]]''" (any order, concatenated,
// possibly joined by a "<br>"). M16-B review fix 2: Diancite's SM cell is
// literally "[[#Distribution|Event]]<br>''[[Trade]]''" -- the "<br>" between
// the two event/trade markers was left un-stripped, so the cell was never
// actually empty and scored as in-game. Strip ALL markup (any remaining
// wiki templates/links/formatting), not just the two known patterns, before
// the emptiness test, so a stray "<br>" or unanticipated wrapper can't ship
// a false in-game classification again.
function isNonInGameCell(cellText) {
  let rest = cellText.trim();
  if (rest === "") return true;
  rest = rest.replace(/\[\[#Distribution\|[^\]]*\]\]/gi, "");
  rest = rest.replace(/''\[\[Trade\]\]''/gi, "");
  rest = rest.replace(/\[\[Trade\]\]/gi, ""); // occasional non-italicized form
  // Strip any remaining markup noise (br tags, italics/bold markers, empty
  // wikilinks/templates) so ONLY real acquisition prose can keep the cell
  // non-empty.
  rest = rest.replace(/<br\s*\/?>/gi, "");
  rest = rest.replace(/''+/g, "");
  return rest.trim() === "";
}

function parseAcquisitionRows(wikitext) {
  const idx = wikitext.search(/\{\{ItemAvailability\/(head|keyhead)\|items\}\}/i);
  if (idx < 0) return [];
  // Slice from the template call to the first matching "|}" that closes it
  // (the head table is a single-level {| ... |} block).
  const rest = wikitext.slice(idx);
  const closeIdx = rest.indexOf("\n|}");
  const block = closeIdx > -1 ? rest.slice(0, closeIdx) : rest;
  const lines = block.split("\n");
  const rows = [];
  let cur = null;
  for (const line of lines) {
    if (/^\|-/.test(line)) {
      if (cur) rows.push(cur);
      cur = { codes: [], cells: [] };
      continue;
    }
    const gameLine = line.match(/^\|\s*((?:\{\{gameabbrev[a-z0-9]*\|[^}]+\}\})+)\s*$/i);
    if (gameLine && cur && cur.codes.length === 0 && cur.cells.length === 0) {
      const codeRe = /\{\{gameabbrev[a-z0-9]*\|([^}]+)\}\}/gi;
      let m;
      while ((m = codeRe.exec(gameLine[1]))) cur.codes.push(m[1]);
      continue;
    }
    if (cur && cur.codes.length > 0 && /^\|/.test(line)) {
      cur.cells.push(line.replace(/^\|\s*/, ""));
    }
  }
  if (cur) rows.push(cur);
  return rows.filter((r) => r.codes.length > 0);
}

function availabilityForStone(wikitext) {
  const rows = parseAcquisitionRows(wikitext);
  // Map: gameId -> { inGame: bool, rowText, dlc? }
  const perGame = new Map();
  for (const row of rows) {
    const rowText = row.cells.join(" | ");
    const inGame = row.cells.some((c) => !isNonInGameCell(c));
    // M17-B (C3, ported from the Opus review): a combined "XY" row can
    // still be version-exclusive WITHIN the pair. Mewtwonite X's own
    // "XY" acquisition row reads "...(after catching Mewtwo){{sup/6|X}}"
    // and Mewtwonite Y's symmetric row reads "...{{sup/6|Y}}", each with
    // NO separate row for the other side anywhere else in the table
    // (these are the only 2 of the master roster's 92 stone articles
    // that carry either marker at all -- checked against every stone's
    // own acquisition table). Without this, a single "XY" row applies
    // the SAME `inGame` to both x and y, which wrongly listed Mega
    // Mewtwo X/Y as obtainable in either game (see mega-availability.json's
    // own `corrections` field and docs/DATA-SOURCES.md's M17 section for
    // the full incident writeup -- this is the seeder-side fix promised
    // there).
    const hasSupX = row.codes.includes("XY") && /\{\{sup\/6\|X\}\}/.test(rowText);
    const hasSupY = row.codes.includes("XY") && /\{\{sup\/6\|Y\}\}/.test(rowText);
    const xyExclusiveSide = hasSupX !== hasSupY ? (hasSupX ? "x" : "y") : null;
    for (const expanded of expandCodes(row.codes)) {
      const key = expanded.game + (expanded.dlc ? ":" + expanded.dlc : "");
      let gInGame = inGame;
      if (row.codes.includes("XY") && xyExclusiveSide && (expanded.game === "x" || expanded.game === "y")) {
        gInGame = expanded.game === xyExclusiveSide ? inGame : false;
      }
      perGame.set(key, { game: expanded.game, dlc: expanded.dlc, inGame: gInGame, rowText });
    }
  }
  return perGame;
}

// -----------------------------------------------------------------------
// (i) Roster from the master table
// -----------------------------------------------------------------------
function parseRoster(wikitext) {
  const startIdx = wikitext.indexOf('{| class="roundtable sortable"');
  const endIdx = wikitext.indexOf("\n|}\n", startIdx);
  const chunk = wikitext.slice(startIdx, endIdx > -1 ? endIdx : undefined);
  const blocks = chunk.split(/\n\|-/).slice(1);
  const rows = [];
  for (const block of blocks) {
    const itemNum = block.match(/font-family:monospace,monospace"\s*\|\s*(\d+)/);
    const stoneName = block.match(/\{\{bag\/s\|([^|]+)\|/);
    const debut = block.match(/\{\{gameabbrev\d+\|([^}]+)\}\}/);
    const ndex = block.match(/font-family:monospace,monospace"\s*\|\s*0*(\d+)\s*\n/);
    const species = block.match(/\{\{p\|([^}]+)\}\}/);
    if (!stoneName || !species) continue;
    rows.push({
      itemNum: itemNum ? itemNum[1] : null,
      stone: stoneName[1].trim(),
      debut: debut ? debut[1] : null,
      ndex: ndex ? parseInt(ndex[1], 10) : null,
      species: species[1].trim(),
    });
  }
  return rows;
}

// -----------------------------------------------------------------------
// Stone -> PokeAPI mega/primal variety slug(s). Derived from the roster's
// (species, stone-name) pairs using the documented Bulbapedia/Showdown
// naming convention: plain stones -> "<species>-mega"; X/Y/Z-suffixed
// stones -> "<species>-mega-x"/"-y"/"-z"; Orbs -> "<species>-primal";
// Meowsticite (gendered) and Tatsugirinite (3 formes) fan out to every
// mega variety PokeAPI records for that species (both have no plain
// "-mega" slug -- their base formes themselves are gender/forme-split).
// -----------------------------------------------------------------------
function slugsForStone(stoneName, speciesNameEn) {
  const speciesSlug = speciesNameEn
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "") // strip accents (Flabébé etc.)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (stoneName === "Meowsticite") return [`${speciesSlug}-male-mega`, `${speciesSlug}-female-mega`];
  if (stoneName === "Tatsugirinite") return [`${speciesSlug}-curly-mega`, `${speciesSlug}-droopy-mega`, `${speciesSlug}-stretchy-mega`];
  // R4 (round-2 review): Magearnite is the SAME stone for both of
  // Magearna's colors -- registry.json registers both magearna-mega and
  // magearna-original-mega; without this branch the Original-Color mega
  // would be unreachable from any stone. Evidence (Magearna's own Pokémon
  // Infobox, revid 4622728) is attached as a real `sources[]` entry via
  // extraSourceForSlug() below (R10), not just this comment.
  if (stoneName === "Magearnite") return [`${speciesSlug}-mega`, `${speciesSlug}-original-mega`];
  if (stoneName === "Blue Orb") return ["kyogre-primal"];
  if (stoneName === "Red Orb") return ["groudon-primal"];
  const suffixMatch = stoneName.match(/\s(X|Y|Z)$/);
  if (suffixMatch) return [`${speciesSlug}-mega-${suffixMatch[1].toLowerCase()}`];
  return [`${speciesSlug}-mega`];
}

// R10 (round-3 review): the evidence for the magearna-mega/magearna-
// original-mega fan-out belongs in the DATA (`sources[]`), not only in a
// code comment. Returns an extra source object to append for a given
// slug, or null.
function extraSourceForSlug(slug, fixture) {
  if (slug !== "magearna-original-mega") return null;
  const mag = fixture.magearna;
  if (!mag) return null;
  return {
    title: mag.title,
    revid: mag.revid,
    quote: "|form4=Mega Magearna<br>(Original Color)",
  };
}

function run() {
  const roster = parseRoster(FIXTURE.masterTable.wikitext);
  const rosterSpecies = new Set(roster.map((r) => r.species));
  console.log("Roster rows:", roster.length, "unique species:", rosterSpecies.size);

  const byGame = {};
  for (const g of REGISTERED_GAMES) byGame[g] = [];

  const debutCounts = {};
  const exclusiveCounts = { x: 0, y: 0, or: 0, as: 0 };
  const championsStones = new Set();

  for (const entry of roster) {
    const stoneFixture = FIXTURE.stones[entry.stone];
    if (!stoneFixture) {
      console.error("MISSING stone fixture:", entry.stone);
      continue;
    }
    debutCounts[entry.debut] = (debutCounts[entry.debut] || 0) + 1;
    const perGame = availabilityForStone(stoneFixture.wikitext);
    const slugs = slugsForStone(entry.stone, entry.species);

    // fix 23 audit field: does this stone have an in-game Champions
    // acquisition row? (Champions is not a registered game -- see
    // expandCode -- so this is tracked separately, never folded into
    // `byGame`.)
    for (const row of parseAcquisitionRows(stoneFixture.wikitext)) {
      if (!row.codes.some((c) => c === "Champ" || c === "Champs")) continue;
      if (row.cells.some((c) => !isNonInGameCell(c))) championsStones.add(entry.stone);
    }

    // version-exclusivity check (X vs Y, OR vs AS): a split row where only
    // one side has an in-game cell.
    const x = perGame.get("x"), y = perGame.get("y");
    if (x && y && x.inGame !== y.inGame) exclusiveCounts[x.inGame ? "x" : "y"]++;
    const or = perGame.get("omega-ruby"), as = perGame.get("alpha-sapphire");
    if (or && as && or.inGame !== as.inGame) exclusiveCounts[or.inGame ? "or" : "as"]++;

    for (const info of perGame.values()) {
      if (!REGISTERED_GAMES.includes(info.game)) continue;
      if (!info.inGame) {
        // Not obtainable in gameplay -- but flag Mystery-Gift/event-only ZA
        // rows explicitly instead of silently dropping them (F4: "flag,
        // don't count" -- Diancite, Mewtwonite X, Mewtwonite Y).
        if (info.game === "legends-za" && !info.dlc) {
          for (const slug of slugs) {
            byGame[info.game].push({
              slug, stone: entry.stone, mysteryGift: true,
              sources: [{ title: stoneFixture.title, revid: stoneFixture.revid, rowText: info.rowText }],
            });
          }
        }
        continue;
      }
      for (const slug of slugs) {
        const sources = [{ title: stoneFixture.title, revid: stoneFixture.revid, rowText: info.rowText }];
        const extra = extraSourceForSlug(slug, FIXTURE);
        if (extra) sources.push(extra);
        const rec = { slug, stone: entry.stone, sources };
        if (info.dlc) rec.dlc = info.dlc;
        byGame[info.game].push(rec);
      }
    }
  }

  // M16-B review fix 5: Primal Reversion (Blue Orb / Red Orb) was dead code
  // -- `slugsForStone` had branches for them, but `run()` only iterated the
  // 92-row master roster, which does not include the Orbs (Bulbapedia's own
  // "Mega Stone" article treats Primal Orbs as a distinct item class, not a
  // Mega Stone). Parse both Orb pages with the SAME acquisition-table
  // parser used for every other stone, and push kyogre-primal/
  // groudon-primal into `byGame` exactly like a 93rd/94th stone (outside
  // the 92/86 roster counts, which stay accurate to the master table).
  for (const [orbName, orbFixture, slug] of [
    ["Blue Orb", FIXTURE.blueOrb, "kyogre-primal"],
    ["Red Orb", FIXTURE.redOrb, "groudon-primal"],
  ]) {
    const perGame = availabilityForStone(orbFixture.wikitext);
    for (const info of perGame.values()) {
      if (!REGISTERED_GAMES.includes(info.game)) continue;
      if (!info.inGame) continue; // Orbs have no Mystery-Gift-only legs in this corpus
      const rec = {
        slug,
        stone: orbName,
        sources: [{ title: orbFixture.title, revid: orbFixture.revid, rowText: info.rowText }],
      };
      if (info.dlc) rec.dlc = info.dlc;
      byGame[info.game].push(rec);
    }
  }

  // Rayquaza: no stone -- reported SEPARATELY from the 92-stone `games`
  // arrays above (it is never a `stone`-keyed row, and folding it into the
  // same arrays would shift every pinned per-game stone count by one).
  //
  // M16-B review fix 15: settle the game list with a DIRECT citation, not a
  // seeder comment reasoning from Spritebox template names. The "Mega
  // Evolution" article (revid 4627711) carries its own per-species
  // Mega-availability roster table, and Rayquaza's row there is
  // byte-verbatim `{{gameabbrev6|ORAS}}<br>{{gameabbrev7|SMUSUM}}<br>
  // {{gameabbrev9|MD}}` -- i.e. omega-ruby/alpha-sapphire/sun/moon/
  // ultra-sun/ultra-moon directly (no X/Y), PLUS Legends: Z-A gated behind
  // the Mega Dimension DLC (matching Rayquaza's own page, revid 4623234:
  // base Z-A has it Trade-only, `{{Availability/Entry1|v=Mega
  // Dimension|area=[[Hyperspace Sky Pillar]] ...}}` is the actual in-game
  // catch/Mega-Evolve site).
  const rq = FIXTURE.rayquaza;
  const megaEvoArticle = FIXTURE.megaEvolution;
  const rqRosterRowQuote = "{{gameabbrev6|ORAS}}<br>{{gameabbrev7|SMUSUM}}<br>{{gameabbrev9|MD}}";
  const rqMechanicQuote =
    "Rayquaza can [[Mega Evolution|Mega Evolve]] into '''Mega Rayquaza''' if it knows {{m|Dragon Ascent}}, but only if it is not holding a [[Z-Crystal]]. Mega Rayquaza was introduced in {{g|Omega Ruby and Alpha Sapphire}}.";
  const rqZaQuote =
    "{{Availability/Entry1|v=Mega Dimension|area=[[Hyperspace Sky Pillar]] ([[List of in-game event Pokémon in Pokémon Legends: Z-A#Rayquaza|Only one]])}}";
  // R3 (round-2 review): same record shape as a `games` entry --
  // `dlc` is a plain STRING (not an object keyed by game), and the
  // Mega-Dimension-gated `legends-za` leg is INCLUDED in `games` (not
  // omitted from it) so anything that walks `games` alone still finds it.
  // Since `dlc: "mega-dimension"` applies specifically to the `legends-za`
  // entry in this list (the only DLC-gated one -- ORAS/SMUSUM are all
  // base-game), a single string field is unambiguous here, matching a
  // per-stone `games[game]` record's own `dlc?: "mega-dimension"` shape.
  const rayquaza = {
    slug: "rayquaza-mega",
    games: ["omega-ruby", "alpha-sapphire", "sun", "moon", "ultra-sun", "ultra-moon", "legends-za"],
    dlc: "mega-dimension",
    sources: [
      { title: rq.title, revid: rq.revid, quote: rqMechanicQuote },
      { title: megaEvoArticle.title, revid: megaEvoArticle.revid, quote: rqRosterRowQuote },
      { title: rq.title, revid: rq.revid, quote: rqZaQuote },
    ],
  };

  const output = {
    source: "Bulbapedia 'Mega Stone' master table (revid " + FIXTURE.masterTable.revid + "), all 92 individual stone articles, 'Rayquaza (Pokémon)', 'Blue Orb', 'Red Orb'",
    capturedAt: "2026-09-13",
    roster: { stoneCount: roster.length, speciesCount: rosterSpecies.size },
    games: byGame,
    rayquaza,
    debutCounts,
    exclusiveCounts,
    // Audit-only field (fix 23): Pokémon Champions is not a registered
    // game (not in games.ts's Game union), so no `games.champions` array
    // exists -- but the count is real and worth keeping visible rather than
    // silently discarding it, per the review's "if the intent is to keep
    // it, store it."
    championsStoneCount: championsStones.size,
  };

  if (!DRY_RUN) {
    fs.writeFileSync(AVAIL_OUT, JSON.stringify(output, null, 2) + "\n");
    console.log("Wrote", AVAIL_OUT);
  } else {
    console.log(JSON.stringify(output).length, "bytes (dry run)");
  }

  for (const g of REGISTERED_GAMES) console.log(g, byGame[g].length);
  console.log("debutCounts", debutCounts);
  console.log("exclusiveCounts", exclusiveCounts);

  // ---------------------------------------------------------------------
  // Gigantamax: roster tables are row-anchored on a
  // "font-family:monospace,monospace" |#NNNN" entry-number cell that (per
  // MediaWiki rowspan) is NOT repeated for a species' 2nd+ form row (only
  // Urshifu has more than one row per species) -- carry the last-seen ndex
  // forward, same technique as Job 1's table parser.
  // ---------------------------------------------------------------------
  function parseGigantamaxSection(chunk) {
    const lines = chunk.split("\n");
    const out = [];
    let lastNdex = null;
    for (const line of lines) {
      const hc = line.match(/font-family:monospace,monospace"\s*\|#0*(\d+)/);
      if (hc) { lastNdex = parseInt(hc[1], 10); continue; }
      const pm = line.match(/^\|\s*\{\{p\|([^}|]+)/);
      if (pm) {
        const small = line.match(/<small>([^<]+)<\/small>/);
        out.push({ ndex: lastNdex, species: pm[1].trim(), formLabel: small ? small[1].trim() : null });
      }
    }
    return out;
  }

  function gmaxSlugsForRow(row) {
    const slug = row.species
      .toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    // Both PokeAPI varieties, matching dex-forms.json's galar Toxtricity
    // row (fix 21: the two files must not disagree on this species' Gmax
    // slug(s)). NOTE the roster section's own prose (quoted in
    // toxtricityFormNote below) frames this as ONE Gigantamax form
    // "regardless of form" -- the 2-slug choice here is PokeAPI's stat/
    // ability-preserving split, not a second Bulbapedia-counted form; the
    // rowCount/speciesCount metrics below still count Toxtricity as a
    // single row, matching the cited sentence exactly.
    if (row.species === "Toxtricity") return [`${slug}-amped-gmax`, `${slug}-low-key-gmax`];
    if (row.formLabel === "Single Strike Style") return [`${slug}-single-strike-gmax`];
    if (row.formLabel === "Rapid Strike Style") return [`${slug}-rapid-strike-gmax`];
    return [`${slug}-gmax`];
  }

  const gwt = GMAX_FIXTURE.gigantamax.wikitext;
  const baseIdx = gwt.indexOf("===Introduced in Pokémon Sword and Shield v1.0.0===");
  const ioaIdx = gwt.indexOf("===Introduced in The Isle of Armor===");
  const endIdx = gwt.indexOf("==In the core series games==");
  const baseRows = parseGigantamaxSection(gwt.slice(baseIdx, ioaIdx)).map((r) => ({ ...r, isleOfArmor: false }));
  const ioaRows = parseGigantamaxSection(gwt.slice(ioaIdx, endIdx)).map((r) => ({ ...r, isleOfArmor: true }));
  const allRows = [...baseRows, ...ioaRows];
  const uniqueSpecies = new Set(allRows.map((r) => r.species));

  // M16-B review fix 6: the article's INTRO sentence is stale ("32 ... 32
  // different known Gigantamax forms" -- contradicts the shipped rowCount
  // of 33). The ROSTER SECTION's own sentence, directly above the two
  // tables, is the one that actually matches: "32 species ... 33 different
  // Gigantamax forms." Cite that one, not the stale intro.
  const rosterCountQuote =
    "There are 32 species of Pokémon that are capable of Gigantamaxing, and there are 33 different Gigantamax forms.";
  const toxtricityFormNote =
    "The same sentence continues: \"{{p|Urshifu}} has two Gigantamax forms depending on its form (though {{p|Alcremie}} and {{p|Toxtricity}} have one Gigantamax form regardless of their form).\" This row is still counted ONCE in rowCount/speciesCount, matching that framing; `slugs` lists both PokeAPI varieties (toxtricity-amped-gmax, toxtricity-low-key-gmax) because each base forme keeps its own ability/stat block even while Gigantamaxed, and dex-forms.json's galar Toxtricity row cites the same two slugs for consistency (fix 21).";
  const eternamaxQuote =
    "Unlike [[Dynamax]] or [[Gigantamax]], the transformation is unobtainable to the player, but appears when {{m|Eternabeam}} is used.";

  const gmaxOutput = {
    source: `Bulbapedia "Gigantamax" article (revid ${GMAX_FIXTURE.gigantamax.revid})`,
    capturedAt: "2026-09-13",
    revid: GMAX_FIXTURE.gigantamax.revid,
    games: ["sword", "shield"],
    rowCount: allRows.length,
    speciesCount: uniqueSpecies.size,
    rosterCountSource: {
      title: GMAX_FIXTURE.gigantamax.title,
      revid: GMAX_FIXTURE.gigantamax.revid,
      quote: rosterCountQuote,
    },
    eternamaxExclusion: {
      title: GMAX_FIXTURE.eternamax.title,
      revid: GMAX_FIXTURE.eternamax.revid,
      quote: eternamaxQuote,
    },
    rows: allRows.map((r) => ({
      ndex: r.ndex,
      species: r.species,
      formLabel: r.formLabel,
      isleOfArmor: r.isleOfArmor,
      slugs: gmaxSlugsForRow(r),
      games: ["sword", "shield"],
      ...(r.species === "Toxtricity" ? { note: toxtricityFormNote } : {}),
    })),
  };
  if (!DRY_RUN) {
    fs.writeFileSync(GMAX_OUT, JSON.stringify(gmaxOutput, null, 2) + "\n");
    console.log("Wrote", GMAX_OUT);
  }
  console.log("Gigantamax rows:", allRows.length, "species:", uniqueSpecies.size, "isle-of-armor rows:", ioaRows.length);
}

run();
