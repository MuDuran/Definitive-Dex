# Data Sources & Validation

How every piece of per-game data in this project is sourced and validated.

## Verification policy

Standing source hierarchy for this project, in order of authority:

1. **PokeAPI** (`https://pokeapi.co/api/v2/...`) — bulk/live source for
   dex lists, species info, moves, and current (latest-generation) stats
   and types. Fast and complete, but current-only for several fields
   (see "Why curated corrections exist" below) — not authoritative for
   per-generation history.
2. **Pokémon Showdown gen mods** (pinned SHA, see the base-stats row
   below) — historical, per-generation source used to seed base stats
   and Gen III abilities. Its dex-data files are per-generation
   snapshots, but its battle engine (not its data files) gates some
   fields like ability availability, which produces gaps documented
   below.
3. **pokemondb.net/pokedex/all** (`https://pokemondb.net/pokedex/all`)
   — a third, independent source, used as a **current-stats and
   current-types cross-check** alongside PokeAPI (see `scripts/lib/pokemondb.mjs`
   and `scripts/verify-stats.mjs`). Like PokeAPI, it only reflects
   current (latest-generation) values, not per-generation history — it
   corroborates PokeAPI's current data, it does not adjudicate
   historical disputes.
4. **Bulbapedia** (`https://bulbapedia.bulbagarden.net/wiki/Browse:Pok%C3%A9dex`
   and the per-Pokémon / per-move pages it links) — the **primary
   tiebreaker**. It is the only source with explicit per-generation
   history (infobox tooltips, "Prior to Generation…" species-page
   statements, dedicated "stat changes" / "modified moves" list
   pages). Whenever Showdown, PokeAPI, and/or pokemondb disagree on a
   per-generation fact, Bulbapedia decides — see "Adjudication rule"
   below.

   **Page titles moved (re-checked 2026-08-30).** Several citations in
   this doc and in `scripts/*-tms.mjs` name pages that now **404**:
   `List_of_TMs_and_HMs_(Generation_I|II|III)` and `List_of_HMs` no
   longer exist. The live equivalents are **`List_of_TMs`** (one section
   per generation; §Generation IV confirms TM01–TM92 are identical
   across DP/Platinum/HGSS) and **`HM`** §"HMs by generation" (per-region
   subsections — Gen III splits Hoenn/Kanto, which is where FRLG's 7-HM
   fact lives; Gen IV splits Sinnoh / "Johto and Kanto", giving HM05 =
   Defog in DP/Pt vs Whirlpool in HGSS). The adjudicated *facts* recorded
   below were re-confirmed against these pages and stand unchanged — only
   the URLs rotted. Prefer the MediaWiki API for transcription
   (`/w/api.php?action=parse&page=<Title>&prop=wikitext&format=json`,
   with `&prop=sections` first to find the section index): it returns
   the source tables rather than rendered HTML and is far more stable to
   parse. `Browse:Pokédex` and `pokemondb.net/pokedex/all` both still
   resolve (HTTP 200, verified same date).

**Rule:** every curated dataset in this project must have a
corresponding `npm run verify:*` gate, and that gate (or this doc) must
cite which of the sources above were cross-checked against it.

## Title-level game Pokédex views (Phase 0/5)

`docs/GAME-DEX-SOURCES.md` is the per-title evidence matrix and
`src/lib/dex-views.ts` is its executable contract. Every registered game
has explicit regional IDs/counts and a National status of `present`,
`absent`, or `unverified`. Only evidence-backed National modes are exposed:
Generation III–VI titles expose their official numbered National catalogs
(386/493/649/721); Platinum and Brilliant Diamond/Shining Pearl use exactly
1–493; Gold/Silver/Crystal use the separately labeled Old Pokédex order.
National membership means the numbered catalog, not catchability or
compatibility in an individual title. Generation I presents its single
Kanto list without a duplicate National tab. Unverified statuses remain
explicit.

Compatible is a separate view with an explicit release boundary. It means
the title's supported species roster and carries no capture/obtainability
claim. The source matrix records URL, page section, check date and release
boundary. Current supported corrections include Let's Go's 153-species
set and Sun/Moon 802 / Ultra Sun/Ultra Moon 807 ceilings. Sword/Shield and
Scarlet/Violet use their frozen unavailable-species snapshots through
Crown Tundra and The Indigo Disk respectively. No regional or compatibility
fact is used to infer catchability.

`npm run verify:dex-views` is the curated-data gate. It checks title
coverage of the manifest, regional row counts, exact contiguous National
ranges per enabled title, Gen II's legacy ordering,
named Platinum/BDSP regional membership, Unova #000, Let's Go and Alola
boundaries, and unsupported National mode decisions. The gate is part of
`verify:all` and `verify:offline`. Regional membership inputs originate
from PokeAPI's per-dex endpoints and are independently cross-checked in
`verify:dex`; official-mode presence and title boundaries are adjudicated
against the cited Bulbapedia sections under the source policy above. Each
range check validates catalog numbering only; it does not assert in-game
availability or acquisition.

## Sources

