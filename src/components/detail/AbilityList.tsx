import { getTranslations } from "next-intl/server";
import type { GenAbility } from "@/lib/gen-data";
import { AbilityChip } from "./AbilityChip";
import type { TooltipText } from "@/lib/tooltip-text";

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

// U6 item 6: `descriptions` is computed server-side by pokemon/[id]/page.tsx
// (abilityDescriptionsForGame(game), resolved through
// src/lib/tooltip-text.ts into plain TooltipText values) and passed down
// as a lookup by ability name -- this stays a server component; each chip
// is handed off to the small client child AbilityChip.tsx, which is the
// only place that actually needs Tooltip.tsx's hover/focus/click hooks.
export async function AbilityList({
  abilities,
  descriptions,
  embedded = false,
}: {
  abilities: GenAbility[];
  descriptions: Record<string, TooltipText>;
  embedded?: boolean;
}) {
  const t = await getTranslations("detail");

  return (
    <section className={embedded ? "mt-5" : "mt-8 rounded-2xl border border-line bg-surface p-6 shadow-sm"}>
      {embedded ? (
        <h3 className="text-sm font-semibold text-ink">
          {t("abilitiesTitle")}
        </h3>
      ) : (
        <h2 className="text-lg font-semibold text-ink">
          {t("abilitiesTitle")}
        </h2>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {abilities.map((ability) => (
          <AbilityChip
            key={ability.name}
            label={prettify(ability.name)}
            hiddenLabel={t("hiddenAbility")}
            isHidden={ability.isHidden}
            description={descriptions[ability.name] ?? null}
          />
        ))}
      </div>
    </section>
  );
}
