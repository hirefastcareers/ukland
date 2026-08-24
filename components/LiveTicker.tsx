"use client";

import { useMemo } from "react";
import type { Claim } from "@/lib/types";
import { formatPounds } from "@/lib/map";

type Props = {
  claims: Claim[];
};

export default function LiveTicker({ claims }: Props) {
  const items = useMemo(() => {
    return [...claims]
      .sort((a, b) => +new Date(b.claimed_at) - +new Date(a.claimed_at))
      .slice(0, 10);
  }, [claims]);

  if (items.length === 0) {
    return (
      <div className="pointer-events-none max-w-[480px] truncate border border-panel-border/70 bg-panel/65 px-3 py-1.5 text-[12px] text-muted backdrop-blur-sm">
        Be the first to own a place on the map.
      </div>
    );
  }

  const line = items
    .map(
      (c) =>
        `${c.owner_name} bought ${c.name} · ${formatPounds(c.price_paid)}`
    )
    .join("   ·   ");

  return (
    <div
      className="max-w-[min(480px,58vw)] overflow-hidden border border-panel-border/70 bg-panel/65 backdrop-blur-sm"
      aria-live="polite"
      aria-label="Recent purchases"
    >
      <div className="ticker-track whitespace-nowrap px-3 py-1.5 text-[11px] tracking-wide text-muted">
        <span className="inline-block pr-16">{line}</span>
        <span className="inline-block pr-16" aria-hidden>
          {line}
        </span>
      </div>
    </div>
  );
}
