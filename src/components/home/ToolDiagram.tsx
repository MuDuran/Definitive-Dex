/**
 * The four tool cues. Each is a small, flat diagram drawn inline (no asset
 * download, no icon dependency) so a visitor can tell the four panels apart
 * at a glance without reading. Purely decorative: every panel's own title and
 * description carry the meaning, so the diagrams are hidden from assistive
 * technology by their wrapper.
 */
export type ToolDiagramKind = "pokemon" | "games" | "moves" | "weakness";

const STROKE = "var(--color-guide-shell)";
const INK = "var(--color-bezel)";

export function ToolDiagram({ kind }: { kind: ToolDiagramKind }) {
  return (
    <svg
      viewBox="0 0 40 40"
      role="presentation"
      focusable="false"
      className="h-8 w-8 sm:h-9 sm:w-9"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "pokemon" && (
        /* Catalog grid: nine numbered cells, the first one filled. */
        <g strokeWidth="2.4">
          {[4, 15, 26].map((y) =>
            [4, 15, 26].map((x) => (
              <rect
                key={`${x}-${y}`}
                x={x}
                y={y}
                width="10"
                height="10"
                rx="2.5"
                stroke={x === 4 && y === 4 ? STROKE : INK}
                fill={x === 4 && y === 4 ? STROKE : "none"}
                opacity={x === 4 && y === 4 ? 1 : 0.45}
              />
            ))
          )}
        </g>
      )}

      {kind === "games" && (
        /* Two stacked cartridges, the front one notched. */
        <g strokeWidth="2.4">
          <rect
            x="12"
            y="4"
            width="24"
            height="21"
            rx="3"
            stroke={INK}
            opacity="0.4"
          />
          <rect x="4" y="13" width="24" height="23" rx="3" stroke={STROKE} />
          <path d="M11 13v6h10v-6" stroke={STROKE} />
          <path d="M9 30h14" stroke={STROKE} opacity="0.6" />
        </g>
      )}

      {kind === "moves" && (
        /* Impact trace: a rising stroke that branches into an arrow head. */
        <g strokeWidth="2.6">
          <path d="M4 30l8-9 6 6 8-14" stroke={INK} opacity="0.45" />
          <path d="M26 13h8v8" stroke={STROKE} />
          <path d="M34 13L22 25" stroke={STROKE} />
          <circle cx="7" cy="33" r="2.6" fill={STROKE} stroke="none" />
        </g>
      )}

      {kind === "weakness" && (
        /* Matchup matrix: axes plus the highlighted cell a chart is read for. */
        <g strokeWidth="2.4">
          <path d="M6 4v30h30" stroke={INK} opacity="0.45" />
          <rect x="11" y="9" width="8" height="8" rx="1.5" stroke={INK} opacity="0.35" />
          <rect x="23" y="9" width="8" height="8" rx="1.5" stroke={STROKE} fill={STROKE} />
          <rect x="11" y="21" width="8" height="8" rx="1.5" stroke={STROKE} />
          <rect x="23" y="21" width="8" height="8" rx="1.5" stroke={INK} opacity="0.35" />
        </g>
      )}
    </svg>
  );
}
