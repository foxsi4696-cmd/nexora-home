/**
 * Stage 8 SketchUp Core Tools Test Suite
 * Tests snap.js, input.js, draw.js, and pushpull.js
 */
const fs = require('fs');
const path = require('path');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log('  PASS:', msg); passed++; }
  else       { console.error('  FAIL:', msg); failed++; }
}

const mockWindow = {};

// Load modules into mockWindow
const snapSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'tools', 'snap.js'), 'utf8');
const inputSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'tools', 'input.js'), 'utf8');
const drawSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'tools', 'draw.js'), 'utf8');
const ppSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'tools', 'pushpull.js'), 'utf8');

(new Function('window', snapSrc))(mockWindow);
(new Function('window', inputSrc))(mockWindow);
(new Function('window', drawSrc))(mockWindow);
(new Function('window', ppSrc))(mockWindow);

// ── 1. Input Engine Tests ───────────────────────────────────────────────────
console.log('\n[1] Input Engine (SketchUp dimensions parser)');
const Input = mockWindow.NexoraInputEngine;
assert(typeof Input === 'function', 'NexoraInputEngine loaded');

assert(Input.parseDimension('3500') === 3.5, 'Parses 3500 mm to 3.5 m');
assert(Input.parseDimension('3.5') === 3.5, 'Parses 3.5 to 3.5 m');
assert(Input.parseDimension('2800') === 2.8, 'Parses 2800 mm to 2.8 m');

const dual = Input.parseDimension('3500; 4000');
assert(dual && dual.width === 3.5 && dual.length === 4.0, 'Parses dual dimension 3500; 4000');

const dualComma = Input.parseDimension('5.5, 8.2');
assert(dualComma && dualComma.width === 5.5 && dualComma.length === 8.2, 'Parses dual float dimension 5.5, 8.2');

assert(Input.formatDimension(3.5).includes('3500 мм'), 'Formats 3.5m to 3500 мм');

// ── 2. Snap Engine Tests ────────────────────────────────────────────────────
console.log('\n[2] Snap Engine (Endpoints, Midpoints, Axes)');
const Snap = mockWindow.NexoraSnapEngine;
assert(typeof Snap === 'function', 'NexoraSnapEngine loaded');

const snapEngine = new Snap({ snapRadius: 0.3 });
const refs = [
  { x: 10, z: 0, type: 'endpoint' },
  { x: 5, z: 0, type: 'midpoint' }
];

const snapNearEnd = snapEngine.snap({ x: 10.15, z: 0.05 }, refs);
assert(snapNearEnd.type === 'endpoint' && snapNearEnd.point.x === 10, 'Snaps to endpoint');

const snapNearMid = snapEngine.snap({ x: 5.1, z: 0.1 }, refs);
assert(snapNearMid.type === 'midpoint' && snapNearMid.point.x === 5, 'Snaps to midpoint');

// Axis snap (Red / Green)
const origin = { x: 2.0, z: 2.0 };
const snapAxisX = snapEngine.snap({ x: 7.0, z: 2.1 }, [], origin);
assert(snapAxisX.type === 'axis' && snapAxisX.point.z === 2.0, 'Snaps to X axis (parallel)');

// ── 3. Rectangle Tool Tests ─────────────────────────────────────────────────
console.log('\n[3] Rectangle Drawing Tool');
const RectTool = mockWindow.NexoraRectangleTool;
assert(typeof RectTool === 'function', 'NexoraRectangleTool loaded');

const rectTool = new RectTool();
rectTool.start({ x: 0, z: 0 });
const preview = rectTool.onMouseMove({ x: 5, z: 4 });
assert(preview && preview.width === 5 && preview.length === 4 && preview.area === 20,
  'Calculates interactive preview rectangle dimensions and area');

// Commit with keyboard input
rectTool.start({ x: 0, z: 0 });
const createdObj = rectTool.applyInput('3500; 4000');
assert(createdObj && createdObj.length === 3.5 && createdObj.width === 4.0,
  'Creates state object from typed keyboard input "3500; 4000"');
assert(createdObj.position.x === 1.75 && createdObj.position.z === 2.0,
  'Center position calculated correctly for 3D scene');
assert(createdObj.type === 'floor' && createdObj.id.startsWith('rect_'),
  'Creates standard Nexora state.objects item');

// ── 4. Push/Pull Tool Tests ─────────────────────────────────────────────────
console.log('\n[4] Push/Pull Extrusion Tool');
const PushPull = mockWindow.NexoraPushPullTool;
assert(typeof PushPull === 'function', 'NexoraPushPullTool loaded');

const ppTool = new PushPull();
const sampleObj = { id: 'test_floor', type: 'floor', length: 5, width: 4, height: 0.1, position: { x: 2.5, y: 0.05, z: 2 } };

ppTool.start(sampleObj, 0);
const liveExtrude = ppTool.onMouseMove(2.5);
assert(liveExtrude && liveExtrude.height === 2.6, 'Calculates interactive mouse drag height');

// Apply typed height from keyboard
ppTool.start(sampleObj, 0);
const extruded = ppTool.applyInput('3000');
assert(extruded && extruded.extrudedHeight === 3.0, 'Extrudes to exact 3.0 m from typed "3000"');
assert(sampleObj.height === 3.0 && sampleObj.position.y === 1.5,
  'Elevates 3D center Y correctly so base remains on ground');

console.log('\n────────────────────────────────────────');
console.log(`Stage 8 Sketch Core Tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
else console.log('ALL PASSED ✓');
