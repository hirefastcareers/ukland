"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import maplibregl, { Map as MLMap, MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Claim, Layer } from "@/lib/types";
import {
  MAP_COLORS,
  boundsOf,
  centerOfBounds,
  globalCode,
  parseGlobalCode,
  priceLabelExpression,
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

const WORLD_CENTER: [number, number] = [8, 28];
const WORLD_ZOOM = 1.75;
const PANEL_WIDTH_DESKTOP = 390;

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
  const isMobileRef = useRef(false);

  const [selected, setSelected] = useState<SelectedTerritory | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [confirmBanner, setConfirmBanner] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => {
      setIsMobile(mq.matches);
      isMobileRef.current = mq.matches;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const setSelectedState = useCallback((code: string | null) => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    if (selectedStateRef.current) {
      try {
        map.setFeatureState(selectedStateRef.current, {
          selected: false,
          pulse: false,
        });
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

      // Keep selected geography clear of the property panel
      const map = mapRef.current;
      if (map && f.geometry) {
        nudgeForPanel(map, f, layer, isMobileRef.current);
      }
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
        region: hit.region ?? null,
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
      center: WORLD_CENTER,
      zoom: WORLD_ZOOM,
      minZoom: 1.15,
      maxZoom: 12,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
      fadeDuration: 160,
    });
    mapRef.current = map;

    map.on("load", () => {
      try {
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

        addOceanAtmosphere(map);
        addSubtleMeridians(map);

      // —— Countries ——
      map.addLayer({
        id: "countries-fill",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            MAP_COLORS.landSelected,
            ["boolean", ["feature-state", "hover"], false],
            MAP_COLORS.landHover,
            MAP_COLORS.land,
          ],
          // MapLibre allows only ONE zoom-based interpolate/step per expression.
          // GBR fades out as UK districts appear; other countries stay opaque.
          "fill-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            0.96,
            4.8,
            0.96,
            5.6,
            ["case", ["==", ["get", "code"], "GBR"], 0.18, 0.92],
            6.4,
            ["case", ["==", ["get", "code"], "GBR"], 0, 0.9],
            7,
            ["case", ["==", ["get", "code"], "GBR"], 0, 0.88],
          ],
        },
      });
      map.addLayer({
        id: "countries-outline",
        type: "line",
        source: "countries",
        paint: {
          "line-color": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            MAP_COLORS.outlineCoast,
            5,
            MAP_COLORS.outline,
          ],
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            0.45,
            4,
            0.85,
            7,
            1.15,
          ],
          "line-opacity": 0.9,
        },
      });
      map.addLayer({
        id: "countries-owned-line",
        type: "line",
        source: "countries",
        paint: {
          "line-color": MAP_COLORS.outlineOwned,
          "line-width": 1.55,
          "line-opacity": 0,
        },
      });
      map.addLayer({
        id: "countries-hover-line",
        type: "line",
        source: "countries",
        paint: {
          "line-color": MAP_COLORS.cyanBright,
          "line-width": 1.7,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.95,
            0,
          ],
        },
      });
      map.addLayer({
        id: "countries-selected-fill",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": MAP_COLORS.gold,
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            0.1,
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
          "line-width": [
            "case",
            ["boolean", ["feature-state", "pulse"], false],
            3.4,
            ["boolean", ["feature-state", "selected"], false],
            2.6,
            0,
          ],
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
          "text-padding": 12,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.muted,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.4,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1.35,
            0,
            1.75,
            0.9,
            3.9,
            0.9,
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
          "text-padding": 6,
          "text-max-width": 8,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.muted,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.2,
          "text-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3.6,
            0,
            4.3,
            0.84,
            5.6,
            0.84,
            6.2,
            0,
          ],
        },
      });
      map.addLayer({
        id: "countries-price",
        type: "symbol",
        source: "countries",
        minzoom: 3.2,
        maxzoom: 5.8,
        filter: ["in", ["get", "code"], ["literal", MAJOR_COUNTRIES]],
        layout: {
          "text-field": priceLabelExpression() as never,
          "text-font": ["Open Sans Regular"],
          "text-size": 10,
          "text-offset": [0, 1.15],
          "text-padding": 10,
          "text-optional": true,
          visibility: "none",
        },
        paint: {
          "text-color": MAP_COLORS.gold,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.1,
          "text-opacity": 0.82,
        },
      });

      // —— UK districts (appear only once Britain is the focus) ——
      map.addLayer({
        id: "uk-fill",
        type: "fill",
        source: "uk",
        minzoom: 4.9,
        paint: {
          "fill-color": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            MAP_COLORS.landSelected,
            ["boolean", ["feature-state", "hover"], false],
            MAP_COLORS.landHover,
            MAP_COLORS.land,
          ],
          "fill-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.9,
            0,
            5.6,
            0.97,
          ],
        },
      });
      map.addLayer({
        id: "uk-outline",
        type: "line",
        source: "uk",
        minzoom: 4.9,
        paint: {
          "line-color": MAP_COLORS.outlineStrong,
          "line-width": ["interpolate", ["linear"], ["zoom"], 5.5, 0.35, 8, 0.95],
          "line-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.9,
            0,
            5.7,
            0.9,
          ],
        },
      });
      map.addLayer({
        id: "uk-owned-line",
        type: "line",
        source: "uk",
        minzoom: 4.9,
        paint: {
          "line-color": MAP_COLORS.outlineOwned,
          "line-width": 1.6,
          "line-opacity": 0,
        },
      });
      map.addLayer({
        id: "uk-hover-line",
        type: "line",
        source: "uk",
        minzoom: 4.9,
        paint: {
          "line-color": MAP_COLORS.cyanBright,
          "line-width": 1.85,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            1,
            0,
          ],
        },
      });
      map.addLayer({
        id: "uk-selected-fill",
        type: "fill",
        source: "uk",
        minzoom: 4.9,
        paint: {
          "fill-color": MAP_COLORS.gold,
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            0.12,
            0,
          ],
        },
      });
      map.addLayer({
        id: "uk-selected",
        type: "line",
        source: "uk",
        minzoom: 4.9,
        paint: {
          "line-color": MAP_COLORS.gold,
          "line-width": [
            "case",
            ["boolean", ["feature-state", "pulse"], false],
            3.5,
            ["boolean", ["feature-state", "selected"], false],
            2.7,
            0,
          ],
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
        minzoom: 6.8,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 6.8, 10, 9, 12],
          "text-padding": 10,
          "text-max-width": 8,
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
            6.8,
            0,
            7.3,
            0.9,
          ],
        },
      });
      map.addLayer({
        id: "uk-price",
        type: "symbol",
        source: "uk",
        minzoom: 7.8,
        layout: {
          "text-field": priceLabelExpression() as never,
          "text-font": ["Open Sans Regular"],
          "text-size": 10,
          "text-offset": [0, 1.15],
          "text-padding": 8,
          "text-optional": true,
          visibility: "none",
        },
        paint: {
          "text-color": MAP_COLORS.gold,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.05,
          "text-opacity": 0.85,
        },
      });

      // —— Cities ——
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
              3.2,
              [">=", ["get", "population"], 1_000_000],
              2.2,
              1.35,
            ],
            7,
            [
              "case",
              [">=", ["get", "population"], 5_000_000],
              6.8,
              [">=", ["get", "population"], 1_000_000],
              5.2,
              3.8,
            ],
            10,
            7.8,
          ],
          "circle-color": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            MAP_COLORS.citySelected,
            ["boolean", ["feature-state", "hover"], false],
            MAP_COLORS.cityHover,
            MAP_COLORS.cityUnclaimed,
          ],
          "circle-stroke-color": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            MAP_COLORS.gold,
            ["boolean", ["feature-state", "hover"], false],
            MAP_COLORS.cyanBright,
            MAP_COLORS.ocean,
          ],
          "circle-stroke-width": [
            "case",
            ["boolean", ["feature-state", "pulse"], false],
            3,
            ["boolean", ["feature-state", "selected"], false],
            2.2,
            ["boolean", ["feature-state", "hover"], false],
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
            0.94,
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
          "text-padding": 6,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.ink,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.25,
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
        id: "cities-label-mid",
        type: "symbol",
        source: "cities",
        minzoom: 5.8,
        maxzoom: 7.6,
        filter: [
          "all",
          [">=", ["get", "population"], 400_000],
          ["<", ["get", "population"], 800_000],
        ],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": 10.5,
          "text-offset": [0, 1.1],
          "text-anchor": "top",
          "text-padding": 5,
          "text-optional": true,
        },
        paint: {
          "text-color": MAP_COLORS.ink,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.15,
          "text-opacity": 0.82,
        },
      });
      map.addLayer({
        id: "cities-label-all",
        type: "symbol",
        source: "cities",
        minzoom: 7.5,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": 11,
          "text-offset": [0, 1.15],
          "text-anchor": "top",
          "text-padding": 5,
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
            7.5,
            0,
            8.1,
            0.88,
          ],
        },
      });
      map.addLayer({
        id: "cities-price",
        type: "symbol",
        source: "cities",
        minzoom: 6.5,
        filter: [">=", ["get", "population"], 500_000],
        layout: {
          "text-field": priceLabelExpression() as never,
          "text-font": ["Open Sans Regular"],
          "text-size": 10,
          "text-offset": [0, 2.15],
          "text-anchor": "top",
          "text-padding": 6,
          "text-optional": true,
          visibility: "none",
        },
        paint: {
          "text-color": MAP_COLORS.gold,
          "text-halo-color": MAP_COLORS.ocean,
          "text-halo-width": 1.05,
          "text-opacity": 0.85,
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
        // Price density by zoom when Show Prices is on
        if (showPricesRef.current && map.getLayer("cities-price")) {
          if (z < 7.2) {
            map.setFilter("cities-price", [
              ">=",
              ["get", "population"],
              800_000,
            ]);
          } else if (z < 8.5) {
            map.setFilter("cities-price", [
              ">=",
              ["get", "population"],
              400_000,
            ]);
          } else {
            map.setFilter("cities-price", null);
          }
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
          map.easeTo({
            center: WORLD_CENTER,
            zoom: WORLD_ZOOM,
            duration: 700,
            offset: [0, 0],
          }),
      });
      } catch (err) {
        console.error("[UKLAND] Map layer setup failed:", err);
      }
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
          region: p.country ?? null,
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
      setConfirmBanner(`You now own ${claim.name}`);
      pulseFeature(mapRef.current, highlightCode);
      const t = window.setTimeout(() => setConfirmBanner(null), 3800);
      return () => window.clearTimeout(t);
    }
  }, [highlightCode, claims, setSelectedState]);

  useEffect(() => {
    if (!flyToRequest) return;
    const map = mapRef.current;
    if (!map) return;
    const seq = ++flySeq.current;
    const mobile = isMobileRef.current;

    flyToTerritory(map, flyToRequest, mobile);

    const finish = () => {
      if (seq !== flySeq.current) return;
      selectFromHit(flyToRequest);
    };
    map.once("moveend", finish);
    return () => {
      map.off("moveend", finish);
    };
  }, [flyToRequest, selectFromHit]);

  useEffect(() => {
    if (!mapContainer.current) return;
    mapContainer.current.style.opacity = mapMode === "my_land" ? "0.4" : "1";
    mapContainer.current.style.transition = "opacity 0.25s ease";
  }, [mapMode]);

  const activeClaim = selected ? claims[selected.code] : undefined;

  return (
    <div className="relative h-full w-full">
      {/*
        MapLibre CSS sets .maplibregl-map { position: relative }, which overrides
        Tailwind `absolute inset-0` and collapses height to 0. Use explicit h/w fill.
      */}
      <div ref={mapContainer} className="h-full w-full" />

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
        <div className="pointer-events-none absolute left-1/2 top-[5.5rem] z-40 -translate-x-1/2 border border-gold/35 bg-panel/95 px-4 py-2.5 text-sm tracking-wide text-gold shadow-float animate-fade-in">
          {confirmBanner}
        </div>
      )}
    </div>
  );
}

