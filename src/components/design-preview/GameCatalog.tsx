"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { previewControl } from "./PreviewShell";

// U4 (feedback item 3): one card per version-group PAIR, not per game --
// `gameIds` carries 2 ids for a pair (e.g. ["red", "blue"]), 1 for a
// single (e.g. ["yellow"]). `dex`/`count`/`dexCount` describe the group
// (its games share `gen`, `region` and `pokedexes` -- see game-pairs.ts).
export interface GameSummary { id: string; gameIds: string[]; gen: number; region: string; dex: string; count: number; dexCount: number }

function Cover({ id, fallback, paired }: { id: string; fallback: string; paired?: boolean }) {
  const [failed, setFailed] = useState(false);
  const extension = ["emerald", "diamond", "pearl", "heartgold", "soulsilver"].includes(id) ? "jpg" : "png";
  // A pair card's cover sits in a half-width box (see the `w-1/2` wrapper
  // below), so it needs roughly half the resolution `sizes` asks for --
  // otherwise next/image fetches ~2x the pixels the box can ever show.
  const sizes = paired ? "(min-width: 1280px) 180px, (min-width: 640px) 25vw, 50vw" : "(min-width: 1280px) 360px, (min-width: 640px) 50vw, 100vw";
  return failed ? <div className="flex h-full w-full items-center justify-center px-8 text-center font-mono text-xs text-ink-muted">{fallback}</div> : <Image src={`/game-covers/${id}.${extension}`} alt="" fill sizes={sizes} className="object-contain p-4 transition-transform group-hover:scale-[1.03]" onError={() => setFailed(true)} />;
}

export function GameCatalog({ games }: { games: GameSummary[] }) {
  const t = useTranslations("games");
  const home = useTranslations("home");
  const dexNames = useTranslations("dex.names");
  const p = useTranslations("preview.games");
  const [search, setSearch] = useState("");
  const [gen, setGen] = useState(0);
  const query = search.trim().toLocaleLowerCase();
  const totalVersions = games.reduce((sum, group) => sum + group.gameIds.length, 0);
  const versionsInGen = (item: number) => games.filter((group) => group.gen === item).reduce((sum, group) => sum + group.gameIds.length, 0);
  const filtered = games.filter((group) => (!gen || group.gen === gen) && (!query || `${group.gameIds.map((id) => t(id)).join(" ")} ${home(`region.${group.region}`)}`.toLocaleLowerCase().includes(query)));
  // U5 Part B (wording leftover): `found` now counts CARDS (one per
  // pair/single group, `filtered.length`), not individual game versions --
  // the old `foundVersions` (summing `gameIds.length`) double-counted every
  // paired game, e.g. "2 games found" for one Red & Blue card.
  return <section>
    <div className="mb-6 rounded-2xl border border-line bg-surface p-5 sm:p-6"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{p("eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{p("title")}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{p("subtitle", { count: totalVersions })}</p></div>
    <div className="mb-6 rounded-2xl border border-line bg-surface p-4"><label htmlFor="game-search" className="sr-only">{p("searchLabel")}</label><input id="game-search" type="search" placeholder={p("searchPlaceholder")} value={search} onChange={(event) => setSearch(event.target.value)} className={`${previewControl} w-full`} /><div className="mt-3 flex flex-wrap gap-2">{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((item) => <button key={item} aria-pressed={gen === item} onClick={() => setGen(item)} className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${gen === item ? "border-bezel bg-bezel text-white" : "border-line bg-surface text-ink-muted"}`}>{item ? p("genLabel", { gen: item, count: versionsInGen(item) }) : p("all")}</button>)}</div></div>
    <p role="status" className="mb-4 text-sm text-ink-muted">{p("found", { count: filtered.length })}</p>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filtered.map((group) => <Link key={group.id} href={`/pokedex?game=${group.gameIds[0]}&dex=${group.dex}`} className="group overflow-hidden rounded-2xl border border-line bg-surface transition-shadow hover:border-guide-shell hover:shadow-md"><div className="screen relative flex h-64 items-center justify-center gap-2 overflow-hidden px-5">{group.gameIds.length === 2 ? group.gameIds.map((id) => <div key={id} className="relative h-full w-1/2"><Cover id={id} fallback={p("coverUnavailable")} paired /></div>) : <Cover id={group.gameIds[0]} fallback={p("coverUnavailable")} />}</div><div className="p-5"><h2 className="text-xl font-semibold tracking-tight">{group.gameIds.length === 2 ? p(`pair.${group.id}`) : t(group.gameIds[0])}</h2><p className="mt-2 text-xs text-ink-muted">{dexNames(group.dex)} · {group.count} Pokémon</p><div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-xs"><span className="text-ink-muted">{group.dexCount > 1 ? p("availableDexes", { count: group.dexCount }) : p("regionalDex")}</span><span className="font-semibold text-guide-shell">{p("explore")} →</span></div></div></Link>)}</div>
    {!filtered.length && <div className="rounded-2xl border border-line bg-surface p-10 text-center"><p>{p("notFound")}</p><button className={`${previewControl} mt-4`} onClick={() => { setSearch(""); setGen(0); }}>{p("reset")}</button></div>}
  </section>;
}
