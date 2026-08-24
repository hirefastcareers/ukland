"use client";

import { useEffect, useState } from "react";
import type { Claim } from "@/lib/types";
import {
  askingPrice,
  formatGdp,
  formatPounds,
  formatPopulation,
  layerLabel,
  type SelectedTerritory,
} from "@/lib/map";

type Props = {
  territory: SelectedTerritory;
  claim?: Claim;
  onClose: () => void;
  mobile?: boolean;
};

export default function PropertyPanel({ territory, claim, onClose, mobile }: Props) {
  const [ownerName, setOwnerName] = useState("");
  const [link, setLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOwnerName("");
    setLink("");
    setError(null);
    setLoading(false);
  }, [territory.code]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const price = askingPrice(claim, territory.basePrice);
  const priceLabel = formatPounds(price);
  const regionLine = [
    territory.region,
    territory.layer === "uk_district" ? "United Kingdom" : null,
    territory.layer === "city" && territory.region ? null : null,
  ]
    .filter(Boolean)
    .join(" · ");

  async function handleClaim() {
    if (!ownerName.trim()) {
      setError("Enter a name for the deed.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: territory.code,
          layer: territory.layer,
          name: territory.name,
          ownerName,
          link,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");
      window.location.href = data.url;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Checkout failed");
      setLoading(false);
    }
  }

  const shell = mobile
    ? "absolute inset-x-0 bottom-0 z-30 max-h-[70dvh] overflow-y-auto rounded-t-lg border border-b-0 border-panel-border bg-panel shadow-panel animate-slide-up"
    : "absolute top-0 right-0 z-30 flex h-full w-[min(400px,92vw)] flex-col border-l border-panel-border bg-panel/95 shadow-panel backdrop-blur-md animate-slide-in-right";

  return (
    <aside className={shell} aria-label={`Property: ${territory.name}`}>
      {mobile && <div className="sheet-handle mt-3" aria-hidden />}

      <div className={`flex items-start justify-between gap-3 ${mobile ? "px-4 pb-2" : "px-5 pt-5 pb-3"}`}>
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-[0.14em] text-cyan">
            {layerLabel(territory.layer)}
          </div>
          <h2 className="mt-1 font-display text-2xl font-semibold leading-tight tracking-tight text-ink">
            {territory.name}
          </h2>
          {(regionLine || territory.region) && (
            <p className="mt-1 text-sm text-muted">
              {territory.layer === "city"
                ? territory.region
                : regionLine || territory.region}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close property panel"
          className="shrink-0 rounded-sm px-2 py-1 text-lg leading-none text-muted hover:bg-land-hover hover:text-ink"
        >
          ×
        </button>
      </div>

      <div className={`space-y-5 ${mobile ? "px-4 pb-6" : "flex-1 overflow-y-auto px-5 pb-6"}`}>
        <div>
          <div className="font-display text-3xl font-semibold text-gold">{priceLabel}</div>
          <div className="mt-1 text-xs uppercase tracking-wider">
            {claim ? (
              <span className="text-muted">
                Owned by <span className="text-ink">{claim.owner_name}</span>
                {" · "}
                <span className="text-gold">{priceLabel} to acquire</span>
              </span>
            ) : (
              <span className="text-cyan">Available</span>
            )}
          </div>
          {claim && (
            <p className="mt-2 text-sm text-muted leading-relaxed">
              Anyone can acquire this territory for 1.5× the previous purchase price.
            </p>
          )}
        </div>

        <section>
          <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted">Market</h3>
          <dl className="mt-2 space-y-2 border-t border-panel-border pt-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Current value</dt>
              <dd className="font-mono text-ink">{priceLabel}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Status</dt>
              <dd className={claim ? "text-gold" : "text-cyan"}>
                {claim ? "Owned" : "Available"}
              </dd>
            </div>
            {claim && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Last claimed</dt>
                <dd className="font-mono text-ink">
                  {new Date(claim.claimed_at).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section>
          <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted">About</h3>
          <dl className="mt-2 space-y-2 border-t border-panel-border pt-2 text-sm">
            {formatPopulation(territory.population) && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Population</dt>
                <dd className="font-mono text-ink">{formatPopulation(territory.population)}</dd>
              </div>
            )}
            {formatGdp(territory.gdp) && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">GDP</dt>
                <dd className="font-mono text-ink">{formatGdp(territory.gdp)}</dd>
              </div>
            )}
            {territory.region && territory.layer !== "country" && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">
                  {territory.layer === "uk_district" ? "Nation" : "Country"}
                </dt>
                <dd className="text-ink text-right">{territory.region}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Type</dt>
              <dd className="text-ink">{layerLabel(territory.layer)}</dd>
            </div>
          </dl>
        </section>

        <section className="space-y-2 border-t border-panel-border pt-4">
          <input
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Name on the deed"
            maxLength={40}
            className="w-full rounded-sm border border-panel-border bg-ocean px-3 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-cyan focus:outline-none"
          />
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Link (optional)"
            maxLength={200}
            className="w-full rounded-sm border border-panel-border bg-ocean px-3 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-cyan focus:outline-none"
          />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <button
            type="button"
            onClick={handleClaim}
            disabled={loading}
            className="w-full rounded-sm bg-gold px-4 py-3 font-display text-base font-semibold tracking-wide text-ocean transition hover:brightness-110 disabled:opacity-50"
          >
            {loading
              ? "Opening checkout…"
              : claim
                ? `Take ${territory.name} — ${priceLabel}`
                : `Claim ${territory.name} — ${priceLabel}`}
          </button>
        </section>
      </div>
    </aside>
  );
}
