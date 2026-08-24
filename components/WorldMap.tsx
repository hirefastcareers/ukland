"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import maplibregl, { Map as MLMap, MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Claim, Layer } from "@/lib/types";
import {
  MAP_COLORS,
  globalCode,
  type HoverInfo,
  type SearchHit,
  type SelectedTerritory,
} from "@/lib/map";
import PropertyPanel from "./PropertyPanel";
import TerritoryTooltip from "./TerritoryTooltip";

type Props = {
  claims: Record<string, Claim>;
  showPrices: boolean;
  highlightCode: string | null;
  flyToRequest: SearchHit | null;
  onSearchIndex: (index: SearchHit[]) => void;
  onMapReady: (api: {
    zoomIn: () => void;
    zoomOut: () => void;
    reset: () => void;
  }) => void;
};

type GeoProps = {
  code: string;
  name: string;
  price_pence: number;
  gdp?: number;
  population?: number;
  country?: string;
  iso3?: string;
};

const MAJOR_COUNTRIES = [
  "USA", "CHN", "IND", "BRA", "RUS", "JPN", "DEU", "FRA", "ITA", "CAN",
  "AUS", "MEX", "IDN", "TUR", "SAU", "KOR", "ESP", "ARG", "ZAF", "EGY",
  "NGA", "PAK", "BGD", "PHL", "VNM", "THA", "POL", "UKR", "IRN", "IRQ",
  "COL", "PER", "CHL", "MYS", "SWE", "NOR", "FIN", "DNK", "NLD", "BEL",
  "CHE", "AUT", "PRT", "GRC", "IRL", "NZL", "ISR", "ARE", "SGP",
];

