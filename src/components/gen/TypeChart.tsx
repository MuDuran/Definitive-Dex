import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";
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

// Server component: a full attacker x defender type-effectiveness table
// for a generation, backed by the committed per-gen chart (lib/type-chart.ts).
// Rows attack, columns defend. Header cells are compact solid chips (the
// type's --t colour) with a 3-letter abbreviation of the localized name,
// since 17 columns is too wide for full TypeBadge pills; the full name is
// still available via the title attribute.
export async function TypeChart({ gen }: { gen: Generation }) {
  const t = await getTranslations("typeChart");
  const tTypes = await getTranslations("types");

  const chartGen = gen as TypeChartGen;
  const types = typesForGen(chartGen);

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-max border-collapse text-center text-xs">
          <thead>
            <tr className="bg-sunken text-ink-muted">
              <th
                className="sticky left-0 z-10 w-12 bg-surface-solid py-2 pl-2 pr-2 text-left text-xs font-semibold uppercase tracking-wide"
                title={`${t("attacker")} / ${t("defender")}`}
              >
                {t("attacker").slice(0, 3)}/{t("defender").slice(0, 3)}
              </th>
              {types.map((defType) => {
                const label = tTypes(defType);
                return (
                  <th key={defType} className="p-1" title={label}>
                    <span
                      className="mx-auto flex h-7 w-9 items-center justify-center rounded font-semibold uppercase text-white"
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
            {types.map((atkType) => (
              <tr key={atkType}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 w-12 bg-surface-solid py-1 pl-2 pr-2 text-left font-normal"
                  title={tTypes(atkType)}
                >
                  <span
                    className="inline-flex h-6 w-9 items-center justify-center rounded font-semibold uppercase text-white"
                    style={{ background: typeVar(atkType) } as CSSProperties}
                  >
                    {tTypes(atkType).slice(0, 3).toUpperCase()}
                  </span>
                </th>
                {types.map((defType) => {
                  const mult = effectiveness(atkType, defType, chartGen);
                  return (
                    <td key={defType} className={`p-1 ${cellCls(mult)}`}>
                      <span className="inline-flex h-6 w-9 items-center justify-center rounded">
                        {cellLabel(mult)}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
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
