"use client";

import { useState } from "react";
import Image from "next/image";

/**
 * Record header artwork (D2): official artwork first (modern art, deliberate
 * design choice while types/stats/moves stay generation-accurate), falling
 * back to the game sprite the production detail page already uses, then to
 * a text notice. Client `onError` chain -- same pattern as FieldGuide's
 * Artwork and GameCatalog's Cover -- since not every registry pokemonId has
 * an official-artwork file (probed: base species and Alolan/Galarian/
 * Paldean/Mega/Gigantamax/regional forms all resolve; some far-out
 * PokeAPI pokemon-FORM ids do not).
 */
export function RecordArtwork({ artwork, sprite, alt, unavailableText }: { artwork: string; sprite: string | null; alt: string; unavailableText: string }) {
  const [stage, setStage] = useState<"artwork" | "sprite" | "none">("artwork");
  if (stage === "artwork") {
    return <Image src={artwork} alt={alt} width={260} height={260} className="h-52 w-52 object-contain" onError={() => setStage(sprite ? "sprite" : "none")} />;
  }
  if (stage === "sprite" && sprite) {
    return <Image src={sprite} alt={alt} width={260} height={260} unoptimized className="h-52 w-52 object-contain" onError={() => setStage("none")} />;
  }
  return <span className="text-sm text-ink-muted">{unavailableText}</span>;
}
