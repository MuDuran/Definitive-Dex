// M17-B: annotates each family's rows with `encounterException` (an
// `in[g]=false` row whose own PokeAPI encounter key nonetheless lists a
// wild encounter in game g -- a genuine contradiction unless a cited,
// allowlisted reason explains it) and `encounterless` (an `in[g]=true`
// row whose own PokeAPI encounter key has NO wild encounters recorded
// at all -- fossils/gifts/statics/events, WARN-level per the gate, not
// a hard failure) fields, per the plan's G8.4/C5/C6.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, "..", "..");
const ENCOUNTERS = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "scripts", "fixtures", "pokeapi-encounters-2026-09-15.json"), "utf8")
);
const PAGE_WIKITEXT = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "scripts", "fixtures", "bulba-pages-2026-09-15", "version-exclusive-pok-mon.json"), "utf8")
).wikitext;

// PokeAPI carries ZERO encounter records for any species in these games
// (confirmed live during the M17-0 spike and re-confirmed against this
// milestone's own encounters fixture) -- skip both checks for them
// entirely rather than reporting a wall of false "encounterless"
// findings for every single row.
const ZERO_COVERAGE_GAMES = new Set(["brilliant-diamond", "shining-pearl", "scarlet", "violet"]);

function encounterVersions(key) {
  return new Set(ENCOUNTERS[String(key)] ?? []);
}

const FRIEND_SAFARI_BULLET =
  "* Some otherwise-exclusive Pokémon on this list - {{p|Cloyster}}{{sup/6|Y}}, {{p|Pinsir}}{{sup/6|X}}, {{p|Heracross}}{{sup/6|Y}}, {{p|Pupitar}}{{sup/6|Y}}, {{p|Mightyena}}{{sup/6|X}}, {{p|Manectric}}{{sup/6|Y}}, {{p|Liepard}}{{sup/6|Y}}, {{p|Throh}}{{sup/6|Y}}, {{p|Sawk}}{{sup/6|X}}, {{p|Spritzee}}{{sup/6|Y}}, and {{p|Swirlix}}{{sup/6|X}} - can be found in either game in the [[Friend Safari]] with certain [[3DS]] friend codes registered.";
const EON_TICKET_BULLET =
  "* If the player obtains an [[event item]], the [[Eon Ticket]], they can encounter whichever of {{p|Latios}} and {{p|Latias}} they could not encounter in their game.";
const KEY_SYSTEM_BULLET =
  "* Using the [[Key System]], the player can encounter {{p|Regice}} in Pokémon Black 2 by transferring the key from Pokémon White 2, and can encounter {{p|Registeel}} in Pokémon White 2 by transferring the key from Pokémon Black 2. Regice and Registeel cannot otherwise be encountered in either game.";
const DUAL_SLOT_BULLET =
  "* Although wild {{p|Elekid}}, {{p|Magby}}, and {{p|Gligar}} appear in Pokémon Diamond and Pearl in [[dual-slot mode]] with FireRed, LeafGreen, and Emerald respectively, wild {{p|Electabuzz}} and {{p|Magmar}}, which can be bred to obtain Elekid and Magby, as well as Gligar appear in Pokémon Platinum without a second cartridge.";
const DPPT_FOSSIL_BULLET =
  "* {{p|Cranidos}} and {{p|Shieldon}} cannot be encountered in the wild; instead, they must be revived from a [[fossil]]. The fossils themselves are version-exclusive, but they can be traded between games as [[held item]]s, technically allowing each fossil Pokémon to be obtained in any game.";
const HGSS_FOSSIL_BULLET =
  "* {{p|Omanyte}}, {{p|Kabuto}}, {{p|Lileep}}, and {{p|Anorith}} cannot be encountered in the wild; instead, they must be revived from a [[fossil]]. The fossils themselves are version-exclusive, but they can be traded between games as [[held item]]s, technically allowing each fossil Pokémon to be obtained in either game.";
const SM_FOSSIL_BULLET =
  "* {{p|Cranidos}}, {{p|Shieldon}}, {{p|Archen}}, and {{p|Tirtouga}} cannot be encountered in the wild; instead, they must be revived from a [[fossil]]. The fossils themselves are version-exclusive, but they can be traded between games as [[held item]]s, technically allowing each fossil Pokémon to be obtained in either game.";

