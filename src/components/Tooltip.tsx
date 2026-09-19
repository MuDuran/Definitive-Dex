"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import type { TooltipText } from "@/lib/tooltip-text";

export type { TooltipText };

// U6 item 5 (feedback items 5-6: hover an ability/move -> popup with its
// description). One shared module-level "which tooltip is open" id so two
// triggers can never show a popup at once, no matter how many <Tooltip>
// instances mount across the page (AbilityList's chips, BattleFormsSection's
// mega/form ability chips, MoveTable/MoveCatalog/MachineCatalog's move
// rows) -- a React context would work too, but every one of those call
// sites already sits under a different, unrelated component tree, so a
// context provider would have to wrap the whole page for no benefit over
// this plain module singleton (mirrors the existing single-flight
// singleton style already used elsewhere in this codebase, e.g.
// TanStack Query's own single in-flight cache).
const listeners = new Set<(id: string | null) => void>();
function setOpenId(id: string | null) {
  for (const fn of listeners) fn(id);
}
function useIsOpen(id: string): [boolean, (next: boolean) => void] {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function onChange(activeId: string | null) {
      setOpen(activeId === id);
    }
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, [id]);
  // Stable across renders (useCallback, keyed only on `id`, itself stable
  // via useId()) -- an inline arrow here would be a NEW function every
  // render, and Tooltip's own anchor-measuring effect below depends on
  // this setter; an unstable dependency re-ran that effect on every
  // render, which called setAnchor(<new object>) unconditionally whenever
  // `open` was true, forcing another render, forcing another effect run
  // -- "Maximum update depth exceeded" in the console, confirmed live
  // before this fix.
  const setOpenStable = useCallback((next: boolean) => setOpenId(next ? id : null), [id]);
  return [open, setOpenStable];
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

// Rendered through a portal into document.body, `position: fixed` at
// viewport coordinates read from the trigger's own getBoundingClientRect --
// NOT `position: absolute` inside the trigger's own DOM position. Every
// trigger site (MoveTable/MoveCatalog/MachineCatalog's move rows in
// particular) sits inside a `overflow-x-auto` table wrapper for the
// horizontal-scroll table pattern this project uses everywhere; per the
// CSS overflow spec, setting overflow-x to anything but `visible` forces
// the OTHER axis to compute as `auto` too even when never set explicitly,
// so an absolutely-positioned popup nested inside that wrapper gets
// silently clipped the moment it pops out of the wrapper's own box --
// confirmed live (clicking a move's info button rendered nothing visible
// at all) before this portal fix.
function TooltipPanel({ id, content, anchor }: { id: string; content: TooltipText; anchor: Rect }) {
  const t = useTranslations("preview.tooltip");
  const ref = useRef<HTMLDivElement>(null);
  // Positioned above the trigger by default; flips below when there isn't
  // room above (near the top of the viewport) and clamps horizontally so
  // it never overflows the left/right viewport edge (mobile: a trigger
  // near the screen edge would otherwise push the fixed-width panel past
  // the visible width, causing horizontal scroll -- checked live via
  // resize_window "mobile" during verification).
  const [style, setStyle] = useState<{ top: number; left: number; placeAbove: boolean } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const placeAbove = anchor.top - rect.height - 8 >= 8;
    const top = placeAbove ? anchor.top - rect.height - 8 : anchor.top + anchor.height + 8;
    let left = anchor.left + anchor.width / 2 - rect.width / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - rect.width - 8));
    setStyle({ top, left, placeAbove });
  }, [anchor.top, anchor.left, anchor.width, anchor.height]);

  return createPortal(
    <div
      id={id}
      role="tooltip"
      ref={ref}
      style={{ position: "fixed", top: style?.top ?? anchor.top, left: style?.left ?? anchor.left, visibility: style ? "visible" : "hidden" }}
      className="z-50 w-max max-w-[min(20rem,calc(100vw-2rem))] rounded-lg bg-bezel px-3 py-2 text-xs leading-5 text-white shadow-lg"
    >
      <p>{content.text}</p>
      {(content.fromGame || content.englishOnly) && (
        <p className="mt-1.5 border-t border-white/20 pt-1.5 text-[11px] text-white/70">
          {content.fromGame && t("textFrom", { game: content.fromGame })}
          {content.fromGame && content.englishOnly && " · "}
          {content.englishOnly && t("englishOnly")}
        </p>
      )}
    </div>,
    document.body
  );
}

