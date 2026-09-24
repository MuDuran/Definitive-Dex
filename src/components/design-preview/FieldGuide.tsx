"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { previewControl } from "./PreviewShell";
import type { DexEntry, PokedexId } from "@/lib/dex";
import { TypeBadge } from "@/components/TypeBadge";
import { TypeSelect, type TypeSelectOption } from "@/components/TypeSelect";

// D5a: species-level exclusivity status resolved server-side by the page
// (never imported here -- FieldGuide stays free of the heavy exclusives
// resolver module, the same bundle-size rule DexGrid/PokemonCard already
// follow for the forms/exclusives data layers).
export type ExclusivityStatus = "exclusive" | "trade-only";
export type AvailabilityFilter = "all" | "native" | "exclusive" | "trade-only";
export type GuideEntry = DexEntry & { formSlug: string; label: string; artwork: string; spriteFallback: string | null; exclusivity?: ExclusivityStatus };
function displayName(name: string) { if (name === "nidoran-f") return "Nidoran ♀"; if (name === "nidoran-m") return "Nidoran ♂"; if (name === "mr-mime") return "Mr. Mime"; return name.replace(/-/g, " "); }
// Official artwork first (decision 1), falling back to the form's game
// sprite (resolved server-side, never re-derived here -- this stays a
// two-URL onError swap, no forms-data import in this client component),
// then to the "unavailable" text. Same chain shape as RecordArtwork.tsx.
function Artwork({ entry, fallback }: { entry: GuideEntry; fallback: string }) {
  const [stage, setStage] = useState<"artwork" | "sprite" | "none">("artwork");
  const props = { width: 475, height: 475, sizes: "(min-width: 1280px) 200px, (min-width: 640px) 220px, 150px", loading: entry.id === 1 ? ("eager" as const) : ("lazy" as const), className: "h-32 w-32 object-contain sm:h-40 sm:w-40" };
  if (stage === "artwork") return <Image {...props} alt="" src={entry.artwork} onError={() => setStage(entry.spriteFallback ? "sprite" : "none")} />;
  if (stage === "sprite" && entry.spriteFallback) return <Image {...props} alt="" src={entry.spriteFallback} onError={() => setStage("none")} />;
  return <span className="p-4 text-center text-xs text-ink-muted">{fallback}</span>;
}
export function FieldGuide({ entries, gameId, dex, gameName, region, view = "regional", oldOrderView = false, beforeGrid }: { entries: GuideEntry[]; gameId: string; dex: PokedexId; gameName: string; region: string; view?: "regional" | "national" | "compatible"; oldOrderView?: boolean; beforeGrid?: ReactNode }) {
  const c = useTranslations("preview.guide"); const t = useTranslations("types"); const d = useTranslations("dex");
  const [query, setQuery] = useState(""); const [type, setType] = useState(""); const [sort, setSort] = useState("number"); const [availability, setAvailability] = useState<AvailabilityFilter>("all"); const [page, setPage] = useState(1);
  // D5a: the availability filter only ever appears when at least one entry
  // in this dex carries a status -- Legends games (no exclusives family)
  // never do, mirroring DexGrid's own hasExclusivityData gate.
  const hasExclusivityData = view === "regional" && entries.some((entry) => entry.exclusivity !== undefined);
  const normalized = query.trim().toLowerCase().replace(/^#/, "");
  const filtered = entries.filter((entry) => {
    if (type && !entry.types.includes(type)) return false;
    if (view === "regional" && availability !== "all") {
      const status = entry.exclusivity;
      if (availability === "native" && status === "trade-only") return false;
      if (availability === "exclusive" && status !== "exclusive") return false;
      if (availability === "trade-only" && status !== "trade-only") return false;
    }
    if (!normalized) return true;
    return entry.name.includes(normalized) || displayName(entry.name).toLowerCase().includes(normalized) || (/^\d+$/.test(normalized) && (entry.id === Number(normalized) || entry.entryNumber === Number(normalized)));
  }).sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : a.entryNumber - b.entryNumber);
  const pages = Math.max(1, Math.ceil(filtered.length / 12)); const visible = filtered.slice((page - 1) * 12, page * 12); const allTypes = [...new Set(entries.flatMap((entry) => entry.types))].sort();
  const typeOptions: TypeSelectOption[] = [{ value: "", label: c("all") }, ...allTypes.map((item) => ({ value: item, label: t(item), type: item }))];
  function reset() { setQuery(""); setType(""); setSort("number"); setAvailability("all"); setPage(1); }
  return <section aria-label={c("catalog")}>
    <div className="rounded-2xl border border-line bg-surface p-4"><input aria-label={c("search")} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder={c("search")} className={`${previewControl} w-full`} /><div className="mt-3 flex flex-wrap items-center gap-2"><span className="max-w-full flex-1"><TypeSelect value={type} options={typeOptions} ariaLabel={c("all")} className={`${previewControl} flex w-full items-center gap-2`} onChange={(next) => { setType(next); setPage(1); }} /></span>{hasExclusivityData && <select aria-label={d("availabilityFilter")} value={availability} onChange={(e) => { setAvailability(e.target.value as AvailabilityFilter); setPage(1); }} className={`${previewControl} max-w-full flex-1`}><option value="all">{d("availabilityAll")}</option><option value="native">{d("availabilityNative")}</option><option value="exclusive">{d("availabilityExclusive")}</option><option value="trade-only">{d("availabilityTradeOnly")}</option></select>}<label className="ml-auto flex min-h-11 items-center gap-2 text-xs font-semibold text-ink-muted" htmlFor="guide-sort">{c("sort")}<select id="guide-sort" className={previewControl} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="number">{c("number")}</option><option value="name">{c("name")}</option></select></label></div></div>
    <div className="flex min-h-14 items-center justify-between gap-3 text-xs text-ink-muted"><p role="status"><strong className="font-mono text-ink">{String(filtered.length).padStart(3, "0")}</strong> {c("results")} <span className="mx-1">/</span> {view === "national" ? d(oldOrderView ? "viewOldOrder" : "viewNational") : view === "compatible" ? d("viewCompatible") : region}</p>{(query || type || sort !== "number" || availability !== "all") && <button onClick={reset} className="min-h-11 px-2 font-medium text-guide-shell underline underline-offset-4">{c("reset")}</button>}</div>
    {beforeGrid}
    {visible.length ? <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{visible.map((entry) => <Link key={entry.id} href={`/pokemon/${entry.id}?game=${gameId}${view === "regional" ? `&dex=${dex}` : ""}${view !== "regional" ? `&view=${view}` : ""}${entry.formSlug !== "base" ? `&form=${entry.formSlug}` : ""}`} aria-label={`${c("select")} ${displayName(entry.name)}`} className="group overflow-hidden rounded-xl border border-line bg-surface text-left transition-shadow hover:border-guide-shell hover:shadow-md"><div className="screen relative flex items-center justify-center px-2 pb-1 pt-5"><span className="absolute left-3 top-3 font-mono text-[11px] text-ink-muted">#{String(entry.entryNumber).padStart(3, "0")}</span><Artwork entry={entry} fallback={c("unavailable")} /></div><div className="p-3 sm:p-4"><h2 className="mb-2 text-base font-semibold capitalize tracking-tight sm:text-lg">{displayName(entry.name)}</h2><div className="mb-2 flex flex-wrap items-center gap-1.5">{entry.label && <span className="text-xs text-ink-muted">{entry.label}</span>}{view === "regional" && entry.exclusivity === "exclusive" && <span className="rounded-full bg-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-muted">{d("chipExclusive", { game: gameName })}</span>}{view === "regional" && entry.exclusivity === "trade-only" && <span className="rounded-full bg-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-muted">{d("chipTradeOnly")}</span>}</div><div className="flex flex-wrap gap-1">{entry.types.map((item) => <TypeBadge key={item} type={item} />)}</div></div></Link>)}</div> : <div className="rounded-xl border border-line bg-surface px-6 py-16 text-center"><h2 className="text-xl font-semibold">{c("empty")}</h2><p className="mt-2 text-sm text-ink-muted">{c("emptyHint")}</p><button onClick={reset} className="mt-5 min-h-11 rounded-lg bg-brand px-5 text-sm font-semibold text-white">{c("reset")}</button></div>}
    {pages > 1 && <nav aria-label={c("page")} className="mt-6 flex items-center justify-between gap-2 text-xs"><button disabled={page === 1} onClick={() => setPage(page - 1)} className={`${previewControl} disabled:opacity-40`}>← {c("previous")}</button><span className="text-ink-muted">{c("page")} {page} {c("of")} {pages}</span><button disabled={page === pages} onClick={() => setPage(page + 1)} className={`${previewControl} disabled:opacity-40`}>{c("next")} →</button></nav>}
  </section>;
}
