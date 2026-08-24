"use client";

import { useEffect, useId, useState } from "react";
import type { Claim } from "@/lib/types";
import { STEAL_MULTIPLIER } from "@/lib/types";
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
  const geoLine =
    territory.layer === "country"
      ? typeLine
      : [typeLine, territory.region].filter(Boolean).join(" · ");
  const countryField =
    territory.layer === "uk_district"
      ? "United Kingdom"
      : territory.layer === "city"
        ? territory.region
        : null;
  const pop = formatPopulation(territory.population);
  const gdp = formatGdp(territory.gdp);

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
    ? "absolute inset-x-0 bottom-0 z-30 max-h-[72dvh] overflow-y-auto rounded-t-md border border-b-0 border-panel-border bg-panel shadow-panel animate-slide-up"
    : "absolute top-0 right-0 z-30 flex h-full w-[min(380px,92vw)] flex-col border-l border-panel-border bg-panel/97 shadow-panel backdrop-blur-md animate-slide-in-right";

  const ctaLabel = claim
    ? `Acquire ${territory.name} — ${priceLabel}`
    : `Claim ${territory.name} — ${priceLabel}`;

  return (
    <aside
      className={shell}
      aria-labelledby={titleId}
      role="dialog"
      aria-modal={!mobile}
    >
      {mobile && <div className="sheet-handle mt-3" aria-hidden />}

      {/* LOCATION — first 3 seconds */}
      <header
        className={`flex items-start justify-between gap-3 ${
          mobile ? "px-5 pb-0" : "px-6 pt-6 pb-1"
        }`}
      >
        <div className="min-w-0">
          <h2
            id={titleId}
            className="font-display text-[1.7rem] font-semibold leading-[1.12] tracking-tight text-ink"
          >
            {territory.name}
          </h2>
          <p className="mt-1.5 text-[13px] text-muted">{geoLine}</p>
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
        className={`space-y-5 ${
          mobile ? "px-5 pb-7" : "flex-1 overflow-y-auto px-6 pb-8"
        }`}
      >
        {/* PRICE + STATUS */}
        <div className="border-t border-panel-border pt-4">
          {claim ? (
            <>
              <p className="text-[11px] uppercase tracking-[0.14em] text-muted">
                Owned by
              </p>
              <p className="mt-1 flex items-center gap-2.5 font-display text-xl font-semibold text-ink">
                <span
                  className="inline-block h-3.5 w-3.5 shrink-0 ring-1 ring-panel-border"
                  style={{ backgroundColor: claim.color }}
                  aria-hidden
                />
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
              <div className="mt-3 font-display text-[2.1rem] font-semibold leading-none tracking-tight text-gold">
                {priceLabel}
              </div>
              <p className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                To acquire
              </p>
            </>
          ) : (
            <>
              <div className="font-display text-[2.35rem] font-semibold leading-none tracking-tight text-gold">
                {priceLabel}
              </div>
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-sm bg-accent/15 px-2 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                Available
              </div>
            </>
          )}
        </div>

        {/* Mobile: CTA early so map stays primary above sheet */}
        {mobile && (
          <PurchaseBlock
            ownerName={ownerName}
            setOwnerName={setOwnerName}
            link={link}
            setLink={setLink}
            error={error}
            loading={loading}
            onClaim={handleClaim}
            ctaLabel={ctaLabel}
            compact
          />
        )}

        {/* PROPERTY */}
        <section>
          <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted">
            Property
          </h3>
          <dl className="mt-2.5 space-y-2 text-[13px]">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Type</dt>
              <dd className="text-ink">{typeLine}</dd>
            </div>
            {countryField && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Country</dt>
                <dd className="text-right text-ink">{countryField}</dd>
              </div>
            )}
            {territory.layer === "uk_district" && territory.region && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Nation</dt>
                <dd className="text-right text-ink">{territory.region}</dd>
              </div>
            )}
            {pop && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Population</dt>
                <dd className="text-ink">{pop}</dd>
              </div>
            )}
            {gdp && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">GDP</dt>
                <dd className="text-ink">{gdp}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* MARKET */}
        <section>
          <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted">
            Market
          </h3>
          <dl className="mt-2.5 space-y-2 text-[13px]">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Current price</dt>
              <dd className="text-gold">{priceLabel}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Status</dt>
              <dd className="text-ink">{claim ? "Owned" : "Available"}</dd>
            </div>
            {claim && (
              <p className="pt-1 text-[12px] leading-relaxed text-muted">
                Anyone can acquire this territory for {STEAL_MULTIPLIER}× the
                previous purchase price.
              </p>
            )}
          </dl>
        </section>

        {!mobile && (
          <PurchaseBlock
            ownerName={ownerName}
            setOwnerName={setOwnerName}
            link={link}
            setLink={setLink}
            error={error}
            loading={loading}
            onClaim={handleClaim}
            ctaLabel={ctaLabel}
          />
        )}
      </div>
    </aside>
  );
}

function PurchaseBlock({
  ownerName,
  setOwnerName,
  link,
  setLink,
  error,
  loading,
  onClaim,
  ctaLabel,
  compact,
}: {
  ownerName: string;
  setOwnerName: (v: string) => void;
  link: string;
  setLink: (v: string) => void;
  error: string | null;
  loading: boolean;
  onClaim: () => void;
  ctaLabel: string;
  compact?: boolean;
}) {
  return (
    <section
      className={`space-y-2.5 ${
        compact ? "" : "border-t border-panel-border pt-5"
      }`}
    >
      <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted">
        Purchase
      </h3>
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
        className="w-full border border-panel-border/80 bg-ocean/80 px-3 py-2.5 text-[13px] text-ink placeholder:text-muted/50 transition-colors focus:border-gold focus:outline-none"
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
        className="w-full border border-panel-border/80 bg-ocean/80 px-3 py-2.5 text-[13px] text-ink placeholder:text-muted/50 transition-colors focus:border-gold/60 focus:outline-none"
      />
      {error && (
        <p className="text-[13px] text-red-400" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={onClaim}
        disabled={loading}
        className="w-full bg-gold px-4 py-3.5 font-display text-[15px] font-semibold uppercase tracking-[0.04em] text-ocean transition hover:brightness-110 active:brightness-95 disabled:cursor-wait disabled:opacity-55"
      >
        {loading ? "Opening checkout…" : ctaLabel}
      </button>
    </section>
  );
}
