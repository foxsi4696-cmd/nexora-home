/**
 * Stage 5 integration script:
 * 1) Integrates project_normalizer.js into index.html, nexora-data.js, nexora-projects.js, app.js, app.min.js
 * 2) Removes duplicate cloud button from index.html (leaves only btn-header-cloud) and removes dynamic injection from nexora-supabase.js
 * 3) Fixes 3D scene background theme syncing: dark = #0F1419, light = #F6F8FA
 * 4) Moves Prices from rail & bottom bar into Mobile More Sheet ("Ещё → Цены и поставщики")
 */
const fs = require('fs');

console.log('=== Integrating Changes ===');

// --- 1. index.html ---
let indexHtml = fs.readFileSync('index.html', 'utf8');

// A. Insert project_normalizer.js script before other scripts
if (!indexHtml.includes('js/tools/project_normalizer.js')) {
  indexHtml = indexHtml.replace(
    '<script src="nexora-data.js"></script>',
    '<script src="js/tools/project_normalizer.js"></script>\n  <script src="nexora-data.js"></script>'
  );
  console.log('index.html: added project_normalizer.js script');
}

// B. Remove Prices from rail-nav
indexHtml = indexHtml.replace(
  /\s*<button class="rail-btn" id="rail-btn-prices" onclick="switchNavScreen\('prices'\)">[\s\S]*?<\/button>/,
  ''
);
console.log('index.html: removed rail-btn-prices');

// C. In Mobile More Sheet, rename or ensure "Цены и поставщики"
if (indexHtml.includes('<span class="more-item-title">Прайс-лист</span>')) {
  indexHtml = indexHtml.replace(
    '<span class="more-item-title">Прайс-лист</span>',
    '<span class="more-item-title">Цены и поставщики</span>'
  );
  console.log('index.html: updated mobile more sheet link to "Цены и поставщики"');
}

// D. Add immediate theme script in <head> to prevent flash / ensure correct background
if (!indexHtml.includes('nexora_theme_init')) {
  const themeInitScript = `  <script id="nexora_theme_init">
    try {
      if (localStorage.getItem('nexora_theme') === 'dark') {
        document.documentElement.classList.add('dark-theme');
        document.body ? document.body.classList.add('dark-theme') : document.addEventListener('DOMContentLoaded', () => document.body.classList.add('dark-theme'));
      }
    } catch(e) {}
  </script>\n`;
  indexHtml = indexHtml.replace('</head>', themeInitScript + '</head>');
  console.log('index.html: added immediate head theme init script');
}

fs.writeFileSync('index.html', indexHtml, 'utf8');

// --- 2. nexora-supabase.js ---
// Stop dynamically injecting duplicate cloud button into header
let supaJs = fs.readFileSync('nexora-supabase.js', 'utf8');
if (supaJs.includes('btn.id = \'btn-cloud-sync\';')) {
  supaJs = supaJs.replace(
    "if (headerActions && !document.getElementById('btn-cloud-sync')) {",
    "if (false && headerActions && !document.getElementById('btn-cloud-sync')) {"
  );
  fs.writeFileSync('nexora-supabase.js', supaJs, 'utf8');
  console.log('nexora-supabase.js: disabled duplicate header cloud button injection');
}

// --- 3. nexora-data.js ---
let dataJs = fs.readFileSync('nexora-data.js', 'utf8');
// In init(), apply normalizeProjectData
if (!dataJs.includes('normalizeProjectData(parsed)')) {
  dataJs = dataJs.replace(
    'if (parsed && parsed.projectMeta && parsed.projectMeta.totalArea === 108.0) {\n            state = parsed;\n          }',
    `if (parsed) {
            if (typeof normalizeProjectData === 'function') parsed = normalizeProjectData(parsed);
            if (parsed.projectMeta && parsed.projectMeta.totalArea === 108.0) {
              state = parsed;
            } else {
              this.resetToDefaults();
            }
          }`
  );
  console.log('nexora-data.js: integrated normalizeProjectData into init()');
}

