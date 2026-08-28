import { getTranslations } from "next-intl/server";

// Abilities didn't exist before Generation 3, so the caller only renders
// this when lib/gen-data's abilitiesForGen returns a non-null list.
// Purely static per-gen data — renders server-side.
function prettify(name: string): string {
  return name
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function AbilityList({ abilities }: { abilities: string[] }) {
  const t = await getTranslations("detail");

  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-ink">
        {t("abilitiesTitle")}
      </h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {abilities.map((ability) => (
          <span
            key={ability}
            className="rounded-full border border-line bg-sunken px-3 py-1 text-sm text-ink"
          >
            {prettify(ability)}
          </span>
        ))}
      </div>
    </section>
  );
}
