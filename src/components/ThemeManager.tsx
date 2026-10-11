"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";

type ThemeChoice = "light" | "dark" | "system";
let rememberedChoice: ThemeChoice | undefined;

function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "light" || value === "dark" || value === "system";
}

function readThemeChoice(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem("primedex-theme");
    rememberedChoice = isThemeChoice(stored) ? stored : "system";
    return rememberedChoice;
  } catch {
    const documentChoice = document.documentElement.dataset.themeChoice;
    if (isThemeChoice(documentChoice)) {
      rememberedChoice = documentChoice;
      return documentChoice;
    }
    return rememberedChoice ?? "system";
  }
}

export function ThemeManager() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    let choice = readThemeChoice();
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const apply = () => {
      const theme = choice === "system"
        ? media.matches ? "dark" : "light"
        : choice;
      const root = document.documentElement;
      root.dataset.themeChoice = choice;
      root.dataset.theme = theme;
      root.style.colorScheme = theme;
      window.dispatchEvent(new Event("primedex-theme-refresh"));
    };

    const onThemeChange = (event: Event) => {
      const nextChoice = (event as CustomEvent<unknown>).detail;
      if (!isThemeChoice(nextChoice)) return;
      choice = nextChoice;
      rememberedChoice = nextChoice;
      apply();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "primedex-theme") return;
      choice = isThemeChoice(event.newValue) ? event.newValue : "system";
      rememberedChoice = choice;
      apply();
    };

    apply();
    media.addEventListener("change", apply);
    window.addEventListener("primedex-theme-change", onThemeChange);
    window.addEventListener("storage", onStorage);

    return () => {
      media.removeEventListener("change", apply);
      window.removeEventListener("primedex-theme-change", onThemeChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [pathname]);

  return null;
}
