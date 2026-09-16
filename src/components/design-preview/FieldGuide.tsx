"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { previewControl } from "./PreviewShell";
import type { DexEntry, PokedexId } from "@/lib/dex";
import { TypeBadge } from "@/components/TypeBadge";

export type GuideEntry = DexEntry & { formSlug: string; label: string; artwork: string; spriteFallback: string | null };
function displayName(name: string) { if (name === "nidoran-f") return "Nidoran ♀"; if (name === "nidoran-m") return "Nidoran ♂"; if (name === "mr-mime") return "Mr. Mime"; return name.replace(/-/g, " "); }
// Official artwork first (decision 1), falling back to the form's game
// sprite (resolved server-side, never re-derived here -- this stays a
// two-URL onError swap, no @/lib/forms import in this client component),
// then to the "unavailable" text. Same chain shape as RecordArtwork.tsx.
function Artwork({ entry, fallback }: { entry: GuideEntry; fallback: string }) {
  const [stage, setStage] = useState<"artwork" | "sprite" | "none">("artwork");
  const props = { width: 475, height: 475, sizes: "(min-width: 1280px) 200px, (min-width: 640px) 220px, 150px", loading: entry.id === 1 ? ("eager" as const) : ("lazy" as const), className: "h-32 w-32 object-contain sm:h-40 sm:w-40" };
  if (stage === "artwork") return <Image {...props} alt="" src={entry.artwork} onError={() => setStage(entry.spriteFallback ? "sprite" : "none")} />;
  if (stage === "sprite" && entry.spriteFallback) return <Image {...props} alt="" src={entry.spriteFallback} onError={() => setStage("none")} />;
  return <span className="p-4 text-center text-xs text-ink-muted">{fallback}</span>;
}
export function FieldGuide({ entries, gameId, dex, gameName, region }: { entries: GuideEntry[]; gameId: string; dex: PokedexId; gameName: string; region: string }) {
  const c = useTranslations("preview.guide"); const t = useTranslations("types");
  const [query, setQuery] = useState(""); const [type, setType] = useState(""); const [sort, setSort] = useState("number"); const [page, setPage] = useState(1);
  const normalized = query.trim().toLowerCase().replace(/^#/, "");
  const filtered = entries.filter((entry) => (!type || entry.types.includes(type)) && (!normalized || entry.name.includes(normalized) || displayName(entry.name).toLowerCase().includes(normalized) || (/^\d+$/.test(normalized) && (entry.id === Number(normalized) || entry.entryNumber === Number(normalized))))).sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : a.entryNumber - b.entryNumber);
  const pages = Math.max(1, Math.ceil(filtered.length / 12)); const visible = filtered.slice((page - 1) * 12, page * 12); const allTypes = [...new Set(entries.flatMap((entry) => entry.types))].sort();
  function reset() { setQuery(""); setType(""); setSort("number"); setPage(1); }
  return <section aria-label={c("catalog")}>
    <div className="mb-6 rounded-2xl border border-line bg-surface p-5"><p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{c("catalog")}</p><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl xl:text-5xl">{c("title")}</h1><p className="mt-3 text-sm leading-6 text-ink-muted">{gameName} · {entries.length} Pokémon · {region}</p></div>
    <div className="rounded-2xl border border-line bg-surface p-4"><div className="flex flex-col gap-3 xl:flex-row"><input aria-label={c("search")} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder={c("search")} className={`${previewControl} w-full`} /><label className="sr-only" htmlFor="guide-sort">{c("sort")}</label><select id="guide-sort" className={previewControl} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="number">{c("number")}</option><option value="name">{c("name")}</option></select></div><div className="mt-3 flex flex-wrap gap-2"><select aria-label={c("all")} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className={`${previewControl} max-w-full flex-1`}><option value="">{c("all")}</option>{allTypes.map((item) => <option key={item} value={item}>{t(item)}</option>)}</select></div></div>
    <div className="flex min-h-14 items-center justify-between gap-3 text-xs text-ink-muted"><p role="status"><strong className="font-mono text-ink">{String(filtered.length).padStart(3, "0")}</strong> {c("results")} <span className="mx-1">/</span> {region}</p>{(query || type || sort !== "number") && <button onClick={reset} className="min-h-11 px-2 font-medium text-guide-shell underline underline-offset-4">{c("reset")}</button>}</div>
    {visible.length ? <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{visible.map((entry) => <Link key={entry.id} href={`/design-preview/pokemon/${entry.id}?game=${gameId}&dex=${dex}${entry.formSlug !== "base" ? `&form=${entry.formSlug}` : ""}`} aria-label={`${c("select")} ${displayName(entry.name)}`} className="group overflow-hidden rounded-xl border border-line bg-surface text-left transition-shadow hover:border-guide-shell hover:shadow-md"><div className="screen relative flex items-center justify-center px-2 pb-1 pt-5"><span className="absolute left-3 top-3 font-mono text-[11px] text-ink-muted">#{String(entry.entryNumber).padStart(3, "0")}</span><Artwork entry={entry} fallback={c("unavailable")} /></div><div className="p-3 sm:p-4"><h2 className="mb-2 text-base font-semibold capitalize tracking-tight sm:text-lg">{displayName(entry.name)}</h2>{entry.label && <p className="mb-2 text-xs text-ink-muted">{entry.label}</p>}<div className="flex flex-wrap gap-1">{entry.types.map((item) => <TypeBadge key={item} type={item} />)}</div></div></Link>)}</div> : <div className="rounded-xl border border-line bg-surface px-6 py-16 text-center"><h2 className="text-xl font-semibold">{c("empty")}</h2><p className="mt-2 text-sm text-ink-muted">{c("emptyHint")}</p><button onClick={reset} className="mt-5 min-h-11 rounded-lg bg-brand px-5 text-sm font-semibold text-white">{c("reset")}</button></div>}
    {pages > 1 && <nav aria-label={c("page")} className="mt-6 flex items-center justify-between gap-2 text-xs"><button disabled={page === 1} onClick={() => setPage(page - 1)} className={`${previewControl} disabled:opacity-40`}>← {c("previous")}</button><span className="text-ink-muted">{c("page")} {page} {c("of")} {pages}</span><button disabled={page === pages} onClick={() => setPage(page + 1)} className={`${previewControl} disabled:opacity-40`}>{c("next")} →</button></nav>}
  </section>;
}
