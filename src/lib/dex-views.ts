import { DEX_DATA, NATIONAL, type DexEntry, type PokedexId } from "@/lib/dex.ts";
import { GAMES, type Game, type GameId } from "@/lib/games.ts";
import { availableSpeciesIdsForGame } from "@/lib/availability.ts";

export type ViewEvidence = { url: string; section: string; checked: "2026-09-23"; boundary: string };
export type NationalView =
  | { status: "present"; kind: "national" | "old-order"; max: number; evidence: ViewEvidence[] }
  | { status: "absent"; reason: string; evidence: ViewEvidence[] }
  | { status: "unverified"; reason: string; evidence: ViewEvidence[] };
export type CompatibleView =
  | { status: "verified"; boundary: string; evidence: ViewEvidence[] }
  | { status: "unverified"; reason: string; evidence: ViewEvidence[] };
export interface GameDexViewContract {
  gameId: GameId;
  regional: { dexId: PokedexId; count: number; numbering: "regional" }[];
  national: NationalView;
  compatible: CompatibleView;
}

const bulbapedia = (section: string, boundary: string): ViewEvidence => ({
  url: "https://bulbapedia.bulbagarden.net/wiki/Nat_dex",
  section,
  checked: "2026-09-23",
  boundary
});
const availabilityEvidence = (url: string, section: string, boundary: string): ViewEvidence => ({ url, section, checked: "2026-09-23", boundary });
const oldOrderTitles = new Set<GameId>(["gold", "silver", "crystal"]);
// These National views are the title's numbered catalog, not an obtainability
// or compatibility roster. Each title has an explicit official-mode citation
// and a cap; paired retail versions share the cited section and membership.
const verifiedNationalCaps: Partial<Record<GameId, number>> = {
  ruby: 386, sapphire: 386, emerald: 386, firered: 386, leafgreen: 386,
  diamond: 493, pearl: 493, platinum: 493, heartgold: 493, soulsilver: 493,
  black: 649, white: 649, "black-2": 649, "white-2": 649,
  x: 721, y: 721, "omega-ruby": 721, "alpha-sapphire": 721,
  "brilliant-diamond": 493, "shining-pearl": 493
};
const nationalSections: Partial<Record<GameId, string>> = {
  ruby: "Generation III > Ruby and Sapphire", sapphire: "Generation III > Ruby and Sapphire",
  emerald: "Generation III > Emerald", firered: "Generation III > FireRed and LeafGreen", leafgreen: "Generation III > FireRed and LeafGreen",
  diamond: "Generation IV > Diamond, Pearl, and Platinum", pearl: "Generation IV > Diamond, Pearl, and Platinum", platinum: "Generation IV > Diamond, Pearl, and Platinum",
  heartgold: "Generation IV > HeartGold and SoulSilver", soulsilver: "Generation IV > HeartGold and SoulSilver",
  black: "Generation V > Black and White", white: "Generation V > Black and White", "black-2": "Generation V > Black 2 and White 2", "white-2": "Generation V > Black 2 and White 2",
  x: "Generation VI > X and Y", y: "Generation VI > X and Y", "omega-ruby": "Generation VI > Omega Ruby and Alpha Sapphire", "alpha-sapphire": "Generation VI > Omega Ruby and Alpha Sapphire",
  "brilliant-diamond": "Generation VIII > Brilliant Diamond and Shining Pearl", "shining-pearl": "Generation VIII > Brilliant Diamond and Shining Pearl"
};
const compatibleBoundaries: Partial<Record<GameId, { boundary: string; evidence: ViewEvidence[] }>> = {
  "lets-go-pikachu": { boundary: "Retail Let's Go roster: Kanto 1–151 plus Meltan and Melmetal; 153 species", evidence: [availabilityEvidence("https://bulbapedia.bulbagarden.net/wiki/Pok%C3%A9mon_availability_(Let's_Go,_Pikachu!_and_Let's_Go,_Eevee!)", "Opening scope; compatible with just 153 Pokémon", "Pokémon: Let's Go, Pikachu!/Eevee!, released game data") ] },
  "lets-go-eevee": { boundary: "Retail Let's Go roster: Kanto 1–151 plus Meltan and Melmetal; 153 species", evidence: [availabilityEvidence("https://bulbapedia.bulbagarden.net/wiki/Pok%C3%A9mon_availability_(Let's_Go,_Pikachu!_and_Let's_Go,_Eevee!)", "Opening scope; compatible with just 153 Pokémon", "Pokémon: Let's Go, Pikachu!/Eevee!, released game data") ] },
  sun: { boundary: "Sun/Moon compatibility ceiling #802, excluding later species", evidence: [bulbapedia("Generation VII > Sun, Moon, Ultra Sun, and Ultra Moon", "All pre-Gen-VII species plus Sun/Moon introductions can be used; National-number ceiling #802"), availabilityEvidence("https://bulbapedia.bulbagarden.net/wiki/Alola_Dex", "Sun/Moon regional Alola listing", "Original Sun/Moon retail release; no later update boundary") ] },
  moon: { boundary: "Sun/Moon compatibility ceiling #802, excluding later species", evidence: [bulbapedia("Generation VII > Sun, Moon, Ultra Sun, and Ultra Moon", "All pre-Gen-VII species plus Sun/Moon introductions can be used; National-number ceiling #802"), availabilityEvidence("https://bulbapedia.bulbagarden.net/wiki/Alola_Dex", "Sun/Moon regional Alola listing", "Original Sun/Moon retail release; no later update boundary") ] },
  "ultra-sun": { boundary: "Ultra Sun/Ultra Moon compatibility ceiling #807", evidence: [bulbapedia("Generation VII > Sun, Moon, Ultra Sun, and Ultra Moon", "Ultra Sun/Ultra Moon also allow the five new introductions through National #807"), availabilityEvidence("https://bulbapedia.bulbagarden.net/wiki/Alola_Dex", "Ultra Sun/Ultra Moon regional Alola listing", "Original Ultra Sun/Ultra Moon retail release; no later update boundary") ] },
  "ultra-moon": { boundary: "Ultra Sun/Ultra Moon compatibility ceiling #807", evidence: [bulbapedia("Generation VII > Sun, Moon, Ultra Sun, and Ultra Moon", "Ultra Sun/Ultra Moon also allow the five new introductions through National #807"), availabilityEvidence("https://bulbapedia.bulbagarden.net/wiki/Alola_Dex", "Ultra Sun/Ultra Moon regional Alola listing", "Original Ultra Sun/Ultra Moon retail release; no later update boundary") ] },
  sword: { boundary: "Post-Crown Tundra curated compatibility roster", evidence: [availabilityEvidence("https://pokemondb.net/sword-shield/unobtainable", "Unavailable Pokémon", "Sword/Shield with Isle of Armor and Crown Tundra installed") ] },
  shield: { boundary: "Post-Crown Tundra curated compatibility roster", evidence: [availabilityEvidence("https://pokemondb.net/sword-shield/unobtainable", "Unavailable Pokémon", "Sword/Shield with Isle of Armor and Crown Tundra installed") ] },
  scarlet: { boundary: "Post-Indigo Disk curated compatibility roster", evidence: [availabilityEvidence("https://pokemondb.net/scarlet-violet/unobtainable", "Unavailable Pokémon", "Scarlet/Violet with The Hidden Treasure of Area Zero through The Indigo Disk") ] },
  violet: { boundary: "Post-Indigo Disk curated compatibility roster", evidence: [availabilityEvidence("https://pokemondb.net/scarlet-violet/unobtainable", "Unavailable Pokémon", "Scarlet/Violet with The Hidden Treasure of Area Zero through The Indigo Disk") ] },
  "brilliant-diamond": { boundary: "BDSP National-compatible species 1–493", evidence: [bulbapedia("Generation VIII > Brilliant Diamond and Shining Pearl", "BDSP National Dex membership 1–493") ] },
  "shining-pearl": { boundary: "BDSP National-compatible species 1–493", evidence: [bulbapedia("Generation VIII > Brilliant Diamond and Shining Pearl", "BDSP National Dex membership 1–493") ] },
  "legends-arceus": { boundary: "Closed Hisui Pokédex union, 242 regional species", evidence: [bulbapedia("Generation VIII > Pokémon Legends: Arceus", "No National Pokédex; regional Hisui roster") ] },
};

