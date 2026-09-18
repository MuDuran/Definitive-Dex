// U4: groups GAMES by shared versionGroupName -- the same grouping a
// paired game's box art has always implied (Red & Blue, Sun & Moon, ...),
// now made explicit so the UI can render one card/toggle per pair instead
// of one per version (feedback item 3). Built once, at module init, by
// walking GAMES in its own declared order (not sorted) -- so
// GAME_GROUPS[0] is Red/Blue's group, matching GAMES' own generation
// ordering. Never edits or re-exports GAMES itself.
import { GAMES } from "@/lib/games.ts";
import type { Game, VersionGroupName, Generation, Region } from "@/lib/games";

export interface GameGroup {
  /** The version group every game in this group shares (e.g. "red-blue"). */
  id: VersionGroupName;
  /** The games sharing this version group, in GAMES' own order -- length 2 for a pair, 1 for a single. */
  games: Game[];
  gen: Generation;
  region: Region;
}

function buildGameGroups(): GameGroup[] {
  const groups: GameGroup[] = [];
  const byVersionGroup = new Map<VersionGroupName, GameGroup>();
  for (const game of GAMES) {
    let group = byVersionGroup.get(game.versionGroupName);
    if (!group) {
      group = { id: game.versionGroupName, games: [], gen: game.gen, region: game.region };
      byVersionGroup.set(game.versionGroupName, group);
      groups.push(group);
    }
    group.games.push(game);
  }
  return groups;
}

// 22 groups for today's 38 games: 16 pairs (2 games each) + 6 singles
// (yellow, crystal, emerald, platinum, legends-arceus, legends-za).
export const GAME_GROUPS: GameGroup[] = buildGameGroups();

export function groupForGame(game: Game): GameGroup {
  const group = GAME_GROUPS.find((candidate) => candidate.id === game.versionGroupName);
  if (!group) {
    // Every game in GAMES was used to build GAME_GROUPS above, so this can
    // only happen if a caller hand-builds a Game-shaped object that never
    // went through GAMES -- fail loudly rather than return undefined.
    throw new Error(`game-pairs: no group found for versionGroupName "${game.versionGroupName}" (game "${game.id}")`);
  }
  return group;
}

// Every game sharing `game`'s version group, INCLUDING `game` itself --
// 2 games for a paired version group (e.g. Red -> [Red, Blue]), 1 game
// (just itself) for a single (e.g. Yellow -> [Yellow]). Named for its
// main caller, PreviewShell's version toggle: it needs every tab to
// render (the active one included, so it can mark its own aria-current),
// not merely "the other member(s)".
export function pairSiblingsOf(game: Game): Game[] {
  return groupForGame(game).games;
}