// `variant="button"`: the trigger IS `children` (e.g. an ability chip's own
// label) -- Tooltip renders the `<button>` itself, styled by `className`.
// `variant="icon"`: `children` is an EXISTING trigger (typically a move
// name `<Link>`) rendered as-is, with a small ⓘ toggle button appended
// after it for touch users who can't hover a link; `name` feeds the
// button's `preview.tooltip.open` aria-label. Either way the wrapping
// `<span>` listens for hover/focus across everything inside it (the
// content plus the icon button, when present), so hovering or focusing
// the Link alone already opens the popup -- only the click/tap TOGGLE is
// exclusive to the button itself.
export function Tooltip({
  content,
  children,
  className,
  variant = "button",
  name
}: {
  content: TooltipText;
  children: ReactNode;
  className?: string;
  variant?: "button" | "icon";
  name?: string;
}) {
  const id = useId();
  const [open, setOpen] = useIsOpen(id);
  const t = useTranslations("preview.tooltip");
  const rootRef = useRef<HTMLSpanElement>(null);
  const [anchor, setAnchor] = useState<Rect | null>(null);
  // A mouse click on the trigger also fires `onMouseEnter` first (the
  // cursor has to arrive before it can click), which already opened this
  // via hover by the time the click handler runs -- a plain toggle there
  // would immediately close a tooltip the same gesture just opened, and
  // it would then stay closed until the mouse fully left and re-entered
  // (mouseenter only fires on that transition, not while already inside).
  // Confirmed live: clicking the ⓘ while hovering showed nothing at all.
  // Tracked so the click handler only TOGGLES for the no-hover input
  // paths (touch, Enter/Space via keyboard) it actually exists for; a
  // mouse click while hovering just keeps it open (harmless no-op --
  // hover/mouseleave already own open/close for that input type).
  const hoveringRef = useRef(false);
  function onTriggerClick() {
    setOpen(hoveringRef.current ? true : !open);
  }

  useEffect(() => {
    if (!open) return;
    function measure() {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setAnchor({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
    }
    measure();
    function onDocClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    // Post-review fix: the anchor used to be measured once on open and
    // never again, so scrolling or resizing the viewport while a tooltip
    // was open left the fixed-position popup pointing at stale
    // coordinates, drifting away from its trigger. Re-measure on both --
    // `scroll` in the CAPTURE phase, since a trigger can sit inside a
    // nested scrollable container (e.g. MoveTable/MoveCatalog/
    // MachineCatalog's `overflow-x-auto` table wrapper, see TooltipPanel's
    // own portal comment above), and capture-phase listeners are the only
    // ones that observe scroll events on elements other than `window`/
    // `document` without attaching one per ancestor.
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [open, setOpen]);

  function onBlur(event: React.FocusEvent<HTMLSpanElement>) {
    if (rootRef.current && !rootRef.current.contains(event.relatedTarget as Node)) setOpen(false);
  }

  return (
    <span
      ref={rootRef}
      className="relative inline-flex items-center gap-1"
      onMouseEnter={() => {
        hoveringRef.current = true;
        setOpen(true);
      }}
      onMouseLeave={() => {
        hoveringRef.current = false;
        setOpen(false);
      }}
      onFocus={() => setOpen(true)}
      onBlur={onBlur}
    >
      {variant === "button" ? (
        <button type="button" aria-describedby={open ? id : undefined} className={className} onClick={onTriggerClick}>
          {children}
        </button>
      ) : (
        <>
          {children}
          <button
            type="button"
            aria-describedby={open ? id : undefined}
            aria-label={t("open", { name: name ?? "" })}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold leading-none text-ink-muted hover:text-guide-shell"
            onClick={onTriggerClick}
          >
            ⓘ
          </button>
        </>
      )}
      {open && anchor && <TooltipPanel id={id} content={content} anchor={anchor} />}
    </span>
  );
}
