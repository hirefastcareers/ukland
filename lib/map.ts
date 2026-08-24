import type { Claim, Layer } from "@/lib/types";
import { STEAL_MULTIPLIER } from "@/lib/types";

export const MAP_COLORS = {
  ocean: "#0A0E17",
  land: "#1B2536",
  landHover: "#26334A",
  gold: "#C9A24B",
  cyan: "#3FC6C0",
  ink: "#EDEFF3",
  muted: "#8B94A7",
  outline: "#3A4A63",
  outlineStrong: "#5A6F8F",
  cityUnclaimed: "#3FC6C0",
} as const;

export type MapMode = "map" | "my_land" | "market";

export type SelectedTerritory = {
  code: string;
  layer: Layer;
  name: string;
  basePrice: number;
  region: string | null;
  population: number | null;
  gdp: number | null;
  iso3?: string | null;
};

export type HoverInfo = {
  code: string;
  layer: Layer;
  name: string;
  basePrice: number;
  x: number;
  y: number;
};

export type SearchHit = {
  code: string;
  layer: Layer;
  name: string;
  subtitle: string;
  center: [number, number];
  zoom: number;
  basePrice: number;
  population?: number | null;
  gdp?: number | null;
};

export function layerLabel(layer: Layer): string {
  if (layer === "country") return "Country";
  if (layer === "uk_district") return "UK District";
  return "City";
}

export function formatPounds(pence: number): string {
  const pounds = pence / 100;
  if (pounds >= 1000) {
    return `£${pounds.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
  }
  return `£${pounds.toLocaleString("en-GB", {
    minimumFractionDigits: pounds % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function askingPrice(claim: Claim | undefined, basePrice: number): number {
  return claim ? Math.round(claim.price_paid * STEAL_MULTIPLIER) : basePrice;
}

export function formatPopulation(n: number | null | undefined): string | null {
  if (!n) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return n.toLocaleString("en-GB");
}

export function formatGdp(n: number | null | undefined): string | null {
  if (!n) return null;
  if (n >= 1_000_000_000_000) return `$${(n / 1_000_000_000_000).toFixed(2)}T`;
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`;
  return `$${(n / 1_000_000).toFixed(0)}M`;
}

export function prefixForLayer(layer: Layer): string {
  if (layer === "country") return "co";
  if (layer === "uk_district") return "uk";
  return "ci";
}

export function globalCode(layer: Layer, localCode: string): string {
  return `${prefixForLayer(layer)}:${localCode}`;
}
