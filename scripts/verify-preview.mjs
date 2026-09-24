// U1 gate for the opt-in design-preview routes (src/app/[locale]/design-preview/**
// + src/components/design-preview/** + AppChrome.tsx). Replaces the ad-hoc
// scripts/verify-preview-data.mjs (deleted): keeps its 38-game/51-dex-context
// contract (check 4) and adds the i18n/bundle-boundary/correctness/asset
// checks D6 requires. check()/report style matches verify-exclusives.mjs's
// PART 9 UI-contract checks and verify-capabilities.mjs's structural-text
// approach; fully offline (no network calls).
//
// The i18n sweep is two-layered: a couple of cheap regexes catch the
// `pt ? "…" : "…"` ternary shape and a stray `locale === "pt"` comparison,
// and a REAL TypeScript-parser (`typescript`, already a project dependency)
// AST walk catches any other hardcoded JSX text node or aria-label/
// placeholder/alt/title string-literal attribute containing letters outside
// a small proper-noun/symbol allow-list -- this is what actually catches a
// translation call swapped for a literal string (e.g. `{p("openSection")}`
// replaced by a plain `Open section`), which the regex-only shape checks
// cannot see (Opus review round 1, item 1).
//
// Run: node --experimental-strip-types --import ./scripts/lib/alias-hook.mjs scripts/verify-preview.mjs [--offline]
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..");
const OFFLINE = process.argv.includes("--offline") || process.env.VERIFY_OFFLINE === "1";

let failures = 0;
const report = [];
function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

