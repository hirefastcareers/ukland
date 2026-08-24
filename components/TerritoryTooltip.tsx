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

    return (
      <div
        ref={localRef}
        className="pointer-events-none absolute left-0 top-0 z-40 max-w-[240px] border border-panel-border bg-panel/95 px-3 py-2 shadow-float backdrop-blur-sm will-change-transform"
        role="tooltip"
      >
        <div className="font-display text-sm font-semibold tracking-wide text-ink">
          {hover.name}
        </div>
        <div className="mt-0.5 text-[11px] tracking-wide text-muted">
          {layerLabel(hover.layer)}
        </div>
        <div className="mt-1.5 text-[12px]">
          {claim ? (
            <>
              <span className="text-muted">Owned by </span>
              <span className="text-ink">{claim.owner_name}</span>
              <span className="text-muted"> · </span>
              <span className="text-gold">{formatPounds(price)}</span>
            </>
          ) : (
            <>
              <span className="text-gold">{formatPounds(price)}</span>
              <span className="text-muted"> · Available</span>
            </>
          )}
        </div>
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
  const pad = 12;
  const offset = 16;
  const w = el.offsetWidth || 200;
  const h = el.offsetHeight || 72;
  const parent = el.offsetParent as HTMLElement | null;
  const vw = parent?.clientWidth ?? window.innerWidth;
  const vh = parent?.clientHeight ?? window.innerHeight;

  let left = x + offset;
  let top = y - h - 8;

  if (left + w + pad > vw) left = x - w - offset;
  if (left < pad) left = pad;
  if (top < pad) top = y + offset;
  if (top + h + pad > vh) top = Math.max(pad, vh - h - pad);

  el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
}
