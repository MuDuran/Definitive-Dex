# Primedex Hub and Unified Pokédex Plan

**Status:** Phases 0 and 5 implemented in part; see `docs/GAME-DEX-SOURCES.md` for verified boundaries and unresolved title evidence.
**Audience:** engineers and coding agents using ChatGPT or Claude.
**Scope:** navigation hub, all-species catalog and per-generation Pokémon detail, a unified move catalog, a generation-filtered type weakness chart, and accurate regional/national game dex views.

## Goal

Make Primedex easier to enter and browse without losing the current game-focused experience. The first page should offer four clear destinations: every Pokémon, games, moves, and a type weakness chart. Pokémon detail and move lists should support generation/game context, including egg moves; the weakness chart should let users select a generation. Game dex pages must label and show the right official catalog for each game, and make any broader compatibility view explicit.

Use Serebii only as an information-architecture reference for national indexing and generation/move navigation. Build an original visual design consistent with `docs/DESIGN.md`; do not reproduce Serebii’s layout or interaction styling.

## Current repository facts

- Dedicated localized routes own these pages: `src/app/[locale]/page.tsx` renders the current root `GameCatalog`; `src/app/[locale]/game/page.tsx` renders the selected-game hub (`GameHub`); `src/app/[locale]/pokedex/page.tsx` and `src/app/[locale]/moves/page.tsx` are game-context destinations. `src/app/[locale]/[...rest]/page.tsx` only calls `notFound()` for unmatched locale routes. Trace the dedicated routes and their query behavior before changing route ownership.
- `src/lib/dex.ts` registers regional `PokedexId` values and `DEX_DATA`, including `national` data in `src/data/dex/national.json`. `national` is data today, not a `PokedexId`.
- The current `/pokedex` page builds game-context entries and renders `src/components/design-preview/FieldGuide.tsx`. `src/components/DexGrid.tsx` renders a regional dex list for legacy generation views; treat it as reusable behavior, not as the current `/pokedex` implementation.
- `src/lib/games.ts` is the game/version-group registry. `src/lib/availability.ts` models generation caps, closed dex unions, curated Sword/Shield and Scarlet/Violet compatibility, and title-specific national-ID caps such as BDSP and Alola. Compatibility means membership in the supported species set; it does not itself mean officially listed in a National Pokédex or obtainable by capture.
- `src/lib/learnset-index.ts` is server-only and indexes level-up, machine, tutor, and egg learn methods by move and version group. `src/components/detail/MoveTable.tsx` renders a Pokémon’s learnsets. Preserve the server/client data boundary and avoid shipping the full inverse index to the browser.
- `src/lib/version-groups.ts`, `src/lib/games.ts`, `src/lib/game-pairs.ts`, `src/lib/history.ts`, and `src/lib/forms/` contain context and historical/form behavior that new catalog pages should reuse.
- The existing `/type-chart` route resolves game/dex context through `previewContext` and passes `game.gen` to `WeaknessGuide`; `WeaknessGuide` provides single/dual defensive type calculation and `TypeChart`. `src/lib/type-chart.ts` contains generation 1–9 chart data. Reuse this behavior for the hub destination while making generation selection explicit and standalone.
- Localized messages live in `messages/en.json` and `messages/pt.json`; links should use the existing localized routing utilities.

## Information architecture and route proposal

Treat these as canonical user-facing destinations, adapting route syntax to the existing dedicated localized routes and preserving `/game` as the selected-game hub:

