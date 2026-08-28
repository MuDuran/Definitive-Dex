"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Link } from "@/i18n/routing";
import { TypeBadge } from "./TypeBadge";
import { spriteForGame } from "@/lib/sprites";
import type { DexEntry } from "@/lib/dex";
import type { Game } from "@/lib/games";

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
  const gameParam = searchParams.get("game");
  const href = `/pokemon/${entry.id}${gameParam ? `?game=${gameParam}` : ""}`;

  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 transition-colors hover:border-red-600/70 hover:bg-zinc-900"
    >
      {sprite ? (
        <Image
          src={sprite}
          alt={entry.name}
          width={96}
          height={96}
          className="h-24 w-24 object-contain"
        />
      ) : (
        <div className="h-24 w-24 rounded-full bg-zinc-800" />
      )}
      <span className="font-mono text-xs text-zinc-500">
        #{String(entry.entryNumber).padStart(3, "0")}
      </span>
      <h3 className="text-sm font-semibold capitalize text-white">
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
