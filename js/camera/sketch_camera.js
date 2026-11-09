/**
 * Nexora Fluid SketchUp Camera Controller (Stage 2)
 * - Zoom to cursor under mouse wheel
 * - Double click / double tap smooth flight (TWEEN, 0.7s, easeInOutCubic)
 * - Room framing smooth flight
 * - Preset views smooth flight (Overview, Iso, Top/Plan, South/Facade)
 * - Damping on PC and mobile
 * - Middle button rotate, Shift+Middle pan
 */
(function(window) {
  'use strict';

  function initSketchCamera(renderer, camera, controls, scene, store) {
    if (!renderer || !camera || !controls) return;

    // Enable damping and configure damping factors
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;

    // Configure mouse buttons: Middle = Rotate, Right = Pan
    if (typeof THREE !== 'undefined' && THREE.MOUSE) {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.ROTATE,
        RIGHT: THREE.MOUSE.PAN
      };
    }

    const dom = renderer.domElement;

    // 1. Zoom to point under cursor on wheel
    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = dom.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );

      const ray = new THREE.Raycaster();
      ray.setFromCamera(mouse, camera);

      const targets = [
        window._nexora3D_wallsGroup,
        window._nexora3D_doorsGroup,
        window._nexora3D_furnitureGroup,
        window.floorMeshes ? Object.values(window.floorMeshes) : null
      ].filter(Boolean).flat();

      const hits = ray.intersectObjects(targets, true);
      let targetPoint = null;
      if (hits.length > 0) {
        targetPoint = hits[0].point;
      } else {
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        targetPoint = new THREE.Vector3();
        ray.ray.intersectPlane(plane, targetPoint);
      }

      if (!targetPoint) return;

      const factor = e.deltaY > 0 ? 1.12 : 0.88;
      const camPos = camera.position;

      // Move camera along ray towards target point
      const dir = targetPoint.clone().sub(camPos);
      const newPos = camPos.clone().add(dir.multiplyScalar(1 - factor));

      // Also adjust controls.target smoothly towards the cursor intersection point
      const targetDir = targetPoint.clone().sub(controls.target);
      const newTarget = controls.target.clone().add(targetDir.multiplyScalar(0.08 * (1 - factor > 0 ? 1 : -1)));

      camera.position.copy(newPos);
      controls.target.copy(newTarget);
      controls.update();

      if (window.requestRender) window.requestRender();
    }, { passive: false });

    // 2. Middle mouse + Shift Pan / Middle mouse Rotate
    dom.addEventListener('pointerdown', (e) => {
      if (e.button === 1) { // Middle click
        if (e.shiftKey) {
          controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
        } else {
          controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
        }
      }
    }, true);

    // 3. Smooth flight function (TWEEN 0.7s easeInOutCubic)
    function flyCameraToSmooth(targetCamPos, targetLookAt, duration = 700) {
      if (typeof TWEEN === 'undefined') {
        camera.position.copy(targetCamPos);
        controls.target.copy(targetLookAt);
        controls.update();
        if (window.requestRender) window.requestRender();
        return;
      }

      if (typeof window.stopCameraTweens === 'function') {
        window.stopCameraTweens();
      }

      window.isTransitioningCamera = true;
      const easing = TWEEN.Easing.Cubic.InOut;

      const twPos = new TWEEN.Tween(camera.position)
        .to({ x: targetCamPos.x, y: targetCamPos.y, z: targetCamPos.z }, duration)
        .easing(easing)
        .start();

      const twTgt = new TWEEN.Tween(controls.target)
        .to({ x: targetLookAt.x, y: targetLookAt.y, z: targetLookAt.z }, duration)
        .easing(easing)
        .onUpdate(() => {
          controls.update();
          if (window.requestRender) window.requestRender();
        })
        .onComplete(() => {
          window.isTransitioningCamera = false;
          controls.update();
          if (window.requestRender) window.requestRender();
        })
        .start();

      window.activeCameraTweens = [twPos, twTgt];
    }
    window.flyCameraToSmooth = flyCameraToSmooth;
    window.flyCameraTo = flyCameraToSmooth; // Drop-in replacement for existing flyCameraTo

    // 4. Double click / double tap handler to fly to clicked spot
    function handleDoubleAction(clientX, clientY) {
      const rect = dom.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );

      const ray = new THREE.Raycaster();
      ray.setFromCamera(mouse, camera);

      const targets = [
        window._nexora3D_wallsGroup,
        window._nexora3D_doorsGroup,
        window._nexora3D_furnitureGroup,
        window.floorMeshes ? Object.values(window.floorMeshes) : null
      ].filter(Boolean).flat();

      const hits = ray.intersectObjects(targets, true);
      let hitPoint = null;
      if (hits.length > 0) {
        hitPoint = hits[0].point;
      } else {
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        hitPoint = new THREE.Vector3();
        ray.ray.intersectPlane(plane, hitPoint);
      }

      if (!hitPoint) return;

      // Distance from current camera to new target
      const offset = camera.position.clone().sub(controls.target);
      const dist = Math.max(3.5, offset.length() * 0.65);
      const dir = offset.normalize();
      const newCamPos = hitPoint.clone().add(dir.multiplyScalar(dist));
      newCamPos.y = Math.max(newCamPos.y, hitPoint.y + 1.2);

      flyCameraToSmooth(newCamPos, hitPoint, 700);
    }
    window.handleDoubleAction = handleDoubleAction;

    // Overwrite reset3DCamera with smooth 0.7s views
    window.reset3DCamera = function(viewType) {
      const isLandscapeMobile = (dom.clientWidth <= 1024 && dom.clientWidth > dom.clientHeight);
      if (viewType === 'overview') {
        const camPos = isLandscapeMobile ? new THREE.Vector3(9.4, 7.6, 10.1) : new THREE.Vector3(13.5, 11.5, 14.5);
        const camTgt = isLandscapeMobile ? new THREE.Vector3(0, 1.1, 0.8) : new THREE.Vector3(0, 0.9, 0.8);
        flyCameraToSmooth(camPos, camTgt, 700);
      } else if (viewType === 'iso') {
        const camPos = new THREE.Vector3(12.0, 12.0, 12.0);
        const camTgt = new THREE.Vector3(0, 0.5, 0);
        flyCameraToSmooth(camPos, camTgt, 700);
      } else if (viewType === 'top') {
        flyCameraToSmooth(new THREE.Vector3(0, 18.5, 0.8), new THREE.Vector3(0, 0, 0.8), 700);
      } else if (viewType === 'south') {
        flyCameraToSmooth(new THREE.Vector3(0, 2.5, 15.5), new THREE.Vector3(0, 1.2, 0.8), 700);
      }
    };
  }

  window.NexoraSketchCamera = {
    initSketchCamera
  };
})(window);
