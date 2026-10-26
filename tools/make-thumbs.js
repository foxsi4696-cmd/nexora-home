const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const force = process.argv.includes('--force');
const thumbsDir = path.join(__dirname, '..', 'assets', 'thumbs');
const manifestPath = path.join(thumbsDir, 'manifest.json');

if (!fs.existsSync(thumbsDir)) {
  fs.mkdirSync(thumbsDir, { recursive: true });
}

let manifest = {};
if (fs.existsSync(manifestPath)) {
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (e) {
    manifest = {};
  }
}

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_thumbs_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9223',
  '--use-gl=angle',
  '--enable-gpu',
  '--window-size=1280,960',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let killed = false;
function cleanup() {
  if (!killed) {
    killed = true;
    try { edge.kill(); } catch (e) {}
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
  }
}

process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(1); });
process.on('uncaughtException', (err) => { console.error(err); cleanup(); process.exit(1); });

setTimeout(async () => {
  try {
    // 1. Connect to CDP
    const listRes = await fetch('http://127.0.0.1:9223/json');
    const tabs = await listRes.json();
    const tab = tabs.find(t => t.url && t.url.includes('127.0.0.1:8080')) || tabs[0];
    if (!tab || !tab.webSocketDebuggerUrl) throw new Error('Could not find active browser tab');

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const timer = setTimeout(() => reject(new Error('CDP Timeout ' + method)), 30000);
        const handler = (event) => {
          const msg = JSON.parse(event.data);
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

    await new Promise((resolve) => ws.addEventListener('open', resolve));
    await send('Runtime.enable');

    // Wait until renderItemThumbnail is ready and store is loaded
    let ready = false;
    for (let i = 0; i < 40; i++) {
      const evalRes = await send('Runtime.evaluate', {
        expression: 'typeof window.renderItemThumbnail === "function" && Boolean(window.store)'
      });
      if (evalRes && evalRes.result && evalRes.result.value === true) {
        ready = true;
        break;
      }
      await new Promise(r => setTimeout(r, 250));
    }
    if (!ready) throw new Error('Page failed to initialize window.renderItemThumbnail');

    // Wait extra 500ms for textures to settle
    await new Promise(r => setTimeout(r, 600));

    // Get all item IDs
    const itemsRes = await send('Runtime.evaluate', {
      expression: `(() => {
        const s = window.store.getState();
        const list = [];
        (s.furnitureItems || []).forEach(f => list.push({ id: f.id, name: f.name, meshType: f.meshType }));
        (s.catalog || []).forEach(c => list.push({ id: c.id, name: c.name, meshType: c.meshType }));
        return JSON.stringify(list);
      })()`
    });

    const items = JSON.parse(itemsRes.result.value);
    console.log(`Found ${items.length} items to generate thumbnails for.`);

    const results = [];
    for (const it of items) {
      const outPath = path.join(thumbsDir, `${it.id}.jpg`);
      
      // Check if already generated and unchanged
      if (!force && fs.existsSync(outPath) && manifest[it.id]) {
        const buf = fs.readFileSync(outPath);
        const sha1 = crypto.createHash('sha1').update(buf).digest('hex');
        if (sha1 === manifest[it.id].sha1) {
          results.push({
            id: it.id,
            name: it.name,
            file: `assets/thumbs/${it.id}.jpg`,
            size_bytes: buf.length,
            sha1: sha1,
            status: 'CACHED'
          });
          continue;
        }
      }

      // Generate offscreen
      const renderRes = await send('Runtime.evaluate', {
        expression: `window.renderItemThumbnail("${it.id}")`,
        awaitPromise: true
      });

      if (!renderRes || !renderRes.result || !renderRes.result.value) {
        throw new Error(`Failed to render thumbnail for ${it.id}: ${JSON.stringify(renderRes)}`);
      }

      const dataUrl = renderRes.result.value;
      const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      const buf = Buffer.from(base64Data, 'base64');

      fs.writeFileSync(outPath, buf);
      const sha1 = crypto.createHash('sha1').update(buf).digest('hex');

      manifest[it.id] = {
        file: `assets/thumbs/${it.id}.jpg`,
        sha1: sha1,
        sourceModelVersion: 1
      };

      results.push({
        id: it.id,
        name: it.name,
        file: `assets/thumbs/${it.id}.jpg`,
        size_bytes: buf.length,
        sha1: sha1,
        status: 'GENERATED'
      });
    }

    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    console.log('\n=== THUMBNAILS GENERATION COMPLETE ===');
    console.log(`Total items processed: ${results.length}`);
    console.log(`Saved manifest to: ${manifestPath}`);
    console.table(results.map(r => ({
      id: r.id,
      size_kb: (r.size_bytes / 1024).toFixed(1),
      sha1: r.sha1.slice(0, 10) + '...',
      status: r.status
    })));

    ws.close();
    cleanup();
    process.exit(0);
  } catch (err) {
    console.error('Make thumbs error:', err);
    cleanup();
    process.exit(1);
  }
}, 2000);
