/**
 * js/camera/room_focus.js
 * Stage B: Room focus on click in "Rooms" sidebar.
 * - Smooth camera flight with TWEEN (0.8s) framing the room.
 * - Rest of the house is hidden: only the room's floor, walls (distance <= 0.3m),
 *   openings, and furniture (center inside room) remain visible.
 * - "Show whole house" button, Esc key, and "All rooms" click restore full visibility and camera.
 */

(function (global) {
  'use strict';

  let originalCameraState = null;
  let focusedRoomId = null;

  // WeakSet / Map to track visibility
  const hiddenMeshes = new Set();

  function isPointInsidePolygon(pt, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, zi = poly[i].z;
      const xj = poly[j].x, zj = poly[j].z;
      const intersect = ((zi > pt.z) !== (zj > pt.z)) &&
        (pt.x < (xj - xi) * (pt.z - zi) / (zj - zi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function distToSegmentSquared(p, v, w) {
    const l2 = (v.x - w.x) * (v.x - w.x) + (v.z - w.z) * (v.z - w.z);
    if (l2 === 0) return (p.x - v.x) * (p.x - v.x) + (p.z - v.z) * (p.z - v.z);
    let t = ((p.x - v.x) * (w.x - v.x) + (p.z - v.z) * (w.z - v.z)) / l2;
    t = Math.max(0, Math.min(1, t));
    const projX = v.x + t * (w.x - v.x);
    const projZ = v.z + t * (w.z - v.z);
    return (p.x - projX) * (p.x - projX) + (p.z - projZ) * (p.z - projZ);
  }

  function isWallOnRoomBoundary(wall, poly, tolerance) {
    if (!wall || !poly || poly.length < 2) return false;
    const tol2 = (tolerance || 0.3) * (tolerance || 0.3);

    let start = null, end = null;
    if (wall.start && wall.end) {
      start = wall.start;
      end = wall.end;
    } else if (wall.position) {
      start = { x: wall.position.x, z: wall.position.z };
      end = start;
    } else {
      return false;
    }

    const mid = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 };

    // Check if mid point is within tolerance of any polygon edge
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const d2 = distToSegmentSquared(mid, poly[i], poly[j]);
      if (d2 <= tol2) return true;
    }
    return false;
  }

  function getRoomPolygon(room) {
    if (!room) return null;
    if (room.points && room.points.length >= 3) {
      return room.points.map(p => ({ x: p.x, z: p.z }));
    }
    if (room.bounds) {
      const b = room.bounds;
      return [
        { x: b.minX, z: b.minZ },
        { x: b.maxX, z: b.minZ },
        { x: b.maxX, z: b.maxZ },
        { x: b.minX, z: b.maxZ }
      ];
    }
    if (room.w && room.d) {
      const wM = (room.w > 100) ? room.w / 1000 : room.w;
      const dM = (room.d > 100) ? room.d / 1000 : room.d;
      const cx = room.x || 0;
      const cz = room.z || room.y || 0;
      return [
        { x: cx - wM / 2, z: cz - dM / 2 },
        { x: cx + wM / 2, z: cz - dM / 2 },
        { x: cx + wM / 2, z: cz + dM / 2 },
        { x: cx - wM / 2, z: cz + dM / 2 }
      ];
    }
    return null;
  }

  function showWholeHouse() {
    focusedRoomId = null;

    // Restore all hidden meshes
    hiddenMeshes.forEach(mesh => {
      if (mesh) mesh.visible = true;
    });
    hiddenMeshes.clear();

    // Reset floor emissive
    if (global.floorMeshes) {
      Object.keys(global.floorMeshes).forEach(id => {
        const fm = global.floorMeshes[id];
        if (fm && fm.material && fm.material.emissive) {
          fm.material.emissive.set(0x000000);
          fm.material.emissiveIntensity = 0.0;
        }
      });
    }

    // Hide the "Show whole house" button
    const btn = document.getElementById('btn-show-whole-house');
    if (btn) btn.style.display = 'none';

    // Update active class in rooms list
    document.querySelectorAll('.room-select-btn').forEach(b => {
      const isAll = b.getAttribute('onclick') && b.getAttribute('onclick').includes("'all'");
      b.classList.toggle('active', !!isAll);
    });

    // Animate camera back
    if (originalCameraState && global.flyCameraTo) {
      global.flyCameraTo(originalCameraState.cam, originalCameraState.look, 800);
    } else if (global.ROOM_TARGETS && global.ROOM_TARGETS.all && global.flyCameraTo) {
      global.flyCameraTo(global.ROOM_TARGETS.all.cam, global.ROOM_TARGETS.all.look, 800);
    }

    if (typeof global.showToast === 'function') {
      global.showToast('Показан весь дом');
    }
  }

  function focusRoom(roomId) {
    if (!roomId || roomId === 'all') {
      showWholeHouse();
      return;
    }

    const store = global.store;
    if (!store) return;
    const st = store.getState();
    const rooms = st.rooms || [];
    const room = rooms.find(r => r.id === roomId);
    if (!room) {
      console.warn('Room not found for focus:', roomId);
      return;
    }

    // Save initial camera state if not already saved
    if (!focusedRoomId && global.camera && global.controls) {
      originalCameraState = {
        cam: global.camera.position.clone(),
        look: global.controls.target ? global.controls.target.clone() : new THREE.Vector3(0, 0, 0)
      };
    }

    focusedRoomId = roomId;

    const poly = getRoomPolygon(room);
    if (!poly) {
      console.warn('Cannot build polygon for room:', roomId);
      return;
    }

    // Calculate room center and bounding radius
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    poly.forEach(p => {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    });
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const roomW = maxX - minX;
    const roomD = maxZ - minZ;
    const roomFloor = room.floor || 1;
    const floorH = 3.0;
    const cy = (roomFloor - 1) * floorH;

    // First restore previously hidden meshes so we evaluate from full scene
    hiddenMeshes.forEach(mesh => { if (mesh) mesh.visible = true; });
    hiddenMeshes.clear();

    const wallsGroup = global.wallsGroup;
    const doorsGroup = global.doorsGroup;
    const furnitureGroup = global.furnitureGroup;
    const roofGroup = global.roofGroup;

    // 1. Hide roof completely during room focus
    if (roofGroup) {
      roofGroup.traverse(m => {
        if (m.isMesh) { m.visible = false; hiddenMeshes.add(m); }
      });
    }

    // 2. Filter wallsGroup (walls, floors, ceilings)
    if (wallsGroup) {
      wallsGroup.children.forEach(mesh => {
        if (!mesh) return;
        const u = mesh.userData || {};

        // Is this the floor mesh for this room?
        if (u.isFloor && (u.roomId === roomId || u.objectId === roomId)) {
          mesh.visible = true;
          return;
        }

        // Floor mesh for a different room: hide
        if (u.isFloor) {
          mesh.visible = false;
          hiddenMeshes.add(mesh);
          return;
        }

        // Slab / ceiling: hide to see inside
        if (u.isCeiling || (u.objType && u.objType.includes('slab')) || (u.objType && u.objType.includes('ceiling'))) {
          mesh.visible = false;
          hiddenMeshes.add(mesh);
          return;
        }

        // Wall: check boundary alignment
        if (u.isWall || (u.objType && u.objType.includes('wall'))) {
          // If mesh has wallId or objectId, check wall data in state
          const wallId = u.wallId || u.objectId;
          const wallData = (st.walls || []).find(w => w.id === wallId) ||
            (st.objects || []).find(o => o.id === wallId) || u.objData;

          if (wallData && isWallOnRoomBoundary(wallData, poly, 0.35)) {
            mesh.visible = true;
          } else if (mesh.position && isPointInsidePolygon({ x: mesh.position.x, z: mesh.position.z }, poly)) {
            mesh.visible = true;
          } else {
            mesh.visible = false;
            hiddenMeshes.add(mesh);
          }
          return;
        }

        // Other elements: check center point
        if (mesh.position && !isPointInsidePolygon({ x: mesh.position.x, z: mesh.position.z }, poly)) {
          mesh.visible = false;
          hiddenMeshes.add(mesh);
        }
      });
    }

    // 3. Filter furnitureGroup
    if (furnitureGroup) {
      furnitureGroup.children.forEach(mesh => {
        if (!mesh) return;
        const pos = mesh.position;
        // Check if center is inside room polygon (or bounding box with small margin)
        const inside = isPointInsidePolygon({ x: pos.x, z: pos.z }, poly) ||
          (pos.x >= minX - 0.2 && pos.x <= maxX + 0.2 && pos.z >= minZ - 0.2 && pos.z <= maxZ + 0.2);
        if (inside) {
          mesh.visible = true;
        } else {
          mesh.visible = false;
          hiddenMeshes.add(mesh);
        }
      });
    }

    // 4. Filter doorsGroup
    if (doorsGroup) {
      doorsGroup.children.forEach(mesh => {
        if (!mesh) return;
        const pos = mesh.position;
        const onBound = isWallOnRoomBoundary({ position: pos }, poly, 0.5);
        if (onBound) {
          mesh.visible = true;
        } else {
          mesh.visible = false;
          hiddenMeshes.add(mesh);
        }
      });
    }

    // 5. Highlight room floor
    if (global.floorMeshes) {
      Object.keys(global.floorMeshes).forEach(id => {
        const fm = global.floorMeshes[id];
        if (fm && fm.material && fm.material.emissive) {
          fm.material.emissive.set(id === roomId ? 0x223344 : 0x000000);
          fm.material.emissiveIntensity = id === roomId ? 0.2 : 0.0;
        }
      });
    }

    // 6. Camera smooth framing (TWEEN 0.8s)
    const span = Math.max(roomW, roomD, 3.5);
    const camDist = span * 1.5;
    const targetCam = new THREE.Vector3(cx + camDist * 0.5, cy + span * 1.1 + 1.5, cz + camDist * 0.8);
    const targetLook = new THREE.Vector3(cx, cy + 0.9, cz);

    if (typeof global.flyCameraTo === 'function') {
      global.flyCameraTo(targetCam, targetLook, 800);
    }

    // 7. Show "Show whole house" button
    let btn = document.getElementById('btn-show-whole-house');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btn-show-whole-house';
      btn.className = 'mode-pill-btn';
      btn.style.position = 'absolute';
      btn.style.top = '12px';
      btn.style.left = '50%';
      btn.style.transform = 'translateX(-50%)';
      btn.style.zIndex = '50';
      btn.style.background = 'var(--surface-1, #1e2024)';
      btn.style.border = '1px solid var(--gold, #c8a876)';
      btn.style.color = 'var(--text-main, #ffffff)';
      btn.style.padding = '8px 16px';
      btn.style.borderRadius = '20px';
      btn.style.fontSize = '12px';
      btn.style.fontWeight = '600';
      btn.style.cursor = 'pointer';
      btn.style.boxShadow = '0 4px 16px rgba(0,0,0,0.5)';
      btn.innerHTML = '🏠 Показать весь дом (Esc)';
      btn.onclick = showWholeHouse;
      const viewport = document.getElementById('3d-viewport');
      if (viewport) viewport.appendChild(btn);
    }
    btn.style.display = 'block';

    if (typeof global.showToast === 'function') {
      global.showToast(`Комната: ${room.name} (${room.area} м²)`);
    }
  }

  // Keyboard Esc listener
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && focusedRoomId) {
      showWholeHouse();
    }
  });

  // Expose API
  global.NexoraRoomFocus = {
    focusRoom,
    showWholeHouse,
    getFocusedRoomId: () => focusedRoomId,
    getHiddenCount: () => hiddenMeshes.size
  };

  // Wire select3DRoom to use NexoraRoomFocus
  const origSelect3DRoom = global.select3DRoom;
  global.select3DRoom = function (roomId, btn) {
    if (origSelect3DRoom) origSelect3DRoom(roomId, btn);
    if (roomId === 'all') {
      showWholeHouse();
    } else {
      focusRoom(roomId);
    }
  };

})(typeof window !== 'undefined' ? window : this);
