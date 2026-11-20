const fs = require('fs');
let dataJs = fs.readFileSync('nexora-data.js', 'utf8');

const target = `    // Safeguard against millimeter scaling
    let nLen = length;
    if (typeof nLen === 'number' && nLen > 500) { while(nLen > 500) nLen /= 1000; }
    let nWidth = width;
    if (typeof nWidth === 'number' && nWidth > 500) { while(nWidth > 500) nWidth /= 1000; }
    let nHeight = height;
    if (typeof nHeight === 'number' && nHeight > 500) { while(nHeight > 500) nHeight /= 1000; }
    let nThickness = thickness;
    if (typeof nThickness === 'number' && nThickness > 50) { while(nThickness > 50) nThickness /= 1000; }
    const thickness = item.thickness !== undefined ? item.thickness : (item['толщина'] !== undefined ? item['толщина'] : 0.20);`;

const replacement = `    const rawThickness = item.thickness !== undefined ? item.thickness : (item['толщина'] !== undefined ? item['толщина'] : 0.20);
    // Safeguard against millimeter scaling
    let nLen = length;
    if (typeof nLen === 'number' && nLen > 500) { while(nLen > 500) nLen /= 1000; }
    let nWidth = width;
    if (typeof nWidth === 'number' && nWidth > 500) { while(nWidth > 500) nWidth /= 1000; }
    let nHeight = height;
    if (typeof nHeight === 'number' && nHeight > 500) { while(nHeight > 500) nHeight /= 1000; }
    let nThickness = rawThickness;
    if (typeof nThickness === 'number' && nThickness > 50) { while(nThickness > 50) nThickness /= 1000; }
    const thickness = nThickness;`;

if (dataJs.includes(target)) {
  dataJs = dataJs.replace(target, replacement);
  fs.writeFileSync('nexora-data.js', dataJs, 'utf8');
  console.log('Successfully fixed thickness ordering in nexora-data.js');
} else {
  console.log('Target not found in nexora-data.js');
}
