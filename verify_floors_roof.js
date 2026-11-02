/**
 * verify_floors_roof.js
 * Comprehensive automated test suite for Parts 1, 2, and 3.
 * Can run under Node.js with mock environment or browser.
 */

// Simple headless mocks
if (typeof window === 'undefined') {
  global.window = global;
  global.window.addEventListener = () => {};
  global.window.removeEventListener = () => {};
  global.localStorage = {
    _data: {},
    getItem(k) { return this._data[k] || null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; }
  };
  global.document = {
    readyState: 'complete',
    addEventListener: () => {},
    getElementById: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: { add(){}, remove(){} } }),
    body: { appendChild(){} }
  };
}

let passCount = 0;
let failCount = 0;

function assert(cond, msg) {
  if (cond) {
    console.log(`  ✅ PASS: ${msg}`);
    passCount++;
  } else {
    console.error(`  ❌ FAIL: ${msg}`);
    failCount++;
  }
}

async function runTests() {
  console.log('=== TEST SUITE: Floors & Roof (Parts 1 & 2) ===\n');

  // Load modules
  require('./nexora-data.js');
  require('./nexora-builder.js');
  require('./nexora-floors-roof.js');

  const store = global.NexoraStore;
  const builder = global.NexoraBuilder;

  store.init();

  // Reset to clean custom project (not default villa)
  store.setState({
    projectMeta: {
      name: 'ТЕСТОВЫЙ ДОМ',
      totalArea: 150.0,
      floorsCount: 1,
      ceilingHeight: 3.0
    },
    floors: [
      { id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0.0, height: 3.0, visible: true, active: true }
    ],
    walls: [
      { id: 'w1', floorId: 'floor_1', floor: 1, start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, height: 3.0, thickness: 0.2 },
      { id: 'w2', floorId: 'floor_1', floor: 1, start: { x: 10, z: 0 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.2 },
      { id: 'w3', floorId: 'floor_1', floor: 1, start: { x: 10, z: 8 }, end: { x: 0, z: 8 }, height: 3.0, thickness: 0.2 },
      { id: 'w4', floorId: 'floor_1', floor: 1, start: { x: 0, z: 8 }, end: { x: 0, z: 0 }, height: 3.0, thickness: 0.2 }
    ],
    rooms: [
      { id: 'r1', floorId: 'floor_1', name: 'Гостиная', points: [{x:0,z:0},{x:10,z:0},{x:10,z:8},{x:0,z:8}], floorMatId: 'oak', area: 80 }
    ],
    openings: [
      { id: 'd1', wallId: 'w1', floorId: 'floor_1', type: 'door', w: 0.9, h: 2.1 }
    ],
    estimate: {
      summary: {
        constructionMaterials: 10000000,
        interiorFinishing: 5000000,
        furnitureAppliances: 0,
        engineeringInstall: 2000000,
        lightingDecor: 1000000,
        totalFurnitureAndEquipment: 3000000,
        grandTotal: 21000000
      },
      breakdown: []
    },
    furnitureItems: [],
    objects: []
  });

  // ─── TEST 1: Floors creation up to 3 floors ───
  console.log('--- TEST 1: Multi-Floor Management (1-6 floors) ---');
  assert(builder.getFloors().length === 1, 'Initial state has 1 floor');
  
  const f2 = builder.addFloor();
  assert(f2 && f2.id === 'floor_2', 'Added floor 2 successfully');
  assert(f2.elevation === 3.0, `Floor 2 elevation is 3.0m (got ${f2.elevation})`);

  const f3 = builder.addFloor();
  assert(f3 && f3.id === 'floor_3', 'Added floor 3 successfully');
  assert(f3.elevation === 6.0, `Floor 3 elevation is 6.0m (got ${f3.elevation})`);
  assert(builder.getFloors().length === 3, 'Total floors count is 3');

  // ─── TEST 2: Active Floor Switching ───
  console.log('\n--- TEST 2: Active Floor Switching ---');
  builder.setActiveFloor('floor_2');
  assert(builder.activeFloorId === 'floor_2', 'Active floor switched to floor_2');
  assert(builder.getActiveFloor().name === '2-й этаж', 'getActiveFloor returned correct floor');

  // ─── TEST 3: Duplicate Floor with walls & openings ───
  console.log('\n--- TEST 3: Floor Duplication ---');
  const duplicated = builder.duplicateFloor('floor_1');
  assert(duplicated && duplicated.index === 4, 'Duplicated floor created as 4th floor');
  const f4Walls = store.getState().walls.filter(w => w.floorId === duplicated.id);
  assert(f4Walls.length === 4, `All 4 walls cloned to duplicated floor (got ${f4Walls.length})`);
  const f4Openings = store.getState().openings.filter(o => o.floorId === duplicated.id);
  assert(f4Openings.length === 1, `Opening cloned to duplicated floor (got ${f4Openings.length})`);

  // ─── TEST 4: Delete Floor with constraints ───
  console.log('\n--- TEST 4: Delete Floor ---');
  const delRes = builder.deleteFloor(duplicated.id);
  assert(delRes === true, 'Deleted floor successfully');
  assert(builder.getFloors().length === 3, 'Floor count reverted to 3');

  // ─── TEST 5: Floor Height & Elevation Recalculation ───
  console.log('\n--- TEST 5: Floor Height & Automatic Elevations ---');
  builder.setFloorHeight('floor_1', 3.5);
  const floorsNow = builder.getFloors();
  assert(floorsNow[0].height === 3.5, 'Floor 1 height changed to 3.5m');
  assert(floorsNow[1].elevation === 3.5, `Floor 2 elevation adjusted to 3.5m (got ${floorsNow[1].elevation})`);
  assert(floorsNow[2].elevation === 6.5, `Floor 3 elevation adjusted to 6.5m (got ${floorsNow[2].elevation})`);

  // ─── TEST 6: Roof Generator Logic ───
  console.log('\n--- TEST 6: Roof State & Types ---');
  const roof = global.NexoraFloorsRoof;
  assert(roof != null, 'NexoraFloorsRoof module loaded');

  roof.applyRoofParam('type', 'flat');
  assert(store.getState().roof.type === 'flat', 'Roof type set to flat');

  roof.applyRoofParam('pitch', 25);
  assert(store.getState().roof.pitch === 25, 'Roof pitch set to 25 deg');

  roof.applyRoofParam('overhang', 600);
  assert(store.getState().roof.overhang === 600, 'Roof overhang set to 600 mm');

  roof.applyRoofParam('type', 'gable');
  assert(store.getState().roof.type === 'gable', 'Roof type changed to gable');

  roof.applyRoofParam('type', 'shed');
  assert(store.getState().roof.type === 'shed', 'Roof type changed to shed');

  // ─── TEST 7: Project Completeness Score (Passport) ───
  console.log('\n--- TEST 7: Project Completeness (Passport Calculation) ---');
  const comp = roof.computeProjectCompleteness();
  assert(comp.score > 0, `Completeness calculated: ${comp.score}%`);
  assert(Array.isArray(comp.checks), 'Completeness returned checklist');

  // ─── TEST 8: Ergonomics Audit on Real Doors ───
  console.log('\n--- TEST 8: Ergonomics from Real Doors ---');
  const ergo = roof.checkErgonomicsFromState();
  assert(!ergo.noData, 'Ergo audit found door data');
  assert(ergo.totalDoors >= 1, `Total doors checked: ${ergo.totalDoors} (at least 1)`);
  assert(ergo.allOk === true, 'Door width 900mm >= 800mm complies with norms');

  // ─── TEST 9: Blueprints and Passport Validation for Empty vs Custom Project ───
  console.log('\n--- TEST 9: Blueprints, Stamp & Passport Real-Data Engine ---');
  const stamp = roof.getSheetStamp('Кладочный план', 1, 5);
  assert(stamp.project === 'ТЕСТОВЫЙ ДОМ', `Stamp shows real project name: ${stamp.project}`);
  assert(stamp.sheet === 'Лист 1 из 5', `Stamp dynamic page count: ${stamp.sheet}`);

  const sheetList = roof.getBlueprintSheetList();
  assert(sheetList.length >= 4, `Blueprint sheets generated from state: ${sheetList.length} sheets`);
  assert(sheetList.some(s => s.type === 'roof-plan'), 'Roof plan sheet included when roof exists');

  // Verify empty project behavior
  store.setState({
    projectMeta: { name: 'ПУСТОЙ ПРОЕКТ', totalArea: 0 },
    rooms: [],
    walls: [],
    openings: [],
    furnitureItems: [],
    estimate: { summary: { grandTotal: 0 } }
  });

  const emptyComp = roof.computeProjectCompleteness();
  assert(emptyComp.score === 0, `Empty project completeness is 0% (got ${emptyComp.score}%)`);

  const emptyErgo = roof.checkErgonomicsFromState();
  assert(emptyErgo.noData === true, 'Empty project ergonomics correctly returns noData');
  assert(!emptyErgo.allOk, 'Empty project does not claim compliance');

  // Summary
  console.log(`\n========================================`);
  console.log(`TOTAL: ${passCount} passed, ${failCount} failed`);
  console.log(`========================================`);

  if (failCount > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
