"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import type { Claim } from "@/lib/types";
import type { MapMode, SearchHit } from "@/lib/map";
import MapSearch from "./MapSearch";
import MapControls from "./MapControls";
import MapLayerSelector from "./MapLayerSelector";
import LiveTicker from "./LiveTicker";
import MapLegend from "./MapLegend";
import PortfolioIndicator from "./PortfolioIndicator";

const WorldMap = dynamic(() => import("./WorldMap"), { ssr: false });

type MapApi = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
};

export default function MapShell() {
  const [claims, setClaims] = useState<Record<string, Claim>>({});
  const [configured, setConfigured] = useState(true);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [searchIndex, setSearchIndex] = useState<SearchHit[]>([]);
  const [mode, setMode] = useState<MapMode>("map");
  const [showPrices, setShowPrices] = useState(false);
  const [flyTo, setFlyTo] = useState<SearchHit | null>(null);
  const [highlightCode, setHighlightCode] = useState<string | null>(null);
  const [mapApi, setMapApi] = useState<MapApi | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const claimed = params.get("claimed");
    if (claimed) {
      setHighlightCode(claimed);
      window.history.replaceState({}, "", "/");
    }
  }, []);

  useEffect(() => {
    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      setConfigured(false);
      return;
    }

    const supabase = supabaseBrowser();

    async function load() {
      const { data, error } = await supabase.from("claims").select("*");
      if (!error && data) {
        const map: Record<string, Claim> = {};
        data.forEach((c: Claim) => {
          map[c.code] = c;
        });
        setClaims(map);
      }
    }
    load();

    const channel = supabase
      .channel("claims-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "claims" },
        (payload) => {
          if (payload.eventType === "DELETE") return;
          const c = payload.new as Claim;
          setClaims((prev) => ({ ...prev, [c.code]: c }));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const claimList = useMemo(() => Object.values(claims), [claims]);
  const totalValue = useMemo(
    () => claimList.reduce((sum, c) => sum + c.price_paid, 0),
    [claimList]
  );

  const onSearchSelect = useCallback((hit: SearchHit) => {
    setMode("map");
    setFlyTo({ ...hit });
  }, []);

  return (
    <div className="atlas-grain relative h-full w-full">
      <WorldMap
        claims={claims}
        showPrices={showPrices}
        highlightCode={highlightCode}
        flyToRequest={flyTo}
        mapMode={mode}
        onSearchIndex={setSearchIndex}
        onMapReady={setMapApi}
      />

      {/* Brand + search — first-impression hierarchy */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 sm:p-5">
        <div className="relative flex items-start gap-2 sm:gap-3">
          <div className="pointer-events-auto shrink-0 border border-panel-border bg-panel/90 px-3.5 py-2.5 shadow-float backdrop-blur-md">
            <div className="font-display text-xl font-semibold tracking-[0.1em] text-ink sm:text-2xl">
              UKLAND
            </div>
            <div className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-gold/90">
              Own the map
            </div>
          </div>

          <div className="pointer-events-auto min-w-0 flex-1 flex justify-center sm:absolute sm:left-1/2 sm:top-0 sm:w-[min(420px,46vw)] sm:-translate-x-1/2">
            <MapSearch index={searchIndex} onSelect={onSearchSelect} />
          </div>

          <div className="pointer-events-auto ml-auto hidden shrink-0 lg:block">
            <PortfolioIndicator />
          </div>
        </div>
      </div>

      {/* Left controls */}
      <div className="pointer-events-none absolute left-3 top-[4.75rem] z-20 flex flex-col gap-2 sm:left-5 sm:top-[5.5rem]">
        <div className="pointer-events-auto">
          <MapControls
            onZoomIn={() => mapApi?.zoomIn()}
            onZoomOut={() => mapApi?.zoomOut()}
            onReset={() => {
              setMode("map");
              mapApi?.reset();
            }}
          />
        </div>
        <div className="pointer-events-auto hidden sm:block">
          <MapLayerSelector
            mode={mode}
            onChange={setMode}
            showPrices={showPrices}
            onTogglePrices={() => setShowPrices((v) => !v)}
          />
        </div>
      </div>

      {/* Bottom chrome — legend + live activity */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto shrink-0">
          <MapLegend claimed={claimList.length} totalValuePence={totalValue} />
        </div>
        <div className="pointer-events-auto hidden min-w-0 flex-1 justify-center sm:flex">
          <LiveTicker claims={claimList} />
        </div>
      </div>

      {/* Mobile mode / prices — keep compact, clear of bottom sheet */}
      <div className="pointer-events-auto absolute bottom-[5.25rem] right-3 z-20 sm:hidden">
        <MapLayerSelector
          mode={mode}
          onChange={setMode}
          showPrices={showPrices}
          onTogglePrices={() => setShowPrices((v) => !v)}
        />
      </div>

      {/* My Land empty state — architecture ready, no fabricated portfolio */}
      {mode === "my_land" && (
        <div className="pointer-events-none absolute inset-0 z-[25] flex items-center justify-center p-6">
          <div className="pointer-events-auto max-w-sm border border-panel-border bg-panel/95 px-6 py-5 text-center shadow-panel backdrop-blur-md">
            <p className="font-display text-lg font-semibold text-ink">
              My Land
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Sign in to see the places you own, total invested, and where to
              expand next. Portfolio view is ready — accounts are coming soon.
            </p>
            <button
              type="button"
              onClick={() => setMode("map")}
              className="mt-4 min-h-[40px] border border-panel-border px-4 py-2 text-[12px] uppercase tracking-[0.1em] text-gold transition-colors hover:bg-land-hover"
            >
              Back to map
            </button>
          </div>
        </div>
      )}

      {!configured && !bannerDismissed && (
        <div className="absolute left-1/2 top-[5.25rem] z-30 w-[min(400px,92vw)] -translate-x-1/2 border border-panel-border bg-panel px-4 py-3 text-center shadow-panel">
          <p className="text-sm text-ink">
            Database not connected yet — explore freely; claims need Supabase
            keys to save.
          </p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            className="mt-2 text-xs text-gold underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
