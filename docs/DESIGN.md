# Design system — Pokédex device

The visual language is the Kanto Pokédex handheld: **red** shell, **white**
panels, a pale **screen** plate, **blue** accents, **black** bezel trim and a
**gray** structural scale. The site offers light, dark, and system themes. The
dark theme uses charcoal surfaces, cream text, and red accents while sprite
plates, catalog artwork, and the retro Kanto map keep their original colors.

Tokens are declared once in `src/app/globals.css` under Tailwind 4's `@theme`,
which means each one is available as a normal utility — `--color-surface`
becomes `bg-surface`, `text-surface`, `border-surface`. **Never hardcode a hex
or a `zinc-*`/`red-*` Tailwind palette class in a component.**

`ThemeSwitcher` stores the user's choice (`light`, `dark`, or `system`) as
`primedex-theme`. System follows the operating-system preference without
replacing the saved choice. Dark-mode component surfaces should use the shared
tokens or scoped overrides; keep Pokémon art plates and the Kanto map colors
independent from the surrounding page theme.

## Tokens

| Utility root | Light value | Use for |
|---|---|---|
| `brand` | `#DC0A2D` | primary buttons, active page/tab, the header shell, "current" markers |
| `brand-dark` | `#B00821` | hover/pressed state of brand surfaces |
| `brand-soft` | `#FDEAED` | brand-tinted backgrounds (selected row, subtle callout) |
| `accent` | `#3D7DCA` | links, focus rings, secondary emphasis |
| `accent-deep` | `#003A70` | headings that need weight, accent hover |
| `accent-soft` | `#E8F0FB` | accent-tinted background |
| `canvas` | `#F2F4F7` | page background (set on `body`; don't re-apply) |
| `surface` | `#FFFFFF` | cards, tables, panels, sticky headers |
| `sunken` | `#EEF1F5` | recessed areas; the sprite plate (prefer `.screen`) |
| `bezel` | `#0B0C0E` | black device trim, footer band |
| `line` | `#D8DEE6` | default borders and dividers |
| `line-strong` | `#B9C2CE` | emphasised borders, input outlines |
| `ink` | `#17191C` | primary text |
| `ink-muted` | `#5A6472` | secondary text, labels, table headers |
| `ink-faint` | `#8A93A0` | tertiary text, placeholders, disabled |

## Component classes

- `.screen` — pale inset plate. **Wrap every sprite in this** so retro art
  reads against a light panel instead of floating on the card.
- `.type-badge` / `.type-badge-solid` — do not use directly; render
  `<TypeBadge type={t} />` (add `variant="solid"` for hero headings). It
  handles all 18 types plus the ???-type and its own translation fallback.

## Conventions

- **Radii:** `rounded-xl` cards/panels, `rounded-2xl` hero/large cards,
  `rounded-full` pills and pagination buttons, `rounded-lg` inputs.
- **Elevation:** flat by default; `shadow-sm` for cards, `shadow-md` on hover
  for interactive cards. No heavy shadows.
- **Borders:** `border border-line` on any `bg-surface` block sitting on
  `canvas` — the contrast between white and canvas alone is too subtle.
- **Interactive cards:** `transition-shadow hover:shadow-md`, plus
  `hover:border-brand` for the brand-affordance on dex cards.
- **Buttons:** primary `bg-brand text-white hover:bg-brand-dark`; secondary
  `border border-line bg-surface text-ink hover:border-line-strong`;
  disabled adds `opacity-40` and keeps the border.
- **Tables:** `bg-surface`, header row `bg-sunken text-ink-muted` with
  `text-xs font-semibold uppercase tracking-wide`, rows separated by
  `divide-y divide-line`, numeric cells `font-mono tabular-nums text-right`.
- **Dex numbers:** `font-mono text-ink-faint`, zero-padded to 3.
- **Focus:** handled globally in `globals.css`; don't add per-element rings.
- **Accessibility:** body text on `surface`/`canvas` uses `ink` or
  `ink-muted` only — `ink-faint` is for non-essential text.

### Text and the wallpaper

The wallpaper behind the app (`body::before` art + `body::after` scrim in
`globals.css`) stays lightly blurred (2px). Light mode uses a light scrim;
dark mode places the same artwork under a charcoal scrim. The image remains
identifiable while each palette keeps text off the bare wallpaper.

In light mode, contrast against the darkest 1% of the backdrop at the current
blur/scrim settings is:

| Token | Hex | On bare backdrop | On a frosted `bg-surface` panel |
|---|---|---|---|
| `ink` | `#17191C` | ~3.0:1 (fails body text) | ~13.7:1 (passes) |
| `ink-muted` | `#5A6472` | ~1.5:1 (fails) | ~4.7:1 (passes) |
| `ink-faint` | `#8A93A0` | ~1.1:1 (fails) | ~3:1 (acceptable, non-essential) |

**Rule: no text sits directly on the page background.** Every text cluster —
headings included — lives inside a `bg-surface` / `bg-sunken` / `.screen`
element. Wrap a heading plus its secondary lines (kicker, subtitle, "game
selected" note) in one `rounded-2xl border border-line bg-surface p-5
shadow-sm` panel. The only text exempt is text on the `bg-brand` header or
another opaque brand/bezel surface.

This is the constraint that lets the art stay sharp: panels carry the
contrast, so the wallpaper doesn't have to be washed out to compensate.
Don't fix a violation by raising the scrim or the surface opacity — that
trades away the artwork the user asked to see; wrap the offending text
instead.
