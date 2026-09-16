import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale
} from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { Header } from "@/components/Header";
import { AppChrome } from "@/components/AppChrome";
import { Providers } from "@/components/Providers";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"]
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"]
});

export const metadata: Metadata = {
  title: {
    default: "Pokédex",
    template: "%s | Pokédex"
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
  const t = await getTranslations("common");

  return (
    <html
      lang={locale}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider messages={messages}>
          <Providers>
            <AppChrome header={<Header />} footer={<footer className="border-t border-line bg-surface py-6">
              <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 text-xs text-ink-faint">
                <p>{t("footer")}</p>
                <p>
                  {t("artworkCredit", { artist: "温負" })}{" "}
                  <a
                    href="https://alphacoders.com/author/view/62057"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-accent underline-offset-2 hover:text-accent-deep hover:underline"
                  >
                    Alpha Coders
                  </a>
                </p>
              </div>
            </footer>}>
              {props.children}
            </AppChrome>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
