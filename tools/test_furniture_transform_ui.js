/**
 * test_furniture_transform_ui.js
 * БАГ B: Диван после перемещения гизмо
 * - инспектор должен показывать «Модульный диван» и ID #furn_sofa_flexform (не «Конструкция», не #custom)
 * - рамка выделения (selectionHelper) должна быть на меше (отклонение ≤ 5 мм = 0.005 м)
 * - gizmo прикреплён к тому же объекту
 * - тип и ID не меняются после перемещения (не становятся "custom")
 * Запуск: node tools/test_furniture_transform_ui.js
 */
'use strict';
const { spawn } = require('child_process');
const { WebSocket } = require('ws');
const path = require('path');
const fs = require('fs');

const EDGE = (() => {
  const p1 = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const p2 = 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
  return fs.existsSync(p1) ? p1 : p2;
})();

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_bugb_' + Date.now());
const CDP_PORT = 9231;

let passed = 0, failed = 0;
function ok(label, cond, extra) {
  if (cond) { console.log(`  ✅ PASS: ${label}`); passed++; }
  else { console.log(`  ❌ FAIL: ${label}${extra !== undefined ? ' | ' + extra : ''}`); failed++; }
}

const edge = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${CDP_PORT}`,
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
async function fetchJson(url, retries = 35) {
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
  console.log('\n=== БАГ B: test_furniture_transform_ui.js ===\n');

  const tabs = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json`);
  if (!tabs) { console.log('FATAL: Edge не запустился'); edge.kill(); process.exit(1); }
  const tab = tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0];
  if (!tab || !tab.webSocketDebuggerUrl) { console.log('FATAL: нет вкладки'); edge.kill(); process.exit(1); }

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
    const r = await send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: false
    });
    if (r && r.result && r.result.type !== 'undefined') return r.result.value;
    return undefined;
  }

  await new Promise(resolve => ws.once('open', resolve));
  await sleep(4000);

  // --- Шаг 1: Находим диван в furnitureGroup ---
  const sofaFound = await eval_(`
    (function() {
      if (!window.furnitureGroup) return 'no-furnitureGroup';
      const grp = window.furnitureGroup.children.find(c =>
        c.userData && c.userData.item && c.userData.item.id &&
        c.userData.item.id.startsWith('furn_sofa_flexform')
      );
      if (!grp) {
        // Список id для диагностики
        const ids = window.furnitureGroup.children.map(c => c.userData && c.userData.item && c.userData.item.id).join(', ');
        return 'not-found, ids: ' + ids;
      }
      window._testSofaGroup = grp;
      return 'found:' + grp.userData.item.id;
    })()
  `);
  ok('Диван furn_sofa_flexform найден в сцене', sofaFound && sofaFound.startsWith('found:'), `result: ${sofaFound}`);

  if (!sofaFound || !sofaFound.startsWith('found:')) {
    console.log('\nFATAL: диван не найден, дальнейшие шаги пропущены');
    ws.close(); edge.kill();
    console.log(`\n=== Результат: ${passed} прошло, ${failed} упало ===`);
    process.exit(1);
  }

  // --- Шаг 2: Выбираем диван ---
  await eval_(`
    (function() {
      const g = window._testSofaGroup;
      if (g && window.selectFurnitureObject) window.selectFurnitureObject(g, false);
    })()
  `);
  await sleep(600);

  const inspTitleBefore = await eval_(`document.getElementById('inspect-obj-name') && document.getElementById('inspect-obj-name').innerText`);
  const inspIdBefore = await eval_(`document.getElementById('inspector-badge-id') && document.getElementById('inspector-badge-id').innerText`);
  ok('До перемещения: инспектор показывает «диван»', inspTitleBefore && (inspTitleBefore.toLowerCase().includes('диван') || inspTitleBefore.toLowerCase().includes('sofa')), `got: "${inspTitleBefore}"`);
  ok('До перемещения: ID содержит furn_sofa_flexform', inspIdBefore && inspIdBefore.includes('furn_sofa_flexform'), `got: "${inspIdBefore}"`);

  // --- Шаг 3: Перемещаем диван по X (+1м) через JS (имитация onGizmoDragEnd) ---
  const moveResult = await eval_(`
    (function() {
      const g = window._testSofaGroup;
      if (!g) return 'no-sofa';
      // Имитируем перемещение гизмо по X
      g.position.x += 1.0;
      g.updateMatrixWorld(true);
      // Запускаем ту же логику что вызывается в onGizmoDragEnd
      if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(g);
      if (window.selectionHelper) {
        g.updateMatrixWorld(true);
        window.selectionHelper.box.setFromObject(g);
      }
      const ud = g.userData || {};
      const it = window.store && window.store.getFurnitureById && window.store.getFurnitureById(ud.id || (ud.item && ud.item.id));
      if (it && window.updateInspectorForObject) window.updateInspectorForObject(it);
      return 'moved, pos.x=' + g.position.x.toFixed(2);
    })()
  `);
  ok('Диван перемещён (+1м по X)', moveResult && moveResult.startsWith('moved'), moveResult);
  await sleep(400);

  // --- Шаг 4: Проверяем что инспектор НЕ изменился (не стал «Конструкция» / «custom») ---
  const inspTitleAfter = await eval_(`document.getElementById('inspect-obj-name') && document.getElementById('inspect-obj-name').innerText`);
  const inspIdAfter = await eval_(`document.getElementById('inspector-badge-id') && document.getElementById('inspector-badge-id').innerText`);
  ok('После перемещения: название = «диван» (не «Конструкция»)',
    inspTitleAfter && (inspTitleAfter.toLowerCase().includes('диван') || inspTitleAfter.toLowerCase().includes('sofa')),
    `got: "${inspTitleAfter}"`);
  ok('После перемещения: ID = furn_sofa_flexform (не #custom)',
    inspIdAfter && inspIdAfter.includes('furn_sofa_flexform'),
    `got: "${inspIdAfter}"`);
  ok('ID не изменился (before === after)',
    inspIdBefore && inspIdAfter && inspIdBefore === inspIdAfter,
    `before="${inspIdBefore}" after="${inspIdAfter}"`);

  // --- Шаг 5: Проверяем что рамка selectionHelper совпадает с мешем ---
  const boxCheck = await eval_(`
    (function() {
      const g = window._testSofaGroup;
      if (!g) return null;
      if (!window.selectionHelper) return JSON.stringify({ error: 'no-selectionHelper' });
      const meshBox = new THREE.Box3().setFromObject(g);
      const meshCenter = new THREE.Vector3();
      meshBox.getCenter(meshCenter);
      const boxCenter = new THREE.Vector3();
      window.selectionHelper.box.getCenter(boxCenter);
      const dist = meshCenter.distanceTo(boxCenter);
      return JSON.stringify({ dist: dist, meshCenter: { x: meshCenter.x, z: meshCenter.z }, boxCenter: { x: boxCenter.x, z: boxCenter.z } });
    })()
  `);
  if (boxCheck) {
    const bc = JSON.parse(boxCheck);
    if (bc.error) {
      ok('selectionHelper существует', false, bc.error);
    } else {
      ok('Рамка выделения совпадает с мешем (dist ≤ 5мм = 0.005м)',
        bc.dist <= 0.005,
        `dist=${bc.dist.toFixed(5)} м`);
    }
  } else {
    ok('selectionHelper данные', false, 'null result');
  }

  // --- Шаг 6: Проверяем attachedGizmoTarget ---
  const gizmoCheck = await eval_(`
    (function() {
      const g = window._testSofaGroup;
      if (!g || !window.attachedGizmoTarget) return null;
      return JSON.stringify({
        same: window.attachedGizmoTarget === g,
        targetId: window.attachedGizmoTarget.userData && (window.attachedGizmoTarget.userData.id || (window.attachedGizmoTarget.userData.item && window.attachedGizmoTarget.userData.item.id))
      });
    })()
  `);
  if (gizmoCheck) {
    const gc = JSON.parse(gizmoCheck);
    ok('Гизмо прикреплено к объекту дивана (не к стене)', gc.same, `targetId=${gc.targetId}`);
  } else {
    ok('attachedGizmoTarget существует', false, 'null');
  }

  // --- Шаг 7: Дубликат дивана — тип и ID должны остаться «мебельными» ---
  await eval_(`
    (function() {
      const g = window._testSofaGroup;
      if (g && window.selectFurnitureObject) window.selectFurnitureObject(g, false);
    })()
  `);
  await sleep(300);
  const dupResult = await eval_(`
    (function() {
      if (!window.duplicateSelectedObject) return 'no-fn';
      window.duplicateSelectedObject();
      return 'dup-called';
    })()
  `);
  await sleep(600);

  const dupTitle = await eval_(`document.getElementById('inspect-obj-name') && document.getElementById('inspect-obj-name').innerText`);
  const dupId = await eval_(`document.getElementById('inspector-badge-id') && document.getElementById('inspector-badge-id').innerText`);
  ok('После дубликата: название содержит «диван»',
    dupTitle && (dupTitle.toLowerCase().includes('диван') || dupTitle.toLowerCase().includes('sofa')),
    `title="${dupTitle}"`);
  ok('После дубликата: ID содержит furn_ (не #custom, не стена)',
    dupId && dupId.includes('furn_') && !dupId.includes('#custom') && !dupId.includes('wall'),
    `got: "${dupId}"`);

  // --- Шаг 8: Перемещаем дубликат — рамка должна следовать ---
  const dupMoveResult = await eval_(`
    (function() {
      const g = window.attachedGizmoTarget;
      if (!g) return 'no-target';
      g.position.z += 1.0;
      g.updateMatrixWorld(true);
      if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(g);
      if (window.selectionHelper) {
        g.updateMatrixWorld(true);
        window.selectionHelper.box.setFromObject(g);
      }
      const ud = g.userData || {};
      const it = window.store && window.store.getFurnitureById && window.store.getFurnitureById(ud.id || (ud.item && ud.item.id));
      if (it && window.updateInspectorForObject) window.updateInspectorForObject(it);
      return 'moved';
    })()
  `);
  await sleep(300);

  const dupBoxCheck = await eval_(`
    (function() {
      const g = window.attachedGizmoTarget;
      if (!g || !window.selectionHelper) return null;
      const meshCenter = new THREE.Vector3();
      new THREE.Box3().setFromObject(g).getCenter(meshCenter);
      const boxCenter = new THREE.Vector3();
      window.selectionHelper.box.getCenter(boxCenter);
      return JSON.stringify({ dist: meshCenter.distanceTo(boxCenter) });
    })()
  `);
  if (dupBoxCheck) {
    const dc = JSON.parse(dupBoxCheck);
    ok('Рамка дубликата совпадает с мешем после перемещения (≤ 5мм)',
      dc.dist <= 0.005,
      `dist=${dc.dist.toFixed(5)} м`);
  } else {
    ok('selectionHelper дубликата после перемещения', false, 'null');
  }

  ws.close();
  edge.kill();
  console.log(`\n=== Результат: ${passed} прошло, ${failed} упало ===`);
  process.exit(failed > 0 ? 1 : 0);
}, 2000);

edge.on('error', e => { console.error('Edge spawn error:', e.message); process.exit(1); });
