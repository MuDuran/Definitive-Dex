"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "@/components/TypeBadge";
import { CategoryBadge } from "@/components/CategoryBadge";
import { Tooltip, type TooltipText } from "@/components/Tooltip";
import { usePokemon } from "@/lib/pokeapi/hooks";
import { moveForGame, zaMoveForGame, type GenMove } from "@/lib/moves";
import { machineForMove, tmsForGame, type TmEntry } from "@/lib/tms";
// M16-C review round 2 (fix E): imports ONLY the two submodules it
// needs -- never "@/lib/forms" itself, which would also pull in
// form-evolutions.json (src/lib/forms/evolutions.ts) and
// mega-availability.json/gigantamax.json/gen6-9.json (src/lib/forms/
// battle.ts) that this component reads no field of. See
// src/lib/forms.ts's own header comment for the full split.
import { formLearnsetVariety } from "@/lib/forms/registry";
import { zaFormLearnset } from "@/lib/forms/learnsets";
import { zaLearnsetForSpecies } from "@/lib/learnsets";
import type { Game } from "@/lib/games";
import { Skeleton, ErrorRetry } from "./QueryState";

const emDash = <span className="text-ink-faint">—</span>;

function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// U6 item 5/6: keeps the existing move-name <Link> exactly as-is and adds
// an adjacent ⓘ toggle button next to it when a description is available
// for this move -- see Tooltip.tsx's own "icon" variant comment for why
// (touch users can't hover a link).
function MoveNameCell({ href, name, description }: { href: string; name: string; description: TooltipText | undefined }) {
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

const LEARN_METHOD_ORDER = ["level-up", "machine", "tutor", "egg"] as const;

// Same TM/TR/HM group order as TmList: TM, then TR, then HM.
const MACHINE_KIND_ORDER: Record<TmEntry["kind"], number> = { tm: 0, tr: 1, hm: 2 };

interface MoveEntry {
  name: string;
  level: number;
  data: GenMove | null;
}

function buildGroups(
  moves: {
    move: { name: string };
    version_group_details: {
      level_learned_at: number;
      move_learn_method: { name: string };
      version_group: { name: string };
    }[];
  }[],
  game: Game
): Map<string, MoveEntry[]> {
  const groups = new Map<string, MoveEntry[]>();

  for (const move of moves) {
    for (const detail of move.version_group_details) {
      if (detail.version_group.name !== game.versionGroupName) continue;
      const method = detail.move_learn_method.name;
      if (!LEARN_METHOD_ORDER.includes(method as (typeof LEARN_METHOD_ORDER)[number])) continue;
      const data = moveForGame(move.move.name, game);
      // PokeAPI's move list can include moves that are not usable in the
      // selected game (for example removed Gen VIII moves). Do not render a
      // misleading row with blank historical data for those entries.
      if (!data) continue;
      if (!groups.has(method)) groups.set(method, []);
      groups.get(method)!.push({
        name: move.move.name,
        level: detail.level_learned_at,
        data
      });
    }
  }

  return groups;
}

// U5 Part B: `dex` (the currently selected regional dex, a plain string --
// same relaxed typing MachineCatalog's own `dex` prop already uses) is
// threaded through to every move-name cell so it can link to
// `/moves/${name}?game=&dex=` (the new per-move learners index).
// U6 item 6: `descriptions` is computed server-side by pokemon/[id]/page.tsx
// (moveDescriptionsForGame(game), resolved through
// src/lib/tooltip-text.ts into plain TooltipText values) and passed down
// as a lookup by move name. Optional (defaults to {}, i.e. no tooltips) so
// the orphaned PokemonDetail.tsx (FlavorText.tsx's own comment already
// flags it as dead code, unrouted, never rendered) doesn't need updating
// just to keep compiling.
export function MoveTable({ nationalId, game, activeFormSlug, dex, descriptions = {} }: { nationalId: number; game: Game; activeFormSlug: string; dex: string; descriptions?: Record<string, TooltipText> }) {
  // Dispatch only -- no hooks in this wrapper (Rules of Hooks): the two
  // branches are separate components, each unconditionally calling its
  // own hooks (ZaMoveTable calls none of the PokeAPI query hooks at all
  // -- see its own comment for why no usePokemon call is needed for
  // Z-A).
  return game.moveSchema === "real-time" ? (
    <ZaMoveTable nationalId={nationalId} game={game} activeFormSlug={activeFormSlug} dex={dex} descriptions={descriptions} />
  ) : (
    <TurnBasedMoveTable nationalId={nationalId} game={game} activeFormSlug={activeFormSlug} dex={dex} descriptions={descriptions} />
  );
}

function TurnBasedMoveTable({ nationalId, game, activeFormSlug, dex, descriptions }: { nationalId: number; game: Game; activeFormSlug: string; dex: string; descriptions: Record<string, TooltipText> }) {
  const t = useTranslations("detail");
  const tGames = useTranslations("games");
  const tMethods = useTranslations("learnMethods");
  const tCaveats = useTranslations("caveats");

  // M16-C (item 4): for a non-base active form, query PokeAPI by the
  // form's OWN variety slug (src/lib/forms.ts's formLearnsetVariety --
  // every modeled form's registry `slug` IS its PokeAPI variety name).
  // This folds the old, legends-arceus-only learnsetVarietyForGame
  // mechanism entirely: under legends-arceus, the arriving Hisui dex's
  // PRIMARY form for a Hisuian-form species (e.g. "growlithe-hisui") is
  // now the active form by default, so this single, general form-driven
  // lookup already produces the exact same variety redirect the old
  // per-game/per-species table did -- for every game, not just PLA.
  const learnsetVariety = formLearnsetVariety(activeFormSlug);
  const pokemonQuery = usePokemon(learnsetVariety ?? nationalId);

  if (pokemonQuery.isPending) {
    return (
      <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{t("movesTitle")}</h2>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-full" />
        </div>
      </section>
    );
  }

  if (pokemonQuery.isError) {
    return (
      <section className="mt-8">
        <h2 className="mb-4 text-lg font-semibold text-ink">{t("movesTitle")}</h2>
        <ErrorRetry onRetry={() => pokemonQuery.refetch()} />
      </section>
    );
  }

  const groups = buildGroups(pokemonQuery.data.moves, game);
  const orderedMethods = LEARN_METHOD_ORDER.filter((method) => {
    if (method === "egg" && game.gen === 1) return false;
    return (groups.get(method)?.length ?? 0) > 0;
  });

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">{t("movesTitle")}</h2>
      <p className="mt-1 text-xs text-ink-faint">
        {t("movesGameNote", { game: tGames(game.id) })}
      </p>

      {game.moveCaveat && (
        <div className="mt-3 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
          {tCaveats(game.moveCaveat)}
        </div>
      )}

      {orderedMethods.length === 0 ? (
        <p className="mt-4 text-sm text-ink-faint">—</p>
      ) : (
        <div className="mt-4 space-y-6">
          {orderedMethods.map((method) => {
            const entries = [...(groups.get(method) ?? [])];
            if (method === "level-up") {
              entries.sort((a, b) => a.level - b.level);
            } else if (method === "machine") {
              entries.sort((a, b) => {
                const machineA = machineForMove(a.name, game.id);
                const machineB = machineForMove(b.name, game.id);
                if (machineA && machineB) {
                  if (machineA.kind !== machineB.kind) {
                    return MACHINE_KIND_ORDER[machineA.kind] - MACHINE_KIND_ORDER[machineB.kind];
                  }
                  return machineA.number - machineB.number;
                }
                if (machineA) return -1;
                if (machineB) return 1;
                return a.name.localeCompare(b.name);
              });
            }

            return (
              <div key={method}>
                <h3 className="text-sm font-semibold text-ink">
                  {method === "machine" && !game.capabilities.hasHms
                    ? game.capabilities.hasTrs
                      ? tMethods("machineTmsTrs")
                      : tMethods("machineTmsOnly")
                    : // Coordinator decision (M14-e1 review follow-up): Legends:
                      // Arceus has no held-item/TM/tutor MACHINE mechanic, but
                      // PokeAPI's "tutor" learn-method tag under legends-arceus
                      // is this game's actual move-shop moves (confirmed
                      // present, though not proven exhaustive -- see
                      // caveats.plaStyles). Rendered under "Move shop"
                      // ("Loja de movimentos") instead of the mainline "Move
                      // tutor" label so the heading doesn't imply the NPC
                      // move-tutor mechanic PLA doesn't have. One game only,
                      // so a documented inline check (matching this same
                      // ternary's existing style for the machine label
                      // above) rather than a new capability/table -- no
                      // other game needs this distinction.
                      method === "tutor" && game.id === "legends-arceus"
                      ? tMethods("tutorPla")
                      : tMethods(method)}
                </h3>
                <div className="mt-2 overflow-x-auto rounded-lg border border-line">
                  <table className="w-full min-w-max border-collapse text-left text-sm">
                    <thead>
                      <tr className="bg-sunken text-xs font-semibold uppercase tracking-wide text-ink-muted">
                        {method === "level-up" && (
                          <th className="py-2 pl-4 pr-4">{t("level")}</th>
                        )}
                        <th className="py-2 pr-4 pl-4">{t("move")}</th>
                        <th className="py-2 pr-4">{t("type")}</th>
                        <th className="py-2 pr-4">{t("category")}</th>
                        <th className="py-2 pr-4 text-right">{t("power")}</th>
                        <th className="py-2 pr-4 text-right">{t("accuracy")}</th>
                        <th className="py-2 pr-4 text-right">{t("pp")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {entries.map((entry, index) => (
                        <tr key={`${method}-${entry.name}-${entry.level}-${index}`} className="text-ink">
                          {method === "level-up" && (
                            <td className="py-2 pl-4 pr-4 font-mono tabular-nums text-ink-muted">
                              {tMethods("atLevel", { level: entry.level })}
                            </td>
                          )}
                          <td className="py-2 pr-4 pl-4">
                            {method === "machine" &&
                              (() => {
                                const machine = machineForMove(entry.name, game.id);
                                return machine ? (
                                  <span className="mr-2 inline-block rounded-full bg-sunken px-2 py-0.5 font-mono text-xs font-semibold uppercase text-ink-muted">
                                    {machine.machine}
                                  </span>
                                ) : null;
                              })()}
                            <MoveNameCell href={`/moves/${entry.name}?game=${game.id}&dex=${dex}`} name={prettify(entry.name)} description={descriptions[entry.name]} />
                          </td>
                          {entry.data ? (
                            <>
                              <td className="py-2 pr-4">
                                <TypeBadge type={entry.data.type} />
                              </td>
                              <td className="py-2 pr-4">
                                <CategoryBadge damageClass={entry.data.damageClass} />
                              </td>
                              <td className="py-2 pr-4 text-right font-mono tabular-nums">
                                {entry.data.power ?? (
                                  <span className="text-ink-faint">—</span>
                                )}
                              </td>
                              <td className="py-2 pr-4 text-right font-mono tabular-nums">
                                {entry.data.accuracy != null ? (
                                  `${entry.data.accuracy}%`
                                ) : (
                                  <span className="text-ink-faint">—</span>
                                )}
                              </td>
                              <td className="py-2 pr-4 text-right font-mono tabular-nums">
                                {entry.data.pp}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="py-2 pr-4 text-ink-faint">—</td>
                              <td className="py-2 pr-4 text-ink-faint">—</td>
                              <td className="py-2 pr-4 text-right text-ink-faint">—</td>
                              <td className="py-2 pr-4 text-right text-ink-faint">—</td>
                              <td className="py-2 pr-4 text-right text-ink-faint">—</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

// Extracts "2.0.0" out of a Bulbapedia footnote string like "Version
// 2.0.0 onwards" for i18n's `learnMethods.versionNote` param -- the note
// text itself is a raw English fixture value (like a move/item name),
// never rendered directly (M15-B4: "no hardcoded English" applies to
// UI-authored strings, not per-row data values, but this project's
// existing pattern -- see evolutionMethods' every {param}-based key --
// is to keep even data-carried English out of rendered JSX by wrapping
// it in a translated template). Falls back to rendering nothing if the
// fixture's phrasing ever changes shape.
function versionFromNote(note: string | undefined): string | null {
  if (!note) return null;
  const match = note.match(/(\d+(?:\.\d+)+)/);
  return match ? match[1] : null;
}


// Legends: Z-A's own move table (M15-B4): reads src/lib/learnsets.ts
// directly (no PokeAPI fetch at all -- PokeAPI has zero Z-A learnsets,
// M15-B0 spike) and Z-A's own move dataset (zaMoveForGame) for each
// row's Type/Category/Power/Cooldown/Wind-up. Deliberately calls NONE of
// the PokeAPI query hooks (usePokemon included) -- both this component's
// data sources are static, seeded JSON, same "instant, no loading state"
// shape as MoveCatalog/TmList.
function ZaMoveTable({ nationalId, game, activeFormSlug, dex, descriptions }: { nationalId: number; game: Game; activeFormSlug: string; dex: string; descriptions: Record<string, TooltipText> }) {
  const t = useTranslations("detail");
  const tGames = useTranslations("games");
  const tMethods = useTranslations("learnMethods");
  const tCaveats = useTranslations("caveats");

  // M16-C (item 4) / M16b-C: for one of the 26 forms captured under Z-A
  // (src/data/learnsets/legends-za.json's `forms` block -- 16 regional
  // forms, e.g. "slowpoke-galar", "qwilfish-hisui", plus, as of M16b-A,
  // the 5 alt-form blocks Meowstic-F/Indeedee-F/Hoopa-Unbound/Toxtricity-
  // Low-Key/Floette-Eternal), read its OWN form-keyed learnset --
  // falling back to the species-level (base-form) block only when no
  // form block exists for this slug at all (every non-regional,
  // non-alternate-Z-A-form species). The old `caveats.zaLearnsetBaseForm`
  // banner this used to fall back to for those 5 species (retired
  // M16b-C, along with ZA_ALT_FORM_LEARNSET_SPECIES_IDS/
  // zaLearnsetBaseFormCaveatApplies in forms/learnsets.ts) is gone: all
  // 5 blocks now exist, so `formLearnset` always resolves for them.
  const formLearnset = activeFormSlug !== "base" ? zaFormLearnset(activeFormSlug) : null;
  const species = formLearnset ?? zaLearnsetForSpecies(nationalId, game);
  const tmByMachine = new Map(tmsForGame(game.id).map((entry) => [entry.machine, entry]));

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">{t("movesTitle")}</h2>
      <p className="mt-1 text-xs text-ink-faint">{t("movesGameNote", { game: tGames(game.id) })}</p>

      {game.moveCaveat && (
        <div className="mt-3 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
          {tCaveats(game.moveCaveat)}
        </div>
      )}

      {!species ? (
        <p className="mt-4 text-sm text-ink-faint">—</p>
      ) : (
        <div className="mt-4 space-y-6">
          <div>
            <h3 className="text-sm font-semibold text-ink">{tMethods("level-up")}</h3>
            <div className="mt-2 overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-max border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-sunken text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <th className="py-2 pl-4 pr-4">{t("level")}</th>
                    <th className="py-2 pr-4">{t("plusLevel")}</th>
                    <th className="py-2 pr-4">{t("move")}</th>
                    <th className="py-2 pr-4">{t("type")}</th>
                    <th className="py-2 pr-4">{t("category")}</th>
                    <th className="py-2 pr-4 text-right">{t("power")}</th>
                    <th className="py-2 pr-4 text-right">{t("cooldown")}</th>
                    <th className="py-2 pr-4 text-right">{t("windUp")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {species.levelUp.map((entry, index) => {
                    const data = zaMoveForGame(entry.move, game);
                    const version = versionFromNote(entry.note);
                    return (
                      <tr key={`${entry.move}-${index}`} className="text-ink">
                        <td className="py-2 pl-4 pr-4 font-mono tabular-nums text-ink-muted">
                          {entry.learn === "Evo."
                            ? tMethods("onEvolution")
                            : entry.learn === "Rem."
                              ? tMethods("reminder")
                              : tMethods("atLevel", { level: entry.learn })}
                          {version && (
                            <span className="ml-2 inline-block rounded-full bg-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-faint">
                              {tMethods("versionNote", { version })}
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-4 font-mono tabular-nums text-ink-muted">
                          {entry.plus ?? emDash}
                        </td>
                        <td className="py-2 pr-4">
                          {data ? (
                            <MoveNameCell href={`/moves/${entry.move}?game=${game.id}&dex=${dex}`} name={data.displayName} description={descriptions[entry.move]} />
                          ) : (
                            prettify(entry.move)
                          )}
                        </td>
                        {data ? (
                          <>
                            <td className="py-2 pr-4">
                              <TypeBadge type={data.type} />
                            </td>
                            <td className="py-2 pr-4"><CategoryBadge damageClass={data.category.toLowerCase() as "physical" | "special" | "status"} /></td>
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
                            <td className="py-2 pr-4 text-right font-mono tabular-nums">{data.cooldown ?? emDash}</td>
                            <td className="py-2 pr-4 text-right font-mono tabular-nums">{data.frames.windUp ?? emDash}</td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 pr-4 text-ink-faint">—</td>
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
          </div>

          <div>
            <h3 className="text-sm font-semibold text-ink">{tMethods("machineTmsOnly")}</h3>
            <div className="mt-2 overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-max border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-sunken text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <th className="py-2 pl-4 pr-4">{t("move")}</th>
                    <th className="py-2 pr-4">{t("type")}</th>
                    <th className="py-2 pr-4">{t("category")}</th>
                    <th className="py-2 pr-4 text-right">{t("power")}</th>
                    <th className="py-2 pr-4 text-right">{t("cooldown")}</th>
                    <th className="py-2 pr-4 text-right">{t("windUp")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {species.tm.map((machine) => {
                    const tmEntry = tmByMachine.get(machine);
                    const data = tmEntry ? zaMoveForGame(tmEntry.move, game) : null;
                    return (
                      <tr key={machine} className="text-ink">
                        <td className="py-2 pl-4 pr-4">
                          <span className="mr-2 inline-block rounded-full bg-sunken px-2 py-0.5 font-mono text-xs font-semibold uppercase text-ink-muted">
                            {machine}
                          </span>
                          {data ? (
                            <MoveNameCell href={`/moves/${tmEntry!.move}?game=${game.id}&dex=${dex}`} name={data.displayName} description={descriptions[tmEntry!.move]} />
                          ) : tmEntry ? (
                            prettify(tmEntry.move)
                          ) : (
                            emDash
                          )}
                        </td>
                        {data ? (
                          <>
                            <td className="py-2 pr-4">
                              <TypeBadge type={data.type} />
                            </td>
                            <td className="py-2 pr-4"><CategoryBadge damageClass={data.category.toLowerCase() as "physical" | "special" | "status"} /></td>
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
                            <td className="py-2 pr-4 text-right font-mono tabular-nums">{data.cooldown ?? emDash}</td>
                            <td className="py-2 pr-4 text-right font-mono tabular-nums">{data.frames.windUp ?? emDash}</td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 pr-4 text-ink-faint">—</td>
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
          </div>
        </div>
      )}
    </section>
  );
}
