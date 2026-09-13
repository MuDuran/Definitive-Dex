// Minimal typed subset of PokeAPI v2 responses.
// The full API is much larger — only what this app consumes is typed.

export interface PokeApiUrl {
  name: string;
  url: string;
}

export interface PokeApiList<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface PokemonSummary {
  name: string;
  url: string;
}

export interface Pokemon {
  id: number;
  name: string;
  height: number;
  weight: number;
  base_experience: number | null;
  is_default: boolean;
  order: number;
  types: { slot: number; type: PokeApiUrl }[];
  stats: { base_stat: number; effort: number; stat: PokeApiUrl }[];
  abilities: { ability: PokeApiUrl; is_hidden: boolean; slot: number }[];
  moves: {
    move: PokeApiUrl;
    version_group_details: {
      level_learned_at: number;
      move_learn_method: PokeApiUrl;
      version_group: PokeApiUrl;
    }[];
  }[];
  sprites: {
    front_default: string | null;
    back_default: string | null;
    other?: {
      "official-artwork"?: { front_default: string | null };
      dream_world?: { front_default: string | null };
      [key: string]: unknown;
    };
  };
}

export interface PokemonSpecies {
  id: number;
  name: string;
  pokedex_numbers: { pokedex: PokeApiUrl; pokedex_number: number }[];
  flavor_text_entries: {
    flavor_text: string;
    language: PokeApiUrl;
    version: PokeApiUrl;
  }[];
  evolution_chain: { url: string };
  genera: { language: PokeApiUrl; genus: string }[];
  names: { language: PokeApiUrl; name: string }[];
}

export interface Generation {
  id: number;
  name: string;
  main_region: PokeApiUrl;
  pokemon_species: PokeApiUrl[];
  version_groups: PokeApiUrl[];
}

// Minimal subset of an evolution-detail entry — only the fields needed to
// determine the trigger/method for a species transition.
export interface EvolutionDetail {
  trigger: { name: string };
  version_group: { name: string; url: string };
  is_default: boolean;
  min_level: number | null;
  item: { name: string } | null;
  held_item: { name: string } | null;
  time_of_day: string;
  min_happiness: number | null;
  min_beauty: number | null;
  gender: number | null;
  known_move: { name: string } | null;
  known_move_type: { name: string } | null;
  location: { name: string } | null;
  min_affection: number | null;
  needs_overworld_rain: boolean | null;
  party_species: { name: string } | null;
  party_type: { name: string } | null;
  relative_physical_stats: number | null;
  trade_species: { name: string } | null;
  turn_upside_down: boolean | null;
  near_special_rock: boolean | null;
  min_damage_taken: number | null;
  base_form: { name: string; url: string } | null;
  // M14-d fix round (R3): the target-form counterpart to base_form --
  // present on details like Voltorb(base_form voltorb-hisui)->Electrode
  // (evolved_form electrode-hisui) or Rattata->Raticate's Alolan detail
  // (evolved_form raticate-alola even though base_form is also set there).
  // Some details (e.g. Marowak's Alolan detail) set only evolved_form with
  // base_form null, so both fields must be checked independently.
  evolved_form: { name: string; url: string } | null;
  // Legends: Arceus triggers (agile-style-move / strong-style-move) --
  // added M14-d. used_move is the specific move that must be used;
  // min_move_count is how many times. Live-confirmed on Stantler->Wyrdeer
  // (used_move psyshield-bash, min_move_count 20) and Qwilfish->Overqwil
  // (used_move barb-barrage, min_move_count 20).
  used_move: { name: string } | null;
  min_move_count: number | null;
  // Gen IX (Scarlet/Violet) triggers -- added M15-A4. Palafin(964)'s
  // level-up detail (min_level 38) also carries needs_multiplayer: true
  // (Bulbapedia "Palafin (Pokémon)": "while in a Union Circle group" --
  // live-confirmed against the cached evolution-chain data, evo-504.json).
  needs_multiplayer: boolean | null;
  // M15-A4 fix round (surfaced by the SV sweep, not the original brief):
  // Pawmo(922)->Pawmot(923), Bramblin(946)->Brambleghast(947) and
  // Rellor(953)->Rabsca(954) each carry a level-up detail with min_level
  // null but min_steps: 1000 -- Bulbapedia (each species' own page):
  // "evolves ... when leveled up while outside of its Poké Ball after the
  // player walks 1000 steps using the Let's Go! feature." Live-confirmed
  // against evo-484.json/evo-495.json/evo-499.json.
  min_steps: number | null;
}

export interface ChainLink {
  species: PokeApiUrl;
  evolution_details: EvolutionDetail[];
  evolves_to: ChainLink[];
}

export interface EvolutionChain {
  id: number;
  chain: ChainLink;
}

export interface Move {
  id: number;
  name: string;
  power: number | null;
  pp: number | null;
  accuracy: number | null;
  type: PokeApiUrl;
  damage_class: PokeApiUrl;
  effect_entries: { effect: string; language: PokeApiUrl }[];
}
