/**
 * tools/test_wall_duplicate_offset_cdp.js
 *
 * CDP-тест: проверка, что дубликат стены создаётся со смещением ≥ 300 мм
 * от оригинала (и от каждого предыдущего дубликата).
 *
 * Сценарий:
 *  1. Пустой проект, создать стену.
 *  2. Дубликат ×2 через кнопку «Дубликат».
 *  3. Дубликат ×1 через Ctrl+C / Ctrl+V.
 *  4. Проверить, что расстояние между любыми двумя стенами ≥ 0.3 м.
 *
 * Запуск: node tools/test_wall_duplicate_offset_cdp.js
 * Требует: ws (npm), Edge, сервер на :8080
 */

const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const fs = require('fs');

const PORT = 9237;
const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-test-dup-offset-' + Date.now();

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
  await new Promise(r => setTimeout(r, 150));
}

async function sendKeyboardShortcut(key) {
  await send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown', key: 'Control', code: 'ControlLeft',
    windowsVirtualKeyCode: 17, modifiers: 2
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown', key, code: `Key${key.toUpperCase()}`, modifiers: 2
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp', key, code: `Key${key.toUpperCase()}`, modifiers: 2
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp', key: 'Control', code: 'ControlLeft',
    windowsVirtualKeyCode: 17, modifiers: 0
  });
  await new Promise(r => setTimeout(r, 200));
}

