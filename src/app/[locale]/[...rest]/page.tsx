import { notFound } from "next/navigation";

// D6 (Opus review fix): a truly UNMATCHED path under a valid locale prefix
// (e.g. /en/does-not-exist) never reaches any existing page component, so
// it never has a chance to call notFound() from within the [locale]
// segment tree -- Next.js's own routing falls back straight to the ROOT
// app/not-found.tsx for genuinely unmatched routes (documented: "the root
// app/not-found and app/global-not-found files handle any unmatched URLs
// for your whole application"), which renders WITHOUT this app's shell.
// This catch-all turns that case into a MATCHED route (the lowest-priority
// match in Next's routing -- it cannot shadow any real page/static/dynamic
// segment already registered above it) whose body calls notFound() itself,
// which *does* correctly bubble to [locale]/not-found.tsx (verified: a
// notFound() thrown from any other page already under [locale] -- e.g.
// gen/[genId], pokemon/[id] -- renders inside PreviewShell today).
export default function CatchAllNotFound() {
  notFound();
}
