# Handoff — Generation-Accurate Pokédex

Status as of 2026-08-29. Branch `master`, 39 commits, working tree clean,
`npm run verify:all` green (10 gates). **Deployed and live:**
<https://definitive-dex.vercel.app>. **Phase 2 (Gens IV–IX, all games) is
now in progress** — Milestone 8 (foundation) shipped.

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
  type-chart/    gen1 | gen2 | gen3  (sparse attacker→defender→multiplier maps)
src/lib/         pure resolvers over that data (the "as of gen N" layer)
  history.ts     pokemonTypesForGen / moveTypeForGen
  gen-data.ts    statsForGen / abilitiesForGen  (abilities null before gen 3)
  gen-mechanics.ts GEN_MAX_SPECIES, existsInGen, damageClassForGen
  moves.ts       moveForGen / movesForGen  evolution.ts  filterChainForGen
  sprites.ts     spriteForGame     dex.ts / games.ts  registries
  tms.ts         tmsForGame / machineForMove
  type-chart.ts  typesForGen / effectiveness
  games.ts       Game.pokedexes[] (multi-dex), GameCapabilities /
                 gameHasAbilities (per-game feature gates)
  use-game-context.ts  useGameContext hook (game/gen from the route + query),
                       extracted from GameSelector so GenNav can share it
scripts/         seed-*.mjs (regenerate data) + verify-*.mjs (QA gates)
  lib/gen-config.mjs  single per-gen table (species/move caps, Showdown SHA
                       + chain) adopted by seeders and verifiers
src/app/[locale]/gen/[genId]/moves/        move catalog page (search, type +
                                            damage-class filters, 50/page)
src/app/[locale]/gen/[genId]/type-chart/   per-gen type-effectiveness matrix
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
- Gen 1's type chart has its own quirks, encoded in `src/data/type-chart/gen1.json`:
  15 types (no Dark/Steel), Ghost→Psychic 0× (the famous bug), Bug→Poison 2×,
  Poison→Bug 2×, Ice→Fire 1×. Gens 2–3 share an identical 17×17 chart.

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

Phase 1 (Gens I–III, 10 games) is complete and live at
<https://definitive-dex.vercel.app>, auto-deploying on every push to `main`.
Standing Phase-1 caveats:

- **SSR prefetch (`HydrationBoundary`) for the detail page** — skipped; the
  client fetch with a 24h `staleTime` stays. Revisit only if detail-page SEO
  ever matters.
- **A better `firered-leafgreen` sprite source** — skipped; the
  same-generation fallback stays (upstream data for that pairing is sparse).
- Known pre-existing nit, small and tracked, not a blocker: at a 375px
  viewport the header's control cluster can slightly overflow (~427px
  scroll width).
- The wallpaper's licence — see Design section below — if the project is
  ever distributed commercially.

### Phase 2 — Gens IV–IX, all games

One milestone per generation, foundation-first. Decisions: widen
`GENERATIONS` incrementally per milestone (not all at once); a multi-dex tab
strip drives selection off `Game.pokedexes[]`; the Gen 9 TM list ships full
post-DLC; Pokémon forms stay species-level (no per-form data split) until
M16.

- **M8 — Foundation (shipped, `de66774` + `5a6372c`).** `Game.pokedex` →
  `pokedexes[]`; `GameCapabilities` + `gameHasAbilities` gate per-game
  features; abilities now `{name, isHidden}[]` (`gen3.json` migrated
  value-identically, Hidden badge dormant); `abilitiesForGen` is
  table-driven; `TmEntry.kind` gains `"tr"` (tm→tr→hm order);
  `scripts/lib/gen-config.mjs` is the single per-gen table; `seed-moves`
  gains a dormant gen≥4 real-damage-class branch; network verify gates gain
  `--offline` with run/skipped summaries; new gate 10, `verify-capabilities`
  (brace-parses `GAMES`, mutation-tested).
- **M9 — Gen IV** (Diamond/Pearl/Platinum, HeartGold/SoulSilver).
- **M10 — Gen V** (Black/White, Black 2/White 2).
- **M11 — Gen VI** (X/Y, Omega Ruby/Alpha Sapphire).
- **M12 — Gen VII** (Sun/Moon, Ultra Sun/Ultra Moon).
- **M13 — Gen VIII** (Sword/Shield).
- **M14 — Gen IX base** (Scarlet/Violet).
- **M15 — Gen IX DLC close-out** (full post-DLC TM list).
- **M16 — Regional forms**, once all nine generations exist: forms move off
  the species-level model to their own per-form data.

## Commands

```bash
npm run dev            # develop
npm run verify:all     # 10 QA gates — run before every commit
npm run verify:offline # same gates, network-dependent checks skipped (see summary)
npm run build          # must stay green
```

Individual gates: `verify:history` `verify:dex` `verify:sprites` `verify:stats`
`verify:abilities` `verify:moves` `verify:evolution` `verify:tms`
`verify:type-chart` `verify:capabilities`.
Reseeders (only when refreshing upstream data): `seed:dex` `seed:gen`
`seed:moves` `seed:sprites` `seed:tms` `seed:type-chart`.

### Deployment

Vercel (Hobby plan), GitHub-connected — pushes to `main` auto-deploy. Serverless
functions are pinned to `gru1` (São Paulo) via `vercel.json`'s `regions` field
(commit `1d5a8db`), confirmed in production via the `x-vercel-id` response
header. Live at <https://definitive-dex.vercel.app>.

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
