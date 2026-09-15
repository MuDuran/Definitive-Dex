import { getTranslations } from "next-intl/server";
import { exclusivityForGame } from "@/lib/exclusives";
import type { Game } from "@/lib/games";

// M17-C: renders the version-exclusive/trade-only disclosure banner on
// the detail page, directly below the existing dex-number/notInGameDex
// area. Resolved server-side against src/lib/exclusives.ts (M17-B) --
// this component is the ONLY place in the M17-C surface that imports
// that module; DexGrid/PokemonCard never do (see their own M16-C
// bundle-size precedent -- this repeats it for the new data layer).
//
// `formSlug` is always the page's own activeFormSlug ("base" or a real
// registry slug, never undefined) -- per C2 that resolves a split
// species' (e.g. Basculin) OWN row status on its "base" page, not the
// species-level fold, which is exactly what a single detail page should
// disclose about the form it is actually showing.
export async function ExclusivityBanner({
  nationalId,
  game,
  formSlug,
  displayName,
  locale
}: {
  nationalId: number;
  game: Game;
  formSlug: string;
  displayName: string;
  locale: "en" | "pt";
}) {
  const exclusivity = exclusivityForGame(nationalId, game, formSlug);
  if (!exclusivity) return null;

  const t = await getTranslations("detail");
  const tGames = await getTranslations("games");
  const tForms = await getTranslations("forms");
  const listFormat = new Intl.ListFormat(locale, { type: "conjunction" });

  // M17-C review fix (Opus, medium item 2): `scope === "form"` means this
  // status came from a single row -- either a real form-level row (whose
  // `displayName` already carries that form's own label, composed by the
  // page the same way it composes the form switcher's chips) or, per C2,
  // the species-DEFAULT "base" row of a species that ALSO has other rows
  // (Basculin/Kyurem/Necrozma) -- in which case `displayName` is just the
  // bare species name (the page never composes a form label for "base"),
  // which would falsely read as species-wide ("Basculin cannot be
  // obtained...") when only the base/default form is meant. Composing it
  // with the SAME `baseFormLabel` key the form switcher itself shows for
  // its own "base" chip (never inventing a new label) fixes that without
  // touching any other scope/form combination.
  const name =
    exclusivity.scope === "form" && formSlug === "base"
      ? t("nameWithForm", { name: displayName, form: t("baseFormLabel") })
      : displayName;

  const message =
    exclusivity.status === "exclusive"
      ? t("versionExclusive", {
          name,
          others: listFormat.format(exclusivity.notObtainableIn.map((g) => tGames(g)))
        })
      : t("tradeOnly", {
          name,
          game: tGames(game.id),
          others: listFormat.format(exclusivity.obtainableIn.map((g) => tGames(g)))
        });

  let contextSuffix: string | null = null;
  if (exclusivity.context.startsWith("dlc:")) {
    const dlcSlug = exclusivity.context.slice("dlc:".length);
    const pack = tForms.has(`dlcBadge.${dlcSlug}`) ? tForms(`dlcBadge.${dlcSlug}` as never) : dlcSlug;
    contextSuffix = t("exclusiveContext.dlc", { pack });
  } else if (exclusivity.context === "white-forest") {
    contextSuffix = t("exclusiveContext.whiteForest");
  } else if (exclusivity.context === "emerald-national-dex") {
    contextSuffix = t("exclusiveContext.emeraldNationalDex");
  }

  return (
    <div className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm text-ink-muted">
      {message}
      {contextSuffix ? ` ${contextSuffix}` : null}
    </div>
  );
}
