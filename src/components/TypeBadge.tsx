"use client";

import type { CSSProperties } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { typeVar } from "@/lib/type-colors";

// A type pill. `tint` (default) is the light-background pill used in lists and
// tables; `solid` fills with the type colour for hero headings.
//
// The ???-type (Curse, Gens I-III) has no translation key, so it falls back to
// a literal "???" instead of throwing a MISSING_MESSAGE.
//
// U6 item 3: the pill leads with the official Scarlet/Violet in-game type
// symbol (public/type-icons/<type>.png, one modern set used for every
// generation -- see docs/OFFICIAL-ICONS.md) whenever `type` resolves to a
// real translated type; the ???-type has no icon file and none is shown for
// it, matching `label === "???"`.
export function TypeBadge({
  type,
  variant = "tint"
}: {
  type: string;
  variant?: "tint" | "solid";
}) {
  const t = useTranslations("types");
  const known = t.has(type);
  const label = known ? t(type) : "???";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        variant === "solid" ? "type-badge-solid" : "type-badge"
      }`}
      style={{ "--t": typeVar(type) } as CSSProperties}
    >
      {known && (
        <Image src={`/type-icons/${type}.png`} alt="" width={16} height={16} className="h-4 w-4 shrink-0" />
      )}
      {label}
    </span>
  );
}
