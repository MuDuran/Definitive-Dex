# Handoff — Generation-Accurate Pokédex

Status as of 2026-09-24. Branch `main` is at `fb51e68`
(`feat(ui): Primedex Field Console homepage`), pushed, and deployed to
production — see the **Post-deployment record (2026-09-24)** below for the
evidence measured live during this docs pass.

**What ships today.** Generations I–IX across 38 games, every data surface
resolved to the selected game's generation. The localized first page
(`/en`, `/pt`) is the **Primedex Field Console**: a home-specific masthead,
a specimen screen, and four permanent tool panels — All Pokémon, Games,
Moves, Weakness Chart. The game catalog that used to be the first page
moved to `/games`. `/pokedex` is now two pages in one: with no `?game` it
is the national all-species catalog; with a game it is that game's
Regional / National / Compatible dex views, each enabled per title only
where `docs/GAME-DEX-SOURCES.md` records evidence for it. `/moves`,
`/moves/[move]`, `/pokemon/[id]` and `/type-chart` all accept a
generation-only context (`?gen=`) as well as a game one.

**Gates, re-measured live 2026-09-24 for this docs pass.**
`npm run verify:offline` is green: its closing line is exactly
`All 21 gates passed.` (that string, verbatim — the runner never prints a
"21/21" or a grand total, so do not grep for either). The **21,539** total
below is a **hand-sum**, computed by this docs pass, not a figure any tool
emits. Per gate, in `scripts/verify-all.mjs`
order (skips in parentheses where the gate reports them): `history` 2 (4),
`dex` 201 (27), `sprites` 139 (4), `stats` 54 (11), `abilities` 19 (7),
`moves` 224 (2), `learnsets` 69 (2), `learnset-index` 370 (1),
`descriptions` 416 (1), `evolution` 28 (8), `tms` 417 (6), `type-chart`
234 (0), `capabilities` 772 (0), `dex-routing` 1005 (0), `dex-views` 39,
`availability` 138, `seeders` 411 (0), `forms` 67, `form-availability`
220 (4), `exclusives` 211 (4), `preview` 16,503. Each figure was taken
from that gate's own summary line by running all 21 individually with
`--offline`, then summed — the `verify-all.mjs` runner prints only a
PASS/FAIL/timing table plus that one closing line, so any grand total in
this file is a hand-sum of the 21 gate lines and must be re-summed, never
copied. Four gates print non-standard summaries and
report no skip count: `dex-views` (`39 dex-view checks passed.`), `forms`
(`67 checks run, 0 failed.`), `availability` (`138 checks run`) and
`preview` (`16503 checks run (offline)`). `npm run lint`, `npx tsc
--noEmit`, `npm run build` (**17/17 static pages**; `/en` and `/pt` are
the two `●` SSG routes, prerendered as static HTML) and `git diff --check`
are all green, re-run live 2026-09-24. Separately, **`npm run
verify:hub-routes` is a 22nd *script* but not a 22nd *gate*** — it is a
runtime smoke test that requires a live server and is deliberately kept
out of `verify:all`; in this same pass it passed **42/42 runtime route
checks** against production. The automated gate count is **21**, and
stays 21. See "Runtime route smoke test" under "Remaining work" below
before you quote 22 anywhere.

**The UI revamp, newest first.** **U10 — Primedex Field Console homepage**
(`fb51e68`, 2026-09-24), **U9 — Primedex hub and game National Dex views**
(`bcf0ac6`, 2026-09-24) and **U8 — Primedex branding and clearer game
selection** (`26aa024`, 2026-09-23) are the three most recent; each has its
own section below. Before them, all shipped and all written up below:
U7 (game badge in every page header, library breadcrumb fix), U6 (game
badge, official type/category icons, ability/move tooltips), U5 (move →
Pokémon index), U4 and U2b (both written up inside the U2 section rather
than as headings of their own), U2, U1.

**Reading rule for every gate count below this point.** Each `## U…` and
`## M…` section records the gates *as measured on that section's own
date*, and the runner has grown over time — 17 gates through M18, 18 at
U1 (`preview`), 19 at U5 (`learnset-index`), 20 at U6 (`descriptions`),
21 at U9 (`dex-views`). So "18/18 gates", "19/19 gates" and "20/20 gates" all
appear below and are all correct *for their date*; none of them is the
current number. The current number is the 21-gate, 21,539-check tally at
the top of this section, and it is the only one to quote.

**U3 is still open, and none of U8/U9/U10 closed any part of it** —
verified on the current tree 2026-09-24: the old components
(`Header`, `GenNav`, `GameSelector`, `DexTabs`, `LocaleSwitcher`,
`DexGrid`, `PokemonCard`, `gen/TmList`, `lib/use-game-context`,
`detail/PokemonDetail`) are all still on disk; their orphaned message keys
(`home.title`, `nav.*`, `genPage.*`, `movesPage.*`, `typeChart.title`,
`common.artworkCredit`) are all still in both catalogs;
`public/background-wallpaper.{jpg,webp}` and the `body::before` rule that
downloads them are still shipped; and the `preview`/`design-preview`
identifiers, CSS scope class and gate name are unchanged. U9 in fact
*enlarged* U3's rename surface, adding a tenth file
(`AllSpeciesCatalog.tsx`) to `src/components/design-preview/`, which now
holds 9 `.tsx` components plus `context.ts`; U10 went
the other way and put its five new components under `src/components/home/`,
outside that namespace entirely. See "Remaining work" below.

