import { RADIAN } from './constants.js';
import {
  computeRotationMatrixXYZ,
  intersectRayTriangle,
  invertMatrix4,
  lookAt,
  matrixMultiply,
  multiplyMatrices,
  toWorldView,
  transformDirMatrix4,
  transformPointMatrix4,
  unprojectScreenRay,
} from './math.js';

/**
 * Nodo base del grafo de escena (análogo a THREE.Object3D).
 */
export class Object3D {
  /**
   * @param {string} [name=''] Nombre identificador del nodo.
   */
  constructor(name = '') {
    /** @type {string} */
    this.name = name;
    /** @type {{ x: number, y: number, z: number }} */
    this.position = { x: 0, y: 0, z: 0 };
    /** @type {{ x: number, y: number, z: number }} */
    this.rotation = { x: 0, y: 0, z: 0 };
    /** @type {number} */
    this.scale = 1;
    /** @type {boolean} */
    this.visible = true;
    /** @type {boolean} */
    this.castShadow = true;
    /** @type {Object3D|null} */
    this.parent = null;
    /** @type {Object3D[]} */
    this.children = [];
    /** @type {number[][]|null} */
    this.matrixWorld = null;
  }

  /**
   * Agrega uno o más nodos hijos a este objeto.
   * @param {...(Object3D|object)} objects
   * @returns {this}
   */
  add(...objects) {
    for (const obj of objects) {
      if (!obj || obj === this) continue;
      if (obj.parent && typeof obj.parent.remove === 'function') {
        obj.parent.remove(obj);
      }
      obj.parent = this;
      this.children.push(obj);
    }
    return this;
  }

  /**
   * Remueve uno o más nodos hijos de este objeto.
   * @param {...(Object3D|object)} objects
   * @returns {this}
   */
  remove(...objects) {
    for (const obj of objects) {
      const idx = this.children.indexOf(obj);
      if (idx !== -1) {
        this.children.splice(idx, 1);
        if (obj.parent === this) {
          obj.parent = null;
        }
      }
    }
    return this;
  }

  /**
   * Elimina todos los hijos directos del nodo.
   * @returns {this}
   */
  clear() {
    for (const child of this.children) {
      if (child && child.parent === this) {
        child.parent = null;
      }
    }
    this.children.length = 0;
    return this;
  }

  /**
   * Recorre este nodo y toda su jerarquía descendiente.
   * @param {(node: Object3D|object) => void} callback
   */
  traverse(callback) {
    callback(this);
    for (const child of this.children) {
      if (child && typeof child.traverse === 'function') {
        child.traverse(callback);
      } else if (child) {
        callback(child);
      }
    }
  }

  /**
   * Calcula la matriz local 4x4 (TRS) de un nodo u objeto mesh.
   * @param {Object3D|object} node
   * @returns {number[][]}
   */
  static computeLocalMatrix(node) {
    const pos = node.position || { x: 0, y: 0, z: 0 };
    const rot = node.rotation || { x: 0, y: 0, z: 0 };
    const s = typeof node.scale === 'number' ? node.scale : 1;

    const rotationMatrix = computeRotationMatrixXYZ(rot.x || 0, rot.y || 0, rot.z || 0);
    const scaleMatrix = [
      [s, 0, 0, 0],
      [0, s, 0, 0],
      [0, 0, s, 0],
      [0, 0, 0, 1],
    ];
    const translationMatrix = [
      [1, 0, 0, pos.x || 0],
      [0, 1, 0, pos.y || 0],
      [0, 0, 1, pos.z || 0],
      [0, 0, 0, 1],
    ];
    return multiplyMatrices(translationMatrix, rotationMatrix, scaleMatrix);
  }

  /**
   * Actualiza recursivamente la matriz de transformación mundial (`matrixWorld`).
   * @param {number[][]|null} [parentMatrix=null]
   */
  updateMatrixWorld(parentMatrix = null) {
    const local = Object3D.computeLocalMatrix(this);
    this.matrixWorld = parentMatrix ? matrixMultiply(parentMatrix, local) : local;

    for (const child of this.children) {
      if (!child) continue;
      if (typeof child.updateMatrixWorld === 'function') {
        child.updateMatrixWorld(this.matrixWorld);
      } else {
        const childLocal = Object3D.computeLocalMatrix(child);
        child.modelMatrix = matrixMultiply(this.matrixWorld, childLocal);
      }
    }
  }
}

