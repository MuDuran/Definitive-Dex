import { typeVar } from "@/lib/type-colors";

type TypeIconProps = {
  type?: string;
  size?: number;
};

const strokeProps = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  strokeWidth: 1.8
};

/** A small, decorative shorthand for a Pokémon type. */
export function TypeIcon({ type = "", size = 18 }: TypeIconProps) {
  const icon = type ? type : "none";

  return (
    <svg
      aria-hidden="true"
      className="shrink-0"
      focusable="false"
      height={size}
      viewBox="0 0 24 24"
      width={size}
      style={{ color: type ? typeVar(type) : "var(--color-ink-faint)" }}
    >
      {icon === "normal" && <circle {...strokeProps} cx="12" cy="12" r="5.5" />}
      {icon === "fighting" && <path {...strokeProps} d="M7 14h10M9 10h6M12 6v12" />}
      {icon === "flying" && <path {...strokeProps} d="M3.5 13.5c3.2-4.5 6.4-4.5 8.5 0 2.1-4.5 5.3-4.5 8.5 0" />}
      {icon === "poison" && <path {...strokeProps} d="M12 4.5s5 5.1 5 9a5 5 0 0 1-10 0c0-3.9 5-9 5-9Z" />}
      {icon === "ground" && <path {...strokeProps} d="M4 16.5h16M7 13h10M10 9.5h4" />}
      {icon === "rock" && <path {...strokeProps} d="m12 4 6.5 5.2-2.5 8.3H8L5.5 9.2 12 4Z" />}
      {icon === "bug" && <path {...strokeProps} d="M12 7v10M8 9 5.5 7.5M16 9l2.5-1.5M8 13H4.5M16 13h3.5M9 6l-1-2M15 6l1-2M8 17l-2 2M16 17l2 2M7.5 10.5a4.5 4.5 0 0 0 9 0v4a4.5 4.5 0 0 1-9 0v-4Z" />}
      {icon === "ghost" && <path {...strokeProps} d="M6.5 19V10a5.5 5.5 0 0 1 11 0v9l-2.7-1.8-2.8 1.8-2.8-1.8L6.5 19Z" />}
      {icon === "steel" && <path {...strokeProps} d="m12 3.8 6.5 2.5v5.2c0 4-2.7 7.1-6.5 8.7-3.8-1.6-6.5-4.7-6.5-8.7V6.3L12 3.8Z" />}
      {icon === "fire" && <path {...strokeProps} d="M12 3.8c1.9 3.1 5 4.6 5 9a5 5 0 1 1-10 0c0-2.2 1.2-4.2 3.1-5.8-.1 2 1.1 3 1.9 3.4.6-1.8.5-3.8 0-6.6Z" />}
      {icon === "water" && <path {...strokeProps} d="M3.5 12c2.8-3 5.7-3 8.5 0s5.7 3 8.5 0M3.5 17c2.8-3 5.7-3 8.5 0s5.7 3 8.5 0" />}
      {icon === "grass" && <path {...strokeProps} d="M12 20V8M12 14c-4.5 0-6.5-2.3-6.5-6.5C9.7 7.5 12 9.5 12 14ZM12 11c0-3.8 2-6 6.5-6.5C18.5 8.8 16.5 11 12 11Z" />}
      {icon === "electric" && <path {...strokeProps} d="m13.5 3.5-7 10h5l-1 7 7-10h-5l1-7Z" />}
      {icon === "psychic" && <><path {...strokeProps} d="M3.5 12s3.2-5 8.5-5 8.5 5 8.5 5-3.2 5-8.5 5-8.5-5-8.5-5Z" /><circle {...strokeProps} cx="12" cy="12" r="2.2" /></>}
      {icon === "ice" && <path {...strokeProps} d="M12 3.5v17M4.6 7.7l14.8 8.6M19.4 7.7 4.6 16.3M8.5 5.5 12 9l3.5-3.5M8.5 18.5 12 15l3.5 3.5" />}
      {icon === "dragon" && <path {...strokeProps} d="M5 17c2.2-5.5 5-8.5 9.5-8.5 2.1 0 3.5 1.1 4.5 2.5-2.4-.5-3.8.1-4.5 1.5 1.4.4 2.3 1.2 2.8 2.5-3.8-.8-6.5.4-8.5 3L5 17Z" />}
      {icon === "dark" && <path {...strokeProps} d="M18.5 5.5a7.8 7.8 0 1 0 0 13A7.8 7.8 0 0 1 18.5 5.5Z" />}
      {icon === "fairy" && <path {...strokeProps} d="m12 3 1.6 6.4L20 11l-6.4 1.6L12 19l-1.6-6.4L4 11l6.4-1.6L12 3ZM18.5 16l.6 2.4 2.4.6-2.4.6-.6 2.4-.6-2.4-2.4-.6 2.4-.6.6-2.4Z" />}
      {icon === "unknown" && <path {...strokeProps} d="M5 8h14v8H5zM8 12h8" />}
      {icon === "none" && <><circle {...strokeProps} cx="12" cy="12" r="7" /><path {...strokeProps} d="M8 12h8" /></>}
    </svg>
  );
}
