const fs = require('fs');
const path = require('path');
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
  console.log('=== TEST: Strict Viewport Bounds, Max 25% Canvas Area, Overlaps & Touch Targets ===\n');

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

    let anyFail = false;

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

      // Test with an object selected to check gizmo bar as well
      await evalCode(`
        (function() {
          var sofa = window.furnitureGroup && window.furnitureGroup.children.find(function(c) { return c.userData && c.userData.id === 'furn_sofa_flexform'; });
          if (sofa && typeof window.attachGizmo === 'function') window.attachGizmo(sofa);
        })()
      `);
      await new Promise(r => setTimeout(r, 200));

      // Capture screenshot into screenshots/mobile/<width>x<height>.png
      const screenshotsDir = path.join(__dirname, '..', 'screenshots', 'mobile');
      if (!fs.existsSync(screenshotsDir)) {
        fs.mkdirSync(screenshotsDir, { recursive: true });
      }
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      if (shot && shot.data) {
        const shotPath = path.join(screenshotsDir, `${s.width}x${s.height}.png`);
        fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
      }

      const report = await evalCode(`
        (function() {
          const W = window.innerWidth;
          const H = window.innerHeight;
          const canvas = document.getElementById('canvas-viewport') || document.querySelector('.viewport-canvas-panel');
          const canvasRect = canvas ? canvas.getBoundingClientRect() : { width: W, height: H };
          const canvasArea = canvasRect.width * canvasRect.height;

          // 1. Check empty button in header
          const firstHeaderBtn = document.querySelector('.header-actions .btn-header');
          let emptyHeaderBtn = false;
          if (firstHeaderBtn && window.getComputedStyle(firstHeaderBtn).display !== 'none') {
            const txt = firstHeaderBtn.innerText.trim();
            const svgs = firstHeaderBtn.querySelectorAll('svg');
            const icons = firstHeaderBtn.querySelectorAll('span:not([style*="display: none"])');
            if (!txt && svgs.length === 0 && icons.length === 0) {
              emptyHeaderBtn = true;
            }
          }

          // 2. Collect all visible floating panels and interactive buttons
          const visibleElements = Array.from(document.querySelectorAll(
            '.viewport-mode-bar, .viewport-floor-bar, .style-presets-bar, .viewport-gizmo-bar, .mobile-round-fab, .mobile-create-fab, .inspector-toggle-fab, .gizmo-tool-btn, aside.nav-rail'
          )).filter(el => {
            const cs = window.getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });

          // RULE A: Boundary check (left >= 0, right <= W, top >= 0, bottom <= H)
          const outOfBounds = [];
          for (const el of visibleElements) {
            const r = el.getBoundingClientRect();
            // allow 1px rounding tolerance
            const outL = r.left < -1;
            const outR = r.right > W + 1;
            const outT = r.top < -1;
            const outB = r.bottom > H + 1;
            if (outL || outR || outT || outB) {
              outOfBounds.push({
                id: el.id || el.className,
                rect: { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) },
                bounds: { W, H }
              });
            }
          }

          // RULE B: Max 25% canvas coverage by any single floating panel
          const panels = Array.from(document.querySelectorAll('.viewport-mode-bar, .viewport-floor-bar, .style-presets-bar, .viewport-gizmo-bar')).filter(el => {
            const cs = window.getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });

          const tooLargePanels = [];
          for (const p of panels) {
            const r = p.getBoundingClientRect();
            const panelArea = r.width * r.height;
            const coverage = panelArea / canvasArea;
            if (coverage > 0.25) {
              tooLargePanels.push({
                id: p.id || p.className,
                coveragePct: Math.round(coverage * 100),
                panelArea,
                canvasArea
              });
            }
          }

          // RULE C: Minimum 44x44 px touch target size for interactive mobile buttons
          const touchTargets = Array.from(document.querySelectorAll(
            '.gizmo-tool-btn, .mobile-round-fab, .mobile-create-fab, .inspector-toggle-fab, .rail-btn'
          )).filter(el => {
            const cs = window.getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          const tooSmallButtons = [];
          for (const btn of touchTargets) {
            const r = btn.getBoundingClientRect();
            if (r.width < 43 || r.height < 43) {
              tooSmallButtons.push({ id: btn.id || btn.className, width: Math.round(r.width), height: Math.round(r.height) });
            }
          }

          // RULE D: House in landscape mode occupies >= 80% screen width
          let houseWidthPct = null;
          if (W > H && window.camera) {
            const box = new THREE.Box3();
            if (window.wallsGroup) box.expandByObject(window.wallsGroup);
            if (window.furnitureGroup) box.expandByObject(window.furnitureGroup);
            if (window.floorsGroup) box.expandByObject(window.floorsGroup);

            const corners = [
              new THREE.Vector3(box.min.x, box.min.y, box.min.z),
              new THREE.Vector3(box.min.x, box.min.y, box.max.z),
              new THREE.Vector3(box.min.x, box.max.y, box.min.z),
              new THREE.Vector3(box.min.x, box.max.y, box.max.z),
              new THREE.Vector3(box.max.x, box.min.y, box.min.z),
              new THREE.Vector3(box.max.x, box.min.y, box.max.z),
              new THREE.Vector3(box.max.x, box.max.y, box.min.z),
              new THREE.Vector3(box.max.x, box.max.y, box.max.z),
            ];

            let minX = Infinity, maxX = -Infinity;
            corners.forEach(c => {
              const v = c.clone().project(window.camera);
              if (v.x < minX) minX = v.x;
              if (v.x > maxX) maxX = v.x;
            });
            houseWidthPct = Math.round(((maxX - minX) / 2) * 100);
          }

          // Deselect after test
          if (typeof window.detachGizmo === 'function') window.detachGizmo();

          return {
            W,
            H,
            emptyHeaderBtn,
            outOfBounds,
            tooLargePanels,
            tooSmallButtons,
            houseWidthPct
          };
        })()
      `);

      if (report.emptyHeaderBtn) {
        console.error(`❌ Empty header button detected on ${s.name} (${s.width}×${s.height})`);
        anyFail = true;
      }
      if (report.outOfBounds.length > 0) {
        console.error(`❌ Rule A Failure (Out of window bounds) on ${s.name} (${s.width}×${s.height}):`, report.outOfBounds);
        anyFail = true;
      }
      if (report.tooLargePanels.length > 0) {
        console.error(`❌ Rule B Failure (Panel > 25% canvas) on ${s.name} (${s.width}×${s.height}):`, report.tooLargePanels);
        anyFail = true;
      }
      if (report.tooSmallButtons.length > 0) {
        console.error(`❌ Rule C Failure (Touch target < 44px) on ${s.name} (${s.width}×${s.height}):`, report.tooSmallButtons);
        anyFail = true;
      }
      if (s.width > s.height && report.houseWidthPct !== null && report.houseWidthPct < 80) {
        console.error(`❌ Rule D Failure (Landscape house width < 80%) on ${s.name} (${s.width}×${s.height}): got ${report.houseWidthPct}%`);
        anyFail = true;
      }

      if (!report.emptyHeaderBtn && report.outOfBounds.length === 0 && report.tooLargePanels.length === 0 && report.tooSmallButtons.length === 0 && (!(s.width > s.height) || report.houseWidthPct >= 80)) {
        console.log(`  ✅ PASS: ${s.name} (${s.width}×${s.height}) passed all strict rules (House: ${report.houseWidthPct ? report.houseWidthPct + '%' : 'N/A'})`);
      }
    }

    try { ws.send(JSON.stringify({ id: 999999, method: 'Browser.close' })); } catch (e) {}
    ws.close();
    if (anyFail) {
      console.log('\n❌ EXPECTED TEST FAILURE ON CURRENT UNFIXED LAYOUT (Demonstrating detection of user-reported issues)');
      process.exit(1);
    } else {
      console.log('\n✅ ALL STRICT RULES PASSED');
      cleanup();
      process.exit(0);
    }
  } finally {
    cleanup();
  }
}

main().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
