"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { TypeBadge } from "@/components/TypeBadge";
import { movesForGen, type GenMove } from "@/lib/moves";
import type { Generation } from "@/lib/games";

const PAGE_SIZE = 50;

const fieldCls =
  "rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-faint";

function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Full generation move catalog: search (name or id), type filter, damage
// class filter and pagination over the locally seeded per-gen move data
// (instant, no API calls -- see lib/moves.ts).
export function MoveCatalog({ gen }: { gen: Generation }) {
  const t = useTranslations();
  const tTypes = useTranslations("types");
  const moves: GenMove[] = useMemo(() => movesForGen(gen as 1 | 2 | 3), [gen]);

  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [damageClass, setDamageClass] = useState("all");
  const [page, setPage] = useState(1);

  const presentTypes = useMemo(() => {
    const set = new Set<string>();
    for (const m of moves) set.add(m.type);
    return [...set].sort();
  }, [moves]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return moves.filter((m) => {
      if (type !== "all" && m.type !== type) return false;
      if (damageClass !== "all" && m.damageClass !== damageClass) return false;
      if (!q) return true;
      const num = Number(q);
      if (Number.isInteger(num) && num > 0) {
        return m.id === num;
      }
      return m.name.replace(/-/g, " ").includes(q);
    });
  }, [moves, query, type, damageClass]);

  const sorted = useMemo(
    () => [...filtered].sort((a, b) => a.id - b.id),
    [filtered]
  );

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const slice = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function onQuery(next: string) {
    setQuery(next);
    setPage(1);
  }

  function onType(next: string) {
    setType(next);
    setPage(1);
  }

  function onDamageClass(next: string) {
    setDamageClass(next);
    setPage(1);
  }

  function clearFilters() {
    setQuery("");
    setType("all");
    setDamageClass("all");
    setPage(1);
  }

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={t("dex.searchPlaceholder")}
          className={`${fieldCls} w-full max-w-xs`}
          aria-label={t("dex.searchPlaceholder")}
        />
        <select
          value={type}
          onChange={(e) => onType(e.target.value)}
          className={fieldCls}
          aria-label={t("dex.filterType")}
        >
          <option value="all">{t("dex.allTypes")}</option>
          {presentTypes.map((ty) => (
            <option key={ty} value={ty}>
              {tTypes.has(ty) ? tTypes(ty) : "???"}
            </option>
          ))}
        </select>
        <select
          value={damageClass}
          onChange={(e) => onDamageClass(e.target.value)}
          className={fieldCls}
          aria-label={t("movesPage.filterClass")}
        >
          <option value="all">{t("movesPage.allClasses")}</option>
          <option value="physical">{t("damageClass.physical")}</option>
          <option value="special">{t("damageClass.special")}</option>
          <option value="status">{t("damageClass.status")}</option>
        </select>
        <span className="ml-auto text-xs text-ink-muted">
          {t("movesPage.results", { shown: sorted.length, total: moves.length })}
        </span>
      </div>

      {slice.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong bg-sunken py-16 text-center">
          <p className="text-ink-muted">{t("movesPage.noResults")}</p>
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
          >
            {t("dex.clearFilters")}
          </button>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-max border-collapse text-left text-sm">
            <thead>
              <tr className="bg-sunken text-xs font-semibold uppercase tracking-wide text-ink-muted">
                <th className="py-2 pl-4 pr-4">{t("movesPage.columns.id")}</th>
                <th className="py-2 pr-4">{t("movesPage.columns.move")}</th>
                <th className="py-2 pr-4">{t("detail.type")}</th>
                <th className="py-2 pr-4">{t("detail.category")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.power")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.accuracy")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.pp")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {slice.map((m) => (
                <tr key={m.id} className="text-ink">
                  <td className="py-2 pl-4 pr-4 font-mono tabular-nums text-ink-muted">
                    {m.id}
                  </td>
                  <td className="py-2 pr-4">{prettify(m.name)}</td>
                  <td className="py-2 pr-4">
                    <TypeBadge type={m.type} />
                  </td>
                  <td className="py-2 pr-4">{t(`damageClass.${m.damageClass}`)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">
                    {m.power ?? <span className="text-ink-faint">—</span>}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">
                    {m.accuracy != null ? (
                      `${m.accuracy}%`
                    ) : (
                      <span className="text-ink-faint">—</span>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">
                    {m.pp}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav
          className="mt-6 flex flex-wrap items-center justify-center gap-2"
          aria-label="Pagination"
        >
          <button
            type="button"
            disabled={safePage === 1}
            onClick={() => setPage(safePage - 1)}
            className="rounded-full border border-line bg-surface px-4 py-1.5 text-sm text-ink transition-colors hover:border-line-strong disabled:opacity-40"
          >
            {t("dex.prev")}
          </button>
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p)}
              aria-current={p === safePage ? "page" : undefined}
              className={
                p === safePage
                  ? "rounded-full bg-brand px-3.5 py-1.5 text-sm font-semibold text-white"
                  : "rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm text-ink transition-colors hover:border-line-strong"
              }
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            disabled={safePage === pages}
            onClick={() => setPage(safePage + 1)}
            className="rounded-full border border-line bg-surface px-4 py-1.5 text-sm text-ink transition-colors hover:border-line-strong disabled:opacity-40"
          >
            {t("dex.next")}
          </button>
        </nav>
      )}
    </section>
  );
}
