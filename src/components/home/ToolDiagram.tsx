import Image from "next/image";

/** Local Pokémon artwork used as a decorative cue for each tool card. */
export type ToolDiagramKind = "pokemon" | "games" | "moves" | "weakness";

const moveCategories = ["physical", "special", "status"] as const;

export function ToolDiagram({ kind }: { kind: ToolDiagramKind }) {
  if (kind === "pokemon") {
    return (
      <Image
        src="/pokedex-devices/frlg.png"
        alt=""
        width={56}
        height={56}
        sizes="(max-width: 639px) 48px, 56px"
        className="h-12 w-12 object-contain sm:h-14 sm:w-14"
      />
    );
  }

  if (kind === "games") {
    return (
      <span className="relative block h-10 w-10 sm:h-12 sm:w-12">
        <Image
          src="/game-covers/leafgreen.png"
          alt=""
          width={40}
          height={40}
          sizes="(max-width: 639px) 40px, 48px"
          className="absolute left-0 top-1 h-9 w-7 -rotate-6 rounded-sm object-contain shadow-sm sm:h-11 sm:w-8"
        />
        <Image
          src="/game-covers/firered.png"
          alt=""
          width={40}
          height={40}
          sizes="(max-width: 639px) 40px, 48px"
          className="absolute right-0 top-0 h-9 w-7 rotate-6 rounded-sm object-contain shadow-sm sm:h-11 sm:w-8"
        />
      </span>
    );
  }

  if (kind === "moves") {
    return (
      <span className="relative block h-12 w-12 sm:h-14 sm:w-14">
        {moveCategories.map((category, index) => (
          <span
            key={category}
            className={`absolute grid h-5 w-5 place-items-center rounded-full sm:h-[22px] sm:w-[22px] ${
              ["bg-rose-600", "bg-blue-600", "bg-slate-600"][index]
            } ${
              index === 0
                ? "left-1/2 top-0 -translate-x-1/2"
                : index === 1
                  ? "bottom-0 left-0"
                  : "bottom-0 right-0"
            }`}
          >
            <Image
              src={`/category-icons/${category}.png`}
              alt=""
              width={16}
              height={16}
              sizes="16px"
              className="h-4 w-4 object-contain"
            />
          </span>
        ))}
      </span>
    );
  }

  return (
    <span className="relative block h-12 w-12 sm:h-14 sm:w-14">
      {([
        ["fire", "bg-orange-500"],
        ["water", "bg-sky-500"],
        ["grass", "bg-green-600"]
      ] as const).map(([type, color]) => (
        <span
          key={type}
          className={`absolute grid h-5 w-5 place-items-center rounded-full sm:h-[22px] sm:w-[22px] ${color} ${
            type === "fire"
              ? "left-1/2 top-0 -translate-x-1/2"
              : type === "water"
                ? "bottom-0 left-0"
                : "bottom-0 right-0"
          }`}
        >
          <Image
            src={`/type-icons/${type}.png`}
            alt=""
            width={16}
            height={16}
            sizes="16px"
            className="h-4 w-4 object-contain"
          />
        </span>
      ))}
    </span>
  );
}
