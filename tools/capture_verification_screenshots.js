/**
 * tools/capture_verification_screenshots.js
 * Captures verification screenshots via CDP for:
 * 1. Walls L-shape before and after duplicate
 * 2. Gizmo on wall before & after X and Z drag
 * 3. Gizmo on furniture before & after X and Z drag
 */

const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const fs = require('path');
const nodeFs = require('fs');

const PORT = 9288;
const edgePath = nodeFs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-test-shots-' + Date.now();
const OUT_DIR = 'C:\\Users\\Asus\\.gemini\\antigravity\\brain\\448fbb07-4abb-4a9e-8962-2dc4fe1d160e';
const LOCAL_SHOTS_DIR = 'c:\\Users\\Asus\\Downloads\\3д модель дома\\screenshots';

if (!nodeFs.existsSync(LOCAL_SHOTS_DIR)) {
  nodeFs.mkdirSync(LOCAL_SHOTS_DIR, { recursive: true });
}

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

async function mouseDrag(fromX, fromY, toX, toY, steps = 15) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fromX, y: fromY });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: fromX, y: fromY, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 60));
  for (let s = 1; s <= steps; s++) {
    const cx = fromX + (toX - fromX) * (s / steps);
    const cy = fromY + (toY - fromY) * (s / steps);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
    await new Promise(r => setTimeout(r, 20));
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: toX, y: toY, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 150));
}

async function capture(name) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(shot.data, 'base64');
  nodeFs.writeFileSync(nodeFs.existsSync(OUT_DIR) ? `${OUT_DIR}\\${name}.png` : `${LOCAL_SHOTS_DIR}\\${name}.png`, buf);
  nodeFs.writeFileSync(`${LOCAL_SHOTS_DIR}\\${name}.png`, buf);
  console.log(`📸 Сохранён скриншот: ${name}.png`);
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

