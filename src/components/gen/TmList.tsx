import { getTranslations } from "next-intl/server";
import { TypeBadge } from "@/components/TypeBadge";
import { tmsForGame, type TmEntry } from "@/lib/tms";
import { moveForGen, zaMoveForGame } from "@/lib/moves";
import type { Game } from "@/lib/games";

const emDash = <span className="text-ink-faint">—</span>;

function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Group order: TM, then TR (no seeded data has "tr" yet -- Gen I-III
// predates it -- but the widened TmEntry.kind type must render sanely
// once a later gen's data introduces it), then HM.
const KIND_ORDER: Record<TmEntry["kind"], number> = { tm: 0, tr: 1, hm: 2 };

export async function TmList({ game }: { game: Game }) {
  // Legends: Arceus (M14-e, PLA_CAPS): no TMs, HMs or TRs exist at all --
  // there is no machine mechanic in this game (Bulbapedia's "Pokémon
  // Legends: Arceus" Trivia "To not feature" list includes TMs; HMs were
  // already removed generation-wide starting Gen VII; TRs are a Sword/
  // Shield-only mechanic). Rendering an empty table (or a "0 TMs" note)
  // would be a section with nothing useful to show and no way to reach
  // it besides scrolling past it, since GenNav also drops the TMs anchor
  // link entirely for these games (see GenNav.tsx) -- so this renders
  // nothing rather than adding a note nobody is navigated to.
  if (!game.capabilities.hasTms) return null;

  if (game.moveSchema === "real-time") {
    return <ZaTmList game={game} />;
  }

  const t = await getTranslations("tms");
  const tGames = await getTranslations("games");

  const entries = tmsForGame(game.id)
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => KIND_ORDER[a.entry.kind] - KIND_ORDER[b.entry.kind] || a.index - b.index)
    .map(({ entry }) => entry);

  const hasHms = game.capabilities.hasHms;
  const hasTrs = game.capabilities.hasTrs;
  const title = hasHms ? t("title") : hasTrs ? t("titleTmsTrs") : t("titleTmsOnly");
  const note = hasHms
    ? t("note", { game: tGames(game.id) })
    : hasTrs
      ? t("noteTmsTrs", { game: tGames(game.id) })
      : t("noteTmsOnly", { game: tGames(game.id) });

  return (
    <section id="tms" className="mt-8 scroll-mt-32 rounded-2xl border border-line bg-surface p-5 shadow-sm md:scroll-mt-20">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-xs text-ink-faint">
        {note}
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

      {hasHms && <p className="mt-3 text-xs text-ink-faint">{t("hmNote")}</p>}
    </section>
  );
}

// Legends: Z-A's own 160-TM table (M15-B4): no HM/TR rows (Z-A has
// neither -- ZA_CAPS), Power/Cooldown/Wind-up columns instead of Power/
// Accuracy/PP (Z-A's TM data comes from the same move dataset as
// MoveCatalog/MoveTable, not GenMove), and a "Mega Dimension" marker on
// tm108-tm160 (TmEntry.dlc === "mega-dimension" -- see tms.ts).
async function ZaTmList({ game }: { game: Game }) {
  const t = await getTranslations("tms");
  const tGames = await getTranslations("games");

  const entries = tmsForGame(game.id).sort((a, b) => a.number - b.number);

  return (
    <section id="tms" className="mt-8 scroll-mt-32 rounded-2xl border border-line bg-surface p-5 shadow-sm md:scroll-mt-20">
      <h2 className="text-lg font-semibold text-ink">{t("titleTmsOnly")}</h2>
      <p className="mt-1 text-xs text-ink-faint">{t("noteTmsOnly", { game: tGames(game.id) })}</p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead>
            <tr className="bg-sunken text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <th className="py-2 pr-4 pl-4">{t("columns.machine")}</th>
              <th className="py-2 pr-4">{t("columns.move")}</th>
              <th className="py-2 pr-4">{t("columns.type")}</th>
              <th className="py-2 pr-4 text-right">{t("columns.power")}</th>
              <th className="py-2 pr-4 text-right">{t("columns.cooldown")}</th>
              <th className="py-2 pr-4 text-right">{t("columns.windUp")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.map((entry) => {
              const data = zaMoveForGame(entry.move, game);
              const isDlc = entry.dlc === "mega-dimension";
              return (
                <tr key={entry.machine} className={`text-ink ${isDlc ? "bg-sunken" : ""}`}>
                  <td className="py-2 pl-4 pr-4 font-mono uppercase tabular-nums text-ink-muted">
                    {entry.machine}
                    {isDlc && (
                      <span className="ml-2 inline-block rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-brand">
                        {t("dlcMegaDimension")}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4">{data ? data.displayName : prettify(entry.move)}</td>
                  {data ? (
                    <>
                      <td className="py-2 pr-4">
                        <TypeBadge type={data.type} />
                      </td>
                      <td className="py-2 pr-4 text-right font-mono tabular-nums">
                        {data.power === null ? (
                          emDash
                        ) : (
                          <>
                            {data.power}
                            {data.multiHit ? <span className="text-ink-muted"> ×{data.multiHit}</span> : null}
                          </>
                        )}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono tabular-nums">
                        {data.cooldown ?? emDash}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono tabular-nums">
                        {data.frames.windUp ?? emDash}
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
    </section>
  );
}
