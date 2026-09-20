"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "@/components/TypeBadge";
import { TypeSelect, type TypeSelectOption } from "@/components/TypeSelect";
import { CategoryBadge } from "@/components/CategoryBadge";
import { Tooltip, type TooltipText } from "@/components/Tooltip";
import type { Game } from "@/lib/games";
import type { PokedexId } from "@/lib/dex";
import { previewControl } from "./PreviewShell";
import { GameBadge } from "./GameBadge";

// U6 item 6: `description` is computed server-side (tms/page.tsx, via
// src/lib/descriptions.ts's moveDescription + src/lib/tooltip-text.ts) and
// attached per row as plain data -- this client component never imports
// the server-only descriptions module itself. Absent/null for a move with
// no seeded text (rare, see descriptions.ts's own header comment on the
// five zero-upstream-text "Torque" moves).
export interface MachineRow { machine: string; kind: string; move: string; type: string; damageClass: "physical" | "special" | "status" | null; power: number | null; accuracy?: number | null; pp?: number; cooldown?: number | null; windup?: number | null; multiHit?: number | null; dlc?: string; description?: TooltipText | null }

// The move cell's own visible text stays a lowercase `capitalize` CSS
// transform (pre-existing, unchanged) -- but a screen reader announcing
// the tooltip toggle's aria-label reads the raw string, not the CSS, so
// `preview.tooltip.open`'s {name} needs a REAL capitalization, matching
// every other Tooltip call site's own prettify() convention.
function prettifyMoveName(name: string): string {
  return name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function MachineCatalog({ rows, realtime, game, gameId, dex }: { rows: MachineRow[]; realtime: boolean; game: Game; gameId: string; dex: PokedexId }) {
  const t = useTranslations("types");
  const p = useTranslations("preview.machines");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [type, setType] = useState("");
  const query = search.trim().toLowerCase();
  const filtered = rows.filter((row) => (!kind || row.kind === kind) && (!type || row.type === type) && (!query || `${row.machine} ${row.move.replaceAll("-", " ")}`.toLowerCase().includes(query)));
  const kinds = [...new Set(rows.map((row) => row.kind))];
  const types = [...new Set(rows.map((row) => row.type))].sort();
  const typeOptions: TypeSelectOption[] = [{ value: "", label: p("allTypes") }, ...types.map((item) => ({ value: item, label: t(item), type: item }))];
  const dash = (value: number | null | undefined) => value ?? "—";
  return <section className="min-w-0">
    <div className="mb-6 rounded-2xl border border-line bg-surface p-6 sm:p-8"><div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{p("eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{p("title")}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{p("subtitle")}</p></div><GameBadge game={game} dex={dex} align="end" /></div>{realtime && <p className="mt-4 rounded-lg border border-line bg-sunken p-3 text-sm text-ink-muted">{p("realtimeNote")}</p>}</div>
    {!rows.length ? <div className="rounded-2xl border border-line bg-surface p-8"><h2 className="text-xl font-semibold">{p("noneTitle")}</h2><p className="mt-3 text-sm leading-6 text-ink-muted">{p("noneText")}</p><Link href={`/pokedex?game=${gameId}&dex=${dex}`} className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-guide-shell px-4 font-semibold text-white">{p("exploreDex")} →</Link></div> : <>
      <div className="rounded-2xl border border-line bg-surface p-4"><div className="grid gap-3 md:grid-cols-[1fr_180px_180px]"><label className="sr-only" htmlFor="machine-search">{p("searchLabel")}</label><input id="machine-search" type="search" placeholder={p("searchLabel")} value={search} onChange={(event) => setSearch(event.target.value)} className={`${previewControl} min-w-0`} /><select aria-label={p("allMachines")} className={previewControl} value={kind} onChange={(event) => setKind(event.target.value)}><option value="">{p("allMachines")}</option>{kinds.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select><TypeSelect value={type} options={typeOptions} ariaLabel={p("allTypes")} className={`${previewControl} flex w-full items-center gap-2`} onChange={setType} /></div><div className="mt-3 flex min-h-11 items-center justify-between text-xs text-ink-muted"><p role="status">{p("found", { shown: filtered.length, total: rows.length })}</p>{(search || kind || type) && <button className="min-h-11 px-2 font-semibold text-guide-shell underline" onClick={() => { setSearch(""); setType(""); setKind(""); }}>{p("reset")}</button>}</div></div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-surface"><table className="w-full min-w-[660px] text-left text-sm"><thead className="bg-sunken text-xs uppercase text-ink-muted"><tr>{[p("columnMachine"), p("columnMove"), p("columnType"), p("columnCategory"), p("columnPower"), ...(realtime ? [p("columnCooldown"), p("columnWindUp"), p("columnHits")] : [p("columnAccuracy"), p("columnPp")])].map((label) => <th key={label} scope="col" className="whitespace-nowrap p-4">{label}</th>)}</tr></thead><tbody className="divide-y divide-line">{filtered.map((row) => <tr key={row.machine} className="hover:bg-sunken"><th scope="row" className="p-4 font-mono text-guide-shell">{row.machine.toUpperCase()}{row.dlc && <span className="mt-1 block font-sans text-[10px] text-ink-muted">DLC</span>}</th><td className="p-4 font-semibold capitalize">{row.description ? <Tooltip content={row.description} variant="icon" name={prettifyMoveName(row.move)}><Link href={`/moves/${row.move}?game=${gameId}&dex=${dex}`} className="hover:text-guide-shell">{row.move.replaceAll("-", " ")}</Link></Tooltip> : <Link href={`/moves/${row.move}?game=${gameId}&dex=${dex}`} className="hover:text-guide-shell">{row.move.replaceAll("-", " ")}</Link>}</td><td className="p-4"><TypeBadge type={row.type} /></td><td className="p-4">{row.damageClass ? <CategoryBadge damageClass={row.damageClass} /> : "—"}</td><td className="p-4 font-mono">{dash(row.power)}</td>{realtime ? <><td className="p-4 font-mono">{dash(row.cooldown)}</td><td className="p-4 font-mono">{dash(row.windup)}</td><td className="p-4 font-mono">{dash(row.multiHit)}</td></> : <><td className="p-4 font-mono">{dash(row.accuracy)}</td><td className="p-4 font-mono">{dash(row.pp)}</td></>}</tr>)}</tbody></table>{!filtered.length && <p className="p-10 text-center text-sm text-ink-muted">{p("noneFound")}</p>}</div>
    </>}
  </section>;
}
