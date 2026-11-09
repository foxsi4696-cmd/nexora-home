const fs = require('fs');

let js = fs.readFileSync('app.js', 'utf8');

// 1. Optimize shadowMap size: 2048 -> 1024
js = js.replace('sunLight.shadow.mapSize.width = 2048;', 'sunLight.shadow.mapSize.width = 1024;');
js = js.replace('sunLight.shadow.mapSize.height = 2048;', 'sunLight.shadow.mapSize.height = 1024;');

// 2. Improve OrbitControls responsiveness (less floaty lag during drag)
js = js.replace('controls.dampingFactor = 0.08;', 'controls.dampingFactor = 0.14;');

// 3. Optimize updateDynamicPointLights:
// Instead of creating multiple new THREE.Vector3() per lamp/spot and sorting every 120ms,
// check if camera moved significantly (> 0.08 units distance squared).
const oldPlFunc = `function updateDynamicPointLights() {
      const candidates = [];

      furnitureGroup.children.forEach(grp => {
        const it = grp.userData.item;
        if (!it) return;
        if (grp.userData.tvLight && grp.userData.tvLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.tvLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.tvLight.color, intensity: 1.6, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.lampLight && grp.userData.lampLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.lampLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.lampLight.color, intensity: 1.8, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.mirrorLight && grp.userData.mirrorLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.mirrorLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.mirrorLight.color, intensity: 1.2, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.interiorLight && grp.userData.interiorLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.interiorLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.interiorLight.color, intensity: 1.2, dist: wp.distanceToSquared(camera.position) });
        }
      });

      Object.keys(window.ceilingSpots).forEach(roomId => {
        if (window.roomLightStates[roomId]) {
          window.ceilingSpots[roomId].forEach(spot => {
            const wp = new THREE.Vector3();
            spot.getWorldPosition(wp);
            candidates.push({
              pos: wp,
              col: new THREE.Color(0xFFE8D6),
              intensity: (window.nightMode ? 1.4 : 0.8) * (window.roomBrightness[roomId] || 1.0),
              dist: wp.distanceToSquared(camera.position)
            });
          });
        }
      });

      candidates.sort((a, b) => a.dist - b.dist);

      for (let i = 0; i < 6; i++) {
        const pl = pointLightPool[i];
        if (i < candidates.length) {
          pl.position.copy(candidates[i].pos);
          pl.color.copy(candidates[i].col);
          pl.intensity = candidates[i].intensity;
        } else {
          pl.intensity = 0.0;
        }
      }
    }`;

const newPlFunc = `const _lastCamLightPos = new THREE.Vector3(-999, -999, -999);
    function updateDynamicPointLights(force = false) {
      if (!camera || !furnitureGroup || !window.ceilingSpots) return;
      if (!force && _lastCamLightPos.distanceToSquared(camera.position) < 0.08) {
        return; // Camera position changed minimally: skip expensive sort & position queries
      }
      _lastCamLightPos.copy(camera.position);

      const candidates = [];

      furnitureGroup.children.forEach(grp => {
        const it = grp.userData.item;
        if (!it) return;
        if (grp.userData.tvLight && grp.userData.tvLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.tvLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.tvLight.color, intensity: 1.6, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.lampLight && grp.userData.lampLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.lampLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.lampLight.color, intensity: 1.8, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.mirrorLight && grp.userData.mirrorLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.mirrorLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.mirrorLight.color, intensity: 1.2, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.interiorLight && grp.userData.interiorLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.interiorLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.interiorLight.color, intensity: 1.2, dist: wp.distanceToSquared(camera.position) });
        }
      });

      Object.keys(window.ceilingSpots).forEach(roomId => {
        if (window.roomLightStates[roomId]) {
          window.ceilingSpots[roomId].forEach(spot => {
            const wp = new THREE.Vector3();
            spot.getWorldPosition(wp);
            candidates.push({
              pos: wp,
              col: new THREE.Color(0xFFE8D6),
              intensity: (window.nightMode ? 1.4 : 0.8) * (window.roomBrightness[roomId] || 1.0),
              dist: wp.distanceToSquared(camera.position)
            });
          });
        }
      });

      candidates.sort((a, b) => a.dist - b.dist);

      for (let i = 0; i < 6; i++) {
        const pl = pointLightPool[i];
        if (i < candidates.length) {
          pl.position.copy(candidates[i].pos);
          pl.color.copy(candidates[i].col);
          pl.intensity = candidates[i].intensity;
        } else {
          pl.intensity = 0.0;
        }
      }
    }`;

// Check line endings and replace safely
if (js.includes('sunLight.shadow.mapSize.width = 2048;')) {
  js = js.replace('sunLight.shadow.mapSize.width = 2048;', 'sunLight.shadow.mapSize.width = 1024;');
  js = js.replace('sunLight.shadow.mapSize.height = 2048;', 'sunLight.shadow.mapSize.height = 1024;');
  console.log('Shadow map size optimized to 1024x1024');
}

if (js.includes('controls.dampingFactor = 0.08;')) {
  js = js.replace('controls.dampingFactor = 0.08;', 'controls.dampingFactor = 0.14;');
  console.log('Damping factor optimized to 0.14 for responsive panning');
}

const plIdx = js.indexOf('function updateDynamicPointLights()');
const plEnd = js.indexOf('// ================================================================', plIdx);
if (plIdx !== -1 && plEnd !== -1) {
  js = js.substring(0, plIdx) + newPlFunc + '\r\n\r\n    ' + js.substring(plEnd);
  console.log('updateDynamicPointLights throttled & optimized');
}

fs.writeFileSync('app.js', js, 'utf8');
console.log('app.js saved successfully');