| Destination | Proposed route | Behavior |
|---|---|---|
| Hub | `/` | Four prominent choices: All Pokémon, Games, Moves, Weakness Chart. |
| Games | `/games` | Move the current root `GameCatalog` experience to this route. |
| All Pokémon | `/pokedex` | One national-numbered, deduplicated catalog of all species in supported data, independent of game dex membership. Search, type filters, paging, and forms follow existing conventions. This replaces the current game-context FieldGuide page. |
| Pokémon detail | `/pokemon/[id]?gen=4` or `?game=platinum` | Show the species page in a chosen generation; game selection narrows to that game/version group. Make the active context visible. |
| Moves | `/moves?gen=4&method=egg` or `/moves?game=platinum&method=egg` | Unified move catalog; browse/search moves and filter learners/lists by generation or game and learn method, including egg. |
| Weakness Chart | `/type-chart?gen=9` | Standalone defensive type calculator and chart for the selected generation. Reuse the existing `WeaknessGuide` and `TypeChart` behavior; let users change generation with a visible, shareable filter. |
| Game hub | `/game` | Keep `/game` as the selected-game hub. |
| Game dex | `/pokedex?game=platinum&dex=extended-sinnoh` or `/pokedex?game=platinum&view=national` | Keep game context explicit. Platinum uses `extended-sinnoh`; `original-sinnoh` is treated as a stale/foreign dex query and explained. Use `view=national` only when the title contract supports an official National Dex; use `view=compatible` for a separately labeled compatibility list. |

When both generation and game are supplied, explicit game context governs the chart generation and game-specific facts, and the UI should state the selected game. A generation-only chart must use only that generation’s type rules and must not imply a particular game. For standalone chart URLs, accept generations 1–9; when `gen` is missing or invalid, use the latest supported chart generation (currently Gen 9) and canonicalize the URL to `?gen=9` using replace semantics. If a valid `game` is supplied, derive the chart generation from that title even if `gen` conflicts; explain or normalize the URL consistently. Validate all query values and fall back to documented defaults. A generation-only learnset must select a clearly labeled representative game/version group or require the user to choose one; never merge incompatible version-group learnsets into an unlabeled generation list. Preserve EN/PT locale prefixes and legacy links through compatible parsing. Keep `/type-chart?game=<id>&dex=<id>` contextual links working, and preserve legacy `/gen/[genId]/type-chart` redirects.

## Key product and data rules

1. **All Pokémon is a species catalog.** Deduplicate by national species ID. Regional appearance, forms, and in-game availability are separate properties, not reasons to omit species from the catalog. Keep form selection/detail rules explicit and do not silently treat forms as separate national species.
2. **Generation filter is historical context.** A generation selection controls historical stats, types, learnsets, and mechanics where supported. A game selection controls version-group learnsets and game-specific compatibility. Do not infer a game learnset from generation alone when game data is available.
3. **Name dex classes precisely.** Keep separate concepts for *Regional Pokédex entries*, *official National Pokédex entries*, and *game-compatible species*. Where needed, separately show *obtainable in this game* versus *transfer/trade/compatibility only*. Do not label a generation-wide cap or an availability union “National Dex.”
4. **Do not assume every game has an official National Dex.** Audit each title and paired version against primary/authoritative sources before enabling a National view. Serebii’s National Dex pages can guide the audit and point out historical availability changes, but record evidence per title and resolve conflicts through the repository source policy in `docs/DATA-SOURCES.md`.
5. **Regional data is per title and can have multiple regional dexes.** Do not collapse Kalos, Galar, Paldea, or other multi-dex games into a single regional list without naming the constituent dexes. Define whether combined views preserve regional numbers or show the national number as the primary index.
6. **Data provenance is part of the implementation.** Follow `docs/DATA-SOURCES.md` and its verification-gate requirement for curated datasets. PokeAPI documents Pokedex, Pokémon, Version Groups, and Move Learn Methods at https://pokeapi.co/docs/v2; use these API concepts for seeded facts, then cross-check/curate historical and game-specific claims under project policy.

## Work phases

### Phase 0 — Audit and data contract

- Trace `src/app/[locale]/page.tsx`, `game/page.tsx`, `pokedex/page.tsx`, `moves/page.tsx`, and the unmatched-route not-found page, plus `PreviewShell`/`previewContext`, game query parsing, `gameQuery`, current navigation, game hub/catalog, dex tabs, and moves pages. Confirm the real current behavior before changing route ownership. `/pokedex` currently builds game-context entries and renders `FieldGuide`; `DexGrid` serves legacy generation views.
- Build an inventory of all `GAMES` entries, their regional dex IDs, availability rules, version groups, and whether the retail game has an official National Pokédex.
- For each title, record source URLs, exact claim, date checked, and evidence for: regional dex membership; official National Dex support and membership/cap; post-game/expanded dex changes; species supported by the game; obtainable versus transfer-only status. Resolve paired versions only where the evidence shows shared data.
- Create a typed, title-level dex-view contract. Suggested concepts: `regional` (one or more named regional dexes), `national` (official in-game national list only), and `compatible` (supported in-game species). Keep obtainability status separate where source data supports it. Model absence of an official National Dex explicitly.
- Document unresolved evidence and assumptions rather than filling gaps with a generation cap. Establish primary source hierarchy and a repeatable verification script/gate for the curated catalog.

