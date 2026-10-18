"use client";
import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import type { Game } from "@/lib/games";
import type { PokedexId } from "@/lib/dex";
import { catchMapGeometry } from "@/lib/catch-map-regions";
import { CATCH_MAP_GAME_CONFIG } from "@/lib/catch-map-game-config";
import { GameBadge } from "./GameBadge";
export type TradeEntry = { id: number; name: string; entryNumber: number; artwork: string; spriteFallback?: string | null; obtainableIn: string[]; formSlug?: string; label?: string };
function displayName(name: string) { if (name === "nidoran-f") return "Nidoran ♀"; if (name === "nidoran-m") return "Nidoran ♂"; if (name === "mr-mime") return "Mr. Mime"; return name.replace(/-/g, " "); }
const DEVICE_BY_GAME: Record<string, string> = { red: "gen1", blue: "gen1", yellow: "gen1", gold: "gen2", silver: "gen2", crystal: "gen2", ruby: "gen3", sapphire: "gen3", emerald: "gen3", firered: "frlg", leafgreen: "frlg", diamond: "dp", pearl: "dp", platinum: "pt", heartgold: "hgss", soulsilver: "hgss", black: "bw", white: "bw", "black-2": "bw", "white-2": "bw", x: "xy", y: "xy", "omega-ruby": "oras", "alpha-sapphire": "oras", sun: "rotom-dex", moon: "rotom-dex", "ultra-sun": "rotom-dex", "ultra-moon": "rotom-dex", "lets-go-pikachu": "lgpe", "lets-go-eevee": "lgpe", sword: "rotom-phone", shield: "rotom-phone", "brilliant-diamond": "dp", "shining-pearl": "dp", "legends-arceus": "pla", scarlet: "sv", violet: "sv", "legends-za": "za" };
// Official artwork first (decision 1), falling back to the pre-resolved
// game sprite on a load error (same two-URL onError chain as
// RecordArtwork.tsx / FieldGuide.tsx's Artwork -- both URLs already
// resolved server-side, no @/lib/forms import here).
function TradeArtwork({ entry }: { entry: TradeEntry }) {
  const [failed, setFailed] = useState(false);
  const src = failed && entry.spriteFallback ? entry.spriteFallback : entry.artwork;
  return <Image src={src} alt="" width={56} height={56} className="h-12 w-12 object-contain" onError={() => setFailed(true)} />;
}
function DeviceArtwork({ gameId }: { gameId: string }) { const [failed, setFailed] = useState(false); const device = DEVICE_BY_GAME[gameId]; if (!device || failed) return <div className="relative h-28 w-44 rounded-xl border-4 border-bezel bg-brand shadow-lg"><div className="absolute left-5 top-5 h-12 w-20 rounded border-2 border-bezel bg-type-electric/80" /><div className="absolute bottom-4 right-5 h-5 w-5 rounded-full border-2 border-surface-solid bg-accent" /></div>; return <Image src={`/pokedex-devices/${device}.png`} alt="" width={300} height={240} className="h-32 w-48 object-contain drop-shadow-lg" onError={() => setFailed(true)} />; }
function MiniCatchMap({ gameId }: { gameId: string }) {
  const geometry = catchMapGeometry(gameId as import("@/lib/catch-map-types").CatchMapGameId, CATCH_MAP_GAME_CONFIG[gameId as keyof typeof CATCH_MAP_GAME_CONFIG]?.defaultRegion ?? "kanto");
  return <div className="game-hub-map-art" aria-hidden="true">
    <svg viewBox={geometry.viewBox} shapeRendering="crispEdges" preserveAspectRatio="xMidYMid meet">
      <defs><clipPath id="game-hub-region-landmass"><path d={geometry.landmasses[0]} /></clipPath></defs>
      <rect className="game-hub-map-ocean" x={geometry.viewBox.split(" ")[0]} y={geometry.viewBox.split(" ")[1]} width={geometry.viewBox.split(" ")[2]} height={geometry.viewBox.split(" ")[3]} />
      {geometry.landmasses.map((path, index) => <path key={`land-${index}`} className={index === 0 ? "game-hub-map-land" : "game-hub-map-island"} d={path} />)}
      {geometry.region === "kanto" && <>
        <path className="game-hub-map-green-patch" clipPath="url(#game-hub-region-landmass)" d="M1 1 H5 V2 H6 V3 H5 V4 H4 V7 H3 V9 H2 V11 H1 V8 H0 V3 H1 Z" />
        <path className="game-hub-map-green-patch game-hub-map-green-patch--east" clipPath="url(#game-hub-region-landmass)" d="M7 4 H9 V3 H11 V4 H13 V6 H12 V7 H10 V8 H8 V7 H7 Z" />
      </>}
      {geometry.inlet && <path className="game-hub-map-inlet" d={geometry.inlet} />}
      {!geometry.referenceNodesOnTop && geometry.referenceNodes?.filter((node) => node.kind === "city").map((city) => <g key={`reference-${city.id}`} aria-hidden="true" transform={`translate(${city.x} ${city.y})`}>
        <rect className="game-hub-map-city-shadow" x="-0.34" y="-0.34" width="0.68" height="0.68" />
        <rect className="game-hub-map-city-tile" x="-0.27" y="-0.27" width="0.54" height="0.54" />
        <rect className="game-hub-map-city-center" x="-0.12" y="-0.12" width="0.24" height="0.24" />
      </g>)}
      {geometry.decorativeRoads?.map((points, index) => {
        const path = `M ${points.map(([x, y]) => `${x} ${y}`).join(" L ")}`;
        return <g key={`decorative-road-${index}`} aria-hidden="true">
          <path className="game-hub-map-road-shadow" d={path} />
          <path className="game-hub-map-road" d={path} />
        </g>;
      })}
      {geometry.decorativeWaterways?.map((points, index) => {
        const path = `M ${points.map(([x, y]) => `${x} ${y}`).join(" L ")}`;
        return <g key={`decorative-waterway-${index}`} aria-hidden="true">
          <path className="game-hub-map-road-shadow game-hub-map-road-shadow--water" d={path} />
          <path className="game-hub-map-road game-hub-map-road--water" d={path} />
        </g>;
      })}
      {geometry.routes.map((route) => {
        const path = [route.points, ...(route.branches ?? [])].map((points) => `M ${points.map(([x, y]) => `${x} ${y}`).join(" L ")}`).join(" ");
        return <g key={route.locationId}>
          <path className={`game-hub-map-road-shadow${route.overWater ? " game-hub-map-road-shadow--water" : ""}`} d={path} />
          <path className={`game-hub-map-road${route.overWater ? " game-hub-map-road--water" : ""}`} d={path} />
        </g>;
      })}
      {geometry.referenceNodesOnTop && geometry.referenceNodes?.filter((node) => node.kind === "city").map((city) => <g key={`reference-${city.id}`} aria-hidden="true" transform={`translate(${city.x} ${city.y})`}>
        <rect className="game-hub-map-city-shadow" x="-0.34" y="-0.34" width="0.68" height="0.68" />
        <rect className="game-hub-map-city-tile" x="-0.27" y="-0.27" width="0.54" height="0.54" />
        <rect className="game-hub-map-city-center" x="-0.12" y="-0.12" width="0.24" height="0.24" />
      </g>)}
      {geometry.nodes.filter((node) => node.kind === "city").map((city) => <g key={city.id} transform={`translate(${city.x} ${city.y})`}>
        <rect className="game-hub-map-city-shadow" x="-0.34" y="-0.34" width="0.68" height="0.68" />
        <rect className="game-hub-map-city-tile" x="-0.27" y="-0.27" width="0.54" height="0.54" />
        <rect className="game-hub-map-city-center" x="-0.12" y="-0.12" width="0.24" height="0.24" />
      </g>)}
    </svg>
  </div>;
}

