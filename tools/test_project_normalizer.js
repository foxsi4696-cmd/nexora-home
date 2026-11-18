const assert = require('assert');
const { normalizeProjectData } = require('../js/tools/project_normalizer.js');

console.log('--- Testing normalizeProjectData ---');

const corruptedProject = {
  id: 'test_corrupted',
  projectMeta: {
    name: 'Тестовый испорченный проект',
    totalArea: 108000000.0 // mm² instead of 108.0 m²
  },
  rooms: [
    { id: 'rm_1', name: 'Гостиная', w: 11000, d: 5600, area: 61690000.0 },
    { id: 'rm_2', name: 'Спальня', w: 4800, d: 4200, area: 20180000.0 },
    { id: 'rm_3', name: 'Холл', area: 19000000.0 }
  ],
  objects: [
    { id: 'floor_1', type: 'floor', length: 11000000, width: 5000000, thickness: 200, height: 3000, area: 55000000 },
    { id: 'wall_1', type: 'wall', length: 11000, width: 200, thickness: 200, height: 3000 }
  ]
};

const fixed = normalizeProjectData(JSON.parse(JSON.stringify(corruptedProject)));

console.log('Room 1 area:', fixed.rooms[0].area, 'm² (expected 61.6 m² or 61.7 m²)');
assert(fixed.rooms[0].area <= 100 && fixed.rooms[0].area >= 60, 'Room 1 area should be normalized to ~61.6 m²');

console.log('Room 2 area:', fixed.rooms[1].area, 'm² (expected ~20.16 m²)');
assert(fixed.rooms[1].area <= 50 && fixed.rooms[1].area >= 20, 'Room 2 area should be normalized to ~20.16 m²');

console.log('Room 3 area:', fixed.rooms[2].area, 'm² (expected 19.0 m²)');
assert(fixed.rooms[2].area === 19.0, 'Room 3 area should be 19.0 m²');

console.log('Floor 1 length:', fixed.objects[0].length, 'm (expected 11 or 11.0)');
assert(fixed.objects[0].length <= 50, 'Floor 1 length should be <= 50 m');

console.log('Floor 1 width:', fixed.objects[0].width, 'm (expected 5 or 5.0)');
assert(fixed.objects[0].width <= 50, 'Floor 1 width should be <= 50 m');

console.log('Floor 1 thickness:', fixed.objects[0].thickness, 'm (expected 0.2)');
assert(fixed.objects[0].thickness === 0.2, 'Floor 1 thickness should be 0.2 m');

console.log('Total projectMeta area:', fixed.projectMeta.totalArea, 'm² (expected 108.0)');
assert(fixed.projectMeta.totalArea === 108.0, 'Project totalArea should be 108.0 m²');

console.log('✓ ALL NORMALIZER TESTS PASSED');
