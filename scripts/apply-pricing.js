/**
 * Computes rank-tiered starting prices for all three claimable layers —
 * UK districts, world countries, and major world cities — and writes:
 *   - public/data/{towns,countries,cities}.geojson, each with
 *     `price_pence`, a metric field (population or gdp), and `tier`
 *     added to every feature
 *   - lib/town-prices.json, a flat {code: price_pence} lookup covering
 *     ALL THREE layers by their globally-unique code prefix (uk:, co:,
 *     ci:) — this is what /api/checkout reads server-side so a price
 *     can never be spoofed from the browser.
 *
 * Why rank-tiered, not a smooth curve on raw population/GDP: both are
 * heavily skewed within every one of these three sets (a handful of
 * huge outliers, then a long tail of similar-sized smaller ones). A
 * smooth curve crushes most of the map toward the floor price no
 * matter how it's tuned, because that's just where the data sits.
 * Ranking first and pricing by tier makes the SHAPE of the map (how
 * much feels cheap/disposable vs genuinely contested) something you
 * choose directly via each tier's `share`, not something you discover
 * by accident.
 *
 * Why countries are priced by GDP, not population: an earlier version
 * used population and it put Brazil (213M people) a full tier above
 * Australia (27M) despite Australia's economy being nearly as large
 * ($1.7T vs $2.2T). Nobody buying a country here cares about
 * headcount — they're buying wealth/prestige/recognition, and GDP
 * tracks that far better. Population is still the right metric for
 * the UK district and city layers, where a bigger town or city really
 * is a bigger prize in a way that isn't about wealth.
 *
 * INPUTS (see the per-layer LAYERS config below for exact paths):
 *   - data/population-uk.csv   code,name,population  (LAD codes)
 *   - data/gdp-countries.csv   code,name,gdp          (ISO3 codes)
 *   - cities already carry population directly in cities.geojson, no
 *     separate CSV needed for that layer.
 *
 * Run: node scripts/apply-pricing.js
 */
const fs = require("fs");
const path = require("path");

// ---- Tune these per layer -------------------------------------------
// Each layer gets its own tier ladder because the three metrics are on
// totally different scales (UK district population ~2k-1.1m, country
// GDP ~$60m-$27tn, major city population ~50k-37m) and you may want a
// different feel for each — e.g. countries could have a much higher
// ceiling than UK districts since "buy France" is a bigger flex than
// "buy a borough".
const LAYERS = {
  uk_district: {
    prefix: "uk",
    geojsonPath: "public/data/towns.geojson",
    csvPath: "data/population-uk.csv",
    tiers: [
      { name: "hamlet", share: 0.50, minPence: 100, maxPence: 500 },
      { name: "town", share: 0.30, minPence: 1_000, maxPence: 5_000 },
      { name: "city", share: 0.15, minPence: 10_000, maxPence: 50_000 },
      { name: "capital", share: 0.04, minPence: 100_000, maxPence: 500_000 },
      { name: "crown", share: 0.01, minPence: 500_000, maxPence: 1_500_000 },
    ],
  },
  country: {
    prefix: "co",
    geojsonPath: "public/data/countries.geojson",
    csvPath: "data/gdp-countries.csv",
    metricColumn: "gdp", // wealth/prestige, not headcount — see note above LAYERS
    tiers: [
      { name: "micro", share: 0.40, minPence: 500, maxPence: 2_500 }, // £5-£25
      { name: "small", share: 0.30, minPence: 5_000, maxPence: 25_000 }, // £50-£250
      { name: "mid", share: 0.20, minPence: 50_000, maxPence: 250_000 }, // £500-£2,500
      { name: "major", share: 0.08, minPence: 500_000, maxPence: 2_500_000 }, // £5,000-£25,000
      { name: "superpower", share: 0.02, minPence: 5_000_000, maxPence: 20_000_000 }, // £50,000-£200,000
    ],
  },
  city: {
    prefix: "ci",
    geojsonPath: "public/data/cities.geojson",
    csvPath: null, // population is already embedded in cities.geojson
    tiers: [
      { name: "outpost", share: 0.50, minPence: 200, maxPence: 1_000 }, // £2-£10
      { name: "regional", share: 0.30, minPence: 2_000, maxPence: 10_000 }, // £20-£100
      { name: "capital-city", share: 0.15, minPence: 20_000, maxPence: 100_000 }, // £200-£1,000
      { name: "megacity", share: 0.05, minPence: 200_000, maxPence: 1_000_000 }, // £2,000-£10,000
    ],
  },
};
// -----------------------------------------------------------------------

const root = path.join(__dirname, "..");
const outLookupPath = path.join(root, "lib/town-prices.json");