export default function WorldMap({
  claims,
  showPrices,
  highlightCode,
  flyToRequest,
  onSearchIndex,
  onMapReady,
}: Props) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const claimsRef = useRef(claims);
  claimsRef.current = claims;
  const showPricesRef = useRef(showPrices);
  showPricesRef.current = showPrices;
  const selectedStateRef = useRef<{ source: string; id: string } | null>(null);
  const hoveredRef = useRef<{ source: string; id: string | number } | null>(null);
  const flySeq = useRef(0);

  const [selected, setSelected] = useState<SelectedTerritory | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [confirmBanner, setConfirmBanner] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const setSelectedState = useCallback((code: string | null) => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    if (selectedStateRef.current) {
      try {
        map.setFeatureState(selectedStateRef.current, { selected: false });
      } catch {
        /* ignore */
      }
      selectedStateRef.current = null;
    }
    if (!code) return;
    const parsed = parseGlobalCode(code);
    if (!parsed) return;
    const source = sourceForLayer(parsed.layer);
    selectedStateRef.current = { source, id: parsed.local };
    try {
      map.setFeatureState({ source, id: parsed.local }, { selected: true });
    } catch {
      /* feature may not be in source yet */
    }
  }, []);

  const selectFromFeature = useCallback(
    (f: MapGeoJSONFeature, layer: Layer) => {
      const p = f.properties as GeoProps;
      const code = globalCode(layer, p.code);
      setSelected({
        code,
        layer,
        name: p.name,
        basePrice: p.price_pence,
        region: p.country ?? null,
        population: p.population ?? null,
        gdp: p.gdp ?? null,
        iso3: p.iso3 ?? null,
      });
      setSelectedState(code);
      setHover(null);
    },
    [setSelectedState]
  );

  const selectFromHit = useCallback(
    (hit: SearchHit) => {
      setSelected({
        code: hit.code,
        layer: hit.layer,
        name: hit.name,
        basePrice: hit.basePrice,
        region: hit.subtitle === "Country" ? null : hit.subtitle,
        population: hit.population ?? null,
        gdp: hit.gdp ?? null,
      });
      setSelectedState(hit.code);
      setHover(null);
    },
    [setSelectedState]
  );

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
        sources: {},
        layers: [
          {
            id: "background",
            type: "background",
            paint: { "background-color": MAP_COLORS.ocean },
          },
        ],
      },
      center: [8, 28],
      zoom: 1.65,
      minZoom: 1.1,
      maxZoom: 12,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
    });
    mapRef.current = map;

    map.on("load", () => {
      map.addSource("countries", {
        type: "geojson",
        data: "/data/countries.geojson",
        promoteId: "code",
      });
      map.addSource("uk", {
        type: "geojson",
        data: "/data/towns.geojson",
        promoteId: "code",
      });
      map.addSource("cities", {
        type: "geojson",
        data: "/data/cities.geojson",
        promoteId: "code",
      });

      addGrid(map);

      map.addLayer({
        id: "countries-fill",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": MAP_COLORS.land,
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            1,
            0.92,
          ],
        },
      });
      map.addLayer({
        id: "countries-outline",
        type: "line",
        source: "countries",
        paint: {
          "line-color": MAP_COLORS.outline,
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            0.4,
            4,
            0.85,
            7,
            1.2,
          ],
          "line-opacity": 0.9,
        },
      });
      map.addLayer({
        id: "countries-hover-line",
        type: "line",
        source: "countries",
        paint: {
          "line-color": MAP_COLORS.cyan,
          "line-width": 1.75,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            1,
            0,
          ],
        },
      });
      map.addLayer({
        id: "countries-selected",
        type: "line",
        source: "countries",
        paint: {
          "line-color": MAP_COLORS.gold,
          "line-width": 2.25,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            1,
            0,
          ],
        },
      });

      // Major labels at world view
      map.addLayer({
        id: "countries-label-major",
        type: "symbol",
        source: "countries",
        minzoom: 1.3,
        maxzoom: 4.2,
        filter: ["in", ["get", "code"], ["literal", MAJOR_COUNTRIES]],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 1.5, 10, 3.5, 13],
          "text-transform": "uppercase",
          "text-letter-spacing": 0.05,
          "text-max-width": 10,
          "text-padding": 8,
        },
        paint: {
          "text-color": MAP_COLORS.muted,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.25,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1.3,
            0,
            1.7,
            0.9,
            3.8,
            0.9,
            4.2,
            0,
          ],
        },
      });
      map.addLayer({
        id: "countries-label-all",
        type: "symbol",
        source: "countries",
        minzoom: 3.5,
        maxzoom: 6,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": 11,
          "text-padding": 4,
          "text-max-width": 8,
        },
        paint: {
          "text-color": MAP_COLORS.muted,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.1,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3.5,
            0,
            4.2,
            0.85,
            5.5,
            0.85,
            6,
            0,
          ],
        },
      });

      // UK districts
      map.addLayer({
        id: "uk-fill",
        type: "fill",
        source: "uk",
        minzoom: 4.2,
        paint: {
          "fill-color": MAP_COLORS.land,
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            1,
            [
              "interpolate",
              ["linear"],
              ["zoom"],
              4.2,
              0,
              5,
              0.95,
            ],
          ],
        },
      });
      map.addLayer({
        id: "uk-outline",
        type: "line",
        source: "uk",
        minzoom: 4.2,
        paint: {
          "line-color": MAP_COLORS.outlineStrong,
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.45, 8, 0.95],
          "line-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.2,
            0,
            5.2,
            0.9,
          ],
        },
      });
      map.addLayer({
        id: "uk-hover-line",
        type: "line",
        source: "uk",
        minzoom: 4.2,
        paint: {
          "line-color": MAP_COLORS.cyan,
          "line-width": 1.9,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            1,
            0,
          ],
        },
      });
      map.addLayer({
        id: "uk-selected",
        type: "line",
        source: "uk",
        minzoom: 4.2,
        paint: {
          "line-color": MAP_COLORS.gold,
          "line-width": 2.4,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            1,
            0,
          ],
        },
      });
      map.addLayer({
        id: "uk-label",
        type: "symbol",
        source: "uk",
        minzoom: 6.4,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 6.5, 10, 9, 12],
          "text-padding": 6,
          "text-max-width": 8,
        },
        paint: {
          "text-color": MAP_COLORS.ink,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.1,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            6.4,
            0,
            7,
            0.9,
          ],
        },
      });
      map.addLayer({
        id: "uk-price",
        type: "symbol",
        source: "uk",
        minzoom: 7.5,
        layout: {
          "text-field": [
            "concat",
            "£",
            ["to-string", ["round", ["/", ["get", "price_pence"], 100]]],
          ],
          "text-font": ["Open Sans Regular"],
          "text-size": 10,
          "text-offset": [0, 1.15],
          "text-padding": 4,
          visibility: "none",
        },
        paint: {
          "text-color": MAP_COLORS.gold,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1,
          "text-opacity": 0.85,
        },
      });

      // Cities
      map.addLayer({
        id: "cities-dot",
        type: "circle",
        source: "cities",
        minzoom: 2.8,
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3,
            [
              "case",
              [">=", ["get", "population"], 5_000_000],
              3.2,
              [">=", ["get", "population"], 1_000_000],
              2.2,
              1.4,
            ],
            7,
            [
              "case",
              [">=", ["get", "population"], 5_000_000],
              7,
              [">=", ["get", "population"], 1_000_000],
              5.5,
              4,
            ],
            10,
            8,
          ],
          "circle-color": MAP_COLORS.cityUnclaimed,
          "circle-stroke-color": MAP_COLORS.ocean,
          "circle-stroke-width": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            2,
            1,
          ],
          "circle-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            2.8,
            0,
            3.4,
            0.95,
          ],
        },
      });
      // Progressive city density via filter layers would need zoom expressions;
      // use opacity + size hierarchy instead and hide tiny cities via filter on pop at low zoom.
      map.setFilter("cities-dot", [
        "any",
        [">=", ["get", "population"], 1_000_000],
        [">=", ["zoom"], 5],
      ]);

      map.addLayer({
        id: "cities-label",
        type: "symbol",
        source: "cities",
        minzoom: 4.2,
        filter: [">=", ["get", "population"], 800_000],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 4.5, 10, 8, 13],
          "text-offset": [0, 1.15],
          "text-anchor": "top",
          "text-padding": 4,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.ink,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.2,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.2,
            0,
            5,
            0.9,
          ],
        },
      });
      map.addLayer({
        id: "cities-label-all",
        type: "symbol",
        source: "cities",
        minzoom: 7.2,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": 11,
          "text-offset": [0, 1.15],
          "text-anchor": "top",
          "text-padding": 3,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.ink,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.1,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            7.2,
            0,
            7.8,
            0.9,
          ],
        },
      });
      map.addLayer({
        id: "cities-price",
        type: "symbol",
        source: "cities",
        minzoom: 8,
        layout: {
          "text-field": [
            "concat",
            "£",
            ["to-string", ["round", ["/", ["get", "price_pence"], 100]]],
          ],
          "text-font": ["Open Sans Regular"],
          "text-size": 10,
          "text-offset": [0, 2.2],
          "text-anchor": "top",
          visibility: "none",
        },
        paint: {
          "text-color": MAP_COLORS.gold,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1,
        },
      });

      // Progressive city visibility on zoom
      const updateCityFilter = () => {
        const z = map.getZoom();
        if (z < 4.5) {
          map.setFilter("cities-dot", [">=", ["get", "population"], 1_000_000]);
        } else if (z < 6.5) {
          map.setFilter("cities-dot", [">=", ["get", "population"], 400_000]);
        } else {
          map.setFilter("cities-dot", null);
        }
      };
      updateCityFilter();
      map.on("zoom", updateCityFilter);

      bindInteractions(map);
      void buildSearchIndex(onSearchIndex);
      repaintClaims(map, claimsRef.current);
      applyPriceVisibility(map, showPricesRef.current);

      onMapReady({
        zoomIn: () => map.zoomIn({ duration: 280 }),
        zoomOut: () => map.zoomOut({ duration: 280 }),
        reset: () =>
          map.easeTo({ center: [8, 28], zoom: 1.65, duration: 800 }),
      });
    });

    function bindInteractions(m: MLMap) {
      const clearHover = () => {
        if (hoveredRef.current) {
          try {
            m.setFeatureState(hoveredRef.current, { hover: false });
          } catch {
            /* ignore */
          }
          hoveredRef.current = null;
        }
        setHover(null);
        m.getCanvas().style.cursor = "";
      };

      const setHoverFeature = (
        source: string,
        feature: MapGeoJSONFeature,
        layer: Layer,
        point: { x: number; y: number }
      ) => {
        const id = feature.id ?? (feature.properties as GeoProps).code;
        if (id == null) return;
        if (
          hoveredRef.current &&
          (hoveredRef.current.source !== source || hoveredRef.current.id !== id)
        ) {
          try {
            m.setFeatureState(hoveredRef.current, { hover: false });
          } catch {
            /* ignore */
          }
        }
        hoveredRef.current = { source, id };
        try {
          m.setFeatureState({ source, id }, { hover: true });
        } catch {
          /* ignore */
        }
        m.getCanvas().style.cursor = "pointer";
        const p = feature.properties as GeoProps;
        setHover({
          code: globalCode(layer, p.code),
          layer,
          name: p.name,
          basePrice: p.price_pence,
          x: point.x,
          y: point.y,
        });
      };

      m.on("mousemove", (e) => {
        const layers = ["cities-dot", "uk-fill", "countries-fill"].filter(
          (id) => m.getLayer(id)
        );
        const hits = m.queryRenderedFeatures(e.point, { layers });
        if (!hits.length) {
          clearHover();
          return;
        }
        // Priority: city > uk district > country
        const city = hits.find((f) => f.layer.id === "cities-dot");
        if (city) {
          setHoverFeature("cities", city, "city", e.point);
          return;
        }
        const uk = hits.find((f) => f.layer.id === "uk-fill");
        if (uk) {
          setHoverFeature("uk", uk, "uk_district", e.point);
          return;
        }
        const country = hits.find((f) => f.layer.id === "countries-fill");
        if (country) {
          setHoverFeature("countries", country, "country", e.point);
        }
      });

      m.on("mouseout", clearHover);

      m.on("click", (e) => {
        const layers = ["cities-dot", "uk-fill", "countries-fill"].filter(
          (id) => m.getLayer(id)
        );
        const hits = m.queryRenderedFeatures(e.point, { layers });
        if (!hits.length) return;
        const city = hits.find((f) => f.layer.id === "cities-dot");
        if (city) {
          selectFromFeature(city, "city");
          return;
        }
        const uk = hits.find((f) => f.layer.id === "uk-fill");
        if (uk) {
          selectFromFeature(uk, "uk_district");
          return;
        }
        const country = hits.find((f) => f.layer.id === "countries-fill");
        if (country) selectFromFeature(country, "country");
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    repaintClaims(map, claims);
  }, [claims]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    applyPriceVisibility(map, showPrices);
  }, [showPrices]);

  useEffect(() => {
    if (!highlightCode) return;
    setSelectedState(highlightCode);
    const claim = claims[highlightCode];
    if (claim) {
      setConfirmBanner(`${claim.name} claimed`);
      const t = window.setTimeout(() => setConfirmBanner(null), 4200);
      return () => window.clearTimeout(t);
    }
  }, [highlightCode, claims, setSelectedState]);

  useEffect(() => {
    if (!flyToRequest) return;
    const map = mapRef.current;
    if (!map) return;
    const seq = ++flySeq.current;

    map.flyTo({
      center: flyToRequest.center,
      zoom: flyToRequest.zoom,
      essential: true,
      duration: 1300,
    });

    const finish = () => {
      if (seq !== flySeq.current) return;
      selectFromHit(flyToRequest);
    };
    map.once("moveend", finish);
    return () => {
      map.off("moveend", finish);
    };
  }, [flyToRequest, selectFromHit]);

  const activeClaim = selected ? claims[selected.code] : undefined;

  return (
    <div className="relative h-full w-full">
      <div ref={mapContainer} className="absolute inset-0" />

      {hover && !selected && (
        <TerritoryTooltip hover={hover} claim={claims[hover.code]} />
      )}

      {selected && (
        <PropertyPanel
          territory={selected}
          claim={activeClaim}
          onClose={() => {
            setSelected(null);
            setSelectedState(null);
          }}
          mobile={isMobile}
        />
      )}

      {confirmBanner && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-40 -translate-x-1/2 rounded-sm border border-gold/40 bg-panel/95 px-4 py-2 text-sm text-gold shadow-float animate-fade-in">
          {confirmBanner}
        </div>
      )}
    </div>
  );
}

