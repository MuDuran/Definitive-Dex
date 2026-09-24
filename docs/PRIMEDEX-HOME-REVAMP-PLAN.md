# Primedex homepage revamp — implementation handoff

**Status:** planned; no homepage implementation has begun.
**Planned with:** GPT-6 Astra, low effort, on 2026-09-24.
**Scope:** the localized first page (`/en` and `/pt`) only. Keep the four destinations and their existing behavior. Do not deploy until the user asks.

## Goal and current state

Replace the plain title panel and four equal cards in `src/app/[locale]/page.tsx` with a distinctive, usable landing experience. The homepage should feel like a Pokémon field device belonging to **Primedex**, whose existing identity uses Primeape, red Pokédex hardware, cream paper, a dark bezel, and a small blue lens. It should give a first-time visitor an immediate answer to “Where do I go?”

The current page links to:

| Destination | Route | What visitors should understand |
| --- | --- | --- |
| All Pokémon | `/pokedex` | Search the combined species catalog. |
| Games | `/games` | Choose a game, then use its dex and tools. |
| Moves | `/moves` | Explore moves and their learners. |
| Weakness Chart | `/type-chart?gen=9` | Compare type matchups; Generation 9 is the initial context. |

Preserve locale-aware navigation and the English and Portuguese translations. The existing page uses `next-intl` and `@/i18n/routing`. The shared site header with Primeape is implemented in `src/components/design-preview/PreviewShell.tsx`, but the homepage does not use that shell. Build a home-specific masthead without pulling in the game-context navigation.

## Recommended concept: Primedex Field Console

Create a **wide, modern Pokédex console**, not a literal Game Boy copy. The reference's handheld premise provides the tactile inspiration; the composition, proportions, colors, and navigation should be Primedex's own.

1. **Masthead:** Primeape + Primedex wordmark, one small blue lens detail, and EN/PT controls. Keep the mark compact so it does not push navigation below the fold.
2. **Hero:** a short, confident heading such as “Your Pokémon field guide” / “Seu guia de campo Pokémon,” with one sentence explaining the four tools. Pair this with a pale specimen screen framed by the existing red and dark device colors. Primeape is the visual anchor, not a decorative box competing with the links.
3. **Tool deck:** four large, permanent destination panels in a 2×2 desktop arrangement. Each is one semantic link with a descriptive title, a one-line explanation, a distinct diagram-like cue, and a visible arrow. Give All Pokémon slightly stronger visual emphasis while keeping all four equally easy to find.
4. **Finishing details:** restrained vent lines, inset seams, specimen numbering, and a blue lens. These suggest hardware but must not look like inactive controls. Use current cream `guide-paper`, pale `guide-screen`, red `guide-shell`, and dark bezel tokens; preserve readable text and modest depth. The existing Chakra Petch wordmark can carry character, with the current reading font for body copy.

### Responsive layout

- **Desktop, around 1440×900:** masthead; a broad hero with text beside the Primeape display; then the four-panel tool deck. Stay within the existing roughly `max-w-6xl` page measure.
- **Tablet:** reduce ornamental detail and let the display occupy less width. Keep tool labels and descriptions visible.
- **Mobile, around 390×844:** compact masthead and intro, then the four links as the primary content. Shrink the hero artwork to a badge or move its larger treatment below the links. Natural scrolling is fine; avoid a large decorative hero that hides every tool. Support 320px widths and 200% zoom without clipping.

## Carousel and motion decision

**Do not rotate the four destinations.** A carousel would conceal useful actions and make navigation depend on a changing state. If a playful discovery sequence is desired later, it can be a separate optional element below the fixed tool deck; it must not be the primary navigation.

Use short, purposeful CSS motion:

| Moment | Treatment |
| --- | --- |
| First arrival | Primeape settles upward about 6–8px over roughly 300ms; the lens lights once. Content and links are usable immediately. |
| Hover or keyboard focus | Panel border gains contrast; the small artwork shifts about 2px. Focus remains visibly outlined. |
| Press | Brief tactile compression, around 100–140ms and `scale(.985)`. Navigation begins immediately. |
| Rest | Still page: no perpetual bobbing, autoplay, particles, or sound. |

Honor `prefers-reduced-motion` by removing translation and scale effects. Keep a logical tab order, meaningful link labels, decorative imagery hidden from assistive technology, at least 44px interactive targets, strong contrast, and Portuguese text that can wrap.

## Asset and implementation plan

- Reuse the existing Primeape artwork source, `public/pokedex-devices/` assets, type/category icons, wordmark, and Tailwind color tokens. The Primeape image currently comes from a remote PokeAPI sprite URL; provide a graceful static fallback and reserve image dimensions.
- Draw the console frame and simple tool diagrams with CSS or small SVGs. Avoid new video, 3D, a heavy animation package, and full game-cover downloads for tiny decorative elements.
- Keep the localized homepage server-rendered where possible. Use small home-specific components; CSS can handle the proposed animation. Scope styles to this page so the game, dex, move, and chart screens retain their current presentation.
- Before changing Next.js code, read the relevant installed guide under `node_modules/next/dist/docs/` as required by `AGENTS.md`.
- Preserve `complete_pokemon_exclusives.md`, an unrelated untracked file present in the workspace when this plan was written.

## Delivery sequence and acceptance

1. Build a static EN/PT composition and inspect 390×844 and 1440×900 screenshots. Adjust the Primeape art placement and the tool deck before adding motion.
2. Add the four real links, locale controls, focus and press states, and reduced-motion behavior.
3. Check 320, 390, 768, and 1440px widths; 200% zoom; keyboard navigation; image failure; both languages; and all four destinations. Run lint, TypeScript, and production build. Review the rendered page with the user before committing or deploying.

The draft is successful when a visitor can identify and enter any of the four tools in one activation, all links remain plainly discoverable on mobile, animation never delays navigation, and downstream pages remain unchanged.

## References and limits

- [Portfolio Gameboy — Inspora](https://www.inspora.design/posts/portfolio-gameboy): inspiration for a tactile handheld theme. Its page text was available during planning; the visual media and linked original post were not inspected, so this plan does not claim to reproduce its composition.
- [60fps.design](https://60fps.design/): interaction reference for restrained tactile feedback rather than continuous motion.
- [MDN: `prefers-reduced-motion`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion): implementation guidance for reduced-motion behavior.

## Prompt for the next session

> Implement `docs/PRIMEDEX-HOME-REVAMP-PLAN.md` as a reviewable local homepage draft. Start by checking the current repository and installed Next.js docs. Work only on `/en` and `/pt`, preserve all four routes, and show the rendered desktop and mobile result before any deployment. The design should feel like a Primedex field console with Primeape and restrained tactile motion. Keep the four destinations fixed and visible; do not make primary navigation a carousel. Follow the model workflow the user specifies for that session and run proportional verification. Leave unrelated files untouched.