function DeviceIcon({ kind, gameId }: { kind: "dex" | "machines" | "types" | "moves" | "map"; gameId: string }) {
  if (kind === "dex") return <DeviceArtwork gameId={gameId} />;
  if (kind === "machines") return <div className="relative h-32 w-32 rotate-6 rounded-xl border-4 border-guide-shell-dark bg-accent-soft shadow-lg"><div className="absolute inset-4 rounded-full border-4 border-guide-shell-dark/70 bg-surface-solid" /><span className="absolute inset-0 flex items-center justify-center font-mono text-3xl font-black text-guide-shell-dark">TM</span></div>;
  if (kind === "moves") return <div className="relative h-32 w-32 -rotate-3 rounded-xl border-4 border-brand bg-surface-solid shadow-lg"><div className="absolute inset-3 flex flex-col justify-center gap-2 p-2">{["bg-type-fighting", "bg-type-psychic", "bg-type-dark"].map((c) => <span key={c} className={`h-3 rounded-full ${c}`} />)}</div></div>;
  if (kind === "map") return <MiniCatchMap gameId={gameId} />;
  return <div className="grid h-32 w-32 grid-cols-3 gap-2 rounded-2xl border-4 border-bezel bg-surface-solid p-4 shadow-lg">{["bg-type-fire", "bg-type-water", "bg-type-grass", "bg-type-electric", "bg-type-psychic", "bg-type-ice"].map((c) => <span key={c} className={`rounded-md ${c}`} />)}</div>;
}
export function GameHub({ game, dex }: { game: Game; dex: PokedexId }) { const games = useTranslations("games"); const dexNames = useTranslations("dex"); const p = useTranslations("preview.hub"); const isGen2 = game.gen === 2; const isGen3 = game.gen === 3; const isGen4 = game.gen === 4; const isGen5 = game.gen === 5; const mapTitle = isGen5 ? p("catchMapTitleGen5") : isGen4 ? p("catchMapTitleGen4") : isGen3 ? p("catchMapTitleGen3") : isGen2 ? p("catchMapTitleGen2") : p("catchMapTitle"); const mapText = isGen5 ? p("catchMapTextGen5") : isGen4 ? p("catchMapTextGen4") : isGen3 ? p("catchMapTextGen3") : isGen2 ? p("catchMapTextGen2") : p("catchMapText"); const defaultMapRegion = CATCH_MAP_GAME_CONFIG[game.id as keyof typeof CATCH_MAP_GAME_CONFIG]?.defaultRegion; const cards = [{ kind: "dex" as const, title: p("dexTitle"), text: p("dexText"), href: `/pokedex?game=${game.id}&dex=${dex}` }, { kind: "moves" as const, title: p("movesTitle"), text: p("movesText"), href: `/moves?game=${game.id}&dex=${dex}` }, { kind: "machines" as const, title: p("machinesTitle"), text: game.id === "legends-arceus" ? p("machinesTextArceus") : p("machinesTextDefault"), href: `/tms?game=${game.id}&dex=${dex}` }, { kind: "types" as const, title: p("typesTitle"), text: p("typesText"), href: `/type-chart?game=${game.id}&dex=${dex}` }, { kind: "map" as const, title: mapTitle, text: mapText, href: `/catch-map?game=${game.id}&dex=${dex}${defaultMapRegion ? `&region=${defaultMapRegion}` : isGen3 ? `&region=${game.id === "firered" || game.id === "leafgreen" ? "kanto" : "hoenn"}` : ""}` }]; return <section><div className="mb-6 flex flex-col gap-5 rounded-2xl border border-line bg-surface p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-guide-shell">{p("eyebrow")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{games(game.id)}</h1><p className="mt-3 text-sm leading-6 text-ink-muted">{dexNames(`names.${dex}`)} · {p("subtitle")}</p></div><GameBadge game={game} dex={dex} align="end" /></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{cards.map((card) => <Link key={card.kind} href={card.href} className="group flex min-h-[360px] flex-col overflow-hidden rounded-2xl border border-line bg-surface p-6 transition-shadow hover:border-guide-shell hover:shadow-lg"><div className="screen flex flex-1 items-center justify-center rounded-xl p-6"><DeviceIcon kind={card.kind} gameId={game.id} /></div><h2 className="mt-6 text-2xl font-semibold tracking-tight">{card.title}</h2><p className="mt-2 text-sm leading-6 text-ink-muted">{card.text}</p><span className="mt-5 text-sm font-semibold text-guide-shell">{p("openSection")} →</span></Link>)}</div></section>; }
export function TradeRequirements({ game, dex, entries }: { game: Game; dex: PokedexId; entries: TradeEntry[] }) { const p = useTranslations("preview.trade"); if (!entries.length) return null; return <div className="mt-2 mb-6 rounded-2xl border-2 border-brand bg-surface p-5 sm:p-6"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">{p("eyebrow")}</p><h2 className="mt-2 text-2xl font-semibold">{p("title")}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-ink-muted">{p("note")}</p><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{entries.map((entry) => <Link key={`${entry.id}-${entry.formSlug ?? "base"}`} href={`/pokemon/${entry.id}?game=${game.id}&dex=${dex}${entry.formSlug && entry.formSlug !== "base" ? `&form=${entry.formSlug}` : ""}`} className="flex items-center gap-2 rounded-xl border border-line bg-surface-solid p-2 hover:border-brand"><TradeArtwork entry={entry} /><span className="min-w-0 text-sm"><strong className="block font-semibold capitalize">{displayName(entry.name)}</strong>{entry.label && <small className="block text-ink-muted">{entry.label}</small>}<small className="block break-words text-ink-muted">{p("tradeFrom")} {entry.obtainableIn.join(", ")}</small></span></Link>)}</div></div>; }
