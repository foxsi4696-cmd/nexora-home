const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const tmpProfile = path.join('C:\\Temp', 'edge_diag3_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new', '--remote-debugging-port=9226', '--use-gl=angle',
  '--window-size=1600,900', '--user-data-dir=' + tmpProfile,
  'http://127.0.0.1:8080/?screen=3d'
]);

function cleanup() { try { edge.kill(); } catch (e) {} }
process.on('exit', cleanup);

const consoleErrors = [];

setTimeout(async () => {
  try {
    const r = await fetch('http://127.0.0.1:9226/json');
    const tabs = await r.json();
    const tab = tabs.find(t => t.url && t.url.includes('8080')) || tabs[0];
    console.log('Tab:', tab.url, tab.type);

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const timer = setTimeout(() => reject(new Error('CDP timeout ' + method)), 20000);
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

    // Capture console messages
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.consoleAPICalled') {
        const args = msg.params.args.map(a => a.value || a.description).join(' ');
        if (msg.params.type === 'error') {
          consoleErrors.push(args);
          console.log('[JS ERROR]', args);
        } else if (msg.params.type === 'warning') {
          console.log('[JS WARN]', args);
        }
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const desc = msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text;
        consoleErrors.push(desc);
        console.log('[JS EXCEPTION]', desc);
      }
    });

    await send('Runtime.enable');
    await send('Console.enable');

    console.log('Waiting for page init...');
    // Wait up to 20 seconds (200 * 100ms)
    let ready = false;
    for (let i = 0; i < 200; i++) {
      const res = await send('Runtime.evaluate', {
        expression: 'typeof window.renderItemThumbnail + "|" + typeof window.furnitureGroup + "|" + typeof window.store'
      });
      const val = res.result.value || '';
      if (i % 10 === 0) console.log(`[${i}] State:`, val);
      if (val.includes('function|object|object')) { ready = true; console.log('Ready at iteration', i); break; }
      await new Promise(r => setTimeout(r, 100));
    }

    if (!ready) {
      console.log('TIMEOUT: page never became ready. Checking errors:');
      console.log('Console errors so far:', consoleErrors);

      // Check if THREE is loaded
      const threeCheck = await send('Runtime.evaluate', { expression: 'typeof THREE + " | " + typeof window.NexoraStore' });
      console.log('THREE / NexoraStore:', threeCheck.result.value);

      // Get all window keys that look useful
      const winKeys = await send('Runtime.evaluate', {
        expression: 'Object.keys(window).filter(k => k.match(/^(render|build|three|tv|furniture|store|nexora)/i)).join(", ")'
      });
      console.log('Window keys (relevant):', winKeys.result.value);
    } else {
      // All good, run tests
      const tvRes = await send('Runtime.evaluate', {
        expression: 'JSON.stringify({ tvTexture: !!(window.tvTexture), isThreeTexture: !!(window.tvTexture && window.tvTexture.isTexture), fgLen: window.furnitureGroup.children.length })'
      });
      console.log('TV/FG state:', tvRes.result.value);

      const thumbRes = await send('Runtime.evaluate', {
        expression: 'window.renderItemThumbnail("furn_sofa_flexform")',
        awaitPromise: true,
        timeout: 15000
      });
      const dataUrl = thumbRes.result.value;
      if (dataUrl && dataUrl.startsWith('data:')) {
        const kb = ((dataUrl.length * 0.75) / 1024).toFixed(1);
        console.log('THUMBNAIL OK:', kb, 'KB');
      } else {
        console.log('THUMBNAIL FAIL:', JSON.stringify(thumbRes).slice(0, 200));
      }
    }

    ws.close();
    cleanup();
    process.exit(0);
  } catch (e) {
    console.error('Error:', e.message);
    cleanup();
    process.exit(1);
  }
}, 2500);
