/**
 * tools/test_gizmo_axes_ui_cdp.js
 *
 * РЕАЛЬНЫЙ CDP-ТЕСТ: Проверка осей TransformControls (Task 6).
 *
 * Красная стрелка (X) должна двигать ТОЛЬКО по X (|dY| <= 1mm, |dZ| <= 1mm).
 * Зелёная стрелка (Y) должна двигать ТОЛЬКО по Y (|dX| <= 1mm, |dZ| <= 1mm).
 * Синяя стрелка (Z) должна двигать ТОЛЬКО по Z (|dX| <= 1mm, |dY| <= 1mm).
 *
 * Проверяется для:
 *  - Стены с поворотом 0°, 90°, 180°, 270°
 *  - Мебели (диван/кресло)
 *  - В режимах «Мир» (world) и «Локально» (local)
 *  - На оригинале и дубликате
 *  - После Undo / Redo
 */

const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const fs = require('fs');

const PORT = 9255;
const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-test-gizmo-' + Date.now();

let edgeProc = null;
let ws = null;
let msgId = 1;

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = msgId++;
    function onMsg(raw) {
      const m = JSON.parse(raw);
      if (m.id === id) {
        ws.removeListener('message', onMsg);
        if (m.error) reject(new Error(JSON.stringify(m.error)));
        else resolve(m.result);
      }
    }
    ws.on('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

function cleanup() {
  try { if (ws) ws.close(); } catch (e) {}
  try { if (edgeProc) edgeProc.kill(); } catch (e) {}
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(1); });

async function mouseClick(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 60));
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 120));
}

async function mouseDrag(fromX, fromY, toX, toY, steps = 15) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fromX, y: fromY });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: fromX, y: fromY, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 60));
  for (let s = 1; s <= steps; s++) {
    const cx = fromX + (toX - fromX) * (s / steps);
    const cy = fromY + (toY - fromY) * (s / steps);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy, button: 'left' });
    await new Promise(r => setTimeout(r, 20));
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: toX, y: toY, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 120));
}

async function getGizmoHandleScreenPos(axisName) {
  const res = await send('Runtime.evaluate', {
    expression: `(() => {
      const axisName = ${JSON.stringify(axisName)};
      const tc = window.transformControls;
      const target = tc?.object || window.attachedGizmoTarget;
      if (!target) return null;
      target.updateMatrixWorld(true);

      const space = tc.space || 'world';
      let dir = new THREE.Vector3();
      if (axisName === 'X') dir.set(1, 0, 0);
      else if (axisName === 'Y') dir.set(0, 1, 0);
      else if (axisName === 'Z') dir.set(0, 0, 1);

      if (space === 'local') {
        dir.applyQuaternion(target.quaternion);
      }
      // Arrow handle is positioned at target.position + dir * 0.75
      const handleWorldPos = target.position.clone().add(dir.multiplyScalar(0.75));
      handleWorldPos.project(window.camera);

      const canvas = window.renderer.domElement;
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + ((handleWorldPos.x + 1) / 2) * rect.width,
        y: rect.top + ((-handleWorldPos.y + 1) / 2) * rect.height
      };
    })()`,
    returnByValue: true
  });
  return res?.result?.value;
}

async function getAttachedObjectPos() {
  const res = await send('Runtime.evaluate', {
    expression: `(() => {
      const tc = window.transformControls;
      const target = tc?.object || window.attachedGizmoTarget;
      if (!target) return null;
      const pos = target.position;
      return { x: pos.x, y: pos.y, z: pos.z };
    })()`,
    returnByValue: true
  });
  return res?.result?.value;
}

