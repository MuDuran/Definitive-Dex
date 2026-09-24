"use client";

import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";
import type { Generation } from "@/lib/games";
import { previewControl } from "@/components/design-preview/PreviewShell";

type GameOption = { id: string; name: string; versionGroupName: string };
export function MoveContextSelector({ game, generation, games, method, generationOnly = false }: { game: GameOption; generation: Generation; games: GameOption[]; method: string; generationOnly?: boolean }) {
  const t = useTranslations("preview.moveDirectory");
  const router = useRouter();
  const pathname = usePathname();
  function update(key: string, value: string, clearKey?: string) {
    const params = new URLSearchParams(window.location.search);
    if (clearKey) params.delete(clearKey);
    if (value) params.set(key, value); else params.delete(key);
    router.push(`${pathname}?${params.toString()}`);
  }
  return <section aria-label={t("context")} className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
    <label className="grid gap-1 text-xs font-semibold text-ink-muted">{t("generation")}<select value={generation} onChange={(event) => update("gen", event.target.value, "game")} className={previewControl}>{Array.from({ length: 9 }, (_, i) => i + 1).map((gen) => <option key={gen} value={gen}>{t("generationOption", { gen })}</option>)}</select></label>
    <label className="grid gap-1 text-xs font-semibold text-ink-muted">{t(generationOnly ? "representativeGame" : "game")}<select value={game.id} onChange={(event) => { const params = new URLSearchParams(window.location.search); params.delete("gen"); params.delete("dex"); params.set("game", event.target.value); router.push(`${pathname}?${params.toString()}`); }} className={previewControl}>{games.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label className="grid gap-1 text-xs font-semibold text-ink-muted">{t("method")}<select value={method} onChange={(event) => update("method", event.target.value === "all" ? "" : event.target.value)} className={previewControl}>{["all", "level-up", "machine", "tutor", "egg"].map((value) => <option key={value} value={value}>{t(`methods.${value}`)}</option>)}</select></label>
    <p className="min-h-11 content-center text-sm text-ink-muted" aria-live="polite">{t(generationOnly ? "representativeActive" : "active", { context: game.name, versionGroup: game.versionGroupName })}</p>
  </section>;
}
