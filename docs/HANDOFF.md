# Handoff — Generation-Accurate Pokédex

Status as of 2026-08-28. Branch `master`, 28 commits, working tree clean,
`npm run verify:all` green (8 gates).

## What this project is

A Pokédex where **every piece of data matches the generation of the game you
select**, not the modern values. You pick a game (`?game=red` … `?game=leafgreen`)
and the whole app resolves to that game's generation: types, base stats,
abilities, move power/accuracy/PP, evolution availability, sprites and the
Pokédex membership itself.

That is the entire differentiator. The bug that set the standard: Clefairy
showed as Fairy in Red — it was Normal until Gen VI.

**Stack:** Next.js 16 (App Router, typed routes, `src/proxy.ts` instead of
middleware), React 19, Tailwind 4 (CSS-first `@theme`), next-intl v4 (en +
pt-BR), TanStack Query v5. Scope: Generations I–III, 10 games.

## Non-negotiable working rules

1. **Every data surface must match its generation's spec.** If you add a
   surface, ask what it looked like in Gen I/II/III before shipping it.
2. **Multi-source validation.** Source hierarchy (see `docs/DATA-SOURCES.md`):
   PokeAPI (bulk/current) → Pokémon Showdown gen mods (historical, pinned SHA
   `bb179fbf8449e3c31632bd56f671ffb4404fa6e7`) → `pokemondb.net/pokedex/all`
   (third source) → **Bulbapedia is the primary tiebreaker**
   (`https://bulbapedia.bulbagarden.net/wiki/Browse:Pokédex`).
   **Every curated dataset needs a `verify:*` gate citing its sources.**
3. **Implementation is delegated to Sonnet 5 subagents** for cost. The main
   session orchestrates: writes scoped prompts with explicit file ownership,
   reviews each diff, re-runs the gates itself, and commits.

## Architecture in one pass

```
src/data/        seeded, committed JSON — no runtime API calls for core data
  dex/           kanto | original-johto | hoenn  (per-GAME dex, entry numbers)
  gen/           gen1 | gen2 | gen3  (base stats; gen1 has the single `spc`)
  moves/         gen1 | gen2 | gen3  (power/accuracy/pp/type/damageClass)
  sprites/       one file per game sprite set + default.json
  history/       curated corrections: type-changes.json, move-overrides.json
  tms/           per-version-group TM/HM lists; FRLG has 7 HMs
src/lib/         pure resolvers over that data (the "as of gen N" layer)
  history.ts     pokemonTypesForGen / moveTypeForGen
  gen-data.ts    statsForGen / abilitiesForGen  (abilities null before gen 3)
  gen-mechanics.ts GEN_MAX_SPECIES, existsInGen, damageClassForGen
  moves.ts       moveForGen        evolution.ts  filterChainForGen
  sprites.ts     spriteForGame     dex.ts / games.ts  registries
  tms.ts         tmsForGame / machineForMove
scripts/         seed-*.mjs (regenerate data) + verify-*.mjs (QA gates)
```

**The pattern to copy for any new dataset:** `seed → resolver → verify script → doc row`.

### Gen-accuracy rules already encoded
- Gen 1 has 5 stats (single **Special**); Gens 2–3 have 6.
- Abilities do not exist before Gen 3; the Gen-3 set excludes any ability
  introduced later (89 species were affected — Clefairy has no Magic Guard).
- Physical/special split is by **type** before Gen 4, never by move.
- Evolution chains prune future-gen species and **re-root** when a baby
  pre-evolution didn't exist yet (Pikachu is the Gen 1 root, not Pichu).
- Each game's Pokédex includes returning species: Kanto 151 / Original Johto
  251 / Hoenn 202. Onix is Johto **#062** in Gold.
- Gen 1/2 use the `transparent/` sprite variants (the defaults are opaque white).
- Each game has 50 TMs; HMs are 5 (Gen I), 7 (Gen II), 8 (Gen III) — **except
  FireRed/LeafGreen, which has only 7 HMs, no HM08 Dive** (RS/Emerald-only;
  no deep water to use it in FR/LG).

### Known source traps (all documented in `docs/DATA-SOURCES.md`)
- PokeAPI `past_types` is **broken** — do not use it.
- PokeAPI current stats/abilities are **not** per-generation.
- PokeAPI `past_abilities` never records ability-slot *additions*.
- Showdown does not strip later-gen abilities from its data files (its battle
  validator does that), so it shares the same blind spot.
- PokeAPI backfills recent nerfs over history (Rest's PP, Luster Purge's power)
  — 18 such disputes were adjudicated against Bulbapedia and are pinned in
  `src/data/history/move-overrides.json` with citations.
- PokeAPI `/machine` reports a firered-leafgreen HM08 (Dive) record even
  though FR/LG never distributes it — Gen III's ROM item tables are shared
  across the generation. Curated out via `EXCLUDES` in `scripts/seed-tms.mjs`,
  adjudicated against Bulbapedia "List of TMs and HMs (Generation III)".

## Remaining work

### Milestone 6 — Move catalog + type chart
Searchable move list per game (data already seeded — `src/data/moves/*`, so this
is mostly UI), plus the per-generation type effectiveness chart. **Gen 1's chart
is 15×15 with its own quirks** (no Dark/Steel; Ghost does 0× vs Psychic due to
the famous bug; Bug vs Poison is 2× in Gen 1 only); Gens 2–3 share a 17×17
chart. Source: PokeAPI `/type/{id}` exposes `damage_relations` plus
`past_damage_relations` — validate against Bulbapedia. `nav.moves` and
`nav.typeChart` keys exist.

### Milestone 7 — Polish + deploy
- Header nav actually linking to the dex/TM/moves/type-chart sections.
- Evolution **item names are not translated** ("Thunder Stone" shows in PT).
- Consider SSR prefetch (`HydrationBoundary`) for the detail page; currently
  client-fetched with a 24h `staleTime`.
- `firered-leafgreen` sprite data is sparse upstream; the same-generation
  fallback covers it, but a nicer source could be found.
- Deploy (Vercel is the natural target).

## Commands

```bash
npm run dev            # develop
npm run verify:all     # 8 QA gates — run before every commit
npm run build          # must stay green
```

Individual gates: `verify:history` `verify:dex` `verify:sprites` `verify:stats`
`verify:abilities` `verify:moves` `verify:evolution` `verify:tms`.
Reseeders (only when refreshing upstream data): `seed:dex` `seed:gen`
`seed:moves` `seed:sprites` `seed:tms`.

## Design

`docs/DESIGN.md` is the contract. Light "Pokédex device" palette — red shell,
white panels, pale screen plates, blue accents, black bezel, gray structure —
with tokens declared once in `src/app/globals.css` under `@theme`.
**No component may contain a hex value or a default Tailwind palette class**
(`zinc-*`, `red-*`, …); use the semantic utilities (`bg-surface`, `text-ink-muted`,
`border-line`, `bg-brand`). Every sprite belongs inside a `.screen` plate — the
Gen I/II art was drawn for the Game Boy's pale screen.

The background wallpaper is by **温負**
(<https://alphacoders.com/author/view/62057>), credited in the footer. The
10 MB original stays local and gitignored; `public/` carries the downscaled
copies. Note it is fan art used without an explicit licence — replace it if the
project is ever distributed commercially.

## Verification expectations

A change is done when: `npm run lint`, `npx tsc --noEmit`, `npm run build` and
`npm run verify:all` are all green — **and** the relevant pages have been
checked in a browser. Several real bugs in this project (Clefairy's Gen-4
ability, the white sprite backgrounds) were invisible to the scripts and only
surfaced by looking at the page.
