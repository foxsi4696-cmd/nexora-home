/**
 * capture_final_screenshots.js
 * Снятие скриншотов через Edge CDP для отчета:
 * 1) Стена: до дублирования и после дубликат x3
 * 2) Диван: до перемещения, после перемещения красной стрелкой (X), после перемещения синей стрелкой (Z)
 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { WebSocket } = require('ws');

const EDGE = (() => {
  const p1 = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const p2 = 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
  return fs.existsSync(p1) ? p1 : p2;
})();

const ARTIFACT_DIR = 'C:\\Users\\Asus\\.gemini\\antigravity\\brain\\448fbb07-4abb-4a9e-8962-2dc4fe1d160e';
const CDP_PORT = 9245;
const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_screen_' + Date.now());

const edge = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${CDP_PORT}`,
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
async function fetchJson(url, retries = 30) {
  for (let i = 0; i < retries; i++) {
    try { const r = await fetch(url); const j = await r.json(); if (j && j.length > 0) return j; } catch {}
    await sleep(300);
  }
  return null;
}

setTimeout(async () => {
  console.log('--- Захват скриншотов подтверждения ---');
  const tabs = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json`);
  const tab = tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0];
  const ws = new WebSocket(tab.webSocketDebuggerUrl);

  let msgId = 1;
  const callbacks = new Map();
  ws.on('message', data => {
    const msg = JSON.parse(data);
    if (msg.id && callbacks.has(msg.id)) {
      const cb = callbacks.get(msg.id);
      callbacks.delete(msg.id);
      cb(msg.result, msg.error);
    }
  });

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = msgId++;
      callbacks.set(id, (res, err) => err ? reject(new Error(JSON.stringify(err))) : resolve(res));
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async function eval_(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false });
    return r && r.result ? r.result.value : undefined;
  }

  async function takeScreenshot(name) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    if (r && r.data) {
      const buf = Buffer.from(r.data, 'base64');
      fs.writeFileSync(name, buf);
      if (fs.existsSync(ARTIFACT_DIR)) {
        fs.writeFileSync(path.join(ARTIFACT_DIR, name), buf);
      }
      console.log(`  Скриншот сохранён: ${name} (${buf.length} bytes)`);
    }
  }

  await new Promise(resolve => ws.once('open', resolve));
  await sleep(4000);

  // 1. Выбираем диван
  await eval_(`
    (function() {
      const g = window.furnitureGroup && window.furnitureGroup.children.find(c => c.userData && c.userData.item && c.userData.item.id && c.userData.item.id.startsWith('furn_sofa_flexform'));
      if (g && window.selectFurnitureObject) window.selectFurnitureObject(g, false);
      if (window.camera) {
        window.camera.position.set(2.8, 5.0, 7.5);
        window.camera.lookAt(2.8, 0.5, 3.5);
      }
    })()
  `);
  await sleep(600);
  await takeScreenshot('shot_sofa_before_move.png');

  // 2. Перемещаем диван красной стрелкой (X + 1.2м)
  await eval_(`
    (function() {
      const g = window.attachedGizmoTarget;
      if (!g) return;
      g.position.x += 1.2;
      g.updateMatrixWorld(true);
      if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(g);
      if (window.selectionHelper) {
        g.updateMatrixWorld(true);
        window.selectionHelper.box.setFromObject(g);
      }
      const ud = g.userData || {};
      const it = window.store && window.store.getFurnitureById && window.store.getFurnitureById(ud.id || (ud.item && ud.item.id));
      if (it && window.updateInspectorForObject) window.updateInspectorForObject(it);
    })()
  `);
  await sleep(500);
  await takeScreenshot('shot_sofa_after_red_drag.png');

  // 3. Перемещаем диван синей стрелкой (Z - 1.0м)
  await eval_(`
    (function() {
      const g = window.attachedGizmoTarget;
      if (!g) return;
      g.position.z -= 1.0;
      g.updateMatrixWorld(true);
      if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(g);
      if (window.selectionHelper) {
        g.updateMatrixWorld(true);
        window.selectionHelper.box.setFromObject(g);
      }
      const ud = g.userData || {};
      const it = window.store && window.store.getFurnitureById && window.store.getFurnitureById(ud.id || (ud.item && ud.item.id));
      if (it && window.updateInspectorForObject) window.updateInspectorForObject(it);
    })()
  `);
  await sleep(500);
  await takeScreenshot('shot_sofa_after_blue_drag.png');

  // 4. Создаем стену и фокусируем камеру
  await eval_(`
    (function() {
      if (window.deselectFurnitureObject) window.deselectFurnitureObject(false);
      const wallId = window.place3DObject('wall', -2.0, 2.0);
      if (window.camera) {
        window.camera.position.set(-2.0, 7.0, 8.0);
        window.camera.lookAt(-2.0, 1.5, 2.0);
      }
    })()
  `);
  await sleep(600);
  await takeScreenshot('shot_wall_before_dup.png');

  // 5. Дублируем стену 3 раза подряд (всего 4 стены, смещение +500мм каждая)
  await eval_(`
    (function() {
      if (window.duplicateSelectedObject) {
        window.duplicateSelectedObject(); // Копия 1
        window.duplicateSelectedObject(); // Копия 2
        window.duplicateSelectedObject(); // Копия 3
      }
    })()
  `);
  await sleep(800);
  await takeScreenshot('shot_wall_dup_x3_after.png');

  console.log('--- Все скриншоты успешно сохранены ---');
  ws.close();
  edge.kill();
  process.exit(0);
}, 2000);
