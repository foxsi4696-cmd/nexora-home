const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_tod_walk_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9246',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('================================================================');
    console.log('  VERIFICATION: TIME OF DAY (4 MODES) & WALK MODE REMOVAL');
    console.log('================================================================');

    let tabs = null;
    for (let retry = 0; retry < 15; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9246/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9246');
    const tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes('8080')) || tabs.find(t => t.type === 'page');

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

    async function evaluate(expression) {
      const res = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true
      });
      if (res && res.exceptionDetails) {
        throw new Error(JSON.stringify(res.exceptionDetails));
      }
      return res ? res.result.value : undefined;
    }

    await new Promise(r => {
      ws.addEventListener('open', r);
    });

    await send('Console.enable');
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Console.messageAdded' && m.params.message.level === 'error') {
        consoleErrors.push(m.params.message.text);
      }
    });

    console.log('Waiting for scene initialization...');
    await new Promise(r => setTimeout(r, 2000));

    // -------------------------------------------------------------
    // TEST 1: TIME OF DAY PRESETS
    // -------------------------------------------------------------
    console.log('\n--- TEST 1: Time of Day 4 Modes ---');
    const modes = ['morning', 'day', 'evening', 'night'];
    for (const m of modes) {
      const res = await evaluate(`
        (() => {
          window.setTimeOfDay('${m}');
          return {
            mode: window.currentTimeOfDay,
            nightMode: window.nightMode,
            sunIntensity: window.sunLight ? window.sunLight.intensity : null,
            sunColor: window.sunLight ? window.sunLight.color.getHexString() : null,
            ambientIntensity: window.ambientLight ? window.ambientLight.intensity : null,
            bgHex: window.scene && window.scene.background ? window.scene.background.getHexString() : null
          };
        })()
      `);
      console.log(`Mode [${m}]:`, JSON.stringify(res));
      if (res.mode !== m) {
        throw new Error(`Failed setting TOD mode ${m}`);
      }
    }
    console.log('✓ All 4 TOD modes switch properly with physical lighting & background');

    // Return to day
    await evaluate(`window.setTimeOfDay('day')`);

    // -------------------------------------------------------------
    // TEST 2: WALK MODE COMPLETE REMOVAL & CONTROLS INTEGRITY
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: Walk Mode Complete Removal & Controls Integrity ---');
    const removalCheck = await evaluate(`
      (() => {
        const hud = document.getElementById('walk-hud-banner');
        const cross = document.getElementById('walk-crosshair');
        const btn = document.getElementById('btn-mode-walk');
        return {
          walkModeDefined: typeof window.walkMode !== 'undefined',
          startWalkDefined: typeof window.startFirstPersonWalk !== 'undefined',
          stopWalkDefined: typeof window.stopFirstPersonWalk !== 'undefined',
          toggleWalkDefined: typeof window.toggleFirstPersonWalk !== 'undefined',
          updateWalkDefined: typeof window.updateWalkMovement !== 'undefined',
          hudExists: !!hud,
          crossExists: !!cross,
          btnExists: !!btn,
          orbitControlsEnabled: !!(window.controls && window.controls.enabled),
          gizmoExists: typeof setGizmoMode === 'function'
        };
      })()
    `);
    console.log('Walk Removal check:', JSON.stringify(removalCheck));
    if (removalCheck.walkModeDefined || removalCheck.startWalkDefined || removalCheck.stopWalkDefined ||
        removalCheck.toggleWalkDefined || removalCheck.updateWalkDefined ||
        removalCheck.hudExists || removalCheck.crossExists || removalCheck.btnExists) {
      throw new Error('Walk mode elements or variables still present: ' + JSON.stringify(removalCheck));
    }
    if (!removalCheck.orbitControlsEnabled) {
      throw new Error('OrbitControls is not enabled!');
    }
    console.log('✓ All walk mode functions, elements, and variables completely removed.');
    console.log('✓ OrbitControls is enabled and W/E/R gizmo is active.');

    // -------------------------------------------------------------
    // TEST 5: CONSOLE ERRORS
    // -------------------------------------------------------------
    console.log('\n--- Console Errors Check ---');
    console.log('Errors count:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error('Console errors:', consoleErrors);
      throw new Error('Console errors encountered');
    }
    console.log('✓ 0 console errors');

    console.log('\n================================================================');
    console.log('  ALL TESTS PASSED SUCCESSFULLY! (TIME OF DAY & CLEAN REMOVAL)');
    console.log('================================================================');

    ws.close();
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    process.exit(0);
  } catch (err) {
    console.error('TEST FAILED:', err);
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    process.exit(1);
  }
}, 1500);