**Milestone history — the data layer, through 2026-09-15.** Everything from
here to the end of this section is the record as measured on its own date.
Those gate counts and totals are historical: the gate list has since grown
from 17 to 21 and the current figures are the ones above. At `6303fc3` plus
its own docs commit, the data milestones that had landed were
**M17b** (Gen VI Fairy retype completeness fix — the four
missing rows for Mime Jr. #439, Togekiss #468, Cottonee #546, Whimsicott
#547 are now committed to `src/data/history/type-changes.json`, and
`scripts/verify-history.mjs` gained a two-way completeness sweep against
live PokeAPI so a future missing row can't slip through silently again;
see the M17b section below), **M17c** (Huntail/Gorebyss unobtainable
in Platinum — two more `adjudicated[]` rows, `source:
"bulbapedia-species-page"`, resolving the M17 "Class J" residual gap; see
the M17c section below), **M18-1** (Basculin Red-Striped is not
obtainable in Ultra Moon — `fx-061`, the first `speciesId`-keyed
`slug: "base"` exception row, the matching resolver/gate changes, and two
same-day follow-up fixes: a grid-card fix (the gen/[genId] Pokédex grid
computed its card's form via the plain, game-blind `primaryFormForDex`,
which could never see a per-game base exclusion like fx-061, so
Basculin's card kept showing Red-Striped under Ultra Moon even after the
detail page was fixed — closed with a new game-aware
`primaryFormForDexInGame` helper) and a detail-page guard fix (the
`if (isForm && !resolvedForm.available)` early return silently skipped
the `formNotInGame` panel whenever the resolved slug was `"base"`, so
`?game=ultra-moon&form=base` rendered the full Red-Striped page instead
of the panel — closed by dropping the `isForm &&` prefix); see the
M18-1 note in "Residual gaps / M17 notes" above and
`docs/DATA-SOURCES.md`'s own M18-1 section), and **M18-2** (Urshifu's two
Gigantamax rows and Toxtricity's one two-slug Gigantamax row now attach
to the right form — `battleFormsForGame`'s old blanket
`activeFormSlug === "base"` guard replaced by per-row registry `baseForm`
matching, same as the M16b-A Mega Floette/Mega Meowstic mechanism; see
the residual-gap resolution below and `docs/DATA-SOURCES.md`'s M18-2
paragraph), and **M18-3** (Basculegion's male/female evolution rows now
render as two distinct cards, the five DLC pack names are confirmed
english-fallback with frozen "In other languages" table citations rather
than an unexamined gap, and Ursaluna's Scarlet/Violet `?form=base` panel
is closed as source-backed-correct rather than an open question — see
the three M18-3 residual-gap resolutions above and `docs/DATA-SOURCES.md`'s
M18-3 section). `npm run verify:all` is
green across **17/17 gates**, **13,009 checks** (`history` 87, `dex` 341,
`sprites` 294, `stats` 271, `abilities` 3134, `moves` 5103, `learnsets`
131, `evolution` 190, `tms` 429, `type-chart` 234, `capabilities` 772,
`dex-routing` 1005, `availability` 138, `seeders` 292, `forms` 85,
`form-availability` 257 (1 skip), `exclusives` 246 — counted live
2026-09-15 from `npm run verify:all`'s own PASS/FAIL summary and each
gate's own "N checks run" line; `evolution` +15 and `exclusives` +28 over
the M18-2 baseline are this milestone's own new checks (evolution's +15
= the initial +3 form-evolutions.json row-shape pins, plus Opus review
round 2's `runOverlayGenderSplitChecks()` -- 8 checks that run both
online and offline, driving the real, imported `buildFormOverlay` against
frozen chain fixtures, plus 4 more that are online-only re-fetch/WARN
checks), per `docs/DATA-SOURCES.md`'s M18-3 gate-counts paragraph).
`npm run verify:offline` is also green:
**4,080 checks run** across the same 17 gates — `history` 2 (4 skipped),
`dex` 201 (27), `sprites`
136 (3), `stats` 54 (11), `abilities` 19 (7), `moves` 224 (2), `learnsets` 69
(2), `evolution` 28 (8), `tms` 417 (6), `type-chart` 234 (0), `capabilities`
772 (0), `dex-routing` 1005 (0), `availability` 138 (0), `seeders` 292 (0),
`forms` 59 (0 — that gate's own OK/FAIL summary format doesn't tally a
skip count, but prints 8 informational `SKIPPED (offline):` lines covering
its live-refetch/independent-rederivation sections), `form-availability`
219 (4), `exclusives` 211 (4) — skips are numerically reported by their
own gate plus `forms`' 8 informational lines. `npm run lint`, `npx tsc
--noEmit` and `git diff --check` are all green too (re-run live 2026-09-15
for M18-3, Opus review round 2).

**M18-4** (Cherrim Sunshine's Gen IV/V sprites recorded as a cited
exception rather than left an open gap — see the residual-gap resolution
above and `docs/DATA-SOURCES.md`'s M18-4 section) moves only the
`sprites` gate's counts over the M18-3 baseline just above: **294→302**
online (0 skipped, unchanged) and **136→139** offline (3→4 skipped),
verified live 2026-09-15 re-running `npm run verify:all`/`verify:offline`
in full — both still 17/17 gates green (**13,017 checks** online,
**4,083** offline, each +8/+3 respectively over the M18-3 totals above).
`verify:forms` (85 checks) and `verify:form-availability` (257 checks, 1
skip) are unchanged, confirming sprite data plays no part in either
snapshot oracle. `npm run lint`, `npx tsc --noEmit`, `npm run build` and
`git diff --check` all re-run green for this milestone too. This closes a
**data** gap only: `cherrim-sunshine` is `battleOnly: true`, so no
renderer consumes the resolved URL yet (`?form=cherrim-sunshine` still
renders the not-in-game panel in every game, BDSP included, unchanged
from before this milestone, and `BattleFormsSection.tsx`'s battle-only
block is text/stats-only, no `<img>`) — a prerequisite for a future
battle-form sprite UI, not a visible change on its own; see the residual
gap noted under "Remaining work" below.

**M18-5** (Showdown pin: a re-seed now keeps the 5 adjudicated Z-A Mega
abilities, AND (same milestone, coordinator amendment) keeps the 4
documented `baseForm` rows — see the resolved residual-gap bullet above
and `docs/DATA-SOURCES.md`'s M18-5 section) moves only the `forms` gate's
counts over the M18-4 baseline, from its two new sections (16: ability-pins
structural check + unit-drive; 17: baseForm-pins structural check +
unit-drive): **85→93** online and **59→67** offline, verified live
2026-09-15 re-running `npm run verify:all`/`npm run verify:offline` in
full — both still 17/17 gates green (**13,025 checks** online, **4,091**
offline, each +8 over the M18-4 totals above; several other gates' own
counts also drifted slightly from unrelated causes since M18-4 was last
tallied — `history` 81→87, `sprites` 302 (as of M18-4's own re-tally,
unchanged here), `evolution` 175→190, `form-availability` 243→257,
`exclusives` 176→246 — this refresh re-counted every gate live rather than
assume only `forms` moved). `npm run lint`, `npx tsc --noEmit`, `npm run
build` and `git diff --check` all re-run green for this milestone.
Reproducibility, stated precisely: `npm run seed:forms` was run for real
(not `--dry-run`, `POKEAPI_CACHE_DIR` fully cache-served) twice; EVERY
file the seeder writes — `registry.json` included — came back with bytes
equal to the committed HEAD blob both times, confirmed with
`git hash-object --no-filters <path>` matched against
`git rev-parse HEAD:<path>` for `registry.json`, all 7 `gen{3..9}.json`
files, and both `overrides/legends-*.json` files (`--no-filters` matters
on this Windows checkout: without it, `core.autocrlf=true` can make
`git hash-object` apply a CRLF clean filter before hashing, which would
mask a real difference or manufacture a false one). The seeder itself
never rewrites line endings — `writeFileSync` in `scripts/lib/cache.mjs`'s
`writeOut` writes exactly the LF-joined string `JSON.stringify(...) + "\n"`
it is given, matching what is already committed. Separately, on this
Windows checkout with `core.autocrlf=true`, a **stale git index stat
entry** can leave `git status --short` reporting `registry.json` as
modified even when its content hash equals HEAD's — this is an index
bookkeeping artifact, not a real diff, and clears on the next `git
checkout --`/`git add`/index refresh; it is not evidence of any content
change. This is a **data-provenance/reproducibility** fix only:
`src/data/forms/gen9.json` and `registry.json` are both byte-unchanged
(`git diff --stat -- src/data` is empty for this milestone), since the 5
pinned ability values and the 4 `baseForm` values were already shipped
correctly — the fix is that a *future* re-seed no longer regresses either.

**Generations I–IX are shipped, 38 games** — Ruby and
Sapphire were split into two independently selectable games at M17-A
(`?game=ruby-sapphire` still resolves to Ruby as a documented legacy
alias); Scarlet, Violet and Legends: Z-A shipped at M15. **Phase 2 is
complete. The UI revamp is in progress** — U1, U2, U2b, U4, U5, U6, U7,
U8, U9 and U10 have all shipped and are all written up below (U2b and U4
inside the U2 section; the rest as headings of their own). U3
(deleting the old components/hook, their now-orphaned message keys, and
renaming the `preview`/`design-preview` identifiers/CSS-scope/gate) is
still open and is now the oldest open UI item; the U8/U9/U10 run did not
touch any part of it (see the U3 paragraph in the status block above, and
"Remaining work" below). U4's eight-item feedback pass (paired-game
grouping/toggle, "Type chart" rename, the TM/HM Category column, the
record page's embedded Pokédex entry, and finishing the type-icon draft)
is above; **U5 (move → Pokémon index)** shipped 2026-09-18, Fable-planned,
Part A data layer + Part B UI — see the "U5 — Move → Pokémon index"
section below.

**Note on production verification:** the first spot-check after a push can
hit the *previous* deployment with `Age: 0` and no cache header to give it
away — it looked briefly like the caveat banner had failed to render.
Re-check before investigating, or confirm the deployment's commit sha
first.

**Post-deployment record (2026-09-24):** `main` is at `fb51e68` and the
public production alias <https://definitive-dex.vercel.app> serves the
Primedex Field Console homepage. Measured live during this docs pass, with
`curl`: `/en` and `/pt` both return **HTTP 200** from Vercel region `gru1`
(`X-Vercel-Id: gru1::mhnct-1790225249486-882188f01b6d` and
`gru1::xkhwn-1790225261087-a1584e1c1f3b`), both carry
`X-Nextjs-Prerender: 1` — the same static prerender the local build
reports as `●` for exactly those two routes — and both bodies contain the
`home-console` and `home-masthead` class names that exist only in U10's
CSS and markup, plus the "Primedex" wordmark and all four tool-panel
titles: "All Pokémon", "Games", "Moves", "Weakness Chart", with "Start
here" and "Specimen" on `/en`, and "Todos os Pokémon", "Ferramentas do
site", "Comece aqui", "Espécime" on `/pt`. Two honest caveats. First, as
the 2026-09-12 record below already warns, public unauthenticated evidence
does not prove which commit SHA the alias serves — it proves the deployed
homepage is the U10 one, nothing stronger. Second, the `/en` response came
back with `Age: 797`, i.e. a cached hit rather than a fresh render, so it
attests to the deployed artifact, not to a live re-render at the moment of
the check.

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

## U1 — design-preview hardening (opt-in preview, 2026-09-16)

**Superseded by U2 (below):** the opt-in `/design-preview/**` routes this
section describes no longer exist — U2 adopted them as the site's production
routes and replaced the pre-existing pages. This section is kept as history.

A separate "Field Guide" design study lives at `/[locale]/design-preview` (and
its `/games`, `/game`, `/moves`, `/type-chart`, `/tms` and
`/pokemon/[id]` sub-routes) — a red-shell/blue-lens Pokédex-device UI over the
same generation-accurate data, built in a prior session outside this project's
Fable/Sonnet/Opus workflow. U1 was that draft's first review under this
workflow: hardening it into a properly opt-in, reviewable preview rather than
adopting it site-wide. It is reachable only by typing the URL — no production
nav links to it — and every preview page is `noindex, nofollow`. **U2/U3
(replacing production routes, dropping the old UI) are not authorised**; the
user is evaluating the preview before deciding anything further.

What U1 changed: every inline `pt ? … : …` ternary and hardcoded English
string in the preview components and the Pokémon record page moved into a new
`preview` namespace in `messages/en.json`/`messages/pt.json` (natural pt-BR
copy, proper nouns kept); the Pokédex page now resolves its card forms with
the game-aware `primaryFormForDexInGame` (M18-1) instead of the game-blind
`primaryFormForDex`; the record page's duplicate "trade requirements" box was
removed (`ExclusivityBanner` is the single source) and its "Standard form"
label now comes from `detail.baseFormLabel`; a new **Moves** tab
(`/design-preview/moves`) reuses the production per-generation
`MoveCatalog` component between Pokédex and Weaknesses in the shell, with a
fourth Game Hub card; and the record header's artwork switched from the
game sprite to official artwork (`other/official-artwork/{pokemonId}.png` —
species id for the base form, the form's own registry `pokemonId` for a
non-base form) per the user's decision to show modern artwork everywhere in
this preview while types/stats/moves stay generation-accurate — this is a
presentation decision for the preview only, not a data change, and not a
change to the production detail page's sprites. A client `onError` fallback
chain (`RecordArtwork.tsx`: artwork → game sprite → "Artwork unavailable"
text) covers the rare PokeAPI pokemon-FORM id with no official-artwork file;
probing all ten of the plan's sample forms plus the two sample base species
returned `200` (cherrim-sunshine's registry `pokemonId` is the base species
421, a documented exception — see `docs/DATA-SOURCES.md`'s M18-4 note — so it
resolves trivially). A full sweep of all 270 form-registry `pokemonId`s
(Opus review round 1) found exactly **3 real `404`s**: `mimikyu-busted`
(10143), `tatsugiri-curly-mega` (10322) and `tatsugiri-droopy-mega` (10323).
`mimikyu-busted` is `battleOnly: true` — not linked from the Forms section —
but still reachable by a direct `?form=mimikyu-busted` URL (`resolveForm`
does not gate on `battleOnly`), so the fallback path this covers is live,
not dead code.

The old ad-hoc `scripts/verify-preview-data.mjs` was replaced by
`scripts/verify-preview.mjs` (`npm run verify:preview`), registered 18th in
`verify-all.mjs`. It keeps that script's 38-game/51-dex-context contract
(regional first-entry numbering, historical types within each generation's
type set, every machine-to-move lookup, the four Gen V/VI Fairy-retype
boundaries) and adds: `preview.*` key parity and non-empty/placeholder checks
between both catalogs; a structural sweep of every file under
`src/components/design-preview/**` and `src/app/[locale]/design-preview/**`
for a leftover `pt ? "…"` ternary or a `locale === "pt"` comparison outside
the `locale === "pt" ? "pt" : "en"` normalization idiom (allowed everywhere,
since it feeds typed `"en" | "pt"` props, not rendered copy) or
`PreviewShell.tsx`'s own language switcher; a bundle-size boundary (no
`"use client"` component under `design-preview/` imports `@/lib/forms`,
`@/lib/exclusives`, or a raw `src/data/*.json`); the game-aware
`primaryFormForDexInGame` call-site check; the Moves-tab route/wiring; and
asset completeness (every game has a cover file and a device mapping, both
manifests list exactly the files on disk). Mutation-tested: reintroducing an
inline `pt ?` ternary, deleting a `preview.*` key from `pt.json`, having a
client component import `@/lib/exclusives`, and renaming a cover file each
flip the gate to FAIL; all four were reverted after confirming the FAIL.
`npm run verify:all` is green across **18/18 gates** (re-run live 2026-09-16;
the 17 pre-existing gates' own counts are unchanged from the M18-5 baseline
above — **13,025 checks** — plus `preview`'s own **15,618 checks**, for
**28,643 checks** online) and `npm run verify:offline` is also green across
the same 18 gates (M18-5's **4,091** plus `preview`'s same **15,618** — that
gate is fully offline, no network calls at all — for **19,709** offline).
`npm run lint`, `npx tsc --noEmit` and `git diff --check` are all green too.

Owned files for U1: everything under `src/components/design-preview/`,
`src/app/[locale]/design-preview/`, `src/components/AppChrome.tsx`,
the `messages/{en,pt}.json` `preview` namespace (**113 leaf keys** as of the
review-2 fixes below: `shell` 10, `games` 14, `hub` 12, `moves` 3, `trade` 4,
`guide` 17, `machines` 22, `weakness` 12, `meta` 7, `record` 12),
`scripts/verify-preview.mjs` (new; `scripts/verify-preview-data.mjs`
deleted), `scripts/verify-all.mjs`, `package.json`, and this doc plus
`docs/UI-DRAFT.md`/`docs/GAME-COVERS.md`/`README.md`. Also part of this
commit (pre-existing production edits/assets this milestone reviewed and
kept, not newly authored by U1): the four already-modified production files
`src/app/[locale]/layout.tsx`, `src/app/globals.css`,
`src/components/detail/EvolutionChainView.tsx` (U1 review-2 added its
`artwork` prop — see below) and `src/components/detail/PokemonDetail.tsx`;
and `public/game-covers/` + `public/pokedex-devices/` (54 asset files + two
manifests). `src/lib/**`, `src/data/**`, and the other 17 gates were not
touched by U1.

**Review round 2 (Opus, same day):** three blocking findings, all fixed
live. (1) The i18n sweep in `verify-preview.mjs` only ever matched the
`pt ? "…" : "…"` ternary SHAPE — replacing a translation call with a plain
literal (`{p("openSection")} →` → `Open section →`) passed it. Replaced with
a real TypeScript-parser AST walk (the `typescript` package, already a
project dependency) over every JSX text node and
`aria-label`/`placeholder`/`alt`/`title` string-literal attribute under
`design-preview/**`, checked against a small proper-noun/symbol allow-list;
mutation-tested against that exact literal, which now fails the gate. (2) A
literal `` `National #${…}` `` string rendered in both locales whenever a
species has no regional number in the selected game/dex — replaced with
`preview.record.nationalNumberShort` (a `{number}` placeholder key in both
catalogs). (3) `docs/UI-DRAFT.md` still described an abandoned
scanner/mobile-inspector layout, listed four preview routes instead of the
current seven, said the full-entry action "leaves the study" (it opens the
preview's own record page instead), stated preview cards use "official
artwork, not box covers" (true for catalogue/record artwork, but read as
contradicting the box-art-covers decision — clarified as two separate
assets), and kept a stale "Astra Medium" provenance credit from the draft's
original, pre-workflow session — the document was rewritten end-to-end,
with a new "Superseded decisions" note recording what changed and why.

Also applied as part of review round 2 (non-blocking, cheap): the seven
preview route titles are now localized via `generateMetadata` +
`preview.meta.*` (still `robots: {index: false, follow: false}`); pt-BR's
`preview.shell.tabMachines`/`preview.hub.machinesTitle`/
`machinesTextArceus` no longer say "MTs" (a mistranslation) but "TMs"/"TM",
matching production's own TM/HM terminology; the record page's display name
now goes through `t("detail.nameWithForm", …)` instead of a hand-built
template string; the Moves tab gained the same eyebrow/title/subtitle header
panel every other section has (`preview.moves.*`), with a disclosed note in
`docs/UI-DRAFT.md` that the reused, unmodified `MoveCatalog` component's own
control sizing is a known U2-scope item, not silently left; `FieldGuide.tsx`
no longer declares its own duplicate `control` constant (imports
`previewControl` from `PreviewShell.tsx` instead); the reused evolution-chain
cards on the record page now also show official artwork — a new optional
`artwork?: "sprite" | "official"` prop on `EvolutionChainView` (default
`"sprite"`, i.e. a no-op for every existing production call site, re-proven
by re-running the D8 production regression below), with the preview record
page passing `artwork="official"` (now gated structurally in
`verify-preview.mjs`); the record page's form-switch chips gained
`min-h-11`; and the dead `.design-preview .scanner-orbit` CSS rule (used by
nothing since the record page replaced the scanner) was removed from
`src/app/globals.css`. `npm run verify:all`/`verify:offline` (18/18, now
**15,657** `preview` checks each), `npm run lint`, `npx tsc --noEmit`,
`npm run build`, `git diff --check` and a fresh D8 production-regression
worktree comparison (`8cfc560`, `/en/gen/1?game=red` and
`/en/pokemon/23?game=red` — `formInfo`/`exclusivity` payloads and full
visible text byte-identical) were all re-run green after these fixes.

## U2 — Field Guide adopted as production (2026-09-16)

U2 adopted the U1 "Field Guide" preview as the site's production UI. The old
home page, `/gen/[genId]` (and its `/moves`/`/type-chart` sub-routes) and the
`/pokemon/[id]` detail page are gone; the preview's own pages now live at
those production paths (the detail page replaced in place; everything else
via `git mv`, history preserved).

**Route map** (query contract `?game=<id>&dex=<pokedexId>[&form=<slug>]`
unchanged throughout):

| Production route | Was |
|---|---|
| `/` — game library | `design-preview/games` |
| `/game` — game hub | `design-preview/game` |
| `/pokedex` — Pokédex grid | `design-preview` (bare) |
| `/moves` | `design-preview/moves` |
| `/type-chart` | `design-preview/type-chart` |
| `/tms` | `design-preview/tms` |
| `/pokemon/[id]` — record page | `design-preview/pokemon/[id]` |

**Redirects** (`next.config.ts`, all `permanent: true`, query preserved):
`/:locale(en|pt)/design-preview` → `/:locale/pokedex`;
`/:locale(en|pt)/design-preview/games` → `/:locale`;
`/:locale(en|pt)/design-preview/:path*` → `/:locale/:path*`. The three old
`/gen/[genId]` pages became thin redirect stubs: they validate `genId`,
resolve the game/dex exactly as the old pages did, then call next-intl's
`permanentRedirect` (now exported from `@/i18n/routing`) to the matching
production route above. `/gen/[genId]`'s old `#tms` in-page anchor has no
redirect target (a hash can't be expressed in `next.config.ts`'s
`redirects()`) — that redirect lands on `/pokedex` without preserving the
scroll position; documented, not fixed, per the plan.

**Site chrome**: `PreviewShell` (not the root layout) is now the only chrome
every route renders — layouts can't read `searchParams`, and every page needs
the arriving `?game=`/`?dex=`. `src/app/[locale]/layout.tsx` dropped `Header`
and `AppChrome`; `src/components/AppChrome.tsx` is deleted. The shell's footer
now shows `common.footer` only — its `currentSite ↗` link and
`preview.shell.currentSite` key are gone, and `preview.shell.footerNote` (a
"design draft" note) is gone too: the `.design-preview` CSS scope paints an
opaque `--color-guide-paper` background over `min-height: 100vh` on every
page now, so the body's wallpaper/artwork-credit line is never visible
anywhere in the app any more (the wallpaper asset itself is unused-but-not-
deleted; U3's to remove).

**Parity additions** (the only functional changes, D5 of the plan): (a) the
Pokédex grid (`FieldGuide.tsx`) gained the version-exclusivity chip
(`dex.chipExclusive`/`chipTradeOnly`, reusing the exact keys `DexGrid`
already had) and the availability filter (`dex.availabilityFilter` +
its four options), hidden when the active game/dex carries no exclusivity
data at all (Legends games) — resolved server-side in the new
`pokedex/page.tsx`'s `buildEntries` (factored out of the page body, same
shape as the old `gen/[genId]/page.tsx`'s `buildFormInfo`) and handed down as
a plain `exclusivity?: "exclusive" | "trade-only"` per entry, so `FieldGuide`
still never imports the forms/exclusives data layers. Not independently
observable by `curl` alone: the grid paginates at 12 and no dex has an
exclusive-status species among its first 12 entries, so a raw HTML fetch of
page 1 never shows a chip. Verified in the browser instead (Opus,
`/en/pokedex?game=red&dex=kanto`): all 151 Kanto entries resolve, 18
`"exclusive"`, 11 `"trade-only"`, 140 `"native"` (everything else); the
rendered chips read "Pokémon Red only" / "Trade only"; changing the
availability filter resets pagination back to page 1. (b) `MoveCatalog.tsx`'s
filter inputs/selects and pagination buttons gained `min-h-11` (44px), the
item U1 disclosed as out of its own scope.

**Metadata**: all seven adopted pages dropped `robots: {index: false, follow:
false}`; `preview.meta.*` titles were rewritten with no "draft"/"design"
wording (English and pt-BR). The record page's title is now the species'
own display name (`Ekans`, or `Ekans (Alolan Form)` via
`detail.nameWithForm` for a non-base form) instead of the generic
`preview.meta.recordTitle` — computed by a shared `loadRecord(props)` loader
so `generateMetadata` and the page component can never resolve the species/
game/dex/form differently. The home page returns no title override at all
(falls back to the root layout's default "Pokédex").

**Gates re-pointed** (`npm run verify:all -- --offline`, still 18/18):
`verify-exclusives.mjs`'s `GEN_PAGE_SRC`/`DETAIL_PAGE_SRC` structural checks
now read `pokedex/page.tsx` (parameter renamed `pokedex` → `dex`, function
renamed `buildFormInfo` → `buildEntries`) and `pokemon/[id]/page.tsx` (the
unavailable-form guard variable is `resolved`, not `resolvedForm` — the
regexes were re-spelled to match, mutation-tested both directions again);
`verify-capabilities.mjs`'s `buildFormInfo` extraction re-pointed to
`buildEntries` in the same file. `verify-preview.mjs` now sweeps the whole
`src/app/[locale]` tree (the `design-preview/**` tree is gone; `layout.tsx`
and the `gen/**` stubs carry no JSX copy, so they pass trivially) and gained
new U2 checks: no stray `/design-preview` route string anywhere under `src/`
(the `.design-preview` CSS scope class and the `@/components/design-preview/`
import path — that directory is untouched in U2 — are the only exceptions);
no page keeps a `robots: {index: false}` override; `preview.meta.*` values
contain none of `draft|design|rascunho|estudo|preview`; `next.config.ts`
declares the three redirect sources with `permanent: true`; every `gen/**`
stub imports `permanentRedirect` and contains no JSX; `FieldGuide.tsx`
references the new dex chip/filter keys and still imports neither the forms
nor exclusives data layers; `MoveCatalog.tsx`'s controls carry `min-h-11`.
Re-pointed checks were mutation-tested in the U2 Opus review: the game-blind
`primaryFormForDex` spelling (instead of `primaryFormForDexInGame`) flips
`verify:exclusives`/`verify:capabilities`/`verify:preview` all to FAIL; a
hardcoded mega/primal/gigantamax slug literal inside `buildEntries`'s body
flips `verify:capabilities` to FAIL; re-adding the `isForm &&` prefix (or
renaming `resolved` back to `resolvedForm`) on the record page's
unavailable-form guard flips `verify:exclusives` to FAIL; re-adding
`robots: {index: false}` to any page, reintroducing a `/design-preview`
href, putting "draft" back into a `preview.meta.*` value, or flipping any
`next.config.ts` redirect to `permanent: false` each flip `verify:preview`
to FAIL — all confirmed, then reverted. The gate's own name
(`verify:preview`) and script filename are unchanged for U2 — renaming them
is a U3 item, alongside the identifiers/CSS scope they still share with the
`design-preview` directory name.

**Review round 2 (Opus, same day):** two blocking findings, both fixed live.
(1) The record page's `loadRecord(props)` shared loader called `notFound()`
directly, so an invalid id/entry/form threw from inside `generateMetadata`
itself rather than from the page body. Split it into a discriminated
`{ok: true, ...} | {ok: false, locale}` result: `generateMetadata` now
returns a fallback (no title override -> the layout's default "Pokédex")
for an invalid result instead of throwing, and only the page component's own
body calls `notFound()` — same validation, no logic drift, just one throw
site instead of two. (2) A genuinely UNMATCHED path (e.g. `/en/does-not-
exist`, one that matches no page at all under `[locale]`) never reaches any
page component, so it never gets a chance to call `notFound()` itself — Next
routes it straight to the ROOT `app/not-found.tsx` (documented behavior:
"the root app/not-found ... handle[s] any unmatched URLs for your whole
application"), bypassing `[locale]/not-found.tsx`'s shell entirely. Verified
on a clean production build (`next build` + `next start`) that this was the
ONLY gap: a `notFound()` call thrown from an already-matched page under
`[locale]` (`gen/[genId]`, `pokemon/[id]` for an invalid id/form) already
rendered correctly inside `PreviewShell`, in both locales, before this fix.
Closed the unmatched-path gap with a new lowest-priority catch-all,
`src/app/[locale]/[...rest]/page.tsx`, whose body calls `notFound()` --
turning "no route matched at all" into "a route matched, and its body
decided this resource doesn't exist," which *does* correctly bubble to
`[locale]/not-found.tsx`. Confirmed the build's route list is otherwise
unchanged (the catch-all cannot shadow any real page: Next.js matches
static/dynamic segments before a catch-all). Re-verified all five 404
cases (`/en/does-not-exist`, `/pt/does-not-exist`, `/en/pokemon/99999`,
`/en/gen/12`, `/en/pokemon/abc`) render the shell (`Field guide`/`Guia de
campo` tagline present) with a real `404` status, on a fresh `next build` +
`next start`. Caveat: this is a hydration-time result, not a streamed-HTML
one — the initial HTML for every one of these 404s still carries the ROOT
`src/app/not-found.tsx` fallback (English copy, no shell markup) in the
actual DOM, with the localized shell subtree arriving only inside the RSC
flight payload and painted in by client-side hydration; the HTTP status
code is `404` either way, but a no-JS client or a crawler that doesn't
execute the page's scripts sees the bare root fallback, not the shell.
Also restored (non-blocking, cheap fix bundled with this
round): the record page's game-number chip had dropped the old detail
page's multi-dex `detail.dexNumberIn` composition ("#036 · Central Kalos
Pokédex") for a bare "#036" whenever the active game has more than one
pokedex; restored via `dexNumberForGame(game, parsed)`'s own `pokedex`
field, same condition (`game.pokedexes.length > 1 && gameDex`) the old
detail page used.

Owned files for U2: the seven moved route files (now at their production
paths) and the deleted `src/app/[locale]/design-preview/` tree;
`src/app/[locale]/layout.tsx`, `src/app/[locale]/not-found.tsx` (renders
inside `PreviewShell` with the default game/dex context — reached by any
`notFound()` call from a page already matched under `[locale]`); a new
`src/app/[locale]/[...rest]/page.tsx` catch-all (calls `notFound()`, so a
genuinely unmatched path also reaches the shell 404); the three
`gen/[genId]/**` redirect stubs; `src/components/AppChrome.tsx` (deleted);
`src/i18n/routing.ts` (now also exports `permanentRedirect`);
`next.config.ts` (new `redirects()`); `src/components/design-preview/
{PreviewShell,FieldGuide,GameHub,GameCatalog,MachineCatalog}.tsx` (route
paths + D5a parity); `src/components/gen/MoveCatalog.tsx` (D5b sizing);
`scripts/{verify-exclusives,verify-capabilities,verify-preview}.mjs`;
`messages/{en,pt}.json` (`preview.shell`/`preview.meta` edits, no new keys);
and this doc plus `README.md`/`docs/UI-DRAFT.md`/`docs/GAME-COVERS.md`.
`src/lib/**` and `src/data/**` were not touched. Old components
(`Header`/`GenNav`/`GameSelector`/`DexTabs`/`LocaleSwitcher`/`DexGrid`/
`PokemonCard`/`TmList`/`use-game-context`, and — newly orphaned by U2 —
`src/components/detail/PokemonDetail.tsx`, which only the old detail page
ever rendered) stay on disk, unused by any production route — U3's to
remove, along with `EvolutionChainView`'s now-pointless `detailBasePath`
prop (every remaining caller either omits it or passes the literal default
`"/pokemon"` — safe to drop the prop and inline the literal), their
now-orphaned message keys (`home.title`/`subtitle`/`desc`/`explore`,
`nav.*`, `genPage.*`, `movesPage.*`, `typeChart.title`/`note`,
`common.artworkCredit`), the `preview`/`design-preview` identifiers and CSS
scope class rename, the wallpaper asset + its now-dead credit line (U3
perf win too: `body::before` in `globals.css` still downloads
`background-wallpaper.{jpg,webp}` on every single page even though the
`.design-preview` scope's opaque background means it is never visible
anywhere any more — pure wasted bytes until the asset and rule are
removed), and the pt-BR `0,5 ×` type-multiplier number formatting.

**U2b (2026-09-16):** the "Trade requirements" panel moved from above
`FieldGuide` into a new optional `beforeGrid` slot rendered inside it,
between the filter/results row and the card grid, so the trade-only caveat
reads immediately above the grid it pertains to instead of above the whole
page; `verify:preview` gained a structural check for the new slot wiring.

**U4 — UI feedback pass (2026-09-18):** eight user-reported feedback items,
plus finishing an unreviewed draft another session had left in the tree
(`WeaknessGuide.tsx`/`TypeIcon.tsx`). (1) "Weakness chart" read as if it
only showed weaknesses; `preview.shell.tabWeaknesses`, `preview.hub.
typesTitle` and `preview.meta.weaknessTitle` are now "Type chart"/"Tabela
de tipos" in both catalogs (key names unchanged, the `/type-chart` route
unchanged). (2) The home page's gen chips read "Gen 1 · 3" — ambiguous
next to a Pokémon count elsewhere on the same page; `preview.games.
genLabel` now spells out "Gen {gen} · {count} games"/"Ger. {gen} · {count}
jogos". (3) Paired games (Red/Blue, Sun/Moon, ...) showed as two separate
home cards and had no way to switch versions once inside a game — new
`src/lib/game-pairs.ts` groups the 38 `GAMES` by `versionGroupName`
(`GAME_GROUPS`: 22 groups, 16 pairs + 6 singles; `groupForGame`,
`pairSiblingsOf`, the latter returning every game in the group INCLUDING
the one passed in, so `PreviewShell` can render one tab per member with
`aria-current` on the active one). `GameCatalog.tsx` now renders one card
per group (`GameSummary` gained `gameIds: string[]`; a pair's card shows
both box-art covers side by side, each in its own half-width box); its
href always resolves to `/pokedex?game=<first id>&dex=<dex>` (the `/game`
hub href is gone from this file). `PreviewShell.tsx` renders a `Red |
Blue`-style segmented toggle immediately before the 38-game `<select>`
whenever the active game's group has 2 members; the toggle's href keeps
`&dex=` valid for the sibling (falls back to the sibling's own first dex
if the current one isn't shared) and only carries `&form=<slug>` when the
active slug is non-base (same `!== "base"` convention `query` already
used elsewhere in this file) — verified live: `/pokemon/19?game=sun&
dex=original-alola&form=rattata-alola` → the Moon tab links to
`?game=moon&dex=original-alola&form=rattata-alola`; Yellow (a single)
renders no toggle at all. (4) The number/name sort `<select>` sat right
next to the search box with only a screen-reader label, reading like a
search-scope control; `FieldGuide.tsx` now puts the search input alone on
its own row and moves sort into a right-aligned, VISIBLE-label control
(`{c("sort")}` + `<select id="guide-sort">`) on the filter row, keeping
every existing key/slot (`chipExclusive`/`chipTradeOnly`/
`availabilityFilter`/`beforeGrid`) untouched. (5) The TM/HM table had no
way to tell a move's damage class; `MachineCatalog.tsx`'s `MachineRow`
gained `damageClass: "physical" | "special" | "status" | null`, a new
Category column (`preview.machines.columnCategory`, reusing the existing
`damageClass.*` catalog) right after Type, and `tms/page.tsx` populates it
from `GenMove.damageClass` for turn-based games or `ZaMove.category.
toLowerCase()` for Legends: Z-A — verified live against Gen I (Psychic
the move → Special), a Gen IV+ game (Focus Punch → Physical, Water Pulse
→ Special, Calm Mind → Status) and Z-A (Headbutt → Physical, Psyshock →
Special, Roar → Status). (6) A game card on the home page linked to the
hub (`/game`), an extra click before reaching the actual Pokédex; card
hrefs now go straight to `/pokedex` (see item 3) — the Hub tab itself is
unchanged and still reachable from the shell nav. (7) The record page had
a large empty gap below the artwork with the Pokédex entry (flavor text)
stranded down in the Overview grid; `FlavorText.tsx` gained an `embedded`
prop (drops the card/section chrome for a plain top-border divider,
shrinks the heading to match the header card's other sub-headings; the
default, non-embedded output is byte-identical to before) and `pokemon/
[id]/page.tsx` now renders `<FlavorText ... embedded />` inside the header
card, right after the artwork/name grid, removing the old
non-embedded call from the Overview section — verified live: the
"Pokédex entry" heading and text render inside the header card, and the
Overview section no longer repeats it. (8) "Click a move to see which
Pokémon learn it" is explicitly deferred — see "U5 (planned, not
authorised) — move → Pokémon index" under "Remaining work" below; not
started, not authorised.

Owned files: `src/lib/game-pairs.ts` (new); `src/components/design-preview/
{GameCatalog,PreviewShell,FieldGuide,MachineCatalog,WeaknessGuide}.tsx`;
`src/components/TypeIcon.tsx` (finished the draft: the stray `<TypeIcon>`
sitting outside the `pointer-events-none absolute` overlay span on the
primary-type select is gone — exactly two `<TypeIcon` remain, both inside
overlay spans — and a pre-existing parse error on the psychic icon's two
sibling SVG children, caught by `npm run lint`, is fixed with a fragment);
`src/components/detail/FlavorText.tsx`; `src/app/[locale]/{page,tms/page,
pokemon/[id]/page}.tsx`; `messages/{en,pt}.json` (value edits to the three
renamed keys and to `genLabel`; new keys `preview.shell.version`,
`preview.shell.short.*` (32 paired game ids), `preview.games.pair.*` (16
version groups), `preview.machines.columnCategory`); `scripts/
verify-preview.mjs`. `src/lib/games.ts`, `src/data/**` and every other
`scripts/verify-*.mjs` untouched, per the plan.

`verify-preview.mjs` gained a new check block (Part 7): `GAME_GROUPS` has
22 groups, 16 of size 2, and every group's games share `gen`/`region`/
`pokedexes`; `GameCatalog.tsx` builds its card href from `/pokedex?` and
has no `/game?` href left; a `preview.games.pair.*` key exists for every
2-game group and a `preview.shell.short.*` key for every paired game id
(en and pt, 16 + 32 checks each); `PreviewShell.tsx` imports
`pairSiblingsOf` and its toggle href guards `&form=` with `!== "base"`;
`FieldGuide.tsx`'s `guide-sort` label exists and is not `sr-only`;
`MachineCatalog.tsx` references `columnCategory`; its Category cell
renders `row.damageClass` via the `{row.damageClass ? d(row.damageClass)
: "—"}` expression; its header and cell counts are checked structurally
(not just by regex) and match for both the turn-based (7/7) and the
real-time Z-A (8/8) branches; `tms/page.tsx` maps `damageClass` in both
the turn-based and real-time branches; the record page contains exactly
one `<FlavorText`, carrying `embedded`, before `<ExclusivityBanner` in
source order; `WeaknessGuide.
tsx` contains exactly two `<TypeIcon` occurrences; the three renamed keys'
en/pt values contain no `weakness`/`fraquez`. Every one of these checks
was mutation-tested both directions (introduce the defect, confirm FAIL,
revert, confirm PASS) during this milestone's implementation. `npm run
verify:preview` runs **16,045 checks**, `npm run verify:offline` stays
**18/18 gates** green; `npm run lint`, `npx tsc --noEmit`, `npm run build`
and `git diff --check` all re-run clean. Browser-verified in both locales
(fresh tab per console check, no errors/warnings): the home library shows
22 cards (16 double-cover pairs, 6 singles) and gen chips read "N games"/
"N jogos"; a pair card's href resolves to `/pokedex?game=<first id>&dex=
<dex>`; the shell's version-toggle condition excludes the home page
(`pathname !== "/"`) and otherwise appears only for a paired game,
correctly preserving a non-base `&form=`; the TMs/HMs Category column and
the record page's embedded Pokédex entry render as described above in
both `/en` and `/pt`; the type-chart selects show exactly one icon each.

## U5 — Move → Pokémon index (2026-09-18)

"Click a move to see which Pokémon learn it" (U4 feedback item 8), Fable-
planned, built in two handoffs under the Fable → Sonnet → Opus workflow:
**Part A (data layer)** then **Part B (UI)**, reviewed together by Opus
before this section was finalized. `/moves/[move]?game=&dex=` now lists,
per game, every Pokémon (and form) that learns the clicked move, grouped
by learn method, generation-accurate.

**Part A — data layer.** New `src/data/learnsets/by-move/<version-group>.json`
(21 files, one per turn-based version group a registered game actually
uses — the plan's own prose said "20"; its own enumerated list, read
literally, already names 21, so this is a labeling correction in the plan,
not a functional gap) inverts the SAME PokeAPI `version_group_details`
rows `MoveTable.tsx`'s `buildGroups` already renders per Pokémon, into
"which Pokémon learn this move," seeded offline from the local PokeAPI
cache by new `scripts/seed-learnset-index.mjs`. Legends: Z-A has no
PokeAPI learnsets at all (per M15-B) and is instead derived at runtime
from the existing `src/data/learnsets/legends-za.json` via
`zaLearnsetForSpecies`/`zaFormLearnset` plus `tmsForGame("legends-za")`.
New `src/lib/learnset-index.ts` (`import "server-only"`) is the module
`/moves/[move]/page.tsx` reads: `learnersForMove(move, game)` mirrors
`MoveTable`'s own filtering byte-for-byte in effect (`moveForGame`/
`zaMoveForGame` null → `[]`, `existsInGame` + `formsForGame(...).includes(slug)`
gates every row, `egg` dropped for `game.gen === 1`). It uses 21 genuine
static `@/data/learnsets/by-move/*.json` imports rather than the plan's
originally-sketched per-version-group dynamic `import()` loader — tried
first, reverted after confirming live that `scripts/verify-seeders.mjs`'s
own regex only recognizes a static `from "@/data/....json"` import, never
a dynamic call, and that gate was out of scope to edit; static imports
are the same pattern `src/lib/tms.ts`/`src/lib/moves.ts` already use for
a comparably-sized file cluster, at the cost of the per-request code-
splitting the plan wanted (every request that imports `learnset-index.ts`
loads all ~4.55 MiB across the 21 files, not just the requested game's
own). `scripts/lib/alias-resolver.mjs` gained the `server-only` shim
this module's own dynamic-import-through-the-alias-hook gate needs;
`scripts/seed-learnset-index.mjs` self-reexecs (same pattern this
project's other seeders use) so `--dry-run` stays genuinely network-free.
New `scripts/verify-learnset-index.mjs` (6 check groups: structural,
pinned per-VG totals, fixture-manifest equality, a fixed-sample
consistency oracle re-derived independently from raw PokeAPI records, a
runtime unit-drive of `learnersForMove` itself, LF/trailing-newline) is
gate 8 of 19 (after `verify:learnsets`, before `verify:evolution`) —
**370 checks, 1 skipped, offline; 369 checks, 0 skipped, online** (up
from the original 354/353 after post-review fixes added 4 new
level-order assertions to check 5 — see this doc's own post-review
paragraph below for why). Two
named cases from the plan's own proposal were corrected after being
looked up in the real data first: raging-fury under Legends: Arceus is
learned by `arcanine-hisui` (level 29), not `growlithe-hisui`; and
"Weedle excluded from tackle's Sword list" doesn't hold at all (Weedle
has no `tackle` row in ANY version group's raw PokeAPI movepool to begin
with, so it never exercised the exclusion filter) — the gate uses the
verified substitute instead (`tauros-paldea-blaze-breed`/`body-press`,
present under Scarlet, absent under Violet). Full detail, including the
raw-cache-vs-in-scope-row discrepancy (57 cached PokeAPI varieties this
project has already, independently decided never to model — event
Pikachu costumes, Totem sizes, Minior's extra colors, and the like) and
the per-version-group dataset table, is in `docs/DATA-SOURCES.md`'s own
"U5 — Move → Pokémon index" section.

**Part B — UI.** New `src/app/[locale]/moves/[move]/page.tsx`: a server
component sharing `pokemon/[id]/page.tsx`'s own `loadRecord`-style shared-
loader pattern (`loadMove`, called once each by `generateMetadata` and the
page body; only the page body calls `notFound()`). An unknown or unusable
move (`moveForGame`/`zaMoveForGame` returning null) 404s inside the shell,
same as every other route. The header card shows the move's type/category/
power plus accuracy+PP (turn-based) or cooldown+wind-up (Z-A, per the plan's
explicit reduced column set) and a machine chip — `machineForMove` resolves
Legends: Z-A exactly like every turn-based game (its `versionGroupName` has
its own `src/lib/tms.ts` entry), so no `isRealtime` branch was needed for
that lookup specifically. One section per learn method present, in
`LEARN_METHOD_ORDER`, headed by the SAME labels `MoveTable.tsx` uses
(including the hasHms/hasTrs machine label and the Legends: Arceus "Move
shop" tutor override — verified live: Thunderbolt under Legends: Arceus
renders "Move shop (4 Pokémon)", no machine section at all since that
game has no TMs). Rows: official artwork (species id for a base row, the
form's own registry `pokemonId` otherwise — the same rule
`pokemon/[id]/page.tsx`'s own `artworkId` and `pokedex/page.tsx`'s
`buildEntries` already use), the species name (reusing FieldGuide.tsx/
GameHub.tsx's own nidoran-f/m gender-glyph and Mr. Mime special-casing,
duplicated locally since neither source is a shared module), a
`formLabel` chip for a non-base row, the current-dex number when a
member, and either "Lv. N" or (Z-A) learn/plus/version-note mirroring
`ZaMoveTable`'s own presentation — Z-A's `za.learn` machine-row
placeholder (`0`, Part A's own documented sentinel) is never read for a
machine row, structurally: the per-row detail column only renders at all
inside a `method === "level-up"` section. Every outgoing Pokémon link is
`/pokemon/${id}?game=&dex=${slug !== "base" ? "&form=" + slug : ""}` —
never `&form=base` (mutation-tested, see below). `MoveCatalog.tsx`
(both the turn-based and Z-A branches), `MachineCatalog.tsx`'s move cell,
and `MoveTable.tsx` (turn-based, and both of Z-A's level-up/machine
branches) now link their move name to `/moves/${name}?game=&dex=`; a new
`dex` prop threads this through from `moves/page.tsx`, `tms/page.tsx`
(already had it) and `pokemon/[id]/page.tsx`. The orphaned (no route
imports it — see `FlavorText.tsx`'s own comment) `PokemonDetail.tsx`
needed a one-line `dex={dex ?? game.pokedexes[0]}` fallback to keep
type-checking against `MoveTable`'s new required prop; it is otherwise
untouched and still unreachable from any route (a pre-existing U3 cleanup
item, not created by this milestone).

New `preview.move.*` i18n namespace (`eyebrow`, `learners` with
`{move}`/`{game}`, `back`, `none` with `{game}`, `count` with `{count}`,
`columnPokemon`, `columnNumber` — 7 leaf keys, en + pt, natural pt-BR).
The three wording leftovers Opus raised in U4 are closed: en
`preview.weakness.title` → "Know the type chart."; pt → "Conheça a
tabela de tipos."; pt `preview.games.subtitle` → "…explorar a Pokédex, a
tabela de tipos e as máquinas daquele jogo."; `preview.games.found` now
reads "{count} results"/"{count} resultados" and counts CARDS
(`GameCatalog.tsx`'s `filtered.length` — one per pair/single game group)
instead of the old `foundVersions` (summing `gameIds.length`, which
double-counted every paired game); the gen-filter chip stays "N games"
(unchanged, per the plan). A plain "{count} results"/"{count} resultados"
was used rather than an ICU plural form: `verify-preview.mjs`'s own
placeholder-set regex (`/\{(\w+)\}/g`, Part 1) requires a literal
`{word}` — an ICU string like `{count, plural, one {# result} other
{# results}}` never matches it at all (the comma/space after `count`
breaks the match, and `{# result}`'s leading `#` isn't a word character
either), so that check would have silently stopped verifying this key's
placeholder parity rather than actually validating an ICU form; the
plan's own primary wording (plain `{count}`) was used instead, which the
existing gate genuinely does check.

`scripts/verify-preview.mjs` gained a new "Part 8" section (mutation-
tested by hand for every check, defect → FAIL → byte-exact restore →
PASS, confirmed live): the three link sources (`MoveCatalog.tsx` both
branches, `MachineCatalog.tsx`, `MoveTable.tsx` all three link sites)
each contain the expected `/moves/${...}` href count; the move page
imports `learnersForMove`, calls a real (comment-stripped) `notFound()`,
and contains no real `form=base` literal (a defect hidden inside a
comment would have slipped past a naive text search — confirmed live,
then closed with a local comment-stripping helper before any of these
three checks were trusted); no `"use client"` file anywhere under `src/`
imports `@/lib/learnset-index` (swept structurally, same shape as the
pre-existing `@/lib/forms`/`@/lib/exclusives`/raw-JSON bundle-boundary
checks); `preview.weakness.title` en/pt contain no "weakness"/"fraquez";
pt `preview.games.subtitle` contains no "fraquez"; `GameCatalog.tsx`
passes `filtered.length` to `found` and no longer sums `gameIds.length`
into it. `npm run verify:preview` runs **16,105 checks** (up from U4's
16,045 — 60 new: the learnset-index client-boundary sweep against every
"use client" file in `src/`, the link/route/wording checks, one more
hardcoded-text/i18n-parity pass over the new route file the existing AST
sweep already covers automatically, 2 post-Opus-review checks that the
learners table's `<tr key={...}>` expression references `row.level`, and
1 more post-Opus-review check that the same file calls `dexEntry(dex,
...)` before falling back to `dexNumberForGame(...)` — see this
section's own post-review paragraph below for why), `npm run
verify:offline` stays
**19/19 gates** green (gate 8, `learnset-index`, added by Part A); `npm
run lint`, `npx tsc --noEmit`, `npm run build` and `git diff --check` all
re-run clean (the build's route table lists `ƒ /[locale]/moves/[move]`
as a new dynamic route).

Browser-verified in both locales (fresh tab per console check, no app
errors/React warnings — only expected dev-server HMR websocket noise):
`/en/moves?game=red&dex=kanto` → typing "thunderbolt" into the filter and
clicking it lands on `/en/moves/thunderbolt?game=red&dex=kanto`, whose
title tab reads "Thunderbolt | Pokédex"; **checked against
`src/data/learnsets/by-move/red-blue.json` before asserting** (per this
task's own instruction, since the plan's "Pikachu at Lv. 26" claim does
NOT hold for Red — Red/Blue's `thunderbolt` entry has no `level-up` key
at all, only `machine`; Lv. 26 is Yellow's own fact, Yellow's Pikachu
having an expanded, anime-accurate movepool) — the rendered page
correctly shows no level-up section, a single "By TM/HM (50 Pokémon)"
section with a TM24 chip in the header and Pikachu #025 among the 50
rows, and no egg section (Gen I); `/en/moves/hyper-fang?game=sun&dex=
original-alola` shows an "Alolan Form" Rattata row whose link ends
`&form=rattata-alola`; `/en/moves/body-press?game=scarlet&dex=paldea`
lists Tauros' Blaze Breed + Combat Breed, `?game=violet` lists Aqua Breed
+ Combat Breed instead (no Blaze Breed) — Part A's own per-game evidence,
confirmed live; `/en/moves/thunderbolt?game=legends-za&dex=lumiose-city`
renders Z-A's Power/Cooldown/Wind-up header stats, a TM67 chip, a "By
level (15 Pokémon)" section with real Level/Plus Level values (Pikachu
Lv. 25/28, no bogus "Lv. 0") and a "By TM (115 Pokémon)" section;
`/en/moves/does-not-exist?game=red&dex=kanto` renders the shell 404;
`/en/moves/thunderbolt?game=legends-arceus&dex=hisui` — Thunderbolt IS
usable in Legends: Arceus (id 85 is in that game's move roster, confirmed
in the data first), so this renders the real learners list rather than a
404: "By level (15 Pokémon)" plus a "Move shop (4 Pokémon)" section (the
PLA tutor-label override), no machine section at all (PLA has no TMs);
`/en/tms?game=red&dex=kanto` and `/en/pokemon/25?game=red&dex=kanto` both
have a working `thunderbolt` link to the new route; `/en/type-chart?
game=red&dex=kanto` H1 reads "Know the type chart."; `/pt` (the home/
games page) subtitle reads "…explorar a Pokédex, a tabela de tipos e as
máquinas daquele jogo." (no "fraquezas") and its results line reads
"Resultados: 22" (cards, matching `GAME_GROUPS`' own 22); `/en` searching
"blue" reads "Results: 1" (post-Opus-review fix: the plan's originally
accepted plain-wording fallback, `"{count} results"`, was grammatically
wrong at count=1 — "1 results" — so `preview.games.found` was reworded
to the plan's own stated fallback, `"Results: {count}"` / pt
`"Resultados: {count}"`, which sidesteps English plural agreement
entirely and needed no `verify-preview.mjs` check changes since none of
that gate's checks pin the literal wording, only the `filtered.length`
wiring).

**Server-render timing, production build** (post-Opus-review follow-up
to the dev-server number this section originally carried — that number
is superseded below, not merged with it, since `next dev`/Turbopack
unminified with no persistent production module cache is known to run
substantially slower than a production build for this kind of
synchronous per-request work and the two are not comparable): `npm run
build && npx next start -p 3210`, then `curl -s -o /dev/null -w
"%{time_total}\n"` three times against each of the three URLs the task
specified, server stopped afterward. Results:
- `/en/moves/protect?game=scarlet&dex=paldea` (Protect, 877 raw rows in
  `scarlet-violet.json` before the existsInGame/formsForGame filter, the
  largest move tested): **0.257s, 0.107s, 0.125s** (first request pays a
  one-time lazy-compilation/module-init cost even in production;
  subsequent requests settle around ~0.1–0.13s).
- `/en/moves/protect?game=ultra-moon&dex=updated-alola` (same move, a
  smaller `ultra-sun-ultra-moon.json` roster): **0.108s, 0.104s,
  0.102s** — flat across all three runs, no first-request spike (a
  different route had already warmed the shared chunk).
- `/en/moves/thunderbolt?game=red&dex=kanto` (Thunderbolt, 50 rows,
  `red-blue.json`, the smallest move/game pair tested): **0.015s,
  0.013s, 0.014s** — roughly an order of magnitude faster than the two
  Protect runs, consistent with the dev-server finding that render time
  scales with row count, not a fixed per-request floor.

These are ~30–150x faster than the dev-server figures this section
previously reported for the same route shape (~3.5–3.8s for Protect/
Scarlet, ~0.28s for Thunderbolt/Red) — confirming the earlier dev-server
numbers were dominated by Turbopack's unminified/no-persistent-cache dev
overhead, not a real production concern; no further optimization of this
route is indicated by these numbers.

**by-move data chunk boundary** (confirmed by reading `.next/server`
directly after the production build above, not assumed): the by-move
JSON data lands in exactly one server chunk,
`.next/server/chunks/ssr/_0c3d41z._.js` (4.6MB, the largest chunk in the
build), and `grep -rl "0c3d41z" .next/server --include="*.js"` outside
that file itself matches only
`.next/server/app/[locale]/moves/[move]/page.js` — no other route's
`page.js` references it. This confirms `src/lib/learnset-index.ts`'s own
header-comment claim (the ~4.6MB of by-move data never reaches a client
bundle and is scoped to the one server route that needs it) against the
actual build output, not just the `import "server-only"` guard and the
static-import convention that produces it.

**Known gap: the move-learners page's artwork has no fallback for 3
forms with no official-artwork file** (post-Opus-review addition to this
doc). `/moves/[move]/page.tsx`'s `rowArtworkId` builds each row's
`https://raw.githubusercontent.com/.../official-artwork/{id}.png` URL
and renders it through a plain `<Image>` with no `onError` handler,
unlike the record/detail page's `RecordArtwork.tsx` (see this section's
own paragraph above: artwork → game sprite → "Artwork unavailable"
text). The same 3 registry `pokemonId`s that 404 against official
artwork there — `mimikyu-busted` (10143), `tatsugiri-curly-mega`
(10322), `tatsugiri-droopy-mega` (10323) — would 404 with a broken
`<img>` icon here too, EXCEPT that none of the three is reachable from
this page today: none is a member of any game's `formsForGame(...)`
result (confirmed by grepping `src/lib/forms/registry.ts`'s
`VERSION_EXCLUSIVE_FORMS`/`formsForGame` gating — `mimikyu-busted` is
`battleOnly: true` and Tatsugiri's two Mega slugs aren't wired into any
game's roster), so `learnersForMove`'s own `formsForGame(...).includes(
slug)` filter (see `src/lib/learnset-index.ts`'s `learnersForTurnBasedGame`/
`pushZaBlock`) drops every row that would reference one of these three
slugs before this page ever renders it — this is a real, currently-latent
gap, not a live bug. A future registry addition that makes any of these
three forms reachable through `formsForGame` for some game will need a
`RecordArtwork`-style `onError` fallback added to this page's row
`<Image>` at the same time, or it will regress into a live broken-image
bug the day that form becomes reachable.

Owned files (Part B): NEW `src/app/[locale]/moves/[move]/page.tsx`;
`src/components/gen/MoveCatalog.tsx`, `src/components/design-preview/
MachineCatalog.tsx`, `src/components/detail/MoveTable.tsx` (link wiring +
new `dex` prop), `src/app/[locale]/moves/page.tsx`, `src/app/[locale]/
pokemon/[id]/page.tsx` (pass `dex`), `src/components/design-preview/
GameCatalog.tsx` (the `found` wording fix), `src/components/detail/
PokemonDetail.tsx` (one-line type-check fix, orphaned file), `messages/
{en,pt}.json` (`preview.move.*` + the three wording fixes),
`scripts/verify-preview.mjs` (new Part 8), this doc, and `README.md`'s
feature line. Part A's own files (`src/lib/learnset-index.ts`,
`scripts/seed-learnset-index.mjs`, `scripts/verify-learnset-index.mjs`,
`docs/DATA-SOURCES.md`) were read but not edited in the initial U5 pass.
**Post-Opus-review, findings landed against both Part A's and Part B's
own files, in two follow-up passes** (fixed after the original
implementation, not part of it): (1) `src/lib/learnset-index.ts`'s `compareRows` and the
Z-A inline sort comparator were not total (strict weak) orderings —
level only decided a pair when both rows were level-up, so a level-up
row could land on the wrong side of an unrelated machine/tutor/egg row
during `Array.prototype.sort`, and some level-up sections rendered out
of level order (e.g. `/en/moves/scratch?game=scarlet&dex=paldea` had a
Lv. 4 row between Lv. 1 rows) — fixed by comparing method priority
first, unconditionally, then level, then speciesId, then slug; see
`docs/DATA-SOURCES.md`'s own U5 gate-counts section for the mutation-test
evidence and `scripts/verify-learnset-index.mjs`'s new level-order
assertions (check 5). (2) The exact documentation slip flagged below
(the previously-recorded 16,046 aggregate/`preview`-count collision) was
confirmed real and fixed: `docs/DATA-SOURCES.md`'s own U5 gate-counts
paragraph listed `preview 16,046 (0 — ...)` as if the `preview` gate
alone ran 16,046 checks, immediately after stating the SAME number as
the grand total across all 19 gates combined — those two numbers being
identical for both "one gate" and "every gate combined" was indeed a
copy/paste slip, not a real number: `preview`'s own count was **16,102**
at that point (`npm run verify:preview` — confirmed by direct re-run)
and the true 19-gate offline aggregate, summed by hand from each gate's
own printed "N checks run" line, was **20,606** (`learnset-index`'s own
count also moved, 354 → 370, from the level-order checks added in fix
(1) above). (3) A SEPARATE, later Opus review pass on Part B's own
`src/app/[locale]/moves/[move]/page.tsx` found the learners table's
`<tr key={...}>` used only `${method}-${row.speciesId}-${row.slug}` —
missing `row.level` (and, for Z-A rows, `row.za.learn`/`row.za.machine`)
— which collides and logs React's "two children with the same key"
warning whenever a species relearns the SAME move at two different
levels (a real, data-driven case: Absol learns `leer` at both Lv. 1 and
Lv. 4 under Pokemon Sun). Fixed by building the key from method,
speciesId, slug, level (or `za.learn`), `za.machine`, and the row's own
array index as a final safety net; `scripts/verify-preview.mjs` gained 2
new checks confirming the row key expression references `row.level`
(mutation-tested: removing it from the key template failed the check,
restoring it passed). This moved `preview`'s own count again, to
16,104, and the true 19-gate offline aggregate to 20,608. (4) A THIRD
Opus review pass found the N2 fix itself (showing a species' number in
the SELECTED dex, via `dexEntry(dex, ...)`, instead of always the first
dex in `game.pokedexes` via `dexNumberForGame` alone) had **no gate
coverage** — reverting the fix left `verify:preview` fully green.
`scripts/verify-preview.mjs` gained 1 more check confirming
`dexEntry(dex,` appears, and appears BEFORE `dexNumberForGame(`, in the
move page's live (comment-stripped) source (mutation-tested: reverting
the fix in the page failed the check with `dexEntry(dex, at index -1`;
restoring it passed). This moved `preview`'s own count to **16,105** and
the true 19-gate offline aggregate to **20,609** — both numbers current
as of this paragraph; re-run `npm run verify:preview`/`npm run
verify:offline` yourself rather than trusting a number in this doc to
stay accurate across a future change. Both numbers are kept current in
`docs/DATA-SOURCES.md`'s U5 gate-counts section directly.

## U6 — Game badge, official icons, ability/move tooltips (2026-09-19)

Fable-planned from live user feedback on U4/U5's shipped UI (screenshots:
the shell's game `<select>` sitting next to a redundant version toggle;
type dropdowns rendering no icons; nothing showing an ability's or move's
own description). Built in two handoffs under the Fable → Sonnet 5 →
Opus 5 workflow: **Part A (data + assets)** then **Part B (UI)**.

**Part A — data + assets.** New `src/lib/descriptions.ts`
(`import "server-only"`) exposes `moveDescriptionsForGame(game)`,
`abilityDescriptionsForGame(game)`, `moveDescription(name, game)` and
`abilityDescription(name, game)`, each returning `{ text, from }` —
`from` is the version group the text actually came from (equal to the
requested game's own `versionGroupName` when native, a different one when
the seeder fell back to a neighboring generation, `"legends-za"` for
Z-A's own Bulbapedia text), the same truthful-fallback shape
`FlavorText.tsx`'s `flavorVersionFallback` already established for
Pokédex entries. Source data: `src/data/descriptions/moves/<vg>.json` (21
turn-based version groups + `legends-za.json`, seeded from the local
PokeAPI cache by `scripts/seed-descriptions.mjs` and from Bulbapedia by
`scripts/seed-za-move-descriptions.mjs`) and
`src/data/descriptions/abilities/<vg>.json` (15 version groups whose
games have abilities). New `scripts/fetch-official-icons.mjs` pulled 21
PNGs from Bulbapedia Archives — 18 type icons (60×60, colored tile +
white symbol) to `public/type-icons/`, 3 category glyphs (50×40,
white-on-transparent) to `public/category-icons/` — with provenance in
`public/official-icons-manifest.json` and `docs/OFFICIAL-ICONS.md`. New
gate `verify:descriptions` is the 20th (`npm run verify:all` is
**20/20 gates** as of this milestone). Z-A's move-description fixtures
are a compact per-page matched-lines fixture,
`scripts/fixtures/za-move-descriptions-pages-2026-09-19.json`
(340/340 moves, complete); see `docs/DATA-SOURCES.md`'s own
"U6" section and `src/lib/descriptions.ts`'s header comment for the exact
resolution rules and dataset shape — every number in this paragraph was
read from Part A's own doc/code, not re-derived here.

**Part B — UI.** Six changes, all in `src/components/design-preview/**`,
`src/components/{TypeBadge,TypeSelect,CategoryBadge,Tooltip}.tsx`,
`src/components/detail/{AbilityChip,AbilityList,BattleFormsSection,
MoveTable}.tsx`, `src/components/gen/MoveCatalog.tsx`, five server pages
and `scripts/verify-preview.mjs`:

1. **Game badge.** `PreviewShell.tsx`'s old `<select>` (all 38 games) plus
   its standalone Red/Blue-style version toggle are gone, replaced by one
   `GameBadge` component: a cover thumbnail (same extension rule
   `GameCatalog.tsx`'s own `Cover` uses, onError fallback to the game
   name), the translated name, a generation line, version pills for a
   paired game (`pairSiblingsOf`, unchanged `aria-current` and
   `!== "base"` form-preserving href logic), and a `Link` back to `/`
   (`preview.shell.changeGame`) — the library card IS the chooser now
   (item 2 below). Hidden on `/` itself.
2. **Library → Hub.** `GameCatalog.tsx`'s card `href` reverted from
   `/pokedex?game=&dex=` (U4) to `/game?game=&dex=` — clicking a game now
   opens the Hub, not the Pokédex grid directly, per the same-day
   feedback. The inverted checks (`/game?` present, no `/pokedex?` card
   href) replace the U4 originals in `verify-preview.mjs`.
3. **Official type icons.** `TypeBadge.tsx` renders
   `/type-icons/<type>.png` at 16px before the translated label (no icon
   for the `???`-type). New `TypeSelect.tsx` is a from-scratch ARIA
   listbox (button + `role="listbox"` popup, `aria-activedescendant`,
   full keyboard support — arrows, Home/End, Enter/Escape, type-ahead —
   outside-click close) with an icon on every real option, replacing
   every native type `<select>`: both of `WeaknessGuide.tsx`'s pickers,
   and the type filter in `FieldGuide.tsx`, `MachineCatalog.tsx` and both
   branches of `MoveCatalog.tsx`. The old hand-drawn `TypeIcon.tsx` draft
   is deleted.
4. **Category icons.** New `CategoryBadge.tsx` — a pill colored from one
   of three new `--color-cat-{physical,special,status}` tokens
   (`globals.css`), carrying the white Physical/Special/Status glyph plus
   the translated `damageClass.<class>` text — replaces every plain-text
   category cell: `MoveCatalog.tsx` (both tables), `MoveTable.tsx`
   (turn-based + both Z-A tables), `MachineCatalog.tsx`, and the
   `moves/[move]` header.
5. **Tooltip.** New `Tooltip.tsx` (client): a `role="tooltip"` popup that
   opens on hover/focus, toggles on click/tap, closes on Escape/outside-
   click/blur, flips below near the top of the viewport and clamps
   horizontally so it never causes mobile overflow, with a module-level
   singleton ensuring only one is ever open. Two render shapes: wrapping
   an ability chip directly as its own trigger button (`AbilityList.tsx`,
   `BattleFormsSection.tsx`'s mega/form ability chips — both stay server
   components, handing each chip to a small new client child,
   `AbilityChip.tsx`, which is the only place that touches Tooltip's
   hooks), or, for a move name that's already a `Link`
   (`MoveTable.tsx`, `MoveCatalog.tsx`, `MachineCatalog.tsx`), leaving the
   Link untouched and adding an adjacent small ⓘ toggle button for touch
   users, with hover/focus on the Link itself also opening the popup. The
   footer note reads `preview.tooltip.textFrom` ("{game} text") whenever
   the shown text's `from` differs from the game being viewed — naming
   the SOURCE game, e.g. viewing Thunderbolt under Pokémon Red shows the
   Pokémon Crystal text (red-blue's `from` resolves same-generation,
   later-version-group-first, landing on crystal, not gold) with a
   "Pokémon Crystal text" note — plus
   `preview.tooltip.englishOnly` on the pt locale (PokeAPI/Bulbapedia
   have no Portuguese ability/move text, same gap `FlavorText.tsx`
   already discloses). `moves/[move]/page.tsx` shows its move's own
   description inline in the header card instead (not a tooltip — the
   page already exists to show one move's detail), reusing the same two
   note keys.

   Two implementation-time bugs surfaced live, both fixed before this
   milestone was reported done. (1) `Tooltip.tsx`'s popup first rendered
   `position: absolute` inside its own trigger's DOM position — clicking a
   move's ⓘ inside `MoveTable.tsx`/`MoveCatalog.tsx`/`MachineCatalog.tsx`'s
   `overflow-x-auto` table wrapper showed nothing at all. Per the CSS
   overflow spec, setting `overflow-x` to anything but `visible` silently
   forces the OTHER axis to compute as `auto` too, even when never set
   explicitly — the wrapper was clipping the popup the instant it grew
   past its own box. Fixed by portaling the popup into `document.body`
   (`react-dom`'s `createPortal`) and positioning it `fixed` at
   coordinates read from the trigger's own `getBoundingClientRect()`,
   confirmed working afterward on every affected table. (2) The anchor-
   measuring effect briefly caused "Maximum update depth exceeded":
   `useIsOpen`'s returned setter was a new arrow function on every
   render, and it sat in that effect's own dependency array, so the
   effect re-ran on every render and called `setAnchor(<new object>)`
   unconditionally whenever the popup was open — each call forcing
   another render, forcing another effect run. Fixed with `useCallback`
   (keyed on the stable per-instance `id` from `useId()`). Confirmed live
   afterward, in a fresh tab, that the console stays clean while opening/
   closing a tooltip repeatedly. A third, more minor fix: a mouse click on
   the ⓘ/chip trigger also fires `onMouseEnter` first (the cursor has to
   arrive before it can click), which already opened the popup via hover
   by the time the click handler ran — a plain toggle there closed a
   tooltip the SAME gesture had just opened, and it then stayed closed
   until the mouse fully left and re-entered. Fixed by tracking hover
   state in a ref and only letting the click handler actually toggle when
   the input path wasn't already hover-driven (touch and keyboard both
   still toggle normally; a mouse click while hovering is now a harmless
   no-op, since hover/mouseleave already own open/close for that input).
6. **Wiring.** New `src/lib/tooltip-text.ts` (`tooltipText`/
   `tooltipTextMap`) turns a `Description` plus the current game/locale
   into the plain `{ text, fromGame?, englishOnly? }` shape `Tooltip.tsx`
   renders — resolving the source game via
   `GAMES.find(g => g.versionGroupName === from)`, the same pattern
   `FlavorText.tsx` already uses for its own fallback note. Every server
   page computes its own map (`moveDescriptionsForGame`/
   `abilityDescriptionsForGame`, or a single `moveDescription`/
   `abilityDescription` lookup) and passes plain data down — no client
   component anywhere imports `@/lib/descriptions` itself, gated by a new
   `verify-preview.mjs` sweep exactly mirroring U5's own
   `@/lib/learnset-index` sweep. Ability tooltips are wired only where
   `gameHasAbilities(game)` — `abilityDescriptionsForGame` already
   returns `{}` otherwise, so no extra guard was needed at the call
   sites.

`scripts/verify-preview.mjs` gained the full item-8 sweep from the plan:
shell has no `<select`, the game badge links to `/` and is hidden on `/`,
the inverted `GameCatalog` href checks, no `TypeIcon` import anywhere
under `src/`, `TypeBadge` references `/type-icons/`, `CategoryBadge`
referenced by `MoveCatalog` (≥2×), `MoveTable` (≥3×), `MachineCatalog`
and the move page, `Tooltip` referenced (directly or via `AbilityChip`)
by `AbilityList`, `BattleFormsSection`, `MoveTable`, `MoveCatalog` and
`MachineCatalog`, no `"use client"` file importing `@/lib/descriptions`,
and all 21 official icon files present on disk. Every new check was
mutation-tested (introduce the defect, confirm FAIL, restore the byte-
exact original, confirm PASS) during this milestone's implementation —
including two pre-existing gaps the new sweep surfaced and fixed along
the way: `MoveCatalog.tsx`'s two pagination `<nav>`s carried a hardcoded
English `aria-label="Pagination"` (never checked before, since
`MoveCatalog.tsx` lives outside the sweep's original `design-preview/**`
+ route-tree glob — now translated via a new `movesPage.pagination` key),
and Part 2's `@/lib/forms`/`@/lib/exclusives`/raw-JSON import sweep read
raw, non-comment-stripped source, so `MoveTable.tsx`'s own header comment
explaining why it imports `@/lib/forms/registry` instead of `@/lib/forms`
itself (in quotes, for readability) false-positived the moment that file
joined the swept set — fixed by comment-stripping Part 2's source before
testing, the same way Parts 6 and 8 already did for their own sweeps.
`npm run verify:preview` runs **16,326 checks** (re-measured after a
second Opus re-review round: up from 16,325 — the first round's N2–N9
fixes and the `typeSelect.none` key removal, then a second-round fix,
C1, that also added one new check — see below), `npm run verify:offline`
stays **20/20 gates** green (**21,322 checks run**, summed from each
gate's own line — see `docs/DATA-SOURCES.md`'s "Gate ordinals and
counts" section); `npm run lint`, `npx tsc --noEmit`, `npm run build`
and `git diff --check` all re-run clean.

**Second Opus re-review round, post this milestone's first pass.** C1
(blocking): the N9 `activeIndex`-reset fix above originally joined
`options`' values with `"\u0000"` as an unambiguous separator, but the
literal 6-character JS escape sequence never made it into
`TypeSelect.tsx` — the file-editing tool interpreted `\u0000` as an
actual NUL (0x00) code point and wrote that single raw byte into the
source instead, which made git treat the whole file as a binary blob
(`git diff --stat` printed `Bin` rather than a line count). Fixed by
replacing the join with `JSON.stringify(options.map((o) => o.value))`
(unambiguous without relying on any separator character at all).
Verified with `git diff --no-index --stat /dev/null
src/components/TypeSelect.tsx` (now a normal text diff) and a
whole-repo scan confirming no text file (`.ts`/`.tsx`/`.md`/`.mjs`/
`.json`/`.css`) contains a raw NUL byte anywhere. `verify-preview.mjs`
gained a new permanent check for this class of bug: every `.ts`/`.tsx`/
`.css`/`.json` file under `src/**` is read as a raw byte buffer and
checked for any byte below 0x20 other than tab/LF/CR; mutation-tested
by inserting a NUL byte into `TypeSelect.tsx` (FAIL, with the exact
file/offset/byte value reported) and restoring it byte-exact from a
sha256 backup (PASS). The same tool-encoding mistake recurred three
more times while writing this fix up in PROSE (each time the escape
sequence was spelled out in backticks to describe the bug): once in
`scripts/verify-preview.mjs`'s own new header comment for this check
(three separate NUL bytes), once in `docs/DATA-SOURCES.md`'s "Gate
ordinals and counts" paragraph (one NUL byte), and once in this very
paragraph's own first draft (three NUL bytes) — all outside `src/**`,
so none were caught by the new gate check itself; a dedicated
whole-repo scan (every `.md`/`.mjs`/`.ts`/`.tsx`/`.json`/`.css` file,
not just `src/**`) found and fixed all of them byte-for-byte before
this work was reported done.

Browser-verified in both locales (fresh tab per console check, no
React warnings/app errors): the badge (cover + name + version pills +
"Change game", no `<select>`) renders on `/pokedex`, `/game`, `/moves`,
`/type-chart`, `/tms` and `/pokemon/25`, and is absent on `/`; a library
card opens `/game?…`; `/type-chart`'s two listboxes show an icon per
option, are fully keyboard-operable, and choosing Grass updates the
chart live; type pills show their icon everywhere; category pills show
icon + text on `/moves`, `/tms`, `/pokemon/25`'s move table and
`/moves/thunderbolt`; hovering "Intimidate" on
`/pokemon/58?game=heartgold&dex=updated-johto` shows the HGSS text;
hovering Thunderbolt under `/pokemon/25?game=red&dex=kanto` shows the
Pokémon Crystal text with the "Pokémon Crystal text" note (the rendered
string, per `preview.tooltip.textFrom`'s `"{game} text"` template — not
"text from Pokémon Crystal"); the same move
under `/pokemon/25?game=legends-za&dex=lumiose-city` shows the Bulbapedia
Z-A text; Tab opens a trigger, Escape closes it; at a mobile viewport,
tapping the ⓘ toggles the popup with no horizontal overflow; the pt
locale shows the English-only note on every ability/move tooltip.

## U7 — Game badge in page headers; breadcrumb bug fix (2026-09-19)

Fable-planned from live user feedback (screenshots) on U6's shipped
badge: (a) the shell's breadcrumb line ("Generation I / Kanto / Kanto")
stayed visible on the Games library, carrying whatever game/dex the user
had last opened — a real bug, since the library is the one page with no
selected game at all; (b) the badge itself, tucked into the tab row's
top-right corner, was still too easy to miss. Two decisions: the badge
leaves the shell entirely and moves into every page's OWN header card
(right-aligned on the Hub/Moves/Type chart/TMs/move-page headers, next to
the record page's dex-number line and both "not obtainable" panels; a
new full-width, left-aligned card of its own atop the Pokédex, replacing
the old "Pokémon index / A world to discover." header); the shell shows
no badge anywhere, and its breadcrumb line is now hidden on the library
(`pathname !== "/"`, the same guard the badge itself always had).

**What changed.** New `src/components/design-preview/GameBadge.tsx`
("use client") — `PreviewShell.tsx`'s old private `GameBadge` extracted
verbatim in behaviour (cover thumbnail with the same jpg/png rule and
onError fallback, `games.<id>` name, `home.gen.<gen>` line, version pills
via `pairSiblingsOf` with `aria-current` and the `!== "base"`
form-preserving href suffix, a `Link` to `/` labelled
`preview.shell.changeGame`, `role="group"` + `preview.shell.selectedGame`)
— now reading `usePathname()` itself (every call site needs the CURRENT
route for its own pills, not the shell's), with new `game`/`dex`/
`activeFormSlug?`/`align?: "start" | "end"`/`className?` props; `align`
only ever adds `lg:ml-auto` to the wrapper. No key churn — everything
stays under `preview.shell.*`. `PreviewShell.tsx` lost the badge, its
`Image`/`useState`/`pairSiblingsOf`/`JPG_COVER_GAMES` imports, and the
now-unnecessary flex wrapper around the tab `<nav>` (tabs are the row's
only content again); its breadcrumb `<p>` is now wrapped in
`{pathname !== "/" && (...)}` — the actual library-bug fix.

Every consuming surface got its badge inline: `GameHub.tsx`'s header card
is now `flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between`
(badge right, `align="end"`, wraps below `lg`); `moves/page.tsx`'s header
card, having no other content, got the identical treatment directly;
`WeaknessGuide.tsx`, `MachineCatalog.tsx` and `moves/[move]/page.tsx`
each keep their existing header card but gained an inner flex wrapper
around just the eyebrow/title/subtitle-plus-badge portion, since all
three cards also hold OTHER content below (the type pickers, the
realtime note, the type/category/description block) that a bare
whole-card flex row would have misplaced. `WeaknessGuide.tsx` gained
`game`/`dex` props (it previously took only `gen`); `MachineCatalog.tsx`
gained a `game: Game` prop passed straight through from `tms/page.tsx`
(which already resolves `game` itself — no `getGame` lookup needed, and
no client component here ever imports the `GAMES` data array, only the
`Game`/`PokedexId` *types*, exactly as `WeaknessGuide.tsx` already did for
`Generation`). `FieldGuide.tsx` lost its own "catalog / title / gameName ·
N Pokémon · region" header card (the `c("title")` line); its `gameName`
prop stays (still used by the exclusivity chip's `chipExclusive` copy)
but is no longer read for a header. `pokedex/page.tsx` renders a new
`mb-6 rounded-2xl border border-line bg-surface p-3` card holding
`<GameBadge game dex />` (left-aligned — no `align` prop) above the
multi-dex tab nav and `<FieldGuide>`, so Sword's Galar/Isle of Armor/
Crown Tundra tabs still render, now below the badge card instead of
above a title card. `pokemon/[id]/page.tsx`'s top card's dex-number row
is now `flex flex-wrap items-center justify-between gap-3` (the number/
game-name text kept its own `text-xs font-mono text-ink-muted` on an
inner wrapper, so the badge doesn't inherit stray monospace styling);
both not-in-game panels (`existsInGame` false, `resolved.available`
false) gained a centered `<GameBadge ... className="max-w-sm" />` between
their `<h1>` and their message, so a reader can switch version right from
the panel that told them their current one doesn't have this Pokémon/form.

`preview.guide.title` is removed from `en.json` and `pt.json` (orphaned
by FieldGuide's header card going away); no other key changed.

`scripts/verify-preview.mjs`: the three pairSiblingsOf/form-suffix/
siblings-length checks that used to read `PreviewShell.tsx` now read the
new `GameBadge.tsx` instead (re-pointed, not deleted). New checks: a
guarded `GameBadge.tsx exists` (added in Part 7, before that section's
own first read of the file, so a missing file fails cleanly there rather
than throwing an uncaught exception that silently swallows every later
check in the whole gate — the bug an actual mutation test caught during
this milestone, see below); `GameBadge.tsx` links to `/` and references
`selectedGame`; `PreviewShell.tsx` no longer imports `pairSiblingsOf` or
references `<GameBadge`, still has no `<select`, and its breadcrumb `<p>`
is guarded by `pathname !== "/"` (replacing the old "badge hidden on
home" check); each of `GameHub.tsx`, `pokedex/page.tsx`, `moves/page.tsx`,
`WeaknessGuide.tsx`, `MachineCatalog.tsx`, `moves/[move]/page.tsx` and
`pokemon/[id]/page.tsx` renders `<GameBadge` (the record page checked
separately for **at least 3** occurrences — top card plus both panels, so
silently dropping one of the three still fails the gate); `FieldGuide.tsx`
no longer references `c("title")`; `preview.guide.title` is absent from
both catalogs. `npm run verify:preview` runs **16,349 checks** (up from
U6's 16,326 — +23, all in this milestone's own re-pointed/new checks);
`npm run verify:offline` stays **20/20 gates** green (**21,345 checks
run**, +23 over U6's 21,322 — the exact same delta, confirming `preview`
is the only gate this milestone touched). Every new/re-pointed check was
mutation-tested (introduce the defect, confirm FAIL, restore the byte-
exact original, confirm PASS) via a scripted harness covering all 20 of
them individually, plus a final full clean run — `git diff --stat`
confirmed byte-exact restoration throughout (no `.bak` files, no stray
diffs beyond this milestone's own intended edits). One harness bug
surfaced and was fixed mid-verification, not a gate bug: the mutation
script's own `execSync` call used Node's default 1MB `maxBuffer`, which
silently truncated the ~1.1MB report from 16k+ checks and made every
single mutation look like it produced no matching report line at all;
raising `maxBuffer` fixed the harness, not `verify-preview.mjs`.

`npm run lint`, `npx tsc --noEmit`, `npm run verify:offline` (20/20
gates), `npm run build` and `git diff --check` all run clean. A dedicated
raw-byte scan of every file this milestone touched (the same class of
mutation-tool bug M18-3/U6 already hit once, writing a literal NUL byte
through a backslash-u-zero-zero-zero-zero escape) found zero control
bytes below 0x20 other than tab/LF/CR, and zero CRLF line endings, in all
17 changed/new files (16 modified + `GameBadge.tsx` itself).

Browser-verified in both locales (fresh tab per console check, no React
warnings or app errors — the dev server's own Fast-Refresh/HMR log lines
from the mutation-testing churn were cleared by restarting it before this
pass): `/en?game=sword&dex=galar` shows neither the badge nor the
breadcrumb line (the library bug, confirmed fixed); `/en/game?game=
red&dex=kanto`'s header card shows "Pokémon Red" on the left and the
badge (cover, Red/Blue pills, "Change game") on the right; `/en/pokedex?
game=sword&dex=galar`'s first card is the badge card (Sword/Shield pills),
"A world to discover" is gone, and the Galar/Isle of Armor/Crown Tundra
dex tabs still render below it; `/en/pokemon/19?game=sun&dex=
original-alola&form=rattata-alola`'s Moon pill links to `…&form=
rattata-alola` (form preserved); `/en/pokemon/152?game=red&dex=kanto`
(Chikorita, Gen II — doesn't exist in Gen I) shows the badge above "does
not exist in Pokémon Red"; `/en/pokemon/6?game=red&dex=kanto&form=
charizard-mega-x` (a form absent from Red) shows the badge above "Mega
Charizard X does not exist in Pokémon Red" — confirming BOTH not-in-game
panels; `/en/moves`, `/en/type-chart`, `/en/tms` and `/en/moves/
thunderbolt` (all `?game=red&dex=kanto`) each carry the badge on the
right with working Red/Blue pills; the tab row itself never shows a badge
on any of the above; a 375px viewport wraps the badge below the title
with no horizontal overflow (superseded by the full multi-game measured
table below, from the Opus follow-up review); `/pt/pokedex?game=sword&dex=
galar` renders fully translated ("Trocar de jogo", "Geração", etc.) with
a clean console.

**Decided directly, not asked (first pass):** the `WeaknessGuide.tsx`/
`MachineCatalog.tsx`/`moves/[move]/page.tsx` header cards use a nested
flex wrapper around just the title-plus-badge portion rather than making
the whole card a flex row (GameHub's own literal shape), since all three
cards hold further content below that a whole-card flex row would
misplace as a third flex item instead of leaving it full-width
underneath.

### U7 follow-up — Opus review fixes (B1/B2/N1–N3) (2026-09-19)

Opus's first-pass review of U7 failed on two layout items (B1, B2) and
raised three nits (N1–N3). All five addressed, re-verified, documented
here.

**B1 — not-in-game panels' badge was truncated.**
`pokemon/[id]/page.tsx` ~127 and ~155: `<GameBadge ... className="max-w-sm" />`
capped the badge at a fixed width inside its centering `flex justify-center`
wrapper, which — combined with the B2 bug below — squeezed the name column
down to ~59px ("Pokém…" for every paired game). Fix: dropped `max-w-sm`
entirely; the centering wrapper now sizes the badge by its own content
instead of an arbitrary cap. Re-measured live for red, sword,
brilliant-diamond and lets-go-pikachu on `/en/pokemon/152` (see the B2
table below, which covers this panel) — name and generation line fully
visible, untruncated, for all four.

**B2 — the badge never wrapped, overflowing narrow header cards.**
Root cause was NOT a missing `flex-wrap` alone — three separate bugs
stacked, found one at a time by live 375px measurement in the browser
(`document.documentElement.scrollWidth - clientWidth`, plus each
`.truncate` element's own `scrollWidth > clientWidth`) rather than by
inspection:

1. `GameBadge.tsx`'s root gained `flex-wrap`, and the cover+name pair was
   grouped into its own nested `flex min-w-0 flex-auto items-center
   gap-3` div, with the pills+"Change game" link grouped into a sibling
   `flex flex-wrap items-center gap-2 sm:ml-auto` div — the shape Opus
   asked for. Visually this also moves `ml-auto` from the "Change game"
   link itself onto this new pills+link group (now `sm:ml-auto`), so the
   version pills and "Change game" sit together at the right instead of
   only "Change game" being pushed right on its own.
2. **First bug (live-measured, not assumed):** using `flex-1`
   (`flex-basis: 0%`) on the cover+name group, as the review's own
   phrasing suggested, is exactly wrong for a `flex-wrap` container — a
   0%-basis item contributes ZERO to the browser's line-fitting
   calculation, so the wrap never actually triggered; instead the second
   group (pills+link, real content-based size) took the whole line and
   the cover+name group was starved to whatever was left (measured: 32px
   — cover-thumbnail-only, name collapsed to 0 width, "Pokémon Red"
   invisible despite rendering with `overflow: 0` at the page level).
   Fixed by using `flex-auto` (`flex-basis: auto`, real content size)
   instead — this is what actually makes a flex-wrap container wrap.
3. **Second bug (live-measured):** the SAME 0%-vs-auto-basis issue exists
   one level up wherever `GameBadge` itself is a flex item inside another
   `flex-wrap` row — which is exactly `pokemon/[id]/page.tsx`'s
   dex-number row (`flex flex-wrap items-center justify-between gap-3`,
   the only call site that is a row at every width rather than a
   `flex-col`-on-mobile header card). The badge root's own `flex-1`
   caused the identical starvation one level up (measured live with
   Scarlet: badge squeezed to 106px, name truncated to "Po…", page
   overflow +123px). Fixed by changing the root's own class from
   `flex-1` to `flex-auto` too — a no-op everywhere else (every other
   call site is `flex-col` on mobile, or the badge is alone in a card, so
   there's no line-wrap decision being made at that level).
4. **Third bug (live-measured):** the pills+link group's `shrink-0`
   (added to stop it sharing line 1 with cover+name) also blocked it from
   shrinking to fit its OWN line once correctly wrapped there alone —
   irrelevant for the wrap decision itself (browsers use each item's
   *unshrunk* hypothetical size for line-packing regardless of
   `flex-shrink`), but fatal once it's alone on a line narrower than its
   own content. Surfaced by Let's Go Pikachu's long pill labels ("Let's
   Go, Pikachu!" + "Let's Go, Eevee!" + "Change game" = 396px against a
   ~291px line): with `shrink-0`, the group rendered at full width
   regardless, overflowing the badge root by +113px. Fixed by removing
   `shrink-0`; the group's own `flex-wrap` now lets its children (the
   pill pair, then "Change game") drop to further sub-lines when needed.

**Measured 375px table** (fresh navigation per cell, `documentElement.
scrollWidth − clientWidth`, and every `.truncate` element's own
`scrollWidth > clientWidth` checked for ellipsis — "0 / no" means clean):

| game | `/en/game` | `/en/pokedex` | `/en/type-chart` | `/en/pokemon/152`† |
|---|---|---|---|---|
| red | 0 / no | 0 / no | 0 / no | 0 / no |
| sword | 0 / no | 0 / no | 0 / no | 0 / no |
| scarlet | 0 / no | 0 / no | 0 / no | 0 / no |
| lets-go-pikachu | 0 / no | 0 / no | 0 / no | 0 / no |
| omega-ruby | 0 / no | 0 / no | 0 / no | 0 / no |
| brilliant-diamond | 0 / no | 0 / no | 0 / no | 0 / no |
| firered | 0 / no | 0 / no | 0 / no | 0 / no |
| heartgold | 0 / no | 0 / no | 0 / no | 0 / no |

† `/en/pokemon/152` is the `existsInGame`-false panel for red and sword;
for the other six it renders the full record page's dex-number row — so
the column covers both code paths. That second code path is exactly the
scenario bug 3 above was found and fixed against (this is the ONLY
reason bug 3 was ever discovered: the review's own test matrix, run
literally, exercised a code path its authors likely didn't intend for
most of these cells — and it happened to be broken there). Every cell
above was re-checked after all three GameBadge.tsx fixes landed,
including a full re-check of red/sword/scarlet after the later fixes
(the shared component changed twice more after they first passed).

**N1 — `/pokedex` lost its only `<h1>`.** `pokedex/page.tsx`: added
`<h1 className="sr-only">{t("preview.guide.catalog")}</h1>` inside the
new badge card, reusing the existing `preview.guide.catalog` key ("Pokémon
index" / "Índice Pokémon") rather than the removed `title` key. Confirmed
live: `document.querySelector("h1")` on `/en/pokedex?game=sword&dex=galar`
returns the sr-only element with that text.

**N2 — file count.** This section's own control-byte-scan paragraph
above previously said "15 changed/new files"; corrected to 17 (16
modified + `GameBadge.tsx`), matching the actual file list every gate run
in this milestone scanned.

**N3 — record top card printed the game name twice.** `pokemon/[id]/page.tsx`'s
dex-number row rendered `#025 · Pokémon Red` immediately next to the
badge's own `Pokémon Red`. Removed the `<span>·</span><span>{t(\`games.
${game.id}\`)}</span>` pair, keeping only the dex-number span (the
multi-dex `dexNumberIn` format, e.g. "#173 · Blueberry Pokédex", already
names its OWN dex, not the game, and is unaffected). No `verify-preview.mjs`
check was pinned to the removed text (checked; none referenced the
`games.${game.id}` call in this specific row). Confirmed live on
`/en/pokemon/25?game=red&dex=kanto`: the row now shows only `#025`
beside the badge, no duplicated name.

Re-verified after all five fixes: `npm run lint` and `npx tsc --noEmit`
clean; `npm run verify:preview` unchanged at **16,349 checks, ALL
PASSED** (none of these fixes touched gate-checked structural markers);
`npm run verify:offline` unchanged at **20/20 gates**, **21,345 checks**
total; `npm run build` compiles clean; `git diff --check` clean; the
raw-byte/CRLF scan re-run on all 17 touched files, all clean. Browser
re-verified fresh-tab in both locales with the measured table above, plus
`/en/pokedex?game=sword&dex=galar` (h1 present), `/en/pokemon/25?game=
red&dex=kanto` (N3, no duplicated name) — consoles clean throughout.

## U8 — Primedex branding and clearer game selection (`26aa024`, 2026-09-23)

The first of the three "Primedex" commits, and the smallest: 7 files, +47
/ −26. It renames the product and makes the shell's game control read as a
control rather than as decoration. No route, no data and no gate list
changed here.

**The name.** `common.brand` goes "Pokédex" → "Primedex" in both
`messages/en.json` and `messages/pt.json`, and
`src/app/[locale]/layout.tsx`'s `metadata.title` goes
`{default: "Pokédex", template: "%s | Pokédex"}` →
`{default: "Primedex", template: "%s | Primedex"}`. The wordmark gets its
own face: `Chakra_Petch` (weight 700, latin subset) is added to the
existing `next/font/google` imports in the same layout, exposed as
`--font-chakra-petch` on `<html>` alongside the two Geist variables, and
consumed by exactly one new rule in `src/app/globals.css` —
`.brand-wordmark { font-family: var(--font-chakra-petch), var(--font-geist-sans), sans-serif; font-weight: 700; letter-spacing: -0.025em; }`.
That rule is the only place the new face is referenced, so nothing else on
the site changed typeface.

**The masthead.** `PreviewShell.tsx`'s left-hand mark was a drawn
pokeball (nested `<span>`s: a bordered circle, an inner accent disc, a
white pip) plus three decorative colour dots. Both are gone. In their
place, two stacked `next/image`s in one `relative` box: Primeape's
official artwork (`raw.githubusercontent.com/PokeAPI/sprites/.../official-artwork/57.png`,
already allow-listed in `next.config.ts`) bottom-left, and
`/pokedex-devices/frlg.png` bottom-right at `z-10`. The wordmark itself
stops being the hardcoded `POKÉDEX` + accent-coloured full stop and
becomes `{common("brand")}` in `.brand-wordmark`, so the name now lives in
the message catalogs rather than in JSX. Padding and tracking gained
small-screen steps (`px-4 py-4 … sm:px-8 sm:py-5`, `text-[1.3rem]
sm:text-2xl`, `tracking-[0.16em] sm:tracking-[0.2em]`) because the
artwork mark is physically larger than the drawn one it replaced.

**The game control.** This is the substance of the commit's "clearer game
selection". `GameBadge.tsx` gains one new line above the game name — an
eyebrow reading `preview.shell.currentGame` ("Current game" / "Jogo
atual"), the **only** new i18n key in this commit (584 → 585 leaf keys in
each catalog, nothing removed). The badge shell restyles from
`border-line-strong bg-surface p-2` to
`border-guide-shell/40 bg-brand-soft/60 p-3 shadow-sm`, so it reads as a
tinted panel rather than another neutral card. The version-pill group
gains `min-w-0 max-w-full flex-wrap items-center` and switches to
`bg-surface-solid` (it sits on the tinted background now, so the
translucent `bg-surface` token no longer gave it enough separation). And
"Change game" stops being a bordered ghost link and becomes a filled
primary button: `border-guide-shell bg-guide-shell px-4 text-sm font-bold
text-white shadow-sm hover:bg-guide-shell-dark`. The `min-h-11` target
size, the `aria-current` pills, the `role="group"` +
`preview.shell.selectedGame` labelling and the U7 follow-up's flex-wrap
mechanics are all untouched — this is a paint change over U7's layout, not
a re-layout.

**Gate.** One check in `scripts/verify-preview.mjs` was tightened rather
than added: "GameBadge.tsx links to / (preview.shell.changeGame)" used to
be a loose proximity regex (`/href="\/"[\s\S]{0,200}?changeGame/`), which
the restyle's longer `className` string would have broken for the wrong
reason. It now matches the real element —
`/<Link\s+href="\/"[\s\S]{0,1000}?\{p\("changeGame"\)\}[\s\S]{0,100}?<\/Link>/`
— so it is pinned to the link's structure instead of to how many
characters of Tailwind sit between the href and the label. (U9 then
re-pointed this same check at `/games`; see below.)

**Not measured here.** This docs pass measured the gates at `fb51e68`
only. No gate total is recorded for the tree at `26aa024` itself, and
none should be invented; the current figures are in the status block at
the top of this file.

## U9 — Primedex hub and game National Dex views (`bcf0ac6`, 2026-09-24)

The largest of the three: 33 files, +1,483 / −170, planned in its own
Fable plan file at `docs/PRIMEDEX-HUB-PLAN.md` (Phases 0 and 5 of that
plan, implemented in part — the plan itself says so in its status line).
This is the commit that adds the **21st gate**, so every "20/20 gates"
figure in the U6/U7 sections above is historical from here on.

**Phase 0: the evidence, then the contract.** The rule this milestone is
built on is that a National Dex tab may not be synthesised from a
generation cap or an availability union — it has to be a title-level
claim with a citation. So the evidence landed first, as
`docs/GAME-DEX-SOURCES.md` (a per-title matrix, checked 2026-09-23,
citing Bulbapedia's `Nat_dex` sections plus the PokeAPI per-dex endpoints
and pokemondb unobtainable rosters used as membership inputs), and
`docs/DATA-SOURCES.md` gained a "Title-level game Pokédex views (Phase
0/5)" section pointing at it. `src/lib/dex-views.ts` (133 lines) is that
matrix's executable half: `GAME_DEX_VIEWS` is a `Record<GameId,
GameDexViewContract>` built from `GAMES`, where each title carries its
regional dexes with counts, a `NationalView` that is `present`
(`kind: "national" | "old-order"`, with a `max`), `absent` or
`unverified`, and a `CompatibleView` that is `verified` (with a named
release boundary) or `unverified`. Every non-`unverified` state carries
`ViewEvidence[]` — url, section, `checked: "2026-09-23"`, boundary — so
the citation travels with the data rather than living only in the doc.

Measured against the current tree by importing the contract directly: of
the **38** registered games, **23** expose a National tab — **20** with a
numbered catalog (Gen III 1–386; Gen IV and BDSP 1–493; Gen V 1–649; Gen
VI 1–721) and **3** with Gen II's separately-labelled Old Pokédex order
(1–251) — **15** are `absent`, and **0** are left `unverified`.
**13** titles have a `verified` Compatible roster (Let's Go's 153-species
set, Sun/Moon's #802 and USUM's #807 ceilings, Sword/Shield's
post-Crown-Tundra and Scarlet/Violet's post-Indigo-Disk snapshots, BDSP
1–493, and Legends: Arceus's closed Hisui union); the other **25** are
`unverified` and therefore never offered. Gen I deliberately shows one
Kanto list and no duplicate National tab.

**Phase 5: the views themselves.** `resolveDexView()` encodes the
precedence rules — a valid `view` beats `dex`; an unsupported
`view=national`/`view=compatible` falls back to regional and names why
(`nationalAbsent` / `nationalUnverified` / `compatibleUnverified`); an
unrecognised `view` is `invalid-view`. `pokedex/page.tsx` acts on that
with a replace-style canonical redirect through `canonicalDexUrl()`,
which strips the conflicting/foreign `dex` and carries a one-shot
`correction` (and `correctionDex`) marker so the landing page can explain
what it changed instead of silently rewriting the user's URL.
`entriesForDexView()` supplies the rows: regional reads `DEX_DATA[dexId]`
unchanged; National materialises `1..max` against `NATIONAL` (or
`NATIONAL.slice(0, 251)` for old-order); Compatible reads
`availableSpeciesIdsForGame(game)`. `buildEntries` had to become
view-aware too — under a National/Compatible view there is no regional
dex to resolve a form against, so it switches from
`primaryFormForDexInGame` to `primaryFormForGame`. Acquisition UI
(`TradeRequirements`, the exclusivity chips) is restricted to the regional
view on purpose: "listed in the numbered catalog" and "obtainable here"
are different claims, and only the regional view is sourced for the
second.

**Two data corrections fell out of the audit.** `src/lib/games.ts` gives
Sun/Moon `availability: {kind: "national-cap", max: 802}` and Ultra
Sun/Ultra Moon `max: 807` — previously they fell through to the
generation-wide default, which is the exact "generation cap masquerading
as a title fact" the plan forbids. `src/lib/availability.ts` gains a
`game.closedDex` branch ahead of that default, because a regional dex
that merely *omits* species is not a compatibility boundary, while a
genuinely closed roster (currently only Let's Go) is. The
`form-availability` regression fixture
(`forms-for-game-snapshot-2026-09-15.json`) was refreshed on 2026-09-23
for the six affected game columns; every other column stayed pinned to
its prior captured value.

**The hub, and what moved.** `/` became a hub page with four destination
cards (All Pokémon → `/pokedex`, Games → `/games`, Moves → `/moves`,
Weakness Chart → `/type-chart?gen=9`), and the root `GameCatalog`
experience moved verbatim to the new `src/app/[locale]/games/page.tsx`.
That hub is the page U10 then replaced a little over an hour later — the
routes and the four destinations survive into U10 unchanged; only the
presentation was rebuilt. `PreviewShell.tsx` had to stop assuming a game:
`game` and `dex` became optional props, and the tab set became
three-way — the full six-tab game-context row, a reduced three-tab row
for the generation-only `/moves` route, and a five-tab row otherwise. The
wordmark link also stops pointing at the game-scoped `/` and points at
`/games`, since `/` is no longer where you pick a game.

**Context without a game, across four routes.** `/moves` became a move
directory: `MoveContextSelector.tsx` (new, client) drives
generation/game/method from the URL, `movesForMethod()` (new, in the
server-only `src/lib/learnset-index.ts`) returns the move slugs with at
least one learner for a method in that version group, and `MoveCatalog`
gained `method`/`allowedMoves` props to filter on it — with a Gen I egg
short-circuit, since Gen I has no egg moves. `/moves/[move]` honours and
round-trips `?method=`. `/pokemon/[id]` gained `?gen=` context via the new
`PokemonContextSelector.tsx`, plus a genuinely new render branch
(`unavailable: true`) for a species that exists in no game of the chosen
generation — it shows the generation's types and stats and says so,
rather than 404ing. `EvolutionChainView` threads `view` and
`generationContext` through `StageCard` so chain links keep whichever
context the reader arrived in. `/type-chart` stopped requiring a game at
all: a standalone visit resolves `?gen=1..9`, defaulting to 9.

**i18n.** +68 leaf keys in each catalog (585 → 653), none removed —
`dex.view*` and the correction notices, the whole `preview.homeHub`,
`preview.moveDirectory` and `preview.allSpecies` namespaces, and
`detail.generationMoveTableLabel`.

**Gates.** `scripts/verify-dex-views.mjs` (263 lines) is the new curated-
data gate — offline-only, imported through the strip-types + alias-hook
pair like `dex-routing`/`availability`, and registered in
`scripts/verify-all.mjs`'s `GATES` array as the 15th entry, between
`dex-routing` and `availability`. That takes the runner from **20 to 21
gates**. It runs **39 checks** (its own summary line reads `39 dex-view
checks passed.`, not the `N checks run` wording the other gates use —
worth knowing, because a tally script that greps for `checks run` will
silently drop it and under-report the total by 39). Two existing gates
were re-pointed rather than extended: `verify-capabilities.mjs`'s
`buildEntries` structural check now expects the view-aware
`view === "regional" ? primaryFormForDexInGame(...) : primaryFormForGame(...)`
ternary, and `verify-preview.mjs` moved the GameBadge link assertion from
`href="/"` to `href="/games"`, rewrote the breadcrumb-guard assertion to
the new `game && dex && pathname !== "/" && pathname !== "/games"` form,
and taught the version-toggle href check about the new `dexQuery`
(National drops `&dex=` from sibling links).

**One script landed here unwired, and now has its own npm script.**
`scripts/verify-hub-routes.mjs` (121 lines) was committed in this
milestone with no way to invoke it: absent from `verify-all.mjs`'s
`GATES` array, absent from `package.json`, and the only occurrence of the
string `hub-routes` anywhere in the repo (outside
`node_modules`/`.git`/`.next`) was its own header comment. That was
resolved on 2026-09-24 by adding **`"verify:hub-routes": "node
scripts/verify-hub-routes.mjs"`** to `package.json`, placed directly
after `verify:offline` so it reads as a runner rather than as one more
data gate. It is **still deliberately outside `verify:all`** — see the
"Runtime route smoke test" entry under "Remaining work" below for the
two concrete reasons, both of which matter if you are ever tempted to add
it to `GATES`.

What it actually asserts, in both locales: that the stale
`/{locale}/pokedex?game=platinum&dex=original-sinnoh` URL answers with a
30x to the canonical correction URL carrying `correction=dex` and
`correctionDex=original-sinnoh`; that the correction chain settles on the
localized route within five hops without a loop and renders the localized
notice; that `?view=national` does **not** redirect and omits the
regional dex tabs; that a National detail page's paired-game link and its
backlink both omit `dex`; that `?method=egg` stays selected in the method
control and survives a sibling-game link; and that a generation-only
`/moves` route renders a standalone nav, the representative version-group
label, and no "Current game" badge. That is 21 checks per locale, 42
across `en` + `pt` — exactly the surface U9 introduced, exercised over
real HTTP, which is the one thing the 21 offline gates structurally
cannot do.

## U10 — Primedex Field Console homepage (`fb51e68`, 2026-09-24)

Planned in its own Fable plan file, `docs/PRIMEDEX-HOME-REVAMP-PLAN.md`
(added by this commit). 10 files, +737 / −12. It replaces U9's plain title
panel plus four equal cards on `/en` and `/pt` with a Pokédex-device field
console. **All four destinations, and all four hrefs, are unchanged** —
`/pokedex`, `/games`, `/moves`, `/type-chart?gen=9` — this is a
presentation rebuild, not a navigation change.

**Four permanent panels, no carousel.** The four destinations became four
always-present panels, 2×2 from `sm` up and single-column below. That was
the point of the milestone: navigation never depends on a changing state,
so every tool is one activation away at any width, and nothing is hidden
behind a rotation a reader has to wait for. Each panel is a **single
semantic link** — `ToolPanel.tsx` puts the title, the one-line
description, the inline-SVG cue and the visible arrow all inside one
`<Link>`, so the accessible name is title + description and there is no
second, competing tab stop inside the card. All Pokémon carries slightly
stronger emphasis (a `guide-shell` border, a larger title, a "Start here"
badge, a `guide-screen` mark plate) without shrinking the other three;
every panel keeps the same minimum height, the same copy structure and the
same arrow.

**A home-specific masthead.** `HomeMasthead.tsx` deliberately does **not**
reuse `PreviewShell`. `PreviewShell` carries the game-context tab bar and
the gen/region/dex breadcrumb, and both are meaningless before a game has
been picked — that is the same reasoning that made U7 hide the breadcrumb
on the library route, applied one step earlier. The home masthead is the
Primeape mark, the Primedex wordmark, one decorative lens and the EN/PT
switch, nothing else, so the tool deck stays high on the page. It is
server-rendered: the only interactive parts are the locale links, and the
current locale comes from the route segment, so no client JS is needed for
it.

**Five new components, one of them a client component.**
`src/components/home/` holds exactly five files — `HomeMasthead.tsx`,
`SpecimenScreen.tsx`, `ToolPanel.tsx`, `ToolDiagram.tsx` and
`SpecimenArtwork.tsx`. Only `SpecimenArtwork.tsx` carries `"use client"`,
and it exists solely because the artwork's `onError` handler has to be a
serialized callback; on failure it swaps in a locally drawn SVG plate. The
caller always reserves the box and the artwork is absolutely positioned
inside it, so that swap costs zero layout shift. Note the directory: these
five sit under `src/components/home/`, **outside** `design-preview/`,
which is the first new UI code in this project not added to U3's rename
backlog.

**Scoping and rendering.** Every new CSS rule in
`src/app/globals.css` (+161 lines) is scoped under `.home-console` —
checked by extracting every added selector line from the diff, all of
which begin with `.home-console`, the rest being `@keyframes`
(`home-settle`, `home-lens-wake`) and one
`@media (prefers-reduced-motion: reduce)` wrapper. Downstream screens
therefore render identically. Motion is CSS-only: a one-shot 7px settle
and a single lens wake on arrival, a 2px hover/focus shift, a 110ms
`scale(.985)` press — nothing perpetual, nothing that delays navigation.
The reduced-motion block is targeted rather than a blanket
`transform: none`, so nothing that uses a transform for *layout* can be
broken by it; the targeted rules are necessary because the pre-existing
`.design-preview` blanket rule kills `animation` and `transition` but
never `transform`. `/en` and `/pt` still prerender as static HTML —
confirmed in this docs pass's own `npm run build`, which reports 17/17
static pages with those two routes as the only `●` (SSG) entries. i18n
added exactly **4 leaf keys to each catalog** (653 → 657, none removed):
`preview.homeHub.toolsLabel`, `.startHere`, `.specimenLabel`,
`.specimenName` — the last of which no longer exists: the hero's specimen
display now reads its species from the dex data rather than from a
hardcoded catalog string, so `.specimenName` was removed as dead.

**The accessibility decision, with the numbers.** The specimen caption in
`SpecimenScreen.tsx` moved from `text-ink-faint` to `text-ink-muted`.
Re-measured in this docs pass straight from the `@theme` tokens in
`globals.css` with the WCAG 2.x relative-luminance formula: `ink-faint`
(`#8a93a0`) against the `guide-screen` plate (`#e9eee5`) is **2.64:1**,
which fails AA for 12px/600 text (that size and weight is not "large
text", so the 4.5:1 threshold applies, not 3:1). `ink-muted` (`#5a6472`)
on the same plate is **5.09:1** and passes, while staying visibly
subordinate to the specimen name beside it (`ink`, `#17191c`, **14.95:1**).
**Correction to this project's own record:** the reviewer first estimated
that token at "~5.6:1" without computing it, and then measured. 5.09:1 is
the real figure and 5.6:1 should not be quoted from anywhere; both numbers
pass, but the estimate was an estimate presented as a measurement, which
is exactly the failure mode this file exists to prevent.

**Two contrast items stay open** — one accepted, one a pre-existing bug
this commit did not introduce. Both are written up under "Remaining work"
below.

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
pt-BR), TanStack Query v5. Scope: Generations I–IX, 38 games (Scarlet,
Violet, and Legends: Z-A all included as of M15; Ruby and Sapphire split
into two selectable games as of M17-A).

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
- **`Template:Vex1`'s parameter order does not match its rendered column
  order** (M17) — param 4 is Japanese Blue, param 5 is Green (=
  international Blue), so PokeAPI's `blue` version maps to param 5, not 4;
  see the M17 session record's "What shipped" section.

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
  ever distributed commercially. It is currently unused on every page (the
  Field Guide shell paints an opaque background over it site-wide as of U2)
  but the asset itself is not yet deleted — a U3 item.
- **U2 adopted "Field Guide" as the production UI (see above)** — at the
  time, `npm run verify:all -- --offline` was green across **18/18 gates**
  (live re-run 2026-09-16). That gate count is historical: the runner is at
  **21 gates** as of 2026-09-24 (`learnset-index` at U5, `descriptions` at
  U6, `dex-views` at U9). **U3 (deleting the old components/hook, their
  now-orphaned message keys, and renaming the `preview`/`design-preview`
  identifiers/CSS-scope/gate) is still not done** — re-checked on the
  current tree 2026-09-24, every item is still outstanding, and U9 added
  a tenth file (`AllSpeciesCatalog.tsx`) to
  `src/components/design-preview/` — which now holds 9 `.tsx` components
  plus `context.ts` — so the rename surface grew rather than
  shrank. U10's five new components went to `src/components/home/` instead,
  which is the shape the eventual rename should follow.

### U5 — shipped (2026-09-18) — see "U5 — Move → Pokémon index" below

**Superseded by the shipped U5 section below.** This block is kept as
history of the original Fable sketch from U4 planning; the bullets below
describe what was PROPOSED, not necessarily what shipped byte-for-byte
(see the real section for the actual shape, file list and gate). "Click a
move to see which Pokémon learn it" (U4 feedback item 8) is now live.

- Seed `src/data/learnsets/by-move/<versionGroup>.json` from the local
  PokeAPI cache: walk `/pokemon/{id}` for all ~3,610 species + varieties,
  filter each `version_group_details` entry per version group; forms are
  their own rows, keyed by registry slug where one exists.
- Legends: Z-A comes from `src/data/learnsets/legends-za.json` instead
  (no PokeAPI coverage); Legends: Arceus honours the existing overrides.
- New route `/moves/[move]?game=&dex=` — a server component, per-game,
  grouping learn methods (level-up / machine / egg / tutor, with levels
  where applicable); forms labelled; species not obtainable in that game
  excluded via the existing `existsInGame` check.
- Add links from `MoveCatalog` rows, `MachineCatalog` move cells, and the
  record page's `MoveTable`.
- New gate `verify:learnset-index` — coverage vs. each dex's species
  union, spot re-derivation against live PokeAPI, and an offline
  structural check.
- Needs its own plan file (Fable) before implementation starts; not part
  of U4's scope or files.

### U6 — shipped (2026-09-19) — see "U6 — Game badge, official icons, ability/move tooltips" below

Planned directly into its own Fable plan file (not sketched in this doc
under an earlier milestone's "Remaining work" bullets the way U5 was).
User feedback on U4/U5's shipped UI (the game `<select>` sitting next to
a redundant version toggle; type dropdowns with no icons; no way to see
an ability's or move's description without leaving the page) drove six
decisions, all live now.

### U7 — shipped (2026-09-19) — see "U7 — Game badge in page headers; breadcrumb bug fix" below

Planned directly into its own Fable plan file. Live user feedback on
U6's shipped badge (screenshots: the shell's breadcrumb line stayed
visible on the Games library, carrying the last-opened game; the badge
itself, tucked into the tab row's top-right corner, was still too easy
to miss) moved the badge out of the shell entirely, into every page's
own header card, and fixed the breadcrumb bug.

### U8 / U9 / U10 — shipped (2026-09-23 → 2026-09-24) — see their sections above

Three commits, oldest first: **U8** `26aa024` (Primedex branding and
clearer game selection), **U9** `bcf0ac6` (Primedex hub and game National
Dex views — the 21st gate, `dex-views`), **U10** `fb51e68` (Primedex Field
Console homepage, deployed to production 2026-09-24). U9 and U10 each have
their own Fable plan file in the repo — `docs/PRIMEDEX-HUB-PLAN.md` and
`docs/PRIMEDEX-HOME-REVAMP-PLAN.md`. **Next** — U11 has no plan file yet
as of this writing, and U3 is still the oldest open UI item.

### Open after U10 — two accessibility items

Two items known open at `fb51e68`, both re-measured on the current tree
during the 2026-09-24 docs pass. (A third item in the first draft of this
section — the then-orphaned `verify-hub-routes.mjs` — is no longer open;
it has an npm script now and is described under "Runtime route smoke
test" immediately below.)

- **Panel index numerals `01`–`04` are low-contrast, and that is
  deliberate.** In `src/components/home/ToolPanel.tsx` the corner numeral
  is `text-ink-faint` (`#8a93a0`) on the panel's `bg-surface`, which under
  `.design-preview` resolves to solid `#ffffff` — measured **3.11:1**,
  below AA's 4.5:1 for normal-size text. Accepted rather than fixed: the
  numeral is `aria-hidden="true"`, so it is absent from the accessibility
  tree and conveys nothing that is not already carried by the panel's own
  title and description. It is purely decorative, which is the exemption
  WCAG SC 1.4.3 grants explicitly. If a future change ever gives these
  numerals meaning — an ordering a reader is asked to follow, a reference
  used elsewhere in the copy — the exemption stops applying and the token
  must move to `ink-muted` (**6.00:1** on white, measured in the same
  pass).
- **Focus-ring contrast on the red shell — a real, pre-existing, site-wide
  defect.** `src/app/globals.css` lines 206–210, quoted in full:

  ```css
  :where(a, button, input, select, [tabindex]):focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
    border-radius: 0.375rem;
  }
  ```

  That paints a brand-blue ring (`--color-accent`, `#3d7dca`). Wherever a
  focusable element sits on the red shell (`--color-guide-shell`,
  `#b91d35`) that
  ring measures **1.52:1** against its background — far below SC 1.4.11's
  3:1 minimum for a non-text UI component, i.e. keyboard focus is
  effectively invisible there. The pattern originates in
  `src/components/design-preview/PreviewShell.tsx` (~lines 100–114: the
  EN/PT locale links inside the `bg-guide-shell` header) and predates all
  three Primedex commits; U10's `HomeMasthead.tsx` reproduces the same
  shape on the home page, so the new page inherits the bug but did **not**
  introduce it. Against the darker `--color-guide-shell-dark` (`#95192e`)
  it is **2.03:1** — still failing, so the hover variant is no escape
  either. This needs its own change: a focus ring that is contrast-aware
  on the shell (for example a white or `surface-solid` outer ring, or a
  two-tone ring), applied everywhere the shell hosts focusable elements,
  plus a gate or a documented manual check so it cannot regress. **Not a
  docs fix** — do not paper it over by deleting this bullet.

### Runtime route smoke test — wired up, and staying out of `verify:all`

`scripts/verify-hub-routes.mjs` landed unwired in `bcf0ac6` (see the U9
section above). On **2026-09-24** it was given an npm script:

```json
"verify:hub-routes": "node scripts/verify-hub-routes.mjs",
```

placed in `package.json` directly after `verify:offline`, so it sits with
the runners rather than among the data gates it is not one of. Two
invocations, both confirmed working on this machine (npm **11.11.0**):

```bash
npm run verify:hub-routes                                     # default http://127.0.0.1:3000
npm run verify:hub-routes -- https://definitive-dex.vercel.app  # explicit base URL
```

On npm 11.11.0 the bare form `npm run verify:hub-routes <url>` also
forwards the argument correctly — tested, 42/42, exit 0. **Prefer the
`--` form anyway**: it is the portable, documented way to pass script
arguments, and the bare form is the one that breaks the moment the
argument starts with `-` (npm consumes it as its own flag). `HUB_BASE_URL`
is a third route to the same thing, read by the script when no argv base
URL is given.

**It is deliberately NOT in `verify-all.mjs`'s `GATES` array, and must not
be added.** Two concrete reasons, both worth keeping:

1. **The `--offline` argv collision.** `verify-all.mjs` forwards
   `--offline` to every gate it spawns. This script reads
   `process.argv[2]` as its base URL, so as a gate it would be handed the
   literal string `"--offline"` and throw `Invalid URL` on the very first
   line that constructs `new URL(...)`. It is not a flag-parsing bug to be
   patched around; the two contracts are simply different.
2. **`verify:all` is serverless by design.** Every one of the 21 gates is
   a pure Node data check that runs with no server and, offline, no
   network. Joining `GATES` would make an online `npm run verify:all` fail
   for everyone who did not happen to have a dev server listening on
   :3000 — turning a deterministic data gate suite into one with an
   environmental dependency.

So: **the repo has 21 automated gates, not 22.** `verify:hub-routes` is a
manual/CI runtime check you run against a running server — locally before
a risky routing change, or against production after a deploy.

**Measured 2026-09-24 against production:**
`npm run verify:hub-routes -- https://definitive-dex.vercel.app` →
`42/42 runtime route checks passed against https://definitive-dex.vercel.app.`,
exit 0 — 21 checks per locale across `en` and `pt`. That is an independent
confirmation, over real HTTP against the deployed artifact, that U9's hub,
canonical-correction redirects and National Dex routes and U10's deploy
are all healthy in production — evidence of a kind none of the 21 offline
gates can produce.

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

### Session record — 2026-09-14 (M16b, Alternate and battle-only formes)

**Commits: `f394eea`** ("feat(forms): M16b-A/B alternate and battle-only
formes data layer") and **`a60401d`** ("feat(forms): M16b-C alternate and
battle-only formes go live per game"), both on top of M16's `5d1aa49`.
Together they close every task in
`~/.claude/plans/pokedex-m16b-alternate-formes.md` (G1–G9); this record
(M16b-D) is the docs write-up that follows. No new `verify:*` scripts were
added this milestone; `verify:forms` and `verify:form-availability` (both
introduced at M16) were substantially extended instead — `verify:all`
stays at **16 gates**, all green, re-run live for this record;
`verify:form-availability` alone reports **239 checks run, 1 skipped** —
the one skip being the DLC oracle's 26 mega/primal-only DLC-tagged slugs,
which have no dex-forms.json membership to cross-check against (see the
DLC section below); `npm run verify:offline`,
`npx tsc --noEmit`, `npm run lint` and `npm run build` are all green.
M16b-C went through **four** Opus review rounds before reaching PASS — see
"The reviewer-forced corrections" and "Process incidents" below for what
each round found and fixed.

**What shipped, per task:**

- **M16b-0 (spike, read-only).** Recomputed the (types, stats,
  ability-slot-triple) classification for all 131 PokeAPI non-registry,
  non-default varieties live against PokeAPI, drafted the G2 availability
  exceptions, the G5 evolution rows, the Z-A alt-form learnset structure,
  and 130 pt-BR labels. The Opus review of this spike found it **not yet
  safe to build on**: 5 of 19 quoted Bulbapedia citations failed a
  byte-comparison against their own cited revid (flattened `{{wp|}}`
  templates, dropped bold markers, non-contiguous splices), Minior's seven
  Core colours needed to collapse to one row, Zygarde needed two
  ability-variant duplicates dropped, Gimmighoul Roaming was misclassified
  cosmetic, Cherrim Sunshine's PLA-only stats were missed entirely, and
  Burmy's cloaks were mis-mapped onto Wormadam's slugs in the dex-list
  mapping draft. Every one of these was fixed before M16b-A/B relied on
  the spike's fixtures — see "The reviewer-forced corrections" below.
- **M16b-A (registry + per-gen data + sprites + Z-A learnsets + labels).**
  `src/data/forms/registry.json` **195 → 270** rows: **+75** new `alternate`
  rows (53 non-battle-only + 22 battle-only), taking the `alternate` kind
  from M16's 2 rows to **77**, including `cherrim-sunshine` via the new
  optional `formId` field, `floette-mega`'s new `baseForm: "floette-eternal"`
  field, `minior-red`'s `cosmeticVariants` collapsing seven Core colours
  into one row, and `visuallyIdentical: true` on `greninja-battle-bond`/
  `rockruff-own-tempo` for their Battle Bond/Own Tempo ability-only
  differences). Per-gen form data `gen3.json` **6** / `gen4.json` **16** /
  `gen5.json` **24** / `gen6.json` **84** / `gen7.json` **120** /
  `gen8.json` **172** / `gen9.json` **236** rows (cumulative). Legends:
  Arceus gains its first game-scoped override file,
  `overrides/legends-arceus.json` (Cherrim Sunshine's PLA-only stat
  block). The battle-only **direction** fixture
  (`forms-battleonly-direction-2026-09-14.json`) pins all **23**
  `battleOnly: true` rows (22 new + the pre-existing
  `darmanitan-galar-zen`), closing the Minior direction trap (Showdown's
  plain `minior` key holds Core's stats, the reverse of PokeAPI's Meteor
  default) as a gated invariant, not just a documented one. **12** sprite
  buckets total after adding 8 new ones for the newly-seeded Gen III–V
  games (ruby-sapphire, emerald, firered-leafgreen, diamond-pearl,
  platinum, heartgold-soulsilver, black-white,
  brilliant-diamond-shining-pearl). `src/data/learnsets/legends-za.json`'s
  `forms` array **16 → 26** blocks (+5 non-regional alt-forms, +5 Rotom
  appliances), which also fixed the live M16 defect where base Rotom's
  Z-A page showed all five appliance-exclusive moves at level 1 (levelUp
  **19 → 14** rows, TM **30 → 27** rows). `labels.json` gains **63** new
  keys (65 counting its two new provenance-comment entries), including three
  `zaVariant` entries for the Legends: Z-A Pumpkaboo/Gourgeist size
  rename — `superSize.zaVariant` reads **"Jumbo Variety"**, not "Super
  Variety".
- **M16b-B (dex-forms + availability exceptions + form-evolutions).**
  `dex-forms.json`: **390** modeled (non-`"base"`) rows across all **24**
  Pokédexes (up from M16's 200 rows across 12 dexes) — the 12 newly
  form-bearing pre-Gen-VIII dexes are original-sinnoh, extended-sinnoh,
  original-unova, updated-unova, kalos-central, kalos-mountain, and, after
  a parser fix, `hoenn` (Deoxys ×4 + Castform ×4, Generation III's own
  `form=`-code-only dex-list rows, which carry no `<small>` label and were
  initially dropped entirely). `form-availability-exceptions.json`: **25**
  rows at M16b-B (Deoxys per Gen III game, Diamond/Pearl exclusions with
  BDSP `includeGames`, Floette Eternal's `introducedVersionGroupOverride`,
  Ash-Greninja-adjacent Battle Bond notes, Basculin Blue-Striped excluded
  from Ultra Sun, `dlc` tags for Isle of Armor/Crown Tundra/Teal
  Mask/Indigo Disk/Mega Dimension-gated formes) plus **33**
  `verifiedNoExceptionNeeded` entries — grown to **51** rows at M16b-C (see
  below). `form-evolutions.json`: **99 → 124**
  rows (+25, `fe-096`…`fe-120`): Burmy/Wormadam by cloak-and-gender,
  Rockruff/Lycanroc by time-of-day and the Gen VII version lock,
  Pumpkaboo/Gourgeist by trade, Toxel/Toxtricity by the corrected 13/12
  nature split, Basculin's gender-suppression rows, Lechonk/Oinkologne,
  Kubfu/Urshifu by scroll item, Gimmighoul/Gholdengo by coin count —
  `inferredRows` stays at **31** (every new row is directly cited, none
  extended past its own citation).
- **M16b-C (resolver rules + `EvoMethod` additions + battle-forms UI +
  verify-capabilities, `a60401d`).** The **final** runtime availability
  rule, after four review rounds (below), reads:

  > `available(slug, game) = speciesInGame(speciesId, game) ∧ (`
  > `   includeGames(slug, game)                               // wins outright, vetoes nothing above it`
  > `   ∨ ( ¬excludeGames(slug, game) ∧ (`
  > `         dexFormsRow(slug, game)                          // Pass 1: a revid-pinned dex row is its own citation`
  > `         ∨ vgReachable(introducedVersionGroup, game) ) ) )`

  `vgReachable` is where `verifiedNoExceptionNeeded` is actually consumed
  — not as a free-standing disjunct of the top-level formula, but *inside*
  `vgReachable` itself: for a cross-generation form under a
  curated-availability game (BDSP/Let's Go/PLA/Sword-Shield/Scarlet-
  Violet/Legends: Z-A) it is the *only* way the plain reachability floor
  applies; a mainline game inherits every earlier generation
  unconditionally regardless of `verifiedNoExceptionNeeded`. So a
  dex-forms.json row and plain mainline reachability are each independent
  affirmative evidence a form is offered, `includeGames` wins outright
  over everything (including a same-slug `excludeGames` row), and
  `excludeGames` vetoes only the dex-row/reachability path, never an
  `includeGames` row for the same slug (`src/lib/forms/registry.ts:425`'s
  `formExceptionGate`: `includeGames` is checked and returned first,
  `excludeGames` second, `vgReachable` last). The
  **base** form (not a registry row, so none of the above applies to it
  directly) is offered when *any* dex listing the species doesn't
  deliberately exclude it — plain species-list membership in a dex with no
  dex-forms row for that species counts as affirmative evidence for
  `"base"`, exactly like a dex-forms row does for a named form
  (`src/lib/forms/registry.ts`'s `anyBaseEvidence`/`hasAnyDexRow`). Every
  `kind: "alternate"` row defaults to `"base"` as the page's primary/
  default form unless a `perGameDefault`/`onlyFormInGame` exception row
  says otherwise (closing the Zygarde/Oricorio default-form defect below).
  A `dlc` tag renders in the UI only when the active game's own
  `evolutionVersionGroups` set contains that DLC's version group (closing
  the "DLC tags never reached the UI" defect below). `vgReachable`'s *within*-generation
  precision is **set membership** against each game's own
  `evolutionVersionGroups`, falling back to
  `GENERATION_VERSION_GROUP_ORDER` (a same-generation ordering table); its
  *cross*-generation branch is the separate floor described above (a
  mainline game inherits the whole earlier generation, a curated game
  needs a `verifiedNoExceptionNeeded` citation). Neither branch ever does
  a raw version-group-id comparison, since PokeAPI's ids are not
  chronological.

  **26 additional exceptions rows, `fx-027`…`fx-052`**, from an explicit
  audit of every (alternate/battle-only slug × BDSP/PLA/Sword-Shield/
  Scarlet-Violet/Legends: Z-A) pair — 81 pairs audited, a "zero uncovered
  pairs across the 6 curated-availability game families" gate now holds —
  closing real gaps: Wormadam cloaks under BDSP/PLA, Cherrim Sunshine
  under Sword/Shield/BDSP/PLA, Rotom appliances under Sword/
  Shield/PLA/Scarlet-Violet/Z-A, Giratina Origin + Shaymin Sky + the three
  Therians under PLA, Basculin Blue-Striped under Sword/Shield/Scarlet-
  Violet and **excluded** under PLA, Pumpkaboo/Gourgeist sizes, Zygarde
  Complete under Z-A, Oricorio under Scarlet/Violet, Own Tempo/Midnight
  Lycanroc under Sword/Shield/Scarlet-Violet, Cramorant under
  Scarlet/Violet. `form-availability-exceptions.json` reads **25 → 51**
  rows total (`verifiedNoExceptionNeeded` unchanged at 33).

  `registry.json` gains a second `baseForm` row —
  `meowstic-female-mega.baseForm = "meowstic-female"` — plus a dedicated
  fixture, `scripts/fixtures/forms-baseform-2026-09-14.json`, closing the
  defect where Mega Meowstic (both genders) and Mega Floette could render
  on the wrong base form. `labels.json`'s 63 M16b keys: **57 cited / 6
  confirmed-absent** (re-verified live 2026-09-14: `femaleForm`,
  `ownTempoForm`, `tenPercentForme`, `completeForme`, `coreForm`,
  `unbound` — each an honest English fallback with its own absence proof,
  not a placeholder; `tenPercentForme`/`completeForme`/`coreForm`/`unbound`
  were reclassified from a wrongly-scoped citation to a confirmed-absent
  fallback during the review rounds — see below).

  Two new `EvoMethod` kinds, `levelDusk` (`{level}`) and `nature`
  (`{level, natures: string[]}`), were added to `src/lib/evolution.ts`'s
  real union — not merely to `form-evolutions.json`'s data — with a `case`
  each in `EvolutionChainView.tsx`'s `methodLabel` and
  `evolutionMethods.levelDusk`/`.nature` keys in both `messages/en.json`
  and `messages/pt.json`; `verify-form-availability.mjs`'s kind-membership
  check derives its expected-kinds set by parsing `evolution.ts` directly.
  `battleOnlyFormsForGame`/the battle-forms section generalize from M16's
  Mega/Primal/Gigantamax-only scope to all 23 `battleOnly` rows, each
  filtered by the new `baseForm` awareness so a Mega only ever appears on
  its own base form's page. **Five new gates**, all behavioural (not
  regex/coverage checks), added across the review rounds and present in
  the shipped `verify-capabilities.mjs`/`verify-form-availability.mjs`:
  `R2-1` (every dex-forms.json modeled row, every registry kind, resolves
  available under every game using that dex — **489** (slug, game) pairs,
  0 uncovered — plus a dedicated check that all 16 Legends: Z-A regional
  forms with a captured learnset resolve under `legends-za`), `R2-2`
  (`"base"` is never offered where every dex listing the species
  deliberately excludes it), `R2-3` (no `kind: "alternate"` primary when
  `"base"` is itself available — 34 species × 37 games), `R2-4`
  (`dlcTagForForm` returns the expected id for every known DLC-gated
  family — 11 checked), and `R3-1` (the closing invariant: `formsForGame`
  always contains `primaryFormForGame`, and `resolveForm(s, g,
  null).available` is true, for every species with a non-empty form list
  — **4595** (species, game) pairs checked). `scripts/verify-capabilities.mjs`
  grew substantially across the four review rounds to host most of these.

#### The reviewer-forced corrections

Every item below is a genuine defect the plan, the spike, or an
implementer's first pass got wrong, found and fixed across the M16b-0/A/B/C
review rounds (`m16b-0/REVIEW.md`, `m16b-a-review/REVIEW.md` +
`REVIEW-round2.md`, `m16b-b-review/REVIEW.md` + `REVIEW-round2.md`,
`m16b-c-review/REVIEW.md` + `REVIEW-round2.md` + `REVIEW-round3.md` +
`REVIEW-round4.md` scratchpad reports) — recorded the way M9–M16's own
"what the plan got wrong" sections are, so a future milestone doesn't
re-learn them:

- **Spike quotes were not byte-verbatim.** 5 of 19 quotes the M16b-0 spike
  cited failed a `content.includes(quote)` check against their own pinned
  revid — flattened `{{wp|}}` templates, a dropped bold marker, and a
  Deoxys quote assembled from a synthetic `{{Dex/Form}}` scaffold rather
  than copied contiguous prose. Every M16b quote (222 in the completed
  exceptions draft; 114 + 132 in the shipped exceptions/evolutions files)
  was re-derived programmatically against a fresh fetch, closing the
  defect for good rather than case by case.
- **Minior/Zygarde collapse.** Seven identical Minior Core-colour rows
  became one `battleOnly` row (`minior-red`, `cosmeticVariants` listing
  the other six); two Zygarde ability-variant duplicates
  (`zygarde-10-power-construct`, `zygarde-50-power-construct`) were
  dropped in favor of one merged `zygarde-10` row carrying both
  non-hidden abilities.
- **Gimmighoul Roaming reclassified alternate**, not cosmetic as the
  original plan text assumed — it differs on both stats
  (45/30/**25**/75/45/**80**) and ability (`run-away` vs. Chest Form's
  `rattled`).
- **Cherrim PLA stats.** `cherrim-sunshine` was initially shipped
  `dataIdentical: true`, which is false under Legends: Arceus (Bulbapedia:
  Sunshine Form's stats differ from Overcast's there specifically because
  PLA has no Abilities system to gate Flower Gift). Fixed with
  `overrides/legends-arceus.json` and `dataIdenticalExcept:
  ["legends-arceus"]` replacing the blanket flag.
- **Gen < 5 hidden abilities.** `gen4.json`'s Wormadam cloaks briefly
  carried a Generation IV hidden ability (Overcoat); Hidden Abilities do
  not exist before Gen V. Fixed by stripping any `H`-slot ability for
  `gen < 5` in the newly-seeded gen3–5 files, mirroring the rule M16's
  species-level seeder already enforced.
- **Darmanitan Zen ability.** Both Darmanitan Zen rows briefly carried
  Standard Mode's ability (Sheer Force/Gorilla Tactics) alongside Zen Mode
  at gen 9, via a `gen === 9 → trust PokeAPI's current (species-mirroring)
  ability list` shortcut. Fixed by forcing all `battleOnly` rows' gen-9
  abilities to the Showdown chain value via
  `FORCE_SHOWDOWN_ABILITIES_ALL_GENS` — 21 of 23 `battleOnly` rows already
  agreed with Showdown; only the two Darmanitan Zen rows needed the force.
- **Gens 3–5 ungated.** `verify-forms.mjs`'s independent chain
  re-derivation was scoped to gen 6–9 for two full review rounds, leaving
  the 46 rows of newly-created gen3/gen4/gen5 data content-ungated
  (mutation-proven: a wrong type in `gen4.json` and a wrong stat in
  `gen5.json` both passed all checks). Fixed by extending the gate's own
  from-scratch Showdown-chain re-derivation to gen3–9, closing with **0
  diffs across all 270 rows × up to 7 generations**.
- **Basculin slot S.** `gen5.json`'s `basculin-blue-striped` leaked
  Showdown's special/event ability slot `S` ("Reckless") in as an
  undeclared fourth ability. Bulbapedia documents Reckless as
  Black/White-only, *replacing* Rock Head rather than sitting beside it
  (corrected to Rock Head starting Black 2/White 2). Fixed with an
  explicit `SLOT_S_ALLOWLIST` (seeder and gate, independently declared)
  admitting slot `S` only for `zygarde-10`.
- **Floette base row.** `dex-forms.json`'s Floette branch mapped every
  non-Eternal label (including the unqualified default "Red Flower" row)
  to `cosmetic`, leaving three dexes (`kalos-central`, `updated-alola`,
  `lumiose-city`) with `rows: ["floette-eternal"]` and no `base` row at
  all — those pages would have defaulted to, and offered only, Eternal
  Flower Floette, directly contradicting this same milestone's own
  exclusion of Eternal Flower from X/Y and Ultra Sun/Ultra Moon. Fixed by
  mapping the unqualified row to `"base"` before the cosmetic fallback.
- **Hoenn formCode rows.** Generation III's own *List of Pokémon by Hoenn
  Pokédex number* page carries Deoxys's and Castform's forme rows with a
  bare `form=` code and **no** `<small>` label — the parser only read
  labels from `<small>` tags, so all eight rows (four Deoxys, four
  Castform) resolved to `base`, collapsed, and vanished from both the
  modeled set and the `unmodeled`
  disclosure. Fixed by keying 386/351 off their `formCode` whenever no
  `<small>` label exists; `hoenn` now carries 6 modeled rows, pinned in
  `PINNED_COUNTS`. The identical shape affects Unown's 25 letter rows in
  `original-johto`, correctly resolved `cosmetic` once the formCode-aware
  branch exists.
- **Toxel level 30.** `fe-109`/`fe-110` (the Amped/Low Key nature split)
  initially carried no `level` field at all. Bulbapedia states the
  evolution triggers "starting at level 30"; fixed by adding `"level": 30`
  to both rows, cited alongside the nature lists.
- **Coverage holes.** Three per-game holes were found by cross-referencing
  every new row's `games` list against the project's own
  `src/data/dex/*.json` membership: Toxel/Toxtricity and
  Gimmighoul/Gholdengo were both missing `legends-za` despite being
  members of the `hyperspace` dex (their nature/coin evolutions need no
  trading), and Pumpkaboo/Gourgeist's pre-existing Z-A trade-evolution gap
  needed an explicit disclosure rather than silence. Fixed for the first
  two; the third is recorded as a documented `COVERAGE_EXEMPTIONS` entry
  (see the residual gaps below).
- **DLC.** The exceptions schema initially had no way to express DLC
  gating at all — Isle of Armor/Crown Tundra/Teal Mask/Indigo Disk/Mega
  Dimension facts existed only as prose inside `verifiedNoExceptionNeeded`
  notes. Fixed with an optional `dlc` tag (five DLC values, the same
  vocabulary `mega-availability.json` already uses), explicitly
  documented as a **tag, not a gate** — a DLC-gated form must still render
  *available* under `sword`/`shield`/`scarlet`/`violet`, since this
  project's curated rosters for those games are already post-DLC.
- **Deoxys/Shaymin/Hoopa reachability via the rule, not dex rows.** The
  original resolver contract derived availability *only* from
  `dex-forms.json` row membership. Deoxys in FireRed/LeafGreen, Shaymin
  Sky in Platinum, and Hoopa Unbound in Omega Ruby/Alpha Sapphire are all
  National-dex-only in their introducing games and carry **no** dex row
  anywhere — under the dex-row rule they render permanently unavailable
  in exactly the games their own exception rows (or `registry.json`'s
  `introducedVersionGroup`) say they should reach. Fixed by making
  `dex-forms` supply row order and each dex's own `primary` only, never
  the availability decision itself — see the resolver rule in "What
  shipped" above.
- **Toxtricity branching.** The 13/12 nature split (not a symmetric 12/12)
  is gated to be disjoint and to union to exactly Pokémon's 25 canonical
  natures, with every nature name cross-checked against the cited quote —
  closing a mutation where a single nature silently dropped from one list
  passed every existing check.
- **Basculegion rows.** `fe-113`/`fe-114` (male/female) differ only by a
  `gender` field on a shared `recoilDamage` method; `methodLabel`'s
  `recoilDamage` case renders only `{damage}`, so the two currently render
  an identical evolution line with nothing distinguishing them — flagged
  as a disclosed UI gap for a future `recoilDamageGender` kind, not
  claimed fixed.
- **PLA no-abilities.** Restated, not a new finding: every Legends: Arceus
  row (the new Cherrim override included) must resolve `abilities: []` —
  PLA has no Abilities mechanic at all (Bulbapedia, already cited in
  DATA-SOURCES.md's M16 capabilities section).
- **`levelDusk`/`nature` runtime gap (the milestone's one P0, closed only
  on the second fix round).** `form-evolutions.json`'s `fe-104`
  (`levelDusk`) and `fe-109`/`fe-110` (`nature`) referenced `EvoMethod`
  kinds that did not exist in `src/lib/evolution.ts`. Because
  `EvolutionChainView.tsx`'s form-overlay path casts through
  `as unknown as EvoMethod`, this was **not** a compile error — it was a
  live runtime `Unhandled EvoMethod kind` throw the moment a Toxel or
  Own-Tempo-Rockruff page rendered its Evolution section under an
  affected game (Sword/Shield/Scarlet/Violet for Toxel, plus Ultra
  Sun/Ultra Moon for Dusk Lycanroc). The **first** fix round masked rather
  than closed this: it added a hardcoded `EXISTING_EVO_METHOD_KINDS` set
  to the gate (not parsed from `evolution.ts`, not cross-checked against
  either message catalog), which made the "every kind is a known kind"
  check pass **by construction** while the runtime crash remained live —
  and the same round *widened* the blast radius by adding `legends-za` to
  the affected Toxel/Toxtricity rows. The **second** fix round closed it
  for real: both kinds added to the actual `EvoMethod` union, a `case`
  each in `methodLabel`, both locale catalogs updated, and the gate's
  expected-kinds set rewritten to parse `evolution.ts` directly rather
  than duplicate it by hand.
- **DLC tags were data-correct but never reached the UI (M16b-C round 1,
  F1).** M16b-B's `dlc` tags existed but split across two arrays —
  `rows[]` (1 tag) and `verifiedNoExceptionNeeded[]` (4 tags, each with
  `alsoAppliesTo` siblings) — and `registry.ts`'s `EXCEPTIONS_BY_SLUG`
  only ever indexed `rows[]`, so `dlcTagForForm()` could never return a
  tag for Urshifu/Calyrex/Ogerpon/Terapagos; `BattleFormsSection` also
  hardcoded its badge condition to the single literal `"mega-dimension"`;
  and the DLC oracle gate read only `rows[]`. Both implementers'
  conflicting status claims were each half-true (see the review's own
  framing). Fixed by indexing both arrays (with `alsoAppliesTo`),
  generalizing the badge to any tag with a `forms.dlcBadge.*` message set
  in both locales, and extending the DLC oracle — all five DLC-gated
  families now render "· The Isle of Armor" / "The Crown Tundra" / "The
  Teal Mask" / "The Indigo Disk" correctly, gated (`R2-4`) so removing a
  tag now fails the suite.
- **Mega Floette rendered on ordinary (non-Eternal) Floette (M16b-C round
  1, F2).** `registry.json`'s `floette-mega.baseForm = "floette-eternal"`
  field existed since M16b-A but was never read by any resolver —
  `battleFormsForGame` filtered Megas by `speciesId` only, which is
  species-keyed, not form-keyed. The identical defect duplicated "Mega
  Meowstic" on both `meowstic-male`/`meowstic-female` pages (F6) for the
  same species-keyed reason. Fixed by making `battleFormsForGame` skip a
  Mega row whose `baseForm` is set and doesn't match the active form, and
  by adding `meowstic-female-mega.baseForm = "meowstic-female"` to the
  registry (a defect the fix for Floette's case surfaced, not one the
  original brief named).
- **Zygarde and Oricorio defaulted to the wrong forme (M16b-C round 1,
  F3).** `dex-forms.json`'s `primary === rows[0]` convention (Bulbapedia's
  own page order) put `zygarde-10` and `oricorio-pom-pom` ahead of each
  species' actual default in `original-alola`/`updated-alola`/
  `lumiose-city` — `/pokemon/718?game=sun` rendered "Zygarde · 10% Forme"
  and the gen-7 grid card read the same, with pt-BR compounding it further
  ("Zygarde · Zygarde Forma 10%", see the labels note below). Neither
  species' actual default is a dex-list row-order question — Zygarde's is
  50% Forme, Oricorio's is Baile Style, in every game that has them. Fixed
  (round 1) by having `primaryFormForDex` prefer `"base"` over any
  `kind: "alternate"` row whenever `"base"` is itself listed — but this
  fix shipped **ungated** for two full rounds (R2-3, closed round 3 with a
  dedicated 34-species × 37-game sweep mirroring the existing "no
  battleOnly primary" check).
- **`includeGames` was inert for the very rows it was meant to
  demonstrate (M16b-C round 1, F5).** Deleting `fx-013` (Giratina Origin's
  `includeGames` row for BDSP/Scarlet/Violet) changed no behaviour and
  failed no gate — `vgReachable` already returns true for those games via
  ordinary cross-generation reachability (`platinum`'s generation is
  earlier), so `includeGames` was redundant belt-and-braces for every
  Rotom-appliance/Giratina-Origin row the M16b-B implementer had claimed
  it as the delivery mechanism for. The outcome was already correct, but
  no gate exercised the branch on a case where it actually decides the
  answer. Fixed (round 2) with `fx-027` (Wormadam cloaks' `includeGames`
  row, which genuinely is load-bearing) gated directly, closing the class.
- **Regional forms vanished under every curated-roster game — 74 (form,
  game) pairs, including all 16 regional forms with a captured Legends:
  Z-A learnset (M16b-C round 2, R2-1, the milestone's other blocker).**
  The F5 fix above introduced `vgReachable`'s `usesExplicitAvailability`
  branch, which refuses **every** cross-generation slug in a curated
  game (BDSP/Let's Go/PLA/Sword-Shield/Scarlet-Violet/Legends: Z-A)
  unless it has an `includeGames` row or `verifiedNoExceptionNeeded`
  citation — but the fx-027…fx-052 audit that produced those citations
  covered only `alternate`/`battleOnly` slugs, never `kind: "regional"`
  ones. Every Alolan/Galarian/Hisuian form under Sword/Shield/Scarlet/
  Violet/Legends: Z-A/Legends: Arceus silently dropped (e.g.
  `26@sword → [base]`, no Alolan Raichu switch, while the page's own
  "Regional Pokédex memberships" block kept printing Galar #195 — the app
  contradicting itself on one screen), even though every one of those
  pairs is directly evidenced by the project's own revid-pinned
  `dex-forms.json` rows. **This established the "a dex-forms.json row is
  itself a per-game citation" ruling**: Pass 1 of the resolver now treats
  a dex row as affirmative evidence in its own right rather than re-gating
  it through the curated-game refusal (which is reserved for Pass 2's
  "every other registered form" scan — the alternate/battleOnly rows the
  new rule was actually built for). Closed with `R2-1` (489 (slug, game)
  pairs from every dex-forms.json row across every registry kind, 0
  uncovered, plus a dedicated 16-pair sweep naming every Legends: Z-A
  regional form with a captured learnset block).
- **A spurious "base" for Red-Striped Basculin under Legends: Arceus, and
  53 other spurious-base pairs (M16b-C round 2, R2-2).** `formsForGame`
  unconditionally appended `"base"` whenever it wasn't already present,
  so a species whose dex-forms row *deliberately* omits `"base"` still
  got it — Bulbapedia's own cited quote for `fx-038` says Red-Striped
  Basculin is `Unobtainable` in Legends: Arceus, yet the page rendered a
  "Standard Form" link anyway. The other 53 pairs were the 16 Hisui-
  exclusive Legends: Arceus species (Growlithe-Hisui, Voltorb-Hisui, …)
  rendering a nonexistent Kantonian switch alongside them. Fixed (round 2)
  by only adding the implicit `"base"` when no dex-forms row for the
  species exists in that game at all — but this first version of the fix
  was **too aggressive** (see R3-1 immediately below) and the round-2 gate
  asserted the wrong answer for 30 of them.
- **"Base withheld" for 30 Scarlet/Violet pairs, and the plain-membership
  rule this surfaced (M16b-C round 3, R3-1).** The R2-2 fix above computed
  "does a dex-forms row exist for this species in this game" **solely**
  from `dex-forms.json` rows, dropping the pre-existing fallback for "this
  species is a plain member of one of the game's pokédexes with *no*
  dex-forms row for it at all" — a real, common case (a species with a
  regional form gets a dex-forms row only in the dex that carries the
  regional form; the same species' Kantonian form is still a plain member
  of the game's *other* dexes). 30 (species, game) pairs — 15 species ×
  Scarlet/Violet (Sandshrew, Sandslash, Vulpix, Ninetales, Diglett,
  Dugtrio, Geodude, Graveler, Golem, Slowpoke, Slowbro, Grimer, Muk,
  Slowking, Qwilfish) — collapsed to a single-element form list
  (`79@scarlet → [slowpoke-galar]` only, no base Slowpoke, no switcher at
  all, even though `primaryFormForGame` still returned `"base"` — an
  internally inconsistent state no gate caught). Root cause: **15
  `blueberry` dex-forms rows omit `"base"`** even though the `blueberry`
  pokédex's own species list carries the Kantonian form for all 15 (unlike
  `isle-of-armor`'s rows for the same species, which get it right) — a
  genuine data inconsistency, not just a resolver gap; recorded as a
  residual note below rather than fixed at the data layer, since the
  resolver now covers for it correctly either way. Fixed (round 3–4) by
  restoring the plain-pokédex-membership fallback as affirmative evidence
  for `"base"`, narrowing the R2-2 gate to "no dex of this game lists the
  species at all" (rather than "some dex-forms row excludes base"), and
  adding the closing invariant gate `R3-1`: `formsForGame(s, g)` must
  contain `primaryFormForGame(s, g)`, and `resolveForm(s, g,
  null).available` must be true, for every species with a non-empty form
  list — checked over **4595** (species, game) pairs. **The fix corrected
  two pairs beyond the reported 30**, independently re-adjudicated live
  during round 4: Kantonian **Tauros** is genuinely obtainable in
  Scarlet/Violet's Area Zero (Bulbapedia's own Hidden Treasure of Area
  Zero availability entry names "Savanna Biome (Kantonian Form)"
  alongside the two Paldean breeds — `128@scarlet` now correctly reads
  `[base, combat, blaze]`), and Johtonian **Wooper** is genuinely a member
  of the Kitakami dex (`src/data/dex/kitakami.json` #5 lists Water/Ground
  Wooper — the Johtonian typing, not Paldean Wooper's Poison/Ground — so
  `194@scarlet/violet → [base, wooper-paldea]` is correct, not a bug).
- **`completeForme`/`tenPercentForme`/`coreForm`/`unbound` were reclassified
  from wrongly-scoped citations to confirmed-absent English fallbacks
  (found across M16b-C rounds 2–3).** `tenPercentForme`'s `pt` value
  (`"Zygarde Forma 10%"`) bakes the species name into what should be a
  species-agnostic forme label — the *only* pt_br line Bulbapedia's
  Zygarde page carries for that forme, with no bare "Forma 10%" anywhere
  on the page (true of the 50% Forme and Complete Forme lines too).
  `coreForm`'s `pt` value ("Núcleo Vermelho") names one specific Minior
  colour while the label stands for all seven. `unbound`'s `pt` value
  bakes in "Hoopa". Each was demoted to `source: "english-fallback"` with
  its own live-verified absence proof, the same standard `femaleForm`/
  `ownTempoForm` already met — not silently dropped, and not left
  misleadingly cited.

#### Process incidents

- **Implementers refused large scope until told the task carried no time
  limit and could be batched.** Per the coordinator's framing for this
  milestone, "no time limit" was an explicit instruction rather than an
  incidental fact — stated up front to preempt the M16 pattern where
  implementer subagents halted mid-task over what they judged to be
  too-large a scope for one session (see M16's own "Process incidents"
  section above, where four Sonnet 5 subagents halted over Legends: Z-A
  sourcing concerns). No comparable mid-task halt is recorded in the
  M16b-A/B review evidence.
- **The Serebii per-generation finding.** G9 (the plan's decision to add
  Serebii as a cross-check source) assumed a per-*game* Pokédex the way
  Bulbapedia has one; Serebii in fact has one dex per *generation*, with
  eleven of this project's games sharing a generation-level dex page with
  no per-game section at all (see DATA-SOURCES.md's "Serebii cross-check,
  corrected scope" for the full URL-pattern table). G9 was rewritten
  mid-milestone to scope Serebii to generation-level data corroboration
  plus game-section (not dex) location claims, rather than dropped.
- **Concurrent UI-draft files were kept out of the M16b commits.** The
  working tree carried unrelated, untracked UI-redesign work
  (`docs/UI-DRAFT.md`, `src/app/[locale]/design-preview/`,
  `src/components/AppChrome.tsx`, `src/components/design-preview/`) and
  modified-but-unrelated files (`src/app/[locale]/layout.tsx`,
  `src/app/globals.css`, several `src/components/detail/*.tsx`)
  throughout M16b-0 through M16b-C's review rounds. Every M16b-A/B review
  round explicitly re-confirmed byte-for-byte repo integrity scoped to
  its own milestone's files, and the M16b-D docs task (this record) was
  explicitly scoped to `README.md`/`docs/HANDOFF.md`/`docs/DATA-SOURCES.md`
  only, instructed to ignore the UI-draft files entirely — they are not
  part of any M16b commit and are not described further in this record.
- **A Windows file-lock repeatedly interrupted the M16b-C reviewer's
  mutation-testing harness** (rounds 3–4): a dev-server file watcher held
  `src/lib/forms/registry.ts` open, so a mutation's `writeFileSync`/`cp`
  restore intermittently failed with `UNKNOWN`/`EPERM` mid-run, leaving
  the file dirty. Caught immediately each time by the reviewer's own
  hash-verified-backup discipline (every mutation's before/after sha256
  is compared, not assumed) — every affected run was detected, restored
  from a hash-verified snapshot taken before the mutation, and re-run
  cleanly rather than silently reported as passing or failing on a
  corrupted file. No repo file was left modified by any review round.

#### Traps (added to "Known source traps" above)

- **`levelZA`'s form-restriction field is param 8, not param 9.** Field 9
  is a `'''`/`''` quote wrapper marking STAB-for-this-form-only; field 8
  (`{{tt|*|Heat Rotom}}`, etc.) is the actual per-appliance restriction
  tag. Conflating the two is how base Rotom's shipped M16 Z-A learnset
  ended up carrying all five appliance-exclusive moves at level 1 — see
  "What shipped" above.
- **Showdown's `minior` key holds Core Form's stats, the species-level
  default is `miniormeteor`** — the sole direction reversal among all 23
  `battleOnly` pairs checked this milestone (every other pair, including
  Wishiwashi/Aegislash/Darmanitan/Palafin/Eiscue/Morpeko/Castform ×3/
  Cramorant ×2, agrees with PokeAPI's own default-variety direction). Any
  gate cross-checking a `battleOnly` row against Showdown must pin the
  *direction*, not just the stat values.
- **`cherrim-sunshine` is a PokeAPI `pokemon-form`, not a `pokemon`
  variety.** Species 421 has exactly one variety; there is no
  `/pokemon/cherrim-sunshine` endpoint. This is why the registry gained an
  optional `formId` field (`10038`) instead of treating it like every
  other alternate row, and why it has no entry in any pre-Gen-VIII sprite
  bucket (its `sprites.versions` on PokeAPI only ever declared a
  Generation VIII/BDSP entry, plus the `default` fallback).
- **PokeAPI's version-group ids are not chronological.**
  `firered-leafgreen` is id **21**, `black-white` is id **11**, despite
  Gen III predating Gen V by two generations — a naive cross-generation
  "compare version-group ids" reachability rule would get this backwards.
  `vgReachable`'s same-generation ordering table
  (`GENERATION_VERSION_GROUP_ORDER`) and cross-generation short-circuit
  (strictly-earlier-generation-always-reachable /
  strictly-later-generation-never) exist specifically to avoid ever
  comparing ids across generations.
- **Floette Eternal's PokeAPI `pokemon-form.version_group` is genuinely
  `x-y`**, even though it was not legitimately obtainable until Legends:
  Z-A — a naive "introduced at or before this version group" rule would
  make it available from X/Y onward. `introducedVersionGroupOverride`
  (`correctedVersionGroup: "legends-za"`) exists precisely for this shape:
  PokeAPI's own field is correct data, wrong *obtainability*.
- **Bulbapedia's older dex-list pages use formCode-only rows with no
  `<small>` label** wherever a forme predates the modern dex-list
  template's labeling convention (Generation III's Hoenn list for
  Deoxys/Castform; Generation II's Johto list for Unown) — a parser keyed
  only to `<small>` text silently collapses these to `base` and drops
  them from both the modeled set and the `unmodeled` disclosure, with no
  error raised.
- **DLC granularity is expressed as `evolutionVersionGroups` set
  membership, never a linear version-group index.** `games.ts` already
  ships this table for evolution purposes (`sword`/`shield`:
  `["sword-shield","the-isle-of-armor","the-crown-tundra"]`;
  `scarlet`/`violet`: `["scarlet-violet","the-teal-mask","the-indigo-disk"]`;
  `legends-za`: `["legends-za","mega-dimension"]`); M16b-C reuses it for
  form reachability. A naive "version-group id ≤ game's id" ordering would
  make Ogerpon's masks and Terapagos's Teal Mask/Indigo Disk-introduced
  formes unavailable in base Scarlet/Violet — the exact bug this table
  prevents.
- **Hidden Abilities do not exist before Generation V** (restated for the
  newly-seeded gen3–5 form files specifically — M16's species-level rule
  already covered `gen/gen3.json`/`gen4.json`, but `forms/gen3.json`/
  `gen4.json` needed the identical strip applied independently, since
  `buildGenFiles` is a separate code path from `seed-gen-data.mjs`).
- **Rotom is Electric/Ghost in Generation IV only**, diverging to its
  familiar Electric/Fire/Water/Ice/Flying/Grass typings from Generation V
  on (Bulbapedia "Rotom (Pokémon)" revid 4628727, verbatim: *"In
  [[Generation IV]], Rotom had {{t|Ghost}} as its secondary [[type]]
  regardless of its form."*) — stats (50/65/107/105/107/86) are unchanged
  across every generation; only the secondary type moves.
- **A dex-forms.json row is itself affirmative per-game evidence — treat
  it as a citation, not merely a rendering hint.** The R2-1 fix established
  this as the resolver's Pass-1 rule: a slug listed in a revid-pinned
  Bulbapedia dex list for a game's own pokédex is evidence the form exists
  there, independent of (and not re-gated through) the curated-game
  `includeGames`/`verifiedNoExceptionNeeded` machinery built for
  alternate/battleOnly slugs. A future extension of the curated-game rule
  to a new registry `kind` must repeat this distinction (Pass 1 vs. Pass
  2) or it will silently drop every dex-listed member of that kind, the
  exact shape of the R2-1 regression.
- **`"base"` is reasoned about by a fundamentally different mechanism than
  every other slug**, because it is not a registry row: it is offered when
  *any* dex listing the species doesn't deliberately exclude it — plain
  pokédex-species-list membership (no dex-forms row at all) counts as
  affirmative evidence exactly like an explicit dex-forms `"base"` row
  does. As of M18-1, an `excludeGames`/`includeGames` row CAN name the
  literal string `"base"` — but only when it also carries `speciesId`,
  scoping it to that one species' own default form (never a bare, shared
  `"base"` fact across every species); see the M18-1 note below and
  `fx-061`.

#### Residual gaps / M17 notes

- **Cosmetic formes remain undisclosed as a consolidated cross-milestone
  list.** `cosmetic-forms.json` (35 rows, M16b) and `dex-forms.json`'s own
  `unmodeled` field (421 cosmetic / 46 cap / 76 excluded rows) between
  them cover every cosmetic forme this project has classified, but no
  single document lists them all in one place — a future milestone
  wanting "every cosmetic-only forme" should read both files' own
  disclosure fields rather than expecting a hand-maintained list here.
  Representative examples the M16b-C reviewer named directly: Vivillon,
  Furfrou, Alcremie, Flabébé/Floette/Florges colours, Unown,
  Deerling/Sawsbuck, Shellos/Gastrodon, Sinistea, Tatsugiri, Maushold,
  Dudunsparce, Keldeo Resolute, Magearna Original, Zarude Dada,
  Koraidon/Miraidon modes, Squawkabilly Blue, the 6 non-red Minior cores,
  Pikachu caps/cosplay, totems.
- **Arceus/Silvally/Genesect type formes, Eternatus's Eternamax, and
  Gigantamax/G-Max moves remain excluded by decision**, unchanged from
  M16 — held-item type changes (Arceus/Silvally/Genesect) or an
  unobtainable transformation (Eternamax) with otherwise identical data,
  the same disclosure class as Terastal; Gigantamax itself is out of
  scope per the plan's G8. `dex-forms.json`'s `excluded` bucket names
  exactly four species (493/649/773/890) for the type-forme/Eternamax
  case.
- **RESOLVED 2026-09-15 (M18-4) — Cherrim's Gen IV/V sprites are now a
  cited exception, not a gap.** PokeAPI's `/pokemon-form/cherrim-sunshine`
  `sprites.versions` still declares a non-null `front_default` only for
  Generation VIII/BDSP — but the Generation IV
  (`diamond-pearl`/`platinum`/`heartgold-soulsilver`) and Generation V
  (`black-white`) sprite files were re-confirmed live (four 200
  `image/png` probes, bytes/sha256 recorded) to genuinely exist upstream
  under the `421-sunshine.png` naming, so this milestone added them to
  the four form-sprite buckets as an explicit, cited exception rather
  than a silent pattern-guess:
  `scripts/fixtures/sprite-exceptions-2026-09-15.json` records the
  PokeAPI declaration snapshot and each URL's probe evidence;
  `scripts/seed-sprites.mjs` applies it as a post-pass after the API pass
  (so a re-seed keeps the entries); `scripts/verify-sprites.mjs` gates it
  closed-list (every exception URL present in its bucket; the slug absent
  from every other undeclared, unexcepted bucket) with an online re-probe
  of each URL and a re-fetch of the declaration itself, so a future
  PokeAPI change surfaces as a "retire the exception" failure instead of
  silent drift. Per-bucket coverage: `diamond-pearl` 8→9, `platinum`
  15→16, `heartgold-soulsilver` 15→16, `black-white` 268→269.
  `formSpriteForGame("cherrim-sunshine", …)` now resolves the bucket URL
  for diamond/pearl, platinum, heartgold/soulsilver and black/white
  instead of falling back to `default.json`; BDSP is unchanged.
  `HeaderDetails`/`formLearnsetVariety`'s unrelated base-record fallback
  (`GET /pokemon/cherrim-sunshine` is itself a 404) is untouched. **This
  closes the data gap only — no renderer consumes the resolved URL
  today**: `cherrim-sunshine` is `battleOnly: true`, so `?form=cherrim-
  sunshine` still renders the not-in-game panel in every game (BDSP
  included, unchanged before/after this milestone), and
  `BattleFormsSection.tsx`'s battle-only block, the section that actually
  lists Sunshine Form per game, is text/stats-only with no `<img>`. A
  prerequisite for a future battle-form sprite UI, not a visible change on
  its own — see the new residual-gap bullet under "Remaining work"/UI
  revamp notes. See
  `docs/DATA-SOURCES.md`'s M18-4 paragraph for the full citation and the
  retire-when-declared rule.
- **Pumpkaboo → Gourgeist's Legends: Z-A trade-evolution gap remains
  open** (`fe-105`…`fe-108`'s `games` stay `x, y, sword, shield` only) —
  the same shape as M16's Slowpoke→Slowking/Scyther→Scizor Z-A trade gap:
  Bulbapedia's "Trade" article never mentions Legends: Z-A, so whether
  ordinary trading works there at all — and therefore whether this species
  pair evolves in Z-A — is undetermined. Held to the same
  documented-exemption standard as the pre-existing Scyther/Scizor case;
  the Z-A Pumpkaboo page shows the size switch but no evolution leg.
- **Kubfu → Urshifu is Sword/Shield-only in the data.** `fe-118`'s own
  note records that Bulbapedia also lists Generation IX availability, but
  the project's Paldea/Kitakami/Blueberry dexes genuinely do not carry the
  species — re-confirmed live against PokeAPI's `blueberry` pokédex (243
  entries, no Kubfu/Urshifu) during the M16b-C review.
- **RESOLVED 2026-09-15 (M18-1) — Basculin Red-Striped/Blue-Striped's
  Ultra Sun–Ultra Moon asymmetry was modelled one-sided.** `fx-024`
  excluded Blue-Striped from Ultra Sun, but Red-Striped (Basculin's
  `"base"` form) had no row of its own to exclude it from Ultra Moon the
  other way, since `"base"` had no `excludeGames`-style mechanism at all
  (see the trap above, now updated). Closed by `fx-061` (`slug: "base"`,
  `speciesId: 550`, `excludeGames: ["ultra-moon"]`) plus the
  `_schema`/resolver `speciesId`-keyed base-row extension described there.
  `formsForGame(550, ultra-moon)` now returns `["basculin-blue-striped"]`
  only; `formsForGame(550, ultra-sun)` is unchanged, still `["base"]`.
  Two same-day follow-up fixes were needed for this to actually reach the
  UI: (1) the gen/[genId] grid card computed its form via the plain,
  game-blind `primaryFormForDex`, which can never see a per-game
  exclusion like fx-061 — closed with the new game-aware
  `primaryFormForDexInGame` helper (`src/lib/forms/registry.ts`), whose
  call site is protected by a structural + mutation-tested check in
  `verify-exclusives.mjs`'s PART 9 (a resolver-level regression on the
  snapshot's own `dexInGame` section catches a DATA/behavioural
  regression in the helper itself, but only PART 9's own source-text
  check catches a plain revert of the gen page's call site back to the
  bare `primaryFormForDex`); (2) the detail page's own
  `if (isForm && !resolvedForm.available)` guard (`pokemon/[id]/page.tsx`)
  silently skipped the `formNotInGame` panel whenever the resolved slug
  was `"base"` — so `?game=ultra-moon&form=base` rendered the full
  Red-Striped page instead of the panel, even though
  `resolveForm(550, ultra-moon, "base")` correctly reported
  `available: false`. Fixed by dropping the `isForm &&` prefix (any
  unavailable resolved form, `"base"` included, now renders the panel),
  naming the form via the existing `detail.baseFormLabel` ("Standard
  Form"/"Forma Padrão") when the slug is `"base"` (`formLabel("base", …)`
  always returns `""`).
  See `docs/DATA-SOURCES.md`'s M18-1 section for the full fact/mechanism/
  regression-oracle writeup.
- **RESOLVED 2026-09-15 (M18-3, item C) — `formsForGame(901, scarlet|violet)`
  returning only `ursaluna-bloodmoon` (so `?form=base` shows the
  not-in-game panel) is CORRECT, not a gap.** Bulbapedia "Ursaluna
  (Pokémon)" (revid 4621568) Game locations:
  `{{Availability/Entry2/None|v=Scarlet|v2=Violet|area={{g|HOME}},
  [[Evolution|Evolve]] {{p|Ursaring}} in {{g|Legends: Arceus}}
  <small>('''regular form''')</small><br>[[Trade]]
  <small>('''Bloodmoon''')</small> <sup>Version 2.0.1+</sup>}}` — the
  regular form reaches Scarlet/Violet only via HOME transfer or evolving
  Ursaring in Legends: Arceus, never natively in-game; Bloodmoon Ursaluna
  is Trade-only. A `verifiedNoExceptionNeeded` entry (`ursaluna-bloodmoon`)
  now cites this line byte-verbatim in
  `src/data/forms/form-availability-exceptions.json` (count pin 33 → 34);
  the page is frozen under `scripts/fixtures/bulba-pages-2026-09-15/
  Ursaluna_Pokemon.json` and merged into the M17-C dated companion
  fixture `scripts/fixtures/form-availability-exceptions-2026-09-15.json`.
  Both the `forms-for-game-snapshot-2026-09-15.json` and
  `battle-forms-snapshot-2026-09-15.json` regression oracles show zero
  new diffs. See `docs/DATA-SOURCES.md`'s M18-3 section, item C.
- **Nature names are stored and displayed as English proper nouns in
  both locales, by design** — `fe-109`/`fe-110`'s `natures[]` arrays are
  the 13/12 English nature names (Hardy, Brave, …), with no invented
  pt-BR nature-name translation. This is now a **gated** disclosure, not
  an open gap: a `natures.<slug>` key is required in both
  `messages/en.json` and `messages/pt.json` for every nature any
  `form-evolutions.json` row references (closed after M16b-C round 2's
  F4 found it briefly ungated), and both catalogs correctly hold the
  English proper noun rather than a fabricated translation.
- **Pikachu's 14 cosmetic cap/cosplay rows stay split across two
  buckets** (5 outfit rows in `cosmetic-forms.json`, 9 cap/cosplay rows in
  the `unmodeled` `cap` classification) rather than merged under one
  proof, as the M16b-0 spike's own non-blocking suggestion proposed. Not
  claimed fixed; the population still reconciles correctly split as-is.
- **RESOLVED 2026-09-15 (M18-3, item A) — Basculegion's AND Oinkologne's
  male/female evolution rows now render as two distinct cards; Burmy
  and Toxtricity are confirmed unaffected.** The `recoilDamageGender`
  message key and fe-113/fe-114 (Basculegion)/fe-115/fe-116
  (Oinkologne)'s `gender` fields already existed; the actual bug was
  `EvolutionChainView.tsx`'s form-evolutions overlay collapsing every
  qualifying destination into ONE card (species-keyed `columns` model),
  folding the other gender's method into the first card's
  `alternatives` — same simplification as Toxtricity's nature split, but
  wrong here because the destinations are different FORMS with their
  own sprite and page, not "the same evolution either way". **Round 1
  of the fix (Opus review FAIL)** fired whenever every matched group was
  gender-tagged — too broad: Burmy → Wormadam (fe-096/097/098) also has
  every group gender-tagged, but all three carry the identical
  `gender: "female"` (the cloak is decided by which Burmy you caught,
  not a real per-gender destination), so round 1 would have wrongly
  rendered three identically-captioned Wormadam cards. **Round 2**
  (shipped) requires every group's gender to be pairwise DISTINCT:
  Basculegion and Oinkologne both qualify (male vs. female); Burmy's
  three same-gender groups now correctly fall through to the unchanged
  single-card path; Toxtricity's nature-split rows (no `gender` field at
  all) were never eligible either round. The overlay logic
  (`buildFormOverlay`/`dexIdsForGame` and helpers) was also extracted
  out of the `"use client"` component into a new plain module,
  `src/lib/evolution-overlay.ts`, so `scripts/verify-evolution.mjs` can
  import and exercise the exact function the UI renders (frozen PokeAPI
  chain fixtures for Basculin/Lechonk/Burmy/Toxel under
  `scripts/fixtures/evolution-chains-2026-09-15/`), not just assert
  `form-evolutions.json`'s own row shape. Every non-root ancestor card's
  link now carries `&form=<slug>` chain-wide (previously none did) — see
  `docs/DATA-SOURCES.md`'s M18-3 section, item A, for the full
  mechanism/gate/mutation-test/acceptance writeup, including the NB-2
  disclosure about that link-wide change. **`npm run verify:evolution`
  now requires the alias hook** (`package.json`'s script gained
  `--experimental-strip-types --import ./scripts/lib/alias-hook.mjs`,
  same flags every other "@/"-importing gate already used) because
  `evolution-overlay.ts` imports `dex.ts`/`availability.ts`, which carry
  "@/" imports the bare `node scripts/verify-evolution.mjs` invocation
  can no longer resolve on its own.
- **RESOLVED 2026-09-15 (M18-3, item B) — `dlc` badge pack names are
  confirmed english-fallback, not silently untranslated.** Fetched all
  five DLC pages' "In other languages" tables (MediaWiki API, frozen
  under `scripts/fixtures/bulba-pages-2026-09-15/`): none carries a
  `pt`/`pt_br` row, so `forms.dlcBadge.*`/`tms.dlcMegaDimension`/
  `home.desc.9` correctly keep the English proper noun in `pt.json`. This
  is now a cited, gated fact
  (`scripts/fixtures/dlc-names-2026-09-15.json`,
  `scripts/verify-exclusives.mjs` PART 9.7) rather than an unexamined
  gap. See `docs/DATA-SOURCES.md`'s M18-3 section, item B.
- **RESOLVED 2026-09-15 (M18-2): Two Gigantamax rows no longer both
  render on Urshifu's base (Single Strike) page.** `/pokemon/892?game=sword`
  now lists only "Gigantamax Urshifu Single Strike Style";
  `?form=urshifu-rapid-strike` lists only "… Rapid Strike Style".
  Toxtricity's single two-slug row now also renders on its Low Key page
  (`?form=toxtricity-low-key`), not just Amped/base. Fixed exactly the way
  this bullet predicted: the same `baseForm` machinery M16b-A added for
  Mega Floette/Mega Meowstic, now also set on `urshifu-rapid-strike-gmax`
  (→ `"urshifu-rapid-strike"`) and `toxtricity-low-key-gmax` (→
  `"toxtricity-low-key"`), with `battleFormsForGame`'s old blanket
  `activeFormSlug === "base"` guard replaced by per-row `baseForm`
  matching. See `docs/DATA-SOURCES.md`'s Gigantamax section for citations
  and the regression-snapshot gate that pins exactly the 6
  (species, game, form) keys this changed.
- **All six M16b `english-fallback` label keys are closed.** `femaleForm`,
  `ownTempoForm`, `tenPercentForme`, `completeForme`, `coreForm` and
  `unbound` each carry `source: "english-fallback"` with its own
  live-verified absence proof; `completeForme` was the last one, corrected
  during the M16b-C rounds (revid 4628672's only attested string is
  `|pt_br=Zygarde Forma Completa`, species name baked in). No M16b label
  key answers a species-agnostic question with a species-specific
  citation any more — nothing is left open here for a data owner.
- **~15 `blueberry` dex-forms.json rows omit their species' `"base"`
  entry**, even though the `blueberry` pokédex's own species list carries
  the Kantonian/mainline form for all of them (Sandshrew, Sandslash,
  Vulpix, Ninetales, Diglett, Dugtrio, Geodude, Graveler, Golem, Slowpoke,
  Slowbro, Grimer, Muk, Slowking, Qwilfish) — an inconsistency with
  `isle-of-armor`'s rows for the same species, which correctly include
  `"base"`. Flagged as a data-owner follow-up by the M16b-C reviewer, not
  fixed at the data layer this milestone: the resolver's round-3/4 fix
  (plain pokédex-species-list membership as affirmative `"base"` evidence)
  already covers for the omission correctly, so this is a data-hygiene
  note rather than a live defect. See the reviewer-forced-corrections
  entry on R3-1 above for the full mechanism.
- **Tauros's Paldean breeds are version-exclusive, correctly modelled as
  such** — Blaze Breed never appears under Violet and Aqua Breed never
  under Scarlet (`VERSION_EXCLUSIVE_FORMS`), so no single Scarlet/Violet
  page shows all three breeds (Combat + one of Blaze/Aqua). Worth stating
  plainly so a future reviewer doesn't mistake it for a resolver bug.
- **Honedge/Doublade/Aegislash and Wishiwashi are correctly absent from
  Scarlet/Violet** in the project's curated post-DLC availability set
  (verified live against PokeAPI's `blueberry` pokédex, which lists
  neither species) — their battle-only forms (Aegislash Blade, Wishiwashi
  School) never appearing under SV is the curated roster working as
  intended, not a forms-layer gap.
- ~~**`SHOWDOWN_SHA` remains pinned ahead of five Z-A Mega ability values.**~~
  **RESOLVED (M18-5, 2026-09-15).** `scripts/seed-forms.mjs` now applies
  `scripts/fixtures/forms-ability-pins-2026-09-13.json`'s
  `correctedFromShowdown` as a final override pass
  (`applyAbilityPinsOverride`, called from `main()` right after gen9's
  per-gen ability derivation) — a `npm run seed:forms` re-run no longer
  silently regresses Absol/Garchomp/Lucario Mega-Z, Golisopod-Mega or
  Baxcalibur-Mega to their pre-correction values regardless of which
  upstream source (Showdown chain or PokeAPI-current) the rest of the
  seeder resolves them from. `scripts/lib/gen-config.mjs`'s `SHOWDOWN_SHA`
  is annotated with the 5 slugs, the fixture, and the override pass, but
  deliberately still NOT bumped (would re-derive every other generation's
  rollback data to chase 5 values already pinned independently — out of
  scope). `verify-forms.mjs` gained a new section (16): a structural check
  that the seeder still imports the fixture and calls the override
  function, plus a unit-drive of the exported function against a
  synthetic Showdown-wrong row set, mutation-tested (renaming the fixture
  filename in a scratch copy made both new checks FAIL as expected;
  restoring made them pass).

  **Folded into the same fix (coordinator amendment, same day):** the
  first reproducibility run also surfaced that `registry.json` did NOT
  come back byte-identical — `toxtricity-low-key-gmax` and
  `urshifu-rapid-strike-gmax` lost their committed `baseForm` field on a
  real re-seed, because `buildBattleForms`'s `BASE_FORM_OVERRIDES` map
  (which already derives `floette-mega`/`meowstic-female-mega` correctly)
  was never given entries for the two gigantamax rows. Rather than leave
  this as a second open gap, it is fixed in this same milestone:
  `seed-forms.mjs` gained a second, independent override pass,
  `applyBaseFormPins` (called from `main()` right after the registry is
  assembled), which applies BOTH cited baseForm fixtures
  (`scripts/fixtures/forms-baseform-2026-09-14.json`:
  floette-mega/meowstic-female-mega; `forms-baseform-2026-09-15.json`:
  the two gigantamax rows — the same two files `verify-forms.mjs` already
  merges into its `EXPECTED_BASE_FORM_ROWS` check) directly to the
  registry, making the fixtures the single source of truth for all 4
  `baseForm` rows instead of duplicating slug→value pairs in a second,
  hand-maintained map. Confirmed idempotent for the 2 rows
  `BASE_FORM_OVERRIDES` already derived (same value, re-applied is a
  no-op) and newly derives the 2 gigantamax rows. `verify-forms.mjs`
  gained a matching section (17): the same structural-check +
  unit-drive + mutation-test pattern as section 16, against
  `applyBaseFormPins`.

  **Reproducibility (both passes together), stated precisely:**
  `POKEAPI_CACHE_DIR` already held every entry this seeder needs, so
  `npm run seed:forms` was run for real (not `--dry-run`) twice. Both
  times, EVERY file the seeder writes — `registry.json` included — had
  bytes equal to the committed HEAD blob: `git hash-object --no-filters
  <path>` matched `git rev-parse HEAD:<path>` exactly for `registry.json`,
  all 7 `gen{3..9}.json` files, and both `overrides/legends-*.json`
  files, both runs (`--no-filters` matters here: with `core.autocrlf=true`
  on this Windows checkout, a plain `git hash-object` silently applies a
  CRLF clean filter before hashing, which can mask a real difference; the
  seeder's own `writeOut`/`writeFileSync` never rewrites line endings —
  it writes exactly the LF string it is given). Separately, `git status
  --short` did at times flag `registry.json` as modified even though its
  content hash matched HEAD — a stale git index stat entry (an artifact
  of `core.autocrlf=true` plus this working copy's own prior
  `git checkout --` calls), not a real content diff; it clears on the
  next `git checkout --`/index refresh. `git status --short -- src/data`
  is empty. See `docs/DATA-SOURCES.md`'s M18-5 section for the full
  before/after values and gate counts.

**Roadmap after this milestone:** M16b shipped in full (data layer at
`f394eea`, runtime/UI at `a60401d`, both committed) → **M17 — version
exclusives** (`complete_pokemon_exclusives.md`, untracked and user-owned
at the repo root, is the likely input) → **UI revamp**, scope not yet
planned beyond the note that the user's own installed design skills/tools
for that phase live outside this repo and are not part of any milestone
plan here.

### Session record — 2026-09-15 (M17, Version exclusives + Ruby/Sapphire split)

**Three commits**, all on `main`, all pushed, all production-verified:
`441c097` ("refactor(games): M17-A split Ruby and Sapphire into two games
(38 games)"), `6b7690e` ("feat(exclusives): M17-B version-exclusives data
layer, resolver and gate"), `6303fc3` ("feat(exclusives): M17-C version
exclusives go live per game"). Together they close every task in
`~/.claude/plans/pokedex-m17-version-exclusives.md` (G1–G9, D1–D7, C1–C9);
this record (M17-D) is the docs write-up that follows. `verify:all` grew
from 16 to **17 gates** (`verify:exclusives`, new this milestone), all
green online and offline for every stage; the live gate-count table for
the final state is in the status block at the top of this document.
Fable planned; Sonnet 5 implemented every stage; Opus 5 reviewed every
stage before it was reported done, per this project's standing model-roles
rule (superseding `AGENTS.md`'s own Sol/Luna/Terra naming, which was never
used).

#### What shipped, per stage

- **M17-0 (spike, read-only, parallel with M17-A).** Fetched the
  Bulbapedia "Version-exclusive Pokémon" page (revid 4628178) and all 16
  `Template:Vex*` pages plus `VexHeader`/`VexFooter`, derived each
  template's param→game mapping from the template source itself (catching
  the Vex1 trap: param 5, not 4, is international Blue — Vex1's column
  order R/G/B/Y does not match its own parameter order), parsed all 903
  core-series `{{Vex*}}` template calls into a draft dataset (887 rows),
  fetched the 12 then-known Serebii exclusives pages and PokeAPI encounter
  data for every parsed species/form, and diffed the draft against the
  user's `complete_pokemon_exclusives.md` (see "Diff against the user's
  file" below). Opus's spike review returned **SAFE TO BUILD ON** with 9
  corrections (C1–C9, see below) that changed the fold semantics, the
  Mega-availability baseline, the encounter-exception allowlist and the
  Serebii page count before M17-B was allowed to build on it — the same
  discipline M16b-0's spike review enforced.
- **M17-A (Ruby/Sapphire split, `441c097`, parallel with M17-0).** The
  combined `ruby-sapphire` `GameId` became `ruby` and `sapphire`, each
  keeping `versionGroupName: "ruby-sapphire"` (the TM file, sprite bucket
  and evolution version-group matching are all keyed by version group, not
  by the split `GameId`, and stayed untouched). `getGame()` gained a
  `LEGACY_GAME_ID_ALIASES` table resolving the old `?game=ruby-sapphire`
  URL to the `ruby` entry by object identity, pinned directly by
  `verify:dex-routing`. Every per-game data file with a `ruby-sapphire`
  `GameId` occurrence was re-keyed to both new ids:
  `form-availability-exceptions.json`'s fx-001 (Deoxys per-game defaults),
  16 `form-evolutions.json` rows' `games` arrays, `sprites.ts`'s
  `GAME_SPRITE_KEY` map, `tms.ts`'s totality map, and both `messages/en.json`
  and `messages/pt.json`'s `games.*` name keys. Gates updated to match:
  `verify-capabilities.mjs`'s `HARD_GAMES` set and Deoxys checks,
  `verify-dex-routing.mjs` (new alias-identity assertion),
  `verify-evolution.mjs` (Milotic Prism Scale case now checked for both
  games), `verify-form-availability.mjs` (R-M16b2 expected defaults),
  `verify-sprites.mjs` (game→key mirror). 16/16 gates (the pre-M17 count)
  green online and offline, lint/tsc/build clean. **Opus review: PASS
  after 3 rounds** — round 1 found a dangling HANDOFF cross-reference to a
  non-existent M17-A session record and a header that still said 37 games;
  round 2 found an overclaiming comment about the scope of the alias
  check; round 3 passed.
- **M17-B (data layer + resolver + gate, `6b7690e`, after A and the
  reviewed spike).** `src/data/species/version-exclusives.json`: 16
  families covering all 36 non-Legends games, **879 template-sourced rows**
  (838 species-level + 41 form-level) + **2 `adjudicated[]` rows** (Gulpin/
  Swalot, D4 — see below) + **24 `excluded[]` rows** (4 Mega → cross-checked
  against `mega-availability.json`, 4 cosmetic Shellos/Gastrodon East Sea,
  10 Totem, 6 Gigantamax) — all **903 core-series `{{Vex*}}` template
  calls** accounted for (C9's own closing check), every `template` string
  and all 71 `notes[]` bullets byte-verbatim against the frozen fixture.
  `src/lib/exclusives.ts` (G5's API: `exclusivityForGame`,
  `exclusivityMapForGame`, `familyForGame`) resolves `"exclusive"` /
  `"trade-only"` per game with the C1 species-level eligibility rule and
  the C2 species-default-form rule (see "Data model and fold rules"
  below) — it never consults `existsInGame` itself (the gate does) and
  never touches `VERSION_EXCLUSIVE_FORMS` or other `forms/registry.ts`
  mutable state, only a form row's `kind` for C1. `scripts/verify-exclusives.mjs`
  became the **17th** `verify:all` gate: shape checks, an independent
  from-scratch re-parse of the frozen Bulbapedia fixtures (own block-split
  and param-mapping derivation, never importing the seeder's), an online
  re-fetch with revid-drift detection, the PokeAPI encounter cross-check
  (C5's full exception allowlist), the mega-availability agreement check
  (C3), runtime pinned-case and mutation-smoke checks, and the Serebii
  independent re-parse (G8.5, C7). **Prerequisite fix (C3):**
  `mega-availability.json` incorrectly listed **both** `mewtwo-mega-x` and
  `mewtwo-mega-y` under `games.x` AND `games.y`
  (`exclusiveCounts: {x:4,y:4}`) — Bulbapedia's own table and this
  project's own previously-captured rowText (`{{sup/6|X}}`/`{{sup/6|Y}}`)
  both show them as one-sided; fixed to X-only/Y-only
  (`exclusiveCounts: {x:5,y:5}` — not the plan's placeholder `{x:6,y:6}`,
  which the corrected roster's own arithmetic doesn't support), with
  `seed-mega-availability.mjs` and `verify-form-availability.mjs`'s
  independent re-parser both taught the `{{sup/6|X}}`/`{{sup/6|Y}}`
  superscript-splits-the-row pattern. 17/17 gates green online (124 checks)
  and offline (97 checks), seeders/lint/tsc/build clean. **Opus review:
  PASS after 2 rounds, 14/14 mutations caught** — round 1 found a false
  claim that Serebii has no Gen III pages (generalized from `redblue`'s
  real 404 without checking `rubysapphire`/`fireredleafgreen`, which are
  both live), an invented "follow-up note" fabricated into
  `seed-mega-availability.mjs`'s docstring, five quotes retyped rather
  than copied and labelled verbatim anyway, and several gate holes
  (unlisted `encounterException` reasons, no omission-direction check on
  Serebii discrepancies, `excluded[]` templates never checked
  byte-verbatim, a crash path that silently lost the whole report); round
  2 passed with a mutation-tested gate.
- **M17-C (go live per game, `6303fc3`).** Detail pages gained an
  `ExclusivityBanner` directly under the existing dex-number/`notInGameDex`
  area: `detail.versionExclusive` for exclusive species ("cannot be
  obtained in {others} without trading"), `detail.tradeOnly` for trade-only
  species, with a context suffix for DLC packs
  (`detail.exclusiveContext.dlc`), White Forest
  (`.whiteForest`) and Emerald's post-National-Dex extras
  (`.emeraldNationalDex`). Form pages use the form's own display name; a
  species that splits by form in a family (Basculin's stripes) names its
  *default* form via the new, additive `scope: "species" | "form"` field
  on `Exclusivity` (an Opus review-round fix — see below) — composed with
  the same `baseFormLabel` ("Standard Form") key the form switcher itself
  already uses, never inventing a new label. Dex grids gained
  `dex.chipExclusive`/`dex.chipTradeOnly` chips on `PokemonCard` and an
  availability `<select>` on `DexGrid` (all / obtainable here / exclusive
  / trade-only), both composing with the existing search/type filters;
  the gen page computes each entry's exclusivity server-side, keyed off
  that entry's own *primary* form for the active game/dex (C2-correct for
  Basculin's Galar card), and hands `DexGrid`/`PokemonCard` a plain
  `Record<number, ExclusivityStatus>` — gated (`DexGrid.tsx`/
  `PokemonCard.tsx` import neither `@/lib/exclusives` nor the data file
  directly, the same bundle-size rule M16-C's `formInfo` hand-off set).
  Legends: Arceus and Legends: Z-A render no banner, no chips and no
  filter (`exclusivityMapForGame` is empty for both — no family). 12 new
  message keys shipped in both `en` and `pt`. **Also fixed, surfaced by
  the Indigo Disk rows:** Kyurem Black/White and Necrozma Dawn Wings/Dusk
  Mane were silently unreachable under Sword/Shield/Scarlet/Violet — the
  M17-B dataset's own `scarlet-violet` rows for these fusion formes
  contradicted `formsForGame`, which returned only `["base"]` for
  646/800 under all four games, because a cross-generation alternate form
  needs an `includeGames` row and none existed. Fixed with **8 new
  `form-availability-exceptions.json` rows, fx-053…fx-060** (Kyurem
  Black/White × {Sword+Shield, Scarlet+Violet}, Necrozma Dawn Wings/Dusk
  Mane × the same four games), cited to Bulbapedia's Kyurem and Necrozma
  pages plus the DNA Splicers/N-Solarizer/N-Lunarizer item pages, frozen
  in a 2026-09-15 fixture supplement
  (`form-availability-exceptions-2026-09-15.json`) — a real M16b
  availability gap the M17 dataset's own facts exposed, not an M17 defect
  itself. `verify:exclusives` gained a UI-contract section (G6, Part 9):
  message-catalog parity (identical `{placeholder}` sets in en/pt for
  every new key), that `DexGrid`/`PokemonCard` import neither
  `@/lib/exclusives` nor the data file, that the detail page renders an
  `<ExclusivityBanner>` fed the page's own `activeFormSlug` (not a
  literal), that the gen page computes exclusivity per-entry off each
  entry's primary form, and that both Legends games resolve an empty
  exclusivity map. `verify:form-availability` re-pinned its row count to
  59 (51 + the 8 new fx rows). 17/17 gates green online (176 checks) and
  offline (149 checks), lint/tsc/build clean. **Opus review: PASS after 2
  rounds** — round 1's "medium item 2" found the detail banner would read
  "Basculin cannot be obtained…" (species-wide phrasing) on Basculin's own
  "base" page even though the underlying status is the *default form's*
  status, not species-wide — not every split-species row disagreement is
  visible without it; fixed by adding the `scope` field and the
  `baseFormLabel` composition described above; round 2 passed.

#### Data model and fold rules (`src/lib/exclusives.ts`)

The dataset stores per-row (species- or form-level) facts only;
species-level status is derived at **runtime**, never precomputed —
`docs/DATA-SOURCES.md`'s "M17 — Version exclusives" section has the full
citation-level detail, summarized here:

- **C1 (eligibility) supersedes the plan's plain OR-fold.** A species is
  eligible for a species-level fold in a family only if it has ≥1
  `form: null` row **or** ≥1 form row whose registry `kind` is
  `"regional"` in that family; when eligible, ALL of its rows in that
  family are OR-folded. This exists because a plain OR-fold over
  Giratina's rows would badge it trade-only in Diamond/Pearl — its only
  D/P/Pt row is Origin Forme (`kind: "alternate"`), caught in Turnback
  Cave in Platinum, not absent from Diamond/Pearl at species level.
  Ineligible species (Giratina Origin, Kyurem Black/White, Necrozma's
  fusions, Deoxys Attack/Defense in FireRed/LeafGreen, Partner Pikachu/
  Eevee — alternate/partner-only, no `form: null` row) resolve `null` at
  species level and form-level-only otherwise.
- **C2 (species-default form).** When species-level is `null` and the
  species has both a `form: null` row and ≥1 form row in the family, the
  `form: null` row IS the species-default form's own row:
  `exclusivityForGame(id, game, "base")` returns that row's own status —
  Basculin's plain "base" page in Sword resolves exclusive, in Shield
  trade-only, independent of species-level Basculin being `null` in
  Sw/Sh once Blue-Striped Basculin's row is folded in.
- **`scope` (M17-C, additive).** `"form"` when the answer came from a
  single row (a real form slug, or — per C2 — the species-default "base"
  row of a species that has OTHER rows too); `"species"` when it came
  from the eligible-species OR-fold, OR when a `"base"` query resolved
  the species' *only* row in the family (trivially identical to the
  species-level fold, since there is nothing else for it to disagree
  with). Exists so a caller displaying a bare species name knows whether
  that name is actually accurate for the whole species.

#### Sources and cross-checks

Full citation trail in `docs/DATA-SOURCES.md`'s M17 section (revids,
fixture paths, per-family Serebii rulings). Summary: **Bulbapedia**
"Version-exclusive Pokémon" (revid 4628178) + 16 `Template:Vex*` pages,
individually revid-pinned, re-verified online during this milestone with
**zero drift**; **PokeAPI** `/pokemon/{id-or-form}/encounters` — the
dataset's own `rows[]` reference 375 distinct species ids and 26 distinct
form slugs, and the frozen fixture holds a superset of 413 keys (379
species-id keys + 34 form-slug keys, built species-first then extended
with every form slug this milestone's form-row resolution could produce)
so `--offline` fully covers the dataset with margin — confirming zero
encounter coverage for `brilliant-diamond`/`shining-pearl`/`scarlet`/
`violet` (skipped for this cross-check, not reported as false positives);
**Serebii** "Version Exclusives" pages, **14** total (12 in the first
pass + `rubysapphire`/`fireredleafgreen` added during the M17-B Opus
review round once found live) — only `red-blue-yellow` and
`gold-silver-crystal` genuinely have no Serebii page (`redblue`/
`goldsilver` `exclusives.shtml` are real 404s); **66 Serebii
discrepancies** ruled on across those 14 pages, each with Bulbapedia's
text quoted or cited (48 `serebii-extra`, 16 `serebii-omission`, 2
`no-serebii-page`); **38 `encounterException`** citations (11
`friend-safari`, 10 `fossil-trade`, 6 `dual-slot-mode`, 4 `eon-ticket`, 3
`swarm`, 2 `key-system`, 2 `form-conflated-encounter-data`) and **15
`encounterless`** citations (with a 4-species `NOT_BASE_STAGE_EXEMPT`
allowlist for evolved species with no wild encounter in any game —
Ampharos, Staraptor, Ninetales, Muk).

#### The reviewer-forced corrections

Every item is a genuine defect the plan, the spike, or an implementer's
first pass got wrong, found and fixed across the review rounds — recorded
the way M9–M16b's own sections are:

- **Spike corrections C1–C9 (Opus, M17-0 review)** — already folded into
  "What shipped" and "Data model" above: C1 (Giratina fold-eligibility
  rule), C2 (species-default-form rule), C3 (Mega-availability
  Mewtwonite X/Y fix), C4 (confirmed D3: `pikachu-starter`/
  `eevee-starter` DO exist as registry slugs, so Partner rows correctly
  stay form-level), C5 (the 46-discrepancy encounter-exception allowlist,
  fully classified — the spike's own classification was dead code), C6
  (Basculin's `550`/`10016` PokeAPI-encounter conflation — `shield`/
  `ultra-moon` entries on the base id genuinely belong to Blue-Striped),
  C7 (the full Serebii discrepancy-class rewrite), C8 (confirms "36
  family games post-split, 38 registered" over the plan's stale "35"),
  C9 (the 903-calls-accounted-for closing check).
- **M17-A round 1: dangling cross-reference + stale header.** The first
  M17-A pass left a HANDOFF cross-reference to a session record that
  didn't exist yet and a header block still reading "37 games" after the
  split had already landed in code. Fixed before round 2.
- **M17-A round 2: overclaiming alias comment.** A code comment claimed
  more about the alias check's coverage than the check itself verified.
  Fixed, then passed.
- **M17-B round 1: a false Serebii-coverage claim.** The first M17-B pass
  claimed no Gen I–III family has a Serebii page, generalizing from
  `redblue/exclusives.shtml`'s real 404 to Gold/Silver/Crystal and
  Ruby/Sapphire/Emerald and FireRed/LeafGreen too, without checking them
  individually — `rubysapphire` and `fireredleafgreen` are both live.
  Fixed by fetching and cross-checking both (added to the 14-page total
  above) and narrowing the "no Serebii page" claim to the two families
  that genuinely have none.
- **M17-B round 1: an invented follow-up note.** `seed-mega-availability.mjs`'s
  docstring gained a fabricated "follow-up note" that did not correspond
  to any real change. Removed.
- **M17-B round 1: five non-verbatim quotes.** Five quotes in the first
  pass were retyped rather than copied from the fixture, then labelled
  "verbatim" anyway — the exact M16b-0 failure mode recurring. Every
  quote was re-derived programmatically against the frozen fixture for
  the shipped version (see "Process incidents" below — this is also the
  incident that *didn't* recur at M17-C).
- **M17-B round 1: gate holes.** The `encounterException` allowlist wasn't
  exhaustively checked against a fixed vocabulary (an unlisted reason
  string could sneak through); Serebii discrepancies were checked for
  presence but not for *direction* (an omission recorded as an addition,
  or vice versa, would have passed); `excluded[]` rows' `template` strings
  were never checked byte-verbatim the way `rows[]`'s are; and one error
  path could throw before the report was printed, losing all accumulated
  PASS/FAIL output for that run. All four fixed and mutation-tested by
  round 2 (14/14 mutations caught).
- **M17-C round 1 (medium item 2): species-wide phrasing on a
  form-specific banner.** Basculin's own "base" detail page would have
  read "Basculin cannot be obtained in Pokémon Sword without trading…" —
  true of the *default form* only (Basculin is species-level `null` in
  Sw/Sh once both stripes are folded in), phrased as if it were true of
  the whole species. Fixed with the additive `scope` field and the
  `baseFormLabel`-composed name described above.
- **M17-C: the Indigo Disk availability gap.** Not a defect *of* M17 —
  covered under "What shipped" above — but worth restating here since it
  was M17's own data that surfaced a real, pre-existing M16b gap
  (Kyurem/Necrozma fusion formes unreachable under 4 curated games).

#### Process incidents

- **The byte-verbatim discipline held this time, on the second attempt.**
  M17-B's first pass repeated M16b-0's exact failure mode (quotes retyped
  and mislabelled verbatim) but was caught by the SAME review discipline
  that caught it at M16b — Opus's `content.includes(quote)` check against
  the live-pinned fixture, not a new safeguard. The fix this milestone was
  procedural, not tooling: every M17-B/C quote was re-derived
  programmatically from the fixture for the shipped version, and no
  further non-verbatim quote was found in either M17-B round 2 or any
  M17-C round.
- **An inert-looking regex trap, avoided.** The M16b-C precedent (a
  form-slug UI-contract check that passed vacuously because a second,
  unrelated string also matched the same regex) was explicitly checked
  for in M17-C's own UI-contract gate: the "detail page renders an
  `<ExclusivityBanner>`" check and the "banner receives the active form
  slug, not a literal" check are two separate assertions specifically so
  neither can pass by accident if the other is broken — confirmed by the
  M17-C reviewer's own mutation pass (removing the component or hardcoding
  its `formSlug` prop each independently fails the gate).
- **The fold trap (C1) was caught at the spike-review stage, not later.**
  Had the plan's plain OR-fold shipped as originally sketched, Giratina
  would have badged trade-only in Diamond/Pearl in production — a
  species-level fact wrong for every player who never touches Platinum's
  Turnback Cave. Caught by Opus's spike review before any code existed
  that depended on the wrong rule, the cheapest point in the pipeline to
  fix a fold-semantics defect.
- **No implementer mid-task halt this milestone**, unlike M16's four
  halts over Legends: Z-A sourcing concerns — consistent with M16b's own
  "no time limit, can be batched" framing continuing to hold.

#### Diff against the user's `complete_pokemon_exclusives.md`

Per the plan's own framing, the user's file is *input to diff against*,
never a source of truth — every discrepancy is reported below by class,
each with Bulbapedia's ruling (quoted byte-verbatim from the frozen
fixture `scripts/fixtures/bulba-pages-2026-09-15/version-exclusive-pok-mon.json`
where a bullet exists). The file was read but never staged, committed or
edited, per the plan's explicit instruction.

- **Class A — completeness (the dominant class, present in all 16
  families).** The dataset is a complete parse of every `{{Vex*}}` row on
  Bulbapedia's page; the user's file is a curated, partial list per pair
  (e.g. 11 species listed for Red/Blue vs. the dataset's 18; White's own
  section lists 20 vs. the dataset's 109 — the gap is almost entirely
  ordinary evolution-family and mid-generation species the user's file
  didn't set out to enumerate exhaustively). No error on either side —
  the dataset supersedes the file's coverage by design, not correction.
- **Class B — species the user's file lists that fail the "≥1 true, ≥1
  false" test and so have no row at all.** Gold's Ho-Oh and Silver's Lugia
  are the clearest case: Bulbapedia's Vex2 table has no Ho-Oh/Lugia row at
  all (obtainable via Crystal's post-game options on both legs), so
  neither is a version-exclusive fact under this project's own rule —
  confirmed, matching the plan's own expected finding "Gold/Silver
  Ho-Oh/Lugia are not exclusives".
- **Class C — evolution-of-the-real-exclusive misattribution**, the exact
  mistake Serebii's own pages independently make (see DATA-SOURCES' C7).
  The user's file lists `scizor` for FireRed and Diamond, and `slowking`
  for LeafGreen and Pearl — these are trade evolutions of the table's own
  Scyther/Slowpoke rows, not their own exclusivity facts. No row was
  added for them; the base species' own row already carries the true
  fact.
- **Class D — species-level names for form-level-only facts.** The user's
  file's Black 2/White 2 rows name `black-kyurem`/`white-kyurem` as if
  they were species-level facts. Kyurem is C1-ineligible in this family
  (its only rows are `kyurem-black`/`kyurem-white`, both `kind:
  "alternate"`, no `form: null` row) — species-level Kyurem is correctly
  `null`, while `kyurem-black`/`kyurem-white` each carry their own
  form-level exclusive status. The dataset models the real fact one level
  down from where the user's file named it.
- **Class E — wild-only prose bullets the user's file promoted to table
  facts (G2, not modeled as rows).** Black/White's Cottonee/Whimsicott
  (Black) vs. Petilil/Lilligant (White), and Volbeat (Black) vs. Illumise
  (White); Black 2/White 2's same six plus Heracross (Black 2)/Pinsir
  (White 2). Bulbapedia's own ruling, quoted verbatim from the fixture:
  *"Wild {{p|Cottonee}} and {{p|Whimsicott}} are exclusive to Pokémon
  Black, while wild {{p|Petilil}} and {{p|Lilligant}} are exclusive to
  Pokémon White. However, there is an [[in-game trade]] in [[Nacrene
  City]] where the player can trade whichever of Cottonee or Petilil they
  can encounter in the wild for the other, which can then be evolved into
  Whimsicott or Lilligant respectively."* — a wild-encounter fact with a
  documented in-game workaround, not a `{{VexN|...}}` table row; recorded
  verbatim in the family's own `notes[]`, per G2 policy.
- **Class F — Eon Ticket omissions the user's file shares with Serebii.**
  Ruby/Sapphire and Omega Ruby/Alpha Sapphire: the user's file omits
  Latios(Ruby)/Latias(Sapphire) and Latias(OR)/Latios(AS) entirely, the
  same omission Serebii's own pages independently make. Bulbapedia's
  table lists them, ruling: *"If the player obtains an [[event item]],
  the [[Eon Ticket]], they can encounter whichever of {{p|Latios}} and
  {{p|Latias}} they could not encounter"* (RSE's own bullet; ORAS's own
  Eon Ticket bullet is the direct analogue).
- **Class G — fossil-line rows the user's file lists for Ultra Sun/Ultra
  Moon that Bulbapedia's own USUM table omits.** The user's file lists
  Carracosta/Cranidos/Rampardos/Tirtouga under Ultra Sun; a direct check
  of the frozen `Vexusum` fixture confirms **zero** fossil-line
  `{{Vexusum|...}}` rows exist at all — fossil exclusivity was
  established earlier in the franchise (Diamond/Pearl, HeartGold/
  SoulSilver) and Bulbapedia doesn't re-list it per USUM. Not modeled,
  matching Bulbapedia's own table scope — the identical omission Serebii
  independently makes for USUM, but for 20 species, not 4.
- **Class H — Gulpin/Swalot (D4, adjudicated).** The user's file lists
  Gulpin/Swalot as Violet-exclusive outright, with no Scarlet path. The
  dataset's two `adjudicated[]` rows capture the fuller fact Bulbapedia's
  own bullet states: *"While {{p|Gulpin}} and {{p|Swalot}} are exclusive
  to Violet in the base game, Scarlet players can obtain them by trading
  with [[Jacq]] if they purchase The Hidden Treasure of Area Zero
  DLC."* — `trade-only`, not absent, in Scarlet; the user's file's basic
  claim (Violet-exclusive) is directionally right but incomplete.
- **Class I — Indigo Disk rows absent from the user's file entirely.** The
  user's file's Scarlet/Violet section (33 species) never covers the DLC.
  The dataset's **34** `context: "dlc:the-indigo-disk"` rows span **32
  species** (`src/data/species/version-exclusives.json`, filtered on that
  exact context string): the Alolan forms Sandshrew/Sandslash/Vulpix/
  Ninetales; the fossil line Cranidos/Rampardos/Shieldon/Bastiodon; a long
  list of past-game Legendaries — Raikou/Entei/Suicune, Lugia/Ho-Oh,
  Latias/Latios, Kyogre/Groudon, Cobalion/Terrakion/Virizion, Reshiram/
  Zekrom, Kyurem White/Black (form-level, 2 rows for 1 species), Solgaleo/
  Lunala, Necrozma Dusk Mane/Dawn Wings (form-level, 2 rows for 1
  species), Glastrier/Spectrier; and the four Indigo Disk-native Paradox
  Pokémon Gouging Fire/Raging Bolt/Iron Boulder/Iron Crown — of which the
  user's file captures **6**. Every one of these rows is additionally
  subject to Bulbapedia's own Indigo Disk bullet, quoted in the family's
  `notes[]`: *"Every [[Legendary Pokémon]] can be encountered in both
  versions, though being able to find the opposite-version ones requires
  doing [[Blueberry Quest]]s with other players."* **Walking Wake and Iron
  Leaves are not Indigo Disk rows** — both are plain `context: "base"`
  Scarlet/Violet exclusives (`in: {scarlet:true,violet:false}` and
  `{scarlet:false,violet:true}` respectively), covered under Class A/the
  base scarlet-violet table, not this DLC context; likewise Dialga/Palkia
  are `context: "base"` in the `scarlet-violet` family (their own
  `dlc:the-crown-tundra` row exists separately, under Sword/Shield).
- **Class J — third-version unobtainables: one confirmed match, one
  genuinely unresolved.** Yellow: the dataset flags Raichu unobtainable
  in Yellow (no Thunder Stone in Yellow) — the user's own Third-Version
  Unobtainables table doesn't list Raichu at all, confirming the plan's
  expected finding "Yellow lacks Raichu". Crystal and Emerald: **zero**
  diff (the user's file and the dataset agree exactly, 10/10 and 7/7).
  Platinum: the user's file additionally flags Gorebyss and Huntail as
  Platinum-unobtainable; the dataset does not. This is **not** resolved by
  a Clamperl trade-evolution mechanic — the dataset's own Diamond/Pearl/
  Platinum row is `{{Vex4|366|Clamperl|yes|yes|no}}`, i.e. Clamperl itself
  is NOT obtainable in Platinum either. Bulbapedia's `Vex4` table carries
  no Huntail/Gorebyss row at all, and no D/P/Pt prose bullet mentions
  Clamperl, Huntail or Gorebyss (the bullets that do exist for this
  evolution line are in the B/W, B2/W2 and X/Y sections, a different
  family entirely). So the user's Platinum claim stays a disclosed,
  **unresolved** discrepancy — the dataset does not badge Huntail/Gorebyss
  in Platinum, and if the only route to either species is evolving a
  Clamperl that is itself trade-only there, this app currently
  under-reports that fact rather than confirming or refuting the user's
  file. No Bulbapedia bullet or table cell was found either way during
  the spike or this milestone.

  **Resolved at M17c (2026-09-15).** The unresolved status above stood
  through M17-A/B/C/D; this pass re-examined Huntail's and Gorebyss's own
  Bulbapedia species pages (not just the Version-exclusive Pokémon table
  and its bullets, which is as far as M17 looked) and found the missing
  evidence: `Huntail (Pokémon)` (revid 4611003) and `Gorebyss (Pokémon)`
  (revid 4610940) each carry, back to back:

  ```
  {{Availability/Entry2|v=Diamond|v2=Pearl|area=[[Evolution|Evolve]] {{p|Clamperl}}}}
  {{Availability/Entry1/None|v=Platinum}}
  ```

  — obtainable by evolving Clamperl in Diamond/Pearl, explicitly
  unobtainable in Platinum. Clamperl's own page corroborates the family's
  D/P availability mechanism independently (its own D/P line is the
  Super Rod fishing entry, not an evolve-line). The user's file was
  right; the Vex4 table is simply incomplete for this evolutionary line.
  Modeled as two more `adjudicated[]` rows (`source:
  "bulbapedia-species-page"`, `in: {diamond:true,pearl:true,
  platinum:false}`) — see DATA-SOURCES.md's "Huntail/Gorebyss (Platinum)
  adjudication" section for the full citation chain and the Opus-review
  correction to the encounter-check reasoning. Per `exclusivityForGame`,
  this resolves to the trade-only banner for Huntail/Gorebyss under
  `?game=platinum` (naming Diamond and Pearl) and the exclusive banner
  under `?game=diamond`/`?game=pearl` (naming Platinum), confirmed with a
  local production build (see the M17c session record below); the
  orchestrator verifies the actual production deployment separately.

#### Residual gaps / M18 notes

- **G2 exclusions, restated as a single list for the next milestone.**
  Never modeled as dataset rows, always disclosed: wild-only bullets
  (Class E above and its Black 2/White 2 analogue, plus Gold/Silver's
  Ekans/Sandshrew Goldenrod Game Corner swap and Sword/Shield's Sawk/Throh
  Circhester trade); Gigantamax raid exclusives (6 rows — a Max Soup from
  either game's Expansion Pass removes the exclusivity, and Gigantamax
  itself is out of scope since M16); Totem-sized Pokémon (10 rows,
  cosmetic size only); in-game trade/Max Raid/Tera Raid/Dynamax
  Adventure/Jacq-trade/breeding workarounds (recorded as a cited
  `encounterException` on the affected row, never a change to the row's
  own fact).
- **LGPE Persian is trade-only per the table, despite the gift-Persian
  bullet.** Let's Go Pikachu/Eevee's own Persian row is Alolan-only
  (trade-only in Let's Go Pikachu); the franchise-wide "gift Persian"
  workaround some players know is a general mechanic bullet, not a
  version-exclusive-table fact, and is out of scope here (G2).
- **Every Indigo Disk row carries the Blueberry Quest caveat** (Class I
  above) — worth restating as its own bullet since it applies uniformly
  to all 32 rows in that context, not per-species.
- **Basculin's UI naming asymmetry (disclosed, not a bug).** The detail
  banner names the default form explicitly ("Basculin · Standard Form
  cannot be obtained…", via `scope`+`baseFormLabel`), but the page's own
  `<h1>` still reads the bare species name "Basculin" (unchanged M17-C
  behavior — the detail page has never composed a form label into its
  `<h1>` for any species) and the grid chip renders the bare "{game}
  only"/"Trade only" text with no form qualifier at all (`PokemonCard`'s
  `exclusivity` prop is a plain status literal, `scope` is discarded at
  the `buildExclusivity` hand-off in `gen/[genId]/page.tsx`). A player
  who has only seen the grid chip has no on-page signal that the fact is
  about Basculin's default form specifically, not the species as a
  whole; the detail page is the only surface that discloses this today.
- **`exclusivityMapForGame` is gate-only, not a UI shortcut.** It exists
  for `verify:exclusives`' own runtime checks; `DexGrid`/`PokemonCard`
  never call it — every dex-grid entry's status is computed by
  `gen/[genId]/page.tsx`'s own `buildExclusivity` helper via
  `exclusivityForGame(id, game, formSlug)` per entry, using that entry's
  *own* primary form slug (C2-correct per-entry), not the species-wide
  map.
- **The 8 newly `dlc`-tagged fusion slugs sit in `verify-form-availability`'s
  SKIP bucket.** `kyurem-black`/`kyurem-white`/`necrozma-dawn`/
  `necrozma-dusk` (all `dlc: "the-indigo-disk"`) join the pre-existing ~26
  `mega-dimension` slugs in the "DLC oracle: some dlc-tagged slugs have no
  dex-forms.json membership to check" skip — mega/primal/fusion rows are
  never dex members, so that particular cross-check has nothing to check
  them against; this is a skip, not a gap in the fx-053…fx-060 fix itself
  (which is checked a different way — see M17-C's UI-contract section).
- **PokeAPI has no encounter data at all for BDSP or Scarlet/Violet**, so
  those four games' families rely on Bulbapedia + Serebii only for the
  encounter-style cross-check; the gate and seeder both skip the
  PokeAPI-encounter check entirely for these four rather than reporting a
  wall of false positives.
- **Two untracked, unrelated files still assert the pre-split 37-game
  count** — `scripts/verify-preview-data.mjs` (a draft, not a `verify:all`
  gate) and `docs/UI-DRAFT.md` — both part of the concurrent UI-design
  study kept out of every M17 commit (see "Working-tree hygiene" below).
  Neither was touched by M17; both will need a 37→38 pass whenever the UI
  revamp phase picks them up.
- **The Gen VI Fairy retype fix shipped at M17b** (below) — the four rows
  that had sat uncommitted in the working tree through all of M17 (Mime
  Jr., Togekiss, Cottonee, Whimsicott) are now committed, with a
  completeness gate guarding against the same class of gap recurring.
- **`mega-availability.json`'s `corrections` provenance block is dropped
  by a re-seed.** `seed-mega-availability.mjs` reproduces the file
  byte-for-byte from its frozen fixture except for the `corrections` field
  recording the C3 incident, which the seeder has no schema for emitting
  itself — a future re-seed needs to re-add that field by hand or extend
  the seeder's schema.

#### Working-tree hygiene

Every M17 commit staged by explicit path (never `git add -A`, never
`git add -- src`). The concurrent, unrelated UI-design study
(`docs/UI-DRAFT.md`, `src/app/[locale]/design-preview/**`,
`src/components/design-preview/**`, `src/components/AppChrome.tsx`, the
edits to `src/app/[locale]/layout.tsx` and `src/app/globals.css`,
`scripts/verify-preview-data.mjs`) sat untouched in the working tree
throughout every M17 stage, this docs pass, and M17b; none of it was
read, staged, committed, or otherwise touched by any M17/M17b task. The
`type-changes.json` fix that also sat uncommitted through M17 was
committed at M17b (see below), by explicit path alongside its owned
files only.

#### Post-deployment record (2026-09-15)

M17-C (`6303fc3`) is on `main`, pushed; production
(<https://definitive-dex.vercel.app>) auto-deploys from `main`. Verified
with `curl` (server-rendered HTML, no browser session) across both
locales, capturing one `X-Vercel-Id` response header
(`gru1::gru1::w6h9j-1789458039508-d4b750b3c171`, region `gru1`, all probed
responses `HTTP/1.1 200`):

- `/en/pokemon/23?game=red` — banner reads *"Version exclusive: Ekans
  cannot be obtained in Pokémon Blue and Pokémon Yellow without
  trading."*
- `/en/pokemon/23?game=blue` — *"…cannot be obtained in Pokémon Blue
  without trading from Pokémon Red."*
- `/en/pokemon/23?game=yellow` — *"…cannot be obtained in Pokémon Yellow
  without trading from Pokémon Red."*
- `/pt/pokemon/23?game=red` — *"Exclusivo de versão: Ekans não pode ser
  obtido em Pokémon Blue e Pokémon Yellow sem troca."* (pt-BR banner
  renders correctly)
- `/en/pokemon/52?game=emerald` — *"Version exclusive: Meowth cannot be
  obtained in Pokémon Ruby and Pokémon Sapphire without trading."* plus
  the Emerald-National-Dex context suffix *"Available in Emerald after
  obtaining the National Pokédex."*
- `/en/pokemon/487?game=diamond` — **no banner** (Giratina is
  species-level `null` in Diamond/Pearl per C1 — correct, confirmed no
  banner markup present).
- `/en/pokemon/487?game=platinum&form=giratina-origin` — *"Version
  exclusive: Giratina · Origin Forme cannot be obtained in Pokémon
  Diamond and Pokémon Pearl without trading."*
- `/en/pokemon/550?game=sword` — *"Version exclusive: Basculin · Standard
  Form cannot be obtained in Pokémon Shield without trading."* (the
  `scope`/`baseFormLabel` fix rendering correctly in production)
- `/en/pokemon/646?game=scarlet&form=kyurem-white` — *"Version exclusive:
  Kyurem · White Kyurem cannot be obtained in Pokémon Violet without
  trading."* plus *"Available with The Indigo Disk."*
- `/en/pokemon/316?game=scarlet` — *"…cannot be obtained in Pokémon
  Scarlet without trading from Pokémon Violet."* (Gulpin, the D4
  adjudicated row)
- `/en/pokemon/23?game=legends-za` — **no banner** (no family for Legends
  games — correct).
- `/en/gen/1?game=red` — availability `<select aria-label="Availability">`
  present with all four options (`All availability`/`Obtainable here`/
  `Exclusive to this game`/`Trade only`).
- `/pt/gen/1?game=red` — the same select's pt-BR labels present
  (`Disponibilidade`/`Todas as disponibilidades`/`Disponível neste jogo`/
  `Exclusivo deste jogo`/`Só por troca`).
- `/en/gen/9?game=legends-za` — **no** `aria-label="Availability"` select
  and no chip text anywhere in the rendered HTML (grep count 0 for both).
- `/en/gen/3?game=ruby-sapphire` — HTTP 200, legacy alias resolves and
  renders (Ruby's grid).

No mismatch found between expected and rendered behavior on any of the 15
probes.

**Roadmap after this milestone:** M17 shipped in full (`441c097` →
`6b7690e` → `6303fc3`, all committed and pushed), M17b (Fairy retype
completeness fix, see below) also shipped, and M17c (Huntail/Gorebyss
Platinum adjudication, see below) also shipped → **UI revamp**, scope
not yet planned beyond the note that the user's own installed design
skills/tools for that phase live outside this repo and are not part of
this project's own milestone plan. One loose end still carries into that
phase (not M17/M17b/M17c's to fix, already disclosed above): the untracked
UI draft's stale 37-game assertions (`verify-preview-data.mjs`,
`docs/UI-DRAFT.md`).

### M17b — Gen VI Fairy retype completeness fix (2026-09-15)

Plan: `pokedex-m17b-fairy-retype-fix.md`. Fable planned, Sonnet 5
implemented, Opus 5 reviewed. Problem: `type-changes.json`'s curated
Pokémon list omitted four Gen VI Fairy retypes (Mime Jr. #439, Togekiss
#468, Cottonee #546, Whimsicott #547), so production rendered their
modern Fairy typing under Gens IV–V instead of their pre-Fairy types; an
uncommitted working-tree edit already carried the fix, but nothing
verified the list was *complete* — `verify-history.mjs`'s existing checks
only ever validated forward, from a curated row to PokeAPI, never the
reverse (PokeAPI → "is there a curated row for this").

Live audit (PokeAPI `/pokemon/{id}` for national ids 1..1025, `/move/{id}`
for the project's full 919-move catalog, UA `DefinitiveDex/M17b (contact:
s0ckzz@gmail.com)`) confirmed the four uncommitted rows exactly match
PokeAPI's `past_types` (id, `changedInGen`, `typesBefore` all agree) and
found **no other missing or mismatched rows** in either direction for
Pokémon or moves. The four rows were committed as-is (D1). One documented
exemption: Curse's `???`(unknown)→Ghost change at Gen V is real in
PokeAPI's `past_values`, but is **not** added as a `moves` row — it's
already baked directly into `src/data/moves/gen{2,3,4}.json` (`unknown`)
and `gen{5..9}.json` (`ghost`) by `seed-moves.mjs`, so a `type-changes.json`
row would double-apply the flip on top of already-correct data (this was
already documented in `docs/DATA-SOURCES.md`'s Gen V extensions note
before M17b; M17b's new gate verifies the claim directly against the
per-generation move files rather than trusting the comment).

`scripts/verify-history.mjs` gained a completeness section: online, it
sweeps every national id 1..`NATIONAL_MAX` and every catalog move id
(cached via `scripts/lib/cache.mjs`'s `pokemon-${id}`/`move-${id}` keys,
reusing entries other gates already wrote) and asserts, both directions,
that every PokeAPI `past_types`/`past_values` entry has a matching
curated row (or, for moves, a verified exemption) and every curated row
has a matching PokeAPI entry; offline, it prints `SKIPPED` lines with
counts. `history` grew from 81 to 87 checks online (2 completeness
summary lines + 1 exemption line, plus, after Opus review, an
exemption-usage guard and two multi-entry-per-species/move sanity checks
— 6 new lines total) and from 2 (2 skipped) to 2 (4 skipped) offline.
Docs updated:
`docs/DATA-SOURCES.md` (dated subsection), `README.md`'s `verify:history`
row, and this file.

Production-verified (`npm run build && npm run start`, local): Togekiss
under `?game=platinum` renders Normal/Flying, Cottonee under `?game=black`
renders Grass, Mime Jr. under `?game=diamond` renders Psychic, and
Togekiss under `?game=x` renders Fairy/Flying — confirming the resolver
flips exactly at Gen VI as documented.

### M17c — Huntail/Gorebyss unobtainable in Platinum (2026-09-15)

Plan: `pokedex-m17c-huntail-gorebyss-platinum.md`. Fable planned, Sonnet 5
implemented, Opus 5 reviewed. Problem: M17's own "Class J" ruling (above)
disclosed as **unresolved** that the user's `complete_pokemon_exclusives.md`
flagged Huntail (367) and Gorebyss (368) as Platinum-unobtainable while
the dataset did not — Bulbapedia's Version-exclusive Pokémon table (revid
4628178) carries only `{{Vex4|366|Clamperl|yes|yes|no}}` for this family
and never mentions either evolution, so M17-B's template-only seeder had
no row to produce for them.

This pass looked past the Vex table to each species's own Bulbapedia
page and found the missing evidence directly: `Huntail (Pokémon)` (revid
4611003) and `Gorebyss (Pokémon)` (revid 4610940) each carry, back to
back, a Diamond/Pearl "Evolve Clamperl" availability line immediately
followed by a Platinum "none" availability line. `Clamperl (Pokémon)`
(revid 4610733) corroborates independently: its own Diamond/Pearl line is
the Super Rod fishing entry, not an evolve line, alongside the same
Platinum "none" entry the dataset already carried for Clamperl (366,
unchanged). All three pages were fetched fresh via the MediaWiki API (UA
`DefinitiveDex/M17c (contact: s0ckzz@gmail.com)`; actual revids matched
the plan's expected 4610733/4611003/4610940 exactly) and frozen as
`scripts/fixtures/bulba-pages-2026-09-15/{clamperl,huntail,gorebyss}-pokemon.json`,
appended to `scripts/fixtures/bulba-fetch-report-2026-09-15.json`.

`scripts/seed-exclusives.mjs` gained two more `adjudicated[]` rows,
`source: "bulbapedia-species-page"` (a new source kind alongside Gulpin/
Swalot's `bulbapedia-bullet`, since the evidence is two wikitext lines
from each species's own page rather than one Vex-table bullet): each
carries a `sources[]` array of `{title, revid, quote}` (the byte-verbatim
evolve/Platinum-none pair) and a `corroboration` field quoting Clamperl's
own Super Rod line, plus a `note` restating the resolution. The seeder
re-ran deterministically (byte-identical across two runs); the 903
core-series template-call accounting is unchanged (adjudicated rows sit
outside it, 2 → 4 non-template rows total).

**Correction (Opus review round, M17c).** The first pass through this
milestone wrongly assumed Huntail/Gorebyss were wild-encounter-free
everywhere and added 367/368 to `scripts/lib/exclusives-annotations.mjs`'s
and `scripts/verify-exclusives.mjs`'s own (independently-defined, per the
M17 plan's D7) `NOT_BASE_STAGE_EXEMPT` sets to paper over the gap. That
was false: live `/pokemon/367/encounters` and `/pokemon/368/encounters`
show Huntail wild in Black, Black 2, X, Ultra Sun and Ultra Moon, and
Gorebyss wild in White, White 2, Y, Ultra Sun and Ultra Moon — ordinary
Gen V–VII fishing encounters outside the Diamond/Pearl/Platinum family,
not "evolve-only, zero encounters anywhere" as first written here. Both
keys were added to `scripts/fixtures/pokeapi-encounters-2026-09-15.json`
(413 → 415 keys, fetched live, UA `DefinitiveDex/M17c (contact:
s0ckzz@gmail.com)`) and the exemption was reverted in both files — with
real encounter data present, neither species has any encounter in
`diamond`/`pearl`/`platinum`, so the ordinary encounter cross-check
already confirms `in.platinum=false` without contradiction, and no
`encounterless` citation is needed for the `true` games either (PokeAPI
does record wild encounters for both, just not in Sinnoh). The gate also
gained a check the Opus review found missing: `DATA.adjudicated` was
being verified but its separate copy inside `families[].rows` (what the
runtime resolver actually reads) was not, so a corrupted quote there
would have passed silently — a new deep-equal check compares each of the
4 allowlisted family rows against its `adjudicated[]` twin, mutation-
tested by corrupting a family copy's quote and confirming a FAIL.

`verify-exclusives.mjs`'s non-template allowlist is now exactly four rows:
Gulpin (316)/Swalot (317) `bulbapedia-bullet`, Huntail (367)/Gorebyss
(368) `bulbapedia-species-page` — any other template-less row FAILs, and
a dedicated section re-verifies each new row's `sources[]`/`corroboration`
quotes byte-verbatim against the frozen species-page fixtures (online:
WARN if a live revid has moved). New pins: Huntail@platinum trade-only
(`obtainableIn: [diamond, pearl]`), Huntail@diamond exclusive
(`notObtainableIn: [platinum]`), the same pair for Gorebyss, and
Clamperl@platinum re-confirmed unchanged. `exclusives` grew from 176 to
211 checks online, 149 (2 skipped) to 181 (3 skipped) offline. 17/17
gates green online and offline; `npm run lint`, `npx tsc --noEmit`,
`npm run build` and `git diff --check` all green.

Locally verified with a production build (`npm run build && npm run
start`): `/en/pokemon/367?game=platinum` and `/en/pokemon/368?game=platinum`
both render the trade-only banner naming Pokémon Diamond and Pokémon
Pearl; `/en/pokemon/367?game=diamond` renders the exclusive banner naming
Pokémon Platinum; `/pt/pokemon/368?game=platinum` renders the Portuguese
trade-only string; `/en/pokemon/366?game=platinum` (Clamperl) is
unchanged, still trade-only. This is a local dev-server smoke check, not
a production-deployment check — the orchestrator verifies the actual
production deployment after this lands on `main`.

### Remaining work

- **M16 — Forms.** **Shipped** (data layer at `81f3ea0`, runtime/UI at
  `9fe6e5a`). Regional (Alolan/Galarian/Hisuian/Paldean), Partner (Let's Go
  Pikachu/Eevee) and the two non-regional dex-list alternate forms
  (Basculin White-Striped, Ursaluna Bloodmoon), plus Mega Evolution/
  Primal Reversion and Gigantamax as full per-game data switches, are
  live across all 38 games (37 at the time M16 itself shipped; the count
  moved to 38 at M17-A's Ruby/Sapphire split, after which every M16
  feature kept working unchanged for both new game ids).
- **M16b — Alternate and battle-only formes.** **Shipped in full** — data
  layer at `f394eea`, runtime/UI at `a60401d` — see the M16b session
  record above. Every alternate/battle-only forme with distinct data
  renders per game; the remaining, explicitly-disclosed gaps are
  cosmetic-by-decision exclusions (Arceus/Silvally/Genesect type formes,
  Eternamax, Gigantamax/G-Max moves), the Pumpkaboo/Gourgeist Z-A
  trade-evolution gap, and the small UI/i18n/data-hygiene items in
  "Residual gaps / M17 notes" above. (The Basculin Ultra Moon asymmetry
  named in earlier drafts of this bullet was closed at M18-1 — see the
  RESOLVED note in "Residual gaps / M17 notes" above.)
- **M17 — Version exclusives.** **Shipped in full** — `441c097` (Ruby/
  Sapphire split) → `6b7690e` (data layer, resolver, gate) → `6303fc3`
  (go live per game) — see the M17 session record above for the fold
  rules, sources, reviewer-forced corrections and the full diff against
  `complete_pokemon_exclusives.md`. Explicitly disclosed, not modeled:
  Gigantamax raid exclusives, Totem-sized Pokémon, wild-only prose-bullet
  exclusives, in-game trade/raid/breeding workarounds (all G2); Basculin's
  UI naming asymmetry between the detail banner and the grid chip.
- **M17b — Gen VI Fairy retype completeness fix.** **Shipped in full** —
  see the M17b session record above. The four missing rows (Mime Jr.,
  Togekiss, Cottonee, Whimsicott) are committed, and `verify-history.mjs`
  now has a two-way completeness gate against live PokeAPI so a species
  or move retype can't silently go missing from the curated list again.
- **M17c — Huntail/Gorebyss unobtainable in Platinum.** **Shipped in
  full** — see the M17c session record above. Resolves M17's own "Class
  J" unresolved discrepancy against `complete_pokemon_exclusives.md`; two
  more `adjudicated[]` rows (`source: "bulbapedia-species-page"`) and the
  gate's allowlist now covers all four non-template rows.
- **UI revamp**, after M17/M17b/M17c — **started and largely shipped.**
  This bullet was written when the phase had no plan; as of 2026-09-24 it
  has run from U1 through U10, all with sections above. What remains open
  from the phase is tracked in the UI "Remaining work" section further up
  this file (U3's deletions/renames and the two contrast items), not
  here. Note the user has
  design-related skills/tooling installed outside this repo for that
  phase; they are not part of this project's own milestone plan. One
  loose end carries in: the untracked UI draft's stale 37-game assertions
  (`scripts/verify-preview-data.mjs`, `docs/UI-DRAFT.md`) that will need a
  37→38 pass.
- **Battle-only forms (Castform, Cherrim Sunshine, Aegislash Blade, …)
  have per-game sprites in the buckets but the battle-only section is
  text-only** — `formSpriteForGame` resolves a real URL for every
  `battleOnly` registry row that has one (M18-4 added Cherrim Sunshine's
  own Gen IV/V bucket entries as a cited exception, see that milestone's
  note above), but `BattleFormsSection.tsx`'s battle-only block
  (`battleOnlyFormsForGame`'s `BattleOnlyFormEntry`) carries no sprite
  field at all and renders types/stats/abilities only, no `<img>` —
  rendering them is a UI-phase item, not started.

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
npm run verify:all     # 21 QA gates — run before every commit
npm run verify:offline # same gates, network-dependent checks skipped (see summary)
npm run build          # must stay green
```

Individual gates, in `scripts/verify-all.mjs`'s own order (21 as of
2026-09-24 — this list used to name only 14 and was stale):
`verify:history` `verify:dex` `verify:sprites` `verify:stats`
`verify:abilities` `verify:moves` `verify:learnsets`
`verify:learnset-index` `verify:descriptions` `verify:evolution`
`verify:tms` `verify:type-chart` `verify:capabilities`
`verify:dex-routing` `verify:dex-views` `verify:availability`
`verify:seeders` `verify:forms` `verify:form-availability`
`verify:exclusives` `verify:preview`.
Runtime smoke test, **not** one of the 21 gates and deliberately not in
`verify:all` (it needs a live server, and `verify-all.mjs` would hand it
`--offline` as its base URL):

```bash
npm run verify:hub-routes                                       # http://127.0.0.1:3000
npm run verify:hub-routes -- https://definitive-dex.vercel.app  # explicit base URL
```

Prefer the `--` form; the bare `npm run verify:hub-routes <url>` also
works on npm 11.11.0 but breaks for any argument starting with `-`.
`HUB_BASE_URL` works too. See "Runtime route smoke test" under
"Remaining work" above for the full reasoning and the production result.
Reseeders (only when refreshing upstream data): `seed:dex` `seed:gen`
`seed:moves` `seed:move-rosters` `seed:move-overrides`
`seed:species-availability` `seed:sprites` `seed:tms` `seed:type-chart`
`seed:form-species` (regional-form fixtures) `seed:za-moves` (Legends: Z-A
move/TM dataset, M15-B2) `seed:za-learnsets` (Legends: Z-A per-species
learnsets from Bulbapedia, M15-B3) `seed:learnset-index` (U5's inverse
move → Pokémon index) `seed:forms` `seed:dex-forms`
`seed:mega-availability` `seed:exclusives` `seed:descriptions`
`seed:za-move-descriptions`; plus `fetch:official-icons` (U6's type and
category icon assets), which is a fetch helper rather than a seeder.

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
header. Live at <https://definitive-dex.vercel.app>. Still accurate as of
2026-09-24: `/en` and `/pt` were fetched during this docs pass and both
answered HTTP 200 from `gru1` with `X-Nextjs-Prerender: 1`, serving
`fb51e68`'s Primedex Field Console homepage — see the **Post-deployment
record (2026-09-24)** near the top of this file for the full evidence and
its two caveats.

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
