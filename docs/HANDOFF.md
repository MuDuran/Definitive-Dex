# Handoff — Generation-Accurate Pokédex

Status as of 2026-08-30. Branch `main` (not `master` — the doc said so for a
while), working tree clean, `npm run verify:all` green (10 gates, 2958
checks). **Deployed and live:** <https://definitive-dex.vercel.app>, though
the M9 commits below are LOCAL ONLY and not yet pushed. **Phase 2 (Gens
IV–IX, all games) is in progress** — M8 (foundation) and M9a–M9c (Gen IV)
shipped; Generation IV is playable in the app.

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
pt-BR), TanStack Query v5. Scope: Generations I–IV, 15 games.

## Non-negotiable working rules

1. **Every data surface must match its generation's spec.** If you add a
   surface, ask what it looked like in each supported generation before
   shipping it.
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
- **M9 — Gen IV** (Diamond/Pearl/Platinum, HeartGold/SoulSilver): dexes
  original-sinnoh 151 / extended-sinnoh 210 / updated-johto 256; TMs 92/8
  per group; sprites keys diamond-pearl, platinum, heartgold-soulsilver;
  chart gen4 ≡ gen3; new evolution methods (location, gender,
  physical-stats, party-species…).
- **M10 — Gen V** (Black/White, Black 2/White 2): hidden abilities debut
  (isHidden goes live; Dream World waves adjudicated in a new
  `history/ability-overrides.json`); dexes original-unova 156 /
  updated-unova 301; TMs 95/6; sprites key black-white (B2W2 maps to it).
- **M11 — Gen VI** (X/Y, ORAS): **multi-dex tab strip lands** (X/Y =
  kalos-central 153 / kalos-coastal 153 / kalos-mountain 151;
  ORAS = updated-hoenn 211); **new 18-type chart** (Fairy; Steel loses
  Dark/Ghost resists — constant gen 6→9); Fairy retypings added to
  `history/type-changes.json` (verify-history already has CHANGE_VG 6);
  TMs 100/5.
