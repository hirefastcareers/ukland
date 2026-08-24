"use client";

import { useState } from "react";

type Props = {
  code: string;
  layer: "country" | "uk_district" | "city";
  name: string;
  country: string; // layer label, e.g. "Country" / "UK District" / "City"
  trivia: string | null; // e.g. "GDP: $3.03T" or "Population: 68,265,209"
  currentOwner: string | null;
  askingPricePence: number;
  onClose: () => void;
};

export default function ClaimPanel({
  code,
  layer,
  name,
  country,
  trivia,
  currentOwner,
  askingPricePence,
  onClose,
}: Props) {
  const [ownerName, setOwnerName] = useState("");
  const [link, setLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const price = (askingPricePence / 100).toFixed(2);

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
        body: JSON.stringify({ code, layer, name, ownerName, link }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");
      window.location.href = data.url; // redirect to Stripe Checkout
    } catch (e: any) {
      setError(e.message);
      setLoading(false);
    }
  }

  return (
    <div className="absolute top-4 right-4 w-[320px] bg-paper border-2 border-ink shadow-[6px_6px_0_rgba(28,43,51,0.3)]">
      <div className="flex items-center justify-between px-4 py-2 border-b-2 border-ink bg-ink text-paper">
        <span className="font-mono text-xs tracking-widest uppercase">
          Title Deed · Draft
        </span>
        <button onClick={onClose} className="text-paper text-lg leading-none">
          ×
        </button>
      </div>

      <div className="p-4 space-y-3">
        <div>
          <div className="font-display text-2xl leading-tight">{name}</div>
          <div className="font-mono text-xs text-ink/60">
            {country}
            {trivia ? ` · ${trivia}` : ""}
          </div>
        </div>

        <div className="border-t border-gridline pt-3 text-sm">
          {currentOwner ? (
            <>
              <div className="text-ink/70">Currently held by</div>
              <div className="font-semibold">{currentOwner}</div>
            </>
          ) : (
            <div className="text-claimed font-semibold">Unclaimed</div>
          )}
        </div>

        <div className="border-t border-gridline pt-3">
          <div className="text-ink/70 text-sm">
            {currentOwner ? "Price to seize (1.5×)" : "Price to claim"}
          </div>
          <div className="font-display text-3xl text-survey">£{price}</div>
        </div>

        <div className="border-t border-gridline pt-3 space-y-2">
          <input
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Name on the deed"
            className="w-full border border-ink/40 bg-white px-3 py-2 text-sm font-mono focus:outline-none focus:border-survey"
            maxLength={40}
          />
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Link (optional)"
            className="w-full border border-ink/40 bg-white px-3 py-2 text-sm font-mono focus:outline-none focus:border-survey"
            maxLength={200}
          />
          {error && <div className="text-contested text-xs">{error}</div>}
          <button
            onClick={handleClaim}
            disabled={loading}
            className="w-full bg-survey text-paper font-display text-lg py-2 border-2 border-ink hover:brightness-110 disabled:opacity-50"
          >
            {loading ? "Drafting…" : currentOwner ? "Seize this" : "Claim this"}
          </button>
        </div>
      </div>
    </div>
  );
}
