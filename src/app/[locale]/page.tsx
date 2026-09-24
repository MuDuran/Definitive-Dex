import { setRequestLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import type { PreviewPageProps } from "@/components/design-preview/context";

export default async function HomePage({ params }: PreviewPageProps) {
  setRequestLocale((await params).locale);
  const p = await getTranslations("preview.homeHub");
  const common = await getTranslations("common");
  const cards = [
    { key: "pokemon", href: "/pokedex", mark: "№" },
    { key: "games", href: "/games", mark: "◈" },
    { key: "moves", href: "/moves", mark: "✦" },
    { key: "weakness", href: "/type-chart?gen=9", mark: "◉" },
  ] as const;
  return <main className="design-preview min-h-[70vh] text-ink"><section className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-16">
    <div className="mb-8 rounded-3xl border border-line bg-surface p-7 sm:p-10"><p className="text-xs font-bold uppercase tracking-[0.2em] text-guide-shell">{common("brand")}</p><h1 className="mt-3 text-4xl font-black tracking-tight sm:text-6xl">{p("title")}</h1><p className="mt-4 max-w-2xl text-base leading-7 text-ink-muted">{p("subtitle")}</p></div>
    <div className="grid gap-4 sm:grid-cols-2">{cards.map((card) => <Link key={card.key} href={card.href} className="group flex min-h-48 items-center gap-6 rounded-2xl border border-line bg-surface p-6 transition hover:border-guide-shell hover:shadow-lg sm:min-h-56 sm:p-8"><span aria-hidden="true" className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-sunken text-3xl font-black text-guide-shell sm:h-20 sm:w-20 sm:text-4xl">{card.mark}</span><span><span className="block text-2xl font-bold tracking-tight sm:text-3xl">{p(`${card.key}.title`)}</span><span className="mt-2 block text-sm leading-6 text-ink-muted">{p(`${card.key}.description`)}</span><span className="mt-4 block text-sm font-semibold text-guide-shell">{p("open")} →</span></span></Link>)}</div>
  </section></main>;
}
