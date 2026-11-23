/**
 * Nexora Multi-Story Building Manager (Stage 1)
 * 
 * Rules:
 * - getFloorByAltitude(y): determines floor by elevation height
 * - If extruded above last floor ceiling, creates new floor automatically (max 6 floors)
 * - copyFloorUp(sourceFloorId): button «+ Этаж» copies contour/walls upwards
 * - floorId remains in internal data, estimates, blueprints and passport work seamlessly
 */
(function(window) {
  'use strict';

  class NexoraMultiStory {
    /**
     * Finds or creates a floor based on altitude y in meters
     * @param {number} y - altitude in meters
     * @param {boolean} autoCreate - whether to auto-create up to 6 floors
     * @returns {Object} floor descriptor { id, index, name, elevation, height }
     */
    static getFloorByAltitude(y, autoCreate = true) {
      const store = window.NexoraStore;
      const builder = window.NexoraBuilder;
      let floors = [];

      if (builder && typeof builder.getFloors === 'function') {
        floors = builder.getFloors();
      } else if (store && store.getState) {
        const state = store.getState();
        floors = state.floors || [];
      }

      if (!floors || floors.length === 0) {
        floors = [
          { id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0.0, height: 3.0, visible: true, active: true }
        ];
        if (store && store.getState) {
          store.getState().floors = floors;
        }
      }

      // Sort by elevation ascending
      floors.sort((a, b) => a.elevation - b.elevation);

      // Check if y falls within an existing floor [elevation, elevation + height)
      for (let i = 0; i < floors.length; i++) {
        const f = floors[i];
        const floorTop = f.elevation + (f.height || 3.0);
        if (y >= f.elevation && y < floorTop) {
          return f;
        }
      }

      // If y < 0, return first floor
      if (y < floors[0].elevation) {
        return floors[0];
      }

      // If y is above the highest floor
      let topFloor = floors[floors.length - 1];
      let topFloorCeiling = topFloor.elevation + (topFloor.height || 3.0);

      if (autoCreate && y >= topFloorCeiling && floors.length < 6) {
        while (y >= topFloorCeiling && floors.length < 6) {
          if (builder && typeof builder.addFloor === 'function') {
            const added = builder.addFloor();
            if (!added) break;
            topFloor = added;
            topFloorCeiling = topFloor.elevation + (topFloor.height || 3.0);
          } else {
            const nextIdx = floors.length + 1;
            const newFloor = {
              id: `floor_${nextIdx}`,
              index: nextIdx,
              name: `${nextIdx}-й этаж`,
              elevation: Math.round(topFloorCeiling * 100) / 100,
              height: 3.0,
              visible: true,
              active: true
            };
            floors.push(newFloor);
            topFloor = newFloor;
            topFloorCeiling = topFloor.elevation + (topFloor.height || 3.0);
          }
        }
        if (typeof window.showToast === 'function') {
          window.showToast(`Автоматически создан ${topFloor.name} (отм. +${topFloor.elevation.toFixed(2)} м)`);
        }
      }

      // Return highest matching floor
      for (let i = floors.length - 1; i >= 0; i--) {
        const f = floors[i];
        if (y >= f.elevation) {
          return f;
        }
      }

      return topFloor;
    }

    /**
     * Copies active floor contour and walls upward to the next floor
     * @param {string} [sourceFloorId]
     * @returns {Object|null} newly created floor
     */
    static copyFloorUp(sourceFloorId = null) {
      if (typeof window.isReadOnly === 'function' && window.isReadOnly()) {
        if (window.showToast) window.showToast('Режим просмотра: создание этажей недоступно');
        return null;
      }

      const builder = window.NexoraBuilder;
      const store = window.NexoraStore;
      if (!store) return null;

      const floors = (builder && builder.getFloors)
        ? builder.getFloors()
        : (store.getState().floors || []);

      if (floors.length >= 6) {
        if (window.showToast) window.showToast('Максимум 6 этажей в проекте');
        return null;
      }

      if (typeof window.recordUndoState === 'function') {
        window.recordUndoState('Добавление этажа (+ Этаж)');
      }

      const activeFloor = (builder && builder.getActiveFloor)
        ? builder.getActiveFloor()
        : floors[floors.length - 1];
      const targetSourceId = sourceFloorId || activeFloor.id;

      // Add next floor
      const newFloor = (builder && builder.addFloor)
        ? builder.addFloor()
        : null;

      if (!newFloor) return null;

      const state = store.getState();
      const deltaY = newFloor.elevation - activeFloor.elevation;

      // 1. Copy perimeter walls from source floor
      if (state.walls && state.walls.length > 0) {
        const sourceWalls = state.walls.filter(w => (w.floorId === targetSourceId) || (!w.floorId && targetSourceId === 'floor_1'));
        sourceWalls.forEach(w => {
          const copy = JSON.parse(JSON.stringify(w));
          copy.id = `wall_${newFloor.id}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          copy.floorId = newFloor.id;
          copy.floor = newFloor.index;
          copy['этаж'] = newFloor.index;
          if (copy.position) {
            copy.position.y += deltaY;
            if (copy['позиция']) copy['позиция'].y += deltaY;
          }
          state.walls.push(copy);
        });
      }

      // 2. Copy floor contours/slabs
      if (state.objects && state.objects.length > 0) {
        const sourceObjs = state.objects.filter(o =>
          (o.type === 'floor' || o.type === 'contour' || o.userData?.isContour) &&
          (o.floorId === targetSourceId || (!o.floorId && targetSourceId === 'floor_1'))
        );
        sourceObjs.forEach(o => {
          const copy = JSON.parse(JSON.stringify(o));
          copy.id = `floor_${newFloor.id}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          copy.floorId = newFloor.id;
          copy.floor = newFloor.index;
          copy['этаж'] = newFloor.index;
          if (copy.position) {
            copy.position.y += deltaY;
            if (copy['позиция']) copy['позиция'].y += deltaY;
          }
          state.objects.push(copy);
        });
      }

      // 3. Copy room definitions
      if (state.rooms && state.rooms.length > 0) {
        const sourceRooms = state.rooms.filter(r => (r.floorId === targetSourceId) || (!r.floorId && targetSourceId === 'floor_1'));
        sourceRooms.forEach(r => {
          const copy = JSON.parse(JSON.stringify(r));
          copy.id = `rm_${newFloor.id}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          copy.floorId = newFloor.id;
          copy.name = `${copy.name} (${newFloor.name})`;
          state.rooms.push(copy);
        });
      }

      store.saveState();
      store.recalculateEstimate();

      if (typeof window.rebuild3DArchitecture === 'function') window.rebuild3DArchitecture();
      if (typeof window.renderCADSheet === 'function') window.renderCADSheet();
      if (typeof window.updateAllEstimateDisplays === 'function') window.updateAllEstimateDisplays();
      if (typeof window.updateProjectPassportTable === 'function') window.updateProjectPassportTable();

      if (window.showToast) {
        window.showToast(`Контур скопирован на ${newFloor.name} (+${newFloor.elevation.toFixed(2)} м)`);
      }

      return newFloor;
    }
  }

  // Expose both class and global helper
  window.NexoraMultiStory = NexoraMultiStory;
  window.getFloorByAltitude = NexoraMultiStory.getFloorByAltitude;
  window.copyFloorUp = NexoraMultiStory.copyFloorUp;
})(typeof window !== 'undefined' ? window : global);
