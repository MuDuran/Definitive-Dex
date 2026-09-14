# Handoff — Generation-Accurate Pokédex

Status as of 2026-09-13. Branch `main` is at `e92cf33` (**M15 shipped** —
Generation IX: Scarlet/Violet + DLC and Legends: Z-A; see the M15 session
record below). `npm run verify:all` is green across **14/14 gates**,
**12,110 checks** (`history` 69, `dex` 341, `sprites` 226, `stats` 264,
`abilities` 3134, `moves` 5103, `learnsets` 71, `evolution` 169, `tms` 429,
`type-chart` 234, `capabilities` 697, `dex-routing` 977, `availability` 161,
`seeders` 235 — counted live 2026-09-13 from `npm run verify:all`'s own
PASS/FAIL summary and each gate's own "N checks run" line). `npm run
verify:offline` is also green: **3,369 checks run, 66 skipped** across the
same 14 gates — the 66 skips are all in 9 network-dependent gates (`history`
2, `dex` 27, `sprites` 2, `stats` 11, `abilities` 7, `moves` 2, `learnsets` 1,
`evolution` 8, `tms` 6; the remaining 5 gates — `type-chart`, `capabilities`,
`dex-routing`, `availability`, `seeders` — skip nothing offline; note
`availability` itself is 161 checks online vs. 160 offline, a 1-check
delta not counted in the 66 above since that check is entirely absent
offline rather than a labelled skip). `npm run
verify:seeders`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, and
`git diff --check` are all green too (re-run live 2026-09-13). **Generations I–IX
are shipped, 37 games incl. Scarlet, Violet and Legends: Z-A.** Phase 2's
remaining scope is M16 (regional/alternate forms + final polish) and M17
(version exclusives), then the UI revamp.

**Note on production verification:** the first spot-check after a push can
hit the *previous* deployment with `Age: 0` and no cache header to give it
away — it looked briefly like the caveat banner had failed to render.
Re-check before investigating, or confirm the deployment's commit sha
first.

**Post-deployment record (2026-09-12):** M13 is on `main` at commit `66ad9d5`.
The public production alias <https://definitive-dex.vercel.app> returned HTTP
200 from Vercel region `gru1`
(`X-Vercel-Id: gru1::gru1::kwj4s-1789186913983-9d77ecb2b8a4`). Browser checks
in English and Portuguese matched the M13 behavior described below. This
public, unauthenticated evidence does not by itself prove which commit SHA the
alias serves. `npm run verify:all` passed all **13/13 gates** (including
`verify:evolution` 80 checks, `verify:availability` 84, `verify:dex-routing`
814, `verify:moves` 4078, and `verify:seeders` 175); `verify:offline`, lint,
TypeScript, build, and diff checks are green. Browser smoke passed in both
locales: Gen 8 Sword shows 400/211/210 dex tabs, 100 TM + 100 TR rows and no
HMs; national-only Treecko/Mew render with the fallback banner; Weedle and
Wyrdeer are blocked; valid/invalid DLC `dex` routing is safe; the 679-move
catalog and 18-type chart render; sprites load; Milcery, Galarian Farfetch'd,
Galarian Yamask, Kubfu (both towers), and Gen VII Cosmoem (Sun→Solgaleo,
Moon→Lunala) evolution branches render. Console-error smoke was empty. The
protected user-owned `AGENTS.md` change was not edited, staged, or committed
during M13 release work; its recorded SHA-256 was
`4EA70FD4F80AD8E7279F0D5F70D418FE7048B2EF683FADB943F5E96FC91B93A6`.

Intentional follow-ons remain: **M14** covers BDSP/Legends: Arceus and the
per-version-group move overrides needed for the deferred LGPE/PLA divergence;
**M16** covers regional-form data and final polish. No M14/M16 work is included
in this deployment.

## What this project is

A Pokédex where **every piece of data matches the generation of the game you
select**, not the modern values. You pick a game (`?game=red` … `?game=lets-go-eevee`)
and the whole app resolves to that game's generation: types, base stats,
abilities, move power/accuracy/PP, evolution availability, sprites and the
Pokédex membership itself.

That is the entire differentiator. The bug that set the standard: Clefairy
showed as Fairy in Red — it was Normal until Gen VI.

**Stack:** Next.js 16 (App Router, typed routes, `src/proxy.ts` instead of
middleware), React 19, Tailwind 4 (CSS-first `@theme`), next-intl v4 (en +
pt-BR), TanStack Query v5. Scope: Generations I–IX, 37 games (Scarlet,
Violet, and Legends: Z-A all included as of M15).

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
                 (detail pages still fetch PokeAPI live for learnsets,
                 flavor text and evolution chains)
  dex/           kanto | original-johto | hoenn | original-sinnoh |
                 extended-sinnoh | updated-johto | original-unova |
                 updated-unova | kalos-central | kalos-coastal |
                 kalos-mountain | updated-hoenn | original-alola |
                 updated-alola | letsgo-kanto | galar | isle-of-armor |
                 crown-tundra | hisui (M14, PokeAPI pokedex 30, 242)
                 (per-GAME dex, entry numbers)
                 national.json  (M9d) — National Dex fallback, 1..NATIONAL_MAX
  gen/           gen1..gen8  (base stats + abilities; gen1 has the single `spc`;
                 gen5+ have real isHidden:true entries)
  moves/         gen1..gen8  (power/accuracy/pp/type/damageClass)
    rosters/     (M14) per-version-group usable-move-id sets: sword-shield,
                 brilliant-diamond-shining-pearl, legends-arceus,
                 lets-go-pikachu-lets-go-eevee — replaces the deleted
                 sword-shield-availability.json (moved+generalized)
    overrides/   (M14) per-version-group value overrides: legends-arceus,
                 lets-go-pikachu-lets-go-eevee
  species/       sword-shield-availability.json (post-Crown-Tundra roster)
  forms/         (M14) regional-form caveat fixtures: hisui-form-species.json
                 (16 ids, `{id, variety}` — variety drives the PLA
                 learnset-query redirect), galar-form-species.json (19 ids)
  sprites/       one file per game sprite set + default.json (default 1-905;
                 Sword/Shield and Legends: Arceus fall through to
                 default.json; brilliant-diamond-shining-pearl (M14-c) has
                 its own bucket, ids 1-493)
  history/       curated corrections: type-changes.json, move-overrides.json,
                 ability-overrides.json (Dream World hidden-ability waves)
  tms/           per-version-group TM/HM/TR lists; FRLG has 7 HMs, Gen IV 92+8,
                 Gen V 95+6, Gen VIII (Sword/Shield) TM00-99 + TR00-99 (no HMs),
                 brilliant-diamond-shining-pearl (M14-c) 100 TM/0 HM/0 TR,
                 legends-arceus has no file at all (no TM/HM mechanic)
  type-chart/    gen1..gen8  (sparse attacker→defender→multiplier maps;
                 gen8 ≡ gen7, 18 types)
src/lib/         pure resolvers over that data (the "as of gen N" layer)
  history.ts     pokemonTypesForGen / moveTypeForGen
  gen-data.ts    statsForGen / abilitiesForGen  (abilities null before gen 3)
  gen-mechanics.ts GEN_MAX_SPECIES, existsInGen, damageClassForGen
  moves.ts       moveForGen / movesForGen / moveForGame / movesForGame
                  evolution.ts  filterChainForGen
  version-groups.ts  VERSION_GROUP_GEN (PokeAPI version-group name -> gen);
                     sibling table to scripts/seed-moves.mjs's VG_GEN, kept
                     in sync by hand and structurally gated
  sprites.ts     spriteForGame     dex.ts / games.ts  registries
  tms.ts         tmsForGame / machineForMove
  type-chart.ts  typesForGen / effectiveness
  availability.ts game-aware species/move roster resolvers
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
  and gen4.json is `false`, enforced as a hard gate check. **The badge is live
  as of M10** — gen5.json has real `isHidden: true` entries (adjudicated
  Dream World waves, `src/data/history/ability-overrides.json`), and
  `AbilityList.tsx` renders a "Hidden" pill next to any hidden ability
  unconditionally off the `isHidden` flag (no gen-gating needed in the
  component — the data already gates it for gens 1–4).
- **Curse is typeless (`"unknown"`) through Gen IV, Ghost from Gen V on** —
  this fell out of `past_values` automatically once gen5.json was seeded,
  no manual flip needed (confirmed by `verify-moves`'s `gen5 curse.type =
  ghost` check).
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
- Gens 2–5 share the same 17-type chart (Fairy doesn't exist until Gen VI).
- Gen VIII keeps the Gen VII 18-type chart unchanged; Sword/Shield's
  regional dexes are separate 400/211/210 membership lists, while the
  national fallback reaches #905 for transfer and later-generation records.
- Sword/Shield machines are numbered TM00–TM99 followed by TR00–TR99; there
  are no HMs. The game capability flags expose TMs, TRs, held items, and
  abilities, and the move resolver filters removed/unusable and PLA-only
  moves through a curated post-Crown-Tundra availability set.
- Gen VIII's game-specific evolution methods are modeled: Milcery's Sweet
  spin, Galarian Farfetch'd's three critical hits, Galarian Yamask's 49+
  damage in Dusty Bowl, and Sword/Shield's Cosmoem → Solgaleo/Lunala lock.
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
- **pokemondb's per-generation pages are sectioned, not separate URLs.**
  `pokemondb.net/pokedex/all` and its per-game move/ability pages render one
  long page with `<h2>`/`<h3>` anchors per generation/version rather than a
  distinct page per generation — a scrape that doesn't scope to the right
  section silently pulls the wrong generation's numbers. Scope by anchor id
  or heading text, not just by URL.
- **A `List_of_TMs`-style Bulbapedia intro blurb can directly contradict its
  own table.** Generation VI's `List_of_TMs` page states "This list of TMs
  is consistent across all Generation 6 games" in prose, but the TM94 row in
  that same table carries per-game superscript footnotes (`{{sup/6|XY}}` /
  `{{sup/6|ORAS}}`) showing it's actually Rock Smash in X/Y and Secret Power
  in Omega Ruby/Alpha Sapphire. Same shape as FireRed/LeafGreen's phantom
  HM08 in Gen III — the footnote/superscript on the actual data row is the
  ground truth, not the paragraph above the table.
- **A version group is not a game, and Gen VII is where that starts to
  bite.** PokeAPI tags evolution details by *version group*, but Sun and
  Moon share one version group while genuinely differing: Rockruff evolves
  into Midday Lycanroc in Sun/Ultra Sun and Midnight in Moon/Ultra Moon,
  and Cosmoem yields Solgaleo in Sun/Ultra Sun and Lunala in Moon/Ultra
  Moon. The resolver used to `.find()` the first matching detail, so one
  version's answer was served to both. Now `pickDetail` collects every tied
  candidate and `VERSION_LOCKED_TIME` / `VERSION_LOCKED_CHILD_GAMES` break
  the tie **per game id**. Gen VIII (Sword vs Shield) has the same shape.
- **Whenever duplicate details are tied, array order is the silent
  tiebreaker — and it is not consistent across species.** PokeAPI files
  *both* Blush Mountain and Vast Poni Canyon under version group
  `sun-moon` for Magnezone, Probopass and Vikavolt, with **no**
  `ultra-sun-ultra-moon` entry at all. Magnezone lists Blush Mountain
  first, Vikavolt lists Vast Poni Canyon first — so the same mechanic
  rendered two different answers on two pages of the same game. Bulbapedia
  (`Special magnetic field`) is the adjudicator: **Vast Poni Canyon is in
  all four Alola games; Blush Mountain is an additional USUM-only site.**
  All three species now resolve to Vast Poni Canyon via
  `LOCATION_OVERRIDE_BY_GAME`, and a gate asserts the three agree within
  each game — closing the class, not the instance.
- **A game's dex can be far smaller than its generation's species cap.**
  Every generation up to VI could prune evolution chains by
  `GEN_MAX_SPECIES`; Let's Go breaks that (153-species dex inside a
  809-species generation), and pruning by the cap rendered Sylveon, Steelix
  and six others as reachable in LGPE — including a **held-item**
  requirement on a game with no held-item mechanic at all. `filterChainForGen`
  now takes an optional dex-membership set (`closedDex` games only) instead
  of a bare numeric cap.
- **Showdown's `inherit: true` mod entries replace the abilities object
  wholesale.** A gen7 mod entry restating only slot 0 (as all four Tapus
  do) silently drops the inherited hidden-ability slot. Merging the `H`
  slot back generically is *wrong* — it resurrects abilities that debut
  later for Koffing/Weezing, Plusle/Minun, the Duskull line, Starly,
  Ferrothorn and Kecleon. The merge is only safe for species that debut in
  the generation being built (there is no earlier state they could have
  had): scoped to `num > GEN_MAX_SPECIES[gen-1]`.
- **Showdown's `battleOnly` can invert which forme holds the canonical
  stats.** Minior's plain `minior` entry carries *Core* Form's stats while
  `miniormeteor` — the species-level default a Pokedex should show — is
  the one flagged `battleOnly`. Cross-check a forme-bearing species against
  PokeAPI's `is_default` variety rather than assuming the unsuffixed
  Showdown key is the default.

- **Bulbapedia's type-effectiveness page is NOT titled "List of type
  charts"** — that page does not exist (a stale title this doc and the
  type-chart scripts both cited for a while). The real titles are **`Type`**
  (§"Type chart" section, for the general/current chart) and
  **`Type/Type chart`** (the dedicated per-generation subpage). Fixed in
  `scripts/seed-type-chart.mjs`, `scripts/verify-type-chart.mjs`,
  `src/lib/type-chart.ts` and `docs/DATA-SOURCES.md` as part of M11-d.
- **Legends: Z-A's move/TM/learnset tables have zero PokeAPI
  corroboration for their actual values** (M15) — PokeAPI only supplies
  species/move *identity* crosswalks (ids, names), never Z-A's real-time
  power/duration/cooldown/frames/range or its per-species learnsets.
  Every other milestone's Bulbapedia citation backstops a PokeAPI or
  Showdown value that disagrees with it; here there is no second machine
  source to disagree with at all — the Bulbapedia table (cross-checked by
  two independent parsers) is the only source, full stop.
- **A Bulbapedia species-page section header can be simply wrong, or
  mistyped to an entirely different section's template** (M15) —
  Dragalge's Z-A learnset page header claims Poison/Water (Dragalge is
  Poison/Dragon in every generation); Rotom's Z-A TM block uses the
  level-up header template instead of the TM one. Neither is visible
  from the table's own column headers; both were only caught by a
  second, row-driven re-parse rather than trusting the header to say
  what block follows it.
- **A version-group tag like `champions`/`legends-za`/`mega-dimension`
  can appear on any move's `past_values`, not just moves in that
  generation's own id range** (M15) — the audit gate must scan the
  entire cached move set, the same "audit the whole dataset, not just
  the new range" lesson as the Showdown `inherit: true` and `battleOnly`
  traps above.
- **Computing a per-game species intersection from regional-dex file
  membership can silently undercount** (M15) — a species can be
  *available* in a game (via National Dex transfer) without being a
  member of any of that game's own regional dexes. Scarlet/Violet's
  Galarian-form caveat count is 8 species by availability, but only 5 by
  dex-file membership; the wrong (dex-file) method looks like a
  perfectly reasonable thing to compute and silently produces a smaller,
  wrong set.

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
- **M10 — Gen V** (Black/White, Black 2/White 2) — **shipped 2026-09-01**:
  hidden abilities live (isHidden badge rendering, Dream World waves
  adjudicated in `history/ability-overrides.json`); dexes original-unova
  156 / updated-unova 301; TMs 95+6 HMs (identical BW/B2W2); sprites key
  black-white (B2W2 maps to it); Curse→Ghost falls out of `past_values`
  automatically. See the session record below.
- **M11 — Gen VI** (X/Y, ORAS) — **shipped 2026-09-08**: **multi-dex tab
  strip lands** (X/Y = kalos-central 153 / kalos-coastal 153 /
  kalos-mountain 151; ORAS = updated-hoenn 211, single-dex so no strip);
  **new 18-type chart** (Fairy; Steel loses Dark/Ghost resists); TMs
  100/5 (X/Y) and 100/7 (ORAS), TM94 splits (Rock Smash vs Secret Power);
  four new evolution kinds (affection, upsideDown, rain, partyType);
  `resolveGame`/`resolveDex`/`gameQuery` centralize the per-page game/dex
  resolution that was previously duplicated across the gen/moves/
  type-chart pages. See the session record below.
- **M12 — Gen VII** (Sun/Moon, USUM, Let's Go P/E) — **shipped
  2026-09-09**: **capabilities go live** — and the plan was wrong about
  their shape: **no Gen VII game has HMs at all** (Bulbapedia `HM`:
  "Starting in Generation VII, there are no longer any HMs" — Poke Ride
  in S/M and USUM, Secret Techniques in LGPE), so the four Alola games get
  their own `ALOLA_CAPS` alongside LGPE's `LETS_GO_CAPS` (no abilities, no
  held items, TMs 01–60). Dexes original-alola 302 / updated-alola 403 /
  letsgo-kanto 153, one per game, so no `DexTabs` strip renders. TMs 100/0,
  100/0, 60/0. Sprites key ultra-sun-ultra-moon, **sparse 1–807** (Meltan
  and Melmetal are LGPE-exclusive and absent from PokeAPI's generation-vii
  bucket); LGPE falls through to default.json. See the session record below.
- **M13 — Gen VIII part 1** (Sword/Shield + DLC) — **shipped 2026-09-12**:
  TRs debut (TM00–TM99 + TR00–TR99, no HMs); dexes galar 400 /
  isle-of-armor 211 / crown-tundra 210 as tabs; sprites fall through to
  default.json; Gen VIII stats/abilities/moves/type chart are seeded and
  verified; the Sword/Shield post-Crown-Tundra species and move availability
  sets are curated separately from the generic national snapshot. The
  version-locked and custom evolution methods (Sweet spin, three critical
  hits, Dusty Bowl damage, Cosmoem's Sword/Shield split) are wired. The
  exact 664-species legal roster is the complement of the pinned unavailable
  source set through #898, with an independent oracle and resolver checks in
  `verify:availability`.
- **M14 — Gen VIII part 2** (BDSP + **Legends Arceus**) — **shipped
  2026-09-12**: BDSP = original-sinnoh dex (151), TMs **100/0/0** (VG name
  is `brilliant-diamond-shining-pearl`, no hyphenated "-and-"; BDSP has no
  HMs — TM93–TM100 carry the eight former Sinnoh HM moves via the Pokétch
  Hidden Moves app); PLA = hisui dex (242), region hisui, **all**
  capabilities false (no abilities, no TMs, no HMs, no TRs, no held
  items), PLA evolution overrides (Wyrdeer, Overqwil, Basculegion,
  Ursaluna…), Hisui/Galar species-level form caveat banners. See the full
  session record below.
- **M15 — Gen IX** (Scarlet/Violet + DLC, and Legends: Z-A) — **shipped
  2026-09-13**: `GENERATIONS = [1..9]`; dexes paldea 400 / kitakami 200 /
  blueberry 243 as tabs for Scarlet/Violet, lumiose-city 232 / hyperspace
  132 as tabs for Legends: Z-A (a closed-dex union of 364, no game
  registered for the generic national cap); `NATIONAL_MAX` 1025; full
  post-DLC TM list (TM001–229) for Scarlet/Violet, a real-time 160-TM
  roster for Z-A; gen 9 stats from Showdown's head at the pinned SHA;
  Legends: Z-A ships its own real-time move/TM/learnset schema, seeded
  entirely from Bulbapedia (PokeAPI carries none of it). See the full
  session record below.
- **M16 — Regional forms + final polish.** Now has a considerably bigger
  head start than the M14 sketch assumed: fixtures already exist for
  Alola (18), Galar (19), Hisui (16) **and Paldea (2)** regional-form
  species (`src/data/forms/*.json`, all four cross-checked against the
  Bulbapedia "Regional form" fixture, revid 4624238); the
  variety-learnset redirect mechanism (`learnsetVarietyForGame`) already
  resolves a Hisuian form's real move data; BDSP's own sprite files
  already exist in PokeAPI's `generation-viii` bucket; and Legends: Z-A's
  15 regional-form + 5 alternate-form species already have documented,
  cited base-form-only learnset blocks on Bulbapedia's species pages
  ready to be split out per form. M16 mainly needs to extend all of this
  from "caveat banner + move redirect" to full per-form type/stat/
  ability/sprite data plus the LGPE partner-form equivalent, and to give
  Z-A's own alternate-form blocks the same per-form learnset split.
- **M17 — Version exclusives** (after M16): per-game exclusive-species
  data. `complete_pokemon_exclusives.md` (untracked at the repo root,
  user-owned) is flagged as likely M17 input — see "Two files this
  session must not touch" below.
- **UI revamp** — after M17, scope not yet planned.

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
- 18 evolution method kinds modelled (location, gender, held item + time of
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
3. ~~The global git identity is still the work email~~ — **resolved
   2026-09-01.** `~/.gitconfig` now has
   `[includeIf "gitdir/i:C:/Users/muril/Documents/OpenCode/"]` pointing at
   `~/.gitconfig-personal` (GitHub noreply address), verified with a
   throwaway repo. The work email stays global for everything else.

4. ~~Let's Go's within-generation move divergence~~ — **decided
   2026-09-09: caveat banner now, per-version-group override mechanism
   deferred to M14 alongside Legends Arceus.** The project ships one
   `moves/gen{N}.json` per generation, but Let's Go Pikachu/Eevee
   genuinely rebalances moves inside Generation VII: Absorb 20/25
   mainline vs 40/15 in LGPE, Mega Drain 40/15 vs 75/10, Solar Beam 120 vs
   200, Sky Attack 140 vs 200 (Bulbapedia, each move's own page). M12
   adjudicated these **to the mainline Sun/Moon/USUM values**, which are
   right for four of the six Gen VII games and wrong for the other two.
   **This list is also not known to be exhaustive** — it is the set the
   gates surfaced, not the product of an audit. Note M11 set a precedent
   *against* deferring this class — it curated the TM94 Rock Smash/Secret
   Power split between X/Y and ORAS rather than living with it — but a
   TM/HM split is a curated *swap*, while the LGPE numbers require the
   per-version-group override machinery M14 needs anyway for Legends
   Arceus, so the two are now planned together rather than duplicated.
   The user chose the caveat-banner-now option over building that
   machinery early or shipping silently: a follow-up session (2026-09-09)
   added a `Game.movesDivergeFromMainline` flag (`src/lib/games.ts`, set
   on `lets-go-pikachu`/`lets-go-eevee`, documented for M14 reuse on
   Legends Arceus) driving a caveat banner on the Gen VII move catalog
   page and the detail page's move table wherever it's `true`
   (`caveats.lgpeMoves` in both locales) — see the M12 session record's
   "what landed" list below for specifics.

The next implementation milestone is M14. Its recorded scope is BDSP,
Legends: Arceus, and the per-version-group move overrides shared with the
deferred LGPE divergence; M16 retains regional-form data and final polish.
**(shipped 2026-09-12 — see the M14 session record below.)**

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

### Session record — 2026-09-01 (M10, Generation V — the flip)

**`npm run verify:all` green, 11 gates, 4630 checks** (up from 2993 at the
end of M9d). `npm run lint`, `npx tsc --noEmit`, `npm run build` and
`npm run verify:seeders` all green. Committed locally (`045682e`, `ea0d336`,
`b29b886`, `98ce4d8` for the M10 Tasks a–c data staging, plus this commit for
Task d, the flip) — **not yet pushed**.

What landed in the flip itself:
- `GENERATIONS = [1,2,3,4,5]` in `games.ts`; `TARGET_GENS` in
  `scripts/lib/gen-config.mjs` widened to match (the separate `TYPE_CHART_GENS`
  constant, which had already been widened ahead of the flip, was deleted and
  every caller switched to `TARGET_GENS` — they're the same array now).
- `tsc --noEmit` came back **clean, 0 errors** — every dispatch site across
  `gen-data.ts` / `moves.ts` / `type-chart.ts` was already an exhaustive
  `Record<Generation, …>` holding a staged `Generation | 5` superset (from
  M10 Tasks a–c), so removing the `StagedGeneration`/`StagedTypeChartGen`
  aliases and re-pointing those Records at the real `Generation` type was the
  entire diff; no branch needed adding. A grep for the historically dangerous
  patterns (`as 1 |`, `[1, 2, 3, 4]`, `=== 4`/`<= 4` outside gen-config) found
  none — the four `gen as Generation` casts that exist (route params in the
  `gen/[genId]` pages, `GameSelector`, `MoveTable`) all validate against
  `GENERATIONS` first, so they widened automatically.
- `evolution.ts`'s hand-kept `LocalGeneration`/`GEN_MAX_SPECIES_LOCAL`
  literals and `gen-mechanics.ts`'s `GEN_MAX_SPECIES` gained `5: 649` by hand,
  per the structural gate's requirement.
- `tms.ts`'s `STAGED_FILES` merged into `FILES_BY_VERSION_GROUP` and deleted;
  `sprites.ts`'s `GAME_SPRITE_KEY` and its `verify-sprites.mjs` duplicate both
  gained black/white/black-2/white-2 → `black-white`.
- Four games registered: `black`/`white` (version group `black-white`,
  PokeAPI id 11, dex `original-unova`), `black-2`/`white-2` (version group
  `black-2-white-2`, PokeAPI id 14, dex `updated-unova`); all four use
  `DEFAULT_CAPS` (abilities, TMs, HMs, held items, no TRs — TRs don't exist
  until Gen VIII). `verify-capabilities.mjs`'s `HARD_GAMES` and
  `verify-tms.mjs`'s `PENDING_VERSION_GROUPS` updated to match.
- The Hidden-ability badge (`AbilityList.tsx`) and `detail.hiddenAbility`
  i18n key were **already in place** from earlier M10 work — nothing to add
  there; verified live in the browser (Pikachu/Lightning Rod, Clefairy/Friend
  Guard, Chandelure/Shadow Tag in pt-BR as "Oculta").
- One new gate failure the flip surfaced: `verify-evolution`'s unknown-kind
  gate flagged four Gen V location-gated evolutions (Magnezone/Probopass via
  Chargestone Cave, Leafeon via Pinwheel Forest, Glaceon via Twist Mountain)
  whose location slugs weren't yet keys of `evolution.ts`'s
  `LOCATION_REGION` table. Added all three as `"unova"` — since every Gen V
  game shares that one region, this doesn't prune anything today, but the
  gate requires the key to exist and it documents the sites for a
  hypothetical future region split.
- i18n: `home.gen["5"]` / `home.desc["5"]` and the four `games.*` names added
  to both `en.json` and `pt.json` (pt keeps English game names, matching the
  existing convention).

Browser-verified in both locales: `/en/gen/5?game=black` (156, #000 Victini,
95 TMs + 6 HMs), `/en/gen/5?game=white-2` (301), `/en/pokemon/25?game=black`
(Pikachu — "not in Pokémon Black's Pokédex" banner, Static + Lightning Rod
HIDDEN), `/en/pokemon/25?game=diamond` (Static only, no Hidden), `/pt/pokemon/609?game=black`
(Chandelure — Shadow Tag OCULTA), `/en/pokemon/35?game=black` (Clefairy —
Cute Charm, Magic Guard, Friend Guard HIDDEN), `/en/gen/5/moves?game=black`
("curse" → Ghost/Status; "hurricane" → Flying/Special/120), `/en/gen/5/type-chart`
(17 types, no Fairy), `/en/pokemon/494?game=black` (Victini #000),
`/en/pokemon/649?game=white-2` (Genesect #300), `/en/pokemon/494?game=platinum`
(hard "does not exist in Pokémon Platinum" stop, no National Dex fallback —
correct, since Victini genuinely doesn't exist pre-Gen-V).

No disagreements to report this time — the staging work from M10 Tasks a–c
left the flip itself almost mechanical, which is exactly what that staging
was for.

### M13 (Gen VIII part 1) — completed

Sword/Shield + the Isle of Armor / Crown Tundra DLC. Delivered:
**TRs debut** (100 TM + 100 TR — `TmEntry.kind` has carried `"tr"` since
M8 and `hasTrs` is already in `GameCapabilities`, both dormant until now);
dexes galar 400 / isle-of-armor 211 / crown-tundra 210 as a `DexTabs`
strip; **sprites fall through to `default.json` from here on** (no
per-generation bucket exists past Gen VII) — **corrected in M14-c**: this
turned out not to hold for every M14 Gen VIII game. Sword/Shield and
Legends: Arceus do fall through to `default.json` as stated, but Brilliant
Diamond/Shining Pearl has its own genuine sprite bucket
(`sprites.versions["generation-viii"]["brilliant-diamond-shining-pearl"]`,
ids 1–493) — see the M14 session record below. Gen VIII chart ≡ Gen VII; stats from
Showdown's `gen8` mod. `GEN_MAX_SPECIES[8] = 905` — the Hisui species
(899–905) exist in Gen VIII, and the National-Pokedex fallback covers
"not in Sword's dex". Galar-form evolutions (Sirfetch'd, Obstagoon,
Perrserker, Cursola, Runerigus, Mr. Rime) are species-level until M16;
model `knownMove`/`damageTaken` and allowlist what cannot be expressed.

Carry these forward from M12:
- **The staging lane works — use it.** M12's data landed and was fully
  verified behind `STAGED_GENS` before `TARGET_GENS` moved, which made the
  flip itself small. Do the same: seed, gate, commit, *then* flip.
- **Run the evolution sweep early, and do not trust a clean result.** M12's
  sweep reported zero unknown kinds while Rockruff's time-of-day
  requirement was silently collapsing into a plain `level`. The gates
  cannot see a requirement that is dropped rather than unrecognised.
- **A version group is not a game.** See the trap below — Gen VIII has the
  same shape (Sword vs Shield version exclusives).
- The LGPE move-value divergence is still open (see "What is missing").
  M14 needs the same per-version-group machinery for Legends Arceus;
  the two should be solved together.

- **Every future widening should start by hardening dispatch**, the way
  `a95b7bc` did (M9) and the Task a–c staging pattern did (M10), so that the
  compile errors (or, as M10 showed, their absence) are the checklist. The
  remaining generation widening is Gen IX in M15; M14 adds games within the
  already-active Generation VIII.

### Session record — 2026-09-12 (M14, BDSP + Legends: Arceus + per-version-group move layer)

**Six commits, committed locally** (`0cc04f0` M14-0, `a569935` M14-a,
`e97c450` M14-b, `816fbee` M14-c, `9373b15` M14-d, `513d312` M14-e1).
`npm run verify:all` green, **13 gates, 10,583 checks** (up from 9,071 at
the end of M12 — M13 recorded no count of its own; see the status header
above for the M14 per-gate breakdown). **34 games, Generations I–VIII all
shipped.**

| Commit | What landed |
|---|---|
| `0cc04f0` | Hardening: fixed the BDSP version-group key to PokeAPI's real name `brilliant-diamond-shining-pearl` (was `-and-`, matched nothing); generalized the Sword/Shield-only move filter into version-group-keyed `moveRoster`/`moveOverrides`/`moveCaveat`; new `national-cap` availability rule and `hisui` region |
| `a569935` | Hisui Pokédex seeded (`src/data/dex/hisui.json`, PokeAPI pokedex 30, 242 entries #1 Rowlet–#242 Darkrai); BDSP dex confirmed as the existing `original-sinnoh` file (PokeAPI pokedex 5) |
| `e97c450` | Per-version-group move rosters + overrides: `brilliant-diamond-shining-pearl` (512 usable), `legends-arceus` (177 roster + 177 overrides, 141 differing from Gen VIII mainline), `lets-go-pikachu-lets-go-eevee` (226 roster, 4 overrides) |
| `816fbee` | BDSP TM roster (100/0/0, Bulbapedia-sourced since PokeAPI's `/machine` has no usable BDSP records); BDSP sprite set seeded from PokeAPI's `generation-viii` bucket; `BDSP_CAPS`/`PLA_CAPS` capability constants declared |
| `9373b15` | Evolution: four new `EvoMethod` kinds (`agileStyleMove`, `strongStyleMove`, `recoilDamage`, `useItemFullMoon`); `ISOLATED_VERSION_GROUPS`; `LEGACY_MECHANICS_GAMES` (BDSP effective gen 4) |
| `513d312` | Registered all three games (34 total); regional-form caveat mechanism (`src/data/forms/hisui-form-species.json` / `galar-form-species.json`); capability-driven UI (no TM section for PLA); Phione/Manaphy fix; LGPE caveat banner retired |

#### What the plan got wrong and how it was corrected

- **The six-group evolution isolation regressed real PLA branches.** A
  first fix round widened `ISOLATED_VERSION_GROUPS` to all six Gen VIII
  version groups to force BDSP ≡ Diamond/Pearl. Review proved this deleted
  true PLA fallback branches (Magnezone/Leafeon/Glaceon's location methods)
  and corrupted Ninetales (wrongly forced to Fire Stone) and Sylveon
  (wrongly forced to affection). Reverted to the original two-group list
  (`legends-arceus`, `lets-go-pikachu-lets-go-eevee`); BDSP's "resolve like
  Diamond/Pearl" requirement is instead handled by the separate, narrowly-
  targeted `LEGACY_MECHANICS_GAMES` rule (caps BDSP's fallback search at an
  effective generation of 4, without touching any other game's isolation).
  0 regressions confirmed after the revert, per the M14-d reviewer's own
  scratch differential run (not a gate): 469 cached evolution chains × 31
  registered games = 14,539 combinations, none newly wrong.
- **The sprite premise was wrong.** The plan assumed no BDSP sprite bucket
  existed upstream; a reviewer download + pixel check found PokeAPI DOES
  have `sprites.versions["generation-viii"]["brilliant-diamond-shining-pearl"]`
  — genuine BDSP renders, 256×256 RGBA, ids exactly 1–493. Seeded and
  gated in M14-c. Legends: Arceus still has no bucket; PLA sprites fall
  through to `default.json`.
- **Hisui dex boundary check named the wrong species pair.** #059 is
  Kadabra in the Hisui dex, not the originally-assumed neighbor; the
  correct mid-dex boundary check pairs #059 Kadabra with #150 Hisuian
  Growlithe (not #150 Mewtwo, which doesn't appear in the 242-entry Hisui
  dex at all).
- **Scizor and Weavile ARE in the Hisui dex** — an early draft assumed
  they were Kleavor/Sneasler-only exclusions; both trade-evolution lines
  (Scyther→Kleavor/Scizor, Sneasel→Sneasler/Weavile) render both branches
  where the target species is actually a Hisui-dex member, pruned only
  where it genuinely isn't.
- **Sneasler's item wording.** Not "holding Razor Claw" (PLA has no
  held-item mechanic at all — `PLA_CAPS.hasHeldItems: false`) but "exposed
  to Razor Claw" per Bulbapedia's actual PLA-specific item-use phrasing;
  `rewritePlaHeldItem` in `src/lib/evolution.ts` rewrites every mainline
  `levelHoldingItem` detail into PLA's item-exposure equivalent.
- **Ursaluna has no "at night" qualifier.** Bulbapedia's Peat Block method
  is "during a full moon" only, not "at night during a full moon" as an
  early draft assumed — `useItemFullMoon` models the full-moon condition
  alone.
- **Galarian Darmanitan was missed by an `.endsWith()` check.** The
  original regional-form predicate used `.endsWith("-galar")`, which
  misses `darmanitan-galar-standard`/`darmanitan-galar-zen` (the region
  segment sits in the middle of the slug, not at the end). Fixed with a
  segment-boundary regex (`/(^|-)galar(-|$)/`) and caught by an
  independent Bulbapedia fixture cross-check, not by the PokeAPI-only
  predicate that produced the bug in the first place.
- **Psyshield Bash (move id 828) is 70 power / 90 accuracy**, not the
  values an early draft guessed before the Bulbapedia PLA move table was
  actually parsed.
- **This doc's own "100/8" TM count and hyphenated VG-name errors** (both
  in the M14 sketch above) were corrected in this same session, per plan
  decision 10.

#### New source traps (added to "Known source traps" below)

- **PokeAPI's `/machine?limit=2000` silently truncates** — the live count
  is **2372** (verified 2026-09-12 via a `?limit=1` count probe before
  requesting the full list). The old hardcoded `2000` limit under-fetched
  by 372 records; harmless today (all Gen IX/Scarlet-Violet/DLC/Legends
  Z-A records this project doesn't target) but a silent truncation bug
  regardless.
- **PokeAPI has only 17 mislabeled BDSP `/machine` records** — 9 stray
  `tm##` records plus 8 `hm01`–`hm08` records reusing Diamond/Pearl's HM
  item ids. Neither the full 100-slot roster nor internally consistent
  with "BDSP has zero HMs"; BDSP's TM roster is seeded entirely from
  Bulbapedia instead.
- **PLA learnsets live on the `-hisui` varieties, not the base species.**
  PokeAPI attaches `legends-arceus` `version_group_details` to the Hisuian
  variety (e.g. `growlithe-hisui`) for 15 of the 16 Hisuian-form species —
  querying the base species' own moves returns an empty PLA table.
  `src/lib/forms.ts`'s `learnsetVarietyForGame` redirects the query.
  Basculin (550, White-Striped) has the same underlying bug (its PLA
  learnset lives on `basculin-white-striped`) despite not being a member
  of the Hisuian-form list at all — handled by a separate override table
  rather than folded into the form list, since its types/stats genuinely
  don't differ (no caveat banner needed, only the move-query redirect).
- **PokeAPI tags Probopass's PLA Thunder Stone detail `scarlet-violet`**
  (gen 9), even though the mechanic originates in Legends: Arceus per
  Bulbapedia ("From Pokémon Legends: Arceus onwards, Nosepass is also able
  to evolve into Probopass when exposed to a Thunder Stone"). Without an
  unconditional override, Probopass's only other candidate detail is a
  wrong-region Alola location, pruned by the region check, making
  Probopass entirely unreachable under PLA. `PLA_METHOD_OVERRIDE` forces
  the correct answer.
- **Manaphy/Phione is a phantom evolution stage, not a documented
  exception.** A chain link with a genuinely empty `evolution_details`
  array (Phione→Manaphy) does not mean "some undocumented method exists"
  — Bulbapedia's Phione page states verbatim: "It is not known to evolve
  into or from any other Pokémon, but can be obtained by breeding Manaphy
  or another Phione with Ditto." Once M14 gave PLA/BDSP UI a chain to
  render, the prior "unknown/Special condition" stage became user-visible
  and simply wrong; the child is now pruned entirely so Manaphy renders as
  a root species and Phione's chain shows no further stage.
- **The version-group-isolation rule is only two groups, and here is the
  record of why not six** — see "What the plan got wrong" above. Isolating
  a whole generation's worth of groups from every other same-generation
  game is too blunt: PLA legitimately inherits several Gen VIII mechanics
  wholesale, so isolating Sword/Shield's own tags broke it. The fix is
  narrow per-purpose rules (`ISOLATED_VERSION_GROUPS` for "this detail is
  never a fallback for another game", `LEGACY_MECHANICS_GAMES` for "this
  game's fallback search is capped at gen N") rather than one blunt list.
- **The `endsWith` form trap** — see "Galarian Darmanitan" above; recorded
  here as its own general-purpose trap since any future multi-forme
  species PokeAPI adds the same way (region segment mid-slug, not
  suffixed) would reproduce it.
- **The self-referential-gate lesson, twice.** The original
  `hisui-form-species.json`/`galar-form-species.json` derivation and its
  own gate both used the identical PokeAPI-varieties predicate — so the
  Darmanitan miss was invisible to the gate, since the gate was re-deriving
  the same wrong answer rather than checking it. Fixed twice in this
  milestone (the form-species predicate, and independently the BDSP TM
  roster) by requiring a gate to check against a source that was NOT
  produced by the same code path it's meant to validate: a frozen
  Bulbapedia fixture (`scripts/fixtures/regional-forms-2026-09-12.json`,
  Bulbapedia "Regional form" rev 4624238) for forms, pokemondb's own BDSP
  TM table for TMs.

#### Residual truth gaps (from the reviewers)

- **Hisui/Galar forms are species-level for types/stats/abilities/sprite**
  until M16 — 16 Hisuian-form species and 19 Galarian-form species carry an
  on-page caveat banner (`caveats.hisuiForm`/`galarForm`) naming the gap;
  the base form's data is what's actually shown.
- **PLA move-shop (tutor) coverage is ~20/242 species per PokeAPI** —
  verified live 2026-09-12 against every Hisui-dex species: exactly 20 of
  242 have any `tutor`-method move recorded under `legends-arceus`. Move-
  shop moves render only where PokeAPI happens to record them; the gap is
  disclosed by the `plaStyles` caveat banner, not silently absent.
- **The 19 Galar-form species render Kantonian/Unovan data, with no
  learnset redirect.** Sirfetch'd, Obstagoon, Perrserker, Cursola,
  Runerigus and Mr. Rime are single-variety species (their evolved forms
  have no non-Galarian counterpart at all) and render correctly today —
  they are not the gap. The real gap is the 19 ids in
  `galar-form-species.json` (Meowth, Ponyta, Rapidash, Slowpoke, Slowbro,
  Farfetch'd, Weezing, Mr. Mime, Articuno, Zapdos, Moltres, Slowking,
  Corsola, Zigzagoon, Linoone, Darumaka, Darmanitan, Yamask, Stunfisk):
  under Sword/Shield their entire species page — types, stats, abilities,
  sprite, **and** moves — is the Kantonian/Unovan base form's data, not
  the Galarian form's. Unlike Legends: Arceus (`src/lib/forms.ts`'s
  `learnsetVarietyForGame` redirects at least the move-table query to the
  correct Hisuian variety), Sword/Shield has **no equivalent redirect for
  Galar at all** — the caveat banner discloses the gap but nothing
  compensates for it, carried forward unresolved from M13.
- **Basculin White-Striped is deliberately excluded from the Hisui-form
  caveat list.** Its types and stats genuinely match the other Basculin
  varieties (confirmed live: identical payloads for red-striped and
  white-striped) — only its move query needs redirecting (see the trap
  above) — so showing the `hisuiForm` banner on it would be a false
  positive, not a disclosure.
- **PLA Agile/Strong Style power and accuracy are not modelled** — only
  Standard Style values (the Bulbapedia PLA move table's Standard column).
- **PLA sprites are the default (national) art** — no dedicated Legends:
  Arceus bucket exists upstream.
- **BDSP's Gen V+ additional evolution alternates are not shown** — e.g.
  Feebas→Milotic via trading while holding a Prism Scale (a Gen V
  addition PokeAPI tags `black-white` only, gen 5 > BDSP's effective gen
  4 ceiling). BDSP's own Diamond/Pearl-era Beauty method for Milotic still
  renders correctly; only the additional Gen V+ alternate is missing —
  incomplete, not false.
- **pt-BR terms "Estilo Ágil" / "Estilo Forte" / "Loja de movimentos"
  (Agile Style / Strong Style / Move shop) are unverified** against an
  official Portuguese localization — translated for this milestone without
  a source citation, unlike the English strings which quote Bulbapedia
  directly in code comments.
- **LGPE roster exhaustiveness is corroborated, not proven** — the 226-move
  roster and 4 value overrides are cross-checked against Showdown's
  `gen7letsgo` mod and spot-checked against Bulbapedia per-move pages, but
  no exhaustive per-move Bulbapedia sweep of the full roster was performed
  (see `src/data/moves/overrides/lets-go-pikachu-lets-go-eevee.json`'s own
  `source` field for the exact disclosed scope).

#### Model roles and process note

**Model roles (user decision, 2026-09-12):** planner is Fable 5.1,
implementers are Sonnet 5, reviewers are Opus 5 — the same three-stage
split as before, with the planner model renamed. The per-milestone plan
lives at `~/.claude/plans/pokedex-m14-bdsp-legends-arceus.md`.

**Two files this session must not touch, both flagged for the user:**
`AGENTS.md` is user-owned and was already modified before this session
started (`git status` showed it modified at session start) — never staged
or committed by M14 work. `complete_pokemon_exclusives.md` is untracked at
the repo root, placed there by the user outside of any M14 task — not part
of M14's scope; ask the user what it's for and whether it should be
tracked, ignored, or removed.

### Session record — 2026-09-13 (M15, Generation IX: Scarlet/Violet + DLC and Legends: Z-A)

**Nine commits** (`19f997e` M15-0 hardening, `3aaba5d` M15-A1 dexes +
availability, `19485c0` M15-A2/A3 staged stats/moves/roster/TMs/sprites,
`32397aa` M15-A4/B1 evolution + Z-A dexes, `45960d3` M15-B2 Z-A moves +
TMs, `e3d840c` M15-B3 Z-A learnsets, `1d4b82a` M15-A5 the Gen IX flip,
`e92cf33` M15-B4 Legends: Z-A goes live, plus `01307d1` recording the
Fable/Sonnet 5/Opus 5 workflow in `AGENTS.md`). `npm run verify:all`
green, **14 gates, 12,110 checks** (up from 10,583 at the end of M14 —
counted live 2026-09-13, see the status header above for the full
per-gate breakdown). `npm run verify:offline` green: **3,369 checks run,
66 skipped** across the same 14 gates. `npm run lint`, `npx tsc --noEmit`,
`npm run build`, `npm run verify:seeders` and `git diff --check` all
green. **37 games, Generations I–IX all shipped.**

| Commit | What landed |
|---|---|
| `19f997e` | Hardening: `GEN_MAX_SPECIES[9]=1025`, `GEN_MAX_MOVE_ID[9]=919`, `GEN_MOVE_RANGE[9]={851,69}`; version-group tables gain `scarlet-violet`/`the-teal-mask`/`the-indigo-disk`/`legends-za`/`mega-dimension` → 9 and `champions` → 10; `ISOLATED_VERSION_GROUPS` gains `legends-za`/`mega-dimension`/`champions`; `NATIONAL_MAX`, `GENERATIONS` and the runtime `Record`s deliberately stay at Gen VIII until M15-A lands the data — this milestone's own hardening step does not widen `StagedGeneration`/`StagedTypeChartGen` itself, unlike some earlier milestones where hardening and staging landed together |
| `3aaba5d` | Paldea (400) / Kitakami (200) / Blueberry (243) dexes; `NATIONAL_MAX` 905 → 1025 (bumped here, alongside the dexes it makes room for — not in M15-0's hardening pass); Scarlet/Violet post-Indigo-Disk availability (733 = complement of a pinned 292-row unobtainable oracle) |
| `19485c0` | Staged (behind `STAGED_GENS`, `GENERATIONS` still `[1..8]`): gen9.json stats/abilities (1025), moves/gen9.json (919), `rosters/scarlet-violet.json` (685 usable), type-chart/gen9.json (≡ gen8), `tms/scarlet-violet.json` (TM001–229), `sprites/scarlet-violet.json` (sparse, 733 ids) |
| `32397aa` | Six new evolution method kinds (`useMove`, `defeatedBisharp`, `gimmighoulCoins`, `levelMultiplayer`, `steps`, `levelBattle`), plus Kubfu's version-group-aware towers/scrolls and Poltchageist→Sinistcha's two-teacup "or" (multi-detail rendering changes, not new kinds); Milotic's Beauty-still-works truth fix across 14 games; Z-A keeps trade evolutions; `lumiose-city.json` (232) / `hyperspace.json` (132) dexes, closed-dex-union availability |
| `45960d3` | `src/data/moves/legends-za.json` (340 base moves, Z-A's own real-time fields; Growth is Grass only here; Nihil Light #920 synthetic; Mega Drain is Rogue-only); `src/data/tms/legends-za.json` (TM01–160, `mega-dimension` DLC tag from TM108 on); `ZaMove` type and `zaMovesForGame`/`zaMoveForGame`, gated on `moveSchema === "real-time"`; no game registered yet |
| `e3d840c` | `src/data/learnsets/legends-za.json`: 4944 level-up rows + 11,159 TM rows across all 364 Z-A species, parsed from Bulbapedia's per-species `learnlist/levelZA`/`tmZA` templates (base-form blocks only); new `verify:learnsets` gate (14th) |
| `1d4b82a` | **The flip**: `GENERATIONS = [1..9]`; Scarlet/Violet registered (`PALDEA_CAPS`, curated availability, three dex tabs); regional-form caveats generalized to per-game `FormSet[]` lists — Scarlet/Violet flag 40 species obtainable via a foreign regional form (Bulbapedia "Terarium"), and Sun/Moon/Ultra Sun/Ultra Moon gain the Alolan-form caveat for the first time (a gap open since M12); Regional-form fixture re-derived (revid 4624238, all four regions) |
| `e92cf33` | Legends: Z-A registered (`ZA_CAPS`, closed dex-union, `moveSchema: "real-time"`, version group 30 with the `mega-dimension` DLC evolution group); real-time columns wired into `MoveCatalog`/`TmList`/`MoveTable`; the Z-A evolution sweep (registry-driven) surfaces Crabrawler→Crabominable's Gen-IX-onward Ice Stone method, pinning the sweep at 364 lines |
| `01307d1` | Docs only: records the Fable/Sonnet 5/Opus 5 implementation workflow in `AGENTS.md`, replacing the earlier GPT model names |

#### What the plan got wrong and how it was corrected

- **The champions version-group trap, guarded before it could bite.**
  Bulbapedia already shows some move values as "before Pokémon Champions"
  even though PokeAPI has not yet added a `champions`-tagged `past_value`
  anywhere. `champions` maps to **10**, not 9, in both version-group
  tables (`src/lib/version-groups.ts`, `scripts/seed-moves.mjs`) —
  mapping it to 9 would hand a future Champions value to Scarlet/Violet
  the moment PokeAPI adds it. `verify-moves.mjs` scans every cached
  move's `past_values` for a `champions`/`legends-za`/`mega-dimension` tag
  against an (empty, fail-closed) adjudication table
  (`src/data/history/gen9-past-values.json`) so a real one can't slip in
  unnoticed.
- **`StagedGeneration`/`StagedTypeChartGen` were NOT widened in M15-0.**
  Unlike M10–M14's pattern of widening the staging alias in the same
  hardening step that touched the per-gen config table, M15-0's commit
  message states plainly that "`NATIONAL_MAX`, `GENERATIONS` and the
  runtime Records stay at Gen VIII until the data lands (M15-A)" — the
  staging aliases (`StagedGeneration = Generation | 9` in `gen-data.ts`/
  `moves.ts`, `StagedTypeChartGen` in `type-chart.ts`) were only
  introduced in M15-A2/A3, alongside the actual gen9 data files. Worth
  flagging for whoever plans M16: don't assume every milestone's
  hardening step also widens the Records — check the actual commit, not
  the general pattern.
- **`NATIONAL_MAX`'s bump belongs with the dexes, not the hardening
  pass.** `NATIONAL_MAX` stayed 905 through M15-0 and only became 1025 in
  M15-A1, the commit that also seeds the three new dexes it makes room
  for — confirmed by diffing `scripts/lib/gen-config.mjs` across both
  commits. Consistent with the "NATIONAL_MAX means the project's ceiling,
  not a dataset's own range" trap already recorded below, but worth
  naming explicitly since a reader could otherwise expect the bump in the
  hardening commit by analogy with earlier milestones.
- **The 3-digit TM label rule was tried, then reverted.** A first attempt
  made `verify-tms.mjs`'s machine-label check "data-driven" — labels
  ≥ TM100 render 3 digits — on the strength of Bulbapedia's "TM" article
  describing Scarlet/Violet's **in-game display** as 3-digit numbers. The
  reviewer enumerated all 2,372 cached PokeAPI `/machine` records and
  found the actual slugs `seed-tms.mjs` writes verbatim are `tm01`..`tm229`
  for `scarlet-violet` and `tm01`..`tm160` for `legends-za` — **width 2
  throughout**, no exception. Bulbapedia's claim describes the on-screen
  label, not the machine slug this project stores. Reverted to a flat
  width-2 rule; any future convention change is a seeder+verifier change
  together, not a verifier-only guess.
- **Bulbasaur is Lumiose #148, not "out of the Z-A dex."** An early
  assumption used Bulbasaur as a "not in Z-A" example, the way Legends:
  Arceus uses classic-starter callbacks. It's wrong: Bulbasaur genuinely
  is Lumiose City Pokédex entry #148 (confirmed live against the seeded
  `lumiose-city.json`) — the callback pattern extends to Z-A too.
- **pokemondb's Legends: Z-A slug is `legends-z-a` (hyphenated), not
  `legends-za`.** The M15-B0 spike's "pokemondb has no Z-A pages" finding
  was a 404 on the wrong slug. Both `pokemondb.net/pokedex/game/legends-z-a`
  (232, Lumiose) and its `/mega-dimension` sub-page (132, Hyperspace)
  exist and are wired as second/third-source cross-checks in `verify-dex`
  and `verify-tms`.
- **Mega Drain exists in Legends: Z-A only as a Rogue variant** (move id
  2072, no base #72 at all) — an upstream fact about the Bulbapedia move
  table, not a parsing gap; confirmed by two independent parsers.
- **Nihil Light (#920) has no PokeAPI move** — kept as a synthetic record
  (`pokeapiId: null`, `synthetic: true`) with its Bulbapedia citation,
  rather than dropped or force-mapped to an unrelated id.
- **Three Z-A TM-page cells disagree with the move list — TM4 (Rock
  Smash), TM54 (Draco Meteor), TM108 (Comet Punch).** TM4 and TM108 share
  one shape (the TM page's Cooldown cell actually holds the move list's
  Duration value, and its Wind-up cell holds the move list's Cooldown
  value — the real Wind-up doesn't appear on the TM row at all); TM54 is
  a different shape (the TM page's Wind-up, 20, is exactly half the move
  list's 40, matching none of the move list's other columns). Per the
  task brief the move list is authoritative in all three cases;
  `verify-tms.mjs`'s `ZA_TM_ADJUDICATED_EXCEPTIONS` table records each
  one by name rather than silently normalizing them away.
- **Rotom's Z-A TM section header is mistyped on its own Bulbapedia
  page** — it carries the level-up header template
  (`learnlist/levelh/ZA`) instead of the TM header, and is the one
  species in the whole 364-species corpus with this shape. The seeder
  parses learnset blocks by their **row** template (`tmZA`), not by
  header, specifically so this doesn't silently drop Rotom's 30-move TM
  list; `verify-learnsets.mjs` asserts Rotom's TM list is present and
  exactly the recovered 30-machine set.
- **Dragalge's Z-A species-page header claims Poison/Water**, but
  Dragalge is Poison/Dragon in every generation, PokeAPI included. Left
  as a cited, recorded disagreement in the learnset extractor rather than
  silently trusted or silently overridden — the header type has no
  bearing on the learnset rows themselves.
- **Version footnotes on numeric levels.** A Z-A level-up row's number
  can carry a `{{tt|*|Version 2.0.0 onwards}}`-style tooltip footnote;
  the seeder strips the number first and keeps the footnote text as a
  separate `note` field rather than losing it or leaving it glued to the
  level.
- **Milotic: Beauty still works without Contests.** An earlier fix round
  wrongly modeled Feebas→Milotic's Beauty method as unavailable in every
  Contest-less game. Bulbapedia's Feebas page, verbatim: "In games in
  which Pokémon Contests are absent, condition stats are hidden, but a
  Feebas that has enough Beauty points will still evolve when it is
  leveled up." Beauty is a real hidden stat that never stops being
  checked — Contests are only the in-game way to *raise* it. The
  corrected shape is "Beauty OR Prism Scale" for every Gen V+ game with
  Prism Scale obtainable — confirmed independently by re-running the
  34-game evolution differential, which surfaced exactly **14 corrected
  games** (Black, White, Black 2, White 2, X, Y, Omega Ruby, Alpha
  Sapphire, Sun, Moon, Ultra Sun, Ultra Moon, Sword, Shield). Brilliant
  Diamond/Shining Pearl stays Beauty-only — Prism Scale has no
  Bulbapedia acquisition row for BDSP at all, so showing it there would
  fabricate an item.
- **Sinistcha has two simultaneous, undisambiguated PokeAPI details** for
  Poltchageist→Sinistcha, the same "or" shape Kubfu already needed —
  rendered as both teacups (Unremarkable first, then Masterpiece, per
  Bulbapedia's own prose order) rather than picking one arbitrarily.
- **Kubfu→Urshifu needed to become version-group-aware, not just
  version-locked.** Under Sword/Shield (Isle of Armor) it's a Tower
  choice; under Scarlet/Violet it's using a Scroll of Darkness/Waters
  directly, no tower at all — confirmed live that no other Gen VIII/DLC
  version group ever carries this detail, so a single one-element-list
  table now drives both games' entry guard and detail filter, with no
  dead padding entries left over from the original multi-group guard.
- **Crabrawler→Crabominable gains a second method, Gen IX onward.**
  Sun/Moon/USUM keep the Mount Lanakila level-up method; Scarlet/Violet
  add an Ice Stone method (Bulbapedia: "In Scarlet and Violet, Crabrawler
  evolves when exposed to an Ice Stone"), rendered as an additional
  stage — this is why the Z-A evolution sweep pins at **364** lines, not
  363: gen 9's wider cap includes this extra Ice Stone detail that gen
  8's cap excluded (Crabrawler/Crabominable are Gen VII species).
- **The Scarlet/Violet regional-form caveat set is 40 species, and
  computing it needs availability, not dex-file membership.** Of the 19
  Galarian-form species, only **8** are actually catchable in Scarlet/
  Violet (confirmed independently against
  `scarlet-violet-availability.json`'s 733-id set) — computing the
  intersection against the three SV **dex files** instead gives the
  wrong answer, **5**, because a species can be available in SV (via
  National Dex transfer) without being a member of any of SV's three
  regional dexes. The full caveat set is paldea 2 + hisui 16 + galar 8 +
  alola 15 = **41 memberships across 40 distinct species** (Meowth #52 is
  in both galar and alola), all independently re-derived against the
  committed data for this report.
- **The Alolan-form caveat closes a gap shipped since M12.** Alolan forms
  have been obtainable in every mainline Alola game since Generation VII
  with zero caveat modelled at all, until this milestone's review round
  added `alola-form-species.json` (18 ids) and wired `sun`/`moon`/
  `ultra-sun`/`ultra-moon` into `REGIONAL_FORM_CAVEAT_GAMES`.
- **The PALDEA_CAPS TR quote and the Terarium quote both needed a
  re-fetch to become genuinely verbatim.** A review round caught that
  `PALDEA_CAPS`'s comment paraphrased Bulbapedia's "TR" page, and that
  the Terarium comment in `src/lib/forms.ts` had silently inserted an
  "and" and dropped the source sentence's own trailing clause. Both were
  re-fetched and corrected to exact quotes, cited inline in
  `src/lib/games.ts` and `src/lib/forms.ts` respectively.
- **Two reviewers stalled on the AGENTS.md snapshot, and one child agent
  overlapped with another's file ownership.** Carried forward as a
  process note: `AGENTS.md` is user-owned and regenerated by `next dev`
  on every session start (see the top of this repo's `AGENTS.md`/
  `CLAUDE.md`); a session that snapshots it at start and later diffs
  against that snapshot can misreport a change that `next dev` itself
  made. A reviewer also ran `git checkout --` against `src/lib/games.ts`
  during this milestone, which silently restored it from a stale build
  source map rather than HEAD — the next reviewer had to re-verify the
  file against the actual commit rather than trusting the working tree.
- **Galarian legendary birds (Articuno/Zapdos/Moltres, ids 144-146) are
  part of the 19-id `galar-form-species.json` set**, not a special case —
  confirmed as ordinary members of the existing Sword/Shield-scoped
  fixture, re-derived rather than assumed for this milestone's SV/Z-A
  intersection work.

#### New source traps (added to "Known source traps" below)

- Legends: Z-A's move table, TM list and learnset pages are the **only**
  data this project seeds from Bulbapedia with **zero** PokeAPI
  corroboration for the actual values (only species/move *identity*
  crosswalks to PokeAPI ids) — every other milestone's Bulbapedia
  citations backstop a PokeAPI or Showdown value that disagrees; here
  there is no such value to disagree with in the first place.
- A Bulbapedia species-page's own section header can be simply wrong
  (Dragalge's Poison/Water Z-A header) or mistyped to the wrong template
  entirely (Rotom's TM block using the level-up header) — neither is
  visible from the table's own column headers; both were only caught by
  a second, row-driven parse.
- `champions`, `legends-za` and `mega-dimension` are Pokémon Champions/
  Legends: Z-A/Z-A-DLC version-group tags that can appear on ANY move's
  `past_values`, not just Gen IX moves — the audit gate scans all 919+
  cached moves, not just the Gen IX id range, the same "audit the whole
  dataset, not just the new range" lesson `champions`' own risk item 3
  named in the plan.

#### Residual truth gaps (from the reviewers)

- **Scarlet/Violet flavor text**: PokeAPI carries Scarlet/Violet-tagged
  Pokédex entries for only the 120 Gen IX native species (#906–1025).
  Every other species shown under Scarlet or Violet falls back to
  another game's entry, and the page states plainly which game's entry
  it's showing (`caveats.flavorVersionFallback`, both locales). Legends:
  Z-A has **no** Pokédex flavor text in PokeAPI at all — every species
  falls back the same way, unconditionally.
- **Regional and alternate forms stay species-level for Scarlet/Violet
  and Legends: Z-A**, same shape as Sword/Shield and Legends: Arceus
  before them — carried forward to M16, not solved this milestone.
  Legends: Z-A's own dexes additionally carry 15 regional-form species
  (Alolan/Galarian/Hisuian Meowth, Marowak, Qwilfish, etc.) and 5
  alternate-form species (Female Meowstic, Female Indeedee, Low Key
  Toxtricity, Hoopa Unbound, Eternal Flower Floette — the B3 finding's
  named list) whose real Z-A learnsets differ materially from the
  base-form blocks actually shipped (e.g. Alolan Marowak's real 17
  level-up / 48 TM moves vs. the base Marowak's 14/39) — a species-level
  learnset gap on top of the type/stat/sprite
  gap, disclosed via `caveats.zaLearnsetBaseForm`.
- **Mega Evolution is a shipped Legends: Z-A mechanic but not modeled by this project yet.**
  Species pages under `?game=legends-za` show base stats only, disclosed
  via `caveats.zaMegas`. Showdown's `gen9legends/pokedex.ts` already
  carries the new Mega stats for whenever this is built (M16, battle
  forms).
- **TM label padding**: this project's internal `machine` field is
  always zero-padded width 2 (`tm01`..`tm229`), matching PokeAPI's raw
  slugs exactly. No UI currently renders a 3-digit `TM001`-style label —
  if one ever does, it should format for display rather than change the
  stored `machine` value, per the reverted-3-digit-rule trap above.
- **pt-BR terms for Legends: Z-A's real-time move mechanics** (duration,
  cooldown, wind-up/execution frames, range, "Plus"/"Rogue" variant
  names) are translated but not verified against an official Portuguese
  localization — Z-A released worldwide 2025-10-16 (Bulbapedia infobox;
  updates through 4.0.0 as of 2026-04-02), but no official Brazilian
  Portuguese localization of its real-time move terminology has been
  located. Same disclosed-gap shape as PLA's Agile/Strong Style terms
  from M14.
- **BDSP's Milotic still renders Beauty only** (unchanged from M14) —
  its Prism Scale acquisition table has no BDSP row on Bulbapedia at
  all, so unlike the 14 games corrected this milestone, showing a
  Prism Scale alternative there would fabricate an item that doesn't
  exist in that game.
- **Legends: Z-A keeps trade evolutions as genuine trades**, not
  rewritten to an item-use equivalent the way Legends: Arceus's PLA trade
  evolutions are. Bulbapedia's "Trade Evolution" page, §Legends: Z-A,
  verbatim (also cited in `scripts/verify-evolution.mjs`): "With the
  exception of Milotic, all trade-Evolution Pokémon that exist in this
  game can be found in their fully evolved stage in Hyperspace Lumiose."
  Z-A has an in-game Porygon trade, unlike PLA which Bulbapedia's same
  page calls out as "uniquely within the core series" trade-free — so
  Z-A's trade-evolution details are left as real trades rather than
  curated away.

#### Model roles note

Unchanged from M14: planner is Fable 5.1, implementer is Sonnet 5,
reviewer is Opus 5 — recorded in `AGENTS.md` itself as of `01307d1`
(superseding the older "Sol/Luna/Terra"-style GPT model names an earlier
session had written there). The per-milestone plan lives at
`~/.claude/plans/pokedex-m15-gen9-sv-legends-za.md`.

**The untracked `complete_pokemon_exclusives.md`** at the repo root is
still not part of this project's tracked scope — not staged, not
committed, not read for content by this milestone's work. It's flagged
above as likely M17 (version exclusives) input; ask the user before
tracking, ignoring, or removing it.

### Session record — 2026-09-13 (M16, Forms: regional, partner, alternate, Mega Evolution/Primal Reversion, Gigantamax)

**Commits: `81f3ea0`** (M16-A/A2/B, the forms data layer — registry,
per-gen data, availability, evolutions) and **`9fe6e5a`** ("feat(forms):
M16-C forms go live — per-game form pages, grids, moves, battle forms,
form-aware evolutions", on top of `81f3ea0`) — the resolvers, `?form=`
route, form switch, grids, battle-forms section, evolution overlay and
the new `verify-capabilities.mjs` behavioural checks. This docs write-up
is M16-D and follows as its own commit. Two new gates
land with this milestone: **`verify:forms`** (M16-A, validates
`registry.json`/`gen{6,7,8,9}.json`/`overrides/legends-za.json`) and
**`verify:form-availability`** (M16-B, validates `dex-forms.json`/
`mega-availability.json`/`gigantamax.json`/`form-evolutions.json`) —
`verify:all` goes from 14 to **16 gates**. Both new gates were reported
green (16/16) by the M16-C round-3 reviewer; `verify:form-availability`
alone was independently re-counted at that pass as **96 checks run
offline / 130 online**. No milestone-wide `verify:all` total-checks count
is recorded here because it depends on the still-uncommitted M16-C diff
— the next commit's own report should refresh the status header's count
the way every prior milestone did.

**What shipped, per task:**

- **M16-0 (spike, read-only).** Fact matrices for varieties, dex lists,
  Mega Stone/Gigantamax structure, the Showdown gen6–9 forme chain, and a
  ~70-row form-evolutions draft with Bulbapedia quotes. The Opus review
  of this spike (`m16-0/REVIEW-a-b-c-f-g.md`, `REVIEW-battle-forms.md`)
  found it **not yet safe to build on**: a `<small>` regex that didn't
  span inner markup (5 rows silently mislabeled — 3 Paldean Tauros
  breeds, 2 Urshifu Gigantamax rows), a cosmetic "Partner Cap" Pikachu
  wrongly mapped onto the real Partner (`pikachu-starter`) form, Let's
  Go's own Partner Pikachu/Eevee row missing from the dex-list source
  entirely (it has to come from live PokeAPI instead), a duplicated
  `darmanitan-zen` slug (Galarian Zen and standard Zen colliding), an
  arbitrary `.endsWith("-gmax")` pick for multi-Gigantamax species, all
  104 Hisui-dex rows losing their entry numbers to a `monospace` vs.
  `monospace,monospace` font-family regex, three of four Z-A Mega-ability
  disagreements resolved backwards, and the regional segment-vs-suffix
  miscount that follows below. Every one of these was fixed before
  M16-A/B relied on the spike's fixtures.
- **M16-A (registry + per-gen data + sprites).** `src/data/forms/registry.json`
  — **195 rows**: regional 58 (Alola 18, Galar 20, Hisui 16, Paldea 4),
  partner 2, alternate 2, mega 97, primal 2, gigantamax 34. Per-gen data
  `gen6.json` 50 / `gen7.json` 70 / `gen8.json` 107 / `gen9.json` 161
  rows (cumulative — each already filtered to `introducedGen <= gen`).
  `overrides/legends-za.json`: 3 Mega stat-override rows (Starmie,
  Mawile, Medicham) plus 2 base-species overrides (Medicham #308,
  Meditite #307 — the one pair whose *non-Mega* Z-A stats also differ
  from mainline). `labels.json`: 17 keys (13 form/breed/mode labels + 4
  mechanic terms — Mega Evolution, Mega Evolution Z, Gigantamax, Primal
  Reversion), every one reachable from a registry row's `label.key`.
- **M16-A2 (sprites, Z-A learnsets, Gen IX stat fixture).** Form sprites
  resolve from the game's own bucket (`x-y`, `omegaruby-alphasapphire`,
  `ultra-sun-ultra-moon`, `scarlet-violet` — the only four with real
  PokeAPI form art) and fall through to `forms/default.json` otherwise,
  same pattern as species art; every one of the 195 registry slugs
  except `zygarde-mega` resolves to a URL in
  `src/data/sprites/forms/default.json` (194/195), alongside the plain
  species art itself — see the residual gap below. 16 Z-A regional-form
  learnset blocks (`src/data/learnsets/legends-za.json`'s `forms` array,
  read by `src/lib/forms/learnsets.ts`'s `zaFormLearnset`) split out the
  Alolan/Galarian/Hisuian regional-form species' real Z-A movepools from
  their base-form blocks. A Gen IX stat-change fixture confirms Zacian,
  Zamazenta and Cresselia's existing gen8/gen9 stat changes are correct
  as shipped (a reverse-leak guard, no data changed).
- **M16-B (dex-forms + mega/gigantamax availability + form-evolutions).**
  `dex-forms.json`: all 24 Pokédexes parsed (both Bulbapedia list
  syntaxes on every page), **200 modeled form rows** across **191
  species entries** in the 12 form-bearing dexes (letsgo-kanto 18,
  original-alola 18, updated-alola 18, galar 50, isle-of-armor 19,
  crown-tundra 20, hisui 19, paldea 4, kitakami 2, blueberry 16,
  lumiose-city 8, hyperspace 8), plus the 2-row top-level `extra` block
  for Partner Pikachu/Eevee — 202 modeled form entries in all. These are
  the same per-dex numbers `verify-form-availability.mjs` pins in
  `PINNED_COUNTS`; the file itself remains the source of truth for any
  future recount. `mega-availability.json`: sourced from the Bulbapedia
  "Mega Stone" master table (revid 4626376, 92 stones / 86 species) plus
  all 92 individual stone articles' own per-game availability templates
  and Rayquaza's/the Orbs' own pages (no stone exists for Mega Rayquaza
  or Primal Reversion) — per-game counts X 23 / Y 23 / Omega Ruby 49 /
  Alpha Sapphire 49 / Sun 22 / Moon 22 / Ultra Sun 49 / Ultra Moon 49 /
  Let's Go Pikachu 15 / Let's Go Eevee 15 / Legends: Z-A 98 (every
  mega/primal slug obtainable in Z-A except Mega Rayquaza itself, which
  is recorded in its own top-level `rayquaza` block since it has no
  stone). `gigantamax.json`: **33 rows / 32 species** (Bulbapedia
  "Gigantamax", revid 4624145, its own roster-section sentence, verbatim:
  "There are 32 species of Pokémon that are capable of Gigantamaxing, and
  there are 33 different Gigantamax forms." — Urshifu is the
  two-forms-one-species case). `form-evolutions.json`: a curated, cited table (see below for
  its current row count and the `inferred` disclosure — this file
  changed under this report; the final numbers are in the DATA-SOURCES.md
  section written from the same re-read this record used).
- **M16-C (lib + UI).** `src/lib/forms.ts` split into four focused
  submodules (`src/lib/forms/registry.ts`, `evolutions.ts`, `battle.ts`,
  `learnsets.ts`) so the two client components that need form data
  (`EvolutionChainView`, `MoveTable`) each pull in only the JSON they
  actually read, instead of the full ~575 KB forms data layer (citation
  prose included) that a single monolithic module forced into every
  bundle that touched it — the detail-page client chunk measured
  1.9 MB → 1.8 MB after the split, per the M16-C round-3 review.
  `?form=<slug>` on the species page (`resolveForm`): defaults to the
  arriving dex's own primary form (`primaryFormForDex`/`primaryFormForGame`,
  per decision F3), 404s on an unknown/foreign slug, and renders the
  existing "not in this game" panel with a form-aware message
  (`formNotInGame`) for a known-but-unavailable slug. The form switch
  (`availableForms.length >= 2`) lists every non-battle form for the
  species in the active game. Per-form types/stats/abilities/sprite/moves
  render via `formData`/`formSpriteForGame`/`formLearnsetVariety`; a
  battle-forms section (`BattleFormsSection`, fed by `battleFormsForGame`)
  lists the species' Mega/Primal Reversion and Gigantamax options for the
  active game, gated so Gigantamax only ever shows for the `base` form
  (Bulbapedia: Gigantamax is per-form, e.g. Kantonian Meowth only, not
  its Alolan/Galarian counterparts). Grids (`DexGrid`/`PokemonCard`) show
  each species' dex-primary form's sprite, types and label, resolved
  server-side and passed down as plain props — never the raw forms data
  layer — with a dev-only runtime guard (`isBattleFormSlug`,
  `src/lib/battle-form-guard.ts`) that throws if a battle-form slug ever
  reaches a grid card. The evolution chain view overlays curated
  form-evolution rows onto the species-level PokeAPI chain, resolving a
  page's own species backward to its ancestors' correct forms and
  requiring an *explicit* `to.form` (never inferring a child's form from
  dex primacy) — see the `formConvention` note quoted in DATA-SOURCES.md.
  The one retired-caveat mechanism kept from M14/M15 is
  `caveats.zaLearnsetBaseForm` (Legends: Z-A's 5 non-regional alternate-
  form species whose real Z-A movepool isn't split from the base-form
  block); `hisuiForm`, `galarForm`, `alolaForm`, `regionalForm`,
  `hisuiDex` and `zaMegas` are all gone from both locale files, replaced
  by real per-form data. `verify-capabilities.mjs` gained real
  behavioural checks against the actual `GAMES` array and `src/lib/forms.ts`
  (not text-regexed source): `formsForGame` resolves at least one real
  non-base form for at least one species in every form-bearing game;
  every Legends: Z-A Mega/Primal's `formData.abilities` resolves to an
  empty array; no game's `formsForGame` output ever includes a
  mega/primal/gigantamax slug (grids never receive a battle form); and
  `isBattleFormSlug` is checked exhaustively against all 195 registry
  slugs (0 misses among the 133 mega/primal/gigantamax slugs, 0 false
  positives among the other 62).

#### The reviewer-forced corrections

Every item below is a genuine defect the coordinator's own brief or the
implementer's first pass got wrong, found and fixed across the M16-A/B/C
review rounds (`m16-a-review/`, `m16-b-review/`, `m16-c-review/`
scratchpad reports) — recorded the way M9–M15's own "what the plan got
wrong" sections are, so a future milestone doesn't re-learn them:

- **Prefix-vs-segment Mega rule (4 formes → later corrected to a full
  segment match).** The registry's Mega/Primal scope predicate must
  match a `-mega`/`-mega-x/-y/-z`/`-primal` **segment**, not merely a
  trailing suffix or leading prefix — a first pass under-matched and a
  coordinator fix-round message expected 95 mega rows; the live
  segment-match re-derivation is genuinely **97**, confirmed independently.
- **Meowstic megas.** `meowstic-male-mega`/`meowstic-female-mega`
  (Showdown formes `M-Mega`/`F-Mega`) are real, legitimate PokeAPI
  non-default varieties admitted by the corrected segment rule — not a
  bug, and the implementer's call not to force the registry back down to
  95 was the right one.
- **Self-referential `verify-forms` cache keys.** The gate originally
  read the *exact* cache entries `seed-forms.mjs` itself had written
  (`pokemon-<slug>`, `showdown-pokedex`), so it could only ever replay
  the seeder's own bytes — a cache-poisoning test (Charizard-Mega-X's
  attack stat corrupted to 199) passed 29/29 anyway. Fixed by giving
  every verify-forms network call its own `verify-forms-*` cache-key
  prefix and its own from-scratch Showdown parser, never imported from
  the seeder. `verify-form-availability.mjs` had the identical trap on
  its dex-forms/mega-availability re-parser (a character-identical regex
  to the seeder's own) — fixed the same way, with an `independentBlocks()`
  structural re-derivation. Recorded in this project as "the
  self-referential-gate lesson, twice" already (`docs/HANDOFF.md`, M14);
  this makes it four times.
- **Ability-pins infobox truth.** Bulbapedia's species infobox
  `abilitym`/`abilitym2` field is authoritative wherever it exists. Where
  it does: PokeAPI is right and Showdown is wrong for 3 Mega-Z formes
  (Absol-Mega-Z → **Sharpness**, not Showdown's Magic Bounce;
  Garchomp-Mega-Z → **Levitate**, not Sand Force; Lucario-Mega-Z →
  **Aura Guard**, not Adaptability — Showdown had copy-pasted each
  regular Mega's own ability) plus Golisopod-Mega → **Tough Claws** and
  Baxcalibur-Mega → **Thermal Exchange only**. Where no `abilitym` field
  exists at all (Heatran-Mega, Darkrai-Mega, Zeraora-Mega, Tatsugiri-Mega
  ×3, Zygarde-Mega, Magearna-Mega ×2): Showdown is right and PokeAPI's
  empty ability array is its own ingestion gap. A first pass had this
  backwards for 3 of 4 spot-checked cases before the infobox rule was
  applied consistently.
- **Gen 6–8 form data was coverage-only, ungated.** The first
  `verify-forms.mjs` only checked that a slug appeared in `gen6–8.json`,
  never that its types/stats/abilities were right; mutations proving
  this (wrong stats, wrong hidden-ability flag) passed silently. Fixed
  with a full independent chain re-derivation (own parser, own cache
  keys) plus an explicit `past_abilities` pin for the 5 documented Hisui
  formes' gen8→gen9 hidden-ability changes.
- **Z-A override values were asserted for shape, never for value.** The
  gate checked that the 3 Mega rows and the citation existed, never the
  18 actual stat numbers inside them — reverting Mega Mawile's Attack
  from 147 back to its mainline 105 passed silently. Fixed with a
  verbatim assertion of all 18 values against a fresh fetch of the
  pinned `mods/gen9legends/pokedex.ts`, plus a byte-verbatim citation
  check (the Medicham quote had been copied in Starmie's `{{g|...}}`
  wikilink style rather than the page's own `[[Pokemon Legends: Z-A]]`
  style).
- **Tauros `<small><br>`-spanning parser bug.** The M16-0 spike's label
  regex (`<small>([^<]+)<\/small>`) can't see through inner markup, so
  any `<small>Paldean Form<br>Combat Breed</small>`-shaped label loses
  everything after the `<br>` — 5 rows fell through to a bare "base"
  label (3 Paldean Tauros breeds, 2 Urshifu Gigantamax rows). Fixed with
  a `[\s\S]*?` span-matching regex.
- **`darmanitan-zen` dangling slug.** Emitted into both `galar` and
  `crown-tundra` dex-forms rows with no registry row, no per-gen data, no
  label and no sprite behind it — the seeder modeled Unovan Zen Mode's
  dex-list appearance without ever admitting the Unovan Standard Mode it
  belongs to. Removed entirely (Unovan Zen Mode stays a documented
  M16b-backlog gap, not a half-modeled dangling reference);
  `crown-tundra`'s modeled-row count moved 21 → 20 as a direct result.
- **Sun/Moon 21 → 20 Mega Stones.** The single difference is **Diancite**:
  the "is this cell non-in-game" regex stripped `[[#Distribution|Event]]`
  and `''[[Trade]]''` but not the `<br>` between them, so the cell still
  read as non-empty and scored as in-game availability when it should
  have scored event/trade-only. Confirmed three independent ways: the
  Mega Stone article's own Sun/Moon event table is a separate 27-row
  table; 47 (Ultra Sun/Ultra Moon) − 27 = 20; and Diancie isn't an Alola
  Pokédex member at all, per the article's own prose, verbatim: "In
  {{pkmn|Sun and Moon}}, only the Mega Stones for Pokémon in the [[List
  of Pokémon by Alola Pokédex number in Pokémon Sun and Moon|Alola
  Pokédex]] can be purchased."
- **Primal Reversion missing entirely.** `kyogre-primal`/`groudon-primal`
  registry rows and the Blue Orb/Red Orb wikitext both existed, but the
  seeder only iterated the 92-row Mega Stone roster — the Orbs, which
  have no stone at all, were dead-ended. Fixed by wiring the Orb
  branches in directly (Kyogre/Groudon are now correctly listed for
  Omega Ruby, Alpha Sapphire, Sun, Moon, Ultra Sun, Ultra Moon and
  Legends: Z-A's Mega Dimension). `magearna-original-mega` had the same
  shape (Magearnite maps only to `magearna-mega`, leaving the Original
  Magearna Mega row unreachable) — fixed one release later, in the M16-B
  round-3 pass.
- **Scyther → Scizor's Legends: Arceus leg was missing entirely.**
  `fe-095` (Scyther → Scizor via Metal Coat, `legends-arceus`) was added
  after the review rounds above closed, to give this exact species pair
  a cited PLA override the same way Sneasel → Weavile already had one —
  see "Sneasler's Legends: Arceus method" above, which explicitly
  contrasts the two.
- **Heatranite 88 → 89 (the Z-A Mega Stone roster-count question).** An
  early miscount put the Z-A-availability Mega Stone total at 88; the
  real figure is 89 (70 base-game + 19 Mega Dimension stones). The
  single-stone cause: Heatranite's own availability row on Bulbapedia is
  a *combined* `{{gameabbrev9|ZA}}{{gameabbrev9|MD}}` cell sitting inside
  the ordinary acquisition table, which a first pass misread as
  Mega-Dimension-only rather than base-game-available-and-also-in-MD.
- **Sneasler's Legends: Arceus method, twice.** Bulbapedia distinguishes,
  in consecutive sentences, "levels up while holding a Razor Claw"
  (the general, item-holding method) from "evolves when exposed to a
  Razor Claw" (Legends: Arceus's actual item-*use* mechanic, matching
  every other PLA item evolution in the file). Sneasel→Sneasler *and*
  Sneasel→Weavile were both modeled with the wrong (holding) kind for
  their PLA leg; the fix was reverted once between review rounds before
  landing for good, split into their own `useItem` rows with the right
  day/night qualifier.
- **Primary form was never supposed to be a battle form (Alcremie,
  Urshifu).** A `primary = rows[0]` fix for a different defect had the
  side effect of making Gigantamax the *dex-primary* form for two
  species whose every other listed row is an M16b-backlog cosmetic/style
  variant — Galar's Alcremie (`primary: "alcremie-gmax"`) and Isle of
  Armor's Urshifu (`primary: "urshifu-single-strike-gmax"`) — a direct
  violation of F4 ("battle forms never appear in grids or dex counts").
  Fixed by excluding mega/primal/gigantamax kinds from primary-form
  computation, falling back to a synthetic `"base"` for these two.
- **Child-form inference.** A form-evolution row with no explicit
  `to.form` let the runtime *guess* the child's form from the arriving
  dex's own primacy — so, for example, a Kantonian Vulpix's Fire Stone
  evolution rendered as "Ninetales/Alolan Form" under any game whose
  active dex happens to default to the Alolan row. Fixed by requiring
  every row whose child species has *any* modeled form anywhere in
  `dex-forms.json` to carry an explicit `to.form` (a real region key, or
  the literal string `"base"`) — see the `formConvention` field quoted
  in DATA-SOURCES.md. 17 rows needed the explicit fallback across 42
  game-instances before this was closed.
- **Per-game pair gating.** A (parent species, child species) pair that
  *is* form-gated in some game (e.g. Meowth → Perrserker, Sword/Shield-only)
  was falling back to the form-blind species-level PokeAPI chain in any
  *other* game simply lacking a row for that pair — so Alolan Meowth
  under Legends: Z-A, or Galarian Yamask under Sun/Moon, wrongly kept
  their Kantonian-only evolution targets. Fixed by computing "is this
  pair form-gated at all" from the full unfiltered row set
  (`allFormEvolutions`), separately from "does a row license it for this
  specific game" (`formEvolutionsForGame`).
- **Mid-chain `?form=`.** The evolution view only applied the page's
  active `?form=` when the page's own species was the chain's root — any
  non-root species page (e.g. `/pokemon/53?game=sword`, Persian) either
  rendered the wrong form throughout the chain or, in the worst
  regression, dropped the page's own species out of the rendered chain
  entirely. Fixed with backward ancestor-form resolution anchored on the
  page's actual species, not just the chain root.
- **Partner Pikachu/Eevee's evolution.** Bulbapedia states plainly that
  the Let's Go partner form "cannot evolve"; the curated suppression
  rows (`to: null`, `cannotEvolve: true`) existed from the first pass but
  were unreachable — `FormEvolutionRow.to` was typed non-nullable, and
  the rows keyed `from.speciesId` on the Partner form's own PokeAPI
  `pokemonId` (10158/10159) rather than the ordinary national id the
  overlay was matching against. Fixed by making `to` nullable and adding
  `formRegistryRowByPokemonId` so a form-scoped row can be looked up by
  its own pokemonId when the ordinary national id isn't distinctive
  enough to say "this rule is specifically about the Partner form."

#### Process incidents

Four Sonnet 5 implementer subagents halted mid-task during this
milestone, each declining to write Legends: Z-A / Mega Dimension stat,
ability or availability values on the stated belief that data for a
late-2025-released game and its DLC was outside what could legitimately
be sourced live and therefore risked being fabricated. The fix was a
brief-wording change telling the
implementer explicitly that live Bulbapedia/PokeAPI/Showdown fetches for
Legends: Z-A are real, current, verifiable sources regardless of the
implementer's own training-data cutoff, and that declining to transcribe
a live, cited fetch is not the safe default here — the risk this project
actually guards against is an *uncited* value, not a *post-cutoff* one.
Every Z-A/Mega Dimension figure in this milestone (the 97 mega rows, the
3+2 override stat blocks, the 98-slug Z-A availability list, the 89-stone
Mega-Dimension-inclusive roster) carries a Bulbapedia revid or a pinned
Showdown SHA precisely because that fix held.

#### Traps (added to "Known source traps" above)

- **Bulbapedia dex-list pages use two syntaxes, on every single page, not
  as an either/or split between "modern" and "old" dexes.** All 24 dex
  lists carry both the inline `{{rdex/...}}` form-tagged template style
  and the older `{{MSP/N|...|form=X}}` table-row + `<small>` style
  somewhere on the page; a parser that only handles one silently drops
  every row in the other style. Always parse both.
- **A `<small>` form label can span a `<br>`.** `Paldean Form<br>Combat
  Breed`-shaped labels need a multiline-spanning regex; a `[^<]+`-style
  pattern silently truncates at the tag boundary, producing a blank/base
  label rather than an error.
- **`letsgo-kanto` and `extended-sinnoh` are a base section plus an
  expansion section on the same Bulbapedia page**, not two separate
  articles — a parser keyed to one `<h2>`/table per page misses the
  second section's rows entirely (this is where Let's Go's own Kanto-dex
  Alolan-form rows and Extended Sinnoh's post-Platinum additions live).
- **`mods/gen9legends` in the pinned Showdown SHA is Legends: Z-A, not
  Champions** — Champions has its own separate `mods/champions` (and
  `mods/championsregma`). Confusing the two would silently apply Z-A's
  Mega overrides to the wrong game or vice versa.
- **Legends: Z-A has no Abilities mechanic at all** (Bulbapedia,
  verbatim, already cited in DATA-SOURCES.md's capabilities section:
  "Abilities, breeding, and Eggs are not featured in this game"), so
  every Mega/Primal form under `legends-za` must render with **no**
  ability — never the mainline Mega's own ability alongside the
  Attack-stat compensation (Mega Starmie/Mawile/Medicham's +40/+42
  Attack overrides exist *because* Z-A removes Huge Power/Pure Power;
  keeping the old ability too would double-count the buff).
- **PokeAPI's ability array is empty for every Mega Dimension-era Mega**
  (Heatran/Darkrai/Zeraora/Tatsugiri ×3/Zygarde/Magearna ×2 Megas) —
  that emptiness is an *ingestion gap*, not a "no ability" fact, and
  Showdown is the correct source for these. Conversely, Showdown
  actively **copies the wrong ability** for 3 Mega-Z formes (Absol,
  Garchomp, Lucario) plus Golisopod-Mega and Baxcalibur-Mega — PokeAPI
  and the Bulbapedia `abilitym` infobox field are correct for those. The
  infobox field's presence or absence is the deciding signal, not a
  blanket "trust source X" rule.
- **PokeAPI's per-form VG learnset presence is a HOME-transfer superset
  signal, not an in-game-original signal** — a form can show
  `version_group_details` for a VG it was only ever transferred into via
  Pokémon HOME, not one it was originally obtainable in. Treat a
  PokeAPI-VG disagreement with a Bulbapedia dex list as this superset
  effect first, not as a seeding bug, before investigating further.
- **Gigantamax varieties carry an empty `moves` array in PokeAPI by
  construction** — a "this form has zero learnset moves" check must
  explicitly skip every `kind: "gigantamax"` row, or every one of the 34
  Gigantamax rows reads as a false learnset-coverage failure.
- **`zaDebut` must never be derived from `introducedVersionGroup`.** All
  49 Z-A-era Mega rows carry `introducedVersionGroup: "mega-dimension"`
  regardless of whether Bulbapedia actually documents them as base-Z-A
  or Mega-Dimension-exclusive Megas (e.g. Starmie/Meganium/Clefable
  debut in base Z-A, not the DLC) — `zaDebut` is seeded from its own
  independent per-species Bulbapedia fixture (`forms-za-debut-2026-09-13.json`,
  26 base / 23 mega-dimension of the 49), never inferred from the shared
  version-group tag.
- **Zen Mode has a scope hole the registry doesn't close.** Only
  `darmanitan-galar-zen` is modeled (a `battleOnly` regional row, with
  gen8/gen9 data, a `zenMode` label and a sprite). The Unovan
  Darmanitan/Darumaka pair is not in the M16 registry at all — the
  dangling `darmanitan-zen` slug that the dex-forms seeder briefly
  emitted was Unovan Zen Mode's dex-list appearance with nothing behind
  it, and was removed (see the corrections above). Unovan Zen Mode is
  explicitly part of the M16b backlog below, not a silent omission.
- **`form-evolutions.json` row conventions carry real meaning in what's
  absent, not just what's present.** An absent `from.form` means *the
  base form, and only the base form* — never "any form." An absent
  `to.form` used to mean "guess from dex primacy" and is now **forbidden**
  wherever the child species has any modeled form at all — `to.form`
  must be the literal region key or the literal string `"base"`. A
  gated (parent, child) pair with zero rows for a specific game must
  render as "no evolution shown" for that game, never fall back to the
  form-blind species-level chain — see "per-game pair gating" above.

#### Residual truth gaps / M16b backlog

- **Unmodeled dex-list form rows.** `dex-forms.json`'s own `unmodeled`
  field lists, per dex, every Bulbapedia dex-list row this milestone
  chose not to model as a registry form — cosmetic/battle-form/M16b-scope
  rows that are still genuine dex-list entries. Representative species,
  resolved from the `speciesId` of each `unmodeled` entry (the entries
  themselves carry the Bulbapedia *form* label verbatim, e.g. "Plant
  Cloak", "Overcast Form", not a species name): Rotom's six forms
  (Heat/Wash/Frost/Fan/Mow + base, unmodeled in 7 dexes — extended-sinnoh,
  kalos-mountain, galar, hisui, paldea, blueberry, hyperspace);
  Burmy/Wormadam's three Cloaks; Cherrim's Overcast/Sunshine;
  Shellos/Gastrodon's West/East Sea; Unown's 28 letter forms; Deoxys's
  four Formes; Giratina's Altered/Origin; Shaymin's Land/Sky; Basculin's
  Blue/Red-Striped; Darmanitan's Zen Mode; Kyurem's Black/White;
  Meloetta's Aria/Pirouette; Genesect's four Drives; Vivillon's 20
  Patterns; Floette's 6 colors including Eternal Flower; Aegislash's
  Blade/Shield; Zygarde's Complete/10%/50%; Oricorio's four Styles;
  Lycanroc's three Forms; Wishiwashi's School/Solo; Minior's Core
  colors/Meteor; Necrozma's Dusk Mane/Dawn Wings/Ultra fusions;
  Toxtricity's Low Key Form; Alcremie's 9 Sweet/Cream combinations;
  Eiscue's Ice/Noice Face; Zacian/Zamazenta's Crowned formes; Eternatus's
  Eternamax (deliberately excluded, per F1 — not obtainable); Urshifu's
  Single/Rapid Strike Styles; Enamorus/Landorus/Thundurus/Tornadus's
  Incarnate/Therian; Palafin's Zero/Hero Forms; Tatsugiri's
  Curly/Droopy/Stretchy (the dex-list appearance, distinct from the 3
  Mega rows already modeled); Squawkabilly's four Plumages; Gimmighoul's
  Chest/Roaming; Ogerpon's four Masks; Terapagos's Normal/Terastal/
  Stellar; the Isle of Armor/Crown Tundra's own Full Belly/Hangry Mode
  (Morpeko). All of this is proposed as **M16b**, not silently dropped.
- **Unovan Zen Mode** (Darmanitan #555's standard-form Zen Mode) remains
  unmodeled — Galarian Zen Mode (`darmanitan-galar-zen`) ships as a
  `battleOnly` registry row with full gen8/gen9 data. See the trap above.
- **The 5 Z-A alternate-form learnsets stay a base-form-only caveat**
  (`caveats.zaLearnsetBaseForm`, unchanged from M15): Female Meowstic,
  Female Indeedee, Low Key Toxtricity, Hoopa Unbound, Eternal Flower
  Floette.
- **`form-evolutions.json`'s 31 `inferred: true` rows** (of the file's
  final **99** total rows — re-read for this report, after `fe-095` was
  added and the two Z-A trade rows below were resolved; see
  DATA-SOURCES.md for the full disclosed list and reasoning per row, now
  surfaced by the file's own `inferredRowsNote`/`inferredRows` fields)
  extend a cited Bulbapedia mechanic to a game the cited page doesn't
  itself name — most commonly Let's Go Pikachu/Eevee or Legends: Z-A, on
  the reasoning that an unbranched mechanic with no documented
  game-specific override should carry over unchanged. Disclosed, not
  hidden — but genuinely a weaker citation tier than the other 68 rows.
- **Z-A trade-evolution rows are explicitly resolved as "left open," not
  inferred.** `form-evolutions.json` carries **zero** trade-kind rows for
  `legends-za`: `fe-029` (Slowpoke → Slowking, trade holding King's Rock)
  and `fe-063` (Scyther → Scizor, trade holding Metal Coat) both had
  `legends-za` removed from their `games` list during this milestone,
  with the gap recorded directly in `fe-063`'s own `inferred` reasoning
  field — Scizor's Z-A availability entry names no method at all, and
  Bulbapedia's "Trade" article (revid 4577839) never mentions Legends:
  Z-A — so whether ordinary trade evolution works in Z-A, or what (if
  anything) replaces it, is undetermined and deliberately not guessed
  at. (Contrast `fe-095`, added this same milestone: Scyther → Scizor's
  Legends: **Arceus** leg genuinely does have a cited item-based
  override — Metal Coat exposure, not trade — which is exactly why that
  leg is a separate row rather than an extension of `fe-063`.)
- **Gigantamax stays a badge + list only** — no stat/type/ability change
  (true to Bulbapedia) and **no G-Max Move data modeled** at all.
- **Mega availability includes event/Mystery-Gift-only stones without a
  separate flag surfaced in the UI** — `mega-availability.json` records
  `mysteryGift: true` on Z-A's Diancite/Mewtwonite X/Mewtwonite Y rows,
  but nothing in the detail page currently distinguishes "buy this in
  the overworld" from "Mystery Gift only" for the player.
- **`fe-095` (Scyther → Scizor, Legends: Arceus) is the one form-evolution
  row with no PokeAPI chain cross-check.** Its own `pokeapi` block reads
  `{chainId: null, agrees: null, note: "not independently re-checked this
  session"}` — the row is Bulbapedia-cited (revid 4615567) but, unlike
  its neighbours, was never reconciled against `/evolution-chain/`. Worth
  closing in M16b alongside the two Sneasel chain-agreement exemptions
  (`fe-032b`, `fe-033b`) already recorded in
  `verify-form-availability.mjs`.
- **`legends-za.json`'s client-bundle size** (Legends: Z-A's own move/TM/
  learnset tables, unrelated to forms) is unaffected by the M16-C
  bundle-size fix and remains as large as it was at M15 — the fix in
  this milestone only addressed the *forms* data layer's own client
  footprint.
- **`registry.json`'s `zaDebut` field is seeded but unused.** No
  resolver or UI component reads it yet — it exists for a future
  "debuts in Z-A" note on the battle-forms section, per its own inline
  comment in `src/lib/forms/registry.ts`.
- **`zygarde-mega` has no sprite.** It is the single registry slug absent
  from `src/data/sprites/forms/default.json` (194 of 195): PokeAPI's
  `sprites.front_default` for that variety is genuinely `null`, not a
  seeding miss. Pinned as a documented exception in both
  `seed-sprites.mjs` (`FORM_DEFAULT_MISSING`) and `verify-sprites.mjs`,
  which re-verifies each run that the gap is still real upstream.
- **Hisuian-form pt-BR names fall back to English** where Bulbapedia
  carries no `|pt_br=` line at all (`hisuianForm`, `partnerPikachu`,
  `partnerEevee` in `labels.json`) — a disclosed English-fallback, not a
  missing translation.
- **pokemondb was not used as a cross-check source for any forms
  dataset** in this milestone — every forms citation traces to Bulbapedia
  (primary) with PokeAPI/Showdown corroboration, unlike the species-level
  data pipeline's three-source pattern.

#### Model roles note

Unchanged from M14/M15: planner is Fable 5.1, implementer is Sonnet 5,
reviewer is Opus 5 (`AGENTS.md`). The per-milestone plan lives at
`~/.claude/plans/pokedex-m16-forms.md`.

### Remaining work

- **M16 — Forms.** **Shipped** (data layer at `81f3ea0`, runtime/UI at
  `9fe6e5a`). Regional (Alolan/Galarian/Hisuian/Paldean), Partner (Let's Go
  Pikachu/Eevee) and the two non-regional dex-list alternate forms
  (Basculin White-Striped, Ursaluna Bloodmoon), plus Mega Evolution/
  Primal Reversion and Gigantamax as full per-game data switches, are
  live across all 37 games.
- **M16b — Alternate formes (proposed, not scheduled).** Every other
  alternate forme with distinct data that M16 deliberately deferred —
  see "Residual truth gaps / M16b backlog" above for the full species
  list (Rotom, Wormadam, Deoxys, Giratina, Shaymin, Kyurem, Meloetta,
  Genesect, Vivillon, Floette, Aegislash, Zygarde, Oricorio, Lycanroc,
  Wishiwashi, Minior, Necrozma, Toxtricity, Alcremie, Eiscue, Zacian/
  Zamazenta Crowned, Urshifu, the Forces of Nature's Therian formes,
  Palafin, Tatsugiri's dex-list appearance, Squawkabilly, Gimmighoul,
  Ogerpon, Terapagos, Morpeko) and Unovan Zen Mode. The registry's data
  model is already generic enough that this is "more rows," not a
  redesign.
- **M17 — Version exclusives**, after M16b. `complete_pokemon_exclusives.md`
  (untracked, user-owned) is likely input for this milestone.
- **UI revamp**, after M17 — scope not yet planned.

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

**Model roles (user decision, 2026-09-01):** implementers are Sonnet 5
subagents; every task is followed by an Opus 5 reviewer subagent that
re-runs the gates itself, opens the cited Bulbapedia pages, and
mutation-tests every new gate both directions. The main session only
orchestrates (prompts, relaying fix lists, commits, pushes, the milestone
report). The user gets a report and a go/no-go at the end of every
milestone. The per-milestone plan lives at
`~/.claude/plans/c-users-muril-documents-opencode-projec-effervescent-wind.md`.

Lessons from M9d–M10 worth keeping:

- **A process restart can lose an implementer mid-fix.** When resuming,
  `git status` + grep for the fix markers first; hand the remaining list to
  a fresh implementer with "check whether each item is already done".
- **Data lands before the flip.** `GEN_MAX_SPECIES`/`NATIONAL_MAX` in
  gen-config may lead `GENERATIONS` by one generation; `TARGET_GENS` is the
  switch; the `src/lib` Records hold the new key behind a `StagedGeneration`
  alias until the flip removes it. The structural gate in verify-evolution
  encodes this rule.
- **Bump a shared constant → run every seeder**, not just the gates. M10-a's
  `NATIONAL_MAX` bump broke `seed-sprites` vs `verify-sprites` silently; the
  reviewer caught it, `verify:seeders --dry-run` did not (it stops before
  that assertion).
- Reviewers should be told what the implementer *claimed* and asked to
  verify it: one flip implementer wrote a false "not audited" note into the
  docs about a whitelist that existed.
- Implementers must not create files outside the repo (one left a
  `.claude/launch.json` in the orchestrator's working directory to run the
  dev server).

### Session record — 2026-09-08 (M11, Generation VI — the flip + multi-dex UI)

**Five commits** (`16cd8e4` M11-0 hardening, `5ad95a6` M11-a dexes,
`18c40a1` M11-b stats/abilities/moves, `075d9ed` M11-c TMs/sprites/type-chart,
plus this session's M11-d flip). **`npm run verify:all` green, 12 gates,
6949 checks online** (up from 4630 at the end of M10; 1800 checks with 32
skipped with `--offline`, across seven network-dependent gates: history 2,
dex 12, sprites 2, stats 8, abilities 4, moves 1, evolution 3). `npm run
lint`, `npx tsc --noEmit` and `npm run build` all
green; `verify:seeders` confirms the seeders re-run without touching
`src/data` (the M11-a/b/c staged files were data-complete already).

What landed in the flip (M11-d):
- `GENERATIONS = [1,2,3,4,5,6]`; four new games (`x`, `y`, `omega-ruby`,
  `alpha-sapphire`); `TARGET_GENS` in `scripts/lib/gen-config.mjs` widened to
  match, and the M11-staging-only local knobs (`STAT_ABILITY_GENS` in
  `seed-gen-data.mjs`, `TYPE_CHART_SEED_GENS`/`TYPE_CHART_GENS` in
  `seed-type-chart.mjs`/`verify-type-chart.mjs`) were deleted in favor of
  reading `TARGET_GENS` directly, same pattern as every prior flip.
  `PENDING_VERSION_GROUPS` (verify-tms) and the four-dex/two-file
  `EXPECTED_ORPHANS` entries (verify-seeders) went back to empty/baseline.
- **The multi-dex tab strip** (`src/components/DexTabs.tsx`): renders one
  pill per `game.pokedexes[]` entry, `null` for every single-dex game (Gens
  I–V, and Gen VI's own ORAS). Two new shared helpers replace what was
  duplicated per-page: `resolveDex(game, raw)` (`src/lib/dex.ts`) and
  `resolveGame(gen, raw)` / `gameQuery(game, dex?)` (`src/lib/games.ts`).
  `gameQuery` only ever emits `&dex=` when the game has more than one
  pokedex AND the target isn't that game's own default — this is what keeps
  every Gen I–V URL byte-identical to before this milestone, qualified as
  byte-identical for every `?game=`-bearing URL (`PokemonCard` now always
  emits `?game=`, so a bare `/gen/N` differs) (verified: no `dex=` param
  appears anywhere under `?game=red`).
- **Four new evolution kinds** (`affection`, `upsideDown`, `rain`,
  `partyType`) in `src/lib/evolution.ts`. The `affection` branch is checked
  **before** `knownMove`/`knownMoveType` in `methodFromDetail` — Sylveon's
  evolution detail carries both `min_affection` and `known_move_type: fairy`
  simultaneously, and checking type-of-move first would have silently
  dropped the affection requirement.
- **Six new `LOCATION_REGION` entries**, all confirmed live by running the
  unknown-kind sweep rather than guessed up front: `kalos-route-13` /
  `new-mauville` (Magnezone/Probopass), `kalos-route-20` / `petalburg-woods`
  (Leafeon), `frost-cavern` / `shoal-cave` (Glaceon) — X/Y sites map to
  region `"kalos"`, ORAS sites to `"hoenn"`.
- A compile-time-adjacent totality guard for `dex.names` i18n: extended
  `scripts/verify-capabilities.mjs` (already brace/regex-parses `games.ts`)
  with a check that parses `PokedexId` out of `dex.ts` and asserts both
  `messages/en.json` and `messages/pt.json`'s `dex.names` have exactly that
  key set, in both directions. Chose to extend the existing gate rather than
  add a 12th one, per the "simpler: extend verify-capabilities.mjs" option.
- Added a dedicated `verify-dex-routing.mjs` gate (the 12th) that exercises
  `resolveDex`/`resolveGame`/`gameQuery` directly, importing the real
  `src/lib/games.ts` and `src/lib/dex.ts` under plain Node via
  `--experimental-strip-types` plus a small module-hook pair
  (`scripts/lib/alias-hook.mjs` registers `scripts/lib/alias-resolver.mjs`
  via `node:module`'s `register()`), which resolves the `@/` tsconfig
  alias to `src/` and loads `.json` imports directly — no bundler needed.
  `verify-all.mjs` gained a `GATE_NODE_ARGS` map so this one gate can run
  with extra Node flags while every other gate keeps running as plain
  `node scripts/verify-<gate>.mjs`, with `--offline` forwarding unchanged.

What reviewers should re-check if this ships without a fresh review pass:
- The exact `LOCATION_REGION` slugs above were taken from a live sweep
  output, not written speculatively — but the six English/Portuguese
  `locations.*` labels added alongside them (Route 13/20, New Mauville,
  Petalburg Woods, Frost Cavern, Shoal Cave) were translated by hand and
  not cross-checked against Bulbapedia's official localized place names.
- `pokemon/[id]/page.tsx`'s `dexNumberForGame` still always resolves to the
  FIRST pokedex in `game.pokedexes` order that contains the species,
  regardless of the page's own resolved `?dex=` tab — documented inline,
  matches pre-M11 single-dex behavior, but worth a second look given how
  central multi-dex resolution is to this milestone.
- Gen VI has reachable national-fallback cases in both directions —
  Chespin (#650) under Omega Ruby (not in updated-hoenn) and Clefairy
  (#35) under X (not in any Kalos dex) both render the National number
  plus the notInGameDex banner; verified live. A 650–721 sweep misses
  them because the excluded species are earlier-generation returns, not
  Gen VI natives.

### Session record — 2026-09-09 (M12, Generation VII — staged data + the flip)

**Two commits** (`6c8b884` M12-a/b/c staged data, plus this commit for
M12-d, the flip). **`npm run verify:all` green, 12 gates, 9071 checks
online** (up from 6949 at the end of M11; 2259 run / 41 skipped with
`--offline`). `npm run lint`, `npx tsc --noEmit` and `npm run build` green.
**Generation VII is playable: six games, three dexes, capabilities doing
real work for the first time.**

This session **resumed an interrupted one.** The working tree already held
a complete Gen VII data-staging pass (dexes, gen7 stats/abilities, moves,
type chart, TMs) but no gate coverage, and `verify:offline` failed on the
three orphaned TM files. Worth knowing for next time: **the interruption
was not where it looked.** Stage c appeared done, but sprites had never
been seeded at all — `seed-sprites.mjs` was demanding exact 1–809 coverage
for a key whose upstream data stops at 807, and the seeder had been failing
silently into a gate nobody had extended yet.

What landed in the staged half (M12-a/b/c):
- `STAGED_GENS = [...TARGET_GENS, 7]` while `TARGET_GENS` stayed `[1..6]`,
  so every gate verified Gen VII *before* any runtime resolver could see
  it. Deleted at the flip, same as M11's staging knobs.
- Four real data bugs found by the gates and fixed at the seeder/override
  layer, each documented as a trap above: Minior's Core-vs-Meteor forme
  inversion; the four Tapus' dropped hidden ability; four moves carrying
  Let's Go-exclusive values; the sparse USUM sprite bucket.
- `verify-abilities` gained a guard for the *inverse* failure — an ability
  seeded earlier than its audited debut is now a hard FAIL instead of being
  absorbed into the existing unrecorded-addition WARN. That gap is what let
  the discarded first version of the Tapu fix pass green.

What landed in the flip (M12-d):
- `GENERATIONS = [1..7]`; six games registered (`sun`, `moon`,
  `ultra-sun`, `ultra-moon`, `lets-go-pikachu`, `lets-go-eevee`); all
  single-dex, so `DexTabs` renders `null` for every one.
- **Capabilities stopped being decorative.** `gameHasAbilities` dropped its
  `gen >= 3` shortcut for `capabilities.hasAbilities`. Reviewing that
  change found the gate was previously passing by accident: Gen I/II games
  declared `hasAbilities: true` and rendered nothing only because
  `abilitiesForGen` returned `null`. They now declare `NO_ABILITIES_CAPS`
  (and Gen I additionally `hasHeldItems: false` — held items debut in Gen
  II), so the capability is the reason, not a coincidence.
- HM wording is capability-driven across `GenNav`, `TmList` and
  `MoveTable`, in both locales — no Gen VII page says "HM" anywhere.
- Evolution: `levelDay`/`levelNight` kinds, per-game version-lock tables,
  dex-aware chain pruning, and four Alola `LOCATION_REGION` entries.
- **Follow-up (2026-09-09): the LGPE move-divergence caveat banner**
  (open decision 4, resolved above). `Game.movesDivergeFromMainline`
  (`src/lib/games.ts`), `true` only for `lets-go-pikachu`/
  `lets-go-eevee`, drives a `caveats.lgpeMoves` banner (both locales) on
  the Gen VII move catalog page (`gen/[genId]/moves/page.tsx`) and the
  detail page's move table (`components/detail/MoveTable.tsx`) — no data
  changed, no new gate needed (`verify:all` stayed at 9071 checks).
  Verified in the browser: banner renders under `?game=lets-go-pikachu`
  and `?game=lets-go-eevee` on both pages, absent under `?game=sun`,
  `?game=ultra-moon` and Gen I–VI games, no `MISSING_MESSAGE` in either
  locale.

**Reviewers caught four things no gate did**, all only visible on the page:
LGPE offering Sylveon and a Metal Coat trade; Blush Mountain rendering in
Sun/Moon; `levelNight` being unreachable dead code that made Moon assert a
falsehood; and the false capability comment above. Two gates were also
found to pass vacuously — one capability check was regex-shaped and was
evaded by a semantically identical mutation, one sprite check only fired
via an unrelated crash. Both were rebuilt to fail on their own terms.

One claim to restate accurately, since it was reported wrongly at first:
the `exists(id)` pruning refactor is byte-identical for **Gens I–V**, not
I–VI. A differential run over 10,104 chain×game combinations found 8
diffs, all in Gen VI: Tyrunt→Tyrantrum becomes `levelDay` and
Amaura→Aurorus becomes `levelNight`. Both are corrections — Bulbapedia
confirms the time-of-day requirement and the old code was dropping it.

## Commands

```bash
npm run dev            # develop
npm run verify:all     # 14 QA gates — run before every commit
npm run verify:offline # same gates, network-dependent checks skipped (see summary)
npm run build          # must stay green
```

Individual gates: `verify:history` `verify:dex` `verify:sprites` `verify:stats`
`verify:abilities` `verify:moves` `verify:learnsets` `verify:evolution`
`verify:tms` `verify:type-chart` `verify:capabilities` `verify:dex-routing`
`verify:availability` `verify:seeders`.
Reseeders (only when refreshing upstream data): `seed:dex` `seed:gen`
`seed:moves` `seed:move-rosters` `seed:move-overrides`
`seed:species-availability` `seed:sprites` `seed:tms` `seed:type-chart`
`seed:form-species` (regional-form fixtures) `seed:za-moves` (Legends: Z-A
move/TM dataset, M15-B2) `seed:za-learnsets` (Legends: Z-A per-species
learnsets from Bulbapedia, M15-B3).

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
force-pushed; the very next deployment went green in ~20s. Since 2026-09-01
an `includeIf "gitdir/i:C:/Users/muril/Documents/OpenCode/"` block in
`~/.gitconfig` applies the noreply identity to every personal repo under
`OpenCode/` automatically, so new projects there no longer need the local
override.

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
