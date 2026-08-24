import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { STEAL_MULTIPLIER, BASE_PRICE_PENCE } from "@/lib/types";
import townPrices from "@/lib/town-prices.json";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const VALID_LAYERS = new Set(["country", "uk_district", "city"]);

export async function POST(req: NextRequest) {
  const { code, layer, name, ownerName, link } = await req.json();

  if (!code || !layer || !name || !ownerName?.trim() || !VALID_LAYERS.has(layer)) {
    return NextResponse.json({ error: "Missing or invalid fields" }, { status: 400 });
  }

  // Base price comes from the population-derived lookup (see
  // scripts/apply-pricing.js) — never trust a price the client sent.
  const basePrice = (townPrices as Record<string, number>)[code] ?? BASE_PRICE_PENCE;

  // If already claimed, the price to seize it is 1.5x what the current
  // owner paid, not 1.5x the base price.
  const supabase = supabaseAdmin();
  const { data: existing } = await supabase
    .from("claims")
    .select("price_paid")
    .eq("code", code)
    .maybeSingle();

  const price = existing
    ? Math.round(existing.price_paid * STEAL_MULTIPLIER)
    : basePrice;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "gbp",
          product_data: {
            name: `Claim: ${name}`,
            description: existing
              ? `Acquire ${name} from its current holder`
              : `Claim ${name} for the first time`,
          },
          unit_amount: price,
        },
        quantity: 1,
      },
    ],
    metadata: {
      code,
      layer,
      name,
      owner_name: ownerName.trim().slice(0, 40),
      owner_link: (link || "").slice(0, 200),
      price_paid: String(price),
    },
    success_url: `${req.nextUrl.origin}/?claimed=${encodeURIComponent(code)}`,
    cancel_url: `${req.nextUrl.origin}/`,
  });

  return NextResponse.json({ url: session.url });
}
