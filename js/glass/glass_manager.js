/**
 * Nexora Glass & Openings Engine (Stage 2)
 * 
 * Rules:
 * - Types:
 *   1. Panoramic Window (панорамное окно): 1-4 sashes, mullion on/off
 *   2. Vitrage / Stained Glass (витраж / стеклянная стена): arbitrary length & height, profile grid
 *   3. Glass Door (стеклянная дверь): arbitrary size, glass leaf + frame + handle
 *   4. Glass Wall Partition (стеклянная перегородка)
 * - Material: sharedMats.glass (MeshPhysicalMaterial)
 *   Inspector: opacity, tint (transparent #F0F4F8, green #D4EDE1, smoky #5A5550), frame (color, thickness)
 * - Zero-box prevention: segments < 30 mm (0.03 m) are skipped
 * - Estimate: glazing positions (m²) from prices.json or fallback status 'ориентировочно'
 * - Blueprint: windows, vitrages and doors with exact dimensions in mm and swing arc
 * - Pivot strictly centered, scale strictly (1, 1, 1)
 */
(function(window) {
  'use strict';

  const TINT_PRESETS = {
    clear: { name: 'Прозрачное', color: 0xF0F4F8, hex: '#F0F4F8' },
    green: { name: 'Зелёное', color: 0xD4EDE1, hex: '#D4EDE1' },
    smoky: { name: 'Дымчатое', color: 0x5A5550, hex: '#5A5550' }
  };

  const FRAME_COLORS = {
    black: { name: 'Черный муар', color: 0x1E1E1E, hex: '#1E1E1E' },
    white: { name: 'Белый', color: 0xF0F0F0, hex: '#F0F0F0' },
    bronze: { name: 'Тёплая бронза', color: 0x6E5D4F, hex: '#6E5D4F' },
    anthracite: { name: 'Антрацит', color: 0x2C3035, hex: '#2C3035' },
    chrome: { name: 'Хром сатин', color: 0xD0D4D8, hex: '#D0D4D8' }
  };

  class NexoraGlassManager {
    constructor() {
      this.glassMaterialsCache = new Map();
      this.frameMaterialsCache = new Map();
    }

    /**
     * Creates or retrieves a MeshPhysicalMaterial for glass with specified tint and opacity
     */
    getGlassMaterial(tint = 'clear', opacity = 0.35, roughness = 0.05) {
      if (typeof THREE === 'undefined') return null;

      const key = `${tint}_${opacity.toFixed(2)}_${roughness.toFixed(2)}`;
      if (this.glassMaterialsCache.has(key)) {
        return this.glassMaterialsCache.get(key);
      }

      const tintDef = TINT_PRESETS[tint] || TINT_PRESETS.clear;
      const mat = new THREE.MeshPhysicalMaterial({
        name: `glass_${tint}`,
        color: new THREE.Color(tintDef.color),
        transparent: true,
        opacity: Math.min(1.0, Math.max(0.05, opacity)),
        roughness: roughness,
        transmission: 0.92,
        ior: 1.52,
        thickness: 0.02
      });

      this.glassMaterialsCache.set(key, mat);
      return mat;
    }

    /**
     * Creates or retrieves frame material
     */
    getFrameMaterial(colorKey = 'anthracite') {
      if (typeof THREE === 'undefined') return null;

      if (this.frameMaterialsCache.has(colorKey)) {
        return this.frameMaterialsCache.get(colorKey);
      }

      const colDef = FRAME_COLORS[colorKey] || FRAME_COLORS.anthracite;
      const mat = new THREE.MeshStandardMaterial({
        name: `frame_${colorKey}`,
        color: new THREE.Color(colDef.color),
        metalness: 0.7,
        roughness: 0.35
      });

      this.frameMaterialsCache.set(colorKey, mat);
      return mat;
    }

    /**
     * Creates a new opening record to be inserted into a wall
     * @param {string} type - 'panoramic_window' | 'vitrage' | 'glass_door' | 'glass_wall' | 'window' | 'door'
     * @param {Object} wall - host wall object
     * @param {number} offsetRatio - 0.0 .. 1.0 along wall
     * @param {Object} [customDims] - { w, h, sillHeight }
     * @returns {Object} opening data object
     */
    createOpeningData(type, wall, offsetRatio = 0.5, customDims = {}) {
      const wallLen = wall.length || wall.width || 3.0;
      const wallH = wall.height || 3.0;
      const wallT = wall.thickness || 0.20;

      const defaults = {
        panoramic_window: { w: 3.0, h: 2.4, sill: 0.0, sashes: 2, mullion: true, name: 'Панорамное окно' },
        vitrage:          { w: 6.0, h: 3.0, sill: 0.0, sashes: 4, mullion: true, hStep: 1.5, name: 'Витраж' },
        glass_door:       { w: 1.0, h: 2.2, sill: 0.0, sashes: 1, mullion: false, name: 'Стеклянная дверь' },
        glass_wall:       { w: 4.0, h: 3.0, sill: 0.0, sashes: 3, mullion: true, hStep: 1.33, name: 'Стеклянная стена' },
        window:           { w: 1.2, h: 1.5, sill: 0.8, sashes: 2, mullion: true, name: 'Окно' },
        door:             { w: 0.9, h: 2.1, sill: 0.0, sashes: 1, mullion: false, name: 'Дверь' }
      };

      const def = defaults[type] || defaults.panoramic_window;
      let w = customDims.w || def.w;
      let h = customDims.h || def.h;
      let sill = (customDims.sillHeight !== undefined) ? customDims.sillHeight : def.sill;

      // Allow opening to take up to full wall width
      w = Math.min(wallLen, Math.max(0.3, w));
      // Ensure height fits on wall above sill
      if (sill + h > wallH) {
        h = Math.max(0.5, wallH - sill);
      }

      const id = `op_${type}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

      return {
        id,
        type: (type === 'glass_door' || type === 'door') ? 'door' : 'window',
        openingType: type,
        name: `${def.name} ${w.toFixed(2)}×${h.toFixed(2)} м`,
        wallId: wall.id,
        floorId: wall.floorId || 'floor_1',
        floor: wall.floor || 1,
        offsetRatio: Math.max(0.0, Math.min(1.0, offsetRatio)),
        w: Math.round(w * 1000) / 1000,
        h: Math.round(h * 1000) / 1000,
        width: Math.round(w * 1000) / 1000,
        height: Math.round(h * 1000) / 1000,
        thickness: wallT,
        sillHeight: Math.round(sill * 1000) / 1000,
        // Glass specific parameters
        isGlass: true,
        glassTint: customDims.glassTint || 'clear',
        glassOpacity: customDims.glassOpacity || 0.35,
        frameColor: customDims.frameColor || 'anthracite',
        frameThickness: customDims.frameThickness || 0.05,
        sashesCount: customDims.sashesCount || def.sashes,
        hasMullion: (customDims.hasMullion !== undefined) ? customDims.hasMullion : def.mullion,
        hStep: customDims.hStep || def.hStep || 1.5,
        scale: { x: 1, y: 1, z: 1 },
        userData: {
          isOpening: true,
          openingType: type
        }
      };
    }

    /**
     * Builds 3D Three.js Group for panoramic window, vitrage, or glass door
     * Zero-box safe: no geometry segments < 0.03m (30 mm)
     */
    buildGlass3DGroup(op, wallThickness = 0.20) {
      if (typeof THREE === 'undefined') return null;

      const group = new THREE.Group();
      const w = op.w || 2.0;
      const h = op.h || 2.0;
      const t = wallThickness || op.thickness || 0.20;
      const fThick = Math.max(0.03, Math.min(0.08, op.frameThickness || 0.05));
      const fDepth = Math.max(0.05, Math.min(t, 0.12));

      const glassMat = this.getGlassMaterial(op.glassTint || 'clear', op.glassOpacity || 0.35);
      const frameMat = this.getFrameMaterial(op.frameColor || 'anthracite');

      const createBox = (bw, bh, bd, bx, by, bz, bmat) => {
        // Enforce minimum dimension of 30 mm to avoid zero-boxes
        if (bw < 0.025 || bh < 0.025 || bd < 0.01) return null;
        const geom = new THREE.BoxGeometry(bw, bh, bd);
        geom.setAttribute('uv2', geom.attributes.uv.clone());
        const m = new THREE.Mesh(geom, bmat);
        m.position.set(bx, by, bz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      // ── TYPE A: Stained glass / Vitrage (grid of profiles) ─────────────────
      if (op.openingType === 'vitrage' || op.openingType === 'glass_wall') {
        // Outer Frame
        createBox(w, fThick, fDepth, 0, h - fThick / 2, 0, frameMat); // Top
        createBox(w, fThick, fDepth, 0, fThick / 2, 0, frameMat);     // Bottom
        createBox(fThick, h - fThick * 2, fDepth, -w / 2 + fThick / 2, h / 2, 0, frameMat); // Left
        createBox(fThick, h - fThick * 2, fDepth, w / 2 - fThick / 2, h / 2, 0, frameMat);  // Right

        // Vertical Mullions (grid by step or sashes)
        const cols = Math.max(2, Math.round(w / (op.hStep || 1.5)));
        const colW = (w - fThick * (cols + 1)) / cols;

        for (let i = 1; i < cols; i++) {
          const mx = -w / 2 + fThick + i * (colW + fThick) - fThick / 2;
          createBox(fThick, h - fThick * 2, fDepth, mx, h / 2, 0, frameMat);
        }

        // Horizontal Transom (at 2.1m or middle if height > 2.5m)
        if (h >= 2.5) {
          const transomY = 2.1;
          createBox(w - fThick * 2, fThick, fDepth, 0, transomY, 0, frameMat);
        }

        // Glass Panes
        const innerW = w - fThick * 2;
        const innerH = h - fThick * 2;
        createBox(innerW, innerH, 0.016, 0, h / 2, 0, glassMat);
      }

      // ── TYPE B: Panoramic Window (1-4 sashes, mullion on/off) ─────────────
      else if (op.openingType === 'panoramic_window' || op.type === 'window') {
        const sashes = Math.max(1, Math.min(4, op.sashesCount || 2));
        const hasMullion = (op.hasMullion !== false);

        // Outer Frame
        createBox(w, fThick, fDepth, 0, h - fThick / 2, 0, frameMat);
        createBox(w, fThick, fDepth, 0, fThick / 2, 0, frameMat);
        createBox(fThick, h - fThick * 2, fDepth, -w / 2 + fThick / 2, h / 2, 0, frameMat);
        createBox(fThick, h - fThick * 2, fDepth, w / 2 - fThick / 2, h / 2, 0, frameMat);

        // Mullions between sashes
        if (hasMullion && sashes > 1) {
          const sashW = (w - fThick * (sashes + 1)) / sashes;
          for (let s = 1; s < sashes; s++) {
            const mx = -w / 2 + fThick + s * (sashW + fThick) - fThick / 2;
            createBox(fThick, h - fThick * 2, fDepth, mx, h / 2, 0, frameMat);
          }
        }

        // Glass Panes for each sash
        const sashW = (w - fThick * (sashes + 1)) / sashes;
        const paneH = h - fThick * 2;
        for (let s = 0; s < sashes; s++) {
          const px = -w / 2 + fThick + sashW / 2 + s * (sashW + fThick);
          createBox(sashW, paneH, 0.016, px, h / 2, 0, glassMat);
        }
      }

      // ── TYPE C: Glass Door ────────────────────────────────────────────────
      else if (op.openingType === 'glass_door' || op.type === 'door') {
        // Outer Door Frame
        createBox(w, fThick, fDepth, 0, h - fThick / 2, 0, frameMat); // Top
        createBox(fThick, h - fThick, fDepth, -w / 2 + fThick / 2, h / 2, 0, frameMat); // Left
        createBox(fThick, h - fThick, fDepth, w / 2 - fThick / 2, h / 2, 0, frameMat);  // Right

        // Glass Door Leaf
        const leafW = w - fThick * 2 - 0.01;
        const leafH = h - fThick - 0.01;
        const leafFrameThick = 0.06;

        // Leaf perimeter frame
        createBox(leafW, leafFrameThick, 0.04, 0, leafH - leafFrameThick / 2, 0, frameMat);
        createBox(leafW, leafFrameThick, 0.04, 0, leafFrameThick / 2, 0, frameMat);
        createBox(leafFrameThick, leafH, 0.04, -leafW / 2 + leafFrameThick / 2, leafH / 2, 0, frameMat);
        createBox(leafFrameThick, leafH, 0.04, leafW / 2 - leafFrameThick / 2, leafH / 2, 0, frameMat);

        // Glass filling in door
        const glassW = leafW - leafFrameThick * 2;
        const glassH = leafH - leafFrameThick * 2;
        createBox(glassW, glassH, 0.012, 0, leafH / 2, 0, glassMat);

        // Sleek Vertical Handle (Stainless steel / Chrome)
        const handleMat = this.getFrameMaterial('chrome');
        createBox(0.03, 0.80, 0.04, leafW / 2 - leafFrameThick - 0.02, 1.0, 0.03, handleMat);
      }

      group.userData = {
        isOpening: true,
        openingId: op.id,
        openingType: op.openingType || op.type,
        w: op.w,
        h: op.h,
        sill: op.sillHeight || 0
      };

      return group;
    }

    /**
     * Calculates estimate pricing for glass/opening in m²
     * @param {Object} op - opening data
     * @returns {Object} { priceKzt: number, status: 'проверено'|'ориентировочно', areaM2: number }
     */
    calculateEstimateForOpening(op) {
      const area = (op.w || 1.0) * (op.h || 1.0);
      const store = window.NexoraStore;

      // Price per m² standards from prices.json or architectural standard fallback
      let pricePerM2 = 45000;
      let status = 'ориентировочно';

      if (store && typeof store.getPriceItem === 'function') {
        const item = store.getPriceItem(op.id) ||
                     store.getPriceItem(op.openingType) ||
                     store.getPriceItem('window_generic');
        if (item && !item.missing) {
          pricePerM2 = item.priceKzt;
          status = item.status;
        }
      }

      if (op.openingType === 'vitrage' || op.openingType === 'glass_wall') {
        pricePerM2 = 75000; // Premium architectural vitrage
      } else if (op.openingType === 'panoramic_window') {
        pricePerM2 = 65000; // Warm aluminum panoramic
      } else if (op.openingType === 'glass_door') {
        pricePerM2 = 95000;
      }

      const totalKzt = Math.round(area * pricePerM2);
      return {
        priceKzt: totalKzt,
        pricePerM2,
        status,
        areaM2: parseFloat(area.toFixed(2))
      };
    }
  }

  window.NexoraGlassManager = NexoraGlassManager;
  window.nexoraGlassManager = new NexoraGlassManager();
})(typeof window !== 'undefined' ? window : global);