- **M12 — Gen VII** (Sun/Moon, USUM, **Let's Go P/E**): capabilities go
  live — LGPE has no abilities/held items, TMs 01–60; alola dexes
  original-alola 302 / updated-alola 403, letsgo-kanto 153; TMs 100/0
  (verify must allow hm:0); sprites key ultra-sun-ultra-moon (S/M maps to
  it, LGPE → default).
- **M13 — Gen VIII part 1** (Sword/Shield + DLC): TRs debut (100 TM +
  100 TR); dexes galar 400 / isle-of-armor 211 / crown-tundra 210 as tabs;
  sprites fall through to default.json from here on.
- **M14 — Gen VIII part 2** (BDSP + **Legends Arceus**): BDSP =
  original-sinnoh dex, TMs 100/8 (VG brilliant-diamond-and-shining-pearl);
  PLA = hisui 242, region hisui, capabilities {no abilities/TMs/held
  items}, PLA evolution overrides (Wyrdeer, Basculegion, Ursaluna…), Hisui
  species-level caveat banner.
- **M15 — Gen IX** (Scarlet/Violet + DLC): final widening to
  GENERATIONS=[1..9]; dexes paldea 400 / kitakami 200 / blueberry 243 as
  tabs; NATIONAL_MAX 1025; **full post-DLC TM list (TM001–229)**; gen 9
  stats = Showdown head at the pinned SHA (CHAIN gains a gen9 head layer).
- **M16 — Regional forms + final polish** (confirm scope with the user
  first): per-form data (pokemon ids 10000+) for hisui/alola/galar/paldea
  dexes + LGPE partner forms, verify-forms gate, caveat banners removed.

### Where we stopped (2026-08-30, end of session)

**M9a, M9b and M9c are shipped and committed locally — NOT pushed.**
`main` auto-deploys to production, so pushing is a deliberate decision.
10 gates green, 2958 checks. Generation IV is live in the app: all five
games selectable, all three dexes, stats, abilities, moves, TMs, sprites
and the type chart.

Commits, oldest first: `c3fd1c3` dexes · `81ebb6d` TM/HM adjudication +
rotted citations · `2e6084d` exhaustive dispatch · `e541751` stats +
abilities · `13385d1` moves + the physical/special split · `e113463`
TM/HM data · `60c3244` sprites + type chart + NATIONAL_MAX 493 ·
plus the flip.

**M9d is the next action** — Gen IV evolution method kinds (location,
gender, physical-stats, party-species, weather, trade-with-item…) and
their `items.*` i18n. Today an unmodelled method degrades gracefully to
"Special condition" (verified in-browser: Magneton → Magnezone), so this
is a completeness gap, not a bug.

**Known gap, needs a product decision (new in Gen IV).** Seven species
have complete data but no route to a detail page: Heatran (485),
Regigigas (486), Cresselia (488), Phione (489), Darkrai (491), Shaymin
(492) and Arceus (493) — `/pokemon/493` 404s. This is NOT a data bug:
Bulbapedia states plainly that "seven Generation IV Pokémon are still
excluded from the Sinnoh Pokédex in Pokémon Platinum", and those are
exactly these seven. They carry a National Dex number only, and this app
models per-game regional dexes. Gens I–III had no such case (their three
dexes cover all 386 species between them), so this is the first time the
app holds data it cannot display. Options: a National-dex fallback route,
a "not in this game's Pokédex" page, or accept it. Not decided.

Historical note — the original M9 plan below was written before the work
and two of its assumptions turned out to be wrong (the "92/8/0" TM/HM
counts, and the claim that compile breaks alone would surface every
unfed surface — the `if (gen === N)` chains compiled clean and returned
null silently, which is why `2e6084d` converted them to exhaustive
`Record<Generation, …>` lookups first). Kept for context:

1. **M9a**: `GENERATIONS = [1,2,3,4]` in `src/lib/games.ts` + fix every
   compile break it causes (that's the deliberate checklist); 5 new GAMES
   entries (diamond, pearl, platinum, heartgold, soulsilver — VG ids 8/9/10,
   Region "sinnoh"); seed the 3 dexes (extend `seed-dex.mjs` POKEDEXES +
   `gen-config.mjs` GEN_MAX_SPECIES[4]=493); extend verify-dex; i18n keys
   needed for the build (games.*, home.gen.4/desc.4, region.sinnoh).
2. **M9b**: `gen4.json` stats+abilities (Showdown gen4 mod overlay via
   seed-gen-data; abilities filtered to intro-gen ≤ 4, all isHidden:false)
   + `moves/gen4.json` (GEN_MAX_MOVE_ID[4]=467 — verify live; per-move
   damage class from PokeAPI, the M8 branch goes live here) + verify-stats /
   verify-abilities / verify-moves extensions.
3. **M9c**: TMs (diamond-pearl / platinum / heartgold-soulsilver —
   **92 TMs + 8 HMs each**; the earlier "92/8/0" note was wrong, HGSS
   has HMs too). Adjudicated against Bulbapedia `List_of_TMs` §Generation
   IV and `HM` §HMs by generation (2026-08-30): TM01–TM92 are *identical*
   across all three version groups ("This list of TMs is consistent
   across all Generation 4 games"), and HM01–HM08 differ in exactly one
   slot — **HM05 is Defog in DP/Platinum and Whirlpool in HGSS**
   ("Defog lost its HM status in Johto for the return of Whirlpool").
   Unlike FRLG's phantom HM08 Dive, PokeAPI `/machine` reports these
   correctly per version group (verified live: defog → diamond-pearl +
   platinum only, whirlpool → heartgold-soulsilver only), so **no
   `EXCLUDES` entry is expected** — assert the HM05 split rather than
   curating it. Plus sprites (3 new KEYS, NATIONAL_MAX 493) + type-chart
   gen4 (≡ gen3, deep-equal asserted) + their verify extensions with
   fresh HARD assertions.
   **NOTE:** the Bulbapedia page titles cited elsewhere in this repo have
   moved — `List_of_TMs_and_HMs_(Generation_III)` now 404s. The live
   pages are `List_of_TMs` (one section per generation) and `HM`
   (§"HMs by generation"); `List_of_HMs` does not exist.
4. **M9d**: evolution method kinds (location, gender, physical-stats,
   party-species, weather…) + `items.*` i18n (Dawn/Dusk/Shiny Stone, Razor
   Claw/Fang, Electirizer, Magmarizer, Protector, Dubious Disc, Reaper
   Cloth…) + Opus browser pass (Platinum 210 entries; Bite = physical in
   gen 4 vs special in gen 3; HGSS 256 with returning species) + docs row
   updates + production spot-check after push.

Session-flow notes for the orchestrator: implementer subagents sometimes
claim to "run in background" and idle — instruct them to work in the
FOREGROUND of their own session and nudge if they stop without a report;
never let two implementers touch the same files concurrently. The Opus
reviewer should keep independently validating curated data against
real-game knowledge (that standard caught FRLG's phantom HM08 Dive and
mutation-tested verify-capabilities).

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
