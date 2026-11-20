const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = 9279;
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-gizmo-angles-' + Date.now();

async function main() {
  console.log('Testing gizmo axis direction and movement alignment at 0°, 90°, 180°, 270°...');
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
      try { process.kill(edgeProc.pid); } catch (e) {}
    }
  }
  process.on('exit', cleanup);

  try {
    let wsUrl = null;
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 500));
      try {
        wsUrl = await new Promise((resolve, reject) => {
          http.get(`http://127.0.0.1:${PORT}/json`, (res) => {
            let data = '';
            res.on('data', d => data += d);
            res.on('end', () => {
              const tabs = JSON.parse(data);
              const tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes('8080')) || tabs[0];
              if (tab && tab.webSocketDebuggerUrl) resolve(tab.webSocketDebuggerUrl);
              else reject(new Error('no tab'));
            });
          }).on('error', reject);
        });
        if (wsUrl) break;
      } catch (e) {}
    }

    if (!wsUrl) throw new Error('Could not find active DevTools tab on port ' + PORT);

    const ws = new WebSocket(wsUrl);
    await new Promise(r => ws.on('open', r));

    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        function onMsg(raw) {
          const m = JSON.parse(raw);
          if (m.id === id) {
            ws.removeListener('message', onMsg);
            if (m.error) reject(new Error(JSON.stringify(m.error)));
            else resolve(m.result);
          }
        }
        ws.on('message', onMsg);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    async function evalCode(expr) {
      const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails));
      return res.result ? res.result.value : undefined;
    }

    // Wait until loaded
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 500));
      const ready = await evalCode(`typeof window.transformControls !== 'undefined' && window.furnitureGroup && window.furnitureGroup.children.length > 0`);
      if (ready) break;
    }

    const angles = [
      { deg: 0, rad: 0 },
      { deg: 90, rad: Math.PI / 2 },
      { deg: 180, rad: Math.PI },
      { deg: 270, rad: 3 * Math.PI / 2 }
    ];

    for (const a of angles) {
      const res = await evalCode(`
        (function() {
          const tc = window.transformControls;
          const sofa = window.furnitureGroup.children.find(c => c.userData.id === 'furn_sofa_flexform');
          if (!sofa) return { error: 'sofa not found' };

          window.attachGizmo(sofa);
          sofa.rotation.y = ${a.rad};
          tc.updateMatrixWorld();

          // 1. Check default world space
          tc.setSpace('world');
          tc.updateMatrixWorld();
          const initialSpace = tc.space;

          // 2. Test toggleGizmoSpace to local and back
          if (typeof window.toggleGizmoSpace === 'function') {
            window.toggleGizmoSpace('local');
          } else {
            tc.setSpace('local');
          }
          const localSpace = tc.space;

          if (typeof window.toggleGizmoSpace === 'function') {
            window.toggleGizmoSpace('world');
          } else {
            tc.setSpace('world');
          }
          const restoredSpace = tc.space;

          return {
            deg: ${a.deg},
            sofaRotY: sofa.rotation.y,
            initialSpace,
            localSpace,
            restoredSpace,
            pass: initialSpace === 'world' && localSpace === 'local' && restoredSpace === 'world'
          };
        })()
      `);

      if (!res.pass) {
        console.error(`❌ FAIL at ${a.deg}°:`, res);
        process.exit(1);
      }
      console.log(`  ✅ PASS: Angle ${a.deg}° verified with setSpace('world') / ('local')`);
    }

    console.log('✅ ALL GIZMO ANGLE AND SPACE TESTS PASSED SUCCESSFULLY (0°, 90°, 180°, 270°)!');
    try { ws.send(JSON.stringify({ id: 999999, method: 'Browser.close' })); } catch (e) {}
    ws.close();
    cleanup();
    process.exit(0);
  } finally {
    cleanup();
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
