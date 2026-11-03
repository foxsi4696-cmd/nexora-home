const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_roof_test_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9223',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

function cleanup() {
  try { edge.kill(); } catch (e) {}
  try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(1); });

console.log('=== TEST SUITE: Villa Roof Cutaway vs Exterior & Estimate ===\n');

(async () => {
  try {
    let tabs = null;
    for (let retry = 0; retry < 25; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9223/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 300));
      }
    }
    if (!tabs) throw new Error('No Edge tab found');
    const tab = tabs.find(t => t.url && t.url.includes('8080')) || tabs[0];
    if (!tab) throw new Error('No Edge page tab found');

    const ws = new WebSocket(tab.webSocketDebuggerUrl);

    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const handler = (event) => {
          const res = JSON.parse(event.data);
          if (res.id === id) {
            ws.removeEventListener('message', handler);
            if (res.error) reject(res.error);
            else resolve(res.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await new Promise(r => ws.addEventListener('open', r));
    console.log('--- CDP connected to 3D Viewport ---');

    // Wait for Three.js scene ready
    for (let i = 0; i < 40; i++) {
      try {
        const res = await send('Runtime.evaluate', {
          expression: `(async () => {
            if (typeof window.switchNavScreen === 'function') window.switchNavScreen('3d');
            if (typeof window.openProject === 'function') await window.openProject('proj_villa_108');
            return !!(window._nexora3D_roofGroup && window.setHouseViewMode);
          })()`,
          returnByValue: true,
          awaitPromise: true
        });
        if (res && res.result && res.result.value) break;
      } catch (e) {}
      await new Promise(r => setTimeout(r, 250));
    }

    // TEST 1: Initial state (Cutaway mode by default)
    console.log('--- TEST 1: Cutaway Mode (Режим «Разрез») ---');
    const cutawayRes = await send('Runtime.evaluate', {
      expression: `(() => {
        const rg = window._nexora3D_roofGroup;
        if (!rg) return { error: 'roofGroup not found' };
        let allChildrenHidden = true;
        let childCount = rg.children.length;
        rg.traverse(child => {
          if (child.isMesh && child.visible) allChildrenHidden = false;
        });
        return {
          isCutaway: !!window.isCutaway,
          roofGroupVisible: rg.visible,
          childCount,
          allChildrenHidden,
          posY: rg.position.y
        };
      })()`,
      returnByValue: true
    });

    const cutData = cutawayRes.result.value;
    console.log('Cutaway mode state:', cutData);
    assert.strictEqual(cutData.isCutaway, true, 'isCutaway must be true');
    assert.strictEqual(cutData.roofGroupVisible, false, 'roofGroup.visible must be false in cutaway mode');
    assert.strictEqual(cutData.allChildrenHidden, true, 'All roof child meshes must have visible=false in cutaway mode');
    assert.strictEqual(cutData.posY, 0, 'roofGroup.position.y must be 0');
    console.log('  ✅ PASS: In cutaway mode, roofGroup and all child meshes are strictly hidden (visible=false)');

    // TEST 2: Switch to Exterior mode (Режим «Экстерьер с кровлей / Фасад»)
    console.log('\n--- TEST 2: Exterior Mode (Режим «Экстерьер с кровлей») ---');
    const facadeRes = await send('Runtime.evaluate', {
      expression: `(() => {
        window.setHouseViewMode('facade');
        const rg = window._nexora3D_roofGroup;
        let allChildrenVisible = true;
        let childCount = rg.children.length;
        let slabY = null;
        rg.traverse(child => {
          if (child.isMesh) {
            if (!child.visible) allChildrenVisible = false;
            if (child.position && slabY === null) slabY = child.position.y;
          }
        });
        return {
          isCutaway: !!window.isCutaway,
          roofGroupVisible: rg.visible,
          childCount,
          allChildrenVisible,
          groupPosY: rg.position.y,
          slabPosY: slabY
        };
      })()`,
      returnByValue: true
    });

    const facadeData = facadeRes.result.value;
    console.log('Exterior mode state:', facadeData);
    assert.strictEqual(facadeData.isCutaway, false, 'isCutaway must be false in exterior mode');
    assert.strictEqual(facadeData.roofGroupVisible, true, 'roofGroup.visible must be true in exterior mode');
    assert.strictEqual(facadeData.allChildrenVisible, true, 'All roof meshes must be visible in exterior mode');
    assert.strictEqual(facadeData.groupPosY, 0, 'roofGroup.position.y must be exactly 0 (unmoved)');
    assert.strictEqual(Math.round(facadeData.slabPosY * 1000) / 1000, 3.175, 'roofSlab Y must remain at original 3.175m');
    console.log('  ✅ PASS: In exterior mode, roofGroup.visible=true, meshes visible=true, Y position unshifted (3.175m)');

    // TEST 3: sync3DFloorVisibility in both modes
    console.log('\n--- TEST 3: sync3DFloorVisibility across Floor Modes ---');
    const syncTestRes = await send('Runtime.evaluate', {
      expression: `(() => {
        const results = [];
        
        // Exterior mode + all floors
        window.setHouseViewMode('facade');
        if (window.sync3DFloorVisibility) window.sync3DFloorVisibility();
        results.push({ test: 'facade_all', visible: window._nexora3D_roofGroup.visible, posY: window._nexora3D_roofGroup.position.y });

        // Exterior mode + active floor 1 (top floor for 1-storey villa)
        if (window.NexoraBuilder) window.NexoraBuilder.setFloorViewMode('active');
        if (window.sync3DFloorVisibility) window.sync3DFloorVisibility();
        results.push({ test: 'facade_active_top', visible: window._nexora3D_roofGroup.visible });

        // Cutaway mode + all floors
        window.setHouseViewMode('cutaway');
        if (window.NexoraBuilder) window.NexoraBuilder.setFloorViewMode('all');
        if (window.sync3DFloorVisibility) window.sync3DFloorVisibility();
        results.push({ test: 'cutaway_all', visible: window._nexora3D_roofGroup.visible });

        // Cutaway mode + active floor
        if (window.NexoraBuilder) window.NexoraBuilder.setFloorViewMode('active');
        if (window.sync3DFloorVisibility) window.sync3DFloorVisibility();
        results.push({ test: 'cutaway_active', visible: window._nexora3D_roofGroup.visible });

        // Restore normal
        window.setHouseViewMode('cutaway');
        if (window.NexoraBuilder) window.NexoraBuilder.setFloorViewMode('all');
        if (window.sync3DFloorVisibility) window.sync3DFloorVisibility();

        return results;
      })()`,
      returnByValue: true
    });

    const syncResults = syncTestRes.result.value;
    console.log('sync3DFloorVisibility results:', syncResults);
    assert.strictEqual(syncResults.find(r => r.test === 'facade_all').visible, true);
    assert.strictEqual(syncResults.find(r => r.test === 'facade_all').posY, 0);
    assert.strictEqual(syncResults.find(r => r.test === 'facade_active_top').visible, true);
    assert.strictEqual(syncResults.find(r => r.test === 'cutaway_all').visible, false);
    assert.strictEqual(syncResults.find(r => r.test === 'cutaway_active').visible, false);
    console.log('  ✅ PASS: sync3DFloorVisibility respects isCutaway and keeps roof hidden in cutaway and shown in exterior');

    // TEST 4: Villa Baseline Estimate in Code
    console.log('\n--- TEST 4: Clean Villa Baseline Estimate ---');
    const Store = require('./nexora-data.js');
    Store.init();
    const est = Store.recalculateEstimate();
    assert.strictEqual(est.summary.grandTotal, 66120000, `Clean villa total must be 66 120 000 ₸, got ${est.summary.grandTotal}`);
    console.log('  ✅ PASS: Clean Villa estimate is strictly 66 120 000 ₸');

    console.log('\n========================================');
    console.log('ALL VILLA ROOF & CUTAWAY TESTS PASSED!');
    console.log('========================================');
    ws.close();
    cleanup();
    process.exit(0);

  } catch (err) {
    console.error('Test error:', err);
    cleanup();
    process.exit(1);
  }
})();