**Deliverable:** reviewed source matrix and data contract before UI depends on the new labels.

### Phase 1 — Hub and navigation

- Make `/` the hub with four destination cards: All Pokémon, Games, Moves, Weakness Chart. Use a distinct Primedex design based on `docs/DESIGN.md`, responsive layout, and EN/PT copy.
- Move the existing root `GameCatalog` experience to `/games`, retaining its game selection behavior.
- Keep `/game` as the selected-game hub with its existing behavior. Preserve existing game and dex deep links, including `/pokedex?game=...&dex=...`, and ensure game context is not lost when navigating among `/`, `/games`, `/game`, and game destinations.
- Add the Weakness Chart card and navigation entry, but defer enabling/releasing the card until Phase 2 makes the standalone chart route functional.
- Update global and contextual navigation to expose hub destinations without crowding the game-specific navigation.

### Phase 2 — Generation-filtered weakness chart

- Audit the existing `/type-chart` query parsing, `previewContext`, `WeaknessGuide`, `TypeChart`, and generation 1–9 data before changing route behavior.
- Make `/type-chart` the functional standalone chart route. Add an explicit generation filter initialized from and synchronized to `?gen=1..9`; missing or invalid `gen` defaults to the latest supported chart generation (currently Gen 9) and canonicalizes the URL to `?gen=9` using replace semantics. When a valid game is present, that game determines generation and remains visible as the active context; do not present a generation-only chart as game-specific.
- Decouple `PreviewShell` and `WeaknessGuide` from required game/dex context and `GameBadge` assumptions so standalone mode displays no implied selected game. Preserve existing contextual game/dex chart behavior and its game indication.
- Preserve the existing single-type and dual-type defensive calculations, type effectiveness display, localized labels, and contextual game/dex entry points. Reset incompatible selected types when changing generation and provide accessible behavior for the reset.
- Verify chart rules at historical boundaries (Dark/Steel introduced in Generation 2; Fairy introduced in Generation 6), plus current generations and invalid/missing query values.

### Phase 3 — Unified Pokémon catalog and detail context

- Add the national-ID ordered all-species catalog using the existing national dataset and species records. Add search/filter/pagination and empty/loading/error behavior consistent with current project patterns.
- Add `/pokemon/[id]` detail context that reuses current detail components/data logic where applicable. Provide generation and game/version-group selection with a clear active label and shareable query state.
- Generation selection should resolve historical stats and types and either require a version-group/game subchoice for learnsets or show one clearly labeled representative version group. Never merge incompatible version-group learnsets. Game selection should resolve that game’s version group, forms, capabilities, and compatibility. When an exact game is unavailable for a fact, label the fallback rather than implying exactness.
- Keep filtering state in the URL; support direct links and browser back/forward. Include localized labels and accessible controls.

### Phase 4 — Unified move catalog

- Add a move directory at `/moves`, searchable/filterable by name, type, and learn method where supported.
- Provide a context filter for generation or game; allow switching between them. Add learn-method filters including level-up, machine, tutor, and egg. Respect capability/data differences by game and generation.
- For generation-only learnset results, require a game/version-group subchoice or clearly label the single representative version group; never combine conflicting version-group learnsets without an explicit comparison presentation.
- Reuse `learnset-index.ts` or an equivalent server-side query path for “which Pokémon learn this move.” Keep large indexes out of client bundles. Reuse existing `MoveTable` semantics for per-Pokémon learnsets so method order, game gating, forms, and Gen I egg-method handling remain consistent.
- Ensure URL state includes context and method (for example `?game=platinum&method=egg`) and validates unsupported combinations.

### Phase 5 — Game dex views and correction

