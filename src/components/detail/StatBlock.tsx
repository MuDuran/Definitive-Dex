import { getTranslations } from "next-intl/server";
import type { Gen1Stats, ModernStats } from "@/lib/gen-data";

// Base stats for the resolved generation. Purely static per-gen data
// (see lib/gen-data.ts), so this renders server-side — no API call needed.
// Gen 1 has 5 stats (HP/Atk/Def/Special/Speed); Gen 2-3 split Special
// into Sp. Attack / Sp. Defense, for 6 rows.
const MAX_STAT = 255;

interface StatRow {
  label: string;
  value: number;
}

export async function StatBlock({
  stats,
  gen
}: {
  stats: Gen1Stats | ModernStats;
  gen: number;
}) {
  const t = await getTranslations("detail");

  const rows: StatRow[] =
    "spc" in stats
      ? [
          { label: t("hp"), value: stats.hp },
          { label: t("attack"), value: stats.atk },
          { label: t("defense"), value: stats.def },
          { label: t("special"), value: stats.spc },
          { label: t("speed"), value: stats.spe }
        ]
      : [
          { label: t("hp"), value: stats.hp },
          { label: t("attack"), value: stats.atk },
          { label: t("defense"), value: stats.def },
          { label: t("specialAttack"), value: stats.spa },
          { label: t("specialDefense"), value: stats.spd },
          { label: t("speed"), value: stats.spe }
        ];

  return (
    <section className="mt-8 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
      <h2 className="text-lg font-semibold text-white">{t("statsTitle")}</h2>

      <div className="mt-4 space-y-2.5">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center gap-3">
            <span className="w-28 shrink-0 text-sm text-zinc-400">
              {row.label}
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-red-600"
                style={{ width: `${(row.value / MAX_STAT) * 100}%` }}
              />
            </div>
            <span className="w-10 shrink-0 text-right font-mono text-sm text-zinc-100">
              {row.value}
            </span>
          </div>
        ))}
      </div>

      <p className="mt-4 text-xs text-zinc-500">
        {t("statsGenNote", { gen })}
      </p>
    </section>
  );
}
