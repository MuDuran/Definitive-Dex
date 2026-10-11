"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { previewControl } from "./PreviewShell";
import { KANTO_COASTAL_INLET_PATH, KANTO_LANDMASS_PATHS, KANTO_NODES, KANTO_ROUTE_PATHS, nearestKantoRoute, type CatchMapNode } from "@/lib/catch-map-geometry";
import { catchMapAreaLabel, catchMapConditionLabel, catchMapNodeLabel, catchMapPokemonLabel } from "@/lib/catch-map-labels";
import { groupCatchMapSlots } from "@/lib/catch-map-groups";
import { catchMapCarouselContextKey, catchMapCarouselPage, catchMapCarouselPageCount, catchMapCarouselPageItems, catchMapCarouselRange, resetCatchMapCarousel, stepCatchMapCarousel, type CatchMapCarouselScope, type CatchMapCarouselState } from "@/lib/catch-map-carousel";
import { catchMapLocationOnGameChange, firstCatchMapLocation, patchCatchMapQuery, type CatchMapUrlPatch } from "@/lib/catch-map-selection";
import type { CatchMapDataset, CatchMapGameId, CatchMapEncounter } from "@/lib/catch-map-types";
import type { Game } from "@/lib/games";

type Props = {
  dataset?: CatchMapDataset;
  games: { id: CatchMapGameId; game: Game }[];
  initialGame?: CatchMapGameId;
  initialLocation?: string;
  initialArea?: number;
  initialPokemon?: number;
  initialMethod?: string;
  dex: string;
  view?: string;
  focusedPokemon?: number;
  compact?: boolean;
};

type GameName = (id: string) => string;
type PreviewEntry = Pick<CatchMapEncounter, "pokemonId" | "pokemonName" | "sprite">;
type MapTarget = { id: string; node: CatchMapNode };
type PreviewAnchor = { left: number; top: number; below: boolean; anchorY: number };
const WILD_METHODS = new Set(["walk", "old-rod", "good-rod", "super-rod", "surf"]);

function nodeById(id: string | undefined) {
  return KANTO_NODES.find((node) => node.id === id);
}

