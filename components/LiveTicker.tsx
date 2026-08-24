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
      .slice(0, 12);
  }, [claims]);

  if (items.length === 0) {
    return (
      <div className="pointer-events-none max-w-[520px] truncate rounded-sm border border-panel-border/80 bg-panel/70 px-3 py-1.5 text-xs text-muted backdrop-blur-sm">
        No activity yet — be the first to claim something.
      </div>
    );
  }

  const line = items
    .map((c) => `${c.owner_name} claimed ${c.name} for ${formatPounds(c.price_paid)}`)
    .join("  ·  ");

  return (
    <div
      className="max-w-[min(520px,70vw)] overflow-hidden rounded-sm border border-panel-border/80 bg-panel/70 backdrop-blur-sm"
      aria-live="polite"
      aria-label="Recent claims"
    >
      <div className="ticker-track whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-muted">
        <span className="inline-block pr-12">{line}</span>
        <span className="inline-block pr-12" aria-hidden>
          {line}
        </span>
      </div>
    </div>
  );
}
