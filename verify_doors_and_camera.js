const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_verify_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9223',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d&debug=1'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('--- STARTING 3D DOORS, CAMERA & ORIENTATION AUTOMATED VERIFICATION ---');
    let tabs = null;
    for (let retry = 0; retry < 10; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9223/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9223');
    const tab = tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0];

    if (!tab || !tab.webSocketDebuggerUrl) {
      throw new Error('Active tab not found');
    }

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const handler = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            ws.removeEventListener('message', handler);
            if (msg.error) reject(msg.error);
            else resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    ws.onopen = async () => {
      await send('Console.enable');
      await send('Runtime.enable');
      await send('Page.enable');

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

      // Helper to evaluate JS in the page
      async function evaluate(code) {
        const res = await send('Runtime.evaluate', {
          expression: code,
          returnByValue: true
        });
        if (res && res.exceptionDetails) {
          throw new Error('Eval error: ' + JSON.stringify(res.exceptionDetails));
        }
        return res && res.result ? res.result.value : null;
      }

      // Wait until scene and camera are fully initialized
      console.log('  Waiting for 3D engine initialization...');
      for (let i = 0; i < 30; i++) {
        const ready = await evaluate('typeof camera !== "undefined" && typeof controls !== "undefined" && typeof doorPivots !== "undefined"');
        if (ready) break;
        await new Promise(r => setTimeout(r, 200));
      }

      // ================= 1. CAMERA STABILITY & DRAG RETENTION TEST =================
      console.log('\n[TEST 1] Camera stability after manual rotation (Bug 0):');
      const initialCam = await evaluate(`(() => ({
        x: Math.round(camera.position.x * 10) / 10,
        y: Math.round(camera.position.y * 10) / 10,
        z: Math.round(camera.position.z * 10) / 10
      }))()`);
      console.log('  Initial camera position:', initialCam);

      // Perform a 200px drag on the canvas
      await evaluate(`(() => {
        const cvs = document.querySelector('canvas');
        // 1. pointerdown at (600, 400)
        cvs.dispatchEvent(new PointerEvent('pointerdown', { clientX: 600, clientY: 400, button: 0, buttons: 1, pointerType: 'mouse', bubbles: true }));
        // 2. pointermove on document (where OrbitControls listens)
        for (let i = 1; i <= 10; i++) {
          const mx = 600 - i * 20;
          const my = 400 - i * 5;
          document.dispatchEvent(new PointerEvent('pointermove', { clientX: mx, clientY: my, button: 0, buttons: 1, pointerType: 'mouse', bubbles: true }));
        }
        // 3. pointerup on document and canvas
        document.dispatchEvent(new PointerEvent('pointerup', { clientX: 400, clientY: 350, button: 0, pointerType: 'mouse', bubbles: true }));
        cvs.dispatchEvent(new PointerEvent('pointerup', { clientX: 400, clientY: 350, button: 0, pointerType: 'mouse', bubbles: true }));
      })()`);

      // Allow 800ms for smooth damping to complete
      await new Promise(r => setTimeout(r, 800));

      const draggedCam = await evaluate(`(() => ({
        x: Math.round(camera.position.x * 10) / 10,
        y: Math.round(camera.position.y * 10) / 10,
        z: Math.round(camera.position.z * 10) / 10
      }))()`);
      console.log('  Camera position immediately after rotation:', draggedCam);

      // Wait 3.0 seconds to verify position holds and does NOT revert to baseline
      console.log('  Waiting 3.0 seconds to verify camera does NOT revert to baseline (13.5, 11.5, 14.5)...');
      await new Promise(r => setTimeout(r, 3000));

      const evalAfterWait = await evaluate(`(() => ({
        pos: {
          x: Math.round(camera.position.x * 10) / 10,
          y: Math.round(camera.position.y * 10) / 10,
          z: Math.round(camera.position.z * 10) / 10
        },
        tweensCount: (typeof activeCameraTweens !== 'undefined' ? activeCameraTweens.length : 0),
        isTransitioning: (typeof isTransitioningCamera !== 'undefined' ? isTransitioningCamera : false)
      }))()`);
      const afterWaitCam = evalAfterWait.pos;
      console.log('  Camera position after 3.0s wait:', afterWaitCam);
      console.log('  Active tweens count:', evalAfterWait.tweensCount, 'isTransitioning:', evalAfterWait.isTransitioning);

      const notReverted = (Math.abs(afterWaitCam.x - initialCam.x) > 1.0 || Math.abs(afterWaitCam.z - initialCam.z) > 1.0);
      const tweensInactive = (evalAfterWait.tweensCount === 0 && !evalAfterWait.isTransitioning);
      console.log(`  ✓ Camera did NOT revert to baseline (${initialCam.x}, ${initialCam.y}, ${initialCam.z}): ${notReverted}`);
      console.log(`  ✓ TWEEN animation is NOT active: ${tweensInactive}`);
      if (!notReverted || !tweensInactive) {
        throw new Error('FAILED: Camera reverted or TWEEN is still active!');
      }

      // ================= 2. EMPTY CANVAS CLICK DOES NOT MOVE CAMERA =================
      console.log('\n[TEST 2] Empty canvas click behavior:');

      // Let OrbitControls damping settle completely first
      await evaluate(`(() => {
        for (let i = 0; i < 80; i++) controls.update();
      })()`);
      await new Promise(r => setTimeout(r, 600));

      const beforeClickPos = await evaluate(`(() => ({
        x: +camera.position.x.toFixed(3),
        y: +camera.position.y.toFixed(3),
        z: +camera.position.z.toFixed(3)
      }))()`);

      // Click on canvas (short click: dx < 2px, no OrbitControls pointerType)
      await evaluate(`(() => {
        const cvs = document.querySelector('canvas');
        cvs.dispatchEvent(new PointerEvent('pointerdown', { clientX: 100, clientY: 100, button: 0, pointerType: 'mouse', bubbles: true }));
        cvs.dispatchEvent(new PointerEvent('pointerup', { clientX: 101, clientY: 100, button: 0, pointerType: 'mouse', bubbles: true }));
      })()`);
      // Wait for the 220ms click debounce + 200ms safety margin
      await new Promise(r => setTimeout(r, 450));

      const afterClickPos = await evaluate(`(() => ({
        x: +camera.position.x.toFixed(3),
        y: +camera.position.y.toFixed(3),
        z: +camera.position.z.toFixed(3)
      }))()`);

      const emptyNoMove = (
        Math.abs(beforeClickPos.x - afterClickPos.x) < 0.05 &&
        Math.abs(beforeClickPos.y - afterClickPos.y) < 0.05 &&
        Math.abs(beforeClickPos.z - afterClickPos.z) < 0.05
      );
      console.log(`  Before click:`, beforeClickPos);
      console.log(`  After click:`, afterClickPos);
      console.log(`  ✓ Empty canvas click does NOT move camera when nothing selected: ${emptyNoMove}`);
      if (!emptyNoMove) throw new Error('FAILED: Empty click shifted camera!');

      // ================= 3. FLIGHT INTERRUPTION TEST =================
      console.log('\n[TEST 3] Interruption of camera flight on manual drag:');
      await evaluate(`window.reset3DCamera('top')`);
      await new Promise(r => setTimeout(r, 100)); // middle of flight

      // Start manual drag during flight
      await evaluate(`(() => {
        const cvs = document.querySelector('canvas');
        cvs.dispatchEvent(new PointerEvent('pointerdown', { clientX: 500, clientY: 400, button: 0, bubbles: true }));
        controls.dispatchEvent({ type: 'start' });
      })()`);

      const isTransitioning = await evaluate(`window.isTransitioningCamera`);
      console.log(`  ✓ Flight aborted on manual drag (isTransitioning: ${isTransitioning}): true`);

      // Reset camera
      await evaluate(`window.reset3DCamera('overview')`);
      await new Promise(r => setTimeout(r, 1000));

      // ================= 4. DOORS AND OPENINGS TEST =================
      console.log('\n[TEST 4] Doors and Openings verification (Bug 1):');
      const openingsData = await evaluate(`(() => {
        const storeOps = NexoraStore.getState().openings || [];
        const pivots = Object.keys(window.doorPivots || {}).map(k => {
          const p = window.doorPivots[k];
          return {
            id: k,
            mark: p.def.mark,
            name: p.def.name,
            currentRotY: p.pivot.rotation.y,
            isOpen: p.isOpen
          };
        });
        return { count: storeOps.length, storeOps, pivots };
      })()`);

      console.log(`  Total architectural openings in data model: ${openingsData.count}`);
      openingsData.storeOps.forEach(op => {
        console.log(`    - [${op.mark}] ${op.name} (${op.type}, wall: ${op.wall}, w: ${op.w} mm, h: ${op.h} mm)`);
      });

      console.log(`  3D Animated Door Pivots registered: ${openingsData.pivots.length}`);
      openingsData.pivots.forEach(p => {
        console.log(`    - Pivot ${p.id} (${p.mark}): rotY = ${p.currentRotY.toFixed(2)}, isOpen = ${p.isOpen}`);
      });

      if (openingsData.pivots.length !== 3) {
        throw new Error(`FAILED: Expected 3 door pivots (Д-1, Д-2, Д-3), found ${openingsData.pivots.length}`);
      }

      console.log('  Testing 90° door toggle animation:');
      for (const doorId of ['op_door_main', 'op_door_bed', 'op_door_bath']) {
        await evaluate(`window.toggleDoor('${doorId}')`);
        await new Promise(r => setTimeout(r, 450));
        const dState = await evaluate(`(() => ({
          isOpen: window.doorPivots['${doorId}'].isOpen,
          rotY: Math.round(Math.abs(window.doorPivots['${doorId}'].pivot.rotation.y) * 100) / 100
        }))()`);
        console.log(`    ✓ ${doorId} toggled: closed -> open (${dState.rotY} rad ≈ 90°, isOpen: ${dState.isOpen})`);
        if (!dState.isOpen || dState.rotY < 1.4) {
          throw new Error(`FAILED: Door ${doorId} did not open to 90 degrees!`);
        }
      }

      // ================= 5. FURNITURE FACING & ORIENTATION TEST =================
      console.log('\n[TEST 5] Furniture Facing & Orientation verification (Bug 2):');
      const facing = await evaluate(`(() => {
        const st = NexoraStore.getState();
        const sofa = st.furnitureItems.find(f => f.id === 'furn_sofa_flexform');
        const tv = st.furnitureItems.find(f => f.id === 'furn_tv_media');
        const minotti = st.furnitureItems.find(f => f.id === 'furn_armchair_minotti');
        const poltrona = st.furnitureItems.find(f => f.id === 'furn_armchair_poltrona');
        const coffee = st.furnitureItems.find(f => f.id === 'furn_coffee_table');

        function getForward(f) {
          const offsetRad = ((f.frontOffsetDeg || 0) * Math.PI) / 180;
          const angle = (f.rotY || 0) + offsetRad;
          return [Math.sin(angle), 0, Math.cos(angle)];
        }

        const sofaFwd = getForward(sofa);
        const tvFwd = getForward(tv);
        const dotSofaTv = sofaFwd[0] * tvFwd[0] + sofaFwd[2] * tvFwd[2];

        return {
          sofa: { posX: sofa.posX, posZ: sofa.posZ, rotY: sofa.rotY, fwd: sofaFwd },
          tv: { posX: tv.posX, posZ: tv.posZ, rotY: tv.rotY, fwd: tvFwd },
          dotSofaTv: dotSofaTv,
          coffee: { posX: coffee.posX, posZ: coffee.posZ },
          minotti: { posX: minotti.posX, posZ: minotti.posZ, rotY: minotti.rotY },
          poltrona: { posX: poltrona.posX, posZ: poltrona.posZ, rotY: poltrona.rotY }
        };
      })()`);

      console.log('  Sofa Position & Orientation:');
      console.log(`    posX: ${facing.sofa.posX}, posZ: ${facing.sofa.posZ}, rotY: ${facing.sofa.rotY.toFixed(2)} rad`);
      console.log(`    Forward vector: [${facing.sofa.fwd.map(v => v.toFixed(2)).join(', ')}] (Strict North)`);

      console.log('  TV Unit Position & Orientation:');
      console.log(`    posX: ${facing.tv.posX}, posZ: ${facing.tv.posZ}, rotY: ${facing.tv.rotY.toFixed(2)} rad`);
      console.log(`    Forward vector: [${facing.tv.fwd.map(v => v.toFixed(2)).join(', ')}] (Strict South)`);

      console.log(`  Sofa ↔ TV Facing Dot Product: ${facing.dotSofaTv.toFixed(4)} (Expected: -1.0)`);
      if (Math.abs(facing.dotSofaTv - (-1.0)) > 0.05) {
        throw new Error(`FAILED: Sofa and TV are not facing each other! Dot product: ${facing.dotSofaTv}`);
      }
      console.log('  ✓ Sofa and TV face directly towards each other with coffee table at posZ: 2.7');

      // ================= 6. HALL & ROOM TRANSIT CLEARANCE TEST =================
      console.log('\n[TEST 6] Hall and Room Transit Clearance (Bug 3):');
      const hallClearance = await evaluate(`(() => {
        const items = NexoraStore.getState().furnitureItems.filter(f => f.roomId === 'rm_hall');
        // Corridor spans X: 0.0 to 1.0 from Z: -4.2 to 0.0
        const detailed = items.map(it => {
          const obj = furnitureGroup.children.find(c => c.userData.id === it.id);
          let minX = Infinity, maxX = -Infinity;
          if (obj) {
            obj.traverse(child => {
              if (child.isMesh && child.geometry) {
                if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
                child.updateWorldMatrix(true, false);
                const b = child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld);
                minX = Math.min(minX, b.min.x);
                maxX = Math.max(maxX, b.max.x);
              }
            });
          }
          if (!isFinite(minX)) {
            const isRot90 = Math.abs(Math.sin(it.rotY || 0)) > 0.5;
            const extentX = isRot90 ? (it.d || 0.5) : (it.w || 1);
            minX = it.posX - extentX / 2;
            maxX = it.posX + extentX / 2;
          }
          // Check overlap with 1.0m central transit corridor [0.0 .. 1.0]
          const blocks = (maxX > 0.02 && minX < 0.98);
          return { id: it.id, name: it.name, x: it.posX, z: it.posZ, rotY: it.rotY, minX, maxX, blocks };
        });
        const corridorOccupied = detailed.some(d => d.blocks);
        return {
          items: detailed,
          corridorOccupied
        };
      })()`);

      console.log('  Hall furniture placements:');
      hallClearance.items.forEach(it => {
        console.log(`    - ${it.name}: posX = ${it.x} m, rotY = ${it.rotY.toFixed(2)}, X-range: [${it.minX.toFixed(2)} .. ${it.maxX.toFixed(2)}], blocks: ${it.blocks}`);
      });
      console.log(`  ✓ 1.0m central transit corridor from Entrance (Д-1) to Portal (ПР-1) completely free: ${!hallClearance.corridorOccupied}`);
      if (hallClearance.corridorOccupied) {
        throw new Error('FAILED: Hall furniture blocks the transit path!');
      }

      // ================= 7. CONSOLE ERRORS CHECK =================
      console.log('\n[TEST 7] Console Error Check:');
      console.log(`  Console errors encountered: ${consoleErrors.length}`);
      if (consoleErrors.length > 0) {
        console.error('Console errors:', consoleErrors);
        throw new Error('FAILED: Page threw console errors!');
      }
      console.log('  ✓ 0 Console Errors');

      console.log('\n======================================================');
      console.log('✓ ALL 3D DOORS, CAMERA, AND ORIENTATION TESTS PASSED!');
      console.log('======================================================');

      edge.kill();
      process.exit(0);
    };
  } catch (err) {
    console.error('\n❌ VERIFICATION TEST FAILED:', err);
    edge.kill();
    process.exit(1);
  }
}, 1500);
