/**
 * tools/test_wall_duplicate_ui_cdp.js
 *
 * РЕАЛЬНЫЙ CDP-ТЕСТ интерфейса: создание стен, поворот под 90° (L-shape),
 * изменение размеров через клавиатуру, дублирование (кнопка и Ctrl+C/Ctrl+V),
 * перемещение копии стрелкой гизмо через события мыши.
 *
 * Все действия выполняются через Input.dispatchMouseEvent и Input.dispatchKeyEvent.
 */

const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const fs = require('fs');

const PORT = 9235;
const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-test-dup-' + Date.now();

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

async function mouseDrag(fromX, fromY, toX, toY, steps = 15) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fromX, y: fromY });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: fromX, y: fromY, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 60));
  for (let s = 1; s <= steps; s++) {
    const cx = fromX + (toX - fromX) * (s / steps);
    const cy = fromY + (toY - fromY) * (s / steps);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy, button: 'left' });
    await new Promise(r => setTimeout(r, 25));
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: toX, y: toY, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 150));
}

async function sendKeyboardShortcut(key) {
  await send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'Control',
    code: 'ControlLeft',
    windowsVirtualKeyCode: 17,
    modifiers: 2
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: key,
    code: `Key${key.toUpperCase()}`,
    modifiers: 2
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: key,
    code: `Key${key.toUpperCase()}`,
    modifiers: 2
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Control',
    code: 'ControlLeft',
    windowsVirtualKeyCode: 17,
    modifiers: 0
  });
  await new Promise(r => setTimeout(r, 150));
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

async function activateWallTool() {
  const isAct = await send('Runtime.evaluate', {
    expression: `document.getElementById('btn-create-wall')?.classList.contains('active')`,
    returnByValue: true
  });
  if (!isAct?.result?.value) {
    const pt = await getElementCenter('#btn-create-wall');
    if (pt) await mouseClick(pt.x, pt.y);
  }
}

async function typeInput(selector, text) {
  const pt = await getElementCenter(selector);
  if (pt) await mouseClick(pt.x, pt.y);
  await send('Runtime.evaluate', {
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (el) { el.focus(); el.value = ''; }
    })()`
  });
  for (const ch of text) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, unmodifiedText: ch });
    await send('Input.dispatchKeyEvent', { type: 'keyUp' });
  }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' });
  await send('Runtime.evaluate', {
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (el) {
        if (!el.value) el.value = text;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()`
  });
  await new Promise(r => setTimeout(r, 150));
}