async function getElementCenter(selector) {
  const res = await send('Runtime.evaluate', {
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, visible: r.width > 0 && r.height > 0 };
    })()`,
    returnByValue: true
  });
  return res?.result?.value;
}

async function project3DToScreen(x, y, z) {
  const res = await send('Runtime.evaluate', {
    expression: `(() => {
      const pt = new THREE.Vector3(${x}, ${y}, ${z});
      pt.project(window.camera);
      const canvas = window.renderer.domElement;
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + ((pt.x + 1) / 2) * rect.width,
        y: rect.top + ((-pt.y + 1) / 2) * rect.height
      };
    })()`,
    returnByValue: true
  });
  return res?.result?.value;
}

async function getWallPositions() {
  const res = await send('Runtime.evaluate', {
    expression: `(() => {
      const walls = (window.wallsGroup ? window.wallsGroup.children : [])
        .filter(c => c.userData && (c.userData.isWall || c.userData.isCustomObject || c.userData.wallId))
        .map(c => ({
          id: c.userData.objectId || c.userData.wallId,
          x: c.position.x,
          y: c.position.y,
          z: c.position.z
        }));
      return walls;
    })()`,
    returnByValue: true
  });
  return res?.result?.value || [];
}

async function run() {
  console.log('=== CDP-ТЕСТ: СМЕЩЕНИЕ ДУБЛИКАТА СТЕНЫ ===');

  // Запускаем Edge headless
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

  // Ждём WebSocket URL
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

  // Ждём инициализации 3D-приложения
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 500));
    const r = await send('Runtime.evaluate', {
      expression: `typeof window.houseGroup !== 'undefined' && typeof window.createNewProject !== 'undefined'`,
      returnByValue: true
    });
    if (r?.result?.value === true) break;
  }

  // Пустой проект
  await send('Runtime.evaluate', {
    expression: `window.createNewProject('empty')`,
    awaitPromise: true
  });
  await new Promise(r => setTimeout(r, 600));

  // Открыть панель создания
  await send('Runtime.evaluate', {
    expression: `(() => {
      const bar = document.getElementById('create-tools-bar');
      if (bar && !bar.classList.contains('expanded')) {
        document.getElementById('btn-toggle-create-bar')?.click();
      }
    })()`
  });
  await new Promise(r => setTimeout(r, 200));

  // --- ШАГ 1: Создать стену ---
  console.log('\n--- Шаг 1: Создание стены ---');
  const wallBtn = await getElementCenter('#btn-create-wall');
  if (wallBtn) await mouseClick(wallBtn.x, wallBtn.y);
  await new Promise(r => setTimeout(r, 200));

  const canvasCenter = await project3DToScreen(0, 0, 0);
  await mouseClick(canvasCenter.x, canvasCenter.y);
  await new Promise(r => setTimeout(r, 400));

  let walls = await getWallPositions();
  console.log(`  Стен после создания: ${walls.length}`);

  // --- ШАГ 2: Дубликат ×2 через кнопку ---
  console.log('\n--- Шаг 2: Дубликат ×2 через кнопку «Дубликат» ---');
  for (let i = 0; i < 2; i++) {
    const btn = await getElementCenter('#btn-gizmo-duplicate');
    if (!btn) throw new Error('#btn-gizmo-duplicate не найден');
    await mouseClick(btn.x, btn.y);
    await new Promise(r => setTimeout(r, 400));
  }

  walls = await getWallPositions();
  console.log(`  Стен после 2 дубликатов кнопкой: ${walls.length}`);
  for (const w of walls) console.log(`    ID=${w.id}: pos=(${w.x.toFixed(3)}, ${w.z.toFixed(3)})`);

  // --- ШАГ 3: Дубликат ×1 через Ctrl+C / Ctrl+V ---
  console.log('\n--- Шаг 3: Дубликат через Ctrl+C / Ctrl+V ---');
  await sendKeyboardShortcut('c');
  await new Promise(r => setTimeout(r, 200));
  await sendKeyboardShortcut('v');
  await new Promise(r => setTimeout(r, 500));

  walls = await getWallPositions();
  console.log(`  Стен после Ctrl+C/V: ${walls.length}`);
  for (const w of walls) console.log(`    ID=${w.id}: pos=(${w.x.toFixed(3)}, ${w.z.toFixed(3)})`);

  // ==================== ПРОВЕРКИ ====================
  console.log('\n==================== ПРОВЕРКИ ====================');
  let testFailed = false;
  const errors = [];

  function assert(cond, msg) {
    if (cond) {
      console.log(`  ✅ PASS: ${msg}`);
    } else {
      console.error(`  ❌ FAIL: ${msg}`);
      errors.push(msg);
      testFailed = true;
    }
  }

  // Проверка 1: Всего стен >= 4 (1 оригинал + 2 кнопкой + 1 Ctrl+V)
  assert(walls.length >= 4, `Всего стен >= 4 (сейчас: ${walls.length})`);

  // Проверка 2: Расстояние между любыми двумя стенами >= 0.3 м
  const MIN_DIST = 0.3;
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const dx = walls[i].x - walls[j].x;
      const dz = walls[i].z - walls[j].z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      assert(dist >= MIN_DIST,
        `Расстояние стен ${i} и ${j} >= ${MIN_DIST} м (сейчас: ${dist.toFixed(4)} м)`);
    }
  }

  // Проверка 3: Все ID уникальны
  const ids = walls.map(w => w.id);
  const uniqueIds = new Set(ids);
  assert(uniqueIds.size === ids.length, `Все ID уникальны (${uniqueIds.size} из ${ids.length})`);

  // Скриншот
  try {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync('shot_offset_test.png', Buffer.from(shot.data, 'base64'));
    console.log('\n  Скриншот: shot_offset_test.png');
  } catch (e) {
    console.log('  (скриншот не удалось сохранить: ' + e.message + ')');
  }

  cleanup();

  if (testFailed) {
    console.error('\n❌ ТЕСТ ПРОВАЛЕН:');
    errors.forEach(e => console.error(`   - ${e}`));
    process.exit(1);
  } else {
    console.log('\n✅ ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ — ДУБЛИКАТЫ СМЕЩЕНЫ КОРРЕКТНО');
    process.exit(0);
  }
}

run().catch(err => {
  console.error('Ошибка CDP теста:', err);
  cleanup();
  process.exit(1);
});
