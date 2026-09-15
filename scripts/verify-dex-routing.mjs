// QA gate for the `?game=` / `?dex=` routing helpers in src/lib/games.ts
// (resolveGame, gameQuery) and src/lib/dex.ts (resolveDex).
//
// Run as: node --experimental-strip-types --import ./scripts/lib/alias-hook.mjs scripts/verify-dex-routing.mjs
//
// Fully offline / structural: imports the real TS source (via the
// alias-hook.mjs module hook, which resolves the "@/" tsconfig alias and
// lets Node's --experimental-strip-types load .ts/.json directly) rather
// than re-implementing the routing logic, so this gate actually exercises
// the shipped functions.
//
// Checks:
//   1. For every game and a battery of raw ?dex= values (undefined, null,
//      "", "bogus", cross-region ids, arrays, and every one of the game's
//      own pokedexes in both string and single-element-array form):
//      resolveDex(game, raw) always returns a member of game.pokedexes,
//      and equals the requested value (or its first array element) iff
//      that value is one of game.pokedexes, otherwise falls back to
//      game.pokedexes[0].
//   2. gameQuery(game) === "?game=<id>" for every game.
//   3. gameQuery(game, pokedexes[0]) never appends "&dex=" (the game's
//      own default dex never appears in the query).
//   4. For single-dex games, gameQuery(game, anything) never appends
//      "&dex=" (only multi-dex games can carry a dex param).
//   5. For x specifically: gameQuery(x, "kalos-coastal") ===
//      "?game=x&dex=kalos-coastal".
//   6. resolveGame(6, "bogus").id === "x"; resolveGame(6, ["y","x"]).id
//      === "y"; resolveGame(1, "x").id === "red" (cross-gen game id falls
//      back to that generation's default).
//   7. For every generation in GENERATIONS: resolveGame(gen, undefined)
//      === getDefaultGame(gen) (same Game object).
//   8. M17-A: getGame("ruby-sapphire") === getGame("ruby") by object
//      IDENTITY -- the actual proof of the pinned legacy alias for the
//      combined GameId this milestone split into "ruby"/"sapphire"
//      (fails if LEGACY_GAME_ID_ALIASES is emptied). resolveGame(3,
//      "ruby-sapphire") === getGame("ruby") is also asserted, but as a
//      regression pin on resolveGame's plumbing, not independent proof
//      of the alias: gen 3's default game IS Ruby, so that comparison
//      cannot distinguish the alias firing from resolveGame's ordinary
//      unknown-id-falls-back-to-default behavior. Also: "ruby-sapphire"
//      no longer appears as a real GameId in GAMES.
//
// A mutation test (flip resolveDex's `includes` check to always-true) is
// expected to fail check set 1 -- see docs/HANDOFF.md's M11-d notes.

import { GAMES, GENERATIONS, resolveGame, gameQuery, getDefaultGame, getGame } from "@/lib/games.ts";
import { dexMembershipsForGame, requestedDexForGame, resolveDex } from "@/lib/dex.ts";

let failures = 0;
const report = [];

