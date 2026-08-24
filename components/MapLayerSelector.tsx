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
  { id: "my_land", label: "My Land", ready: true },
  { id: "market", label: "Market", ready: false },
];

export default function MapLayerSelector({
  mode,
  onChange,
  showPrices,
  onTogglePrices,
}: Props) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="tablist"
        aria-label="Map view"
        className="flex overflow-hidden border border-panel-border bg-panel/90 shadow-float backdrop-blur-md"
      >
        {MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            type="button"
            aria-selected={mode === m.id}
            aria-disabled={!m.ready}
            title={
              m.ready
                ? m.label
                : `${m.label} — coming soon`
            }
            onClick={() => {
              if (m.ready) onChange(m.id);
            }}
            className={`min-h-[36px] px-2.5 py-2 text-[11px] font-medium uppercase tracking-[0.08em] transition-colors sm:px-3 ${
              mode === m.id
                ? "bg-land-hover text-gold"
                : m.ready
                  ? "text-muted hover:text-ink"
                  : "cursor-not-allowed text-muted/35"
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
        className={`min-h-[36px] border border-panel-border bg-panel/90 px-3 py-2 text-left text-[11px] uppercase tracking-[0.08em] shadow-float backdrop-blur-md transition-colors ${
          showPrices ? "text-gold" : "text-muted hover:text-ink"
        }`}
      >
        {showPrices ? "Hide prices" : "Show prices"}
      </button>
    </div>
  );
}