/**
 * Normaliza un color (`[r, g, b]`, hex numérico `0xffaa33` o string `'#ffaa33'`) a tupla `[r, g, b]` 0..1.
 * @param {number[]|number|string} [color=[1, 1, 1]]
 * @returns {[number, number, number]}
 */
export function normalizeColorRGB(color = [1, 1, 1]) {
  if (Array.isArray(color) && color.length >= 3) {
    return [Number(color[0]) || 0, Number(color[1]) || 0, Number(color[2]) || 0];
  }
  if (typeof color === 'number') {
    return [
      ((color >> 16) & 255) / 255,
      ((color >> 8) & 255) / 255,
      (color & 255) / 255,
    ];
  }
  if (typeof color === 'string') {
    const m = color.trim().match(/^#?([0-9a-f]{6})$/i);
    if (m) {
      const v = m[1];
      return [
        parseInt(v.substring(0, 2), 16) / 255,
        parseInt(v.substring(2, 4), 16) / 255,
        parseInt(v.substring(4, 6), 16) / 255,
      ];
    }
  }
  return [1, 1, 1];
}

/**
 * Fuente de luz puntual 3D (análogo a THREE.PointLight).
 * Puede añadirse directo a `Scene`, a un `Group`, o como hija de cualquier malla (`mesh.add(light)`).
 */
export class PointLight extends Object3D {
  /**
   * Acepta estilo Three.js posicional `new PointLight(0xffaa33, 1.5, 25, 2)` o un objeto de opciones.
   * @param {number[]|number|string|object} [colorOrOptions=[1, 1, 1]] Color o `{ color, intensity, distance, decay, name }`.
   * @param {number} [intensity=1.0] Multiplicador de brillo.
   * @param {number} [distance=0] Alcance máximo (`0` = alcance infinito con atenuación suave).
   * @param {number} [decay=2.0] Exponente de atenuación por distancia.
   */
  constructor(colorOrOptions = [1, 1, 1], intensity = 1.0, distance = 0, decay = 2.0) {
    const isOpts =
      colorOrOptions &&
      typeof colorOrOptions === 'object' &&
      !Array.isArray(colorOrOptions);

    super(isOpts && colorOrOptions.name ? colorOrOptions.name : 'PointLight');
    /** @type {boolean} */
    this.isPointLight = true;
    /** @type {boolean} */
    this.castShadow = false;

    if (isOpts) {
      /** @type {[number, number, number]} */
      this.color = normalizeColorRGB(colorOrOptions.color ?? [1, 1, 1]);
      /** @type {number} */
      this.intensity = colorOrOptions.intensity ?? 1.0;
      /** @type {number} */
      this.distance = colorOrOptions.distance ?? 0;
      /** @type {number} */
      this.decay = colorOrOptions.decay ?? 2.0;
      /** @type {{ enabled: boolean, frequency: number, intensity: number }|null} */
      this.glow = colorOrOptions.glow ? { ...colorOrOptions.glow } : null;
    } else {
      this.color = normalizeColorRGB(colorOrOptions);
      this.intensity = intensity;
      this.distance = distance;
      this.decay = decay;
      this.glow = null;
    }
    this._baseIntensity = this.intensity;
  }

  /**
   * Actualiza el color de la luz puntual aceptando `[r, g, b]`, `#rrggbb` o `0xrrggbb`.
   * @param {number[]|number|string} color
   */
  setColor(color) {
    this.color = normalizeColorRGB(color);
  }
}

/**
 * Agrupación lógica de mallas, luces y nodos (análogo a THREE.Group).
 */
export class Group extends Object3D {
  /**
   * @param {string} [name='Group']
   */
  constructor(name = 'Group') {
    super(name);
  }
}

/**
 * Contenedor principal de la escena 3D (análogo a THREE.Scene).
 */
export class Scene extends Object3D {
  /**
   * @param {object} [options]
   * @param {[number, number, number, number]} [options.background] Color RGBA de fondo `[r, g, b, a]` en rango 0..1.
   */
  constructor(options = {}) {
    super('Scene');
    /** @type {[number, number, number, number]|null} */
    this.background = options.background ?? null;
  }

  /**
   * Recorre la jerarquía y devuelve mallas renderizables y luces puntuales con sus matrices/posiciones mundiales.
   * @returns {{ renderables: object[], pointLights: Array<{ light: PointLight, worldPosition: [number, number, number] }> }}
   */
  collectSceneData() {
    const renderables = [];
    const pointLights = [];

    const visit = (node, parentMatrix, parentVisible) => {
      if (!node) return;
      const isVisible = parentVisible && node.visible !== false;
      if (!isVisible) return;

      const local = Object3D.computeLocalMatrix(node);
      const world = parentMatrix ? matrixMultiply(parentMatrix, local) : local;

      if (node.vertexBuffer && node.indexBuffer && node.vertexCount > 0) {
        node.modelMatrix = world;
        renderables.push(node);
      }

      if (node.isPointLight) {
        pointLights.push({
          light: node,
          worldPosition: [world[0][3], world[1][3], world[2][3]],
        });
      }

      if (Array.isArray(node.children)) {
        for (const child of node.children) {
          visit(child, world, isVisible);
        }
      }
    };

    visit(this, null, true);
    return { renderables, pointLights };
  }

  /**
   * Recolecta las mallas visibles renderizables de la escena con su `modelMatrix` mundial actualizada.
   * @returns {object[]}
   */
  collectRenderables() {
    return this.collectSceneData().renderables;
  }
}

/**
 * Cámara de perspectiva 3D (análogo a THREE.PerspectiveCamera).
 */
export class PerspectiveCamera {
  /**
   * @param {number} [fov=52] Campo de visión vertical en grados.
   * @param {number} [aspect=1] Relación de aspecto ancho/alto.
   * @param {number} [near=0.5] Plano cercano de recorte.
   * @param {number} [far=1000] Plano lejano de recorte.
   */
  constructor(fov = 52, aspect = 1, near = 0.5, far = 1000) {
    /** @type {number} */
    this.fov = fov;
    /** @type {number} */
    this.aspect = Math.max(0.01, aspect);
    /** @type {number} */
    this.near = near;
    /** @type {number} */
    this.far = far;
    /** @type {{ x: number, y: number, z: number }} */
    this.position = { x: 0, y: 12, z: 26 };
    /** @type {{ x: number, y: number, z: number }} */
    this.target = { x: 0, y: 4, z: 0 };
    /** @type {{ x: number, y: number, z: number }} */
    this.up = { x: 0, y: 1, z: 0 };
    /** @type {number[][]} */
    this.projectionMatrix = [];
    /** @type {number[][]} */
    this.viewMatrix = [];
    /** @type {boolean} */
    this.dirty = true;

    this.updateProjectionMatrix();
    this.updateViewMatrix();
  }

  /**
   * Recalcula la matriz de proyección según `fov`, `aspect`, `near` y `far`.
   * @returns {number[][]}
   */
  updateProjectionMatrix() {
    const fVal = 1 / Math.tan((this.fov / 2) * RADIAN);
    const aspect = Math.max(0.01, this.aspect);
    this.projectionMatrix = [
      [fVal / aspect, 0, 0, 0],
      [0, fVal, 0, 0],
      [
        0,
        0,
        (this.far + this.near) / (this.near - this.far),
        (2 * this.far * this.near) / (this.near - this.far),
      ],
      [0, 0, -1, 0],
    ];
    return this.projectionMatrix;
  }

  /**
   * Orienta la cámara hacia un punto objetivo en el espacio 3D.
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @returns {this}
   */
  lookAt(x, y, z) {
    this.target = { x, y, z };
    this.dirty = true;
    return this.updateViewMatrix();
  }

  /**
   * Posiciona la cámara en coordenadas esféricas alrededor de `target`.
   * @param {object} params
   * @param {number} params.yaw Ángulo horizontal en radianes.
   * @param {number} params.pitch Ángulo vertical en radianes.
   * @param {number} params.distance Distancia al objetivo.
   * @param {{ x: number, y: number, z: number }} [params.target] Nuevo objetivo opcional.
   * @returns {this}
   */
  setOrbit({ yaw, pitch, distance, target }) {
    if (target) {
      this.target = { x: target.x, y: target.y, z: target.z };
    }
    const clampedPitch = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, pitch));
    const cosP = Math.cos(clampedPitch);
    const sinP = Math.sin(clampedPitch);
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    this.position = {
      x: this.target.x + distance * cosP * sinY,
      y: this.target.y + distance * sinP,
      z: this.target.z + distance * cosP * cosY,
    };
    this.dirty = true;
    return this.updateViewMatrix();
  }

  /**
   * Recalcula la matriz de vista 4x4 a partir de `position`, `target` y `up`.
   * @returns {number[][]}
   */
  updateViewMatrix() {
    this.viewMatrix = lookAt(
      [this.position.x, this.position.y, this.position.z],
      [this.target.x, this.target.y, this.target.z],
      [this.up.x, this.up.y, this.up.z]
    );
    this.dirty = false;
    return this.viewMatrix;
  }
}