- Add explicit dex-view selection to game pages only for views supported by the Phase 0 evidence. Show Regional and National as separate choices only where a genuine official National Dex exists; offer Compatible as a separately labeled catalog where that is the useful supported list.
- For multi-region games, expose each regional dex or a clearly named combined regional view. Preserve the correct in-dex number and national number without conflating them.
- Compare seeded regional lists against registered games and their releases. Identify currently omitted species in each intended view; correct source data and update `src/lib/dex.ts`, `src/lib/games.ts`, `src/lib/availability.ts`, and seed/verification scripts only as the evidence requires.
- Clarify species states when data supports them: native/catchable, version exclusive, trade-required, transfer-compatible, unavailable. Do not infer catchability solely from `existsInGame`.
- Keep old links with `game` and `dex` query parameters working; define deterministic behavior when the requested view is unsupported by that title.

### Phase 6 — Integration and release readiness

- Review route ownership and redirects, game context restoration, localized navigation, query parsing, and server/client bundle boundaries across all destinations.
- Update `docs/DATA-SOURCES.md` with source matrix, decision rules, verification commands, and known evidence limits. Update handoff/design docs only where needed.
- Add meaningful acceptance coverage for route/query behavior and curated data invariants. Run the repository’s relevant validation scripts and report any existing unrelated failures separately.

## Source matrix template

Use one row per game title and one row per distinct dex/view claim. Do not mark a claim verified from a search snippet alone.

| Game ID / title | View type | Dex name / boundary | Entry count / rule | Obtainability meaning | Primary evidence URL + section | Cross-check URL + section | Checked on | Status / notes |
|---|---|---|---:|---|---|---|---|---|
| `platinum` | Regional | Sinnoh | To verify | Regional listing, not capture guarantee |  |  |  |  |
| `platinum` | National | Official post-game National Dex | To verify | Separate capture/transfer rules |  |  |  |  |
| `scarlet` | Compatible | Game-supported species after named update | To verify | Compatible does not imply obtainable |  |  |  |  |

Evidence should identify the actual game and release/update boundary, not just a generation-wide summary. Track remakes separately when their dex rules differ from originals.

## Acceptance criteria

- `/` presents all four choices, including Weakness Chart, and each is usable on desktop and mobile in both English and Portuguese.
- `/games` contains the existing root game catalog experience; `/game` remains the selected-game hub. Existing game/dex URLs continue to resolve with context intact.
- `/pokedex` without a game shows all supported species once in national-number order, independent of regional dex membership; with a game, it honors explicit `dex` or `view` query context. Opening a species permits generation and game context selection.
- A generation choice produces generation-appropriate data where maintained; a game choice produces version-group-specific move data. Current context remains visible and encoded in shareable URLs.
- `/moves` supports generation/game context and egg moves, and does not send the server-only inverse index to the browser.
- `/type-chart?gen=4` displays Generation IV defensive effectiveness and supports changing generations through a visible filter; generation-only chart URLs do not imply a game. Missing or invalid standalone `gen` resolves to Gen 9 and canonicalizes to `/type-chart?gen=9`. A valid game context governs chart generation and remains visible. Historical type availability is respected (including Dark/Steel from Generation 2 and Fairy from Generation 6 onward).
- Every game dex label matches the source matrix. Regional, official National, and compatible catalogs remain distinguishable; unsupported official National views are not fabricated from availability caps/unions.
- Every curated inclusion/exclusion or compatibility boundary has source evidence and an automated verification gate or a documented validation path consistent with `docs/DATA-SOURCES.md`.
- Existing game selection, Pokémon detail, move tables, forms, version exclusives, type history, and locale routing continue to function under their supported contexts.

## QA checklist

