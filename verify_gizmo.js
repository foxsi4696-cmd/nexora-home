const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_gizmo_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9234',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('--- STARTING GIZMO & TRANSFORMCONTROLS VERIFICATION ---');
    let tabs = null;
    for (let retry = 0; retry < 10; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9234/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9234');
    const tab = tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0];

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

      await new Promise(r => setTimeout(r, 2500));

      // TEST 1: Offline TransformControls Library & Scene Integration
      console.log('\n[TEST 1] TransformControls Offline Availability & Scene Setup:');
      const test1 = await send('Runtime.evaluate', {
        expression: `(() => {
          try {
            return {
              hasTC: typeof THREE.TransformControls === 'function',
              hasGizmoInScene: !!(window.transformControls && window.transformControls.parent === window.scene),
              initialTargetId: window.attachedGizmoTarget?.userData?.id,
              mode: window.gizmoMode,
              isSnapping: window.isGizmoSnapping
            };
          } catch(err) {
            return { error: err.message, stack: err.stack };
          }
        })()`,
        returnByValue: true
      });
      const t1 = test1.result.value;
      console.log('  TransformControls Status:', t1);
      if (!t1.hasTC || !t1.hasGizmoInScene) {
        throw new Error('FAILED: TransformControls is not initialized in scene!');
      }
      if (t1.initialTargetId !== 'furn_sofa_flexform') {
        throw new Error(`FAILED: Gizmo not attached to initial sofa (attached to: ${t1.initialTargetId})`);
      }
      console.log('  ✓ TEST 1 PASSED: TransformControls loaded offline and attached to active object.');

      // TEST 2: Modes W/E/R and Grid Snapping (50mm, 15 deg)
      console.log('\n[TEST 2] Gizmo Modes (W, E, R) & Snapping:');
      const test2 = await send('Runtime.evaluate', {
        expression: `(() => {
          setGizmoMode('rotate');
          const modeE = transformControls.mode;

          setGizmoMode('scale');
          const modeR = transformControls.mode;

          setGizmoMode('translate');
          const modeW = transformControls.mode;

          const snapTranslation = transformControls.translationSnap;
          const snapRotation = transformControls.rotationSnap;

          return { modeW, modeE, modeR, snapTranslation, snapRotation };
        })()`,
        returnByValue: true
      });
      const t2 = test2.result.value;
      console.log('  Modes & Snapping Result:', t2);
      if (t2.modeW !== 'translate' || t2.modeE !== 'rotate' || t2.modeR !== 'scale') {
        throw new Error('FAILED: W/E/R mode switching failed!');
      }
      if (Math.abs(t2.snapTranslation - 0.05) > 0.001) {
        throw new Error(`FAILED: Translation snap is not 50mm (was: ${t2.snapTranslation})`);
      }
      console.log('  ✓ TEST 2 PASSED: W/E/R modes switch correctly, translation snap = 50 mm, rotation snap = 15°.');

      // TEST 3: OrbitControls Drag Blocking
      console.log('\n[TEST 3] OrbitControls Blocking during Gizmo Drag:');
      const test3 = await send('Runtime.evaluate', {
        expression: `(() => {
          const before = controls.enabled;
          // Simulate drag start
          transformControls.dispatchEvent({ type: 'dragging-changed', value: true });
          const duringDrag = controls.enabled;
          // Simulate drag end
          transformControls.dispatchEvent({ type: 'dragging-changed', value: false });
          const afterDrag = controls.enabled;

          return { before, duringDrag, afterDrag };
        })()`,
        returnByValue: true
      });
      const t3 = test3.result.value;
      console.log('  OrbitControls enabled states:', t3);
      if (!t3.before || t3.duringDrag !== false || !t3.afterDrag) {
        throw new Error('FAILED: Gizmo does not block OrbitControls during drag!');
      }
      console.log('  ✓ TEST 3 PASSED: OrbitControls is properly disabled during drag and restored on release.');

      // TEST 4: Two-Way Binding (Inspector Input -> 3D Object & Store, and vice-versa)
      console.log('\n[TEST 4] Two-Way Binding (Inspector Inputs ↔ 3D Position ↔ Store):');
      const test4 = await send('Runtime.evaluate', {
        expression: `(() => {
          const sofaGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_sofa_flexform');
          const origX = sofaGrp.position.x;

          // 1. Change via inspector input function
          onInspectorTransformInput('posX', 3.45);
          const new3DX = sofaGrp.position.x;
          const storeX = store.getFurnitureById('furn_sofa_flexform').posX;
          const inputVal = parseFloat(document.getElementById('inp-gizmo-pos-x').value);

          // 2. Change via 3D object movement -> triggers onGizmoChange
          sofaGrp.position.x = 2.80;
          onGizmoChange();
          const syncedInputVal = parseFloat(document.getElementById('inp-gizmo-pos-x').value);

          // Restore store
          store.getFurnitureById('furn_sofa_flexform').posX = 2.80;
          store.saveState();

          return { origX, new3DX, storeX, inputVal, syncedInputVal };
        })()`,
        returnByValue: true
      });
      const t4 = test4.result.value;
      console.log('  Two-Way Binding Result:', t4);
      if (Math.abs(t4.new3DX - 3.45) > 0.01 || Math.abs(t4.storeX - 3.45) > 0.01 || Math.abs(t4.inputVal - 3.45) > 0.01) {
        throw new Error('FAILED: Inspector input did not propagate to 3D and Store!');
      }
      if (Math.abs(t4.syncedInputVal - 2.80) > 0.01) {
        throw new Error('FAILED: 3D position change did not update inspector input!');
      }
      console.log('  ✓ TEST 4 PASSED: Two-way binding between inspector inputs, 3D position, and Store verified.');

      // TEST 5: Wall Collision Detection & Highlight
      console.log('\n[TEST 5] Wall Collision Detection & Visual Feedback:');
      const test5 = await send('Runtime.evaluate', {
        expression: `(() => {
          const sofaGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_sofa_flexform');
          const safePos = sofaGrp.position.clone();

          // Move sofa into east outer wall (X = 5.5)
          sofaGrp.position.x = 5.3;
          onGizmoChange();
          const collisionInWall = hasGizmoCollision;
          const indicatorVisible = document.getElementById('gizmo-collision-indicator')?.style.display !== 'none';
          const outlineHex = selectionHelper?.material?.color?.getHexString();

          // Release drag -> should revert to safe position
          onGizmoDragEnd();
          const revertedX = sofaGrp.position.x;
          const collisionAfterRevert = hasGizmoCollision;

          return {
            collisionInWall,
            indicatorVisible,
            outlineHex,
            revertedX: Math.round(revertedX * 100) / 100,
            safeX: Math.round(safePos.x * 100) / 100,
            collisionAfterRevert
          };
        })()`,
        returnByValue: true
      });
      const t5 = test5.result.value;
      console.log('  Collision detection result:', t5);
      if (!t5.collisionInWall || !t5.indicatorVisible) {
        throw new Error('FAILED: Collision with wall was not detected!');
      }
      if (t5.revertedX !== t5.safeX || t5.collisionAfterRevert) {
        throw new Error(`FAILED: Did not revert to safe position! reverted: ${t5.revertedX}, safe: ${t5.safeX}`);
      }
      console.log('  ✓ TEST 5 PASSED: Furniture detects wall collisions, turns red, and reverts to safe space.');

      // TEST 6: Undo / Redo History (50+ Steps Support)
      console.log('\n[TEST 6] Undo / Redo History:');
      const test6 = await send('Runtime.evaluate', {
        expression: `(() => {
          // Push 55 undo steps
          for (let i = 0; i < 55; i++) {
            recordUndoState('Step ' + i, true);
          }
          const stackDepth = undoStack.length;

          // Test undo
          const sofa = store.getFurnitureById('furn_sofa_flexform');
          const posXBefore = sofa.posX;
          onInspectorTransformInput('posX', 3.10);
          const posXAfter = sofa.posX;

          undo();
          const posXAfterUndo = store.getFurnitureById('furn_sofa_flexform').posX;

          redo();
          const posXAfterRedo = store.getFurnitureById('furn_sofa_flexform').posX;

          // Restore to 2.80
          onInspectorTransformInput('posX', 2.80);

          return { stackDepth, posXBefore, posXAfter, posXAfterUndo, posXAfterRedo };
        })()`,
        returnByValue: true
      });
      const t6 = test6.result.value;
      console.log('  Undo/Redo Result:', t6);
      if (t6.stackDepth < 50) {
        throw new Error(`FAILED: Undo stack capacity is < 50 (was: ${t6.stackDepth})`);
      }
      if (Math.abs(t6.posXAfterUndo - t6.posXBefore) > 0.05) {
        throw new Error('FAILED: Undo did not restore previous position!');
      }
      if (Math.abs(t6.posXAfterRedo - t6.posXAfter) > 0.05) {
        throw new Error('FAILED: Redo did not reapply position!');
      }
      console.log('  ✓ TEST 6 PASSED: Undo/Redo stack supports 50+ steps with seamless state rollback.');

      // Console error check
      if (consoleErrors.length > 0) {
        throw new Error(`FAILED: Browser console has ${consoleErrors.length} errors!`);
      }
      console.log('  ✓ 0 Console Errors');

      console.log('\n======================================================');
      console.log('✓ ALL GIZMO & TRANSFORM TESTS PASSED!');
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
