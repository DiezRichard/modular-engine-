const DB_NAME = 'voxel_engine_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
export const DRAFT_ID = '__autosave_draft__';

/**
 * Base de datos local en el navegador (IndexedDB) para guardar, listar y cargar proyectos voxel JSON.
 */
export class VoxelProjectDB {
  constructor() {
    /** @type {IDBDatabase|null} */
    this._db = null;
  }

  /**
   * Abre (o inicializa) la base de datos IndexedDB.
   * @returns {Promise<IDBDatabase>}
   */
  async open() {
    if (this._db) return this._db;
    if (typeof indexedDB === 'undefined') {
      throw new Error('IndexedDB is unavailable in this environment.');
    }

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };

      request.onsuccess = () => {
        this._db = request.result;
        resolve(this._db);
      };

      request.onerror = () => {
        reject(request.error || new Error('Failed to open IndexedDB.'));
      };
    });
  }

  /**
   * Lista todos los proyectos guardados ordenados (borrador activo primero si existe, luego más recientes).
   * @param {object} [options]
   * @param {boolean} [options.includeDraft=true] Si `false`, omite el borrador temporal de autoguardado.
   * @returns {Promise<Array<object>>}
   */
  async list({ includeDraft = true } = {}) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        let items = Array.isArray(req.result) ? req.result : [];
        if (!includeDraft) {
          items = items.filter((item) => !item.isDraft && item.id !== DRAFT_ID);
        }
        items.sort((a, b) => {
          if (Boolean(a.isDraft) !== Boolean(b.isDraft)) {
            return a.isDraft ? -1 : 1;
          }
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        });
        resolve(items);
      };
      req.onerror = () => reject(req.error || new Error('Failed to list projects.'));
    });
  }

  /**
   * Obtiene un proyecto guardado por su `id`.
   * @param {string} id
   * @returns {Promise<object|null>}
   */
  async get(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('Failed to read project.'));
    });
  }

  /**
   * Guarda o actualiza un proyecto voxel completo en IndexedDB.
   * @param {object} projectRecord
   * @returns {Promise<object>}
   */
  async save(projectRecord) {
    const db = await this.open();
    const now = Date.now();
    const json = structuredClone(projectRecord.json || {});
    const sprites = Array.isArray(json.sprites) ? json.sprites : [];
    let voxelCount = 0;
    for (const frame of sprites) {
      for (const layer of frame || []) {
        for (let i = 0; i < layer.length; i++) {
          if (layer[i]) voxelCount++;
        }
      }
    }

    const tag = String(projectRecord.tag ?? json.tag ?? '').trim();
    const record = {
      id: projectRecord.id || `proj_${now}`,
      name: String(projectRecord.name || json.id || 'Untitled Project').trim() || 'Untitled Project',
      tag,
      isDraft: Boolean(projectRecord.isDraft),
      sourceId: projectRecord.sourceId || null,
      createdAt: projectRecord.createdAt || now,
      updatedAt: now,
      gridSize: Number(json.gridSize) || 24,
      frameCount: sprites.length,
      voxelCount,
      json,
    };

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error || new Error('Failed to save project.'));
    });
  }

  /**
   * Guarda el borrador temporal de autoguardado del editor en IndexedDB.
   * @param {object} projectJson
   * @returns {Promise<object>}
   */
  async saveDraft(projectJson) {
    return this.save({
      id: DRAFT_ID,
      name: projectJson.name || projectJson.id || 'Unsaved Draft',
      isDraft: true,
      sourceId: projectJson.id || null,
      json: projectJson,
    });
  }

  /**
   * Recupera el último borrador temporal de autoguardado si existe.
   * @returns {Promise<object|null>}
   */
  async getDraft() {
    return this.get(DRAFT_ID);
  }

  /**
   * Elimina el borrador temporal de autoguardado.
   * @returns {Promise<void>}
   */
  async clearDraft() {
    return this.remove(DRAFT_ID);
  }

  /**
   * Elimina un proyecto guardado por `id`.
   * @param {string} id
   * @returns {Promise<void>}
   */
  async remove(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error('Failed to delete project.'));
    });
  }
}
