const fs = require('fs');
const assert = require('assert');

console.log('=== TEST SUITE: Prices Engine & prices.json Integration ===\n');

// 1. Verify prices.json exists and structure
assert(fs.existsSync('prices.json'), 'prices.json must exist');
const prices = JSON.parse(fs.readFileSync('prices.json', 'utf8'));
assert(Array.isArray(prices), 'prices.json must be an array');
assert(prices.length > 0, 'prices.json must have items');

console.log(`--- TEST 1: prices.json Schema & Integrity (${prices.length} items) ---`);
const validUnits = new Set(['шт', 'м²', 'м.п.', 'компл.']);
const validStatuses = new Set(['ориентировочно', 'проверено']);

prices.forEach((p, idx) => {
  assert(p.id && typeof p.id === 'string', `Item #${idx} must have string id`);
  assert(p.name && typeof p.name === 'string', `Item ${p.id} must have name`);
  assert(p.category && typeof p.category === 'string', `Item ${p.id} must have category`);
  assert(validUnits.has(p.unit), `Item ${p.id} unit '${p.unit}' must be valid`);
  assert(typeof p.priceKzt === 'number' && p.priceKzt >= 0, `Item ${p.id} priceKzt must be >= 0`);
  assert(validStatuses.has(p.status), `Item ${p.id} status '${p.status}' must be valid`);
  assert(p.source === 'не указан' || typeof p.source === 'string', `Item ${p.id} source must be string`);
  assert(/^\d{4}-\d{2}-\d{2}$/.test(p.updatedAt), `Item ${p.id} updatedAt '${p.updatedAt}' must match YYYY-MM-DD`);
});
console.log('  ✅ PASS: All items have valid id, name, category, unit, priceKzt, status, source, updatedAt');

// 2. Verify prices_export.csv
console.log('\n--- TEST 2: prices_export.csv Integrity ---');
assert(fs.existsSync('prices_export.csv'), 'prices_export.csv must exist');
const csvContent = fs.readFileSync('prices_export.csv', 'utf8');
const csvLines = csvContent.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
const header = csvLines[0];
assert.strictEqual(header, 'id;name;category;unit;текущая цена;размеры или характеристики', 'CSV header must match required columns');
assert.strictEqual(csvLines.length - 1, prices.length, `CSV line count (${csvLines.length - 1}) must match prices.json item count (${prices.length})`);
console.log(`  ✅ PASS: CSV has header and ${csvLines.length - 1} rows matching prices.json`);

// Category count breakdown
const catCounts = {};
prices.forEach(p => {
  const main = p.category.split(' / ')[0];
  catCounts[main] = (catCounts[main] || 0) + 1;
});
console.log('  Category breakdown:');
for (const [k, v] of Object.entries(catCounts)) {
  console.log(`    - ${k}: ${v} позиций`);
}

// 3. Test NexoraStore Integration & Villa Grand Total
console.log('\n--- TEST 3: NexoraStore Pricing & Villa Estimate Total ---');
global.window = global;
global.localStorage = { getItem: () => null, setItem: () => null, removeItem: () => null };
require('./nexora-data.js');
const store = global.NexoraStore;
store.init();
store.loadPrices(prices);

const state = store.getState();
const est = state.estimate.summary;
console.log('  Villa estimate summary:', est);
assert.strictEqual(est.grandTotal, 66120000, `Villa grandTotal must be 66 120 000 ₸ (got ${est.grandTotal})`);
assert.strictEqual(est.furnitureAppliances, 24020000, `Furniture appliances sum must be 24 020 000 ₸ (got ${est.furnitureAppliances})`);
console.log('  ✅ PASS: Villa estimate grandTotal is exactly 66 120 000 ₸ and furniture is 24 020 000 ₸');

// 4. Test Missing ID Fallback and 'цена не найдена' flag
console.log('\n--- TEST 4: Missing ID Fallback & Price Status ---');
const found = store.getPriceItem('furn_sofa_flexform');
assert(!found.missing, 'Known item must not be missing');
assert.strictEqual(found.status, 'ориентировочно', 'Known item status must be ориентировочно');
assert.strictEqual(found.priceKzt, 1450000, 'Flexform sofa price must match 1 450 000 ₸');

const missing = store.getPriceItem('unknown_future_object_999');
assert(missing.missing, 'Unknown item must be marked as missing');
assert.strictEqual(missing.status, 'цена не найдена', 'Unknown item must have status цена не найдена');
console.log('  ✅ PASS: Known item resolves with status "ориентировочно"; missing item returns fallback and "цена не найдена"');

// 5. Test Relevance Date
console.log('\n--- TEST 5: Price Relevance Date ---');
const relDate = store.getPricesRelevanceDate();
assert(/^\d{4}-\d{2}-\d{2}$/.test(relDate), `Relevance date '${relDate}' must be valid YYYY-MM-DD`);
console.log(`  ✅ PASS: Price relevance date is ${relDate}`);

// 6. Test .vercelignore
console.log('\n--- TEST 6: .vercelignore Verification ---');
const vercelIgnore = fs.readFileSync('.vercelignore', 'utf8');
assert(!vercelIgnore.includes('prices.json'), 'prices.json must NOT be ignored in .vercelignore');
assert(!vercelIgnore.includes('prices_export.csv'), 'prices_export.csv must NOT be ignored in .vercelignore');
console.log('  ✅ PASS: prices.json and prices_export.csv are NOT ignored in .vercelignore');

console.log('\n========================================');
console.log('ALL TESTS PASSED SUCCESSFULLY!');
console.log('========================================');