function sourceForLayer(layer: Layer): string {
  if (layer === "country") return "countries";
  if (layer === "uk_district") return "uk";
  return "cities";
}

function parseGlobalCode(code: string): { layer: Layer; local: string } | null {
  if (code.startsWith("co:")) return { layer: "country", local: code.slice(3) };
  if (code.startsWith("uk:")) return { layer: "uk_district", local: code.slice(3) };
  if (code.startsWith("ci:")) return { layer: "city", local: code.slice(3) };
  return null;
}

function applyPriceVisibility(map: MLMap, show: boolean) {
  ["uk-price", "cities-price"].forEach((id) => {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", show ? "visible" : "none");
    }
  });
}

function repaintClaims(map: MLMap, claims: Record<string, Claim>) {
  const configs: {
    layerId: string;
    prefix: string;
    fallback: string;
    paintProp: "fill-color" | "circle-color";
  }[] = [
    {
      layerId: "countries-fill",
      prefix: "co:",
      fallback: MAP_COLORS.land,
      paintProp: "fill-color",
    },
    {
      layerId: "uk-fill",
      prefix: "uk:",
      fallback: MAP_COLORS.land,
      paintProp: "fill-color",
    },
    {
      layerId: "cities-dot",
      prefix: "ci:",
      fallback: MAP_COLORS.cityUnclaimed,
      paintProp: "circle-color",
    },
  ];

  configs.forEach(({ layerId, prefix, fallback, paintProp }) => {
    if (!map.getLayer(layerId)) return;
    const matchExpr: unknown[] = ["match", ["get", "code"]];
    let any = false;
    Object.values(claims).forEach((c) => {
      if (c.code.startsWith(prefix)) {
        matchExpr.push(c.code.slice(prefix.length), c.color);
        any = true;
      }
    });
    matchExpr.push(fallback);
    map.setPaintProperty(layerId, paintProp, any ? matchExpr : fallback);
  });
}

