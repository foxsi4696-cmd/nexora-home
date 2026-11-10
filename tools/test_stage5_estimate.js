const fs = require('fs');
const path = require('path');

let passed = 0, failed = 0;
function assert(cond, name) {
  if (cond) { console.log(`  PASS: ${name}`); passed++; }
  else { console.log(`  FAIL: ${name}`); failed++; }
}

console.log('\n=== Stage 5: Estimate & Sample Detection Test ===\n');

// Mock localStorage and window
global.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};
global.window = global;

// Load nexora-data.js
const nexoraDataPath = path.join(__dirname, '..', 'nexora-data.js');
eval(fs.readFileSync(nexoraDataPath, 'utf8'));

// Test 1: Villa Total Intact
const store = global.NexoraStore;
store.init();
const villaEstimate = store.getState().estimate.summary.grandTotal;
assert(villaEstimate === 66120000, `Villa estimate strictly 66 120 000 ₸ (got ${villaEstimate})`);

// Test 2: New Empty User Project
const s = store.getState();
s.id = 'proj_user_empty_' + Date.now();
s.isSample = false;
s.projectMeta = { name: 'Мой новый дом', totalArea: 0 };
s.objects = [];
s.walls = [];
s.furnitureItems = [];
s.openings = [];
s.rooms = [];
s.estimate = { summary: {}, breakdown: [] };

store.recalculateEstimate();
const emptyTotal = store.getState().estimate.summary.grandTotal;
assert(emptyTotal === 0, `Empty user project starts with 0 ₸ estimate (got ${emptyTotal})`);

// Add a wall (10m x 3m = 30m2)
store.getState().walls.push({
  id: 'wall_1',
  x1: 0, y1: 0, x2: 10, y2: 0,
  height: 3.0, thickness: 0.2
});
store.recalculateEstimate();
const withWallTotal = store.getState().estimate.summary.grandTotal;
assert(withWallTotal > 0, `Estimate recalculates and increases after adding wall (now ${withWallTotal.toLocaleString('ru-RU')} ₸)`);

// Add furniture
store.getState().furnitureItems.push({
  id: 'furn_sofa_test',
  meshType: 'sofa_flexform',
  price: 450000,
  qty: 1
});
store.recalculateEstimate();
const withFurnTotal = store.getState().estimate.summary.grandTotal;
assert(withFurnTotal > withWallTotal, `Estimate recalculates and increases after adding furniture (now ${withFurnTotal.toLocaleString('ru-RU')} ₸)`);

// Test 3: Sample opened as own, modifying objects recalculates
const sampleData = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'cottage_150.json'), 'utf8'));
Object.assign(store.getState(), sampleData);
store.getState().id = 'proj_user_cottage_custom';
store.getState().isSample = true; // initially sample
store.recalculateEstimate();
const sampleInitialTotal = store.getState().estimate.summary.grandTotal;
assert(sampleInitialTotal > 0, `Sample initial total loaded (${sampleInitialTotal.toLocaleString('ru-RU')} ₸)`);

// User adds furniture via addFurnitureFromCatalog
store.addFurnitureFromCatalog('sofa_flexform');
// Should unlock isSample and recalculate
assert(store.getState().isSample === false, `Modifying sample sets isSample to false`);
const modifiedTotal = store.getState().estimate.summary.grandTotal;
assert(typeof modifiedTotal === 'number' && modifiedTotal > 0, `Modified sample total recalculated (${modifiedTotal.toLocaleString('ru-RU')} ₸)`);

// Test 4: Campus estimates & Complex total equality
const campusMain = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'campus_main.json'), 'utf8'));
const campusDorm = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'campus_dorm.json'), 'utf8'));
const campusLib = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'campus_lib.json'), 'utf8'));
const campusLab = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'campus_lab.json'), 'utf8'));
const campusSport = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'campus_sport.json'), 'utf8'));
const campusComplex = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'complex_campus.json'), 'utf8'));

assert(campusLab.estimate.summary.grandTotal === 520000000, `campus_lab has 520 000 000 ₸`);
assert(campusSport.estimate.summary.grandTotal === 380000000, `campus_sport has 380 000 000 ₸ (differentiated from lab)`);
assert(campusLab.estimate.summary.grandTotal !== campusSport.estimate.summary.grandTotal, `campus_lab and campus_sport estimates are different`);

const corpusesSum = campusMain.estimate.summary.grandTotal +
                    campusDorm.estimate.summary.grandTotal +
                    campusLib.estimate.summary.grandTotal +
                    campusLab.estimate.summary.grandTotal +
                    campusSport.estimate.summary.grandTotal;
const complexTotal = campusComplex.estimate.summary.grandTotal;
assert(corpusesSum === complexTotal, `Complex sum (${corpusesSum.toLocaleString('ru-RU')} ₸) strictly equals corpuses sum (${complexTotal.toLocaleString('ru-RU')} ₸), discrepancy = 0 ₸`);

console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
