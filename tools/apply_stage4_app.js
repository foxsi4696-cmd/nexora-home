/**
 * Stage 4 code updater
 */
const fs = require('fs');
const path = require('path');

// 1. Update app.js
const appPath = path.join(__dirname, '..', 'app.js');
let appLines = fs.readFileSync(appPath, 'utf8').split('\n');

let initPatched = false;
let spotsPatched = false;
let furnitureShadowPatched = false;
let animatePatched = false;

for (let i = 0; i < appLines.length; i++) {
  // Init adaptive quality
  if (!initPatched && appLines[i].includes('initSketchCamera(renderer, camera, controls, scene, store);')) {
    const indent = appLines[i].match(/^(\s*)/)[1];
    appLines.splice(i + 1, 0, 
      `${indent}if (window.NexoraAdaptiveQuality && typeof window.NexoraAdaptiveQuality.init === 'function') {\r\n` +
      `${indent}  window.NexoraAdaptiveQuality.init(renderer, scene, camera, controls);\r\n` +
      `${indent}}`
    );
    initPatched = true;
    console.log(`initAdaptiveQuality patched after line ${i+1}`);
    i += 3;
    continue;
  }

  // Spot lights filtering (Stage 4c)
  if (!spotsPatched && appLines[i].includes('Object.keys(window.ceilingSpots).forEach(roomId => {')) {
    const indent = appLines[i].match(/^(\s*)/)[1];
    appLines.splice(i + 1, 0,
      `${indent}  const activeRoom = (window.activeRoomId || (store && store.getState && store.getState().selectedRoomId));\r\n` +
      `${indent}  if (activeRoom && roomId !== activeRoom) return; // Stage 4: only active room/floor spots\r\n`
    );
    spotsPatched = true;
    console.log(`spots filtering patched at line ${i+1}`);
    i += 2;
    continue;
  }

  // Small objects without shadows & frustum culling (Stage 4d)
  if (!furnitureShadowPatched && appLines[i].includes('return group;') && i > 3800 && i < 4100) {
    const indent = appLines[i].match(/^(\s*)/)[1];
    appLines.splice(i, 0,
      `${indent}// Stage 4: small objects without shadows & enable frustum culling\r\n` +
      `${indent}const _maxDim = Math.max(item.w || 0, item.h || 0, item.d || 0);\r\n` +
      `${indent}if (_maxDim < 0.45) {\r\n` +
      `${indent}  group.traverse(child => { if (child.isMesh) child.castShadow = false; });\r\n` +
      `${indent}}\r\n` +
      `${indent}group.traverse(child => { if (child.isMesh) child.frustumCulled = true; });\r\n`
    );
    furnitureShadowPatched = true;
    console.log(`furniture shadow/culling patched at line ${i}`);
    i += 6;
    continue;
  }

  // Render on demand in animate loop (Stage 4b)
  if (!animatePatched && appLines[i].includes('renderer.render(scene, camera);') && i > 8500) {
    const indent = appLines[i].match(/^(\s*)/)[1];
    appLines[i] = 
      `${indent}if (window.NexoraAdaptiveQuality) {\r\n` +
      `${indent}  window.NexoraAdaptiveQuality.tickFPS(time);\r\n` +
      `${indent}}\r\n` +
      `${indent}const _shouldDraw = !window.NexoraAdaptiveQuality || window.NexoraAdaptiveQuality.shouldRender();\r\n` +
      `${indent}if (_shouldDraw) {\r\n` +
      `${indent}  renderer.render(scene, camera);\r\n` +
      `${indent}}`;
    animatePatched = true;
    console.log(`animate render-on-demand patched at line ${i+1}`);
    continue;
  }
}

if (!initPatched) console.error('Failed to patch initAdaptiveQuality');
if (!spotsPatched) console.error('Failed to patch spots');
if (!furnitureShadowPatched) console.error('Failed to patch furnitureShadow');
if (!animatePatched) console.error('Failed to patch animate');

fs.writeFileSync(appPath, appLines.join('\n'), 'utf8');
console.log('app.js successfully updated for Stage 4');