function routePath(points: readonly (readonly [number, number])[]) {
  return points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x} ${y}`).join(" ");
}

function uniqueSpecies(rows: CatchMapEncounter[]): PreviewEntry[] {
  return [...new Map(rows.map((row) => [row.pokemonId, row])).values()]
    .sort((a, b) => a.pokemonId - b.pokemonId);
}

export function CatchMap({ dataset, games, initialGame, initialLocation, initialArea, initialPokemon, initialMethod, dex, view, focusedPokemon, compact = false }: Props) {
  const mapClipId = useId().replace(/:/g, "");
  const carouselViewportId = `catch-map-carousel-${mapClipId}`;
  const locale = useLocale();
  const c = useTranslations("preview.catchMap");
  const tGames = useTranslations("games");
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedGame, setSelectedGame] = useState<CatchMapGameId | undefined>(initialGame);
  const [selectedLocation, setSelectedLocation] = useState(() => {
    if (initialLocation && nodeById(initialLocation)) return initialLocation;
    const targetPokemon = focusedPokemon ?? initialPokemon;
    return firstCatchMapLocation(dataset?.encounters ?? [], targetPokemon) ?? "viridian-forest";
  });
  const [selectedArea, setSelectedArea] = useState(initialArea);
  const [selectedMethod, setSelectedMethod] = useState(initialMethod ?? "all");
  const [selectedPokemon, setSelectedPokemon] = useState(initialPokemon ?? focusedPokemon);
  const [carouselState, setCarouselState] = useState<CatchMapCarouselState>({ contextKey: "", page: 0 });
  const [previewLocation, setPreviewLocation] = useState<string | undefined>();
  const [previewAnchor, setPreviewAnchor] = useState<PreviewAnchor | undefined>();
  const [focusedTarget, setFocusedTarget] = useState(selectedLocation);
  const [showUnsupported, setShowUnsupported] = useState(Boolean(searchParams.get("game") && !games.some(({ id }) => id === searchParams.get("game"))));
  const pendingQueryRef = useRef<string | null>(null);
  const inFlightQueriesRef = useRef<Set<string>>(new Set());
  const targetRefs = useRef(new Map<string, SVGElement>());
  const previewCardRef = useRef<HTMLDivElement>(null);
  const carouselViewportRef = useRef<HTMLDivElement>(null);
  const observedQuery = searchParams.toString();
  const currentDataset = dataset?.game === selectedGame ? dataset : undefined;

  useEffect(() => {
    const pendingQuery = pendingQueryRef.current;
    if (inFlightQueriesRef.current.has(observedQuery)) {
      if (observedQuery === pendingQuery) pendingQueryRef.current = null;
      return;
    }
    if (pendingQuery !== null) {
      // A route/history change outside this component superseded our pending
      // pushes. Snapshots from older pushes are tracked and ignored above.
      pendingQueryRef.current = null;
      inFlightQueriesRef.current.clear();
    }
  }, [observedQuery]);

  const currentLocation = nodeById(selectedLocation) ?? KANTO_NODES[0];
  const areasAtLocation = currentDataset?.areas.filter((area) => area.nodeId === currentLocation.id) ?? [];
  const actualArea = selectedArea && areasAtLocation.some((area) => area.id === selectedArea) ? selectedArea : undefined;
  const previewNode = nodeById(previewLocation);
  const methods = useMemo(() => [...new Set(currentDataset?.encounters.map((row) => row.method) ?? [])].sort(), [currentDataset]);
  const mapTargets = useMemo<MapTarget[]>(() => {
    const routeTargets = KANTO_ROUTE_PATHS.flatMap((route) => {
      const node = nodeById(route.locationId);
      return node ? [{ id: route.locationId, node }] : [];
    });
    const landmarkTargets = KANTO_NODES.filter((node) => node.kind !== "route").map((node) => ({ id: node.id, node }));
    return [...routeTargets, ...landmarkTargets];
  }, []);
  const mapTargetIds = useMemo(() => new Set(mapTargets.map(({ id }) => id)), [mapTargets]);
  const focusedNodes = useMemo(() => new Set((currentDataset?.encounters ?? []).filter((row) => row.pokemonId === selectedPokemon).map((row) => row.nodeId)), [currentDataset, selectedPokemon]);

  const filteredEncounters = useMemo(() => (currentDataset?.encounters ?? []).filter((row) =>
    row.nodeId === currentLocation.id &&
    (actualArea === undefined || row.areaId === actualArea) &&
    (selectedMethod === "all" || row.method === selectedMethod) &&
    (selectedPokemon === undefined || row.pokemonId === selectedPokemon)
  ), [currentDataset, currentLocation.id, actualArea, selectedMethod, selectedPokemon]);
  const species = useMemo(() => uniqueSpecies(filteredEncounters), [filteredEncounters]);
  const encounterCount = useMemo(() => (currentDataset?.encounters ?? []).filter((row) => row.nodeId === currentLocation.id && (actualArea === undefined || row.areaId === actualArea) && (selectedMethod === "all" || row.method === selectedMethod)).length, [currentDataset, currentLocation.id, actualArea, selectedMethod]);
  const choiceNode = previewNode ?? currentLocation;
  const choiceSpecies = useMemo(() => uniqueSpecies((currentDataset?.encounters ?? []).filter((row) => row.nodeId === choiceNode.id && (selectedMethod === "all" || row.method === selectedMethod))), [currentDataset, choiceNode.id, selectedMethod]);
  const previewSpecies = choiceSpecies.slice(0, 4);
  const groupsBySpecies = useMemo(() => {
    const grouped = new Map<number, CatchMapEncounter[]>();
    for (const row of filteredEncounters) grouped.set(row.pokemonId, [...(grouped.get(row.pokemonId) ?? []), row]);
    return grouped;
  }, [filteredEncounters]);
  const carouselScope = { game: selectedGame ?? "", location: currentLocation.id, area: actualArea, method: selectedMethod, pokemon: selectedPokemon } satisfies CatchMapCarouselScope;
  const carouselContextKey = catchMapCarouselContextKey(carouselScope);
  const carouselPage = catchMapCarouselPage(carouselState, carouselContextKey, species.length);
  const carouselPageCount = catchMapCarouselPageCount(species.length);
  const speciesOnPage = catchMapCarouselPageItems(species, carouselPage);
  const carouselRange = catchMapCarouselRange(carouselPage, species.length);

  useEffect(() => {
    if (carouselViewportRef.current) carouselViewportRef.current.scrollTop = 0;
  }, [carouselContextKey, carouselPage]);

  function resetCarouselFor(overrides: Partial<CatchMapCarouselScope> = {}) {
    setCarouselState(resetCatchMapCarousel({ ...carouselScope, ...overrides }));
  }

  function navigateCarousel(direction: -1 | 1) {
    setCarouselState((current) => stepCatchMapCarousel(current, carouselContextKey, species.length, direction));
  }

  function writeUrl(next: CatchMapUrlPatch) {
    const baseQuery = pendingQueryRef.current ?? observedQuery;
    if (pendingQueryRef.current === null) inFlightQueriesRef.current.add(baseQuery);
    const nextQuery = patchCatchMapQuery(baseQuery, next, dex, view);
    if (nextQuery === baseQuery) return;
    pendingQueryRef.current = nextQuery;
    inFlightQueriesRef.current.add(nextQuery);
    while (inFlightQueriesRef.current.size > 16) {
      const oldest = inFlightQueriesRef.current.values().next().value;
      if (oldest === undefined || oldest === pendingQueryRef.current) break;
      inFlightQueriesRef.current.delete(oldest);
    }
    router.push(`${pathname}${nextQuery ? `?${nextQuery}` : ""}`, { scroll: false });
  }

  function selectLocation(nodeId: string) {
    setSelectedLocation(nodeId);
    setFocusedTarget(nodeId);
    setSelectedArea(undefined);
    setPreviewLocation(undefined);
    resetCarouselFor({ location: nodeId, area: undefined });
    writeUrl({ location: nodeId, area: -1, ...(selectedPokemon === undefined ? { pokemon: -1 } : {}) });
  }

  function selectGame(gameId: CatchMapGameId) {
    setSelectedGame(gameId);
    setShowUnsupported(false);
    setSelectedArea(undefined);
    const nextMethod = methods.includes(selectedMethod) ? selectedMethod : "all";
    setSelectedMethod(nextMethod);
    const location = catchMapLocationOnGameChange({ datasetLoaded: Boolean(currentDataset), initialLocation, selectedLocation });
    resetCarouselFor({ game: gameId, location: location ?? selectedLocation, area: undefined, method: nextMethod });
    writeUrl({ game: gameId, location, area: -1, method: nextMethod, ...(selectedPokemon === undefined ? { pokemon: -1 } : { pokemon: selectedPokemon }) });
  }

  useEffect(() => {
    function syncFromHistory() {
      pendingQueryRef.current = null;
      inFlightQueriesRef.current.clear();
      const params = new URLSearchParams(window.location.search);
      const nextGame = params.get("game");
      const supported = games.some(({ id }) => id === nextGame);
      setSelectedGame(supported ? nextGame as CatchMapGameId : undefined);
      setShowUnsupported(Boolean(nextGame && !supported));
      const nextLocation = params.get("location");
      const fallbackLocation = firstCatchMapLocation(currentDataset?.encounters ?? [], focusedPokemon) ?? "viridian-forest";
      const resolvedLocation = nodeById(nextLocation ?? undefined) ? nextLocation! : fallbackLocation;
      setSelectedLocation(resolvedLocation);
      setFocusedTarget(resolvedLocation);
      const nextArea = Number(params.get("area"));
      const resolvedArea = Number.isInteger(nextArea) && currentDataset?.areas.some((area) => area.id === nextArea && area.nodeId === resolvedLocation) ? nextArea : undefined;
      setSelectedArea(resolvedArea);
      const nextPokemon = Number(params.get("pokemon"));
      const validPokemon = Number.isInteger(nextPokemon) && nextPokemon > 0 && nextPokemon <= 151;
      const resolvedPokemon = params.has("pokemon") ? (validPokemon ? nextPokemon : undefined) : focusedPokemon;
      setSelectedPokemon(resolvedPokemon);
      const nextMethod = params.get("method");
      const resolvedMethod = nextMethod && (nextMethod === "all" || methods.includes(nextMethod)) ? nextMethod : "all";
      setSelectedMethod(resolvedMethod);
      setCarouselState(resetCatchMapCarousel({ game: supported ? nextGame! : "", location: resolvedLocation, area: resolvedArea, pokemon: resolvedPokemon, method: resolvedMethod }));
      setPreviewLocation(undefined);
    }
    window.addEventListener("popstate", syncFromHistory);
    return () => window.removeEventListener("popstate", syncFromHistory);
  }, [currentDataset, focusedPokemon, games, methods]);

  function commitNode(nodeId: string) {
    if (!mapTargetIds.has(nodeId)) return;
    selectLocation(nodeId);
  }

  function focusDirectionalTarget(event: KeyboardEvent<SVGElement>, target: MapTarget) {
    const direction = event.key;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(direction)) return;
    event.preventDefault();
    const candidates = mapTargets.flatMap((candidate) => {
      if (candidate.id === target.id) return [];
      const dx = candidate.node.x - target.node.x;
      const dy = candidate.node.y - target.node.y;
      const forward = direction === "ArrowRight" ? dx > 0.08
        : direction === "ArrowLeft" ? dx < -0.08
          : direction === "ArrowDown" ? dy > 0.08 : dy < -0.08;
      if (!forward) return [];
      const primary = direction === "ArrowLeft" || direction === "ArrowRight" ? Math.abs(dx) : Math.abs(dy);
      const secondary = direction === "ArrowLeft" || direction === "ArrowRight" ? Math.abs(dy) : Math.abs(dx);
      return [{ candidate, score: primary + secondary * 1.4 }];
    }).sort((a, b) => a.score - b.score);
    const next = candidates[0]?.candidate ?? mapTargets.find((candidate) => candidate.id !== target.id);
    if (!next) return;
    setFocusedTarget(next.id);
    setPreviewLocation(next.id);
    targetRefs.current.get(next.id)?.focus();
  }

  function handleMapKey(event: KeyboardEvent<SVGElement>, target: MapTarget) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      commitNode(target.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setPreviewLocation(undefined);
      setPreviewAnchor(undefined);
    } else {
      focusDirectionalTarget(event, target);
    }
  }

  function previewAt(x: number, y: number, element: SVGElement) {
    const canvas = element.ownerSVGElement?.closest<HTMLElement>(".catch-map-canvas");
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const narrow = window.matchMedia("(max-width: 640px)").matches;
    const cardWidth = Math.min(narrow ? 300 : 316, bounds.width - (narrow ? 16 : 24));
    const left = Math.max(8 + cardWidth / 2, Math.min(bounds.width - 8 - cardWidth / 2, x));
    const measuredHeight = previewCardRef.current?.getBoundingClientRect().height;
    const estimatedHeight = measuredHeight ?? (narrow ? 198 : 150);
    const availableBelow = bounds.height - y - 14 - estimatedHeight;
    const below = y < estimatedHeight + 22 && availableBelow >= 8;
    const top = below ? Math.min(bounds.height - estimatedHeight - 8, y + 14) : Math.max(estimatedHeight + 8, y - 14);
    setPreviewAnchor({ left, top, below, anchorY: y });
  }

  useEffect(() => {
    const card = previewCardRef.current;
    if (!card || !previewAnchor) return;
    const bounds = card.closest<HTMLElement>(".catch-map-canvas")?.getBoundingClientRect();
    if (!bounds) return;
    const height = card.getBoundingClientRect().height;
    const availableBelow = bounds.height - previewAnchor.anchorY - 14 - height;
    const below = previewAnchor.anchorY < height + 22 && availableBelow >= 8;
    const top = below
      ? Math.min(bounds.height - height - 8, previewAnchor.anchorY + 14)
      : Math.max(height + 8, previewAnchor.anchorY - 14);
    setPreviewAnchor((current) => current && (Math.abs(current.top - top) > 1 || current.below !== below) ? { ...current, top, below } : current);
  }, [previewLocation, previewAnchor]);

  function previewFromPointer(event: ReactPointerEvent<SVGElement>) {
    if (event.pointerType === "touch") return;
    const element = event.currentTarget;
    const canvas = element.ownerSVGElement?.closest<HTMLElement>(".catch-map-canvas");
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * 18 - 1;
    const y = (event.clientY - bounds.top) / bounds.height * 18 - 1;
    const nearest = nearestKantoRoute(x, y);
    if (nearest) setPreviewLocation(nearest);
    previewAt(event.clientX - bounds.left, event.clientY - bounds.top, element);
  }

  function previewAtNode(target: MapTarget, element: SVGElement) {
    const canvas = element.ownerSVGElement?.closest<HTMLElement>(".catch-map-canvas");
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    previewAt((target.node.x + 1) / 18 * bounds.width, (target.node.y + 1) / 18 * bounds.height, element);
  }

  function clearPreview() {
    setPreviewLocation(undefined);
    setPreviewAnchor(undefined);
  }

  const gameName: GameName = (id) => tGames(id as never);
  const catchMapParams = new URLSearchParams({ game: selectedGame ?? "red", dex, location: selectedLocation, method: selectedMethod });
  if (actualArea !== undefined) catchMapParams.set("area", String(actualArea));
  if (view) catchMapParams.set("view", view);
  if (selectedPokemon !== undefined) catchMapParams.set("pokemon", String(selectedPokemon));
  const catchMapLink = `/catch-map?${catchMapParams.toString()}`;

  return <section className={`catch-map-explorer ${compact ? "catch-map-explorer--compact" : ""}`}>
    {!compact && <header className="catch-map-page-heading">
      <div className="catch-map-page-copy">
        <p className="catch-map-eyebrow">{c("eyebrow")}</p>
        <h1>{c("title")}</h1>
        <p>{c("intro")}</p>
      </div>
      <label className="catch-map-game-select"><span>{c("game")}</span><select className={previewControl} aria-label={c("game")} value={selectedGame ?? ""} onChange={(event) => selectGame(event.target.value as CatchMapGameId)}>
        <option value="" disabled>{c("chooseGame")}</option>{games.map(({ id }) => <option key={id} value={id}>{gameName(id)}</option>)}
      </select></label>
    </header>}

    {!currentDataset || !selectedGame || showUnsupported ? <div className="catch-map-coverage-choice">
      <h2>{c("coverageTitle")}</h2><p>{c("coverageText")}</p>
      {selectedGame && dataset && dataset.game !== selectedGame && <p className="catch-map-updating" role="status" aria-live="polite">{c("updatingGame", { game: gameName(selectedGame) })}</p>}
      <div className="catch-map-game-options">{games.map(({ id }) => <button key={id} type="button" onClick={() => selectGame(id)}>{gameName(id)}</button>)}</div>
    </div> : <>
      {compact && <div className="catch-map-compact-heading"><span className="catch-map-eyebrow">{c("eyebrow")}</span><span>{gameName(selectedGame)}</span></div>}
      <label className="catch-map-location-select"><span>{c("locationList")}</span><select className={previewControl} aria-label={c("locationList")} value={selectedLocation} onChange={(event) => selectLocation(event.target.value)}>
        {KANTO_NODES.map((node) => <option key={node.id} value={node.id}>{catchMapNodeLabel(node, locale)}</option>)}
      </select></label>
      <div className={`catch-map-workspace ${compact ? "catch-map-workspace--compact" : ""}`}>
      <div className="catch-map-map-stage">
        <div className="catch-map-map-frame">
        <div className="catch-map-titlebar" aria-live="polite">
          <span className="catch-map-titlebar-mark" aria-hidden="true">{c("mapMark")}</span>
          <div><span className="catch-map-titlebar-caption">{c("selectedLabel")}</span><strong>{catchMapNodeLabel(currentLocation, locale)}</strong></div>
          <span className="catch-map-titlebar-region">{c("regionMark")} · {gameName(selectedGame)}</span>
        </div>
        <div className="catch-map-canvas">
          <svg viewBox="-1 -1 18 18" role="group" aria-label={c("mapTitle")} className="catch-map-svg" shapeRendering="crispEdges" preserveAspectRatio="xMidYMid meet">
            <defs><clipPath id={mapClipId}><path d={KANTO_LANDMASS_PATHS[0]} /></clipPath></defs>
            <rect className="catch-map-ocean" x="-1" y="-1" width="18" height="18" />
            {KANTO_LANDMASS_PATHS.map((path, index) => <path key={`land-${index}`} className={index === 0 ? "catch-map-land" : "catch-map-island"} d={path} />)}
            <path className="catch-map-green-patch" clipPath={`url(#${mapClipId})`} d="M1 1 H5 V2 H6 V3 H5 V4 H4 V7 H3 V9 H2 V11 H1 V8 H0 V3 H1 Z" />
            <path className="catch-map-green-patch catch-map-green-patch--east" clipPath={`url(#${mapClipId})`} d="M7 4 H9 V3 H11 V4 H13 V6 H12 V7 H10 V8 H8 V7 H7 Z" />
            <path className="catch-map-coastal-inlet" d={KANTO_COASTAL_INLET_PATH} />
            {KANTO_ROUTE_PATHS.map((route) => {
              const d = routePath(route.points);
              const selected = route.locationId === selectedLocation;
              const previewed = route.locationId === previewLocation;
              const hasFocusedSpecies = focusedNodes.has(route.locationId);
              const node = nodeById(route.locationId)!;
              const label = catchMapNodeLabel(node, locale);
              const active = selected || previewed || hasFocusedSpecies;
              const highlightClass = selected || previewed ? "catch-map-road-highlight--active" : "catch-map-road-highlight--species";
              return <g key={route.locationId} className="catch-map-route-control">
                <path d={d} className={`catch-map-road-shadow ${route.overWater ? "catch-map-road-shadow--water" : ""}`} />
                <path d={d} className={`catch-map-road ${route.overWater ? "catch-map-road--water" : ""}`} />
                {active && <path d={d} className={`catch-map-road-highlight ${highlightClass}`} />}
                <path
                  ref={(element) => { if (element) targetRefs.current.set(route.locationId, element); else targetRefs.current.delete(route.locationId); }}
                  d={d}
                  role="button"
                  tabIndex={focusedTarget === route.locationId ? 0 : -1}
                  aria-label={label}
                  aria-pressed={selected}
                  className={`catch-map-route-hit ${focusedTarget === route.locationId ? "catch-map-focus-target" : ""}`}
                  onPointerEnter={previewFromPointer}
                  onPointerMove={previewFromPointer}
                  onPointerLeave={clearPreview}
                  onFocus={(event) => { const target = { id: route.locationId, node }; setFocusedTarget(route.locationId); setPreviewLocation(route.locationId); previewAtNode(target, event.currentTarget); }}
                  onBlur={(event) => { if (!event.currentTarget.ownerSVGElement?.contains(event.relatedTarget as Node | null)) clearPreview(); }}
                  onClick={(event) => {
                    const svg = event.currentTarget.ownerSVGElement;
                    const bounds = svg?.getBoundingClientRect();
                    const nearest = event.detail > 0 && bounds
                      ? nearestKantoRoute((event.clientX - bounds.left) / bounds.width * 18 - 1, (event.clientY - bounds.top) / bounds.height * 18 - 1)
                      : route.locationId;
                    if (nearest) commitNode(nearest);
                  }}
                  onKeyDown={(event) => handleMapKey(event, { id: route.locationId, node })}
                ><title>{label}</title></path>
              </g>;
            })}
            {KANTO_NODES.filter((node) => node.kind !== "route").map((node) => {
              const selected = node.id === selectedLocation;
              const previewed = node.id === previewLocation;
              const focused = focusedTarget === node.id;
              const city = node.kind === "city";
              const controlTarget = { id: node.id, node };
              return <g
                key={node.id}
                ref={(element) => { if (element) targetRefs.current.set(node.id, element); else targetRefs.current.delete(node.id); }}
                role="button"
                tabIndex={focused ? 0 : -1}
                aria-label={catchMapNodeLabel(node, locale)}
                aria-pressed={selected}
                className={`catch-map-landmark ${city ? "catch-map-landmark--city" : "catch-map-landmark--site"} ${selected ? "is-selected" : ""} ${previewed ? "is-previewed" : ""} ${focused ? "catch-map-focus-target" : ""} ${focusedNodes.has(node.id) ? "has-focused-species" : ""}`}
                onPointerEnter={(event) => { if (event.pointerType !== "touch") { setPreviewLocation(node.id); previewAtNode(controlTarget, event.currentTarget); } }}
                onPointerLeave={clearPreview}
                onFocus={(event) => { setFocusedTarget(node.id); setPreviewLocation(node.id); previewAtNode(controlTarget, event.currentTarget); }}
                onBlur={(event) => { if (!event.currentTarget.ownerSVGElement?.contains(event.relatedTarget as Node | null)) clearPreview(); }}
                onClick={() => commitNode(node.id)}
                onKeyDown={(event) => handleMapKey(event, controlTarget)}
                transform={`translate(${node.x} ${node.y})`}
              >
                <title>{catchMapNodeLabel(node, locale)}</title>
                <rect className="catch-map-landmark-hit" x={city ? -0.48 : -0.38} y={city ? -0.48 : -0.38} width={city ? 0.96 : 0.76} height={city ? 0.96 : 0.76} />
                {city ? <>
                  <rect className="catch-map-city-shadow" x="-0.34" y="-0.34" width="0.68" height="0.68" />
                  <rect className="catch-map-city-tile" x="-0.27" y="-0.27" width="0.54" height="0.54" />
                  <rect className="catch-map-city-center" x="-0.12" y="-0.12" width="0.24" height="0.24" />
                </> : <>
                  <rect className="catch-map-site-shadow" x="-0.27" y="-0.27" width="0.54" height="0.54" />
                  <rect className="catch-map-site-tile" x="-0.2" y="-0.2" width="0.4" height="0.4" />
                  <rect className="catch-map-site-center" x="-0.07" y="-0.07" width="0.14" height="0.14" />
                </>}
                {selected && <>
                  <path className="catch-map-selection-shadow" d={city ? "M-.49 -.28 V-.49 H-.28 M.28 -.49 H.49 V-.28 M.49 .28 V.49 H.28 M-.28 .49 H-.49 V.28" : "M-.41 -.22 V-.41 H-.22 M.22 -.41 H.41 V-.22 M.41 .22 V.41 H.22 M-.22 .41 H-.41 V.22"} />
                  <path className="catch-map-selection-brackets" d={city ? "M-.49 -.28 V-.49 H-.28 M.28 -.49 H.49 V-.28 M.49 .28 V.49 H.28 M-.28 .49 H-.49 V.28" : "M-.41 -.22 V-.41 H-.22 M.22 -.41 H.41 V-.22 M.41 .22 V.41 H.22 M-.22 .41 H-.41 V.22"} />
                </>}
              </g>;
            })}
          </svg>

          {previewNode && <div ref={previewCardRef} className={`catch-map-hover-card ${previewAnchor?.below ? "is-below" : ""}`} style={previewAnchor ? { left: previewAnchor.left, top: previewAnchor.top } : undefined} aria-live="polite" aria-atomic="true">
            <span className="catch-map-hover-eyebrow">{c("previewLabel")}</span>
            <strong>{catchMapNodeLabel(previewNode, locale)}</strong>
            {previewSpecies.length > 0 ? <div className="catch-map-hover-species">
              {previewSpecies.map((entry) => <span key={entry.pokemonId} className="catch-map-hover-mon">
                {entry.sprite && <Image src={entry.sprite} alt="" width={52} height={52} unoptimized loading="lazy" />}
                <span>{catchMapPokemonLabel(entry.pokemonName)}</span>
              </span>)}
              {choiceSpecies.length > previewSpecies.length && <span className="catch-map-hover-more">+{choiceSpecies.length - previewSpecies.length}</span>}
            </div> : <span className="catch-map-hover-empty">{c("emptyTitle")}</span>}
          </div>}
          <span className="catch-map-corner-mark" aria-hidden="true">{c("northMark")}</span>
        </div>
      </div>
      </div>

      <div className="catch-map-instructions"><span>{c("schematicLabel")}</span><span>{c("mapLegend")}</span></div>
      <section className="catch-map-roster" aria-labelledby="catch-map-roster-title">
        <div className="catch-map-roster-heading">
          <div><p className="catch-map-roster-eyebrow">{c("rosterEyebrow")}</p><h2 id="catch-map-roster-title">{catchMapNodeLabel(currentLocation, locale)}</h2><p>{encounterCount} {c("sourceSlots")}</p></div>
          <div className="catch-map-filters">
            {areasAtLocation.length > 1 && <label><span>{c("area")}</span><select className={previewControl} aria-label={c("area")} value={actualArea ?? ""} onChange={(event) => { const id = Number(event.target.value); setSelectedArea(id || undefined); resetCarouselFor({ area: id || undefined }); writeUrl({ area: id || -1 }); }}>
              <option value="">{c("allAreas")}</option>{areasAtLocation.map((area) => <option key={area.id} value={area.id}>{catchMapAreaLabel(area, locale)}</option>)}
            </select></label>}
            <label><span>{c("method")}</span><select className={previewControl} aria-label={c("method")} value={selectedMethod} onChange={(event) => { setSelectedMethod(event.target.value); resetCarouselFor({ method: event.target.value }); writeUrl({ method: event.target.value }); }}>
              <option value="all">{c("allMethods")}</option>{methods.map((method) => <option key={method} value={method}>{c(`methods.${method}` as never)}</option>)}
            </select></label>
          </div>
        </div>
        {selectedPokemon !== undefined && <div className="catch-map-focused-filter"><span>{c("focusedSpecies")}: #{String(selectedPokemon).padStart(3, "0")}</span><button type="button" onClick={() => { setSelectedPokemon(undefined); resetCarouselFor({ pokemon: undefined }); writeUrl({ pokemon: -1 }); }}>{c("clearSpecies")}</button></div>}
        {carouselRange && <div className="catch-map-carousel-controls">
          <span className="catch-map-carousel-position" aria-live="polite" aria-atomic="true">{c("pokemonRange", { start: carouselRange.start, end: carouselRange.end, count: species.length })} <span aria-hidden="true">·</span> {c("pageIndicator", { page: carouselPage + 1, pages: carouselPageCount })}</span>
          {carouselPageCount > 1 && <nav className="catch-map-carousel-navigation" aria-label={c("carouselLabel")}>
            <button type="button" aria-controls={carouselViewportId} disabled={carouselPage === 0} onClick={() => navigateCarousel(-1)}><span aria-hidden="true">←</span> {c("previousPage")}</button>
            <button type="button" aria-controls={carouselViewportId} disabled={carouselPage >= carouselPageCount - 1} onClick={() => navigateCarousel(1)}>{c("nextPage")} <span aria-hidden="true">→</span></button>
          </nav>}
        </div>}
        <div id={carouselViewportId} ref={carouselViewportRef} className="catch-map-carousel-viewport" tabIndex={species.length > 0 ? 0 : undefined} aria-label={c("carouselLabel")}>
        <div className="catch-map-species-grid">
          {species.length ? speciesOnPage.map((entry) => {
            const groups = groupCatchMapSlots(groupsBySpecies.get(entry.pokemonId) ?? []);
            const selected = selectedPokemon === entry.pokemonId;
            return <article key={entry.pokemonId} className={`catch-map-species-card ${selected ? "is-focused" : ""}`}>
              <button type="button" className="catch-map-species-select" aria-pressed={selected} onClick={() => { setSelectedPokemon(entry.pokemonId); resetCarouselFor({ pokemon: entry.pokemonId }); writeUrl({ pokemon: entry.pokemonId }); }}>
                {entry.sprite ? <Image src={entry.sprite} alt="" width={56} height={56} unoptimized loading="lazy" className="catch-map-card-sprite" /> : <span className="catch-map-card-sprite-placeholder" aria-hidden="true" />}
                <span className="catch-map-card-name"><strong>{catchMapPokemonLabel(entry.pokemonName)}</strong><small>#{String(entry.pokemonId).padStart(3, "0")}</small></span>
              </button>
              <div className="catch-map-encounter-groups">
                {groups.map((group) => {
                  const area = currentDataset.areas.find((item) => item.id === group.areaId);
                  const level = group.minLevel === group.maxLevel ? c("level", { level: group.minLevel }) : c("levelRange", { min: group.minLevel, max: group.maxLevel });
                  const conditions = group.conditions.map((condition) => catchMapConditionLabel(condition, locale, (key) => c(`conditions.${key}` as never))).join(", ");
                  const areaLabel = areasAtLocation.length > 1 && actualArea === undefined && area ? `${catchMapAreaLabel(area, locale)} · ` : "";
                  return <p key={`${group.areaId}-${group.method}-${group.conditions.join(",")}`}>
                    <span>{areaLabel}{c(`methods.${group.method}` as never)}</span>
                    <span>{level}{WILD_METHODS.has(group.method) ? ` · ${c("slotChance", { chance: group.chance })}` : ""}</span>
                    {conditions && <small>{conditions}</small>}
                    {group.slots.length > 1 && <small>{c("sourceSlotCount", { count: group.slots.length })}</small>}
                  </p>;
                })}
              </div>
              <Link href={`/pokemon/${entry.pokemonId}?game=${currentDataset.game}&dex=${dex}${view ? `&view=${view}` : ""}`} className="catch-map-details-link">{c("details")}</Link>
            </article>;
          }) : <div className="catch-map-empty-roster"><h3>{c("emptyTitle")}</h3><p>{c("emptyText")}</p></div>}
        </div>
        </div>
        <p className="catch-map-chance-note">{c("chanceNote")}</p>
        {selectedPokemon !== undefined && <Link href={catchMapLink} className="catch-map-full-map-link">{c("openFullMap")} →</Link>}
      </section>
      </div>
      <div className="catch-map-coverage-foot">
        <p>{c("coverageNote", { recorded: currentDataset.coveredSpecies.length, total: 151 })}</p>
        {!compact && <button type="button" onClick={() => { setSelectedLocation("viridian-forest"); setFocusedTarget("viridian-forest"); setSelectedArea(undefined); setSelectedPokemon(undefined); setSelectedMethod("all"); setPreviewLocation(undefined); resetCarouselFor({ location: "viridian-forest", area: undefined, pokemon: undefined, method: "all" }); writeUrl({ location: "viridian-forest", area: -1, pokemon: -1, method: "all" }); }}>{c("reset")}</button>}
      </div>
      <details className="catch-map-source-details"><summary>{c("sourceDetails")}</summary><p>{c("sourceNote")}</p></details>
    </>}
  </section>;
}
