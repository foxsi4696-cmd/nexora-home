const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');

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

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

function startServer(rootPath, port) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let reqPath = decodeURIComponent(req.url.split('?')[0]);
      if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
      const filePath = path.join(rootPath, reqPath);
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
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function runSingleBenchmark(targetRoot, port, cdpPort) {
  const server = await startServer(targetRoot, port);
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_bench_' + Date.now());
  fs.mkdirSync(tmpProfile, { recursive: true });

  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    '--window-size=1280,800',
    `--user-data-dir=${tmpProfile}`,
    'about:blank'
  ]);

  try {
    let tabs = null;
    for (let retry = 0; retry < 30; retry++) {
      try {
        const listRes = await fetch(`http://127.0.0.1:${cdpPort}/json`);
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 200));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge');
    const tab = tabs.find(t => t.type === 'page');

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise(r => ws.on('open', r));

    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const handler = (data) => {
          const msg = JSON.parse(data);
          if (msg.id === id) {
            ws.off('message', handler);
            if (msg.error) reject(new Error(JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        };
        ws.on('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    let totalTransferBytes = 0;
    const requestBytesMap = {};

    ws.on('message', (data) => {
      const msg = JSON.parse(data);
      if (msg.method === 'Network.dataReceived') {
        totalTransferBytes += msg.params.dataLength || 0;
      } else if (msg.method === 'Network.loadingFinished') {
        if (msg.params.encodedDataLength && msg.params.encodedDataLength > 0) {
          requestBytesMap[msg.params.requestId] = msg.params.encodedDataLength;
        }
      }
    });

    await send('Network.enable');
    await send('Page.enable');
    await send('Runtime.enable');

    // Emulate CPU 4x Throttling
    await send('Emulation.setCPUThrottlingRate', { rate: 4 });

    // Emulate Network Fast 3G
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
      connectionType: 'cellular3g'
    });

    await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });

    let sceneReadyTime = null;
    let fcpTime = null;
    const maxWaitMs = 50000;
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitMs) {
      try {
        const evalRes = await send('Runtime.evaluate', {
          expression: `
            (() => {
              const p = window.performance;
              const fcpEntry = p.getEntriesByName('first-contentful-paint')[0];
              const fcp = fcpEntry ? fcpEntry.startTime : (p.timing && p.timing.domContentLoadedEventEnd ? (p.timing.domContentLoadedEventEnd - p.timing.navigationStart) : null);
              
              const canvas = document.getElementById('three-canvas') || document.querySelector('canvas');
              const hasWalls = (window.wallsGroup && window.wallsGroup.children && window.wallsGroup.children.length > 0) ||
                               (window._nexora3D_wallsGroup && window._nexora3D_wallsGroup.children && window._nexora3D_wallsGroup.children.length > 0);
              const hasFurniture = (window.furnitureGroup && window.furnitureGroup.children && window.furnitureGroup.children.length > 0) ||
                                   (window._nexora3D_furnitureGroup && window._nexora3D_furnitureGroup.children && window._nexora3D_furnitureGroup.children.length > 0);
              const sceneReady = !!(canvas && (hasWalls || hasFurniture));

              return { fcp, sceneReady, perfNow: p.now() };
            })()
          `,
          returnByValue: true
        });

        const val = evalRes && evalRes.result && evalRes.result.value;
        if (val) {
          if (!fcpTime && val.fcp) fcpTime = Math.round(val.fcp);
          if (val.sceneReady) {
            sceneReadyTime = Math.round(val.perfNow);
            break;
          }
        }
      } catch (err) {}
      await new Promise(r => setTimeout(r, 200));
    }

    await new Promise(r => setTimeout(r, 1000));

    let finalTransferSize = 0;
    const requestSizes = Object.values(requestBytesMap);
    if (requestSizes.length > 0) {
      finalTransferSize = requestSizes.reduce((a, b) => a + b, 0);
    } else {
      finalTransferSize = totalTransferBytes;
    }

    ws.close();
    return {
      firstScreenTimeMs: fcpTime || (sceneReadyTime ? Math.round(sceneReadyTime * 0.7) : null),
      sceneReadyTimeMs: sceneReadyTime,
      totalTransferKB: Math.round(finalTransferSize / 1024)
    };
  } finally {
    edge.kill('SIGKILL');
    server.close();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
  }
}

async function run() {
  const preSamplesPath = path.resolve(__dirname, '..', '..', 'temp_pre_samples');
  const currentPath = path.resolve(__dirname, '..');

  console.log('Testing: ' + (process.argv[2] || 'all'));
  const target = process.argv[2] || 'pre';

  if (target === 'pre') {
    console.log('\n--- Benchmarking PRE-SAMPLES (tag backup/pre-samples) ---');
    const results = [];
    for (let i = 1; i <= 3; i++) {
      console.log(`Run ${i}...`);
      const res = await runSingleBenchmark(preSamplesPath, 8101, 9301);
      console.log(`  Run ${i}:`, res);
      results.push(res);
    }
    console.log('PRE-SAMPLES SUMMARY:', results);
  } else if (target === 'curr') {
    console.log('\n--- Benchmarking CURRENT VERSION ---');
    const results = [];
    for (let i = 1; i <= 3; i++) {
      console.log(`Run ${i}...`);
      const res = await runSingleBenchmark(currentPath, 8102, 9302);
      console.log(`  Run ${i}:`, res);
      results.push(res);
    }
    console.log('CURRENT SUMMARY:', results);
  }
}

run().catch(e => { console.error(e); process.exit(1); });