- Route matrix: `/`, `/games`, `/game`, `/pokedex`, `/pokedex?game=platinum&dex=extended-sinnoh`, `/pokedex?game=platinum&view=national`, representative `/pokemon/[id]` with generation and game, `/moves` with generation/game and each method, `/type-chart`, `/type-chart?gen=4`, `/type-chart?game=platinum&dex=extended-sinnoh`, conflicting valid `gen` and `game`, missing and invalid `gen` canonicalizing to `?gen=9`, and existing `/gen/[genId]/type-chart` redirects plus other game/dex URLs.
- Data matrix: one representative title from each generation; titles with no official National Dex; titles with post-game or expanded regional dexes; multi-dex titles; compatibility-curated games; BDSP-style national-ID caps; Legends titles with distinct move systems.
- Pokémon cases: species absent from a selected regional dex but present nationally; species outside a game’s compatibility set; returning species; alternate form with distinct game availability; historic type/stat/learnset change.
- Moves: egg, machine, tutor, and level-up methods; a game with no egg moves; paired version group; unsupported method/context; species/form filtering.
- Weakness chart: generations 1, 2, 5, 6, and 9; type introduction boundaries for Dark/Steel and Fairy; single and dual types; clearing a selected type when it is unavailable in the newly selected generation; missing/invalid generation; game context overriding a conflicting generation; URL refresh/back-forward behavior.
- UX: keyboard access, focus behavior, narrow viewport, empty search results, unknown ID, invalid query, locale switch, refresh/deep link, and browser history.
- Data checks: regional entry counts and IDs, national species uniqueness/order, official National view evidence, no unsupported species leakage, and no accidental client import of server-only index.

## Risks and decisions to resolve during Phase 0

- **“All available Pokémon” scope:** default interpretation is every species represented by the project’s current national dataset, independent of any one game. Decide whether future/unreleased or unsupported species require an explicit boundary.
- **Generation learnset meaning:** some generations have multiple version groups. Decide which generation-level aggregation to show and how to label moves absent from some games; never silently merge without disclosure.
- **National Dex terminology:** official in-game National Dex, national species numbering, and compatible species are different. Keep labels and filters aligned with those distinctions.
- **Availability provenance:** existing availability sets are not uniform evidence of capture, trade, transfer, or official dex listing. Avoid converting them into a stronger claim without source data.
- **Forms and regional numbering:** define whether forms are searchable as variants while preserving one species row, and how combined regional views present differing regional numbers.
- **Historical changes:** maintain per-generation stat/type/move history through existing project sources; new routes must not fall back silently to current data.

## Agent workflow

Keep planning, implementation, and review as distinct handoffs. Pass the user request, this plan, repository constraints, current diff, and validation evidence to the next stage. Do not substitute models if a named model is unavailable; report the blocker and wait for the user to choose a replacement.

| Stage | GPT workflow requested by user | Claude workflow requested by user | Output |
|---|---|---|---|
| Plan | Astra — Low Effort | Fable — Medium Effort | Inspect repository and refine sequencing, assumptions, route/data contract, and acceptance checks. No implementation edits during planning. |
| Implement | Luna — Medium Effort | Sonnet 5 — High Effort | Implement the approved scope in phases, follow `AGENTS.md` and current Next.js docs before code changes, and report changed files plus validation. |
| Review | Sol — Medium Effort | Opus 5 — High Effort | Independently review behavior, regressions, data evidence, tests, locale/accessibility, and repository constraints. Send actionable findings back to the implementation model and request a second review after fixes. |

The user’s requested GPT model labels are Astra, Luna, and Sol with the effort levels above. The repository `AGENTS.md` separately names mandatory Claude implementation workflow models (`claude-fable-5-1`, `claude-sonnet-5`, `claude-opus-5`) for repository file changes. Reconcile available model aliases with the user before starting implementation if these names cannot be selected exactly; do not silently substitute. This plan document itself does not implement the product changes.

## Reference links

- Serebii national index: https://www.serebii.net/pokemon/nationalpokedex.shtml
- Serebii Gen IV Pokémon detail: https://www.serebii.net/pokedex-dp/004.shtml
- Serebii Scarlet/Violet egg move example: https://www.serebii.net/pokedex-sv/charmander/egg.shtml
- Serebii note on National Pokédex availability across modern games: https://www.serebii.net/pokemonhome/nationalpokedex.shtml
- PokeAPI v2 resource documentation: https://pokeapi.co/docs/v2
- Project source and validation policy: `docs/DATA-SOURCES.md`
- Project visual design constraints: `docs/DESIGN.md`
