import { getTranslations } from "next-intl/server";
import { TypeBadge } from "@/components/TypeBadge";
import { tmsForGame } from "@/lib/tms";
import { moveForGen } from "@/lib/moves";
import type { Game } from "@/lib/games";

function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function TmList({ game }: { game: Game }) {
  const t = await getTranslations("tms");
  const tGames = await getTranslations("games");

  const entries = tmsForGame(game.id);

  return (
    <section id="tms" className="mt-8 scroll-mt-32 rounded-2xl border border-line bg-surface p-5 shadow-sm md:scroll-mt-20">
      <h2 className="text-lg font-semibold text-ink">{t("title")}</h2>
      <p className="mt-1 text-xs text-ink-faint">
        {t("note", { game: tGames(game.id) })}
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead>
            <tr className="bg-sunken text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <th className="py-2 pr-4 pl-4">{t("columns.machine")}</th>
              <th className="py-2 pr-4">{t("columns.move")}</th>
              <th className="py-2 pr-4">{t("columns.type")}</th>
              <th className="py-2 pr-4 text-right">{t("columns.power")}</th>
              <th className="py-2 pr-4 text-right">{t("columns.accuracy")}</th>
              <th className="py-2 pr-4 text-right">{t("columns.pp")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.map((entry) => {
              const data = moveForGen(entry.move, game.gen);
              const isHm = entry.kind === "hm";
              return (
                <tr
                  key={entry.machine}
                  className={`text-ink ${isHm ? "bg-sunken" : ""}`}
                >
                  <td className="py-2 pl-4 pr-4 font-mono uppercase tabular-nums text-ink-muted">
                    {entry.machine}
                  </td>
                  <td className="py-2 pr-4">{prettify(entry.move)}</td>
                  {data ? (
                    <>
                      <td className="py-2 pr-4">
                        <TypeBadge type={data.type} />
                      </td>
                      <td className="py-2 pr-4 text-right font-mono tabular-nums">
                        {data.power ?? <span className="text-ink-faint">—</span>}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono tabular-nums">
                        {data.accuracy != null ? (
                          `${data.accuracy}%`
                        ) : (
                          <span className="text-ink-faint">—</span>
                        )}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono tabular-nums">
                        {data.pp}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-2 pr-4 text-ink-faint">—</td>
                      <td className="py-2 pr-4 text-right text-ink-faint">—</td>
                      <td className="py-2 pr-4 text-right text-ink-faint">—</td>
                      <td className="py-2 pr-4 text-right text-ink-faint">—</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-ink-faint">{t("hmNote")}</p>
    </section>
  );
}
