export type Layer = "country" | "uk_district" | "city";

export type Claim = {
  code: string; // globally unique across all layers, e.g. "co:FRA", "uk:E06000001", "ci:London-GBR"
  layer: Layer;
  name: string;
  owner_name: string;
  owner_link: string | null;
  price_paid: number; // in pence
  color: string; // hex, used to paint the polygon/marker
  claimed_at: string;
};

// Base price tiers by population/prominence would live here eventually.
// For now: everything starts at a flat base price and the 1.5x steal-rule
// takes over from there.
export const BASE_PRICE_PENCE = 500; // £5.00 fallback if a code has no tiered price yet
export const STEAL_MULTIPLIER = 1.5;
