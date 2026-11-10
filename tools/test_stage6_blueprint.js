/**
 * Stage 6 Test: Unified CAD Blueprint Generator
 * Tests NexoraBlueprintGenerator.generateBlueprintSvg() for custom user projects
 */
'use strict';
const fs = require('fs');
const path = require('path');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log('  PASS:', msg); passed++; }
  else       { console.error('  FAIL:', msg); failed++; }
}

// ── 1. File existence checks ──────────────────────────────────────────────────
console.log('\n[1] File existence');
const bgFile = path.join(__dirname, '..', 'js', 'blueprint', 'blueprint_generator.js');
assert(fs.existsSync(bgFile), 'js/blueprint/blueprint_generator.js exists');

const appJs = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
assert(appJs.includes('NexoraBlueprintGenerator'), 'app.js references NexoraBlueprintGenerator');
assert(appJs.includes('window.switchCadFloor'), 'app.js defines window.switchCadFloor');

const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
assert(indexHtml.includes('blueprint_generator.js'), 'index.html loads blueprint_generator.js');

// ── 2. Load and instantiate the module ────────────────────────────────────────
console.log('\n[2] Module load & exports');
const bgSrc = fs.readFileSync(bgFile, 'utf8');
const mockWindow = {};
// Execute the IIFE with our mock window
(new Function('window', bgSrc))(mockWindow);

assert(typeof mockWindow.NexoraBlueprintGenerator === 'object', 'NexoraBlueprintGenerator is an object');
assert(typeof mockWindow.NexoraBlueprintGenerator.generateBlueprintSvg === 'function',
  'generateBlueprintSvg is a function');

const gen = mockWindow.NexoraBlueprintGenerator.generateBlueprintSvg;

// ── 3. Empty state → valid SVG ────────────────────────────────────────────────
console.log('\n[3] Empty project state');
const svgEmpty = gen({}, null);
assert(typeof svgEmpty === 'string', 'Returns a string for empty state');
assert(svgEmpty.length > 50, 'Non-trivial SVG for empty state');
assert(svgEmpty.includes('<line') || svgEmpty.includes('<rect') || svgEmpty.includes('<circle') || svgEmpty.includes('<path') || svgEmpty.includes('<text'), 'Contains SVG element markup (inner fragment)');

// ── 4. Project with walls ─────────────────────────────────────────────────────
console.log('\n[4] Project with 4 walls (10×8 m box)');
const wallState = {
  floors: [{ id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0, height: 3.0 }],
  walls: [
    { id: 'w1', x1: 0, y1: 0, x2: 10, y2: 0, floorId: 'floor_1', thickness: 0.25, height: 3 },
    { id: 'w2', x1: 10, y1: 0, x2: 10, y2: 8, floorId: 'floor_1', thickness: 0.25, height: 3 },
    { id: 'w3', x1: 10, y1: 8, x2: 0, y2: 8, floorId: 'floor_1', thickness: 0.25, height: 3 },
    { id: 'w4', x1: 0, y1: 8, x2: 0, y2: 0, floorId: 'floor_1', thickness: 0.25, height: 3 },
  ],
  rooms: [{ id: 'r1', name: 'Гостиная', area: 80, floorId: 'floor_1', x: 5, z: 4 }],
  objects: [],
  projectName: 'Test 10×8'
};
const svgWalls = gen(wallState, 'floor_1');
assert(typeof svgWalls === 'string' && svgWalls.length > 200, 'Returns non-empty SVG for walls project');
assert(svgWalls.includes('line') || svgWalls.includes('rect') || svgWalls.includes('path'),
  'SVG contains line/rect/path drawing elements');
assert(svgWalls.includes('Гостиная') || svgWalls.includes('r1') || svgWalls.includes('80'),
  'SVG contains room name or area');

