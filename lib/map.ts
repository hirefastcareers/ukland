import type { Claim, Layer } from "@/lib/types";
import { STEAL_MULTIPLIER } from "@/lib/types";

/** Cartographic palette — premium digital atlas */
export const MAP_COLORS = {
  ocean: "#0A0E17",
  oceanDeep: "#070A10",
  oceanShelf: "#0E1520",
  land: "#1A2332",
  landHover: "#2E3F56",
  landSelected: "#354860",
  landDeep: "#141C28",
  gold: "#C9A24B",
  goldSoft: "#A8893E",
  accent: "#5B9A94",
  cyan: "#5B9A94",
  cyanBright: "#6AAEA7",
  ink: "#E8EBF0",
  muted: "#8B94A7",
  outline: "#3A4D66",
  outlineStrong: "#5C7290",
  outlineCoast: "#4A607A",
  outlineOwned: "#C9A24B",
  cityUnclaimed: "#9EB0C4",
  cityHover: "#E8EBF0",
  citySelected: "#C9A24B",
} as const;

/** Curated owner colours — distinct, non-neon, readable on dark land */
export const OWNER_PALETTE = [
  "#C9A24B", // gold
  "#4A9B94", // teal
  "#6B8F71", // sage
  "#C47A4A", // terracotta
  "#5B7FA6", // steel blue
  "#A67C52", // walnut
  "#8B6BB0", // muted violet
  "#B85C6A", // rose
  "#7A9B5C", // olive
  "#4F7CAC", // slate blue
] as const;

export function colorForOwner(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return OWNER_PALETTE[hash % OWNER_PALETTE.length];
}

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
  region: string | null;
  x: number;
  y: number;
};

export type LngLatBounds = [[number, number], [number, number]];

export type SearchHit = {
  code: string;
  layer: Layer;
  name: string;
  subtitle: string;
  /** Geographic context for panel/tooltip (country name, UK nation, etc.) */
  region?: string | null;
  center: [number, number];
  zoom: number;
  bounds?: LngLatBounds | null;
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

/** Compact map overlay prices: £850 · £1.2K · £12K */
export function formatCompactPrice(pence: number): string {
  const pounds = pence / 100;
  if (pounds >= 10_000) {
    return `£${Math.round(pounds / 1000)}K`;
  }
  if (pounds >= 1000) {
    const k = pounds / 1000;
    const rounded = Math.round(k * 10) / 10;
    return `£${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)}K`;
  }
  return `£${Math.round(pounds)}`;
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

export function parseGlobalCode(
  code: string
): { layer: Layer; local: string } | null {
  if (code.startsWith("co:")) return { layer: "country", local: code.slice(3) };
  if (code.startsWith("uk:")) return { layer: "uk_district", local: code.slice(3) };
  if (code.startsWith("ci:")) return { layer: "city", local: code.slice(3) };
  return null;
}

export function sourceForLayer(layer: Layer): string {
  if (layer === "country") return "countries";
  if (layer === "uk_district") return "uk";
  return "cities";
}

export function boundsOf(feature: GeoJSON.Feature): LngLatBounds | null {
  const g = feature.geometry;
  if (!g) return null;
  if (g.type === "Point") {
    const [x, y] = g.coordinates;
    return [
      [x, y],
      [x, y],
    ];
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const walk = (coords: unknown): void => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const x = coords[0] as number;
      const y = coords[1] as number;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      return;
    }
    for (const c of coords) walk(c);
  };
  walk((g as GeoJSON.Polygon | GeoJSON.MultiPolygon).coordinates);
  if (!Number.isFinite(minX)) return null;
  return [
    [minX, minY],
    [maxX, maxY],
  ];
}

/** Bbox centre — more stable than vertex average for irregular polygons */
export function centerOfBounds(b: LngLatBounds): [number, number] {
  return [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2];
}

/** MapLibre expression for compact £ prices on the map */
export function priceLabelExpression(): unknown[] {
  return [
    "case",
    [">=", ["get", "price_pence"], 1_000_000],
    [
      "concat",
      "£",
      ["to-string", ["round", ["/", ["get", "price_pence"], 100_000]]],
      "K",
    ],
    [">=", ["get", "price_pence"], 100_000],
    [
      "concat",
      "£",
      [
        "to-string",
        [
          "/",
          ["round", ["*", ["/", ["get", "price_pence"], 100_000], 10]],
          10,
        ],
      ],
      "K",
    ],
    ["concat", "£", ["to-string", ["round", ["/", ["get", "price_pence"], 100]]]],
  ];
}
