// M17-B: computes each family's serebiiDiscrepancies[] by parsing the
// frozen Serebii fixtures (scripts/fixtures/serebii-exclusives-2026-09-15/)
// with scripts/lib/serebii-parse.mjs and diffing against the rows this
// seeder already built for that family. Every discrepancy this finds is
// recorded with Bulbapedia's own evidence attached as a byte-verbatim
// `bulbapediaBullet` (or, when no prose bullet exists, the exact
// `{{VexN|...}}` table row) PLUS a separate, clearly-labelled
// `bulbapediaRuling` prose paraphrase explaining it -- the two are never
// merged into one retyped string (an Opus review round found five
// "verbatim" quotes that had actually been de-wikified and, in one case,
// had an invented phrase). An unclassified discrepancy throws instead of
// being silently dropped, so a future Serebii refresh that finds
// something NEW fails loudly here rather than shipping unexplained.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSerebiiPage, buildNameIndex } from "./serebii-parse.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, "..", "..");
const SEREBII_DIR = path.join(REPO_ROOT, "scripts", "fixtures", "serebii-exclusives-2026-09-15");
const BULBA_DIR = path.join(REPO_ROOT, "scripts", "fixtures", "bulba-pages-2026-09-15");
const PAGE_WIKITEXT = JSON.parse(fs.readFileSync(path.join(BULBA_DIR, "version-exclusive-pok-mon.json"), "utf8")).wikitext;

// familyId -> { file, gameIdPair } -- the 14 families with a Serebii
// cross-check page. Opus review correction: the M17-B first pass wrongly
// assumed NO Gen I-III family has a Serebii page (extrapolating from
// redblue/exclusives.shtml's real 404 to the whole generation) --
// rubysapphire/exclusives.shtml and fireredleafgreen/exclusives.shtml are
// both live (200, confirmed 2026-09-15, re-confirmed during the review
// round). Only red-blue-yellow and gold-silver-crystal genuinely have no
// page (redblue/exclusives.shtml and goldsilver/exclusives.shtml are
// both real 404s).
//
// rubysapphire.html covers only 2 of ruby-sapphire-emerald's 3 family
// games (no third-version Emerald column), the same partial-coverage
// shape as diamondpearl.html for diamond-pearl-platinum.
const SEREBII_PAGES = {
  "ruby-sapphire-emerald": { file: "rubysapphire.html", games: ["ruby", "sapphire"] },
  "firered-leafgreen": { file: "fireredleafgreen.html", games: ["firered", "leafgreen"] },
  "diamond-pearl-platinum": { file: "diamondpearl.html", games: ["diamond", "pearl"] },
  "heartgold-soulsilver": { file: "heartgoldsoulsilver.html", games: ["heartgold", "soulsilver"] },
  "black-white": { file: "blackwhite.html", games: ["black", "white"] },
  "black-2-white-2": { file: "black2white2.html", games: ["black-2", "white-2"] },
  "x-y": { file: "xy.html", games: ["x", "y"] },
  "omega-ruby-alpha-sapphire": { file: "omegarubyalphasapphire.html", games: ["omega-ruby", "alpha-sapphire"] },
  "sun-moon": { file: "sunmoon.html", games: ["sun", "moon"] },
  "ultra-sun-ultra-moon": { file: "ultrasunultramoon.html", games: ["ultra-sun", "ultra-moon"] },
  "lets-go-pikachu-lets-go-eevee": { file: "letsgopikachueevee.html", games: ["lets-go-pikachu", "lets-go-eevee"] },
  "sword-shield": { file: "swordshield.html", games: ["sword", "shield"] },
  "brilliant-diamond-shining-pearl": { file: "brilliantdiamondshiningpearl.html", games: ["brilliant-diamond", "shining-pearl"] },
  "scarlet-violet": { file: "scarletviolet.html", games: ["scarlet", "violet"] }
};

