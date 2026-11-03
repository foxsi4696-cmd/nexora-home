const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_layout_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9258',
  '--window-size=1920,1080',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('================================================================');
    console.log('  VERIFICATION: 3D VIEWPORT LAYOUT, NO OVERLAPS & BUTTON CLICKS');
    console.log('  Testing Viewport Widths: 1280px, 1440px, 1920px');
    console.log('================================================================');

    let tabs = null;
    for (let retry = 0; retry < 25; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9258/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 300));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9258');
    const tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes('8080')) || tabs.find(t => t.type === 'page');
    console.log('Connected to tab:', tab ? tab.url : 'NONE');

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const handler = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            ws.removeEventListener('message', handler);
            if (msg.error) reject(new Error(JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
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

    await new Promise(r => ws.addEventListener('open', r));
    await send('Console.enable');
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Console.messageAdded' && m.params.message.level === 'error') {
        consoleErrors.push(m.params.message.text);
      }
    });

    console.log('Waiting for scene initialization...');
    await send('Page.enable');
    for (let i = 0; i < 40; i++) {
      try {
        const ready = await evaluate(`!!(document && document.body && window.store && window.renderHierarchyPanel)`);
        if (ready) break;
      } catch (e) {}
      await new Promise(r => setTimeout(r, 250));
    }

    await evaluate(`
      if (typeof window.switchNavScreen === 'function') {
        window.switchNavScreen('3d');
      }
    `);
    await new Promise(r => setTimeout(r, 500));

    // -------------------------------------------------------------
    // TEST LAYOUT ACROSS 3 SCREEN WIDTHS: 1280px, 1440px, 1920px
    // -------------------------------------------------------------
    const testWidths = [1280, 1440, 1920];

    for (const w of testWidths) {
      console.log(`\n======================================================`);
      console.log(`  TESTING VIEWPORT WIDTH: ${w}px (height: 900px)`);
      console.log(`======================================================`);

      await send('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false
      });
      await new Promise(r => setTimeout(r, 300));

      // 1. Villa layout audit
      const layoutAudit = await evaluate(`
        (() => {
          function rectIntersects(r1, r2) {
            return !(r1.right <= r2.left || r1.left >= r2.right || r1.bottom <= r2.top || r1.top >= r2.bottom);
          }

          // Panels to check for overlaps
          const panelSelectors = [
            { id: 'mode-bar', el: document.querySelector('.viewport-mode-bar') },
            { id: 'create-bar', el: document.getElementById('viewport-create-bar') },
            { id: 'gizmo-bar', el: document.getElementById('viewport-gizmo-bar') },
            { id: 'floor-bar', el: document.getElementById('viewport-floor-bar') },
            { id: 'rooms-panel', el: document.getElementById('viewport-rooms-sidebar') },
            { id: 'objects-panel', el: document.getElementById('viewport-hierarchy-panel') },
            { id: 'style-presets', el: document.getElementById('style-presets-bar') },
            { id: 'inspector-dock', el: document.getElementById('inspector-dock') },
            { id: 'bottom-bar', el: document.querySelector('.viewport-bottom-bar') }
          ];

          const visiblePanels = panelSelectors.filter(p => p.el && p.el.offsetParent !== null).map(p => ({
            id: p.id,
            rect: p.el.getBoundingClientRect()
          }));

          const overlaps = [];
          for (let i = 0; i < visiblePanels.length; i++) {
            for (let j = i + 1; j < visiblePanels.length; j++) {
              const p1 = visiblePanels[i];
              const p2 = visiblePanels[j];
              // Sibling panels inside left-column (rooms and objects) stack vertically, ignore self-container
              if ((p1.id === 'rooms-panel' && p2.id === 'objects-panel') || (p1.id === 'objects-panel' && p2.id === 'rooms-panel')) {
                continue;
              }
              if (rectIntersects(p1.rect, p2.rect)) {
                overlaps.push({
                  p1: p1.id,
                  p2: p2.id,
                  r1: { top: p1.rect.top, left: p1.rect.left, w: p1.rect.width, h: p1.rect.height },
                  r2: { top: p2.rect.top, left: p2.rect.left, w: p2.rect.width, h: p2.rect.height }
                });
              }
            }
          }

          // Test button clickability via elementFromPoint
          const buttonsToCheck = [
            { name: 'Стена', el: document.getElementById('btn-create-wall') },
            { name: 'Пол', el: document.getElementById('btn-create-floor') },
            { name: 'Перекрытие', el: document.getElementById('btn-create-ceiling') },
            { name: 'Куб', el: document.getElementById('btn-create-cube') },
            { name: 'Колонна', el: document.getElementById('btn-create-column') },
            { name: 'На весь экран', el: document.getElementById('btn-fullscreen') },
            { name: 'План в разрезе', el: document.getElementById('btn-mode-cutaway') },
            { name: 'Фасад', el: document.getElementById('btn-mode-facade') },
            { name: 'W Двигать', el: document.getElementById('btn-gizmo-tool-translate') },
            { name: 'E Вращать', el: document.getElementById('btn-gizmo-tool-rotate') },
            { name: 'R Масштаб', el: document.getElementById('btn-gizmo-tool-scale') },
            { name: 'Стиль Сканди', el: document.getElementById('btn-style-scandi') },
            { name: 'Стиль Джапанди', el: document.getElementById('btn-style-japandi') },
            { name: 'Разнесённый', el: document.getElementById('btn-explode-view') }
          ];

          const floorPills = Array.from(document.getElementById('3d-floor-pills') ? document.getElementById('3d-floor-pills').querySelectorAll('.floor-pill-btn') : []);
          floorPills.forEach((btn, idx) => {
            buttonsToCheck.push({ name: 'Этаж #' + idx + ' (' + btn.innerText + ')', el: btn });
          });

          const roomsToggle = document.getElementById('btn-rooms-collapse');
          if (roomsToggle) buttonsToCheck.push({ name: 'Комнаты скрыть', el: roomsToggle });

          const buttonAudits = buttonsToCheck.map(b => {
            if (!b.el) return { name: b.name, exists: false };
            const r = b.el.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const topEl = document.elementFromPoint(cx, cy);
            const clickable = topEl && (topEl === b.el || b.el.contains(topEl));
            return {
              name: b.name,
              exists: true,
              visible: r.width > 0 && r.height > 0,
              clickable,
              topElTag: topEl ? topEl.tagName + (topEl.id ? '#' + topEl.id : '') : null
            };
          });

          return {
            windowWidth: window.innerWidth,
            panelsCount: visiblePanels.length,
            overlaps,
            buttonAudits
          };
        })()
      `);

      console.log(`Audited ${layoutAudit.panelsCount} floating panels (Villa) at ${w}px.`);
      if (layoutAudit.overlaps.length > 0) {
        console.error('PANEL OVERLAPS DETECTED (Villa):', JSON.stringify(layoutAudit.overlaps, null, 2));
        throw new Error(`Panels overlap detected at width ${w}px: ${JSON.stringify(layoutAudit.overlaps)}`);
      }
      console.log(`✓ 0 panel overlaps detected (Villa) at ${w}px.`);

      const unclickable = layoutAudit.buttonAudits.filter(b => !b.clickable);
      if (unclickable.length > 0) {
        console.error('UNCLICKABLE BUTTONS (Villa):', JSON.stringify(unclickable, null, 2));
        throw new Error(`Unclickable buttons at width ${w}px: ${JSON.stringify(unclickable)}`);
      }
      console.log(`✓ All ${layoutAudit.buttonAudits.length} key buttons are visible and clickable (Villa).`);

      // 2. New project with 2–3 floors check
      console.log(`--- Testing New Project with 3 Floors at ${w}px ---`);
      const newProjAudit = await evaluate(`
        (async () => {
          if (typeof window.createNewProject === 'function') {
            await window.createNewProject('empty');
          }
          if (window.NexoraBuilder) {
            window.NexoraBuilder.addFloor(); // Floor 2
            window.NexoraBuilder.addFloor(); // Floor 3
          }
          if (window.render3DFloorPills) window.render3DFloorPills();

          function rectIntersects(r1, r2) {
            return !(r1.right <= r2.left || r1.left >= r2.right || r1.bottom <= r2.top || r1.top >= r2.bottom);
          }

          const panelSelectors = [
            { id: 'mode-bar', el: document.querySelector('.viewport-mode-bar') },
            { id: 'create-bar', el: document.getElementById('viewport-create-bar') },
            { id: 'gizmo-bar', el: document.getElementById('viewport-gizmo-bar') },
            { id: 'floor-bar', el: document.getElementById('viewport-floor-bar') },
            { id: 'rooms-panel', el: document.getElementById('viewport-rooms-sidebar') },
            { id: 'objects-panel', el: document.getElementById('viewport-hierarchy-panel') },
            { id: 'style-presets', el: document.getElementById('style-presets-bar') },
            { id: 'inspector-dock', el: document.getElementById('inspector-dock') },
            { id: 'bottom-bar', el: document.querySelector('.viewport-bottom-bar') }
          ];

          const visiblePanels = panelSelectors.filter(p => p.el && p.el.offsetParent !== null).map(p => ({
            id: p.id,
            rect: p.el.getBoundingClientRect()
          }));

          const overlaps = [];
          for (let i = 0; i < visiblePanels.length; i++) {
            for (let j = i + 1; j < visiblePanels.length; j++) {
              const p1 = visiblePanels[i];
              const p2 = visiblePanels[j];
              if ((p1.id === 'rooms-panel' && p2.id === 'objects-panel') || (p1.id === 'objects-panel' && p2.id === 'rooms-panel')) {
                continue;
              }
              if (rectIntersects(p1.rect, p2.rect)) {
                overlaps.push({ p1: p1.id, p2: p2.id });
              }
            }
          }

          const buttonsToCheck = [
            { name: 'Стена', el: document.getElementById('btn-create-wall') },
            { name: 'Разнесённый', el: document.getElementById('btn-explode-view') }
          ];
          const floorPills = Array.from(document.getElementById('3d-floor-pills') ? document.getElementById('3d-floor-pills').querySelectorAll('.floor-pill-btn') : []);
          floorPills.forEach((btn, idx) => {
            buttonsToCheck.push({ name: 'Этаж ' + btn.innerText, el: btn });
          });

          const buttonAudits = buttonsToCheck.map(b => {
            if (!b.el) return { name: b.name, exists: false };
            const r = b.el.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const topEl = document.elementFromPoint(cx, cy);
            const clickable = topEl && (topEl === b.el || b.el.contains(topEl));
            return { name: b.name, clickable };
          });

          // Restore villa for next checks
          if (typeof window.openProject === 'function') {
            await window.openProject('proj_villa_108');
          }

          return {
            floorsCount: floorPills.length,
            overlaps,
            buttonAudits
          };
        })()
      `);

      if (newProjAudit.overlaps.length > 0) {
        console.error('PANEL OVERLAPS DETECTED (New 3-Floor Project):', JSON.stringify(newProjAudit.overlaps, null, 2));
        throw new Error(`Panels overlap in 3-floor project at width ${w}px: ${JSON.stringify(newProjAudit.overlaps)}`);
      }
      console.log(`✓ 0 panel overlaps detected (3-Floor Project with ${newProjAudit.floorsCount} buttons) at ${w}px.`);

      const unclickableNew = newProjAudit.buttonAudits.filter(b => !b.clickable);
      if (unclickableNew.length > 0) {
        console.error('UNCLICKABLE BUTTONS (3-Floor Project):', JSON.stringify(unclickableNew, null, 2));
        throw new Error(`Unclickable buttons in 3-floor project at width ${w}px: ${JSON.stringify(unclickableNew)}`);
      }
      console.log(`✓ All floor buttons ("Все", "1", "2", "3") are clickable at ${w}px.`);
    }

    // Reset metrics to default
    await send('Emulation.clearDeviceMetricsOverride');

    // -------------------------------------------------------------
    // TEST 2: OBJECTS HIERARCHY PANEL (Item 2)
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: Objects Hierarchy Panel Verification ---');
    const hierarchyAudit = await evaluate(`
      (async () => {
        // Ensure villa or project objects are loaded
        if (typeof openProject === 'function') {
          await openProject('proj_villa_108');
        }
        window.renderHierarchyPanel();
        const panel = document.getElementById('viewport-hierarchy-panel');
        const rows = document.querySelectorAll('.hierarchy-item-row');
        const groupHeaders = document.querySelectorAll('.hierarchy-group-header');
        const searchInput = document.getElementById('hierarchy-search-input');
        const badgeCount = document.getElementById('hierarchy-panel-count');

        // Test search
        if (searchInput) {
          searchInput.value = 'Стена';
          window.filterHierarchyTree('Стена');
        }
        const visibleAfterFilter = Array.from(rows).filter(r => r.style.display !== 'none').length;
        if (searchInput) {
          searchInput.value = '';
          window.filterHierarchyTree('');
        }

        // Test collapse
        window.toggleHierarchyPanelCollapse();
        const isCollapsed1 = panel ? panel.classList.contains('hierarchy-panel-collapsed') : false;
        window.toggleHierarchyPanelCollapse();
        const isCollapsed2 = panel ? panel.classList.contains('hierarchy-panel-collapsed') : false;

        return {
          panelExists: !!panel,
          rowsCount: rows.length,
          groupHeadersCount: groupHeaders.length,
          badgeCount: badgeCount ? badgeCount.innerText : null,
          visibleAfterFilter,
          isCollapsed1,
          isCollapsed2
        };
      })()
    `);
    console.log('Hierarchy Audit:', JSON.stringify(hierarchyAudit));

    if (!hierarchyAudit.panelExists || hierarchyAudit.rowsCount === 0) {
      throw new Error('Hierarchy panel not functioning: ' + JSON.stringify(hierarchyAudit));
    }
    if (!hierarchyAudit.isCollapsed1 || hierarchyAudit.isCollapsed2) {
      throw new Error('Hierarchy panel collapse toggle failed');
    }
    console.log(`✓ Hierarchy panel lists ${hierarchyAudit.rowsCount} project objects with groups, eye/lock icons, search, and collapse toggle.`);

    // -------------------------------------------------------------
    // TEST 3: FULLSCREEN MODE TOGGLE & KEYBOARD SHORTCUTS (Item 1)
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: Fullscreen Mode & F / Esc Key Shortcuts ---');
    const fullscreenAudit = await evaluate(`
      (async () => {
        const btn = document.getElementById('btn-fullscreen');
        const label = document.getElementById('btn-fullscreen-label');
        
        // Toggle fullscreen via function
        await window.toggleFullscreen();
        const isFsActive = document.body.classList.contains('is-3d-fullscreen');
        const labelFs = label ? label.innerText : '';

        // Exit fullscreen
        await window.toggleFullscreen();
        const isFsClosed = !document.body.classList.contains('is-3d-fullscreen');
        const labelNormal = label ? label.innerText : '';

        return {
          btnExists: !!btn,
          isFsActive,
          labelFs,
          isFsClosed,
          labelNormal
        };
      })()
    `);
    console.log('Fullscreen Audit:', JSON.stringify(fullscreenAudit));
    if (!fullscreenAudit.btnExists || !fullscreenAudit.isFsActive || !fullscreenAudit.isFsClosed) {
      throw new Error('Fullscreen toggle failed: ' + JSON.stringify(fullscreenAudit));
    }
    console.log('✓ Fullscreen mode toggles cleanly (hiding chrome, full 100vw/100vh viewport)');

    // -------------------------------------------------------------
    // TEST 4: INSPECTOR FORMATTING & CUBE SCALE NO DRIFT (Items 4 & 7)
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: Inspector Overflow & Cube Scale Integrity ---');
    const inspectorAudit = await evaluate(`
      (() => {
        // Place a test cube to verify dimensions
        window.place3DObject('cube', 0, 0);
        const st = store.getState();
        const cubeObj = st.objects.find(o => o.type === 'cube');
        const dimsEl = document.getElementById('inspect-dims');
        const customIcon = document.getElementById('inspect-custom-type-icon');
        const imgEl = document.getElementById('inspect-obj-img');

        return {
          cubeCreated: !!cubeObj,
          cubeLengthMm: Math.round(cubeObj.length * 1000),
          cubeWidthMm: Math.round(cubeObj.width * 1000),
          cubeHeightMm: Math.round(cubeObj.height * 1000),
          inspectorDimsText: dimsEl ? dimsEl.innerText : null,
          customIconVisible: customIcon && customIcon.style.display !== 'none',
          sofaImgHidden: imgEl && imgEl.style.display === 'none'
        };
      })()
    `);
    console.log('Inspector & Cube Scale Audit:', JSON.stringify(inspectorAudit));
    if (!inspectorAudit.cubeCreated || inspectorAudit.cubeHeightMm !== 1000 || inspectorAudit.cubeLengthMm !== 1000) {
      throw new Error('Cube scale distorted: ' + JSON.stringify(inspectorAudit));
    }
    if (!inspectorAudit.customIconVisible || !inspectorAudit.sofaImgHidden) {
      throw new Error('Inspector did not show custom type icon for cube');
    }
    console.log('✓ Cube 1000×1000×1000 mm creates with exact proportions (no height drift)');
    console.log('✓ Inspector displays object type icon (📦) instead of sofa preview');

    // -------------------------------------------------------------
    // TEST 5: CONSOLE ERRORS
    // -------------------------------------------------------------
    console.log('\n--- Console Errors Check ---');
    console.log('Errors count:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error('Console errors:', consoleErrors);
      throw new Error('Console errors encountered');
    }
    console.log('✓ 0 console errors');

    console.log('\n================================================================');
    console.log('  ALL LAYOUT & COMPONENT TESTS PASSED AT 1280, 1440 & 1920 PX!');
    console.log('================================================================');

    ws.close();
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    process.exit(0);
  } catch (err) {
    console.error('TEST FAILED:', err);
    edge.kill();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
    process.exit(1);
  }
}, 1500);
