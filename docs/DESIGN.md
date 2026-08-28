# Design system — Pokédex device

The visual language is the Kanto Pokédex handheld: **red** shell, **white**
panels, a pale **screen** plate, **blue** accents, **black** bezel trim and a
**gray** structural scale. Light-first: the Gen I/II sprites were drawn for the
Game Boy's pale screen, so a dark canvas flattens them.

Tokens are declared once in `src/app/globals.css` under Tailwind 4's `@theme`,
which means each one is available as a normal utility — `--color-surface`
becomes `bg-surface`, `text-surface`, `border-surface`. **Never hardcode a hex
or a `zinc-*`/`red-*` Tailwind palette class in a component.**

## Tokens

| Utility root | Value | Use for |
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

### Muted/faint text and the wallpaper

The blurred wallpaper behind the app (`body::before`/`body::after` in
`globals.css`) is measurably darker than the flat `canvas` it replaced.
Contrast against the darkest 1% of the blurred art:

| Token | Hex | On bare backdrop | On a frosted `bg-surface` panel |
|---|---|---|---|
| `ink` | `#17191C` | 5.5:1 (passes) | — |
| `ink-muted` | `#5A6472` | 1.9:1 (fails) | ~4.6:1 (passes) |
| `ink-faint` | `#8A93A0` | 1.0:1 (fails) | ~3:1 (acceptable, non-essential text) |

**Rule: `text-ink-muted`, `text-ink-faint` and `text-accent` link text may
never sit directly on the page background.** They must live inside a
`bg-surface` / `bg-sunken` / `.screen` element. `text-ink` headings are the
only text allowed to sit bare on the wallpaper. When a page needs a heading
plus a secondary line (a kicker, a subtitle, a "game selected" note), wrap
the whole cluster in a `rounded-2xl border border-line bg-surface p-5
shadow-sm` panel rather than leaving the secondary line bare. Don't fix a
violation by changing the scrim or the surface opacity — those values are
tuned and shared by every panel; wrap the offending text instead.