const NO_SEREBII_PAGE_NOTE =
  "No Serebii cross-check page exists for this family -- redblue/exclusives.shtml and goldsilver/exclusives.shtml are both genuine 404s (confirmed 2026-09-15, re-confirmed during the Opus review round); this family relies on Bulbapedia + PokeAPI encounters only (see docs/DATA-SOURCES.md). NOTE: rubysapphire/exclusives.shtml and fireredleafgreen/exclusives.shtml ARE live -- ruby-sapphire-emerald and firered-leafgreen have their own real Serebii cross-check above, this disclosure does not apply to them.";

// Species names this project deliberately does NOT model as their own
// row (per G2/D2/D1/totem/gigantamax exclusions) -- a Serebii-only name
// that resolves to one of these ids is EXPECTED, not a discrepancy to
// report on the ordinary species-level exclusivity list.
function isOutOfScopeId(id, excludedIds) {
  return excludedIds.has(id);
}

// ---------------------------------------------------------------------
// Byte-verbatim bullets (each copied character-for-character from
// scripts/fixtures/bulba-pages-2026-09-15/version-exclusive-pok-mon.json's
// own wikitext -- never de-wikified, never paraphrased in place). A
// `note` alongside each is a clearly-separate prose explanation, not a
// second copy of the quote.
// ---------------------------------------------------------------------
const BULLET = {
  cottoneeBW:
    "* Wild {{p|Cottonee}} and {{p|Whimsicott}} are exclusive to Pokémon Black, while wild {{p|Petilil}} and {{p|Lilligant}} are exclusive to Pokémon White. However, there is an [[in-game trade]] in [[Nacrene City]] where the player can trade whichever of Cottonee or Petilil they can encounter in the wild for the other, which can then be evolved into Whimsicott or Lilligant respectively.",
  cottoneeB2W2:
    "* Wild {{p|Cottonee}} and {{p|Whimsicott}} are exclusive to Pokémon Black 2, while wild {{p|Petilil}} and {{p|Lilligant}} are exclusive to Pokémon White 2. However, there is an [[in-game trade]] on {{rt|4|Unova}} where the player can trade whichever of Cottonee or Petilil they can encounter in the wild for the other, which can then be evolved into Whimsicott or Lilligant respectively.",
  volbeatBW:
    "* Wild {{p|Volbeat}} are exclusive to Pokémon Black, while wild {{p|Illumise}} are exclusive to Pokémon White. However, Illumise can {{pkmn|breeding|breed}} with {{p|Ditto}} or any male Pokémon in the {{egg3|Bug}} or {{egg3|Human-Like}} to produce Eggs that have a 50% chance of hatching into Volbeat, while Volbeat can breed with Ditto to produce Eggs that have a 50% chance of hatching into Illumise.",
  volbeatB2W2:
    "* Wild {{p|Volbeat}} are exclusive to Pokémon Black 2, while wild {{p|Illumise}} are exclusive to Pokémon White 2. However, Illumise can {{pkmn|breeding|breed}} with {{p|Ditto}} or any male Pokémon in the {{egg3|Bug}} or {{egg3|Human-Like}} to produce Eggs that have a 50% chance of hatching into Volbeat, while Volbeat can breed with Ditto to produce Eggs that have a 50% chance of hatching into Illumise.",
  heracrossB2W2:
    "* In the grass on {{rt|12|Unova}} and in [[Lostlorn Forest]], wild {{p|Pinsir}} only appear in Pokémon White 2 and wild {{p|Heracross}} only appear in Pokémon Black 2; however, in Lostlorn Forest's [[Hidden Grotto]] (which is not tracked by the [[Pokédex]]), both can appear in either version.",
  indeedeeSwSh:
    "* Wild male {{p|Indeedee}} is exclusive to Pokémon Sword, while wild female Indeedee is exclusive to Pokémon Shield. However, both genders can be obtained in either game through {{pkmn|breeding}}.",
  passimianSwSh:
    "* {{p|Passimian}} and {{p|Oranguru}} are exclusive to Sword and Shield, respectively, in the base game. However, they can both be obtained in both versions if the Expansion Pass is purchased.",
  eonTicketRSE:
    "* If the player obtains an [[event item]], the [[Eon Ticket]], they can encounter whichever of {{p|Latios}} and {{p|Latias}} they could not encounter in their game.",
  eonTicketORAS:
    "* If the player obtains an [[event item]], the [[Eon Ticket]], they can encounter whichever of {{p|Latios}} and {{p|Latias}} they could not encounter in their game.",
  enigmaStoneHGSS:
    "* If the player obtains an event item, the [[Enigma Stone]], they can encounter whichever of {{p|Latios}} and {{p|Latias}} they could not encounter in their game.",
  fossilHGSS:
    "* {{p|Omanyte}}, {{p|Kabuto}}, {{p|Lileep}}, and {{p|Anorith}} cannot be encountered in the wild; instead, they must be revived from a [[fossil]]. The fossils themselves are version-exclusive, but they can be traded between games as [[held item]]s, technically allowing each fossil Pokémon to be obtained in either game."
};
for (const [key, text] of Object.entries(BULLET)) {
  if (!PAGE_WIKITEXT.includes(text)) throw new Error(`BULLET.${key} is not byte-verbatim in the page fixture -- check for a retyping error.`);
}

