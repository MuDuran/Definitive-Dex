"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { useGameContext } from "@/lib/use-game-context";
import { gameQuery } from "@/lib/games";

const linkCls =
  "whitespace-nowrap text-xs font-semibold uppercase tracking-wider transition-colors";

// Section-style navigation for the current generation: jump links to the
// dex/TM sections on the gen page, plus the moves and type-chart
// subpages. Lives in the red header, so `text-white` is the on-brand
// convention already used there (see GameSelector/Header).
export function GenNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const { gen, activeGame, activeDex } = useGameContext();

  const isMoves = /^\/gen\/\d+\/moves(?:\/|$)/.test(pathname);
  const isTypeChart = /^\/gen\/\d+\/type-chart(?:\/|$)/.test(pathname);
  const isGenPage = !isMoves && !isTypeChart && /^\/gen\/\d+(?:\/|$)/.test(pathname);

  const dexQuery = gameQuery(activeGame, activeDex);
  const plainQuery = gameQuery(activeGame);
  const base = `/gen/${gen}`;

  // Fix round (M12 Task d): this label used to hardcode "TMs & HMs" on
  // every generation, including Gen VII games (Sun/Moon/Ultra Sun/Ultra
  // Moon/Let's Go Pikachu/Eevee) whose capabilities.hasHms is false --
  // HMs were removed from the series starting Generation VII. Capability-
  // aware now, same distinction TmList already makes for its own heading.
  const tmsLabel = activeGame.capabilities.hasHms
    ? t("tms")
    : activeGame.capabilities.hasTrs
      ? t("tmsTrs")
      : t("tmsOnly");

  const links = [
    // TMs is an in-page anchor with no route of its own, so its hash
    // isn't tracked here — it never renders as the active link.
    { href: `${base}${dexQuery}#dex`, label: t("dex"), active: isGenPage },
    // Legends: Arceus (PLA_CAPS.hasTms: false, M14-e): there is no TM
    // section on the gen page at all (TmList renders nothing), so this
    // link must not exist either -- it would point at an anchor with
    // nothing there.
    ...(activeGame.capabilities.hasTms
      ? [{ href: `${base}${dexQuery}#tms`, label: tmsLabel, active: false }]
      : []),
    { href: `/gen/${gen}/moves${plainQuery}`, label: t("moves"), active: isMoves },
    {
      href: `/gen/${gen}/type-chart${plainQuery}`,
      label: t("typeChart"),
      active: isTypeChart
    }
  ];

  return (
    <nav
      aria-label={t("label")}
      className="order-last flex w-full items-center gap-4 overflow-x-auto whitespace-nowrap md:order-none md:w-auto"
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={link.active ? "page" : undefined}
          className={`${linkCls} text-white ${
            link.active
              ? "underline decoration-2 underline-offset-4"
              : "no-underline hover:underline hover:decoration-2 hover:underline-offset-4"
          }`}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
