const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_verify_ttv_' + Date.now());
const edge = spawn(edgePath, [
  '--headless=new', '--remote-debugging-port=9228', '--use-gl=angle',
  '--window-size=1600,900', `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let killed = false;
function cleanup() { if (!killed) { killed = true; try { edge.kill(); } catch(e) {} try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch(e) {} } }
process.on('exit', cleanup);
process.on('uncaughtException', e => { console.error(e); cleanup(); process.exit(1); });

const RESULTS = [];
let passed = true;
function test(name, ok, msg = '') {
  RESULTS.push({ name, ok, msg });
  if (!ok) passed = false;
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${msg ? ': ' + msg : ''}`);
}

const JS_ERRORS = [];

setTimeout(async () => {
  try {
    const listRes = await fetch('http://127.0.0.1:9228/json');
    const tabs = await listRes.json();
    const tab = tabs.find(t => t.url && t.url.includes('8080')) || tabs[0];
    if (!tab) throw new Error('No tab found');

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const timer = setTimeout(() => reject(new Error('CDP timeout ' + method)), 30000);
        const handler = (ev) => {
          const msg = JSON.parse(ev.data);
          if (msg.id === id) {
            clearTimeout(timer);
            ws.removeEventListener('message', handler);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await new Promise(r => ws.addEventListener('open', r));

    // Capture JS exceptions
    ws.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.exceptionThrown') {
        const desc = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text;
        JS_ERRORS.push(desc);
      }
    });

    await send('Runtime.enable');

    // Wait for full page init: renderItemThumbnail function + furnitureGroup has children
    let ready = false;
    for (let i = 0; i < 150; i++) {
      const r = await send('Runtime.evaluate', {
        expression: 'typeof window.renderItemThumbnail === "function" && typeof window.furnitureGroup === "object" && window.furnitureGroup !== null && window.furnitureGroup.children.length > 0 && Boolean(window.store)'
      });
      if (r.result.value === true) { ready = true; console.log('Page ready at iteration', i); break; }
      await new Promise(r => setTimeout(r, 200));
    }
    test('Page initialized (renderItemThumbnail + furnitureGroup + store)', ready);
    if (!ready) {
      const debug = await send('Runtime.evaluate', { expression: 'JSON.stringify({ renderFn: typeof window.renderItemThumbnail, fg: typeof window.furnitureGroup, fgLen: window.furnitureGroup ? window.furnitureGroup.children.length : -1, store: Boolean(window.store), errors: ' + JSON.stringify(JS_ERRORS.slice(0,3)) + ' })' });
      console.log('Debug state:', debug.result?.value);
      cleanup(); process.exit(1);
    }

    // Wait for tvTextureReady
    let tvTexReady = false;
    for (let i = 0; i < 50; i++) {
      const r = await send('Runtime.evaluate', { expression: 'window.tvTextureReady === true' });
      if (r.result.value === true) { tvTexReady = true; break; }
      await new Promise(r => setTimeout(r, 100));
    }
    test('window.tvTextureReady', tvTexReady);

    // Test: TV screen.jpg
    const tvRes = await fetch('http://127.0.0.1:8080/assets/tv/screen.jpg');
    const tvBuf = await tvRes.arrayBuffer();
    test('assets/tv/screen.jpg HTTP 200', tvRes.ok, `status=${tvRes.status}`);
    test('assets/tv/screen.jpg > 10KB', tvBuf.byteLength > 10000, `${(tvBuf.byteLength/1024).toFixed(1)}KB`);

    // Test: renderItemThumbnail and handleThumbError
    test('window.renderItemThumbnail is function', (await send('Runtime.evaluate', { expression: 'typeof window.renderItemThumbnail' })).result.value === 'function');
    test('window.handleThumbError is function', (await send('Runtime.evaluate', { expression: 'typeof window.handleThumbError' })).result.value === 'function');

    // Test: TV OFF state
    const tvOffRaw = await send('Runtime.evaluate', {
      expression: `(() => {
        const grp = window.furnitureGroup && window.furnitureGroup.children.find(c => c.userData.id === 'furn_tv_media');
        if (!grp || !grp.userData.screenMesh) return JSON.stringify({ error: 'No TV mesh', fgLen: window.furnitureGroup ? window.furnitureGroup.children.length : -1 });
        const sm = grp.userData.screenMesh.material;
        return JSON.stringify({ map: sm.map === null ? 'null' : 'HAS_MAP', emissiveIntensity: sm.emissiveIntensity, toneMapped: sm.toneMapped });
      })()`
    });
    const tvOff = JSON.parse(tvOffRaw.result.value);
    test('TV OFF: screenMesh found', !tvOff.error, JSON.stringify(tvOff));
    if (!tvOff.error) {
      test('TV OFF: map === null', tvOff.map === 'null', JSON.stringify(tvOff));
      test('TV OFF: emissiveIntensity === 0', tvOff.emissiveIntensity === 0, `${tvOff.emissiveIntensity}`);
    }

    // Toggle TV ON
    await send('Runtime.evaluate', { expression: "window.toggleActiveInteractiveObject('furn_tv_media')" });
    await new Promise(r => setTimeout(r, 1000)); // wait for TWEEN animation

    const tvOnRaw = await send('Runtime.evaluate', {
      expression: `(() => {
        const grp = window.furnitureGroup && window.furnitureGroup.children.find(c => c.userData.id === 'furn_tv_media');
        if (!grp || !grp.userData.screenMesh) return JSON.stringify({ error: 'No TV mesh' });
        const sm = grp.userData.screenMesh.material;
        return JSON.stringify({ map: sm.map ? 'HAS_MAP' : 'null', emissiveIntensity: sm.emissiveIntensity, toneMapped: sm.toneMapped });
      })()`
    });
    const tvOn = JSON.parse(tvOnRaw.result.value);
    if (!tvOn.error) {
      test('TV ON: map assigned', tvOn.map === 'HAS_MAP', JSON.stringify(tvOn));
      test('TV ON: emissiveIntensity > 0.8', tvOn.emissiveIntensity > 0.8, `${tvOn.emissiveIntensity}`);
      test('TV ON: toneMapped === false', tvOn.toneMapped === false, `${tvOn.toneMapped}`);
    }

    // Test window.tvTexture is a THREE.Texture
    const tvTexCheck = await send('Runtime.evaluate', { expression: 'Boolean(window.tvTexture && window.tvTexture.isTexture)' });
    test('window.tvTexture is THREE.Texture', tvTexCheck.result.value === true);

    // Test renderItemThumbnail
    const thumbRaw = await send('Runtime.evaluate', {
      expression: 'window.renderItemThumbnail("furn_sofa_flexform")',
      awaitPromise: true, timeout: 15000
    });
    const dataUrl = thumbRaw.result?.value;
    test('renderItemThumbnail returns dataURL', typeof dataUrl === 'string' && dataUrl.startsWith('data:image/jpeg'), `starts: ${dataUrl ? dataUrl.slice(0,35) : 'undefined'}`);
    if (dataUrl) {
      const sizeKb = (dataUrl.replace(/^data:image\/jpeg;base64,/, '').length * 0.75 / 1024).toFixed(1);
      test('Thumbnail > 10KB', parseFloat(sizeKb) > 10, `${sizeKb}KB`);
    }

    // Test JS errors on page
    test('Zero JS exceptions', JS_ERRORS.length === 0, JS_ERRORS.join(' | ').slice(0, 200));

    console.log('\n=== SUMMARY ===');
    console.table(RESULTS);
    console.log(`\nTotal: ${RESULTS.length} | Passed: ${RESULTS.filter(r=>r.ok).length} | Failed: ${RESULTS.filter(r=>!r.ok).length}`);

    ws.close();
    cleanup();
    process.exit(passed ? 0 : 1);
  } catch(e) {
    console.error('TEST ERROR:', e.message);
    cleanup();
    process.exit(1);
  }
}, 2000);
