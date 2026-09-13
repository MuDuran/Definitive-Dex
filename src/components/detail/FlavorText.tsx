"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSpecies } from "@/lib/pokeapi/hooks";
import { GAMES, type Game } from "@/lib/games";
import { Skeleton, ErrorRetry } from "./QueryState";

// PokeAPI version slug -> readable label, for when the fallback entry's
// own version isn't one this project registers a game for (e.g. a
// version PokeAPI has flavor text for that predates or sits outside this
// project's GameId union). Not a translation -- just capitalizes each
// hyphen-separated word, same shape every other "raw slug -> label"
// spot in this codebase uses (see the detail page's own `capitalize`).
function prettifyVersionName(name: string): string {
  return name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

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
  const tGames = useTranslations("games");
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

  // Truthful fallback note (M15-A5 review round): `entry` fell back to
  // ANY English entry (see the loop above) when none of `game.
  // flavorVersions` had one -- this is genuinely true for every game
  // whenever PokeAPI simply has no flavor text tagged to that game's own
  // version(s), not just Scarlet/Violet's new "Gen IX natives only" gap
  // (see games.ts's own comment on that). Rendering it here for every
  // game this happens to, not only Scarlet/Violet, is MORE truthful than
  // the previous silent fallback: Gen I-VIII pages that already hit this
  // fallback path now show the same note, correctly, for the first time.
  const usedFallback = !game.flavorVersions.includes(entry.version.name);
  const fallbackGame = usedFallback ? GAMES.find((g) => g.flavorVersions.includes(entry.version.name)) : undefined;
  const fallbackVersionLabel = fallbackGame ? tGames(fallbackGame.id) : prettifyVersionName(entry.version.name);

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">{t("flavorTitle")}</h2>
      <div className="screen mt-4 rounded-xl p-4">
        <p className="text-sm leading-relaxed text-ink">{text}</p>
      </div>
      {usedFallback && (
        <p className="mt-2 text-xs text-ink-faint">
          {t("flavorVersionFallback", { game: tGames(game.id), version: fallbackVersionLabel })}
        </p>
      )}
      {locale === "pt" && (
        <p className="mt-2 text-xs text-ink-faint">{t("flavorEnglishOnly")}</p>
      )}
    </section>
  );
}
