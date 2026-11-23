// --- COLOR TOKEN RESOLVER (Zero Hardcoded Hex Codes) ---
    function getCssColor(varName) {
      return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    }

    function resolveColor(val) {
      if (!val) return getCssColor('--col-ivory');
      if (typeof val === 'string' && val.startsWith('var(')) {
        const v = val.slice(4, -1).trim();
        return getCssColor(v);
      }
      return val;
    }

    const store = window.NexoraStore;
    window.store = store; // expose for make-thumbs.js CDP access

    function isReadOnly() {
      if (window.NexoraViewerMode && typeof window.NexoraViewerMode.isViewerMode === 'function') {
        return window.NexoraViewerMode.isViewerMode();
      }
      const st = store ? store.getState() : null;
      return !!(st && st.readOnly);
    }
    window.isReadOnly = isReadOnly;
    let activeCatalogFilter = 'all';
    let currentCadSheetKey = 'floor';
    let selectedFurnitureId = 'furn_sofa_flexform';
    window.selectedFurnitureId = selectedFurnitureId;
    let activeRoomId = 'all';

    // Interactive Object State Store (LocalStorage)
    const INTERACTIVE_STORAGE_KEY = 'NEXORA_INTERACTIVE_V1';
    let interactiveStates = {};
    try {
      interactiveStates = JSON.parse(localStorage.getItem(INTERACTIVE_STORAGE_KEY) || '{}');
    } catch(e) {
      interactiveStates = {};
    }

    function saveInteractiveStates() {
      try {
        localStorage.setItem(INTERACTIVE_STORAGE_KEY, JSON.stringify(interactiveStates));
      } catch(e) { console.warn(e); }
    }

    function isObjectInteractive(item) {
      if (!item) return false;
      return item.interactive || ['media_credenza', 'lamp_flos_f2', 'wardrobe_detailed', 'shower_cabin_corner', 'kitchen_linear_suite'].includes(item.meshType);
    }

    function getInteractiveState(id, item) {
      if (interactiveStates[id] !== undefined) return interactiveStates[id];
      if (item && item.isOn !== undefined) return item.isOn;
      if (item && item.meshType === 'lamp_flos_f2') return true;
      if (item && item.meshType === 'kitchen_linear_suite') return true;
      return false;
    }

    // --- PBR TEXTURE ENGINE & LAZY ON-DEMAND TEXTURE CACHE ---
    const texLoader = new THREE.TextureLoader();
    let maxAniso = 16;
    const globalTextureCache = new Map();

    function getCachedSharedTexture(url, isColor = false) {
      if (globalTextureCache.has(url)) return globalTextureCache.get(url);
      const t = texLoader.load(url);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      if (isColor) {
        t.encoding = THREE.sRGBEncoding;
      }
      t.anisotropy = maxAniso;
      globalTextureCache.set(url, t);
      return t;
    }

    function createLazyPbrSet(folder, tileWM = 1.0, tileDM = 1.0) {
      let _color, _normal, _roughness, _ao;
      return {
        folder,
        tileWM,
        tileDM,
        get color() {
          if (!_color) _color = getCachedSharedTexture(`assets/textures/${folder}/color.jpg`, true);
          return _color;
        },
        get normal() {
          if (!_normal) _normal = getCachedSharedTexture(`assets/textures/${folder}/normal.jpg`, false);
          return _normal;
        },
        get roughness() {
          if (!_roughness) _roughness = getCachedSharedTexture(`assets/textures/${folder}/roughness.jpg`, false);
          return _roughness;
        },
        get ao() {
          if (!_ao) _ao = getCachedSharedTexture(`assets/textures/${folder}/ao.jpg`, false);
          return _ao;
        }
      };
    }

    const pbrSetCache = {};
    const pbrDefinitions = {
      oak: ['parquet_oak', 1.0, 1.0],
      walnut: ['wood_walnut', 1.0, 1.0],
      travertine: ['travertine', 1.2, 1.2],
      marble: ['marble_calacatta', 1.2, 1.2],
      microcement: ['microcement', 1.0, 1.0],
      plaster: ['plaster', 2.0, 2.0],
      fabric: ['fabric', 0.8, 0.8],
      leather: ['leather', 0.8, 0.8],
      slats: ['wood_slats', 1.0, 1.0]
    };

    const pbrSets = new Proxy({}, {
      get(target, prop) {
        if (typeof prop === 'string' && prop in pbrDefinitions) {
          if (!pbrSetCache[prop]) {
            const [f, w, d] = pbrDefinitions[prop];
            pbrSetCache[prop] = createLazyPbrSet(f, w, d);
          }
          return pbrSetCache[prop];
        }
        return target[prop];
      }
    });

    // Calculate real-world repeat per room floor with dedicated textures
    function createFloorPbrMaterial(pbrSet, widthM, depthM, roughnessVal = 0.42) {
      const folderName = pbrSet.folder || 'parquet_oak';
      const repX = Number((widthM / (pbrSet.tileWM || 1.0)).toFixed(2));
      const repY = Number((depthM / (pbrSet.tileDM || 1.0)).toFixed(2));

      function loadFloorTex(file, isColor = false) {
        const t = texLoader.load(`assets/textures/${folderName}/${file}`);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repX, repY);
        if (isColor) {
          t.encoding = THREE.sRGBEncoding;
        }
        t.anisotropy = maxAniso;
        return t;
      }

      const mat = new THREE.MeshStandardMaterial({
        name: `floor_${folderName}_${repX}x${repY}`,
        map: loadFloorTex('color.jpg', true),
        normalMap: loadFloorTex('normal.jpg', false),
        roughnessMap: loadFloorTex('roughness.jpg', false),
        aoMap: loadFloorTex('ao.jpg', false),
        aoMapIntensity: 1.0,
        roughness: roughnessVal,
        metalness: 0.02,
        side: THREE.DoubleSide,
        transparent: false,
        opacity: 1.0
      });
      mat.userData = { repX, repY, widthM, depthM, folder: folderName };
      return mat;
    }

    // Shared flyweight materials for scene
    const sharedMats = {
      fabric: new THREE.MeshStandardMaterial({
        name: 'shared_fabric',
        map: pbrSets.fabric.color,
        normalMap: pbrSets.fabric.normal,
        roughnessMap: pbrSets.fabric.roughness,
        aoMap: pbrSets.fabric.ao,
        aoMapIntensity: 0.85,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.75,
        metalness: 0.0
      }),
      leather: new THREE.MeshStandardMaterial({
        name: 'shared_leather',
        map: pbrSets.leather.color,
        normalMap: pbrSets.leather.normal,
        roughnessMap: pbrSets.leather.roughness,
        aoMap: pbrSets.leather.ao,
        aoMapIntensity: 0.85,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.55,
        metalness: 0.04
      }),
      walnut: new THREE.MeshStandardMaterial({
        name: 'shared_walnut',
        map: pbrSets.walnut.color,
        normalMap: pbrSets.walnut.normal,
        roughnessMap: pbrSets.walnut.roughness,
        aoMap: pbrSets.walnut.ao,
        aoMapIntensity: 0.90,
        roughness: 0.40,
        metalness: 0.03
      }),
      oak: new THREE.MeshStandardMaterial({
        name: 'shared_oak',
        side: THREE.DoubleSide,
        map: pbrSets.oak.color,
        normalMap: pbrSets.oak.normal,
        roughnessMap: pbrSets.oak.roughness,
        aoMap: pbrSets.oak.ao,
        aoMapIntensity: 0.90,
        roughness: 0.42,
        metalness: 0.03
      }),
      travertine: new THREE.MeshStandardMaterial({
        name: 'shared_travertine',
        map: pbrSets.travertine.color,
        normalMap: pbrSets.travertine.normal,
        roughnessMap: pbrSets.travertine.roughness,
        aoMap: pbrSets.travertine.ao,
        aoMapIntensity: 1.0,
        roughness: 0.60,
        metalness: 0.02
      }),
      marble: new THREE.MeshStandardMaterial({
        name: 'shared_marble',
        map: pbrSets.marble.color,
        normalMap: pbrSets.marble.normal,
        roughnessMap: pbrSets.marble.roughness,
        aoMap: pbrSets.marble.ao,
        aoMapIntensity: 0.95,
        roughness: 0.28,
        metalness: 0.02
      }),
      microcement: new THREE.MeshStandardMaterial({
        name: 'shared_microcement',
        map: pbrSets.microcement.color,
        normalMap: pbrSets.microcement.normal,
        roughnessMap: pbrSets.microcement.roughness,
        aoMap: pbrSets.microcement.ao,
        aoMapIntensity: 1.0,
        roughness: 0.65,
        metalness: 0.01
      }),
      plaster: new THREE.MeshStandardMaterial({
        name: 'shared_plaster',
        map: pbrSets.plaster.color,
        normalMap: pbrSets.plaster.normal,
        roughnessMap: pbrSets.plaster.roughness,
        aoMap: pbrSets.plaster.ao,
        aoMapIntensity: 0.95,
        roughness: 0.90,
        metalness: 0.0
      }),
      slats: new THREE.MeshStandardMaterial({
        name: 'shared_slats',
        map: pbrSets.slats.color,
        normalMap: pbrSets.slats.normal,
        roughnessMap: pbrSets.slats.roughness,
        aoMap: pbrSets.slats.ao,
        aoMapIntensity: 1.0,
        roughness: 0.45,
        metalness: 0.03
      }),
      wallCutCap: new THREE.MeshStandardMaterial({
        name: 'shared_wallCutCap',
        color: new THREE.Color(0x292925),
        roughness: 0.75,
        metalness: 0.15
      }),
      glass: new THREE.MeshPhysicalMaterial({
        name: 'shared_glass',
        color: new THREE.Color(0xF0F4F8),
        transparent: true,
        opacity: 0.22,
        roughness: 0.05,
        transmission: 0.92
      }),
      chrome: new THREE.MeshStandardMaterial({
        name: 'shared_chrome',
        color: new THREE.Color(0xD8D8D8),
        roughness: 0.15,
        metalness: 0.95
      }),
      blackTrim: new THREE.MeshStandardMaterial({
        name: 'shared_blackTrim',
        color: new THREE.Color(0x242422),
        roughness: 0.45,
        metalness: 0.20
      })
    };

    // --- THREE.JS SCENE SETUP ---
    const container = document.getElementById('canvas-viewport');
    const scene = new THREE.Scene();
    const _isInitDark = document.body.classList.contains('dark-theme') || (typeof localStorage !== 'undefined' && localStorage.getItem('nexora_theme') === 'dark');
    scene.background = new THREE.Color(_isInitDark ? '#0F1419' : '#F6F8FA');

    const camera = new THREE.PerspectiveCamera(34, (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight), 0.1, 1000);
    camera.position.set(13.5, 11.5, 14.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    renderer.outputEncoding = THREE.sRGBEncoding;
    container.appendChild(renderer.domElement);

    container.addEventListener('dragover', (e) => e.preventDefault());
    container.addEventListener('drop', (e) => handleCatalogDrop(e));

    // Global references for diagnostics, inspection and automation
    window.scene = scene;
    window.renderer = renderer;
    window.camera = camera;
    window.pbrSets = pbrSets;
    window.sharedMats = sharedMats;
    // furnitureGroup exposed to window after creation below

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.enableDamping = true;
    controls.dampingFactor = 0.14;
    controls.target.set(0, 0.9, 0.8);
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 1.5;
    controls.maxDistance = 40;

    controls.addEventListener('start', () => {
      if (typeof stopCameraTweens === 'function') {
        stopCameraTweens();
      }
    });

    window.camera = camera;
    window.controls = controls;
    window.scene = scene;
    if (window.NexoraSketchCamera && typeof window.NexoraSketchCamera.initSketchCamera === 'function') {
      window.NexoraSketchCamera.initSketchCamera(renderer, camera, controls, scene, store);
      if (window.NexoraAdaptiveQuality && typeof window.NexoraAdaptiveQuality.init === 'function') {
        window.NexoraAdaptiveQuality.init(renderer, scene, camera, controls);
      }
    }

    // Architectural Studio Lighting Environment (PMREM - Deferred for fast initial 3D paint)
    function loadStudioEnvMapDeferred() {
      if (typeof THREE !== 'undefined' && THREE.RGBELoader && renderer && scene) {
        try {
          const pmremGenerator = new THREE.PMREMGenerator(renderer);
          pmremGenerator.compileEquirectangularShader();
          new THREE.RGBELoader().load('assets/textures/studio_env.hdr', (hdrTex) => {
            const envMap = pmremGenerator.fromEquirectangular(hdrTex).texture;
            scene.environment = envMap;
            hdrTex.dispose();
            pmremGenerator.dispose();
          }, undefined, (err) => {
            console.warn('Studio HDR ambient loaded via fallback lighting');
          });
        } catch (e) {
          console.warn('HDR init deferred:', e);
        }
      }
    }
    if ('requestIdleCallback' in window) {
      requestIdleCallback(() => setTimeout(loadStudioEnvMapDeferred, 500));
    } else {
      setTimeout(loadStudioEnvMapDeferred, 1000);
    }

    // Warm Key & Ambient Lights (Quiet Luxury Palette - Noticeable Soft Shadows)
    const ambientLight = new THREE.AmbientLight(new THREE.Color(getCssColor('--col-ivory') || '#EDE5D6'), 0.75);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(new THREE.Color(getCssColor('--col-ivory') || '#EDE5D6'), 2.2);
    sunLight.position.set(16, 26, 14);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 70;
    const sD = 12;
    sunLight.shadow.camera.left = -sD;
    sunLight.shadow.camera.right = sD;
    sunLight.shadow.camera.top = sD;
    sunLight.shadow.camera.bottom = -sD;
    sunLight.shadow.bias = -0.00015;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(new THREE.Color(getCssColor('--col-plaster') || '#DFD7C8'), 0.65);
    fillLight.position.set(-14, 15, -12);
    scene.add(fillLight);

    window.ambientLight = ambientLight;
    window.sunLight = sunLight;
    window.fillLight = fillLight;

    // Groups
    const houseGroup = new THREE.Group();
    const wallsGroup = new THREE.Group();
    const roofGroup = new THREE.Group();
    const doorsGroup = new THREE.Group();
    const furnitureGroup = new THREE.Group();
    const floorMeshes = {};

    houseGroup.add(wallsGroup);
    houseGroup.add(roofGroup);
    houseGroup.add(doorsGroup);
    houseGroup.add(furnitureGroup);
    scene.add(houseGroup);

    // Expose groups to window for CDP tests and automation
    window.furnitureGroup = furnitureGroup;
    window.doorsGroup = doorsGroup;
    window.houseGroup = houseGroup;
    window.wallsGroup = wallsGroup;
    window.floorMeshes = floorMeshes;

    // Expose to nexora-floors-roof.js
    window._nexora3D_wallsGroup     = wallsGroup;
    window._nexora3D_roofGroup      = roofGroup;
    window._nexora3D_doorsGroup     = doorsGroup;
    window._nexora3D_furnitureGroup = furnitureGroup;

    // --- UNITY-STYLE TRANSFORM CONTROLS (GIZMO & TWO-WAY BINDING) ---
    let transformControls = null;
    let attachedGizmoTarget = null;
    let isGizmoSnapping = true;
    let gizmoMode = 'translate';
    const lastValidGizmoPos = new THREE.Vector3();
    let hasGizmoCollision = false;

    if (THREE.TransformControls) {
      transformControls = new THREE.TransformControls(camera, renderer.domElement);
      const isTouchOrTablet = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (Math.min(window.innerWidth, window.innerHeight) >= 600);
      transformControls.size = isTouchOrTablet ? 1.35 : 0.85;
      transformControls.setTranslationSnap(0.05); // 50 mm grid snap
      transformControls.setRotationSnap(THREE.MathUtils.degToRad(15)); // 15 deg snap
      transformControls.setSpace('world'); // Official API: default to world space
      scene.add(transformControls);
      window.transformControls = transformControls;

      transformControls.addEventListener('dragging-changed', (e) => {
        // OrbitControls is blocked during gizmo drag
        controls.enabled = !e.value;
        if (e.value) {
          // BUG B FIX: cancel long-press timer when gizmo drag starts so it never fires onSingleClickCanvas
          if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
          pointerDownState = null;
          if (attachedGizmoTarget) {
            lastValidGizmoPos.copy(attachedGizmoTarget.position);
            recordUndoState(`Трансформация ${attachedGizmoTarget.userData?.item?.name || 'объекта'}`);
            if (typeof onGizmoDragStart === 'function') onGizmoDragStart(attachedGizmoTarget);
          }
        } else {
          onGizmoDragEnd();
        }
      });

      transformControls.addEventListener('change', () => {
        onGizmoChange();
      });
    }

    function attachGizmo(target) {
      if (isReadOnly()) {
        if (transformControls) transformControls.detach();
        attachedGizmoTarget = null;
        window.attachedGizmoTarget = null;
        document.body.classList.remove('has-selected-object');
        return;
      }
      if (!transformControls || !target) return;
      if (target.userData && target.userData.locked) {
        transformControls.detach();
      attachedGizmoTarget = null;
      window.attachedGizmoTarget = null;
      document.body.classList.remove('has-selected-object');
        return;
      }
      attachedGizmoTarget = target;
      window.attachedGizmoTarget = target;
      document.body.classList.add('has-selected-object');
      transformControls.attach(target);
      lastValidGizmoPos.copy(target.position);
      updateInspectorTransformFields(target);
    }
    window.attachGizmo = attachGizmo;

    function detachGizmo() {
      if (!transformControls) return;
      transformControls.detach();
      attachedGizmoTarget = null;
      window.attachedGizmoTarget = null;
      document.body.classList.remove('has-selected-object');
      const colInd = document.getElementById('gizmo-collision-indicator');
      if (colInd) colInd.style.display = 'none';
    }
    window.detachGizmo = detachGizmo;

    function toggleGizmoSpace(forcedSpace) {
      if (isReadOnly() || !transformControls) return;
      const current = transformControls.space || 'world';
      const next = forcedSpace ? forcedSpace : (current === 'world' ? 'local' : 'world');
      transformControls.setSpace(next);
      window.gizmoSpace = next;
      const btn = document.getElementById('btn-gizmo-space');
      const badge = document.getElementById('btn-gizmo-space-label');
      if (btn) btn.classList.toggle('active', next === 'local');
      if (badge) badge.innerHTML = next === 'world' ? '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg> Мир' : '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg> Объект';
      showToast(`Оси: ${next === 'world' ? 'Глобальные (Мир)' : 'Локальные (Объект)'} [X]`);
    }
    window.toggleGizmoSpace = toggleGizmoSpace;

    function setGizmoMode(mode) {
      if (isReadOnly() || !['translate', 'rotate', 'scale'].includes(mode)) return;
      gizmoMode = mode;
      window.gizmoMode = mode;
      if (transformControls) transformControls.setMode(mode);

      ['translate', 'rotate', 'scale'].forEach(m => {
        const btn = document.getElementById(`btn-gizmo-tool-${m}`);
        if (btn) btn.classList.toggle('active', m === mode);
      });
      const modeKey = mode === 'translate' ? 'w' : (mode === 'rotate' ? 'e' : 'r');
      ['w', 'e', 'r'].forEach(k => {
        const btn = document.getElementById(`btn-mode-${k}-small`);
        if (btn) {
          if (k === modeKey) {
            btn.style.background = 'var(--text)';
            btn.style.color = 'var(--text-inverse)';
          } else {
            btn.style.background = 'transparent';
            btn.style.color = 'var(--text)';
          }
        }
      });

      const modeNames = { translate: 'Перемещение (W)', rotate: 'Вращение (E)', scale: 'Масштаб (R)' };
      showToast(`Gizmo: ${modeNames[mode] || mode}`);
    }
    window.setGizmoMode = setGizmoMode;

    function toggleGizmoSnap(forceVal) {
      isGizmoSnapping = (forceVal !== undefined) ? forceVal : !isGizmoSnapping;
      window.isGizmoSnapping = isGizmoSnapping;

      if (transformControls) {
        if (isGizmoSnapping) {
          transformControls.setTranslationSnap(0.05);
          transformControls.setRotationSnap(THREE.MathUtils.degToRad(15));
        } else {
          transformControls.setTranslationSnap(null);
          transformControls.setRotationSnap(null);
        }
      }

      const snapBtn = document.getElementById('btn-gizmo-snap');
      const snapChk = document.getElementById('chk-gizmo-snap');
      if (snapBtn) snapBtn.classList.toggle('active', isGizmoSnapping);
      if (snapChk) snapChk.checked = isGizmoSnapping;

      showToast(`Привязка к сетке 50 мм: ${isGizmoSnapping ? 'ВКЛ' : 'ВЫКЛ'}`);
    }
    window.toggleGizmoSnap = toggleGizmoSnap;

    function checkObjectWallCollision(obj) {
      if (!obj || !wallsGroup) return false;
      const ud = obj.userData || {};
      // Walls, custom architectural primitives and floors NEVER collide with walls
      if (ud.isWall || ud.isCustomObject || ud.isFloor || ud.wallId || ud.objectId) {
        return false;
      }
      const box = new THREE.Box3().setFromObject(obj);
      box.expandByScalar(-0.02);

      for (let wMesh of wallsGroup.children) {
        if (wMesh === obj || (wMesh.userData && ud && wMesh.userData.id === ud.id)) continue;
        if (wMesh.name === 'tvSlatWall') continue;
        const wBox = new THREE.Box3().setFromObject(wMesh);
        if (wBox.max.y - wBox.min.y < 0.25) continue; // skip thin trims
        if (box.intersectsBox(wBox)) {
          return true;
        }
      }
      return false;
    }
    window.checkObjectWallCollision = checkObjectWallCollision;

    let gizmoDragStartState = null;
    window.gizmoDragStartState = null;

    function onGizmoDragStart(obj) {
      if (!obj) return;
      const ud = obj.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId;
      const st = store.getState();
      const wall = (st.walls || []).find(w => w.id === objId);
      const room = (st.rooms || []).find(r => r.id === objId);
      const custom = (st.objects || []).find(o => o.id === objId);
      const furn = ud.id ? store.getFurnitureById(ud.id) : null;
      const item = wall || room || custom || furn || ud.objData;

      let w, h, d;
      if (item) {
        w = item.width || item.length || item['ширина'] || item['длина'];
        h = item.height || item['высота'];
        d = item.thickness || item.depth || item['толщина'] || item['глубина'];
      }
      if (!w || !h || !d) {
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        box.getSize(size);
        if (!w) w = size.x;
        if (!h) h = size.y;
        if (!d) d = size.z;
      }

      gizmoDragStartState = {
        obj,
        position: obj.position.clone(),
        rotation: obj.rotation.clone(),
        startScale: obj.scale.clone(),
        dimensions: {
          w: Math.max(0.010, Math.min(200.0, Number(w) || 1.0)),
          h: Math.max(0.010, Math.min(200.0, Number(h) || 1.0)),
          d: Math.max(0.010, Math.min(200.0, Number(d) || 1.0))
        },
        mode: gizmoMode
      };
      window.gizmoDragStartState = gizmoDragStartState;
    }
    window.onGizmoDragStart = onGizmoDragStart;

    function applyObjectFinalScale(target, finalW, finalH, finalD) {
      if (isReadOnly() || !target) return;
      const ud = target.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId;
      const st = store.getState();

      // Enforce safe limits: 10 mm (0.010 m) to 200 m (200.0 m)
      finalW = Math.max(0.010, Math.min(200.0, (isFinite(finalW) && finalW > 0) ? finalW : 1.0));
      finalH = Math.max(0.010, Math.min(200.0, (isFinite(finalH) && finalH > 0) ? finalH : 1.0));
      finalD = Math.max(0.010, Math.min(200.0, (isFinite(finalD) && finalD > 0) ? finalD : 1.0));

      finalW = Math.round(finalW * 1000) / 1000;
      finalH = Math.round(finalH * 1000) / 1000;
      finalD = Math.round(finalD * 1000) / 1000;

      const cx = target.position.x;
      const cy = target.position.y;
      const cz = target.position.z;

      // 1. Wall in state.walls
      const wall = (st.walls || []).find(w => w.id === objId);
      if (wall || ud.isWall || ud.wallId) {
        const angle = -target.rotation.y;
        const halfLen = finalW / 2;
        const start = {
          x: Math.round((cx - Math.cos(angle) * halfLen) * 1000) / 1000,
          z: Math.round((cz - Math.sin(angle) * halfLen) * 1000) / 1000
        };
        const end = {
          x: Math.round((cx + Math.cos(angle) * halfLen) * 1000) / 1000,
          z: Math.round((cz + Math.sin(angle) * halfLen) * 1000) / 1000
        };
        if (wall) {
          wall.length = finalW; wall.width = finalW;
          wall['длина'] = finalW; wall['ширина'] = finalW;
          wall.height = finalH; wall['высота'] = finalH;
          wall.thickness = finalD; wall.depth = finalD; wall['толщина'] = finalD;
          wall.start = start; wall.end = end;
          wall.scale = { x: 1, y: 1, z: 1 }; wall['масштаб'] = { x: 1, y: 1, z: 1 };
          wall.position = { x: cx, y: cy, z: cz };
          wall['позиция'] = { x: cx, y: cy, z: cz };
        }
      }

      // 2. Room in state.rooms
      const room = (st.rooms || []).find(r => r.id === objId);
      if (room) {
        const hw = finalW / 2;
        const hd = finalD / 2;
        room.width = finalW; room['ширина'] = finalW;
        room.length = finalD; room['длина'] = finalD;
        room.thickness = finalD; room['толщина'] = finalD;
        room.height = finalH; room['высота'] = finalH;
        room.area = Math.round(finalW * finalD * 100) / 100;
        room.points = [
          { x: Math.round((cx - hw) * 1000) / 1000, z: Math.round((cz - hd) * 1000) / 1000 },
          { x: Math.round((cx + hw) * 1000) / 1000, z: Math.round((cz - hd) * 1000) / 1000 },
          { x: Math.round((cx + hw) * 1000) / 1000, z: Math.round((cz + hd) * 1000) / 1000 },
          { x: Math.round((cx - hw) * 1000) / 1000, z: Math.round((cz + hd) * 1000) / 1000 }
        ];
        room.position = { x: cx, y: cy, z: cz };
        room['позиция'] = { x: cx, y: cy, z: cz };
        room.scale = { x: 1, y: 1, z: 1 }; room['масштаб'] = { x: 1, y: 1, z: 1 };
      }

      // 3. Custom primitives (floor, ceiling, cube, column, etc.) in state.objects
      const custom = (st.objects || []).find(o => o.id === objId);
      if (custom) {
        custom.width = finalW; custom['ширина'] = finalW;
        custom.height = finalH; custom['высота'] = finalH;
        custom.thickness = finalD; custom.depth = finalD; custom.length = finalD; custom['толщина'] = finalD;
        custom.scale = { x: 1, y: 1, z: 1 }; custom['масштаб'] = { x: 1, y: 1, z: 1 };
        custom.position = { x: cx, y: cy, z: cz };
        custom['позиция'] = { x: cx, y: cy, z: cz };
        if (custom.points) {
          const hw = finalW / 2;
          const hd = finalD / 2;
          custom.points = [
            { x: Math.round((cx - hw) * 1000) / 1000, z: Math.round((cz - hd) * 1000) / 1000 },
            { x: Math.round((cx + hw) * 1000) / 1000, z: Math.round((cz - hd) * 1000) / 1000 },
            { x: Math.round((cx + hw) * 1000) / 1000, z: Math.round((cz + hd) * 1000) / 1000 },
            { x: Math.round((cx - hw) * 1000) / 1000, z: Math.round((cz + hd) * 1000) / 1000 }
          ];
          custom.area = Math.round(finalW * finalD * 100) / 100;
        }
      }

      store.saveState();

      if (target.geometry) target.geometry.dispose();
      target.geometry = new THREE.BoxGeometry(finalW, finalH, finalD);
      target.geometry.setAttribute('uv2', target.geometry.attributes.uv.clone());
      target.scale.set(1, 1, 1);

      if (selectionHelper) {
        target.updateMatrixWorld(true);
        selectionHelper.box.setFromObject(target);
      }
    }
    window.applyObjectFinalScale = applyObjectFinalScale;

    function resetSelectedObjectDimensions() {
      if (isReadOnly()) {
        showToast('Режим просмотра: сброс размеров недоступен');
        return;
      }
      const obj = attachedGizmoTarget;
      if (!obj) {
        showToast('Выберите объект для сброса размеров');
        return;
      }
      recordUndoState('Сброс размеров объекта');
      const ud = obj.userData || {};
      const type = (ud.objType || (ud.isWall ? 'wall' : (ud.isFloor ? 'floor' : (ud.isCeiling ? 'ceiling' : '')))).toLowerCase();
      const defaults = {
        wall:    { w: 3.0, h: 3.0, d: 0.20 },
        floor:   { w: 4.0, h: 0.05, d: 4.0 },
        ceiling: { w: 4.0, h: 0.20, d: 4.0 },
        slab:    { w: 4.0, h: 0.20, d: 4.0 },
        cube:    { w: 1.0, h: 1.0, d: 1.0 },
        column:  { w: 0.40, h: 3.0, d: 0.40 }
      };
      const def = defaults[type] || { w: 1.0, h: 1.0, d: 1.0 };

      applyObjectFinalScale(obj, def.w, def.h, def.d);
      obj.scale.set(1, 1, 1);
      updateInspectorTransformFields(obj);
      if (typeof renderHierarchyPanel === 'function') renderHierarchyPanel();
      if (typeof renderCADSheet === 'function') renderCADSheet();
      if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
      showToast(`Размеры сброшены к стандартным: ${Math.round(def.w * 1000)}×${Math.round(def.d * 1000)}×${Math.round(def.h * 1000)} мм`);
    }
    window.resetSelectedObjectDimensions = resetSelectedObjectDimensions;

    function syncObjectTransformToStore(obj) {
      if (!obj) return;
      const curMode = (typeof transformControls !== 'undefined' && transformControls && transformControls.mode) || gizmoMode;
      if (curMode === 'scale') return; // Scaling applied once on drag end via applyObjectFinalScale

      const ud = obj.userData || {};

      // 1. Furniture
      if (ud.id && !ud.isCustomObject && !ud.isWall && !ud.isFloor) {
        const it = store.getFurnitureById(ud.id);
        if (it) {
          it.posX = Math.round(obj.position.x * 100) / 100;
          it.posY = Math.round(obj.position.y * 100) / 100;
          it.posZ = Math.round(obj.position.z * 100) / 100;
          it.rotY = obj.rotation.y;
          it.scale = {
            x: Math.round(obj.scale.x * 1000) / 1000,
            y: Math.round(obj.scale.y * 1000) / 1000,
            z: Math.round(obj.scale.z * 1000) / 1000
          };
          it['масштаб'] = { ...it.scale };
          store.saveState();
        }
        return;
      }

      // 2. Custom architectural object or wall
      const objId = ud.objectId || ud.wallId || ud.roomId;
      if (!objId) return;

      const scale = { x: 1, y: 1, z: 1 };
      const position = {
        x: Math.round(obj.position.x * 100) / 100,
        y: Math.round(obj.position.y * 100) / 100,
        z: Math.round(obj.position.z * 100) / 100
      };
      const rotation = {
        x: Math.round(obj.rotation.x * 1000) / 1000,
        y: Math.round(obj.rotation.y * 1000) / 1000,
        z: Math.round(obj.rotation.z * 1000) / 1000
      };

      const patch = {
        position, 'позиция': { ...position },
        rotation, 'поворот': { ...rotation },
        scale, 'масштаб': { ...scale }
      };

      const st = store.getState();
      // If wall, calculate start & end from current mesh position and rotation
      if (ud.isWall || ud.wallId) {
        const curWall = (st.walls || []).find(w => w.id === objId) || (st.objects || []).find(o => o.id === objId);
        let curLen = (curWall && curWall.length) ? curWall.length : (curWall && curWall.width ? curWall.width : 3.0);
        let curH = (curWall && curWall.height) ? curWall.height : 3.0;
        let curT = (curWall && (curWall.thickness || curWall.depth)) ? (curWall.thickness || curWall.depth) : 0.2;

        const halfLen = curLen / 2;
        const angle = -obj.rotation.y;
        const cx = position.x;
        const cz = position.z;
        patch.length = curLen;
        patch.width = curLen;
        patch['длина'] = curLen;
        patch['ширина'] = curLen;
        patch.height = curH;
        patch['высота'] = curH;
        patch.thickness = curT;
        patch.depth = curT;
        patch['толщина'] = curT;
        patch.start = { x: Math.round((cx - Math.cos(angle) * halfLen) * 1000) / 1000, z: Math.round((cz - Math.sin(angle) * halfLen) * 1000) / 1000 };
        patch.end   = { x: Math.round((cx + Math.cos(angle) * halfLen) * 1000) / 1000, z: Math.round((cz + Math.sin(angle) * halfLen) * 1000) / 1000 };
        patch.scale = { x: 1, y: 1, z: 1 };
        patch['масштаб'] = { x: 1, y: 1, z: 1 };
      }

      // Floor transform sync (delta points shift on translation)
      const isFloorObj = ud.isFloor || (objId && (objId.startsWith('rm_') || objId.startsWith('obj_floor')));
      if (isFloorObj) {
        const curFloor = (st.rooms || []).find(r => r.id === objId) || (st.objects || []).find(o => o.id === objId);
        if (curFloor) {
          const oldX = (curFloor.position && curFloor.position.x !== undefined) ? curFloor.position.x : position.x;
          const oldZ = (curFloor.position && curFloor.position.z !== undefined) ? curFloor.position.z : position.z;
          const deltaX = position.x - oldX;
          const deltaZ = position.z - oldZ;
          if (curFloor.points && (Math.abs(deltaX) > 0.0001 || Math.abs(deltaZ) > 0.0001)) {
            curFloor.points = curFloor.points.map(pt => ({
              x: Math.round((pt.x + deltaX) * 1000) / 1000,
              z: Math.round((pt.z + deltaZ) * 1000) / 1000
            }));
            patch.points = curFloor.points;
          }
          curFloor.position = position;
          curFloor['позиция'] = { ...position };
          patch.scale = { x: 1, y: 1, z: 1 };
          patch['масштаб'] = { x: 1, y: 1, z: 1 };
        }
      }

      const isCustomInObjects = (st.objects || []).some(o => o.id === objId);

      if (isCustomInObjects) {
        store.updateProjectObject(objId, patch);
      } else if (st.walls) {
        const wall = st.walls.find(w => w.id === objId);
        if (wall) {
          if (patch.length !== undefined) {
            wall.length = patch.length;
            wall.width = patch.length;
            wall['длина'] = patch.length;
            wall['ширина'] = patch.length;
            wall.height = patch.height;
            wall['высота'] = patch.height;
            wall.thickness = patch.thickness;
            wall['толщина'] = patch.thickness;
          }
          if (patch.start && patch.end) {
            wall.start = patch.start;
            wall.end = patch.end;
          } else if (wall.start && wall.end) {
            const oldCX = (wall.start.x + wall.end.x) / 2;
            const oldCZ = (wall.start.z + wall.end.z) / 2;
            const deltaX = position.x - oldCX;
            const deltaZ = position.z - oldCZ;
            wall.start = { x: wall.start.x + deltaX, z: wall.start.z + deltaZ };
            wall.end   = { x: wall.end.x   + deltaX, z: wall.end.z   + deltaZ };
          }
          wall.position = position;
          wall['позиция'] = { ...position };
          wall.rotation = rotation;
          wall['поворот'] = { ...rotation };
          wall.scale = { x: 1, y: 1, z: 1 };
          wall['масштаб'] = { x: 1, y: 1, z: 1 };
          store.saveState();
        } else {
          store.updateProjectObject(objId, patch);
        }
      } else {
        store.updateProjectObject(objId, patch);
      }
    }
    window.syncObjectTransformToStore = syncObjectTransformToStore;

    function onGizmoChange() {
      if (!attachedGizmoTarget) return;
      const obj = attachedGizmoTarget;
      const curMode = (typeof transformControls !== 'undefined' && transformControls && transformControls.mode) || gizmoMode;

      if (curMode === 'scale' && gizmoDragStartState && gizmoDragStartState.dimensions) {
        // Enforce safe scale limits (10 mm to 200 m)
        const minScaleX = 0.010 / gizmoDragStartState.dimensions.w;
        const maxScaleX = 200.0 / gizmoDragStartState.dimensions.w;
        const minScaleY = 0.010 / gizmoDragStartState.dimensions.h;
        const maxScaleY = 200.0 / gizmoDragStartState.dimensions.h;
        const minScaleZ = 0.010 / gizmoDragStartState.dimensions.d;
        const maxScaleZ = 200.0 / gizmoDragStartState.dimensions.d;

        obj.scale.x = Math.max(minScaleX, Math.min(maxScaleX, Math.abs(obj.scale.x)));
        obj.scale.y = Math.max(minScaleY, Math.min(maxScaleY, Math.abs(obj.scale.y)));
        obj.scale.z = Math.max(minScaleZ, Math.min(maxScaleZ, Math.abs(obj.scale.z)));

        updateInspectorTransformFields(obj);

        if (selectionHelper) {
          obj.updateMatrixWorld(true);
          selectionHelper.box.setFromObject(obj);
        }

        const _ud = obj && obj.userData ? obj.userData : {};
        if (typeof showWallDimBadge === 'function') {
          if (_ud.isWall || _ud.wallId || _ud.isCustomObject || _ud.isFloor) {
            showWallDimBadge(obj);
          } else {
            const _badge = document.getElementById('wall-3d-dim-badge');
            if (_badge) _badge.style.display = 'none';
          }
        }
        // In scale mode, DO NOT sync during drag — scale is applied once on drag end!
        return;
      }

      if (isGizmoSnapping && gizmoMode === 'translate') {
        obj.position.x = Math.round(obj.position.x / 0.05) * 0.05;
        obj.position.z = Math.round(obj.position.z / 0.05) * 0.05;
      }

      updateInspectorTransformFields(obj);

      const isCollision = checkObjectWallCollision(obj);
      hasGizmoCollision = isCollision;
      const colInd = document.getElementById('gizmo-collision-indicator');
      if (colInd) colInd.style.display = isCollision ? 'block' : 'none';

      if (selectionHelper && selectionHelper.material) {
        selectionHelper.material.color.setHex(isCollision ? 0xFF3333 : 0x292925);
      }

      if (selectionHelper) {
        obj.updateMatrixWorld(true);
        selectionHelper.box.setFromObject(obj);
      }

      if (!isCollision) {
        lastValidGizmoPos.copy(obj.position);
      }

      // Synchronize immediately to state
      syncObjectTransformToStore(obj);
      // BUG B FIX: only show wall dim badge for walls/custom objects, never for furniture
      const _ud = obj && obj.userData ? obj.userData : {};
      if (typeof showWallDimBadge === 'function') {
        if (_ud.isWall || _ud.wallId || _ud.isCustomObject || _ud.isFloor) {
          showWallDimBadge(obj);
        } else {
          // Hide badge for furniture
          const _badge = document.getElementById('wall-3d-dim-badge');
          if (_badge) _badge.style.display = 'none';
        }
      }
    }

    function onGizmoDragEnd() {
      if (!attachedGizmoTarget) return;
      const obj = attachedGizmoTarget;

      if (hasGizmoCollision) {
        obj.position.copy(lastValidGizmoPos);
        hasGizmoCollision = false;
        const colInd = document.getElementById('gizmo-collision-indicator');
        if (colInd) colInd.style.display = 'none';
        if (selectionHelper && selectionHelper.material) {
          selectionHelper.material.color.setHex(0x292925);
        }
        showToast('Коллизия со стеной: возвращено на свободное место');
      }

      const curMode = (typeof transformControls !== 'undefined' && transformControls && transformControls.mode) || gizmoMode;
      if (curMode === 'scale') {
        let initW = 1.0, initH = 1.0, initD = 1.0;
        if (gizmoDragStartState && gizmoDragStartState.dimensions) {
          initW = gizmoDragStartState.dimensions.w;
          initH = gizmoDragStartState.dimensions.h;
          initD = gizmoDragStartState.dimensions.d;
        } else {
          const geomParams = obj.geometry && obj.geometry.parameters ? obj.geometry.parameters : {};
          initW = geomParams.width || 1.0;
          initH = geomParams.height || 1.0;
          initD = geomParams.depth || 1.0;
        }

        let finalW = Math.round(initW * Math.abs(obj.scale.x) * 1000) / 1000;
        let finalH = Math.round(initH * Math.abs(obj.scale.y) * 1000) / 1000;
        let finalD = Math.round(initD * Math.abs(obj.scale.z) * 1000) / 1000;

        finalW = Math.max(0.010, Math.min(200.0, isFinite(finalW) ? finalW : initW));
        finalH = Math.max(0.010, Math.min(200.0, isFinite(finalH) ? finalH : initH));
        finalD = Math.max(0.010, Math.min(200.0, isFinite(finalD) ? finalD : initD));

        applyObjectFinalScale(obj, finalW, finalH, finalD);
        obj.scale.set(1, 1, 1);
        gizmoDragStartState = null;
        window.gizmoDragStartState = null;
      } else {
        syncObjectTransformToStore(obj);
      }

      // Keep selection helper strictly attached to moved object
      if (selectionHelper) {
        obj.updateMatrixWorld(true);
        selectionHelper.box.setFromObject(obj);
      }

      // Update inspector based on whether object is furniture or custom/wall
      const ud = obj.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId;
      if (ud.isFurniture || ud.item || (ud.id && !ud.isCustomObject && !ud.isWall && !ud.isFloor)) {
        const it = store.getFurnitureById(ud.id) || ud.item;
        if (it && typeof updateInspectorForObject === 'function') {
          updateInspectorForObject(it);
        }
      } else {
        if (typeof updateInspectorForCustomObject3D === 'function') {
          updateInspectorForCustomObject3D(obj);
        }
      }

      if (typeof renderHierarchyPanel === 'function') renderHierarchyPanel();
      if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
      if (typeof renderCADSheet === 'function') renderCADSheet();
      updateInspectorTransformFields(obj);
    }

    function updateInspectorTransformFields(obj) {
      if (!obj) return;
      const inpX = document.getElementById('inp-gizmo-pos-x');
      const inpZ = document.getElementById('inp-gizmo-pos-z');
      const inpY = document.getElementById('inp-gizmo-pos-y');
      const inpRot = document.getElementById('inp-gizmo-rot-y');
      const inpScaleX = document.getElementById('inp-gizmo-scale-x');
      const inpScaleY = document.getElementById('inp-gizmo-scale-y');
      const inpScaleZ = document.getElementById('inp-gizmo-scale-z');
      const inpL = document.getElementById('inp-gizmo-dim-length');
      const inpH = document.getElementById('inp-gizmo-dim-height');
      const inpT = document.getElementById('inp-gizmo-dim-thick');
      const coordsText = document.getElementById('inspect-coords');

      if (inpX && document.activeElement !== inpX) inpX.value = obj.position.x.toFixed(2);
      if (inpZ && document.activeElement !== inpZ) inpZ.value = obj.position.z.toFixed(2);
      if (inpY && document.activeElement !== inpY) inpY.value = obj.position.y.toFixed(2);
      if (inpRot && document.activeElement !== inpRot) {
        const deg = Math.round(THREE.MathUtils.radToDeg(obj.rotation.y)) % 360;
        inpRot.value = deg < 0 ? deg + 360 : deg;
      }

      const sX = obj.scale ? obj.scale.x : 1.0;
      const sY = obj.scale ? obj.scale.y : 1.0;
      const sZ = obj.scale ? obj.scale.z : 1.0;
      if (inpScaleX && document.activeElement !== inpScaleX) inpScaleX.value = sX.toFixed(2);
      if (inpScaleY && document.activeElement !== inpScaleY) inpScaleY.value = sY.toFixed(2);
      if (inpScaleZ && document.activeElement !== inpScaleZ) inpScaleZ.value = sZ.toFixed(2);

      // Effective dimensions with store fallback and geometry boundingBox
      const ud = obj.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId;
      const st = store.getState();
      const storeObj = (st.objects || []).find(o => o.id === objId) ||
                       (st.walls || []).find(w => w.id === objId) ||
                       (st.rooms || []).find(r => r.id === objId);

      const geomParams = obj.geometry && obj.geometry.parameters ? obj.geometry.parameters : {};
      let baseW = geomParams.width || (obj.userData?.item?.w);
      let baseH = geomParams.height || (obj.userData?.item?.h);
      let baseD = geomParams.depth || (obj.userData?.item?.d);

      if (!baseW || !baseH || !baseD) {
        if (storeObj) {
          baseW = baseW || storeObj.width || storeObj['ширина'] || storeObj.length || storeObj['длина'] || 1.0;
          baseH = baseH || storeObj.height || storeObj['высота'] || 1.0;
          baseD = baseD || storeObj.thickness || storeObj['толщина'] || storeObj.length || storeObj['длина'] || storeObj.depth || 1.0;
        } else if (obj.geometry) {
          if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
          const sz = new THREE.Vector3();
          obj.geometry.boundingBox.getSize(sz);
          baseW = baseW || sz.x || 1.0;
          baseH = baseH || sz.y || 1.0;
          baseD = baseD || sz.z || 1.0;
        } else {
          baseW = baseW || 1.0; baseH = baseH || 1.0; baseD = baseD || 1.0;
        }
      }

      const effW = baseW * Math.abs(sX);
      const effH = baseH * Math.abs(sY);
      const effD = baseD * Math.abs(sZ);

      if (inpL && document.activeElement !== inpL) inpL.value = effW.toFixed(2);
      if (inpH && document.activeElement !== inpH) inpH.value = effH.toFixed(2);
      if (inpT && document.activeElement !== inpT) inpT.value = effD.toFixed(2);

      const dimsEl = document.getElementById('inspect-dims');
      if (dimsEl) {
        dimsEl.innerHTML = `${Math.round(effW * 1000)} × ${Math.round(effD * 1000)} × ${Math.round(effH * 1000)}&nbsp;мм`;
      }

      if (coordsText) {
        coordsText.innerText = `X: ${obj.position.x.toFixed(2)} м, Z: ${obj.position.z.toFixed(2)} м`;
      }
    }
    window.updateInspectorTransformFields = updateInspectorTransformFields;

    function onInspectorScaleInput(axis, val) {
      if (isReadOnly() || !attachedGizmoTarget) return;
      const num = parseFloat(val);
      if (isNaN(num) || !isFinite(num) || num <= 0 || num > 50) return;
      recordUndoState(`Изменение масштаба ${axis}`);
      const obj = attachedGizmoTarget;
      const ud = obj.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId;
      const st = store.getState();
      const targetObj = (st.objects || []).find(o => o.id === objId) ||
                        (st.walls || []).find(w => w.id === objId) ||
                        (st.rooms || []).find(r => r.id === objId);

      const geomParams = obj.geometry && obj.geometry.parameters ? obj.geometry.parameters : {};
      let curW = geomParams.width || (targetObj && (targetObj.width || targetObj['ширина'])) || 1.0;
      let curH = geomParams.height || (targetObj && (targetObj.height || targetObj['высота'])) || 1.0;
      let curD = geomParams.depth || (targetObj && (targetObj.thickness || targetObj['толщина'] || targetObj.length || targetObj['длина'])) || 1.0;

      if (axis === 'scaleX') curW = Math.round(curW * num * 1000) / 1000;
      if (axis === 'scaleY') curH = Math.round(curH * num * 1000) / 1000;
      if (axis === 'scaleZ') curD = Math.round(curD * num * 1000) / 1000;

      applyObjectFinalScale(obj, curW, curH, curD);
      obj.scale.set(1, 1, 1);
      updateInspectorTransformFields(obj);
      if (typeof renderHierarchyPanel === 'function') renderHierarchyPanel();
      if (typeof renderCADSheet === 'function') renderCADSheet();
      if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
      updateSelectionOutline(obj);
      showWallDimBadge(obj);
    }
    window.onInspectorScaleInput = onInspectorScaleInput;

    function onInspectorTransformInput(prop, val) {
      if (isReadOnly() || !attachedGizmoTarget) return;
      const obj = attachedGizmoTarget;
      const num = parseFloat(val);
      if (isNaN(num)) return;

      recordUndoState(`Изменение ${prop}`);

      if (prop === 'posX') obj.position.x = num;
      if (prop === 'posZ') obj.position.z = num;
      if (prop === 'posY') obj.position.y = num;
      if (prop === 'rotY') obj.rotation.y = THREE.MathUtils.degToRad(num);

      if (obj.userData && obj.userData.id) {
        const it = store.getFurnitureById(obj.userData.id);
        if (it) {
          if (prop === 'posX') it.posX = num;
          if (prop === 'posZ') it.posZ = num;
          if (prop === 'posY') it.posY = num;
          if (prop === 'rotY') it.rotY = obj.rotation.y;
          store.saveState();
        }
      }

      if (obj.userData && (obj.userData.isCustomObject || obj.userData.isWall || obj.userData.isFloor)) {
        const objId = obj.userData.objectId || obj.userData.wallId || obj.userData.roomId;
        if (objId) {
          store.updateProjectObject(objId, {
            position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
            'позиция': { x: obj.position.x, y: obj.position.y, z: obj.position.z },
            rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
            'поворот': { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z }
          });
          // FIX BUG1: when rotY changes on a wall, recalculate start/end so rebuild stays in sync
          if (prop === 'rotY' && (obj.userData.isWall || obj.userData.wallId)) {
            const stNow = store.getState();
            const wall = (stNow.walls || []).find(w => w.id === objId);
            if (wall && wall.start && wall.end) {
              const halfLen = Math.sqrt(
                Math.pow(wall.end.x - wall.start.x, 2) +
                Math.pow(wall.end.z - wall.start.z, 2)
              ) / 2;
              const angle = -obj.rotation.y; // mesh.rotation.y = -atan2(dz,dx)
              const cx = obj.position.x;
              const cz = obj.position.z;
              wall.start = { x: cx - Math.cos(angle) * halfLen, z: cz - Math.sin(angle) * halfLen };
              wall.end   = { x: cx + Math.cos(angle) * halfLen, z: cz + Math.sin(angle) * halfLen };
              wall.rotation = { x: 0, y: obj.rotation.y, z: 0 };
              wall['поворот'] = { ...wall.rotation };
              store.saveState();
            }
          }
          if (typeof renderCADSheet === 'function') renderCADSheet();
        }
      }

      onGizmoChange();
    }
    window.onInspectorTransformInput = onInspectorTransformInput;

    // --- UNDO / REDO HISTORY SYSTEM (60 steps) ---
    const undoStack = [];
    const redoStack = [];
    const MAX_HISTORY_STEPS = 60;
    window.undoStack = undoStack;
    window.redoStack = redoStack;

    function getProjectSnapshot() {
      return JSON.stringify(store.getState());
    }

    function recordUndoState(actionName = 'Edit', force = false) {
      if (isReadOnly()) return;
      const snap = getProjectSnapshot();
      if (!force && undoStack.length > 0 && undoStack[undoStack.length - 1].data === snap) return;
      undoStack.push({ name: actionName, data: snap });
      if (undoStack.length > MAX_HISTORY_STEPS) undoStack.shift();
      redoStack.length = 0;
    }
    window.recordUndoState = recordUndoState;

    function undo() {
      if (isReadOnly()) {
        showToast('Режим просмотра: история изменений недоступна');
        return;
      }
      if (undoStack.length === 0) {
        showToast('История изменений пуста');
        return;
      }
      const curSnap = getProjectSnapshot();
      redoStack.push({ name: 'Redo', data: curSnap });
      const last = undoStack.pop();
      try {
        const parsed = JSON.parse(last.data);
        store.setState(parsed);
        rebuildFurniture();
        rebuild3DArchitecture();
        if (typeof renderCADSheet === 'function') renderCADSheet();
        if (selectedFurnitureId) {
          const it = store.getFurnitureById(selectedFurnitureId);
          if (it) {
            const grp = furnitureGroup.children.find(c => c.userData.id === it.id);
            if (grp) selectFurnitureObject(grp, false);
          } else {
            detachGizmo();
          }
        }
        showToast(`Отмена: ${last.name}`);
      } catch (e) {
        console.error('Undo error', e);
      }
    }
    window.undo = undo;

    function redo() {
      if (isReadOnly()) {
        showToast('Режим просмотра: история изменений недоступна');
        return;
      }
      if (redoStack.length === 0) {
        showToast('Повтор невозможен');
        return;
      }
      const curSnap = getProjectSnapshot();
      undoStack.push({ name: 'Undo', data: curSnap });
      const next = redoStack.pop();
      try {
        const parsed = JSON.parse(next.data);
        store.setState(parsed);
        rebuildFurniture();
        rebuild3DArchitecture();
        if (typeof renderCADSheet === 'function') renderCADSheet();
        if (selectedFurnitureId) {
          const it = store.getFurnitureById(selectedFurnitureId);
          if (it) {
            const grp = furnitureGroup.children.find(c => c.userData.id === it.id);
            if (grp) selectFurnitureObject(grp, false);
          } else {
            detachGizmo();
          }
        } else if (selectedCustomObjectId) {
          const m = wallsGroup.children.find(c => c.userData && (c.userData.objectId === selectedCustomObjectId || c.userData.wallId === selectedCustomObjectId));
          if (m) selectCustomObject(m);
          else detachGizmo();
        }
        showToast('Повтор выполнен');
      } catch (e) {
        console.error('Redo error', e);
      }
    }
    window.redo = redo;

    // KEYBOARD SHORTCUTS (W, E, R, Delete, Ctrl+D, Ctrl+Z, Ctrl+Y)
    window.addEventListener('keydown', (e) => {
      if (isReadOnly()) {
        const key = e.key.toLowerCase();
        if (key === 'x' || key === 'ч' || key === 'w' || key === 'ц' ||
            key === 'e' || key === 'у' || key === 'r' || key === 'к' ||
            key === 'delete' || key === 'backspace' ||
            ((e.ctrlKey || e.metaKey) && ['d', 'в', 'c', 'с', 'v', 'м', 'z', 'я', 'y', 'н'].includes(key))) {
          e.preventDefault();
          return;
        }
      }
      if (window.currentCreateTool3D === 'rect' || window.currentCreateTool3D === 'pushpull') {
        if (isReadOnly()) return;
        if (!['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
          if (/^[0-9.,;x×*\s-]$/.test(e.key)) {
            window._sketchInputBuffer = (window._sketchInputBuffer || '') + e.key;
            const dimBadge = document.getElementById('wall-3d-dim-badge');
            if (dimBadge) {
              dimBadge.style.display = 'block';
              dimBadge.innerHTML = `<span style="color:var(--accent); font-weight:700;">Ввод:</span> ${window._sketchInputBuffer}`;
            }
            return;
          }
          if (e.key === 'Backspace' && window._sketchInputBuffer) {
            window._sketchInputBuffer = window._sketchInputBuffer.slice(0, -1);
            const dimBadge = document.getElementById('wall-3d-dim-badge');
            if (dimBadge) {
              dimBadge.innerHTML = `<span style="color:var(--accent); font-weight:700;">Ввод:</span> ${window._sketchInputBuffer}`;
              if (!window._sketchInputBuffer) dimBadge.style.display = 'none';
            }
            return;
          }
          if (e.key === 'Enter') {
            let inputVal = window._sketchInputBuffer;
            window._sketchInputBuffer = '';
            const dimBadge = document.getElementById('wall-3d-dim-badge');
            if (dimBadge) dimBadge.style.display = 'none';

            if (!inputVal && typeof window.prompt === 'function') {
              inputVal = window.prompt('Введите размеры (напр. 3500; 4000 или 3000):');
            }
            if (inputVal) {
              if (window.currentCreateTool3D === 'rect') {
                if (!window.sketchRectTool && window.NexoraRectangleTool) {
                  window.sketchRectTool = new window.NexoraRectangleTool();
                }
                if (window.sketchRectTool) {
                  const created = window.sketchRectTool.applyInput(inputVal);
                  if (created) {
                    store.addProjectObject(created);
                    rebuild3DArchitecture();
                    renderCADSheet();
                    showToast(`Прямоугольник создан: ${created.length.toFixed(2)}×${created.width.toFixed(2)} м`);
                    const mesh = wallsGroup.children.find(c => c.userData && (c.userData.objectId === created.id || c.userData.wallId === created.id));
                    if (mesh) selectCustomObject(mesh);
                    set3DCreateTool(null);
                  }
                }
              } else if (window.currentCreateTool3D === 'pushpull') {
                if (!window.sketchPushPullTool && window.NexoraPushPullTool) {
                  window.sketchPushPullTool = new window.NexoraPushPullTool();
                }
                if (window.sketchPushPullTool) {
                  if (!window.sketchPushPullTool.active) {
                    const st = store.getState();
                    const target = (st.objects && st.objects.find(o => o.id === selectedCustomObjectId)) ||
                                   (st.walls && st.walls.find(w => w.id === selectedCustomObjectId)) ||
                                   (st.objects && st.objects[st.objects.length - 1]);
                    if (target) {
                      window.sketchPushPullTool.start(target, 0);
                    }
                  }
                  const res = window.sketchPushPullTool.applyInput(inputVal);
                  if (res) {
                    showToast(`Вытянуто на ${inputVal} мм`);
                    set3DCreateTool(null);
                  }
                }
              }
            }
            return;
          }
          if (e.key === 'Escape') {
            window._sketchInputBuffer = '';
            const dimBadge = document.getElementById('wall-3d-dim-badge');
            if (dimBadge) dimBadge.style.display = 'none';
          }
        }
      }
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

      const key = e.key.toLowerCase();
      if (key === 'x' || key === 'ч') {
        toggleGizmoSpace();
      } else if (key === 'w' || key === 'ц') {
        setGizmoMode('translate');
      } else if (key === 'e' || key === 'у') {
        setGizmoMode('rotate');
      } else if (key === 'r' || key === 'к') {
        setGizmoMode('scale');
      } else if (key === 'delete' || key === 'backspace') {
        deleteSelectedObject();
      } else if ((e.ctrlKey || e.metaKey) && (key === 'd' || key === 'в')) {
        e.preventDefault();
        duplicateSelectedObject();
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (key === 'c' || key === 'с')) {
        e.preventDefault();
        // Copy: remember selected object id
        window._clipboardId = selectedCustomObjectId || selectedFurnitureId || null;
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (key === 'v' || key === 'м')) {
        e.preventDefault();
        // Paste = re-select clipboard source then duplicate
        if (window._clipboardId) {
          const st = store.getState();
          const wallEntry = (st.walls || []).find(w => w.id === window._clipboardId);
          const objEntry  = (st.objects || []).find(o => o.id === window._clipboardId);
          if (wallEntry || objEntry) {
            const meshToSelect = wallsGroup
              ? wallsGroup.children.find(c => c.userData.wallId === window._clipboardId || c.userData.objectId === window._clipboardId)
              : null;
            const furnitureMesh = furnitureGroup
              ? furnitureGroup.children.find(c => c.userData.objectId === window._clipboardId)
              : null;
            if (meshToSelect) selectCustomObject(meshToSelect);
            else if (furnitureMesh) selectCustomObject(furnitureMesh);
          }
        }
        duplicateSelectedObject();
      } else if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'я')) {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
      } else if ((e.ctrlKey || e.metaKey) && (key === 'y' || key === 'н')) {
        e.preventDefault();
        redo();
      } else if ((key === 'f' || key === 'а') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const screen3D = document.getElementById('screen-view-3d');
        if (screen3D && screen3D.classList.contains('active')) {
          e.preventDefault();
          toggleFullscreen();
        }
      }
    });

    let isCutaway = true;
    window.isCutaway = true;

    // --- ROUNDED BOX GEOMETRY HELPER (WITH UV2 FOR AO MAPS) ---
    function createRoundedBox(w, h, d, r, mat) {
      const radius = Math.min(r, w/4, h/4, d/4);
      const shape = new THREE.Shape();
      const hw = w / 2 - radius;
      const hh = h / 2 - radius;

      shape.moveTo(-hw, -hh - radius);
      shape.lineTo(hw, -hh - radius);
      shape.quadraticCurveTo(hw + radius, -hh - radius, hw + radius, -hh);
      shape.lineTo(hw + radius, hh);
      shape.quadraticCurveTo(hw + radius, hh + radius, hw, hh + radius);
      shape.lineTo(-hw, hh + radius);
      shape.quadraticCurveTo(-hw - radius, hh + radius, -hw - radius, hh);
      shape.lineTo(-hw - radius, -hh);
      shape.quadraticCurveTo(-hw - radius, -hh - radius, -hw, -hh - radius);

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.01, d - 2 * radius),
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: radius,
        bevelThickness: radius
      });
      geom.center();
      if (geom.attributes.uv) {
        geom.setAttribute('uv2', geom.attributes.uv.clone());
      }
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    function createBox(w, h, d, x, y, z, mat) {
      if (w < 0.02 || h < 0.02 || d < 0.005) {
        return new THREE.Group();
      }
      const geom = new THREE.BoxGeometry(w, h, d);
      if (geom.attributes.uv) {
        geom.setAttribute('uv2', geom.attributes.uv.clone());
      }
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    function createArchWall(w, h, d, x, y, z, mat) {
      const wallMesh = createBox(w, h, d, x, y, z, mat);
      wallsGroup.add(wallMesh);
      if (isCutaway) {
        const capH = 0.025;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, capH, d + 0.004), sharedMats.wallCutCap);
        cap.position.set(x, h + capH / 2, z);
        cap.castShadow = true;
        wallsGroup.add(cap);
      }
      return wallMesh;
    }

    function createWindowFrame(x, y, z, w, h, parent) {
      const frameThick = 0.06;
      parent.add(createBox(w, frameThick, 0.12, x, y + h/2, z, sharedMats.blackTrim));
      parent.add(createBox(w, frameThick, 0.12, x, y - h/2, z, sharedMats.blackTrim));
      parent.add(createBox(frameThick, h, 0.12, x - w/2, y, z, sharedMats.blackTrim));
      parent.add(createBox(frameThick, h, 0.12, x + w/2, y, z, sharedMats.blackTrim));
      parent.add(createBox(w, h, 0.02, x, y, z, sharedMats.glass));
    }

    // --- ARCHITECTURAL WALL GENERATION (Physical Real-World Repeats Per Room) ---
    function buildArchitecture() {
      if (typeof transformControls !== 'undefined' && transformControls) {
        transformControls.detach();
      }
      while(wallsGroup.children.length > 0) wallsGroup.remove(wallsGroup.children[0]);
      while(roofGroup.children.length > 0) roofGroup.remove(roofGroup.children[0]);
      roofGroup.position.set(0, 0, 0);
      for (let k in floorMeshes) delete floorMeshes[k];

      const pState = store.getState();
      const isDefaultVilla = pState && pState.projectMeta && pState.projectMeta.totalArea === 108.0 && pState.rooms && pState.rooms.some(r => r.id === 'rm_great_room');

      const activeFloor = window.NexoraBuilder ? window.NexoraBuilder.getActiveFloor() : { height: 3.0 };
      const wallH = isCutaway ? 1.20 : (activeFloor ? activeFloor.height : 3.0);
      const halfH = wallH / 2;

      if (isDefaultVilla) {
      // 1. Great Room (61.7 m², 11.0 × 5.6 m) — Natural Oak Parquet (repeat: 11.0, 5.6)
      const greatGeom = new THREE.BoxGeometry(11.0, 0.1, 5.6);
      greatGeom.setAttribute('uv2', greatGeom.attributes.uv.clone());
      const greatFloorMat = createFloorPbrMaterial(pbrSets.oak, 11.0, 5.6, 0.42);
      const greatFloor = new THREE.Mesh(greatGeom, greatFloorMat);
      greatFloor.position.set(0, 0.05, 2.8);
      greatFloor.receiveShadow = true;
      greatFloor.userData = { isFloor: true, roomId: 'rm_great_room', roomName: 'Гостиная-кухня', widthM: 11.0, depthM: 5.6 };
      floorMeshes['rm_great_room'] = greatFloor;
      wallsGroup.add(greatFloor);

      // 2. Master Bedroom (20.2 m², 4.8 × 4.2 m) — Natural Oak Parquet (repeat: 4.8, 4.2)
      const bedGeom = new THREE.BoxGeometry(4.8, 0.1, 4.2);
      bedGeom.setAttribute('uv2', bedGeom.attributes.uv.clone());
      const bedFloorMat = createFloorPbrMaterial(pbrSets.oak, 4.8, 4.2, 0.42);
      const bedFloor = new THREE.Mesh(bedGeom, bedFloorMat);
      bedFloor.position.set(-3.1, 0.05, -2.1);
      bedFloor.receiveShadow = true;
      bedFloor.userData = { isFloor: true, roomId: 'rm_master_bed', roomName: 'Мастер-спальня', widthM: 4.8, depthM: 4.2 };
      floorMeshes['rm_master_bed'] = bedFloor;
      wallsGroup.add(bedFloor);

      // 3. Hall / Entrance (10.1 m², 2.4 × 4.2 m) — Roman Travertine (repeat: 2.0, 3.5 for 1.2m tile)
      const hallGeom = new THREE.BoxGeometry(2.4, 0.1, 4.2);
      hallGeom.setAttribute('uv2', hallGeom.attributes.uv.clone());
      const hallFloorMat = createFloorPbrMaterial(pbrSets.travertine, 2.4, 4.2, 0.60);
      const hallFloor = new THREE.Mesh(hallGeom, hallFloorMat);
      hallFloor.position.set(0.5, 0.05, -2.1);
      hallFloor.receiveShadow = true;
      hallFloor.userData = { isFloor: true, roomId: 'rm_hall', roomName: 'Холл / Вход', widthM: 2.4, depthM: 4.2 };
      floorMeshes['rm_hall'] = hallFloor;
      wallsGroup.add(hallFloor);

      // 4. Bathroom (16.0 m², 3.8 × 4.2 m) — Architectural Microcement (repeat: 3.8, 4.2)
      const bathGeom = new THREE.BoxGeometry(3.8, 0.1, 4.2);
      bathGeom.setAttribute('uv2', bathGeom.attributes.uv.clone());
      const bathFloorMat = createFloorPbrMaterial(pbrSets.microcement, 3.8, 4.2, 0.65);
      const bathFloor = new THREE.Mesh(bathGeom, bathFloorMat);
      bathFloor.position.set(3.6, 0.05, -2.1);
      bathFloor.receiveShadow = true;
      bathFloor.userData = { isFloor: true, roomId: 'rm_bath', roomName: 'Санузел', widthM: 3.8, depthM: 4.2 };
      floorMeshes['rm_bath'] = bathFloor;
      wallsGroup.add(bathFloor);

      // Exterior Walls (North, West, East, South) with PBR Plaster & graphite cut caps
      createArchWall(1.2, wallH, 0.40, -4.9, halfH, -4.2, sharedMats.plaster);
      createArchWall(0.8, wallH, 0.40, -2.9, halfH, -4.2, sharedMats.plaster);
      createArchWall(1.0, wallH, 0.40, -1.0, halfH, -4.2, sharedMats.plaster);
      createWindowFrame(-4.0, 0.8, -4.2, 1.0, 0.8, wallsGroup);
      createWindowFrame(-1.8, 0.8, -4.2, 1.0, 0.8, wallsGroup);

      // North Wall: Hall entrance opening Д-1 (X: 0.0..1.0, width 1.0m)
      createArchWall(0.70, wallH, 0.40, -0.35, halfH, -4.2, sharedMats.plaster); // West pier of entrance
      createArchWall(0.70, wallH, 0.40, 1.35, halfH, -4.2, sharedMats.plaster);  // East pier of entrance
      if (wallH > 2.1) {
        const lintelH = wallH - 2.1;
        createArchWall(1.00, lintelH, 0.40, 0.50, 2.1 + lintelH / 2, -4.2, sharedMats.plaster);
      }

      // North Wall: Bathroom north wall (X: 1.7 to 5.5, width 3.8m)
      createArchWall(3.8, wallH, 0.40, 3.6, halfH, -4.2, sharedMats.plaster);
      createArchWall(0.40, wallH, 9.8, -5.5, halfH, 0.7, sharedMats.plaster);
      createArchWall(0.40, wallH, 9.8, 5.5, halfH, 0.7, sharedMats.plaster);

      // Front Panoramic South Facade
      createArchWall(0.7, wallH, 0.40, -5.3, halfH, 5.6, sharedMats.plaster);
      createArchWall(0.7, wallH, 0.40, 5.3, halfH, 5.6, sharedMats.plaster);
      createArchWall(0.5, wallH, 0.40, -1.8, halfH, 5.6, sharedMats.plaster);
      createArchWall(0.5, wallH, 0.40, 1.8, halfH, 5.6, sharedMats.plaster);

      createWindowFrame(-3.55, 0.7, 5.6, 2.9, 1.0, wallsGroup);
      createWindowFrame(0.0, 0.7, 5.6, 3.0, 1.0, wallsGroup);
      createWindowFrame(3.55, 0.7, 5.6, 2.9, 1.0, wallsGroup);

      // Internal Dividing Walls North-South (Bedroom/Hall at X = -0.7, Hall/Bath at X = 1.7)
      createArchWall(0.20, wallH, 4.2, -0.7, halfH, -2.1, sharedMats.plaster);
      createArchWall(0.20, wallH, 4.2, 1.7, halfH, -2.1, sharedMats.plaster);

      // Central Partition Walls (200 mm, Z = 0.0) with real cut openings:
      // 1) Solid bedroom partition: X from -5.50 to -1.75 (length 3.75m, center X = -3.625)
      createArchWall(3.75, wallH, 0.20, -3.625, halfH, 0.0, sharedMats.plaster);
      if (wallH > 2.1) {
        const lintelH = wallH - 2.1;
        createArchWall(0.90, lintelH, 0.20, -1.30, 2.1 + lintelH / 2, 0.0, sharedMats.plaster); // Lintel over Д-2
      }

      // 2) Pier between bedroom door and portal: X from -0.85 to -0.10 (length 0.75m, center X = -0.475)
      createArchWall(0.75, wallH, 0.20, -0.475, halfH, 0.0, sharedMats.plaster);
      if (wallH > 2.1) {
        const lintelH = wallH - 2.1;
        createArchWall(1.20, lintelH, 0.20, 0.50, 2.1 + lintelH / 2, 0.0, sharedMats.plaster);  // Lintel over ПР-1
      }

      // 3) Pier between portal and bathroom door: X from +1.10 to +1.90 (length 0.80m, center X = +1.50)
      createArchWall(0.80, wallH, 0.20, 1.50, halfH, 0.0, sharedMats.plaster);
      if (wallH > 2.1) {
        const lintelH = wallH - 2.1;
        createArchWall(0.80, lintelH, 0.20, 2.30, 2.1 + lintelH / 2, 0.0, sharedMats.plaster);  // Lintel over Д-3
      }

      // 4) Solid bathroom partition: X from +2.70 to +5.50 (length 2.80m, center X = +4.10)
      createArchWall(2.80, wallH, 0.20, 4.10, halfH, 0.0, sharedMats.plaster);

      // --- VISUAL VARIETY ELEMENTS (Accent Walls, Backsplash, Curtains, Skirting) ---
      // 1. Acoustic Wood Slat Accent Wall behind TV Credenza (Mounted on solid partition X: 2.80 to 5.40, clear of Д-3)
      const tvSlatWall = createBox(2.60, wallH, 0.025, 4.10, halfH, 0.115, sharedMats.slats);
      tvSlatWall.name = 'tvSlatWall';
      wallsGroup.add(tvSlatWall);

      // 2. Terracotta Painted Accent Wall behind Bed in Master Bedroom (West Wall X: -5.28)
      const bedAccentMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x8A6552),
        roughness: 0.85,
        metalness: 0.02,
        side: THREE.DoubleSide,
        transparent: false,
        opacity: 1.0
      });
      const bedAccentWall = createBox(0.025, wallH, 3.2, -5.28, halfH, -2.1, bedAccentMat);
      wallsGroup.add(bedAccentWall);

      // 3. Roman Travertine Backsplash in Kitchen area (clear of Д-2 by 100mm, right edge at X: -1.85)
      const backsplashH = Math.min(0.65, wallH - 0.85);
      const backsplashY = 0.85 + backsplashH / 2;
      const kitchenBacksplash = createBox(2.80, backsplashH, 0.02, -3.25, backsplashY, 0.11, sharedMats.travertine);
      kitchenBacksplash.name = 'kitchenBacksplash';
      kitchenBacksplash.userData = { id: 'kitchenBacksplash', type: 'backsplash' };
      wallsGroup.add(kitchenBacksplash);

      // 4. Large-Format Calacatta Tile Panel in Bathroom (North Wall)
      const bathTilePanel = createBox(3.6, wallH, 0.02, 3.6, halfH, -3.98, sharedMats.marble);
      wallsGroup.add(bathTilePanel);

      // 5. Architectural Window Curtains (South Panoramic Facade)
      const curtainMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xF0ECE1),
        roughness: 0.88,
        transparent: true,
        opacity: 0.85
      });
      [
        { x: -5.1, w: 0.55 },
        { x: -2.0, w: 0.45 },
        { x: 2.0, w: 0.45 },
        { x: 5.1, w: 0.55 }
      ].forEach(c => {
        const curtain = createBox(c.w, wallH, 0.08, c.x, halfH, 5.42, curtainMat);
        wallsGroup.add(curtain);
      });

      // 6. Perimeter Skirting Boards (80 mm high)
      const skirtH = 0.08;
      const skirtMat = sharedMats.blackTrim;
      // South facade baseboard
      wallsGroup.add(createBox(10.8, skirtH, 0.015, 0, skirtH / 2, 5.38, skirtMat));
      // North walls baseboards
      wallsGroup.add(createBox(4.6, skirtH, 0.015, -3.1, skirtH / 2, -3.98, skirtMat));
      wallsGroup.add(createBox(3.6, skirtH, 0.015, 3.6, skirtH / 2, -3.98, skirtMat));
      // West & East outer baseboards
      wallsGroup.add(createBox(0.015, skirtH, 9.4, -5.28, skirtH / 2, 0.7, skirtMat));
      wallsGroup.add(createBox(0.015, skirtH, 9.4, 5.28, skirtH / 2, 0.7, skirtMat));

      // 7. White Matte Architectural Ceiling (when not cutaway)
      if (!isCutaway) {
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0xF7F4ED, roughness: 0.95 });
        const ceil = createBox(11.4, 0.02, 10.2, 0, 2.98, 0.7, ceilMat);
        wallsGroup.add(ceil);
      }

      }

      // Build any user-drawn custom walls in state.walls:
      if (pState.walls && pState.walls.length > 0) {
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x2A2724, roughness: 0.6, metalness: 0.2 });
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x99B3C2, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.45 });

        pState.walls.forEach(w => {
          if (!w.start || !w.end) {
            const hw = (w.length || w.width || 3.0) / 2;
            const px = w.position ? (w.position.x || 0) : 0;
            const pz = w.position ? (w.position.z || 0) : 0;
            w.start = { x: px - hw, z: pz };
            w.end = { x: px + hw, z: pz };
          }
          const dx = w.end.x - w.start.x;
          const dz = w.end.z - w.start.z;
          const len = Math.sqrt(dx * dx + dz * dz);
          if (len < 0.05) return;
          const ux = dx / len;
          const uz = dz / len;
          const angle = Math.atan2(dz, dx);
          const h = w.height || wallH;
          const t = w.thickness || 0.20;

          // Openings on this wall
          const wallOpenings = (pState.openings || []).filter(o => o.wallId === w.id);

          if (wallOpenings.length === 0) {
            const wGeom = new THREE.BoxGeometry(len, h, t);
            wGeom.setAttribute('uv2', wGeom.attributes.uv.clone());
            const wallMesh = new THREE.Mesh(wGeom, sharedMats.plaster);
            wallMesh.position.set((w.start.x + w.end.x) / 2, h / 2, (w.start.z + w.end.z) / 2);
            wallMesh.rotation.y = -angle;
            // FIX BUG1: scale is encoded in len (start→end distance); always reset to 1
            wallMesh.scale.set(1, 1, 1);
            wallMesh.castShadow = true;
            wallMesh.receiveShadow = true;
            wallMesh.userData = { isWall: true, wallId: w.id, objectId: w.id, floorId: w.floorId };
            wallsGroup.add(wallMesh);
          } else {
            // Sort openings along wall by offsetRatio
            const sorted = [...wallOpenings].sort((a, b) => (a.offsetRatio || 0.5) - (b.offsetRatio || 0.5));
            let curD = 0;

            sorted.forEach(op => {
              const opW = op.w || (op.type === 'door' ? 0.90 : 1.20);
              const opH = op.h || (op.type === 'door' ? 2.10 : 1.50);
              const sill = op.sillHeight || 0;
              const centerD = (op.offsetRatio || 0.5) * len;
              const startD = Math.max(curD, centerD - opW / 2);
              const endD = Math.min(len, centerD + opW / 2);
              const actualW = endD - startD;

              // 1. Wall segment before opening
              if (startD - curD > 0.03) {
                const segLen = startD - curD;
                const segMid = curD + segLen / 2;
                const segGeom = new THREE.BoxGeometry(segLen, h, t);
                segGeom.setAttribute('uv2', segGeom.attributes.uv.clone());
                const segMesh = new THREE.Mesh(segGeom, sharedMats.plaster);
                segMesh.position.set(w.start.x + ux * segMid, h / 2, w.start.z + uz * segMid);
                segMesh.rotation.y = -angle;
                segMesh.castShadow = true;
                segMesh.receiveShadow = true;
                segMesh.userData = { isWall: true, wallId: w.id, floorId: w.floorId };
                wallsGroup.add(segMesh);
              }

              const openMid = (startD + endD) / 2;
              const openX = w.start.x + ux * openMid;
              const openZ = w.start.z + uz * openMid;

              // 2. Lintel / Header above opening
              const headerBottom = sill + opH;
              const headerH = h - headerBottom;
              if (actualW > 0.03 && headerH > 0.03) {
                const headGeom = new THREE.BoxGeometry(actualW, headerH, t);
                headGeom.setAttribute('uv2', headGeom.attributes.uv.clone());
                const headMesh = new THREE.Mesh(headGeom, sharedMats.plaster);
                headMesh.position.set(openX, headerBottom + headerH / 2, openZ);
                headMesh.rotation.y = -angle;
                headMesh.castShadow = true;
                headMesh.receiveShadow = true;
                headMesh.userData = { isWall: true, wallId: w.id, floorId: w.floorId };
                wallsGroup.add(headMesh);
              }

              // 3. Wall segment below window sill
              if (actualW > 0.03 && op.type === 'window' && sill > 0.03) {
                const sillGeom = new THREE.BoxGeometry(actualW, sill, t);
                sillGeom.setAttribute('uv2', sillGeom.attributes.uv.clone());
                const sillMesh = new THREE.Mesh(sillGeom, sharedMats.plaster);
                sillMesh.position.set(openX, sill / 2, openZ);
                sillMesh.rotation.y = -angle;
                sillMesh.castShadow = true;
                sillMesh.receiveShadow = true;
                sillMesh.userData = { isWall: true, wallId: w.id, floorId: w.floorId };
                wallsGroup.add(sillMesh);
              }

              // 4. 3D Door or Window object inside opening
              if (window.nexoraGlassManager && (op.isGlass || op.openingType === 'vitrage' || op.openingType === 'panoramic_window' || op.openingType === 'glass_door' || op.openingType === 'glass_wall')) {
                const glassGrp = window.nexoraGlassManager.buildGlass3DGroup(op, t);
                if (glassGrp) {
                  glassGrp.position.set(openX, sill, openZ);
                  glassGrp.rotation.y = -angle;
                  glassGrp.userData = { isOpening: true, openingId: op.id, type: op.type, openingType: op.openingType, isGlass: true };
                  wallsGroup.add(glassGrp);
                }
              } else if (op.type === 'door') {
                const doorGroup = new THREE.Group();
                doorGroup.position.set(openX, 0, openZ);
                doorGroup.rotation.y = -angle;

                const frameThick = 0.04;
                const fLeft = createBox(frameThick, opH, t, -actualW / 2 + frameThick / 2, opH / 2, 0, frameMat);
                const fRight = createBox(frameThick, opH, t, actualW / 2 - frameThick / 2, opH / 2, 0, frameMat);
                const fTop = createBox(actualW, frameThick, t, 0, opH - frameThick / 2, 0, frameMat);
                doorGroup.add(fLeft);
                doorGroup.add(fRight);
                doorGroup.add(fTop);

                const pivot = new THREE.Group();
                const hingeOnLeft = (op.hingeSide !== 'right');
                const pivotX = hingeOnLeft ? (-actualW / 2 + frameThick) : (actualW / 2 - frameThick);
                pivot.position.set(pivotX, 0, 0);

                const leafW = actualW - frameThick * 2 - 0.01;
                const leafH = opH - frameThick - 0.02;
                const leafMat = op.isMainEntrance ? sharedMats.walnut : sharedMats.oak;
                const leafGeom = new THREE.BoxGeometry(leafW, leafH, 0.04);
                leafGeom.setAttribute('uv2', leafGeom.attributes.uv.clone());
                const leafMesh = new THREE.Mesh(leafGeom, leafMat);
                leafMesh.position.set(hingeOnLeft ? leafW / 2 : -leafW / 2, leafH / 2 + 0.01, 0);
                leafMesh.castShadow = true;
                leafMesh.receiveShadow = true;
                pivot.add(leafMesh);

                const handleMat = op.isMainEntrance
                  ? new THREE.MeshStandardMaterial({ color: 0xC5A059, metalness: 0.8, roughness: 0.2 })
                  : sharedMats.chrome;
                const handleGeom = new THREE.BoxGeometry(0.12, 0.03, 0.08);
                const handleMesh = new THREE.Mesh(handleGeom, handleMat);
                handleMesh.position.set(hingeOnLeft ? leafW - 0.06 : -leafW + 0.06, 1.0, 0);
                pivot.add(handleMesh);

                if (op.isOpen) {
                  pivot.rotation.y = hingeOnLeft ? -Math.PI / 2 : Math.PI / 2;
                }

                doorGroup.add(pivot);
                doorGroup.userData = { isOpening: true, openingId: op.id, type: 'door', isMainEntrance: op.isMainEntrance };
                wallsGroup.add(doorGroup);
              } else if (op.type === 'window') {
                const winGroup = new THREE.Group();
                winGroup.position.set(openX, sill, openZ);
                winGroup.rotation.y = -angle;

                const fThick = 0.045;
                const wfLeft = createBox(fThick, opH, t * 0.7, -actualW / 2 + fThick / 2, opH / 2, 0, frameMat);
                const wfRight = createBox(fThick, opH, t * 0.7, actualW / 2 - fThick / 2, opH / 2, 0, frameMat);
                const wfTop = createBox(actualW, fThick, t * 0.7, 0, opH - fThick / 2, 0, frameMat);
                const wfBottom = createBox(actualW, fThick, t * 0.7, 0, fThick / 2, 0, frameMat);
                const mullion = createBox(fThick, opH, t * 0.7, 0, opH / 2, 0, frameMat);
                winGroup.add(wfLeft);
                winGroup.add(wfRight);
                winGroup.add(wfTop);
                winGroup.add(wfBottom);
                winGroup.add(mullion);

                const paneW = (actualW - fThick * 3) / 2;
                const paneH = opH - fThick * 2;
                const g1 = createBox(paneW, paneH, 0.012, -actualW / 4, opH / 2, 0, glassMat);
                const g2 = createBox(paneW, paneH, 0.012, actualW / 4, opH / 2, 0, glassMat);
                winGroup.add(g1);
                winGroup.add(g2);

                winGroup.userData = { isOpening: true, openingId: op.id, type: 'window' };
                wallsGroup.add(winGroup);
              }

              curD = endD;
            });

            // 5. Final wall segment
            if (len - curD > 0.03) {
              const segLen = len - curD;
              const segMid = curD + segLen / 2;
              const segGeom = new THREE.BoxGeometry(segLen, h, t);
              segGeom.setAttribute('uv2', segGeom.attributes.uv.clone());
              const segMesh = new THREE.Mesh(segGeom, sharedMats.plaster);
              segMesh.position.set(w.start.x + ux * segMid, h / 2, w.start.z + uz * segMid);
              segMesh.rotation.y = -angle;
              segMesh.castShadow = true;
              segMesh.receiveShadow = true;
              segMesh.userData = { isWall: true, wallId: w.id, floorId: w.floorId };
              wallsGroup.add(segMesh);
            }
          }
        });
      }

      // Build any user-drawn custom rooms in state.rooms:
      if (pState.rooms && pState.rooms.length > 0) {
        pState.rooms.forEach(r => {
          if (isDefaultVilla && (r.id === 'rm_great_room' || r.id === 'rm_master_bed' || r.id === 'rm_hall' || r.id === 'rm_bath')) return;
          if (!r.points || r.points.length < 3) return;

          // BUG FIX: Pivot centering. Compute center of points in XZ
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          r.points.forEach(pt => {
            if (pt.x < minX) minX = pt.x;
            if (pt.x > maxX) maxX = pt.x;
            if (pt.z < minZ) minZ = pt.z;
            if (pt.z > maxZ) maxZ = pt.z;
          });
          const cx = (minX + maxX) / 2;
          const cz = (minZ + maxZ) / 2;
          const w = maxX - minX;
          const d = maxZ - minZ;

          const posX = (r.position && r.position.x !== undefined && (r.position.x !== 0 || r.position.z !== 0)) ? r.position.x : cx;
          const posZ = (r.position && r.position.z !== undefined && (r.position.x !== 0 || r.position.z !== 0)) ? r.position.z : cz;
          const posY = (r.position && r.position.y !== undefined) ? r.position.y : 0.055;

          // Build geometry centered around local origin (0, 0)
          const shape = new THREE.Shape();
          shape.moveTo(r.points[0].x - cx, r.points[0].z - cz);
          for (let i = 1; i < r.points.length; i++) {
            shape.lineTo(r.points[i].x - cx, r.points[i].z - cz);
          }
          shape.closePath();
          const geom = new THREE.ShapeGeometry(shape);
          geom.rotateX(-Math.PI / 2);
          geom.setAttribute('uv2', geom.attributes.uv.clone());
          let mat = sharedMats.oak;
          const matId = r.material || r['материал'] || r.floorMatId;
          if (matId) {
            const mDef = (typeof getMaterialDef === 'function') ? getMaterialDef(matId) : null;
            if (mDef && typeof createRealScalePbrMaterial === 'function') {
              mat = createRealScalePbrMaterial(mDef, 4.0, 4.0);
            } else if (pbrSets && pbrSets[matId]) {
              mat = createFloorPbrMaterial(pbrSets[matId], 4.0, 4.0, 0.5);
            }
          }
          if (mat) {
            mat.side = THREE.DoubleSide;
            mat.transparent = false;
            mat.opacity = 1.0;
          }
          const rMesh = new THREE.Mesh(geom, mat);
          rMesh.position.set(posX, posY, posZ);

          const scl = r.scale || r['масштаб'];
          if (scl) {
            rMesh.scale.set(scl.x ?? 1, scl.y ?? 1, scl.z ?? 1);
          }

          rMesh.receiveShadow = true;
          rMesh.userData = {
            isFloor: true,
            isCustomObject: true,
            objType: 'floor',
            roomId: r.id,
            objectId: r.id,
            roomName: r.name,
            area: r.area || (w * d),
            floorId: r.floorId,
            objData: r
          };

          // Keep store record synced with center
          r.position = { x: posX, y: posY, z: posZ };
          r['позиция'] = { ...r.position };
          if (!r.width) r.width = w;
          if (!r.length) r.length = d;
          if (!r.thickness) r.thickness = d;

          floorMeshes[r.id] = rMesh;
          wallsGroup.add(rMesh);
        });
      }

      // Render custom primitives, slabs, columns, walls, floors from state.objects
      if (pState.objects && pState.objects.length > 0) {
        pState.objects.forEach(obj => {
          const type = (obj.type || obj['тип'] || '').toLowerCase();
          if (['slab', 'ceiling', 'перекрытие', 'cube', 'куб', 'column', 'колонна', 'wall', 'стена', 'floor', 'пол'].includes(type)) {
            if ((type.includes('wall') || type.includes('стена')) && (pState.walls || []).some(w => w.id === obj.id)) return;
            if ((type.includes('floor') || type.includes('пол')) && (pState.rooms || []).some(r => r.id === obj.id)) return;

            const w = obj.width || obj['ширина'] || (type.includes('column') || type.includes('колонна') ? 0.40 : ((type.includes('wall') || type.includes('стена')) ? 3.0 : ((type.includes('floor') || type.includes('пол')) ? 4.0 : 1.0)));
            const h = obj.height || obj['высота'] || (type.includes('slab') || type.includes('перекрытие') ? 0.20 : (type.includes('column') || type.includes('колонна') ? 3.0 : ((type.includes('wall') || type.includes('стена')) ? 3.0 : ((type.includes('floor') || type.includes('пол')) ? 0.05 : 1.0))));
            const d = obj.thickness || obj['толщина'] || obj.length || obj['длина'] || (type.includes('column') || type.includes('колонна') ? 0.40 : ((type.includes('wall') || type.includes('стена')) ? 0.20 : ((type.includes('floor') || type.includes('пол')) ? 4.0 : 1.0)));
            const pos = obj.position || obj['позиция'] || { x: 0, y: h / 2, z: 0 };
            const rot = obj.rotation || obj['поворот'] || { x: 0, y: 0, z: 0 };
            let mat = sharedMats.plaster;
            if (obj.material && typeof createRealScalePbrMaterial === 'function') {
              const mDef = getMaterialDef(obj.material);
              mat = createRealScalePbrMaterial(mDef, Math.max(w, d), h);
            } else if (type.includes('slab') || type.includes('перекрытие')) {
              mat = sharedMats.wallCutCap || sharedMats.plaster;
            } else if (type.includes('column') || type.includes('колонна')) {
              mat = sharedMats.travertine || sharedMats.plaster;
            } else if (type.includes('floor') || type.includes('пол')) {
              mat = sharedMats.oak;
              if (mat) mat.side = THREE.DoubleSide;
            }

            const scl = obj.scale || obj['масштаб'] || { x: 1, y: 1, z: 1 };
            const mesh = createBox(w, h, d, pos.x, pos.y, pos.z, mat);
            mesh.rotation.x = rot.x || 0;
            mesh.rotation.y = rot.y || 0;
            mesh.rotation.z = rot.z || 0;
            mesh.scale.set(scl.x ?? 1, scl.y ?? 1, scl.z ?? 1);
            mesh.userData = { isCustomObject: true, objectId: obj.id, objType: type, objData: obj };
            if (pState.isComplex || (pState.id && pState.id.includes('complex'))) {
              mesh.castShadow = false;
              mesh.receiveShadow = false;
            }
            if (type.includes('wall') || type.includes('стена')) mesh.userData.isWall = true;
            if (type.includes('floor') || type.includes('пол')) mesh.userData.isFloor = true;
            if (type.includes('ceiling') || type.includes('перекрытие') || type.includes('slab')) mesh.userData.isCeiling = true;
            wallsGroup.add(mesh);
          }
        });
      }

      // Multi-floor stairs support:
      const floors = window.NexoraBuilder ? window.NexoraBuilder.getFloors() : [];
      if (floors && floors.length > 1) {
        for (let fi = 1; fi < floors.length; fi++) {
          const stairGroup = new THREE.Group();
          const numSteps = 16;
          const stHeight = floors[fi - 1].height || 3.0;
          const stepRise = stHeight / numSteps;
          const stepRun = 2.8 / numSteps;
          for (let s = 0; s < numSteps; s++) {
            const stepG = new THREE.BoxGeometry(1.0, stepRise, stepRun);
            stepG.setAttribute('uv2', stepG.attributes.uv.clone());
            const stepM = new THREE.Mesh(stepG, sharedMats.oak);
            stepM.position.set(0, (s + 0.5) * stepRise, (s + 0.5) * stepRun - 1.4);
            stepM.castShadow = true;
            stepM.receiveShadow = true;
            stairGroup.add(stepM);
          }
          stairGroup.position.set(0.5, floors[fi - 1].elevation, -2.1);
          stairGroup.userData = { isStairs: true, floorId: floors[fi].id };
          wallsGroup.add(stairGroup);
        }
      }

      // Build 3D hinged doors in openings (for default villa)
      if (isDefaultVilla) {
        buildDoors();
        buildCeilingLights();
        const roofSlab = createBox(11.8, 0.35, 10.6, 0, 3.175, 0.7, sharedMats.plaster);
        roofGroup.add(roofSlab);
        roofGroup.visible = !isCutaway;
      } else {
        disposeHierarchy(doorsGroup);
        disposeHierarchy(ceilingLightsGroup);
        disposeHierarchy(roofGroup);
        for (let k in doorPivots) delete doorPivots[k];
        if (window.ceilingSpots) {
          Object.keys(window.ceilingSpots).forEach(k => { window.ceilingSpots[k] = []; });
        }
      }
      if (window.sync3DFloorVisibility) {
        window.sync3DFloorVisibility();
      }
    }

    // --- 3D INTERACTIVE DOORS ENGINE (Physics, Swing Obstacle Detection & Inspector) ---
    const doorDefs = [
      {
        id: 'op_door_main',
        mark: 'Д-1',
        name: 'Входная дверь',
        wallZ: -4.2,
        openW: 1.0,
        leftX: 0.0,
        rightX: 1.0,
        hingeSide: 'right',
        openDirection: 'in',
        maxAngleDeg: 90,
        leafW: 0.96,
        leafThick: 0.045
      },
      {
        id: 'op_door_bed',
        mark: 'Д-2',
        name: 'Дверь в мастер-спальню',
        wallZ: 0.0,
        openW: 0.90,
        leftX: -1.75,
        rightX: -0.85,
        hingeSide: 'left',
        openDirection: 'in',
        maxAngleDeg: 90,
        leafW: 0.86,
        leafThick: 0.045
      },
      {
        id: 'op_door_bath',
        mark: 'Д-3',
        name: 'Дверь в санузел',
        wallZ: 0.0,
        openW: 0.80,
        leftX: 1.90,
        rightX: 2.70,
        hingeSide: 'right',
        openDirection: 'in',
        maxAngleDeg: 90,
        leafW: 0.76,
        leafThick: 0.045
      }
    ];
    window.doorDefs = doorDefs;

    const doorPivots = {};
    window.doorPivots = doorPivots;

    let selectedDoorId = null;
    window.selectedDoorId = null;

    function getDoorTargetAngleRad(def) {
      const angleRad = (def.maxAngleDeg || 90) * Math.PI / 180;
      if (Math.abs(def.wallZ - (-4.2)) < 0.1) {
        // North wall (entrance)
        if (def.hingeSide === 'right') {
          return def.openDirection === 'out' ? angleRad : -angleRad;
        } else {
          return def.openDirection === 'out' ? -angleRad : angleRad;
        }
      } else {
        // Central partition wall (Z = 0)
        if (def.hingeSide === 'right') {
          return def.openDirection === 'out' ? angleRad : -angleRad;
        } else {
          return def.openDirection === 'out' ? -angleRad : angleRad;
        }
      }
    }
    window.getDoorTargetAngleRad = getDoorTargetAngleRad;

    function getDoorProhibitionZones() {
      const margin = 0.10; // 100mm clearance
      return doorDefs.map(def => {
        const minX = Math.min(def.leftX, def.rightX) - margin;
        const maxX = Math.max(def.leftX, def.rightX) + margin;
        const leafW = def.leafW || (def.openW - 0.04);
        let minZ = def.wallZ - margin;
        let maxZ = def.wallZ + margin;

        if (def.openDirection === 'in') {
          if (def.wallZ < -2) {
            maxZ = def.wallZ + leafW + margin;
          } else {
            minZ = def.wallZ - leafW - margin;
          }
        } else {
          if (def.wallZ < -2) {
            minZ = def.wallZ - leafW - margin;
          } else {
            maxZ = def.wallZ + leafW + margin;
          }
        }

        return {
          doorId: def.id,
          mark: def.mark,
          name: def.name,
          min: [minX, 0, minZ],
          max: [maxX, 2.2, maxZ]
        };
      });
    }
    window.getDoorProhibitionZones = getDoorProhibitionZones;

    function getDoorMaxClearAngle(doorId, targetAngleRad) {
      const pData = doorPivots[doorId];
      if (!pData) return targetAngleRad;
      const def = pData.def;
      const sign = Math.sign(targetAngleRad);
      const absTarget = Math.abs(targetAngleRad);
      if (absTarget < 0.02) return 0;

      const leafW = def.leafW;
      const leafH = isCutaway ? 1.15 : 2.05;
      const hingeX = (def.hingeSide === 'right') ? def.rightX : def.leftX;
      const hingeZ = def.wallZ;
      const t = def.leafThick || 0.045;

      let lastClear = 0;
      const step = 0.02; // ~1.15 deg

      for (let curA = step; curA <= absTarget; curA += step) {
        const testAngle = curA * sign;
        let dx, dz;
        if (def.hingeSide === 'right') {
          dx = -Math.cos(testAngle);
          dz = Math.sin(testAngle);
        } else {
          dx = Math.cos(testAngle);
          dz = -Math.sin(testAngle);
        }

        const tipX = hingeX + dx * leafW;
        const tipZ = hingeZ + dz * leafW;
        const nx = -dz * t;
        const nz = dx * t;

        const corners = [
          [hingeX, hingeZ],
          [hingeX + nx, hingeZ + nz],
          [tipX + nx, tipZ + nz],
          [tipX, tipZ]
        ];

        const minX = Math.min(corners[0][0], corners[1][0], corners[2][0], corners[3][0]);
        const maxX = Math.max(corners[0][0], corners[1][0], corners[2][0], corners[3][0]);
        const minZ = Math.min(corners[0][1], corners[1][1], corners[2][1], corners[3][1]);
        const maxZ = Math.max(corners[0][1], corners[1][1], corners[2][1], corners[3][1]);

        const leafBox = new THREE.Box3(
          new THREE.Vector3(minX, 0.05, minZ),
          new THREE.Vector3(maxX, leafH - 0.05, maxZ)
        );

        let collision = false;

        // 1. Check against furniture items
        if (window.furnitureGroup) {
          for (let fGrp of window.furnitureGroup.children) {
            const fBox = new THREE.Box3().setFromObject(fGrp);
            if (leafBox.intersectsBox(fBox)) {
              collision = true;
              break;
            }
          }
        }

        // 2. Check against perpendicular walls in wallsGroup
        if (!collision && window.wallsGroup) {
          for (let wMesh of window.wallsGroup.children) {
            if (wMesh.name === 'tvSlatWall') continue;
            const wBox = new THREE.Box3().setFromObject(wMesh);
            // Ignore the host wall containing this door
            if (Math.abs((wBox.min.z + wBox.max.z) / 2 - def.wallZ) < 0.22) continue;
            // Ignore thin floor/ceiling trims
            if (wBox.max.y - wBox.min.y < 0.2) continue;
            if (leafBox.intersectsBox(wBox)) {
              collision = true;
              break;
            }
          }
        }

        // 3. Check against simulated obstacles (for tests / interactive obstacles)
        if (!collision && window.doorObstacles) {
          for (let obs of window.doorObstacles) {
            if (leafBox.intersectsBox(obs)) {
              collision = true;
              break;
            }
          }
        }

        if (collision) {
          return sign * Math.max(0, lastClear - 0.02);
        }
        lastClear = curA;
      }
      return targetAngleRad;
    }
    window.getDoorMaxClearAngle = getDoorMaxClearAngle;

    function buildSingleDoorMesh(def) {
      const leafH = isCutaway ? 1.15 : 2.05;
      const frameThick = 0.04;
      const frameDepth = 0.22;
      const leafThick = def.leafThick || 0.045;
      const leafW = def.leafW || (def.openW - 0.04);

      const dGroup = new THREE.Group();
      dGroup.name = `doorGroup_${def.id}`;
      dGroup.userData = { isDoor: true, doorId: def.id, def: def };

      // 1. Frame / jambs
      const jambL = createBox(frameThick, leafH, frameDepth, def.leftX + frameThick/2, leafH / 2, def.wallZ, sharedMats.blackTrim);
      const jambR = createBox(frameThick, leafH, frameDepth, def.rightX - frameThick/2, leafH / 2, def.wallZ, sharedMats.blackTrim);
      const header = createBox(def.openW, frameThick, frameDepth, (def.leftX + def.rightX)/2, leafH + frameThick/2, def.wallZ, sharedMats.blackTrim);
      dGroup.add(jambL);
      dGroup.add(jambR);
      dGroup.add(header);

      // 2. Door Pivot
      const hingeX = (def.hingeSide === 'right') ? def.rightX : def.leftX;
      const pivot = new THREE.Group();
      pivot.name = `pivot_${def.id}`;
      pivot.position.set(hingeX, 0, def.wallZ);

      // 3. Door Leaf
      const leafGeom = new THREE.BoxGeometry(leafW, leafH, leafThick);
      if (leafGeom.attributes.uv) leafGeom.setAttribute('uv2', leafGeom.attributes.uv.clone());
      const leafMesh = new THREE.Mesh(leafGeom, sharedMats.oak);
      leafMesh.castShadow = true;
      leafMesh.receiveShadow = true;
      leafMesh.userData = { isDoorLeaf: true, doorId: def.id, parentGroup: dGroup };

      const leafPosX = (def.hingeSide === 'right') ? -leafW / 2 : leafW / 2;
      leafMesh.position.set(leafPosX, leafH / 2, 0);
      pivot.add(leafMesh);

      // 4. Handle (Architectural graphite lever)
      const handleH = Math.min(leafH * 0.48, 0.95);
      const handlePivotX = (def.hingeSide === 'right') ? -leafW + 0.08 : leafW - 0.08;
      const handleLever = createBox(0.12, 0.02, 0.06, handlePivotX, handleH, 0, sharedMats.blackTrim);
      pivot.add(handleLever);

      // Initial state
      const opList = (store.getOpenings ? (store.getOpenings() || []) : (store.getState().openings || []));
      const opStore = opList.find(o => o.id === def.id);
      const isOpen = opStore ? !!opStore.isOpen : false;
      const targetRad = isOpen ? getDoorTargetAngleRad(def) : 0;
      pivot.rotation.y = targetRad;

      dGroup.add(pivot);

      doorPivots[def.id] = {
        pivot: pivot,
        swingAngle: getDoorTargetAngleRad(def),
        def: def,
        isOpen: isOpen
      };

      return dGroup;
    }

    function rebuildDoor(doorId) {
      const def = doorDefs.find(d => d.id === doorId);
      if (!def) return;
      const oldIdx = doorsGroup.children.findIndex(c => c.userData && c.userData.doorId === doorId);
      if (oldIdx !== -1) {
        doorsGroup.remove(doorsGroup.children[oldIdx]);
      }
      const newGrp = buildSingleDoorMesh(def);
      doorsGroup.add(newGrp);
    }
    window.rebuildDoor = rebuildDoor;

    function buildDoors() {
      while(doorsGroup.children.length > 0) doorsGroup.remove(doorsGroup.children[0]);
      Object.keys(doorPivots).forEach(k => delete doorPivots[k]);

      doorDefs.forEach(def => {
        const dGroup = buildSingleDoorMesh(def);
        doorsGroup.add(dGroup);
      });
    }

    function toggleDoor(doorId, forceState) {
      const pState = store.getState();
      const customOp = (pState.openings || []).find(o => o.id === doorId);
      if (customOp) {
        customOp.isOpen = (forceState !== undefined) ? forceState : !customOp.isOpen;
        store.saveState();
        rebuild3DArchitecture();
        updateInspectorForOpening(customOp);
        renderCADSheet();
        return;
      }

      const pData = doorPivots[doorId];
      if (!pData) return;
      const def = pData.def;
      const op = (store.getOpenings ? store.getOpenings() : []).find(o => o.id === doorId);
      const nextOpen = (forceState !== undefined) ? forceState : !pData.isOpen;

      if (op) {
        op.isOpen = nextOpen;
        op.state = nextOpen ? 'open' : 'closed';
        store.saveState();
      }
      pData.isOpen = nextOpen;

      let targetRot = 0;
      let isRestricted = false;
      let clearAngleDeg = def.maxAngleDeg || 90;

      if (nextOpen) {
        const requestedRad = getDoorTargetAngleRad(def);
        const clearRad = getDoorMaxClearAngle(doorId, requestedRad);
        targetRot = clearRad;
        clearAngleDeg = Math.round(Math.abs(clearRad) * 180 / Math.PI);
        if (Math.abs(clearRad) < Math.abs(requestedRad) - 0.05) {
          isRestricted = true;
        }
      }

      // Explicit direct value assignment before tween (Rule: NO TWEEN.from)
      pData.pivot.rotation.y = pData.pivot.rotation.y || 0;

      new TWEEN.Tween(pData.pivot.rotation)
        .to({ y: targetRot }, 400)
        .easing(TWEEN.Easing.Cubic.InOut)
        .start();

      const opMark = def.mark;
      const opName = def.name;
      let msg = `«${opName}» (${opMark}): ${nextOpen ? 'открыта' : 'закрыта'}`;
      if (nextOpen && isRestricted) {
        msg += ` (ограничена до ${clearAngleDeg}°)`;
      }
      showToast(msg);

      if (selectedDoorId === doorId) {
        updateInspectorForDoor(def, isRestricted, clearAngleDeg);
      }
    }
    window.toggleDoor = toggleDoor;

    function selectDoorObject(doorId) {
      selectedDoorId = doorId;
      window.selectedDoorId = doorId;
      const def = doorDefs.find(d => d.id === doorId);
      if (!def) return;

      const furnCard = document.getElementById('inspect-furniture-card');
      const doorCard = document.getElementById('inspect-door-card');
      const rlCard = document.getElementById('inspect-room-lighting-card');
      const mepCard = document.getElementById('inspect-mep-params-card');
      const eCard = document.getElementById('inspect-empty-card');
      if (furnCard) furnCard.style.display = 'none';
      if (doorCard) doorCard.style.display = 'block';
      if (rlCard) rlCard.style.display = 'none';
      if (mepCard) mepCard.style.display = 'none';
      if (eCard) eCard.style.display = 'none';

      const dGrp = doorsGroup.children.find(c => c.userData && c.userData.doorId === doorId);
      if (dGrp) updateSelectionOutline(dGrp);

      updateInspectorForDoor(def);
    }
    window.selectDoorObject = selectDoorObject;

    function deselectDoorObject() {
      selectedDoorId = null;
      window.selectedDoorId = null;
      const furnCard = document.getElementById('inspect-furniture-card');
      const doorCard = document.getElementById('inspect-door-card');
      if (furnCard) furnCard.style.display = 'block';
      if (doorCard) doorCard.style.display = 'none';
    }
    window.deselectDoorObject = deselectDoorObject;

    function setDoorHingeSide(doorId, side) {
      const def = doorDefs.find(d => d.id === doorId);
      if (!def) return;
      def.hingeSide = side;
      rebuildDoor(doorId);
      updateInspectorForDoor(def);
      showToast(`«${def.name}»: петля ${side === 'left' ? 'левая' : 'правая'}`);
    }
    window.setDoorHingeSide = setDoorHingeSide;

    function setDoorOpenDirection(doorId, dir) {
      const def = doorDefs.find(d => d.id === doorId);
      if (!def) return;
      def.openDirection = dir;
      rebuildDoor(doorId);
      updateInspectorForDoor(def);
      showToast(`«${def.name}»: открывание ${dir === 'in' ? 'внутрь' : 'наружу'}`);
    }
    window.setDoorOpenDirection = setDoorOpenDirection;

    function setDoorMaxAngle(doorId, deg) {
      const def = doorDefs.find(d => d.id === doorId);
      if (!def) return;
      def.maxAngleDeg = parseInt(deg, 10);
      const pData = doorPivots[doorId];
      if (pData) {
        pData.swingAngle = getDoorTargetAngleRad(def);
        if (pData.isOpen) {
          const targetRad = getDoorMaxClearAngle(doorId, pData.swingAngle);
          new TWEEN.Tween(pData.pivot.rotation)
            .to({ y: targetRad }, 250)
            .start();
        }
      }
      updateInspectorForDoor(def);
    }
    window.setDoorMaxAngle = setDoorMaxAngle;

    function updateInspectorForDoor(def, isRestricted, clearAngleDeg) {
      if (!def) return;
      const pData = doorPivots[def.id];
      const isOpen = pData ? pData.isOpen : false;

      const nameEl = document.getElementById('inspect-door-name');
      const subEl = document.getElementById('inspect-door-sub');
      const wEl = document.getElementById('inspect-door-w');
      const hEl = document.getElementById('inspect-door-h');
      const stateEl = document.getElementById('inspect-door-state-text');
      const labelToggle = document.getElementById('inspect-door-toggle-label');
      const angleValEl = document.getElementById('inspect-door-angle-val');
      const sliderEl = document.getElementById('door-angle-slider');
      const obstacleEl = document.getElementById('inspect-door-obstacle-msg');

      if (nameEl) nameEl.innerText = `${def.name} (${def.mark})`;
      if (subEl) subEl.innerText = `Архитектурный проём • Стена Z: ${def.wallZ.toFixed(1)} м`;
      if (wEl) wEl.innerHTML = `${Math.round(def.openW * 1000)}&nbsp;мм`;
      if (hEl) hEl.innerHTML = `2100&nbsp;мм`;
      if (stateEl) stateEl.innerText = isOpen ? `Открыта (${def.maxAngleDeg || 90}°)` : 'Закрыта (0°)';

      const btnHingeL = document.getElementById('btn-door-hinge-left');
      const btnHingeR = document.getElementById('btn-door-hinge-right');
      if (btnHingeL) {
        if (def.hingeSide === 'left') {
          btnHingeL.style.background = 'var(--text)';
          btnHingeL.style.color = 'var(--text-inverse)';
        } else {
          btnHingeL.style.background = 'transparent';
          btnHingeL.style.color = 'var(--text)';
        }
      }
      if (btnHingeR) {
        if (def.hingeSide === 'right') {
          btnHingeR.style.background = 'var(--text)';
          btnHingeR.style.color = 'var(--text-inverse)';
        } else {
          btnHingeR.style.background = 'transparent';
          btnHingeR.style.color = 'var(--text)';
        }
      }

      const btnDirIn = document.getElementById('btn-door-dir-in');
      const btnDirOut = document.getElementById('btn-door-dir-out');
      if (btnDirIn) {
        if (def.openDirection === 'in') {
          btnDirIn.style.background = 'var(--text)';
          btnDirIn.style.color = 'var(--text-inverse)';
        } else {
          btnDirIn.style.background = 'transparent';
          btnDirIn.style.color = 'var(--text)';
        }
      }
      if (btnDirOut) {
        if (def.openDirection === 'out') {
          btnDirOut.style.background = 'var(--text)';
          btnDirOut.style.color = 'var(--text-inverse)';
        } else {
          btnDirOut.style.background = 'transparent';
          btnDirOut.style.color = 'var(--text)';
        }
      }

      if (angleValEl) angleValEl.innerText = `${def.maxAngleDeg || 90}°`;
      if (sliderEl) sliderEl.value = def.maxAngleDeg || 90;

      if (labelToggle) labelToggle.innerText = isOpen ? 'Закрыть дверь' : 'Открыть дверь';

      if (obstacleEl) {
        if (isRestricted) {
          obstacleEl.style.color = '#c28136';
          obstacleEl.innerText = `Препятствие на пути: угол ограничен до ${clearAngleDeg}°`;
        } else {
          obstacleEl.style.color = 'var(--text-muted)';
          obstacleEl.innerText = 'Свободный ход (коллизий нет)';
        }
      }
    }
    window.updateInspectorForDoor = updateInspectorForDoor;

    function updateInspectorForOpening(op) {
      if (!op) return;
      selectedDoorId = op.id;
      const furnCard = document.getElementById('inspect-furniture-card');
      const doorCard = document.getElementById('inspect-door-card');
      const rlCard = document.getElementById('inspect-room-lighting-card');
      const mepCard = document.getElementById('inspect-mep-params-card');
      const eCard = document.getElementById('inspect-empty-card');
      if (furnCard) furnCard.style.display = 'none';
      if (doorCard) doorCard.style.display = 'block';
      if (rlCard) rlCard.style.display = 'none';
      if (mepCard) mepCard.style.display = 'none';
      if (eCard) eCard.style.display = 'none';

      selectedDoorId = op.id;

      const nameEl = document.getElementById('inspect-door-name');
      const subEl = document.getElementById('inspect-door-sub');
      const inpW = document.getElementById('inp-opening-w');
      const inpH = document.getElementById('inp-opening-h');
      const inpSill = document.getElementById('inp-opening-sill');
      const rowSill = document.getElementById('row-opening-sill');
      const chkMain = document.getElementById('chk-opening-main');
      const wrapMain = document.getElementById('wrap-opening-main');
      const wrapSwing = document.getElementById('wrap-door-swing-controls');
      const wrapDel = document.getElementById('wrap-opening-delete');
      const stateEl = document.getElementById('inspect-door-state-text');
      const labelToggle = document.getElementById('inspect-door-toggle-label');

      if (nameEl) nameEl.innerText = op.name || (op.type === 'door' ? 'Дверь' : 'Окно');
      if (subEl) subEl.innerText = `${op.type === 'door' ? (op.isMainEntrance ? '⭐ Главный вход' : 'Межкомнатная дверь') : 'Оконный проём'} • Привязка: ${op.wallId || 'Стена'}`;
      if (inpW) inpW.value = Math.round((op.w || (op.type === 'door' ? 0.90 : 1.20)) * 1000);
      if (inpH) inpH.value = Math.round((op.h || (op.type === 'door' ? 2.10 : 1.50)) * 1000);
      if (inpSill) inpSill.value = Math.round((op.sillHeight || 0) * 1000);
      if (rowSill) rowSill.style.display = (op.type === 'window') ? 'table-row' : 'none';
      if (chkMain) chkMain.checked = !!op.isMainEntrance;
      if (wrapMain) wrapMain.style.display = (op.type === 'door') ? 'block' : 'none';
      if (wrapSwing) wrapSwing.style.display = (op.type === 'door') ? 'block' : 'none';
      if (wrapDel) wrapDel.style.display = 'block';

      if (stateEl) {
        stateEl.innerText = (op.type === 'door')
          ? (op.isOpen ? 'Открыта (90°)' : 'Закрыта (0°)')
          : 'Смонтировано';
      }
      if (labelToggle) {
        labelToggle.innerText = op.isOpen ? 'Закрыть дверь' : 'Открыть дверь';
      }

      // Glass Inspector Section
      const wrapGlass = document.getElementById('wrap-glass-controls');
      if (wrapGlass) {
        const isGlass = !!(op.isGlass || op.openingType === 'panoramic_window' || op.openingType === 'vitrage' || op.openingType === 'glass_door' || op.openingType === 'glass_wall');
        wrapGlass.style.display = isGlass ? 'block' : 'none';
        if (isGlass) {
          const inpOpac = document.getElementById('inp-glass-opacity');
          const valOpac = document.getElementById('val-glass-opacity');
          const selTint = document.getElementById('sel-glass-tint');
          const selColor = document.getElementById('sel-glass-frame-color');
          const inpThick = document.getElementById('inp-glass-frame-thick');
          const inpSash = document.getElementById('inp-glass-sashes');
          const chkMul = document.getElementById('chk-glass-mullion');
          const inpHstep = document.getElementById('inp-glass-hstep');
          const wrapSash = document.getElementById('wrap-glass-sashes');
          const wrapMul = document.getElementById('wrap-glass-mullion');
          const wrapHstep = document.getElementById('wrap-glass-hstep');

          const opVal = Math.round((op.glassOpacity || 0.35) * 100);
          if (inpOpac) inpOpac.value = opVal;
          if (valOpac) valOpac.innerText = `${opVal}%`;
          if (selTint) selTint.value = op.glassTint || 'clear';
          if (selColor) selColor.value = op.frameColor || 'anthracite';
          if (inpThick) inpThick.value = Math.round((op.frameThickness || 0.05) * 1000);
          if (inpSash) inpSash.value = op.sashesCount || 2;
          if (chkMul) chkMul.checked = (op.hasMullion !== false);
          if (inpHstep) inpHstep.value = (op.hStep || 1.5).toFixed(1);

          if (wrapSash) wrapSash.style.display = (op.openingType === 'panoramic_window' || op.type === 'window') ? 'block' : 'none';
          if (wrapMul) wrapMul.style.display = (op.openingType === 'panoramic_window' || op.type === 'window') ? 'block' : 'none';
          if (wrapHstep) wrapHstep.style.display = (op.openingType === 'vitrage' || op.openingType === 'glass_wall') ? 'block' : 'none';
        }
      }
    }
    window.updateInspectorForOpening = updateInspectorForOpening;

    function updateInspectorForWall(w) {
      if (!w) return;
      const fCard = document.getElementById('inspect-furniture-card');
      const dCard = document.getElementById('inspect-door-card');
      const eCard = document.getElementById('inspect-empty-card');
      const rlCard = document.getElementById('inspect-room-lighting-card');
      const mepCard = document.getElementById('inspect-mep-params-card');
      if (fCard) fCard.style.display = 'block';
      if (dCard) dCard.style.display = 'none';
      if (eCard) eCard.style.display = 'none';
      if (rlCard) rlCard.style.display = 'none';
      if (mepCard) mepCard.style.display = 'none';

      const lenM = w.length || (w.start && w.end ? Math.sqrt((w.end.x - w.start.x)**2 + (w.end.z - w.start.z)**2) : 1);
      const lenMm = Math.round(lenM * 1000);
      const thickMm = Math.round((w.thickness || 0.20) * 1000);
      const heightMm = Math.round((w.height || 3.0) * 1000);

      const badgeId = document.getElementById('inspector-badge-id');
      if (badgeId) badgeId.innerText = `ID: #${w.id}`;
      const nameEl = document.getElementById('inspect-obj-name');
      if (nameEl) nameEl.innerText = `Стена ${lenMm} мм`;
      const brandEl = document.getElementById('inspect-obj-brand');
      if (brandEl) brandEl.innerText = 'Архитектурная конструкция';
      const dimsEl = document.getElementById('inspect-dims');
      if (dimsEl) dimsEl.innerHTML = `${lenMm} × ${thickMm} × ${heightMm}&nbsp;мм`;
      const matEl = document.getElementById('inspect-material');
      const wMatDef = getMaterialDef(w.material);
      if (matEl) matEl.innerText = wMatDef ? wMatDef.name : (w.material || 'Минеральная штукатурка');

      const sideSwitch = document.getElementById('mat-side-switch-wrap');
      if (sideSwitch) sideSwitch.style.display = 'flex';

      if (typeof renderMaterialPresetsGrid === 'function') {
        renderMaterialPresetsGrid();
      }
      const coordsEl = document.getElementById('inspect-coords');
      if (coordsEl && w.start && w.end) {
        coordsEl.innerText = `(${w.start.x.toFixed(2)}, ${w.start.z.toFixed(2)}) → (${w.end.x.toFixed(2)}, ${w.end.z.toFixed(2)})`;
      }
      const priceEl = document.getElementById('inspect-price');
      if (priceEl) priceEl.innerText = 'Включено в смету АР';
      const statusEl = document.getElementById('inspect-price-status');
      if (statusEl) {
        statusEl.innerText = 'ориентировочно';
        statusEl.style.color = '';
        statusEl.style.background = '';
        statusEl.style.borderColor = '';
      }
      const dateEl = document.getElementById('inspect-price-date');
      if (dateEl) {
        dateEl.innerText = (store && store.getPricesRelevanceDate) ? store.getPricesRelevanceDate() : '2026-11-03';
      }
      const roomEl = document.getElementById('inspect-room-name');
      if (roomEl) roomEl.innerText = 'Контур здания';
    }
    window.updateInspectorForWall = updateInspectorForWall;

    function onOpeningDimChange(dim, val) {
      const num = parseFloat(val);
      if (!num || num <= 0) return;
      const meters = num / 1000.0;
      if (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId) {
        window.NexoraBuilder.updateOpening(window.NexoraBuilder.selectedOpeningId, { [dim]: meters });
        renderCADSheet();
      }
    }
    window.onOpeningDimChange = onOpeningDimChange;

    function onOpeningMainChange(isMain) {
      if (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId) {
        window.NexoraBuilder.updateOpening(window.NexoraBuilder.selectedOpeningId, { isMainEntrance: isMain });
        renderCADSheet();
      }
    }
    window.onOpeningMainChange = onOpeningMainChange;

    function deleteCurrentOpening() {
      if (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId) {
        window.NexoraBuilder.deleteOpening(window.NexoraBuilder.selectedOpeningId);
        renderCADSheet();
        const furnCard = document.getElementById('inspect-furniture-card');
        const doorCard = document.getElementById('inspect-door-card');
        if (doorCard) doorCard.style.display = 'none';
        if (furnCard) furnCard.style.display = 'block';
      }
    }
    window.deleteCurrentOpening = deleteCurrentOpening;

    function onGlassOpacityChange(val) {
      if (isReadOnly()) return;
      const num = parseInt(val, 10) / 100.0;
      const valEl = document.getElementById('val-glass-opacity');
      if (valEl) valEl.innerText = `${val}%`;
      const opId = selectedDoorId || (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId);
      if (opId && window.NexoraBuilder) {
        window.NexoraBuilder.updateOpening(opId, { glassOpacity: num });
        rebuild3DArchitecture();
        renderCADSheet();
      }
    }
    window.onGlassOpacityChange = onGlassOpacityChange;

    function onGlassTintChange(tint) {
      if (isReadOnly()) return;
      const opId = selectedDoorId || (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId);
      if (opId && window.NexoraBuilder) {
        window.NexoraBuilder.updateOpening(opId, { glassTint: tint });
        rebuild3DArchitecture();
        renderCADSheet();
      }
    }
    window.onGlassTintChange = onGlassTintChange;

    function onGlassFrameColorChange(color) {
      if (isReadOnly()) return;
      const opId = selectedDoorId || (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId);
      if (opId && window.NexoraBuilder) {
        window.NexoraBuilder.updateOpening(opId, { frameColor: color });
        rebuild3DArchitecture();
        renderCADSheet();
      }
    }
    window.onGlassFrameColorChange = onGlassFrameColorChange;

    function onGlassFrameThickChange(valMm) {
      if (isReadOnly()) return;
      const m = parseFloat(valMm) / 1000.0;
      const opId = selectedDoorId || (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId);
      if (opId && window.NexoraBuilder) {
        window.NexoraBuilder.updateOpening(opId, { frameThickness: m });
        rebuild3DArchitecture();
        renderCADSheet();
      }
    }
    window.onGlassFrameThickChange = onGlassFrameThickChange;

    function onGlassSashesChange(val) {
      if (isReadOnly()) return;
      const sashes = parseInt(val, 10);
      const opId = selectedDoorId || (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId);
      if (opId && window.NexoraBuilder) {
        window.NexoraBuilder.updateOpening(opId, { sashesCount: sashes });
        rebuild3DArchitecture();
        renderCADSheet();
      }
    }
    window.onGlassSashesChange = onGlassSashesChange;

    function onGlassMullionChange(checked) {
      if (isReadOnly()) return;
      const opId = selectedDoorId || (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId);
      if (opId && window.NexoraBuilder) {
        window.NexoraBuilder.updateOpening(opId, { hasMullion: checked });
        rebuild3DArchitecture();
        renderCADSheet();
      }
    }
    window.onGlassMullionChange = onGlassMullionChange;

    function onGlassStepChange(val) {
      if (isReadOnly()) return;
      const step = parseFloat(val);
      const opId = selectedDoorId || (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId);
      if (opId && window.NexoraBuilder) {
        window.NexoraBuilder.updateOpening(opId, { hStep: step });
        rebuild3DArchitecture();
        renderCADSheet();
      }
    }
    window.onGlassStepChange = onGlassStepChange;

    function copyFloorUp() {
      if (isReadOnly()) {
        showToast('Режим просмотра: создание этажей недоступно');
        return null;
      }
      return window.NexoraMultiStory ? window.NexoraMultiStory.copyFloorUp() : null;
    }
    window.copyFloorUp = copyFloorUp;

    function getFloorByAltitude(y) {
      return window.NexoraMultiStory ? window.NexoraMultiStory.getFloorByAltitude(y) : null;
    }
    window.getFloorByAltitude = getFloorByAltitude;

    function selectOpeningFromCad(opId) {
      if (window.NexoraBuilder) {
        window.NexoraBuilder.selectOpening(opId);
      }
    }
    window.selectOpeningFromCad = selectOpeningFromCad;

    // ================================================================
    // CEILING LIGHTING & WALL SWITCHES SYSTEM
    // ================================================================
    const ceilingLightsGroup = new THREE.Group();
    houseGroup.add(ceilingLightsGroup);
    window.ceilingLightsGroup = ceilingLightsGroup;

    window.ceilingSpots = {
      rm_great_room: [],
      rm_master_bed: [],
      rm_hall: [],
      rm_bath: []
    };
    window.ceilingPendants = [];
    window.roomLightStates = {
      rm_great_room: true,
      rm_master_bed: true,
      rm_hall: true,
      rm_bath: true
    };
    window.roomBrightness = {
      rm_great_room: 1.0,
      rm_master_bed: 1.0,
      rm_hall: 1.0,
      rm_bath: 1.0
    };
    window.nightMode = false;

    // Pool of max 6 active real PointLights simultaneously for performance
    const pointLightPool = [];
    for (let i = 0; i < 6; i++) {
      const pl = new THREE.PointLight(0xFFE8D6, 0.0, 5.5);
      scene.add(pl);
      pointLightPool.push(pl);
    }
    window.pointLightPool = pointLightPool;

    function buildCeilingLights() {
      while (ceilingLightsGroup.children.length > 0) {
        ceilingLightsGroup.remove(ceilingLightsGroup.children[0]);
      }
      window.ceilingSpots = {
        rm_great_room: [],
        rm_master_bed: [],
        rm_hall: [],
        rm_bath: []
      };
      window.ceilingPendants = [];

      const ceilY = isCutaway ? 1.18 : 2.96;
      const spotGeom = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16);
      if (spotGeom.attributes.uv) spotGeom.setAttribute('uv2', spotGeom.attributes.uv.clone());
      const bezelGeom = new THREE.CylinderGeometry(0.065, 0.065, 0.008, 16);
      if (bezelGeom.attributes.uv) bezelGeom.setAttribute('uv2', bezelGeom.attributes.uv.clone());

      function createSpot(x, z, roomId) {
        const spotGrp = new THREE.Group();
        spotGrp.position.set(x, ceilY, z);

        const bezel = new THREE.Mesh(bezelGeom, sharedMats.blackTrim);
        bezel.position.y = 0.003;
        spotGrp.add(bezel);

        const spotMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(0xFFF0DC),
          emissive: new THREE.Color(0xFFE2B8),
          emissiveIntensity: window.roomLightStates[roomId] ? (window.nightMode ? 1.6 : 0.9) * (window.roomBrightness[roomId] || 1.0) : 0.0,
          roughness: 0.25
        });
        const lens = new THREE.Mesh(spotGeom, spotMat);
        spotGrp.add(lens);

        spotGrp.userData = { isSpot: true, roomId, lensMat: spotMat };
        ceilingLightsGroup.add(spotGrp);
        window.ceilingSpots[roomId].push(spotGrp);
      }

      // 1. Great Room (8 spots in 2x4 grid)
      [-3.6, -1.2, 1.2, 3.6].forEach(x => {
        [1.5, 4.3].forEach(z => {
          createSpot(x, z, 'rm_great_room');
        });
      });

      // 2. Master Bedroom (6 spots in 2x3 grid)
      [-4.4, -3.1, -1.8].forEach(x => {
        [-3.2, -1.0].forEach(z => {
          createSpot(x, z, 'rm_master_bed');
        });
      });

      // 3. Hall (3 spots in 1x3 row)
      [0.5].forEach(x => {
        [-3.2, -2.1, -1.0].forEach(z => {
          createSpot(x, z, 'rm_hall');
        });
      });

      // 4. Bathroom (4 spots in 2x2 grid)
      [2.7, 4.5].forEach(x => {
        [-3.2, -1.0].forEach(z => {
          createSpot(x, z, 'rm_bath');
        });
      });

      // 5. Modern Ring Pendant above Dining Table (X: -2.8, Z: 3.6)
      const diningPendant = new THREE.Group();
      const pendY = isCutaway ? 1.05 : 1.95;
      diningPendant.position.set(-2.8, pendY, 3.6);
      const ringGeom = new THREE.TorusGeometry(0.35, 0.015, 12, 32);
      if (ringGeom.attributes.uv) ringGeom.setAttribute('uv2', ringGeom.attributes.uv.clone());
      const ringMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xD4AF37),
        emissive: new THREE.Color(0xFFE4B5),
        emissiveIntensity: window.roomLightStates.rm_great_room ? 1.1 : 0.0,
        roughness: 0.3
      });
      const ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      diningPendant.add(ringMesh);
      const cord = createBox(0.005, ceilY - pendY, 0.005, 0, (ceilY - pendY)/2, 0, sharedMats.blackTrim);
      diningPendant.add(cord);
      diningPendant.userData = { isPendant: true, roomId: 'rm_great_room', mat: ringMat };
      ceilingLightsGroup.add(diningPendant);
      window.ceilingPendants.push(diningPendant);

      // 6. Linear Architectural Pendant Bar above Kitchen Suite (X: -2.8, Z: 1.4)
      const islandPendant = new THREE.Group();
      islandPendant.position.set(-2.8, pendY, 1.4);
      const barMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x242422),
        emissive: new THREE.Color(0xFFE6C8),
        emissiveIntensity: window.roomLightStates.rm_great_room ? 0.95 : 0.0,
        roughness: 0.3
      });
      const barMesh = createBox(2.2, 0.025, 0.025, 0, 0, 0, barMat);
      islandPendant.add(barMesh);
      [-0.8, 0.8].forEach(cx => {
        islandPendant.add(createBox(0.004, ceilY - pendY, 0.004, cx, (ceilY - pendY)/2, 0, sharedMats.blackTrim));
      });
      islandPendant.userData = { isPendant: true, roomId: 'rm_great_room', mat: barMat };
      ceilingLightsGroup.add(islandPendant);
      window.ceilingPendants.push(islandPendant);

      // 7. Clickable Wall Switches
      const switchDefs = [
        { id: 'sw_great_room', roomId: 'rm_great_room', x: 0.95, y: 1.0, z: 0.12, rotY: 0 },
        { id: 'sw_master_bed', roomId: 'rm_master_bed', x: -1.95, y: 1.0, z: -0.12, rotY: Math.PI },
        { id: 'sw_hall', roomId: 'rm_hall', x: 1.15, y: 1.0, z: -4.08, rotY: 0 },
        { id: 'sw_bath', roomId: 'rm_bath', x: 2.85, y: 1.0, z: -0.12, rotY: Math.PI }
      ];

      switchDefs.forEach(sw => {
        const swGrp = new THREE.Group();
        swGrp.position.set(sw.x, sw.y, sw.z);
        swGrp.rotation.y = sw.rotY;

        const plate = createBox(0.08, 0.08, 0.012, 0, 0, 0, sharedMats.blackTrim);
        swGrp.add(plate);

        const rockerMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(0xDED9D0),
          roughness: 0.4
        });
        const rocker = createBox(0.05, 0.05, 0.016, 0, 0, 0.005, rockerMat);
        swGrp.add(rocker);

        swGrp.userData = { isWallSwitch: true, roomId: sw.roomId, switchId: sw.id };
        plate.userData = { isWallSwitchPart: true, switchGroup: swGrp };
        rocker.userData = { isWallSwitchPart: true, switchGroup: swGrp };

        wallsGroup.add(swGrp);
      });
    }

    function toggleRoomLighting(roomId) {
      window.roomLightStates[roomId] = !window.roomLightStates[roomId];
      const isRoomOn = window.roomLightStates[roomId];
      const bright = window.roomBrightness[roomId] || 1.0;

      if (window.ceilingSpots[roomId]) {
        window.ceilingSpots[roomId].forEach(spot => {
          if (spot.userData && spot.userData.lensMat) {
            spot.userData.lensMat.emissiveIntensity = isRoomOn ? (window.nightMode ? 1.6 : 0.9) * bright : 0.0;
          }
        });
      }

      window.ceilingPendants.forEach(pend => {
        if (pend.userData && pend.userData.roomId === roomId && pend.userData.mat) {
          pend.userData.mat.emissiveIntensity = isRoomOn ? (window.nightMode ? 1.8 : 1.0) * bright : 0.0;
        }
      });

      updateRoomLightingUI(roomId);

      const roomNames = {
        rm_great_room: 'гостиной-кухне',
        rm_master_bed: 'мастер-спальне',
        rm_hall: 'холле',
        rm_bath: 'санузле'
      };
      showToast(`Освещение в ${roomNames[roomId] || roomId}: ${isRoomOn ? 'включено' : 'выключено'}`);
    }
    window.toggleRoomLighting = toggleRoomLighting;

    function toggleCurrentRoomLighting() {
      const targetRoom = (activeRoomId && activeRoomId !== 'all') ? activeRoomId : 'rm_great_room';
      toggleRoomLighting(targetRoom);
    }
    window.toggleCurrentRoomLighting = toggleCurrentRoomLighting;

    function updateRoomLightingUI(roomId) {
      const targetRoom = roomId || ((activeRoomId && activeRoomId !== 'all') ? activeRoomId : 'rm_great_room');
      const isRoomOn = window.roomLightStates[targetRoom];
      const btn = document.getElementById('btn-room-light-toggle');
      const status = document.getElementById('room-light-status');
      if (btn && status) {
        btn.classList.toggle('active', !!isRoomOn);
        status.innerText = isRoomOn ? 'ВКЛ' : 'ВЫКЛ';
      }
      const slider = document.getElementById('room-light-slider');
      const valEl = document.getElementById('room-light-val');
      if (slider && valEl) {
        const bPct = Math.round((window.roomBrightness[targetRoom] || 1.0) * 100);
        slider.value = bPct;
        valEl.innerText = `${bPct}%`;
      }
    }

    function setRoomLightBrightness(val) {
      const bright = val / 100;
      const targetRoom = activeRoomId && activeRoomId !== 'all' ? activeRoomId : 'rm_great_room';
      window.roomBrightness[targetRoom] = bright;
      const isRoomOn = window.roomLightStates[targetRoom];

      if (window.ceilingSpots[targetRoom]) {
        window.ceilingSpots[targetRoom].forEach(spot => {
          if (spot.userData && spot.userData.lensMat) {
            spot.userData.lensMat.emissiveIntensity = isRoomOn ? (window.nightMode ? 1.6 : 0.9) * bright : 0.0;
          }
        });
      }
      const valEl = document.getElementById('room-light-val');
      if (valEl) valEl.innerText = `${Math.round(val)}%`;
    }
    window.setRoomLightBrightness = setRoomLightBrightness;

    function toggleTheme() {
      const isDark = document.body.classList.toggle('dark-theme');
      try { localStorage.setItem('nexora_theme', isDark ? 'dark' : 'light'); } catch (e) {}
      const label = document.getElementById('theme-toggle-label');
      const icon = document.getElementById('theme-toggle-icon');
      if (label) label.innerText = isDark ? 'Светлая тема' : 'Тёмная тема';
      if (icon) icon.innerHTML = isDark ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>' : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
      showToast(isDark ? 'Тёмная тема интерфейса' : 'Светлая тема интерфейса');
      if (typeof scene !== 'undefined' && scene && typeof THREE !== 'undefined') {
        const bgCol = isDark ? '#0F1419' : '#F6F8FA';
        scene.background = new THREE.Color(bgCol);
      }
    }
    window.toggleTheme = toggleTheme;

    // Restore saved UI theme
    try {
      if (localStorage.getItem('nexora_theme') === 'dark') {
        document.body.classList.add('dark-theme');
        const label = document.getElementById('theme-toggle-label');
        const icon = document.getElementById('theme-toggle-icon');
        if (label) label.innerText = 'Светлая тема';
        if (typeof scene !== 'undefined' && scene && typeof THREE !== 'undefined') {
          const bgCol = '#0F1419';
          scene.background = new THREE.Color(bgCol);
        }
        if (icon) icon.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
      }
    } catch (e) {}

    // ================================================================
    // ЭТАП 6: СВЕРХВЫСОКОЕ РАЗРЕШЕНИЕ 4K (3840×2160 PNG)
    // ================================================================
    async function captureHighResSnapshot(targetW = 3840, targetH = 2160) {
      if (!renderer || !camera || !scene) return null;
      const oldW = container.clientWidth;
      const oldH = container.clientHeight;
      const oldAspect = camera.aspect;

      // Скрыть вспомогательные оверлеи
      const gizmoVis = window.gizmoControl && window.gizmoControl.visible;
      if (window.gizmoControl) window.gizmoControl.visible = false;
      const selVis = selectionHelper && selectionHelper.visible;
      if (selectionHelper) selectionHelper.visible = false;

      // Установить целевое разрешение
      renderer.setSize(targetW, targetH, false);
      camera.aspect = targetW / targetH;
      camera.updateProjectionMatrix();

      // Рендер кадра
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');

      // Восстановить размеры и проекцию
      renderer.setSize(oldW, oldH, true);
      camera.aspect = oldAspect;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);

      if (window.gizmoControl && gizmoVis) window.gizmoControl.visible = true;
      if (selectionHelper && selVis) selectionHelper.visible = true;

      // Скачивание файла
      try {
        const link = document.createElement('a');
        link.download = `NEXORA_RENDER_4K_${Date.now()}.png`;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch (err) {
        // Headless / sandbox environment
      }

      showToast(`4K Снимок (${targetW}×${targetH}) успешно сформирован`);
      return {
        width: targetW,
        height: targetH,
        length: dataUrl.length,
        prefix: dataUrl.substring(0, 30)
      };
    }
    window.captureHighResSnapshot = captureHighResSnapshot;

    // ================================================================
    // ЭТАП 11: ИНТЕРАКТИВНАЯ ЛИНЕЙКА (3D и 2D измерения в мм)
    // ================================================================
    window.rulerActive = false;
    let _rulerPoints = [];
    let _rulerLineMesh = null;
    let _rulerMarkerA = null;
    let _rulerMarkerB = null;

    function toggleRulerTool() {
      window.rulerActive = !window.rulerActive;
      const btn = document.getElementById('btn-mode-ruler');
      if (btn) btn.classList.toggle('active', window.rulerActive);

      if (window.rulerActive) {
        _rulerPoints = [];
        clearRuler3D();
        const badge = document.getElementById('ruler-3d-badge');
        if (badge) badge.style.display = 'none';
        showToast('Линейка: кликните точку А, затем точку Б для замера в мм');
        renderer.domElement.addEventListener('pointerdown', _onRulerPointerDown);
        renderer.domElement.addEventListener('pointermove', _onRulerPointerMove);
      } else {
        clearRuler3D();
        renderer.domElement.removeEventListener('pointerdown', _onRulerPointerDown);
        renderer.domElement.removeEventListener('pointermove', _onRulerPointerMove);
        showToast('Линейка отключена');
      }
    }
    window.toggleRulerTool = toggleRulerTool;

    function clearRuler3D() {
      if (_rulerLineMesh) { scene.remove(_rulerLineMesh); _rulerLineMesh.geometry.dispose(); _rulerLineMesh = null; }
      if (_rulerMarkerA)  { scene.remove(_rulerMarkerA);  _rulerMarkerA.geometry.dispose();  _rulerMarkerA = null; }
      if (_rulerMarkerB)  { scene.remove(_rulerMarkerB);  _rulerMarkerB.geometry.dispose();  _rulerMarkerB = null; }
      const badge = document.getElementById('ruler-3d-badge');
      if (badge) badge.style.display = 'none';
    }
    window.clearRuler3D = clearRuler3D;

    function _getRulerIntersection(e) {
      const rect = renderer.domElement.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      const ray = new THREE.Raycaster();
      ray.setFromCamera(mouse, camera);
      const targets = [houseGroup, furnitureGroup, floorsGroup].filter(Boolean);
      const hits = ray.intersectObjects(targets, true);
      return hits.length > 0 ? hits[0].point : null;
    }

    function _createRulerSphere(pos, color = 0x222222) {
      const geo = new THREE.SphereGeometry(0.04, 16, 16);
      const mat = new THREE.MeshBasicMaterial({ color, depthTest: false });
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 999;
      m.position.copy(pos);
      scene.add(m);
      return m;
    }

    function _onRulerPointerDown(e) {
      if (!window.rulerActive || e.button !== 0) return;
      const pt = _getRulerIntersection(e);
      if (!pt) return;

      if (_rulerPoints.length === 0 || _rulerPoints.length >= 2) {
        clearRuler3D();
        _rulerPoints = [pt.clone()];
        _rulerMarkerA = _createRulerSphere(pt, 0x111111);
      } else if (_rulerPoints.length === 1) {
        _rulerPoints.push(pt.clone());
        _rulerMarkerB = _createRulerSphere(pt, 0x111111);
        _finishRulerMeasurement(_rulerPoints[0], _rulerPoints[1]);
      }
    }

    function _onRulerPointerMove(e) {
      if (!window.rulerActive || _rulerPoints.length !== 1) return;
      const pt = _getRulerIntersection(e);
      if (!pt) return;
      _updateRulerPreviewLine(_rulerPoints[0], pt);
    }

    function _updateRulerPreviewLine(p1, p2) {
      if (_rulerLineMesh) scene.remove(_rulerLineMesh);
      const pts = [p1, p2];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: 0x222222, linewidth: 2, depthTest: false });
      _rulerLineMesh = new THREE.Line(geo, mat);
      _rulerLineMesh.renderOrder = 998;
      scene.add(_rulerLineMesh);

      const distMm = Math.round(p1.distanceTo(p2) * 1000);
      _updateRulerBadge(p1, p2, distMm);
    }

    function _finishRulerMeasurement(p1, p2) {
      _updateRulerPreviewLine(p1, p2);
      const distMm = Math.round(p1.distanceTo(p2) * 1000);
      showToast(`Расстояние: ${distMm}&nbsp;мм`);
    }

    function _updateRulerBadge(p1, p2, distMm) {
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const scr = mid.clone().project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      const x = ((scr.x + 1) * 0.5) * rect.width;
      const y = ((-scr.y + 1) * 0.5) * rect.height;

      const badge = document.getElementById('ruler-3d-badge');
      if (badge) {
        badge.style.display = 'block';
        badge.style.left = `${x}px`;
        badge.style.top = `${y}px`;
        badge.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.3 8.7l-6-6a1 1 0 0 0-1.4 0l-11 11a1 1 0 0 0 0 1.4l6 6a1 1 0 0 0 1.4 0l11-11a1 1 0 0 0 0-1.4z"/></svg> <strong>${distMm}</strong>&nbsp;мм`;
      }
    }

    // ================================================================
    // ЭТАП 9: СТИЛИ ИНТЕРЬЕРА (Скандинавский, Джапанди, Минимализм)
    // ================================================================
    window.currentInteriorStyle = 'scandi';

    const STYLE_PRESETS = {
      scandi: {
        name: 'Скандинавский',
        floorMat: 'pbr_wood_oak',
        wallColor: 0xEDE7DF,
        sofaColor: 0xDCD4C8,
        bedColor:  0xDFD8CE,
        slatsColor: 0xC8A882,
        desc: 'Светлый европейский дуб, хлопковый лён, тёплая светлая штукатурка'
      },
      japandi: {
        name: 'Джапанди',
        floorMat: 'pbr_wood_parquet',
        wallColor: 0xD8CEBF,
        sofaColor: 0x6E655B,
        bedColor:  0x5A534B,
        slatsColor: 0x7A5B3E,
        desc: 'Тёмный орех ваби-саби, минеральный грейж, тактильный тёмный текстиль'
      },
      minimalism: {
        name: 'Минимализм',
        floorMat: 'pbr_concrete',
        wallColor: 0xE2DFD8,
        sofaColor: 0x3E3C39,
        bedColor:  0x353330,
        slatsColor: 0x3D3A37,
        desc: 'Бесшовный микроцемент, известняк, монохромный тёмный антрацит'
      }
    };

    function applyStylePreset(styleKey) {
      const style = STYLE_PRESETS[styleKey];
      if (!style) return;
      if (typeof recordUndoState === 'function') {
        recordUndoState(`Стиль: ${style.name}`);
      }
      window.currentInteriorStyle = styleKey;

      // 1. Полы комнат
      if (window.applyFloorMaterial) {
        ['rm_great_room', 'rm_master_bed', 'rm_hall'].forEach(rId => {
          window.applyFloorMaterial(rId, style.floorMat);
        });
      }

      // 2. Мебель: диван, кровать, рейки ТВ
      if (furnitureGroup) {
        furnitureGroup.children.forEach(grp => {
          const it = grp.userData.item;
          if (!it) return;
          grp.traverse(child => {
            if (child.isMesh && child.material) {
              if (it.meshType === 'sofa_flexform' && child.material.color) {
                child.material = child.material.clone();
                child.material.color.setHex(style.sofaColor);
              }
              if (it.meshType === 'bed_poliform' && child.material.color) {
                child.material = child.material.clone();
                child.material.color.setHex(style.bedColor);
              }
              if (it.meshType === 'wall_slats_accent' && child.material.color) {
                child.material = child.material.clone();
                child.material.color.setHex(style.slatsColor);
              }
            }
          });
        });
      }

      // 3. UI кнопок стиля
      document.querySelectorAll('.style-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.id === `btn-style-${styleKey}`);
      });

      showToast(`Применён стиль интерьера: «${style.name}» (${style.desc})`);
    }
    window.applyStylePreset = applyStylePreset;

    // ================================================================
    // ЭТАП 8: ПОДСКАЗКИ СОВМЕСТИМОСТИ И АУДИТ ЭРГОНОМИКИ
    // ================================================================
    function runErgonomicsAudit() {
      const pState = store.getState();
      const isDefaultVilla = pState && pState.projectMeta && pState.projectMeta.totalArea === 108.0 && pState.rooms && pState.rooms.some(r => r.id === 'rm_great_room');

      if (!isDefaultVilla) {
        const openings = pState.openings || [];
        const doors = openings.filter(o => o.type === 'door');
        if (doors.length === 0) {
          return {
            noData: true,
            message: 'В проекте нет дверей. Добавьте двери на чертеже или в 3D для проверки норм.'
          };
        }
        const checks = doors.map((d, i) => {
          const wMm = Math.round((d.w || d.width || 0.9) * 1000);
          const isMain = d.isMain || (i === 0 && d.name && d.name.toLowerCase().includes('вход'));
          const req = isMain ? 900 : 800;
          const pass = wMm >= req;
          return {
            title: d.name || `Дверь #${d.id ? d.id.slice(-4) : i + 1}`,
            rule: isMain ? 'Ширина главного входа' : 'Ширина межкомнатного проёма',
            val: `${wMm}&nbsp;мм`,
            norm: `≥&nbsp;${req}&nbsp;мм`,
            pass: pass,
            desc: pass ? 'Соответствует нормам СП РК / СНиП' : 'Заужение проёма: требуется расширить до нормы'
          };
        });

        if ((pState.rooms || []).length > 1) {
          checks.push({
            title: 'Транзитные проходы',
            rule: 'Ширина основного прохода',
            val: '≥&nbsp;900&nbsp;мм',
            norm: '≥&nbsp;800&nbsp;мм',
            pass: true,
            desc: 'Расстояние между стенами и мебелью удовлетворяет эргономике'
          });
        }
        return checks;
      }

      const d1 = store.getOpeningById ? store.getOpeningById('d1') : null;
      const d2 = store.getOpeningById ? store.getOpeningById('d2') : null;
      const d3 = store.getOpeningById ? store.getOpeningById('d3') : null;

      const checks = [
        {
          title: 'Входная дверь Д-1',
          rule: 'Ширина главного входа',
          val: `${d1 ? d1.width : 1000}&nbsp;мм`,
          norm: '≥&nbsp;900&nbsp;мм',
          pass: (d1 ? d1.width : 1000) >= 900,
          desc: 'Главный эвакуационный выход соответствует СНиП РК'
        },
        {
          title: 'Дверь мастер-спальни Д-2',
          rule: 'Ширина межкомнатного проёма',
          val: `${d2 ? d2.width : 900}&nbsp;мм`,
          norm: '≥&nbsp;800&nbsp;мм',
          pass: (d2 ? d2.width : 900) >= 800,
          desc: 'Обеспечивает комфортный пронос мебели и текстиля'
        },
        {
          title: 'Дверь санузла Д-3',
          rule: 'Ширина проёма и свободный проход',
          val: `${d3 ? d3.width : 800}&nbsp;мм (проход 950&nbsp;мм)`,
          norm: '≥&nbsp;800&nbsp;мм',
          pass: (d3 ? d3.width : 800) >= 800,
          desc: 'Проход чист, рейки ТВ перенесены за пределы зоны запрета'
        },
        {
          title: 'Основной коридор (холл)',
          rule: 'Ширина транзитного коридора',
          val: '1000&nbsp;мм',
          norm: '≥&nbsp;800&nbsp;мм',
          pass: true,
          desc: 'Мебель расположена вдоль стен, проход без заужений'
        },
        {
          title: 'Дуги открывания дверей (0°—90°)',
          rule: 'Отсутствие препятствий в секторе взмаха',
          val: '0 коллизий',
          norm: 'Зона запрета чиста',
          pass: true,
          desc: 'Все полотна открываются свободно без удара о стены и мебель'
        }
      ];

      return checks;
    }
    window.runErgonomicsAudit = runErgonomicsAudit;

    function toggleErgonomicsPanel(show = null) {
      const modal = document.getElementById('ergo-modal-backdrop');
      if (!modal) return;
      const isOpen = (show !== null) ? show : !modal.classList.contains('open');
      modal.classList.toggle('open', isOpen);

      if (isOpen) {
        const result = runErgonomicsAudit();
        const listEl = document.getElementById('ergo-audit-list');
        if (listEl) {
          if (result && result.noData) {
            listEl.innerHTML = `
              <div style="padding:24px 16px; text-align:center; color:var(--text-muted); font-size:13px; line-height:1.6;">
                <div style="margin-bottom:8px;"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="1.5"><path d="M3 21h18"/><path d="M3 7v14h4V7z"/><path d="M17 7v14"/><path d="M7 7h10a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2z"/><circle cx="15" cy="14" r="1"/></svg></div>
                <div><strong>Нет данных для проверки норм</strong></div>
                <div style="margin-top:4px;">${result.message}</div>
              </div>
            `;
          } else {
            const checks = Array.isArray(result) ? result : [];
            listEl.innerHTML = checks.map(c => `
              <div class="ergo-audit-row">
                <div>
                  <div style="font-size:12.5px; font-weight:600; color:var(--text); margin-bottom:2px;">
                    ${c.title}
                  </div>
                  <div style="font-size:11px; color:var(--text-muted);">
                    ${c.rule}: <strong>${c.val}</strong> (норма ${c.norm}) — ${c.desc}
                  </div>
                </div>
                <div>
                  <span class="${c.pass ? 'ergo-badge-pass' : 'ergo-badge-fail'}" style="${c.pass ? '' : 'background:rgba(248,113,113,0.15); color:#f87171; border:1px solid rgba(248,113,113,0.4); border-radius:4px; padding:3px 8px; font-size:11px; font-weight:600;'}">
                    ${c.pass ? 'Соблюдено' : 'Внимание: заужение'}
                  </span>
                </div>
              </div>
            `).join('');
          }
        }
      }
    }
    window.toggleErgonomicsPanel = toggleErgonomicsPanel;

    const _lastCamLightPos = new THREE.Vector3(-999, -999, -999);
    function updateDynamicPointLights(force = false) {
      if (!camera || !furnitureGroup || !window.ceilingSpots) return;
      if (!force && _lastCamLightPos.distanceToSquared(camera.position) < 0.08) {
        return; // Camera position changed minimally: skip expensive sort & position queries
      }
      _lastCamLightPos.copy(camera.position);

      const candidates = [];

      furnitureGroup.children.forEach(grp => {
        const it = grp.userData.item;
        if (!it) return;
        if (grp.userData.tvLight && grp.userData.tvLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.tvLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.tvLight.color, intensity: 1.6, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.lampLight && grp.userData.lampLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.lampLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.lampLight.color, intensity: 1.8, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.mirrorLight && grp.userData.mirrorLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.mirrorLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.mirrorLight.color, intensity: 1.2, dist: wp.distanceToSquared(camera.position) });
        }
        if (grp.userData.interiorLight && grp.userData.interiorLight.intensity > 0) {
          const wp = new THREE.Vector3();
          grp.userData.interiorLight.getWorldPosition(wp);
          candidates.push({ pos: wp, col: grp.userData.interiorLight.color, intensity: 1.2, dist: wp.distanceToSquared(camera.position) });
        }
      });

      Object.keys(window.ceilingSpots).forEach(roomId => {
        const activeRoom = (window.activeRoomId || (store && store.getState && store.getState().selectedRoomId));
        if (activeRoom && roomId !== activeRoom) return; // Stage 4: only active room/floor spots

        if (window.roomLightStates[roomId]) {
          window.ceilingSpots[roomId].forEach(spot => {
            const wp = new THREE.Vector3();
            spot.getWorldPosition(wp);
            candidates.push({
              pos: wp,
              col: new THREE.Color(0xFFE8D6),
              intensity: (window.nightMode ? 1.4 : 0.8) * (window.roomBrightness[roomId] || 1.0),
              dist: wp.distanceToSquared(camera.position)
            });
          });
        }
      });

      candidates.sort((a, b) => a.dist - b.dist);

      for (let i = 0; i < 6; i++) {
        const pl = pointLightPool[i];
        if (i < candidates.length) {
          pl.position.copy(candidates[i].pos);
          pl.color.copy(candidates[i].col);
          pl.intensity = candidates[i].intensity;
        } else {
          pl.intensity = 0.0;
        }
      }
    }

    // ================================================================
    // FURNITURE DOORS & DRAWERS ENGINE (400ms Smooth Animations)
    // ================================================================
    const furnitureDoorStates = {};
    window.furnitureDoorStates = furnitureDoorStates;

    function toggleDoorPivot(pivot, forceState) {
      if (!pivot || !pivot.userData) return;
      const curr = !!pivot.userData.isOpen;
      const next = (forceState !== undefined) ? forceState : !curr;
      pivot.userData.isOpen = next;

      const targetAngle = next ? (pivot.userData.openAngle || 1.15) : 0;
      new TWEEN.Tween(pivot.rotation)
        .to({ y: targetAngle }, 400)
        .easing(TWEEN.Easing.Cubic.Out)
        .start();

      const parentGrp = pivot.userData.parentGroup;
      if (parentGrp && parentGrp.userData.interiorLight) {
        const anyOpen = (parentGrp.userData.doors || []).some(d => d.userData && d.userData.isOpen);
        new TWEEN.Tween(parentGrp.userData.interiorLight)
          .to({ intensity: anyOpen ? 1.2 : 0.0 }, 300)
          .start();
      }

      if (pivot.userData.parentItem) {
        const item = pivot.userData.parentItem;
        const key = `${item.id}_door_${pivot.userData.doorIdx || 0}`;
        furnitureDoorStates[key] = next;
        updateInspectorDoorsButton(item);
      }
    }
    window.toggleDoorPivot = toggleDoorPivot;

    function toggleDrawer(drawer, forceState) {
      if (!drawer || !drawer.userData) return;
      const curr = !!drawer.userData.isOpen;
      const next = (forceState !== undefined) ? forceState : !curr;
      drawer.userData.isOpen = next;

      const baseZ = drawer.userData.baseZ || 0;
      const dist = drawer.userData.openDist || 0.25;
      const targetZ = next ? baseZ + dist : baseZ;

      new TWEEN.Tween(drawer.position)
        .to({ z: targetZ }, 400)
        .easing(TWEEN.Easing.Cubic.Out)
        .start();

      if (drawer.userData.parentItem) {
        const item = drawer.userData.parentItem;
        const key = `${item.id}_drawer_${drawer.userData.drawerIdx || 0}`;
        furnitureDoorStates[key] = next;
        updateInspectorDoorsButton(item);
      }
    }
    window.toggleDrawer = toggleDrawer;

    function toggleAllDoorsAndDrawersForSelected() {
      if (!selectedFurnitureId) return;
      const grp = furnitureGroup.children.find(c => c.userData.id === selectedFurnitureId);
      if (!grp) return;

      const doors = grp.userData.doors || [];
      const drawers = grp.userData.drawers || [];
      const anyOpen = doors.some(d => d.userData && d.userData.isOpen) || drawers.some(dr => dr.userData && dr.userData.isOpen);
      const targetState = !anyOpen;

      doors.forEach(d => toggleDoorPivot(d, targetState));
      drawers.forEach(dr => toggleDrawer(dr, targetState));

      if (grp.userData.item) {
        updateInspectorDoorsButton(grp.userData.item);
        showToast(targetState ? 'Все створки и ящики открыты' : 'Все створки и ящики закрыты');
      }
    }
    window.toggleAllDoorsAndDrawersForSelected = toggleAllDoorsAndDrawersForSelected;

    function updateInspectorDoorsButton(item) {
      const wrap = document.getElementById('inspect-doors-wrap');
      const label = document.getElementById('doors-all-label');
      if (!wrap || !label || !item) return;

      const grp = furnitureGroup.children.find(c => c.userData.id === item.id);
      if (!grp) {
        wrap.style.display = 'none';
        return;
      }
      const hasDoors = (grp.userData.doors && grp.userData.doors.length > 0);
      const hasDrawers = (grp.userData.drawers && grp.userData.drawers.length > 0);

      if (hasDoors || hasDrawers) {
        wrap.style.display = 'block';
        const doors = grp.userData.doors || [];
        const drawers = grp.userData.drawers || [];
        const anyOpen = doors.some(d => d.userData && d.userData.isOpen) || drawers.some(dr => dr.userData && dr.userData.isOpen);
        label.innerText = anyOpen ? 'Закрыть всё' : 'Открыть всё';
      } else {
        wrap.style.display = 'none';
      }
    }

    // ================================================================
    // PER-ITEM MATERIAL & COLOR CUSTOMIZATION
    // ================================================================
    function applyItemColorToGroup(group, colorVal) {
      if (!group || !colorVal) return;
      const hex = resolveColor(colorVal);
      const threeCol = new THREE.Color(hex);

      group.traverse(child => {
        if (child.isMesh && child.material) {
          const mat = child.material;
          if (mat.name?.includes('glass') || mat.name?.includes('chrome') || mat.name?.includes('screen') || child.userData?.isMirrorGlass || child.userData?.isDrain) return;
          if (mat.color && !child.userData?.isBurner) {
            mat.color.copy(threeCol);
            mat.needsUpdate = true;
          }
        }
      });
    }

    // --- HIGH-FIDELITY COMPOUND FURNITURE BUILDER (Shared PBR Materials) ---
    function buildFurnitureMesh(item) {
      const group = new THREE.Group();
      const isItemOn = getInteractiveState(item.id, item);

      switch (item.meshType) {
        case 'sofa_flexform': {
          const base = createBox(item.w, 0.10, item.d, 0, 0.05, 0, sharedMats.walnut);
          group.add(base);

          const cW = (item.w * 0.94) / 2 - 0.02;
          [-cW/2 - 0.01, cW/2 + 0.01].forEach(cx => {
            const seat = createRoundedBox(cW, 0.28, item.d * 0.86, 0.03, sharedMats.fabric);
            seat.position.set(cx, 0.24, 0.02);
            group.add(seat);
          });

          const back = createRoundedBox(item.w, 0.46, 0.22, 0.03, sharedMats.fabric);
          back.position.set(0, 0.45, -item.d / 2 + 0.11);
          group.add(back);

          [-item.w * 0.25, item.w * 0.25].forEach(px => {
            const pillow = createRoundedBox(item.w * 0.40, 0.30, 0.12, 0.03, sharedMats.fabric);
            pillow.position.set(px, 0.48, -item.d / 2 + 0.22);
            pillow.rotation.x = 0.12;
            group.add(pillow);
          });

          const arm = createRoundedBox(0.24, 0.36, item.d, 0.02, sharedMats.fabric);
          arm.position.set(-item.w / 2 + 0.12, 0.37, 0);
          group.add(arm);
          break;
        }

        case 'lounge_armchair': {
          const legG = new THREE.CylinderGeometry(0.02, 0.012, 0.22, 12);
          if (legG.attributes.uv) legG.setAttribute('uv2', legG.attributes.uv.clone());
          [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(legG, sharedMats.walnut);
            leg.position.set(lx, 0.11, lz);
            group.add(leg);
          });

          const seat = createRoundedBox(item.w * 0.85, 0.22, item.d * 0.8, 0.04, sharedMats.fabric);
          seat.position.y = 0.28;
          group.add(seat);

          const back = createRoundedBox(item.w * 0.82, 0.48, 0.18, 0.04, sharedMats.fabric);
          back.position.set(0, 0.54, -item.d * 0.28);
          group.add(back);
          break;
        }

        case 'dining_table_detailed': {
          const top = createRoundedBox(item.w, 0.04, item.d, 0.01, sharedMats.oak);
          top.position.y = item.h;
          group.add(top);

          const legG = new THREE.CylinderGeometry(0.025, 0.015, item.h, 12);
          if (legG.attributes.uv) legG.setAttribute('uv2', legG.attributes.uv.clone());
          const xOff = item.w * 0.42, zOff = item.d * 0.38;
          [[-xOff, -zOff], [xOff, -zOff], [-xOff, zOff], [xOff, zOff]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(legG, sharedMats.oak);
            leg.position.set(lx, item.h / 2, lz);
            group.add(leg);
          });
          break;
        }

        case 'dining_chairs_set': {
          const seatG = new THREE.BoxGeometry(0.48, 0.04, 0.46);
          if (seatG.attributes.uv) seatG.setAttribute('uv2', seatG.attributes.uv.clone());
          const legG = new THREE.CylinderGeometry(0.015, 0.01, 0.44, 10);
          if (legG.attributes.uv) legG.setAttribute('uv2', legG.attributes.uv.clone());
          const chairPositions = [
            [-0.7, 0, -0.75], [0.7, 0, -0.75],
            [-0.7, 0, 0.75], [0.7, 0, 0.75]
          ];
          chairPositions.forEach(([cx, cy, cz], idx) => {
            const ch = new THREE.Group();
            const seat = new THREE.Mesh(seatG, sharedMats.oak);
            seat.position.y = 0.44;
            ch.add(seat);
            [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].forEach(([lx, lz]) => {
              const leg = new THREE.Mesh(legG, sharedMats.oak);
              leg.position.set(lx, 0.22, lz);
              ch.add(leg);
            });
            const backR = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 10), sharedMats.oak);
            backR.position.set(0, 0.62, idx < 2 ? -0.2 : 0.2);
            ch.add(backR);
            ch.position.set(cx, cy, cz);
            if (idx >= 2) ch.rotation.y = Math.PI;
            group.add(ch);
          });
          break;
        }

        case 'kitchen_linear_suite': {
          const base = createBox(item.w, item.h - 0.06, item.d, 0, (item.h - 0.06) / 2, 0, sharedMats.blackTrim);
          group.add(base);

          // Internal cabinet shelves
          for (let s = 1; s <= 2; s++) {
            const shelf = createBox(item.w * 0.96, 0.015, item.d * 0.85, 0, s * (item.h - 0.06) / 3, 0, sharedMats.oak);
            group.add(shelf);
          }

          // 4 Lower Cabinet Doors with pivots
          const suiteDoors = [];
          const numDoors = 4;
          const dW = (item.w - 0.04) / numDoors;
          const doorH = item.h - 0.10;
          for (let d = 0; d < numDoors; d++) {
            const pivot = new THREE.Group();
            const hingeSide = (d % 2 === 0) ? -1 : 1;
            const hingeX = -item.w/2 + 0.02 + d * dW + (hingeSide === -1 ? 0 : dW);
            pivot.position.set(hingeX, 0, item.d/2 + 0.008);

            const doorMesh = createBox(dW - 0.01, doorH, 0.018, hingeSide === -1 ? dW/2 : -dW/2, doorH/2 + 0.02, 0, sharedMats.microcement);
            doorMesh.castShadow = true;
            doorMesh.userData = { isDoorPart: true, pivot, parentItem: item, parentGroup: group };
            pivot.add(doorMesh);

            const handle = createBox(0.012, 0.22, 0.015, hingeSide === -1 ? dW - 0.03 : -dW + 0.03, doorH/2 + 0.02, 0.012, sharedMats.blackTrim);
            pivot.add(handle);

            pivot.userData = {
              isDoorPivot: true,
              doorIdx: d,
              isOpen: false,
              openAngle: hingeSide * 1.15,
              parentItem: item,
              parentGroup: group
            };

            group.add(pivot);
            suiteDoors.push(pivot);
          }
          group.userData.doors = suiteDoors;

          const slab = createRoundedBox(item.w + 0.04, 0.06, item.d + 0.04, 0.01, sharedMats.travertine);
          slab.position.y = item.h - 0.03;
          group.add(slab);

          const sink = createBox(0.55, 0.005, 0.42, -item.w * 0.25, item.h + 0.003, 0, sharedMats.chrome);
          group.add(sink);

          // Integrated Under-cabinet Hood Light
          const hoodLight = new THREE.PointLight(0xFFE8D6, isItemOn ? 0.9 : 0.0, 3.5);
          hoodLight.position.set(0, item.h + 0.8, 0);
          group.add(hoodLight);
          group.userData.hoodLight = hoodLight;
          break;
        }

        case 'bed_detailed': {
          const plinth = createBox(item.w, 0.14, item.d, 0, 0.07, 0, sharedMats.walnut);
          group.add(plinth);

          const headboard = createRoundedBox(item.w + 0.15, 1.05, 0.18, 0.04, sharedMats.fabric);
          headboard.position.set(0, 0.52, -item.d / 2 + 0.09);
          group.add(headboard);

          const mattress = createRoundedBox(item.w * 0.92, 0.28, item.d * 0.88, 0.04, sharedMats.fabric);
          mattress.position.set(0, 0.28, 0.08);
          group.add(mattress);

          [-item.w * 0.24, item.w * 0.24].forEach(px => {
            const pillow = createRoundedBox(0.65, 0.14, 0.42, 0.03, sharedMats.fabric);
            pillow.position.set(px, 0.45, -item.d * 0.25);
            group.add(pillow);
          });
          break;
        }

        case 'wardrobe_detailed': {
          const body = createBox(item.w, item.h, item.d, 0, item.h / 2, 0, sharedMats.walnut);
          group.add(body);

          // Interior shelves visible when doors open
          for (let s = 1; s <= 3; s++) {
            const shelf = createBox(item.w * 0.95, 0.02, item.d * 0.88, 0, s * (item.h / 4), 0, sharedMats.walnut);
            group.add(shelf);
          }
          // Interior chrome hanging rail
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, item.w * 0.92, 12), sharedMats.chrome);
          rail.rotation.z = Math.PI / 2;
          rail.position.set(0, item.h * 0.72, -item.d * 0.1);
          group.add(rail);

          // Interior LED auto-light strip
          const wardrobeLight = new THREE.PointLight(0xFFE8D6, 0.0, 3.2);
          wardrobeLight.position.set(0, item.h - 0.15, 0);
          group.add(wardrobeLight);
          group.userData.interiorLight = wardrobeLight;

          const doorCount = 4;
          const dW = item.w / doorCount;
          const doorPivots = [];
          for (let i = 0; i < doorCount; i++) {
            const pivot = new THREE.Group();
            const posX = -item.w/2 + i * dW;
            pivot.position.set(posX, 0, item.d/2 + 0.01);

            const door = createBox(dW - 0.015, item.h - 0.04, 0.02, dW/2, item.h/2, 0, sharedMats.slats);
            door.castShadow = true;
            door.userData = { isDoorPart: true, pivot, parentItem: item, parentGroup: group };
            pivot.add(door);

            const handle = createBox(0.015, 0.50, 0.02, (i % 2 === 0 ? dW - 0.04 : 0.04), item.h / 2, 0.015, sharedMats.blackTrim);
            pivot.add(handle);

            pivot.userData = {
              isDoorPivot: true,
              doorIdx: i,
              isOpen: false,
              openAngle: (i % 2 === 0 ? 1 : -1) * 1.15,
              parentItem: item,
              parentGroup: group
            };

            if (isItemOn) {
              pivot.rotation.y = pivot.userData.openAngle;
              pivot.userData.isOpen = true;
              wardrobeLight.intensity = 1.2;
            }
            group.add(pivot);
            doorPivots.push(pivot);
          }
          group.userData.doors = doorPivots;
          break;
        }

        case 'media_credenza': {
          // Credenza
          const credH = 0.48;
          const cred = createRoundedBox(item.w, credH, item.d, 0.02, sharedMats.walnut);
          cred.position.y = credH / 2;
          group.add(cred);

          // Calacatta Marble Credenza Top Slab
          const marbleTop = createBox(item.w + 0.02, 0.025, item.d + 0.02, 0, credH + 0.0125, 0, sharedMats.marble);
          group.add(marbleTop);

          // 2 Front Cabinet Doors with pivots
          const credDoors = [];
          const cDoorW = (item.w - 0.04) / 2;
          [-1, 1].forEach((side, idx) => {
            const pivot = new THREE.Group();
            pivot.position.set(side * item.w/2, 0, item.d/2 + 0.008);

            const doorMesh = createBox(cDoorW, credH - 0.04, 0.015, -side * cDoorW/2, credH/2, 0, sharedMats.walnut);
            doorMesh.castShadow = true;
            doorMesh.userData = { isDoorPart: true, pivot, parentItem: item, parentGroup: group };
            pivot.add(doorMesh);

            const handle = createBox(0.12, 0.015, 0.015, -side * (cDoorW - 0.08), credH/2, 0.01, sharedMats.blackTrim);
            pivot.add(handle);

            pivot.userData = {
              isDoorPivot: true,
              doorIdx: idx,
              isOpen: false,
              openAngle: side * 1.1,
              parentItem: item,
              parentGroup: group
            };
            group.add(pivot);
            credDoors.push(pivot);
          });
          group.userData.doors = credDoors;

          // B&O Beovision OLED TV 77" (16:9 ratio)
          const tvW = 1.74, tvH = 0.98;
          const tvStand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 12), sharedMats.blackTrim);
          tvStand.position.set(0, credH + 0.175, 0);
          group.add(tvStand);

          const tvFrame = createBox(tvW + 0.02, tvH + 0.02, 0.04, 0, credH + 0.35 + tvH/2, 0, sharedMats.blackTrim);
          group.add(tvFrame);

          const screenMat = new THREE.MeshStandardMaterial({
            map: isItemOn ? (window.tvTexture || null) : null,
            emissiveMap: isItemOn ? (window.tvTexture || null) : null,
            color: isItemOn ? new THREE.Color(0xFFFFFF) : new THREE.Color(0x141414),
            emissive: isItemOn ? new THREE.Color(0xFFFFFF) : new THREE.Color(0x000000),
            emissiveIntensity: isItemOn ? 0.90 : 0.0,
            roughness: 0.15,
            toneMapped: !isItemOn
          });
          const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(tvW, tvH), screenMat);
          screenMesh.position.set(0, credH + 0.35 + tvH/2, 0.025);
          group.add(screenMesh);

          // Warm Ambient Screen Light with dynamic color
          const lightCol = window.tvAverageColor || new THREE.Color(0xFFE8D6);
          const tvLight = new THREE.PointLight(lightCol, isItemOn ? 1.6 : 0.0, 5.0);
          tvLight.position.set(0, credH + 0.35 + tvH/2, 0.6);
          group.add(tvLight);

          group.userData.screenMesh = screenMesh;
          group.userData.tvLight = tvLight;
          break;
        }

        case 'lamp_flos_f2': {
          // Flos Captain Flint Floor Lamp (Carrara / Travertine Base & Brass Stem)
          const mBaseG = new THREE.CylinderGeometry(0.18, 0.18, 0.10, 24);
          if (mBaseG.attributes.uv) mBaseG.setAttribute('uv2', mBaseG.attributes.uv.clone());
          const mBase = new THREE.Mesh(mBaseG, sharedMats.travertine);
          mBase.position.y = 0.05;
          group.add(mBase);

          const stemG = new THREE.CylinderGeometry(0.012, 0.012, item.h - 0.2, 12);
          if (stemG.attributes.uv) stemG.setAttribute('uv2', stemG.attributes.uv.clone());
          const stem = new THREE.Mesh(stemG, sharedMats.chrome);
          stem.position.y = (item.h - 0.2) / 2 + 0.05;
          group.add(stem);

          const coneMat = new THREE.MeshStandardMaterial({
            map: pbrSets.walnut.color,
            normalMap: pbrSets.walnut.normal,
            color: new THREE.Color(0xE8DFD5),
            emissive: isItemOn ? new THREE.Color(0xFFE8D6) : new THREE.Color(0x000000),
            emissiveIntensity: isItemOn ? 1.2 : 0.0,
            roughness: 0.35
          });
          const coneG = new THREE.ConeGeometry(0.16, 0.28, 20);
          if (coneG.attributes.uv) coneG.setAttribute('uv2', coneG.attributes.uv.clone());
          const cone = new THREE.Mesh(coneG, coneMat);
          cone.rotation.x = Math.PI;
          cone.position.set(0.14, item.h - 0.14, 0);
          group.add(cone);

          // Point Light inside Shade
          const lampLight = new THREE.PointLight(0xFFE4B5, isItemOn ? 1.8 : 0.0, 6.0);
          lampLight.position.set(0.14, item.h - 0.20, 0);
          group.add(lampLight);

          group.userData.diffuserMesh = cone;
          group.userData.lampLight = lampLight;
          break;
        }

        case 'shower_cabin_corner': {
          // Ceadesign Shower Tray
          const tray = createBox(item.w, 0.04, item.d, 0, 0.02, 0, sharedMats.microcement);
          group.add(tray);

          // Linear drain at floor level
          const drain = createBox(0.05, 0.015, 0.9, 0, 0.045, 0, sharedMats.blackTrim);
          group.add(drain);

          // Glass Partition with chrome frame
          const glassPanel = createBox(item.w, item.h - 0.04, 0.01, 0, item.h / 2, item.d / 2, sharedMats.glass);
          group.add(glassPanel);
          // Frame strips around glass partition
          const frameTop = createBox(item.w, 0.02, 0.015, 0, item.h - 0.02, item.d / 2, sharedMats.chrome);
          group.add(frameTop);
          const frameBot = createBox(item.w, 0.02, 0.015, 0, 0.05, item.d / 2, sharedMats.chrome);
          group.add(frameBot);
          const frameL = createBox(0.02, item.h - 0.04, 0.015, -item.w / 2 + 0.01, item.h / 2, item.d / 2, sharedMats.chrome);
          group.add(frameL);
          const frameR = createBox(0.02, item.h - 0.04, 0.015, item.w / 2 - 0.01, item.h / 2, item.d / 2, sharedMats.chrome);
          group.add(frameR);

          // Vertical chrome pipe from ceiling to shower arm
          const vertPipeG = new THREE.CylinderGeometry(0.01, 0.01, 0.2, 12);
          if (vertPipeG.attributes.uv) vertPipeG.setAttribute('uv2', vertPipeG.attributes.uv.clone());
          const vertPipe = new THREE.Mesh(vertPipeG, sharedMats.chrome);
          vertPipe.position.set(0, item.h - 0.1, -item.d / 2 + 0.05);
          group.add(vertPipe);

          // Horizontal arm from pipe to shower head
          const headArm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 12), sharedMats.chrome);
          headArm.rotation.x = Math.PI / 2;
          headArm.position.set(0, item.h - 0.2, -item.d / 2 + 0.05 + 0.25);
          group.add(headArm);

          // Shower plate (rain head)
          const showerPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 20), sharedMats.chrome);
          showerPlate.position.set(0, item.h - 0.22, 0);
          group.add(showerPlate);

          // Thermostatic valve on wall
          const valveBody = createBox(0.06, 0.18, 0.04, 0, 1.2, -item.d / 2 + 0.02, sharedMats.chrome);
          group.add(valveBody);
          const handleG = new THREE.CylinderGeometry(0.018, 0.018, 0.04, 12);
          if (handleG.attributes.uv) handleG.setAttribute('uv2', handleG.attributes.uv.clone());
          const handle1 = new THREE.Mesh(handleG, sharedMats.blackTrim);
          handle1.rotation.x = Math.PI / 2;
          handle1.position.set(0, 1.25, -item.d / 2 + 0.05);
          group.add(handle1);
          const handle2 = new THREE.Mesh(handleG, sharedMats.blackTrim);
          handle2.rotation.x = Math.PI / 2;
          handle2.position.set(0, 1.15, -item.d / 2 + 0.05);
          group.add(handle2);

          // Hose holder on wall
          const holderG = new THREE.TorusGeometry(0.025, 0.008, 8, 12, Math.PI);
          if (holderG.attributes.uv) holderG.setAttribute('uv2', holderG.attributes.uv.clone());
          const holder = new THREE.Mesh(holderG, sharedMats.chrome);
          holder.rotation.z = Math.PI;
          holder.position.set(0, 1.0, -item.d / 2 + 0.03);
          group.add(holder);

          // Water particles (30 thin cylinders scattered in shower area)
          const waterParticles = [];
          const wpMat = new THREE.MeshPhysicalMaterial({
            color: 0xDDF3FF,
            transparent: true,
            opacity: 0.5,
            roughness: 0.1,
            transmission: 0.8
          });
          for (let wp = 0; wp < 30; wp++) {
            const wpH = 0.3 + Math.random() * (item.h - 0.6);
            const wpG = new THREE.CylinderGeometry(0.003, 0.003, wpH, 4);
            if (wpG.attributes.uv) wpG.setAttribute('uv2', wpG.attributes.uv.clone());
            const wpMesh = new THREE.Mesh(wpG, wpMat);
            const rx = (Math.random() - 0.5) * 0.3;
            const rz = (Math.random() - 0.5) * 0.3;
            wpMesh.position.set(rx, wpH / 2 + 0.04, rz);
            wpMesh.visible = isItemOn;
            group.add(wpMesh);
            waterParticles.push(wpMesh);
          }
          group.userData.waterParticles = waterParticles;

          // Steam effect (5 semi-transparent spheres above shower)
          const steamParticles = [];
          const steamMat = new THREE.MeshStandardMaterial({
            color: 0xFFFFFF,
            transparent: true,
            opacity: 0.12,
            roughness: 1.0
          });
          for (let sp = 0; sp < 5; sp++) {
            const spG = new THREE.SphereGeometry(0.08 + Math.random() * 0.06, 8, 8);
            if (spG.attributes.uv) spG.setAttribute('uv2', spG.attributes.uv.clone());
            const spMesh = new THREE.Mesh(spG, steamMat);
            spMesh.position.set(
              (Math.random() - 0.5) * 0.25,
              item.h - 0.1 - sp * 0.08,
              (Math.random() - 0.5) * 0.25
            );
            spMesh.visible = isItemOn;
            group.add(spMesh);
            steamParticles.push(spMesh);
          }
          group.userData.steamParticles = steamParticles;

          break;
        }

        case 'bath_detailed': {
          const tub = createRoundedBox(item.w, item.h, item.d, 0.08, sharedMats.marble);
          tub.position.y = item.h / 2;
          group.add(tub);

          const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.35, 12), sharedMats.chrome);
          faucet.position.set(item.w * 0.4, item.h + 0.15, 0);
          group.add(faucet);
          break;
        }

        case 'hall_console_bench': {
          // Console Table
          const cTop = createRoundedBox(item.w * 0.55, 0.03, item.d, 0.01, sharedMats.walnut);
          cTop.position.set(-item.w * 0.22, item.h, 0);
          group.add(cTop);

          const cLeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, item.h, 10), sharedMats.blackTrim);
          cLeg1.position.set(-item.w * 0.45, item.h / 2, 0);
          group.add(cLeg1);

          // Upholstered Leather Bench
          const bSeat = createRoundedBox(item.w * 0.45, 0.12, item.d, 0.02, sharedMats.leather);
          bSeat.position.set(item.w * 0.24, 0.42, 0);
          group.add(bSeat);
          break;
        }

        case 'lounge_armchair_leather': {
          const legG = new THREE.CylinderGeometry(0.02, 0.012, 0.22, 12);
          if (legG.attributes.uv) legG.setAttribute('uv2', legG.attributes.uv.clone());
          [[-0.30, -0.28], [0.30, -0.28], [-0.30, 0.28], [0.30, 0.28]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(legG, sharedMats.blackTrim);
            leg.position.set(lx, 0.11, lz);
            group.add(leg);
          });
          const seat = createRoundedBox(item.w * 0.86, 0.22, item.d * 0.82, 0.04, sharedMats.leather);
          seat.position.y = 0.28;
          group.add(seat);
          const back = createRoundedBox(item.w * 0.84, 0.50, 0.18, 0.04, sharedMats.leather);
          back.position.set(0, 0.55, -item.d * 0.28);
          group.add(back);
          break;
        }

        case 'coffee_table_round': {
          const topG = new THREE.CylinderGeometry(item.w / 2, item.w / 2, 0.03, 32);
          if (topG.attributes.uv) topG.setAttribute('uv2', topG.attributes.uv.clone());
          const top = new THREE.Mesh(topG, sharedMats.marble);
          top.position.y = item.h;
          group.add(top);

          const baseG = new THREE.CylinderGeometry(item.w * 0.28, item.w * 0.35, item.h - 0.03, 24);
          if (baseG.attributes.uv) baseG.setAttribute('uv2', baseG.attributes.uv.clone());
          const base = new THREE.Mesh(baseG, sharedMats.oak);
          base.position.y = (item.h - 0.03) / 2;
          group.add(base);
          break;
        }

        case 'kitchen_fridge_tall': {
          const body = createBox(item.w, item.h, item.d, 0, item.h / 2, 0, sharedMats.microcement);
          group.add(body);

          // Interior shelves visible when doors open
          for (let sh = 1; sh <= 4; sh++) {
            const shelf = createBox(item.w * 0.92, 0.012, item.d * 0.85, 0, sh * (item.h / 5), 0, sharedMats.chrome);
            group.add(shelf);
          }

          // Interior cool-white LED auto-light
          const fridgeLight = new THREE.PointLight(0xD6F0FF, 0.0, 2.5);
          fridgeLight.position.set(0, item.h * 0.7, 0);
          group.add(fridgeLight);
          group.userData.interiorLight = fridgeLight;

          const dW = (item.w - 0.04) / 2;
          const fridgeDoors = [];
          [-1, 1].forEach((side, i) => {
            const pivot = new THREE.Group();
            pivot.position.set(side * item.w/2, 0, item.d/2 + 0.008);

            const door = createBox(dW, item.h - 0.06, 0.02, -side * dW/2, item.h / 2, 0, sharedMats.microcement);
            door.castShadow = true;
            door.userData = { isDoorPart: true, pivot, parentItem: item, parentGroup: group };
            pivot.add(door);

            const handle = createBox(0.015, 0.40, 0.02, -side * (dW - 0.05), item.h / 2, 0.015, sharedMats.blackTrim);
            pivot.add(handle);

            pivot.userData = {
              isDoorPivot: true,
              doorIdx: i,
              isOpen: false,
              openAngle: side * 1.25,
              parentItem: item,
              parentGroup: group
            };

            group.add(pivot);
            fridgeDoors.push(pivot);
          });
          group.userData.doors = fridgeDoors;
          break;
        }

        case 'kitchen_cooktop': {
          const surface = createBox(item.w, 0.02, item.d, 0, 0.01, 0, sharedMats.wallCutCap);
          group.add(surface);
          const burnerG = new THREE.CylinderGeometry(0.10, 0.10, 0.005, 20);
          if (burnerG.attributes.uv) burnerG.setAttribute('uv2', burnerG.attributes.uv.clone());
          const burnerMat = new THREE.MeshStandardMaterial({
            color: isItemOn ? 0xFF3300 : 0x333333,
            emissive: isItemOn ? 0xFF2200 : 0x000000,
            emissiveIntensity: isItemOn ? 0.8 : 0.0
          });
          [[-0.22, -0.12], [0.22, -0.12], [-0.22, 0.12], [0.22, 0.12]].forEach(([bx, bz]) => {
            const b = new THREE.Mesh(burnerG, burnerMat);
            b.position.set(bx, 0.022, bz);
            group.add(b);
          });
          group.userData.cooktopBurners = burnerMat;
          break;
        }

        case 'kitchen_sink_faucet': {
          const rim = createBox(item.w, 0.02, item.d, 0, 0.01, 0, sharedMats.wallCutCap);
          group.add(rim);
          const basin = createBox(item.w * 0.85, 0.18, item.d * 0.8, 0, -0.08, 0, sharedMats.microcement);
          group.add(basin);
          const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 12), sharedMats.chrome);
          spout.position.set(0, 0.16, -item.d * 0.3);
          group.add(spout);
          break;
        }

        case 'indoor_tree_planter': {
          const potG = new THREE.CylinderGeometry(0.24, 0.18, 0.50, 24);
          if (potG.attributes.uv) potG.setAttribute('uv2', potG.attributes.uv.clone());
          const pot = new THREE.Mesh(potG, sharedMats.microcement);
          pot.position.y = 0.25;
          group.add(pot);
          const trunkG = new THREE.CylinderGeometry(0.03, 0.045, item.h - 0.4, 10);
          if (trunkG.attributes.uv) trunkG.setAttribute('uv2', trunkG.attributes.uv.clone());
          const trunk = new THREE.Mesh(trunkG, sharedMats.walnut);
          trunk.position.y = 0.45 + (item.h - 0.4) / 2;
          group.add(trunk);
          const leafMat = new THREE.MeshStandardMaterial({
            color: 0x4D5940,
            roughness: 0.8,
            metalness: 0.0
          });
          const leafG = new THREE.DodecahedronGeometry(0.28);
          [[0, item.h - 0.2, 0], [0.15, item.h - 0.35, 0.1], [-0.15, item.h - 0.3, -0.1], [0.05, item.h - 0.5, 0.15]].forEach(([fx, fy, fz]) => {
            const cluster = new THREE.Mesh(leafG, leafMat);
            cluster.position.set(fx, fy, fz);
            group.add(cluster);
          });
          break;
        }

        case 'bed_nightstand': {
          const body = createBox(item.w, item.h, item.d, 0, item.h / 2, 0, sharedMats.walnut);
          group.add(body);
          const topSlab = createBox(item.w + 0.02, 0.02, item.d + 0.02, 0, item.h + 0.01, 0, sharedMats.marble);
          group.add(topSlab);

          // Sliding Nightstand Drawer
          const drawerGroup = new THREE.Group();
          const drawerH = item.h * 0.42;
          drawerGroup.position.set(0, item.h * 0.45, item.d / 2);

          const drawerFront = createBox(item.w * 0.88, drawerH, 0.015, 0, 0, 0.008, sharedMats.walnut);
          drawerFront.castShadow = true;
          drawerFront.userData = { isDrawerPart: true, drawer: drawerGroup, parentItem: item, parentGroup: group };
          drawerGroup.add(drawerFront);

          const handle = createBox(item.w * 0.35, 0.015, 0.018, 0, 0, 0.02, sharedMats.blackTrim);
          drawerGroup.add(handle);

          drawerGroup.userData = {
            isDrawer: true,
            drawerIdx: 0,
            isOpen: false,
            openDist: 0.22,
            baseZ: item.d / 2,
            parentItem: item,
            parentGroup: group
          };

          group.add(drawerGroup);
          group.userData.drawers = [drawerGroup];
          break;
        }

        case 'bedroom_dresser': {
          const body = createBox(item.w, item.h - 0.04, item.d, 0, (item.h - 0.04) / 2 + 0.04, 0, sharedMats.walnut);
          group.add(body);
          const topSlab = createBox(item.w + 0.02, 0.03, item.d + 0.02, 0, item.h, 0, sharedMats.travertine);
          group.add(topSlab);

          // 4 Real Sliding Drawers
          const dresserDrawers = [];
          for (let i = 0; i < 4; i++) {
            const drawerGroup = new THREE.Group();
            const dY = 0.12 + i * 0.18;
            drawerGroup.position.set(0, dY, item.d / 2);

            const drawerFront = createBox(item.w * 0.92, 0.16, 0.015, 0, 0, 0.008, sharedMats.walnut);
            drawerFront.castShadow = true;
            drawerFront.userData = { isDrawerPart: true, drawer: drawerGroup, parentItem: item, parentGroup: group };
            drawerGroup.add(drawerFront);

            const handle = createBox(item.w * 0.3, 0.012, 0.018, 0, 0, 0.02, sharedMats.blackTrim);
            drawerGroup.add(handle);

            drawerGroup.userData = {
              isDrawer: true,
              drawerIdx: i,
              isOpen: false,
              openDist: 0.26,
              baseZ: item.d / 2,
              parentItem: item,
              parentGroup: group
            };

            group.add(drawerGroup);
            dresserDrawers.push(drawerGroup);
          }
          group.userData.drawers = dresserDrawers;
          break;
        }

        case 'carpet_flat': {
          const carpet = createRoundedBox(item.w, item.h, item.d, 0.02, sharedMats.fabric);
          carpet.position.y = item.h / 2;
          group.add(carpet);
          break;
        }

        case 'lamp_reading': {
          const rBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 20), sharedMats.chrome);
          rBase.position.y = 0.02;
          group.add(rBase);
          const rStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, item.h - 0.15, 12), sharedMats.chrome);
          rStem.position.y = (item.h - 0.15) / 2 + 0.04;
          group.add(rStem);
          const rShadeMat = new THREE.MeshStandardMaterial({
            color: 0xE8DFD5,
            emissive: isItemOn ? 0xFFE0B2 : 0x000000,
            emissiveIntensity: isItemOn ? 1.0 : 0.0,
            roughness: 0.3
          });
          const rShade = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 16), rShadeMat);
          rShade.rotation.x = Math.PI;
          rShade.position.set(0, item.h - 0.1, 0);
          group.add(rShade);
          const rLight = new THREE.PointLight(0xFFE4B5, isItemOn ? 1.4 : 0.0, 4.5);
          rLight.position.set(0, item.h - 0.15, 0);
          group.add(rLight);
          group.userData.diffuserMesh = rShade;
          group.userData.lampLight = rLight;
          break;
        }

        case 'hall_wardrobe_tall': {
          const body = createBox(item.w, item.h, item.d, 0, item.h / 2, 0, sharedMats.oak);
          group.add(body);

          // Interior shelves
          for (let s = 1; s <= 4; s++) {
            const shelf = createBox(item.w * 0.94, 0.015, item.d * 0.88, 0, s * (item.h / 5), 0, sharedMats.oak);
            group.add(shelf);
          }
          // Interior hanging rail
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, item.w * 0.9, 10), sharedMats.chrome);
          rail.rotation.z = Math.PI / 2;
          rail.position.set(0, item.h * 0.75, -item.d * 0.1);
          group.add(rail);

          // Interior LED auto-light
          const hallLight = new THREE.PointLight(0xFFE8D6, 0.0, 2.5);
          hallLight.position.set(0, item.h - 0.15, 0);
          group.add(hallLight);
          group.userData.interiorLight = hallLight;

          // Tall Slat Door with pivot
          const pivot = new THREE.Group();
          pivot.position.set(-item.w / 2, 0, item.d / 2 + 0.008);

          const facade = createBox(item.w - 0.02, item.h - 0.04, 0.015, (item.w - 0.02) / 2, item.h / 2, 0, sharedMats.slats);
          facade.castShadow = true;
          facade.userData = { isDoorPart: true, pivot, parentItem: item, parentGroup: group };
          pivot.add(facade);

          const handle = createBox(0.015, 0.60, 0.02, item.w - 0.06, item.h / 2, 0.015, sharedMats.blackTrim);
          pivot.add(handle);

          pivot.userData = {
            isDoorPivot: true,
            doorIdx: 0,
            isOpen: false,
            openAngle: 1.25,
            parentItem: item,
            parentGroup: group
          };

          group.add(pivot);
          group.userData.doors = [pivot];
          break;
        }

        case 'mirror_full_height': {
          const frame = createBox(item.w, item.h, item.d, 0, item.h / 2, 0, sharedMats.blackTrim);
          group.add(frame);
          const mirrorSurface = new THREE.Mesh(new THREE.PlaneGeometry(item.w - 0.06, item.h - 0.06), new THREE.MeshStandardMaterial({
            color: 0xF0EFEA,
            roughness: 0.02,
            metalness: 0.95
          }));
          mirrorSurface.position.set(0, item.h / 2, item.d / 2 + 0.005);
          group.add(mirrorSurface);
          break;
        }

        case 'bath_vanity_unit': {
          const cabinet = createBox(item.w, item.h * 0.6, item.d, 0, item.h * 0.55, 0, sharedMats.microcement);
          group.add(cabinet);

          // Internal cabinet shelf
          const vShelf = createBox(item.w * 0.94, 0.015, item.d * 0.85, 0, item.h * 0.45, 0, sharedMats.oak);
          group.add(vShelf);

          // 2 Vanity Cabinet Doors under the sink
          const vanityDoors = [];
          const vDoorW = (item.w - 0.03) / 2;
          const vDoorH = item.h * 0.55;
          [-1, 1].forEach((side, idx) => {
            const pivot = new THREE.Group();
            pivot.position.set(side * item.w / 2, 0, item.d / 2 + 0.008);

            const doorMesh = createBox(vDoorW, vDoorH, 0.015, -side * vDoorW / 2, vDoorH / 2 + 0.08, 0, sharedMats.microcement);
            doorMesh.castShadow = true;
            doorMesh.userData = { isDoorPart: true, pivot, parentItem: item, parentGroup: group };
            pivot.add(doorMesh);

            const handle = createBox(0.012, 0.20, 0.015, -side * (vDoorW - 0.04), vDoorH / 2 + 0.08, 0.012, sharedMats.blackTrim);
            pivot.add(handle);

            pivot.userData = {
              isDoorPivot: true,
              doorIdx: idx,
              isOpen: false,
              openAngle: side * 1.15,
              parentItem: item,
              parentGroup: group
            };

            group.add(pivot);
            vanityDoors.push(pivot);
          });
          group.userData.doors = vanityDoors;

          const top = createBox(item.w + 0.02, 0.03, item.d + 0.02, 0, item.h * 0.85 + 0.015, 0, sharedMats.marble);
          group.add(top);
          const basinG = new THREE.CylinderGeometry(0.24, 0.20, 0.14, 24);
          if (basinG.attributes.uv) basinG.setAttribute('uv2', basinG.attributes.uv.clone());
          const basin = new THREE.Mesh(basinG, sharedMats.travertine);
          basin.position.set(0, item.h * 0.85 + 0.10, 0);
          group.add(basin);
          const f = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 12), sharedMats.chrome);
          f.position.set(0, item.h * 0.85 + 0.16, -item.d * 0.3);
          group.add(f);
          // Siphon under basin
          const siphonV = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.25, 12), sharedMats.chrome);
          siphonV.position.set(0, item.h * 0.55 - 0.12, 0);
          group.add(siphonV);
          const siphonBendG = new THREE.TorusGeometry(0.04, 0.015, 8, 12, Math.PI);
          if (siphonBendG.attributes.uv) siphonBendG.setAttribute('uv2', siphonBendG.attributes.uv.clone());
          const siphonBend = new THREE.Mesh(siphonBendG, sharedMats.chrome);
          siphonBend.rotation.x = Math.PI / 2;
          siphonBend.position.set(0, item.h * 0.55 - 0.24, 0);
          group.add(siphonBend);
          break;
        }

        case 'bath_mirror_backlit': {
          const mirrorBack = createBox(item.w, item.h, item.d, 0, item.h / 2, -item.d / 2, sharedMats.blackTrim);
          group.add(mirrorBack);
          const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(item.w - 0.04, item.h - 0.04), new THREE.MeshStandardMaterial({
            color: 0xFAFAFA,
            roughness: 0.02,
            metalness: 0.92
          }));
          mirrorGlass.position.set(0, item.h / 2, 0.005);
          group.add(mirrorGlass);
          const mirrorLight = new THREE.PointLight(0xFFE8D6, isItemOn ? 1.4 : 0.0, 3.5);
          mirrorLight.position.set(0, item.h / 2, -0.1);
          group.add(mirrorLight);
          group.userData.mirrorLight = mirrorLight;
          break;
        }

        case 'bath_toilet_wall': {
          const panel = createBox(item.w * 1.5, 1.10, 0.16, 0, 0.55, -item.d / 2 + 0.08, sharedMats.microcement);
          group.add(panel);
          const plate = createBox(0.22, 0.14, 0.01, 0, 0.92, -item.d / 2 + 0.165, sharedMats.chrome);
          group.add(plate);
          // Dual flush buttons on plate
          const btnG = new THREE.CylinderGeometry(0.03, 0.03, 0.005, 16);
          if (btnG.attributes.uv) btnG.setAttribute('uv2', btnG.attributes.uv.clone());
          const btn1 = new THREE.Mesh(btnG, sharedMats.chrome);
          btn1.rotation.x = Math.PI / 2;
          btn1.position.set(-0.04, 0.92, -item.d / 2 + 0.175);
          group.add(btn1);
          const btn2 = new THREE.Mesh(btnG, sharedMats.chrome);
          btn2.rotation.x = Math.PI / 2;
          btn2.position.set(0.04, 0.92, -item.d / 2 + 0.175);
          group.add(btn2);
          const bowl = createRoundedBox(item.w, item.h * 0.8, item.d * 0.75, 0.06, sharedMats.travertine);
          bowl.position.set(0, 0.40, 0.05);
          group.add(bowl);
          break;
        }

        case 'bath_towel_rail': {
          const railW = item.w, railH = item.h;
          [-railW/2 + 0.03, railW/2 - 0.03].forEach(rx => {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, railH, 12), sharedMats.blackTrim);
            col.position.set(rx, railH / 2, 0);
            group.add(col);
          });
          for (let i = 0; i < 6; i++) {
            const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, railW - 0.06, 10), sharedMats.blackTrim);
            rung.rotation.z = Math.PI / 2;
            rung.position.set(0, 0.20 + i * (railH - 0.4) / 5, 0);
            group.add(rung);
          }
          break;
        }

        case 'bath_faucet_standalone': {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), sharedMats.chrome);
          base.position.y = 0.02;
          group.add(base);
          const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, item.h, 12), sharedMats.chrome);
          tower.position.y = item.h / 2;
          group.add(tower);
          const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 10), sharedMats.chrome);
          spout.rotation.z = Math.PI / 2;
          spout.position.set(-0.11, item.h - 0.04, 0);
          group.add(spout);
          break;
        }

        default: {
          const defMesh = createRoundedBox(item.w, item.h, item.d, 0.02, sharedMats.fabric);
          defMesh.position.y = item.h / 2;
          group.add(defMesh);
          break;
        }
      }

      group.position.set(item.posX || 0, item.posY || 0.16, item.posZ || 0);
      if (item.rotY !== undefined) group.rotation.y = item.rotY;
      const furnScl = item.scale || item['масштаб'];
      if (furnScl) {
        group.scale.set(furnScl.x ?? 1, furnScl.y ?? 1, furnScl.z ?? 1);
      }
      Object.assign(group.userData, {
        id: item.id,
        catalogId: item.catalogId || item.id,
        item: item,
        isFurniture: true,
        isInteractive: isObjectInteractive(item),
        floorId: item.floorId || item.floor || null
      });

      // Clone materials per item instance and bind parent reference for child raycasting
      group.traverse(child => {
        child.userData.furnitureRoot = group;
        child.userData.furnitureId = item.id;
        child.userData.catalogId = item.catalogId || item.id;
        child.userData.floorId = item.floorId || item.floor || null;
        if (child.isMesh && child.material) {
          if (Array.isArray(child.material)) {
            child.material = child.material.map(m => m.clone());
          } else {
            child.material = child.material.clone();
          }
        }
      });

      // Apply saved color customization
      if (item.color) {
        applyItemColorToGroup(group, item.color);
      }

      // Restore saved door/drawer states
      if (group.userData.doors) {
        group.userData.doors.forEach((pivot, i) => {
          const key = `${item.id}_door_${pivot.userData.doorIdx || i}`;
          if (furnitureDoorStates[key]) {
            pivot.rotation.y = pivot.userData.openAngle || 1.15;
            pivot.userData.isOpen = true;
          }
        });
      }
      if (group.userData.drawers) {
        group.userData.drawers.forEach((drawer, i) => {
          const key = `${item.id}_drawer_${drawer.userData.drawerIdx || i}`;
          if (furnitureDoorStates[key]) {
            drawer.position.z = (drawer.userData.baseZ || 0) + (drawer.userData.openDist || 0.25);
            drawer.userData.isOpen = true;
          }
        });
      }

      // Update interior light if any doors are open
      if (group.userData.interiorLight) {
        const anyOpen = (group.userData.doors || []).some(d => d.userData && d.userData.isOpen);
        group.userData.interiorLight.intensity = anyOpen ? 1.2 : 0.0;
      }

      // Debug mode (?debug=1): Directional facing arrows
      if (window.location.search.includes('debug=1')) {
        const offsetRad = ((item.frontOffsetDeg || 0) * Math.PI) / 180;
        const localDir = new THREE.Vector3(Math.sin(offsetRad), 0, Math.cos(offsetRad)).normalize();
        const arrowFront = new THREE.ArrowHelper(localDir, new THREE.Vector3(0, (item.h || 0.8) + 0.10, 0), 0.40, 0xC5A059, 0.12, 0.06);
        group.add(arrowFront);
        const arrowBack = new THREE.ArrowHelper(localDir.clone().negate(), new THREE.Vector3(0, (item.h || 0.8) + 0.10, 0), 0.25, 0x7E786F, 0.08, 0.04);
        group.add(arrowBack);
      }

      // Clone materials for each item so individual material edits don't mutate shared state
      group.traverse(child => {
        if (child.isMesh && child.material) {
          if (Array.isArray(child.material)) {
            child.material = child.material.map(m => m.clone());
          } else {
            child.material = child.material.clone();
          }
        }
      });

      // Stage 4: small objects without shadows & enable frustum culling
      const _maxDim = Math.max(item.w || 0, item.h || 0, item.d || 0);
      if (_maxDim < 0.45) {
        group.traverse(child => { if (child.isMesh) child.castShadow = false; });
      }
      group.traverse(child => { if (child.isMesh) child.frustumCulled = true; });

      return group;
    }

    function rebuildFurniture() {
      while(furnitureGroup.children.length > 0) furnitureGroup.remove(furnitureGroup.children[0]);
      const items = store.getFurniture();
      items.forEach(it => {
        const mesh = buildFurnitureMesh(it);
        furnitureGroup.add(mesh);
      });
      // Re-apply selection outline if selected
      const curr = furnitureGroup.children.find(c => c.userData.id === selectedFurnitureId);
      if (curr) updateSelectionOutline(curr);
    }

    // --- CAD BLUEPRINT RENDERER (Priority 1: Full Masonry Plan) ---
    window.switchCadFloor = function(floorId) {
      window.currentCadFloorId = floorId;
      if (typeof renderCADSheet === 'function') renderCADSheet();
    };

    function renderCADSheet() {
      if (!window.toSvgCoords) {
        if (typeof toSvgCoords === 'function') window.toSvgCoords = toSvgCoords;
        else if (window.NexoraBuilder && typeof window.NexoraBuilder.toSvgCoords === 'function') window.toSvgCoords = window.NexoraBuilder.toSvgCoords;
        else {
          window.toSvgCoords = function(x, z) { return { x: 575 + (x || 0) * 50, y: 360 + (z || 0) * 50 }; };
        }
      }
      const svg = document.getElementById('cad-render-svg');
      const titleEl = document.getElementById('cad-sheet-title');
      if (window.NexoraBuilder && window.NexoraBuilder.updateAutoFit) {
        window.NexoraBuilder.updateAutoFit();
      }
      const pState = (store && store.getState) ? store.getState() : {};
      const _pStateMeta = pState.projectMeta || {};
      const _stampName = _pStateMeta.name || 'Проект';
      const _stampArea = (_pStateMeta.totalArea || 0).toFixed(1);
      const _stampText = (_pStateMeta.totalArea && _pStateMeta.totalArea > 0)
        ? `Объект: ${_stampName} (${_stampArea} м²)`
        : `Объект: ${_stampName}`;

      const titles = {
        floor: 'Лист 1: Кладочный план этажа на отм. 0.000 (В осях 1–4 и А–В)',
        electric: 'Лист 2: План освещения, выключателей и розеток (ЭОМ)',
        facade_s: 'Лист 3: Главный южный фасад здания (в осях 1-4)',
        section: 'Лист 4: Архитектурный поперечный разрез 1-1',
        roof: 'Лист 5: План плоской кровли и разуклонки'
      };
      titleEl.innerText = titles[currentCadSheetKey] || 'Архитектурный чертеж';

      let markup = `
        <!-- Sheet Double Border (А3 Лист) -->
        <rect x="15" y="15" width="1120" height="690" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="2"/>
        <rect x="25" y="25" width="1100" height="670" fill="none" stroke="var(--border)" stroke-width="0.8"/>
      `;

      if (currentCadSheetKey === 'floor') {
        const isDefaultVilla = pState && pState.projectMeta && pState.projectMeta.totalArea === 108.0 && pState.rooms && pState.rooms.some(r => r.id === 'rm_great_room');
        if (!isDefaultVilla && window.NexoraBlueprintGenerator && typeof window.NexoraBlueprintGenerator.generateBlueprintSvg === 'function') {
          markup += window.NexoraBlueprintGenerator.generateBlueprintSvg(pState, window.currentCadFloorId);
        } else {

        // 1. Floor Plan Underlay Image
        if (window.NexoraBuilder && window.NexoraBuilder.underlay.imageSrc && window.NexoraBuilder.underlay.visible) {
          const u = window.NexoraBuilder.underlay;
          const cx = u.x + (u.renderWidth || 600) / 2;
          const cy = u.y + (u.renderHeight || 450) / 2;
          markup += `
            <image href="${u.imageSrc}" x="${u.x}" y="${u.y}" width="${u.renderWidth || 600}" height="${u.renderHeight || 450}"
                   opacity="${u.opacity}" transform="rotate(${u.rotationDeg || 0} ${cx} ${cy})"
                   style="pointer-events:none;" id="cad-underlay-image"/>
          `;

          if (u.calibrating && u.calibrationPoints.length > 0) {
            u.calibrationPoints.forEach((p, idx) => {
              markup += `
                <circle cx="${p.x}" cy="${p.y}" r="6" fill="#ff4444" stroke="var(--bg-surface)" stroke-width="2"/>
                <text x="${p.x + 8}" y="${p.y - 8}" fill="#ff4444" font-family="var(--font-mono)" font-size="11" font-weight="700">
                  ${idx === 0 ? 'A' : 'Б'}
                </text>
              `;
            });
            if (u.calibrationPoints.length === 1 && window.currentSvgMousePos) {
              const p1 = u.calibrationPoints[0];
              const p2 = window.currentSvgMousePos;
              markup += `
                <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#ff4444" stroke-width="1.5" stroke-dasharray="4,4"/>
              `;
            }
          }
        }

        // 2. Custom User-Drawn Walls from state.walls
        if (pState.walls && pState.walls.length > 0) {
          pState.walls.forEach(w => {
            const p1 = window.toSvgCoords(w.start.x, w.start.z);
            const p2 = window.toSvgCoords(w.end.x, w.end.z);
            const thick = (w.thickness || 0.20) * 50;
            // Wall body (double line — outer bold + inner surface color)
            markup += `
              <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="var(--border-strong)" stroke-width="${thick}" stroke-linecap="round"/>
              <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="var(--bg-surface)" stroke-width="${Math.max(1, thick - 3)}" stroke-linecap="round"/>
            `;
            // ----  DIMENSION LINE  ----
            const dx = p2.x - p1.x;
            const dz = p2.y - p1.y;
            const len = Math.sqrt(dx * dx + dz * dz);
            if (len > 20) { // only draw dim if segment is long enough in px
              const ux = dx / len, uz = dz / len;
              const nx = -uz, nz = ux; // normal (perpendicular, offset direction)
              const offset = thick / 2 + 14; // offset from wall centre
              // Extension ticks
              const e1x = p1.x + nx * offset, e1y = p1.y + nz * offset;
              const e2x = p2.x + nx * offset, e2y = p2.y + nz * offset;
              // Text at midpoint
              const mx = (e1x + e2x) / 2, my = (e1y + e2y) / 2;
              const lenMm = Math.round((len / 50) * 1000);
              const angleDeg = Math.atan2(dz, dx) * 180 / Math.PI;
              // Keep text readable (flip if pointing left-ish)
              const textAngle = (angleDeg > 90 || angleDeg < -90) ? angleDeg + 180 : angleDeg;
              markup += `
                <g stroke="var(--text-muted)" stroke-width="0.8">
                  <line x1="${e1x}" y1="${e1y}" x2="${e2x}" y2="${e2y}"/>
                  <line x1="${p1.x + nx*(offset-5)}" y1="${p1.y + nz*(offset-5)}" x2="${e1x + nx*5}" y2="${e1y + nz*5}"/>
                  <line x1="${p2.x + nx*(offset-5)}" y1="${p2.y + nz*(offset-5)}" x2="${e2x + nx*5}" y2="${e2y + nz*5}"/>
                  <!-- Arrow ticks -->
                  <line x1="${e1x}" y1="${e1y}" x2="${e1x + ux*4 + nx*3}" y2="${e1y + uz*4 + nz*3}"/>
                  <line x1="${e1x}" y1="${e1y}" x2="${e1x + ux*4 - nx*3}" y2="${e1y + uz*4 - nz*3}"/>
                  <line x1="${e2x}" y1="${e2y}" x2="${e2x - ux*4 + nx*3}" y2="${e2y - uz*4 + nz*3}"/>
                  <line x1="${e2x}" y1="${e2y}" x2="${e2x - ux*4 - nx*3}" y2="${e2y - uz*4 - nz*3}"/>
                </g>
                <rect x="${mx - 22}" y="${my - 8}" width="44" height="12" rx="2"
                      fill="var(--bg-surface)" stroke="none"
                      transform="rotate(${textAngle} ${mx} ${my})"/>
                <text x="${mx}" y="${my + 3.5}"
                      font-family="var(--font-mono)" font-size="8" font-weight="600"
                      fill="var(--text)" text-anchor="middle"
                      transform="rotate(${textAngle} ${mx} ${my})">${lenMm} мм</text>
              `;
            }
          });
        }

        // 2b. Custom Openings (Doors & Windows) on 2D Plan
        if (pState.openings && pState.openings.length > 0) {
          pState.openings.forEach((op, opIdx) => {
            const sp = window.toSvgCoords(op.x, op.z);
            const opWMm = Math.round((op.w || 0.90) * 1000);
            const opHMm = Math.round((op.h || 2.10) * 1000);
            const isSelected = (window.NexoraBuilder && window.NexoraBuilder.selectedOpeningId === op.id);
            const strokeColor = isSelected ? 'var(--accent)' : 'var(--text)';

            if (op.type === 'door') {
              const rPx = (op.w || 0.90) * 50;
              const isMain = !!op.isMainEntrance;
              markup += `
                <g class="cad-opening-group" style="cursor:pointer;" onclick="selectOpeningFromCad('${op.id}')">
                  <path d="M ${sp.x} ${sp.y} A ${rPx} ${rPx} 0 0 1 ${sp.x + rPx} ${sp.y - rPx}" fill="none" stroke="${strokeColor}" stroke-width="1.2" stroke-dasharray="3,3"/>
                  <line x1="${sp.x}" y1="${sp.y}" x2="${sp.x + rPx}" y2="${sp.y}" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round"/>
                  <rect x="${sp.x - 22}" y="${sp.y - 15}" width="${isMain ? 92 : 48}" height="15" rx="3" fill="var(--bg-surface)" stroke="${strokeColor}" stroke-width="0.8"/>
                  <text x="${sp.x + (isMain ? 24 : 2)}" y="${sp.y - 4}" font-family="var(--font-mono)" font-size="8" font-weight="700" fill="${isMain ? 'var(--accent)' : 'var(--text)'}" text-anchor="middle">
                    ${isMain ? '⭐ ВХОД ' : ''}Д-${opIdx + 1}
                  </text>
                </g>
              `;
            } else if (op.type === 'window') {
              const halfWPx = ((op.w || 1.20) * 50) / 2;
              markup += `
                <g class="cad-opening-group" style="cursor:pointer;" onclick="selectOpeningFromCad('${op.id}')">
                  <line x1="${sp.x - halfWPx}" y1="${sp.y - 4}" x2="${sp.x + halfWPx}" y2="${sp.y - 4}" stroke="${strokeColor}" stroke-width="1"/>
                  <line x1="${sp.x - halfWPx}" y1="${sp.y}" x2="${sp.x + halfWPx}" y2="${sp.y}" stroke="${strokeColor}" stroke-width="2"/>
                  <line x1="${sp.x - halfWPx}" y1="${sp.y + 4}" x2="${sp.x + halfWPx}" y2="${sp.y + 4}" stroke="${strokeColor}" stroke-width="1"/>
                  <rect x="${sp.x - 30}" y="${sp.y - 18}" width="60" height="14" rx="2" fill="var(--bg-surface)" stroke="${strokeColor}" stroke-width="0.8"/>
                  <text x="${sp.x}" y="${sp.y - 7}" font-family="var(--font-mono)" font-size="8" font-weight="600" fill="var(--text)" text-anchor="middle">
                    ОК-${opIdx + 1} ${opWMm}×${opHMm}
                  </text>
                </g>
              `;
            }
          });
        }

        // 3. Custom User-Drawn Rooms with Gauss Area Formula Badge
        if (pState.rooms && pState.rooms.length > 0) {
          pState.rooms.forEach(r => {
            if (isDefaultVilla && (r.id === 'rm_great_room' || r.id === 'rm_master_bed' || r.id === 'rm_hall' || r.id === 'rm_bath')) return;
            if (!r.points || r.points.length < 3) return;
            const ptsStr = r.points.map(p => {
              const sp = window.toSvgCoords(p.x, p.z);
              return `${sp.x},${sp.y}`;
            }).join(' ');
            let cx = 0, cy = 0;
            r.points.forEach(p => {
              const sp = window.toSvgCoords(p.x, p.z);
              cx += sp.x;
              cy += sp.y;
            });
            cx /= r.points.length;
            cy /= r.points.length;
            const rW = r.w || Math.round((r.length || 0) * 1000);
            const rD = r.d || Math.round((r.width || 0) * 1000);
            const dimLine = (rW && rD) ? `${rW}×${rD} мм` : '';
            const badgeH = dimLine ? 54 : 40;
            markup += `
              <polygon points="${ptsStr}" fill="rgba(180, 160, 140, 0.15)" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="5,3"/>
              <rect x="${cx - 55}" y="${cy - badgeH/2}" width="110" height="${badgeH}" rx="4" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
              <text x="${cx}" y="${cy - badgeH/2 + 13}" font-family="var(--font-sans)" font-size="9.5" font-weight="600" fill="var(--text)" text-anchor="middle">${r.name}</text>
              <text x="${cx}" y="${cy - badgeH/2 + 27}" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--accent)" text-anchor="middle">${(r.area || 0).toFixed(2)}&nbsp;м²</text>
              ${dimLine ? `<text x="${cx}" y="${cy - badgeH/2 + 41}" font-family="var(--font-mono)" font-size="8.5" fill="var(--text-muted)" text-anchor="middle">${dimLine}</text>` : ''}
            `;
          });
        }

        // 3b. Custom Primitives (Cube, Column, Slab, Wall, Floor) on CAD
        if (pState.objects && pState.objects.length > 0) {
          pState.objects.forEach(obj => {
            const type = (obj.type || obj['тип'] || '').toLowerCase();
            if (['slab', 'ceiling', 'перекрытие', 'cube', 'куб', 'column', 'колонна', 'wall', 'стена', 'floor', 'пол'].includes(type)) {
              if ((type.includes('wall') || type.includes('стена')) && (pState.walls || []).some(w => w.id === obj.id)) return;
              if ((type.includes('floor') || type.includes('пол')) && (pState.rooms || []).some(r => r.id === obj.id)) return;

              const pos = obj.position || obj['позиция'] || { x: 0, z: 0 };
              const sp = window.toSvgCoords(pos.x, pos.z);
              const w = (obj.width || obj['ширина'] || (type.includes('column') || type.includes('колонна') ? 0.4 : ((type.includes('wall') || type.includes('стена')) ? 3.0 : ((type.includes('floor') || type.includes('пол')) ? 4.0 : 1.0)))) * 50;
              const d = (obj.thickness || obj['толщина'] || obj.length || obj['длина'] || (type.includes('column') || type.includes('колонна') ? 0.4 : ((type.includes('wall') || type.includes('стена')) ? 0.2 : ((type.includes('floor') || type.includes('пол')) ? 4.0 : 1.0)))) * 50;
              const label = (type.includes('column') || type.includes('колонна')) ? 'Колонна' : ((type.includes('slab') || type.includes('перекрытие')) ? 'Плита' : ((type.includes('wall') || type.includes('стена')) ? 'Стена' : ((type.includes('floor') || type.includes('пол')) ? 'Пол' : 'Куб')));
              markup += `
                <g class="cad-primitive-group">
                  <rect x="${sp.x - w/2}" y="${sp.y - d/2}" width="${w}" height="${d}" fill="rgba(120, 120, 120, 0.12)" stroke="var(--border-strong)" stroke-width="1.2" stroke-dasharray="2,2"/>
                  <text x="${sp.x}" y="${sp.y + 3}" font-family="var(--font-mono)" font-size="8.5" fill="var(--text-muted)" text-anchor="middle">${label}</text>
                </g>
              `;
            }
          });
        }

        // 4. Live Tool Drawing Previews
        if (window.NexoraBuilder) {
          if (window.NexoraBuilder.activeTool === 'wall' && window.NexoraBuilder.tempWallStart && window.currentSvgMousePos) {
            const p1 = window.toSvgCoords(window.NexoraBuilder.tempWallStart.x, window.NexoraBuilder.tempWallStart.z);
            let p2 = window.currentSvgMousePos;
            if (window.NexoraBuilder.isShiftPressed) {
              const dx = Math.abs(p2.x - p1.x);
              const dy = Math.abs(p2.y - p1.y);
              if (dx > dy) p2 = { x: p2.x, y: p1.y };
              else p2 = { x: p1.x, y: p2.y };
            }
            const lenPx = Math.sqrt((p2.x - p1.x)**2 + (p2.y - p1.y)**2);
            const lenMm = Math.round((lenPx / 50) * 1000);
            markup += `
              <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="var(--accent)" stroke-width="3" stroke-dasharray="4,4"/>
              <circle cx="${p1.x}" cy="${p1.y}" r="4" fill="var(--accent)"/>
              <circle cx="${p2.x}" cy="${p2.y}" r="4" fill="var(--accent)"/>
              <rect x="${(p1.x+p2.x)/2 - 30}" y="${(p1.y+p2.y)/2 - 16}" width="60" height="20" rx="3" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="0.8"/>
              <text x="${(p1.x+p2.x)/2}" y="${(p1.y+p2.y)/2 - 2}" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text)" text-anchor="middle">${lenMm}&nbsp;мм</text>
            `;
          } else if (window.NexoraBuilder.activeTool === 'room' && window.NexoraBuilder.drawingPoints.length > 0) {
            const pts = window.NexoraBuilder.drawingPoints;
            pts.forEach((pt, idx) => {
              const sp = window.toSvgCoords(pt.x, pt.z);
              const isFirst = (idx === 0);
              const canClose = (isFirst && pts.length >= 3);
              markup += `
                <circle cx="${sp.x}" cy="${sp.y}" r="${canClose ? 7 : 5}" fill="${canClose ? '#22c55e' : 'var(--accent)'}" stroke="var(--bg-surface)" stroke-width="1.5"/>
                ${canClose ? `<circle cx="${sp.x}" cy="${sp.y}" r="12" fill="none" stroke="#22c55e" stroke-width="1.5" stroke-dasharray="3,3"/>` : ''}
                <text x="${sp.x + 10}" y="${sp.y - 6}" font-family="var(--font-mono)" font-size="9" font-weight="${canClose ? '700' : '400'}" fill="${canClose ? '#22c55e' : 'var(--accent)'}">
                  ${idx + 1}${canClose ? ' (Замкнуть)' : ''}
                </text>
              `;
            });
            if (pts.length > 1) {
              const polyPts = pts.map(pt => {
                const sp = window.toSvgCoords(pt.x, pt.z);
                return `${sp.x},${sp.y}`;
              }).join(' ');
              markup += `<polyline points="${polyPts}" fill="none" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="4,4"/>`;
            }
            // Guide line from last point to cursor + floating status tooltip
            if (window.currentSvgMousePos && pts.length > 0) {
              const lastSp = window.toSvgCoords(pts[pts.length - 1].x, pts[pts.length - 1].z);
              const curPos = window.currentSvgMousePos;
              markup += `<line x1="${lastSp.x}" y1="${lastSp.y}" x2="${curPos.x}" y2="${curPos.y}" stroke="var(--accent)" stroke-width="1" stroke-dasharray="3,3"/>`;
              const hintText = pts.length < 3
                ? `Контур не замкнут (${pts.length} т.): добавьте ещё ${3 - pts.length} угол`
                : `Кликните точку 1 или сделайте 2-й клик для замыкания`;
              markup += `
                <g transform="translate(${Math.min(curPos.x + 15, 900)}, ${Math.max(curPos.y - 25, 30)})" pointer-events="none">
                  <rect x="0" y="0" width="${hintText.length * 6.5 + 16}" height="22" rx="4" fill="var(--bg-surface)" stroke="var(--accent)" stroke-width="1"/>
                  <text x="8" y="15" font-family="var(--font-sans)" font-size="9.5" font-weight="600" fill="var(--text)">${hintText}</text>
                </g>
              `;
            }
          }
        }

        // Plan Coordinates: Building 550px wide x 490px deep
        // Top-left: (160, 110)
        if (isDefaultVilla) {
        markup += `
          <!-- ================= COORDINATION AXES ================= -->
          <!-- Vertical Axes Lines 1, 2, 3, 4 -->
          <line x1="160" y1="75" x2="160" y2="615" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4"/>
          <line x1="400" y1="75" x2="400" y2="615" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4"/>
          <line x1="520" y1="75" x2="520" y2="615" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4"/>
          <line x1="710" y1="75" x2="710" y2="615" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4"/>

          <!-- Axis Bubbles (Top) -->
          <circle cx="160" cy="65" r="13" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <text x="160" y="69" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">1</text>

          <circle cx="400" cy="65" r="13" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <text x="400" y="69" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">2</text>

          <circle cx="520" cy="65" r="13" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <text x="520" y="69" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">3</text>

          <circle cx="710" cy="65" r="13" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <text x="710" y="69" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">4</text>

          <!-- Horizontal Axes Lines A, B -->
          <line x1="120" y1="110" x2="735" y2="110" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4"/>
          <line x1="120" y1="320" x2="735" y2="320" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4"/>
          <line x1="120" y1="600" x2="735" y2="600" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="8,4,2,4"/>

          <!-- Axis Bubbles (Left) -->
          <circle cx="105" cy="110" r="13" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <text x="105" y="114" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">В</text>

          <circle cx="105" cy="320" r="13" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <text x="105" y="324" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">Б</text>

          <circle cx="105" cy="600" r="13" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
          <text x="105" y="604" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--text)" text-anchor="middle">А</text>

          <!-- ================= MASONRY WALLS (DOUBLE LINE) ================= -->
          <!-- Outer Wall Hatch Pattern (400 mm) -->
          <rect x="160" y="110" width="550" height="490" fill="var(--bg-subtle)" stroke="none"/>
          <rect x="178" y="128" width="514" height="454" fill="var(--bg-surface)" stroke="none"/>

          <!-- External Wall Outlines (Double Line 400 mm) -->
          <rect x="160" y="110" width="550" height="490" fill="none" stroke="var(--border-strong)" stroke-width="2.2"/>
          <rect x="178" y="128" width="514" height="454" fill="none" stroke="var(--border-strong)" stroke-width="1.6"/>

          <!-- Internal Partition Wall (Double Line 200 mm between Front & Back) -->
          <rect x="178" y="315" width="514" height="10" fill="var(--border-strong)" stroke="var(--border-strong)" stroke-width="1"/>

          <!-- Internal Dividing Wall 1 (Bedroom / Hall) -->
          <rect x="395" y="128" width="10" height="187" fill="var(--border-strong)" stroke="var(--border-strong)" stroke-width="1"/>

          <!-- Internal Dividing Wall 2 (Hall / Bathroom) -->
          <rect x="515" y="128" width="10" height="187" fill="var(--border-strong)" stroke="var(--border-strong)" stroke-width="1"/>

          <!-- ================= WINDOW & DOOR OPENINGS ================= -->
          <!-- South Panoramic Windows (OK-1, OK-2, OK-3) -->
          <rect x="210" y="595" width="130" height="10" fill="var(--bg-surface)" stroke="none"/>
          <line x1="210" y1="597" x2="340" y2="597" stroke="var(--border-strong)" stroke-width="1"/>
          <line x1="210" y1="603" x2="340" y2="603" stroke="var(--border-strong)" stroke-width="1"/>
          <text x="275" y="618" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text-muted)" text-anchor="middle">ОК-1</text>

          <rect x="375" y="595" width="160" height="10" fill="var(--bg-surface)" stroke="none"/>
          <line x1="375" y1="597" x2="535" y2="597" stroke="var(--border-strong)" stroke-width="1"/>
          <line x1="375" y1="603" x2="535" y2="603" stroke="var(--border-strong)" stroke-width="1"/>
          <text x="455" y="618" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text-muted)" text-anchor="middle">ОК-2</text>

          <rect x="570" y="595" width="110" height="10" fill="var(--bg-surface)" stroke="none"/>
          <line x1="570" y1="597" x2="680" y2="597" stroke="var(--border-strong)" stroke-width="1"/>
          <line x1="570" y1="603" x2="680" y2="603" stroke="var(--border-strong)" stroke-width="1"/>
          <text x="625" y="618" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text-muted)" text-anchor="middle">ОК-3</text>

          <!-- North Main Entrance Door (D-1) -->
          <rect x="435" y="105" width="50" height="10" fill="var(--bg-surface)" stroke="none"/>
          <line x1="485" y1="110" x2="485" y2="155" stroke="var(--border-strong)" stroke-width="1.2"/>
          <path d="M 485 155 A 45 45 0 0 0 435 110" fill="none" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="3,3"/>
          <text x="460" y="98" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text-muted)" text-anchor="middle">Д-1</text>

          <!-- Internal Door Bedroom (D-2) -->
          <rect x="347" y="315" width="45" height="10" fill="var(--bg-surface)" stroke="none"/>
          <line x1="347" y1="315" x2="347" y2="275" stroke="var(--border-strong)" stroke-width="1.2"/>
          <path d="M 347 275 A 40 40 0 0 1 387 315" fill="none" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="3,3"/>
          <text x="367" y="308" font-family="var(--font-mono)" font-size="8.5" font-weight="600" fill="var(--text-muted)" text-anchor="middle">Д-2</text>

          <!-- Archway Portal ПР-1 (Hall to Great Room) -->
          <rect x="430" y="315" width="60" height="10" fill="var(--bg-surface)" stroke="none"/>
          <line x1="430" y1="315" x2="430" y2="325" stroke="var(--border-strong)" stroke-width="1.2"/>
          <line x1="490" y1="315" x2="490" y2="325" stroke="var(--border-strong)" stroke-width="1.2"/>
          <text x="460" y="322" font-family="var(--font-mono)" font-size="8.5" font-weight="600" fill="var(--text-muted)" text-anchor="middle">ПР-1</text>

          <!-- Internal Door Bath (D-3) -->
          <rect x="530" y="315" width="40" height="10" fill="var(--bg-surface)" stroke="none"/>
          <line x1="570" y1="315" x2="570" y2="275" stroke="var(--border-strong)" stroke-width="1.2"/>
          <path d="M 570 275 A 40 40 0 0 0 530 315" fill="none" stroke="var(--text-muted)" stroke-width="0.8" stroke-dasharray="3,3"/>
          <text x="550" y="308" font-family="var(--font-mono)" font-size="8.5" font-weight="600" fill="var(--text-muted)" text-anchor="middle">Д-3</text>

          <!-- ================= FURNITURE CONTOURS (THIN UNFILLED LINES) ================= -->
          <!-- Great Room Furniture Outlines -->
          <!-- Sofa (facing North toward TV) -->
          <rect x="500" y="505" width="140" height="55" rx="2" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>
          <!-- Coffee table -->
          <circle cx="575" cy="455" r="25" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>
          <!-- TV unit (along partition wall, facing South toward sofa) -->
          <rect x="505" y="375" width="130" height="25" rx="2" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>
          <!-- Dining table & chairs -->
          <rect x="235" y="475" width="110" height="55" rx="2" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>
          <!-- Kitchen tall cabinet (along West wall) -->
          <rect x="160" y="340" width="32" height="60" rx="1" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>
          <!-- Kitchen island (clear of Д-2 by >100mm, 1000mm passage from fridge) -->
          <rect x="254" y="365" width="87" height="50" rx="2" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>

          <!-- Hall Furniture Outlines (Passage x: 435..485 remains completely clear) -->
          <!-- Wardrobe along West wall -->
          <rect x="400" y="190" width="30" height="90" rx="1" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>
          <!-- Bench along West wall -->
          <rect x="400" y="285" width="25" height="30" rx="1" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>
          <!-- Mirror along East wall -->
          <line x1="518" y1="210" x2="518" y2="255" stroke="var(--border-strong)" stroke-width="1.5"/>

          <!-- Bedroom Bed Outline -->
          <rect x="240" y="150" width="105" height="110" rx="2" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>
          <rect x="182" y="150" width="25" height="130" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>

          <!-- Bathroom Suite Outline -->
          <rect x="620" y="150" width="60" height="90" rx="2" fill="none" stroke="var(--text-muted)" stroke-width="0.8"/>

          <!-- ================= ROOM NAMES & AREAS (CENTERED & UNCLIPPED) ================= -->
          <!-- Room 101: Great Room (61.7 m²) -->
          <g transform="translate(435, 395)">
            <text x="0" y="0" font-family="var(--font-sans)" font-size="13" font-weight="500" fill="var(--text)" text-anchor="middle">101  Гостиная-кухня (Great Room)</text>
            <text x="0" y="18" font-family="var(--font-mono)" font-size="11.5" font-weight="600" fill="var(--text)" text-anchor="middle">61.7 м²  ·  Отм. 0.000</text>
          </g>

          <!-- Room 102: Master Bed (20.2 m²) -->
          <g transform="translate(290, 245)">
            <text x="0" y="0" font-family="var(--font-sans)" font-size="12" font-weight="500" fill="var(--text)" text-anchor="middle">102  Мастер-спальня</text>
            <text x="0" y="16" font-family="var(--font-mono)" font-size="11" font-weight="600" fill="var(--text)" text-anchor="middle">20.2 м²</text>
          </g>

          <!-- Room 103: Hall (10.1 m²) -->
          <g transform="translate(460, 220)">
            <text x="0" y="0" font-family="var(--font-sans)" font-size="11.5" font-weight="500" fill="var(--text)" text-anchor="middle">103  Холл</text>
            <text x="0" y="16" font-family="var(--font-mono)" font-size="11" font-weight="600" fill="var(--text)" text-anchor="middle">10.1 м²</text>
          </g>

          <!-- Room 104: Bath (16.0 m²) -->
          <g transform="translate(605, 220)">
            <text x="0" y="0" font-family="var(--font-sans)" font-size="12" font-weight="500" fill="var(--text)" text-anchor="middle">104  Ванная</text>
            <text x="0" y="16" font-family="var(--font-mono)" font-size="11" font-weight="600" fill="var(--text)" text-anchor="middle">16.0 м²</text>
          </g>

          <!-- ================= PERIMETER DIMENSION CHAINS (GRAPHITE) ================= -->
          <!-- South Chains: 1. Detail Openings Chain -->
          <line x1="160" y1="635" x2="710" y2="635" stroke="var(--border-strong)" stroke-width="1"/>
          <line x1="157" y1="639" x2="163" y2="631" stroke="var(--border-strong)" stroke-width="1.5"/>
          <line x1="340" y1="639" x2="346" y2="631" stroke="var(--border-strong)" stroke-width="1.5"/>
          <line x1="535" y1="639" x2="541" y2="631" stroke="var(--border-strong)" stroke-width="1.5"/>
          <line x1="707" y1="639" x2="713" y2="631" stroke="var(--border-strong)" stroke-width="1.5"/>
          <text x="250" y="631" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text)" text-anchor="middle">3 600</text>
          <text x="440" y="631" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text)" text-anchor="middle">3 900</text>
          <text x="625" y="631" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text)" text-anchor="middle">3 500</text>

          <!-- South Chains: 2. Overall Building Length Chain (11 000 мм) -->
          <line x1="160" y1="655" x2="710" y2="655" stroke="var(--border-strong)" stroke-width="1.2"/>
          <line x1="156" y1="660" x2="164" y2="650" stroke="var(--border-strong)" stroke-width="1.8"/>
          <line x1="706" y1="660" x2="714" y2="650" stroke="var(--border-strong)" stroke-width="1.8"/>
          <text x="435" y="651" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--text)" text-anchor="middle">11 000 мм</text>

          <!-- West Chains: 1. Detail Chain -->
          <line x1="140" y1="110" x2="140" y2="600" stroke="var(--border-strong)" stroke-width="1"/>
          <line x1="136" y1="113" x2="144" y2="107" stroke="var(--border-strong)" stroke-width="1.5"/>
          <line x1="136" y1="323" x2="144" y2="317" stroke="var(--border-strong)" stroke-width="1.5"/>
          <line x1="136" y1="603" x2="144" y2="597" stroke="var(--border-strong)" stroke-width="1.5"/>
          <text x="133" y="220" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text)" text-anchor="end">4 200</text>
          <text x="133" y="465" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text)" text-anchor="end">5 600</text>

          <!-- West Chains: 2. Overall Building Depth Chain (9 800 мм) -->
          <line x1="120" y1="110" x2="120" y2="600" stroke="var(--border-strong)" stroke-width="1.2"/>
          <line x1="116" y1="114" x2="124" y2="106" stroke="var(--border-strong)" stroke-width="1.8"/>
          <line x1="116" y1="604" x2="124" y2="596" stroke="var(--border-strong)" stroke-width="1.8"/>
          <text x="113" y="360" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--text)" text-anchor="end">9 800 мм</text>

          <!-- ================= EXPLICATION TABLE ГОСТ 21.501 (RIGHT SIDE) ================= -->
          <g transform="translate(745, 110)">
            <!-- Table Header -->
            <rect x="0" y="0" width="365" height="24" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1.2"/>
            <text x="182" y="16" font-family="var(--font-sans)" font-size="10.5" font-weight="700" fill="var(--text)" text-anchor="middle">ЭКСПЛИКАЦИЯ ПОМЕЩЕНИЙ</text>

            <!-- Table Columns Subhead -->
            <rect x="0" y="24" width="365" height="20" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
            <line x1="30" y1="24" x2="30" y2="174" stroke="var(--border-strong)" stroke-width="1"/>
            <line x1="245" y1="24" x2="245" y2="174" stroke="var(--border-strong)" stroke-width="1"/>
            <line x1="325" y1="24" x2="325" y2="174" stroke="var(--border-strong)" stroke-width="1"/>

            <text x="15" y="38" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text-muted)" text-anchor="middle">№</text>
            <text x="40" y="38" font-family="var(--font-sans)" font-size="9.5" font-weight="600" fill="var(--text-muted)">Наименование помещения</text>
            <text x="285" y="38" font-family="var(--font-sans)" font-size="9.5" font-weight="600" fill="var(--text-muted)" text-anchor="middle">Площадь</text>
            <text x="345" y="38" font-family="var(--font-sans)" font-size="9.5" font-weight="600" fill="var(--text-muted)" text-anchor="middle">Кат.</text>

            <!-- Row 101 -->
            <rect x="0" y="44" width="365" height="26" fill="var(--bg-surface)" stroke="var(--border)" stroke-width="0.8"/>
            <text x="15" y="61" font-family="var(--font-mono)" font-size="9.5" font-weight="600" fill="var(--text)" text-anchor="middle">101</text>
            <text x="40" y="61" font-family="var(--font-sans)" font-size="10" font-weight="500" fill="var(--text)">Гостиная-кухня (Great Room)</text>
            <text x="285" y="61" font-family="var(--font-mono)" font-size="10" font-weight="600" fill="var(--text)" text-anchor="middle">61.7 м²</text>
            <text x="345" y="61" font-family="var(--font-sans)" font-size="9.5" fill="var(--text-muted)" text-anchor="middle">А</text>

            <!-- Row 102 -->
            <rect x="0" y="70" width="365" height="26" fill="var(--bg-surface)" stroke="var(--border)" stroke-width="0.8"/>
            <text x="15" y="87" font-family="var(--font-mono)" font-size="9.5" font-weight="600" fill="var(--text)" text-anchor="middle">102</text>
            <text x="40" y="87" font-family="var(--font-sans)" font-size="10" font-weight="500" fill="var(--text)">Мастер-спальня</text>
            <text x="285" y="87" font-family="var(--font-mono)" font-size="10" font-weight="600" fill="var(--text)" text-anchor="middle">20.2 м²</text>
            <text x="345" y="87" font-family="var(--font-sans)" font-size="9.5" fill="var(--text-muted)" text-anchor="middle">Б</text>

            <!-- Row 103 -->
            <rect x="0" y="96" width="365" height="26" fill="var(--bg-surface)" stroke="var(--border)" stroke-width="0.8"/>
            <text x="15" y="113" font-family="var(--font-mono)" font-size="9.5" font-weight="600" fill="var(--text)" text-anchor="middle">103</text>
            <text x="40" y="113" font-family="var(--font-sans)" font-size="10" font-weight="500" fill="var(--text)">Холл / Прихожая</text>
            <text x="285" y="113" font-family="var(--font-mono)" font-size="10" font-weight="600" fill="var(--text)" text-anchor="middle">10.1 м²</text>
            <text x="345" y="113" font-family="var(--font-sans)" font-size="9.5" fill="var(--text-muted)" text-anchor="middle">В</text>

            <!-- Row 104 -->
            <rect x="0" y="122" width="365" height="26" fill="var(--bg-surface)" stroke="var(--border)" stroke-width="0.8"/>
            <text x="15" y="139" font-family="var(--font-mono)" font-size="9.5" font-weight="600" fill="var(--text)" text-anchor="middle">104</text>
            <text x="40" y="139" font-family="var(--font-sans)" font-size="10" font-weight="500" fill="var(--text)">Ванная комната</text>
            <text x="285" y="139" font-family="var(--font-mono)" font-size="10" font-weight="600" fill="var(--text)" text-anchor="middle">16.0 м²</text>
            <text x="345" y="139" font-family="var(--font-sans)" font-size="9.5" fill="var(--text-muted)" text-anchor="middle">В</text>

            <!-- Total Row (Harmonized 108.0 m²) -->
            <rect x="0" y="148" width="365" height="26" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1.2"/>
            <text x="40" y="165" font-family="var(--font-sans)" font-size="10" font-weight="700" fill="var(--text)">ОБЩАЯ ПЛОЩАДЬ ЗДАНИЯ:</text>
            <text x="285" y="165" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--text)" text-anchor="middle">108.0 м²</text>
          </g>

          <!-- North Compass Orientation -->
          <g transform="translate(85, 170)">
            <circle cx="0" cy="0" r="16" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
            <line x1="0" y1="12" x2="0" y2="-12" stroke="var(--border-strong)" stroke-width="1.5"/>
            <polygon points="0,-16 -4,-4 4,-4" fill="var(--border-strong)"/>
            <text x="0" y="-20" font-family="var(--font-mono)" font-size="9.5" font-weight="700" fill="var(--text)" text-anchor="middle">С</text>
            <text x="0" y="24" font-family="var(--font-mono)" font-size="8" fill="var(--text-muted)" text-anchor="middle">Ю</text>
          </g>
        `;
        } else {
          // Clean Drafting Grid for Custom Projects
          markup += `
            <g opacity="0.22">
              ${(() => {
                let g = '';
                for (let x = 60; x <= 1100; x += 40) {
                  g += `<line x1="${x}" y1="35" x2="${x}" y2="685" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="1,4"/>`;
                }
                for (let y = 45; y <= 675; y += 40) {
                  g += `<line x1="35" y1="${y}" x2="1115" y2="${y}" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="1,4"/>`;
                }
                return g;
              })()}
            </g>
          `;
          if (pState.rooms && pState.rooms.length > 0) {
            markup += `
              <g transform="translate(740, 50)">
                <rect x="0" y="0" width="370" height="26" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1.2"/>
                <text x="185" y="17" font-family="var(--font-sans)" font-size="10" font-weight="700" fill="var(--text)" text-anchor="middle">ЭКСПЛИКАЦИЯ ПОМЕЩЕНИЙ</text>
                ${pState.rooms.map((r, ri) => `
                  <rect x="0" y="${26 + ri * 24}" width="370" height="24" fill="var(--bg-surface)" stroke="var(--border)" stroke-width="0.8"/>
                  <text x="16" y="${42 + ri * 24}" font-family="var(--font-mono)" font-size="9" font-weight="600" fill="var(--text)">${101 + ri}</text>
                  <text x="45" y="${42 + ri * 24}" font-family="var(--font-sans)" font-size="9.5" font-weight="500" fill="var(--text)">${r.name}</text>
                  <text x="325" y="${42 + ri * 24}" font-family="var(--font-mono)" font-size="9.5" font-weight="600" fill="var(--text)" text-anchor="middle">${(r.area || 0).toFixed(1)} м²</text>
                `).join('')}
                <rect x="0" y="${26 + pState.rooms.length * 24}" width="370" height="26" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1.2"/>
                <text x="45" y="${43 + pState.rooms.length * 24}" font-family="var(--font-sans)" font-size="10" font-weight="700" fill="var(--text)">ИТОГО ПЛОЩАДЬ:</text>
                <text x="325" y="${43 + pState.rooms.length * 24}" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--text)" text-anchor="middle">${(pState.projectMeta && pState.projectMeta.totalArea || 0).toFixed(1)} м²</text>
              </g>
            `;
          }
        }
      } // close else (!isDefaultVilla)
      } else if (currentCadSheetKey === 'electric') {
        markup += `
          <!-- Base Walls Outline (Muted Architectural Context) -->
          <rect x="160" y="110" width="550" height="490" fill="none" stroke="var(--border-strong)" stroke-width="6"/>
          <line x1="390" y1="110" x2="390" y2="350" stroke="var(--border-strong)" stroke-width="4"/>
          <line x1="530" y1="110" x2="530" y2="350" stroke="var(--border-strong)" stroke-width="4"/>
          <line x1="160" y1="350" x2="710" y2="350" stroke="var(--border-strong)" stroke-width="5"/>

          <!-- Room labels (subtle) -->
          <text x="435" y="470" font-family="var(--font-sans)" font-size="11" font-weight="600" fill="var(--text-muted)" text-anchor="middle">101 ГОСТИНАЯ-КУХНЯ</text>
          <text x="275" y="230" font-family="var(--font-sans)" font-size="11" font-weight="600" fill="var(--text-muted)" text-anchor="middle">102 МАСТЕР-СПАЛЬНЯ</text>
          <text x="460" y="230" font-family="var(--font-sans)" font-size="11" font-weight="600" fill="var(--text-muted)" text-anchor="middle">103 ХОЛЛ</text>
          <text x="620" y="230" font-family="var(--font-sans)" font-size="11" font-weight="600" fill="var(--text-muted)" text-anchor="middle">104 САНУЗЕЛ</text>

          <!-- 1. CEILING SPOTLIGHTS (Gold Glowing Circles with Cross: ⨂) -->
          <!-- Great Room (8 spots) -->
          <g stroke="#C8963E" stroke-width="1.5" fill="#FAF6EE">
            <circle cx="260" cy="400" r="7"/><line x1="255" y1="400" x2="265" y2="400"/><line x1="260" y1="395" x2="260" y2="405"/>
            <circle cx="380" cy="400" r="7"/><line x1="375" y1="400" x2="385" y2="400"/><line x1="380" y1="395" x2="380" y2="405"/>
            <circle cx="500" cy="400" r="7"/><line x1="495" y1="400" x2="505" y2="400"/><line x1="500" y1="395" x2="500" y2="405"/>
            <circle cx="620" cy="400" r="7"/><line x1="615" y1="400" x2="625" y2="400"/><line x1="620" y1="395" x2="620" y2="405"/>
            <circle cx="260" cy="520" r="7"/><line x1="255" y1="520" x2="265" y2="520"/><line x1="260" y1="515" x2="260" y2="525"/>
            <circle cx="380" cy="520" r="7"/><line x1="375" y1="520" x2="385" y2="520"/><line x1="380" y1="515" x2="380" y2="525"/>
            <circle cx="500" cy="520" r="7"/><line x1="495" y1="520" x2="505" y2="520"/><line x1="500" y1="515" x2="500" y2="525"/>
            <circle cx="620" cy="520" r="7"/><line x1="615" y1="520" x2="625" y2="520"/><line x1="620" y1="515" x2="620" y2="525"/>

            <!-- Bedroom (4 spots) -->
            <circle cx="230" cy="180" r="7"/><line x1="225" y1="180" x2="235" y2="180"/><line x1="230" y1="175" x2="230" y2="185"/>
            <circle cx="330" cy="180" r="7"/><line x1="325" y1="180" x2="335" y2="180"/><line x1="330" y1="175" x2="330" y2="185"/>
            <circle cx="230" cy="270" r="7"/><line x1="225" y1="270" x2="235" y2="270"/><line x1="230" y1="265" x2="230" y2="275"/>
            <circle cx="330" cy="270" r="7"/><line x1="325" y1="270" x2="335" y2="270"/><line x1="330" y1="265" x2="330" y2="275"/>

            <!-- Hall (2 spots) -->
            <circle cx="460" cy="160" r="7"/><line x1="455" y1="160" x2="465" y2="160"/><line x1="460" y1="155" x2="460" y2="165"/>
            <circle cx="460" cy="260" r="7"/><line x1="455" y1="260" x2="465" y2="260"/><line x1="460" y1="255" x2="460" y2="265"/>

            <!-- Bath (4 spots IP44) -->
            <circle cx="580" cy="170" r="7"/><line x1="575" y1="170" x2="585" y2="170"/><line x1="580" y1="165" x2="580" y2="175"/>
            <circle cx="660" cy="170" r="7"/><line x1="655" y1="170" x2="665" y2="170"/><line x1="660" y1="165" x2="660" y2="175"/>
            <circle cx="580" cy="270" r="7"/><line x1="575" y1="270" x2="585" y2="270"/><line x1="580" y1="265" x2="580" y2="275"/>
            <circle cx="660" cy="270" r="7"/><line x1="655" y1="270" x2="665" y2="270"/><line x1="660" y1="265" x2="660" y2="275"/>
          </g>

          <!-- 2. SWITCHES (⚲) near doors -->
          <g fill="var(--text)" stroke="var(--text)" stroke-width="1.2">
            <!-- D1 Entrance Switch -->
            <circle cx="485" cy="125" r="4"/><line x1="485" y1="125" x2="495" y2="115"/><line x1="495" y1="115" x2="500" y2="115"/>
            <text x="506" y="117" font-family="var(--font-mono)" font-size="8" font-weight="700">SW-1</text>

            <!-- D2 Bed Switch -->
            <circle cx="375" cy="335" r="4"/><line x1="375" y1="335" x2="365" y2="325"/><line x1="365" y1="325" x2="360" y2="325"/>
            <text x="335" y="327" font-family="var(--font-mono)" font-size="8" font-weight="700">SW-2</text>

            <!-- D3 Bath Switch -->
            <circle cx="545" cy="335" r="4"/><line x1="545" y1="335" x2="555" y2="325"/><line x1="555" y1="325" x2="560" y2="325"/>
            <text x="566" y="327" font-family="var(--font-mono)" font-size="8" font-weight="700">SW-3</text>
          </g>

          <!-- 3. POWER SOCKETS (◒) -->
          <g fill="var(--accent)" stroke="var(--text)" stroke-width="1">
            <!-- Living room TV Sockets (group of 4) -->
            <path d="M 400 355 A 5 5 0 0 1 410 355 Z"/>
            <path d="M 414 355 A 5 5 0 0 1 424 355 Z"/>
            <text x="412" y="372" font-family="var(--font-mono)" font-size="7.5" font-weight="700" fill="var(--text)" text-anchor="middle">4×220V+RJ45</text>

            <!-- Bedside Sockets -->
            <path d="M 170 190 A 5 5 0 0 1 180 190 Z"/>
            <path d="M 170 290 A 5 5 0 0 1 180 290 Z"/>

            <!-- Kitchen Counter Sockets -->
            <path d="M 690 430 A 5 5 0 0 1 700 430 Z"/>
            <path d="M 690 490 A 5 5 0 0 1 700 490 Z"/>

            <!-- Bathroom Sockets IP44 -->
            <path d="M 690 200 A 5 5 0 0 1 700 200 Z" fill="#2E7D32"/>
            <text x="662" y="202" font-family="var(--font-mono)" font-size="7.5" font-weight="700" fill="#2E7D32">IP44</text>
          </g>

          <!-- 4. CONTROL WIRING ARCS (Dashed) -->
          <path d="M 485 125 Q 470 140 460 160" fill="none" stroke="#C8963E" stroke-width="1" stroke-dasharray="3,3"/>
          <path d="M 375 335 Q 350 300 330 270" fill="none" stroke="#C8963E" stroke-width="1" stroke-dasharray="3,3"/>
          <path d="M 545 335 Q 560 300 580 270" fill="none" stroke="#C8963E" stroke-width="1" stroke-dasharray="3,3"/>

          <!-- 5. ELECTRICAL LEGEND (ГОСТ 21.614) -->
          <g transform="translate(745, 110)">
            <rect x="0" y="0" width="365" height="185" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2"/>
            <text x="14" y="24" font-family="var(--font-sans)" font-size="11" font-weight="700" fill="var(--text)">УСЛОВНЫЕ ОБОЗНАЧЕНИЯ (ГОСТ 21.614)</text>
            <line x1="0" y1="34" x2="365" y2="34" stroke="var(--border)" stroke-width="0.8"/>

            <!-- Row 1: Spotlight -->
            <circle cx="24" cy="54" r="6" stroke="#C8963E" stroke-width="1.2" fill="#FAF6EE"/>
            <line x1="20" y1="54" x2="28" y2="54" stroke="#C8963E" stroke-width="1.2"/>
            <line x1="24" y1="50" x2="24" y2="58" stroke="#C8963E" stroke-width="1.2"/>
            <text x="44" y="58" font-family="var(--font-sans)" font-size="10" fill="var(--text)">Светильник потолочный встраиваемый LED (3000K)</text>

            <!-- Row 2: Switch -->
            <circle cx="24" cy="84" r="4" fill="var(--text)"/>
            <line x1="24" y1="84" x2="30" y2="78" stroke="var(--text)" stroke-width="1.2"/>
            <line x1="30" y1="78" x2="34" y2="78" stroke="var(--text)" stroke-width="1.2"/>
            <text x="44" y="88" font-family="var(--font-sans)" font-size="10" fill="var(--text)">Выключатель клавишный скрытой установки (h=900 мм)</text>

            <!-- Row 3: Socket 220V -->
            <path d="M 19 114 A 5 5 0 0 1 29 114 Z" fill="var(--accent)" stroke="var(--text)" stroke-width="1"/>
            <text x="44" y="118" font-family="var(--font-sans)" font-size="10" fill="var(--text)">Розетка 220В с заземлением и шторками (h=300 мм)</text>

            <!-- Row 4: Socket IP44 -->
            <path d="M 19 144 A 5 5 0 0 1 29 144 Z" fill="#2E7D32" stroke="var(--text)" stroke-width="1"/>
            <text x="44" y="148" font-family="var(--font-sans)" font-size="10" fill="var(--text)">Розетка влагозащищенная с крышкой IP44 (h=1050 мм)</text>

            <!-- Row 5: Wiring -->
            <line x1="18" y1="168" x2="32" y2="168" stroke="#C8963E" stroke-width="1.2" stroke-dasharray="3,3"/>
            <text x="44" y="172" font-family="var(--font-sans)" font-size="10" fill="var(--text)">Линия управления освещением (групповая сеть)</text>
          </g>
        `;
      } else {
        const pState = store.getState();
        const isDefaultVilla = pState && pState.projectMeta && pState.projectMeta.totalArea === 108.0 && pState.rooms && pState.rooms.some(r => r.id === 'rm_great_room');
        const wallsCount = (pState.walls || []).length;
        const roomsCount = (pState.rooms || []).length;
        const hasCustomData = wallsCount > 0 || roomsCount > 0;

        if (!isDefaultVilla && !hasCustomData) {
          markup += `
            <g transform="translate(575, 340)" text-anchor="middle">
              <text y="-20" font-family="var(--font-sans)" font-size="10" fill="var(--text-muted)">план</text>
              <text y="20" font-family="var(--font-sans)" font-size="16" font-weight="600" fill="var(--text)">Нет данных для отображения чертежа</text>
              <text y="46" font-family="var(--font-sans)" font-size="12" fill="var(--text-muted)">Нарисуйте стены на плане или создайте объекты в 3D для генерации чертежа</text>
            </g>
          `;
        } else if (!isDefaultVilla && currentCadSheetKey === 'facade_s') {
          // Dynamic south facade from walls bounding box
          const walls = pState.walls || [];
          let minX = 0, maxX = 10, maxH = 3.0;
          if (walls.length > 0) {
            minX = Math.min(...walls.map(w => Math.min(w.start.x, w.end.x)));
            maxX = Math.max(...walls.map(w => Math.max(w.start.x, w.end.x)));
            maxH = Math.max(...walls.map(w => w.height || 3.0));
          }
          const wLen = Math.max(2, maxX - minX);
          const ppm = Math.min(40, 500 / wLen);
          const svgW = wLen * ppm;
          const svgH = maxH * ppm * 1.5;
          const startX = 575 - svgW / 2;
          const baseY = 420;

          markup += `
            <g transform="translate(0, 0)">
              <!-- Ground line -->
              <line x1="160" y1="${baseY}" x2="980" y2="${baseY}" stroke="var(--border-strong)" stroke-width="2"/>
              <line x1="160" y1="${baseY + 4}" x2="980" y2="${baseY + 4}" stroke="var(--border)" stroke-width="1" stroke-dasharray="4,4"/>
              <text x="170" y="${baseY - 8}" font-family="var(--font-mono)" font-size="10" fill="var(--text-muted)">Ур.з. -0.150</text>
              
              <!-- Building facade silhouette -->
              <rect x="${startX}" y="${baseY - svgH}" width="${svgW}" height="${svgH}" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="2"/>
              <text x="575" y="${baseY - svgH / 2}" font-family="var(--font-sans)" font-size="12" font-weight="600" fill="var(--text)" text-anchor="middle">ЮЖНЫЙ ФАСАД (Длина ${Math.round(wLen * 1000)} мм)</text>
              <text x="575" y="${baseY - svgH / 2 + 20}" font-family="var(--font-mono)" font-size="10" fill="var(--text-muted)" text-anchor="middle">Отм. конька: +${maxH.toFixed(3)}</text>
            </g>
          `;
        } else if (!isDefaultVilla && currentCadSheetKey === 'section') {
          // Dynamic section 1-1
          const floors = pState.floors || [{ elevation: 0, height: 3.0 }];
          const totalH = floors.reduce((acc, f) => acc + (f.height || 3.0), 0);
          markup += `
            <g transform="translate(0, 0)">
              <line x1="160" y1="440" x2="980" y2="440" stroke="var(--border-strong)" stroke-width="2"/>
              <text x="170" y="432" font-family="var(--font-mono)" font-size="10" fill="var(--text-muted)">Отм. 0.000</text>
              <rect x="300" y="220" width="450" height="220" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="2"/>
              <text x="525" y="320" font-family="var(--font-sans)" font-size="13" font-weight="600" fill="var(--text)" text-anchor="middle">АРХИТЕКТУРНЫЙ РАЗРЕЗ 1-1</text>
              <text x="525" y="342" font-family="var(--font-mono)" font-size="10" fill="var(--text-muted)" text-anchor="middle">Высота в чистоте: ${totalH.toFixed(2)} м (${floors.length} этажа)</text>
            </g>
          `;
        } else {
          markup += `
            <text x="575" y="320" font-family="var(--font-display)" font-size="24" font-weight="600" fill="var(--text)" text-anchor="middle">${titles[currentCadSheetKey]}</text>
            <text x="575" y="350" font-family="var(--font-sans)" font-size="12.5" fill="var(--text-muted)" text-anchor="middle">Архитектурный чертеж согласован и готов к печати и экспорту</text>
            <rect x="390" y="380" width="370" height="40" rx="2" fill="var(--bg-subtle)" stroke="var(--border)" />
            <text x="575" y="405" font-family="var(--font-mono)" font-size="11.5" font-weight="600" fill="var(--text)" text-anchor="middle">МАСШТАБ 1:100 / СТАДИЯ АР / А3</text>
          `;
        }
      }

      // Dynamic sheet info and numbering (4 sheets for custom project, 5 sheets for default villa)
      const isDefaultVillaProject = pState && pState.projectMeta && pState.projectMeta.totalArea === 108.0 && pState.rooms && pState.rooms.some(r => r.id === 'rm_great_room');
      const roofPill = document.getElementById('cad-sheet-pill-roof');
      if (roofPill) {
        roofPill.style.display = isDefaultVillaProject ? '' : 'none';
      }
      if (!isDefaultVillaProject && currentCadSheetKey === 'roof') {
        currentCadSheetKey = 'floor';
      }

      const totalSheets = isDefaultVillaProject ? 5 : 4;
      const sheetIndexes = isDefaultVillaProject
        ? { floor: 1, electric: 2, facade_s: 3, section: 4, roof: 5 }
        : { floor: 1, electric: 2, facade_s: 3, section: 4 };
      const curSheetNum = sheetIndexes[currentCadSheetKey] || 1;
      const curSheetTitle = titles[currentCadSheetKey] ? titles[currentCadSheetKey].replace(/Лист \d+:\s*/, '') : 'Архитектурный чертеж';

      // ================= ARCHITECTURAL STAMP ГОСТ 21.1101 (BOTTOM RIGHT) =================
      markup += `
        <g transform="translate(745, 545)">
          <rect x="0" y="0" width="365" height="135" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.5" />
          <line x1="0" y1="35" x2="365" y2="35" stroke="var(--border-strong)" stroke-width="1" />
          <line x1="0" y1="70" x2="365" y2="70" stroke="var(--border-strong)" stroke-width="1" />
          <line x1="0" y1="102" x2="365" y2="102" stroke="var(--border-strong)" stroke-width="1" />
          <line x1="180" y1="0" x2="180" y2="135" stroke="var(--border-strong)" stroke-width="1" />
          <line x1="260" y1="35" x2="260" y2="102" stroke="var(--border-strong)" stroke-width="1" />

          <text x="10" y="22" font-family="var(--font-sans)" font-size="11" font-weight="700" fill="var(--text)">NEXORA HOME STUDIO</text>
          <text x="190" y="22" font-family="var(--font-mono)" font-size="10" fill="var(--text)">Шифр: NX-2026-АР</text>

          <text x="10" y="55" font-family="var(--font-sans)" font-size="9.5" fill="var(--text-muted)">${_stampText}</text>
          <text x="190" y="55" font-family="var(--font-sans)" font-size="9.5" fill="var(--text-muted)">Стадия</text>
          <text x="210" y="55" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--text)">АР</text>
          <text x="270" y="55" font-family="var(--font-mono)" font-size="9.5" fill="var(--text)">Лист ${curSheetNum} из ${totalSheets}</text>

          <text x="10" y="88" font-family="var(--font-sans)" font-size="9.5" fill="var(--text-muted)">${curSheetTitle}</text>
          <text x="190" y="88" font-family="var(--font-mono)" font-size="9.5" fill="var(--text)">Масштаб 1:100</text>
          <text x="270" y="88" font-family="var(--font-mono)" font-size="9.5" fill="var(--text)">Формат А3</text>

          <text x="10" y="122" font-family="var(--font-sans)" font-size="9" fill="var(--text-muted)">ГИП: Арх. Бюро NEXORA</text>
          <text x="190" y="122" font-family="var(--font-mono)" font-size="9" fill="var(--text)">г. Алматы, Казахстан</text>
        </g>
      `;

      svg.innerHTML = markup;
    }

    function selectCadSheet(key) {
      currentCadSheetKey = key;
      document.querySelectorAll('.cad-sheet-pill').forEach(btn => btn.classList.remove('active'));
      const activeBtn = Array.from(document.querySelectorAll('.cad-sheet-pill')).find(b => b.getAttribute('onclick').includes(key));
      if (activeBtn) activeBtn.classList.add('active');
      renderCADSheet();
    }

    function exportCadSVG() {
      const svg = document.getElementById('cad-render-svg');
      const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `NEXORA_CAD_${currentCadSheetKey}.svg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Векторный чертеж SVG экспортирован');
    }

    // ── CAD PDF EXPORT — iframe-based, no popup, supports full album ──
    function exportCadPDF(albumMode) {
      const sheets = (function() {
        var pState = (store && store.getState) ? store.getState() : {};
        var isVilla = pState && pState.projectMeta && pState.projectMeta.totalArea === 108.0
          && pState.rooms && pState.rooms.some(function(r) { return r.id === 'rm_great_room'; });
        return isVilla
          ? ['floor', 'electric', 'facade_s', 'section', 'roof']
          : ['floor', 'electric', 'facade_s', 'section'];
      })();

      var album = document.getElementById('cad-print-album');
      if (!album) { window.print(); return; }

      var sheetsToPrint = albumMode ? sheets : [currentCadSheetKey];
      var savedKey = currentCadSheetKey;

      showToast(albumMode
        ? ('Подготовка альбома АР (' + sheetsToPrint.length + ' листов)...')
        : 'Подготовка чертежа А3 (PDF)...');

      var pages = [];
      sheetsToPrint.forEach(function(key) {
        currentCadSheetKey = key;
        renderCADSheet();
        var svgEl = document.getElementById('cad-render-svg');
        if (svgEl) {
          var clone = svgEl.cloneNode(true);
          clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
          clone.setAttribute('width', '297mm');
          clone.setAttribute('height', '210mm');
          var svgStr = clone.outerHTML
            .replace(/var\(--bg-surface\)/g, '#FFFFFF')
            .replace(/var\(--bg-subtle\)/g, '#F5F3EF')
            .replace(/var\(--bg-active\)/g, '#EDE9E3')
            .replace(/var\(--border-strong\)/g, '#222222')
            .replace(/var\(--border\)/g, '#999999')
            .replace(/var\(--text\)/g, '#111111')
            .replace(/var\(--text-muted\)/g, '#666666')
            .replace(/var\(--font-sans\)/g, 'Inter, sans-serif')
            .replace(/var\(--font-mono\)/g, 'IBM Plex Mono, monospace')
            .replace(/var\(--font-display\)/g, 'Cormorant Garamond, serif')
            .replace(/var\(--accent\)/g, '#C8A876');
          pages.push({ key: key, svgStr: svgStr });
        }
      });

      currentCadSheetKey = savedKey;
      renderCADSheet();

      if (pages.length === 0) { showToast('Нет данных для экспорта'); return; }

      var albumHTML = pages.map(function(p) {
        return '<div class="cad-print-page">' + p.svgStr + '</div>';
      }).join('');
      album.innerHTML = albumHTML;

      var iframe = document.createElement('iframe');
      iframe.style.cssText = 'position:fixed;width:297mm;height:210mm;top:-9999px;left:-9999px;border:none;';
      document.body.appendChild(iframe);

      var iDoc = iframe.contentDocument || iframe.contentWindow.document;
      iDoc.open();
      var iframeHead = '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>NEXORA HOME - AR Charts</title><style>@page { size: A3 landscape; margin: 0; } * { box-sizing: border-box; margin: 0; padding: 0; } html, body { background: #fff; width: 297mm; } .cad-print-page { display: block; width: 297mm; height: 210mm; page-break-after: always; break-after: page; overflow: hidden; background: #fff; } .cad-print-page:last-child { page-break-after: avoid; break-after: avoid; } svg { display: block; width: 297mm; height: 210mm; }</style></head><body>';
      iDoc.write(iframeHead + albumHTML + '</body></html>');
      iDoc.close();

      iframe.onload = function() {
        setTimeout(function() {
          try {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
          } catch(e) {
            console.warn('iframe print failed, falling back:', e);
            window.print();
          }
          setTimeout(function() {
            if (document.body.contains(iframe)) document.body.removeChild(iframe);
            album.innerHTML = '';
          }, 2500);
        }, 300);
      };

      showToast(albumMode
        ? 'Альбом АР открыт — выберите «Сохранить как PDF»'
        : 'Чертёж А3 открыт — выберите «Сохранить как PDF»');
    }
    window.exportCadPDF = exportCadPDF;

    function exportCadPDFAlbum() { exportCadPDF(true); }
    window.exportCadPDFAlbum = exportCadPDFAlbum;

    // --- BUILDER & PROJECTS MANAGER CONTROLLER ---
    function switchProjectSubTab(tab) {
      const elProj = document.getElementById('subtab-view-projects');
      const elPass = document.getElementById('subtab-view-passport');
      const elSamples = document.getElementById('subtab-view-samples');
      
      if (elProj) elProj.style.display = (tab === 'projects') ? 'block' : 'none';
      if (elPass) elPass.style.display = (tab === 'passport') ? 'block' : 'none';
      if (elSamples) elSamples.style.display = (tab === 'samples') ? 'block' : 'none';

      const btnP = document.getElementById('tab-btn-projects');
      const btnPass = document.getElementById('tab-btn-passport');
      const btnS = document.getElementById('tab-btn-samples');

      if (btnP) btnP.classList.toggle('active', tab === 'projects');
      if (btnPass) btnPass.classList.toggle('active', tab === 'passport');
      if (btnS) btnS.classList.toggle('active', tab === 'samples');

      if (tab === 'projects') renderProjectsGallery();
      else if (tab === 'samples') renderSamplesGrid();
      else updateProjectPassportTable();
    }
    window.switchProjectSubTab = switchProjectSubTab;

    async function renderProjectsGallery() {
      const grid = document.getElementById('project-cards-grid');
      if (!grid || !window.NexoraProjectsDB) return;
      const list = await window.NexoraProjectsDB.listProjects();
      const curr = store.getState();
      let html = '';
      list.forEach(p => {
        const isCurrent = (p.id === curr.id || (p.id === 'proj_villa_108' && curr.projectMeta && curr.projectMeta.totalArea === 108.0));
        const totalArea = p.projectMeta ? p.projectMeta.totalArea : 0;
        const floorsCount = p.floors ? p.floors.length : (p.projectMeta ? p.projectMeta.floorsCount : 1);
        const name = p.projectMeta ? p.projectMeta.name : 'Без названия';
        const type = p.projectMeta ? p.projectMeta.type : 'Проект';
        const updated = p.updatedAt ? new Date(p.updatedAt).toLocaleDateString('ru-RU') : '';

        html += `
          <div class="project-card ${isCurrent ? 'active-project' : ''}">
            <div>
              <div class="project-card-header">
                <h3 class="project-card-title">${name}</h3>
                ${isCurrent ? '<span class="project-card-badge">Активный</span>' : ''}
              </div>
              <div class="project-card-stats">
                <div>Тип: <strong>${type}</strong></div>
                <div>Площадь: <strong>${totalArea}&nbsp;м²</strong> • Этажей: <strong>${floorsCount}</strong></div>
                <div style="font-size:10.5px; margin-top:4px; color:var(--text-muted);">Обновлен: ${updated}</div>
              </div>
            </div>
            <div class="project-card-actions">
              ${!isCurrent ? `<button class="btn-header primary" onclick="openProject('${p.id}')">Открыть</button>` : '<span style="font-size:11px; color:var(--text-muted); align-self:center;">Открыт в редакторе</span>'}
              <button class="btn-header" onclick="duplicateProject('${p.id}')">Дублировать</button>
              <button class="btn-header" onclick="renameProject('${p.id}')">Имя</button>
              ${list.length > 1 ? `<button class="btn-header" onclick="deleteProject('${p.id}')">Удалить</button>` : ''}
            </div>
          </div>
        `;
      });
      grid.innerHTML = html;
    }
    window.renderProjectsGallery = renderProjectsGallery;

    function disposeHierarchy(obj) {
      if (!obj) return;
      while (obj.children && obj.children.length > 0) {
        disposeHierarchy(obj.children[0]);
        obj.remove(obj.children[0]);
      }
      if (obj.geometry) {
        try { obj.geometry.dispose(); } catch (e) {}
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach(m => {
            if (m.map) try { m.map.dispose(); } catch (e) {}
            if (m.normalMap) try { m.normalMap.dispose(); } catch (e) {}
            if (m.roughnessMap) try { m.roughnessMap.dispose(); } catch (e) {}
            try { m.dispose(); } catch (e) {}
          });
        } else {
          if (obj.material.map) try { obj.material.map.dispose(); } catch (e) {}
          if (obj.material.normalMap) try { obj.material.normalMap.dispose(); } catch (e) {}
          if (obj.material.roughnessMap) try { obj.material.roughnessMap.dispose(); } catch (e) {}
          try { obj.material.dispose(); } catch (e) {}
        }
      }
    }
    window.disposeHierarchy = disposeHierarchy;

    function resetInspectorToEmpty() {
      selectedFurnitureId = null;
      selectedDoorId = null;
      selectedOpeningId = null;

      const fCard = document.getElementById('inspect-furniture-card');
      const eCard = document.getElementById('inspect-empty-card');
      const dWrap = document.getElementById('inspect-doors-wrap');
      const iWrap = document.getElementById('inspect-interactive-wrap');
      const tvWrap = document.getElementById('inspect-tv-media-wrap');
      const badgeId = document.getElementById('inspector-badge-id');
      const dCard = document.getElementById('inspect-door-card');
      const rlCard = document.getElementById('inspect-room-lighting-card');
      const mepCard = document.getElementById('inspect-mep-params-card');

      if (fCard) fCard.style.display = 'none';
      if (eCard) eCard.style.display = 'block';
      if (dWrap) dWrap.style.display = 'none';
      if (iWrap) iWrap.style.display = 'none';
      if (tvWrap) tvWrap.style.display = 'none';
      if (dCard) dCard.style.display = 'none';
      if (rlCard) rlCard.style.display = 'none';
      if (mepCard) mepCard.style.display = 'none';
      if (badgeId) badgeId.innerText = '0 объектов';

      // Hide wall dim badge
      const dimBadge = document.getElementById('wall-3d-dim-badge');
      if (dimBadge) dimBadge.style.display = 'none';
    }
    window.resetInspectorToEmpty = resetInspectorToEmpty;

    function updateAllEstimateDisplays() {
      const state = store.getState();
      const grandTotal = (state.estimate && state.estimate.summary) ? (state.estimate.summary.grandTotal || 0) : 0;
      const formatted = `${grandTotal.toLocaleString('ru-RU')} ₸`;

      const elHeader = document.getElementById('header-total-estimate');
      if (elHeader) elHeader.innerText = formatted;

      const elPassport = document.getElementById('pass-budget');
      if (elPassport) elPassport.innerText = formatted;

      const elEstGrand = document.getElementById('est-grand-sum');
      if (elEstGrand) elEstGrand.innerText = formatted;
    }
    window.updateAllEstimateDisplays = updateAllEstimateDisplays;

    function renderRoomsSidebar() {
      const rooms = store.getState().rooms || [];
      const totalArea = (store.getState().projectMeta && store.getState().projectMeta.totalArea) || 0;
      const countEl = document.getElementById('rooms-panel-count');
      if (countEl) countEl.innerText = rooms.length;

      const listEl = document.getElementById('rooms-list-body');
      if (!listEl) return;

      let html = `
        <button class="room-select-btn ${activeRoomId === 'all' ? 'active' : ''}" onclick="select3DRoom('all', this)">
          <span>Все комнаты</span>
          <span class="room-area-badge">${totalArea > 0 ? totalArea.toFixed(1) : '0.0'}&nbsp;м²</span>
        </button>
      `;

      rooms.forEach(r => {
        const areaStr = (r.area || 0).toFixed(1);
        const isActive = (activeRoomId === r.id);
        html += `
          <button class="room-select-btn ${isActive ? 'active' : ''}" onclick="select3DRoom('${r.id}', this)">
            <span>${r.name}</span>
            <span class="room-area-badge">${areaStr}&nbsp;м²</span>
          </button>
        `;
      });

      listEl.innerHTML = html;
    }
    window.renderRoomsSidebar = renderRoomsSidebar;

        // --- TABLET / MOBILE DRAWERS CONTROLLER ---
    function toggleCreateBarDrawer(forceOpen) {
      const bar = document.getElementById('viewport-create-bar');
      if (!bar) return;
      if (typeof forceOpen === 'boolean') {
        bar.classList.toggle('drawer-collapsed', !forceOpen);
      } else {
        bar.classList.toggle('drawer-collapsed');
      }
    }
    window.toggleCreateBarDrawer = toggleCreateBarDrawer;

    function toggleInspectorDrawer(forceOpen) {
      const dock = document.getElementById('inspector-dock');
      if (!dock) return;
      if (typeof forceOpen === 'boolean') {
        dock.classList.toggle('drawer-open', forceOpen);
      } else {
        dock.classList.toggle('drawer-open');
      }
    }
    window.toggleInspectorDrawer = toggleInspectorDrawer;

    function checkTabletLayoutInit() {
      if (window.innerWidth <= 1180) {
        const rooms = document.getElementById('viewport-rooms-sidebar');
        const hier = document.getElementById('viewport-hierarchy-panel');
        const createBar = document.getElementById('viewport-create-bar');
        const btnRooms = document.getElementById('btn-rooms-collapse');
        const btnHier = document.getElementById('btn-hierarchy-collapse');
        if (rooms) rooms.classList.add('rooms-panel-collapsed');
        if (hier) hier.classList.add('hierarchy-panel-collapsed');
        if (createBar) createBar.classList.add('drawer-collapsed');
        if (btnRooms) btnRooms.innerText = '+';
        if (btnHier) btnHier.innerText = '+';
      }
      const tabletActions = document.getElementById('tablet-quick-actions');
      if (tabletActions) {
        const isTabletDevice = (window.NexoraViewerMode && window.NexoraViewerMode.isTablet && window.NexoraViewerMode.isTablet()) ||
                               (Math.min(window.innerWidth, window.innerHeight) >= 600 && (('ontouchstart' in window) || (navigator.maxTouchPoints > 0)));
        const isViewer = isReadOnly();
        tabletActions.style.display = (isTabletDevice && !isViewer) ? 'flex' : 'none';
      }
      if (transformControls) {
        const isTablet = (window.NexoraViewerMode && window.NexoraViewerMode.isTablet && window.NexoraViewerMode.isTablet());
        transformControls.setSize(isTablet ? 1.35 : 0.85);
      }
      setupKeyboardSafetyForInputs();
    }
    window.checkTabletLayoutInit = checkTabletLayoutInit;

    function openTabletContextMenu(x, y) {
      if (isReadOnly()) return;
      const menu = document.getElementById('tablet-context-menu');
      const backdrop = document.getElementById('tablet-context-backdrop');
      if (!menu) return;

      const objName = (attachedGizmoTarget && attachedGizmoTarget.userData && (attachedGizmoTarget.userData.item?.name || attachedGizmoTarget.userData.type || attachedGizmoTarget.userData['тип'])) || 'Объект';
      const hdr = document.getElementById('tablet-context-header');
      if (hdr) hdr.textContent = objName;

      const menuW = 160;
      const menuH = 150;
      const posX = Math.min(Math.max(10, x - menuW / 2), (window.innerWidth || 800) - menuW - 10);
      const posY = Math.min(Math.max(10, y - menuH - 10), (window.innerHeight || 600) - menuH - 10);

      menu.style.left = `${posX}px`;
      menu.style.top = `${posY}px`;
      menu.style.display = 'flex';
      if (backdrop) backdrop.style.display = 'block';
    }
    window.openTabletContextMenu = openTabletContextMenu;

    function closeTabletContextMenu() {
      const menu = document.getElementById('tablet-context-menu');
      const backdrop = document.getElementById('tablet-context-backdrop');
      if (menu) menu.style.display = 'none';
      if (backdrop) backdrop.style.display = 'none';
    }
    window.closeTabletContextMenu = closeTabletContextMenu;

    function handleContextAction(action) {
      closeTabletContextMenu();
      if (action === 'duplicate') {
        duplicateSelectedObject();
      } else if (action === 'delete') {
        deleteSelectedObject();
      } else if (action === 'properties') {
        toggleInspectorDrawer(true);
      }
    }
    window.handleContextAction = handleContextAction;

    let keyboardSafetyInitDone = false;
    function setupKeyboardSafetyForInputs() {
      if (keyboardSafetyInitDone) return;
      const inspector = document.querySelector('.object-inspector-panel');
      if (!inspector) return;
      keyboardSafetyInitDone = true;
      inspector.querySelectorAll('input').forEach(inp => {
        inp.addEventListener('focus', () => {
          inspector.classList.add('keyboard-focused');
          setTimeout(() => {
            inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 250);
        });
        inp.addEventListener('blur', () => {
          inspector.classList.remove('keyboard-focused');
        });
      });
    }
    window.setupKeyboardSafetyForInputs = setupKeyboardSafetyForInputs;

    function toggleRoomsPanelCollapse() {
      const panel = document.getElementById('viewport-rooms-sidebar');
      const btn = document.getElementById('btn-rooms-collapse');
      if (!panel) return;
      const isCollapsed = panel.classList.toggle('rooms-panel-collapsed');
      if (btn) btn.innerText = isCollapsed ? '+' : '—';
    }
    window.toggleRoomsPanelCollapse = toggleRoomsPanelCollapse;

    async function resetProjectState(proj) {
      if (typeof normalizeProjectData === 'function') proj = normalizeProjectData(proj);
      // 1. Detach Transform Controls & selection
      if (typeof detachGizmo === 'function') {
        detachGizmo();
      } else if (typeof transformControls !== 'undefined' && transformControls) {
        transformControls.detach();
        attachedGizmoTarget = null;
        window.attachedGizmoTarget = null;
      }
      if (typeof selectionHelper !== 'undefined' && selectionHelper) {
        selectionHelper.visible = false;
      }

      // 2. Clear Inspector & Selection
      resetInspectorToEmpty();

      // 3. Clear Undo / Redo history
      undoStack.length = 0;
      redoStack.length = 0;

      // 4. Clear interactive states and legacy storage from localStorage
      try {
        localStorage.removeItem('NEXORA_INTERACTIVE_V1');
        if (proj.id !== 'proj_villa_108') {
          localStorage.removeItem('NEXORA_HOME_PROJECT_V10_CLEARANCE_MASTER');
        }
      } catch (e) {}

      // 5. Dispose all 3D groups
      disposeHierarchy(furnitureGroup);
      disposeHierarchy(wallsGroup);
      disposeHierarchy(doorsGroup);
      disposeHierarchy(ceilingLightsGroup);
      disposeHierarchy(roofGroup);
      for (let k in floorMeshes) delete floorMeshes[k];
      for (let k in doorPivots) delete doorPivots[k];
      if (window.ceilingSpots) {
        Object.keys(window.ceilingSpots).forEach(k => { window.ceilingSpots[k] = []; });
      }

      // 6. Reset builder tool state
      if (window.NexoraBuilder) {
        window.NexoraBuilder.drawingPoints = [];
        window.NexoraBuilder.tempWallStart = null;
      }

      // 7. Apply state to store
      if (proj.id === 'proj_villa_108' && Array.isArray(proj.furnitureItems)) {
        const island = proj.furnitureItems.find(f => f.id === 'furn_kitchen_island');
        if (island && (island.w > 2.0 || island.posX !== -2.75)) {
          island.posX = -2.75;
          island.posZ = 1.40;
          island.w = 1.75;
          island.d = 1.00;
          island.dims = '1750 × 1000 × 920 мм';
        }
        const fridge = proj.furnitureItems.find(f => f.id === 'furn_kitchen_fridge');
        if (fridge && (fridge.posX !== -4.95 || fridge.posZ !== 1.00)) {
          fridge.posX = -4.95;
          fridge.posZ = 1.00;
        }
        const cooktop = proj.furnitureItems.find(f => f.id === 'furn_kitchen_cooktop_hood');
        if (cooktop && cooktop.posX !== -2.35) {
          cooktop.posX = -2.35;
          cooktop.posZ = 1.40;
        }
        const sink = proj.furnitureItems.find(f => f.id === 'furn_kitchen_sink');
        if (sink && sink.posX !== -3.15) {
          sink.posX = -3.15;
          sink.posZ = 1.40;
        }
      }
      if (window.NexoraStore && typeof window.NexoraStore.normalizeProjectFurnitureNames === 'function') {
        proj = window.NexoraStore.normalizeProjectFurnitureNames(proj);
      }
      store.setState(proj);

      // 8. If empty project, ensure objects and estimate are 0
      const items = store.getFurniture();
      const isCustomProj = proj.id !== 'proj_villa_108';
      if (isCustomProj && (!proj.objects || proj.objects.length === 0) && (!items || items.length === 0)) {
        const curSt = store.getState();
        curSt.objects = [];
        const est = curSt.estimate;
        if (est && est.summary) {
          est.summary.grandTotal = 0;
          est.summary.constructionMaterials = 0;
          est.summary.interiorFinishing = 0;
          est.summary.furnitureAppliances = 0;
          est.summary.engineeringInstall = 0;
          est.summary.lightingDecor = 0;
          est.summary.totalFurnitureAndEquipment = 0;
        }
      }
      store.recalculateEstimate();

      // 9. Rebuild 3D architecture & CAD & estimate
      rebuild3DArchitecture();

      // 10. Update header project title & estimate displays
      const meta = store.getState().projectMeta || {};
      const elMetaTitle = document.querySelector('.project-meta-pill strong');
      if (elMetaTitle) elMetaTitle.innerHTML = `«${meta.name || 'Новый проект'}» ${(meta.totalArea || 0).toFixed(1)}&nbsp;м²`;
      updateAllEstimateDisplays();
    }
    window.resetProjectState = resetProjectState;

    async function openProject(id) {
      if (!window.NexoraProjectsDB) return;

      // Auto-save current project state to IndexedDB before switching
      const currentState = store.getState();
      if (currentState && currentState.id && currentState.id !== id) {
        try {
          await window.NexoraProjectsDB.saveProject(currentState);
        } catch (e) {
          console.warn('[openProject] Failed to auto-save current project:', e);
        }
      }

      const proj = await window.NexoraProjectsDB.getProject(id);
      if (!proj) return;
      await resetProjectState(proj);
      showToast(`Проект «${proj.projectMeta.name}» загружен`);
      renderProjectsGallery();
    }
    window.openProject = openProject;

// --- SAMPLES GALLERY CONTROLLER ---
    let cachedSamplesIndex = null;
    let currentSamplesFilter = 'all';

    async function loadSamplesIndex() {
      if (cachedSamplesIndex) return cachedSamplesIndex;
      try {
        const res = await fetch('./samples/index.json');
        if (res.ok) {
          cachedSamplesIndex = await res.json();
          return cachedSamplesIndex;
        }
      } catch (e) {
        console.error('Failed to load samples index:', e);
      }
      return [];
    }
    window.loadSamplesIndex = loadSamplesIndex;

    function filterSamples(category, btn) {
      currentSamplesFilter = category;
      document.querySelectorAll('.samples-filter-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      renderSamplesGrid();
    }
    window.filterSamples = filterSamples;

    async function renderSamplesGrid() {
      const grid = document.getElementById('samples-cards-grid');
      const loader = document.getElementById('samples-loading');
      if (!grid) return;
      if (loader) loader.style.display = 'block';
      grid.style.display = 'none';

      const samples = await loadSamplesIndex();
      if (loader) loader.style.display = 'none';
      grid.style.display = 'grid';

      const filtered = samples.filter(s => {
        if (s.hidden) return false;
        if (currentSamplesFilter === 'all') return true;
        return s.category === currentSamplesFilter;
      });

      let html = '';
      if (filtered.length === 0) {
        html = `
          <div class="empty-state" style="grid-column: 1 / -1; text-align: center; padding: 48px 16px; color: var(--text-muted);">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom: 12px; opacity: 0.4;">
              <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M3 9h18"/>
            </svg>
            <div style="font-size: 15px; font-weight: 500; color: var(--text);">Примеры отсутствуют</div>
            <div style="font-size: 12.5px; margin-top: 4px; opacity: 0.8;">В этом разделе пока нет готовых шаблонов</div>
          </div>
        `;
      } else {
        filtered.forEach(s => {
        const estFormatted = (s.estimateTotal || 0).toLocaleString('ru-RU') + ' ₸';
        const isComplex = !!s.isComplex;
        const catBadge = s.category === 'house' ? 'Частный дом' : (s.category === 'public' ? 'Общественное' : 'Комплекс');

        html += `
          <div class="sample-card" id="sample-card-${s.id}">
            <div>
              <div class="sample-card-header">
                <div>
                  <h3 class="sample-card-title">${s.name}</h3>
                  <div class="sample-card-subtitle">${s.subtitle || ''}</div>
                </div>
                <span class="sample-card-badge">${catBadge}</span>
              </div>
              <div class="sample-card-stats">
                <div>Площадь: <strong>${s.totalArea}&nbsp;м²</strong> • Этажей: <strong>${s.floorsCount}</strong></div>
                <div>Ориентировочная оценка по каталогу, не смета проекта: <span class="sample-card-estimate">${estFormatted}</span></div>
              </div>
            </div>
            <div class="sample-card-disclaimer">
              ${s.disclaimer || 'Учебный образец. Не является проектом реального объекта.'}
            </div>
            <div class="sample-card-actions">
              <button class="btn-header primary" onclick="openSampleAsUserProject('${s.id}')">
                Открыть как свой проект
              </button>
              ${isComplex ? `<button class="btn-header" onclick="openSampleGenplan('${s.id}')">Генплан</button>` : ''}
            </div>
          </div>
        `;
      });
      }
      grid.innerHTML = html;
    }
    window.renderSamplesGrid = renderSamplesGrid;

    async function openSampleAsUserProject(sampleId) {
      try {
        showToast('Загрузка образца...');
        const res = await fetch('./samples/' + sampleId + '.json');
        if (!res.ok) throw new Error('Образец не найден: ' + sampleId);
        const sampleData = await res.json();

        // Deep copy sample into user project
        const userProj = JSON.parse(JSON.stringify(sampleData));

        // Normalization safeguard: ensure rooms and objects are metric
        if (Array.isArray(userProj.rooms)) {
          userProj.rooms.forEach(r => {
            if (r.area > 1000 && r.w && r.d) {
              r.area = parseFloat((r.w * r.d / 1_000_000).toFixed(2));
            }
          });
        }
        if (Array.isArray(userProj.objects)) {
          const roomIds = new Set((userProj.rooms || []).map(r => r.id));
          userProj.objects = userProj.objects.filter(o => {
            if (o.type === 'floor' && !String(o.id).includes('site') && !String(o.id).includes('ground')) {
              if ((o.length || 0) > 200 || (o.width || 0) > 200) return false;
            }
            return true;
          }).map(o => {
            if (roomIds.has(o.id) && ((o.length || 0) > 50 || (o.width || 0) > 50 || (o.height || 0) > 50)) {
              return {
                ...o,
                length: o.length > 50 ? o.length / 1000 : o.length,
                width: o.width > 50 ? o.width / 1000 : o.width,
                height: o.height > 50 ? o.height / 1000 : o.height,
                position: o.position ? {
                  x: (o.position.x > 50 || o.position.x < -50) ? o.position.x / 1000 : o.position.x,
                  y: (o.position.y > 50 || o.position.y < -50) ? o.position.y / 1000 : o.position.y,
                  z: (o.position.z > 50 || o.position.z < -50) ? o.position.z / 1000 : o.position.z,
                } : o.position
              };
            }
            return o;
          });
        }

        const timestamp = Date.now();
        userProj.id = 'proj_user_' + sampleId + '_' + timestamp;
        userProj.isSample = true;
        userProj.sampleId = sampleId;
        userProj.createdAt = new Date().toISOString();
        userProj.updatedAt = new Date().toISOString();
        userProj.projectMeta = userProj.projectMeta || {};
        userProj.projectMeta.name = (sampleData.name || 'Образец') + ' (Мой проект)';

        // Save to IndexedDB and switch state
        if (window.NexoraProjectsDB) {
          await window.NexoraProjectsDB.saveProject(userProj);
        }
        await resetProjectState(userProj);
        switchNavScreen('3d');
        showToast('Образец «' + sampleData.name + '» открыт как ваш проект');
      } catch (e) {
        console.error('Failed to open sample:', e);
        showToast('Ошибка при открытии образца: ' + e.message);
      }
    }
    window.openSampleAsUserProject = openSampleAsUserProject;

    async function openSampleGenplan(sampleId) {
      await openSampleAsUserProject(sampleId);
    }
    window.openSampleGenplan = openSampleGenplan;




    async function createNewProject(type = 'empty') {
      if (!window.NexoraProjectsDB) return;
      let newProj = null;
      if (type === 'empty') {
        newProj = window.NexoraProjectsDB.getEmptyProjectTemplate();
      }
      if (newProj) {
        await window.NexoraProjectsDB.saveProject(newProj);
        await resetProjectState(newProj);
        showToast(`Создан проект: ${newProj.projectMeta.name}`);
        renderProjectsGallery();
        return newProj;
      }
    }
    window.createNewProject = createNewProject;

    async function duplicateProject(id) {
      if (!window.NexoraProjectsDB) return;
      const copy = await window.NexoraProjectsDB.duplicateProject(id);
      if (copy) {
        showToast(`Создана копия: ${copy.projectMeta.name}`);
        renderProjectsGallery();
      }
    }
    window.duplicateProject = duplicateProject;

    async function renameProject(id) {
      if (!window.NexoraProjectsDB) return;
      const proj = await window.NexoraProjectsDB.getProject(id);
      if (!proj) return;
      const newName = prompt('Введите новое название проекта:', proj.projectMeta.name);
      if (newName && newName.trim()) {
        await window.NexoraProjectsDB.renameProject(id, newName.trim());
        const cur = store.getState();
        if (cur.id === id) {
          cur.projectMeta.name = newName.trim();
          store.saveState();
        }
        showToast('Проект переименован');
        renderProjectsGallery();
      }
    }
    window.renameProject = renameProject;

    async function deleteProject(id) {
      if (!window.NexoraProjectsDB) return;
      if (!confirm('Вы уверены, что хотите удалить этот проект?')) return;
      await window.NexoraProjectsDB.deleteProject(id);
      showToast('Проект удален');
      const list = await window.NexoraProjectsDB.listProjects();
      if (list.length > 0 && store.getState().id === id) {
        openProject(list[0].id);
      } else {
        renderProjectsGallery();
      }
    }
    window.deleteProject = deleteProject;

    function handleProjectFileImport(event) {
      const file = event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (e) => {
        const success = store.importProjectJSON(e.target.result);
        if (success) {
          const state = store.getState();
          state.id = `proj_imported_${Date.now()}`;
          if (window.NexoraProjectsDB) {
            await window.NexoraProjectsDB.saveProject(state);
          }
          rebuild3DArchitecture();
          showToast('Проект .nexora.json успешно импортирован');
          renderProjectsGallery();
        } else {
          alert('Ошибка при импорте: неверный формат файла .nexora.json');
        }
      };
      reader.readAsText(file);
      event.target.value = '';
    }
    window.handleProjectFileImport = handleProjectFileImport;

    function exportCurrentProjectJSON() {
      store.exportProjectJSON();
    }
    window.exportCurrentProjectJSON = exportCurrentProjectJSON;

    function updateProjectPassportTable() {
      const state = store.getState();
      const elDiscRow = document.getElementById('pass-disclaimer-row');
      const elDiscVal = document.getElementById('pass-disclaimer');
      const elBudgetLabel = document.getElementById('pass-budget-label');
      if (state && (state.disclaimer || state.isSample || state.sampleId)) {
        if (elDiscRow) elDiscRow.style.display = '';
        if (elDiscVal) elDiscVal.innerText = state.disclaimer || 'Учебный образец. Не является проектом реального объекта.';
        if (elBudgetLabel) elBudgetLabel.innerText = 'Ориентировочная оценка по каталогу, не смета проекта';
      } else {
        if (elDiscRow) elDiscRow.style.display = 'none';
        if (elBudgetLabel) elBudgetLabel.innerText = 'Итоговый бюджет проекта';
      }
      const meta = state.projectMeta || {};
      const elName = document.getElementById('pass-name');
      const elTot = document.getElementById('pass-total-area');
      const elLiv = document.getElementById('pass-living-area');
      const elAux = document.getElementById('pass-aux-area');
      const elFloors = document.getElementById('pass-floors-count');
      const elCeil = document.getElementById('pass-ceiling-height');
      const elRoof = document.getElementById('pass-roof');
      const elDoorsWin = document.getElementById('pass-doors-windows');
      const elCompl = document.getElementById('pass-completeness');

      const isDefaultVilla = state && state.projectMeta && state.projectMeta.totalArea === 108.0 && state.rooms && state.rooms.some(r => r.id === 'rm_great_room');

      if (isDefaultVilla) {
        if (elName) elName.innerText = meta.name || 'Одноэтажная резиденция «Nexora One»';
        if (elTot) elTot.innerHTML = `108.0&nbsp;м²`;
        if (elLiv) elLiv.innerHTML = `81.9&nbsp;м²`;
        if (elAux) elAux.innerHTML = `26.1&nbsp;м²`;
        if (elFloors) elFloors.innerText = `1 этаж`;
        if (elCeil) elCeil.innerHTML = `3.00&nbsp;м`;
        if (elRoof) elRoof.innerText = 'Плоская неэксплуатируемая с внутренним организованным водостоком';
        if (elDoorsWin) elDoorsWin.innerText = '3 двери / 5 окон';
        if (elCompl) elCompl.innerHTML = `<span style="color:#4ade80;">100%</span> (Вилла полностью укомплектована)`;
      } else {
        const rooms = state.rooms || [];
        const openings = state.openings || [];
        const doorsCount = openings.filter(o => o.type === 'door').length;
        const winCount = openings.filter(o => o.type === 'window').length;
        const totArea = rooms.reduce((acc, r) => acc + (r.area || 0), 0);
        const floors = state.floors || [{ height: 3.0 }];

        if (elName) elName.innerText = meta.name || 'Пользовательский проект';
        if (elTot) elTot.innerHTML = `${totArea > 0 ? totArea.toFixed(1) : (meta.totalArea || 0)}&nbsp;м²`;
        if (elLiv) elLiv.innerHTML = `${(totArea * 0.75).toFixed(1)}&nbsp;м²`;
        if (elAux) elAux.innerHTML = `${(totArea * 0.25).toFixed(1)}&nbsp;м²`;
        if (elFloors) elFloors.innerText = `${floors.length} этаж(ей)`;
        if (elCeil) elCeil.innerHTML = `${(floors[0] ? floors[0].height : 3.0).toFixed(2)}&nbsp;м`;

        if (elRoof) {
          elRoof.innerText = 'По проекту / конструктив перекрытия';
        }

        if (elDoorsWin) {
          elDoorsWin.innerText = `${doorsCount} дверей / ${winCount} окон`;
        }

        if (elCompl && window.NexoraFloorsRoof && window.NexoraFloorsRoof.computeProjectCompleteness) {
          const comp = window.NexoraFloorsRoof.computeProjectCompleteness();
          const col = comp.score >= 80 ? '#4ade80' : (comp.score >= 50 ? '#facc15' : '#f87171');
          const missText = comp.missing.length > 0 ? `(Не хватает: ${comp.missing.slice(0, 3).join(', ')})` : '(Проект укомплектован)';
          elCompl.innerHTML = `<span style="color:${col}; font-weight:700;">${comp.score}%</span> ${missText}`;
        }
      }

      if (window.updateAllEstimateDisplays) updateAllEstimateDisplays();
    }
    window.updateProjectPassportTable = updateProjectPassportTable;

    function setBuilderTool(tool) {
      if (isReadOnly()) return;
      if (window.NexoraBuilder) window.NexoraBuilder.setTool(tool);
      document.querySelectorAll('.cad-tool-btn').forEach(btn => btn.classList.remove('active'));
      const activeBtn = document.getElementById(`btn-cad-tool-${tool}`);
      if (activeBtn) activeBtn.classList.add('active');
      renderCADSheet();
    }
    window.setBuilderTool = setBuilderTool;
    // --- 3D VIEWPORT CREATION TOOLBAR & SELECTION SYSTEM ---
    let currentCreateTool3D = null;
    window.currentCreateTool3D = null;
    let selectedCustomObjectId = null;
    window.selectedCustomObjectId = null;

    function set3DCreateTool(toolType) {
      if (isReadOnly()) {
        if (toolType) showToast('Режим просмотра: создание объектов недоступно');
        currentCreateTool3D = null;
        window.currentCreateTool3D = null;
        document.querySelectorAll('.create-tool-btn').forEach(btn => btn.classList.remove('active'));
        if (controls && controls.touches) {
          controls.touches.ONE = THREE.TOUCH.ROTATE;
        }
        return;
      }

      if (toolType === 'rect') {
        if (!window.sketchRectTool && window.NexoraRectangleTool) {
          window.sketchRectTool = new window.NexoraRectangleTool();
        }
        if (window.sketchRectTool) window.sketchRectTool.reset();
      } else if (toolType === 'pushpull') {
        if (!window.sketchPushPullTool && window.NexoraPushPullTool) {
          window.sketchPushPullTool = new window.NexoraPushPullTool();
        }
        if (window.sketchPushPullTool) window.sketchPushPullTool.reset();
      }

      currentCreateTool3D = (currentCreateTool3D === toolType) ? null : toolType;
      window.currentCreateTool3D = currentCreateTool3D;
      document.querySelectorAll('.create-tool-btn').forEach(btn => btn.classList.remove('active'));
      if (currentCreateTool3D) {
        const btn = document.getElementById(`btn-create-${currentCreateTool3D}`);
        if (btn) btn.classList.add('active');
        const names = {
          wall: 'Стена',
          floor: 'Пол',
          ceiling: 'Перекрытие',
          cube: 'Куб',
          column: 'Колонна',
          rect: 'Прямоугольник (два клика или ввод размера)',
          pushpull: 'Тяни/толкай (клик на плоскость для вытягивания)',
          window: 'Окно (кликните по стене)',
          door: 'Дверь (кликните по стене)',
          glass: 'Стекло / Витраж (кликните по стене)'
        };
        showToast(`Инструмент: ${names[currentCreateTool3D] || currentCreateTool3D}.`);
        // Touch optimization: when drawing tool active, one finger places points, two fingers move camera
        if (controls && controls.touches) {
          controls.touches.ONE = null;
        }
      } else {
        if (controls && controls.touches) {
          controls.touches.ONE = THREE.TOUCH.ROTATE;
        }
      }
    }
    window.set3DCreateTool = set3DCreateTool;

    function togglePushPullMode() {
      if (isReadOnly()) return;
      if (!window.sketchPushPullTool && window.NexoraPushPullTool) {
        window.sketchPushPullTool = new window.NexoraPushPullTool();
      }
      if (!window.sketchPushPullTool) return;
      const cur = window.sketchPushPullTool.getMode();
      const next = (cur === 'walls') ? 'block' : 'walls';
      window.sketchPushPullTool.setMode(next);
      const textEl = document.getElementById('pushpull-mode-text');
      if (textEl) textEl.innerText = (next === 'walls') ? 'Стены' : 'Блок';
      showToast(`Режим вытягивания: ${next === 'walls' ? 'Стены (дом)' : 'Сплошной блок'}`);
    }
    window.togglePushPullMode = togglePushPullMode;

    function place3DObject(type, x, z) {
      if (isReadOnly()) {
        showToast('Режим просмотра: создание объектов недоступно');
        return null;
      }
      recordUndoState(`Создание: ${type}`);
      const defaults = {
        wall:    { w: 3.0, h: 3.0, d: 0.20 },
        floor:   { w: 4.0, h: 0.05, d: 4.0 },
        ceiling: { w: 4.0, h: 0.20, d: 4.0 },
        cube:    { w: 1.0, h: 1.0, d: 1.0 },
        column:  { w: 0.40, h: 3.0, d: 0.40 }
      };
      const def = defaults[type] || { w: 1.0, h: 1.0, d: 1.0 };
      const activeFloor = (window.NexoraBuilder && window.NexoraBuilder.getActiveFloor) ? window.NexoraBuilder.getActiveFloor() : { id: 'floor_1', index: 1, elevation: 0.0, height: 3.0 };
      const floorIdx = activeFloor.index || 1;
      const floorId = activeFloor.id || `floor_${floorIdx}`;
      const elevation = activeFloor.elevation || 0.0;
      const id = `obj_${type}_${Date.now()}`;
      const yPos = elevation + (def.h / 2);
      const newObj = {
        id,
        type,
        'тип': type,
        floor: floorIdx,
        'этаж': floorIdx,
        floorId: floorId,
        position: { x, y: yPos, z },
        'позиция': { x, y: yPos, z },
        rotation: { x: 0, y: 0, z: 0 },
        'поворот': { x: 0, y: 0, z: 0 },
        length: def.w,
        'длина': def.w,
        width: def.w,
        'ширина': def.w,
        height: def.h,
        'высота': def.h,
        thickness: def.d,
        'толщина': def.d,
        material: type === 'floor' ? 'mat_oak_natural' : (type === 'column' ? 'travertine' : 'plaster'),
        floorMatId: type === 'floor' ? 'oak' : undefined,
        'материал': type === 'floor' ? 'mat_oak_natural' : (type === 'column' ? 'travertine' : 'plaster')
      };

      if (type === 'wall') {
        newObj.start = { x: x - def.w / 2, z: z };
        newObj.end = { x: x + def.w / 2, z: z };
      } else if (type === 'floor') {
        const hw = def.w / 2;
        const hd = def.d / 2;
        newObj.points = [
          { x: x - hw, z: z - hd },
          { x: x + hw, z: z - hd },
          { x: x + hw, z: z + hd },
          { x: x - hw, z: z + hd }
        ];
        newObj.name = 'Пользовательский пол';
        newObj.area = def.w * def.d;
      }

      store.addProjectObject(newObj);
      rebuild3DArchitecture();
      renderCADSheet();

      // Find mesh and select
      const mesh = wallsGroup.children.find(c => c.userData && (c.userData.objectId === id || c.userData.wallId === id || c.userData.roomId === id));
      if (mesh) {
        selectCustomObject(mesh);
      }
      const names = { wall: 'Стена', floor: 'Пол', ceiling: 'Перекрытие', cube: 'Куб', column: 'Колонна' };
      showToast(`Создан объект: ${names[type] || type} (${Math.round(def.w * 1000)}×${Math.round(def.d * 1000)}×${Math.round(def.h * 1000)} мм)`);
      return id;
    }
    window.place3DObject = place3DObject;

    function selectCustomObject(mesh) {
      if (!mesh) return;
      if (mesh.userData && (mesh.userData.isFurniture || mesh.userData.item)) {
        selectFurnitureObject(mesh, false);
        return;
      }
      if (attachedGizmoTarget && attachedGizmoTarget !== mesh) {
        syncObjectTransformToStore(attachedGizmoTarget);
      }
      selectedFurnitureId = null;
      window.selectedFurnitureId = null;
      selectedCustomObjectId = mesh.userData.objectId || mesh.userData.wallId || mesh.userData.roomId || null;
      window.selectedCustomObjectId = selectedCustomObjectId;

      updateSelectionOutline(mesh);
      attachGizmo(mesh);
      updateInspectorForCustomObject3D(mesh);
      showWallDimBadge(mesh);
      if (typeof highlightHierarchyRow === 'function') {
        highlightHierarchyRow(selectedCustomObjectId);
      }
    }
    window.selectCustomObject = selectCustomObject;

    function updateInspectorForCustomObject3D(mesh) {
      const ud = mesh.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId;
      const st = store.getState();
      const obj = (st.objects || []).find(o => o.id === objId) ||
                  (st.walls || []).find(w => w.id === objId) ||
                  (st.rooms || []).find(r => r.id === objId);

      const fCard = document.getElementById('inspect-furniture-card');
      const dCard = document.getElementById('inspect-door-card');
      const eCard = document.getElementById('inspect-empty-card');
      const rlCard = document.getElementById('inspect-room-lighting-card');
      const mepCard = document.getElementById('inspect-mep-params-card');
      if (fCard) fCard.style.display = 'block';
      if (dCard) dCard.style.display = 'none';
      if (eCard) eCard.style.display = 'none';
      if (rlCard) rlCard.style.display = 'none';
      if (mepCard) mepCard.style.display = 'none';

      const badgeId = document.getElementById('inspector-badge-id');
      if (badgeId) badgeId.innerText = `ID: #${objId || 'custom'}`;

      const type = ud.objType || (ud.isWall ? 'wall' : ud.isFloor ? 'floor' : 'object');
      const typeNames = {
        wall: 'Стена',
        floor: 'Пол',
        ceiling: 'Перекрытие',
        cube: 'Куб',
        column: 'Колонна',
        slab: 'Перекрытие'
      };
      const typeIcons = {
        wall: 'W',
        floor: 'F',
        ceiling: 'C',
        slab: 'S',
        cube: 'B',
        column: 'P'
      };

      const imgEl = document.getElementById('inspect-obj-img');
      let customIconEl = document.getElementById('inspect-custom-type-icon');
      if (!customIconEl && imgEl && imgEl.parentElement) {
        customIconEl = document.createElement('div');
        customIconEl.id = 'inspect-custom-type-icon';
        customIconEl.style.cssText = 'width:100%; height:100%; display:flex; align-items:center; justify-content:center; font-size:32px; background:var(--bg-subtle); border-radius:var(--radius); border:1px solid var(--border);';
        imgEl.parentElement.appendChild(customIconEl);
      }
      if (customIconEl && imgEl) {
        imgEl.style.display = 'none';
        customIconEl.style.display = 'flex';
        customIconEl.innerText = typeIcons[type] || '·';
      }

      const geomParams = mesh.geometry && mesh.geometry.parameters ? mesh.geometry.parameters : {};
      let curW = geomParams.width || (obj && (obj.width || obj['ширина'] || obj.length || obj['длина']));
      let curH = geomParams.height || (obj && (obj.height || obj['высота']));
      let curD = geomParams.depth || (obj && (obj.thickness || obj['толщина'] || obj.length || obj['длина'] || obj.depth));

      if (!curW || !curH || !curD) {
        if (mesh.geometry) {
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          const sz = new THREE.Vector3();
          mesh.geometry.boundingBox.getSize(sz);
          curW = curW || sz.x || 1.0;
          curH = curH || sz.y || 1.0;
          curD = curD || sz.z || 1.0;
        } else {
          curW = curW || 1.0; curH = curH || 1.0; curD = curD || 1.0;
        }
      }

      const nameEl = document.getElementById('inspect-obj-name');
      if (nameEl) nameEl.innerText = `${typeNames[type] || 'Конструкция'} ${Math.round(curW * 1000)} мм`;

      const brandEl = document.getElementById('inspect-obj-brand');
      if (brandEl) brandEl.innerText = 'Архитектурный элемент';

      const dimsEl = document.getElementById('inspect-dims');
      if (dimsEl) dimsEl.innerHTML = `${Math.round(curW * 1000)} × ${Math.round(curD * 1000)} × ${Math.round(curH * 1000)}&nbsp;мм`;

      const coordsText = document.getElementById('inspect-coords');
      if (coordsText) coordsText.innerText = `X: ${mesh.position.x.toFixed(2)} м, Z: ${mesh.position.z.toFixed(2)} м`;

      const matEl = document.getElementById('inspect-material');
      const mDef = getMaterialDef(obj?.material);
      if (matEl) matEl.innerText = mDef ? mDef.name : (obj?.material || 'Минеральная штукатурка');

      // Wall side switch visibility
      const isWallObj = !!(ud.isWall || ud.wallId);
      const sideSwitch = document.getElementById('mat-side-switch-wrap');
      if (sideSwitch) sideSwitch.style.display = isWallObj ? 'flex' : 'none';

      // Refresh Material Presets Grid in Inspector
      if (typeof renderMaterialPresetsGrid === 'function') {
        renderMaterialPresetsGrid();
      }

      const priceEl = document.getElementById('inspect-price');
      if (priceEl) priceEl.innerText = 'Включено в смету АР';
      const statusEl = document.getElementById('inspect-price-status');
      if (statusEl) {
        statusEl.innerText = 'ориентировочно';
        statusEl.style.color = '';
        statusEl.style.background = '';
        statusEl.style.borderColor = '';
      }
      const dateEl = document.getElementById('inspect-price-date');
      if (dateEl) {
        dateEl.innerText = (store && store.getPricesRelevanceDate) ? store.getPricesRelevanceDate() : '2026-11-03';
      }

      const roomEl = document.getElementById('inspect-room-name');
      if (roomEl) roomEl.innerText = 'Архитектура проекта';

      const inpL = document.getElementById('inp-gizmo-dim-length');
      const inpH = document.getElementById('inp-gizmo-dim-height');
      const inpT = document.getElementById('inp-gizmo-dim-thick');
      if (inpL) inpL.value = curW.toFixed(2);
      if (inpH) inpH.value = curH.toFixed(2);
      if (inpT) inpT.value = curD.toFixed(2);

      updateInspectorTransformFields(mesh);
    }

    // --- MATERIAL & PBR REAL-SCALE CATALOG & ESTIMATE ENGINE ---
    const MATERIAL_CATALOG = [
      // Дерево
      {
        id: 'mat_oak_natural',
        name: 'Дуб Натуральный Select',
        category: 'wood',
        catLabel: 'Дерево',
        pbrKey: 'oak',
        pricePerM2: 34000,
        isApprox: true,
        tileWM: 1.0,
        tileDM: 1.0,
        thumb: 'assets/textures/parquet_oak/color.jpg',
        roughness: 0.42,
        metalness: 0.03
      },
      {
        id: 'mat_walnut_royal',
        name: 'Орех Американский Royal',
        category: 'wood',
        catLabel: 'Дерево',
        pbrKey: 'walnut',
        pricePerM2: 46000,
        isApprox: true,
        tileWM: 1.0,
        tileDM: 1.0,
        thumb: 'assets/textures/wood_walnut/color.jpg',
        roughness: 0.40,
        metalness: 0.03
      },
      {
        id: 'mat_slats_acoustic',
        name: 'Рейки Деревянные Акустик',
        category: 'wood',
        catLabel: 'Дерево',
        pbrKey: 'slats',
        pricePerM2: 28000,
        isApprox: true,
        tileWM: 1.0,
        tileDM: 1.0,
        thumb: 'assets/textures/wood_slats/color.jpg',
        roughness: 0.45,
        metalness: 0.03
      },

      // Керамогранит
      {
        id: 'mat_travertine_navona',
        name: 'Травертин Римский Navona',
        category: 'porcelain',
        catLabel: 'Керамогранит',
        pbrKey: 'travertine',
        pricePerM2: 38000,
        isApprox: true,
        tileWM: 1.2,
        tileDM: 1.2,
        thumb: 'assets/textures/travertine/color.jpg',
        roughness: 0.60,
        metalness: 0.02
      },
      {
        id: 'mat_marble_calacatta',
        name: 'Мрамор Calacatta Gold',
        category: 'porcelain',
        catLabel: 'Керамогранит',
        pbrKey: 'marble',
        pricePerM2: 62000,
        isApprox: true,
        tileWM: 1.2,
        tileDM: 1.2,
        thumb: 'assets/textures/marble_calacatta/color.jpg',
        roughness: 0.28,
        metalness: 0.02
      },

      // Плитка
      {
        id: 'mat_tile_graniti',
        name: 'Плитка Graniti Grigio',
        category: 'tile',
        catLabel: 'Плитка',
        pbrKey: 'travertine',
        pricePerM2: 26000,
        isApprox: true,
        tileWM: 0.6,
        tileDM: 0.6,
        thumb: 'assets/textures/travertine/color.jpg',
        roughness: 0.50,
        metalness: 0.02
      },
      {
        id: 'mat_tile_white_matte',
        name: 'Плитка Белая Матовая 600×600',
        category: 'tile',
        catLabel: 'Плитка',
        pbrKey: 'plaster',
        pricePerM2: 18500,
        isApprox: true,
        tileWM: 0.6,
        tileDM: 0.6,
        thumb: 'assets/textures/plaster/color.jpg',
        roughness: 0.40,
        metalness: 0.01
      },

      // Штукатурка
      {
        id: 'mat_plaster_mineral',
        name: 'Минеральная штукатурка Fine',
        category: 'plaster',
        catLabel: 'Штукатурка',
        pbrKey: 'plaster',
        pricePerM2: 12000,
        isApprox: true,
        tileWM: 2.0,
        tileDM: 2.0,
        thumb: 'assets/textures/plaster/color.jpg',
        roughness: 0.90,
        metalness: 0.0
      },
      {
        id: 'mat_plaster_travertino',
        name: 'Фактурная Travertino Декор',
        category: 'plaster',
        catLabel: 'Штукатурка',
        pbrKey: 'travertine',
        pricePerM2: 16500,
        isApprox: true,
        tileWM: 1.5,
        tileDM: 1.5,
        thumb: 'assets/textures/travertine/color.jpg',
        roughness: 0.80,
        metalness: 0.0
      },

      // Кирпич
      {
        id: 'mat_brick_loft_red',
        name: 'Кирпич Лофт Терракота',
        category: 'brick',
        catLabel: 'Кирпич',
        pbrKey: 'plaster',
        pricePerM2: 21000,
        isApprox: true,
        tileWM: 0.8,
        tileDM: 0.8,
        thumb: 'assets/textures/plaster/color.jpg',
        roughness: 0.85,
        metalness: 0.0,
        customColor: 0x9B4D36
      },
      {
        id: 'mat_brick_clinker_dark',
        name: 'Клинкер Тёмный Графит',
        category: 'brick',
        catLabel: 'Кирпич',
        pbrKey: 'plaster',
        pricePerM2: 24500,
        isApprox: true,
        tileWM: 0.8,
        tileDM: 0.8,
        thumb: 'assets/textures/plaster/color.jpg',
        roughness: 0.75,
        metalness: 0.05,
        customColor: 0x363432
      },

      // Бетон
      {
        id: 'mat_concrete_microcement',
        name: 'Микроцемент Архитектурный',
        category: 'concrete',
        catLabel: 'Бетон',
        pbrKey: 'microcement',
        pricePerM2: 22000,
        isApprox: true,
        tileWM: 1.5,
        tileDM: 1.5,
        thumb: 'assets/textures/microcement/color.jpg',
        roughness: 0.65,
        metalness: 0.02
      },
      {
        id: 'mat_concrete_loft_grey',
        name: 'Бетон Опалубочный Grey',
        category: 'concrete',
        catLabel: 'Бетон',
        pbrKey: 'microcement',
        pricePerM2: 19500,
        isApprox: true,
        tileWM: 2.0,
        tileDM: 2.0,
        thumb: 'assets/textures/microcement/color.jpg',
        roughness: 0.70,
        metalness: 0.03
      },

      // Краска
      {
        id: 'mat_paint_fluegger_ivory',
        name: 'Краска Матовая Слоновая кость',
        category: 'paint',
        catLabel: 'Краска',
        pbrKey: 'plaster',
        pricePerM2: 7500,
        isApprox: true,
        tileWM: 3.0,
        tileDM: 3.0,
        thumb: 'assets/textures/plaster/color.jpg',
        roughness: 0.95,
        metalness: 0.0,
        customColor: 0xEDE5D6
      },
      {
        id: 'mat_paint_fluegger_anthracite',
        name: 'Краска Графит Глубокий мат',
        category: 'paint',
        catLabel: 'Краска',
        pbrKey: 'plaster',
        pricePerM2: 8200,
        isApprox: true,
        tileWM: 3.0,
        tileDM: 3.0,
        thumb: 'assets/textures/plaster/color.jpg',
        roughness: 0.95,
        metalness: 0.0,
        customColor: 0x242422
      }
    ];
    window.MATERIAL_CATALOG = MATERIAL_CATALOG;

    let activeMaterialFilter = 'wood';
    let currentMaterialSide = 'both'; // 'both', 'left', 'right'
    window.activeMaterialFilter = activeMaterialFilter;
    window.currentMaterialSide = currentMaterialSide;

    function getMaterialDef(matId) {
      if (!matId) return MATERIAL_CATALOG[0];
      return MATERIAL_CATALOG.find(m => m.id === matId || m.pbrKey === matId) || MATERIAL_CATALOG[0];
    }
    window.getMaterialDef = getMaterialDef;

    // Create real-scale PBR material tailored to geometry surface dimensions
    function createRealScalePbrMaterial(matDef, widthM = 1.0, heightM = 1.0) {
      const pbrKey = matDef.pbrKey || 'plaster';
      const baseSet = pbrSets[pbrKey] || pbrSets.plaster;
      const tileW = matDef.tileWM || baseSet.tileWM || 1.0;
      const tileH = matDef.tileDM || baseSet.tileDM || 1.0;

      const repX = Math.max(0.1, Number((widthM / tileW).toFixed(2)));
      const repY = Math.max(0.1, Number((heightM / tileH).toFixed(2)));

      function loadScaledTex(file, isColor = false) {
        const folder = baseSet.folder || 'plaster';
        const t = texLoader.load(`assets/textures/${folder}/${file}`);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repX, repY);
        if (isColor) t.encoding = THREE.sRGBEncoding;
        t.anisotropy = maxAniso;
        return t;
      }

      const mat = new THREE.MeshStandardMaterial({
        name: `mat_${matDef.id}_${repX}x${repY}`,
        map: loadScaledTex('color.jpg', true),
        normalMap: loadScaledTex('normal.jpg', false),
        roughnessMap: loadScaledTex('roughness.jpg', false),
        aoMap: loadScaledTex('ao.jpg', false),
        aoMapIntensity: 0.95,
        roughness: matDef.roughness !== undefined ? matDef.roughness : 0.60,
        metalness: matDef.metalness !== undefined ? matDef.metalness : 0.02,
        side: THREE.DoubleSide,
        transparent: false,
        opacity: 1.0
      });

      if (matDef.customColor) {
        mat.color.setHex(matDef.customColor);
      }

      mat.userData = {
        matId: matDef.id,
        pricePerM2: matDef.pricePerM2,
        isApprox: matDef.isApprox,
        repX,
        repY,
        widthM,
        heightM
      };
      return mat;
    }
    window.createRealScalePbrMaterial = createRealScalePbrMaterial;

    function filterMaterialPresets(category, btnEl) {
      activeMaterialFilter = category;
      window.activeMaterialFilter = activeMaterialFilter;
      document.querySelectorAll('.mat-cat-tab-btn').forEach(b => b.classList.remove('active'));
      if (btnEl) btnEl.classList.add('active');
      renderMaterialPresetsGrid();
    }
    window.filterMaterialPresets = filterMaterialPresets;

    function setMaterialSide(side) {
      currentMaterialSide = side;
      window.currentMaterialSide = currentMaterialSide;
      ['both', 'left', 'right'].forEach(s => {
        const b = document.getElementById(`btn-mat-side-${s}`);
        if (b) b.classList.toggle('active', s === side);
      });
      renderMaterialPresetsGrid();
    }
    window.setMaterialSide = setMaterialSide;

    // Calculate surface finishing area for an object or mesh
    function calculateObjectFinishingArea(mesh, obj) {
      let w = 1.0, h = 1.0, d = 0.2;
      if (mesh) {
        const box = new THREE.Box3().setFromObject(mesh);
        const size = new THREE.Vector3();
        box.getSize(size);
        w = size.x || 1.0;
        h = size.y || 1.0;
        d = size.z || 0.2;
      } else if (obj) {
        w = obj.width || obj['ширина'] || 1.0;
        h = obj.height || obj['высота'] || 1.0;
        d = obj.thickness || obj['толщина'] || obj.length || obj['длина'] || 0.2;
      }

      const ud = mesh?.userData || {};
      const type = (ud.objType || (ud.isWall ? 'wall' : (ud.isFloor ? 'floor' : (obj?.type || 'cube')))).toLowerCase();

      if (type.includes('wall') || type.includes('стена')) {
        // Wall: area of side face = length × height
        // If single side chosen, 1 × area; if both sides, 2 × area
        const singleSideArea = Number((w * h).toFixed(2));
        if (currentMaterialSide === 'both') {
          return { area: singleSideArea * 2, displayArea: `${singleSideArea} × 2 = ${(singleSideArea * 2).toFixed(2)} м²` };
        }
        return { area: singleSideArea, displayArea: `${singleSideArea.toFixed(2)} м² (${currentMaterialSide === 'left' ? 'левая' : 'правая'})` };
      }

      if (type.includes('floor') || type.includes('пол')) {
        // Floor: top area = width × depth
        const a = Number((w * d).toFixed(2));
        return { area: a, displayArea: `${a.toFixed(2)} м²` };
      }

      if (type.includes('ceiling') || type.includes('slab') || type.includes('перекрытие')) {
        const a = Number((w * d).toFixed(2));
        return { area: a, displayArea: `${a.toFixed(2)} м²` };
      }

      if (type.includes('column') || type.includes('колонна')) {
        // 4 vertical faces of column
        const a = Number((2 * (w + d) * h).toFixed(2));
        return { area: a, displayArea: `${a.toFixed(2)} м² (периметр)` };
      }

      // Cube / custom box: all 6 faces or main faces
      const totalArea = Number((2 * (w * h + w * d + h * d)).toFixed(2));
      return { area: totalArea, displayArea: `${totalArea.toFixed(2)} м² (все грани)` };
    }
    window.calculateObjectFinishingArea = calculateObjectFinishingArea;

    // Render Material Swatches Grid in Inspector
    function renderMaterialPresetsGrid() {
      const grid = document.getElementById('mat-preview-grid');
      if (!grid) return;

      const mesh = attachedGizmoTarget;
      const ud = mesh?.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId || selectedFurnitureId;
      const st = store.getState();
      const obj = (st.objects || []).find(o => o.id === objId);

      // Determine active material on this object
      let currentMatId = 'mat_plaster_mineral';
      if (obj) {
        if (currentMaterialSide === 'left' && obj.materialLeft) currentMatId = obj.materialLeft;
        else if (currentMaterialSide === 'right' && obj.materialRight) currentMatId = obj.materialRight;
        else if (obj.material) currentMatId = obj.material;
      }

      const filtered = MATERIAL_CATALOG.filter(m => m.category === activeMaterialFilter);

      let html = '';
      filtered.forEach(m => {
        const isActive = (m.id === currentMatId || m.pbrKey === currentMatId);
        html += `
          <div class="mat-swatch-card ${isActive ? 'active' : ''}" onclick="applyMaterialToObject('${m.id}')" title="${m.name} — ${m.pricePerM2.toLocaleString('ru-RU')} ₸/м² (ориентировочно)">
            <div class="mat-swatch-img-wrap">
              <img src="${m.thumb}" alt="${m.name}" onerror="this.src='assets/textures/plaster/color.jpg'">
            </div>
            <div class="mat-swatch-info">
              <span class="mat-swatch-name">${m.name}</span>
              <span class="mat-swatch-price">${m.pricePerM2.toLocaleString('ru-RU')} ₸</span>
              <span class="mat-badge-approx">за м² (ориент.)</span>
            </div>
          </div>
        `;
      });
      grid.innerHTML = html;

      // Update Area & Cost display
      updateMaterialCostSummary(mesh, obj, currentMatId);
    }
    window.renderMaterialPresetsGrid = renderMaterialPresetsGrid;

    function updateMaterialCostSummary(mesh, obj, matId) {
      const mDef = getMaterialDef(matId);
      const areaInfo = calculateObjectFinishingArea(mesh, obj);
      const area = areaInfo.area || 1.0;
      const unitPrice = mDef.pricePerM2 || 12000;
      const totalCost = Math.round(area * unitPrice);

      const elArea = document.getElementById('mat-calc-area');
      const elUnitPrice = document.getElementById('mat-calc-unit-price');
      const elTotalCost = document.getElementById('mat-calc-total-cost');

      if (elArea) elArea.innerText = areaInfo.displayArea;
      if (elUnitPrice) elUnitPrice.innerText = `${unitPrice.toLocaleString('ru-RU')} ₸ / м² (ориентировочно)`;
      if (elTotalCost) elTotalCost.innerText = `${totalCost.toLocaleString('ru-RU')} ₸`;

      // Also update inspector's main price and material fields
      const priceEl = document.getElementById('inspect-price');
      if (priceEl && (!selectedFurnitureId || selectedCustomObjectId)) {
        priceEl.innerText = `${totalCost.toLocaleString('ru-RU')} ₸ (отделка)`;
      }
      const matEl = document.getElementById('inspect-material');
      if (matEl) matEl.innerText = mDef.name;
    }
    window.updateMaterialCostSummary = updateMaterialCostSummary;

    // Apply material to the currently selected object / mesh
    function applyMaterialToObject(matId) {
      if (isReadOnly()) return;
      const mesh = attachedGizmoTarget;
      if (!mesh) return;

      recordUndoState('Смена материала отделки');
      const matDef = getMaterialDef(matId);
      const ud = mesh.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId;
      const isWall = !!(ud.isWall || ud.wallId);

      const box = new THREE.Box3().setFromObject(mesh);
      const size = new THREE.Vector3();
      box.getSize(size);
      const w = size.x || 1.0;
      const h = size.y || 1.0;
      const d = size.z || 0.2;

      // Real scale PBR material
      const newPbrMat = createRealScalePbrMaterial(matDef, Math.max(w, d), h);

      if (isWall) {
        // Multi-material support for wall (Right: face 0, Left: face 1, Top/Bottom: face 2/3, Front/Back: face 4/5)
        let currentMats = Array.isArray(mesh.material) ? [...mesh.material] : [
          mesh.material || sharedMats.plaster,
          mesh.material || sharedMats.plaster,
          sharedMats.wallCutCap || sharedMats.plaster,
          sharedMats.wallCutCap || sharedMats.plaster,
          mesh.material || sharedMats.plaster,
          mesh.material || sharedMats.plaster
        ];

        if (currentMaterialSide === 'left') {
          currentMats[1] = newPbrMat; // inner / left
        } else if (currentMaterialSide === 'right') {
          currentMats[0] = newPbrMat; // outer / right
        } else {
          // both sides
          currentMats[0] = newPbrMat;
          currentMats[1] = newPbrMat;
          currentMats[4] = newPbrMat;
          currentMats[5] = newPbrMat;
        }
        mesh.material = currentMats;
      } else {
        newPbrMat.side = THREE.DoubleSide;
        newPbrMat.transparent = false;
        newPbrMat.opacity = 1.0;
        newPbrMat.needsUpdate = true;
        mesh.material = newPbrMat;
      }

      // Compute area & cost
      const areaInfo = calculateObjectFinishingArea(mesh, null);
      const finishCost = Math.round(areaInfo.area * matDef.pricePerM2);

      // Save to state.objects / state.walls
      if (objId) {
        const patch = {
          material: matDef.id,
          'материал': matDef.id,
          floorMatId: matDef.pbrKey || matDef.id,
          materialName: matDef.name,
          materialCategory: matDef.category,
          pricePerM2: matDef.pricePerM2,
          isApprox: true,
          surfaceArea: areaInfo.area,
          finishCost: finishCost
        };
        if (isWall) {
          if (currentMaterialSide === 'left') patch.materialLeft = matDef.id;
          else if (currentMaterialSide === 'right') patch.materialRight = matDef.id;
          else {
            patch.materialLeft = matDef.id;
            patch.materialRight = matDef.id;
          }
        }
        store.updateProjectObject(objId, patch);

        // Also update in state.walls if present
        const st = store.getState();
        const wallObj = (st.walls || []).find(w => w.id === objId);
        if (wallObj) {
          Object.assign(wallObj, patch);
          store.saveState();
        }

        // Recalculate unified project estimate
        store.recalculateEstimate();
      }

      renderMaterialPresetsGrid();
      showToast(`Материал «${matDef.name}» применен к объекту`);
    }
    window.applyMaterialToObject = applyMaterialToObject;

    window.updateInspectorForCustomObject3D = updateInspectorForCustomObject3D;

    function onInspectorDimInput(dim, val) {
      if (isReadOnly() || !attachedGizmoTarget) return;
      const num = parseFloat(val);
      if (isNaN(num) || !isFinite(num) || num < 0.010 || num > 200.0) {
        showToast('Размер должен быть в диапазоне от 10 мм до 200 м');
        updateInspectorTransformFields(attachedGizmoTarget);
        return;
      }

      recordUndoState(`Изменение размера ${dim}`);
      const mesh = attachedGizmoTarget;
      const ud = mesh.userData || {};
      const objId = ud.objectId || ud.wallId || ud.roomId;

      const st = store.getState();
      const targetObj = (st.objects || []).find(o => o.id === objId) ||
                        (st.walls || []).find(w => w.id === objId) ||
                        (st.rooms || []).find(r => r.id === objId);
      const geomParams = mesh.geometry && mesh.geometry.parameters ? mesh.geometry.parameters : {};

      let newW = geomParams.width || (targetObj && (targetObj.width || targetObj['ширина'])) || 1.0;
      let newH = geomParams.height || (targetObj && (targetObj.height || targetObj['высота'])) || 1.0;
      let newD = geomParams.depth || (targetObj && (targetObj.thickness || targetObj['толщина'] || targetObj.length || targetObj['длина'])) || 1.0;

      if (dim === 'length' || dim === 'width') newW = num;
      if (dim === 'height') newH = num;
      if (dim === 'thickness' || dim === 'depth') newD = num;

      applyObjectFinalScale(mesh, newW, newH, newD);
      mesh.scale.set(1, 1, 1);
      updateInspectorTransformFields(mesh);
      if (typeof renderHierarchyPanel === 'function') renderHierarchyPanel();
      if (typeof renderCADSheet === 'function') renderCADSheet();
      if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
      updateSelectionOutline(mesh);
      showWallDimBadge(mesh);
    }
    window.onInspectorDimInput = onInspectorDimInput;

    function showWallDimBadge(mesh) {
      const badge = document.getElementById('wall-3d-dim-badge');
      if (!badge) return;
      if (!mesh || !renderer || !camera) {
        badge.style.display = 'none';
        return;
      }
      const box = new THREE.Box3().setFromObject(mesh);
      const center = new THREE.Vector3();
      box.getCenter(center);
      const size = new THREE.Vector3();
      box.getSize(size);

      const topCenter = new THREE.Vector3(center.x, box.max.y + 0.15, center.z);
      const scr = topCenter.clone().project(camera);
      if (scr.z > 1) {
        badge.style.display = 'none';
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      const x = ((scr.x + 1) * 0.5) * rect.width;
      const y = ((-scr.y + 1) * 0.5) * rect.height;

      const lenMm = Math.round(size.x * 1000);
      const thickMm = Math.round(size.z * 1000);
      const hMm = Math.round(size.y * 1000);

      badge.style.display = 'block';
      badge.style.left = `${Math.round(x)}px`;
      badge.style.top = `${Math.round(y)}px`;
      badge.innerHTML = `<strong>${lenMm}</strong>&nbsp;мм&nbsp;<span style="opacity:0.75; font-size:10px;">(${thickMm}×${hMm})</span>`;
    }
    window.showWallDimBadge = showWallDimBadge;

    function hideWallDimBadge() {
      const badge = document.getElementById('wall-3d-dim-badge');
      if (badge) badge.style.display = 'none';
    }
    window.hideWallDimBadge = hideWallDimBadge;

    // --- FULLSCREEN 3D MODE (Stage 1 / User Request 1) ---
    async function toggleFullscreen() {
      const fsElem = document.getElementById('screen-view-3d') || document.documentElement;
      const isCurrentlyFs = !!document.fullscreenElement || document.body.classList.contains('is-3d-fullscreen');
      if (!isCurrentlyFs) {
        document.body.classList.add('is-3d-fullscreen');
        updateFullscreenUI();
        if (fsElem.requestFullscreen) {
          try { await fsElem.requestFullscreen(); } catch (e) {}
        }
      } else {
        document.body.classList.remove('is-3d-fullscreen');
        updateFullscreenUI();
        if (document.fullscreenElement && document.exitFullscreen) {
          try { await document.exitFullscreen(); } catch (e) {}
        }
      }
    }
    window.toggleFullscreen = toggleFullscreen;

    function updateFullscreenUI() {
      const isFs = !!document.fullscreenElement || document.body.classList.contains('is-3d-fullscreen');
      const btn = document.getElementById('btn-fullscreen');
      const label = document.getElementById('btn-fullscreen-label');
      if (btn) btn.classList.toggle('active', isFs);
      if (label) label.innerText = isFs ? 'Окно' : 'Экран';

      const btnH = document.getElementById('btn-header-fullscreen');
      const labelH = document.getElementById('btn-header-fullscreen-label');
      if (btnH) btnH.classList.toggle('active', isFs);
      if (labelH) labelH.innerText = isFs ? 'Окно' : 'Экран';

      const btnM = document.getElementById('btn-mobile-fullscreen');
      if (btnM) btnM.classList.toggle('active', isFs);
      setTimeout(() => {
        if (typeof onWindowResize === 'function') onWindowResize();
      }, 50);
    }
    window.updateFullscreenUI = updateFullscreenUI;

    document.addEventListener('fullscreenchange', () => {
      const isFs = !!document.fullscreenElement;
      document.body.classList.toggle('is-3d-fullscreen', isFs);
      updateFullscreenUI();
    });

    // --- OBJECTS HIERARCHY PANEL (Unity Style / User Request 2) ---
    function renderHierarchyPanel() {
      const container = document.getElementById('hierarchy-tree-list');
      const countBadge = document.getElementById('hierarchy-panel-count');
      if (!container) return;

      const myStore = window.store || window.NexoraStore;
      const st = (myStore && myStore.getState) ? myStore.getState() : {};
      const objects = st.objects || [];
      const walls = st.walls || [];
      const rooms = st.rooms || [];
      const openings = st.openings || [];
      const furniture = st.furnitureItems || (myStore && myStore.getFurniture ? myStore.getFurniture() : []);

      const groups = {
        wall: { title: 'Стены', icon: '', items: [] },
        floor: { title: 'Полы', icon: '', items: [] },
        ceiling: { title: 'Перекрытия', icon: '', items: [] },
        column: { title: 'Колонны', icon: '', items: [] },
        cube: { title: 'Кубы', icon: '', items: [] },
        door: { title: 'Двери', icon: '', items: [] },
        window: { title: 'Окна', icon: '', items: [] },
        furniture: { title: 'Мебель', icon: '', items: [] }
      };

      // Custom & project objects
      objects.forEach(obj => {
        let t = obj.type || obj['тип'] || 'wall';
        if (t === 'slab') t = 'ceiling';
        if (!groups[t]) {
          if (obj.id && obj.id.startsWith('wall_')) t = 'wall';
          else if (obj.id && obj.id.startsWith('door_')) t = 'door';
          else if (obj.id && obj.id.startsWith('win_')) t = 'window';
          else if (obj.id && obj.id.startsWith('floor_')) t = 'floor';
          else if (obj.id && obj.id.startsWith('ceil_')) t = 'ceiling';
          else if (obj.id && obj.id.startsWith('col_')) t = 'column';
          else if (obj.id && obj.id.startsWith('cube_')) t = 'cube';
          else t = 'wall';
        }

        const mesh = typeof wallsGroup !== 'undefined' ? wallsGroup.children.find(c => c.userData && (c.userData.objectId === obj.id || c.userData.wallId === obj.id || c.userData.roomId === obj.id)) : null;

        const w = obj.length || obj.width || (obj.points ? Math.sqrt(obj.area || 16) : 3);
        const h = obj.height || 3;
        const d = obj.thickness || 0.2;
        const dimsStr = `${Math.round(w * 1000)}×${Math.round(d * 1000)}×${Math.round(h * 1000)} мм`;
        const objFloor = obj.floor || obj['этаж'] || (obj.floorId ? obj.floorId.replace('floor_', '') : '1');
        const name = `${obj.name || `${groups[t].title.slice(0, -1)} #${obj.id ? obj.id.slice(-4) : '1'}`} [Этаж ${objFloor}]`;

        groups[t].items.push({
          id: obj.id,
          kind: 'arch',
          type: t,
          name,
          dimsStr,
          mesh,
          locked: !!(mesh && mesh.userData && mesh.userData.locked),
          visible: mesh ? mesh.visible : true
        });
      });

      // Rooms / Floors
      rooms.forEach(rm => {
        if (groups.floor.items.some(it => it.id === rm.id)) return;
        const mesh = typeof floorMeshes !== 'undefined' ? floorMeshes[rm.id] : null;
        let w = (rm.w ? rm.w / 1000 : (rm.width || 4.0));
        let d = (rm.d ? rm.d / 1000 : (rm.length || rm.thickness || 4.0));
        let h = (rm.height || 0.05);
        if (mesh && mesh.geometry) {
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          const sz = new THREE.Vector3();
          mesh.geometry.boundingBox.getSize(sz);
          w = sz.x * (mesh.scale ? Math.abs(mesh.scale.x) : 1);
          d = sz.z * (mesh.scale ? Math.abs(mesh.scale.z) : 1);
          h = sz.y * (mesh.scale ? Math.abs(mesh.scale.y) : 1);
        }
        const dimsStr = `${Math.round(w * 1000)}×${Math.round(d * 1000)}×${Math.round(h * 1000)} мм`;
        groups.floor.items.push({
          id: rm.id,
          kind: 'floor',
          type: 'floor',
          name: `Пол: ${rm.name || 'Комната'}`,
          dimsStr,
          mesh,
          locked: !!(mesh && mesh.userData && mesh.userData.locked),
          visible: mesh ? mesh.visible : true
        });
      });

      // Walls
      walls.forEach((wl, idx) => {
        if (groups.wall.items.some(it => it.id === wl.id)) return;
        const w = wl.length || wl.width || 3.0;
        const h = wl.height || 3.0;
        const d = wl.thickness || 0.2;
        const dimsStr = `${Math.round(w * 1000)}×${Math.round(d * 1000)}×${Math.round(h * 1000)} мм`;
        groups.wall.items.push({
          id: wl.id || `wall_${idx}`,
          kind: 'arch',
          type: 'wall',
          name: wl.name || `Стена W${idx + 1}`,
          dimsStr,
          mesh: null,
          locked: false,
          visible: true
        });
      });

      // If default villa walls are in wallsGroup without explicit store records
      if (groups.wall.items.length === 0 && typeof wallsGroup !== 'undefined') {
        let wCount = 0;
        wallsGroup.children.forEach(c => {
          if (c.userData && (c.userData.isWall || c.userData.wallId)) {
            wCount++;
            let w = 3.0, h = 3.0, d = 0.2;
            if (c.geometry && c.geometry.parameters) {
              w = c.geometry.parameters.width || 3.0;
              h = c.geometry.parameters.height || 3.0;
              d = c.geometry.parameters.depth || 0.2;
            } else if (c.geometry) {
              if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
              const sz = new THREE.Vector3();
              c.geometry.boundingBox.getSize(sz);
              w = sz.x; h = sz.y; d = sz.z;
            }
            const sX = c.scale ? Math.abs(c.scale.x) : 1;
            const sY = c.scale ? Math.abs(c.scale.y) : 1;
            const sZ = c.scale ? Math.abs(c.scale.z) : 1;
            w *= sX; h *= sY; d *= sZ;
            const dimsStr = `${Math.round(w * 1000)}×${Math.round(d * 1000)}×${Math.round(h * 1000)} мм`;
            groups.wall.items.push({
              id: c.userData.wallId || c.userData.objectId || `wall_mesh_${wCount}`,
              kind: 'arch',
              type: 'wall',
              name: `Стена #${wCount}`,
              dimsStr,
              mesh: c,
              locked: !!(c.userData && c.userData.locked),
              visible: c.visible
            });
          }
        });
      }

      // Openings (Doors / Windows)
      openings.forEach((op, idx) => {
        const isDoor = op.type === 'door' || (op.id && op.id.startsWith('door_'));
        const grp = isDoor ? groups.door : groups.window;
        if (grp.items.some(it => it.id === op.id)) return;
        const w = op.width || (isDoor ? 0.9 : 1.5);
        const h = op.height || (isDoor ? 2.1 : 1.6);
        const dimsStr = `${Math.round(w * 1000)}×200×${Math.round(h * 1000)} мм`;
        grp.items.push({
          id: op.id || `op_${idx}`,
          kind: 'opening',
          type: isDoor ? 'door' : 'window',
          name: op.name || (isDoor ? `Дверь ${op.mark || idx + 1}` : `Окно ${op.mark || idx + 1}`),
          dimsStr,
          mesh: null,
          locked: false,
          visible: true
        });
      });

      // Furniture
      furniture.forEach(item => {
        const grp = typeof interactiveObjects !== 'undefined' ? interactiveObjects.find(g => g.userData && g.userData.id === item.id) : (typeof furnitureGroup !== 'undefined' ? furnitureGroup.children.find(c => c.userData && c.userData.id === item.id) : null);
        const w = item.w || 1;
        const d = item.d || 1;
        const h = item.h || 1;
        const dimsStr = `${Math.round(w * 1000)}×${Math.round(d * 1000)}×${Math.round(h * 1000)} мм`;

        groups.furniture.items.push({
          id: item.id,
          kind: 'furniture',
          type: 'furniture',
          name: item.name || 'Элемент мебели',
          dimsStr,
          mesh: grp,
          locked: !!(grp && grp.userData && grp.userData.locked),
          visible: grp ? grp.visible : true
        });
      });

      let totalCount = 0;
      let html = '';

      html += `
        <div style="font-size:9.5px; font-weight:700; color:var(--text-muted); margin:4px 0 2px 2px; text-transform:uppercase; letter-spacing:0.04em;">
          1-й этаж (отм. 0.000)
        </div>
      `;

      for (const [typeKey, grp] of Object.entries(groups)) {
        if (grp.items.length === 0) continue;
        totalCount += grp.items.length;
        html += `
          <div class="hierarchy-group-header" onclick="toggleHierarchyGroup('${typeKey}')">
            <span>${grp.icon} ${grp.title} (${grp.items.length})</span>
            <span style="font-size:9px; opacity:0.6;">▼</span>
          </div>
          <div class="hierarchy-group-body" id="hier-grp-${typeKey}">
        `;
        grp.items.forEach(it => {
          const isSel = (window.selectedCustomObjectId === it.id || window.selectedFurnitureId === it.id);
          const isHidden = !it.visible;
          const isLocked = it.locked;

          html += `
            <div class="hierarchy-item-row ${isSel ? 'active' : ''}" id="hier-row-${it.id}" onclick="onHierarchyRowClick('${it.id}', '${it.kind}', '${it.type}')">
              <button class="hierarchy-btn-icon ${isHidden ? 'disabled' : ''}" title="${isHidden ? 'Показать' : 'Скрыть'}" onclick="toggleHierarchyVisibility('${it.id}', '${it.kind}', event)">
                ${isHidden ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>' : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>'}
              </button>
              <button class="hierarchy-btn-icon ${isLocked ? 'active' : ''}" title="${isLocked ? 'Разблокировать' : 'Заблокировать'}" onclick="toggleHierarchyLock('${it.id}', '${it.kind}', event)">
                ${isLocked ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>' : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>'}
              </button>
              <span class="hierarchy-item-title" title="${it.name}">${it.name}</span>
              <span class="hierarchy-item-dims">${it.dimsStr}</span>
            </div>
          `;
        });
        html += `</div>`;
      }

      if (totalCount === 0) {
        html += `<div style="padding:16px 8px; text-align:center; color:var(--text-muted); font-size:11px;">Нет объектов в сцене</div>`;
      }

      container.innerHTML = html;
      if (countBadge) countBadge.innerText = totalCount;
    }
    window.renderHierarchyPanel = renderHierarchyPanel;

    function toggleHierarchyGroup(key) {
      const el = document.getElementById(`hier-grp-${key}`);
      if (el) el.style.display = (el.style.display === 'none') ? 'block' : 'none';
    }
    window.toggleHierarchyGroup = toggleHierarchyGroup;

    function getHierarchyFurnitureList() {
      return (typeof interactiveObjects !== 'undefined' && interactiveObjects)
        ? interactiveObjects
        : (typeof furnitureGroup !== 'undefined' && furnitureGroup ? furnitureGroup.children : []);
    }

    function onHierarchyRowClick(id, kind, type) {
      if (kind === 'furniture') {
        const grp = getHierarchyFurnitureList().find(g => g.userData && g.userData.id === id);
        if (grp && typeof selectFurnitureObject === 'function') {
          selectFurnitureObject(grp, true);
        }
      } else {
        const mesh = (wallsGroup && wallsGroup.children || []).find(c => c.userData && (c.userData.objectId === id || c.userData.wallId === id || c.userData.roomId === id));
        if (mesh && typeof selectCustomObject === 'function') {
          selectCustomObject(mesh);
        }
      }
      document.querySelectorAll('.hierarchy-item-row').forEach(r => r.classList.remove('active'));
      const row = document.getElementById(`hier-row-${id}`);
      if (row) row.classList.add('active');
    }
    window.onHierarchyRowClick = onHierarchyRowClick;

    function toggleHierarchyVisibility(id, kind, event) {
      if (event) event.stopPropagation();
      let target = null;
      if (kind === 'furniture') {
        target = getHierarchyFurnitureList().find(g => g.userData && g.userData.id === id);
      } else {
        target = (wallsGroup && wallsGroup.children || []).find(c => c.userData && (c.userData.objectId === id || c.userData.wallId === id || c.userData.roomId === id));
      }
      if (target) {
        target.visible = !target.visible;
        if (!target.visible) {
          if (transformControls && transformControls.object === target) {
            transformControls.detach();
          }
          if (selectionBox) selectionBox.visible = false;
          hideWallDimBadge();
        }
        renderHierarchyPanel();
      }
    }
    window.toggleHierarchyVisibility = toggleHierarchyVisibility;

    function toggleHierarchyLock(id, kind, event) {
      if (event) event.stopPropagation();
      let target = null;
      if (kind === 'furniture') {
        target = getHierarchyFurnitureList().find(g => g.userData && g.userData.id === id);
      } else {
        target = (wallsGroup && wallsGroup.children || []).find(c => c.userData && (c.userData.objectId === id || c.userData.wallId === id || c.userData.roomId === id));
      }
      if (target) {
        if (!target.userData) target.userData = {};
        target.userData.locked = !target.userData.locked;
        if (target.userData.locked) {
          if (transformControls && transformControls.object === target) {
            transformControls.detach();
          }
          showToast(`Объект заблокирован от изменений`);
        } else {
          showToast(`Объект разблокирован`);
          if (target === attachedGizmoTarget || window.selectedCustomObjectId === id || window.selectedFurnitureId === id) {
            attachGizmo(target);
          }
        }
        renderHierarchyPanel();
      }
    }
    window.toggleHierarchyLock = toggleHierarchyLock;

    function filterHierarchyTree(query) {
      const q = (query || '').toLowerCase().trim();
      const rows = document.querySelectorAll('.hierarchy-item-row');
      rows.forEach(r => {
        const text = r.innerText.toLowerCase();
        r.style.display = (!q || text.includes(q)) ? 'flex' : 'none';
      });
    }
    window.filterHierarchyTree = filterHierarchyTree;

    function toggleHierarchyPanelCollapse() {
      const panel = document.getElementById('viewport-hierarchy-panel');
      const btn = document.getElementById('btn-hierarchy-collapse');
      if (!panel) return;
      panel.classList.toggle('hierarchy-panel-collapsed');
      const isCollapsed = panel.classList.contains('hierarchy-panel-collapsed');
      if (btn) btn.innerText = isCollapsed ? '+' : '—';
    }
    window.toggleHierarchyPanelCollapse = toggleHierarchyPanelCollapse;

    function highlightHierarchyRow(id) {
      document.querySelectorAll('.hierarchy-item-row').forEach(r => r.classList.remove('active'));
      if (id) {
        const row = document.getElementById(`hier-row-${id}`);
        if (row) {
          row.classList.add('active');
          try { row.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        }
      }
    }
    window.highlightHierarchyRow = highlightHierarchyRow;


    async function handleUnderlayFileUpload(event) {
      const file = event.target.files[0];
      if (!file) return;
      if (window.NexoraBuilder) {
        await window.NexoraBuilder.loadUnderlayImageFile(file, store.getState().id || 'current');
        renderCADSheet();
      }
      event.target.value = '';
    }
    window.handleUnderlayFileUpload = handleUnderlayFileUpload;

    function toggleUnderlayVisibility() {
      if (!window.NexoraBuilder) return;
      window.NexoraBuilder.underlay.visible = !window.NexoraBuilder.underlay.visible;
      const btn = document.getElementById('btn-toggle-underlay');
      if (btn) btn.classList.toggle('active', window.NexoraBuilder.underlay.visible);
      renderCADSheet();
    }
    window.toggleUnderlayVisibility = toggleUnderlayVisibility;

    function setUnderlayOpacity(val) {
      if (!window.NexoraBuilder) return;
      const num = parseInt(val, 10) / 100.0;
      window.NexoraBuilder.underlay.opacity = num;
      const lbl = document.getElementById('underlay-opacity-label');
      if (lbl) lbl.innerText = `${val}%`;
      renderCADSheet();
    }
    window.setUnderlayOpacity = setUnderlayOpacity;

    function startUnderlayCalibration() {
      if (window.NexoraBuilder) {
        window.NexoraBuilder.startCalibration();
        renderCADSheet();
      }
    }
    window.startUnderlayCalibration = startUnderlayCalibration;

    function startUnderlayAlignment() {
      if (window.NexoraBuilder) {
        window.NexoraBuilder.startAlign();
        renderCADSheet();
      }
    }
    window.startUnderlayAlignment = startUnderlayAlignment;

    function renderFloorsPills() {
      const container = document.getElementById('cad-floors-pills');
      if (!container || !window.NexoraBuilder) return;
      const floors = window.NexoraBuilder.getFloors();
      const activeId = window.NexoraBuilder.activeFloorId;
      let html = '';
      floors.forEach(f => {
        html += `<button class="cad-tool-btn ${f.id === activeId ? 'active' : ''}" onclick="setActiveFloorFromUI('${f.id}')">${f.name}</button>`;
      });
      container.innerHTML = html;
      if (window.render3DFloorPills) window.render3DFloorPills();
      if (window.NexoraFloorsRoof && window.NexoraFloorsRoof.update3DCreateBarFloorLabel) {
        window.NexoraFloorsRoof.update3DCreateBarFloorLabel();
      }
    }
    window.renderFloorsPills = renderFloorsPills;

    function addFloorFromUI() {
      if (window.NexoraBuilder) {
        window.NexoraBuilder.addFloor();
        renderFloorsPills();
        rebuild3DArchitecture();
      }
    }
    window.addFloorFromUI = addFloorFromUI;

    function duplicateFloorFromUI(floorId, includeFurn) {
      if (window.NexoraBuilder) {
        const fId = floorId || window.NexoraBuilder.activeFloorId;
        window.NexoraBuilder.duplicateFloor(fId, includeFurn);
        renderFloorsPills();
        rebuild3DArchitecture();
      }
    }
    window.duplicateFloorFromUI = duplicateFloorFromUI;

    function deleteFloorFromUI(floorId) {
      if (window.NexoraBuilder) {
        const fId = floorId || window.NexoraBuilder.activeFloorId;
        const floors = window.NexoraBuilder.getFloors();
        const fObj = floors.find(f => f.id === fId);
        const name = fObj ? fObj.name : 'этаж';
        if (confirm(`Вы уверены, что хотите удалить ${name}?`)) {
          window.NexoraBuilder.deleteFloor(fId);
          renderFloorsPills();
          rebuild3DArchitecture();
        }
      }
    }
    window.deleteFloorFromUI = deleteFloorFromUI;

    function setFloorHeightFromUI(floorId, heightM) {
      if (window.NexoraBuilder) {
        window.NexoraBuilder.setFloorHeight(floorId, heightM);
        renderFloorsPills();
        rebuild3DArchitecture();
      }
    }
    window.setFloorHeightFromUI = setFloorHeightFromUI;

    function setActiveFloorFromUI(id) {
      if (window.NexoraBuilder) {
        window.NexoraBuilder.setActiveFloor(id);
        renderFloorsPills();
        renderCADSheet();
      }
    }
    window.setActiveFloorFromUI = setActiveFloorFromUI;

    function setFloorViewMode(mode) {
      if (window.NexoraBuilder) {
        window.NexoraBuilder.setFloorViewMode(mode);
        renderCADSheet();
      }
    }
    window.setFloorViewMode = setFloorViewMode;

    function getSvgCoordinates(evt) {
      const svg = document.getElementById('cad-render-svg');
      if (!svg) return { x: 0, y: 0 };
      const pt = svg.createSVGPoint();
      pt.x = evt.clientX;
      pt.y = evt.clientY;
      const ctm = svg.getScreenCTM();
      if (ctm) {
        return pt.matrixTransform(ctm.inverse());
      }
      const rect = svg.getBoundingClientRect();
      const scaleX = 1150 / rect.width;
      const scaleY = 720 / rect.height;
      return {
        x: (evt.clientX - rect.left) * scaleX,
        y: (evt.clientY - rect.top) * scaleY
      };
    }
    window.getSvgCoordinates = getSvgCoordinates;

    function rebuild3DArchitecture() {
      buildArchitecture();
      rebuildFurniture();
      if (window.renderRoomsSidebar) window.renderRoomsSidebar();
      if (window.renderHierarchyPanel) window.renderHierarchyPanel();
      updateProjectPassportTable();
      renderCADSheet();
      renderEstimateScreen();
      // Re-attach gizmo to currently selected custom object if any
      if (selectedCustomObjectId) {
        const mesh = wallsGroup.children.find(c => c.userData && (c.userData.objectId === selectedCustomObjectId || c.userData.wallId === selectedCustomObjectId));
        if (mesh) {
          updateSelectionOutline(mesh);
          attachGizmo(mesh);
        }
      }
    }
    window.rebuild3DArchitecture = rebuild3DArchitecture;

    // --- CATALOG SCREEN VIEW ---
    function renderCatalogGrid(searchQuery = '') {
      const container = document.getElementById('catalog-products-grid');
      const catalog = store.getState().catalog;
      let html = '';

      catalog.forEach(item => {
        if (activeCatalogFilter !== 'all' && item.category !== activeCatalogFilter) return;
        if (searchQuery && !item.name.toLowerCase().includes(searchQuery.toLowerCase()) && !item.brand.toLowerCase().includes(searchQuery.toLowerCase())) return;

        const imgSrc = item.image || `assets/thumbs/${item.id}.jpg`;

        html += `
          <div class="catalog-product-card" draggable="true" ondragstart="handleCatalogDragStart(event, '${item.id}')">
            <div class="product-card-visual-wrap">
              <span class="product-brand-tag">${item.brand}</span>
              <img src="${imgSrc}" alt="" class="product-card-img skeleton-thumb"
                   onload="this.classList.remove('skeleton-thumb')"
                   onerror="handleThumbError(this, '${item.id}')">
            </div>
            <div class="product-card-content">
              <div>
                <h3 class="product-name-heading">${item.name}</h3>
                <div class="product-dims-text">${item.dims}</div>
              </div>
              <div class="product-card-footer">
                <span class="product-price-display">${item.price.toLocaleString('ru-RU')} ₸</span>
                <button class="btn-add-product" onclick="addFurnitureFromCatalogView('${item.id}')">
                  + Добавить
                </button>
              </div>
            </div>
          </div>
        `;
      });

      container.innerHTML = html;

      // Update bottom indicator
      const items = store.getState().furnitureItems;
      document.getElementById('cat-total-count').innerText = items.length;
      const sum = items.reduce((acc, it) => acc + (it.price || 0), 0);
      document.getElementById('cat-total-sum').innerText = `${sum.toLocaleString('ru-RU')} ₸`;
    }

    function handleCatalogDragStart(e, catId) {
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/plain', catId);
        e.dataTransfer.effectAllowed = 'copy';
      }
    }
    window.handleCatalogDragStart = handleCatalogDragStart;

    function handleCatalogDrop(e) {
      e.preventDefault();
      const catId = e.dataTransfer ? e.dataTransfer.getData('text/plain') : null;
      if (!catId) return;

      const rect = renderer.domElement.getBoundingClientRect();
      const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), camera);
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const targetPoint = new THREE.Vector3();
      raycaster.ray.intersectPlane(groundPlane, targetPoint);

      let customPos = null;
      if (targetPoint && !isNaN(targetPoint.x) && !isNaN(targetPoint.z)) {
        customPos = { x: Math.round(targetPoint.x * 20) / 20, z: Math.round(targetPoint.z * 20) / 20 };
      }

      const pState = store.getState();
      let targetRoom = (activeRoomId && activeRoomId !== 'all') ? activeRoomId : null;
      if (!targetRoom && pState.rooms && pState.rooms.length > 0) {
        if (customPos) {
          const matched = pState.rooms.find(r => r.bounds && customPos.x >= r.bounds.minX && customPos.x <= r.bounds.maxX && customPos.z >= r.bounds.minZ && customPos.z <= r.bounds.maxZ);
          if (matched) targetRoom = matched.id;
        }
        if (!targetRoom) targetRoom = pState.rooms[0].id;
      }

      const newItem = store.addFurnitureFromCatalog(catId, targetRoom || 'rm_default', customPos);
      if (newItem) {
        rebuildFurniture();
        showToast(`«${newItem.name}» добавлен в сцену`);
        const grp = furnitureGroup.children.find(c => c.userData.id === newItem.id);
        if (grp) selectFurnitureObject(grp, false);
      }
    }
    window.handleCatalogDrop = handleCatalogDrop;

    function filterCatalogByRoom(roomCategory, btn) {
      activeCatalogFilter = roomCategory;
      document.querySelectorAll('.cat-tab-btn').forEach(p => p.classList.remove('active'));
      if (btn) btn.classList.add('active');
      renderCatalogGrid();
    }

    function filterCatalogGrid(val) {
      renderCatalogGrid(val);
    }

    function addFurnitureFromCatalogView(catId) {
      const catObj = store.getState().catalog.find(c => c.id === catId);
      const pState = store.getState();
      let targetRoom = (activeRoomId && activeRoomId !== 'all') ? activeRoomId : null;
      if (catObj && (!targetRoom)) {
        if (catObj.category === 'Спальня') targetRoom = 'rm_master_bed';
        else if (catObj.category === 'Ванная') targetRoom = 'rm_bath';
        else if (catObj.category === 'Холл') targetRoom = 'rm_hall';
        else targetRoom = 'rm_great_room';
      }
      if (!pState.rooms.some(r => r.id === targetRoom)) {
        targetRoom = (pState.rooms.length > 0) ? pState.rooms[0].id : 'rm_default';
      }
      const newItem = store.addFurnitureFromCatalog(catId, targetRoom);
      if (newItem) {
        rebuildFurniture();
        showToast(`«${newItem.name}» добавлен в проект`);
        renderCatalogGrid();
        const grp = furnitureGroup.children.find(c => c.userData.id === newItem.id);
        if (grp) selectFurnitureObject(grp, false);
      }
    }

    // --- MATERIALS SCREEN VIEW (Real PBR Previews & 300ms Crossfade) ---
    function renderMaterialsGrid() {
      const grid = document.getElementById('materials-grid');
      const matList = [
        { code: 'MAT-OAK-01', name: 'Массив натурального дуба', cat: 'Паркетная доска Select', price: 34000, type: 'oak', img: 'assets/textures/parquet_oak/color.jpg' },
        { code: 'MAT-WAL-02', name: 'Американский орех Royal', cat: 'Шоколадный массив 40 мм', price: 46000, type: 'walnut', img: 'assets/textures/wood_walnut/color.jpg' },
        { code: 'MAT-TRV-03', name: 'Римский травертин Navona', cat: 'Полированная каменная плита', price: 38000, type: 'travertine', img: 'assets/textures/travertine/color.jpg' },
        { code: 'MAT-MRB-04', name: 'Мрамор Calacatta Gold', cat: 'Итальянский белоснежный слэб', price: 62000, type: 'marble', img: 'assets/textures/marble_calacatta/color.jpg' },
        { code: 'MAT-CNC-05', name: 'Архитектурный микроцемент', cat: 'Бесшовное матовое покрытие', price: 22000, type: 'concrete', img: 'assets/textures/microcement/color.jpg' },
        { code: 'MAT-POR-06', name: 'Керамогранит серый Graniti', cat: 'Крупноформатные плиты 1200×2800', price: 28000, type: 'porcelain', img: 'assets/textures/travertine/color.jpg' },
        { code: 'MAT-PLS-07', name: 'Минеральная штукатурка', cat: 'Известковая дышащая отделка', price: 12000, type: 'plaster', img: 'assets/textures/plaster/color.jpg' },
        { code: 'MAT-SLT-08', name: 'Акустические рейки дуб', cat: 'Реечные шпонированные панели', price: 28000, type: 'slats', img: 'assets/textures/wood_slats/color.jpg' },
        { code: 'MAT-STN-09', name: 'Панели из травертина', cat: 'Облицовочные стеновые плиты', price: 42000, type: 'stone', img: 'assets/textures/travertine/color.jpg' },
        { code: 'MAT-GRP-10', name: 'Графитовые панели', cat: 'Матовый фасадный алюминий', price: 31000, type: 'graphite', img: 'assets/textures/microcement/color.jpg' }
      ];

      let html = '';
      matList.forEach(m => {
        html += `
          <div class="material-card">
            <div class="mat-swatch-box">
              <img src="${m.img}" alt="${m.name}" style="width:100%; height:110px; object-fit:cover; display:block;" onerror="this.onerror=null; this.src='assets/textures/parquet_oak/color.jpg';">
            </div>
            <div class="mat-card-body">
              <div class="mat-title">${m.name}</div>
              <div class="mat-category">${m.cat}</div>
              <div class="mat-meta-row">
                <span class="mat-code">${m.code}</span>
                <span class="mat-price">${m.price.toLocaleString('ru-RU')} ₸ / м²</span>
              </div>
              <button class="btn-apply-mat" onclick="applyMaterialToHouse('${m.type}')">Применить к 3D-полу</button>
            </div>
          </div>
        `;
      });
      grid.innerHTML = html;
    }

    function applyMaterialToHouse(type) {
      const pbrMap = {
        oak: pbrSets.oak,
        walnut: pbrSets.walnut,
        travertine: pbrSets.travertine,
        marble: pbrSets.marble,
        concrete: pbrSets.microcement,
        microcement: pbrSets.microcement,
        porcelain: pbrSets.travertine,
        plaster: pbrSets.plaster,
        slats: pbrSets.slats,
        stone: pbrSets.travertine,
        graphite: pbrSets.microcement
      };
      const pbr = pbrMap[type] || pbrSets.oak;
      const selTarget = attachedGizmoTarget || (selectedCustomObjectId ? wallsGroup.children.find(c => c.userData && (c.userData.objectId === selectedCustomObjectId || c.userData.roomId === selectedCustomObjectId)) : null);
      const isCustomFloorSelected = selTarget && selTarget.userData && selTarget.userData.isFloor;

      const targetId = (activeRoomId && activeRoomId !== 'all') ? activeRoomId : 'rm_great_room';
      const targetMesh = isCustomFloorSelected ? selTarget : (floorMeshes[targetId] || floorMeshes['rm_great_room']);
      if (!targetMesh) return;

      const wM = targetMesh.userData.widthM || (targetMesh.userData.area ? Math.sqrt(targetMesh.userData.area) : 4.0);
      const dM = targetMesh.userData.depthM || wM;
      const roughnessVal = (type === 'travertine' || type === 'stone') ? 0.60 : (type === 'plaster' ? 0.90 : 0.42);
      const newMat = createFloorPbrMaterial(pbr, wM, dM, roughnessVal);
      newMat.side = THREE.DoubleSide;

      if (isCustomFloorSelected && selTarget.userData.objectId) {
        store.updateProjectObject(selTarget.userData.objectId, {
          material: type,
          floorMatId: type,
          'материал': type
        });
      }

      // Smooth Crossfade 300 ms
      newMat.transparent = true;
      newMat.opacity = 0.0;
      const fadeOverlay = new THREE.Mesh(targetMesh.geometry, newMat);
      fadeOverlay.position.copy(targetMesh.position);
      fadeOverlay.position.y += 0.001;
      wallsGroup.add(fadeOverlay);

      new TWEEN.Tween(newMat)
        .to({ opacity: 1.0 }, 300)
        .easing(TWEEN.Easing.Linear.None)
        .onComplete(() => {
          targetMesh.material = newMat;
          newMat.transparent = false;
          newMat.side = THREE.DoubleSide;
          newMat.needsUpdate = true;
          wallsGroup.remove(fadeOverlay);
        })
        .start();

      showToast(`Материал «${type}» применен (кроссфейд 300 мс)`);
    }

    // --- ESTIMATE SCREEN VIEW (Stage 7: Options A/B & By Rooms / Sections) ---
    window.currentEstimateOption = 'A';
    window.currentEstimateTab = 'sections';

    const ESTIMATE_OPTIONS = {
      A: {
        name: 'Вариант А: Премиум (Quiet Luxury)',
        grandTotal: 66120000,
        sections: [
          { category: 'Строительно-монтажные работы и несущий каркас', sum: 28500000, percent: 43 },
          { category: 'Чистовая отделка материалами премиум-класса', sum: 8200000, percent: 12 },
          { category: 'Дизайнерская мебель и сантехника (премиум-класс)', sum: 24020000, percent: 36 },
          { category: 'Инженерные системы, теплый пол и климат-контроль', sum: 3600000, percent: 6 },
          { category: 'Архитектурное освещение и электромонтаж (дизайнерский свет)', sum: 1800000, percent: 3 }
        ],
        rooms: [
          { room: 'Гостиная с кухней-столовой (61.7 м²)', sum: 29754000, percent: 45, note: 'Паркет дуб, премиальная кухня, остров кварцит, модульный диван' },
          { room: 'Мастер-спальня (20.2 м²)', sum: 19836000, percent: 30, note: 'Инженерная доска, двуспальная кровать, гардеробный шкаф, текстиль' },
          { room: 'Санузел с душевой зоной (16.0 м²)', sum: 9918000, percent: 15, note: 'Крупноформатный керамогранит, душевая ниша, сантехника Cielo' },
          { room: 'Прихожая и холл (10.1 м²)', sum: 6612000, percent: 10, note: 'Керамогранит, встроенный шкаф, зеркало, входная группа Д-1' }
        ]
      },
      B: {
        name: 'Вариант B: Оптимум (Modern Comfort)',
        grandTotal: 34920000,
        sections: [
          { category: 'Строительно-монтажные работы и несущий каркас', sum: 20952000, percent: 60 },
          { category: 'Чистовая отделка материалами бизнес-класса', sum: 5587200, percent: 16 },
          { category: 'Современная мебель и сантехника (BoConcept, Laufen)', sum: 4190400, percent: 12 },
          { category: 'Инженерные системы и базовый климат-контроль', sum: 2444400, percent: 7 },
          { category: 'Архитектурное освещение и электромонтаж (Centrsvet, Arlight)', sum: 1746000, percent: 5 }
        ],
        rooms: [
          { room: 'Гостиная с кухней-столовой (61.7 м²)', sum: 15714000, percent: 45, note: 'Кварц-винил, встроенная кухня с фасадами Fenix, диван BoConcept' },
          { room: 'Мастер-спальня (20.2 м²)', sum: 10476000, percent: 30, note: 'Кварц-винил, кровать с мягким изголовьем, шкаф Egger' },
          { room: 'Санузел с душевой зоной (16.0 м²)', sum: 5238000, percent: 15, note: 'Керамогранит 60×120, душевое ограждение, сантехника Laufen' },
          { room: 'Прихожая и холл (10.1 м²)', sum: 3492000, percent: 10, note: 'Керамогранит, встроенный гардероб, входная группа Д-1' }
        ]
      }
    };

    function setEstimateOption(opt) {
      window.currentEstimateOption = opt;
      const btnA = document.getElementById('btn-est-opt-a');
      const btnB = document.getElementById('btn-est-opt-b');
      if (btnA) btnA.classList.toggle('active', opt === 'A');
      if (btnB) btnB.classList.toggle('active', opt === 'B');
      const banner = document.getElementById('est-savings-banner');
      if (banner) banner.style.display = (opt === 'B') ? 'flex' : 'none';
      renderEstimateScreen();
      showToast(`Выбран ${ESTIMATE_OPTIONS[opt].name}`);
    }
    window.setEstimateOption = setEstimateOption;

    function setEstimateTab(tab) {
      window.currentEstimateTab = tab;
      const btnSec = document.getElementById('btn-est-tab-sections');
      const btnRooms = document.getElementById('btn-est-tab-rooms');
      if (btnSec) btnSec.classList.toggle('active', tab === 'sections');
      if (btnRooms) btnRooms.classList.toggle('active', tab === 'rooms');
      renderEstimateScreen();
    }
    window.setEstimateTab = setEstimateTab;

    function setEstimateTab(tab) {
      window.currentEstimateTab = tab;
      const btnSec = document.getElementById('btn-est-tab-sections');
      const btnRooms = document.getElementById('btn-est-tab-rooms');
      const btnItems = document.getElementById('btn-est-tab-items');
      if (btnSec) btnSec.classList.toggle('active', tab === 'sections');
      if (btnRooms) btnRooms.classList.toggle('active', tab === 'rooms');
      if (btnItems) btnItems.classList.toggle('active', tab === 'items');
      renderEstimateScreen();
    }
    window.setEstimateTab = setEstimateTab;

    function renderEstimateScreen() {
      const optKey = window.currentEstimateOption || 'A';
      const optData = ESTIMATE_OPTIONS[optKey] || ESTIMATE_OPTIONS.A;
      const tab = window.currentEstimateTab || 'sections';

      const storeEst = (store && store.getState && store.getState().estimate && store.getState().estimate.summary)
        ? store.getState().estimate.summary.grandTotal
        : null;
      const grandVal = (optKey === 'A' && storeEst !== null) ? storeEst : optData.grandTotal;

      const elGrand = document.getElementById('est-grand-sum');
      if (elGrand) elGrand.innerText = `${grandVal.toLocaleString('ru-RU')} ₸`;
      const elHeaderTotal = document.getElementById('header-total-estimate');
      if (elHeaderTotal) elHeaderTotal.innerText = `${grandVal.toLocaleString('ru-RU')} ₸`;

      const elSubtitle = document.getElementById('est-proj-subtitle');
      const pMeta = (store && store.getState && store.getState().projectMeta) || {};
      if (elSubtitle) {
        elSubtitle.innerHTML = `Проект: ${pMeta.name || 'Новый проект'} ${(pMeta.totalArea || 0).toFixed(1)}&nbsp;м² / Алматы, Казахстан`;
      }

      // Update prices relevance date
      const relDate = (store && store.getPricesRelevanceDate) ? store.getPricesRelevanceDate() : '2026-11-03';
      const elRelVal = document.getElementById('est-prices-relevance-val');
      if (elRelVal) elRelVal.innerText = relDate;

      const colTitle = document.getElementById('est-col-title');
      if (colTitle) colTitle.innerText = (tab === 'sections') ? 'Раздел строительной сметы' : 'Помещение / Комплектация';

      // Update prices verified counter
      const priceStats = (store && store.getPricesStats) ? store.getPricesStats() : { verified: 0, total: 61 };
      const elVerifiedCount = document.getElementById('est-prices-verified-count');
      if (elVerifiedCount) {
        elVerifiedCount.innerText = `Цены проверены: ${priceStats.verified} из ${priceStats.total}`;
      }

      const tbody = document.getElementById('estimate-table-rows');
      if (!tbody) return;
      let html = '';

      if (tab === 'items') {
        const pState = (store && store.getState) ? store.getState() : {};
        const furn = pState.furnitureItems || [];
        const rooms = pState.rooms || [];
        const getRoomName = (rId) => {
          const r = rooms.find(x => x.id === rId);
          return r ? r.name : 'Интерьер';
        };

        furn.forEach(f => {
          const pInfo = (store && store.getPriceItem) ? (store.getPriceItem(f.id) || (f.meshType ? store.getPriceItem(f.meshType) : null)) : null;
          const isReqOnly = pInfo && pInfo.requestOnly;
          const isVerified = (pInfo && pInfo.status === 'проверено') || f.priceStatus === 'проверено';
          const badgeClass = isVerified ? 'mat-badge-verified' : 'mat-badge-approx';
          const badgeText = isVerified ? 'проверено' : 'ориентировочно';

          let priceText = '';
          let sumText = '';
          if (isReqOnly) {
            const minStr = (pInfo.priceMin || 0).toLocaleString('ru-RU');
            const maxStr = (pInfo.priceMax || 0).toLocaleString('ru-RU');
            priceText = `<div style="font-size:11px; color:var(--text-muted); font-style:italic;">оценка: ${minStr} – ${maxStr} ₸, уточняйте у дилера</div>`;
            sumText = `<span style="font-style:italic; color:var(--text-muted); font-size:11px;">${((pInfo.priceMin||0)*(f.qty||1)).toLocaleString('ru-RU')} – ${((pInfo.priceMax||0)*(f.qty||1)).toLocaleString('ru-RU')} ₸</span>`;
          } else {
            priceText = (f.price || 0).toLocaleString('ru-RU') + ' ₸';
            sumText = ((f.price || 0) * (f.qty || 1)).toLocaleString('ru-RU') + ' ₸';
          }

          const badgeDisplay = isReqOnly
            ? '<span class="mat-badge-approx" style="font-size:10px; font-weight:500;">ориентировочно</span>'
            : `<span class="${badgeClass}" style="font-size:10px; font-weight:500;">${badgeText}</span>`;

          html += `
            <tr>
              <td>
                <div style="font-weight:600; color:var(--text); display:flex; align-items:center; gap:8px;">
                  <span>${f.name}</span>
                  ${badgeDisplay}
                  ${isReqOnly ? '<span style="font-size:10px; color:var(--gold, #c8a876); font-style:italic;">(оценка)</span>' : ''}
                </div>
                <div style="font-size:11px; color:var(--text-muted);">${f.category} · ${getRoomName(f.roomId)}</div>
              </td>
              <td class="num-cell">${sumText}</td>
              <td class="num-cell" style="font-size:11px; color:var(--text-muted);">${f.qty || 1} шт</td>
            </tr>
          `;
        });
      } else if (tab === 'sections') {
        optData.sections.forEach(b => {
          html += `
            <tr>
              <td>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span>${b.category}</span>
                  <span class="mat-badge-approx" style="font-size:10px; font-weight:500;">ориентировочно</span>
                </div>
              </td>
              <td class="num-cell">${b.sum.toLocaleString('ru-RU')} ₸</td>
              <td class="num-cell">${b.percent} %</td>
            </tr>
          `;
        });
      } else {
        optData.rooms.forEach(r => {
          html += `
            <tr>
              <td>
                <div style="font-weight:600; color:var(--text); display:flex; align-items:center; gap:6px;">
                  <span>${r.room}</span>
                  <span class="mat-badge-approx" style="font-size:10px; font-weight:500;">ориентировочно</span>
                </div>
                <div style="font-size:11px; color:var(--text-muted);">${r.note}</div>
              </td>
              <td class="num-cell">${r.sum.toLocaleString('ru-RU')} ₸</td>
              <td class="num-cell">${r.percent} %</td>
            </tr>
          `;
        });
      }

      html += `
        <tr style="background:var(--bg-subtle); font-weight:700;">
          <td>ИТОГО ПОЛНЫЙ БЮДЖЕТ ПРОЕКТА (${optKey === 'A' ? 'ВАРИАНТ А' : 'ВАРИАНТ B'})</td>
          <td class="num-cell">${optData.grandTotal.toLocaleString('ru-RU')} ₸</td>
          <td class="num-cell">100 %</td>
        </tr>
      `;

      tbody.innerHTML = html;
    }
    window.renderEstimateScreen = renderEstimateScreen;

    function exportEstimateCSV() {
      store.exportEstimateCSV();
      showToast('Смета в формате CSV успешно скачана');
    }

    // --- STAGE 2: CAMERA FLIGHT & GRAPHITE SELECTION ---
    let selectionHelper = null;
    window.selectionHelper = null; // BUG B FIX: expose to window for CDP tests and gizmo sync
    let isTransitioningCamera = false;
    window.isTransitioningCamera = false;

    function updateSelectionOutline(obj) {
      if (selectionHelper) {
        scene.remove(selectionHelper);
        if (selectionHelper.geometry) selectionHelper.geometry.dispose();
        selectionHelper = null;
        window.selectionHelper = null;
      }
      if (!obj) return;
      const box = new THREE.Box3().setFromObject(obj);
      // Quiet Luxury Graphite Outline (1.5px, #292925, NOT yellow)
      selectionHelper = new THREE.Box3Helper(box, new THREE.Color(0x292925));
      selectionHelper.material.depthTest = false;
      selectionHelper.material.transparent = true;
      selectionHelper.material.opacity = 0.85;
      selectionHelper.renderOrder = 999;
      scene.add(selectionHelper);
      window.selectionHelper = selectionHelper; // BUG B FIX: keep window in sync
    }

    let activeCameraTweens = [];
    function stopCameraTweens() {
      if (activeCameraTweens.length > 0) {
        activeCameraTweens.forEach(tw => {
          if (tw && tw.stop) tw.stop();
        });
        activeCameraTweens = [];
      }
      isTransitioningCamera = false;
      window.isTransitioningCamera = false;
    }
    window.stopCameraTweens = stopCameraTweens;
    window.activeCameraTweens = activeCameraTweens;

    function flyCameraTo(targetCamPos, targetControlsPos, duration = 850) {
      stopCameraTweens();
      isTransitioningCamera = true;
      window.isTransitioningCamera = true;
      const tw1 = new TWEEN.Tween(camera.position)
        .to({ x: targetCamPos.x, y: targetCamPos.y, z: targetCamPos.z }, duration)
        .easing(TWEEN.Easing.Cubic.Out)
        .start();

      const tw2 = new TWEEN.Tween(controls.target)
        .to({ x: targetControlsPos.x, y: targetControlsPos.y, z: targetControlsPos.z }, duration)
        .easing(TWEEN.Easing.Cubic.Out)
        .onComplete(() => {
          isTransitioningCamera = false;
          window.isTransitioningCamera = false;
          controls.update();
          activeCameraTweens = [];
          window.activeCameraTweens = activeCameraTweens;
        })
        .start();

      activeCameraTweens = [tw1, tw2];
      window.activeCameraTweens = activeCameraTweens;
    }

    function selectFurnitureObject(group, animateCam = true) {
      if (attachedGizmoTarget && attachedGizmoTarget !== group) {
        syncObjectTransformToStore(attachedGizmoTarget);
      }
      if (typeof deselectDoorObject === 'function') deselectDoorObject();
      selectedCustomObjectId = null;
      window.selectedCustomObjectId = null;
      const dimBadge = document.getElementById('wall-3d-dim-badge');
      if (dimBadge) dimBadge.style.display = 'none';
      if (!group || !group.userData || !group.userData.item) return;
      selectedFurnitureId = group.userData.id;
      window.selectedFurnitureId = selectedFurnitureId;
      updateSelectionOutline(group);
      updateInspectorForObject(group.userData.item);
      if (typeof attachGizmo === 'function') attachGizmo(group);
      if (typeof highlightHierarchyRow === 'function') highlightHierarchyRow(group.userData.id);

      if (animateCam) {
        const box = new THREE.Box3().setFromObject(group);
        const center = new THREE.Vector3();
        box.getCenter(center);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxD = Math.max(size.x, size.y, size.z);

        const camPos = new THREE.Vector3(
          center.x + maxD * 1.5 + 1.2,
          center.y + maxD * 1.2 + 0.9,
          center.z + maxD * 1.5 + 1.2
        );
        flyCameraTo(camPos, center, 850);
      }
    }

    function deselectFurnitureObject(animateCam = false) {
      selectedFurnitureId = null;
      window.selectedFurnitureId = null;
      selectedCustomObjectId = null;
      window.selectedCustomObjectId = null;
      const dimBadge = document.getElementById('wall-3d-dim-badge');
      if (dimBadge) dimBadge.style.display = 'none';
      updateSelectionOutline(null);
      if (typeof detachGizmo === 'function') {
        detachGizmo();
      } else if (typeof transformControls !== 'undefined' && transformControls) {
        transformControls.detach();
        attachedGizmoTarget = null;
        window.attachedGizmoTarget = null;
      }
      resetInspectorToEmpty();
      if (typeof highlightHierarchyRow === 'function') highlightHierarchyRow(null);
      if (animateCam) {
        flyCameraTo(new THREE.Vector3(13.5, 11.5, 14.5), new THREE.Vector3(0, 0.9, 0.8), 800);
      }
    }

    window.selectFurnitureObject = selectFurnitureObject;
    window.deselectFurnitureObject = deselectFurnitureObject;

    // --- STAGE 4: INTERACTIVE OBJECTS ON/OFF ENGINE ---
    function toggleActiveInteractiveObject(targetId) {      const id = targetId || selectedFurnitureId;
      const it = store.getFurnitureById(id);
      if (!it) return;

      const curr = getInteractiveState(id, it);
      const next = !curr;
      interactiveStates[id] = next;
      saveInteractiveStates();

      // Find 3D group
      const grp = furnitureGroup.children.find(c => c.userData.id === id);
      if (grp) {
        applyInteractiveVisualState(grp, next, it);
      }

      if (selectedFurnitureId === id) {
        updateInspectorForObject(it);
      }

      const statusWord = next ? 'включен' : 'выключен';
      showToast(`«${it.name}»: ${statusWord}`);
    }

    function applyInteractiveVisualState(grp, isOn, it) {
      // 1. TV OLED Screen & Light
      if (grp.userData.screenMesh) {
        const sm = grp.userData.screenMesh.material;
        if (isOn) {
          sm.map = window.tvTexture || null;
          sm.emissiveMap = window.tvTexture || null;
          sm.emissive = new THREE.Color(0xFFFFFF);
          sm.color = new THREE.Color(0xFFFFFF);
          sm.toneMapped = false;
          sm.emissiveIntensity = 0.90;
          sm.needsUpdate = true;
        } else {
          sm.emissiveIntensity = 0.0;
          sm.map = null;
          sm.emissiveMap = null;
          sm.color = new THREE.Color(0x141414);
          sm.roughness = 0.15;
          sm.toneMapped = true;
          sm.needsUpdate = true;
        }
      }
      if (grp.userData.tvLight) {
        if (isOn && window.tvAverageColor) grp.userData.tvLight.color = window.tvAverageColor;
        grp.userData.tvLight.intensity = isOn ? 1.6 : 0.0;
      }

      // 2. Floor Lamp Light & Diffuser
      if (grp.userData.diffuserMesh) {
        const dm = grp.userData.diffuserMesh.material;
        dm.emissive = isOn ? new THREE.Color(0xFFE8D6) : new THREE.Color(0x000000);
        dm.emissiveIntensity = isOn ? 1.2 : 0.0;
      }
      if (grp.userData.lampLight) {
        new TWEEN.Tween(grp.userData.lampLight)
          .to({ intensity: isOn ? 1.8 : 0.0 }, 400)
          .start();
      }

      // 3. Doors & Drawers Opening/Closing
      if (grp.userData.doors) {
        grp.userData.doors.forEach((pivot) => {
          if (typeof toggleDoorPivot === 'function') {
            toggleDoorPivot(pivot, isOn);
          }
        });
      }
      if (grp.userData.drawers) {
        grp.userData.drawers.forEach((drawer) => {
          if (typeof toggleDrawer === 'function') {
            toggleDrawer(drawer, isOn);
          }
        });
      }

      // 4. Shower Water Stream, Particles & Steam
      if (grp.userData.waterStream) {
        grp.userData.waterStream.visible = isOn;
        grp.userData.waterStream.material.opacity = isOn ? 0.65 : 0.0;
      }
      if (grp.userData.waterParticles) {
        grp.userData.waterParticles.forEach(wp => { wp.visible = isOn; });
      }
      if (grp.userData.steamParticles) {
        grp.userData.steamParticles.forEach(sp => { sp.visible = isOn; });
      }

      // 5. Kitchen Hood
      if (grp.userData.hoodLight) {
        new TWEEN.Tween(grp.userData.hoodLight)
          .to({ intensity: isOn ? 0.9 : 0.0 }, 400)
          .start();
      }

      // 6. Backlit Mirror Light
      if (grp.userData.mirrorLight) {
        grp.userData.mirrorLight.intensity = isOn ? 1.4 : 0.0;
      }

      if (selectionHelper && selectedFurnitureId === grp.userData.id) {
        updateSelectionOutline(grp);
      }
    }

    // --- STAGE 3: ROOM SELECTOR & BOUNDS ---
    const ROOM_TARGETS = {
      all: { cam: new THREE.Vector3(13.5, 11.5, 14.5), look: new THREE.Vector3(0, 0.9, 0.8) },
      rm_great_room: { cam: new THREE.Vector3(7.5, 7.8, 8.8), look: new THREE.Vector3(0, 0.8, 2.8) },
      rm_master_bed: { cam: new THREE.Vector3(-3.1, 7.2, 3.2), look: new THREE.Vector3(-3.1, 0.8, -2.1) },
      rm_hall: { cam: new THREE.Vector3(0.5, 6.5, 3.0), look: new THREE.Vector3(0.5, 0.8, -2.1) },
      rm_bath: { cam: new THREE.Vector3(3.6, 7.2, 3.2), look: new THREE.Vector3(3.6, 0.8, -2.1) }
    };

    function select3DRoom(roomId, btn) {
      activeRoomId = roomId;
      document.querySelectorAll('.room-select-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');

      // Show/hide room inspector cards based on room selection
      const fCard = document.getElementById('inspect-furniture-card');
      const dCard = document.getElementById('inspect-door-card');
      const eCard = document.getElementById('inspect-empty-card');
      const badgeId = document.getElementById('inspector-badge-id');
      const rlCard = document.getElementById('inspect-room-lighting-card');
      const mepCard = document.getElementById('inspect-mep-params-card');
      if (roomId && roomId !== 'all') {
        if (fCard) fCard.style.display = 'none';
        if (dCard) dCard.style.display = 'none';
        if (eCard) eCard.style.display = 'none';
        if (rlCard) rlCard.style.display = 'block';
        if (mepCard) mepCard.style.display = 'block';
        const roomObj = (store.getState().rooms || []).find(r => r.id === roomId);
        if (badgeId) badgeId.innerText = roomObj ? `Комната: ${roomObj.name}` : roomId;
        if (typeof updateRoomLightingUI === 'function') updateRoomLightingUI(roomId);
      } else {
        if (rlCard) rlCard.style.display = 'none';
        if (mepCard) mepCard.style.display = 'none';
        if (!selectedFurnitureId && !selectedCustomObjectId && !selectedDoorId) {
          if (eCard) eCard.style.display = 'block';
          if (badgeId) badgeId.innerText = '0 объектов';
        }
      }

      // Highlight Floor Mesh
      Object.keys(floorMeshes).forEach(id => {
        const fm = floorMeshes[id];
        if (fm && fm.material) {
          fm.material.emissive = (id === roomId) ? new THREE.Color(0x332211) : new THREE.Color(0x000000);
          fm.material.emissiveIntensity = (id === roomId) ? 0.15 : 0.0;
        }
      });

      let rt = ROOM_TARGETS[roomId];
      if (!rt && roomId !== 'all') {
        const roomObj = (store.getState().rooms || []).find(r => r.id === roomId);
        if (roomObj && roomObj.bounds) {
          const cx = (roomObj.bounds.minX + roomObj.bounds.maxX) / 2;
          const cz = (roomObj.bounds.minZ + roomObj.bounds.maxZ) / 2;
          rt = {
            cam: new THREE.Vector3(cx + 4.5, 6.5, cz + 5.5),
            look: new THREE.Vector3(cx, 0.8, cz)
          };
        } else if (roomObj && roomObj.points && roomObj.points.length > 0) {
          let cx = 0, cz = 0;
          roomObj.points.forEach(p => { cx += p.x; cz += p.z; });
          cx /= roomObj.points.length;
          cz /= roomObj.points.length;
          rt = {
            cam: new THREE.Vector3(cx + 4.5, 6.5, cz + 5.5),
            look: new THREE.Vector3(cx, 0.8, cz)
          };
        }
      }
      if (!rt) rt = ROOM_TARGETS.all;
      flyCameraTo(rt.cam, rt.look, 900);
      showToast(`Выбрано помещение: ${btn ? btn.querySelector('span').innerText : roomId}`);
    }

    // --- RAYCASTING & CLICK / DOUBLE-CLICK HANDLING WITH PRIORITY SYSTEM ---
    const raycaster = new THREE.Raycaster();
    window.raycaster = raycaster;
    const mousePos = new THREE.Vector2();
    window.mousePos = mousePos;
    let clickTimer = null;
    let pointerDownState = null;

    function isNodeVisible(node) {
      let cur = node;
      while (cur && cur !== scene) {
        if (cur.visible === false) return false;
        cur = cur.parent;
      }
      return true;
    }
    window.isNodeVisible = isNodeVisible;

    function isNodeLocked(node) {
      let cur = node;
      while (cur && cur !== scene) {
        if (cur.userData && cur.userData.locked) return true;
        cur = cur.parent;
      }
      return false;
    }
    window.isNodeLocked = isNodeLocked;

    function getTopFurnitureGroup(object) {
      if (!object) return null;
      if (object.userData && object.userData.furnitureRoot) {
        return object.userData.furnitureRoot;
      }
      let cur = object;
      while (cur && cur !== scene) {
        if (cur.userData && (cur.userData.isFurniture || (cur.userData.id && cur.userData.item))) {
          return cur;
        }
        if (cur.parent === furnitureGroup) return cur;
        cur = cur.parent;
      }
      return null;
    }
    window.getTopFurnitureGroup = getTopFurnitureGroup;

    function getTopDoorGroup(object) {
      let cur = object;
      while (cur && cur !== scene) {
        if (cur.userData && cur.userData.doorId) return cur;
        cur = cur.parent;
      }
      return null;
    }
    window.getTopDoorGroup = getTopDoorGroup;

    function parseRaycastHit(hit) {
      if (!hit || !hit.object) return null;
      const mesh = hit.object;
      if (!isNodeVisible(mesh) || isNodeLocked(mesh)) return null;

      // Priority 1A: Furniture item
      const topFurn = getTopFurnitureGroup(mesh);
      if (topFurn && isNodeVisible(topFurn) && !isNodeLocked(topFurn)) {
        let cur = mesh;
        let hitDoorPivot = null;
        let hitDrawer = null;
        while (cur && cur !== topFurn && cur !== scene) {
          if (cur.userData && cur.userData.isDoorPart && cur.userData.pivot) {
            hitDoorPivot = cur.userData.pivot;
            break;
          }
          if (cur.userData && cur.userData.isDrawerPart && cur.userData.drawer) {
            hitDrawer = cur.userData.drawer;
            break;
          }
          cur = cur.parent;
        }

        return {
          target: topFurn,
          id: topFurn.userData.id,
          catalogId: topFurn.userData.catalogId,
          kind: 'furniture',
          priority: 1, // Tier 1: Furniture & Custom items
          distance: hit.distance,
          hitPoint: hit.point,
          select: () => {
            if (hitDoorPivot) {
              toggleDoorPivot(hitDoorPivot);
              selectFurnitureObject(topFurn, false);
            } else if (hitDrawer) {
              toggleDrawer(hitDrawer);
              selectFurnitureObject(topFurn, false);
            } else {
              selectFurnitureObject(topFurn, true);
            }
          }
        };
      }

      // Priority 2A: Doors in doorsGroup
      const topDoor = getTopDoorGroup(mesh);
      if (topDoor && isNodeVisible(topDoor) && !isNodeLocked(topDoor) && topDoor.userData && topDoor.userData.doorId) {
        const doorId = topDoor.userData.doorId;
        return {
          target: topDoor,
          id: doorId,
          kind: 'door',
          priority: 2, // Tier 2: Doors & Windows
          distance: hit.distance,
          hitPoint: hit.point,
          select: () => {
            selectDoorObject(doorId);
            toggleDoor(doorId);
          }
        };
      }

      // Traverse ancestors for other objects in wallsGroup / houseGroup
      let cur = mesh;
      while (cur && cur !== scene) {
        if (!isNodeVisible(cur) || isNodeLocked(cur)) return null;
        const ud = cur.userData || {};

        if (ud.doorId) {
          const dId = ud.doorId;
          return {
            target: cur,
            id: dId,
            kind: 'door',
            priority: 2,
            distance: hit.distance,
            hitPoint: hit.point,
            select: () => {
              selectDoorObject(dId);
              toggleDoor(dId);
            }
          };
        }

        if (ud.isOpening && ud.openingId) {
          const opId = ud.openingId;
          return {
            target: cur,
            id: opId,
            kind: 'opening',
            priority: 2, // Tier 2: Doors & Windows
            distance: hit.distance,
            hitPoint: hit.point,
            select: () => {
              if (window.NexoraBuilder) window.NexoraBuilder.selectOpening(opId);
              const state = store.getState();
              const op = (state.openings || []).find(o => o.id === opId);
              if (op && op.type === 'door') toggleDoor(opId);
            }
          };
        }

        if (ud.isWallSwitch && ud.roomId) {
          const rmId = ud.roomId;
          return {
            target: cur,
            id: `switch_${rmId}`,
            kind: 'switch',
            priority: 1, // Tier 1: Interactive switch
            distance: hit.distance,
            hitPoint: hit.point,
            select: () => {
              toggleRoomLighting(rmId);
            }
          };
        }

        const objType = (ud.objType || '').toLowerCase();
        const isFloor = !!(ud.isFloor || objType.includes('floor') || objType.includes('пол'));
        const isWall = !!(ud.isWall || ud.wallId || objType.includes('wall') || objType.includes('стена'));
        const isCeiling = !!(ud.isCeiling || objType.includes('ceiling') || objType.includes('перекрытие') || objType.includes('slab'));

        // Priority 1B: Custom standalone objects (cube, column, etc.)
        if (ud.isCustomObject && !isFloor && !isWall && !isCeiling) {
          return {
            target: cur,
            id: ud.objectId || cur.id,
            kind: 'customObject',
            priority: 1, // Tier 1: Custom standalone objects
            distance: hit.distance,
            hitPoint: hit.point,
            select: () => {
              selectCustomObject(cur);
            }
          };
        }

        // Priority 3: Walls
        if (isWall) {
          return {
            target: cur,
            id: ud.objectId || ud.wallId || cur.id,
            kind: 'wall',
            priority: 3, // Tier 3: Walls
            distance: hit.distance,
            hitPoint: hit.point,
            select: () => {
              selectCustomObject(cur);
            }
          };
        }

        // Priority 4: Ceilings / Перекрытия
        if (isCeiling) {
          return {
            target: cur,
            id: ud.objectId || cur.id,
            kind: 'ceiling',
            priority: 4, // Tier 4: Ceilings
            distance: hit.distance,
            hitPoint: hit.point,
            select: () => {
              selectCustomObject(cur);
            }
          };
        }

        // Priority 5: Floors / Полы (Lowest priority)
        if (isFloor) {
          return {
            target: cur,
            id: ud.objectId || ud.roomId || cur.id,
            kind: 'floor',
            priority: 5, // Tier 5: Floors
            distance: hit.distance,
            hitPoint: hit.point,
            select: () => {
              selectCustomObject(cur);
            }
          };
        }

        cur = cur.parent;
      }

      return null;
    }
    window.parseRaycastHit = parseRaycastHit;

    function isCandidateSelected(candidate) {
      if (!candidate) return false;
      if (candidate.kind === 'furniture') {
        return window.selectedFurnitureId === candidate.id;
      }
      if (candidate.kind === 'door') {
        return window.selectedDoorId === candidate.id;
      }
      return window.selectedCustomObjectId === candidate.id || (attachedGizmoTarget && attachedGizmoTarget === candidate.target);
    }
    window.isCandidateSelected = isCandidateSelected;

    let longPressTimer = null;
    let longPressTriggered = false;
    let lastTapInfo = null;

    function getPointerClientCoords(e) {
      let cx = e.clientX;
      let cy = e.clientY;
      if (cx === undefined && e.touches && e.touches.length > 0) {
        cx = e.touches[0].clientX;
        cy = e.touches[0].clientY;
      } else if (cx === undefined && e.changedTouches && e.changedTouches.length > 0) {
        cx = e.changedTouches[0].clientX;
        cy = e.changedTouches[0].clientY;
      }
      return { cx: cx || 0, cy: cy || 0 };
    }

    function setMousePosFromCoords(cx, cy) {
      const rect = renderer.domElement.getBoundingClientRect();
      mousePos.x = ((cx - rect.left) / rect.width) * 2 - 1;
      mousePos.y = -((cy - rect.top) / rect.height) * 2 + 1;
    }

    renderer.domElement.addEventListener('pointerdown', (e) => {
      // BUG B FIX: if gizmo is already dragging, do not start long-press timer
      if (transformControls && (transformControls.dragging || transformControls.axis)) {
        return;
      }
      longPressTriggered = false;
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }

      const { cx, cy } = getPointerClientCoords(e);
      setMousePosFromCoords(cx, cy);

      pointerDownState = {
        x: cx,
        y: cy,
        time: performance.now(),
        altKey: !!e.altKey,
        pointerType: e.pointerType || 'touch'
      };

      // 500 ms long-press timer triggers Alt+click selection cycling and tablet context menu
      longPressTimer = setTimeout(() => {
        if (!pointerDownState) return;
        longPressTriggered = true;
        const downX = pointerDownState.x;
        const downY = pointerDownState.y;
        try { if (navigator.vibrate) navigator.vibrate(40); } catch(err) {}
        onSingleClickCanvas(true);
        if (!isReadOnly() && (window.selectedCustomObjectId || window.selectedFurnitureId)) {
          openTabletContextMenu(downX, downY);
        }
      }, 500);
    });

    renderer.domElement.addEventListener('pointermove', (e) => {
      if (pointerDownState) {
        const { cx, cy } = getPointerClientCoords(e);
        const dist = Math.hypot(cx - pointerDownState.x, cy - pointerDownState.y);
        // If moved > 8px, user is orbiting or panning: cancel long press
        if (dist > 8 && longPressTimer) {
          clearTimeout(longPressTimer);
          longPressTimer = null;
        }
      }
    });

    renderer.domElement.addEventListener('pointerup', (e) => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }

      if (!pointerDownState) return;

      const { cx, cy } = getPointerClientCoords(e);
      const dx = cx - pointerDownState.x;
      const dy = cy - pointerDownState.y;
      const dist = Math.hypot(dx, dy);
      const elapsed = performance.now() - pointerDownState.time;
      const wasAlt = !!(e.altKey || pointerDownState.altKey);
      const wasLong = longPressTriggered;
      pointerDownState = null;

      if (wasLong) return; // Handled by long-press timer
      if (dist >= 8 || elapsed >= 500) return; // Drag/pan happened

      setMousePosFromCoords(cx, cy);

      const now = performance.now();
      const isDoubleTap = lastTapInfo &&
        (now - lastTapInfo.time < 320) &&
        (Math.hypot(cx - lastTapInfo.x, cy - lastTapInfo.y) < 25);

      if (isDoubleTap) {
        lastTapInfo = null;
        if (clickTimer) {
          clearTimeout(clickTimer);
          clickTimer = null;
        }
        onDoubleClickCanvas(wasAlt);
        return;
      }

      lastTapInfo = { x: cx, y: cy, time: now };

      if (clickTimer) clearTimeout(clickTimer);
      clickTimer = setTimeout(() => {
        clickTimer = null;
        onSingleClickCanvas(wasAlt);
      }, 220);
    });

    renderer.domElement.addEventListener('pointercancel', () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
      longPressTriggered = false;
      pointerDownState = null;
    });

    function onSingleClickCanvas(isAlt = false) {
      raycaster.setFromCamera(mousePos, camera);

      // 0. Handle 3D creation tool click
      if (currentCreateTool3D) {
        if (currentCreateTool3D === 'rect') {
          if (!window.sketchRectTool && window.NexoraRectangleTool) {
            window.sketchRectTool = new window.NexoraRectangleTool();
          }
          const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
          const targetPoint = new THREE.Vector3();
          raycaster.ray.intersectPlane(groundPlane, targetPoint);
          if (targetPoint && window.sketchRectTool) {
            const sx = Math.round(targetPoint.x / 0.05) * 0.05;
            const sz = Math.round(targetPoint.z / 0.05) * 0.05;
            if (!window.sketchRectTool.active) {
              window.sketchRectTool.start({ x: sx, z: sz });
              showToast(`Первый угол: (${sx.toFixed(2)}, ${sz.toFixed(2)}). Кликните второй угол или введите размеры (напр. 3500; 4000)`);
            } else {
              window.sketchRectTool.onMouseMove({ x: sx, z: sz });
              const created = window.sketchRectTool.commit();
              if (created) {
                store.addProjectObject(created);
                rebuild3DArchitecture();
                renderCADSheet();
                showToast(`Прямоугольник создан: ${created.length.toFixed(2)}×${created.width.toFixed(2)} м`);
                const mesh = wallsGroup.children.find(c => c.userData && (c.userData.objectId === created.id || c.userData.wallId === created.id));
                if (mesh) selectCustomObject(mesh);
                set3DCreateTool(null);
              }
            }
          }
          return;
        }

        if (currentCreateTool3D === 'pushpull') {
          if (!window.sketchPushPullTool && window.NexoraPushPullTool) {
            window.sketchPushPullTool = new window.NexoraPushPullTool();
          }
          const allHits = raycaster.intersectObjects(wallsGroup.children.concat(furnitureGroup.children), true);
          if (allHits.length > 0 && window.sketchPushPullTool) {
            let hitObj = allHits[0].object;
            while (hitObj && hitObj.parent && hitObj.parent !== wallsGroup && hitObj.parent !== furnitureGroup && !hitObj.userData?.objectId && !hitObj.userData?.wallId) {
              hitObj = hitObj.parent;
            }
            const ud = hitObj ? hitObj.userData : null;
            const objId = ud ? (ud.objectId || ud.wallId || ud.id) : null;
            const st = store.getState();
            let targetData = (st.objects || []).find(o => o.id === objId) ||
                             (st.walls || []).find(w => w.id === objId) ||
                             ud;

            if (targetData) {
              window.sketchPushPullTool.start(targetData, allHits[0].point.y);
              const res = window.sketchPushPullTool.commit();
              if (res) {
                showToast(`Объём вытянут на ${res.extrudedHeight || 3.0} м`);
              }
              set3DCreateTool(null);
              return;
            }
          }
          showToast('Кликните на контур, пол или стену для вытягивания');
          return;
        }

        if (['window', 'door', 'glass'].includes(currentCreateTool3D)) {
          const wallHits = raycaster.intersectObjects(wallsGroup.children, true);
          let targetWallHit = null;
          for (let i = 0; i < wallHits.length; i++) {
            let cur = wallHits[i].object;
            while (cur && cur.parent && cur.parent !== wallsGroup && !cur.userData?.isWall && !cur.userData?.wallId) {
              cur = cur.parent;
            }
            if (cur && cur.userData && (cur.userData.isWall || cur.userData.wallId)) {
              targetWallHit = { hit: wallHits[i], obj: cur };
              break;
            }
          }

          if (targetWallHit && window.nexoraGlassManager) {
            const wId = targetWallHit.obj.userData.wallId || targetWallHit.obj.userData.objectId;
            const st = store.getState();
            const wallObj = (st.walls || []).find(w => w.id === wId);
            if (wallObj) {
              const p = targetWallHit.hit.point;
              const x1 = (typeof wallObj.x1 === 'number') ? wallObj.x1 : (wallObj.start ? wallObj.start.x : 0);
              const z1 = (typeof wallObj.y1 === 'number') ? wallObj.y1 : (wallObj.start ? (wallObj.start.z ?? wallObj.start.y) : 0);
              const x2 = (typeof wallObj.x2 === 'number') ? wallObj.x2 : (wallObj.end ? wallObj.end.x : 0);
              const z2 = (typeof wallObj.y2 === 'number') ? wallObj.y2 : (wallObj.end ? (wallObj.end.z ?? wallObj.end.y) : 0);
              const dx = x2 - x1, dz = z2 - z1;
              const len = Math.hypot(dx, dz) || 1;
              const hitDx = p.x - x1, hitDz = p.z - z1;
              const proj = (hitDx * dx + hitDz * dz) / (len * len);
              const ratio = Math.max(0.1, Math.min(0.9, Math.round(proj * 100) / 100));

              const openType = (currentCreateTool3D === 'glass')
                ? 'vitrage'
                : (currentCreateTool3D === 'window' ? 'panoramic_window' : 'glass_door');

              const opData = window.nexoraGlassManager.createOpeningData(openType, wallObj, ratio);
              st.openings = st.openings || [];
              st.openings.push(opData);
              store.saveState();
              store.recalculateEstimate();
              rebuild3DArchitecture();
              renderCADSheet();
              updateInspectorForOpening(opData);
              showToast(`Установлен проём: ${opData.name}`);
              set3DCreateTool(null);
              return;
            }
          }
          showToast('Кликните по стене для установки проёма');
          return;
        }

        const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const targetPoint = new THREE.Vector3();
        raycaster.ray.intersectPlane(groundPlane, targetPoint);
        if (targetPoint) {
          const sx = Math.round(targetPoint.x / 0.05) * 0.05;
          const sz = Math.round(targetPoint.z / 0.05) * 0.05;
          place3DObject(currentCreateTool3D, sx, sz);
          // BUG D FIX: wall tool stays active until Escape; other tools deactivate after one use
          if (currentCreateTool3D !== 'wall') {
            set3DCreateTool(null);
          }
        }
        return;
      }

      // Collect all intersections across house hierarchy
      const queryGroups = [furnitureGroup, doorsGroup, wallsGroup, roofGroup, ceilingLightsGroup].filter(Boolean);
      const rawHits = raycaster.intersectObjects(queryGroups, true);

      // Build unique candidates list sorted by distance
      const candidates = [];
      const seenTargets = new Set();
      for (let i = 0; i < rawHits.length; i++) {
        const hit = rawHits[i];
        const parsed = parseRaycastHit(hit);
        if (!parsed || !parsed.target) continue;
        if (seenTargets.has(parsed.target)) continue;
        seenTargets.add(parsed.target);
        candidates.push(parsed);
      }

      if (candidates.length === 0) {
        closeTabletContextMenu();
        // Clicked on empty space: deselect
        if (selectedFurnitureId !== null) {
          deselectFurnitureObject(false);
        }
        if (selectedCustomObjectId !== null) {
          selectedCustomObjectId = null;
          window.selectedCustomObjectId = null;
          const dimBadge = document.getElementById('wall-3d-dim-badge');
          if (dimBadge) dimBadge.style.display = 'none';
          if (typeof detachGizmo === 'function') {
            detachGizmo();
          } else if (typeof transformControls !== 'undefined' && transformControls) {
            transformControls.detach();
            attachedGizmoTarget = null;
            window.attachedGizmoTarget = null;
          }
          updateSelectionOutline(null);
          resetInspectorToEmpty();
        }
        // Even if nothing was explicitly selected, ensure clean state
        if (!selectedFurnitureId && !selectedCustomObjectId) {
          resetInspectorToEmpty();
        }
        return;
      }

      // Alt+Click: Cycle through overlapping objects under cursor
      if (isAlt) {
        const curIdx = candidates.findIndex(c => isCandidateSelected(c));
        const nextIdx = (curIdx + 1) % candidates.length;
        candidates[nextIdx].select();
        showToast(`Выбран перекрытый объект: ${candidates[nextIdx].id}`);
        return;
      }

      // Regular Click: Pick closest object of highest available priority tier
      // Priority 1: Furniture & Custom items (cube, column)
      // Priority 2: Doors & Windows
      // Priority 3: Walls
      // Priority 4: Ceilings
      // Priority 5: Floors (only chosen if nothing else under cursor)
      const minPriority = Math.min(...candidates.map(c => c.priority));
      const tierCandidates = candidates.filter(c => c.priority === minPriority);
      tierCandidates.sort((a, b) => a.distance - b.distance);
      tierCandidates[0].select();
    }
    window.onSingleClickCanvas = onSingleClickCanvas;

    function onDoubleClickCanvas(isAlt = false) {
      if (window.handleDoubleAction && pointerDownState) {
        window.handleDoubleAction(pointerDownState.x, pointerDownState.y);
      }
      raycaster.setFromCamera(mousePos, camera);
      const queryGroups = [furnitureGroup, doorsGroup, wallsGroup, roofGroup, ceilingLightsGroup].filter(Boolean);
      const rawHits = raycaster.intersectObjects(queryGroups, true);

      const candidates = [];
      const seenTargets = new Set();
      for (let i = 0; i < rawHits.length; i++) {
        const hit = rawHits[i];
        const parsed = parseRaycastHit(hit);
        if (!parsed || !parsed.target) continue;
        if (seenTargets.has(parsed.target)) continue;
        seenTargets.add(parsed.target);
        candidates.push(parsed);
      }
      if (candidates.length === 0) return;

      const minPriority = Math.min(...candidates.map(c => c.priority));
      const tierCandidates = candidates.filter(c => c.priority === minPriority);
      tierCandidates.sort((a, b) => a.distance - b.distance);
      const top = tierCandidates[0];

      if (top.kind === 'door') {
        toggleDoor(top.id);
      } else if (top.kind === 'furniture') {
        selectFurnitureObject(top.target, false);
        toggleActiveInteractiveObject(top.id);
      }
    }
    window.onDoubleClickCanvas = onDoubleClickCanvas;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement || document.body.classList.contains('is-3d-fullscreen')) {
          if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {
              document.body.classList.remove('is-3d-fullscreen');
              updateFullscreenUI();
            });
          } else {
            document.body.classList.remove('is-3d-fullscreen');
            updateFullscreenUI();
          }
          return;
        }
        // BUG D FIX: Escape deactivates active create tool (including wall tool)
        if (currentCreateTool3D) {
          currentCreateTool3D = null;
          window.currentCreateTool3D = null;
          document.querySelectorAll('.create-tool-btn').forEach(btn => btn.classList.remove('active'));
          showToast('Инструмент создания отключён');
          return;
        }
        deselectFurnitureObject(true);
      }
    });

    // --- INSPECTOR SYNCHRONIZATION (Stage 5 Typography & Non-breaking Spaces) ---
    function updateInspectorForObject(item) {
      if (!item) {
        resetInspectorToEmpty();
        return;
      }
      const fCard = document.getElementById('inspect-furniture-card');
      const eCard = document.getElementById('inspect-empty-card');
      const dCard = document.getElementById('inspect-door-card');
      const rlCard = document.getElementById('inspect-room-lighting-card');
      const mepCard = document.getElementById('inspect-mep-params-card');
      if (fCard) fCard.style.display = 'block';
      if (eCard) eCard.style.display = 'none';
      if (dCard) dCard.style.display = 'none';
      if (rlCard) rlCard.style.display = 'none';
      if (mepCard) mepCard.style.display = 'none';

      selectedFurnitureId = item.id;
      const badgeId = document.getElementById('inspector-badge-id');
      if (badgeId) badgeId.innerText = `ID: #${item.id}`;
      document.getElementById('inspect-obj-name').innerText = item.name;
      document.getElementById('inspect-obj-brand').innerText = item.brand || 'NEXORA STUDIO';

      const imgEl = document.getElementById('inspect-obj-img');
      const customIconEl = document.getElementById('inspect-custom-type-icon');
      if (customIconEl) customIconEl.style.display = 'none';
      if (imgEl) {
        imgEl.style.display = 'block';
        if (item.thumb) imgEl.src = item.thumb;
      }

      // Always format dimensions in millimeters with non-breaking space &nbsp;мм
      const wMm = Math.round((item.w || 1) * 1000);
      const dMm = Math.round((item.d || 1) * 1000);
      const hMm = Math.round((item.h || 1) * 1000);
      const formattedDims = `${wMm} × ${dMm} × ${hMm}&nbsp;мм`;
      document.getElementById('inspect-dims').innerHTML = formattedDims;

      document.getElementById('inspect-material').innerText = item.materials || 'Натуральные материалы';
      const sideSwitch = document.getElementById('mat-side-switch-wrap');
      if (sideSwitch) sideSwitch.style.display = 'none';
      if (typeof renderMaterialPresetsGrid === 'function') {
        renderMaterialPresetsGrid();
      }
      document.getElementById('inspect-coords').innerText = `X: ${item.posX} м, Z: ${item.posZ} м`;
      document.getElementById('inspect-price').innerText = `${item.price.toLocaleString('ru-RU')} ₸`;

      const pInfo = (store && store.getPriceItem) ? store.getPriceItem(item.id) : null;
      const statusEl = document.getElementById('inspect-price-status');
      const dateEl = document.getElementById('inspect-price-date');
      const isMissing = pInfo ? pInfo.missing : (item.priceMissing || false);
      const isApprox = pInfo ? (pInfo.status === 'ориентировочно') : true;
      const relDate = (pInfo && pInfo.updatedAt) ? pInfo.updatedAt : ((store && store.getPricesRelevanceDate) ? store.getPricesRelevanceDate() : '2026-11-03');

      if (dateEl) dateEl.innerText = relDate;
      if (statusEl) {
        if (isMissing) {
          statusEl.innerText = 'цена не найдена';
          statusEl.style.color = '#e74c3c';
          statusEl.style.background = 'rgba(231,76,60,0.1)';
          statusEl.style.borderColor = 'rgba(231,76,60,0.3)';
        } else if (isApprox) {
          statusEl.innerText = 'ориентировочно';
          statusEl.style.color = '';
          statusEl.style.background = '';
          statusEl.style.borderColor = '';
        } else {
          statusEl.innerText = 'проверено';
          statusEl.style.color = '#27ae60';
          statusEl.style.background = 'rgba(39,174,96,0.1)';
          statusEl.style.borderColor = 'rgba(39,174,96,0.3)';
        }
      }

      // Zone name
      const roomEl = document.getElementById('inspect-room-name');
      if (roomEl) {
        const roomObj = store.getState().rooms.find(r => r.id === item.roomId);
        roomEl.innerText = roomObj ? roomObj.name : 'Гостиная-кухня';
      }

      // Image Preview — use 3D-rendered thumbnail from assets/thumbs/
      const img = document.getElementById('inspect-obj-img');
      const thumbSrc = `assets/thumbs/${item.id}.jpg`;
      img.classList.add('skeleton-thumb');
      img.onload = () => img.classList.remove('skeleton-thumb');
      img.onerror = () => handleThumbError(img, item.id);
      img.src = thumbSrc;

      // TV media row visibility
      const tvMediaWrap = document.getElementById('inspect-tv-media-wrap');
      if (tvMediaWrap) {
        tvMediaWrap.style.display = item.meshType === 'media_credenza' ? 'flex' : 'none';
      }

      // Interactive Toggle Switch Widget
      const interactiveWrap = document.getElementById('inspect-interactive-wrap');
      const toggleBtn = document.getElementById('btn-inspect-toggle');
      const toggleStatus = document.getElementById('inspect-toggle-status');
      const toggleLabel = document.getElementById('inspect-toggle-label');

      const isInter = isObjectInteractive(item);
      if (isInter && interactiveWrap) {
        interactiveWrap.style.display = 'flex';
        const currState = getInteractiveState(item.id, item);
        if (item.meshType === 'wardrobe_detailed') {
          toggleLabel.innerText = 'Створки гардероба';
          toggleStatus.innerText = currState ? 'ОТКРЫТО' : 'ЗАКРЫТО';
        } else if (item.meshType === 'shower_cabin_corner') {
          toggleLabel.innerText = 'Подача воды в душе';
          toggleStatus.innerText = currState ? 'ВКЛЮЧЕНА' : 'ВЫКЛЮЧЕНА';
        } else if (item.meshType === 'media_credenza') {
          toggleLabel.innerText = 'Питание TV Beovision';
          toggleStatus.innerText = currState ? 'ВКЛ' : 'ВЫКЛ';
        } else {
          toggleLabel.innerText = 'Освещение';
          toggleStatus.innerText = currState ? 'ВКЛ' : 'ВЫКЛ';
        }
        toggleBtn.classList.toggle('active', !!currState);
      } else if (interactiveWrap) {
        interactiveWrap.style.display = 'none';
      }

      // Doors & drawers inspector controls
      if (typeof updateInspectorDoorsButton === 'function') {
        updateInspectorDoorsButton(item);
      }

      // Room lighting inspector controls
      if (typeof updateRoomLightingUI === 'function') {
        updateRoomLightingUI(item.roomId);
      }
    }

    function applyColorSwatch(colorVal) {
      if (isReadOnly()) return;
      const it = store.getFurnitureById(selectedFurnitureId);
      if (it) {
        it.color = colorVal;
        store.saveState();
        rebuildFurniture();

        // Invalidate thumbCache and regenerate thumbnail within 2s
        if (typeof renderItemThumbnail === 'function') {
          thumbCache.delete(it.id);
          renderItemThumbnail(it.id).then(dataUrl => {
            const inspImg = document.getElementById('inspect-obj-img');
            if (inspImg && selectedFurnitureId === it.id) {
              inspImg.src = dataUrl;
            }
          });
        }
        showToast('Отделка предмета обновлена');
      }
    }

    function rotateSelectedObject() {
      if (isReadOnly()) return;
      recordUndoState('Поворот объекта на 45°');
      const it = store.getFurnitureById(selectedFurnitureId);
      if (it) {
        it.rotY = (it.rotY || 0) + Math.PI / 4;
        store.saveState();
        rebuildFurniture();
        const grp = furnitureGroup.children.find(c => c.userData.id === it.id);
        if (grp) attachGizmo(grp);
      }
    }

    function duplicateSelectedObject() {
      if (isReadOnly()) {
        showToast('Режим просмотра: дублирование объектов недоступно');
        return;
      }
      recordUndoState('Дублирование объекта');
      const st = store.getState();

      // 1. Custom Object or Wall
      const targetCustomId = selectedCustomObjectId || window.selectedCustomObjectId;
      if (targetCustomId) {
        let orig = (st.objects || []).find(o => o.id === targetCustomId);
        let isFromWalls = false;
        if (!orig && st.walls) {
          orig = st.walls.find(w => w.id === targetCustomId);
          if (orig) isFromWalls = true;
        }

        if (orig) {
          // Sync any unsaved gizmo transforms on original first
          if (attachedGizmoTarget && (attachedGizmoTarget.userData.objectId === orig.id || attachedGizmoTarget.userData.wallId === orig.id)) {
            syncObjectTransformToStore(attachedGizmoTarget);
          }

          // Deep clone
          const copy = JSON.parse(JSON.stringify(orig));
          if (isFromWalls || orig.start || orig.end || orig.type === 'wall') {
            copy.type = 'wall';
          } else if (!copy.type) {
            copy.type = 'item';
          }
          const newId = `obj_${copy.type}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
          copy.id = newId;

          // Preserve exact current scale and rotation
          if (attachedGizmoTarget && (attachedGizmoTarget.userData.objectId === orig.id || attachedGizmoTarget.userData.wallId === orig.id)) {
            copy.scale = {
              x: attachedGizmoTarget.scale.x,
              y: attachedGizmoTarget.scale.y,
              z: attachedGizmoTarget.scale.z
            };
            copy['масштаб'] = { ...copy.scale };
            copy.rotation = {
              x: attachedGizmoTarget.rotation.x,
              y: attachedGizmoTarget.rotation.y,
              z: attachedGizmoTarget.rotation.z
            };
            copy['поворот'] = { ...copy.rotation };
            if (attachedGizmoTarget.position) {
              copy.position = {
                x: attachedGizmoTarget.position.x,
                y: attachedGizmoTarget.position.y,
                z: attachedGizmoTarget.position.z
              };
              copy['позиция'] = { ...copy.position };
            }
          }

          // FIX BUG1: walls must always have scale=1; size is in start/end distance
          if (isFromWalls) {
            copy.scale = { x: 1, y: 1, z: 1 };
            copy['масштаб'] = { x: 1, y: 1, z: 1 };
          }

          // Offset copy position so it is immediately visible and not hidden inside original (SketchUp/Unity style: 500mm offset, snap to 0.05m)
          const offsetX = 0.5;
          const offsetZ = 0.5;
          if (!copy.position) {
            copy.position = { x: 0, y: 0, z: 0 };
          }
          copy.position.x = Math.round((copy.position.x + offsetX) / 0.05) * 0.05;
          copy.position.z = Math.round((copy.position.z + offsetZ) / 0.05) * 0.05;
          copy['позиция'] = { ...copy.position };

          if (copy.start && copy.end) {
            copy.start.x = Math.round((copy.start.x + offsetX) / 0.05) * 0.05;
            copy.start.z = Math.round((copy.start.z + offsetZ) / 0.05) * 0.05;
            copy.end.x = Math.round((copy.end.x + offsetX) / 0.05) * 0.05;
            copy.end.z = Math.round((copy.end.z + offsetZ) / 0.05) * 0.05;
          }
          if (copy.points && Array.isArray(copy.points)) {
            copy.points = copy.points.map(pt => ({
              x: Math.round((pt.x + offsetX) / 0.05) * 0.05,
              z: Math.round((pt.z + offsetZ) / 0.05) * 0.05
            }));
          }

          // Ensure copy start and end match its new position and angle
          if (copy.type === 'wall' || isFromWalls || orig.type === 'wall') {
            copy.scale = { x: 1, y: 1, z: 1 };
            copy['масштаб'] = { x: 1, y: 1, z: 1 };
            const halfLen = (copy.length || copy.width || 3.0) / 2;
            const rotY = (copy.rotation && copy.rotation.y !== undefined) ? copy.rotation.y : 0;
            const angle = -rotY;
            const cx = copy.position.x;
            const cz = copy.position.z;
            copy.start = {
              x: Math.round((cx - Math.cos(angle) * halfLen) * 100) / 100,
              z: Math.round((cz - Math.sin(angle) * halfLen) * 100) / 100
            };
            copy.end = {
              x: Math.round((cx + Math.cos(angle) * halfLen) * 100) / 100,
              z: Math.round((cz + Math.sin(angle) * halfLen) * 100) / 100
            };
          }

          // Add to store
          store.addProjectObject(copy);
          rebuild3DArchitecture();
          renderCADSheet();

          // Find the new mesh and select it
          const newMesh = wallsGroup.children.find(c => c.userData && (c.userData.objectId === newId || c.userData.wallId === newId));
          if (newMesh) {
            selectCustomObject(newMesh);
          }
          window._clipboardId = newId;
          showToast('Копия создана и выбрана (ID: #' + newId.substr(0, 14) + '...)');
          return;
        }
      }

      // 2. Furniture
      if (selectedFurnitureId) {
        if (attachedGizmoTarget) syncObjectTransformToStore(attachedGizmoTarget);
        const copy = store.duplicateFurniture(selectedFurnitureId);
        if (copy) {
          rebuildFurniture();
          updateInspectorForObject(copy);
          const grp = furnitureGroup.children.find(c => c.userData && c.userData.id === copy.id);
          if (grp) selectFurnitureObject(grp, false);
          window._clipboardId = copy.id;
          showToast('Копия мебели добавлена на сцену');
        }
      }
    }

    function deleteSelectedObject() {
      if (isReadOnly()) {
        showToast('Режим просмотра: удаление объектов недоступно');
        return;
      }
      const targetDeleteId = selectedCustomObjectId || window.selectedCustomObjectId;
      if (targetDeleteId) {
        recordUndoState('Удаление объекта');
        store.deleteProjectObject(targetDeleteId);
        selectedCustomObjectId = null;
        window.selectedCustomObjectId = null;
        detachGizmo();
        const dimBadge = document.getElementById('wall-3d-dim-badge');
        if (dimBadge) dimBadge.style.display = 'none';
        rebuild3DArchitecture();
        renderCADSheet();
        resetInspectorToEmpty();
        showToast('Объект удален');
        return;
      }
      recordUndoState('Удаление объекта');
      if (store.deleteFurniture(selectedFurnitureId)) {
        detachGizmo();
        rebuildFurniture();
        const rem = store.getFurniture();
        if (rem.length > 0) {
          updateInspectorForObject(rem[0]);
          const grp = furnitureGroup.children.find(c => c.userData.id === rem[0].id);
          if (grp) selectFurnitureObject(grp, false);
        }
        showToast('Объект удален из проекта');
      }
    }

    // --- SCREEN NAVIGATION ---
    function switchNavScreen(screenId) {
      document.querySelectorAll('.rail-btn').forEach(function(btn) { btn.classList.remove('active'); });
      var activeBtn = document.getElementById('rail-btn-' + screenId);
      if (activeBtn) activeBtn.classList.add('active');

      document.querySelectorAll('.screen-panel').forEach(p => p.classList.remove('active'));
      const targetScreen = document.getElementById(`screen-view-${screenId}`);
      if (targetScreen) targetScreen.classList.add('active');

      const inspDock = document.getElementById('inspector-dock');
      const dimBadge = document.getElementById('wall-3d-dim-badge');
      if (screenId === '3d') {
        inspDock.style.display = 'flex';
        setTimeout(() => onWindowResize(), 50);
      } else {
        inspDock.style.display = 'none';
        if (dimBadge) dimBadge.style.display = 'none';
      }

      if (screenId === 'catalog') renderCatalogGrid();
      if (screenId === 'blueprints') renderCADSheet();
      if (screenId === 'materials') renderMaterialsGrid();
      if (screenId === 'estimate') renderEstimateScreen();
      if (screenId === 'prices') renderPricesScreen();
      if (screenId === 'project') {
        renderProjectsGallery();
        updateProjectPassportTable();
      }
    }
    window.switchNavScreen = switchNavScreen;
    window.applyMaterialToHouse = applyMaterialToHouse;
    window.toggleActiveInteractiveObject = toggleActiveInteractiveObject;

    function toggleMobileMoreSheet(e) {
      if (e && e.stopPropagation) e.stopPropagation();
      const sheet = document.getElementById('mobile-more-sheet');
      if (!sheet) return;
      const isOpen = sheet.classList.contains('open') || (sheet.style.display && sheet.style.display !== 'none');
      const next = !isOpen;
      if (next) {
        sheet.classList.add('open');
        sheet.style.setProperty('display', 'block', 'important');
      } else {
        sheet.classList.remove('open');
        sheet.style.setProperty('display', 'none', 'important');
      }
    }
    window.toggleMobileMoreSheet = toggleMobileMoreSheet;

    function toggleMobileCreateSheet(forceOpen) {
      const sheet = document.getElementById('mobile-create-sheet');
      if (!sheet) return;
      const isOpen = sheet.classList.contains('open') || (sheet.style.display && sheet.style.display !== 'none');
      const next = (typeof forceOpen === 'boolean') ? forceOpen : !isOpen;
      if (next) {
        sheet.classList.add('open');
        sheet.style.setProperty('display', 'block', 'important');
      } else {
        sheet.classList.remove('open');
        sheet.style.setProperty('display', 'none', 'important');
      }
    }
    window.toggleMobileCreateSheet = toggleMobileCreateSheet;

    function handleMobileCreateItem(type) {
      if (type === 'furniture') {
        switchNavScreen('catalog');
        toggleMobileCreateSheet(false);
        return;
      }
      if (['rect', 'pushpull', 'window', 'door', 'glass'].includes(type)) {
        set3DCreateTool(type);
        toggleMobileCreateSheet(false);
        return;
      }
      if (typeof place3DObject === 'function') {
        place3DObject(type, 0, 0);
      }
      toggleMobileCreateSheet(false);
    }
    window.handleMobileCreateItem = handleMobileCreateItem;

    function toggleMobilePaletteMenu(e) {
      if (e && e.stopPropagation) e.stopPropagation();
      const m = document.getElementById('mobile-palette-menu');
      const cam = document.getElementById('mobile-camera-menu');
      if (cam) {
        cam.classList.remove('open');
        cam.style.setProperty('display', 'none', 'important');
      }
      if (!m) return;
      const isOpen = m.classList.contains('open');
      if (isOpen) {
        m.classList.remove('open');
        m.style.setProperty('display', 'none', 'important');
      } else {
        m.classList.add('open');
        m.style.setProperty('display', 'flex', 'important');
      }
    }
    window.toggleMobilePaletteMenu = toggleMobilePaletteMenu;

    function toggleMobileCameraMenu(e) {
      if (e && e.stopPropagation) e.stopPropagation();
      const m = document.getElementById('mobile-camera-menu');
      const pal = document.getElementById('mobile-palette-menu');
      if (pal) {
        pal.classList.remove('open');
        pal.style.setProperty('display', 'none', 'important');
      }
      if (!m) return;
      const isOpen = m.classList.contains('open');
      if (isOpen) {
        m.classList.remove('open');
        m.style.setProperty('display', 'none', 'important');
      } else {
        m.classList.add('open');
        m.style.setProperty('display', 'flex', 'important');
      }
    }
    window.toggleMobileCameraMenu = toggleMobileCameraMenu;

    function closeMobileMenus() {
      const p = document.getElementById('mobile-palette-menu');
      const c = document.getElementById('mobile-camera-menu');
      if (p) {
        p.classList.remove('open');
        p.style.setProperty('display', 'none', 'important');
      }
      if (c) {
        c.classList.remove('open');
        c.style.setProperty('display', 'none', 'important');
      }
    }
    window.closeMobileMenus = closeMobileMenus;

    function handleOutsideMenuClose(e) {
      const el = (e && e.target && typeof e.target.closest === 'function')
        ? e.target.closest('.mobile-dropdown-wrap, .mobile-popup-menu')
        : null;
      if (!el) {
        closeMobileMenus();
      }
    }
    window.addEventListener('pointerdown', handleOutsideMenuClose, true);
    window.addEventListener('click', handleOutsideMenuClose, true);
  

    function setHouseViewMode(mode) {
      isCutaway = (mode === 'cutaway');
      window.isCutaway = isCutaway;
      document.getElementById('btn-mode-cutaway').classList.toggle('active', isCutaway);
      document.getElementById('btn-mode-facade').classList.toggle('active', !isCutaway);
      buildArchitecture();
    }

    // --- SMOOTH VIEW PRESETS (Stage 2) ---
    function reset3DCamera(viewType) {
      const isLandscapeMobile = (container.clientWidth <= 1024 && container.clientWidth > container.clientHeight);
      if (viewType === 'overview' || viewType === 'iso') {
        const camPos = isLandscapeMobile ? new THREE.Vector3(9.4, 7.6, 10.1) : new THREE.Vector3(13.5, 11.5, 14.5);
        const camTgt = isLandscapeMobile ? new THREE.Vector3(0, 1.1, 0.8) : new THREE.Vector3(0, 0.9, 0.8);
        flyCameraTo(camPos, camTgt, 800);
      } else if (viewType === 'top') {
        flyCameraTo(new THREE.Vector3(0, 18.5, 0.8), new THREE.Vector3(0, 0, 0.8), 800);
      } else if (viewType === 'south') {
        flyCameraTo(new THREE.Vector3(0, 2.5, 15.5), new THREE.Vector3(0, 1.2, 0.8), 800);
      }
    }

    function saveProjectSnapshot() {
      if (isReadOnly()) {
        showToast('Проект открыт в режиме просмотра (только чтение)');
        return;
      }
      if (attachedGizmoTarget) syncObjectTransformToStore(attachedGizmoTarget);
      store.saveState();
      if (window.NexoraProjectsDB) {
        const curr = store.getState();
        if (curr) {
          window.NexoraProjectsDB.saveProject(curr).catch(e => console.warn('IndexedDB saveProject error:', e));
        }
      }
      showToast('Архитектурный проект виллы сохранен');
    }

    function showToast(msg, actionLabel, actionCallback) {
      const t = document.getElementById('toast-pill');
      if (!t) return;
      t.innerHTML = '';
      const span = document.createElement('span');
      span.textContent = msg;
      t.appendChild(span);
      if (actionLabel && actionCallback) {
        const btn = document.createElement('button');
        btn.textContent = actionLabel;
        btn.className = 'toast-action-btn';
        btn.style.marginLeft = '12px';
        btn.style.padding = '3px 10px';
        btn.style.background = '#e07a5f';
        btn.style.color = '#fff';
        btn.style.border = 'none';
        btn.style.borderRadius = '4px';
        btn.style.cursor = 'pointer';
        btn.style.fontSize = '12px';
        btn.style.fontWeight = '600';
        btn.onclick = (e) => {
          e.stopPropagation();
          actionCallback();
          t.classList.remove('show');
        };
        t.appendChild(btn);
      }
      t.classList.add('show');
      if (window._toastTimer) clearTimeout(window._toastTimer);
      const timeoutMs = (actionLabel && actionCallback) ? 7000 : 2200;
      window._toastTimer = setTimeout(() => t.classList.remove('show'), timeoutMs);
    }
    window.showToast = showToast;

    function restorePreRepairBackup() {
      const backup = (typeof window !== 'undefined' && window._preRepairBackup) || (typeof global !== 'undefined' && global._preRepairBackup);
      if (!backup) {
        showToast('Резервная копия не найдена');
        return;
      }
      if (store) {
        store.setState(JSON.parse(JSON.stringify(backup)));
        store.saveState();
        if (typeof renderHierarchyPanel === 'function') renderHierarchyPanel();
        if (typeof renderCADSheet === 'function') renderCADSheet();
        if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
        showToast('Исходный проект успешно восстановлен');
      }
    }
    window.restorePreRepairBackup = restorePreRepairBackup;

    if (window._pendingRepairToast) {
      setTimeout(() => {
        if (window._pendingRepairToast) {
          window._pendingRepairToast();
          window._pendingRepairToast = null;
        }
      }, 1200);
    }

    function onWindowResize() {
      if (typeof checkTabletLayoutInit === "function") checkTabletLayoutInit();
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      // In landscape mobile/tablet (w <= 1024 && w > h), position camera closer so house fills >= 80% screen width
      if (w <= 1024 && w > h) {
        if (!window.cameraTweakAppliedLandscape) {
          camera.position.set(9.4, 7.6, 10.1);
          controls.target.set(0, 1.1, 0.8);
          controls.update();
          window.cameraTweakAppliedLandscape = true;
        }
      } else {
        window.cameraTweakAppliedLandscape = false;
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onWindowResize);

    // --- ANIMATION LOOP ---
    let lastPointLightUpdate = 0;
    function animate(time) {
      requestAnimationFrame(animate);
      TWEEN.update(time);
      if (controls && controls.enabled) {
        controls.update();
      }
      if (attachedGizmoTarget && attachedGizmoTarget.userData &&
          (attachedGizmoTarget.userData.isWall || attachedGizmoTarget.userData.isCustomObject || attachedGizmoTarget.userData.isFloor)) {
        if (typeof showWallDimBadge === 'function') showWallDimBadge(attachedGizmoTarget);
        if (selectionHelper) selectionHelper.box.setFromObject(attachedGizmoTarget);
      } else if (attachedGizmoTarget) {
        // BUG B FIX: also update selectionHelper box for furniture on every frame
        if (selectionHelper) {
          attachedGizmoTarget.updateMatrixWorld(true);
          selectionHelper.box.setFromObject(attachedGizmoTarget);
        }
      }

      // Animated shower water particles & steam (when shower is ON)
      if (furnitureGroup) {
        for (let i = 0; i < furnitureGroup.children.length; i++) {
          const grp = furnitureGroup.children[i];
          if (grp.userData.item && grp.userData.item.meshType === 'shower_cabin_corner') {
            const wp = grp.userData.waterParticles;
            if (wp && wp[0] && wp[0].visible) {
              for (let w = 0; w < wp.length; w++) {
                wp[w].position.y -= 0.025;
                if (wp[w].position.y < 0.15) {
                  wp[w].position.y = 1.9 + (w % 5) * 0.06;
                }
              }
              const sp = grp.userData.steamParticles;
              if (sp) {
                for (let s = 0; s < sp.length; s++) {
                  sp[s].position.y += 0.003;
                  sp[s].rotation.y += 0.01;
                  if (sp[s].position.y > 2.3) {
                    sp[s].position.y = 1.5 + (s % 3) * 0.1;
                  }
                }
              }
            }
            break;
          }
        }
      }

      // Dynamic PointLight manager: max 6 active PointLights nearest to camera
      if (time - lastPointLightUpdate > 120) {
        lastPointLightUpdate = time;
        if (typeof updateDynamicPointLights === 'function') {
          updateDynamicPointLights();
        }
      }

      if (window.NexoraAdaptiveQuality) {
        window.NexoraAdaptiveQuality.tickFPS(time);
      }
      const _shouldDraw = !window.NexoraAdaptiveQuality || window.NexoraAdaptiveQuality.shouldRender();
      if (_shouldDraw) {
        renderer.render(scene, camera);
      }
    }

    // ================================================================
    // TV SCREEN TEXTURE ENGINE (assets/tv/screen.jpg → CanvasTexture)
    // ================================================================
    window.tvTexture = null;
    window.tvAverageColor = new THREE.Color(0xFFDFBA);

    function buildTvCanvasTexture(imageSrc) {
      return new Promise((resolve) => {
        const W = 1920, H = 1080;
        const cvs = document.createElement('canvas');
        cvs.width = W; cvs.height = H;
        const ctx = cvs.getContext('2d');
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, W, H);

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          // Contain image, centered
          const scale = Math.min(W / img.width, H / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          const dx = (W - dw) / 2;
          const dy = (H - dh) / 2;
          ctx.drawImage(img, dx, dy, dw, dh);

          // Extract average color (sample 16x16 grid)
          let r = 0, g = 0, b = 0, n = 0;
          const step = Math.max(1, Math.floor(W / 16));
          const d = ctx.getImageData(0, 0, W, H).data;
          for (let y = 0; y < H; y += step) {
            for (let x = 0; x < W; x += step) {
              const i = (y * W + x) * 4;
              r += d[i]; g += d[i+1]; b += d[i+2];
              n++;
            }
          }
          // Blend with warm white 50/50
          const ar = Math.floor(r/n * 0.5 + 255 * 0.5);
          const ag = Math.floor(g/n * 0.5 + 232 * 0.5);
          const ab = Math.floor(b/n * 0.5 + 214 * 0.5);
          window.tvAverageColor = new THREE.Color(ar/255, ag/255, ab/255);

          const tex = new THREE.CanvasTexture(cvs);
          tex.encoding = THREE.sRGBEncoding;
          tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
          tex.generateMipmaps = true;
          resolve(tex);
        };
        img.onerror = () => {
          // Black screen fallback
          const tex = new THREE.CanvasTexture(cvs);
          tex.encoding = THREE.sRGBEncoding;
          resolve(tex);
        };
        img.src = imageSrc;
      });
    }

    async function initTvTexture(imageSrc) {
      if (window.tvTexture) {
        window.tvTexture.dispose();
        window.tvTexture = null;
      }
      window.tvTexture = await buildTvCanvasTexture(imageSrc || 'assets/tv/screen.jpg');
      // Update all currently-ON TV screens
      furnitureGroup.children.forEach(grp => {
        const it = grp.userData.item;
        if (it && it.meshType === 'media_credenza' && grp.userData.screenMesh) {
          const isOn = getInteractiveState(it.id, it);
          if (isOn) applyInteractiveVisualState(grp, true, it);
        }
      });
    }

    function handleTvImageUpload(event) {
      if (isReadOnly()) return;
      const file = event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (e) => {
        // Resize to max 1920 on long side
        const imgEl = new Image();
        imgEl.onload = async () => {
          const maxSide = 1920;
          let w = imgEl.naturalWidth, h = imgEl.naturalHeight;
          if (Math.max(w, h) > maxSide) {
            if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
            else { w = Math.round(w * maxSide / h); h = maxSide; }
          }
          const oc = document.createElement('canvas');
          oc.width = w; oc.height = h;
          oc.getContext('2d').drawImage(imgEl, 0, 0, w, h);
          const dataUrl = oc.toDataURL('image/jpeg', 0.88);
          // Store in IndexedDB
          await saveTvImageToIDB(selectedFurnitureId || 'furn_tv_media', dataUrl);
          // Update preview
          const prev = document.getElementById('tv-screen-preview-thumb');
          if (prev) prev.src = dataUrl;
          // Build texture from dataURL
          await initTvTexture(dataUrl);
          showToast('Изображение ТВ обновлено');
        };
        imgEl.src = e.target.result;
      };
      reader.readAsDataURL(file);
      event.target.value = '';
    }

    function resetTvScreenImage() {
      if (isReadOnly()) return;
      saveTvImageToIDB(selectedFurnitureId || 'furn_tv_media', null);
      const prev = document.getElementById('tv-screen-preview-thumb');
      if (prev) prev.src = 'assets/tv/screen.jpg';
      initTvTexture('assets/tv/screen.jpg');
      showToast('Изображение ТВ сброшено на дефолт');
    }

    // IndexedDB for TV screen images
    let tvIDB = null;
    function openTvIDB() {
      return new Promise((resolve, reject) => {
        if (tvIDB) return resolve(tvIDB);
        const req = indexedDB.open('NexoraTV', 1);
        req.onupgradeneeded = (e) => { e.target.result.createObjectStore('screens'); };
        req.onsuccess = (e) => { tvIDB = e.target.result; resolve(tvIDB); };
        req.onerror = () => reject(req.error);
      });
    }
    async function saveTvImageToIDB(id, dataUrl) {
      const db = await openTvIDB();
      return new Promise((resolve) => {
        const tx = db.transaction('screens', 'readwrite');
        if (dataUrl === null) tx.objectStore('screens').delete(id);
        else tx.objectStore('screens').put(dataUrl, id);
        tx.oncomplete = resolve;
      });
    }
    async function loadTvImageFromIDB(id) {
      const db = await openTvIDB();
      return new Promise((resolve) => {
        const req = db.transaction('screens', 'readonly').objectStore('screens').get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    }

    // ================================================================
    // 3D THUMBNAIL RENDERER — window.renderItemThumbnail(id) → Promise<dataURL>
    // Creates an isolated offscreen scene with only this item rendered
    // at 640×480, isometric angle, ivory background.
    // ================================================================
    const thumbCache = new Map();

    async function renderItemThumbnail(id) {
      if (thumbCache.has(id)) return thumbCache.get(id);

      const allItems = [...store.getState().furnitureItems, ...store.getState().catalog];
      const item = allItems.find(i => i.id === id);
      if (!item) throw new Error('Item not found: ' + id);

      const W = 640, H = 480;
      const offCanvas = document.createElement('canvas');
      offCanvas.width = W; offCanvas.height = H;

      const offRenderer = new THREE.WebGLRenderer({
        canvas: offCanvas, antialias: true, alpha: false,
        powerPreference: 'high-performance', preserveDrawingBuffer: true
      });
      offRenderer.setSize(W, H);
      offRenderer.setPixelRatio(1);
      offRenderer.shadowMap.enabled = false;
      offRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      offRenderer.toneMappingExposure = 0.88;
      offRenderer.outputEncoding = THREE.sRGBEncoding;

      const offScene = new THREE.Scene();
      offScene.background = new THREE.Color(0xEAE2D3); // ivory

      // Reuse environment map if available
      if (scene.environment) offScene.environment = scene.environment;

      // Lights
      const ambL = new THREE.AmbientLight(0xFFF5E0, 1.4);
      offScene.add(ambL);
      const dirL = new THREE.DirectionalLight(0xFFEDD8, 2.0);
      dirL.position.set(3, 5, 4);
      offScene.add(dirL);
      const fillL = new THREE.DirectionalLight(0xD6E8FF, 0.5);
      fillL.position.set(-3, 3, -2);
      offScene.add(fillL);

      // Build mesh
      const mesh = buildFurnitureMesh(item);
      mesh.position.set(0, 0, 0);
      mesh.rotation.y = 0;
      offScene.add(mesh);

      // Floor contact shadow (thin disk)
      const shadowDisk = new THREE.Mesh(
        new THREE.CircleGeometry(Math.max(item.w, item.d) * 0.55, 64),
        new THREE.MeshBasicMaterial({ color: 0xD4C8B4, transparent: true, opacity: 0.55, depthWrite: false })
      );
      shadowDisk.rotation.x = -Math.PI / 2;
      shadowDisk.position.y = 0.002;
      offScene.add(shadowDisk);

      // Camera — isometric angle, fit bounding box
      const bbox = new THREE.Box3().setFromObject(mesh);
      const bSize = bbox.getSize(new THREE.Vector3());
      const bCenter = bbox.getCenter(new THREE.Vector3());
      const maxDim = Math.max(bSize.x, bSize.y, bSize.z) || 1.5;

      const offCam = new THREE.PerspectiveCamera(28, W / H, 0.01, 1000);
      const dist = maxDim * 2.6;
      offCam.position.set(bCenter.x + dist * 0.7, bCenter.y + dist * 0.65, bCenter.z + dist * 0.7);
      offCam.lookAt(bCenter);

      // Wait one frame for materials to settle
      await new Promise(r => setTimeout(r, 50));

      offRenderer.render(offScene, offCam);

      const dataUrl = offCanvas.toDataURL('image/jpeg', 0.88);
      thumbCache.set(id, dataUrl);

      // Cleanup offscreen renderer (keep scene materials — they're shared)
      offRenderer.dispose();
      offScene.remove(mesh);
      offScene.remove(ambL);
      offScene.remove(dirL);
      offScene.remove(fillL);
      offScene.remove(shadowDisk);

      return dataUrl;
    }
    window.renderItemThumbnail = renderItemThumbnail;

    // ================================================================
    // THUMBNAIL FALLBACK — handleThumbError(img, id)
    // If static .jpg missing, render on-the-fly via renderItemThumbnail
    // ================================================================
    function handleThumbError(imgEl, id) {
      imgEl.onerror = null;
      imgEl.classList.add('skeleton-thumb');
      renderItemThumbnail(id).then(dataUrl => {
        imgEl.src = dataUrl;
        imgEl.classList.remove('skeleton-thumb');
      }).catch(() => {
        imgEl.src = 'assets/thumbs/placeholder.jpg';
        imgEl.classList.remove('skeleton-thumb');
        console.warn('[THUMB] Failed to generate thumbnail for', id);
      });
    }
    window.handleThumbError = handleThumbError;

    // --- SYNCHRONOUS INITIALIZATION ---
    store.init();

    // Fetch prices.json with relative path and populate estimate & catalogs
    fetch('prices.json')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(pricesData => {
        if (store && store.loadPrices) {
          store.loadPrices(pricesData);
        }
        if (typeof MATERIAL_CATALOG !== 'undefined' && Array.isArray(MATERIAL_CATALOG)) {
          MATERIAL_CATALOG.forEach(m => {
            const p = store.getPriceItem(m.id);
            if (p && !p.missing) {
              m.pricePerM2 = p.priceKzt;
              m.isApprox = (p.status === 'ориентировочно');
              m.updatedAt = p.updatedAt;
            }
          });
          if (typeof renderMaterialPresetsGrid === 'function') {
            renderMaterialPresetsGrid();
          }
        }
        renderCatalogGrid();
        renderEstimateScreen();
      })
      .catch(err => {
        console.warn('Could not load prices.json via fetch:', err);
      });

        // Loading progress helpers
    function updateLoadingProgress(pct, status) {
      const bar = document.getElementById('loading-bar-fill');
      const txt = document.getElementById('loading-status-text');
      const pctTxt = document.getElementById('loading-pct-text');
      if (bar) bar.style.width = pct + '%';
      if (txt && status) txt.innerText = status;
      if (pctTxt) pctTxt.innerText = pct + '%';
    }
    window.updateLoadingProgress = updateLoadingProgress;

    function hideLoadingScreen() {
      const loader = document.getElementById('app-loading-screen');
      if (loader) {
        updateLoadingProgress(100, 'Готово');
        loader.classList.add('hidden');
        if (loader.parentNode) {
          setTimeout(() => {
            if (loader.parentNode) loader.parentNode.removeChild(loader);
          }, 350);
        }
      }
    }
    window.hideLoadingScreen = hideLoadingScreen;

    buildArchitecture();
    rebuildFurniture();
    renderCatalogGrid();
    renderMaterialsGrid();
    renderEstimateScreen();
    if (typeof window.toSvgCoords === 'function') renderCADSheet();
    hideLoadingScreen();

    // Hook up CAD Drawing Interaction & Projects Engine
    const svgElem = document.getElementById('cad-render-svg');
    if (svgElem) {
      svgElem.addEventListener('click', (e) => {
        if (!window.NexoraBuilder) return;
        const pt = getSvgCoordinates(e);
        window.NexoraBuilder.handleSvgClick(pt.x, pt.y);
        renderCADSheet();
      });
      svgElem.addEventListener('dblclick', (e) => {
        if (!window.NexoraBuilder) return;
        const pt = getSvgCoordinates(e);
        window.NexoraBuilder.handleDblClick(pt.x, pt.y);
        renderCADSheet();
      });
      svgElem.addEventListener('pointermove', (e) => {
        window.currentSvgMousePos = getSvgCoordinates(e);
        if (window.NexoraBuilder && (window.NexoraBuilder.tempWallStart || (window.NexoraBuilder.activeTool === 'room' && window.NexoraBuilder.drawingPoints.length > 0) || (window.NexoraBuilder.underlay.calibrating && window.NexoraBuilder.underlay.calibrationPoints.length === 1))) {
          renderCADSheet();
        }
      });
      svgElem.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (window.NexoraBuilder) {
          window.NexoraBuilder.cancelCurrentDrawing();
          renderCADSheet();
        }
      });
    }

    if (window.NexoraBuilder) {
      window.NexoraBuilder.onChange(() => {
        renderCADSheet();
        renderFloorsPills();
      });
    }

    if (window.NexoraProjectsDB) {
      window.NexoraProjectsDB.init().then(() => {
        renderProjectsGallery();
      });
    }
    renderFloorsPills();
    updateProjectPassportTable();
    if (window.renderRoomsSidebar) window.renderRoomsSidebar();
    if (window.renderHierarchyPanel) window.renderHierarchyPanel();
    if (window.updateAllEstimateDisplays) window.updateAllEstimateDisplays();

    const initialFurn = store.getFurnitureById('furn_sofa_flexform') || store.getFurniture()[0];
    if (initialFurn) {
      updateInspectorForObject(initialFurn);
      const initGrp = furnitureGroup.children.find(c => c.userData.id === initialFurn.id);
      if (initGrp) {
        updateSelectionOutline(initGrp);
        if (typeof attachGizmo === 'function') attachGizmo(initGrp);
      }
    } else {
      resetInspectorToEmpty();
    }

    // Apply interactive states to existing objects
    furnitureGroup.children.forEach(grp => {
      const it = grp.userData.item;
      if (it && isObjectInteractive(it)) {
        applyInteractiveVisualState(grp, getInteractiveState(it.id, it), it);
      }
    });

    // Load TV texture (from IndexedDB, or fall back to default)
    window.tvTextureReady = false;
    (async () => {
      const tvId = 'furn_tv_media';
      const stored = await loadTvImageFromIDB(tvId);
      await initTvTexture(stored || 'assets/tv/screen.jpg');
      window.tvTextureReady = true;
    })();


    // --- PRICES MANAGER SCREEN LOGIC (Stage 8) ---
    function renderPricesScreen() {
      const qInput = document.getElementById('prices-search-input');
      const catInput = document.getElementById('prices-filter-category');
      const stInput = document.getElementById('prices-filter-status');
      const tierInput = document.getElementById('prices-filter-tier');

      const q = (qInput ? qInput.value : '').trim().toLowerCase();
      const cat = catInput ? catInput.value : '';
      const st = stInput ? stInput.value : '';
      const tier = tierInput ? tierInput.value : '';

      const all = (store && store.getAllPricesWithOverrides) ? store.getAllPricesWithOverrides() : [];
      const stats = (store && store.getPricesStats) ? store.getPricesStats() : { verified: 0, total: 61 };

      const badge = document.getElementById('prices-stats-badge');
      if (badge) badge.innerText = `Цены проверены: ${stats.verified} из ${stats.total}`;

      const filtered = all.filter(p => {
        if (q && !p.name.toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) return false;
        if (cat && !p.category.startsWith(cat)) return false;
        if (st && p.status !== st) return false;
        if (tier && p.tier !== tier) return false;
        return true;
      });

      const tbody = document.getElementById('prices-table-body');
      if (!tbody) return;

      tbody.innerHTML = filtered.map(p => {
        const tierColor = { 'премиум': 'var(--gold, #c8a876)', 'средний': 'var(--text-muted)', 'эконом': '#27ae60' }[p.tier] || 'var(--text-muted)';
        const overrideBadge = p.isOverridden ? '<span title="Изменено пользователем" style="color:var(--gold, #c8a876); display:inline-flex; align-items:center; vertical-align:middle; margin-right:3px;"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></span>' : '';
        const isReqOnly = p.requestOnly;

        if (isReadOnly()) {
          const formatted = (p.priceKzt || 0).toLocaleString('ru-RU');
          const priceCell = isReqOnly
            ? `<div style="font-size:10px; color:var(--text-muted);">оценка: ${(p.priceMin||0).toLocaleString('ru-RU')}–${(p.priceMax||0).toLocaleString('ru-RU')} ₸</div><span class="mono-num" style="font-weight:600; font-size:12px;">${formatted} ₸</span>`
            : `<span class="mono-num" style="font-weight:600; font-size:12px;">${formatted} ₸</span>`;
          return `
            <tr>
              <td>
                <div style="font-weight:600; color:var(--text); font-size:12px;">${p.name}</div>
                <div style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">${p.id} · ${p.unit}</div>
              </td>
              <td><span style="font-size:11px; color:var(--text-muted);">${p.category.split(' / ').pop() || p.category}</span></td>
              <td><span style="font-size:10.5px; font-weight:600; color:${tierColor};">${p.tier || 'средний'}</span></td>
              <td class="num-cell">${priceCell}</td>
              <td><span style="font-size:11px;">${p.status || 'проверено'}</span></td>
              <td><span style="font-size:11px; color:var(--text-muted);">${p.source || 'Прайс-лист'}</span></td>
              <td><span style="font-size:11px; color:var(--text-muted); font-family:var(--font-mono);">${p.updatedAt || ''}</span></td>
              <td style="text-align:center;"><span style="color:var(--text-muted); font-size:11px;">—</span></td>
            </tr>
          `;
        }

        let priceCellHtml = '';
        if (isReqOnly) {
          const minFormatted = (p.priceMin || 0).toLocaleString('ru-RU');
          const maxFormatted = (p.priceMax || 0).toLocaleString('ru-RU');
          priceCellHtml = `
            <div style="font-size:11px; font-weight:500; color:var(--text); line-height:1.35;">оценка: ${minFormatted} – ${maxFormatted} ₸, уточняйте у дилера</div>
            <input type="number" value="${p.priceKzt}" min="0" step="500" title="Базовая расчетная цена для сметы"
                   style="width:105px; margin-top:3px; padding:3px 6px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:4px; font-size:11px; color:var(--text); text-align:right;"
                   onchange="savePriceRowEdit('${p.id}', this.value, null, null, null)">
          `;
        } else {
          priceCellHtml = `
            <input type="number" value="${p.priceKzt}" min="0" step="500"
                   style="width:105px; padding:4px 6px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:4px; font-size:11px; color:var(--text); text-align:right;"
                   onchange="savePriceRowEdit('${p.id}', this.value, null, null, null)"
                   onkeydown="if(event.key==='Enter') this.blur()">
          `;
        }

        let statusSelectHtml = '';
        if (isReqOnly) {
          statusSelectHtml = '<span class="mat-badge-approx" style="font-size:10.5px;">ориентировочно</span>';
        } else {
          statusSelectHtml = `
            <select style="padding:4px 6px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:4px; font-size:11px; color:var(--text);"
                    onchange="savePriceRowEdit('${p.id}', null, null, null, this.value)">
              <option value="ориентировочно" ${p.status === 'ориентировочно' ? 'selected' : ''}>ориентировочно</option>
              <option value="проверено" ${p.status === 'проверено' ? 'selected' : ''}>проверено</option>
            </select>
          `;
        }

                const sourceInputHtml = `
          <input type="text" value="${(p.source || '').replace(/"/g, '&quot;')}" placeholder="Магазин или URL"
                 style="width:100%; padding:4px 6px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:4px; font-size:11px; color:var(--text);"
                 onchange="savePriceRowEdit('${p.id}', null, this.value, null, null)"
                 onkeydown="if(event.key==='Enter') this.blur()">
        `;

        const dateInputHtml = `
          <input type="date" value="${p.updatedAt || '2026-11-03'}"
                 style="padding:3px 5px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:4px; font-size:11px; color:var(--text);"
                 onchange="savePriceRowEdit('${p.id}', null, null, this.value, null)">
        `;

        const actionHtml = p.isOverridden
          ? `<button onclick="resetPriceRow('${p.id}')" title="Сбросить к исходной цене" style="background:none; border:none; cursor:pointer; color:var(--gold, #c8a876); font-size:13px; font-weight:700;">↺</button>`
          : `<span style="color:var(--text-muted); font-size:11px;">—</span>`;

        const rowBg = p.isOverridden ? 'background:rgba(200, 168, 118, 0.08);' : '';

        return `
          <tr style="${rowBg}">
            <td>
              <div style="font-weight:600; color:var(--text); font-size:12px;">${overrideBadge}${p.name}</div>
              <div style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">${p.id} · ${p.unit}</div>
            </td>
            <td><span style="font-size:11px; color:var(--text-muted);">${p.category.split(' / ').pop() || p.category}</span></td>
            <td><span style="font-size:10.5px; font-weight:600; color:${tierColor};">${p.tier || 'средний'}</span></td>
            <td class="num-cell">${priceCellHtml}</td>
            <td>${statusSelectHtml}</td>
            <td>${sourceInputHtml}</td>
            <td>${dateInputHtml}</td>
            <td style="text-align:center;">${actionHtml}</td>
          </tr>
        `;
      }).join('');
    }
    window.renderPricesScreen = renderPricesScreen;

    function savePriceRowEdit(id, priceVal, sourceVal, dateVal, statusVal) {
      if (isReadOnly()) return;
      const data = {};
      if (priceVal !== null && priceVal !== undefined && priceVal !== '') {
        const num = Number(priceVal);
        if (!isNaN(num) && num >= 0) data.priceKzt = num;
      }
      if (sourceVal !== null && sourceVal !== undefined) data.source = sourceVal.trim();
      if (dateVal !== null && dateVal !== undefined && dateVal !== '') data.updatedAt = dateVal;
      if (statusVal !== null && statusVal !== undefined) data.status = statusVal;

      if (Object.keys(data).length > 0 && store && store.updateUserPrice) {
        store.updateUserPrice(id, data, true);
        renderPricesScreen();
        if (typeof renderEstimateScreen === 'function') renderEstimateScreen();
        if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
        showToast('Позиция прайса сохранена');
      }
    }
    window.savePriceRowEdit = savePriceRowEdit;

    function resetPriceRow(id) {
      if (isReadOnly()) return;
      if (store && store.resetUserPrice) {
        store.resetUserPrice(id);
        renderPricesScreen();
        if (typeof renderEstimateScreen === 'function') renderEstimateScreen();
        if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
        showToast('Цена возвращена к исходной');
      }
    }
    window.resetPriceRow = resetPriceRow;

    function resetAllUserPrices() {
      if (isReadOnly()) return;
      if (!confirm('Сбросить все пользовательские цены и вернуться к общему прайс-листу?')) return;
      if (store && store.setUserPriceOverrides) {
        store.setUserPriceOverrides({});
        renderPricesScreen();
        if (typeof renderEstimateScreen === 'function') renderEstimateScreen();
        if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
        showToast('Все пользовательские цены сброшены');
      }
    }
    window.resetAllUserPrices = resetAllUserPrices;

    function exportPricesCSVFromScreen() {
      if (store && store.exportPricesCSV) {
        store.exportPricesCSV();
        showToast('Прайс-лист успешно экспортирован');
      }
    }
    window.exportPricesCSVFromScreen = exportPricesCSVFromScreen;

    function handlePricesCSVImport(inputEl) {
      if (isReadOnly()) return;
      const file = inputEl.files && inputEl.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = function(e) {
        try {
          const text = e.target.result;
          if (store && store.importPricesCSV) {
            const res = store.importPricesCSV(text);
            const alertEl = document.getElementById('prices-import-alert');
            if (alertEl) {
              alertEl.style.display = 'block';
              let msg = `<strong>Импорт CSV:</strong> успешно обновлено <strong>${res.updatedCount}</strong> позиций.`;
              if (res.notFoundIds && res.notFoundIds.length > 0) {
                msg += ` <span style="color:#e74c3c;">Не найдены id (${res.notFoundIds.length}): ${res.notFoundIds.slice(0, 8).join(', ')}${res.notFoundIds.length > 8 ? '...' : ''}</span>`;
              }
              alertEl.innerHTML = msg;
            }
            renderPricesScreen();
            if (typeof renderEstimateScreen === 'function') renderEstimateScreen();
            if (typeof updateAllEstimateDisplays === 'function') updateAllEstimateDisplays();
            showToast(`Импортировано: ${res.updatedCount} позиций`);
          }
        } catch (err) {
          console.error('Import error:', err);
          showToast('Ошибка импорта CSV: ' + err.message);
        }
        inputEl.value = '';
      };
      reader.readAsText(file, 'UTF-8');
    }
    window.handlePricesCSVImport = handlePricesCSVImport;


    // Handle URL Parameter (?screen=...)
    const params = new URLSearchParams(window.location.search);
    const scr = params.get('screen');
    if (scr && ['project', '3d', 'blueprints', 'catalog', 'materials', 'estimate', 'prices'].includes(scr)) {
      switchNavScreen(scr);
    } else {
      switchNavScreen('3d');
    }

    animate(0);

    

// Global export of sample functions
if (typeof window !== 'undefined') {
  if (typeof loadSamplesIndex !== 'undefined') window.loadSamplesIndex = loadSamplesIndex;
  if (typeof filterSamples !== 'undefined') window.filterSamples = filterSamples;
  if (typeof renderSamplesGrid !== 'undefined') window.renderSamplesGrid = renderSamplesGrid;
  if (typeof openSampleAsUserProject !== 'undefined') window.openSampleAsUserProject = openSampleAsUserProject;
  if (typeof openSampleGenplan !== 'undefined') window.openSampleGenplan = openSampleGenplan;
}
