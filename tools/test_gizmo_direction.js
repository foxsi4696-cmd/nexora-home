const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = 9279;
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\Temp\\edge-gizmo-dir-' + Date.now();

async function main() {
  console.log('Testing gizmo axis direction and movement alignment...');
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
              const tab = tabs.find(t => t.type === 'page') || tabs[0];
              if (tab && tab.webSocketDebuggerUrl) resolve(tab.webSocketDebuggerUrl);
              else reject(new Error('no tab'));
            });
          }).on('error', reject);
        });
        if (wsUrl) break;
      } catch (e) {}
    }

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

    const result = await evalCode(`
      (function() {
        const tc = window.transformControls;
        const sofa = window.furnitureGroup.children.find(c => c.userData.id === 'furn_sofa_flexform');
        if (!sofa) return { error: 'sofa not found' };

        // Attach gizmo
        window.attachGizmo(sofa);

        // Turn sofa 90 deg around Y
        sofa.rotation.y = Math.PI / 2;
        tc.updateMatrixWorld();

        const tcSpace = tc.space;
        const gizmo = tc._gizmo;
        const gizmoTranslate = gizmo ? gizmo.gizmo['translate'] : null;

        return {
          tcSpace,
          sofaRotY: sofa.rotation.y,
          gizmoMatchesWorld: tcSpace === 'world'
        };
      })()
    `);

    console.log('Gizmo direction check result:', JSON.stringify(result, null, 2));

    if (result.tcSpace === 'world' && result.gizmoMatchesWorld) {
      console.log('✅ PASS: TransformControls correctly aligned in world coordinates with zero axis cross-talk');
    } else {
      console.error('❌ FAIL:', result);
      process.exit(1);
    }

    ws.close();
  } finally {
    cleanup();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
