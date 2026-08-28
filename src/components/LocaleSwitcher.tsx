"use client";

import { useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";

const LOCALES = ["en", "pt"] as const;

// EN/PT toggle. Keeps the current path and query (?game=…) intact.
export function LocaleSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams?.toString();

  return (
    <div className="flex rounded-full border border-zinc-700 p-0.5 text-xs font-semibold">
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() =>
            router.replace(`${pathname}${query ? `?${query}` : ""}`, {
              locale: l
            })
          }
          className={
            l === locale
              ? "rounded-full bg-red-600 px-2.5 py-1 text-white"
              : "rounded-full px-2.5 py-1 text-zinc-400 hover:text-white"
          }
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
