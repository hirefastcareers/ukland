"use client";

import type { MapMode } from "@/lib/map";

type Props = {
  mode: MapMode;
  onChange: (mode: MapMode) => void;
  showPrices: boolean;
  onTogglePrices: () => void;
};

const MODES: { id: MapMode; label: string; ready: boolean }[] = [
  { id: "map", label: "Map", ready: true },
  { id: "my_land", label: "My Land", ready: false },
  { id: "market", label: "Market", ready: false },
];

export default function MapLayerSelector({
  mode,
  onChange,
  showPrices,
  onTogglePrices,
}: Props) {
  return (
    <div className="flex flex-col gap-2">
      <div
        role="tablist"
        aria-label="Map mode"
        className="flex overflow-hidden rounded-sm border border-panel-border bg-panel/90 shadow-float backdrop-blur-md"
      >
        {MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            type="button"
            aria-selected={mode === m.id}
            aria-disabled={!m.ready}
            title={m.ready ? m.label : `${m.label} — coming soon`}
            onClick={() => m.ready && onChange(m.id)}
            className={`px-3 py-2 text-xs font-medium uppercase tracking-wider transition-colors ${
              mode === m.id
                ? "bg-land-hover text-cyan"
                : m.ready
                  ? "text-muted hover:text-ink"
                  : "cursor-not-allowed text-muted/40"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={showPrices}
        onClick={onTogglePrices}
        className={`rounded-sm border border-panel-border bg-panel/90 px-3 py-2 text-left text-xs uppercase tracking-wider shadow-float backdrop-blur-md transition-colors ${
          showPrices ? "text-gold" : "text-muted hover:text-ink"
        }`}
      >
        {showPrices ? "Prices on" : "Show prices"}
      </button>
    </div>
  );
}