function flyToTerritory(map: MLMap, hit: SearchHit, mobile: boolean) {
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration = prefersReduced ? 0 : 1050;

  if (hit.bounds && hit.layer !== "city") {
    const pad = mobile
      ? { top: 96, bottom: 300, left: 36, right: 36 }
      : {
          top: 88,
          bottom: 72,
          left: 56,
          right: PANEL_WIDTH_DESKTOP + 48,
        };
    const maxZoom =
      hit.layer === "country" ? 5.2 : hit.layer === "uk_district" ? 10 : 9.5;
    map.fitBounds(hit.bounds, {
      padding: pad,
      duration,
      maxZoom,
      essential: true,
    });
    return;
  }

  const offset: [number, number] = mobile
    ? [0, -110]
    : [-(PANEL_WIDTH_DESKTOP / 2 - 8), 0];

  map.flyTo({
    center: hit.center,
    zoom: hit.zoom,
    offset,
    essential: true,
    duration,
  });
}

/** Soft pan so a click-selected feature isn't buried under the panel */
function nudgeForPanel(
  map: MLMap,
  feature: MapGeoJSONFeature,
  layer: Layer,
  mobile: boolean
) {
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) return;

  const b = boundsOf(feature as unknown as GeoJSON.Feature);
  if (b && layer !== "city") {
    const pad = mobile
      ? { top: 96, bottom: 280, left: 28, right: 28 }
      : {
          top: 80,
          bottom: 64,
          left: 48,
          right: PANEL_WIDTH_DESKTOP + 40,
        };
    map.fitBounds(b, {
      padding: pad,
      duration: 420,
      maxZoom: Math.max(map.getZoom(), layer === "country" ? 4.5 : 9),
      essential: true,
    });
    return;
  }

  const g = feature.geometry;
  if (g?.type === "Point") {
    const center = g.coordinates as [number, number];
    map.easeTo({
      center,
      offset: mobile ? [0, -100] : [-(PANEL_WIDTH_DESKTOP / 2 - 8), 0],
      duration: 380,
    });
  }
}