// Table-row citations (used where no prose bullet exists at all -- the
// {{VexN|...}} row itself IS the evidence, e.g. a trade-evolution's
// pre-evolution row).
const ROW_CITATIONS = {
  "diamond-pearl-platinum|scyther": "{{Vex4|123|Scyther|yes|no|yes}}",
  "diamond-pearl-platinum|slowpoke": "{{Vex4|079|Slowpoke|no|yes|yes}}",
  "firered-leafgreen|scyther": "{{Vexfl|123|Scyther|yes|no}}",
  "firered-leafgreen|slowpoke": "{{Vexfl|079|Slowpoke|no|yes}}",
  "brilliant-diamond-shining-pearl|scyther": "{{Vexbdsp|123|Scyther|yes|no}}",
  "brilliant-diamond-shining-pearl|slowpoke": "{{Vexbdsp|079|Slowpoke|no|yes}}",
  "brilliant-diamond-shining-pearl|elekid": "{{Vexbdsp|239|Elekid|yes|no}}",
  "brilliant-diamond-shining-pearl|magby": "{{Vexbdsp|240|Magby|no|yes}}",
  "x-y|swirlix": "{{Vex6|684|Swirlix|yes|no}}",
  "x-y|spritzee": "{{Vex6|682|Spritzee|no|yes}}"
};
for (const [key, text] of Object.entries(ROW_CITATIONS)) {
  if (!PAGE_WIKITEXT.includes(text)) throw new Error(`ROW_CITATIONS["${key}"] is not byte-verbatim in the page fixture.`);
}

