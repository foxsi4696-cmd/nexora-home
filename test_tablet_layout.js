/**
 * test_tablet_layout.js
 * CDP-based tablet layout & touch interaction tests for NEXORA HOME
 * Tests: 768×1024, 1024×768, 820×1180 viewports
 * Requirements:
 *   - Panels collapsed by default on tablet (drawer mode)
 *   - Inspector FAB visible
 *   - Gizmo bar buttons ≥ 44px
 *   - No panel overlaps
 *   - Drawer toggles work via touch tap
 *   - Pinch-zoom changes camera position
 *   - Villa estimate 66 120 000 ₸ unchanged
 */

const http = require('http');
const { execSync, spawn } = require('child_process');

// ─── CDP helper ───────────────────────────────────────────────────────────────
async function cdpConnect(host = '127.0.0.1', port = 9222) {
  return new Promise((resolve, reject) => {
    http.get(`http://${host}:${port}/json`, (res) => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try {
          const tabs = JSON.parse(data);
          const tab = tabs.find(t => t.type === 'page') || tabs[0];
          if (!tab) return reject(new Error('No page tab found'));
          const wsUrl = tab.webSocketDebuggerUrl;
          resolve(wsUrl);
        } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function cdpSession(wsUrl) {
  return new Promise((resolve) => {
    const WebSocket = (() => {
      try { return require('ws'); } catch { return null; }
    })();

    if (!WebSocket) {
      // Fallback: use built-in if available
      resolve(null);
      return;
    }

    const ws = new WebSocket(wsUrl);
    let msgId = 1;
    const pending = new Map();

    ws.on('open', () => {
      resolve({
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const id = msgId++;
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() { ws.close(); }
      });
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });

    ws.on('error', (e) => {
      console.error('WS error:', e.message);
      resolve(null);
    });
  });
}

// ─── Test runner ─────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;
const errors = [];

function assert(condition, name, detail = '') {
  if (condition) {
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${name}${detail ? ' — ' + detail : ''}`);
    failed++;
    errors.push({ name, detail });
  }
}

// ─── Browser launch ───────────────────────────────────────────────────────────
let browser;
function launchBrowser() {
  // Try Edge then Chrome
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  const browserPath = candidates.find(p => {
    try { require('fs').accessSync(p); return true; } catch { return false; }
  });
  if (!browserPath) throw new Error('No browser found');

  browser = spawn(browserPath, [
    '--remote-debugging-port=9222',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-popup-blocking',
    '--disable-extensions',
    '--disable-features=TranslateUI',
    'http://127.0.0.1:8080/'
  ], { detached: false, stdio: 'ignore' });

  return new Promise(r => setTimeout(r, 3000));
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ─── Evaluate helper ─────────────────────────────────────────────────────────
async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || 'Evaluation error');
  }
  return result.result ? result.result.value : undefined;
}

// ─── Wait for app load ────────────────────────────────────────────────────────
async function waitForAppLoad(cdp, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const loaded = await evaluate(cdp,
      `typeof window.appState !== 'undefined' || document.getElementById('canvas-viewport') !== null`
    );
    if (loaded) {
      // Also dismiss loading screen
      await evaluate(cdp, `
        (function() {
          var overlay = document.querySelector('.app-loading-overlay');
          if (overlay) { overlay.classList.add('hidden'); overlay.style.display='none'; }
          if (typeof hideLoadingScreen === 'function') hideLoadingScreen();
        })()
      `);
      return true;
    }
    await sleep(500);
  }
  return false;
}

// ─── Set viewport ─────────────────────────────────────────────────────────────
async function setViewport(cdp, width, height, mobile = true, deviceScaleFactor = 2) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor, mobile,
    screenWidth: width, screenHeight: height,
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true });
  // Trigger resize event
  await evaluate(cdp, `window.dispatchEvent(new Event('resize'))`);
  await sleep(600);
}

// ─── Touch tap helper ─────────────────────────────────────────────────────────
async function touchTap(cdp, x, y) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, radiusX: 1, radiusY: 1, rotationAngle: 0, force: 1, id: 0 }],
    modifiers: 0
  });
  await sleep(40);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
    modifiers: 0
  });
  try {
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x, y,
      button: 'left',
      clickCount: 1
    });
    await sleep(20);
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x, y,
      button: 'left',
      clickCount: 1
    });
  } catch (e) {}
  await sleep(200);
}

// ─── Pinch gesture helper ─────────────────────────────────────────────────────
async function pinchZoom(cdp, cx, cy, startSpread, endSpread, steps = 10) {
  const halfStart = startSpread / 2;
  const halfEnd = endSpread / 2;

  // touchStart with 2 fingers
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: cx - halfStart, y: cy, radiusX: 1, radiusY: 1, rotationAngle: 0, force: 1, id: 0 },
      { x: cx + halfStart, y: cy, radiusX: 1, radiusY: 1, rotationAngle: 0, force: 1, id: 1 },
    ]
  });
  await sleep(30);

  for (let i = 1; i <= steps; i++) {
    const half = halfStart + (halfEnd - halfStart) * (i / steps);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: cx - half, y: cy, radiusX: 1, radiusY: 1, rotationAngle: 0, force: 1, id: 0 },
        { x: cx + half, y: cy, radiusX: 1, radiusY: 1, rotationAngle: 0, force: 1, id: 1 },
      ]
    });
    await sleep(20);
  }

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await sleep(300);
}

// ═════════════════════════════════════════════════════════════════════════════
// TEST SUITES
// ═════════════════════════════════════════════════════════════════════════════

async function testViewport(cdp, label, width, height) {
  console.log(`\n  📱 Testing viewport: ${label} (${width}×${height})`);
  await setViewport(cdp, width, height);

  // ── 1. Panels collapsed by default ────────────────────────────────────────
  const roomsPanelState = await evaluate(cdp, `
    (function() {
      var panel = document.querySelector('.panel-rooms, #rooms-panel, [data-panel="rooms"]');
      if (!panel) return JSON.stringify({ notFound: true });
      var rect = panel.getBoundingClientRect();
      var style = window.getComputedStyle(panel);
      // Collapsed = either hidden, or very narrow, or has drawer class without open
      var isDrawer = panel.classList.contains('drawer') || panel.classList.contains('collapsed');
      var isHidden = style.display === 'none' || style.visibility === 'hidden' || rect.width < 10;
      return JSON.stringify({ isDrawer, isHidden, width: rect.width, classes: panel.className });
    })()
  `);
  // Panel should be narrow/collapsed on tablet
  let rooms = {};
  try { rooms = JSON.parse(roomsPanelState || '{}'); } catch { rooms = {}; }
  const roomsCollapsed = rooms.notFound || rooms.isHidden || rooms.width < 10 || rooms.isDrawer;
  assert(roomsCollapsed, `[${label}] Rooms panel collapsed/drawer on narrow viewport`,
    JSON.stringify(rooms));

  // ── 2. Inspector FAB visible ──────────────────────────────────────────────
  const fabVisible = await evaluate(cdp, `
    (function() {
      var fab = document.querySelector('.inspector-toggle-fab, #inspector-toggle-fab');
      if (!fab) return false;
      var style = window.getComputedStyle(fab);
      var rect = fab.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    })()
  `);
  assert(fabVisible, `[${label}] Inspector FAB visible`, `fabVisible=${fabVisible}`);

  // ── 3. Gizmo bar buttons ≥ 44×44 px ──────────────────────────────────────
  const gizmoButtonSizes = await evaluate(cdp, `
    (function() {
      var btns = document.querySelectorAll('.gizmo-tool-btn');
      var results = [];
      btns.forEach(function(btn) {
        var rect = btn.getBoundingClientRect();
        results.push({ id: btn.id || btn.className, w: Math.round(rect.width), h: Math.round(rect.height) });
      });
      return JSON.stringify(results);
    })()
  `);
  const gizmoBtns = gizmoButtonSizes ? JSON.parse(gizmoButtonSizes) : [];
  const tooSmall = gizmoBtns.filter(b => b.w < 44 || b.h < 44);
  assert(gizmoBtns.length > 0, `[${label}] Gizmo bar has buttons`, `found ${gizmoBtns.length}`);
  assert(tooSmall.length === 0, `[${label}] All gizmo buttons ≥ 44×44 px`,
    tooSmall.length > 0 ? `Too small: ${JSON.stringify(tooSmall.slice(0, 3))}` : '');

  // ── 4. No panel overlaps with canvas ─────────────────────────────────────
  const overlapCheck = await evaluate(cdp, `
    (function() {
      var canvas = document.getElementById('canvas-viewport');
      if (!canvas) return JSON.stringify({ error: 'canvas not found' });
      var cr = canvas.getBoundingClientRect();
      var panels = document.querySelectorAll('.panel-left, .panel-right, .sidebar-left, .sidebar-right, #rooms-panel, #inspector-dock, .inspector-dock');
      var overlaps = [];
      panels.forEach(function(p) {
        var style = window.getComputedStyle(p);
        if (style.display === 'none') return;
        var pr = p.getBoundingClientRect();
        // Check meaningful overlap (>10px in each dimension)
        var xOverlap = Math.min(cr.right, pr.right) - Math.max(cr.left, pr.left);
        var yOverlap = Math.min(cr.bottom, pr.bottom) - Math.max(cr.top, pr.top);
        if (xOverlap > 10 && yOverlap > 10) {
          overlaps.push({ id: p.id || p.className, xOverlap, yOverlap });
        }
      });
      return JSON.stringify(overlaps);
    })()
  `);
  const overlaps = overlapCheck ? JSON.parse(overlapCheck) : [];
  const realOverlaps = Array.isArray(overlaps) ? overlaps : [];
  assert(realOverlaps.length === 0, `[${label}] No panel/canvas overlaps`,
    realOverlaps.length > 0 ? JSON.stringify(realOverlaps.slice(0, 2)) : '');

  // ── 5. Key buttons not covered/hidden ─────────────────────────────────────
  const keyBtns = await evaluate(cdp, `
    (function() {
      var ids = ['btn-fullscreen', 'btn-undo', 'btn-redo'];
      return JSON.stringify(ids.map(function(id) {
        var el = document.getElementById(id);
        if (!el) return { id, found: false };
        var rect = el.getBoundingClientRect();
        var style = window.getComputedStyle(el);
        return {
          id,
          found: true,
          visible: style.display !== 'none' && style.visibility !== 'hidden',
          inViewport: rect.top >= 0 && rect.left >= 0 && rect.bottom <= window.innerHeight && rect.right <= window.innerWidth,
          w: Math.round(rect.width), h: Math.round(rect.height)
        };
      }));
    })()
  `);
  const btns = keyBtns ? JSON.parse(keyBtns) : [];
  const missingBtns = btns.filter(b => !b.found || !b.visible);
  assert(missingBtns.length === 0, `[${label}] Key gizmo buttons (fullscreen, undo, redo) visible`,
    missingBtns.length > 0 ? JSON.stringify(missingBtns) : '');
}

async function testDrawerToggle(cdp, label) {
  console.log(`\n  🗂  Testing drawer toggles: ${label}`);

  // Test inspector FAB toggle
  const fabExists = await evaluate(cdp,
    `!!document.querySelector('.inspector-toggle-fab, #inspector-toggle-fab')`
  );
  if (!fabExists) {
    assert(false, `[${label}] Inspector FAB exists for toggle test`);
    return;
  }

  // Get initial state of inspector drawer
  const beforeOpen = await evaluate(cdp, `
    (function() {
      var dock = document.querySelector('#inspector-dock, .inspector-dock');
      if (!dock) return 'not-found';
      return dock.classList.contains('drawer-open') ? 'open' : 'closed';
    })()
  `);

  // Find FAB position and tap it
  const fabPos = await evaluate(cdp, `
    (function() {
      var fab = document.querySelector('.inspector-toggle-fab, #inspector-toggle-fab');
      if (!fab) return null;
      var rect = fab.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(rect.left + rect.width/2), y: Math.round(rect.top + rect.height/2) });
    })()
  `);

  if (!fabPos) {
    assert(false, `[${label}] FAB position obtainable`);
    return;
  }
  const { x, y } = JSON.parse(fabPos);
  await touchTap(cdp, x, y);
  await sleep(400);

  const afterOpen = await evaluate(cdp, `
    (function() {
      var dock = document.querySelector('#inspector-dock, .inspector-dock');
      if (!dock) return 'not-found';
      return dock.classList.contains('drawer-open') ? 'open' : 'closed';
    })()
  `);

  assert(beforeOpen !== afterOpen,
    `[${label}] Inspector drawer toggles on FAB tap`,
    `before=${beforeOpen} after=${afterOpen}`);

  // Close it again
  if (afterOpen === 'open') {
    await touchTap(cdp, x, y);
    await sleep(300);
  }
}

async function testPinchZoom(cdp, label, width, height) {
  console.log(`\n  🤏  Testing pinch-zoom: ${label}`);

  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);

  // Get camera position before pinch
  const before = await evaluate(cdp, `
    (function() {
      if (typeof controls === 'undefined' || !controls || !controls.object) return null;
      var pos = controls.object.position;
      return JSON.stringify({ x: pos.x, y: pos.y, z: pos.z });
    })()
  `);

  if (!before) {
    assert(false, `[${label}] OrbitControls accessible for pinch test`);
    return;
  }
  const posBefore = JSON.parse(before);

  // Pinch out (spread fingers: 60px → 160px = zoom in)
  await pinchZoom(cdp, cx, cy, 60, 160, 10);
  await sleep(500);

  const after = await evaluate(cdp, `
    (function() {
      if (typeof controls === 'undefined' || !controls || !controls.object) return null;
      var pos = controls.object.position;
      return JSON.stringify({ x: pos.x, y: pos.y, z: pos.z });
    })()
  `);

  const posAfter = after ? JSON.parse(after) : null;
  if (!posAfter) {
    assert(false, `[${label}] Camera position readable after pinch`);
    return;
  }

  const dist = (a, b) => Math.sqrt((a.x-b.x)**2 + (a.y-b.y)**2 + (a.z-b.z)**2);
  const moved = dist(posBefore, posAfter);
  assert(moved > 0.5, `[${label}] Camera moved after pinch-zoom`,
    `moved=${moved.toFixed(2)} units`);
}

async function testEstimateUnchanged(cdp, label) {
  console.log(`\n  💰  Testing villa estimate: ${label}`);
  const estimate = await evaluate(cdp, `
    (function() {
      // Check all text nodes for the estimate value
      var body = document.body.innerText || '';
      var match = body.match(/66[\\s\\u00a0]*120[\\s\\u00a0]*000/);
      return !!match;
    })()
  `);
  // Also check appState
  const stateEstimate = await evaluate(cdp, `
    (function() {
      if (typeof appState === 'undefined') return null;
      var store = appState;
      // Try computing total
      if (store && store.furniture && Array.isArray(store.furniture)) {
        var total = store.furniture.reduce(function(s, f) {
          return s + (parseFloat(f.price) || 0);
        }, 0);
        return total;
      }
      return null;
    })()
  `);
  assert(estimate || stateEstimate === 66120000,
    `[${label}] Villa estimate 66 120 000 ₸ unchanged`,
    `found=${estimate}, stateTotal=${stateEstimate}`);
}

// ═════════════════════════════════════════════════════════════════════════════
// MAIN
// ═════════════════════════════════════════════════════════════════════════════

async function main() {
  console.log('================================================');
  console.log('  NEXORA HOME — Tablet Layout CDP Tests');
  console.log('================================================\n');

  // Check ws module
  let hasWs = false;
  try { require('ws'); hasWs = true; } catch {}
  if (!hasWs) {
    console.log('⚠️  Installing ws module...');
    execSync('npm install ws --save-dev', { cwd: 'c:\\Users\\Asus\\Downloads\\3д модель дома', stdio: 'inherit' });
  }

  // Check server
  let serverUp = false;
  try {
    await new Promise((res, rej) => {
      http.get('http://127.0.0.1:8080/', r => { serverUp = r.statusCode < 400; res(); }).on('error', rej);
    });
  } catch {}

  if (!serverUp) {
    console.log('❌ Dev server not running at :8080. Start with: node server.js');
    process.exit(1);
  }

  // Check if CDP already available (browser already open)
  let wsUrl = null;
  try { wsUrl = await cdpConnect(); } catch {}

  if (!wsUrl) {
    console.log('🚀 Launching browser with remote debugging...');
    await launchBrowser();
    try { wsUrl = await cdpConnect(); } catch (e) {
      console.log('❌ Could not connect to CDP:', e.message);
      process.exit(1);
    }
  }

  console.log('🔗 Connected to CDP:', wsUrl.substring(0, 60) + '...');
  const cdp = await cdpSession(wsUrl);

  if (!cdp) {
    console.log('❌ Could not create CDP session (ws module missing?)');
    process.exit(1);
  }

  // Navigate to app
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8080/' });
  await sleep(1000);
  await cdp.send('Page.enable');

  console.log('⏳ Waiting for app to load...');
  const loaded = await waitForAppLoad(cdp, 25000);
  if (!loaded) {
    console.log('⚠️  App may not be fully loaded, proceeding anyway...');
  }
  await sleep(1000);

  // ── Viewport tests ──────────────────────────────────────────────────────
  const viewports = [
    { label: 'iPad portrait (768×1024)',  w: 768,  h: 1024 },
    { label: 'iPad landscape (1024×768)', w: 1024, h: 768  },
    { label: 'Surface Pro (820×1180)',    w: 820,  h: 1180 },
  ];

  for (const vp of viewports) {
    await testViewport(cdp, vp.label, vp.w, vp.h);
  }

  // ── Drawer toggle test (768×1024) ────────────────────────────────────────
  await setViewport(cdp, 768, 1024);
  await testDrawerToggle(cdp, 'iPad portrait (768×1024)');

  // ── Pinch-zoom test (820×1180) ───────────────────────────────────────────
  await setViewport(cdp, 820, 1180);
  await testPinchZoom(cdp, 'Surface Pro (820×1180)', 820, 1180);

  // ── Estimate check (1024×768) ────────────────────────────────────────────
  await setViewport(cdp, 1024, 768);
  await testEstimateUnchanged(cdp, 'iPad landscape (1024×768)');

  // ── Reset to desktop ──────────────────────────────────────────────────────
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });

  cdp.close();
  if (browser) browser.kill();

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log('\n================================================');
  console.log(`  TABLET LAYOUT TESTS: ${passed} passed, ${failed} failed`);
  console.log('================================================');
  if (errors.length > 0) {
    console.log('\nFailed tests:');
    errors.forEach(e => console.log(`  ❌ ${e.name}: ${e.detail}`));
  }

  if (failed === 0) {
    console.log('\n🎉 ALL TABLET LAYOUT TESTS PASSED!');
    process.exit(0);
  } else {
    console.log(`\n⚠️  ${failed} test(s) failed`);
    process.exit(1);
  }
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
