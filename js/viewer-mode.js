/**
 * Nexora Home 3D - Device Detection & Viewer Mode Controller
 *
 * Rules:
 * - Phone: Math.min(innerWidth, innerHeight) < 600 (both portrait and landscape) -> Viewer Mode (readOnly = true)
 * - Tablet: Math.min(innerWidth, innerHeight) >= 600 (typically >= 768px) and touch -> Full Editor with touch controls
 * - Desktop: PC -> Full Editor
 * - URL overrides: ?mode=view or ?mode=edit for automated testing and manual preview
 */
(function(global) {
  'use strict';

  function getUrlModeOverride() {
    try {
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        const mode = params.get('mode');
        if (mode === 'view') return 'view';
        if (mode === 'edit') return 'edit';
      }
    } catch (e) {}
    return null;
  }

  function detectViewerMode() {
    const override = getUrlModeOverride();
    if (override === 'view') return true;
    if (override === 'edit') return false;

    if (typeof window === 'undefined') return false;
    const minDim = Math.min(window.innerWidth, window.innerHeight);
    return minDim < 600;
  }

  function detectTablet() {
    if (typeof window === 'undefined') return false;
    const minDim = Math.min(window.innerWidth, window.innerHeight);
    const hasTouch = ('ontouchstart' in window) ||
                     (navigator.maxTouchPoints > 0) ||
                     (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    return minDim >= 600 && (hasTouch || minDim >= 768);
  }

  function isTouchDevice() {
    if (typeof window === 'undefined') return false;
    return ('ontouchstart' in window) ||
           (navigator.maxTouchPoints > 0) ||
           (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  let currentMode = null; // 'view' | 'edit'

  function updateMode() {
    if (typeof document === 'undefined') return detectViewerMode();

    const isView = detectViewerMode();
    const newMode = isView ? 'view' : 'edit';
    const modeChanged = currentMode !== newMode;
    currentMode = newMode;

    // 1. Sync readOnly flag with NexoraStore
    const store = global.NexoraStore || (typeof window !== 'undefined' ? window.NexoraStore : null);
    if (store && typeof store.getState === 'function') {
      const state = store.getState();
      if (state) {
        state.readOnly = isView;
      }
    }

    // 2. Body class management
    const body = document.body;
    if (body) {
      if (isView) {
        body.classList.add('viewer-mode');
        body.classList.remove('editor-mode');
      } else {
        body.classList.remove('viewer-mode');
        body.classList.add('editor-mode');
      }

      if (detectTablet()) {
        body.classList.add('tablet-device');
      } else {
        body.classList.remove('tablet-device');
      }

      if (isTouchDevice()) {
        body.classList.add('is-touch');
      } else {
        body.classList.remove('is-touch');
      }
    }

    // 3. Banner visibility
    const banner = document.getElementById('viewer-mode-banner');
    if (banner) {
      let dismissed = false;
      try {
        dismissed = sessionStorage.getItem('nexora_viewer_banner_dismissed') === '1';
      } catch (e) {}
      banner.style.display = (isView && !dismissed) ? 'flex' : 'none';
    }

    // 4. Detach gizmo and cancel tools when entering viewer mode
    if (isView && typeof window !== 'undefined') {
      if (typeof window.detachGizmo === 'function') {
        window.detachGizmo();
      }
      if (window.transformControls) {
        window.transformControls.enabled = false;
        window.transformControls.visible = false;
      }
      if (window.currentCreateTool3D) {
        if (typeof window.set3DCreateTool === 'function') {
          window.set3DCreateTool(null);
        } else {
          window.currentCreateTool3D = null;
        }
      }
    } else if (!isView && typeof window !== 'undefined' && window.transformControls) {
      window.transformControls.enabled = true;
    }

    // 5. Fire custom event for any interested components
    if (modeChanged && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('nexora:modechange', { detail: { mode: newMode, isViewer: isView } }));
      } catch (e) {}
    }

    return isView;
  }

  function dismissBanner() {
    try {
      sessionStorage.setItem('nexora_viewer_banner_dismissed', '1');
    } catch (e) {}
    const b = document.getElementById('viewer-mode-banner');
    if (b) b.style.display = 'none';
  }

  function init() {
    updateMode();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => {
        updateMode();
      }, { passive: true });

      window.addEventListener('orientationchange', () => {
        setTimeout(updateMode, 50);
        setTimeout(updateMode, 250);
      }, { passive: true });
    }
  }

  const NexoraViewerMode = {
    isViewerMode: detectViewerMode,
    isTablet: detectTablet,
    isTouch: isTouchDevice,
    getMode: () => currentMode || (detectViewerMode() ? 'view' : 'edit'),
    update: updateMode,
    dismissBanner: dismissBanner,
    init: init
  };

  global.NexoraViewerMode = NexoraViewerMode;
  if (typeof window !== 'undefined') {
    window.NexoraViewerMode = NexoraViewerMode;
    window.dismissViewerBanner = dismissBanner;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : global);
