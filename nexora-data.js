/**
 * NEXORA HOME — Architectural Data & CAD State Management Engine
 * Version 6.0 Quiet Luxury Master
 * Strictly harmonized: 108.0 m² single-storey contemporary residence
 * Total Project Budget: 48 500 000 ₸
 */

(function(global) {
  'use strict';

  const STORAGE_KEY = 'NEXORA_HOME_PROJECT_V10_CLEARANCE_MASTER';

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
      purpose: 'Основная спальня с двуспальной кроватью, гардеробом и панорамными окнами',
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
    "id": "furn_tv_media",
    "name": "Медиа-зона с ТВ-панелью и настенной консолью, премиум",
    "category": "Гостиная",
    "subCategory": "Тумбы и ТВ",
    "roomId": "rm_great_room",
    "brand": "Аудиовидео и мебель",
    "meshType": "media_credenza",
    "posX": 2.8,
    "posY": 0.16,
    "posZ": 1.2,
    "rotY": 0,
    "facing": "furn_sofa_flexform",
    "frontOffsetDeg": 0,
    "w": 2.6,
    "h": 1.35,
    "d": 0.48,
    "price": 2450000,
    "qty": 1,
    "color": "var(--col-graphite)",
    "materials": "Шпон термо-дуба, OLED панель 77\", дизайнерский акустический гриль",
    "dims": "2600 × 480 × 1350 мм",
    "interactive": true,
    "isOn": false
  },
  {
    "id": "furn_living_carpet",
    "name": "Шерстяной ковер фактурный для гостиной, премиум",
    "category": "Гостиная",
    "subCategory": "Текстиль",
    "roomId": "rm_great_room",
    "brand": "Премиум-текстиль",
    "meshType": "carpet_flat",
    "posX": 2.8,
    "posY": 0.11,
    "posZ": 3.45,
    "rotY": 0,
    "w": 3.8,
    "h": 0.02,
    "d": 2.8,
    "price": 580000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Натуральная новозеландская шерсть, фактурное плетение",
    "dims": "3800 × 2800 × 20 мм",
    "image": "assets/thumbs/bedroom_carpet.jpg"
  },
  {
    "id": "furn_sofa_flexform",
    "name": "Модульный диван, премиум-класс",
    "category": "Гостиная",
    "subCategory": "Диваны",
    "roomId": "rm_great_room",
    "brand": "Премиум-дизайн",
    "meshType": "sofa_flexform",
    "posX": 2.8,
    "posY": 0.16,
    "posZ": 4.2,
    "rotY": 3.141592653589793,
    "facing": "furn_tv_media",
    "frontOffsetDeg": 0,
    "w": 2.8,
    "h": 0.75,
    "d": 1.1,
    "price": 1450000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Ткань букле слоновая кость, массив термо-дуба",
    "dims": "2800 × 1100 × 750 мм"
  },
  {
    "id": "furn_coffee_table",
    "name": "Журнальный столик мрамор/металл, премиум",
    "category": "Гостиная",
    "subCategory": "Столики",
    "roomId": "rm_great_room",
    "brand": "Премиум-дизайн",
    "meshType": "coffee_table_round",
    "posX": 2.8,
    "posY": 0.16,
    "posZ": 2.7,
    "rotY": 0,
    "w": 1.1,
    "h": 0.38,
    "d": 1.1,
    "price": 520000,
    "qty": 1,
    "color": "var(--col-marble)",
    "materials": "Мрамор Calacatta Gold, матовая латунь",
    "dims": "1100 × 1100 × 380 мм"
  },
  {
    "id": "furn_armchair_minotti",
    "name": "Лаунж-кресло с подлокотниками, премиум",
    "category": "Гостиная",
    "subCategory": "Кресла",
    "roomId": "rm_great_room",
    "brand": "Премиум-дизайн",
    "meshType": "lounge_armchair",
    "posX": 1.3,
    "posY": 0.16,
    "posZ": 2.7,
    "rotY": 1.5707963267948966,
    "facing": "furn_coffee_table",
    "frontOffsetDeg": 0,
    "w": 0.95,
    "h": 0.78,
    "d": 0.9,
    "price": 940000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Ткань букле, массив дуба, латунь",
    "dims": "950 × 900 × 780 мм"
  },
  {
    "id": "furn_armchair_poltrona",
    "name": "Кожаное лаунж-кресло, премиум",
    "category": "Гостиная",
    "subCategory": "Кресла",
    "roomId": "rm_great_room",
    "brand": "Премиум-дизайн",
    "meshType": "lounge_armchair_leather",
    "posX": 4.3,
    "posY": 0.16,
    "posZ": 2.7,
    "rotY": -1.5707963267948966,
    "facing": "furn_coffee_table",
    "frontOffsetDeg": 0,
    "w": 0.88,
    "h": 0.78,
    "d": 0.86,
    "price": 1150000,
    "qty": 1,
    "color": "var(--col-leather)",
    "materials": "Натуральная зернистая кожа Pelle Frau, сталь",
    "dims": "880 × 860 × 780 мм"
  },
  {
    "id": "furn_floor_lamp",
    "name": "Дизайнерский торшер с конусным плафоном, премиум",
    "category": "Освещение",
    "subCategory": "Торшеры",
    "roomId": "rm_great_room",
    "brand": "Дизайнерский свет",
    "meshType": "lamp_flos_f2",
    "posX": 4.4,
    "posY": 0.16,
    "posZ": 4.2,
    "rotY": 0,
    "w": 0.38,
    "h": 1.55,
    "d": 0.38,
    "price": 360000,
    "qty": 1,
    "color": "var(--col-oak)",
    "materials": "Каррарский мрамор, шлифованная матовая латунь",
    "dims": "380 × 380 × 1550 мм",
    "interactive": true,
    "isOn": true
  },
  {
    "id": "furn_dining_table",
    "name": "Обеденный стол массив ореха, премиум",
    "category": "Столовая",
    "subCategory": "Столы",
    "roomId": "rm_great_room",
    "brand": "Премиум-дизайн",
    "meshType": "dining_table_detailed",
    "posX": -2.8,
    "posY": 0.16,
    "posZ": 3.6,
    "rotY": 0,
    "w": 2.2,
    "h": 0.76,
    "d": 1.05,
    "price": 980000,
    "qty": 1,
    "color": "var(--col-oak)",
    "materials": "Массив натурального дуба, фацетированная кромка",
    "dims": "2200 × 1050 × 760 мм"
  },
  {
    "id": "furn_chairs_group",
    "name": "Обеденные стулья с плетёным сиденьем (4 шт), премиум",
    "category": "Столовая",
    "subCategory": "Стулья",
    "roomId": "rm_great_room",
    "brand": "Премиум-дизайн",
    "meshType": "dining_chairs_set",
    "posX": -2.8,
    "posY": 0.16,
    "posZ": 3.6,
    "rotY": 0,
    "facing": "furn_dining_table",
    "frontOffsetDeg": 0,
    "w": 2.4,
    "h": 0.78,
    "d": 1.5,
    "price": 420000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Массив ясеня, натуральный бумажный корд",
    "dims": "Комплект из 4 стульев"
  },
  {
    "id": "furn_kitchen_island",
    "name": "Островная кухня с каменной столешницей, премиум",
    "category": "Кухня",
    "subCategory": "Гарнитуры",
    "roomId": "rm_great_room",
    "brand": "Премиум-дизайн",
    "meshType": "kitchen_linear_suite",
    "posX": -2.75,
    "posY": 0.16,
    "posZ": 1.4,
    "rotY": 0,
    "w": 1.75,
    "h": 0.92,
    "d": 1.0,
    "price": 1850000,
    "qty": 1,
    "color": "var(--col-graphite)",
    "materials": "Шлифованный травертин, матовый графитовый лак, дуб",
    "dims": "1750 × 1000 × 920 мм",
    "interactive": true,
    "isOn": true
  },
  {
    "id": "furn_kitchen_fridge",
    "name": "Холодильник встраиваемый двухкамерный, премиум",
    "category": "Кухня",
    "subCategory": "Техника",
    "roomId": "rm_great_room",
    "brand": "Встраиваемая техника",
    "meshType": "kitchen_fridge_tall",
    "posX": -4.95,
    "posY": 0.16,
    "posZ": 1.0,
    "rotY": 1.5707963267948966,
    "w": 1.2,
    "h": 2.4,
    "d": 0.65,
    "price": 1450000,
    "qty": 1,
    "color": "var(--col-graphite)",
    "materials": "Анодированный алюминий, шпон дуба, скрытая фурнитура",
    "dims": "1200 × 650 × 2400 мм",
    "interactive": true,
    "isOpen": false
  },
  {
    "id": "furn_kitchen_cooktop_hood",
    "name": "Индукционная варочная панель с вытяжкой, премиум",
    "category": "Кухня",
    "subCategory": "Техника",
    "roomId": "rm_great_room",
    "brand": "Встраиваемая техника",
    "meshType": "kitchen_cooktop",
    "posX": -2.35,
    "posY": 1.08,
    "posZ": 1.4,
    "rotY": 0,
    "w": 0.85,
    "h": 0.08,
    "d": 0.52,
    "price": 890000,
    "qty": 1,
    "color": "var(--col-graphite)",
    "materials": "Стеклокерамика Schott Ceran, нержавеющая сталь",
    "dims": "850 × 520 × 80 мм",
    "interactive": true,
    "isOn": false
  },
  {
    "id": "furn_kitchen_sink",
    "name": "Гранитная мойка со смесительным гарнитуром, премиум",
    "category": "Кухня",
    "subCategory": "Сантехника",
    "roomId": "rm_great_room",
    "brand": "Премиум-сантехника",
    "meshType": "kitchen_sink_faucet",
    "posX": -3.15,
    "posY": 1.08,
    "posZ": 1.4,
    "rotY": 0,
    "w": 0.7,
    "h": 0.35,
    "d": 0.45,
    "price": 380000,
    "qty": 1,
    "color": "var(--col-steel)",
    "materials": "Композитный гранит Silgranit, хром",
    "dims": "700 × 450 × 350 мм"
  },
  {
    "id": "furn_living_plants",
    "name": "Олива европейская в архитектурном кашпо",
    "category": "Гостиная",
    "subCategory": "Декор",
    "roomId": "rm_great_room",
    "brand": "Интерьерное озеленение",
    "meshType": "indoor_tree_planter",
    "posX": 5,
    "posY": 0.16,
    "posZ": 5,
    "rotY": 0,
    "w": 0.65,
    "h": 1.85,
    "d": 0.65,
    "price": 180000,
    "qty": 1,
    "color": "var(--col-concrete)",
    "materials": "Керамическое кашпо, натуральный ствол, стабилизированная листва",
    "dims": "650 × 650 × 1850 мм"
  },
  {
    "id": "furn_hall_wardrobe",
    "name": "Встроенный гардеробный шкаф, премиум",
    "category": "Холл",
    "subCategory": "Шкафы",
    "roomId": "rm_hall",
    "brand": "Премиум-дизайн",
    "meshType": "hall_wardrobe_tall",
    "posX": -0.42,
    "posY": 0.16,
    "posZ": -2.2,
    "rotY": 1.5707963267948966,
    "w": 1.4,
    "h": 2.4,
    "d": 0.50,
    "price": 920000,
    "qty": 1,
    "color": "var(--col-oak)",
    "materials": "Массив светлого дуба, скрытые ручки",
    "dims": "1400 × 500 × 2400 мм",
    "interactive": true,
    "isOpen": false
  },
  {
    "id": "furn_hall_console",
    "name": "Банкетка для холла, премиум",
    "category": "Холл",
    "subCategory": "Банкетки",
    "roomId": "rm_hall",
    "brand": "Премиум-дизайн",
    "meshType": "hall_console_bench",
    "posX": -0.45,
    "posY": 0.16,
    "posZ": -0.9,
    "rotY": 1.5707963267948966,
    "w": 0.9,
    "h": 0.45,
    "d": 0.38,
    "price": 520000,
    "qty": 1,
    "color": "var(--col-walnut)",
    "materials": "Массив ореха каналетто, кожа primo fiore",
    "dims": "900 × 380 × 450 мм"
  },
  {
    "id": "furn_hall_mirror",
    "name": "Настенное ростовое зеркало в раме, премиум",
    "category": "Холл",
    "subCategory": "Зеркала",
    "roomId": "rm_hall",
    "brand": "Премиум-дизайн",
    "meshType": "mirror_full_height",
    "posX": 1.45,
    "posY": 0.3,
    "posZ": -2,
    "rotY": -1.5707963267948966,
    "w": 0.8,
    "h": 2.2,
    "d": 0.05,
    "price": 360000,
    "qty": 1,
    "color": "var(--col-graphite)",
    "materials": "Осветленное зеркало, графитовый алюминиевый багет",
    "dims": "800 × 50 × 2200 мм"
  },
  {
    "id": "furn_bed_minotti",
    "name": "Двуспальная кровать с мягким изголовьем, премиум",
    "category": "Спальня",
    "subCategory": "Кровати",
    "roomId": "rm_master_bed",
    "brand": "Премиум-дизайн",
    "meshType": "bed_detailed",
    "posX": -3.6,
    "posY": 0.16,
    "posZ": -2.1,
    "rotY": 1.5707963267948966,
    "frontOffsetDeg": 0,
    "w": 2.1,
    "h": 1.1,
    "d": 2.3,
    "price": 1650000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Текстильная обивка слоновая кость, массив термо-дуба",
    "dims": "2100 × 2300 × 1100 мм"
  },
  {
    "id": "furn_bedroom_carpet",
    "name": "Шерстяной ковер фактурный, премиум",
    "category": "Спальня",
    "subCategory": "Текстиль",
    "roomId": "rm_master_bed",
    "brand": "Премиум-текстиль",
    "meshType": "carpet_flat",
    "posX": -3.6,
    "posY": 0.11,
    "posZ": -2.1,
    "rotY": 1.5707963267948966,
    "w": 2.8,
    "h": 0.02,
    "d": 3,
    "price": 490000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Натуральная шерсть ручного плетения",
    "dims": "2800 × 3000 × 20 мм"
  },
  {
    "id": "furn_nightstand_left",
    "name": "Прикроватная тумба с выдвижным ящиком (левая), премиум",
    "category": "Спальня",
    "subCategory": "Тумбы",
    "roomId": "rm_master_bed",
    "brand": "Премиум-дизайн",
    "meshType": "bed_nightstand",
    "posX": -4.6,
    "posY": 0.16,
    "posZ": -3.2,
    "rotY": 1.5707963267948966,
    "w": 0.6,
    "h": 0.45,
    "d": 0.45,
    "price": 260000,
    "qty": 1,
    "color": "var(--col-walnut)",
    "materials": "Массив ореха, кожаная отделка ящика",
    "dims": "600 × 450 × 450 мм"
  },
  {
    "id": "furn_nightstand_right",
    "name": "Прикроватная тумба с выдвижным ящиком (правая), премиум",
    "category": "Спальня",
    "subCategory": "Тумбы",
    "roomId": "rm_master_bed",
    "brand": "Премиум-дизайн",
    "meshType": "bed_nightstand",
    "posX": -4.6,
    "posY": 0.16,
    "posZ": -1,
    "rotY": 1.5707963267948966,
    "w": 0.6,
    "h": 0.45,
    "d": 0.45,
    "price": 260000,
    "qty": 1,
    "color": "var(--col-walnut)",
    "materials": "Массив ореха, кожаная отделка ящика",
    "dims": "600 × 450 × 450 мм"
  },
  {
    "id": "furn_wardrobe_molteni",
    "name": "Гардеробная система со стеклянными фасадами, премиум",
    "category": "Спальня",
    "subCategory": "Шкафы",
    "roomId": "rm_master_bed",
    "brand": "Премиум-гардеробные",
    "meshType": "wardrobe_detailed",
    "posX": -4.8,
    "posY": 0.16,
    "posZ": -3.8,
    "rotY": 0,
    "w": 2.2,
    "h": 2.6,
    "d": 0.6,
    "price": 1250000,
    "qty": 1,
    "color": "var(--col-walnut)",
    "materials": "Шпон термо-ясеня, алюминиевый анодированный профиль",
    "dims": "2200 × 600 × 2600 мм",
    "interactive": true,
    "isOpen": false
  },
  {
    "id": "furn_bedroom_dresser",
    "name": "Комод шпонированный с металлическими профилями, премиум",
    "category": "Спальня",
    "subCategory": "Комоды",
    "roomId": "rm_master_bed",
    "brand": "Премиум-дизайн",
    "meshType": "bedroom_dresser",
    "posX": -1,
    "posY": 0.16,
    "posZ": -3,
    "rotY": -1.5707963267948966,
    "w": 1.6,
    "h": 0.85,
    "d": 0.5,
    "price": 780000,
    "qty": 1,
    "color": "var(--col-walnut)",
    "materials": "Шпон термо-ясеня, алюминиевые ручки",
    "dims": "1600 × 500 × 850 мм"
  },
  {
    "id": "furn_bedroom_lamp",
    "name": "Настольная лампа-полусфера для чтения, премиум",
    "category": "Освещение",
    "subCategory": "Торшеры",
    "roomId": "rm_master_bed",
    "brand": "Дизайнерский свет",
    "meshType": "lamp_reading",
    "posX": -2.4,
    "posY": 0.16,
    "posZ": -1,
    "rotY": 0,
    "w": 0.35,
    "h": 1.45,
    "d": 0.35,
    "price": 220000,
    "qty": 1,
    "color": "var(--col-brass)",
    "materials": "Сатинированная латунь, регулируемый диммер",
    "dims": "350 × 350 × 1450 мм",
    "interactive": true,
    "isOn": true
  },
  {
    "id": "furn_bath_vanity",
    "name": "Подвесная тумба с интегрированной раковиной, премиум",
    "category": "Ванная",
    "subCategory": "Раковины",
    "roomId": "rm_bath",
    "brand": "Премиум-сантехника",
    "meshType": "bath_vanity_unit",
    "posX": 2.1,
    "posY": 0.16,
    "posZ": -2.4,
    "rotY": 1.5707963267948966,
    "w": 1.4,
    "h": 0.85,
    "d": 0.5,
    "price": 820000,
    "qty": 1,
    "color": "var(--col-concrete)",
    "materials": "Микроцемент, чаша Cristalplant, смеситель сталь",
    "dims": "1400 × 500 × 850 мм"
  },
  {
    "id": "furn_bath_mirror",
    "name": "Зеркало круглое с контурной LED-подсветкой, премиум",
    "category": "Ванная",
    "subCategory": "Зеркала",
    "roomId": "rm_bath",
    "brand": "Премиум-сантехника",
    "meshType": "bath_mirror_backlit",
    "posX": 1.82,
    "posY": 1.08,
    "posZ": -2.4,
    "rotY": 1.5707963267948966,
    "w": 1.2,
    "h": 0.95,
    "d": 0.035,
    "attach": "wall",
    "elevation": 1080,
    "offsetFromWall": 5,
    "price": 290000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Осветленное стекло, контурная теплая LED-лента 3000K",
    "dims": "1200 × 50 × 950 мм",
    "interactive": true,
    "isOn": true
  },
  {
    "id": "furn_bath_suite",
    "name": "Отдельностоящая ванна из композитного камня, премиум",
    "category": "Ванная",
    "subCategory": "Ванны",
    "roomId": "rm_bath",
    "brand": "Премиум-сантехника",
    "meshType": "bath_detailed",
    "posX": 4.5,
    "posY": 0.16,
    "posZ": -1.8,
    "rotY": 0,
    "w": 1.8,
    "h": 0.62,
    "d": 0.85,
    "price": 880000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Композит Cristalplant, матовый сатин",
    "dims": "1800 × 850 × 620 мм"
  },
  {
    "id": "furn_bath_faucet",
    "name": "Напольный смеситель для ванны сатинированная сталь, премиум",
    "category": "Ванная",
    "subCategory": "Смесители",
    "roomId": "rm_bath",
    "brand": "Премиум-сантехника",
    "meshType": "bath_faucet_standalone",
    "posX": 5.15,
    "posY": 0.16,
    "posZ": -1.8,
    "rotY": -1.5707963267948966,
    "w": 0.22,
    "h": 0.95,
    "d": 0.3,
    "price": 340000,
    "qty": 1,
    "color": "var(--col-steel)",
    "materials": "Сатинированная нержавеющая сталь AISI 316L",
    "dims": "220 × 300 × 950 мм"
  },
  {
    "id": "furn_shower_suite",
    "name": "Встраиваемая душевая система с термостатом, премиум",
    "category": "Ванная",
    "subCategory": "Душевые",
    "roomId": "rm_bath",
    "brand": "Премиум-сантехника",
    "meshType": "shower_cabin_corner",
    "posX": 4.8,
    "posY": 0.16,
    "posZ": -3.5,
    "rotY": 0,
    "w": 1.2,
    "h": 2.4,
    "d": 1.2,
    "price": 680000,
    "qty": 1,
    "color": "var(--col-graphite)",
    "materials": "Закаленное стекло 10 мм, сатинированная нержавеющая сталь",
    "dims": "1200 × 1200 × 2400 мм",
    "interactive": true,
    "isOn": false
  },
  {
    "id": "furn_bath_toilet",
    "name": "Подвесной унитаз безободковый с инсталляцией, премиум",
    "category": "Ванная",
    "subCategory": "Сантехника",
    "roomId": "rm_bath",
    "brand": "Премиум-сантехника",
    "meshType": "bath_toilet_wall",
    "posX": 3.4,
    "posY": 0.16,
    "posZ": -3.8,
    "rotY": 0,
    "w": 0.38,
    "h": 0.42,
    "d": 0.54,
    "price": 420000,
    "qty": 1,
    "color": "var(--col-ivory)",
    "materials": "Керамика Cataglaze, скрытая инсталляция Tece",
    "dims": "380 × 540 × 420 мм"
  },
  {
    "id": "furn_bath_towel_rail",
    "name": "Дизайнерский полотенцесушитель трубчатый, премиум",
    "category": "Ванная",
    "subCategory": "Отопление",
    "roomId": "rm_bath",
    "brand": "Дизайнерское отопление",
    "meshType": "bath_towel_rail",
    "posX": 5.3,
    "posY": 0.8,
    "posZ": -2.8,
    "rotY": -1.5707963267948966,
    "w": 0.5,
    "h": 1.4,
    "d": 0.12,
    "price": 280000,
    "qty": 1,
    "color": "var(--col-graphite)",
    "materials": "Трубчатая сталь, порошковый матовый графит",
    "dims": "500 × 120 × 1400 мм"
  }
];

  // --- ARCHITECTURAL OPENINGS ---
  const defaultOpenings = [
  {
    "id": "op_door_main",
    "mark": "Д-1",
    "type": "door",
    "name": "Входная дверь",
    "wall": "north_hall",
    "x": 500,
    "y": 0,
    "z": -4200,
    "w": 1000,
    "h": 2100,
    "openDirection": "right_in",
    "state": "closed",
    "isOpen": false,
    "swingAngle": 0
  },
  {
    "id": "op_door_bed",
    "mark": "Д-2",
    "type": "door",
    "name": "Дверь в мастер-спальню",
    "wall": "internal_partition",
    "x": -1300,
    "y": 0,
    "z": 0,
    "w": 900,
    "h": 2100,
    "openDirection": "left_in",
    "state": "closed",
    "isOpen": false,
    "swingAngle": 0
  },
  {
    "id": "op_door_bath",
    "mark": "Д-3",
    "type": "door",
    "name": "Дверь в санузел",
    "wall": "internal_partition",
    "x": 2300,
    "y": 0,
    "z": 0,
    "w": 800,
    "h": 2100,
    "openDirection": "right_in",
    "state": "closed",
    "isOpen": false,
    "swingAngle": 0
  },
  {
    "id": "op_arch_hall",
    "mark": "ПР-1",
    "type": "arch",
    "name": "Портал холл ↔ гостиная",
    "wall": "internal_partition",
    "x": 500,
    "y": 0,
    "z": 0,
    "w": 1200,
    "h": 2100,
    "openDirection": "none",
    "state": "open",
    "isOpen": true
  },
  {
    "id": "op_win_south_1",
    "mark": "ОК-1",
    "type": "window",
    "name": "Панорамное окно кухни",
    "wall": "south",
    "x": -3550,
    "y": 700,
    "z": 5600,
    "w": 2900,
    "h": 1800,
    "sill": 700
  },
  {
    "id": "op_win_south_2",
    "mark": "ОК-2",
    "type": "window",
    "name": "Центральный портал террасы",
    "wall": "south",
    "x": 0,
    "y": 700,
    "z": 5600,
    "w": 3000,
    "h": 1800,
    "sill": 700
  },
  {
    "id": "op_win_south_3",
    "mark": "ОК-3",
    "type": "window",
    "name": "Панорамное окно гостиной",
    "wall": "south",
    "x": 3550,
    "y": 700,
    "z": 5600,
    "w": 2900,
    "h": 1800,
    "sill": 700
  },
  {
    "id": "op_win_bed",
    "mark": "ОК-4",
    "type": "window",
    "name": "Окно спальни",
    "wall": "north_bed",
    "x": -3100,
    "y": 900,
    "z": -4200,
    "w": 1600,
    "h": 1400,
    "sill": 900
  },
  {
    "id": "op_win_bath",
    "mark": "ОК-5",
    "type": "window",
    "name": "Окно санузла",
    "wall": "north_bath",
    "x": 3600,
    "y": 1400,
    "z": -4200,
    "w": 1200,
    "h": 1000,
    "sill": 1400
  }
];

  // --- CATALOG OF 12 DESIGNER FURNITURE ASSETS ---
  const defaultCatalog = [
  {
    "id": "sofa_flexform",
    "name": "Модульный диван, премиум-класс",
    "category": "Гостиная",
    "brand": "Премиум-дизайн",
    "meshType": "sofa_flexform",
    "price": 1450000,
    "w": 2.8,
    "h": 0.75,
    "d": 1.1,
    "color": "var(--col-ivory)",
    "materials": "Ткань букле слоновая кость, массив термо-дуба",
    "dims": "2800 × 1100 × 750 мм",
    "image": "assets/thumbs/sofa_flexform.jpg"
  },
  {
    "id": "armchair_minotti",
    "name": "Лаунж-кресло с подлокотниками, премиум",
    "category": "Гостиная",
    "brand": "Премиум-дизайн",
    "meshType": "lounge_armchair",
    "price": 940000,
    "w": 0.95,
    "h": 0.78,
    "d": 0.9,
    "color": "var(--col-ivory)",
    "materials": "Ткань букле, массив дуба, латунь",
    "dims": "950 × 900 × 780 мм",
    "image": "assets/thumbs/armchair_minotti.jpg"
  },
  {
    "id": "armchair_poltrona",
    "name": "Кожаное лаунж-кресло, премиум",
    "category": "Гостиная",
    "brand": "Премиум-дизайн",
    "meshType": "lounge_armchair_leather",
    "price": 1150000,
    "w": 0.88,
    "h": 0.78,
    "d": 0.86,
    "color": "var(--col-leather)",
    "materials": "Натуральная зернистая кожа Pelle Frau, сталь",
    "dims": "880 × 860 × 780 мм",
    "image": "assets/thumbs/armchair_poltrona.jpg"
  },
  {
    "id": "coffee_table",
    "name": "Журнальный столик мрамор/металл, премиум",
    "category": "Гостиная",
    "brand": "Премиум-дизайн",
    "meshType": "coffee_table_round",
    "price": 520000,
    "w": 1.1,
    "h": 0.38,
    "d": 1.1,
    "color": "var(--col-marble)",
    "materials": "Мрамор Calacatta Gold, матовая латунь",
    "dims": "1100 × 1100 × 380 мм",
    "image": "assets/thumbs/coffee_table.jpg"
  },
  {
    "id": "dining_table",
    "name": "Обеденный стол массив ореха, премиум",
    "category": "Столовая",
    "brand": "Премиум-дизайн",
    "meshType": "dining_table_detailed",
    "price": 980000,
    "w": 2.2,
    "h": 0.76,
    "d": 1.05,
    "color": "var(--col-oak)",
    "materials": "Массив натурального дуба, фацетированная кромка",
    "dims": "2200 × 1050 × 760 мм",
    "image": "assets/thumbs/dining_table.jpg"
  },
  {
    "id": "chairs_group",
    "name": "Обеденные стулья с плетёным сиденьем (4 шт), премиум",
    "category": "Столовая",
    "brand": "Премиум-дизайн",
    "meshType": "dining_chairs_set",
    "price": 420000,
    "w": 2.4,
    "h": 0.78,
    "d": 1.5,
    "color": "var(--col-ivory)",
    "materials": "Массив ясеня, натуральный бумажный корд",
    "dims": "Комплект из 4 стульев",
    "image": "assets/thumbs/chairs_group.jpg"
  },
  {
    "id": "kitchen_island",
    "name": "Островная кухня с каменной столешницей, премиум",
    "category": "Кухня",
    "brand": "Премиум-дизайн",
    "meshType": "kitchen_linear_suite",
    "price": 1850000,
    "w": 3.2,
    "h": 0.92,
    "d": 1.1,
    "color": "var(--col-graphite)",
    "materials": "Шлифованный травертин, матовый графитовый лак, дуб",
    "dims": "3200 × 1100 × 920 мм",
    "image": "assets/thumbs/kitchen_island.jpg"
  },
  {
    "id": "kitchen_fridge",
    "name": "Холодильник встраиваемый двухкамерный, премиум",
    "category": "Кухня",
    "brand": "Встраиваемая техника",
    "meshType": "kitchen_fridge_tall",
    "price": 1450000,
    "w": 1.2,
    "h": 2.4,
    "d": 0.65,
    "color": "var(--col-graphite)",
    "materials": "Анодированный алюминий, шпон дуба, скрытая фурнитура",
    "dims": "1200 × 650 × 2400 мм",
    "image": "assets/thumbs/kitchen_fridge.jpg"
  },
  {
    "id": "kitchen_cooktop_hood",
    "name": "Индукционная варочная панель с вытяжкой, премиум",
    "category": "Кухня",
    "brand": "Встраиваемая техника",
    "meshType": "kitchen_cooktop",
    "price": 890000,
    "w": 0.85,
    "h": 0.08,
    "d": 0.52,
    "color": "var(--col-graphite)",
    "materials": "Стеклокерамика Schott Ceran, нержавеющая сталь",
    "dims": "850 × 520 × 80 мм",
    "image": "assets/thumbs/kitchen_cooktop_hood.jpg"
  },
  {
    "id": "kitchen_sink",
    "name": "Гранитная мойка со смесительным гарнитуром, премиум",
    "category": "Кухня",
    "brand": "Премиум-сантехника",
    "meshType": "kitchen_sink_faucet",
    "price": 380000,
    "w": 0.7,
    "h": 0.35,
    "d": 0.45,
    "color": "var(--col-steel)",
    "materials": "Композитный гранит Silgranit, хром",
    "dims": "700 × 450 × 350 мм",
    "image": "assets/thumbs/kitchen_sink.jpg"
  },
  {
    "id": "living_plants",
    "name": "Олива европейская в архитектурном кашпо",
    "category": "Гостиная",
    "brand": "Интерьерное озеленение",
    "meshType": "indoor_tree_planter",
    "price": 180000,
    "w": 0.65,
    "h": 1.85,
    "d": 0.65,
    "color": "var(--col-concrete)",
    "materials": "Керамическое кашпо, натуральный ствол, стабилизированная листва",
    "dims": "650 × 650 × 1850 мм",
    "image": "assets/thumbs/living_plants.jpg"
  },
  {
    "id": "tv_media",
    "name": "Медиа-зона с ТВ-панелью и настенной консолью, премиум",
    "category": "Гостиная",
    "brand": "Аудиовидео и мебель",
    "meshType": "media_credenza",
    "price": 2450000,
    "w": 2.6,
    "h": 1.35,
    "d": 0.48,
    "color": "var(--col-graphite)",
    "materials": "Шпон термо-дуба, OLED панель 77\", акустический гриль Kvadrat",
    "dims": "2600 × 480 × 1350 мм",
    "image": "assets/thumbs/tv_media.jpg"
  },
  {
    "id": "floor_lamp",
    "name": "Дизайнерский торшер с конусным плафоном, премиум",
    "category": "Освещение",
    "brand": "Дизайнерский свет",
    "meshType": "lamp_flos_f2",
    "price": 360000,
    "w": 0.38,
    "h": 1.55,
    "d": 0.38,
    "color": "var(--col-oak)",
    "materials": "Каррарский мрамор, шлифованная матовая латунь",
    "dims": "380 × 380 × 1550 мм",
    "image": "assets/thumbs/floor_lamp.jpg"
  },
  {
    "id": "bed_minotti",
    "name": "Двуспальная кровать с мягким изголовьем, премиум",
    "category": "Спальня",
    "brand": "Премиум-дизайн",
    "meshType": "bed_detailed",
    "price": 1650000,
    "w": 2.1,
    "h": 1.1,
    "d": 2.3,
    "color": "var(--col-ivory)",
    "materials": "Текстильная обивка слоновая кость, массив термо-дуба",
    "dims": "2100 × 2300 × 1100 мм",
    "image": "assets/thumbs/bed_minotti.jpg"
  },
  {
    "id": "nightstand_left",
    "name": "Прикроватная тумба с выдвижным ящиком (левая), премиум",
    "category": "Спальня",
    "brand": "Премиум-дизайн",
    "meshType": "bed_nightstand",
    "price": 260000,
    "w": 0.6,
    "h": 0.45,
    "d": 0.45,
    "color": "var(--col-walnut)",
    "materials": "Массив ореха, кожаная отделка ящика",
    "dims": "600 × 450 × 450 мм",
    "image": "assets/thumbs/nightstand_left.jpg"
  },
  {
    "id": "nightstand_right",
    "name": "Прикроватная тумба с выдвижным ящиком (правая), премиум",
    "category": "Спальня",
    "brand": "Премиум-дизайн",
    "meshType": "bed_nightstand",
    "price": 260000,
    "w": 0.6,
    "h": 0.45,
    "d": 0.45,
    "color": "var(--col-walnut)",
    "materials": "Массив ореха, кожаная отделка ящика",
    "dims": "600 × 450 × 450 мм",
    "image": "assets/thumbs/nightstand_right.jpg"
  },
  {
    "id": "wardrobe_molteni",
    "name": "Гардеробная система со стеклянными фасадами, премиум",
    "category": "Спальня",
    "brand": "Премиум-гардеробные",
    "meshType": "wardrobe_detailed",
    "price": 1250000,
    "w": 3.2,
    "h": 2.7,
    "d": 0.65,
    "color": "var(--col-walnut)",
    "materials": "Шпон термо-ясеня, алюминиевый анодированный профиль",
    "dims": "3200 × 650 × 2700 мм",
    "image": "assets/thumbs/wardrobe_molteni.jpg"
  },
  {
    "id": "bedroom_dresser",
    "name": "Комод шпонированный с металлическими профилями, премиум",
    "category": "Спальня",
    "brand": "Премиум-дизайн",
    "meshType": "bedroom_dresser",
    "price": 780000,
    "w": 1.6,
    "h": 0.85,
    "d": 0.5,
    "color": "var(--col-walnut)",
    "materials": "Шпон термо-ясеня, алюминиевые ручки",
    "dims": "1600 × 500 × 850 мм",
    "image": "assets/thumbs/bedroom_dresser.jpg"
  },
  {
    "id": "bedroom_carpet",
    "name": "Шерстяной ковер фактурный, премиум",
    "category": "Спальня",
    "brand": "Премиум-текстиль",
    "meshType": "carpet_flat",
    "price": 490000,
    "w": 2.8,
    "h": 0.02,
    "d": 3.2,
    "color": "var(--col-ivory)",
    "materials": "Натуральная шерсть ручного плетения",
    "dims": "2800 × 3200 × 20 мм",
    "image": "assets/thumbs/bedroom_carpet.jpg"
  },
  {
    "id": "bedroom_lamp",
    "name": "Настольная лампа-полусфера для чтения, премиум",
    "category": "Освещение",
    "brand": "Дизайнерский свет",
    "meshType": "lamp_reading",
    "price": 220000,
    "w": 0.35,
    "h": 1.45,
    "d": 0.35,
    "color": "var(--col-brass)",
    "materials": "Сатинированная латунь, регулируемый диммер",
    "dims": "350 × 350 × 1450 мм",
    "image": "assets/thumbs/bedroom_lamp.jpg"
  },
  {
    "id": "hall_wardrobe",
    "name": "Встроенный гардеробный шкаф, премиум",
    "category": "Холл",
    "brand": "Премиум-дизайн",
    "meshType": "hall_wardrobe_tall",
    "price": 920000,
    "w": 1.4,
    "h": 2.7,
    "d": 0.6,
    "color": "var(--col-oak)",
    "materials": "Массив светлого дуба, скрытые ручки",
    "dims": "1400 × 600 × 2700 мм",
    "image": "assets/thumbs/hall_wardrobe.jpg"
  },
  {
    "id": "hall_console",
    "name": "Подвесная консоль и банкетка, премиум",
    "category": "Холл",
    "brand": "Премиум-дизайн",
    "meshType": "hall_console_bench",
    "price": 520000,
    "w": 1.6,
    "h": 0.85,
    "d": 0.45,
    "color": "var(--col-walnut)",
    "materials": "Массив ореха каналетто, кожа primo fiore",
    "dims": "1600 × 450 × 850 мм",
    "image": "assets/thumbs/hall_console.jpg"
  },
  {
    "id": "hall_mirror",
    "name": "Настенное ростовое зеркало в раме, премиум",
    "category": "Холл",
    "brand": "Премиум-дизайн",
    "meshType": "mirror_full_height",
    "price": 360000,
    "w": 0.85,
    "h": 2.2,
    "d": 0.05,
    "color": "var(--col-graphite)",
    "materials": "Осветленное зеркало, графитовый алюминиевый багет",
    "dims": "850 × 50 × 2200 мм",
    "image": "assets/thumbs/hall_mirror.jpg"
  },
  {
    "id": "bath_suite",
    "name": "Отдельностоящая ванна из композитного камня, премиум",
    "category": "Ванная",
    "brand": "Премиум-сантехника",
    "meshType": "bath_detailed",
    "price": 880000,
    "w": 1.8,
    "h": 0.62,
    "d": 0.85,
    "color": "var(--col-ivory)",
    "materials": "Композит Cristalplant, матовый сатин",
    "dims": "1800 × 850 × 620 мм",
    "image": "assets/thumbs/bath_suite.jpg"
  },
  {
    "id": "bath_faucet",
    "name": "Напольный смеситель для ванны сатинированная сталь, премиум",
    "category": "Ванная",
    "brand": "Премиум-сантехника",
    "meshType": "bath_faucet_standalone",
    "price": 340000,
    "w": 0.22,
    "h": 0.95,
    "d": 0.3,
    "color": "var(--col-steel)",
    "materials": "Сатинированная нержавеющая сталь AISI 316L",
    "dims": "220 × 300 × 950 мм",
    "image": "assets/thumbs/bath_faucet.jpg"
  },
  {
    "id": "shower_suite",
    "name": "Встраиваемая душевая система с термостатом, премиум",
    "category": "Ванная",
    "brand": "Премиум-сантехника",
    "meshType": "shower_cabin_corner",
    "price": 680000,
    "w": 1.2,
    "h": 2.4,
    "d": 1.2,
    "color": "var(--col-graphite)",
    "materials": "Закаленное стекло 10 мм, сатинированная нержавеющая сталь",
    "dims": "1200 × 1200 × 2400 мм",
    "image": "assets/thumbs/shower_suite.jpg"
  },
  {
    "id": "bath_vanity",
    "name": "Подвесная тумба с интегрированной раковиной, премиум",
    "category": "Ванная",
    "brand": "Премиум-сантехника",
    "meshType": "bath_vanity_unit",
    "price": 820000,
    "w": 1.4,
    "h": 0.85,
    "d": 0.5,
    "color": "var(--col-concrete)",
    "materials": "Микроцемент, чаша Cristalplant, смеситель сталь",
    "dims": "1400 × 500 × 850 мм",
    "image": "assets/thumbs/bath_vanity.jpg"
  },
  {
    "id": "bath_mirror",
    "name": "Зеркало круглое с контурной LED-подсветкой, премиум",
    "category": "Ванная",
    "brand": "Премиум-сантехника",
    "meshType": "bath_mirror_backlit",
    "price": 290000,
    "w": 1.2,
    "h": 1,
    "d": 0.06,
    "color": "var(--col-ivory)",
    "materials": "Осветленное стекло, контурная теплая LED-лента 3000K",
    "dims": "1200 × 60 × 1000 мм",
    "image": "assets/thumbs/bath_mirror.jpg"
  },
  {
    "id": "bath_toilet",
    "name": "Подвесной унитаз безободковый с инсталляцией, премиум",
    "category": "Ванная",
    "brand": "Премиум-сантехника",
    "meshType": "bath_toilet_wall",
    "price": 420000,
    "w": 0.38,
    "h": 0.42,
    "d": 0.54,
    "color": "var(--col-ivory)",
    "materials": "Керамика Cataglaze, скрытая инсталляция Tece",
    "dims": "380 × 540 × 420 мм",
    "image": "assets/thumbs/bath_toilet.jpg"
  },
  {
    "id": "bath_towel_rail",
    "name": "Дизайнерский полотенцесушитель трубчатый, премиум",
    "category": "Ванная",
    "brand": "Дизайнерское отопление",
    "meshType": "bath_towel_rail",
    "price": 280000,
    "w": 0.5,
    "h": 1.4,
    "d": 0.12,
    "color": "var(--col-graphite)",
    "materials": "Трубчатая сталь, порошковый матовый графит",
    "dims": "500 × 120 × 1400 мм",
    "image": "assets/thumbs/bath_towel_rail.jpg"
  }
];

  // --- MATERIALS LIBRARY (prices sourced from prices.json) ---
  const defaultMaterials = {
    floor: [
      { id: 'mat_oak_nat', code: 'MAT-OAK-01', name: 'Дуб натуральный', desc: 'Инженерная доска с матовым УФ-лаком', color: 'var(--col-oak)' },
      { id: 'mat_walnut', code: 'MAT-WAL-02', name: 'Орех американский', desc: 'Глубокий шоколадный оттенок, шелковистая текстура', color: 'var(--col-walnut)' },
      { id: 'mat_travertine', code: 'MAT-TRV-03', name: 'Камень травертин', desc: 'Светло-бежевый природный камень с открытыми кавернами', color: 'var(--col-travertine)' },
      { id: 'mat_marble_cal', code: 'MAT-MRB-04', name: 'Мрамор Calacatta', desc: 'Белоснежный итальянский мрамор с золотисто-серыми прожилками', color: 'var(--col-marble)' },
      { id: 'mat_concrete', code: 'MAT-CNC-05', name: 'Бетон шлифованный', desc: 'Минеральный полированный микроцемент', color: 'var(--col-concrete)' },
      { id: 'mat_porcelain_grey', code: 'MAT-POR-06', name: 'Керамогранит серый', desc: 'Крупноформатные плиты 1200×2800 мм с фактурой камня', color: 'var(--border)' }
    ],
    wall: [
      { id: 'mat_plaster_ivory', code: 'MAT-PLS-07', name: 'Штукатурка слоновая кость', desc: 'Дышащая минеральная известковая штукатурка', color: 'var(--col-plaster)' },
      { id: 'mat_wood_slats', code: 'MAT-SLT-08', name: 'Деревянные рейки дуб', desc: 'Акустические реечные панели из шпонированного МДФ', color: 'var(--col-oak)' },
      { id: 'mat_stone_panels', code: 'MAT-STN-09', name: 'Панели травертин', desc: 'Облицовочные стеновые плиты 600×1200 мм', color: 'var(--col-travertine)' },
      { id: 'mat_graphite_panel', code: 'MAT-GRP-10', name: 'Графитовые панели', desc: 'Матовые крупноформатные фасадные панели', color: 'var(--col-graphite)' }
    ]
  };

  // Legacy fallback prices (used ONLY if an item is not found in prices.json)
  const legacyFallbackPrices = {
    mat_oak: 34000,
    oak: 34000,
    mat_oak_nat: 34000,
    mat_walnut: 46000,
    walnut: 46000,
    mat_travertine: 38000,
    travertine: 38000,
    mat_marble_cal: 62000,
    mat_marble: 62000,
    marble: 62000,
    mat_concrete: 22000,
    concrete: 22000,
    mat_porcelain_grey: 28000,
    mat_porcelain: 28000,
    porcelain: 28000,
    mat_plaster_ivory: 12000,
    mat_plaster: 12000,
    plaster: 12000,
    mat_wood_slats: 28000,
    mat_slats: 28000,
    slats: 28000,
    mat_stone_panels: 42000,
    mat_stone: 42000,
    stone: 42000,
    mat_graphite_panel: 31000,
    mat_graphite: 31000,
    graphite: 31000,
    door_generic: 180000,
    window_generic: 120000
  };

  // --- HARMONIZED ESTIMATE ---
  const defaultEstimate = {
    summary: {
      constructionMaterials: 28500000,
      interiorFinishing: 8200000,
      furnitureAppliances: 24020000,
      engineeringInstall: 3600000,
      lightingDecor: 1800000,
      totalFurnitureAndEquipment: 29420000,
      grandTotal: 66120000
    },
    breakdown: [
      { category: 'Строительно-монтажные работы и несущий каркас', sum: 28500000, percent: 43 },
      { category: 'Чистовая отделка материалами премиум-класса', sum: 8200000, percent: 12 },
      { category: 'Дизайнерская мебель и сантехника (премиум-класс)', sum: 24020000, percent: 36 },
      { category: 'Инженерные системы, теплый пол и климат-контроль', sum: 3600000, percent: 6 },
      { category: 'Архитектурное освещение и электромонтаж', sum: 1800000, percent: 3 }
    ]
  };

  // --- UNIFIED PROJECT MODEL NORMALIZER ---
  function normalizeProjectObject(item) {
    if (!item) return null;
    const id = item.id || `obj_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const type = item.type || item['тип'] || 'wall';
    const floor = item.floor !== undefined ? item.floor : (item['этаж'] !== undefined ? item['этаж'] : 1);
    const position = item.position || item['позиция'] || {
      x: item.posX !== undefined ? item.posX : (item.start && item.end ? (item.start.x + item.end.x) / 2 : 0),
      y: item.posY !== undefined ? item.posY : (item.height ? item.height / 2 : 0),
      z: item.posZ !== undefined ? item.posZ : (item.start && item.end ? (item.start.z + item.end.z) / 2 : 0)
    };
    const rotation = item.rotation || item['поворот'] || {
      x: 0,
      y: item.rotY !== undefined ? item.rotY : (item.angle !== undefined ? item.angle : 0),
      z: 0
    };
    const scale = item.scale || item['масштаб'] || {
      x: item.scaleX !== undefined ? item.scaleX : 1,
      y: item.scaleY !== undefined ? item.scaleY : 1,
      z: item.scaleZ !== undefined ? item.scaleZ : 1
    };
    const normScale = {
      x: typeof scale.x === 'number' && !isNaN(scale.x) ? scale.x : (parseFloat(scale.x) || 1),
      y: typeof scale.y === 'number' && !isNaN(scale.y) ? scale.y : (parseFloat(scale.y) || 1),
      z: typeof scale.z === 'number' && !isNaN(scale.z) ? scale.z : (parseFloat(scale.z) || 1)
    };
    let length = item.length !== undefined ? item.length : (item['длина'] !== undefined ? item['длина'] : undefined);
    if (length === undefined) {
      if (item.start && item.end) {
        length = Math.round(Math.sqrt((item.end.x - item.start.x)**2 + (item.end.z - item.start.z)**2) * 1000) / 1000;
      } else if (item.w !== undefined) {
        length = item.w;
      } else {
        length = 1.0;
      }
    }
    const width = item.width !== undefined ? item.width : (item['ширина'] !== undefined ? item['ширина'] : (item.d !== undefined ? item.d : length));
    const height = item.height !== undefined ? item.height : (item['высота'] !== undefined ? item['высота'] : (item.h !== undefined ? item.h : 3.0));
    const rawThickness = item.thickness !== undefined ? item.thickness : (item['толщина'] !== undefined ? item['толщина'] : 0.20);
    // Safeguard against millimeter scaling
    let nLen = length;
    if (typeof nLen === 'number' && nLen > 500) { while(nLen > 500) nLen /= 1000; }
    let nWidth = width;
    if (typeof nWidth === 'number' && nWidth > 500) { while(nWidth > 500) nWidth /= 1000; }
    let nHeight = height;
    if (typeof nHeight === 'number' && nHeight > 500) { while(nHeight > 500) nHeight /= 1000; }
    let nThickness = rawThickness;
    if (typeof nThickness === 'number' && nThickness > 50) { while(nThickness > 50) nThickness /= 1000; }
    const thickness = nThickness;
    const material = item.material || item['материал'] || item.matInner || item.floorMatId || 'plaster';

    const obj = {
      ...item,
      id: id,
      type: type,
      'тип': type,
      floor: floor,
      'этаж': floor,
      position: position,
      'позиция': position,
      rotation: rotation,
      'поворот': rotation,
      scale: normScale,
      'масштаб': { ...normScale },
      length: length,
      'длина': length,
      width: width,
      'ширина': width,
      height: height,
      'высота': height,
      thickness: thickness,
      'толщина': thickness,
      material: material,
      'материал': material
    };
    return obj;
  }
  global.normalizeProjectObject = normalizeProjectObject;

  // --- STATE CONTAINER ---
  const pricesStore = new Map();
  const canonicalPricesList = [];
  const userPriceOverrides = new Map();
  let oldestPricesDate = '2026-11-03';
  let pricesLoaded = false;

  function getUserPricesStorageKey() {
    try {
      if (global.NexoraSupabase && typeof global.NexoraSupabase.getCurrentUser === 'function') {
        const u = global.NexoraSupabase.getCurrentUser();
        if (u && u.id) return 'nexora_user_prices_' + u.id;
      }
    } catch (e) {}
    return 'nexora_user_prices_guest';
  }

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
    objects: [],
    rooms: JSON.parse(JSON.stringify(defaultRooms)),
    openings: JSON.parse(JSON.stringify(defaultOpenings)),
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
    loadPrices(pricesArray) {
      if (!Array.isArray(pricesArray)) return;
      pricesStore.clear();
      canonicalPricesList.length = 0;
      let oldestDate = null;
      pricesArray.forEach(p => {
        if (!p || !p.id) return;
        const priceItem = {
          id: p.id,
          name: p.name || '',
          category: p.category || '',
          unit: p.unit || 'шт',
          priceKzt: Number(p.priceKzt) || 0,
          priceMin: (typeof p.priceMin === 'number') ? p.priceMin : p.priceKzt,
          priceMax: (typeof p.priceMax === 'number') ? p.priceMax : p.priceKzt,
          tier: p.tier || 'средний',
          requestOnly: !!p.requestOnly,
          status: p.status || 'ориентировочно',
          source: p.source || 'не указан',
          updatedAt: p.updatedAt || '2026-11-03',
          aliases: Array.isArray(p.aliases) ? p.aliases : []
        };
        pricesStore.set(p.id, priceItem);
        canonicalPricesList.push(priceItem);
        // Map all aliases to the priceItem for instant O(1) lookup
        if (Array.isArray(p.aliases)) {
          p.aliases.forEach(al => {
            if (al) pricesStore.set(al, priceItem);
          });
        }
        if (p.updatedAt) {
          if (!oldestDate || p.updatedAt < oldestDate) {
            oldestDate = p.updatedAt;
          }
        }
      });
      oldestPricesDate = oldestDate || '2026-11-03';
      pricesLoaded = true;

      // Load stored user overrides
      this.loadUserPriceOverridesFromStorage();

      // Synchronize catalog items
      if (state.catalog) {
        state.catalog.forEach(cat => {
          const p = this.getPriceItem(cat.id);
          if (p && !p.missing) {
            cat.price = p.priceKzt;
            cat.priceStatus = p.status;
            cat.priceMissing = false;
            cat.priceUpdatedAt = p.updatedAt;
          }
        });
      }

      // Synchronize furniture items
      if (state.furnitureItems) {
        state.furnitureItems.forEach(f => {
          const p = this.getPriceItem(f.id) || (f.meshType ? this.getPriceItem(f.meshType) : null);
          if (p && !p.missing) {
            f.price = p.priceKzt;
            f.priceStatus = p.status;
            f.priceMissing = false;
            f.priceUpdatedAt = p.updatedAt;
          }
        });
      }

      this.recalculateEstimate();
      notify();
    },

    loadUserPriceOverridesFromStorage() {
      try {
        if (typeof localStorage === 'undefined') return;
        const key = getUserPricesStorageKey();
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            for (const [k, v] of Object.entries(parsed)) {
              userPriceOverrides.set(k, v);
            }
          }
        }
      } catch (e) {
        console.warn('Failed to load user price overrides:', e);
      }
    },

    saveUserPriceOverridesToStorage() {
      try {
        if (typeof localStorage === 'undefined') return;
        const key = getUserPricesStorageKey();
        const obj = {};
        for (const [k, v] of userPriceOverrides.entries()) {
          obj[k] = v;
        }
        localStorage.setItem(key, JSON.stringify(obj));
      } catch (e) {
        console.warn('Failed to save user price overrides:', e);
      }
    },

    setUserPriceOverrides(overrides) {
      if (state && state.readOnly) return;
      userPriceOverrides.clear();
      if (overrides && typeof overrides === 'object') {
        for (const [k, v] of Object.entries(overrides)) {
          userPriceOverrides.set(k, v);
        }
      }
      this.saveUserPriceOverridesToStorage();
      this.recalculateEstimate();
      notify();
    },

    updateUserPrice(id, data, saveToRemote = true) {
      if (state && state.readOnly) return;
      if (!id || !data) return;
      let base = pricesStore.get(id);
      if (!base && id.startsWith('mat_')) base = pricesStore.get(id.replace('mat_', ''));
      if (!base && !id.startsWith('mat_')) base = pricesStore.get('mat_' + id);
      const canonicalId = base ? base.id : id;

      const current = userPriceOverrides.get(canonicalId) || {};
      const updated = {
        priceKzt: (data.priceKzt !== undefined && data.priceKzt !== null && !isNaN(Number(data.priceKzt)))
          ? Number(data.priceKzt)
          : (current.priceKzt !== undefined ? current.priceKzt : (base ? base.priceKzt : 0)),
        source: data.source !== undefined ? String(data.source) : (current.source || (base ? base.source : 'не указан')),
        status: data.status !== undefined ? String(data.status) : (current.status || (base ? base.status : 'ориентировочно')),
        updatedAt: data.updatedAt !== undefined ? String(data.updatedAt) : (current.updatedAt || new Date().toISOString().split('T')[0])
      };
      userPriceOverrides.set(canonicalId, updated);
      this.saveUserPriceOverridesToStorage();

      if (saveToRemote && global.NexoraSupabase && typeof global.NexoraSupabase.saveUserPrice === 'function') {
        global.NexoraSupabase.saveUserPrice(canonicalId, updated);
      }

      this.recalculateEstimate();
      notify();
      return updated;
    },

    resetUserPrice(id) {
      if (!id) return;
      let base = pricesStore.get(id);
      if (!base && id.startsWith('mat_')) base = pricesStore.get(id.replace('mat_', ''));
      if (!base && !id.startsWith('mat_')) base = pricesStore.get('mat_' + id);
      const canonicalId = base ? base.id : id;

      userPriceOverrides.delete(canonicalId);
      this.saveUserPriceOverridesToStorage();

      if (global.NexoraSupabase && typeof global.NexoraSupabase.deleteUserPrice === 'function') {
        global.NexoraSupabase.deleteUserPrice(canonicalId);
      }

      this.recalculateEstimate();
      notify();
    },

    getUserPriceOverrides() {
      const obj = {};
      for (const [k, v] of userPriceOverrides.entries()) {
        obj[k] = v;
      }
      return obj;
    },

    getAllPricesWithOverrides() {
      return canonicalPricesList.map(base => {
        const override = userPriceOverrides.get(base.id);
        if (override) {
          return {
            ...base,
            priceKzt: (typeof override.priceKzt === 'number') ? override.priceKzt : base.priceKzt,
            source: override.source || base.source,
            status: override.status || base.status,
            updatedAt: override.updatedAt || base.updatedAt,
            isOverridden: true
          };
        }
        return {
          ...base,
          isOverridden: false
        };
      });
    },

    getPricesStats() {
      const all = this.getAllPricesWithOverrides();
      let verified = 0;
      let approx = 0;
      let requestOnly = 0;
      let overridden = 0;
      all.forEach(p => {
        const isRange = p.requestOnly || (p.priceMin && p.priceMax && p.priceMin !== p.priceMax);
        if (p.status === 'проверено' && !isRange) verified++;
        else approx++;
        if (p.requestOnly) requestOnly++;
        if (p.isOverridden) overridden++;
      });
      return {
        total: all.length,
        verified,
        approx,
        requestOnly,
        overridden
      };
    },

    getPriceItem(id) {
      if (!id) return null;
      let base = null;
      if (pricesStore.has(id)) {
        base = pricesStore.get(id);
      } else if (id.startsWith('mat_') && pricesStore.has(id.replace('mat_', ''))) {
        base = pricesStore.get(id.replace('mat_', ''));
      } else if (!id.startsWith('mat_') && pricesStore.has('mat_' + id)) {
        base = pricesStore.get('mat_' + id);
      }

      if (base) {
        const override = userPriceOverrides.get(base.id) || userPriceOverrides.get(id);
        if (override) {
          return {
            id: base.id,
            name: base.name,
            category: base.category,
            unit: base.unit,
            priceKzt: (typeof override.priceKzt === 'number') ? override.priceKzt : base.priceKzt,
            priceMin: base.priceMin,
            priceMax: base.priceMax,
            tier: base.tier,
            requestOnly: base.requestOnly,
            status: override.status || base.status,
            source: override.source || base.source,
            updatedAt: override.updatedAt || base.updatedAt,
            aliases: base.aliases || [],
            isOverridden: true,
            missing: false
          };
        }
        return {
          id: base.id,
          name: base.name,
          category: base.category,
          unit: base.unit,
          priceKzt: base.priceKzt,
          priceMin: base.priceMin,
          priceMax: base.priceMax,
          tier: base.tier,
          requestOnly: base.requestOnly,
          status: base.status,
          source: base.source,
          updatedAt: base.updatedAt,
          aliases: base.aliases || [],
          isOverridden: false,
          missing: false
        };
      }

      // Fallback: position is NOT in prices.json
      const fallback = (legacyFallbackPrices && legacyFallbackPrices[id] !== undefined)
        ? legacyFallbackPrices[id]
        : 0;
      return {
        id: id,
        name: id,
        priceKzt: fallback,
        priceMin: fallback,
        priceMax: fallback,
        tier: 'средний',
        requestOnly: false,
        status: 'цена не найдена',
        source: 'не указан',
        updatedAt: oldestPricesDate || '2026-11-03',
        aliases: [],
        missing: true
      };
    },

    getPricesRelevanceDate() {
      return oldestPricesDate || '2026-11-03';
    },

    getAllPrices() {
      return this.getAllPricesWithOverrides();
    },

    exportPricesCSV() {
      const items = this.getAllPricesWithOverrides();
      const csvHeader = ['id', 'name', 'category', 'unit', 'текущая цена', 'tier', 'priceMin', 'priceMax', 'requestOnly', 'источник', 'дата', 'статус', 'aliases'];
      const csvRows = [csvHeader.join(';')];
      items.forEach(u => {
        const clean = val => '"' + String(val !== undefined && val !== null ? val : '').replace(/"/g, '""') + '"';
        const aliasStr = (u.aliases || []).join(', ');
        const row = [
          clean(u.id),
          clean(u.name),
          clean(u.category),
          clean(u.unit),
          u.priceKzt,
          clean(u.tier),
          u.priceMin !== null ? u.priceMin : '',
          u.priceMax !== null ? u.priceMax : '',
          u.requestOnly ? 'true' : 'false',
          clean(u.source),
          clean(u.updatedAt),
          clean(u.status),
          clean(aliasStr)
        ];
        csvRows.push(row.join(';'));
      });
      const content = '\uFEFF' + csvRows.join('\r\n');
      if (typeof Blob !== 'undefined' && typeof document !== 'undefined') {
        const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `NEXORA_PRICES_${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
      return content;
    },

    importPricesCSV(csvText) {
      if (state && state.readOnly) return { updatedCount: 0, notFoundIds: [] };
      if (!csvText || typeof csvText !== 'string') {
        return { updatedCount: 0, notFoundIds: [] };
      }
      const cleanText = csvText.replace(/^\uFEFF/, '').trim();
      const lines = cleanText.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) {
        return { updatedCount: 0, notFoundIds: [] };
      }

      const parseLine = line => {
        const res = [];
        let cur = '';
        let inQuotes = false;
        const delim = line.includes(';') ? ';' : ',';
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            if (inQuotes && line[i+1] === '"') {
              cur += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === delim && !inQuotes) {
            res.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        res.push(cur.trim());
        return res;
      };

      const header = parseLine(lines[0]).map(h => h.toLowerCase());
      const idxId = header.findIndex(h => h === 'id');
      const idxPrice = header.findIndex(h => h.includes('цена') || h.includes('price'));
      const idxSource = header.findIndex(h => h.includes('источник') || h.includes('source'));
      const idxDate = header.findIndex(h => h.includes('дата') || h.includes('date') || h.includes('updated'));
      const idxStatus = header.findIndex(h => h.includes('статус') || h.includes('status'));

      let updatedCount = 0;
      const notFoundIds = [];

      for (let i = 1; i < lines.length; i++) {
        const row = parseLine(lines[i]);
        if (!row || row.length === 0) continue;
        const rawId = (idxId !== -1 ? row[idxId] : row[0]) || '';
        if (!rawId) continue;

        let base = pricesStore.get(rawId);
        if (!base && rawId.startsWith('mat_')) base = pricesStore.get(rawId.replace('mat_', ''));
        if (!base && !rawId.startsWith('mat_')) base = pricesStore.get('mat_' + rawId);

        if (!base) {
          notFoundIds.push(rawId);
          continue;
        }

        const rawPrice = idxPrice !== -1 ? row[idxPrice] : row[4];
        const numPrice = parseFloat(String(rawPrice || '').replace(/[^\d.]/g, ''));
        const sourceVal = idxSource !== -1 ? row[idxSource] : (row[9] || 'не указан');
        const dateVal = idxDate !== -1 ? row[idxDate] : (row[10] || '2026-11-03');
        const statusVal = idxStatus !== -1 ? row[idxStatus] : (row[11] || 'ориентировочно');

        const updateData = {
          priceKzt: !isNaN(numPrice) ? numPrice : base.priceKzt,
          source: sourceVal || base.source,
          updatedAt: /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal : (base.updatedAt || '2026-11-03'),
          status: (statusVal === 'проверено' || statusVal === 'ориентировочно') ? statusVal : base.status
        };

        this.updateUserPrice(base.id, updateData, true);
        updatedCount++;
      }

      return { updatedCount, notFoundIds };
    },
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
      if (!state.objects) state.objects = [];
      if (typeof window !== 'undefined' && window.NexoraViewerMode && typeof window.NexoraViewerMode.isViewerMode === 'function') {
        state.readOnly = window.NexoraViewerMode.isViewerMode();
      } else if (state.readOnly === undefined) {
        state.readOnly = false;
      }
      this.syncCollectionsToObjects();
      this.syncObjectsToCollections();
      // ONE-TIME MIGRATION: Floor pivot centering with backup
      this.migrateFloorsPivot();
      // ONE-TIME REPAIR: Sanitize and repair corrupted/exploding dimensions (e.g. > 500m or < 1mm or NaN)
      this.repairCorruptedDimensions();
      this.recalculateEstimate();
      notify();
    },

    migrateFloorsPivot() {
      try {
        if (!state || state.readOnly) return 0;
        // Safe backup copy before migration
        if (typeof global !== 'undefined') {
          global._preMigrationBackup = JSON.parse(JSON.stringify(state));
        }
        let migratedCount = 0;
        const allItems = [...(state.rooms || []), ...(state.objects || [])];
        allItems.forEach(item => {
          const isFloor = item.type === 'floor' || item['тип'] === 'floor' || item['тип'] === 'пол' || (item.id && (item.id.startsWith('rm_') || item.id.startsWith('obj_floor')));
          if (isFloor && item.points && item.points.length >= 3) {
            let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
            item.points.forEach(pt => {
              if (pt.x < minX) minX = pt.x;
              if (pt.x > maxX) maxX = pt.x;
              if (pt.z < minZ) minZ = pt.z;
              if (pt.z > maxZ) maxZ = pt.z;
            });
            const cx = Math.round(((minX + maxX) / 2) * 100) / 100;
            const cz = Math.round(((minZ + maxZ) / 2) * 100) / 100;
            const w = Math.round((maxX - minX) * 100) / 100;
            const d = Math.round((maxZ - minZ) * 100) / 100;

            if (!item.position || (item.position.x === 0 && item.position.z === 0)) {
              item.position = { x: cx, y: (item.position && item.position.y) || 0.055, z: cz };
              item['позиция'] = { ...item.position };
              migratedCount++;
            }
            if (!item.width) item.width = w;
            if (!item.length) item.length = d;
            if (!item.thickness) item.thickness = d;
            item['ширина'] = item.width;
            item['длина'] = item.length;
          }
        });
        if (migratedCount > 0) {
          this.saveState();
        }
      } catch (err) {
        console.warn('Floor pivot migration error:', err);
      }
    },

    repairCorruptedDimensions() {
      try {
        if (!state || state.readOnly) return 0;
        // Safe backup copy before repair
        if (typeof window !== 'undefined' && !window._preRepairBackup) {
          window._preRepairBackup = JSON.parse(JSON.stringify(state));
        }
        if (typeof global !== 'undefined' && !global._preRepairBackup) {
          global._preRepairBackup = JSON.parse(JSON.stringify(state));
        }
        let repairedCount = 0;

        // Valid architectural limits: 10 mm (0.010 m) to 200 m (200.0 m)
        const MIN_DIM = 0.010;
        const MAX_DIM = 200.0;

        function isBadDim(val) {
          return val === undefined || val === null || isNaN(val) || !isFinite(val) || val < MIN_DIM || val > MAX_DIM;
        }

        function hasBadScale(sc) {
          if (!sc) return false;
          return Math.abs((sc.x || 1) - 1) > 0.001 || Math.abs((sc.y || 1) - 1) > 0.001 || Math.abs((sc.z || 1) - 1) > 0.001;
        }

        // 1. Repair Walls (only repair if outside 10mm..200m, NaN, Infinity or accumulated scale)
        // Normal thin walls (100-150 mm) and low walls (1.0-1.4 m) are PRESERVED!
        if (state.walls && Array.isArray(state.walls)) {
          state.walls.forEach(w => {
            let changed = false;

            const wallLen = w.length || w['длина'] || w.width || w['ширина'];
            if (isBadDim(wallLen)) {
              let realLen = (w.start && w.end) ? Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) : null;
              if (realLen !== null && isFinite(realLen) && realLen >= MIN_DIM && realLen <= MAX_DIM) {
                realLen = Math.round(realLen * 1000) / 1000;
                w.length = realLen; w.width = realLen;
                w['длина'] = realLen; w['ширина'] = realLen;
              } else {
                w.length = 3.0; w.width = 3.0;
                w['длина'] = 3.0; w['ширина'] = 3.0;
              }
              changed = true;
            }

            const wallThick = w.thickness || w['толщина'] || w.depth;
            if (isBadDim(wallThick)) {
              w.thickness = 0.20; w.depth = 0.20; w['толщина'] = 0.20;
              changed = true;
            }

            const wallH = w.height || w['высота'];
            if (isBadDim(wallH)) {
              w.height = 3.0; w['высота'] = 3.0;
              changed = true;
            }

            // Reset wall scale to (1, 1, 1) if accumulated
            if (hasBadScale(w.scale) || hasBadScale(w['масштаб'])) {
              w.scale = { x: 1, y: 1, z: 1 };
              w['масштаб'] = { x: 1, y: 1, z: 1 };
              changed = true;
            }

            if (changed) repairedCount++;
          });
        }

        // 2. Repair Rooms / Floors
        if (state.rooms && Array.isArray(state.rooms)) {
          state.rooms.forEach(r => {
            let changed = false;
            const roomW = r.width || r['ширина'];
            if (isBadDim(roomW)) {
              r.width = 4.0; r['ширина'] = 4.0;
              changed = true;
            }
            const roomL = r.length || r['длина'];
            if (isBadDim(roomL)) {
              r.length = 4.0; r['длина'] = 4.0;
              changed = true;
            }
            const roomT = r.thickness || r['толщина'] || r.depth || r.height;
            if (isBadDim(roomT)) {
              r.thickness = 0.05; r['толщина'] = 0.05;
              changed = true;
            }
            if (r.area && (isNaN(r.area) || !isFinite(r.area) || r.area <= 0 || r.area > (MAX_DIM * MAX_DIM))) {
              r.area = Math.round(r.width * r.length * 100) / 100;
              changed = true;
            }
            if (hasBadScale(r.scale) || hasBadScale(r['масштаб'])) {
              r.scale = { x: 1, y: 1, z: 1 };
              r['масштаб'] = { x: 1, y: 1, z: 1 };
              changed = true;
            }
            if (changed) repairedCount++;
          });
        }

        // 3. Repair Custom Objects in state.objects
        if (state.objects && Array.isArray(state.objects)) {
          state.objects.forEach(o => {
            let changed = false;
            const defs = {
              wall:    { w: 3.0, h: 3.0, d: 0.20 },
              floor:   { w: 4.0, h: 0.05, d: 4.0 },
              ceiling: { w: 4.0, h: 0.20, d: 4.0 },
              slab:    { w: 4.0, h: 0.20, d: 4.0 },
              cube:    { w: 1.0, h: 1.0, d: 1.0 },
              column:  { w: 0.40, h: 3.0, d: 0.40 }
            };
            const type = (o.type || o['тип'] || '').toLowerCase();
            const d = defs[type] || { w: 1.0, h: 1.0, d: 1.0 };

            const objW = o.width || o['ширина'];
            if (isBadDim(objW)) {
              o.width = d.w; o['ширина'] = d.w; changed = true;
            }
            const objH = o.height || o['высота'];
            if (isBadDim(objH)) {
              o.height = d.h; o['высота'] = d.h; changed = true;
            }
            const objT = o.thickness || o.depth || o.length || o['толщина'];
            if (isBadDim(objT)) {
              o.thickness = d.d; o.depth = d.d; o.length = d.d; o['толщина'] = d.d; changed = true;
            }
            if (hasBadScale(o.scale) || hasBadScale(o['масштаб'])) {
              o.scale = { x: 1, y: 1, z: 1 };
              o['масштаб'] = { x: 1, y: 1, z: 1 };
              changed = true;
            }
            if (changed) repairedCount++;
          });
        }

        if (repairedCount > 0) {
          this.saveState();
          if (typeof window !== 'undefined') {
            window._repairedDimensionsCount = repairedCount;
            const triggerNotification = () => {
              if (typeof window.showToast === 'function') {
                window.showToast(`Исправлено ${repairedCount} объектов`, 'Восстановить исходник', () => {
                  if (typeof window.restorePreRepairBackup === 'function') {
                    window.restorePreRepairBackup();
                  }
                });
              }
            };
            if (typeof window.showToast === 'function') {
              triggerNotification();
            } else {
              window._pendingRepairToast = triggerNotification;
            }
          }
        }
        return repairedCount;
      } catch (err) {
        console.warn('repairCorruptedDimensions error:', err);
        return 0;
      }
    },

    saveState() {
      if (state && state.readOnly) return;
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
        estimate: JSON.parse(JSON.stringify(defaultEstimate)),
        objects: [],
        walls: [],
        openings: [],
        wallNodes: []
      };
      this.recalculateEstimate();
      this.saveState();
      notify();
    },

    getObjects() {
      if (!state.objects) state.objects = [];
      return state.objects;
    },

    getObjectById(id) {
      return this.getObjects().find(o => o.id === id);
    },

    addProjectObject(item) {
      if (state && state.readOnly) return item;
      const obj = normalizeProjectObject(item);
      if (!state.objects) state.objects = [];
      const existingIdx = state.objects.findIndex(o => o.id === obj.id);
      if (existingIdx !== -1) {
        state.objects[existingIdx] = obj;
      } else {
        state.objects.push(obj);
      }
      this.syncObjectsToCollections();
      this.recalculateEstimate();
      this.saveState();
      notify();
      return obj;
    },

    updateProjectObject(id, patch) {
      if (state && state.readOnly) return null;
      if (!state.objects) state.objects = [];
      let obj = state.objects.find(o => o.id === id);
      if (!obj && state.walls) {
        const w = state.walls.find(ww => ww.id === id);
        if (w) {
          obj = normalizeProjectObject({ ...w, type: 'wall' });
          state.objects.push(obj);
        }
      }
      if (obj) {
        Object.assign(obj, patch);
        if (patch.type) obj['тип'] = patch.type;
        if (patch['тип']) obj.type = patch['тип'];
        if (patch.floor !== undefined) obj['этаж'] = patch.floor;
        if (patch['этаж'] !== undefined) obj.floor = patch['этаж'];
        if (patch.position) {
          obj.position = { ...patch.position };
          obj['позиция'] = { ...patch.position };
        }
        if (patch['позиция']) {
          obj.position = { ...patch['позиция'] };
          obj['позиция'] = { ...patch['позиция'] };
        }
        if (patch.rotation) {
          obj.rotation = { ...patch.rotation };
          obj['поворот'] = { ...patch.rotation };
        }
        if (patch['поворот']) {
          obj.rotation = { ...patch['поворот'] };
          obj['поворот'] = { ...patch['поворот'] };
        }
        if (patch.start) obj.start = { ...patch.start };
        if (patch.end)   obj.end   = { ...patch.end };

        // For walls: keep start & end in sync with position and rotation
        if (obj.type === 'wall' || obj['тип'] === 'wall' || obj['тип'] === 'стена') {
          if (!patch.start && !patch.end) {
            const rotY = (obj.rotation && obj.rotation.y !== undefined) ? obj.rotation.y : 0;
            const halfLen = (obj.length || obj['длина'] || obj.width || 3.0) / 2;
            const angle = -rotY;
            const cx = obj.position ? obj.position.x : 0;
            const cz = obj.position ? obj.position.z : 0;
            obj.start = { x: cx - Math.cos(angle) * halfLen, z: cz - Math.sin(angle) * halfLen };
            obj.end   = { x: cx + Math.cos(angle) * halfLen, z: cz + Math.sin(angle) * halfLen };
          }
        }
        if (patch.scale) {
          obj.scale = { ...patch.scale };
          obj['масштаб'] = { ...patch.scale };
        }
        if (patch['масштаб']) {
          obj.scale = { ...patch['масштаб'] };
          obj['масштаб'] = { ...patch['масштаб'] };
        }
        if (patch.length !== undefined) obj['длина'] = patch.length;
        if (patch['длина'] !== undefined) obj.length = patch['длина'];
        if (patch.width !== undefined) obj['ширина'] = patch.width;
        if (patch['ширина'] !== undefined) obj.width = patch['ширина'];
        if (patch.height !== undefined) obj['высота'] = patch.height;
        if (patch['высота'] !== undefined) obj.height = patch['высота'];
        if (patch.thickness !== undefined) obj['толщина'] = patch.thickness;
        if (patch['толщина'] !== undefined) obj.thickness = patch['толщина'];
        if (patch.material) obj['материал'] = patch.material;
        if (patch['материал']) obj.material = patch['материал'];
        this.syncObjectsToCollections();
        this.saveState();
        notify();
      }
      return obj;
    },

    deleteProjectObject(id) {
      if (state && state.readOnly) return false;
      if (!state.objects) return false;
      const idx = state.objects.findIndex(o => o.id === id);
      if (idx !== -1) {
        state.objects.splice(idx, 1);
        if (state.walls) {
          const wIdx = state.walls.findIndex(w => w.id === id);
          if (wIdx !== -1) state.walls.splice(wIdx, 1);
        }
        if (state.rooms) {
          const rIdx = state.rooms.findIndex(r => r.id === id);
          if (rIdx !== -1) state.rooms.splice(rIdx, 1);
        }
        if (state.openings) {
          const oIdx = state.openings.findIndex(o => o.id === id);
          if (oIdx !== -1) state.openings.splice(oIdx, 1);
        }
        this.saveState();
        notify();
        return true;
      }
      return false;
    },

    syncObjectsToCollections() {
      if (!state.objects) return;
      if (!state.walls) state.walls = [];
      if (!state.rooms) state.rooms = [];
      if (!state.openings) state.openings = [];

      // Filter out any legacy roof objects if present in older states
      state.objects = state.objects.filter(obj => {
        const t = (obj.type || obj['тип'] || '').toLowerCase();
        return !t.includes('roof') && !t.includes('крыш');
      });

      state.objects.forEach(obj => {
        if (obj.type === 'wall' || obj['тип'] === 'wall' || obj['тип'] === 'стена') {
          if (!obj.start || !obj.end) {
            const hw = (obj.length || obj['длина'] || obj.width || obj['ширина'] || 3.0) / 2;
            const px = obj.position ? (obj.position.x || 0) : 0;
            const pz = obj.position ? (obj.position.z || 0) : 0;
            obj.start = { x: px - hw, z: pz };
            obj.end = { x: px + hw, z: pz };
          }
          const existing = state.walls.find(w => w.id === obj.id);
          if (!existing) state.walls.push(obj);
          else Object.assign(existing, obj);
        } else if (obj.type === 'floor' || obj['тип'] === 'floor' || obj['тип'] === 'пол') {
          if (!obj.points || obj.points.length < 3) {
            const hw = (obj.width || obj['ширина'] || 4.0) / 2;
            const hd = (obj.length || obj['длина'] || obj.thickness || obj['толщина'] || 4.0) / 2;
            const px = obj.position ? (obj.position.x || 0) : 0;
            const pz = obj.position ? (obj.position.z || 0) : 0;
            obj.points = [
              { x: px - hw, z: pz - hd },
              { x: px + hw, z: pz - hd },
              { x: px + hw, z: pz + hd },
              { x: px - hw, z: pz + hd }
            ];
            obj.area = (hw * 2) * (hd * 2);
            if (!obj.name) obj.name = 'Пользовательский пол';
          }
          if (!obj.material && !obj['материал']) {
            obj.material = 'mat_oak_natural';
            obj['материал'] = 'mat_oak_natural';
          }
          if (!obj.floorMatId) {
            obj.floorMatId = 'oak';
          }
          if (!obj.material && !obj['материал']) {
            obj.material = 'mat_oak_natural';
            obj['материал'] = 'mat_oak_natural';
          }
          if (!obj.floorMatId) {
            obj.floorMatId = 'oak';
          }
          if (!obj.material && !obj['материал']) {
            obj.material = 'mat_oak_natural';
            obj['материал'] = 'mat_oak_natural';
          }
          if (!obj.floorMatId) {
            obj.floorMatId = 'oak';
          }
          if (!obj.material && !obj['материал']) {
            obj.material = 'mat_oak_natural';
            obj['материал'] = 'mat_oak_natural';
          }
          if (!obj.floorMatId) {
            obj.floorMatId = 'oak';
          }
          const existing = state.rooms.find(r => r.id === obj.id);
          if (!existing) state.rooms.push(obj);
          else Object.assign(existing, obj);
        } else if (obj.type === 'door' || obj.type === 'window' || obj['тип'] === 'дверь' || obj['тип'] === 'окно') {
          const existing = state.openings.find(o => o.id === obj.id);
          if (!existing) state.openings.push(obj);
          else Object.assign(existing, obj);
        }
      });
    },

    syncCollectionsToObjects() {
      if (!state.objects) state.objects = [];
      const existingIds = new Set(state.objects.map(o => o.id));
      (state.walls || []).forEach(w => {
        if (!existingIds.has(w.id)) {
          const obj = normalizeProjectObject({ ...w, type: 'wall' });
          state.objects.push(obj);
          existingIds.add(w.id);
        }
      });
      (state.rooms || []).forEach(r => {
        if (!existingIds.has(r.id)) {
          const obj = normalizeProjectObject({ ...r, type: 'floor' });
          state.objects.push(obj);
          existingIds.add(r.id);
        }
      });
      (state.openings || []).forEach(op => {
        if (!existingIds.has(op.id)) {
          const obj = normalizeProjectObject({ ...op, type: op.type || 'door' });
          state.objects.push(obj);
          existingIds.add(op.id);
        }
      });
    },

    getOpenings() {
      return state.openings;
    },

    getOpeningById(id) {
      return state.openings.find(o => o.id === id);
    },

    toggleOpening(id) {
      const op = this.getOpeningById(id);
      if (op) {
        op.isOpen = !op.isOpen;
        op.state = op.isOpen ? 'open' : 'closed';
        this.saveState();
        notify();
      }
      return op;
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
      copy.id = `furn_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
      copy.name = `${it.name} (Копия)`;
      if (it.scale) copy.scale = { ...it.scale };
      copy.posX = Math.round((copy.posX + 0.5) / 0.05) * 0.05;
      copy.posZ = Math.round((copy.posZ + 0.5) / 0.05) * 0.05;
      if (state.isSample) state.isSample = false; // User customized sample -> unlock recalculation
      state.furnitureItems.push(copy);
      this.recalculateEstimate();
      this.saveState();
      notify();
      return copy;
    },

    deleteFurniture(id) {
      const idx = state.furnitureItems.findIndex(f => f.id === id);
      if (idx !== -1) {
        if (state.isSample) state.isSample = false; // User customized sample -> unlock recalculation
        state.furnitureItems.splice(idx, 1);
        this.recalculateEstimate();
        this.saveState();
        notify();
        return true;
      }
      return false;
    },

    addFurnitureFromCatalog(catId, roomId = 'rm_great_room', customPos = null) {
      const catalogList = (state.catalog && state.catalog.length > 0) ? state.catalog : (defaultState && defaultState.catalog) || [];
      const catItem = catalogList.find(c => c.id === catId);
      if (!catItem) return null;

      const room = this.getRoomById(roomId) || (state.rooms && state.rooms.length > 0 ? state.rooms[0] : null);
      const targetRoomId = room ? room.id : 'rm_default';
      const posX = customPos && typeof customPos.x === 'number'
        ? customPos.x
        : (room && room.bounds ? (room.bounds.minX + room.bounds.maxX) / 2 : 0);
      const posZ = customPos && typeof customPos.z === 'number'
        ? customPos.z
        : (room && room.bounds ? (room.bounds.minZ + room.bounds.maxZ) / 2 : 0);

      const activeFloor = (global.NexoraBuilder && global.NexoraBuilder.getActiveFloor) ? global.NexoraBuilder.getActiveFloor() : null;
      const floorIdx = activeFloor ? (activeFloor.index || 1) : 1;
      const floorId = activeFloor ? (activeFloor.id || `floor_${floorIdx}`) : 'floor_1';
      const floorElev = activeFloor ? (activeFloor.elevation || 0.0) : 0.0;

      const pInfo = this.getPriceItem(catItem.id);
      const itemPrice = (pInfo && !pInfo.missing) ? pInfo.priceKzt : (catItem.price || 0);
      const itemStatus = (pInfo && !pInfo.missing) ? pInfo.status : 'цена не найдена';
      const itemMissing = !pInfo || pInfo.missing;
      const itemUpdatedAt = pInfo ? pInfo.updatedAt : null;

      const newItem = {
        id: `furn_${catItem.meshType}_${Date.now()}`,
        name: catItem.name,
        category: catItem.category,
        roomId: targetRoomId,
        floor: floorIdx,
        'этаж': floorIdx,
        floorId: floorId,
        brand: catItem.brand,
        meshType: catItem.meshType,
        posX: Math.round(posX * 100) / 100,
        posY: Math.round((floorElev + 0.16) * 100) / 100,
        posZ: Math.round(posZ * 100) / 100,
        rotY: 0,
        w: catItem.w,
        h: catItem.h,
        d: catItem.d,
        price: itemPrice,
        priceStatus: itemStatus,
        priceMissing: itemMissing,
        priceUpdatedAt: itemUpdatedAt,
        qty: 1,
        color: catItem.color,
        materials: catItem.materials,
        dims: catItem.dims
      };

      if (state.isSample) state.isSample = false; // User customized sample -> unlock recalculation
      state.furnitureItems.push(newItem);
      this.recalculateEstimate();
      this.saveState();
      notify();
      return newItem;
    },

    recalculateEstimate() {
      if (!state.estimate) state.estimate = { summary: {}, breakdown: [] };
      if (!state.estimate.summary) state.estimate.summary = {};
      // Furniture pricing sourced from prices.json by item.id
      let furnSum = 0;
      (state.furnitureItems || []).forEach(f => {
        const pInfo = this.getPriceItem(f.id) || (f.meshType ? this.getPriceItem(f.meshType) : null);
        if (pInfo && !pInfo.missing) {
          f.price = pInfo.priceKzt;
          f.priceStatus = pInfo.status;
          f.priceMissing = false;
          f.priceUpdatedAt = pInfo.updatedAt;
        } else {
          f.price = (typeof f.price === 'number') ? f.price : ((legacyFallbackPrices && legacyFallbackPrices[f.id]) || 0);
          f.priceMissing = true;
          f.priceStatus = 'цена не найдена';
        }
        furnSum += (f.price || 0) * (f.qty || 1);
      });
      state.estimate.summary.furnitureAppliances = furnSum;

      // Dynamic calculation of materials/finishing from unified objects list
      let objectsFinishingSum = 0;
      let objectsConstructionSum = 0;
      // Dynamic calculation for user-drawn walls (masonry & partitions)
      if (state.walls && state.walls.length > 0) {
        state.walls.forEach(w => {
          const len = (typeof w.x1 === 'number' && typeof w.x2 === 'number')
            ? Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
            : (w.length || w.width || 1.0);
          const h = w.height || 3.0;
          const area = len * h;
          const pMat = this.getPriceItem(w.materialId || 'mat_brick_loft_red') || this.getPriceItem('mat_concrete');
          const unitP = pMat && !pMat.missing ? pMat.priceKzt : 21000;
          objectsConstructionSum += Math.round(area * unitP);
        });
      }

      if (state.objects && state.objects.length > 0) {
        state.objects.forEach(obj => {
          if (!obj.finishCost && !obj.material && !obj.pricePerM2) return;
          const type = (obj.type || obj['тип'] || '').toLowerCase();
          const w = obj.width || obj['ширина'] || 1.0;
          const h = obj.height || obj['высота'] || 1.0;
          const d = obj.thickness || obj['толщина'] || obj.length || obj['длина'] || 0.2;
          
          let area = 0;
          if (type.includes('wall') || type.includes('стена')) {
            area = w * h * 2; // both sides
          } else if (type.includes('floor') || type.includes('пол') || type.includes('slab') || type.includes('перекрытие')) {
            area = w * d;
          } else if (type.includes('column') || type.includes('колонна')) {
            area = 2 * (w + d) * h;
          } else {
            area = 2 * (w*h + w*d + h*d);
          }

          const matKey = obj.materialId || obj.material || obj.id;
          const pMat = this.getPriceItem(matKey);
          let unitP = 0;
          if (pMat && !pMat.missing) {
            unitP = pMat.priceKzt;
            obj.pricePerM2 = unitP;
            obj.priceStatus = pMat.status;
            obj.priceMissing = false;
          } else {
            unitP = obj.pricePerM2 || (legacyFallbackPrices && legacyFallbackPrices[matKey]) || 0;
            obj.priceMissing = true;
            obj.priceStatus = 'цена не найдена';
          }
          const cost = obj.finishCost || Math.round(area * unitP);
          objectsFinishingSum += cost;
        });
      }

      // Openings (doors, windows, vitrages, glass)
      const defaultVillaOpeningIds = new Set([
        'op_door_main', 'op_door_bed', 'op_door_bath', 'op_arch_hall',
        'op_win_south_1', 'op_win_south_2', 'op_win_south_3',
        'op_win_bed', 'op_win_bath'
      ]);
      let userOpeningsSum = 0;
      if (state.openings && state.openings.length > 0) {
        state.openings.forEach(op => {
          const area = (op.w || 1.0) * (op.h || 1.0);
          const pOp = this.getPriceItem(op.id) ||
                      (op.openingType ? this.getPriceItem(op.openingType) : null) ||
                      this.getPriceItem(op.type === 'door' ? 'door_generic' : 'window_generic');
          if (pOp && !pOp.missing) {
            op.price = (pOp.unit === 'м²' || pOp.unit === 'м2') ? Math.round(area * pOp.priceKzt) : pOp.priceKzt;
            op.priceStatus = pOp.status;
            op.priceMissing = false;
          } else {
            // Fallback for custom glazing positions: status strictly 'ориентировочно'
            let fallbackP = 0;
            if (op.openingType === 'vitrage' || op.openingType === 'glass_wall') fallbackP = Math.round(area * 75000);
            else if (op.openingType === 'panoramic_window') fallbackP = Math.round(area * 65000);
            else if (op.openingType === 'glass_door') fallbackP = 95000;
            else fallbackP = (typeof op.price === 'number') ? op.price : ((legacyFallbackPrices && legacyFallbackPrices[op.id]) || (op.type === 'door' ? 180000 : 120000));

            op.price = fallbackP;
            op.priceMissing = true;
            op.priceStatus = 'ориентировочно';
          }

          if (!defaultVillaOpeningIds.has(op.id)) {
            userOpeningsSum += (op.price || 0);
          }
        });
      }
      objectsConstructionSum += userOpeningsSum;

      // If empty custom project, use exact dynamic objects sum
      // Stage 5a: Only recognize sample by explicit isSample === true (not by id substring)
      const isSampleProject = !!(state.isSample === true);
      const isDefaultVilla = !isSampleProject && state.projectMeta && state.projectMeta.totalArea === 108.0 && state.rooms && state.rooms.some(r => r.id === 'rm_great_room');
      const isEmptyProject = !isDefaultVilla && (!state.objects || state.objects.length === 0) && (!state.furnitureItems || state.furnitureItems.length === 0) && (!state.walls || state.walls.length === 0);
      
      const baseConstr = isDefaultVilla ? 28500000 : (isSampleProject ? (state.estimate.summary.constructionMaterials || 0) : 0);
      const constr = (isDefaultVilla || isSampleProject) ? (baseConstr + objectsConstructionSum) : (isEmptyProject ? 0 : objectsConstructionSum);
      const finish = (isDefaultVilla || isSampleProject) ? (state.estimate.summary.interiorFinishing || 0) : (isEmptyProject ? 0 : objectsFinishingSum);
      const eng = (isDefaultVilla || isSampleProject) ? (state.estimate.summary.engineeringInstall || 0) : 0;
      const light = (isDefaultVilla || isSampleProject) ? (state.estimate.summary.lightingDecor || 0) : 0;
      
      state.estimate.summary.constructionMaterials = constr;
      state.estimate.summary.interiorFinishing = finish;
      state.estimate.summary.totalFurnitureAndEquipment = furnSum + light + eng;
      state.estimate.summary.grandTotal = isEmptyProject ? 0 : ((constr + finish + furnSum + eng + light) || (isSampleProject && state.estimate.total ? state.estimate.total : 0));

      const total = state.estimate.summary.grandTotal;
      if (state.estimate.breakdown && state.estimate.breakdown.length >= 5) {
        state.estimate.breakdown[0].sum = constr;
        state.estimate.breakdown[0].percent = total > 0 ? Math.round((constr / total) * 100) : 0;

        state.estimate.breakdown[1].sum = finish;
        state.estimate.breakdown[1].percent = total > 0 ? Math.round((finish / total) * 100) : 0;

        state.estimate.breakdown[2].sum = furnSum;
        state.estimate.breakdown[2].percent = total > 0 ? Math.round((furnSum / total) * 100) : 0;

        state.estimate.breakdown[3].sum = eng;
        state.estimate.breakdown[3].percent = total > 0 ? Math.round((eng / total) * 100) : 0;

        state.estimate.breakdown[4].sum = light;
        state.estimate.breakdown[4].percent = total > 0 ? Math.round((light / total) * 100) : 0;
      }
      if (typeof window !== 'undefined' && window.updateAllEstimateDisplays) {
        window.updateAllEstimateDisplays();
      }
      notify();
      return state.estimate;
    },

    getGrandEstimateTotal() {
      return state.estimate.summary;
    },

    exportEstimateCSV() {
      const rows = [
        ['№', 'Наименование позиции', 'Категория', 'Помещение / Раздел', 'Кол-во', 'Цена (₸)', 'Сумма (₸)', 'Статус цены']
      ];

      state.estimate.breakdown.forEach((b, i) => {
        rows.push([i + 1, `"${b.category}"`, 'Раздел сметы', 'Вся вилла', '1 компл', b.sum, b.sum, 'ориентировочно']);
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
          f.price * (f.qty || 1),
          f.priceStatus || (f.priceMissing ? 'цена не найдена' : 'ориентировочно')
        ]);
      });

      rows.push([]);
      rows.push(['', 'СТРОИТЕЛЬНО-МОНТАЖНЫЕ РАБОТЫ', '', '', '', '', state.estimate.summary.constructionMaterials, 'ориентировочно']);
      rows.push(['', 'ЧИСТОВАЯ ОТДЕЛКА', '', '', '', '', state.estimate.summary.interiorFinishing, 'ориентировочно']);
      rows.push(['', 'МЕБЕЛЬ И САНТЕХНИКА', '', '', '', '', state.estimate.summary.furnitureAppliances, 'ориентировочно']);
      rows.push(['', 'ИНЖЕНЕРНЫЕ СИСТЕМЫ', '', '', '', '', state.estimate.summary.engineeringInstall, 'ориентировочно']);
      rows.push(['', 'ОСВЕЩЕНИЕ', '', '', '', '', state.estimate.summary.lightingDecor, 'ориентировочно']);
      rows.push(['', 'ИТОГОВАЯ СМЕТА ПРОЕКТА', '', '', '', '', state.estimate.summary.grandTotal, 'ориентировочно']);
      rows.push([]);
      rows.push(['', '* Цены справочные, уточняйте у поставщика', '', '', '', '', '', '']);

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

    normalizeProjectFurnitureNames(proj) {
      if (!proj || typeof proj !== 'object') return proj;
      const cat = (state && Array.isArray(state.catalog) && state.catalog.length > 0)
        ? state.catalog
        : ((typeof defaultCatalog !== 'undefined') ? defaultCatalog : []);
      const catMap = new Map();
      cat.forEach(c => {
        if (!c || !c.id) return;
        catMap.set(c.id, c);
        const clean = c.id.replace(/^furn_/, '');
        catMap.set(clean, c);
        catMap.set('furn_' + clean, c);
      });

      if (Array.isArray(proj.furnitureItems)) {
        proj.furnitureItems.forEach(item => {
          if (!item) return;
          const lookupId = item.catalogId || item.id;
          const match = catMap.get(lookupId) || (lookupId ? catMap.get(lookupId.replace(/^furn_/, '')) : null);
          if (match) {
            if (match.name) item.name = match.name;
            if (match.brand) item.brand = match.brand;
          }
        });
      }

      if (Array.isArray(proj.objects)) {
        proj.objects.forEach(obj => {
          if (!obj) return;
          const lookupId = obj.catalogId || obj.id;
          const match = catMap.get(lookupId) || (lookupId ? catMap.get(lookupId.replace(/^furn_/, '')) : null);
          if (match) {
            if (match.name) {
              obj.name = match.name;
              if (obj.title) obj.title = match.name;
            }
            if (match.brand) obj.brand = match.brand;
          }
        });
      }

      return proj;
    },

    setState(newState) {
      if (newState && typeof newState === 'object') {
        state = this.normalizeProjectFurnitureNames(newState);
        // Gracefully ignore/remove legacy roof property if present in imported or older state
        if (state.roof) {
          delete state.roof;
        }
        if (!state.objects) state.objects = [];
        this.syncCollectionsToObjects();
        this.syncObjectsToCollections();
        this.recalculateEstimate();
        this.saveState();
        notify();
        return true;
      }
      return false;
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

  // Auto-load prices.json synchronously in Node.js test environment if available
  if (typeof require !== 'undefined' && (typeof window === 'undefined' || !window.document)) {
    try {
      const _fs = require('fs');
      const _path = require('path');
      const _pPath = _path.join(__dirname, 'prices.json');
      if (_fs.existsSync(_pPath)) {
        NexoraStore.loadPrices(JSON.parse(_fs.readFileSync(_pPath, 'utf8')));
      }
    } catch(e) {}
  }

  global.NexoraStore = NexoraStore;
  if (typeof module !== "undefined" && module.exports) module.exports = NexoraStore;
})(typeof window !== "undefined" ? window : (typeof global !== "undefined" ? global : this));