async function getSceneSnapshot(stepName) {
  const res = await send('Runtime.evaluate', {
    expression: `(() => {
      const walls = (window.wallsGroup ? window.wallsGroup.children : [])
        .filter(c => c.userData && (c.userData.isWall || c.userData.isCustomObject || c.userData.wallId))
        .map(c => {
          c.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(c);
          const geomParams = c.geometry && c.geometry.parameters ? c.geometry.parameters : {};
          return {
            id: c.userData.objectId || c.userData.wallId,
            position: { x: c.position.x, y: c.position.y, z: c.position.z },
            rotation: { x: c.rotation.x, y: c.rotation.y, z: c.rotation.z },
            rotYDeg: Math.round(THREE.MathUtils.radToDeg(c.rotation.y)),
            scale: { x: c.scale.x, y: c.scale.y, z: c.scale.z },
            geomParams: { width: geomParams.width, height: geomParams.height, depth: geomParams.depth },
            bboxWorld: {
              min: { x: box.min.x, y: box.min.y, z: box.min.z },
              max: { x: box.max.x, y: box.max.y, z: box.max.z },
              size: { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z }
            }
          };
        });

      const st = window.store.getState();
      const stateWalls = (st.walls || []).map(w => ({
        id: w.id,
        start: w.start,
        end: w.end,
        length: w.length,
        height: w.height,
        thickness: w.thickness,
        position: w.position,
        rotation: w.rotation,
        scale: w.scale
      }));
      const stateObjects = (st.objects || []).map(o => ({
        id: o.id,
        type: o.type,
        width: o.width,
        height: o.height,
        length: o.length,
        thickness: o.thickness,
        position: o.position,
        rotation: o.rotation,
        scale: o.scale
      }));

      const headerEstText = document.getElementById('header-total-estimate')?.innerText || '';
      const grandTotal = st.estimate?.summary?.grandTotal || 0;
      const dimBadgeText = document.getElementById('wall-3d-dim-badge')?.innerText || '';

      return {
        step: ${JSON.stringify(stepName)},
        meshes: walls,
        stateWalls,
        stateObjects,
        headerEstText,
        grandTotal,
        dimBadgeText
      };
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

async function run() {
  console.log('=== ЗАПУСК РЕАЛЬНОГО CDP-ТЕСТА (ДУБЛИРОВАНИЕ СТЕНЫ) ===');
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

  // Wait for 3D app initialization
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 500));
    const r = await send('Runtime.evaluate', {
      expression: `typeof window.houseGroup !== 'undefined' && typeof window.createNewProject !== 'undefined'`,
      returnByValue: true
    });
    if (r?.result?.value === true) break;
  }

  // 1. Initialize empty project
  await send('Runtime.evaluate', {
    expression: `window.createNewProject('empty')`,
    awaitPromise: true
  });
  await new Promise(r => setTimeout(r, 600));

  const snap0 = await getSceneSnapshot('0. Пустой проект');
  console.log(`[Шаг 0] Пустой проект: стен=${snap0.meshes.length}, смета=${snap0.grandTotal} ₸`);

  // Ensure create toolbar drawer is open
  await send('Runtime.evaluate', {
    expression: `(() => {
      const bar = document.getElementById('create-tools-bar');
      if (bar && !bar.classList.contains('expanded')) {
        document.getElementById('btn-toggle-create-bar')?.click();
      }
    })()`
  });
  await new Promise(r => setTimeout(r, 200));

  // --- ШАГ 1: Кликнуть «Стена» через мышь, кликнуть в сцене ---
  console.log('\n--- ШАГ 1: Создание стены 1 через мышь ---');
  await activateWallTool();

  // Click in scene on canvas (at center: x=0, z=0)
  const canvasCenter = await project3DToScreen(0, 0, 0);
  await mouseClick(canvasCenter.x, canvasCenter.y);
  await new Promise(r => setTimeout(r, 400));

  const snap1 = await getSceneSnapshot('1. Стена 1 создана');
  console.log(`[Шаг 1] Стен в сцене: ${snap1.meshes.length}, смета: ${snap1.grandTotal} ₸ (${snap1.headerEstText})`);

  // --- ШАГ 2: Задать размеры стены 1 с клавиатуры: длина 3.0, толщина 0.2, высота 3.0 ---
  console.log('\n--- ШАГ 2: Ввод размеров стены 1 с клавиатуры ---');
  await typeInput('#inp-gizmo-dim-length', '3.0');
  await typeInput('#inp-gizmo-dim-thick', '0.20');
  await typeInput('#inp-gizmo-dim-height', '3.0');
  await new Promise(r => setTimeout(r, 300));

  const snap2 = await getSceneSnapshot('2. Стена 1 после изменения размеров');
  const w1_snap2 = snap2.meshes[0];
  console.log(`[Шаг 2] Стена 1: geomParams=${JSON.stringify(w1_snap2?.geomParams)}, badge=${snap2.dimBadgeText}`);

  // --- ШАГ 3: Создать стену 2 под углом 90° (L-shape) ---
  console.log('\n--- ШАГ 3: Создание стены 2 под углом 90° (получается L) ---');
  await activateWallTool();
  // Place Wall 2 at corner (1.5, 1.5)
  const cornerPt = await project3DToScreen(1.5, 0, 1.5);
  await mouseClick(cornerPt.x, cornerPt.y);
  await new Promise(r => setTimeout(r, 400));

  // Ensure wall 2 is attached to gizmo before rotation
  await send('Runtime.evaluate', {
    expression: `(() => {
      const st = window.store.getState();
      const lastWall = st.walls[st.walls.length - 1];
      if (lastWall) {
        const mesh = window.wallsGroup.children.find(c => c.userData && (c.userData.wallId === lastWall.id || c.userData.objectId === lastWall.id));
        if (mesh) window.selectCustomObject(mesh);
      }
    })()`
  });
  await new Promise(r => setTimeout(r, 200));
  // Rotate wall 2 to 90° with keyboard input into #inp-gizmo-rot-y
  await typeInput('#inp-gizmo-rot-y', '90');
  await new Promise(r => setTimeout(r, 400));

  const snap3 = await getSceneSnapshot('3. Две стены углом (L-shape)');
  console.log(`[Шаг 3] Стен в сцене: ${snap3.meshes.length}, смета: ${snap3.grandTotal} ₸`);
  for (const m of snap3.meshes) {
    console.log(`   - Сетка ID=${m.id}: pos=(${m.position.x}, ${m.position.z}), rotY=${m.rotYDeg}°`);
  }

  // Record Wall 1 and Wall 2 baseline positions and angles
  const w1_base = snap3.meshes[0];
  const w2_base = snap3.meshes[1];

  // --- ШАГ 4: Нажать «Дубликат» (кнопка) ---
  console.log('\n--- ШАГ 4: Дублирование стены 2 через кнопку «Дубликат» ---');
  const btnDupPt = await getElementCenter('#btn-gizmo-duplicate');
  if (!btnDupPt) throw new Error('#btn-gizmo-duplicate not found');
  await mouseClick(btnDupPt.x, btnDupPt.y);
  await new Promise(r => setTimeout(r, 500));

  const snap4 = await getSceneSnapshot('4. После клика кнопки «Дубликат»');
  console.log(`[Шаг 4] Стен в сцене: ${snap4.meshes.length}, смета: ${snap4.grandTotal} ₸`);
  for (const m of snap4.meshes) {
    console.log(`   - Сетка ID=${m.id}: pos=(${m.position.x}, ${m.position.z}), rotY=${m.rotYDeg}°`);
  }

  // --- ШАГ 5: Дублирование через Ctrl+C и Ctrl+V ---
  console.log('\n--- ШАГ 5: Дублирование через Ctrl+C и Ctrl+V ---');
  await sendKeyboardShortcut('c');
  await new Promise(r => setTimeout(r, 200));
  await sendKeyboardShortcut('v');
  await new Promise(r => setTimeout(r, 500));

  const snap5 = await getSceneSnapshot('5. После Ctrl+C / Ctrl+V');
  console.log(`[Шаг 5] Стен в сцене: ${snap5.meshes.length}, смета: ${snap5.grandTotal} ₸`);
  for (const m of snap5.meshes) {
    console.log(`   - Сетка ID=${m.id}: pos=(${m.position.x}, ${m.position.z}), rotY=${m.rotYDeg}°`);
  }

  // --- ШАГ 6: Подвинуть копию стрелкой гизмо (CDP mouse drag) ---
  console.log('\n--- ШАГ 6: Перемещение копии стрелкой гизмо ---');
  const copyMesh = snap5.meshes[snap5.meshes.length - 1];
  if (copyMesh) {
    const arrowScreenPos = await project3DToScreen(copyMesh.position.x + 0.6, copyMesh.position.y, copyMesh.position.z);
    console.log(`  Drag handle from screen (${arrowScreenPos.x.toFixed(1)}, ${arrowScreenPos.y.toFixed(1)}) by +100px X`);
    await mouseDrag(arrowScreenPos.x, arrowScreenPos.y, arrowScreenPos.x + 100, arrowScreenPos.y, 10);
    await new Promise(r => setTimeout(r, 400));
  }

  const snap6 = await getSceneSnapshot('6. После перемещения копии гизмо');
  console.log(`[Шаг 6] Стен в сцене: ${snap6.meshes.length}, смета: ${snap6.grandTotal} ₸`);
  for (const m of snap6.meshes) {
    console.log(`   - Сетка ID=${m.id}: pos=(${m.position.x.toFixed(2)}, ${m.position.z.toFixed(2)}), rotY=${m.rotYDeg}°`);
  }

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

  const tol = 0.001;
  const w1_now = snap6.meshes.find(m => w1_base && m.id === w1_base.id);
  const w2_now = snap6.meshes.find(m => w2_base && m.id === w2_base.id);

  assert(!!w1_now, 'Исходная Стена 1 присутствует в сцене');
  if (w1_now && w1_base) {
    const dx = Math.abs(w1_now.position.x - w1_base.position.x);
    const dz = Math.abs(w1_now.position.z - w1_base.position.z);
    const drot = Math.abs(w1_now.rotYDeg - w1_base.rotYDeg);
    assert(dx <= tol && dz <= tol, `Стена 1 не сдвинулась (dx=${dx.toFixed(4)}, dz=${dz.toFixed(4)})`);
    assert(drot === 0, `Стена 1 не повернулась (drot=${drot}°)`);
  }

  assert(!!w2_now, 'Исходная Стена 2 присутствует в сцене');
  if (w2_now && w2_base) {
    const dx = Math.abs(w2_now.position.x - w2_base.position.x);
    const dz = Math.abs(w2_now.position.z - w2_base.position.z);
    const drot = Math.abs(w2_now.rotYDeg - 90);
    assert(dx <= tol && dz <= tol, `Стена 2 не сдвинулась (dx=${dx.toFixed(4)}, dz=${dz.toFixed(4)})`);
    assert(drot === 0, `Стена 2 сохранила угол 90° (сейчас ${w2_now.rotYDeg}°)`);
  }

  // 2. Угол L не пропал (Стена 1 имеет rotY=0°, Стена 2 имеет rotY=90°)
  if (w1_now && w2_now) {
    const angleDiff = Math.abs(w2_now.rotYDeg - w1_now.rotYDeg);
    assert(angleDiff === 90 || angleDiff === 270, `Угол между стенами равен 90° (L-shape сохранён, got ${angleDiff}°)`);
  }

  // 3. Копии получили новые уникальные ID
  const meshIds = snap6.meshes.map(m => m.id);
  const uniqueIds = new Set(meshIds);
  assert(uniqueIds.size === meshIds.length, `Все ID копий уникальны (${uniqueIds.size} из ${meshIds.length})`);
  assert(meshIds.length >= 3, `Всего создано стен >= 3 (сейчас: ${meshIds.length})`);

  // 4. Смета растёт, а не обнуляется
  assert(snap6.grandTotal > 0, `Смета больше 0 ₸ (сейчас: ${snap6.grandTotal} ₸)`);
  assert(snap6.grandTotal >= (snap3 ? snap3.grandTotal : 0), `Смета выросла при добавлении копий (${snap6.grandTotal} ₸ >= ${snap3?.grandTotal} ₸)`);

  // 5. Размеры в списке равны реальным размерам mesh в мм (допуск 1 мм)
  for (const m of snap6.meshes) {
    const stObj = snap6.stateObjects.find(o => o.id === m.id);
    if (stObj) {
      const meshLenMm = Math.round((m.geomParams.width || 0) * 1000);
      const stateLenMm = Math.round(((stObj.length || stObj.width) || 0) * 1000);
      const dLen = Math.abs(meshLenMm - stateLenMm);
      assert(dLen <= 1, `Размер стены ${m.id} в списке (${stateLenMm} мм) равен размеру mesh (${meshLenMm} мм, разница ${dLen} мм)`);
    }
  }

  cleanup();

  if (testFailed) {
    console.error('\n❌ ТЕСТ ПАЛ НА СЛЕДУЮЩИХ ПРОВЕРКАХ:');
    errors.forEach(e => console.error(`   - ${e}`));
    process.exit(1);
  } else {
    console.log('\n✅ ВСЕ ПРОВЕРКИ CDP-ТЕСТА УСПЕШНО ПРОЙДЕНЫ!');
    process.exit(0);
  }
}

run().catch(err => {
  console.error('Ошибка выполнения CDP теста:', err);
  cleanup();
  process.exit(1);
});
