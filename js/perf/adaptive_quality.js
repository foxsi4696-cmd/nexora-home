/**
 * Nexora Adaptive Quality & Render-on-Demand System (Stage 4)
 * 
 * Features:
 * - Render-on-demand: only renders when scene changes (saves GPU on idle)
 * - pixelRatio cap: max 1.5 (1.0 on weak GPU)
 * - Adaptive quality: drops quality if FPS < 20 for 3s
 * - Quality button: Auto / Low / Medium / High
 * - Profile info: draw calls, triangles, lights, shadow size, pixelRatio
 */
(function(window) {
  'use strict';

  let renderer = null;
  let scene = null;
  let camera = null;
  let controls = null;

  // ─── RENDER-ON-DEMAND ─────────────────────────────────────────────────────
  let _renderFrames = 60; // Render at start
  let _renderTimeout = null;

  function requestRender() {
    _renderFrames = Math.max(_renderFrames, 5);
  }
  window.requestRender = requestRender;

  function requestRenderFor(ms) {
    _renderFrames = Math.max(_renderFrames, Math.ceil(ms / 16));
  }
  window.requestRenderFor = requestRenderFor;

  function shouldRender() {
    if (window.isTransitioningCamera) return true;
    if (typeof TWEEN !== 'undefined' && TWEEN.getAll && TWEEN.getAll().length > 0) return true;
    if (_renderFrames > 0) {
      _renderFrames--;
      return true;
    }
    return false;
  }
  window.shouldRender = shouldRender;

  // ─── QUALITY LEVELS ───────────────────────────────────────────────────────
  const QUALITY_LEVELS = {
    low:    { pixelRatio: 1.0,  shadowMapSize: 512 },
    medium: { pixelRatio: 1.25, shadowMapSize: 1024 },
    high:   { pixelRatio: 1.5,  shadowMapSize: 1024 },
  };

  let currentQualityMode = 'auto'; // 'auto' | 'low' | 'medium' | 'high'
  let currentQualityLevel = 'high';

  // FPS monitoring for adaptive quality
  let _fpsHistory = [];
  let _lastFpsTime = performance.now();
  let _frameCount = 0;
  let _lowFpsStart = null;
  const LOW_FPS_THRESHOLD = 20;
  const LOW_FPS_DURATION = 3000; // ms

  const QUALITY_STEPS = ['high', 'medium', 'low'];

  function detectWeakGPU() {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return true;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const rnd = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
        if (/swiftshader|llvmpipe|softpipe|microsoft basic render/i.test(rnd)) return true;
      }
    } catch(e) {}
    return false;
  }

  function applyQualityLevel(level) {
    if (!renderer) return;
    const q = QUALITY_LEVELS[level];
    if (!q) return;
    currentQualityLevel = level;

    const isWeak = detectWeakGPU();
    const targetPixelRatio = isWeak ? 1.0 : q.pixelRatio;
    renderer.setPixelRatio(targetPixelRatio);

    // Update shadow map size for main directional light
    if (scene) {
      scene.traverse(obj => {
        if (obj.isDirectionalLight && obj.castShadow) {
          obj.shadow.mapSize.width = q.shadowMapSize;
          obj.shadow.mapSize.height = q.shadowMapSize;
          if (obj.shadow.map) {
            obj.shadow.map.dispose();
            obj.shadow.map = null;
          }
        }
      });
    }

    requestRender();
    updateQualityButton();
    console.log(`[Perf] Quality level applied: ${level}, pixelRatio: ${targetPixelRatio}`);
  }
  window.applyQualityLevel = applyQualityLevel;

  function setQualityMode(mode) {
    currentQualityMode = mode;
    if (mode !== 'auto') {
      applyQualityLevel(mode);
    } else {
      currentQualityLevel = 'high';
      applyQualityLevel('high');
    }
    updateQualityButton();
  }
  window.setQualityMode = setQualityMode;

  function cycleQualityMode() {
    const modes = ['auto', 'low', 'medium', 'high'];
    const idx = modes.indexOf(currentQualityMode);
    setQualityMode(modes[(idx + 1) % modes.length]);
  }
  window.cycleQualityMode = cycleQualityMode;

  function updateQualityButton() {
    const labels = {
      auto: 'Качество: Авто',
      low: 'Качество: Низкое',
      medium: 'Качество: Среднее',
      high: 'Качество: Высокое'
    };
    const text = labels[currentQualityMode] || 'Качество';

    const mobLabel = document.getElementById('quality-toggle-label');
    if (mobLabel) mobLabel.textContent = text;
    const deskLabel = document.getElementById('desktop-quality-label');
    if (deskLabel) deskLabel.textContent = text;
  }

  // ─── FPS TRACKER & ADAPTIVE QUALITY ──────────────────────────────────────
  function tickFPS(now) {
    _frameCount++;
    if (now - _lastFpsTime >= 1000) {
      const fps = _frameCount;
      _frameCount = 0;
      _lastFpsTime = now;
      _fpsHistory.push(fps);
      if (_fpsHistory.length > 5) _fpsHistory.shift();

      if (currentQualityMode === 'auto') {
        const avgFps = _fpsHistory.reduce((a,b) => a+b, 0) / _fpsHistory.length;
        if (avgFps < LOW_FPS_THRESHOLD) {
          if (!_lowFpsStart) {
            _lowFpsStart = now;
          } else if (now - _lowFpsStart >= LOW_FPS_DURATION) {
            const qi = QUALITY_STEPS.indexOf(currentQualityLevel);
            if (qi < QUALITY_STEPS.length - 1) {
              const nextLevel = QUALITY_STEPS[qi + 1];
              console.warn(`[Perf] Low FPS (${avgFps.toFixed(1)} < ${LOW_FPS_THRESHOLD}) for 3s -> Downgrading to ${nextLevel}`);
              applyQualityLevel(nextLevel);
              _lowFpsStart = null;
              _fpsHistory = [];
            }
          }
        } else {
          _lowFpsStart = null;
        }
      }
    }
  }
  window.tickFPS = tickFPS;

  // ─── PROFILE / DIAGNOSTICS ────────────────────────────────────────────────
  function getSceneProfile() {
    if (!renderer || !scene) return null;
    const info = renderer.info;
    const pr = renderer.getPixelRatio();

    let lightCount = 0;
    let shadowLightCount = 0;
    let shadowMapSize = 0;
    scene.traverse(obj => {
      if (obj.isLight) {
        lightCount++;
        if (obj.castShadow) {
          shadowLightCount++;
          if (obj.shadow && obj.shadow.mapSize) {
            shadowMapSize = Math.max(shadowMapSize, obj.shadow.mapSize.width);
          }
        }
      }
    });

    return {
      drawCalls: info.render ? info.render.calls : 0,
      triangles: info.render ? info.render.triangles : 0,
      lights: lightCount,
      shadowLights: shadowLightCount,
      shadowMapSize: shadowMapSize,
      pixelRatio: pr,
      qualityLevel: currentQualityLevel,
      qualityMode: currentQualityMode,
    };
  }
  window.getSceneProfile = getSceneProfile;

  // ─── INIT ─────────────────────────────────────────────────────────────────
  function initAdaptiveQuality(ren, scn, cam, ctrl) {
    renderer = ren;
    scene = scn;
    camera = cam;
    controls = ctrl;

    const isWeak = detectWeakGPU();
    const initPixelRatio = isWeak ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(initPixelRatio);

    if (controls) {
      controls.addEventListener('change', () => requestRender());
      controls.addEventListener('start', () => requestRender());
    }

    // Window interaction events trigger render
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart', 'touchmove'].forEach(evt => {
      window.addEventListener(evt, () => requestRender(), { passive: true });
    });

    updateQualityButton();
    requestRender();
  }
  window.initAdaptiveQuality = initAdaptiveQuality;

  window.NexoraAdaptiveQuality = {
    init: initAdaptiveQuality,
    requestRender,
    requestRenderFor,
    shouldRender,
    tickFPS,
    getSceneProfile,
    setQualityMode,
    cycleQualityMode,
    applyQualityLevel,
  };

})(window);
