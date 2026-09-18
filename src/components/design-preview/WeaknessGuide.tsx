"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { TypeChart } from "@/components/gen/TypeChart";
import { TypeBadge } from "@/components/TypeBadge";
import { TypeIcon } from "@/components/TypeIcon";
import { typesForGen, effectiveness } from "@/lib/type-chart";
import type { Generation } from "@/lib/games";
import { previewControl } from "./PreviewShell";

export function WeaknessGuide({ gen }: { gen: Generation }) {
  const t = useTranslations("types");
  const p = useTranslations("preview.weakness");
  const types = typesForGen(gen);
  const [first, setFirst] = useState("grass");
  const [second, setSecond] = useState("");
  const results = types.map((type) => ({ type, multiplier: effectiveness(type, first, gen) * (second ? effectiveness(type, second, gen) : 1) }));
  const groups = [
    { label: p("weaknesses"), items: results.filter((item) => item.multiplier > 1) },
    { label: p("resistances"), items: results.filter((item) => item.multiplier > 0 && item.multiplier < 1) },
    { label: p("immunities"), items: results.filter((item) => item.multiplier === 0) },
    { label: p("neutral"), items: results.filter((item) => item.multiplier === 1) }
  ];
  return <section className="min-w-0">
    <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{p("eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{p("title")}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{p("subtitle")}</p>
      <div className="mt-6 grid max-w-xl gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-ink-muted">{p("primaryType")}<span className="relative mt-2 block"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"><TypeIcon type={first} /></span><select value={first} className={`${previewControl} w-full`} style={{ paddingLeft: "2.75rem" }} onChange={(event) => { setFirst(event.target.value); if (second === event.target.value) setSecond(""); }}>{types.map((type) => <option key={type} value={type}>{t(type)}</option>)}</select></span></label><label className="text-xs font-semibold text-ink-muted">{p("secondaryType")}<span className="relative mt-2 block"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"><TypeIcon type={second} /></span><select value={second} className={`${previewControl} w-full`} style={{ paddingLeft: "2.75rem" }} onChange={(event) => setSecond(event.target.value)}><option value="">{p("none")}</option>{types.filter((type) => type !== first).map((type) => <option key={type} value={type}>{t(type)}</option>)}</select></span></label></div>
    </div>
    <div aria-live="polite" className="mt-5 grid gap-4 md:grid-cols-2">{groups.map((group) => <div key={group.label} className="rounded-2xl border border-line bg-surface p-5"><h2 className="mb-4 text-sm font-semibold">{group.label}</h2><div className="flex flex-wrap gap-2">{group.items.length ? group.items.map((item) => <span key={item.type} className="flex items-center gap-2 rounded-lg border border-line bg-sunken p-2"><TypeBadge type={item.type} /><strong className="font-mono text-sm">{item.multiplier}×</strong></span>) : <p className="text-sm text-ink-muted">{p("none")}</p>}</div></div>)}</div>
    <div className="mt-8 rounded-2xl border border-line bg-surface p-5"><h2 className="text-xl font-semibold">{p("chartTitle")}</h2><p className="mt-2 text-sm text-ink-muted">{p("chartNote")}</p></div>
    <TypeChart gen={gen} />
  </section>;
}
