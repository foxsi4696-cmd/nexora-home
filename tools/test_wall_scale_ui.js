/**
 * test_wall_scale_ui.js
 * БАГ C: Масштаб стены (R) должен обновлять длину/высоту/толщину в store и списке «Объекты»
 * Запуск: node tools/test_wall_scale_ui.js
 */
'use strict';
const { spawn } = require('child_process');
const { WebSocket } = require('ws');

const EDGE = (() => {
  const fs = require('fs');
  const p1 = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const p2 = 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
  return fs.existsSync(p1) ? p1 : p2;
})();

const tmpProfile = require('path').join(process.env.TEMP || 'C:\\Temp', 'edge_bugc_' + Date.now());
const CDP_PORT = 9232;

let passed = 0, failed = 0;
function ok(label, cond, extra) {
  if (cond) { console.log(`  ✅ PASS: ${label}`); passed++; }
  else { console.log(`  ❌ FAIL: ${label}${extra ? ' | ' + extra : ''}`); failed++; }
}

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
    try {
      const r = await fetch(url);
      const j = await r.json();
      if (j && j.length > 0) return j;
    } catch {}
    await sleep(300);
  }
  return null;
}

setTimeout(async () => {
  console.log('\n=== БАГ C: test_wall_scale_ui.js ===\n');

  const tabs = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json`);
  if (!tabs) { console.log('FATAL: Edge не запустился'); edge.kill(); process.exit(1); }
  const tab = tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0];

  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let msgId = 1;
  const callbacks = new Map();
  ws.on('message', data => {
    const msg = JSON.parse(data);
    if (msg.id && callbacks.has(msg.id)) { const cb = callbacks.get(msg.id); callbacks.delete(msg.id); cb(msg.result, msg.error); }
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
    if (r && r.exceptionDetails) {
      console.error('eval_ exception:', r.exceptionDetails);
    }
    return r && r.result ? r.result.value : undefined;
  }

  await new Promise(resolve => ws.once('open', resolve));
  await sleep(3500);

  // --- Шаг 1: Создаём стену (3×3×0.2 м) ---
  const wallId = await eval_(`
    (function() {
      if (!window.place3DObject) return null;
      return window.place3DObject('wall', 2.0, 2.0);
    })()
  `);
  ok('Стена создана', !!wallId, `wallId=${wallId}`);
  await sleep(400);

  // --- Шаг 2: Выбираем стену и читаем начальные размеры ---
  const initDims = await eval_(`
    (function() {
      const mesh = window.wallsGroup && window.wallsGroup.children.find(c => c.userData && (c.userData.objectId === '${wallId}' || c.userData.wallId === '${wallId}'));
      if (!mesh) return null;
      window.selectCustomObject(mesh);
      const st = window.store.getState();
      const obj = (st.objects || []).find(o => o.id === '${wallId}') || (st.walls || []).find(w => w.id === '${wallId}');
      return JSON.stringify({
        length: obj && (obj.length || obj.width),
        height: obj && obj.height,
        thickness: obj && (obj.thickness || obj.depth)
      });
    })()
  `);
  ok('Начальные размеры стены получены', !!initDims, initDims);
  const initDimsObj = initDims ? JSON.parse(initDims) : {};
  const initLen = initDimsObj.length || 3.0;

  // --- Шаг 3: Переключаемся в режим Scale (R) ---
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'r', code: 'KeyR', text: 'r' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'r', code: 'KeyR' });
  await sleep(300);

  // --- Шаг 4: Имитируем масштаб напрямую через JS (как будто гизмо перетащили) ---
  const SCALE_FACTOR = 2.0; // масштаб x2 по X (длина)
  const scaleResult = await eval_(`
    (function() {
      const mesh = window.attachedGizmoTarget;
      if (!mesh) return 'no-target';
      const prevScaleX = mesh.scale.x;
      mesh.scale.x = ${SCALE_FACTOR};
      mesh.updateMatrixWorld(true);
      // Вызываем syncObjectTransformToStore — он должен записать новую длину
      if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(mesh);
      // Вызываем onGizmoDragEnd-логику напрямую
      if (window.rebuild3DArchitecture) window.rebuild3DArchitecture();
      if (window.renderHierarchyPanel) window.renderHierarchyPanel();
      if (window.updateAllEstimateDisplays) window.updateAllEstimateDisplays();
      return 'scaled from ' + prevScaleX + ' to ${SCALE_FACTOR}';
    })()
  `);
  ok('Масштаб применён', scaleResult && scaleResult.includes('scaled'), scaleResult);
  await sleep(600);

  // --- Шаг 5: Читаем обновлённые размеры из store ---
  const afterDims = await eval_(`
    (function() {
      const st = window.store && window.store.getState();
      if (!st) return null;
      const obj = (st.objects || []).find(o => o.id === '${wallId}') || (st.walls || []).find(w => w.id === '${wallId}');
      if (!obj) return null;
      return JSON.stringify({
        length: obj.length || obj.width,
        height: obj.height,
        thickness: obj.thickness || obj.depth
      });
    })()
  `);
  ok('Размеры стены в store обновились', !!afterDims, afterDims);
  if (afterDims) {
    const ad = JSON.parse(afterDims);
    const expectedLen = Math.round(initLen * SCALE_FACTOR * 1000) / 1000;
    ok(`Длина стены в store обновилась (ожидаем ≈${expectedLen}м)`,
      ad.length !== null && Math.abs((ad.length || 0) - expectedLen) < 0.1,
      `got=${ad.length}`);
  }

  // --- Шаг 6: Проверяем, что список «Объекты» показывает новые размеры ---
  const hierarchyText = await eval_(`
    (function() {
      const panel = document.getElementById('hierarchy-tree-list') || document.getElementById('hierarchy-panel') || document.getElementById('objects-list');
      if (panel) return panel.innerText;
      return document.body.innerText.match(/\\d{3,5}\\s*×\\s*\\d{2,5}\\s*×\\s*\\d{2,5}\\s*мм/g) ? document.body.innerText : 'no-text';
    })()
  `);
  const expectedMm = Math.round(initLen * SCALE_FACTOR * 1000);
  ok(`Список «Объекты» содержит обновлённую длину (${expectedMm} мм)`,
    hierarchyText && (hierarchyText.includes(String(expectedMm)) || hierarchyText.includes(String(expectedMm - 1)) || hierarchyText.includes(String(expectedMm + 1))),
    `found: ${hierarchyText && hierarchyText.substring(0, 300)}`);

  ws.close();
  edge.kill();
  console.log(`\n=== Результат: ${passed} прошло, ${failed} упало ===`);
  process.exit(failed > 0 ? 1 : 0);
}, 2000);

edge.on('error', e => { console.error('Edge spawn error:', e.message); process.exit(1); });
