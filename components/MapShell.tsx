"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import type { Claim } from "@/lib/types";

const WorldMap = dynamic(() => import("./WorldMap"), { ssr: false });

export default function MapShell() {
  const [claims, setClaims] = useState<Record<string, Claim>>({});
  const [configured, setConfigured] = useState(true);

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

    // Live updates: when someone else claims/steals a town, repaint for
    // everyone watching without a refresh.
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

  if (!configured) {
    return (
      <div className="w-full h-full flex items-center justify-center survey-grid">
        <div className="bg-paper border-2 border-ink p-6 max-w-md text-center shadow-[6px_6px_0_rgba(28,43,51,0.3)]">
          <p className="font-display text-xl mb-2">Map data connected. Database not yet.</p>
          <p className="text-sm text-ink/70">
            Add your Supabase URL and anon key to <code>.env.local</code> to
            start recording claims. The map itself works right now — try
            clicking a district.
          </p>
        </div>
      </div>
    );
  }

  return <WorldMap claims={claims} />;
}
