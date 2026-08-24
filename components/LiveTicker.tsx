"use client";

import { useEffect, useMemo, useState } from "react";
import type { Claim } from "@/lib/types";
import { formatPounds } from "@/lib/map";

type Props = {
  claims: Claim[];
};

/** Compact rotating live capsule — real claims only */
export default function LiveTicker({ claims }: Props) {
  const items = useMemo(() => {
    return [...claims]
      .sort((a, b) => +new Date(b.claimed_at) - +new Date(a.claimed_at))
      .slice(0, 12);
  }, [claims]);

  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (items.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % items.length);
    }, 4200);
    return () => window.clearInterval(id);
  }, [items.length]);

  if (items.length === 0) {
    return (
      <div className="pointer-events-none max-w-[420px] truncate border border-panel-border/60 bg-panel/60 px-3 py-1.5 text-[12px] text-muted backdrop-blur-sm">
        Be the first to own a place on the map.
      </div>
    );
  }

  const c = items[index % items.length];

  return (
    <div
      className="flex max-w-[min(440px,56vw)] items-center gap-2.5 border border-panel-border/60 bg-panel/70 px-3 py-1.5 backdrop-blur-sm"
      aria-live="polite"
      aria-label="Recent purchases"
    >
      <span className="flex shrink-0 items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-gold">
        <span
          className="inline-block h-1.5 w-1.5 rounded-full bg-gold animate-pulse"
          aria-hidden
        />
        Live
      </span>
      <span className="min-w-0 truncate text-[12px] text-muted">
        <span className="text-ink">{c.owner_name}</span>
        {" claimed "}
        <span className="text-ink">{c.name}</span>
        {" · "}
        <span className="text-gold">{formatPounds(c.price_paid)}</span>
      </span>
    </div>
  );
}