function pulseFeature(map: MLMap | null, code: string) {
  if (!map || !map.isStyleLoaded()) return;
  const parsed = parseGlobalCode(code);
  if (!parsed) return;
  const source = sourceForLayer(parsed.layer);
  const ref = { source, id: parsed.local };
  try {
    map.setFeatureState(ref, { selected: true, pulse: true });
  } catch {
    return;
  }
  window.setTimeout(() => {
    try {
      map.setFeatureState(ref, { pulse: false });
    } catch {
      /* ignore */
    }
  }, 700);
}

function applyPriceVisibility(map: MLMap, show: boolean) {
  ["countries-price", "uk-price", "cities-price"].forEach((id) => {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", show ? "visible" : "none");
    }
  });
}

function repaintClaims(map: MLMap, claims: Record<string, Claim>) {
  const unclaimedFill = [
    "case",
    ["boolean", ["feature-state", "selected"], false],
    MAP_COLORS.landSelected,
    ["boolean", ["feature-state", "hover"], false],
    MAP_COLORS.landHover,
    MAP_COLORS.land,
  ];

  const unclaimedCircle = [
    "case",
    ["boolean", ["feature-state", "selected"], false],
    MAP_COLORS.citySelected,
    ["boolean", ["feature-state", "hover"], false],
    MAP_COLORS.cityHover,
    MAP_COLORS.cityUnclaimed,
  ];

  const fillConfigs: {
    layerId: string;
    prefix: string;
    fallback: unknown;
    paintProp: "fill-color" | "circle-color";
  }[] = [
    {
      layerId: "countries-fill",
      prefix: "co:",
      fallback: unclaimedFill,
      paintProp: "fill-color",
    },
    {
      layerId: "uk-fill",
      prefix: "uk:",
      fallback: unclaimedFill,
      paintProp: "fill-color",
    },
    {
      layerId: "cities-dot",
      prefix: "ci:",
      fallback: unclaimedCircle,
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
      map.setPaintProperty(layerId, paintProp, matchExpr);
    } else {
      map.setPaintProperty(layerId, paintProp, fallback);
    }
  });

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
      ...codes.flatMap((code) => [code, 0.9]),
      0,
    ]);
  });
}

