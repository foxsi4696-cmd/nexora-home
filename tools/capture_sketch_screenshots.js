'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const EDGE_PATH = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const CDP_PORT = 9280;
const USER_DATA_DIR = path.join(process.env.TEMP || 'C:\\Temp', 'edge_screen_' + Date.now());

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  console.log('Capturing verification screenshots via CDP...');
  const outDir = path.resolve(__dirname, '..', 'screenshots');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const browserProc = spawn(EDGE_PATH, [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${USER_DATA_DIR}`,
    '--no-first-run',
    '--disable-extensions',
    '--disable-gpu',
    '--window-size=1280,800',
    'http://127.0.0.1:8080/?screen=3d'
  ], { detached: false, stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 50; i++) {
    await sleep(300);
    try {
      const resp = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
      const list = await resp.json();
      const page = list.find(t => t.type === 'page' && t.url && t.url.includes('8080'));
      if (page && page.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch (e) {}
  }

  if (!wsUrl) {
    console.error('Failed to get WebSocket debugger URL');
    process.exit(1);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise(r => ws.on('open', r));

  let msgId = 1;
  const pendingRequests = new Map();
  ws.on('message', data => {
    const msg = JSON.parse(data.toString());
    if (msg.id && pendingRequests.has(msg.id)) {
      pendingRequests.get(msg.id)(msg);
      pendingRequests.delete(msg.id);
    }
  });

  function send(method, params = {}) {
    return new Promise(resolve => {
      const id = msgId++;
      pendingRequests.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression) {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return res && res.result && res.result.result ? res.result.result.value : undefined;
  }

  async function takeScreenshot(fileName) {
    await sleep(600);
    const res = await send('Page.captureScreenshot', { format: 'png' });
    const filePath = path.join(outDir, fileName);
    if (res && res.result && res.result.data) {
      fs.writeFileSync(filePath, Buffer.from(res.result.data, 'base64'));
      console.log(`Saved screenshot: ${filePath} (${fs.statSync(filePath).size} bytes)`);
    } else {
      console.error(`Failed to capture: ${fileName}`);
    }
  }

  try {
    await send('Page.enable');
    await send('Runtime.enable');

    // Wait for ready
    for (let i = 0; i < 60; i++) {
      const ready = await evaluate(`typeof window.scene !== 'undefined' && typeof window.NexoraStore !== 'undefined' && typeof window.set3DCreateTool === 'function'`);
      if (ready) break;
      await sleep(300);
    }

    // 1. Screenshot: нарисованный дом 10×8×3 из стен
    console.log('1. Creating 10×8×3 house from walls...');
    await evaluate(`
      window.NexoraStore.getState().walls = [];
      window.NexoraStore.getState().objects = [];
      window.NexoraStore.getState().openings = [];
      window.set3DCreateTool('rect');
      const rect = window.sketchRectTool.applyInput('10000; 8000');
      window.NexoraStore.addProjectObject(rect);
      window.sketchPushPullTool.start(rect, 0);
      window.sketchPushPullTool.applyInput('3000');
      window.camera.position.set(16, 12, 16);
      window.camera.lookAt(5, 1.5, 4);
      if (window.controls) { window.controls.target.set(5, 1.5, 4); window.controls.update(); }
      window.rebuild3DArchitecture();
    `);
    await takeScreenshot('sketch_house_10x8x3.png');

    // 2. Screenshot: 2-этажный дом
    console.log('2. Creating 2-storey house...');
    await evaluate(`
      window.copyFloorUp('floor_1');
      window.camera.position.set(18, 16, 18);
      window.camera.lookAt(5, 3.0, 4);
      if (window.controls) { window.controls.target.set(5, 3.0, 4); window.controls.update(); }
      window.rebuild3DArchitecture();
    `);
    await takeScreenshot('sketch_multistory_house.png');

    // 3. Screenshot: дом со стеклянной стеной
    console.log('3. Creating house with glass wall...');
    await evaluate(`
      const wall = window.NexoraStore.getState().walls[0];
      if (wall) {
        const vitrage = window.nexoraGlassManager.createOpeningData('vitrage', wall, 0.5, { w: 6.0, h: 3.0, hStep: 1.5 });
        window.NexoraStore.getState().openings.push(vitrage);
        window.rebuild3DArchitecture();
      }
      window.camera.position.set(5, 3, -8);
      window.camera.lookAt(5, 1.5, 0);
      if (window.controls) { window.controls.target.set(5, 1.5, 0); window.controls.update(); }
    `);
    await takeScreenshot('sketch_glass_wall_house.png');

    // 4. Screenshot: чертёж
    console.log('4. Rendering blueprint...');
    await evaluate(`
      window.switchNavScreen('blueprints');
      window.renderCADSheet();
    `);
    await sleep(800);
    await takeScreenshot('sketch_blueprint.png');

  } catch (err) {
    console.error('Error during screenshots:', err);
  } finally {
    try { ws.close(); } catch (e) {}
    try { browserProc.kill(); } catch (e) {}
    try { fs.rmSync(USER_DATA_DIR, { recursive: true, force: true }); } catch (e) {}
  }
}

main();
