import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { colorForOwner } from "@/lib/map";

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
