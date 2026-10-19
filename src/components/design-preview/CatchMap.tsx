"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { previewControl } from "./PreviewShell";
import type { CatchMapNode } from "@/lib/catch-map-geometry";
import { catchMapGeometry, catchMapGen3GroupForNode, nearestInteractiveMapPath } from "@/lib/catch-map-regions";
import { catchMapAreaLabel, catchMapConditionLabel, catchMapNodeLabel, catchMapPokemonLabel } from "@/lib/catch-map-labels";
import { groupCatchMapSlots } from "@/lib/catch-map-groups";
import { catchMapCarouselContextKey, catchMapCarouselPage, catchMapCarouselPageCount, catchMapCarouselPageItems, catchMapCarouselRange, resetCatchMapCarousel, stepCatchMapCarousel, type CatchMapCarouselScope, type CatchMapCarouselState } from "@/lib/catch-map-carousel";
import { catchMapDexForGame, catchMapHasAlternativeMethod, catchMapMethodForRegion, firstCatchMapLocation, patchCatchMapQuery, type CatchMapUrlPatch } from "@/lib/catch-map-selection";
import type { CatchMapDataset, CatchMapGameId, CatchMapEncounter, CatchMapRegion } from "@/lib/catch-map-types";
import type { Game } from "@/lib/games";
import { CATCH_MAP_GAME_CONFIG } from "@/lib/catch-map-game-config";

type Props = {
  dataset?: CatchMapDataset;
  games: { id: CatchMapGameId; game: Game }[];
  initialGame?: CatchMapGameId;
  initialLocation?: string;
  initialArea?: number;
  initialPokemon?: number;
  initialMethod?: string;
  initialRegion?: CatchMapRegion;
  initialIslandGroup?: "123"|"45"|"67";
  dex: string;
  view?: string;
  focusedPokemon?: number;
  compact?: boolean;
};

type GameName = (id: string) => string;
type PreviewEntry = Pick<CatchMapEncounter, "pokemonId" | "pokemonName" | "sprite">;
type MapTarget = { type: "location"; id: string; node: CatchMapNode } | { type: "referencePath"; id: string; path: NonNullable<ReturnType<typeof catchMapGeometry>["referencePaths"]>[number] } | { type: "referenceNode"; id: string; node: CatchMapNode };
type PreviewAnchor = { left: number; top: number; below: boolean; anchorY: number };
const WILD_METHODS = new Set(["walk", "old-rod", "good-rod", "super-rod", "surf", "seaweed", "headbutt", "headbutt-low", "headbutt-normal", "headbutt-high", "rock-smash", "bug-contest", "honey-tree", "feebas-tile-fishing", "dark-grass", "grass-spots", "cave-spots", "bridge-spots", "super-rod-spots", "surf-spots", "hidden-grotto", "swarm"]);
const GEN5_DEFAULT_LOCATIONS: Partial<Record<CatchMapGameId, string>> = {
  black: "nuvema-town", white: "nuvema-town", "black-2": "aspertia-city", "white-2": "aspertia-city",
};

