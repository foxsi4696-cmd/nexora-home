const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

async function getWsUrl(port) {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${port}/json`, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const list = JSON.parse(data);
        const page = list.find(t => t.type === 'page');
        if (page && page.webSocketDebuggerUrl) resolve(page.webSocketDebuggerUrl);
        else reject(new Error('No page target found'));
      });
    }).on('error', reject);
  });
}

function sendCommand(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1000000);
    const handler = msg => {
      const resp = JSON.parse(msg);
      if (resp.id === id) {
        ws.off('message', handler);
        if (resp.error) reject(resp.error);
        else resolve(resp.result);
      }
    };
    ws.on('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function capture() {
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const port = 9333;
  const proc = spawn(edgePath, [
    `--remote-debugging-port=${port}`,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    'http://127.0.0.1:8080/'
  ]);

  await new Promise(r => setTimeout(r, 2000));
  const wsUrl = await getWsUrl(port);
  const ws = new WebSocket(wsUrl);
  await new Promise(r => ws.on('open', r));

  await sendCommand(ws, 'Page.enable');
  await sendCommand(ws, 'Runtime.enable');
  await sendCommand(ws, 'Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 800, deviceScaleFactor: 1, mobile: false
  });

  await new Promise(r => setTimeout(r, 3000));

  // 1. Load cottage_150 sample
  console.log('Loading cottage_150 sample...');
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `openSampleAsUserProject('cottage_150')`,
    awaitPromise: true
  });
  await new Promise(r => setTimeout(r, 2000));

  // Screenshot: Cottage Overview
  let res = await sendCommand(ws, 'Page.captureScreenshot');
  fs.writeFileSync('screenshots/cottage_overview_3d.png', Buffer.from(res.data, 'base64'));
  console.log('Saved cottage_overview_3d.png');

  // Floor 1
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `set3DFloorView('floor_1')`
  });
  await new Promise(r => setTimeout(r, 1200));
  res = await sendCommand(ws, 'Page.captureScreenshot');
  fs.writeFileSync('screenshots/cottage_floor_1.png', Buffer.from(res.data, 'base64'));
  console.log('Saved cottage_floor_1.png');

  // Floor 2
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `set3DFloorView('floor_2')`
  });
  await new Promise(r => setTimeout(r, 1200));
  res = await sendCommand(ws, 'Page.captureScreenshot');
  fs.writeFileSync('screenshots/cottage_floor_2.png', Buffer.from(res.data, 'base64'));
  console.log('Saved cottage_floor_2.png');

  // CAD Blueprint of Cottage
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `switchNavScreen('blueprints')`
  });
  await new Promise(r => setTimeout(r, 1200));
  res = await sendCommand(ws, 'Page.captureScreenshot');
  fs.writeFileSync('screenshots/cottage_blueprint_cad.png', Buffer.from(res.data, 'base64'));
  console.log('Saved cottage_blueprint_cad.png');

  // Create manual project (4 walls, door, window, furniture)
  console.log('Building manual project...');
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(function() {
      const state = (window.NexoraStore && window.NexoraStore.getState) ? window.NexoraStore.getState() : {};
      state.isSample = false;
      state.projectName = 'Ручной проект 10×8 м';
      state.walls = [
        { id: 'w1', x1: 0, y1: 0, x2: 10, y2: 0, thickness: 0.25, height: 3.0, floorId: 'floor_1' },
        { id: 'w2', x1: 10, y1: 0, x2: 10, y2: 8, thickness: 0.25, height: 3.0, floorId: 'floor_1' },
        { id: 'w3', x1: 10, y1: 8, x2: 0, y2: 8, thickness: 0.25, height: 3.0, floorId: 'floor_1' },
        { id: 'w4', x1: 0, y1: 8, x2: 0, y2: 0, thickness: 0.25, height: 3.0, floorId: 'floor_1' },
        { id: 'w5_part', x1: 4.5, y1: 0, x2: 4.5, y2: 8, thickness: 0.15, height: 3.0, floorId: 'floor_1' }
      ];
      state.rooms = [
        { id: 'rm1', name: 'Кухня-гостиная', area: 44.0, x: 7.25, z: 4.0, floorId: 'floor_1' },
        { id: 'rm2', name: 'Мастер-спальня', area: 36.0, x: 2.25, z: 4.0, floorId: 'floor_1' }
      ];
      state.objects = [
        { type: 'door', id: 'd1', position: { x: 4.5, y: 1.05, z: 3.0 }, width: 0.9, height: 2.1, floorId: 'floor_1' },
        { type: 'window', id: 'win1', position: { x: 7.0, y: 1.5, z: 8.0 }, width: 1.6, height: 1.5, floorId: 'floor_1' },
        { type: 'furniture', category: 'sofa', id: 'f_sofa', position: { x: 7.5, y: 0.4, z: 5.5 }, dimensions: { width: 2.2, depth: 0.9, height: 0.8 }, floorId: 'floor_1' }
      ];
      if (typeof renderCADSheet === 'function') renderCADSheet();
    })()`
  });
  await new Promise(r => setTimeout(r, 1200));
  res = await sendCommand(ws, 'Page.captureScreenshot');
  fs.writeFileSync('screenshots/manual_project_blueprint_cad.png', Buffer.from(res.data, 'base64'));
  console.log('Saved manual_project_blueprint_cad.png');

  // Camera flight frames (Frame A and Frame B)
  console.log('Capturing camera flight frames...');
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `switchNavScreen('3d')`
  });
  await new Promise(r => setTimeout(r, 1000));
  // Frame A: Start of flight
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `reset3DCamera('south')`
  });
  await new Promise(r => setTimeout(r, 80)); // mid-flight 80ms
  res = await sendCommand(ws, 'Page.captureScreenshot');
  fs.writeFileSync('screenshots/camera_flight_frame_a.png', Buffer.from(res.data, 'base64'));
  console.log('Saved camera_flight_frame_a.png');

  // Frame B: Settled at South
  await new Promise(r => setTimeout(r, 800)); // settled after 700ms flight
  res = await sendCommand(ws, 'Page.captureScreenshot');
  fs.writeFileSync('screenshots/camera_flight_frame_b.png', Buffer.from(res.data, 'base64'));
  console.log('Saved camera_flight_frame_b.png');

  ws.close();
  proc.kill();
  console.log('All required screenshots captured successfully!');
}

capture().catch(e => {
  console.error('Capture error:', e);
  process.exit(1);
});
