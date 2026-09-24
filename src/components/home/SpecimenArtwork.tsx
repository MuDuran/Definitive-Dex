"use client";

import Image from "next/image";
import { useState } from "react";

/** Primeape's official artwork. Same remote source PreviewShell already uses;
 *  `next.config.ts` allow-lists raw.githubusercontent.com under
 *  images.remotePatterns. Intrinsic size is 475x475. */
const PRIMEAPE_ARTWORK =
  "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/57.png";

const ARTWORK_INTRINSIC = 475;

/**
 * Primeape, with a graceful static fallback.
 *
 * The artwork is remote, so it can fail (offline, rate limit, upstream 404).
 * The caller always reserves the box — this component only ever paints inside
 * it — so a failure swaps the artwork for a locally drawn specimen plate
 * without shifting a single pixel of layout. The image is decorative: the
 * surrounding copy already names the page, so it is hidden from assistive
 * technology (`alt=""` + aria-hidden) rather than duplicating the heading.
 *
 * Client component only because `onError` must be a serialized callback
 * (see node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md).
 */
export function SpecimenArtwork({
  sizes,
  className = ""
}: {
  sizes: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        aria-hidden="true"
        data-specimen-fallback="true"
        className={`home-specimen grid place-items-center ${className}`}
      >
        {/* Drawn in currentColor so the plate reads on the cream screen and
            on the red masthead alike, at 48px and at 200px. No caption: the
            hero screen already prints the specimen line beneath it. */}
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
      src={PRIMEAPE_ARTWORK}
      alt=""
      aria-hidden="true"
      data-specimen="true"
      width={ARTWORK_INTRINSIC}
      height={ARTWORK_INTRINSIC}
      sizes={sizes}
      onError={() => setFailed(true)}
      className={`home-specimen object-contain ${className}`}
    />
  );
}
