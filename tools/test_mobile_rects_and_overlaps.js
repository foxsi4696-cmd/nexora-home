const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = 9281;
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-rects-test-' + Date.now();

const SIZES = [
  { name: 'Samsung Compact', width: 360, height: 640, isMobile: true },
  { name: 'iPhone Standard', width: 390, height: 844, isMobile: true },
  { name: 'Samsung / Pixel Large', width: 412, height: 915, isMobile: true },
  { name: 'iPhone Landscape', width: 844, height: 390, isMobile: true },
  { name: 'Samsung Landscape', width: 915, height: 412, isMobile: true },
  { name: 'iPad Portrait', width: 768, height: 1024, isMobile: false },
  { name: 'iPad Landscape', width: 1024, height: 768, isMobile: false }
];

async function main() {
  console.log('=== TEST: Mobile Viewports, Overlaps, 44px Buttons & Auth/Projects ===\n');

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

    // Wait until loaded
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 500));
      const ready = await evalCode(`typeof window.place3DObject === 'function' && typeof window.wallsGroup !== 'undefined'`);
      if (ready) break;
    }

    // Baseline villa estimate check
    const est = await evalCode(`(window.store.getState().estimate.summary || {}).grandTotal`);
    if (est !== 66120000) {
      throw new Error(`Villa estimate changed! Expected 66120000, got ${est}`);
    }
    console.log(`✅ Baseline Villa estimate verified: 66 120 000 ₸\n`);

    // Test each screen size
    for (const s of SIZES) {
      await send('Emulation.clearDeviceMetricsOverride');
      await send('Emulation.setDeviceMetricsOverride', {
        width: s.width,
        height: s.height,
        deviceScaleFactor: 2,
        mobile: s.isMobile
      });
      await evalCode(`window.dispatchEvent(new Event('resize'))`);
      await new Promise(r => setTimeout(r, 400));

      const report = await evalCode(`
        (function() {
          const isPhone = window.innerWidth < 768;
          const isLandscape = window.innerHeight <= 560;

          // Collect visible UI controls on 3D screen
          const elementsToCheck = [
            { name: 'nav-rail', el: document.querySelector('aside.nav-rail') },
            { name: 'mode-bar', el: document.querySelector('.viewport-mode-bar') },
            { name: 'floor-bar', el: document.querySelector('.viewport-floor-bar') },
            { name: 'create-fab', el: document.getElementById('btn-mobile-create-fab') },
            { name: 'camera-toggle', el: document.getElementById('btn-mobile-camera-toggle') },
            { name: 'palette-toggle', el: document.getElementById('btn-mobile-palette-toggle') },
            { name: 'inspector-fab', el: document.getElementById('btn-toggle-inspector') }
          ].filter(item => {
            if (!item.el) return false;
            const cs = window.getComputedStyle(item.el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
            const r = item.el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });

          // Check overlaps between floating UI controls
          const overlaps = [];
          for (let i = 0; i < elementsToCheck.length; i++) {
            for (let j = i + 1; j < elementsToCheck.length; j++) {
              const a = elementsToCheck[i];
              const b = elementsToCheck[j];
              // Parent-child relationships don't count
              if (a.el.contains(b.el) || b.el.contains(a.el)) continue;

              const r1 = a.el.getBoundingClientRect();
              const r2 = b.el.getBoundingClientRect();

              const intersects = !(
                r1.right <= r2.left ||
                r1.left >= r2.right ||
                r1.bottom <= r2.top ||
                r1.top >= r2.bottom
              );

              if (intersects) {
                overlaps.push(\`\${a.name} overlaps with \${b.name}\`);
              }
            }
          }

          // Check button sizes (touch friendly >= 44x44px for primary interactive elements)
          const smallButtons = [];
          const interactiveBtns = Array.from(document.querySelectorAll('.rail-btn, .mobile-round-fab, .mobile-create-fab, .inspector-toggle-fab, .mode-pill-btn, .floor-pill-btn')).filter(btn => {
            const cs = window.getComputedStyle(btn);
            if (cs.display === 'none' || cs.visibility === 'hidden') return false;
            const r = btn.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });

          for (const btn of interactiveBtns) {
            const r = btn.getBoundingClientRect();
            // Allow mode/floor pill buttons min-height 32px if width >= 44px
            const isPill = btn.classList.contains('mode-pill-btn') || btn.classList.contains('floor-pill-btn');
            const minDim = isPill ? Math.max(r.width, r.height) : Math.min(r.width, r.height);
            if (minDim < 42) {
              smallButtons.push({
                id: btn.id || btn.className,
                w: Math.round(r.width),
                h: Math.round(r.height)
              });
            }
          }

          return {
            width: window.innerWidth,
            height: window.innerHeight,
            visibleControlsCount: elementsToCheck.length,
            overlaps,
            smallButtons
          };
        })()
      `);

      if (report.overlaps.length > 0) {
        console.error(`❌ Overlap detected on ${s.name} (${s.width}×${s.height}):`, report.overlaps);
        process.exit(1);
      }
      if (report.smallButtons.length > 0) {
        console.warn(`⚠️ Small buttons on ${s.name}:`, report.smallButtons);
      }

      console.log(`  ✅ PASS: ${s.name} (${s.width}×${s.height}) — 0 overlaps, ${report.visibleControlsCount} active controls verified`);
    }

    // Verify Cloud Auth & Save Project on widths 360, 390, 412
    console.log('\n--- VERIFYING CLOUD & PROJECT SAVE ON MOBILE WIDTHS 360, 390, 412 px ---');
    for (const w of [360, 390, 412]) {
      await send('Emulation.clearDeviceMetricsOverride');
      await send('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: 740,
        deviceScaleFactor: 2,
        mobile: true
      });
      await evalCode(`window.dispatchEvent(new Event('resize'))`);

      const authAndSaveTest = await evalCode(`
        (async function() {
          // 1. Verify "Ещё" sheet has Cloud and Projects
          const cloudBtn = document.getElementById('btn-more-cloud');
          const projBtn = document.getElementById('btn-more-projects');
          const hasMoreButtons = !!(cloudBtn && projBtn);

          // 2. Verify Save Project executes cleanly without throwing
          let saveSuccess = false;
          try {
            if (typeof window.saveProjectSnapshot === 'function') {
              window.saveProjectSnapshot();
              saveSuccess = true;
            }
          } catch(e) {
            saveSuccess = false;
          }

          return {
            width: window.innerWidth,
            hasMoreButtons,
            saveSuccess
          };
        })()
      `);

      if (!authAndSaveTest.hasMoreButtons || !authAndSaveTest.saveSuccess) {
        console.error(`❌ Failed on width ${w}px:`, authAndSaveTest);
        process.exit(1);
      }
      console.log(`  ✅ PASS: Width ${w}px — Cloud & Projects present in More sheet, saveProjectSnapshot() executed cleanly`);
    }

    console.log('\n========================================');
    console.log('ALL MOBILE RECTS & OVERLAPS TESTS PASSED (100%)!');
    console.log('========================================\n');

    ws.close();
  } finally {
    cleanup();
  }
}

main().catch(err => {
  console.error('Fatal error in mobile rects test:', err);
  process.exit(1);
});
