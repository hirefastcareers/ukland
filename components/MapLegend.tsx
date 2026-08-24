"use client";

import { formatPounds, MAP_COLORS } from "@/lib/map";

type Props = {
  claimed: number;
  totalValuePence: number;
};

export default function MapLegend({ claimed, totalValuePence }: Props) {
  return (
    <div className="border border-panel-border bg-panel/90 px-3 py-2 shadow-float backdrop-blur-md">
      <div className="flex items-center gap-3.5 text-[12px]">
        <div>
          <div className="text-[10px] uppercase tracking-[0.12em] text-muted">
            Claimed
          </div>
          <div className="mt-0.5 text-ink">{claimed.toLocaleString("en-GB")}</div>
        </div>
        <div className="h-7 w-px bg-panel-border" aria-hidden />
        <div>
          <div className="text-[10px] uppercase tracking-[0.12em] text-muted">
            Market value
          </div>
          <div className="mt-0.5 text-gold">
            {formatPounds(totalValuePence)}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 ring-1 ring-panel-border"
            style={{ background: MAP_COLORS.land }}
            aria-hidden
          />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2"
            style={{ background: MAP_COLORS.gold }}
            aria-hidden
          />
          Owned
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: MAP_COLORS.cityUnclaimed }}
            aria-hidden
          />
          City
        </span>
      </div>
    </div>
  );
}
