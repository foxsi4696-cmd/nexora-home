const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const targetMode = process.argv[2] || 'before';
const outDir = path.join(__dirname, '..', 'screenshots', 'redesign', targetMode);
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const screens = [
  { id: 'project', name: '01_project_main', action: `switchNavScreen('project'); if(typeof switchProjectSubTab==='function')switchProjectSubTab('projects');` },
  { id: 'passport', name: '02_passport', action: `switchNavScreen('project'); if(typeof switchProjectSubTab==='function')switchProjectSubTab('passport');` },
  { id: '3d', name: '03_3d_editor', action: `switchNavScreen('3d');` },
  { id: 'catalog', name: '04_catalog', action: `switchNavScreen('catalog');` },
  { id: 'materials', name: '05_materials', action: `switchNavScreen('materials');` },
  { id: 'estimate', name: '06_estimate', action: `switchNavScreen('estimate');` },
  { id: 'prices', name: '07_prices', action: `switchNavScreen('prices');` },
  { id: 'blueprints', name: '08_blueprints', action: `switchNavScreen('blueprints');` }
];

const viewports = [
  { label: 'desktop_1280x800', width: 1280, height: 800, isMobile: false },
  { label: 'mobile_390x844', width: 390, height: 844, isMobile: true }
];

const themes = [
  { label: 'dark', isDark: true },
  { label: 'light', isDark: false }
];

async function captureViewport(vp) {
  const port = 9320 + Math.floor(Math.random() * 50);
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', `edge_cap_${vp.label}_` + Date.now());
  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--window-size=${vp.width},${vp.height}`,
    `--user-data-dir=${tmpProfile}`,
    'http://127.0.0.1:8080/'
  ]);

  try {
    let tabs = null;
    for (let retry = 0; retry < 30; retry++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json`);
        tabs = await r.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) { await new Promise(r => setTimeout(r, 200)); }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port ' + port);
    const tab = tabs.find(t => t.type === 'page') || tabs[0];
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));

    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const myId = msgId++;
        const h = ev => {
          const m = JSON.parse(ev.data);
          if (m.id === myId) {
            ws.removeEventListener('message', h);
            if (m.error) reject(new Error(JSON.stringify(m.error)));
            else resolve(m.result);
          }
        };
        ws.addEventListener('message', h);
        ws.send(JSON.stringify({ id: myId, method, params }));
      });
    }

    async function evaluate(expr) {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
          if (r && r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
          return r ? r.result?.value : undefined;
        } catch (e) {
          if (e.message.includes('Execution context was destroyed')) {
            await new Promise(r => setTimeout(r, 500));
            continue;
          }
          throw e;
        }
      }
    }

    await send('Page.enable');
    await send('Runtime.enable');

    // Emulate device metrics
    await send('Emulation.setDeviceMetricsOverride', {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 1,
      mobile: vp.isMobile
    });

    // Wait 2.5s for app startup
    await new Promise(r => setTimeout(r, 2500));

    // Wait for app ready
    await evaluate(`
      new Promise(resolve => {
        const check = () => {
          if (window.switchNavScreen && window.store) resolve(true);
          else setTimeout(check, 100);
        };
        check();
      })
    `);

    for (const theme of themes) {
      // Set theme
      await evaluate(`
        (() => {
          const isDark = ${theme.isDark};
          document.body.classList.toggle('dark-theme', isDark);
          localStorage.setItem('nexora_theme', isDark ? 'dark' : 'light');
          const lbl = document.getElementById('theme-toggle-label');
          if (lbl) lbl.innerText = isDark ? 'Светлая тема' : 'Тёмная тема';
        })()
      `);
      await new Promise(r => setTimeout(r, 400));

      for (const scr of screens) {
        await evaluate(scr.action);
        await new Promise(r => setTimeout(r, 600));

        const fileName = `${scr.name}_${vp.label}_${theme.label}.png`;
        const filePath = path.join(outDir, fileName);

        const r = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(filePath, Buffer.from(r.data, 'base64'));
        console.log(`[SAVED] ${fileName}`);
      }
    }

    ws.close();
  } finally {
    edge.kill();
    try {
      if (fs.existsSync(tmpProfile)) fs.rmSync(tmpProfile, { recursive: true, force: true });
    } catch(e) {}
  }
}

async function runAll() {
  console.log(`=== CAPTURING SCREENS FOR: ${targetMode.toUpperCase()} ===`);
  for (const vp of viewports) {
    console.log(`\nStarting viewport: ${vp.label}...`);
    await captureViewport(vp);
  }
  console.log(`\n=== DONE CAPTURING ${targetMode.toUpperCase()} SCREENS ===`);
}

runAll().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
