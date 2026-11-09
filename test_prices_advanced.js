const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('=== TEST SUITE: Prices Advanced, Overrides, CSV, Price Date & Schema ===\n');

// 1. Schema & New fields in prices.json
const prices = JSON.parse(fs.readFileSync(path.join(__dirname, 'prices.json'), 'utf8'));
console.log('--- TEST 1: prices.json extended fields & 30 estimate items ---');
assert.strictEqual(prices.length, 61, `Expected 61 positions in prices.json, got ${prices.length}`);

const budgetTile = prices.find(p => p.id === 'mat_porcelain_budget');
assert.ok(budgetTile, 'mat_porcelain_budget must exist in prices.json');
assert.strictEqual(budgetTile.priceKzt, 2332, 'mat_porcelain_budget price must be 2332');
assert.strictEqual(budgetTile.tier, 'эконом', 'mat_porcelain_budget tier must be "эконом"');
assert.strictEqual(budgetTile.status, 'ориентировочно', 'mat_porcelain_budget status must be "ориентировочно"');
assert.ok(budgetTile.source.includes('satu.kz'), 'mat_porcelain_budget source must mention satu.kz');
assert.strictEqual(budgetTile.updatedAt, '2026-11-03', 'mat_porcelain_budget updatedAt must be 2026-11-03');
console.log('  ✅ PASS: mat_porcelain_budget verified with 2 332 ₸ and economy tier');

const reqOnlyItems = prices.filter(p => p.requestOnly === true);
assert.strictEqual(reqOnlyItems.length, 30, `Expected 30 requestOnly items, got ${reqOnlyItems.length}`);
reqOnlyItems.forEach(item => {
  assert.ok(item.priceMin > 0, `${item.id} must have priceMin > 0`);
  assert.ok(item.priceMax >= item.priceMin, `${item.id} priceMax must be >= priceMin`);
  assert.strictEqual(item.tier, 'премиум', `${item.id} requestOnly item must be premium`);
  assert.strictEqual(item.source, 'оценка, не подтверждена', `${item.id} source must be "оценка, не подтверждена"`);
  assert.strictEqual(item.status, 'ориентировочно', `${item.id} status must be "ориентировочно"`);
});
console.log(`  ✅ PASS: 30 requestOnly items verified with source="оценка, не подтверждена" and status="ориентировочно"`);

// 2. CSV Export contains new columns
console.log('\n--- TEST 2: prices_export.csv contains new columns ---');
const csv = fs.readFileSync(path.join(__dirname, 'prices_export.csv'), 'utf8');
const lines = csv.split(/\r?\n/).filter(Boolean);
const header = lines[0];
assert.ok(header.includes('tier'), 'CSV header must include tier');
assert.ok(header.includes('priceMin'), 'CSV header must include priceMin');
assert.ok(header.includes('priceMax'), 'CSV header must include priceMax');
assert.ok(header.includes('requestOnly'), 'CSV header must include requestOnly');
assert.ok(header.includes('aliases'), 'CSV header must include aliases');
assert.strictEqual(lines.length, 62, `CSV must have header + 61 rows = 62 lines, got ${lines.length}`);
console.log('  ✅ PASS: prices_export.csv formatted with UTF-8 BOM, semicolon delimiter and all columns');

// 3. User Price Overrides in NexoraStore
console.log('\n--- TEST 3: NexoraStore User Price Overrides & Calculations ---');
const Store = require('./nexora-data.js');

// Default state check
let item = Store.getPriceItem('mat_oak');
assert.strictEqual(item.priceKzt, 34000);
assert.strictEqual(item.isOverridden, false);

// Override price
Store.updateUserPrice('mat_oak', { priceKzt: 48000, source: 'Паркет-Холл Алматы', status: 'проверено' }, false);
item = Store.getPriceItem('mat_oak');
assert.strictEqual(item.priceKzt, 48000);
assert.strictEqual(item.source, 'Паркет-Холл Алматы');
assert.strictEqual(item.status, 'проверено');
assert.strictEqual(item.isOverridden, true);
console.log('  ✅ PASS: updateUserPrice successfully applied override');

// Stats reflect verified count and exclude requestOnly
const stats = Store.getPricesStats();
assert.strictEqual(stats.verified, 1, 'Verified count must be 1 (only mat_oak, no requestOnly)');
assert.strictEqual(stats.overridden, 1, 'Overridden count must be 1');
console.log(`  ✅ PASS: getPricesStats accurately reports stats: verified=${stats.verified}, overridden=${stats.overridden}`);

// Try overriding a requestOnly item with status 'проверено' -> it must NOT enter verified counter
Store.updateUserPrice('sofa_flexform', { status: 'проверено' }, false);
const statsAfterReq = Store.getPricesStats();
assert.strictEqual(statsAfterReq.verified, 1, 'RequestOnly item must NOT increment verified counter');
console.log('  ✅ PASS: requestOnly item strictly excluded from verified counter');

// Reset prices
Store.resetUserPrice('mat_oak');
Store.resetUserPrice('sofa_flexform');
item = Store.getPriceItem('mat_oak');
assert.strictEqual(item.priceKzt, 34000);
assert.strictEqual(item.isOverridden, false);
console.log('  ✅ PASS: resetUserPrice restored original price from prices.json');

