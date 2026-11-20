/**
 * tools/test_wall_duplicate_persistence.js
 *
 * АВТОТЕСТ бага: стены «сбрасываются» после дублирования
 *
 * Сценарий:
 *   1. Создать пустой проект
 *   2. Добавить стену W1 (длина 4.0, позиция x=2, z=0, высота 3.0)
 *   3. Добавить стену W2 (длина 6.0, позиция x=0, z=5, высота 2.8)
 *   4. Продублировать W1 → W3
 *   5. Задать W3 другую позицию и размеры
 *   После каждого шага проверяем, что W1 и W2 не изменились.
 *   После дублирования: W3 имеет уникальный id, W1/W2 на своих местах.
 *   После rebuild (syncObjectsToCollections) — то же.
 *   После saveState/loadState — то же.
 *
 * Тест ДОЛЖЕН ПАДАТЬ на текущем коде, если баг есть.
 */

const fs = require('fs');
const path = require('path');

global.window = global;
global.localStorage = {
  store: {},
  getItem(k) { return Object.prototype.hasOwnProperty.call(this.store, k) ? this.store[k] : null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
  clear() { this.store = {}; }
};

// Загружаем nexora-data.js
eval(fs.readFileSync(path.join(__dirname, '..', 'nexora-data.js'), 'utf8'));
const store = global.NexoraStore;

let passed = 0;
let failed = 0;
const failedSteps = [];

function check(cond, name, got) {
  if (cond) {
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } else {
    const detail = got !== undefined ? ` (got: ${JSON.stringify(got)})` : '';
    console.error(`  ❌ FAIL: ${name}${detail}`);
    failed++;
    failedSteps.push(name);
  }
}

function snap(label) {
  const st = store.getState();
  const walls = (st.walls || []).map(w => ({
    id: w.id,
    length: w.length,
    height: w.height,
    position: w.position ? { ...w.position } : null,
    start: w.start ? { ...w.start } : null,
    end: w.end ? { ...w.end } : null,
  }));
  const objects = (st.objects || []).filter(o => o.type === 'wall' || o['тип'] === 'wall').map(o => ({
    id: o.id,
    length: o.length,
    height: o.height,
    position: o.position ? { ...o.position } : null,
    start: o.start ? { ...o.start } : null,
    end: o.end ? { ...o.end } : null,
  }));
  console.log(`\n[SNAPSHOT: ${label}]`);
  console.log('  walls[]:', JSON.stringify(walls));
  console.log('  objects[wall]:', JSON.stringify(objects));
  return { walls, objects };
}

console.log('\n=== TEST: Wall Duplicate Persistence ===\n');

// ── Шаг 0: пустой проект ────────────────────────────────────────────────────
store.init();
{
  const st = store.getState();
  // Принудительно сбрасываем до чистого пользовательского проекта
  store.setState({
    ...st,
    id: 'test_proj_' + Date.now(),
    isSample: false,
    objects: [],
    walls: [],
    rooms: [],
    openings: [],
    furnitureItems: [],
    projectMeta: { name: 'Тест-дом', totalArea: 0 }
  });
}
check((store.getState().walls || []).length === 0, 'Шаг 0: проект пустой, walls=[]');
check((store.getState().objects || []).filter(o => o.type === 'wall').length === 0, 'Шаг 0: objects тоже пустой');

// ── Шаг 1: добавляем стену W1 ────────────────────────────────────────────────
const W1_id = `wall_test_1_${Date.now()}`;
const W1 = {
  id: W1_id,
  type: 'wall', 'тип': 'wall',
  length: 4.0, 'длина': 4.0,
  height: 3.0, 'высота': 3.0,
  thickness: 0.20, 'толщина': 0.20,
  position: { x: 2.0, y: 1.5, z: 0.0 },
  'позиция': { x: 2.0, y: 1.5, z: 0.0 },
  rotation: { x: 0, y: 0, z: 0 },
  'поворот': { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
  'масштаб': { x: 1, y: 1, z: 1 },
  start: { x: 0.0, z: 0.0 },
  end: { x: 4.0, z: 0.0 },
  material: 'plaster', 'материал': 'plaster'
};
store.addProjectObject(W1);

const s1 = snap('После добавления W1');
check(s1.walls.some(w => w.id === W1_id), 'Шаг 1: W1 в state.walls');
check(s1.objects.some(o => o.id === W1_id), 'Шаг 1: W1 в state.objects');
check(s1.walls.find(w => w.id === W1_id)?.length === 4.0, 'Шаг 1: W1.length=4.0 в walls');
check(s1.walls.find(w => w.id === W1_id)?.position?.x === 2.0, 'Шаг 1: W1.position.x=2.0 в walls');

// ── Шаг 2: добавляем стену W2 ────────────────────────────────────────────────
const W2_id = `wall_test_2_${Date.now() + 1}`;
const W2 = {
  id: W2_id,
  type: 'wall', 'тип': 'wall',
  length: 6.0, 'длина': 6.0,
  height: 2.8, 'высота': 2.8,
  thickness: 0.25, 'толщина': 0.25,
  position: { x: 0.0, y: 1.4, z: 5.0 },
  'позиция': { x: 0.0, y: 1.4, z: 5.0 },
  rotation: { x: 0, y: 1.5708, z: 0 },
  'поворот': { x: 0, y: 1.5708, z: 0 },
  scale: { x: 1, y: 1, z: 1 },
  'масштаб': { x: 1, y: 1, z: 1 },
  start: { x: -3.0, z: 5.0 },
  end: { x: 3.0, z: 5.0 },
  material: 'plaster', 'материал': 'plaster'
};
store.addProjectObject(W2);

const s2 = snap('После добавления W2');
// W1 должна быть на месте
check(s2.walls.find(w => w.id === W1_id)?.length === 4.0, 'Шаг 2: W1.length не изменилась (4.0)');
check(s2.walls.find(w => w.id === W1_id)?.position?.x === 2.0, 'Шаг 2: W1.position.x не изменился (2.0)');
check(s2.walls.find(w => w.id === W1_id)?.position?.z === 0.0, 'Шаг 2: W1.position.z не изменился (0.0)');
// W2 добавилась
check(s2.walls.find(w => w.id === W2_id)?.length === 6.0, 'Шаг 2: W2.length=6.0');
check(s2.walls.find(w => w.id === W2_id)?.position?.z === 5.0, 'Шаг 2: W2.position.z=5.0');
// IDs уникальны
check(W1_id !== W2_id, 'Шаг 2: id W1 != id W2');

// ── Шаг 3: дублируем W1 → W3 ────────────────────────────────────────────────
const origW1 = store.getState().objects.find(o => o.id === W1_id);
check(!!origW1, 'Шаг 3: оригинал W1 найден в objects');

// Имитируем duplicateSelectedObject: deep clone + новый id + offset
const W3_copy = JSON.parse(JSON.stringify(origW1));
const W3_id = `obj_wall_${Date.now()}_dup1`;
W3_copy.id = W3_id;
// Смещение
if (W3_copy.position) { W3_copy.position.x += 0.5; W3_copy.position.z += 0.5; }
if (W3_copy['позиция']) { W3_copy['позиция'].x += 0.5; W3_copy['позиция'].z += 0.5; }
if (W3_copy.start) { W3_copy.start.x += 0.5; W3_copy.start.z += 0.5; }
if (W3_copy.end) { W3_copy.end.x += 0.5; W3_copy.end.z += 0.5; }

store.addProjectObject(W3_copy);

const s3 = snap('После дублирования W1 → W3');

// W3 должна иметь уникальный id
check(W3_id !== W1_id && W3_id !== W2_id, 'Шаг 3: W3.id уникален');
// W3 должна быть в walls и objects
check(s3.walls.some(w => w.id === W3_id), 'Шаг 3: W3 добавлена в state.walls');
check(s3.objects.some(o => o.id === W3_id), 'Шаг 3: W3 добавлена в state.objects');

// КЛЮЧЕВЫЕ ПРОВЕРКИ: W1 и W2 НЕ ИЗМЕНИЛИСЬ
const w1AfterDup = s3.walls.find(w => w.id === W1_id);
const w2AfterDup = s3.walls.find(w => w.id === W2_id);

check(w1AfterDup?.length === 4.0,
  'Шаг 3: W1.length после дублирования всё ещё 4.0',
  w1AfterDup?.length);
check(w1AfterDup?.position?.x === 2.0,
  'Шаг 3: W1.position.x после дублирования всё ещё 2.0',
  w1AfterDup?.position?.x);
check(w1AfterDup?.position?.z === 0.0,
  'Шаг 3: W1.position.z после дублирования всё ещё 0.0',
  w1AfterDup?.position?.z);
check(w1AfterDup?.height === 3.0,
  'Шаг 3: W1.height после дублирования всё ещё 3.0',
  w1AfterDup?.height);

check(w2AfterDup?.length === 6.0,
  'Шаг 3: W2.length после дублирования всё ещё 6.0',
  w2AfterDup?.length);
check(w2AfterDup?.position?.z === 5.0,
  'Шаг 3: W2.position.z после дублирования всё ещё 5.0',
  w2AfterDup?.position?.z);

// Проверяем, что в walls нет дублей id
const wallIds = s3.walls.map(w => w.id);
const uniqueWallIds = new Set(wallIds);
check(wallIds.length === uniqueWallIds.size,
  `Шаг 3: в state.walls нет дублей id (всего ${wallIds.length}, уникальных ${uniqueWallIds.size})`);

const objIds = s3.objects.map(o => o.id);
const uniqueObjIds = new Set(objIds);
check(objIds.length === uniqueObjIds.size,
  `Шаг 3: в state.objects нет дублей id (всего ${objIds.length}, уникальных ${uniqueObjIds.size})`);

// ── Шаг 4: задаём W3 другую позицию и размеры ───────────────────────────────
store.updateProjectObject(W3_id, {
  length: 7.5, 'длина': 7.5,
  height: 3.5, 'высота': 3.5,
  position: { x: 10.0, y: 1.75, z: 8.0 },
  'позиция': { x: 10.0, y: 1.75, z: 8.0 },
});

const s4 = snap('После изменения размеров W3');

// W1 и W2 по-прежнему нетронуты
const w1AfterUpd = s4.walls.find(w => w.id === W1_id);
const w2AfterUpd = s4.walls.find(w => w.id === W2_id);
const w3AfterUpd = s4.walls.find(w => w.id === W3_id);

check(w1AfterUpd?.length === 4.0,
  'Шаг 4: W1.length после обновления W3 всё ещё 4.0',
  w1AfterUpd?.length);
check(w1AfterUpd?.position?.x === 2.0,
  'Шаг 4: W1.position.x всё ещё 2.0',
  w1AfterUpd?.position?.x);
check(w2AfterUpd?.length === 6.0,
  'Шаг 4: W2.length всё ещё 6.0',
  w2AfterUpd?.length);
check(w2AfterUpd?.position?.z === 5.0,
  'Шаг 4: W2.position.z всё ещё 5.0',
  w2AfterUpd?.position?.z);

check(w3AfterUpd?.length === 7.5,
  'Шаг 4: W3.length обновлена до 7.5',
  w3AfterUpd?.length);
check(w3AfterUpd?.position?.x === 10.0,
  'Шаг 4: W3.position.x обновлена до 10.0',
  w3AfterUpd?.position?.x);

// ── Шаг 5: принудительный rebuild (syncObjectsToCollections) ─────────────────
// Имитируем то, что делает rebuild3DArchitecture через setState
store.syncObjectsToCollections();

const s5 = snap('После syncObjectsToCollections (rebuild)');
const w1AfterSync = s5.walls.find(w => w.id === W1_id);
const w2AfterSync = s5.walls.find(w => w.id === W2_id);
const w3AfterSync = s5.walls.find(w => w.id === W3_id);

check(w1AfterSync?.length === 4.0,
  'Шаг 5 (rebuild): W1.length всё ещё 4.0',
  w1AfterSync?.length);
check(w1AfterSync?.position?.x === 2.0,
  'Шаг 5 (rebuild): W1.position.x всё ещё 2.0',
  w1AfterSync?.position?.x);
check(w2AfterSync?.length === 6.0,
  'Шаг 5 (rebuild): W2.length всё ещё 6.0',
  w2AfterSync?.length);
check(w3AfterSync?.length === 7.5,
  'Шаг 5 (rebuild): W3.length всё ещё 7.5',
  w3AfterSync?.length);
check(w3AfterSync?.position?.x === 10.0,
  'Шаг 5 (rebuild): W3.position.x всё ещё 10.0',
  w3AfterSync?.position?.x);

// ── Шаг 6: автосохранение + перезагрузка (saveState → loadState) ─────────────
store.saveState();
// Имитируем перезагрузку страницы: берём state.setState (undo/redo path)
const savedSnap = JSON.stringify(store.getState());
// Сбрасываем state путём переинициализации
store.setState(JSON.parse(savedSnap));

const s6 = snap('После saveState + setState (симуляция перезагрузки)');
const w1AfterReload = s6.walls.find(w => w.id === W1_id);
const w2AfterReload = s6.walls.find(w => w.id === W2_id);
const w3AfterReload = s6.walls.find(w => w.id === W3_id);

check(s6.walls.length === 3,
  `Шаг 6 (reload): в walls ровно 3 стены (${s6.walls.length})`,
  s6.walls.length);
check(w1AfterReload?.length === 4.0,
  'Шаг 6 (reload): W1.length=4.0',
  w1AfterReload?.length);
check(w1AfterReload?.position?.x === 2.0,
  'Шаг 6 (reload): W1.position.x=2.0',
  w1AfterReload?.position?.x);
check(w2AfterReload?.length === 6.0,
  'Шаг 6 (reload): W2.length=6.0',
  w2AfterReload?.length);
check(w3AfterReload?.length === 7.5,
  'Шаг 6 (reload): W3.length=7.5',
  w3AfterReload?.length);
check(w3AfterReload?.position?.x === 10.0,
  'Шаг 6 (reload): W3.position.x=10.0',
  w3AfterReload?.position?.x);

// ── Шаг 7: Undo/Redo симуляция ──────────────────────────────────────────────
// Снимок «до дублирования»
const snapBeforeDup = JSON.stringify({
  ...store.getState(),
  objects: store.getState().objects.filter(o => o.id !== W3_id),
  walls: store.getState().walls.filter(w => w.id !== W3_id),
});
// Применяем (undo)
store.setState(JSON.parse(snapBeforeDup));
const s7undo = snap('После Undo (возврат до дублирования)');
check(!s7undo.walls.some(w => w.id === W3_id), 'Шаг 7 (undo): W3 исчезла');
check(s7undo.walls.find(w => w.id === W1_id)?.length === 4.0, 'Шаг 7 (undo): W1.length=4.0');
check(s7undo.walls.find(w => w.id === W2_id)?.length === 6.0, 'Шаг 7 (undo): W2.length=6.0');

// Redo: вернуть с W3
store.setState(JSON.parse(savedSnap));
const s7redo = snap('После Redo (W3 возвращена)');
check(s7redo.walls.find(w => w.id === W3_id)?.length === 7.5, 'Шаг 7 (redo): W3.length=7.5');
check(s7redo.walls.find(w => w.id === W1_id)?.length === 4.0, 'Шаг 7 (redo): W1.length=4.0');

// ── Шаг 8: Проверка scale копии (W3 scale должен быть {1,1,1}) ───────────────
// После дублирования scale у копии не должен наследоваться от gizmo
{
  const st = store.getState();
  const copiedWall = st.walls.find(w => w.id === W3_id);
  if (copiedWall) {
    const scl = copiedWall.scale || { x: 1, y: 1, z: 1 };
    check(Math.abs(scl.x - 1) < 0.01, 'W3 scale.x === 1 (не должно быть масштаба у копии)', scl.x);
    check(Math.abs(scl.y - 1) < 0.01, 'W3 scale.y === 1', scl.y);
    check(Math.abs(scl.z - 1) < 0.01, 'W3 scale.z === 1', scl.z);
  } else {
    check(false, 'W3 scale: стена W3 не найдена в state.walls');
  }
}

// ── Шаг 9: start/end у W3 должны отличаться от W1 (копия смещена) ──────────
{
  const st = store.getState();
  const copiedWall = st.walls.find(w => w.id === W3_id);
  const origWall = st.walls.find(w => w.id === W1_id);
  if (copiedWall && origWall) {
    const startMoved =
      Math.abs(copiedWall.start.x - origWall.start.x) > 0.01 ||
      Math.abs(copiedWall.start.z - origWall.start.z) > 0.01;
    check(startMoved, 'W3.start отличается от W1.start (копия смещена)');
  } else {
    check(false, 'W3/W1 start-offset: одна из стен не найдена в state');
  }
}

// ── Итог ─────────────────────────────────────────────────────────────────────
console.log('\n========================================');
console.log(`ИТОГ: ${passed} прошли, ${failed} упали`);
if (failedSteps.length > 0) {
  console.log('\nУпавшие шаги:');
  failedSteps.forEach(s => console.log('  ❌', s));
}
console.log('========================================\n');
process.exit(failed > 0 ? 1 : 0);
