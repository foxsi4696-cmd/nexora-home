const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('=== TEST SUITE: Legacy Project Migration & Local Vendor Supabase ===\n');

// 1. Verify vendor/supabase.min.js
console.log('--- TEST 1: vendor/supabase.min.js & index.html Local Script ---');
assert.ok(fs.existsSync('vendor/supabase.min.js'), 'vendor/supabase.min.js must exist');
const supaMin = fs.readFileSync('vendor/supabase.min.js', 'utf8');
assert.ok(supaMin.includes('MIT') && supaMin.includes('Supabase Inc.'), 'Must have MIT license header');
assert.ok(supaMin.length > 200000, 'Must be full Supabase UMD bundle (>200KB)');

const indexHtml = fs.readFileSync('index.html', 'utf8');
assert.ok(indexHtml.includes('<script src="vendor/supabase.min.js"></script>'), 'index.html must load vendor/supabase.min.js');
assert.ok(!indexHtml.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js'), 'index.html must NOT load Supabase from jsdelivr CDN');
console.log('  ✅ PASS: Local vendor/supabase.min.js installed and linked cleanly in index.html');

// 2. Verify assets/fonts subsets (only Latin, Latin-ext, Cyrillic, Cyrillic-ext)
console.log('\n--- TEST 2: assets/fonts Subsets (No Greek, No Vietnamese) ---');
const fontFiles = fs.readdirSync('assets/fonts');
const banned = fontFiles.filter(f => f.includes('vietnamese') || f.includes('greek'));
assert.strictEqual(banned.length, 0, 'No vietnamese or greek font files should remain in assets/fonts');

const fontsCss = fs.readFileSync('assets/fonts/fonts.css', 'utf8');
assert.ok(!fontsCss.includes('vietnamese'), 'fonts.css must NOT contain vietnamese');
assert.ok(!fontsCss.includes('greek'), 'fonts.css must NOT contain greek');

// Verify all URLs in fonts.css exist
const urls = [...fontsCss.matchAll(/url\(['"]?\.\/([^'")]+)['"]?\)/g)].map(m => m[1]);
assert.ok(urls.length > 0, 'Must have active @font-face URLs');
urls.forEach(u => {
  assert.ok(fs.existsSync(path.join('assets/fonts', u)), `Font file ${u} must exist`);
});
console.log(`  ✅ PASS: assets/fonts has 0 greek/vietnamese files; all ${urls.length} font definitions resolve`);

// 3. Verify Legacy Project Furniture Names Normalization
console.log('\n--- TEST 3: Legacy Project Furniture Name Normalization ---');
global.window = {};
require('./nexora-data.js');
const Store = global.window.NexoraStore;
assert.ok(typeof Store.normalizeProjectFurnitureNames === 'function', 'Store.normalizeProjectFurnitureNames must be a function');

const legacyProject = {
  id: 'legacy_proj_old_brands',
  projectMeta: { name: 'Проект со старыми брендами' },
  furnitureItems: [
    {
      id: 'furn_sofa_flexform',
      name: 'Диван Flexform Groundpiece',
      brand: 'Flexform Italy',
      price: 1450000
    },
    {
      id: 'furn_armchair_minotti',
      name: 'Кресло Minotti Aston',
      brand: 'Minotti',
      price: 480000
    },
    {
      id: 'furn_kitchen_island',
      name: 'Остров Boffi K14',
      brand: 'Boffi',
      price: 2400000
    },
    {
      id: 'custom_artisan_table_01',
      name: 'Авторский дубовый стол мастера',
      brand: 'Индивидуальный заказ',
      price: 350000
    }
  ],
  objects: [
    {
      id: 'furn_sofa_flexform',
      name: 'Диван Flexform Groundpiece',
      title: 'Диван Flexform Groundpiece',
      brand: 'Flexform Italy'
    },
    {
      id: 'custom_artisan_table_01',
      name: 'Авторский дубовый стол мастера',
      title: 'Авторский дубовый стол мастера'
    }
  ]
};

// Test in-memory normalization function
const normalized = Store.normalizeProjectFurnitureNames(JSON.parse(JSON.stringify(legacyProject)));

const sofa = normalized.furnitureItems.find(f => f.id === 'furn_sofa_flexform');
assert.strictEqual(sofa.name, 'Модульный диван, премиум-класс', 'Sofa name must be normalized');
assert.strictEqual(sofa.brand, 'Премиум-дизайн', 'Sofa brand must be normalized');

const armchair = normalized.furnitureItems.find(f => f.id === 'furn_armchair_minotti');
assert.strictEqual(armchair.name, 'Лаунж-кресло с подлокотниками, премиум', 'Armchair name must be normalized');
assert.strictEqual(armchair.brand, 'Премиум-дизайн', 'Armchair brand must be normalized');

const kitchen = normalized.furnitureItems.find(f => f.id === 'furn_kitchen_island');
assert.strictEqual(kitchen.name, 'Островная кухня с каменной столешницей, премиум', 'Kitchen island name must be normalized');

// Custom user item with unknown ID must remain untouched!
const custom = normalized.furnitureItems.find(f => f.id === 'custom_artisan_table_01');
assert.strictEqual(custom.name, 'Авторский дубовый стол мастера', 'Custom user item name must NOT be overwritten');
assert.strictEqual(custom.brand, 'Индивидуальный заказ', 'Custom user item brand must NOT be overwritten');

// Objects array titles
const objSofa = normalized.objects.find(o => o.id === 'furn_sofa_flexform');
assert.strictEqual(objSofa.name, 'Модульный диван, премиум-класс');
assert.strictEqual(objSofa.title, 'Модульный диван, премиум-класс');
assert.strictEqual(objSofa.brand, 'Премиум-дизайн');

const objCustom = normalized.objects.find(o => o.id === 'custom_artisan_table_01');
assert.strictEqual(objCustom.name, 'Авторский дубовый стол мастера');
assert.strictEqual(objCustom.title, 'Авторский дубовый стол мастера');

console.log('  ✅ PASS: Known catalog IDs dynamically substituted with generic names, custom IDs preserved');

// 4. Verify Store.setState applies normalization automatically
console.log('\n--- TEST 4: Store.setState In-Memory Dynamic Substitution ---');
Store.setState(JSON.parse(JSON.stringify(legacyProject)));
const stateSofa = Store.getFurnitureById('furn_sofa_flexform');
assert.strictEqual(stateSofa.name, 'Модульный диван, премиум-класс', 'Store state must contain normalized name');
assert.strictEqual(stateSofa.brand, 'Премиум-дизайн', 'Store state must contain normalized brand');

const stateCustom = Store.getFurnitureById('custom_artisan_table_01');
assert.strictEqual(stateCustom.name, 'Авторский дубовый стол мастера', 'Store state must preserve custom name');

console.log('  ✅ PASS: Store.setState correctly normalizes legacy project data without database mutation');

console.log('\n======================================================');
console.log('ALL LEGACY PROJECT & LOCAL VENDOR TESTS PASSED!');
console.log('======================================================');
