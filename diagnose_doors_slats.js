// Diagnostic script: calculate AABB of TV slats, door openings, door leaves and swing sectors
const fs = require('fs');

console.log('================================================================');
console.log('DIAGNOSTIC: AABB ANALYSIS OF TV SLAT WALL & ARCHITECTURAL DOORS');
console.log('================================================================\n');

// 1. Current TV Slat Wall
// createBox(3.2, wallH, 0.025, 2.8, halfH, 0.115, sharedMats.slats)
const slatsCurrent = {
  name: 'tvSlatWall (CURRENT)',
  min: [2.8 - 3.2 / 2, 0, 0.115 - 0.025 / 2],
  max: [2.8 + 3.2 / 2, 3.0, 0.115 + 0.025 / 2]
};
console.log(`[SLAT WALL CURRENT AABB]:
  X: [${slatsCurrent.min[0].toFixed(3)} .. ${slatsCurrent.max[0].toFixed(3)}] (width: 3.200m)
  Y: [${slatsCurrent.min[1].toFixed(3)} .. ${slatsCurrent.max[1].toFixed(3)}]
  Z: [${slatsCurrent.min[2].toFixed(3)} .. ${slatsCurrent.max[2].toFixed(3)}]\n`);

// 2. Door Openings in Model
const openings = [
  {
    id: 'op_door_main',
    mark: 'Д-1',
    name: 'Входная дверь',
    wallZ: -4.2,
    min: [0.00, 0, -4.2 - 0.10],
    max: [1.00, 2.10, -4.2 + 0.10],
    hinge: [1.00, -4.2],
    swingSector: { x: [0.00, 1.00], z: [-4.20, -3.20] }
  },
  {
    id: 'op_door_bed',
    mark: 'Д-2',
    name: 'Дверь в мастер-спальню',
    wallZ: 0.0,
    min: [-1.75, 0, -0.10],
    max: [-0.85, 2.10, 0.10],
    hinge: [-1.75, 0.0],
    swingSector: { x: [-1.75, -0.85], z: [-0.90, 0.00] }
  },
  {
    id: 'op_door_bath',
    mark: 'Д-3',
    name: 'Дверь в санузел',
    wallZ: 0.0,
    min: [1.90, 0, -0.10],
    max: [2.70, 2.10, 0.10],
    hinge: [2.70, 0.0],
    swingSector: { x: [1.90, 2.70], z: [-0.80, 0.00] }
  },
  {
    id: 'op_arch_portal',
    mark: 'ПР-1',
    name: 'Портал холл ↔ гостиная',
    wallZ: 0.0,
    min: [-0.10, 0, -0.10],
    max: [1.10, 2.10, 0.10],
    hinge: null,
    swingSector: null
  }
];

function aabbIntersects(a, b) {
  return (
    a.min[0] < b.max[0] && a.max[0] > b.min[0] &&
    a.min[1] < b.max[1] && a.max[1] > b.min[1] &&
    a.min[2] < b.max[2] && a.max[2] > b.min[2]
  );
}

function getOverlap1D(minA, maxA, minB, maxB) {
  const start = Math.max(minA, minB);
  const end = Math.min(maxA, maxB);
  return end > start ? end - start : 0;
}

console.log('--- CHECKING OVERLAPS WITH CURRENT SLAT WALL ---');
openings.forEach(op => {
  const xOverlap = getOverlap1D(slatsCurrent.min[0], slatsCurrent.max[0], op.min[0], op.max[0]);
  const yOverlap = getOverlap1D(slatsCurrent.min[1], slatsCurrent.max[1], op.min[1], op.max[1]);
  const zDist = Math.abs(slatsCurrent.min[2] - op.max[2]);
  
  console.log(`\nOpening [${op.mark}] ${op.name}:
  Opening AABB X: [${op.min[0].toFixed(2)} .. ${op.max[0].toFixed(2)}], Z: [${op.min[2].toFixed(2)} .. ${op.max[2].toFixed(2)}]
  X-Overlap with slats: ${(xOverlap * 1000).toFixed(0)} mm
  Proximity in Z: ${(zDist * 1000).toFixed(1)} mm`);

  if (xOverlap > 0) {
    console.error(`  >>> CONFLICT FOUND: TV Slats directly cross the doorway plane of ${op.mark} by ${(xOverlap * 1000).toFixed(0)} mm!`);
    console.error(`  >>> Slat wall spans X=[1.20 .. 4.40], covering the entire opening [1.90 .. 2.70] of ${op.mark}!`);
  } else {
    console.log(`  ✓ No direct X-overlap`);
  }
});

// Prohibition zone calculation for Д-3
const margin = 0.10; // 100 mm margin
const bathProhibition = {
  x: [1.90 - margin, 2.70 + margin], // [1.80 .. 2.80]
  z: [-0.80 - margin, 0.00 + margin] // [-0.90 .. 0.10]
};
console.log(`\n================================================================`);
console.log('PROHIBITION ZONE FOR BATHROOM DOOR (Д-3) + 100 mm MARGIN:');
console.log(`  X: [${bathProhibition.x[0].toFixed(2)} .. ${bathProhibition.x[1].toFixed(2)}] (Total: 1000 mm)`);
console.log(`  Z: [${bathProhibition.z[0].toFixed(2)} .. ${bathProhibition.z[1].toFixed(2)}]`);
console.log('================================================================\n');

// Valid Slat Wall Geometry
const solidPartitionStart = 2.70;
const solidPartitionEnd = 5.50;
const validSlatMinX = solidPartitionStart + margin; // 2.80
const validSlatMaxX = solidPartitionEnd - margin;   // 5.40
const validSlatWidth = validSlatMaxX - validSlatMinX; // 2.60m
const validSlatCenterX = (validSlatMinX + validSlatMaxX) / 2; // 4.10m

console.log(`RECOMMENDED SLAT WALL FIX:
  Position: center X = ${validSlatCenterX.toFixed(2)}, center Z = 0.115
  Width: ${validSlatWidth.toFixed(2)} m (X from ${validSlatMinX.toFixed(2)} to ${validSlatMaxX.toFixed(2)})
  Overlap with Д-3 prohibition zone [1.80 .. 2.80]: ${getOverlap1D(validSlatMinX, validSlatMaxX, bathProhibition.x[0], bathProhibition.x[1]) * 1000} mm (ZERO)
  Passage in front of Д-3: Completely free!
`);
