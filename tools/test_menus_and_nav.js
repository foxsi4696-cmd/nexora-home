const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = 9285;
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-menus-test-' + Date.now();

async function main() {
  console.log('=== TEST: Main Nav Button & Separate Non-overlapping Menus ===\n');

  const edgeProc = spawn(EDGE_PATH, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    `--user-data-dir=${USER_DATA_DIR}`,
    'http://127.0.0.1:8080/'
  ]);

  function cleanup() {
    if (edgeProc && edgeProc.pid) {
      try { process.kill(edgeProc.pid); } catch (e) {}
    }
  }
  process.on('exit', cleanup);

  try {
    let wsUrl = null;
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 400));
      try {
        wsUrl = await new Promise((resolve, reject) => {
          http.get(`http://127.0.0.1:${PORT}/json`, (res) => {
            let data = ''; res.on('data', d => data += d);
            res.on('end', () => {
              const tabs = JSON.parse(data);
              const tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes('8080')) || tabs[0];
              if (tab && tab.webSocketDebuggerUrl) resolve(tab.webSocketDebuggerUrl);
              else reject(new Error('no tab'));
            });
          }).on('error', reject);
        });
        if (wsUrl) break;
      } catch (e) {}
    }

    const ws = new WebSocket(wsUrl);
    await new Promise(r => ws.on('open', r));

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

    async function evalCode(expr) {
      const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails));
      return res.result ? res.result.value : undefined;
    }

    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 400));
      if (await evalCode('typeof window.place3DObject === "function"')) break;
    }

    // Baseline estimate check
    const est = await evalCode(`(window.store.getState().estimate.summary || {}).grandTotal`);
    if (est !== 66120000) throw new Error(`Estimate changed: ${est}`);
    console.log(`✅ Baseline Villa estimate: 66 120 000 ₸`);

    // Test on Samsung Compact (360x640)
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
    await evalCode('window.dispatchEvent(new Event("resize"))');
    await new Promise(r => setTimeout(r, 400));

    // 1. Check navigation bar buttons
    const navButtons = await evalCode(`
      (function() {
        const btns = Array.from(document.querySelectorAll('aside.nav-rail .rail-btn')).filter(b => {
          return window.getComputedStyle(b).display !== 'none';
        }).map(b => ({
          id: b.id,
          text: b.innerText.trim(),
          width: Math.round(b.getBoundingClientRect().width),
          height: Math.round(b.getBoundingClientRect().height),
          left: Math.round(b.getBoundingClientRect().left)
        }));
        return btns;
      })()
    `);
    console.log('Mobile Nav Buttons:', navButtons);
    const hasProject = navButtons.find(b => b.id === 'rail-btn-project');
    const has3D = navButtons.find(b => b.id === 'rail-btn-3d');
    if (!hasProject || !has3D) {
      throw new Error('Missing Главная or 3D Дом button in nav');
    }
    if (hasProject.left >= has3D.left) {
      throw new Error('Главная must be located to the left of 3D Дом');
    }
    console.log(`✅ "Главная" (${hasProject.text}) is visible next to "3D Дом" (${has3D.text}) in bottom bar`);

    // 2. Test Camera menu open -> Palette must be closed
    await evalCode(`document.getElementById('btn-mobile-camera-toggle').click()`);
    await new Promise(r => setTimeout(r, 200));

    const check1 = await evalCode(`
      (function() {
        const cam = document.getElementById('mobile-camera-menu');
        const pal = document.getElementById('mobile-palette-menu');
        const camOpen = window.getComputedStyle(cam).display !== 'none';
        const palOpen = window.getComputedStyle(pal).display !== 'none';
        return { camOpen, palOpen };
      })()
    `);
    console.log('After Camera Click:', check1);
    if (!check1.camOpen || check1.palOpen) {
      throw new Error(`Exclusive menu failed on camera click: ${JSON.stringify(check1)}`);
    }
    console.log('✅ Camera menu is OPEN and Palette menu is CLOSED');

    // 3. Test Palette menu open -> Camera must be closed
    await evalCode(`document.getElementById('btn-mobile-palette-toggle').click()`);
    await new Promise(r => setTimeout(r, 200));

    const check2 = await evalCode(`
      (function() {
        const cam = document.getElementById('mobile-camera-menu');
        const pal = document.getElementById('mobile-palette-menu');
        const camOpen = window.getComputedStyle(cam).display !== 'none';
        const palOpen = window.getComputedStyle(pal).display !== 'none';
        return { camOpen, palOpen };
      })()
    `);
    console.log('After Palette Click:', check2);
    if (check2.camOpen || !check2.palOpen) {
      throw new Error(`Exclusive menu failed on palette click: ${JSON.stringify(check2)}`);
    }
    console.log('✅ Palette menu is OPEN and Camera menu is CLOSED');

    // 4. Test clicking outside closes both
    await evalCode(`document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`);
    await new Promise(r => setTimeout(r, 200));

    const check3 = await evalCode(`
      (function() {
        const cam = document.getElementById('mobile-camera-menu');
        const pal = document.getElementById('mobile-palette-menu');
        const camOpen = window.getComputedStyle(cam).display !== 'none';
        const palOpen = window.getComputedStyle(pal).display !== 'none';
        return { camOpen, palOpen };
      })()
    `);
    console.log('After Outside Pointerdown:', check3);
    if (check3.camOpen || check3.palOpen) {
      throw new Error(`Outside click close failed: ${JSON.stringify(check3)}`);
    }
    console.log('✅ Outside tap successfully closed all menus');

    console.log('\n🎉 ALL CHECKS PASSED 100%!');
    try { await send('Browser.close'); } catch (e) {}
    ws.close();
    cleanup();
    process.exit(0);
  } finally {
    cleanup();
  }
}

main().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
