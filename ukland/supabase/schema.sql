-- Run this in Supabase's SQL editor to set up the claims table.
-- One table covers all three claimable layers: world countries, UK
-- districts, and major cities. `code` is globally unique across all
-- three (prefixed co:/uk:/ci: — see lib/types.ts).

create table if not exists claims (
  code text primary key,          -- e.g. "co:FRA", "uk:E06000001", "ci:london-GBR"
  layer text not null check (layer in ('country', 'uk_district', 'city')),
  name text not null,
  owner_name text not null,
  owner_link text,
  price_paid integer not null,    -- pence
  color text not null,
  claimed_at timestamptz not null default now()
);

create index if not exists claims_layer_idx on claims (layer);

alter table claims enable row level security;

-- Anyone can read the current state of the map.
create policy "public read" on claims
  for select using (true);

-- No public inserts/updates — only the service role key (used by the
-- Stripe webhook route) can write. Do not add an insert/update policy
-- for the anon key.

-- Turn on realtime so connected browsers see claims update live.
alter publication supabase_realtime add table claims;
