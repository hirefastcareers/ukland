"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import type { Claim } from "@/lib/types";

const WorldMap = dynamic(() => import("./WorldMap"), { ssr: false });

export default function MapShell() {
  const [claims, setClaims] = useState<Record<string, Claim>>({});
  const [configured, setConfigured] = useState(true);
  const [bannerDismissed, setBannerDismissed] = useState(false);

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
        data.forEach((c: Claim) => (map[c.code] = c));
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

  return (
    <div className="relative w-full h-full">
      <WorldMap claims={claims} />
      {!configured && !bannerDismissed && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-paper border-2 border-ink px-4 py-2 shadow-[4px_4px_0_rgba(28,43,51,0.3)] max-w-md text-center z-10">
          <p className="text-sm">
            Database not connected yet — the map works, but claims won't
            save. Add your Supabase keys as env vars in Vercel to enable
            payments.
          </p>
          <button
            onClick={() => setBannerDismissed(true)}
            className="text-xs text-ink/60 underline mt-1"
          >
            dismiss
          </button>
        </div>
      )}
    </div>
  );
}
