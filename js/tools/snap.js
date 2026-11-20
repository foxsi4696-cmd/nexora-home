/**
 * Nexora Snapping Engine (Stage 8)
 * Snaps cursor coordinates to endpoints, midpoints, grid points, and axes.
 */
(function(window) {
  'use strict';

  class NexoraSnapEngine {
    constructor(options = {}) {
      this.snapRadius = options.snapRadius || 0.35; // meters
      this.gridSize = options.gridSize || 0.5;      // 0.5m grid
      this.activeSnap = null;
    }

    /**
     * Finds the closest snap point from scene points, walls, or grid
     * @param {Object} pt - {x, z} candidate world position
     * @param {Array} referencePoints - array of {x, z, type: 'endpoint'|'midpoint'}
     * @param {Object} [originPt] - optional starting point for axis alignment {x, z}
     * @returns {Object} { point: {x, z}, type: 'endpoint'|'midpoint'|'axis'|'grid'|'none', label: string }
     */
    snap(pt, referencePoints = [], originPt = null) {
      if (!pt) return { point: { x: 0, z: 0 }, type: 'none', label: '' };

      let bestDist = this.snapRadius;
      let bestResult = null;

      // 1. Snapping to Endpoints / Midpoints
      for (const ref of referencePoints) {
        const dx = pt.x - ref.x;
        const dz = pt.z - ref.z;
        const dist = Math.hypot(dx, dz);
        if (dist < bestDist) {
          bestDist = dist;
          bestResult = {
            point: { x: ref.x, z: ref.z },
            type: ref.type || 'endpoint',
            label: ref.type === 'midpoint' ? 'Середина' : 'Конечная точка'
          };
        }
      }
      if (bestResult) {
        this.activeSnap = bestResult;
        return bestResult;
      }

      // 2. Axis snapping if originPt provided (SketchUp red/green axes)
      if (originPt) {
        const dx = Math.abs(pt.x - originPt.x);
        const dz = Math.abs(pt.z - originPt.z);
        if (dx < this.snapRadius) {
          this.activeSnap = {
            point: { x: originPt.x, z: pt.z },
            type: 'axis',
            label: 'По оси Z (Зелёная ось)'
          };
          return this.activeSnap;
        }
        if (dz < this.snapRadius) {
          this.activeSnap = {
            point: { x: pt.x, z: originPt.z },
            type: 'axis',
            label: 'По оси X (Красная ось)'
          };
          return this.activeSnap;
        }
      }

      // 3. Grid snap fallback (optional)
      const gx = Math.round(pt.x / this.gridSize) * this.gridSize;
      const gz = Math.round(pt.z / this.gridSize) * this.gridSize;
      const distGrid = Math.hypot(pt.x - gx, pt.z - gz);
      if (distGrid < this.snapRadius * 0.5) {
        this.activeSnap = {
          point: { x: gx, z: gz },
          type: 'grid',
          label: 'Сетка'
        };
        return this.activeSnap;
      }

      this.activeSnap = {
        point: { x: pt.x, z: pt.z },
        type: 'none',
        label: ''
      };
      return this.activeSnap;
    }
  }

  window.NexoraSnapEngine = NexoraSnapEngine;
})(typeof window !== 'undefined' ? window : global);
