const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const PORT = 9286;
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-profile-' + Date.now();

async function runProfile() {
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
    try { fs.rmSync(USER_DATA_DIR, { recursive: true, force: true }); } catch(e) {}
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

    // Wait for 3D scene to load
    await new Promise(r => setTimeout(r, 4000));

    const evalResult = await send('Runtime.evaluate', {
      expression: `
        (() => {
          const ren = window.renderer;
          const scn = window.scene;
          const cam = window.camera;
          if (!ren || !scn) return { error: 'No renderer or scene' };

          // Measure frame time over 60 frames
          let lights = 0;
          let shadowLights = 0;
          let shadowMapSize = 0;
          scn.traverse(obj => {
            if (obj.isLight) {
              lights++;
              if (obj.castShadow) {
                shadowLights++;
                if (obj.shadow && obj.shadow.mapSize) {
                  shadowMapSize = Math.max(shadowMapSize, obj.shadow.mapSize.width);
                }
              }
            }
          });

          const calls = ren.info ? ren.info.render.calls : 0;
          const triangles = ren.info ? ren.info.render.triangles : 0;
          const geometries = ren.info ? ren.info.memory.geometries : 0;
          const textures = ren.info ? ren.info.memory.textures : 0;
          const pr = ren.getPixelRatio();

          return {
            drawCalls: calls,
            triangles: triangles,
            lights: lights,
            shadowLights: shadowLights,
            shadowMapSize: shadowMapSize,
            pixelRatio: pr,
            geometries: geometries,
            textures: textures
          };
        })()
      `,
      returnByValue: true
    });

    // Also measure ms per frame
    const fpsResult = await send('Runtime.evaluate', {
      expression: `
        new Promise(resolve => {
          let frames = 0;
          const start = performance.now();
          function count() {
            frames++;
            if (frames < 60) {
              requestAnimationFrame(count);
            } else {
              const elapsed = performance.now() - start;
              const msPerFrame = elapsed / frames;
              const fps = 1000 / msPerFrame;
              resolve({ msPerFrame: msPerFrame.toFixed(2), fps: fps.toFixed(1) });
            }
          }
          requestAnimationFrame(count);
        })
      `,
      awaitPromise: true,
      returnByValue: true
    });

    console.log('=== VILLA 3D PROFILE ===');
    console.log(JSON.stringify({
      ...evalResult.result.value,
      ...fpsResult.result.value
    }, null, 2));

    ws.close();
    cleanup();
  } catch(e) {
    cleanup();
    console.error('Error running profile:', e);
    process.exit(1);
  }
}

runProfile();