const unknown = (reason: string): NationalView => ({ status: "unverified", reason, evidence: [] });
export const GAME_DEX_VIEWS: Record<GameId, GameDexViewContract> = Object.fromEntries(
  GAMES.map((game) => {
    let national: NationalView = unknown("Title-level official National Dex presence and membership have not been pinned in this contract.");
    if (verifiedNationalCaps[game.id]) {
      const max = verifiedNationalCaps[game.id]!;
      national = { status: "present", kind: "national", max, evidence: [bulbapedia(nationalSections[game.id]!, `Official National mode; numbered catalog #001–${max} (membership by National number, not catchability or compatibility)`)] };
    }
    else if (oldOrderTitles.has(game.id)) national = { status: "present", kind: "old-order", max: 251, evidence: [bulbapedia("Generation II", "Old Pokédex numbering/listing; 251 species") ] };
    else if (game.gen === 1) national = { status: "absent", reason: "Generation I has one Kanto Pokédex mode, so no separate National view is offered.", evidence: [bulbapedia("In the core series games > Generation I", "One Pokédex mode with all 151 known species") ] };
    else if (game.gen === 7 || game.gen >= 8) national = { status: "absent", reason: "This game does not include an official National Pokédex mode.", evidence: [bulbapedia(game.gen === 7 ? "Generation VII > Sun, Moon, Ultra Sun, Ultra Moon, and Let's Go" : game.id === "legends-arceus" ? "Generation VIII > Legends: Arceus" : game.gen === 8 ? "Generation VIII > Sword and Shield" : "Generation IX > Scarlet and Violet / Legends: Z-A", "National Pokédex not included; title/generation explicitly identified") ] };
    const compatibility = compatibleBoundaries[game.id];
    const contract: GameDexViewContract = {
      gameId: game.id,
      regional: game.pokedexes.map((dexId) => ({ dexId, count: DEX_DATA[dexId].length, numbering: "regional" as const })),
      national,
      compatible: compatibility ? { status: "verified", ...compatibility } : { status: "unverified", reason: "The title-specific compatible species boundary has not been independently pinned; view is not offered." , evidence: [] }
    };
    return [game.id, contract];
  })
) as Record<GameId, GameDexViewContract>;

