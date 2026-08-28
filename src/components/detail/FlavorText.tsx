"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSpecies } from "@/lib/pokeapi/hooks";
import type { Game } from "@/lib/games";
import { Skeleton, ErrorRetry } from "./QueryState";

// Cleans up PokeAPI flavor text: form-feed / newline / soft-hyphen control
// chars become plain spaces, and runs of whitespace collapse to one.
const CONTROL_CHARS = new RegExp(
  "[" + String.fromCharCode(12) + String.fromCharCode(10) + String.fromCharCode(173) + "]",
  "g"
);

function cleanFlavorText(text: string): string {
  return text
    .replace(CONTROL_CHARS, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

export function FlavorText({ nationalId, game }: { nationalId: number; game: Game }) {
  const t = useTranslations("detail");
  const locale = useLocale();
  const speciesQuery = useSpecies(nationalId);

  if (speciesQuery.isPending) {
    return (
      <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{t("flavorTitle")}</h2>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </section>
    );
  }

  if (speciesQuery.isError) {
    return (
      <section className="mt-8">
        <h2 className="mb-4 text-lg font-semibold text-ink">{t("flavorTitle")}</h2>
        <ErrorRetry onRetry={() => speciesQuery.refetch()} />
      </section>
    );
  }

  const entries = speciesQuery.data.flavor_text_entries.filter(
    (entry) => entry.language.name === "en"
  );

  // Prefer the game's own version(s), in order; fall back to any en entry.
  let entry = null;
  for (const version of game.flavorVersions) {
    entry = entries.find((e) => e.version.name === version);
    if (entry) break;
  }
  entry ??= entries[0];

  if (!entry) return null;

  const text = cleanFlavorText(entry.flavor_text);

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">{t("flavorTitle")}</h2>
      <div className="screen mt-4 rounded-xl p-4">
        <p className="text-sm leading-relaxed text-ink">{text}</p>
      </div>
      {locale === "pt" && (
        <p className="mt-2 text-xs text-ink-faint">{t("flavorEnglishOnly")}</p>
      )}
    </section>
  );
}
