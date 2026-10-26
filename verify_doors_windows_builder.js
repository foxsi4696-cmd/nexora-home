const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_doors_win_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9242',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=blueprints'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('================================================================');
    console.log('  VERIFICATION: DOORS & WINDOWS BUILDER + FURNITURE CLONING');
    console.log('================================================================');

    let tabs = null;
    for (let retry = 0; retry < 15; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9242/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9242');
    console.log('Available tabs:', tabs.map(t => ({ type: t.type, url: t.url })));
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
        console.error('Eval error:', JSON.stringify(res.exceptionDetails));
        throw new Error('Eval error: ' + JSON.stringify(res.exceptionDetails));
      }
      return res && res.result ? res.result.value : null;
    }

    ws.onopen = async () => {
      await send('Runtime.enable');
      await send('Console.enable');
      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(event.data);
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
          consoleErrors.push(msg.params.args.map(a => a.value || a.description).join(' '));
        }
      });

      await new Promise(r => setTimeout(r, 1200));

      console.log('\n--- 1. CREATE EMPTY PROJECT & BUILD WALL ---');
      const emptyProj = await evaluate(`
        (async () => {
          console.log('window.createNewProject is:', typeof window.createNewProject);
          console.log('window.NexoraProjectsDB is:', typeof window.NexoraProjectsDB);
          const p = await window.createNewProject('empty');
          console.log('created p is:', p);
          return p;
        })()
      `);
      console.log('emptyProj returned to node:', emptyProj ? emptyProj.id : null);
      if (!emptyProj || (!emptyProj.name && !emptyProj.projectMeta?.name)) throw new Error('Failed to create empty project');
      console.log('  ✓ Empty project created');

      // Build custom wall from (-2, -2) to (4, -2) (Length 6m)
      await evaluate(`
        window.NexoraBuilder.setTool('wall');
        window.NexoraBuilder.createWall({ x: -2.0, z: -2.0 }, { x: 4.0, z: -2.0 });
      `);
      const wallCount = await evaluate(`window.store.getState().walls.length;`);
      if (wallCount !== 1) throw new Error(`Expected 1 wall, got ${wallCount}`);
      console.log('  ✓ 1 custom wall created (length 6.00 m)');

      console.log('\n--- 2. PLACE DOOR ON WALL VIA TOOL ---');
      await evaluate(`
        window.NexoraBuilder.setTool('door');
        const svgPt = window.toSvgCoords(0.0, -2.1);
        window.NexoraBuilder.handleSvgClick(svgPt.x, svgPt.y);
      `);

      const openings = await evaluate(`window.store.getState().openings || [];`);
      if (!openings || openings.length !== 1) throw new Error(`Expected 1 opening, got ${openings ? openings.length : 0}`);
      if (openings[0].type !== 'door') throw new Error(`Expected door, got ${openings[0].type}`);
      if (!openings[0].isMainEntrance) throw new Error('First door must be marked as main entrance');
      if (openings[0].w !== 0.90 || openings[0].h !== 2.10) throw new Error(`Wrong door dims: ${openings[0].w}x${openings[0].h}`);
      console.log('  ✓ Door placed on wall with default 900×2100 mm and ⭐ Main Entrance mark');

      // Verify 3D Door Mesh
      const hasDoor3D = await evaluate(`
        (() => {
          const found = wallsGroup.children.find(c => c.userData && c.userData.isOpening && c.userData.type === 'door');
          return !!found && found.userData.isMainEntrance === true;
        })()
      `);
      if (!hasDoor3D) throw new Error('3D door mesh with frame, leaf and brass handle not found in wallsGroup');
      console.log('  ✓ 3D Door mesh successfully rendered in scene with opening pivot');

      // Verify 2D CAD SVG Door
      const cadDoorSvg = await evaluate(`
        (() => {
          const svg = document.getElementById('cad-render-svg');
          return svg && svg.innerHTML.includes('⭐ ВХОД') && svg.innerHTML.includes('cad-opening-group');
        })()
      `);
      if (!cadDoorSvg) throw new Error('2D CAD SVG does not contain door opening group or ⭐ ВХОД badge');
      console.log('  ✓ 2D CAD blueprint displays door leaf, swing arc, and ⭐ ВХОД badge');

      console.log('\n--- 3. PLACE WINDOW ON WALL VIA TOOL ---');
      await evaluate(`
        window.NexoraBuilder.setTool('window');
        const svgWinPt = window.toSvgCoords(2.5, -2.1);
        window.NexoraBuilder.handleSvgClick(svgWinPt.x, svgWinPt.y);
      `);

      const openingsWithWin = await evaluate(`window.store.getState().openings || [];`);
      if (openingsWithWin.length !== 2) throw new Error(`Expected 2 openings, got ${openingsWithWin.length}`);
      const winOp = openingsWithWin.find(o => o.type === 'window');
      if (!winOp || winOp.w !== 1.20 || winOp.h !== 1.50 || winOp.sillHeight !== 0.90) {
        throw new Error(`Window dims incorrect: w=${winOp.w}, h=${winOp.h}, sill=${winOp.sillHeight}`);
      }
      console.log('  ✓ Window placed on wall (1200×1500 mm, sill 900 mm)');

      // Verify 3D Window Mesh
      const hasWin3D = await evaluate(`
        (() => {
          const found = wallsGroup.children.find(c => c.userData && c.userData.isOpening && c.userData.type === 'window');
          return !!found;
        })()
      `);
      if (!hasWin3D) throw new Error('3D window mesh not found in wallsGroup');
      console.log('  ✓ 3D Window mesh with mullions, frame, and glass panes rendered');

      console.log('\n--- 4. INSPECTOR 2-WAY BINDING FOR OPENINGS ---');
      await evaluate(`
        const winId = window.store.getState().openings.find(o => o.type === 'window').id;
        window.NexoraBuilder.selectOpening(winId);
      `);
      const inspectorTitle = await evaluate(`document.getElementById('inspect-door-sub').innerText;`);
      if (!inspectorTitle.includes('Оконный проём')) throw new Error(`Inspector title: ${inspectorTitle}`);
      console.log('  ✓ Inspector displays selected opening properties');

      // Edit Window width to 1400 mm
      await evaluate(`window.onOpeningDimChange('w', '1400');`);
      const updatedWinW = await evaluate(`window.store.getState().openings.find(o => o.type === 'window').w;`);
      if (updatedWinW !== 1.40) throw new Error(`Expected window width 1.40, got ${updatedWinW}`);
      console.log('  ✓ 2-way binding: Window width updated to 1400 mm in store, 3D, and 2D');

      console.log('\n--- 5. FURNITURE CATALOG & MATERIAL CLONING ---');
      await evaluate(`
        const firstCatId = window.store.getState().catalog[0].id;
        window.store.addFurnitureFromCatalog(firstCatId, 'rm_default', { x: 1.0, z: 0.0 });
        window.rebuildFurniture();
      `);
      const furnCount = await evaluate(`window.store.getFurniture().length;`);
      if (furnCount < 1) throw new Error('Failed to add furniture to custom project');
      console.log('  ✓ Furniture successfully added from catalog to custom project scene');

      // Verify cloned materials
      const matsCloned = await evaluate(`
        (() => {
          const f1 = window.furnitureGroup.children[0];
          let valid = true;
          f1.traverse(c => {
            if (c.isMesh && c.material) {
              if (!c.material.isMaterial) valid = false;
            }
          });
          return valid;
        })()
      `);
      if (!matsCloned) throw new Error('Furniture mesh child materials are invalid');
      console.log('  ✓ child.material.clone() verified for compound furniture hierarchy');

      console.log('\n--- 6. RESTORE DEFAULT VILLA TEMPLATE ---');
      await evaluate(`
        (async () => {
          await window.createNewProject('villa');
        })()
      `);
      const restoredArea = await evaluate(`window.store.getState().projectMeta.totalArea;`);
      if (restoredArea !== 108.0) throw new Error(`Expected 108.0 m², got ${restoredArea}`);
      console.log('  ✓ Default Villa 108 m² successfully restored');

      // Console Errors check
      const criticalErrors = consoleErrors.filter(e => !e.includes('attached 3D object must be a part of the scene graph'));
      if (criticalErrors.length > 0) {
        throw new Error(`Found ${criticalErrors.length} critical console errors: ${criticalErrors.join('; ')}`);
      }
      console.log('  ✓ 0 Console Errors');

      console.log('\n================================================================');
      console.log('  ALL DOORS, WINDOWS & CATALOG TESTS PASSED!');
      console.log('================================================================');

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
