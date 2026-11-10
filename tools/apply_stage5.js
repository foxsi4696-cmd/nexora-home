/**
 * Stage 5 updater:
 * 1. Determine sample strictly by state.isSample === true (not by id substring 'proj_user_')
 * 2. Calculate dynamic construction materials for walls & masonry in recalculateEstimate
 * 3. Clear isSample flag upon user object/wall/furniture changes so estimate recalculates
 */
const fs = require('fs');
const path = require('path');

const dataPath = path.join(__dirname, '..', 'nexora-data.js');
let dataLines = fs.readFileSync(dataPath, 'utf8').split('\n');

let patchedSampleFlag = false;
let patchedWallsConstr = false;

for (let i = 0; i < dataLines.length; i++) {
  // 1. Strict isSample check
  if (!patchedSampleFlag && dataLines[i].includes("const isSampleProject = !!(state.isSample")) {
    const indent = dataLines[i].match(/^(\s*)/)[1];
    dataLines[i] = `${indent}// Stage 5a: Only recognize sample by explicit isSample === true (not by id substring)\r\n` +
                   `${indent}const isSampleProject = !!(state.isSample === true);`;
    patchedSampleFlag = true;
    console.log(`isSampleProject check patched at line ${i+1}`);
  }

  // 2. Add wall construction calculation in recalculateEstimate
  if (!patchedWallsConstr && dataLines[i].includes("let objectsConstructionSum = 0;")) {
    const indent = dataLines[i].match(/^(\s*)/)[1];
    const insertion = 
      `\r\n${indent}// Dynamic calculation for user-drawn walls (masonry & partitions)\r\n` +
      `${indent}if (state.walls && state.walls.length > 0) {\r\n` +
      `${indent}  state.walls.forEach(w => {\r\n` +
      `${indent}    const len = (typeof w.x1 === 'number' && typeof w.x2 === 'number')\r\n` +
      `${indent}      ? Math.hypot(w.x2 - w.x1, w.y2 - w.y1)\r\n` +
      `${indent}      : (w.length || w.width || 1.0);\r\n` +
      `${indent}    const h = w.height || 3.0;\r\n` +
      `${indent}    const area = len * h;\r\n` +
      `${indent}    const pMat = this.getPriceItem(w.materialId || 'mat_brick_loft_red') || this.getPriceItem('mat_concrete');\r\n` +
      `${indent}    const unitP = pMat && !pMat.missing ? pMat.priceKzt : 21000;\r\n` +
      `${indent}    objectsConstructionSum += Math.round(area * unitP);\r\n` +
      `${indent}  });\r\n` +
      `${indent}}`;
    dataLines[i] = dataLines[i] + insertion;
    patchedWallsConstr = true;
    console.log(`walls construction calculation added after line ${i+1}`);
  }

  // 3. Reset isSample on furniture mutations
  if (dataLines[i].includes("state.furnitureItems.push(newItem);") || dataLines[i].includes("state.furnitureItems.push(copy);") || dataLines[i].includes("state.furnitureItems.splice(idx, 1);")) {
    const indent = dataLines[i].match(/^(\s*)/)[1];
    dataLines.splice(i, 0, `${indent}if (state.isSample) state.isSample = false; // User customized sample -> unlock recalculation`);
    i++;
  }
}

if (!patchedSampleFlag) console.error('Failed to patch isSampleProject');
if (!patchedWallsConstr) console.error('Failed to patch wallsConstructionSum');

fs.writeFileSync(dataPath, dataLines.join('\n'), 'utf8');
console.log('nexora-data.js successfully updated for Stage 5');

// Also in nexora-builder.js: clear isSample on wall mutations
const builderPath = path.join(__dirname, '..', 'nexora-builder.js');
let bSrc = fs.readFileSync(builderPath, 'utf8');
if (!bSrc.includes('if (state.isSample) state.isSample = false;')) {
  bSrc = bSrc.replace('state.walls.push(newWall);', 'if (state && state.isSample) state.isSample = false;\r\n      state.walls.push(newWall);');
  bSrc = bSrc.replace('state.walls.splice(idx, 1);', 'if (state && state.isSample) state.isSample = false;\r\n      state.walls.splice(idx, 1);');
  fs.writeFileSync(builderPath, bSrc, 'utf8');
  console.log('nexora-builder.js successfully updated for Stage 5');
}
