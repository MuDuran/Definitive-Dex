import { getTranslations } from "next-intl/server";
import type { GenAbility } from "@/lib/gen-data";

// Abilities didn't exist before Generation 3, so the caller only renders
// this when lib/gen-data's abilitiesForGen returns a non-null list.
// Purely static per-gen data — renders server-side.
//
// Hidden abilities didn't exist in Gen III (isHidden is always false in
// the currently seeded data), but the badge below renders unconditionally
// off `isHidden` so a later-gen data file with real hidden abilities
// needs no UI change here.
function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function AbilityList({ abilities }: { abilities: GenAbility[] }) {
  const t = await getTranslations("detail");

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">
        {t("abilitiesTitle")}
      </h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {abilities.map((ability) => (
          <span
            key={ability.name}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-sunken px-3 py-1 text-sm text-ink"
          >
            {prettify(ability.name)}
            {ability.isHidden && (
              <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold uppercase text-ink-muted">
                {t("hiddenAbility")}
              </span>
            )}
          </span>
        ))}
      </div>
    </section>
  );
}
