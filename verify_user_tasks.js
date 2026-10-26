/**
 * Comprehensive verification of Tasks 1-5 with CDP Screenshots
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const brainDir = 'C:\\Users\\Asus\\.gemini\\antigravity\\brain\\d83726a6-b8e5-4c53-9742-c3b594e3dd63';
const screensDir = path.join(__dirname, 'screenshots');
if (!fs.existsSync(screensDir)) fs.mkdirSync(screensDir, { recursive: true });

async function runVerification() {
  const port = 9277;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_audit_verify_' + Date.now());
  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--window-size=1600,1000',
    `--user-data-dir=${tmpProfile}`,
    'http://127.0.0.1:8080/?screen=project'
  ]);

  try {
    let tabs = null;
    for (let retry = 0; retry < 25; retry++) {
      try {
        const listRes = await fetch(`http://127.0.0.1:${port}/json`);
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 200));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge');
    const tab = tabs.find(t => t.type === 'page');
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
            if (m.error) reject(new Error(JSON.stringify(m.error)));
            else resolve(m.result);
          }
        };
        ws.addEventListener('message', h);
        ws.send(JSON.stringify({ id: myId, method, params }));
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

    async function takeScreenshot(filename) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const localPath = path.join(screensDir, filename);
      const buf = Buffer.from(shot.data, 'base64');
      fs.writeFileSync(localPath, buf);
      if (fs.existsSync(brainDir)) {
        fs.writeFileSync(path.join(brainDir, filename), buf);
      }
      console.log(`[SCREENSHOT] Saved ${filename} (${buf.length} bytes)`);
      return localPath;
    }

    await send('Page.enable');
    await new Promise(r => setTimeout(r, 2500));

    console.log('\n======================================================');
    console.log('  TEST 1: TASK 2 — Remove Template Buttons');
    console.log('======================================================');
    const templatesCheck = await evaluate(`
      (() => {
        const btnVilla = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Шаблон: Вилла'));
        const btnLoft = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Шаблон: Лофт'));
        return {
          hasVillaTemplateBtn: !!btnVilla,
          hasLoftTemplateBtn: !!btnLoft
        };
      })()
    `);
    console.log('Template buttons present:', templatesCheck);
    if (templatesCheck.hasVillaTemplateBtn || templatesCheck.hasLoftTemplateBtn) {
      throw new Error('FAIL: Template buttons still found in DOM!');
    }
    console.log('✓ PASS: Template buttons removed.');
    await takeScreenshot('task2_no_templates.png');

    console.log('\n======================================================');
    console.log('  TEST 2: TASK 3 — Light / Dark Theme Toggle');
    console.log('======================================================');
    const todCheck = await evaluate(`
      (() => {
        const todBar = document.getElementById('tod-segmented-bar');
        const themeBtn = document.getElementById('btn-theme-toggle');
        const sunInitial = window.sunLight ? window.sunLight.intensity : null;
        const ambInitial = window.ambientLight ? window.ambientLight.intensity : null;
        return {
          hasTodBar: !!todBar,
          hasThemeBtn: !!themeBtn,
          themeBtnText: themeBtn ? themeBtn.innerText : null,
          sunInitial,
          ambInitial
        };
      })()
    `);
    console.log('Header Theme Toggle Check:', todCheck);
    if (todCheck.hasTodBar) throw new Error('FAIL: tod-segmented-bar still exists in DOM!');
    if (!todCheck.hasThemeBtn) throw new Error('FAIL: btn-theme-toggle not found in DOM!');

    // Toggle theme to dark
    const toggleToDark = await evaluate(`
      (() => {
        window.toggleTheme();
        const isDark = document.body.classList.contains('dark-theme');
        const sunAfter = window.sunLight ? window.sunLight.intensity : null;
        const ambAfter = window.ambientLight ? window.ambientLight.intensity : null;
        const btnText = document.getElementById('btn-theme-toggle').innerText;
        return { isDark, sunAfter, ambAfter, btnText };
      })()
    `);
    console.log('Toggled to Dark Theme:', toggleToDark);
    if (!toggleToDark.isDark) throw new Error('FAIL: body does not have dark-theme class!');
    if (toggleToDark.sunAfter !== todCheck.sunInitial || toggleToDark.ambAfter !== todCheck.ambInitial) {
      throw new Error('FAIL: 3D lighting changed when toggling theme!');
    }
    console.log('✓ PASS: Theme toggled to Dark without affecting 3D scene lighting.');
    await takeScreenshot('task3_theme_toggle_dark.png');

    // Toggle back to light
    await evaluate(`window.toggleTheme()`);
    await takeScreenshot('task3_theme_toggle_light.png');

    console.log('\n======================================================');
    console.log('  TEST 3: TASK 5 — Estimate Discrepancy Fix');
    console.log('======================================================');
    // Switch to 3D and check header estimate
    await evaluate(`switchNavScreen('3d')`);
    await new Promise(r => setTimeout(r, 600));

    const estCheck3D = await evaluate(`
      (() => {
        const hText = document.getElementById('header-total-estimate').innerText.trim();
        const grandTotal = window.store.getState().estimate.summary.grandTotal;
        return { hText, grandTotal };
      })()
    `);
    console.log('Estimate in 3D Header:', estCheck3D);

    // Switch to Passport tab
    await evaluate(`switchNavScreen('project'); switchProjectSubTab('passport');`);
    await new Promise(r => setTimeout(r, 500));
    const passCheck = await evaluate(`
      (() => {
        const pText = document.getElementById('pass-budget').innerText.trim();
        const hText = document.getElementById('header-total-estimate').innerText.trim();
        const grandTotal = window.store.getState().estimate.summary.grandTotal;
        return { pText, hText, grandTotal, match: (pText === hText) };
      })()
    `);
    console.log('Passport Budget vs Header:', passCheck);
    if (!passCheck.match) {
      throw new Error(`FAIL: Header (${passCheck.hText}) does not match Passport (${passCheck.pText})!`);
    }
    console.log('✓ PASS: Header and Passport match exactly from single store source.');
    await takeScreenshot('task5_passport_and_header_match.png');

    // Switch to Estimate screen
    await evaluate(`switchNavScreen('estimate')`);
    await new Promise(r => setTimeout(r, 500));
    const estScreenCheck = await evaluate(`
      (() => {
        const eText = document.getElementById('est-grand-sum').innerText.trim();
        const hText = document.getElementById('header-total-estimate').innerText.trim();
        return { eText, hText, match: (eText === hText) };
      })()
    `);
    console.log('Estimate Screen Total vs Header:', estScreenCheck);
    if (!estScreenCheck.match) {
      throw new Error(`FAIL: Estimate Screen (${estScreenCheck.eText}) does not match Header (${estScreenCheck.hText})!`);
    }
    console.log('✓ PASS: Estimate screen matches header and passport.');
    await takeScreenshot('task5_estimate_screen_match.png');

    console.log('\n======================================================');
    console.log('  TEST 4: TASK 4 — Room Selector & Style Panel Overlap Fix');
    console.log('======================================================');
    await evaluate(`switchNavScreen('3d')`);
    await new Promise(r => setTimeout(r, 600));

    const roomPanelCheck = await evaluate(`
      (() => {
        const panel = document.getElementById('viewport-rooms-sidebar');
        const styleBar = document.getElementById('style-presets-bar');
        const roomsBtns = Array.from(panel.querySelectorAll('.room-select-btn')).map(b => b.innerText.replace(/\\s+/g, ' ').trim());

        const pRect = panel.getBoundingClientRect();
        const sRect = styleBar.getBoundingClientRect();

        // Check if bounding boxes overlap
        const overlap = !(pRect.right < sRect.left || pRect.left > sRect.right || pRect.bottom < sRect.top || pRect.top > sRect.bottom);

        return {
          roomsBtns,
          hasGreatRoom: roomsBtns.some(t => t.includes('Гостиная-кухня')),
          panelRect: { top: pRect.top, left: pRect.left, bottom: pRect.bottom },
          styleRect: { top: sRect.top, left: sRect.left, right: sRect.right, bottom: sRect.bottom },
          overlap
        };
      })()
    `);
    console.log('Rooms Panel and Style Bar layout:', roomPanelCheck);
    if (roomPanelCheck.overlap) {
      throw new Error('FAIL: Rooms panel and Style presets bar overlap!');
    }
    if (!roomPanelCheck.hasGreatRoom) {
      throw new Error('FAIL: "Гостиная-кухня" is missing from room panel!');
    }
    console.log('✓ PASS: Room panel includes "Гостиная-кухня" and does NOT overlap Style bar.');
    await takeScreenshot('task4_room_panel_and_style_no_overlap.png');

    // Test collapse
    await evaluate(`toggleRoomsPanelCollapse()`);
    await new Promise(r => setTimeout(r, 300));
    const collapsedCheck = await evaluate(`
      (() => {
        const panel = document.getElementById('viewport-rooms-sidebar');
        const list = document.getElementById('rooms-list-body');
        return {
          isCollapsedClass: panel.classList.contains('rooms-panel-collapsed'),
          bodyVisible: window.getComputedStyle(list).display !== 'none'
        };
      })()
    `);
    console.log('Rooms Panel Collapsed state:', collapsedCheck);
    if (!collapsedCheck.isCollapsedClass || collapsedCheck.bodyVisible) {
      throw new Error('FAIL: Room panel did not collapse cleanly!');
    }
    console.log('✓ PASS: Room panel collapses cleanly.');
    await takeScreenshot('task4_room_panel_collapsed.png');

    // Un-collapse and click room to test camera navigation
    await evaluate(`toggleRoomsPanelCollapse()`);
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('.room-select-btn')).find(b => b.innerText.includes('Гостиная-кухня'));
        if (btn) btn.click();
      })()
    `);
    await new Promise(r => setTimeout(r, 1100)); // wait for camera tween
    await takeScreenshot('task4_camera_flown_to_great_room.png');

    console.log('\n======================================================');
    console.log('  TEST 5: TASK 1 — New Empty Project & CAD to 3D Drawing');
    console.log('======================================================');
    // Switch to Project screen and create empty project
    await evaluate(`switchNavScreen('project'); switchProjectSubTab('projects');`);
    await new Promise(r => setTimeout(r, 400));

    const newEmptyProj = await evaluate(`
      (async () => {
        const proj = await window.createNewProject('empty');
        return {
          id: proj.id,
          name: proj.projectMeta.name,
          wallsCount: window.wallsGroup.children.length,
          furnCount: window.furnitureGroup.children.length,
          doorsCount: window.doorsGroup.children.length,
          grandTotal: window.store.getState().estimate.summary.grandTotal,
          roomsCount: window.store.getState().rooms.length,
          headerEstimate: document.getElementById('header-total-estimate').innerText.trim()
        };
      })()
    `);
    console.log('Created Empty Project State:', newEmptyProj);
    if (newEmptyProj.wallsCount !== 0 || newEmptyProj.furnCount !== 0 || newEmptyProj.doorsCount !== 0) {
      throw new Error(`FAIL: Empty project still has 3D objects! Walls: ${newEmptyProj.wallsCount}, Furn: ${newEmptyProj.furnCount}, Doors: ${newEmptyProj.doorsCount}`);
    }
    if (newEmptyProj.grandTotal !== 0) {
      throw new Error(`FAIL: Empty project estimate is ${newEmptyProj.grandTotal}, expected 0!`);
    }

    // Switch to 3D view: verify empty 3D scene (grid only, inspector empty, 0 objects)
    await evaluate(`switchNavScreen('3d')`);
    await new Promise(r => setTimeout(r, 800));
    const empty3DCheck = await evaluate(`
      (() => {
        const emptyCard = document.getElementById('inspect-empty-card');
        const furnCard = document.getElementById('inspect-furniture-card');
        const badge = document.getElementById('inspector-badge-id');
        return {
          emptyCardVisible: window.getComputedStyle(emptyCard).display !== 'none',
          furnCardVisible: window.getComputedStyle(furnCard).display !== 'none',
          badgeText: badge ? badge.innerText : null,
          furnItemsCount: window.store.getFurniture().length,
          wallsGroupCount: window.wallsGroup.children.length
        };
      })()
    `);
    console.log('Empty 3D Scene Viewport Check:', empty3DCheck);
    if (!empty3DCheck.emptyCardVisible || empty3DCheck.furnCardVisible) {
      throw new Error('FAIL: Inspector card does not show empty state!');
    }
    console.log('✓ PASS: New empty project shows 0 objects, inspector empty, estimate 0 ₸.');
    await takeScreenshot('task1_empty_project_3d.png');

    // Switch to Blueprints (CAD) tab and draw 4 walls and 1 room
    await evaluate(`switchNavScreen('blueprints')`);
    await new Promise(r => setTimeout(r, 600));

    const drawResult = await evaluate(`
      (() => {
        // Draw 4 walls forming an 8m x 6m room:
        // Wall 1: (-4, -3) to (4, -3)
        window.NexoraBuilder.createWall({ x: -4, z: -3 }, { x: 4, z: -3 });
        // Wall 2: (4, -3) to (4, 3)
        window.NexoraBuilder.createWall({ x: 4, z: -3 }, { x: 4, z: 3 });
        // Wall 3: (4, 3) to (-4, 3)
        window.NexoraBuilder.createWall({ x: 4, z: 3 }, { x: -4, z: 3 });
        // Wall 4: (-4, 3) to (-4, -3)
        window.NexoraBuilder.createWall({ x: -4, z: 3 }, { x: -4, z: -3 });

        // Finalize room with points
        window.NexoraBuilder.drawingPoints = [
          { x: -4, z: -3 },
          { x: 4, z: -3 },
          { x: 4, z: 3 },
          { x: -4, z: 3 }
        ];
        window.NexoraBuilder.finalizeRoom('Гостиная-студия 48 м²');

        const state = window.store.getState();
        return {
          wallsCount: state.walls.length,
          roomsCount: state.rooms.length,
          roomName: state.rooms[0].name,
          roomArea: state.rooms[0].area,
          totalArea: state.projectMeta.totalArea
        };
      })()
    `);
    console.log('Drawn 4 Walls and 1 Room on CAD:', drawResult);
    if (drawResult.wallsCount !== 4 || drawResult.roomsCount !== 1) {
      throw new Error(`FAIL: Failed to draw 4 walls and room. Walls: ${drawResult.wallsCount}, Rooms: ${drawResult.roomsCount}`);
    }
    console.log('✓ PASS: 4 walls and room successfully drawn on Blueprints.');
    await takeScreenshot('task1_blueprints_4walls_drawn.png');

    // Switch to 3D and verify the 4 walls and floor are rendered in 3D!
    await evaluate(`switchNavScreen('3d')`);
    await new Promise(r => setTimeout(r, 800));

    const wallsIn3D = await evaluate(`
      (() => {
        const wallMeshes = window.wallsGroup.children.filter(c => c.userData && c.userData.isWall);
        const floorMeshesList = window.wallsGroup.children.filter(c => c.userData && c.userData.isFloor);
        const roomBtns = Array.from(document.querySelectorAll('#rooms-list-body .room-select-btn')).map(b => b.innerText.replace(/\\s+/g, ' ').trim());
        return {
          wallMeshesCount: wallMeshes.length,
          floorMeshesCount: floorMeshesList.length,
          roomBtns
        };
      })()
    `);
    console.log('3D Architecture Verification:', wallsIn3D);
    if (wallsIn3D.wallMeshesCount !== 4 || wallsIn3D.floorMeshesCount !== 1) {
      throw new Error(`FAIL: 3D scene did not build the 4 walls and floor! Walls: ${wallsIn3D.wallMeshesCount}, Floors: ${wallsIn3D.floorMeshesCount}`);
    }
    console.log('✓ PASS: 4 walls and room floor immediately constructed in 3D!');
    await takeScreenshot('task1_new_project_3d_with_walls.png');

    // Test Round-Trip: Switch back to Villa project, then back to Custom project
    await evaluate(`switchNavScreen('project'); switchProjectSubTab('projects');`);
    await new Promise(r => setTimeout(r, 400));
    await evaluate(`window.openProject('proj_villa_108')`);
    await new Promise(r => setTimeout(r, 800));

    const villaRestored = await evaluate(`
      (() => {
        return {
          name: window.store.getState().projectMeta.name,
          furnCount: window.furnitureGroup.children.length,
          wallsCount: window.wallsGroup.children.length,
          roomsCount: window.store.getState().rooms.length,
          headerEstimate: document.getElementById('header-total-estimate').innerText.trim()
        };
      })()
    `);
    console.log('Switched back to Villa:', villaRestored);
    if (villaRestored.furnCount === 0 || villaRestored.roomsCount !== 4) {
      throw new Error('FAIL: Villa was not restored properly!');
    }
    await takeScreenshot('task1_roundtrip_villa_restored.png');

    // Switch back to custom project
    await evaluate(`window.openProject('${newEmptyProj.id}')`);
    await new Promise(r => setTimeout(r, 800));
    await evaluate(`switchNavScreen('3d')`);
    await new Promise(r => setTimeout(r, 600));

    const customRestored = await evaluate(`
      (() => {
        const wallMeshes = window.wallsGroup.children.filter(c => c.userData && c.userData.isWall);
        const floorMeshesList = window.wallsGroup.children.filter(c => c.userData && c.userData.isFloor);
        return {
          name: window.store.getState().projectMeta.name,
          wallMeshesCount: wallMeshes.length,
          floorMeshesCount: floorMeshesList.length,
          furnCount: window.furnitureGroup.children.length,
          doorsCount: window.doorsGroup.children.length
        };
      })()
    `);
    console.log('Switched back to Custom Project:', customRestored);
    if (customRestored.wallMeshesCount !== 4 || customRestored.furnCount !== 0 || customRestored.doorsCount !== 0) {
      throw new Error('FAIL: Custom project retained artifacts from Villa!');
    }
    console.log('✓ PASS: Project round-trip clean with ZERO leftover artifacts!');
    await takeScreenshot('task1_roundtrip_custom_clean.png');

    console.log('\n======================================================');
    console.log('  ALL 5 TASKS VERIFIED WITH REAL SCREENSHOTS!');
    console.log('======================================================\n');

    ws.close();
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    process.exit(0);
  } catch (err) {
    console.error('\n❌ VERIFICATION ERROR:', err);
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    process.exit(1);
  }
}

runVerification();
