/**
 * NEXORA HOME — Project Manager & IndexedDB Storage
 * Manages multiple projects, empty builder canvas, templates, and floor plan underlays.
 */
(function(global) {
  'use strict';

  const DB_NAME = 'nexora_home_db';
  const DB_VERSION = 1;
  const STORE_PROJECTS = 'projects';
  const STORE_UNDERLAYS = 'underlays';

  let dbInstance = null;

  function openDB() {
    return new Promise((resolve, reject) => {
      if (dbInstance) return resolve(dbInstance);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          const pStore = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
          pStore.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_UNDERLAYS)) {
          db.createObjectStore(STORE_UNDERLAYS, { keyPath: 'projectId' });
        }
      };
      req.onsuccess = (e) => {
        dbInstance = e.target.result;
        resolve(dbInstance);
      };
      req.onerror = (e) => {
        console.warn('IndexedDB open error:', e);
        reject(e);
      };
    });
  }

  // --- TEMPLATES ---
  function getEmptyProjectTemplate(name = 'Новый проект (с нуля)') {
    return {
      id: `proj_empty_${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      projectMeta: {
        name: name,
        type: 'Индивидуальный проект',
        totalArea: 0.0,
        livingArea: 0.0,
        floorsCount: 1,
        ceilingHeight: 3.0,
        bedroomsCount: 0,
        bathroomsCount: 0,
        currency: '₸',
        version: '7.0'
      },
      floors: [
        { id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0.0, height: 3.0, visible: true, active: true }
      ],
      walls: [],
      wallNodes: [],
      rooms: [],
      openings: [],
      furnitureItems: [],
      catalog: global.NexoraStore ? global.NexoraStore.getState().catalog : [],
      materials: global.NexoraStore ? global.NexoraStore.getState().materials : {},
      estimate: {
        breakdown: [
          { category: 'Строительные и кладочные материалы', sum: 0, percent: 0, desc: 'Газоблок, монолитный пояс, перегородки' },
          { category: 'Чистовая отделка и напольные покрытия', sum: 0, percent: 0, desc: 'PBR керамогранит, паркет, штукатурка' },
          { category: 'Мебель и сантехническое оборудование', sum: 0, percent: 0, desc: 'Корпусная и мягкая мебель' },
          { category: 'Инженерные системы и коммуникации', sum: 0, percent: 0, desc: 'Отопление, вентиляция, электрика' },
          { category: 'Дизайнерское освещение и декор', sum: 0, percent: 0, desc: 'Трековые споты, бра, рейки' }
        ],
        summary: {
          constructionMaterials: 0,
          interiorFinishing: 0,
          furnitureAppliances: 0,
          engineeringInstall: 0,
          lightingDecor: 0,
          totalFurnitureAndEquipment: 0,
          grandTotal: 0
        }
      }
    };
  }

  function getLoft75Template() {
    const proj = getEmptyProjectTemplate('Городской лофт 75&nbsp;м²');
    proj.id = `proj_loft_${Date.now()}`;
    proj.projectMeta.totalArea = 75.0;
    proj.projectMeta.livingArea = 63.0;
    proj.projectMeta.type = 'Городской двухуровневый лофт 75&nbsp;м²';
    proj.rooms = [
      {
        id: 'rm_loft_open',
        name: 'Студия-гостиная',
        code: '101',
        num: '101',
        type: 'living',
        floorId: 'floor_1',
        points: [
          { x: -4.5, z: -3.5 },
          { x: 4.5, z: -3.5 },
          { x: 4.5, z: 3.5 },
          { x: -4.5, z: 3.5 }
        ],
        w: 9000,
        d: 7000,
        area: 63.0,
        floorMatId: 'concrete',
        ceilingMatId: 'matte_paint',
        skirtingMatId: 'black_metal',
        bounds: { minX: -4.5, maxX: 4.5, minZ: -3.5, maxZ: 3.5 }
      },
      {
        id: 'rm_loft_bath',
        name: 'Санузел',
        code: '102',
        num: '102',
        type: 'bath',
        floorId: 'floor_1',
        points: [
          { x: 1.5, z: 1.0 },
          { x: 4.5, z: 1.0 },
          { x: 4.5, z: 3.5 },
          { x: 1.5, z: 3.5 }
        ],
        w: 3000,
        d: 2500,
        area: 12.0,
        floorMatId: 'marble',
        ceilingMatId: 'matte_paint',
        skirtingMatId: 'black_metal',
        bounds: { minX: 1.5, maxX: 4.5, minZ: 1.0, maxZ: 3.5 }
      }
    ];
    return proj;
  }

  const NexoraProjectsDB = {
    async init() {
      await openDB();
      // Ensure default Villa 108 exists in db
      const existing = await this.listProjects();
      if (existing.length === 0 && global.NexoraStore) {
        const defaultProj = JSON.parse(JSON.stringify(global.NexoraStore.getState()));
        defaultProj.id = 'proj_villa_108';
        defaultProj.createdAt = new Date().toISOString();
        defaultProj.updatedAt = new Date().toISOString();
        // Add floors metadata if missing
        if (!defaultProj.floors) {
          defaultProj.floors = [
            { id: 'floor_1', index: 1, name: '1-й этаж', elevation: 0.0, height: 3.0, visible: true, active: true }
          ];
        }
        await this.saveProject(defaultProj);
      }
    },

    async listProjects() {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const store = tx.objectStore(STORE_PROJECTS);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = (e) => reject(e);
      });
    },

    async getProject(id) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const store = tx.objectStore(STORE_PROJECTS);
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = (e) => reject(e);
      });
    },

    async saveProject(proj) {
      if (!proj || !proj.id) return false;
      proj.updatedAt = new Date().toISOString();
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        const store = tx.objectStore(STORE_PROJECTS);
        const req = store.put(proj);
        req.onsuccess = () => resolve(true);
        req.onerror = (e) => reject(e);
      });
    },

    async deleteProject(id) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction([STORE_PROJECTS, STORE_UNDERLAYS], 'readwrite');
        tx.objectStore(STORE_PROJECTS).delete(id);
        tx.objectStore(STORE_UNDERLAYS).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = (e) => reject(e);
      });
    },

    async duplicateProject(id) {
      const orig = await this.getProject(id);
      if (!orig) return null;
      const copy = JSON.parse(JSON.stringify(orig));
      copy.id = `proj_${Date.now()}`;
      copy.createdAt = new Date().toISOString();
      copy.updatedAt = new Date().toISOString();
      copy.projectMeta.name = `${orig.projectMeta.name} (Копия)`;
      await this.saveProject(copy);
      return copy;
    },

    async renameProject(id, newName) {
      const proj = await this.getProject(id);
      if (!proj) return false;
      proj.projectMeta.name = newName;
      await this.saveProject(proj);
      return true;
    },

    // --- UNDERLAY IMAGE IN INDEXEDDB ---
    async getUnderlay(projectId) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_UNDERLAYS, 'readonly');
        const req = tx.objectStore(STORE_UNDERLAYS).get(projectId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = (e) => reject(e);
      });
    },

    async saveUnderlay(projectId, data) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_UNDERLAYS, 'readwrite');
        const req = tx.objectStore(STORE_UNDERLAYS).put({
          projectId: projectId,
          ...data,
          updatedAt: new Date().toISOString()
        });
        req.onsuccess = () => resolve(true);
        req.onerror = (e) => reject(e);
      });
    },

    async deleteUnderlay(projectId) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_UNDERLAYS, 'readwrite');
        const req = tx.objectStore(STORE_UNDERLAYS).delete(projectId);
        req.onsuccess = () => resolve(true);
        req.onerror = (e) => reject(e);
      });
    },

    getEmptyProjectTemplate,
    getLoft75Template
  };

  global.NexoraProjectsDB = NexoraProjectsDB;
})(window);