// C5's allowlist, keyed by "familyId|id|form|game" -> {reason, bullet}.
// `form: null` matches a species-level row. Every entry here quotes its
// evidence verbatim (either a Bulbapedia bullet already collected in the
// family's own notes[], or -- for the handful with no prose bullet --
// the exact table row(s) establishing the fact).
const ENCOUNTER_EXCEPTION_TABLE = {
  // NOTE: Bulbapedia's Gen II prose bullet ("Wild Ekans/Arbok are
  // exclusive to Silver, wild Sandshrew/Sandslash to Gold... obtained
  // as Goldenrod Game Corner prizes") describes a WILD-only fact with no
  // corresponding {{Vex2|...}} row at all (Ekans/Arbok/Sandshrew/
  // Sandslash aren't in this family's parsed table -- the exclusivity it
  // describes is between wild encounters only, orthogonal to the
  // family's own dataset rows) -- recorded in the family's notes[]
  // verbatim, deliberately NOT attached to a row here since no row
  // exists to attach it to.
  // Gen III (R/S/E): mass-outbreak swarms are transferable by mixing
  // records with a player of a different game.
  "ruby-sapphire-emerald|283|null|emerald": {
    reason: "swarm",
    bullet: "* [[Record mixing|Mixing records]] with a player of a different game allows [[mass outbreak]]s to be transferred between the two games. This allows for {{p|Surskit}} swarms to be transferred from Pokémon Ruby or Sapphire to Pokémon Emerald, and {{p|Seedot}} and {{p|Nuzleaf}} swarms to be transferred from Pokémon Emerald to Pokémon Sapphire."
  },
  "ruby-sapphire-emerald|273|null|sapphire": {
    reason: "swarm",
    bullet: "* [[Record mixing|Mixing records]] with a player of a different game allows [[mass outbreak]]s to be transferred between the two games. This allows for {{p|Surskit}} swarms to be transferred from Pokémon Ruby or Sapphire to Pokémon Emerald, and {{p|Seedot}} and {{p|Nuzleaf}} swarms to be transferred from Pokémon Emerald to Pokémon Sapphire."
  },
  "ruby-sapphire-emerald|274|null|sapphire": {
    reason: "swarm",
    bullet: "* [[Record mixing|Mixing records]] with a player of a different game allows [[mass outbreak]]s to be transferred between the two games. This allows for {{p|Surskit}} swarms to be transferred from Pokémon Ruby or Sapphire to Pokémon Emerald, and {{p|Seedot}} and {{p|Nuzleaf}} swarms to be transferred from Pokémon Emerald to Pokémon Sapphire."
  },
  // NOTE: Deoxys (386, both deoxys-attack@firered and deoxys-defense@leafgreen
  // are `in[g]=true`, not false) is handled by the ENCOUNTERLESS_TABLE's
  // `event` entry below instead -- it is event-only even in its OWN
  // default version, not merely absent from the other one.
  // Gen IV D/P: Elekid/Magby/Gligar reach the "wrong" version via
  // dual-slot mode with a Gen III cartridge inserted (both Diamond AND
  // Pearl legs are `false` for each of these three -- only Platinum is
  // `true` -- so BOTH sides need the citation, not just one).
  "diamond-pearl-platinum|239|null|diamond": { reason: "dual-slot-mode", bullet: DUAL_SLOT_BULLET },
  "diamond-pearl-platinum|239|null|pearl": { reason: "dual-slot-mode", bullet: DUAL_SLOT_BULLET },
  "diamond-pearl-platinum|240|null|diamond": { reason: "dual-slot-mode", bullet: DUAL_SLOT_BULLET },
  "diamond-pearl-platinum|240|null|pearl": { reason: "dual-slot-mode", bullet: DUAL_SLOT_BULLET },
  "diamond-pearl-platinum|207|null|diamond": { reason: "dual-slot-mode", bullet: DUAL_SLOT_BULLET },
  "diamond-pearl-platinum|207|null|pearl": { reason: "dual-slot-mode", bullet: DUAL_SLOT_BULLET },
  // Gen IV D/P/Pt + Gen VII Sun/Moon + Gen IV HG/SS: fossil Pokémon
  // aren't wild-encountered at all -- the FOSSIL ITEM is version-
  // exclusive, but it can be traded between games as a held item, so
  // the revived Pokémon itself is obtainable in either game (each
  // family's own bullet says so verbatim).
  "diamond-pearl-platinum|408|null|pearl": { reason: "fossil-trade", bullet: DPPT_FOSSIL_BULLET },
  "diamond-pearl-platinum|410|null|diamond": { reason: "fossil-trade", bullet: DPPT_FOSSIL_BULLET },
  "heartgold-soulsilver|138|null|soulsilver": { reason: "fossil-trade", bullet: HGSS_FOSSIL_BULLET },
  "heartgold-soulsilver|140|null|heartgold": { reason: "fossil-trade", bullet: HGSS_FOSSIL_BULLET },
  "heartgold-soulsilver|345|null|heartgold": { reason: "fossil-trade", bullet: HGSS_FOSSIL_BULLET },
  "heartgold-soulsilver|347|null|soulsilver": { reason: "fossil-trade", bullet: HGSS_FOSSIL_BULLET },
  "sun-moon|408|null|moon": { reason: "fossil-trade", bullet: SM_FOSSIL_BULLET },
  "sun-moon|410|null|sun": { reason: "fossil-trade", bullet: SM_FOSSIL_BULLET },
  "sun-moon|564|null|moon": { reason: "fossil-trade", bullet: SM_FOSSIL_BULLET },
  "sun-moon|566|null|sun": { reason: "fossil-trade", bullet: SM_FOSSIL_BULLET },
  // Gen VII USUM / Gen VIII Sw/Sh (C6): PokeAPI's `550` pokemon resource
  // is Red-Striped/base Basculin, but its OWN encounters list still
  // carries "shield" and "ultra-moon" entries -- these belong to Blue-
  // Striped Basculin's real distribution (PokeAPI attributes them to the
  // base variety anyway), not to a genuine base-Basculin encounter in
  // those games. The Bulbapedia table ROW ITSELF is the evidence (no
  // prose bullet exists for this one -- it is a PokeAPI data-modelling
  // quirk, not a franchise mechanic).
  "ultra-sun-ultra-moon|550|null|ultra-moon": {
    reason: "form-conflated-encounter-data",
    bullet: "{{Vexusum|550|Basculin|yes|no}}",
    note: "No prose bullet exists for this one -- the table row itself (quoted as `bullet`) is the evidence. PokeAPI's `550` (Red-Striped/base Basculin) pokemon resource's own /encounters response lists an ultra-moon entry that belongs to Blue-Striped Basculin's (10016) real distribution, not base Basculin's -- a PokeAPI data-modelling quirk, not a franchise mechanic."
  },
  "sword-shield|550|null|shield": {
    reason: "form-conflated-encounter-data",
    bullet: "{{Vexswsh|550|Basculin|yes|no}}",
    note: "No prose bullet exists for this one -- the table row itself (quoted as `bullet`) is the evidence. PokeAPI's `550` (Red-Striped/base Basculin) pokemon resource's own /encounters response lists a shield entry that belongs to Blue-Striped Basculin's (10016) real distribution, not base Basculin's -- a PokeAPI data-modelling quirk, not a franchise mechanic."
  },
  // Gen V (B/W) X/Y: Friend Safari lets either game's player encounter
  // the other's exclusive with the right 3DS friend codes registered.
  "x-y|91|null|x": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|127|null|y": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|214|null|x": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|247|null|x": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|262|null|y": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|310|null|x": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|510|null|x": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|538|null|x": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|539|null|y": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|682|null|x": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  "x-y|684|null|y": { reason: "friend-safari", bullet: FRIEND_SAFARI_BULLET },
  // Gen III R/S/E + Gen VI ORAS: the Eon Ticket lets the player encounter
  // whichever of Latios/Latias their own version lacks.
  "ruby-sapphire-emerald|380|null|ruby": { reason: "eon-ticket", bullet: EON_TICKET_BULLET },
  "ruby-sapphire-emerald|381|null|sapphire": { reason: "eon-ticket", bullet: EON_TICKET_BULLET },
  "omega-ruby-alpha-sapphire|380|null|omega-ruby": { reason: "eon-ticket", bullet: EON_TICKET_BULLET },
  "omega-ruby-alpha-sapphire|381|null|alpha-sapphire": { reason: "eon-ticket", bullet: EON_TICKET_BULLET },
  // Gen V B2/W2: the Key System lets the player encounter Regice/
  // Registeel in the "wrong" version by transferring a key.
  "black-2-white-2|378|null|black-2": { reason: "key-system", bullet: KEY_SYSTEM_BULLET },
  "black-2-white-2|379|null|white-2": { reason: "key-system", bullet: KEY_SYSTEM_BULLET },
  // NOTE: Sawk/Throh (538/539) are a WILD-only fact in Sword/Shield's own
  // bullet, with no {{Vexswsh|...}} row of their own either (same shape
  // as the Gen II Ekans/Sandshrew note above) -- recorded verbatim in
  // the family's notes[], not attached to a row here.
};

