# Handoff — Generation-Accurate Pokédex

Status as of 2026-09-01. Branch `main` (not `master` — the doc said so for a
while), working tree clean, `npm run verify:all` green (10 gates, 2993
checks). **Deployed and live:** <https://definitive-dex.vercel.app> — pushed
and verified in production on 2026-08-30 (M9d not yet pushed — see below).
**Phase 2 (Gens IV–IX, all games) is in progress** — M8 (foundation), M9a–M9c
(Gen IV foundation) and **M9d (Gen IV completeness — `5aa585f`, `14e276b`,
`2a94d78`) shipped**. **Generation IV is complete.**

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
  dex/           kanto | original-johto | hoenn | original-sinnoh |
                 extended-sinnoh | updated-johto  (per-GAME dex, entry numbers)
                 national.json  (M9d) — National Dex fallback, 1..NATIONAL_MAX
  gen/           gen1..gen4  (base stats + abilities; gen1 has the single `spc`)
  moves/         gen1..gen4  (power/accuracy/pp/type/damageClass)
  sprites/       one file per game sprite set + default.json (default 1-493)
  history/       curated corrections: type-changes.json, move-overrides.json
  tms/           per-version-group TM/HM lists; FRLG has 7 HMs, Gen IV 92+8
  type-chart/    gen1..gen4  (sparse attacker→defender→multiplier maps)
src/lib/         pure resolvers over that data (the "as of gen N" layer)
  history.ts     pokemonTypesForGen / moveTypeForGen
  gen-data.ts    statsForGen / abilitiesForGen  (abilities null before gen 3)
  gen-mechanics.ts GEN_MAX_SPECIES, existsInGen, damageClassForGen
  moves.ts       moveForGen / movesForGen  evolution.ts  filterChainForGen
  version-groups.ts  VERSION_GROUP_GEN (PokeAPI version-group name -> gen);
                     sibling table to scripts/seed-moves.mjs's VG_GEN, kept
                     in sync by hand and structurally gated
  sprites.ts     spriteForGame     dex.ts / games.ts  registries
  tms.ts         tmsForGame / machineForMove
  type-chart.ts  typesForGen / effectiveness
  games.ts       Game.pokedexes[] (multi-dex), GameCapabilities /
                 gameHasAbilities (per-game feature gates)
  use-game-context.ts  useGameContext hook (game/gen from the route + query),
                       extracted from GameSelector so GenNav can share it
scripts/         seed-*.mjs (regenerate data) + verify-*.mjs (QA gates)
  verify-all.mjs single ordered runner over every verify:* gate (replaces
                 the old duplicated && chains in package.json); forwards
                 --offline, prints a PASS/FAIL/SKIP summary
  lib/gen-config.mjs  single per-gen table (species/move caps, Showdown SHA
                       + chain) adopted by seeders and verifiers
  lib/cache.mjs  single on-disk HTTP cache (POKEAPI_CACHE_DIR) shared by
                 every seeder and verifier
src/app/[locale]/gen/[genId]/moves/        move catalog page (search, type +
                                            damage-class filters, 50/page)
