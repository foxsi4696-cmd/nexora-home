const fs = require('fs');
const path = require('path');

const furnDir = path.join(__dirname, 'assets', 'furniture');
if (!fs.existsSync(furnDir)) {
  fs.mkdirSync(furnDir, { recursive: true });
}

// Emulate window object to require nexora-data.js
global.window = {};
require('./nexora-data.js');
const catalog = global.window.NexoraStore.getState().catalog;

catalog.forEach(item => {
  const filePath = path.join(furnDir, `${item.id}.svg`);
  if (fs.existsSync(filePath)) return;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <rect width="800" height="600" fill="#EAE2D3"/>
  <rect x="24" y="24" width="752" height="552" fill="#F6F1E7" stroke="#CBBFA9" stroke-width="1" rx="2"/>
  
  <text x="48" y="64" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="700" letter-spacing="1.5" fill="#6E675D">${item.brand.toUpperCase()}</text>
  <text x="48" y="88" font-family="'Cormorant Garamond', serif" font-size="22" font-weight="600" fill="#26231F">${item.name}</text>
  <text x="752" y="64" text-anchor="end" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="500" fill="#6E675D">${item.dims}</text>

  <g transform="translate(0, 10)">
    <rect x="250" y="240" width="300" height="110" fill="#EDE5D6" stroke="#26231F" stroke-width="1.5" rx="2"/>
    <line x1="280" y1="350" x2="270" y2="390" stroke="#644128" stroke-width="6" stroke-linecap="round"/>
    <line x1="520" y1="350" x2="530" y2="390" stroke="#644128" stroke-width="6" stroke-linecap="round"/>
    <line x1="250" y1="280" x2="550" y2="280" stroke="#CBBFA9" stroke-width="1"/>
  </g>

  <line x1="48" y1="530" x2="752" y2="530" stroke="#CBBFA9" stroke-width="1"/>
  <text x="48" y="552" font-family="'Inter', sans-serif" font-size="10" font-weight="500" fill="#6E675D">NEXORA ARCHITECTURAL SPECIFICATION · CAD ASSET</text>
  <text x="752" y="552" text-anchor="end" font-family="'IBM Plex Mono', monospace" font-size="10" font-weight="600" fill="#26231F">CAD ID: ${item.id.toUpperCase()}</text>
</svg>`;

  fs.writeFileSync(filePath, svg, 'utf8');
  console.log(`Generated SVG: assets/furniture/${item.id}.svg`);
});

console.log('All catalog SVGs ready!');