// Family-scoped name -> {bullet, note} (checked BEFORE the generic table
// below) -- needed whenever the same species name's citation differs by
// family (Scizor/Slowking are trade evolutions of a DIFFERENT family's
// own exclusive row depending on which family is asking).
const FAMILY_NAME_CITATIONS = {
  "diamond-pearl-platinum": {
    scizor: { bullet: ROW_CITATIONS["diamond-pearl-platinum|scyther"], note: "Bulbapedia's Diamond/Pearl/Platinum table lists Scyther (id 123) as the version-exclusive row (quoted above); Scizor (its trade evolution) has no row of its own -- an evolved form of an exclusive pre-evolution is not independently re-listed as its own exclusive." },
    slowking: { bullet: ROW_CITATIONS["diamond-pearl-platinum|slowpoke"], note: "Bulbapedia's Diamond/Pearl/Platinum table lists Slowpoke (id 79) as the version-exclusive row (quoted above); Slowking (Slowpoke's trade evolution) has no row of its own." },
    sheildon: { bullet: "{{Vex4|410|Shieldon|no|yes|yes}}", note: "Serebii's own Diamond/Pearl page misspells Shieldon (id 410) as \"Sheildon\" -- a Serebii typo, not a data disagreement; Bulbapedia's table (quoted above) spells it correctly." }
  },
  "firered-leafgreen": {
    scizor: { bullet: ROW_CITATIONS["firered-leafgreen|scyther"], note: "Bulbapedia's FireRed/LeafGreen table lists Scyther (id 123) as the version-exclusive row (quoted above); Scizor (its trade evolution) has no row of its own." },
    slowking: { bullet: ROW_CITATIONS["firered-leafgreen|slowpoke"], note: "Bulbapedia's FireRed/LeafGreen table lists Slowpoke (id 79) as the version-exclusive row (quoted above); Slowking (Slowpoke's trade evolution) has no row of its own." }
  },
  "brilliant-diamond-shining-pearl": {
    electivire: { bullet: ROW_CITATIONS["brilliant-diamond-shining-pearl|elekid"], note: "Bulbapedia's Brilliant Diamond/Shining Pearl table lists Elekid (id 239) as the version-exclusive row (quoted above); Electivire (its evolution) has no row of its own." },
    magmortar: { bullet: ROW_CITATIONS["brilliant-diamond-shining-pearl|magby"], note: "Bulbapedia's Brilliant Diamond/Shining Pearl table lists Magby (id 240) as the version-exclusive row (quoted above); Magmortar (its evolution) has no row of its own." },
    scizor: { bullet: ROW_CITATIONS["brilliant-diamond-shining-pearl|scyther"], note: "Bulbapedia's Brilliant Diamond/Shining Pearl table lists Scyther (id 123) as the version-exclusive row (quoted above); Scizor (its trade evolution) has no row of its own." },
    slowking: { bullet: ROW_CITATIONS["brilliant-diamond-shining-pearl|slowpoke"], note: "Bulbapedia's Brilliant Diamond/Shining Pearl table lists Slowpoke (id 79) as the version-exclusive row (quoted above); Slowking (Slowpoke's trade evolution) has no row of its own." }
  },
  "sword-shield": {
    indeedee: { bullet: BULLET.indeedeeSwSh, note: "A wild-encounter/gender fact from Bulbapedia's own bullet (quoted above), not a species-level table row (G2)." },
    passimian: { bullet: BULLET.passimianSwSh, note: "Base-game-only fact already folded into the main table's exclusivity (bullet quoted above); Serebii's separate listing double-counts the same fact." },
    oranguru: { bullet: BULLET.passimianSwSh, note: "See Passimian's citation -- the same Sword/Shield Expansion-Pass bullet (quoted above) covers both." },
    slurpuff: { bullet: ROW_CITATIONS["x-y|swirlix"], note: "Bulbapedia's X/Y table already lists Swirlix/Slurpuff as X-exclusive (row quoted above); not a discrepancy in content, only in which page (Serebii's Sword/Shield list) restates it." },
    aromatisse: { bullet: ROW_CITATIONS["x-y|spritzee"], note: "Bulbapedia's X/Y table already lists Spritzee/Aromatisse as Y-exclusive (row quoted above); not a discrepancy in content, only in which page (Serebii's Sword/Shield list) restates it." }
  },
  "black-white": {
    cottonee: { bullet: BULLET.cottoneeBW, note: "G2: wild-only/in-game-trade workaround (bullet quoted above), not modelled as its own row." },
    whimsicott: { bullet: BULLET.cottoneeBW, note: "Same Black/White bullet as Cottonee (quoted above) covers both members of the line." },
    petilil: { bullet: BULLET.cottoneeBW, note: "Same Black/White bullet as Cottonee (quoted above) covers both members of the line." },
    lilligant: { bullet: BULLET.cottoneeBW, note: "Same Black/White bullet as Cottonee (quoted above) covers both members of the line." },
    volbeat: { bullet: BULLET.volbeatBW, note: "G2: wild-only/breeding workaround (bullet quoted above), not modelled as its own row." },
    illumise: { bullet: BULLET.volbeatBW, note: "Same Black/White bullet as Volbeat (quoted above) covers both." }
  },
  "black-2-white-2": {
    cottonee: { bullet: BULLET.cottoneeB2W2, note: "G2: wild-only/in-game-trade workaround (bullet quoted above), not modelled as its own row." },
    whimsicott: { bullet: BULLET.cottoneeB2W2, note: "Same Black 2/White 2 bullet as Cottonee (quoted above) covers both members of the line." },
    petilil: { bullet: BULLET.cottoneeB2W2, note: "Same Black 2/White 2 bullet as Cottonee (quoted above) covers both members of the line." },
    lilligant: { bullet: BULLET.cottoneeB2W2, note: "Same Black 2/White 2 bullet as Cottonee (quoted above) covers both members of the line." },
    volbeat: { bullet: BULLET.volbeatB2W2, note: "G2: wild-only/breeding workaround (bullet quoted above), not modelled as its own row." },
    illumise: { bullet: BULLET.volbeatB2W2, note: "Same Black 2/White 2 bullet as Volbeat (quoted above) covers both." },
    heracross: { bullet: BULLET.heracrossB2W2, note: "G2: wild-only exception (bullet quoted above), not modelled as its own row." },
    pinsir: { bullet: BULLET.heracrossB2W2, note: "Same Black 2/White 2 bullet as Heracross (quoted above) -- Pinsir's OTHER family rows (e.g. Sword's Isle of Armor exclusivity) are unrelated real dataset rows, not this discrepancy." }
  }
};

