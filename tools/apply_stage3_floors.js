/**
 * Stage 3 patch for nexora-floors-roof.js:
 * Add smooth camera fly-to when switching floor view
 */
const fs = require('fs');
const path = require('path');

const floorsPath = path.join(__dirname, '..', 'nexora-floors-roof.js');
let lines = fs.readFileSync(floorsPath, 'utf8').split('\n');

// Find set3DFloorView function and add camera fly after sync3DFloorVisibility
let patched = false;

for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('sync3DFloorVisibility();') && lines[i-1] && lines[i-1].includes('render3DFloorPills();')) {
    // Add camera fly-to after sync
    const indent = lines[i].match(/^(\s*)/)[1];
    const insertion = `${indent}// Stage 3: smooth camera fly to selected floor\r\n${indent}if (floorIdOrAll !== 'all' && typeof global.flyCameraToSmooth === 'function') {\r\n${indent}  const floors = global.NexoraBuilder.getFloors();\r\n${indent}  const fl = floors.find(f => f.id === floorIdOrAll);\r\n${indent}  if (fl) {\r\n${indent}    const floorY = (fl.index - 1) * (fl.height || 3.0);\r\n${indent}    const targetY = floorY + (fl.height || 3.0) * 0.5;\r\n${indent}    const curPos = (global.camera) ? global.camera.position : null;\r\n${indent}    const curTgt = (global.orbitControls) ? global.orbitControls.target : null;\r\n${indent}    if (curPos && curTgt) {\r\n${indent}      const dist = Math.max(8, curPos.distanceTo(curTgt));\r\n${indent}      global.flyCameraToSmooth(\r\n${indent}        new THREE.Vector3(curPos.x, targetY + dist * 0.6, curPos.z),\r\n${indent}        new THREE.Vector3(curTgt.x, targetY, curTgt.z),\r\n${indent}        700\r\n${indent}      );\r\n${indent}    }\r\n${indent}  }\r\n${indent}}`;
    lines.splice(i + 1, 0, insertion);
    patched = true;
    console.log(`Floor camera fly patched at line ${i+1}`);
    break;
  }
}

if (!patched) {
  console.error('Target for floor camera fly not found');
  process.exit(1);
}

fs.writeFileSync(floorsPath, lines.join('\n'), 'utf8');
console.log('nexora-floors-roof.js saved');
