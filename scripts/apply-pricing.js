/**
 * Sets a FLAT starting price for every feature in each of the three
 * claimable layers — UK districts, world countries, and major world
 * cities — and separately attaches population/GDP as display trivia
 * only (shown in the claim panel, does not affect price).
 *
 * Why flat, not tiered by population/GDP: an earlier version tiered
 * starting prices by population, then GDP, and both had the same
 * fatal flaw — nobody is going to pay £87,500 to be the first person
 * ever to claim the USA on a brand new site with no traffic. A
 * destination price with no path to it just means that tile never
 * sells. Every real "claim a thing" site (outbid.lol, warmap.lol)
 * starts everything at the same low price and lets ACTUAL repeated
 * bidding — the 1.5x steal multiplier in lib/types.ts — discover
 * value over time. If the USA is worth more than Tuvalu, that shows
 * up in how many times people actually pay to take it off each
 * other, not in a number this script guesses on day one.
 *
 * This script still joins population/GDP data and writes it onto each
 * feature (as `population` or `gdp`) purely so the claim panel can
 * show it as trivia — "GDP: $27.4T" — with zero effect on price.
 *
 * OUTPUT:
 *   - public/data/{towns,countries,cities}.geojson, each with
 *     `price_pence` (flat per layer) and a trivia metric added to
 *     every feature
 *   - lib/town-prices.json, a flat {code: price_pence} lookup covering
 *     ALL THREE layers by their globally-unique code prefix (uk:, co:,
 *     ci:) — this is what /api/checkout reads server-side so a price
 *     can never be spoofed from the browser.
 *
 * INPUTS (optional — only needed for the trivia display, not price):
 *   - data/population-uk.csv   code,name,population  (LAD codes)
 *   - data/gdp-countries.csv   code,name,gdp          (ISO3 codes)
 *   - cities already carry population directly in cities.geojson.
 *
 * Run: node scripts/apply-pricing.js
 */
const fs = require("fs");
const path = require("path");

// ---- Tune these per layer -------------------------------------------
// startPence is what EVERY unclaimed feature in this layer costs to
// claim for the first time — deliberately low and deliberately flat.
// Once claimed, the existing 1.5x steal multiplier (see lib/types.ts)
// takes over and the price grows from real demand, not a guess.
const LAYERS = {
  uk_district: {
    prefix: "uk",
    geojsonPath: "public/data/towns.geojson",
    csvPath: "data/population-uk.csv",
    metricColumn: "population",
    startPence: 100, // £1
  },
  country: {
    prefix: "co",
    geojsonPath: "public/data/countries.geojson",
    csvPath: "data/gdp-countries.csv",
    metricColumn: "gdp",
    startPence: 500, // £5
  },
  city: {
    prefix: "ci",
    geojsonPath: "public/data/cities.geojson",
    csvPath: null, // population is already embedded in cities.geojson
    metricColumn: "population",
    startPence: 200, // £2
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

function priceLayer(layerKey, config) {
  const geojsonPath = path.join(root, config.geojsonPath);
  if (!fs.existsSync(geojsonPath)) {
    console.log(`  [skip] ${geojsonPath} not found`);
    return {};
  }
  const geojson = JSON.parse(fs.readFileSync(geojsonPath, "utf8"));
  const metricCol = config.metricColumn || "population";

  // Trivia metric: either join from a CSV, or use whatever's already
  // embedded in the geojson (cities carry population directly).
  let metricByCode = {};
  if (config.csvPath) {
    const csvPath = path.join(root, config.csvPath);
    if (fs.existsSync(csvPath)) {
      const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
      rows.forEach((r) => {
        const val = Number(r[metricCol]);
        if (r.code && !Number.isNaN(val) && val > 0) metricByCode[r.code] = val;
      });
    } else {
      console.log(`  [note] ${csvPath} not found — trivia stat will be blank for this layer, price is unaffected`);
    }
  }

  let matchedTrivia = 0;
  const priceByGlobalCode = {};

  geojson.features.forEach((f) => {
    // Price is flat for every feature regardless of trivia data.
    f.properties.price_pence = config.startPence;

    const metricVal = config.csvPath
      ? metricByCode[f.properties.code]
      : f.properties[metricCol]; // cities: already embedded
    if (metricVal) {
      f.properties[metricCol] = metricVal;
      matchedTrivia++;
    }
    // Drop any leftover tier/price data from the old tiered scripts.
    delete f.properties.tier;

    priceByGlobalCode[`${config.prefix}:${f.properties.code}`] = config.startPence;
  });

  fs.writeFileSync(geojsonPath, JSON.stringify(geojson));
  console.log(`  Wrote ${geojsonPath} — all ${geojson.features.length} features at flat £${(config.startPence / 100).toFixed(2)}`);
  console.log(`  Trivia (${metricCol}) matched for ${matchedTrivia} / ${geojson.features.length} features`);

  return priceByGlobalCode;
}

function main() {
  let allPrices = {};
  Object.entries(LAYERS).forEach(([layerKey, config]) => {
    console.log(`\n=== ${layerKey} ===`);
    const prices = priceLayer(layerKey, config);
    allPrices = { ...allPrices, ...prices };
  });

  fs.writeFileSync(outLookupPath, JSON.stringify(allPrices));
  console.log(`\nWrote ${outLookupPath} with ${Object.keys(allPrices).length} priced codes total`);
}

main();
