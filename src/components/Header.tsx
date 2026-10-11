import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { GameSelector } from "./GameSelector";
import { GenNav } from "./GenNav";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

export function Header() {
  const t = useTranslations("common");

  return (
    <header className="sticky top-0 z-10 border-b border-line-strong bg-brand">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <Pokeball />
          <span className="text-lg font-bold tracking-tight text-white">
            {t("brand")}
          </span>
        </Link>
        <Suspense fallback={null}>
          <GenNav />
        </Suspense>
        <div className="ml-auto flex items-center gap-3">
          <Suspense fallback={null}>
            <ThemeSwitcher />
            <GameSelector />
            <LocaleSwitcher />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

function Pokeball() {
  return (
    <span
      aria-hidden
      className="relative h-6 w-6 rounded-full border-2 border-white bg-[linear-gradient(to_bottom,var(--color-bezel)_48%,white_48%)]"
    >
      <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bezel bg-white" />
    </span>
  );
}
