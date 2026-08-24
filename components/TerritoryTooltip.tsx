"use client";

import type { Claim } from "@/lib/types";
import { formatPounds, askingPrice, layerLabel, type HoverInfo } from "@/lib/map";

type Props = {
  hover: HoverInfo;
  claim?: Claim;
};

export default function TerritoryTooltip({ hover, claim }: Props) {
  const price = askingPrice(claim, hover.basePrice);

  return (
    <div
      className="pointer-events-none fixed z-40 max-w-[220px] rounded-sm border border-panel-border bg-panel/95 px-3 py-2 shadow-float backdrop-blur-sm animate-fade-in"
      style={{
        left: Math.min(hover.x + 14, typeof window !== "undefined" ? window.innerWidth - 230 : hover.x),
        top: Math.max(hover.y - 10, 8),
      }}
      role="tooltip"
    >
      <div className="font-display text-sm font-semibold tracking-wide text-ink uppercase">
        {hover.name}
      </div>
      <div className="mt-0.5 text-[11px] uppercase tracking-wider text-muted">
        {layerLabel(hover.layer)}
      </div>
      <div className="mt-1.5 font-mono text-xs text-cyan">
        {claim ? (
          <>
            <span className="text-muted">Owned by </span>
            <span className="text-ink">{claim.owner_name}</span>
            <span className="text-muted"> · </span>
            <span className="text-gold">{formatPounds(price)} to acquire</span>
          </>
        ) : (
          <>
            <span className="text-gold">{formatPounds(price)}</span>
            <span className="text-muted"> · </span>
            <span className="text-cyan">Available</span>
          </>
        )}
      </div>
    </div>
  );
}
