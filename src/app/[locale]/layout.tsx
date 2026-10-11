import type { Metadata } from "next";
import { Chakra_Petch, Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import {
  getMessages,
  setRequestLocale
} from "next-intl/server";
import { notFound } from "next/navigation";
import Script from "next/script";
import { routing } from "@/i18n/routing";
import { Providers } from "@/components/Providers";
import { ThemeManager } from "@/components/ThemeManager";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"]
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"]
});

const chakraPetch = Chakra_Petch({
  variable: "--font-chakra-petch",
  weight: "700",
  subsets: ["latin"]
});

export const metadata: Metadata = {
  title: {
    default: "Primedex",
    template: "%s | Primedex"
  },
  description:
    "A Pokédex for Pokémon games — dex, moves, TMs, HMs and type weaknesses per game."
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// Acts as the root layout: the app lives entirely under /[locale].
export default async function LocaleLayout(
  props: LayoutProps<"/[locale]">
) {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  const messages = await getMessages();

  return (
    <html
      lang={locale}
      className={`${geistSans.variable} ${geistMono.variable} ${chakraPetch.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <Script
          id="primedex-theme-bootstrap"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(() => {
              const valid = (value) => value === "light" || value === "dark" || value === "system";
              const root = document.documentElement;
              let choice = "system";
              try {
                const stored = window.localStorage.getItem("primedex-theme");
                if (valid(stored)) choice = stored;
              } catch {}
              let dark = false;
              try { dark = window.matchMedia("(prefers-color-scheme: dark)").matches; } catch {}
              const theme = choice === "system" ? dark ? "dark" : "light" : choice;
              root.dataset.themeChoice = choice;
              root.dataset.theme = theme;
              root.style.colorScheme = theme;
            })();`,
          }}
        />
        <ThemeManager />
        <NextIntlClientProvider messages={messages}>
          <Providers>
            <main className="flex-1">{props.children}</main>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
