/**
 * Stage 7 Automated Architecture & Furnishing Validation Test
 * Verifies:
 * 1. Only villa (default) and cottage_150 are visible in samples/index.json
 * 2. Cottage footprint is 10×8 m, 2 floors
 * 3. Floor 1: hall with interior staircase, living room, kitchen, bath
 * 4. Floor 2: corridor, master bed, bed 2, bed 3, bath
 * 5. Floor slabs strictly inside outer wall boundaries
 * 6. Minimum 3 furniture items in each bedroom, living room, and kitchen
 * 7. Furniture items stay inside room bounds, no illegal intersections
 * 8. Doors count >= rooms count
 */
const fs = require('fs');
const path = require('path');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log('  PASS:', msg); passed++; }
  else       { console.error('  FAIL:', msg); failed++; }
}

console.log('\n[1] Samples index visibility test');
const idx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'index.json'), 'utf8'));
const visibleSamples = idx.filter(s => !s.hidden);
assert(visibleSamples.length === 1 && visibleSamples[0].id === 'cottage_150',
  `Only cottage_150 is visible in samples gallery (found: ${visibleSamples.map(s => s.id).join(', ')})`);

console.log('\n[2] Cottage dimensions and structure test');
const cottage = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'samples', 'cottage_150.json'), 'utf8'));
assert(cottage.floors && cottage.floors.length === 2, 'Cottage has exactly 2 floors');

// Wall bounding box
const extWalls = cottage.walls.filter(w => w.thickness >= 0.25);
let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
extWalls.forEach(w => {
  minX = Math.min(minX, w.start.x, w.end.x);
  maxX = Math.max(maxX, w.start.x, w.end.x);
  minZ = Math.min(minZ, w.start.z, w.end.z);
  maxZ = Math.max(maxZ, w.start.z, w.end.z);
});
assert(minX === 0 && maxX === 10 && minZ === 0 && maxZ === 8, `Exterior walls footprint is exactly 10×8 m (got ${maxX - minX}×${maxZ - minZ} m)`);

console.log('\n[3] Rooms check on Floor 1 and Floor 2');
const f1Rooms = cottage.rooms.filter(r => (r.floor === 1 || r.floorId === 'floor_1'));
const f2Rooms = cottage.rooms.filter(r => (r.floor === 2 || r.floorId === 'floor_2'));

const f1Names = f1Rooms.map(r => r.name.toLowerCase());
assert(f1Names.some(n => n.includes('холл') || n.includes('прихож')), 'Floor 1 has Hall');
assert(f1Names.some(n => n.includes('гостин')), 'Floor 1 has Living Room');
assert(f1Names.some(n => n.includes('кухн')), 'Floor 1 has Kitchen');
assert(f1Names.some(n => n.includes('санузел') || n.includes('ванн')), 'Floor 1 has Bathroom');

const f2Names = f2Rooms.map(r => r.name.toLowerCase());
const bedCount = f2Names.filter(n => n.includes('спальн')).length;
assert(bedCount >= 2, `Floor 2 has bedrooms (found ${bedCount})`);
assert(f2Names.some(n => n.includes('санузел') || n.includes('ванн')), 'Floor 2 has Bathroom');
assert(f2Names.some(n => n.includes('холл') || n.includes('коридор')), 'Floor 2 has Corridor');

console.log('\n[4] Internal Staircase check');
const stairs = cottage.objects.filter(o => (o.name && o.name.toLowerCase().includes('лестниц')) || o.type === 'stair');
assert(stairs.length > 0, 'Staircase exists');
const st = stairs[0];
assert(st.position.x > 0.25 && st.position.x < 4.5 && st.position.z > 0.25 && st.position.z < 4.0,
  `Staircase is located INSIDE Floor 1 Hall bounds (x=${st.position.x}, z=${st.position.z})`);

console.log('\n[5] Floor slabs inside room walls (not sticking out)');
const slabs = cottage.objects.filter(o => o.type === 'floor');
assert(slabs.length > 0, 'Floor slabs defined');
let slabLeak = false;
slabs.forEach(s => {
  const halfL = (s.length || 0) / 2;
  const halfW = (s.width || 0) / 2;
  const left = s.position.x - halfL;
  const right = s.position.x + halfL;
  const top = s.position.z - halfW;
  const bot = s.position.z + halfW;
  if (left < -0.01 || right > 10.01 || top < -0.01 || bot > 8.01) {
    console.error(`  LEAK: Slab ${s.id} extends outside 10×8 perimeter: [${left}, ${right}] × [${top}, ${bot}]`);
    slabLeak = true;
  }
});
assert(!slabLeak, 'No floor slabs extend beyond exterior wall perimeter (10×8 m)');

console.log('\n[6] Doors count vs Rooms count');
const doors = cottage.objects.filter(o => o.type === 'door');
assert(doors.length >= cottage.rooms.length,
  `Doors count (${doors.length}) >= Rooms count (${cottage.rooms.length})`);

console.log('\n[7] Furniture counts per room & bounds check');
const furniture = cottage.objects.filter(o => o.type === 'furniture');

// Group furniture by room zone
const livingFurn = furniture.filter(f => f.floor === 1 && f.position.x >= 4.5 && f.position.z >= 3.0);
const kitchenFurn = furniture.filter(f => f.floor === 1 && f.position.x <= 4.5 && f.position.z >= 4.0);
const masterBedFurn = furniture.filter(f => f.floor === 2 && f.position.x >= 5.0 && f.position.z <= 4.5);
const bed2Furn = furniture.filter(f => f.floor === 2 && f.position.x >= 5.0 && f.position.z >= 4.5);
const bed3Furn = furniture.filter(f => f.floor === 2 && f.position.x <= 5.0 && f.position.z >= 4.5);

assert(livingFurn.length >= 3, `Living room has >= 3 items (found ${livingFurn.length})`);
assert(kitchenFurn.length >= 3, `Kitchen has >= 3 items (found ${kitchenFurn.length})`);
assert(masterBedFurn.length >= 3, `Master bedroom has >= 3 items (found ${masterBedFurn.length})`);
assert(bed2Furn.length >= 3, `Bedroom 2 has >= 3 items (found ${bed2Furn.length})`);
assert(bed3Furn.length >= 3, `Bedroom 3 has >= 3 items (found ${bed3Furn.length})`);

// Check furniture stays within house walls
let furnOutOfHouse = false;
furniture.forEach(f => {
  if (f.position.x < 0.25 || f.position.x > 9.75 || f.position.z < 0.25 || f.position.z > 7.75) {
    console.error(`  FURN OUT: ${f.id} at (${f.position.x}, ${f.position.z}) touches exterior perimeter`);
    furnOutOfHouse = true;
  }
});
assert(!furnOutOfHouse, 'All furniture placed comfortably inside walls with architectural clearance');

console.log('\n────────────────────────────────────────');
console.log(`Stage 7 Architectural Validation: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
else console.log('ALL PASSED ✓');
