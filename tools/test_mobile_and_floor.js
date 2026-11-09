/**
 * tools/test_mobile_and_floor.js
 */

const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = 9279;
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-mobile-test-' + Date.now();

let testsPassed = 0;
let testsFailed = 0;

function pass(name, detail = '') {
  testsPassed++;
  console.log(`  ✅ PASS: ${name}${detail ? ' — ' + detail : ''}`);
}

function fail(name, reason) {
  testsFailed++;
  console.error(`  ❌ FAIL: ${name} — ${reason}`);
}

async function main() {
  console.log('=== STARTING TEST: Mobile/Tablet UX & Floor Transparency ===\n');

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
      await new Promise(r => setTimeout(r, 500));
      try {
        wsUrl = await new Promise((resolve, reject) => {
          http.get(`http://127.0.0.1:${PORT}/json`, (res) => {
            let data = '';
            res.on('data', d => data += d);
            res.on('end', () => {
              const tabs = JSON.parse(data);
              const tab = tabs.find(t => t.type === 'page') || tabs[0];
              if (tab && tab.webSocketDebuggerUrl) resolve(tab.webSocketDebuggerUrl);
              else reject(new Error('no tab'));
            });
          }).on('error', reject);
        });
        if (wsUrl) break;
      } catch (e) {}
    }

    if (!wsUrl) throw new Error('Cannot connect to CDP on ' + PORT);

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

    // Wait until loaded
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 500));
      const ready = await evalCode(`typeof window.place3DObject === 'function' && typeof window.wallsGroup !== 'undefined'`);
      if (ready) break;
    }

    console.log('--- TEST 1: Baseline Villa Estimate Check (66 120 000 ₸) ---');
    const estRes = await evalCode(`
      (function() {
        const st = window.store.getState();
        const est = st.estimate || {};
        const grandTotal = est.summary ? est.summary.grandTotal : (est.grandTotal || 0);
        return {
          grandTotal: grandTotal,
          target: 66120000
        };
      })()
    `);

    if (estRes.grandTotal === 66120000) {
      pass('Default Villa estimate is exactly 66 120 000 ₸ unchanged');
    } else {
      fail('Villa estimate mismatch', `Expected 66120000 but got ${estRes.grandTotal}`);
    }

    console.log('\n--- TEST 2: Floor Creation & Non-Transparency ---');
    const floorCreationRes = await evalCode(`
      (function() {
        window.place3DObject('floor', 3, 3);
        const objs = window.store.getState().objects;
        const newObj = objs[objs.length - 1];
        const mesh = window.wallsGroup.children.find(c => c.userData && c.userData.objectId === newObj.id);
        if (!mesh) return { error: 'mesh not found' };

        mesh.geometry.computeVertexNormals();
        const normY = mesh.geometry.attributes.normal.array[1];
        const m = mesh.material;

        return {
          meshFound: true,
          transparent: m.transparent,
          opacity: m.opacity,
          side: m.side,
          doubleSideConst: THREE.DoubleSide,
          normalY: normY,
          elevationY: mesh.position.y
        };
      })()
    `);

    if (floorCreationRes.meshFound && 
        floorCreationRes.transparent === false && 
        floorCreationRes.opacity === 1.0 && 
        floorCreationRes.side === floorCreationRes.doubleSideConst && 
        floorCreationRes.normalY > 0.9) {
      pass('Floor created opaque with DoubleSide and upward normals', `opacity=${floorCreationRes.opacity}, normalY=${floorCreationRes.normalY}, side=DoubleSide`);
    } else {
      fail('Floor creation failed transparency/normals check', JSON.stringify(floorCreationRes));
    }

    console.log('\n--- TEST 3: Floor Material Change & Non-Transparency ---');
    const matChangeRes = await evalCode(`
      (function() {
        const objs = window.store.getState().objects;
        const newObj = objs[objs.length - 1];
        const mesh = window.wallsGroup.children.find(c => c.userData && c.userData.objectId === newObj.id);
        if (!mesh) return { error: 'mesh not found' };

        window.selectCustomObject(mesh);
        window.applyMaterialToObject('mat_marble_calacatta');

        const updatedMesh = window.wallsGroup.children.find(c => c.userData && c.userData.objectId === newObj.id);
        const m = updatedMesh.material;

        return {
          transparent: m.transparent,
          opacity: m.opacity,
          side: m.side,
          doubleSideConst: THREE.DoubleSide,
          matName: m.name,
          needsUpdate: m.needsUpdate
        };
      })()
    `);

    if (matChangeRes.transparent === false && 
        matChangeRes.opacity === 1.0 && 
        matChangeRes.side === matChangeRes.doubleSideConst) {
      pass('Floor material changed to marble and remained 100% opaque', `transparent=${matChangeRes.transparent}, opacity=${matChangeRes.opacity}, mat=${matChangeRes.matName}`);
    } else {
      fail('Floor material change remained transparent', JSON.stringify(matChangeRes));
    }

    console.log('\n--- TEST 4: Tablet Layout (768×1024 iPad Portrait) ---');
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 768,
      height: 1024,
      deviceScaleFactor: 1,
      mobile: false
    });
    await evalCode(`window.dispatchEvent(new Event('resize'))`);
    await new Promise(r => setTimeout(r, 600));

    const tabletRes = await evalCode(`
      (function() {
        const fab = document.querySelector('.inspector-toggle-fab');
        const isFabVisible = fab ? window.getComputedStyle(fab).display !== 'none' : false;
        const gizmoBtns = Array.from(document.querySelectorAll('.gizmo-tool-btn')).map(b => {
          const r = b.getBoundingClientRect();
          return { id: b.id, w: Math.round(r.width), h: Math.round(r.height) };
        });

        return {
          innerWidth: window.innerWidth,
          fabVisible: isFabVisible,
          gizmoBtns
        };
      })()
    `);

    const gizmoTouchFriendly = tabletRes.gizmoBtns.every(b => b.w >= 44 && b.h >= 44);
    if (tabletRes.fabVisible) {
      pass('Tablet mode correctly displays drawer FAB');
    } else {
      fail('Tablet FAB not visible', JSON.stringify(tabletRes));
    }

    if (gizmoTouchFriendly) {
      pass('All gizmo tools touch-friendly on tablet (≥44×44px)');
    } else {
      fail('Gizmo buttons too small on tablet', JSON.stringify(tabletRes.gizmoBtns));
    }

    console.log('\n--- TEST 5: Mobile Phone Layout (375×667 iPhone SE) ---');
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 667,
      deviceScaleFactor: 2,
      mobile: true
    });
    await evalCode(`window.dispatchEvent(new Event('resize'))`);
    await new Promise(r => setTimeout(r, 600));

    const mobileRes = await evalCode(`
      (function() {
        const rail = document.querySelector('aside.nav-rail');
        const railRect = rail ? rail.getBoundingClientRect() : null;
        const fab = document.querySelector('.inspector-toggle-fab');
        const fabRect = fab ? fab.getBoundingClientRect() : null;
        const railBtns = Array.from(document.querySelectorAll('.rail-btn')).filter(b => {
          const style = window.getComputedStyle(b);
          return style.display !== 'none' && style.visibility !== 'hidden';
        }).map(b => {
          const r = b.getBoundingClientRect();
          return { id: b.id, w: Math.round(r.width), h: Math.round(r.height) };
        });

        return {
          innerWidth: window.innerWidth,
          railFixedBottom: railRect ? (railRect.bottom >= 660 && railRect.top >= 600) : false,
          railWidth: railRect ? Math.round(railRect.width) : 0,
          fabVisible: fab ? window.getComputedStyle(fab).display !== 'none' : false,
          fabMinSize: fabRect ? (fabRect.width >= 44 && fabRect.height >= 44) : false,
          railBtns
        };
      })()
    `);

    const railButtonsTouchFriendly = mobileRes.railBtns.every(b => b.h >= 44);
    if (mobileRes.railFixedBottom && mobileRes.railWidth >= 370) {
      pass('Bottom navigation bar correctly placed at screen bottom on phone', `width=${mobileRes.railWidth}px`);
    } else {
      fail('Bottom navigation bar misplaced on mobile', JSON.stringify(mobileRes));
    }

    if (mobileRes.fabVisible && mobileRes.fabMinSize) {
      pass('Inspector FAB button comfortably visible with touch target ≥ 44×44px');
    } else {
      fail('Inspector FAB button check failed', JSON.stringify(mobileRes));
    }

    if (railButtonsTouchFriendly) {
      pass('All navigation buttons satisfy ≥44px height requirement for mobile fingers');
    } else {
      fail('Navigation buttons too small for touch', JSON.stringify(mobileRes.railBtns));
    }

    try { ws.send(JSON.stringify({ id: 999999, method: 'Browser.close' })); } catch (e) {}
    ws.close();
  } finally {
    cleanup();
  }

  console.log(`\n========================================`);
  console.log(`RESULTS: ${testsPassed} passed, ${testsFailed} failed`);
  console.log(`========================================\n`);

  if (testsFailed > 0) process.exit(1);
  process.exit(0);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
