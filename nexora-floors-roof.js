/**
 * NEXORA HOME — Floors 3D Switcher & Roof Generator Module
 * Version 1.0
 *
 * Adds to the 3D viewport:
 *  - Floor switcher bar (All / Floor 1..N)
 *  - Exploded view mode with TWEEN animation
 *  - sync3DFloorVisibility() — filters 3D meshes by active floor
 *  - buildRoofFromState() — generates flat/shed/gable roof geometry
 *  - Roof state in NexoraStore
 *  - Roof inspector panel wiring
 *
 * Does NOT touch villa-sample code, Three.js scene setup, or IndexedDB.
 */
(function(global) {
  'use strict';

  // ─── Constants ────────────────────────────────────────────────────────────
  const EXPLODE_GAP   = 2.0;   // metres between floors in exploded view
  const EXPLODE_MS    = 700;   // animation duration ms
  const ROOF_THICK    = 0.25;  // roof slab thickness (m)

  // ─── State ────────────────────────────────────────────────────────────────
  let explodedViewActive = false;

  // per-mesh original Y cache for exploded animation
  const origY = new WeakMap();

  // ─── Roof defaults ────────────────────────────────────────────────────────
  function ensureRoofState() {
    const state = global.NexoraStore ? global.NexoraStore.getState() : null;
    if (!state) return null;
    if (!state.roof) {
      state.roof = {
        type: 'flat',      // 'flat' | 'shed' | 'gable'
        pitch: 15,         // degrees
        overhang: 500,     // mm
        parapet: 300,      // mm
        ridgeDir: 0,       // 0 = along X axis, 90 = along Z axis
        material: 'plaster'
      };
    }
    return state.roof;
  }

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
      // Keep activeFloorId but show all
      global.NexoraBuilder.setFloorViewMode('all');
    } else {
      global.NexoraBuilder.setActiveFloor(floorIdOrAll);
      global.NexoraBuilder.setFloorViewMode('active');
    }
    render3DFloorPills();
    sync3DFloorVisibility();
  }
  global.set3DFloorView = set3DFloorView;

  // ─── sync3DFloorVisibility ────────────────────────────────────────────────
  // Called by NexoraBuilder.setActiveFloor / setFloorViewMode.
  // Filters wallsGroup / doorsGroup / furnitureGroup meshes by floorId.

  function sync3DFloorVisibility() {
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
            // Save originals once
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

    // Roof visibility: show only when viewing all or topmost floor
    if (rg) {
      const topFloorId = floors.length > 0 ? floors[floors.length - 1].id : null;
      rg.visible = (mode === 'all') || (mode === 'active' && activeId === topFloorId);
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

        // Cache original Y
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

    // Roof sits on top floor: animate separately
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

  // ─── Roof Generator ───────────────────────────────────────────────────────
  // Called from buildArchitecture() for NON-villa projects.
  // Requires window._nexora3D_roofGroup and window._nexora3D_sharedMats to be set
  // by the Three.js initializer.

  function buildRoofFromState() {
    const THREE    = global.THREE;
    const roofGrp  = global._nexora3D_roofGroup;
    const mats     = global._nexora3D_sharedMats;
    if (!THREE || !roofGrp || !mats) return;

    // Clear existing
    while (roofGrp.children.length > 0) {
      const c = roofGrp.children[0];
      if (c.geometry) c.geometry.dispose();
      roofGrp.remove(c);
    }

    const store = global.NexoraStore;
    if (!store) return;
    const state = store.getState();

    // Do not touch villa
    const isVilla = state.projectMeta &&
      state.projectMeta.totalArea === 108.0 &&
      state.rooms && state.rooms.some(r => r.id === 'rm_great_room');
    if (isVilla) return;

    const roof = ensureRoofState();
    if (!roof) return;

    // Find top floor elevation + height
    const floors = (state.floors && state.floors.length > 0)
      ? state.floors
      : [{ elevation: 0, height: 3.0 }];
    const topFloor  = floors[floors.length - 1];
    const topY      = topFloor.elevation + topFloor.height; // metres

    // Compute bounding box of walls on top floor
    const topFloorId = topFloor.id;
    const walls = (state.walls || []).filter(w => !w.floorId || w.floorId === topFloorId);

    if (walls.length === 0) return; // no walls — nothing to roof over

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    walls.forEach(w => {
      if (w.start) { minX = Math.min(minX, w.start.x); maxX = Math.max(maxX, w.start.x); minZ = Math.min(minZ, w.start.z); maxZ = Math.max(maxZ, w.start.z); }
      if (w.end)   { minX = Math.min(minX, w.end.x);   maxX = Math.max(maxX, w.end.x);   minZ = Math.min(minZ, w.end.z);   maxZ = Math.max(maxZ, w.end.z);   }
    });

    if (!isFinite(minX)) return;

    const overhang  = (roof.overhang || 500) / 1000; // mm → m
    const parapet   = (roof.parapet  || 300) / 1000;
    const pitch     = roof.pitch || 15;             // degrees
    const pitchRad  = (pitch * Math.PI) / 180;
    const mat       = mats[roof.material] || mats.plaster;

    const bW = (maxX - minX) + overhang * 2; // total width with overhang
    const bD = (maxZ - minZ) + overhang * 2; // total depth with overhang
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    function addBox(w, h, d, x, y, z, m) {
      const g = new THREE.BoxGeometry(w, h, d);
      g.setAttribute('uv2', g.attributes.uv.clone());
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.isRoof = true;
      roofGrp.add(mesh);
      return mesh;
    }

    if (roof.type === 'flat') {
      // Flat slab
      addBox(bW, ROOF_THICK, bD, cx, topY + ROOF_THICK / 2, cz, mat);

      // Parapet walls
      if (parapet > 0.05) {
        // North
        addBox(bW, parapet, 0.20, cx, topY + parapet / 2, minZ - overhang, mat);
        // South
        addBox(bW, parapet, 0.20, cx, topY + parapet / 2, maxZ + overhang, mat);
        // West
        addBox(0.20, parapet, bD, minX - overhang, topY + parapet / 2, cz, mat);
        // East
        addBox(0.20, parapet, bD, maxX + overhang, topY + parapet / 2, cz, mat);
      }

    } else if (roof.type === 'gable') {
      // Gable roof — ridge along ridgeDir (0 = X axis = E-W ridge)
      const ridgeAlong = (roof.ridgeDir || 0); // 0 = E-W ridge, 90 = N-S ridge
      const ridgeAlongX = (ridgeAlong % 180) < 45 || (ridgeAlong % 180) > 135;

      let roofSpan, roofLen, ridgeH;
      if (ridgeAlongX) {
        roofSpan = bD / 2; // half-span
        roofLen  = bW;
        ridgeH   = Math.tan(pitchRad) * roofSpan;
      } else {
        roofSpan = bW / 2;
        roofLen  = bD;
        ridgeH   = Math.tan(pitchRad) * roofSpan;
      }

      const slopeLen = Math.sqrt(roofSpan * roofSpan + ridgeH * ridgeH);

      if (ridgeAlongX) {
        // South slope
        const sPlane = new THREE.PlaneGeometry(roofLen, slopeLen);
        const sMesh  = new THREE.Mesh(sPlane, mat);
        sMesh.position.set(cx, topY + ridgeH / 2, cz + roofSpan / 2);
        sMesh.rotation.x = -pitchRad;
        sMesh.castShadow = true; sMesh.receiveShadow = true;
        sMesh.userData.isRoof = true;
        roofGrp.add(sMesh);

        // North slope
        const nPlane = new THREE.PlaneGeometry(roofLen, slopeLen);
        const nMesh  = new THREE.Mesh(nPlane, mat);
        nMesh.position.set(cx, topY + ridgeH / 2, cz - roofSpan / 2);
        nMesh.rotation.x = pitchRad;
        nMesh.castShadow = true; nMesh.receiveShadow = true;
        nMesh.userData.isRoof = true;
        roofGrp.add(nMesh);

        // Gable triangles (east & west)
        const triShape = new THREE.Shape();
        triShape.moveTo(-roofSpan, 0);
        triShape.lineTo( roofSpan, 0);
        triShape.lineTo(0, ridgeH);
        triShape.closePath();
        const triGeo = new THREE.ShapeGeometry(triShape);
        [-bW / 2, bW / 2].forEach((xOff, i) => {
          const tm = new THREE.Mesh(triGeo, mat);
          tm.position.set(cx + xOff, topY, cz);
          tm.rotation.y = i === 0 ? Math.PI / 2 : -Math.PI / 2;
          tm.userData.isRoof = true;
          roofGrp.add(tm);
        });
      } else {
        // Ridge along Z (N-S)
        const wPlane = new THREE.PlaneGeometry(roofLen, slopeLen);
        const wMesh  = new THREE.Mesh(wPlane, mat);
        wMesh.position.set(cx - roofSpan / 2, topY + ridgeH / 2, cz);
        wMesh.rotation.y = Math.PI / 2;
        wMesh.rotation.x = -pitchRad;
        wMesh.castShadow = true; wMesh.receiveShadow = true;
        wMesh.userData.isRoof = true;
        roofGrp.add(wMesh);

        const ePlane = new THREE.PlaneGeometry(roofLen, slopeLen);
        const eMesh  = new THREE.Mesh(ePlane, mat);
        eMesh.position.set(cx + roofSpan / 2, topY + ridgeH / 2, cz);
        eMesh.rotation.y = -Math.PI / 2;
        eMesh.rotation.x = -pitchRad;
        eMesh.castShadow = true; eMesh.receiveShadow = true;
        eMesh.userData.isRoof = true;
        roofGrp.add(eMesh);
      }

    } else if (roof.type === 'shed') {
      // Shed roof — single slope
      const ridgeH = Math.tan(pitchRad) * bD;
      const slopeLen = Math.sqrt(bD * bD + ridgeH * ridgeH);

      const sPlane = new THREE.PlaneGeometry(bW, slopeLen);
      const sMesh  = new THREE.Mesh(sPlane, mat);
      sMesh.position.set(cx, topY + ridgeH / 2, cz);
      sMesh.rotation.x = -pitchRad;
      sMesh.castShadow = true; sMesh.receiveShadow = true;
      sMesh.userData.isRoof = true;
      roofGrp.add(sMesh);
    }

    // Store roof area in state for estimate
    const roofAreaM2 = bW * bD;
    if (state.roof) state.roof._areaM2 = Math.round(roofAreaM2 * 100) / 100;
  }
  global.buildRoofFromState = buildRoofFromState;

  // ─── Roof Inspector Panel ─────────────────────────────────────────────────

  function updateRoofInspector() {
    const panel = document.getElementById('roof-inspector-panel');
    if (!panel) return;
    const roof = ensureRoofState();
    if (!roof) return;

    const typeEl      = panel.querySelector('#roof-type-select');
    const pitchEl     = panel.querySelector('#roof-pitch-input');
    const overhangEl  = panel.querySelector('#roof-overhang-input');
    const parapetEl   = panel.querySelector('#roof-parapet-input');
    const ridgeDirEl  = panel.querySelector('#roof-ridgedir-input');
    const areaEl      = panel.querySelector('#roof-area-display');

    if (typeEl)     typeEl.value     = roof.type;
    if (pitchEl)    pitchEl.value    = roof.pitch;
    if (overhangEl) overhangEl.value = roof.overhang;
    if (parapetEl)  parapetEl.value  = roof.parapet;
    if (ridgeDirEl) ridgeDirEl.value = roof.ridgeDir;
    if (areaEl)     areaEl.textContent = roof._areaM2 != null ? `${roof._areaM2} м²` : '—';

    // Show/hide pitch controls depending on type
    const pitchRow   = panel.querySelector('.roof-pitch-row');
    const parapetRow = panel.querySelector('.roof-parapet-row');
    if (pitchRow)   pitchRow.style.display   = roof.type === 'flat' ? 'none' : '';
    if (parapetRow) parapetRow.style.display = roof.type === 'flat' ? ''     : 'none';
  }
  global.updateRoofInspector = updateRoofInspector;

  function applyRoofParam(key, value) {
    const store = global.NexoraStore;
    if (!store) return;
    const state = store.getState();
    const roof  = ensureRoofState();
    if (!roof) return;
    roof[key] = value;
    store.saveState();
    buildRoofFromState();
    updateRoofInspector();
    if (global.showToast) global.showToast('Крыша обновлена');
  }
  global.applyRoofParam = applyRoofParam;

  // ─── Completeness / Passport helpers ─────────────────────────────────────

  function computeProjectCompleteness() {
    const store = global.NexoraStore;
    if (!store) return { score: 0, missing: ['Нет данных'], checks: [] };
    const s = store.getState();

    const walls    = s.walls    || [];
    const rooms    = s.rooms    || [];
    const openings = s.openings || [];
    const furn     = s.furnitureItems || [];

    const checks = [
      { label: 'Стены нарисованы',                   ok: walls.length > 0 },
      { label: 'Замкнутые комнаты (полы)',             ok: rooms.some(r => r.points && r.points.length >= 3) },
      { label: 'Есть двери',                          ok: openings.some(o => o.type === 'door') },
      { label: 'Есть окна',                           ok: openings.some(o => o.type === 'window') },
      { label: 'Материалы стен заданы',               ok: walls.some(w => w.material && w.material !== 'plaster') },
      { label: 'Материалы полов заданы',              ok: rooms.some(r => r.floorMatId || (r.floorType && r.floorType !== '')) },
      { label: 'Крыша добавлена',                     ok: !!(s.roof && s.roof.type) },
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

  // ─── Blueprint sheet data from state ─────────────────────────────────────

  function getBlueprintSheetList() {
    const store = global.NexoraStore;
    if (!store) return [];
    const s = store.getState();
    const floors = s.floors || [];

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
    if (elems.length > 0) {
      sheets.push({ id: 'electrical', name: 'ЭОМ. Освещение и розетки', type: 'electrical', floorId: null });
    }

    // Facade South + North
    sheets.push({ id: 'facade-south', name: 'Фасад. Южный', type: 'facade', dir: 'south' });
    sheets.push({ id: 'facade-north', name: 'Фасад. Северный', type: 'facade', dir: 'north' });

    // Section 1-1
    sheets.push({ id: 'section-1', name: 'Разрез 1-1', type: 'section' });

    // Roof plan if roof exists
    if (s.roof) {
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
    // Ensure roof state exists
    ensureRoofState();

    // Initial render after DOM ready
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
    buildRoofFromState,
    updateRoofInspector,
    applyRoofParam,
    computeProjectCompleteness,
    checkErgonomicsFromState,
    getBlueprintSheetList,
    getSheetStamp
  };

})(window);
