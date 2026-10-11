"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { previewControl } from "./PreviewShell";
import { KANTO_CONNECTIONS, KANTO_NODES, type CatchMapNode } from "@/lib/catch-map-geometry";
import { catchMapAreaLabel, catchMapConditionLabel, catchMapNodeLabel, catchMapNodeShortLabel, catchMapPokemonLabel } from "@/lib/catch-map-labels";
import { groupCatchMapSlots } from "@/lib/catch-map-groups";
import { catchMapLocationOnGameChange, firstCatchMapLocation, patchCatchMapQuery, type CatchMapUrlPatch } from "@/lib/catch-map-selection";
import type { CatchMapDataset, CatchMapGameId } from "@/lib/catch-map-types";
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
const WILD_METHODS = new Set(["walk", "old-rod", "good-rod", "super-rod", "surf"]);

function nodeById(id: string | undefined) {
  return KANTO_NODES.find((node) => node.id === id);
}

export function CatchMap({ dataset, games, initialGame, initialLocation, initialArea, initialPokemon, initialMethod, dex, view, focusedPokemon, compact = false }: Props) {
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
  const [previewLocation, setPreviewLocation] = useState<string | undefined>();
  const [showUnsupported, setShowUnsupported] = useState(Boolean(searchParams.get("game") && !games.some(({ id }) => id === searchParams.get("game"))));
  const pendingQueryRef = useRef<string | null>(null);
  const inFlightQueriesRef = useRef<Set<string>>(new Set());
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
  const focusedNodes = useMemo(() => new Set((currentDataset?.encounters ?? []).filter((row) => row.pokemonId === selectedPokemon).map((row) => row.nodeId)), [currentDataset, selectedPokemon]);
  const locationsForRows = currentLocation.id;
  const activeAreaId = actualArea;
  const filteredEncounters = useMemo(() => (currentDataset?.encounters ?? []).filter((row) =>
    row.nodeId === locationsForRows &&
    (activeAreaId === undefined || row.areaId === activeAreaId) &&
    (selectedMethod === "all" || row.method === selectedMethod) &&
    (selectedPokemon === undefined || row.pokemonId === selectedPokemon)
  ), [currentDataset, locationsForRows, activeAreaId, selectedMethod, selectedPokemon]);
  const species = useMemo(() => [...new Map(filteredEncounters.map((row) => [row.pokemonId, row])).values()].sort((a, b) => a.pokemonId - b.pokemonId), [filteredEncounters]);
  const encounterCount = useMemo(() => (currentDataset?.encounters ?? []).filter((row) => row.nodeId === currentLocation.id && (actualArea === undefined || row.areaId === actualArea) && (selectedMethod === "all" || row.method === selectedMethod)).length, [currentDataset, currentLocation.id, actualArea, selectedMethod]);
  const choiceNode = previewNode ?? currentLocation;
  const choiceSpecies = useMemo(() => [...new Map((currentDataset?.encounters ?? []).filter((row) => row.nodeId === choiceNode.id && (selectedMethod === "all" || row.method === selectedMethod)).map((row) => [row.pokemonId, row])).values()].sort((a, b) => a.pokemonId - b.pokemonId), [currentDataset, choiceNode.id, selectedMethod]);
  const groupsBySpecies = useMemo(() => {
    const grouped = new Map<number, typeof filteredEncounters>();
    for (const row of filteredEncounters) grouped.set(row.pokemonId, [...(grouped.get(row.pokemonId) ?? []), row]);
    return grouped;
  }, [filteredEncounters]);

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
    setSelectedArea(undefined);
    setPreviewLocation(undefined);
    writeUrl({ location: nodeId, area: -1, ...(selectedPokemon === undefined ? { pokemon: -1 } : {}) });
  }

  function selectGame(gameId: CatchMapGameId) {
    setSelectedGame(gameId);
    setShowUnsupported(false);
    setSelectedArea(undefined);
    const nextMethod = methods.includes(selectedMethod) ? selectedMethod : "all";
    setSelectedMethod(nextMethod);
    const location = catchMapLocationOnGameChange({ datasetLoaded: Boolean(currentDataset), initialLocation, selectedLocation });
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
      const resolvedLocation = nodeById(nextLocation ?? undefined) ? nextLocation! : fallbackLocation ?? "viridian-forest";
      setSelectedLocation(resolvedLocation);
      const nextArea = Number(params.get("area"));
      const resolvedArea = Number.isInteger(nextArea) && currentDataset?.areas.some((area) => area.id === nextArea && area.nodeId === resolvedLocation) ? nextArea : undefined;
      setSelectedArea(resolvedArea);
      const nextPokemon = Number(params.get("pokemon"));
      const validPokemon = Number.isInteger(nextPokemon) && nextPokemon > 0 && nextPokemon <= 151;
      setSelectedPokemon(params.has("pokemon") ? (validPokemon ? nextPokemon : undefined) : focusedPokemon);
      const nextMethod = params.get("method");
      setSelectedMethod(nextMethod && (nextMethod === "all" || methods.includes(nextMethod)) ? nextMethod : "all");
    }
    window.addEventListener("popstate", syncFromHistory);
    return () => window.removeEventListener("popstate", syncFromHistory);
  }, [currentDataset, focusedPokemon, games, methods]);

  function commitNode(node: CatchMapNode) {
    selectLocation(node.id);
  }

  function handleNodeKey(event: KeyboardEvent<SVGGElement>, node: CatchMapNode) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      commitNode(node);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setPreviewLocation(undefined);
    }
  }

  const gameName: GameName = (id) => tGames(id as never);
  const catchMapParams = new URLSearchParams({ game: selectedGame ?? "red", dex, location: selectedLocation, method: selectedMethod });
  if (actualArea !== undefined) catchMapParams.set("area", String(actualArea));
  if (view) catchMapParams.set("view", view);
  if (selectedPokemon !== undefined) catchMapParams.set("pokemon", String(selectedPokemon));
  const catchMapLink = `/catch-map?${catchMapParams.toString()}`;

  return <section className={compact ? "rounded-2xl border border-line bg-surface p-5 sm:p-6" : "space-y-5"}>
    {!compact && <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{c("eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{c("title")}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-ink-muted">{c("intro")}</p></div>
      <label className="flex min-h-11 shrink-0 items-center gap-2 text-xs font-semibold text-ink-muted">{c("game")}<select aria-label={c("game")} className={previewControl} value={selectedGame ?? ""} onChange={(event) => selectGame(event.target.value as CatchMapGameId)}><option value="" disabled>{c("chooseGame")}</option>{games.map(({ id }) => <option key={id} value={id}>{gameName(id)}</option>)}</select></label>
    </div>}
    {!currentDataset || !selectedGame || showUnsupported ? <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <h2 className="text-xl font-semibold">{c("coverageTitle")}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-ink-muted">{c("coverageText")}</p>
      {selectedGame && dataset && dataset.game !== selectedGame && <p className="mt-4 text-sm font-semibold text-guide-shell" role="status" aria-live="polite">{c("updatingGame", { game: gameName(selectedGame) })}</p>}
      <div className="mt-5 flex flex-wrap gap-2">{games.map(({ id }) => <button key={id} type="button" className="min-h-11 rounded-lg bg-guide-shell px-4 text-sm font-semibold text-white hover:bg-guide-shell-dark" onClick={() => selectGame(id)}>{gameName(id)}</button>)}</div>
    </div> : <>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(370px,.88fr)]">
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-3 sm:p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1"><div><h2 className="text-base font-semibold">{c("mapTitle")}</h2><p className="text-[11px] text-ink-faint">{c("schematicLabel")}</p></div><span className="text-xs text-ink-muted">{c("mapLegend")}</span></div>
          <div className="overflow-x-auto rounded-xl bg-[#eaf2e7] p-2 sm:p-3">
            <svg viewBox="-1 -1 18 18" role="group" aria-label={c("mapTitle")} className="mx-auto block w-full min-w-[440px] max-w-[780px] text-guide-shell">
              <defs><pattern id="catch-map-water" width="0.8" height="0.8" patternUnits="userSpaceOnUse"><path d="M0 .4 Q.2 .2 .4 .4 T.8 .4" fill="none" stroke="#c8dce3" strokeWidth=".025" /></pattern></defs>
              <rect x="-1" y="-1" width="18" height="18" fill="url(#catch-map-water)" />
              <path d="M1.45 10.8 1.45 7.8 1.45 5.8 1.45 2.8 3.45 2.8 5.2 2.1 7.8 2.1 9.8 2.1 9.8 1.1 10.8 .1M9.8 2.1 9.8 3.1 9.8 5.1 9.8 8.1 9.8 8.8M9.8 5.1 7.8 5.1 6.8 5.1 4.8 5.1M9.8 5.1 12.8 5.1 13.8 5.1 13.8 4.1 13.8 2.1 13.8 3.8 13.8 8.8M11.8 8.8 13.8 8.8 13.8 10.8 12.8 11.8 10.8 12.8 9.8 12.8 7.8 12.8 5.8 12.8 5.8 14.8 3.8 14.8 1.8 14.8 1.8 12.8 1.8 10.8M1.8 7.8 -.2 7.8 -.2 5.8 -.2 1.8" fill="none" stroke="#b6c9ad" strokeWidth=".13" strokeLinecap="round" strokeLinejoin="round" />
              {KANTO_CONNECTIONS.map(([from, to]) => { const a = nodeById(from); const b = nodeById(to); return a && b ? <line key={`${from}-${to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#91ad82" strokeWidth=".1" strokeLinecap="round" /> : null; })}
              {KANTO_NODES.map((node) => {
                const selected = node.id === selectedLocation;
                const previewed = node.id === previewLocation;
                const label = catchMapNodeLabel(node, locale);
                const isCity = node.kind === "city";
                const isSite = node.kind === "site";
                const showSiteLabel = isSite && (selected || previewed);
                const labelRight = node.x < 1.2;
                const labelBelow = node.y < 2.2;
                const textLabel = isSite ? label : isCity ? catchMapNodeShortLabel(node, locale) : node.short ?? label;
                const alwaysLabel = isCity || node.kind === "route";
                return <g key={node.id} role="button" tabIndex={0} aria-label={label} aria-pressed={selected} onPointerEnter={() => setPreviewLocation(node.id)} onPointerLeave={() => setPreviewLocation(undefined)} onFocus={() => setPreviewLocation(node.id)} onBlur={() => setPreviewLocation(undefined)} onClick={() => commitNode(node)} onKeyDown={(event) => handleNodeKey(event, node)} className="cursor-pointer outline-none">
                  <title>{label}</title>
                  <circle cx={node.x} cy={node.y} r={selected || previewed ? ".38" : ".31"} fill={selected ? "#17462f" : focusedNodes.has(node.id) ? "#dd9b4d" : isCity ? "#fffdf6" : isSite ? "#f4c76a" : "#d1e1c6"} stroke={selected || previewed || focusedNodes.has(node.id) ? "#d9823b" : "#486c4c"} strokeWidth={selected || previewed || focusedNodes.has(node.id) ? ".095" : ".065"} />
                  {isCity ? <rect x={node.x-.09} y={node.y-.09} width=".18" height=".18" rx=".025" fill={selected ? "white" : "#486c4c"} pointerEvents="none" /> : isSite ? <path d={`M ${node.x} ${node.y-.13} l .13 .13 l -.13 .13 l -.13 -.13 Z`} fill="#7a5425" pointerEvents="none" /> : <circle cx={node.x} cy={node.y} r=".07" fill="#486c4c" pointerEvents="none" />}
                  {(alwaysLabel || showSiteLabel) && <text x={node.x + (labelRight ? .42 : -.42)} y={node.y + (labelBelow ? .52 : -.28)} textAnchor={labelRight ? "start" : "end"} className="pointer-events-none fill-[#263f31]" fontSize={isCity ? ".31" : isSite ? ".34" : ".3"} fontWeight={isCity ? "700" : "500"} stroke="#eaf2e7" strokeWidth=".11" paintOrder="stroke">{textLabel}</text>}
                </g>;
              })}
            </svg>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(180px,.55fr)]">
            <label className="text-xs font-semibold text-ink-muted">{c("locationList")}<select aria-label={c("locationList")} className={`${previewControl} mt-1 w-full`} value={selectedLocation} onChange={(event) => selectLocation(event.target.value)}>{KANTO_NODES.map((node) => <option key={node.id} value={node.id}>{catchMapNodeLabel(node, locale)}</option>)}</select></label>
            <label className="text-xs font-semibold text-ink-muted">{c("area")}<select aria-label={c("area")} className={`${previewControl} mt-1 w-full`} value={actualArea ?? (areasAtLocation.length === 1 ? areasAtLocation[0].id : "")} disabled={!areasAtLocation.length} onChange={(event) => { const id = Number(event.target.value); setSelectedArea(id || undefined); writeUrl({ area: id || -1 }); }}>{areasAtLocation.length > 1 && <option value="">{c("allAreas")}</option>}{areasAtLocation.map((area) => <option key={area.id} value={area.id}>{catchMapAreaLabel(area, locale)}</option>)}</select></label>
          </div>
          <div className="mt-3 rounded-lg border border-line bg-surface-solid px-3 py-2 text-xs" aria-live="polite"><strong className="font-semibold text-ink">{previewNode ? c("previewLabel") : c("selectedLabel")}: {catchMapNodeLabel(choiceNode, locale)}</strong><span className="ml-2 text-ink-muted">{choiceSpecies.length} {c("speciesCount")}</span>{choiceSpecies.length > 0 && <span className="ml-2 text-ink-muted">{choiceSpecies.slice(0, 5).map((row) => catchMapPokemonLabel(row.pokemonName)).join(", ")}{choiceSpecies.length > 5 ? ` +${choiceSpecies.length - 5}` : ""}</span>}</div>
        </div>
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{c("rosterEyebrow")}</p><h2 className="mt-1 text-xl font-semibold">{catchMapNodeLabel(currentLocation, locale)}</h2><p className="mt-1 text-xs text-ink-muted">{encounterCount} {c("sourceSlots")}</p></div><label className="flex min-h-11 items-center gap-2 text-xs font-semibold text-ink-muted">{c("method")}<select className={`${previewControl} max-w-[180px]`} value={selectedMethod} onChange={(event) => { setSelectedMethod(event.target.value); writeUrl({ method: event.target.value }); }}><option value="all">{c("allMethods")}</option>{methods.map((method) => <option key={method} value={method}>{c(`methods.${method}` as never)}</option>)}</select></label></div>
          {areasAtLocation.length > 1 && <label className="mt-3 flex min-h-11 items-center gap-2 text-xs font-semibold text-ink-muted">{c("area")}<select className={previewControl} value={actualArea ?? ""} onChange={(event) => { const id = Number(event.target.value); setSelectedArea(id || undefined); writeUrl({ area: id || -1 }); }}><option value="">{c("allAreas")}</option>{areasAtLocation.map((area) => <option key={area.id} value={area.id}>{catchMapAreaLabel(area, locale)}</option>)}</select></label>}
          {selectedPokemon && <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-guide-shell/5 px-3 py-2 text-xs"><span>{c("focusedSpecies")}: #{String(selectedPokemon).padStart(3, "0")}</span><button type="button" className="min-h-11 px-2 font-semibold text-guide-shell underline" onClick={() => { setSelectedPokemon(undefined); writeUrl({ pokemon: -1 }); }}>{c("clearSpecies")}</button></div>}
          <div className="mt-3 max-h-[64vh] space-y-2 overflow-y-auto pr-1">
            {species.length ? species.map((entry) => {
              const slots = groupsBySpecies.get(entry.pokemonId) ?? [];
              const groups = groupCatchMapSlots(slots);
              const selected = selectedPokemon === entry.pokemonId;
              return <div key={entry.pokemonId} className={`flex min-h-16 items-start gap-3 rounded-xl border p-3 transition-colors ${selected ? "border-guide-shell bg-guide-shell/5" : "border-line hover:border-guide-shell/50"}`}>
                {entry.sprite ? <Image src={entry.sprite} alt="" width={48} height={48} unoptimized loading="lazy" className="h-12 w-12 shrink-0 object-contain pixelated" /> : <span aria-hidden="true" className="h-12 w-12 shrink-0 rounded-lg bg-sunken" />}
                <button type="button" onClick={() => { setSelectedPokemon(entry.pokemonId); writeUrl({ pokemon: entry.pokemonId }); }} className="min-w-0 flex-1 text-left" aria-pressed={selected}>
                  <span className="flex flex-wrap items-baseline justify-between gap-2"><strong>{catchMapPokemonLabel(entry.pokemonName)}</strong><small className="font-mono text-ink-faint">#{String(entry.pokemonId).padStart(3, "0")}</small></span>
                  <span className="mt-1 block text-xs leading-5 text-ink-muted">{groups.map((group) => {
                    const area = currentDataset.areas.find((item) => item.id === group.areaId);
                    const level = group.minLevel === group.maxLevel ? c("level", { level: group.minLevel }) : c("levelRange", { min: group.minLevel, max: group.maxLevel });
                    const conditions = group.conditions.map((condition) => catchMapConditionLabel(condition, locale, (key) => c(`conditions.${key}` as never))).join(", ");
                    return <span key={`${group.areaId}-${group.method}-${group.conditions.join(",")}`} className="mr-2 inline-block">{area && areasAtLocation.length > 1 ? `${catchMapAreaLabel(area, locale)} · ` : ""}{c(`methods.${group.method}` as never)} · {level}{WILD_METHODS.has(group.method) ? ` · ${c("slotChance", { chance: group.chance })}` : ""}{conditions ? ` · ${conditions}` : ""}{group.slots.length > 1 ? ` (${c("sourceSlotCount", { count: group.slots.length })})` : ""};</span>;
                  })}</span>
                </button>
                <Link href={`/pokemon/${entry.pokemonId}?game=${currentDataset.game}&dex=${dex}${view ? `&view=${view}` : ""}`} className="min-h-11 shrink-0 self-center px-2 text-xs font-semibold text-guide-shell underline underline-offset-4">{c("details")}</Link>
              </div>;
            }) : <div className="rounded-xl border border-dashed border-line-strong px-4 py-10 text-center"><h3 className="font-semibold">{c("emptyTitle")}</h3><p className="mt-2 text-sm leading-6 text-ink-muted">{c("emptyText")}</p></div>}
          </div>
          <p className="mt-3 border-t border-line pt-3 text-xs leading-5 text-ink-faint">{c("chanceNote")}</p>
        </div>
      </div>
      {!compact && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-xs text-ink-muted"><p>{c("coverageNote", { recorded: currentDataset.coveredSpecies.length, total: 151 })}</p><button type="button" className="min-h-11 px-2 font-semibold text-guide-shell underline underline-offset-4" onClick={() => { setSelectedLocation("viridian-forest"); setSelectedArea(undefined); setSelectedPokemon(undefined); setSelectedMethod("all"); setPreviewLocation(undefined); writeUrl({ location: "viridian-forest", pokemon: -1, method: "all" }); }}>{c("reset")}</button></div>}
      {selectedPokemon !== undefined && <Link href={catchMapLink} className="inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-guide-shell hover:bg-sunken">{c("openFullMap")} →</Link>}
    </>}
  </section>;
}
