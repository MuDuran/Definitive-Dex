"use client";

import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";
import type { Generation, GameId } from "@/lib/games";
import { previewControl } from "@/components/design-preview/PreviewShell";

type GameOption = { id: GameId; gen: Generation; name: string };

export function PokemonContextSelector({ generation, gameId, games, contextLabel, formQuery }: { generation: Generation; gameId?: GameId; games: GameOption[]; contextLabel: string; formQuery?: string }) {
  const t = useTranslations("preview.allSpecies");
  const router = useRouter();
  const pathname = usePathname();
  const formSuffix = formQuery !== undefined ? `&form=${encodeURIComponent(formQuery)}` : "";
  function navigate(query: string) {
    router.push(`${pathname}?${query}${formSuffix}`);
  }
  return <section aria-label={t("context")} className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
    <label className="grid gap-1 text-xs font-semibold text-ink-muted">{t("generation")}
      <select value={generation} onChange={(event) => navigate(`gen=${event.target.value}`)} className={previewControl}>
        {Array.from({ length: 9 }, (_, index) => index + 1).map((gen) => <option key={gen} value={gen}>{t("generationOption", { gen })}</option>)}
      </select>
    </label>
    <label className="grid gap-1 text-xs font-semibold text-ink-muted">{t("game")}
      <select value={gameId ?? ""} onChange={(event) => navigate(event.target.value ? `game=${event.target.value}` : `gen=${generation}`)} className={previewControl}>
        <option value="">{t("representative")}</option>
        {games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
      </select>
    </label>
    <p className="min-h-11 content-center text-sm text-ink-muted" aria-live="polite">{t("activeContext", { context: contextLabel })}</p>
  </section>;
}
