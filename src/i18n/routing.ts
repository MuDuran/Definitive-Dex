import { defineRouting } from "next-intl/routing";
import { createNavigation } from "next-intl/navigation";

// Locales supported by the site. "en" is the default (no prefix required).
export const routing = defineRouting({
  locales: ["en", "pt"],
  defaultLocale: "en"
});

export type Locale = (typeof routing.locales)[number];

// Navigation helpers that keep the locale prefix in sync with the URL.
export const { Link, redirect, permanentRedirect, usePathname, useRouter } =
  createNavigation(routing);
