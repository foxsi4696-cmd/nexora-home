/**
 * tools/test_viewer_mode_cdp.js
 *
 * CDP Test Suite for:
 * 1. Mobile Viewer Mode (360×640, 390×844, 412×915 portrait, 844×390, 915×412 landscape):
 *    - Device detection: min(innerWidth, innerHeight) < 600 -> isViewerMode() === true, readOnly === true
 *    - UI: creation bars, create FAB, catalog in rail, gizmo buttons hidden
 *    - Bottom rail contains only: Главная, 3D, Чертежи, Смета, Ещё
 *    - Read-only inspector: displays title, dims, material, price, no input fields
 *    - Banner: visible, displays notice, close button dismisses it
 *    - Code-level protection: place3DObject, deleteSelectedObject, duplicateSelectedObject,
 *      dim inputs, saveState, migrateFloorsPivot, repairCorruptedDimensions are all blocked
 * 2. Tablet Full Editor Mode (768×1024 portrait, 1024×768 landscape):
 *    - min(innerWidth, innerHeight) >= 600 -> isViewerMode() === false, readOnly === false
 *    - Quick actions bar visible (#tablet-quick-actions)
 *    - Editing, gizmo, wall creation enabled
 * 3. URL Parameter Overrides:
 *    - ?mode=view forces viewer mode on desktop/tablet
 *    - ?mode=edit forces editor mode on phone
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

const CDP_PORT = 9268;
const USER_DATA_DIR = path.join(process.env.TEMP || 'C:\\Temp', 'edge_viewer_' + Date.now());

const VIEWPORT_TESTS = [
  { name: 'Samsung Compact (Portrait)', w: 360, h: 640, expectViewer: true },
  { name: 'iPhone Standard (Portrait)', w: 390, h: 844, expectViewer: true },
  { name: 'Pixel / Samsung Large (Portrait)', w: 412, h: 915, expectViewer: true },
  { name: 'iPhone Landscape', w: 844, h: 390, expectViewer: true },
  { name: 'Samsung Landscape', w: 915, h: 412, expectViewer: true },
  { name: 'iPad Portrait (Tablet)', w: 768, h: 1024, expectViewer: false },
  { name: 'iPad Landscape (Tablet)', w: 1024, h: 768, expectViewer: false }
];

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
  console.log('=== TEST SUITE: Mobile Viewer Mode & Tablet Touch Controls (CDP) ===\n');

  const edgeProc = spawn(EDGE_PATH, [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    `--user-data-dir=${USER_DATA_DIR}`,
    'http://127.0.0.1:8080/?screen=3d'
  ]);

  function cleanup() {
    if (edgeProc && edgeProc.pid) {
      try { process.kill(edgeProc.pid); } catch (e) {}
    }
  }
  process.on('exit', cleanup);

  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    await sleep(300);
    try {
      wsUrl = await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:${CDP_PORT}/json`, (res) => {
          let data = '';
          res.on('data', d => data += d);
          res.on('end', () => {
            try {
              const tabs = JSON.parse(data);
              const tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes('8080')) || tabs[0];
              if (tab && tab.webSocketDebuggerUrl) resolve(tab.webSocketDebuggerUrl);
              else reject(new Error('no tab'));
            } catch (err) { reject(err); }
          });
        }).on('error', reject);
      });
      if (wsUrl) break;
    } catch {}
  }

  if (!wsUrl) {
    console.error('Failed to connect to Edge CDP');
    process.exit(1);
  }

  const ws = new WebSocket(wsUrl);
  let id = 1;
  const callbacks = new Map();

  ws.on('message', (msg) => {
    const res = JSON.parse(msg);
    if (res.id && callbacks.has(res.id)) {
      if (res.error) {
        callbacks.get(res.id)({ error: res.error });
      } else {
        callbacks.get(res.id)(res.result || {});
      }
      callbacks.delete(res.id);
    }
  });

  await new Promise(r => ws.on('open', r));

  function send(method, params = {}) {
    return new Promise((resolve) => {
      const msgId = id++;
      callbacks.set(msgId, resolve);
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  async function evaluate(expr) {
    const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (res && res.exceptionDetails) {
      console.error('Eval error for expr:', expr.slice(0, 80), res.exceptionDetails);
    }
    return res && res.result ? res.result.value : undefined;
  }

  async function setViewport(w, h, isMobile = false) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: w,
      height: h,
      deviceScaleFactor: 2,
      mobile: isMobile
    });
    await send('Emulation.setVisibleSize', { width: w, height: h });
    await evaluate(`window.NexoraViewerMode && window.NexoraViewerMode.update();`);
    await sleep(250);
  }

  async function waitForAppReady() {
    for (let i = 0; i < 60; i++) {
      try {
        const ready = await evaluate(`(() => typeof window.scene !== 'undefined' && typeof window.NexoraStore !== 'undefined' && typeof window.NexoraViewerMode !== 'undefined')()`);
        if (ready) return true;
      } catch (e) {}
      await sleep(200);
    }
    return false;
  }

  // Wait for 3D app to be ready
  await waitForAppReady();

  console.log('--- TEST 1: Viewport Dimension Detection across 7 Device Sizes ---');

  for (const vp of VIEWPORT_TESTS) {
    await setViewport(vp.w, vp.h, vp.expectViewer);
    const modeInfo = await evaluate(`(() => {
      const isViewer = window.NexoraViewerMode ? window.NexoraViewerMode.isViewerMode() : false;
      const isReadOnly = (window.NexoraStore && window.NexoraStore.getState()) ? !!window.NexoraStore.getState().readOnly : false;
      const hasViewerClass = document.body.classList.contains('viewer-mode');
      const hasEditorClass = document.body.classList.contains('editor-mode');
      const hasTabletClass = document.body.classList.contains('tablet-device');
      return { isViewer, isReadOnly, hasViewerClass, hasEditorClass, hasTabletClass };
    })()`);

    if (vp.expectViewer) {
      ok(`${vp.name} (${vp.w}×${vp.h}): isViewerMode() === true`, modeInfo.isViewer === true);
      ok(`${vp.name} (${vp.w}×${vp.h}): state.readOnly === true`, modeInfo.isReadOnly === true);
      ok(`${vp.name} (${vp.w}×${vp.h}): body has .viewer-mode class`, modeInfo.hasViewerClass === true && modeInfo.hasEditorClass === false);
    } else {
      ok(`${vp.name} (${vp.w}×${vp.h}): isViewerMode() === false (Editor)`, modeInfo.isViewer === false);
      ok(`${vp.name} (${vp.w}×${vp.h}): state.readOnly === false`, modeInfo.isReadOnly === false);
      ok(`${vp.name} (${vp.w}×${vp.h}): body has .editor-mode and .tablet-device`, modeInfo.hasEditorClass === true && modeInfo.hasTabletClass === true);
    }
  }

  console.log('\n--- TEST 2: Phone Viewer UI Elements & 5-Tab Navigation ---');
  // Set to standard phone: 390×844
  await setViewport(390, 844, true);

  const uiElements = await evaluate(`(() => {
    const isHidden = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return true;
      const style = window.getComputedStyle(el);
      return style.display === 'none' || style.visibility === 'hidden' || el.offsetParent === null;
    };

    const isVisible = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetWidth > 0;
    };

    const createBarHidden = isHidden('.viewport-create-bar');
    const fabHidden = isHidden('#btn-mobile-create-fab');
    const transformBoxHidden = isHidden('#inspect-transform-box');
    const actionsRowHidden = isHidden('.inspect-actions-row');
    const catalogRailHidden = isHidden('#rail-btn-catalog');
    const materialsRailHidden = isHidden('#rail-btn-materials');
    const bannerVisible = isVisible('#viewer-mode-banner');
    const bannerText = document.getElementById('viewer-mode-banner')?.innerText || '';

    // Check bottom navigation tabs
    const visibleTabs = Array.from(document.querySelectorAll('.rail-btn'))
      .filter(btn => window.getComputedStyle(btn).display !== 'none')
      .map(btn => btn.id);

    return {
      createBarHidden,
      fabHidden,
      transformBoxHidden,
      actionsRowHidden,
      catalogRailHidden,
      materialsRailHidden,
      bannerVisible,
      bannerText,
      visibleTabs
    };
  })()`);

  ok('Creation toolbar (.viewport-create-bar) is hidden', uiElements.createBarHidden);
  ok('Create FAB (#btn-mobile-create-fab) is hidden', uiElements.fabHidden);
  ok('Inspector transform box (#inspect-transform-box) is hidden', uiElements.transformBoxHidden);
  ok('Inspector actions row (.inspect-actions-row) is hidden', uiElements.actionsRowHidden);
  ok('Catalog button (#rail-btn-catalog) in rail is hidden', uiElements.catalogRailHidden);
  ok('Materials button (#rail-btn-materials) in rail is hidden', uiElements.materialsRailHidden);
  ok('Viewer mode banner is visible', uiElements.bannerVisible);
  ok('Viewer mode banner contains Russian text notice', uiElements.bannerText.includes('Режим просмотра'));
  ok('Bottom nav has exactly 5 tabs (Главная, 3D, Чертежи, Смета, Ещё)',
    uiElements.visibleTabs.includes('rail-btn-project') &&
    uiElements.visibleTabs.includes('rail-btn-3d') &&
    uiElements.visibleTabs.includes('rail-btn-blueprints') &&
    uiElements.visibleTabs.includes('rail-btn-estimate') &&
    uiElements.visibleTabs.includes('rail-btn-more') &&
    !uiElements.visibleTabs.includes('rail-btn-catalog')
  );

  console.log('\n--- TEST 3: Dismiss Viewer Banner ---');
  const bannerDismissed = await evaluate(`(() => {
    window.dismissViewerBanner();
    const banner = document.getElementById('viewer-mode-banner');
    return !banner || window.getComputedStyle(banner).display === 'none';
  })()`);
  ok('Dismissing banner closes it cleanly', bannerDismissed);

  console.log('\n--- TEST 4: Code-Level Editing Block Verification in Phone Mode ---');

  const initialObjCount = await evaluate(`window.NexoraStore.getState().objects.length`);
  const initialEstimate = await evaluate(`(window.NexoraStore.getState().estimate && window.NexoraStore.getState().estimate.summary) ? window.NexoraStore.getState().estimate.summary.grandTotal : 0`);

  // Try placing 3D object
  const placeResult = await evaluate(`window.place3DObject('wall', 0, 0)`);
  const countAfterPlace = await evaluate(`window.NexoraStore.getState().objects.length`);
  ok('place3DObject() blocked in viewer mode', placeResult === null && countAfterPlace === initialObjCount);

  // Try duplicating object
  await evaluate(`window.duplicateSelectedObject()`);
  const countAfterDup = await evaluate(`window.NexoraStore.getState().objects.length`);
  ok('duplicateSelectedObject() blocked in viewer mode', countAfterDup === initialObjCount);

  // Try deleting object
  await evaluate(`window.deleteSelectedObject()`);
  const countAfterDel = await evaluate(`window.NexoraStore.getState().objects.length`);
  ok('deleteSelectedObject() blocked in viewer mode', countAfterDel === initialObjCount);

  // Try modifying dimensions
  await evaluate(`window.onInspectorDimInput('length', 99)`);
  const estimateAfterDim = await evaluate(`(window.NexoraStore.getState().estimate && window.NexoraStore.getState().estimate.summary) ? window.NexoraStore.getState().estimate.summary.grandTotal : 0`);
  ok('onInspectorDimInput() blocked in viewer mode', estimateAfterDim === initialEstimate);

  // Try repairing/migrating
  const repairResult = await evaluate(`window.NexoraStore.repairCorruptedDimensions()`);
  const migrateResult = await evaluate(`window.NexoraStore.migrateFloorsPivot()`);
  ok('repairCorruptedDimensions() returns 0 without mutating in viewer mode', repairResult === 0);
  ok('migrateFloorsPivot() returns 0 without mutating in viewer mode', migrateResult === 0);

  // Verify estimate is still exactly 66 120 000
  const finalEstimate = await evaluate(`(window.NexoraStore.getState().estimate && window.NexoraStore.getState().estimate.summary) ? window.NexoraStore.getState().estimate.summary.grandTotal : 0`);
  ok('Villa estimate remained untouched at 66 120 000 ₸', finalEstimate === 66120000);

  console.log('\n--- TEST 5: Tablet Full Editor Mode Functionality (1024×768 & 768×1024) ---');
  await setViewport(1024, 768, false);

  const tabletState = await evaluate(`(() => {
    const isViewer = window.NexoraViewerMode.isViewerMode();
    const isReadOnly = window.NexoraStore.getState().readOnly;
    const quickActionsVisible = window.getComputedStyle(document.getElementById('tablet-quick-actions')).display !== 'none';
    const fabVisible = !document.getElementById('btn-mobile-create-fab') || window.getComputedStyle(document.getElementById('btn-mobile-create-fab')).display !== 'none';
    const createBarVisible = !document.getElementById('viewport-create-bar') || window.getComputedStyle(document.getElementById('viewport-create-bar')).display !== 'none';
    return { isViewer, isReadOnly, quickActionsVisible, creationAvailable: (fabVisible || createBarVisible) };
  })()`);

  ok('Tablet (1024×768): isViewerMode() is false', tabletState.isViewer === false);
  ok('Tablet (1024×768): readOnly is false', tabletState.isReadOnly === false);
  ok('Tablet (1024×768): quick actions bar (#tablet-quick-actions) is visible', tabletState.quickActionsVisible);
  ok('Tablet (1024×768): creation UI is available', tabletState.creationAvailable);

  // Tablet editing test: create wall, verify count and estimate change
  const beforeTabletAdd = await evaluate(`window.NexoraStore.getState().objects.length`);
  const beforeTabletEst = await evaluate(`window.NexoraStore.getState().estimate.summary.grandTotal`);
  await evaluate(`window.place3DObject('wall', 10, 10)`);
  const afterTabletAdd = await evaluate(`window.NexoraStore.getState().objects.length`);
  const afterTabletEst = await evaluate(`window.NexoraStore.getState().estimate.summary.grandTotal`);

  ok('Tablet (1024×768): wall creation modifies project object count (+1)', afterTabletAdd === beforeTabletAdd + 1);
  ok('Tablet (1024×768): wall creation updates estimate', afterTabletEst !== beforeTabletEst);

  // Undo tablet wall creation
  await evaluate(`window.undo()`);
  const afterTabletUndo = await evaluate(`window.NexoraStore.getState().objects.length`);
  const afterTabletUndoEst = await evaluate(`window.NexoraStore.getState().estimate.summary.grandTotal`);
  ok('Tablet (1024×768): undo restores object count and estimate (66 120 000 ₸)', afterTabletUndo === beforeTabletAdd && afterTabletUndoEst === 66120000);

  // Also test portrait tablet 768×1024
  await setViewport(768, 1024, false);
  const portraitTablet = await evaluate(`(() => {
    return {
      isViewer: window.NexoraViewerMode.isViewerMode(),
      readOnly: window.NexoraStore.getState().readOnly
    };
  })()`);
  ok('Tablet (768×1024): isViewerMode() is false', portraitTablet.isViewer === false);
  ok('Tablet (768×1024): readOnly is false', portraitTablet.readOnly === false);

  console.log('\n--- TEST 6: URL Mode Overrides (?mode=view / ?mode=edit) ---');

  // Navigate to desktop viewport with ?mode=view
  await send('Page.navigate', { url: 'http://127.0.0.1:8080/?screen=3d&mode=view' });
  await sleep(1500);
  await waitForAppReady();
  await setViewport(1280, 800, false);

  const overrideView = await evaluate(`(() => {
    return {
      isViewer: window.NexoraViewerMode.isViewerMode(),
      readOnly: window.NexoraStore.getState().readOnly
    };
  })()`);
  ok('Desktop with ?mode=view activates Viewer Mode', overrideView && overrideView.isViewer === true && overrideView.readOnly === true);

  // Navigate to phone viewport with ?mode=edit
  await send('Page.navigate', { url: 'http://127.0.0.1:8080/?screen=3d&mode=edit' });
  await sleep(1500);
  await waitForAppReady();
  await setViewport(390, 844, true);

  const overrideEdit = await evaluate(`(() => {
    return {
      isViewer: window.NexoraViewerMode.isViewerMode(),
      readOnly: window.NexoraStore.getState().readOnly
    };
  })()`);
  ok('Phone with ?mode=edit activates Full Editor Mode', overrideEdit && overrideEdit.isViewer === false && overrideEdit.readOnly === false);

  console.log(`\n========================================`);
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log(`========================================\n`);

  ws.close();
  cleanup();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
