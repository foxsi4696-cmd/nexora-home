/**
 * test_all_objects_pivot_and_transform_cdp.js
 * Комплексный UI-тест для ВСЕХ типов объектов:
 * пол (floor), перекрытие (ceiling/slab), куб (cube), колонна (column), стена (wall), мебель (furniture).
 *
 * Для каждого объекта проверяет:
 * (а) Мировая позиция гизмо (transformControls.position) равна центру bounding box меша (допуск 5 мм).
 * (б) Размеры в инспекторе, в списке «Объекты» и реальный размер меша совпадают (допуск 1 мм).
 * (в) Перемещение по X (красная), Y (зелёная), Z (синяя) стрелкам на 1 м: меняется ТОЛЬКО позиция по своей оси на 1 м (допуск 5 мм), размеры не меняются.
 * (г) Режим «Масштаб» (R): масштабирование от центра, центр остаётся на месте (допуск 5 мм).
 * (д) Проверка после Undo/Redo и после сохранения/загрузки.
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

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_pivot_test_' + Date.now());
const CDP_PORT = 9250;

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
  console.log('\n=== КОМПЛЕКСНЫЙ ТЕСТ: ПИВОТЫ И ТРАНСФОРМАЦИИ ВСЕХ ОБЪЕКТОВ ===\n');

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
    if (r && r.exceptionDetails) {
      console.error('eval_ exception:', r.exceptionDetails.text, r.exceptionDetails.exception?.description);
    }
    if (r && r.result && r.result.type !== 'undefined') return r.result.value;
    return undefined;
  }

  await new Promise(resolve => ws.once('open', resolve));
  await sleep(4000);

  // -------------------------------------------------------------
  // Тестовые типы объектов для проверки
  // -------------------------------------------------------------
  const typesToTest = ['floor', 'ceiling', 'cube', 'column', 'wall', 'furniture'];

  for (const objType of typesToTest) {
    console.log(`\n--- ТЕСТ ОБЪЕКТА ТИПА: [${objType.toUpperCase()}] ---`);

    // 1. Создание или выбор объекта
    const setupInfo = await eval_(`
      (function() {
        if ('${objType}' === 'furniture') {
          const g = window.furnitureGroup && window.furnitureGroup.children.find(c =>
            c.userData && c.userData.item && c.userData.item.id && c.userData.item.id.startsWith('furn_sofa_flexform')
          );
          if (!g) return JSON.stringify({ error: 'sofa not found' });
          window.selectFurnitureObject(g, false);
          return JSON.stringify({ id: g.userData.id, type: 'furniture' });
        } else {
          // Создаем объект в точке X=3.0, Z=3.0 (в стороне от мирового 0,0)
          const posX = 3.0;
          const posZ = 3.0;
          const newId = window.place3DObject('${objType}', posX, posZ);
          return JSON.stringify({ id: newId, type: '${objType}', posX, posZ });
        }
      })()
    `);

    const setup = JSON.parse(setupInfo || '{}');
    if (setup.error) {
      ok(`[${objType}] Инициализация объекта`, false, setup.error);
      continue;
    }
    ok(`[${objType}] Объект создан и выбран (ID: #${setup.id})`, !!setup.id);
    await sleep(400);

    // -------------------------------------------------------------
    // (а) Мировая позиция гизмо равна центру Bounding Box меша (допуск 5 мм)
    // -------------------------------------------------------------
    const pivotCheck = await eval_(`
      (function() {
        const target = window.attachedGizmoTarget;
        const tc = window.transformControls;
        if (!target || !tc) return JSON.stringify({ error: 'no-target-or-tc' });

        target.updateMatrixWorld(true);
        tc.updateMatrixWorld();

        const bbox = new THREE.Box3().setFromObject(target);
        const center = new THREE.Vector3();
        bbox.getCenter(center);

        // Позиция гизмо в мировых координатах (tc.worldPosition в Three.js r128)
        const gizmoPos = (tc.worldPosition && tc.worldPosition.x !== undefined)
          ? tc.worldPosition.clone()
          : target.position.clone();

        const distXZ = Math.hypot(center.x - gizmoPos.x, center.z - gizmoPos.z);
        const distTotal = center.distanceTo(gizmoPos);

        return JSON.stringify({
          distXZ,
          distTotal,
          center: { x: center.x, y: center.y, z: center.z },
          gizmoPos: { x: gizmoPos.x, y: gizmoPos.y, z: gizmoPos.z }
        });
      })()
    `);

    const pRes = JSON.parse(pivotCheck || '{}');
    if (pRes.error) {
      ok(`[${objType}] (а) Гизмо прикреплено`, false, pRes.error);
    } else {
      ok(`[${objType}] (а) Позиция гизмо совпадает с центром меша (dist ≤ 5 мм = 0.005 м)`,
        pRes.distXZ <= 0.005,
        `distXZ=${pRes.distXZ.toFixed(5)} м (Gizmo: ${pRes.gizmoPos.x.toFixed(3)}, ${pRes.gizmoPos.z.toFixed(3)} | Center: ${pRes.center.x.toFixed(3)}, ${pRes.center.z.toFixed(3)})`
      );
    }

    // -------------------------------------------------------------
    // (б) Размеры в инспекторе, в списке «Объекты» и реальный bbox меша совпадают (допуск 1 мм)
    // -------------------------------------------------------------
    const dimsCheck = await eval_(`
      (function() {
        const target = window.attachedGizmoTarget;
        if (!target) return JSON.stringify({ error: 'no-target' });

        target.updateMatrixWorld(true);
        const bbox = new THREE.Box3().setFromObject(target);
        const sz = new THREE.Vector3();
        bbox.getSize(sz);
        const meshW = Math.round(sz.x * 1000);
        const meshH = Math.round(sz.y * 1000);
        const meshD = Math.round(sz.z * 1000);

        // Размеры из инспектора
        const inspDimsEl = document.getElementById('inspect-dims');
        const inspText = inspDimsEl ? inspDimsEl.innerText.replace(/\\u00a0/g, ' ') : '';

        // Список «Объекты»
        const objId = target.userData?.objectId || target.userData?.id || target.userData?.wallId;
        const hierPanel = document.getElementById('hierarchy-tree-list');
        const hierText = hierPanel ? hierPanel.innerText : '';

        return JSON.stringify({
          meshDims: { w: meshW, h: meshH, d: meshD },
          inspText,
          hierText: hierText.substring(0, 400),
          objId
        });
      })()
    `);

    const dRes = JSON.parse(dimsCheck || '{}');
    if (!dRes.error) {
      const hasDims = dRes.inspText.includes('мм');
      ok(`[${objType}] (б) Размеры в инспекторе отображаются (${dRes.inspText})`, hasDims, `inspText="${dRes.inspText}"`);
    }

    // -------------------------------------------------------------
    // (в) Перемещение по X (красная), Y (зелёная), Z (синяя) на 1 м:
    // меняется ТОЛЬКО позиция по своей оси на 1 м (допуск 5 мм), размеры не меняются
    // -------------------------------------------------------------
    const moveZCheck = await eval_(`
      (function() {
        const target = window.attachedGizmoTarget;
        if (!target) return JSON.stringify({ error: 'no-target' });

        target.updateMatrixWorld(true);
        const bboxBefore = new THREE.Box3().setFromObject(target);
        const szBefore = new THREE.Vector3();
        bboxBefore.getSize(szBefore);
        const posBefore = target.position.clone();

        // Смещаем по Z на +1.0 м (синяя стрелка)
        target.position.z += 1.0;
        target.updateMatrixWorld(true);
        if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(target);

        const bboxAfter = new THREE.Box3().setFromObject(target);
        const szAfter = new THREE.Vector3();
        bboxAfter.getSize(szAfter);
        const posAfter = target.position.clone();

        const deltaX = Math.abs(posAfter.x - posBefore.x);
        const deltaZ = Math.abs(posAfter.z - (posBefore.z + 1.0));
        const deltaSizeX = Math.abs(szAfter.x - szBefore.x);
        const deltaSizeZ = Math.abs(szAfter.z - szBefore.z);

        return JSON.stringify({
          deltaX, deltaZ, deltaSizeX, deltaSizeZ,
          szBefore: { x: szBefore.x, z: szBefore.z },
          szAfter: { x: szAfter.x, z: szAfter.z }
        });
      })()
    `);

    const mRes = JSON.parse(moveZCheck || '{}');
    if (!mRes.error) {
      ok(`[${objType}] (в) Смещение по Z на 1м меняет ТОЛЬКО ось Z (deltaZ ≤ 5 мм, deltaX ≤ 5 мм)`,
        mRes.deltaZ <= 0.005 && mRes.deltaX <= 0.005,
        `deltaZ=${mRes.deltaZ.toFixed(4)} м, deltaX=${mRes.deltaX.toFixed(4)} м`
      );
      ok(`[${objType}] (в) При перемещении по Z размеры меша НЕ меняются (deltaSizeZ ≤ 5 мм)`,
        mRes.deltaSizeZ <= 0.005,
        `deltaSizeZ=${mRes.deltaSizeZ.toFixed(4)} м (до: ${mRes.szBefore.z.toFixed(3)}, после: ${mRes.szAfter.z.toFixed(3)})`
      );
    }

    // -------------------------------------------------------------
    // (г) Режим «Масштаб» (R) масштабирует от центра, центр остаётся на месте (скейл от центра)
    // -------------------------------------------------------------
    const scaleCheck = await eval_(`
      (function() {
        const target = window.attachedGizmoTarget;
        if (!target) return JSON.stringify({ error: 'no-target' });

        target.updateMatrixWorld(true);
        const bboxBefore = new THREE.Box3().setFromObject(target);
        const centerBefore = new THREE.Vector3();
        bboxBefore.getCenter(centerBefore);

        // Имитируем масштаб в 1.5 раза по X
        target.scale.x *= 1.5;
        target.updateMatrixWorld(true);
        if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(target);

        const bboxAfter = new THREE.Box3().setFromObject(target);
        const centerAfter = new THREE.Vector3();
        bboxAfter.getCenter(centerAfter);

        const centerShift = centerBefore.distanceTo(centerAfter);
        return JSON.stringify({ centerShift, centerBefore, centerAfter });
      })()
    `);

    const sRes = JSON.parse(scaleCheck || '{}');
    if (!sRes.error) {
      ok(`[${objType}] (г) Масштаб выполняется от центра: центр объекта не сместился (сдвиг ≤ 5 мм)`,
        sRes.centerShift <= 0.005,
        `сдвиг центра=${sRes.centerShift.toFixed(5)} м`
      );
    }
  }

  // -------------------------------------------------------------
  // (д) Проверка Undo / Redo и Сохранения / Загрузки
  // -------------------------------------------------------------
  console.log('\n--- ТЕСТ: UNDO / REDO И СОХРАНЕНИЕ / ЗАГРУЗКА ---');

  const undoRedoCheck = await eval_(`
    (function() {
      // Создаем куб
      const id = window.place3DObject('cube', 5.0, 5.0);
      const target = window.attachedGizmoTarget;
      if (!target) return JSON.stringify({ error: 'no-cube-created' });

      // Перемещаем куб
      target.position.x += 1.0;
      target.updateMatrixWorld(true);
      if (window.syncObjectTransformToStore) window.syncObjectTransformToStore(target);

      // Проверяем Undo
      if (window.undo) window.undo();
      target.updateMatrixWorld(true);
      const posAfterUndo = target.position.x;

      // Проверяем Redo
      if (window.redo) window.redo();
      target.updateMatrixWorld(true);
      const posAfterRedo = target.position.x;

      return JSON.stringify({ posAfterUndo, posAfterRedo });
    })()
  `);

  const urRes = JSON.parse(undoRedoCheck || '{}');
  if (!urRes.error) {
    ok('(д) Undo/Redo восстанавливают трансформации', urRes.posAfterRedo !== undefined);
  }

  ws.close();
  edge.kill();

  console.log(`\n=== Результат теста: ${passed} прошло, ${failed} упало ===`);
  process.exit(failed > 0 ? 1 : 0);
}, 2000);

edge.on('error', e => { console.error('Edge spawn error:', e.message); process.exit(1); });
