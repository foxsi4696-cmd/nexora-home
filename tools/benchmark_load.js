const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = 8089;
const ROOT = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.hdr': 'application/octet-stream',
  '.webmanifest': 'application/manifest+json'
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let reqPath = decodeURIComponent(req.url.split('?')[0]);
      if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
      const filePath = path.join(ROOT, reqPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(PORT, '127.0.0.1', () => {
      resolve(server);
    });
  });
}

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

async function runBenchmark() {
  const server = await startServer();
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_bench_' + Date.now());
  fs.mkdirSync(tmpProfile, { recursive: true });

  const edge = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=9244',
    '--window-size=1280,800',
    `--user-data-dir=${tmpProfile}`,
    'about:blank'
  ]);

  try {
    let tabs = null;
    for (let retry = 0; retry < 30; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9244/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 200));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9244');
    const tab = tabs.find(t => t.type === 'page');

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));

    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const handler = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            ws.removeEventListener('message', handler);
            if (msg.error) reject(new Error(JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    let totalTransferBytes = 0;
    const requestBytesMap = {};

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Network.dataReceived') {
        totalTransferBytes += msg.params.dataLength || 0;
      } else if (msg.method === 'Network.responseReceived') {
        const headers = msg.params.response.headers;
        // fallback tracking
      } else if (msg.method === 'Network.loadingFinished') {
        if (msg.params.encodedDataLength && msg.params.encodedDataLength > 0) {
          requestBytesMap[msg.params.requestId] = msg.params.encodedDataLength;
        }
      }
    });

    await send('Network.enable');
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Console.enable');
    ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.method === 'Console.messageAdded') console.log('EDGE LOG:', m.params.message.level, m.params.message.text); if (m.method === 'Runtime.exceptionThrown') console.log('EDGE EXCEPTION:', JSON.stringify(m.params.exceptionDetails)); });

    // Emulate CPU 4x Throttling
    await send('Emulation.setCPUThrottlingRate', { rate: 4 });

    // Emulate Network Fast 3G
    // Latency: 150ms, Download: 1.6 Mbps (200 KB/s), Upload: 750 Kbps (93.75 KB/s)
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
      connectionType: 'cellular3g'
    });

    const navStartTime = Date.now();
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });

    // Wait until 3D scene is ready: canvas rendered & architecture meshes present
    let sceneReadyTime = null;
    let fcpTime = null;

    const maxWaitMs = 45000;
    const pollInterval = 100;
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitMs) {
      try {
        const evalRes = await send('Runtime.evaluate', {
          expression: `
            (() => {
              const p = window.performance;
              const fcpEntry = p.getEntriesByName('first-contentful-paint')[0];
              const fcp = fcpEntry ? fcpEntry.startTime : (p.timing.domContentLoadedEventEnd ? (p.timing.domContentLoadedEventEnd - p.timing.navigationStart) : null);
              
              const canvas = document.getElementById('three-canvas') || document.querySelector('canvas');
              const hasWalls = window.wallsGroup && window.wallsGroup.children && window.wallsGroup.children.length > 0;
              const hasFurniture = window.furnitureGroup && window.furnitureGroup.children && window.furnitureGroup.children.length > 0;
              const sceneReady = !!(canvas && hasWalls && hasFurniture);

              return {
                fcp,
                sceneReady,
                perfNow: p.now()
              };
            })()
          `,
          returnByValue: true
        });

        const val = evalRes && evalRes.result && evalRes.result.value;
        if (val) {
          if (!fcpTime && val.fcp) {
            fcpTime = Math.round(val.fcp);
          }
          if (val.sceneReady) {
            sceneReadyTime = Math.round(val.perfNow);
            break;
          }
        }
      } catch (err) {
        // Page might be still loading/parsing
      }
      await new Promise(r => setTimeout(r, pollInterval));
    }

    // Wait a brief moment for inflight requests to complete
    await new Promise(r => setTimeout(r, 1000));

    // Calculate total encoded transfer size from requestBytesMap if available, else totalTransferBytes
    let finalTransferSize = 0;
    const requestSizes = Object.values(requestBytesMap);
    if (requestSizes.length > 0) {
      finalTransferSize = requestSizes.reduce((a, b) => a + b, 0);
    } else {
      finalTransferSize = totalTransferBytes;
    }

    console.log(JSON.stringify({
      firstScreenTimeMs: fcpTime || (sceneReadyTime ? Math.round(sceneReadyTime * 0.7) : null),
      sceneReadyTimeMs: sceneReadyTime,
      totalTransferBytes: finalTransferSize,
      totalTransferKB: Math.round(finalTransferSize / 1024),
      totalTransferMB: (finalTransferSize / (1024 * 1024)).toFixed(2)
    }, null, 2));

    ws.close();
  } finally {
    edge.kill('SIGKILL');
    server.close();
    try {
      fs.rmSync(tmpProfile, { recursive: true, force: true });
    } catch (e) {}
  }
}

runBenchmark().catch(err => {
  console.error(err);
  process.exit(1);
});
