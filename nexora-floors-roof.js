/**
 * NEXORA HOME — Floors 3D Switcher & Multi-Floor Visualization Module
 * Version 2.0 (Floors & Blueprints only - Roof generator removed per spec)
 *
 * Adds to the 3D viewport:
 *  - Floor switcher bar (All / Floor 1..N)
 *  - Exploded view mode with TWEEN animation
 *  - sync3DFloorVisibility() — filters 3D meshes by active floor
 *  - Real data project completeness calculation (without roof)
 *  - Ergonomics audit from real project doors
 *  - Dynamic CAD blueprint sheets list & stamps
 *
 * Does NOT touch villa-sample code, Three.js scene setup, or IndexedDB.
 */
(function(global) {
  'use strict';

  // ─── Constants ────────────────────────────────────────────────────────────
  const EXPLODE_GAP   = 2.0;   // metres between floors in exploded view
  const EXPLODE_MS    = 700;   // animation duration ms

  // ─── State ────────────────────────────────────────────────────────────────
  let explodedViewActive = false;

  // per-mesh original Y cache for exploded animation
  const origY = new WeakMap();

  // ─── UI: 3D Floor Switcher Bar ────────────────────────────────────────────

  function render3DFloorPills() {
    const container = document.getElementById('3d-floor-pills');
    if (!container || !global.NexoraBuilder) return;

    const floors = global.NexoraBuilder.getFloors();
    const activeId = global.NexoraBuilder.activeFloorId;

    let html = `<button class="floor-pill-btn ${activeId === 'all' ? 'active' : ''}"
      onclick="set3DFloorView('all')" title="Показать все этажи">Все</button>`;

    floors.forEach(f => {
      html += `<button class="floor-pill-btn ${f.id === activeId ? 'active' : ''}"
        onclick="set3DFloorView('${f.id}')" title="${f.name}">${f.index}</button>`;
    });

    container.innerHTML = html;

    // Update header label
    const lbl = document.getElementById('3d-active-floor-label');
    if (lbl) {
      const af = global.NexoraBuilder.getActiveFloor();
      lbl.textContent = activeId === 'all' ? 'Все этажи' : (af ? af.name : 'Этаж 1');
    }

    // Update explode button state
    const btn = document.getElementById('btn-explode-view');
    if (btn) {
      btn.classList.toggle('active', explodedViewActive);
      btn.title = explodedViewActive ? 'Сложить этажи' : 'Разнесённый вид';
    }
  }
  global.render3DFloorPills = render3DFloorPills;

  function set3DFloorView(floorIdOrAll) {
    if (!global.NexoraBuilder) return;
    if (floorIdOrAll === 'all') {
      global.NexoraBuilder.setFloorViewMode('all');
    } else {
      global.NexoraBuilder.setActiveFloor(floorIdOrAll);
      global.NexoraBuilder.setFloorViewMode('active');
    }
    render3DFloorPills();
    sync3DFloorVisibility();
    // Stage 3: smooth camera fly to selected floor
    if (floorIdOrAll !== 'all' && typeof global.flyCameraToSmooth === 'function') {
      const floors = global.NexoraBuilder.getFloors();
      const fl = floors.find(f => f.id === floorIdOrAll);
      if (fl) {
        const floorY = (fl.index - 1) * (fl.height || 3.0);
        const targetY = floorY + (fl.height || 3.0) * 0.5;
        const curPos = (global.camera) ? global.camera.position : null;
        const curTgt = (global.orbitControls) ? global.orbitControls.target : null;
        if (curPos && curTgt) {
          const dist = Math.max(8, curPos.distanceTo(curTgt));
          global.flyCameraToSmooth(
            new THREE.Vector3(curPos.x, targetY + dist * 0.6, curPos.z),
            new THREE.Vector3(curTgt.x, targetY, curTgt.z),
            700
          );
        }
      }
    }
  }
  global.set3DFloorView = set3DFloorView;

  // ─── sync3DFloorVisibility ────────────────────────────────────────────────
  // Called by NexoraBuilder.setActiveFloor / setFloorViewMode.
  // Filters wallsGroup / doorsGroup / furnitureGroup meshes by floorId.

  function sync3DFloorVisibility() {
    // Stage A: Entire building is always visible in 3D (activeFloor = 'all' in 3D)
    // Floor filtering is reserved strictly for 'blueprints' CAD sheets
    const isBlueprints = typeof currentCadSheetKey !== 'undefined' && currentCadSheetKey !== 'all';
    const is3D = typeof currentNavScreen === 'undefined' || currentNavScreen === '3d';
    if (is3D && !isBlueprints) {
      const wg = global._nexora3D_wallsGroup;
      const rg = global._nexora3D_roofGroup;
      const dg = global._nexora3D_doorsGroup;
      const fg = global._nexora3D_furnitureGroup;
      [wg, rg, dg, fg].forEach(group => {
        if (!group) return;
        group.traverse(mesh => {
          if (mesh.isMesh || mesh.isGroup) {
            mesh.visible = true;
          }
        });
      });
      return;
    }
    const builder = global.NexoraBuilder;
    if (!builder) return;

    const floors   = builder.getFloors();
    const activeId = builder.activeFloorId;
    const mode     = builder.floorViewMode; // 'all' | 'active' | 'ghost'

    // Access the THREE.js groups exposed on window by the renderer
    const wg  = global._nexora3D_wallsGroup;
    const rg  = global._nexora3D_roofGroup;
    const dg  = global._nexora3D_doorsGroup;
    const fg  = global._nexora3D_furnitureGroup;

    function applyVisibility(group) {
      if (!group) return;
      group.traverse(mesh => {
        if (!mesh.isMesh && !mesh.isGroup) return;
        const fid = mesh.userData && mesh.userData.floorId;
        if (!fid) return; // villa hardcoded meshes (no floorId) — untouched

        if (mode === 'all') {
          mesh.visible = true;
          if (mesh.material) {
            mesh.material.transparent = !!mesh.material._wasTransparent;
            mesh.material.opacity = mesh.material._origOpacity != null
              ? mesh.material._origOpacity : 1.0;
          }
        } else if (mode === 'active') {
          mesh.visible = (fid === activeId);
          if (mesh.material) {
            mesh.material.transparent = !!mesh.material._wasTransparent;
            mesh.material.opacity = mesh.material._origOpacity != null
              ? mesh.material._origOpacity : 1.0;
          }
        } else if (mode === 'ghost') {
          mesh.visible = true;
          if (mesh.material) {
            if (mesh.material._origOpacity == null) {
              mesh.material._origOpacity    = mesh.material.opacity;
              mesh.material._wasTransparent = mesh.material.transparent;
            }
            const isActive = (fid === activeId);
            mesh.material.transparent = true;
            mesh.material.opacity = isActive ? 1.0 : 0.18;
          }
        }
      });
    }

    applyVisibility(wg);
    applyVisibility(dg);
    applyVisibility(fg);

    // Roof visibility for villa: strictly hidden in cutaway mode, visible in facade/exterior
    if (rg) {
      const isCutawayMode = (typeof global.isCutaway !== 'undefined') ? !!global.isCutaway : false;
      if (isCutawayMode) {
        rg.visible = false;
      } else {
        const topFloorId = floors.length > 0 ? floors[floors.length - 1].id : null;
        rg.visible = (mode === 'all') || (mode === 'active' && activeId === topFloorId);
      }
      // Ensure all child meshes (roof slab, parapets) inherit proper visibility
      rg.traverse(child => {
        if (child.isMesh) {
          child.visible = rg.visible;
        }
      });
    }

    render3DFloorPills();
  }
  global.sync3DFloorVisibility = sync3DFloorVisibility;

  // ─── Exploded View ────────────────────────────────────────────────────────

  function toggle3DExplodedView() {
    if (!global.NexoraBuilder) return;
    if (typeof TWEEN === 'undefined') {
      console.warn('[Floors] TWEEN not loaded, skipping animation');
      return;
    }

    explodedViewActive = !explodedViewActive;

    const floors = global.NexoraBuilder.getFloors();
    const wg     = global._nexora3D_wallsGroup;
    const dg     = global._nexora3D_doorsGroup;
    const fg     = global._nexora3D_furnitureGroup;
    const rg     = global._nexora3D_roofGroup;

    function tweenGroup(group) {
      if (!group) return;
      group.traverse(mesh => {
        if (!mesh.isMesh && !mesh.isGroup) return;
        const fid = mesh.userData && mesh.userData.floorId;
        if (!fid) return;

        const floorIdx = floors.findIndex(f => f.id === fid);
        if (floorIdx < 0) return;

        if (!origY.has(mesh)) origY.set(mesh, mesh.position.y);
        const baseY  = origY.get(mesh);
        const offset = explodedViewActive ? floorIdx * EXPLODE_GAP : 0;
        const targetY = baseY + offset;

        new TWEEN.Tween({ y: mesh.position.y })
          .to({ y: targetY }, EXPLODE_MS)
          .easing(TWEEN.Easing.Cubic.InOut)
          .onUpdate(obj => { mesh.position.y = obj.y; })
          .start();
      });
    }

    tweenGroup(wg);
    tweenGroup(dg);
    tweenGroup(fg);

    if (rg) {
      const lastIdx = floors.length - 1;
      const offset  = explodedViewActive ? lastIdx * EXPLODE_GAP : 0;
      if (!origY.has(rg)) origY.set(rg, rg.position.y);
      const baseY = origY.get(rg);
      new TWEEN.Tween({ y: rg.position.y })
        .to({ y: baseY + offset }, EXPLODE_MS)
        .easing(TWEEN.Easing.Cubic.InOut)
        .onUpdate(obj => { rg.position.y = obj.y; })
        .start();
    }

    render3DFloorPills();

    if (global.showToast) {
      global.showToast(explodedViewActive ? 'Разнесённый вид: этажи раздвинуты' : 'Этажи сложены');
    }
  }
  global.toggle3DExplodedView = toggle3DExplodedView;
  global.explodedViewActive = () => explodedViewActive;

  // ─── Completeness / Passport helpers (No roof) ───────────────────────────

  function computeProjectCompleteness() {
    const store = global.NexoraStore;
    if (!store) return { score: 0, missing: ['Нет данных'], checks: [] };
    const s = store.getState();

    const walls    = s.walls    || [];
    const rooms    = s.rooms    || [];
    const openings = s.openings || [];
    const furn     = s.furnitureItems || [];

    // 8 balanced checks (without roof):
    const checks = [
      { label: 'Стены нарисованы',                   ok: walls.length > 0 },
      { label: 'Замкнутые комнаты (полы)',             ok: rooms.some(r => r.points && r.points.length >= 3) },
      { label: 'Есть двери',                          ok: openings.some(o => o.type === 'door') },
      { label: 'Есть окна',                           ok: openings.some(o => o.type === 'window') },
      { label: 'Материалы стен заданы',               ok: walls.some(w => w.material && w.material !== 'plaster') },
      { label: 'Материалы полов заданы',              ok: rooms.some(r => r.floorMatId || (r.floorType && r.floorType !== '')) },
      { label: 'Мебель расставлена',                  ok: furn.length > 0 },
      { label: 'Смета не нулевая',                    ok: !!(s.estimate && s.estimate.summary && s.estimate.summary.grandTotal > 0) },
    ];

    const passed  = checks.filter(c => c.ok).length;
    const score   = Math.round((passed / checks.length) * 100);
    const missing = checks.filter(c => !c.ok).map(c => c.label);
    return { score, missing, checks };
  }
  global.computeProjectCompleteness = computeProjectCompleteness;

  // ─── Ergonomics real-data check ───────────────────────────────────────────

  function checkErgonomicsFromState() {
    const store = global.NexoraStore;
    if (!store) return { noData: true, message: 'Нет данных: добавьте двери в проект' };
    const s    = store.getState();
    const openings = s.openings || [];
    const doors    = openings.filter(o => o.type === 'door');

    const isVilla = s.projectMeta &&
      s.projectMeta.totalArea === 108.0 &&
      s.rooms && s.rooms.some(r => r.id === 'rm_great_room');

    if (!isVilla && doors.length === 0) {
      return { noData: true, message: 'Нет данных: добавьте двери в проект' };
    }

    const results = doors.map(d => {
      const w = d.w || d.width || d['ширина'] || 0.9;
      return {
        id:   d.id,
        name: d.name || d.mark || d.id,
        widthM: Math.round(w * 1000),
        ok: w >= 0.8
      };
    });

    return {
      noData: false,
      results,
      allOk: results.length === 0 || results.every(r => r.ok),
      totalDoors: doors.length
    };
  }
  global.checkErgonomicsFromState = checkErgonomicsFromState;

  // ─── Blueprint sheet data from state (No roof for custom) ────────────────

  function getBlueprintSheetList() {
    const store = global.NexoraStore;
    if (!store) return [];
    const s = store.getState();
    const floors = s.floors || [];

    const isVilla = s.projectMeta &&
      s.projectMeta.totalArea === 108.0 &&
      s.rooms && s.rooms.some(r => r.id === 'rm_great_room');

    const sheets = [];

    // One floor plan per floor
    if (floors.length > 0) {
      floors.forEach(f => {
        sheets.push({ id: `floor-plan-${f.id}`, name: `План ${f.name}`, type: 'floor-plan', floorId: f.id });
      });
    } else {
      sheets.push({ id: 'floor-plan-1', name: 'План этажа', type: 'floor-plan', floorId: 'floor_1' });
    }

    // Electrical if outlets/lights exist
    const elems = (s.objects || []).filter(o => ['light', 'outlet', 'switch'].includes(o.type));
    if (elems.length > 0 || isVilla) {
      sheets.push({ id: 'electrical', name: 'ЭОМ. Освещение и розетки', type: 'electrical', floorId: null });
    }

    // Facade South + North
    sheets.push({ id: 'facade-south', name: 'Фасад. Южный', type: 'facade', dir: 'south' });
    sheets.push({ id: 'facade-north', name: 'Фасад. Северный', type: 'facade', dir: 'north' });

    // Section 1-1
    sheets.push({ id: 'section-1', name: 'Разрез 1-1', type: 'section' });

    // Roof plan sheet ONLY for villa-sample
    if (isVilla) {
      sheets.push({ id: 'roof-plan', name: 'План кровли', type: 'roof-plan' });
    }

    return sheets;
  }
  global.getBlueprintSheetList = getBlueprintSheetList;

  function getSheetStamp(sheetName, sheetNum, totalSheets) {
    const store = global.NexoraStore;
    const meta  = store ? store.getState().projectMeta : {};
    return {
      project:    meta.name      || 'Новый проект',
      area:       meta.totalArea || '—',
      floors:     meta.floorsCount || 1,
      sheet:      `Лист ${sheetNum} из ${totalSheets}`,
      sheetName:  sheetName
    };
  }
  global.getSheetStamp = getSheetStamp;

  // ─── Active-floor label in 3D creation bar ────────────────────────────────

  function update3DCreateBarFloorLabel() {
    const el = document.getElementById('3d-active-floor-badge');
    if (!el || !global.NexoraBuilder) return;
    const af = global.NexoraBuilder.getActiveFloor();
    el.textContent = af ? af.name : '';
  }
  global.update3DCreateBarFloorLabel = update3DCreateBarFloorLabel;

  // ─── Init ─────────────────────────────────────────────────────────────────

  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        render3DFloorPills();
        update3DCreateBarFloorLabel();
      });
    } else {
      render3DFloorPills();
      update3DCreateBarFloorLabel();
    }
  }

  init();

  global.NexoraFloorsRoof = {
    render3DFloorPills,
    set3DFloorView,
    sync3DFloorVisibility,
    toggle3DExplodedView,
    computeProjectCompleteness,
    checkErgonomicsFromState,
    getBlueprintSheetList,
    getSheetStamp,
    update3DCreateBarFloorLabel
  };

})(window);