try {
  // =========================================================================
  // Part 1: i18n -- every preview.* key exists in both catalogs with
  // identical {placeholder} sets, and no inline `pt ?` ternary or
  // hardcoded English UI string remains in the preview source tree.
  // =========================================================================
  const EN_MESSAGES = readJson(join(REPO_ROOT, "messages", "en.json"));
  const PT_MESSAGES = readJson(join(REPO_ROOT, "messages", "pt.json"));

  function placeholderSet(str) {
    return new Set([...String(str).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
  }
  function setsEqual(a, b) {
    if (a.size !== b.size) return false;
    for (const v of a) if (!b.has(v)) return false;
    return true;
  }
  function collectLeaves(obj, prefix, out) {
    for (const [k, v] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object" && !Array.isArray(v)) collectLeaves(v, path, out);
      else out.push(path);
    }
  }

  const enPreview = EN_MESSAGES.preview;
  const ptPreview = PT_MESSAGES.preview;
  check("en.messages has a top-level \"preview\" namespace", !!enPreview && typeof enPreview === "object");
  check("pt.messages has a top-level \"preview\" namespace", !!ptPreview && typeof ptPreview === "object");

  if (enPreview && ptPreview) {
    const enKeys = [];
    const ptKeys = [];
    collectLeaves(enPreview, "preview", enKeys);
    collectLeaves(ptPreview, "preview", ptKeys);
    const enSet = new Set(enKeys);
    const ptSet = new Set(ptKeys);
    check("every preview.* key in en also exists in pt", [...enSet].every((k) => ptSet.has(k)), `en-only: ${[...enSet].filter((k) => !ptSet.has(k)).join(", ")}`);
    check("every preview.* key in pt also exists in en", [...ptSet].every((k) => enSet.has(k)), `pt-only: ${[...ptSet].filter((k) => !enSet.has(k)).join(", ")}`);

    function getPath(obj, path) {
      return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
    }
    for (const key of enKeys) {
      const enVal = getPath(EN_MESSAGES, key);
      const ptVal = getPath(PT_MESSAGES, key);
      const enOk = typeof enVal === "string" && enVal.trim().length > 0;
      const ptOk = typeof ptVal === "string" && ptVal.trim().length > 0;
      check(`"${key}" is non-empty in both catalogs`, enOk && ptOk, `en=${JSON.stringify(enVal)} pt=${JSON.stringify(ptVal)}`);
      if (enOk && ptOk) {
        check(`"${key}" carries identical {placeholder} sets in en/pt`, setsEqual(placeholderSet(enVal), placeholderSet(ptVal)));
      }
    }
  }

  // -----------------------------------------------------------------------
  // No inline `pt ?` ternary and no `=== "pt"` locale comparison anywhere
  // under the preview component/route tree, EXCEPT PreviewShell.tsx's own
  // language switcher (`locale === lang`/`aria-current`), which compares
  // against the `["en", "pt"]` link list, not a literal "pt" ternary.
  // -----------------------------------------------------------------------
  const COMPONENTS_DIR = join(REPO_ROOT, "src", "components", "design-preview");
  // U2 D7: the design-preview route tree is gone -- its pages are now
  // production routes spread across src/app/[locale] (page.tsx, game/,
  // pokedex/, moves/, type-chart/, tms/, pokemon/[id]/, not-found.tsx).
  // Simplest re-point: sweep the WHOLE [locale] app tree (layout.tsx and
  // the gen/** redirect stubs carry no JSX copy/ternaries anyway, so they
  // pass every check below trivially).
  const ROUTES_DIR = join(REPO_ROOT, "src", "app", "[locale]");

  function walk(dir) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (entry.isFile() && /\.(tsx|ts)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  // U6: the icon/tooltip/listbox components live outside src/components/
  // design-preview/** (TypeBadge.tsx, TypeSelect.tsx and CategoryBadge.tsx
  // sit at src/components/ top level so TypeBadge stays reusable outside
  // the preview shell; Tooltip.tsx and AbilityChip.tsx the same; MoveTable
  // .tsx/AbilityList.tsx/BattleFormsSection.tsx are src/components/detail/**,
  // MoveCatalog.tsx is src/components/gen/** -- production components the
  // preview pages reuse, same as before U6). None of that is under
  // COMPONENTS_DIR or ROUTES_DIR, so the i18n-parity/hardcoded-copy/
  // client-boundary sweeps below would silently skip every one of them
  // without this explicit addition.
  const U6_EXTRA_FILES = [
    join(REPO_ROOT, "src", "components", "TypeBadge.tsx"),
    join(REPO_ROOT, "src", "components", "TypeSelect.tsx"),
    join(REPO_ROOT, "src", "components", "CategoryBadge.tsx"),
    join(REPO_ROOT, "src", "components", "Tooltip.tsx"),
    join(REPO_ROOT, "src", "components", "detail", "AbilityChip.tsx"),
    join(REPO_ROOT, "src", "components", "detail", "AbilityList.tsx"),
    join(REPO_ROOT, "src", "components", "detail", "BattleFormsSection.tsx"),
    join(REPO_ROOT, "src", "components", "detail", "MoveTable.tsx"),
    join(REPO_ROOT, "src", "components", "gen", "MoveCatalog.tsx")
  ];
  const previewFiles = [...walk(COMPONENTS_DIR), ...walk(ROUTES_DIR), ...U6_EXTRA_FILES];
  const PT_TERNARY_RE = /pt\s*\?\s*["'`]/;
  // Locale comparisons used to pick UI copy (`locale === "pt" ? <two
  // strings> : ...`) are the violation D6 targets. The single idiom
  // `locale === "pt" ? "pt" : "en"` -- normalizing next-intl's locale into
  // the "en" | "pt" type several typed helpers (formLabel,
  // ExclusivityBanner, BattleFormsSection) accept as a plain prop, not
  // rendered UI text -- is legitimate plumbing, not a copy ternary, and is
  // allowed everywhere (not just in PreviewShell's language switcher).
  const LOCALE_NORMALIZE_RE = /locale\s*===\s*"pt"\s*\?\s*"pt"\s*:\s*"en"/g;
  const LOCALE_PT_COMPARE_RE = /===\s*"pt"/;

  for (const file of previewFiles) {
    const rel = file.slice(REPO_ROOT.length + 1);
    const src = readFileSync(file, "utf8");
    check(`${rel}: no inline "pt ? ..." ternary`, !PT_TERNARY_RE.test(src));
    const isShell = rel.endsWith(join("design-preview", "PreviewShell.tsx"));
    if (!isShell) {
      const withoutNormalization = src.replace(LOCALE_NORMALIZE_RE, "");
      check(`${rel}: no locale === "pt" comparison outside the locale-normalization idiom or PreviewShell`, !LOCALE_PT_COMPARE_RE.test(withoutNormalization));
    }
  }

  // -----------------------------------------------------------------------
  // Opus review round 1, item 1: a real AST sweep for hardcoded UI copy --
  // the regex-only checks above only ever caught the `pt ? "…" : "…"`
  // ternary SHAPE. Replacing a call like `{p("openSection")} →` with a
  // literal `Open section →` passed every check above (no "pt ?", no
  // locale === "pt"), so it needs its own structural check: parse each
  // file as TSX with the real TypeScript parser (already a project
  // dependency, used for `tsc`) and walk every JsxText node and every
  // aria-label / placeholder / alt / title attribute's plain string-literal
  // value (a `{...}` expression attribute is a translation/prop call, out
  // of scope) for a run of letters outside a small allow-list of proper
  // nouns and symbols. A JSX EXPRESSION's own string arguments (e.g.
  // `t("key")`, `p("key", {...})`) are never visited -- only literal text
  // that would actually render un-translated.
  // -----------------------------------------------------------------------
  // Proper nouns and abbreviations allowed to appear as bare letters in JSX
  // text/attributes -- checked per maximal letter-RUN token (so "Pokémon"
  // matches inside "{count} Pokémon ·" and "TMs"/"HMs" each match inside
  // "TMs / HMs"), not as a whole-string match, since real UI text mixes
  // these nouns with symbols, numbers and translated expressions.
  const ALLOWED_WORDS = new Set([
    "Pokémon", "POKÉDEX", "Pokédex", "DLC", "TM", "TMs", "HMs",
    "Nidoran", "Mr", "Mime", "EN", "PT"
  ]);
  const LETTER_RUN_RE = /\p{L}+/gu;
  const CHECKED_ATTRS = new Set(["aria-label", "placeholder", "alt", "title"]);

  function isHardcodedCopy(text) {
    const trimmed = text.trim();
    if (!trimmed) return false; // whitespace-only JSX text between tags
    const tokens = trimmed.match(LETTER_RUN_RE);
    if (!tokens) return false; // pure symbols/numbers (#, →, ·, /, ×, ♀, ♂, digits, punctuation)
    return !tokens.every((tok) => ALLOWED_WORDS.has(tok));
  }

  // Opus review round 3: a translation call swapped for a bare
  // `{"literal"}` or `` {`literal`} `` JSX-expression child (rather than
  // plain JsxText) passed the original sweep, and so did the same shape
  // reintroduced in an attribute's `{...}` container instead of a plain
  // string-literal initializer. Extracts the static text of a string/
  // no-substitution-template/template-expression literal; returns each
  // static segment of a template (the parts between `${...}` holes) so a
  // template like `` `National #${n}` `` is still checked for the
  // hardcoded "National #" segment even though the whole expression isn't
  // a plain string.
  function literalTextParts(expr) {
    if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return [expr.text];
    if (ts.isTemplateExpression(expr)) {
      return [expr.head.text, ...expr.templateSpans.map((span) => span.literal.text)];
    }
    return null;
  }

  function sweepFileForHardcodedCopy(rel, src) {
    const violations = [];
    const sourceFile = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function checkParts(parts, describe) {
      if (!parts) return;
      for (const part of parts) if (isHardcodedCopy(part)) violations.push(describe(part));
    }
    // Follows an expression through the handful of operators that pick
    // WHICH value renders (ternary, `&&`, parens) so a literal buried in
    // `cond ? "..." : `template ${x}`` (the exact reintroduced-mutation
    // shape a plain top-level check misses) is still found, while
    // deliberately refusing to open up a CallExpression's arguments --
    // that's where translation keys live (`t("games.red")`,
    // `p("key", {...})`), never rendered UI copy directly. Nested JSX
    // elements inside these branches (e.g. `cond && <span>...</span>`)
    // are NOT handled here; they're still fully covered by the ordinary
    // forEachChild walk in visit() below, which reaches their own JsxText/
    // JsxAttribute nodes independently of this function.
    function checkExpressionForLiterals(expr, describe) {
      if (!expr) return;
      const parts = literalTextParts(expr);
      if (parts) {
        checkParts(parts, describe);
        return;
      }
      if (ts.isConditionalExpression(expr)) {
        checkExpressionForLiterals(expr.whenTrue, describe);
        checkExpressionForLiterals(expr.whenFalse, describe);
      } else if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
        checkExpressionForLiterals(expr.right, describe);
      } else if (ts.isParenthesizedExpression(expr)) {
        checkExpressionForLiterals(expr.expression, describe);
      }
      // Anything else (CallExpression, Identifier, PropertyAccess,
      // TemplateExpression already handled above, JsxElement, ...) is
      // left alone here on purpose.
    }
    function visit(node) {
      if (ts.isJsxText(node)) {
        const text = node.getText(sourceFile);
        if (isHardcodedCopy(text)) violations.push(`JSX text ${JSON.stringify(text.trim())}`);
        return; // no children to recurse into
      }
      if (ts.isJsxAttribute(node)) {
        // Attribute names outside CHECKED_ATTRS (className, href, src, key,
        // onClick, etc.) are never inspected here -- their `{...}` values
        // are routing/styling templates, not rendered UI copy, and would
        // otherwise false-positive on any dynamic className/href template.
        const attrName = node.name.getText(sourceFile);
        if (CHECKED_ATTRS.has(attrName) && node.initializer) {
          if (ts.isStringLiteral(node.initializer)) {
            checkParts([node.initializer.text], (part) => `${attrName}="${part}"`);
          } else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
            checkExpressionForLiterals(node.initializer.expression, (part) => `${attrName}={"${part}"}`);
          }
        }
        return; // attribute internals fully handled above; nothing else to sweep inside one
      }
      if (ts.isJsxExpression(node) && node.expression) {
        checkExpressionForLiterals(node.expression, (part) => `JSX expression ${JSON.stringify(part.trim())}`);
        // fall through to forEachChild below: the expression may still
        // contain nested JSX (e.g. a conditional rendering an element)
        // that itself needs sweeping.
      }
      ts.forEachChild(node, visit);
    }
    visit(sourceFile);
    return violations;
  }

  for (const file of previewFiles) {
    const rel = file.slice(REPO_ROOT.length + 1);
    const src = readFileSync(file, "utf8");
    const violations = sweepFileForHardcodedCopy(rel, src);
    check(`${rel}: no hardcoded UI text in JSX (letters outside the proper-noun/symbol allow-list)`, violations.length === 0, violations.join("; "));
  }

  // =========================================================================
  // Part 2: bundle-size boundary -- no client component under
  // design-preview/** imports @/lib/forms, @/lib/exclusives, or a raw
  // src/data JSON file directly (same rule production's DexGrid/
  // PokemonCard follow -- see verify-exclusives.mjs PART 9.2).
  // =========================================================================
  for (const file of previewFiles) {
    const rel = file.slice(REPO_ROOT.length + 1);
    const src = readFileSync(file, "utf8");
    const isClient = /^\s*["']use client["'];?/.test(src);
    if (!isClient) continue;
    // Comment-stripped for the three import checks below (not for the
    // isClient sniff above, which must see the real first line) -- a
    // comment merely NAMING a module in quotes, e.g. MoveTable.tsx's own
    // header explaining why it imports "@/lib/forms/registry" instead of
    // "@/lib/forms" itself, must never satisfy a check that's supposed to
    // confirm a real, live import statement. Same reasoning as the
    // several other stripComments helpers in this file (Part 6, Part 8).
    const srcNoComments = src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    check(`${rel} (client component) does not import @/lib/forms`, !/@\/lib\/forms(\.ts)?["']/.test(srcNoComments));
    check(`${rel} (client component) does not import @/lib/exclusives`, !/@\/lib\/exclusives(\.ts)?["']/.test(srcNoComments));
    check(`${rel} (client component) does not import raw src/data JSON`, !/@\/data\/.*\.json["']/.test(srcNoComments));
  }

  // =========================================================================
  // Part 3: correctness -- the Pokédex page uses the game-aware
  // primaryFormForDexInGame (M18-1), not the game-blind primaryFormForDex.
  // =========================================================================
  const DEX_PAGE_SRC = readFileSync(join(ROUTES_DIR, "pokedex", "page.tsx"), "utf8");
  check(
    "pokedex/page.tsx imports primaryFormForDexInGame from @/lib/forms",
    /import\s*\{[^}]*primaryFormForDexInGame[^}]*\}\s*from\s*"@\/lib\/forms"/.test(DEX_PAGE_SRC)
  );
  check(
    "pokedex/page.tsx calls primaryFormForDexInGame(entry.id, dex, game)",
    /primaryFormForDexInGame\s*\(\s*entry\.id\s*,\s*dex\s*,\s*game\s*\)/.test(DEX_PAGE_SRC)
  );
  check(
    "pokedex/page.tsx does not call the game-blind primaryFormForDex(",
    !/[^n]primaryFormForDex\s*\(/.test(DEX_PAGE_SRC.replace(/primaryFormForDexInGame/g, ""))
  );

  // Record page: single exclusivity source (no duplicate trade box), and
  // "Standard form" comes from detail.baseFormLabel, not a literal string.
  const RECORD_PAGE_SRC = readFileSync(join(ROUTES_DIR, "pokemon", "[id]", "page.tsx"), "utf8");
  check(
    "record page renders ExclusivityBanner exactly once",
    (RECORD_PAGE_SRC.match(/<ExclusivityBanner/g) ?? []).length === 1
  );
  check(
    "record page has no second hardcoded trade-only banner",
    !/requires a trade|exige troca/.test(RECORD_PAGE_SRC)
  );
  check(
    "record page's base-form label comes from t(\"detail.baseFormLabel\")",
    /t\(\s*"detail\.baseFormLabel"\s*\)/.test(RECORD_PAGE_SRC)
  );
  check(
    "record page has no hardcoded \"Standard form\" string",
    !/"Standard [Ff]orm"/.test(RECORD_PAGE_SRC)
  );
  check(
    "record page's display name uses t(\"detail.nameWithForm\") rather than a hand-built string",
    /t\(\s*"detail\.nameWithForm"\s*,/.test(RECORD_PAGE_SRC)
  );
  // Opus review round 1, item 10: the record page's reused evolution-chain
  // cards must opt into official artwork (production's own default stays
  // "sprite" -- see EvolutionChainView.tsx's own artwork prop default).
  check(
    "record page's <EvolutionChainView> passes artwork=\"official\"",
    /<EvolutionChainView\b[^>]*\bartwork="official"/.test(RECORD_PAGE_SRC)
  );

  // Moves tab: route exists, is wired into PreviewShell's tab list, and a
  // hub card also links to it (D5-d).
  const SHELL_SRC = readFileSync(join(COMPONENTS_DIR, "PreviewShell.tsx"), "utf8");
  const MOVES_PAGE_PATH = join(ROUTES_DIR, "moves", "page.tsx");
  let MOVES_PAGE_SRC = "";
  try {
    MOVES_PAGE_SRC = readFileSync(MOVES_PAGE_PATH, "utf8");
  } catch {
    // checked as absent below
  }
  check("src/app/[locale]/design-preview/moves/page.tsx exists", MOVES_PAGE_SRC.length > 0);
  check("moves page renders the production MoveCatalog component", /MoveCatalog/.test(MOVES_PAGE_SRC));
  check("PreviewShell's tab list includes a /moves entry", /\["\/moves"/.test(SHELL_SRC));
  const HUB_SRC = readFileSync(join(COMPONENTS_DIR, "GameHub.tsx"), "utf8");
  check("GameHub links to /moves", /href:\s*`\/moves\?/.test(HUB_SRC));

  // =========================================================================
  // Part 4: the 38-game / 51-dex-context contract (ported from the old
  // verify-preview-data.mjs) -- routes resolve, first-entry numbering,
  // types within the generation's type set, machine-to-move lookups, and
  // the four Gen V/VI Fairy-retype boundaries (M17b).
  // =========================================================================
  const { GAMES } = await import("../src/lib/games.ts");
  const { DEX_DATA, resolveDex } = await import("../src/lib/dex.ts");
  const { pokemonTypesForGen } = await import("../src/lib/history.ts");
  const { primaryFormForDexInGame, formData } = await import("../src/lib/forms.ts");
  const { tmsForGame } = await import("../src/lib/tms.ts");
  const { moveForGame, zaMoveForGame } = await import("../src/lib/moves.ts");
  const { typesForGen } = await import("../src/lib/type-chart.ts");

  check("38 registered games", GAMES.length === 38, `got ${GAMES.length}`);
  check(
    "games per generation matches [3,3,5,5,4,4,6,5,3]",
    JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9].map((gen) => GAMES.filter((game) => game.gen === gen).length)) === JSON.stringify([3, 3, 5, 5, 4, 4, 6, 5, 3])
  );

  let contexts = 0;
  for (const game of GAMES) {
    for (const dex of game.pokedexes) {
      check(`${game.id}/${dex}: resolveDex round-trips`, resolveDex(game, dex) === dex);
      const entries = [...DEX_DATA[dex]].sort((a, b) => a.entryNumber - b.entryNumber);
      check(`${game.id}/${dex}: has entries`, entries.length > 0);
      if (entries.length > 0) {
        const expectedFirst = dex.includes("unova") ? 0 : 1;
        check(`${game.id}/${dex}: first entry numbered ${expectedFirst}`, entries[0].entryNumber === expectedFirst, `got ${entries[0].entryNumber}`);
      }
      for (const entry of entries) {
        const slug = primaryFormForDexInGame(entry.id, dex, game);
        const data = slug && slug !== "base" ? formData(slug, game) : null;
        const types = data?.types ?? pokemonTypesForGen(entry.id, game.gen, entry.types);
        check(
          `${game.id}/${dex}/${entry.name}: types within generation ${game.gen}'s type set`,
          types.every((type) => typesForGen(game.gen).includes(type)),
          `types=${types}`
        );
      }
      contexts++;
    }
    const machines = tmsForGame(game.id);
    check(`${game.id}: has no machines iff Legends: Arceus`, (machines.length === 0) === (game.id === "legends-arceus"));
    for (const machine of machines) {
      const ok = game.moveSchema === "real-time" ? !!zaMoveForGame(machine.move, game) : !!moveForGame(machine.move, game);
      check(`${game.id}/${machine.machine}: move lookup resolves`, ok, machine.move);
    }
  }
  check("51 dex contexts", contexts === 51, `got ${contexts}`);

  for (const [id, current, before] of [
    [439, ["psychic", "fairy"], ["psychic"]],
    [468, ["fairy", "flying"], ["normal", "flying"]],
    [546, ["grass", "fairy"], ["grass"]],
    [547, ["grass", "fairy"], ["grass"]]
  ]) {
    check(`species ${id}: Gen V retains pre-Fairy typing`, JSON.stringify(pokemonTypesForGen(id, 5, current)) === JSON.stringify(before));
    check(`species ${id}: Gen VI+ has Fairy typing`, JSON.stringify(pokemonTypesForGen(id, 6, current)) === JSON.stringify(current));
  }

  // =========================================================================
  // Part 5: assets -- every game has a cover file and a device mapping,
  // and both manifests list exactly the files present on disk.
  // =========================================================================
  const COVERS_DIR = join(REPO_ROOT, "public", "game-covers");
  const DEVICES_DIR = join(REPO_ROOT, "public", "pokedex-devices");
  const COVERS_MANIFEST = readJson(join(COVERS_DIR, "manifest.json"));
  const DEVICES_MANIFEST = readJson(join(DEVICES_DIR, "manifest.json"));
  const JPG_EXT_GAMES = new Set(["emerald", "diamond", "pearl", "heartgold", "soulsilver"]);

  const coverFiles = new Set(readdirSync(COVERS_DIR).filter((f) => f !== "manifest.json"));
  const deviceFiles = new Set(readdirSync(DEVICES_DIR).filter((f) => f !== "manifest.json"));

  for (const game of GAMES) {
    const ext = JPG_EXT_GAMES.has(game.id) ? "jpg" : "png";
    check(`${game.id}: cover file exists (${game.id}.${ext})`, coverFiles.has(`${game.id}.${ext}`));
  }
  const GAME_HUB_SRC = readFileSync(join(COMPONENTS_DIR, "GameHub.tsx"), "utf8");
  const deviceMapMatch = GAME_HUB_SRC.match(/DEVICE_BY_GAME:\s*Record<string,\s*string>\s*=\s*\{([^}]*)\}/);
  check("GameHub.tsx declares DEVICE_BY_GAME", !!deviceMapMatch);
  const deviceMap = {};
  if (deviceMapMatch) {
    for (const m of deviceMapMatch[1].matchAll(/["']?([\w-]+)["']?\s*:\s*"([\w-]+)"/g)) deviceMap[m[1]] = m[2];
  }
  for (const game of GAMES) {
    check(`${game.id}: has a device mapping`, Object.prototype.hasOwnProperty.call(deviceMap, game.id), `deviceMap keys: ${Object.keys(deviceMap).length}`);
    if (deviceMap[game.id]) {
      check(`${game.id}: mapped device file exists (${deviceMap[game.id]}.png)`, deviceFiles.has(`${deviceMap[game.id]}.png`));
    }
  }

  check(
    "game-covers manifest lists exactly the files present (minus manifest.json)",
    JSON.stringify([...coverFiles].sort()) === JSON.stringify(COVERS_MANIFEST.map((e) => `${e.id}.${JPG_EXT_GAMES.has(e.id) ? "jpg" : "png"}`).sort()),
    `manifest has ${COVERS_MANIFEST.length} entries, ${coverFiles.size} files on disk`
  );
  check(
    "pokedex-devices manifest lists exactly the files present (minus manifest.json)",
    JSON.stringify([...deviceFiles].sort()) === JSON.stringify(DEVICES_MANIFEST.map((e) => `${e.id}.png`).sort()),
    `manifest has ${DEVICES_MANIFEST.length} entries, ${deviceFiles.size} files on disk`
  );

  // =========================================================================
  // Part 6 (U2 D7): the design-preview -> production adoption itself --
  // no stray "/design-preview" string left in source (the CSS scope class
  // name and comments are the sole exceptions, renamed in U3), no
  // `robots: { index: false }` left on any app route, preview.meta.* titles
  // carry no draft/design wording, next.config.ts's three redirects exist,
  // every gen/** stub is a real permanentRedirect (no JSX), FieldGuide.tsx
  // carries the D5a availability/chip parity without importing the heavy
  // data modules, and MoveCatalog.tsx's controls meet the touch-target rule
  // (D5b).
  // =========================================================================
  function walkAll(dir) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkAll(full));
      else if (entry.isFile() && /\.(tsx|ts|css)$/.test(entry.name)) out.push(full);
    }
    return out;
  }
  // The src/components/design-preview/** DIRECTORY (and every
  // `@/components/design-preview/...` import specifier that names it)
  // stays as-is in U2 -- renaming it is explicitly a U3 item. This sweep
  // only targets a ROUTE string (an href/pathname literal like
  // "/design-preview?..." or "/design-preview/pokemon/..."), which is what
  // U2 was supposed to eliminate; it excludes the CSS scope class name,
  // ordinary comments, and any line that is itself importing from the
  // design-preview components directory.
  const SRC_DIR = join(REPO_ROOT, "src");
  for (const file of walkAll(SRC_DIR)) {
    const rel = file.slice(REPO_ROOT.length + 1);
    const src = readFileSync(file, "utf8");
    const withoutNoise = src
      .replace(/\.design-preview\b/g, "") // the CSS scope class selector/usage
      .split("\n")
      .filter((line) => !/["']@\/components\/design-preview\//.test(line)) // import specifiers
      .join("\n")
      .replace(/\/\/.*$/gm, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    check(`${rel}: no stray "/design-preview" route string left (CSS scope class, design-preview/** imports and comments excepted)`, !/\/design-preview/.test(withoutNoise));
  }

  for (const file of walkAll(join(REPO_ROOT, "src", "app"))) {
    const rel = file.slice(REPO_ROOT.length + 1);
    if (!/page\.tsx$/.test(file)) continue;
    const src = readFileSync(file, "utf8");
    check(`${rel}: no robots: { index: false } left on a production route`, !/robots\s*:\s*\{[^}]*index\s*:\s*false/.test(src));
  }

  {
    const enMeta = EN_MESSAGES.preview?.meta ?? {};
    const ptMeta = PT_MESSAGES.preview?.meta ?? {};
    const BANNED_WORDS = /draft|design|rascunho|estudo|preview/i;
    for (const [key, value] of Object.entries(enMeta)) {
      check(`preview.meta.${key} (en) carries no draft/design wording`, !BANNED_WORDS.test(String(value)), String(value));
    }
    for (const [key, value] of Object.entries(ptMeta)) {
      check(`preview.meta.${key} (pt) carries no draft/design wording`, !BANNED_WORDS.test(String(value)), String(value));
    }
  }

  {
    const NEXT_CONFIG_SRC = readFileSync(join(REPO_ROOT, "next.config.ts"), "utf8");
    for (const source of ["/:locale(en|pt)/design-preview\"", "/:locale(en|pt)/design-preview/games\"", "/:locale(en|pt)/design-preview/:path*\""]) {
      check(`next.config.ts redirects() declares source ${source}`, NEXT_CONFIG_SRC.includes(source));
    }
    const redirectsBlockMatch = NEXT_CONFIG_SRC.match(/async redirects\(\)[\s\S]*?\n  \}/);
    check(
      "next.config.ts's redirects() block uses permanent: true throughout",
      !!redirectsBlockMatch && /permanent:\s*true/.test(redirectsBlockMatch[0]) && !/permanent:\s*false/.test(redirectsBlockMatch[0])
    );
  }

  {
    const GEN_STUB_PATHS = [
      join(REPO_ROOT, "src", "app", "[locale]", "gen", "[genId]", "page.tsx"),
      join(REPO_ROOT, "src", "app", "[locale]", "gen", "[genId]", "moves", "page.tsx"),
      join(REPO_ROOT, "src", "app", "[locale]", "gen", "[genId]", "type-chart", "page.tsx")
    ];
    for (const stubPath of GEN_STUB_PATHS) {
      const rel = stubPath.slice(REPO_ROOT.length + 1);
      const src = readFileSync(stubPath, "utf8");
      check(`${rel} imports permanentRedirect from @/i18n/routing`, /import\s*\{[^}]*permanentRedirect[^}]*\}\s*from\s*"@\/i18n\/routing"/.test(src));
      check(`${rel} contains no JSX (a redirect stub renders nothing)`, !/<[A-Za-z]/.test(src));
    }
  }

  {
    const FIELD_GUIDE_SRC = readFileSync(join(COMPONENTS_DIR, "FieldGuide.tsx"), "utf8");
    check("FieldGuide.tsx references dex.chipExclusive (chipExclusive)", /chipExclusive/.test(FIELD_GUIDE_SRC));
    check("FieldGuide.tsx references dex.chipTradeOnly (chipTradeOnly)", /chipTradeOnly/.test(FIELD_GUIDE_SRC));
    check("FieldGuide.tsx references dex.availabilityFilter (availabilityFilter)", /availabilityFilter/.test(FIELD_GUIDE_SRC));
    check("FieldGuide.tsx does not import @/lib/exclusives", !/@\/lib\/exclusives/.test(FIELD_GUIDE_SRC));
    check("FieldGuide.tsx does not import @/lib/forms", !/@\/lib\/forms/.test(FIELD_GUIDE_SRC));

    // U2b D4: the "Trade requirements" panel moved from above <FieldGuide>
    // into a beforeGrid slot rendered between the results row and the card
    // grid, rather than the page rendering <TradeRequirements> directly.
    // Both checks below run on COMMENT-STRIPPED source (same `//` and
    // `/* */` stripping the "/design-preview" route sweep uses above) so a
    // commented-out `{/* {beforeGrid} */}` or a commented-out beforeGrid
    // prop can't satisfy a check that's only supposed to pass on real,
    // live wiring.
    const stripComments = (src) => src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const DEX_PAGE_SRC_FOR_ORDER = readFileSync(join(ROUTES_DIR, "pokedex", "page.tsx"), "utf8");
    const DEX_PAGE_SRC_FOR_ORDER_LIVE = stripComments(DEX_PAGE_SRC_FOR_ORDER);
    const FIELD_GUIDE_SRC_LIVE = stripComments(FIELD_GUIDE_SRC);
    check(
      "pokedex/page.tsx passes beforeGrid={...TradeRequirements...} to <FieldGuide>",
      /beforeGrid=\{[^}]*TradeRequirements[^}]*\}/.test(DEX_PAGE_SRC_FOR_ORDER_LIVE)
    );
    // The <TradeRequirements> element crosses the server-component ->
    // client-component prop boundary (it's created in the async
    // PokedexPage server component, passed as FieldGuide's beforeGrid
    // prop), which requires a stable `key` to avoid React's dev-mode
    // "Each child in a list should have a unique key prop" warning -- see
    // the comment at pokedex/page.tsx's beforeGrid line for the full
    // explanation. This check makes sure the key isn't dropped again.
    check(
      "pokedex/page.tsx's <TradeRequirements> (in beforeGrid) carries a key",
      /beforeGrid=\{[^}]*<TradeRequirements\s+key=/.test(DEX_PAGE_SRC_FOR_ORDER_LIVE)
    );
    const resultsRowIdx = FIELD_GUIDE_SRC_LIVE.indexOf('role="status"');
    const beforeGridIdx = FIELD_GUIDE_SRC_LIVE.indexOf("{beforeGrid}");
    const gridIdx = FIELD_GUIDE_SRC_LIVE.indexOf("visible.length ?");
    check(
      "FieldGuide.tsx renders {beforeGrid} after the results row and before the card grid",
      resultsRowIdx !== -1 && beforeGridIdx !== -1 && gridIdx !== -1 && resultsRowIdx < beforeGridIdx && beforeGridIdx < gridIdx
    );
  }

  {
    const MOVE_CATALOG_SRC = readFileSync(join(REPO_ROOT, "src", "components", "gen", "MoveCatalog.tsx"), "utf8");
    check("MoveCatalog.tsx's shared filter-control class carries min-h-11", /const fieldCls =\s*\n\s*"min-h-11\b/.test(MOVE_CATALOG_SRC));
    // Matches each pagination button's own className string literal
    // (prev/next and the page-number ternary's two branches, across both
    // the turn-based and Z-A catalogs) directly -- independent of whether
    // it sits in a plain `className="..."` or a multi-line ternary
    // `className={ cond ? "..." : "..." }`.
    const paginationButtons = MOVE_CATALOG_SRC.match(/"[^"]*rounded-full[^"]*(?:px-4 py-1\.5|px-3\.5 py-1\.5)[^"]*text-sm[^"]*"/g) ?? [];
    check(
      "MoveCatalog.tsx's pagination buttons all carry min-h-11",
      paginationButtons.length > 0 && paginationButtons.every((m) => /min-h-11/.test(m)),
      `found ${paginationButtons.length} pagination button class strings`
    );
  }

  // =========================================================================
  // Part 7 (U4 UI feedback pass): paired-game grouping (feedback item 3),
  // the version toggle, the visible sort label (item 4), the TM/HM
  // Category column (item 5), the home-card href (item 6), the record
  // page's embedded Pokédex entry (item 7) and the "weakness" -> "type
  // chart" rename (item 1) + the finished type-icon draft.
  // =========================================================================
  {
    const { GAME_GROUPS } = await import("../src/lib/game-pairs.ts");
    check("GAME_GROUPS has 22 groups", GAME_GROUPS.length === 22, `got ${GAME_GROUPS.length}`);
    const pairGroups = GAME_GROUPS.filter((group) => group.games.length === 2);
    check("16 of GAME_GROUPS' 22 groups have 2 games", pairGroups.length === 16, `got ${pairGroups.length}`);
    for (const group of GAME_GROUPS) {
      const gens = new Set(group.games.map((game) => game.gen));
      const regions = new Set(group.games.map((game) => game.region));
      const pokedexShapes = new Set(group.games.map((game) => JSON.stringify(game.pokedexes)));
      check(
        `game group "${group.id}": every game shares gen, region and pokedexes`,
        gens.size === 1 && regions.size === 1 && pokedexShapes.size === 1,
        `gens=${[...gens]} regions=${[...regions]} pokedexes=${[...pokedexShapes]}`
      );
    }

    const GAME_CATALOG_SRC = readFileSync(join(COMPONENTS_DIR, "GameCatalog.tsx"), "utf8");
    // U6 item 2 (feedback item 1: clicking a game should open the Hub, not
    // the Pokédex -- reverts this U4 check's own polarity).
    check("GameCatalog.tsx builds its card href from /game?", GAME_CATALOG_SRC.includes("href={`/game?game="));
    check("GameCatalog.tsx has no /pokedex? card href left", !GAME_CATALOG_SRC.includes("/pokedex?"));

    const enPairKeys = new Set(Object.keys(EN_MESSAGES.preview?.games?.pair ?? {}));
    const ptPairKeys = new Set(Object.keys(PT_MESSAGES.preview?.games?.pair ?? {}));
    const enShortKeys = new Set(Object.keys(EN_MESSAGES.preview?.shell?.short ?? {}));
    const ptShortKeys = new Set(Object.keys(PT_MESSAGES.preview?.shell?.short ?? {}));
    for (const group of pairGroups) {
      check(`preview.games.pair.${group.id} exists (en)`, enPairKeys.has(group.id));
      check(`preview.games.pair.${group.id} exists (pt)`, ptPairKeys.has(group.id));
      for (const game of group.games) {
        check(`preview.shell.short.${game.id} exists (en)`, enShortKeys.has(game.id));
        check(`preview.shell.short.${game.id} exists (pt)`, ptShortKeys.has(game.id));
      }
    }

    // U7: the badge (and the version-toggle logic living inside it) moved
    // out of PreviewShell.tsx into its own GameBadge.tsx component -- these
    // three checks move with it (re-pointed, not deleted; see Part 9 below
    // for PreviewShell.tsx's own new "does NOT carry this anymore" checks).
    // existsSync-guarded (unlike this file's other, pre-existing readFileSync
    // calls on files that have always been part of the tree): GameBadge.tsx
    // is brand new in U7, so a check here has to survive it being missing
    // rather than throwing an uncaught exception that would abort every
    // later check in this whole script before "GameBadge.tsx exists"
    // (Part 9, below) ever got a chance to report it cleanly.
    const GAME_BADGE_PATH_U7 = join(COMPONENTS_DIR, "GameBadge.tsx");
    check("GameBadge.tsx exists", existsSync(GAME_BADGE_PATH_U7));
    const GAME_BADGE_SRC_U7 = existsSync(GAME_BADGE_PATH_U7) ? readFileSync(GAME_BADGE_PATH_U7, "utf8") : "";
    check(
      "GameBadge.tsx imports pairSiblingsOf from @/lib/game-pairs",
      /import\s*\{[^}]*pairSiblingsOf[^}]*\}\s*from\s*"@\/lib\/game-pairs"/.test(GAME_BADGE_SRC_U7)
    );
    check(
      "GameBadge.tsx's version-toggle href guards its &form= suffix with !== \"base\"",
      /const formSuffix\s*=\s*activeFormSlug\s*&&\s*activeFormSlug\s*!==\s*"base"\s*\?\s*`&form=\$\{activeFormSlug\}`\s*:\s*""/.test(GAME_BADGE_SRC_U7) &&
        GAME_BADGE_SRC_U7.includes("${sibling.id}${dexQuery}") &&
        /const dexQuery\s*=\s*view\s*===\s*"national"\s*\?\s*""/.test(GAME_BADGE_SRC_U7) &&
        GAME_BADGE_SRC_U7.includes("${formSuffix}")
    );
    // U6 item 1: the standalone version toggle's own home-page exclusion
    // used to live on the OUTER GameBadge gate in PreviewShell.tsx; U7
    // moved the badge itself into every page's own header card instead, so
    // there's no longer a single shell-level `pathname !== "/"` gate around
    // it (see Part 9's new PreviewShell.tsx checks for the breadcrumb's OWN
    // -- unrelated -- pathname guard). The pills themselves are still gated
    // on siblings.length === 2 alone, same requirement as before (never
    // shown for a single-version game).
    check(
      "GameBadge.tsx's version pills render only for a paired game (siblings.length === 2)",
      /\{siblings\.length === 2 && \(/.test(GAME_BADGE_SRC_U7)
    );

    const FIELD_GUIDE_SRC_U4 = readFileSync(join(COMPONENTS_DIR, "FieldGuide.tsx"), "utf8");
    const guideSortLabelMatch = FIELD_GUIDE_SRC_U4.match(/<label[^>]*htmlFor="guide-sort"[^>]*>/);
    check("FieldGuide.tsx's guide-sort label exists", !!guideSortLabelMatch);
    check(
      "FieldGuide.tsx's guide-sort label is not sr-only",
      !!guideSortLabelMatch && !/sr-only/.test(guideSortLabelMatch[0])
    );

    const MACHINE_CATALOG_SRC = readFileSync(join(COMPONENTS_DIR, "MachineCatalog.tsx"), "utf8");
    check("MachineCatalog.tsx references columnCategory", /columnCategory/.test(MACHINE_CATALOG_SRC));
    // U6 item 4: the plain d(row.damageClass) text cell became the official
    // category icon + text pill.
    check(
      "MachineCatalog.tsx's Category cell renders row.damageClass via <CategoryBadge>",
      /\{row\.damageClass \? <CategoryBadge damageClass=\{row\.damageClass\} \/> : "—"\}/.test(MACHINE_CATALOG_SRC)
    );

    // Header/cell parity: the header row is built by mapping over an array
    // literal (fixed columns + a realtime/turn-based ternary spread) and the
    // body row is a fixed JSX template (fixed cells + a matching ternary).
    // Deleting a cell's <td> without also removing its header (or vice
    // versa) leaves every regex above green but renders N headers over
    // N-1 cells -- so count both sides structurally and assert they match
    // for each branch.
    const countOccurrences = (str, re) => (str.match(re) ?? []).length;
    const theadMatch = MACHINE_CATALOG_SRC.match(/<thead[\s\S]*?<\/thead>/);
    check("MachineCatalog.tsx has a <thead> block", !!theadMatch);
    const theadSrc = theadMatch?.[0] ?? "";
    const headerBaseMatch = theadSrc.match(/<tr>\{\[([\s\S]*?)\.\.\.\(realtime/);
    const headerTernaryMatch = theadSrc.match(/\.\.\.\(realtime \? (\[[\s\S]*?\]) : (\[[\s\S]*?\])\)/);
    check("MachineCatalog.tsx header array has a realtime/turn-based ternary spread", !!headerBaseMatch && !!headerTernaryMatch);
    const headerBaseCount = countOccurrences(headerBaseMatch?.[1] ?? "", /p\(/g);
    const headerRealtimeExtra = countOccurrences(headerTernaryMatch?.[1] ?? "", /p\(/g);
    const headerTurnBasedExtra = countOccurrences(headerTernaryMatch?.[2] ?? "", /p\(/g);

    const tbodyMatch = MACHINE_CATALOG_SRC.match(/<tbody[\s\S]*?<\/tbody>/);
    check("MachineCatalog.tsx has a <tbody> block", !!tbodyMatch);
    const tbodySrc = tbodyMatch?.[0] ?? "";
    const rowBaseMatch = tbodySrc.match(/<tr key=\{row\.machine\}[^>]*>([\s\S]*?)\{realtime \?/);
    const rowTernaryMatch = tbodySrc.match(/\{realtime \? <>([\s\S]*?)<\/> : <>([\s\S]*?)<\/>\}/);
    check("MachineCatalog.tsx row template has a realtime/turn-based ternary cell group", !!rowBaseMatch && !!rowTernaryMatch);
    const rowBaseCells =
      countOccurrences(rowBaseMatch?.[1] ?? "", /<th scope="row"/g) + countOccurrences(rowBaseMatch?.[1] ?? "", /<td\b/g);
    const rowRealtimeExtra = countOccurrences(rowTernaryMatch?.[1] ?? "", /<td\b/g);
    const rowTurnBasedExtra = countOccurrences(rowTernaryMatch?.[2] ?? "", /<td\b/g);

    check(
      "MachineCatalog.tsx header/cell count matches for the turn-based branch",
      headerBaseCount + headerTurnBasedExtra === rowBaseCells + rowTurnBasedExtra,
      `headers=${headerBaseCount + headerTurnBasedExtra} cells=${rowBaseCells + rowTurnBasedExtra}`
    );
    check(
      "MachineCatalog.tsx header/cell count matches for the real-time (Z-A) branch",
      headerBaseCount + headerRealtimeExtra === rowBaseCells + rowRealtimeExtra,
      `headers=${headerBaseCount + headerRealtimeExtra} cells=${rowBaseCells + rowRealtimeExtra}`
    );

    const TMS_PAGE_SRC = readFileSync(join(ROUTES_DIR, "tms", "page.tsx"), "utf8");
    check(
      "tms/page.tsx maps damageClass in the turn-based branch",
      /damageClass:\s*move\?\.damageClass\s*\?\?\s*null/.test(TMS_PAGE_SRC)
    );
    check(
      "tms/page.tsx maps damageClass in the real-time (Z-A) branch",
      /const damageClass\s*=\s*move\s*\?\s*\(move\.category\.toLowerCase\(\)/.test(TMS_PAGE_SRC)
    );

    check("record page contains exactly one <FlavorText", (RECORD_PAGE_SRC.match(/<FlavorText\b/g) ?? []).length === 1);
    check("record page's <FlavorText> carries embedded", /<FlavorText\b[^>]*\bembedded\b/.test(RECORD_PAGE_SRC));
    const flavorTextIdx = RECORD_PAGE_SRC.indexOf("<FlavorText");
    const exclusivityBannerIdx = RECORD_PAGE_SRC.indexOf("<ExclusivityBanner");
    check(
      "record page's <FlavorText> sits before <ExclusivityBanner> in source order",
      flavorTextIdx !== -1 && exclusivityBannerIdx !== -1 && flavorTextIdx < exclusivityBannerIdx
    );

    // U6 item 3: the hand-drawn TypeIcon draft is gone, superseded by the
    // official type-icon PNGs (TypeBadge) and the TypeSelect listbox --
    // see the U6-specific checks further below for the full sweep (no
    // TypeIcon import anywhere, WeaknessGuide uses TypeSelect twice).

    const RENAMED_WEAKNESS_KEYS = [
      ["preview.shell.tabWeaknesses", EN_MESSAGES.preview?.shell?.tabWeaknesses, PT_MESSAGES.preview?.shell?.tabWeaknesses],
      ["preview.hub.typesTitle", EN_MESSAGES.preview?.hub?.typesTitle, PT_MESSAGES.preview?.hub?.typesTitle],
      ["preview.meta.weaknessTitle", EN_MESSAGES.preview?.meta?.weaknessTitle, PT_MESSAGES.preview?.meta?.weaknessTitle]
    ];
    for (const [key, enVal, ptVal] of RENAMED_WEAKNESS_KEYS) {
      check(`${key} (en) contains no "weakness"`, !/weakness/i.test(String(enVal)), String(enVal));
      check(`${key} (pt) contains no "fraquez"`, !/fraquez/i.test(String(ptVal)), String(ptVal));
    }
  }

  // =========================================================================
  // Part 8 (U5 Part B): the move -> Pokémon learners index
  // (/moves/[move]?game=&dex=) -- link wiring from the three catalogs that
  // name a move, the new route's own contract (server-only data import,
  // notFound() on an unusable move, never `form=base`, no client component
  // anywhere pulling in the server-only learnset-index module), and the
  // three wording leftovers Opus raised in U4 (weakness -> type chart
  // rename completed on preview.weakness.title itself, the pt games
  // subtitle, and preview.games.found's new card-counting semantics).
  // =========================================================================
  {
    const MOVE_CATALOG_SRC_U5 = readFileSync(join(REPO_ROOT, "src", "components", "gen", "MoveCatalog.tsx"), "utf8");
    const moveCatalogLinks = (MOVE_CATALOG_SRC_U5.match(/href=\{`\/moves\/\$\{[^}]*\}\?game=/g) ?? []).length;
    check(
      "MoveCatalog.tsx links a move name to /moves/${...} in both the turn-based and Z-A branches",
      moveCatalogLinks === 2,
      `found ${moveCatalogLinks} /moves/\${...} hrefs`
    );

    const MACHINE_CATALOG_SRC_U5 = readFileSync(join(COMPONENTS_DIR, "MachineCatalog.tsx"), "utf8");
    check(
      "MachineCatalog.tsx links its move cell to /moves/${row.move}?game=",
      /href=\{`\/moves\/\$\{row\.move\}\?game=/.test(MACHINE_CATALOG_SRC_U5)
    );

    const MOVE_TABLE_SRC_U5 = readFileSync(join(REPO_ROOT, "src", "components", "detail", "MoveTable.tsx"), "utf8");
    const moveTableLinks = (MOVE_TABLE_SRC_U5.match(/href=\{`\/moves\/\$\{[^}]*\}\?game=/g) ?? []).length;
    check(
      "MoveTable.tsx links a move name to /moves/${...} in both the turn-based and Z-A (level-up + machine) branches",
      moveTableLinks === 3,
      `found ${moveTableLinks} /moves/\${...} hrefs`
    );

    const MOVE_PAGE_PATH = join(ROUTES_DIR, "moves", "[move]", "page.tsx");
    const MOVE_PAGE_SRC = readFileSync(MOVE_PAGE_PATH, "utf8");
    // Comment-stripped view for the three checks below: a comment merely
    // MENTIONING "notFound()" or "form=base" (this file's own header
    // comments do, describing the contract) must never satisfy a check
    // that is supposed to confirm the real, live code -- same reasoning
    // Part 6's own `stripComments` helper exists for above (that one is
    // block-scoped to its own `{}` and not reachable here, hence this
    // local copy).
    const stripCommentsU5 = (src) => src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const MOVE_PAGE_SRC_LIVE = stripCommentsU5(MOVE_PAGE_SRC);
    check(
      "moves/[move]/page.tsx imports learnersForMove from @/lib/learnset-index",
      /import\s*\{[^}]*learnersForMove[^}]*\}\s*from\s*"@\/lib\/learnset-index"/.test(MOVE_PAGE_SRC_LIVE)
    );
    check("moves/[move]/page.tsx calls notFound() (live code, not merely mentioned in a comment)", /\bnotFound\(\)/.test(MOVE_PAGE_SRC_LIVE));
    check('moves/[move]/page.tsx contains no "form=base" literal (live code, not merely mentioned in a comment)', !/form=base/.test(MOVE_PAGE_SRC_LIVE));
    // Post-Opus-review addition (N2's own gate coverage, previously
    // missing entirely -- reverting the N2 fix to `dexNumberForGame`
    // alone left this whole gate green, since nothing here asserted the
    // SELECTED dex was ever consulted). `dexNumberForGame` alone always
    // returns the number from the FIRST dex in `game.pokedexes`,
    // regardless of which dex the user actually selected -- wrong for any
    // multi-dex game (X/Y, Sword/Shield, Scarlet/Violet, Legends: Z-A)
    // whenever the selected dex isn't that first one. The fix calls
    // `dexEntry(dex, ...)` (the SELECTED dex) first and only falls back to
    // `dexNumberForGame` when the species isn't a member of it. This check
    // is a live-code (comment-stripped) ordering assertion, not a full
    // behavioral re-derivation: `dexEntry(dex,` must appear, and it must
    // appear BEFORE `dexNumberForGame(` is called, anchoring the fallback
    // shape without re-implementing the dex-resolution logic here.
    {
      const dexEntryIdx = MOVE_PAGE_SRC_LIVE.indexOf("dexEntry(dex,");
      const dexNumberForGameCallIdx = MOVE_PAGE_SRC_LIVE.indexOf(
        "dexNumberForGame(",
        dexEntryIdx >= 0 ? dexEntryIdx : 0
      );
      check(
        "moves/[move]/page.tsx calls dexEntry(dex, ...) (the SELECTED dex) before falling back to dexNumberForGame(...) for a row's dex number (live code, not merely mentioned in a comment)",
        dexEntryIdx !== -1 && dexNumberForGameCallIdx !== -1 && dexEntryIdx < dexNumberForGameCallIdx,
        `dexEntry(dex, at index ${dexEntryIdx}, dexNumberForGame( at index ${dexNumberForGameCallIdx}`
      );
    }
    // Post-Opus-review addition: `<tr key={...}>`'s expression -- directly,
    // or via its own `const <name> = ...` definition when the JSX uses a
    // bare identifier (the live code does: `const rowKey = ...; <tr
    // key={rowKey}>`) -- must reference `row.level`. A key built only from
    // method/speciesId/slug collides whenever a species relearns the SAME
    // move at two different levels (a real, data-driven case -- e.g. Absol
    // learns "leer" at both Lv. 1 and Lv. 4 under Pokemon Sun), which is
    // exactly the React "two children with the same key" warning found
    // live in the browser during U5 review, before this project's own
    // `verify:preview` gate had any check that would have caught it.
    {
      const trKeyMatch = MOVE_PAGE_SRC_LIVE.match(/<tr\s+key=\{([^}]+)\}/);
      check("moves/[move]/page.tsx: the learners table has a <tr key={...}> row key", !!trKeyMatch);
      let rowKeyExpr = trKeyMatch ? trKeyMatch[1].trim() : "";
      if (trKeyMatch && /^[A-Za-z_$][\w$]*$/.test(rowKeyExpr)) {
        // Bare identifier -- resolve it to its own `const <name> = ...`
        // definition elsewhere in the file (comment-stripped source), so
        // this check still confirms the LIVE expression even though the
        // JSX itself only names a variable.
        const defMatch = MOVE_PAGE_SRC_LIVE.match(new RegExp(`(?:const|let)\\s+${rowKeyExpr}\\s*=\\s*([^;]+);`));
        rowKeyExpr = defMatch ? defMatch[1] : rowKeyExpr;
      }
      check(
        "moves/[move]/page.tsx: the row key expression references row.level (mutation-tested: removing it fails this check)",
        /row\.level/.test(rowKeyExpr),
        rowKeyExpr || "(no <tr key={...}> found to resolve)"
      );
    }
    check(
      "moves/[move]/page.tsx is swept by the hardcoded-JSX-text/i18n-parity checks above (route dir inside the walked glob)",
      previewFiles.includes(MOVE_PAGE_PATH)
    );

    // Bundle-size boundary, U5-specific: @/lib/learnset-index is
    // `import "server-only"` (enforced at build time), but that only fires
    // when a client bundle actually tries to include it -- this static
    // source sweep catches the mistake earlier, at gate time, the same way
    // Part 2 above catches @/lib/forms/@/lib/exclusives/raw JSON imports.
    for (const file of walkAll(SRC_DIR)) {
      if (!/\.(tsx|ts)$/.test(file)) continue;
      const rel = file.slice(REPO_ROOT.length + 1);
      const src = readFileSync(file, "utf8");
      const isClient = /^\s*["']use client["'];?/.test(src);
      if (!isClient) continue;
      check(`${rel} (client component) does not import @/lib/learnset-index`, !/@\/lib\/learnset-index(\.ts)?["']/.test(src));
    }

    // Wording leftovers (Opus's three U4 items, closed here).
    const weaknessTitleEn = EN_MESSAGES.preview?.weakness?.title;
    const weaknessTitlePt = PT_MESSAGES.preview?.weakness?.title;
    check("preview.weakness.title (en) contains no \"weakness\"", !/weakness/i.test(String(weaknessTitleEn)), String(weaknessTitleEn));
    check("preview.weakness.title (pt) contains no \"fraquez\"", !/fraquez/i.test(String(weaknessTitlePt)), String(weaknessTitlePt));
    const gamesSubtitlePt = PT_MESSAGES.preview?.games?.subtitle;
    check("preview.games.subtitle (pt) contains no \"fraquez\"", !/fraquez/i.test(String(gamesSubtitlePt)), String(gamesSubtitlePt));

    const GAME_CATALOG_SRC_U5 = readFileSync(join(COMPONENTS_DIR, "GameCatalog.tsx"), "utf8");
    check(
      "GameCatalog.tsx passes filtered.length (card count) to preview.games.found's {count}",
      /p\(\s*"found"\s*,\s*\{\s*count:\s*filtered\.length\s*\}\s*\)/.test(GAME_CATALOG_SRC_U5)
    );
    check(
      "GameCatalog.tsx no longer sums gameIds.length (per-version count) into \"found\"",
      !/found",\s*\{\s*count:\s*foundVersions/.test(GAME_CATALOG_SRC_U5)
    );
  }

  // =========================================================================
  // Part 9 (U6 Part B): the game badge (item 1), official type/category
  // icons + the custom TypeSelect listbox (items 3-4), and the
  // ability/move description Tooltip (items 5-6). GameCatalog's inverted
  // /game? href (item 2) is checked above, in Part 7's own block (same
  // spot the U4 check it replaces used to live).
  //
  // U7 re-point: the badge itself moved out of PreviewShell.tsx's tab row
  // and into every page's own header card (Hub, Pokédex, Moves, Type
  // chart, TMs, the move page, and the record page's dex-number row + both
  // not-in-game panels) -- see the new GameBadge.tsx checks and the
  // per-surface "renders <GameBadge" sweep below. The library bug fix
  // (breadcrumb staying stuck on the last-opened game/dex on "/") gets its
  // own check here too.
  // =========================================================================
  {
    // "GameBadge.tsx exists" itself is checked in Part 7 above (before this
    // file's own source is first read there) -- existsSync-guarded again
    // here for the same reason.
    const GAME_BADGE_PATH = join(COMPONENTS_DIR, "GameBadge.tsx");
    // Comment-stripped: a comment merely NAMING "changeGame"/"selectedGame"
    // (e.g. in a header explaining the extraction) must never satisfy a
    // check that's supposed to confirm the real, live JSX/markup.
    const GAME_BADGE_SRC_U6 = existsSync(GAME_BADGE_PATH)
      ? readFileSync(GAME_BADGE_PATH, "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")
      : "";
    check(
      "GameBadge.tsx links to /games (preview.shell.changeGame)",
      /<Link\s+href="\/games"[\s\S]{0,1000}?\{p\("changeGame"\)\}[\s\S]{0,100}?<\/Link>/.test(GAME_BADGE_SRC_U6)
    );
    check("GameBadge.tsx references selectedGame (role=\"group\" aria-label)", /selectedGame/.test(GAME_BADGE_SRC_U6));

    // Comment-stripped: the file's own U6 header comment (above the old
    // GameBadge, now U7's own extraction comment) mentions the OLD
    // "<select>" markup it replaced, in prose -- a real, live <select>
    // element is what this check must catch, not a comment describing the
    // refactor.
    const SHELL_SRC_U6 = readFileSync(join(COMPONENTS_DIR, "PreviewShell.tsx"), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    check("PreviewShell.tsx (shell) has no <select", !/<select/.test(SHELL_SRC_U6));
    check("PreviewShell.tsx (U7) does not import pairSiblingsOf (moved to GameBadge.tsx)", !/pairSiblingsOf/.test(SHELL_SRC_U6));
    check("PreviewShell.tsx (U7) does not reference <GameBadge (the badge moved into every page's own header card)", !/<GameBadge\b/.test(SHELL_SRC_U6));
    check(
      "PreviewShell.tsx's breadcrumb is limited to game-context routes and hidden on the root and /games library routes",
      /\{game && dex && pathname !== "\/" && pathname !== "\/games" && \(/.test(SHELL_SRC_U6)
    );

    // Every surface the U7 plan names renders the badge inline in its own
    // header card (not the shell's tab row anymore).
    for (const [label, path] of [
      ["GameHub.tsx", join(COMPONENTS_DIR, "GameHub.tsx")],
      ["pokedex/page.tsx", join(ROUTES_DIR, "pokedex", "page.tsx")],
      ["moves/page.tsx", join(ROUTES_DIR, "moves", "page.tsx")],
      ["WeaknessGuide.tsx", join(COMPONENTS_DIR, "WeaknessGuide.tsx")],
      ["MachineCatalog.tsx", join(COMPONENTS_DIR, "MachineCatalog.tsx")],
      ["moves/[move]/page.tsx", join(ROUTES_DIR, "moves", "[move]", "page.tsx")],
      ["pokemon/[id]/page.tsx", join(ROUTES_DIR, "pokemon", "[id]", "page.tsx")]
    ]) {
      const src = readFileSync(path, "utf8");
      check(`${label} renders <GameBadge`, /<GameBadge\b/.test(src));
    }
    // The record page renders it three times: the top card's dex-number
    // row plus both not-in-game panels (existsInGame false, and
    // resolved.available false) -- a single occurrence would mean one of
    // the three was dropped silently.
    const RECORD_PAGE_SRC_U7 = readFileSync(join(ROUTES_DIR, "pokemon", "[id]", "page.tsx"), "utf8");
    check(
      "pokemon/[id]/page.tsx renders <GameBadge at least 3 times (top card + both not-in-game panels)",
      (RECORD_PAGE_SRC_U7.match(/<GameBadge\b/g) ?? []).length >= 3
    );

    // FieldGuide.tsx no longer renders its own "catalog / title / gameName
    // · N Pokémon · region" header card (replaced by the page's own badge
    // card) -- preview.guide.title is now an orphan key, removed from both
    // catalogs.
    const FIELD_GUIDE_SRC_U7 = readFileSync(join(COMPONENTS_DIR, "FieldGuide.tsx"), "utf8");
    check("FieldGuide.tsx no longer references c(\"title\")", !/c\(\s*"title"\s*\)/.test(FIELD_GUIDE_SRC_U7));
    check("preview.guide.title is absent from en.json", EN_MESSAGES.preview?.guide?.title === undefined);
    check("preview.guide.title is absent from pt.json", PT_MESSAGES.preview?.guide?.title === undefined);

    // No TypeIcon import survives anywhere under src/ (the hand-drawn draft
    // is deleted), and the file itself is gone.
    check("src/components/TypeIcon.tsx is deleted", !existsSync(join(REPO_ROOT, "src", "components", "TypeIcon.tsx")));
    for (const file of walkAll(SRC_DIR)) {
      if (!/\.(tsx|ts)$/.test(file)) continue;
      const rel = file.slice(REPO_ROOT.length + 1);
      const src = readFileSync(file, "utf8");
      check(`${rel}: no TypeIcon import`, !/from\s*"@\/components\/TypeIcon"/.test(src));
    }

    const TYPE_BADGE_SRC = readFileSync(join(REPO_ROOT, "src", "components", "TypeBadge.tsx"), "utf8");
    check("TypeBadge.tsx references /type-icons/", /\/type-icons\//.test(TYPE_BADGE_SRC));

    const WEAKNESS_GUIDE_SRC_U6 = readFileSync(join(COMPONENTS_DIR, "WeaknessGuide.tsx"), "utf8");
    check(
      "WeaknessGuide.tsx uses TypeSelect exactly twice (primary + secondary type)",
      (WEAKNESS_GUIDE_SRC_U6.match(/<TypeSelect\b/g) ?? []).length === 2
    );
    const TYPE_SELECT_SRC = readFileSync(join(REPO_ROOT, "src", "components", "TypeSelect.tsx"), "utf8");
    check("TypeSelect.tsx renders a role=\"listbox\" popup", /role="listbox"/.test(TYPE_SELECT_SRC));
    check("TypeSelect.tsx handles ArrowDown/ArrowUp/Home/End/Enter/Escape", ["ArrowDown", "ArrowUp", "Home", "End", "Enter", "Escape"].every((key) => TYPE_SELECT_SRC.includes(`"${key}"`)));

    // Category icons: CategoryBadge referenced by every site the plan
    // names (MoveCatalog twice -- turn-based + Z-A tables; MoveTable three
    // times -- turn-based + both Z-A tables; MachineCatalog once; the move
    // detail header once).
    const CATEGORY_BADGE_SRC = readFileSync(join(REPO_ROOT, "src", "components", "CategoryBadge.tsx"), "utf8");
    check("CategoryBadge.tsx references /category-icons/", /\/category-icons\//.test(CATEGORY_BADGE_SRC));
    const MOVE_CATALOG_SRC_U6 = readFileSync(join(REPO_ROOT, "src", "components", "gen", "MoveCatalog.tsx"), "utf8");
    check(
      "MoveCatalog.tsx renders <CategoryBadge at least twice (turn-based + Z-A tables)",
      (MOVE_CATALOG_SRC_U6.match(/<CategoryBadge\b/g) ?? []).length >= 2
    );
    const MOVE_TABLE_SRC_U6 = readFileSync(join(REPO_ROOT, "src", "components", "detail", "MoveTable.tsx"), "utf8");
    check(
      "MoveTable.tsx renders <CategoryBadge at least three times (turn-based + Z-A level-up + Z-A machine tables)",
      (MOVE_TABLE_SRC_U6.match(/<CategoryBadge\b/g) ?? []).length >= 3
    );
    const MACHINE_CATALOG_SRC_U6 = readFileSync(join(COMPONENTS_DIR, "MachineCatalog.tsx"), "utf8");
    check("MachineCatalog.tsx renders <CategoryBadge", /<CategoryBadge\b/.test(MACHINE_CATALOG_SRC_U6));
    const MOVE_PAGE_SRC_U6 = readFileSync(join(ROUTES_DIR, "moves", "[move]", "page.tsx"), "utf8");
    check("moves/[move]/page.tsx renders <CategoryBadge", /<CategoryBadge\b/.test(MOVE_PAGE_SRC_U6));

    // Tooltip: referenced (directly or via AbilityChip.tsx, its small
    // client child) by every site the plan names.
    const TOOLTIP_SRC = readFileSync(join(REPO_ROOT, "src", "components", "Tooltip.tsx"), "utf8");
    check("Tooltip.tsx renders a role=\"tooltip\" popup", /role="tooltip"/.test(TOOLTIP_SRC));
    const ABILITY_CHIP_SRC = readFileSync(join(REPO_ROOT, "src", "components", "detail", "AbilityChip.tsx"), "utf8");
    check("AbilityChip.tsx (AbilityList/BattleFormsSection's client child) references <Tooltip", /<Tooltip\b/.test(ABILITY_CHIP_SRC));
    const ABILITY_LIST_SRC_U6 = readFileSync(join(REPO_ROOT, "src", "components", "detail", "AbilityList.tsx"), "utf8");
    check("AbilityList.tsx renders <AbilityChip (its Tooltip-wrapping client child)", /<AbilityChip\b/.test(ABILITY_LIST_SRC_U6));
    const BATTLE_FORMS_SRC_U6 = readFileSync(join(REPO_ROOT, "src", "components", "detail", "BattleFormsSection.tsx"), "utf8");
    check("BattleFormsSection.tsx renders <AbilityChip (its Tooltip-wrapping client child)", /<AbilityChip\b/.test(BATTLE_FORMS_SRC_U6));
    check("MoveTable.tsx references <Tooltip", /<Tooltip\b/.test(MOVE_TABLE_SRC_U6));
    check("MoveCatalog.tsx references <Tooltip", /<Tooltip\b/.test(MOVE_CATALOG_SRC_U6));
    check("MachineCatalog.tsx references <Tooltip", /<Tooltip\b/.test(MACHINE_CATALOG_SRC_U6));

    // Bundle-size boundary, U6-specific: src/lib/descriptions.ts is
    // `import "server-only"` (enforced at build time), but that only fires
    // when a client bundle actually tries to include it -- this static
    // source sweep catches the mistake earlier, at gate time, the same way
    // Part 2 and U5's own learnset-index sweep do for their own
    // server-only modules.
    for (const file of walkAll(SRC_DIR)) {
      if (!/\.(tsx|ts)$/.test(file)) continue;
      const rel = file.slice(REPO_ROOT.length + 1);
      const src = readFileSync(file, "utf8");
      const isClient = /^\s*["']use client["'];?/.test(src);
      if (!isClient) continue;
      check(`${rel} (client component) does not import @/lib/descriptions`, !/@\/lib\/descriptions(\.ts)?["']/.test(src));
    }

    // Every official icon the U6 components reference actually exists on
    // disk (Part A's own asset delivery, cross-checked from Part B's side).
    const TYPE_ICONS_DIR = join(REPO_ROOT, "public", "type-icons");
    const CATEGORY_ICONS_DIR = join(REPO_ROOT, "public", "category-icons");
    for (const type of ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"]) {
      check(`public/type-icons/${type}.png exists`, existsSync(join(TYPE_ICONS_DIR, `${type}.png`)));
    }
    for (const cls of ["physical", "special", "status"]) {
      check(`public/category-icons/${cls}.png exists`, existsSync(join(CATEGORY_ICONS_DIR, `${cls}.png`)));
    }
  }

  // =========================================================================
  // Part 10: source hygiene -- no file under src/** (ts/tsx/css/json) may
  // contain a NUL byte or other C0 control byte (tab \t, LF \n and CR \r
  // are the only bytes below 0x20 allowed). Added post-review (Opus
  // re-review, C1): the N9 TypeSelect.tsx fix originally wrote a LITERAL
  // 0x00 byte into the .tsx source -- a mis-encoded "\u0000" escape
  // sequence handed to the file-editing tool as a JSON string, which
  // interprets \u0000 as an actual NUL code point rather than leaving the
  // 6 literal characters `\u0000` in the file the way real JS source
  // needs -- which made git treat the whole file as a binary blob
  // (`git diff --stat` printed `Bin` instead of a line-count diff) and
  // was invisible to every text-based check in this gate until now. Reads
  // each file as a raw byte Buffer (not decoded as UTF-8 text first), so
  // a stray NUL can't be silently absorbed or substituted by a decoder
  // before this check ever sees it.
  // =========================================================================
  function walkByExt(dir, exts) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkByExt(full, exts));
      else if (entry.isFile() && exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
    }
    return out;
  }
  {
    let filesWithControlBytes = 0;
    const controlByteDetails = [];
    for (const file of walkByExt(SRC_DIR, [".ts", ".tsx", ".css", ".json"])) {
      const rel = file.slice(REPO_ROOT.length + 1);
      const buf = readFileSync(file);
      for (let i = 0; i < buf.length; i++) {
        const b = buf[i];
        if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) {
          filesWithControlBytes++;
          controlByteDetails.push(`${rel}: byte 0x${b.toString(16).padStart(2, "0")} at offset ${i}`);
          break;
        }
      }
    }
    check(
      "no .ts/.tsx/.css/.json file under src/** contains a NUL or other C0 control byte (tab/LF/CR excluded)",
      filesWithControlBytes === 0,
      controlByteDetails.slice(0, 10).join("; ")
    );
  }

  if (OFFLINE) {
    report.push("SKIP (offline: no network-dependent checks in this gate anyway)");
  }
} catch (err) {
  failures++;
  report.push(`FAIL uncaught exception during gate execution -- ${err && err.stack ? err.stack : err}`);
}

console.log(report.join("\n"));
const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
console.log(`\n${checksRun} checks run${OFFLINE ? " (offline)" : ""}`);
console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
