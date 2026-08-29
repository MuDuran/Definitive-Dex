"use client";

import { useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { typesForGen, effectiveness, type TypeChartGen } from "@/lib/type-chart";
import { typeVar } from "@/lib/type-colors";
import type { Generation } from "@/lib/games";

// Cell rendering for a multiplier: 0 -> "immune" (dark chip), 0.5 -> muted
// half symbol, 2 -> emphasized brand chip, 1 -> a faint dot (neutral,
// explained by the legend below the table instead of repeating text in
// every cell).
function cellCls(multiplier: number): string {
  if (multiplier === 0) return "bg-bezel text-surface-solid font-semibold";
  if (multiplier === 0.5) return "bg-sunken text-ink-muted";
  if (multiplier === 2) return "bg-brand-soft text-brand-dark font-semibold";
  return "text-ink-faint";
}

function cellLabel(multiplier: number): string {
  if (multiplier === 0) return "0";
  if (multiplier === 0.5) return "½";
  if (multiplier === 2) return "2";
  return "·";
}

// Full multiplier text for tooltips -- unlike cellLabel (which uses a
// faint dot for neutral so the grid doesn't shout "1" at every cell),
// the tooltip always spells out the real multiplier.
function multiplierText(multiplier: number): string {
  if (multiplier === 0) return "0×";
  if (multiplier === 0.5) return "½×";
  if (multiplier === 2) return "2×";
  return "1×";
}

interface Hover {
  row: number;
  col: number;
}

// Client component (data is static imports, so this is free -- same
// reasoning as DexGrid/MoveCatalog): a full attacker x defender
// type-effectiveness table for a generation, backed by the committed
// per-gen chart (lib/type-chart.ts). Rows attack, columns defend. Header
// cells are compact solid chips (the type's --t colour) with a 3-letter
// abbreviation of the localized name, since 17 columns is too wide for
// full TypeBadge pills; the full name is still available via the title
// attribute.
//
// Hovering a cell highlights its row and column (a reading aid for a
// dense 17x17 grid) and every cell keeps a title tooltip spelling out
// "{Attacker} -> {Defender}: {multiplier}" -- the same information the
// cell displays, so keyboard/touch users who can't hover lose nothing.
export function TypeChart({ gen }: { gen: Generation }) {
  const t = useTranslations("typeChart");
  const tTypes = useTranslations("types");
  const [hover, setHover] = useState<Hover | null>(null);

  const chartGen = gen as TypeChartGen;
  const types = typesForGen(chartGen);

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <p className="mb-3 text-sm text-ink-muted">{t("axisHint")}</p>

      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-max border-collapse text-center text-xs">
          <thead>
            <tr className="bg-sunken text-ink-muted">
              <th
                className="sticky left-0 z-10 w-12 bg-surface-solid py-1 pl-2 pr-2 text-left text-xs font-semibold uppercase tracking-wide"
                title={`${t("attacker")} / ${t("defender")}`}
              >
                <span className="block whitespace-nowrap leading-tight" title={t("attacker")}>
                  {t("attackerShort")} ↓
                </span>
                <span className="block whitespace-nowrap leading-tight" title={t("defender")}>
                  {t("defenderShort")} →
                </span>
              </th>
              {types.map((defType, colIdx) => {
                const label = tTypes(defType);
                const isHoverCol = hover?.col === colIdx;
                return (
                  <th key={defType} scope="col" className="p-1" title={label}>
                    <span
                      className={`mx-auto flex h-7 w-9 items-center justify-center rounded font-semibold uppercase text-white transition-shadow ${
                        isHoverCol ? "ring-2 ring-inset ring-accent" : ""
                      }`}
                      style={{ background: typeVar(defType) } as CSSProperties}
                    >
                      {label.slice(0, 3).toUpperCase()}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {types.map((atkType, rowIdx) => {
              const isHoverRow = hover?.row === rowIdx;
              return (
                <tr key={atkType}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 w-12 bg-surface-solid py-1 pl-2 pr-2 text-left font-normal"
                    title={tTypes(atkType)}
                  >
                    <span
                      className={`inline-flex h-6 w-9 items-center justify-center rounded font-semibold uppercase text-white transition-shadow ${
                        isHoverRow ? "ring-2 ring-inset ring-accent" : ""
                      }`}
                      style={{ background: typeVar(atkType) } as CSSProperties}
                    >
                      {tTypes(atkType).slice(0, 3).toUpperCase()}
                    </span>
                  </th>
                  {types.map((defType, colIdx) => {
                    const mult = effectiveness(atkType, defType, chartGen);
                    const isHoverCol = hover?.col === colIdx;
                    const isHoverCell = isHoverRow && isHoverCol;
                    const highlightCls = isHoverCell
                      ? "ring-2 ring-inset ring-accent"
                      : isHoverRow || isHoverCol
                        ? "ring-1 ring-inset ring-line-strong"
                        : "";
                    return (
                      <td
                        key={defType}
                        className={`p-1 transition-shadow ${cellCls(mult)} ${highlightCls}`}
                        title={`${tTypes(atkType)} → ${tTypes(defType)}: ${multiplierText(mult)}`}
                        onMouseEnter={() => setHover({ row: rowIdx, col: colIdx })}
                        onMouseLeave={() => setHover(null)}
                      >
                        <span className="inline-flex h-6 w-9 items-center justify-center rounded">
                          {cellLabel(mult)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-xs text-ink-muted">
        <span>
          <span className="mr-1.5 inline-block rounded bg-brand-soft px-1.5 py-0.5 font-semibold text-brand-dark">
            2
          </span>
          {t("legend.superEffective")}
        </span>
        <span>
          <span className="mr-1.5 inline-block rounded bg-sunken px-1.5 py-0.5 font-semibold text-ink-muted">
            ½
          </span>
          {t("legend.notVeryEffective")}
        </span>
        <span>
          <span className="mr-1.5 inline-block rounded bg-bezel px-1.5 py-0.5 font-semibold text-surface-solid">
            0
          </span>
          {t("legend.noEffect")}
        </span>
        <span>
          <span className="mr-1.5 inline-block px-1.5 py-0.5 text-ink-faint">·</span>
          {t("legend.neutral")}
        </span>
      </div>

      {gen === 1 ? (
        <div className="mt-4 rounded-xl border border-line bg-accent-soft p-4 text-sm text-ink-muted">
          {t("gen1Quirks")}
        </div>
      ) : (
        <p className="mt-4 text-xs text-ink-faint">{t("sharedNote")}</p>
      )}
    </section>
  );
}
