"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "@/components/TypeBadge";
import { TypeSelect, type TypeSelectOption } from "@/components/TypeSelect";
import { CategoryBadge } from "@/components/CategoryBadge";
import { Tooltip, type TooltipText } from "@/components/Tooltip";
import { movesForGame, zaMovesForGame, type GenMove, type ZaMove } from "@/lib/moves";
import type { Game } from "@/lib/games";

const PAGE_SIZE = 50;

const fieldCls =
  "min-h-11 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-faint";

function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const emDash = <span className="text-ink-faint">—</span>;

function cell(value: number | null | undefined): ReactNode {
  return value === null || value === undefined ? emDash : value;
}

// Full generation move catalog: search (name or id), type filter, damage
// class filter and pagination over the locally seeded per-gen move data
// (instant, no API calls -- see lib/moves.ts). Legends: Z-A
// (`game.moveSchema === "real-time"`) branches entirely to its own data
// source (zaMovesForGame) and its own real-time columns (M15-B4) --
// GenMove's power/accuracy/PP shape cannot represent Z-A's moves (see
// lib/moves.ts's ZaMove doc comment).
// U5 Part B: `dex` is threaded through to every move name cell so it can
// link to `/moves/${name}?game=&dex=` (the new per-move learners index) --
// never `form=` here (this catalog has no active form of its own), and
// never `&dex=` omitted (unlike gameQuery's default-dex elision, every
// preview route link in this project always carries an explicit `dex`).
// U6 item 6: `descriptions` is computed server-side by moves/page.tsx
// (moveDescriptionsForGame(game), resolved through src/lib/tooltip-text.ts
// into plain TooltipText values) and passed down as a lookup by move name --
// this client component never imports the server-only descriptions module.
export function MoveCatalog({ game, dex, descriptions, method = "all", allowedMoves }: { game: Game; dex: string; descriptions: Record<string, TooltipText>; method?: string; allowedMoves?: string[] }) {
  // Dispatch only -- no hooks in this wrapper itself (Rules of Hooks:
  // TurnBasedMoveCatalog/ZaMoveCatalog below are separate components,
  // each unconditionally calling its own hooks, so switching `game`
  // between a turn-based and a real-time game across a render never
  // changes any single component instance's hook call count).
  return game.moveSchema === "real-time" ? <ZaMoveCatalog game={game} dex={dex} descriptions={descriptions} method={method} allowedMoves={allowedMoves} /> : <TurnBasedMoveCatalog game={game} dex={dex} descriptions={descriptions} method={method} allowedMoves={allowedMoves} />;
}

function MoveNameLink({ href, name, description }: { href: string; name: string; description: TooltipText | undefined }) {
  const link = (
    <Link href={href} className="font-semibold text-ink hover:text-guide-shell">
      {name}
    </Link>
  );
  if (!description) return link;
  return (
    <Tooltip content={description} variant="icon" name={name}>
      {link}
    </Tooltip>
  );
}

function TurnBasedMoveCatalog({ game, dex, descriptions, method, allowedMoves }: { game: Game; dex: string; descriptions: Record<string, TooltipText>; method: string; allowedMoves?: string[] }) {
  const t = useTranslations();
  const tTypes = useTranslations("types");

  const moves: GenMove[] = useMemo(() => { const all = movesForGame(game); return allowedMoves ? all.filter((move) => allowedMoves.includes(move.name)) : all; }, [game, allowedMoves]);

  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [damageClass, setDamageClass] = useState("all");
  const [page, setPage] = useState(1);

  const presentTypes = useMemo(() => {
    const set = new Set<string>();
    for (const m of moves) set.add(m.type);
    return [...set].sort();
  }, [moves]);
  const typeOptions: TypeSelectOption[] = useMemo(
    () => [{ value: "all", label: t("dex.allTypes") }, ...presentTypes.map((ty) => ({ value: ty, label: tTypes.has(ty) ? tTypes(ty) : "???", type: ty }))],
    [presentTypes, t, tTypes]
  );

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
        <TypeSelect
          value={type}
          options={typeOptions}
          ariaLabel={t("dex.filterType")}
          className={`${fieldCls} flex items-center gap-2`}
          onChange={onType}
        />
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
                  <td className="py-2 pr-4">
                    <MoveNameLink href={`/moves/${m.name}?game=${game.id}&dex=${dex}&method=${method}`} name={prettify(m.name)} description={descriptions[m.name]} />
                  </td>
                  <td className="py-2 pr-4">
                    <TypeBadge type={m.type} />
                  </td>
                  <td className="py-2 pr-4"><CategoryBadge damageClass={m.damageClass} /></td>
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
          aria-label={t("movesPage.pagination")}
        >
          <button
            type="button"
            disabled={safePage === 1}
            onClick={() => setPage(safePage - 1)}
            className="min-h-11 rounded-full border border-line bg-surface px-4 py-1.5 text-sm text-ink transition-colors hover:border-line-strong disabled:opacity-40"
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
                  ? "min-h-11 rounded-full bg-brand px-3.5 py-1.5 text-sm font-semibold text-white"
                  : "min-h-11 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm text-ink transition-colors hover:border-line-strong"
              }
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            disabled={safePage === pages}
            onClick={() => setPage(safePage + 1)}
            className="min-h-11 rounded-full border border-line bg-surface px-4 py-1.5 text-sm text-ink transition-colors hover:border-line-strong disabled:opacity-40"
          >
            {t("dex.next")}
          </button>
        </nav>
      )}
    </section>
  );
}

