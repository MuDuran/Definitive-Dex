"use client";

import type { CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { typeVar } from "@/lib/type-colors";

// A type pill. `tint` (default) is the light-background pill used in lists and
// tables; `solid` fills with the type colour for hero headings.
//
// The ???-type (Curse, Gens I-III) has no translation key, so it falls back to
// a literal "???" instead of throwing a MISSING_MESSAGE.
export function TypeBadge({
  type,
  variant = "tint"
}: {
  type: string;
  variant?: "tint" | "solid";
}) {
  const t = useTranslations("types");
  const label = t.has(type) ? t(type) : "???";

  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        variant === "solid" ? "type-badge-solid" : "type-badge"
      }`}
      style={{ "--t": typeVar(type) } as CSSProperties}
    >
      {label}
    </span>
  );
}
