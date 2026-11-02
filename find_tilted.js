const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

async function findTilted() {
  const port = 9334;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_tilted_' + Date.now());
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
    await evaluate(`
      (async () => {
        if (window.openProject) {
          await window.openProject('proj_villa_108');
        }
      })()
    `);
    await new Promise(r => setTimeout(r, 1500));

    const result = await evaluate(`
      (() => {
        const objects = [];
        scene.traverse(obj => {
          if (obj.isMesh) {
            const rot = obj.rotation;
            const wPos = new THREE.Vector3();
            obj.getWorldPosition(wPos);
            const wRot = new THREE.Euler();
            const wQuat = new THREE.Quaternion();
            obj.getWorldQuaternion(wQuat);
            wRot.setFromQuaternion(wQuat);

            // Check non-axial rotation
            const rxDeg = (wRot.x * 180 / Math.PI) % 90;
            const ryDeg = (wRot.y * 180 / Math.PI) % 90;
            const rzDeg = (wRot.z * 180 / Math.PI) % 90;

            const isTilted = Math.abs(rxDeg) > 0.5 || Math.abs(rzDeg) > 0.5 || (Math.abs(ryDeg) > 0.5 && Math.abs(Math.abs(ryDeg) - 90) > 0.5);

            // Also check if near kitchen (x: -5 to -0.5, z: -0.5 to 3)
            const nearKitchen = wPos.x < 0 && wPos.x > -5.5 && wPos.z > -1 && wPos.z < 3;

            if (isTilted || nearKitchen) {
              const b = new THREE.Box3().setFromObject(obj);
              objects.push({
                name: obj.name,
                parentName: obj.parent ? obj.parent.name : null,
                userData: obj.userData,
                parentUserData: obj.parent ? obj.parent.userData : null,
                matName: obj.material ? obj.material.name : null,
                matMap: obj.material && obj.material.map ? obj.material.map.name : null,
                wPos: { x: +wPos.x.toFixed(3), y: +wPos.y.toFixed(3), z: +wPos.z.toFixed(3) },
                wRotDeg: { x: +(wRot.x*180/Math.PI).toFixed(1), y: +(wRot.y*180/Math.PI).toFixed(1), z: +(wRot.z*180/Math.PI).toFixed(1) },
                isTilted,
                boxMin: { x: +b.min.x.toFixed(3), y: +b.min.y.toFixed(3), z: +b.min.z.toFixed(3) },
                boxMax: { x: +b.max.x.toFixed(3), y: +b.max.y.toFixed(3), z: +b.max.z.toFixed(3) }
              });
            }
          }
        });
        return objects;
      })()
    `);

    fs.writeFileSync('tilted_objects.json', JSON.stringify(result, null, 2));
    console.log('Found objects:', result.length);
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
findTilted();
