const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'index.html');
let content = fs.readFileSync(indexPath, 'utf8');

// 1. In <head>, update meta tags and defer non-critical scripts
const oldHeadScripts = `<script src="vendor/GLTFLoader.js"></script>
  <script src="vendor/DRACOLoader.js"></script>
  <script src="vendor/RGBELoader.js"></script>
  <script src="vendor/tween.umd.js"></script>
  <script src="vendor/TransformControls.js"></script>

  <!-- Architectural Data Engine -->
  <script src="nexora-data.js"></script>
  <script src="nexora-projects.js"></script>
  <script src="nexora-builder.js"></script>

  <!-- Supabase Cloud Sync & Authentication -->
  <script src="vendor/supabase.min.js"></script>
  <script src="supabase-config.js"></script>
  <script src="nexora-supabase.js"></script>`;

const newHeadScripts = `<script src="vendor/GLTFLoader.js" defer></script>
  <script src="vendor/DRACOLoader.js" defer></script>
  <script src="vendor/RGBELoader.js" defer></script>
  <script src="vendor/tween.umd.js"></script>
  <script src="vendor/TransformControls.js"></script>

  <!-- Architectural Data Engine -->
  <script src="nexora-data.js"></script>
  <script src="nexora-projects.js"></script>
  <script src="nexora-builder.js" defer></script>

  <!-- Supabase Cloud Sync & Authentication (Deferred) -->
  <script src="vendor/supabase.min.js" defer></script>
  <script src="supabase-config.js" defer></script>
  <script src="nexora-supabase.js" defer></script>`;

// Normalize CRLF for replacement
content = content.replace(
  '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
  `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
  <link rel="manifest" href="manifest.webmanifest">
  <meta name="theme-color" content="#1A1B1E">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <link rel="apple-touch-icon" href="assets/icon-192.png">`
);

// Replace head scripts
content = content.replace(
  /<script src="vendor\/GLTFLoader\.js"><\/script>[\s\S]*?<script src="nexora-supabase\.js"><\/script>/,
  newHeadScripts
);

// 2. Add loading screen styles
const loadingStyles = `
    /* App Loading Screen (Quiet Luxury) */
    .app-loading-overlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: #111215;
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.4s ease;
    }
    .app-loading-overlay.hidden {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }
    .loading-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      width: 320px;
      padding: 24px;
      text-align: center;
    }
    .loading-logo {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .loading-brand {
      font-family: var(--font-display, 'Cormorant Garamond', Georgia, serif);
      font-size: 22px;
      letter-spacing: 2.5px;
      color: #EDE5D6;
      font-weight: 600;
    }
    .loading-status {
      font-size: 13px;
      color: #9E9B95;
      min-height: 18px;
    }
    .loading-bar-track {
      width: 100%;
      height: 3px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 2px;
      overflow: hidden;
    }
    .loading-bar-fill {
      height: 100%;
      background: #B8755A;
      width: 25%;
      transition: width 0.25s ease;
    }
    .loading-percentage {
      font-family: var(--font-mono, monospace);
      font-size: 12px;
      color: #9E9B95;
    }
`;

content = content.replace('/* Screen Typography:', loadingStyles + '\n    /* Screen Typography:');

// 3. Add loading overlay markup right after <body>
const loadingHtml = `
  <!-- Loading Screen Overlay -->
  <div id="app-loading-screen" class="app-loading-overlay">
    <div class="loading-card">
      <div class="loading-logo">
        <div class="logo-mark"><span>N</span></div>
        <span class="loading-brand">NEXORA HOME</span>
      </div>
      <div class="loading-status" id="loading-status-text">Инициализация архитектурной студии...</div>
      <div class="loading-bar-track">
        <div class="loading-bar-fill" id="loading-bar-fill" style="width: 25%;"></div>
      </div>
      <div class="loading-percentage" id="loading-pct-text">25%</div>
    </div>
  </div>
`;

content = content.replace('<body>', '<body>\n' + loadingHtml);

// 4. Update PBR texturing with on-demand lazy loader & caching
const oldPbrSection = `    // --- PBR TEXTURE ENGINE & SHARED MATERIALS (CC0 Poly Haven / ambientCG) ---
    const texLoader = new THREE.TextureLoader();
    let maxAniso = 16;

    function loadPbrSet(folder, tileWM = 1.0, tileDM = 1.0) {
      function loadTex(file, isColor = false) {
        const t = texLoader.load(\`assets/textures/\${folder}/\${file}\`);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        if (isColor) {
          t.encoding = THREE.sRGBEncoding;
        }
        t.anisotropy = maxAniso;
        return t;
      }
      return {
        folder,
        tileWM,
        tileDM,
        color: loadTex('color.jpg', true),
        normal: loadTex('normal.jpg', false),
        roughness: loadTex('roughness.jpg', false),
        ao: loadTex('ao.jpg', false)
      };
    }

    // CC0 1K PBR Texture Sets
    const pbrSets = {
      oak: loadPbrSet('parquet_oak', 1.0, 1.0),
      walnut: loadPbrSet('wood_walnut', 1.0, 1.0),
      travertine: loadPbrSet('travertine', 1.2, 1.2),
      marble: loadPbrSet('marble_calacatta', 1.2, 1.2),
      microcement: loadPbrSet('microcement', 1.0, 1.0),
      plaster: loadPbrSet('plaster', 2.0, 2.0),
      fabric: loadPbrSet('fabric', 0.8, 0.8),
      leather: loadPbrSet('leather', 0.8, 0.8),
      slats: loadPbrSet('wood_slats', 1.0, 1.0)
    };`;

