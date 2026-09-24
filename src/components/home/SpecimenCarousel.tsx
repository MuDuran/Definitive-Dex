"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { SpecimenArtwork } from "./SpecimenArtwork";

/**
 * The Primedex hero display: a fanned deck of species cards inside the red
 * shell / dark bezel / pale screen hardware.
 *
 * ## Why the data arrives as one string
 *
 * The deck draws from the whole National Dex. Handing the client the 1025
 * real `DexEntry` objects costs 70,925 bytes of RSC payload inside the
 * prerendered HTML; the cards only ever render a name and an id, and the ids
 * are exactly 1..1025 with no gaps (asserted by the server wrapper), so the
 * ids are just `index + 1` and the names compress to one comma-joined string
 * of 8,885 characters. Same information the cards need, 8.9 kB instead of
 * 71 kB. `names` is split once here and never re-split.
 *
 * ## Why the first frame is hand-picked
 *
 * `/en` and `/pt` are prerendered as static HTML. If the deck were shuffled
 * during render, the server HTML and the first client render would disagree
 * and React would report a hydration mismatch, so `Math.random()` is never
 * called in render -- only inside event handlers and the auto-advance timer,
 * i.e. strictly after hydration. The seven slots the server paints are the
 * fixed `SEED_IDS` ring below, anchored on Primeape (#057), Primedex's
 * mascot and the specimen this hero has always shown.
 *
 * ## Why the pool is bounded per visit
 *
 * Beyond the lead-in the deck does NOT draw from all 1025 on every advance.
 * On mount it draws POOL_PER_VISIT species once and then cycles that subset
 * for the life of the page, because every distinct species is a distinct
 * (billed) /_next/image transformation and auto-advance never stops on its
 * own. The subset is re-drawn on every page-load, so visitors still see
 * different species; what is bounded is how many ONE tab can accumulate.
 *
 * ## Motion contract
 *
 * Auto-advance runs every ADVANCE_MS and stops completely while the pointer
 * is over the deck, while focus is inside it, while a drag is in progress,
 * while the tab is hidden, and whenever `prefers-reduced-motion: reduce` is
 * set. It never scrolls, never moves focus on its own, and never writes to a
 * live region -- a polite announcement every four seconds would be noise, so
 * automatic changes are announced not at all (the deck is decorative
 * browsing; every card is also reachable from /pokedex).
 */

/** Slots either side of centre. -2..+2 are visible; the +-3 pair are
 *  invisible staging buffers (see globals.css) so an entering card can
 *  transition in instead of popping in at the visible edge. */
const VISIBLE_RADIUS = 2;
const BUFFER_RADIUS = 3;

/** How many species ONE page-load may ever show beyond the fixed lead-in.
 *
 *  This is a cost bound, not a taste decision. Auto-advance mounts a species
 *  every ADVANCE_MS, and every distinct species is a distinct /_next/image
 *  transformation, which Vercel bills. Drawing freely from all 1025 made a
 *  single idle tab's distinct-transformation count grow without limit --
 *  measured at 78 species in 297s, i.e. ~861/hour, for one tab doing nothing.
 *  With a per-visit subset the same tab is bounded at POOL_PER_VISIT + the
 *  seven lead-in ids, no matter how long it is left open, while different
 *  visits still draw a different subset so the hero is not the same 24 cards
 *  for everyone. 24 is ~96s of auto-advance before the ring wraps. */
const POOL_PER_VISIT = 24;

const ADVANCE_MS = 4000;

/** Pointer travel, in CSS px, that counts as a swipe rather than a tap. */
const DRAG_THRESHOLD = 44;

/** Deliberate, deterministic cold start for slots -3..+3: the static HTML
 *  cannot contain a random draw. Primeape sits at offset 0. */
const SEED_IDS = [6, 25, 94, 57, 131, 143, 149];

/** `ring` is this visit's subset, in the order the deck walks it. Empty until
 *  the mount effect draws it -- which is also what makes the first render
 *  deterministic, since positions outside the seed range are unreachable
 *  while the cursor is still 0. */
type Deck = { cursor: number; ring: number[] };

function seedDeck(): Deck {
  return { cursor: 0, ring: [] };
}

