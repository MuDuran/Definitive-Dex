# Definitive Dex

A Pokédex where **every piece of data matches the generation of the game you
select**, not the modern values. Pick a game and the whole app — types, base
stats, abilities, move power/accuracy/PP, evolution availability, sprites and
Pokédex membership itself — resolves to that game's own generation. The bug
that set the standard: Clefairy showed as Fairy in Red — it was Normal until
Gen VI.

Live at **<https://definitive-dex.vercel.app>**.

The production UI is "Field Guide" (a red-shell/blue-lens Pokédex-device look
over the same generation-accurate data): `/[locale]` (game library), `/game`
(game hub), `/pokedex` (regional dex grid), `/moves` (and `/moves/[move]` —
click any move to see every Pokémon that learns it in the selected game),
`/type-chart`, `/tms` and `/pokemon/[id]` (record page). The pre-U2 routes
(`/gen/[genId]` and its
`/moves`/`/type-chart` sub-routes, and the old opt-in `/design-preview/**`
study) permanently redirect (308) to their production equivalents above,
query string preserved — see `next.config.ts`'s `redirects()` and
`docs/HANDOFF.md`'s "U2" section for the full route map. See
`docs/UI-DRAFT.md` for the design rationale.

**U6/U7 — game badge, official icons, tooltips.** The shell's old game
`<select>` + version toggle is one compact badge (cover thumbnail, name,
generation line, version pills for a paired game, a "Change game" link
back to the library); every type appears with its official Scarlet/Violet
in-game icon (a custom `TypeSelect` listbox replaces every native type
`<select>`, since a plain `<option>` can't render an image) and every move's
damage class shows as a colored, icon-carrying pill. Hovering (or, on
touch, tapping the small ⓘ next to a move name) an ability or move name
opens a tooltip with its generation-accurate PokeAPI description (Legends:
Z-A's own moves from Bulbapedia), English-only with a note on the pt
locale, and a "text from {game}" note whenever the shown text is a
fallback from a different version group. U7 moved the badge itself out of
the shell (where it sat, easy to miss, in the tab row's corner) into each
page's own header card — right-aligned on the Hub/Moves/Type chart/TMs/
move-page headers, left-aligned as its own full-width card atop the
Pokédex, and beside the record page's dex-number line and both
"not obtainable" panels — and fixed a bug where the shell's breadcrumb
line kept showing the last-opened game's generation/region/dex on the
Games library itself.

## Scope

**Generations I–IX, 38 games**, English + pt-BR:

- **Gen I** — Red, Blue, Yellow
- **Gen II** — Gold, Silver, Crystal
- **Gen III** — Ruby, Sapphire, Emerald, FireRed, LeafGreen
- **Gen IV** — Diamond, Pearl, Platinum, HeartGold, SoulSilver
- **Gen V** — Black, White, Black 2, White 2
- **Gen VI** — X, Y, Omega Ruby, Alpha Sapphire
- **Gen VII** — Sun, Moon, Ultra Sun, Ultra Moon, Let's Go Pikachu, Let's Go Eevee
- **Gen VIII** — Sword, Shield, Brilliant Diamond, Shining Pearl, Legends: Arceus
- **Gen IX** — Scarlet, Violet, Legends: Z-A

**Forms** — regional (Alolan/Galarian/Hisuian/Paldean), Partner (Let's Go
Pikachu/Eevee), 77 alternate formes (55 switchable outside battle + 22
battle-only transformations, e.g. Rotom's five appliances, Deoxys's four
Formes, Giratina/Dialga/Palkia Origin, Kyurem's fusions, Zygarde, Rockruff/
Lycanroc, Toxtricity, Pumpkaboo/Gourgeist, Ogerpon's masks, Minior, Castform,
Aegislash, and more — see `docs/HANDOFF.md`'s M16b session record for the
full list), plus battle forms — Mega Evolution and Primal Reversion render
their own types, stats, abilities, sprite and moves, each correctly gated to
its own base form (Mega Floette only offers from Eternal Flower Floette,
Mega Meowstic from the matching gender); Gigantamax is listed per game as a
badge, since the mechanic changes none of them; DLC-gated formes (Urshifu
Rapid Strike, Calyrex's Riders, Ogerpon's masks, Terapagos, White-Striped
Basculin) carry a "requires The Teal Mask"-style badge, shown only where the
active game's own DLC applies — switchable via a per-species form picker
(`?form=<slug>`), gated per game by `verify:forms` and
`verify:form-availability`, covering the registry (270 rows), per-generation
data (gens 3–9), dex-list membership (390 modeled rows across all 24
Pokédexes), 59 curated per-game availability exceptions, Mega/Gigantamax
availability and form-aware evolutions (124 rows), keeping `verify:all` at
17 gates. **Version exclusives (M17)** — every game page discloses,
per species (and per form where a game splits by form), whether that
Pokémon is obtainable natively, exclusive to this game within its
pair/family, or trade-only (including third versions like Yellow, Crystal,
Emerald and Platinum): a detail-page banner and dex-grid chips/an
availability filter, backed by `src/data/species/version-exclusives.json`
(16 families, 879 dataset rows + 24 excluded + 4 adjudicated) and gated by
`verify:exclusives`. A few residual gaps stay documented rather than
modeled — see Known limitations below.

## Stack

Next.js 16 (App Router), React 19, Tailwind 4 (CSS-first `@theme`), next-intl
v4 (en + pt-BR), TanStack Query v5.

## How data is sourced

Every curated dataset is **seeded, committed JSON** under `src/data/` — no
runtime API calls for core data (detail pages still fetch PokeAPI live for
learnsets, flavor text and evolution chains; Legends: Z-A's move/TM/learnset
tables are the exception — they're seeded from Bulbapedia and read entirely
from committed JSON, since PokeAPI carries none of Z-A's real-time move data).
Source hierarchy, in order of authority:

1. **PokeAPI** — bulk/current source for dex lists, species info, moves.
2. **Pokémon Showdown** gen mods, pinned to a fixed commit SHA — historical,
   per-generation base stats and move values.
3. **pokemondb.net/pokedex/all** — independent third-source cross-check.
4. **Bulbapedia** — the tiebreaker whenever the sources above disagree; the
   only source with explicit per-generation history. It is also the sole
   source for Legends: Z-A's move, TM and learnset data, which PokeAPI does
   not carry at all.

Every curated dataset has a corresponding `verify:*` gate that cites which
sources it checked against. See `docs/DATA-SOURCES.md` for the full
citation trail.

## Commands

```bash
npm run dev             # development server
npm run verify:all      # all 20 QA gates — run before every commit
npm run verify:offline  # same gates, network-dependent checks skipped
npm run lint
npx tsc --noEmit
npm run build
```

Reseeders (only when refreshing upstream data):
`seed:dex`, `seed:gen`, `seed:moves`, `seed:move-rosters`,
`seed:move-overrides`, `seed:species-availability`, `seed:tms`,
`seed:type-chart`, `seed:sprites`, `seed:za-moves`, `seed:za-learnsets`,
`seed:forms` (M16 form registry + per-gen data), `seed:dex-forms` (M16
per-dex form membership), `seed:mega-availability` (M16 Mega/Primal
stone availability + Gigantamax), `seed:exclusives` (M17 version-exclusive/
trade-only species and forms, parsed from frozen Bulbapedia fixtures).
`seed:form-species` (the M14/M15
per-region form-species caveat fixtures) was **removed** this
milestone — superseded by `seed:forms`/`seed:dex-forms`.
`seed:learnset-index` (U5 move→Pokémon index, 21 by-move files, one per
turn-based version group). `fetch:official-icons` (U6 Bulbapedia Archives
type/category icons, 21 PNGs), `seed:descriptions` (U6 ability/move
tooltip text from the local PokeAPI cache, 21 move + 15 ability files),
`seed:za-move-descriptions` (U6 Legends: Z-A move descriptions from
Bulbapedia, 340 entries).

## The 20 QA gates

| Gate | Purpose |
|---|---|
| `verify:history` | Curated Gen I–III type/move-type corrections match live PokeAPI, plus a two-way completeness sweep (every PokeAPI species/move retype has a curated row or documented exemption, and vice versa) |
| `verify:dex` | Every regional Pokédex's entry count, boundaries and name set |
| `verify:sprites` | Sprite-key coverage and per-generation transparency encoding |
| `verify:stats` | Base stats cross-checked against PokeAPI + pokemondb, whitelisted diffs cited |
| `verify:abilities` | Per-generation ability sets, hidden-ability debut gen, audited slot additions |
| `verify:moves` | Move power/accuracy/PP/type/category per generation and per version group, plus Legends: Z-A's real-time move fields |
| `verify:learnsets` | Legends: Z-A's per-species level-up and TM learnsets, cross-checked against a live re-fetch (new in M15) |
| `verify:learnset-index` | The move→Pokémon index (`src/data/learnsets/by-move/<vg>.json`, 21 files): structural/domain checks, pinned per-VG totals, fixture-manifest equality, a fixed-sample consistency oracle (online: independently re-derived from a live PokeAPI `/pokemon/{id}` fetch; offline: compared against a frozen snapshot the seeder itself wrote — a drift detector, not an independent oracle), and a runtime unit-drive of `learnersForMove` (new in U5) |
| `verify:descriptions` | Ability/move tooltip text (`src/data/descriptions/{moves,abilities}/<vg>.json`, 21 move + 15 ability files, plus `src/data/descriptions/moves/legends-za.json` from Bulbapedia): structural/domain checks, coverage of every usable move/ability of every game driven through `src/lib/descriptions.ts`, pinned per-file counts, fixture-manifest equality, a fixed-sample consistency oracle (online: independent live re-fetch under a distinct cache key; offline: compared against the seeder's own local cache — a drift detector), and official type/category icon manifest/sha256/PNG-dimension checks (new in U6) |
| `verify:evolution` | Evolution method selection per game/version group, all modelled method kinds |
| `verify:tms` | TM/HM/TR rosters per game, cross-checked against a second and third source |
| `verify:type-chart` | Per-generation type-effectiveness matrices |
| `verify:capabilities` | Per-game feature flags (abilities/TMs/HMs/TRs/held items) match the data |
| `verify:dex-routing` | Game/dex resolution helpers (`resolveGame`, `resolveDex`, `gameQuery`) |
| `verify:availability` | Per-game species/move roster resolvers (national cap, closed dex, curated sets) |
| `verify:seeders` | Every seeder still runs and produces no orphaned/stale output |
| `verify:forms` | Form registry (270 rows: 58 regional / 2 partner / 77 alternate, 22 of them battle-only / 97 mega / 2 primal / 34 gigantamax) and per-generation form data (gens 3–9), independently re-derived against live PokeAPI/Showdown, Legends: Arceus/Z-A game-scoped overrides and Bulbapedia fixtures (new in M16, extended M16b) |
| `verify:form-availability` | Per-dex form membership (390 modeled rows across all 24 Pokédexes), per-game availability exceptions, Mega/Primal/Gigantamax availability and the curated form-evolutions table (124 rows), each independently re-parsed from frozen Bulbapedia fixtures (new in M16, extended M16b) |
| `verify:exclusives` | Per-game version-exclusive/trade-only species and forms (16 families, 879 dataset rows + 24 excluded + 4 adjudicated), independently re-parsed from frozen Bulbapedia/Serebii/PokeAPI-encounter fixtures, cross-checked against `existsInGame`, the mega-availability correction and the form registry (new in M17; extended M17c) |
| `verify:preview` | The production Field Guide shell (`src/app/[locale]/**`, `src/components/design-preview/**`): `preview.*` i18n key parity between `messages/en.json`/`pt.json`; a leftover inline `pt ? …` ternary or `locale === "pt"` comparison (outside the typed locale-normalization idiom); a real TypeScript-parser AST sweep of every JSX text node and `aria-label`/`placeholder`/`alt`/`title` string-literal attribute for hardcoded UI copy outside a small proper-noun/symbol allow-list (catches a translation call replaced by a literal string, not just the ternary shape); the client/server bundle-size boundary (no client component imports `@/lib/forms`, `@/lib/exclusives` or raw `src/data` JSON); the game-aware `primaryFormForDexInGame` call site; the Moves-tab route/wiring and its `EvolutionChainView` `artwork="official"` call site; the 38-game/51-dex-context contract (regional numbering, historical types, machine/move lookups, the four Gen V/VI Fairy-retype boundaries); game-cover/device asset completeness; and (U2) a sweep of the whole `src/app/[locale]` tree (including the `[...rest]` catch-all) for no stray `/design-preview` route string, no `robots: index:false` left on a route, `preview.meta.*` free of draft/design wording, `next.config.ts`'s three redirects, the `gen/**` redirect stubs, and the D5 parity additions (dex availability filter/chips on `FieldGuide`, `MoveCatalog`'s `min-h-11` controls) |

`verify:all` runs all 20 in order and prints a PASS/FAIL/SKIP summary;
`verify:offline` forwards `--offline` so network-dependent checks are
skipped rather than failed.

## Hosted assets

Besides `public/game-covers/` (see `docs/GAME-COVERS.md`), the type picker
and move-category badges use 21 official Bulbapedia Archives icons —
18 Scarlet/Violet in-game type symbols and 3 move-category glyphs — hosted
locally under `public/type-icons/`/`public/category-icons/` with full
provenance recorded in `public/official-icons-manifest.json` and
`docs/OFFICIAL-ICONS.md` (same no-license-asserted caveat as the game
covers).

## Known limitations

- **Alternate and battle-only formes with distinct data now render fully
  (M16b).** Rotom, Wormadam, Deoxys, Giratina, Shaymin, Kyurem, Zygarde,
  Rockruff/Lycanroc, Toxtricity, Meowstic/Indeedee/Basculegion/Oinkologne's
  gender formes, Pumpkaboo/Gourgeist, Ogerpon's masks, Castform,
  Aegislash, Minior, Wishiwashi, Mimikyu, Cramorant, Eiscue, Morpeko,
  Zacian/Zamazenta's Crowned formes, Urshifu, the Therian formes, Palafin,
  Squawkabilly, Gimmighoul, Terapagos, Necrozma's fusions, Calyrex and
  others each have their own per-game types/stats/abilities/sprite/moves.
  What's left: cosmetic-by-decision exclusions (Arceus/Silvally/Genesect
  type formes, Eternatus's Eternamax, Gigantamax/G-Max moves — no data
  changes, same treatment as Terastal), Pumpkaboo/Gourgeist's Legends: Z-A
  trade-evolution availability (undetermined whether ordinary trading
  works in that game at all), and a handful of small UI/i18n/data
  gaps: nature names render as English proper nouns in both locales by
  design (a `natures.<slug>` i18n key is required and gated, not merely
  disclosed); DLC pack names (`forms.dlcBadge.*`, `tms.dlcMegaDimension`)
  are English proper nouns in pt-BR too, by design — Bulbapedia's own
  "In other languages" tables for all five DLC packs carry no Brazilian
  Portuguese name, a cited and gated fact (M18-3), not an oversight; and
  ~15 `blueberry`-pokédex dex-forms rows omit an explicit `"base"` entry for
  species whose Kantonian form the dex genuinely carries (the resolver's
  plain-pokédex-membership fallback already covers for this correctly —
  it's a data-hygiene note, not a live bug).
  See `docs/HANDOFF.md`'s M16b session record for the full list
  of residual gaps and the M17 notes.
- **Legends: Z-A's alternate-form learnsets are now fully split per
  form** (M16b closed all 5 species the base-form-only caveat used to
  cover — Female Meowstic, Female Indeedee, Low Key Toxtricity, Hoopa
  Unbound, Eternal Flower Floette — plus Rotom's five appliances, which
  had a live, undisclosed M16 data bug: base Rotom's Z-A page previously
  showed all five appliance-exclusive moves at level 1).
- **Legends: Arceus Agile/Strong Style power and accuracy are not shown** —
  only Standard Style values.
- **Legends: Arceus move-shop (tutor) coverage is limited to what PokeAPI
  records** — verified live against all 242 Hisui species, only 20 have any
  tutor-move data.
- **Brilliant Diamond/Shining Pearl's Gen V+ additional evolution paths
  are not listed** (e.g. Milotic via Prism Scale) — only the Gen ≤ IV
  method each species already had.
- **Legends: Arceus sprites are the default (national) art** — PokeAPI has
  no dedicated Legends: Arceus sprite bucket. Legends: Z-A has none either
  and falls through the same way; the same is true of every non-base form
  outside the four games with real PokeAPI form-art buckets (X/Y,
  Omega Ruby/Alpha Sapphire, Ultra Sun/Ultra Moon, Scarlet/Violet).
- **PokeAPI's Scarlet/Violet Pokédex text exists only for the 120 Gen IX
  native species (#906–1025).** Every earlier-generation species shown
  under Scarlet or Violet falls back to another game's flavor-text entry,
  and the page states plainly which game's entry it's showing. Legends:
  Z-A has no Pokédex flavor text in PokeAPI at all — every species falls
  back the same way.
- **Legends: Z-A's moves are real-time, not turn-based**: no accuracy or
  PP exist in that game, and the move catalog, TM list and move table show
  Z-A's own power, duration, cooldown, wind-up/execution frames and range
  instead. Plus (+1000) and Rogue (+2000) move variants are not shown, only
  the 340 Standard-row moves.
- **Gigantamax is a badge and list only** — no type/stat/ability change
  (true to how the mechanic actually works) and no G-Max Move data.
- **Some Mega Stones are event/Mystery-Gift-only** (Legends: Z-A's
  Diancite, Mewtwonite X, Mewtwonite Y are flagged `mysteryGift: true` in
  the data) **without a distinct UI treatment** — they render the same
  as an ordinarily-purchasable stone.
- **`form-evolutions.json` discloses 31 of its 99 rows as `inferred`** —
  extended to a game (usually Let's Go Pikachu/Eevee or Legends: Z-A)
  whose own Bulbapedia page doesn't explicitly name that game, on the
  reasoning that an unbranched, undisputed mechanic with no documented
  game-specific override should carry over unchanged. Whether ordinary
  trade evolution works at all in Legends: Z-A is explicitly left
  undetermined rather than guessed at — no trade-kind row is extended to
  that game.
- **`registry.json`'s `zaDebut` field (base-game vs. Mega Dimension DLC
  debut) is seeded but not yet read by any resolver or UI component.**
- **TM labels are stored and displayed as two-digit `TM01`..`TM229`**,
  matching PokeAPI's own machine slugs exactly — Scarlet/Violet's in-game
  UI displays them as three-digit `TM001` and up, which this project does
  not reproduce.
- **The pt-BR terms "Estilo Ágil" / "Estilo Forte" / "Loja de movimentos"**
  (Agile Style / Strong Style / Move shop) are translated but not
  verified against an official Portuguese localization. The same is true
  of every pt-BR string introduced for Legends: Z-A's real-time move
  mechanics (duration, cooldown, wind-up/execution frames, range) — there
  is no official Portuguese localization of that game to check against yet.
- **Version-exclusive/trade-only data (M17) is fully live** — a detail-page
  banner and dex-grid chips/an availability filter, per game, in both
  locales; Legends: Arceus and Legends: Z-A render neither (no
  pair/family, so the concept doesn't apply). Deliberately **not
  modeled**, per Bulbapedia's own table scope: Gigantamax raid exclusives
  (a Max Soup obtained from either game's Expansion Pass removes the
  exclusivity entirely, and Gigantamax itself is out of scope since M16);
  Totem-sized Pokémon (a cosmetic size variant, not a species/form fact);
  "wild-only" exclusives documented only in a table's prose bullets (e.g.
  wild Ninetales being Sword-only while Vulpix is in both games; the
  Black/White Cottonee-Whimsicott-vs-Petilil-Lilligant swap; Gold/Silver's
  Ekans/Sandshrew Game Corner swap) — recorded verbatim in each family's
  `notes[]`, never modeled as a row; in-game trade / Max Raid / Tera Raid
  / Dynamax Adventure / Jacq-trade / breeding workarounds that let a game
  reach its own "missing" species (recorded as a cited
  `encounterException` on the affected row, not a change to the row's own
  exclusivity fact); Japanese-only Blue and Green (unregistered games);
  and every spin-off/anime section of Bulbapedia's page. Four adjudicated
  rows exist despite having no Bulbapedia table row of their own: Gulpin/
  Swalot in Scarlet/Violet, because the table's own prose bullet states
  the fact directly, and Huntail/Gorebyss unobtainable in Platinum
  (M17c), adjudicated from each species's own Bulbapedia page since no
  table row or bullet exists for them — see `docs/DATA-SOURCES.md`'s M17
  section.
- **Basculin's version-exclusivity chip doesn't name the form it's about.**
  The detail-page banner correctly names the default form ("Basculin ·
  Standard Form cannot be obtained…"), but the dex-grid chip renders the
  bare "{game} only"/"Trade only" text with no form qualifier, and the
  page's own `<h1>` always shows the bare species name — a player who has
  only seen the grid chip has no on-page signal that the fact concerns
  Basculin's default form specifically, not the species as a whole. See
  `docs/HANDOFF.md`'s M17 session record.

## Credits

Data from [PokeAPI](https://pokeapi.co) and
[Bulbapedia](https://bulbapedia.bulbagarden.net). Background wallpaper by
温負 (<https://alphacoders.com/author/view/62057>), used as fan art without
an explicit licence — see `docs/HANDOFF.md`'s Design section. This project
is not affiliated with, endorsed by, or sponsored by Nintendo, Game Freak,
Creatures Inc., or The Pokémon Company.
