import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature")!;

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err: any) {
    return NextResponse.json({ error: `Webhook error: ${err.message}` }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const m = session.metadata!;
    const supabase = supabaseAdmin();

    await supabase.from("claims").upsert({
      code: m.code,
      layer: m.layer,
      name: m.name,
      owner_name: m.owner_name,
      owner_link: m.owner_link || null,
      price_paid: Number(m.price_paid),
      color: colorForOwner(m.owner_name),
      claimed_at: new Date().toISOString(),
    });
  }

  return NextResponse.json({ received: true });
}

// Deterministic-ish color from the owner's name so the same person's
// towns look consistent without needing a color picker in the UI.
function colorForOwner(name: string) {
  // Palette tuned for the dark atlas — distinct owners, readable on #1B2536 land.
  const palette = [
    "#C9A24B", "#3FC6C0", "#6B8F71", "#D4784A",
    "#5B7FA6", "#A67C52", "#8B6BB0", "#C45C6A",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return palette[hash % palette.length];
}