function addGrid(map: MLMap) {
  const lines: GeoJSON.Feature[] = [];
  for (let lon = -180; lon <= 180; lon += 30) {
    lines.push({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [lon, -85],
          [lon, 85],
        ],
      },
    });
  }
  for (let lat = -60; lat <= 80; lat += 20) {
    const coords: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 5) coords.push([lon, lat]);
    lines.push({
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: coords },
    });
  }
  map.addSource("grid", {
    type: "geojson",
    data: { type: "FeatureCollection", features: lines },
  });
  map.addLayer({
    id: "grid-lines",
    type: "line",
    source: "grid",
    maxzoom: 5,
    paint: {
      "line-color": "#1E2A3C",
      "line-width": 0.5,
      "line-opacity": [
        "interpolate",
        ["linear"],
        ["zoom"],
        1,
        0.35,
        4,
        0.12,
        5,
        0,
      ],
    },
  });
}

async function buildSearchIndex(onReady: (index: SearchHit[]) => void) {
  const [countries, towns, cities] = await Promise.all([
    fetch("/data/countries.geojson").then((r) => r.json()),
    fetch("/data/towns.geojson").then((r) => r.json()),
    fetch("/data/cities.geojson").then((r) => r.json()),
  ]);

  const index: SearchHit[] = [];

  for (const f of countries.features as GeoJSON.Feature[]) {
    const p = f.properties as GeoProps;
    const c = centroidOf(f);
    if (!c) continue;
    index.push({
      code: `co:${p.code}`,
      layer: "country",
      name: p.name,
      subtitle: "Country",
      center: c,
      zoom: 4,
      basePrice: p.price_pence,
      gdp: p.gdp ?? null,
    });
  }
  for (const f of towns.features as GeoJSON.Feature[]) {
    const p = f.properties as GeoProps;
    const c = centroidOf(f);
    if (!c) continue;
    index.push({
      code: `uk:${p.code}`,
      layer: "uk_district",
      name: p.name,
      subtitle: p.country || "UK District",
      center: c,
      zoom: 9,
      basePrice: p.price_pence,
      population: p.population ?? null,
    });
  }
  for (const f of cities.features as GeoJSON.Feature[]) {
    const p = f.properties as GeoProps;
    const g = f.geometry as GeoJSON.Point;
    index.push({
      code: `ci:${p.code}`,
      layer: "city",
      name: p.name,
      subtitle: p.country || "City",
      center: g.coordinates as [number, number],
      zoom: 8.5,
      basePrice: p.price_pence,
      population: p.population ?? null,
    });
  }

  onReady(index);
}

function centroidOf(feature: GeoJSON.Feature): [number, number] | null {
  const g = feature.geometry;
  if (!g) return null;
  let sumX = 0;
  let sumY = 0;
  let n = 0;
  const walk = (coords: unknown): void => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      sumX += coords[0] as number;
      sumY += coords[1] as number;
      n += 1;
      return;
    }
    for (const c of coords) walk(c);
  };
  walk((g as GeoJSON.Polygon | GeoJSON.MultiPolygon).coordinates);
  if (!n) return null;
  return [sumX / n, sumY / n];
}
