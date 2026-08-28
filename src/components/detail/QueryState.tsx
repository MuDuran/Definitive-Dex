"use client";

import { useTranslations } from "next-intl";

// Shared loading/error presentation for the client-fetched sections
// (header details, evolution chain, flavor text, moves). Kept tiny and
// local to src/components/detail rather than a generic app-wide widget.

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded bg-sunken ${className ?? ""}`} />
  );
}

export function ErrorRetry({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("common");

  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <p className="text-sm text-ink-muted">{t("error")}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
      >
        {t("retry")}
      </button>
    </div>
  );
}