// Fossil-line species Bulbapedia's Ultra Sun/Ultra Moon table omits
// entirely (fossil exclusivity was already established earlier in the
// franchise and is not re-listed per game for USUM) but Serebii's USUM
// page lists anyway, plus the Kalos fossils (Tyrunt/Tyrantrum/Amaura/
// Aurorus) which follow the identical pattern.
const FOSSIL_LINE_IDS = new Set([138, 139, 140, 141, 345, 346, 347, 348, 408, 409, 410, 411, 564, 565, 566, 567, 696, 697, 698, 699]);

function serebiiRuling(familyId, name) {
  const scoped = FAMILY_NAME_CITATIONS[familyId]?.[name];
  if (scoped) return scoped;
  return null;
}

// Species OUR dataset marks exclusive that Serebii's own page omits
// entirely (C7's reverse-direction case) -- keyed "familyId|game|id".
const OMISSION_CITATIONS = {
  "ruby-sapphire-emerald|ruby|381": { bullet: BULLET.eonTicketRSE, note: "Serebii's Ruby/Sapphire exclusives page has zero \"Lati\" entries anywhere (bullet quoted above establishes Latios(Ruby)/Latias(Sapphire) via the Eon Ticket)." },
  "ruby-sapphire-emerald|sapphire|380": { bullet: BULLET.eonTicketRSE, note: "See Latios's citation (same Eon Ticket bullet, quoted above)." },
  "omega-ruby-alpha-sapphire|alpha-sapphire|380": { bullet: BULLET.eonTicketORAS, note: "Serebii's Omega Ruby/Alpha Sapphire exclusives page has zero \"Lati\" entries anywhere (bullet quoted above establishes Latias(OR)/Latios(AS) via the Eon Ticket)." },
  "omega-ruby-alpha-sapphire|omega-ruby|381": { bullet: BULLET.eonTicketORAS, note: "See Latias's citation (same Eon Ticket bullet, quoted above)." },
  "heartgold-soulsilver|heartgold|138": { bullet: BULLET.fossilHGSS, note: "Serebii's HeartGold/SoulSilver page lists 16 species per side and omits all 4 fossil-line species entirely; a wild-encounters-focused page reasonably omits species that are never wild-encountered at all (bullet quoted above)." },
  "heartgold-soulsilver|heartgold|139": { bullet: BULLET.fossilHGSS, note: "See Omanyte's citation (same fossil bullet, quoted above) -- Omastar is Omanyte's evolution." },
  "heartgold-soulsilver|heartgold|347": { bullet: BULLET.fossilHGSS, note: "See Omanyte's citation (same fossil bullet, quoted above)." },
  "heartgold-soulsilver|heartgold|348": { bullet: BULLET.fossilHGSS, note: "See Omanyte's citation (same fossil bullet, quoted above) -- Armaldo is Anorith's evolution." },
  "heartgold-soulsilver|soulsilver|140": { bullet: BULLET.fossilHGSS, note: "See Omanyte's citation (same fossil bullet, quoted above)." },
  "heartgold-soulsilver|soulsilver|141": { bullet: BULLET.fossilHGSS, note: "See Omanyte's citation (same fossil bullet, quoted above) -- Kabutops is Kabuto's evolution." },
  "heartgold-soulsilver|soulsilver|345": { bullet: BULLET.fossilHGSS, note: "See Omanyte's citation (same fossil bullet, quoted above)." },
  "heartgold-soulsilver|soulsilver|346": { bullet: BULLET.fossilHGSS, note: "See Omanyte's citation (same fossil bullet, quoted above) -- Cradily is Lileep's evolution." },
  "heartgold-soulsilver|heartgold|380": { bullet: BULLET.enigmaStoneHGSS, note: "Serebii's HeartGold/SoulSilver page has no \"Lati\" entries on either side (bullet quoted above establishes Latias(HeartGold)/Latios(SoulSilver) via the Enigma Stone)." },
  "heartgold-soulsilver|soulsilver|381": { bullet: BULLET.enigmaStoneHGSS, note: "See Latias's citation (same Enigma Stone bullet, quoted above)." },
  "scarlet-violet|scarlet|483": { bullet: "{{Vexscvi|0483|Dialga|yes|no}}", note: "Bulbapedia's Scarlet/Violet main table lists Dialga as Scarlet-exclusive (row quoted above); Serebii's Scarlet/Violet exclusives page does not list Dialga on either side at all -- no stated reason on Serebii's part, recorded as a plain page-content gap." },
  "scarlet-violet|violet|484": { bullet: "{{Vexscvi|0484|Palkia|no|yes}}", note: "Bulbapedia's Scarlet/Violet main table lists Palkia as Violet-exclusive (row quoted above); Serebii's Scarlet/Violet exclusives page does not list Palkia on either side at all -- no stated reason on Serebii's part, recorded as a plain page-content gap." }
};
for (const [key, entry] of Object.entries(OMISSION_CITATIONS)) {
  if (!PAGE_WIKITEXT.includes(entry.bullet)) throw new Error(`OMISSION_CITATIONS["${key}"]'s bullet is not byte-verbatim in the page fixture.`);
}

