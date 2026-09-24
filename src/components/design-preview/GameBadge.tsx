"use client";

import { useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import type { Game } from "@/lib/games";
import { pairSiblingsOf } from "@/lib/game-pairs";
import type { PokedexId } from "@/lib/dex";
import type { DexView } from "@/lib/dex-views";

// Same extension rule GameCatalog.tsx's own Cover uses (duplicated, not
// shared -- a five-entry Set literal isn't worth a module for two
// call sites, matching this project's existing tolerance for this exact
// kind of small duplication, e.g. speciesDisplayName/displayName across
// several detail/preview components).
const JPG_COVER_GAMES = new Set(["emerald", "diamond", "pearl", "heartgold", "soulsilver"]);

// U7: extracted verbatim (in behaviour) out of PreviewShell.tsx's tab row,
// where the badge sat half-hidden in a corner (user feedback item b) --
// every page now renders it inline, inside its OWN header card, right
// where the reader is already looking (Hub top-right, Pokédex/Moves/
// WeaknessGuide/MachineCatalog/move-page header cards, and the record
// page's dex-number row / not-in-game panels). `usePathname()` is read
// internally (not threaded through as a prop) since every call site wants
// the CURRENT route for the version-toggle pills' href, and the shell no
// longer has a pathname of its own to hand down for this purpose.
export function GameBadge({
  game,
  dex,
  view,
  activeFormSlug,
  align = "start",
  className = "",
}: {
  game: Game;
  dex: PokedexId;
  view?: DexView;
  activeFormSlug?: string;
  align?: "start" | "end";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const games = useTranslations("games");
  const home = useTranslations("home");
  const p = useTranslations("preview.shell");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const siblings = pairSiblingsOf(game);
  const formSuffix = activeFormSlug && activeFormSlug !== "base" ? `&form=${activeFormSlug}` : "";
  const method = pathname === "/moves" || pathname.startsWith("/moves/") ? searchParams.get("method") : null;
  const methodSuffix = method && ["level-up", "machine", "tutor", "egg"].includes(method) ? `&method=${method}` : "";
  const extension = JPG_COVER_GAMES.has(game.id) ? "jpg" : "png";

  return (
    <div
      role="group"
      aria-label={p("selectedGame", { game: games(game.id) })}
      // `flex-auto` (flex-basis: auto), not `flex-1` (flex-basis: 0%), for
      // the exact same reason as the cover+name group below: the record
      // page's dex-number row (pokemon/[id]/page.tsx) places this whole
      // component as a flex item inside ITS OWN `flex flex-wrap
      // justify-between` row, and a 0%-basis item there is invisible to
      // THAT row's own line-fitting math too -- measured live at 375px
      // with a paired game (Scarlet): the row never wrapped the badge to
      // its own line, squeezing the entire badge into ~106px of leftover
      // space (name truncated to "Po...", page overflow +123px). Every
      // OTHER call site places this component inside a `flex-col`
      // container (column main axis on mobile, wrap math doesn't apply)
      // or alone in a card, so this change is a no-op for them.
      className={`flex min-w-0 flex-auto flex-wrap items-center gap-3 rounded-xl border border-guide-shell/40 bg-brand-soft/60 p-3 shadow-sm lg:flex-none ${align === "end" ? "lg:ml-auto" : ""} ${className}`}
    >
      {/* B2 (Opus review, U7 follow-up): cover + name stay together as
          their own nested flex group so this is the piece that keeps its
          line when the OUTER root wraps. `flex-auto` (flex-basis: auto),
          NOT `flex-1` (flex-basis: 0%), is required here: a 0%-basis item
          contributes ZERO to a flex-wrap container's line-fitting
          calculation, so the browser never actually wraps the second
          group to its own line -- it keeps both groups on one line and
          starves this one down to whatever the second group's content
          doesn't use (measured live: 32px, cover-thumbnail-only, with the
          name collapsed to 0 width). `flex-auto`'s real content-based
          basis is what makes the wrap trigger when the two groups
          together don't fit. */}
      <div className="flex min-w-0 flex-auto items-center gap-3">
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
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-guide-shell">{p("currentGame")}</p>
          <p className="truncate text-sm font-semibold text-ink">{games(game.id)}</p>
          <p className="text-[10px] uppercase tracking-wide text-ink-muted">{home(`gen.${game.gen}`)}</p>
        </div>
      </div>
      {/* B2: the version pills + "Change game" link are free to drop to
          their own second line at a narrow width -- grouped together so
          they wrap as one unit. The flex-wrap LINE-BREAK decision above
          (whether this group shares line 1 with cover+name, or gets its
          own line) is made from each item's unshrunk hypothetical size
          regardless of flex-shrink, so `shrink-0` was never needed for
          that -- and actively broke the case where THIS group, alone on
          its own line, is itself wider than the line (measured live:
          Let's Go Pikachu's long pill labels, "Let's Go, Pikachu!" +
          "Let's Go, Eevee!" + "Change game" = 396px against a ~291px
          line): `shrink-0` blocked this group from shrinking to fit that
          line at all, so it rendered at full width and overflowed the
          root instead of wrapping its OWN children (`flex-wrap` here) to
          a further sub-line. Default shrink (no `shrink-0`) lets it do
          that. `ml-auto` stays deferred to `sm:` so it doesn't force the
          root wider than its content on mobile. */}
      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        {siblings.length === 2 && (
          <div role="group" aria-label={p("version")} className="flex min-w-0 max-w-full flex-wrap items-center gap-1 rounded-lg border border-line-strong bg-surface-solid p-1">
            {siblings.map((sibling) => {
              const active = sibling.id === game.id;
              const siblingDex = sibling.pokedexes.includes(dex) ? dex : sibling.pokedexes[0];
              const dexQuery = view === "national" ? "" : `&dex=${siblingDex}`;
              return (
                <Link
                  key={sibling.id}
                  href={`${pathname}?game=${sibling.id}${dexQuery}${view && view !== "regional" ? `&view=${view}` : ""}${formSuffix}${methodSuffix}`}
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
          href="/games"
          className="flex min-h-11 shrink-0 items-center rounded-lg border border-guide-shell bg-guide-shell px-4 text-sm font-bold text-white shadow-sm hover:bg-guide-shell-dark"
        >
          {p("changeGame")}
        </Link>
      </div>
    </div>
  );
}