// Self-check at load time: every ENCOUNTER_EXCEPTION_TABLE `bullet` must
// be byte-verbatim in the page fixture (a pure quote or table row, never
// mixed with the `note` paraphrase -- see the two form-conflated-
// encounter-data entries above, which keep their explanation in a
// separate `note` field for exactly this reason).
for (const [key, entry] of Object.entries(ENCOUNTER_EXCEPTION_TABLE)) {
  if (!PAGE_WIKITEXT.includes(entry.bullet)) {
    throw new Error(`ENCOUNTER_EXCEPTION_TABLE["${key}"].bullet is not byte-verbatim in the page fixture.`);
  }
}

// Species with NO wild encounter data anywhere in PokeAPI (fossils
// revived from an item, static/gift legendaries, event-only Mythicals)
// -- an `in[g]=true` row for one of these needs an `encounterless`
// citation, not a hard-FAIL contradiction (G8.4 treats this as WARN).
const ENCOUNTERLESS_TABLE = {
  fossil: new Set([
    138, 139, // Omanyte/Omastar
    140, 141, // Kabuto/Kabutops
    142, // Aerodactyl (Old Amber, not itself a version-exclusive row but harmless to list)
    345, 346, // Lileep/Cradily
    347, 348, // Anorith/Armaldo
    408, 409, // Cranidos/Rampardos
    410, 411, // Shieldon/Bastiodon
    564, 565, // Tirtouga/Carracosta
    566, 567, // Archen/Archeops
    696, 697, // Tyrunt/Tyrantrum
    698, 699 // Amaura/Aurorus
  ]),
  // Let's Go Pikachu/Eevee's Partner starters: handed to the player at
  // the very start of the game, never caught wild (their species-level
  // rows -- 25/133 -- are eligible for "any true game with zero
  // encounters" only via their `pikachu-starter`/`eevee-starter` FORM
  // rows, which is exactly what this fires on).
  gift: new Set([25, 133]),
  "static-legendary": new Set([144, 145, 146, 243, 244, 245, 249, 250, 380, 381, 382, 383, 483, 484, 485, 486, 487, 641, 642, 643, 644, 646, 716, 717, 791, 792, 896, 897, 1007, 1008]),
  event: new Set([386]) // Deoxys
};

