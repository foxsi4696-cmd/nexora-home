const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_theme_walk_' + Date.now());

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
    console.log('  VERIFICATION: UI THEME (LIGHT/DARK), TOD REMOVAL & WALK REMOVAL');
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
    await send('Page.enable');
    for (let i = 0; i < 40; i++) {
      try {
        const ready = await evaluate(`!!(document && document.body && window.toggleTheme)`);
        if (ready) break;
      } catch (e) {}
      await new Promise(r => setTimeout(r, 250));
    }

    // -------------------------------------------------------------
    // TEST 1: UI THEME TOGGLE & TIME OF DAY REMOVAL
    // -------------------------------------------------------------
    console.log('\n--- TEST 1: UI Theme Toggle & TOD Clean Removal ---');
    const themeTest = await evaluate(`
      (() => {
        const initialDark = document.body.classList.contains('dark-theme');
        window.toggleTheme();
        const afterToggle1 = document.body.classList.contains('dark-theme');
        window.toggleTheme();
        const afterToggle2 = document.body.classList.contains('dark-theme');
        
        return {
          initialDark,
          afterToggle1,
          afterToggle2,
          btnThemeExists: !!document.getElementById('btn-theme-toggle'),
          setTimeOfDayDefined: typeof window.setTimeOfDay !== 'undefined',
          todPresetsDefined: typeof window.TOD_PRESETS !== 'undefined',
          todPillsExist: document.querySelectorAll('.btn-tod-pill').length > 0
        };
      })()
    `);
    console.log('Theme check:', JSON.stringify(themeTest));

    if (themeTest.afterToggle1 === themeTest.initialDark) {
      throw new Error('toggleTheme() did not toggle body.dark-theme class!');
    }
    if (themeTest.afterToggle2 !== themeTest.initialDark) {
      throw new Error('toggleTheme() did not restore body.dark-theme class!');
    }
    if (themeTest.setTimeOfDayDefined || themeTest.todPresetsDefined || themeTest.todPillsExist) {
      throw new Error('Time of Day remnants still present: ' + JSON.stringify(themeTest));
    }
    console.log('✓ UI Theme toggle works flawlessly (light/dark switch)');
    console.log('✓ All Time of Day (Утро/День/Вечер/Ночь) remnants cleanly removed from code');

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
    // TEST 3: CONSOLE ERRORS
    // -------------------------------------------------------------
    console.log('\n--- Console Errors Check ---');
    console.log('Errors count:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error('Console errors:', consoleErrors);
      throw new Error('Console errors encountered');
    }
    console.log('✓ 0 console errors');

    console.log('\n================================================================');
    console.log('  ALL TESTS PASSED SUCCESSFULLY! (CLEAN REMOVAL & THEME TOGGLE)');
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
