"use client";

type Props = {
  claimed: number;
  totalValuePence: number;
};

export default function MapLegend({ claimed, totalValuePence }: Props) {
  const value = (totalValuePence / 100).toLocaleString("en-GB", {
    maximumFractionDigits: 0,
  });

  return (
    <div className="rounded-sm border border-panel-border bg-panel/90 px-3 py-2 shadow-float backdrop-blur-md">
      <div className="flex items-center gap-4 text-xs">
        <div>
          <div className="text-[10px] uppercase tracking-[0.12em] text-muted">Claimed</div>
          <div className="font-mono text-ink">{claimed.toLocaleString("en-GB")}</div>
        </div>
        <div className="h-6 w-px bg-panel-border" />
        <div>
          <div className="text-[10px] uppercase tracking-[0.12em] text-muted">Total value</div>
          <div className="font-mono text-gold">£{value}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-[1px] bg-land ring-1 ring-panel-border" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-[1px] bg-gold" />
          Owned
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-[1px] bg-cyan" />
          City
        </span>
      </div>
    </div>
  );
}
