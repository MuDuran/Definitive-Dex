"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { useGameContext } from "@/lib/use-game-context";

const linkCls =
  "whitespace-nowrap text-xs font-semibold uppercase tracking-wider transition-colors";

// Section-style navigation for the current generation: jump links to the
// dex/TM sections on the gen page, plus the moves and type-chart
// subpages. Lives in the red header, so `text-white` is the on-brand
// convention already used there (see GameSelector/Header).
export function GenNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const { gen, activeGame } = useGameContext();

  const isMoves = /^\/gen\/\d+\/moves(?:\/|$)/.test(pathname);
  const isTypeChart = /^\/gen\/\d+\/type-chart(?:\/|$)/.test(pathname);
  const isGenPage = !isMoves && !isTypeChart && /^\/gen\/\d+(?:\/|$)/.test(pathname);

  const base = `/gen/${gen}?game=${activeGame.id}`;

  const links = [
    // TMs is an in-page anchor with no route of its own, so its hash
    // isn't tracked here — it never renders as the active link.
    { href: `${base}#dex`, label: t("dex"), active: isGenPage },
    { href: `${base}#tms`, label: t("tms"), active: false },
    { href: `/gen/${gen}/moves?game=${activeGame.id}`, label: t("moves"), active: isMoves },
    {
      href: `/gen/${gen}/type-chart?game=${activeGame.id}`,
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
