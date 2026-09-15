// M17-B: shared Serebii "Version Exclusives" page parser, used by the
// seeder (scripts/seed-exclusives.mjs) to derive serebiiDiscrepancies[].
// scripts/verify-exclusives.mjs re-implements its OWN independent parse
// (not imported from here) per the plan's G8.5.
//
// Serebii's page markup has changed across the 12 fixtures captured for
// this milestone: older pages (Diamond/Pearl, HeartGold/SoulSilver,
// Black/White, Black 2/White 2, X/Y, ORAS, Sun/Moon, Ultra Sun/Ultra
// Moon, LGPE) print a "#NNN" national-dex-number cell per row; newer
// pages (Sword/Shield, BDSP, Scarlet/Violet) drop the number entirely
// and identify species only by their display name. This parser handles
// both: it prefers the "#NNN" anchor when present (unambiguous) and
// falls back to name normalization + a national.json lookup otherwise.
//
// A page's two (or more) "Exclusive to <Game>" sections are located via
// their `<a name="...">` anchors, taken in DOCUMENT ORDER and zipped
// against the caller-supplied gameId pair (the anchor's own attribute
// text is not a reliable global game-id source -- e.g. "black"/"white"
// is reused verbatim by Black 2/White 2).

export function normalizeSpeciesName(raw) {
  return raw
    .toLowerCase()
    .replace(/♀/g, "-f")
    .replace(/♂/g, "-m")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildNameIndex(national) {
  const byName = new Map();
  for (const entry of national) {
    byName.set(normalizeSpeciesName(entry.name.replace(/-/g, " ")), entry.id);
  }
  return byName;
}

// Parses one Serebii exclusives page's HTML into
// { [gameId]: Set<nationalId> } for exactly the games in `gameIdPair`
// (in document order of their `<a name>` anchors).
export function parseSerebiiPage(html, gameIdPair, nameIndex) {
  // Section boundaries: the literal heading text "Exclusive to " appears
  // exactly once per game section on every one of this milestone's 12
  // fixtures, in document order -- unlike `<a name="...">`, whose VALUE
  // is not a reliable per-section key (blackwhite.html repeats
  // `name="black"` verbatim for its White section too; heartgoldsoulsilver.html
  // repeats `name="heartgold"` for an unrelated nav anchor before its
  // real HeartGold section) and whose PRESENCE varies by markup era.
  const headingRe = /Exclusive to /g;
  const positions = [];
  let m;
  while ((m = headingRe.exec(html))) positions.push(m.index);
  if (positions.length < gameIdPair.length) {
    throw new Error(`parseSerebiiPage: expected >= ${gameIdPair.length} "Exclusive to " headings, found ${positions.length}`);
  }
  const sections = gameIdPair.map((gameId, i) => ({ gameId, start: positions[i] }));

  const result = {};
  const unresolved = {};
  for (let i = 0; i < sections.length; i++) {
    const start = sections[i].start;
    const end = i + 1 < sections.length ? sections[i + 1].start : html.length;
    const chunk = html.slice(start, end);

    const ids = new Set();
    const misses = [];

    // Preferred: "#NNN" national-dex-number cells (older page format).
    // The negative lookbehind excludes numeric HTML character references
    // in a Japanese name (e.g. "&#12509;") that would otherwise look
    // exactly like a "#12509" dex-number cell; the <=1025 bound is a
    // second, belt-and-suspenders sanity check against the same false
    // match (no national dex id is anywhere near that range).
    const idRowRe = /(?<!&)#0*(\d+)[\s\S]{0,600}?<a href="\/pokedex-[^"]*">([^<]+)/g;
    let rm;
    let foundAny = false;
    while ((rm = idRowRe.exec(chunk))) {
      const id = parseInt(rm[1], 10);
      if (id > 1025) continue;
      foundAny = true;
      ids.add(id);
    }

    if (!foundAny) {
      // Fallback: newer pages with no "#NNN" cell at all -- resolve by
      // normalized display name instead (every clean `<a href="/pokedex-
      // .../...">Name<br` anchor; the sibling "Pic" anchor's content
      // starts with "<img" and never matches `[^<]+`, so it's already
      // excluded by construction).
      const nameRowRe = /<a href="\/pokedex-[a-z0-9-]+\/[^"]+"[^>]*>([^<]+)/g;
      let nmMatch;
      while ((nmMatch = nameRowRe.exec(chunk))) {
        const raw = nmMatch[1].trim();
        if (!raw) continue;
        const id = nameIndex.get(normalizeSpeciesName(raw));
        if (id) ids.add(id);
        else misses.push(raw);
      }
    }

    result[sections[i].gameId] = ids;
    unresolved[sections[i].gameId] = misses;
  }
  return { result, unresolved };
}