async function main() {
  console.log('=== Захват скриншотов верификации через CDP ===');

  edgeProc = spawn(edgePath, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${USER_DATA_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--headless=new',
    '--window-size=1600,1000'
  ]);

  let wsUrl = null;
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 500));
    try {
      wsUrl = await new Promise((res, rej) => {
        http.get(`http://127.0.0.1:${PORT}/json/list`, r => {
          let d = ''; r.on('data', c => d += c);
          r.on('end', () => {
            try {
              const list = JSON.parse(d);
              const p = list.find(t => t.type === 'page');
              res(p ? p.webSocketDebuggerUrl : null);
            } catch (e) { rej(e); }
          });
        }).on('error', rej);
      });
      if (wsUrl) break;
    } catch (e) {}
  }

  if (!wsUrl) throw new Error('Could not connect to Edge via CDP');

  ws = new WebSocket(wsUrl);
  await new Promise(r => ws.on('open', r));

  await send('Page.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:8080/' });
  await new Promise(r => setTimeout(r, 3000));

  // --- СЦЕНАРИЙ 1: Стены (L-shape до и после дублирования) ---
  console.log('\n--- 1. Стены: создание L-shape ---');
  await send('Runtime.evaluate', { expression: `window.createNewProject('empty')`, awaitPromise: true });
  await new Promise(r => setTimeout(r, 500));

  // Стена 1 (длина 3м, поворот 0°)
  await send('Runtime.evaluate', {
    expression: `(() => {
      window.place3DObject('wall', -1.5, 0);
      const w1 = window.wallsGroup.children[0];
      window.selectCustomObject(w1);
      window.onInspectorTransformInput('w', 3.0);
      window.onInspectorTransformInput('h', 3.0);
      window.onInspectorTransformInput('d', 0.2);
    })()`
  });
  await new Promise(r => setTimeout(r, 300));

  // Стена 2 (длина 3м, поворот 90°, L-shape)
  await send('Runtime.evaluate', {
    expression: `(() => {
      window.place3DObject('wall', 0, 1.5);
      const w2 = window.wallsGroup.children[window.wallsGroup.children.length - 1];
      window.selectCustomObject(w2);
      window.onInspectorTransformInput('w', 3.0);
      window.onInspectorTransformInput('h', 3.0);
      window.onInspectorTransformInput('d', 0.2);
      window.onInspectorTransformInput('rotY', 90);
    })()`
  });
  await new Promise(r => setTimeout(r, 400));

  await capture('shot_walls_1_l_shape_before_dup');

  // Дублирование Стены 2 (через кнопку и Ctrl+C/V)
  console.log('\n--- 2. Дублирование стен ---');
  await send('Runtime.evaluate', { expression: `window.duplicateSelectedObject()` });
  await new Promise(r => setTimeout(r, 300));
  await send('Runtime.evaluate', { expression: `window.duplicateSelectedObject()` });
  await new Promise(r => setTimeout(r, 400));

  await capture('shot_walls_2_after_dup_l_preserved');

  // --- СЦЕНАРИЙ 2: Гизмо на стене (до и после перетаскивания стрелок X и Z) ---
  console.log('\n--- 3. Гизмо на стене ---');
  // Выбираем стену 2 (угол 90°)
  await send('Runtime.evaluate', {
    expression: `(() => {
      const w = window.wallsGroup.children.find(c => c.userData && c.userData.wallId);
      if (w) window.selectCustomObject(w);
      window.transformControls.setSpace('world');
    })()`
  });
  await new Promise(r => setTimeout(r, 300));

  await capture('shot_gizmo_wall_x_before');

  // Тянем красную стрелку X
  let hX = await getGizmoHandleScreenPos('X');
  if (hX) {
    await mouseDrag(hX.x, hX.y, hX.x + 80, hX.y + 40, 12);
    await new Promise(r => setTimeout(r, 200));
  }
  await capture('shot_gizmo_wall_x_after');

  // Undo drag
  await send('Runtime.evaluate', { expression: `window.undo()` });
  await new Promise(r => setTimeout(r, 200));

  await capture('shot_gizmo_wall_z_before');

  // Тянем синюю стрелку Z
  let hZ = await getGizmoHandleScreenPos('Z');
  if (hZ) {
    await mouseDrag(hZ.x, hZ.y, hZ.x - 80, hZ.y + 40, 12);
    await new Promise(r => setTimeout(r, 200));
  }
  await capture('shot_gizmo_wall_z_after');

  // --- СЦЕНАРИЙ 3: Гизмо на мебели (до и после перетаскивания стрелок X и Z) ---
  console.log('\n--- 4. Гизмо на мебели ---');
  await send('Runtime.evaluate', {
    expression: `(() => {
      const item = window.store.addFurnitureFromCatalog('sofa_flexform');
      window.rebuildFurniture();
      const fMesh = window.furnitureGroup.children.find(c => c.userData && c.userData.id === item.id);
      window.selectFurnitureObject(fMesh, false);
      window.onInspectorTransformInput('rotY', 90);
      window.transformControls.setSpace('world');
    })()`
  });
  await new Promise(r => setTimeout(r, 400));

  await capture('shot_gizmo_furniture_x_before');

  hX = await getGizmoHandleScreenPos('X');
  if (hX) {
    await mouseDrag(hX.x, hX.y, hX.x + 80, hX.y + 40, 12);
    await new Promise(r => setTimeout(r, 200));
  }
  await capture('shot_gizmo_furniture_x_after');

  // Undo drag
  await send('Runtime.evaluate', { expression: `window.undo()` });
  await new Promise(r => setTimeout(r, 200));

  await capture('shot_gizmo_furniture_z_before');

  hZ = await getGizmoHandleScreenPos('Z');
  if (hZ) {
    await mouseDrag(hZ.x, hZ.y, hZ.x - 80, hZ.y + 40, 12);
    await new Promise(r => setTimeout(r, 200));
  }
  await capture('shot_gizmo_furniture_z_after');

  console.log('\n✅ Все скриншоты успешно захвачены!');
  cleanup();
  process.exit(0);
}

main().catch(err => {
  console.error('Ошибка захвата скриншотов:', err);
  cleanup();
  process.exit(1);
});
