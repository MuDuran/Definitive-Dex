// One-off fetch helper for M16b-B: pulls a Bulbapedia page's current
// wikitext + revid via the MediaWiki API and writes it to
// scripts/fixtures/bulba-pages-2026-09-14/<slug>.json as {title, revid,
// wikitext, fetchedAt}. Idempotent (skips if already cached) unless
// --refresh is passed. UA per the M16b-B brief.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, "fixtures", "bulba-pages-2026-09-14");
fs.mkdirSync(OUT_DIR, { recursive: true });

const UA = "DefinitiveDex/M16b (contact: s0ckzz@gmail.com)";

async function fetchPage(title) {
  const url = new URL("https://bulbapedia.bulbagarden.net/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("titles", title);
  url.searchParams.set("prop", "revisions");
  url.searchParams.set("rvslots", "main");
  url.searchParams.set("rvprop", "content|ids");
  url.searchParams.set("format", "json");
  url.searchParams.set("formatversion", "2");
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${title}`);
  const json = await res.json();
  const page = json.query?.pages?.[0];
  if (!page || page.missing) throw new Error(`missing page: ${title}`);
  const rev = page.revisions?.[0];
  const content = rev?.slots?.main?.content;
  if (!content) throw new Error(`no content for ${title}`);
  // M16b-B review round 2 fix: fetchedAt was hardcoded to the milestone's
  // start date regardless of when the fetch actually ran -- use the real
  // wall-clock time (UTC date) instead.
  return { title: page.title, revid: rev.revid, wikitext: content, fetchedAt: new Date().toISOString().slice(0, 10) };
}

function slugify(title) {
  return title.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

async function main() {
  const args = process.argv.slice(2);
  // M16b-B review round 2 fix: `--refresh` was accepted on the command
  // line but the flag it should have set was hardcoded to `false`, making
  // it a dead no-op -- wire it up for real.
  const refresh = args.includes("--refresh");
  const titles = args.filter((a) => a !== "--refresh");
  for (const title of titles) {
    const outPath = path.join(OUT_DIR, `${slugify(title)}.json`);
    if (fs.existsSync(outPath) && !refresh) {
      console.log(`[cached] ${title}`);
      continue;
    }
    try {
      const data = await fetchPage(title);
      fs.writeFileSync(outPath, JSON.stringify(data, null, 2) + "\n");
      console.log(`[fetched] ${title} -> revid ${data.revid}`);
    } catch (e) {
      console.error(`[FAILED] ${title}: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

main();