// Evolved-form species (a pre-evolution exists in their chain) that
// legitimately have ZERO PokeAPI wild encounters in some version simply
// because the games never spawn them wild there -- the player always
// evolves up to them instead. G8.4's `encounterless` requirement is
// explicitly scoped to BASE-STAGE species only; this project's seeder
// has no evolution-chain data of its own to derive that automatically,
// so this is a small, hand-verified (against Bulbapedia's own evolution
// pages) exemption list rather than a guess -- every id here is a
// documented mid-or-final evolution stage, not a base Pokémon.
const NOT_BASE_STAGE_EXEMPT = new Set([
  181, // Ampharos (Mareep -> Flaaffy -> Ampharos)
  398, // Staraptor (Starly -> Staravia -> Staraptor)
  38, // Ninetales / Ninetales-Alola (Vulpix -> Ninetales)
  89 // Muk / Muk-Alola (Grimer -> Muk)
]);

function encounterlessReasonFor(id) {
  for (const [reason, ids] of Object.entries(ENCOUNTERLESS_TABLE)) {
    if (ids.has(id)) return reason;
  }
  return null;
}

export function annotateEncounterExceptions(familiesById /*, national, excludedRows */) {
  // Pass 1: apply every curated ENCOUNTER_EXCEPTION_TABLE entry
  // unconditionally -- these are known, Bulbapedia-documented workarounds
  // (Game Corner prizes, swarms, in-game trades, event-only Pokémon,
  // fossil trading, Friend Safari, Eon Ticket, Key System, C6's form-
  // conflation) whether or not PokeAPI's own /encounters endpoint (wild
  // encounters only) happens to independently corroborate them -- most
  // of these mechanisms (a shop prize, an NPC trade, a Mystery Gift
  // event) are never wild encounters at all, so PokeAPI would never
  // show a "contradiction" for them in the first place.
  const applied = new Set();
  for (const [lookupKey, exception] of Object.entries(ENCOUNTER_EXCEPTION_TABLE)) {
    const [familyId, idStr, formKey, gameId] = lookupKey.split("|");
    const fam = familiesById.get(familyId);
    if (!fam) throw new Error(`ENCOUNTER_EXCEPTION_TABLE: unknown family "${familyId}" in key "${lookupKey}"`);
    const id = parseInt(idStr, 10);
    const row = fam.rows.find((r) => r.id === id && (r.form ?? "null") === formKey);
    if (!row) throw new Error(`ENCOUNTER_EXCEPTION_TABLE: no row found for "${lookupKey}"`);
    if (row.in[gameId] !== false) throw new Error(`ENCOUNTER_EXCEPTION_TABLE: "${lookupKey}" expects in.${gameId}=false, got ${row.in[gameId]}`);
    row.encounterException = row.encounterException ?? {};
    row.encounterException[gameId] = exception.note
      ? { reason: exception.reason, bullet: exception.bullet, note: exception.note }
      : { reason: exception.reason, bullet: exception.bullet };
    applied.add(lookupKey);
  }

  // Pass 2: an automatic safety net -- any OTHER `in[g]=false` row whose
  // own PokeAPI encounter key nonetheless lists a wild encounter in game
  // g, not already covered by pass 1, is a genuine uncited contradiction
  // and must fail loudly (never silently shipped).
  for (const [familyId, fam] of familiesById) {
    for (const row of fam.rows) {
      const key = row.form ?? row.id;
      const versions = encounterVersions(key);
      for (const [gameId, val] of Object.entries(row.in)) {
        if (ZERO_COVERAGE_GAMES.has(gameId)) continue;
        const hasEncounter = versions.has(gameId);
        if (val === false && hasEncounter) {
          const lookupKey = `${familyId}|${row.id}|${row.form ?? "null"}|${gameId}`;
          if (applied.has(lookupKey)) continue;
          throw new Error(`Uncited encounter contradiction: ${lookupKey} -- in[${gameId}]=false but PokeAPI records a ${gameId} encounter for key "${key}". Add an ENCOUNTER_EXCEPTION_TABLE entry or investigate a possible form-slug mixup (see C6).`);
        }
      }
      // encounterless: only for a `true` game where PokeAPI has ZERO
      // encounters for this key in ANY version at all (a simplified but
      // safe proxy for "no wild-encounter route exists" -- this project
      // does not carry evolution-chain data in the seeder to compute
      // "base-stage species" precisely, so this check applies to every
      // row, not only unevolved ones; see docs/DATA-SOURCES.md's M17
      // section for this disclosed simplification).
      if (versions.size === 0 && !NOT_BASE_STAGE_EXEMPT.has(row.id)) {
        const anyTrue = Object.entries(row.in).some(([g, v]) => v === true && !ZERO_COVERAGE_GAMES.has(g));
        if (anyTrue) {
          const reason = encounterlessReasonFor(row.id);
          if (!reason) {
            throw new Error(`Uncited encounterless row: family ${familyId}, species ${row.name} (#${row.id}${row.form ? `, form ${row.form}` : ""}) has an in[g]=true game but zero PokeAPI encounters anywhere -- add it to ENCOUNTERLESS_TABLE (fossil/gift/static-legendary/event) or to NOT_BASE_STAGE_EXEMPT if it's a non-base evolution stage.`);
          }
          row.encounterless = { reason };
        }
      }
    }
  }
}
