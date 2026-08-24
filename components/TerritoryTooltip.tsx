"use client";

import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import type { Claim } from "@/lib/types";
import {
  formatPounds,
  askingPrice,
  layerLabel,
  type HoverInfo,
} from "@/lib/map";

type Props = {
  hover: HoverInfo;
  claim?: Claim;
};

/**
 * Position updates via DOM (no React re-render on every mousemove).
 * Parent should only remount/update `hover` when the territory changes.
 */
const TerritoryTooltip = forwardRef<HTMLDivElement, Props>(
  function TerritoryTooltip({ hover, claim }, ref) {
    const localRef = useRef<HTMLDivElement>(null);
    const price = askingPrice(claim, hover.basePrice);

    useImperativeHandle(ref, () => localRef.current as HTMLDivElement);

    useLayoutEffect(() => {
      const el = localRef.current;
      if (!el) return;
      positionTooltip(el, hover.x, hover.y);
    }, [hover.x, hover.y, hover.code]);

    const context =
      hover.layer === "country"
        ? layerLabel(hover.layer)
        : [layerLabel(hover.layer), hover.region].filter(Boolean).join(" · ");

    return (
      <div
        ref={localRef}
        className="pointer-events-none absolute left-0 top-0 z-40 max-w-[250px] border border-panel-border/90 bg-panel/95 px-3 py-2 shadow-float backdrop-blur-sm will-change-transform"
        role="tooltip"
      >
        <div className="font-display text-[13px] font-semibold uppercase tracking-[0.04em] text-ink">
          {hover.name}
        </div>
        <div className="mt-0.5 text-[11px] text-muted">{context}</div>
        {claim ? (
          <div className="mt-1.5 space-y-0.5">
            <div className="text-[12px] text-ink">
              <span className="text-muted">Owned by </span>
              {claim.owner_name}
            </div>
            <div className="text-[12px] font-medium text-gold">
              {formatPounds(price)}{" "}
              <span className="font-normal tracking-wide text-muted">
                TO ACQUIRE
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-1.5 space-y-0.5">
            <div className="text-[13px] font-medium text-gold">
              {formatPounds(price)}
            </div>
            <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-accent">
              Available
            </div>
          </div>
        )}
      </div>
    );
  }
);

export default TerritoryTooltip;

/** Imperative position sync — used by WorldMap on mousemove without setState */
export function positionTooltip(
  el: HTMLElement,
  x: number,
  y: number
): void {
  const pad = 10;
  const gap = 18;
  const w = el.offsetWidth || 200;
  const h = el.offsetHeight || 80;
  const parent = el.offsetParent as HTMLElement | null;
  const vw = parent?.clientWidth ?? window.innerWidth;
  const vh = parent?.clientHeight ?? window.innerHeight;

  // Prefer above-right of cursor so the territory stays visible
  let left = x + gap;
  let top = y - h - 10;

  if (left + w + pad > vw) left = x - w - gap;
  if (left < pad) left = Math.min(pad, vw - w - pad);
  if (top < pad) top = y + gap;
  if (top + h + pad > vh) top = Math.max(pad, vh - h - pad);
  if (left + w + pad > vw) left = Math.max(pad, vw - w - pad);

  el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
}
