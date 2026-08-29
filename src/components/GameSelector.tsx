"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";
import { GENERATIONS, getGamesByGen, getGame, type Generation } from "@/lib/games";
import { useGameContext } from "@/lib/use-game-context";

const selectCls =
  "rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-ink outline-none";

// Global game context picker. The selection lives in the URL (?game=),
// so any page reads the same value and links stay shareable.
export function GameSelector() {
  const t = useTranslations("common");
  const tHome = useTranslations("home");
  const tGames = useTranslations("games");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  const { gen, games, activeGame } = useGameContext();

  function selectGen(next: Generation) {
    const first = getGamesByGen(next)[0];
    router.replace(`/gen/${next}?game=${first.id}`, { locale });
  }

  function selectGame(id: string) {
    const game = getGame(id);
    if (!game) return;
    const path = pathname === "" ? `/gen/${game.gen}` : pathname;
    router.replace(`${path}?game=${id}`, { locale });
  }

  return (
    <div className="flex items-center gap-2">
      <label
        htmlFor="gen-select"
        className="hidden text-xs font-semibold uppercase tracking-wider text-white md:block"
      >
        {t("generation")}
      </label>
      <select
        id="gen-select"
        className={selectCls}
        value={gen}
        onChange={(e) => selectGen(Number(e.target.value) as Generation)}
      >
        {GENERATIONS.map((g) => (
          <option key={g} value={g}>
            {tHome(`gen.${g}`)}
          </option>
        ))}
      </select>
      <select
        aria-label={t("game")}
        className={selectCls}
        value={activeGame.id}
        onChange={(e) => selectGame(e.target.value)}
      >
        {games.map((g) => (
          <option key={g.id} value={g.id}>
            {tGames(g.id)}
          </option>
        ))}
      </select>
    </div>
  );
}
