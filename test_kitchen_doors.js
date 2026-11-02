const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

async function testDoors() {
  const port = 9337;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_doors_' + Date.now());
  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--window-size=1600,1000',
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

    await new Promise(r => setTimeout(r, 3500));

    // Open doors of fridge and island
    const report = await evaluate(`
      (() => {
        const fGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_kitchen_fridge');
        const iGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_kitchen_island');

        function openDoors(grp) {
          if (!grp || !grp.userData.doors) return [];
          return grp.userData.doors.map((p, idx) => {
            p.rotation.y = p.userData.openAngle || 1.15;
            p.userData.isOpen = true;
            p.updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(p);
            return {
              idx,
              openAngle: p.userData.openAngle,
              boxMin: { x: +b.min.x.toFixed(3), y: +b.min.y.toFixed(3), z: +b.min.z.toFixed(3) },
              boxMax: { x: +b.max.x.toFixed(3), y: +b.max.y.toFixed(3), z: +b.max.z.toFixed(3) }
            };
          });
        }

        const fridgeDoorsOpen = openDoors(fGrp);
        const islandDoorsOpen = openDoors(iGrp);

        // Check if fridge doors intersect walls
        const wallBoxes = window.wallsGroup.children.map(w => new THREE.Box3().setFromObject(w));
        const fCollisions = [];
        if (fGrp && fGrp.userData.doors) {
          fGrp.userData.doors.forEach((d, di) => {
            const db = new THREE.Box3().setFromObject(d);
            wallBoxes.forEach((wb, wi) => {
              if (db.intersectsBox(wb)) {
                fCollisions.push({ door: 'fridge_' + di, wallIdx: wi });
              }
            });
            // Also check with island
            if (iGrp) {
              const ib = new THREE.Box3().setFromObject(iGrp);
              if (db.intersectsBox(ib)) {
                fCollisions.push({ door: 'fridge_' + di, with: 'island' });
              }
            }
          });
        }

        // Check if island doors intersect walls or fridge
        const iCollisions = [];
        if (iGrp && iGrp.userData.doors) {
          iGrp.userData.doors.forEach((d, di) => {
            const db = new THREE.Box3().setFromObject(d);
            wallBoxes.forEach((wb, wi) => {
              if (db.intersectsBox(wb)) {
                iCollisions.push({ door: 'island_' + di, wallIdx: wi });
              }
            });
            if (fGrp) {
              const fb = new THREE.Box3().setFromObject(fGrp);
              if (db.intersectsBox(fb)) {
                iCollisions.push({ door: 'island_' + di, with: 'fridge' });
              }
            }
          });
        }

        return { fridgeDoorsOpen, islandDoorsOpen, fCollisions, iCollisions };
      })()
    `);

    console.log(JSON.stringify(report, null, 2));

    ws.close();
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    process.exit(0);
  } catch (err) {
    console.error(err);
    edge.kill();
    process.exit(1);
  }
}
testDoors();
