# UKLAND

Three claimable layers on one world map:

- **240 countries** (everywhere except the UK, which uses the district
  layer below instead)
- **380 UK local authority districts** (Hartlepool, Westminster,
  Highland, etc. — the detail layer for "buy your hometown")
- **1,500 major world cities** (points, sit on top of both — you can
  own "Paris" separately from whoever owns France)

Buy an unclaimed one at its starting price. Anyone can seize a claimed
one from you for 1.5× what they paid. Ordnance Survey-style visual
identity throughout.

## What's real vs. stubbed

- **Boundaries + population: all real.**
  - Countries: Natural Earth via `datasets/geo-countries` (public
    domain), population via `dr5hn/countries-states-cities-database`
    (242 of 240 matched). A handful of uninhabited/military/disputed
    slivers (Siachen Glacier, Guantanamo Bay, etc.) were dropped
    entirely — no population, not a real draw to own. Somaliland,
    Kosovo and Northern Cyprus are kept with working (non-ISO)
    internal codes since they're real, populated, commonly-mapped
    territories even though contested.
  - UK districts: ONS/OS boundary data, same as before — still ships
    with a flat £1 placeholder price until you run the pricing script
    with a real population CSV (see below).
  - Cities: Natural Earth populated places via SimpleMaps, filtered to
    population > 300,000 plus at least the top 2 per country so every
    country has something clickable inside it.
- **Payments: wired up, needs your Stripe keys** — same as before, now
  layer-aware (`/api/checkout` validates the layer and prices from the
  right tier ladder).
- **Database: needs a Supabase project** — `supabase/schema.sql` now
  has a `layer` column so all three types share one `claims` table.

## Pricing — rank-tiered per layer, not one global curve

`scripts/apply-pricing.js` prices all three layers in one run. Each
layer has its own tier ladder (countries and cities currently priced
for real; UK still needs its population CSV — see the tier config at
the top of the script, right next to `LAYERS`):

```
countries   micro/small/mid/major/superpower   £5 → £200,000
cities      outpost/regional/capital-city/megacity   £2 → £10,000
uk_district hamlet/town/city/capital/crown   £1 → £15,000  (needs data/population-uk.csv)
```

Same reasoning as before: population within each set is heavily
skewed (a handful of huge outliers, then a long tail), so ranking
first and pricing by tier band is a deliberate choice about how much
of the map should feel cheap vs. contested, not something a smooth
curve stumbles into by accident.

To switch on real UK pricing (currently the only layer still flat):
1. Download ONS mid-year population estimates (England & Wales) + NRS
   for Scotland — links in the script's UK section.
2. Save as `data/population-uk.csv` (columns: `code,name,population`,
   LAD codes).
3. Run `node scripts/apply-pricing.js` again — it reprices all three
   layers in one pass and regenerates `lib/town-prices.json`.

## Design decisions worth knowing about before you launch

- **Country borders are politically live in a way UK district borders
  aren't.** Taiwan, Kashmir, Northern Cyprus, Western Sahara,
  Israel/Palestine — however these are drawn, someone will object.
  This map uses Natural Earth's standard rendering as-is; if you get
  complaints, that's the tradeoff of doing a world map at all, not a
  bug to fix.
- **This now competes directly with warmap.lol/mapbid.lol on the
  country layer** rather than filling a gap the way the UK-only
  version did. The UK district layer and the city layer are the actual
  differentiation — lead with those in any launch messaging rather
  than "buy a country," which has already been done.
- A "no refunds" framing like warmap's copy still fits — the sting of
  losing something you paid for is what makes seizing it back
  compelling.

## Attribution (keep this)

Country boundaries: Natural Earth (public domain) via
datasets/geo-countries. Country population: dr5hn/countries-states-
cities-database. City data: Natural Earth Populated Places via
SimpleMaps.com (CC BY / MIT, attribution appreciated). UK boundaries:
Contains Ordnance Survey, Office for National Statistics and National
Records Scotland data © Crown copyright and database right, via
martinjc/UK-GeoJSON (CC BY 4.0).