src/app/[locale]/gen/[genId]/type-chart/   per-gen type-effectiveness matrix
```

**The pattern to copy for any new dataset:** `seed → resolver → verify script → doc row`.

### Gen-accuracy rules already encoded
- Gen 1 has 5 stats (single **Special**); Gens 2–3 have 6.
- Abilities do not exist before Gen 3, and each generation's set excludes any
  ability introduced later. Clefairy has no Magic Guard in Gen 3 but **does**
  in Gen 4 — Magic Guard is a Gen IV ability. 89 species differ between the
  two sets that way (Tangled Feet on the Pidgey line, Rivalry on the Nidoran
  lines, …).
- **Hidden abilities do not exist until Gen V.** Every `isHidden` in gen3.json
  and gen4.json is `false`, enforced as a hard gate check. The badge goes live
  in M10.
- **No base stats changed between Gen III and Gen IV** — gen4.json is asserted
  byte-equal to gen3.json across all 386 shared ids.
- Physical/special split is by **type** before Gen 4 and **per move** from Gen
  4 on. Live proof: Gust is Physical in FireRed, Special in HeartGold;
  Bite/Crunch/Pursuit go special→physical, Shadow Ball and Sludge Bomb go
  physical→special, Surf stays special.
- Evolution chains prune future-gen species and **re-root** when a baby
  pre-evolution didn't exist yet (Pikachu is the Gen 1 root, not Pichu).
- Each game's Pokédex includes returning species: Kanto 151 / Original Johto
  251 / Hoenn 202 / Original Sinnoh 151 / Extended Sinnoh 210 / Updated Johto
  256. Onix is Johto **#062** in Gold and Sinnoh **#034** in Diamond.
- Gen 1/2 use the `transparent/` sprite variants (the defaults are opaque white).
- Each game has 50 TMs; HMs are 5 (Gen I), 7 (Gen II), 8 (Gen III) — **except
  FireRed/LeafGreen, which has only 7 HMs, no HM08 Dive** (RS/Emerald-only;
  no deep water to use it in FR/LG).
- Gen 1's type chart has its own quirks, encoded in `src/data/type-chart/gen1.json`:
  15 types (no Dark/Steel), Ghost→Psychic 0× (the famous bug), Bug→Poison 2×,
  Poison→Bug 2×, Ice→Fire 1×. Gens 2–4 share an identical 17×17 chart (gen4 was
  seeded independently and then asserted deep-equal to gen3, never copied).
- **Curse is typeless (`"unknown"`, rendered `???`) through Gen IV**, becoming
  Ghost in Gen **V**. M10 must flip it.
- Gen IV TMs: 92 per game, **identical across DP/Platinum/HGSS**. HMs: 8 each,
  differing in exactly one slot — **HM05 is Defog in DP/Platinum, Whirlpool in
  HGSS**.
- **Evolution method selection is per version group, not `evolution_details[0]`.**
  `filterChainForGen` picks the entry for the active game via exact
  version-group match → nearest gen ≤ target → `is_default` → first (18
  modelled method kinds; see DATA-SOURCES.md).
- **Sinnoh-only location evolutions are pruned in HGSS.** HeartGold/SoulSilver
  has no Mt. Coronet, Eterna Forest, or Route 217, so Glaceon/Leafeon (and any
  other Sinnoh-location evolution) don't appear when the active game's region
  isn't Sinnoh — hand-kept in `LOCATION_REGION` (`src/lib/evolution.ts`).
- **Valid national ids never 404.** A species that exists in the game's
  generation but isn't part of that game's own regional dex (Heatran,
  Regigigas, Cresselia, Phione, Darkrai, Shaymin, Arceus in the Sinnoh games)
  still renders full detail-page data via the National Dex fallback, plus a
  "not in this game's Pokédex" banner.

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
  across the generation. Curated out via `EXCLUDES` in `scripts/seed-tms.mjs`.
  Gen IV does **not** repeat this: `/machine` is correct per version group
  there, so the HM05 split is asserted rather than curated.
- **A Bulbapedia infobox field with no `{{tt}}` tooltip does NOT mean
  "unchanged in every generation".** Curse's infobox shows an untooltipped
  `type=Ghost`; the real history sits in the prose below it ("Prior to
  Generation V, it was a ??? move"). Both this doc and DATA-SOURCES.md
  asserted the wrong generation for a while off the back of that. Read the
  prose too.
- PokeAPI `past_values` has **no damage-class field**, so it structurally
  cannot record a category change. Gen IV's per-move damage class was
  therefore cross-checked against Showdown's gen4 mod for all 467 moves
  (zero disagreements) rather than trusted from the current value.
- Bulbapedia page titles rot. `List_of_TMs_and_HMs_(Generation_I|II|III)` and
  `List_of_HMs` now 404. Live equivalents: `List_of_TMs` (per-generation
  sections) and `HM` (§"HMs by generation", per-region subsections). Prefer
  the MediaWiki API (`action=parse&prop=wikitext`) over scraping rendered
  HTML — use `&prop=sections` first to find the section index.
- `NATIONAL_MAX` in `gen-config.mjs` means **the project's national-id
  ceiling**, never "the range this dataset covers". Conflating them has
  broken things twice; the sharpest case computed a Gen IV id list as
  `GEN_MAX_SPECIES[4] - NATIONAL_MAX`, which silently became an empty array
  once the ceiling reached 493. Per-dataset bounds read `GEN_MAX_SPECIES[n]`.
- **The seeders are not covered by any gate.** `seed:gen` was silently
  unrunnable from M8a until M9b (stale `johto.json` reference) and broke
  again on the NATIONAL_MAX bump. If you change a shared constant, run the
  seeders, not just `verify:all`.
- **`evolution_details` is per version group, not per species transition.**
  `evolution_details[0]` is never "the" evolution method — it must be
  selected for the active game's version group (see `filterChainForGen`).
- **Manaphy (490)'s `evolution_details` is genuinely empty** — PokeAPI groups
  it into Phione's evolution chain but there's no real evolution mechanism
  between them. It's a documented, named exception in
  `verify-evolution.mjs`'s unknown-kind gate, not a silent skip.
- **`allowImportingTsExtensions` in `tsconfig.json` is load-bearing — do not
  remove it.** `evolution.ts` is loaded raw by Node (via
  `--experimental-strip-types`, for `scripts/verify-evolution.mjs`) and
  imports `./version-groups.ts` with the literal `.ts` extension, because
  Node's ESM resolver needs an exact existing extension for a relative
  specifier. Safe here because the project already runs with `noEmit: true`.
- **`verify-evolution`'s structural gate now polices four hand-kept
  literals** — `evolution.ts`'s `GEN_MAX_SPECIES_LOCAL` and `LocalGeneration`
  union, `games.ts`'s `GENERATIONS`, `gen-mechanics.ts`'s `GEN_MAX_SPECIES` —
  **plus the VG table parity**: `version-groups.ts`'s `VERSION_GROUP_GEN`
  against `scripts/seed-moves.mjs`'s `VG_GEN`. All read as plain text and
  regex-parsed, since none of these files can import the single source of
  truth (`gen-config.mjs`) without breaking their own no-imports/no-"@/"
  constraints.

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
  **M9a–M9c shipped 2026-08-30, committed locally, not pushed** — see the
  session record below. Dexes original-sinnoh 151 / extended-sinnoh 210 /
  updated-johto 256; TMs 92 + 8 HMs per group (HM05 Defog vs Whirlpool);
  sprite keys diamond-pearl, platinum, heartgold-soulsilver; chart gen4 ≡
  gen3; GENERATIONS widened and all five games registered.
  **M9d still open**: the new evolution method kinds (location, gender,
  physical-stats, party-species…) and their `items.*` i18n.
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

### Session record — 2026-08-30 (M9a–M9c, Generation IV)

**Nine commits, pushed and live in production.** 10 gates green, **2958
checks** (up from 1150 at the start of M9). Generation IV is playable: five
games selectable, three dexes, stats, abilities, moves, TMs, sprites and the
type chart, in both locales.

Note the hashes below are POST-REWRITE. The nine commits were originally
authored with an email that blocked deployment (see Deployment above), so they
were re-authored and force-pushed; content was verified byte-identical against
the local tag `backup-pre-author-rewrite` first. That tag is local-only and
safe to delete once you are happy: `git tag -d backup-pre-author-rewrite`.

**Verified in production** after deploy, not just locally: `/pt/gen/4` returns
200; the dexes read 151 / 210 / 256 for Diamond / Platinum / HeartGold; the
type chart reports "Generation 4 has 17 types"; **HM05 renders Defog under
`?game=diamond` and Whirlpool under `?game=heartgold`**; functions still serve
from `gru1`.

| Commit | What landed |
|---|---|
| `4d51954` | The three Gen IV dexes (151/210/256). verify-dex 40 → 73 checks, incl. full species-set equality against pokemondb's per-game pages |
| `3b41414` | TM/HM adjudication + the rotted-citation fix |
| `a95b7bc` | Exhaustive `Record<Generation, …>` dispatch + mutation test |
| `2ebb1d9` | gen4 stats + abilities (493 species) |
| `be8e2c5` | gen4 moves (467) + the physical/special split |
| `fa3f8da` | Gen IV TM/HM data. verify-tms 126 → 196 |
| `a50c04c` | Sprites + type chart; `NATIONAL_MAX` 386 → 493 |
| `4f79f22` | **The flip** — `GENERATIONS = [1,2,3,4]`, five games registered |

#### What the original plan got wrong

Worth reading before trusting the M10–M16 sketches above — they were written
with the same confidence as the M9 plan, and the M9 plan was wrong in three
places:

1. **“The compile breaks are the checklist” was only half true.** The
   resolvers dispatched as `if (gen === 1/2/3)` chains falling through to
   `null`, so widening `GENERATIONS` compiled *clean* and would have rendered
   blank stats and empty movepools. `moveForGen` was worse — its trailing
   `return gen3ByName.get(name)` would have served Gen III data for Gen IV.
   `a95b7bc` converted every dispatch to an exhaustive `Record<Generation, …>`
   first, so the flip produced 11 real compile errors instead. Do this
   **before** each future widening, not after.
2. **The Gen IV TM/HM counts were recorded as “92/8/0”.** HGSS has 8 HMs, not
   0, and HM05 differs between the version groups.
3. **Curse was recorded as becoming Ghost-type in Gen IV.** It is Gen V. The
   error was in DATA-SOURCES.md, was repeated in the instruction given to the
   implementer, and was caught only because the implementer checked the source
   instead of complying.

#### Other things found along the way

- `seed:gen` had been **unrunnable since M8a** (a stale `johto.json`
  reference), and broke again on the `NATIONAL_MAX` bump. No gate covers the
  seeders.
- `type-chart.ts` declared its own hardcoded `type TypeChartGen = 1 | 2 | 3`,
  decoupled from `games.ts` — it would have compiled forever without ever
  reacting to a widened `GENERATIONS`. Now aliased to `Generation`.
- Four stale `gen as 1 | 2 | 3` casts in the gen pages and `MoveCatalog` would
  have silently truncated Gen IV back to Gen III at runtime. They compiled
  cleanly both before and after the widening, so no tripwire would have caught
  them.
- Four new move disputes that only exist from Gen IV: `recover` and `roost`
  (pp 10 — PokeAPI backfills the Gen IX nerf), `me-first` and `punishment`
  (power null — PokeAPI returns sentinels).
- Gen IV sprites are transparent by **two different encodings**: diamond-pearl
  and heartgold-soulsilver are true RGBA, platinum is palette + `tRNS`. Pinned
  per key.

## What is missing

### Session record — 2026-09-01 (M9d, Generation IV completeness)

**Three commits, committed locally, not yet pushed** — `5aa585f` (M9d-0,
hardening: gate per-gen constants, shared cache dir, `verify-all.mjs`
runner), `14e276b` (M9d-1, version-group-aware evolution method kinds),
`2a94d78` (M9d-2, National Pokédex fallback). `npm run verify:all` green,
**10 gates, 2993 checks** (up from 2958 at the end of M9a–M9c). **Generation
IV is now complete.**

What landed:
- 19 evolution method kinds modelled (location, gender, held item + time of
  day, known move/move type, party species, relative stats, shed, trade
  variants, use item + gender, level variants, happiness variants, beauty),
  selected per the active game's version group rather than
  `evolution_details[0]`.
- Sinnoh-only location evolutions correctly pruned in HGSS.
- A National Pokédex fallback (`src/data/dex/national.json`) so the seven
  Sinnoh-Pokédex-excluded species (Heatran, Regigigas, Cresselia, Phione,
  Darkrai, Shaymin, Arceus) render full data plus a "not in this game's
  Pokédex" banner instead of 404ing — resolves open decision #1 below.
- Hardening: a structural gate policing four hand-kept literals plus the
  version-group table parity (see Known traps above), a single shared
  `POKEAPI_CACHE_DIR` cache, and `scripts/verify-all.mjs` replacing the
  duplicated `&&` chains in `package.json`.

What the reviewer caught along the way: an HGSS location-evolution leak
(Sinnoh-only sites like Mt. Coronet rendering as available in HGSS before
`LOCATION_REGION` pruning was added); a phantom-`0` in the structural gate's
list parsers (`Number("")` is `0`, so a prettier-style trailing comma or
leading `|` produced a false-alarm FAIL; the parsers now use
`matchAll(/\d+/g)`); and dead hardcoded cache paths surviving in three
more seeders (`seed-sprites`, `seed-tms`, `seed-type-chart`) beyond the
ones fixed in M9d-0's first pass.

### Open decisions (not the agent's to make)

1. ~~Seven species have data but no route to a detail page~~ — **resolved
   by M9d-2's National Pokédex fallback.** Heatran (485), Regigigas (486),
   Cresselia (488), Phione (489), Darkrai (491), Shaymin (492), Arceus (493)
   now render via the National Dex entry plus a banner instead of 404ing.
2. ~~Stale hardcoded cache paths~~ — **resolved in M9d-0** via
   `scripts/lib/cache.mjs` and the shared `POKEAPI_CACHE_DIR`.
3. **The global git identity is still the work email.** This repo has a local
   override, so it is fine — but any *other* personal project on this machine
   will hit the same silent Vercel block. An `includeIf` block in
   `~/.gitconfig` scoped to `C:/Users/muril/Documents/OpenCode/` would fix it
   once for all of them. Not done. Still open.

### Corrections to the M9–M9d plan sketches (read before trusting M10–M16)

- Fairy retypings (Clefairy, Sylveon-line species, Mawile, …) are **already**
  curated in `src/data/history/type-changes.json` from Phase 1 — M11 needs
  an *assertion* that the Gen VI Fairy chart lines up with that existing
  data, not new type-change data.
- **Hidden-power's null-power override spans gens 2–5**, not "2–4, drop at
  gen 6" — extend the override at M10 (gens 2–5 all need it once Gen V is
  in scope); there's nothing to drop at M11, since gen 6 was never in the
  override's range to begin with.
- **Curse→ghost falls out of `past_values` automatically at gen 5** — no
  manual flip needed; the existing `past_values`-driven resolver already
  produces the right value once Gen V's data is seeded. Confirm this when
  M10 lands rather than hand-writing the transition.

### M10 (Gen V) — next action

Black/White, Black 2/White 2. Before the Gen V data work itself, land the
hardening prerequisites the M9d review flagged (items A4/A7/A8/A10 from the
hardening plan):
- `tms.ts`'s `FILES_BY_VERSION_GROUP` typed by a `VersionGroupName` union
  instead of loose strings.
- `verify-capabilities` switched from baseline assertions to allowlists, so
  a newly-added capability doesn't silently pass by matching "today's
  baseline".
- `seed-moves`'s cap assertion parametrised per gen via a `GEN_MOVE_RANGE`
  table instead of a hardcoded number.
- `--dry-run` added to every seeder, plus a `verify-seeders` gate — closing
  the "seeders are not covered by any gate" trap noted above.

Then the Gen V data items already listed in the Phase 2 plan: hidden
abilities go live (`isHidden` badge, Dream World waves adjudicated in a new
`history/ability-overrides.json`); **Curse→ghost falls out of `past_values`
automatically** (see correction above — verify, don't hand-flip); extend
`hidden-power`'s null-power override to cover gens 2–5 per the correction
above; `seed-gen-data` restructured into a per-gen loop; dexes
original-unova 156 / updated-unova 301; TMs 95/6; sprites key black-white
(B2W2 maps to it).

### M10–M16 (unchanged beyond the corrections above)

- **Every future widening should start by hardening dispatch**, the way
  `a95b7bc` did, so that the compile errors are the checklist. Six widenings
  remain.

### Session-flow notes for the orchestrator

Implementer subagents sometimes claim to “run in background” and idle —
instruct them to work in the FOREGROUND of their own session and nudge if they
stop without a report; never let two implementers touch the same files
concurrently. Give each an explicit owned-files list *and* an explicit
must-not-touch list.

The reviewer should keep independently validating curated data rather than
accepting reports. In this session that standard caught the `92/8/0` error,
proved the stat whitelist complete by enumerating Bulbapedia's categories
instead of trusting the three diffs reported, mutation-tested the TM coverage
gate in both directions, and re-ran the `GENERATIONS` mutation test rather
than trusting the captured output. It also produced one false alarm — a
lazy-loading sprite grid reported as broken — so check before escalating.

Two things the implementers did that were **right**: one stepped outside its
owned-files list to fix a genuine blocker and disclosed it clearly; another
refused an instruction (“force Curse to ghost”) because the source said
otherwise. Both were correct calls. Prompts should invite that explicitly:
ask for disagreements to be reported rather than resolved silently.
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

`verify:all` is `scripts/verify-all.mjs` — a single ordered runner over
every gate above (replacing the old duplicated `&&` chains in
`package.json`), printing a PASS/FAIL/SKIP summary. `verify:offline`
forwards `--offline` to every gate in that same runner.

### Deployment

Vercel (Hobby plan), GitHub-connected — pushes to `main` auto-deploy, **but
only if the commit author is linked to an authorized GitHub account** (see the
hard-won note below). Serverless
functions are pinned to `gru1` (São Paulo) via `vercel.json`'s `regions` field
(commit `1d5a8db`), confirmed in production via the `x-vercel-id` response
header. Live at <https://definitive-dex.vercel.app>.

#### Deployments silently blocked for ~26h (2026-08-29 → 08-30)

**Symptom:** pushes reached GitHub, Vercel created a Production deployment for
each, and every one came back **Blocked** — not "Error". The build never ran,
so there was nothing in any build log. Production kept serving the last good
deployment with a stale cache (`Age: 95289`), so the site looked merely
out-of-date rather than broken.

**Cause:** the global git identity wrote `92951229+MuDuran@users.noreply.github.com` as
the commit author. That address is attached to **no GitHub account**, so
GitHub could not link the commits to a user (`.author` was `null` via the
API), and Vercel's Hobby plan refuses to deploy a commit whose author it
cannot verify as an authorized contributor. In the dashboard the blocked rows
show a generic avatar; the last good one showed a real user.

**Fix:** a repo-local identity using GitHub's noreply address, which always
links:

```bash
git config --local user.email "92951229+MuDuran@users.noreply.github.com"
```

Set it **locally**, not globally — the global work email is correct for the
Wildlife repos on this machine. The nine M9 commits were re-authored and
force-pushed; the very next deployment went green in ~20s. Consider a
`includeIf "gitdir:.../Documents/OpenCode/"` block in `~/.gitconfig` so
personal projects pick the right identity automatically.

**Check before blaming the code:** `gh api repos/<owner>/<repo>/commits/<sha>
--jq '.author.login'`. If it returns `null`, the author is unlinked and Vercel
will block the deploy regardless of whether the build is green.

**Unexplained:** `1d5a8db` deployed successfully while also being unlinked, so
the rule may have been enforced from a point in time rather than always.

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
