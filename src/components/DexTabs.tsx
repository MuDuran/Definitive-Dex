"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useGameContext } from "@/lib/use-game-context";
import { gameQuery } from "@/lib/games";

// Regional-dex tab strip: one pill per pokedex a multi-dex game exposes
// (e.g. Central/Coastal/Mountain Kalos for X/Y). Renders nothing for a
// single-dex game -- Gen I-V pages, and Gen VI's ORAS, never show this
// strip. Pill styling is copied from DexGrid's pagination pills.
export function DexTabs() {
  const t = useTranslations("dex");
  const { gen, activeGame, activeDex } = useGameContext();

  if (activeGame.pokedexes.length <= 1) return null;

  return (
    <nav
      aria-label={t("dexTabsLabel")}
      className="mt-6 flex items-center gap-2 overflow-x-auto whitespace-nowrap rounded-2xl border border-line bg-surface p-3 shadow-sm"
    >
      {activeGame.pokedexes.map((id) => (
        <Link
          key={id}
          href={`/gen/${gen}${gameQuery(activeGame, id)}#dex`}
          aria-current={id === activeDex ? "page" : undefined}
          className={
            id === activeDex
              ? "rounded-full bg-brand px-3.5 py-1.5 text-sm font-semibold text-white"
              : "rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm text-ink transition-colors hover:border-line-strong"
          }
        >
          {t(`names.${id}`)}
        </Link>
      ))}
    </nav>
  );
}
