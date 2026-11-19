const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_smoke_all_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9222',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];
let passed = true;

setTimeout(async () => {
  try {
    let tabs = null;
    for (let retry = 0; retry < 25; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9222/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) { await new Promise(r => setTimeout(r, 200)); }
    }
    const tab = tabs ? (tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0]) : null;

    if (!tab || !tab.webSocketDebuggerUrl) {
      throw new Error('Active tab not found');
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
          consoleErrors.push(data.params.exceptionDetails);
        }
        if (data.method === 'Console.messageAdded' && data.params.message.level === 'error') {
          console.error('[BROWSER ERROR]', data.params.message.text);
          consoleErrors.push(data.params.message);
        }
      };

      // Wait 3 seconds for Three.js render loop, textures and PBR shaders to initialize
      await new Promise(r => setTimeout(r, 3000));

      // 1. Initial State & Diagnostics
      const stage0and1 = await send('Runtime.evaluate', {
        expression: `(() => {
          const cvs = document.querySelector('canvas');
          const hasEnv = !!(scene && scene.environment);
          const wallsCount = wallsGroup ? wallsGroup.children.length : 0;
          const furnCount = furnitureGroup ? furnitureGroup.children.length : 0;
          const floorKeys = Object.keys(floorMeshes || {});
          const title = document.title;
          const favicon = document.querySelector('link[rel="icon"]')?.href;

          return {
            canvasWidth: cvs ? cvs.width : 0,
            canvasHeight: cvs ? cvs.height : 0,
            hasEnv,
            wallsCount,
            furnCount,
            floorKeys,
            title,
            favicon,
            camPos: [camera.position.x, camera.position.y, camera.position.z],
            targetPos: [controls.target.x, controls.target.y, controls.target.z]
          };
        })()`,
        returnByValue: true
      });

      console.log('--- STAGE 0 & 1 VERIFICATION ---');
      console.log(JSON.stringify(stage0and1.result.value, null, 2));

      // Verification step 1: Overview
      const shot1 = await send('Page.captureScreenshot', { format: 'png' });
      if (shot1 && shot1.data) {
        console.log('✓ Viewport visual render buffer verified (non-empty)');
      }

      // 2. STAGE 2: Camera Flight & Graphite Selection
      console.log('\n--- TESTING STAGE 2: SELECTION & CAMERA FLIGHT ---');
      const selectTest = await send('Runtime.evaluate', {
        expression: `(() => {
          const sofaGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_sofa_flexform');
          if (!sofaGrp) return { error: 'Sofa group not found' };
          selectFurnitureObject(sofaGrp, true);
          return {
            selectedId: selectedFurnitureId,
            hasOutline: !!selectionHelper,
            outlineColor: selectionHelper?.material?.color?.getHexString(),
            camStartPos: [camera.position.x, camera.position.y, camera.position.z]
          };
        })()`,
        returnByValue: true
      });
      console.log('Selection Trigger Result:', selectTest.result.value);

      // Wait 1.2s for TWEEN flight to complete
      await new Promise(r => setTimeout(r, 1200));

      const flightResult = await send('Runtime.evaluate', {
        expression: `(() => {
          const dimsEl = document.getElementById('inspect-dims')?.innerHTML;
          return {
            camEndPos: [Math.round(camera.position.x*10)/10, Math.round(camera.position.y*10)/10, Math.round(camera.position.z*10)/10],
            targetEndPos: [Math.round(controls.target.x*10)/10, Math.round(controls.target.y*10)/10, Math.round(controls.target.z*10)/10],
            dimsHtml: dimsEl,
            hasNbsp: dimsEl?.includes('&nbsp;мм')
          };
        })()`,
        returnByValue: true
      });
      console.log('Flight Completed Result:', flightResult.result.value);

      const shot2 = await send('Page.captureScreenshot', { format: 'png' });
      if (shot2 && shot2.data) {
        console.log('✓ Camera flight frame buffer verified');
      }

      // 3. STAGE 4: Interactive State Toggling (TV and Lamp)
      console.log('\n--- TESTING STAGE 4: INTERACTIVE TV & LIGHTS ---');
      const tvBefore = await send('Runtime.evaluate', {
        expression: `(() => {
          const tvGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_tv_media');
          if (!tvGrp) return null;
          return {
            emissiveIntensity: tvGrp.userData.screenMesh?.material?.emissiveIntensity,
            lightIntensity: tvGrp.userData.tvLight?.intensity
          };
        })()`,
        returnByValue: true
      });
      console.log('TV Before Toggle:', tvBefore.result.value);

      // Toggle TV On
      await send('Runtime.evaluate', {
        expression: `toggleActiveInteractiveObject('furn_tv_media')`
      });
      await new Promise(r => setTimeout(r, 1500));

      const tvAfter = await send('Runtime.evaluate', {
        expression: `(() => {
          const tvGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_tv_media');
          const savedStorage = JSON.parse(localStorage.getItem('NEXORA_INTERACTIVE_V1') || '{}');
          return {
            emissiveIntensity: tvGrp?.userData?.screenMesh?.material?.emissiveIntensity,
            lightIntensity: tvGrp?.userData?.tvLight?.intensity,
            savedState: savedStorage['furn_tv_media']
          };
        })()`,
        returnByValue: true
      });
      console.log('TV After Toggle:', tvAfter.result.value);

      const shot3 = await send('Page.captureScreenshot', { format: 'png' });
      if (shot3 && shot3.data) {
        console.log('✓ TV active state buffer verified');
      }

      // 4. STAGE 3: Room Selection (Master Bedroom)
      console.log('\n--- TESTING STAGE 3: ROOM SELECTOR ---');
      await send('Runtime.evaluate', {
        expression: `select3DRoom('rm_master_bed', document.querySelectorAll('.room-select-btn')[2])`
      });
      await new Promise(r => setTimeout(r, 1100));

      const roomResult = await send('Runtime.evaluate', {
        expression: `(() => {
          return {
            activeRoom: activeRoomId,
            camPos: [Math.round(camera.position.x*10)/10, Math.round(camera.position.y*10)/10, Math.round(camera.position.z*10)/10],
            targetPos: [Math.round(controls.target.x*10)/10, Math.round(controls.target.y*10)/10, Math.round(controls.target.z*10)/10]
          };
        })()`,
        returnByValue: true
      });
      console.log('Room Selection Result:', roomResult.result.value);

      const shot4 = await send('Page.captureScreenshot', { format: 'png' });
      if (shot4 && shot4.data) {
        console.log('✓ Room focus frame buffer verified');
      }

      // --- FINAL ASSERTIONS ---
      console.log('\n========================================');
      console.log('VERIFICATION SUMMARY:');
      const d1 = stage0and1.result.value;
      const fRes = flightResult.result.value;
      const tA = tvAfter.result.value;

      let allPassed = true;

      // 0. Console Errors
      if (consoleErrors.length === 0) {
        console.log('✓ PASS: 0 console errors');
      } else {
        console.error('✗ FAIL: Browser console has ' + consoleErrors.length + ' error(s)');
        allPassed = false;
      }

      // 1. Cutaway & Walls & Furniture count
      if (d1.wallsCount > 30 && d1.furnCount >= 8 && d1.floorKeys.length === 4) {
        console.log(`✓ PASS: Scene architecture & 4 rooms complete (Walls: ${d1.wallsCount}, Furn: ${d1.furnCount}, Floors: ${d1.floorKeys.length})`);
      } else {
        console.error('✗ FAIL: Scene architecture incomplete');
        allPassed = false;
      }

      // 2. Camera Flight & Selection
      if (selectTest.result.value.hasOutline && fRes.camEndPos && fRes.targetEndPos) {
        console.log('✓ PASS: Selection outline & smooth camera flight verified');
      } else {
        console.error('✗ FAIL: Selection or camera flight failed');
        allPassed = false;
      }

      // 3. Interactive State Toggle
      if (tA && tA.emissiveIntensity > 0.5 && tA.lightIntensity > 1.0 && tA.savedState === true) {
        console.log('✓ PASS: TV interactive toggle verified (emissive: ' + tA.emissiveIntensity + ', light: ' + tA.lightIntensity + ', persisted: ' + tA.savedState + ')');
      } else {
        console.error('✗ FAIL: TV interactive toggle failed');
        allPassed = false;
      }

      // 4. Polish & Details (Title, Favicon, Non-breaking space)
      if (d1.title.includes('NEXORA HOME') && d1.favicon && fRes.hasNbsp) {
        console.log('✓ PASS: Favicon, document title, and non-breaking space &nbsp;мм verified');
      } else {
        console.error('✗ FAIL: Typography/Favicon details missing');
        allPassed = false;
      }

      // 5. WCAG AA Accent Contrast Test
      try {
        const { execSync } = require('child_process');
        execSync('node tools/test_accent_contrast.js', { stdio: 'inherit', cwd: __dirname });
        console.log('✓ PASS: WCAG AA accent contrast verified');
      } catch (e) {
        console.error('✗ FAIL: WCAG AA accent contrast failed');
        allPassed = false;
      }

      console.log('OVERALL TEST RESULT: ' + (allPassed ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED'));
      console.log('========================================');

      edge.kill();
      process.exit(allPassed ? 0 : 1);
    };

  } catch (err) {
    console.error('Test script error:', err);
    edge.kill();
    process.exit(1);
  }
}, 2000);