function routePath(points: readonly (readonly [number, number])[]) {
  return points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x} ${y}`).join(" ");
}

function uniqueSpecies(rows: CatchMapEncounter[]): PreviewEntry[] {
  return [...new Map(rows.map((row) => [row.pokemonId, row])).values()]
    .sort((a, b) => a.pokemonId - b.pokemonId);
}

export function CatchMap({ dataset, games, initialGame, initialLocation, initialArea, initialPokemon, initialMethod, initialRegion, initialIslandGroup, dex, view, focusedPokemon, compact = false }: Props) {
  const mapClipId = useId().replace(/:/g, "");
  const carouselViewportId = `catch-map-carousel-${mapClipId}`;
  const locale = useLocale();
  const c = useTranslations("preview.catchMap");
  const tGames = useTranslations("games");
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedGame, setSelectedGame] = useState<CatchMapGameId | undefined>(initialGame);
  const defaultRegion: CatchMapRegion = initialRegion ?? (initialGame ? CATCH_MAP_GAME_CONFIG[initialGame].defaultRegion : "kanto");
  const [selectedRegion, setSelectedRegion] = useState<CatchMapRegion>(defaultRegion);
  const [selectedIslandGroup, setSelectedIslandGroup] = useState<"123"|"45"|"67">(initialIslandGroup ?? "123");
  const geometry = useMemo(() => catchMapGeometry(selectedGame, selectedRegion, selectedRegion === "sevii" ? selectedIslandGroup : undefined), [selectedGame, selectedRegion, selectedIslandGroup]);
  const nodes = geometry.nodes;
  const nodeById = (id: string | undefined) => nodes.find((node) => node.id === id);
  const [selectedLocation, setSelectedLocation] = useState(() => {
    if (initialLocation && nodes.some((node) => node.id === initialLocation)) return initialLocation;
    const targetPokemon = focusedPokemon ?? initialPokemon;
    const gameStart = !targetPokemon && selectedGame ? GEN5_DEFAULT_LOCATIONS[selectedGame] : undefined;
    if (gameStart && nodes.some((node) => node.id === gameStart)) return gameStart;
    const speciesLocation = firstCatchMapLocation(dataset?.encounters ?? [], targetPokemon, defaultRegion);
    return speciesLocation && nodes.some((node)=>node.id===speciesLocation) ? speciesLocation : nodes.find((node)=>node.kind==="city")?.id ?? nodes[0]?.id ?? (defaultRegion === "johto" ? "new-bark-town" : "viridian-forest");
  });
  const [selectedArea, setSelectedArea] = useState(initialArea);
  const [selectedMethod, setSelectedMethod] = useState(initialMethod ?? "all");
  const [selectedPokemon, setSelectedPokemon] = useState(initialPokemon ?? focusedPokemon);
  const [carouselState, setCarouselState] = useState<CatchMapCarouselState>({ contextKey: "", page: 0 });
  const [previewLocation, setPreviewLocation] = useState<string | undefined>();
  const [previewReference, setPreviewReference] = useState<string | undefined>();
  const [previewAnchor, setPreviewAnchor] = useState<PreviewAnchor | undefined>();
  const [focusedTarget, setFocusedTarget] = useState(selectedLocation);
  const [activeReference, setActiveReference] = useState<string>();
  const suppressReferenceFocusPreviewRef = useRef<string | undefined>(undefined);
  const [showUnsupported, setShowUnsupported] = useState(Boolean(searchParams.get("game") && !games.some(({ id }) => id === searchParams.get("game"))));
  const pendingQueryRef = useRef<string | null>(null);
  const inFlightQueriesRef = useRef<Set<string>>(new Set());
  const targetRefs = useRef(new Map<string, SVGElement>());
  const previewCardRef = useRef<HTMLDivElement>(null);
  const referenceCardRef = useRef<HTMLDivElement>(null);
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

  const currentLocation = nodeById(selectedLocation) ?? nodes[0];
  const areasAtLocation = currentDataset?.areas.filter((area) => area.nodeId === currentLocation.id && (area.region ?? "kanto") === selectedRegion) ?? [];
  const actualArea = selectedArea && areasAtLocation.some((area) => area.id === selectedArea) ? selectedArea : undefined;
  const previewNode = nodeById(previewLocation);
  const methods = useMemo(() => [...new Set(currentDataset?.encounters.filter((row) => (row.region ?? "kanto") === selectedRegion).map((row) => row.method) ?? [])].sort(), [currentDataset, selectedRegion]);
  const mapTargets = useMemo<MapTarget[]>(() => {
    const routeTargets = geometry.routes.flatMap((route) => {
      const node = nodes.find((item) => item.id === route.locationId);
      return node ? [{ type: "location" as const, id: route.locationId, node }] : [];
    });
    const landmarkTargets = nodes.filter((node) => node.kind !== "route").map((node) => ({ type: "location" as const, id: node.id, node }));
    const referenceNodeTargets = (geometry.referenceNodes ?? []).map((node) => ({ type: "referenceNode" as const, id: node.id, node }));
    const pathTargets = (geometry.referencePaths ?? []).map((path) => ({ type: "referencePath" as const, id: path.id, path }));
    return [...routeTargets, ...landmarkTargets, ...referenceNodeTargets, ...pathTargets];
  }, [geometry, nodes]);
  const mapTargetIds = useMemo(() => new Set(mapTargets.filter((target) => target.type === "location").map(({ id }) => id)), [mapTargets]);
  const focusedNodes = useMemo(() => new Set((currentDataset?.encounters ?? []).filter((row) => row.pokemonId === selectedPokemon && (row.region ?? "kanto") === selectedRegion).map((row) => row.nodeId)), [currentDataset, selectedPokemon, selectedRegion]);

  const regionalRows = useMemo(() => (currentDataset?.encounters ?? []).filter((row) => (row.region ?? "kanto") === selectedRegion), [currentDataset, selectedRegion]);
  const filteredEncounters = useMemo(() => regionalRows.filter((row) =>
    row.nodeId === currentLocation.id &&
    (actualArea === undefined || row.areaId === actualArea) &&
    (selectedMethod === "all" || row.method === selectedMethod) &&
    (selectedPokemon === undefined || row.pokemonId === selectedPokemon)
  ), [regionalRows, currentLocation.id, actualArea, selectedMethod, selectedPokemon]);
  const species = useMemo(() => uniqueSpecies(filteredEncounters), [filteredEncounters]);
  const hasOtherMethodsAtLocation = catchMapHasAlternativeMethod(regionalRows, { location: currentLocation.id, area: actualArea, pokemon: selectedPokemon, method: selectedMethod });
  const encounterCount = useMemo(() => regionalRows.filter((row) => row.nodeId === currentLocation.id && (actualArea === undefined || row.areaId === actualArea) && (selectedMethod === "all" || row.method === selectedMethod)).length, [regionalRows, currentLocation.id, actualArea, selectedMethod]);
  const choiceNode = previewNode ?? currentLocation;
  const choiceSpecies = useMemo(() => regionalRows.filter((row) => row.nodeId === choiceNode.id && (selectedMethod === "all" || row.method === selectedMethod)).filter((row,index,all)=>all.findIndex((item)=>item.pokemonId===row.pokemonId)===index).map((row)=>({pokemonId:row.pokemonId,pokemonName:row.pokemonName,sprite:row.sprite})), [regionalRows, choiceNode.id, selectedMethod]);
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

  useEffect(() => {
    if (!activeReference) return;
    const dismissReference = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        const target = targetRefs.current.get(activeReference);
        if (target && document.activeElement !== target) suppressReferenceFocusPreviewRef.current = activeReference;
        target?.focus();
        setActiveReference(undefined);
        setPreviewReference(undefined);
        setPreviewLocation(undefined);
        setPreviewAnchor(undefined);
      }
    };
    window.addEventListener("keydown", dismissReference);
    return () => window.removeEventListener("keydown", dismissReference);
  }, [activeReference]);

  function resetCarouselFor(overrides: Partial<CatchMapCarouselScope> = {}) {
    setCarouselState(resetCatchMapCarousel({ ...carouselScope, ...overrides }));
  }

  function navigateCarousel(direction: -1 | 1) {
    setCarouselState((current) => stepCatchMapCarousel(current, carouselContextKey, species.length, direction));
  }

  function writeUrl(next: CatchMapUrlPatch, nextDex = dex, nextView = view) {
    const baseQuery = pendingQueryRef.current ?? observedQuery;
    if (pendingQueryRef.current === null) inFlightQueriesRef.current.add(baseQuery);
    const nextQuery = patchCatchMapQuery(baseQuery, next, nextDex, nextView);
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
    setActiveReference(undefined);
    setPreviewReference(undefined);
    setSelectedLocation(nodeId);
    setFocusedTarget(nodeId);
    setSelectedArea(undefined);
    setPreviewLocation(undefined);
    setPreviewAnchor(undefined);
    resetCarouselFor({ location: nodeId, area: undefined });
    writeUrl({ location: nodeId, area: -1, ...(selectedPokemon === undefined ? { pokemon: -1 } : {}) });
  }

  function selectRegion(region: CatchMapRegion) {
    setActiveReference(undefined);
    setPreviewReference(undefined);
    const speciesLocation = firstCatchMapLocation(currentDataset?.encounters ?? [], selectedPokemon, region);
    const nextIslandGroup = region === "sevii" ? catchMapGen3GroupForNode(speciesLocation ?? "") ?? selectedIslandGroup : undefined;
    const nextGeometry = catchMapGeometry(selectedGame, region, nextIslandGroup);
    const location = speciesLocation && nextGeometry.nodes.some((node) => node.id === speciesLocation) ? speciesLocation : nextGeometry.nodes.find((node) => node.kind === "city")?.id ?? nextGeometry.nodes[0].id;
    const nextMethod = catchMapMethodForRegion(selectedMethod, currentDataset?.encounters ?? [], region);
    setSelectedRegion(region);
    setSelectedIslandGroup(nextIslandGroup ?? "123");
    setSelectedMethod(nextMethod);
    setSelectedLocation(location);
    setFocusedTarget(location);
    setSelectedArea(undefined);
    setPreviewLocation(undefined);
    setPreviewAnchor(undefined);
    resetCarouselFor({ location, area: undefined, method: nextMethod });
    writeUrl({ region, location, area: -1, method: nextMethod, islandGroup: nextIslandGroup ?? null });
  }

  function selectIslandGroup(group: "123"|"45"|"67") {
    setActiveReference(undefined);
    setPreviewReference(undefined);
    const nextGeometry = catchMapGeometry(selectedGame, "sevii", group);
    const location = nextGeometry.nodes.some((node) => node.id === selectedLocation) ? selectedLocation : nextGeometry.nodes.find((node) => node.kind === "city")?.id ?? nextGeometry.nodes[0].id;
    setSelectedIslandGroup(group);
    setSelectedLocation(location);
    setFocusedTarget(location);
    setSelectedArea(undefined);
    setPreviewLocation(undefined);
    setPreviewAnchor(undefined);
    resetCarouselFor({ location, area: undefined });
    writeUrl({ islandGroup: group, location, area: -1 });
  }

  function selectGame(gameId: CatchMapGameId) {
    setActiveReference(undefined);
    setPreviewReference(undefined);
    const config = CATCH_MAP_GAME_CONFIG[gameId];
    const nextRegion: CatchMapRegion = config.regions.includes(selectedRegion) ? selectedRegion : config.defaultRegion;
    const nextIslandGroup = nextRegion === "sevii" ? selectedIslandGroup : undefined;
    const nextGeometry = catchMapGeometry(gameId, nextRegion, nextIslandGroup);
    const destinationGame = games.find((item) => item.id === gameId)?.game;
    const nextDex = destinationGame ? catchMapDexForGame(destinationGame.pokedexes, dex) ?? dex : dex;
    setSelectedGame(gameId);
    setSelectedRegion(nextRegion);
    setSelectedIslandGroup(nextIslandGroup ?? "123");
    setShowUnsupported(false);
    setSelectedArea(undefined);
    const nextMethod = "all";
    setSelectedMethod(nextMethod);
    const location = nextGeometry.nodes.some((node) => node.id === selectedLocation) ? selectedLocation : nextGeometry.nodes.find((node) => node.kind === "city")?.id ?? nextGeometry.nodes[0].id;
    const validPokemon = selectedPokemon !== undefined && selectedPokemon <= config.speciesCap ? selectedPokemon : undefined;
    setSelectedLocation(location);
    setFocusedTarget(location);
    setSelectedPokemon(validPokemon);
    resetCarouselFor({ game: gameId, location, area: undefined, method: nextMethod, pokemon: validPokemon });
    writeUrl({ game: gameId, region: nextRegion, location, area: -1, method: nextMethod, islandGroup: nextIslandGroup ?? null, ...(validPokemon === undefined ? { pokemon: -1 } : { pokemon: validPokemon }) }, nextDex);
  }

  useEffect(() => {
    function syncFromHistory() {
      pendingQueryRef.current = null;
      inFlightQueriesRef.current.clear();
      const params = new URLSearchParams(window.location.search);
      const nextGame = params.get("game");
      const supported = games.some(({ id }) => id === nextGame);
      const nextConfig = supported ? CATCH_MAP_GAME_CONFIG[nextGame as CatchMapGameId] : undefined;
      const requestedRegion = params.get("region");
      const requestedIslandGroup = params.get("islandGroup");
      const nextLocation = params.get("location");
      const inferredRegion = currentDataset?.areas.find((area) => area.nodeId === nextLocation)?.region;
      const nextRegion: CatchMapRegion = nextConfig?.regions.includes(requestedRegion as CatchMapRegion) ? requestedRegion as CatchMapRegion : inferredRegion && nextConfig?.regions.includes(inferredRegion) ? inferredRegion : nextConfig?.defaultRegion ?? "kanto";
      const nextIslandGroup: "123"|"45"|"67" = nextRegion === "sevii" && ["123","45","67"].includes(requestedIslandGroup ?? "") ? requestedIslandGroup as "123"|"45"|"67" : "123";
      const nextGeometry = catchMapGeometry(supported ? nextGame as CatchMapGameId : undefined, nextRegion, nextRegion === "sevii" ? nextIslandGroup : undefined);
      setSelectedGame(supported ? nextGame as CatchMapGameId : undefined);
      setSelectedRegion(nextRegion);
      setSelectedIslandGroup(nextIslandGroup);
      setShowUnsupported(Boolean(nextGame && !supported));
      const firstLocation = firstCatchMapLocation(currentDataset?.encounters ?? [], focusedPokemon, nextRegion);
      const fallbackLocation = firstLocation && nextGeometry.nodes.some((node)=>node.id===firstLocation) ? firstLocation : nextGeometry.nodes.find((node)=>node.kind==="city")?.id ?? nextGeometry.nodes[0].id;
      const resolvedLocation = nextGeometry.nodes.some((node) => node.id === nextLocation) ? nextLocation! : fallbackLocation;
      setSelectedLocation(resolvedLocation);
      setFocusedTarget(resolvedLocation);
      const nextArea = Number(params.get("area"));
      const resolvedArea = Number.isInteger(nextArea) && currentDataset?.areas.some((area) => area.id === nextArea && area.nodeId === resolvedLocation && (area.region ?? "kanto") === nextRegion) ? nextArea : undefined;
      setSelectedArea(resolvedArea);
      const nextPokemon = Number(params.get("pokemon"));
      const validPokemon = Number.isInteger(nextPokemon) && nextPokemon > 0 && nextPokemon <= (nextConfig?.speciesCap ?? 151);
      const resolvedPokemon = params.has("pokemon") ? (validPokemon ? nextPokemon : undefined) : focusedPokemon;
      setSelectedPokemon(resolvedPokemon);
      const nextMethod = params.get("method");
      const resolvedMethod = nextMethod && (nextMethod === "all" || (currentDataset?.encounters ?? []).some((row) => row.region === nextRegion && row.method === nextMethod)) ? nextMethod : "all";
      setSelectedMethod(resolvedMethod);
      setCarouselState(resetCatchMapCarousel({ game: supported ? nextGame! : "", location: resolvedLocation, area: resolvedArea, pokemon: resolvedPokemon, method: resolvedMethod }));
      setPreviewLocation(undefined);
      setPreviewReference(undefined);
      setPreviewAnchor(undefined);
      setActiveReference(undefined);
    }
    window.addEventListener("popstate", syncFromHistory);
    return () => window.removeEventListener("popstate", syncFromHistory);
  }, [currentDataset, focusedPokemon, games, methods]);

  function commitNode(nodeId: string) {
    if (!mapTargetIds.has(nodeId)) return;
    selectLocation(nodeId);
  }

  function openReference(referenceId: string) {
    setActiveReference(referenceId);
    setFocusedTarget(referenceId);
    setPreviewLocation(undefined);
    setPreviewAnchor(undefined);
    targetRefs.current.get(referenceId)?.focus();
    setPreviewReference(undefined);
  }

  function clickReferenceNode(event: ReactMouseEvent<SVGGElement>, node: CatchMapNode) {
    const svg = event.currentTarget.ownerSVGElement;
    const matrix = svg?.getScreenCTM();
    const point = event.detail > 0 && matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : undefined;
    if (point) {
      const markerCore = 0.41;
      if (Math.abs(point.x - node.x) <= markerCore && Math.abs(point.y - node.y) <= markerCore) {
        openReference(node.id);
        return;
      }
      const nearest = nearestInteractiveMapPath(geometry.routes, geometry.referencePaths ?? [], point.x, point.y);
      const markerDistance = Math.hypot(point.x - node.x, point.y - node.y);
      if (nearest && nearest.distance < markerDistance) {
        if (nearest.kind === "location") commitNode(nearest.id);
        else openReference(nearest.id);
        return;
      }
    }
    openReference(node.id);
  }

  function clickLandmark(event: ReactMouseEvent<SVGGElement>, node: CatchMapNode) {
    const svg = event.currentTarget.ownerSVGElement;
    const matrix = svg?.getScreenCTM();
    const point = selectedRegion === "unova" && event.detail > 0 && matrix
      ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
      : undefined;
    if (point) {
      const markerCore = node.kind === "city" ? 0.41 : 0.32;
      if (Math.abs(point.x - node.x) <= markerCore && Math.abs(point.y - node.y) <= markerCore) {
        commitNode(node.id);
        return;
      }
      const nearest = nearestInteractiveMapPath(geometry.routes, geometry.referencePaths ?? [], point.x, point.y);
      const markerDistance = Math.hypot(point.x - node.x, point.y - node.y);
      if (nearest && nearest.distance < markerDistance) {
        if (nearest.kind === "location") commitNode(nearest.id);
        else openReference(nearest.id);
        return;
      }
    }
    commitNode(node.id);
  }

  function closeReference() {
    if (activeReference) {
      const target = targetRefs.current.get(activeReference);
      if (target && document.activeElement !== target) suppressReferenceFocusPreviewRef.current = activeReference;
      target?.focus();
    }
    setActiveReference(undefined);
    setPreviewReference(undefined);
    setPreviewLocation(undefined);
    setPreviewAnchor(undefined);
  }

  function focusDirectionalTarget(event: KeyboardEvent<SVGElement>, target: MapTarget) {
    const direction = event.key;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(direction)) return;
    event.preventDefault();
    const candidates = mapTargets.flatMap((candidate) => {
      if (candidate.id === target.id) return [];
      const targetPoint = mapTargetPoint(target);
      const candidatePoint = mapTargetPoint(candidate);
      const dx = candidatePoint[0] - targetPoint[0];
      const dy = candidatePoint[1] - targetPoint[1];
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
    setPreviewLocation(next.type === "location" ? next.id : undefined);
    setPreviewReference(undefined);
    targetRefs.current.get(next.id)?.focus();
  }

  function handleMapKey(event: KeyboardEvent<SVGElement>, target: MapTarget) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (target.type !== "location") openReference(target.id);
      else commitNode(target.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeReference();
      setPreviewLocation(undefined);
      setPreviewReference(undefined);
      setPreviewAnchor(undefined);
    } else {
      focusDirectionalTarget(event, target);
    }
  }

  function mapTargetPoint(target: MapTarget): [number, number] {
    if (target.type !== "referencePath") return [target.node.x, target.node.y];
    const middle = target.path.points[Math.floor(target.path.points.length / 2)];
    return [middle[0], middle[1]];
  }

  function dispatchNearestPath(x: number, y: number, fallbackId?: string) {
    const nearest = selectedRegion === "hoenn" || selectedRegion === "sevii"
      ? fallbackId ? { kind: "location" as const, id: fallbackId } : undefined
      : nearestInteractiveMapPath(geometry.routes, geometry.referencePaths ?? [], x, y);
    if (!nearest) return;
    if (nearest.kind === "location") commitNode(nearest.id);
    else openReference(nearest.id);
  }

  function previewAt(x: number, y: number, element: SVGElement) {
    const canvas = element.ownerSVGElement?.closest<HTMLElement>(".catch-map-canvas");
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const narrow = window.matchMedia("(max-width: 640px)").matches;
    const cardWidth = Math.min(narrow ? 300 : 316, bounds.width - (narrow ? 16 : 24));
    const left = Math.max(8 + cardWidth / 2, Math.min(bounds.width - 8 - cardWidth / 2, x));
    const measuredHeight = (previewCardRef.current ?? referenceCardRef.current)?.getBoundingClientRect().height;
    const estimatedHeight = measuredHeight ?? (narrow ? 198 : 150);
    const availableBelow = bounds.height - y - 14 - estimatedHeight;
    const below = y < estimatedHeight + 22 && availableBelow >= 8;
    const top = below ? Math.min(bounds.height - estimatedHeight - 8, y + 14) : Math.max(estimatedHeight + 8, y - 14);
    setPreviewAnchor({ left, top, below, anchorY: y });
  }

  useEffect(() => {
    const card = previewCardRef.current ?? referenceCardRef.current;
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
  }, [previewLocation, previewReference, previewAnchor]);

  function previewFromPointer(event: ReactPointerEvent<SVGElement>, ownedRouteId?: string) {
    if (event.pointerType === "touch") return;
    const element = event.currentTarget;
    const svg = element.ownerSVGElement;
    const canvas = element.ownerSVGElement?.closest<HTMLElement>(".catch-map-canvas");
    const matrix = svg?.getScreenCTM();
    if (!canvas || !svg || !matrix) return;
    const bounds = canvas.getBoundingClientRect();
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const nearest = selectedRegion === "hoenn" || selectedRegion === "sevii"
      ? ownedRouteId ? { kind: "location" as const, id: ownedRouteId } : undefined
      : nearestInteractiveMapPath(geometry.routes, geometry.referencePaths ?? [], point.x, point.y);
    if (nearest?.kind === "location") {
      setPreviewLocation(nearest.id);
      setPreviewReference(undefined);
    } else {
      setPreviewLocation(undefined);
      setPreviewReference(nearest?.id);
    }
    previewAt(event.clientX - bounds.left, event.clientY - bounds.top, element);
  }

  function previewAtTarget(target: MapTarget, element: SVGElement) {
    const svg = element.ownerSVGElement;
    const canvas = svg?.closest<HTMLElement>(".catch-map-canvas");
    const matrix = svg?.getScreenCTM();
    if (!canvas || !matrix) return;
    const bounds = canvas.getBoundingClientRect();
    const [x, y] = mapTargetPoint(target);
    const point = new DOMPoint(x, y).matrixTransform(matrix);
    previewAt(point.x - bounds.left, point.y - bounds.top, element);
  }

  function previewReferenceAt(referenceId: string, target: MapTarget, element: SVGElement) {
    if (suppressReferenceFocusPreviewRef.current === referenceId) {
      suppressReferenceFocusPreviewRef.current = undefined;
      return;
    }
    setFocusedTarget(referenceId);
    setPreviewLocation(undefined);
    setPreviewReference(referenceId);
    previewAtTarget(target, element);
  }

  function clearPreview() {
    setPreviewLocation(undefined);
    setPreviewReference(undefined);
    setPreviewAnchor(undefined);
  }

  const gameName: GameName = (id) => tGames(id as never);
  const catchMapParams = new URLSearchParams({ game: selectedGame ?? "red", dex, location: selectedLocation, method: selectedMethod });
  catchMapParams.set("region", selectedRegion);
  if (actualArea !== undefined) catchMapParams.set("area", String(actualArea));
  if (view) catchMapParams.set("view", view);
  if (selectedPokemon !== undefined) catchMapParams.set("pokemon", String(selectedPokemon));
  const catchMapLink = `/catch-map?${catchMapParams.toString()}`;
  const displayedReference = activeReference ?? previewReference;
  const activeReferencePath = geometry.referencePaths?.find((path) => path.id === displayedReference);
  const activeReferenceNode = geometry.referenceNodes?.find((node) => node.id === displayedReference);
  const activeReferenceLabel = activeReferencePath
    ? (locale === "pt" ? activeReferencePath.pt : activeReferencePath.en)
    : activeReferenceNode ? catchMapNodeLabel(activeReferenceNode, locale) : undefined;

  return <section className={`catch-map-explorer ${compact ? "catch-map-explorer--compact" : ""}`}>
    {!compact && <header className="catch-map-page-heading">
      <div className="catch-map-page-copy">
        <p className="catch-map-eyebrow">{c("eyebrow")}</p>
        <h1>{c("title")}</h1>
        <p>{c("intro")}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="catch-map-game-select"><span>{c("game")}</span><select className={previewControl} aria-label={c("game")} value={selectedGame ?? ""} onChange={(event) => selectGame(event.target.value as CatchMapGameId)}>
          <option value="" disabled>{c("chooseGame")}</option>{games.map(({ id }) => <option key={id} value={id}>{gameName(id)}</option>)}
        </select></label>
        {selectedGame && CATCH_MAP_GAME_CONFIG[selectedGame].regions.length > 1 && <label className="catch-map-game-select"><span>{c("region")}</span><select className={previewControl} aria-label={c("region")} value={selectedRegion} onChange={(event) => selectRegion(event.target.value as CatchMapRegion)}>
          {CATCH_MAP_GAME_CONFIG[selectedGame].regions.map((region)=><option key={region} value={region}>{c(`regions.${region}` as never)}</option>)}
        </select></label>}
      {selectedGame && selectedRegion === "sevii" && <label className="catch-map-game-select"><span>{c("islandPage")}</span><select className={previewControl} aria-label={c("islandPage")} value={selectedIslandGroup} onChange={(event) => selectIslandGroup(event.target.value as "123"|"45"|"67")}>
        <option value="123">{c("islandGroups.123")}</option><option value="45">{c("islandGroups.45")}</option><option value="67">{c("islandGroups.67")}</option>
      </select></label>}
      </div>
    </header>}

    {!currentDataset || !selectedGame || showUnsupported ? <div className="catch-map-coverage-choice">
      <h2>{c("coverageTitle")}</h2><p>{c("coverageText")}</p>
      {selectedGame && dataset && dataset.game !== selectedGame && <p className="catch-map-updating" role="status" aria-live="polite">{c("updatingGame", { game: gameName(selectedGame) })}</p>}
      <div className="catch-map-game-options">{games.map(({ id }) => <button key={id} type="button" onClick={() => selectGame(id)}>{gameName(id)}</button>)}</div>
    </div> : <>
      {compact && <div className="catch-map-compact-heading"><span className="catch-map-eyebrow">{c("eyebrow")}</span><span>{gameName(selectedGame)} · {c(`regions.${selectedRegion}` as never)}</span></div>}
      <label className="catch-map-location-select"><span>{c("locationList")}</span><select className={previewControl} aria-label={c("locationList")} value={selectedLocation} onChange={(event) => selectLocation(event.target.value)}>
        {nodes.map((node) => <option key={node.id} value={node.id}>{catchMapNodeLabel(node, locale)}</option>)}
      </select></label>
      <div className={`catch-map-workspace ${compact ? "catch-map-workspace--compact" : ""}`}>
      <div className="catch-map-map-stage">
        <div className="catch-map-map-frame">
        <div className="catch-map-titlebar" aria-live="polite">
          <span className="catch-map-titlebar-mark" aria-hidden="true">{geometry.mark}</span>
          <div><span className="catch-map-titlebar-caption">{c("selectedLabel")}</span><strong>{catchMapNodeLabel(currentLocation, locale)}</strong></div>
          <span className="catch-map-titlebar-region">{selectedRegion === "kanto" && CATCH_MAP_GAME_CONFIG[selectedGame].defaultRegion === "johto" ? c(selectedGame === "heartgold" || selectedGame === "soulsilver" ? "regionLabels.kantoGen4" : "regionLabels.kantoGen2") : c(`regionLabels.${selectedRegion}` as never)} · {gameName(selectedGame)}</span>
        </div>
        <div className="catch-map-canvas">
          <svg viewBox={geometry.viewBox} role="group" aria-label={c(`mapTitles.${selectedRegion}` as never)} className="catch-map-svg" shapeRendering="crispEdges" preserveAspectRatio="xMidYMid meet">
            <defs><clipPath id={mapClipId}><path d={geometry.landmasses[0]} fillRule={selectedRegion === "hoenn" ? "evenodd" : undefined} /></clipPath></defs>
            <rect className="catch-map-ocean" x={geometry.viewBox.split(" ")[0]} y={geometry.viewBox.split(" ")[1]} width={geometry.viewBox.split(" ")[2]} height={geometry.viewBox.split(" ")[3]} />
            {geometry.landmasses.map((path, index) => <path key={`land-${index}`} className={index === 0 ? "catch-map-land" : "catch-map-island"} d={path} fillRule={selectedRegion === "hoenn" && index === 0 || selectedRegion === "sinnoh" && index === 2 ? "evenodd" : undefined} />)}
            {!geometry.referenceNodesOnTop && geometry.referenceNodes?.map((node) => <g key={`reference-${node.id}`} aria-hidden="true" className="catch-map-reference-city" transform={`translate(${node.x} ${node.y})`}>
              <rect className="catch-map-city-shadow" x="-0.34" y="-0.34" width="0.68" height="0.68" />
              <rect className="catch-map-city-tile" x="-0.27" y="-0.27" width="0.54" height="0.54" />
              <rect className="catch-map-city-center" x="-0.12" y="-0.12" width="0.24" height="0.24" />
            </g>)}
            {selectedRegion === "kanto" && <>
              <path className="catch-map-green-patch" clipPath={`url(#${mapClipId})`} d="M1 1 H5 V2 H6 V3 H5 V4 H4 V7 H3 V9 H2 V11 H1 V8 H0 V3 H1 Z" />
              <path className="catch-map-green-patch catch-map-green-patch--east" clipPath={`url(#${mapClipId})`} d="M7 4 H9 V3 H11 V4 H13 V6 H12 V7 H10 V8 H8 V7 H7 Z" />
            </>}
            {geometry.inlet && <path className="catch-map-coastal-inlet" d={geometry.inlet} />}
            {geometry.decorativeRoads?.filter((points) => !geometry.referencePaths?.some((referencePath) => referencePath.points === points)).map((points, index) => <g key={`decorative-road-${index}`} aria-hidden="true" className="catch-map-decorative-road">
              <path d={routePath(points)} className="catch-map-road-shadow" />
              <path d={routePath(points)} className="catch-map-road" />
            </g>)}
            {geometry.decorativeWaterways?.filter((points) => !geometry.referencePaths?.some((referencePath) => referencePath.points === points)).map((points, index) => <g key={`decorative-waterway-${index}`} aria-hidden="true" className="catch-map-decorative-waterway">
              <path d={routePath(points)} className="catch-map-road-shadow catch-map-road-shadow--water" />
              <path d={routePath(points)} className="catch-map-road catch-map-road--water" />
            </g>)}
            {geometry.routes.map((route) => {
              const d = [route.points, ...(route.branches ?? [])].map(routePath).join(" ");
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
                  onPointerEnter={(event) => previewFromPointer(event, route.locationId)}
                  onPointerMove={(event) => previewFromPointer(event, route.locationId)}
                  onPointerLeave={clearPreview}
                  onFocus={(event) => { const target = { type: "location" as const, id: route.locationId, node }; setFocusedTarget(route.locationId); setPreviewReference(undefined); setPreviewLocation(route.locationId); previewAtTarget(target, event.currentTarget); }}
                  onBlur={(event) => { if (!event.currentTarget.ownerSVGElement?.contains(event.relatedTarget as Node | null)) clearPreview(); }}
                  onClick={(event) => {
                    const svg = event.currentTarget.ownerSVGElement;
                    const matrix = svg?.getScreenCTM();
                    const point = event.detail > 0 && matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : undefined;
                    if (point) dispatchNearestPath(point.x, point.y, route.locationId);
                    else commitNode(route.locationId);
                  }}
                  onKeyDown={(event) => handleMapKey(event, { type: "location", id: route.locationId, node })}
                ><title>{label}</title></path>
              </g>;
            })}
            {geometry.referencePaths?.map((path) => {
              const label = locale === "pt" ? path.pt : path.en;
              const focused = focusedTarget === path.id;
              const active = activeReference === path.id;
              const d = routePath(path.points);
              return <g key={path.id} className={`catch-map-reference-path${active ? " is-active" : ""}`}>
                <path d={d} className={`catch-map-road-shadow catch-map-reference-path-shadow${path.overWater ? " catch-map-road-shadow--water" : ""}`} />
                <path d={d} className={`catch-map-road catch-map-reference-path-road${path.overWater ? " catch-map-road--water" : ""}`} />
                <path
                  ref={(element) => { if (element) targetRefs.current.set(path.id, element); else targetRefs.current.delete(path.id); }}
                  d={d}
                  role="button"
                  tabIndex={focused ? 0 : -1}
                  aria-label={label}
                  aria-pressed={active}
                  className={`catch-map-reference-path-hit${focused ? " catch-map-focus-target" : ""}`}
                  onFocus={(event) => previewReferenceAt(path.id, { type: "referencePath", id: path.id, path }, event.currentTarget)}
                  onBlur={(event) => { if (!event.currentTarget.ownerSVGElement?.contains(event.relatedTarget as Node | null)) clearPreview(); }}
                  onPointerEnter={(event) => previewFromPointer(event)}
                  onPointerMove={(event) => previewFromPointer(event)}
                  onPointerLeave={clearPreview}
                  onClick={(event) => {
                    const svg = event.currentTarget.ownerSVGElement;
                    const matrix = svg?.getScreenCTM();
                    const point = event.detail > 0 && matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : undefined;
                    if (point) dispatchNearestPath(point.x, point.y);
                    else openReference(path.id);
                  }}
                  onKeyDown={(event) => handleMapKey(event, { type: "referencePath", id: path.id, path })}
                ><title>{label}</title></path>
              </g>;
            })}
            {!geometry.referenceNodesOnTop && geometry.referenceNodes?.map((node) => <g key={`reference-control-${node.id}`} ref={(element) => { if (element) targetRefs.current.set(node.id, element); else targetRefs.current.delete(node.id); }} role="button" tabIndex={focusedTarget === node.id ? 0 : -1} aria-label={catchMapNodeLabel(node, locale)} aria-pressed={activeReference === node.id} className={`catch-map-reference-city catch-map-reference-control${focusedTarget === node.id ? " catch-map-focus-target" : ""}`} transform={`translate(${node.x} ${node.y})`} onPointerEnter={(event) => { if (event.pointerType !== "touch") { suppressReferenceFocusPreviewRef.current = undefined; previewReferenceAt(node.id, { type: "referenceNode", id: node.id, node }, event.currentTarget); } }} onPointerLeave={clearPreview} onFocus={(event) => previewReferenceAt(node.id, { type: "referenceNode", id: node.id, node }, event.currentTarget)} onBlur={(event) => { if (!event.currentTarget.ownerSVGElement?.contains(event.relatedTarget as Node | null)) clearPreview(); }} onClick={(event) => clickReferenceNode(event, node)} onKeyDown={(event) => handleMapKey(event, { type: "referenceNode", id: node.id, node })}>
              <title>{catchMapNodeLabel(node, locale)}</title><rect className="catch-map-reference-city-hit" x="-0.64" y="-0.64" width="1.28" height="1.28" />
            </g>)}
            {geometry.referenceNodesOnTop && geometry.referenceNodes?.map((node) => <g key={`reference-${node.id}`} ref={(element) => { if (element) targetRefs.current.set(node.id, element); else targetRefs.current.delete(node.id); }} role="button" tabIndex={focusedTarget === node.id ? 0 : -1} aria-label={catchMapNodeLabel(node, locale)} aria-pressed={activeReference === node.id} className={`catch-map-reference-city${focusedTarget === node.id ? " catch-map-focus-target" : ""}`} transform={`translate(${node.x} ${node.y})`} onPointerEnter={(event) => { if (event.pointerType !== "touch") { suppressReferenceFocusPreviewRef.current = undefined; previewReferenceAt(node.id, { type: "referenceNode", id: node.id, node }, event.currentTarget); } }} onPointerLeave={clearPreview} onFocus={(event) => previewReferenceAt(node.id, { type: "referenceNode", id: node.id, node }, event.currentTarget)} onBlur={(event) => { if (!event.currentTarget.ownerSVGElement?.contains(event.relatedTarget as Node | null)) clearPreview(); }} onClick={(event) => clickReferenceNode(event, node)} onKeyDown={(event) => handleMapKey(event, { type: "referenceNode", id: node.id, node })}>
              <title>{catchMapNodeLabel(node, locale)}</title><rect className="catch-map-reference-city-hit" x="-0.64" y="-0.64" width="1.28" height="1.28" />
              <rect className="catch-map-city-shadow" x="-0.41" y="-0.41" width="0.82" height="0.82" />
              <rect className="catch-map-city-tile" x="-0.33" y="-0.33" width="0.66" height="0.66" />
              <rect className="catch-map-city-center" x="-0.16" y="-0.16" width="0.32" height="0.32" />
            </g>)}
            {nodes.filter((node) => node.kind !== "route").map((node) => {
              const selected = node.id === selectedLocation;
              const previewed = node.id === previewLocation;
              const focused = focusedTarget === node.id;
              const city = node.kind === "city";
              const controlTarget = { type: "location" as const, id: node.id, node };
              return <g
                key={node.id}
                ref={(element) => { if (element) targetRefs.current.set(node.id, element); else targetRefs.current.delete(node.id); }}
                role="button"
                tabIndex={focused ? 0 : -1}
                aria-label={catchMapNodeLabel(node, locale)}
                aria-pressed={selected}
                className={`catch-map-landmark ${city ? "catch-map-landmark--city" : "catch-map-landmark--site"} ${selected ? "is-selected" : ""} ${previewed ? "is-previewed" : ""} ${focused ? "catch-map-focus-target" : ""} ${focusedNodes.has(node.id) ? "has-focused-species" : ""}`}
                onPointerEnter={(event) => { if (event.pointerType !== "touch") { setPreviewReference(undefined); setPreviewLocation(node.id); previewAtTarget(controlTarget, event.currentTarget); } }}
                onPointerLeave={clearPreview}
                onFocus={(event) => { setFocusedTarget(node.id); setPreviewReference(undefined); setPreviewLocation(node.id); previewAtTarget(controlTarget, event.currentTarget); }}
                onBlur={(event) => { if (!event.currentTarget.ownerSVGElement?.contains(event.relatedTarget as Node | null)) clearPreview(); }}
                onClick={(event) => clickLandmark(event, node)}
                onKeyDown={(event) => handleMapKey(event, controlTarget)}
                transform={`translate(${node.x} ${node.y})`}
              >
                <title>{catchMapNodeLabel(node, locale)}</title>
                <rect className="catch-map-landmark-hit" x={city ? -0.64 : -0.53} y={city ? -0.64 : -0.53} width={city ? 1.28 : 1.06} height={city ? 1.28 : 1.06} />
                {city ? <>
                  <rect className="catch-map-city-shadow" x="-0.41" y="-0.41" width="0.82" height="0.82" />
                  <rect className="catch-map-city-tile" x="-0.33" y="-0.33" width="0.66" height="0.66" />
                  <rect className="catch-map-city-center" x="-0.16" y="-0.16" width="0.32" height="0.32" />
                </> : <>
                  <rect className="catch-map-site-shadow" x="-0.32" y="-0.32" width="0.64" height="0.64" />
                  <rect className="catch-map-site-tile" x="-0.25" y="-0.25" width="0.5" height="0.5" />
                  <rect className="catch-map-site-center" x="-0.1" y="-0.1" width="0.2" height="0.2" />
                </>}
                {selected && <>
                  <path className="catch-map-selection-shadow" d={city ? "M-.49 -.28 V-.49 H-.28 M.28 -.49 H.49 V-.28 M.49 .28 V.49 H.28 M-.28 .49 H-.49 V.28" : "M-.41 -.22 V-.41 H-.22 M.22 -.41 H.41 V-.22 M.41 .22 V.41 H.22 M-.22 .41 H-.41 V.22"} />
                  <path className="catch-map-selection-brackets" d={city ? "M-.49 -.28 V-.49 H-.28 M.28 -.49 H.49 V-.28 M.49 .28 V.49 H.28 M-.28 .49 H-.49 V.28" : "M-.41 -.22 V-.41 H-.22 M.22 -.41 H.41 V-.22 M.41 .22 V.41 H.22 M-.22 .41 H-.41 V.22"} />
                </>}
              </g>;
            })}
          </svg>

          {previewNode && !activeReference && !previewReference && <div ref={previewCardRef} className={`catch-map-hover-card ${previewAnchor?.below ? "is-below" : ""}`} style={previewAnchor ? { left: previewAnchor.left, top: previewAnchor.top } : undefined} aria-live="polite" aria-atomic="true">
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
          {displayedReference && <div ref={referenceCardRef} className={`catch-map-hover-card catch-map-reference-card${activeReference ? "" : " is-transient"}${!activeReference && previewAnchor?.below ? " is-below" : ""}`} style={!activeReference && previewAnchor ? { left: previewAnchor.left, top: previewAnchor.top } : undefined} role="status" aria-live="polite" onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeReference(); } }}>
            {activeReference && <button type="button" className="catch-map-reference-close" aria-label={c("closeReference")} onClick={closeReference}>×</button>}
            <span className="catch-map-hover-eyebrow">{c("referenceLabel")}</span>
            <strong>{activeReferenceLabel}</strong>
            <span className="catch-map-reference-copy">{c("referenceNoEncounters", { game: selectedGame ? gameName(selectedGame) : "" })}</span>
          </div>}
          <span className="catch-map-corner-mark" aria-hidden="true">{c("northMark")}</span>
        </div>
      </div>
      </div>

      <div className="catch-map-instructions"><span>{c("schematicLabel")}</span><div className="catch-map-marker-legend" aria-label={c("markerLegendLabel")}>
        <span><i className="catch-map-marker-swatch catch-map-marker-swatch--city" aria-hidden="true" />{c("legendCity")}</span>
        <span><i className="catch-map-marker-swatch catch-map-marker-swatch--site" aria-hidden="true" />{c("legendSite")}</span>
        <span><i className="catch-map-marker-swatch catch-map-marker-swatch--reference" aria-hidden="true" />{c("legendReference")}</span>
        <span><i className="catch-map-marker-swatch catch-map-marker-swatch--connection" aria-hidden="true" />{c("legendConnection")}</span>
      </div><span>{c("mapLegend")}</span></div>
      <section className="catch-map-roster" aria-labelledby="catch-map-roster-title">
        <div className="catch-map-roster-heading">
          <div><p className="catch-map-roster-eyebrow">{c("rosterEyebrow")}</p><h2 id="catch-map-roster-title">{catchMapNodeLabel(currentLocation, locale)}</h2><p>{encounterCount} {c("sourceSlots")}</p></div>
          <div className="catch-map-filters">
            {areasAtLocation.length > 1 && <label><span>{c("area")}</span><select className={previewControl} aria-label={c("area")} value={actualArea ?? ""} onChange={(event) => { const id = Number(event.target.value); setSelectedArea(id || undefined); resetCarouselFor({ area: id || undefined }); writeUrl({ area: id || -1 }); }}>
              <option value="">{c("allAreas")}</option>{areasAtLocation.map((area) => <option key={area.id} value={area.id}>{catchMapAreaLabel(area, locale, selectedGame)}</option>)}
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
                  const conditions = group.conditions.map((condition) => catchMapConditionLabel(condition, locale, (key) => c.has(`conditions.${key}` as never) ? c(`conditions.${key}` as never) : key)).join(", ");
                  const areaLabel = areasAtLocation.length > 1 && actualArea === undefined && area ? `${catchMapAreaLabel(area, locale, selectedGame)} · ` : "";
                  return <p key={`${group.areaId}-${group.method}-${group.formSlug ?? ""}-${group.conditions.join(",")}`}>
                    <span>{areaLabel}{group.formSlug ? `${c(`forms.${group.formSlug}` as never)} · ` : ""}{c(`methods.${group.method}` as never)}</span>
                    <span>{level}{WILD_METHODS.has(group.method) ? ` · ${c("slotChance", { chance: group.chance })}` : ""}</span>
                    {conditions && <small>{conditions}</small>}
                    {group.slots.length > 1 && <small>{c("sourceSlotCount", { count: group.slots.length })}</small>}
                  </p>;
                })}
              </div>
              <Link href={`/pokemon/${entry.pokemonId}?game=${currentDataset.game}&dex=${dex}${view ? `&view=${view}` : ""}`} className="catch-map-details-link">{c("details")}</Link>
            </article>;
          }) : <div className="catch-map-empty-roster"><h3>{c("emptyTitle")}</h3><p>{c("emptyText")}</p>{hasOtherMethodsAtLocation && <button type="button" onClick={() => { setSelectedMethod("all"); resetCarouselFor({ method: "all" }); writeUrl({ method: "all" }); }}>{c("showAllMethods")}</button>}</div>}
        </div>
        </div>
        <p className="catch-map-chance-note">{c("chanceNote")}</p>
        {selectedPokemon !== undefined && <Link href={catchMapLink} className="catch-map-full-map-link">{c("openFullMap")} →</Link>}
      </section>
      </div>
      <div className="catch-map-coverage-foot">
        <p>{selectedRegion === "unova" ? c("coverageNotes.unova", { recorded: new Set(regionalRows.map((row) => row.pokemonId)).size, total: currentDataset.totalSpecies }) : selectedRegion === "sinnoh" ? c("coverageNotes.sinnoh", { recorded: new Set(regionalRows.map((row) => row.pokemonId)).size, total: currentDataset.totalSpecies }) : selectedRegion === "johto" && (selectedGame === "heartgold" || selectedGame === "soulsilver") ? c("coverageNotes.johtoGen4", { recorded: new Set(regionalRows.map((row) => row.pokemonId)).size, total: currentDataset.totalSpecies }) : selectedRegion === "johto" ? c("coverageNotes.johto", { recorded: new Set(regionalRows.map((row) => row.pokemonId)).size, total: currentDataset.totalSpecies }) : selectedRegion === "kanto" && CATCH_MAP_GAME_CONFIG[selectedGame].defaultRegion === "johto" ? c(selectedGame === "heartgold" || selectedGame === "soulsilver" ? "coverageNotes.kantoGen4" : "coverageNotes.kantoGen2", { recorded: new Set(regionalRows.map((row) => row.pokemonId)).size, total: currentDataset.totalSpecies }) : selectedRegion === "hoenn" ? c("coverageNotes.hoenn", { recorded: new Set(regionalRows.map((row) => row.pokemonId)).size, total: currentDataset.totalSpecies }) : selectedRegion === "sevii" ? c("coverageNotes.sevii", { recorded: new Set(regionalRows.map((row) => row.pokemonId)).size, total: currentDataset.totalSpecies }) : c("coverageNotes.kanto", { recorded: new Set(regionalRows.map((row) => row.pokemonId)).size, total: currentDataset.totalSpecies })}</p>
        {!compact && <button type="button" onClick={() => { const location = firstCatchMapLocation(currentDataset.encounters, undefined, selectedRegion) ?? geometry.nodes.find((node)=>node.kind==="city")?.id ?? geometry.nodes[0].id; setActiveReference(undefined); setPreviewReference(undefined); setSelectedLocation(location); setFocusedTarget(location); setSelectedArea(undefined); setSelectedPokemon(undefined); setSelectedMethod("all"); setPreviewLocation(undefined); setPreviewAnchor(undefined); resetCarouselFor({ location, area: undefined, pokemon: undefined, method: "all" }); writeUrl({ location, area: -1, pokemon: -1, method: "all" }); }}>{c("reset")}</button>}
      </div>
      <details className="catch-map-source-details"><summary>{c("sourceDetails")}</summary><p>{c("sourceNote")}</p></details>
    </>}
  </section>;
}