const newPbrSection = `    // --- PBR TEXTURE ENGINE & LAZY ON-DEMAND TEXTURE CACHE ---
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
          if (!_color) _color = getCachedSharedTexture(\`assets/textures/\${folder}/color.jpg\`, true);
          return _color;
        },
        get normal() {
          if (!_normal) _normal = getCachedSharedTexture(\`assets/textures/\${folder}/normal.jpg\`, false);
          return _normal;
        },
        get roughness() {
          if (!_roughness) _roughness = getCachedSharedTexture(\`assets/textures/\${folder}/roughness.jpg\`, false);
          return _roughness;
        },
        get ao() {
          if (!_ao) _ao = getCachedSharedTexture(\`assets/textures/\${folder}/ao.jpg\`, false);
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
    });`;

content = content.replace(oldPbrSection.replace(/\r?\n/g, '\r\n'), newPbrSection.replace(/\n/g, '\r\n'));
if (!content.includes('globalTextureCache')) {
  content = content.replace(oldPbrSection.replace(/\r?\n/g, '\n'), newPbrSection);
}

// 5. Defer Studio HDR map load to after first render
const oldHdr = `    // Architectural Studio Lighting Environment (PMREM)
    if (THREE.RGBELoader) {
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
    }`;

const newHdr = `    // Architectural Studio Lighting Environment (PMREM - Deferred for fast initial 3D paint)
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
    }`;

content = content.replace(oldHdr.replace(/\r?\n/g, '\r\n'), newHdr.replace(/\n/g, '\r\n'));
if (!content.includes('loadStudioEnvMapDeferred')) {
  content = content.replace(oldHdr.replace(/\r?\n/g, '\n'), newHdr);
}

// 6. Floor material cache
const oldFloorMat = `    // Calculate real-world repeat per room floor with dedicated textures
    function createFloorPbrMaterial(pbrSet, widthM, depthM, roughnessVal = 0.42) {
      const folderName = pbrSet.folder || 'parquet_oak';
      const repX = Number((widthM / (pbrSet.tileWM || 1.0)).toFixed(2));
      const repY = Number((depthM / (pbrSet.tileDM || 1.0)).toFixed(2));

      function loadFloorTex(file, isColor = false) {
        const t = texLoader.load(\`assets/textures/\${folderName}/\${file}\`);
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
        name: \`floor_\${folderName}_\${repX}x\${repY}\`,
        map: loadFloorTex('color.jpg', true),
        normalMap: loadFloorTex('normal.jpg', false),
        roughnessMap: loadFloorTex('roughness.jpg', false),
        aoMap: loadFloorTex('ao.jpg', false),
        aoMapIntensity: 1.0,
        roughness: roughnessVal,
        metalness: 0.02
      });
      return mat;
    }`;

const newFloorMat = `    // Calculate real-world repeat per room floor with dedicated cached materials
    const floorMaterialCache = new Map();
    function createFloorPbrMaterial(pbrSet, widthM, depthM, roughnessVal = 0.42) {
      const folderName = pbrSet.folder || 'parquet_oak';
      const repX = Number((widthM / (pbrSet.tileWM || 1.0)).toFixed(2));
      const repY = Number((depthM / (pbrSet.tileDM || 1.0)).toFixed(2));
      const cacheKey = \`\${folderName}_\${repX}x\${repY}_\${roughnessVal}\`;
      if (floorMaterialCache.has(cacheKey)) {
        return floorMaterialCache.get(cacheKey);
      }

      function loadFloorTex(file, isColor = false) {
        const texKey = \`\${folderName}_\${file}_\${repX}x\${repY}\`;
        if (globalTextureCache.has(texKey)) return globalTextureCache.get(texKey);
        const t = texLoader.load(\`assets/textures/\${folderName}/\${file}\`);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repX, repY);
        if (isColor) {
          t.encoding = THREE.sRGBEncoding;
        }
        t.anisotropy = maxAniso;
        globalTextureCache.set(texKey, t);
        return t;
      }

      const mat = new THREE.MeshStandardMaterial({
        name: \`floor_\${folderName}_\${repX}x\${repY}\`,
        map: loadFloorTex('color.jpg', true),
        normalMap: loadFloorTex('normal.jpg', false),
        roughnessMap: loadFloorTex('roughness.jpg', false),
        aoMap: loadFloorTex('ao.jpg', false),
        aoMapIntensity: 1.0,
        roughness: roughnessVal,
        metalness: 0.02
      });
      floorMaterialCache.set(cacheKey, mat);
      return mat;
    }`;

