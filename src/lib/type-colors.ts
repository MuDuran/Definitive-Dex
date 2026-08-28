// Canonical Pokémon type hues, as references to the CSS variables declared in
// src/app/globals.css. Components never hardcode a type colour: they hand the
// variable to `.type-badge` / `.type-badge-solid` through the `--t` custom
// property, and those rules derive the tint, text and border with color-mix()
// so contrast holds for pale hues (electric, ice, steel) and dark ones
// (dragon, ghost) alike.
//
// `unknown` is the ???-type carried by Curse in Generations I-III.
export const TYPE_VARS: Record<string, string> = {
  normal: "var(--color-type-normal)",
  fighting: "var(--color-type-fighting)",
  flying: "var(--color-type-flying)",
  poison: "var(--color-type-poison)",
  ground: "var(--color-type-ground)",
  rock: "var(--color-type-rock)",
  bug: "var(--color-type-bug)",
  ghost: "var(--color-type-ghost)",
  steel: "var(--color-type-steel)",
  fire: "var(--color-type-fire)",
  water: "var(--color-type-water)",
  grass: "var(--color-type-grass)",
  electric: "var(--color-type-electric)",
  psychic: "var(--color-type-psychic)",
  ice: "var(--color-type-ice)",
  dragon: "var(--color-type-dragon)",
  dark: "var(--color-type-dark)",
  fairy: "var(--color-type-fairy)",
  unknown: "var(--color-type-unknown)"
};

export function typeVar(type: string): string {
  return TYPE_VARS[type] ?? TYPE_VARS.unknown;
}
