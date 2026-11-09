/**
 * Test: Stage 2 — Sketch Camera module
 * Runs in Node.js (no browser needed), tests the module structure and logic.
 */

const fs = require('fs');
const path = require('path');

let passed = 0;
let failed = 0;

function assert(cond, name) {
  if (cond) {
    console.log(`  PASS: ${name}`);
    passed++;
  } else {
    console.log(`  FAIL: ${name}`);
    failed++;
  }
}

console.log('\n=== Stage 2: sketch_camera.js module test ===\n');

// Test 1: File exists
const camFile = path.join(__dirname, 'sketch_camera.js');
assert(fs.existsSync(camFile), 'sketch_camera.js exists');

// Test 2: Contains initSketchCamera
const src = fs.readFileSync(camFile, 'utf8');
assert(src.includes('initSketchCamera'), 'exports initSketchCamera');
assert(src.includes('NexoraSketchCamera'), 'namespace NexoraSketchCamera exists');

// Test 3: Smooth flight function
assert(src.includes('flyCameraToSmooth'), 'flyCameraToSmooth defined');
assert(src.includes('TWEEN.Easing.Cubic.InOut'), 'uses TWEEN easeInOutCubic');
assert(src.includes('700'), 'uses 0.7s duration (700ms)');

// Test 4: Damping
assert(src.includes('enableDamping = true'), 'enableDamping enabled');
assert(src.includes('dampingFactor'), 'dampingFactor set');

// Test 5: Zoom to cursor
assert(src.includes("addEventListener('wheel'"), 'wheel event listener added');
assert(src.includes('ray.setFromCamera'), 'raycasting from mouse for zoom');

// Test 6: Double click handler
assert(src.includes('handleDoubleAction'), 'handleDoubleAction exported');
assert(src.includes('window.handleDoubleAction'), 'exposed on window');

// Test 7: Middle mouse / Shift+Middle
assert(src.includes("e.button === 1"), 'middle mouse button detected');
assert(src.includes('e.shiftKey'), 'Shift+Middle pan logic exists');

// Test 8: reset3DCamera override
assert(src.includes("window.reset3DCamera"), 'overrides window.reset3DCamera');
assert(src.includes("'overview'"), 'overview case implemented');
assert(src.includes("'iso'"), 'iso case implemented');
assert(src.includes("'top'"), 'top/plan case implemented');
assert(src.includes("'south'"), 'south/facade case implemented');

// Test 9: app.js hook
const appPath = path.join(__dirname, '..', '..', 'app.js');
const appSrc = fs.readFileSync(appPath, 'utf8');
assert(appSrc.includes('NexoraSketchCamera.initSketchCamera'), 'app.js calls initSketchCamera');
assert(appSrc.includes('handleDoubleAction'), 'app.js uses handleDoubleAction in onDoubleClickCanvas');

// Test 10: index.html script tag
const htmlPath = path.join(__dirname, '..', '..', 'index.html');
const htmlSrc = fs.readFileSync(htmlPath, 'utf8');
assert(htmlSrc.includes('js/camera/sketch_camera.js'), 'index.html loads sketch_camera.js');

console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
