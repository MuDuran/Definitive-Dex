# Game cover assets

The design-preview game library uses the 38 local images in `public/game-covers/`.
Each image is a roughly 400px Bulbagarden Archives thumbnail selected from the
English box-art file in the public `Category:Game_covers` catalogue. The exact
file title, original image URL, and thumbnail URL are recorded in
[`public/game-covers/manifest.json`](../public/game-covers/manifest.json).

The artwork remains copyrighted cover art owned by its respective Pokémon game
publishers; the manifest records provenance and does not assert a free license.

U1 (2026-09-16): the user reviewed this asset and chose to keep the box-art
covers in the preview as-is (decision 2) rather than replace them with
official artwork, alongside the separate decision to use official artwork
everywhere else in the preview (see `docs/UI-DRAFT.md`).

U2 (2026-09-16): these same covers now render on the production home page
(`/[locale]`, the game library) under the same no-licence caveat above.
