"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";

// U6 item 3 (feedback item 3: "dropdown icons don't show and aren't
// official"): a native <select> can never render an <img> inside an
// <option>, so the type filters across the preview shell (WeaknessGuide's
// two type pickers, FieldGuide/MachineCatalog/MoveCatalog's type filter)
// are replaced by this hand-built ARIA listbox -- button + popup, each
// option showing its official type icon (public/type-icons/<type>.png)
// plus the translated name, same as TypeBadge now does inline. An option
// with no `type` (an "All types"/"None" entry) renders a neutral, decorative
// placeholder square instead of an icon so the row heights stay aligned.
//
// Full keyboard support: ArrowUp/ArrowDown move (and open the popup when
// closed), Home/End jump to the first/last option, Enter/Space commits the
// active option, Escape closes and returns focus to the trigger, and typing
// a letter jumps to the next option whose label starts with it
// (accumulated over a short window, then reset -- the standard <select>
// type-ahead shape). `aria-activedescendant` on the trigger tracks the
// active option while the popup is open, per the ARIA listbox pattern
// (the roving-tabindex alternative isn't used here: focus stays on the
// trigger button throughout, which is what lets Tab close the popup and
// move on in one keystroke).
export interface TypeSelectOption {
  value: string;
  label: string;
  /** Lowercase PokeAPI type name for the option's icon; omit for a
   * non-type option ("All types", "None", ...) -- it renders a neutral
   * placeholder square instead. */
  type?: string;
}

const TYPE_AHEAD_RESET_MS = 700;

export function TypeSelect({
  value,
  options,
  onChange,
  ariaLabel,
  className,
  id
}: {
  value: string;
  options: TypeSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
  id?: string;
}) {
  const t = useTranslations("preview.typeSelect");
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const listboxId = `${baseId}-listbox`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);
  const typeAhead = useRef<{ chars: string; timer: ReturnType<typeof setTimeout> | null }>({ chars: "", timer: null });

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex] ?? options[0];

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  // Post-review fix: `activeIndex` used to be computed once on mount and
  // never revisited, so a caller that swaps out `options` after mount
  // (e.g. WeaknessGuide's secondary TypeSelect drops whichever type is
  // now selected as primary from its own option list) could leave
  // `activeIndex` pointing past the new array's end, or at a now-
  // unrelated option -- `aria-activedescendant` would then reference an
  // id (`${listboxId}-opt-${activeIndex}`) with no matching `<li>`.
  // `options` is a fresh array literal every render in every caller
  // (never memoized), so this compares its VALUES rather than depending
  // on the array's identity, only resetting when the actual option set
  // changed -- an identity-only check would re-run (and fight arrow-key
  // navigation) on every render.
  const optionValuesKey = JSON.stringify(options.map((o) => o.value));
  const prevOptionValuesKey = useRef(optionValuesKey);
  useEffect(() => {
    if (prevOptionValuesKey.current === optionValuesKey) return;
    prevOptionValuesKey.current = optionValuesKey;
    optionRefs.current = optionRefs.current.slice(0, options.length);
    setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionValuesKey]);

  function openAt(index: number) {
    setActiveIndex(Math.min(Math.max(index, 0), options.length - 1));
    setOpen(true);
  }

  function commit(index: number) {
    const option = options[index];
    if (option) onChange(option.value);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function typeAheadJump(char: string) {
    const state = typeAhead.current;
    if (state.timer) clearTimeout(state.timer);
    state.chars += char.toLowerCase();
    state.timer = setTimeout(() => {
      state.chars = "";
    }, TYPE_AHEAD_RESET_MS);
    const start = open ? activeIndex + 1 : 0;
    const ordered = [...options.slice(start), ...options.slice(0, start)];
    const match = ordered.find((o) => o.label.toLowerCase().startsWith(state.chars));
    if (match) {
      const index = options.indexOf(match);
      if (open) setActiveIndex(index);
      else onChange(match.value);
    }
  }

  function onButtonKeyDown(event: React.KeyboardEvent) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        openAt(open ? Math.min(activeIndex + 1, options.length - 1) : selectedIndex);
        break;
      case "ArrowUp":
        event.preventDefault();
        openAt(open ? Math.max(activeIndex - 1, 0) : selectedIndex);
        break;
      case "Home":
        if (open) {
          event.preventDefault();
          setActiveIndex(0);
        }
        break;
      case "End":
        if (open) {
          event.preventDefault();
          setActiveIndex(options.length - 1);
        }
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (open) commit(activeIndex);
        else openAt(selectedIndex);
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          setOpen(false);
        }
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        if (event.key.length === 1 && /\S/.test(event.key)) typeAheadJump(event.key);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        id={baseId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open ? `${listboxId}-opt-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        className={className ?? "min-h-11 flex w-full items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink"}
        onClick={() => (open ? setOpen(false) : openAt(selectedIndex))}
        onKeyDown={onButtonKeyDown}
      >
        {selected?.type ? (
          <Image src={`/type-icons/${selected.type}.png`} alt="" width={16} height={16} className="h-4 w-4 shrink-0" />
        ) : (
          // Post-review fix: this used to wrap a `sr-only` "none" span, but
          // the wrapper itself is `aria-hidden`, so that text reached no
          // assistive tech -- dead weight. The option's own visible label
          // ("All types"/"None"/...) already comes from the caller
          // (WeaknessGuide's `p("none")`, FieldGuide's `c("all")`,
          // MachineCatalog's `p("allTypes")`) via the adjacent
          // `option.label`/`selected.label` span below, so this square is
          // purely decorative and correctly `aria-hidden` on its own.
          <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-sm border border-line-strong bg-sunken" />
        )}
        <span className="flex-1 truncate text-left">{selected?.label ?? ""}</span>
        <span aria-hidden="true" className="text-ink-faint">▾</span>
      </button>
      {open && (
        <ul id={listboxId} role="listbox" aria-label={t("label")} className="absolute z-20 mt-1 max-h-72 w-full min-w-[12rem] overflow-y-auto rounded-lg border border-line-strong bg-surface-solid p-1 shadow-lg">
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listboxId}-opt-${index}`}
              ref={(el) => {
                optionRefs.current[index] = el;
              }}
              role="option"
              aria-selected={option.value === value}
              data-active={index === activeIndex}
              className="type-select-option flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-ink"
              onMouseEnter={() => setActiveIndex(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => commit(index)}
            >
              {option.type ? (
                <Image src={`/type-icons/${option.type}.png`} alt="" width={16} height={16} className="h-4 w-4 shrink-0" />
              ) : (
                <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-sm border border-line-strong bg-sunken" />
              )}
              <span className="truncate">{option.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
