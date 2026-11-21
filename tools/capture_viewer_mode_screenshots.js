'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const OUT_DIR = path.join(__dirname, '..', 'screenshots', 'viewer_mode');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

const ARTIFACT_DIR = 'C:\\Users\\Asus\\.gemini\\antigravity\\brain\\448fbb07-4abb-4a9e-8962-2dc4fe1d160e';

const EDGE_PATH = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const PORT = 9272;
const USER_DATA_DIR = path.join(process.env.TEMP || 'C:\\Temp', 'edge_shots_vm_' + Date.now());

const VIEWPORTS = [
  { w: 360, h: 640, label: '360x640', touch: true, desc: 'phone_portrait_samsung' },
  { w: 390, h: 844, label: '390x844', touch: true, desc: 'phone_portrait_iphone' },
  { w: 412, h: 915, label: '412x915', touch: true, desc: 'phone_portrait_pixel' },
  { w: 844, h: 390, label: '844x390', touch: true, desc: 'phone_landscape_iphone' },
  { w: 915, h: 412, label: '915x412', touch: true, desc: 'phone_landscape_samsung' },
  { w: 768, h: 1024, label: '768x1024', touch: true, desc: 'tablet_portrait_ipad' },
  { w: 810, h: 1080, label: '810x1080', touch: true, desc: 'tablet_portrait_ipad102' },
  { w: 1024, h: 768, label: '1024x768', touch: false, desc: 'tablet_landscape_ipad' },
  { w: 1280, h: 800, label: '1280x800', touch: false, desc: 'tablet_pc_desktop' }
];

const THEMES = ['dark', 'light'];

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  console.log('=== CAPTURING SCREENSHOTS ACROSS 9 VIEWPORTS & 2 THEMES ===\n');

  const edgeProc = spawn(EDGE_PATH, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    `--user-data-dir=${USER_DATA_DIR}`,
    'http://127.0.0.1:8080/?screen=3d'
  ]);

  function cleanup() {
    try { if (edgeProc && edgeProc.pid) process.kill(edgeProc.pid); } catch (e) {}
  }
  process.on('exit', cleanup);

  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json`);
      const tabs = await res.json();
      const tab = tabs.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (tab) { wsUrl = tab.webSocketDebuggerUrl; break; }
    } catch (e) {}
  }

  if (!wsUrl) {
    console.error('Failed to get CDP WS Url');
    process.exit(1);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise(r => ws.on('open', r));

  let id = 1;
  const callbacks = new Map();
  ws.on('message', raw => {
    const msg = JSON.parse(raw);
    if (msg.id && callbacks.has(msg.id)) {
      callbacks.get(msg.id)(msg.result || msg);
      callbacks.delete(msg.id);
    }
  });

  function send(method, params = {}) {
    return new Promise(resolve => {
      const msgId = id++;
      callbacks.set(msgId, resolve);
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  async function evaluate(expr) {
    const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    return res && res.result ? res.result.value : undefined;
  }

  // Wait for 3D app
  for (let i = 0; i < 60; i++) {
    const ready = await evaluate(`typeof window.scene !== 'undefined' && typeof window.NexoraStore !== 'undefined' && typeof window.NexoraViewerMode !== 'undefined'`);
    if (ready) break;
    await sleep(200);
  }

  // Allow 3D scene to render frames
  await sleep(1500);

  const capturedFiles = [];

  for (const theme of THEMES) {
    console.log(`\n--- THEME: ${theme.toUpperCase()} ---`);
    await evaluate(`window.applyTheme && window.applyTheme('${theme}');`);
    await sleep(300);

    for (const vp of VIEWPORTS) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: vp.w,
        height: vp.h,
        deviceScaleFactor: 2,
        mobile: vp.touch
      });
      await send('Emulation.setVisibleSize', { width: vp.w, height: vp.h });
      await evaluate(`window.NexoraViewerMode && window.NexoraViewerMode.update();`);
      await sleep(600);

      const shot = await send('Page.captureScreenshot', { format: 'png' });
      if (shot && shot.data) {
        const fileName = `shot_${vp.label}_${theme}.png`;
        const localPath = path.join(OUT_DIR, fileName);
        fs.writeFileSync(localPath, Buffer.from(shot.data, 'base64'));

        // Also copy to artifact dir if exists
        if (fs.existsSync(ARTIFACT_DIR)) {
          const artifactPath = path.join(ARTIFACT_DIR, fileName);
          fs.writeFileSync(artifactPath, Buffer.from(shot.data, 'base64'));
        }

        const sizeKb = (shot.data.length * 0.75 / 1024).toFixed(0);
        console.log(`  📸 Saved: ${fileName} (${vp.desc}, ${sizeKb} KB)`);
        capturedFiles.push({ fileName, vp: vp.label, theme, desc: vp.desc });
      }
    }
  }

  console.log(`\n========================================`);
  console.log(`TOTAL SCREENSHOTS CAPTURED: ${capturedFiles.length}`);
  console.log(`========================================\n`);

  ws.close();
  cleanup();
  process.exit(0);
}

main().catch(err => {
  console.error('Capture error:', err);
  process.exit(1);
});
