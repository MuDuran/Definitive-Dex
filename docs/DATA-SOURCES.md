# Data Sources & Validation

How every piece of per-game data in this project is sourced and validated.

## Sources

| Data | Source | Validation |
|---|---|---|
| Dex lists, names, sprites, current types, stats | PokeAPI `/pokemon/{id}` (seeded via `npm run seed:dex`) | seed script fails hard on any HTTP error; counts asserted (151/100/135) |
| Species info, flavor text (EN/PT), evolution chains | PokeAPI `/pokemon-species/{id}` (live) | — |
| Moves, learn sets per version group | PokeAPI `/pokemon/{id}` → `moves[].version_group_details` (live) | — |
| **Pokémon types per generation (I–III)** | Curated: `src/data/history/type-changes.json` | Cross-validated 20/20 against Bulbapedia species pages (lead "Prior to Generation…" statements) + the `Category:Pokémon that have had their type changed` list; `npm run verify:history` asserts consistency with live API |
| **Move types per generation (I–III)** | Curated: same file (7 moves) | Cross-validated 7/7 against Bulbapedia "List of modified moves" §Type changes **and** PokeAPI `past_values` (6/6 spot-checked live) |
| Gen 1 type effectiveness chart | PokeAPI `/gen-1/type-chart` (live) | — |
| Gen 2/3 type charts | Curated (identical 17×17 chart) — *pending, Milestone 6* | Will be cross-checked against Bulbapedia type pages |
| TM/HM numbers per game | Curated `src/data/tms/*.json` — *pending, Milestone 5* | Will cite Bulbapedia TM/HM list pages per generation |
| **Base stats per generation (I–III)** | Curated: `src/data/gen/gen1.json`, `gen2.json`, `gen3.json`, seeded from Pokémon Showdown gen mods pinned to SHA `bb179fbf8449e3c31632bd56f671ffb4404fa6e7` | `npm run verify:stats` cross-checks all 386 gen-3 entries against PokeAPI `/pokemon/{id}` current stats: 345/386 agree exactly (two independent sources); the 41 that differ are asserted against a hardcoded, Bulbapedia-verified whitelist (Gen VI/VII stat changes); plus a hardcoded per-stat expectation table and gen1/gen2/gen3 hp/atk/def cross-consistency spot-checks |
| **Gen-3 abilities (non-hidden)** | Curated: `src/data/gen/gen3.json` `abilities[]`, seeded from the same pinned Showdown SHA | `npm run verify:abilities` cross-checks all 386 entries against PokeAPI `/pokemon/{id}` (current abilities, or `past_abilities` when a documented change applies at gen ≥ 3); named case Gengar (#94) asserted exactly `["levitate"]`; 10 species where PokeAPI's `past_abilities` has a documented gap (see below) are reported as WARN, not FAIL |

## Why curated corrections exist

PokeAPI returns **current** types only. Its historical fields are not
trustworthy for this purpose:

- `past_types` (Pokémon): empty for Gyarados despite Mega/lineage data,
  and contains nonsense entries (Clefairy listed as "normal" in Gen V).
  **Do not use.**
- `past_values` (moves): reliable. Semantics: each entry marks the
  version group **where a value changed**, storing the **old** value.
  Used as a cross-check in `verify-history.mjs`.

PokeAPI's **base stats** and **abilities** are likewise **current-only**
(latest generation), not per-generation:

- `/pokemon/{id}.stats` reflects the Pokémon's stats as of the most
  recent generation. Several Gen I–III species (mostly non-fully-evolved
  or "unloved" final evolutions) were retroactively buffed in Gen VI,
  and a few more changed in Gen VII — see `verify-stats.mjs`'s
  `EXPECTED_DIFF` whitelist (41 species) for the full, Bulbapedia-verified
  list.
- `past_abilities` (Pokémon abilities): **partially reliable, with two
  documented gaps**, found empirically while writing `verify-abilities.mjs`:
  1. An entry whose `abilities[].ability` is `null` does **not** mean
     "no ability" — it's PokeAPI's way of recording when a **hidden**
     ability slot was introduced (e.g. Bulbasaur's `generation-iv` entry
     with `ability: null, is_hidden: true` just means it had no hidden
     ability before Gen V). These must be filtered out, not treated as
     a real ability value.
  2. Entries only record the ability slot(s) that **changed** at a given
     generation cutoff — they do not repeat unchanged slots (verified on
     Shiftry #275: only slot 2's `early-bird`→`wind-rider` change is
     recorded; slot 1's `chlorophyll` is absent because it never
     changed). Resolving gen-3 abilities must therefore be done
     **per ability slot**, not by taking a past entry wholesale.
  3. A real gap: PokeAPI never records a species gaining a **brand-new**
     second non-hidden ability slot in a later generation (as opposed to
     an existing slot's value changing). 10 species (Jigglypuff family,
     Koffing/Weezing, Wingull, Pelipper, Torkoal, Feebas, Milotic) gained
     a second Gen-VI/VIII ability with no corresponding `past_abilities`
     record. `verify-abilities.mjs` reports these as **WARN**, not FAIL,
     since the seeded (single-ability) data is correct and PokeAPI simply
     has nothing to cross-check it against for the added slot.

  Named case verified live: Gengar (#94) has a `past_abilities` entry
  for `generation-vi` recording `levitate` (non-hidden) — confirming the
  "valid through this generation, old value" semantics also documented
  above for `past_values`.

## Verified corrections (Gen I–III scope)

Pokémon (all changes in Gen VI unless noted; "before" = Gen I–III types):
Clefairy, Clefable, Jigglypuff, Wigglytuff (normal), Mr. Mime (psychic),
Togepi, Cleffa, Igglybuff, Snubbull, Granbull (normal), Togetic
(normal/flying), Azumarill, Marill (water), Mawile (steel), Ralts,
Kirlia, Gardevoir (psychic), Azurill (normal), Magnemite & Magneton
(electric → electric/steel **in Gen II**).

Moves: bite (normal→dark, Gen II), gust (normal→flying, Gen II),
karate-chop (normal→fighting, Gen II), sand-attack (normal→ground, Gen II),
charm / moonlight / sweet-kiss (normal→fairy, Gen VI — i.e. **normal** in
Gen I–III).

Notable non-changes (verified, to prevent future "fixes"):
- Gyarados was **always** Water/Flying (its Mega form is Water/Dark).
- No move or Pokémon type changes occurred between Gen II and Gen III.
- Mawile (#303) debuted in Gen III already Steel — first pure Steel
  Pokémon — and only changed in Gen VI (steel/fairy).

## Adjudication rule

When Showdown (our seed source) and PokeAPI disagree on a per-generation
fact, **Bulbapedia decides** — it's the only source with explicit
per-generation history. Concretely: run the relevant `verify:*` script,
manually check every disagreement against Bulbapedia, and record the
decision in this doc (either as a whitelist/expectation-table entry in
the verify script, or as a corrections-file entry, whichever the data
shape calls for). Never resolve a disagreement by trusting one source's
default behavior — every entry in `EXPECTED_DIFF`
(`verify-stats.mjs`) and `KNOWN_UNRECORDED_SLOT_ADDITIONS`
(`verify-abilities.mjs`) was individually checked this way.

## Notable source discrepancies found

- PokeAPI `past_types` is broken (see above).
- During validation, several wrong National Dex ids were caught by the
  name-assertion in `verify-history.mjs` (e.g. #172 is Pichu, not Togepi).
  Lesson: always resolve species by name, then pin the id.
- PokeAPI `past_abilities` is only partially reliable — see the gaps
  documented above (hidden-slot-introduction `null` markers, per-slot-only
  records, and unrecorded new-slot additions). Cross-checked via
  `verify-abilities.mjs`.
- 41 Gen-3 species have base stats that differ from PokeAPI's current
  stats due to genuine Gen VI/VII buffs (not seed errors) — see
  `verify-stats.mjs`'s `EXPECTED_DIFF`.

## Maintenance

- Re-run `npm run verify:history` after editing the corrections file.
- Re-run `npm run verify:stats` / `npm run verify:abilities` after
  re-seeding `src/data/gen/*.json` or bumping the pinned Showdown SHA;
  extend `EXPECTED_DIFF` / `KNOWN_UNRECORDED_SLOT_ADDITIONS` only after
  manually confirming the new entry against Bulbapedia.
- Adding a generation: extend the corrections file + re-validate, and
  add its TM/HM data files with cited sources.
