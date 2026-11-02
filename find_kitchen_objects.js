const fs = require('fs');
const data = JSON.parse(fs.readFileSync('scene_inspection.json'));

console.log('=== ALL MESHES with X between -5.5 and -0.5, Z between -0.5 and 2.5 ===');
data.walls.concat(data.furn).forEach(item => {
  if (item.boxMin && item.boxMin.x < -0.5 && item.boxMax.x > -5.5 && item.boxMin.z < 2.5 && item.boxMax.z > -0.5) {
    console.log(item.id || item.name || 'unnamed', item.mat || '', 'pos:', item.pos, 'rot:', item.rot || item.rotY, 'boxMin:', item.boxMin, 'boxMax:', item.boxMax);
  }
});
