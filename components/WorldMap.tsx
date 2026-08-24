"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import maplibregl, { Map as MLMap, MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Claim, Layer } from "@/lib/types";
import {
  MAP_COLORS,
  globalCode,
  parseGlobalCode,
  sourceForLayer,
  type HoverInfo,
  type MapMode,
  type SearchHit,
  type SelectedTerritory,
} from "@/lib/map";
import PropertyPanel from "./PropertyPanel";
import TerritoryTooltip, { positionTooltip } from "./TerritoryTooltip";

type Props = {
  claims: Record<string, Claim>;
  showPrices: boolean;
  highlightCode: string | null;
  flyToRequest: SearchHit | null;
  mapMode: MapMode;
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
  "CHE", "AUT", "PRT", "GRC", "IRL", "NZL", "ISR", "ARE", "SGP", "GBR",
];

export default function WorldMap({
  claims,
  showPrices,
  highlightCode,
  flyToRequest,
  mapMode,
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
  const hoverCodeRef = useRef<string | null>(null);
  const tooltipElRef = useRef<HTMLDivElement | null>(null);
  const flySeq = useRef(0);
  const selectFromFeatureRef = useRef<(f: MapGeoJSONFeature, layer: Layer) => void>();
  const clearSelectionRef = useRef<() => void>();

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

  const clearSelection = useCallback(() => {
    setSelected(null);
    setSelectedState(null);
  }, [setSelectedState]);

  clearSelectionRef.current = clearSelection;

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
      hoverCodeRef.current = null;
      setHover(null);
    },
    [setSelectedState]
  );

  selectFromFeatureRef.current = selectFromFeature;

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
      hoverCodeRef.current = null;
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
      zoom: 1.7,
      minZoom: 1.15,
      maxZoom: 12,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
      fadeDuration: 180,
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

      addSubtleMeridians(map);

      // Countries
      map.addLayer({
        id: "countries-fill",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            MAP_COLORS.landHover,
            MAP_COLORS.land,
          ],
          "fill-opacity": [
            "case",
            ["==", ["get", "code"], "GBR"],
            [
              "interpolate",
              ["linear"],
              ["zoom"],
              4.5,
              0.94,
              5.8,
              0.12,
              7,
              0,
            ],
            [
              "interpolate",
              ["linear"],
              ["zoom"],
              1,
              0.94,
              7,
              0.85,
            ],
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
            0.35,
            4,
            0.75,
            7,
            1.05,
          ],
          "line-opacity": 0.85,
        },
      });
      map.addLayer({
        id: "countries-owned-line",
        type: "line",
        source: "countries",
        paint: {
          "line-color": MAP_COLORS.outlineOwned,
          "line-width": 1.4,
          "line-opacity": 0,
        },
      });
      map.addLayer({
        id: "countries-hover-line",
        type: "line",
        source: "countries",
        paint: {
          "line-color": MAP_COLORS.goldSoft,
          "line-width": 1.6,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.95,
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
          "line-width": 2.2,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            1,
            0,
          ],
        },
      });

      map.addLayer({
        id: "countries-label-major",
        type: "symbol",
        source: "countries",
        minzoom: 1.35,
        maxzoom: 4.3,
        filter: ["in", ["get", "code"], ["literal", MAJOR_COUNTRIES]],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 1.5, 10, 3.5, 13],
          "text-transform": "uppercase",
          "text-letter-spacing": 0.06,
          "text-max-width": 10,
          "text-padding": 10,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.muted,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.3,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1.35,
            0,
            1.75,
            0.88,
            3.9,
            0.88,
            4.3,
            0,
          ],
        },
      });
      map.addLayer({
        id: "countries-label-all",
        type: "symbol",
        source: "countries",
        minzoom: 3.6,
        maxzoom: 6.2,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": 11,
          "text-padding": 5,
          "text-max-width": 8,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.muted,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.15,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3.6,
            0,
            4.3,
            0.82,
            5.6,
            0.82,
            6.2,
            0,
          ],
        },
      });

      // UK districts
      map.addLayer({
        id: "uk-fill",
        type: "fill",
        source: "uk",
        minzoom: 4.3,
        paint: {
          "fill-color": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            MAP_COLORS.landHover,
            MAP_COLORS.land,
          ],
          "fill-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.3,
            0,
            5.1,
            0.96,
          ],
        },
      });
      map.addLayer({
        id: "uk-outline",
        type: "line",
        source: "uk",
        minzoom: 4.3,
        paint: {
          "line-color": MAP_COLORS.outlineStrong,
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.4, 8, 0.9],
          "line-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.3,
            0,
            5.3,
            0.88,
          ],
        },
      });
      map.addLayer({
        id: "uk-owned-line",
        type: "line",
        source: "uk",
        minzoom: 4.3,
        paint: {
          "line-color": MAP_COLORS.outlineOwned,
          "line-width": 1.5,
          "line-opacity": 0,
        },
      });
      map.addLayer({
        id: "uk-hover-line",
        type: "line",
        source: "uk",
        minzoom: 4.3,
        paint: {
          "line-color": MAP_COLORS.goldSoft,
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
        id: "uk-selected",
        type: "line",
        source: "uk",
        minzoom: 4.3,
        paint: {
          "line-color": MAP_COLORS.gold,
          "line-width": 2.35,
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
        minzoom: 6.5,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 6.5, 10, 9, 12],
          "text-padding": 8,
          "text-max-width": 8,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.ink,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.15,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            6.5,
            0,
            7.1,
            0.9,
          ],
        },
      });
      map.addLayer({
        id: "uk-price",
        type: "symbol",
        source: "uk",
        minzoom: 7.6,
        layout: {
          "text-field": [
            "concat",
            "£",
            ["to-string", ["round", ["/", ["get", "price_pence"], 100]]],
          ],
          "text-font": ["Open Sans Regular"],
          "text-size": 10,
          "text-offset": [0, 1.2],
          "text-padding": 4,
          visibility: "none",
        },
        paint: {
          "text-color": MAP_COLORS.gold,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1,
          "text-opacity": 0.8,
        },
      });

      // Cities
      map.addLayer({
        id: "cities-dot",
        type: "circle",
        source: "cities",
        minzoom: 2.9,
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3,
            [
              "case",
              [">=", ["get", "population"], 5_000_000],
              3,
              [">=", ["get", "population"], 1_000_000],
              2.1,
              1.3,
            ],
            7,
            [
              "case",
              [">=", ["get", "population"], 5_000_000],
              6.5,
              [">=", ["get", "population"], 1_000_000],
              5,
              3.6,
            ],
            10,
            7.5,
          ],
          "circle-color": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            MAP_COLORS.cityHover,
            MAP_COLORS.cityUnclaimed,
          ],
          "circle-stroke-color": MAP_COLORS.ocean,
          "circle-stroke-width": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            2,
            ["boolean", ["feature-state", "selected"], false],
            2,
            1,
          ],
          "circle-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            2.9,
            0,
            3.5,
            0.92,
          ],
        },
      });

      map.addLayer({
        id: "cities-label",
        type: "symbol",
        source: "cities",
        minzoom: 4.3,
        filter: [">=", ["get", "population"], 800_000],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 4.5, 10, 8, 13],
          "text-offset": [0, 1.15],
          "text-anchor": "top",
          "text-padding": 5,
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
            4.3,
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
        minzoom: 7.4,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": 11,
          "text-offset": [0, 1.15],
          "text-anchor": "top",
          "text-padding": 4,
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
            7.4,
            0,
            8,
            0.88,
          ],
        },
      });
      map.addLayer({
        id: "cities-price",
        type: "symbol",
        source: "cities",
        minzoom: 8.2,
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

      let cityFilterBucket = -1;
      const updateCityFilter = () => {
        const z = map.getZoom();
        const bucket = z < 4.5 ? 0 : z < 6.5 ? 1 : 2;
        if (bucket === cityFilterBucket) return;
        cityFilterBucket = bucket;
        if (bucket === 0) {
          map.setFilter("cities-dot", [">=", ["get", "population"], 1_000_000]);
        } else if (bucket === 1) {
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
        zoomIn: () => map.zoomIn({ duration: 220 }),
        zoomOut: () => map.zoomOut({ duration: 220 }),
        reset: () =>
          map.easeTo({ center: [8, 28], zoom: 1.7, duration: 700 }),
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
        if (hoverCodeRef.current !== null) {
          hoverCodeRef.current = null;
          setHover(null);
        }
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
        const p = feature.properties as GeoProps;
        const code = globalCode(layer, p.code);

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

        // Position without React when same territory
        if (hoverCodeRef.current === code) {
          if (tooltipElRef.current) {
            positionTooltip(tooltipElRef.current, point.x, point.y);
          }
          return;
        }

        hoverCodeRef.current = code;
        setHover({
          code,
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
        if (!hits.length) {
          clearSelectionRef.current?.();
          return;
        }
        const city = hits.find((f) => f.layer.id === "cities-dot");
        if (city) {
          selectFromFeatureRef.current?.(city, "city");
          return;
        }
        const uk = hits.find((f) => f.layer.id === "uk-fill");
        if (uk) {
          selectFromFeatureRef.current?.(uk, "uk_district");
          return;
        }
        const country = hits.find((f) => f.layer.id === "countries-fill");
        if (country) selectFromFeatureRef.current?.(country, "country");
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
      setConfirmBanner(`${claim.name} is now yours`);
      const t = window.setTimeout(() => setConfirmBanner(null), 3800);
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
      duration: 1000,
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

  // Dim map slightly in My Land mode (empty-state overlay lives in MapShell)
  useEffect(() => {
    if (!mapContainer.current) return;
    mapContainer.current.style.opacity = mapMode === "my_land" ? "0.4" : "1";
    mapContainer.current.style.transition = "opacity 0.25s ease";
  }, [mapMode]);

  const activeClaim = selected ? claims[selected.code] : undefined;

  return (
    <div className="relative h-full w-full">
      <div ref={mapContainer} className="absolute inset-0" />

      {hover && !selected && (
        <TerritoryTooltip
          ref={tooltipElRef}
          hover={hover}
          claim={claims[hover.code]}
        />
      )}

      {selected && (
        <PropertyPanel
          territory={selected}
          claim={activeClaim}
          onClose={clearSelection}
          mobile={isMobile}
        />
      )}

      {confirmBanner && (
        <div className="pointer-events-none absolute left-1/2 top-[5.5rem] z-40 -translate-x-1/2 border border-gold/35 bg-panel/95 px-4 py-2.5 text-sm text-gold shadow-float animate-fade-in">
          {confirmBanner}
        </div>
      )}
    </div>
  );
}

function applyPriceVisibility(map: MLMap, show: boolean) {
  ["uk-price", "cities-price"].forEach((id) => {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", show ? "visible" : "none");
    }
  });
}

function repaintClaims(map: MLMap, claims: Record<string, Claim>) {
  const fillConfigs: {
    layerId: string;
    prefix: string;
    fallback: unknown;
    paintProp: "fill-color" | "circle-color";
  }[] = [
    {
      layerId: "countries-fill",
      prefix: "co:",
      fallback: [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        MAP_COLORS.landHover,
        MAP_COLORS.land,
      ],
      paintProp: "fill-color",
    },
    {
      layerId: "uk-fill",
      prefix: "uk:",
      fallback: [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        MAP_COLORS.landHover,
        MAP_COLORS.land,
      ],
      paintProp: "fill-color",
    },
    {
      layerId: "cities-dot",
      prefix: "ci:",
      fallback: [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        MAP_COLORS.cityHover,
        MAP_COLORS.cityUnclaimed,
      ],
      paintProp: "circle-color",
    },
  ];

  fillConfigs.forEach(({ layerId, prefix, fallback, paintProp }) => {
    if (!map.getLayer(layerId)) return;
    const matchExpr: unknown[] = ["match", ["get", "code"]];
    let any = false;
    Object.values(claims).forEach((c) => {
      if (c.code.startsWith(prefix)) {
        matchExpr.push(c.code.slice(prefix.length), c.color);
        any = true;
      }
    });
    if (any) {
      matchExpr.push(fallback);
      // Wrap so hover still lightens claimed polygons slightly via outline only;
      // claimed fill stays owner colour for instant recognition.
      map.setPaintProperty(layerId, paintProp, matchExpr);
    } else {
      map.setPaintProperty(layerId, paintProp, fallback);
    }
  });

  // Gold ownership outline for claimed polygons (not cities)
  (
    [
      ["countries-owned-line", "co:"],
      ["uk-owned-line", "uk:"],
    ] as const
  ).forEach(([layerId, prefix]) => {
    if (!map.getLayer(layerId)) return;
    const codes = Object.values(claims)
      .filter((c) => c.code.startsWith(prefix))
      .map((c) => c.code.slice(prefix.length));
    if (!codes.length) {
      map.setPaintProperty(layerId, "line-opacity", 0);
      return;
    }
    map.setPaintProperty(layerId, "line-opacity", [
      "match",
      ["get", "code"],
      ...codes.flatMap((code) => [code, 0.85]),
      0,
    ]);
  });
}

/** Soft geographic structure — not a technical grid HUD */
function addSubtleMeridians(map: MLMap) {
  const lines: GeoJSON.Feature[] = [];
  for (let lon = -150; lon <= 150; lon += 60) {
    lines.push({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [lon, -80],
          [lon, 80],
        ],
      },
    });
  }
  for (let lat = -40; lat <= 60; lat += 40) {
    const coords: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 8) coords.push([lon, lat]);
    lines.push({
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: coords },
    });
  }
  map.addSource("meridians", {
    type: "geojson",
    data: { type: "FeatureCollection", features: lines },
  });
  map.addLayer({
    id: "meridian-lines",
    type: "line",
    source: "meridians",
    maxzoom: 4.5,
    paint: {
      "line-color": "#182233",
      "line-width": 0.6,
      "line-opacity": [
        "interpolate",
        ["linear"],
        ["zoom"],
        1,
        0.4,
        3.5,
        0.15,
        4.5,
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