/**
 * Controles orbitales interactivos por mouse, rueda y gestos táctiles (análogo a OrbitControls).
 */
export class OrbitControls {
  /**
   * @param {PerspectiveCamera} camera Cámara a controlar.
   * @param {HTMLElement} domElement Canvas o elemento HTML receptor de eventos.
   * @param {object} [options]
   * @param {number} [options.yaw=0.62] Ángulo horizontal inicial en radianes.
   * @param {number} [options.pitch=0.34] Ángulo vertical inicial en radianes.
   * @param {number} [options.distance=28] Distancia inicial al objetivo.
   * @param {{ x: number, y: number, z: number }} [options.target] Punto objetivo inicial.
   * @param {boolean} [options.autoRotate=false] Rotación automática continua.
   * @param {number} [options.autoRotateSpeed=0.45] Velocidad de auto-rotación en rad/s.
   * @param {number} [options.minDistance=3] Distancia mínima de zoom.
   * @param {number} [options.maxDistance=260] Distancia máxima de zoom.
   * @param {number} [options.minPitch=-0.35] Elevación mínima en radianes.
   * @param {number} [options.maxPitch=Math.PI * 0.46] Elevación máxima en radianes.
   */
  constructor(camera, domElement, options = {}) {
    this.camera = camera;
    this.domElement = domElement;

    this.yaw = options.yaw ?? 0.62;
    this.pitch = options.pitch ?? 0.34;
    this.distance = options.distance ?? 28;
    this.target = options.target ? { ...options.target } : { ...camera.target };

    this.autoRotate = options.autoRotate ?? false;
    this.autoRotateSpeed = options.autoRotateSpeed ?? 0.45;
    this.minDistance = options.minDistance ?? 3;
    this.maxDistance = options.maxDistance ?? 260;
    this.minPitch = options.minPitch ?? -0.35;
    this.maxPitch = options.maxPitch ?? Math.PI * 0.46;

    this._defaultState = {
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.distance,
      target: { ...this.target },
    };

    this._isDragging = false;
    this._isPanning = false;
    this._lastX = 0;
    this._lastY = 0;
    this._lastPinchDist = null;

    this._bindEvents();
    this.update(0);
  }

