/**
 * Capture multiple villa audit screenshots: 3D overhead, furniture list, CAD plan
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

async function run() {
  const port = 9311;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_villa_audit_' + Date.now());
  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--window-size=1800,1100',
    `--user-data-dir=${tmpProfile}`,
    'http://127.0.0.1:8080/'
  ]);

  try {
    let tabs = null;
    for (let retry = 0; retry < 30; retry++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json`);
        tabs = await r.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) { await new Promise(r => setTimeout(r, 300)); }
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

    async function evaluate(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
      return r.result.value;
    }

    async function screenshot(name) {
      const r = await send('Page.captureScreenshot', { format: 'png', quality: 90 });
      const buf = Buffer.from(r.data, 'base64');
      fs.writeFileSync(path.join(screensDir, name), buf);
      fs.writeFileSync(path.join(brainDir, name), buf);
      console.log(`[SCREENSHOT] ${name} (${buf.length} bytes)`);
    }

    // Wait for page load
    await new Promise(r => setTimeout(r, 3000));

    // Open Villa project
    await evaluate(`window.openProject('proj_villa_108')`);
    await new Promise(r => setTimeout(r, 1500));

    // --- Switch to 3D, top-down view ---
    await evaluate(`switchNavScreen('3d')`);
    await new Promise(r => setTimeout(r, 1000));

    // Top-down / plan view — set camera straight above
    await evaluate(`
      (function() {
        camera.position.set(0, 18, 0.001);
        camera.lookAt(0, 0, 0);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(0, 0, 0);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 600));
    await screenshot('villa_3d_topdown.png');

    // Front perspective view
    await evaluate(`
      (function() {
        camera.position.set(0, 8, 14);
        camera.lookAt(0, 1.5, 0);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(0, 1.5, 0);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 600));
    await screenshot('villa_3d_perspective.png');

    // Kitchen area close-up (Great Room east side)
    await evaluate(`
      (function() {
        camera.position.set(5, 5, 4);
        camera.lookAt(3, 1, 2);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(3, 1, 2);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 600));
    await screenshot('villa_kitchen_closeup.png');

    // Living room / sofa area
    await evaluate(`
      (function() {
        camera.position.set(-3, 5, 7);
        camera.lookAt(-1, 1, 3);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(-1, 1, 3);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 600));
    await screenshot('villa_living_room.png');

    // Master bedroom
    await evaluate(`
      (function() {
        camera.position.set(-3, 5, -4);
        camera.lookAt(-3, 1, -2.5);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(-3, 1, -2.5);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 600));
    await screenshot('villa_master_bedroom.png');

    // Get full furniture list with positions
    const furnData = await evaluate(`
      (function() {
        const items = window.store.getState().furnitureItems;
        return JSON.stringify(items.map(f => ({
          id: f.id,
          name: f.name,
          catId: f.catId,
          room: f.roomId,
          x: Math.round(f.x*100)/100,
          y: Math.round(f.y*100)/100,
          z: Math.round(f.z*100)/100,
          rotY: Math.round((f.rotY||0) * 180/Math.PI) + '°',
          w: f.w, d: f.d, h: f.h
        })));
      })()
    `);
    fs.writeFileSync(path.join(screensDir, 'villa_furniture_positions.json'), furnData);
    console.log('Furniture positions saved to villa_furniture_positions.json');
    console.log('Items count:', JSON.parse(furnData).length);

    // Switch to blueprints for CAD plan
    await evaluate(`switchNavScreen('blueprints')`);
    await new Promise(r => setTimeout(r, 1200));
    await screenshot('villa_cad_plan.png');

    // Get walls data
    const wallsData = await evaluate(`
      (function() {
        const walls = window.store.getState().walls || [];
        return JSON.stringify(walls.map(w => ({
          id: w.id,
          start: w.start,
          end: w.end,
          thickness: w.thickness
        })));
      })()
    `);
    fs.writeFileSync(path.join(screensDir, 'villa_walls.json'), wallsData);
    console.log('Walls data saved.');

    // Get rooms data
    const roomsData = await evaluate(`
      (function() {
        const rooms = window.store.getState().rooms || [];
        return JSON.stringify(rooms.map(r => ({
          id: r.id, name: r.name, area: r.area,
          bounds: r.bounds
        })));
      })()
    `);
    fs.writeFileSync(path.join(screensDir, 'villa_rooms.json'), roomsData);
    console.log('Rooms data saved. Done!');

    ws.close();
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch(e) {}
    process.exit(0);
  } catch(err) {
    console.error('ERROR:', err);
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch(e) {}
    process.exit(1);
  }
}
run();
