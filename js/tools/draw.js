/**
 * Nexora Rectangle Drawing Tool (Stage 8)
 * SketchUp-style rectangle tool on floor plane (XZ):
 * - Click 1: origin corner
 * - Move: shows live preview & cursor dimension badge
 * - Click 2 or Enter with typed dimensions (e.g. "3500; 4000"): creates standard state object
 * - Creates standard floor or wall boundary object into state.objects
 */
(function(window) {
  'use strict';

  class NexoraRectangleTool {
    constructor(appContext = {}) {
      this.app = appContext;
      this.snapEngine = (window.NexoraSnapEngine) ? new window.NexoraSnapEngine() : null;
      this.origin = null;
      this.current = null;
      this.active = false;
      this.previewCallback = null;
      this.completeCallback = null;
    }

    start(originPt) {
      this.origin = { x: originPt.x, z: originPt.z };
      this.current = { x: originPt.x, z: originPt.z };
      this.active = true;
    }

    onMouseMove(pt, referencePoints = []) {
      if (!this.active || !this.origin) return null;
      let targetPt = pt;
      if (this.snapEngine) {
        const snapRes = this.snapEngine.snap(pt, referencePoints, this.origin);
        targetPt = snapRes.point;
      }
      this.current = targetPt;

      const width = Math.abs(this.current.x - this.origin.x);
      const length = Math.abs(this.current.z - this.origin.z);

      const preview = {
        origin: this.origin,
        current: this.current,
        minX: Math.min(this.origin.x, this.current.x),
        maxX: Math.max(this.origin.x, this.current.x),
        minZ: Math.min(this.origin.z, this.current.z),
        maxZ: Math.max(this.origin.z, this.current.z),
        width,
        length,
        area: parseFloat((width * length).toFixed(2))
      };

      if (this.previewCallback) this.previewCallback(preview);
      return preview;
    }

    applyInput(inputStr) {
      if (!this.active || !this.origin) return null;
      const parsed = window.NexoraInputEngine.parseDimension(inputStr);
      if (!parsed) return null;

      let w = 0, l = 0;
      if (typeof parsed === 'object') {
        w = parsed.width;
        l = parsed.length;
      } else {
        w = parsed;
        l = parsed;
      }

      const signX = (this.current && this.current.x < this.origin.x) ? -1 : 1;
      const signZ = (this.current && this.current.z < this.origin.z) ? -1 : 1;

      this.current = {
        x: this.origin.x + signX * w,
        z: this.origin.z + signZ * l
      };

      return this.commit();
    }

    commit() {
      if (!this.active || !this.origin || !this.current) return null;

      const minX = Math.min(this.origin.x, this.current.x);
      const maxX = Math.max(this.origin.x, this.current.x);
      const minZ = Math.min(this.origin.z, this.current.z);
      const maxZ = Math.max(this.origin.z, this.current.z);
      const width = maxX - minX;
      const length = maxZ - minZ;

      if (width < 0.05 || length < 0.05) {
        this.reset();
        return null;
      }

      // Generate a standard Nexora project object (type: 'floor' or room base)
      const rectObj = {
        id: 'rect_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        type: 'floor',
        name: `Площадка ${width.toFixed(2)}×${length.toFixed(2)} м`,
        length: width,
        width: length,
        height: 0.1,
        position: {
          x: minX + width / 2,
          y: 0.05,
          z: minZ + length / 2
        },
        userData: {
          drawTool: 'rectangle',
          area: parseFloat((width * length).toFixed(2))
        }
      };

      if (this.completeCallback) this.completeCallback(rectObj);
      this.reset();
      return rectObj;
    }

    reset() {
      this.origin = null;
      this.current = null;
      this.active = false;
    }
  }

  window.NexoraRectangleTool = NexoraRectangleTool;
})(typeof window !== 'undefined' ? window : global);
