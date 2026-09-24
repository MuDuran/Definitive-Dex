import { Link } from "@/i18n/routing";
import { ToolDiagram, type ToolDiagramKind } from "./ToolDiagram";

/**
 * One destination of the tool deck.
 *
 * The whole panel is a single semantic link: title, one-line description,
 * diagram cue and arrow all live inside one <a>, so the accessible name is
 * the title + description (nothing is a second, competing tab stop) and the
 * 44px minimum target is met many times over. `emphasis` gives All Pokémon a
 * stronger frame without shrinking the other three -- every panel keeps the
 * same size, the same copy structure and the same arrow.
 */
export function ToolPanel({
  href,
  kind,
  title,
  description,
  open,
  index,
  badge,
  emphasis = false
}: {
  href: string;
  kind: ToolDiagramKind;
  title: string;
  description: string;
  open: string;
  index: number;
  badge?: string;
  emphasis?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`home-panel group relative flex w-full min-h-44 flex-col rounded-2xl border p-5 sm:min-h-52 sm:p-6 ${
        emphasis
          ? "border-guide-shell bg-surface shadow-[0_1px_0_var(--color-guide-shell)]"
          : "border-line bg-surface"
      }`}
    >
      {/* Inset seam: hardware detail, never a control. */}
      <span
        aria-hidden="true"
        className="home-seam pointer-events-none absolute inset-x-5 top-0 h-px sm:inset-x-6"
      />
      <span
        aria-hidden="true"
        className="absolute right-4 top-4 text-[0.6rem] font-bold tracking-[0.2em] text-ink-faint tabular-nums sm:right-5 sm:top-5"
      >
        {`0${index}`}
      </span>

      <span
        aria-hidden="true"
        className={`home-panel-mark grid h-12 w-12 place-items-center rounded-xl sm:h-14 sm:w-14 ${
          emphasis ? "bg-guide-screen" : "bg-sunken"
        }`}
      >
        <ToolDiagram kind={kind} />
      </span>

      <span
        className={`mt-4 block pr-8 font-bold tracking-tight ${
          emphasis ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"
        }`}
      >
        {title}
      </span>
      {badge ? (
        <span className="mt-1.5 inline-flex w-fit rounded-full bg-guide-shell px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-white">
          {badge}
        </span>
      ) : null}
      <span className="mt-2 block text-sm leading-6 text-ink-muted">
        {description}
      </span>

      <span className="mt-auto flex items-center gap-2 pt-4 text-sm font-semibold text-guide-shell">
        {open}
        <span aria-hidden="true" className="home-panel-arrow">
          →
        </span>
      </span>
    </Link>
  );
}
