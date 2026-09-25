"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/routing";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import type { DexEntry } from "@/lib/dex";
import { TypeBadge } from "@/components/TypeBadge";
import { previewControl } from "./PreviewShell";

export function AllSpeciesCatalog({ entries, unsupportedNationalGame, notice }: { entries: DexEntry[]; unsupportedNationalGame?: string; notice?: string }) {
  const t = useTranslations("preview.allSpecies");
  const types = useTranslations("types");
  const searchParams = useSearchParams();
  const router = useRouter();
  const search = searchParams.get("q") ?? "";
  const type = searchParams.get("type") ?? "";
  const parsedPage = Number(searchParams.get("page"));
  const requestedPage = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const [searchDraftState, setSearchDraftState] = useState({ search, value: search });
  const searchDraft = searchDraftState.search === search ? searchDraftState.value : search;
  const allTypes = useMemo(() => [...new Set(entries.flatMap((entry) => entry.types))].sort(), [entries]);
  const filtered = entries.filter((entry) => {
    if (type && !entry.types.includes(type)) return false;
    const query = search.trim().toLowerCase().replace(/^#/, "");
    return !query || entry.name.replace(/-/g, " ").includes(query) || entry.name.includes(query) || (/^\d+$/.test(query) && entry.id === Number(query));
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / 24));
  const page = Math.min(requestedPage, pageCount);
  const visible = filtered.slice((page - 1) * 24, page * 24);
  function updateQuery(updates: Record<string, string>, push = true) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    const href = query ? `/pokedex?${query}` : "/pokedex";
    if (push) router.push(href);
    else router.replace(href);
  }
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateQuery({ q: searchDraft.trim(), page: "" });
  }
  return <section className="species-catalog">
    <header className="catalog-intro mb-6 rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <aside className="catalog-dex-display" aria-hidden="true">
        <span className="catalog-dex-label">{t("dexDisplay")}</span>
        <span className="catalog-dex-title">{t("dexTitle")}</span>
        <span className="catalog-dex-total">{String(entries.length).padStart(4, "0")}</span>
      </aside>
      <p className="catalog-eyebrow text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{t("eyebrow")}</p>
      <h1 className="catalog-title mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{t("title")}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{t("description")}</p>
      {unsupportedNationalGame && <p className="mt-4 rounded-lg border border-line-strong bg-sunken p-3 text-sm text-ink-muted" role="status">{t("nationalViewUnavailable", { game: unsupportedNationalGame })}</p>}
      {notice && <p className="mt-4 rounded-lg border border-line-strong bg-sunken p-3 text-sm text-ink-muted" role="status">{notice}</p>}
      <form onSubmit={submitSearch} className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <label className="sr-only" htmlFor="all-species-search">{t("search")}</label>
        <input id="all-species-search" type="search" value={searchDraft} onChange={(event) => setSearchDraftState({ search, value: event.target.value })} placeholder={t("search")} className={previewControl} />
        <label className="sr-only" htmlFor="all-species-type">{t("type")}</label>
        <select id="all-species-type" value={type} onChange={(event) => updateQuery({ type: event.target.value, page: "" })} className={previewControl}>
          <option value="">{t("allTypes")}</option>
          {allTypes.map((item) => <option key={item} value={item}>{types(item)}</option>)}
        </select>
      </form>
      <p className="mt-4 text-xs text-ink-muted" role="status">{t("count", { count: filtered.length })}</p>
    </header>
    {visible.length ? <div className="catalog-grid grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{visible.map((entry) => <Link key={entry.id} href={`/pokemon/${entry.id}?gen=9`} aria-label={`${t("view")} ${entry.name.replace(/-/g, " ")}`} className="catalog-card overflow-hidden rounded-xl border border-line bg-surface transition-shadow hover:border-guide-shell">
      <div className="catalog-art screen relative flex justify-center p-4"><span className="catalog-number absolute left-3 top-3 font-mono text-xs text-ink-muted">#{String(entry.id).padStart(3, "0")}</span><Image src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${entry.id}.png`} alt="" width={180} height={180} className="h-32 w-32 object-contain" loading={entry.id < 5 ? "eager" : "lazy"} /></div>
      <div className="catalog-card-copy p-3 sm:p-4"><h2 className="mb-2 text-base font-semibold capitalize">{entry.name.replace(/-/g, " ")}</h2><div className="flex flex-wrap gap-1">{entry.types.map((item) => <TypeBadge key={item} type={item} />)}</div></div>
    </Link>)}</div> : <p className="rounded-xl border border-line bg-surface p-10 text-center text-ink-muted">{t("empty")}</p>}
    {pageCount > 1 && <nav aria-label={t("pagination")} className="mt-6 flex items-center justify-between gap-3"><button type="button" disabled={page === 1} onClick={() => updateQuery({ page: page === 2 ? "" : String(page - 1) })} className={`${previewControl} disabled:opacity-40`}>{t("previous")}</button><span aria-live="polite" className="text-sm text-ink-muted">{t("page", { page, pages: pageCount })}</span><button type="button" disabled={page === pageCount} onClick={() => updateQuery({ page: String(page + 1) })} className={`${previewControl} disabled:opacity-40`}>{t("next")}</button></nav>}
  </section>;
}
