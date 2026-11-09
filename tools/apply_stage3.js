/**
 * Stage 3 patch using line-based replacement to handle CRLF files
 */
const fs = require('fs');
const path = require('path');

const appPath = path.join(__dirname, '..', 'app.js');
let lines = fs.readFileSync(appPath, 'utf8').split('\n');

let fix1Done = false;
let fix2Done = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];

  // Fix 1: add floorId to group.userData Object.assign
  if (!fix1Done && line.includes('isInteractive: isObjectInteractive(item)') && lines[i+1] && lines[i+1].trim() === '});') {
    // Insert floorId before closing of Object.assign
    lines[i] = line.replace(
      'isInteractive: isObjectInteractive(item)',
      'isInteractive: isObjectInteractive(item),\r\n        floorId: item.floorId || item.floor || null'
    );
    fix1Done = true;
    console.log(`FIX1 applied at line ${i+1}`);
  }

  // Fix 2: propagate floorId in traverse children
  if (!fix2Done && line.includes('child.userData.catalogId = item.catalogId || item.id;') 
      && lines[i-2] && lines[i-2].includes('child.userData.furnitureRoot = group;')) {
    lines[i] = line + '\r\n        child.userData.floorId = item.floorId || item.floor || null;';
    fix2Done = true;
    console.log(`FIX2 applied at line ${i+1}`);
  }
}

if (!fix1Done) console.error('FIX1: target not found');
if (!fix2Done) console.error('FIX2: target not found');

if (fix1Done || fix2Done) {
  fs.writeFileSync(appPath, lines.join('\n'), 'utf8');
  console.log('app.js saved');
}
