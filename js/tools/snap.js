/**
 * Nexora Snapping Engine (SketchUp-Style Snapping)
 * Snaps cursor coordinates to endpoints, midpoints, grid points, and axes.
 * Supports visual feedback with colored axes (Red X, Green Z) and point markers.
 */
(function(window) {
  'use strict';

  class NexoraSnapEngine {
    constructor(options = {}) {
      this.snapRadius = options.snapRadius || 0.35; // meters
      this.gridSize = options.gridSize || 0.05;      // 50 mm default grid
      this.activeSnap = null;
    }

    /**
     * Extracts reference snap points (endpoints, midpoints) from current project state
     * @param {Object} state - NexoraStore state
     * @param {string} [activeFloorId] - optional filter by floor
     * @returns {Array} array of { x, z, type: 'endpoint'|'midpoint', sourceId: string }
     */
    extractReferencePoints(state, activeFloorId = null) {
      if (!state) return [];
      const refs = [];

      // 1. From walls
      (state.walls || []).forEach(w => {
        if (activeFloorId && w.floorId && w.floorId !== activeFloorId) return;
        const x1 = (typeof w.x1 === 'number') ? w.x1 : (w.start ? w.start.x : 0);
        const z1 = (typeof w.y1 === 'number') ? w.y1 : (w.start ? (w.start.z ?? w.start.y) : 0);
        const x2 = (typeof w.x2 === 'number') ? w.x2 : (w.end ? w.end.x : 0);
        const z2 = (typeof w.y2 === 'number') ? w.y2 : (w.end ? (w.end.z ?? w.end.y) : 0);

        refs.push({ x: x1, z: z1, type: 'endpoint', sourceId: w.id });
        refs.push({ x: x2, z: z2, type: 'endpoint', sourceId: w.id });
        refs.push({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, type: 'midpoint', sourceId: w.id });
      });

      // 2. From objects (floors, contours, boxes)
      (state.objects || []).forEach(obj => {
        if (activeFloorId && obj.floorId && obj.floorId !== activeFloorId) return;
        if (obj.points && Array.isArray(obj.points)) {
          obj.points.forEach((pt, idx) => {
            refs.push({ x: pt.x, z: pt.z, type: 'endpoint', sourceId: obj.id });
            const next = obj.points[(idx + 1) % obj.points.length];
            if (next) {
              refs.push({ x: (pt.x + next.x) / 2, z: (pt.z + next.z) / 2, type: 'midpoint', sourceId: obj.id });
            }
          });
        } else if (obj.position) {
          const w = obj.width || obj.length || 1.0;
          const d = obj.thickness || obj.depth || obj.length || 1.0;
          const hw = w / 2, hd = d / 2;
          const cx = obj.position.x, cz = obj.position.z;
          refs.push({ x: cx - hw, z: cz - hd, type: 'endpoint', sourceId: obj.id });
          refs.push({ x: cx + hw, z: cz - hd, type: 'endpoint', sourceId: obj.id });
          refs.push({ x: cx + hw, z: cz + hd, type: 'endpoint', sourceId: obj.id });
          refs.push({ x: cx - hw, z: cz + hd, type: 'endpoint', sourceId: obj.id });
          refs.push({ x: cx, z: cz, type: 'midpoint', sourceId: obj.id });
        }
      });

      return refs;
    }

    /**
     * Finds the closest snap point from scene points, walls, axes or grid
     * @param {Object} pt - {x, z} candidate world position
     * @param {Array} referencePoints - array of {x, z, type: 'endpoint'|'midpoint'}
     * @param {Object} [originPt] - optional starting point for axis alignment {x, z}
     * @returns {Object} snap result with point, type, label, axisColor
     */
    snap(pt, referencePoints = [], originPt = null) {
      if (!pt) return { point: { x: 0, z: 0 }, type: 'none', label: '', axisColor: null };

      let bestDist = this.snapRadius;
      let bestResult = null;

      // 1. Snapping to Endpoints / Midpoints (highest priority)
      for (const ref of referencePoints) {
        const dx = pt.x - ref.x;
        const dz = pt.z - ref.z;
        const dist = Math.hypot(dx, dz);
        if (dist < bestDist) {
          bestDist = dist;
          bestResult = {
            point: { x: ref.x, z: ref.z },
            type: ref.type || 'endpoint',
            label: ref.type === 'midpoint' ? 'Середина' : 'Конечная точка',
            color: ref.type === 'midpoint' ? '#00FFFF' : '#00FF00',
            axisColor: null
          };
        }
      }
      if (bestResult) {
        this.activeSnap = bestResult;
        return bestResult;
      }

      // 2. Axis snapping if originPt provided (SketchUp Red = X, Green = Z)
      if (originPt) {
        const dx = Math.abs(pt.x - originPt.x);
        const dz = Math.abs(pt.z - originPt.z);

        // Snap along Z axis (X matches origin -> green line parallel to Z)
        if (dx < this.snapRadius) {
          this.activeSnap = {
            point: { x: originPt.x, z: pt.z },
            type: 'axis',
            axis: 'z',
            label: 'По оси Z (Зелёная ось)',
            color: '#22C55E',
            axisColor: '#22C55E'
          };
          return this.activeSnap;
        }

        // Snap along X axis (Z matches origin -> red line parallel to X)
        if (dz < this.snapRadius) {
          this.activeSnap = {
            point: { x: pt.x, z: originPt.z },
            type: 'axis',
            axis: 'x',
            label: 'По оси X (Красная ось)',
            color: '#EF4444',
            axisColor: '#EF4444'
          };
          return this.activeSnap;
        }
      }

      // 3. 50 mm Grid snap fallback
      const gx = Math.round(pt.x / this.gridSize) * this.gridSize;
      const gz = Math.round(pt.z / this.gridSize) * this.gridSize;
      const distGrid = Math.hypot(pt.x - gx, pt.z - gz);
      if (distGrid < this.snapRadius * 0.4) {
        this.activeSnap = {
          point: { x: Math.round(gx * 1000) / 1000, z: Math.round(gz * 1000) / 1000 },
          type: 'grid',
          label: 'Сетка 50 мм',
          color: '#94A3B8',
          axisColor: null
        };
        return this.activeSnap;
      }

      this.activeSnap = {
        point: { x: Math.round(pt.x * 1000) / 1000, z: Math.round(pt.z * 1000) / 1000 },
        type: 'none',
        label: '',
        axisColor: null
      };
      return this.activeSnap;
    }
  }

  window.NexoraSnapEngine = NexoraSnapEngine;
})(typeof window !== 'undefined' ? window : global);
