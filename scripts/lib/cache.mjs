// Shared on-disk HTTP response cache for the seed-*.mjs / verify-*.mjs
// scripts. Previously each script hardcoded its own copy of a scratch
// directory path belonging to a specific (now-dead) Claude session --
// that path doesn't exist on a fresh checkout/machine, so every script
// silently re-fetched from the network with no cache hit at all.
//
// CACHE_DIR is overridable via POKEAPI_CACHE_DIR for anyone who wants a
// different location (e.g. a CI cache mount); the default is a stable,
// machine-local temp directory that isn't tied to any particular session.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

export const CACHE_DIR = process.env.POKEAPI_CACHE_DIR ?? join(tmpdir(), "pokedex-pokeapi-cache");

export function ensureCacheDir(dir = CACHE_DIR) {
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function cachePathFor(key, dir = CACHE_DIR) {
  return join(dir, `${key}.json`);
}

// Shared --dry-run support for every seed-*.mjs script (added for the
// seeders smoke gate, scripts/verify-seeders.mjs). Dry-run mode must
// never touch the network and must never write to src/data/ -- it only
// resolves constants/config and reads whatever is already on disk in
// the cache.
export function isDryRun(argv = process.argv) {
  return argv.includes("--dry-run");
}

// Thrown by a seed script's fetch helper when DRY_RUN is active and the
// requested resource isn't already cached on disk (so satisfying the
// request would require a real network fetch). Callers catch this at
// the top level and exit(0) cleanly -- it is not a failure, it's
// dry-run intentionally stopping short of the network.
export class DryRunNetworkNeeded extends Error {
  constructor(what) {
    super(`[dry-run] would need to fetch (no cache entry): ${what}`);
    this.what = what;
  }
}

// Writes `data` to `path` unless dryRun is true, in which case it only
// logs the target path and writes nothing. Every seed script's output
// writes (src/data/**) should route through this so --dry-run never
// touches committed data.
export function writeOut(path, data, dryRun) {
  if (dryRun) {
    console.log(`[dry-run] would write ${path}`);
    return;
  }
  writeFileSync(path, data);
}

// Handles the top-level result of a seed script's main() promise under
// --dry-run: a DryRunNetworkNeeded rejection is a clean stop (exit 0),
// any other error is a real failure (exit 1), matching the process's
// normal main().catch(...) behavior otherwise.
export function handleSeedResult(err, dryRun) {
  if (dryRun && err instanceof DryRunNetworkNeeded) {
    console.log(err.message);
    console.log("[dry-run] stopping cleanly before network fetch.");
    process.exit(0);
  }
  console.error(err);
  process.exit(1);
}

// Fetches `url` as JSON, reading/writing a cache entry keyed by `key`
// (file `${key}.json` under `dir`, default CACHE_DIR). Same
// read-cache-else-fetch-then-write semantics every call site already had.
export async function fetchJsonCached(url, key, dir = CACHE_DIR) {
  ensureCacheDir(dir);
  const cachePath = cachePathFor(key, dir);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  if (isDryRun()) {
    throw new DryRunNetworkNeeded(url);
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`fetch failed (${res.status}): ${url}`);
  }
  const data = await res.json();
  writeFileSync(cachePath, JSON.stringify(data));
  return data;
}

// Fetches `url` as raw text, reading/writing a cache entry keyed by
// `key` (file `${key}.txt` under `dir`, default CACHE_DIR). A 404
// response is a legitimate "no data here" outcome for some callers
// (e.g. seed-gen-data.mjs's Showdown mod-chain walk, where a missing
// mods/genN/pokedex.ts just means that gen introduced no overlay) --
// when `tolerate404` is true, a 404 is cached as a `${key}.404` marker
// file and resolves to null, both on the live fetch and on a later
// cache hit, so --dry-run can replay a previously-seen 404 without a
// network call.
export async function fetchTextCached(url, key, dir = CACHE_DIR, { tolerate404 = false } = {}) {
  ensureCacheDir(dir);
  const cachePath = join(dir, `${key}.txt`);
  const notFoundMarkerPath = join(dir, `${key}.404`);
  if (existsSync(notFoundMarkerPath)) {
    return null;
  }
  if (existsSync(cachePath)) {
    return readFileSync(cachePath, "utf8");
  }
  if (isDryRun()) {
    throw new DryRunNetworkNeeded(url);
  }
  const res = await fetch(url);
  if (tolerate404 && res.status === 404) {
    writeFileSync(notFoundMarkerPath, "");
    return null;
  }
  if (!res.ok) {
    throw new Error(`fetch failed (${res.status}): ${url}`);
  }
  const text = await res.text();
  writeFileSync(cachePath, text);
  return text;
}