content = content.replace(oldFloorMat.replace(/\r?\n/g, '\r\n'), newFloorMat.replace(/\n/g, '\r\n'));
if (!content.includes('floorMaterialCache')) {
  content = content.replace(oldFloorMat.replace(/\r?\n/g, '\n'), newFloorMat);
}

// 7. Loading helpers & deferred prices.json initialization
const oldInitSection = `    // Load real prices from prices.json and update catalogs
    fetch('prices.json')
      .then(res => res.json())
      .then(prices => {
        if (typeof window.NexoraStore !== 'undefined' && typeof window.NexoraStore.setCatalogPrices === 'function') {
          window.NexoraStore.setCatalogPrices(prices);
        }
        if (typeof CATALOG_ITEMS !== 'undefined') {
          CATALOG_ITEMS.forEach(it => {
            const p = store.getPriceItem(it.id);
            if (p && !p.missing) {
              it.priceKzt = p.priceKzt;
              it.isApprox = (p.status === 'ориентировочно');
              it.updatedAt = p.updatedAt;
            }
          });
        }
        if (typeof MATERIAL_CATALOG !== 'undefined') {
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

    buildArchitecture();
    rebuildFurniture();
    renderCatalogGrid();
    renderMaterialsGrid();
    renderEstimateScreen();
    renderCADSheet();`;

const newInitSection = `    // Loading progress helpers
    function updateLoadingProgress(pct, status) {
      const bar = document.getElementById('loading-bar-fill');
      const txt = document.getElementById('loading-status-text');
      const pctTxt = document.getElementById('loading-pct-text');
      if (bar) bar.style.width = pct + '%';
      if (txt && status) txt.innerText = status;
      if (pctTxt) pctTxt.innerText = pct + '%';
    }

    function hideLoadingScreen() {
      const loader = document.getElementById('app-loading-screen');
      if (loader) {
        updateLoadingProgress(100, 'Готово');
        setTimeout(() => {
          loader.classList.add('hidden');
          setTimeout(() => {
            if (loader.parentNode) loader.parentNode.removeChild(loader);
          }, 400);
        }, 150);
      }
    }

    // Deferred non-blocking prices.json loading
    function loadPricesDeferred() {
      fetch('prices.json')
        .then(res => res.json())
        .then(prices => {
          if (typeof window.NexoraStore !== 'undefined' && typeof window.NexoraStore.setCatalogPrices === 'function') {
            window.NexoraStore.setCatalogPrices(prices);
          }
          if (typeof CATALOG_ITEMS !== 'undefined') {
            CATALOG_ITEMS.forEach(it => {
              const p = store.getPriceItem(it.id);
              if (p && !p.missing) {
                it.priceKzt = p.priceKzt;
                it.isApprox = (p.status === 'ориентировочно');
                it.updatedAt = p.updatedAt;
              }
            });
          }
          if (typeof MATERIAL_CATALOG !== 'undefined') {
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
          if (window.currentScreen === 'estimate') {
            renderEstimateScreen();
          }
        })
        .catch(err => {
          console.warn('Could not load prices.json via fetch:', err);
        });
    }

    updateLoadingProgress(45, 'Построение архитектуры...');
    buildArchitecture();
    updateLoadingProgress(75, 'Расстановка интерьера...');
    rebuildFurniture();
    updateLoadingProgress(90, 'Формирование каталогов...');
    renderCatalogGrid();
    renderMaterialsGrid();
    
    // Immediate 3D ready: hide loading overlay
    hideLoadingScreen();

    // Deferred tasks (blueprints/estimate/prices do not delay 3D scene)
    if ('requestIdleCallback' in window) {
      requestIdleCallback(loadPricesDeferred);
    } else {
      setTimeout(loadPricesDeferred, 300);
    }`;

content = content.replace(oldInitSection.replace(/\r?\n/g, '\r\n'), newInitSection.replace(/\n/g, '\r\n'));
if (!content.includes('updateLoadingProgress')) {
  content = content.replace(oldInitSection.replace(/\r?\n/g, '\n'), newInitSection);
}

// 8. Register Service Worker at end of body
const swRegistration = `
  <!-- PWA Service Worker Registration -->
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(err => {
          console.warn('ServiceWorker registration failed:', err);
        });
      });
    }
  </script>
</body>`;

content = content.replace('</body>', swRegistration);

fs.writeFileSync(indexPath, content, 'utf8');
console.log('Part 1 optimizations successfully applied to index.html');
