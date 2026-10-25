const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_smoke_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9222',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let errors = [];
let passed = true;

setTimeout(async () => {
  try {
    const listRes = await fetch('http://127.0.0.1:9222/json');
    const tabs = await listRes.json();
    const tab = tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0];
    
    if (!tab || !tab.webSocketDebuggerUrl) {
      throw new Error('Could not find active Edge tab');
    }

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;

    function send(method, params = {}) {
      return new Promise((resolve) => {
        const id = msgId++;
        const handler = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            ws.removeEventListener('message', handler);
            resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    ws.onopen = async () => {
      await send('Console.enable');
      await send('Runtime.enable');
      await send('Page.enable');

      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.method === 'Runtime.exceptionThrown') {
          console.error('[BROWSER EXCEPTION]', JSON.stringify(data.params.exceptionDetails));
          errors.push(data.params.exceptionDetails);
        }
        if (data.method === 'Console.messageAdded' && data.params.message.level === 'error') {
          console.error('[BROWSER ERROR]', data.params.message.text);
          errors.push(data.params.message);
        }
      };

      // Wait 2 seconds for Three.js render loop to draw frames
      await new Promise(r => setTimeout(r, 2000));

      // Inspect WebGL canvas
      const diag = await send('Runtime.evaluate', {
        expression: `(() => {
          const cvs = document.querySelector('canvas');
          const gl = cvs ? (cvs.getContext('webgl2') || cvs.getContext('webgl')) : null;
          return {
            canvasWidth: cvs ? cvs.width : 0,
            canvasHeight: cvs ? cvs.height : 0,
            hasScene: typeof scene !== 'undefined' && !!scene,
            sceneChildren: typeof scene !== 'undefined' ? scene.children.length : 0,
            wallsGroupCount: typeof wallsGroup !== 'undefined' ? wallsGroup.children.length : 0,
            furnitureGroupCount: typeof furnitureGroup !== 'undefined' ? furnitureGroup.children.length : 0,
            houseChildren: typeof houseGroup !== 'undefined' ? houseGroup.children.length : 0,
            cameraPos: typeof camera !== 'undefined' ? [camera.position.x, camera.position.y, camera.position.z] : null,
            sceneBg: typeof scene !== 'undefined' && scene.background ? scene.background.getHexString() : null,
            fpsRunning: typeof renderer !== 'undefined' && !!renderer.info
          };
        })()`,
        returnByValue: true
      });

      console.log('--- STAGE 0 DIAGNOSTICS ---');
      console.log(JSON.stringify(diag.result.value, null, 2));

      // Capture screenshot
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      if (shot && shot.data) {
        if (!fs.existsSync('screenshots')) fs.mkdirSync('screenshots');
        fs.writeFileSync('screenshots/stage0_viewport.png', Buffer.from(shot.data, 'base64'));
        console.log('Saved screenshot: screenshots/stage0_viewport.png');
      }

      // Assertions
      const d = diag.result.value;
      if (errors.length > 0) {
        console.error('FAIL: Browser console has ' + errors.length + ' error(s)');
        passed = false;
      } else {
        console.log('PASS: 0 console errors');
      }

      if (d.canvasWidth > 500 && d.canvasHeight > 300) {
        console.log('PASS: Canvas dimensions OK (' + d.canvasWidth + 'x' + d.canvasHeight + ')');
      } else {
        console.error('FAIL: Canvas dimensions too small or missing');
        passed = false;
      }

      if (d.wallsGroupCount > 0 && d.furnitureGroupCount > 0) {
        console.log('PASS: 3D Scene populated (Walls: ' + d.wallsGroupCount + ', Furniture: ' + d.furnitureGroupCount + ')');
      } else {
        console.error('FAIL: Scene has no objects');
        passed = false;
      }

      console.log('\n--- OVERALL STAGE 0 STATUS: ' + (passed ? 'PASSED' : 'FAILED') + ' ---');
      edge.kill();
      process.exit(passed ? 0 : 1);
    };

  } catch (err) {
    console.error('Smoke test error:', err);
    edge.kill();
    process.exit(1);
  }
}, 2000);
