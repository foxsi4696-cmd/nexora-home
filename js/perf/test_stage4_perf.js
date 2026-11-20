const fs = require('fs');
const path = require('path');

let passed = 0, failed = 0;
function assert(cond, name) {
  if (cond) { console.log(`  PASS: ${name}`); passed++; }
  else { console.log(`  FAIL: ${name}`); failed++; }
}

console.log('\n=== Stage 4: Performance & Adaptive Quality test ===\n');

// 1. adaptive_quality.js exists & exports
const perfFile = path.join(__dirname, 'adaptive_quality.js');
assert(fs.existsSync(perfFile), 'adaptive_quality.js exists');
const perfSrc = fs.readFileSync(perfFile, 'utf8');
assert(perfSrc.includes('NexoraAdaptiveQuality'), 'NexoraAdaptiveQuality defined');
assert(perfSrc.includes('requestRender'), 'render-on-demand requestRender defined');
assert(perfSrc.includes('shouldRender'), 'render-on-demand shouldRender defined');
assert(perfSrc.includes('applyQualityLevel'), 'applyQualityLevel defined');
assert(perfSrc.includes('cycleQualityMode'), 'cycleQualityMode defined');
assert(perfSrc.includes('getSceneProfile'), 'getSceneProfile defined');
assert(perfSrc.includes('detectWeakGPU'), 'detectWeakGPU defined');
assert(perfSrc.includes('LOW_FPS_THRESHOLD = 20'), 'adaptive low FPS threshold = 20');
assert(perfSrc.includes('LOW_FPS_DURATION = 3000'), 'adaptive low FPS duration = 3000ms');

// 2. index.html integration
const htmlSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
assert(htmlSrc.includes('js/perf/adaptive_quality.js'), 'index.html loads adaptive_quality.js');
assert(htmlSrc.includes('app.min.js'), 'index.html loads minified app.min.js');
assert(htmlSrc.includes('app.min.css'), 'index.html loads minified app.min.css');
assert(htmlSrc.includes('id="btn-quality-toggle"'), 'quality button in mobile-more-sheet');
assert(htmlSrc.includes('id="btn-desktop-quality-toggle"'), 'quality button in desktop header');
assert(htmlSrc.includes('rel="preload" href="app.min.js"'), 'preload for app.min.js present');
assert(htmlSrc.includes('rel="preload" href="app.min.css"'), 'preload for app.min.css present');

// 3. app.js integration
const appSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'app.js'), 'utf8');
assert(appSrc.includes('NexoraAdaptiveQuality.init'), 'app.js initializes adaptive quality');
assert(appSrc.includes('window.NexoraAdaptiveQuality.shouldRender()'), 'app.js uses render-on-demand in animate loop');
assert(appSrc.includes('frustumCulled = true'), 'app.js enables frustum culling');
assert(appSrc.includes('_maxDim < 0.45'), 'app.js disables shadows for small objects');
assert(appSrc.includes('if (activeRoom && roomId !== activeRoom) return;'), 'app.js filters spot lights to active room/floor');

// 4. Minified files exist
assert(fs.existsSync(path.join(__dirname, '..', '..', 'app.min.js')), 'app.min.js exists');
assert(fs.existsSync(path.join(__dirname, '..', '..', 'app.min.css')), 'app.min.css exists');

console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
