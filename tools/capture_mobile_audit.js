const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const outDir = path.join(__dirname, '..', 'screenshots', 'redesign', 'mobile_audit');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const screens = [
  { id: '3d', name: '01_3d', action: `switchNavScreen('3d');` },
  { id: 'project', name: '02_main', action: `switchNavScreen('project'); if(typeof switchProjectSubTab==='function')switchProjectSubTab('projects');` },
  { id: 'estimate', name: '03_estimate', action: `switchNavScreen('estimate');` },
  { id: 'catalog', name: '04_catalog', action: `switchNavScreen('catalog');` },
  { id: 'more', name: '05_more', action: `switchNavScreen('3d'); toggleMobileMoreSheet(true);` }
];

const viewports = [
  { label: 'mobile_390x844', width: 390, height: 844 },
  { label: 'mobile_360x640', width: 360, height: 640 }
];

const themes = [
  { label: 'dark', isDark: true },
  { label: 'light', isDark: false }
];

async function capture() {
  for (const vp of viewports) {
    console.log(`Starting viewport: ${vp.label}...`);
    const port = 9390 + Math.floor(Math.random() * 50);
    const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', `edge_mob_${vp.label}_` + Date.now());
    const edge = spawn(edgePath, [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--window-size=${vp.width},${vp.height}`,
      `--user-data-dir=${tmpProfile}`,
      'http://127.0.0.1:8080/'
    ]);

    try {
      let tabs = null;
      for (let retry = 0; retry < 35; retry++) {
        try {
          const r = await fetch(`http://127.0.0.1:${port}/json`);
          if (r.ok) {
            tabs = await r.json();
            if (tabs && tabs.length > 0) break;
          }
        } catch (e) {}
        await new Promise(r => setTimeout(r, 200));
      }

      const tab = tabs ? (tabs.find(t => t.url && t.url.includes('8080')) || tabs[0]) : null;
      if (!tab || !tab.webSocketDebuggerUrl) throw new Error('No tab debugger URL');

      const ws = new WebSocket(tab.webSocketDebuggerUrl);
      let idCounter = 1;
      const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = idCounter++;
        const onMsg = (evt) => {
          try {
            const raw = typeof evt.data !== 'undefined' ? evt.data : evt;
            if (!raw) return;
            const msg = JSON.parse(raw.toString());
            if (msg.id === id) {
              ws.removeListener('message', onMsg);
              if (msg.error) reject(msg.error);
              else resolve(msg.result);
            }
          } catch(e) {}
        };
        ws.on('message', onMsg);
        ws.send(JSON.stringify({ id, method, params }));
      });

      await new Promise(resolve => ws.on('open', resolve));
      await send('Page.enable');
      await send('Runtime.enable');
      await send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 2,
        mobile: true
      });

      await new Promise(r => setTimeout(r, 1200));

      for (const th of themes) {
        await send('Runtime.evaluate', {
          expression: `(() => {
            const isDark = document.body.classList.contains('dark-theme');
            if (${th.isDark} && !isDark) {
              if (typeof toggleTheme === 'function') toggleTheme();
              else document.body.classList.add('dark-theme');
            } else if (!${th.isDark} && isDark) {
              if (typeof toggleTheme === 'function') toggleTheme();
              else document.body.classList.remove('dark-theme');
            }
          })()`
        });
        await new Promise(r => setTimeout(r, 500));

        for (const sc of screens) {
          await send('Runtime.evaluate', { expression: sc.action });
          await new Promise(r => setTimeout(r, 600));

          const shot = await send('Page.captureScreenshot', { format: 'png' });
          const fname = `${sc.name}_${vp.label}_${th.label}.png`;
          fs.writeFileSync(path.join(outDir, fname), Buffer.from(shot.data, 'base64'));
          console.log(`[SAVED] ${fname}`);
        }
      }

      ws.close();
    } catch (err) {
      console.error(`Error in ${vp.label}:`, err);
    } finally {
      edge.kill();
    }
  }
}

capture().then(() => console.log('Done mobile captures.'));