export function computeSerebiiDiscrepancies(familiesById, national, excludedRows) {
  const nameIndex = buildNameIndex(national);
  const excludedIds = new Set(excludedRows.map((r) => r.id));

  for (const [familyId, fam] of familiesById) {
    const page = SEREBII_PAGES[familyId];
    if (!page) {
      fam.serebiiDiscrepancies.push({ type: "no-serebii-page", note: NO_SEREBII_PAGE_NOTE });
      continue;
    }
    const html = fs.readFileSync(path.join(SEREBII_DIR, page.file), "utf8");
    const { result, unresolved } = parseSerebiiPage(html, page.games, nameIndex);

    for (const [gameId, misses] of Object.entries(unresolved)) {
      if (misses.length) {
        fam.serebiiDiscrepancies.push({
          type: "unresolved-serebii-name",
          game: gameId,
          names: misses,
          note: "Serebii lists a name this seeder could not resolve to a national dex id -- needs a manual look before trusting this family's Serebii diff."
        });
      }
    }

    // Our OWN per-game exclusive-species sets for this family, folded at
    // species level (a species counts as "exclusive to g" here if it has
    // >=1 row with in[g]=true and >=1 row with some other family game
    // false -- a simple OR-fold sufficient for this structural cross-
    // check; the real eligibility/fold rule lives in src/lib/exclusives.ts
    // and is independently re-verified by the runtime pinned cases).
    // Reverse-direction (omission) checks are scoped to `context: "base"`
    // rows only -- Serebii's plain per-game pages structurally have no
    // White Forest section, no DLC subsection and no Emerald-National-Dex
    // postgame section (C7's own "structural, not disagreements" note),
    // so every non-base-context row would otherwise report as a false
    // "omission" (White Forest alone is ~90 species).
    const oursByGame = {};
    const oursByGameBaseOnly = {};
    for (const g of page.games) { oursByGame[g] = new Set(); oursByGameBaseOnly[g] = new Set(); }
    for (const row of fam.rows) {
      for (const g of page.games) {
        if (row.in[g] === true) {
          const otherFalse = page.games.some((g2) => g2 !== g && row.in[g2] === false);
          if (otherFalse) {
            oursByGame[g].add(row.id);
            if (row.context === "base") oursByGameBaseOnly[g].add(row.id);
          }
        }
      }
    }

    for (const gameId of page.games) {
      const serebiiSet = result[gameId] ?? new Set();
      const ourSet = oursByGame[gameId];
      for (const id of serebiiSet) {
        if (ourSet.has(id)) continue; // agreement
        if (isOutOfScopeId(id, excludedIds)) continue; // Mega/cosmetic-form/totem/gigantamax -- expected, not a discrepancy
        const national_ = national.find((e) => e.id === id);
        const name = national_ ? national_.name : `#${id}`;
        const isFossilOmission = familyId === "ultra-sun-ultra-moon" && FOSSIL_LINE_IDS.has(id);
        const ruling = serebiiRuling(familyId, name) ?? (isFossilOmission ? {
          bullet: null,
          note: "Bulbapedia's Ultra Sun/Ultra Moon table has no fossil-line rows at all (fossil exclusivity was already established in earlier generations and is not re-listed per game here); Serebii's Ultra Sun/Ultra Moon page lists them anyway."
        } : null);
        if (!ruling) {
          throw new Error(`Unclassified Serebii discrepancy: family ${familyId}, game ${gameId}, species ${name} (#${id}) -- add a citation to FAMILY_NAME_CITATIONS or a class rule in exclusives-serebii-discrepancies.mjs.`);
        }
        fam.serebiiDiscrepancies.push({
          type: "serebii-extra",
          game: gameId,
          id,
          name,
          bulbapediaBullet: ruling.bullet,
          bulbapediaRuling: ruling.note
        });
      }
      // Reverse direction: a species OUR dataset marks exclusive to this
      // game that Serebii's own page does NOT list at all (an omission,
      // not an addition) -- e.g. ORAS/RSE: Serebii's page has zero "Lati"
      // entries anywhere, while Bulbapedia lists Latias/Latios with the
      // Eon Ticket bullet. Scoped to a fixed, individually-cited
      // allowlist of (family, game, id) triples (OMISSION_CITATIONS)
      // rather than a fully general reverse-diff: the S/V family's own
      // Indigo Disk section has ~30 Blueberry-Quest-gated legendaries
      // Serebii's page structures completely differently (already
      // disclosed via that family's own prose note), which would
      // otherwise surface as dozens of unrelated "omissions" here far
      // beyond this milestone's cited cases.
      for (const [key, citation] of Object.entries(OMISSION_CITATIONS)) {
        const [ofam, ogame, oid] = key.split("|");
        if (ofam !== familyId || ogame !== gameId) continue;
        const id = parseInt(oid, 10);
        if (serebiiSet.has(id)) continue; // Serebii actually has it -- no discrepancy after all
        if (!oursByGameBaseOnly[gameId].has(id)) continue; // not (or no longer) one of ours to report
        const national_ = national.find((e) => e.id === id);
        const name = national_ ? national_.name : `#${id}`;
        fam.serebiiDiscrepancies.push({ type: "serebii-omission", game: gameId, id, name, bulbapediaBullet: citation.bullet, bulbapediaRuling: citation.note });
      }
    }
  }
}
