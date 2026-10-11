"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";

type ResolvedTheme = "light" | "dark";

function isResolvedTheme(value: string | undefined): value is ResolvedTheme {
  return value === "light" || value === "dark";
}

function getThemeSnapshot(): ResolvedTheme {
  const theme = document.documentElement.dataset.theme;
  return isResolvedTheme(theme) ? theme : "light";
}

function getServerThemeSnapshot(): ResolvedTheme {
  return "light";
}

function subscribeToTheme(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === "primedex-theme") onChange();
  };
  window.addEventListener("primedex-theme-change", onChange);
  window.addEventListener("primedex-theme-refresh", onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("primedex-theme-change", onChange);
    window.removeEventListener("primedex-theme-refresh", onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function ThemeSwitcher() {
  const t = useTranslations("common");
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  function changeTheme(value: ResolvedTheme) {
    try {
      window.localStorage.setItem("primedex-theme", value);
    } catch {
      // The current tab still applies the selection when storage is unavailable.
    }
    window.dispatchEvent(new CustomEvent("primedex-theme-change", { detail: value }));
  }

  return (
    <button
      className="theme-switcher-button"
      type="button"
      aria-label={theme === "light" ? t("themeActionDark") : t("themeActionLight")}
      title={theme === "light" ? t("themeActionDark") : t("themeActionLight")}
      onClick={() => changeTheme(theme === "light" ? "dark" : "light")}
    >
      {theme === "light" ? (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <path
            d="M20.2 15.1A8.4 8.4 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1Z"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      ) : (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="3.8" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </svg>
      )}
    </button>
  );
}
