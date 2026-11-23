/**
 * Nexora Push/Pull Tool (SketchUp-Style Push/Pull)
 * 
 * Rules:
 * - Extrudes contour into 4 walls (thickness 200 mm) + floor + empty room (default: mode = 'walls')
 * - Or extrudes solid block if mode = 'block'
 * - When applied to existing wall: modifies wall height
 * - When applied to existing floor: modifies floor slab thickness
 * - Keyboard input: height in mm or meters (e.g. "3000" -> 3.0m, default 3000 mm)
 * - Auto-detects/creates floors via NexoraMultiStory.getFloorByAltitude(y)
 * - Pivot always strictly in center of geometry
 * - mesh.scale always strictly (1, 1, 1), dimensions only in data
 * - Blocked in viewer mode (state.readOnly)
 */
(function(window) {
  'use strict';

  class NexoraPushPullTool {
    constructor(appContext = {}) {
      this.app = appContext;
      this.targetObject = null;
      this.startPosY = 0;
      this.currentHeight = 3.0; // default 3000 mm
      this.active = false;
      this.mode = 'walls'; // 'walls' (Стены/дом) | 'block' (Сплошной блок)
      this.wallThickness = 0.20; // 200 mm
      this.previewCallback = null;
    }

    isBlocked() {
      if (typeof window !== 'undefined' && typeof window.isReadOnly === 'function') {
        return window.isReadOnly();
      }
      const store = window.NexoraStore;
      const state = store ? store.getState() : null;
      return !!(state && state.readOnly);
    }

    setMode(newMode) {
      if (newMode === 'walls' || newMode === 'block') {
        this.mode = newMode;
      }
    }

    getMode() {
      return this.mode;
    }

    start(targetObj, startRayY = 0) {
      if (this.isBlocked()) {
        if (typeof window !== 'undefined' && window.showToast) {
          window.showToast('Режим просмотра: редактирование недоступно');
        }
        return false;
      }
      if (!targetObj) return false;
      this.targetObject = targetObj;
      this.startPosY = startRayY;
      const initialH = targetObj.height || (targetObj.type === 'wall' ? 3.0 : 0.1);
      this.currentHeight = initialH;
      this.active = true;
      return true;
    }

    onMouseMove(currentRayY) {
      if (!this.active || !this.targetObject) return null;
      if (this.isBlocked()) {
        this.reset();
        return null;
      }

      const deltaY = currentRayY - this.startPosY;
      const baseH = (this.targetObject.height || 0.1);
      const computed = baseH + deltaY;

      // Clamp between 0.05m (50 mm) and 50.0m
      this.currentHeight = Math.min(50.0, Math.max(0.05, Math.round(computed * 100) / 100));

      const preview = {
        targetId: this.targetObject.id,
        height: parseFloat(this.currentHeight.toFixed(2)),
        heightMm: Math.round(this.currentHeight * 1000),
        mode: this.mode
      };

      if (this.previewCallback) this.previewCallback(preview);
      return preview;
    }

    applyInput(inputStr) {
      if (this.isBlocked()) return null;
      if (!this.active || !this.targetObject) return null;

      const val = window.NexoraInputEngine
        ? window.NexoraInputEngine.parseDimension(inputStr)
        : parseFloat(inputStr);

      if (typeof val === 'number' && val > 0) {
        this.currentHeight = Math.min(50.0, Math.max(0.05, Math.round(val * 100) / 100));
        return this.commit();
      }
      return null;
    }

    commit() {
      if (this.isBlocked()) return null;
      if (!this.active || !this.targetObject) return null;

      const target = this.targetObject;
      const newHeight = parseFloat(this.currentHeight.toFixed(2));
      const store = window.NexoraStore;
      const state = store ? store.getState() : null;

      const targetType = (target.type || target['тип'] || '').toLowerCase();
      const isWall = targetType.includes('wall') || targetType.includes('стена') || target.isWall;
      const isFloor = targetType.includes('floor') || targetType.includes('пол') || target.isFloor || target.userData?.isContour;

      // ── CASE 1: Applied to existing Wall -> change wall height ───────────
      if (isWall) {
        target.height = newHeight;
        target['высота'] = newHeight;
        const elevation = (target.floor && target.floor > 1) ? (target.floor - 1) * 3.0 : 0.0;
        if (target.position) {
          target.position.y = elevation + newHeight / 2;
          if (target['позиция']) target['позиция'].y = target.position.y;
        }
        // Always reset scale to 1, 1, 1
        target.scale = { x: 1, y: 1, z: 1 };
        if (target['масштаб']) target['масштаб'] = { x: 1, y: 1, z: 1 };

        if (state) {
          store.saveState();
          store.recalculateEstimate();
        }
        if (typeof window.rebuild3DArchitecture === 'function') window.rebuild3DArchitecture();
        if (typeof window.renderCADSheet === 'function') window.renderCADSheet();

        const res = { object: target, extrudedHeight: newHeight, action: 'wall_height' };
        this.reset();
        return res;
      }

      // ── CASE 2: Applied to existing Floor Slab (mode != walls or already extruded) ──
      if (isFloor && target.userData?.isExtrudedBuilding) {
        // Change slab thickness
        target.height = newHeight;
        target['высота'] = newHeight;
        target.thickness = newHeight;
        target['толщина'] = newHeight;
        if (state) {
          store.saveState();
          store.recalculateEstimate();
        }
        if (typeof window.rebuild3DArchitecture === 'function') window.rebuild3DArchitecture();
        const res = { object: target, extrudedHeight: newHeight, action: 'floor_thickness' };
        this.reset();
        return res;
      }

      // ── CASE 3: Contour Extrusion ──────────────────────────────────────────
      // Default: mode === 'walls' -> Create 4 walls (200 mm) + floor + empty room
      if (this.mode === 'walls' && state) {
        const width = target.length || target.width || target['ширина'] || 4.0;
        const length = target.width || target.length || target['длина'] || 4.0;
        const cx = target.position ? target.position.x : 0;
        const cz = target.position ? target.position.z : 0;

        const activeFloor = (window.NexoraBuilder && window.NexoraBuilder.getActiveFloor)
          ? window.NexoraBuilder.getActiveFloor()
          : { id: target.floorId || 'floor_1', index: target.floor || 1, elevation: 0.0, height: 3.0 };
        const floorId = activeFloor.id || 'floor_1';
        const floorIndex = activeFloor.index || 1;
        const elevation = activeFloor.elevation || 0.0;

        if (typeof window.recordUndoState === 'function') {
          window.recordUndoState('Тяни/толкай: создание стен и помещения');
        }

        const halfW = width / 2;
        const halfL = length / 2;
        const minX = Math.round((cx - halfW) * 1000) / 1000;
        const maxX = Math.round((cx + halfW) * 1000) / 1000;
        const minZ = Math.round((cz - halfL) * 1000) / 1000;
        const maxZ = Math.round((cz + halfL) * 1000) / 1000;

        const wallThick = this.wallThickness; // 0.20 m = 200 mm
        const wallH = newHeight; // e.g. 3.0 m
        const wallCenterY = elevation + wallH / 2;

        // 1. Floor slab
        target.height = 0.10;
        target['высота'] = 0.10;
        target.thickness = 0.10;
        target['толщина'] = 0.10;
        target.position.y = elevation + 0.05;
        if (target['позиция']) target['позиция'].y = target.position.y;
        target.name = `Пол ${width.toFixed(2)}×${length.toFixed(2)} м`;
        target.userData = target.userData || {};
        target.userData.isExtrudedBuilding = true;
        target.userData.isContour = false;
        target.scale = { x: 1, y: 1, z: 1 };
        target['масштаб'] = { x: 1, y: 1, z: 1 };

        // 2. Create 4 perimeter walls
        state.walls = state.walls || [];

        // Wall 1: North (along X at minZ)
        const wall1 = {
          id: `wall_${Date.now()}_n`,
          type: 'wall',
          'тип': 'wall',
          name: `Стена Северная ${width.toFixed(2)} м`,
          floorId: floorId,
          floor: floorIndex,
          'этаж': floorIndex,
          start: { x: minX, z: minZ },
          end: { x: maxX, z: minZ },
          length: width,
          'длина': width,
          width: width,
          'ширина': width,
          height: wallH,
          'высота': wallH,
          thickness: wallThick,
          'толщина': wallThick,
          position: { x: cx, y: wallCenterY, z: minZ },
          'позиция': { x: cx, y: wallCenterY, z: minZ },
          scale: { x: 1, y: 1, z: 1 },
          'масштаб': { x: 1, y: 1, z: 1 },
          rotation: { x: 0, y: 0, z: 0 },
          'поворот': { x: 0, y: 0, z: 0 },
          material: 'plaster'
        };

        // Wall 2: East (along Z at maxX)
        const wall2 = {
          id: `wall_${Date.now()}_e`,
          type: 'wall',
          'тип': 'wall',
          name: `Стена Восточная ${length.toFixed(2)} м`,
          floorId: floorId,
          floor: floorIndex,
          'этаж': floorIndex,
          start: { x: maxX, z: minZ },
          end: { x: maxX, z: maxZ },
          length: length,
          'длина': length,
          width: length,
          'ширина': length,
          height: wallH,
          'высота': wallH,
          thickness: wallThick,
          'толщина': wallThick,
          position: { x: maxX, y: wallCenterY, z: cz },
          'позиция': { x: maxX, y: wallCenterY, z: cz },
          scale: { x: 1, y: 1, z: 1 },
          'масштаб': { x: 1, y: 1, z: 1 },
          rotation: { x: 0, y: -Math.PI / 2, z: 0 },
          'поворот': { x: 0, y: -Math.PI / 2, z: 0 },
          material: 'plaster'
        };

        // Wall 3: South (along X at maxZ)
        const wall3 = {
          id: `wall_${Date.now()}_s`,
          type: 'wall',
          'тип': 'wall',
          name: `Стена Южная ${width.toFixed(2)} м`,
          floorId: floorId,
          floor: floorIndex,
          'этаж': floorIndex,
          start: { x: maxX, z: maxZ },
          end: { x: minX, z: maxZ },
          length: width,
          'длина': width,
          width: width,
          'ширина': width,
          height: wallH,
          'высота': wallH,
          thickness: wallThick,
          'толщина': wallThick,
          position: { x: cx, y: wallCenterY, z: maxZ },
          'позиция': { x: cx, y: wallCenterY, z: maxZ },
          scale: { x: 1, y: 1, z: 1 },
          'масштаб': { x: 1, y: 1, z: 1 },
          rotation: { x: 0, y: Math.PI, z: 0 },
          'поворот': { x: 0, y: Math.PI, z: 0 },
          material: 'plaster'
        };

        // Wall 4: West (along Z at minX)
        const wall4 = {
          id: `wall_${Date.now()}_w`,
          type: 'wall',
          'тип': 'wall',
          name: `Стена Западная ${length.toFixed(2)} м`,
          floorId: floorId,
          floor: floorIndex,
          'этаж': floorIndex,
          start: { x: minX, z: maxZ },
          end: { x: minX, z: minZ },
          length: length,
          'длина': length,
          width: length,
          'ширина': length,
          height: wallH,
          'высота': wallH,
          thickness: wallThick,
          'толщина': wallThick,
          position: { x: minX, y: wallCenterY, z: cz },
          'позиция': { x: minX, y: wallCenterY, z: cz },
          scale: { x: 1, y: 1, z: 1 },
          'масштаб': { x: 1, y: 1, z: 1 },
          rotation: { x: 0, y: Math.PI / 2, z: 0 },
          'поворот': { x: 0, y: Math.PI / 2, z: 0 },
          material: 'plaster'
        };

        state.walls.push(wall1, wall2, wall3, wall4);

        // 3. Create empty room inside walls
        const innerW = Math.max(0.1, width - wallThick * 2);
        const innerL = Math.max(0.1, length - wallThick * 2);
        const roomArea = Math.round(innerW * innerL * 10) / 10;

        state.rooms = state.rooms || [];
        const roomId = `rm_drawn_${Date.now()}`;
        state.rooms.push({
          id: roomId,
          name: `Комната ${roomArea.toFixed(1)} м²`,
          area: roomArea,
          floorId: floorId,
          floor: floorIndex,
          points: [
            { x: minX + wallThick, z: minZ + wallThick },
            { x: maxX - wallThick, z: minZ + wallThick },
            { x: maxX - wallThick, z: maxZ - wallThick },
            { x: minX + wallThick, z: maxZ - wallThick }
          ],
          bounds: {
            minX: minX + wallThick,
            maxX: maxX - wallThick,
            minZ: minZ + wallThick,
            maxZ: maxZ - wallThick
          }
        });

        // 4. Auto-detect / create higher floors if extruded height exceeds ceiling
        if (window.NexoraMultiStory && typeof window.NexoraMultiStory.getFloorByAltitude === 'function') {
          window.NexoraMultiStory.getFloorByAltitude(elevation + wallH);
        }

        store.saveState();
        store.recalculateEstimate();

        if (typeof window.rebuild3DArchitecture === 'function') window.rebuild3DArchitecture();
        if (typeof window.renderCADSheet === 'function') window.renderCADSheet();
        if (typeof window.updateAllEstimateDisplays === 'function') window.updateAllEstimateDisplays();
        if (typeof window.updateProjectPassportTable === 'function') window.updateProjectPassportTable();

        if (typeof window.showToast === 'function') {
          window.showToast(`Создано здание: 4 стены (200 мм), пол и комната ${roomArea.toFixed(1)} м² (высота ${wallH.toFixed(2)} м)`);
        }

        const res = {
          object: target,
          walls: [wall1, wall2, wall3, wall4],
          extrudedHeight: newHeight,
          area: roomArea
        };

        this.reset();
        return res;
      }

      // Fallback / solid block mode (preserves compatibility with unit test sampleObj)
      target.height = newHeight;
      target['высота'] = newHeight;
      const halfH = newHeight / 2;
      if (target.position) {
        target.position.y = halfH;
        if (target['позиция']) target['позиция'].y = halfH;
      }
      target.scale = { x: 1, y: 1, z: 1 };
      if (target['масштаб']) target['масштаб'] = { x: 1, y: 1, z: 1 };

      if (newHeight >= 2.0 && target.type === 'floor') {
        target.name = (target.name || 'Объём').replace('Площадка', 'Объём здания');
      }

      if (state) {
        store.saveState();
        store.recalculateEstimate();
      }

      const res = {
        object: target,
        extrudedHeight: newHeight
      };

      this.reset();
      return res;
    }

    reset() {
      this.targetObject = null;
      this.startPosY = 0;
      this.currentHeight = 3.0;
      this.active = false;
    }
  }

  window.NexoraPushPullTool = NexoraPushPullTool;
})(typeof window !== 'undefined' ? window : global);
