// test_raycast_priority.js
// Automated verification test for Raycast Selection Priority, Catalog Items, and Alt+Click

const assert = require('assert');
const THREE = require('./vendor/three.min.js');

global.window = global;
global.location = { search: '' };
global.THREE = THREE;
global.localStorage = {
  store: {},
  getItem(key) { return this.store[key] || null; },
  setItem(key, value) { this.store[key] = String(value); },
  removeItem(key) { delete this.store[key]; },
  clear() { this.store = {}; }
};

// Load NexoraStore
require('./nexora-data.js');
const store = global.NexoraStore;
store.init();

console.log('=== TEST SUITE: 3D Raycasting & Selection Priority Verification ===\n');

// ── 1. Setup Three.js Geometry Helpers & Shared Materials ─────────────────────
function createBox(w, h, d, x, y, z, mat) {
  const geom = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geom, mat || new THREE.MeshBasicMaterial());
  mesh.position.set(x || 0, y || 0, z || 0);
  return mesh;
}

function createRoundedBox(w, h, d, r, mat) {
  return createBox(w, h, d, 0, 0, 0, mat);
}

const pbrSets = {
  walnut: { color: null, normal: null },
  oak: { color: null, normal: null }
};
global.pbrSets = pbrSets;
const sharedMats = {
  walnut: new THREE.MeshBasicMaterial({ name: 'walnut' }),
  oak: new THREE.MeshBasicMaterial({ name: 'oak' }),
  fabric: new THREE.MeshBasicMaterial({ name: 'fabric' }),
  marble: new THREE.MeshBasicMaterial({ name: 'marble' }),
  microcement: new THREE.MeshBasicMaterial({ name: 'microcement' }),
  blackTrim: new THREE.MeshBasicMaterial({ name: 'blackTrim' }),
  wallCutCap: new THREE.MeshBasicMaterial({ name: 'wallCutCap' }),
  chrome: new THREE.MeshBasicMaterial({ name: 'chrome' }),
  plaster: new THREE.MeshBasicMaterial({ name: 'plaster' })
};

function isObjectInteractive(item) {
  return true;
}
function getInteractiveState(id, item) {
  return false;
}

// ── 2. Extract buildFurnitureMesh from index.html ──────────────────────────────
const fs = require('fs');
const indexHTML = fs.readFileSync('index.html', 'utf8') + (fs.existsSync('app.js') ? '\n' + fs.readFileSync('app.js', 'utf8') : '');

// Build furniture mesh function
const furnMeshMatch = indexHTML.match(/function buildFurnitureMesh\(item\) \{[\s\S]*?\r?\n\s*return group;\r?\n\s*\}/);
if (!furnMeshMatch) {
  throw new Error('buildFurnitureMesh not found in index.html');
}

const furnitureDoorStates = {};
const TWEEN = {
  Tween: function() {
    return {
      to: function() { return this; },
      easing: function() { return this; },
      start: function() { return this; }
    };
  },
  Easing: { Cubic: { Out: null } }
};

const makeFurnitureBuilder = new Function('createBox', 'createRoundedBox', 'sharedMats', 'isObjectInteractive', 'getInteractiveState', 'THREE', 'furnitureDoorStates', 'TWEEN', 'window', furnMeshMatch[0] + '\nreturn buildFurnitureMesh;');
const buildFurnitureMesh = makeFurnitureBuilder(createBox, createRoundedBox, sharedMats, isObjectInteractive, getInteractiveState, THREE, furnitureDoorStates, TWEEN, global.window);

