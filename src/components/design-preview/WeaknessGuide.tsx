"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/routing";
import { TypeChart } from "@/components/gen/TypeChart";
import { TypeBadge } from "@/components/TypeBadge";
import { TypeSelect, type TypeSelectOption } from "@/components/TypeSelect";
import { typesForGen, effectiveness } from "@/lib/type-chart";
import type { Game, Generation } from "@/lib/games";
import type { PokedexId } from "@/lib/dex";
import { previewControl } from "./PreviewShell";
import { GameBadge } from "./GameBadge";

export function WeaknessGuide({ game, dex }: { game?: Game; dex?: PokedexId }) {
  const p = useTranslations("preview.weakness");
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const genValues = searchParams.getAll("gen");
  const rawGen = genValues.length === 1 ? genValues[0] : null;
  const selectedGen = rawGen && /^[1-9]$/.test(rawGen) ? Number(rawGen) as Generation : 9;
  const activeGen = game?.gen ?? selectedGen;

  useEffect(() => {
    if (game && dex) {
      const canonical = new URLSearchParams(searchParams.toString());
      canonical.set("game", game.id);
      canonical.set("dex", dex);
      canonical.delete("gen");
      if (canonical.toString() !== searchParams.toString()) {
        router.replace(`${pathname}?${canonical.toString()}`);
      }
      return;
    }
    if (searchParams.has("game") || rawGen !== String(selectedGen)) {
      router.replace(`${pathname}?gen=${selectedGen}`);
    }
  }, [dex, game, pathname, rawGen, router, searchParams, selectedGen]);

  function changeGeneration(raw: string) {
    router.replace(`${pathname}?gen=${Number(raw)}`);
  }

  return <section className="min-w-0">
    <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8"><div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{p("eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{p("title")}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{p("subtitle")}</p></div>{game && dex ? <GameBadge game={game} dex={dex} align="end" /> : <p className="rounded-lg border border-line bg-sunken px-4 py-3 text-sm font-semibold">{p("generationContext", { gen: activeGen })}</p>}</div>
      {!game && <label htmlFor="chart-generation" className="mt-6 block max-w-xs text-xs font-semibold text-ink-muted">{p("generationLabel")}<select id="chart-generation" value={selectedGen} onChange={(event) => changeGeneration(event.target.value)} className={`${previewControl} mt-2 block w-full`}>{Array.from({ length: 9 }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{p("generationOption", { gen: value })}</option>)}</select></label>}
    </div>
    <WeaknessCalculator key={activeGen} gen={activeGen} />
  </section>;
}

function WeaknessCalculator({ gen }: { gen: Generation }) {
  const t = useTranslations("types");
  const p = useTranslations("preview.weakness");
  const types = typesForGen(gen);
  const [first, setFirst] = useState("grass");
  const [second, setSecond] = useState("");
  const results = types.map((type) => ({ type, multiplier: effectiveness(type, first, gen) * (second ? effectiveness(type, second, gen) : 1) }));
  const firstOptions: TypeSelectOption[] = types.map((type) => ({ value: type, label: t(type), type }));
  const secondOptions: TypeSelectOption[] = [{ value: "", label: p("none") }, ...types.filter((type) => type !== first).map((type) => ({ value: type, label: t(type), type }))];
  const groups = [
    { label: p("weaknesses"), items: results.filter((item) => item.multiplier > 1) },
    { label: p("resistances"), items: results.filter((item) => item.multiplier > 0 && item.multiplier < 1) },
    { label: p("immunities"), items: results.filter((item) => item.multiplier === 0) },
    { label: p("neutral"), items: results.filter((item) => item.multiplier === 1) }
  ];

  return <>
    <div className="mt-6 grid max-w-xl gap-3 rounded-2xl border border-line bg-surface p-6 sm:grid-cols-2 sm:p-8"><label className="text-xs font-semibold text-ink-muted" htmlFor="weakness-primary-type">{p("primaryType")}<span className="mt-2 block"><TypeSelect id="weakness-primary-type" value={first} options={firstOptions} ariaLabel={p("primaryType")} className={`${previewControl} flex w-full items-center gap-2`} onChange={(next) => { setFirst(next); if (second === next) setSecond(""); }} /></span></label><label className="text-xs font-semibold text-ink-muted" htmlFor="weakness-secondary-type">{p("secondaryType")}<span className="mt-2 block"><TypeSelect id="weakness-secondary-type" value={second} options={secondOptions} ariaLabel={p("secondaryType")} className={`${previewControl} flex w-full items-center gap-2`} onChange={setSecond} /></span></label></div>
    <div aria-live="polite" className="mt-5 grid gap-4 md:grid-cols-2">{groups.map((group) => <div key={group.label} className="rounded-2xl border border-line bg-surface p-5"><h2 className="mb-4 text-sm font-semibold">{group.label}</h2><div className="flex flex-wrap gap-2">{group.items.length ? group.items.map((item) => <span key={item.type} className="flex items-center gap-2 rounded-lg border border-line bg-sunken p-2"><TypeBadge type={item.type} /><strong className="font-mono text-sm">{item.multiplier}×</strong></span>) : <p className="text-sm text-ink-muted">{p("none")}</p>}</div></div>)}</div>
    <div className="mt-8 rounded-2xl border border-line bg-surface p-5"><h2 className="text-xl font-semibold">{p("chartTitle")}</h2><p className="mt-2 text-sm text-ink-muted">{p("chartNote")}</p></div>
    <TypeChart gen={gen} />
  </>;
}
