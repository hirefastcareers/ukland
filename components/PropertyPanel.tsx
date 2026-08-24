"use client";

import { useEffect, useId, useState } from "react";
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

export default function PropertyPanel({
  territory,
  claim,
  onClose,
  mobile,
}: Props) {
  const titleId = useId();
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
  const typeLine = layerLabel(territory.layer);
  const regionLine =
    territory.layer === "uk_district"
      ? [territory.region, "United Kingdom"].filter(Boolean).join(" · ")
      : territory.region;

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
    ? "absolute inset-x-0 bottom-0 z-30 max-h-[75dvh] overflow-y-auto rounded-t-md border border-b-0 border-panel-border bg-panel shadow-panel animate-slide-up"
    : "absolute top-0 right-0 z-30 flex h-full w-[min(380px,92vw)] flex-col border-l border-panel-border bg-panel/97 shadow-panel backdrop-blur-md animate-slide-in-right";

  return (
    <aside
      className={shell}
      aria-labelledby={titleId}
      role="dialog"
      aria-modal={!mobile}
    >
      {mobile && <div className="sheet-handle mt-3" aria-hidden />}

      {/* LOCATION */}
      <header
        className={`flex items-start justify-between gap-3 ${
          mobile ? "px-5 pb-1" : "px-6 pt-6 pb-2"
        }`}
      >
        <div className="min-w-0">
          <h2
            id={titleId}
            className="font-display text-[1.65rem] font-semibold leading-[1.15] tracking-tight text-ink"
          >
            {territory.name}
          </h2>
          <p className="mt-1.5 text-[13px] text-muted">
            {typeLine}
            {regionLine ? ` · ${regionLine}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close property panel"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm text-muted transition-colors hover:bg-land-hover hover:text-ink"
        >
          <span className="text-xl leading-none" aria-hidden>
            ×
          </span>
        </button>
      </header>

      <div
        className={`space-y-6 ${
          mobile ? "px-5 pb-8" : "flex-1 overflow-y-auto px-6 pb-8"
        }`}
      >
        {/* PRICE + STATUS */}
        <div className="border-t border-panel-border pt-5">
          <div className="font-display text-[2.35rem] font-semibold leading-none tracking-tight text-gold">
            {priceLabel}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-[11px] font-medium uppercase tracking-[0.1em] ${
                claim
                  ? "bg-gold/15 text-gold"
                  : "bg-accent/15 text-accent"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  claim ? "bg-gold" : "bg-accent"
                }`}
                aria-hidden
              />
              {claim ? "Owned" : "Available"}
            </span>
            {claim && (
              <span className="text-[13px] text-muted">
                {priceLabel} to acquire
              </span>
            )}
          </div>
        </div>

        {/* OWNERSHIP */}
        {claim ? (
          <section>
            <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted">
              Ownership
            </h3>
            <div className="mt-2.5 flex items-start gap-3">
              <span
                className="mt-0.5 h-8 w-8 shrink-0 rounded-sm ring-1 ring-panel-border"
                style={{ backgroundColor: claim.color }}
                aria-hidden
              />
              <div className="min-w-0">
                <p className="text-base font-medium text-ink">
                  {claim.owner_link ? (
                    <a
                      href={claim.owner_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-panel-border underline-offset-2 hover:text-gold"
                    >
                      {claim.owner_name}
                    </a>
                  ) : (
                    claim.owner_name
                  )}
                </p>
                <p className="mt-0.5 text-[13px] text-muted">
                  Held since{" "}
                  {new Date(claim.claimed_at).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">
                  Acquire for 1.5× the previous purchase price.
                </p>
              </div>
            </div>
          </section>
        ) : (
          <section>
            <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted">
              Ownership
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Unclaimed. Be the first owner of {territory.name}.
            </p>
          </section>
        )}

        {/* PROPERTY INFORMATION */}
        {(formatPopulation(territory.population) ||
          formatGdp(territory.gdp)) && (
          <section>
            <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted">
              Property information
            </h3>
            <dl className="mt-2.5 space-y-2 text-[13px]">
              {formatPopulation(territory.population) && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Population</dt>
                  <dd className="text-ink">
                    {formatPopulation(territory.population)}
                  </dd>
                </div>
              )}
              {formatGdp(territory.gdp) && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">GDP</dt>
                  <dd className="text-ink">{formatGdp(territory.gdp)}</dd>
                </div>
              )}
            </dl>
          </section>
        )}

        {/* PRIMARY ACTION */}
        <section className="space-y-2.5 border-t border-panel-border pt-5">
          <label className="sr-only" htmlFor="deed-name">
            Name on the deed
          </label>
          <input
            id="deed-name"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Name on the deed"
            maxLength={40}
            autoComplete="name"
            className="w-full border border-panel-border bg-ocean px-3.5 py-3 text-sm text-ink placeholder:text-muted/55 transition-colors focus:border-gold focus:outline-none"
          />
          <label className="sr-only" htmlFor="deed-link">
            Optional link
          </label>
          <input
            id="deed-link"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Link (optional)"
            maxLength={200}
            inputMode="url"
            className="w-full border border-panel-border bg-ocean px-3.5 py-3 text-sm text-ink placeholder:text-muted/55 transition-colors focus:border-gold/60 focus:outline-none"
          />
          {error && (
            <p className="text-[13px] text-red-400" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={handleClaim}
            disabled={loading}
            className="w-full bg-gold px-4 py-3.5 font-display text-[15px] font-semibold tracking-wide text-ocean transition hover:brightness-110 disabled:cursor-wait disabled:opacity-55"
          >
            {loading
              ? "Opening checkout…"
              : claim
                ? `Acquire ${territory.name} — ${priceLabel}`
                : `Buy ${territory.name} — ${priceLabel}`}
          </button>
        </section>
      </div>
    </aside>
  );
}
