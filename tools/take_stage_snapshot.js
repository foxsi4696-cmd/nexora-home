const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = 9285;
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-snap-' + Date.now();

async function snapshot(stageName) {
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
      try { process.kill(edgeProc.pid); } catch(e) {}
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
            let data = '';
            res.on('data', c => data += c);
            res.on('end', () => {
              try {
                const list = JSON.parse(data);
                const page = list.find(p => p.type === 'page');
                resolve(page ? page.webSocketDebuggerUrl : null);
              } catch(e) { reject(e); }
            });
          }).on('error', reject);
        });
        if (wsUrl) break;
      } catch(e) {}
    }

    if (!wsUrl) throw new Error('Could not get CDP wsUrl');

    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });

    let id = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const curId = id++;
        const handler = (data) => {
          const msg = JSON.parse(data);
          if (msg.id === curId) {
            ws.off('message', handler);
            if (msg.error) reject(msg.error);
            else resolve(msg.result);
          }
        };
        ws.on('message', handler);
        ws.send(JSON.stringify({ id: curId, method, params }));
      });
    }

    await send('Page.enable');
    await send('Runtime.enable');
    await new Promise(r => setTimeout(r, 2000));

    const targets = [
      { name: `${stageName}_1280x800.png`, width: 1280, height: 800, isMobile: false },
      { name: `${stageName}_390x844.png`, width: 390, height: 844, isMobile: true }
    ];

    const outDir = path.join(__dirname, '..', 'screenshots');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

    for (const t of targets) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: t.width,
        height: t.height,
        deviceScaleFactor: 1,
        mobile: t.isMobile
      });
      await send('Emulation.setVisibleSize', { width: t.width, height: t.height });
      await new Promise(r => setTimeout(r, 1200));

      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const filePath = path.join(outDir, t.name);
      fs.writeFileSync(filePath, Buffer.from(shot.data, 'base64'));
      console.log(`Saved screenshot: ${t.name} (${fs.statSync(filePath).size} bytes)`);
    }

    ws.close();
    cleanup();
    console.log(`Snapshot complete for ${stageName}`);
  } catch(e) {
    cleanup();
    console.error('Snapshot failed:', e);
    process.exit(1);
  }
}

const stage = process.argv[2] || 'stage1';
snapshot(stage);
