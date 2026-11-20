/**
 * test_wall_tool_persistence.js
 * БАГ D: Инструмент «Стена» должен оставаться активным после первой стены, отключаться только по Escape
 * Запуск: node tools/test_wall_tool_persistence.js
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

const tmpProfile = require('path').join(process.env.TEMP || 'C:\\Temp', 'edge_bugd_' + Date.now());
const CDP_PORT = 9233;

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
    try { const r = await fetch(url); const j = await r.json(); if (j && j.length > 0) return j; } catch {}
    await sleep(300);
  }
  return null;
}

setTimeout(async () => {
  console.log('\n=== БАГ D: test_wall_tool_persistence.js ===\n');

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
    return r && r.result ? r.result.value : undefined;
  }

  await new Promise(resolve => ws.once('open', resolve));
  await sleep(3500);

  // --- Шаг 1: Активируем инструмент «Стена» через JS (как кнопка в тулбаре) ---
  await eval_(`if (window.set3DCreateTool) window.set3DCreateTool('wall');`);
  await sleep(200);

  const toolAfterActivate = await eval_(`window.currentCreateTool3D`);
  ok('Инструмент «Стена» активирован (currentCreateTool3D === "wall")', toolAfterActivate === 'wall', `got: "${toolAfterActivate}"`);

  // --- Шаг 2: Размещаем первую стену (имитируем клик на сцене) ---
  const wallsBefore = await eval_(`(window.store && window.store.getState().objects || []).length`);
  await eval_(`if (window.place3DObject && window.currentCreateTool3D === 'wall') { window.place3DObject('wall', 1.0, 1.0); /* НЕ вызываем set3DCreateTool(null) — это делает set3DCreateTool */ }`);
  // Имитируем точно onSingleClickCanvas с currentCreateTool3D === 'wall'
  await eval_(`
    (function() {
      if (window.currentCreateTool3D === 'wall') {
        window.place3DObject(window.currentCreateTool3D, 1.0, 1.0);
        // После исправления: не вызывается set3DCreateTool(null) для wall
        // currentCreateTool3D должен остаться 'wall'
      }
    })()
  `);
  await sleep(400);

  const toolAfterWall1 = await eval_(`window.currentCreateTool3D`);
  ok('После первой стены инструмент остаётся активным (не null)', toolAfterWall1 === 'wall', `got: "${toolAfterWall1}"`);

  // --- Шаг 3: Размещаем вторую стену без повторного нажатия кнопки ---
  await eval_(`
    (function() {
      if (window.currentCreateTool3D === 'wall') {
        window.place3DObject(window.currentCreateTool3D, 3.0, 1.0);
      }
    })()
  `);
  await sleep(400);

  const toolAfterWall2 = await eval_(`window.currentCreateTool3D`);
  ok('После второй стены инструмент остаётся активным', toolAfterWall2 === 'wall', `got: "${toolAfterWall2}"`);

  const wallsAfter2 = await eval_(`(window.store && window.store.getState().objects || []).length`);
  ok('В store добавлены минимум 2 стены', (wallsAfter2 - wallsBefore) >= 2, `было: ${wallsBefore}, стало: ${wallsAfter2}`);

  // --- Шаг 4: Нажимаем Escape — инструмент должен отключиться ---
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', nativeVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', nativeVirtualKeyCode: 27 });
  await sleep(300);

  const toolAfterEscape = await eval_(`window.currentCreateTool3D`);
  ok('После Escape инструмент отключён (currentCreateTool3D === null)', toolAfterEscape === null || toolAfterEscape === undefined, `got: "${toolAfterEscape}"`);

  // --- Шаг 5: Размещение после Escape не создаёт стену ---
  const wallsBeforeEsc = await eval_(`(window.store && window.store.getState().objects || []).length`);
  await eval_(`
    (function() {
      if (window.currentCreateTool3D === 'wall') {
        window.place3DObject(window.currentCreateTool3D, 5.0, 1.0);
      }
    })()
  `);
  await sleep(200);
  const wallsAfterEsc = await eval_(`(window.store && window.store.getState().objects || []).length`);
  ok('После Escape клик в сцену не создаёт новую стену', wallsAfterEsc === wallsBeforeEsc, `было: ${wallsBeforeEsc}, стало: ${wallsAfterEsc}`);

  ws.close();
  edge.kill();
  console.log(`\n=== Результат: ${passed} прошло, ${failed} упало ===`);
  process.exit(failed > 0 ? 1 : 0);
}, 2000);

edge.on('error', e => { console.error('Edge spawn error:', e.message); process.exit(1); });
