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

// U4 (feedback item 7): the record page now embeds this section inside its
// header card instead of leaving a big empty space below the artwork --
// `embedded` drops the section/card chrome (border, background, shadow,
// top margin) in favor of a plain top-border divider that fits inside an
// existing card, and shrinks the heading to match the header card's other
// sub-headings (e.g. "Core stats"'s weaknesses/resistances/immunities
// labels). The default (non-embedded) output -- still used by the
// orphaned PokemonDetail.tsx -- is byte-identical to before this change.
export function FlavorText({ nationalId, game, embedded = false }: { nationalId: number; game: Game; embedded?: boolean }) {
  const t = useTranslations("detail");
  const tGames = useTranslations("games");
  const locale = useLocale();
  const speciesQuery = useSpecies(nationalId);

  const Wrapper: "div" | "section" = embedded ? "div" : "section";
  const wrapperClass = embedded ? "mt-6 border-t border-line pt-5" : "mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm";
  const headingClass = embedded ? "text-sm font-semibold text-ink-muted" : "text-lg font-semibold text-ink";

  if (speciesQuery.isPending) {
    return (
      <Wrapper className={wrapperClass}>
        <h2 className={headingClass}>{t("flavorTitle")}</h2>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </Wrapper>
    );
  }

  if (speciesQuery.isError) {
    return (
      <Wrapper className={embedded ? wrapperClass : "mt-8"}>
        <h2 className={embedded ? headingClass : "mb-4 text-lg font-semibold text-ink"}>{t("flavorTitle")}</h2>
        <ErrorRetry onRetry={() => speciesQuery.refetch()} />
      </Wrapper>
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
    <Wrapper className={wrapperClass}>
      <h2 className={headingClass}>{t("flavorTitle")}</h2>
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
    </Wrapper>
  );
}
