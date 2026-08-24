"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl, { Map as MLMap, MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Claim, Layer } from "@/lib/types";
import { STEAL_MULTIPLIER } from "@/lib/types";
import ClaimPanel from "./ClaimPanel";

const UNCLAIMED_COUNTRY = "#EADFC0";
const UNCLAIMED_UK = "#E4D6B0";
const OUTLINE = "#1C2B33";
const CITY_DOT = "#D9622B";

type Selected = {
  code: string; // globally unique, e.g. "co:FRA"
  layer: Layer;
  name: string;
  basePrice: number;
  trivia: string | null; // e.g. "GDP: $3.03T" or "Population: 68,265,209"
};

type Props = {
  claims: Record<string, Claim>; // keyed by global code
};

export default function WorldMap({ claims }: Props) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);

  const claimsRef = useRef(claims);
  claimsRef.current = claims;

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {},
        layers: [],
        glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
      },
      center: [10, 30],
      zoom: 1.8,
      minZoom: 1.2,
      maxZoom: 12,
    });
    mapRef.current = map;

    map.on("load", () => {
      // --- Countries (world, minus UK) ---
      map.addSource("countries", {
        type: "geojson",
        data: "/data/countries.geojson",
        promoteId: "code",
      });
      map.addLayer({
        id: "countries-fill",
        type: "fill",
        source: "countries",
        paint: { "fill-color": UNCLAIMED_COUNTRY, "fill-opacity": 0.85 },
      });
      map.addLayer({
        id: "countries-outline",
        type: "line",
        source: "countries",
        paint: { "line-color": OUTLINE, "line-width": 0.5 },
      });
      map.addLayer({
        id: "countries-hover",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": "#D9622B",
          "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.35, 0],
        },
      });

      // --- UK districts (replaces the UK country polygon at this zoom) ---
      map.addSource("uk", {
        type: "geojson",
        data: "/data/towns.geojson",
        promoteId: "code",
      });
      map.addLayer({
        id: "uk-fill",
        type: "fill",
        source: "uk",
        paint: { "fill-color": UNCLAIMED_UK, "fill-opacity": 0.85 },
      });
      map.addLayer({
        id: "uk-outline",
        type: "line",
        source: "uk",
        paint: { "line-color": OUTLINE, "line-width": 0.4 },
      });
      map.addLayer({
        id: "uk-hover",
        type: "fill",
        source: "uk",
        paint: {
          "fill-color": "#D9622B",
          "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.35, 0],
        },
      });

      // --- Major cities (points, all layers zoom in on top) ---
      map.addSource("cities", {
        type: "geojson",
        data: "/data/cities.geojson",
        promoteId: "code",
      });
      map.addLayer({
        id: "cities-dot",
        type: "circle",
        source: "cities",
        paint: {
          "circle-radius": [
            "interpolate", ["linear"], ["zoom"],
            2, 1.5,
            6, 3,
            10, 7,
          ],
          "circle-color": CITY_DOT,
          "circle-stroke-color": OUTLINE,
          "circle-stroke-width": 1,
        },
      });

      // Hover cursor + hover-state for both polygon layers
      ["countries-fill", "uk-fill", "cities-dot"].forEach((layerId) => {
        let hoveredId: string | number | null = null;
        const hoverLayer = layerId === "cities-dot" ? null : layerId.replace("-fill", "-hover");
        const sourceId = layerId === "cities-dot" ? "cities" : layerId.replace("-fill", "");

        map.on("mousemove", layerId, (e) => {
          map.getCanvas().style.cursor = "pointer";
          if (!hoverLayer || !e.features?.length) return;
          const f = e.features[0];
          if (hoveredId !== null && hoveredId !== f.id) {
            map.setFeatureState({ source: sourceId, id: hoveredId }, { hover: false });
          }
          hoveredId = f.id ?? null;
          if (hoveredId !== null) {
            map.setFeatureState({ source: sourceId, id: hoveredId }, { hover: true });
          }
        });
        map.on("mouseleave", layerId, () => {
          map.getCanvas().style.cursor = "";
          if (hoverLayer && hoveredId !== null) {
            map.setFeatureState({ source: sourceId, id: hoveredId }, { hover: false });
          }
          hoveredId = null;
        });
      });

      // Click handling — cities sit on top of countries/districts, so
      // query cities first and only fall through to the polygon below
      // if there's no city pin at that exact point.
      map.on("click", (e) => {
        const cityHit = map.queryRenderedFeatures(e.point, { layers: ["cities-dot"] });
        if (cityHit.length) {
          selectFeature(cityHit[0], "city", "ci");
          return;
        }
        const ukHit = map.queryRenderedFeatures(e.point, { layers: ["uk-fill"] });
        if (ukHit.length) {
          selectFeature(ukHit[0], "uk_district", "uk");
          return;
        }
        const countryHit = map.queryRenderedFeatures(e.point, { layers: ["countries-fill"] });
        if (countryHit.length) {
          selectFeature(countryHit[0], "country", "co");
        }
      });

      function selectFeature(f: MapGeoJSONFeature, layer: Layer, prefix: string) {
        const p = f.properties as {
          code: string;
          name: string;
          price_pence: number;
          gdp?: number;
          population?: number;
        };
        setSelected({
          code: `${prefix}:${p.code}`,
          layer,
          name: p.name,
          basePrice: p.price_pence,
          trivia: layer === "country" ? formatTrivia("GDP", p.gdp) : formatTrivia("Population", p.population),
        });
      }

      repaintClaims(map, claimsRef.current);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    repaintClaims(map, claims);
  }, [claims]);

  const activeClaim = selected ? claims[selected.code] : undefined;
  const askingPrice = activeClaim
    ? Math.round(activeClaim.price_paid * STEAL_MULTIPLIER)
    : selected?.basePrice ?? 100;

  return (
    <div className="relative w-full h-full">
      <div ref={mapContainer} className="w-full h-full" />
      {selected && (
        <ClaimPanel
          code={selected.code}
          layer={selected.layer}
          name={selected.name}
          country={layerLabel(selected.layer)}
          trivia={selected.trivia}
          currentOwner={activeClaim?.owner_name ?? null}
          askingPricePence={askingPrice}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function layerLabel(layer: Layer) {
  if (layer === "country") return "Country";
  if (layer === "uk_district") return "UK District";
  return "City";
}

function formatTrivia(label: string, value?: number): string | null {
  if (!value) return null;
  if (label === "GDP") {
    if (value >= 1_000_000_000_000) return `GDP: $${(value / 1_000_000_000_000).toFixed(2)}T`;
    if (value >= 1_000_000_000) return `GDP: $${(value / 1_000_000_000).toFixed(1)}B`;
    return `GDP: $${(value / 1_000_000).toFixed(0)}M`;
  }
  return `Population: ${value.toLocaleString()}`;
}

function repaintClaims(map: MLMap, claims: Record<string, Claim>) {
  const byLayer: Record<Layer, { source: string; layerId: string; prefix: string; fallback: string }> = {
    country: { source: "countries", layerId: "countries-fill", prefix: "co:", fallback: UNCLAIMED_COUNTRY },
    uk_district: { source: "uk", layerId: "uk-fill", prefix: "uk:", fallback: UNCLAIMED_UK },
    city: { source: "cities", layerId: "cities-dot", prefix: "ci:", fallback: CITY_DOT },
  };

  (Object.keys(byLayer) as Layer[]).forEach((layer) => {
    const { layerId, prefix, fallback } = byLayer[layer];
    const matchExpr: any[] = ["match", ["get", "code"]];
    let any = false;
    Object.values(claims).forEach((c) => {
      if (c.code.startsWith(prefix)) {
        matchExpr.push(c.code.slice(prefix.length), c.color);
        any = true;
      }
    });
    matchExpr.push(fallback);
    if (map.getLayer(layerId)) {
      const paintProp = layer === "city" ? "circle-color" : "fill-color";
      map.setPaintProperty(layerId, paintProp, any ? matchExpr : fallback);
    }
  });
}