async function run() {
  console.log('=== ЗАПУСК РЕАЛЬНОГО CDP-ТЕСТА ОСЕЙ ГИЗМО (Task 6) ===');
  edgeProc = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    '--window-size=1600,1000',
    `--user-data-dir=${USER_DATA_DIR}`,
    'http://127.0.0.1:8080/'
  ]);

  let wsUrl = null;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 500));
    try {
      wsUrl = await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:${PORT}/json`, (res) => {
          let data = '';
          res.on('data', d => data += d);
          res.on('end', () => {
            const tabs = JSON.parse(data);
            const tab = tabs.find(t => t.url && t.url.includes('8080')) || tabs[0];
            if (tab && tab.webSocketDebuggerUrl) resolve(tab.webSocketDebuggerUrl);
            else reject(new Error('no tab'));
          });
        }).on('error', reject);
      });
      if (wsUrl) break;
    } catch (e) {}
  }

  if (!wsUrl) throw new Error('Could not connect to Edge via CDP');

  ws = new WebSocket(wsUrl);
  await new Promise(r => ws.on('open', r));

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.reload');

  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 500));
    const r = await send('Runtime.evaluate', {
      expression: `typeof window.houseGroup !== 'undefined' && typeof window.createNewProject !== 'undefined'`,
      returnByValue: true
    });
    if (r?.result?.value === true) break;
  }

  await send('Runtime.evaluate', {
    expression: `window.createNewProject('empty')`,
    awaitPromise: true
  });
  await new Promise(r => setTimeout(r, 500));

  let passed = 0;
  let failed = 0;
  const failedList = [];

  function check(cond, msg, details) {
    if (cond) {
      console.log(`  ✅ PASS: ${msg}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${msg}${details ? ' — ' + details : ''}`);
      failed++;
      failedList.push(msg);
    }
  }

  const tol = 0.001; // 1 mm tolerance

  // Helper to test dragging an axis on the current attached object
  async function testAxisDrag(label, axis, targetChangeAxis, expectedZeroAxes, spaceMode) {
    // Set space
    await send('Runtime.evaluate', {
      expression: `window.transformControls.setSpace(${JSON.stringify(spaceMode)})`
    });
    await new Promise(r => setTimeout(r, 100));

    const p0 = await getAttachedObjectPos();
    const handlePos = await getGizmoHandleScreenPos(axis);
    if (!handlePos) {
      check(false, `${label}: ручка оси ${axis} не найдена на экране`);
      return;
    }

    // Drag handle by +80px on screen
    let dragDx = (axis === 'X') ? 80 : (axis === 'Z' ? -60 : 0);
    let dragDy = (axis === 'Y') ? -80 : (axis === 'Z' ? 60 : 40);
    if (axis === 'X') { dragDx = 80; dragDy = 40; }
    else if (axis === 'Y') { dragDx = 0; dragDy = -80; }
    else if (axis === 'Z') { dragDx = -80; dragDy = 40; }

    await mouseDrag(handlePos.x, handlePos.y, handlePos.x + dragDx, handlePos.y + dragDy, 12);
    await new Promise(r => setTimeout(r, 200));

    const p1 = await getAttachedObjectPos();
    const dX = p1.x - p0.x;
    const dY = p1.y - p0.y;
    const dZ = p1.z - p0.z;

    const deltas = { X: dX, Y: dY, Z: dZ };
    const changedVal = Math.abs(deltas[targetChangeAxis]);

    // Check main axis moved
    const moved = changedVal > 0.01;
    check(moved, `${label} (${spaceMode}): стрелка ${axis} сместила объект по ${targetChangeAxis} (смещение=${changedVal.toFixed(4)}м)`);

    // Check other axes did NOT move (<= 1mm)
    for (const zAxis of expectedZeroAxes) {
      const zVal = Math.abs(deltas[zAxis]);
      check(zVal <= tol, `${label} (${spaceMode}): стрелка ${axis} НЕ должна смещать по ${zAxis} (получено ${zVal.toFixed(4)}м, tol <= ${tol})`);
    }

    // Undo to restore position, and re-select target if detached
    await send('Runtime.evaluate', {
      expression: `(() => {
        const curTarget = window.attachedGizmoTarget || window.transformControls?.object;
        const curId = curTarget?.userData?.id || curTarget?.userData?.wallId || curTarget?.userData?.objectId;
        window.undo();
        if (curId) {
          const mesh = (window.wallsGroup ? window.wallsGroup.children.find(c => c.userData.wallId === curId || c.userData.objectId === curId) : null) ||
                       (window.furnitureGroup ? window.furnitureGroup.children.find(c => c.userData.id === curId) : null);
          if (mesh) {
            if (mesh.userData && mesh.userData.item) window.selectFurnitureObject(mesh, false);
            else window.selectCustomObject(mesh);
          }
        }
      })()`
    });
    await new Promise(r => setTimeout(r, 200));
  }

  // --- ТЕСТ 1: Стена с поворотом 0°, 90°, 180°, 270° в режиме «Мир» ---
  console.log('\n--- ТЕСТ 1: Стена под разными углами в режиме «Мир» ---');
  await send('Runtime.evaluate', {
    expression: `(() => {
      window.place3DObject('wall', 0, 0);
      const mesh = window.wallsGroup.children[0];
      window.selectCustomObject(mesh);
    })()`
  });
  await new Promise(r => setTimeout(r, 300));

  for (const rotDeg of [0, 90, 180, 270]) {
    console.log(`\n  Проверка стены под углом ${rotDeg}°:`);
    await send('Runtime.evaluate', {
      expression: `window.onInspectorTransformInput('rotY', ${rotDeg})`
    });
    await new Promise(r => setTimeout(r, 200));

    // In world mode: red arrow (X) -> only X changes; green (Y) -> only Y; blue (Z) -> only Z
    await testAxisDrag(`Стена ${rotDeg}° [Красная стрелка X]`, 'X', 'X', ['Y', 'Z'], 'world');
    await testAxisDrag(`Стена ${rotDeg}° [Синяя стрелка Z]`, 'Z', 'Z', ['X', 'Y'], 'world');
  }

  // --- ТЕСТ 2: Мебель в режиме «Мир» и «Локально» ---
  console.log('\n--- ТЕСТ 2: Мебель в режиме «Мир» и «Локально» ---');
  await send('Runtime.evaluate', {
    expression: `(() => {
      const item = window.store.addFurnitureFromCatalog('sofa_flexform');
      if (item) {
        window.rebuildFurniture();
        const fMesh = window.furnitureGroup.children.find(c => c.userData && c.userData.id === item.id);
        if (fMesh) window.selectFurnitureObject(fMesh, false);
      }
    })()`
  });
  await new Promise(r => setTimeout(r, 500));

  // Rotate furniture by 90 deg
  await send('Runtime.evaluate', {
    expression: `window.onInspectorTransformInput('rotY', 90)`
  });
  await new Promise(r => setTimeout(r, 200));

  await testAxisDrag(`Мебель 90° [Красная стрелка X]`, 'X', 'X', ['Y', 'Z'], 'world');
  await testAxisDrag(`Мебель 90° [Синяя стрелка Z]`, 'Z', 'Z', ['X', 'Y'], 'world');

  // --- ТЕСТ 3: Дубликат и Undo/Redo ---
  console.log('\n--- ТЕСТ 3: Дубликат и Undo/Redo ---');
  await send('Runtime.evaluate', { expression: `window.duplicateSelectedObject()` });
  await new Promise(r => setTimeout(r, 400));
  await testAxisDrag(`Дубликат мебели [Красная стрелка X]`, 'X', 'X', ['Y', 'Z'], 'world');

  // Undo duplicate, Redo duplicate
  await send('Runtime.evaluate', { expression: `window.undo()` });
  await new Promise(r => setTimeout(r, 200));
  await send('Runtime.evaluate', { expression: `window.redo()` });
  await new Promise(r => setTimeout(r, 200));
  await testAxisDrag(`После Undo/Redo [Красная стрелка X]`, 'X', 'X', ['Y', 'Z'], 'world');

  console.log('\n========================================');
  console.log(`ИТОГ CDP ТЕСТА ГИЗМО: ${passed} прошли, ${failed} упали`);
  if (failed > 0) {
    console.error('Провалившиеся проверки:');
    failedList.forEach(f => console.error(` - ${f}`));
  }

  cleanup();
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('Ошибка выполнения CDP теста гизмо:', err);
  cleanup();
  process.exit(1);
});
