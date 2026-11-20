/**
 * NEXORA HOME — Floor Plan Builder & Underlay Engine
 * Provides tools for:
 * 1. Underlay calibration (2-point distance, 2-point angle align, opacity, IndexedDB)
 * 2. Multi-floor manager (1-6 floors, elevation, height, visibility modes)
 * 3. Wall drawing with Shift ortho and 50 mm snapping
 * 4. Room polygon creation with Gauss area calculation
 * 5. Door/window placement on walls by click with snapping and inspector
 * 6. Furniture drag-drop into custom project scenes
 * 7. Dynamic 3D and 2D synchronization with Store and Estimate
 */
(function(global) {
  'use strict';

  // 1 meter in 3D = 50 SVG pixels in CAD (default scale)
  let SVG_PPM = 50.0; 
  let SVG_ORIGIN_X = 435.0;
  let SVG_ORIGIN_Y = 355.0;

  function updateAutoFit() {
    const state = global.NexoraStore ? global.NexoraStore.getState() : null;
    if (!state) return;
    const isDefaultVilla = state.projectMeta && state.projectMeta.totalArea === 108.0 && state.rooms && state.rooms.some(r => r.id === 'rm_great_room');
    if (isDefaultVilla) {
      SVG_PPM = 50.0;
      SVG_ORIGIN_X = 435.0;
      SVG_ORIGIN_Y = 355.0;
      return;
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let hasGeom = false;
    const check = (x, z) => {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      hasGeom = true;
    };
    (state.walls || []).forEach(w => {
      if (w.start) check(w.start.x, w.start.z);
      if (w.end) check(w.end.x, w.end.z);
    });
    (state.rooms || []).forEach(r => {
      (r.points || []).forEach(p => check(p.x, p.z));
    });
    if (!hasGeom) {
      SVG_PPM = 50.0;
      SVG_ORIGIN_X = 435.0;
      SVG_ORIGIN_Y = 355.0;
      return;
    }
    const wM = Math.max(maxX - minX, 2.0);
    const dM = Math.max(maxZ - minZ, 2.0);
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;
    // CAD safe printable area (fits within sheet 1150x720, avoiding stamp 745..1110)
    const availW = 680.0;
    const availH = 560.0;
    const scale = Math.min(availW / wM, availH / dM, 50.0);
    SVG_PPM = Math.max(scale, 10.0);
    SVG_ORIGIN_X = 400.0 - midX * SVG_PPM;
    SVG_ORIGIN_Y = 340.0 - midZ * SVG_PPM;
  }

  function toSvgCoords(mX, mZ) {
    return {
      x: SVG_ORIGIN_X + mX * SVG_PPM,
      y: SVG_ORIGIN_Y + mZ * SVG_PPM
    };
  }

  function toMetersCoords(svgX, svgY) {
    return {
      x: (svgX - SVG_ORIGIN_X) / SVG_PPM,
      z: (svgY - SVG_ORIGIN_Y) / SVG_PPM
    };
  }

  // Gauss Polygon Area formula: S = 0.5 * |sum(x_i * z_{i+1} - x_{i+1} * z_i)|
  function calculateGaussArea(points) {
    if (!points || points.length < 3) return 0;
    let sum = 0;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      sum += (p1.x * p2.z) - (p2.x * p1.z);
    }
    return Math.abs(sum) * 0.5;
  }

  class NexoraBuilder {
    constructor() {
      this.activeTool = 'select'; // 'select' | 'wall' | 'room' | 'door' | 'window' | 'stairs'
      this.activeFloorId = 'floor_1';
      this.selectedOpeningId = null;
      this.selectedWallId = null;
      this.selectedRoomId = null;
      this.floorViewMode = 'all'; // 'all' | 'active' | 'ghost'
      this.wallThickness = 0.20; // 200 mm
      this.wallHeight = 3.0; // 3000 mm

      // Drawing state
      this.drawingPoints = [];
      this.tempWallStart = null;
      this.isShiftPressed = false;
      this.snapGrid = 0.05; // 50 mm in meters = 2.5 SVG px

      // Underlay state
      this.underlay = {
        enabled: false,
        visible: true,
        opacity: 0.5,
        imageSrc: null,
        widthPx: 0,
        heightPx: 0,
        x: 160,
        y: 110,
        scaleX: 1.0,
        scaleY: 1.0,
        rotationDeg: 0,
        calibrating: false,
        calibrationStep: 0,
        calibrationPoints: [],
        aligning: false,
        alignPoints: []
      };

      this.listeners = [];
      this.initListeners();
    }

    initListeners() {
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Shift') this.isShiftPressed = true;
        if (e.key === 'Escape') this.cancelCurrentDrawing();
      });
      window.addEventListener('keyup', (e) => {
        if (e.key === 'Shift') this.isShiftPressed = false;
      });
    }

    // Snap mCoords to nearest wall endpoint within snapRadius (default 0.25 m)
    snapToWallEnds(mCoords, snapRadius = 0.25) {
      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state || !state.walls || state.walls.length === 0) return mCoords;
      let best = null;
      let bestDist = snapRadius;
      for (const w of state.walls) {
        if (!w.start || !w.end) continue;
        for (const pt of [w.start, w.end]) {
          const d = Math.sqrt((mCoords.x - pt.x) ** 2 + (mCoords.z - pt.z) ** 2);
          if (d < bestDist) {
            bestDist = d;
            best = pt;
          }
        }
      }
      return best ? { x: best.x, z: best.z } : mCoords;
    }

    onChange(fn) {
      this.listeners.push(fn);
    }

    notify() {
      this.listeners.forEach(fn => fn());
    }

    // --- TOOL SELECTION ---
    setTool(tool) {
      this.activeTool = tool;
      this.cancelCurrentDrawing();
      this.notify();
    }

    cancelCurrentDrawing() {
      if (this.activeTool === 'room' && this.drawingPoints.length > 0) {
        if (window.showToast) {
          window.showToast('Контур не замкнут: построение комнаты отменено (требуется замкнуть на начальной точке)');
        }
      }
      this.drawingPoints = [];
      this.tempWallStart = null;
      this.underlay.calibrating = false;
      this.underlay.calibrationPoints = [];
      this.underlay.aligning = false;
      this.underlay.alignPoints = [];
      this.notify();
    }

    // --- MULTI-FLOOR MANAGEMENT ---
    getFloors() {
      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state) return [];
      if (!state.floors || !state.floors.length) {
        state.floors = [
          { id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0.0, height: 3.0, visible: true, active: true }
        ];
      }
      return state.floors;
    }

    getActiveFloor() {
      const floors = this.getFloors();
      return floors.find(f => f.id === this.activeFloorId) || floors[0];
    }

    setActiveFloor(floorId) {
      const floors = this.getFloors();
      floors.forEach(f => {
        f.active = (f.id === floorId);
      });
      this.activeFloorId = floorId;
      if (global.NexoraStore) {
        global.NexoraStore.saveState();
      }
      this.notify();
      if (window.sync3DFloorVisibility) {
        window.sync3DFloorVisibility();
      }
    }

    setFloorViewMode(mode) {
      this.floorViewMode = mode;
      this.notify();
      if (window.sync3DFloorVisibility) {
        window.sync3DFloorVisibility();
      }
    }

    addFloor() {
      const floors = this.getFloors();
      if (floors.length >= 6) {
        if (window.showToast) window.showToast('Максимум 6 этажей в проекте');
        return null;
      }
      const prev = floors[floors.length - 1];
      const newIdx = floors.length + 1;
      const newElevation = prev ? prev.elevation + prev.height : 0.0;
      const newFloor = {
        id: `floor_${newIdx}`,
        index: newIdx,
        name: `${newIdx}-й этаж`,
        elevation: Math.round(newElevation * 100) / 100,
        height: 3.0,
        visible: true,
        active: true
      };
      floors.push(newFloor);
      this.setActiveFloor(newFloor.id);
      if (global.NexoraStore) {
        const state = global.NexoraStore.getState();
        state.projectMeta.floorsCount = floors.length;
        global.NexoraStore.saveState();
      }
      if (window.showToast) window.showToast(`Добавлен ${newFloor.name} (отм. +${newFloor.elevation.toFixed(3)}&nbsp;м)`);
      this.notify();
      return newFloor;
    }

    deleteFloor(floorId) {
      const floors = this.getFloors();
      if (floors.length <= 1) {
        if (window.showToast) window.showToast('Нельзя удалить единственный этаж');
        return false;
      }
      const idx = floors.findIndex(f => f.id === floorId);
      if (idx !== -1) {
        floors.splice(idx, 1);
        // reindex
        floors.forEach((f, i) => {
          f.index = i + 1;
          f.elevation = i === 0 ? 0.0 : floors[i - 1].elevation + floors[i - 1].height;
        });
        this.setActiveFloor(floors[0].id);
        if (global.NexoraStore) {
          const state = global.NexoraStore.getState();
          state.projectMeta.floorsCount = floors.length;
          global.NexoraStore.saveState();
        }
        if (window.showToast) window.showToast('Этаж удалён');
        this.notify();
        return true;
      }
      return false;
    }

    duplicateFloor(floorId, includeFurniture = false) {
      const floors = this.getFloors();
      if (floors.length >= 6) {
        if (window.showToast) window.showToast('Максимум 6 этажей');
        return null;
      }
      const target = floors.find(f => f.id === floorId);
      if (!target) return null;
      const added = this.addFloor();
      const state = global.NexoraStore.getState();
      
      // 1. Copy walls
      const wallIdMap = {};
      if (state.walls) {
        const floorWalls = state.walls.filter(w => w.floorId === floorId);
        floorWalls.forEach(w => {
          const wCopy = JSON.parse(JSON.stringify(w));
          const newId = `wall_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          wallIdMap[w.id] = newId;
          wCopy.id = newId;
          wCopy.floorId = added.id;
          wCopy.floor = added.index;
          wCopy['этаж'] = added.index;
          if (wCopy.position) {
            wCopy.position.y = added.elevation + ((wCopy.height || 3.0) / 2);
          }
          state.walls.push(wCopy);
          if (state.objects) {
            const norm = (global.normalizeProjectObject) ? global.normalizeProjectObject({ ...wCopy, type: 'wall' }) : wCopy;
            state.objects.push(norm);
          }
        });
      }

      // 2. Copy rooms (polygons)
      if (state.rooms) {
        const floorRooms = state.rooms.filter(r => r.floorId === floorId || (!r.floorId && floorId === 'floor_1'));
        floorRooms.forEach(r => {
          const rCopy = JSON.parse(JSON.stringify(r));
          rCopy.id = `rm_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          rCopy.floorId = added.id;
          rCopy.floor = added.index;
          rCopy['этаж'] = added.index;
          state.rooms.push(rCopy);
          if (state.objects) {
            const norm = (global.normalizeProjectObject) ? global.normalizeProjectObject({ ...rCopy, type: 'floor' }) : rCopy;
            state.objects.push(norm);
          }
        });
      }

      // 3. Copy openings (doors/windows linked to duplicated walls)
      if (state.openings) {
        const floorOpenings = state.openings.filter(o => o.floorId === floorId || wallIdMap[o.wallId]);
        floorOpenings.forEach(op => {
          const oCopy = JSON.parse(JSON.stringify(op));
          oCopy.id = `op_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          oCopy.floorId = added.id;
          oCopy.floor = added.index;
          oCopy['этаж'] = added.index;
          if (wallIdMap[op.wallId]) oCopy.wallId = wallIdMap[op.wallId];
          state.openings.push(oCopy);
          if (state.objects) {
            const norm = (global.normalizeProjectObject) ? global.normalizeProjectObject({ ...oCopy, type: oCopy.type || 'door' }) : oCopy;
            state.objects.push(norm);
          }
        });
      }

      // 4. Optionally copy furniture
      if (includeFurniture && state.furnitureItems) {
        const floorFurn = state.furnitureItems.filter(f => f.floorId === floorId || f.floor === target.index);
        floorFurn.forEach(f => {
          const fCopy = JSON.parse(JSON.stringify(f));
          fCopy.id = `furn_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          fCopy.floorId = added.id;
          fCopy.floor = added.index;
          fCopy['этаж'] = added.index;
          fCopy.posY = added.elevation + 0.16;
          state.furnitureItems.push(fCopy);
        });
      }

      if (global.NexoraStore) {
        global.NexoraStore.saveState();
        global.NexoraStore.recalculateEstimate();
      }

      if (window.showToast) window.showToast(`Этаж дублирован как ${added.name}`);
      this.notify();
      if (window.rebuild3DArchitecture) window.rebuild3DArchitecture();
      return added;
    }

    setFloorHeight(floorId, heightM) {
      const floors = this.getFloors();
      const floor = floors.find(f => f.id === floorId);
      if (floor) {
        floor.height = Math.max(2.0, Math.min(6.0, heightM));
        // Recalculate subsequent elevations
        for (let i = 1; i < floors.length; i++) {
          floors[i].elevation = floors[i - 1].elevation + floors[i - 1].height;
        }
        if (global.NexoraStore) {
          global.NexoraStore.saveState();
        }
        this.notify();
        if (window.rebuild3DArchitecture) window.rebuild3DArchitecture();
      }
    }

    // --- UNDERLAY FUNCTIONS ---
    async loadUnderlayImageFile(file, projectId = 'current') {
      if (!file) return;
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
          const dataUrl = e.target.result;
          const img = new Image();
          img.onload = async () => {
            // Compress/downscale to max 4096 px
            const maxDim = 4096;
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              const scale = Math.min(maxDim / w, maxDim / h);
              w = Math.round(w * scale);
              h = Math.round(h * scale);
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            const compressedSrc = canvas.toDataURL('image/jpeg', 0.90);

            // Compute default fit into SVG (e.g. 550x490 center)
            const targetW = 600;
            const targetH = (h / w) * targetW;

            this.underlay = {
              enabled: true,
              visible: true,
              opacity: 0.5,
              imageSrc: compressedSrc,
              widthPx: w,
              heightPx: h,
              x: SVG_ORIGIN_X - targetW / 2,
              y: SVG_ORIGIN_Y - targetH / 2,
              scaleX: targetW / w,
              scaleY: targetH / h,
              renderWidth: targetW,
              renderHeight: targetH,
              rotationDeg: 0,
              calibrating: false,
              calibrationStep: 0,
              calibrationPoints: [],
              aligning: false,
              alignPoints: []
            };

            // Save to IndexedDB
            if (global.NexoraProjectsDB) {
              await global.NexoraProjectsDB.saveUnderlay(projectId, this.underlay);
            }

            if (window.showToast) {
              window.showToast('План этажа загружен! Теперь откалибруйте масштаб по 2 точкам.');
            }
            this.notify();
            resolve(this.underlay);
          };
          img.onerror = reject;
          img.src = dataUrl;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    startCalibration() {
      if (!this.underlay.imageSrc) {
        if (window.showToast) window.showToast('Сначала загрузите изображение подложки');
        return;
      }
      this.underlay.calibrating = true;
      this.underlay.calibrationStep = 1;
      this.underlay.calibrationPoints = [];
      if (window.showToast) window.showToast('Кликните точку А на известном отрезке плана');
      this.notify();
    }

    startAlign() {
      if (!this.underlay.imageSrc) {
        if (window.showToast) window.showToast('Сначала загрузите изображение подложки');
        return;
      }
      this.underlay.aligning = true;
      this.underlay.alignPoints = [];
      if (window.showToast) window.showToast('Кликните 2 точки вдоль линии стены для горизонтального выравнивания');
      this.notify();
    }

    handleCalibrationClick(svgX, svgY) {
      this.underlay.calibrationPoints.push({ x: svgX, y: svgY });
      if (this.underlay.calibrationPoints.length === 1) {
        this.underlay.calibrationStep = 2;
        if (window.showToast) window.showToast('Точка А зафиксирована. Кликните точку Б (второй конец отрезка)');
        this.notify();
      } else if (this.underlay.calibrationPoints.length === 2) {
        const p1 = this.underlay.calibrationPoints[0];
        const p2 = this.underlay.calibrationPoints[1];
        const distPx = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2);

        const realDistMmStr = prompt('Введите реальное расстояние между точками в миллиметрах (например, 10000 для 10 метров):', '10000');
        const realDistMm = parseFloat(realDistMmStr);
        if (realDistMm && realDistMm > 0) {
          const realMeters = realDistMm / 1000.0;
          const targetSvgPixels = realMeters * SVG_PPM;
          const factor = targetSvgPixels / distPx;

          // Scale the underlay around point 1
          this.underlay.scaleX *= factor;
          this.underlay.scaleY *= factor;
          this.underlay.renderWidth *= factor;
          this.underlay.renderHeight *= factor;

          this.underlay.x = p1.x - (p1.x - this.underlay.x) * factor;
          this.underlay.y = p1.y - (p1.y - this.underlay.y) * factor;

          if (window.showToast) {
            window.showToast(`Масштаб откалиброван: 1&nbsp;м = ${SVG_PPM}&nbsp;px (${realDistMm}&nbsp;мм)`);
          }
        }
        this.underlay.calibrating = false;
        this.underlay.calibrationStep = 0;
        this.notify();
      }
    }

    handleAlignClick(svgX, svgY) {
      this.underlay.alignPoints.push({ x: svgX, y: svgY });
      if (this.underlay.alignPoints.length === 1) {
        if (window.showToast) window.showToast('Точка 1 принята. Кликните вторую точку стены');
        this.notify();
      } else if (this.underlay.alignPoints.length === 2) {
        const p1 = this.underlay.alignPoints[0];
        const p2 = this.underlay.alignPoints[1];
        const angleRad = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        // Find nearest 90 deg axis
        let targetAngle = 0;
        if (Math.abs(angleRad) > Math.PI * 0.75) targetAngle = Math.PI;
        else if (angleRad > Math.PI * 0.25) targetAngle = Math.PI / 2;
        else if (angleRad < -Math.PI * 0.25) targetAngle = -Math.PI / 2;
        const diffDeg = ((targetAngle - angleRad) * 180) / Math.PI;

        this.underlay.rotationDeg = (this.underlay.rotationDeg + diffDeg) % 360;
        this.underlay.aligning = false;
        if (window.showToast) {
          window.showToast(`Подложка выровнена (доворот на ${diffDeg.toFixed(1)}°)`);
        }
        this.notify();
      }
    }

    // --- WALL & ROOM DRAWING ON CAD ---
    handleSvgClick(svgX, svgY) {
      if (this.underlay.calibrating) {
        this.handleCalibrationClick(svgX, svgY);
        return;
      }
      if (this.underlay.aligning) {
        this.handleAlignClick(svgX, svgY);
        return;
      }

      // Snapping to 50 mm grid in meters
      let mCoords = toMetersCoords(svgX, svgY);
      mCoords.x = Math.round(mCoords.x / this.snapGrid) * this.snapGrid;
      mCoords.z = Math.round(mCoords.z / this.snapGrid) * this.snapGrid;
      // Also snap to wall endpoints
      mCoords = this.snapToWallEnds(mCoords);

      if (this.activeTool === 'select') {
        this.handleSelectClick(mCoords);
        return;
      }

      if (this.activeTool === 'door' || this.activeTool === 'window') {
        this.handleOpeningPlacement(mCoords);
        return;
      }

      if (this.activeTool === 'wall') {
        if (!this.tempWallStart) {
          this.tempWallStart = mCoords;
          if (window.showToast) window.showToast('Начало стены зафиксировано. Кликните конечную точку (Shift: прямо)');
        } else {
          let endCoords = { ...mCoords };
          if (this.isShiftPressed) {
            // Constrain ortho
            const dx = Math.abs(endCoords.x - this.tempWallStart.x);
            const dz = Math.abs(endCoords.z - this.tempWallStart.z);
            if (dx > dz) endCoords.z = this.tempWallStart.z;
            else endCoords.x = this.tempWallStart.x;
          }

          this.createWall(this.tempWallStart, endCoords);
          this.tempWallStart = endCoords; // continue chain
        }
        this.notify();
      } else if (this.activeTool === 'room') {
        // Snap to wall endpoints for room tool too
        mCoords = this.snapToWallEnds(mCoords);
        // If clicking close to start point (within 0.35m), close polygon
        if (this.drawingPoints.length >= 3) {
          const first = this.drawingPoints[0];
          const dist = Math.sqrt((mCoords.x - first.x) ** 2 + (mCoords.z - first.z) ** 2);
          if (dist < 0.35) {
            this.finalizeRoom();
            return;
          }
        }
        this.drawingPoints.push(mCoords);
        if (this.drawingPoints.length < 3) {
          if (window.showToast) {
            window.showToast(`Точка ${this.drawingPoints.length} добавлена. Нужно минимум 3 угла для создания комнаты.`);
          }
        } else {
          if (window.showToast) {
            window.showToast(`Угол ${this.drawingPoints.length} добавлен. Кликните начальную точку (или двойной клик) для замыкания комнаты.`);
          }
        }
        this.notify();
      }
    }

    handleSelectClick(mCoords) {
      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state) return;

      // 1. Check openings first
      if (state.openings && state.openings.length > 0) {
        const floorOpenings = state.openings.filter(o => !o.floorId || o.floorId === this.activeFloorId);
        for (const op of floorOpenings) {
          const dist = Math.sqrt((mCoords.x - op.x) ** 2 + (mCoords.z - op.z) ** 2);
          if (dist <= 0.6) {
            this.selectOpening(op.id);
            return;
          }
        }
      }

      // 2. Check walls
      if (state.walls && state.walls.length > 0) {
        const floorWalls = state.walls.filter(w => !w.floorId || w.floorId === this.activeFloorId);
        for (const w of floorWalls) {
          const dx = w.end.x - w.start.x;
          const dz = w.end.z - w.start.z;
          const lenSq = dx * dx + dz * dz;
          if (lenSq < 0.001) continue;
          const t = Math.max(0, Math.min(1, ((mCoords.x - w.start.x) * dx + (mCoords.z - w.start.z) * dz) / lenSq));
          const projX = w.start.x + t * dx;
          const projZ = w.start.z + t * dz;
          const dist = Math.sqrt((mCoords.x - projX) ** 2 + (mCoords.z - projZ) ** 2);
          if (dist <= 0.35) {
            this.selectWall(w.id);
            return;
          }
        }
      }

      // 3. Check rooms
      if (state.rooms && state.rooms.length > 0) {
        for (const r of state.rooms) {
          if (r.bounds && mCoords.x >= r.bounds.minX && mCoords.x <= r.bounds.maxX && mCoords.z >= r.bounds.minZ && mCoords.z <= r.bounds.maxZ) {
            this.selectRoom(r.id);
            return;
          }
        }
      }
    }

    handleOpeningPlacement(mCoords) {
      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state || !state.walls || state.walls.length === 0) {
        if (window.showToast) window.showToast('Сначала постройте стены инструментом «Стена»');
        return;
      }

      const floorWalls = state.walls.filter(w => !w.floorId || w.floorId === this.activeFloorId);
      if (floorWalls.length === 0) {
        if (window.showToast) window.showToast('На текущем этаже нет стен для установки проёма');
        return;
      }

      let bestWall = null;
      let bestDist = Infinity;
      let bestT = 0.5;
      let bestProj = null;

      floorWalls.forEach(w => {
        const dx = w.end.x - w.start.x;
        const dz = w.end.z - w.start.z;
        const lenSq = dx * dx + dz * dz;
        if (lenSq < 0.001) return;
        const t = ((mCoords.x - w.start.x) * dx + (mCoords.z - w.start.z) * dz) / lenSq;
        const tClamped = Math.max(0.12, Math.min(0.88, t));
        const projX = w.start.x + tClamped * dx;
        const projZ = w.start.z + tClamped * dz;
        const dist = Math.sqrt((mCoords.x - projX) ** 2 + (mCoords.z - projZ) ** 2);
        if (dist < bestDist) {
          bestDist = dist;
          bestWall = w;
          bestT = tClamped;
          bestProj = { x: projX, z: projZ };
        }
      });

      if (!bestWall || bestDist > 0.8) {
        if (window.showToast) window.showToast('Кликните ближе к стене (в пределах 0.8&nbsp;м)');
        return;
      }

      if (!state.openings) state.openings = [];
      const isDoor = (this.activeTool === 'door');
      const openingId = `${isDoor ? 'door' : 'win'}_${Date.now()}`;
      const hasMain = state.openings.some(o => o.isMainEntrance);
      const isMain = isDoor && !hasMain;

      const newOpening = {
        id: openingId,
        type: isDoor ? 'door' : 'window',
        'тип': isDoor ? 'door' : 'window',
        floor: 1,
        'этаж': 1,
        wallId: bestWall.id,
        floorId: this.activeFloorId,
        offsetRatio: Math.round(bestT * 100) / 100,
        x: Math.round(bestProj.x * 100) / 100,
        z: Math.round(bestProj.z * 100) / 100,
        position: { x: Math.round(bestProj.x * 100) / 100, y: isDoor ? 1.05 : 1.65, z: Math.round(bestProj.z * 100) / 100 },
        'позиция': { x: Math.round(bestProj.x * 100) / 100, y: isDoor ? 1.05 : 1.65, z: Math.round(bestProj.z * 100) / 100 },
        w: isDoor ? 0.90 : 1.20,
        h: isDoor ? 2.10 : 1.50,
        length: isDoor ? 0.90 : 1.20,
        'длина': isDoor ? 0.90 : 1.20,
        height: isDoor ? 2.10 : 1.50,
        'высота': isDoor ? 2.10 : 1.50,
        thickness: 0.20,
        'толщина': 0.20,
        material: isDoor ? 'oak' : 'glass',
        'материал': isDoor ? 'oak' : 'glass',
        sillHeight: isDoor ? 0.0 : 0.90,
        isMainEntrance: isMain,
        hingeSide: 'left',
        openDirection: 'in',
        isOpen: false,
        name: isDoor ? (isMain ? 'Главный вход (Д-1)' : `Дверь межкомнатная ${state.openings.filter(o => o.type==='door').length + 1}`) : `Окно ${state.openings.filter(o => o.type==='window').length + 1}`
      };

      state.openings.push(newOpening);
      global.NexoraStore.saveState();

      if (window.rebuild3DArchitecture) window.rebuild3DArchitecture();
      if (window.showToast) {
        window.showToast(isDoor
          ? (isMain ? 'Главный вход (⭐) установлен на стену' : 'Дверь установлена на стену (ширина 900&nbsp;мм)')
          : 'Окно установлено на стену (1200×1500&nbsp;мм, подоконник 900&nbsp;мм)'
        );
      }
      this.selectOpening(openingId);
      this.notify();
    }

    selectOpening(openingId) {
      this.selectedOpeningId = openingId;
      this.selectedWallId = null;
      this.selectedRoomId = null;
      this.notify();
      if (window.updateInspectorForOpening) {
        const state = global.NexoraStore ? global.NexoraStore.getState() : null;
        const op = state && state.openings ? state.openings.find(o => o.id === openingId) : null;
        if (op) window.updateInspectorForOpening(op);
      }
    }

    selectWall(wallId) {
      this.selectedWallId = wallId;
      this.selectedOpeningId = null;
      this.selectedRoomId = null;
      this.notify();
      if (window.updateInspectorForWall) {
        const state = global.NexoraStore ? global.NexoraStore.getState() : null;
        const w = state && state.walls ? state.walls.find(item => item.id === wallId) : null;
        if (w) window.updateInspectorForWall(w);
      }
    }

    selectRoom(roomId) {
      this.selectedRoomId = roomId;
      this.selectedOpeningId = null;
      this.selectedWallId = null;
      this.notify();
      if (window.updateInspectorForRoom) {
        const state = global.NexoraStore ? global.NexoraStore.getState() : null;
        const r = state && state.rooms ? state.rooms.find(item => item.id === roomId) : null;
        if (r) window.updateInspectorForRoom(r);
      }
    }

    updateOpening(openingId, patch) {
      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state || !state.openings) return;
      const op = state.openings.find(o => o.id === openingId);
      if (!op) return;

      Object.assign(op, patch);

      // If set as main entrance, ensure others are false
      if (patch.isMainEntrance) {
        state.openings.forEach(o => {
          if (o.id !== openingId && o.type === 'door') o.isMainEntrance = false;
        });
      }

      global.NexoraStore.saveState();
      if (window.rebuild3DArchitecture) window.rebuild3DArchitecture();
      this.notify();
    }

    deleteOpening(openingId) {
      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state || !state.openings) return;
      const idx = state.openings.findIndex(o => o.id === openingId);
      if (idx !== -1) {
        state.openings.splice(idx, 1);
        this.selectedOpeningId = null;
        global.NexoraStore.saveState();
        if (window.rebuild3DArchitecture) window.rebuild3DArchitecture();
        if (window.showToast) window.showToast('Проём удалён со стены');
        this.notify();
      }
    }

    createWall(start, end) {
      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state) return;
      if (!state.walls) state.walls = [];

      const lenM = Math.sqrt((end.x - start.x) ** 2 + (end.z - start.z) ** 2);
      const midX = (start.x + end.x) / 2;
      const midZ = (start.z + end.z) / 2;
      const angle = Math.atan2(end.z - start.z, end.x - start.x);

      const wallId = `wall_${Date.now()}`;
      const newWall = {
        id: wallId,
        type: 'wall',
        'тип': 'wall',
        floor: 1,
        'этаж': 1,
        floorId: this.activeFloorId,
        start: { x: Math.round(start.x * 100) / 100, z: Math.round(start.z * 100) / 100 },
        end: { x: Math.round(end.x * 100) / 100, z: Math.round(end.z * 100) / 100 },
        position: { x: Math.round(midX * 100) / 100, y: this.wallHeight / 2, z: Math.round(midZ * 100) / 100 },
        'позиция': { x: Math.round(midX * 100) / 100, y: this.wallHeight / 2, z: Math.round(midZ * 100) / 100 },
        rotation: { x: 0, y: angle, z: 0 },
        'поворот': { x: 0, y: angle, z: 0 },
        length: Math.round(lenM * 1000) / 1000,
        'длина': Math.round(lenM * 1000) / 1000,
        width: this.wallThickness,
        'ширина': this.wallThickness,
        height: this.wallHeight,
        'высота': this.wallHeight,
        thickness: this.wallThickness,
        'толщина': this.wallThickness,
        material: 'plaster',
        'материал': 'plaster',
        matInner: 'plaster',
        matOuter: 'facade'
      };

      if (state && state.isSample) state.isSample = false;
      state.walls.push(newWall);
      // Also register in unified objects list
      if (global.NexoraStore && global.NexoraStore.addProjectObject) {
        if (!state.objects) state.objects = [];
        const existingIdx = state.objects.findIndex(o => o.id === wallId);
        if (existingIdx === -1) state.objects.push(newWall);
      }

      global.NexoraStore.saveState();
      if (window.rebuild3DArchitecture) window.rebuild3DArchitecture();
      if (window.showToast) {
        window.showToast(`Стена построена (${(lenM * 1000).toFixed(0)}&nbsp;мм)`);
      }
    }

    finalizeRoom(name = null) {
      if (this.drawingPoints.length < 3) return;
      const area = calculateGaussArea(this.drawingPoints);
      const roundedArea = Math.round(area * 100) / 100;

      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state) return;

      const roomIdx = state.rooms.length + 1;
      const roomName = name || `Помещение ${roomIdx}`;
      const roomId = `rm_custom_${Date.now()}`;

      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      let cx = 0, cy = 0;
      this.drawingPoints.forEach(p => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
        cx += p.x;
        cy += p.z;
      });
      cx /= this.drawingPoints.length;
      cy /= this.drawingPoints.length;

      const widthMm = Math.round((maxX - minX) * 1000);
      const depthMm = Math.round((maxZ - minZ) * 1000);

      const newRoom = {
        id: roomId,
        type: 'floor',
        'тип': 'floor',
        floor: 1,
        'этаж': 1,
        name: roomName,
        code: `${100 + roomIdx}`,
        num: `${100 + roomIdx}`,
        floorId: this.activeFloorId,
        points: JSON.parse(JSON.stringify(this.drawingPoints)),
        position: { x: Math.round(cx * 100) / 100, y: 0, z: Math.round(cy * 100) / 100 },
        'позиция': { x: Math.round(cx * 100) / 100, y: 0, z: Math.round(cy * 100) / 100 },
        rotation: { x: 0, y: 0, z: 0 },
        'поворот': { x: 0, y: 0, z: 0 },
        length: widthMm / 1000,
        'длина': widthMm / 1000,
        width: depthMm / 1000,
        'ширина': depthMm / 1000,
        height: 0.05,
        'высота': 0.05,
        thickness: 0.05,
        'толщина': 0.05,
        material: 'oak',
        'материал': 'oak',
        w: widthMm,
        d: depthMm,
        area: roundedArea,
        floorMatId: 'oak',
        ceilingMatId: 'matte_paint',
        skirtingMatId: 'black_metal',
        bounds: { minX, maxX, minZ, maxZ }
      };

      state.rooms.push(newRoom);
      // Register in unified objects list
      if (!state.objects) state.objects = [];
      state.objects.push(newRoom);

      // Update project total area
      const total = state.rooms.reduce((acc, r) => acc + (r.area || 0), 0);
      state.projectMeta.totalArea = Math.round(total * 100) / 100;
      state.projectMeta.livingArea = Math.round(total * 0.75 * 100) / 100;

      global.NexoraStore.recalculateEstimate();
      global.NexoraStore.saveState();

      if (window.rebuild3DArchitecture) window.rebuild3DArchitecture();
      if (window.showToast) {
        window.showToast(`Комната «${roomName}» создана: ${widthMm}\u00d7${depthMm}\u00a0мм = ${roundedArea}\u00a0м² (формула Гаусса)`);
      }

      this.drawingPoints = [];
      this.notify();
    }

    updateAutoFit() {
      updateAutoFit();
    }

    // Double-click closes the room polygon (if >= 3 points drawn)
    handleDblClick(svgX, svgY) {
      if (this.activeTool === 'room' && this.drawingPoints.length >= 3) {
        this.finalizeRoom();
      }
    }

    // Auto-fit SVG viewBox so all walls and rooms are visible with 5% padding
    getAutoViewBox() {
      const state = global.NexoraStore ? global.NexoraStore.getState() : null;
      if (!state) return null;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      let hasGeometry = false;
      const check = (x, z) => {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        hasGeometry = true;
      };
      (state.walls || []).forEach(w => {
        if (w.start) check(w.start.x, w.start.z);
        if (w.end) check(w.end.x, w.end.z);
      });
      (state.rooms || []).forEach(r => {
        (r.points || []).forEach(p => check(p.x, p.z));
      });
      if (!hasGeometry) return null;
      const padM = Math.max((maxX - minX) * 0.08, (maxZ - minZ) * 0.08, 1.0);
      minX -= padM; maxX += padM; minZ -= padM; maxZ += padM;
      const SVG_W = 1150, SVG_H = 720;
      const scaleX = SVG_W * 0.65 / ((maxX - minX) * 50 || 1);
      const scaleZ = SVG_H * 0.65 / ((maxZ - minZ) * 50 || 1);
      const scale = Math.min(scaleX, scaleZ);
      // Return adjusted origin for this scale
      return { minX, maxX, minZ, maxZ, scale };
    }
  }

  global.NexoraBuilder = new NexoraBuilder();
  global.calculateGaussArea = calculateGaussArea;
  global.toSvgCoords = toSvgCoords;
  global.toMetersCoords = toMetersCoords;
})(window);
