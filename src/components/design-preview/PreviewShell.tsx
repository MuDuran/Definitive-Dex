"use client";

import { type ReactNode } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname } from "@/i18n/routing";
import type { Game } from "@/lib/games";
import type { PokedexId } from "@/lib/dex";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

export const previewControl =
  "min-h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink";

export function PreviewShell({
  game,
  dex,
  activeFormSlug,
  view,
  preserveQuery,
  children,
}: {
  game?: Game;
  dex?: PokedexId;
  activeFormSlug?: string;
  view?: "regional" | "national" | "compatible";
  preserveQuery?: string;
  children: ReactNode;
}) {
  const locale = useLocale();
  const home = useTranslations("home");
  const dexNames = useTranslations("dex");
  const common = useTranslations("common");
  const p = useTranslations("preview.shell");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isDexPage =
    pathname === "/pokedex" ||
    pathname.startsWith("/pokemon/");
  const query = game && dex ? `?game=${game.id}${view === "national" ? "" : `&dex=${dex}`}${view && view !== "regional" ? `&view=${view}` : ""}${activeFormSlug && activeFormSlug !== "base" ? `&form=${activeFormSlug}` : ""}` : "";
  const gameDexFormQuery = game && dex ? `?game=${game.id}${view === "national" ? "" : `&dex=${dex}`}${activeFormSlug && activeFormSlug !== "base" ? `&form=${activeFormSlug}` : ""}` : "";
  const catalogQuery = !game && pathname === "/pokedex" ? searchParams.toString() : "";
  const routeQuery = preserveQuery ?? (query || (catalogQuery ? `?${catalogQuery}` : ""));
  const tabs: [string, string][] = game && dex
    ? [
        ["/", p("tabHome")],
        ["/games", p("tabGames")],
        ["/game", p("tabGameGuide")],
        ["/catch-map", p("tabCatchMap")],
        ["/pokedex", p("tabDex")],
        ["/moves", p("tabMoves")],
        ["/type-chart", p("tabWeaknesses")],
        ["/tms", p("tabMachines")],
      ]
    : pathname === "/moves" && searchParams.has("gen")
    ? [
        ["/", p("tabHome")],
        ["/games", p("tabGames")],
        ["/moves", p("tabMoves")],
        ["/type-chart", p("tabWeaknesses")],
      ]
    : [
        ["/", p("tabHome")],
        ["/games", p("tabGames")],
        ["/moves", p("tabMoves")],
        ["/pokedex", p("tabDex")],
        ["/type-chart", p("tabWeaknesses")],
      ];
  return (
    <div className="design-preview text-ink">
      <header className="preview-header border-b border-guide-shell-dark bg-guide-shell text-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-2 px-4 py-4 sm:gap-4 sm:px-8 sm:py-5 lg:px-10">
          <span aria-hidden="true" className="relative block h-16 w-16 shrink-0 sm:h-[4.5rem] sm:w-[4.5rem]">
            <Image
              src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/57.png"
              alt=""
              width={475}
              height={475}
              sizes="(max-width: 639px) 56px, 64px"
              className="absolute bottom-0 left-0 h-14 w-14 object-contain sm:h-16 sm:w-16"
            />
            <Image
              src="/pokedex-devices/frlg.png"
              alt=""
              width={500}
              height={532}
              sizes="(max-width: 639px) 28px, 32px"
              className="absolute bottom-0 right-0 z-10 h-7 w-7 object-contain sm:h-8 sm:w-8"
            />
          </span>
          <div>
            <Link
              href="/games"
              className="brand-wordmark whitespace-nowrap text-[1.3rem] sm:text-2xl"
            >
              {common("brand")}
            </Link>
            <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] sm:text-[10px] sm:tracking-[0.2em]">
              {p("fieldGuide")}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ThemeSwitcher />
            <nav
              aria-label={p("language")}
              className="flex gap-1 text-xs font-semibold"
            >
              {["en", "pt"].map((lang) => (
                <Link
                  key={lang}
                  href={`${pathname}${routeQuery}`}
                  locale={lang}
                  aria-current={locale === lang ? "page" : undefined}
                  className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg ${locale === lang ? "bg-surface-solid text-guide-shell" : "hover:bg-guide-shell-dark"}`}
                >
                  {lang.toUpperCase()}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-8 lg:px-10 lg:py-8">
        <div className="mb-7 rounded-2xl border border-line bg-surface p-3">
          <nav aria-label={p("fieldGuide")} className="preview-nav flex flex-wrap gap-1">
            {tabs.map(([path, label]) => {
              const active =
                path === "/pokedex"
                  ? isDexPage
                  : pathname === path;
              return (
                <Link
                  key={path}
                  href={`${path}${path === "/catch-map" ? (pathname === "/catch-map" ? routeQuery : game && dex ? `?game=${game.id}&dex=${dex}${view === "national" || view === "compatible" ? `&view=${view}` : ""}` : "") : game && dex && path !== "/games" && path !== "/" ? (path === "/pokedex" ? query : path === "/moves" && preserveQuery && pathname !== "/catch-map" ? preserveQuery : gameDexFormQuery) : !game && (path === "/moves" || path === "/type-chart") ? pathname === "/catch-map" ? "" : preserveQuery ?? "" : !game && path === "/pokedex" && pathname === "/pokedex" ? routeQuery : ""}`}
                  aria-current={active ? "page" : undefined}
                  className={`preview-tab flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold ${active ? "bg-bezel text-white" : "text-ink-muted hover:bg-sunken"}`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
          {/* U7: bug fix -- this breadcrumb used to render unconditionally,
              so the Games library ("/") kept showing the LAST game/dex the
              user had open (stale gen/region/dex text with no game context
              on the very page that's supposed to offer a fresh pick).
              Guarded the same way the game badge itself always was. */}
          {game && dex && pathname !== "/" && pathname !== "/games" && (
            <p className="mt-3 border-t border-line px-2 pt-3 text-xs text-ink-muted">
              {home(`gen.${game.gen}`)} <span className="mx-2">/</span>{" "}
              {home(`region.${game.region}`)} <span className="mx-2">/</span>{" "}
              {dexNames(`names.${dex}`)}
            </p>
          )}
        </div>
        {children}
        <footer className="mt-10 border-t border-line py-5 text-xs leading-5 text-ink-muted">
          <p>{common("footer")}</p>
        </footer>
      </div>
    </div>
  );
}
