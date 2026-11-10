const fs = require('fs');
const path = require('path');

const htmlPath = path.join(__dirname, '..', 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

// 1. Add preloads in <head>
if (!html.includes('rel="preload" href="app.min.css"')) {
  const headPreloads = 
    `  <!-- Performance: Critical Preloads (Stage 4) -->\r\n` +
    `  <link rel="preload" href="tokens.css" as="style">\r\n` +
    `  <link rel="preload" href="app.min.css" as="style">\r\n` +
    `  <link rel="preload" href="vendor/three.min.js" as="script">\r\n` +
    `  <link rel="preload" href="app.min.js" as="script">\r\n`;
  html = html.replace('<link rel="stylesheet" href="assets/fonts/fonts.css">', headPreloads + '  <link rel="stylesheet" href="assets/fonts/fonts.css">');
  console.log('Added preloads to <head>');
}

// 2. Replace app.css with app.min.css
html = html.replace('<link rel="stylesheet" href="app.css">', '<link rel="stylesheet" href="app.min.css">');

// 3. Add desktop quality button next to btn-theme-toggle
if (!html.includes('id="btn-desktop-quality-toggle"')) {
  const deskQualityBtn = 
    `        <button class="btn-header" id="btn-desktop-quality-toggle" onclick="if(window.NexoraAdaptiveQuality)window.NexoraAdaptiveQuality.cycleQualityMode();" title="Качество рендеринга (Авто / Низкое / Среднее / Высокое)">\r\n` +
    `          <span id="desktop-quality-icon">⚡</span>\r\n` +
    `          <span id="desktop-quality-label">Качество: Авто</span>\r\n` +
    `        </button>\r\n`;
  html = html.replace('<button class="btn-header" id="btn-theme-toggle"', deskQualityBtn + '        <button class="btn-header" id="btn-theme-toggle"');
  console.log('Added desktop quality button to header');
}

// 4. Add mobile quality button to mobile-more-sheet
if (!html.includes('id="btn-quality-toggle"')) {
  const mobQualityBtn = 
    `            <button class="mobile-more-item" id="btn-quality-toggle" onclick="if(window.NexoraAdaptiveQuality)window.NexoraAdaptiveQuality.cycleQualityMode();">\r\n` +
    `              <span class="more-item-icon">⚡</span>\r\n` +
    `              <span class="more-item-title" id="quality-toggle-label">Качество: Авто</span>\r\n` +
    `            </button>\r\n`;
  html = html.replace('<button class="mobile-more-item" onclick="toggleTheme()', mobQualityBtn + '            <button class="mobile-more-item" onclick="toggleTheme()');
  console.log('Added mobile quality button to mobile-more-sheet');
}

// 5. Add adaptive_quality.js and switch app.js to app.min.js
if (!html.includes('js/perf/adaptive_quality.js')) {
  html = html.replace('<script src="app.js"></script>', '<script src="js/perf/adaptive_quality.js"></script>\r\n  <script src="app.min.js"></script>');
  console.log('Added adaptive_quality.js and switched app.js to app.min.js');
}

fs.writeFileSync(htmlPath, html, 'utf8');
console.log('index.html updated successfully for Stage 4');
