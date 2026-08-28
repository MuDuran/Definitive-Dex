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

## Why curated corrections exist

PokeAPI returns **current** types only. Its historical fields are not
trustworthy for this purpose:

- `past_types` (Pokémon): empty for Gyarados despite Mega/lineage data,
  and contains nonsense entries (Clefairy listed as "normal" in Gen V).
  **Do not use.**
- `past_values` (moves): reliable. Semantics: each entry marks the
  version group **where a value changed**, storing the **old** value.
  Used as a cross-check in `verify-history.mjs`.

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

## Notable source discrepancies found

- PokeAPI `past_types` is broken (see above).
- During validation, several wrong National Dex ids were caught by the
  name-assertion in `verify-history.mjs` (e.g. #172 is Pichu, not Togepi).
  Lesson: always resolve species by name, then pin the id.

## Maintenance

- Re-run `npm run verify:history` after editing the corrections file.
- Adding a generation: extend the corrections file + re-validate, and
  add its TM/HM data files with cited sources.
