const fs = require('fs');

let code = fs.readFileSync('nexora-floors-roof.js', 'utf8');
const target = 'function sync3DFloorVisibility() {';
const replacement = `function sync3DFloorVisibility() {
    // Stage A: Entire building is always visible in 3D (activeFloor = 'all' in 3D)
    // Floor filtering is reserved strictly for 'blueprints' CAD sheets
    const isBlueprints = typeof currentCadSheetKey !== 'undefined' && currentCadSheetKey !== 'all';
    const is3D = typeof currentNavScreen === 'undefined' || currentNavScreen === '3d';
    if (is3D && !isBlueprints) {
      const wg = global._nexora3D_wallsGroup;
      const rg = global._nexora3D_roofGroup;
      const dg = global._nexora3D_doorsGroup;
      const fg = global._nexora3D_furnitureGroup;
      [wg, rg, dg, fg].forEach(group => {
        if (!group) return;
        group.traverse(mesh => {
          if (mesh.isMesh || mesh.isGroup) {
            mesh.visible = true;
          }
        });
      });
      return;
    }`;

if (code.includes(target) && !code.includes('Stage A: Entire building is always visible')) {
  code = code.replace(target, replacement);
  fs.writeFileSync('nexora-floors-roof.js', code, 'utf8');
  console.log('Successfully updated nexora-floors-roof.js');
} else {
  console.log('Already updated or target not found');
}