  /**
   * Guarda el estado actual como punto de retorno para `reset()`.
   */
  saveState() {
    this._defaultState = {
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.distance,
      target: { ...this.target },
    };
  }

  /**
   * Restaura la cámara a la última vista guardada con `saveState()`.
   */
  reset() {
    this.yaw = this._defaultState.yaw;
    this.pitch = this._defaultState.pitch;
    this.distance = this._defaultState.distance;
    this.target = { ...this._defaultState.target };
    this.update(0);
  }

  /**
   * Encuadra un volumen delimitador (`center`, `radius`) automáticamente.
   * @param {{ center: { x: number, y: number, z: number }, radius: number }} bounds
   * @param {number} [padding=1.15]
   */
  frameBounds(bounds, padding = 1.15) {
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const fitDist = (bounds.radius / Math.sin(fovRad / 2)) * padding;
    this.yaw = 0.62;
    this.pitch = 0.34;
    this.distance = Math.max(6, fitDist);
    this.target = { ...bounds.center };
    this.saveState();
    this.update(0);
  }

  /**
   * Actualiza la cámara según el delta de tiempo (`dt` en segundos) y auto-rotación.
   * @param {number} [dt=0]
   */
  update(dt = 0) {
    if (this.autoRotate && dt > 0) {
      this.yaw += dt * this.autoRotateSpeed;
    }
    this.camera.setOrbit({
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.distance,
      target: this.target,
    });
  }

