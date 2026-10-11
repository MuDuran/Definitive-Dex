import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { CatchMap } from "@/components/design-preview/CatchMap";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";
import { catchMapDataset, catchMapGames, isCatchMapGame } from "@/lib/catch-map";

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({ params }: PreviewPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "preview.catchMap" });
  return { title: t("title"), description: t("intro") };
}

export default async function CatchMapPage({ params, searchParams }: PreviewPageProps) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  if (query.form !== undefined) {
    const canonicalParams = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key === "form") continue;
      for (const item of Array.isArray(value) ? value : [value]) if (item !== undefined) canonicalParams.append(key, item);
    }
    const canonicalQuery = canonicalParams.toString();
    redirect(`/${locale}/catch-map${canonicalQuery ? `?${canonicalQuery}` : ""}`);
  }
  const rawGame = first(query.game);
  const gameId = isCatchMapGame(rawGame) ? rawGame : undefined;
  const game = gameId ? catchMapGames().find((item) => item.id === gameId)?.game : undefined;
  const requestedDex = game ? previewContext({ game: game.id, dex: query.dex }).dex : "kanto";
  const validNode = first(query.location);
  const validArea = Number(first(query.area));
  const validPokemon = Number(first(query.pokemon));
  const validMethod = first(query.method);
  const rawView = first(query.view);
  const selectedView = rawView === "national" || rawView === "compatible" || rawView === "regional" ? rawView : undefined;
  const preserve = Object.entries(query).flatMap(([key, value]) => {
    if (!(["game", "dex", "view", "pokemon", "location", "area", "method"] as string[]).includes(key)) return [];
    const item = first(value);
    return item === undefined ? [] : [[key, item]];
  });
  const preserveQuery = preserve.length ? `?${new URLSearchParams(preserve as [string, string][]).toString()}` : "";
  const t = await getTranslations("preview.catchMap");
  const dataset = gameId ? catchMapDataset(gameId) : undefined;
  const selectedMethod = validMethod === "all" || dataset?.encounters.some((row) => row.method === validMethod) ? validMethod : undefined;
  const selectedPokemon = Number.isInteger(validPokemon) && validPokemon > 0 && validPokemon <= 151 ? validPokemon : undefined;
  const selectedArea = Number.isInteger(validArea) && validArea > 0 && dataset?.areas.some((area) => area.id === validArea) ? validArea : undefined;
  const mapProps = {
    dataset,
    games: catchMapGames(),
    initialGame: gameId,
    initialLocation: validNode,
    initialArea: selectedArea,
    initialPokemon: selectedPokemon,
    initialMethod: selectedMethod,
    dex: requestedDex,
    view: selectedView,

  };
  return <PreviewShell game={game} dex={requestedDex} view={selectedView} preserveQuery={preserveQuery}>
    <CatchMap key={`${locale}:${rawGame ?? ""}:${requestedDex}:${selectedView ?? "regional"}:${validNode ?? ""}:${selectedArea ?? ""}:${selectedPokemon ?? ""}:${selectedMethod ?? ""}`} {...mapProps} />
    {dataset && <details className="mt-5 rounded-xl border border-line bg-surface px-4 py-3"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">{t("sourceDetails")}</summary><p className="mt-2 pb-2 text-xs leading-5 text-ink-muted">{t("sourceNote")}</p></details>}
  </PreviewShell>;
}
