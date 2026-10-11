"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "./TypeBadge";
import { resolveDex, type DexEntry } from "@/lib/dex";
import { gameQuery, type Game } from "@/lib/games";
import { isBattleFormSlug } from "@/lib/battle-form-guard";

// One dex entry: retro (game-accurate) sprite, this pokédex's entry
// number, name, types. `types` is resolved by the caller for the
// selected game's generation. The whole card links to the detail page,
// carrying the current `?game=` context along so the detail page
// resolves the same game/generation.
//
// M16-C: `formSlug` (the arriving dex's PRIMARY form for this species,
// per src/lib/forms.ts's primaryFormForDex) switches the URL to
// `&form=<slug>` and, together with `label`, renders a form-label chip.
// "base" (or omitted) renders exactly as before this milestone. Battle
// forms (Mega/Gigantamax) never reach this prop -- grids only ever show
// a species' ordinary (non-battle) primary form, per the brief.
//
// M16-C review fix 9 (bundle size): `sprite` and `label` are now
// resolved by the SERVER caller (the page component, via
// src/lib/forms.ts's formSpriteForGame/formLabel) and passed down as
// plain props, instead of this "use client" component importing
// forms.ts itself -- forms.ts pulls in ~575 KB of committed data
// (registry/dex-forms/mega-availability/gen6-9/citation prose), all of
// which used to ship to the browser on every dex grid page purely
// because this component and DexGrid imported it. Grid pages no longer
// depend on forms.ts at all; only the detail page's client components
// (EvolutionChainView, MoveTable, which genuinely need to resolve forms
// against a live-fetched PokeAPI chain in the browser) still do.
export function PokemonCard({
  entry,
  game,
  types,
  formSlug,
  sprite,
  label,
  exclusivity
}: {
  entry: DexEntry;
  game: Game;
  types: string[];
  formSlug?: string;
  sprite: string | null;
  label?: string;
  /** M17-C: species-level exclusivity status for the ACTIVE game, resolved
   * server-side by the page component (gen/[genId]/page.tsx) via
   * src/lib/exclusives.ts's exclusivityForGame -- a plain literal union,
   * never the resolver or its data file, so this "use client" component
   * never imports either (same bundle-size rule DexGridFormInfo already
   * follows for src/lib/forms.ts). */
  exclusivity?: "exclusive" | "trade-only";
}) {
  // M16-C review fix 9: "battle forms never reach grids" was previously
  // enforced only inside formsForGame's dex-forms row filter -- a
  // mutation test showed nothing stops a DIFFERENT resolver (or a future
  // regression in this component's own caller) from handing a Mega/
  // Primal/Gigantamax slug straight to a card. This is defense-in-depth
  // at the render boundary itself: fail loudly in dev rather than
  // silently rendering a species that can't actually appear this way.
  if (process.env.NODE_ENV !== "production" && formSlug && formSlug !== "base" && isBattleFormSlug(formSlug)) {
    throw new Error(
      `PokemonCard: "${formSlug}" is a battle-form (Mega/Primal/Gigantamax) slug -- battle forms must never be rendered in a dex grid card.`
    );
  }
  const isForm = !!formSlug && formSlug !== "base";
  const searchParams = useSearchParams();
  const activeDex = resolveDex(game, searchParams.get("dex"));
  const href = `/pokemon/${entry.id}${gameQuery(game, activeDex)}${isForm ? `&form=${formSlug}` : ""}`;
  const tDex = useTranslations("dex");
  const tGames = useTranslations("games");

  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-4 shadow-sm transition-shadow hover:border-brand hover:shadow-md"
    >
      <div className="screen flex h-24 w-24 items-center justify-center rounded-lg">
        {sprite ? (
          <Image
            src={sprite}
            alt={entry.name}
            width={96}
            height={96}
            unoptimized
            className="h-20 w-20 object-contain"
          />
        ) : (
          <div className="h-20 w-20 rounded-full bg-sunken" />
        )}
      </div>
      <span className="font-mono text-xs text-ink-faint">
        #{String(entry.entryNumber).padStart(3, "0")}
      </span>
      <h3 className="text-sm font-semibold capitalize text-ink">
        {entry.name.replace(/-/g, " ")}
      </h3>
      {((isForm && label) || exclusivity) && (
        <div className="flex flex-wrap items-center justify-center gap-1">
          {isForm && label && (
            <span className="rounded-full bg-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
              {label}
            </span>
          )}
          {exclusivity && (
            <span className="rounded-full bg-sunken px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
              {exclusivity === "exclusive" ? tDex("chipExclusive", { game: tGames(game.id) }) : tDex("chipTradeOnly")}
            </span>
          )}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-1">
        {types.map((type) => (
          <TypeBadge key={type} type={type} />
        ))}
      </div>
    </Link>
  );
}
