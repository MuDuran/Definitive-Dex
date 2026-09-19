// U6 item 6: turns a resolved src/lib/descriptions.ts `Description` into
// the plain-data shape Tooltip.tsx renders (TooltipText below). Only a
// TYPE import from descriptions.ts (erased at compile time, never a real
// module evaluation -- `import "server-only"` guards the VALUE exports
// that file makes, not its exported types), so this module itself carries
// no server-only restriction and is safe for a server page to call once
// per description before handing the result down to a client component.
//
// `fromGame` names the SOURCE game (not the currently viewed one) when the
// text was resolved from a different version group -- e.g. viewing
// Thunderbolt under Pokémon Red shows Gold/Silver's text, so the note
// reads "Pokémon Gold text", not "Pokémon Red text". This mirrors
// FlavorText.tsx's own fallback-note shape (GAMES.find by the source
// version group) but, unlike flavorVersionFallback's two-game phrasing,
// only ever needs the source game's own translated name.
import { GAMES, type Game } from "@/lib/games";
import type { Description } from "@/lib/descriptions";

export interface TooltipText {
  text: string;
  /** Translated name of the game the text actually came from, set only
   * when that differs from the game being viewed. */
  fromGame?: string;
  /** True on the pt locale -- PokeAPI/Bulbapedia have no Portuguese text
   * for abilities or moves, the same gap FlavorText.tsx already discloses
   * via detail.flavorEnglishOnly. */
  englishOnly?: boolean;
}

export function tooltipText(
  description: Description | null | undefined,
  game: Game,
  locale: string,
  translateGame: (gameId: string) => string
): TooltipText | null {
  if (!description) return null;
  const differs = description.from !== game.versionGroupName;
  const source: Game | undefined = differs ? GAMES.find((g) => g.versionGroupName === description.from) : undefined;
  return {
    text: description.text,
    fromGame: source ? translateGame(source.id) : undefined,
    englishOnly: locale === "pt"
  };
}

/** Applies `tooltipText` across a whole moveDescriptionsForGame/
 * abilityDescriptionsForGame map -- the shape every U6 page (moves,
 * tms, pokemon/[id], moves/[move]) needs before handing descriptions
 * down to a client component. */
export function tooltipTextMap(
  descriptions: Record<string, Description>,
  game: Game,
  locale: string,
  translateGame: (gameId: string) => string
): Record<string, TooltipText> {
  const out: Record<string, TooltipText> = {};
  for (const name of Object.keys(descriptions)) {
    const resolved = tooltipText(descriptions[name], game, locale, translateGame);
    if (resolved) out[name] = resolved;
  }
  return out;
}
