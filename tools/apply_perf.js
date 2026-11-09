const fs = require('fs');

let js = fs.readFileSync('app.js', 'utf8');

// 1. Optimize shadowMap size: 2048 -> 1024 (reduces shadow pass memory and render cost by 4x!)
js = js.replace('sunLight.shadow.mapSize.width = 2048;', 'sunLight.shadow.mapSize.width = 1024;');
js = js.replace('sunLight.shadow.mapSize.height = 2048;', 'sunLight.shadow.mapSize.height = 1024;');

// 2. Avoid reallocating THREE.Vector3 objects every frame in updateDynamicPointLights
const oldFunc = 'function updateDynamicPointLights() {';
const newFunc = [
  'const _tempLightVec = new THREE.Vector3();',
  '    const _lastCameraPosLight = new THREE.Vector3(-999, -999, -999);',
  '    function updateDynamicPointLights(forceUpdate = false) {',
  '      if (!forceUpdate && _lastCameraPosLight.distanceToSquared(camera.position) < 0.05) {',
  '        return; // Camera barely moved: skip re-sorting all lights',
  '      }',
  '      _lastCameraPosLight.copy(camera.position);'
].join('\r\n');

js = js.replace(oldFunc, newFunc);
js = js.split('const wp = new THREE.Vector3();').join('const wp = _tempLightVec;');

// 3. Throttle light recalculations from 120ms to 300ms
js = js.replace('if (time - lastPointLightUpdate > 120) {', 'if (time - lastPointLightUpdate > 300) {');

fs.writeFileSync('app.js', js, 'utf8');
console.log('Optimizations written to app.js successfully');
