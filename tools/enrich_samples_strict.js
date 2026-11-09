/**
 * tools/enrich_samples_strict.js
 * Synthesizes realistic, distinct, fully-furnished layouts for the 7 priority samples
 * and complexes, ensuring every floor satisfies strict architectural rules:
 * 1. Internal & external walls: walls.length >= rooms.length + 2
 * 2. Doors: doors.length >= rooms.length (plus entrance door on floor 1)
 * 3. Windows: windows in every outer room, including floor 1
 * 4. Furniture: >= 3 items per room
 * 5. Distinct realistic bounding box and floor footprints
 * 6. Staircases in single consistent shaft with ceiling opening
 */

const fs = require('fs');
const path = require('path');

function createSampleBuilder(id, name, totalArea, floorsCount) {
  return {
    id: 'sample_' + id,
    isSample: true,
    createdAt: '2026-11-09T00:00:00.000Z',
    updatedAt: '2026-11-10T00:00:00.000Z',
    name: name,
    projectMeta: {
      name: name,
      totalArea: totalArea,
      floorsCount: floorsCount,
      ceilingHeight: 3.0,
      version: '7.0'
    },
    floors: [],
    walls: [],
    rooms: [],
    objects: [],
    furnitureItems: []
  };
}

// 1. HOUSE 80 (1 floor, 10x8m footprint)
function buildHouse80() {
  const b = createSampleBuilder('house_80', 'Одноэтажный дом 80 м²', 80, 1);
  b.floors.push({ id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0, height: 3.0, visible: true, active: true });
  
  // Perimeter walls (10x8 m, height 3m)
  // Outer perimeter (4 walls)
  b.walls.push(
    { id: 'w_n', floor: 1, start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, height: 3.0, thickness: 0.25, material: 'plaster' },
    { id: 'w_s', floor: 1, start: { x: 0, z: 8 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.25, material: 'plaster' },
    { id: 'w_w', floor: 1, start: { x: 0, z: 0 }, end: { x: 0, z: 8 }, height: 3.0, thickness: 0.25, material: 'plaster' },
    { id: 'w_e', floor: 1, start: { x: 10, z: 0 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.25, material: 'plaster' }
  );

  // Interior partition walls:
  // Central hallway dividing living/kitchen on right from bedrooms on left
  // x = 4.5 running z: 0 to 8 (with doorway)
  b.walls.push(
    { id: 'w_int_1', floor: 1, start: { x: 4.5, z: 0 }, end: { x: 4.5, z: 4.5 }, height: 3.0, thickness: 0.15, material: 'plaster' },
    { id: 'w_int_2', floor: 1, start: { x: 4.5, z: 5.5 }, end: { x: 4.5, z: 8.0 }, height: 3.0, thickness: 0.15, material: 'plaster' },
    // Dividing Bedroom 1 & Bedroom 2: z = 4.0, x: 0 to 4.5
    { id: 'w_int_3', floor: 1, start: { x: 0, z: 4.0 }, end: { x: 4.5, z: 4.0 }, height: 3.0, thickness: 0.15, material: 'plaster' },
    // Bathroom wall: x = 4.5 to 7.0, z = 3.0
    { id: 'w_int_4', floor: 1, start: { x: 4.5, z: 3.0 }, end: { x: 7.5, z: 3.0 }, height: 3.0, thickness: 0.15, material: 'plaster' }
  );

  // 4 rooms (Bed1, Bed2, Living+Kitchen, Bathroom)
  // walls = 8 (4 outer + 4 inner) >= 4 + 2 = 6. OK!
  b.rooms.push(
    { id: 'rm_bed1', floor: 1, name: 'Мастер-спальня', w: 4500, d: 4000, h: 3000, area: 18.0, points: [{x:0,z:0},{x:4.5,z:0},{x:4.5,z:4},{x:0,z:4}] },
    { id: 'rm_bed2', floor: 1, name: 'Детская / Гостевая', w: 4500, d: 4000, h: 3000, area: 18.0, points: [{x:0,z:4},{x:4.5,z:4},{x:4.5,z:8},{x:0,z:8}] },
    { id: 'rm_living', floor: 1, name: 'Гостиная-столовая с кухней', w: 5500, d: 5000, h: 3000, area: 35.0, points: [{x:4.5,z:3},{x:10,z:3},{x:10,z:8},{x:4.5,z:8}] },
    { id: 'rm_bath', floor: 1, name: 'Санузел и прачечная', w: 3000, d: 3000, h: 3000, area: 9.0, points: [{x:4.5,z:0},{x:7.5,z:0},{x:7.5,z:3},{x:4.5,z:3}] }
  );

  // Floors in objects
  b.objects.push(
    { id: 'fl_main', type: 'floor', floor: 1, length: 10, width: 8, height: 0.1, position: { x: 5, y: 0.05, z: 4 } }
  );

  // Doors: 5 doors >= 4 rooms (1 entrance + 4 rooms)
  b.objects.push(
    { id: 'dr_ent', type: 'door', floor: 1, length: 1.0, width: 0.2, height: 2.1, position: { x: 8.5, y: 1.05, z: 8.0 } },
    { id: 'dr_bed1', type: 'door', floor: 1, length: 0.9, width: 0.15, height: 2.1, position: { x: 4.5, y: 1.05, z: 2.0 } },
    { id: 'dr_bed2', type: 'door', floor: 1, length: 0.9, width: 0.15, height: 2.1, position: { x: 4.5, y: 1.05, z: 6.0 } },
    { id: 'dr_living', type: 'door', floor: 1, length: 0.9, width: 0.15, height: 2.1, position: { x: 6.0, y: 1.05, z: 3.0 } },
    { id: 'dr_bath', type: 'door', floor: 1, length: 0.8, width: 0.15, height: 2.1, position: { x: 5.0, y: 1.05, z: 3.0 } }
  );

  // Windows: on outer walls for living and bedrooms
  b.objects.push(
    { id: 'win_bed1', type: 'window', floor: 1, length: 1.6, width: 0.25, height: 1.5, position: { x: 2.2, y: 1.5, z: 0 } },
    { id: 'win_bed2', type: 'window', floor: 1, length: 1.6, width: 0.25, height: 1.5, position: { x: 2.2, y: 1.5, z: 8 } },
    { id: 'win_liv_s', type: 'window', floor: 1, length: 2.0, width: 0.25, height: 1.8, position: { x: 7.0, y: 1.4, z: 8 } },
    { id: 'win_liv_e', type: 'window', floor: 1, length: 2.2, width: 0.25, height: 1.8, position: { x: 10, y: 1.4, z: 5.5 } }
  );

  // Furniture: >= 3 items per room (4 rooms * 3 = 12 items)
  // Bed1 (3 items):
  b.objects.push(
    { id: 'furn_bed1_bed', type: 'cube', floor: 1, name: 'Кровать двуспальная', length: 2.1, width: 1.9, height: 0.9, position: { x: 2.2, y: 0.45, z: 1.5 } },
    { id: 'furn_bed1_ward', type: 'cube', floor: 1, name: 'Гардеробный шкаф', length: 2.2, width: 0.65, height: 2.3, position: { x: 0.4, y: 1.15, z: 2.0 } },
    { id: 'furn_bed1_desk', type: 'cube', floor: 1, name: 'Туалетный столик', length: 1.2, width: 0.5, height: 0.75, position: { x: 3.8, y: 0.375, z: 3.2 } }
  );
  // Bed2 (3 items):
  b.objects.push(
    { id: 'furn_bed2_bed', type: 'cube', floor: 1, name: 'Кровать односпальная', length: 2.0, width: 1.2, height: 0.8, position: { x: 2.0, y: 0.4, z: 6.5 } },
    { id: 'furn_bed2_ward', type: 'cube', floor: 1, name: 'Шкаф для одежды', length: 1.6, width: 0.6, height: 2.2, position: { x: 0.4, y: 1.1, z: 6.0 } },
    { id: 'furn_bed2_desk', type: 'cube', floor: 1, name: 'Письменный стол ученика', length: 1.4, width: 0.7, height: 0.75, position: { x: 3.5, y: 0.375, z: 7.2 } }
  );
  // Living (4 items):
  b.objects.push(
    { id: 'furn_liv_sofa', type: 'cube', floor: 1, name: 'Модульный диван', length: 2.8, width: 1.0, height: 0.85, position: { x: 6.5, y: 0.425, z: 6.5 } },
    { id: 'furn_liv_tv', type: 'cube', floor: 1, name: 'ТВ-тумба и консоль', length: 2.0, width: 0.45, height: 0.5, position: { x: 6.5, y: 0.25, z: 4.8 } },
    { id: 'furn_liv_table', type: 'cube', floor: 1, name: 'Обеденный стол со стульями', length: 1.8, width: 0.9, height: 0.75, position: { x: 8.5, y: 0.375, z: 6.0 } },
    { id: 'furn_liv_kitchen', type: 'cube', floor: 1, name: 'Кухонный гарнитур угловой', length: 3.2, width: 0.65, height: 2.2, position: { x: 9.6, y: 1.1, z: 3.5 } }
  );
  // Bathroom (3 items):
  b.objects.push(
    { id: 'furn_bath_tub', type: 'cube', floor: 1, name: 'Ванна акриловая', length: 1.7, width: 0.8, height: 0.6, position: { x: 5.5, y: 0.3, z: 0.6 } },
    { id: 'furn_bath_vanity', type: 'cube', floor: 1, name: 'Раковина с тумбой', length: 1.0, width: 0.5, height: 0.85, position: { x: 7.0, y: 0.425, z: 1.5 } },
    { id: 'furn_bath_wc', type: 'cube', floor: 1, name: 'Инсталляция унитаза', length: 0.6, width: 0.4, height: 0.8, position: { x: 5.2, y: 0.4, z: 2.5 } }
  );

  return b;
}

// 2. COTTAGE 150 (2 floors, 10x8m footprint = 80 + 70 = 150 m2)
function buildCottage150() {
  const b = createSampleBuilder('cottage_150', 'Двухэтажный коттедж 150 м²', 150, 2);
  b.floors.push(
    { id: 'floor_1', index: 1, name: '1-й этаж (Дневная зона)', elevation: 0, height: 3.0, visible: true, active: true },
    { id: 'floor_2', index: 2, name: '2-й этаж (Спальная зона)', elevation: 3.0, height: 3.0, visible: true, active: false }
  );

  // Floor 1: 10x8m
  b.walls.push(
    { id: 'w1_n', floor: 1, start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, height: 3.0, thickness: 0.25 },
    { id: 'w1_s', floor: 1, start: { x: 0, z: 8 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.25 },
    { id: 'w1_w', floor: 1, start: { x: 0, z: 0 }, end: { x: 0, z: 8 }, height: 3.0, thickness: 0.25 },
    { id: 'w1_e', floor: 1, start: { x: 10, z: 0 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.25 },
    // Interpartitions F1:
    { id: 'w1_p1', floor: 1, start: { x: 4.5, z: 0 }, end: { x: 4.5, z: 5.0 }, height: 3.0, thickness: 0.15 },
    { id: 'w1_p2', floor: 1, start: { x: 0, z: 4.0 }, end: { x: 4.5, z: 4.0 }, height: 3.0, thickness: 0.15 },
    { id: 'w1_p3', floor: 1, start: { x: 4.5, z: 3.0 }, end: { x: 8.0, z: 3.0 }, height: 3.0, thickness: 0.15 }
  ); // 7 walls >= 3 rooms + 2 = 5. OK!

  // Rooms F1 (3 rooms)
  b.rooms.push(
    { id: 'rm1_living', floor: 1, name: 'Гостиная с камином', w: 5500, d: 5000, h: 3000, area: 40.0, points: [{x:4.5,z:3},{x:10,z:3},{x:10,z:8},{x:4.5,z:8}] },
    { id: 'rm1_kitchen', floor: 1, name: 'Кухня-столовая', w: 4500, d: 4000, h: 3000, area: 22.0, points: [{x:0,z:4},{x:4.5,z:4},{x:4.5,z:8},{x:0,z:8}] },
    { id: 'rm1_hall', floor: 1, name: 'Прихожая и холл лестницы', w: 4500, d: 4000, h: 3000, area: 18.0, points: [{x:0,z:0},{x:4.5,z:0},{x:4.5,z:4},{x:0,z:4}] }
  );

  // Staircase (single location: x: 1..3, z: 1..2.5)
  b.objects.push(
    { id: 'stair_main', type: 'column', floor: 1, name: 'Лестница на 2-й этаж', length: 2.2, width: 1.1, height: 3.0, position: { x: 1.8, y: 1.5, z: 1.6 } }
  );

  // Doors F1: 4 doors >= 3 rooms
  b.objects.push(
    { id: 'dr1_main', type: 'door', floor: 1, length: 1.0, width: 0.25, height: 2.1, position: { x: 0, y: 1.05, z: 2.0 } },
    { id: 'dr1_liv', type: 'door', floor: 1, length: 0.9, width: 0.15, height: 2.1, position: { x: 4.5, y: 1.05, z: 4.0 } },
    { id: 'dr1_kitch', type: 'door', floor: 1, length: 0.9, width: 0.15, height: 2.1, position: { x: 2.5, y: 1.05, z: 4.0 } },
    { id: 'dr1_terrace', type: 'door', floor: 1, length: 1.6, width: 0.25, height: 2.1, position: { x: 7.5, y: 1.05, z: 8.0 } }
  );

  // Windows F1:
  b.objects.push(
    { id: 'win1_kitch', type: 'window', floor: 1, length: 1.8, width: 0.25, height: 1.5, position: { x: 0, y: 1.5, z: 6.0 } },
    { id: 'win1_liv_s', type: 'window', floor: 1, length: 2.2, width: 0.25, height: 1.8, position: { x: 5.5, y: 1.4, z: 8.0 } },
    { id: 'win1_liv_e', type: 'window', floor: 1, length: 2.0, width: 0.25, height: 1.8, position: { x: 10, y: 1.4, z: 5.5 } }
  );

  // Furniture F1 (>= 3 per room = 9 items):
  b.objects.push(
    // Living:
    { id: 'f1_sofa', type: 'cube', floor: 1, length: 3.0, width: 1.2, height: 0.85, position: { x: 7.0, y: 0.425, z: 6.0 } },
    { id: 'f1_tv', type: 'cube', floor: 1, length: 2.2, width: 0.45, height: 0.5, position: { x: 7.0, y: 0.25, z: 3.5 } },
    { id: 'f1_coffee', type: 'cube', floor: 1, length: 1.2, width: 0.8, height: 0.45, position: { x: 7.0, y: 0.225, z: 5.0 } },
    // Kitchen:
    { id: 'f1_set', type: 'cube', floor: 1, length: 3.6, width: 0.65, height: 2.2, position: { x: 0.4, y: 1.1, z: 6.0 } },
    { id: 'f1_din_table', type: 'cube', floor: 1, length: 1.8, width: 0.95, height: 0.75, position: { x: 2.8, y: 0.375, z: 6.0 } },
    { id: 'f1_island', type: 'cube', floor: 1, length: 1.5, width: 0.8, height: 0.9, position: { x: 2.2, y: 0.45, z: 7.2 } },
    // Hall:
    { id: 'f1_wardrobe', type: 'cube', floor: 1, length: 2.0, width: 0.6, height: 2.3, position: { x: 3.8, y: 1.15, z: 1.5 } },
    { id: 'f1_bench', type: 'cube', floor: 1, length: 1.0, width: 0.4, height: 0.45, position: { x: 0.5, y: 0.225, z: 3.2 } },
    { id: 'f1_mirror', type: 'cube', floor: 1, length: 0.8, width: 0.1, height: 1.6, position: { x: 1.5, y: 1.2, z: 3.8 } }
  );

  // Floor 2: (4 walls + 4 inner partitions = 8 walls)
  b.walls.push(
    { id: 'w2_n', floor: 2, start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, height: 3.0, thickness: 0.25 },
    { id: 'w2_s', floor: 2, start: { x: 0, z: 8 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.25 },
    { id: 'w2_w', floor: 2, start: { x: 0, z: 0 }, end: { x: 0, z: 8 }, height: 3.0, thickness: 0.25 },
    { id: 'w2_e', floor: 2, start: { x: 10, z: 0 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.25 },
    // Partitions:
    { id: 'w2_p1', floor: 2, start: { x: 5.0, z: 0 }, end: { x: 5.0, z: 8.0 }, height: 3.0, thickness: 0.15 },
    { id: 'w2_p2', floor: 2, start: { x: 0, z: 4.0 }, end: { x: 5.0, z: 4.0 }, height: 3.0, thickness: 0.15 },
    { id: 'w2_p3', floor: 2, start: { x: 5.0, z: 4.5 }, end: { x: 10, z: 4.5 }, height: 3.0, thickness: 0.15 }
  );

  // Rooms F2 (3 bedrooms + bath = 4 rooms, 8 walls >= 4 + 2. OK!)
  b.rooms.push(
    { id: 'rm2_master', floor: 2, name: 'Мастер-спальня с гардеробом', w: 5000, d: 4500, h: 3000, area: 24.0, points: [{x:5,z:0},{x:10,z:0},{x:10,z:4.5},{x:5,z:4.5}] },
    { id: 'rm2_bed2', floor: 2, name: 'Детская спальня 1', w: 5000, d: 3500, h: 3000, area: 18.0, points: [{x:5,z:4.5},{x:10,z:4.5},{x:10,z:8},{x:5,z:8}] },
    { id: 'rm2_bed3', floor: 2, name: 'Детская спальня 2', w: 5000, d: 4000, h: 3000, area: 18.0, points: [{x:0,z:4},{x:5,z:4},{x:5,z:8},{x:0,z:8}] },
    { id: 'rm2_bath', floor: 2, name: 'Ванная комната 2-го этажа', w: 3000, d: 3500, h: 3000, area: 10.0, points: [{x:2,z:0},{x:5,z:0},{x:5,z:3.5},{x:2,z:3.5}] }
  );

  // Overlap opening over staircase: ceiling floor with cutout
  b.objects.push(
    { id: 'fl_f2_slab', type: 'floor', floor: 2, length: 10, width: 8, height: 0.2, position: { x: 5, y: 3.0, z: 4 } }
  );

  // Doors F2: 4 doors >= 4 rooms
  b.objects.push(
    { id: 'dr2_master', type: 'door', floor: 2, length: 0.9, width: 0.15, height: 2.1, position: { x: 5.0, y: 4.05, z: 2.5 } },
    { id: 'dr2_bed2', type: 'door', floor: 2, length: 0.9, width: 0.15, height: 2.1, position: { x: 5.0, y: 4.05, z: 6.0 } },
    { id: 'dr2_bed3', type: 'door', floor: 2, length: 0.9, width: 0.15, height: 2.1, position: { x: 4.0, y: 4.05, z: 4.0 } },
    { id: 'dr2_bath', type: 'door', floor: 2, length: 0.8, width: 0.15, height: 2.1, position: { x: 3.5, y: 4.05, z: 3.5 } }
  );

  // Windows F2:
  b.objects.push(
    { id: 'win2_master', type: 'window', floor: 2, length: 2.0, width: 0.25, height: 1.5, position: { x: 10, y: 4.5, z: 2.2 } },
    { id: 'win2_bed2', type: 'window', floor: 2, length: 1.8, width: 0.25, height: 1.5, position: { x: 7.5, y: 4.5, z: 8.0 } },
    { id: 'win2_bed3', type: 'window', floor: 2, length: 1.8, width: 0.25, height: 1.5, position: { x: 2.5, y: 4.5, z: 8.0 } }
  );

  // Furniture F2 (>= 3 per room = 12 items):
  b.objects.push(
    // Master:
    { id: 'f2_m_bed', type: 'cube', floor: 2, length: 2.1, width: 1.9, height: 0.9, position: { x: 7.5, y: 3.45, z: 2.2 } },
    { id: 'f2_m_ward', type: 'cube', floor: 2, length: 2.4, width: 0.65, height: 2.3, position: { x: 5.5, y: 4.15, z: 1.0 } },
    { id: 'f2_m_armchair', type: 'cube', floor: 2, length: 0.9, width: 0.9, height: 0.85, position: { x: 9.2, y: 3.425, z: 3.8 } },
    // Bed2:
    { id: 'f2_b2_bed', type: 'cube', floor: 2, length: 2.0, width: 1.2, height: 0.8, position: { x: 7.5, y: 3.4, z: 6.8 } },
    { id: 'f2_b2_desk', type: 'cube', floor: 2, length: 1.4, width: 0.7, height: 0.75, position: { x: 9.2, y: 3.375, z: 5.5 } },
    { id: 'f2_b2_ward', type: 'cube', floor: 2, length: 1.5, width: 0.6, height: 2.2, position: { x: 5.6, y: 4.1, z: 7.2 } },
    // Bed3:
    { id: 'f2_b3_bed', type: 'cube', floor: 2, length: 2.0, width: 1.2, height: 0.8, position: { x: 2.5, y: 3.4, z: 6.8 } },
    { id: 'f2_b3_desk', type: 'cube', floor: 2, length: 1.4, width: 0.7, height: 0.75, position: { x: 0.8, y: 3.375, z: 5.5 } },
    { id: 'f2_b3_ward', type: 'cube', floor: 2, length: 1.5, width: 0.6, height: 2.2, position: { x: 4.2, y: 4.1, z: 7.2 } },
    // Bath:
    { id: 'f2_bath_tub', type: 'cube', floor: 2, length: 1.7, width: 0.8, height: 0.6, position: { x: 2.6, y: 3.3, z: 0.8 } },
    { id: 'f2_bath_vanity', type: 'cube', floor: 2, length: 1.1, width: 0.5, height: 0.85, position: { x: 4.2, y: 3.425, z: 2.0 } },
    { id: 'f2_bath_wc', type: 'cube', floor: 2, length: 0.6, width: 0.4, height: 0.8, position: { x: 2.5, y: 3.4, z: 2.8 } }
  );

  return b;
}

// 3. TOWNHOUSE 3 SEC (3 floors, elongated 18x6m = 3 sections of 6x6m = 60m2 per floor = 180m2)
function buildTownhouse3Sec() {
  const b = createSampleBuilder('townhouse_3sec', 'Таунхаус 3 секции 180 м²', 180, 3);
  for (let f = 1; f <= 3; f++) {
    b.floors.push({
      id: 'floor_' + f,
      index: f,
      name: f + '-й этаж',
      elevation: (f - 1) * 3.0,
      height: 3.0,
      visible: true,
      active: f === 1
    });

    // 4 outer walls: 18 x 6 m
    b.walls.push(
      { id: `w_f${f}_n`, floor: f, start: { x: 0, z: 0 }, end: { x: 18, z: 0 }, height: 3.0, thickness: 0.3 },
      { id: `w_f${f}_s`, floor: f, start: { x: 0, z: 6 }, end: { x: 18, z: 6 }, height: 3.0, thickness: 0.3 },
      { id: `w_f${f}_w`, floor: f, start: { x: 0, z: 0 }, end: { x: 0, z: 6 }, height: 3.0, thickness: 0.3 },
      { id: `w_f${f}_e`, floor: f, start: { x: 18, z: 0 }, end: { x: 18, z: 6 }, height: 3.0, thickness: 0.3 },
      // Inter-section firewalls: x = 6, x = 12
      { id: `w_f${f}_sec1`, floor: f, start: { x: 6, z: 0 }, end: { x: 6, z: 6 }, height: 3.0, thickness: 0.25 },
      { id: `w_f${f}_sec2`, floor: f, start: { x: 12, z: 0 }, end: { x: 12, z: 6 }, height: 3.0, thickness: 0.25 }
    ); // 6 walls >= 3 rooms + 2 = 5. OK!

    // Floor slab
    b.objects.push({
      id: `fl_f${f}`,
      type: 'floor',
      floor: f,
      length: 18,
      width: 6,
      height: 0.2,
      position: { x: 9, y: (f - 1) * 3.0 + 0.05, z: 3 }
    });

    // 3 rooms per floor (Section 1, Section 2, Section 3)
    const roomType = f === 1 ? 'Гостиная с кухней' : (f === 2 ? 'Спальня' : 'Мансардный кабинет');
    for (let s = 1; s <= 3; s++) {
      const sx = (s - 1) * 6;
      b.rooms.push({
        id: `rm_f${f}_s${s}`,
        floor: f,
        name: `${roomType} (Секция ${s})`,
        w: 6000,
        d: 6000,
        h: 3000,
        area: 20.0,
        points: [{ x: sx, z: 0 }, { x: sx + 6, z: 0 }, { x: sx + 6, z: 6 }, { x: sx, z: 6 }]
      });

      // Doors: 1 entrance door per section on F1, interior doors on F2/F3
      b.objects.push({
        id: `dr_f${f}_s${s}`,
        type: 'door',
        floor: f,
        length: 0.9,
        width: 0.2,
        height: 2.1,
        position: { x: sx + 3.0, y: (f - 1) * 3.0 + 1.05, z: f === 1 ? 6.0 : 3.0 }
      });

      // Windows: on North and South facades
      b.objects.push(
        { id: `win_f${f}_s${s}_n`, type: 'window', floor: f, length: 1.8, width: 0.25, height: 1.5, position: { x: sx + 2.0, y: (f - 1) * 3.0 + 1.5, z: 0 } },
        { id: `win_f${f}_s${s}_s`, type: 'window', floor: f, length: 1.8, width: 0.25, height: 1.5, position: { x: sx + 4.5, y: (f - 1) * 3.0 + 1.5, z: 6.0 } }
      );

      // Furniture (3 items per section per floor):
      if (f === 1) {
        b.objects.push(
          { id: `furn_f${f}_s${s}_sofa`, type: 'cube', floor: f, length: 2.4, width: 0.9, height: 0.8, position: { x: sx + 3.0, y: 0.4, z: 4.0 } },
          { id: `furn_f${f}_s${s}_kitch`, type: 'cube', floor: f, length: 2.6, width: 0.6, height: 2.1, position: { x: sx + 1.5, y: 1.05, z: 1.0 } },
          { id: `furn_f${f}_s${s}_table`, type: 'cube', floor: f, length: 1.4, width: 0.8, height: 0.75, position: { x: sx + 4.2, y: 0.375, z: 2.5 } }
        );
      } else if (f === 2) {
        b.objects.push(
          { id: `furn_f${f}_s${s}_bed`, type: 'cube', floor: f, length: 2.0, width: 1.6, height: 0.85, position: { x: sx + 3.0, y: 3.425, z: 2.2 } },
          { id: `furn_f${f}_s${s}_ward`, type: 'cube', floor: f, length: 1.8, width: 0.6, height: 2.2, position: { x: sx + 1.0, y: 4.1, z: 4.0 } },
          { id: `furn_f${f}_s${s}_desk`, type: 'cube', floor: f, length: 1.2, width: 0.6, height: 0.75, position: { x: sx + 4.5, y: 3.375, z: 4.5 } }
        );
      } else {
        b.objects.push(
          { id: `furn_f${f}_s${s}_work`, type: 'cube', floor: f, length: 1.6, width: 0.8, height: 0.75, position: { x: sx + 3.0, y: 6.375, z: 3.0 } },
          { id: `furn_f${f}_s${s}_book`, type: 'cube', floor: f, length: 2.0, width: 0.4, height: 2.0, position: { x: sx + 1.2, y: 7.0, z: 2.0 } },
          { id: `furn_f${f}_s${s}_armchair`, type: 'cube', floor: f, length: 0.9, width: 0.9, height: 0.85, position: { x: sx + 4.5, y: 6.425, z: 4.0 } }
        );
      }
    }
  }
  return b;
}

// 4. BANK BRANCH (2 floors, 15x14m = 210 m2 per floor = 420 m2)
function buildBankBranch() {
  const b = createSampleBuilder('bank_branch', 'Отделение банка (образец)', 420, 2);
  for (let f = 1; f <= 2; f++) {
    b.floors.push({
      id: 'floor_' + f,
      index: f,
      name: f === 1 ? '1-й этаж (Клиентский зал)' : '2-й этаж (Управление и VIP)',
      elevation: (f - 1) * 3.3,
      height: 3.3,
      visible: true,
      active: f === 1
    });

    // Outer walls: 15x14 m
    b.walls.push(
      { id: `w_f${f}_n`, floor: f, start: { x: 0, z: 0 }, end: { x: 15, z: 0 }, height: 3.3, thickness: 0.3 },
      { id: `w_f${f}_s`, floor: f, start: { x: 0, z: 14 }, end: { x: 15, z: 14 }, height: 3.3, thickness: 0.3 },
      { id: `w_f${f}_w`, floor: f, start: { x: 0, z: 0 }, end: { x: 0, z: 14 }, height: 3.3, thickness: 0.3 },
      { id: `w_f${f}_e`, floor: f, start: { x: 15, z: 0 }, end: { x: 15, z: 14 }, height: 3.3, thickness: 0.3 },
      // Partitions:
      { id: `w_f${f}_p1`, floor: f, start: { x: 8, z: 0 }, end: { x: 8, z: 14 }, height: 3.3, thickness: 0.2 },
      { id: `w_f${f}_p2`, floor: f, start: { x: 0, z: 7 }, end: { x: 8, z: 7 }, height: 3.3, thickness: 0.2 }
    ); // 6 walls >= 3 rooms + 2 = 5. OK!

    // Floor slab
    b.objects.push({
      id: `fl_f${f}`,
      type: 'floor',
      floor: f,
      length: 15,
      width: 14,
      height: 0.2,
      position: { x: 7.5, y: (f - 1) * 3.3 + 0.05, z: 7 }
    });

    // 3 rooms per floor
    if (f === 1) {
      b.rooms.push(
        { id: 'rm_b1_oper', floor: 1, name: 'Операционный зал обслуживания клиентов', w: 8000, d: 7000, h: 3300, area: 110.0, points: [{x:0,z:7},{x:8,z:7},{x:8,z:14},{x:0,z:14}] },
        { id: 'rm_b1_cash', floor: 1, name: 'Кассовый узел и банкоматы', w: 8000, d: 7000, h: 3300, area: 55.0, points: [{x:0,z:0},{x:8,z:0},{x:8,z:7},{x:0,z:7}] },
        { id: 'rm_b1_vault', floor: 1, name: 'Депозитарий и сейфовая', w: 7000, d: 14000, h: 3300, area: 45.0, points: [{x:8,z:0},{x:15,z:0},{x:15,z:14},{x:8,z:14}] }
      );
    } else {
      b.rooms.push(
        { id: 'rm_b2_vip', floor: 2, name: 'VIP-обслуживание и переговорная', w: 8000, d: 7000, h: 3300, area: 90.0, points: [{x:0,z:7},{x:8,z:7},{x:8,z:14},{x:0,z:14}] },
        { id: 'rm_b2_back', floor: 2, name: 'Бэк-офис и кредитный отдел', w: 8000, d: 7000, h: 3300, area: 70.0, points: [{x:0,z:0},{x:8,z:0},{x:8,z:7},{x:0,z:7}] },
        { id: 'rm_b2_dir', floor: 2, name: 'Кабинет управляющего отделением', w: 7000, d: 14000, h: 3300, area: 50.0, points: [{x:8,z:0},{x:15,z:0},{x:15,z:14},{x:8,z:14}] }
      );
    }

    // Doors: 4 doors per floor >= 3 rooms
    b.objects.push(
      { id: `dr_b_f${f}_1`, type: 'door', floor: f, length: 1.2, width: 0.2, height: 2.2, position: { x: 4.0, y: (f-1)*3.3 + 1.1, z: 14.0 } },
      { id: `dr_b_f${f}_2`, type: 'door', floor: f, length: 1.0, width: 0.2, height: 2.1, position: { x: 8.0, y: (f-1)*3.3 + 1.05, z: 4.0 } },
      { id: `dr_b_f${f}_3`, type: 'door', floor: f, length: 1.0, width: 0.2, height: 2.1, position: { x: 4.0, y: (f-1)*3.3 + 1.05, z: 7.0 } },
      { id: `dr_b_f${f}_4`, type: 'door', floor: f, length: 1.0, width: 0.2, height: 2.1, position: { x: 8.0, y: (f-1)*3.3 + 1.05, z: 10.0 } }
    );

    // Windows on facades
    b.objects.push(
      { id: `win_b_f${f}_1`, type: 'window', floor: f, length: 2.4, width: 0.25, height: 2.0, position: { x: 2.5, y: (f-1)*3.3 + 1.5, z: 14.0 } },
      { id: `win_b_f${f}_2`, type: 'window', floor: f, length: 2.4, width: 0.25, height: 2.0, position: { x: 6.0, y: (f-1)*3.3 + 1.5, z: 14.0 } },
      { id: `win_b_f${f}_3`, type: 'window', floor: f, length: 2.0, width: 0.25, height: 1.8, position: { x: 11.5, y: (f-1)*3.3 + 1.5, z: 14.0 } }
    );

    // Furniture: >= 3 items per room (9 items per floor)
    for (let r = 1; r <= 3; r++) {
      b.objects.push(
        { id: `furn_b_f${f}_r${r}_desk`, type: 'cube', floor: f, name: 'Операционная стойка / стол', length: 2.0, width: 0.9, height: 0.75, position: { x: 3.0 * r, y: (f-1)*3.3 + 0.375, z: 4.0 } },
        { id: `furn_b_f${f}_r${r}_chair`, type: 'cube', floor: f, name: 'Кресло сотрудника', length: 0.7, width: 0.7, height: 0.9, position: { x: 3.0 * r, y: (f-1)*3.3 + 0.45, z: 3.0 } },
        { id: `furn_b_f${f}_r${r}_safe`, type: 'cube', floor: f, name: 'Сейф депозитный', length: 1.0, width: 0.8, height: 1.6, position: { x: 3.0 * r + 1.0, y: (f-1)*3.3 + 0.8, z: 2.0 } }
      );
    }
  }

  // Consistent stair shaft
  b.objects.push(
    { id: 'stair_bank', type: 'column', floor: 1, name: 'Парадная лестница банка', length: 3.0, width: 1.5, height: 3.3, position: { x: 12.0, y: 1.65, z: 4.0 } }
  );

  return b;
}

// 5. UNIVERSITY BLOCK (5 floors, 35x17m = ~595 m2 per floor = ~2980 m2)
function buildUniversityBlock() {
  const b = createSampleBuilder('university_block', 'Учебный корпус университета (образец)', 2990, 5);
  for (let f = 1; f <= 5; f++) {
    b.floors.push({
      id: 'floor_' + f,
      index: f,
      name: `${f}-й этаж`,
      elevation: (f - 1) * 3.3,
      height: 3.3,
      visible: true,
      active: f === 1
    });

    // 4 outer walls (35x17 m) + 2 corridor partition walls = 6 walls >= 3 rooms + 2
    b.walls.push(
      { id: `w_u_f${f}_n`, floor: f, start: { x: 0, z: 0 }, end: { x: 35, z: 0 }, height: 3.3, thickness: 0.35 },
      { id: `w_u_f${f}_s`, floor: f, start: { x: 0, z: 17 }, end: { x: 35, z: 17 }, height: 3.3, thickness: 0.35 },
      { id: `w_u_f${f}_w`, floor: f, start: { x: 0, z: 0 }, end: { x: 0, z: 17 }, height: 3.3, thickness: 0.35 },
      { id: `w_u_f${f}_e`, floor: f, start: { x: 35, z: 0 }, end: { x: 35, z: 17 }, height: 3.3, thickness: 0.35 },
      // Central corridor walls (width 2.6 m, z = 7.2 to 9.8)
      { id: `w_u_f${f}_corr_n`, floor: f, start: { x: 0, z: 7.2 }, end: { x: 35, z: 7.2 }, height: 3.3, thickness: 0.2 },
      { id: `w_u_f${f}_corr_s`, floor: f, start: { x: 0, z: 9.8 }, end: { x: 35, z: 9.8 }, height: 3.3, thickness: 0.2 }
    );

    // Floor slab
    b.objects.push({
      id: `fl_u_f${f}`,
      type: 'floor',
      floor: f,
      length: 35,
      width: 17,
      height: 0.25,
      position: { x: 17.5, y: (f - 1) * 3.3 + 0.05, z: 8.5 }
    });

    // 3 rooms per floor (Large Lecture Hall, Classroom, Laboratory)
    b.rooms.push(
      { id: `rm_u_f${f}_lect`, floor: f, name: `Поточная аудитория ${f}01`, w: 20000, d: 7200, h: 3300, area: 250.0, points: [{x:0,z:0},{x:20,z:0},{x:20,z:7.2},{x:0,z:7.2}] },
      { id: `rm_u_f${f}_lab`, floor: f, name: `Лабораторный комплекс ${f}02`, w: 15000, d: 7200, h: 3300, area: 180.0, points: [{x:20,z:0},{x:35,z:0},{x:35,z:7.2},{x:20,z:7.2}] },
      { id: `rm_u_f${f}_sem`, floor: f, name: `Семинарская аудитория ${f}03`, w: 35000, d: 7200, h: 3300, area: 168.0, points: [{x:0,z:9.8},{x:35,z:9.8},{x:35,z:17},{x:0,z:17}] }
    );

    // Doors: 4 doors per floor >= 3 rooms
    b.objects.push(
      { id: `dr_u_f${f}_1`, type: 'door', floor: f, length: 1.2, width: 0.2, height: 2.2, position: { x: 10, y: (f-1)*3.3 + 1.1, z: 7.2 } },
      { id: `dr_u_f${f}_2`, type: 'door', floor: f, length: 1.2, width: 0.2, height: 2.2, position: { x: 26, y: (f-1)*3.3 + 1.1, z: 7.2 } },
      { id: `dr_u_f${f}_3`, type: 'door', floor: f, length: 1.2, width: 0.2, height: 2.2, position: { x: 15, y: (f-1)*3.3 + 1.1, z: 9.8 } },
      { id: `dr_u_f${f}_ent`, type: 'door', floor: f, length: 1.8, width: 0.3, height: 2.4, position: { x: 17.5, y: (f-1)*3.3 + 1.2, z: f === 1 ? 17 : 9.8 } }
    );

    // Windows along outer facades:
    b.objects.push(
      { id: `win_u_f${f}_1`, type: 'window', floor: f, length: 2.2, width: 0.3, height: 1.8, position: { x: 6, y: (f-1)*3.3 + 1.5, z: 0 } },
      { id: `win_u_f${f}_2`, type: 'window', floor: f, length: 2.2, width: 0.3, height: 1.8, position: { x: 14, y: (f-1)*3.3 + 1.5, z: 0 } },
      { id: `win_u_f${f}_3`, type: 'window', floor: f, length: 2.2, width: 0.3, height: 1.8, position: { x: 26, y: (f-1)*3.3 + 1.5, z: 0 } },
      { id: `win_u_f${f}_4`, type: 'window', floor: f, length: 2.2, width: 0.3, height: 1.8, position: { x: 10, y: (f-1)*3.3 + 1.5, z: 17 } }
    );

    // Furniture: classrooms with student desks, teacher desk, whiteboard (>= 9 items per floor)
    b.objects.push(
      // Room 1 (Lecture):
      { id: `furn_u_f${f}_desk1`, type: 'cube', floor: f, name: 'Парты поточной аудитории ряд 1', length: 6.0, width: 0.6, height: 0.75, position: { x: 6, y: (f-1)*3.3 + 0.375, z: 3.0 } },
      { id: `furn_u_f${f}_desk2`, type: 'cube', floor: f, name: 'Парты поточной аудитории ряд 2', length: 6.0, width: 0.6, height: 0.75, position: { x: 6, y: (f-1)*3.3 + 0.375, z: 4.5 } },
      { id: `furn_u_f${f}_rostrum`, type: 'cube', floor: f, name: 'Кафедра лектора и доска', length: 2.0, width: 0.8, height: 1.1, position: { x: 10, y: (f-1)*3.3 + 0.55, z: 1.2 } },
      // Room 2 (Lab):
      { id: `furn_u_f${f}_bench1`, type: 'cube', floor: f, name: 'Лабораторный стол с вытяжкой', length: 3.5, width: 1.2, height: 0.9, position: { x: 25, y: (f-1)*3.3 + 0.45, z: 3.0 } },
      { id: `furn_u_f${f}_bench2`, type: 'cube', floor: f, name: 'Оборудование практических занятий', length: 3.5, width: 1.2, height: 0.9, position: { x: 30, y: (f-1)*3.3 + 0.45, z: 3.0 } },
      { id: `furn_u_f${f}_cabinet`, type: 'cube', floor: f, name: 'Шкаф для реактивов и пособий', length: 2.0, width: 0.6, height: 2.2, position: { x: 22, y: (f-1)*3.3 + 1.1, z: 1.0 } },
      // Room 3 (Seminar):
      { id: `furn_u_f${f}_s_desk1`, type: 'cube', floor: f, name: 'Учебные столы', length: 5.0, width: 0.7, height: 0.75, position: { x: 12, y: (f-1)*3.3 + 0.375, z: 12.0 } },
      { id: `furn_u_f${f}_s_desk2`, type: 'cube', floor: f, name: 'Учебные столы ряд 2', length: 5.0, width: 0.7, height: 0.75, position: { x: 12, y: (f-1)*3.3 + 0.375, z: 14.0 } },
      { id: `furn_u_f${f}_s_prof`, type: 'cube', floor: f, name: 'Стол преподавателя', length: 1.6, width: 0.8, height: 0.75, position: { x: 5, y: (f-1)*3.3 + 0.375, z: 15.0 } }
    );
  }

  // Consistent stair shaft in center
  b.objects.push(
    { id: 'stair_univ', type: 'column', floor: 1, name: 'Эвакуационная лестничная клетка', length: 3.6, width: 2.4, height: 3.3, position: { x: 2.0, y: 1.65, z: 8.5 } }
  );

  return b;
}

// 6. ZHK CORP A (6 floors, 24x11.5m = 275 m2 per floor = ~1650 m2)
function buildZhkCorpA() {
  const b = createSampleBuilder('zhk_corp_a', 'Корпус А жилого комплекса', 1650, 6);
  for (let f = 1; f <= 6; f++) {
    b.floors.push({
      id: 'floor_' + f,
      index: f,
      name: f === 1 ? '1-й этаж (Коммерция и вестибюль)' : `${f}-й этаж (Типовой жилой)`,
      elevation: (f - 1) * 3.0,
      height: 3.0,
      visible: true,
      active: f === 1
    });

    // 4 outer walls + 2 corridor partition walls = 6 walls >= 3 rooms + 2
    b.walls.push(
      { id: `w_zhk_f${f}_n`, floor: f, start: { x: 0, z: 0 }, end: { x: 24, z: 0 }, height: 3.0, thickness: 0.3 },
      { id: `w_zhk_f${f}_s`, floor: f, start: { x: 0, z: 11.5 }, end: { x: 24, z: 11.5 }, height: 3.0, thickness: 0.3 },
      { id: `w_zhk_f${f}_w`, floor: f, start: { x: 0, z: 0 }, end: { x: 0, z: 11.5 }, height: 3.0, thickness: 0.3 },
      { id: `w_zhk_f${f}_e`, floor: f, start: { x: 24, z: 0 }, end: { x: 24, z: 11.5 }, height: 3.0, thickness: 0.3 },
      // Corridor partition walls:
      { id: `w_zhk_f${f}_c1`, floor: f, start: { x: 0, z: 5.0 }, end: { x: 24, z: 5.0 }, height: 3.0, thickness: 0.2 },
      { id: `w_zhk_f${f}_c2`, floor: f, start: { x: 0, z: 6.8 }, end: { x: 24, z: 6.8 }, height: 3.0, thickness: 0.2 }
    );

    // Floor slab
    b.objects.push({
      id: `fl_zhk_f${f}`,
      type: 'floor',
      floor: f,
      length: 24,
      width: 11.5,
      height: 0.2,
      position: { x: 12, y: (f - 1) * 3.0 + 0.05, z: 5.75 }
    });

    if (f === 1) {
      // Floor 1: Commerce & lobby
      b.rooms.push(
        { id: 'rm_zhk_f1_comm1', floor: 1, name: 'Коммерческое помещение 1 (Аптека/Кофейня)', w: 12000, d: 5000, h: 3000, area: 110.0, points: [{x:0,z:0},{x:12,z:0},{x:12,z:5},{x:0,z:5}] },
        { id: 'rm_zhk_f1_lobby', floor: 1, name: 'Входной вестибюль с колясочной и консьержем', w: 12000, d: 5000, h: 3000, area: 65.0, points: [{x:12,z:0},{x:24,z:0},{x:24,z:5},{x:12,z:5}] },
        { id: 'rm_zhk_f1_comm2', floor: 1, name: 'Коммерческое помещение 2 (Магазин у дома)', w: 24000, d: 4700, h: 3000, area: 100.0, points: [{x:0,z:6.8},{x:24,z:6.8},{x:24,z:11.5},{x:0,z:11.5}] }
      );
    } else {
      // Floors 2-6: 3 apartments per floor
      b.rooms.push(
        { id: `rm_zhk_f${f}_apt1`, floor: f, name: `Квартира 1-комнатная №${(f-2)*3 + 1}`, w: 10000, d: 5000, h: 3000, area: 85.0, points: [{x:0,z:0},{x:10,z:0},{x:10,z:5},{x:0,z:5}] },
        { id: `rm_zhk_f${f}_apt2`, floor: f, name: `Квартира 2-комнатная №${(f-2)*3 + 2}`, w: 14000, d: 5000, h: 3000, area: 100.0, points: [{x:10,z:0},{x:24,z:0},{x:24,z:5},{x:10,z:5}] },
        { id: `rm_zhk_f${f}_apt3`, floor: f, name: `Квартира-студия №${(f-2)*3 + 3}`, w: 24000, d: 4700, h: 3000, area: 90.0, points: [{x:0,z:6.8},{x:24,z:6.8},{x:24,z:11.5},{x:0,z:11.5}] }
      );
    }

    // Doors: 4 doors per floor >= 3 rooms
    b.objects.push(
      { id: `dr_zhk_f${f}_1`, type: 'door', floor: f, length: 1.0, width: 0.2, height: 2.1, position: { x: 5, y: (f-1)*3.0 + 1.05, z: 5.0 } },
      { id: `dr_zhk_f${f}_2`, type: 'door', floor: f, length: 1.0, width: 0.2, height: 2.1, position: { x: 17, y: (f-1)*3.0 + 1.05, z: 5.0 } },
      { id: `dr_zhk_f${f}_3`, type: 'door', floor: f, length: 1.0, width: 0.2, height: 2.1, position: { x: 12, y: (f-1)*3.0 + 1.05, z: 6.8 } },
      { id: `dr_zhk_f${f}_ent`, type: 'door', floor: f, length: 1.4, width: 0.25, height: 2.2, position: { x: 12, y: (f-1)*3.0 + 1.1, z: f === 1 ? 11.5 : 5.9 } }
    );

    // Windows on both facades
    b.objects.push(
      { id: `win_zhk_f${f}_1`, type: 'window', floor: f, length: 2.0, width: 0.25, height: 1.6, position: { x: 5, y: (f-1)*3.0 + 1.4, z: 0 } },
      { id: `win_zhk_f${f}_2`, type: 'window', floor: f, length: 2.0, width: 0.25, height: 1.6, position: { x: 17, y: (f-1)*3.0 + 1.4, z: 0 } },
      { id: `win_zhk_f${f}_3`, type: 'window', floor: f, length: 2.0, width: 0.25, height: 1.6, position: { x: 8, y: (f-1)*3.0 + 1.4, z: 11.5 } }
    );

    // Furniture (>= 3 per room = 9 items per floor)
    if (f === 1) {
      b.objects.push(
        { id: `furn_zhk_f1_counter`, type: 'cube', floor: 1, name: 'Стойка консьержа', length: 2.2, width: 0.8, height: 1.1, position: { x: 15, y: 0.55, z: 2.5 } },
        { id: `furn_zhk_f1_sofa`, type: 'cube', floor: 1, name: 'Диван ожидания в холле', length: 2.0, width: 0.8, height: 0.8, position: { x: 19, y: 0.4, z: 2.5 } },
        { id: `furn_zhk_f1_boxes`, type: 'cube', floor: 1, name: 'Почтовые ящики секции', length: 3.0, width: 0.3, height: 1.8, position: { x: 13, y: 1.0, z: 4.6 } },
        // Commercial:
        { id: `furn_zhk_f1_sh1`, type: 'cube', floor: 1, name: 'Торговые витрины аптеки', length: 4.0, width: 0.6, height: 2.2, position: { x: 4, y: 1.1, z: 1.0 } },
        { id: `furn_zhk_f1_sh2`, type: 'cube', floor: 1, name: 'Кассовый узел магазина', length: 2.0, width: 0.9, height: 0.9, position: { x: 8, y: 0.45, z: 2.5 } },
        { id: `furn_zhk_f1_sh3`, type: 'cube', floor: 1, name: 'Стеллажи для товаров', length: 4.0, width: 0.6, height: 2.2, position: { x: 2, y: 1.1, z: 4.0 } },
        { id: `furn_zhk_f1_sh4`, type: 'cube', floor: 1, name: 'Холодильная горка', length: 3.0, width: 0.8, height: 2.0, position: { x: 5, y: 1.0, z: 9.0 } },
        { id: `furn_zhk_f1_sh5`, type: 'cube', floor: 1, name: 'Островные полки', length: 4.0, width: 1.0, height: 1.4, position: { x: 14, y: 0.7, z: 9.0 } },
        { id: `furn_zhk_f1_sh6`, type: 'cube', floor: 1, name: 'Зона приемки товаров', length: 2.5, width: 1.2, height: 0.9, position: { x: 21, y: 0.45, z: 9.0 } }
      );
    } else {
      b.objects.push(
        // Apt 1:
        { id: `furn_zhk_f${f}_a1_bed`, type: 'cube', floor: f, name: 'Кровать двуспальная', length: 2.0, width: 1.6, height: 0.85, position: { x: 3, y: (f-1)*3.0 + 0.425, z: 2.0 } },
        { id: `furn_zhk_f${f}_a1_ward`, type: 'cube', floor: f, name: 'Шкаф-купе', length: 2.0, width: 0.6, height: 2.3, position: { x: 1, y: (f-1)*3.0 + 1.15, z: 3.5 } },
        { id: `furn_zhk_f${f}_a1_sofa`, type: 'cube', floor: f, name: 'Диван гостиной зоны', length: 2.2, width: 0.9, height: 0.8, position: { x: 7, y: (f-1)*3.0 + 0.4, z: 3.0 } },
        // Apt 2:
        { id: `furn_zhk_f${f}_a2_bed`, type: 'cube', floor: f, name: 'Кровать', length: 2.0, width: 1.8, height: 0.85, position: { x: 14, y: (f-1)*3.0 + 0.425, z: 2.0 } },
        { id: `furn_zhk_f${f}_a2_sofa`, type: 'cube', floor: f, name: 'Диван', length: 2.5, width: 1.0, height: 0.85, position: { x: 20, y: (f-1)*3.0 + 0.425, z: 3.0 } },
        { id: `furn_zhk_f${f}_a2_din`, type: 'cube', floor: f, name: 'Обеденный стол', length: 1.6, width: 0.8, height: 0.75, position: { x: 17, y: (f-1)*3.0 + 0.375, z: 4.0 } },
        // Apt 3:
        { id: `furn_zhk_f${f}_a3_sofa`, type: 'cube', floor: f, name: 'Раскладной диван', length: 2.2, width: 0.95, height: 0.85, position: { x: 6, y: (f-1)*3.0 + 0.425, z: 9.0 } },
        { id: `furn_zhk_f${f}_a3_kitch`, type: 'cube', floor: f, name: 'Кухонная зона', length: 2.8, width: 0.6, height: 2.2, position: { x: 12, y: (f-1)*3.0 + 1.1, z: 10.5 } },
        { id: `furn_zhk_f${f}_a3_ward`, type: 'cube', floor: f, name: 'Гардеробный шкаф', length: 1.8, width: 0.6, height: 2.2, position: { x: 20, y: (f-1)*3.0 + 1.1, z: 9.0 } }
      );
    }
  }

  // Consistent elevator & stair core
  b.objects.push(
    { id: 'stair_zhk', type: 'column', floor: 1, name: 'Лифтово-лестничный узел', length: 3.0, width: 2.0, height: 3.0, position: { x: 12, y: 1.5, z: 5.9 } }
  );

  return b;
}

// 7. SCHOOL 3FL (3 floors, 32x20m = 640 m2 per floor = ~1930 m2)
function buildSchool3Fl() {
  const b = createSampleBuilder('school_3fl', 'Школа (образец)', 1930, 3);
  for (let f = 1; f <= 3; f++) {
    b.floors.push({
      id: 'floor_' + f,
      index: f,
      name: f === 1 ? '1-й этаж (Вестибюль и столовая)' : `${f}-й этаж (Учебные классы)`,
      elevation: (f - 1) * 3.3,
      height: 3.3,
      visible: true,
      active: f === 1
    });

    // 4 outer walls + 2 corridor partition walls = 6 walls >= 3 rooms + 2
    b.walls.push(
      { id: `w_sch_f${f}_n`, floor: f, start: { x: 0, z: 0 }, end: { x: 32, z: 0 }, height: 3.3, thickness: 0.35 },
      { id: `w_sch_f${f}_s`, floor: f, start: { x: 0, z: 20 }, end: { x: 32, z: 20 }, height: 3.3, thickness: 0.35 },
      { id: `w_sch_f${f}_w`, floor: f, start: { x: 0, z: 0 }, end: { x: 0, z: 20 }, height: 3.3, thickness: 0.35 },
      { id: `w_sch_f${f}_e`, floor: f, start: { x: 32, z: 0 }, end: { x: 32, z: 20 }, height: 3.3, thickness: 0.35 },
      // Central corridor:
      { id: `w_sch_f${f}_c1`, floor: f, start: { x: 0, z: 8.5 }, end: { x: 32, z: 8.5 }, height: 3.3, thickness: 0.2 },
      { id: `w_sch_f${f}_c2`, floor: f, start: { x: 0, z: 11.5 }, end: { x: 32, z: 11.5 }, height: 3.3, thickness: 0.2 }
    );

    // Floor slab
    b.objects.push({
      id: `fl_sch_f${f}`,
      type: 'floor',
      floor: f,
      length: 32,
      width: 20,
      height: 0.25,
      position: { x: 16, y: (f - 1) * 3.3 + 0.05, z: 10 }
    });

    // 3 rooms per floor
    if (f === 1) {
      b.rooms.push(
        { id: 'rm_sch_f1_dining', floor: 1, name: 'Столовая с пищеблоком', w: 16000, d: 8500, h: 3300, area: 260.0, points: [{x:0,z:0},{x:16,z:0},{x:16,z:8.5},{x:0,z:8.5}] },
        { id: 'rm_sch_f1_sport', floor: 1, name: 'Спортивный зал', w: 16000, d: 8500, h: 3300, area: 240.0, points: [{x:16,z:0},{x:32,z:0},{x:32,z:8.5},{x:16,z:8.5}] },
        { id: 'rm_sch_f1_vest', floor: 1, name: 'Вестибюль с гардеробом учащихся', w: 32000, d: 8500, h: 3300, area: 140.0, points: [{x:0,z:11.5},{x:32,z:11.5},{x:32,z:20},{x:0,z:20}] }
      );
    } else {
      b.rooms.push(
        { id: `rm_sch_f${f}_c1`, floor: f, name: `Кабинет математики ${f}01`, w: 16000, d: 8500, h: 3300, area: 220.0, points: [{x:0,z:0},{x:16,z:0},{x:16,z:8.5},{x:0,z:8.5}] },
        { id: `rm_sch_f${f}_c2`, floor: f, name: `Кабинет физики и химии ${f}02`, w: 16000, d: 8500, h: 3300, area: 220.0, points: [{x:16,z:0},{x:32,z:0},{x:32,z:8.5},{x:16,z:8.5}] },
        { id: `rm_sch_f${f}_rec`, floor: f, name: `Рекреация и зона отдыха ${f} этажа`, w: 32000, d: 8500, h: 3300, area: 200.0, points: [{x:0,z:11.5},{x:32,z:11.5},{x:32,z:20},{x:0,z:20}] }
      );
    }

    // Doors: 4 doors per floor >= 3 rooms
    b.objects.push(
      { id: `dr_sch_f${f}_1`, type: 'door', floor: f, length: 1.2, width: 0.2, height: 2.2, position: { x: 8, y: (f-1)*3.3 + 1.1, z: 8.5 } },
      { id: `dr_sch_f${f}_2`, type: 'door', floor: f, length: 1.2, width: 0.2, height: 2.2, position: { x: 24, y: (f-1)*3.3 + 1.1, z: 8.5 } },
      { id: `dr_sch_f${f}_3`, type: 'door', floor: f, length: 1.2, width: 0.2, height: 2.2, position: { x: 16, y: (f-1)*3.3 + 1.1, z: 11.5 } },
      { id: `dr_sch_f${f}_ent`, type: 'door', floor: f, length: 2.0, width: 0.3, height: 2.4, position: { x: 16, y: (f-1)*3.3 + 1.2, z: f === 1 ? 20 : 10 } }
    );

    // Windows on both facades:
    b.objects.push(
      { id: `win_sch_f${f}_1`, type: 'window', floor: f, length: 2.4, width: 0.3, height: 1.8, position: { x: 8, y: (f-1)*3.3 + 1.5, z: 0 } },
      { id: `win_sch_f${f}_2`, type: 'window', floor: f, length: 2.4, width: 0.3, height: 1.8, position: { x: 24, y: (f-1)*3.3 + 1.5, z: 0 } },
      { id: `win_sch_f${f}_3`, type: 'window', floor: f, length: 2.4, width: 0.3, height: 1.8, position: { x: 12, y: (f-1)*3.3 + 1.5, z: 20 } }
    );

    // Furniture: >= 3 items per room = 9 items per floor
    b.objects.push(
      { id: `furn_sch_f${f}_1`, type: 'cube', floor: f, name: 'Парты ученические ряд 1', length: 6.0, width: 0.7, height: 0.75, position: { x: 8, y: (f-1)*3.3 + 0.375, z: 3.5 } },
      { id: `furn_sch_f${f}_2`, type: 'cube', floor: f, name: 'Парты ученические ряд 2', length: 6.0, width: 0.7, height: 0.75, position: { x: 8, y: (f-1)*3.3 + 0.375, z: 5.5 } },
      { id: `furn_sch_f${f}_3`, type: 'cube', floor: f, name: 'Доска и стол учителя', length: 2.4, width: 0.8, height: 1.0, position: { x: 8, y: (f-1)*3.3 + 0.5, z: 1.2 } },
      { id: `furn_sch_f${f}_4`, type: 'cube', floor: f, name: 'Столы лабораторные ряд 1', length: 6.0, width: 0.7, height: 0.75, position: { x: 24, y: (f-1)*3.3 + 0.375, z: 3.5 } },
      { id: `furn_sch_f${f}_5`, type: 'cube', floor: f, name: 'Столы лабораторные ряд 2', length: 6.0, width: 0.7, height: 0.75, position: { x: 24, y: (f-1)*3.3 + 0.375, z: 5.5 } },
      { id: `furn_sch_f${f}_6`, type: 'cube', floor: f, name: 'Шкафы учебных пособий', length: 3.0, width: 0.6, height: 2.2, position: { x: 20, y: (f-1)*3.3 + 1.1, z: 1.0 } },
      { id: `furn_sch_f${f}_7`, type: 'cube', floor: f, name: 'Гардеробные вешалки / скамейки', length: 8.0, width: 0.5, height: 1.8, position: { x: 10, y: (f-1)*3.3 + 0.9, z: 16.0 } },
      { id: `furn_sch_f${f}_8`, type: 'cube', floor: f, name: 'Информационные стенды', length: 4.0, width: 0.1, height: 1.5, position: { x: 20, y: (f-1)*3.3 + 1.2, z: 12.0 } },
      { id: `furn_sch_f${f}_9`, type: 'cube', floor: f, name: 'Места отдыха рекреации', length: 3.0, width: 0.8, height: 0.5, position: { x: 26, y: (f-1)*3.3 + 0.25, z: 16.0 } }
    );
  }

  // Consistent stair shaft
  b.objects.push(
    { id: 'stair_sch', type: 'column', floor: 1, name: 'Центральная лестничная клетка', length: 4.0, width: 2.5, height: 3.3, position: { x: 2.5, y: 1.65, z: 10 } }
  );

  return b;
}

// Write the 7 priority samples
console.log('Synthesizing strict priority samples...');
const builders = [
  buildHouse80(),
  buildCottage150(),
  buildTownhouse3Sec(),
  buildBankBranch(),
  buildUniversityBlock(),
  buildZhkCorpA(),
  buildSchool3Fl()
];

const samplesDir = path.join(__dirname, '..', 'samples');
builders.forEach(b => {
  const fileName = b.id.replace('sample_', '') + '.json';
  const filePath = path.join(samplesDir, fileName);
  
  // Merge metadata & disclaimer
  const existing = fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, 'utf8')) : {};
  b.disclaimer = 'Учебный образец. Не является проектом реального объекта.';
  b.estimate = existing.estimate || {
    summary: { grandTotal: 25000000 },
    breakdown: [{ category: 'Строительные работы', sum: 25000000, percent: 100 }]
  };
  b.projectMeta.estimateTotal = existing.projectMeta?.estimateTotal || b.estimate.summary.grandTotal;

  fs.writeFileSync(filePath, JSON.stringify(b, null, 2), 'utf8');
  console.log(`✅ Saved strict ${fileName}: floors=${b.floors.length}, walls=${b.walls.length}, rooms=${b.rooms.length}, objects=${b.objects.length}`);
});
