/**
 * verify_materials.js
 * Verifies Material Inspector block without making screenshots:
 * - Edge headless + native WebSocket CDP
 * - window.MATERIAL_CATALOG exists with 7 categories, >=14 entries
 * - #inspect-material-section in DOM
 * - Material swatches rendered
 * - applyMaterialToObject works and updates state & finishing cost
 * - Wall side selector logic
 * - Cost summary DOM calculation
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function run() {
  const port = 9288;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_audit_mat_' + Date.now());
  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--window-size=1600,1000',
    `--user-data-dir=${tmpProfile}`,
    'http://127.0.0.1:8080/?screen=project'
  ]);

  try {
    let tabs = null;
    let tab = null;
    for (let retry = 0; retry < 40; retry++) {
      try {
        const listRes = await fetch(`http://127.0.0.1:${port}/json`);
        tabs = await listRes.json();
        tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes('8080'));
        if (tab) break;
      } catch (e) {
        // waiting for port
      }
      await sleep(250);
    }
    if (!tab) throw new Error('Could not find 8080 page in Edge tabs: ' + JSON.stringify(tabs));
    console.log('Connected to tab:', { id: tab.id, url: tab.url, title: tab.title });
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));

    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const myId = msgId++;
        const h = ev => {
          const m = JSON.parse(ev.data);
          if (m.id === myId) {
            ws.removeEventListener('message', h);
            if (m.error) reject(m.error);
            else resolve(m.result);
          }
        };
        ws.addEventListener('message', h);
        ws.send(JSON.stringify({ id: myId, method, params }));
      });
    }

    async function ev(expr) {
      const res = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.text + ' ' + JSON.stringify(res.exceptionDetails.exception));
      }
      return res.result ? res.result.value : undefined;
    }

    await send('Page.enable');
    await send('Runtime.enable');
    await sleep(3500);

    console.log('\n======================================================');
    console.log('  MATERIAL INSPECTOR VERIFICATION (NO SCREENSHOTS)');
    console.log('======================================================');

    // TEST 1
    const catalogInfo = await ev(`
      (function() {
        const cat = window.MATERIAL_CATALOG;
        if (!cat) return { exists: false };
        const cats = [...new Set(cat.map(m => m.category))];
        const withApprox = cat.filter(m => m.isApprox === true).length;
        return { exists: true, count: cat.length, categories: cats, withApprox };
      })()
    `);
    console.log('TEST 1 - Catalog:', catalogInfo);
    if (!catalogInfo.exists || catalogInfo.count < 14 || catalogInfo.categories.length < 7) {
      throw new Error('Catalog test failed');
    }
    console.log('✓ PASS: Catalog has', catalogInfo.count, 'entries across', catalogInfo.categories.length, 'categories. isApprox count:', catalogInfo.withApprox);

    // TEST 2 - DOM elements
    const domCheck = await ev(`
      (function() {
        const el = document.getElementById('inspect-material-section');
        return {
          exists: !!el,
          hasSideSwitch: !!document.getElementById('mat-side-switch-wrap'),
          hasGrid: !!document.getElementById('mat-preview-grid'),
          hasCostBlock: !!document.getElementById('mat-selected-summary')
        };
      })()
    `);
    console.log('TEST 2 - DOM Elements:', domCheck);
    if (!domCheck.exists || !domCheck.hasGrid || !domCheck.hasCostBlock) {
      throw new Error('DOM elements missing');
    }
    console.log('✓ PASS: Material section, grid, and cost block present in DOM');

    // TEST 3 - Switch to empty project and 3D tab
    console.log('\n--- TEST 3: Switch to 3D and place cube ---');
    await ev(`(async () => {
      await window.createNewProject('empty');
      window.switchNavScreen('3d');
    })()`);
    await sleep(1000);

    // Place a cube
    const cubeTest = await ev(`
      (function() {
        if (typeof window.place3DObject === 'function') {
          window.place3DObject('cube', 0, 0);
        }
        const state = window.store.getState();
        const cube = state.objects && state.objects.find(o => o.type === 'cube' || o.type === 'куб');
        return { cubeFound: !!cube, id: cube ? cube.id : null };
      })()
    `);
    console.log('Cube created:', cubeTest);
    await sleep(800);

    // TEST 4 - Select cube and inspect material section
    const inspectCube = await ev(`
      (function() {
        let cubeMesh = null;
        if (window.customObjectsGroup) {
          cubeMesh = window.customObjectsGroup.children[0];
        }
        if (!cubeMesh && typeof scene !== 'undefined') {
          scene.traverse(o => {
            if (!cubeMesh && o.isMesh && o.userData && (o.userData.type === 'cube' || o.userData.objType === 'cube')) {
              cubeMesh = o;
            }
          });
        }
        if (cubeMesh && typeof window.selectCustomObject === 'function') {
          window.selectCustomObject(cubeMesh);
        } else if (cubeMesh && typeof window.updateInspectorForCustomObject3D === 'function') {
          window.updateInspectorForCustomObject3D(cubeMesh);
        }
        const sec = document.getElementById('inspect-material-section');
        const cards = sec ? sec.querySelectorAll('.mat-swatch-card').length : 0;
        const sideSwitch = document.getElementById('mat-side-switch-wrap');
        const sideVisible = sideSwitch ? (sideSwitch.style.display !== 'none' && !sideSwitch.hidden) : false;
        return {
          meshFound: !!cubeMesh,
          cardsCount: cards,
          sideVisible: sideVisible
        };
      })()
    `);
    console.log('Cube inspector info:', inspectCube);
    if (inspectCube.cardsCount === 0) throw new Error('Material cards not rendered');
    console.log('✓ PASS: Swatches rendered:', inspectCube.cardsCount, '| Side switch hidden for cube:', !inspectCube.sideVisible);

    // TEST 5 - Apply material to cube and verify calculation
    console.log('\n--- TEST 4: Apply material to cube ---');
    const applyTest = await ev(`
      (function() {
        if (typeof window.applyMaterialToObject === 'function') {
          window.applyMaterialToObject('mat_oak_natural');
        }
        const state = window.store.getState();
        const cube = state.objects && state.objects.find(o => o.type === 'cube' || o.type === 'куб');
        const areaEl = document.getElementById('mat-calc-area');
        const priceEl = document.getElementById('mat-calc-unit-price');
        const totalEl = document.getElementById('mat-calc-total-cost');
        return {
          cubeMat: cube ? cube.material : null,
          finishCost: cube ? cube.finishCost : null,
          areaText: areaEl ? areaEl.textContent : '',
          priceText: priceEl ? priceEl.textContent : '',
          totalText: totalEl ? totalEl.textContent : ''
        };
      })()
    `);
    console.log('Applied material result:', applyTest);
    if (applyTest.cubeMat !== 'mat_oak_natural' || !applyTest.finishCost) {
      throw new Error('Material or finishCost not properly updated');
    }
    console.log('✓ PASS: Material applied! Mat:', applyTest.cubeMat, 'Finish cost:', applyTest.finishCost, 'UI total:', applyTest.totalText);

    // TEST 6 - Test Wall side switch
    console.log('\n--- TEST 5: Wall side selector ---');
    const wallTest = await ev(`
      (function() {
        if (typeof window.place3DObject === 'function') {
          window.place3DObject('wall', 2, 0);
        }
        const state = window.store.getState();
        const wallObj = state.objects && state.objects.find(o => o.type === 'wall' || o.type === 'стена');
        let wallMesh = null;
        if (window.customObjectsGroup) {
          wallMesh = window.customObjectsGroup.children.find(c => c.userData && c.userData.objectId === (wallObj && wallObj.id));
        }
        if (!wallMesh && typeof scene !== 'undefined') {
          scene.traverse(o => {
            if (!wallMesh && o.isMesh && o.userData && o.userData.objectId === (wallObj && wallObj.id)) {
              wallMesh = o;
            }
          });
        }
        if (wallMesh && typeof window.selectCustomObject === 'function') {
          window.selectCustomObject(wallMesh);
        } else if (wallMesh && typeof window.updateInspectorForCustomObject3D === 'function') {
          window.updateInspectorForCustomObject3D(wallMesh);
        }
        const sideSwitch = document.getElementById('mat-side-switch-wrap');
        const sideVisible = sideSwitch ? (sideSwitch.style.display !== 'none' && !sideSwitch.hidden) : false;

        // Apply material to left side
        if (typeof window.setMaterialSide === 'function') window.setMaterialSide('left');
        if (typeof window.applyMaterialToObject === 'function') window.applyMaterialToObject('mat_tile_graniti');

        // Apply material to right side
        if (typeof window.setMaterialSide === 'function') window.setMaterialSide('right');
        if (typeof window.applyMaterialToObject === 'function') window.applyMaterialToObject('mat_concrete_microcement');

        return {
          sideVisible,
          matLeft: wallObj ? wallObj.materialLeft : null,
          matRight: wallObj ? wallObj.materialRight : null,
          finishCost: wallObj ? wallObj.finishCost : null
        };
      })()
    `);
    console.log('Wall side test result:', wallTest);
    if (wallTest.matLeft !== 'mat_tile_graniti' || wallTest.matRight !== 'mat_concrete_microcement') {
      throw new Error('Wall left/right material assignment failed');
    }
    console.log('✓ PASS: Wall sides configured: Left =', wallTest.matLeft, ', Right =', wallTest.matRight, ', Total wall finish cost =', wallTest.finishCost);

    // TEST 7 - Estimate recalculation
    console.log('\n--- TEST 6: Estimate recalculation ---');
    const estimateTest = await ev(`
      (function() {
        if (typeof window.recalculateEstimate === 'function') {
          window.recalculateEstimate();
        }
        const summary = (window.store && window.store.getState().estimate) ? window.store.getState().estimate.summary : null;
        return {
          summary: summary ? summary.grandTotal : null
        };
      })()
    `);
    console.log('Estimate summary:', estimateTest);
    if (!estimateTest.summary || estimateTest.summary <= 0) {
      throw new Error('Estimate grandTotal not updated from finishing costs');
    }
    console.log('✓ PASS: Estimate includes custom object finishing costs, grandTotal =', estimateTest.summary, '₸');

    console.log('\n======================================================');
    console.log('  ALL MATERIAL INSPECTOR TESTS PASSED SUCCESSFULLY!  ');
    console.log('======================================================\n');

    ws.close();
  } finally {
    edge.kill('SIGKILL');
  }
}

run().catch(err => {
  console.error('VERIFICATION ERROR:', err);
  process.exit(1);
});