  _bindEvents() {
    this._onContextMenu = (e) => e.preventDefault();

    this._onPointerDown = (e) => {
      this._isDragging = true;
      this._isPanning = e.button === 2 || e.shiftKey;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this.domElement.setPointerCapture(e.pointerId);
    };

    this._onPointerMove = (e) => {
      if (!this._isDragging) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;

      if (this._isPanning) {
        const panSpeed = this.distance * 0.0018;
        const cosY = Math.cos(this.yaw);
        const sinY = Math.sin(this.yaw);
        this.target.x -= dx * cosY * panSpeed;
        this.target.z += dx * sinY * panSpeed;
        this.target.y += dy * panSpeed;
      } else {
        this.yaw -= dx * 0.0075;
        this.pitch = Math.max(this.minPitch, Math.min(this.maxPitch, this.pitch + dy * 0.0075));
      }
      this.update(0);
    };

    this._onPointerUp = (e) => {
      if (!this._isDragging) return;
      this._isDragging = false;
      this._isPanning = false;
      if (this.domElement.hasPointerCapture(e.pointerId)) {
        this.domElement.releasePointerCapture(e.pointerId);
      }
    };

    this._onWheel = (e) => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0011);
      this.distance = Math.max(this.minDistance, Math.min(this.maxDistance, this.distance * factor));
      this.update(0);
    };

    this._onTouchMove = (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        if (this._lastPinchDist !== null) {
          const scale = this._lastPinchDist / Math.max(1, dist);
          this.distance = Math.max(
            this.minDistance,
            Math.min(this.maxDistance, this.distance * scale)
          );
          this.update(0);
        }
        this._lastPinchDist = dist;
      }
    };

    this._onTouchEnd = () => {
      this._lastPinchDist = null;
    };

    this.domElement.addEventListener('contextmenu', this._onContextMenu);
    this.domElement.addEventListener('pointerdown', this._onPointerDown);
    this.domElement.addEventListener('pointermove', this._onPointerMove);
    this.domElement.addEventListener('pointerup', this._onPointerUp);
    this.domElement.addEventListener('pointercancel', this._onPointerUp);
    this.domElement.addEventListener('wheel', this._onWheel, { passive: false });
    this.domElement.addEventListener('touchmove', this._onTouchMove, { passive: true });
    this.domElement.addEventListener('touchend', this._onTouchEnd);
  }

  /**
   * Desvincula todos los listeners de eventos del elemento DOM.
   */
  dispose() {
    this.domElement.removeEventListener('contextmenu', this._onContextMenu);
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    this.domElement.removeEventListener('pointermove', this._onPointerMove);
    this.domElement.removeEventListener('pointerup', this._onPointerUp);
    this.domElement.removeEventListener('pointercancel', this._onPointerUp);
    this.domElement.removeEventListener('wheel', this._onWheel);
    this.domElement.removeEventListener('touchmove', this._onTouchMove);
    this.domElement.removeEventListener('touchend', this._onTouchEnd);
  }
}

/**
 * Lanzador de rayos para selección interactiva de mallas y voxels en pantalla (análogo a THREE.Raycaster).
 */
export class Raycaster {
  constructor() {
    /** @type {{ origin: [number, number, number], direction: [number, number, number] }} */
    this.ray = {
      origin: [0, 0, 0],
      direction: [0, 0, -1],
    };
  }

  /**
   * Configura el rayo mundial desde coordenadas normalizadas de pantalla `(-1..1)` y una `PerspectiveCamera`.
   * @param {{ x: number, y: number }} coords Coordenadas NDC (`x` e `y` en rango `-1..1`).
   * @param {PerspectiveCamera} camera Cámara activa.
   * @returns {this}
   */
  setFromCamera(coords, camera) {
    if (!camera) return this;
    if (!camera.projectionMatrix || camera.projectionMatrix.length === 0) {
      camera.updateProjectionMatrix();
    }
    if (camera.dirty || !camera.viewMatrix || camera.viewMatrix.length === 0) {
      camera.updateViewMatrix();
    }
    const ray = unprojectScreenRay(coords.x, coords.y, camera.projectionMatrix, camera.viewMatrix);
    if (ray) {
      this.ray = ray;
    }
    return this;
  }

