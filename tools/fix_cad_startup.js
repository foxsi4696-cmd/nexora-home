const fs = require('fs');
let s = fs.readFileSync('index.html', 'utf8');

// 1. Guard the initial renderCADSheet() call at startup
// It fires before nexora-builder.js (deferred) loads - wrap it in a conditional
s = s.replace(
  'buildArchitecture();\r\n    rebuildFurniture();\r\n    renderCatalogGrid();\r\n    renderMaterialsGrid();\r\n    renderEstimateScreen();\r\n    renderCADSheet();',
  'buildArchitecture();\r\n    rebuildFurniture();\r\n    renderCatalogGrid();\r\n    renderMaterialsGrid();\r\n    renderEstimateScreen();\r\n    if (typeof window.toSvgCoords === \'function\') renderCADSheet();'
);

// 2. Also guard a couple more bare renderCADSheet() calls that have no guard
// The event-listener ones inside the if (svgElem) block already rely on NexoraBuilder being available but let's add a guard
// Actually, all event-listener calls are fine - they fire only on user interaction after scripts load.
// The only startup-time bare call was line 11581, now fixed above.

fs.writeFileSync('index.html', s, 'utf8');
console.log('Done - guarded initial renderCADSheet() call');