function check(label, ok, detail = "") {
  report.push(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` | ${detail}` : ""}`);
  if (!ok) failures++;
  return ok;
}

// ---------------------------------------------------------------------
// 1. resolveDex battery, per game.
// ---------------------------------------------------------------------

for (const game of GAMES) {
  const rawValues = [
    undefined,
    null,
    "",
    "bogus",
    "kanto",
    "x",
    ["kalos-coastal"],
    ["kalos-coastal", "kalos-mountain"],
    ...game.pokedexes,
    ...game.pokedexes.map((p) => [p])
  ];

  for (const raw of rawValues) {
    const result = resolveDex(game, raw);
    const rawLabel = JSON.stringify(raw);

    check(
      `${game.id}: resolveDex(${rawLabel}) result is one of game.pokedexes`,
      game.pokedexes.includes(result),
      `got ${result}`
    );

    const effectiveRaw = Array.isArray(raw) ? raw[0] : raw;
    const shouldEcho = effectiveRaw != null && game.pokedexes.includes(effectiveRaw);
    if (shouldEcho) {
      check(
        `${game.id}: resolveDex(${rawLabel}) === ${effectiveRaw} (valid own pokedex)`,
        result === effectiveRaw,
        `got ${result}`
      );
    } else {
      check(
        `${game.id}: resolveDex(${rawLabel}) === ${game.pokedexes[0]} (fallback to default)`,
        result === game.pokedexes[0],
        `got ${result}`
      );
    }
  }
}

// ---------------------------------------------------------------------
// 2-5. gameQuery.
// ---------------------------------------------------------------------

for (const game of GAMES) {
  check(`${game.id}: gameQuery(game) === "?game=${game.id}"`, gameQuery(game) === `?game=${game.id}`, gameQuery(game));

  const ownDefault = gameQuery(game, game.pokedexes[0]);
  check(
    `${game.id}: gameQuery(game, pokedexes[0]) never contains &dex=`,
    !ownDefault.includes("dex"),
    ownDefault
  );

  if (game.pokedexes.length === 1) {
    for (const raw of ["bogus", game.pokedexes[0], "kanto"]) {
      const q = gameQuery(game, raw);
      check(`${game.id} (single-dex): gameQuery(game, "${raw}") never contains dex`, !q.includes("dex"), q);
    }
  }
}

const xGame = GAMES.find((g) => g.id === "x");
if (check('GAMES has an "x" entry', !!xGame)) {
  const q = gameQuery(xGame, "kalos-coastal");
  check('gameQuery(x, "kalos-coastal") === "?game=x&dex=kalos-coastal"', q === "?game=x&dex=kalos-coastal", q);
}

// Detail-page membership semantics: the resolver preserves declared dex
// order, while explicit highlighting is absent for invalid/stale queries.
const sword = GAMES.find((g) => g.id === "sword");
if (check('GAMES has a "sword" entry', !!sword)) {
  check(
    "Sword #819 memberships preserve Galar/Armor/Crown order",
    JSON.stringify(dexMembershipsForGame(sword, 819)) === JSON.stringify([
      { pokedex: "galar", entryNumber: 24 },
      { pokedex: "isle-of-armor", entryNumber: 9 },
      { pokedex: "crown-tundra", entryNumber: 5 }
    ])
  );
  check("Sword #151 has no regional membership (National-only)", dexMembershipsForGame(sword, 151).length === 0);
  check("valid Sword dex selection highlights only the requested membership", requestedDexForGame(sword, "isle-of-armor") === "isle-of-armor");
  check("invalid Sword dex selection highlights none", requestedDexForGame(sword, "bogus") === undefined);
  check("stale cross-game Sword dex selection highlights none", requestedDexForGame(sword, "kalos-coastal") === undefined);
}

// ---------------------------------------------------------------------
// 6-7. resolveGame.
// ---------------------------------------------------------------------

check('resolveGame(6, "bogus").id === "x"', resolveGame(6, "bogus").id === "x", resolveGame(6, "bogus").id);
check(
  'resolveGame(6, ["y","x"]).id === "y"',
  resolveGame(6, ["y", "x"]).id === "y",
  resolveGame(6, ["y", "x"]).id
);
check('resolveGame(1, "x").id === "red"', resolveGame(1, "x").id === "red", resolveGame(1, "x").id);
// M14-e: explicit named check that Legends: Arceus resolves correctly by
// id within its own generation (Gen VIII, same as sword/shield/BDSP) --
// on top of the generic per-GAME-entry loop above, which already
// exercises brilliant-diamond/shining-pearl/legends-arceus's gameQuery
// behavior but not resolveGame's game-id lookup specifically.
check(
  'resolveGame(8, "legends-arceus").id === "legends-arceus"',
  resolveGame(8, "legends-arceus").id === "legends-arceus",
  resolveGame(8, "legends-arceus").id
);

// M17-A: Ruby/Sapphire split pinned legacy alias. "ruby-sapphire" was the
// combined GameId before this split (see games.ts's GAMES array comment
// and its LEGACY_GAME_ID_ALIASES map) -- any link/bookmark shipped with
// `?game=ruby-sapphire` must keep resolving to Ruby, not silently fall
// back to gen 3's default game. The FIRST check below is the actual proof
// of the alias: getGame("ruby-sapphire") === getGame("ruby") by object
// IDENTITY (not just `.id` equality, which a coincidental same-id-different-
// object bug could still pass) -- mutation-tested by the reviewer: emptying
// LEGACY_GAME_ID_ALIASES makes only this check fail. The SECOND check,
// resolveGame(3, "ruby-sapphire") === getGame("ruby"), cannot by
// construction distinguish the alias firing from resolveGame's ordinary
// unknown-id-falls-back-to-default behavior, because gen 3's default game
// IS this same Ruby object -- emptying LEGACY_GAME_ID_ALIASES does not
// fail it, since resolveGame() falls through to getDefaultGame(3) and
// lands on the identical object either way. It is kept anyway as a
// regression pin on resolveGame's own plumbing (it still must return the
// right object for this input), not as independent evidence the alias
// exists -- that burden falls entirely on the first check.
const rubyGame = getGame("ruby");
check(
  'getGame("ruby-sapphire") === getGame("ruby") (legacy alias, same object)',
  getGame("ruby-sapphire") === rubyGame,
  getGame("ruby-sapphire")?.id
);
check(
  'resolveGame(3, "ruby-sapphire") === getGame("ruby") (legacy alias via resolveGame, same object)',
  resolveGame(3, "ruby-sapphire") === rubyGame,
  resolveGame(3, "ruby-sapphire")?.id
);
check(
  'GameId "ruby-sapphire" no longer appears in GAMES (replaced by "ruby" + "sapphire")',
  !GAMES.some((g) => g.id === "ruby-sapphire") && GAMES.some((g) => g.id === "ruby") && GAMES.some((g) => g.id === "sapphire")
);

for (const gen of GENERATIONS) {
  const resolved = resolveGame(gen, undefined);
  const defaultGame = getDefaultGame(gen);
  check(`resolveGame(${gen}, undefined) === getDefaultGame(${gen})`, resolved === defaultGame, resolved?.id);
}

// ---------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------

console.log(report.join("\n"));

const checksRun = report.filter((l) => l.startsWith("PASS") || l.startsWith("FAIL")).length;
console.log(`\n${checksRun} checks run, 0 skipped (offline)`);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