/**
 * Which species sits at an absolute deck position. A PURE function of
 * (pos, ring) -- no randomness, no accumulated map, no fill order.
 *
 * That purity is what makes the deck reversible: walking right four steps and
 * back four shows the same four cards again, because position 7 always maps
 * to the same ring slot. It also means there is no cache to prune and no way
 * for a long session to grow memory.
 *
 * Inside the seed range the answer is the fixed lead-in, so the server and the
 * first client render agree. Outside it, the position's distance past the seed
 * indexes the ring, modulo its length: forward walks ring[1], ring[2], ...,
 * backward walks ring[-1], ring[-2], ... So a species can only recur after a
 * full lap of POOL_PER_VISIT steps -- the largest possible gap for a subset
 * that size, and far better than random-draw-with-a-short-avoid-list, which
 * can legitimately repeat a species a few steps apart.
 */
function idAt(pos: number, ring: number[]): number | undefined {
  if (pos >= -BUFFER_RADIUS && pos <= BUFFER_RADIUS) return SEED_IDS[pos + BUFFER_RADIUS];
  if (ring.length === 0) return undefined;
  const step = pos > BUFFER_RADIUS ? pos - BUFFER_RADIUS : pos + BUFFER_RADIUS;
  return ring[((step % ring.length) + ring.length) % ring.length];
}

/**
 * Draw this visit's subset: POOL_PER_VISIT distinct ids, excluding the seed
 * lead-in so the hand-off from lead-in to ring never repeats a card the deck
 * has just shown.
 *
 * Rejection sampling without replacement, and the draw ORDER is kept as the
 * ring order -- a sequence of distinct uniform draws is already a uniformly
 * random permutation of the sample, so a separate shuffle would add nothing.
 * Walking that ring in order (rather than re-randomising each step) is what
 * guarantees all POOL_PER_VISIT species appear before any repeats.
 */
function drawRing(speciesCount: number): number[] {
  const chosen: number[] = [];
  const taken = new Set(SEED_IDS);
  while (chosen.length < POOL_PER_VISIT) {
    const id = 1 + Math.floor(Math.random() * speciesCount);
    if (taken.has(id)) continue;
    taken.add(id);
    chosen.push(id);
  }
  return chosen;
}

