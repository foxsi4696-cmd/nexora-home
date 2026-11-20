/**
 * tools/test_cloud_button.js
 *
 * РЕГРЕССИОННЫЙ ТЕСТ: Проверка кнопки «Облако» в шапке (Task 4).
 * Должна быть РОВНО ОДНА кнопка #btn-header-cloud в DOM.
 * Никаких дублирующих кнопок с облачной синхронизацией не должно быть.
 * Проверка через реальный CDP (без прямых вызовов функций).
 */

const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const fs = require('fs');

const PORT = 9277;
const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-test-cloud-' + Date.now();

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

async function main() {
  console.log('=== РЕГРЕССИОННЫЙ ТЕСТ: КНОПКА «ОБЛАКО» В ШАПКЕ (Task 4) ===');

  edgeProc = spawn(edgePath, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${USER_DATA_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--headless=new',
    '--window-size=1600,1000'
  ]);

  let wsUrl = null;
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 500));
    try {
      wsUrl = await new Promise((res, rej) => {
        http.get(`http://127.0.0.1:${PORT}/json/list`, r => {
          let d = ''; r.on('data', c => d += c);
          r.on('end', () => {
            try {
              const list = JSON.parse(d);
              const p = list.find(t => t.type === 'page');
              res(p ? p.webSocketDebuggerUrl : null);
            } catch (e) { rej(e); }
          });
        }).on('error', rej);
      });
      if (wsUrl) break;
    } catch (e) {}
  }

  if (!wsUrl) throw new Error('Could not connect to Edge via CDP');

  ws = new WebSocket(wsUrl);
  await new Promise(r => ws.on('open', r));

  await send('Page.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:8080/' });
  await new Promise(r => setTimeout(r, 2500));

  let passed = 0;
  let failed = 0;

  function check(cond, msg) {
    if (cond) {
      console.log(`  ✅ PASS: ${msg}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${msg}`);
      failed++;
    }
  }

  // 1. Проверяем количество элементов #btn-header-cloud в DOM
  const countRes = await send('Runtime.evaluate', {
    expression: `document.querySelectorAll('#btn-header-cloud').length`,
    returnByValue: true
  });
  const count = countRes.result.value;
  check(count === 1, `Ровно одна кнопка #btn-header-cloud в DOM (найдено: ${count})`);

  // 2. Проверяем видимость кнопки #btn-header-cloud
  const visRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const btn = document.querySelector('#btn-header-cloud');
      if (!btn) return { found: false };
      const rect = btn.getBoundingClientRect();
      const style = window.getComputedStyle(btn);
      return {
        found: true,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        visible: rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden'
      };
    })()`,
    returnByValue: true
  });
  const vis = visRes.result.value;
  check(vis.found && vis.visible, `Кнопка #btn-header-cloud отображается корректно (${vis.width}×${vis.height}px)`);

  // 3. Проверяем, что в шапке (header) нет других кнопок облачной синхронизации
  const headerDups = await send('Runtime.evaluate', {
    expression: `(() => {
      const header = document.querySelector('header, .app-header, nav, #top-bar') || document.body;
      const cloudBtns = Array.from(header.querySelectorAll('button, a')).filter(el => {
        const txt = (el.textContent || '').trim().toLowerCase();
        const id = el.id || '';
        return (id.includes('cloud') || txt.includes('облако')) && id !== 'btn-header-cloud';
      });
      return cloudBtns.map(b => ({ id: b.id, text: (b.textContent || '').trim() }));
    })()`,
    returnByValue: true
  });
  const extraBtns = headerDups.result.value || [];
  check(extraBtns.length === 0, `В шапке отсутствуют дублирующие кнопки облака (найдено лишних: ${extraBtns.length})`);

  // 4. Проверяем, что в nexora-supabase виджет обновляет существующую кнопку, а не создаёт вторую
  const widgetRes = await send('Runtime.evaluate', {
    expression: `(() => {
      if (window.NexoraSupabase && typeof window.NexoraSupabase.updateHeaderWidget === 'function') {
        window.NexoraSupabase.updateHeaderWidget();
      }
      return document.querySelectorAll('#btn-header-cloud').length;
    })()`,
    returnByValue: true
  });
  check(widgetRes.result.value === 1, `После updateHeaderWidget() остаётся ровно одна кнопка #btn-header-cloud (найдено: ${widgetRes.result.value})`);

  console.log('\n========================================');
  console.log(`ИТОГ ТЕСТА КНОПКИ ОБЛАКА: ${passed} прошли, ${failed} упали`);
  console.log('========================================');

  cleanup();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('Ошибка в тесте кнопки облака:', err);
  cleanup();
  process.exit(1);
});
