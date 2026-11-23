/**
 * Nexora Unified CAD Blueprint Engine (Stage 6)
 * Generates high-fidelity architectural blueprints from state.objects / state.walls / state.rooms
 * for ANY project (custom user projects, samples, multi-floor buildings).
 * 
 * Features:
 * - Real wall thickness with double-line masonry hatching
 * - Openings: doors with 90° swing arcs & tags, windows with sills & tags
 * - Rooms with names, exact square meters & badges
 * - Coordination axes (1-4, А-В) dynamically placed at building boundaries
 * - Dimension chains (overall and detailed wall segments in mm)
 * - Furniture 2D architectural contours (beds, sofas, tables, kitchen, sanitary)
 * - Stairs with step lines and directional walk arrow
 * - Multi-floor support: separate plan for each floor with floor pills
 */
(function(window) {
  'use strict';

  function generateBlueprintSvg(pState, activeFloorId = null) {
    pState = pState || {};
    const floors = (pState.floors && pState.floors.length > 0)
      ? pState.floors
      : [{ id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0.0, height: 3.0 }];

    // Determine current floor
    const curFloor = floors.find(f => f.id === activeFloorId) || floors[0];
    const floorId = curFloor.id;
    const floorIndex = curFloor.index || 1;
    const floorElevation = (floorIndex - 1) * (curFloor.height || 3.0);

    // 1. Extract and normalize walls for this floor
    const allWalls = [];
    (pState.walls || []).forEach((w, idx) => {
      const wFid = w.floorId || 'floor_1';
      if (wFid !== floorId && floors.length > 1) return;
      const x1 = (typeof w.x1 === 'number') ? w.x1 : (w.start ? w.start.x : 0);
      const z1 = (typeof w.y1 === 'number') ? w.y1 : (w.start ? (w.start.z ?? w.start.y) : 0);
      const x2 = (typeof w.x2 === 'number') ? w.x2 : (w.end ? w.end.x : 0);
      const z2 = (typeof w.y2 === 'number') ? w.y2 : (w.end ? (w.end.z ?? w.end.y) : 0);
      allWalls.push({
        id: w.id || `wall_${idx}`,
        x1, z1, x2, z2,
        thickness: w.thickness || 0.25,
        height: w.height || 3.0,
        floorId: wFid
      });
    });

    // From state.objects where type is wall
    (pState.objects || []).forEach((obj, idx) => {
      const type = (obj.type || obj['тип'] || '').toLowerCase();
      if (!type.includes('wall') && !type.includes('стена')) return;
      if (allWalls.some(w => w.id === obj.id)) return;
      const oFid = obj.floorId || obj.floor || 'floor_1';
      if (oFid !== floorId && floors.length > 1) return;

      const pos = obj.position || obj['позиция'] || { x: 0, z: 0 };
      const w = obj.width || obj['ширина'] || 3.0;
      const d = obj.thickness || obj['толщина'] || obj.length || obj['длина'] || 0.25;
      const rot = obj.rotation?.y || obj.rotY || 0;

      const halfW = w / 2;
      const cos = Math.cos(rot), sin = Math.sin(rot);
      allWalls.push({
        id: obj.id || `obj_wall_${idx}`,
        x1: pos.x - halfW * cos,
        z1: pos.z - halfW * sin,
        x2: pos.x + halfW * cos,
        z2: pos.z + halfW * sin,
        thickness: d,
        height: obj.height || 3.0,
        floorId: oFid
      });
    });

    // 2. Extract and normalize rooms for this floor
    const allRooms = [];
    (pState.rooms || []).forEach((r, idx) => {
      const rFid = r.floorId || 'floor_1';
      if (rFid !== floorId && floors.length > 1) return;
      allRooms.push({
        id: r.id || `room_${idx}`,
        name: r.name || `Помещение ${idx + 1}`,
        area: r.area || ((r.w && r.d) ? (r.w * r.d / 1000000) : 15.0),
        points: r.points || null,
        floorId: rFid,
        bounds: r.bounds || null
      });
    });

    // 3. Extract openings (doors and windows) for this floor
    const allDoors = [];
    const allWindows = [];
    (pState.openings || []).forEach((op, idx) => {
      const oFid = op.floorId || 'floor_1';
      if (oFid !== floorId && floors.length > 1) return;

      let ox = op.x;
      let oz = op.z;
      let rotY = op.rotY || op.angle || 0;

      // If position not set directly but wallId is known, calculate from host wall
      if ((ox === undefined || oz === undefined) && op.wallId && pState.walls) {
        const hw = pState.walls.find(w => w.id === op.wallId);
        if (hw) {
          const x1 = (typeof hw.x1 === 'number') ? hw.x1 : (hw.start ? hw.start.x : 0);
          const z1 = (typeof hw.y1 === 'number') ? hw.y1 : (hw.start ? (hw.start.z ?? hw.start.y) : 0);
          const x2 = (typeof hw.x2 === 'number') ? hw.x2 : (hw.end ? hw.end.x : 0);
          const z2 = (typeof hw.y2 === 'number') ? hw.y2 : (hw.end ? (hw.end.z ?? hw.end.y) : 0);
          const dx = x2 - x1;
          const dz = z2 - z1;
          const len = Math.hypot(dx, dz);
          const ratio = (op.offsetRatio !== undefined) ? op.offsetRatio : 0.5;
          ox = x1 + (dx / (len || 1)) * (ratio * len);
          oz = z1 + (dz / (len || 1)) * (ratio * len);
          rotY = -Math.atan2(dz, dx);
        }
      }

      const entry = {
        id: op.id || `op_${idx}`,
        x: ox || 0,
        z: oz || 0,
        w: op.w || 0.90,
        h: op.h || 2.10,
        rotY: rotY,
        openingType: op.openingType || op.type,
        isGlass: !!op.isGlass,
        isMainEntrance: !!op.isMainEntrance,
        floorId: oFid
      };
      if (op.type === 'door' || op.type === 'дверь' || op.openingType === 'glass_door') allDoors.push(entry);
      else allWindows.push(entry);
    });

    (pState.objects || []).forEach((obj, idx) => {
      const type = (obj.type || obj['тип'] || '').toLowerCase();
      if (!type.includes('door') && !type.includes('window') && !type.includes('дверь') && !type.includes('окно')) return;
      const oFid = obj.floorId || obj.floor || 'floor_1';
      if (oFid !== floorId && floors.length > 1) return;
      const pos = obj.position || obj['позиция'] || { x: 0, z: 0 };
      const entry = {
        id: obj.id || `obj_op_${idx}`,
        x: pos.x,
        z: pos.z,
        w: obj.width || obj['ширина'] || 0.90,
        h: obj.height || obj['высота'] || 2.10,
        rotY: obj.rotation?.y || obj.rotY || 0,
        isMainEntrance: String(obj.id).includes('main') || String(obj.name).includes('вход'),
        floorId: oFid
      };
      if (type.includes('door') || type.includes('дверь')) allDoors.push(entry);
      else allWindows.push(entry);
    });

    // 4. Extract furniture for this floor
    const allFurniture = [];
    (pState.furnitureItems || []).forEach((f, idx) => {
      const fFid = f.floorId || (f.floor === 2 ? 'floor_2' : 'floor_1');
      if (fFid !== floorId && floors.length > 1) return;
      allFurniture.push({
        id: f.id || `furn_${idx}`,
        name: f.name || 'Мебель',
        meshType: f.meshType || '',
        category: f.category || '',
        x: f.posX || 0,
        z: f.posZ || 0,
        rotY: f.rotY || 0,
        w: f.w || 1.0,
        d: f.d || 0.8,
        floorId: fFid
      });
    });

    (pState.objects || []).forEach((obj, idx) => {
      const type = (obj.type || obj['тип'] || '').toLowerCase();
      if (!type.includes('furniture') && !type.includes('мебель') && !type.includes('sofa') && !type.includes('bed') && !type.includes('table')) return;
      if (allFurniture.some(f => f.id === obj.id)) return;
      const fFid = obj.floorId || obj.floor || 'floor_1';
      if (fFid !== floorId && floors.length > 1) return;
      const pos = obj.position || obj['позиция'] || { x: 0, z: 0 };
      allFurniture.push({
        id: obj.id || `obj_furn_${idx}`,
        name: obj.name || 'Мебель',
        meshType: obj.meshType || '',
        category: obj.category || '',
        x: pos.x,
        z: pos.z,
        rotY: obj.rotation?.y || obj.rotY || 0,
        w: obj.width || obj['ширина'] || 1.0,
        d: obj.length || obj['длина'] || obj.thickness || 0.8,
        floorId: fFid
      });
    });

    // 5. Extract stairs
    const allStairs = [];
    (pState.objects || []).forEach((obj, idx) => {
      const type = (obj.type || obj['тип'] || '').toLowerCase();
      if (type.includes('stair') || type.includes('лестниц')) {
        const pos = obj.position || obj['позиция'] || { x: 0, z: 0 };
        allStairs.push({
          id: obj.id || `stair_${idx}`,
          x: pos.x,
          z: pos.z,
          w: obj.width || obj['ширина'] || 1.1,
          d: obj.length || obj['длина'] || 3.2,
          rotY: obj.rotation?.y || obj.rotY || 0,
          floorId: obj.floorId || 'floor_1'
        });
      }
    });

    // 6. Compute Bounding Box
    let minX = 9999, maxX = -9999, minZ = 9999, maxZ = -9999;
    allWalls.forEach(w => {
      minX = Math.min(minX, w.x1, w.x2);
      maxX = Math.max(maxX, w.x1, w.x2);
      minZ = Math.min(minZ, w.z1, w.z2);
      maxZ = Math.max(maxZ, w.z1, w.z2);
    });
    allRooms.forEach(r => {
      if (r.points) {
        r.points.forEach(p => {
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minZ = Math.min(minZ, p.z);
          maxZ = Math.max(maxZ, p.z);
        });
      }
    });

    if (minX > maxX) {
      minX = -5; maxX = 5; minZ = -4; maxZ = 4;
    }

    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;
    const bSpanX = Math.max(4.0, maxX - minX);
    const bSpanZ = Math.max(3.0, maxZ - minZ);

    const targetWidth = 620;
    const targetHeight = 400;
    const scale = Math.max(20, Math.min(targetWidth / (bSpanX + 3.0), targetHeight / (bSpanZ + 3.0), 55));

    const svgCenterX = 450;
    const svgCenterY = 320;

    function toSvg(x, z) {
      return {
        x: Math.round(svgCenterX + (x - midX) * scale),
        y: Math.round(svgCenterY + (z - midZ) * scale)
      };
    }

    let markup = '';

    // Floor Selector Pills
    if (floors.length > 1) {
      markup += `<g class="cad-floor-pills" style="cursor:pointer;">`;
      floors.forEach((fl, idx) => {
        const pillX = 40 + idx * 115;
        const isActive = (fl.id === floorId);
        markup += `
          <rect x="${pillX}" y="35" width="105" height="28" rx="14"
                fill="${isActive ? 'var(--accent)' : 'var(--bg-subtle)'}"
                stroke="${isActive ? 'var(--accent)' : 'var(--border)'}" stroke-width="1.2"
                onclick="window.switchCadFloor && window.switchCadFloor('${fl.id}')"/>
          <text x="${pillX + 52}" y="53" font-family="var(--font-sans)" font-size="11" font-weight="${isActive ? '700' : '500'}"
                fill="${isActive ? '#ffffff' : 'var(--text)'}" text-anchor="middle"
                onclick="window.switchCadFloor && window.switchCadFloor('${fl.id}')">
            ${fl.name || `${fl.index}-й этаж`}
          </text>
        `;
      });
      markup += `</g>`;
    }

    // Dynamic Coordination Axes (1, 2, 3, 4 and А, Б, В)
    const bMinSvg = toSvg(minX, minZ);
    const bMaxSvg = toSvg(maxX, maxZ);
    const axisLeft = bMinSvg.x - 45;
    const axisTop = bMinSvg.y - 45;
    const axisRight = bMaxSvg.x + 45;
    const axisBottom = bMaxSvg.y + 45;

    // Vertical Axes (1 to 4)
    const xSteps = [minX, minX + bSpanX * 0.35, minX + bSpanX * 0.7, maxX];
    xSteps.forEach((xPos, idx) => {
      const sp = toSvg(xPos, 0);
      markup += `
        <line x1="${sp.x}" y1="${axisTop - 15}" x2="${sp.x}" y2="${axisBottom + 15}"
              stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4" opacity="0.65"/>
        <circle cx="${sp.x}" cy="${axisTop - 25}" r="12" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
        <text x="${sp.x}" y="${axisTop - 21}" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">${idx + 1}</text>
      `;
    });

    // Horizontal Axes (А, Б, В)
    const zSteps = [minZ, minZ + bSpanZ * 0.5, maxZ];
    const zLabels = ['В', 'Б', 'А'];
    zSteps.forEach((zPos, idx) => {
      const sp = toSvg(0, zPos);
      markup += `
        <line x1="${axisLeft - 15}" y1="${sp.y}" x2="${axisRight + 15}" y2="${sp.y}"
              stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4" opacity="0.65"/>
        <circle cx="${axisLeft - 25}" cy="${sp.y}" r="12" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
        <text x="${axisLeft - 25}" y="${sp.y + 4}" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">${zLabels[idx] || 'А'}</text>
      `;
    });

    // Dimension Chains (Overall dimensions in mm)
    const spanXMm = Math.round(bSpanX * 1000);
    const spanZMm = Math.round(bSpanZ * 1000);
    const dimTopY = axisTop - 50;
    const dimLeftX = axisLeft - 50;

    markup += `
      <!-- Overall Dimensions -->
      <g stroke="var(--text-muted)" stroke-width="0.8">
        <line x1="${bMinSvg.x}" y1="${dimTopY}" x2="${bMaxSvg.x}" y2="${dimTopY}"/>
        <line x1="${bMinSvg.x}" y1="${dimTopY - 6}" x2="${bMinSvg.x}" y2="${bMinSvg.y}"/>
        <line x1="${bMaxSvg.x}" y1="${dimTopY - 6}" x2="${bMaxSvg.x}" y2="${bMinSvg.y}"/>
        <line x1="${bMinSvg.x - 3}" y1="${dimTopY + 3}" x2="${bMinSvg.x + 3}" y2="${dimTopY - 3}" stroke-width="1.4"/>
        <line x1="${bMaxSvg.x - 3}" y1="${dimTopY + 3}" x2="${bMaxSvg.x + 3}" y2="${dimTopY - 3}" stroke-width="1.4"/>
      </g>
      <rect x="${(bMinSvg.x + bMaxSvg.x)/2 - 35}" y="${dimTopY - 14}" width="70" height="14" fill="var(--bg-surface)"/>
      <text x="${(bMinSvg.x + bMaxSvg.x)/2}" y="${dimTopY - 3}" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--text)" text-anchor="middle">${spanXMm} мм</text>

      <g stroke="var(--text-muted)" stroke-width="0.8">
        <line x1="${dimLeftX}" y1="${bMinSvg.y}" x2="${dimLeftX}" y2="${bMaxSvg.y}"/>
        <line x1="${dimLeftX - 6}" y1="${bMinSvg.y}" x2="${dimLeftX}" y2="${bMinSvg.y}"/>
        <line x1="${dimLeftX - 6}" y1="${bMaxSvg.y}" x2="${dimLeftX}" y2="${bMaxSvg.y}"/>
        <line x1="${dimLeftX - 3}" y1="${bMinSvg.y + 3}" x2="${dimLeftX + 3}" y2="${bMinSvg.y - 3}" stroke-width="1.4"/>
        <line x1="${dimLeftX - 3}" y1="${bMaxSvg.y + 3}" x2="${dimLeftX + 3}" y2="${bMaxSvg.y - 3}" stroke-width="1.4"/>
      </g>
      <rect x="${dimLeftX - 16}" y="${(bMinSvg.y + bMaxSvg.y)/2 - 35}" width="14" height="70" fill="var(--bg-surface)"/>
      <text x="${dimLeftX - 4}" y="${(bMinSvg.y + bMaxSvg.y)/2}" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--text)" text-anchor="middle" transform="rotate(-90 ${dimLeftX - 4} ${(bMinSvg.y + bMaxSvg.y)/2})">${spanZMm} мм</text>
    `;

    // Rooms (Polygon fill & Centered Room Badges)
    allRooms.forEach(r => {
      let cx = svgCenterX, cy = svgCenterY;
      if (r.points && r.points.length >= 3) {
        const polyPts = r.points.map(p => {
          const sp = toSvg(p.x, p.z);
          return `${sp.x},${sp.y}`;
        }).join(' ');
        markup += `<polygon points="${polyPts}" fill="rgba(197, 160, 89, 0.08)" stroke="var(--accent)" stroke-width="1" stroke-dasharray="4,2"/>`;

        let sumX = 0, sumY = 0;
        r.points.forEach(p => {
          const sp = toSvg(p.x, p.z);
          sumX += sp.x; sumY += sp.y;
        });
        cx = sumX / r.points.length;
        cy = sumY / r.points.length;
      } else if (r.bounds) {
        const sp1 = toSvg(r.bounds.minX, r.bounds.minZ);
        const sp2 = toSvg(r.bounds.maxX, r.bounds.maxZ);
        cx = (sp1.x + sp2.x) / 2;
        cy = (sp1.y + sp2.y) / 2;
      }

      markup += `
        <g class="cad-room-badge">
          <rect x="${cx - 50}" y="${cy - 20}" width="100" height="38" rx="4"
                fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
          <text x="${cx}" y="${cy - 5}" font-family="var(--font-sans)" font-size="10" font-weight="600" fill="var(--text)" text-anchor="middle">${r.name}</text>
          <text x="${cx}" y="${cy + 11}" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--accent)" text-anchor="middle">${(r.area || 0).toFixed(1)} м²</text>
        </g>
      `;
    });

    // Stairs
    allStairs.forEach(st => {
      const sp = toSvg(st.x, st.z);
      const sW = st.w * scale;
      const sD = st.d * scale;
      const steps = 14;
      markup += `
        <g class="cad-stair-group" transform="rotate(${st.rotY * 180 / Math.PI} ${sp.x} ${sp.y})">
          <rect x="${sp.x - sW/2}" y="${sp.y - sD/2}" width="${sW}" height="${sD}"
                fill="rgba(120, 120, 120, 0.08)" stroke="var(--border-strong)" stroke-width="1.5"/>
      `;
      for (let s = 1; s < steps; s++) {
        const stepY = sp.y - sD/2 + (s * sD / steps);
        markup += `<line x1="${sp.x - sW/2}" y1="${stepY}" x2="${sp.x + sW/2}" y2="${stepY}" stroke="var(--border-strong)" stroke-width="0.8"/>`;
      }
      markup += `
          <line x1="${sp.x}" y1="${sp.y + sD/2 - 8}" x2="${sp.x}" y2="${sp.y - sD/2 + 12}" stroke="var(--accent)" stroke-width="1.6"/>
          <circle cx="${sp.x}" cy="${sp.y + sD/2 - 8}" r="3" fill="var(--accent)"/>
          <path d="M ${sp.x - 4} ${sp.y - sD/2 + 16} L ${sp.x} ${sp.y - sD/2 + 10} L ${sp.x + 4} ${sp.y - sD/2 + 16}" fill="none" stroke="var(--accent)" stroke-width="1.6"/>
          <text x="${sp.x}" y="${sp.y + sD/2 + 14}" font-family="var(--font-mono)" font-size="8" fill="var(--accent)" text-anchor="middle">↑ ЛЕСТНИЦА</text>
        </g>
      `;
    });

    // Furniture 2D Contours
    allFurniture.forEach(f => {
      const sp = toSvg(f.x, f.z);
      const fW = f.w * scale;
      const fD = f.d * scale;
      const rotDeg = (f.rotY * 180) / Math.PI;

      markup += `<g class="cad-furniture-symbol" transform="rotate(${rotDeg} ${sp.x} ${sp.y})">`;
      if (f.meshType.includes('bed') || f.category === 'bedroom') {
        markup += `
          <rect x="${sp.x - fW/2}" y="${sp.y - fD/2}" width="${fW}" height="${fD}" rx="3"
                fill="rgba(217, 200, 180, 0.2)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <rect x="${sp.x - fW/2 + 3}" y="${sp.y - fD/2 + 3}" width="${fW/2 - 5}" height="${fD * 0.25}" rx="2" fill="var(--bg-surface)" stroke="var(--border)" stroke-width="0.8"/>
          <rect x="${sp.x + 2}" y="${sp.y - fD/2 + 3}" width="${fW/2 - 5}" height="${fD * 0.25}" rx="2" fill="var(--bg-surface)" stroke="var(--border)" stroke-width="0.8"/>
        `;
      } else if (f.meshType.includes('sofa') || f.category === 'living') {
        markup += `
          <rect x="${sp.x - fW/2}" y="${sp.y - fD/2}" width="${fW}" height="${fD}" rx="3"
                fill="rgba(217, 200, 180, 0.2)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <line x1="${sp.x - fW/2}" y1="${sp.y - fD/2 + 6}" x2="${sp.x + fW/2}" y2="${sp.y - fD/2 + 6}" stroke="var(--border)" stroke-width="0.8"/>
          <line x1="${sp.x - fW/2 + 6}" y1="${sp.y - fD/2}" x2="${sp.x - fW/2 + 6}" y2="${sp.y + fD/2}" stroke="var(--border)" stroke-width="0.8"/>
          <line x1="${sp.x + fW/2 - 6}" y1="${sp.y - fD/2}" x2="${sp.x + fW/2 - 6}" y2="${sp.y + fD/2}" stroke="var(--border)" stroke-width="0.8"/>
        `;
      } else if (f.meshType.includes('table') || f.category === 'dining') {
        markup += `
          <rect x="${sp.x - fW/2}" y="${sp.y - fD/2}" width="${fW}" height="${fD}" rx="2"
                fill="rgba(190, 170, 140, 0.25)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <circle cx="${sp.x - fW/2 - 5}" cy="${sp.y}" r="4" fill="var(--bg-subtle)" stroke="var(--border)" stroke-width="0.8"/>
          <circle cx="${sp.x + fW/2 + 5}" cy="${sp.y}" r="4" fill="var(--bg-subtle)" stroke="var(--border)" stroke-width="0.8"/>
        `;
      } else {
        markup += `
          <rect x="${sp.x - fW/2}" y="${sp.y - fD/2}" width="${fW}" height="${fD}" rx="2"
                fill="rgba(160, 160, 160, 0.15)" stroke="var(--border-strong)" stroke-width="1"/>
        `;
      }
      markup += `</g>`;
    });

    // Walls with Real Thickness (Double-line Masonry)
    allWalls.forEach(w => {
      const sp1 = toSvg(w.x1, w.z1);
      const sp2 = toSvg(w.x2, w.z2);
      const thickPx = Math.max(6, Math.round(w.thickness * scale));

      markup += `
        <line x1="${sp1.x}" y1="${sp1.y}" x2="${sp2.x}" y2="${sp2.y}"
              stroke="var(--border-strong)" stroke-width="${thickPx}" stroke-linecap="square"/>
        <line x1="${sp1.x}" y1="${sp1.y}" x2="${sp2.x}" y2="${sp2.y}"
              stroke="var(--bg-subtle)" stroke-width="${Math.max(1, thickPx - 2.5)}" stroke-linecap="square"/>
      `;
    });

    // Windows & Vitrages
    allWindows.forEach((win, idx) => {
      const sp = toSvg(win.x, win.z);
      const wPx = win.w * scale;
      const rotDeg = (win.rotY * 180) / Math.PI;
      const wMm = Math.round(win.w * 1000);
      const isVitrage = (win.openingType === 'vitrage' || win.openingType === 'glass_wall');
      const tag = isVitrage ? `ВИТРАЖ ${wMm} мм` : `ОК-${idx+1} (${wMm} мм)`;

      markup += `
        <g class="cad-window-symbol" transform="rotate(${rotDeg} ${sp.x} ${sp.y})">
          <rect x="${sp.x - wPx/2}" y="${sp.y - 4}" width="${wPx}" height="8" fill="var(--bg-surface)" stroke="none"/>
          <line x1="${sp.x - wPx/2}" y1="${sp.y - 3}" x2="${sp.x + wPx/2}" y2="${sp.y - 3}" stroke="var(--border-strong)" stroke-width="1"/>
          <line x1="${sp.x - wPx/2}" y1="${sp.y}" x2="${sp.x + wPx/2}" y2="${sp.y}" stroke="var(--accent)" stroke-width="1.8"/>
          <line x1="${sp.x - wPx/2}" y1="${sp.y + 3}" x2="${sp.x + wPx/2}" y2="${sp.y + 3}" stroke="var(--border-strong)" stroke-width="1"/>
      `;

      // Profile grid tick marks for vitrages
      if (isVitrage && wPx > 40) {
        const cols = Math.max(2, Math.round(win.w / 1.5));
        const stepPx = wPx / cols;
        for (let c = 1; c < cols; c++) {
          const cx = sp.x - wPx/2 + c * stepPx;
          markup += `<line x1="${cx}" y1="${sp.y - 4}" x2="${cx}" y2="${sp.y + 4}" stroke="var(--border-strong)" stroke-width="1"/>`;
        }
      }

      markup += `
          <text x="${sp.x}" y="${sp.y - 8}" font-family="var(--font-mono)" font-size="8" font-weight="600" fill="var(--text-muted)" text-anchor="middle">${tag}</text>
        </g>
      `;
    });

    // Doors (Wall opening + Leaf + 90° Swing Arc)
    allDoors.forEach((door, idx) => {
      const sp = toSvg(door.x, door.z);
      const rPx = door.w * scale;
      const rotDeg = (door.rotY * 180) / Math.PI;
      const isMain = door.isMainEntrance;
      const dMm = Math.round(door.w * 1000);
      const isGlassDoor = (door.openingType === 'glass_door');
      const tag = isMain ? `⭐ ВХОД Д-${idx+1} (${dMm} мм)` : (isGlassDoor ? `Д-СТЕКЛО (${dMm} мм)` : `Д-${idx+1} (${dMm} мм)`);

      markup += `
        <g class="cad-door-symbol" transform="rotate(${rotDeg} ${sp.x} ${sp.y})">
          <rect x="${sp.x - 3}" y="${sp.y - 4}" width="${rPx + 6}" height="8" fill="var(--bg-surface)" stroke="none"/>
          <line x1="${sp.x}" y1="${sp.y}" x2="${sp.x}" y2="${sp.y - rPx}" stroke="${isMain ? 'var(--accent)' : 'var(--text)'}" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M ${sp.x} ${sp.y - rPx} A ${rPx} ${rPx} 0 0 1 ${sp.x + rPx} ${sp.y}" fill="none" stroke="${isMain ? 'var(--accent)' : 'var(--text-muted)'}" stroke-width="1.2" stroke-dasharray="3,3"/>
          <line x1="${sp.x}" y1="${sp.y}" x2="${sp.x + rPx}" y2="${sp.y}" stroke="var(--border-strong)" stroke-width="1"/>
          <text x="${sp.x + rPx/2}" y="${sp.y + 12}" font-family="var(--font-mono)" font-size="8" font-weight="700" fill="${isMain ? 'var(--accent)' : 'var(--text)'}" text-anchor="middle">
            ${tag}
          </text>
        </g>
      `;
    });

    return markup;
  }

  window.NexoraBlueprintGenerator = {
    generateBlueprintSvg
  };

})(window);