/** Very subtle ocean tonal rings — atlas depth without noise */
function addOceanAtmosphere(map: MLMap) {
  const rings: GeoJSON.Feature[] = [];
  for (let i = 0; i < 3; i++) {
    const coords: [number, number][] = [];
    const latSpan = 55 + i * 12;
    for (let a = 0; a <= 360; a += 8) {
      const rad = (a * Math.PI) / 180;
      coords.push([Math.cos(rad) * (140 - i * 28), Math.sin(rad) * latSpan * 0.55]);
    }
    coords.push(coords[0]);
    rings.push({
      type: "Feature",
      properties: { i },
      geometry: { type: "Polygon", coordinates: [coords] },
    });
  }
  map.addSource("ocean-atm", {
    type: "geojson",
    data: { type: "FeatureCollection", features: rings },
  });
  map.addLayer({
    id: "ocean-atm",
    type: "fill",
    source: "ocean-atm",
    maxzoom: 3.8,
    paint: {
      "fill-color": MAP_COLORS.oceanShelf,
      "fill-opacity": [
        "interpolate",
        ["linear"],
        ["zoom"],
        1,
        0.14,
        2.5,
        0.07,
        3.8,
        0,
      ],
    },
  });
}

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
      "line-color": "#151C28",
      "line-width": 0.55,
      "line-opacity": [
        "interpolate",
        ["linear"],
        ["zoom"],
        1,
        0.45,
        3.5,
        0.18,
        4.5,
        0,
      ],
    },
  });
}