| Data | Source | Validation |
|---|---|---|
| Dex lists, names, sprites, current types, stats | PokeAPI `/pokemon/{id}` (seeded via `npm run seed:dex`) | seed script fails hard on any HTTP error; counts asserted (151/100/135) |
| **Gen VI dexes (M11-a)**: `src/data/dex/kalos-central.json` / `kalos-coastal.json` / `kalos-mountain.json` (X/Y) and `updated-hoenn.json` (Omega Ruby/Alpha Sapphire) | PokeAPI `/pokedex/{12,13,14,15}` (`npm run seed:dex`), cross-checked against pokemondb.net's per-game pages | `npm run verify:dex` (164 checks, up from 111 at the end of M10): kalos-central 153 entries (#1 chespin → #153 volcanion), kalos-coastal 153 (#1 drifloon → #153 moltres), kalos-mountain 151 (#1 diglett → #151 mewtwo), updated-hoenn 211 (#1 treecko → #211 deoxys); a returning-species proof per dex (Pikachu is Central Kalos #036; Kyogre/Groudon return in updated-hoenn at #207/#208); a "no species appears in two of the three Kalos dexes" check (Central/Coastal/Mountain are disjoint per-game regions, unlike the Sinnoh/Johto dexes where a species legitimately appears in more than one); national.json re-seeded to 721 entries (#721 volcanion), with the existing regional↔national consistency check extended automatically. Second-source cross-check: pokemondb.net renders all three Kalos dexes as three `<h2 id="dex-central-kalos\|coastal-kalos\|mountain-kalos">` sections on **one** page (`pokemondb.net/pokedex/game/x-y`, sections 1/2/3 of 153/153/151, confirmed live) via the sectioned `PDB_PAGES {url, section}` parser (`verify-dex.mjs`); updated-hoenn's page (`pokemondb.net/pokedex/game/omega-ruby-alpha-sapphire`) is a single-section page (0 `dex-*` markers, confirmed live), `section` omitted. Central Kalos is 153 in all three sources (PokeAPI, pokemondb, Bulbapedia "List of Pokémon by Central Kalos Pokédex number", whose table runs #001 Chespin → #153 Volcanion; trivia total 457 = 153+153+151). The four Gen VI dex files are seeded/verified now but not yet imported by `src/lib/dex.ts` (that's Task M11-d, the multi-dex tab strip); `scripts/verify-seeders.mjs`'s `EXPECTED_ORPHANS` allowlists all four in the interim. |
| Species info, flavor text (EN/PT), evolution chains | PokeAPI `/pokemon-species/{id}` (live) | — |
| Moves, learn sets per version group | PokeAPI `/pokemon/{id}` → `moves[].version_group_details` (live) | — |
| **Pokémon types per generation (I–III)** | Curated: `src/data/history/type-changes.json` | 24 rows — the original 20 cross-validated against Bulbapedia species pages (lead "Prior to Generation…" statements) + the `Category:Pokémon that have had their type changed` list, plus 4 added at M17b (Mime Jr., Togekiss, Cottonee, Whimsicott) from PokeAPI `past_types` and held by `verify:history`'s two-way completeness sweep; `npm run verify:history` asserts consistency with live API |
| **Move types per generation (I–III)** | Curated: same file (7 moves) | Cross-validated 7/7 against Bulbapedia "List of modified moves" §Type changes **and** PokeAPI `past_values` (6/6 spot-checked live) |
| **Type effectiveness chart per generation (I–VI)** | Curated: `src/data/type-chart/gen{1,2,3,4,5,6}.json` — sparse attacker→defender→multiplier maps (1× neutral omitted, every roster type present as an attacker key), seeded from PokeAPI `/type/{id}` `past_damage_relations` (`npm run seed:type-chart`) | `npm run verify:type-chart` (gate 10 of 14 in `verify:all`): structural/invariant checks (exact 15-type Gen 1 / 17-type Gen 2–5 / **18-type Gen 6** rosters, "fairy" absent through Gen V and present from Gen VI on, multiplier domain `{0, 0.5, 2}`, defenders always within the gen's roster, gen2 ≡ gen3 ≡ gen4 ≡ gen5 deep-equal, every move type in `src/data/moves/gen{N}.json` resolves in the roster except `"unknown"`/Curse through Gen IV) plus hard assertions transcribed from Bulbapedia "Type chart" / "Type" §Type chart / "Type/Type chart" (Generation I chart; Generations II–V chart; Generation VI-onward table), including the four documented Gen 1 quirks (Ghost→Psychic 0×, Bug→Poison 2×, Poison→Bug 2×, Ice→Fire 1×) and their Gen 2 corrections. **Generation V (added M10)**: gen5.json is asserted deep-equal to gen4.json, same "seeded independently, then proven identical" pattern as the gen3→gen4 comparison — no new type-chart mechanics between Gen IV and Gen V. **Generation VI (added M11 Task c)**: gen6.json is the first chart NOT deep-equal to its predecessor — Fairy debuts (18 types) and Steel loses its Dark/Ghost resistances. Verified by an independent re-seed diff (`seed-type-chart.mjs`'s own gen5-vs-gen6 comparison over the 17 pre-existing types) which found **exactly two** differing cells: dark→steel and ghost→steel both go from 0.5× to 1× — matching `verify-type-chart.mjs`'s `EXPECTED_CHART_DIFFS[6]` whitelist (checked via `assertChartDiffs`, which excludes any cell touching the brand-new Fairy type by construction) and matching docs/HANDOFF.md's M11 Gen VI plan note. **Found and fixed a pre-existing bug**: `EXPECTED_CHART_DIFFS[6]` (staged dormant since M11-0) had recorded this fact backwards as `{atk: "steel", def: "dark"}`/`{atk: "steel", def: "ghost"}` — not a real change at all, since steel's own attacking row never included dark or ghost in any generation; the actual cells are `(dark, steel)`/`(ghost, steel)` (Steel *as defender* resisting Dark/Ghost attacks less). The full Fairy attacking/defending row set (fairy→dragon/fighting/dark 2×, fairy→fire/poison/steel 0.5×; dragon→fairy 0×; fighting/bug/dark→fairy 0.5×; poison/steel→fairy 2×) is hard-asserted directly, transcribed from Bulbapedia and cross-checked against the independently-seeded gen6.json before transcription — 0 disagreements. |
| **TM/HM numbers per game** | Curated: `src/data/tms/{red-blue,yellow,gold-silver,crystal,ruby-sapphire,emerald,firered-leafgreen,diamond-pearl,platinum,heartgold-soulsilver,black-white,black-2-white-2,x-y,omega-ruby-alpha-sapphire,sun-moon,ultra-sun-ultra-moon,lets-go-pikachu-lets-go-eevee,sword-shield,brilliant-diamond-shining-pearl,scarlet-violet,legends-za}.json` (legends-arceus has no file at all — PLA has no TM/HM mechanic) — keyed by PokeAPI version group (paired games like red/blue share one file), seeded from PokeAPI `/machine` (paginated id enumeration + per-machine detail fetch, cached; `npm run seed:tms`) | `npm run verify:tms` (gate 9 of 14 in `verify:all`; **429 checks**, re-counted 2026-09-13 via `npm run verify:all`'s own gate summary — up from 390 at the M14 count, growing through the M15-A3 Scarlet/Violet and M15-B2 Legends: Z-A additions below): structural/cross-file/coverage checks (TM/HM counts and contiguity per file, `machine` label format, TM-then-HM sort order, no duplicate labels, move-existence against `src/data/moves/gen{N}.json`, cross-file identity for paired games and Gen III TM-only comparisons, `GAMES` registry ↔ data-file coverage) plus hard assertions transcribed from Bulbapedia's per-generation `List_of_TMs` pages. Each game has 50 TMs; HMs are 5 (Gen I), 7 (Gen II), 8 (Gen III) — **except firered-leafgreen, which has only 7**: HM08 Dive is Ruby/Sapphire/Emerald-only (no body of water deep enough in FR/LG to use it), curated out via an `EXCLUDES` entry in `seed-tms.mjs`; PokeAPI's raw `/machine` data reports a firered-leafgreen HM08 record anyway because Gen III's ROM item tables are shared across the whole generation — adjudicated against Bulbapedia (see the page-title note above). **Generation IV** (added M9c): diamond-pearl / platinum / heartgold-soulsilver, **92 TMs + 8 HMs each**. TM01-TM92 are identical across all three (`List_of_TMs` §Generation IV: "This list of TMs is consistent across all Generation 4 games"), and the HMs differ in exactly one slot -- **HM05 is Defog in DP/Platinum and Whirlpool in HGSS** (`HM` §HMs by generation splits Gen IV into "Sinnoh" and "Johto and Kanto" subsections). Unlike FRLG's phantom HM08 Dive, PokeAPI `/machine` reports Gen IV correctly per version group, so **no `EXCLUDES` entry was needed** -- the HM05 split is asserted, not curated. The `GAMES` ↔ data-file coverage check is now asymmetric: every registered game must still have a file (never relaxed), while a file for an unregistered version group is tolerated only via an explicit `PENDING_VERSION_GROUPS` allowlist, so the Gen IV files can land before their games are registered without blinding the gate to a genuine typo/orphan. Both directions mutation-tested. **Generation V** (added M10): black-white / black-2-white-2, **95 TMs + 6 HMs each, identical between the two version groups** (Bulbapedia `List_of_TMs` §Generation V; `HM` §HMs by generation shows no Unova split, unlike Gen IV's Sinnoh/Johto HM05 divergence). `PENDING_VERSION_GROUPS` is now empty — both Gen V version groups were registered as games in the same task their data files landed (the M10 flip), so no pending-allowlist window was needed this time. **Generation VI** (added M11 Task c): x-y **100 TMs + 5 HMs**, omega-ruby-alpha-sapphire **100 TMs + 7 HMs**. Per Bulbapedia `HM` §HMs by generation §Generation VI: "HMs were reduced to five in Kalos like in Generation I. The HMs are the same as Generation V, except HM06 was removed" (x-y: HM01 Cut–HM05 Waterfall); "HMs were increased to seven in Hoenn. Rock Smash and Dive regained their HM status" (omega-ruby-alpha-sapphire: HM01–HM05 as x-y, plus HM06 Rock Smash, HM07 Dive). Verified live against PokeAPI `/machine`: no phantom/missing records for either group, so no `EXCLUDES`/`SUPPLEMENTS` entry was needed. **TM01–TM100 is NOT byte-identical between x-y and omega-ruby-alpha-sapphire**, contradicting `List_of_TMs` §Generation VI's own intro blurb ("This list of TMs is consistent across all Generation 6 games") — the section's own TM94 table row carries per-game superscripts (`{{sup/6|XY}}`/`{{sup/6|ORAS}}`) showing **TM94 is Rock Smash in x-y and Secret Power in omega-ruby-alpha-sapphire**, confirmed live against PokeAPI's raw `/machine` data (exactly one TM slot differs; every other TM01–100 and HM01–05 slot matches byte-for-byte) — the same "imprecise blurb, precise per-cell footnote" shape as FireRed/LeafGreen's HM08 case in Gen III. Asserted directly (`verify-tms.mjs`'s dedicated TM94-split check), not curated away. `PENDING_VERSION_GROUPS` is empty again — both Gen VI version groups were registered as games in the M11-d flip, the same pattern M10's flip used. |
| **Base stats per generation (I–III)** | Curated: `src/data/gen/gen1.json`, `gen2.json`, `gen3.json`, seeded from Pokémon Showdown gen mods pinned to SHA `bb179fbf8449e3c31632bd56f671ffb4404fa6e7` | `npm run verify:stats` cross-checks all 386 gen-3 entries against PokeAPI `/pokemon/{id}` current stats: 345/386 agree exactly (two independent sources); the 41 that differ are asserted against a hardcoded, Bulbapedia-verified whitelist (Gen VI/VII stat changes); plus a hardcoded per-stat expectation table and gen1/gen2/gen3 hp/atk/def cross-consistency spot-checks. **Third-source pass** (`scripts/lib/pokemondb.mjs`, base-form stats from `pokemondb.net/pokedex/all`): the same 345 species are asserted to also match pokemondb's current stats (345/345 genuine three-source agreement); the 41 whitelisted species are asserted to have pokemondb match PokeAPI's *current* value (confirming pokemondb reflects modern stats and the seeded historical value is a deliberate difference, not a typo) — 41/41 confirmed |
| **Base stats, Gen IV/V (species 1–493)** | `gen4.json`/`gen5.json` reuse the same Showdown-derived stats as `gen3.json` for the shared 1–386 range, extended to 387–493 in M9c | `verify:stats`'s `gen4-gen5-stats` check asserts `gen4.json` and `gen5.json` are byte-identical across all 493 shared species (0 base-stat changes between Gen IV and Gen V) — confirmed passing at the M10 flip. **11 of the 156 genuinely new Gen V species (494–649)** have seeded stats that differ from PokeAPI's current values due to documented later-gen buffs, whitelisted in `verify-stats.mjs`'s `EXPECTED_DIFF_GEN5`/`EXPECTATIONS_GEN5` and individually adjudicated against Bulbapedia's per-species base-stat tables. Seven land at **Gen VI** (species pages' "Generation V" / "Generation VI onward" tables, corroborated by Bulbapedia's "Generation VI" article "Twenty-eight Pokémon" stat-increase list): Stoutland atk 100→110, Unfezant atk 105→115, Gigalith spd (Sp. Def) 70→80, Seismitoad atk 85→95, Leavanny spd (Sp. Def) 70→80, Scolipede atk 90→100, Krookodile def 70→80. Four land at **Gen VII** (species pages' "Generations V-VI" / "Generation VII onward" tables): Woobat hp 55→65, Crustle atk 95→105, Beartic atk 110→130, Cryogonal hp 70→80 **and** def 30→50 (two stats changed together). See `verify-stats.mjs`'s `EXPECTED_GEN5_GEN6_STAT_DIFFS` comment for the full citation. |
| **Base stats, Gen VI (species 1–721)** | `gen6.json`, seeded from Showdown's gen6-mod chain snapshot (M11 Task b) | `verify:stats`'s `gen5-gen6-stats` check (`assertStatDiffs(5, 6, ...)`) asserts gen5.json and gen6.json differ **iff** whitelisted — 29 species, an EXACT match with Bulbapedia's "Generation VI" article "Twenty-eight Pokémon [receive] a 10-point increase … Pikachu receives a 10-point increase each in two of its base stats" enumeration (28 + 1 = 29): Butterfree, Beedrill, Pidgeot, Pikachu (×2 stats), Raichu, Nidoqueen, Nidoking, Clefable, Wigglytuff, Vileplume, Poliwrath, Alakazam, Victreebel, Golem, Ampharos, Bellossom, Azumarill, Jumpluff, Beautifly, Exploud, Staraptor, Roserade, Stoutland, Unfezant, Gigalith, Seismitoad, Leavanny, Scolipede, Krookodile. A second whitelist (`EXPECTED_DIFF_GEN6`, full 1–721 range vs. PokeAPI CURRENT, 27 species) covers documented Gen VII+ changes: the same 21-species Gen VII "underused Pokémon" buff wave already whitelisted at gen3/gen4 (Arbok, Dugtrio, Farfetch'd, Dodrio, Electrode, Exeggutor, Noctowl, Ariados, Qwilfish, Magcargo, Corsola, Mantine, Swellow/Pelipper/Masquerain, Delcatty, Volbeat, Illumise, Lunatone, Solrock, Chimecho), the 4 Gen V species already whitelisted at gen5 (Woobat, Crustle, Beartic, Cryogonal), Cresselia's Gen IX def/spd nerf (already whitelisted at gen4), and Aegislash's Gen VIII def/spd nerf 150→140 (new — Aegislash debuts in Gen VI, so this is the first gen its own whitelist entry appears). |
| **Current types, all 386 base forms (I–III scope)** | PokeAPI `/pokemon/{id}` (cached) vs. pokemondb.net/pokedex/all base-form type cells | `npm run verify:stats` cross-checks PokeAPI's cached current types against pokemondb's parsed types for every base form (alternate formes like Deoxys resolved to their base row via `pickBaseForm()`): 386/386 agree, 0 disagreements. Reads PokeAPI data from the pre-populated `pokeapi-cache` rather than `src/data/dex/*.json` to stay decoupled from that dataset's in-flight per-game rework |
| **Gen-3 abilities (non-hidden)** | Curated: `src/data/gen/gen3.json` `abilities[]`, seeded from the same pinned Showdown SHA, then **filtered by ability debut generation** (PokeAPI `/ability/{name}` → `generation.name`; any ability slot that debuted after Gen III is dropped) | `npm run verify:abilities` cross-checks all 386 entries against PokeAPI `/pokemon/{id}` (current abilities, or `past_abilities` when a documented change applies at gen ≥ 3); a hard check independently re-asserts, from the same cached `/ability/{name}` lookups, that no seeded ability debuted after Gen III; named cases Clefairy (#35) and Clefable (#36) exactly `["cute-charm"]`, Gengar (#94) exactly `["levitate"]`, Blaziken (#257) exactly `["blaze"]`, Pelipper (#279) exactly `["keen-eye"]`; 99 species where PokeAPI's `past_abilities` has a documented gap (see below) are reported as WARN, not FAIL |
| **Hidden abilities (Gen V on)** | Curated: `src/data/gen/gen5.json`/`gen6.json` `abilities[]` gain real `isHidden: true` entries (the first generation where this flag is ever true — gens 1–4 assert it `false` everywhere as a hard gate); Dream World hidden-ability waves adjudicated in `src/data/history/ability-overrides.json` where PokeAPI/Showdown's current-gen view disagreed with what a Pokémon's hidden ability actually was **as of the seeded gen** (a species can gain/lose/change its hidden ability slot in a later generation — e.g. Clefable's Unaware, Chandelure's Shadow Tag→Infiltrator, both correct for the gen they're seeded at but not necessarily for the ability's later-gen assignment) | `npm run verify:abilities`'s hidden-ability checks (gen5.json/gen6.json); the badge itself (`AbilityList.tsx`) renders unconditionally off `isHidden`, so gens 1–4's all-`false` data renders no badge without any component-level gen check. **Gen VI (M11 Task b, resolved)**: Chandelure's hidden ability changes Shadow Tag → Infiltrator exactly at Gen VI (Bulbapedia, checked live 2026-09-01 at the gen5 milestone: "in Generation V, Chandelure's hidden ability was listed as Shadow Tag, but this was replaced with Infiltrator starting in Generation VI") — this fell out of Showdown's gen6-mod chain rollback automatically, confirmed by inspecting the seeded `gen6.json` directly; **no `ability-overrides.json` entry was needed** (the file remains empty). Named checks in `verify-abilities.mjs`: Chandelure (#609) gen5 hidden shadow-tag / gen6 hidden infiltrator, Clefairy (#35) gen6 `["cute-charm","magic-guard"]` + hidden friend-guard, Sylveon (#700, new Gen VI species) `["cute-charm"]` + hidden pixilate, Aegislash (#681, new Gen VI species) `["stance-change"]` only, no hidden slot. |
| **Per-game capability flags (`GameCapabilities`, e.g. `gameHasAbilities`) and the `Game.pokedexes[]` shape** | Structural, no external source — these are internal invariants of the `GAMES` registry (`src/lib/games.ts`), not seeded data | `npm run verify:capabilities` (gate 11 of 14 in `verify:all`, added in M8b): offline-only, brace-parses `GAMES` out of `games.ts` and cross-checks each game's capability flags against its actual data files (e.g. a game flagged `gameHasAbilities` must have non-empty abilities in its gen data); mutation-tested to confirm the gate actually fails when a flag/data pair is broken |
| **Evolution methods per game (Gens I–IX)** | PokeAPI `/evolution-chain/{id}` `evolution_details[]`, selected per stage via `filterChainForGen`'s `pickDetail`: exact version-group match → nearest gen ≤ the target → `is_default` → first entry. Ordinary transitions retain one primary method. Two named multi-detail exceptions preserve more than one method for the same species-level stage, in a deterministic order regardless of upstream order: Kubfu (#891) → Urshifu (#892), now **version-group-aware** rather than version-locked to one family — Sword/Shield (`the-isle-of-armor`) renders Tower of Darkness/Tower of Waters, and Scarlet/Violet (`scarlet-violet`) renders Scroll of Darkness/Scroll of Waters directly (the SV scroll details are now rendered, not excluded, as an earlier version of this rule had them); and Poltchageist (#1012) → Sinistcha (#1013), the second multi-detail case, rendering both the Unremarkable and Masterpiece Teacup methods. All primary and alternative methods pass through the same location overrides, region checks, and unknown-kind/location gates. | `npm run verify:evolution` (gate 8 of 14 in `verify:all`, **169 checks**): named regressions include Kubfu source/projection/order checks for both families, Sinistcha's two-teacup order, unchanged Rockruff per-game and no-game behavior with no alternatives, exact localized connector/tower labels, all historical cases, the 469-chain species #1–905 sweep, a Scarlet/Violet sweep (730 transitions) and a Legends: Z-A sweep (364 transitions), 0 unknown-kind offenders across all three sweeps (with the documented Phione #489 → Manaphy #490 unknown-method exception), 0 unmapped locations, and the existing structural consistency gates. |
| **National Pokédex fallback** | `src/data/dex/national.json`, seeded from PokeAPI `/pokedex/national` (id 1), sliced to entries with `entry_number <= NATIONAL_MAX`; `entry_number == species id` asserted for every row (unlike the six regional dexes, where entry number is a per-game position distinct from the national id) | `npm run verify:dex` (73 → 84 checks in M9d): national entry count, contiguity (`id == index+1`), named boundaries (#1 bulbasaur, #151 mew, #493 arceus), and a regional↔national cross-check asserting every regional dex's id/name/types agree with the national row for that same national id. Purpose: the detail-page fallback for species that exist in a game's generation but aren't part of any of that game's own regional dexes (Heatran, Regigigas, Cresselia, Phione, Darkrai, Shaymin, Arceus — see HANDOFF.md). PokeAPI pokedex ids (verified live 2026-09-01, extended 2026-09-08): kanto 2, original-johto 3, hoenn 4, original-sinnoh 5, extended-sinnoh 6, updated-johto 7, original-unova 8, updated-unova 9, kalos-central 12, kalos-coastal 13, kalos-mountain 14, updated-hoenn 15. |

## Why curated corrections exist

PokeAPI returns **current** types only. Its historical fields are not
trustworthy for this purpose:

- `past_types` (Pokémon): empty for Gyarados despite Mega/lineage data,
  and contains nonsense entries (Clefairy listed as "normal" in Gen V).
  **Do not use.**
- `past_values` (moves): reliable. Semantics: each entry marks the
  version group **where a value changed**, storing the **old** value.
  Used as a cross-check in `verify-history.mjs`.

PokeAPI's **base stats** and **abilities** are likewise **current-only**
(latest generation), not per-generation:

- `/pokemon/{id}.stats` reflects the Pokémon's stats as of the most
  recent generation. Several Gen I–III species (mostly non-fully-evolved
  or "unloved" final evolutions) were retroactively buffed in Gen VI,
  and a few more changed in Gen VII — see `verify-stats.mjs`'s
  `EXPECTED_DIFF` whitelist (41 species) for the full, Bulbapedia-verified
  list.
- `past_abilities` (Pokémon abilities): **partially reliable, with
  documented gaps**, found empirically while writing `verify-abilities.mjs`:
  1. An entry whose `abilities[].ability` is `null` does **not** mean
     "no ability" — it's PokeAPI's way of recording when a **hidden**
     ability slot was introduced (e.g. Bulbasaur's `generation-iv` entry
     with `ability: null, is_hidden: true` just means it had no hidden
     ability before Gen V). These must be filtered out, not treated as
     a real ability value.
  2. Entries only record the ability slot(s) that **changed** at a given
     generation cutoff — they do not repeat unchanged slots (verified on
     Shiftry #275: only slot 2's `early-bird`→`wind-rider` change is
     recorded; slot 1's `chlorophyll` is absent because it never
     changed). Resolving gen-3 abilities must therefore be done
     **per ability slot**, not by taking a past entry wholesale.
  3. A real gap: PokeAPI never records a species gaining a **brand-new**
     ability slot in a later generation (as opposed to an existing
     slot's value changing). This affects two distinct families of
     species, all resolved as **WARN**, not FAIL, in `verify-abilities.mjs`:
     - **89 species** where Pokémon Showdown's own dex chain (our seed
       source) also fails to strip the later-added ability — Showdown's
       battle engine gates abilities by introduction generation at
       *battle* time via each ability's own metadata, not by stripping
       them from the historical pokedex.ts snapshots our seeder walks.
       Example: Clefairy/Clefable (#35/#36) resolved with `magic-guard`
       (a Gen IV ability) still present in the "gen3" snapshot. Fixed by
       adding an **intro-gen filter** to `seed-gen-data.mjs`: after
       resolving each species' gen-3 ability set from the Showdown
       chain, any slot whose ability debuted (per PokeAPI
       `/ability/{name}` → `generation.name`) after Gen III is dropped.
       `verify-abilities.mjs`'s generalized WARN check independently
       re-derives the same debut-generation fact to classify these as
       an expected gap rather than hardcoding all 89 species.
     - **10 species** (Jigglypuff family, Koffing/Weezing, Wingull,
       Pelipper, Torkoal, Feebas, Milotic) where the *ability itself*
       predates Gen III (e.g. Drizzle, Drought, Oblivious, Competitive,
       Neutralizing Gas can't be filtered by debut generation the way
       Magic Guard can), but **this specific species** gained it as a
       new slot in a later generation. These 10 were individually
       checked against Bulbapedia (see the audited list below) and are
       tracked as `BULBAPEDIA_AUDITED_SLOT_ADDITIONS` in
       `verify-abilities.mjs` purely for citation/audit-trail purposes —
       the WARN classification itself doesn't need the map, just the
       "seeded is a strict ability subset of PokeAPI's current set"
       shape shared with the 89-species case above.

  Named case verified live: Gengar (#94) has a `past_abilities` entry
  for `generation-vi` recording `levitate` (non-hidden) — confirming the
  "valid through this generation, old value" semantics also documented
  above for `past_values`.

  Bulbapedia audit of the 10 species where the added ability itself
  predates Gen III (Abilities infobox row on each
  `https://bulbapedia.bulbagarden.net/wiki/<Name>_(Pok%C3%A9mon)` page):

  | # | Species | Gen III ability (seeded) | Added slot | Added in |
  |---|---|---|---|---|
  | 39/40/174 | Jigglypuff / Wigglytuff / Igglybuff | Cute Charm | Competitive | Gen VI |
  | 109/110 | Koffing / Weezing | Levitate | Neutralizing Gas | Gen VIII |
  | 278 | Wingull | Keen Eye | Hydration | Gen VI/VII |
  | 279 | Pelipper | Keen Eye | Drizzle | Gen VI |
  | 324 | Torkoal | White Smoke | Drought | Gen VII |
  | 349 | Feebas | Swift Swim | Oblivious | Gen VI |
  | 350 | Milotic | Marvel Scale | Competitive | Gen VI |

  All 10 were confirmed to have had **only** the seeded single ability
  in Gen III–V (or through Gen VI/VII where noted); no `GEN3_ABILITY_FIXES`
  curation was needed in `seed-gen-data.mjs` for any of them — Showdown's
  own chain already resolves their Gen III state correctly (they never
  had a second ability slot at all until the generation noted above).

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

## M17b — Gen VI Fairy retype completeness fix (2026-09-15)

Plan: `pokedex-m17b-fairy-retype-fix.md`. Four Gen VI Fairy retypes were
missing from `type-changes.json`'s `pokemon` list for an entire
milestone (M17): **Mime Jr.** (#439, psychic), **Togekiss** (#468,
normal/flying), **Cottonee** (#546, grass), **Whimsicott** (#547, grass)
— all changed to Fairy (or gained it) at Gen VI, same wave as the
Clefairy/Ralts/Mawile families already curated above. Production
rendered their *current* Fairy typing for Gens IV–V instead of the
correct pre-Fairy types until this fix landed.

**Why the gap existed**: `verify-history.mjs` only ever checked
*forward* — from a curated row to PokeAPI — never the reverse (does
every PokeAPI `past_types` entry have a matching curated row?). A
species could be missing from the curated list entirely and the gate
would stay green, because there was nothing to fail on. This is the
same class of gap as an allowlist that's never independently proven
complete (compare `verify-abilities.mjs`'s `BULBAPEDIA_AUDITED_SLOT_ADDITIONS`
enumeration approach).

**Live audit** (2026-09-15, PokeAPI `/pokemon/{id}` for national ids
1..1025 and `/move/{id}` for all 919 catalog moves, UA `DefinitiveDex/M17b
(contact: s0ckzz@gmail.com)`, cached via `scripts/lib/cache.mjs`):
confirmed the four rows exactly match PokeAPI's `past_types` (id,
`changedInGen`, `typesBefore` slot order all agree) and found **no other
missing or mismatched rows** in either direction, for either Pokémon or
moves. The four rows were added as-is (same shape/key order as the
existing 20).

**Curse exemption (moves)**: PokeAPI's `past_values` for `curse` records
a real type change (`unknown` → `ghost` at Gen V, `black-white`), but it
is **deliberately not** added as a `moves` row in `type-changes.json`.
As already documented above (Gen V extensions), Curse's per-generation
type is baked directly into `src/data/moves/gen{2,3,4}.json`
(`"unknown"`) and `gen{5,6,7,8,9}.json` (`"ghost"`) by
`scripts/seed-moves.mjs`'s own `past_values` resolution — `src/lib/moves.ts`
reads those files directly per generation and never consults
`history.ts`'s `moveTypeForGen`/`type-changes.json` for Curse at all.
Adding a row here would double-apply the flip on top of already-correct
per-generation data. `scripts/verify-history.mjs`'s new completeness
gate doesn't just assert this in a comment — it re-reads
`gen{2,3,4,5,6,7,8,9}.json` directly and asserts `curse.type` is
`"unknown"`/`"ghost"` as claimed before accepting the exemption.

**New completeness gate**: `scripts/verify-history.mjs` gained an online
completeness section — species 1..`NATIONAL_MAX` (1025) and the full
919-move catalog, both directions — with an `SKIPPED (offline)` fallback
that reports counts instead of failing closed. `history` grew from 81 to
87 checks online (2 completeness summary lines + 1 exemption line, plus,
after Opus review, an exemption-usage guard and two
multi-entry-per-species/move sanity checks — 6 new lines total) and from
2 (2 skipped) to 2 (4 skipped) offline.

## Adjudication rule

See "Verification policy" above for the full source hierarchy
(PokeAPI + Showdown + pokemondb, with Bulbapedia as tiebreaker).
When Showdown (our seed source) and PokeAPI disagree on a per-generation
fact, **Bulbapedia decides** — it's the only source with explicit
per-generation history. Concretely: run the relevant `verify:*` script,
manually check every disagreement against Bulbapedia, and record the
decision in this doc (either as a whitelist/expectation-table entry in
the verify script, or as a corrections-file entry, whichever the data
shape calls for). Never resolve a disagreement by trusting one source's
default behavior — every entry in `EXPECTED_DIFF`
(`verify-stats.mjs`) and `BULBAPEDIA_AUDITED_SLOT_ADDITIONS`
(`verify-abilities.mjs`) was individually checked this way.

## Adjudicated move-data disputes (Gens I–VI)

`scripts/seed-moves.mjs` seeds `src/data/moves/gen{1,2,3,4,5,6}.json`
from PokeAPI `past_values`; `scripts/verify-moves.mjs` cross-checks it
against Pokémon Showdown's gen mods. 34 genuine disagreements were
found across ~18 moves for Gens I–III, 4 more moves surfaced when
Gen IV was seeded in M9b, Gen V (M10) added no new *disagreements* but
extended two existing overrides' ranges, and Gen VI (M11 Task b) added
7 gens-range extensions plus 1 genuinely new dispute (Water Shuriken) —
all adjudicated against Bulbapedia
(`https://bulbapedia.bulbagarden.net/wiki/<Move_name>_(move)`,
infobox `basepp`/`accuracy`/`power` fields and their historical
tooltips). Fixes live in `src/data/history/move-overrides.json`
(applied as the final pass in the seeder); the few disputes settled in
favor of our *existing* data are whitelisted as `ADJUDICATED_SKIP` in
`verify-moves.mjs`.

Gen V extensions (M10 Task b, re-verified at the M10 flip):
- **`hidden-power` power → null extended to gens 2–5** (was 2–4): still
  IV-derived per Pokémon through Gen V, no single correct number (see the
  existing row below; the fix was widening its applicable-gens range, not
  a new dispute).
- **`curse` type → Ghost from gen 5 on**: this is *not* a hand-flip. Once
  gen5.json existed, PokeAPI's `past_values` entry for Curse (which marks
  the `black-white` version-group boundary with old value `"unknown"`)
  resolved correctly on its own — `verify-moves.mjs`'s `gen5 curse.type =
  ghost` check confirms it. The existing gens-2–4 row below (`"unknown"`)
  is unchanged.

Gen VI extensions and new dispute (M11 Task b, `docs/DATA-SOURCES.md`
re-verified 2026-09-08):
- **`rest`/`soft-boiled`/`milk-drink`/`slack-off`/`recover`/`roost` pp,
  `luster-purge` power → extended one gen further to include gen 6**: all
  seven overrides' Bulbapedia citations already read "prior to Generation
  IX" (a fact spanning the whole Gen I/II/III/IV-VIII window depending on
  debut gen) — extending `gens` to include 6 is the same fact, not a new
  dispute. **Important**: `hidden-power` power's null override does
  *NOT* extend to gen 6 — it becomes a real, fixed 60 starting Gen VI
  (`power={{tt|60|Varies in Generations II-V}}` — the tooltip terminates
  at V), so `verify-moves.mjs` hard-asserts `gen6 hidden-power.power ===
  60`, the opposite of a gens extension.
- **`charm`/`moonlight`/`sweet-kiss` type → Fairy from gen 6 on**: *not*
  a hand-flip, same "falls out of past_values automatically" pattern as
  Curse's Gen V ghost flip. Bulbapedia's "Generation VI" article names
  these three explicitly as the Normal→Fairy retypings (alongside the
  Clefairy/Jigglypuff-family species retypings, already curated in
  `history/type-changes.json` from Phase 1).
- **`knock-off` power 20 → 65 at gen 6**: the headline Gen VI move buff
  (`power={{tt|65|20 prior to Generation VI}}`). Falls out of
  `past_values` automatically, no override needed.
- **`water-shuriken` damageClass → Physical at gen 6 (NEW dispute)**:
  debuts Gen VI as Physical, changes to Special in Gen VII (Bulbapedia's
  "Move category" article trivia section names Water Shuriken and Bite as
  the only two moves ever to change category outside of Generation IV and
  Pokémon Legends: Arceus). PokeAPI's move payload has no `past_values`
  entry for `damage_class` (confirmed empirically — see
  `seed-moves.mjs`'s `resolveDamageClassForGen` comment), so the CURRENT
  (post-Gen-VII) value of Special leaked backward into gen6; Showdown's
  gen6 mod independently agrees (category: Physical). Fixed via a new
  `move-overrides.json` entry, `gens: [6]`.
- Audited every new Gen VI move (ids 560–621) for a PokeAPI sentinel
  power of 0 or 1 (the same "misleading base-power placeholder" class as
  Hidden Power/Me First/Punishment above) — none found; no new null
  overrides needed for this milestone.

| Move | Field | Decision | Winning source | Bulbapedia citation |
|---|---|---|---|---|
| rest | pp | 10 (gens 1-4) | Bulbapedia | `basepp={{tt\|5\|10 prior to Generation IX}}` — PokeAPI has no past_values entry, so its Gen 9 value of 5 leaked backward |
| soft-boiled | pp | 10 (gens 1-4) | Bulbapedia | same Gen 9 PP-nerf pattern as Rest |
| milk-drink | pp | 10 (gens 2-4) | Bulbapedia | same Gen 9 PP-nerf pattern as Rest |
| slack-off | pp | 10 (gens 3-4) | Bulbapedia | same Gen 9 PP-nerf pattern as Rest |
| struggle | pp | 10 (gen 1 only) | Bulbapedia | `basepp={{tt\|1\|10 in Generation I}}` — already 1 in Gens II-III |
| struggle | accuracy | 100 (gens 1-3) | Bulbapedia | `accuracy={{tt\|—\|100% in Generations I-III}}` |
| mimic | accuracy | 100 (gens 1-2) | Bulbapedia | `accuracy={{tt\|—\|100 in Generations I-II}}`; already null (—) in gen 3 |
| bide | accuracy | 100 (gens 2-3) | Bulbapedia | `accuracy={{tt\|—\|100 in Generation II-III}}`; gen 1 already correct (null) |
| mind-reader | accuracy | 100 (gens 2-3) | Bulbapedia | `accuracy={{tt\|—\|100 in Generations II-III}}` |
| mind-reader | pp | 5 (gens 2-4) | Bulbapedia + Showdown | `basepp=5`, no historical tooltip — PokeAPI's 40 came from a spurious `black-white` past_values entry |
| nightmare | accuracy | null (gens 2-3) | Bulbapedia + Showdown | `accuracy={{tt\|100\|— in Generations II and III}}` — was always-hit in Gens II-III, not 100 |
| foresight | accuracy | 100 (gens 2-3) | Bulbapedia | `accuracy={{tt\|—\|100% in Generations II-III}}` |
| lock-on | accuracy | 100 (gens 2-3) | Bulbapedia | `accuracy={{tt\|—\|100 in Generations II-III}}` |
| pain-split | accuracy | 100 (gen 2 only) | Bulbapedia | `accuracy={{tt\|—\|100 in Generation II}}`; already null (—) in gen 3 |
| odor-sleuth | accuracy | 100 (gen 3) | Bulbapedia | `accuracy={{tt\|—\|100% in Generation III}}` |
| memento | accuracy | null (gen 3) | Bulbapedia + Showdown | `accuracy={{tt\|100\|— in Generation III}}` — was always-hit in gen 3, not 100 |
| luster-purge | power | 70 (gens 3-4) | Bulbapedia + Showdown | `power={{tt\|95\|70 prior to Generation IX}}`; sibling Mist Ball already seeded correctly via its own past_values entry |
| hidden-power | power | null (gens 2-4) | Bulbapedia (design decision) | `power={{tt\|60\|Varies in Generations II-V}}` — power was IV-derived (31-70) per Pokémon, no single correct number; we store null rather than PokeAPI's misleading `1` sentinel or Showdown's hardcoded `70` engine default (whitelisted in `verify-moves.mjs`) |
| nature-power | accuracy | null (gen 3, unchanged) | Bulbapedia (keeps ours) | infobox `accuracy=—` with no tooltip — it calls another move and has no accuracy stat of its own; Showdown's mod value of 95 is unexplained (whitelisted) |
| curse | type | "unknown" (gens 2-4, unchanged) | Bulbapedia (keeps ours) | **Corrected in M9b:** this row previously said "typeless pre-Gen-4". It is **pre-Gen-5**. Bulbapedia's prose (not its infobox, which shows an untooltipped `type=Ghost`) reads "Prior to Generation V, it was a ??? move, and the only move of that type", and PokeAPI's `past_values` records the change at `black-white` storing old value `unknown` — so Curse is still typeless in Gen IV. We store `"unknown"`, Showdown's data file stores `"???"` — same fact, different label, whitelisted as a non-dispute. **Lesson:** an infobox field with no `{{tt}}` tooltip does NOT mean "unchanged in every generation"; check the prose too. **Note for the UI**: the TypeBadge/type-color map needs an `"unknown"` entry to render Curse correctly for Gens I-III; this is a `src/components`/`src/lib` change out of scope for this data task and is flagged here for the orchestrator. |
| bide | type | "normal" (gen 1, unchanged) | Bulbapedia (keeps ours) | Bide is Normal-type in every generation (no type tooltip); Showdown's gen1 mod's `"???"` is an internal no-STAB engine quirk, not a real historical type (whitelisted) |
| recover | pp | 10 (gen 4) | Bulbapedia | `basepp={{tt\|5\|20 in Generations I-III; 10 in Generations IV-VIII}}` — PokeAPI's only `past_values` entry is `@diamond-pearl: 20` and it never records the Gen IX nerf, so gen 4 would otherwise resolve to the current 5. Gens 1-3 were already correct at 20 |
| roost | pp | 10 (gen 4) | Bulbapedia | `basepp={{tt\|5\|10 prior to Generation IX}}` — same Gen IX backfill as Rest; PokeAPI has no `past_values` entry at all. Roost debuts in Gen IV |
| me-first | power | null (gen 4) | Bulbapedia | `power=—`, no tooltip — Me First copies the target's move at 1.5×, so it has never had a fixed power; PokeAPI's `0` is a sentinel, not a value |
| punishment | power | null (gen 4) | Bulbapedia | `power=—`, no tooltip — power scales with the target's stat boosts; PokeAPI's `60` is a sentinel, not a value |

## Notable source discrepancies found

- PokeAPI `past_types` is broken (see above).
- During validation, several wrong National Dex ids were caught by the
  name-assertion in `verify-history.mjs` (e.g. #172 is Pichu, not Togepi).
  Lesson: always resolve species by name, then pin the id.
- PokeAPI `past_abilities` is only partially reliable — see the gaps
  documented above (hidden-slot-introduction `null` markers, per-slot-only
  records, and unrecorded new-slot additions). Cross-checked via
  `verify-abilities.mjs`.
- Pokémon Showdown's dex data does not itself strip abilities by
  introduction generation — its battle engine gates them at battle time
  instead. 89 gen-3 species (e.g. Clefairy/Clefable with Magic Guard, a
  Gen IV ability) needed an explicit intro-gen filter added to
  `seed-gen-data.mjs`, sourced from PokeAPI `/ability/{name}` →
  `generation.name`. Caught via the browser (Clefairy's live page
  showing Magic Guard for Gen III) — the existing `verify:abilities`
  gate could not catch it because PokeAPI's `past_abilities` shares the
  exact same "doesn't record slot additions" blind spot (see above).
- 41 Gen-3 species have base stats that differ from PokeAPI's current
  stats due to genuine Gen VI/VII buffs (not seed errors) — see
  `verify-stats.mjs`'s `EXPECTED_DIFF`.
- PokeAPI `/machine` reports a firered-leafgreen record for HM08 (Dive)
  even though FireRed/LeafGreen never distributes it (no body of water
  deep enough to use it) — Gen III's underlying ROM item-data tables are
  shared across the whole generation, so the raw API can't distinguish
  "exists in the shared tables" from "actually obtainable in this game".
  Adjudicated against Bulbapedia `List_of_TMs` §Generation III
  and excluded via a curated `EXCLUDES` entry in `scripts/seed-tms.mjs`.
- PokeAPI `/evolution-chain/{id}`'s `evolution_details` for Manaphy (490)
  is a genuinely empty array — there is no in-game evolution mechanism
  between Phione and Manaphy (Manaphy's egg plus an egg move produces
  Phione; that isn't an evolution). It's a documented carve-out in
  `verify-evolution.mjs`'s unknown-kind gate (`UNKNOWN_KIND_EXCEPTIONS`),
  not a silent skip. Separately, `evolution_details[]` holds **one entry
  per version group**, not one entry per species transition — `[0]` is
  never "the" evolution method; `filterChainForGen`'s `pickDetail` must
  select per the active game's version group (exact match → nearest gen
  → `is_default` → first).
- PokeAPI `past_damage_relations` proved accurate for the per-generation
  type-effectiveness charts: the reconstructed Gen 1/2/3 charts matched
  Bulbapedia's "Type chart" pages on every hard-assertion spot check
  (including the four Gen 1 quirks), so `scripts/seed-type-chart.mjs`'s
  `OVERRIDES` escape hatch stayed empty — no curated corrections were
  needed.

## Maintenance

- Re-run `npm run verify:history` after editing the corrections file.
- Re-run `npm run verify:stats` / `npm run verify:abilities` after
  re-seeding `src/data/gen/*.json` or bumping the pinned Showdown SHA;
  extend `EXPECTED_DIFF` / `GEN3_ABILITY_FIXES`
  (`seed-gen-data.mjs`) / `BULBAPEDIA_AUDITED_SLOT_ADDITIONS`
  (`verify-abilities.mjs`) only after manually confirming the new entry
  against Bulbapedia. If the intro-gen ability filter in
  `seed-gen-data.mjs` ever leaves a species with zero abilities, the
  seeder fails loudly and lists them — that means the ability that
  should remain predates Gen III itself (so the generic filter can't
  save it) and needs a `GEN3_ABILITY_FIXES` entry.
- Adding a generation: extend the corrections file + re-validate, and
  add its TM/HM data files with cited sources.
- Re-run `npm run verify:tms` after `npm run seed:tms` (re-seeding
  `src/data/tms/*.json`); the FRLG HM08 exclusion lives in
  `seed-tms.mjs`'s `EXCLUDES`.
- Re-run `npm run verify:type-chart` after `npm run seed:type-chart`
  (re-seeding `src/data/type-chart/*.json`).
- All seeders and verifiers share one on-disk HTTP cache
  (`scripts/lib/cache.mjs`), overridable via the `POKEAPI_CACHE_DIR` env
  var; there is no longer a per-script hardcoded cache path.
- `npm run verify:all` is `scripts/verify-all.mjs` — a single ordered
  runner over every `verify:*` gate (replacing the old duplicated `&&`
  chains in `package.json`), with `--offline` forwarded to every gate and
  a PASS/FAIL/SKIP summary table.

## Sprite transparency (Gens I–VI)

`scripts/seed-sprites.mjs` seeds `src/data/sprites/{key}.json` from
PokeAPI `/pokemon/{id}` (per-key coverage: red-blue/yellow 151,
gold/silver/crystal 251, ruby-sapphire/emerald 386, firered-leafgreen
153 sparse, default 386; see the NOTE comment in that file for why
firered-leafgreen is sparse). Verified empirically: for the five Gen
I/II keys (red-blue, yellow, gold, silver, crystal), PokeAPI's
`front_default` is an opaque palette PNG (no `tRNS` chunk -> solid
white background), while the same response's `front_transparent` field
is the identical artwork with a real transparent background (Crystal
additionally exposes `front_shiny_transparent`). The seeder therefore
prefers `front_transparent` for those five keys, falling back to
`front_default` per species only if a given species has no
`front_transparent` entry (0 fallbacks needed as of the last seed run).
Gen III keys (ruby-sapphire, emerald, firered-leafgreen) and
`default.json` are deliberately left on `front_default` unchanged: Gen
III's `front_default` is already RGBA and transparent as-is, and has no
`front_transparent` key at all. `npm run verify:sprites` asserts this
at the PNG byte level (IHDR color type + `tRNS`-chunk presence) across
a sample spanning all 8 sprite keys, and separately asserts every Gen
I/II URL contains `/transparent/` except any documented per-species
fallback exceptions.

**Generation IV (added M9c).** Three new keys — `diamond-pearl`,
`platinum`, `heartgold-soulsilver` — each covering 1–493, plus
`default.json` widened to 493. Like Gen III, none of them expose a
`front_transparent` field at all, so all three seed from
`front_default`. They are all genuinely transparent, but **not by the
same encoding**, which was determined empirically from the PNG bytes
rather than assumed from the Gen III precedent:

- `diamond-pearl`, `heartgold-soulsilver`: IHDR colour type **6**
  (true RGBA), no `tRNS` chunk — the Gen III mechanism.
- `platinum`: IHDR colour type **3** (palette) **with** a `tRNS`
  chunk — the same mechanism Gen I/II's `front_transparent` variant
  uses, but applied to `front_default` directly.

`verify-sprites.mjs` pins this per key via an `EXPECTED_COLOR_TYPE`
table rather than a generic "is it transparent" predicate, so a
silent upstream re-encoding is caught instead of shrugged off.

**Generation V (added M10).** One new key, `black-white`, covering the
Gen V species range (`GEN_MAX_SPECIES[5]` = 649, seeded ahead of the flip
in M10 Task a; `default.json`/`NATIONAL_MAX`'s own 1..649 coverage is
tracked separately — see the note below); Black 2/White 2 map to the same key (no separate B2W2 sprite
set exists upstream, same "paired games share one key" pattern as
diamond/pearl sharing `diamond-pearl`). `black-white`'s PNGs are IHDR
colour type **3** (palette) **with** a `tRNS` chunk — the same mechanism
as Platinum's, added to `EXPECTED_COLOR_TYPE` alongside it. `GAME_SPRITE_KEY`
(both the one in `src/lib/sprites.ts` and its deliberate duplicate in
`verify-sprites.mjs`) map all four Gen V games — black, white, black-2,
white-2 — to `black-white`; `GENERATION_KEYS` gained a fifth, single-element
group (`["black-white"]`) with no same-generation siblings to fall back
through yet.

**Generation VI (added M11 Task c).** Two new keys, `x-y` and
`omegaruby-alphasapphire`, each covering the full 1–721 national range
(`GEN_MAX_SPECIES[6]` = 721; `default.json` widened to match). This is
the **first generation where the sprite key does not equal its version
group name** — PokeAPI's `sprites.versions["generation-vi"]` object
exposes keys `"x-y"` and `"omegaruby-alphasapphire"` (the latter
unhyphenated, unlike the `"omega-ruby-alpha-sapphire"` version-group/
GameId convention used everywhere else in this project), verified live
against `/pokemon/25`. Both are used verbatim as the internal
`SpriteKey` names too, since the URL path segment
`generation-vi/omegaruby-alphasapphire` is what `verify-sprites.mjs`
pins directly — a future game→sprite-key translation layer
(`src/lib/sprites.ts`'s `GAME_SPRITE_KEY`, wired at the M11-d flip) is
the natural place to bridge the two naming conventions, not this
seeder/verifier. Both keys' PNGs are static (not animated GIF) and
genuinely transparent for all 721 species (verified empirically, 0
opaque), but **unlike every earlier generation's key, colour type is
NOT uniform per key** — `x-y` is colour type 3 (palette+`tRNS`) for all
but 3 species (Gastly #92, Hoopa #720, Volcanion #721, which are colour
type 6/RGBA), and `omegaruby-alphasapphire` is close to an even mix
(212 colour-type-3 / 509 colour-type-6 species, no discoverable
pattern). `verify-sprites.mjs` therefore checks these two keys against
an `ALLOWED_COLOR_TYPES` set (`{3, 6}`) rather than pinning a single
`EXPECTED_COLOR_TYPE` value the way every prior generation's keys were
pinned — the generic transparency predicate (`tRNS` present, or the
colour type already carries alpha) still holds regardless of which
encoding a given species happens to use. **A latent seeder bug was
found and fixed while widening `TOTAL` to 721**: PokeAPI's
`generation-v`/`black-white` sprite data unexpectedly also resolves
(non-null `front_default`) for national ids past 649 (e.g. id 650,
Chespin, a Gen VI species that never appeared in Black/White — verified
live against `/pokemon/650.sprites.versions["generation-v"]["black-white"]`),
so `seed-sprites.mjs` now explicitly gates each key's population loop
on that key's own `maxId` rather than relying on `TOTAL`/the loop
bound, which had previously been coincidentally sufficient only because
no earlier `TOTAL` bump had ever exposed this. `GAME_SPRITE_KEY` (both
`src/lib/sprites.ts` and its `verify-sprites.mjs` duplicate) is
deliberately **not** touched for `x-y`/`omegaruby-alphasapphire` — no
game maps to either key yet (that's Task M11-d, when x-y/omega-ruby-
alpha-sapphire are registered in `games.ts`).

### A note on `NATIONAL_MAX` (M9c, M10)

`NATIONAL_MAX` in `scripts/lib/gen-config.mjs` means **the project's
national-id ceiling** — 386 through Phase 1, 493 from M9c. It does
**not** mean "the range this particular dataset covers", and
conflating the two has now broken things twice. Ruby/Sapphire and
Emerald sprite sets legitimately stop at 386 no matter how high the
ceiling goes; so do `gen3.json`'s stats and the Gen I–III dex
cross-validation in `seed-gen-data.mjs`. Any bound that means "this
dataset's own range" must read `GEN_MAX_SPECIES[n]` directly. The
sharpest case: `seed-gen-data.mjs` computed its Gen IV id list as
`GEN_MAX_SPECIES[4] - NATIONAL_MAX`, which silently became an **empty
array** the moment the ceiling reached 493 — and no gate covers the
seeders, so nothing would have reported it.

## Generation VII sources and adjudications (M12)

Seeded from the same PokeAPI/Showdown pipeline as Gens IV–VI, with
Bulbapedia as the adjudicator. Sources opened for the curated facts:

- **`HM`** — "Starting in Generation VII, there are no longer any HMs."
  Field moves are Poké Ride in Sun/Moon and Ultra Sun/Ultra Moon, and
  Secret Techniques in Let's Go. This is why **all six** Gen VII games
  declare `hasHms: false`, not just Let's Go — the M12 plan sketch had
  only flagged LGPE, and `verify-capabilities`' TM-file cross-check
  caught the omission.
- **`List_of_TMs` §Generation VII** — 100 TMs for Sun/Moon and for Ultra
  Sun/Ultra Moon (byte-identical rosters), 60 for Let's Go with its own
  independent numbering, and no HM rows for any of them. All 160 rows
  were transcribed and diffed against the seeded JSON: 0 mismatches.
- **`Category:Pokémon whose base stats changed in Generation VII`** — 26
  members, enumerated from the category rather than read off the
  gen6→gen7 diff. Alakazam is correctly *excluded*: its own page splits
  at "Generation I to V" → "Generation VI onwards", and the Gen VI/VII
  blocks on that page describe **Mega** Alakazam. Reading the prose
  instead of the row would have added a phantom entry.
- **`Rockruff (Pokémon)` / `Cosmoem (Pokémon)`** — both evolutions are
  **version-locked**, not time-of-day- or choice-selectable: Midday
  Lycanroc and Solgaleo in Sun/Ultra Sun, Midnight Lycanroc and Lunala in
  Moon/Ultra Moon. Curated per game id in `evolution.ts`.
- **`Special magnetic field`** — Vast Poni Canyon is present in all four
  Alola games; Blush Mountain is an additional **USUM-only** site. Three
  species use the mechanic (Magnezone, Probopass, Vikavolt) and PokeAPI
  files every one of their details under version group `sun-moon` with no
  Ultra-tagged entry, in inconsistent array order. All three are pinned
  to Vast Poni Canyon, and a gate asserts they agree within each game.
- **`Moss Rock` / `Ice Rock`** — Lush Jungle and Mount Lanakila, for
  Leafeon and Glaceon respectively.
- **`Eevee (Pokémon)`** — "Since Let's Go, Pikachu! and Let's Go, Eevee!
  only include the first 151 Pokémon, Eevee can only evolve into
  Vaporeon, Jolteon, and Flareon in those games." With **`Held item`**
  ("The mechanic is absent in Pokémon: Let's Go, Pikachu! and Let's Go,
  Eevee!"), this is why LGPE chains prune by dex membership rather than
  by the generation's species cap.

### Known gap: Let's Go's within-generation move divergence

Let's Go rebalances moves *inside* Generation VII — Absorb 20/25 mainline
vs 40/15 in LGPE, Mega Drain 40/15 vs 75/10, Solar Beam 120 vs 200, Sky
Attack 140 vs 200 (each move's own Bulbapedia page). The project ships one
move file per generation, so `moves/gen7.json` carries the **mainline
Sun/Moon/USUM values** and a Let's Go page shows them. The four above are
the ones the gates surfaced; **no exhaustive audit has been done.**
PokeAPI's `past_values` tags the LGPE-only figures at the `lets-go-*`
version group, which the gen-level resolver reads as the whole
generation's value — the same version-group-is-not-a-game trap recorded
in HANDOFF.

**The gap is now signalled on-page** (decided 2026-09-09, see open
decision 4 in `docs/HANDOFF.md`): `Game.movesDivergeFromMainline`
(`src/lib/games.ts`), `true` for `lets-go-pikachu`/`lets-go-eevee`, drives
a caveat banner on the Gen VII move catalog page and the detail page's
move table, stating plainly that some values shown are the mainline
figures and that Let's Go adjusts a number of moves — without enumerating
the four known cases as if they were exhaustive. **The underlying data is
unchanged**; this is a UI signal, not a fix. The real fix — a
per-version-group move-override mechanism — is planned for M14, which
needs the same machinery for Legends Arceus.

### Gen VII pipeline traps (details in HANDOFF's "Known source traps")

- Showdown `inherit: true` mod entries replace the abilities object
  wholesale, dropping the inherited hidden-ability slot (all four Tapus).
- Showdown's `battleOnly` flag can sit on the forme that holds the
  *canonical* stats (Minior: `miniormeteor` is the species-level default,
  `minior` holds Core Form's stats).
- PokeAPI's `generation-vii` sprite bucket covers 1–807 only: Meltan and
  Melmetal are Let's Go-exclusive and have no Sun/Moon sprite, so the
  `ultra-sun-ultra-moon` key is `sparse` and those two fall through to
  `default.json`.

## Generation VIII sources and adjudications (M13)

Sword and Shield (including the Isle of Armor and Crown Tundra updates) use
three independent regional lists from PokeAPI's `galar`, `isle-of-armor`,
and `crown-tundra` Pokédexes (400 / 211 / 210 entries). `verify-dex.mjs`
cross-checks each complete name set and boundary entry against the matching
single-section Pokémon Database pages:

- `pokemondb.net/pokedex/game/sword-shield`
- `pokemondb.net/pokedex/game/sword-shield/isle-of-armor`
- `pokemondb.net/pokedex/game/sword-shield/crown-tundra`

The generic `gen8.json` snapshot is seeded from the pinned Pokémon Showdown
Gen VIII overlay plus PokeAPI's current six-stat/ability shape, through the
national ceiling #905. The runtime deliberately keeps that national file
separate from the Sword/Shield roster: `movesForGame` uses the curated
`src/data/moves/rosters/sword-shield.json` set, and `existsInGame` uses
the corresponding `src/data/species/sword-shield-availability.json` set.

The species availability fixture is a frozen independent capture dated
**2026-09-11** from Pokémon Database's
`https://pokemondb.net/sword-shield/unobtainable` page: exactly 241 rows,
including the seven Legends: Arceus-only species #899–905. The generated
post-Crown-Tundra roster is the exact complement of that pinned unavailable
set across #1–#898:
**664 legal species**. This includes HOME-transfer species such as Mew (#151)
and the complete Hoenn starter families (#252–260), while Weedle (#13) and
the PLA-only #899–905 remain unavailable. The independent
`scripts/fixtures/sword-shield-unavailable-oracle.json` fixture and
`verify:availability` (**84 checks**) compare both directions so the generated
set cannot silently drift or pass through an ad hoc numeric filter. Its pure,
non-mutating artifact validator is mutation-tested by removing allowed #252
and admitting unavailable #13, with a specific structured diagnostic required
for each failure.

Sword/Shield's machine file is sourced from PokeAPI's `sword-shield` version
group and normalized in game order **TM00–TM99, then TR00–TR99** (no HMs).
`verify:tms` independently asserts all 200 rows, zero-based labels, and the
TM/TR boundary; `games.ts` capabilities expose TMs, TRs, held items, and
abilities while keeping HMs false. The Gen VIII type chart is independently
seeded and asserted byte-equal to Gen VII (18 types; no new matchup rules).

The generic Gen VIII move snapshot also contains the 24 Legends: Arceus
records that PokeAPI assigns to the Gen VIII introduction range (#827–850),
but those records never enter the Sword/Shield catalog. The historical
Sword/Shield values for Recover, Soft-Boiled, Rest, Milk Drink, Slack Off,
Roost, Shore Up, Luster Purge, Grassy Glide, Wicked Blow, and Glacial Lance
are pinned with Bulbapedia-backed Gen VIII overlays in
`src/data/history/move-overrides.json`; this prevents current Gen IX PP/power
changes from leaking into the Sword/Shield view. The remaining generic PLA
status-move representation differences are explicitly listed as scoped
adjudications in `verify-moves.mjs`.

The complete **679-move** Sword/Shield runtime roster comes from the Pokémon
Showdown snapshot pinned at `bb179fbf8449e3c31632bd56f671ffb4404fa6e7`.
`scripts/fixtures/sword-shield-move-cases.json`, captured 2026-09-11 from
Pokémon Database, is only a representative cross-check: three usable, three
removed, and two PLA-only samples. It is deliberately not an exhaustive
roster oracle; the gate proves removed and PLA-only samples exist in generic
Gen VIII while Sword/Shield filters them, and proves usable samples resolve in
both generic Gen VIII and Sword/Shield.

Evolution details remain species-level until the planned forms milestone.
The Gen VIII resolver nevertheless models the game-specific mechanics that
are not represented by a generic level rule: Milcery → Alcremie uses a
Sweet-held spin, Galarian Farfetch'd → Sirfetch'd requires three critical
hits, Galarian Yamask → Runerigus requires at least 49 damage in Dusty Bowl,
and Cosmoem is version-locked to Solgaleo in Sword or Lunala in Shield. Kubfu
→ Urshifu is rendered as one card with the exact Isle of Armor tower choices:
Tower of Darkness first, then Tower of Waters as a localized `or`/`ou`
alternative; later Scarlet/Violet scroll methods are not included.

## Generation VIII part 2 sources and adjudications (M14: BDSP + Legends: Arceus)

### Hisui Pokédex

`src/data/dex/hisui.json`, seeded from PokeAPI `/pokedex/30` ("hisui",
242 entries, #1 Rowlet … #242 Darkrai), cross-checked against pokemondb's
`pokedex/game/legends-arceus` page (also 242) and Bulbapedia's Hisui
Pokédex list. `npm run verify:dex` asserts the entry count, boundaries
(named-case #059 Kadabra / #150 Growlithe — the Hisuian-form entry at
that dex position), and the pokemondb name-set cross-check. BDSP reuses
the existing `original-sinnoh.json` (PokeAPI ties BDSP to pokedex 5,
151 entries) rather than a dedicated file — `verify-dex.mjs` asserts
PokeAPI's `/pokedex/5` `version_groups` field lists
`brilliant-diamond-shining-pearl` alongside `diamond-pearl`, and that
pokemondb's BDSP page's species-name set equals `original-sinnoh.json`'s.

### BDSP move roster (512 usable)

`src/data/moves/rosters/brilliant-diamond-shining-pearl.json`, seeded
from Pokémon Showdown at the pinned SHA
(`data/moves.ts` → `mods/gen8/moves.ts` → `mods/gen8bdsp/moves.ts`
overlay chain). A move (id 1–850) is usable in BDSP iff **(a)** id ≤ 826
— the Sword/Shield-era boundary; ids 827–850 are the 24 Legends:
Arceus-only additions, and the `id≤826` cutoff is the **sole** mechanism
excluding those from BDSP (only one of the 24, Power Shift #829, carries
any `isNonstandard` mark at all in the Showdown chain; removing the
cutoff would raise BDSP's usable count from 512 to 535) — **and (b)** its
effective `isNonstandard` after layering base→gen8→gen8bdsp resolves to
null/absent. `gen8bdsp/moves.ts` has 228 overlay entries: **198 marked
`isNonstandard:"Past"`**, **28 marked `isNonstandard:null`** (explicit
BDSP restorations), and 2 (Dragon Hammer, Metronome) that only tweak
flags/description and inherit their prior status. `npm run verify:moves`
asserts the 512 count, a removed-move sample, a restored-move sample, and
that every BDSP TM's move is in this roster.

### PLA move roster (177) + value overrides (141 differing)

`src/data/moves/rosters/legends-arceus.json` and
`src/data/moves/overrides/legends-arceus.json`, both from Bulbapedia's
**"List of moves in Pokémon Legends: Arceus"**
(<https://bulbapedia.bulbagarden.net/wiki/List_of_moves_in_Pok%C3%A9mon_Legends:_Arceus>,
MediaWiki API `action=parse&prop=wikitext`), a single sortable table with
columns `#, Name, Type, Category, PP, Power (Standard/Agile/Strong),
Accuracy (Standard+Agile/Strong), Description` — **177 rows**, mapped to
`gen8.json` ids by lowercase+hyphen slugify (0 unmapped). Only the
**Standard** column is used; Agile/Strong values are out of scope (the
`plaStyles` caveat banner discloses this). Comparing all 177 override
entries against their Gen VIII mainline (`gen8.json`) values by
`type`/`power`/`accuracy`/`pp`/`damageClass` finds **141 differing**
(computed live 2026-09-12: `node -e` diff over `gen8.json` × the override
file). The frozen fixture
`scripts/fixtures/legends-arceus-moves-2026-09-12.json` (dated, captured
2026-09-12) is diffed byte-for-byte against the generated override file
by `npm run verify:moves`, so a silent re-seed drift is a hard FAIL.

### LGPE move roster (226) + 4 value overrides

`src/data/moves/rosters/lets-go-pikachu-lets-go-eevee.json`: the union of
**(a)** PokeAPI `/pokemon/{id}` move lists for version group
`lets-go-pikachu-lets-go-eevee` across all 153 `letsgo-kanto.json`
species (incl. Meltan/Melmetal) and **(b)** Pokémon Showdown's
`mods/gen7letsgo/learnsets.ts` move keys — a move usable via **any**
in-game method (level-up/TM/tutor/event/partner-power) counts as usable,
which is why 13 partner-power signature moves (Zippy Zap, Splishy Splash,
Floaty Fall, Pika Papow, Bouncy Bubble, Buzzy Buzz, Sizzly Slide, Glitzy
Glow, Baddy Bad, Sappy Seed, Freezy Frost, Sparkly Swirl, Veevee Volley)
plus the event move Celebrate are included even though PokeAPI's
per-species move list doesn't surface them. `src/data/moves/overrides/lets-go-pikachu-lets-go-eevee.json`
has **4** entries — the same Absorb/Mega Drain/Solar Beam/Sky Attack
values already adjudicated in the M12 LGPE-divergence note above, now
implemented as real per-version-group overrides instead of a caveat
banner. **Exhaustiveness note (unchanged from the M12 disclosure):** the
226-move roster and its 4 overrides are corroborated against Showdown and
spot-checked against each override's own Bulbapedia move page, but no
exhaustive per-move Bulbapedia sweep of the full 226-move roster for
additional undocumented divergences was performed — see the override
file's own `source` field for the exact disclosed scope.

### BDSP TM roster (100 TM / 0 HM / 0 TR)

PokeAPI's raw `/machine` data for version group
`brilliant-diamond-shining-pearl` is **not absent but useless**: a stray
17-record fragment (9 `tm##` records plus 8 `hm01`–`hm08` records reusing
Diamond/Pearl's HM item ids) that is neither a full 100-slot roster nor
internally consistent with "BDSP has zero HMs". `src/data/tms/brilliant-diamond-shining-pearl.json`
is seeded entirely from **Bulbapedia's "TM" page, §"Brilliant Diamond and
Shining Pearl"** (section index discovered live via
`action=parse&page=TM&prop=sections` rather than hardcoded — it was 15 on
2026-09-12) plus the dedicated **"List of TMs in Pokémon Brilliant
Diamond and Shining Pearl"** page (100 `{{tmlist/loc8|...}}` rows,
asserted by `verify-tms.mjs`) for the slots that changed relative to
Diamond/Pearl: TM10, TM21, TM27, TM43, TM49, TM62, TM63, TM78, TM83 (9
slots, each individual TM's own Bulbapedia item page parsed for its
Generation VIII/BDSP row), plus TM93–TM100 (Diamond/Pearl's HM01–HM08,
renumbered as TMs "in the same order" per the TM page's prose — fetched
individually rather than trusting the ordering claim alone). The
remaining 83 unchanged slots are taken directly from the already-gated
`diamond-pearl.json`. Cross-checked against a **third independent
source**, pokemondb's `brilliant-diamond-shining-pearl/tms` 100-row
table: **zero disagreements** (`verify-tms.mjs`'s pokemondb diff check).
`/machine`'s truncation trap and the 17-record fragment are both
documented as "Known source traps" in HANDOFF.md.

### BDSP sprite set

`src/data/sprites/brilliant-diamond-shining-pearl.json`, seeded from
PokeAPI's `sprites.versions["generation-viii"]["brilliant-diamond-shining-pearl"]`
bucket — genuine BDSP renders, 256×256 RGBA `front_default`, ids exactly
1–493 (null beyond), no `front_transparent` field. This bucket's
existence corrected an earlier plan assumption that no BDSP sprite bucket
existed at all (found by a reviewer's direct download + pixel check
during M14-c). Legends: Arceus has **no** sprite bucket of any kind under
PokeAPI's `generation-viii` versions object for any sampled id; PLA
permanently falls through to `default.json` national art
(`src/lib/sprites.ts`'s `GAME_SPRITE_KEY` has no `legends-arceus` entry).

### BDSP flavor-text fallback (Diamond/Pearl)

PokeAPI's `/pokemon-species/{id}` has **no** `brilliant-diamond` or
`shining-pearl` flavor-text entries for any sampled species — confirmed
live against `/pokemon-species/387` (Turtwig has only a `legends-arceus`
entry among the three new games' version names). Bulbapedia's per-species
pages (checked on Turtwig, Piplup, Chimchar) list BDSP under the
Diamond/Pearl Pokédex-entries table verbatim — one shared entry for
Diamond/Pearl/Brilliant Diamond/Shining Pearl, with Platinum's differing
separately. `src/lib/games.ts`'s `flavorVersions` therefore reads
`["brilliant-diamond", "diamond"]` / `["shining-pearl", "pearl"]` — an
explicit, truthful two-step fallback (BDSP-specific text takes priority
if PokeAPI ever adds it), not "any English entry".

### Capabilities citations (verbatim, not paraphrased)

`BDSP_CAPS` (`hasAbilities: true, hasTms: true, hasHeldItems: true,
hasHms: false, hasTrs: false`) — Bulbapedia "TR": "This makes them
functionally similar to TMs in Pokémon Brilliant Diamond and Shining
Pearl, Scarlet and Violet, and every Pokémon game prior to Generation V";
Bulbapedia "Pokémon Brilliant Diamond and Shining Pearl", "New features":
"HMs have been removed; instead, the Pokétch has a new 'Hidden Moves' app
allowing the player to call wild Pokémon to perform field moves
corresponding to the original game's HMs".

`PLA_CAPS` (all five flags `false`) — Bulbapedia "Pokémon Legends:
Arceus", "Features" → "Pokémon mechanics": "Abilities, held items,
breeding, Eggs, and Pokérus have been removed." (hasAbilities,
hasHeldItems). The same page's "Trivia" section (not "Features"/"In
development" — corrected after review) lists "TMs" among a "To not
feature:" bullet list alongside Link Battles, Event-exclusive Pokémon,
Master Balls, etc. (hasTms). No separate HM bullet exists because BDSP's
own "HMs removed" fact applies a fortiori to PLA, which has no machine
mechanic of any kind (hasHms). hasTrs is false because TRs are the
Sword/Shield-only mechanic BDSP_CAPS documents, unrelated to and
predating PLA.

### Evolution: four PLA kinds + isolation/legacy rules

Four new `EvoMethod` kinds, each modelling a PokeAPI trigger with no
prior representation:

- `agileStyleMove` — Stantler→Wyrdeer, `used_move: psyshield-bash`,
  `min_move_count: 20`.
- `strongStyleMove` — Qwilfish→Overqwil, `used_move: barb-barrage`,
  count 20.
- `recoilDamage` — Basculin→Basculegion, `min_damage_taken: 294`.
- `useItemFullMoon` — Ursaring→Ursaluna, Peat Block; Bulbapedia
  "Ursaluna (Pokémon)": the method is "during a full moon" — no "at
  night" qualifier (an early draft assumed one; corrected).

**PLA trade→item curation** (PokeAPI has no trading in PLA, so every
`trade`/`tradeItem` detail is rewritten): `linkingCord` for Alakazam (65,
from Kadabra), Machamp (68, from Machoke), Golem (76, from Graveler),
Gengar (94, from Haunter) — Bulbapedia "Linking Cord" lead: "It allows
Kadabra, Machoke, Graveler, and Haunter to evolve into Alakazam, Machamp,
Golem, and Gengar, respectively." Separately, that page's Effect section
states all four "can alternatively evolve when traded."
`sameItem` (the trade-held item is simply used directly) for Steelix
(208), Scizor (212), Rhyperior (464), Electivire (466), Magmortar (467),
Porygon-Z (474), Porygon2 (233), Dusknoir (477) — 12 species total, each
cited individually in `src/lib/evolution.ts`'s `PLA_TRADE_REWRITE` table.

**Probopass override**: PokeAPI tags Probopass's (476) PLA Thunder Stone
detail `scarlet-violet` (gen 9); Bulbapedia "Probopass (Pokémon)": "From
Pokémon Legends: Arceus onwards, Nosepass is also able to evolve into
Probopass when exposed to a Thunder Stone" — the mechanic originates in
PLA, so `PLA_METHOD_OVERRIDE` forces the correct answer unconditionally
rather than trusting PokeAPI's version-group tag.

**`LEGACY_MECHANICS_GAMES = {brilliant-diamond, shining-pearl}`**: caps
BDSP's evolution-detail fallback search at an effective generation of 4,
since Bulbapedia repeatedly documents BDSP as a faithful remake of
Diamond/Pearl's mechanics. Known limitation: BDSP's own Gen V+
*additional* alternate methods (e.g. Feebas→Milotic via trading while
holding a Prism Scale, a Gen V addition PokeAPI tags `black-white` only,
gen 5 > the effective-4 ceiling) are not surfaced as `alternatives` —
incomplete, not false: Milotic's Diamond/Pearl-era Beauty method
(`min_beauty: 170`, tagged `ruby-sapphire`, gen 3 ≤ 4) still resolves
correctly on its own.

**`GAMES_WITHOUT_REGIONAL_FORMS = {brilliant-diamond, shining-pearl}`**:
Bulbapedia "Regional form" (Trivia): "Pokémon Brilliant Diamond and
Shining Pearl are the only core series games following the introduction
of regional forms to not feature them" — any evolution detail naming a
regional form (e.g. Rattata→Raticate's `sun-moon`-tagged
`rattata-alola`→`raticate-alola` detail) is excluded from BDSP's
candidate pool even though it isn't Gen-VIII-tagged and carries no
`location` field (confirmed live: Raticate, Persian, Alolan Marowak all
carry this exact shape).

**`ISOLATED_VERSION_GROUPS = {legends-arceus, lets-go-pikachu-lets-go-eevee}`**:
a detail tagged with one of these is only ever selected by exact
version-group match, never as another game's nearest-gen fallback. A
first fix round widened this to all six Gen VIII version groups to force
BDSP≡Diamond/Pearl; review found this deleted real PLA fallback branches
(Magnezone/Leafeon/Glaceon) and corrupted Ninetales/Sylveon, so it was
reverted to these two groups, with BDSP's own faithfulness handled by the
separate `LEGACY_MECHANICS_GAMES` rule instead. 18 species carry a
`legends-arceus`-tagged detail live (Wyrdeer, Overqwil, Basculegion,
Ursaluna, Kleavor, Sneasler, Electrode, Arcanine, Samurott, Lilligant,
Zoroark, Braviary, Sliggoo, Goodra, Avalugg, Decidueye, Quilava,
Typhlosion); Electrode is the only one with another non-`legends-arceus`
detail on the same species (Voltorb→Electrode is level 30 in BDSP, Leaf
Stone in PLA). No cached detail actually carries the
`lets-go-pikachu-lets-go-eevee` tag today — added defensively for the
same "isolated, closed-dex, non-mainline" shape as PLA.

**Phione/Manaphy verbatim quote**: Bulbapedia's Phione page: "It is not
known to evolve into or from any other Pokémon, but can be obtained by
breeding Manaphy or another Phione with Ditto." A chain link with a
genuinely empty `evolution_details` array is pruned entirely rather than
rendered as an "unknown" stage.

### Regional-forms fixture (Bulbapedia "Regional form" rev 4624238)

`src/data/forms/hisui-form-species.json` (16 ids) and
`src/data/forms/galar-form-species.json` (19 ids), derived from PokeAPI
`pokemon-species/{id}.varieties` names containing a `hisui`/`galar` name
**segment** — `/(^|-)hisui(-|$)/` / `/(^|-)galar(-|$)/`, NOT a plain
`.endsWith("-hisui"/"-galar")` suffix check (the original `.endsWith`
predicate missed Darmanitan/555, whose Galarian varieties are named
`darmanitan-galar-standard`/`darmanitan-galar-zen` — the region segment
sits mid-slug, not at the end). Cross-checked against
`scripts/fixtures/regional-forms-2026-09-12.json`, a frozen enumeration
of Bulbapedia's **"Regional form"** article (revision **4624238**) own
list table, parsed from that page's wikitext independently of the
PokeAPI-varieties predicate — 16 Hisuian / 19 Galarian ids, exact match.
**Superseded (M15-A5): this 2026-09-12 capture is replaced by
`scripts/fixtures/regional-forms-2026-09-13.json`** (all four regions,
same still-current revision 4624238) — see "Regional-forms fixture,
re-derived 2026-09-13" below.
Hisuian (16): Growlithe, Arcanine, Voltorb, Electrode, Typhlosion,
Qwilfish, Sneasel, Samurott, Lilligant, Zorua, Zoroark, Braviary,
Sliggoo, Goodra, Avalugg, Decidueye. Galarian (19): Meowth, Ponyta,
Rapidash, Slowpoke, Slowbro, Farfetch'd, Weezing, Mr. Mime, Articuno,
Zapdos, Moltres, Slowking, Corsola, Zigzagoon, Linoone, Darumaka,
Darmanitan, Yamask, Stunfisk.

**Variety-learnset mechanism**: `src/lib/forms.ts`'s
`learnsetVarietyForGame` redirects MoveTable's PokeAPI query to the
Hisuian variety slug (e.g. `growlithe-hisui`) for 15 of the 16 Hisuian-
form species, because PokeAPI attaches PLA `version_group_details` to
that variety, not the base species (confirmed live: querying the base
species returns an empty PLA move table for these 15). Sneasel is the
one exception — its base variety also carries PLA moves, but a different,
wrong 22-move set (the Kantonian variety's) vs. the Hisuian variety's real
19, since PLA only ever features Hisuian Sneasel.

**Basculin decision**: White-Striped Basculin (550) is deliberately
**excluded** from `hisui-form-species.json` — its types/stats genuinely
match the other varieties (confirmed live: identical payloads for
red-striped/white-striped), so it needs no `hisuiForm` caveat banner —
but it has the *same* learnset-redirect bug (its PLA moves live on
`basculin-white-striped`, 13 moves, vs. 0 on the default
`basculin-red-striped`). Handled by a separate `LEARNSET_VARIETY_OVERRIDES`
table in `forms.ts` so the redirect applies without the (in this case
false) caveat banner.

**PLA move-shop coverage**: verified live 2026-09-12 against all 242
Hisui-dex species (fetching each species' Hisui-variety-aware PokeAPI
`/pokemon/{slug}` record) — exactly **20 of 242** have any move tagged
`legends-arceus`/`tutor` (PokeAPI's representation of PLA's move-shop
moves). The `plaStyles` caveat banner discloses that move-shop coverage
is limited to what PokeAPI records, not presented as exhaustive.

### The deleted Let's Go caveat

`Game.movesDivergeFromMainline` and the `caveats.lgpeMoves` banner (both
locales) are **retired** as of M14-e1: the per-version-group move-override
mechanism this milestone built (see the LGPE roster/overrides rows above)
makes the actual values correct rather than merely disclosed, so the
banner that used to say "some values shown are approximate" no longer has
anything to disclose for LGPE. Replaced by the generic
`Game.moveCaveat?: "plaStyles"` key, used only by Legends: Arceus (for the
Agile/Strong-style and move-shop gaps that genuinely remain unmodelled).

## Generation IX sources and adjudications (M15: Scarlet/Violet + DLC, Legends: Z-A)

### Species, moves and the National Dex ceiling

Gen IX species are **906-1025** (120, contiguous, #1025 Pecharunt) and Gen
IX moves are **851-919** (69, contiguous), both confirmed live against
PokeAPI `/generation/9`. `NATIONAL_MAX` moved 905 → 1025 in the same commit
that seeds the three new Scarlet/Violet dexes (M15-A1, `3aaba5d`) — **not**
in the M15-0 hardening commit, which deliberately left `NATIONAL_MAX`,
`GENERATIONS` and the runtime `Record`s at their Gen VIII values until the
data landed. `src/data/dex/national.json` re-seeded to 1025 rows (#1-905
unchanged, #1025 Pecharunt), from PokeAPI `/pokedex/national`.

### Paldea / Kitakami / Blueberry dexes

`src/data/dex/paldea.json` (400), `kitakami.json` (200), `blueberry.json`
(243), seeded from PokeAPI `/pokedex/{31,32,33}`. Cross-checked against
pokemondb's `pokedex/game/scarlet-violet` (400), `.../teal-mask` (200), and
`.../indigo-disk` (243) pages, and against Bulbapedia's three "List of
Pokémon by <dex> Pokédex number" pages. `npm run verify:dex` re-counted
live 2026-09-13: **341 checks**.

### Scarlet/Violet availability (733)

`src/data/species/scarlet-violet-availability.json`: `availableSpeciesIds`
is the exact complement of a pinned `sourceUnavailableIds` oracle (**292**
rows) captured from pokemondb's `scarlet-violet/unobtainable` page, through
the full #1-1025 National Dex range — **733 available species**
(independently recounted for this report: `availableSpeciesIds.length ===
733`, `sourceUnavailableIds.length === 292`, `733 + 292 === 1025`). Every
one of the 1025 ids is asserted to agree with Bulbapedia's "List of Pokémon
by availability" table (EVD Pecharunt, CD DLC-only starters). Dataset key:
`scarlet-violet-post-indigo-disk` (post-Indigo-Disk state — Showdown head +
PokeAPI current, matching the "Gen 9 TM list ships full post-DLC" decision
recorded in this project's roadmap).

### Gen IX stats and abilities

`src/data/gen/gen9.json` (1025 species), seeded from Pokémon Showdown's
**head** `data/pokedex.ts` (there is no separate `mods/gen9` overlay — gen
9 IS Showdown's current/head data) at the same pinned SHA
`bb179fbf8449e3c31632bd56f671ffb4404fa6e7` used for every earlier
generation, plus PokeAPI current data for cross-checking. Gen IX's base-stat
changes are asserted to be **exactly three species**, enumerated from
Bulbapedia's "Pokémon whose base stats changed in Generation IX" category:
Cresselia (#488, def 120→110 and spd 130→120), Zacian (#888, Hero form),
Zamazenta (#889, Hero form, atk 130→120).

Nine Gen IX ability changes are individually whitelisted with Bulbapedia
infobox citations (`scripts/verify-abilities.mjs`): Shiftry (#275, regular
slot 2 Early Bird → Wind Rider), the Piplup line (#393-395, hidden ability
Defiant → Competitive), Gallade (#475, gains regular slot 2 Sharpness),
Kleavor (#900, hidden ability corrected to Sharpness — a gen8 snapshot
correction surfacing at the gen9 diff, not a real Gen VIII→IX change),
Basculegion (#902, regular slot 1 corrected to Swift Swim, same
snapshot-correction shape as Kleavor), Sneasler (#903, gains regular slot 2
Unburden), Enamorus (#905, ability corrected to Cute Charm — gen8's generic
snapshot had carried Legends: Arceus's internal-code value, Healer, per
Bulbapedia's own trivia note).

### Gen IX moves (919) and past-value overrides

`src/data/moves/gen9.json` (919 moves). **Mist Ball** (#296) is the only
`scarlet-violet`-tagged `past_value` in this project's data — Bulbapedia
(move page, checked 2026-09-12): "Furthermore, Mist Ball's base power was
increased to 95." (from 70). Its sibling Luster Purge carries an identical
"70 prior to Generation IX" tooltip but needed a manual override instead
(PokeAPI has no `past_values` entry for it at all).

**23 Gen IX overrides** in `src/data/history/move-overrides.json` pin
PokeAPI's zero/sentinel placeholders to `null` for Gen IX status moves and
fix **Take Heart** (#850)'s Gen IX PP to **15** — Bulbapedia infobox:
`basepp={{tt|15|10 in P:LA}}`; PokeAPI's raw current value (10) reflects
Legends: Arceus's own PP, not the Scarlet/Violet-and-later mainline number
Gen IX callers need. **Make It Rain** and **Syrup Bomb** keep their
Scarlet/Violet-launch values pinned ahead of later real-game rebalances
that would otherwise leak backward through PokeAPI's current-value fields.

**Champions version-group guard**: `champions` (PokeAPI version-group id
32, "Pokémon Champions" — not a core-series game, never registered) maps to
**10** in both version-group tables (`src/lib/version-groups.ts`,
`scripts/seed-moves.mjs`'s `VG_GEN`), one above the highest real generation,
so that a future `champions`-tagged `past_value` resolves as "the value
BEFORE Pokémon Champions" for Gen IX rather than leaking a spinoff-game
value into Scarlet/Violet. `verify-moves.mjs` scans every cached move's
`past_values` for a `champions`/`legends-za`/`mega-dimension` tag against a
fail-closed, currently-empty adjudication table
(`src/data/history/gen9-past-values.json`) — a future real occurrence must
be adjudicated, not silently accepted.

### Scarlet/Violet usable-move roster (685)

`src/data/moves/rosters/scarlet-violet.json`, seeded from Showdown head's
`isNonstandard` field, scoped to move ids 1-919 (`GEN_MAX_MOVE_ID[9]`). The
roster's semantic is **"selectable in battle by a Pokémon a player can
actually obtain in Scarlet/Violet"**, not "present in the game's move-data
table" — a move can be fully coded (real power/accuracy/PP, even callable
by Metronome) while excluded because no legally obtainable Pokémon can
learn it. Independently recounted for this report: **685** usable,
matching the commit message. Seven Bulbapedia-adjudicated "usable but
unselectable" moves are named in `seed-move-rosters.mjs`'s own citation:
Cut, Hold Hands, Hold Back, Burn Up, Corrosive Gas, and the two
Paldean-Tauros-locked Torque moves (Bulbapedia: `Showdown isNonstandard:
"Unobtainable"`).

### Gen IX type chart

`src/data/type-chart/gen9.json`, asserted byte-equal to `gen8.json` — Gen
IX makes no type-effectiveness changes. The only new type, `stellar`
(PokeAPI `/type/stellar`, id 19, 0 Pokémon), is excluded from the chart and
asserted to never appear as a move type in `gen9.json`.

### Scarlet/Violet TMs (229)

`src/data/tms/scarlet-violet.json`, TM001-TM229, seeded from the union of
PokeAPI's `scarlet-violet`, `the-teal-mask` and `the-indigo-disk` machine
records (0 slot disagreements across the three groups). Cross-checked
against Bulbapedia's "List of TMs in Pokémon Scarlet and Violet" (229
`{{Tmlist/loc9|...}}` template rows, re-verified 2026-09-13 by counting
template invocations directly in the page's wikitext) and pokemondb's
`scarlet-violet/tms` page. DLC provenance is recorded via Bulbapedia's own
`{{sup/9|TM}}`/`{{sup/9|ID}}`/`{{sup/9|S}}`/`{{sup/9|V}}` footnote tags on
the affected rows — a per-slot `dlc` obtainability field is deferred, not
yet stored on the roster's own entries. No HMs, no TRs — Bulbapedia's "TR"
page, verbatim (re-fetched 2026-09-13, correcting an earlier session's
paraphrase): "This makes them functionally similar to TMs in Pokémon
Brilliant Diamond and Shining Pearl, Scarlet and Violet, and every Pokémon
game prior to Generation V."

**Machine-label width, tried and reverted**: a first attempt made the
`kind + zero-padded number` label check "data-driven" (labels ≥ TM100
render 3 digits), on the strength of Bulbapedia's "TM" article describing
Scarlet/Violet's in-game **display** as 3-digit numbers. The reviewer
enumerated all 2,372 cached PokeAPI `/machine` records and found the real
slugs `seed-tms.mjs` writes verbatim are `tm01`..`tm229` (scarlet-violet)
and `tm01`..`tm160` (legends-za) — **width 2 throughout**. Bulbapedia's
claim describes the on-screen label, not the stored machine slug. Reverted
to a flat width-2 rule.

### Gen IX sprites (733 = the SV-available set exactly)

`src/data/sprites/scarlet-violet.json`: a sparse `SpriteKey` (same shape as
`ultra-sun-ultra-moon`) with exactly **733** ids — independently confirmed
for this report to equal `scarlet-violet-availability.json`'s
`availableSpeciesIds` set precisely (same 733 ids, in the same order).
`default.json` widened to 1025 to serve as the fallback for every
unavailable species and for Legends: Z-A (which has no sprite bucket of its
own at all upstream).

### Evolution (Gen IX mechanics)

Six new `EvoMethod` kinds, each modelling a distinct PokeAPI Gen IX
trigger, all cited from Bulbapedia's own species pages:

- `useMove` — a move used N times (Annihilape via Rage Fist x20 in
  mainline; Overqwil via Barb Barrage x20 under Legends: Z-A).
- `defeatedBisharp` — Bisharp → Kingambit, defeating three Bisharp
  holding a Leader's Crest.
- `gimmighoulCoins` — Gimmighoul → Gholdengo, 999 Gimmighoul Coins.
- `levelMultiplayer` — Palafin → Palafin (Hero Form), leveling up in a
  Union Circle multiplayer group.
- `steps` — walking 1000 steps with a Let's Go! partner (`min_steps:
  1000`, no `min_level` at all): Pawmo → Pawmot, Bramblin → Brambleghast,
  Rellor → Rabsca.
- `levelBattle` — Tandemaus → Maushold, leveling up during a battle;
  Bulbapedia "Tandemaus (Pokémon)": "It evolves into Maushold when leveled
  up" during a battle.

Kubfu → Urshifu and Poltchageist → Sinistcha are NOT new kinds — both are
existing "or"-shaped transitions that gained proper multi-detail rendering
this milestone:

- **Kubfu → Urshifu is version-group-aware**, not just version-locked:
  under Sword/Shield (Isle of Armor) the method is mastering one of the two
  Towers of Two Fists (`the-isle-of-armor`-tagged, `KUBFU_TOWER_TRIGGER_ORDER`);
  under Scarlet/Violet it's directly using a Scroll of Darkness/Scroll of
  Waters (`scarlet-violet`-tagged, no tower at all). Live-confirmed: no
  other Sword/Shield-family or SV-DLC version group ever carries this
  detail, so each family's guard list and detail filter now share a single
  one-element table (`KUBFU_FAMILIES`) with no dead padding members left
  over from an earlier multi-group guard.
- **Poltchageist → Sinistcha** has the same simultaneous-detail shape as
  Kubfu: PokeAPI carries two `the-teal-mask`-tagged `use-item` details on
  the same target species, both `is_default: true`. Rendered as both
  teacups — Unremarkable first, then Masterpiece — per Bulbapedia
  "Poltchageist (Pokémon)"'s own prose order: "Counterfeit Form ... requires
  an Unremarkable Teacup to evolve into Unremarkable Form Sinistcha" /
  "Artisan Form ... requires a Masterpiece Teacup to evolve into
  Masterpiece Form Sinistcha".

**Milotic truth fix (Feebas → Milotic, 14 games corrected).** PokeAPI
carries three `evolution_details` for this transition: a `beauty170` detail
tagged `ruby-sapphire` (Gen III), a `trade`/`prism-scale` detail tagged
`black-white` (Gen V), and a second `beauty170` detail tagged
`omega-ruby-alpha-sapphire` (Gen VI). Bulbapedia "Feebas (Pokémon)"
Evolution data, verbatim: "Feebas evolves into Milotic when leveled up
with its Beautiful condition high enough. Starting from Generation V, it
also evolves into Milotic when traded while holding a Prism Scale." and,
critically: "In games in which Pokémon Contests are absent, condition
stats are hidden, but a Feebas that has enough Beauty points will still
evolve when it is leveled up." Beauty is a real hidden stat that
never stops being checked — Contests are only the in-game way to *raise*
it, not a precondition for the evolution trigger itself. The corrected
shape, for every Gen V+ game where Prism Scale is obtainable (Bulbapedia's
"Prism Scale" Acquisition table): **Beauty OR Prism Scale**, both shown.
Re-running the 34-game evolution differential surfaced exactly **14
corrected games**: Black, White, Black 2, White 2, X, Y, Omega Ruby, Alpha
Sapphire, Sun, Moon, Ultra Sun, Ultra Moon, Sword, Shield.
Brilliant Diamond/Shining Pearl stays **Beauty only** — Prism Scale has no
BDSP row in that same Acquisition table at all, so showing it there would
fabricate an item that doesn't exist in that game. Legends: Arceus is
unaffected (Feebas/Milotic aren't members of the Hisui dex).

**Legends: Z-A keeps trade evolutions as genuine trades.** Bulbapedia's
"Trade Evolution" page, Legends: Z-A section, verbatim: "With the exception
of Milotic, all trade-Evolution Pokémon that exist in this game can be
found in their fully evolved stage in Hyperspace Lumiose." — contrasted
with the same page's characterization of Legends: Arceus as "uniquely
within the core series" trade-free. Z-A has an in-game Porygon trade, so
its trade-evolution details are left as real trades, not curated away the
way PLA's are. Milotic is the one exception — genuinely not obtainable
pre-evolved in Z-A — so its Beauty/Prism-Scale pair (Prism Scale confirmed
obtainable via Side Mission 160, "Feebas's New Friends") is added to
`MILOTIC_BEAUTY_PLUS_PRISM_SCALE_GAMES` for `legends-za` too.

**Crabrawler → Crabominable gains a second method, Gen IX onward.**
Sun/Moon/USUM keep the Mount Lanakila level-up method; Bulbapedia
"Crabrawler (Pokémon)", verbatim: "In [Sun, Moon, Ultra Sun, and Ultra
Moon], Crabrawler evolves into Crabominable when leveled up at Mount
Lanakila. In Scarlet and Violet, Crabrawler evolves when exposed to an Ice
Stone." Rendered as an additional stage rather than a replacement. This is
why the Legends: Z-A evolution sweep pins at **364** lines, not 363: Gen
9's wider species cap includes this extra Ice Stone detail that Gen 8's cap
excluded (Crabrawler and Crabominable are both Gen VII species; the Ice
Stone detail itself is tagged `scarlet-violet`, gen 9).

Scarlet/Violet's own evolution sweep is pinned at **730** transitions (0
unknown-kind); Legends: Z-A's is pinned at **364** (0 unknown-kind, per the
Crabrawler fact above).

### Regional-form caveats (Scarlet/Violet: 40 species; Legends: Z-A: 15)

Regional-form caveats generalized from a single-set-per-game table
(`src/lib/forms.ts`) to a per-game `FormSet[]` list. Bulbapedia's
"Terarium" article (The Indigo Disk's Blueberry Academy facility), quoted
verbatim (re-fetched 2026-09-13 after an earlier draft had silently
inserted an "and" and dropped the sentence's own trailing clause): "Each
biome has different climates, ecosystems, and wild Pokémon, even including
foreign regional form Pokémon such as Alolan Exeggutor, Galarian Slowpoke,
Hisuian Qwilfish, and first partner Pokémon." — so Alolan, Galarian and
Hisuian forms, on top of Paldea's own, are genuinely catchable in
Scarlet/Violet.

Independently re-derived for this report against the four fixture files
(`src/data/forms/{paldea,hisui,galar,alola}-form-species.json`) intersected
with `scarlet-violet-availability.json`'s 733-id set: **paldea 2 + hisui 16
+ galar 8 + alola 15 = 41 memberships across 40 distinct species** (Meowth
#52 is in both galar and alola). The galar figure is
availability-scoped (**8**), not dex-file-scoped (**5**) — a species can be
available in Scarlet/Violet via National Dex transfer without being a
member of any of SV's three regional dexes; computing the intersection
against the dex files instead of `existsInGame`/availability silently
undercounts.

**Alolan-form caveat closes a gap shipped since M12.** Alolan forms have
been obtainable in every mainline Alola game since Generation VII with zero
caveat modelled at all — this milestone's review round added
`alola-form-species.json` (18 ids, from PokeAPI varieties intersected with
the Alolan-form candidate dex union, cross-checked against the Bulbapedia
fixture below) and wired `sun`/`moon`/`ultra-sun`/`ultra-moon` into
`REGIONAL_FORM_CAVEAT_GAMES`.

**Legends: Z-A's caveat set (15 species across three sets)**, computed as
(lumiose-city union hyperspace) intersected with each form set: alola 4
(Raichu 26, Meowth 52, Persian 53, Marowak 105), galar 8 (Meowth 52,
Slowpoke 79, Slowbro 80, Farfetch'd 83, Mr. Mime 122, Slowking 199,
Yamask/Runerigus 562, Stunfisk 618), hisui 4 (Qwilfish 211, Sliggoo 705,
Goodra 706, Avalugg 713) — 15 distinct species (Meowth is the only species
in two sets); no Paldean overlap (0 of the 2 Paldean-form species are in
Z-A's dex).

### Regional-forms fixture, re-derived 2026-09-13 (Bulbapedia "Regional form" rev 4624238)

`scripts/fixtures/regional-forms-2026-09-13.json` replaces the 2026-09-12
capture, re-run in full across all four regions (the earlier capture only
covered Hisui/Galar). A live re-fetch (`action=query&prop=revisions`)
confirmed revid **4624238** is still the current revision (parentid
4622556, unchanged since the earlier capture) — a genuine re-derivation
against the same still-current page, not a stale copy. Counts: **Alola 18,
Galar 19, Hisui 16, Paldea 2** — exact match, in each case, with the
corresponding `src/data/forms/*.json` file's own id set.

### Bulbasaur is Lumiose #148

An early assumption used Bulbasaur as a "not in Legends: Z-A" example, the
way Legends: Arceus uses classic-starter callbacks. It's wrong: Bulbasaur
is genuinely Lumiose City Pokédex entry **#148** (confirmed live, and
independently re-confirmed for this report against the seeded
`lumiose-city.json`) — the classic-starter-callback pattern extends to Z-A
too.

### Legends: Z-A Pokédexes (Lumiose City 232, Hyperspace 132)

`src/data/dex/lumiose-city.json` (232, PokeAPI `/pokedex/34`) and
`hyperspace.json` (132, PokeAPI `/pokedex/35`), region `kalos`. Union 364,
zero overlap (independently re-confirmed for this report). Cross-checked
against Bulbapedia's two "List of Pokémon by <Lumiose|Hyperspace> Pokédex
number" pages — both pages reuse the **same** `{{rdex/Lumiose|...}}`
template name for their row markup (confirmed live, not a copy-paste typo
in this project's own parser), so `verify-dex.mjs`'s row parser matches on
that one template regardless of which page it's reading. Second/third
source: **pokemondb DOES have Legends: Z-A pages** — the slug is
`legends-z-a` (hyphenated): `pokedex/game/legends-z-a` (232) and
`.../legends-z-a/mega-dimension` (132). The M15-B0 spike's "pokemondb has
no Z-A pages" finding was a 404 on the wrong slug (`legends-za`, no
hyphens) — corrected in M15-B1 once the real slug was found; both pages
are now wired as cross-check sources. Availability is a closed dex-union
(Bulbapedia: "Only Pokémon in the Lumiose Pokédex and the Hyperspace
Pokédex can be transferred into Pokémon Legends: Z-A.").

### Legends: Z-A moves (340/340/106) and the real-time schema

`src/data/moves/legends-za.json`: **340** base moves, from Bulbapedia's
"List of moves in Pokémon Legends: Z-A" table (columns: `#, Name, Type,
Category, Power, Duration, Cooldown, Frames (Wind-up, Exec.), Range (Min,
Max, Eff.)` — no accuracy, no PP; verbatim column set, confirmed live).
The full page carries **786** rows total: 340 base + 340 Plus (+1000,
`variant: "plus"`) + 106 Rogue (+2000, `variant: "rogue"`) — confirmed by
two independent parsers and pinned in a dated fixture
(`scripts/fixtures/legends-za-moves-2026-09-13.json`); only the 340
Standard/base rows are rendered (Plus/Rogue variants are a disclosed gap,
`caveats.zaMoves`).

- **Nihil Light** (#920) has no PokeAPI move at all — kept as a synthetic
  record (`pokeapiId: null`, `synthetic: true`) with its Bulbapedia
  citation rather than dropped or mismapped.
- **Mega Drain exists in Z-A only as a Rogue variant** (move id 2072, no
  base #72 at all) — an upstream fact about the Bulbapedia table, not a
  parsing gap.
- **Growth is Grass only under Z-A** (Normal everywhere else, including
  Scarlet/Violet) — the sole type deviation from mainline in the entire
  340-move table, modelled as a per-version-group `type` override.

### Legends: Z-A TMs (160) and the three cell-shift adjudications

`src/data/tms/legends-za.json`, TM01-TM160, from PokeAPI's `legends-za`
(tm01-107) and `mega-dimension` (tm108-160) machine records — disjoint by
construction, `dlc: "mega-dimension"` on the TM108+ slots. Cross-checked
against Bulbapedia's dedicated "List of TMs in Pokémon Legends: Z-A" list
page (160 `{{Tmlist/locZA|TM###|Move|Type|Category|Power|Cooldown|Wind-up|
Location|Price?}}` rows) and pokemondb's `legends-z-a/tms` (160 rows,
slot-only — its Power/Accuracy/PP columns are mainline values, never Z-A's
own). The move list (`legends-za.json`) is authoritative per the task
brief; three TM-page cells disagree with it and are recorded as named
adjudicated exceptions rather than silently normalized:

- **TM108 (Comet Punch)** — TM-page row reads Power/Cooldown/Wind-up
  30/15/6; the move list (id 4) says Duration=15, Cooldown=6, Wind-up=10.
  The TM page's "Cooldown" cell actually holds the move list's Duration
  value, and its "Wind-up" cell holds the move list's Cooldown value; the
  real Wind-up (10) doesn't appear on the TM row at all.
- **TM4 (Rock Smash)** — the identical shift pattern: TM-page
  Cooldown/Wind-up 8/6 vs. move list (id 249) Duration=8, Cooldown=6,
  Wind-up=10.
- **TM54 (Draco Meteor)** — a different shape: TM-page Cooldown=10
  (matches) but Wind-up=20, vs. move list (id 434) Duration=30, Cooldown=10,
  Wind-up=40 — the TM page's Wind-up is exactly half the move list's and
  matches none of its other columns.

### Legends: Z-A learnsets (4944 level-up / 11,159 TM rows)

`src/data/learnsets/legends-za.json`, seeded from every one of the 364 Z-A
species' own Bulbapedia page, `Game data / Learnset` section: level-up
block `{{learnlist/levelh/ZA|...}}` header + `{{learnlist/levelZA|Learn|
Plus|Move|Type|Category|Power|Cooldown|...}}` rows (the two leading
integers are the level the move is learned and the level its Plus variant
unlocks), TM block `{{learnlist/tmh/ZA}}` header + `{{learnlist/tmZA
|TM###|Move|Type|Category|Power|Cooldown}}` rows (6 params). Independently
recounted for this report directly against the committed JSON: **364**
species, **4944** level-up rows, **11,159** TM rows — exact match to the
commit message. `verify:learnsets` is the project's 14th gate, with its own
independent extractor, domain checks, pinned totals, and a live re-fetch
under its own cache key (distinct from the seeder's — otherwise the "live"
check never actually hits the network).

- **Rotom's TM section header is mistyped** on its own Bulbapedia page --
  it carries the level-up header template (`learnlist/levelh/ZA`) instead
  of the TM one, the one species in the whole corpus with this shape. The
  extractor parses learnset blocks by their **row** template (`tmZA`), not
  by header, specifically so Rotom's 30-move TM list isn't silently
  dropped; `verify-learnsets.mjs` asserts it's present and exactly the
  recovered 30-machine set.
- **Numeric levels can carry a version footnote** — a `{{tt|*|Version
  2.0.0 onwards}}`-style tooltip on the level number. The extractor strips
  the number first and keeps the footnote text as a separate `note` field.
- **Dragalge's page header claims Poison/Water**, but Dragalge is
  Poison/Dragon in every generation including PokeAPI's current data --
  recorded as a cited, left-alone disagreement (the header type has no
  bearing on the learnset rows themselves).
- **Base-form blocks only.** Bulbapedia lists alternate forms under the
  same dex slot as their base form, and their Z-A learnsets differ
  materially: e.g. Alolan Marowak's real Z-A learnset is 17 level-up / 48
  TM moves vs. base Marowak's 14/39. Affects both the 15 regional-form
  species in the Z-A dexes (Alolan/Galarian/Hisuian Meowth, Marowak,
  Qwilfish, etc. — see the regional-form caveat set above) and 5
  alternate-form species (Female Meowstic, Female Indeedee, Low Key
  Toxtricity, Hoopa Unbound, Eternal Flower Floette) — a documented
  species-level gap for M16, disclosed via `caveats.zaLearnsetBaseForm`.
- `MoveTable`'s `legends-za` path reads this dataset directly with **no**
  PokeAPI fetch at all — the verify key namespace for this gate
  (`verify:learnsets`) is entirely separate from every PokeAPI-backed
  `verify:moves`/`verify:tms` cache key, by design.

### Capabilities citations (verbatim, not paraphrased)

`PALDEA_CAPS` (`hasAbilities: true, hasTms: true, hasHeldItems: true,
hasHms: false, hasTrs: false`) — `hasHms: false` because HMs were removed
starting Generation VII (see `ALOLA_CAPS`); Scarlet/Violet's open-world
mount (Koraidon/Miraidon) replaces HM field moves. `hasTms: true` confirmed
against Bulbapedia's "List of TMs in Pokémon Scarlet and Violet" (229
distinct `{{Tmlist/loc9|...}}` rows, zero HM rows/templates anywhere on the
page). `hasTrs: false` confirmed against Bulbapedia's "TR" page, quoted
verbatim above under "Scarlet/Violet TMs".

`ZA_CAPS` (`hasAbilities: false, hasTms: true, hasHeldItems: true, hasHms:
false, hasTrs: false`) — Bulbapedia "Pokémon Legends: Z-A" → "Pokémon
mechanics", verbatim: "Abilities, breeding, and Eggs are not featured in
this game." (`hasAbilities: false`). Same page's "Features" section,
verbatim: "Unlike in Pokémon Legends: Arceus, held items, including
Berries, are present in the game." (`hasHeldItems: true` — the one
capability flip relative to `PLA_CAPS`). `hasTms: true` — Z-A ships the
160-TM roster described above. `hasHms`/`hasTrs: false` — neither
mechanic is mentioned for Z-A anywhere on Bulbapedia (HMs removed starting
Gen VII; TRs are the Sword/Shield-only mechanic).

### Flavor-text limitation (Scarlet/Violet and Legends: Z-A)

PokeAPI carries Scarlet/Violet-tagged Pokédex flavor text for only the
**120** Gen IX native species (#906-1025) — confirmed live. Every
earlier-generation species shown under Scarlet or Violet falls back to
another game's entry, and the detail page states which game's entry it's
showing (`caveats.flavorVersionFallback`, both locales: "No {game} Pokédex
entry exists in PokeAPI for this species; showing the {version} entry.").
Legends: Z-A has **zero** Pokédex flavor text in PokeAPI for any species --
its `flavorVersions: ["legends-za"]` is truthful (it is this game's own
version name) but never matches, so the same "any English entry" fallback
fires unconditionally for every Z-A species.

### Gate ordinals and counts, refreshed 2026-09-13

**Superseded by the "Gate ordinals and counts, refreshed 2026-09-15"
section under "M17 — Version exclusives" below**, which reflects the
current 17-gate state; this section is left as the historical record of
the 14-gate (M15) state.

`verify:all` now runs **14** gates (`verify:learnsets` added at position 7,
after `verify:moves` and before `verify:evolution`). Live counts from
`npm run verify:all`'s own PASS/FAIL summary: `history` 69, `dex` 341,
`sprites` 226, `stats` 264, `abilities` 3134, `moves` 5103, `learnsets` 71,
`evolution` 169, `tms` 429, `type-chart` 234, `capabilities` 697,
`dex-routing` 977, `availability` 161, `seeders` 235 — **12,110 checks
total**. `npm run verify:offline`: **3,369 checks run, 66 skipped**, with
skips confined to 9 network-dependent gates (`history` 2, `dex` 27,
`sprites` 2, `stats` 11, `abilities` 7, `moves` 2, `learnsets` 1,
`evolution` 8, `tms` 6); `type-chart`, `capabilities`, `dex-routing`,
`availability` and `seeders` skip nothing offline. Note: `availability`
reports **161** checks online but **160** offline — a 1-check delta not
counted in the "skipped" total above, since that one check is entirely
absent offline (not run-and-skipped-with-a-reason) rather than a
labelled skip.

## Forms: regional, partner, alternate, Mega/Primal, Gigantamax (M16)

Two new gates: **`verify:forms`** (validates `src/data/forms/registry.json`,
`gen{6,7,8,9}.json`, `overrides/legends-za.json`) and
**`verify:form-availability`** (validates `dex-forms.json`,
`mega-availability.json`, `gigantamax.json`, `form-evolutions.json`) —
`verify:all` goes from 14 to **16** gates. Data committed at `81f3ea0`
(M16-A/A2/B); runtime/UI at `9fe6e5a` (M16-C).

### Registry (195 forms)

`src/data/forms/registry.json` — a bare 195-row array, one row per
modeled form: **regional 58** (Alola 18, Galar 20, Hisui 16, Paldea 4),
**partner 2** (`pikachu-starter`/`eevee-starter`, Let's Go only),
**alternate 2** (Basculin White-Striped, a dex-list-driven non-regional
form; Basculegion's own row is not needed — see the M15 note this
milestone left unchanged), **mega 97**, **primal 2**
(`kyogre-primal`/`groudon-primal`), **gigantamax 34**. Every non-battle
slug (58+2+2 = 62) is exactly what `formsForGame` can ever return
(`src/lib/battle-form-guard.ts`'s `isBattleFormSlug` is checked
exhaustively against all 195 rows: 0 misses among the other 133
mega/primal/gigantamax slugs, 0 false positives among these 62).

**Mega/Primal scope rule (adjudicated).** A Showdown forme is admitted
into the registry when its id matches a `-mega`/`-mega-x`/`-mega-y`/
`-mega-z`/`-primal` **segment**, not merely a trailing suffix. Segment
matching is what legitimately admits `meowstic-male-mega`/
`meowstic-female-mega` (Showdown formes `M-Mega`/`F-Mega`) — real,
non-default PokeAPI varieties — bringing the live re-derived Mega/Primal
count to **97 mega + 2 primal**, not the 95 a planning-round message had
expected. Excludes CAP's `crucibellemega` (negative PokeAPI id).

**Mega/Primal ability rule (adjudicated).** Bulbapedia's species infobox
`abilitym`/`abilitym2` field is authoritative wherever present:
Absol-Mega-Z → **Sharpness** (Showdown wrongly copies the regular Mega's
Magic Bounce), Garchomp-Mega-Z → **Levitate** (not Sand Force),
Lucario-Mega-Z → **Aura Guard** (not Adaptability), Golisopod-Mega →
**Tough Claws**, Baxcalibur-Mega → **Thermal Exchange only** (dropping
Showdown's extra Ice Body). Where no `abilitym` field exists at all —
Heatran-Mega, Darkrai-Mega, Zeraora-Mega, Tatsugiri-Mega ×3, Zygarde-Mega,
Magearna-Mega ×2 — PokeAPI's empty ability array is its own ingestion
gap and Showdown's non-empty one is trusted instead. Every one of these
**14** pins is recorded, with the actual infobox line quoted, in
`scripts/fixtures/forms-ability-pins-2026-09-13.json` (`correctedFromShowdown`
for the 5 Showdown-wrong cases, `checkedNoAbilityFieldFound` for the 9
PokeAPI-gap cases, alongside a Meowstic-specific note); `verify-forms.mjs`
cross-checks the fixture's own values against a fresh live fetch, not
just its slug list.

**M18-5 (2026-09-15) — the 5 Showdown-wrong pins now survive a re-seed.**
`scripts/seed-forms.mjs` previously had no mechanism of its own to re-apply
the `correctedFromShowdown` pins above — a `npm run seed:forms` re-run
would silently regenerate the 5 rows' pre-correction values from whichever
upstream source (Showdown chain / PokeAPI-current) happened to resolve
them, relying entirely on `verify-forms.mjs`'s section 10 cross-check to
catch the regression after the fact rather than preventing it. The seeder
now applies a final override pass, `applyAbilityPinsOverride` (called from
`main()` right after `buildGenFiles` resolves gen9), which re-derives each
of the 5 pinned ability slugs from the fixture's own `citedAbility` field
(through the same `showdownAbilityNameToSlug` live-ability-index check
every other ability in the file goes through) and overwrites the row:
Absol-Mega-Z → `sharpness`, Garchomp-Mega-Z → `levitate`, Lucario-Mega-Z
→ `aura-guard`, Golisopod-Mega → `tough-claws`, Baxcalibur-Mega →
`thermal-exchange` (unchanged from the already-shipped values — see the
reproducibility note below). Each application is logged
(`abilityPinsApplied: [...]`); `gen9.json`'s on-disk shape is a bare
top-level array with no `_meta`/provenance object of its own to extend
without breaking every consumer that treats it as `Array<Row>`, so this
provenance is a console-log line, not a written field.
`scripts/lib/gen-config.mjs`'s `SHOWDOWN_SHA` constant is annotated with
the same 5 slugs and this pass, and is deliberately NOT bumped (would
re-open every OTHER generation's rollback data to chase 5 already-pinned
values). `verify-forms.mjs` gained a new section (16): a structural check
that the seeder still imports the fixture and calls the override function,
plus a direct unit-drive of the exported `applyAbilityPinsOverride`
against a synthetic Showdown-wrong row set (pinned values must come back
out) — independent of section 10's shipped-data cross-check, so deleting
the override pass fails the gate even if the committed `gen9.json` still
happens to carry the right values. Reproducibility: with a fully populated
`POKEAPI_CACHE_DIR` (no network fetch needed for any of the ~11k cached
entries this repo's cache already held), `npm run seed:forms` was run
twice; every `gen{3..9}.json` and both `overrides/*.json` files came back
byte-identical to the committed HEAD both times.

**Same milestone, coordinator amendment — `registry.json`'s `baseForm`
rows now also survive a re-seed.** The first reproducibility run above
also showed `registry.json` did NOT come back byte-identical: two
Gigantamax rows, `toxtricity-low-key-gmax` and `urshifu-rapid-strike-gmax`,
lost their committed `baseForm` field, because `buildBattleForms`'s
`BASE_FORM_OVERRIDES` map (which already derives `floette-mega`/
`meowstic-female-mega` correctly, inline, for mega-kind rows) was never
given entries for the two gigantamax rows. Rather than leave this as a
second gap, the seeder gained a second override pass in the same
milestone: `applyBaseFormPins` (called from `main()` right after the
registry array is assembled), which reads BOTH cited baseForm fixtures --
`scripts/fixtures/forms-baseform-2026-09-14.json` (floette-mega,
meowstic-female-mega) and `scripts/fixtures/forms-baseform-2026-09-15.json`
(the two gigantamax rows) -- the same two files `verify-forms.mjs` already
merges into its own `EXPECTED_BASE_FORM_ROWS` check -- and applies every
row they list directly to the registry, unconditionally. This makes the
fixtures themselves the single source of truth for all 4 `baseForm` rows
(rather than duplicating the same 4 slug→value pairs in a second,
hand-maintained map): confirmed idempotent for the 2 rows
`BASE_FORM_OVERRIDES` already derived (re-applying the identical value is
a no-op, logged as `(unchanged, already correct)`), and newly derives the
2 gigantamax rows (logged as `(none) -> <value>`). Each application is
logged (`baseFormPinsApplied: [...]`). `verify-forms.mjs` gained a
matching section (17): the same structural-check + unit-drive +
mutation-test pattern as section 16, driving the exported
`applyBaseFormPins` against a synthetic no-`baseForm` row set. Re-running
`npm run seed:forms` for real twice with both passes in place, stated
precisely: EVERY file the seeder writes, `registry.json` included, had
bytes equal to the committed HEAD blob both times -- `git hash-object
--no-filters <path>` matched `git rev-parse HEAD:<path>` exactly for each
file, both runs (`--no-filters` matters on this Windows checkout: with
`core.autocrlf=true`, a plain `git hash-object` silently applies a CRLF
clean filter before hashing, which can mask a real difference; the
seeder's own `writeOut`/`writeFileSync` never rewrites line endings --
it writes exactly the LF string it is given, matching what is already
committed). Separately, `git status --short` did at times flag
`registry.json` as modified even though its content hash matched HEAD --
a stale git index stat entry (an artifact of `core.autocrlf=true` plus
this working copy's own prior `git checkout --` calls), not a real
content diff; it clears on the next `git checkout --`/index refresh.
`git status --short -- src/data` is empty.

**`zaDebut` (base vs. Mega Dimension debut).** All 49 Legends: Z-A-era
Mega rows share `introducedVersionGroup: "mega-dimension"` regardless of
whether Bulbapedia documents them as base-Z-A or DLC-exclusive — that
shared tag is never the source for `zaDebut`. `zaDebut` is instead seeded
from its own independent per-species fixture,
`scripts/fixtures/forms-za-debut-2026-09-13.json` (`_meta.counts`:
`{"base":26,"megaDimension":23,"total":49}`), cross-checked live. The
field is not yet consumed by any resolver or UI component (see
HANDOFF.md's residual gaps).

**Per-gen data.** `gen6.json` (50 rows), `gen7.json` (70), `gen8.json`
(107), `gen9.json` (161) — each cumulative, pre-filtered to
`introducedGen <= gen`. Types/stats/abilities for gens 6–8 are seeded
from the same pinned Showdown SHA (`bb179fbf8449e3c31632bd56f671ffb4404fa6e7`)
the species-level gen data uses, and independently re-derived by
`verify-forms.mjs` (its own from-scratch chain walk, own cache keys —
see "Self-referential-gate lesson" below) rather than trusted from the
seeder's own snapshot. Gen 9 is asserted equal to PokeAPI's live current
data for every row, with an explicit `past_abilities` pin for the 5
documented Hisui formes whose hidden ability changes between gen 8 and
gen 9.

### Legends: Z-A Mega overrides (3 stat rows + 2 base-species rows)

`src/data/forms/overrides/legends-za.json`, sourced from
`data/mods/gen9legends/pokedex.ts` at the pinned Showdown SHA, verbatim
Bulbapedia stat/ability confirmation:

| Row | Stats (HP/Atk/Def/SpA/SpD/Spe) | Citation |
|---|---|---|
| Mega Starmie | 60/**140**/105/130/105/120 | "Starmie (Pokémon)", revid **4622692** |
| Mega Mawile | 50/**147**/125/55/95/50 | "Mawile (Pokémon)", revid **4610418** |
| Mega Medicham | 60/**140**/85/80/85/100 | "Medicham (Pokémon)", revid **4626133** |
| Medicham (base, #308) | 60/**84**/75/60/75/80 | same page, revid 4626133 |
| Meditite (base, #307) | 30/**56**/55/40/55/60 | "Meditite (Pokémon)", revid **4611117** |

`abilities: "none"` — quoted verbatim in the file's own
`abilitiesRuleCitation` (Starmie page, revid 4622692): *"This is due to
the absence of {{Abilities}} in this game, meaning that Mega Starmie
doesn't have access to {{a|Huge Power}}."* Every Mega/Primal form under
`legends-za` therefore resolves `abilities: []`, never the mainline
Mega's own ability alongside the compensating Attack buff — precisely
because the ability is gone, Mawile's and Medicham's Z-A Mega Attack sit
+42 and +40 above their mainline Mega values, and Mega Starmie, which
has no mainline counterpart at all (it debuts in Z-A), is documented by
Bulbapedia as carrying the same +40 compensation.
`verify-forms.mjs` asserts all 18 stat values verbatim against a fresh
fetch of the pinned mod file (not just row presence), plus a
byte-verbatim-substring check on every citation.

### Dex-list forms (24 dexes, 200 modeled form rows)

`src/data/forms/dex-forms.json`, sourced from all 24 Bulbapedia
"List of Pokémon by \<Region\> Pokédex number" pages (each dex's own
`{title, revid}` pinned in the file), parsed for **both** wikitext
syntaxes present on every one of those pages: the inline
`{{rdex/Region|...|iform=-Region|formname=Region Form}}` style (Gen IX's
Paldea/Kitakami/Blueberry lists) and the older
`{{MSP/N|id|Name|form=X}}` table-row + `<small>label</small>` style
(every other list) — a parser handling only one style silently drops
every row written in the other. 12 of the 24 dexes carry at least one
modeled form row: letsgo-kanto 18, original-alola 18, updated-alola 18,
galar 50, isle-of-armor 19, crown-tundra 20, hisui 19, paldea 4,
kitakami 2, blueberry 16, lumiose-city 8, hyperspace 8 — **200 modeled
(non-`"base"`) rows** across **191** species entries, the figure
`verify-form-availability.mjs` pins per-dex in `PINNED_COUNTS` and
asserts in total (`totalIndependent === 200`), independently re-parsed
from the frozen fixtures and then cross-checked against the shipped
file. The top-level `extra` block adds the 2 Partner Pikachu/Eevee rows
that no dex list carries, for **202** modeled form entries overall.
Each species entry is `{rows: string[], primary: string}` — `rows`
lists every form of that species the dex itself carries, including
`"base"` whenever the base form is a member of that dex (and omitting it
when it is not: Hisuian Growlithe is the *only* row in the Hisui list).
`primary` names the dex's own default/displayed slug per decision F3
(e.g. Galarian Meowth is `primary` in the Galar list, whose `rows` also
carry `"base"`, `meowth-alola` and `meowth-gmax`). The Unovan
`darmanitan-zen` slug was removed as a dangling reference (no registry
row/gen data/label/sprite ever backed it — Unovan Zen Mode stays
unmodeled, M16b backlog; Galarian Zen Mode is a real, modeled
`darmanitan-galar-zen` row).

**`unmodeled` backlog (21 dexes).** The same file's `unmodeled` field
records every Bulbapedia dex-list form row this milestone deliberately
did not model, keyed by dex, each `{speciesId, label, formCode}` —
e.g. `original-sinnoh` lists Burmy/Wormadam's three Cloaks, Cherrim's
Overcast/Sunshine Forms, Shellos/Gastrodon's West/East Sea, and Unown's
28 letter forms verbatim by their own Bulbapedia label text. See
HANDOFF.md's M16b backlog for the full cross-dex species list compiled
from these labels.

### Mega/Primal availability (92 stones, per-game rosters)

`src/data/forms/mega-availability.json`. Roster: Bulbapedia "Mega Stone"
master table, **revid 4626376** — 92 stones / 86 species (one species,
Rayquaza, Mega Evolves with no stone at all — Dragon Ascent instead,
cited "Rayquaza (Pokémon)" revid 4623234). **Per-game availability is
adjudicated from all 92 individual stone articles' own
`{{ItemAvailability/head|items}}`/`{{ItemAvailability/keyhead|items}}`
templates**, not the master table (which is a roster index only) — the
master table's own debut split is `debutCounts: {XY: 30, ORAS: 17,
ZA: 26, MD: 19}` (adds to the 92-stone roster across four debut waves).
Per-game slug-array lengths (each slug is one available Mega/Primal
form, so a species with multiple formes under one stone, or a stone
usable in multiple games, contributes once per game it's actually
obtainable in): X 23, Y 23 (`exclusiveCounts: {x: 4, y: 4}` — 4
X-exclusive and 4 Y-exclusive stones, ORAS has **zero** version
exclusives despite Cameruptite/Sharpedonite carrying split per-game rows
— split rows are not automatically exclusivity), Omega Ruby 49, Alpha
Sapphire 49, Sun 22, Moon 22 (see the Diancite adjudication below),
Ultra Sun 49, Ultra Moon 49, Let's Go Pikachu 15, Let's Go Eevee 15,
Legends: Z-A 98 (every mega/primal slug obtainable in Z-A except Mega
Rayquaza, recorded separately — see below); `championsStoneCount: 81`.
Mega Dimension-exclusive stones (Diancite, Mewtwonite X, Mewtwonite Y)
are flagged `mysteryGift: true`, not surfaced separately in the UI.

**Sun/Moon adjudication (21 → 20 *stones*, Diancite).** Two different
measures are in play in this section: the per-game **slug-array lengths**
quoted above (which include the two Orb-driven Primal slugs, so Sun/Moon
read 22) and the **roster-only unique-stone counts** that
`verify-form-availability.mjs` pins (Blue Orb/Red Orb excluded, so
Sun/Moon read 20 and Ultra Sun/Ultra Moon read 47). This adjudication is
about the stone count. A first-pass parser's "is this table cell
non-in-game" check stripped `[[#Distribution|Event]]` and
`''[[Trade]]''` markup but not the `<br>` between them on Diancite's row,
leaving the cell non-empty and scoring it as ordinarily obtainable. The
correct value is **20**, confirmed three independent ways: the Mega
Stone article's own Sun/Moon event table is a separate 27-row table
(47 [Ultra Sun/Moon] − 27 = 20); and Diancie is not a member of any
Alola-region Pokédex, matching the article's own prose, verbatim: "In
{{pkmn|Sun and Moon}}, only the Mega Stones for Pokémon in the [[List of
Pokémon by Alola Pokédex number in Pokémon Sun and Moon|Alola Pokédex]]
can be purchased."

**Primal Reversion adjudication.** Kyogre/Groudon's Blue Orb/Red Orb
have no stone at all, so a mega-availability seeder that only iterates
the 92-stone roster silently drops them. Wired in directly from their
own Bulbapedia pages/Blue Orb/Red Orb articles — Omega Ruby, Alpha
Sapphire, Sun, Moon, Ultra Sun, Ultra Moon, and Legends: Z-A's Mega
Dimension.

**Rayquaza (no stone).** Recorded in the file's standalone `rayquaza`
block, not the per-game `games` arrays: `{slug: "rayquaza-mega", games:
["omega-ruby","alpha-sapphire","sun","moon","ultra-sun","ultra-moon","legends-za"],
dlc: "mega-dimension"}`, cited "Rayquaza (Pokémon)" revid 4623234,
verbatim: *"Rayquaza can [[Mega Evolution|Mega Evolve]] into '''Mega
Rayquaza''' if it knows {{m|Dragon Ascent}}, but only if it is not
holding a [[Z-Crystal]]. Mega Rayquaza was introduced in {{g|Omega Ruby
and Alpha Sapphire}}."* and "Mega Evolution" revid 4627711
(per-generation availability template showing ORAS + SM/USUM + Mega
Dimension, not base Legends: Z-A) — Mega Rayquaza is confirmed
**Mega-Dimension-only** within Legends: Z-A, not available in base Z-A.

**Heatranite (the 88 vs. 89 Z-A-inclusive roster-count question).** The
correct Z-A-availability Mega Stone total is **89** (70 base-game + 19
Mega Dimension) — the stone-count frame, against which Legends: Z-A's
98-slug array corresponds to 92 roster stones, 89 of them ordinarily
obtainable and 3 Mystery-Gift-only — not 88. The single stone
responsible: Heatranite's own Bulbapedia availability row is a combined
`{{gameabbrev9|ZA}}{{gameabbrev9|MD}}` cell sitting inside the ordinary
acquisition table (base-game *and* Mega Dimension), which a first pass
misread as Mega-Dimension-exclusive.

### Gigantamax (33 rows / 32 species)

`src/data/forms/gigantamax.json`, Bulbapedia "Gigantamax" **revid
4624145** — the article's own roster-section sentence is quoted
verbatim as the authoritative count (`rosterCountSource`): *"There are
32 species of Pokémon that are capable of Gigantamaxing, and there are
33 different Gigantamax forms."* — not the article's stale intro
sentence, which undercounts. Urshifu is the one species with two
Gigantamax rows (Single Strike Style, Rapid Strike Style) — the source
of the 33-forms/32-species delta. Toxtricity is the mirror case: one row
carrying two slugs (`toxtricity-amped-gmax`/`toxtricity-low-key-gmax`),
because each base forme keeps its own ability/stat block while
Gigantamaxed, rendered once and counted once per the article's own
framing (verbatim: *"{{p|Urshifu}} has two Gigantamax forms depending on
its form (though {{p|Alcremie}} and {{p|Toxtricity}} have one Gigantamax
form regardless of their form)."*). Games: Sword/Shield only, no Isle of
Armor/Crown Tundra additions. Eternatus's Eternamax is explicitly
excluded (`eternamaxExclusion`, cited "Eternamax" revid 4484741,
verbatim: *"Unlike [[Dynamax]] or [[Gigantamax]], the transformation is
unobtainable to the player, but appears when {{m|Eternabeam}} is
used."*) — not a Gigantamax form at all. Gigantamax changes no
type/stat/ability (only size, and the unmodeled G-Max Move access) and
is gated per-**form**, not per-species (Bulbapedia, "Meowth (Pokémon)"
revid 4626291, verbatim: *"Some Kantonian Meowth are capable of
Gigantamaxing."* — the Alolan and Galarian rows carry no such sentence,
and `gigantamax.json` holds no Alolan/Galarian Meowth slug).

**M18-2 (2026-09-15):** `battleFormsForGame`'s old gate — render the
Gigantamax section only when the active form is `"base"` — was itself
wrong for the one species pair the article's own two-rows-for-one-
species framing already flagged above: Urshifu's two rows are
documented as *"two Gigantamax forms depending on its form"* (Single
Strike Style stays attached to the species default, Rapid Strike Style
to its own alternate form), and Toxtricity's single two-slug row must
resolve on BOTH the Amped/base page and the Low Key page, not just the
former. Fixed by giving `urshifu-rapid-strike-gmax` and
`toxtricity-low-key-gmax` a registry `baseForm` (`"urshifu-rapid-strike"`
and `"toxtricity-low-key"` respectively — same convention as
`floette-mega`/`meowstic-female-mega`'s `baseForm`, citations in
`scripts/fixtures/forms-baseform-2026-09-15.json`, sourced from the
already-frozen `scripts/fixtures/gigantamax-2026-09-13.json`) and
replacing the blanket `activeFormSlug === "base"` guard with per-row
matching: a `gigantamax.json` row now renders iff any of its `slugs`
resolves to a registry row whose `baseForm ?? "base"` equals the active
form slug. `urshifu-single-strike-gmax`/`toxtricity-amped-gmax` carry no
`baseForm` (species default, unchanged), and no Meowth/Pikachu/Eevee
regional or partner slug carries one either, so their pages still show
nothing. A regression snapshot of every (species, game, form) key with
a mega/gigantamax registry row, taken at HEAD before this change
(`scripts/fixtures/battle-forms-snapshot-2026-09-15.json`, 10,032 keys),
pins that exactly 6 keys changed: Urshifu's base page under
Sword/Shield (loses `urshifu-rapid-strike-gmax`) and its
`urshifu-rapid-strike` page under Sword/Shield (gains it), and
Toxtricity's `toxtricity-low-key` page under Sword/Shield (gains
`toxtricity-low-key-gmax`).

### Form-evolutions (99 cited rows, 31 disclosed as `inferred`)

`src/data/forms/form-evolutions.json` — re-read at the end of this
write-up per its own live-updating header. Current state:
**`rowCount: 99`**, matching the actual row array length exactly.
Sourced from Bulbapedia species pages' own evolution-data (Evobox)
templates plus dedicated per-mechanic pages (Yamask, Runerigus, Eevee,
Thunder Stone, Stantler, Qwilfish), cross-checked against PokeAPI
`/evolution-chain/{id}` for identity (never for the per-form gating
itself, which PokeAPI cannot express).

**Row convention** (`formConvention`, quoted verbatim from the file):
*"from.form ABSENT means the base form, and only the base form — this is
the one place an omission carries meaning. to.form is REQUIRED to be
explicit (a real region key, or the literal string "base") on every row
whose child species has ANY modeled form anywhere in dex-forms.json; the
runtime must never guess/default a child form from dex primacy."* Region
keys used: `alola`, `galar`, `hisui`, `paldea`, `white-striped`,
`partner`, `base`. **5 rows** carry `to: null` with `cannotEvolve: true`
— forms that cannot evolve at all in the games listed: Partner Pikachu
(`fe-067`), Partner Eevee (`fe-068`, both keyed on the form's own
PokeAPI `pokemonId` 10158/10159 rather than the species' ordinary
national id — the only way to say "this rule is about the Partner form
specifically" when the form shares its species' national id), plus
`fe-084`, `fe-093`, `fe-094`.

**`inferred` disclosure (31 of 99 rows, quoted from the file's own
`inferredRowsNote`):** *"Every row below carries inferred: true — its
games/method were extended (or, for the suppression rows, added) past
what a Bulbapedia citation directly states, on the reasoning given in
'inferred'."* Each of the 31 rows also carries a `note` field with its
specific reasoning — most commonly extending an unbranched, undisputed
mechanic to Let's Go Pikachu/Eevee or Legends: Z-A on the grounds that
the species is a member of that game's own dex and no game-specific
override exists on Bulbapedia to contradict the extension (e.g. `fe-002`
Sandshrew → Alolan Sandslash's Ice Stone method, extended to Let's Go
Pikachu/Eevee since Alolan Sandshrew is a `letsgo-kanto`-dex species
with no Let's-Go-specific override found). The 31 ids: fe-002, fe-003,
fe-004, fe-005, fe-006, fe-008, fe-012, fe-013, fe-015, fe-017, fe-019,
fe-026, fe-027, fe-028, fe-029, fe-032, fe-037, fe-039, fe-054, fe-056,
fe-057, fe-058, fe-063, fe-064, fe-069, fe-069b, fe-079b, fe-085, fe-086,
fe-091, fe-092 (list re-derived from `inferredRows`/the per-row
`inferred` flag at write time — treat the file's own fields as the
source of truth for any future recount).

**Z-A trade evolutions — deliberately left open, not inferred.**
`fe-029` (Slowpoke → Slowking, trade holding King's Rock) and `fe-063`
(Scyther → Scizor, trade holding Metal Coat) both had `legends-za`
removed from their `games` array during this milestone. `fe-063`'s own
`inferred` reasoning records why: Scizor's Z-A availability entry names
no method at all, and Bulbapedia's "Trade" article (revid 4577839) never
mentions Legends: Z-A — whether ordinary trading works in Z-A at all,
or what (if anything) replaces it, is undetermined and is not guessed
at. Contrast **`fe-095`** (added this milestone): Scyther → Scizor's
**Legends: Arceus** leg does have a citable, PLA-specific override —
"Scyther (Pokémon)" revid 4615567, verbatim: *"In {{g|Legends: Arceus}},
Scyther evolves into Scizor when exposed to a Metal Coat."* — a real
item-use mechanic, not a trade, which is exactly why that leg is its own
row rather than an extension of `fe-063`.

### Adjudication rules summary (this milestone)

- **Mega/Primal scope**: segment match on `-mega`/`-mega-x/y/z`/
  `-primal`, not suffix/prefix — see "Registry" above.
- **Mega/Primal abilities**: Bulbapedia `abilitym`/`abilitym2` infobox
  field wins where present (Showdown is wrong 5 times); its absence
  means Showdown wins and PokeAPI's empty array is an ingestion gap (9
  cases) — see "Registry" above.
- **Z-A stats**: `mods/gen9legends/pokedex.ts` at the pinned SHA,
  cross-checked verbatim against 5 Bulbapedia stat tables (3 Mega, 2
  base-species) — see "Legends: Z-A Mega overrides" above.
- **Dex-list parsing**: both wikitext syntaxes on every page, always —
  see "Dex-list forms" above.
- **Stone-page parsing, incl. the Event/Trade cell rule**: per-stone
  `{{ItemAvailability/head|keyhead}}` templates are authoritative over
  the master roster table; an Event/Trade-only cell must have its
  connecting `<br>` stripped before an emptiness test, or it silently
  scores as ordinarily obtainable (the Sun/Moon Diancite bug) — see
  "Mega/Primal availability" above.
- **Form-evolution citation rule, incl. the `inferred` flag disclosure**:
  every row needs a Bulbapedia citation; a row whose `games`/`method`
  extends past what that citation directly states is flagged
  `inferred: true` with its own reasoning `note`, never silently folded
  in as if fully cited — see "Form-evolutions" above.
- **Sun/Moon Diancite**: 21 → 20, the `<br>`-spanning Event/Trade cell
  bug — see "Mega/Primal availability" above.
- **Heatranite**: the Z-A-inclusive roster total is 89, not 88 — a
  combined ZA+MD availability cell misread as MD-only — see "Mega/Primal
  availability" above.
- **Rayquaza**: Mega Rayquaza is Mega-Dimension-only within Legends:
  Z-A, confirmed against the "Mega Evolution" master availability
  template (revid 4627711), not base Z-A — see "Mega/Primal
  availability" above.
- **Toxtricity — one Gigantamax form, two slugs**: Bulbapedia documents
  a single Gigantamax form regardless of Amped/Low Key form, rendered
  once per the species (not once per slug) in `battleFormsForGame` — see
  "Gigantamax" above.

### Form/mechanic labels (17 keys, pt-BR)

`src/data/forms/labels.json`, live Bulbapedia MediaWiki-API fetches made
2026-09-13 (UA `DefinitiveDex/M16 (contact: s0ckzz@gmail.com)`). Every
`pt` string is a verbatim wikitext quote from the cited revision's own
`|pt_br=` (or, per the disclosed fallback rule, `|pt=`/no line at all)
"In other languages" table row — never a hand-invented translation.
Sixteen of the 17 keys are reachable from a registry row's `label.key`:
12 form/breed/mode keys and the 4 mechanic-term keys (`megaEvolution`,
`megaEvolutionZ`, `gigantamax`, `primalReversion`) off the 97 mega / 2
primal / 34 gigantamax rows. The seventeenth, `regionalFormGeneric`, is a
UI-composed fallback label with no row of its own, per `labels.json`'s
own `_meta` note.

| Key | en | pt (verbatim cited, or fallback) | Source revid |
|---|---|---|---|
| alolanForm | Alolan Form | Forma de Alola | "Alolan form" 4626742 |
| galarianForm | Galarian Form | Forma de Galar | "Galarian form" 4627212 |
| paldeanForm | Paldean Form | Forma de Paldea | "Paldean form" 4628553 |
| hisuianForm | Hisuian Form | *English fallback* — no `pt_br=` line at all | "Hisuian form" 4627165 |
| regionalFormGeneric | Regional Form | Forma regional | "Regional form" 4624238 |
| whiteStripedForm | White-Striped Form | Listras Brancas | "Basculin (Pokémon)" 4626363 |
| bloodmoon | Bloodmoon | Lua Sangrenta | "Ursaluna (Pokémon)" 4621568 |
| combatBreed | Combat Breed | Espécie de Combate | "Tauros (Pokémon)" 4610375 |
| blazeBreed | Blaze Breed | Espécie Labareda | "Tauros (Pokémon)" 4610375 |
| aquaBreed | Aqua Breed | Espécie Aquática | "Tauros (Pokémon)" 4610375 |
| partnerPikachu | Partner Pikachu | *English fallback* — page has only a European `pt=` line | "Partner Pokémon (Let's Go...)" 4619943 |
| partnerEevee | Partner Eevee | *English fallback*, same page | 4619943 |
| zenMode | Zen Mode | Modo Zen | "Darmanitan (Pokémon)" 4610781 |
| megaEvolution | Mega Evolution | Megaevolução | "Mega Evolution" 4627711 |
| megaEvolutionZ | Mega Evolution Z | Megaevolução Z | "Mega Evolution" 4627711 |
| gigantamax | Gigantamax | **Gigamax** | "Gigantamax" 4624145 |
| primalReversion | Primal Reversion | Reversão Primitiva | "Primal Reversion" 4618267 |

**Disagreement with the original brief:** the brief assumed the pt-BR
Gigantamax term would be a cognate ("Gigantamax"); the live-fetched
revision's actual `|pt_br=` value is **"Gigamax"** — recorded verbatim as
found, not corrected toward the assumption. **English-fallback rule**
(per M14/M15 precedent, restated in `labels.json`'s own `_meta`): when a
cited Bulbapedia page has no `|pt_br=` line at all, `pt` falls back to
the English proper noun rather than inventing a translation —
`hisuianForm`, `partnerPikachu` and `partnerEevee` all take this path,
confirmed live (no Portuguese "In other languages" entry of any kind for
Hisuian form; only a generic European `|pt=` line, not `|pt_br=`, for
the Partner Pokémon page).

## M16b — Alternate and battle-only formes with distinct data

Data landed at `f394eea` (M16b-A/B); the resolver/runtime layer landed at
`a60401d` (M16b-C, after four Opus review rounds) — see `docs/HANDOFF.md`'s
M16b session record for the full incident history. Every dataset below
extends the M16 forms layer (`src/data/forms/registry.json`,
`gen{3..9}.json`) rather than replacing it; row/field counts are
re-verified live against the committed files as of `a60401d`.

### Registry additions (270 rows total, +75 over M16's 195)

`src/data/forms/registry.json` — **270 rows**: regional 58, partner 2,
**alternate 77** (55 non-battle-only + 22 `battleOnly: true`), mega 97,
primal 2, gigantamax 34. `battleOnly: true` now appears on **23** rows
total (the 22 new `kind: "alternate"` battle-only rows plus the
pre-existing M16 regional row `darmanitan-galar-zen`) — any "battle forms"
query must key on `battleOnly`, never on `kind`.

**Classification rule (adjudicated, M16b-0 spike + Opus review).** Every
PokeAPI non-default variety not already in the registry is `alternate` if
its (types, stats, ability-slot-triples) differ from the species default
**or** PokeAPI's `pokemon-form.is_battle_only` is true with a distinct
sprite (the mechanical rule in the plan's G1 undercounted battle-only
formes with identical data — Mimikyu Busted, Cramorant Gulping/Gorging,
Morpeko Hangry — until this clause was added); `battleOnly: true` marks the
in-battle-transformation subset. Corrected population: **alternate 53
non-battle + 22 battleOnly = 75 new rows**, cosmetic **35** (up from the
spike's naive 27 — Minior's 6 non-red core colours and Zygarde's 2
ability-variant duplicates fold in here), on top of 131 total PokeAPI
non-registry-non-default varieties (326 non-default varieties − 195 already
in the M16 registry).

**Minior collapse (Bulbapedia "Minior (Pokémon)" revid 4621989):**

> `It is normally in its '''Meteor Form''', but when its [[HP]] is below half, its core becomes exposed.`

The seven Core-colour rows carry identical stats/types/abilities and are
modeled as **one** `minior-red` `battleOnly` row (`cosmeticVariants`: the
other six colour slugs), not seven. **Direction trap:** PokeAPI's default
variety is Meteor Form, but Showdown's plain `minior` key at the pinned SHA
holds the *Core* stats (`otherFormes: ["Minior-Meteor"]`) — Minior is the
sole reversal among all 22 battle-only pairs checked (Wishiwashi, Aegislash,
Darmanitan, Palafin, Eiscue, Morpeko, Castform ×3, Cramorant ×2, etc. all
agree with PokeAPI's direction). `forms-battleonly-direction-2026-09-14.json`
pins the direction for all 23 `battleOnly` rows, not just the stat values,
specifically to catch a Minior-shaped reversal.

**Zygarde:** `zygarde-10` merges what PokeAPI records as two
ability-variant rows (`zygarde-10`/`zygarde-10-power-construct`, identical
stats/types, differing only Aura Break vs. Power Construct) into one
registry row listing both non-hidden abilities; `zygarde-50-power-construct`
(ability-only difference from the species default) is dropped as the base
species, not a forme.

**Gimmighoul Roaming** is `alternate`, not cosmetic as the plan's G1
originally assumed — it differs on both stats and ability:

```
roaming   45/30/25/75/45/80   ability: run-away
chest     45/30/70/75/70/10   ability: rattled
```

**`greninja-battle-bond` / `rockruff-own-tempo`** are `alternate` with
`visuallyIdentical: true` (same sprite as the base; the difference is the
ability only) — Bulbapedia treats both as distinct internal forms
("Greninja (Pokémon)" revid 4628688; "Rockruff (Pokémon)" revid 4619727),
so they are modeled rows, but the UI must not render a duplicate sprite
tile for them.

**Six new optional registry fields** (M16's registry had none of them):

- `formId` (1 row) — `cherrim-sunshine` (`10038`). Species 421 has exactly
  one PokeAPI *variety*; Sunshine Form is a `pokemon-form`, addressed by
  its own form id, not a second variety — `/pokemon/cherrim-sunshine` does
  not exist.
- `baseForm` (2 rows, M16b-C) — `floette-mega` → `"floette-eternal"`.
  Bulbapedia ("Floette (Pokémon)" revid 4624206, verbatim): *"Floette has
  five [[#Form data|forms]], each named for the color of its flower:
  '''Red Flower''', '''Yellow Flower''', '''Orange Flower''', '''Blue
  Flower''', and '''White Flower'''. A particular Floette also has a
  unique sixth form named '''Eternal Flower''', which first appeared in
  {{g|X and Y}} but was not legitimately obtainable until {{g|Legends:
  Z-A}}. Unlike regular Floette, it is not known to evolve into or from
  any other Pokémon, but can [[Mega Evolution|Mega Evolve]] into '''Mega
  Floette''' using the [[Floettite]]. Mega Floette was introduced in
  Pokémon Legends: Z-A."* Mega Floette attaches only to Eternal Flower Floette,
  never the five colour Floette; `meowstic-female-mega` →
  `"meowstic-female"` (added at M16b-C alongside the resolver fix that
  reads this field — see "Reviewer-forced corrections" in
  `docs/HANDOFF.md`; Bulbapedia documents `meowsticfmega`/`meowsticmmega`
  as gender-specific Mega Meowstic formes, so each must attach to its own
  gender's base form, not the species generically). Both rows and the
  rule that consumes them are cross-checked against a dedicated fixture,
  `scripts/fixtures/forms-baseform-2026-09-14.json`.
- `cosmeticVariants` (1 row) — `minior-red` lists its six sibling colour
  Cores (see above).
- `dataIdentical` (4 rows: `mimikyu-busted`, `cramorant-gorging`,
  `cramorant-gulping`, `morpeko-hangry`) and `dataIdenticalExcept` (1 row:
  `cherrim-sunshine` → `["legends-arceus"]`) mark battle-only rows with no
  types/stats/abilities delta from their base, scoped per-game where the
  identity doesn't hold everywhere — see the Legends: Arceus override
  below.
- `visuallyIdentical` (2 rows) — `greninja-battle-bond`,
  `rockruff-own-tempo`: modeled rows whose sprite is the base form's, so
  the UI must not render a duplicate tile for them (see above).

**Ability-derivation rules (adjudicated):**

- **Hidden Abilities do not exist before Generation V** — `buildGenFiles`
  now strips any `H`-slot ability for `gen < 5`, closing a defect where
  `gen4.json`'s Wormadam cloaks (species 413) carried Overcoat as a Gen IV
  hidden ability; `gen3.json`/`gen4.json` are gated to assert zero
  `isHidden: true` rows anywhere, not just on the pre-M16b population.
- **A `battleOnly` forme's gen-9 abilities are forced to the Showdown chain
  value, never PokeAPI's current (species-mirroring) list**, via
  `FORCE_SHOWDOWN_ABILITIES_ALL_GENS` — closing a defect where
  `darmanitan-zen`/`darmanitan-galar-zen` briefly carried Standard Mode's
  Sheer Force/Gorilla Tactics alongside Zen Mode at gen 9. 21 of the 23
  `battleOnly` rows already agreed with the Showdown chain before this
  fix; 2 (both Darmanitan Zen rows) needed it.
- **Showdown's slot `S` (its special/event ability slot) is allow-listed,
  not blanket-merged.** `SLOT_S_ALLOWLIST`/`VF_SLOT_S_ALLOWLIST` (seeder
  and gate, independently declared) admits it only for `zygarde-10`
  (Bulbapedia: "Aura Break or Power Construct" is a genuine two-non-hidden-
  ability presentation). `basculin-blue-striped` was found leaking an
  undeclared slot-`S` "Reckless" into `gen5.json` — Bulbapedia ("Basculin
  (Pokémon)" revid 4626363, verbatim): *"Blue-Striped Basculin initially
  had access to another set of Abilities in {{game|Black and White|s}},
  which is the same as Red-Striped Basculin's (having Reckless instead of
  Rock Head). However, a Blue-Striped Basculin available in an [[in-game
  trade]] in Pokémon White has the Ability Rock Head."* and *"Starting
  with {{B2W2}}, Blue-Striped Basculin's first Ability was changed to Rock
  Head."* — Reckless was Black/White-only and *replaced* Rock Head, not an
  extra fourth ability; it is dropped from `gen5.json`, which now reads
  Rock Head / Adaptability / Mold Breaker(H) only, matching PokeAPI's
  `past_abilities` for generation-v.
- **Mega/Primal ability rule** (M16, restated): Bulbapedia's `abilitym`
  infobox field wins where present. Unchanged this milestone.

**Labels (63 new M16b keys: 57 cited, 6 confirmed-absent).**
`labels.json` grows from M16's 17 keys to **80** real keys (83 including
the file's three provenance-comment entries, two of them added this
milestone). Of the 63 new M16b keys, **57** carry a
live-fetched Bulbapedia `pt`/`pt_br` citation; **6** are honest English
fallbacks, each with its own live-verified absence proof rather than a
stretched or wrongly-scoped citation: `femaleForm`/`ownTempoForm` (M16b-A
— no per-form language table exists at all on the relevant species pages)
and `tenPercentForme`/`completeForme`/`coreForm`/`unbound` (the latter
four reclassified during the M16b-C review rounds from a citation that
looked valid but wasn't species-agnostic — e.g. `tenPercentForme`'s only
attested Bulbapedia string is *"Zygarde Forma 10%"*, with the species name
baked in, and no bare "Forma 10%" exists anywhere on the page; `coreForm`
similarly had only a colour-specific `"Núcleo Vermelho"` on record, not a
Core-Form-in-general term). Three `zaVariant` entries (`smallSize`,
`largeSize`, `superSize`) carry the Legends: Z-A Pumpkaboo/Gourgeist
rename — `superSize.zaVariant` reads **"Jumbo Variety"**, not "Super
Variety" (Bulbapedia "Pumpkaboo (Pokémon)" revid 4611261).

**Independent re-derivation (both review rounds).** A from-scratch parser
of the pinned Showdown SHA (`bb179fbf8449e3c31632bd56f671ffb4404fa6e7`)
plus live PokeAPI, applying every rule above, found **0 diffs across all
270 registry rows × up to 7 generations (658 row-generations)** after the
fixes landed. `verify-forms.mjs`'s own offline banner now reads
"independent full Showdown chain re-derivation (gen3-9 types/stats/
abilities)" — gens 3–5 (46 rows: gen3 6 + gen4 16 + gen5 24, all newly
created this milestone) are content-gated for the first time, not merely
coverage-checked as in the first implementation pass.

### Per-generation form data (6 / 16 / 24 / 84 / 120 / 172 / 236 rows, cumulative)

`gen3.json` **6**, `gen4.json` **16**, `gen5.json` **24**, `gen6.json`
**84**, `gen7.json` **120**, `gen8.json` **172**, `gen9.json` **236** rows
(each cumulative, `introducedGen <= gen`, row counts confirmed live from
each file's own array length 2026-09-14). Gen 3–5 are the generations
M16b-A newly seeds (Deoxys and Castform debut in Gen III); gen 6–9 extend
M16's existing per-gen files with the 75 new registry rows.

**Cherrim / Legends: Arceus (the one game-scoped stat override outside
Legends: Z-A).** `src/data/forms/overrides/legends-arceus.json` — same
shape as `overrides/legends-za.json` — carries Cherrim Sunshine's PLA-only
stat block, Bulbapedia "Cherrim (Pokémon)" revid **4619731**, verbatim:

> `In [[Pokémon Legends: Arceus]] only, Sunshine Form has different base stats from Overcast Form (to account for the lack of {{a|Flower Gift}} due to the game not featuring {{Abilities}}). In all other games, Overcast Form and Sunshine Form have the same base stats.`

followed immediately (same wikitext block, no splicing) by the shipped
`statBlockQuote`, verbatim as stored (newline-separated, matching the
wikitext's own formatting):

```
{{BaseStats
|type=Grass
|HP=70
|Attack=90
|Defense=70
|SpAtk=87
|SpDef=117
|Speed=85}}
```

— **70/90/70/87/117/85** in Legends: Arceus vs. **70/60/70/87/78/85** in
every other game (`gen4.json`…`gen9.json` all carry the latter — the
override is a game-scoped layer on top of the per-gen data, not a
generation-layer change). `registry.json`'s `cherrim-sunshine` row was
corrected from a blanket `dataIdentical: true` (which would have told
M16b-C's UI Sunshine Form is always identical to Overcast, false under
Legends: Arceus) to `dataIdenticalExcept: ["legends-arceus"]`.

**Rotom's Gen IV typing.** Bulbapedia "Rotom (Pokémon)" revid **4628727**,
verbatim: *"In [[Generation IV]], Rotom had {{t|Ghost}} as its secondary
[[type]] regardless of its form."* — all five appliances are
Electric/Ghost at gen4, diverging to Electric/Fire/Water/Ice/Flying/Grass
from gen5 on (stats 50/65/107/105/107/86 unchanged across every
generation).

### Legends: Z-A alternate-form learnsets (26 form blocks, up from 16)

`src/data/learnsets/legends-za.json` — `species` array unchanged (364
entries); `forms` array **16 → 26** (+5 non-regional alt-forms:
`meowstic-female`, `indeedee-female`, `toxtricity-low-key`,
`hoopa-unbound`, `floette-eternal`; +5 Rotom appliances: `rotom-heat`,
`rotom-wash`, `rotom-frost`, `rotom-fan`, `rotom-mow`), closing the 5 Z-A
alt-form learnset gaps M16 left open and retiring
`caveats.zaLearnsetBaseForm` for all but the cases the field never covered
in the first place.

**Live M16 defect fixed: base Rotom's Z-A learnset.**
`{{learnlist/levelZA}}` rows carry a form-restriction tag at **field 8**
(`{{tt|*|Heat Rotom}}`, etc.) that M16's seeder discarded, so base Rotom's
shipped Z-A page showed all five appliance-exclusive moves at level 1.
Bulbapedia "Rotom (Pokémon)" revid 4628727, the five restricted rows,
verbatim:

```
{{learnlist/levelZA|1|10|Overheat|Fire|Special|130|10|{{tt|*|Heat Rotom}}|''}}
{{learnlist/levelZA|1|10|Hydro Pump|Water|Special|110|12|{{tt|*|Wash Rotom}}|''}}
{{learnlist/levelZA|1|10|Blizzard|Ice|Special|110|12|{{tt|*|Frost Rotom}}|''}}
{{learnlist/levelZA|1|10|Air Slash|Flying|Special|75|7|{{tt|*|Fan Rotom}}|''}}
{{learnlist/levelZA|1|10|Leaf Storm|Grass|Special|130|10|{{tt|*|Mow Rotom}}|''}}
```

Base Rotom's levelUp **19 → 14** rows, TM **30 → 27** rows (3 restricted
TM rows: TM050 Overheat / TM096 Hydro Pump / TM105 Blizzard), each
appliance form built as base + its own restricted row(s). Field 9 (a
`'''`/`''` quote wrapper) marks STAB-for-this-form-only, distinct from
field 8's form-restriction tag — the two are easy to conflate and only
field 8 gates which appliance a row belongs to. A second page anomaly is
handled directly: Rotom's Z-A **TM** section is mis-headed with the
`levelh` (level-up) template rather than `tmZA`'s own header, a Bulbapedia
authoring error the seeder's "recovered block" path detects and logs
rather than silently dropping the 27 TM rows.

**Content-gated, not count-only.** All 26 form blocks — the 16 M16
regional forms, the 5 new alt-forms, and the 5 Rotom appliances — are
compared move-by-move and TM-by-TM against a live re-parse
(`verify-learnsets.mjs`); an earlier pass compared row *counts* only,
which let a same-length move substitution ship silently (closed for all 26
blocks, including the Rotom appliances, which use a structurally different
derivation path — field-8 filtering plus the mis-headed-TM-block recovery
— and needed their own explicit sequence check).

**Shared-block indices confirmed from the page structure itself**, not
merely asserted: Toxtricity, Hoopa and Floette each have 2 level-up
headers but only 1 TM header (Low Key/Unbound/Eternal share their
counterpart's TM list); Meowstic and Indeedee have 2 of each. Every
index-1 choice is backed by the section heading immediately above the
block (e.g. Toxtricity `level[1]` ← "Low Key Form").

### Dex-list forms (24 dexes, 390 modeled rows, up from 200)

`src/data/forms/dex-forms.json` — **390** modeled (non-`"base"`) rows
across all **24** Pokédexes (up from M16's 200 across 12 form-bearing
dexes), independently re-parsed and pinned per dex in
`verify-form-availability.mjs`'s `PINNED_COUNTS`, which now covers all 24
dexes rather than the 12 that carried rows before M16b.

**Two parser defects found and fixed, both affecting Generation III:**

1. **Deoxys and Castform's Gen III `hoenn` dex rows were silently
   dropped.** Bulbapedia's *List of Pokémon by Hoenn Pokédex number in
   Generation III* (revid 4582017) carries these forme rows with a
   `form=` code and **no `<small>` label** (`{{MSP/3|386|Deoxys}} /
   |form=A / |form=D / |form=S`, and 351 `|form=S/R/H`). The parser only
   read labels from `<small>` tags, so all four Deoxys and all four Castform
   rows resolved to `label:"base"`, collapsed to a single `base` row, and
   were silently absent from both the modeled set **and** the `unmodeled`
   disclosure. Fixed by keying 386 off its `formCode` (A/D/S) and 351 off
   its `formCode` (S/R/H) whenever no `<small>` label exists; `hoenn` now
   carries **6** modeled rows (`base`/Deoxys-Attack/-Defense/-Speed,
   `base`/Castform-Sunny/-Rainy/-Snowy), added to `PINNED_COUNTS`.
2. **Unown's 25 letter-form rows in `original-johto`** carry the same
   `form=`-code-no-`<small>`-label shape and are correctly classified
   `cosmetic` once the formCode-aware branch exists.

**Floette's species-default row was misclassified `cosmetic`, leaving no
`base` row at all.** `slugFor`'s Floette branch matched Eternal Flower
explicitly, then fell through to `{class: "cosmetic"}` for every other
label including the unqualified "Red Flower" default row — unlike every
sibling species, which keeps its default as `base`. Consequence: three
dexes (`kalos-central`, `updated-alola`, `lumiose-city`) shipped
`670 → rows: ["floette-eternal"], primary: "floette-eternal"` — Floette's
X/Y and Ultra Sun/Ultra Moon pages would have defaulted to, and offered
only, Eternal Flower Floette, contradicting this same milestone's own
exclusion of Eternal Flower from those games (see the exceptions table
below). Fixed by mapping the unqualified/"Red Flower" row to `"base"`
before the cosmetic fallback; all three dexes now carry
`rows: ["base", "floette-eternal"], primary: "base"`.

**`unmodeled` backlog, reclassified.** 421 cosmetic / 46 cap / 76 excluded
rows (up from M16's smaller unmodeled population, growing with the Unown
and Floette reclassifications above plus the newly-parsed pre-Gen-VIII
dexes). `cap` = species 25 (Pikachu) only; `excluded` = 493 Arceus / 649
Genesect / 773 Silvally / 890 Eternatus only (per-decision exclusions, not
data gaps).

### Availability exceptions (51 rows, 33 `verifiedNoExceptionNeeded` entries)

`src/data/forms/form-availability-exceptions.json` — its own `_schema`
states the rule this file exists to patch:

> This file patches PER-GAME facts on top of registry.json's
> introducedVersionGroup + a plain "introduced at or before this version
> group, within the same generation-ordering" rule. It exists because that
> plain rule is not sufficient in three ways: (1) a form can be excluded
> from an earlier game in the SAME Pokedex/generation as a later game that
> has it (Rotom appliances: Diamond/Pearl share Platinum's dex but do NOT
> have them); (2) a remake can carry a feature its own remade games lacked
> (BDSP has Rotom appliances and Giratina Origin; Diamond/Pearl did not);
> (3) one species has a different DEFAULT form per game within one
> generation (Deoxys, Generation III).

**Row kinds:** `excludeGames`, `includeGames`, `perGameDefault` (with
`defaults{gameId→slug|"base"}` and `onlyFormInGame`),
`introducedVersionGroupOverride` (with `correctedVersionGroup`) — plus a
`dlc` tag (below) and a `verifiedNoExceptionNeeded[]` array recording
species that were checked and found to need no row. `includeGames`
overrides both the plain version-group rule and any `excludeGames` row for
the same slug — the only way BDSP's pokédex (which is plain
`original-sinnoh`, carrying none of these forms as dex rows) can still
grant Rotom appliances, Giratina Origin and Shaymin Sky, and the only way
Giratina Origin reaches Scarlet/Violet.

**Deoxys, Generation III (`fx-001`) — the headline `perGameDefault` row.**
Bulbapedia "Deoxys (Pokémon)" revid **4621536**, one contiguous block, no
splicing:

> `In [[Generation III]], Deoxys's forms are game-specific, such that it will always be in one particular form while in the player's possession (although it will always be in Normal Forme in the {{pkmn2|wild}}). Its form can only be changed by [[Trade|trading]] it to a different game.`

`defaults`: Ruby/Sapphire → Normal (`base`), FireRed → Attack, LeafGreen →
Defense, Emerald → Speed, each also the game's `onlyFormInGame` (no
switcher in Gen III — the form is fixed per cartridge). The nuance the
plan's G3 missed: a **wild** Deoxys is Normal Forme in every Gen III game;
the per-game default applies only once it is in the player's possession.

**BDSP source conflict, adjudicated.** Serebii's BDSP "Form Change" page
lists only Rotom/Deoxys/Shaymin (Giratina absent); Bulbapedia says
Giratina Origin **is** obtainable in BDSP and wins per the G9 hierarchy —
"Giratina (Pokémon)" revid 4610915: *"From Platinum to {{pkmn|Brilliant
Diamond and Shining Pearl}}, it transforms into its Origin Forme while
holding a [[Griseous Orb]]."*, corroborated by "Griseous Orb" revid
4596946's own BDSP acquisition row (`| [[Ramanas Park]] (after defeating
{{form|Giratina|Origin Forme}} Giratina)`). Serebii's Form Change page is
simply incomplete — it enumerates location/mechanic-triggered form
changes, not item-hold ones. Dialga/Palkia Origin remain genuinely
**absent** from BDSP (no acquisition row for either Orb in that game).

**Shaymin Sky in BDSP** — upgraded from an inferred call to a direct
citation: Bulbapedia "Gracidea" revid **4558089**, Locations table's
`{{gameabbrev8|BDSP}}` row: `| [[Floaroma Town]] (show a {{p|Shaymin}})`,
plus the item's own effect text: *"When used from the [[Bag]] on a Land
Forme {{p|Shaymin}}, the Gracidea changes it into Sky Forme."*

**Gender-forme exceptions** (Meowstic, Indeedee, Basculegion, Oinkologne
females) each cite the strongest available source per species: Indeedee's
own `===Forms===` section (revid 4629781, verbatim: *"Male and female
Indeedee [[Gender#Indeedee|differ by moves]] they learn and their stat
spreads. Male Indeedee can have {{a|Inner Focus}} as an ability, while
female Indeedee can have {{a|Own Tempo}}."*); Oinkologne's Trivia section
(revid 4628385: *"Oinkologne is the only Pokémon to have a [[signature
Ability]] for only one of its genders."* plus a second trivia line,
verbatim: *"Furthermore, it is the only Pokémon with gender differences to
learn the same moves at different levels."*);
Basculegion, which has neither a Forms section nor usable Trivia lines,
is documented with `sourceNote: "No form-data section exists on this page
to quote"` rather than a weak or misleading citation — the project's
`sourceNote` field exists precisely so a row can honestly say "no quote
available" instead of stretching one. (An earlier draft let a citation
string start with `"("` as an informal way of flagging a non-quote; that
silently bypassed the byte-verbatim gate for any future row and was
replaced by the dedicated `sourceNote` field, gated to never coexist with
a `source.quote`.)

**Basculin (Blue-Striped) exclusion asymmetry, disclosed not fixed.**
`fx-024`/`fx-025` exclude `basculin-blue-striped` from `ultra-sun`, but
`"base"` (Red-Striped) is not itself a registry slug, so it cannot be
excluded from `ultra-moon` the same way — Red-Striped Basculin will show
as available in Ultra Moon even though the asymmetry Bulbapedia documents
runs the other direction. Recorded as a known gap (no
`baseFormExcludeGames` mechanism exists yet). The equivalent Legends:
Arceus case **is** correctly handled: `fx-038` cites Basculin's own PLA
availability row (revid 4626363, line 241 — verified in context, not a
splice) stating only White-Striped locations, followed by its own shipped
quote, verbatim: `Unobtainable <small>('''Red/Blue-Striped Forms''')</small>}}`,
and the M16b-C resolver rule (below)
withholds the implicit `"base"` for exactly this species/game pair, since
`"base"` is reasoned about by dex/pokédex evidence rather than an
exceptions row — `/pokemon/550?game=legends-arceus` renders White-Striped
only, with no Standard Form link.

**26 additional rows, `fx-027`…`fx-052` (M16b-C), from an explicit audit
of every (alternate/battle-only slug × BDSP/Legends: Arceus/Sword-Shield/
Scarlet-Violet/Legends: Z-A) pair — 81 pairs audited, gated to "zero
uncovered (form, game) pairs across the 6 curated-availability game
families".** Selected facts, each independently byte-verified against the
pinned revid: Wormadam cloaks' Sinnoh-dex-driven `includeGames` for
Brilliant Diamond/Shining Pearl/Legends: Arceus (`fx-027`, revid
**4611530**) — the one row whose `includeGames` branch is genuinely
load-bearing, unlike the earlier Rotom/Giratina rows, which turned out to
be redundant with plain cross-generation reachability (see the resolver
rule below); Cherrim Sunshine obtainable in Sword/Shield via Max Raid
Battles (`fx-029`, revid 4619731 — the Max Raid detail licenses Cherrim's
*presence*, not the form specifically, since Overcast/Sunshine is an
intrinsic weather-driven mechanic in every game with Abilities); Rotom
appliances via Ginkgo Guild NPC Ginter in Legends: Arceus (`fx-030`…
`fx-034`, revid 4628727, shipped quote verbatim: *"In {{g|Legends:
Arceus}}, an appliance may sometimes be sold by [[Ginter]] of the
[[Ginkgo Guild]]"* — the full wikitext sentence continues ("; after being
purchased, it is placed in the player's quarters in Jubilife Village.")
but the shipped, gate-verified quote itself stops at "Ginkgo Guild",
corroborated by the same page's line 1125 naming PLA as the one Gen VIII
exception where an appliance-less Rotom stays Electric/Ghost);
Pumpkaboo/Gourgeist sizes under Legends: Z-A (`fx-042`/`fx-043`, revid
4611261, shipped quote verbatim: *"'''[[Jaune District]]:''' [[Wild Zone
15]] <small>('''Medium/Small Varieties'''{{Sup/t|D}}, '''Large/Jumbo
Varieties'''{{Sup/t|N}})</small>}}"* plus a
Mega Dimension "All Sizes" entry); Oricorio's four styles under
Scarlet/Violet (`fx-048`/`fx-049`, revid 4611200, naming Pom-Pom/Baile/
Pa'u/Sensu each their own SV location, with Baile as the species default).
Sourced from 13 Bulbapedia pages spanning Wormadam (4611530), Cherrim
(4619731), Rotom (4628727), Giratina (4610915), Shaymin (4611333) +
Gracidea (4558089), Basculin (4626363), Tornadus (4620820), Pumpkaboo
(4611261), Zygarde (4628672), Oricorio (4611200), Rockruff (4619727),
Cramorant (4611718) — 25 of 25 quotes independently byte-verified.

**Toxel's evolution level (13/12 nature split — see form-evolutions below)
and DLC tagging** are cross-referenced from this same file; `fx-016`/
`fx-017` (Tornadus Therian excluded from black/white) were merged into one
row with a `sources[]` array once found to cite the same fact twice.

**DLC tag — a UI badge, never a gate on availability.** `dlc` values
`the-isle-of-armor | the-crown-tundra | the-teal-mask | the-indigo-disk |
mega-dimension`, same vocabulary `mega-availability.json` already uses.
Tagged today: `urshifu-rapid-strike` (+ its Gigantamax rows, `rows[]`),
`calyrex-ice`/`calyrex-shadow`, `ogerpon-*-mask` (all four),
`terapagos-terastal`/`-stellar` (the latter four via
`verifiedNoExceptionNeeded[]`, each with `alsoAppliesTo` siblings),
`basculin-white-striped` under scarlet/violet (`rows[]`, `fx-025`). **The
tag must never gate availability** — Sword/Shield and Scarlet/Violet ship
this project's post-DLC curated move/species rosters
(`sword-shield-post-crown-tundra`, `scarlet-violet-post-indigo-disk`), so
a DLC-tagged form must render **available** under those game ids, with the
tag only driving a "requires The Teal Mask"-style UI badge.

**M16b-A/B shipped the tags; M16b-C is what wires them to the page.**
`registry.ts`'s exceptions index originally built `EXCEPTIONS_BY_SLUG`
from `rows[]` only, so `dlcTagForForm()` could never resolve a tag stored
in `verifiedNoExceptionNeeded[]` (4 of the 5 tagged families) or read an
`alsoAppliesTo` sibling, and `BattleFormsSection` hardcoded its badge
condition to the single literal `"mega-dimension"` — so even the one
`rows[]`-stored tag (`basculin-white-striped`) rendered no badge. Fixed by
indexing both arrays and generalizing the badge to any tag, gated by
`game.evolutionVersionGroups` containing that DLC's own version group
(e.g. `basculin-white-striped` renders "· The Teal Mask" under
scarlet/violet, and correctly renders **no** badge under legends-arceus,
where the Teal Mask VG doesn't apply) via `forms.dlcBadge.*` in both
locales. Gated by `R2-4` (the DLC oracle: `dlcTagForForm` returns the
expected id for all 11 known DLC-gated slugs, including the
`alsoAppliesTo` siblings) plus the pre-existing verify-form-availability
DLC-membership oracle (every `dlc`-tagged slug's only Gen VIII/IX
pokédex membership is that DLC's own dex — the 26 mega/primal-only
DLC-tagged slugs are correctly `SKIP`ped here, since Mega/Primal rows are
never dex-forms members).

**Serebii cross-check, corrected scope (G9).** Serebii has **one dex per
generation**, never per game — `pokedex-swsh` covers Sword, Shield, BDSP
*and* Legends: Arceus; `pokedex-sv` covers Scarlet, Violet *and* Legends:
Z-A; there is no dex section at all for Emerald, FireRed/LeafGreen,
Platinum, HGSS, Black 2/White 2, ORAS, USUM, Let's Go, or any pairing more
specific than its six generation buckets (I–VI use `NNN.shtml` numeric
URLs; VII–IX use `/<slug>/`). Alternate formes have no URL of their own —
they live on the base species page under an "Alternate Forms" or "Gender
Differences" heading. **Confirmed pattern table:**

| Generation | Section | URL form |
|---|---|---|
| I | `pokedex` | `NNN.shtml` |
| II | `pokedex-gs` | `NNN.shtml` |
| III (RS/E/FRLG) | `pokedex-rs` | `NNN.shtml` |
| IV (DP/Pt/HGSS) | `pokedex-dp` | `NNN.shtml` |
| V (BW/B2W2) | `pokedex-bw` | `NNN.shtml` |
| VI (XY/ORAS) | `pokedex-xy` | `NNN.shtml` |
| VII (SM/USUM/LGPE) | `pokedex-sm` | `NNN.shtml` |
| VIII (SwSh/BDSP/PLA) | `pokedex-swsh` | `/<slug>/` |
| IX (SV/Legends: Z-A) | `pokedex-sv` | `/<slug>/` |

Serebii is therefore used as a **generation-level data cross-check**
(types/stats/abilities/movesets) and a **game-section** (not dex) source
for per-game location claims outside the dex proper (e.g. its
`/legendsz-a/`, `/legendsarceus/`, `/brilliantdiamondshiningpearl/`
sections) — it cannot independently corroborate a per-game
forme-availability row for the eleven games with no dex section of their
own. Every Bulbapedia forme-data fact this milestone checked against
Serebii's per-generation dex agreed except the BDSP Giratina Origin case
above (adjudicated to Bulbapedia).

**Quote hygiene.** `form-availability-exceptions.json` carried **57** cited
quotes at M16b-B (`f394eea`) and carries **114** today; `form-evolutions.json`
carries **132**. All 246 are gated byte-verbatim (`content.includes`) against
the frozen `scripts/fixtures/bulba-pages-2026-09-14/` set on every run, with a
live `?revids=` spot re-fetch on top (10 form-evolution rows + 3 exceptions
rows per run) — closing the M16b-0 spike's own systemic defect (5 of 19 spike
quotes failed a byte-comparison; every M16b quote now ships through a
`content.includes(quote)` gate rather than a hand-copied, de-formatted
transcription).

### Form evolutions (124 rows, 31 `inferred`)

`src/data/forms/form-evolutions.json` — **124** rows (`rowCount` field
matches `rows.length`), up from M16's 99; 25 new rows (`fe-096`…`fe-120`),
0 removed, 0 changed. `inferredRows`: **31**, unchanged in count from M16
(the new rows are all directly cited, not extended past their citations).

**Toxel → Toxtricity, the corrected nature split.** Bulbapedia "Toxel
(Pokémon)" revid **4628720**, shipped `fe-109`/`fe-110` quote, verbatim:
*"It [[Evolution|evolves]] into {{p|Toxtricity}} starting at [[level]]
30."* and, from "Toxtricity (Pokémon)" revid **4628721**, verbatim:

> `*Toxel will evolve into Amped Form Toxtricity if its Nature is Hardy, Brave, Adamant, Naughty, Docile, Impish, Lax, Hasty, Jolly, Naive, Rash, Sassy, or Quirky.`
> `*Toxel will evolve into Low Key Form Toxtricity if its Nature is Lonely, Bold, Relaxed, Timid, Serious, Modest, Mild, Quiet, Bashful, Calm, Gentle, or Careful.`

**The split is 13/12 of Pokémon's 25 natures, not a symmetric 12/12/24** —
an error the M16b-0 spike repeated from the original plan brief. `fe-109`
(Amped, 13 natures)/`fe-110` (Low Key, 12 natures) both carry
`"level": 30` (missing from an earlier pass, since fixed) and the two
lists are gated to be disjoint and to union to exactly the 25 canonical
nature names, each cross-checked against the cited quote.

**Toxel/Toxtricity and Gimmighoul/Gholdengo's `legends-za` coverage.**
Both pairs are members of the Legends: Z-A `hyperspace` dex
(`src/data/dex/hyperspace.json`), and their nature/coin evolutions need no
trading — `fe-109`/`fe-110` and `fe-120` all cite a Bulbapedia
Mega-Dimension availability-table entry (Hyperspace Lumiose). `fe-120`'s
own note discloses the inference honestly: the Z-A citation names *Chest*
Form only; extending it to Roaming Form rests on the species page's
universal-mechanic statement plus `dex-forms.json`'s own
`hyperspace/999 → [base, gimmighoul-roaming]` row, "not a direct per-game
confirmation".

**Z-A trade evolutions — Pumpkaboo → Gourgeist remains a documented gap,
not silently inferred.** Same shape as M16's Slowpoke→Slowking/
Scyther→Scizor Z-A trade gap: Bulbapedia's "Trade" article never mentions
Legends: Z-A, so whether ordinary trading works there at all is
undetermined. `COVERAGE_EXEMPTIONS` holds this pair to the same disclosure
standard as the pre-existing Scyther/Scizor Z-A exemption.

**Rockruff/Lycanroc, form-aware for the first time.** Bulbapedia
"Rockruff (Pokémon)" revid **4619727** distinguishes a **version-locked,
time-independent** Gen VII rule from a **time-of-day** rule from Gen VIII
on:

> `In [[Generation VII]], Rockruff only evolves into Midday Form Lycanroc in {{pkmn|Sun and Moon|Pokémon Sun}} and {{pkmn|Ultra Sun and Ultra Moon|Ultra Sun}}, and Midnight Form Lycanroc in {{pkmn|Sun and Moon|Pokémon Moon}} and {{pkmn|Ultra Sun and Ultra Moon|Ultra Moon}}.`

`fe-100`/`fe-101` (Sun/Ultra Sun → Midday, Moon/Ultra Moon → Midnight) are
correctly a bare `{kind:"level",level:25}` with the version lock carried
in `games`, not a `levelDay`/`levelNight` split — Gen VII genuinely has no
time-of-day dependency for this pair, only a version lock. `fe-102`
(`levelDay`)/`fe-103` (`levelNight`), Sword/Shield/Scarlet/Violet, and
`fe-104` (`levelDusk`, Own Tempo Rockruff → Dusk Lycanroc,
Ultra Sun/Ultra Moon/Sword/Shield/Scarlet/Violet) model the real
time-of-day mechanic Gen VIII+ introduces. The per-game dusk windows
genuinely differ (USUM 5:00–5:59 PM in-game clock, Sword/Shield 7:00–7:59
PM real time, Scarlet/Violet 3 minutes of a 72-minute cycle) and are
deliberately not modeled at that granularity — the evolution method stays
"level up at dusk", not a per-game clock window.

**New `EvoMethod` kinds required a runtime addition, not just a data
row.** `fe-104` (`kind: "levelDusk"`) and `fe-109`/`fe-110`
(`kind: "nature"`) reference method kinds that did not exist in
`src/lib/evolution.ts`'s `EvoMethod` union when the rows first landed —
because `EvolutionChainView.tsx`'s form-overlay path casts through
`as unknown as EvoMethod`, this was **not** a compile error but a runtime
`Unhandled EvoMethod kind` throw the moment a Toxel or Own-Tempo-Rockruff
page rendered its Evolution section under an affected game. Closed by
adding both kinds (`levelDusk: {level}`, `nature: {level, natures[]}`) to
the real `EvoMethod` union, a `case` for each in `methodLabel`, and
`evolutionMethods.levelDusk`/`.nature` to **both** `messages/en.json` and
`messages/pt.json`; the gate's kind-membership check was rewritten to
derive its expected-kinds set directly from `evolution.ts` (parsed as
text) rather than a hand-maintained list that could silently drift ahead
of the runtime again.

**Kubfu → Urshifu, form-aware for the first time.** `fe-117`/`fe-118` add
`useItem` (Scroll of Darkness/Scroll of Waters) rows alongside the
existing tower-trigger species-level method — PokeAPI's `evolution_details`
for chain 470 carries both `tower-of-darkness`/`tower-of-waters` triggers
and `use-item` triggers naming the scrolls; the scroll-based route was
previously unmodeled at all (its trigger kind fell to `unknown` and was
pruned from the species-level chain before M16b).

**Basculegion gender rows render identically today.** `fe-113`
(male)/`fe-114` (female) differ only by a `gender` field on a shared
`recoilDamage` method (`min_damage_taken: 294`, PokeAPI-confirmed);
`methodLabel`'s `recoilDamage` case renders only `{damage}`, with no
gender-aware wording yet — a disclosed UI gap, not a data error.

### Adjudication rules summary (this milestone)

- **Classification scope**: PokeAPI (types, stats, ability-slot triples)
  difference from the species default, **or** `is_battle_only` with a
  distinct sprite — see "Registry additions" above.
- **Battle-only direction**: pin which form is the outside-battle default
  per pair, not just its stats — Minior is the one reversal among 23 pairs
  checked — see "Registry additions" above.
- **Hidden Abilities**: none before Gen V, enforced on the newly-seeded
  gen3/gen4 files exactly as M16 already enforced it on the species-level
  data — see "Registry additions" above.
- **Forced-Showdown-abilities rule**: a `battleOnly` row's gen-9 abilities
  come from the Showdown chain, never PokeAPI's current (species-mirroring)
  list — see "Registry additions" above.
- **Slot `S` (Showdown's special/event ability slot)**: allow-listed per
  slug (`zygarde-10` only today), never blanket-merged — see "Registry
  additions" above.
- **PLA/Z-A game-scoped stat overrides**: `overrides/legends-arceus.json`
  and `overrides/legends-za.json` both patch specific slugs' stats for one
  game only, cited verbatim, layered on top of (not instead of) the
  per-generation data — see "Per-generation form data" above.
- **Dex-list parsing**: both wikitext syntaxes, on every page, **and** a
  `formCode`-keyed fallback when no `<small>` label exists (Hoenn Gen III,
  Unown) — see "Dex-list forms" above.
- **The resolver rule — final, post-four-review-rounds shape (M16b-C)**:

  > `available(slug, game) = speciesInGame(speciesId, game) ∧ (`
  > `   includeGames(slug, game)                               // wins outright, vetoes nothing above it`
  > `   ∨ ( ¬excludeGames(slug, game) ∧ (`
  > `         dexFormsRow(slug, game)                          // Pass 1: a revid-pinned dex row is its own citation`
  > `         ∨ vgReachable(introducedVersionGroup, game) ) ) )`

  `verifiedNoExceptionNeeded` is **not** a free-standing disjunct here — it
  is consumed *inside* `vgReachable` itself: for a cross-generation form
  under a curated-availability game (BDSP/Let's Go/PLA/Sword-Shield/
  Scarlet-Violet/Legends: Z-A) it is the *only* way the plain reachability
  floor applies; a mainline game inherits every earlier generation
  unconditionally regardless of `verifiedNoExceptionNeeded`. So a
  dex-forms.json row and plain mainline reachability are each independent,
  affirmative sources of evidence that suffice on their own;
  `includeGames` wins outright over everything, including a same-slug
  `excludeGames` row; and `excludeGames` vetoes only the dex-row/
  reachability path, never an `includeGames` row for the same slug
  (`src/lib/forms/registry.ts:425`'s `formExceptionGate`: `includeGames`
  is checked and returned first, `excludeGames` second, `vgReachable`
  last). **The first-shipped draft of this rule derived availability
  from `introducedVersionGroup`/exceptions only** — dex-forms.json
  supplied row order and `primary` alone, never availability itself — on
  the reasoning that Deoxys in FireRed/LeafGreen, Shaymin Sky in Platinum
  and Hoopa Unbound in Omega Ruby/Alpha Sapphire are National-dex-only in
  their introducing games with no dex row anywhere. **That reasoning was
  right for those three species but wrong as a general rule**: it silently
  refused every regional form whose *only* evidence is a dex-forms.json
  row and which the fx-027…fx-052 curated-game audit never covered (30+
  regional slugs across Sword/Shield/Scarlet/Violet/Legends: Z-A/Legends:
  Arceus, including all 16 Legends: Z-A regional forms with a captured
  learnset block). **A dex-forms.json row is now treated as a per-game
  citation in its own right** — see `docs/HANDOFF.md`'s "reviewer-forced
  corrections" (R2-1) for the full incident and the Pass-1/Pass-2
  distinction that resolved it. `vgReachable` itself is unchanged: **set
  membership** against `games.ts`'s `evolutionVersionGroups` (falling back
  to a within-generation ordering), never a raw version-group-id
  comparison — PokeAPI's own ids are not chronological within a generation
  (`firered-leafgreen` is id 21, `black-white` is id 11, despite Gen III
  predating Gen V), and a naive id-ordered rule would also make DLC formes
  like Ogerpon's masks (`the-teal-mask`) or Terapagos (`the-indigo-disk`)
  unreachable in base Scarlet/Violet.

  **`"base"` is reasoned about by a separate, parallel mechanism**, since
  it is not itself a registry row: it is offered whenever *any* dex
  listing the species doesn't deliberately exclude it, where "listing the
  species" includes both an explicit dex-forms.json row **and** plain
  pokédex-species-list membership with no dex-forms row at all (a species
  whose only regional form gets a dex-forms row in one dex of a game is
  often still a plain member, in its base form, of that same game's
  *other* dexes — e.g. Scarlet/Violet's `blueberry` pokédex). The
  first-shipped version of this rule (in reaction to a spurious-`"base"`
  defect — Red-Striped Basculin wrongly rendering under Legends: Arceus,
  where Bulbapedia documents it `Unobtainable`) computed "does evidence
  exist" from dex-forms.json rows alone, which **over-corrected** and
  withheld `"base"` from 30 (species, game) pairs where plain pokédex
  membership was the only, and sufficient, evidence. Closed with a
  dedicated invariant gate (`R3-1`, `docs/HANDOFF.md`) asserting
  `formsForGame(s, g)` always contains `primaryFormForGame(s, g)` and
  `resolveForm(s, g, null).available` is true, for every species with a
  non-empty form list.
- **DLC tag**: a UI-badge disclosure field, gated (`R2-4`) but never a
  gate on availability itself — see "Availability exceptions" above.
- **Serebii cross-check**: generation-level dex only (no per-game dex for
  eleven of the games in scope), game-section pages for location claims —
  see "Availability exceptions" above.
- **Quote byte-verbatim gate**: every cited quote is re-verified against
  its pinned revid via `content.includes(quote)`, both offline against the
  frozen `bulba-pages-2026-09-14/` fixture set and via a live `?revids=`
  spot re-fetch — closing the M16b-0 spike's own citation defects.

### Fixtures (all dated 2026-09-14)

| Fixture | Contents |
|---|---|
| `scripts/fixtures/bulba-pages-2026-09-14/` | 56 frozen Bulbapedia page fetches (title + revid + wikitext), the byte-verbatim source of truth for every M16b quote |
| `scripts/fixtures/forms-battleonly-direction-2026-09-14.json` | 23 `battleOnly` rows' direction (which forme is the outside-battle default), one Bulbapedia quote + `oneStat` pin per row |
| `scripts/fixtures/form-availability-exceptions-2026-09-14.json` | Draft/staging companion to `form-availability-exceptions.json`, same schema |
| `scripts/fixtures/form-evolution-sources-2026-09-14.json` | Draft/staging companion to the 25 new `form-evolutions.json` rows |
| `scripts/fixtures/legends-za-learnsets-2026-09-14.json`, `legends-za-form-learnsets-2026-09-14.json` | Raw + per-form Legends: Z-A learnset re-parses backing the 26-block content gate (the 16 M16 regional forms plus the 10 new blocks) |
| `scripts/fixtures/forms-baseform-2026-09-14.json` (M16b-C) | Backs the `baseForm` field on `floette-mega`/`meowstic-female-mega` and the resolver rule that skips a Mega row whose `baseForm` doesn't match the active form |

## M17 — Version exclusives

Data layer landed M17-B (resolver `src/lib/exclusives.ts`, dataset
`src/data/species/version-exclusives.json`, gate
`scripts/verify-exclusives.mjs`, 17th `verify:all` gate). No UI yet — see
`docs/HANDOFF.md`'s M17 notes for the M17-A (Ruby/Sapphire split) and
M17-C (go-live) records. M17-0 (spike) and its Opus review supplied the
param-mapping/id-suffix rules this milestone's seeder and gate both
independently re-implement (never import the spike's own scratch code).

### Sources

1. **Bulbapedia "Version-exclusive Pokémon"**, revid **4628178**, fetched
   2026-09-15 (`https://bulbapedia.bulbagarden.net/wiki/Version-exclusive_Pok%C3%A9mon`).
   The "In the core series games" section is fully templated: one
   `{{VexN|<dex-id>|<Name>|yes|no|...}}` row per species inside a
   `{{VexHeader}}…{{VexFooter}}` table, one template per family. 16
   `Template:VexN` pages back the 16 families, each individually fetched
   and revid-pinned:

   | Family | Template | Revid |
   |---|---|---|
   | Gen I (R/B/Y) | `Vex1` | 3774857 |
   | Gen II (G/S/C) | `Vex2` | 3774858 |
   | Gen III R/S/E | `Vex3` | 3774860 |
   | Gen III FR/LG | `Vexfl` | 3774861 |
   | Gen IV D/P/Pt | `Vex4` | 3774862 |
   | Gen IV HG/SS | `Vexhs` | 3774863 |
   | Gen V B/W | `Vex5` | 3774864 |
   | Gen V B2/W2 | `Vexb2w2` | 3774865 |
   | Gen VI X/Y | `Vex6` | 3774866 |
   | Gen VI OR/AS | `Vexoras` | 3774867 |
   | Gen VII S/M | `Vex7` | 4346126 |
   | Gen VII US/UM | `Vexusum` | 4346123 |
   | Gen VII LGPE | `Vexpe` | 4346124 |
   | Gen VIII Sw/Sh | `Vexswsh` | 4346122 |
   | Gen VIII BD/SP | `Vexbdsp` | 3774875 |
   | Gen IX S/V | `Vexscvi` | 4346121 |

   Plus `Template:VexHeader` (revid 1279646, styling only) and
   `Template:VexFooter` (revid 3513500, legend only). All 19 fixtures
   copied to `scripts/fixtures/bulba-pages-2026-09-15/` and re-verified
   with a fresh live fetch during this milestone: **zero revid/byte
   drift** from the spike's own same-day capture.

2. **PokeAPI `/pokemon/{id-or-form-slug}/encounters`** — cross-check that
   an `in[g]=false` row genuinely has no wild encounter in game `g`, and
   that an `in[g]=true` base-stage species has at least one (or a cited
   `fossil`/`gift`/`static-legendary`/`event` reason). The dataset's own
   `rows[]` (excluding `excluded[]`, which are never encounter-checked)
   reference **375 distinct species ids** and **26 distinct form slugs**.
   Frozen fixture `scripts/fixtures/pokeapi-encounters-2026-09-15.json`
   holds **415 keys** (381 species-id keys + 34 form-slug keys, the
   last 2 species-id keys — Huntail 367, Gorebyss 368 — added live at
   M17c) —
   slightly more than the dataset strictly needs, since it was built
   species-first (every id the spike's draft ever touched) then extended
   with every form slug this milestone's own form-row resolution could
   produce (`basculin-blue-striped`, `kyurem-black`/`white`,
   `necrozma-dusk`/`dawn`, `giratina-origin`, `deoxys-attack`/`defense`/
   `speed`, `pikachu-starter`/`eevee-starter`, the Tauros Paldean breeds,
   every Galarian/Alolan variety slug the dataset's form rows use, the
   Mega Charizard/Mewtwo X/Y varieties, `basculin-white-striped`), a
   superset that fully covers the dataset's 375+26 with margin to spare.
   Every one of the (then-413) keys was live-refetched and verified
   against the M17-0 spike's own same-day cache during this milestone
   (**0 drift, 0 errors**); 367/368 were fetched fresh at M17c (see the
   M17c section below) and were not part of that same-day cache. Confirmed: PokeAPI carries **zero** encounter records for
   any species in `brilliant-diamond`, `shining-pearl`, `scarlet` or
   `violet` (the gate and seeder both skip these four games entirely for
   this cross-check, rather than reporting a wall of false positives).
3. **Serebii "Version Exclusives"** pages — a third cross-check per the
   user's 2026-09-14 decision. **14 pages** in total (12 fetched during
   the M17-0 spike/M17-B first pass 2026-09-15, all HTTP 200, stored as
   full HTML — `scripts/fixtures/serebii-exclusives-2026-09-15/`,
   re-verified via a fresh fetch, sha256-identical to the spike's own
   same-day copy for all 12; **2 more** — `rubysapphire.html` (52,881
   bytes) and `fireredleafgreen.html` (84,304 bytes) — added during the
   Opus review round, both fetched fresh 2026-09-15). **Correction (Opus
   review):** the first pass wrongly claimed no Gen I–III family has a
   Serebii page, generalizing from `redblue/exclusives.shtml`'s real 404
   to the whole generation without checking the other three. Only
   **`red-blue-yellow` and `gold-silver-crystal`** genuinely have no page
   (`redblue`/`goldsilver` `exclusives.shtml` are both real 404s,
   re-confirmed live during the review round) — those two families rely
   on Bulbapedia + PokeAPI encounters only, disclosed in each one's own
   `serebiiDiscrepancies: [{type: "no-serebii-page", ...}]` entry.
   `rubysapphire/exclusives.shtml` and `fireredleafgreen/exclusives.shtml`
   are both live and now cross-checked exactly like the other 12 pages:
   Serebii's Ruby/Sapphire page omits Latios(Ruby)/Latias(Sapphire) (the
   same Eon Ticket bullet as Omega Ruby/Alpha Sapphire and HeartGold/
   SoulSilver below); Serebii's FireRed/LeafGreen page adds Scizor
   (FireRed)/Slowking (LeafGreen) — trade evolutions of the table's own
   Scyther/Slowpoke rows, the same pattern as Diamond/Pearl/Platinum and
   Brilliant Diamond/Shining Pearl.
4. `complete_pokemon_exclusives.md` (repo root, untracked, user-owned) —
   input to diff against for M17-D, not read by this milestone's code at
   all (per the plan's own instruction that it is never staged/committed/
   edited).

### Fold rules (`src/lib/exclusives.ts`, C1/C2)

The dataset stores per-row (species- or form-level) facts only;
species-level status is derived at **runtime**, never precomputed:

- **C1 eligibility.** A species is eligible for a species-level fold in a
  family only if it has ≥1 `form: null` row **or** ≥1 form row whose
  registry `kind` is `"regional"` in that family. When eligible, ALL of
  its rows are OR-folded (`in(g) = true` if any row has `in[g]=true`).
  Ineligible species (only `alternate`/`partner`/other kinds present, no
  `form: null` row — Giratina Origin, Kyurem Black/White, Necrozma's
  fusions, Deoxys Attack/Defense in FireRed/LeafGreen, Partner Pikachu/
  Eevee) get species-level `null` and form-level status only. This
  matters because a plain OR-fold over ALL of Giratina's rows would
  wrongly badge it trade-only in Diamond/Pearl (its only D/P/Pt row is
  Origin Forme, caught in Turnback Cave in Platinum, not absent from
  Diamond/Pearl at species level).
- **C2 species-default form.** When species-level is `null` and the
  species has BOTH a `form: null` row and ≥1 form row in the family, the
  `form: null` row is the species-default form's own row:
  `exclusivityForGame(id, game, "base")` returns THAT row's own status,
  not the species-level fold — Basculin's base page in Sword resolves
  exclusive, in Shield trade-only, independent of species-level Basculin
  being `null` in Sw/Sh once Blue-Striped Basculin's own row is folded in
  at species level.

### Mega-availability correction (C3)

`src/data/forms/mega-availability.json` incorrectly listed **both**
`mewtwo-mega-x` and `mewtwo-mega-y` under `games.x` AND `games.y`
(`exclusiveCounts: {x:4, y:4}`), which would have badged Mega Mewtwo X/Y
as obtainable in either game — false. Root cause: Mewtwonite X/Y's own
Bulbapedia acquisition table rows use the COMBINED `{{gameabbrev6|XY}}`
code for their one in-game method, with a `{{sup/6|X}}`/`{{sup/6|Y}}`
superscript on the location text marking it exclusive to one side — both
`seed-mega-availability.mjs` and `verify-form-availability.mjs`'s
independent re-parser treated every `"XY"`-coded row as identical for
both sides, missing that superscript-encoded split (the only two rows in
the entire 92-stone roster where this pattern occurs). Evidence:
Bulbapedia "Mega Stone" master table (revid 4626376):
`{{Vex6|150MX|Mewtwo|yes|no}}` / `{{Vex6|150MY|Mewtwo|no|yes}}`; this
project's own M16-captured rowText for Mewtwonite X/Y already carried
`{{sup/6|X}}` / `{{sup/6|Y}}` (present in the file before this fix,
unread by the exclusivity logic). Fixed by:

1. Removing `mewtwo-mega-y` from `games.x` and `mewtwo-mega-x` from
   `games.y`.
2. Updating `verify-form-availability.mjs`'s independent re-parser to
   split any `"XY"`-coded acquisition row whose cell text carries exactly
   one of the two `{{sup/6|X}}`/`{{sup/6|Y}}` markers, crediting the
   marked side only (checked: the only two stones in the fixture with
   either marker are Mewtwonite X and Mewtwonite Y).
3. Re-pinning that gate's `x`/`y` unique-stone counts from 23/23 to
   22/22, its "X-vs-Y exclusives" count from 8 (4 each way) to 10 (5 each
   way), and adding two direct assertions that Mewtwonite X/Y are each
   exclusive to their own side.
4. Recomputing `exclusiveCounts` from the corrected roster:
   **`{x: 5, y: 5}`**, verified by an explicit gate check
   (`mega-availability.json exclusiveCounts.x/.y == 5`). **Note:** the
   M17 plan's own text proposed `{x: 6, y: 6}`; the value actually
   derivable from the corrected roster — both this gate's independent
   re-parse and a plain venn diagram over the corrected `games.x`/
   `games.y` arrays — is `{x: 5, y: 5}` (Mewtwonite X/Y are the only two
   stones whose exclusivity flips; every other exclusive stone,
   Charizardite X/Y included, was already correctly counted). Shipped
   with the arithmetically consistent value rather than the plan's
   placeholder.

`scripts/seed-mega-availability.mjs`'s `availabilityForStone()` carries
the identical fix (ported during the Opus review round): any `"XY"`-coded
acquisition row whose cell text contains exactly one of
`{{sup/6|X}}`/`{{sup/6|Y}}` now credits only that side, the other side
receiving `inGame: false` instead of the row's shared value (Mewtwonite
X/Y are the only 2 of the master roster's 92 stone articles carrying
either marker — checked directly against every stone's own acquisition
table). Despite its docstring calling it "the live-fetching seeder", it
in fact reads only the frozen `scripts/fixtures/mega-stones-2026-09-13.json`
fixture and makes no network calls at all — re-running
`node scripts/seed-mega-availability.mjs` from that fixture reproduces
`src/data/forms/mega-availability.json` byte-for-byte identical to the
shipped, corrected file (confirmed live during the review round), except
for the file's own `corrections` field, which records this incident and
which the seeder has no schema for emitting itself.

### G2 — deliberately not modeled

Per Bulbapedia's own table scope and the plan's G2:

- **Gigantamax raid exclusives** (`form=Gi` rows, 6 total: Machamp,
  Gengar, Lapras, Coalossal, Flapple, Appletun) — a Max Soup obtained
  from either game's Expansion Pass removes the exclusivity, and
  Gigantamax data itself is out of scope since M16 (G8).
- **Totem-sized Pokémon** (10 rows, Ultra Sun/Ultra Moon's own
  "Totem-sized Pokémon" subsection) — a cosmetic size variant, not a
  species/form fact.
- **Cosmetic-form rows** (Shellos/Gastrodon West/East Sea, 4 rows:
  422/422E/423/423E under Omega Ruby/Alpha Sapphire) — species-level
  Shellos/Gastrodon exist in both OR and AS regardless of coloration;
  this project doesn't model cosmetic forms at all (M16b policy).
- **"Wild-only" exclusives** stated only in a table's prose bullets
  (e.g. wild Ninetales being Sword-only while Vulpix itself is in both
  games; Cottonee/Whimsicott/Volbeat vs Petilil/Lilligant/Illumise in
  Black/White and Black 2/White 2; Pinsir/Heracross in Black 2/White 2;
  Ekans/Sandshrew's Goldenrod Game Corner prize swap in Gold/Silver;
  Sawk/Throh's Circhester trade in Sword/Shield) — recorded verbatim in
  the family's own `notes[]`, never modeled as a dataset row (several of
  these have no `{{VexN|...}}` row at all to model).
- **In-game trade / Max Raid / Tera Raid / Dynamax Adventure / Jacq-trade
  / breeding / Friend Safari / Key System / Eon Ticket / dual-slot-mode /
  fossil-trading workarounds** that let a game reach its own "missing"
  species are recorded as a cited `encounterException` on the affected
  row (38 rows total: 11 `friend-safari`, 10 `fossil-trade`, 6
  `dual-slot-mode`, 4 `eon-ticket`, 3 `swarm`, 2 `key-system`, 2
  `form-conflated-encounter-data`), never a change to the row's own
  `in{}` fact.
- **Japanese-only Blue and Green** (Vex1's params 4/5 trap — see
  `src/lib/exclusives.ts`'s own header comment) and every spin-off/anime
  section of the page.
- **Gulpin/Swalot in Scarlet/Violet (D4/adjudicated).** Bulbapedia's S/V
  table omits them entirely, but its own bullet states: *"While
  {{p|Gulpin}} and {{p|Swalot}} are exclusive to Violet in the base game,
  Scarlet players can obtain them by trading with [[Jacq]] if they
  purchase The Hidden Treasure of Area Zero DLC."* Modeled as two
  `adjudicated[]` rows (`source: "bulbapedia-bullet"`,
  `in: {scarlet: false, violet: true}`) — "obtainable only by trading" is
  exactly what `trade-only` means, so no new status kind was needed.

**Huntail/Gorebyss (Platinum) adjudication (M17c, 2026-09-15).** Bulbapedia's
Version-exclusive Pokémon table (revid 4628178) carries only
`{{Vex4|366|Clamperl|yes|yes|no}}` for the Diamond/Pearl/Platinum family —
it never mentions Huntail (367) or Gorebyss (368) at all, so M17-B's
seeder produced no D/P/Pt row for either evolution and the app showed no
banner for them under `?game=platinum`. Each evolution's own species page
contradicts that omission directly: **Huntail** (`Huntail (Pokémon)`,
revid 4611003) and **Gorebyss** (`Gorebyss (Pokémon)`, revid 4610940) both
carry, back to back in their Availability section, the following two
lines verbatim:

```
{{Availability/Entry2|v=Diamond|v2=Pearl|area=[[Evolution|Evolve]] {{p|Clamperl}}}}
{{Availability/Entry1/None|v=Platinum}}
```

— obtainable by evolving Clamperl in Diamond and Pearl, explicitly
unobtainable in Platinum. Clamperl's own page (`Clamperl (Pokémon)`,
revid 4610733) corroborates the family's D/P availability mechanism
independently: its own Diamond/Pearl line reads (Super Rod fishing, not
an evolve-line)

```
{{Availability/Entry2|v=Diamond|v2=Pearl|area=[[Route]]s {{rtn|219|Sinnoh}} and {{rtn|221|Sinnoh}} ([[Super Rod]])}}
```

alongside the same Platinum "none" entry the dataset already carries for
Clamperl (366, unchanged). All three pages were fetched fresh via the
MediaWiki API (UA `DefinitiveDex/M17c (contact: s0ckzz@gmail.com)`) and
frozen as `scripts/fixtures/bulba-pages-2026-09-15/{clamperl,huntail,
gorebyss}-pokemon.json`.

**Correction (Opus review round, M17c).** The first pass through this
milestone assumed Huntail/Gorebyss were wild-encounter-free everywhere
(evolve-only) and added them to the `encounterless` exemption list
instead of checking PokeAPI directly — that assumption was **false**.
Live `/pokemon/{367,368}/encounters` shows Huntail wild in `black`,
`black-2`, `x`, `ultra-sun`, `ultra-moon` and Gorebyss wild in `white`,
`white-2`, `y`, `ultra-sun`, `ultra-moon` — both are ordinary Gen V/VI/VII
fishing encounters, not evolve-only, just not in *this* family's three
games. Both keys were added to
`scripts/fixtures/pokeapi-encounters-2026-09-15.json` (413 → 415 keys,
live-fetched, see above) and the `NOT_BASE_STAGE_EXEMPT` addition was
reverted in both `scripts/lib/exclusives-annotations.mjs` and
`scripts/verify-exclusives.mjs` — the real, non-empty encounter set makes
the exemption unnecessary: neither species has ANY encounter in
`diamond`, `pearl` or `platinum`, so the `in.platinum=false` fact is
checked by the ordinary encounter cross-check like any other row (no
contradiction: `platinum` is absent from both encounter sets), and the
`in.diamond=true`/`in.pearl=true` facts need no `encounterless` citation
at all, since PokeAPI does record wild encounters for both species (just
not in Sinnoh) — the check that matters here is "does this row's own
`false` game show up in PokeAPI", not "does this species have zero
encounters anywhere". The user's `complete_pokemon_exclusives.md` list
independently agreed both are Platinum unobtainables.

Modeled as two more `adjudicated[]` rows, `source:
"bulbapedia-species-page"` (distinct from Gulpin/Swalot's
`bulbapedia-bullet`, since the evidence is two wikitext lines from each
species's own page rather than one Vex-table bullet): each carries a
`sources[]` array of `{title, revid, quote}` (the byte-verbatim
D/P-then-Platinum-none pair above) and a `corroboration` field quoting
Clamperl's own Super Rod D/P line, plus a `note` restating the table's
omission and the resolution chain. **The gate's non-template allowlist is
now exactly four rows**: Gulpin (316) and Swalot (317),
`bulbapedia-bullet`; Huntail (367) and Gorebyss (368),
`bulbapedia-species-page` — any other template-less row FAILs, and a
dedicated check now deep-equals each of these four family-row copies
against its `adjudicated[]` twin (catching a divergence between the two
places the same row is stored). Pins: Huntail@platinum trade-only
(`obtainableIn: [diamond, pearl]`), Huntail@diamond exclusive
(`notObtainableIn: [platinum]`), the same pair for Gorebyss, and
Clamperl@platinum re-confirmed unchanged (still trade-only). The 903
core-series template-call accounting is unchanged — these adjudicated
rows sit outside it, same as Gulpin/Swalot (2 → 4).

### Serebii discrepancy rulings (C7)

**Correction (M17-D):** the paragraph below originally described only one
direction. Every discrepancy between Serebii's own per-game exclusives
page and this project's dataset is enumerated per family in
`serebiiDiscrepancies[]`, with Bulbapedia's ruling quoted or cited, in
**either** direction: `serebii-extra` (a name Serebii's page lists as
exclusive to one game that the dataset, after excluding
Mega/cosmetic-form/Totem/Gigantamax rows, does not — the majority class,
48 of the 66 total rulings, mostly wild-only/evolution/fossil facts
Serebii's own per-generation pages restate) and `serebii-omission` (a name
the dataset carries, backed by a real `{{VexN|...}}` table row, that
Serebii's own page does not list on either side at all — 16 rulings, the
Eon Ticket Latios/Latias pairs and the Scarlet/Violet Dialga/Palkia pair
below being the clearest examples). A third type, `no-serebii-page` (2
rulings), records that a family has no Serebii exclusives page to compare
against at all. Every ruling's `type` field distinguishes the two
directions explicitly — the seeder and gate both record it, not just the
prose below:

- **Ruby/Sapphire:** Serebii omits Latios (Ruby)/Latias (Sapphire)
  entirely; Bulbapedia lists them with the Eon Ticket bullet (added
  during the Opus review round once this page was found to be live).
- **FireRed/LeafGreen:** Serebii adds Scizor (FireRed)/Slowking
  (LeafGreen) — trade evolutions of the table's own Scyther/Slowpoke rows
  (added during the Opus review round).
- **HeartGold/SoulSilver:** Serebii omits Latias (HeartGold)/Latios
  (SoulSilver) (the Enigma Stone bullet) and all 4 fossil-line species
  (Omanyte/Omastar, Kabuto/Kabutops, Lileep/Cradily, Anorith/Armaldo) —
  the fossil bullet's own reasoning (never wild-encountered) plausibly
  explains a wild-encounters-focused page omitting them.
- **Omega Ruby/Alpha Sapphire:** Serebii omits Latias (OR)/Latios (AS)
  entirely; Bulbapedia lists them with the Eon Ticket bullet.
- **Black/White and Black 2/White 2:** Serebii adds Cottonee/Whimsicott/
  Volbeat (Black side) and Petilil/Lilligant/Illumise (White side), plus
  Heracross (Black 2)/Pinsir (White 2) — all wild-only facts from
  Bulbapedia's own prose bullets, not table rows.
- **Diamond/Pearl:** Serebii adds Scizor/Slowking (trade evolutions of
  the table's own Scyther/Slowpoke rows) and misspells Shieldon as
  "Sheildon" (a Serebii typo).
- **Brilliant Diamond/Shining Pearl:** Serebii adds Electivire/Magmortar
  (evolutions of the table's own Elekid/Magby rows) and, like Diamond/
  Pearl/FireRed/LeafGreen, Scizor/Slowking.
- **Ultra Sun/Ultra Moon:** Serebii lists 20 fossil-line species
  (Omanyte/Omastar, Kabuto/Kabutops, Lileep/Cradily, Anorith/Armaldo,
  Cranidos/Rampardos, Shieldon/Bastiodon, Tirtouga/Carracosta, Archen/
  Archeops, Tyrunt/Tyrantrum, Amaura/Aurorus) that Bulbapedia's own USUM
  table omits (fossil exclusivity was established earlier in the
  franchise and isn't re-listed per game here).
- **Sword/Shield:** Serebii folds 4 Gigantamax rows (already excluded,
  reason `gigantamax`) plus Indeedee/Passimian/Oranguru/Slurpuff/
  Aromatisse into its plain per-game list — all wild-only/base-game-only
  facts from Bulbapedia's own bullets (Passimian/Oranguru's Expansion
  Pass bullet; Indeedee's gender/breeding bullet; Slurpuff/Aromatisse are
  X/Y-table facts Serebii's Sword/Shield page restates).
- **Scarlet/Violet:** Serebii lists Gulpin/Swalot (`serebii-extra`) — the
  two adjudicated rows above. In the other direction (`serebii-omission`,
  found during the M17-B Opus review round, not the original pass):
  Serebii's Scarlet/Violet exclusives page lists neither **Dialga**
  (Scarlet-exclusive per the dataset's own `{{Vexscvi|0483|Dialga|yes|no}}`
  row) nor **Palkia** (Violet-exclusive per
  `{{Vexscvi|0484|Palkia|no|yes}}`) on either side at all — no stated
  reason on Serebii's part, recorded as a plain page-content gap rather
  than a documented mechanic.
- **Structural, not disagreements:** Serebii's plain per-game tables have
  no White Forest column, no third-version (Yellow/Crystal/Emerald/
  Platinum) column, and no Scarlet/Violet DLC section at all — Generation
  I–III have no Serebii page whatsoever.

### PokeAPI-encounter discrepancy ruling (C6)

`kyurem-black`/`kyurem-white` and `charizard-mega-x` genuinely have zero
PokeAPI encounters (resolved by D5: form-row checks use the form's own
PokeAPI pokemon resource, not the species id). One pair does NOT resolve
this way: PokeAPI's `550` resource is Red-Striped/base Basculin, but its
own `/encounters` response still lists `shield` and `ultra-moon` entries
that actually belong to Blue-Striped Basculin's (`basculin-blue-striped`,
10016) real distribution — `{{Vexswsh|550|Basculin|yes|no}}`@shield and
`{{Vexusum|550|Basculin|yes|no}}`@ultra-moon are annotated
`encounterException: {reason: "form-conflated-encounter-data"}`, citing
the Bulbapedia row itself (no prose bullet exists for this one — it's a
PokeAPI data-modelling quirk, not a franchise mechanic).

### Fixtures (all dated 2026-09-15)

| Fixture | Contents |
|---|---|
| `scripts/fixtures/bulba-pages-2026-09-15/` | 22 frozen Bulbapedia fetches (page + 16 `Template:VexN` + Header/Footer + Clamperl/Huntail/Gorebyss species pages, the last 3 added M17c), 0 drift vs a live re-fetch |
| `scripts/fixtures/serebii-exclusives-2026-09-15/` | 14 full-HTML Serebii "Version Exclusives" pages, sha256-verified against a live re-fetch (12 from the M17-B first pass + rubysapphire/fireredleafgreen added during the Opus review round) |
| `scripts/fixtures/pokeapi-encounters-2026-09-15.json` | Compact `{id-or-slug: [version names]}` map, 415 keys (413 + Huntail/Gorebyss added M17c), live-verified |

### Known simplification (disclosed, not silently assumed)

`encounterless` (an `in[g]=true` row with zero PokeAPI encounters
anywhere) is scoped by the plan to base-stage species only; this
project's seeder carries no evolution-chain data of its own, so a small,
hand-verified `NOT_BASE_STAGE_EXEMPT` allowlist
(`scripts/lib/exclusives-annotations.mjs`) suppresses the check for the 4
known evolved species it would otherwise misfire on (Ampharos, Staraptor,
Ninetales, Muk — all reached only by evolving up, never a wild
encounter, in any game) rather than a general evolution-chain lookup.

### Ruby/Sapphire split (M17-A)

The combined `ruby-sapphire` `GameId` became two independently selectable
games, `ruby` and `sapphire` — version exclusives need to badge a species
exclusive to one member of a pair, which a single combined game id can't
represent. `getGame()`'s `LEGACY_GAME_ID_ALIASES` table resolves the old
`?game=ruby-sapphire` URL to the `ruby` entry by object identity, pinned
by `verify:dex-routing`. Everything keyed by **version group** rather than
by the per-game `GameId` stayed exactly as it was: `versionGroupName`/
`versionGroupId` (`"ruby-sapphire"`/5), `src/data/tms/ruby-sapphire.json`,
the `ruby-sapphire` sprite bucket, and every `version_group` match in the
evolution resolver — only the previously-combined `GameId` split, not the
underlying PokeAPI version group it names. Every `src`/`scripts` file with
a `GameId`-typed `"ruby-sapphire"` occurrence was re-keyed to both new
ids: `form-availability-exceptions.json`'s fx-001 (Deoxys per-game
defaults), 16 `form-evolutions.json` rows' `games` arrays,
`sprites.ts`'s `GAME_SPRITE_KEY` map, `tms.ts`'s totality map, and both
message catalogs' `games.*` name keys — see `docs/HANDOFF.md`'s M17
session record for the full file list and the Opus review rounds.

### M17-C additions

**UI go-live (`6303fc3`).** Detail pages render an `ExclusivityBanner`
(`detail.versionExclusive`/`detail.tradeOnly`, with
`detail.exclusiveContext.dlc`/`.whiteForest`/`.emeraldNationalDex` suffix
keys); dex grids render `dex.chipExclusive`/`dex.chipTradeOnly` chips on
`PokemonCard` and an availability `<select>` on `DexGrid`. 12 new message
keys, both `en` and `pt`, all checked for identical `{placeholder}` sets
by the gate's own UI-contract section (see below).

**The `scope` field.** `Exclusivity` gained an additive
`scope: "species" | "form"` field (never present in the M17-B shape).
`"form"` marks an answer that came from a single row — either a real form
slug, or (per C2) the species-default `"base"` row of a species that has
other rows too, which can legitimately disagree with a sibling row and so
does not speak for the whole species. `"species"` marks an answer from the
eligible-species OR-fold, or a `"base"` query that resolved the species'
only row in the family (trivially identical to the species-level fold).
Exists so a caller displaying a bare species name — the detail page's own
`<h1>`, or a dex-grid chip — can tell whether that name is actually
accurate for the whole species. Added during the M17-C Opus review round
(medium item 2) after the first pass's banner read "Basculin cannot be
obtained in Pokémon Sword without trading…" on Basculin's own "base" page,
phrasing a fact true only of the default form as if it were species-wide.

**Basculin naming disclosure.** The fix above closed the detail-page
case — Basculin's "base" page now composes `nameWithForm(displayName,
baseFormLabel)` ("Basculin · Standard Form") whenever `scope === "form"`
on a `"base"` query, so the banner names the form the fact is actually
about. Two places still do **not** carry that qualifier, disclosed rather
than fixed this milestone: the page's own `<h1>` still renders the bare
species name "Basculin" (unchanged M17-C behavior — no detail-page
surface has ever composed a form label into the `<h1>` for any species),
and the dex-grid chip (`PokemonCard`'s `exclusivity` prop) renders the
bare `"{game} only"`/`"Trade only"` text with no form qualifier at all —
`scope` is computed by `exclusivityForGame` but discarded at the
`buildExclusivity` hand-off in `gen/[genId]/page.tsx`, which passes only
the plain `ExclusivityStatus` literal to the client component (the same
bundle-size discipline that keeps `PokemonCard` from importing
`@/lib/exclusives` at all). A player who has only seen the grid chip has
no on-page signal that the fact concerns Basculin's default form
specifically, not the species as a whole.

**Indigo Disk fusion-forme fix (fx-053…fx-060).** M17-C's own dataset
rows for `kyurem-black`/`kyurem-white`/`necrozma-dawn`/`necrozma-dusk`
under Scarlet/Violet exposed a real, pre-existing M16b defect: these four
cross-generation alternate forms had no `includeGames` row for
Sword/Shield/Scarlet/Violet, so `formsForGame` silently returned only
`["base"]` for Kyurem (646) and Necrozma (800) under all four games. Fixed
with 8 new `form-availability-exceptions.json` rows, cited to Bulbapedia's
"Kyurem (Pokémon)" and "Necrozma (Pokémon)" pages plus the DNA Splicers/
N-Solarizer/N-Lunarizer item pages (each quote byte-verbatim, re-checked
online during the M17-C review round), frozen in a dated supplement
fixture, `scripts/fixtures/form-availability-exceptions-2026-09-15.json`.
`verify-form-availability.mjs`'s row-count pin moved from 51 to **59**.

**UI-contract gate section (`verify-exclusives.mjs` Part 9, G6).**
Offline-safe, no network calls: (1) every new message key exists in both
`en`/`pt`, non-empty, with identical `{placeholder}` sets between the two
catalogs; (2) `DexGrid.tsx`/`PokemonCard.tsx` import neither
`@/lib/exclusives` nor `version-exclusives.json` directly; (3) the detail
page (or its `ExclusivityBanner` helper) and the gen page both import
`exclusivityForGame` from `@/lib/exclusives`; (4) the detail page renders
an `<ExclusivityBanner>` element that receives the page's own
`activeFormSlug`, never a literal; (5) the gen page computes each entry's
exclusivity off that entry's own primary form slug (C2-correct), not a
species-wide default; (6) `exclusivityMapForGame` is empty for both
`legends-arceus` and `legends-za`; (7) `DexGrid` gates its availability
`<select>` on there being any exclusivity data at all for the active
game/dex; (8) `PokemonCard` renders `chipExclusive`/`chipTradeOnly` keyed
off its `exclusivity` prop. The M17-C Opus review round confirmed checks
(4) and (5) are independent assertions — deliberately guarding against the
M16b-C "inert regex" failure mode, where a single check could pass
vacuously if an unrelated string in the page also matched its pattern.

### M18-1 — Basculin Red-Striped is not obtainable in Ultra Moon (2026-09-15)

**Fact.** Bulbapedia "Basculin (Pokémon)" (revid 4626363, the same page
fx-024 already cites): "By contrast, in {{g|Ultra Sun and Ultra Moon}},
Red-Striped Basculin is exclusive to Ultra Sun and Blue-Striped Basculin
is exclusive to Ultra Moon." fx-024 (M16b-C) already excluded Blue-Striped
from Ultra Sun, but its own note flagged the companion fact — Red-Striped
(Basculin's "base" registry form) being excluded from Ultra Moon — as
inexpressible: every row in `form-availability-exceptions.json` is keyed
by a registry.json `slug`, and "base" was never one, so an excludeGames
row naming it would have ambiguously applied to every OTHER species' base
form too. `formsForGame(550, ultra-moon)` returned `["base",
"basculin-blue-striped"]` (Red-Striped as the default) until this
milestone; it should have returned `["basculin-blue-striped"]` only.

**Mechanism.** `_schema` (and its `excludeGames`/`includeGames`
`rowKinds` entries) now states that `slug: "base"` is legal on a row ONLY
when that row also carries `speciesId` — the row then applies to that one
species' own default form specifically, never to "base" as a shared
slug. `fx-061` is the first such row: `speciesId: 550`, `excludeGames`,
`games: ["ultra-moon"]`, citing the same fx-024 quote verbatim.
`src/lib/forms/registry.ts`'s `excludedByException`/`includedByException`
took an optional `speciesId` third argument: for every OTHER slug (a real
registry.json slug already belongs to exactly one species, so the
argument is irrelevant there) behaviour is unchanged; for the literal
string `"base"`, a row only matches when its OWN `speciesId` equals the
species being resolved, and a `speciesId`-less base row is ignored
outright (an invalid row the gate below catches, not a universal
exclusion). `formsForGame`'s three "base" call sites (a literal
dex-forms.json "base" row, the "no dex-forms row but plain species-list
membership" fallback, and the final "add base if nothing said otherwise"
step) all now pass `speciesId` through — the FIRST of these three was the
one silently letting Basculin's `updated-alola` dex row's literal "base"
member through unconditionally, unaffected by the exclusion, before this
fix. `primaryFormForGame`/`resolveForm`'s default-resolution chain also
gained a small fallback: when the computed default is "base" but "base"
is excluded for this exact species+game, the default becomes the FIRST
slug `formsForGame` actually offers there (Blue-Striped) rather than an
excluded "base" — never an invented slug, and never applied to an
explicit `?form=` request (`?form=base` under Ultra Moon still resolves
to `{slug: "base", available: false}`, rendering the existing
`formNotInGame` panel, exactly like any other excluded form request).

**Regression oracle.** `scripts/fixtures/forms-for-game-snapshot-
2026-09-15.json` freezes `formsForGame`/`primaryFormForGame` for every one
of the 210 registry-bearing species across all 38 games (7,980 pairs),
taken at HEAD `e0e4c83` (M17c), immediately before this change.
`verify-form-availability.mjs` asserts every pair still matches except the
one key this milestone exists to change, `550@ultra-moon` — and that the
allowlisted key actually DID change (never a silently-stale entry).
`verify-form-availability.mjs`'s row-count pin moved from 59 to **60**.

**Effects.** Under `?game=ultra-moon`, the detail page's default now
shows Blue-Striped (banner: "Basculin · Blue-Striped Form … cannot be
obtained in Pokémon Ultra Sun without trading"); `?form=base` still
renders the `formNotInGame` panel; `?game=ultra-sun` is unchanged
(Red-Striped/base, banner naming Ultra Moon); `?game=sun`/`?game=moon`
are unchanged (both forms, no split). `exclusivityForGame(550,
ultra-moon, "base")` still reports trade-only (that data was never wrong
— the form genuinely isn't obtainable natively there, only by trade),
consistent with the form now correctly not being offered as Ultra Moon's
own default.

**Grid-card follow-up fix (same day).** The resolver fix above did NOT
make the Alola-dex grid card correct on its own: `src/app/[locale]/gen/
[genId]/page.tsx`'s `buildFormInfo` computed each card's form via
`primaryFormForDex(speciesId, pokedexId)` — a function with no `game`
parameter, so it can never see a per-game exclusion like fx-061. Basculin's
card kept showing Red-Striped under `?game=ultra-moon` even after
`formsForGame`/`primaryFormForGame`/`resolveForm` were all fixed. Closed
with a new `primaryFormForDexInGame(speciesId, pokedexId, game)` helper
in `src/lib/forms/registry.ts`, re-exported through `src/lib/forms.ts`:
it starts from `primaryFormForDex`'s own answer, and — only when that
answer is an excluded `"base"` — falls back to the first `formsForGame`
slug this dex's own `rows` also lists (else the first `formsForGame`
slug overall, else the plain dex primary if `formsForGame` has nothing).
`buildFormInfo` now calls this helper with its own `game` parameter (the
function's local name for the page's `activeGame` argument);
`buildExclusivity` needed no change (it already keys off `buildFormInfo`'s
resulting slug).
Regression oracle: the same snapshot fixture gained a `dexInGame` section
— for every (pokedexId, gameId) pair any of the 38 games actually
declares and every species that dex models (51 pairs, 11,340 triples),
the PRE-CHANGE baseline (plain `primaryFormForDex`, itself untouched by
this fix) is frozen; the gate asserts the new helper matches it
everywhere except `550@updated-alola@ultra-moon`, pinned to
`basculin-blue-striped`. `verify-exclusives.mjs`'s UI-contract section
also asserts (mutation-tested both directions) that `buildFormInfo` calls
`primaryFormForDexInGame`, not the bare `primaryFormForDex`. Byte-compared
an unrelated grid (`/en/gen/8?game=sword`) between a pre-fix and post-fix
build: the embedded `formInfo` (400 entries) and `exclusivity` map (55
entries) are identical, confirming zero incidental regression.

### M18-3 — Basculegion gender wording, DLC pack names in pt-BR, Ursaluna closure (2026-09-15)

**Item A (Basculegion AND Oinkologne).** `form-evolutions.json` rows
fe-113/fe-114 (Basculegion) and fe-115/fe-116 (Oinkologne) were already
correctly curated (male → base, female → the `-female` slug, and
`messages/*.json` already had `recoilDamageGender`) — the bug was in
`EvolutionChainView.tsx`'s render layer, not the data. `buildFormOverlay`
groups form-gated-pair matches by resolved child form
(`matchesByChildForm`), but the `columns` model keys ONE card per species
per column: when a pair genuinely resolves to more than one child FORM,
the pre-M18-3 code always collapsed every group into a single card (the
FIRST group's form/sprite) and folded every other group's method into
that one card's `alternatives` — the same simplification already
accepted for Toxtricity's nature split (fe-109/fe-110, both destinations
cosmetically "the same evolution either way"). For Basculegion and
Oinkologne the two destinations are different forms with their own
sprite and their own page (`?form=basculegion-female` /
`?form=oinkologne-female`), so that collapse silently dropped the female
destination's own card and link entirely.

**Fix, round 1 (Opus review FAIL)** —
`src/components/detail/EvolutionChainView.tsx` only, no data file
changed: a new branch inside `buildFormOverlay`'s form-gated-pair
handling detected a form-gated pair whose matched-row groups were ALL
individually gender-tagged and pushed ONE `OverlayStage` per group
instead of collapsing them. **This first cut was too broad**: enumerating
every `form-evolutions.json` pair with more than one child-form group
shows it ALSO fires for Burmy → Wormadam (fe-096/fe-097/fe-098 — base/
sandy/trash cloaks), because all three rows happen to carry the exact
SAME `gender: "female"` (the cloak is decided by which Burmy the player
already caught, not by anything the evolution method itself encodes —
Wormadam is genuinely ONE destination with 3 unmodelled-cloak captions,
not three real destinations). The first cut would have rendered three
Wormadam cards, each captioned identically "Level 20 (female)" — wrong.

**Fix, round 2 (this milestone's shipped state).** The predicate
(`isGenderSplitAcrossForms` in `src/lib/evolution-overlay.ts`, see the
extraction note below) now additionally requires every group's `gender`
to be **pairwise distinct**, not merely present: Basculegion (male vs.
female) and Oinkologne (male vs. female) both qualify and render as two
cards; Burmy's three identically-`"female"`-tagged groups now correctly
fail the check and fall through to the pre-M18-3 single-card +
`alternatives` path, unchanged from before this milestone. Toxtricity's
nature-split rows (fe-109/fe-110) carry no `gender` field at all and
were never eligible to enter this branch in the first place, in either
round.

**Mechanism (both qualifying species).** The render loop's `key` changed
from `stage.speciesId` to `` `${stage.speciesId}-${stage.formSlug}` ``
(two cards can now share a species id), `StageCard`'s Link now includes
`&form=${stage.formSlug}` for any non-"base" destination, and `StageCard`
gained a `currentFormSlug` prop so only the card matching the page's OWN
active form is treated as "you are here" (no link) — the sibling card
must still link out even though it shares the page's species id.
**NB-2 (disclosure):** the `&form=` link change is chain-WIDE, not
scoped to the two gender-split species — every non-root ancestor card
in the evolution chain now links with `?form=<slug>` whenever its own
`formSlug` isn't "base" (previously every evolution-stage link ignored
form entirely regardless of the card's own form). This was harmless
everywhere else before this milestone (every other stage's `formSlug`
was already either "base" or the one form a plain form-gated pair
resolves to — i.e. already the destination the card's sprite/label
showed — so the link target simply gained the query param that page's
content already implied), and it is what makes the Basculegion-female/
Oinkologne-female card link anywhere useful at all; verified against
Meowth → Persian/Perrserker (`/pokemon/53?game=sword`, a non-base
ancestor card) that the pre-existing single-destination link behaviour
is unchanged in substance, only the URL now explicitly names the form.

**Extraction (Opus review round 2, gate-coverage fix).**
`dexIdsForGame`/`buildFormOverlay` and their private helpers
(`resolveRowFormSlug`, `fromSpeciesId`, `rowAppliesToForm`,
`parentFormOfRow`, `resolveAncestorForm`) moved out of
`EvolutionChainView.tsx` (a `"use client"` component) into a new,
plain module `src/lib/evolution-overlay.ts` — verbatim, no behaviour
change, zero "@/" imports OF ITS OWN (same constraint as `evolution.ts`/
`games.ts`), so `scripts/verify-evolution.mjs` can dynamically `import()`
it by URL (the same trick already used there for `evolution.ts`/
`games.ts`) and drive the EXACT function the UI renders from, rather
than only asserting `form-evolutions.json`'s own row shape. Unlike
`evolution.ts`/`games.ts`, though, `evolution-overlay.ts` itself imports
`./dex.ts` and `./availability.ts`, which DO carry "@/" imports one level
deeper — so as of this milestone `npm run verify:evolution` requires the
alias-hook (`package.json`'s script now runs `node
--experimental-strip-types --import ./scripts/lib/alias-hook.mjs
scripts/verify-evolution.mjs`, same flags every other "@/"-importing
gate already used); running the bare `node scripts/verify-evolution.mjs`
command now crashes with `ERR_MODULE_NOT_FOUND '@/data'`.

**Gate.** `scripts/verify-evolution.mjs` gains two layers: (1) three
named checks asserting fe-113/fe-114's own row shape directly (species/
form/method/gender, and that the two rows' `to.form` AND `gender` are
both pairwise different); (2) `runOverlayGenderSplitChecks()` — offline-
safe, driven by four frozen PokeAPI `/evolution-chain/{id}` payloads
under `scripts/fixtures/evolution-chains-2026-09-15/` (Basculin chain
280, Lechonk chain 481, Burmy chain 213, Toxel chain 446, each dated and
carrying a live-re-fetch WARN-on-drift online sub-block) — which calls
the REAL, imported `buildFormOverlay` and asserts: Basculin White-Striped
→ Basculegion renders 2 stages (base/male + basculegion-female/female)
under both Scarlet and Legends: Arceus; Lechonk → Oinkologne renders 2
stages (base/male + oinkologne-female/female) under Scarlet; Burmy →
Wormadam renders exactly 1 stage with 2 `alternatives` under Diamond
(the predicate correctly does NOT fire); Toxel → Toxtricity renders
exactly 1 stage with 1 `alternatives` under Scarlet (nature-split,
unaffected). **Mutation tests** (both directions, since `buildFormOverlay`
is imported as an opaque function with no runtime seam to swap its
internal predicate): a small, clearly-labeled inline reproduction of the
OLD (round-1) "every group has SOME gender" predicate is run against the
real fe-096/fe-097/fe-098 rows and shown to incorrectly return `true`
(would classify Burmy as a gender split) — proving that reverting to the
round-1 predicate is exactly the regression the real, imported-function
Burmy assertion above would catch (it currently asserts exactly 1 stage;
under the round-1 predicate the overlay would produce 3); a matching
check on the CURRENT pairwise-distinct predicate confirms it correctly
returns `false` for Burmy and `true` for Basculegion (fe-113/fe-114),
so the discriminator doesn't just reject everything.

**Acceptance** (manual, `npm run dev`/`npm run start`, browser-rendered —
this component fetches its data client-side, so a plain `curl` never
shows the evolution section; verified via the Browser pane instead):
`/en/pokemon/550?game=scarlet&form=basculin-white-striped` and the PT
equivalent, plus `?game=legends-arceus&form=basculin-white-striped`, all
render TWO Basculegion cards — "Take at least 294 recoil damage from
its own moves without fainting (male)"/"(macho)" (linking to the base
Basculegion page) and "…(female)"/"…(fêmea)" (linking to
`?form=basculegion-female`); `/en/pokemon/915?game=scarlet` (Lechonk)
renders TWO Oinkologne cards the same way (male → base, female →
`?form=oinkologne-female`); `/en/pokemon/412?game=diamond` (Burmy) and
`/en/pokemon/848?game=scarlet` (Toxel) both render exactly ONE
Wormadam/Toxtricity card each, with the pre-existing "X or Y" combined
caption — unchanged from HEAD `c9137f2` (M18-2).

**Item B (DLC pack names in pt-BR).** Fetched all five DLC pages via the
MediaWiki API (`action=query&prop=revisions&rvprop=ids|content`, UA
`DefinitiveDex/M18-3 (contact: s0ckzz@gmail.com)`), frozen under
`scripts/fixtures/bulba-pages-2026-09-15/`: "The Isle of Armor" (revid
4615278), "The Crown Tundra" (4618288), "The Teal Mask" (4623622), "The
Indigo Disk" (4615277), and "Mega Dimension" (4615231 — confirmed exact
title via MediaWiki search; Bulbapedia's own page is titled plainly
"Mega Dimension", not "Pokémon Legends: Z-A – Mega Dimension"). Every
page's "In other languages" `{{Langtable}}` was extracted byte-verbatim
(brace-depth-matched, not a regex) into
`scripts/fixtures/dlc-names-2026-09-15.json` as `{key, en, ptBR, title,
revid, quote, source}`. **Finding: none of the five pages carry a
`pt`/`pt_br` row** — only `zh_yue`/`zh_cmn`/`fr`/`de`/`it`/`ko`/`es`
(plus `ru`/`th` for the two Sw/Sh packs, `es_la`/`es_eu` for Mega
Dimension). All five entries are therefore `source: "english-fallback"`,
`ptBR: null`, with the quoted Langtable block itself as the absence
proof. `messages/pt.json`'s `forms.dlcBadge.*`, `tms.dlcMegaDimension`
and `home.desc.9` already held the correct fallback value (the bare
English proper noun) for all five — no textual change was needed;
`messages/en.json` is untouched. **Gate.**
`scripts/verify-exclusives.mjs` PART 9 (the file that already reads both
message catalogs) gains section 9.7: asserts the fixture has exactly the
5 expected keys, that each `forms.dlcBadge.*`/`tms.dlcMegaDimension` pt
value equals the fixture's expected value (english-fallback → `en`),
that each fixture quote is byte-verbatim in the frozen page and its
revid matches, that the quoted Langtable genuinely carries no
`pt`/`pt_br` row, and (online only) a live re-fetch of all five titles
re-confirming the same absence, WARNing (not failing) on revid drift —
same convention as PART 3's existing Bulbapedia re-fetch. **NB-3
(Opus review note):** the offline "pt value equals fixture" and "quote
carries no pt/pt_br row" checks are static-text assertions against the
frozen page — they alone cannot detect Bulbapedia adding a genuine
Brazilian Portuguese name after 2026-09-15. That detection is what the
online re-fetch sub-block (WARN-on-drift, run every time `verify:all`
runs with network access) actually provides; the english-fallback
conclusion this section reports should be read as "true as of the
frozen fixture, continuously re-checked online," not as a one-time,
permanently-settled fact from the offline gate alone.

**Item C (Ursaluna closure).** Bulbapedia "Ursaluna (Pokémon)" (revid
4621568, exactly the plan's expected value) Game locations section:
`{{Availability/Entry2/None|v=Scarlet|v2=Violet|area={{g|HOME}},
[[Evolution|Evolve]] {{p|Ursaring}} in {{g|Legends: Arceus}}
<small>('''regular form''')</small><br>[[Trade]]
<small>('''Bloodmoon''')</small> <sup>Version 2.0.1+</sup>}}` — the
REGULAR form is reachable in Scarlet/Violet only via HOME transfer or
evolving Ursaring in Legends: Arceus, never natively in-game; Bloodmoon
Ursaluna is Trade-only (post-2.0.1 / The Hidden Treasure of Area Zero).
So `formsForGame(901, scarlet) == ["ursaluna-bloodmoon"]` and Kitakami's
dex row were already correct, and the `?form=base` panel (rendering the
regular form as not natively obtainable) is the intended outcome, not a
gap. Frozen the page under `scripts/fixtures/bulba-pages-2026-09-15/
Ursaluna_Pokemon.json` and ALSO appended it (title-keyed
`{title, revid, wikitext}`) to the existing M17-C dated companion fixture
`scripts/fixtures/form-availability-exceptions-2026-09-15.json` (a plain
merge, same mechanism `verify-form-availability.mjs` already uses to
combine that file with the base `…-2026-09-14.json` fixture — no
existing key in either file was touched). Added a
`verifiedNoExceptionNeeded` entry (`slug: "ursaluna-bloodmoon"`) quoting
the Game-locations line above byte-verbatim, moving the VNEN count pin
from 33 to **34**. **NB-4 (Opus review round 2):** the entry is
necessarily KEYED on the `ursaluna-bloodmoon` slug — a
`verifiedNoExceptionNeeded` row requires a real registry.json slug, and
"base" would need the M18-1 `speciesId`-keyed schema extension, which
this fact doesn't need — but the FACT it confirms is about the REGULAR
(base) form's Scarlet/Violet unavailability, not about
`ursaluna-bloodmoon`'s own availability (never in question; Bloodmoon
was already correctly Trade-only-tagged and dex-listed). The entry's own
`note` field states this explicitly. Both regression oracles
(`forms-for-game-snapshot-2026-09-15.json`,
`battle-forms-snapshot-2026-09-15.json`) show **zero** new diffs — the
M18-1 allowlist (`550@ultra-moon` / `550@updated-alola@ultra-moon`) is
unchanged, and the M18-2 6-key Gigantamax allowlist is unchanged.

**Gate counts, this milestone** (the three gates items A/B/C touched, vs.
the M18-2 baseline recorded in `docs/HANDOFF.md`'s own status block; the
other 14 gates are unaffected by this milestone and keep their
previously-documented counts): `evolution` 190 online / 28 offline (was
175/20 — item A adds 3 always-on data-shape checks that happen to sit
inside this gate's existing online-only Farfetch'd/Sirfetch'd block (no
offline-count change from these 3, same pre-existing convention as
fe-022/fe-060/fe-034), plus Opus review round 2's
`runOverlayGenderSplitChecks()` -- 8 checks that run BOTH online and
offline (4 overlay-stage-count assertions driven by frozen chain
fixtures, 4 mutation-test assertions) and 4 more that are online-only
(the live chain re-fetch/WARN sub-block) -- so offline gains exactly 8
(20 → 28) and online gains 8 + 4 = 12 (178 → 190) over the round-1
total); `exclusives` 246 online / 211 offline (was
218/188 — item B's PART 9.7 adds the DLC-name checks, mostly
offline-safe, plus 5 online-only re-fetch checks); `form-availability`
257 online / 219 offline (**unchanged** — item C's VNEN entry adds one
more quote to the existing byte-verbatim aggregate check and moves the
count-pin's target number from 33 to 34, but adds no NEW `check()` call
of its own, so the gate's total check count is the same as the M18-2
baseline). 17/17 gates still pass, both online (`npm run verify:all`)
and offline (`npm run verify:offline`).

### M18-4 — Cherrim Sunshine's Gen IV/V sprites, a cited exception (2026-09-15)

`GET /pokemon-form/cherrim-sunshine` was re-verified live (UA
`DefinitiveDex/M18-4 (contact: s0ckzz@gmail.com)`): its `sprites.versions`
object carries `generation-ix.scarlet-violet` (both `front_default` and
`front_female` null — not a real declaration) and
`generation-viii.brilliant-diamond-shining-pearl` (`front_default`
populated) — **no other generation key is present at all**, matching
M16b-A's original finding. Yet four raw.githubusercontent.com URLs the
API never mentions resolve live and correctly:
`sprites/pokemon/versions/generation-iv/diamond-pearl/421-sunshine.png`
(817 bytes), `.../generation-iv/platinum/421-sunshine.png` (618 bytes),
`.../generation-iv/heartgold-soulsilver/421-sunshine.png` (742 bytes),
`.../generation-v/black-white/421-sunshine.png` (553 bytes) — all HTTP
200, `image/png`, sha256-recorded. (The `10046.png`-style id-based naming
every other Gen IV/V form sprite in this project uses is a 404 here in
Gen IV; Black/White does also happen to serve a `10046.png`, but that is
Scizor Mega's id in this project's own registry, an unrelated collision,
not Cherrim's.)

Rather than construct these four URLs by pattern (the discipline M16b-A
established and this project has never broken — see the `deoxys-defense`/
`emerald` precedent from M16), they are recorded as an explicit, cited
exception: `scripts/fixtures/sprite-exceptions-2026-09-15.json` carries
the PokeAPI declaration snapshot
(`pokeapiDeclaration.declaredVersions: ["generation-viii/brilliant-diamond-shining-pearl"]`)
and, per URL, `{slug, bucket, url, reason:
"pokeapi-form-sprites-undeclared", probe: {status, contentType, bytes,
sha256, fetchedAt}}`. `scripts/seed-sprites.mjs` applies this fixture as a
**post-pass**, after both form-variety API passes (`FORM_VARIETIES` and
`FORM_ID_VARIETIES`) populate `formOut`/`formDefault` — so a future re-seed
without any code change still reproduces the same four entries, and the
seeder refuses (throws) if a bucket's slug already carries a *different*,
API-declared URL at apply time (the "PokeAPI started declaring this for
real" case, meant to be caught here loudly rather than silently
overwritten).

`scripts/verify-sprites.mjs` gates the exception closed-list: (1) offline,
every exception row carries recorded `probe.sha256`/`probe.bytes`; (2)
offline, each exception's URL is present **verbatim** in its named bucket;
(3) offline, the excepted slug is confirmed **absent** from every other
form-sprite bucket that is neither declared by the fixture's own
declaration snapshot nor covered by an exception row for that bucket — the
actual closed-list property, checked structurally rather than assumed; (4)
online, each exception URL is re-fetched (200 + `image/png` + sha256
match → PASS; a byte-length change → FAIL (not a lossless
re-optimization); a sha256 drift at the same byte length → WARN, counted
in the gate's tail line; a fetch error → FAIL); (5) online,
`/pokemon-form/cherrim-sunshine` is
re-fetched and its non-null-`front_default` version set is asserted to
still equal exactly the fixture's `declaredVersions` — if PokeAPI ever
declares a real sprite for one of the four excepted buckets, this FAILs
with an explicit "retire the exception" message instead of silently
tolerating a URL that duplicates what the API would now provide directly.

Per-bucket coverage pins (`EXPECTED_FORM_BUCKET_COVERAGE`) moved
`diamond-pearl` 8→9, `platinum` 15→16, `heartgold-soulsilver` 15→16,
`black-white` 268→269 (each +1 for `cherrim-sunshine`); `git diff --stat`
on `src/data/sprites/forms/` after the seed run touched exactly those four
files, one inserted key each, nothing else. `sprites` gate counts moved
294→302 online (0 skipped, unchanged) and 136→139 offline (3→4 skipped —
the new online-only re-probe/declaration-recheck block collapses to one
`SKIPPED (offline)` line when `--offline` is passed). No other gate is
affected; `verify:forms`/`verify:form-availability` (the two forms
snapshot oracles) have zero diff from this milestone, since sprite data
plays no part in either — confirmed by re-running both.

Runtime: no code change. `formSpriteForGame("cherrim-sunshine", <game>)`
(`src/lib/forms/registry.ts`) now resolves the bucket URL for
diamond/pearl, platinum, heartgold/soulsilver and black/white the same
way it already did for brilliant-diamond-shining-pearl; every other game
still falls through to `forms/default.json`, unchanged.
`HeaderDetails`/`formLearnsetVariety`'s base-record fallback for `formId`
rows (`GET /pokemon/cherrim-sunshine` is itself a 404) is unrelated and
untouched. **No renderer consumes this URL today**: `cherrim-sunshine` is
`battleOnly: true`, so `resolveForm`/`formsForGame` never mark it
available via `?form=`, in any game (confirmed unchanged for
brilliant-diamond-shining-pearl too — `?form=cherrim-sunshine` renders
the not-in-game panel there as well, before and after this milestone),
and `BattleFormsSection.tsx`'s battle-only block (the section that
actually lists Sunshine Form per game) renders text/stats only, no
`<img>` — this milestone closes the data gap and is a prerequisite for a
future battle-form sprite UI, not a visible change on its own. See
`docs/HANDOFF.md`'s residual-gaps section for the closed bullet and the
new UI-revamp note.

### M18-5 — Showdown pin: a re-seed now keeps the 5 adjudicated Z-A Mega abilities AND the 4 documented baseForm rows (2026-09-15)

See the two M18-5 paragraphs inlined above (right after "Mega/Primal
ability rule (adjudicated)") for both fixes -- the ability-pins override
pass, and the coordinator-amendment baseForm-pins pass folded into the
same milestone after the first reproducibility run surfaced the gap.
Reproducibility detail: this milestone's `POKEAPI_CACHE_DIR` already held
every entry `seed-forms.mjs` needs (Showdown pokedex.ts + all gen mods,
every `/pokemon`, `/pokemon-form`, `/pokemon-species` and the ability
index for all 270 registry rows), so `npm run seed:forms` was run for
real (not `--dry-run`) twice in a row, with both override passes in
place. Stated precisely: both runs left EVERY file the seeder writes --
`registry.json` included -- with bytes equal to the committed HEAD blob,
confirmed via `git hash-object --no-filters <path>` matching
`git rev-parse HEAD:<path>` exactly, for `registry.json`, all 7
`gen{3..9}.json` files, and both `overrides/legends-*.json` files, both
runs (`--no-filters` matters on this Windows checkout: with
`core.autocrlf=true`, a plain `git hash-object` silently applies a CRLF
clean filter before hashing, which can mask a real difference between the
seeder's LF output and a CRLF-smudged working-tree copy; the seeder's own
`writeOut`/`writeFileSync` never rewrites line endings, so its output is
directly comparable to the committed LF blob). `git status --short --
src/data` is empty after each run, with one caveat worth stating rather
than glossing over: `git status --short` did at times flag `registry.json`
as modified even though its content hash matched HEAD exactly -- a stale
git index stat entry (an artifact of `core.autocrlf=true` combined with
this working copy's own earlier `git checkout --` calls), not a real
content diff; it clears on the next `git checkout --`/index refresh and
was independently confirmed spurious via `cmp` and a byte-count-zero
`git diff` before being cleared.

`verify-forms.mjs`'s two new sections were each mutation-tested by hand,
scoped precisely to the actual load expression (not the surrounding
comments/log lines, which still mention the real filename): renaming ONLY
the `readFileSync(join(FIXTURES_DIR, "..."))` argument --
`forms-ability-pins-2026-09-13.json` → a nonexistent name for section
16's load call, `forms-baseform-2026-09-14.json` → a nonexistent name for
section 17's -- made BOTH of that section's checks (the structural regex
and the unit-drive, which reads the same now-renamed fixture path) FAIL
as expected: the structural check because its regex is now scoped to
`join(FIXTURES_DIR, "forms-...-2026-09-1{3,4}.json")` specifically (a
plain `.includes()` on the bare filename was tried first and did NOT
catch this mutation, since the filename still appeared in nearby comments
-- tightened per Opus review, see the fixed regex in section 16/17's own
code), and the unit-drive because it calls the real exported function,
which now throws `ENOENT` reading the renamed path. Reverting made the
gate green again at 93/93 (online) and 67/67 (offline,
ability-index-cache-served). `npm run verify:seeders` (which spawns every
`seed-*.mjs` under `--dry-run`, including `seed-forms.mjs`) stayed green
throughout.

### Gate ordinals and counts, refreshed 2026-09-15

**Superseded by the "(M18-5)" dated block below** (repo convention:
append-and-supersede, not overwrite-in-place -- restored here verbatim
from `git show HEAD:docs/DATA-SOURCES.md` since an earlier pass of this
same M18-5 milestone had rewritten this block in place instead of
appending a new one).

`verify:all` now runs **17** gates (`verify:exclusives` added at the final
position, after `verify:form-availability`). Live counts from `npm run
verify:all`'s own PASS/FAIL summary: `history` 81, `dex` 341, `sprites`
294, `stats` 271, `abilities` 3134, `moves` 5103, `learnsets` 131,
`evolution` 175, `tms` 429, `type-chart` 234, `capabilities` 772,
`dex-routing` 1005, `availability` 138, `seeders` 292, `forms` 75,
`form-availability` 243 (1 skip: the DLC oracle's mega/primal/fusion
slugs with no dex-forms.json membership), `exclusives` 176 — **12,894
checks total**. `npm run verify:offline`: **3,986 checks run** across the
same 17 gates — `history` 2 (2 skipped), `dex` 201 (27), `sprites` 136
(3), `stats` 54 (11), `abilities` 19 (7), `moves` 224 (2), `learnsets` 69
(2), `evolution` 20 (8), `tms` 417 (6), `type-chart` 234 (0),
`capabilities` 772 (0), `dex-routing` 1005 (0), `availability` 138 (0),
`seeders` 292 (0), `forms` 49 (0 tallied by that gate's own summary
format, which reports "N checks run, 0 failed." rather than a skip count
— 8 informational `SKIPPED (offline):` lines print within its own
section), `form-availability` 205 (4), `exclusives` 149 (2). (Superseded
for `evolution`/`exclusives`/`form-availability` by M18-3's own counts
immediately above; the other 14 gates' counts here are still current as
of this milestone.)

### Gate ordinals and counts, refreshed 2026-09-15 (M18-5)

`verify:all` runs **17** gates (`verify:exclusives` added at the final
position, after `verify:form-availability`). Live counts from `npm run
verify:all`'s own PASS/FAIL summary, re-run for M18-5 (both the
ability-pins AND baseForm-pins passes in place): `history` 87, `dex` 341,
`sprites` 302, `stats` 271, `abilities` 3134, `moves` 5103, `learnsets`
131, `evolution` 190, `tms` 429, `type-chart` 234, `capabilities` 772,
`dex-routing` 1005, `availability` 138, `seeders` 292, `forms` 93 (+8 from
M18-5's own sections 16+17 -- structural check + unit-drive for each of
the two override passes -- on top of drift already present from
M18-2/M18-4 that this block had not previously re-tallied),
`form-availability` 257 (1 skip), `exclusives` 246 — **13,025 checks
total**. `npm run verify:offline`: **4,091 checks run** across the same 17
gates — `history` 2 (4 skipped), `dex` 201 (27), `sprites` 139 (4), `stats`
54 (11), `abilities` 19 (7), `moves` 224 (2), `learnsets` 69 (2),
`evolution` 28 (8), `tms` 417 (6), `type-chart` 234 (0), `capabilities`
772 (0), `dex-routing` 1005 (0), `availability` 138 (0), `seeders` 292 (0),
`forms` 67 (0 tallied by that gate's own summary format, which reports "N
checks run, 0 failed." rather than a skip count — 8 informational
`SKIPPED (offline):` lines print within its own section),
`form-availability` 219 (4), `exclusives` 211 (4). These supersede the
M18-3/M18-4 counts above for every gate (a full live re-run was done for
this refresh, not just the gates this milestone touched).

## U5 — Move → Pokémon index (2026-09-18, Part A / data layer)

`src/data/learnsets/by-move/<version-group>.json` (21 files) is the
inverted index `/moves/[move]` (U5 Part B) reads: for each of the 21
turn-based version groups a registered game uses (derived live from
`GAMES`, never hardcoded a second time — see the note below on the
plan's own miscount), "which Pokémon (and which of their registry-listed
alternate forms) learn this move, by which method, at what level" —
exactly the data `MoveTable.tsx`'s `buildGroups` already renders per
species, inverted and committed instead of recomputed per request.

**Source**: the SAME local PokeAPI cache every other seeder in this
project reads (`scripts/lib/cache.mjs`'s `CACHE_DIR`,
`%TEMP%/pokedex-pokeapi-cache`) — each cached `/pokemon/{id}` record's
`moves[].version_group_details[]`. Seeding is fully offline: all 1,351
ids this task needs (1,025 species + every one of the 269 non-`formId`
registry rows' own `pokemonId` — cherrim-sunshine, the one `formId` row,
is a PokeAPI pokemon-*form*, not its own "pokemon" resource, per
`formLearnsetVariety`'s own doc comment) were already cached by prior
seed runs; `scripts/seed-learnset-index.mjs --dry-run` exits 0 with no
network.

**Shape** (minified JSON, LF, trailing newline; moves sorted by name;
entries sorted by `(speciesId, slug, level)` — "" sorts before any real
slug, so a species' own base-form rows lead its group):
```
{ "source": "PokeAPI /pokemon/{id} version_group_details (local cache …, captured 2026-09-18)",
  "capturedAt": "2026-09-18", "versionGroup": "red-blue",
  "moves": { "thunderbolt": { "level-up": [[26,26]], "machine": [[19],[20],[25],[26],…] } } }
```
`[speciesId, level, slug?]` for `level-up`; `[speciesId, slug?]`
otherwise; `slug` omitted for a species' base form. Form rows come from
every registry slug whose `formLearnsetVariety(slug) !== null` (i.e.
every registry row except `cherrim-sunshine`), read from that row's own
`pokemonId` record — NOT from every PokeAPI variety the local cache
happens to hold (see "raw-cache vs. in-scope row counts" below for why
that distinction matters and how big the gap actually is).

**Drop rules**: only `level-up`/`machine`/`tutor`/`egg` rows are kept —
every other PokeAPI learn method found live in the cache
(`stadium-surfing-pikachu`, `light-ball-egg`, `form-change`,
`zygarde-cube`; `train`/`colosseum`/`xd`/`champions`/`red-green-japan`/
`blue-japan` version groups are ignored outright, not counted as
"dropped", since they were never this task's data to begin with) is
dropped and counted per version group in the fixture manifest
(`scripts/fixtures/learnset-index-2026-09-18.json`). Totals across all
21 files: `form-change` 59, `light-ball-egg` 10,
`stadium-surfing-pikachu` 2, `zygarde-cube` 30 — **101 rows dropped
total**, every one a genuine non-standard PokeAPI learn tag (Stadium's
mail-order Surfing Pikachu move, the Gen II Light Ball Pichu egg-move
quirk, Rotom/Giratina/Shaymin/Hoopa/Zygarde form-locked moves, Zygarde's
Core-only Thousand Arrows/Waves), never a data-quality problem. A move
name that fails `moveForGen(name, gen)` is separately dropped and
recorded in `droppedMoveNames` — **investigated, count is 0 across every
one of the 21 files** (no PokeAPI move name in this cache's
`version_group_details` failed to resolve against this project's own
curated per-generation move data).

### Dataset numbers per version group (rows = kept entries only; forms = entries carrying a non-base slug)

| version group | moves | rows | level-up | machine | tutor | egg | form rows |
|---|--:|--:|--:|--:|--:|--:|--:|
| red-blue | 163 | 4,127 | 1,090 | 3,037 | 0 | 0 | 0 |
| yellow | 164 | 4,151 | 1,108 | 3,043 | 0 | 0 | 0 |
| gold-silver | 250 | 9,056 | 2,206 | 6,372 | 0 | 478 | 0 |
| crystal | 250 | 9,286 | 2,214 | 6,372 | 220 | 480 | 0 |
| ruby-sapphire | 348 | 13,955 | 3,971 | 9,005 | 0 | 979 | 108 |
| emerald | 348 | 19,303 | 3,971 | 9,005 | 5,348 | 979 | 218 |
| firered-leafgreen | 352 | 16,486 | 4,049 | 9,041 | 2,417 | 979 | 243 |
| diamond-pearl | 465 | 26,300 | 6,619 | 17,920 | 32 | 1,729 | 455 |
| platinum | 465 | 30,890 | 6,775 | 18,151 | 4,235 | 1,729 | 892 |
| heartgold-soulsilver | 464 | 32,209 | 6,786 | 18,207 | 5,352 | 1,864 | 926 |
| black-white | 554 | 33,749 | 9,709 | 21,145 | 94 | 2,801 | 904 |
| black-2-white-2 | 556 | 41,477 | 9,935 | 21,350 | 7,391 | 2,801 | 1,451 |
| x-y | 608 | 42,828 | 12,330 | 27,143 | 130 | 3,225 | 3,770 |
| omega-ruby-alpha-sapphire | 612 | 53,958 | 12,893 | 28,928 | 8,887 | 3,250 | 6,229 |
| sun-moon | 663 | 47,975 | 15,053 | 29,231 | 172 | 3,519 | 6,395 |
| ultra-sun-ultra-moon | 666 | 59,777 | 15,243 | 29,556 | 11,338 | 3,640 | 8,348 |
| lets-go-pikachu-lets-go-eevee | 223 | 5,776 | 2,258 | 3,507 | 11 | 0 | 1,207 |
| sword-shield | 637 | 43,320 | 11,342 | 29,373 | 1,146 | 1,459 | 4,638 |
| brilliant-diamond-shining-pearl | 506 | 24,797 | 7,851 | 14,945 | 32 | 1,969 | 157 |
| legends-arceus | 175 | 2,230 | 1,901 | 0 | 329 | 0 | 448 |
| scarlet-violet | 679 | 52,467 | 12,281 | 37,533 | 4 | 2,649 | 6,498 |

Legends: Arceus's `machine` column is 0 by design (`capabilities.hasTms:
false` — see `PLA_CAPS`'s own citation elsewhere in this document); its
`tutor` column (329) is PokeAPI's move-shop tag, the same thin coverage
`caveats.plaStyles` already discloses for the ordinary move table (only
20 of 242 Hisui species have any tutor-move data at all, per this
project's own prior finding — unchanged here, simply inherited by this
index).

### Raw-cache vs. in-scope row counts (a discrepancy worth recording)

The U5 plan's own "FACTS" section quotes a per-version-group
`version_group_details` row count measured directly from the cache
(e.g. "scarlet-violet 54,658"). Re-measured here on the *committed,
in-scope* dataset: scarlet-violet is 52,467 kept rows (+5 dropped
`form-change` rows = 52,472 raw — still short of 54,658 by 2,186). The
gap is NOT a bug: the local cache holds **326** cached PokeAPI varieties
total, but this project's own form registry
(`src/data/forms/registry.json`) models only **269** of them as
first-class, dex-visible rows — the other **57** are cached incidentally
(fetched as a side effect of some other seeder's own needs) and are
every one of them a cosmetic/battle-state PokeAPI variety this project
has *already*, independently decided not to model as its own row:
event/promotional Pikachu costumes (cap/cosplay formes), Totem-sized
Pokémon (`README.md`'s own "Known limitations": "a cosmetic size
variant, not a species/form fact"), Minior's 11 extra
color/meteor-vs-core varieties (only `minior-red` is a registry row,
carrying the other six colors via `cosmeticVariants`, per
`FormRegistryRow`'s own doc comment), Zygarde's Power Construct ability
duplicates, Magearna Original color, Eternatus Eternamax (explicitly
"no data changes… same treatment as Terastal" per `README.md`), Zarude
Dada, Dudunsparce Three-Segment / Maushold Family-of-Three / Tatsugiri
Droopy-Stretchy rarity cosmetics, Squawkabilly's plumage colors (this
species has NO registry row at all — not modeled as forms in this
project at any milestone), and Koraidon/Miraidon's battle-state
build/mode formes. Confirmed by directly diffing the cache's variety id
set against `registry.json`'s `pokemonId` set (57 extra ids, every one
individually identified and check against the cached record's own
`name` field) rather than assumed. This dataset's row counts are the
*correct, in-scope* figures — consistent with every other form-aware
dataset this project ships, none of which model these 57 varieties
either — not a shortfall against the plan's raw-cache figure.

Separately, the plan's own prose lists "20" turn-based version groups
but its own enumerated list, read literally, already names **21**
(scarlet-violet is the 21st) — `scripts/seed-learnset-index.mjs` derives
this list live from `GAMES` rather than hardcoding either number, so
this is a labeling correction, not a functional gap.

### `learnersForMove` API (`src/lib/learnset-index.ts`)

```ts
export type LearnMethod = "level-up" | "machine" | "tutor" | "egg";
export interface LearnerRow {
  speciesId: number;
  slug: string; // "base" | a registry slug
  method: LearnMethod;
  level: number | null; // level-up only; null for every Legends: Z-A row too (see `za`)
  za?: { learn: number | "Evo." | "Rem."; plus?: number; note?: string; machine?: string };
}
export async function learnersForMove(move: string, game: Game): Promise<LearnerRow[]>;
```
Mirrors `MoveTable.tsx`'s own filtering in effect, not merely in intent:
`moveForGame`/`zaMoveForGame` returning null short-circuits to `[]`
(same "caller 404s" contract the plan specifies); every row is additionally
gated by `existsInGame(speciesId, game)` AND
`formsForGame(speciesId, game).includes(slug)` — proven live by a real,
version-exclusive case (`tauros-paldea-blaze-breed`'s `body-press` row
is present under Scarlet, absent under Violet, despite both games
sharing one `scarlet-violet.json` file); `egg` rows are dropped when
`game.gen === 1` (today vacuous — no Gen I version group has any `egg`
row to begin with, disclosed rather than overclaimed). Legends: Z-A
(`game.moveSchema === "real-time"`) is derived entirely at runtime from
`src/data/learnsets/legends-za.json` (`zaLearnsetForSpecies` +
`zaFormLearnset`, the same two functions `MoveTable`'s own Z-A branch
calls) plus `tmsForGame("legends-za")` for machine rows — it has no
by-move file of its own (PokeAPI carries zero Z-A learnsets, per M15-B).

**Deviation from the plan's own sketch, disclosed**: the plan proposed
an explicit per-version-group *dynamic* `import()` loader map "so Next
code-splits per version group". Tried first, then reverted: confirmed
empirically (`npm run verify:seeders`) that check 2/3's own regex
(`/from\s+"@\/data\/([^"]+\.json)"/`) recognizes only static `import x
from "@/data/....json"` declarations, never a dynamic `import(...)`
call — a dynamic loader left all 21 files reporting "no importer found"
against a gate this task is not permitted to edit
(`scripts/verify-seeders.mjs`). `learnset-index.ts` uses 21 genuine
static imports instead, the same pattern this project's own
`src/lib/tms.ts` (21 files) and `src/lib/moves.ts` (9 files) already use
for a comparably-sized per-version-group/per-generation data cluster —
consistent with the codebase's established convention, at the cost of
the per-request code-splitting the plan originally wanted (every request
that imports `learnset-index.ts` now loads all ~4.55 MiB across the 21
files, not just the requested game's own file).

**Named-case corrections** (looked up in the committed data first, both
found to disagree with the plan's own proposed pairing): raging-fury
under Legends: Arceus is learned by `arcanine-hisui` (level 29), not
`growlithe-hisui` (Growlithe-Hisui's own evolution, Arcanine-Hisui,
carries the signature-tier move — growlithe-hisui itself has no
raging-fury row at all, though it does have >=1 row under
legends-arceus.json for other moves, e.g. bite/crunch/aerial-ace,
satisfying the *separate*, move-unspecific structural spot-check
elsewhere in this milestone). "Weedle excluded from tackle's Sword list"
does not hold either — Weedle has no `tackle` entry in ANY version
group's raw PokeAPI movepool at all (confirmed against the raw cache
directly), so it never exercised the `existsInGame`/`formsForGame`
filter to begin with; a live scan of every base-form species with a raw
`sword-shield.json` row found **zero** rows for a species absent from
`src/data/species/sword-shield-availability.json`'s curated set — this
project's curated Sword/Shield availability set and PokeAPI's own
`sword-shield`-tagged movepool already agree exactly at the base-species
level, so no exclusion case exists to demonstrate there. The verified
substitute (`tauros-paldea-blaze-breed`/`body-press`, Scarlet vs.
Violet) is used instead by `scripts/verify-learnset-index.mjs`'s own
runtime unit-drive.

### Gate: `verify:learnset-index` (the 8th gate, after `learnsets`)

6 check groups: (1) structural (file count/names, sort order, method
domain, level domain, species-range, slug-registry-membership,
move-name resolution, three spot checks); (2) pinned per-VG totals
(moves/rows/form-rows); (3) fixture-manifest equality; (4) a fixed-sample
consistency oracle (8 species + 5 forms, across all 21 files) whose two
branches are NOT equally independent, disclosed rather than blurred
together: ONLINE, it re-derives (move, method, level) independently from
a LIVE `/pokemon/{id}` fetch (own extractor, under a cache key distinct
from the seeder's own); OFFLINE, it compares against the FROZEN
`scripts/fixtures/learnset-index-oracle-2026-09-18.json` snapshot —
which `scripts/seed-learnset-index.mjs` itself wrote, from its own
`extractRows`, at seed time — so offline is a drift detector against the
seeder's own prior output, not an independent oracle, and will
faithfully reproduce any bug the seeder's extractor has rather than
catch it (see `scripts/verify-learnset-index.mjs`'s own header comment,
item 4, for the full disclosure); (5) a runtime unit-drive of
`learnersForMove` itself (dynamic
import through the alias-hook) with 6 named cases, two of them corrected
from the plan's own proposal per the finding above; (6) LF-only + single
trailing newline on every generated file (the stage-independent
equivalent of `git diff --check` for files this task deliberately never
stages). **370 checks run, 1 skipped, offline; 369 checks run, 0
skipped, online** (the frozen-fixture branch and the live-fetch branch
trade one summary line for the other — see the gate's own "SKIPPED
(offline)" line; up from the original 354/353 after a post-review fix:
an Opus U5 review found `compareRows` and the Z-A inline sort comparator
in src/lib/learnset-index.ts were not total orderings — level only ever
decided a pair when both rows were level-up, so a level-up row could
land on the wrong side of an unrelated machine/tutor/egg row during
`Array.prototype.sort`, rendering some level-up sections out of level
order — fixed by comparing method priority first, unconditionally, then
level, then speciesId, then slug; check 5 gained 4 new named-case
level-order assertions (`scratch`/scarlet, `leer`/sun, `thunderbolt`/
legends-za, `body-slam`/red) plus their `GAMES has` guard checks, 4
checks per case = 16 more. Mutation-tested: reverting to the old,
non-total comparators reproduced the bug and failed the `scratch`/
scarlet, `leer`/sun, and `thunderbolt`/legends-za level-order checks
with their actual out-of-order level lists in the FAIL detail (the
`body-slam`/red Gen I case's small array happened to stay correctly
ordered under both the broken and fixed comparator for this specific
data — disclosed rather than omitted — so it doesn't independently
discriminate the bug, though it remains a valid true assertion of the
fixed code's behavior); restoring the fixed comparators returned the
gate to all-green with no by-move/fixture file changes). Separately,
mutation-tested by hand: deleting Pikachu's
`red-blue.json` thunderbolt-machine row failed 4 checks with meaningful
labels (a pinned total, the fixture-manifest equality, the species-25
oracle row, and the Pikachu-in-Red named case); changing a level value
in `heartgold-soulsilver.json` (row count unchanged, content corrupted)
failed only the oracle check, as expected — the pinned/fixture checks
only catch count drift, not value drift, which is exactly what check 4
exists to additionally cover; restoring via a fresh `npm run
seed:learnset-index` (reading the untouched local cache, not a saved
backup) reproduced every one of the 21 files **byte-for-byte identical**
(`git hash-object --no-filters`, confirmed against a hash snapshot taken
before the mutation), and the gate returned to all-green.

### Gate ordinals and counts, refreshed 2026-09-18 (U5)

`verify:all` now runs **19** gates (`verify:learnset-index` added after
`verify:learnsets`, before `verify:evolution`). `npm run verify:offline`
(the gate whose full run this milestone actually completed — a full
`verify:all` online run currently stops early at the pre-existing
`sprites` gate, which fails on 11 unrelated live 404s against
`raw.githubusercontent.com`'s `ultra-sun-ultra-moon` sprite bucket; this
task did not touch anything sprite-related and this failure reproduces
identically on a clean checkout with no U5 changes present, so it is
recorded here as a pre-existing, disclosed blocker rather than papered
over): **20,609 checks run, offline** (re-measured directly from `npm
run verify:offline`'s own per-gate output, each gate's own "N checks
run" line summed by hand, not copied from a prior pass — the 16,046
figure this paragraph originally carried was wrong on two counts at
once: it was actually just the `preview` gate's own count mis-typed
into the aggregate slot, AND `preview`'s own count was itself wrong at
16,046 — see below; the very first re-measurement gave 20,606/16,102,
bumped to 20,608/16,104 by 2 more checks in a second post-review pass,
then to 20,609/16,105 by 1 more check in a THIRD post-review pass — see
the parenthetical on `preview`'s own count below for the full history),
across `history` 2 (4 skipped),
`dex` 201 (27), `sprites` 139 (4), `stats` 54 (11), `abilities` 19 (7),
`moves` 224 (2), `learnsets` 69 (2), **`learnset-index` 370 (1)** (up
from 354 — see the mutation-tested `compareRows`/Z-A-comparator fix
described above, in this same U5 section, for why), `evolution`
28 (8), `tms` 417 (6), `type-chart` 234 (0), `capabilities` 772 (0),
`dex-routing` 1005 (0), `availability` 138 (0 — this gate has no
offline/online skip split, per the M18-5 note above), `seeders` 335
(0 — up from M18-5's 292: `learnset-index.mjs`'s own `--dry-run` smoke
check plus the 21 new `by-move/*.json` files' own importer/resolver
checks), `forms` 67 (0 tallied by that gate's own "N checks run, 0
failed." format), `form-availability` 219 (4), `exclusives` 211 (4),
**`preview` 16,105** (0 — its own AST sweep of every JSX text node
across the whole `src/app/[locale]` tree; corrected from a previously
recorded 16,046, re-measured at 16,102 in the first post-review pass,
then 16,104 after a SECOND post-review pass added 2 checks confirming
`src/app/[locale]/moves/[move]/page.tsx`'s learners-table `<tr
key={...}>` expression references `row.level` — a missing `row.level`
in that key caused a real React "two children with the same key"
warning whenever a species relearns one move at two different levels
(e.g. Absol/`leer`/Sun at Lv. 1 and Lv. 4), fixed by rebuilding the key
from method/speciesId/slug/level(or `za.learn`)/`za.machine`/array-index
— then 16,105 after a THIRD post-review pass added 1 check confirming
that same file calls `dexEntry(dex, ...)` (the SELECTED dex) before
falling back to `dexNumberForGame(...)`, closing a gap where the N2 fix
(showing a species' number in the dex the user actually selected,
instead of always the first dex in `game.pokedexes`) had no gate
coverage at all — reverting it left `verify:preview` green — re-measured
with `npm run verify:preview` directly, which prints `16105 checks run`
on its own last line). These 19-gate totals supersede
the 17-gate M18-5 figures above for every gate except `learnset-index`
(new this milestone) and `preview` (added by a later,
undocumented-in-this-file milestone between M18-5 and U5 — its own
count is recorded here for the first time). `learnset-index` alone, run
standalone both ways: **370 checks, 1 skipped, offline** and **369
checks, 0 skipped, online** (see the gate's own section above).

## U6 — Ability/move descriptions, official type/category icons (2026-09-19, Part A / data layer)

Baseline: `main` at `31ff7f5` (U5). Fable's plan:
`C:\Users\muril\.claude\plans\pokedex-u6-icons-tooltips-game-badge.md`. This
section covers Part A only (data + assets) — Part B (UI wiring: tooltips,
`TypeSelect`, `CategoryBadge`, the game badge) is a separate task against
this same milestone and is not documented here.

### Official type/category icons

Source: Bulbapedia Archives (`archives.bulbagarden.net`), the official
Scarlet/Violet in-game type symbols (`File:<Type>_icon_SV.png`, 18 files,
60×60, colored tile + white glyph) and move-category glyphs
(`File:{Physical,Special,Status}IC_SV.png`, 3 files, 50×40, white glyph on
transparent) — chosen over PokeAPI's own
`sprites/types/generation-ix/scarlet-violet/<id>.png` bucket, which is a
200×40 ENGLISH TEXT label (e.g. "GRASS"), unusable for a Portuguese UI.
File URLs are resolved live through the MediaWiki API's `imageinfo`
endpoint (`action=query&titles=File:...&prop=imageinfo&iiprop=url|size|sha1`),
not hardcoded upload paths — `scripts/fetch-official-icons.mjs`, fetched
2026-09-19. All 21 files downloaded and verified at their expected pixel
size on the first live run; no size deviation found. Provenance (title,
source URL, pixel size, sha256, fetch date) recorded in
`public/official-icons-manifest.json`; credits and the same
no-license-asserted caveat as `docs/GAME-COVERS.md` recorded in
`docs/OFFICIAL-ICONS.md`. Total: 21 PNG files, 19,474 bytes.

### Ability/move description dataset

Source: the local PokeAPI cache (`scripts/lib/cache.mjs`'s `CACHE_DIR`) —
**284** `ability-<name>.json` and **919** `move-<id>.json` records, all
already present from prior seed runs (measured 2026-09-19, matching the
plan's own facts exactly). `scripts/seed-descriptions.mjs` builds one file
per turn-based version group registered in `src/lib/games.ts`'s `GAMES`
(the same 21-vg derivation `scripts/seed-learnset-index.mjs` uses) under
`src/data/descriptions/moves/<vg>.json`, and one file per version group
whose games have abilities (`gameHasAbilities`, **15** of the 21 — every
vg except `red-blue`/`yellow`/`gold-silver`/`crystal`/
`lets-go-pikachu-lets-go-eevee`/`legends-arceus`, all of whose games have
`capabilities.hasAbilities: false`) under
`src/data/descriptions/abilities/<vg>.json`.

**Fallback resolution**, for a (name, vg) pair that lacks the vg's own
English flavor text: search the SAME tracked vg list (21 for moves, 15 for
abilities — never a PokeAPI version group outside this project's own
registered set, so `Description.from` always holds a value the type
contract permits), in three buckets — (1) same generation, (2) earlier
generations (latest first), (3) later generations (earliest first). The
plan's prose only states a within-generation tiebreak ("later vg first")
for bucket 1; this task applies that SAME tiebreak uniformly to all three
buckets (a decision made here, not specified verbatim by the plan) as the
natural extension of "prefer more recent, generation-accurate text".
Abilities with no flavor text in ANY tracked vg fall back to
`effect_entries[en].short_effect`, with `from` set to the requesting vg
itself (treated as native, not borrowed — a decision made here). Text is
cleaned identically to `FlavorText.tsx`'s `cleanFlavorText` (form-feed/
newline/soft-hyphen → space, collapse whitespace, trim).

**Upstream data gap found and disclosed, not papered over**: five gen9
moves — `blazing-torque`, `combat-torque`, `magical-torque`,
`noxious-torque`, `wicked-torque` (Scarlet/Violet's The Indigo Disk DLC
Paradox-signature moves) — have **zero** `flavor_text_entries` AND zero
`effect_entries` in ANY language, confirmed both from the local cache and
a live re-fetch of `blazing-torque` (id 896) during this task
(`GET https://pokeapi.co/api/v2/move/896/` still returns
`flavor_text_entries: []`, `effect_entries: []`, checked 2026-09-19). These
five are omitted from `entries` entirely (never given fabricated text) and
listed by name in the fixture manifest's `movesWithNoUpstreamText`. This
turns out not to be a coverage gap in practice: none of these five moves
are in Scarlet/Violet's own `usableMoveIds` roster
(`src/data/moves/rosters/scarlet-violet.json`) or in Legends: Z-A's
separate 340-move roster, so `moveForGame`/`zaMoveForGame` never resolve
them for any registered game — `verify:descriptions` asserts this fact
explicitly rather than leaving it an unstated assumption.

Per-file entry counts (moves: 165–919 depending on generation; abilities:
76–284) and native-vs-fallback histograms are recorded in
`scripts/fixtures/descriptions-2026-09-19.json`. Two illustrative,
looked-up-not-assumed examples: `red-blue` has **zero** native move flavor
text (matches the plan's own measured fact) — every one of its 165 moves
falls back, all to `crystal` (not `gold-silver` — "later vg first" within
Gen II prefers Crystal); `brilliant-diamond-shining-pearl` has **zero**
native ability flavor text (also matches the plan's fact) — all 248
abilities fall back to `sword-shield` (Legends: Arceus is Gen VIII too but
is excluded from the 15 ability-tracked version groups, since
`PLA_CAPS.hasAbilities` is `false`).

Total: 22 move-description files (21 turn-based version groups +
`legends-za.json`) + 15 ability-description files = 37 files,
1,884,763 bytes.

### Legends: Z-A move descriptions (Bulbapedia)

**Spike finding** (done first, per the plan): fetched "Thunderbolt
(move)"'s wikitext (revid 4628623, 2026-09-19). Its `==Description==`
section is a `{{movedesc|<type>}}` header followed by one
`{{movedescentry|<gameabbrev tokens>|<text>}}` row per game/era grouping.
Legends: Z-A gets its own dedicated row tagged with the game-abbreviation
token `{{gameabbrev9|ZA}}` — e.g. Thunderbolt's Z-A row:
"The user attacks with a strong electric blast. This may also leave
targets paralyzed." Cross-checked against the same page's own TM infobox
fields (`|tmza=yes|tm#za=067`), confirming "ZA" is this wiki's
project-wide abbreviation for the game, not a one-page coincidence.

**Coverage, first pass**: 339/340 base moves resolved; "Power Gem" was
missing. **Investigated, not left as a gap**: Power Gem's row uses a
COMBINED abbreviation token `{{gameabbrev9|SVZA}}` (Scarlet/Violet AND
Z-A sharing identical text, concatenated into one template value rather
than two separate `{{gameabbrevN|X}}` templates joined by `<br>`) — the
first-pass regex only matched an exact `ZA` value. Fixed by matching any
gameabbrev value ENDING in "ZA" (Z-A, the newest game, is always appended
last when Bulbapedia concatenates codes) instead of an exact match.
**Coverage after the fix: 340/340 (100%)** — no move needed to be
invented or omitted. Parsing used a balanced-brace scanner (not a naive
"split on `|`") for both the outer `{{movedescentry|...}}` block and the
inner split between the game-abbreviation prefix and the description
text, since nested `{{gameabbrevN|XXX}}` templates each contribute their
own "|"/"{{"/"}}".

Fetched sequentially, one Bulbapedia page per move (200ms delay between
requests), via `scripts/seed-za-move-descriptions.mjs`. Output:
`src/data/descriptions/moves/legends-za.json` (340 entries, all
`from: "legends-za"`); an aggregate summary fixture at
`scripts/fixtures/za-move-descriptions-2026-09-19.json` (per-move page
title/revid/found/text, 340 rows, 96,931 bytes).

**Provenance fixture, revised post-review (2026-09-19)**: this task
originally froze each page's FULL wikitext under a dated fixture
directory (`scripts/fixtures/bulba-pages-2026-09-19/<slug>.json`, 340
files, ~12.2 MB — disclosed at the time as "larger than any other
fixture this project has committed before"). Opus review flagged that as
too heavy for what it actually proves: the only wikitext that matters is
the one (rarely two) line(s) containing the matched
`{{movedescentry|...ZA...}}` template. **Replaced** with ONE compact
fixture, `scripts/fixtures/za-move-descriptions-pages-2026-09-19.json`
(155,153 bytes — a **~99% reduction**, 12,216,030 → 155,153 bytes), keyed
by move name, each entry `{title, revid, fetchedAt, matchedLines, zaText,
found}` — `matchedLines` is the byte-verbatim wikitext line(s) (split on
`"\n"`, never trimmed/modified) spanning the matched template; that IS
the provenance now. The old `bulba-pages-2026-09-19/` directory was
deleted. This fixture doubles as `scripts/seed-za-move-descriptions.mjs`'s
own primary "already have this" check: when it already covers a move (and
`--refresh` is not passed), that move's `{title, revid, matchedLines,
zaText, found}` is reused verbatim with ZERO network access — so a normal
re-run over an existing, complete fixture is unconditionally network-free
regardless of `--dry-run`. `--refresh` forces every move to be re-fetched
(through `scripts/lib/cache.mjs`'s `CACHE_DIR` as before, itself still
honoring `--dry-run`). Re-run twice (once with a warm compact fixture,
once with `--refresh` forcing a full re-derivation from the still-warm
`CACHE_DIR`) — `src/data/descriptions/moves/legends-za.json` was
byte-identical (sha256-verified) across both runs and the original.

`verify:descriptions` no longer merely diffs the fixture's own
pre-computed text against the committed file (a drift check only) — it
re-parses every one of the 340 rows' `matchedLines` with its OWN,
independently-written parser (a token-array walk over
`split(/(\{\{|\}\}|\|)/)`, genuinely different code from the seeder's
raw-index brace scanner) and cross-checks the result against BOTH the
fixture's own `zaText` and the committed `legends-za.json` text — see the
gate section below and the mutation table.

### `src/lib/descriptions.ts`

`import "server-only"` + static literal `@/data/...` imports (37 files:
21 move + `legends-za` + 15 ability), same convention and the same
`verify:seeders`-regex reasoning as `src/lib/learnset-index.ts`.
`moveDescriptionsForGame`/`moveDescription` gate on
`moveForGame`/`zaMoveForGame` (per `game.moveSchema`);
`abilityDescriptionsForGame`/`abilityDescription` gate on
`gameHasAbilities`, returning `{}`/`null` for a game without abilities.

### `verify:descriptions` gate (20th gate, registered after
`learnset-index`, before `evolution`)

415 checks, structural (file existence/shape/sorted-keys/LF-only),
coverage (every usable move/ability of every registered game resolves to
a non-null description, driven through the real `src/lib/descriptions.ts`
functions, not by re-reading JSON directly), pinned per-file counts,
fixture-manifest equality (both the PokeAPI-derived and the Z-A
Bulbapedia-derived fixtures), a consistency oracle for a fixed named
sample (moves: `tackle`, `thunderbolt`, `curse`, `hidden-power`,
`raging-fury`, `body-press`; abilities: `intimidate`, `shed-skin`,
`levitate`, `protosynthesis`) across several version groups including two
real fallback cases found by looking the data up first (`tackle`/
`red-blue` → `crystal`; `intimidate`/`brilliant-diamond-shining-pearl` →
`sword-shield`) — online: independently re-derived from a live re-fetch
under a cache key distinct from the seeder's own; offline: compared
against the seeder's own local cache (a drift detector, not an
independent oracle, disclosed as such, same distinction
`verify-learnset-index.mjs` draws) — icon manifest/sha256/PNG-IHDR
dimension checks, and (post-review addition) an independent re-parse of
all 340 Z-A `matchedLines` rows against the committed `legends-za.json`
text. Post-review addition: a full offline drift check (5b) re-derives
EVERY entry in every move/ability description file (except legends-za)
from the seeder's own local cache via this gate's own `resolveOracle`
and compares `{text, from}` exactly, closing the gap where an edited
text outside the 10 named oracle cases went undetected offline — see the
mutation table below. Run standalone: **415 checks, 0 skipped, online**;
**416 checks, 1 skipped, offline** (the extra check is 5b). 5b is
OFFLINE-ONLY, not a redundant restatement of the online branch: the
online branch only independently re-fetches the 10 NAMED oracle cases
(MOVE_CASES/ABILITY_CASES), not every entry in every file — a text edit
outside those 10 cases is invisible to the online run either way. 5b is
what actually re-derives every entry, and it only runs under
`--offline`, so that edit is caught by `npm run verify:offline` (the
suite this repo treats as its pre-commit gate) but NOT by a plain
`npm run verify:descriptions` (online) run on its own.

**Mutation table** (run post-review, each mutation applied to the real
committed file, gate re-run, then restored byte-exact via a pre-mutation
sha256 backup and re-verified):

| # | Mutation | Result |
|---|---|---|
| 1 | Removed `tackle` from `src/data/descriptions/moves/red-blue.json`'s `entries` | FAIL — coverage (`red/tackle`, `blue/tackle`), pinned count (165→164), fixture-manifest equality, AND the online oracle (a bonus: `tackle` is also a named oracle case) |
| 2 | Edited `tackle`'s `text` in `red-blue.json` to `"MUTATED TEXT FOR TESTING"` (**pre-5b** — run before the 5b full offline drift check existed) | FAIL — only the online oracle check (`expected "A full-body charge attack." got "MUTATED TEXT FOR TESTING"`); coverage/pinned/fixture stayed PASS (entry still present, count unchanged). Note: `tackle`/`red-blue` is itself one of the 10 named oracle cases, so re-run TODAY (post-5b) this same mutation would ALSO fail offline via 5b — it's row 6 below (`thunderbolt`/`red-blue`, deliberately NOT a named case) that proves 5b catches an edit the named-case oracle alone would miss |
| 3 | Flipped one byte (offset 100, inside pixel data) of `public/type-icons/grass.png` | FAIL — only the manifest sha256 check for that file (`manifest=14fa771b… disk=ac29374c…`) |
| 4 | Edited `thunderbolt`'s `matchedLines` in `za-move-descriptions-pages-2026-09-19.json` to a fabricated line | FAIL — only the new independent-re-parse cross-check (`gate re-parse "MUTATED wikitext line for testing." !== fixture's own zaText …` and `!== committed legends-za.json text …`) |
| 5 | Restored all three files byte-exact from pre-mutation sha256 backups | PASS — full gate back to 415/415, 0 failures |
| 6 | Edited `thunderbolt`'s `text` in `src/data/descriptions/moves/red-blue.json` to `"MUTATED TEXT FOR DRIFT TEST"` (offline, post-review, after 5b was added) | FAIL — only the new full offline drift check (`move thunderbolt/red-blue: expected {"text":"An attack that may cause paralysis.","from":"crystal"}, got {"text":"MUTATED TEXT FOR DRIFT TEST","from":"crystal"}`); pinned count, fixture-manifest equality and the 10 named-case oracles all stayed PASS (`thunderbolt`/`red-blue` is not one of the named cases — only `thunderbolt`/`legends-arceus` is) — this is exactly the "edited text outside the 10 named oracle cases" gap 5b closes |
| 7 | Restored `red-blue.json` byte-exact from a pre-mutation sha256 backup | PASS — full gate back to 416/416, 0 failures |

Each mutation produced EXACTLY the expected, isolated failure signal (no
unrelated checks flipped), and restoration returned the gate to fully
green — confirming both the failure detectors and the restore path work
as intended.

### Gate ordinals and counts, refreshed 2026-09-19 (U6)

`verify:all`/`verify:offline` now run **20** gates
(`verify:descriptions` added immediately after `verify:learnset-index`,
before `verify:evolution`). `npm run verify:offline`, re-measured
2026-09-19 after a second Opus re-review round (C1's `TypeSelect.tsx`
NUL-byte fix plus its new `verify-preview.mjs` control-byte sweep landed
after the first round's 5b/N2–N9/`typeSelect.none` fixes): **21,322
checks run, offline** (summed by hand from each gate's own "N checks
run" line, this exact `npm run verify:offline` run), across `history` 2
(4 skipped), `dex` 201 (27), `sprites` 139 (4), `stats` 54 (11),
`abilities` 19 (7), `moves` 224 (2), `learnsets` 69 (2),
`learnset-index` 370 (1), **`descriptions` 416 (1 — up from 415: the
post-review 5b full offline drift check, see the mutation table
above)**, `evolution` 28 (8), `tms` 417 (6), `type-chart` 234 (0),
`capabilities` 772 (0), `dex-routing` 1005 (0), `availability` 138 (0),
`seeders` 411 (0 — up from U5's 335: the new
`seed-descriptions.mjs`/`seed-za-move-descriptions.mjs`/
`fetch-official-icons.mjs` scripts' own `--dry-run` smoke checks plus
every new `src/data/descriptions/**.json` file's own importer/resolver
cross-checks), `forms` 67 (0 failed), `form-availability` 219 (4),
`exclusives` 211 (4), **`preview` 16,326 (0 — up from 16,325: the
second-round C1 fix added one new check, "no .ts/.tsx/.css/.json file
under src/** contains a NUL or other C0 control byte (tab/LF/CR
excluded)" — a sweep added after Opus found a literal 0x00 byte the N9
fix had written into `TypeSelect.tsx` (a mis-encoded `"\u0000"` escape,
interpreted as a real NUL code point by the file-editing tool rather
than left as the 6-character JS escape sequence), which made git treat
that file as a binary blob; 16,325 itself was up from an
earlier-recorded 16,113 via the first round's UI fixes (N2's
ability-description filtering, N4's `MachineCatalog` `w-full`, N5's
dead `sr-only` span/key removal, N6's Tooltip scroll/resize
re-measure, N7's `WeaknessGuide` label/id association, N9's
`activeIndex` reset))**. `verify:all` (online) stops early at the
pre-existing `sprites` gate
failure (11 unrelated live 404s against `raw.githubusercontent.com`'s
`ultra-sun-ultra-moon` sprite bucket, reproducing identically on a clean
checkout with no U6 changes present — the SAME disclosed, pre-existing
blocker the U5 section above already recorded); this task's own gate
(`verify:descriptions`) was independently confirmed to pass online by
running it standalone (see above), since `verify:all`'s online run
never reaches it.

### Bytes added (measured 2026-09-19)

- `public/type-icons/`: 16,601 bytes (18 PNGs)
- `public/category-icons/`: 2,873 bytes (3 PNGs)
- `public/official-icons-manifest.json`: 10,013 bytes
- `docs/OFFICIAL-ICONS.md`: 4,549 bytes
- `src/data/descriptions/`: 1,884,763 bytes (37 JSON files)
- `src/lib/descriptions.ts`: 10,712 bytes
- `scripts/fetch-official-icons.mjs`: 10,844 bytes
- `scripts/seed-descriptions.mjs`: 18,788 bytes
- `scripts/seed-za-move-descriptions.mjs`: 19,613 bytes (revised
  post-review: --refresh flag, compact-fixture-first reuse path)
- `scripts/verify-descriptions.mjs`: 42,561 bytes (revised post-review:
  independent matchedLines re-parser, then the 5b full offline drift
  check)
- `scripts/fixtures/descriptions-2026-09-19.json`: 7,950 bytes
- `scripts/fixtures/za-move-descriptions-2026-09-19.json`: 96,931 bytes
- `scripts/fixtures/za-move-descriptions-pages-2026-09-19.json`: 155,153
  bytes (**replaces** the earlier `scripts/fixtures/bulba-pages-2026-09-19/`
  directory, 340 full-page files, 12,216,030 bytes — deleted; see the
  revised provenance-fixture note above)

Total: **2,281,351 bytes (~2.18 MB)** — down from the original ~14.3 MB
draft, an **~84% reduction**, after replacing the 12.2 MB per-page
wikitext dump with the 155 KB compact `matchedLines` fixture. (Grew
from an intermediate 2,275,498 to this figure after `verify-
descriptions.mjs` picked up the 5b full offline drift check.)
