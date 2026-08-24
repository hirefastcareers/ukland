"use client";

/**
 * Future-ready portfolio chip. Renders only when real user portfolio
 * stats are supplied — never fabricate ownership numbers.
 */
type Props = {
  territoryCount?: number;
  investedPence?: number;
};

export default function PortfolioIndicator({
  territoryCount,
  investedPence,
}: Props) {
  if (territoryCount == null || investedPence == null) return null;

  const pounds = (investedPence / 100).toLocaleString("en-GB", {
    maximumFractionDigits: 0,
  });

  return (
    <div className="border border-panel-border bg-panel/90 px-3 py-2 shadow-float backdrop-blur-md">
      <div className="text-[10px] uppercase tracking-[0.14em] text-gold">
        My land
      </div>
      <div className="mt-0.5 text-sm text-ink">
        {territoryCount}{" "}
        {territoryCount === 1 ? "property" : "properties"}
      </div>
      <div className="text-[12px] text-muted">£{pounds} invested</div>
    </div>
  );
}
