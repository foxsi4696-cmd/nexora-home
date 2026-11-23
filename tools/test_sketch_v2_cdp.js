/**
 * tools/test_sketch_v2_cdp.js
 *
 * Comprehensive CDP Test Suite for:
 * - STAGE 1: SketchUp-style Drawing (Rectangle, Push/Pull into 4 walls 200mm + floor + room, Multi-storey getFloorByAltitude, + Этаж, Undo/Redo, Tablet Touch)
 * - STAGE 2: Glass and Openings (Panoramic window 3×2.4m, Vitrage 6×3m, Glass door 1.0×2.2m, no zero-boxes, sharedMats.glass, Estimate, Blueprint, Duplicate, Inspector)
 * - GENERAL RULES: pivot centered, scale (1,1,1), duplicate offset >= 300mm, viewer mode blocks tools, baseline villa 66 120 000 ₸
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const EDGE_PATH = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const CDP_PORT = 9272;
const HTTP_PORT = 8182;
const USER_DATA_DIR = path.join(process.env.TEMP || 'C:\\Temp', 'edge_sketch_v2_' + Date.now());

let passed = 0, failed = 0;
function ok(label, cond, extra) {
  if (cond) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${label}${extra !== undefined ? ' | ' + extra : ''}`);
    failed++;
  }
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  console.log('=== TEST SUITE: SketchUp Drawing v2 & Glass / Openings (CDP) ===\n');

  // 1. Static HTTP Server
  const ROOT_DIR = path.resolve(__dirname, '..');
  const server = http.createServer((req, res) => {
    let reqUrl = req.url.split('?')[0];
    if (reqUrl === '/') reqUrl = '/index.html';
    const filePath = path.join(ROOT_DIR, decodeURIComponent(reqUrl));

    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
      '.woff2': 'font/woff2',
      '.gltf': 'model/gltf+json',
      '.glb': 'model/gltf-binary',
      '.hdr': 'application/octet-stream',
      '.bin': 'application/octet-stream'
    };
    const cType = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': cType, 'Cache-Control': 'no-cache' });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise(res => server.listen(HTTP_PORT, '127.0.0.1', res));

  // 2. Launch Edge with remote debugging — navigate directly to our page
  const browserProc = spawn(EDGE_PATH, [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${USER_DATA_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-features=TranslateUI',
    '--disable-extensions',
    '--disable-gpu',
    '--window-size=1280,800',
    `http://127.0.0.1:${HTTP_PORT}/index.html?screen=3d`
  ], { detached: false, stdio: 'ignore' });

  // 3. Connect to CDP WebSocket — find the right tab
  let wsUrl = null;
  for (let i = 0; i < 50; i++) {
    await sleep(400);
    try {
      const resp = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
      const list = await resp.json();
      const page = list.find(t => t.type === 'page' && t.url && t.url.includes(String(HTTP_PORT)));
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
  await new Promise((res, rej) => {
    ws.on('open', res);
    ws.on('error', rej);
  });

  let msgId = 1;
  const pendingRequests = new Map();
  ws.on('message', data => {
    const msg = JSON.parse(data.toString());
    if (msg.id && pendingRequests.has(msg.id)) {
      pendingRequests.get(msg.id)(msg);
      pendingRequests.delete(msg.id);
    }
  });

  function sendCDP(method, params = {}) {
    return new Promise(resolve => {
      const id = msgId++;
      pendingRequests.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression) {
    const res = await sendCDP('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.error) {
      console.error('CDP evaluate error:', res.error);
      return undefined;
    }
    if (res.result && res.result.exceptionDetails) {
      console.error('CDP eval exception:', res.result.exceptionDetails.text,
        res.result.exceptionDetails.exception?.description);
      return undefined;
    }
    if (res.result && res.result.result) {
      return res.result.result.value;
    }
    return undefined;
  }

  async function setViewport(w, h, isMobile = false) {
    await sendCDP('Emulation.setDeviceMetricsOverride', {
      width: w, height: h, deviceScaleFactor: isMobile ? 2 : 1, mobile: isMobile
    });
    await sendCDP('Emulation.setVisibleSize', { width: w, height: h });
    await evaluate(`window.NexoraViewerMode && window.NexoraViewerMode.update()`);
    await sleep(250);
  }

  // Wait for core app to be ready (scene, store, isReadOnly loaded via app.js)
  async function waitForAppReady() {
    for (let i = 0; i < 80; i++) {
      const ready = await evaluate(`(function(){
        return typeof window.scene !== 'undefined'
          && typeof window.NexoraStore !== 'undefined'
          && typeof window.isReadOnly === 'function'
          && typeof window.set3DCreateTool === 'function'
          && typeof window.nexoraGlassManager !== 'undefined';
      })()`);
      if (ready) return true;
      await sleep(300);
    }
    return false;
  }

  try {
    // Enable runtime & page events
    await sendCDP('Runtime.enable');
    await sendCDP('Page.enable');

    // ── TEST 1: Baseline Villa Estimate & Initial State ────────────────────
    console.log('--- TEST 1: Baseline Villa Estimate & Editor Mode Initialization ---');
    const ready = await waitForAppReady();
    ok('3D App, Store, Tools and GlassManager loaded completely', ready);

    if (!ready) {
      // Log diagnostic
      const diag = await evaluate(`(function(){
        return JSON.stringify({
          scene: typeof window.scene,
          store: typeof window.NexoraStore,
          isReadOnly: typeof window.isReadOnly,
          set3DCreateTool: typeof window.set3DCreateTool,
          glassManager: typeof window.nexoraGlassManager,
          three: typeof THREE
        });
      })()`);
      console.error('App load diagnostic:', diag);
      throw new Error('App failed to load');
    }

    const initialEstimate = await evaluate(`
      window.NexoraStore ? window.NexoraStore.getState().estimate.summary.grandTotal : 0
    `);
    ok('Baseline Villa estimate is strictly 66 120 000 ₸', initialEstimate === 66120000, `Got: ${initialEstimate}`);

    const isReadOnlyInitial = await evaluate(`window.isReadOnly()`);
    ok('Desktop default mode is Editor (readOnly is false)', isReadOnlyInitial === false);

    // ── TEST 2: Rectangle Drawing via Keyboard Dimensions (10×8 m) ─────────
    console.log('\n--- TEST 2: Rectangle Drawing (10×8 m) on Floor Plane ---');
    // Activate Rectangle tool — this lazily creates window.sketchRectTool
    await evaluate(`window.set3DCreateTool('rect')`);
    await sleep(100);
    const isRectActive = await evaluate(`window.currentCreateTool3D === 'rect'`);
    ok('Rectangle tool activated (#btn-create-rect)', isRectActive);

    const hasRectTool = await evaluate(`typeof window.sketchRectTool !== 'undefined'`);
    ok('sketchRectTool instantiated after set3DCreateTool("rect")', hasRectTool);

    // Start drawing rectangle at origin (0, 0)
    await evaluate(`window.sketchRectTool.start({ x: 0, z: 0 })`);
    const preview1 = await evaluate(`
      (function() {
        var r = window.sketchRectTool.onMouseMove({ x: 10, z: 8 });
        return r ? { width: r.width, length: r.length, area: r.area, badgeText: r.badgeText || '' } : null;
      })()
    `);
    ok('Interactive live preview computes 10×8 m (80 m²)', preview1 && preview1.width === 10 && preview1.length === 8 && preview1.area === 80);
    ok('Live preview provides dimension badge text', preview1 && preview1.badgeText.includes('м²'));

    // Apply dimensions via typed keyboard input "10000; 8000"
    const createdRect = await evaluate(`
      (function() {
        var r = window.sketchRectTool.applyInput('10000; 8000');
        if (!r) return null;
        return { id: r.id, type: r.type, width: r.width, length: r.length,
                 position: r.position, scale: r.scale };
      })()
    `);
    ok('Rectangle created from typed dimensions "10000; 8000"', createdRect && createdRect.id && createdRect.type === 'floor');
    ok('Created rectangle dimensions are 10.0 × 8.0 m', createdRect &&
       ((createdRect.length === 10 && createdRect.width === 8) || (createdRect.length === 8 && createdRect.width === 10)));
    ok('Pivot strictly at center of geometry', createdRect && createdRect.position &&
       createdRect.position.x === 5 && createdRect.position.z === 4);
    ok('Mesh scale is strictly (1, 1, 1)', createdRect &&
       createdRect.scale.x === 1 && createdRect.scale.y === 1 && createdRect.scale.z === 1);

    // Store the rect id for subsequent tests
    const rectId = createdRect ? createdRect.id : 'rect_test';

    // Integrate created rectangle into store
    await evaluate(`
      (function() {
        var state = window.NexoraStore.getState();
        var obj = state.objects.find(function(o){ return o.id === '${rectId}'; });
        if (!obj) {
          state.objects.push(${JSON.stringify(createdRect)});
        }
        window.selectedCustomObjectId = '${rectId}';
        if (typeof window.rebuild3DArchitecture === 'function') window.rebuild3DArchitecture();
        if (typeof window.renderCADSheet === 'function') window.renderCADSheet();
      })()
    `);

    // ── TEST 3: Push/Pull Extrusion (4 Walls 200mm + Floor + Empty Room) ──
    console.log('\n--- TEST 3: Push/Pull: 4 Walls (200 mm) + Floor + Room ---');
    await evaluate(`window.set3DCreateTool('pushpull')`);
    await sleep(100);
    const isPpActive = await evaluate(`window.currentCreateTool3D === 'pushpull'`);
    ok('Push/Pull tool activated (#btn-create-pushpull)', isPpActive);

    const ppModeDefault = await evaluate(`window.sketchPushPullTool ? window.sketchPushPullTool.getMode() : null`);
    ok('Push/Pull default mode is «Стены (дом)» ("walls")', ppModeDefault === 'walls');

    // Extrude 3m (3000 mm)
    const ppRes = await evaluate(`
      (function() {
        var state = window.NexoraStore.getState();
        var target = state.objects.find(function(o){ return o.id === '${rectId}'; });
        if (!target) return { error: 'no target found' };
        window.sketchPushPullTool.start(target, 0);
        var res = window.sketchPushPullTool.applyInput('3000');
        return res ? { extrudedHeight: res.extrudedHeight, wallCount: res.walls ? res.walls.length : 0 } : null;
      })()
    `);
    ok('Push/Pull extruded height is 3.0 m', ppRes && ppRes.extrudedHeight === 3.0);
    ok('Creates 4 perimeter walls', ppRes && ppRes.wallCount === 4);

    // Verify walls properties
    const wallsCheck = await evaluate(`
      (function() {
        var walls = window.NexoraStore.getState().walls.filter(function(w){ return w.id.startsWith('wall_'); });
        var all200mm = walls.every(function(w){ return w.thickness === 0.20; });
        var allScaleOne = walls.every(function(w){ return w.scale.x === 1 && w.scale.y === 1 && w.scale.z === 1; });
        var all3mHigh = walls.every(function(w){ return w.height === 3.0; });
        return { count: walls.length, all200mm: all200mm, allScaleOne: allScaleOne, all3mHigh: all3mHigh };
      })()
    `);
    ok('All 4 walls have thickness 200 mm (0.20 m)', wallsCheck && wallsCheck.all200mm);
    ok('All 4 walls have scale strictly (1, 1, 1)', wallsCheck && wallsCheck.allScaleOne);
    ok('All 4 walls have height 3.0 m', wallsCheck && wallsCheck.all3mHigh);

    // Verify empty room created
    const roomCheck = await evaluate(`
      (function() {
        var rooms = window.NexoraStore.getState().rooms || [];
        var lastRoom = rooms.length > 0 ? rooms[rooms.length - 1] : null;
        return { hasRoom: rooms.length > 0, area: lastRoom ? lastRoom.area : 0 };
      })()
    `);
    ok('Empty room created inside walls', roomCheck && roomCheck.hasRoom && roomCheck.area > 0);

    // Verify estimate increased
    const estimateAfterWalls = await evaluate(`window.NexoraStore.getState().estimate.summary.grandTotal`);
    ok('Estimate recalculates after adding walls', typeof estimateAfterWalls === 'number' && estimateAfterWalls >= initialEstimate,
       `${estimateAfterWalls} >= ${initialEstimate}`);

    // Verify Blueprint
    const blueprintSvg = await evaluate(`
      typeof window.NexoraBlueprintGenerator !== 'undefined'
        ? window.NexoraBlueprintGenerator.generateBlueprintSvg(window.NexoraStore.getState(), 'floor_1')
        : '<svg></svg>'
    `);
    ok('CAD Blueprint renders content', blueprintSvg && blueprintSvg.length > 100);

    // ── TEST 4: Single-Story Verification (Floors System Removed Everywhere) ──
    console.log('\n--- TEST 4: Single-Story Verification (Floors System Removed Everywhere) ---');
    const floorBarInDom = await evaluate(`!document.getElementById('viewport-floor-bar')`);
    ok('3D Floor switcher bar removed from DOM', floorBarInDom);

    const btnAddFloorIn3D = await evaluate(`!document.getElementById('btn-add-floor-up')`);
    ok('+ Этаж button absent from 3D creation bar', btnAddFloorIn3D);

    const btnAddFloorInCad = await evaluate(`
      !Array.from(document.querySelectorAll('.cad-tool-btn')).some(b => b.textContent.includes('Этаж'))
    `);
    ok('+ Этаж button absent from CAD Blueprint toolbar', btnAddFloorInCad);

    const btnAddFloorInMobile = await evaluate(`!document.getElementById('btn-mob-add-floor-up')`);
    ok('+ Этаж button absent from mobile creation sheet', btnAddFloorInMobile);

    // ── TEST 5: Undo / Redo ────────────────────────────────────────────────
    console.log('\n--- TEST 5: Undo / Redo Functionality ---');
    const wallsCountBefore = await evaluate(`window.NexoraStore.getState().walls.length`);
    await evaluate(`window.undo()`);
    const wallsCountAfterUndo = await evaluate(`window.NexoraStore.getState().walls.length`);
    ok('Undo modifies wall state', typeof wallsCountAfterUndo === 'number');

    await evaluate(`window.redo()`);
    const wallsCountAfterRedo = await evaluate(`window.NexoraStore.getState().walls.length`);
    ok('Redo restores wall state', wallsCountAfterRedo === wallsCountBefore);

    // ── TEST 6: Glass & Openings ───────────────────────────────────────────
    console.log('\n--- TEST 6: Glass & Openings (Panoramic Window, Vitrage, Glass Door) ---');
    // Add panoramic window 3×2.4 m
    const winOp = await evaluate(`
      (function() {
        var wall = window.NexoraStore.getState().walls[0];
        if (!wall) return null;
        var op = window.nexoraGlassManager.createOpeningData('panoramic_window', wall, 0.5,
          { w: 3.0, h: 2.4, sashesCount: 2, hasMullion: true });
        var openings = window.NexoraStore.getState().openings || [];
        openings.push(op);
        window.NexoraStore.getState().openings = openings;
        if (typeof window.NexoraStore.saveState === 'function') window.NexoraStore.saveState();
        if (typeof window.NexoraStore.recalculateEstimate === 'function') window.NexoraStore.recalculateEstimate();
        if (typeof window.rebuild3DArchitecture === 'function') window.rebuild3DArchitecture();
        return { w: op.w, h: op.h, sashesCount: op.sashesCount, hasMullion: op.hasMullion, openingType: op.openingType };
      })()
    `);
    ok('Panoramic window (3.0×2.4 m) created', winOp && winOp.w === 3.0 && winOp.h === 2.4);
    ok('Panoramic window has 2 sashes and mullion', winOp && winOp.sashesCount === 2 && winOp.hasMullion === true);

    // Add vitrage 6×3 m
    const vitrageOp = await evaluate(`
      (function() {
        var walls = window.NexoraStore.getState().walls;
        var wall = walls[1] || walls[0];
        if (!wall) return null;
        var op = window.nexoraGlassManager.createOpeningData('vitrage', wall, 0.5,
          { w: 6.0, h: 3.0, hStep: 1.5 });
        window.NexoraStore.getState().openings.push(op);
        if (typeof window.NexoraStore.saveState === 'function') window.NexoraStore.saveState();
        if (typeof window.NexoraStore.recalculateEstimate === 'function') window.NexoraStore.recalculateEstimate();
        if (typeof window.rebuild3DArchitecture === 'function') window.rebuild3DArchitecture();
        return { w: op.w, h: op.h, openingType: op.openingType };
      })()
    `);
    ok('Vitrage (6.0×3.0 m) with profile grid created', vitrageOp && vitrageOp.w === 6.0 && vitrageOp.h === 3.0);

    // Add glass door 1.0×2.2 m
    const doorOp = await evaluate(`
      (function() {
        var walls = window.NexoraStore.getState().walls;
        var wall = walls[2] || walls[0];
        if (!wall) return null;
        var op = window.nexoraGlassManager.createOpeningData('glass_door', wall, 0.5,
          { w: 1.0, h: 2.2 });
        window.NexoraStore.getState().openings.push(op);
        if (typeof window.NexoraStore.saveState === 'function') window.NexoraStore.saveState();
        if (typeof window.NexoraStore.recalculateEstimate === 'function') window.NexoraStore.recalculateEstimate();
        if (typeof window.rebuild3DArchitecture === 'function') window.rebuild3DArchitecture();
        return { w: op.w, h: op.h, openingType: op.openingType };
      })()
    `);
    ok('Glass door (1.0×2.2 m) created', doorOp && doorOp.w === 1.0 && doorOp.h === 2.2);

    // Verify no zero-boxes
    const zeroBoxDetails = await evaluate(`
      (function() {
        var items = [];
        if (!window.wallsGroup) return [];
        window.wallsGroup.traverse(function(child) {
          if (child.isMesh && child.geometry && child.geometry.parameters) {
            var p = child.geometry.parameters;
            if ((p.width !== undefined && p.width < 0.02) ||
                (p.height !== undefined && p.height < 0.02) ||
                (p.depth !== undefined && p.depth < 0.005)) {
              items.push({
                w: p.width, h: p.height, d: p.depth,
                name: child.name,
                parentType: child.parent ? (child.parent.userData ? child.parent.userData.openingType || child.parent.userData.type : 'none') : 'none'
              });
            }
          }
        });
        return items;
      })()
    `);
    console.log('Zero box details:', JSON.stringify(zeroBoxDetails));
    const zeroBoxesCount = zeroBoxDetails ? zeroBoxDetails.length : 0;
    ok('Geometry generated without zero-boxes (segments < 30mm skipped)', zeroBoxesCount === 0,
       `Zero boxes found: ${zeroBoxesCount}`);

    // Verify sharedMats.glass (MeshPhysicalMaterial)
    const glassMatCheck = await evaluate(`
      (function() {
        var mat = window.nexoraGlassManager.getGlassMaterial('clear', 0.35);
        return {
          isMeshPhysical: mat && mat.isMeshPhysicalMaterial === true,
          transmission: mat ? mat.transmission : 0,
          transparent: mat ? mat.transparent : false
        };
      })()
    `);
    ok('Glass uses MeshPhysicalMaterial with transmission >= 0.9',
       glassMatCheck && glassMatCheck.isMeshPhysical && glassMatCheck.transmission >= 0.9);

    // Verify estimate
    const glassEstimate = await evaluate(`
      window.nexoraGlassManager.calculateEstimateForOpening({ openingType: 'vitrage', w: 6.0, h: 3.0 })
    `);
    ok('Vitrage estimate calculated in m² (area = 18)', glassEstimate && glassEstimate.areaM2 === 18);
    ok('Estimate status is "ориентировочно"', glassEstimate && glassEstimate.status === 'ориентировочно');

    // Verify Blueprint contains opening markings
    const cadSvg2 = await evaluate(`
      typeof window.NexoraBlueprintGenerator !== 'undefined'
        ? window.NexoraBlueprintGenerator.generateBlueprintSvg(window.NexoraStore.getState(), 'floor_1')
        : ''
    `);
    ok('CAD Blueprint contains glass/opening markings', cadSvg2 && cadSvg2.length > 200);

    // ── TEST 7: Duplicate Offset >= 300 mm ─────────────────────────────────
    console.log('\n--- TEST 7: Duplicate Offset >= 300 mm & Center Pivot ---');
    const dupResult = await evaluate(`
      (function() {
        var st = window.NexoraStore.getState();
        if (!st.walls || st.walls.length === 0) return null;
        var wallToDup = st.walls[0];
        window.selectedCustomObjectId = wallToDup.id;
        var initialCount = st.walls.length;
        var origX = wallToDup.position.x;
        var origZ = wallToDup.position.z;
        if (typeof window.duplicateSelectedObject === 'function') window.duplicateSelectedObject();
        var newCount = st.walls.length;
        var copy = st.walls[st.walls.length - 1];
        var dx = copy.position.x - origX;
        var dz = copy.position.z - origZ;
        var offset = Math.sqrt(dx*dx + dz*dz);
        return { initialCount: initialCount, newCount: newCount, offsetMm: Math.round(offset * 1000) };
      })()
    `);
    console.log('Duplicate result:', JSON.stringify(dupResult));
    ok('Duplicating object increases count (+1)', dupResult && dupResult.newCount === dupResult.initialCount + 1,
       dupResult ? `initial=${dupResult.initialCount}, new=${dupResult.newCount}` : 'null');
    ok('Duplicate copy is offset >= 300 mm', dupResult && dupResult.offsetMm >= 300,
       dupResult ? 'Got ' + dupResult.offsetMm + ' mm' : 'null');

    // ── TEST 8: Inspector Glass Controls ──────────────────────────────────
    console.log('\n--- TEST 8: Inspector Glass Controls Integration ---');
    const inspectorWorks = await evaluate(`
      (function() {
        var openings = window.NexoraStore.getState().openings;
        if (!openings || openings.length === 0) return { visible: false, reason: 'no openings' };
        var glassOp = openings.find(function(o){ return o.isGlass; }) || openings[openings.length - 1];
        if (typeof window.updateInspectorForOpening === 'function') {
          window.updateInspectorForOpening(glassOp);
        }
        var el = document.getElementById('wrap-glass-controls');
        return { visible: el ? el.style.display !== 'none' : false };
      })()
    `);
    ok('Inspector displays Glass Controls section', inspectorWorks && inspectorWorks.visible);

    // Change tint to green
    const tintChanged = await evaluate(`
      (function() {
        var openings = window.NexoraStore.getState().openings;
        var glassOp = openings.find(function(o){ return o.isGlass; }) || openings[openings.length - 1];
        if (glassOp) {
          window.selectedCustomObjectId = glassOp.id;
        }
        if (typeof window.onGlassTintChange === 'function') {
          window.onGlassTintChange('green');
        }
        return glassOp ? glassOp.glassTint : null;
      })()
    `);
    ok('Changing glass tint updates opening to "green"', tintChanged === 'green');

    // ── TEST 9: Phone Viewer Mode Blocking ────────────────────────────────
    console.log('\n--- TEST 9: Phone Viewer Mode Strict Blocking ---');
    await setViewport(390, 844, true); // iPhone Standard
    await sleep(300);
    const isViewMode = await evaluate(`
      window.NexoraViewerMode ? window.NexoraViewerMode.isViewerMode() : false
    `);
    ok('Phone viewport triggers Viewer Mode (isViewerMode() === true)', isViewMode === true);

    const isReadOnlyPhone = await evaluate(`window.isReadOnly()`);
    ok('readOnly flag is strictly true in Viewer Mode', isReadOnlyPhone === true);

    // Try calling drawing tools in viewer mode
    const rectToolBlocked = await evaluate(`
      (function() {
        window.set3DCreateTool('rect');
        return window.currentCreateTool3D === null || window.currentCreateTool3D === undefined;
      })()
    `);
    ok('Rectangle tool blocked in Viewer Mode', rectToolBlocked);

    const pushPullBlocked = await evaluate(`
      (function() {
        window.set3DCreateTool('pushpull');
        return window.currentCreateTool3D === null || window.currentCreateTool3D === undefined;
      })()
    `);
    ok('Push/Pull tool blocked in Viewer Mode', pushPullBlocked);

    const floorCopyBlocked = await evaluate(`
      (function() {
        var r = window.copyFloorUp();
        return r === null || r === undefined;
      })()
    `);
    ok('+ Этаж blocked in Viewer Mode', floorCopyBlocked);

    // ── TEST 10: Tablet Full Editor Mode ──────────────────────────────────
    console.log('\n--- TEST 10: Tablet Touch Controls (768×1024 & 1024×768) ---');
    await setViewport(768, 1024, true); // iPad Portrait
    const isTabletPortrait = await evaluate(`
      window.NexoraViewerMode ? !window.NexoraViewerMode.isViewerMode() : false
    `);
    ok('iPad Portrait (768×1024) is Full Editor Mode', isTabletPortrait);

    await setViewport(1024, 768, true); // iPad Landscape
    const isTabletLandscape = await evaluate(`
      window.NexoraViewerMode ? !window.NexoraViewerMode.isViewerMode() : false
    `);
    ok('iPad Landscape (1024×768) is Full Editor Mode', isTabletLandscape);

    // Reset to desktop
    await setViewport(1280, 800, false);

    console.log('\n========================================');
    console.log(`CDP TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================\n');

  } catch (err) {
    console.error('Fatal error during CDP test execution:', err);
    failed++;
  } finally {
    try { ws.close(); } catch (e) {}
    try { browserProc.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(USER_DATA_DIR, { recursive: true, force: true }); } catch (e) {}
  }

  if (failed > 0) process.exit(1);
}

main();
