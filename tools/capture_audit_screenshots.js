'use strict';
/**
 * tools/capture_audit_screenshots.js
 * Captures clean audit screenshots for all key screens at the 4 required viewports:
 * 360x640, 390x844, 768x1024, 1280x800 in Dark and Light themes.
 * Saves to screenshots/ui_audit/
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const OUT_DIR = path.join(__dirname, '..', 'screenshots', 'ui_audit');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

const EDGE_PATH = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const PORT = 9226;
const USER_DATA_DIR = path.join(process.env.TEMP || 'C:\\Temp', 'edge_shots_' + Date.now());

const VIEWPORTS = [
  { w: 360, h: 640, label: '360x640' },
  { w: 390, h: 844, label: '390x844' },
  { w: 768, h: 1024, label: '768x1024' },
  { w: 1280, h: 800, label: '1280x800' }
];

const THEMES = ['dark', 'light'];

const SCREENS = [
  { id: 'screen-view-project', name: 'main_projects', subtab: 'projects' },
  { id: 'screen-view-project', name: 'main_samples', subtab: 'samples' },
  { id: 'screen-view-project', name: 'main_passport', subtab: 'passport' },
  { id: 'screen-view-3d', name: '3d_scene' },
  { id: 'screen-view-catalog', name: 'catalog' },
  { id: 'screen-view-estimate', name: 'estimate' },
  { id: 'screen-view-blueprints', name: 'blueprints' },
  { id: 'screen-view-materials', name: 'materials' },
  { id: 'screen-view-prices', name: 'prices' }
];

async function main() {
  console.log('=== STARTING SCREENSHOT CAPTURE FOR UI AUDIT ===');
  const edgeProc = spawn(EDGE_PATH, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    '--window-size=1280,800',
    `--user-data-dir=${USER_DATA_DIR}`,
    'http://127.0.0.1:8080/'
  ]);

  function cleanup() {
    try { if (edgeProc && edgeProc.pid) process.kill(edgeProc.pid); } catch (e) {}
  }
  process.on('exit', cleanup);

  let wsUrl = null;
  for (let retry = 0; retry < 30; retry++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json`);
      const tabs = await res.json();
      const pageTab = tabs.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (pageTab) {
        wsUrl = pageTab.webSocketDebuggerUrl;
        break;
      }
    } catch (e) {}
    await new Promise(r => setTimeout(r, 200));
  }

  if (!wsUrl) {
    console.error('Fatal: Cannot connect to Edge on port', PORT);
    cleanup();
    process.exit(1);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise(r => ws.once('open', r));

  let reqId = 1;
  function send(method, params = {}) {
    return new Promise(resolve => {
      const id = reqId++;
      const h = data => {
        const msg = JSON.parse(data);
        if (msg.id === id) {
          ws.removeListener('message', h);
          resolve(msg.result);
        }
      };
      ws.on('message', h);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await send('Runtime.enable');
  await send('Page.enable');
  await send('DOM.enable');
  await new Promise(r => setTimeout(r, 2500));

  for (const theme of THEMES) {
    await send('Runtime.evaluate', {
      expression: `
        if ('${theme}' === 'dark') {
          document.documentElement.classList.add('dark-theme');
          document.body.classList.add('dark-theme');
          localStorage.setItem('nexora_theme', 'dark');
        } else {
          document.documentElement.classList.remove('dark-theme');
          document.body.classList.remove('dark-theme');
          localStorage.setItem('nexora_theme', 'light');
        }
        if (typeof applyTheme3DBackground === 'function') applyTheme3DBackground();
      `
    });
    await new Promise(r => setTimeout(r, 200));

    for (const vp of VIEWPORTS) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: vp.w,
        height: vp.h,
        deviceScaleFactor: 1,
        mobile: false
      });
      await send('Emulation.setVisibleSize', { width: vp.w, height: vp.h });
      await new Promise(r => setTimeout(r, 200));

      for (const scr of SCREENS) {
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const scrId = '${scr.id}';
              const sKey = scrId.replace('screen-view-', '');
              if (typeof switchNavScreen === 'function') {
                switchNavScreen(sKey);
              } else {
                document.querySelectorAll('.screen-panel').forEach(p => p.classList.remove('active'));
                const el = document.getElementById(scrId);
                if (el) el.classList.add('active');
              }
              ${scr.subtab ? `if (typeof switchProjectSubTab === 'function') switchProjectSubTab('${scr.subtab}');` : ''}
            })()
          `
        });
        await new Promise(r => setTimeout(r, 250));

        const shot = await send('Page.captureScreenshot', { format: 'png' });
        if (shot && shot.data) {
          const fileName = `${scr.name}_${theme}_${vp.label}.png`;
          const filePath = path.join(OUT_DIR, fileName);
          fs.writeFileSync(filePath, Buffer.from(shot.data, 'base64'));
          console.log(`  ✓ Saved: ${fileName}`);
        }
      }
    }
  }

  console.log('\n=== All screenshots successfully captured! ===');
  cleanup();
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
