"use client";

import { useTranslations } from "next-intl";

// Shared loading/error presentation for the client-fetched sections
// (header details, evolution chain, flavor text, moves). Kept tiny and
// local to src/components/detail rather than a generic app-wide widget.

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded bg-zinc-800 ${className ?? ""}`} />
  );
}

export function ErrorRetry({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("common");

  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
      <p className="text-sm text-zinc-400">{t("error")}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-500"
      >
        {t("retry")}
      </button>
    </div>
  );
}
