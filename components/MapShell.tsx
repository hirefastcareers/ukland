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
    setFlyTo({ ...hit });
  }, []);

  return (
    <div className="atlas-grain relative h-full w-full">
      <WorldMap
        claims={claims}
        showPrices={showPrices}
        highlightCode={highlightCode}
        flyToRequest={flyTo}
        onSearchIndex={setSearchIndex}
        onMapReady={setMapApi}
      />

      {/* Top bar — brand + search */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-3 sm:p-4">
        <div className="pointer-events-auto rounded-sm border border-panel-border bg-panel/90 px-3 py-2 shadow-float backdrop-blur-md">
          <div className="font-display text-lg font-semibold tracking-[0.08em] text-ink sm:text-xl">
            UKLAND
          </div>
          <div className="hidden text-[10px] uppercase tracking-[0.12em] text-muted sm:block">
            Live property market
          </div>
        </div>

        <div className="pointer-events-auto flex-1 flex justify-center px-1">
          <MapSearch index={searchIndex} onSelect={onSearchSelect} />
        </div>

        <div className="pointer-events-auto hidden sm:block">
          <PortfolioIndicator />
        </div>
      </div>

      {/* Left controls */}
      <div className="pointer-events-none absolute left-3 top-24 z-20 flex flex-col gap-2 sm:left-4 sm:top-28">
        <div className="pointer-events-auto">
          <MapControls
            onZoomIn={() => mapApi?.zoomIn()}
            onZoomOut={() => mapApi?.zoomOut()}
            onReset={() => mapApi?.reset()}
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

      {/* Bottom chrome */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 p-3 sm:p-4">
        <div className="pointer-events-auto">
          <MapLegend claimed={claimList.length} totalValuePence={totalValue} />
        </div>
        <div className="pointer-events-auto flex-1 flex justify-center min-w-0">
          <LiveTicker claims={claimList} />
        </div>
        <div className="pointer-events-auto hidden md:block text-[10px] text-muted/70 max-w-[160px] text-right leading-snug">
          Explore · Inspect · Claim
        </div>
      </div>

      {/* Mobile mode / prices */}
      <div className="pointer-events-auto absolute bottom-24 right-3 z-20 sm:hidden">
        <MapLayerSelector
          mode={mode}
          onChange={setMode}
          showPrices={showPrices}
          onTogglePrices={() => setShowPrices((v) => !v)}
        />
      </div>

      {!configured && !bannerDismissed && (
        <div className="absolute left-1/2 top-20 z-30 w-[min(420px,92vw)] -translate-x-1/2 rounded-sm border border-panel-border bg-panel px-4 py-3 text-center shadow-panel">
          <p className="text-sm text-ink">
            Database not connected yet — the map works, but claims won&apos;t save.
            Add your Supabase keys in Vercel to enable payments.
          </p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            className="mt-2 text-xs text-cyan underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