  /**
   * Calcula todas las intersecciones del rayo con una malla (y opcionalmente sus hijos), ordenadas por distancia.
   * @param {object} object Malla u objeto `Object3D`.
   * @param {boolean} [recursive=false] Si `true`, evalúa también los nodos hijos.
   * @returns {Array<{ distance: number, point: [number, number, number], mesh: object, voxelKey: string|null, faceIndex: number }>}
   */
  intersectObject(object, recursive = false) {
    const hits = [];
    this._intersectNode(object, recursive, hits);
    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  /**
   * Calcula intersecciones contra un arreglo de mallas u objetos `Object3D`, ordenadas de más cercana a más lejana.
   * @param {Array<object>} objects
   * @param {boolean} [recursive=false]
   * @returns {Array<{ distance: number, point: [number, number, number], mesh: object, voxelKey: string|null, faceIndex: number }>}
   */
  intersectObjects(objects, recursive = false) {
    const hits = [];
    if (!Array.isArray(objects)) return hits;
    for (const obj of objects) {
      this._intersectNode(obj, recursive, hits);
    }
    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  _intersectNode(node, recursive, hits) {
    if (!node || node.visible === false) return;

    if (node.vertices && node.indices && node.indices.length >= 3) {
      const modelMat = node.modelMatrix || toWorldView(node);
      const invMat = invertMatrix4(modelMat);
      if (invMat) {
        const localOrig = transformPointMatrix4(this.ray.origin, invMat);
        const localDir = transformDirMatrix4(this.ray.direction, invMat);
        const verts = node.vertices;
        const indices = node.indices;
        const vertexVoxels = node.vertexVoxels || null;

        for (let i = 0; i < indices.length; i += 3) {
          const i0 = indices[i];
          const i1 = indices[i + 1];
          const i2 = indices[i + 2];
          const p0 = i0 * 3;
          const p1 = i1 * 3;
          const p2 = i2 * 3;

          const t = intersectRayTriangle(
            localOrig,
            localDir,
            verts[p0],
            verts[p0 + 1],
            verts[p0 + 2],
            verts[p1],
            verts[p1 + 1],
            verts[p1 + 2],
            verts[p2],
            verts[p2 + 1],
            verts[p2 + 2]
          );

          if (t !== null) {
            const point = [
              this.ray.origin[0] + this.ray.direction[0] * t,
              this.ray.origin[1] + this.ray.direction[1] * t,
              this.ray.origin[2] + this.ray.direction[2] * t,
            ];
            const localPoint = [
              localOrig[0] + localDir[0] * t,
              localOrig[1] + localDir[1] * t,
              localOrig[2] + localDir[2] * t,
            ];
            const ux = verts[p1] - verts[p0];
            const uy = verts[p1 + 1] - verts[p0 + 1];
            const uz = verts[p1 + 2] - verts[p0 + 2];
            const vx = verts[p2] - verts[p0];
            const vy = verts[p2 + 1] - verts[p0 + 1];
            const vz = verts[p2 + 2] - verts[p0 + 2];
            let nx = uy * vz - uz * vy;
            let ny = uz * vx - ux * vz;
            let nz = ux * vy - uy * vx;
            const nLen = Math.hypot(nx, ny, nz) || 1;
            nx /= nLen;
            ny /= nLen;
            nz /= nLen;

            const voxelKey = vertexVoxels ? vertexVoxels[i0] || vertexVoxels[i1] || vertexVoxels[i2] || null : null;
            hits.push({
              distance: t,
              point,
              localPoint,
              faceNormal: [nx, ny, nz],
              mesh: node,
              voxelKey,
              faceIndex: Math.floor(i / 3),
            });
          }
        }
      }
    }

    if (recursive && Array.isArray(node.children)) {
      for (const child of node.children) {
        this._intersectNode(child, true, hits);
      }
    }
  }
}

