"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "./TypeBadge";
import { spriteForGame } from "@/lib/sprites";
import { resolveDex, type DexEntry } from "@/lib/dex";
import { gameQuery, type Game } from "@/lib/games";

// One dex entry: retro (game-accurate) sprite, this pokédex's entry
// number, name, types. `types` is resolved by the caller for the
// selected game's generation. The whole card links to the detail page,
// carrying the current `?game=` context along so the detail page
// resolves the same game/generation.
export function PokemonCard({
  entry,
  game,
  types
}: {
  entry: DexEntry;
  game: Game;
  types: string[];
}) {
  const sprite = spriteForGame(entry.id, game);
  const searchParams = useSearchParams();
  const activeDex = resolveDex(game, searchParams.get("dex"));
  const href = `/pokemon/${entry.id}${gameQuery(game, activeDex)}`;

  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-4 shadow-sm transition-shadow hover:border-brand hover:shadow-md"
    >
      <div className="screen flex h-24 w-24 items-center justify-center rounded-lg">
        {sprite ? (
          <Image
            src={sprite}
            alt={entry.name}
            width={96}
            height={96}
            className="h-20 w-20 object-contain"
          />
        ) : (
          <div className="h-20 w-20 rounded-full bg-sunken" />
        )}
      </div>
      <span className="font-mono text-xs text-ink-faint">
        #{String(entry.entryNumber).padStart(3, "0")}
      </span>
      <h3 className="text-sm font-semibold capitalize text-ink">
        {entry.name.replace(/-/g, " ")}
      </h3>
      <div className="flex flex-wrap justify-center gap-1">
        {types.map((type) => (
          <TypeBadge key={type} type={type} />
        ))}
      </div>
    </Link>
  );
}
