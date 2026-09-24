import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Link } from "@/i18n/routing";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { GameBadge } from "@/components/design-preview/GameBadge";
import {
  previewContext,
  type PreviewPageProps,
} from "@/components/design-preview/context";
import { TypeBadge } from "@/components/TypeBadge";
import { CategoryBadge } from "@/components/CategoryBadge";
// server-only: never import this module from a client component (see its
// own header comment) -- this page is the sole Part B consumer.
import {
  learnersForMove,
  LEARN_METHOD_ORDER,
  type LearnMethod,
  type LearnerRow,
} from "@/lib/learnset-index";
import { moveForGame, zaMoveForGame, type GenMove, type ZaMove } from "@/lib/moves";
import { machineForMove } from "@/lib/tms";
import { nationalEntry, dexNumberForGame, dexEntry } from "@/lib/dex";
import { formLabel, formRegistryRow } from "@/lib/forms";
// server-only: see moves/page.tsx's own comment on this import.
import { moveDescription } from "@/lib/descriptions";
import { tooltipText } from "@/lib/tooltip-text";

type MovePageProps = PreviewPageProps & {
  params: Promise<{ locale: string; move: string }>;
};

function prettify(name: string): string {
  return name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// Same species-name special-casing FieldGuide.tsx/GameHub.tsx already use
// (nidoran-f/m's gender glyphs, Mr. Mime's punctuation/capitalization) --
// duplicated here rather than imported since neither of those is a shared
// module (both are private helpers inside their own client components).
function speciesDisplayName(name: string): string {
  if (name === "nidoran-f") return "Nidoran ♀";
  if (name === "nidoran-m") return "Nidoran ♂";
  if (name === "mr-mime") return "Mr. Mime";
  return name.replace(/-/g, " ");
}

// Extracts "2.0.0" out of a Bulbapedia footnote string, mirroring
// MoveTable.tsx's own private `versionFromNote` byte-for-byte (not a
// shared export -- MoveTable is a client component, this page is a
// server component, and the helper is a two-line regex, not worth a
// shared module for).
function versionFromNote(note: string | undefined): string | null {
  if (!note) return null;
  const match = note.match(/(\d+(?:\.\d+)+)/);
  return match ? match[1] : null;
}

type LoadResult =
  | {
      ok: true;
      locale: string;
      move: string;
      game: ReturnType<typeof previewContext>["game"];
      dex: ReturnType<typeof previewContext>["dex"];
      title: string;
      isRealtime: boolean;
      genMove: GenMove | null;
      zaMove: ZaMove | null;
    }
  | { ok: false; locale: string };

// Shared by generateMetadata and the page component -- see
// pokemon/[id]/page.tsx's own `loadRecord` for the precedent this
// mirrors (id/game/move resolution happens exactly once; only the page
// body calls notFound()).
async function loadMove(props: MovePageProps): Promise<LoadResult> {
  const { locale, move } = await props.params;
  const query = await props.searchParams;
  const { game, dex } = previewContext(query);
  if (game.moveSchema === "real-time") {
    const zaMove = zaMoveForGame(move, game);
    if (!zaMove) return { ok: false, locale };
    return { ok: true, locale, move, game, dex, title: zaMove.displayName, isRealtime: true, genMove: null, zaMove };
  }
  const genMove = moveForGame(move, game);
  if (!genMove) return { ok: false, locale };
  return { ok: true, locale, move, game, dex, title: prettify(move), isRealtime: false, genMove, zaMove: null };
}

export async function generateMetadata(props: MovePageProps) {
  const result = await loadMove(props);
  setRequestLocale(result.locale);
  if (!result.ok) return {};
  return { title: result.title };
}

// Every row's artwork id: the species id for a base-form row, or the
// form's own registry `pokemonId` for a non-base row -- the SAME rule
// pokemon/[id]/page.tsx's own `artworkId` and pokedex/page.tsx's
// `buildEntries` already use (see both files' own comments).
function rowArtworkId(row: LearnerRow): number {
  if (row.slug === "base") return row.speciesId;
  return formRegistryRow(row.slug)?.pokemonId ?? row.speciesId;
}

export default async function MoveLearnersPage(props: MovePageProps) {
  const result = await loadMove(props);
  if (!result.ok) notFound();
  const { locale, move, game, dex, title, isRealtime, genMove, zaMove } = result;
  setRequestLocale(locale);
  const t = await getTranslations();
  const p = await getTranslations("preview.move");
  const tMethods = await getTranslations("learnMethods");
  const tTooltip = await getTranslations("preview.tooltip");
  const localeArg = locale === "pt" ? "pt" : "en";
  // U6 item 6: shown inline in the header card below (not a tooltip -- this
  // page already exists to show one move's own detail), reusing the same
  // preview.tooltip.{textFrom,englishOnly} copy every other U6 description
  // note uses.
  const description = tooltipText(moveDescription(move, game), game, locale, (id) => t(`games.${id}`));

  const rows = await learnersForMove(move, game);
  const methodQuery = (await props.searchParams).method;
  const rawMethod = typeof methodQuery === "string" ? methodQuery : undefined;
  const selectedMethod = rawMethod && ["level-up", "machine", "tutor", "egg"].includes(rawMethod) ? rawMethod : undefined;
  const grouped = new Map<LearnMethod, LearnerRow[]>();
  for (const row of rows) {
    if (selectedMethod && row.method !== selectedMethod) continue;
    if (!grouped.has(row.method)) grouped.set(row.method, []);
    grouped.get(row.method)!.push(row);
  }
  const methods = LEARN_METHOD_ORDER.filter((method) => (grouped.get(method)?.length ?? 0) > 0);

  // machineForMove is keyed by versionGroupName, not moveSchema -- it
  // resolves for Legends: Z-A exactly the same way it does for every
  // turn-based game (src/lib/tms.ts's FILES_BY_VERSION_GROUP carries a
  // "legends-za" entry), so this single call covers both branches; no
  // isRealtime split needed here.
  const machine = machineForMove(move, game.id);
  const back = `/moves?game=${game.id}&dex=${dex}${selectedMethod ? `&method=${selectedMethod}` : ""}`;
  const gameName = t(`games.${game.id}`);

  function methodLabel(method: LearnMethod): string {
    // Mirrors MoveTable.tsx's own heading ternary byte-for-byte in effect
    // (same hasHms/hasTrs machine label, same Legends: Arceus "Move shop"
    // tutor override) -- see that component's comment for the reasoning.
    if (method === "machine" && !game.capabilities.hasHms) {
      return game.capabilities.hasTrs ? tMethods("machineTmsTrs") : tMethods("machineTmsOnly");
    }
    if (method === "tutor" && game.id === "legends-arceus") return tMethods("tutorPla");
    return tMethods(method);
  }

  return (
    <PreviewShell game={game} dex={dex} preserveQuery={`?game=${game.id}&dex=${dex}${selectedMethod ? `&method=${selectedMethod}` : ""}`}>
      <Link
        href={back}
        className="mb-5 inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-guide-shell"
      >
        ← {p("back")}
      </Link>
      <div className="mb-6 rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{p("eyebrow")}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
            <p className="mt-3 text-sm leading-6 text-ink-muted">{p("learners", { move: title, game: gameName })}</p>
          </div>
          <GameBadge game={game} dex={dex} align="end" />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <TypeBadge type={isRealtime ? zaMove!.type : genMove!.type} variant="solid" />
          <CategoryBadge damageClass={isRealtime ? (zaMove!.category.toLowerCase() as "physical" | "special" | "status") : genMove!.damageClass} />
          {machine && (
            <span className="rounded-full bg-sunken px-2.5 py-0.5 font-mono text-xs font-semibold uppercase text-ink-muted">
              {machine.machine}
            </span>
          )}
        </div>
        {description && (
          <div className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm leading-6 text-ink">
            <p>{description.text}</p>
            {(description.fromGame || description.englishOnly) && (
              <p className="mt-1.5 text-xs text-ink-faint">
                {description.fromGame && tTooltip("textFrom", { game: description.fromGame })}
                {description.fromGame && description.englishOnly && " · "}
                {description.englishOnly && tTooltip("englishOnly")}
              </p>
            )}
          </div>
        )}
        <dl className="mt-5 grid max-w-md grid-cols-3 gap-3 text-sm">
          {isRealtime ? (
            <>
              <div className="rounded-lg bg-sunken p-3">
                <dt className="text-xs text-ink-muted">{t("detail.power")}</dt>
                <dd className="font-mono font-semibold">{zaMove!.power ?? "—"}</dd>
              </div>
              <div className="rounded-lg bg-sunken p-3">
                <dt className="text-xs text-ink-muted">{t("detail.cooldown")}</dt>
                <dd className="font-mono font-semibold">{zaMove!.cooldown ?? "—"}</dd>
              </div>
              <div className="rounded-lg bg-sunken p-3">
                <dt className="text-xs text-ink-muted">{t("detail.windUp")}</dt>
                <dd className="font-mono font-semibold">{zaMove!.frames.windUp ?? "—"}</dd>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-lg bg-sunken p-3">
                <dt className="text-xs text-ink-muted">{t("detail.power")}</dt>
                <dd className="font-mono font-semibold">{genMove!.power ?? "—"}</dd>
              </div>
              <div className="rounded-lg bg-sunken p-3">
                <dt className="text-xs text-ink-muted">{t("detail.accuracy")}</dt>
                <dd className="font-mono font-semibold">{genMove!.accuracy != null ? `${genMove!.accuracy}%` : "—"}</dd>
              </div>
              <div className="rounded-lg bg-sunken p-3">
                <dt className="text-xs text-ink-muted">{t("detail.pp")}</dt>
                <dd className="font-mono font-semibold">{genMove!.pp}</dd>
              </div>
            </>
          )}
        </dl>
      </div>

      {methods.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-10 text-center text-sm text-ink-muted">
          {p("none", { game: gameName })}
        </div>
      ) : (
        <div className="space-y-6">
          {methods.map((method) => {
            const entries = grouped.get(method) ?? [];
            const isLevelUp = method === "level-up";
            return (
              <section key={method} className="rounded-2xl border border-line bg-surface p-6">
                <h2 className="text-lg font-semibold text-ink">
                  {methodLabel(method)}{" "}
                  <span className="text-sm font-normal text-ink-muted">({p("count", { count: entries.length })})</span>
                </h2>
                <div className="mt-4 overflow-x-auto rounded-lg border border-line">
                  <table className="w-full min-w-max border-collapse text-left text-sm">
                    <thead>
                      <tr className="bg-sunken text-xs font-semibold uppercase tracking-wide text-ink-muted">
                        <th className="py-2 pl-4 pr-2"></th>
                        <th className="py-2 pr-4">{p("columnPokemon")}</th>
                        <th className="py-2 pr-4">{p("columnNumber")}</th>
                        {isLevelUp && <th className="py-2 pr-4">{t("detail.level")}</th>}
                        {isLevelUp && isRealtime && <th className="py-2 pr-4">{t("detail.plusLevel")}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {entries.map((row, index) => {
                        const entry = nationalEntry(row.speciesId);
                        const name = entry ? speciesDisplayName(entry.name) : `#${row.speciesId}`;
                        // Prefer the number in the SELECTED dex (`dex`,
                        // already resolved to a valid PokedexId for this
                        // game by previewContext) when the species is a
                        // member of it -- multi-dex games (X/Y, Sword/
                        // Shield, Scarlet/Violet, Legends: Z-A) can put the
                        // same species in more than one regional dex with
                        // different entry numbers, and dexNumberForGame
                        // alone always returns the FIRST dex in
                        // `game.pokedexes` regardless of which one is
                        // showing, which is wrong when that's not the
                        // selected one. Falls back to dexNumberForGame's
                        // existing behaviour (first dex containing the
                        // species) when the species isn't in the selected
                        // dex at all.
                        const selectedDexEntry = dexEntry(dex, row.speciesId);
                        const gameDex = selectedDexEntry
                          ? { pokedex: dex, entryNumber: selectedDexEntry.entryNumber }
                          : dexNumberForGame(game, row.speciesId);
                        const artworkId = rowArtworkId(row);
                        const artwork = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${artworkId}.png`;
                        const href = `/pokemon/${row.speciesId}?game=${game.id}&dex=${dex}${row.slug !== "base" ? `&form=${row.slug}` : ""}`;
                        const version = row.za ? versionFromNote(row.za.note) : null;
                        // Unique per row: `${method}-${speciesId}-${slug}`
                        // alone collides whenever a species relearns the
                        // SAME move at two different levels (a real,
                        // data-driven case -- e.g. Absol learns "leer" at
                        // both Lv. 1 and Lv. 4 under Pokemon Sun) or, for
                        // Z-A, two different `za.learn`/`za.machine`
                        // values -- React logged "two children with the
                        // same key" for exactly this before `level`/`za`
                        // were added below. `index` is appended as a final
                        // safety net (this list is derived, not reordered
                        // by the user, so an index suffix carries none of
                        // the usual "index as key" reordering-identity
                        // risk) rather than relied on alone.
                        const rowKey = `${method}-${row.speciesId}-${row.slug}-${row.level ?? row.za?.learn ?? ""}-${row.za?.machine ?? ""}-${index}`;
                        return (
                          <tr key={rowKey} className="text-ink">
                            <td className="py-2 pl-4 pr-2">
                              <Image src={artwork} alt="" width={40} height={40} loading="lazy" className="h-10 w-10 object-contain" />
                            </td>
                            <td className="py-2 pr-4">
                              <Link href={href} className="font-semibold capitalize text-ink hover:text-guide-shell">
                                {name}
                              </Link>
                              {row.slug !== "base" && (
                                <span className="ml-2 inline-block rounded-full bg-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                                  {formLabel(row.slug, localeArg, game.id)}
                                </span>
                              )}
                            </td>
                            <td className="py-2 pr-4 font-mono tabular-nums text-ink-muted">
                              {gameDex ? `#${String(gameDex.entryNumber).padStart(3, "0")}` : "—"}
                            </td>
                            {isLevelUp && (
                              <td className="py-2 pr-4 font-mono tabular-nums text-ink-muted">
                                {row.za ? (
                                  <>
                                    {row.za.learn === "Evo."
                                      ? tMethods("onEvolution")
                                      : row.za.learn === "Rem."
                                        ? tMethods("reminder")
                                        : tMethods("atLevel", { level: row.za.learn })}
                                    {version && (
                                      <span className="ml-2 inline-block rounded-full bg-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-faint">
                                        {tMethods("versionNote", { version })}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  tMethods("atLevel", { level: row.level ?? 0 })
                                )}
                              </td>
                            )}
                            {isLevelUp && isRealtime && (
                              <td className="py-2 pr-4 font-mono tabular-nums text-ink-muted">{row.za?.plus ?? "—"}</td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </PreviewShell>
  );
}
