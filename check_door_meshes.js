const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

async function checkMeshes() {
  const port = 9335;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_chk_' + Date.now());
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

    await new Promise(r => setTimeout(r, 3000));

    const data = await evaluate(`
      (() => {
        const items = [];
        scene.traverse(obj => {
          if (obj.isMesh) {
            const wp = new THREE.Vector3();
            obj.getWorldPosition(wp);
            // If near door Д-2 (x: -2.5 to -0.5, z: -1 to 1)
            if (wp.x >= -3.5 && wp.x <= -0.5 && wp.z >= -1.0 && wp.z <= 1.5) {
              const b = new THREE.Box3().setFromObject(obj);
              const sz = new THREE.Vector3();
              b.getSize(sz);
              const wq = new THREE.Quaternion();
              obj.getWorldQuaternion(wq);
              const we = new THREE.Euler().setFromQuaternion(wq);
              items.push({
                name: obj.name || 'unnamed',
                parentName: obj.parent ? obj.parent.name : null,
                matName: obj.material ? obj.material.name : null,
                matMap: obj.material && obj.material.map ? obj.material.map.name : null,
                wp: { x: +wp.x.toFixed(3), y: +wp.y.toFixed(3), z: +wp.z.toFixed(3) },
                weDeg: { x: +(we.x * 180 / Math.PI).toFixed(1), y: +(we.y * 180 / Math.PI).toFixed(1), z: +(we.z * 180 / Math.PI).toFixed(1) },
                sz: { x: +sz.x.toFixed(3), y: +sz.y.toFixed(3), z: +sz.z.toFixed(3) },
                boxMin: { x: +b.min.x.toFixed(3), y: +b.min.y.toFixed(3), z: +b.min.z.toFixed(3) },
                boxMax: { x: +b.max.x.toFixed(3), y: +b.max.y.toFixed(3), z: +b.max.z.toFixed(3) }
              });
            }
          }
        });
        return items;
      })()
    `);

    console.log(JSON.stringify(data, null, 2));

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
checkMeshes();
