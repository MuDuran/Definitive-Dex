import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, dirname } from "node:path";
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src");
// U5: src/lib/learnset-index.ts is this repo's first module to
// `import "server-only"` (per the U5 plan's contract, mirroring Next.js's
// own convention for a module that must never reach a client bundle).
// Next's own bundler special-cases that bare specifier at the framework
// level (node_modules/next/types/global.d.ts declares an ambient
// `server-only` module for TypeScript, and next's webpack config resolves
// it to a no-op internally -- see node_modules/next/dist/docs/01-app/
// 02-guides/data-security.md's "Next.js handles server-only imports
// internally. The contents of these packages from NPM are not used."),
// so `npm run build`/`npx tsc --noEmit` need no change here. Plain Node,
// though (this alias-hook, used by every verify-*.mjs gate that
// dynamically imports a src/lib/*.ts module) has no such special case and
// no `node_modules/server-only` package is installed -- so a bare
// `import "server-only"` would otherwise throw ERR_MODULE_NOT_FOUND the
// moment a gate imports learnset-index.ts. Resolved the same way Next
// does: short-circuit the specifier to an empty synthetic module instead
// of hitting real resolution.
const SERVER_ONLY_URL = "server-only:noop";
export async function resolve(spec, ctx, next) {
  if (spec === "server-only") return { url: SERVER_ONLY_URL, shortCircuit: true };
  if (spec.startsWith("@/")) return { url: pathToFileURL(join(SRC, spec.slice(2))).href, shortCircuit: true };
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (url === SERVER_ONLY_URL) return { format: "module", shortCircuit: true, source: "" };
  if (url.endsWith(".json")) return { format: "json", shortCircuit: true, source: readFileSync(fileURLToPath(url), "utf8") };
  return next(url, ctx);
}
