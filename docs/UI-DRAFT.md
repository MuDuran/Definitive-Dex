# Pokédex Field Guide — interactive design study

**Adopted in U2:** this design is now the production UI. The routes below
are described as they were during the U1 opt-in preview (kept for history,
not rewritten); see `docs/HANDOFF.md`'s "U2" section for the current
production route map (`/`, `/game`, `/pokedex`, `/moves`, `/type-chart`,
`/tms`, `/pokemon/[id]`) and what changed to get there.

Preview routes: `/en/design-preview` (and `/pt/design-preview`) and its seven
sub-routes — the Pokédex at the root, `/games`, `/game` (hub), `/moves`,
`/type-chart`, `/tms`, and `/pokemon/[id]` (record). This is a reviewable
direction, not a replacement for the existing application: the production
home, generation and detail screens keep their established design, and every
preview page is `noindex, nofollow`. See `docs/HANDOFF.md`'s "U1" section for
what changed most recently and why; this document is the design rationale.

## Superseded decisions

An earlier draft of this preview paired a desktop "scanner" panel next to
the catalogue grid, with a mobile inspector view that replaced the grid
entirely when a card was selected (a "Back to index" control returned to
it), and its full-entry action left the preview for the production detail
page. All three are superseded: the standalone `/pokemon/[id]` record page
(within the preview, not production) replaced the scanner/inspector pattern
before U1, and the full-entry action now opens that record page rather than
leaving the study. Any remaining "scanner"/"inspector" wording elsewhere in
this repository's history (commit messages, `docs/HANDOFF.md` session
records) describes that earlier shape, not the current one described below.

## Current site assessment

The existing site already has a recognizable red device header, English/Portuguese
navigation, game-specific data and historical mechanics. Its home page offers
nine generation cards, while regional dex pages emphasize small retro sprites
in a dense grid. The blurred Pokémon wallpaper supplies personality, but
competes with the frosted content panels. Compact controls and similarly
weighted cards make the experience feel more like a reference database than
an inviting exploration tool.

Keep the valuable game context and truthful data. Improve the browsing
hierarchy: clear catalogue heading, visible search, a short set of type
shortcuts, large creature artwork, and an adjacent record page. Preserve the
existing application's routes during evaluation.

## Visual directions considered

| Direction | Strength | Tradeoff |
| --- | --- | --- |
| Anime device | Immediate Pokémon identity through red enclosure, circular blue lens, inset screen and small hardware details | Too much skeuomorphism would reduce the space available for the catalogue |
| Clean field guide | Spacious artwork, calm paper surfaces, readable typography and straightforward browsing | Without device cues it could resemble a generic catalogue |
| Dark research lab | Strong illuminated-screen atmosphere and dramatic artwork | Less aligned with the repository's light-first screen rules and the original handheld |

The shipped hybrid combines the anime device's red shell and blue lens with
the clean field guide's quiet, warm surfaces. The shell remains concentrated
in the header and primary action. Inset sage screens and restrained
structural marks suggest hardware without ornamental switches that imply
nonexistent functionality. There is no large marketing hero; each section's
catalogue begins immediately after a compact introduction panel (eyebrow /
title / subtitle, the same pattern across Games, Hub, Pokédex, Moves,
Weaknesses and Machines).

## Reference research and interpretation

These are visual references, not evidence that their layouts have passed
usability testing. The draft synthesizes their principles rather than
reproducing their screens.