function parseCsv(text) {
  const [header, ...rows] = text.trim().split("\n");
  const cols = header.split(",").map((c) => c.trim().toLowerCase());
  return rows.map((row) => {
    const cells = row.split(",");
    const obj = {};
    cols.forEach((c, i) => (obj[c] = cells[i]?.trim()));
    return obj;
  });
}

function buildTierBounds(tiers, totalCount) {
  let cursor = 0;
  return tiers.map((tier) => {
    const count = Math.round(tier.share * totalCount);
    const bounds = { ...tier, startRank: cursor, endRank: cursor + count };
    cursor += count;
    return bounds;
  });
}

function priceLayer(layerKey, config) {
  const geojsonPath = path.join(root, config.geojsonPath);
  if (!fs.existsSync(geojsonPath)) {
    console.log(`  [skip] ${geojsonPath} not found`);
    return {};
  }
  const geojson = JSON.parse(fs.readFileSync(geojsonPath, "utf8"));

  // Metric source: either a CSV to join, or already embedded in the
  // geojson (cities layer carries `population` directly).
  let metricByFeatureIndex = geojson.features.map((f) => f.properties.population || null);
  if (config.csvPath) {
    const csvPath = path.join(root, config.csvPath);
    const metricCol = config.metricColumn || "population";
    if (!fs.existsSync(csvPath)) {
      console.log(`  [skip] ${csvPath} not found — keeping this layer's existing prices unchanged`);
      // Don't recompute — but don't drop this layer from the lookup
      // either, or a re-run before the CSV exists silently wipes its
      // prices out of lib/town-prices.json. Carry forward whatever
      // price_pence is already baked into the geojson.
      const existing = {};
      geojson.features.forEach((f) => {
        if (f.properties.price_pence !== undefined) {
          existing[`${config.prefix}:${f.properties.code}`] = f.properties.price_pence;
        }
      });
      return existing;
    }
    const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
    const byCode = {};
    rows.forEach((r) => {
      const val = Number(r[metricCol]);
      if (r.code && !Number.isNaN(val) && val > 0) byCode[r.code] = val;
    });
    metricByFeatureIndex = geojson.features.map((f) => byCode[f.properties.code] || null);
  }

  const ranked = geojson.features
    .map((f, i) => ({ feature: f, metric: metricByFeatureIndex[i] }))
    .filter((r) => r.metric)
    .sort((a, b) => a.metric - b.metric);

  console.log(`  Matched population for ${ranked.length} / ${geojson.features.length} features`);

  const tierBounds = buildTierBounds(config.tiers, ranked.length);
  const floorPrice = tierBounds[0].minPence;
  const priceByGlobalCode = {};
  const metricPropName = config.metricColumn || "population";

  ranked.forEach((entry, rank) => {
    const tier =
      tierBounds.find((t) => rank >= t.startRank && rank < t.endRank) ||
      tierBounds[tierBounds.length - 1];
    const posInTier = (rank - tier.startRank) / Math.max(1, tier.endRank - tier.startRank - 1);
    const price = Math.round(tier.minPence + posInTier * (tier.maxPence - tier.minPence));
    entry.feature.properties.price_pence = price;
    entry.feature.properties.tier = tier.name;
    entry.feature.properties[metricPropName] = entry.metric;
    const globalCode = `${config.prefix}:${entry.feature.properties.code}`;
    priceByGlobalCode[globalCode] = price;
  });

  // Unmatched features (no data) default to the cheapest tier.
  geojson.features.forEach((f) => {
    if (f.properties.price_pence === undefined) {
      f.properties.price_pence = floorPrice;
      f.properties.tier = tierBounds[0].name;
      priceByGlobalCode[`${config.prefix}:${f.properties.code}`] = floorPrice;
    }
  });

  fs.writeFileSync(geojsonPath, JSON.stringify(geojson));
  console.log(`  Wrote ${geojsonPath}`);
  tierBounds.forEach((t) => {
    const count = t.endRank - t.startRank;
    console.log(
      `    ${t.name.padEnd(14)} ${String(count).padStart(4)} features   £${(t.minPence / 100).toFixed(2)} - £${(t.maxPence / 100).toFixed(2)}`
    );
  });

  return priceByGlobalCode;
}

function main() {
  let allPrices = {};
  Object.entries(LAYERS).forEach(([layerKey, config]) => {
    console.log(`\n=== ${layerKey} ===`);
    const totalShare = config.tiers.reduce((sum, t) => sum + t.share, 0);
    if (Math.abs(totalShare - 1) > 0.001) {
      console.error(`  Tier shares for ${layerKey} must sum to 1, currently ${totalShare}`);
      return;
    }
    const prices = priceLayer(layerKey, config);
    allPrices = { ...allPrices, ...prices };
  });

  fs.writeFileSync(outLookupPath, JSON.stringify(allPrices));
  console.log(`\nWrote ${outLookupPath} with ${Object.keys(allPrices).length} priced codes total`);
}

main();
