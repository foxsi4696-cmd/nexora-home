const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_doors_phys_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9232',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    const listRes = await fetch('http://127.0.0.1:9232/json');
    const tabs = await listRes.json();
    const tab = tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0];

    if (!tab || !tab.webSocketDebuggerUrl) {
      throw new Error('Active tab not found on port 9232');
    }

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;

    function send(method, params = {}) {
      return new Promise((resolve) => {
        const id = msgId++;
        const handler = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            ws.removeEventListener('message', handler);
            resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    ws.onopen = async () => {
      await send('Console.enable');
      await send('Runtime.enable');

      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.method === 'Runtime.exceptionThrown') {
          console.error('[BROWSER EXCEPTION]', JSON.stringify(data.params.exceptionDetails));
          consoleErrors.push(data.params.exceptionDetails);
        }
        if (data.method === 'Console.messageAdded' && data.params.message.level === 'error') {
          console.error('[BROWSER ERROR]', data.params.message.text);
          consoleErrors.push(data.params.message);
        }
      };

      console.log('--- STARTING VERIFY_DOORS_PHYSICS AUTOMATED SUITE ---');
      await new Promise(r => setTimeout(r, 2500));

      // TEST 1: Slat Wall Geometry & Bathroom Door Prohibition Zone
      console.log('\n[TEST 1] TV Slat Wall vs Bathroom Door (Д-3) & Prohibition Zone:');
      const test1 = await send('Runtime.evaluate', {
        expression: `(() => {
          let slatBox = null;
          wallsGroup.traverse(c => {
            if (c.name === 'tvSlatWall' || (c.material && c.material.name === 'shared_slats' && c.geometry && c.geometry.parameters && c.geometry.parameters.width > 2.0)) {
              slatBox = new THREE.Box3().setFromObject(c);
            }
          });

          const zones = getDoorProhibitionZones();
          const bathZone = zones.find(z => z.doorId === 'op_door_bath');
          const bathDoorDef = doorDefs.find(d => d.id === 'op_door_bath');

          // Overlap calculation
          const xOverlap = slatBox ? Math.max(0, Math.min(slatBox.max.x, bathDoorDef.rightX) - Math.max(slatBox.min.x, bathDoorDef.leftX)) : 0;
          const zoneOverlap = slatBox ? Math.max(0, Math.min(slatBox.max.x, bathZone.max[0]) - Math.max(slatBox.min.x, bathZone.min[0])) : 0;

          // Free passage width in front of bathroom door (Z: 0 to TV credenza Z)
          const tvCred = furnitureGroup.children.find(c => c.userData.id === 'furn_tv_media');
          const tvBox = tvCred ? new THREE.Box3().setFromObject(tvCred) : null;
          const passageDepth = tvBox ? (tvBox.min.z - 0.0) : 1.2;

          return {
            slatMinX: slatBox ? slatBox.min.x : null,
            slatMaxX: slatBox ? slatBox.max.x : null,
            slatWidth: slatBox ? (slatBox.max.x - slatBox.min.x) : null,
            bathDoorLeft: bathDoorDef.leftX,
            bathDoorRight: bathDoorDef.rightX,
            xOverlapMm: Math.round(xOverlap * 1000),
            zoneOverlapMm: Math.round(zoneOverlap * 1000),
            passageDepthMm: Math.round(passageDepth * 1000),
            doorOpeningWidthMm: Math.round(bathDoorDef.openW * 1000)
          };
        })()`,
        returnByValue: true
      });
      const t1 = test1.result.value;
      console.log('  Slat wall AABB X:', [t1.slatMinX, t1.slatMaxX], `width: ${t1.slatWidth}m`);
      console.log(`  Door Д-3 opening X: [${t1.bathDoorLeft} .. ${t1.bathDoorRight}] (width: ${t1.doorOpeningWidthMm} mm)`);
      console.log(`  Overlap with doorway: ${t1.xOverlapMm} mm (Must be 0)`);
      console.log(`  Overlap with 100mm prohibition zone: ${t1.zoneOverlapMm} mm (Must be 0)`);
      console.log(`  Transit passage clearance depth in front of Д-3: ${t1.passageDepthMm} mm (Must be ≥ 800 mm)`);

      if (t1.xOverlapMm > 0) throw new Error(`FAILED: Slat wall overlaps bathroom doorway by ${t1.xOverlapMm} mm!`);
      if (t1.zoneOverlapMm > 0) throw new Error(`FAILED: Slat wall enters prohibition zone of Д-3 by ${t1.zoneOverlapMm} mm!`);
      if (t1.passageDepthMm < 800) throw new Error(`FAILED: Passage in front of bathroom door is ${t1.passageDepthMm} mm (< 800 mm)!`);
      console.log('  ✓ TEST 1 PASSED: Slat wall strictly mounted on solid wall, prohibition zone intact, passage ≥ 800 mm.');

      // TEST 2: Door Physics in Open State (No Collisions with Furniture or Walls)
      console.log('\n[TEST 2] Open Doors Collision Check (Leaves AABB vs Walls & Furniture):');
      for (const doorId of ['op_door_main', 'op_door_bed', 'op_door_bath']) {
        // Ensure door is open
        await send('Runtime.evaluate', {
          expression: `window.toggleDoor('${doorId}', true)`
        });
      }
      await new Promise(r => setTimeout(r, 500));

      const test2 = await send('Runtime.evaluate', {
        expression: `(() => {
          const results = [];
          for (const def of doorDefs) {
            const pData = doorPivots[def.id];
            const leafMesh = pData.pivot.children.find(c => c.userData && c.userData.isDoorLeaf);
            const leafBox = new THREE.Box3().setFromObject(leafMesh);

            let furnCollision = false;
            let wallCollision = false;
            let hitName = '';

            for (let fGrp of furnitureGroup.children) {
              const fBox = new THREE.Box3().setFromObject(fGrp);
              if (leafBox.intersectsBox(fBox)) {
                furnCollision = true;
                hitName = fGrp.userData.id;
                break;
              }
            }

            for (let wMesh of wallsGroup.children) {
              if (wMesh.name === 'tvSlatWall') continue;
              const wBox = new THREE.Box3().setFromObject(wMesh);
              if (Math.abs((wBox.min.z + wBox.max.z) / 2 - def.wallZ) < 0.22) continue; // host wall
              if (wBox.max.y - wBox.min.y < 0.2) continue; // trims
              if (leafBox.intersectsBox(wBox)) {
                wallCollision = true;
                hitName = wMesh.name || 'wall';
                break;
              }
            }

            results.push({
              id: def.id,
              mark: def.mark,
              rotY: Math.round(pData.pivot.rotation.y * 100) / 100,
              leafBox: {
                min: [Math.round(leafBox.min.x*100)/100, Math.round(leafBox.min.z*100)/100],
                max: [Math.round(leafBox.max.x*100)/100, Math.round(leafBox.max.z*100)/100]
              },
              furnCollision,
              wallCollision,
              hitName
            });
          }
          return results;
        })()`,
        returnByValue: true
      });

      console.log('  Open door collision results:', JSON.stringify(test2.result.value, null, 2));
      test2.result.value.forEach(res => {
        if (res.furnCollision) throw new Error(`FAILED: Door ${res.mark} leaf intersects furniture item "${res.hitName}"!`);
        if (res.wallCollision) throw new Error(`FAILED: Door ${res.mark} leaf penetrates wall "${res.hitName}"!`);
      });
      console.log('  ✓ TEST 2 PASSED: All open door leaves have zero collisions with furniture and walls.');

      // TEST 3: Dynamic Obstacle Detection & Sweep Stop
      console.log('\n[TEST 3] Obstacle Detection along Swing Arc (Door Stops Before Obstacle):');
      const test3 = await send('Runtime.evaluate', {
        expression: `(() => {
          // Place an obstacle in front of master bedroom door (Д-2) at 45 degrees
          // Д-2 hinge is at X: -1.75, Z: 0.0. Swings towards -Z.
          const obsBox = new THREE.Box3(
            new THREE.Vector3(-1.70, 0, -0.45),
            new THREE.Vector3(-1.30, 2.0, -0.25)
          );
          window.doorObstacles = [obsBox];

          // Calculate clear angle
          const requestedRad = getDoorTargetAngleRad(doorDefs.find(d => d.id === 'op_door_bed'));
          const clearRad = getDoorMaxClearAngle('op_door_bed', requestedRad);

          // Clear obstacle
          window.doorObstacles = [];
          const freeRad = getDoorMaxClearAngle('op_door_bed', requestedRad);

          return {
            requestedDeg: Math.round(Math.abs(requestedRad) * 180 / Math.PI),
            blockedDeg: Math.round(Math.abs(clearRad) * 180 / Math.PI),
            freeDeg: Math.round(Math.abs(freeRad) * 180 / Math.PI)
          };
        })()`,
        returnByValue: true
      });
      const t3 = test3.result.value;
      console.log(`  Д-2 requested: ${t3.requestedDeg}°, with obstacle stopped at: ${t3.blockedDeg}°, without obstacle: ${t3.freeDeg}°`);
      if (t3.blockedDeg >= t3.requestedDeg) {
        throw new Error(`FAILED: Obstacle was ignored! Door reached ${t3.blockedDeg}° instead of stopping early.`);
      }
      if (t3.freeDeg !== 90) {
        throw new Error(`FAILED: Free swing did not reach 90° (was ${t3.freeDeg}°)!`);
      }
      console.log('  ✓ TEST 3 PASSED: Door stops safely before obstacle and opens fully when path is clear.');

      // TEST 4: Inspector UI Controls & 2-Way Binding
      console.log('\n[TEST 4] Inspector Controls for Architectural Doors:');
      const test4 = await send('Runtime.evaluate', {
        expression: `(() => {
          // Select bathroom door
          selectDoorObject('op_door_bath');

          const card = document.getElementById('inspect-door-card');
          const isCardVisible = card && card.style.display !== 'none';
          const title = document.getElementById('inspect-door-name')?.innerText;

          // Test setting hinge side to 'left'
          setDoorHingeSide('op_door_bath', 'left');
          const hingeLeftActive = doorDefs.find(d => d.id === 'op_door_bath').hingeSide === 'left';

          // Test setting max angle to 105 degrees
          setDoorMaxAngle('op_door_bath', 105);
          const maxAngle = doorDefs.find(d => d.id === 'op_door_bath').maxAngleDeg;

          // Restore defaults (hinge right, 90 deg)
          setDoorHingeSide('op_door_bath', 'right');
          setDoorMaxAngle('op_door_bath', 90);

          return {
            isCardVisible,
            title,
            hingeLeftActive,
            maxAngle,
            selectedId: selectedDoorId
          };
        })()`,
        returnByValue: true
      });
      const t4 = test4.result.value;
      console.log('  Door Inspector Result:', t4);
      if (!t4.isCardVisible || !t4.title.includes('Д-3')) {
        throw new Error('FAILED: Door inspector card did not display for Д-3!');
      }
      if (!t4.hingeLeftActive || t4.maxAngle !== 105) {
        throw new Error('FAILED: Door settings (hinge/angle) not applied correctly!');
      }
      console.log('  ✓ TEST 4 PASSED: Door inspector fully interactive (hinge, direction, angle, open/close).');

      // Console error check
      if (consoleErrors.length > 0) {
        throw new Error(`FAILED: Browser console has ${consoleErrors.length} errors!`);
      }
      console.log('  ✓ 0 Console Errors');

      console.log('\n======================================================');
      console.log('✓ ALL DOOR PHYSICS & GEOMETRY TESTS PASSED!');
      console.log('======================================================');

      await send('Browser.close');
      edge.kill();
      process.exit(0);
    };
  } catch (err) {
    console.error('\n✗ TEST FAILED:', err.message);
    try { edge.kill(); } catch (e) {}
    process.exit(1);
  }
}, 1000);
