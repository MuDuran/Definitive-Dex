"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import type { Game } from "@/lib/games";
import { pairSiblingsOf } from "@/lib/game-pairs";
import type { PokedexId } from "@/lib/dex";

export const previewControl =
  "min-h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink";

// Same extension rule GameCatalog.tsx's own Cover uses (duplicated, not
// shared -- a five-entry Set literal isn't worth a module for two
// call sites, matching this project's existing tolerance for this exact
// kind of small duplication, e.g. speciesDisplayName/displayName across
// several detail/preview components).
const JPG_COVER_GAMES = new Set(["emerald", "diamond", "pearl", "heartgold", "soulsilver"]);

// U6 item 1 (feedback items 1-2): the game badge that replaces the old
// <select> + standalone version toggle -- one compact unit naming the
// selected game (cover thumbnail + name + generation line), its version
// pills when it's part of a pair (same pairSiblingsOf + `!== "base"`
// form-preserving href logic and aria-current the old toggle used), and a
// link back to the library (the actual game CHOOSER now, per feedback
// item 1 -- see GameCatalog.tsx's card href).
function GameBadge({
  game,
  dex,
  activeFormSlug,
  pathname
}: {
  game: Game;
  dex: PokedexId;
  activeFormSlug?: string;
  pathname: string;
}) {
  const [failed, setFailed] = useState(false);
  const games = useTranslations("games");
  const home = useTranslations("home");
  const p = useTranslations("preview.shell");
  const siblings = pairSiblingsOf(game);
  const formSuffix = activeFormSlug && activeFormSlug !== "base" ? `&form=${activeFormSlug}` : "";
  const extension = JPG_COVER_GAMES.has(game.id) ? "jpg" : "png";

  return (
    <div
      role="group"
      aria-label={p("selectedGame", { game: games(game.id) })}
      className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-line-strong bg-surface p-2 lg:flex-none"
    >
      <div className="screen relative h-12 w-12 shrink-0 overflow-hidden rounded-lg">
        {failed ? (
          <span aria-hidden="true" className="flex h-full w-full items-center justify-center px-1 text-center text-[8px] text-ink-muted">
            {games(game.id)}
          </span>
        ) : (
          <Image
            src={`/game-covers/${game.id}.${extension}`}
            alt=""
            fill
            sizes="48px"
            className="object-contain p-1"
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-ink">{games(game.id)}</p>
        <p className="text-[10px] uppercase tracking-wide text-ink-muted">{home(`gen.${game.gen}`)}</p>
      </div>
      {siblings.length === 2 && (
        <div role="group" aria-label={p("version")} className="flex gap-1 rounded-lg border border-line-strong bg-surface p-1">
          {siblings.map((sibling) => {
            const active = sibling.id === game.id;
            const siblingDex = sibling.pokedexes.includes(dex) ? dex : sibling.pokedexes[0];
            return (
              <Link
                key={sibling.id}
                href={`${pathname}?game=${sibling.id}&dex=${siblingDex}${formSuffix}`}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${active ? "bg-bezel text-white" : "text-ink-muted hover:bg-sunken"}`}
              >
                {p(`short.${sibling.id}`)}
              </Link>
            );
          })}
        </div>
      )}
      <Link
        href="/"
        className="ml-auto flex min-h-11 shrink-0 items-center rounded-lg border border-line-strong px-3 text-xs font-semibold text-guide-shell hover:bg-sunken"
      >
        {p("changeGame")}
      </Link>
    </div>
  );
}

export function PreviewShell({
  game,
  dex,
  activeFormSlug,
  children,
}: {
  game: Game;
  dex: PokedexId;
  activeFormSlug?: string;
  children: ReactNode;
}) {
  const locale = useLocale();
  const home = useTranslations("home");
  const dexNames = useTranslations("dex");
  const common = useTranslations("common");
  const p = useTranslations("preview.shell");
  const pathname = usePathname();
  const isDexPage =
    pathname === "/pokedex" ||
    pathname.startsWith("/pokemon/");
  const query = `?game=${game.id}&dex=${dex}${activeFormSlug && activeFormSlug !== "base" ? `&form=${activeFormSlug}` : ""}`;
  const tabs: [string, string][] = [
    ["/", p("tabGames")],
    ["/game", p("tabHub")],
    ["/pokedex", p("tabDex")],
    ["/moves", p("tabMoves")],
    ["/type-chart", p("tabWeaknesses")],
    ["/tms", p("tabMachines")],
  ];
  return (
    <div className="design-preview text-ink">
      <header className="border-b-8 border-guide-shell-dark bg-guide-shell text-white">
        <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-5 py-5 sm:px-8 lg:px-10">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[5px] border-surface-solid bg-accent-deep shadow-sm"
          >
            <span className="h-8 w-8 rounded-full border-2 border-accent-soft bg-accent">
              <span className="ml-1 mt-1 block h-2 w-2 rounded-full bg-surface-solid" />
            </span>
          </span>
          <div>
            <Link
              href={`/${query}`}
              className="text-2xl font-black tracking-tight"
            >
              POKÉDEX<span className="text-accent-soft">.</span>
            </Link>
            <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.2em]">
              {p("fieldGuide")}
            </p>
          </div>
          <div aria-hidden="true" className="ml-3 hidden gap-2 sm:flex">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-soft" />
            <span className="h-2.5 w-2.5 rounded-full bg-type-electric" />
            <span className="h-2.5 w-2.5 rounded-full bg-type-grass" />
          </div>
          <nav
            aria-label={p("language")}
            className="ml-auto flex gap-1 text-xs font-semibold"
          >
            {["en", "pt"].map((lang) => (
              <Link
                key={lang}
                href={`${pathname}${query}`}
                locale={lang}
                aria-current={locale === lang ? "page" : undefined}
                className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg ${locale === lang ? "bg-surface-solid text-guide-shell" : "hover:bg-guide-shell-dark"}`}
              >
                {lang.toUpperCase()}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-8 lg:px-10 lg:py-8">
        <div className="mb-7 rounded-2xl border border-line bg-surface p-3">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <nav aria-label={p("fieldGuide")} className="flex flex-wrap gap-1">
              {tabs.map(([path, label]) => {
                const active =
                  path === "/pokedex"
                    ? isDexPage
                    : pathname === path;
                return (
                  <Link
                    key={path}
                    href={`${path}${query}`}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold ${active ? "bg-bezel text-white" : "text-ink-muted hover:bg-sunken"}`}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
            {pathname !== "/" && (
              <GameBadge game={game} dex={dex} activeFormSlug={activeFormSlug} pathname={pathname} />
            )}
          </div>
          <p className="mt-3 border-t border-line px-2 pt-3 text-xs text-ink-muted">
            {home(`gen.${game.gen}`)} <span className="mx-2">/</span>{" "}
            {home(`region.${game.region}`)} <span className="mx-2">/</span>{" "}
            {dexNames(`names.${dex}`)}
          </p>
        </div>
        {children}
        <footer className="mt-10 border-t border-line py-5 text-xs leading-5 text-ink-muted">
          <p>{common("footer")}</p>
        </footer>
      </div>
    </div>
  );
}
