import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, dirname } from "node:path";
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src");
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) return { url: pathToFileURL(join(SRC, spec.slice(2))).href, shortCircuit: true };
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (url.endsWith(".json")) return { format: "json", shortCircuit: true, source: readFileSync(fileURLToPath(url), "utf8") };
  return next(url, ctx);
}