// ── 5. Project with door and window ──────────────────────────────────────────
console.log('\n[5] Project with door and window');
const doorWinState = {
  floors: [{ id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0, height: 3.0 }],
  walls: [
    { id: 'w1', x1: 0, y1: 0, x2: 10, y2: 0, floorId: 'floor_1', thickness: 0.25, height: 3 },
    { id: 'w2', x1: 10, y1: 0, x2: 10, y2: 8, floorId: 'floor_1', thickness: 0.25, height: 3 },
    { id: 'w3', x1: 10, y1: 8, x2: 0, y2: 8, floorId: 'floor_1', thickness: 0.25, height: 3 },
    { id: 'w4', x1: 0, y1: 8, x2: 0, y2: 0, floorId: 'floor_1', thickness: 0.25, height: 3 },
  ],
  objects: [
    { type: 'door', id: 'door_1', position: { x: 5, y: 0, z: 0 }, width: 0.9, height: 2.1, floorId: 'floor_1' },
    { type: 'window', id: 'win_1', position: { x: 10, y: 1, z: 4 }, width: 1.2, height: 1.4, floorId: 'floor_1' },
  ],
  rooms: [],
  projectName: 'Door+Window Test'
};
const svgDW = gen(doorWinState, 'floor_1');
assert(typeof svgDW === 'string' && svgDW.length > 200, 'Returns SVG for door+window project');

// ── 6. Multi-floor project ────────────────────────────────────────────────────
console.log('\n[6] Multi-floor project (2 floors)');
const multiFloorState = {
  floors: [
    { id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0, height: 3.0 },
    { id: 'floor_2', index: 2, name: '2-й этаж', elevation: 3.0, height: 3.0 },
  ],
  walls: [
    { id: 'w1', x1: 0, y1: 0, x2: 10, y2: 0, floorId: 'floor_1', thickness: 0.25 },
    { id: 'w2', x1: 10, y1: 0, x2: 10, y2: 8, floorId: 'floor_1', thickness: 0.25 },
    { id: 'w3', x1: 0, y1: 0, x2: 10, y2: 0, floorId: 'floor_2', thickness: 0.25 },
    { id: 'w4', x1: 10, y1: 0, x2: 10, y2: 8, floorId: 'floor_2', thickness: 0.25 },
  ],
  rooms: [
    { id: 'r1', name: 'Кухня', area: 20, floorId: 'floor_1', x: 5, z: 4 },
    { id: 'r2', name: 'Спальня', area: 18, floorId: 'floor_2', x: 5, z: 4 },
  ],
  objects: [],
  projectName: '2-Floor House'
};
const svgF1 = gen(multiFloorState, 'floor_1');
const svgF2 = gen(multiFloorState, 'floor_2');
assert(typeof svgF1 === 'string' && svgF1.length > 100, 'Floor 1 SVG generated');
assert(typeof svgF2 === 'string' && svgF2.length > 100, 'Floor 2 SVG generated');

// ── 7. Furniture contours ─────────────────────────────────────────────────────
console.log('\n[7] Project with furniture');
const furnState = {
  floors: [{ id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0, height: 3.0 }],
  walls: [
    { id: 'w1', x1: 0, y1: 0, x2: 10, y2: 0, floorId: 'floor_1', thickness: 0.25 },
    { id: 'w2', x1: 10, y1: 0, x2: 10, y2: 8, floorId: 'floor_1', thickness: 0.25 },
    { id: 'w3', x1: 10, y1: 8, x2: 0, y2: 8, floorId: 'floor_1', thickness: 0.25 },
    { id: 'w4', x1: 0, y1: 8, x2: 0, y2: 0, floorId: 'floor_1', thickness: 0.25 },
  ],
  objects: [
    { type: 'furniture', category: 'sofa', id: 'furn_1',
      position: { x: 2, y: 0, z: 2 }, rotation: { y: 0 },
      dimensions: { width: 2.2, depth: 0.9, height: 0.85 }, floorId: 'floor_1' },
    { type: 'furniture', category: 'bed', id: 'furn_2',
      position: { x: 7, y: 0, z: 6 }, rotation: { y: 0 },
      dimensions: { width: 1.6, depth: 2.0, height: 0.6 }, floorId: 'floor_1' },
  ],
  rooms: [],
  projectName: 'Furniture Test'
};
const svgFurn = gen(furnState, 'floor_1');
assert(typeof svgFurn === 'string' && svgFurn.length > 200, 'Returns SVG with furniture');

// ── Summary ───────────────────────────────────────────────────────────────────
console.log('\n────────────────────────────────────────');
console.log(`Stage 6 Blueprint Tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
else console.log('ALL PASSED ✓');
