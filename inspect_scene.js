const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

async function inspect() {
  const port = 9333;
  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_inspect_' + Date.now());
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

    await new Promise(r => setTimeout(r, 2500));
    // Open villa
    await evaluate(`window.openProject('proj_villa_108')`);
    await new Promise(r => setTimeout(r, 1000));

    const info = await evaluate(`
      (() => {
        const walls = [];
        window.wallsGroup.traverse(child => {
          if (child.isMesh) {
            const b = new THREE.Box3().setFromObject(child);
            const sz = new THREE.Vector3();
            b.getSize(sz);
            walls.push({
              name: child.name,
              mat: child.material ? child.material.name : null,
              pos: { x: +child.position.x.toFixed(3), y: +child.position.y.toFixed(3), z: +child.position.z.toFixed(3) },
              rot: { x: +(child.rotation.x*180/Math.PI).toFixed(1), y: +(child.rotation.y*180/Math.PI).toFixed(1), z: +(child.rotation.z*180/Math.PI).toFixed(1) },
              boxMin: { x: +b.min.x.toFixed(3), y: +b.min.y.toFixed(3), z: +b.min.z.toFixed(3) },
              boxMax: { x: +b.max.x.toFixed(3), y: +b.max.y.toFixed(3), z: +b.max.z.toFixed(3) },
              size: { x: +sz.x.toFixed(3), y: +sz.y.toFixed(3), z: +sz.z.toFixed(3) }
            });
          }
        });

        const furn = [];
        window.furnitureGroup.children.forEach(grp => {
          const b = new THREE.Box3().setFromObject(grp);
          const sz = new THREE.Vector3();
          b.getSize(sz);
          furn.push({
            id: grp.userData.id,
            name: grp.userData.item ? grp.userData.item.name : grp.name,
            catId: grp.userData.item ? grp.userData.item.catId : null,
            meshType: grp.userData.item ? grp.userData.item.meshType : null,
            pos: { x: +grp.position.x.toFixed(3), y: +grp.position.y.toFixed(3), z: +grp.position.z.toFixed(3) },
            rotY: +(grp.rotation.y * 180 / Math.PI).toFixed(1),
            boxMin: { x: +b.min.x.toFixed(3), y: +b.min.y.toFixed(3), z: +b.min.z.toFixed(3) },
            boxMax: { x: +b.max.x.toFixed(3), y: +b.max.y.toFixed(3), z: +b.max.z.toFixed(3) },
            size: { x: +sz.x.toFixed(3), y: +sz.y.toFixed(3), z: +sz.z.toFixed(3) }
          });
        });

        const doors = [];
        window.doorsGroup.children.forEach(d => {
          const b = new THREE.Box3().setFromObject(d);
          doors.push({
            doorId: d.userData.doorId,
            def: d.userData.def,
            boxMin: { x: +b.min.x.toFixed(3), z: +b.min.z.toFixed(3) },
            boxMax: { x: +b.max.x.toFixed(3), z: +b.max.z.toFixed(3) }
          });
        });

        return { walls, furn, doors };
      })()
    `);

    fs.writeFileSync('scene_inspection.json', JSON.stringify(info, null, 2));
    console.log('Inspection complete. Total walls meshes:', info.walls.length, 'furn items:', info.furn.length);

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
inspect();
