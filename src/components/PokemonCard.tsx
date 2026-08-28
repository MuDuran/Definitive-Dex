import Image from "next/image";
import { TypeBadge } from "./TypeBadge";
import { regionalNumber } from "@/lib/regions";
import type { DexEntry } from "@/lib/dex";
import type { Region } from "@/lib/games";

// One dex entry: retro (Gen-1 style) sprite, regional dex number, name, types.
// `types` is resolved by the caller for the selected game's generation.
export function PokemonCard({
  entry,
  region,
  types
}: {
  entry: DexEntry;
  region: Region;
  types: string[];
}) {
  const number = regionalNumber(entry.id, region);

  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 transition-colors hover:border-zinc-600">
      {entry.sprite ? (
        <Image
          src={entry.sprite}
          alt={entry.name}
          width={96}
          height={96}
          className="h-24 w-24 object-contain"
        />
      ) : (
        <div className="h-24 w-24 rounded-full bg-zinc-800" />
      )}
      <span className="font-mono text-xs text-zinc-500">
        #{String(number).padStart(3, "0")}
      </span>
      <h3 className="text-sm font-semibold capitalize text-white">
        {entry.name.replace(/-/g, " ")}
      </h3>
      <div className="flex flex-wrap justify-center gap-1">
        {types.map((type) => (
          <TypeBadge key={type} type={type} />
        ))}
      </div>
    </div>
  );
}
