import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/routing";
import {
  GENERATIONS,
  getGamesByGen,
  getDefaultGame
} from "@/lib/games";

export default async function HomePage(props: PageProps<"/[locale]">) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  const t = await getTranslations("home");
  const tGames = await getTranslations("games");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {t("title")}
        </h1>
        <p className="mt-3 max-w-2xl text-ink-muted">{t("subtitle")}</p>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {GENERATIONS.map((gen) => {
          const games = getGamesByGen(gen);
          const def = getDefaultGame(gen);
          return (
            <Link
              key={gen}
              href={`/gen/${gen}?game=${def.id}`}
              className="group flex flex-col rounded-2xl border border-line bg-surface p-6 shadow-sm transition-shadow hover:border-brand hover:shadow-md"
            >
              <div className="flex items-baseline justify-between">
                <h2 className="text-xl font-semibold text-ink">
                  {t(`gen.${gen}`)}
                </h2>
                <span className="text-5xl font-black text-brand">{gen}</span>
              </div>
              <p className="mt-1 text-sm font-medium uppercase tracking-widest text-brand">
                {t(`region.${def.region}`)}
              </p>
              <p className="mt-4 flex-1 text-sm leading-6 text-ink-muted">
                {t(`desc.${gen}`)}
              </p>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {games.map((g) => (
                  <span
                    key={g.id}
                    className="rounded-full bg-sunken px-2.5 py-0.5 text-xs text-ink-muted"
                  >
                    {tGames(g.id)}
                  </span>
                ))}
              </div>
              <span className="mt-5 text-sm font-semibold text-brand group-hover:text-brand-dark">
                {t("explore")} →
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
