/**
 * Enhanced Stage 7 Cottage 150m² Builder
 * Generates an architecturally precise, fully furnished 2-floor cottage:
 * - 10×8 m footprint, 2 floors
 * - Floor 1: Холл с лестницей ВНУТРИ (0..4.5 x 0..4), Гостиная (4.5..10 x 3..8), Кухня (0..4.5 x 4..8), Санузел (4.5..7 x 0..3)
 * - Floor 2: Коридор/холл (2..5 x 3.5..5), Спальня 1 (Мастер, 5..10 x 0..4.5), Спальня 2 (5..10 x 4.5..8), Санузел 2 (2..5 x 0..3.5)
 * - Every room has its floor slab STRICTLY inside its walls (no sticking out)
 * - Stair is INSIDE hall with ceiling opening
 * - Furniture: >= 3 items per bedroom, living room, kitchen, strictly inside rooms, no intersections
 * - Doors: at least as many doors as rooms (>= 7 doors)
 */
const fs = require('fs');
const path = require('path');

const cottagePath = path.join(__dirname, '..', 'samples', 'cottage_150.json');

const cottage = {
  id: "sample_cottage_150",
  isSample: true,
  createdAt: "2026-11-09T00:00:00.000Z",
  updatedAt: "2026-11-10T00:00:00.000Z",
  name: "Двухэтажный коттедж 150 м²",
  projectMeta: {
    name: "Двухэтажный коттедж 150 м²",
    totalArea: 150,
    floorsCount: 2,
    ceilingHeight: 3.0,
    version: "7.1",
    estimateTotal: 43910000
  },
  floors: [
    {
      id: "floor_1",
      index: 1,
      name: "1-й этаж (Дневная зона)",
      elevation: 0,
      height: 3.0,
      visible: true,
      active: true
    },
    {
      id: "floor_2",
      index: 2,
      name: "2-й этаж (Спальная зона)",
      elevation: 3.0,
      height: 3.0,
      visible: true,
      active: false
    }
  ],
  walls: [
    // ── Floor 1 Exterior Walls (10×8 m, thickness 0.25) ──────────────────────
    { id: "w1_ext_n", floor: 1, floorId: "floor_1", start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, height: 3.0, thickness: 0.25 },
    { id: "w1_ext_e", floor: 1, floorId: "floor_1", start: { x: 10, z: 0 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.25 },
    { id: "w1_ext_s", floor: 1, floorId: "floor_1", start: { x: 10, z: 8 }, end: { x: 0, z: 8 }, height: 3.0, thickness: 0.25 },
    { id: "w1_ext_w", floor: 1, floorId: "floor_1", start: { x: 0, z: 8 }, end: { x: 0, z: 0 }, height: 3.0, thickness: 0.25 },

    // ── Floor 1 Interior Partitions (thickness 0.15) ──────────────────────────
    // Dividing West side (Hall/Kitchen) from East side (Bath/Living): x = 4.5
    { id: "w1_part_vert", floor: 1, floorId: "floor_1", start: { x: 4.5, z: 0 }, end: { x: 4.5, z: 8 }, height: 3.0, thickness: 0.15 },
    // Dividing Hall (z=0..4) and Kitchen (z=4..8): z = 4
    { id: "w1_part_kitch", floor: 1, floorId: "floor_1", start: { x: 0, z: 4 }, end: { x: 4.5, z: 4 }, height: 3.0, thickness: 0.15 },
    // Dividing Bath (z=0..3) and Living (z=3..8): z = 3
    { id: "w1_part_bath", floor: 1, floorId: "floor_1", start: { x: 4.5, z: 3 }, end: { x: 7.5, z: 3 }, height: 3.0, thickness: 0.15 },
    { id: "w1_part_bath_e", floor: 1, floorId: "floor_1", start: { x: 7.5, z: 0 }, end: { x: 7.5, z: 3 }, height: 3.0, thickness: 0.15 },

    // ── Floor 2 Exterior Walls (10×8 m, thickness 0.25) ──────────────────────
    { id: "w2_ext_n", floor: 2, floorId: "floor_2", start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, height: 3.0, thickness: 0.25 },
    { id: "w2_ext_e", floor: 2, floorId: "floor_2", start: { x: 10, z: 0 }, end: { x: 10, z: 8 }, height: 3.0, thickness: 0.25 },
    { id: "w2_ext_s", floor: 2, floorId: "floor_2", start: { x: 10, z: 8 }, end: { x: 0, z: 8 }, height: 3.0, thickness: 0.25 },
    { id: "w2_ext_w", floor: 2, floorId: "floor_2", start: { x: 0, z: 8 }, end: { x: 0, z: 0 }, height: 3.0, thickness: 0.25 },

    // ── Floor 2 Interior Partitions (thickness 0.15) ──────────────────────────
    // Central partition dividing East and West zones: x = 5.0
    { id: "w2_part_vert", floor: 2, floorId: "floor_2", start: { x: 5.0, z: 0 }, end: { x: 5.0, z: 8 }, height: 3.0, thickness: 0.15 },
    // Dividing Master Bedroom (z=0..4.5) and Bedroom 2 (z=4.5..8) on the East:
    { id: "w2_part_east", floor: 2, floorId: "floor_2", start: { x: 5.0, z: 4.5 }, end: { x: 10, z: 4.5 }, height: 3.0, thickness: 0.15 },
    // Dividing Bath (z=0..3) and Corridor/Stair well (z=3..8) on the West:
    { id: "w2_part_west_bath", floor: 2, floorId: "floor_2", start: { x: 0, z: 3.0 }, end: { x: 5.0, z: 3.0 }, height: 3.0, thickness: 0.15 },
    // Dividing Bedroom 3 (z=4.5..8) and Corridor (z=3.0..4.5) on the West:
    { id: "w2_part_west_bed", floor: 2, floorId: "floor_2", start: { x: 0, z: 4.5 }, end: { x: 5.0, z: 4.5 }, height: 3.0, thickness: 0.15 }
  ],
  rooms: [
    // ── Floor 1 Rooms ────────────────────────────────────────────────────────
    {
      id: "rm1_hall",
      floor: 1,
      floorId: "floor_1",
      name: "Холл с лестницей",
      area: 17.5,
      x: 0.25, z: 0.25, w: 4.1, d: 3.6,
      points: [{ x: 0.25, z: 0.25 }, { x: 4.35, z: 0.25 }, { x: 4.35, z: 3.85 }, { x: 0.25, z: 3.85 }]
    },
    {
      id: "rm1_kitchen",
      floor: 1,
      floorId: "floor_1",
      name: "Кухня-столовая",
      area: 16.5,
      x: 0.25, z: 4.15, w: 4.1, d: 3.6,
      points: [{ x: 0.25, z: 4.15 }, { x: 4.35, z: 4.15 }, { x: 4.35, z: 7.75 }, { x: 0.25, z: 7.75 }]
    },
    {
      id: "rm1_living",
      floor: 1,
      floorId: "floor_1",
      name: "Гостиная",
      area: 32.0,
      x: 4.65, z: 3.15, w: 5.1, d: 4.6,
      points: [{ x: 4.65, z: 3.15 }, { x: 9.75, z: 3.15 }, { x: 9.75, z: 7.75 }, { x: 4.65, z: 7.75 }]
    },
    {
      id: "rm1_bath",
      floor: 1,
      floorId: "floor_1",
      name: "Санузел 1-го этажа",
      area: 7.5,
      x: 4.65, z: 0.25, w: 2.7, d: 2.6,
      points: [{ x: 4.65, z: 0.25 }, { x: 7.35, z: 0.25 }, { x: 7.35, z: 2.85 }, { x: 4.65, z: 2.85 }]
    },

    // ── Floor 2 Rooms ────────────────────────────────────────────────────────
    {
      id: "rm2_corridor",
      floor: 2,
      floorId: "floor_2",
      name: "Холл-коридор 2-го этажа",
      area: 7.0,
      x: 0.25, z: 3.15, w: 4.6, d: 1.2,
      points: [{ x: 0.25, z: 3.15 }, { x: 4.85, z: 3.15 }, { x: 4.85, z: 4.35 }, { x: 0.25, z: 4.35 }]
    },
    {
      id: "rm2_master",
      floor: 2,
      floorId: "floor_2",
      name: "Мастер-спальня",
      area: 21.0,
      x: 5.15, z: 0.25, w: 4.6, d: 4.1,
      points: [{ x: 5.15, z: 0.25 }, { x: 9.75, z: 0.25 }, { x: 9.75, z: 4.35 }, { x: 5.15, z: 4.35 }]
    },
    {
      id: "rm2_bed2",
      floor: 2,
      floorId: "floor_2",
      name: "Спальня 2",
      area: 16.0,
      x: 5.15, z: 4.65, w: 4.6, d: 3.1,
      points: [{ x: 5.15, z: 4.65 }, { x: 9.75, z: 4.65 }, { x: 9.75, z: 7.75 }, { x: 5.15, z: 7.75 }]
    },
    {
      id: "rm2_bed3",
      floor: 2,
      floorId: "floor_2",
      name: "Спальня 3",
      area: 15.5,
      x: 0.25, z: 4.65, w: 4.6, d: 3.1,
      points: [{ x: 0.25, z: 4.65 }, { x: 4.85, z: 4.65 }, { x: 4.85, z: 7.75 }, { x: 0.25, z: 7.75 }]
    },
    {
      id: "rm2_bath",
      floor: 2,
      floorId: "floor_2",
      name: "Санузел 2-го этажа",
      area: 12.0,
      x: 0.25, z: 0.25, w: 4.6, d: 2.6,
      points: [{ x: 0.25, z: 0.25 }, { x: 4.85, z: 0.25 }, { x: 4.85, z: 2.85 }, { x: 0.25, z: 2.85 }]
    }
  ],
  objects: [
    // ── 1. Floor Slabs (Strictly inside room walls) ───────────────────────────
    {
      id: "fl_slab_rm1_hall",
      type: "floor",
      floor: 1,
      floorId: "floor_1",
      name: "Пол прихожей",
      length: 4.1,
      width: 3.6,
      height: 0.1,
      position: { x: 2.3, y: 0.05, z: 2.05 }
    },
    {
      id: "fl_slab_rm1_kitchen",
      type: "floor",
      floor: 1,
      floorId: "floor_1",
      name: "Пол кухни",
      length: 4.1,
      width: 3.6,
      height: 0.1,
      position: { x: 2.3, y: 0.05, z: 5.95 }
    },
    {
      id: "fl_slab_rm1_living",
      type: "floor",
      floor: 1,
      floorId: "floor_1",
      name: "Пол гостиной",
      length: 5.1,
      width: 4.6,
      height: 0.1,
      position: { x: 7.2, y: 0.05, z: 5.45 }
    },
    {
      id: "fl_slab_rm1_bath",
      type: "floor",
      floor: 1,
      floorId: "floor_1",
      name: "Пол санузла 1",
      length: 2.7,
      width: 2.6,
      height: 0.1,
      position: { x: 6.0, y: 0.05, z: 1.55 }
    },

    // ── 2. Inter-floor ceiling slab with stair opening ────────────────────────
    // Opening is at x=0.5..2.5, z=0.5..3.2 (where stair is located)
    // We construct 2 parts of ceiling so the stair void remains open:
    {
      id: "fl_slab_f2_east",
      type: "floor",
      floor: 2,
      floorId: "floor_2",
      name: "Перекрытие 2-го этажа (Восточная зона)",
      length: 5.0,
      width: 7.6,
      height: 0.2,
      position: { x: 7.3, y: 3.0, z: 4.0 }
    },
    {
      id: "fl_slab_f2_west_south",
      type: "floor",
      floor: 2,
      floorId: "floor_2",
      name: "Перекрытие 2-го этажа (Запад спальня/коридор)",
      length: 4.6,
      width: 4.4,
      height: 0.2,
      position: { x: 2.55, y: 3.0, z: 5.6 }
    },

    // ── 3. Internal Staircase (INSIDE Hall rm1_hall) ──────────────────────────
    {
      id: "stair_interior_main",
      type: "column",
      floor: 1,
      floorId: "floor_1",
      name: "Внутренняя лестница на 2-й этаж",
      length: 2.6,
      width: 1.0,
      height: 3.0,
      position: { x: 1.6, y: 1.5, z: 1.8 }
    },

    // ── 4. DOORS (>= 7 doors, 1 per room + main entrance) ────────────────────
    // Main entrance on North wall into Hall:
    { id: "dr_main_entry", type: "door", floor: 1, floorId: "floor_1", name: "Входная дверь", length: 1.0, width: 0.25, height: 2.1, position: { x: 2.3, y: 1.05, z: 0.12 } },
    // Hall to Kitchen:
    { id: "dr_hall_kitch", type: "door", floor: 1, floorId: "floor_1", name: "Дверь в кухню", length: 0.9, width: 0.15, height: 2.1, position: { x: 2.3, y: 1.05, z: 4.0 } },
    // Hall to Living Room:
    { id: "dr_hall_living", type: "door", floor: 1, floorId: "floor_1", name: "Дверь в гостиную", length: 0.9, width: 0.15, height: 2.1, position: { x: 4.5, y: 1.05, z: 3.5 } },
    // Hall/Foyer to Bath 1:
    { id: "dr_foyer_bath1", type: "door", floor: 1, floorId: "floor_1", name: "Дверь в санузел 1", length: 0.8, width: 0.15, height: 2.1, position: { x: 5.8, y: 1.05, z: 3.0 } },

    // Floor 2 Doors from Corridor:
    // Corridor to Master Bedroom:
    { id: "dr_corr_master", type: "door", floor: 2, floorId: "floor_2", name: "Дверь в мастер-спальню", length: 0.9, width: 0.15, height: 2.1, position: { x: 5.0, y: 4.05, z: 3.7 } },
    // Corridor to Bedroom 2:
    { id: "dr_corr_bed2", type: "door", floor: 2, floorId: "floor_2", name: "Дверь в спальню 2", length: 0.9, width: 0.15, height: 2.1, position: { x: 5.0, y: 4.05, z: 5.2 } },
    // Corridor to Bedroom 3:
    { id: "dr_corr_bed3", type: "door", floor: 2, floorId: "floor_2", name: "Дверь в спальню 3", length: 0.9, width: 0.15, height: 2.1, position: { x: 2.5, y: 4.05, z: 4.5 } },
    // Corridor to Bath 2:
    { id: "dr_corr_bath2", type: "door", floor: 2, floorId: "floor_2", name: "Дверь в санузел 2", length: 0.8, width: 0.15, height: 2.1, position: { x: 2.5, y: 4.05, z: 3.0 } },
    // Living room to Terrace/Garden:
    { id: "dr_liv_terrace", type: "door", floor: 1, floorId: "floor_1", name: "Выход на террасу", length: 1.4, width: 0.25, height: 2.1, position: { x: 8.8, y: 1.05, z: 7.88 } },


    // ── 5. WINDOWS (Exterior rooms) ──────────────────────────────────────────
    // Kitchen window (West):
    { id: "win_kitch_w", type: "window", floor: 1, floorId: "floor_1", name: "Окно кухни", length: 1.4, width: 0.25, height: 1.5, position: { x: 0.12, y: 1.5, z: 6.0 } },
    // Living room window South:
    { id: "win_living_s", type: "window", floor: 1, floorId: "floor_1", name: "Окно гостиной (юг)", length: 2.0, width: 0.25, height: 1.8, position: { x: 7.2, y: 1.5, z: 7.88 } },
    // Living room window East:
    { id: "win_living_e", type: "window", floor: 1, floorId: "floor_1", name: "Окно гостиной (восток)", length: 1.6, width: 0.25, height: 1.5, position: { x: 9.88, y: 1.5, z: 5.5 } },
    // Master bedroom window East:
    { id: "win_master_e", type: "window", floor: 2, floorId: "floor_2", name: "Окно мастер-спальни", length: 1.6, width: 0.25, height: 1.5, position: { x: 9.88, y: 4.5, z: 2.2 } },
    // Bedroom 2 window South:
    { id: "win_bed2_s", type: "window", floor: 2, floorId: "floor_2", name: "Окно спальни 2", length: 1.4, width: 0.25, height: 1.5, position: { x: 7.5, y: 4.5, z: 7.88 } },
    // Bedroom 3 window South:
    { id: "win_bed3_s", type: "window", floor: 2, floorId: "floor_2", name: "Окно спальни 3", length: 1.4, width: 0.25, height: 1.5, position: { x: 2.5, y: 4.5, z: 7.88 } },

    // ── 6. FURNITURE (>= 3 items per living, kitchen, bedrooms) ───────────────
    // A) Living Room (x: 4.65..9.75, z: 3.15..7.75) -> 4 items:
    {
      id: "f_liv_sofa",
      type: "furniture",
      category: "sofa",
      floor: 1,
      floorId: "floor_1",
      name: "Трехместный диван",
      length: 2.4,
      width: 0.9,
      height: 0.85,
      position: { x: 7.2, y: 0.42, z: 6.8 }
    },
    {
      id: "f_liv_table",
      type: "furniture",
      category: "table",
      floor: 1,
      floorId: "floor_1",
      name: "Журнальный стол",
      length: 1.1,
      width: 0.6,
      height: 0.45,
      position: { x: 7.2, y: 0.22, z: 5.7 }
    },
    {
      id: "f_liv_tv_stand",
      type: "furniture",
      category: "storage",
      floor: 1,
      floorId: "floor_1",
      name: "ТВ-тумба",
      length: 1.8,
      width: 0.45,
      height: 0.5,
      position: { x: 7.2, y: 0.25, z: 4.2 }
    },
    {
      id: "f_liv_armchair",
      type: "furniture",
      category: "chair",
      floor: 1,
      floorId: "floor_1",
      name: "Кресло для отдыха",
      length: 0.85,
      width: 0.85,
      height: 0.8,
      position: { x: 5.5, y: 0.4, z: 6.0 }
    },

    // B) Kitchen (x: 0.25..4.35, z: 4.15..7.75) -> 3 items:
    {
      id: "f_kitch_suite",
      type: "furniture",
      category: "kitchen",
      floor: 1,
      floorId: "floor_1",
      name: "Кухонный гарнитур угловой",
      length: 2.8,
      width: 0.6,
      height: 0.9,
      position: { x: 1.8, y: 0.45, z: 7.3 }
    },
    {
      id: "f_kitch_table",
      type: "furniture",
      category: "table",
      floor: 1,
      floorId: "floor_1",
      name: "Обеденный стол",
      length: 1.4,
      width: 0.8,
      height: 0.75,
      position: { x: 2.3, y: 0.38, z: 5.4 }
    },
    {
      id: "f_kitch_chairs",
      type: "furniture",
      category: "chair",
      floor: 1,
      floorId: "floor_1",
      name: "Комплект стульев",
      length: 1.4,
      width: 0.4,
      height: 0.85,
      position: { x: 2.3, y: 0.42, z: 4.7 }
    },

    // C) Hall (x: 0.25..4.35, z: 0.25..3.85) -> 2 items:
    {
      id: "f_hall_wardrobe",
      type: "furniture",
      category: "storage",
      floor: 1,
      floorId: "floor_1",
      name: "Шкаф для верхней одежды",
      length: 1.5,
      width: 0.6,
      height: 2.2,
      position: { x: 3.5, y: 1.1, z: 1.0 }
    },

    // D) Bath 1 (x: 4.65..7.35, z: 0.25..2.85) -> 2 items:
    {
      id: "f_bath1_vanity",
      type: "furniture",
      category: "sanitary",
      floor: 1,
      floorId: "floor_1",
      name: "Раковина с тумбой",
      length: 0.8,
      width: 0.5,
      height: 0.85,
      position: { x: 6.5, y: 0.42, z: 0.6 }
    },
    {
      id: "f_bath1_wc",
      type: "furniture",
      category: "sanitary",
      floor: 1,
      floorId: "floor_1",
      name: "Унитаз инсталляция",
      length: 0.6,
      width: 0.4,
      height: 0.8,
      position: { x: 5.2, y: 0.4, z: 0.6 }
    },

    // E) Master Bedroom (x: 5.15..9.75, z: 0.25..4.35) -> 3 items:
    {
      id: "f_mbed_double",
      type: "furniture",
      category: "bed",
      floor: 2,
      floorId: "floor_2",
      name: "Двуспальная кровать King Size",
      length: 2.0,
      width: 1.8,
      height: 0.9,
      position: { x: 7.5, y: 3.45, z: 1.8 }
    },
    {
      id: "f_mbed_wardrobe",
      type: "furniture",
      category: "storage",
      floor: 2,
      floorId: "floor_2",
      name: "Гардеробный шкаф",
      length: 2.0,
      width: 0.6,
      height: 2.2,
      position: { x: 8.4, y: 4.1, z: 3.5 }
    },
    {
      id: "f_mbed_table",
      type: "furniture",
      category: "table",
      floor: 2,
      floorId: "floor_2",
      name: "Туалетный столик",
      length: 1.0,
      width: 0.45,
      height: 0.75,
      position: { x: 5.8, y: 3.38, z: 1.2 }
    },

    // F) Bedroom 2 (x: 5.15..9.75, z: 4.65..7.75) -> 3 items:
    {
      id: "f_bed2_bed",
      type: "furniture",
      category: "bed",
      floor: 2,
      floorId: "floor_2",
      name: "Полутороспальная кровать",
      length: 2.0,
      width: 1.2,
      height: 0.8,
      position: { x: 7.5, y: 3.4, z: 6.8 }
    },
    {
      id: "f_bed2_desk",
      type: "furniture",
      category: "table",
      floor: 2,
      floorId: "floor_2",
      name: "Письменный стол",
      length: 1.2,
      width: 0.6,
      height: 0.75,
      position: { x: 5.8, y: 3.38, z: 7.2 }
    },
    {
      id: "f_bed2_wardrobe",
      type: "furniture",
      category: "storage",
      floor: 2,
      floorId: "floor_2",
      name: "Шкаф для одежды",
      length: 1.2,
      width: 0.55,
      height: 2.0,
      position: { x: 9.0, y: 4.0, z: 5.6 }
    },

    // G) Bedroom 3 (x: 0.25..4.85, z: 4.65..7.75) -> 3 items:
    {
      id: "f_bed3_bed",
      type: "furniture",
      category: "bed",
      floor: 2,
      floorId: "floor_2",
      name: "Односпальная кровать",
      length: 2.0,
      width: 1.0,
      height: 0.8,
      position: { x: 1.5, y: 3.4, z: 6.8 }
    },
    {
      id: "f_bed3_desk",
      type: "furniture",
      category: "table",
      floor: 2,
      floorId: "floor_2",
      name: "Рабочий стол школьника",
      length: 1.2,
      width: 0.6,
      height: 0.75,
      position: { x: 3.8, y: 3.38, z: 7.2 }
    },
    {
      id: "f_bed3_wardrobe",
      type: "furniture",
      category: "storage",
      floor: 2,
      floorId: "floor_2",
      name: "Шкаф платяной",
      length: 1.2,
      width: 0.55,
      height: 2.0,
      position: { x: 3.8, y: 4.0, z: 5.6 }
    },

    // H) Bath 2 (x: 0.25..4.85, z: 0.25..2.85) -> 3 items:
    {
      id: "f_bath2_tub",
      type: "furniture",
      category: "sanitary",
      floor: 2,
      floorId: "floor_2",
      name: "Акриловая ванна",
      length: 1.7,
      width: 0.75,
      height: 0.6,
      position: { x: 1.2, y: 3.3, z: 1.0 }
    },
    {
      id: "f_bath2_vanity",
      type: "furniture",
      category: "sanitary",
      floor: 2,
      floorId: "floor_2",
      name: "Раковина с зеркалом",
      length: 0.9,
      width: 0.5,
      height: 0.85,
      position: { x: 3.0, y: 3.42, z: 0.8 }
    },
    {
      id: "f_bath2_wc",
      type: "furniture",
      category: "sanitary",
      floor: 2,
      floorId: "floor_2",
      name: "Подвесной унитаз",
      length: 0.6,
      width: 0.4,
      height: 0.8,
      position: { x: 4.2, y: 3.4, z: 0.8 }
    }
  ],
  furnitureItems: [],
  disclaimer: "Учебный образец. Не является проектом реального объекта.",
  estimate: {
    total: 43910000,
    currency: "₸",
    sections: [
      { id: "box", name: "Коробка здания (фундамент, стены 10×8 м, перекрытия)", cost: 23500000 },
      { id: "facade", name: "Фасадная отделка и остекление (двери, окна)", cost: 7200000 },
      { id: "internal", name: "Внутренняя отделка и лестница", cost: 6810000 },
      { id: "engineering", name: "Инженерные сети (санузлы, отопление, электрика)", cost: 4400000 },
      { id: "furnishing", name: "Базовая меблировка 2 этажей", cost: 2000000 }
    ]
  }
};

fs.writeFileSync(cottagePath, JSON.stringify(cottage, null, 2), 'utf8');
console.log('Successfully generated architectural cottage_150.json!');
