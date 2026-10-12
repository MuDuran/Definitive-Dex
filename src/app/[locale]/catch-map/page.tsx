import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PreviewShell } from "@/components/design-preview/PreviewShell";
import { CatchMap } from "@/components/design-preview/CatchMap";
import { previewContext, type PreviewPageProps } from "@/components/design-preview/context";
import { catchMapDataset, catchMapGames, isCatchMapGame } from "@/lib/catch-map";
import { CATCH_MAP_GAME_CONFIG } from "@/lib/catch-map-game-config";
import { catchMapGeometry, catchMapGen3GroupForNode } from "@/lib/catch-map-regions";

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
    if (!(["game", "dex", "view", "pokemon", "location", "area", "method", "region", "islandGroup"] as string[]).includes(key)) return [];
    const item = first(value);
    return item === undefined ? [] : [[key, item]];
  });
  const preserveQuery = preserve.length ? `?${new URLSearchParams(preserve as [string, string][]).toString()}` : "";
  const dataset = gameId ? catchMapDataset(gameId) : undefined;
  const rawRegion = first(query.region);
  const locationRegion = dataset?.areas.find((area) => area.nodeId === validNode)?.region;
  const speciesRecord = Number.isInteger(validPokemon) ? dataset?.encounters.find((row) => row.pokemonId === validPokemon) : undefined;
  const speciesRegion = speciesRecord?.region;
  const gameConfig = gameId ? CATCH_MAP_GAME_CONFIG[gameId] : undefined;
  const initialRegion = rawRegion && gameConfig?.regions.includes(rawRegion as import("@/lib/catch-map-types").CatchMapRegion)
    ? rawRegion as import("@/lib/catch-map-types").CatchMapRegion
    : locationRegion && gameConfig?.regions.includes(locationRegion) ? locationRegion : speciesRegion && gameConfig?.regions.includes(speciesRegion) ? speciesRegion : gameConfig?.defaultRegion ?? "kanto";
  const rawIslandGroup = first(query.islandGroup);
  const inferredIslandGroup = catchMapGen3GroupForNode(validNode ?? speciesRecord?.nodeId ?? "");
  const initialIslandGroup: "123"|"45"|"67" = initialRegion === "sevii" ? ["123","45","67"].includes(rawIslandGroup ?? "") ? rawIslandGroup as "123"|"45"|"67" : inferredIslandGroup ?? "123" : "123";
  const validLocation = validNode && gameId && catchMapGeometry(gameId, initialRegion, initialRegion === "sevii" ? initialIslandGroup : undefined).nodes.some((node) => node.id === validNode) ? validNode : undefined;
  const selectedMethod = validMethod === "all" || dataset?.encounters.some((row) => row.method === validMethod && (row.region ?? "kanto") === initialRegion) ? validMethod : undefined;
  const speciesCap = gameId ? CATCH_MAP_GAME_CONFIG[gameId].speciesCap : 151;
  const selectedPokemon = Number.isInteger(validPokemon) && validPokemon > 0 && validPokemon <= speciesCap ? validPokemon : undefined;
  const selectedArea = Number.isInteger(validArea) && validArea > 0 && dataset?.areas.some((area) => area.id === validArea && area.nodeId === validLocation && area.region === initialRegion) ? validArea : undefined;
  const mapProps = {
    dataset,
    games: catchMapGames(),
    initialGame: gameId,
    initialLocation: validLocation,
    initialArea: selectedArea,
    initialPokemon: selectedPokemon,
    initialMethod: selectedMethod,
    initialRegion,
    initialIslandGroup,
    dex: requestedDex,
    view: selectedView,

  };
  return <PreviewShell game={game} dex={requestedDex} view={selectedView} preserveQuery={preserveQuery}>
    <CatchMap key={`${locale}:${rawGame ?? ""}:${requestedDex}:${selectedView ?? "regional"}:${initialRegion}:${initialIslandGroup}:${validLocation ?? ""}:${selectedArea ?? ""}:${selectedPokemon ?? ""}:${selectedMethod ?? ""}`} {...mapProps} />
  </PreviewShell>;
}