- [Saepul Nahwan — Pokedex App](https://dribbble.com/shots/6545819-Pokedex-App): artwork-first catalogue hierarchy and quick visual identification. Adaptation: larger artwork with names, numbers and types kept together.
- [Sulis Triyono — Mobile Pokedex App Design Exploration](https://dribbble.com/shots/16833947-Mobile-Pokedex-App-Design-Exploration): restrained pale mint/peach artwork tiles and larger detail art. Adaptation: calm inset artwork plates and sparse type accents; no dependence on type color alone.
- [Antonio Boksic / Azikus — Pokédex UI Design for iOS App](https://dribbble.com/shots/22571703-Pok-dex-UI-Design-for-iOS-App): compact device-inspired detail presentation. Adaptation: a clearly bounded record page alongside the catalogue.
- [Bulbagarden Archives — Ash's original Pokédex](https://archives.bulbagarden.net/wiki/File%3AAsh_Original_Pok%C3%A9dex.png) and [PocketMonsters — Pokédex character/device reference](https://www.pocketmonsters.net/characters/view/4666): red clamshell, blue circular lens with white ring, gray/white inset screen framing, black strip and small yellow/green indicators. Adaptation: device silhouette and hardware vocabulary. Anime screenshots are not used as the page background.

## Interaction decisions

- Search by name, regional number or national number, including zero-padded
  `#025` and Unova's `#000` Victini. Filtering happens immediately against the
  selected game's regional dataset; an Apply step would add friction to this
  inexpensive operation. [Nielsen Norman Group's filter guidance](https://www.nngroup.com/articles/applying-filters/)
  discusses choosing immediate or batch filtering according to interaction
  cost and context.
- Common type chips offer quick entry points; the selector includes every
  type present in the selected game's regional data. Chips expose pressed
  state, and text labels accompany colors.
- Number/name sorting, live result count, combined filters, a useful empty
  state and reset action make the catalogue functional rather than
  decorative.
- Twelve entries per page limit image requests and keep the draft manageable.
- The full-entry action opens `/design-preview/pokemon/[id]` — the preview's
  own record page (not the production detail page) — with the selected game,
  dex and primary form carried through. Entries use regional numbers,
  generation-correct types and regional form labels and sprites, including
  historical corrections such as Normal Clefairy and Electric Magnemite in
  Generation I. No captured counts, live scanner status, stats or progress
  are invented.

## Tailwind, responsiveness and accessibility

The installed stack is Next.js 16.3.3, React 19, next-intl and Tailwind CSS
4. The implementation uses the repository's `@theme` token approach,
extending it with paper, screen and shell colors. Components contain token
utilities rather than hardcoded palette values. [Tailwind's responsive guide](https://tailwindcss.com/docs/responsive-design)
supports the mobile-first layout: two columns by default, three or four on
wide screens depending on the section.

Preview styles are scoped to `.design-preview`; its opaque paper canvas and
surface overrides do not change the legacy wallpaper. Artwork uses
`.screen`, `TypeBadge` is reused, and the server passes only the selected dex
entries with resolved historical types and primary regional forms to the
client. `next/image` supplies responsive sizing, lazy loading and a readable
error fallback. Remote artwork remains dependent on the existing allowed
PokéAPI GitHub host.

Primary controls aim for at least 44px height and explicit accessible
labels. [WCAG 2.2 target size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
sets the AA minimum at 24 CSS pixels, with exceptions. Existing global focus
indicators are retained, selection uses `aria-pressed`, result changes use a
status region, and reduced-motion preferences disable draft transitions.
[WCAG contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
calls for 4.5:1 normal text and 3:1 large text. Main text uses the
repository's ink/muted-ink tokens on opaque light surfaces; decorative marks
do not carry essential information. This is a design draft, not an
accessibility conformance certification.

**Known drift, disclosed rather than silently left (a U2 item, not
authorised in U1):** the Moves tab reuses the production `MoveCatalog`
component (`src/components/gen/MoveCatalog.tsx`) unmodified, per D1's "no
new component idioms" rule and because it is a shared, gated production
component. Its own search/filter/pagination controls were sized for the
production `/gen/[genId]/moves` page and are not guaranteed to clear the
44px target everywhere the rest of this preview does; fixing that means
either changing the shared production component (out of scope for a preview
gate) or forking it, both bigger changes than U1's charter. Left as-is,
disclosed here rather than adopted quietly.

## Draft boundaries and adoption decisions

Both locales have complete draft UI copy (the `preview` message namespace —
see `docs/HANDOFF.md`'s U1 section for exact key counts). Pokémon species
names follow the existing English data convention. The preview is marked
`noindex, nofollow`. The existing home, generation and detail screens retain
their established design.

Decided in U1 (see below): official artwork on every preview card and the
record header (not retro sprites) — this is now true of every card that
shows a Pokémon (the Pokédex grid, the trade-requirements panel and the
record page's evolution chain all resolve official artwork, base and
non-base forms alike) — and the box-art covers on `/games` stay as they are
(see `docs/GAME-COVERS.md`). These are two separate assets and separate
decisions, not a contradiction: `/games` cards show a game's box art, never
a Pokémon; every OTHER card in the preview shows a Pokémon, never box art.
What's still undecided, for a
future U2/U3 (**not authorised**): whether to adopt this shell site-wide,
and how the full multi-generation/game selector would fit the production
navigation. Detail-page modernization beyond U1's evolution-card artwork
switch, bookmarks, collection tracking and extra themes are outside this
draft. Reusing official artwork in a deployed product still requires the
same attribution/rights consideration as the existing Pokémon project.

Verification scope: `npm run verify:preview` (the 18th gate), lint, tsc and
production build, followed by independent review and server-rendered
acceptance checks of both locales, name/ID search, types, sorting,
empty/reset states, the Moves tab, and the production-regression comparison
against HEAD. Record actual outcomes in the task handoff rather than
treating this checklist as completed evidence.

## Section-by-section notes

The game library (`/games`) supports name/region search and generation
filters. Cards show the primary dex's actual count rather than adding
overlapping regional/DLC lists. Ruby and Sapphire have separate cards
matching the latest registry. Counts derive from the registry. **These cards
show the game's box-art cover AS the card image** (see `docs/GAME-COVERS.md`)
— there is no Pokémon artwork on this page at all, official or otherwise;
that is the one screen in the preview where the card image is the box art,
not a Pokémon.

The Pokédex (root) supports each registered regional and DLC dex, sorts by
regional number and searches both regional and national numbers. Primary
regional form types, labels and artwork are prepared on the server; the form
registry is not imported by client components. Section order (U2b): dex
tabs, then the header panel and filter/results row, then the trade
requirements panel (when the dex has any trade-only entries), then the card
grid — the trade panel sits inside `FieldGuide`'s own layout via an optional
`beforeGrid` slot rather than above it, since it is a caveat about the dex
the grid below is about to show.

The Moves tab (`/moves`) reuses the production per-generation move catalogue
(same component `/gen/[genId]/moves` renders) inside the preview shell,
behind its own eyebrow/title/subtitle header panel.

Weaknesses (`/type-chart`) has a mobile-friendly dual defending-type
calculator and the existing full historical type chart. Multipliers are
explicitly labeled, duplicate defending types are prevented, and changing
games resets the calculator. This is type-only analysis: abilities, held
items and battle effects are outside its scope.

The machine library (`/tms`) searches machine codes and move names and
filters available TM/HM/TR kinds and types. Server-prepared move rows use
game-specific data, with power, accuracy and PP for conventional games. Z-A
displays power, cooldown seconds, wind-up frames, hit counts and DLC
markers. Legends: Arceus has an explicit no-machines explanation and a route
back to its Pokédex. Wide reference tables scroll inside their panels on
narrow screens.

The record page (`/pokemon/[id]`) is the preview's own detail page: header
artwork, core stats, weaknesses, the shared `ExclusivityBanner`, an overview
panel, the evolution chain (with official-artwork cards, see U1 below),
forms, and the production `MoveTable`.

## Historical type correction found during preview QA

The game-wide smoke check revealed four species absent from the shared
type-change table: [Mime Jr.](https://pokemondb.net/pokedex/mime-jr) was
Psychic in Generations IV–V, [Togekiss](https://pokemondb.net/pokedex/togekiss)
was Normal/Flying in IV–V, and [Cottonee](https://pokemondb.net/pokedex/cottonee)
and [Whimsicott](https://pokemondb.net/pokedex/whimsicott) were Grass in V.
Their Fairy typing starts in VI. The four bounded data additions fix
historical consumers as well as the preview. The species pages' Changes
sections were checked on September 15, 2026. These four rows shipped as
milestone **M17b** in the main data pipeline
(`src/data/history/type-changes.json`), independently of this preview.

`node --experimental-strip-types --import ./scripts/lib/alias-hook.mjs scripts/verify-preview.mjs`
(`npm run verify:preview`, the 18th gate in `verify-all.mjs`) validates all
38 game / 51 dex contexts, regional first-entry numbering, every resolved
type against the generation's type set, all machine-to-move lookups and the
four explicit Generation V/VI boundaries, plus the U1 additions below.

## U1 — hardening pass (2026-09-16)

The draft above was built in a prior session outside this project's Fable
(plan) / Sonnet (implement) / Opus (review) workflow — its own doc credited
a different model for planning/implementation/review than this project uses.
U1 was its first pass through this project's actual workflow, three user
decisions guiding it:

1. **Official artwork everywhere in the preview.** The record page's header
   now shows `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/{pokemonId}.png`
   (species id for the base form, the form's own registry `pokemonId` for a
   non-base form) instead of the game sprite, falling back to the game sprite
   and then to an "Artwork unavailable" notice if artwork 404s (`RecordArtwork.tsx`,
   a client `onError` chain, same pattern as the catalogue cards' `Cover`/
   `Artwork` components). The reused evolution-chain cards on the record page
   received the same treatment (an `artwork="official"` prop on
   `EvolutionChainView`, defaulting to `"sprite"` everywhere else — see
   `docs/HANDOFF.md`'s U1 section for the production-regression proof this
   is a no-op on the production detail page). This is deliberate: the
   preview shows **modern artwork** for these images while every type,
   stat, ability and move stays generation-accurate for the selected game —
   a presentation choice for this study only, not a change to the
   production detail page (which keeps retro sprites) and not a data
   change. `cherrim-sunshine`'s registry `pokemonId` is the base species id
   421 (a documented M18-4 exception — its own PokeAPI pokemon-FORM id has
   no distinct official-artwork file), so its preview card/header shows the
   ordinary Cherrim artwork rather than a Sunshine-specific image; this is
   the same known limitation the game sprite already has for this form.
2. **The box-art covers stay** (see `docs/GAME-COVERS.md`) rather than being
   replaced with official artwork. This is a separate asset from the
   catalogue-card and record-header artwork above — the covers ARE the
   card image on `/games` (there is no Pokémon artwork on that page at
   all), not a stand-in for or a background behind the official artwork
   used on every other screen.
3. **Stop after U1.** U2/U3 (adopting this shell site-wide, replacing or
   removing production routes) are **not authorised** — the user is
   evaluating this preview on its own before deciding anything further.

Also in U1: every inline `pt ? … : …` ternary and hardcoded English string
across the preview components and the record page moved into a new `preview`
namespace in `messages/en.json`/`messages/pt.json`, including the seven
route titles (`generateMetadata`, `preview.meta.*`); the Pokédex page now
resolves each card's form with the game-aware `primaryFormForDexInGame`
(matching the M18-1 fix already shipped on the production `/gen/[genId]`
grid) instead of the game-blind `primaryFormForDex`; the record page's
duplicate trade-only notice was removed (`ExclusivityBanner` is the single
source), its "Standard form" label now comes from the shared
`detail.baseFormLabel` key, and its display name is built with
`detail.nameWithForm` rather than a hand-assembled string; and a new
**Moves** tab (`/design-preview/moves`, between Pokédex and Weaknesses in
the shell, plus a fourth Game Hub card) reuses the production per-generation
`MoveCatalog` component (the same one `/gen/[genId]/moves` renders,
unmodified — see the disclosed control-size note above) — no base-path prop
was needed there, since that component links nowhere (unlike
`EvolutionChainView`, which already has one for this reason). The preview
remains `noindex, nofollow` and unreachable from any production nav link.

A second review round (still U1) added: `scripts/verify-preview.mjs` now
structurally sweeps every JSX text node and `aria-label`/`placeholder`/
`alt`/`title` string literal for hardcoded English UI copy, not just the
`pt ? …` ternary shape (mutation-tested against a literal `"Open section →"`
reintroduced in `GameHub.tsx`, which the earlier version of the gate missed);
a `preview.record.nationalNumberShort` key with a `{number}` placeholder
replaced a literal `` `National #${…}` `` string that had been rendering in
both locales; and this document was rewritten end-to-end to drop stale
"scanner"/"inspector" language from an earlier draft of the preview (the
desktop-scanner-plus-grid layout it described was replaced by the record
page well before U1; see `docs/HANDOFF.md` for the session that replaced
it) and the stale four-route count (there are seven, listed at the top of
this document).
