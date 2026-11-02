const fs = require('fs');
const data = JSON.parse(fs.readFileSync('scene_inspection.json'));

console.log('=== DOORS ===');
console.log(JSON.stringify(data.doors, null, 2));

console.log('\n=== WALLS NEAR Z = 0 ===');
data.walls.filter(w => Math.abs(w.pos.z) < 0.5).forEach(w => {
  console.log(w.name || 'unnamed', w.mat, 'pos:', w.pos, 'rot:', w.rot, 'size:', w.size, 'boxMin:', w.boxMin, 'boxMax:', w.boxMax);
});

console.log('\n=== ALL WALLS WITH SLATS OR TILE/STONE ===');
data.walls.filter(w => (w.mat && (w.mat.includes('slat') || w.mat.includes('trav') || w.mat.includes('porc') || w.mat.includes('marb'))) || (w.name && w.name.includes('Slat'))).forEach(w => {
  console.log(w.name || 'unnamed', w.mat, 'pos:', w.pos, 'rot:', w.rot, 'size:', w.size, 'boxMin:', w.boxMin, 'boxMax:', w.boxMax);
});

console.log('\n=== KITCHEN FURNITURE & WEST SIDE GREAT ROOM ===');
data.furn.filter(f => f.id.includes('kitchen') || (f.pos.x < 0 && f.pos.z < 3)).forEach(f => {
  console.log(f.id, `"${f.name}"`, 'pos:', f.pos, 'rotY:', f.rotY, 'size:', f.size, 'boxMin:', f.boxMin, 'boxMax:', f.boxMax);
});
