"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";

type ThemeChoice = "light" | "dark" | "system";

function isThemeChoice(value: string | undefined): value is ThemeChoice {
  return value === "light" || value === "dark" || value === "system";
}

function getThemeSnapshot(): ThemeChoice {
  const choice = document.documentElement.dataset.themeChoice;
  return isThemeChoice(choice) ? choice : "system";
}

function getServerThemeSnapshot(): ThemeChoice {
  return "system";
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
  const choice = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  function changeTheme(value: string) {
    if (!isThemeChoice(value)) return;
    try {
      window.localStorage.setItem("primedex-theme", value);
    } catch {
      // The current tab still applies the selection when storage is unavailable.
    }
    window.dispatchEvent(new CustomEvent("primedex-theme-change", { detail: value }));
  }

  return (
    <label className="theme-switcher-wrap">
      <span className="sr-only">{t("themeLabel")}</span>
      <select
        className="theme-switcher"
        aria-label={t("themeLabel")}
        value={choice}
        onChange={(event) => changeTheme(event.currentTarget.value)}
      >
        <option value="system">{t("themeSystem")}</option>
        <option value="light">{t("themeLight")}</option>
        <option value="dark">{t("themeDark")}</option>
      </select>
    </label>
  );
}
