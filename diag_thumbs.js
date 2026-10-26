const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const tmpProfile = path.join('C:\\Temp', 'edge_diag2_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new', '--remote-debugging-port=9225', '--use-gl=angle',
  '--window-size=1600,900', '--user-data-dir=' + tmpProfile,
  'http://127.0.0.1:8080/?screen=3d'
]);

function cleanup() { try { edge.kill(); } catch(e) {} }
process.on('exit', cleanup);

setTimeout(async () => {
  try {
    const r = await fetch('http://127.0.0.1:9225/json');
    const tabs = await r.json();
    const tab = tabs[0];
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const timer = setTimeout(() => reject(new Error('CDP timeout')), 15000);
        const handler = (ev) => {
          const msg = JSON.parse(ev.data);
          if (msg.id === id) {
            clearTimeout(timer);
            ws.removeEventListener('message', handler);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await new Promise(r => ws.addEventListener('open', r));
    await send('Runtime.enable');

    // Wait for init
    for (let i = 0; i < 40; i++) {
      const res = await send('Runtime.evaluate', {
        expression: 'typeof window.renderItemThumbnail === "function" && Boolean(window.store)'
      });
      if (res.result.value === true) break;
      await new Promise(r => setTimeout(r, 400));
    }
    await new Promise(r => setTimeout(r, 2500));

    // Diagnostics
    const d1 = await send('Runtime.evaluate', {
      expression: 'JSON.stringify({ tvTexture: typeof window.tvTexture, isTexture: !!(window.tvTexture && window.tvTexture.isTexture), renderFn: typeof window.renderItemThumbnail, hasFG: typeof window.furnitureGroup, fgLen: window.furnitureGroup ? window.furnitureGroup.children.length : -1 })'
    });
    console.log('Diag1:', d1.result.value);

    const d2 = await send('Runtime.evaluate', {
      expression: `JSON.stringify(window.furnitureGroup ? window.furnitureGroup.children.slice(0,5).map(c => ({
        id: c.userData.id, hasScreen: Boolean(c.userData.screenMesh)
      })) : 'no_fg')`
    });
    console.log('Diag2:', d2.result.value);

    // Test renderItemThumbnail
    const d3 = await send('Runtime.evaluate', {
      expression: 'window.renderItemThumbnail("furn_sofa_flexform")',
      awaitPromise: true,
      timeout: 12000
    });
    const dataUrl = d3.result.value;
    if (dataUrl) {
      const b64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      console.log('Thumbnail generated, size ~', (b64.length * 0.75 / 1024).toFixed(1), 'KB');
      console.log('Starts with:', dataUrl.slice(0, 40));
    } else {
      console.log('THUMBNAIL FAILED: result =', JSON.stringify(d3));
    }

    // Check errors
    const d4 = await send('Runtime.evaluate', {
      expression: 'JSON.stringify(window._consoleErrors || [])'
    });
    console.log('Console errors:', d4.result.value);

    ws.close();
    cleanup();
    process.exit(0);
  } catch(e) {
    console.error('Error:', e.message, e.stack);
    cleanup();
    process.exit(1);
  }
}, 2000);
