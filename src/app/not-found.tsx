import Link from "next/link";
import "./globals.css";

// Global 404 for URLs that match no route at all (e.g. /en/typo).
// Rendered without the [locale] layout, so it stands alone.
export default function GlobalNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-4 text-center">
      <div className="rounded-2xl border border-line bg-surface p-8 shadow-sm">
        <h1 className="text-5xl font-black text-ink">404</h1>
        <p className="mt-4 text-ink-muted">This page could not be found.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/en"
            className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            English
          </Link>
          <Link
            href="/pt"
            className="rounded-full border border-line bg-surface px-5 py-2 text-sm font-semibold text-ink hover:border-line-strong"
          >
            Português
          </Link>
        </div>
      </div>
    </main>
  );
}
