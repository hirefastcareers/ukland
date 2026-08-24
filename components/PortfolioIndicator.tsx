"use client";

/**
 * Future-ready portfolio chip. No auth yet — only render when real
 * portfolio stats are provided by a parent that knows the current user.
 */
type Props = {
  territoryCount?: number;
  investedPence?: number;
};

export default function PortfolioIndicator({ territoryCount, investedPence }: Props) {
  if (territoryCount == null || investedPence == null) return null;

  const pounds = (investedPence / 100).toLocaleString("en-GB", {
    maximumFractionDigits: 0,
  });

  return (
    <div className="rounded-sm border border-panel-border bg-panel/90 px-3 py-2 shadow-float backdrop-blur-md">
      <div className="text-[10px] uppercase tracking-[0.14em] text-gold">Your land</div>
      <div className="mt-0.5 text-sm text-ink">
        {territoryCount} territor{territoryCount === 1 ? "y" : "ies"}
      </div>
      <div className="font-mono text-xs text-muted">£{pounds} invested</div>
    </div>
  );
}
