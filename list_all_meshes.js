const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

async function listAllMeshes() {
  const port = 9336;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_all_' + Date.now());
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

    const meshes = await evaluate(`
      (() => {
        const sc = window.scene;
        if (!sc) return { error: 'no scene' };
        const list = [];
        let meshIdx = 0;
        sc.traverse(obj => {
          if (obj.isMesh) {
            meshIdx++;
            const wp = new THREE.Vector3();
            obj.getWorldPosition(wp);
            const wq = new THREE.Quaternion();
            obj.getWorldQuaternion(wq);
            const we = new THREE.Euler().setFromQuaternion(wq);

            const b = new THREE.Box3().setFromObject(obj);
            const sz = new THREE.Vector3();
            b.getSize(sz);

            let matDesc = 'unknown';
            if (obj.material) {
              matDesc = obj.material.name || (obj.material.color ? '#' + obj.material.color.getHexString() : 'mat');
            }

            // Look for anything with y > 0.8 and x between -5.5 and -0.5, z between -1 and 1
            if (wp.x >= -5.5 && wp.x <= -0.5 && wp.z >= -1 && wp.z <= 1) {
              list.push({
                idx: meshIdx,
                name: obj.name,
                parent: obj.parent ? obj.parent.name || obj.parent.type : null,
                mat: matDesc,
                geom: obj.geometry ? obj.geometry.type : null,
                wp: { x: +wp.x.toFixed(3), y: +wp.y.toFixed(3), z: +wp.z.toFixed(3) },
                rotDeg: { x: +(we.x*180/Math.PI).toFixed(1), y: +(we.y*180/Math.PI).toFixed(1), z: +(we.z*180/Math.PI).toFixed(1) },
                size: { x: +sz.x.toFixed(3), y: +sz.y.toFixed(3), z: +sz.z.toFixed(3) },
                min: { x: +b.min.x.toFixed(3), y: +b.min.y.toFixed(3), z: +b.min.z.toFixed(3) },
                max: { x: +b.max.x.toFixed(3), y: +b.max.y.toFixed(3), z: +b.max.z.toFixed(3) }
              });
            }
          }
        });
        return list;
      })()
    `);

    console.log(JSON.stringify(meshes, null, 2));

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
listAllMeshes();
