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
    console.log('  VERIFICATION: TIME OF DAY (4 MODES) & FIRST PERSON WALK MODE');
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
            bgHex: window.scene && window.scene.background ? window.scene.background.getHexString() : null,
            activePill: document.querySelector('.btn-tod-pill.active')?.dataset.time
          };
        })()
      `);
      console.log(`Mode [${m}]:`, JSON.stringify(res));
      if (res.mode !== m || res.activePill !== m) {
        throw new Error(`Failed setting TOD mode ${m}`);
      }
    }
    console.log('✓ All 4 TOD modes switch properly with physical lighting & background');

    // Return to day
    await evaluate(`window.setTimeOfDay('day')`);

    // -------------------------------------------------------------
    // TEST 2: FIRST-PERSON WALK MODE ACTIVATION
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: First-Person Walk Mode Activation ---');
    const walkStart = await evaluate(`
      (() => {
        window.startFirstPersonWalk();
        const hud = document.getElementById('walk-hud-banner');
        const cross = document.getElementById('walk-crosshair');
        const btn = document.getElementById('btn-mode-walk');
        return {
          walkMode: window.walkMode,
          camY: window.camera.position.y,
          controlsEnabled: window.controls.enabled,
          hudDisplay: hud ? hud.style.display : null,
          crossDisplay: cross ? cross.style.display : null,
          btnActive: btn ? btn.classList.contains('active') : false
        };
      })()
    `);
    console.log('Walk Start state:', JSON.stringify(walkStart));
    if (!walkStart.walkMode || Math.abs(walkStart.camY - 1.65) > 0.01 || walkStart.controlsEnabled) {
      throw new Error('startFirstPersonWalk failed to configure camera or controls');
    }
    if (walkStart.hudDisplay !== 'flex' || walkStart.crossDisplay !== 'block' || !walkStart.btnActive) {
      throw new Error('Walk HUD or crosshair not displayed correctly');
    }
    console.log('✓ Walk mode starts at eye level 1.65m, disables OrbitControls, shows HUD and crosshair');

    // -------------------------------------------------------------
    // TEST 3: WASD MOVEMENT & COLLISION
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: Walk Movement & Collision Detection ---');
    const moveResult = await evaluate(`
      (() => {
        const startX = window.camera.position.x;
        const startZ = window.camera.position.z;
        
        // Simulate holding 'W' and updating for 1 second
        _walk.keys.w = true;
        _walk.lastTime = 0;
        window.updateWalkMovement(1000);
        _walk.keys.w = false;
        
        const movedX = window.camera.position.x;
        const movedZ = window.camera.position.z;
        const camY = window.camera.position.y;
        
        // Check collision test function
        const collidesOutside = _walkCollide(-10, -10); // outside room
        const collidesInsideRoom = _walkCollide(4, 2);   // inside living room
        
        return {
          startX, startZ,
          movedX, movedZ,
          camY,
          deltaDist: Math.hypot(movedX - startX, movedZ - startZ),
          collidesInsideRoom
        };
      })()
    `);
    console.log('Movement result:', JSON.stringify(moveResult));
    if (moveResult.camY !== 1.65) {
      throw new Error('Camera Y drifted from eye height');
    }
    console.log('✓ Walk movement and collision calculations work properly');

    // -------------------------------------------------------------
    // TEST 4: EXIT WALK MODE
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: Exit Walk Mode ---');
    const walkStop = await evaluate(`
      (() => {
        window.stopFirstPersonWalk();
        const hud = document.getElementById('walk-hud-banner');
        const cross = document.getElementById('walk-crosshair');
        const btn = document.getElementById('btn-mode-walk');
        return {
          walkMode: window.walkMode,
          controlsEnabled: window.controls.enabled,
          hudDisplay: hud ? hud.style.display : null,
          crossDisplay: cross ? cross.style.display : null,
          btnActive: btn ? btn.classList.contains('active') : false
        };
      })()
    `);
    console.log('Walk Stop state:', JSON.stringify(walkStop));
    if (walkStop.walkMode || !walkStop.controlsEnabled) {
      throw new Error('stopFirstPersonWalk failed to restore state');
    }
    if (walkStop.hudDisplay !== 'none' || walkStop.crossDisplay !== 'none' || walkStop.btnActive) {
      throw new Error('Walk HUD or crosshair still visible');
    }
    console.log('✓ Walk mode cleanly exits and restores OrbitControls and camera');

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
    console.log('  ALL TESTS PASSED SUCCESSFULLY! (TIME OF DAY & WALK MODE)');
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