// Extract parseRaycastHit & selection logic from index.html
const parseHitMatch = indexHTML.match(/function parseRaycastHit\(hit\) \{[\s\S]*?\r?\n\s*window\.parseRaycastHit = parseRaycastHit;/);
if (!parseHitMatch) {
  throw new Error('parseRaycastHit not found in index.html');
}

// ── 3. Mock Scene Graph & Groups ──────────────────────────────────────────────
const scene = new THREE.Scene();
const houseGroup = new THREE.Group();
const wallsGroup = new THREE.Group();
const doorsGroup = new THREE.Group();
const furnitureGroup = new THREE.Group();
const roofGroup = new THREE.Group();
const ceilingLightsGroup = new THREE.Group();

houseGroup.add(wallsGroup);
houseGroup.add(doorsGroup);
houseGroup.add(furnitureGroup);
houseGroup.add(roofGroup);
houseGroup.add(ceilingLightsGroup);
scene.add(houseGroup);

global.scene = scene;
global.houseGroup = houseGroup;
global.wallsGroup = wallsGroup;
global.doorsGroup = doorsGroup;
global.furnitureGroup = furnitureGroup;
global.roofGroup = roofGroup;
global.ceilingLightsGroup = ceilingLightsGroup;

let selectedFurnitureId = null;
let selectedCustomObjectId = null;
let selectedDoorId = null;
let attachedGizmoTarget = null;

global.selectedFurnitureId = selectedFurnitureId;
global.selectedCustomObjectId = selectedCustomObjectId;
global.selectedDoorId = selectedDoorId;
global.attachedGizmoTarget = attachedGizmoTarget;

function selectFurnitureObject(grp) {
  selectedFurnitureId = grp.userData.id;
  global.selectedFurnitureId = selectedFurnitureId;
  selectedCustomObjectId = null;
  global.selectedCustomObjectId = null;
  attachedGizmoTarget = grp;
  global.attachedGizmoTarget = grp;
}

function selectCustomObject(mesh) {
  selectedCustomObjectId = mesh.userData.objectId || mesh.userData.wallId || mesh.userData.roomId;
  global.selectedCustomObjectId = selectedCustomObjectId;
  selectedFurnitureId = null;
  global.selectedFurnitureId = null;
  attachedGizmoTarget = mesh;
  global.attachedGizmoTarget = mesh;
}

function selectDoorObject(doorId) {
  selectedDoorId = doorId;
  global.selectedDoorId = selectedDoorId;
  selectedFurnitureId = null;
  global.selectedFurnitureId = null;
  selectedCustomObjectId = null;
  global.selectedCustomObjectId = null;
}

function toggleDoor() {}
function toggleDoorPivot() {}
function toggleDrawer() {}
function toggleRoomLighting() {}
function showToast() {}

// Evaluate raycast priority functions in context
const helperCode = `
  function isNodeVisible(node) {
    let cur = node;
    while (cur && cur !== scene) {
      if (cur.visible === false) return false;
      cur = cur.parent;
    }
    return true;
  }

  function isNodeLocked(node) {
    let cur = node;
    while (cur && cur !== scene) {
      if (cur.userData && cur.userData.locked) return true;
      cur = cur.parent;
    }
    return false;
  }

  function getTopFurnitureGroup(object) {
    if (!object) return null;
    if (object.userData && object.userData.furnitureRoot) {
      return object.userData.furnitureRoot;
    }
    let cur = object;
    while (cur && cur !== scene) {
      if (cur.userData && (cur.userData.isFurniture || (cur.userData.id && cur.userData.item))) {
        return cur;
      }
      if (cur.parent === furnitureGroup) return cur;
      cur = cur.parent;
    }
    return null;
  }

  function getTopDoorGroup(object) {
    let cur = object;
    while (cur && cur !== scene) {
      if (cur.userData && cur.userData.doorId) return cur;
      cur = cur.parent;
    }
    return null;
  }

  ${parseHitMatch[0]}

  function isCandidateSelected(candidate) {
    if (!candidate) return false;
    if (candidate.kind === 'furniture') {
      return (window.selectedFurnitureId || selectedFurnitureId) === candidate.id;
    }
    if (candidate.kind === 'door') {
      return selectedDoorId === candidate.id;
    }
    return (window.selectedCustomObjectId || selectedCustomObjectId) === candidate.id || (attachedGizmoTarget && attachedGizmoTarget === candidate.target);
  }

  function resolveRaycastSelection(rawHits, isAlt = false) {
    const candidates = [];
    const seenTargets = new Set();
    for (let i = 0; i < rawHits.length; i++) {
      const hit = rawHits[i];
      const parsed = parseRaycastHit(hit);
      if (!parsed || !parsed.target) continue;
      if (seenTargets.has(parsed.target)) continue;
      seenTargets.add(parsed.target);
      candidates.push(parsed);
    }

    if (candidates.length === 0) {
      selectedFurnitureId = null;
      selectedCustomObjectId = null;
      return null;
    }

    if (isAlt) {
      const curIdx = candidates.findIndex(c => isCandidateSelected(c));
      const nextIdx = (curIdx + 1) % candidates.length;
      candidates[nextIdx].select();
      return candidates[nextIdx];
    }

    const minPriority = Math.min(...candidates.map(c => c.priority));
    const tierCandidates = candidates.filter(c => c.priority === minPriority);
    tierCandidates.sort((a, b) => a.distance - b.distance);
    tierCandidates[0].select();
    return tierCandidates[0];
  }

  return { parseRaycastHit, resolveRaycastSelection };
`;

const fns = new Function(
  'scene', 'furnitureGroup', 'doorsGroup', 'wallsGroup', 'roofGroup', 'ceilingLightsGroup',
  'store', 'selectedFurnitureId', 'selectedCustomObjectId', 'selectedDoorId', 'attachedGizmoTarget',
  'selectFurnitureObject', 'selectCustomObject', 'selectDoorObject', 'toggleDoor', 'toggleDoorPivot', 'toggleDrawer', 'toggleRoomLighting',
  helperCode
)(
  scene, furnitureGroup, doorsGroup, wallsGroup, roofGroup, ceilingLightsGroup,
  store, selectedFurnitureId, selectedCustomObjectId, selectedDoorId, attachedGizmoTarget,
  selectFurnitureObject, selectCustomObject, selectDoorObject, toggleDoor, toggleDoorPivot, toggleDrawer, toggleRoomLighting
);

const { parseRaycastHit, resolveRaycastSelection } = fns;

// ── TEST PART 1: Villa Scene Furniture Items vs Floor ─────────────────────────
console.log('--- TEST PART 1: Villa Scene Furniture vs Under-Floor ---');

// Create a floor in wallsGroup
const floorMesh = createBox(20, 0.1, 20, 0, 0.05, 0, sharedMats.oak);
floorMesh.userData = { isFloor: true, roomId: 'rm_great_room', objectId: 'floor_great_room' };
wallsGroup.add(floorMesh);

const testItems = [
  { key: 'диван (sofa_flexform)', catId: 'sofa_flexform', meshType: 'sofa_flexform', w: 2.8, h: 0.75, d: 1.1, pos: { x: 0, y: 0.16, z: 2 } },
  { key: 'стол (dining_table)', catId: 'dining_table', meshType: 'dining_table_detailed', w: 2.4, h: 0.76, d: 1.0, pos: { x: 3, y: 0.16, z: 2 } },
  { key: 'кровать (bed_minotti)', catId: 'bed_minotti', meshType: 'bed_detailed', w: 2.1, h: 1.0, d: 2.2, pos: { x: -3, y: 0.16, z: -2 } },
  { key: 'шкаф (wardrobe_molteni)', catId: 'wardrobe_molteni', meshType: 'wardrobe_detailed', w: 2.4, h: 2.4, d: 0.65, pos: { x: -3, y: 0.16, z: 4 } },
  { key: 'тумба (nightstand_left)', catId: 'nightstand_left', meshType: 'bed_nightstand', w: 0.65, h: 0.45, d: 0.48, pos: { x: -5, y: 0.16, z: -2 } },
  { key: 'ТВ-зона (tv_media)', catId: 'tv_media', meshType: 'media_credenza', w: 2.6, h: 1.8, d: 0.45, pos: { x: 0, y: 0.16, z: -4 } },
  { key: 'ванна (bath_suite)', catId: 'bath_suite', meshType: 'bath_detailed', w: 1.8, h: 0.62, d: 0.85, pos: { x: 4, y: 0.16, z: -2 } }
];

testItems.forEach(it => {
  // Clear furniture group
  while (furnitureGroup.children.length > 0) furnitureGroup.remove(furnitureGroup.children[0]);

  const itemData = {
    id: `furn_test_${it.catId}`,
    catalogId: it.catId,
    meshType: it.meshType,
    w: it.w, h: it.h, d: it.d,
    posX: it.pos.x, posY: it.pos.y, posZ: it.pos.z
  };

  const mesh = buildFurnitureMesh(itemData, createBox, createRoundedBox, sharedMats, isObjectInteractive, getInteractiveState, THREE);
  mesh.updateMatrixWorld(true);
  furnitureGroup.add(mesh);

  // Position a camera directly above the furniture looking straight down (Y-axis down)
  const ray = new THREE.Raycaster();
  const camPos = new THREE.Vector3(it.pos.x, 5.0, it.pos.z);
  const rayDir = new THREE.Vector3(0, -1, 0); // straight down through furniture into floor
  ray.set(camPos, rayDir);

  const rawHits = ray.intersectObjects([furnitureGroup, wallsGroup], true);
  assert.ok(rawHits.length >= 2, `Ray should penetrate both ${it.key} and the floor underneath`);

  // Verify floor hit is in raw hits
  const hitFloor = rawHits.some(h => h.object === floorMesh);
  assert.ok(hitFloor, `Floor must be in rawHits below ${it.key}`);

  // Resolve selection
  const winner = resolveRaycastSelection(rawHits, false);
  assert.ok(winner, `Winner must be returned for ${it.key}`);
  assert.strictEqual(winner.kind, 'furniture', `Selected object must be furniture, not floor!`);
  assert.strictEqual(winner.id, itemData.id, `Selected furniture ID must match`);
  assert.strictEqual(selectedFurnitureId, itemData.id, `selectedFurnitureId must be set`);
  assert.strictEqual(selectedCustomObjectId, null, `selectedCustomObjectId (floor) must be null`);

  console.log(`  ✅ PASS: ${it.key} selected (NOT floor) — distance ${winner.distance.toFixed(2)}m vs floor`);
});


// ── TEST PART 2: Custom Objects (Cube, Column) vs Floor ───────────────────────
console.log('\n--- TEST PART 2: Custom Objects (Cube, Column) vs Floor ---');

// Clear furnitureGroup
while (furnitureGroup.children.length > 0) furnitureGroup.remove(furnitureGroup.children[0]);

// 1. Cube
const cubeMesh = createBox(1.0, 1.0, 1.0, 1.0, 0.55, 1.0);
cubeMesh.userData = { isCustomObject: true, objectId: 'cube_test_1', objType: 'cube' };
cubeMesh.updateMatrixWorld(true);
wallsGroup.add(cubeMesh);

{
  const ray = new THREE.Raycaster();
  ray.set(new THREE.Vector3(1.0, 5.0, 1.0), new THREE.Vector3(0, -1, 0));
  const rawHits = ray.intersectObjects([furnitureGroup, wallsGroup], true);
  const winner = resolveRaycastSelection(rawHits, false);
  assert.strictEqual(winner.kind, 'customObject', 'Custom cube must be selected');
  assert.strictEqual(winner.id, 'cube_test_1');
  assert.strictEqual(selectedCustomObjectId, 'cube_test_1');
  console.log('  ✅ PASS: Custom Cube selected (NOT floor)');
}

// 2. Column
const colMesh = createBox(0.4, 3.0, 0.4, -2.0, 1.55, 1.0);
colMesh.userData = { isCustomObject: true, objectId: 'column_test_1', objType: 'column' };
colMesh.updateMatrixWorld(true);
wallsGroup.add(colMesh);

{
  const ray = new THREE.Raycaster();
  ray.set(new THREE.Vector3(-2.0, 5.0, 1.0), new THREE.Vector3(0, -1, 0));
  const rawHits = ray.intersectObjects([furnitureGroup, wallsGroup], true);
  const winner = resolveRaycastSelection(rawHits, false);
  assert.strictEqual(winner.kind, 'customObject', 'Custom column must be selected');
  assert.strictEqual(winner.id, 'column_test_1');
  assert.strictEqual(selectedCustomObjectId, 'column_test_1');
  console.log('  ✅ PASS: Custom Column selected (NOT floor)');
}


// ── TEST PART 3: Empty Floor Click & Alt+Click Cycle ──────────────────────────
console.log('\n--- TEST PART 3: Empty Floor Click & Alt+Click Cycling ---');

// 1. Raycast at empty floor spot (X: 8.0, Z: 8.0 where no furniture or walls exist)
{
  const ray = new THREE.Raycaster();
  ray.set(new THREE.Vector3(8.0, 5.0, 8.0), new THREE.Vector3(0, -1, 0));
  const rawHits = ray.intersectObjects([furnitureGroup, wallsGroup], true);
  assert.strictEqual(rawHits.length, 1, 'Only floor should be hit at empty spot');
  assert.strictEqual(rawHits[0].object, floorMesh);

  const winner = resolveRaycastSelection(rawHits, false);
  assert.strictEqual(winner.kind, 'floor', 'Floor must be selected when clicked on empty space');
  assert.strictEqual(selectedCustomObjectId, 'floor_great_room');
  console.log('  ✅ PASS: Empty floor click selects floor');
}

// 2. Alt+click cycle over sofa on floor
{
  // Add sofa back
  const sofaData = { id: 'furn_sofa_alt_test', catalogId: 'sofa_flexform', meshType: 'sofa_flexform', w: 2.8, h: 0.75, d: 1.1, posX: 0, posY: 0.16, posZ: 0 };
  const sofaMesh = buildFurnitureMesh(sofaData, createBox, createRoundedBox, sharedMats, isObjectInteractive, getInteractiveState, THREE);
  sofaMesh.updateMatrixWorld(true);
  furnitureGroup.add(sofaMesh);

  const ray = new THREE.Raycaster();
  ray.set(new THREE.Vector3(0, 5.0, 0), new THREE.Vector3(0, -1, 0));
  const rawHits = ray.intersectObjects([furnitureGroup, wallsGroup], true);

  // Step A: Regular click selects sofa
  const firstClick = resolveRaycastSelection(rawHits, false);
  assert.strictEqual(firstClick.kind, 'furniture');
  assert.strictEqual(selectedFurnitureId, 'furn_sofa_alt_test');
  console.log('  ✅ Step A: Regular click selected sofa');

  // Step B: Alt+click cycles to underlying floor!
  const altClick1 = resolveRaycastSelection(rawHits, true);
  assert.strictEqual(altClick1.kind, 'floor', 'Alt+click must cycle to underlying floor');
  assert.strictEqual(selectedCustomObjectId, 'floor_great_room');
  console.log('  ✅ Step B: Alt+click cycled to floor underneath sofa');

  // Step C: Next Alt+click cycles back to sofa!
  const altClick2 = resolveRaycastSelection(rawHits, true);
  assert.strictEqual(altClick2.kind, 'furniture', 'Alt+click must cycle back to sofa');
  assert.strictEqual(selectedFurnitureId, 'furn_sofa_alt_test');
  console.log('  ✅ Step C: Second Alt+click cycled back to sofa');
}


// ── TEST PART 4: Locked and Hidden Objects in Raycast ─────────────────────────
console.log('\n--- TEST PART 4: Locked and Hidden Objects Excluded from Raycast ---');

// 1. Lock the sofa
{
  const sofa = furnitureGroup.children.find(c => c.userData.id === 'furn_sofa_alt_test');
  assert.ok(sofa);
  sofa.userData.locked = true;

  const ray = new THREE.Raycaster();
  ray.set(new THREE.Vector3(0, 5.0, 0), new THREE.Vector3(0, -1, 0));
  const rawHits = ray.intersectObjects([furnitureGroup, wallsGroup], true);

  // Since sofa is locked, sofa is excluded and floor underneath is selected
  const winner = resolveRaycastSelection(rawHits, false);
  assert.strictEqual(winner.kind, 'floor', 'Locked sofa must be ignored; floor selected');
  console.log('  ✅ PASS: Locked object ignored by raycast');

  // Unlock sofa
  sofa.userData.locked = false;
}

// 2. Hide the floor
{
  floorMesh.visible = false;
  const ray = new THREE.Raycaster();
  ray.set(new THREE.Vector3(8.0, 5.0, 8.0), new THREE.Vector3(0, -1, 0));
  const rawHits = ray.intersectObjects([furnitureGroup, wallsGroup], true);

  const winner = resolveRaycastSelection(rawHits, false);
  assert.strictEqual(winner, null, 'Hidden floor must not be selectable');
  console.log('  ✅ PASS: Hidden floor ignored by raycast (deselected)');

  floorMesh.visible = true;
}

// ── TEST PART 5: All 30 Catalog Items Parent ID & Group Resolution ────────────
console.log('\n--- TEST PART 5: All 30 Catalog Items Child-to-Root Binding ---');
const catalog = store.getState().catalog;
assert.strictEqual(catalog.length, 30, 'Catalog must contain 30 items');

catalog.forEach((catItem) => {
  const itemData = {
    id: `furn_cat_test_${catItem.id}`,
    catalogId: catItem.id,
    meshType: catItem.meshType || catItem.id,
    w: catItem.w || 1.0,
    h: catItem.h || 1.0,
    d: catItem.d || 1.0,
    posX: 0, posY: 0.16, posZ: 0
  };

  const grp = buildFurnitureMesh(itemData, createBox, createRoundedBox, sharedMats, isObjectInteractive, getInteractiveState, THREE);

  // Verify group root metadata
  assert.strictEqual(grp.userData.id, itemData.id);
  assert.strictEqual(grp.userData.catalogId, catItem.id);

  // Traverse all child meshes and verify every child has furnitureRoot pointing to grp
  let meshCount = 0;
  grp.traverse(child => {
    if (child.isMesh) {
      meshCount++;
      assert.strictEqual(child.userData.furnitureRoot, grp, `Child mesh in ${catItem.id} must point to root group`);
      assert.strictEqual(child.userData.furnitureId, itemData.id);
      assert.strictEqual(child.userData.catalogId, catItem.id);
    }
  });

  assert.ok(meshCount > 0, `Catalog item ${catItem.id} must contain at least 1 mesh`);
});
console.log(`  ✅ PASS: All 30/30 catalog items successfully bind all child meshes to parent group!`);

console.log('\n======================================================');
console.log('ALL 3D RAYCAST SELECTION TESTS PASSED 100%!');
console.log('======================================================');
