/**
 * capture_floor_screenshots.js
 * Снятие скриншотов по новому багу пола:
 * 1) shot_floor_gizmo_centered.png - гизмо в центре пола, инспектор 4000x4000x50 мм
 * 2) shot_floor_drag_blue_arrow.png - после перемещения синей стрелки (+1м по Z)
 * 3) shot_floor_scale_mode.png - режим масштаба (R), скейл симметрично от центра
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
const CDP_PORT = 9255;
const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_screen_floor_' + Date.now());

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
  console.log('--- Захват скриншотов по багу пола ---');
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

  // 1. Создаем пол в точке X: 3.0, Z: 3.0
  await eval_(`
    (function() {
      if (window.deselectFurnitureObject) window.deselectFurnitureObject(false);
      const floorId = window.place3DObject('floor', 3.0, 3.0);
      if (window.camera) {
        window.camera.position.set(3.0, 8.0, 9.5);
        window.camera.lookAt(3.0, 0.05, 3.0);
      }
    })()
  `);
  await sleep(600);
  await takeScreenshot('shot_floor_gizmo_centered.png');

  // 2. Перемещаем пол синей стрелкой на +1.5м по Z
  await eval_(`
    (function() {
      const target = window.attachedGizmoTarget;
      if (!target) return;
      target.position.z += 1.5;
      target.updateMatrixWorld(true);
      if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(target);
      if (window.selectionHelper) {
        window.selectionHelper.box.setFromObject(target);
      }
      if (window.updateInspectorTransformFields) window.updateInspectorTransformFields(target);
    })()
  `);
  await sleep(500);
  await takeScreenshot('shot_floor_drag_blue_arrow.png');

  // 3. Режим масштаба (R): переключаем гизмо в 'scale' и увеличиваем в 1.3 раза
  await eval_(`
    (function() {
      const tc = window.transformControls;
      if (tc) tc.setMode('scale');
      const target = window.attachedGizmoTarget;
      if (!target) return;
      target.scale.set(1.3, 1.0, 1.3);
      target.updateMatrixWorld(true);
      if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(target);
      if (window.selectionHelper) {
        window.selectionHelper.box.setFromObject(target);
      }
      if (window.updateInspectorTransformFields) window.updateInspectorTransformFields(target);
    })()
  `);
  await sleep(500);
  await takeScreenshot('shot_floor_scale_mode.png');

  console.log('--- Все скриншоты по полу успешно сохранены ---');
  ws.close();
  edge.kill();
  process.exit(0);
}, 2000);
