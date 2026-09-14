import { getTranslations } from "next-intl/server";
import { TypeBadge } from "@/components/TypeBadge";
import type { BattleFormEntry, BattleOnlyFormEntry } from "@/lib/forms";
import { formLabel } from "@/lib/forms";
import type { GameId } from "@/lib/games";

// M16-C: Mega Evolution/Primal Reversion + Gigantamax section, resolved
// per-game by src/lib/forms.ts's battleFormsForGame. Battle forms never
// change a species' dex-grid card or dex count (per the brief) -- this
// section only ever renders on the detail page, below the base stat
// block. Each Mega/Primal entry uses a plain <details>/<summary> toggle
// (no client JS needed) to reveal its own types/stats; Gigantamax never
// changes types/stats/abilities (Bulbapedia), so it's a flat badge list.
//
// M16-C review fix 6: stat rows used to render the raw `ModernStats`
// object key ("hp"/"atk"/...) unconditionally in EN and PT alike --
// fixed to use the SAME `detail.*` i18n keys StatBlock.tsx reads, and
// abilities now carry the `detail.hiddenAbility` badge AbilityList.tsx
// already renders elsewhere (previously dropped here). Renamed from
// `prettifyStat` (the review's own naming nit -- this only ever
// prettifies ABILITY names, never a stat).
function prettifyAbilityName(name: string): string {
  return name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// M16b-C review round 2 (F1): generalised from the old `mega.dlc &&
// t("megaDimensionBadge")` literal (which rendered the SAME "Mega
// Dimension" text for any dlc value, wrong for Urshifu/Calyrex/Ogerpon/
// Terapagos's the-isle-of-armor/the-crown-tundra/the-teal-mask/the-
// indigo-disk tags once dlcTagForForm started returning them too) --
// `forms.dlcBadge.<id>` covers all 5 real dlc ids; falls back to the
// raw id (never crashes) for one this data set hasn't shipped yet.
function dlcBadgeLabel(dlc: string, t: Awaited<ReturnType<typeof getTranslations>>): string {
  return t.has(`dlcBadge.${dlc}`) ? t(`dlcBadge.${dlc}` as never) : dlc;
}

const MAX_STAT = 255;
const STAT_ORDER = ["hp", "atk", "def", "spa", "spd", "spe"] as const;
const STAT_KEY: Record<(typeof STAT_ORDER)[number], string> = {
  hp: "hp",
  atk: "attack",
  def: "defense",
  spa: "specialAttack",
  spd: "specialDefense",
  spe: "speed"
};

export async function BattleFormsSection({
  megas,
  gigantamax,
  battleOnly,
  gameId,
  hasAbilities,
  locale
}: {
  megas: BattleFormEntry[];
  gigantamax: BattleFormEntry[];
  /** M16b-C: Castform/Cherrim/Aegislash/Zygarde-Complete/Wishiwashi/
   * Minior/Mimikyu/Necrozma-Ultra/Cramorant/Eiscue/Morpeko/Zacian-
   * Zamazenta-Crowned/Palafin-Hero/Terapagos -- every registry row with
   * `battleOnly: true` that ISN'T a Mega/Primal/Gigantamax, resolved by
   * src/lib/forms/battle.ts's battleOnlyFormsForGame. */
  battleOnly: BattleOnlyFormEntry[];
  gameId: GameId;
  /** M16b-C fix: game.capabilities.hasAbilities (src/lib/games.ts's
   * gameHasAbilities) -- false for BOTH legends-za (Bulbapedia: no
   * Abilities at all) AND legends-arceus (same mechanic removal, per
   * overrides/legends-arceus.json's own cherrim-sunshine source quote:
   * "the game not featuring Abilities"). The old `gameId === "legends-
   * za"` literal check only the Mega/Primal section used never hit this
   * for Legends: Arceus (which has no Mega Evolution at all) -- but the
   * new battle-only section's Cherrim Sunshine (a real Legends: Arceus
   * form) does, so both sections now gate on this instead. */
  hasAbilities: boolean;
  locale: "en" | "pt";
}) {
  if (megas.length === 0 && gigantamax.length === 0 && battleOnly.length === 0) return null;
  const t = await getTranslations("forms");
  const tDetail = await getTranslations("detail");
  const tGames = await getTranslations("games");

  return (
    <section className="mt-8 space-y-6">
      {megas.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{t("megaEvolutionTitle")}</h2>
          <div className="mt-4 space-y-3">
            {megas.map((mega) => (
              <details key={mega.slug} className="rounded-xl border border-line bg-sunken p-3">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                  {mega.displayName ?? mega.slug}
                  {mega.dlc && (
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-brand">
                      {dlcBadgeLabel(mega.dlc, t)}
                    </span>
                  )}
                  {mega.mysteryGift && (
                    <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-muted">
                      {t("mysteryGiftBadge")}
                    </span>
                  )}
                </summary>
                <div className="mt-3 space-y-2 text-sm text-ink-muted">
                  {mega.stone ? (
                    <p>{t("stoneLabel", { stone: mega.stone })}</p>
                  ) : (
                    <p>{t("dragonAscentNote")}</p>
                  )}
                  {mega.data && (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {mega.data.types.map((type) => (
                          <TypeBadge key={type} type={type} variant="solid" />
                        ))}
                      </div>
                      <div className="space-y-1.5">
                        {STAT_ORDER.map((statKey) => {
                          const value = mega.data!.stats[statKey];
                          return (
                            <div key={statKey} className="flex items-center gap-3">
                              <span className="w-28 shrink-0 text-xs text-ink-faint">{tDetail(STAT_KEY[statKey])}</span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                                <div
                                  className="h-full rounded-full bg-brand"
                                  style={{ width: `${(value / MAX_STAT) * 100}%` }}
                                />
                              </div>
                              <span className="w-8 shrink-0 text-right font-mono text-xs text-ink">{value}</span>
                            </div>
                          );
                        })}
                      </div>
                      {!hasAbilities ? (
                        <p className="text-xs">{gameId === "legends-za" ? tDetail("zaNoAbilities") : t("noAbilitiesInGame")}</p>
                      ) : (
                        mega.data.abilities &&
                        mega.data.abilities.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {mega.data.abilities.map((a) => (
                              <span
                                key={a.name}
                                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-ink"
                              >
                                {prettifyAbilityName(a.name)}
                                {a.isHidden && (
                                  <span className="rounded-full bg-sunken px-1.5 py-0.5 text-[9px] font-semibold uppercase text-ink-muted">
                                    {tDetail("hiddenAbility")}
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )
                      )}
                    </>
                  )}
                </div>
              </details>
            ))}
          </div>
        </div>
      )}

      {gigantamax.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{t("gigantamaxTitle")}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {gigantamax.map((g) => (
              <span
                key={g.slug}
                className="rounded-full border border-line bg-sunken px-3 py-1 text-sm text-ink"
              >
                {g.displayName ?? g.slug}
              </span>
            ))}
          </div>
        </div>
      )}

      {battleOnly.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{t("battleOnlyFormsTitle")}</h2>
          <div className="mt-4 space-y-3">
            {battleOnly.map((form) => (
              <details key={form.slug} className="rounded-xl border border-line bg-sunken p-3">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                  {formLabel(form.slug, locale, gameId)}
                  {form.dlc && (
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-brand">
                      {dlcBadgeLabel(form.dlc, t)}
                    </span>
                  )}
                </summary>
                <div className="mt-3 space-y-2 text-sm text-ink-muted">
                  {form.dataIdentical ? (
                    <p>{t("sameStatsAsBase")}</p>
                  ) : form.dataIdenticalExcept &&
                    form.dataIdenticalExcept.length > 0 &&
                    !form.dataIdenticalExcept.includes(gameId) ? (
                    // Identical-except note ONLY when the CURRENT game is
                    // not itself one of the exceptions -- when it is (e.g.
                    // cherrim-sunshine under legends-arceus), `form.data`
                    // already carries the real, per-game-overridden stat
                    // block (see formData's legends-arceus branch,
                    // src/lib/forms/battle.ts) and should render normally
                    // below, not be replaced by a note about itself.
                    <p>
                      {t("dataIdenticalExceptNote", {
                        games: form.dataIdenticalExcept.map((g) => (tGames.has(g) ? tGames(g) : g)).join(", ")
                      })}
                    </p>
                  ) : (
                    form.data && (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {form.data.types.map((type) => (
                            <TypeBadge key={type} type={type} variant="solid" />
                          ))}
                        </div>
                        <div className="space-y-1.5">
                          {STAT_ORDER.map((statKey) => {
                            const value = form.data!.stats[statKey];
                            return (
                              <div key={statKey} className="flex items-center gap-3">
                                <span className="w-28 shrink-0 text-xs text-ink-faint">{tDetail(STAT_KEY[statKey])}</span>
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                                  <div
                                    className="h-full rounded-full bg-brand"
                                    style={{ width: `${(value / MAX_STAT) * 100}%` }}
                                  />
                                </div>
                                <span className="w-8 shrink-0 text-right font-mono text-xs text-ink">{value}</span>
                              </div>
                            );
                          })}
                        </div>
                        {!hasAbilities ? (
                          <p className="text-xs">{gameId === "legends-za" ? tDetail("zaNoAbilities") : t("noAbilitiesInGame")}</p>
                        ) : (
                          form.data.abilities &&
                          form.data.abilities.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {form.data.abilities.map((a) => (
                                <span
                                  key={a.name}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-ink"
                                >
                                  {prettifyAbilityName(a.name)}
                                  {a.isHidden && (
                                    <span className="rounded-full bg-sunken px-1.5 py-0.5 text-[9px] font-semibold uppercase text-ink-muted">
                                      {tDetail("hiddenAbility")}
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          )
                        )}
                      </>
                    )
                  )}
                  {form.cosmeticVariants && form.cosmeticVariants.length > 0 && (
                    <p className="text-xs">{t("cosmeticVariantsNote", { count: form.cosmeticVariants.length })}</p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
