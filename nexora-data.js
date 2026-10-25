/**
 * NEXORA HOME — Architectural Data & CAD State Management Engine
 * Version 6.0 Quiet Luxury Master
 * Strictly harmonized: 108.0 m² single-storey contemporary residence
 * Total Project Budget: 48 500 000 ₸
 */

(function(global) {
  'use strict';

  const STORAGE_KEY = 'NEXORA_HOME_PROJECT_V7_REFERENCE_MASTER';

  // --- ARCHITECTURAL ROOMS (Sum = 108.0 m²) ---
  const defaultRooms = [
    {
      id: 'rm_great_room',
      name: 'Гостиная-кухня (Great Room)',
      code: '101',
      num: '101',
      w: 11000,
      d: 5600,
      h: 3000,
      area: 61.7,
      floorType: 'Дуб натуральный',
      wallFinish: 'Минеральная штукатурка слоновая кость',
      purpose: 'Объединенное пространство лаунджа, столовой, кухни и рабочей зоны',
      bounds: { minX: -5.5, maxX: 5.5, minZ: 0.0, maxZ: 5.6 },
      x: 0,
      y: 0
    },
    {
      id: 'rm_master_bed',
      name: 'Мастер-спальня',
      code: '102',
      num: '102',
      w: 4800,
      d: 4200,
      h: 3000,
      area: 20.2,
      floorType: 'Дуб натуральный',
      wallFinish: 'Текстильные панели и теплая штукатурка',
      purpose: 'Основная спальня с двуспальной кроватью Minotti, гардеробом и панорамными окнами',
      bounds: { minX: -5.5, maxX: -0.7, minZ: -4.2, maxZ: 0.0 },
      x: 0,
      y: 5600
    },
    {
      id: 'rm_hall',
      name: 'Холл / Прихожая',
      code: '103',
      num: '103',
      w: 2400,
      d: 4200,
      h: 3000,
      area: 10.1,
      floorType: 'Керамогранит серый',
      wallFinish: 'Матовая интерьерная краска',
      purpose: 'Центральный распределительный коридор и гардеробная зона',
      bounds: { minX: -0.7, maxX: 1.7, minZ: -4.2, maxZ: 0.0 },
      x: 4800,
      y: 5600
    },
    {
      id: 'rm_bath',
      name: 'Ванная комната',
      code: '104',
      num: '104',
      w: 3800,
      d: 4200,
      h: 3000,
      area: 16.0,
      floorType: 'Мрамор Calacatta',
      wallFinish: 'Керамогранит и влагостойкая отделка',
      purpose: 'Просторная ванная со стеклянной душевой кабиной, полотенцесушителем и сантехникой',
      bounds: { minX: 1.7, maxX: 5.5, minZ: -4.2, maxZ: 0.0 },
      x: 7200,
      y: 5600
    }
  ];

  // --- MULTI-PART HIGH-FIDELITY FURNITURE ITEMS (Zero Blue, Zero Green) ---
  const defaultFurniture = [
    {
      id: 'furn_sofa_flexform',
      name: 'Диван Flexform Groundpiece',
      category: 'Гостиная',
      subCategory: 'Диваны',
      roomId: 'rm_great_room',
      brand: 'Flexform Italy',
      meshType: 'sofa_flexform',
      posX: 2.8,
      posY: 0.16,
      posZ: 4.2,
      rotY: 0,
      w: 2.80,
      h: 0.75,
      d: 1.10,
      price: 1450000,
      qty: 1,
      color: 'var(--col-ivory)',
      materials: 'Ткань рогожка, пенополиуретан, каркас из массива',
      dims: '280 × 110 × 75 см'
    },
    {
      id: 'furn_armchair_minotti',
      name: 'Кресло Minotti Aston',
      category: 'Гостиная',
      subCategory: 'Кресла',
      roomId: 'rm_great_room',
      brand: 'Minotti',
      meshType: 'lounge_armchair',
      posX: 1.1,
      posY: 0.16,
      posZ: 3.4,
      rotY: Math.PI / 3,
      w: 0.95,
      h: 0.78,
      d: 0.90,
      price: 940000,
      qty: 1,
      color: 'var(--col-ivory)',
      materials: 'Ткань букле, массив дуба, латунь',
      dims: '95 × 90 × 78 см'
    },
    {
      id: 'furn_dining_table',
      name: 'Стол Poliform Concorde',
      category: 'Столовая',
      subCategory: 'Столы',
      roomId: 'rm_great_room',
      brand: 'Poliform',
      meshType: 'dining_table_detailed',
      posX: -2.8,
      posY: 0.16,
      posZ: 3.4,
      rotY: 0,
      w: 2.20,
      h: 0.76,
      d: 1.05,
      price: 980000,
      qty: 1,
      color: 'var(--col-oak)',
      materials: 'Массив натурального дуба, фацетированная кромка',
      dims: '220 × 105 × 76 см'
    },
    {
      id: 'furn_chairs_group',
      name: 'Стулья Carl Hansen CH24 (4 шт)',
      category: 'Столовая',
      subCategory: 'Стулья',
      roomId: 'rm_great_room',
      brand: 'Carl Hansen',
      meshType: 'dining_chairs_set',
      posX: -2.8,
      posY: 0.16,
      posZ: 3.4,
      rotY: 0,
      w: 2.40,
      h: 0.78,
      d: 1.50,
      price: 420000,
      qty: 1,
      color: 'var(--col-ivory)',
      materials: 'Массив ясеня, натуральный бумажный корд',
      dims: 'Комплект из 4 стульев'
    },
    {
      id: 'furn_kitchen_island',
      name: 'Остров Boffi K14',
      category: 'Кухня',
      subCategory: 'Гарнитуры',
      roomId: 'rm_great_room',
      brand: 'Boffi',
      meshType: 'kitchen_linear_suite',
      posX: -2.8,
      posY: 0.16,
      posZ: 1.2,
      rotY: 0,
      w: 3.20,
      h: 0.92,
      d: 1.10,
      price: 1850000,
      qty: 1,
      color: 'var(--col-graphite)',
      materials: 'Шлифованный травертин, матовый графитовый лак, дуб',
      dims: '320 × 110 × 92 см'
    },
    {
      id: 'furn_bed_minotti',
      name: 'Кровать Minotti Tape Cord',
      category: 'Спальня',
      subCategory: 'Кровати',
      roomId: 'rm_master_bed',
      brand: 'Minotti',
      meshType: 'bed_detailed',
      posX: -3.2,
      posY: 0.16,
      posZ: -2.3,
      rotY: 0,
      w: 2.10,
      h: 1.10,
      d: 2.30,
      price: 1650000,
      qty: 1,
      color: 'var(--col-ivory)',
      materials: 'Текстильная обивка слоновая кость, массив термо-дуба',
      dims: '210 × 230 × 110 см'
    },
    {
      id: 'furn_wardrobe_molteni',
      name: 'Гардеробная система Molteni&C',
      category: 'Спальня',
      subCategory: 'Шкафы',
      roomId: 'rm_master_bed',
      brand: 'Molteni&C',
      meshType: 'wardrobe_detailed',
      posX: -5.0,
      posY: 0.16,
      posZ: -2.1,
      rotY: Math.PI / 2,
      w: 3.20,
      h: 2.70,
      d: 0.65,
      price: 1250000,
      qty: 1,
      color: 'var(--col-walnut)',
      materials: 'Шпон термо-ясеня, алюминиевый анодированный профиль',
      dims: '320 × 65 × 270 см'
    },
    {
      id: 'furn_bath_suite',
      name: 'Сантехника Antonio Lupi',
      category: 'Ванная',
      subCategory: 'Сантехника',
      roomId: 'rm_bath',
      brand: 'Antonio Lupi',
      meshType: 'bath_detailed',
      posX: 4.4,
      posY: 0.16,
      posZ: -3.0,
      rotY: 0,
      w: 1.80,
      h: 0.62,
      d: 0.85,
      price: 880000,
      qty: 1,
      color: 'var(--bg-surface)',
      materials: 'Композит Cristalplant, матовый сатин',
      dims: '180 × 85 × 62 см'
    },
    {
      id: 'furn_shower_suite',
      name: 'Душевая зона Ceadesign Hydroplate',
      category: 'Ванная',
      subCategory: 'Душевые',
      roomId: 'rm_bath',
      brand: 'Ceadesign',
      meshType: 'shower_cabin_corner',
      posX: 2.5,
      posY: 0.16,
      posZ: -3.2,
      rotY: 0,
      w: 1.20,
      h: 2.40,
      d: 1.20,
      price: 680000,
      qty: 1,
      color: 'var(--col-graphite)',
      materials: 'Закаленное стекло 10 мм, сатинированная нержавеющая сталь',
      dims: '120 × 120 × 240 см',
      interactive: true,
      isOn: false
    },
    {
      id: 'furn_tv_media',
      name: 'Медиа-зона B&O Beovision & Poliform',
      category: 'Гостиная',
      subCategory: 'Тумбы и ТВ',
      roomId: 'rm_great_room',
      brand: 'Bang & Olufsen / Poliform',
      meshType: 'media_credenza',
      posX: 2.8,
      posY: 0.16,
      posZ: 1.0,
      rotY: Math.PI,
      w: 2.60,
      h: 1.35,
      d: 0.48,
      price: 2450000,
      qty: 1,
      color: 'var(--col-graphite)',
      materials: 'Шпон термо-дуба, OLED панель 77", акустический гриль Kvadrat',
      dims: '260 × 48 × 135 см',
      interactive: true,
      isOn: false
    },
    {
      id: 'furn_floor_lamp',
      name: 'Торшер Flos Captain Flint',
      category: 'Освещение',
      subCategory: 'Торшеры',
      roomId: 'rm_great_room',
      brand: 'Flos',
      meshType: 'lamp_flos_f2',
      posX: 4.4,
      posY: 0.16,
      posZ: 4.2,
      rotY: 0,
      w: 0.38,
      h: 1.55,
      d: 0.38,
      price: 360000,
      qty: 1,
      color: 'var(--col-oak)',
      materials: 'Каррарский мрамор, шлифованная матовая латунь',
      dims: '38 × 38 × 155 см',
      interactive: true,
      isOn: true
    },
    {
      id: 'furn_hall_console',
      name: 'Консоль и банкетка Rimadesio Altopiano',
      category: 'Холл',
      subCategory: 'Банкетки',
      roomId: 'rm_hall',
      brand: 'Rimadesio',
      meshType: 'hall_console_bench',
      posX: 0.5,
      posY: 0.16,
      posZ: -3.0,
      rotY: 0,
      w: 1.60,
      h: 0.85,
      d: 0.45,
      price: 520000,
      qty: 1,
      color: 'var(--col-walnut)',
      materials: 'Массив ореха каналетто, кожа primo fiore',
      dims: '160 × 45 × 85 см'
    }
  ];

  // --- ARCHITECTURAL OPENINGS ---
  const defaultOpenings = [
    { id: 'op_win_south_1', type: 'window', mark: 'ОК-1', w: 2800, h: 2600, sill: 100, x: -3500, y: 5600, wall: 'south' },
    { id: 'op_win_south_2', type: 'window', mark: 'ОК-2', w: 3200, h: 2600, sill: 100, x: 0, y: 5600, wall: 'south' },
    { id: 'op_win_south_3', type: 'window', mark: 'ОК-3', w: 2800, h: 2600, sill: 100, x: 3500, y: 5600, wall: 'south' },
    { id: 'op_door_main', type: 'door', mark: 'Д-1', w: 1000, h: 2400, sill: 0, x: 500, y: -4200, wall: 'north' },
    { id: 'op_door_bed', type: 'door', mark: 'Д-2', w: 900, h: 2300, sill: 0, x: -700, y: -1000, wall: 'internal' },
    { id: 'op_door_bath', type: 'door', mark: 'Д-3', w: 850, h: 2300, sill: 0, x: 1700, y: -1000, wall: 'internal' }
  ];

  // --- CATALOG OF 12 DESIGNER FURNITURE ASSETS ---
  const defaultCatalog = [
    {
      id: 'sofa_flexform',
      name: 'Диван Flexform Groundpiece',
      category: 'Гостиная',
      brand: 'Flexform',
      meshType: 'sofa_flexform',
      price: 1450000,
      w: 2.80, h: 0.75, d: 1.10,
      color: 'var(--col-ivory)',
      materials: 'Ткань букле слоновая кость, массив термо-дуба',
      dims: '2800 × 1100 × 750 мм',
      image: 'assets/furniture/sofa_flexform.svg'
    },
    {
      id: 'armchair_minotti',
      name: 'Кресло Minotti Aston',
      category: 'Гостиная',
      brand: 'Minotti',
      meshType: 'lounge_armchair',
      price: 680000,
      w: 0.82, h: 0.78, d: 0.85,
      color: 'var(--col-travertine)',
      materials: 'Текстиль лен, каркас из массива дуба',
      dims: '820 × 850 × 780 мм',
      image: 'assets/furniture/armchair_minotti.svg'
    },
    {
      id: 'credenza_rimadesio',
      name: 'ТВ-консоль Rimadesio Self',
      category: 'Гостиная',
      brand: 'Rimadesio',
      meshType: 'media_credenza',
      price: 1250000,
      w: 2.60, h: 0.50, d: 0.48,
      color: 'var(--col-graphite)',
      materials: 'Матовый керамогранит, анодированный алюминий',
      dims: '2600 × 480 × 500 мм',
      image: 'assets/furniture/credenza_rimadesio.svg'
    },
    {
      id: 'armchair_poltrona',
      name: 'Кресло Poltrona Frau Archibald',
      category: 'Гостиная',
      brand: 'Poltrona Frau',
      meshType: 'lounge_armchair',
      price: 1350000,
      w: 0.83, h: 0.75, d: 0.87,
      color: 'var(--col-leather)',
      materials: 'Натуральная зернистая кожа Pelle Frau',
      dims: '830 × 870 × 750 мм',
      image: 'assets/furniture/armchair_poltrona.svg'
    },
    {
      id: 'bed_minotti',
      name: 'Кровать Minotti Tape',
      category: 'Спальня',
      brand: 'Minotti',
      meshType: 'bed_detailed',
      price: 2100000,
      w: 2.00, h: 1.05, d: 2.20,
      color: 'var(--col-ivory)',
      materials: 'Натуральный дуб, мягкое текстильное изголовье',
      dims: '2000 × 2200 × 1050 мм',
      image: 'assets/furniture/bed_minotti.svg'
    },
    {
      id: 'wardrobe_molteni',
      name: 'Шкаф Molteni&C Gliss Master',
      category: 'Спальня',
      brand: 'Molteni&C',
      meshType: 'wardrobe_detailed',
      price: 1950000,
      w: 2.40, h: 2.40, d: 0.65,
      color: 'var(--col-walnut)',
      materials: 'Темный термо-ясень, тонированное стекло',
      dims: '2400 × 650 × 2400 мм',
      image: 'assets/furniture/wardrobe_molteni.svg'
    },
    {
      id: 'table_poliform',
      name: 'Стол Poliform Kelly',
      category: 'Столовая',
      brand: 'Poliform',
      meshType: 'dining_table_detailed',
      price: 1180000,
      w: 2.20, h: 0.75, d: 1.00,
      color: 'var(--col-oak)',
      materials: 'Массив натурального европейского дуба',
      dims: '2200 × 1000 × 750 мм',
      image: 'assets/furniture/table_poliform.svg'
    },
    {
      id: 'chair_wishbone',
      name: 'Стул Carl Hansen CH24 Wishbone',
      category: 'Столовая',
      brand: 'Carl Hansen & Søn',
      meshType: 'dining_chairs_set',
      price: 340000,
      w: 0.55, h: 0.76, d: 0.51,
      color: 'var(--col-ivory)',
      materials: 'Массив дуба, плетеный бумажный корд',
      dims: '550 × 510 × 760 мм',
      image: 'assets/furniture/chair_wishbone.svg'
    },
    {
      id: 'kitchen_boffi',
      name: 'Кухня Boffi K14 Island',
      category: 'Кухня',
      brand: 'Boffi',
      meshType: 'kitchen_linear_suite',
      price: 4800000,
      w: 3.20, h: 0.90, d: 1.10,
      color: 'var(--col-graphite)',
      materials: 'Полированный травертин, матовый графит',
      dims: '3200 × 1100 × 900 мм',
      image: 'assets/furniture/kitchen_boffi.svg'
    },
    {
      id: 'shower_huppe',
      name: 'Душевая Hüppe Studio Berlin',
      category: 'Ванная',
      brand: 'Hüppe',
      meshType: 'shower_cabin_corner',
      price: 920000,
      w: 1.40, h: 2.10, d: 1.00,
      color: 'var(--col-ivory)',
      materials: 'Осветленное закаленное стекло, графитовый профиль',
      dims: '1400 × 1000 × 2100 мм',
      image: 'assets/furniture/shower_huppe.svg'
    },
    {
      id: 'bath_antoniolupi',
      name: 'Ванна Antonio Lupi Baia',
      category: 'Ванная',
      brand: 'Antonio Lupi',
      meshType: 'bath_detailed',
      price: 1890000,
      w: 1.70, h: 0.60, d: 0.85,
      color: 'var(--bg-surface)',
      materials: 'Композит Cristalplant, матовый белый',
      dims: '1700 × 850 × 600 мм',
      image: 'assets/furniture/bath_antoniolupi.svg'
    },
    {
      id: 'lamp_flos',
      name: 'Торшер Flos IC Lights F2',
      category: 'Освещение',
      brand: 'Flos',
      meshType: 'lamp_flos_f2',
      price: 420000,
      w: 0.38, h: 1.85, d: 0.38,
      color: 'var(--col-oak-dark)',
      materials: 'Матовая латунь, выдувное опаловое стекло',
      dims: '380 × 380 × 1850 мм',
      image: 'assets/furniture/lamp_flos.svg'
    }
  ];

  // --- MATERIALS LIBRARY ---
  const defaultMaterials = {
    floor: [
      { id: 'mat_oak_nat', code: 'MAT-OAK-01', name: 'Дуб натуральный', desc: 'Инженерная доска с матовым УФ-лаком', color: 'var(--col-oak)', price: 34000 },
      { id: 'mat_walnut', code: 'MAT-WAL-02', name: 'Орех американский', desc: 'Глубокий шоколадный оттенок, шелковистая текстура', color: 'var(--col-walnut)', price: 46000 },
      { id: 'mat_travertine', code: 'MAT-TRV-03', name: 'Камень травертин', desc: 'Светло-бежевый природный камень с открытыми кавернами', color: 'var(--col-travertine)', price: 38000 },
      { id: 'mat_marble_cal', code: 'MAT-MRB-04', name: 'Мрамор Calacatta', desc: 'Белоснежный итальянский мрамор с золотисто-серыми прожилками', color: 'var(--col-marble)', price: 62000 },
      { id: 'mat_concrete', code: 'MAT-CNC-05', name: 'Бетон шлифованный', desc: 'Минеральный полированный микроцемент', color: 'var(--col-concrete)', price: 22000 },
      { id: 'mat_porcelain_grey', code: 'MAT-POR-06', name: 'Керамогранит серый', desc: 'Крупноформатные плиты 1200×2800 мм с фактурой камня', color: 'var(--border)', price: 28000 }
    ],
    wall: [
      { id: 'mat_plaster_ivory', code: 'MAT-PLS-07', name: 'Штукатурка слоновая кость', desc: 'Дышащая минеральная известковая штукатурка', color: 'var(--col-plaster)', price: 12000 },
      { id: 'mat_wood_slats', code: 'MAT-SLT-08', name: 'Деревянные рейки дуб', desc: 'Акустические реечные панели из шпонированного МДФ', color: 'var(--col-oak)', price: 28000 },
      { id: 'mat_stone_panels', code: 'MAT-STN-09', name: 'Панели травертин', desc: 'Облицовочные стеновые плиты 600×1200 мм', color: 'var(--col-travertine)', price: 42000 },
      { id: 'mat_graphite_panel', code: 'MAT-GRP-10', name: 'Графитовые панели', desc: 'Матовые крупноформатные фасадные панели', color: 'var(--col-graphite)', price: 31000 }
    ]
  };

  // --- HARMONIZED ESTIMATE (Total = 48 500 000 ₸) ---
  const defaultEstimate = {
    summary: {
      constructionMaterials: 28500000,
      interiorFinishing: 8200000,
      furnitureAppliances: 6400000,
      engineeringInstall: 3600000,
      lightingDecor: 1800000,
      totalFurnitureAndEquipment: 11800000,
      grandTotal: 48500000
    },
    breakdown: [
      { category: 'Строительно-монтажные работы и несущий каркас', sum: 28500000, percent: 59 },
      { category: 'Чистовая отделка материалами премиум-класса', sum: 8200000, percent: 17 },
      { category: 'Дизайнерская мебель и сантехника (Minotti, Flexform)', sum: 6400000, percent: 13 },
      { category: 'Инженерные системы, теплый пол и климат-контроль', sum: 3600000, percent: 7 },
      { category: 'Архитектурное освещение и электромонтаж', sum: 1800000, percent: 4 }
    ]
  };

  // --- STATE CONTAINER ---
  let state = {
    projectMeta: {
      name: 'NEXORA CONTEMPORARY VILLA',
      type: 'Одноэтажная вилла 108 м²',
      totalArea: 108.0,
      livingArea: 81.9,
      floorsCount: 1,
      ceilingHeight: 3.0,
      bedroomsCount: 1,
      bathroomsCount: 1,
      currency: '₸',
      version: '6.0'
    },
    rooms: JSON.parse(JSON.stringify(defaultRooms)),
    furnitureItems: JSON.parse(JSON.stringify(defaultFurniture)),
    catalog: JSON.parse(JSON.stringify(defaultCatalog)),
    materials: JSON.parse(JSON.stringify(defaultMaterials)),
    estimate: JSON.parse(JSON.stringify(defaultEstimate))
  };

  const listeners = [];

  function notify() {
    listeners.forEach(fn => {
      try { fn(state); } catch(e) { console.error('NexoraStore subscriber error:', e); }
    });
  }

  const NexoraStore = {
    getState() {
      return state;
    },

    subscribe(fn) {
      listeners.push(fn);
      return () => {
        const idx = listeners.indexOf(fn);
        if (idx !== -1) listeners.splice(idx, 1);
      };
    },

    init() {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.projectMeta && parsed.projectMeta.totalArea === 108.0) {
            state = parsed;
          } else {
            this.resetToDefaults();
          }
        }
      } catch (e) {
        console.warn('Storage read fallback:', e);
      }
      this.recalculateEstimate();
      notify();
    },

    saveState() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
        console.warn('Storage write failed:', e);
      }
    },

    resetToDefaults() {
      state = {
        projectMeta: {
          name: 'NEXORA CONTEMPORARY VILLA',
          type: 'Одноэтажная вилла 108 м²',
          totalArea: 108.0,
          livingArea: 81.9,
          floorsCount: 1,
          ceilingHeight: 3.0,
          bedroomsCount: 1,
          bathroomsCount: 1,
          currency: '₸',
          version: '6.0'
        },
        rooms: JSON.parse(JSON.stringify(defaultRooms)),
        furnitureItems: JSON.parse(JSON.stringify(defaultFurniture)),
        catalog: JSON.parse(JSON.stringify(defaultCatalog)),
        materials: JSON.parse(JSON.stringify(defaultMaterials)),
        estimate: JSON.parse(JSON.stringify(defaultEstimate))
      };
      this.recalculateEstimate();
      this.saveState();
      notify();
    },

    getRooms() {
      return state.rooms;
    },

    getRoomById(id) {
      return state.rooms.find(r => r.id === id);
    },

    getFurniture() {
      return state.furnitureItems;
    },

    getFurnitureById(id) {
      return state.furnitureItems.find(f => f.id === id);
    },

    updateFurniturePosition(id, posX, posZ) {
      const it = this.getFurnitureById(id);
      if (it) {
        it.posX = Math.round(posX * 100) / 100;
        it.posZ = Math.round(posZ * 100) / 100;
        this.saveState();
        notify();
      }
    },

    updateFurnitureRotation(id, angleRadians) {
      const it = this.getFurnitureById(id);
      if (it) {
        it.rotY = angleRadians;
        this.saveState();
        notify();
      }
    },

    duplicateFurniture(id) {
      const it = this.getFurnitureById(id);
      if (!it) return null;
      const copy = JSON.parse(JSON.stringify(it));
      copy.id = `furn_${Date.now()}`;
      copy.name = `${it.name} (Копия)`;
      copy.posX += 0.5;
      copy.posZ += 0.5;
      state.furnitureItems.push(copy);
      this.recalculateEstimate();
      this.saveState();
      notify();
      return copy;
    },

    deleteFurniture(id) {
      const idx = state.furnitureItems.findIndex(f => f.id === id);
      if (idx !== -1) {
        state.furnitureItems.splice(idx, 1);
        this.recalculateEstimate();
        this.saveState();
        notify();
        return true;
      }
      return false;
    },

    addFurnitureFromCatalog(catId, roomId = 'rm_great_room', customPos = null) {
      const catItem = state.catalog.find(c => c.id === catId);
      if (!catItem) return null;

      const room = this.getRoomById(roomId) || state.rooms[0];
      const posX = customPos && typeof customPos.x === 'number'
        ? customPos.x
        : (room.bounds.minX + room.bounds.maxX) / 2;
      const posZ = customPos && typeof customPos.z === 'number'
        ? customPos.z
        : (room.bounds.minZ + room.bounds.maxZ) / 2;

      const newItem = {
        id: `furn_${catItem.meshType}_${Date.now()}`,
        name: catItem.name,
        category: catItem.category,
        roomId: room.id,
        brand: catItem.brand,
        meshType: catItem.meshType,
        posX: Math.round(posX * 100) / 100,
        posY: 0.16,
        posZ: Math.round(posZ * 100) / 100,
        rotY: 0,
        w: catItem.w,
        h: catItem.h,
        d: catItem.d,
        price: catItem.price,
        qty: 1,
        color: catItem.color,
        materials: catItem.materials,
        dims: catItem.dims
      };

      state.furnitureItems.push(newItem);
      this.recalculateEstimate();
      this.saveState();
      notify();
      return newItem;
    },

    recalculateEstimate() {
      const furnSum = state.furnitureItems.reduce((acc, f) => acc + (f.price * (f.qty || 1)), 0);
      state.estimate.summary.furnitureAppliances = furnSum;
      const constr = state.estimate.summary.constructionMaterials;
      const finish = state.estimate.summary.interiorFinishing;
      const eng = state.estimate.summary.engineeringInstall;
      const light = state.estimate.summary.lightingDecor;
      state.estimate.summary.totalFurnitureAndEquipment = furnSum + light + eng;
      state.estimate.summary.grandTotal = constr + finish + furnSum + eng + light;

      const total = state.estimate.summary.grandTotal;
      state.estimate.breakdown[0].sum = constr;
      state.estimate.breakdown[0].percent = Math.round((constr / total) * 100);

      state.estimate.breakdown[1].sum = finish;
      state.estimate.breakdown[1].percent = Math.round((finish / total) * 100);

      state.estimate.breakdown[2].sum = furnSum;
      state.estimate.breakdown[2].percent = Math.round((furnSum / total) * 100);

      state.estimate.breakdown[3].sum = eng;
      state.estimate.breakdown[3].percent = Math.round((eng / total) * 100);

      state.estimate.breakdown[4].sum = light;
      state.estimate.breakdown[4].percent = Math.round((light / total) * 100);
    },

    getGrandEstimateTotal() {
      return state.estimate.summary;
    },

    exportEstimateCSV() {
      const rows = [
        ['№', 'Наименование позиции', 'Категория', 'Помещение / Раздел', 'Кол-во', 'Цена (₸)', 'Сумма (₸)']
      ];

      state.estimate.breakdown.forEach((b, i) => {
        rows.push([i + 1, `"${b.category}"`, 'Раздел сметы', 'Вся вилла', '1 компл', b.sum, b.sum]);
      });

      rows.push([]);
      rows.push(['ДЕТАЛИЗАЦИЯ МЕБЕЛИ И ОБОРУДОВАНИЯ']);
      state.furnitureItems.forEach((f, i) => {
        const room = this.getRoomById(f.roomId);
        rows.push([
          i + 1,
          `"${f.name}"`,
          f.category,
          room ? `"${room.name}"` : 'Интерьер',
          f.qty || 1,
          f.price,
          f.price * (f.qty || 1)
        ]);
      });

      rows.push([]);
      rows.push(['', 'СТРОИТЕЛЬНО-МОНТАЖНЫЕ РАБОТЫ', '', '', '', '', state.estimate.summary.constructionMaterials]);
      rows.push(['', 'ЧИСТОВАЯ ОТДЕЛКА', '', '', '', '', state.estimate.summary.interiorFinishing]);
      rows.push(['', 'МЕБЕЛЬ И САНТЕХНИКА', '', '', '', '', state.estimate.summary.furnitureAppliances]);
      rows.push(['', 'ИНЖЕНЕРНЫЕ СИСТЕМЫ', '', '', '', '', state.estimate.summary.engineeringInstall]);
      rows.push(['', 'ОСВЕЩЕНИЕ', '', '', '', '', state.estimate.summary.lightingDecor]);
      rows.push(['', 'ИТОГОВАЯ СМЕТА ПРОЕКТА', '', '', '', '', state.estimate.summary.grandTotal]);

      const csvContent = '\uFEFF' + rows.map(r => r.join(';')).join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `NEXORA_ESTIMATE_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    },

    exportProjectJSON() {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state, null, 2));
      const dlAnchor = document.createElement('a');
      dlAnchor.setAttribute('href', dataStr);
      dlAnchor.setAttribute('download', `nexora_project_${Date.now()}.json`);
      document.body.appendChild(dlAnchor);
      dlAnchor.click();
      dlAnchor.remove();
    },

    importProjectJSON(jsonString) {
      try {
        const parsed = JSON.parse(jsonString);
        if (parsed && Array.isArray(parsed.rooms) && Array.isArray(parsed.furnitureItems)) {
          state = parsed;
          this.recalculateEstimate();
          this.saveState();
          notify();
          return true;
        }
      } catch (err) {
        console.error('Invalid JSON project file:', err);
      }
      return false;
    }
  };

  global.NexoraStore = NexoraStore;
})(window);
