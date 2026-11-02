const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const brainDir = 'C:\\Users\\Asus\\.gemini\\antigravity\\brain\\d83726a6-b8e5-4c53-9742-c3b594e3dd63';
const screensDir = path.join(__dirname, 'screenshots');
if (!fs.existsSync(screensDir)) fs.mkdirSync(screensDir, { recursive: true });

async function capture() {
  const port = 9338;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_kscr_' + Date.now());
  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--window-size=1800,1100',
    `--user-data-dir=${tmpProfile}`,
    'http://127.0.0.1:8080/'
  ]);

  try {
    let tabs = null;
    for (let r = 0; r < 25; r++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json`);
        tabs = await res.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(res => setTimeout(res, 200));
      }
    }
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
      const res = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails));
      return res.result.value;
    }

    async function screenshot(filename) {
      const r = await send('Page.captureScreenshot', { format: 'png', quality: 90 });
      const buf = Buffer.from(r.data, 'base64');
      fs.writeFileSync(path.join(screensDir, filename), buf);
      fs.writeFileSync(path.join(brainDir, filename), buf);
      console.log(`[SCREENSHOT] ${filename} (${buf.length} bytes)`);
    }

    await new Promise(r => setTimeout(r, 4000));
    await evaluate(`
      (async () => {
        if (window.openProject) {
          await window.openProject('proj_villa_108');
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 1500));
    await evaluate(`switchNavScreen('3d')`);
    await new Promise(r => setTimeout(r, 800));

    // 1. Top-down view focused on Kitchen zone & Door Д-2
    await evaluate(`
      (() => {
        camera.position.set(-3.3, 9.5, 1.2);
        camera.lookAt(-3.3, 0, 1.2);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(-3.3, 0, 1.2);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 800));
    await screenshot('villa_topdown_kitchen_aligned.png');

    // 2. View of kitchen from living room (showing tall cabinet, passage, island, dining table)
    await evaluate(`
      (() => {
        camera.position.set(-1.0, 3.5, 4.8);
        camera.lookAt(-3.5, 1.1, 1.1);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(-3.5, 1.1, 1.1);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 800));
    await screenshot('villa_kitchen_from_living.png');

    // 3. View of door to bedroom (Д-2) showing clearance from backsplash and island
    await evaluate(`
      (() => {
        camera.position.set(-1.8, 1.8, 3.0);
        camera.lookAt(-1.8, 1.0, 0.0);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(-1.8, 1.0, 0.0);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 800));
    await screenshot('villa_door_bedroom_clearance.png');

    // 4. View with doors open (fridge doors and island doors open, showing zero collision)
    await evaluate(`
      (() => {
        const fGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_kitchen_fridge');
        const iGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_kitchen_island');
        if (fGrp && fGrp.userData.doors) {
          fGrp.userData.doors.forEach(p => { p.rotation.y = p.userData.openAngle || 1.15; p.userData.isOpen = true; });
        }
        if (iGrp && iGrp.userData.doors) {
          iGrp.userData.doors.forEach(p => { p.rotation.y = p.userData.openAngle || 1.15; p.userData.isOpen = true; });
        }
        camera.position.set(-2.0, 3.2, 3.6);
        camera.lookAt(-3.6, 1.0, 1.1);
        if (typeof orbitControls !== 'undefined') {
          orbitControls.target.set(-3.6, 1.0, 1.1);
          orbitControls.update();
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 800));
    await screenshot('villa_kitchen_doors_open.png');

    ws.close();
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    console.log('Screenshots complete!');
    process.exit(0);
  } catch (err) {
    console.error(err);
    edge.kill();
    process.exit(1);
  }
}
capture();
