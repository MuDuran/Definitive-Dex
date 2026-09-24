"use client";

import Image from "next/image";
import { useState } from "react";

/** Official artwork, by national dex id. Same remote source PreviewShell and
 *  AllSpeciesCatalog already use; `next.config.ts` allow-lists
 *  raw.githubusercontent.com under images.remotePatterns. Intrinsic size is
 *  475x475 for every file in this set. */
const artworkUrl = (id: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

const ARTWORK_INTRINSIC = 475;

/**
 * One specimen's official artwork, with a graceful static fallback.
 *
 * The artwork is remote, so it can fail -- offline, rate limit, or (the case
 * that actually bites in this repo) an id whose artwork file simply does not
 * exist upstream and 404s. The caller always reserves the box and this
 * component only ever paints INSIDE it, so a failure swaps the artwork for a
 * locally drawn specimen plate without shifting a single pixel of layout:
 * both branches render one element carrying the identical `className`, and
 * that className is what owns the width/height. Nothing about the box is
 * derived from the image.
 *
 * `failed` is keyed to nothing but this component instance, so a card that
 * changes species remounts its own state via the `key` its caller gives it.
 * The image is decorative: the card prints the species name beside it, so it
 * is hidden from assistive technology (`alt=""` + aria-hidden) rather than
 * duplicating that name.
 *
 * Client component only because `onError` must be a serialized callback
 * (see node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md).
 */
export function SpecimenArtwork({
  id,
  sizes,
  className = "",
  settle = true
}: {
  id: number;
  sizes: string;
  className?: string;
  /** Play the one-shot arrival animation (`.home-specimen`). The carousel
   *  turns this off: its cards arrive by sliding, and a second animation on
   *  top of that reads as a stutter. */
  settle?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const decor = settle ? "home-specimen" : "";

  if (failed) {
    return (
      <span
        aria-hidden="true"
        data-specimen-fallback="true"
        className={`${decor} grid place-items-center ${className}`}
      >
        {/* Drawn in currentColor so the plate reads on the cream screen and
            on the red masthead alike, at 48px and at 200px. No caption: the
            caller already prints the specimen line beside it. */}
        <svg
          viewBox="0 0 64 64"
          role="presentation"
          focusable="false"
          className="h-4/5 w-4/5 opacity-50"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        >
          <circle cx="32" cy="32" r="25" strokeDasharray="5 4" />
          <path d="M7 32h50" />
          <circle cx="32" cy="32" r="8" />
        </svg>
      </span>
    );
  }

  return (
    <Image
      src={artworkUrl(id)}
      alt=""
      aria-hidden="true"
      data-specimen="true"
      width={ARTWORK_INTRINSIC}
      height={ARTWORK_INTRINSIC}
      sizes={sizes}
      onError={() => setFailed(true)}
      className={`${decor} object-contain ${className}`}
    />
  );
}
