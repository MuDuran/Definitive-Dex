# Definitive Dex

A Pokédex where **every piece of data matches the generation of the game you
select**, not the modern values. Pick a game and the whole app — types, base
stats, abilities, move power/accuracy/PP, evolution availability, sprites and
Pokédex membership itself — resolves to that game's own generation. The bug
that set the standard: Clefairy showed as Fairy in Red — it was Normal until
Gen VI.

Live at **<https://definitive-dex.vercel.app>**.

## Scope

**Generations I–VIII, 34 games**, English + pt-BR:

- **Gen I** — Red, Blue, Yellow
- **Gen II** — Gold, Silver, Crystal
- **Gen III** — Ruby & Sapphire (one combined entry), Emerald, FireRed, LeafGreen
- **Gen IV** — Diamond, Pearl, Platinum, HeartGold, SoulSilver
- **Gen V** — Black, White, Black 2, White 2
- **Gen VI** — X, Y, Omega Ruby, Alpha Sapphire
- **Gen VII** — Sun, Moon, Ultra Sun, Ultra Moon, Let's Go Pikachu, Let's Go Eevee
- **Gen VIII** — Sword, Shield, Brilliant Diamond, Shining Pearl, Legends: Arceus

Generation IX (Scarlet/Violet) and per-form data (regional forms rendered at
their own type/stat/sprite level) are the two remaining milestones.

## Stack

Next.js 16 (App Router), React 19, Tailwind 4 (CSS-first `@theme`), next-intl
v4 (en + pt-BR), TanStack Query v5.

## How data is sourced

Every curated dataset is **seeded, committed JSON** under `src/data/` — no
runtime API calls for core data (detail pages still fetch PokeAPI live for
learnsets, flavor text and evolution chains). Source hierarchy, in order
of authority:

1. **PokeAPI** — bulk/current source for dex lists, species info, moves.
2. **Pokémon Showdown** gen mods, pinned to a fixed commit SHA — historical,
   per-generation base stats and move values.
3. **pokemondb.net/pokedex/all** — independent third-source cross-check.
4. **Bulbapedia** — the tiebreaker whenever the sources above disagree; the
   only source with explicit per-generation history.

Every curated dataset has a corresponding `verify:*` gate that cites which
sources it checked against. See `docs/DATA-SOURCES.md` for the full
citation trail.

## Commands

```bash
npm run dev             # development server
npm run verify:all      # all 13 QA gates — run before every commit
npm run verify:offline  # same gates, network-dependent checks skipped
npm run lint
npx tsc --noEmit
npm run build
```

Reseeders (only when refreshing upstream data):
`seed:dex`, `seed:gen`, `seed:moves`, `seed:move-rosters`,
`seed:move-overrides`, `seed:species-availability`, `seed:tms`,
`seed:type-chart`, `seed:sprites`, `seed:form-species`.

## The 13 QA gates

| Gate | Purpose |
|---|---|
| `verify:history` | Curated Gen I–III type/move-type corrections match live PokeAPI |
| `verify:dex` | Every regional Pokédex's entry count, boundaries and name set |
| `verify:sprites` | Sprite-key coverage and per-generation transparency encoding |
| `verify:stats` | Base stats cross-checked against PokeAPI + pokemondb, whitelisted diffs cited |
| `verify:abilities` | Per-generation ability sets, hidden-ability debut gen, audited slot additions |
| `verify:moves` | Move power/accuracy/PP/type/category per generation and per version group |
| `verify:evolution` | Evolution method selection per game/version group, all modelled method kinds |
| `verify:tms` | TM/HM/TR rosters per game, cross-checked against a second and third source |
| `verify:type-chart` | Per-generation type-effectiveness matrices |
| `verify:capabilities` | Per-game feature flags (abilities/TMs/HMs/TRs/held items) match the data |
| `verify:dex-routing` | Game/dex resolution helpers (`resolveGame`, `resolveDex`, `gameQuery`) |
| `verify:availability` | Per-game species/move roster resolvers (national cap, closed dex, curated sets) |
| `verify:seeders` | Every seeder still runs and produces no orphaned/stale output |

`verify:all` runs all 13 in order and prints a PASS/FAIL/SKIP summary;
`verify:offline` forwards `--offline` so network-dependent checks are
skipped rather than failed.

## Known limitations

- **Regional forms are species-level until M16.** Hisuian and Galarian
  forms (e.g. Hisuian Growlithe, Galarian Farfetch'd) render the base
  form's types/stats/abilities/sprite; affected species carry an on-page
  caveat banner naming the gap.
- **Legends: Arceus Agile/Strong Style power and accuracy are not shown** —
  only Standard Style values.
- **Legends: Arceus move-shop (tutor) coverage is limited to what PokeAPI
  records** — verified live against all 242 Hisui species, only 20 have any
  tutor-move data.
- **Brilliant Diamond/Shining Pearl's Gen V+ additional evolution paths
  are not listed** (e.g. Milotic via Prism Scale) — only the Gen ≤ IV
  method each species already had.
- **Legends: Arceus sprites are the default (national) art** — PokeAPI has
  no dedicated Legends: Arceus sprite bucket.
- **Galar-form species have no learnset redirect.** 19 species (Meowth,
  Slowpoke, Farfetch'd, Corsola, Darmanitan, and others whose Galarian
  form is reachable in Sword/Shield) render their Kantonian/Unovan base
  form's types, stats, abilities, sprite **and moves** — unlike Legends:
  Arceus's Hisuian forms, there is no move-table redirect for Galar today.
- **The pt-BR terms "Estilo Ágil" / "Estilo Forte" / "Loja de movimentos"**
  (Agile Style / Strong Style / Move shop) are translated but not
  verified against an official Portuguese localization.

## Credits

Data from [PokeAPI](https://pokeapi.co) and
[Bulbapedia](https://bulbapedia.bulbagarden.net). Background wallpaper by
温負 (<https://alphacoders.com/author/view/62057>), used as fan art without
an explicit licence — see `docs/HANDOFF.md`'s Design section. This project
is not affiliated with, endorsed by, or sponsored by Nintendo, Game Freak,
Creatures Inc., or The Pokémon Company.
