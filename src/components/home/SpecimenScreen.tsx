import { SpecimenArtwork } from "./SpecimenArtwork";

/**
 * The hero display: a pale specimen plate in a red shell and a dark bezel,
 * with Primeape as the anchor.
 *
 * The plate's height is fixed per breakpoint and the artwork is absolutely
 * positioned inside it, so the box is reserved before the remote artwork
 * resolves -- nothing below it can shift, whether the image loads, lags or
 * fails. Every ornament here (vents, seam, number, lens) is aria-hidden and
 * visibly inert: no ornament is shaped like a button.
 */
export function SpecimenScreen({
  specimenLabel,
  specimenName
}: {
  specimenLabel: string;
  specimenName: string;
}) {
  return (
    /* Capped at tablet widths so the display stops spanning the whole
       measure; it only takes its column's full width again at lg. */
    <div className="home-shell mx-auto w-full max-w-md rounded-[1.75rem] border-4 border-guide-shell bg-guide-shell p-2.5 sm:p-3 lg:max-w-none">
      <div className="rounded-[1.25rem] border-4 border-bezel bg-bezel p-2 sm:p-2.5">
        <div className="screen relative h-28 overflow-hidden rounded-[0.85rem] sm:h-52 lg:h-64">
          {/* Vent lines + seam: restrained hardware texture. */}
          <span
            aria-hidden="true"
            className="home-vents pointer-events-none absolute left-3 top-3 h-5 w-16 opacity-60 sm:left-4 sm:top-4 sm:w-20"
          />
          <span
            aria-hidden="true"
            className="home-seam pointer-events-none absolute inset-x-0 bottom-9 h-px"
          />

          {/* Centred with auto margins rather than a translate, so the
              reduced-motion rules never have to fight the layout. */}
          <SpecimenArtwork
            sizes="(max-width: 639px) 100px, (max-width: 1023px) 190px, 240px"
            className="absolute inset-x-0 bottom-6 mx-auto h-[4.75rem] w-[4.75rem] sm:bottom-9 sm:h-[10rem] sm:w-[10rem] lg:h-[12.5rem] lg:w-[12.5rem]"
          />

          <p className="absolute inset-x-0 bottom-0 flex items-baseline justify-between gap-2 px-3 pb-2.5 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-ink-muted sm:px-4 sm:text-xs">
            <span className="truncate">
              {/* ink-muted, not ink-faint: this label is real, non-decorative
                  text in the a11y tree, and ink-faint (#8a93a0) on the pale
                  plate (#e9eee5) measures 2.64:1 -- below AA's 4.5:1. The
                  muted token measures 5.09:1 and stays subordinate to the
                  specimen name beside it (ink, 14.95:1). */}
              <span className="text-ink-muted">{specimenLabel}</span>{" "}
              <span className="text-ink">{specimenName}</span>
            </span>
            <span aria-hidden="true" className="shrink-0 tabular-nums text-guide-shell">
              № 057
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
