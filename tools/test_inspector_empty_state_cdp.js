/**
 * test_inspector_empty_state_cdp.js
 * БАГ ИНСПЕКТОРА: при пустом выборе не должны показываться блоки
 * «Освещение комнаты» и «Инженерные параметры зоны».
 * Плашка #wall-3d-dim-badge не должна быть видна.
 *
 * Сценарий:
 * 1) Открыть виллу, ничего не выбрано:
 *    - заглушка «Объект не выбран» видна
 *    - блок «Освещение комнаты» скрыт
 *    - блок «Инженерные параметры зоны» скрыт
 *    - плашка размеров #wall-3d-dim-badge скрыта
 * 2) Выбрать комнату:
 *    - блок «Освещение комнаты» виден
 *    - блок «Инженерные параметры зоны» виден
 * 3) Выбрать диван:
 *    - карточка мебели видна
 *    - блоки комнаты скрыты
 *    - плашка размеров скрыта
 * 4) Снять выбор (Escape):
 *    - заглушка «Объект не выбран» видна
 *    - блоки комнаты скрыты
 *    - плашка размеров скрыта
 * 5) Выбрать стену:
 *    - плашка размеров видна
 *    - блоки комнаты скрыты
 *    - Escape -> плашка скрыта
 * 6) Переключение экранов: плашка скрыта на чертежах/материалах
 * 7) «Все комнаты»: блоки комнаты скрыты
 * 8) Пустой проект: ничего не выбрано -> блоков нет, плашки нет, заглушка видна
 *
 * Запуск: node tools/test_inspector_empty_state_cdp.js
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

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_inspect_' + Date.now());
const CDP_PORT = 9260;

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
  console.log('\n=== ТЕСТ ИНСПЕКТОРА: ПУСТОЙ ВЫБОР, КОМНАТА, ДИВАН, ПЛАШКА, ESCAPE, ПУСТОЙ ПРОЕКТ ===\n');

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

  async function screenshot(name) {
    try {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(name, Buffer.from(r.data, 'base64'));
      console.log(`  Скриншот: ${name}`);
    } catch {}
  }

  ws.on('open', async () => {
    try {
      await send('Runtime.enable');
      await send('Page.enable');

      // Ждём загрузки сцены
      console.log('--- Ожидание загрузки сцены ---');
      for (let i = 0; i < 60; i++) {
        const ready = await eval_(`(() => typeof window.scene !== 'undefined' && window.scene !== null && typeof window.NexoraStore !== 'undefined')()`);
        if (ready) break;
        await sleep(500);
      }
      await sleep(3500); // Ожидание полной инициализации виллы

      // ========== ПРОВЕРКА 1: Пустой выбор на вилле ==========
      console.log('\n--- Шаг 1: Вилла, ничего не выбрано (начальное состояние) ---');

      await eval_(`(() => {
        if (typeof window.deselectFurnitureObject === 'function') window.deselectFurnitureObject(false);
        if (typeof window.resetInspectorToEmpty === 'function') window.resetInspectorToEmpty();
      })()`);
      await sleep(500);

      const emptyVisible = await eval_(`(() => {
        const el = document.getElementById('inspect-empty-card');
        return el ? (getComputedStyle(el).display !== 'none') : false;
      })()`);
      ok('Вилла: Заглушка «Объект не выбран» видна при пустом выборе', emptyVisible);

      const rlHidden = await eval_(`(() => {
        const el = document.getElementById('inspect-room-lighting-card');
        return el ? (getComputedStyle(el).display === 'none') : true;
      })()`);
      ok('Вилла: Блок «Освещение комнаты» скрыт при пустом выборе', rlHidden);

      const mepHidden = await eval_(`(() => {
        const el = document.getElementById('inspect-mep-params-card');
        return el ? (getComputedStyle(el).display === 'none') : true;
      })()`);
      ok('Вилла: Блок «Инженерные параметры зоны» скрыт при пустом выборе', mepHidden);

      const badgeHidden = await eval_(`(() => {
        const b = document.getElementById('wall-3d-dim-badge');
        return b ? (getComputedStyle(b).display === 'none' || b.style.display === 'none' || b.style.display === '') : true;
      })()`);
      ok('Вилла: Плашка размеров #wall-3d-dim-badge скрыта при пустом выборе', badgeHidden);

      const furnHidden = await eval_(`(() => {
        const f = document.getElementById('inspect-furniture-card');
        return f ? (getComputedStyle(f).display === 'none') : true;
      })()`);
      ok('Вилла: Карточка мебели скрыта при пустом выборе', furnHidden);

      await screenshot('shot_inspect_empty_villa.png');

      // ========== ПРОВЕРКА 2: Выбрана комната ==========
      console.log('\n--- Шаг 2: Выбрать комнату ---');

      const roomId = await eval_(`(() => {
        const st = window.NexoraStore.getState();
        const rooms = st.rooms || [];
        return rooms.length > 0 ? rooms[0].id : null;
      })()`);

      if (roomId) {
        await eval_(`(() => { window.select3DRoom('${roomId}', null); })()`);
        await sleep(500);

        const rlVisibleRoom = await eval_(`(() => {
          const el = document.getElementById('inspect-room-lighting-card');
          return el ? (getComputedStyle(el).display !== 'none') : false;
        })()`);
        ok('Выбрана комната: Блок «Освещение комнаты» виден', rlVisibleRoom);

        const mepVisibleRoom = await eval_(`(() => {
          const el = document.getElementById('inspect-mep-params-card');
          return el ? (getComputedStyle(el).display !== 'none') : false;
        })()`);
        ok('Выбрана комната: Блок «Инженерные параметры зоны» виден', mepVisibleRoom);

        const badgeHiddenRoom = await eval_(`(() => {
          const b = document.getElementById('wall-3d-dim-badge');
          return b ? (getComputedStyle(b).display === 'none' || b.style.display === 'none' || b.style.display === '') : true;
        })()`);
        ok('Выбрана комната: Плашка размеров скрыта', badgeHiddenRoom);

        await screenshot('shot_inspect_room_villa.png');
      }

      // ========== ПРОВЕРКА 3: Выбрать диван ==========
      console.log('\n--- Шаг 3: Выбрать диван ---');

      const sofaFound = await eval_(`(() => {
        if (!window.furnitureGroup) return false;
        const sofa = window.furnitureGroup.children.find(c =>
          c.userData && c.userData.item && c.userData.item.id &&
          c.userData.item.id.startsWith('furn_sofa_flexform')
        );
        if (sofa) {
          window.selectFurnitureObject(sofa, false);
          return true;
        }
        return false;
      })()`);
      ok('Диван furn_sofa_flexform найден и выбран', sofaFound);

      if (sofaFound) {
        await sleep(500);

        const furnVisibleSofa = await eval_(`(() => {
          const f = document.getElementById('inspect-furniture-card');
          return f ? (getComputedStyle(f).display !== 'none') : false;
        })()`);
        ok('Выбран диван: Карточка мебели видна', furnVisibleSofa);

        const rlHiddenSofa = await eval_(`(() => {
          const el = document.getElementById('inspect-room-lighting-card');
          return el ? (getComputedStyle(el).display === 'none') : true;
        })()`);
        ok('Выбран диван: Блок «Освещение комнаты» скрыт', rlHiddenSofa);

        const mepHiddenSofa = await eval_(`(() => {
          const el = document.getElementById('inspect-mep-params-card');
          return el ? (getComputedStyle(el).display === 'none') : true;
        })()`);
        ok('Выбран диван: Блок «Инженерные параметры» скрыт', mepHiddenSofa);

        const badgeHiddenSofa = await eval_(`(() => {
          const b = document.getElementById('wall-3d-dim-badge');
          return b ? (getComputedStyle(b).display === 'none' || b.style.display === 'none' || b.style.display === '') : true;
        })()`);
        ok('Выбран диван: Плашка размеров скрыта', badgeHiddenSofa);

        await screenshot('shot_inspect_sofa_villa.png');
      }

      // ========== ПРОВЕРКА 4: Снять выбор через Escape ==========
      console.log('\n--- Шаг 4: Снять выбор (Escape) ---');

      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await sleep(500);

      const emptyAfterEsc = await eval_(`(() => {
        const el = document.getElementById('inspect-empty-card');
        return el ? (getComputedStyle(el).display !== 'none') : false;
      })()`);
      ok('После Escape: Заглушка «Объект не выбран» видна', emptyAfterEsc);

      const rlHiddenEsc = await eval_(`(() => {
        const el = document.getElementById('inspect-room-lighting-card');
        return el ? (getComputedStyle(el).display === 'none') : true;
      })()`);
      ok('После Escape: Блок «Освещение комнаты» скрыт', rlHiddenEsc);

      const mepHiddenEsc = await eval_(`(() => {
        const el = document.getElementById('inspect-mep-params-card');
        return el ? (getComputedStyle(el).display === 'none') : true;
      })()`);
      ok('После Escape: Блок «Инженерные параметры» скрыт', mepHiddenEsc);

      const badgeHiddenEsc = await eval_(`(() => {
        const b = document.getElementById('wall-3d-dim-badge');
        return b ? (getComputedStyle(b).display === 'none' || b.style.display === 'none' || b.style.display === '') : true;
      })()`);
      ok('После Escape: Плашка размеров скрыта', badgeHiddenEsc);

      await screenshot('shot_inspect_deselected_villa.png');

      // ========== ПРОВЕРКА 5: Выбрать стену -> плашка есть, Esc -> плашка скрыта ==========
      console.log('\n--- Шаг 5: Выбрать стену и проверить плашку размеров ---');

      const wallId = await eval_(`(() => {
        if (typeof window.place3DObject === 'function') {
          const id = window.place3DObject('wall', 2.0, 2.0);
          return id;
        }
        return null;
      })()`);
      ok('Стена создана и выбрана для проверки плашки', !!wallId);

      if (wallId) {
        await sleep(500);

        const badgeVisibleWall = await eval_(`(() => {
          const b = document.getElementById('wall-3d-dim-badge');
          return b ? (b.style.display === 'block' || getComputedStyle(b).display === 'block') : false;
        })()`);
        ok('Выбрана стена: Плашка размеров ВИДНА (#wall-3d-dim-badge)', badgeVisibleWall);

        const rlHiddenWall = await eval_(`(() => {
          const el = document.getElementById('inspect-room-lighting-card');
          return el ? (getComputedStyle(el).display === 'none') : true;
        })()`);
        ok('Выбрана стена: Блок «Освещение» скрыт', rlHiddenWall);

        // Escape
        await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(500);

        const badgeHiddenAfterEsc2 = await eval_(`(() => {
          const b = document.getElementById('wall-3d-dim-badge');
          return b ? (getComputedStyle(b).display === 'none' || b.style.display === 'none' || b.style.display === '') : true;
        })()`);
        ok('После Escape от стены: Плашка размеров скрыта', badgeHiddenAfterEsc2);

        await screenshot('shot_inspect_wall_then_escape.png');
      }

      // ========== ПРОВЕРКА 6: Смена экрана -> плашка скрыта ==========
      console.log('\n--- Шаг 6: Смена экрана ---');
      await eval_(`(() => { window.switchNavScreen('blueprints'); })()`);
      await sleep(400);

      const badgeOnBlueprints = await eval_(`(() => {
        const b = document.getElementById('wall-3d-dim-badge');
        return b ? (getComputedStyle(b).display === 'none' || b.style.display === 'none' || b.style.display === '') : true;
      })()`);
      ok('На экране «Чертежи»: Плашка размеров скрыта', badgeOnBlueprints);

      await eval_(`(() => { window.switchNavScreen('3d'); })()`);
      await sleep(400);

      // ========== ПРОВЕРКА 7: «Все комнаты» -> блоки скрыты ==========
      console.log('\n--- Шаг 7: «Все комнаты» ---');
      await eval_(`(() => { window.select3DRoom('all', null); })()`);
      await sleep(400);

      const rlHiddenAll = await eval_(`(() => {
        const el = document.getElementById('inspect-room-lighting-card');
        return el ? (getComputedStyle(el).display === 'none') : true;
      })()`);
      ok('«Все комнаты»: Блок «Освещение» скрыт', rlHiddenAll);

      const mepHiddenAll = await eval_(`(() => {
        const el = document.getElementById('inspect-mep-params-card');
        return el ? (getComputedStyle(el).display === 'none') : true;
      })()`);
      ok('«Все комнаты»: Блок «Инженерные параметры» скрыт', mepHiddenAll);

      // ========== ПРОВЕРКА 8: Пустой проект ==========
      console.log('\n--- Шаг 8: Пустой проект ---');

      await eval_(`(async () => {
        if (typeof window.createNewProject === 'function') {
          await window.createNewProject('empty');
        }
      })()`);
      await sleep(1500);

      const emptyVisibleNew = await eval_(`(() => {
        const el = document.getElementById('inspect-empty-card');
        return el ? (getComputedStyle(el).display !== 'none') : false;
      })()`);
      ok('Пустой проект: Заглушка «Объект не выбран» видна', emptyVisibleNew);

      const rlHiddenNew = await eval_(`(() => {
        const el = document.getElementById('inspect-room-lighting-card');
        return el ? (getComputedStyle(el).display === 'none') : true;
      })()`);
      ok('Пустой проект: Блок «Освещение комнаты» скрыт', rlHiddenNew);

      const mepHiddenNew = await eval_(`(() => {
        const el = document.getElementById('inspect-mep-params-card');
        return el ? (getComputedStyle(el).display === 'none') : true;
      })()`);
      ok('Пустой проект: Блок «Инженерные параметры зоны» скрыт', mepHiddenNew);

      const badgeHiddenNew = await eval_(`(() => {
        const b = document.getElementById('wall-3d-dim-badge');
        return b ? (getComputedStyle(b).display === 'none' || b.style.display === 'none' || b.style.display === '') : true;
      })()`);
      ok('Пустой проект: Плашка размеров скрыта', badgeHiddenNew);

      await screenshot('shot_inspect_empty_project.png');

      // ========== ИТОГО ==========
      console.log(`\n=== Результат: ${passed} прошло, ${failed} упало ===\n`);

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
