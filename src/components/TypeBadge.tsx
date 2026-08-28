"use client";

import { useTranslations } from "next-intl";
import { TYPE_STYLES } from "@/lib/type-colors";

export function TypeBadge({ type }: { type: string }) {
  const t = useTranslations("types");

  return (
    <span
      className={`inline-block rounded-full border border-white/10 px-2.5 py-0.5 text-xs font-medium ${
        TYPE_STYLES[type] ?? "bg-zinc-700 text-zinc-200"
      }`}
    >
      {t(type)}
    </span>
  );
}
