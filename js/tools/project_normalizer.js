/**
 * Unified Project Normalizer for NEXORA HOME
 * Converts any millimeter areas (> 5000 m²) or dimensions (> 500 m) to meters.
 * Automatically runs during project loading / opening / importing / init.
 */
(function(global) {
  'use strict';

  function normalizeProjectData(proj) {
    if (!proj || typeof proj !== 'object') return proj;

    // 1. Normalize Rooms
    if (Array.isArray(proj.rooms)) {
      proj.rooms.forEach(r => {
        if (!r) return;
        // Check if area is in mm² (e.g. 61 690 000 instead of 61.7, or > 5000 m²)
        if (typeof r.area === 'number' && r.area > 5000) {
          // If w and d exist in mm (e.g. 11000 and 5600), recalculate in m²
          if (r.w && r.d && r.w > 500 && r.d > 500) {
            r.area = parseFloat(((r.w / 1000) * (r.d / 1000)).toFixed(2));
          } else {
            // Millimeters squared to square meters: divide by 1,000,000
            r.area = parseFloat((r.area / 1_000_000).toFixed(2));
          }
        }
        // Also check if w, d, h were mistakenly stored in meters or millimeters inconsistently
        // In NEXORA rooms, w and d are mm for CAD or meters for bounds:
        // if r.w > 500000 (e.g. 11 000 000 mm), it was multiplied by 1000
        if (typeof r.w === 'number' && r.w > 500_000) {
          r.w = Math.round(r.w / 1000);
        }
        if (typeof r.d === 'number' && r.d > 500_000) {
          r.d = Math.round(r.d / 1000);
        }
      });
    }

    // 2. Normalize Objects
    if (Array.isArray(proj.objects)) {
      proj.objects.forEach(obj => {
        if (!obj) return;
        // Floor object dimension checks: in 3D, length/width/height are in meters
        // If length > 500 m (e.g. 11000 or 11000000), normalize to meters
        if (typeof obj.length === 'number' && obj.length > 500) {
          while (obj.length > 500) {
            obj.length = obj.length / 1000;
          }
          obj.length = parseFloat(obj.length.toFixed(3));
          obj['длина'] = obj.length;
        }
        if (typeof obj.width === 'number' && obj.width > 500) {
          while (obj.width > 500) {
            obj.width = obj.width / 1000;
          }
          obj.width = parseFloat(obj.width.toFixed(3));
          obj['ширина'] = obj.width;
        }
        if (typeof obj.height === 'number' && obj.height > 500) {
          while (obj.height > 500) {
            obj.height = obj.height / 1000;
          }
          obj.height = parseFloat(obj.height.toFixed(3));
          obj['высота'] = obj.height;
        }
        if (typeof obj.thickness === 'number' && obj.thickness > 50) {
          while (obj.thickness > 50) {
            obj.thickness = obj.thickness / 1000;
          }
          obj.thickness = parseFloat(obj.thickness.toFixed(3));
          obj['толщина'] = obj.thickness;
        }
        if (typeof obj.area === 'number' && obj.area > 5000) {
          while (obj.area > 5000) {
            obj.area = obj.area / 1_000_000;
          }
          obj.area = parseFloat(obj.area.toFixed(2));
        }

        // Check points if polygon floor
        if (Array.isArray(obj.points)) {
          let pointsNeedScale = false;
          obj.points.forEach(p => {
            if (p && (Math.abs(p.x) > 500 || Math.abs(p.z) > 500)) pointsNeedScale = true;
          });
          if (pointsNeedScale) {
            obj.points.forEach(p => {
              if (p) {
                while (Math.abs(p.x) > 500) p.x /= 1000;
                while (Math.abs(p.z) > 500) p.z /= 1000;
              }
            });
          }
        }
      });
    }

    // 3. Normalize projectMeta totalArea
    if (proj.projectMeta && typeof proj.projectMeta.totalArea === 'number') {
      if (proj.projectMeta.totalArea > 5000) {
        proj.projectMeta.totalArea = parseFloat((proj.projectMeta.totalArea / 1_000_000).toFixed(2));
      }
    }

    return proj;
  }

  global.normalizeProjectData = normalizeProjectData;

  // If running in Node.js
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { normalizeProjectData };
  }
})(typeof window !== 'undefined' ? window : global);