async function fetchGeoJSON(path: string): Promise<GeoJSON.FeatureCollection> {
  const res = await fetch(path);
  if (!res.ok) {
    if (process.env.NODE_ENV === "development") {
      console.error(`[UKLAND] Failed to load ${path}: HTTP ${res.status}`);
    }
    throw new Error(`Failed to load ${path}: HTTP ${res.status}`);
  }
  return res.json();
}

async function buildSearchIndex(onReady: (index: SearchHit[]) => void) {
  let countries: GeoJSON.FeatureCollection;
  let towns: GeoJSON.FeatureCollection;
  let cities: GeoJSON.FeatureCollection;
  try {
    [countries, towns, cities] = await Promise.all([
      fetchGeoJSON("/data/countries.geojson"),
      fetchGeoJSON("/data/towns.geojson"),
      fetchGeoJSON("/data/cities.geojson"),
    ]);
  } catch (err) {
    console.error("[UKLAND] Search index could not load GeoJSON:", err);
    onReady([]);
    return;
  }

  const index: SearchHit[] = [];

  for (const f of countries.features as GeoJSON.Feature[]) {
    const p = f.properties as GeoProps;
    const b = boundsOf(f);
    if (!b) continue;
    index.push({
      code: `co:${p.code}`,
      layer: "country",
      name: p.name,
      subtitle: "Country",
      region: null,
      center: centerOfBounds(b),
      bounds: b,
      zoom: 4,
      basePrice: p.price_pence,
      gdp: p.gdp ?? null,
    });
  }
  for (const f of towns.features as GeoJSON.Feature[]) {
    const p = f.properties as GeoProps;
    const b = boundsOf(f);
    if (!b) continue;
    index.push({
      code: `uk:${p.code}`,
      layer: "uk_district",
      name: p.name,
      subtitle: p.country ? `UK District · ${p.country}` : "UK District",
      region: p.country ?? null,
      center: centerOfBounds(b),
      bounds: b,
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
      subtitle: p.country ? `City · ${p.country}` : "City",
      region: p.country ?? null,
      center: g.coordinates as [number, number],
      zoom: cityZoom(p.population),
      basePrice: p.price_pence,
      population: p.population ?? null,
    });
  }

  onReady(index);
}

function cityZoom(population?: number): number {
  if (!population) return 8.6;
  if (population >= 5_000_000) return 7.8;
  if (population >= 1_000_000) return 8.4;
  if (population >= 400_000) return 8.9;
  return 9.4;
}
