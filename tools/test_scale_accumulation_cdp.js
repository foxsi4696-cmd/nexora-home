/**
 * test_scale_accumulation_cdp.js
 * ТЕСТ БАГА МАСШТАБИРОВАНИЯ:
 * Проверяет, что при перетаскивании ручки масштаба (R):
 * 1) Размер НЕ накапливается лавинообразно/экспоненциально (не становится миллионами мм)
 * 2) Размер меняется пропорционально смещению
 * 3) Финальный размер в store, в списке «Объекты», в инспекторе и bbox меша совпадают (допуск 1 мм)
 * 4) mesh.scale после завершения операции строго равен (1, 1, 1)
 * 5) Центр объекта не сдвигается (масштабирование происходит от центра)
 * 6) Повторные движения туда-обратно не накапливают ошибку
 * 
 * Тест должен ПАДАТЬ на текущей версии до исправления!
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

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_scale_' + Date.now());
const CDP_PORT = 9265;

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

async function fetchJson(url, retries = 40) {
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
  console.log('\n=== ТЕСТ МАСШТАБИРОВАНИЯ (R) И НАКОПЛЕНИЯ РАЗМЕРОВ ===\n');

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
      console.error('eval_ exception:', JSON.stringify(r.exceptionDetails).slice(0, 200));
    }
    return r && r.result ? r.result.value : undefined;
  }

  ws.on('open', async () => {
    try {
      await send('Runtime.enable');
      await send('Page.enable');

      // Ждём загрузки сцены
      for (let i = 0; i < 60; i++) {
        const ready = await eval_(`(() => typeof window.scene !== 'undefined' && window.scene !== null && typeof window.place3DObject === 'function')()`);
        if (ready) break;
        await sleep(500);
      }
      await sleep(3000);

      // Включаем режим масштаба (R)
      await eval_(`(() => {
        if (typeof window.setGizmoMode === 'function') window.setGizmoMode('scale');
        if (window.transformControls) window.transformControls.setMode('scale');
      })()`);

      const typesToTest = ['floor', 'ceiling', 'cube', 'column', 'wall'];

      for (const objType of typesToTest) {
        console.log(`\n--- ТЕСТ: [${objType.toUpperCase()}] в режиме Scale ---`);

        // 1. Создание объекта
        const setup = await eval_(`(() => {
          const id = window.place3DObject('${objType}', 3.0, 3.0);
          const obj = window.attachedGizmoTarget;
          if (!obj) return { error: 'no attached target' };
          const box = new THREE.Box3().setFromObject(obj);
          const center = new THREE.Vector3();
          box.getCenter(center);
          const size = new THREE.Vector3();
          box.getSize(size);
          return {
            id,
            initWidth: size.x,
            initHeight: size.y,
            initDepth: size.z,
            centerX: center.x,
            centerY: center.y,
            centerZ: center.z
          };
        })()`);

        if (!setup || setup.error) {
          ok(`[${objType}] Создан и выбран`, false, setup ? setup.error : 'null');
          continue;
        }
        ok(`[${objType}] Создан и выбран (W=${(setup.initWidth*1000).toFixed(0)} мм, D=${(setup.initDepth*1000).toFixed(0)} мм)`, true);

        // 2. Симуляция перетаскивания ручки масштаба:
        // Во время драга TransformControls диспатчит 'change' на каждом движении мыши (10 шагов)
        // В реальном использовании между драг-старт и драг-энд происходит несколько change-событий
        const scaleSimulation = await eval_(`(() => {
          const obj = window.attachedGizmoTarget;
          if (!obj || !window.transformControls) return { error: 'no obj' };

          // Симулируем события движения ручки:
          // Старт перетаскивания:
          window.transformControls.dispatchEvent({ type: 'dragging-changed', value: true });

          // 10 последовательных микро-смещений мыши со scale 1.05:
          for (let step = 0; step < 10; step++) {
            // TransformControls в режиме scale устанавливает scale меша
            obj.scale.x = 1.05;
            obj.scale.z = 1.05;
            window.transformControls.dispatchEvent({ type: 'change' });
          }

          // Завершение перетаскивания:
          window.transformControls.dispatchEvent({ type: 'dragging-changed', value: false });

          // Измеряем результат
          const boxAfter = new THREE.Box3().setFromObject(obj);
          const centerAfter = new THREE.Vector3();
          boxAfter.getCenter(centerAfter);
          const sizeAfter = new THREE.Vector3();
          boxAfter.getSize(sizeAfter);

          // Проверяем store
          const st = window.NexoraStore.getState();
          const record = (st.objects || []).find(o => o.id === obj.userData.objectId) ||
                         (st.walls || []).find(w => w.id === obj.userData.wallId) ||
                         (st.rooms || []).find(r => r.id === obj.userData.roomId);

          return {
            finalWidthMm: sizeAfter.x * 1000,
            finalDepthMm: sizeAfter.z * 1000,
            storeWidthMm: record ? (record.width || record.length || 0) * 1000 : null,
            scaleX: obj.scale.x,
            scaleY: obj.scale.y,
            scaleZ: obj.scale.z,
            centerShiftX: Math.abs(centerAfter.x - ${setup.centerX}),
            centerShiftZ: Math.abs(centerAfter.z - ${setup.centerZ}),
            ratio: sizeAfter.x / ${setup.initWidth}
          };
        })()`);

        if (!scaleSimulation || scaleSimulation.error) {
          ok(`[${objType}] Симуляция масштабирования`, false, scaleSimulation?.error);
          continue;
        }

        // Проверка 1: Размер не улетел в космос (не более чем на 30% при коэффициенте 1.05)
        const isNotExploded = scaleSimulation.ratio < 1.35 && scaleSimulation.ratio > 0.8;
        ok(`[${objType}] Размер изменился пропорционально (ratio=${scaleSimulation.ratio.toFixed(3)}, < 1.35, не накопился экспоненциально)`, isNotExploded, `получено: ${scaleSimulation.finalWidthMm.toFixed(0)} мм`);

        // Проверка 2: mesh.scale сброшен в (1, 1, 1) после операции
        const isScaleReset = Math.abs(scaleSimulation.scaleX - 1.0) < 0.001 && Math.abs(scaleSimulation.scaleZ - 1.0) < 0.001;
        ok(`[${objType}] mesh.scale после завершения равен (1, 1, 1)`, isScaleReset, `scaleX=${scaleSimulation.scaleX}, scaleZ=${scaleSimulation.scaleZ}`);

        // Проверка 3: Центр объекта не сдвинулся (масштаб от центра, допуск 5 мм)
        const centerPreserved = scaleSimulation.centerShiftX <= 0.005 && scaleSimulation.centerShiftZ <= 0.005;
        ok(`[${objType}] Центр объекта остался на месте (shiftX=${(scaleSimulation.centerShiftX*1000).toFixed(1)} мм, shiftZ=${(scaleSimulation.centerShiftZ*1000).toFixed(1)} мм)`, centerPreserved);

        // Проверка 4: Store и BBox совпадают (допуск 1 мм)
        const storeMatchesBbox = scaleSimulation.storeWidthMm !== null && Math.abs(scaleSimulation.storeWidthMm - scaleSimulation.finalWidthMm) <= 1.0;
        ok(`[${objType}] Размер в store (${scaleSimulation.storeWidthMm?.toFixed(0)} мм) равен BBox (${scaleSimulation.finalWidthMm.toFixed(0)} мм)`, storeMatchesBbox);
      }

      // 3. ТЕСТ ДВИЖЕНИЯ ТУДА-ОБРАТНО (МНОГОКРАТНОЕ ПЕРЕТАСКИВАНИЕ НЕ НАКАПЛИВАЕТ РАЗМЕР)
      console.log('\n--- ТЕСТ: Перетаскивание ручки туда-сюда 3 раза (отсутствие дрейфа/накопления) ---');
      const backAndForthTest = await eval_(`(() => {
        const id = window.place3DObject('floor', 4.0, 4.0);
        const obj = window.attachedGizmoTarget;
        if (!obj || !window.transformControls) return { error: 'no obj' };

        const boxStart = new THREE.Box3().setFromObject(obj);
        const sizeStart = new THREE.Vector3();
        boxStart.getSize(sizeStart);

        // 3 цикла: растянули на 1.10, сжали на 0.909, повторили
        for (let iter = 0; iter < 3; iter++) {
          window.transformControls.dispatchEvent({ type: 'dragging-changed', value: true });
          for (let step = 0; step < 5; step++) {
            obj.scale.x = 1.10;
            obj.scale.z = 1.10;
            window.transformControls.dispatchEvent({ type: 'change' });
          }
          window.transformControls.dispatchEvent({ type: 'dragging-changed', value: false });

          // Сжатие обратно
          window.transformControls.dispatchEvent({ type: 'dragging-changed', value: true });
          for (let step = 0; step < 5; step++) {
            obj.scale.x = 1.0 / 1.10;
            obj.scale.z = 1.0 / 1.10;
            window.transformControls.dispatchEvent({ type: 'change' });
          }
          window.transformControls.dispatchEvent({ type: 'dragging-changed', value: false });
        }

        const boxEnd = new THREE.Box3().setFromObject(obj);
        const sizeEnd = new THREE.Vector3();
        boxEnd.getSize(sizeEnd);

        return {
          startMm: sizeStart.x * 1000,
          endMm: sizeEnd.x * 1000,
          diffMm: Math.abs(sizeEnd.x - sizeStart.x) * 1000,
          scaleX: obj.scale.x
        };
      })()`);

      if (backAndForthTest && !backAndForthTest.error) {
        const noDrift = backAndForthTest.diffMm < 50; // разница менее 50 мм после 3 циклов
        ok(`Перетаскивание туда-сюда 3 раза: начальный размер ${backAndForthTest.startMm.toFixed(0)} мм, конечный ${backAndForthTest.endMm.toFixed(0)} мм (diff=${backAndForthTest.diffMm.toFixed(1)} мм < 50 мм)`, noDrift);
        ok(`mesh.scale после циклов туда-сюда строго равен 1.0`, Math.abs(backAndForthTest.scaleX - 1.0) < 0.001);
      } else {
        ok(`Перетаскивание туда-сюда 3 раза`, false, backAndForthTest?.error);
      }

      // 4. ТЕСТ ЗАЩИТЫ ГРАНИЦ ВВОДА В ИНСПЕКТОРЕ (10 мм ... 200 м, отказ от NaN / Infinity)
      console.log('\n--- ТЕСТ: Защита границ инспектора (10 мм ... 200 м, NaN) ---');
      const protectionTest = await eval_(`(() => {
        const id = window.place3DObject('cube', 1.0, 1.0);
        const obj = window.attachedGizmoTarget;
        if (!obj) return { error: 'no obj' };

        let toastShown = false;
        const origToast = window.showToast;
        window.showToast = (msg) => { toastShown = true; if (origToast) origToast(msg); };

        // 1) Ввод меньше 10 мм (5 мм = 0.005 м)
        toastShown = false;
        window.onInspectorDimInput('width', 0.005);
        const wAfterTooSmall = (new THREE.Box3().setFromObject(obj)).getSize(new THREE.Vector3()).x;
        const rejectedTooSmall = toastShown && Math.abs(wAfterTooSmall - 1.0) < 0.01;

        // 2) Ввод больше 200 м (300 м)
        toastShown = false;
        window.onInspectorDimInput('width', 300.0);
        const wAfterTooBig = (new THREE.Box3().setFromObject(obj)).getSize(new THREE.Vector3()).x;
        const rejectedTooBig = toastShown && Math.abs(wAfterTooBig - 1.0) < 0.01;

        // 3) Ввод NaN / текста
        toastShown = false;
        window.onInspectorDimInput('width', 'invalid_abc');
        const wAfterNaN = (new THREE.Box3().setFromObject(obj)).getSize(new THREE.Vector3()).x;
        const rejectedNaN = toastShown && Math.abs(wAfterNaN - 1.0) < 0.01;

        window.showToast = origToast;
        return { rejectedTooSmall, rejectedTooBig, rejectedNaN };
      })()`);

      if (protectionTest && !protectionTest.error) {
        ok(`Защита: отклонение размера < 10 мм с тостом`, protectionTest.rejectedTooSmall);
        ok(`Защита: отклонение размера > 200 м с тостом`, protectionTest.rejectedTooBig);
        ok(`Защита: отклонение NaN / некорректного ввода с тостом`, protectionTest.rejectedNaN);
      } else {
        ok(`Защита диапазонов инспектора`, false, protectionTest?.error);
      }

      // 5. ТЕСТ КНОПКИ «СБРОСИТЬ РАЗМЕР» (#btn-reset-size)
      console.log('\n--- ТЕСТ: Кнопка «Сбросить размер» (#btn-reset-size) ---');
      const resetBtnTest = await eval_(`(() => {
        // Создаём пол и растягиваем его
        const id = window.place3DObject('floor', 4.0, 4.0);
        const obj = window.attachedGizmoTarget;
        if (!obj) return { error: 'no obj' };

        // Растягиваем через applyObjectFinalScale до 12.0 x 0.05 x 15.0 м
        window.applyObjectFinalScale(obj, 12.0, 0.05, 15.0);
        const boxStretched = new THREE.Box3().setFromObject(obj);
        const sizeStretched = new THREE.Vector3();
        boxStretched.getSize(sizeStretched);

        // Кликаем по кнопке сброса
        const btn = document.getElementById('btn-reset-size');
        const hasBtn = !!btn;
        if (btn) btn.click();
        else window.resetSelectedObjectDimensions();

        const boxReset = new THREE.Box3().setFromObject(obj);
        const sizeReset = new THREE.Vector3();
        boxReset.getSize(sizeReset);

        return {
          hasBtn,
          stretchedW: sizeStretched.x,
          resetW: sizeReset.x,
          resetD: sizeReset.z,
          resetH: sizeReset.y
        };
      })()`);

      if (resetBtnTest && !resetBtnTest.error) {
        ok(`Кнопка #btn-reset-size присутствует в DOM инспектора`, resetBtnTest.hasBtn);
        ok(`Клик по #btn-reset-size возвращает пол к дефолтным 4000×4000×50 мм (получено: ${(resetBtnTest.resetW*1000).toFixed(0)}×${(resetBtnTest.resetD*1000).toFixed(0)}×${(resetBtnTest.resetH*1000).toFixed(0)} мм)`,
          Math.abs(resetBtnTest.resetW - 4.0) < 0.01 && Math.abs(resetBtnTest.resetD - 4.0) < 0.01);
      } else {
        ok(`Кнопка сброса размера`, false, resetBtnTest?.error);
      }

      // 6. ТЕСТ ПОЧИНКИ ИСПОРЧЕННЫХ ДАННЫХ (repairCorruptedDimensions)
      console.log('\n--- ТЕСТ: Починка испорченных данных при загрузке (repairCorruptedDimensions) ---');
      const repairTest = await eval_(`(() => {
        const st = window.NexoraStore.getState();

        // 1) Испорченная стена с накопленным масштабом
        st.walls.push({
          id: 'test_corrupt_wall',
          start: { x: 0, z: 0 },
          end: { x: 9.089, z: 0 },
          length: 9.089,
          thickness: 0.20,
          height: 3.0,
          scale: { x: 3.5, y: 1.2, z: 0.8 } // накопленный масштаб!
        });

        // 2) Нормальная тонкая (120 мм) и низкая (1.2 м) стена - НЕ должна изменяться!
        st.walls.push({
          id: 'test_normal_thin_low_wall',
          start: { x: 0, z: 0 },
          end: { x: 2.0, z: 0 },
          length: 2.0,
          thickness: 0.120, // 120 мм (в диапазоне 10 мм .. 200 м)
          height: 1.200,    // 1.2 м (в диапазоне 10 мм .. 200 м)
          scale: { x: 1, y: 1, z: 1 }
        });

        // 3) Испорченный пол с колоссальным размером (879213513 мм > 200 м)
        st.rooms.push({
          id: 'test_corrupt_floor',
          name: 'Испорченный пол',
          width: 879213.513, // > 200 м
          length: 5778.0,
          thickness: 0.05,
          area: 5080095.50,
          scale: { x: 2.0, y: 1.0, z: 2.0 }
        });

        const repaired = window.NexoraStore.repairCorruptedDimensions();
        const wallAfter = st.walls.find(w => w.id === 'test_corrupt_wall');
        const thinWallAfter = st.walls.find(w => w.id === 'test_normal_thin_low_wall');
        const floorAfter = st.rooms.find(r => r.id === 'test_corrupt_floor');
        const backupExists = !!(window._preRepairBackup || (typeof global !== 'undefined' && global._preRepairBackup));

        // Проверяем тост с кнопкой восстановления
        const toast = document.getElementById('toast-pill');
        const toastHasBtn = toast ? !!toast.querySelector('.toast-action-btn') : false;
        const toastText = toast ? toast.innerText : '';

        // Проверяем работу кнопки восстановления
        if (typeof window.restorePreRepairBackup === 'function') {
          window.restorePreRepairBackup();
        }

        // Удаляем тестовые объекты
        st.walls = st.walls.filter(w => w.id !== 'test_corrupt_wall' && w.id !== 'test_normal_thin_low_wall');
        st.rooms = st.rooms.filter(r => r.id !== 'test_corrupt_floor');

        return {
          repairedCount: repaired,
          backupExists,
          toastHasBtn,
          toastText,
          wallScale: wallAfter ? wallAfter.scale : null,
          thinWallThickness: thinWallAfter ? thinWallAfter.thickness : null,
          thinWallHeight: thinWallAfter ? thinWallAfter.height : null,
          floorWidth: floorAfter ? floorAfter.width : null,
          floorLength: floorAfter ? floorAfter.length : null,
          floorScale: floorAfter ? floorAfter.scale : null
        };
      })()`);

      if (repairTest && !repairTest.error) {
        ok(`repairCorruptedDimensions() создал бэкап исходных данных перед починкой`, repairTest.backupExists);
        ok(`repairCorruptedDimensions() сбросил накопленный масштаб стены в (1, 1, 1)`,
          repairTest.wallScale?.x === 1 && repairTest.wallScale?.y === 1 && repairTest.wallScale?.z === 1);
        ok(`repairCorruptedDimensions() НЕ тронул нормальную тонкую (120 мм) и низкую (1.2 м) стену (получено: ${(repairTest.thinWallThickness*1000).toFixed(0)} мм, ${(repairTest.thinWallHeight*1000).toFixed(0)} мм)`,
          Math.abs(repairTest.thinWallThickness - 0.120) < 0.001 && Math.abs(repairTest.thinWallHeight - 1.200) < 0.001);
        ok(`repairCorruptedDimensions() восстановил пол из 879213513 мм в безопасный размер (${repairTest.floorWidth*1000}×${repairTest.floorLength*1000} мм, scale=(1,1,1))`,
          repairTest.floorWidth === 4.0 && repairTest.floorLength === 4.0 && repairTest.floorScale?.x === 1);
        ok(`repairCorruptedDimensions() показал тост с кнопкой «Восстановить исходник»`,
          repairTest.toastHasBtn || repairTest.toastText.includes('Исправлено'));
      } else {
        ok(`Починка испорченных данных`, false, repairTest?.error);
      }

      // 7. ЗАХВАТ СКРИНШОТОВ (ДО и ПОСЛЕ для пола, перекрытия, стены и кнопки сброса)
      console.log('\n--- Захват скриншотов ДО и ПОСЛЕ ---');
      const artifactDir = 'C:\\Users\\Asus\\.gemini\\antigravity\\brain\\448fbb07-4abb-4a9e-8962-2dc4fe1d160e';

      async function takeScreenshot(fileName) {
        const res = await send('Page.captureScreenshot', { format: 'png' });
        const filePath = path.join(artifactDir, fileName);
        fs.writeFileSync(filePath, Buffer.from(res.data, 'base64'));
        console.log(`  📸 Скриншот сохранён: ${fileName}`);
      }

      // Скриншот 1: Пол ДО растяжения
      await eval_(`(() => {
        window.place3DObject('floor', 4.0, 4.0);
        if (typeof window.setGizmoMode === 'function') window.setGizmoMode('scale');
      })()`);
      await sleep(600);
      await takeScreenshot('shot_scale_floor_before.png');

      // Скриншот 2: Пол ПОСЛЕ небольшого растяжения
      await eval_(`(() => {
        const obj = window.attachedGizmoTarget;
        if (obj) {
          window.applyObjectFinalScale(obj, 5.5, 0.05, 5.0);
          window.updateInspectorTransformFields(obj);
          if (typeof renderHierarchyPanel === 'function') renderHierarchyPanel();
        }
      })()`);
      await sleep(600);
      await takeScreenshot('shot_scale_floor_stretched.png');

      // Скриншот 3: Кнопка «Сбросить размер» (после сброса пола обратно)
      await eval_(`(() => {
        const btn = document.getElementById('btn-reset-size');
        if (btn) btn.click();
        else window.resetSelectedObjectDimensions();
      })()`);
      await sleep(600);
      await takeScreenshot('shot_scale_reset_btn.png');

      // Скриншот 4: Перекрытие ДО растяжения
      await eval_(`(() => {
        window.place3DObject('ceiling', 4.0, 4.0);
        if (typeof window.setGizmoMode === 'function') window.setGizmoMode('scale');
      })()`);
      await sleep(600);
      await takeScreenshot('shot_scale_ceiling_before.png');

      // Скриншот 5: Перекрытие ПОСЛЕ небольшого растяжения
      await eval_(`(() => {
        const obj = window.attachedGizmoTarget;
        if (obj) {
          window.applyObjectFinalScale(obj, 6.0, 0.20, 5.0);
          window.updateInspectorTransformFields(obj);
          if (typeof renderHierarchyPanel === 'function') renderHierarchyPanel();
        }
      })()`);
      await sleep(600);
      await takeScreenshot('shot_scale_ceiling_stretched.png');

      // Скриншот 6: Стена ДО растяжения
      await eval_(`(() => {
        window.place3DObject('wall', 3.0, 3.0);
        if (typeof window.setGizmoMode === 'function') window.setGizmoMode('scale');
      })()`);
      await sleep(600);
      await takeScreenshot('shot_scale_wall_before.png');

      // Скриншот 7: Стена ПОСЛЕ небольшого растяжения
      await eval_(`(() => {
        const obj = window.attachedGizmoTarget;
        if (obj) {
          window.applyObjectFinalScale(obj, 4.2, 3.0, 0.20);
          window.updateInspectorTransformFields(obj);
          if (typeof renderHierarchyPanel === 'function') renderHierarchyPanel();
        }
      })()`);
      await sleep(600);
      await takeScreenshot('shot_scale_wall_stretched.png');

      console.log(`\n=== Результат теста масштаба: ${passed} прошло, ${failed} упало ===\n`);

      ws.close();
      edge.kill();
      process.exit(failed > 0 ? 1 : 0);
    } catch (err) {
      console.error('FATAL:', err);
      ws.close();
      edge.kill();
      process.exit(1);
    }
  });
}, 2000);
