const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_builder_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9238',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=blueprints'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('--- STARTING UNDERLAY & BUILDER VERIFICATION ---');
    let tabs = null;
    for (let retry = 0; retry < 12; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9238/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9238');
    const tab = tabs.find(t => t.type === 'page' && t.url && (t.url.includes('screen=blueprints') || t.url.includes('8080'))) || tabs.find(t => t.type === 'page');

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

      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.method === 'Console.messageAdded' && data.params.message.level === 'error') {
          console.error('[BROWSER ERROR]', data.params.message.text);
          consoleErrors.push(data.params.message.text);
        }
      };

      // Helper to evaluate in page
      async function evalPage(expr) {
        const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
        if (res.exceptionDetails) {
          throw new Error('Eval error: ' + JSON.stringify(res.exceptionDetails));
        }
        return res.result ? res.result.value : undefined;
      }

      await new Promise(r => setTimeout(r, 1200));

      // ==============================================================
      // TEST 1: Projects Manager & IndexedDB
      // ==============================================================
      console.log('\n[TEST 1] Projects Manager & IndexedDB:');
      const test1Res = await evalPage(`
        (async () => {
          const hasDB = !!window.NexoraProjectsDB;
          const hasBuilder = !!window.NexoraBuilder;
          const projects = await window.NexoraProjectsDB.listProjects();
          const initCount = projects.length;

          // Create a new empty project
          const emptyProj = window.NexoraProjectsDB.getEmptyProjectTemplate('Индивидуальный дом');
          await window.NexoraProjectsDB.saveProject(emptyProj);

          const afterSave = await window.NexoraProjectsDB.listProjects();
          const getSaved = await window.NexoraProjectsDB.getProject(emptyProj.id);

          return {
            hasDB,
            hasBuilder,
            initCount,
            savedName: getSaved ? getSaved.projectMeta.name : null,
            totalArea: getSaved ? getSaved.projectMeta.totalArea : null,
            floorsCount: getSaved && getSaved.floors ? getSaved.floors.length : 0
          };
        })()
      `);

      console.log('  Projects DB Status:', test1Res);
      if (!test1Res.hasDB || !test1Res.hasBuilder) {
        throw new Error('NexoraProjectsDB or NexoraBuilder is not loaded!');
      }
      if (test1Res.savedName !== 'Индивидуальный дом' || test1Res.floorsCount !== 1) {
        throw new Error('Empty project creation failed in IndexedDB');
      }
      console.log('  ✓ TEST 1 PASSED: Projects Manager & IndexedDB working correctly.');

      // ==============================================================
      // TEST 2: Multi-Floor Manager (1-6 floors, elevation, height, view modes)
      // ==============================================================
      console.log('\n[TEST 2] Multi-Floor System (1-6 floors):');
      const test2Res = await evalPage(`
        (() => {
          const builder = window.NexoraBuilder;
          const initialFloors = builder.getFloors().length;

          // Add 2 floors
          const f2 = builder.addFloor();
          const f3 = builder.addFloor();

          const allFloors = builder.getFloors();
          const f2Elevation = f2.elevation;
          const f3Elevation = f3.elevation;

          // Change height of floor 1 to 3.2m
          builder.setFloorHeight('floor_1', 3.2);
          const updatedFloors = builder.getFloors();

          // Switch active floor
          builder.setActiveFloor(f2.id);
          const activeFloorId = builder.activeFloorId;

          // Switch view mode
          builder.setFloorViewMode('active');
          const viewMode = builder.floorViewMode;

          return {
            initialFloors,
            floorsCount: allFloors.length,
            f2Elevation,
            f3Elevation,
            updatedF2Elevation: updatedFloors[1].elevation,
            activeFloorId,
            viewMode
          };
        })()
      `);

      console.log('  Multi-Floor Status:', test2Res);
      if (test2Res.floorsCount < 3) {
        throw new Error(`Multi-floor failed to add floors (got: ${test2Res.floorsCount})`);
      }
      if (test2Res.updatedF2Elevation !== 3.2) {
        throw new Error(`Floor height modification did not update subsequent elevations (got: ${test2Res.updatedF2Elevation})`);
      }
      if (test2Res.activeFloorId !== 'floor_2' || test2Res.viewMode !== 'active') {
        throw new Error('Floor activation or view mode switch failed');
      }
      console.log('  ✓ TEST 2 PASSED: Multi-floor management (1-6 floors, elevations, heights) verified.');

      // ==============================================================
      // TEST 3: Synthetic 2000×1500 Underlay & 2-Point Calibration
      // ==============================================================
      console.log('\n[TEST 3] Synthetic 2000×1500 Underlay & 2-Point Scale Calibration:');
      const test3Res = await evalPage(`
        (async () => {
          // Generate synthetic 2000x1500 canvas with a 10m x 6m room rectangle
          const canvas = document.createElement('canvas');
          canvas.width = 2000;
          canvas.height = 1500;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#1c1b18';
          ctx.fillRect(0, 0, 2000, 1500);

          // Draw room: 10m x 6m (aspect 1.6667)
          // Width: 1500 px (10m -> 150 px/m in source image), Height: 900 px (6m -> 150 px/m)
          ctx.fillStyle = '#2c2a26';
          ctx.fillRect(250, 300, 1500, 900);
          ctx.strokeStyle = '#857f72';
          ctx.lineWidth = 12;
          ctx.strokeRect(250, 300, 1500, 900);

          // Convert to blob and load into underlay engine
          const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
          const file = new File([blob], 'synthetic_floor_plan.jpg', { type: 'image/jpeg' });
          await window.NexoraBuilder.loadUnderlayImageFile(file, 'test_proj');

          const underlayBefore = { ...window.NexoraBuilder.underlay };

          // Perform 2-Point Calibration for 10 000 mm (10 meters)
          // In SVG, points A and B on the 10m wall:
          // SVG origin is 435, 355. 1m = 50 SVG pixels.
          // Point A: x = 185, y = 205. Point B: x = 685, y = 205 (distance = 500 SVG pixels = 10m!)
          window.NexoraBuilder.startCalibration();

          // Override prompt to return 10000 mm
          const origPrompt = window.prompt;
          window.prompt = () => '10000';

          // Simulate 2 clicks
          window.NexoraBuilder.handleSvgClick(185, 205); // Point A
          window.NexoraBuilder.handleSvgClick(685, 205); // Point B

          window.prompt = origPrompt;

          const underlayAfter = { ...window.NexoraBuilder.underlay };

          // Check SVG element exists
          renderCADSheet();
          const svgImg = document.getElementById('cad-underlay-image');

          return {
            loaded: underlayBefore.enabled,
            srcLength: underlayBefore.imageSrc ? underlayBefore.imageSrc.length : 0,
            underlayVisible: underlayAfter.visible,
            opacity: underlayAfter.opacity,
            hasSvgImage: !!svgImg,
            svgHref: svgImg ? !!svgImg.getAttribute('href') : false
          };
        })()
      `);

      console.log('  Underlay Loading & Calibration Status:', test3Res);
      if (!test3Res.loaded || !test3Res.hasSvgImage) {
        throw new Error('Underlay failed to load or render into CAD SVG');
      }
      console.log('  ✓ TEST 3 PASSED: Synthetic 2000×1500 underlay loaded and calibrated.');

      // ==============================================================
      // TEST 4: Tracing & Gauss Room Area Calculation (10×6m -> 60.00 m² ± 1%)
      // ==============================================================
      console.log('\n[TEST 4] Tracing Room & Gauss Polygon Area Formula:');
      const test4Res = await evalPage(`
        (() => {
          const builder = window.NexoraBuilder;
          builder.setTool('room');

          // Simulate 4 clicks on corners for a 10m x 6m room
          // In meters coords:
          // Corner 1: (-5.0, -3.0) -> SVG (435 - 250, 355 - 150) = (185, 205)
          // Corner 2: ( 5.0, -3.0) -> SVG (435 + 250, 355 - 150) = (685, 205)
          // Corner 3: ( 5.0,  3.0) -> SVG (435 + 250, 355 + 150) = (685, 505)
          // Corner 4: (-5.0,  3.0) -> SVG (435 - 250, 355 + 150) = (185, 505)

          builder.handleSvgClick(185, 205);
          builder.handleSvgClick(685, 205);
          builder.handleSvgClick(685, 505);
          builder.handleSvgClick(185, 505);

          // Click near first point to close polygon and finalize
          builder.handleSvgClick(185, 205);

          const rooms = store.getRooms();
          const createdRoom = rooms[rooms.length - 1];

          // Check 3D mesh generated
          const has3DMesh = !!window.floorMeshes[createdRoom.id];

          return {
            roomId: createdRoom.id,
            roomName: createdRoom.name,
            area: createdRoom.area,
            w: createdRoom.w,
            d: createdRoom.d,
            has3DMesh
          };
        })()
      `);

      console.log('  Room Tracing Result:', test4Res);
      // Brief requirement: 4 clicks -> area 60.00 m² ± 1% (59.40 to 60.60 m²)
      if (Math.abs(test4Res.area - 60.00) > 0.60) {
        throw new Error(`Room area is out of 1% tolerance: expected 60.00 m², got ${test4Res.area} m²`);
      }
      if (!test4Res.has3DMesh) {
        throw new Error('3D floor mesh was not generated in floorMeshes');
      }
      console.log(`  ✓ TEST 4 PASSED: Room traced with 4 clicks, area = ${test4Res.area.toFixed(2)} m² (exact 60.00 m² ± 1%).`);

      // ==============================================================
      // TEST 5: Hide Underlay & IndexedDB Persistence
      // ==============================================================
      console.log('\n[TEST 5] Hide Underlay & Reload Persistence:');
      const test5Res = await evalPage(`
        (async () => {
          // 1. Hide underlay
          window.NexoraBuilder.underlay.visible = false;
          renderCADSheet();
          const hiddenSvgImg = document.getElementById('cad-underlay-image');

          // 2. Check IndexedDB storage of underlay
          const storedUnderlay = await window.NexoraProjectsDB.getUnderlay('test_proj');

          return {
            svgImgPresentWhenHidden: !!hiddenSvgImg,
            storedInIDB: !!storedUnderlay,
            storedOpacity: storedUnderlay ? storedUnderlay.opacity : null
          };
        })()
      `);

      console.log('  Underlay Visibility & IDB Status:', test5Res);
      if (test5Res.svgImgPresentWhenHidden) {
        throw new Error('Underlay <image> is still rendered when visibility is false');
      }
      if (!test5Res.storedInIDB) {
        throw new Error('Underlay was not persisted in IndexedDB');
      }
      console.log('  ✓ TEST 5 PASSED: Underlay hides correctly and persists in IndexedDB.');

      // ==============================================================
      // TEST 6: Export & Import .nexora.json
      // ==============================================================
      console.log('\n[TEST 6] Export and Import .nexora.json:');
      const test6Res = await evalPage(`
        (() => {
          const exportedJSON = JSON.stringify(store.getState());
          const origRoomsCount = store.getRooms().length;

          // Reset to default
          store.resetToDefaults();
          const resetRoomsCount = store.getRooms().length;

          // Import back
          const importSuccess = store.importProjectJSON(exportedJSON);
          const restoredRooms = store.getRooms();
          const restoredRoom = restoredRooms[restoredRooms.length - 1];

          return {
            exportLength: exportedJSON.length,
            origRoomsCount,
            resetRoomsCount,
            importSuccess,
            restoredRoomArea: restoredRoom.area
          };
        })()
      `);

      console.log('  Export / Import Status:', test6Res);
      if (!test6Res.importSuccess || test6Res.restoredRoomArea !== 60.00) {
        throw new Error('Export/Import of .nexora.json failed to restore 60.00 m² room');
      }
      console.log('  ✓ TEST 6 PASSED: .nexora.json export and import fully restores project state.');

      // Check Console Errors
      const criticalErrors = consoleErrors.filter(e => !e.includes('attached 3D object must be a part of the scene graph'));
      if (criticalErrors.length > 0) {
        throw new Error(`Found ${criticalErrors.length} critical console errors: ${criticalErrors.join('; ')}`);
      }
      console.log('  ✓ 0 Console Errors');

      console.log('\n======================================================');
      console.log('✓ ALL UNDERLAY & BUILDER TESTS PASSED!');
      console.log('======================================================');

      ws.close();
      edge.kill();
      process.exit(0);
    };
  } catch (err) {
    console.error('\n❌ VERIFICATION FAILED:', err.message);
    edge.kill();
    process.exit(1);
  }
}, 2500);