/** "mr-mime" -> "Mr Mime". Same shape the record page's own `nameOf` uses. */
function displayName(slug: string) {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function SpecimenCarousel({ names }: { names: string }) {
  const p = useTranslations("preview.homeHub");
  const pool = useMemo(() => names.split(","), [names]);
  const hintId = useId();

  const [deck, setDeck] = useState<Deck>(seedDeck);
  const [hovering, setHovering] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragX, setDragX] = useState(0);

  const linkRefs = useRef(new Map<number, HTMLAnchorElement>());
  const dragRef = useRef<{ pointerId: number; startX: number; moved: boolean } | null>(null);
  const swallowClickRef = useRef(false);
  const followFocusRef = useRef(false);

  // This visit's subset, drawn lazily on the FIRST advance.
  //
  // Where this runs matters more than it looks. It is not in render, so the
  // prerendered HTML still matches the first client render exactly. It is not
  // in a `useEffect` body either -- the React compiler lint rule
  // `react-hooks/set-state-in-effect` rejects a synchronous setState there,
  // and it is right to. And it is not inside the setDeck UPDATER, because
  // updaters run in the render phase and React may re-invoke them, which
  // would redraw a different ring. It runs in the timer/event callback that
  // calls `move`, which is the one place that is neither render nor effect.
  // The ref makes it happen exactly once per mount.
  const ringRef = useRef<number[]>([]);

  // Manual control (arrow keys, drag/swipe) deliberately walks the SAME ring
  // rather than getting an unbounded path of its own: a visitor who swipes is
  // exactly the visitor who would run the transformation bill up fastest, and
  // a second code path would also break `idAt`'s reversibility. Moving is just
  // moving the cursor -- position -> species is pure.
  const move = useCallback(
    (delta: number) => {
      if (ringRef.current.length === 0) ringRef.current = drawRing(pool.length);
      const ring = ringRef.current;
      setDeck((prev) => ({ cursor: prev.cursor + delta, ring }));
    },
    [pool.length]
  );

  // prefers-reduced-motion, read after mount so the server and the first
  // client render agree. Live-updated: toggling the OS setting stops the
  // timer without a reload.
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  // Background tabs get nothing: no timer, no state churn, and above all no
  // image requests for cards nobody is looking at.
  useEffect(() => {
    const sync = () => setTabHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  const paused = hovering || focusWithin || dragging || tabHidden || reducedMotion;

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => move(1), ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [paused, move]);

  // Safety net for a pointer released outside the deck BEFORE the gesture
  // crossed the drag threshold (so no pointer capture was taken and the
  // deck's own pointerup never fires). Without this the deck would stay
  // "dragging" forever and auto-advance would never resume.
  useEffect(() => {
    if (!dragging) return;
    const finish = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setDragging(false);
      setDragX(0);
    };
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [dragging]);

  // Arrow keys are a composite-widget control, so the focused card would
  // otherwise slide out of the deck and take the focus ring with it. When the
  // key came from a card, focus follows the deck to the new centre card;
  // `preventScroll` keeps that from yanking the page.
  useEffect(() => {
    if (!followFocusRef.current) return;
    followFocusRef.current = false;
    linkRefs.current.get(deck.cursor)?.focus({ preventScroll: true });
  }, [deck.cursor]);

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const target = event.target as HTMLElement | null;
    followFocusRef.current = !!target?.closest?.("[data-home-card-link]");
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    swallowClickRef.current = false;
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, moved: false };
    // NOTE: deliberately NO setPointerCapture here. Capturing on pointerdown
    // retargets the subsequent pointerup to the capturing element, which makes
    // the browser dispatch `click` at the nearest common ancestor -- this div
    // -- instead of the card's <a>. Plain mouse clicks would then never follow
    // the link. Capture is taken lazily in onPointerMove, once the gesture has
    // actually become a drag (at which point the click is suppressed anyway).
    setDragging(true);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    // The button is no longer held, so this pointer is gone (released over
    // another window, or a gesture the browser cancelled without telling us).
    // Settle the drag instead of continuing it -- and, critically, never fall
    // through to setPointerCapture, which throws NotFoundError for a pointer
    // that is not active. That throw was real: it showed up as an uncaught
    // NotFoundError in the console during drag testing.
    if (event.buttons === 0) {
      finishDrag(drag, event.clientX - drag.startX);
      return;
    }
    const dx = event.clientX - drag.startX;
    if (Math.abs(dx) > 6 && !drag.moved) {
      drag.moved = true;
      // Now that it IS a drag, capture so the gesture keeps reporting even if
      // the pointer leaves the deck before it is released. Guarded: between
      // the buttons check above and this call the pointer can still go away,
      // and a failed capture only costs us events outside the deck -- it must
      // never break the gesture or surface as an uncaught error.
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* pointer already released; drag continues uncaptured */
      }
    }
    // Under reduced motion the deck does not slide, so neither does the drag
    // layer; the swipe still registers as a discrete step on release.
    setDragX(reducedMotion ? 0 : dx);
  }

  function finishDrag(drag: { moved: boolean }, dx: number) {
    dragRef.current = null;
    swallowClickRef.current = drag.moved;
    setDragging(false);
    setDragX(0);
    if (dx <= -DRAG_THRESHOLD) move(1);
    else if (dx >= DRAG_THRESHOLD) move(-1);
  }

  function onPointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    finishDrag(drag, event.clientX - drag.startX);
  }

  // A swipe that ends on top of a card must not also follow that card's link.
  function onClickCapture(event: React.MouseEvent<HTMLDivElement>) {
    if (!swallowClickRef.current) return;
    swallowClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  const slots: { pos: number; offset: number; id: number }[] = [];
  for (let offset = -BUFFER_RADIUS; offset <= BUFFER_RADIUS; offset++) {
    const pos = deck.cursor + offset;
    const id = idAt(pos, deck.ring);
    if (id !== undefined) slots.push({ pos, offset, id });
  }

  return (
    /* Capped at tablet widths so the display stops spanning the whole
       measure; it only takes its column's full width again at lg. */
    <div className="home-shell mx-auto w-full max-w-md rounded-[1.75rem] border-4 border-guide-shell bg-guide-shell p-2.5 sm:p-3 lg:max-w-none">
      <div
        role="group"
        aria-label={p("carouselLabel")}
        aria-describedby={hintId}
        onKeyDown={onKeyDown}
        onFocus={() => setFocusWithin(true)}
        /* focusout fires on every move BETWEEN cards too, so only a
           relatedTarget outside the deck actually un-pauses it. */
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setFocusWithin(false);
          }
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setHovering(true);
        }}
        onPointerLeave={() => setHovering(false)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
      >
        <p id={hintId} className="sr-only">
          {p("carouselHint")}
        </p>

        <div className="rounded-[1.25rem] border-4 border-bezel bg-bezel p-2 sm:p-2.5">
          <div className="home-carousel screen relative h-40 overflow-hidden rounded-[0.85rem] sm:h-56 lg:h-64">
            {/* Vent lines + seam: restrained hardware texture, inert by
                construction -- no border, no fill, no pointer events. */}
            <span
              aria-hidden="true"
              className="home-vents pointer-events-none absolute left-3 top-3 z-10 h-5 w-16 opacity-60 sm:left-4 sm:top-4 sm:w-20"
            />
            <span
              aria-hidden="true"
              className="home-seam pointer-events-none absolute inset-x-0 bottom-4 z-10 h-px"
            />

            <ul
              className="home-carousel-track"
              data-dragging={dragging ? "true" : undefined}
              style={dragX ? { transform: `translate3d(${dragX}px, 0, 0)` } : undefined}
            >
              {slots.map(({ pos, offset, id }) => {
                const staged = Math.abs(offset) > VISIBLE_RADIUS;
                const name = displayName(pool[id - 1] ?? String(id));
                return (
                  <li
                    key={pos}
                    className="home-card"
                    data-offset={offset}
                    /* Staged cards are invisible, so they must not be a tab
                       stop, must not be read out, and must not be clickable.
                       `inert` does all three in one attribute (React 19
                       renders it natively). */
                    inert={staged}
                  >
                    {/* `?gen=9` is REDUNDANT, not load-bearing: the record
                        page already defaults to generation 9 when no `gen` is
                        given (pokemon/[id]/page.tsx parses `gen` with a
                        `/^[1-9]$/` test and falls back to 9), so a bare
                        /pokemon/1025 renders Pecharunt with Gen IX data
                        either way. It is carried only so every "browse the
                        national dex" link in the app spells its context the
                        same way AllSpeciesCatalog.tsx does.

                        No `box-shadow` utility on this element, deliberately:
                        it is focusable, and an unconditional box-shadow here
                        outranks the global :focus-visible rule and deletes
                        the focus halo. The card's lift is on the <li>. */}
                    <Link
                      href={`/pokemon/${id}?gen=9`}
                      data-home-card-link="true"
                      ref={(node) => {
                        if (node) linkRefs.current.set(pos, node);
                        else linkRefs.current.delete(pos);
                      }}
                      draggable={false}
                      className="flex h-full w-full flex-col items-center justify-between rounded-xl border-2 border-guide-shell bg-surface-solid px-2 pb-2 pt-3"
                    >
                      <SpecimenArtwork
                        key={id}
                        id={id}
                        settle={false}
                        sizes="(max-width: 639px) 80px, (max-width: 1023px) 108px, 124px"
                        className="h-[3.6rem] w-[3.6rem] sm:h-[5.4rem] sm:w-[5.4rem] lg:h-[6.4rem] lg:w-[6.4rem]"
                      />
                      <span className="w-full text-center">
                        <span className="block truncate text-[0.7rem] font-semibold leading-tight text-ink sm:text-sm">
                          {name}
                        </span>
                        <span
                          aria-hidden="true"
                          className="mt-0.5 block font-mono text-[0.6rem] tabular-nums text-guide-shell sm:text-xs"
                        >
                          #{String(id).padStart(3, "0")}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Control rail, on the red shell rather than over the plate, so the
            buttons never sit on top of a card. */}
        <div className="mt-2 flex items-center justify-between gap-2 px-1">
          <p className="min-w-0 truncate text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-white sm:text-xs">
            {p("specimenLabel")}
          </p>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label={p("previous")}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-lg font-bold text-white hover:bg-guide-shell-dark"
            >
              <span aria-hidden="true">&#8249;</span>
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label={p("next")}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-lg font-bold text-white hover:bg-guide-shell-dark"
            >
              <span aria-hidden="true">&#8250;</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
