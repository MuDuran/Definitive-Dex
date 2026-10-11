import Image from "next/image";
import { Link, routing } from "@/i18n/routing";
import { SpecimenArtwork } from "./SpecimenArtwork";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

/**
 * The home page's own masthead.
 *
 * Deliberately NOT PreviewShell: that shell carries the game-context tab bar
 * and breadcrumb, which mean nothing before a game has been picked. This is
 * the mark, one lens, and the language control -- nothing else, so the four
 * destinations stay high on the page.
 *
 * Server-rendered: the only interactive parts are locale links, and the
 * current locale is known from the route segment, so no client JS is needed.
 * The locale links point at "/" with next-intl's `locale` prop, the same
 * locale-aware pattern PreviewShell uses.
 */
export function HomeMasthead({
  locale,
  brand,
  eyebrow,
  languageLabel
}: {
  locale: string;
  brand: string;
  eyebrow: string;
  languageLabel: string;
}) {
  return (
    <header className="home-masthead border-b-4 border-guide-shell-dark bg-guide-shell text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:gap-4 sm:px-8 sm:py-4">
        <span
          aria-hidden="true"
          className="relative block h-12 w-12 shrink-0 sm:h-14 sm:w-14"
        >
          <SpecimenArtwork
            id={57}
            sizes="(max-width: 639px) 48px, 56px"
            className="absolute bottom-0 left-0 h-10 w-10 sm:h-12 sm:w-12"
          />
          <Image
            src="/pokedex-devices/frlg.png"
            alt=""
            width={500}
            height={532}
            sizes="(max-width: 639px) 22px, 26px"
            className="absolute bottom-0 right-0 z-10 h-[22px] w-[22px] object-contain sm:h-[26px] sm:w-[26px]"
          />
        </span>

        <div className="min-w-0">
          <p className="brand-wordmark text-xl leading-tight sm:text-2xl">
            {brand}
          </p>
          <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] sm:text-[10px] sm:tracking-[0.2em]">
            {eyebrow}
          </p>
        </div>

        {/* The lens: hardware character, not a control -- decorative, inert,
            and lit once on arrival by the .home-lens keyframes. */}
        <span
          aria-hidden="true"
          className="home-lens relative ml-1 hidden h-7 w-7 shrink-0 rounded-full sm:block"
        />

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ThemeSwitcher />
          <nav
            aria-label={languageLabel}
            className="flex shrink-0 gap-1 text-xs font-semibold"
          >
            {routing.locales.map((lang) => (
              <Link
                key={lang}
                href="/"
                locale={lang}
                aria-current={locale === lang ? "page" : undefined}
                className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg ${
                  locale === lang
                    ? "bg-surface-solid text-guide-shell"
                    : "hover:bg-guide-shell-dark"
                }`}
              >
                {lang.toUpperCase()}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