export type DexView = "regional" | "national" | "compatible";
export type DexViewWarning = "unsupported-national" | "unsupported-compatible" | "invalid-view";
export interface DexViewResolution {
  view: DexView;
  warning?: DexViewWarning;
  conflict: boolean;
  invalidDex: boolean;
}
export function canonicalDexUrl(locale: string, query: Record<string, string | string[] | undefined>, removeDex = false): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (key === "dex" && removeDex) continue;
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, item);
  }
  const prefix = locale === "en" ? "" : `/${locale}`;
  return `${prefix}/pokedex${params.size ? `?${params.toString()}` : ""}`;
}
export function supportsDexView(game: Game, view: DexView): boolean {
  if (view === "regional") return true;
  const contract = GAME_DEX_VIEWS[game.id];
  return view === "national" ? contract.national.status === "present" : contract.compatible.status === "verified";
}

export function resolveDexView(game: Game, rawView: string | string[] | undefined, rawDex: string | string[] | undefined): DexViewResolution {
  const viewValue = Array.isArray(rawView) ? undefined : rawView;
  const dexValue = Array.isArray(rawDex) ? undefined : rawDex;
  if (rawView !== undefined && (viewValue === undefined || !["regional", "national", "compatible"].includes(viewValue))) {
    return { view: "regional", warning: "invalid-view", conflict: false, invalidDex: rawDex !== undefined && !game.pokedexes.includes(dexValue as PokedexId) };
  }
  if (viewValue === "national" || viewValue === "compatible") {
    if (!supportsDexView(game, viewValue)) {
      return { view: "regional", warning: viewValue === "national" ? "unsupported-national" : "unsupported-compatible", conflict: false, invalidDex: rawDex !== undefined && !game.pokedexes.includes(dexValue as PokedexId) };
    }
    return { view: viewValue, conflict: rawDex !== undefined, invalidDex: false };
  }
  return { view: "regional", conflict: false, invalidDex: rawDex !== undefined && (dexValue === undefined || !game.pokedexes.includes(dexValue as PokedexId)) };
}

export function entriesForDexView(game: Game, view: DexView, dexId: PokedexId): DexEntry[] {
  if (view === "regional") return DEX_DATA[dexId];
  const contract = GAME_DEX_VIEWS[game.id];
  if (view === "national" && contract.national.status === "present" && contract.national.kind === "old-order") return NATIONAL.slice(0, 251).map((entry) => ({ ...entry, entryNumber: entry.id }));
  const ids = view === "national"
    ? contract.national.status === "present" ? Array.from({ length: contract.national.max }, (_, i) => i + 1) : []
    : [...availableSpeciesIdsForGame(game)];
  ids.sort((a, b) => a - b);
  const lookup = new Map(NATIONAL.map((entry) => [entry.id, entry]));
  return ids.map((id) => lookup.get(id)).filter((entry): entry is DexEntry => Boolean(entry)).map((entry) => ({ ...entry, entryNumber: entry.id }));
}