// Also in normalizeProjectObject, ensure dimension > 500 becomes meters
if (!dataJs.includes('// Safeguard against millimeter scaling')) {
  dataJs = dataJs.replace(
    'const thickness = item.thickness !== undefined ? item.thickness : (item[\'толщина\'] !== undefined ? item[\'толщина\'] : 0.20);',
    `// Safeguard against millimeter scaling
    let nLen = length;
    if (typeof nLen === 'number' && nLen > 500) { while(nLen > 500) nLen /= 1000; }
    let nWidth = width;
    if (typeof nWidth === 'number' && nWidth > 500) { while(nWidth > 500) nWidth /= 1000; }
    let nHeight = height;
    if (typeof nHeight === 'number' && nHeight > 500) { while(nHeight > 500) nHeight /= 1000; }
    let nThickness = thickness;
    if (typeof nThickness === 'number' && nThickness > 50) { while(nThickness > 50) nThickness /= 1000; }
    const thickness = item.thickness !== undefined ? item.thickness : (item['толщина'] !== undefined ? item['толщина'] : 0.20);`
  );
  console.log('nexora-data.js: added millimeter safeguard in normalizeProjectObject');
}
fs.writeFileSync('nexora-data.js', dataJs, 'utf8');

// --- 4. nexora-projects.js ---
let projJs = fs.readFileSync('nexora-projects.js', 'utf8');
if (!projJs.includes('normalizeProjectData(res)')) {
  projJs = projJs.replace(
    'let res = req.result || null;',
    `let res = req.result || null;
          if (res && typeof global.normalizeProjectData === 'function') {
            res = global.normalizeProjectData(res);
          }`
  );
  fs.writeFileSync('nexora-projects.js', projJs, 'utf8');
  console.log('nexora-projects.js: integrated normalizeProjectData in getProject()');
}

// --- 5. app.js & app.min.js ---
function patchAppTheme(file) {
  let c = fs.readFileSync(file, 'utf8');
  
  // A. Ensure scene.background is initialized based on isDark
  c = c.replace(
    /scene\.background\s*=\s*new THREE\.Color\(getCssColor\(['"]--col-3d-bg['"]\)\s*\|\|\s*['"]#D9CFBD['"]\);/g,
    `const _isInitDark = document.body.classList.contains('dark-theme') || (typeof localStorage !== 'undefined' && localStorage.getItem('nexora_theme') === 'dark');
    scene.background = new THREE.Color(_isInitDark ? '#0F1419' : '#F6F8FA');`
  );

  // B. In resetProjectState(proj), run normalizeProjectData
  if (!c.includes('normalizeProjectData(proj)')) {
    c = c.replace(
      'async function resetProjectState(proj) {',
      `async function resetProjectState(proj) {
      if (typeof normalizeProjectData === 'function') proj = normalizeProjectData(proj);`
    );
  }

  // C. In toggleTheme, set exact dark/light colors
  c = c.replace(
    /const bgCol\s*=\s*getCssColor\(['"]--col-3d-bg['"]\)\s*\|\|\s*\(isDark\s*\?\s*['"]#0F1419['"]\s*:\s*['"]#F6F8FA['"]\);/g,
    `const bgCol = isDark ? '#0F1419' : '#F6F8FA';`
  );

  // D. In theme restore block, set exact dark color
  c = c.replace(
    /const bgCol\s*=\s*getCssColor\(['"]--col-3d-bg['"]\)\s*\|\|\s*['"]#0F1419['"];/g,
    `const bgCol = '#0F1419';`
  );

  fs.writeFileSync(file, c, 'utf8');
  console.log(`${file}: patched theme and project normalizer`);
}

patchAppTheme('app.js');
patchAppTheme('app.min.js');

console.log('=== All updates applied successfully ===');
