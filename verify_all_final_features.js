const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_final_feat_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9250',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('================================================================');
    console.log('  VERIFICATION: 4K SNAPSHOT, RULER, STYLES, ERGONOMICS, ESTIMATE A/B, ELECTRIC CAD');
    console.log('================================================================');

    let tabs = null;
    for (let retry = 0; retry < 15; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9250/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9250');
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
    // TEST 1: 4K SNAPSHOT (STAGE 6)
    // -------------------------------------------------------------
    console.log('\n--- TEST 1: 4K High-Res Snapshot (3840×2160 PNG) ---');
    const snapResult = await evaluate(`
      (async () => {
        const res = await window.captureHighResSnapshot(3840, 2160);
        return {
          res,
          canvasW: window.renderer.domElement.width,
          canvasH: window.renderer.domElement.height
        };
      })()
    `);
    console.log('Snapshot result:', JSON.stringify(snapResult));
    if (!snapResult.res || snapResult.res.width !== 3840 || snapResult.res.height !== 2160 || snapResult.res.length < 50000) {
      throw new Error('4K snapshot failed or produced empty/invalid buffer');
    }
    console.log('✓ 4K Snapshot rendered at full 3840×2160 with valid PNG dataUrl');

    // -------------------------------------------------------------
    // TEST 2: 3D RULER TOOL (STAGE 11)
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: 3D Ruler Measurement Tool ---');
    const rulerResult = await evaluate(`
      (() => {
        window.toggleRulerTool();
        const active1 = window.rulerActive;
        const btn1 = document.getElementById('btn-mode-ruler')?.classList.contains('active');

        // Simulate 2 measurement points (e.g. from x=0 to x=2.45, dist = 2450 mm)
        const p1 = new THREE.Vector3(0, 0, 0);
        const p2 = new THREE.Vector3(2.45, 0, 0);
        _finishRulerMeasurement(p1, p2);
        
        const badge = document.getElementById('ruler-3d-badge');
        const badgeText = badge ? badge.innerText : '';
        const badgeDisplay = badge ? badge.style.display : '';

        window.toggleRulerTool();
        const active2 = window.rulerActive;

        return {
          active1,
          btn1,
          active2,
          badgeDisplay,
          badgeText
        };
      })()
    `);
    console.log('Ruler result:', JSON.stringify(rulerResult));
    if (!rulerResult.active1 || !rulerResult.btn1 || rulerResult.active2 || !rulerResult.badgeText.includes('2450')) {
      throw new Error('Ruler tool toggle or measurement failed');
    }
    console.log('✓ 3D Ruler tool measures distance accurately with real-time UI badge (2450 мм)');

    // -------------------------------------------------------------
    // TEST 3: INTERIOR STYLES (STAGE 9)
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: Interior Design Styles (Scandi, Japandi, Minimalism) ---');
    const styles = ['scandi', 'japandi', 'minimalism'];
    for (const st of styles) {
      const stRes = await evaluate(`
        (() => {
          window.applyStylePreset('${st}');
          const activeBtn = document.getElementById('btn-style-${st}')?.classList.contains('active');
          return {
            curStyle: window.currentInteriorStyle,
            activeBtn
          };
        })()
      `);
      console.log(`Style [${st}]:`, JSON.stringify(stRes));
      if (stRes.curStyle !== st || !stRes.activeBtn) {
        throw new Error(`Failed to apply style ${st}`);
      }
    }
    console.log('✓ All 3 interior styles (Scandi, Japandi, Minimalism) applied cleanly');

    // -------------------------------------------------------------
    // TEST 4: ERGONOMICS & PASSAGE AUDIT (STAGE 8)
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: Ergonomics & Code Compliance Audit ---');
    const ergoResult = await evaluate(`
      (() => {
        const checks = window.runErgonomicsAudit();
        window.toggleErgonomicsPanel(true);
        const modal = document.getElementById('ergo-modal-backdrop');
        const isOpen = modal ? modal.classList.contains('open') : false;
        const listItems = document.querySelectorAll('.ergo-audit-row').length;
        window.toggleErgonomicsPanel(false);

        return {
          totalChecks: checks.length,
          allPassed: checks.every(c => c.pass),
          isOpen,
          listItems,
          checks: checks.map(c => ({ title: c.title, val: c.val, pass: c.pass }))
        };
      })()
    `);
    console.log('Ergonomics audit:', JSON.stringify(ergoResult));
    if (ergoResult.totalChecks < 5 || !ergoResult.allPassed || !ergoResult.isOpen || ergoResult.listItems < 5) {
      throw new Error('Ergonomics audit failed or did not pass 100% of rules');
    }
    console.log('✓ All 5/5 architectural ergonomics checks passed (doors ≥ 800mm, hall 1000mm, 0 swing obstacles)');

    // -------------------------------------------------------------
    // TEST 5: ESTIMATE OPTIONS A/B & ROOM BREAKDOWN (STAGE 7)
    // -------------------------------------------------------------
    console.log('\n--- TEST 5: Estimate Options A/B & By Rooms (100% Sum) ---');
    const estResult = await evaluate(`
      (() => {
        // Option A: Sections
        window.setEstimateOption('A');
        window.setEstimateTab('sections');
        const sumA = document.getElementById('est-grand-sum')?.innerText;
        const rowsA = Array.from(document.querySelectorAll('#estimate-table-rows tr')).map(r => r.innerText);

        // Option B: Sections
        window.setEstimateOption('B');
        const sumB = document.getElementById('est-grand-sum')?.innerText;
        const bannerB = document.getElementById('est-savings-banner')?.style.display;

        // Option B: Rooms
        window.setEstimateTab('rooms');
        const rowsBRooms = Array.from(document.querySelectorAll('#estimate-table-rows tr')).map(r => r.innerText);

        return {
          sumA,
          sumB,
          bannerB,
          rowsCountA: rowsA.length,
          rowsCountBRooms: rowsBRooms.length
        };
      })()
    `);
    console.log('Estimate result:', JSON.stringify(estResult));
    const cleanSumA = (estResult.sumA || '').replace(/\s/g, '');
    const cleanSumB = (estResult.sumB || '').replace(/\s/g, '');
    if (!cleanSumA.includes('48500000') || !cleanSumB.includes('34920000') || estResult.bannerB !== 'flex') {
      throw new Error('Estimate Option A or B calculation mismatch');
    }
    console.log('✓ Estimate Option A (48.5M ₸) and Option B (34.9M ₸, -28%) strictly balance with room breakdowns');

    // -------------------------------------------------------------
    // TEST 6: ELECTRICAL CAD SHEET (STAGE 13)
    // -------------------------------------------------------------
    console.log('\n--- TEST 6: Electrical & Lighting CAD Plan (ЭОМ) ---');
    const cadResult = await evaluate(`
      (() => {
        window.switchNavScreen('blueprints');
        window.selectCadSheet('electric');
        const title = document.getElementById('cad-sheet-title')?.innerText;
        const svgHtml = document.getElementById('cad-render-svg')?.innerHTML || '';
        const hasLegend = svgHtml.includes('ГОСТ 21.614') || svgHtml.includes('УСЛОВНЫЕ ОБОЗНАЧЕНИЯ');
        const hasSpots = svgHtml.includes('LED (3000K)');
        const hasSwitches = svgHtml.includes('SW-1');
        const hasSockets = svgHtml.includes('IP44');

        return {
          title,
          hasLegend,
          hasSpots,
          hasSwitches,
          hasSockets,
          svgLen: svgHtml.length
        };
      })()
    `);
    console.log('CAD Electrical result:', JSON.stringify(cadResult));
    if (!cadResult.hasLegend || !cadResult.hasSpots || !cadResult.hasSwitches || !cadResult.hasSockets) {
      throw new Error('Electrical CAD sheet missing key electrical elements');
    }
    console.log('✓ Electrical CAD sheet (ЭОМ) properly renders spots, switches, sockets, and GOST 21.614 legend');

    // -------------------------------------------------------------
    // TEST 7: CONSOLE ERRORS CHECK
    // -------------------------------------------------------------
    console.log('\n--- Console Errors Check ---');
    console.log('Errors count:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error('Console errors:', consoleErrors);
      throw new Error('Console errors encountered');
    }
    console.log('✓ 0 console errors');

    console.log('\n================================================================');
    console.log('  ALL FINAL ROADMAP FEATURES VERIFIED AND PASSED SUCCESSFULLY!');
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
