const fs = require('fs');

// 1. UPDATE index.html HEADER & NAV-RAIL
let html = fs.readFileSync('index.html', 'utf8');

// Replace quality emoji
html = html.replace(
  '<span id="desktop-quality-icon">⚡</span>',
  '<span id="desktop-quality-icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>'
);

// Replace theme toggle emoji
html = html.replace(
  '<span id="theme-toggle-icon">🌙</span>',
  '<span id="theme-toggle-icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg></span>'
);

// Add Cloud button if not present
if (!html.includes('id="btn-header-cloud"')) {
  const saveBtnTarget = '<button class="btn-header primary" onclick="saveProjectSnapshot()">';
  const cloudBtn = `<button class="btn-header" id="btn-header-cloud" onclick="if(window.NexoraSupabaseUI&&window.NexoraSupabaseUI.openAuthModal)window.NexoraSupabaseUI.openAuthModal();else showToast('Облачная синхронизация активна');" title="Облачная синхронизация Supabase">
        <span id="header-cloud-icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg></span>
        <span id="header-cloud-label">Облако</span>
      </button>\n      `;
  html = html.replace(saveBtnTarget, cloudBtn + saveBtnTarget);
  console.log('Added Cloud button to header');
}

// Replace mobile-more-sheet emojis
html = html.replace('<span class="more-item-icon">☁️</span>', '<span class="more-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg></span>');
html = html.replace('<span class="more-item-icon">📁</span>', '<span class="more-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg></span>');
html = html.replace('<span class="more-item-icon">🎨</span>', '<span class="more-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 2a10 10 0 0 1 0 20v-20z"/></svg></span>');
html = html.replace('<span class="more-item-icon">🏷️</span>', '<span class="more-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg></span>');
html = html.replace('<span class="more-item-icon">⚡</span>', '<span class="more-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>');
html = html.replace('<span class="more-item-icon">🌓</span>', '<span class="more-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 2a10 10 0 0 1 0 20v-20z"/></svg></span>');
html = html.replace('<span class="more-item-icon">⚙️</span>', '<span class="more-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></span>');

// Replace mobile-create-sheet emojis
html = html.replace('<span class="create-item-icon">🧱</span>', '<span class="create-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="9" x2="9" y2="15"/><line x1="15" y1="3" x2="15" y2="9"/><line x1="15" y1="15" x2="15" y2="21"/></svg></span>');
html = html.replace('<span class="create-item-icon">🟫</span>', '<span class="create-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg></span>');
html = html.replace('<span class="create-item-icon">🪜</span>', '<span class="create-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="4" rx="1"/><rect x="2" y="16" width="20" height="4" rx="1"/><line x1="6" y1="8" x2="6" y2="16"/><line x1="18" y1="8" x2="18" y2="16"/></svg></span>');
html = html.replace('<span class="create-item-icon">🧊</span>', '<span class="create-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg></span>');
html = html.replace('<span class="create-item-icon">🏛️</span>', '<span class="create-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="3" x2="18" y2="3"/><line x1="8" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="16" y2="21"/><line x1="6" y1="21" x2="18" y2="21"/></svg></span>');
html = html.replace('<span class="create-item-icon">🛋️</span>', '<span class="create-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M5 17v3M19 17v3"/></svg></span>');
html = html.replace('<span class="create-item-icon">⏹️</span>', '<span class="create-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/></svg></span>');
html = html.replace('<span class="create-item-icon">⬆️</span>', '<span class="create-item-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 11 12 6 7 11"/><line x1="12" y1="18" x2="12" y2="6"/></svg></span>');

fs.writeFileSync('index.html', html, 'utf8');
console.log('Patched index.html with Stage 2 SVGs and Header');

// 2. UPDATE app.js TOGGLE THEME SVG
let appJs = fs.readFileSync('app.js', 'utf8');

const sunSvg = "'<svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"5\"/><line x1=\"12\" y1=\"1\" x2=\"12\" y2=\"3\"/><line x1=\"12\" y1=\"21\" x2=\"12\" y2=\"23\"/><line x1=\"4.22\" y1=\"4.22\" x2=\"5.64\" y2=\"5.64\"/><line x1=\"18.36\" y1=\"18.36\" x2=\"19.78\" y2=\"19.78\"/><line x1=\"1\" y1=\"12\" x2=\"3\" y2=\"12\"/><line x1=\"21\" y1=\"12\" x2=\"23\" y2=\"12\"/><line x1=\"4.22\" y1=\"19.78\" x2=\"5.64\" y2=\"18.36\"/><line x1=\"18.36\" y1=\"5.64\" x2=\"19.78\" y2=\"4.22\"/></svg>'";
const moonSvg = "'<svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z\"/></svg>'";

appJs = appJs.replace(
  "if (icon) icon.innerText = isDark ? '☀️' : '🌙';",
  `if (icon) icon.innerHTML = isDark ? ${sunSvg} : ${moonSvg};`
);

appJs = appJs.replace(
  "if (icon) icon.innerText = '☀️';",
  `if (icon) icon.innerHTML = ${sunSvg};`
);

fs.writeFileSync('app.js', appJs, 'utf8');
console.log('Patched app.js with Stage 2 SVG theme toggle');
