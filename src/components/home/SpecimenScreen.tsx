import { NATIONAL } from "@/lib/dex";
import { SpecimenCarousel } from "./SpecimenCarousel";

/**
 * Server half of the hero display: the ONLY place the National Dex is read,
 * and the boundary that decides what crosses to the client.
 *
 * `NATIONAL` is 1025 `DexEntry` objects, 70,925 bytes as JSON. The carousel
 * renders a name and a zero-padded id per card and nothing else, and the ids
 * run 1..1025 with no gaps -- so instead of serializing the entries, this
 * sends one comma-joined string of names (8,885 characters) whose index i
 * carries species id i+1. `types` never crosses the boundary at all, because
 * no card renders a type badge.
 *
 * The assertion below states the contract that makes the index arithmetic
 * safe. Be precise about its reach: it is guarded on
 * `process.env.NODE_ENV !== "production"`, which Next inlines as `false` for
 * `next build`, so the whole branch is dead-code-eliminated from the
 * production bundle -- the message string survives only in a source map. It
 * is a **`next dev` guard**, not a build gate: if a future seeder produces a
 * sparse or reordered national list, the first dev render throws with a
 * legible reason instead of the carousel silently labelling every card with
 * the wrong species. The real build-time contract is `npm run verify:dex`,
 * which owns the shape of src/data/dex/national.json.
 */
export function SpecimenScreen() {
  const names = NATIONAL.map((entry) => entry.name).join(",");

  if (process.env.NODE_ENV !== "production") {
    const contiguous = NATIONAL.every((entry, i) => entry.id === i + 1);
    if (!contiguous || names.includes(",,")) {
      throw new Error(
        "SpecimenScreen: NATIONAL must be a dense list of ids 1..N with non-empty names"
      );
    }
  }

  return <SpecimenCarousel names={names} />;
}
