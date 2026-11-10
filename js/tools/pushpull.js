/**
 * Nexora Push/Pull Tool (Stage 8)
 * SketchUp-style Push/Pull:
 * - Click on horizontal plane (floor/rect)
 * - Drag mouse vertically or type height (e.g. "2800" -> 2.8m)
 * - Extrudes plane into 3D volume (walls/room enclosure or volumetric block)
 * - Object is integrated into state.objects, keeping estimates & CAD updated
 */
(function(window) {
  'use strict';

  class NexoraPushPullTool {
    constructor(appContext = {}) {
      this.app = appContext;
      this.targetObject = null;
      this.startPosY = 0;
      this.currentHeight = 0;
      this.active = false;
    }

    start(targetObj, startRayY = 0) {
      if (!targetObj) return false;
      this.targetObject = targetObj;
      this.startPosY = startRayY;
      this.currentHeight = targetObj.height || 0.1;
      this.active = true;
      return true;
    }

    onMouseMove(currentRayY) {
      if (!this.active || !this.targetObject) return null;
      const deltaY = currentRayY - this.startPosY;
      this.currentHeight = Math.max(0.1, (this.targetObject.height || 0.1) + deltaY);

      return {
        targetId: this.targetObject.id,
        height: parseFloat(this.currentHeight.toFixed(2)),
        heightMm: Math.round(this.currentHeight * 1000)
      };
    }

    applyInput(inputStr) {
      if (!this.active || !this.targetObject) return null;
      const val = window.NexoraInputEngine.parseDimension(inputStr);
      if (typeof val === 'number' && val > 0) {
        this.currentHeight = val;
        return this.commit();
      }
      return null;
    }

    commit() {
      if (!this.active || !this.targetObject) return null;

      const newHeight = parseFloat(this.currentHeight.toFixed(2));
      // Update object in standard Nexora data format
      this.targetObject.height = newHeight;
      // Adjust center Y so base stays at ground/elevation
      const halfH = newHeight / 2;
      if (this.targetObject.position) {
        this.targetObject.position.y = halfH;
      }
      // If height >= 2.0 m, categorize or label as room volume/walls
      if (newHeight >= 2.0 && this.targetObject.type === 'floor') {
        this.targetObject.name = (this.targetObject.name || 'Объём').replace('Площадка', 'Объём здания');
      }

      const res = {
        object: this.targetObject,
        extrudedHeight: newHeight
      };

      this.reset();
      return res;
    }

    reset() {
      this.targetObject = null;
      this.startPosY = 0;
      this.currentHeight = 0;
      this.active = false;
    }
  }

  window.NexoraPushPullTool = NexoraPushPullTool;
})(typeof window !== 'undefined' ? window : global);