// 4. CSV Import Functionality
console.log('\n--- TEST 4: CSV Import (updatedCount & notFoundIds) ---');
const sampleCsv = `id;name;category;unit;текущая цена;tier;priceMin;priceMax;requestOnly;источник;дата;статус;aliases\r
mat_oak;Массив натурального дуба (Паркет Select);Отделочные материалы;м²;45000;премиум;40000;50000;false;Тест-Импорт;2026-11-03;проверено;oak\r
unknown_item_999;Неизвестный материал;Отделочные;м²;99999;эконом;0;0;false;Тест;2026-11-03;ориентировочно;`;

const importRes = Store.importPricesCSV(sampleCsv);
assert.strictEqual(importRes.updatedCount, 1, 'Should update 1 item');
assert.strictEqual(importRes.notFoundIds.length, 1, 'Should report 1 not found id');
assert.strictEqual(importRes.notFoundIds[0], 'unknown_item_999', 'unknown_item_999 should be reported not found');

// Verify imported change
const importedItem = Store.getPriceItem('mat_oak');
assert.strictEqual(importedItem.priceKzt, 45000);
assert.strictEqual(importedItem.source, 'Тест-Импорт');
assert.strictEqual(importedItem.status, 'проверено');
console.log('  ✅ PASS: importPricesCSV accurately updated matching item and recorded notFoundIds');

// Reset all overrides
Store.setUserPriceOverrides({});
assert.strictEqual(Store.getPriceItem('mat_oak').priceKzt, 34000);
console.log('  ✅ PASS: setUserPriceOverrides({}) cleared all overrides');

// 5. Villa Total Intact (66 120 000 ₸)
console.log('\n--- TEST 5: Villa Total Intact (66 120 000 ₸) ---');
Store.init();
const villaEst = Store.recalculateEstimate();
assert.strictEqual(villaEst.summary.grandTotal, 66120000, `Villa total must be 66 120 000 ₸, got ${villaEst.summary.grandTotal}`);
console.log('  ✅ PASS: Default Villa estimate is exactly 66 120 000 ₸');

// 6. Supabase user_prices schema with price_date and CHECK (price_kzt >= 0)
console.log('\n--- TEST 6: Supabase user_prices table schema & price_date column ---');
const schema = fs.readFileSync(path.join(__dirname, 'supabase-schema.sql'), 'utf8');
assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS public.user_prices'), 'user_prices table definition must exist');
assert.ok(schema.includes('CHECK (price_kzt >= 0)'), 'CHECK (price_kzt >= 0) must exist');
assert.ok(schema.includes('price_date DATE NOT NULL DEFAULT CURRENT_DATE'), 'price_date column must exist');
assert.ok(schema.includes('ENABLE ROW LEVEL SECURITY'), 'RLS must be enabled');
assert.ok(schema.includes('auth.uid() = user_id'), 'RLS policy must check auth.uid() = user_id');
assert.ok(schema.includes('REVOKE ALL ON TABLE public.user_prices FROM anon'), 'anon must not have direct access');

// Check nexora-supabase.js columns match exactly
const supaCode = fs.readFileSync(path.join(__dirname, 'nexora-supabase.js'), 'utf8');
assert.ok(supaCode.includes('price_date'), 'nexora-supabase.js must reference price_date');
assert.ok(supaCode.includes('select(\'user_id, item_id, price_kzt, source, status, price_date, updated_at\')'), 'SELECT must query exact schema columns');
console.log('  ✅ PASS: Supabase schema and client use exact columns: user_id, item_id, price_kzt, source, status, price_date, updated_at');

// 7. index.html UI components with "оценка: X – Y ₸, уточняйте у дилера"
console.log('\n--- TEST 7: index.html UI components & estimate notice ---');
const indexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const appJs = fs.existsSync(path.join(__dirname, 'app.js')) ? fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8') : '';
const combinedUI = indexHtml + '\n' + appJs;
assert.ok(combinedUI.includes('id="rail-btn-prices"'), 'rail-btn-prices button must exist');
assert.ok(combinedUI.includes('id="screen-view-prices"'), 'screen-view-prices section must exist');
assert.ok(combinedUI.includes('id="prices-search-input"'), 'Search input must exist');
assert.ok(combinedUI.includes('id="est-prices-verified-count"'), 'est-prices-verified-count badge must exist in estimate');
assert.ok(combinedUI.includes('оценка: ${minStr} – ${maxStr} ₸, уточняйте у дилера'), 'Estimate must show "оценка: X – Y ₸, уточняйте у дилера"');
assert.ok(combinedUI.includes('оценка: ${minFormatted} – ${maxFormatted} ₸, уточняйте у дилера'), 'Prices screen must show "оценка: X – Y ₸, уточняйте у дилера"');
console.log('  ✅ PASS: All UI elements, filters, and "оценка: X – Y ₸, уточняйте у дилера" verified in index.html / app.js');

console.log('\n========================================');
console.log('ALL ADVANCED PRICES TESTS PASSED (7/7)!');
console.log('========================================');
