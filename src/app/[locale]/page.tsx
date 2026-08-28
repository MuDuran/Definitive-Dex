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
      <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
        {t("title")}
      </h1>
      <p className="mt-3 max-w-2xl text-zinc-400">{t("subtitle")}</p>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {GENERATIONS.map((gen) => {
          const games = getGamesByGen(gen);
          const def = getDefaultGame(gen);
          return (
            <Link
              key={gen}
              href={`/gen/${gen}?game=${def.id}`}
              className="group flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 transition-colors hover:border-red-600/70 hover:bg-zinc-900"
            >
              <div className="flex items-baseline justify-between">
                <h2 className="text-xl font-semibold text-white">
                  {t(`gen.${gen}`)}
                </h2>
                <span className="text-5xl font-black text-zinc-800 transition-colors group-hover:text-red-600/40">
                  {gen}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium uppercase tracking-widest text-red-500">
                {t(`region.${def.region}`)}
              </p>
              <p className="mt-4 flex-1 text-sm leading-6 text-zinc-400">
                {t(`desc.${gen}`)}
              </p>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {games.map((g) => (
                  <span
                    key={g.id}
                    className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-300"
                  >
                    {tGames(g.id)}
                  </span>
                ))}
              </div>
              <span className="mt-5 text-sm font-semibold text-red-500 group-hover:text-red-400">
                {t("explore")} →
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
