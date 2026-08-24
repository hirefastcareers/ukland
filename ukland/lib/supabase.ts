import { createClient } from "@supabase/supabase-js";

// Public, browser-safe client — used for reading current claims live.
// Reads are open to anyone (RLS policy: select for all). Writes only
// happen server-side after a Stripe webhook confirms payment.
export function supabaseBrowser() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

// Server-only client using the service role key. Never import this
// from a client component — only from route handlers.
export function supabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}
