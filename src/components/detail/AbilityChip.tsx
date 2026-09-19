"use client";

// U6 item 6: the small client child AbilityList.tsx/BattleFormsSection.tsx
// (both otherwise-server components) hand each ability chip off to, so
// they can stay server components themselves while still using Tooltip.tsx's
// hover/focus/click machinery, which needs hooks. Renders a plain chip
// (byte-identical markup to before U6) when `description` is null -- a
// game whose version group has no seeded text for this ability, or a
// non-abilities game the caller never renders this for at all.
import { Tooltip, type TooltipText } from "@/components/Tooltip";

const CHIP_CLASS = "inline-flex items-center gap-1.5 rounded-full border border-line bg-sunken px-3 py-1 text-sm text-ink";
const FORM_CHIP_CLASS = "inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-ink";

export function AbilityChip({
  label,
  hiddenLabel,
  isHidden,
  description,
  compact = false
}: {
  label: string;
  hiddenLabel: string;
  isHidden: boolean;
  description: TooltipText | null;
  /** BattleFormsSection's own smaller ability chip style, inside a
   * mega/form's <details> body -- see its own inline className before U6. */
  compact?: boolean;
}) {
  const chipClass = compact ? FORM_CHIP_CLASS : CHIP_CLASS;
  const badgeClass = compact
    ? "rounded-full bg-sunken px-1.5 py-0.5 text-[9px] font-semibold uppercase text-ink-muted"
    : "rounded-full bg-surface px-2 py-0.5 text-xs font-semibold uppercase text-ink-muted";
  const badge = isHidden ? <span className={badgeClass}>{hiddenLabel}</span> : null;

  if (!description) {
    return (
      <span className={chipClass}>
        {label}
        {badge}
      </span>
    );
  }

  return (
    <Tooltip content={description} className={chipClass}>
      {label}
      {badge}
    </Tooltip>
  );
}
