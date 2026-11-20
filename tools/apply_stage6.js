const fs = require('fs');
const path = require('path');

const appPath = path.join(__dirname, '..', 'app.js');
let appLines = fs.readFileSync(appPath, 'utf8').split('\n');

// 1. Add switchCadFloor before renderCADSheet
for (let i = 0; i < appLines.length; i++) {
  if (appLines[i].includes('function renderCADSheet() {')) {
    const indent = appLines[i].match(/^(\s*)/)[1];
    appLines.splice(i, 0,
      `${indent}window.switchCadFloor = function(floorId) {\r\n` +
      `${indent}  window.currentCadFloorId = floorId;\r\n` +
      `${indent}  if (typeof renderCADSheet === 'function') renderCADSheet();\r\n` +
      `${indent}};\r\n`
    );
    console.log(`switchCadFloor added before line ${i+1}`);
    break;
  }
}

// 2. Add BlueprintGenerator hook in renderCADSheet
let hookDone = false;
for (let i = 4000; i < 4060; i++) {
  if (appLines[i] && appLines[i].includes('const isDefaultVilla = pState && pState.projectMeta')) {
    const indent = appLines[i].match(/^(\s*)/)[1];
    appLines.splice(i + 1, 0,
      `${indent}if (!isDefaultVilla && window.NexoraBlueprintGenerator && typeof window.NexoraBlueprintGenerator.generateBlueprintSvg === 'function') {\r\n` +
      `${indent}  markup += window.NexoraBlueprintGenerator.generateBlueprintSvg(pState, window.currentCadFloorId);\r\n` +
      `${indent}} else {`
    );
    console.log(`BlueprintGenerator hook opened at line ${i+2}`);
    hookDone = true;
    break;
  }
}

// 3. Close the else block right before electric sheet
let closeDone = false;
for (let i = 4500; i < 4580; i++) {
  if (appLines[i] && appLines[i].includes("} else if (currentCadSheetKey === 'electric') {")) {
    const indent = appLines[i].match(/^(\s*)/)[1];
    appLines.splice(i, 0, `${indent}} // close else (!isDefaultVilla)`);
    console.log(`else block closed at line ${i+1}`);
    closeDone = true;
    break;
  }
}

if (!hookDone) console.error('Failed to open hook');
if (!closeDone) console.error('Failed to close hook');

fs.writeFileSync(appPath, appLines.join('\n'), 'utf8');
console.log('app.js patched successfully');
