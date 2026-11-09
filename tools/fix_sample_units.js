/**
 * fix_sample_units.js
 * Fixes unit bug in sample JSON files:
 *   - rooms[]: area was stored as w*d (mm²), should be w*d/1_000_000 (m²)
 *   - objects[]: room-originated entries had length/width/height in mm, should be meters
 *
 * Run: node tools/fix_sample_units.js
 */

const fs = require('fs');
const path = require('path');

const SAMPLES_DIR = path.join(__dirname, '..', 'samples');

// Priority 7 to actually fix; others get hidden: true in index.json
const PRIORITY_FILES = [
  'house_80.json',
  'cottage_150.json',
  'townhouse_3sec.json',
  'bank_branch.json',
  'university_block.json',
  'zhk_corp_a.json',
  'school_3fl.json',
];

// Files to skip (complex genplans, index)
const SKIP_FILES = new Set(['index.json', 'complex_zhk.json', 'complex_campus.json']);

function fixSampleFile(filename) {
  const filePath = path.join(SAMPLES_DIR, filename);
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  let changed = 0;

  // Build set of room IDs that exist in rooms[]
  const roomIds = new Set((data.rooms || []).map(r => r.id));

  // 1. Fix rooms[]: area = w*d/1,000,000
  if (data.rooms) {
    data.rooms = data.rooms.map(r => {
      const newArea = (r.w && r.d) ? parseFloat((r.w * r.d / 1_000_000).toFixed(2)) : r.area;
      if (Math.abs(newArea - r.area) > 0.01) changed++;
      return { ...r, area: newArea };
    });
  }

  // 2. Fix objects[]: entries whose ID is in roomIds have mm dimensions → divide by 1000
  //    Also remove any floor object with dimension > 500 that isn't a site/ground genplan
  if (data.objects) {
    data.objects = data.objects.map(o => {
      if (roomIds.has(o.id)) {
        // Convert mm → meters
        const fix = v => (v != null && v > 50) ? parseFloat((v / 1000).toFixed(4)) : v;
        const fixPos = p => p ? { x: fix(p.x), y: fix(p.y), z: fix(p.z) } : p;
        changed++;
        return {
          ...o,
          length: fix(o.length),
          width: fix(o.width),
          height: fix(o.height),
          position: fixPos(o.position),
        };
      }
      return o;
    });

    // Remove any remaining floor object with ridiculously large dimensions (> 200m) unless it's a site
    data.objects = data.objects.filter(o => {
      if (o.type === 'floor' && !o.id.includes('site') && !o.id.includes('ground')) {
        if ((o.length || 0) > 200 || (o.width || 0) > 200) {
          console.log(`  Removing oversized object: ${o.id} (${o.length}×${o.width})`);
          changed++;
          return false;
        }
      }
      return true;
    });
  }

  // 3. Fix walls[] if present (should already be in meters, but verify)
  if (data.walls) {
    data.walls = data.walls.map(w => {
      if ((w.length || 0) > 500 || (w.height || 0) > 500) {
        console.log(`  Fixing wall ${w.id}: length=${w.length} → ${w.length/1000}`);
        changed++;
        return {
          ...w,
          length: w.length > 500 ? w.length / 1000 : w.length,
          height: w.height > 50 ? w.height / 1000 : w.height,
          thickness: w.thickness > 10 ? w.thickness / 1000 : w.thickness,
        };
      }
      return w;
    });
  }

  if (changed > 0) {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    console.log(`✅ ${filename}: fixed ${changed} issues`);
  } else {
    console.log(`✓  ${filename}: no changes needed`);
  }

  return { filename, changed };
}

function hideNonPriorityInIndex() {
  const indexPath = path.join(SAMPLES_DIR, 'index.json');
  const list = JSON.parse(fs.readFileSync(indexPath, 'utf8'));

  // Priority IDs (match by filename prefix)
  const priorityIds = new Set([
    'house_80', 'cottage_150', 'townhouse_3sec',
    'bank_branch', 'university_block', 'zhk_corp_a', 'school_3fl'
  ]);

  let hiddenCount = 0;
  const updated = list.map(entry => {
    const id = entry.id || '';
    if (!priorityIds.has(id)) {
      if (!entry.hidden) hiddenCount++;
      return { ...entry, hidden: true };
    }
    // Ensure priority samples are NOT hidden
    const { hidden, ...rest } = entry;
    return rest;
  });

  fs.writeFileSync(indexPath, JSON.stringify(updated, null, 2), 'utf8');
  console.log(`\n📦 index.json: hidden ${hiddenCount} non-priority samples`);
}

// Run
console.log('=== Fixing sample unit bugs ===\n');

for (const file of PRIORITY_FILES) {
  try {
    fixSampleFile(file);
  } catch (err) {
    console.error(`❌ ${file}: ${err.message}`);
  }
}

hideNonPriorityInIndex();

// Verify
console.log('\n=== Verification ===');
for (const file of PRIORITY_FILES) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(SAMPLES_DIR, file), 'utf8'));
    const badRooms = (data.rooms || []).filter(r => r.area > 1000);
    const badObjs = (data.objects || []).filter(o => (o.length||0) > 200 || (o.width||0) > 200);
    const status = (badRooms.length === 0 && badObjs.length === 0) ? '✅ PASS' : '❌ FAIL';
    console.log(`${status} ${file}: badRoomAreas=${badRooms.length} badObjs=${badObjs.length}`);
    if (badRooms.length > 0) badRooms.forEach(r => console.log(`    room: ${r.id} area=${r.area}`));
    if (badObjs.length > 0) badObjs.forEach(o => console.log(`    obj: ${o.id} l=${o.length} w=${o.width}`));
  } catch (err) {
    console.error(`❌ ${file}: ${err.message}`);
  }
}
