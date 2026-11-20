/**
 * Test: Stage 3 — Floor isolation (hide not ghost, furniture floorId)
 */
const fs = require('fs');
const path = require('path');

let passed = 0, failed = 0;
function assert(cond, name) {
  if (cond) { console.log(`  PASS: ${name}`); passed++; }
  else { console.log(`  FAIL: ${name}`); failed++; }
}

console.log('\n=== Stage 3: Floor isolation test ===\n');

// Test app.js furniture floorId
const appSrc = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
assert(appSrc.includes('floorId: item.floorId || item.floor || null'), 'floorId in furniture group.userData');
assert(appSrc.includes('child.userData.floorId = item.floorId || item.floor || null'), 'floorId propagated to furniture children');

// Test nexora-floors-roof.js
const floorsSrc = fs.readFileSync(path.join(__dirname, '..', 'nexora-floors-roof.js'), 'utf8');
assert(floorsSrc.includes("mode === 'active'"), "mode 'active' hides other floors");
assert(floorsSrc.includes("mesh.visible = (fid === activeId)"), 'active mode: fully hide other floors (not transparent)');
assert(floorsSrc.includes("setFloorViewMode('active')"), "set3DFloorView uses 'active' mode");
assert(floorsSrc.includes('flyCameraToSmooth'), 'smooth camera fly on floor switch');
assert(floorsSrc.includes("setFloorViewMode('all')"), "all mode restores all floors");

// 'Разнесённый' (exploded) still exists
assert(floorsSrc.includes('toggle3DExplodedView') || floorsSrc.includes('exploded'), 'Exploded view still present');

console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
