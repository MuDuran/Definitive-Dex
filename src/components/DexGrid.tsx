"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { PokemonCard } from "./PokemonCard";
import { DEX_DATA, type DexEntry, type PokedexId } from "@/lib/dex";
import { pokemonTypesForGen } from "@/lib/history";
import type { Game } from "@/lib/games";

// M16-C review fix 9 (bundle size): form resolution (primary form,
// form-aware types, sprite, label) is now computed SERVER-SIDE by the
// page component (gen/[genId]/page.tsx, via src/lib/forms.ts) and
// handed to this "use client" component as a plain per-species lookup
// -- DexGrid itself no longer imports forms.ts, so its ~575 KB of
// committed data (registry/dex-forms/mega-availability/gen6-9/citation
// prose) no longer ships to the browser just to render a grid. A
// species missing from the map (shouldn't happen -- the page builds one
// entry per DEX_DATA row) falls back to "base" + species-level types,
// matching this component's pre-M16-C behavior exactly.
export interface DexGridFormInfo {
  formSlug: string;
  types: string[];
  label: string;
  sprite: string | null;
}

// M17-C: species-level exclusivity STATUS only (never the full
// Exclusivity object, and never src/lib/exclusives.ts itself -- same
// bundle-size rule as DexGridFormInfo above: this "use client" component
// must not import the ~data-heavy resolver just to render a chip). The
// page component (gen/[genId]/page.tsx) resolves this server-side via
// exclusivityForGame and hands down a plain lookup.
export type ExclusivityStatus = "exclusive" | "trade-only";
export type AvailabilityFilter = "all" | "native" | "exclusive" | "trade-only";

function effectiveTypes(e: DexEntry, gen: number, formInfo: Record<number, DexGridFormInfo>): string[] {
  return formInfo[e.id]?.types ?? pokemonTypesForGen(e.id, gen, e.types);
}

const PAGE_SIZE = 24;

const fieldCls =
  "rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-faint";

// Full regional dex: search (name or number), type filter and pagination
// over the locally seeded data (instant, no API calls). Types are resolved
// for the selected game's generation (Gen 1-3 differences, see lib/history).
// `game` is forwarded to each card so it can resolve the game-accurate
// sprite (lib/sprites.ts); `gen`/`pokedex` mirror game.gen/game.pokedexes[0]
// and drive the filtering logic below.
export function DexGrid({
  gen,
  pokedex,
  game,
  formInfo,
  exclusivity
}: {
  gen: number;
  pokedex: PokedexId;
  game: Game;
  formInfo: Record<number, DexGridFormInfo>;
  exclusivity: Record<number, ExclusivityStatus>;
}) {
  const t = useTranslations();
  const entries: DexEntry[] = DEX_DATA[pokedex];

  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  const [page, setPage] = useState(1);

  // M17-C: whether this game/dex has ANY version-exclusive data at all --
  // Legends: Arceus / Legends: Z-A belong to no exclusives family, so
  // exclusivityForGame returns null for every species and the page's
  // exclusivity map arrives empty. Rather than have this "use client"
  // component special-case those two game ids itself (duplicating
  // knowledge that belongs to src/lib/exclusives.ts), the filter simply
  // hides itself when there is nothing for it to filter.
  const hasExclusivityData = Object.keys(exclusivity).length > 0;

  const presentTypes = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      for (const ty of effectiveTypes(e, gen, formInfo)) set.add(ty);
    }
    return [...set].sort();
  }, [entries, gen, formInfo]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (type !== "all" && !effectiveTypes(e, gen, formInfo).includes(type)) return false;
      if (availability !== "all") {
        const status = exclusivity[e.id];
        // "Obtainable here" (native) means anything that ISN'T
        // trade-only -- an ordinary species (no status at all) or one
        // that's exclusive TO this game are both obtainable here.
        if (availability === "native" && status === "trade-only") return false;
        if (availability === "exclusive" && status !== "exclusive") return false;
        if (availability === "trade-only" && status !== "trade-only") return false;
      }
      if (!q) return true;
      // A purely numeric query matches this dex's entry number or the
      // national id.
      const num = Number(q);
      if (Number.isInteger(num) && num > 0) {
        return e.entryNumber === num || e.id === num;
      }
      return e.name.replace(/-/g, " ").includes(q);
    });
  }, [entries, query, type, gen, formInfo, availability, exclusivity]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const slice = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  function onQuery(next: string) {
    setQuery(next);
    setPage(1);
  }

  function onType(next: string) {
    setType(next);
    setPage(1);
  }

  function onAvailability(next: AvailabilityFilter) {
    setAvailability(next);
    setPage(1);
  }

  function clearFilters() {
    setQuery("");
    setType("all");
    setAvailability("all");
    setPage(1);
  }

  return (
    <section id="dex" className="mt-10 scroll-mt-32 md:scroll-mt-20">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">{t("nav.dex")}</h2>
          <span className="rounded-full bg-sunken px-3 py-1 text-xs text-ink-muted">
            {t("dex.speciesCount", { count: entries.length })}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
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
                {t(`types.${ty}`)}
              </option>
            ))}
          </select>
          {hasExclusivityData && (
            <select
              value={availability}
              onChange={(e) => onAvailability(e.target.value as AvailabilityFilter)}
              className={fieldCls}
              aria-label={t("dex.availabilityFilter")}
            >
              <option value="all">{t("dex.availabilityAll")}</option>
              <option value="native">{t("dex.availabilityNative")}</option>
              <option value="exclusive">{t("dex.availabilityExclusive")}</option>
              <option value="trade-only">{t("dex.availabilityTradeOnly")}</option>
            </select>
          )}
          <span className="ml-auto text-xs text-ink-muted">
            {t("dex.results", {
              shown: filtered.length,
              total: entries.length
            })}
          </span>
        </div>
      </div>

      {slice.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong bg-surface py-16 text-center">
          <p className="text-ink-muted">{t("dex.noResults")}</p>
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
          >
            {t("dex.clearFilters")}
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {slice.map((e) => (
            <PokemonCard
              key={e.id}
              entry={e}
              game={game}
              types={effectiveTypes(e, gen, formInfo)}
              formSlug={formInfo[e.id]?.formSlug ?? "base"}
              sprite={formInfo[e.id]?.sprite ?? null}
              label={formInfo[e.id]?.label}
              exclusivity={exclusivity[e.id]}
            />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav
          className="mt-8 flex flex-wrap items-center justify-center gap-2"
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
