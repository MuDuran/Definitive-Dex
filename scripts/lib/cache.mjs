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

// Fetches `url` as JSON, reading/writing a cache entry keyed by `key`
// (file `${key}.json` under `dir`, default CACHE_DIR). Same
// read-cache-else-fetch-then-write semantics every call site already had.
export async function fetchJsonCached(url, key, dir = CACHE_DIR) {
  ensureCacheDir(dir);
  const cachePath = cachePathFor(key, dir);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`fetch failed (${res.status}): ${url}`);
  }
  const data = await res.json();
  writeFileSync(cachePath, JSON.stringify(data));
  return data;
}
