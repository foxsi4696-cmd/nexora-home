/**
 * Antigravity Headless Edge Screenshot & Verification Helper
 * Uses Chrome DevTools Protocol (CDP) for pixel-perfect screenshots and automation.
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

async function capture(options) {
  const {
    url = 'http://127.0.0.1:8080/?screen=3d',
    filename = 'screenshot.png',
    action = null, // async string or fn to evaluate in page
    width = 1600,
    height = 1000,
    waitMs = 2500,
    port = 9260 + Math.floor(Math.random() * 100)
  } = options;

  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_shot_' + Date.now() + '_' + Math.random().toString(36).substring(7));
  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--window-size=${width},${height}`,
    `--user-data-dir=${tmpProfile}`,
    url
  ]);

  try {
    let tabs = null;
    for (let retry = 0; retry < 25; retry++) {
      try {
        const listRes = await fetch(`http://127.0.0.1:${port}/json`);
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 200));
      }
    }
    if (!tabs) throw new Error(`Could not connect to Edge on port ${port}`);
    const tab = tabs.find(t => t.type === 'page');
    if (!tab) throw new Error('No page tab found');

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

    async function evaluate(expression) {
      const res = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true
      });
      if (res && res.exceptionDetails) {
        throw new Error(JSON.stringify(res.exceptionDetails));
      }
      return res ? res.result.value : undefined;
    }

    await send('Page.enable');
    await new Promise(r => setTimeout(r, waitMs));

    let actionResult = null;
    if (action) {
      actionResult = await evaluate(action);
      await new Promise(r => setTimeout(r, 500));
    }

    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const localPath = path.join(screensDir, filename);
    const buf = Buffer.from(shot.data, 'base64');
    fs.writeFileSync(localPath, buf);

    if (fs.existsSync(brainDir)) {
      fs.writeFileSync(path.join(brainDir, filename), buf);
    }

    ws.close();
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}

    console.log(`[OK] Saved ${filename} (${buf.length} bytes)`);
    return { success: true, localPath, brainPath: path.join(brainDir, filename), size: buf.length, actionResult };
  } catch (err) {
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    throw err;
  }
}

module.exports = { capture };

if (require.main === module) {
  const args = process.argv.slice(2);
  const url = args[0] || 'http://127.0.0.1:8080/?screen=3d';
  const filename = args[1] || 'screenshot.png';
  capture({ url, filename })
    .then(r => console.log('Capture done:', r))
    .catch(e => { console.error('Capture error:', e); process.exit(1); });
}
