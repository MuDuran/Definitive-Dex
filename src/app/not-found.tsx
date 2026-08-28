import Link from "next/link";
import "./globals.css";

// Global 404 for URLs that match no route at all (e.g. /en/typo).
// Rendered without the [locale] layout, so it stands alone.
export default function GlobalNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-950 px-4 text-center">
      <h1 className="text-5xl font-black text-white">404</h1>
      <p className="text-zinc-400">This page could not be found.</p>
      <div className="flex gap-3">
        <Link
          href="/en"
          className="rounded-full bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-500"
        >
          English
        </Link>
        <Link
          href="/pt"
          className="rounded-full bg-zinc-800 px-5 py-2 text-sm font-semibold text-white hover:bg-zinc-700"
        >
          Português
        </Link>
      </div>
    </main>
  );
}