// Legends: Z-A's own move catalog (M15-B4): Bulbapedia's "List of moves
// in Pokémon Legends: Z-A" columns (Power/Duration/Cooldown/Frames/
// Range, no accuracy, no PP -- decision Z1). Category filter uses Z-A's
// own capitalized literals ("Physical"/"Special"/"Status") rather than
// GenMove's lowercase damageClass, so its <option> values are compared
// case-sensitively against ZaMove.category directly (no shared state
// with the turn-based branch above -- entirely separate component/data
// source, not just a separate render branch of the same hooks, so the
// two never risk cross-contaminating each other's filter state).
function ZaMoveCatalog({ game, dex, descriptions, method, allowedMoves }: { game: Game; dex: string; descriptions: Record<string, TooltipText>; method: string; allowedMoves?: string[] }) {
  const t = useTranslations();
  const tTypes = useTranslations("types");
  const moves: ZaMove[] = useMemo(() => { const all = zaMovesForGame(game); return allowedMoves ? all.filter((move) => allowedMoves.includes(move.name)) : all; }, [game, allowedMoves]);

  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);

  const presentTypes = useMemo(() => {
    const set = new Set<string>();
    for (const m of moves) set.add(m.type);
    return [...set].sort();
  }, [moves]);
  const typeOptions: TypeSelectOption[] = useMemo(
    () => [{ value: "all", label: t("dex.allTypes") }, ...presentTypes.map((ty) => ({ value: ty, label: tTypes.has(ty) ? tTypes(ty) : "???", type: ty }))],
    [presentTypes, t, tTypes]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return moves.filter((m) => {
      if (type !== "all" && m.type !== type) return false;
      if (category !== "all" && m.category !== category) return false;
      if (!q) return true;
      const num = Number(q);
      if (Number.isInteger(num) && num > 0) {
        return m.id === num;
      }
      return m.displayName.toLowerCase().includes(q);
    });
  }, [moves, query, type, category]);

  const sorted = useMemo(() => [...filtered].sort((a, b) => a.id - b.id), [filtered]);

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
  function onCategory(next: string) {
    setCategory(next);
    setPage(1);
  }
  function clearFilters() {
    setQuery("");
    setType("all");
    setCategory("all");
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
        <TypeSelect
          value={type}
          options={typeOptions}
          ariaLabel={t("dex.filterType")}
          className={`${fieldCls} flex items-center gap-2`}
          onChange={onType}
        />
        <select
          value={category}
          onChange={(e) => onCategory(e.target.value)}
          className={fieldCls}
          aria-label={t("movesPage.filterClass")}
        >
          <option value="all">{t("movesPage.allClasses")}</option>
          <option value="Physical">{t("damageClass.physical")}</option>
          <option value="Special">{t("damageClass.special")}</option>
          <option value="Status">{t("damageClass.status")}</option>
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
                <th className="py-2 pr-4 text-right">{t("detail.duration")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.cooldown")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.windUp")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.exec")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.rangeMin")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.rangeMax")}</th>
                <th className="py-2 pr-4 text-right">{t("detail.rangeEff")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {slice.map((m) => (
                <tr key={m.id} className="text-ink">
                  <td className="py-2 pl-4 pr-4 font-mono tabular-nums text-ink-muted">{m.id}</td>
                  <td className="py-2 pr-4">
                    <MoveNameLink href={`/moves/${m.name}?game=${game.id}&dex=${dex}&method=${method}`} name={m.displayName} description={descriptions[m.name]} />
                  </td>
                  <td className="py-2 pr-4">
                    <TypeBadge type={m.type} />
                  </td>
                  <td className="py-2 pr-4"><CategoryBadge damageClass={m.category.toLowerCase() as "physical" | "special" | "status"} /></td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">
                    {m.power === null ? (
                      emDash
                    ) : (
                      <>
                        {m.power}
                        {m.multiHit ? <span className="text-ink-muted"> ×{m.multiHit}</span> : null}
                      </>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">{cell(m.duration)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">{cell(m.cooldown)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">{cell(m.frames.windUp)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">{cell(m.frames.exec)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">{cell(m.range.min)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">{cell(m.range.max)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums">{cell(m.range.effective)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-6 flex flex-wrap items-center justify-center gap-2" aria-label={t("movesPage.pagination")}>
          <button
            type="button"
            disabled={safePage === 1}
            onClick={() => setPage(safePage - 1)}
            className="min-h-11 rounded-full border border-line bg-surface px-4 py-1.5 text-sm text-ink transition-colors hover:border-line-strong disabled:opacity-40"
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
                  ? "min-h-11 rounded-full bg-brand px-3.5 py-1.5 text-sm font-semibold text-white"
                  : "min-h-11 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm text-ink transition-colors hover:border-line-strong"
              }
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            disabled={safePage === pages}
            onClick={() => setPage(safePage + 1)}
            className="min-h-11 rounded-full border border-line bg-surface px-4 py-1.5 text-sm text-ink transition-colors hover:border-line-strong disabled:opacity-40"
          >
            {t("dex.next")}
          </button>
        </nav>
      )}
    </section>
  );
}
