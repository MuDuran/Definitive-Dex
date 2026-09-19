"use client";

import type { CSSProperties } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";

// U6 item 4: a move's damage class shown as the official SV Physical/
// Special/Status glyph (public/category-icons/<class>.png, white-on-
// transparent -- see docs/OFFICIAL-ICONS.md) on a colored pill, plus the
// translated damageClass.<class> text. The three --color-cat-* tokens
// (globals.css) hold the pill colors; --c is set inline the same way
// TypeBadge sets --t for .type-badge-solid, consumed by the .category-badge
// rule.
const CATEGORY_VAR: Record<"physical" | "special" | "status", string> = {
  physical: "var(--color-cat-physical)",
  special: "var(--color-cat-special)",
  status: "var(--color-cat-status)"
};

export function CategoryBadge({ damageClass }: { damageClass: "physical" | "special" | "status" }) {
  const t = useTranslations("damageClass");

  return (
    <span
      className="category-badge inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ "--c": CATEGORY_VAR[damageClass] } as CSSProperties}
    >
      <Image src={`/category-icons/${damageClass}.png`} alt="" width={20} height={16} className="h-4 w-5 shrink-0 object-contain" />
      {t(damageClass)}
    </span>
  );
}
