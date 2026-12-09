import {
  GEOMETRY_PRESETS,
  MATERIAL_PRESETS,
  MAX_POINT_LIGHTS,
  MaterialType,
  RAW_VOXEL_PRESET,
  RoundType,
} from './constants.js';
import { centerMeshOnGround, precalcularNormal } from './math.js';
import { PointLight, normalizeColorRGB } from './scene.js';

/**
 * Crea la estructura base de una malla voxel lista para subir a GPU o usar en un `Scene`/`Group`.
 * @param {Array} triangles Lista de triángulos iniciales.
 * @param {string} name Nombre identificador de la malla.
 * @param {number} [globalScale=1] Escala uniforme inicial.
 * @returns {Array} Arreglo de triángulos enriquecido con propiedades de transformación y material.
 */
export function createMeshData(triangles, name, globalScale = 1) {
  return Object.assign(triangles, {
    name,
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: globalScale,
    visible: true,
    castShadow: true,
    parent: null,
    children: [],
    lightDir: [1.0, 1.0, 1.0],
    viewPos: [0.0, 0.0, 0.0],
    ambientColor: [0.9, 0.9, 0.9],
    lightColor: [1.0, 1.0, 0.95],
    ambientStrength: 0.5,
    diffuseStrength: 0.5,
    specularStrength: 0.5,
    shininess: 1,
    metallic: 0.0,
    roughness: 0.42,
    emissive: [0.0, 0.0, 0.0],
    emissiveIntensity: 1.0,
    baseEmissiveIntensity: 1.0,
    glowConfig: null,
    normals: new Float32Array(0),
    vertices: new Float32Array(0),
    indices: new Float32Array(0),
    emissiveWeights: null,
    voxelVertexMap: null,
    vertexVoxels: null,
    voxelCenters: null,
    spriteIndex: 0,
    _voxelLightNodes: [],
    vertexCount: 0,
    uniqueVertexCount: 0,
    triangleCount: 0,
    indexType: null,
    vertexBuffer: null,
    normalBuffer: null,
    colorBuffer: null,
    emissiveBuffer: null,
    indexBuffer: null,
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
    },
    remove(...objects) {
      for (const obj of objects) {
        const idx = this.children.indexOf(obj);
        if (idx !== -1) {
          this.children.splice(idx, 1);
          if (obj.parent === this) obj.parent = null;
        }
      }
      return this;
    },
    clear() {
      for (const child of this.children) {
        if (child && child.parent === this) child.parent = null;
      }
      this.children.length = 0;
      return this;
    },
    traverse(callback) {
      callback(this);
      for (const child of this.children) {
        if (child && typeof child.traverse === 'function') {
          child.traverse(callback);
        } else if (child) {
          callback(child);
        }
      }
    },
  });
}

export function createBulgedCubeTriangles(
  x,
  y,
  z,
  scale,
  bulgeAmount = 0.2,
  inward = false,
  hiddenFaces = {},
  subdivisions = 6
) {
  const triangles = [];

  const centerX = x + scale / 2;
  const centerY = -(y + scale / 2);
  const centerZ = z + scale / 2;
  const maxDist = Math.sqrt((scale / 2) ** 2 + (scale / 2) ** 2);

  const faces = [
    { name: 'top', origin: { x, y: -y, z }, uDir: { x: scale, y: 0, z: 0 }, vDir: { x: 0, y: 0, z: scale }, normal: { x: 0, y: 1, z: 0 } },
    { name: 'bottom', origin: { x, y: -y - scale, z }, uDir: { x: scale, y: 0, z: 0 }, vDir: { x: 0, y: 0, z: scale }, normal: { x: 0, y: -1, z: 0 } },
    { name: 'front', origin: { x, y: -y, z }, uDir: { x: scale, y: 0, z: 0 }, vDir: { x: 0, y: -scale, z: 0 }, normal: { x: 0, y: 0, z: -1 } },
    { name: 'back', origin: { x, y: -y, z: z + scale }, uDir: { x: scale, y: 0, z: 0 }, vDir: { x: 0, y: -scale, z: 0 }, normal: { x: 0, y: 0, z: 1 } },
    { name: 'right', origin: { x, y: -y, z }, uDir: { x: 0, y: 0, z: scale }, vDir: { x: 0, y: -scale, z: 0 }, normal: { x: 1, y: 0, z: 0 } },
    { name: 'left', origin: { x: x + scale, y: -y, z }, uDir: { x: 0, y: 0, z: scale }, vDir: { x: 0, y: -scale, z: 0 }, normal: { x: -1, y: 0, z: 0 } },
  ];

  const vertexMap = {};
  const facesVertexKeys = {};

  for (const face of faces) {
    if (hiddenFaces[face.name]) continue;

    const faceGrid = [];
    facesVertexKeys[face.name] = faceGrid;

    for (let i = 0; i <= subdivisions; i++) {
      faceGrid[i] = [];
      for (let j = 0; j <= subdivisions; j++) {
        const rawU = j / subdivisions;
        const rawV = i / subdivisions;
        const pos = {
          x: face.origin.x + face.uDir.x * rawU + face.vDir.x * rawV,
          y: face.origin.y + face.uDir.y * rawU + face.vDir.y * rawV,
          z: face.origin.z + face.uDir.z * rawU + face.vDir.z * rawV,
        };

        const key = `${pos.x.toFixed(5)}_${pos.y.toFixed(5)}_${pos.z.toFixed(5)}`;
        if (!vertexMap[key]) {
          vertexMap[key] = { base: pos, normals: [] };
        }

        const normalToAdd = { ...face.normal };
        if (face.name === 'left' || face.name === 'right') {
          normalToAdd.x *= -1;
          normalToAdd.y *= -1;
          normalToAdd.z *= -1;
        }
        vertexMap[key].normals.push(normalToAdd);
        faceGrid[i][j] = key;
      }
    }
  }

  for (const key of Object.keys(vertexMap)) {
    const data = vertexMap[key];
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (const n of data.normals) {
      nx += n.x;
      ny += n.y;
      nz += n.z;
    }
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    }

    const dx = data.base.x - centerX;
    const dy = data.base.y - centerY;
    const dz = data.base.z - centerZ;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const normalizedDist = dist / maxDist;
    const direction = inward ? -1 : 1;
    const offset = bulgeAmount * (1 - normalizedDist ** 2) * direction;

    data.final = {
      x: data.base.x + nx * offset,
      y: data.base.y + ny * offset,
      z: data.base.z + nz * offset,
    };
  }

  for (const face of faces) {
    if (hiddenFaces[face.name]) continue;
    const faceGrid = facesVertexKeys[face.name];
    if (!faceGrid) continue;

    for (let i = 0; i < subdivisions; i++) {
      for (let j = 0; j < subdivisions; j++) {
        const v1 = vertexMap[faceGrid[i][j]].final;
        const v2 = vertexMap[faceGrid[i][j + 1]].final;
        const v3 = vertexMap[faceGrid[i + 1][j]].final;
        const v4 = vertexMap[faceGrid[i + 1][j + 1]].final;

        let tris;
        switch (face.name) {
          case 'bottom':
          case 'left':
          case 'front':
            tris = [
              [v1, v2, v3],
              [v2, v4, v3],
            ];
            break;
          default:
            tris = [
              [v1, v3, v2],
              [v3, v4, v2],
            ];
            break;
        }

        tris.forEach((verts) => {
          triangles.push(verts.map((v) => ({ ...v })));
        });
      }
    }
  }

  return triangles;
}

export function createRoundedCubeTriangles(
  x,
  y,
  z,
  scale,
  subdivisions = 6,
  roundingFactor = 0.25,
  hiddenFaces = {}
) {
  const triangles = [];
  const cx = x + scale / 2;
  const cy = -(y + scale / 2);
  const cz = z + scale / 2;

  const faces = [
    { name: 'top', origin: { x, y: -y, z }, uDir: { x: scale, y: 0, z: 0 }, vDir: { x: 0, y: 0, z: scale } },
    { name: 'bottom', origin: { x, y: -y - scale, z }, uDir: { x: scale, y: 0, z: 0 }, vDir: { x: 0, y: 0, z: scale } },
    { name: 'front', origin: { x, y: -y, z }, uDir: { x: scale, y: 0, z: 0 }, vDir: { x: 0, y: -scale, z: 0 } },
    { name: 'back', origin: { x, y: -y, z: z + scale }, uDir: { x: scale, y: 0, z: 0 }, vDir: { x: 0, y: -scale, z: 0 } },
    { name: 'right', origin: { x, y: -y, z }, uDir: { x: 0, y: 0, z: scale }, vDir: { x: 0, y: -scale, z: 0 } },
    { name: 'left', origin: { x: x + scale, y: -y, z }, uDir: { x: 0, y: 0, z: scale }, vDir: { x: 0, y: -scale, z: 0 } },
  ];

  const subdiv = subdivisions;
  const rounding = roundingFactor;

  for (const face of faces) {
    if (hiddenFaces[face.name]) continue;

    const verticesGrid = [];
    for (let i = 0; i <= subdiv; i++) {
      verticesGrid[i] = [];
      for (let j = 0; j <= subdiv; j++) {
        const rawU = j / subdiv;
        const rawV = i / subdiv;

        const pos = {
          x: face.origin.x + face.uDir.x * rawU + face.vDir.x * rawV,
          y: face.origin.y + face.uDir.y * rawU + face.vDir.y * rawV,
          z: face.origin.z + face.uDir.z * rawU + face.vDir.z * rawV,
        };

        const local = { x: pos.x - cx, y: pos.y - cy, z: pos.z - cz };
        const half = scale / 2;
        const clamped = {
          x: Math.max(-half + rounding, Math.min(half - rounding, local.x)),
          y: Math.max(-half + rounding, Math.min(half - rounding, local.y)),
          z: Math.max(-half + rounding, Math.min(half - rounding, local.z)),
        };

        const offset = {
          x: local.x - clamped.x,
          y: local.y - clamped.y,
          z: local.z - clamped.z,
        };

        const len = Math.sqrt(offset.x ** 2 + offset.y ** 2 + offset.z ** 2);
        if (len > 0) {
          const factor = rounding / len;
          offset.x *= factor;
          offset.y *= factor;
          offset.z *= factor;
          local.x = clamped.x + offset.x;
          local.y = clamped.y + offset.y;
          local.z = clamped.z + offset.z;
        }

        pos.x = cx + local.x;
        pos.y = cy + local.y;
        pos.z = cz + local.z;
        verticesGrid[i][j] = pos;
      }
    }

    for (let i = 0; i < subdiv; i++) {
      for (let j = 0; j < subdiv; j++) {
        const v1 = verticesGrid[i][j];
        const v2 = verticesGrid[i][j + 1];
        const v3 = verticesGrid[i + 1][j];
        const v4 = verticesGrid[i + 1][j + 1];

        let tris;
        switch (face.name) {
          case 'bottom':
          case 'left':
          case 'front':
            tris = [
              [v1, v2, v3],
              [v2, v4, v3],
            ];
            break;
          case 'top':
          case 'right':
          case 'back':
          default:
            tris = [
              [v1, v3, v2],
              [v3, v4, v2],
            ];
            break;
        }

        tris.forEach((verts) => {
          triangles.push(verts.map((v) => ({ ...v })));
        });
      }
    }
  }

  return triangles;
}

export async function parseJsonFile(path) {
  if ('caches' in window) {
    try {
      const cache = await caches.open('my-cache');
      const cachedResponse = await cache.match(path);
      if (cachedResponse) {
        const text = await cachedResponse.text();
        return JSON.parse(text);
      }
    } catch (err) {
      console.warn('Cache access unavailable:', err);
    }
  }

  try {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${path}`);
    }
    const text = await response.text();
    return JSON.parse(text);
  } catch (err) {
    console.error('Error fetching or parsing JSON:', err);
    return null;
  }
}

export function createNameFilter(nameBase, maxIndex) {
  return {
    nameBase,
    maxIndex,
    currentIndex: 0,
    getCurrentName() {
      return `${this.nameBase}_${this.currentIndex}`;
    },
    next() {
      this.currentIndex = (this.currentIndex + 1) % this.maxIndex;
    },
    getNamesToExclude() {
      const exclude = [];
      for (let i = 0; i < this.maxIndex; i++) {
        if (i !== this.currentIndex) {
          exclude.push(`${this.nameBase}_${i}`);
        }
      }
      return exclude;
    },
  };
}

export function generateIBO(mesh) {
  const vertexMap = new Map();
  const indices = [];
  let indexCounter = 0;

  const vertexKey = (v) => `${v.x.toFixed(5)}_${v.y.toFixed(5)}_${v.z.toFixed(5)}`;

  for (const tri of mesh) {
    for (const v of tri) {
      const key = vertexKey(v);
      let idx = vertexMap.get(key);
      if (idx === undefined) {
        idx = indexCounter++;
        vertexMap.set(key, idx);
      }
      indices.push(idx);
    }
  }

  return indices;
}

/**
 * Indexa vértices, compila buffers WebGL2 (VBO, normales, colores, IBO) y libera los triángulos CPU.
 * @param {Array} mesh Malla creada con `createMeshData`.
 * @param {WebGL2RenderingContext} gl Contexto WebGL2 activo.
 */
export function uploadMeshToGPU(mesh, gl) {
  const vertexMap = new Map();
  const vertices = [];
  const colors = [];
  const normals = [];
  const indices = [];
  const voxelVertexMap = new Map();
  const vertexVoxels = [];
  let hasVoxelKeys = false;
  let indexCounter = 0;

  const vertexKey = (v, triVoxelKey) =>
    triVoxelKey ? `${triVoxelKey}_${v.x}_${v.y}_${v.z}` : `${v.x}_${v.y}_${v.z}`;

  for (const tri of mesh) {
    const triColor = tri.color || { r: 0.5, g: 0.5, b: 0.5, a: 1.0 };
    const triVoxelKey = tri.voxelKey || null;
    if (triVoxelKey) hasVoxelKeys = true;

    for (const v of tri) {
      const key = vertexKey(v, triVoxelKey);
      let idx = vertexMap.get(key);
      if (idx === undefined) {
        idx = indexCounter++;
        vertexMap.set(key, idx);
        vertices.push(v.x, v.y, v.z);
        const n = v.normal || { x: 0, y: 1, z: 0 };
        normals.push(n.x, n.y, n.z);
        colors.push(
          triColor.r,
          triColor.g,
          triColor.b,
          triColor.a !== undefined ? triColor.a : 1.0
        );
        vertexVoxels.push(triVoxelKey);
        if (triVoxelKey) {
          let list = voxelVertexMap.get(triVoxelKey);
          if (!list) {
            list = [];
            voxelVertexMap.set(triVoxelKey, list);
          }
          list.push(idx);
        }
      }
      indices.push(idx);
    }
  }

  mesh.length = 0;
  mesh.normals = new Float32Array(normals);
  mesh.vertices = new Float32Array(vertices);
  mesh.colors = new Float32Array(colors);
  mesh.indices = new Uint32Array(indices);
  mesh.vertexCount = indices.length;
  mesh.uniqueVertexCount = indexCounter;
  mesh.triangleCount = Math.floor(indices.length / 3);
  mesh.voxelVertexMap = hasVoxelKeys ? voxelVertexMap : null;
  mesh.vertexVoxels = hasVoxelKeys ? vertexVoxels : null;
  mesh.emissiveWeights = hasVoxelKeys ? new Float32Array(indexCounter) : null;

  mesh.vertexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.DYNAMIC_DRAW);

  mesh.normalBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.DYNAMIC_DRAW);

  mesh.colorBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.colorBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW);

  if (hasVoxelKeys) {
    mesh.emissiveBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.emissiveBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.emissiveWeights, gl.DYNAMIC_DRAW);
  } else {
    mesh.emissiveBuffer = null;
  }

  mesh.indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
  if (indexCounter > 65535) {
    mesh.indexType = gl.UNSIGNED_INT;
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
  } else {
    mesh.indexType = gl.UNSIGNED_SHORT;
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  }
}

/**
 * Elimina de la GPU los buffers WebGL asociados a una malla.
 * @param {object} mesh Malla a liberar.
 * @param {WebGL2RenderingContext} gl Contexto WebGL2.
 */
export function disposeMesh(mesh, gl) {
  if (!mesh || !gl) return;
  if (mesh.vertexBuffer) gl.deleteBuffer(mesh.vertexBuffer);
  if (mesh.normalBuffer) gl.deleteBuffer(mesh.normalBuffer);
  if (mesh.colorBuffer) gl.deleteBuffer(mesh.colorBuffer);
  if (mesh.emissiveBuffer) gl.deleteBuffer(mesh.emissiveBuffer);
  if (mesh.indexBuffer) gl.deleteBuffer(mesh.indexBuffer);
  mesh.vertexBuffer = null;
  mesh.normalBuffer = null;
  mesh.colorBuffer = null;
  mesh.emissiveBuffer = null;
  mesh.indexBuffer = null;
}

/**
 * Cargador de modelos voxel JSON y generador de geometría procedural con presets intactos.
 */
export class VoxelModelLoader {
  /**
   * @param {object} [options]
   * @param {WebGL2RenderingContext|null} [options.gl=null] Contexto WebGL2 para subir buffers automáticamente.
   * @param {number} [options.globalScale=1] Escala global por defecto.
   */
  constructor({ gl = null, globalScale = 1 } = {}) {
    this.gl = gl;
    this.globalScale = globalScale;
    this.roundType = RoundType.Edges;
    this.geometryIndex = 2;
    this.subdivisions = 6;
    this.roundingFactor = 0.25;
    this.cellSpacingFactor = 0.6;
    this.bulgeAmount = 0.2;
    this.isInwardFaces = false;
    this.meshes = [];
    this.jsonCache = new Map();

    this.setGeometry(2);
  }

  /**
   * Asigna o actualiza el contexto WebGL2 (útil tras `webglcontextrestored`).
   * @param {WebGL2RenderingContext} gl
   */
  setContext(gl) {
    this.gl = gl;
  }

  /**
   * Selecciona uno de los presets geométricos originales (`1` a `5` en `GEOMETRY_PRESETS`).
   * @param {number} geometryIndex
   */
  setGeometry(geometryIndex) {
    const preset = GEOMETRY_PRESETS[geometryIndex];
    if (!preset) return;
    this.geometryIndex = geometryIndex;
    this.subdivisions = preset.subdivisions;
    this.roundingFactor = preset.roundingFactor;
    this.cellSpacingFactor = preset.cellSpacingFactor;
    this.bulgeAmount = preset.bulgeAmount;
  }

  /**
   * Aplica el preset `RAW_VOXEL_PRESET` (cubo sin redondeo ni espaciado extra).
   */
  setRawPreset() {
    this.geometryIndex = 0;
    this.subdivisions = RAW_VOXEL_PRESET.subdivisions;
    this.roundingFactor = RAW_VOXEL_PRESET.roundingFactor;
    this.cellSpacingFactor = RAW_VOXEL_PRESET.cellSpacingFactor;
    this.bulgeAmount = RAW_VOXEL_PRESET.bulgeAmount;
  }

  /**
   * Configura parámetros geométricos personalizados sin alterar `GEOMETRY_PRESETS`.
   * @param {object} [params]
   * @param {number} [params.subdivisions] Subdivisiones por cara (1..24).
   * @param {number} [params.roundingFactor] Factor de redondeo de bordes (0..0.5).
   * @param {number} [params.bulgeAmount] Abultamiento de caras (-0.5..1.0).
   * @param {number} [params.cellSpacingFactor] Separación entre voxels (0.1..2.0).
   */
  setCustomGeometry({ subdivisions, roundingFactor, bulgeAmount, cellSpacingFactor } = {}) {
    this.geometryIndex = 'custom';
    if (subdivisions !== undefined) {
      this.subdivisions = Math.max(1, Math.min(24, Math.round(Number(subdivisions) || 1)));
    }
    if (roundingFactor !== undefined) {
      this.roundingFactor = Math.max(0, Math.min(0.5, Number(roundingFactor) || 0));
    }
    if (bulgeAmount !== undefined) {
      this.bulgeAmount = Math.max(-0.5, Math.min(1.0, Number(bulgeAmount) || 0));
    }
    if (cellSpacingFactor !== undefined) {
      this.cellSpacingFactor = Math.max(0.1, Math.min(2.0, Number(cellSpacingFactor) || 1));
    }
  }

  /**
   * Define el modo de redondeo (`RoundType.Edges`, `RoundType.Faces` o `RoundType.InvertedFaces`).
   * @param {string} roundType
   */
  setRoundType(roundType) {
    this.roundType = roundType;
    this.isInwardFaces = roundType === RoundType.InvertedFaces;
  }

  /**
   * Devuelve una copia de los parámetros geométricos activos del loader.
   * @returns {{ geometryIndex: number|string, roundType: string, subdivisions: number, roundingFactor: number, cellSpacingFactor: number, bulgeAmount: number, isInwardFaces: boolean }}
   */
  getPresetSnapshot() {
    return {
      geometryIndex: this.geometryIndex,
      roundType: this.roundType,
      subdivisions: this.subdivisions,
      roundingFactor: this.roundingFactor,
      cellSpacingFactor: this.cellSpacingFactor,
      bulgeAmount: this.bulgeAmount,
      isInwardFaces: this.isInwardFaces,
    };
  }

  /**
   * Descarga y cachea un archivo JSON voxel por ruta.
   * @param {string} path
   * @returns {Promise<object|null>}
   */
  async parseJsonFile(path) {
    if (this.jsonCache.has(path)) {
      return structuredClone(this.jsonCache.get(path));
    }
    const parsed = await parseJsonFile(path);
    if (parsed) {
      this.jsonCache.set(path, parsed);
    }
    return parsed ? structuredClone(parsed) : null;
  }

  /**
   * Convierte la estructura de capas y sprites de un JSON voxel en mallas triangulares.
   * @param {object} json Datos parseados del modelo.
   * @param {number} [scale=1] Escala por voxel.
   * @param {object} [options] Opciones adicionales (`{ skipRayFilter }`).
   * @returns {Array}
   */
  loadJsonMeshes(json, scale = 1, options = {}) {
    if (!json) return [];

    const gSize = json.gridSize;
    const colorList = json.colorList || [];
    const sprites = json.sprites || [];

    const colors = colorList.map((hex) => {
      const m = hex.match(/^#([0-9a-f]{6})$/i);
      if (!m) return { r: 0, g: 0, b: 0, a: 1 };
      const v = m[1];
      return {
        r: parseInt(v.substring(0, 2), 16) / 255,
        g: parseInt(v.substring(2, 4), 16) / 255,
        b: parseInt(v.substring(4, 6), 16) / 255,
        a: 1,
      };
    });

    const meshesArray = [];
    for (let s = 0; s < sprites.length; s++) {
      const spriteTris = [];
      const layersData = sprites[s];
      const layerCount = layersData.length;

      // 3D flood-fill desde el aire exterior para identificar cavidades cerradas dentro del objeto
      const pL = layerCount + 2;
      const pG = gSize + 2;
      const strideL = pG * pG;
      const exteriorAir = new Uint8Array(pL * strideL);

      const isSolidAt = (l, row, col) => {
        if (l < 0 || l >= layerCount || row < 0 || row >= gSize || col < 0 || col >= gSize) {
          return false;
        }
        return (layersData[l][row * gSize + col] || 0) !== 0;
      };

      const queue = [0];
      exteriorAir[0] = 1;
      for (let head = 0; head < queue.length; head++) {
        const curr = queue[head];
        const pl = Math.floor(curr / strideL);
        const rem = curr - pl * strideL;
        const pi = Math.floor(rem / pG);
        const pj = rem - pi * pG;

        if (pl + 1 < pL) {
          const next = curr + strideL;
          if (!exteriorAir[next] && !isSolidAt(pl, pi - 1, pj - 1)) {
            exteriorAir[next] = 1;
            queue.push(next);
          }
        }
        if (pl - 1 >= 0) {
          const next = curr - strideL;
          if (!exteriorAir[next] && !isSolidAt(pl - 2, pi - 1, pj - 1)) {
            exteriorAir[next] = 1;
            queue.push(next);
          }
        }
        if (pi + 1 < pG) {
          const next = curr + pG;
          if (!exteriorAir[next] && !isSolidAt(pl - 1, pi, pj - 1)) {
            exteriorAir[next] = 1;
            queue.push(next);
          }
        }
        if (pi - 1 >= 0) {
          const next = curr - pG;
          if (!exteriorAir[next] && !isSolidAt(pl - 1, pi - 2, pj - 1)) {
            exteriorAir[next] = 1;
            queue.push(next);
          }
        }
        if (pj + 1 < pG) {
          const next = curr + 1;
          if (!exteriorAir[next] && !isSolidAt(pl - 1, pi - 1, pj)) {
            exteriorAir[next] = 1;
            queue.push(next);
          }
        }
        if (pj - 1 >= 0) {
          const next = curr - 1;
          if (!exteriorAir[next] && !isSolidAt(pl - 1, pi - 1, pj - 2)) {
            exteriorAir[next] = 1;
            queue.push(next);
          }
        }
      }

      const isInteriorNeighbor = (l, row, col) => {
        if (l < 0 || l >= layerCount || row < 0 || row >= gSize || col < 0 || col >= gSize) {
          return false;
        }
        return exteriorAir[(l + 1) * strideL + (row + 1) * pG + (col + 1)] === 0;
      };

      const rawVoxelCenters = new Map();
      const sp = scale * this.cellSpacingFactor;

      for (let layerIndex = 0; layerIndex < layerCount; layerIndex++) {
        const layer = layersData[layerIndex];

        for (let i = 0; i < gSize; i++) {
          for (let j = 0; j < gSize; j++) {
            const cellIndex = i * gSize + j;
            const val = layer[cellIndex] || 0;
            if (val === 0) continue;

            const voxelKey = `${layerIndex},${i},${j}`;
            rawVoxelCenters.set(voxelKey, [
              j * sp + scale * 0.5,
              -(i * sp + scale * 0.5),
              layerIndex * sp + scale * 0.5,
            ]);

            const color = colors[val - 1] || { r: 0, g: 0, b: 0, a: 1 };
            const hiddenFaces = {
              bottom: isInteriorNeighbor(layerIndex, i + 1, j),
              top: isInteriorNeighbor(layerIndex, i - 1, j),
              right: isInteriorNeighbor(layerIndex, i, j - 1),
              left: isInteriorNeighbor(layerIndex, i, j + 1),
              front: isInteriorNeighbor(layerIndex - 1, i, j),
              back: isInteriorNeighbor(layerIndex + 1, i, j),
            };

            let tris = [];
            if (this.roundType === RoundType.Edges) {
              tris = createRoundedCubeTriangles(
                j * sp,
                i * sp,
                layerIndex * sp,
                scale,
                this.subdivisions,
                this.roundingFactor,
                hiddenFaces
              );
            } else {
              tris = createBulgedCubeTriangles(
                j * sp,
                i * sp,
                layerIndex * sp,
                scale,
                this.bulgeAmount,
                this.isInwardFaces || this.roundType === RoundType.InvertedFaces,
                hiddenFaces,
                this.subdivisions
              );
            }

            for (const tri of tris) {
              tri.color = color;
              tri.voxelKey = voxelKey;
              spriteTris.push(tri);
            }
          }
        }
      }

      const filteredTris = options.skipRayFilter
        ? spriteTris
        : this._filterExteriorTriangles(spriteTris, layersData, gSize, scale);
      const spriteMesh = createMeshData(filteredTris, `${json.nameBase || 'sprite'}_${s}`, this.globalScale);
      spriteMesh.spriteIndex = s;
      spriteMesh.voxelCenters = rawVoxelCenters;
      meshesArray.push(spriteMesh);
    }

    return meshesArray;
  }

  /**
   * Filtra triángulos completamente enterrados en voxels solapados o inaccesibles desde el exterior.
   * Mantiene únicamente las caras visibles desde fuera del objeto.
   * @param {Array} tris Lista de triángulos generados para un sprite.
   * @param {Array<number[]>} layersData Capas del sprite.
   * @param {number} gSize Tamaño de la cuadrícula (`gridSize`).
   * @param {number} [scale=1] Escala base del voxel.
   * @returns {Array}
   */
  _filterExteriorTriangles(tris, layersData, gSize, scale = 1) {
    if (!tris || tris.length === 0 || !layersData || layersData.length === 0) {
      return tris;
    }

    const layerCount = layersData.length;
    const sp = scale * this.cellSpacingFactor;
    if (sp <= 0) return tris;

    const isEdges = this.roundType === RoundType.Edges;
    const isInward = this.isInwardFaces || this.roundType === RoundType.InvertedFaces;
    const half = scale * 0.5;
    const r = isEdges ? Math.min(half, Math.max(0, this.roundingFactor)) : 0;
    const innerHalf = Math.max(0, half - r);
    const safeHalf = isEdges
      ? half
      : half - Math.abs(this.bulgeAmount) * (isInward ? 1.05 : 0.35);
    const canTestInteriorVolume = isEdges || safeHalf > 0.05 * scale;

    if (!canTestInteriorVolume) {
      return tris;
    }

    const g2 = gSize * gSize;
    const solid = new Uint8Array(layerCount * g2);
    for (let li = 0; li < layerCount; li++) {
      const layer = layersData[li];
      const base = li * g2;
      for (let idx = 0; idx < g2; idx++) {
        if ((layer[idx] || 0) !== 0) solid[base + idx] = 1;
      }
    }

    const eps = 0.002 * scale;
    const isInsideAny = (px, py, pz, margin = -eps) => {
      const minK = Math.max(0, Math.floor((px - scale) / sp));
      const maxK = Math.min(gSize - 1, Math.ceil(px / sp));
      const minI = Math.max(0, Math.floor((-py - scale) / sp));
      const maxI = Math.min(gSize - 1, Math.ceil(-py / sp));
      const minL = Math.max(0, Math.floor((pz - scale) / sp));
      const maxL = Math.min(layerCount - 1, Math.ceil(pz / sp));

      for (let li = minL; li <= maxL; li++) {
        const cz = li * sp + half;
        const baseL = li * g2;
        for (let i = minI; i <= maxI; i++) {
          const cy = -(i * sp + half);
          const baseI = baseL + i * gSize;
          for (let k = minK; k <= maxK; k++) {
            if (!solid[baseI + k]) continue;
            const cx = k * sp + half;
            if (isEdges) {
              const dx = Math.abs(px - cx) - innerHalf;
              const dy = Math.abs(py - cy) - innerHalf;
              const dz = Math.abs(pz - cz) - innerHalf;
              const dist =
                Math.hypot(Math.max(0, dx), Math.max(0, dy), Math.max(0, dz)) +
                Math.min(0, Math.max(dx, dy, dz)) -
                r;
              if (dist < margin) return true;
            } else {
              if (
                Math.abs(px - cx) < safeHalf + margin &&
                Math.abs(py - cy) < safeHalf + margin &&
                Math.abs(pz - cz) < safeHalf + margin
              ) {
                return true;
              }
            }
          }
        }
      }
      return false;
    };

    // Grilla física fina conservadora para acelerar los rayos de visibilidad exterior
    const maxExtent = Math.max(
      (gSize - 1) * sp + scale,
      (layerCount - 1) * sp + scale,
      scale
    );
    const cell = Math.max(0.08 * scale, Math.min(0.16 * scale, maxExtent / 72, sp * 0.25));
    const conservativeMargin = -(cell * 0.87);

    const maxX = (gSize - 1) * sp + scale * 1.05;
    const maxNegY = (gSize - 1) * sp + scale * 1.05;
    const maxZ = (layerCount - 1) * sp + scale * 1.05;
    const nxG = Math.ceil(maxX / cell) + 2;
    const nyG = Math.ceil(maxNegY / cell) + 2;
    const nzG = Math.ceil(maxZ / cell) + 2;
    const fineStride = nxG * nyG;
    const fineSolid = new Uint8Array(nxG * nyG * nzG);

    for (let li = 0; li < layerCount; li++) {
      const cz = li * sp + half;
      const fz0 = Math.max(1, Math.floor((cz - half) / cell));
      const fz1 = Math.min(nzG - 2, Math.ceil((cz + half) / cell));
      for (let i = 0; i < gSize; i++) {
        const cy = -(i * sp + half);
        const fy0 = Math.max(1, Math.floor((-cy - half) / cell));
        const fy1 = Math.min(nyG - 2, Math.ceil((-cy + half) / cell));
        for (let k = 0; k < gSize; k++) {
          if (!solid[li * g2 + i * gSize + k]) continue;
          const cx = k * sp + half;
          const fx0 = Math.max(1, Math.floor((cx - half) / cell));
          const fx1 = Math.min(nxG - 2, Math.ceil((cx + half) / cell));
          for (let fz = fz0; fz <= fz1; fz++) {
            const pz = fz * cell;
            for (let fy = fy0; fy <= fy1; fy++) {
              const py = -fy * cell;
              const rowBase = fz * fineStride + fy * nxG;
              for (let fx = fx0; fx <= fx1; fx++) {
                if (fineSolid[rowBase + fx]) continue;
                const px = fx * cell;
                if (isEdges) {
                  const dx = Math.abs(px - cx) - innerHalf;
                  const dy = Math.abs(py - cy) - innerHalf;
                  const dz = Math.abs(pz - cz) - innerHalf;
                  const dist =
                    Math.hypot(Math.max(0, dx), Math.max(0, dy), Math.max(0, dz)) +
                    Math.min(0, Math.max(dx, dy, dz)) -
                    r;
                  if (dist < conservativeMargin) fineSolid[rowBase + fx] = 1;
                } else if (
                  Math.abs(px - cx) < safeHalf + conservativeMargin &&
                  Math.abs(py - cy) < safeHalf + conservativeMargin &&
                  Math.abs(pz - cz) < safeHalf + conservativeMargin
                ) {
                  fineSolid[rowBase + fx] = 1;
                }
              }
            }
          }
        }
      }
    }

    const rayStep = cell * 0.8;
    const rayStart = 0.025 * scale;
    const rayEscapes = (ox, oy, oz, dx, dy, dz) => {
      let t = rayStart;
      while (true) {
        const px = ox + dx * t;
        const py = oy + dy * t;
        const pz = oz + dz * t;
        const fx = Math.round(px / cell);
        const fy = Math.round(-py / cell);
        const fz = Math.round(pz / cell);
        if (fx <= 0 || fx >= nxG - 1 || fy <= 0 || fy >= nyG - 1 || fz <= 0 || fz >= nzG - 1) {
          return true;
        }
        if (fineSolid[fz * fineStride + fy * nxG + fx]) return false;
        t += rayStep;
      }
    };

    const dirs = [];
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (let c = -1; c <= 1; c++) {
          if (a === 0 && b === 0 && c === 0) continue;
          const len = Math.hypot(a, b, c);
          dirs.push([a / len, b / len, c / len]);
        }
      }
    }

    const insideCache = new Map();
    const ptInside = (x, y, z) => {
      const key =
        ((Math.round(x * 2048) + 32768) * 65536 + (Math.round(y * 2048) + 32768)) * 65536 +
        (Math.round(z * 2048) + 32768);
      let val = insideCache.get(key);
      if (val === undefined) {
        val = isInsideAny(x, y, z, -eps);
        insideCache.set(key, val);
      }
      return val;
    };

    const visCache = new Map();
    const normalOffset = 0.02 * scale;
    const ptVisible = (px, py, pz, nx, ny, nz) => {
      const key =
        ((Math.round(px * 512) + 8192) * 16384 + (Math.round(py * 512) + 8192)) * 16384 +
        (Math.round(pz * 512) + 8192) +
        (Math.round(nx * 8) * 289 + Math.round(ny * 8) * 17 + Math.round(nz * 8)) * 0.0001;
      let val = visCache.get(key);
      if (val !== undefined) return val;

      const sx = px + nx * normalOffset;
      const sy = py + ny * normalOffset;
      const sz = pz + nz * normalOffset;
      if (isInsideAny(sx, sy, sz, -eps)) {
        visCache.set(key, false);
        return false;
      }

      if (rayEscapes(sx, sy, sz, nx, ny, nz)) {
        visCache.set(key, true);
        return true;
      }
      for (let d = 0; d < dirs.length; d++) {
        const dir = dirs[d];
        if (dir[0] * nx + dir[1] * ny + dir[2] * nz <= 0.1) continue;
        if (rayEscapes(sx, sy, sz, dir[0], dir[1], dir[2])) {
          visCache.set(key, true);
          return true;
        }
      }
      visCache.set(key, false);
      return false;
    };

    const checkMidpoints = this.subdivisions <= 3;
    const kept = [];

    for (let t = 0; t < tris.length; t++) {
      const tri = tris[t];
      const v0 = tri[0];
      const v1 = tri[1];
      const v2 = tri[2];
      const cx = (v0.x + v1.x + v2.x) / 3;
      const cy = (v0.y + v1.y + v2.y) / 3;
      const cz = (v0.z + v1.z + v2.z) / 3;

      if (
        ptInside(v0.x, v0.y, v0.z) &&
        ptInside(v1.x, v1.y, v1.z) &&
        ptInside(v2.x, v2.y, v2.z) &&
        ptInside(cx, cy, cz) &&
        (!checkMidpoints ||
          (ptInside((v0.x + v1.x) * 0.5, (v0.y + v1.y) * 0.5, (v0.z + v1.z) * 0.5) &&
            ptInside((v1.x + v2.x) * 0.5, (v1.y + v2.y) * 0.5, (v1.z + v2.z) * 0.5) &&
            ptInside((v2.x + v0.x) * 0.5, (v2.y + v0.y) * 0.5, (v2.z + v0.z) * 0.5)))
      ) {
        continue;
      }

      const ux = v1.x - v0.x;
      const uy = v1.y - v0.y;
      const uz = v1.z - v0.z;
      const vx = v2.x - v0.x;
      const vy = v2.y - v0.y;
      const vz = v2.z - v0.z;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const nlen = Math.hypot(nx, ny, nz) || 1;
      nx /= nlen;
      ny /= nlen;
      nz /= nlen;

      if (
        ptVisible(v0.x, v0.y, v0.z, nx, ny, nz) ||
        ptVisible(v1.x, v1.y, v1.z, nx, ny, nz) ||
        ptVisible(v2.x, v2.y, v2.z, nx, ny, nz) ||
        ptVisible(cx, cy, cz, nx, ny, nz) ||
        (checkMidpoints &&
          (ptVisible((v0.x + v1.x) * 0.5, (v0.y + v1.y) * 0.5, (v0.z + v1.z) * 0.5, nx, ny, nz) ||
            ptVisible((v1.x + v2.x) * 0.5, (v1.y + v2.y) * 0.5, (v1.z + v2.z) * 0.5, nx, ny, nz) ||
            ptVisible((v2.x + v0.x) * 0.5, (v2.y + v0.y) * 0.5, (v2.z + v0.z) * 0.5, nx, ny, nz)))
      ) {
        kept.push(tri);
      }
    }

    return kept;
  }

  _restorePresetSnapshot(snapshot) {
    if (!snapshot) return;
    this.geometryIndex = snapshot.geometryIndex;
    this.roundType = snapshot.roundType;
    this.subdivisions = snapshot.subdivisions;
    this.roundingFactor = snapshot.roundingFactor;
    this.cellSpacingFactor = snapshot.cellSpacingFactor;
    this.bulgeAmount = snapshot.bulgeAmount;
    this.isInwardFaces = snapshot.isInwardFaces;
  }

  _applyGeometryOverrideBlock(block) {
    if (!block || typeof block !== 'object') return;
    if (block.rawPreset === true || block.preset === 'raw' || block.geometryIndex === 0 || block.preset === 0) {
      this.setRawPreset();
    } else if (block.preset !== undefined && block.preset !== 'custom') {
      this.setGeometry(Number(block.preset));
    } else if (block.geometryIndex !== undefined && block.geometryIndex !== 'custom') {
      this.setGeometry(Number(block.geometryIndex));
    }

    const customOverrides = {};
    if (block.subdivisions !== undefined) customOverrides.subdivisions = block.subdivisions;
    if (block.roundingFactor !== undefined) customOverrides.roundingFactor = block.roundingFactor;
    if (block.bulgeAmount !== undefined) customOverrides.bulgeAmount = block.bulgeAmount;
    if (block.cellSpacingFactor !== undefined) customOverrides.cellSpacingFactor = block.cellSpacingFactor;

    if (Object.keys(customOverrides).length > 0 && (block.preset === 'custom' || block.geometryIndex === 'custom' || (block.preset === undefined && block.geometryIndex === undefined && !block.rawPreset))) {
      this.setCustomGeometry(customOverrides);
    } else if (Object.keys(customOverrides).length > 0) {
      this.setCustomGeometry({
        subdivisions: customOverrides.subdivisions ?? this.subdivisions,
        roundingFactor: customOverrides.roundingFactor ?? this.roundingFactor,
        bulgeAmount: customOverrides.bulgeAmount ?? this.bulgeAmount,
        cellSpacingFactor: customOverrides.cellSpacingFactor ?? this.cellSpacingFactor,
      });
    }

    if (block.roundType) {
      this.setRoundType(block.roundType);
    }
  }

  /**
   * Carga un objeto JSON voxel en memoria (unificado o clásico), aplicando sus parámetros embebidos
   * y permitiendo sobrescribir cualquiera mediante `materialType` o `extras`.
   * Precedencia: `extras` / `materialType` > propiedades unificadas en `json` > estado actual del loader.
   * @param {object} json Objeto JSON del modelo (`{ id, gridSize, colorList, sprites, geometry?, material?, transform?, lightConfig?, animationSpeed? }`).
   * @param {string|null} [materialType=null] Material override en `MATERIAL_PRESETS` (o `null` para respetar el JSON).
   * @param {object} [extras={}] Overrides post-edición (`scale`, `rotation`, `position`, `geometry`, `material`, `lightConfig`, `fastBuild`, `quality`, etc.).
   * @returns {Array} Lista de mallas generadas.
   */
  loadJsonData(json, materialType = null, extras = {}) {
    if (!json) return [];

    const workingJson = { ...json };
    if (!workingJson.nameBase) {
      workingJson.nameBase = workingJson.id || 'sprite';
    }

    const prevSnapshot = this.getPresetSnapshot();
    let meshList = [];
    let resolvedGeometry = null;

    try {
      if (workingJson.geometry) {
        this._applyGeometryOverrideBlock(workingJson.geometry);
      }
      if (extras && extras.geometry) {
        this._applyGeometryOverrideBlock(extras.geometry);
      }
      if (extras) {
        this._applyGeometryOverrideBlock({
          preset: extras.geometryIndex,
          rawPreset: extras.rawPreset,
          roundType: extras.roundType,
          subdivisions: extras.subdivisions,
          roundingFactor: extras.roundingFactor,
          bulgeAmount: extras.bulgeAmount,
          cellSpacingFactor: extras.cellSpacingFactor,
        });
      }

      resolvedGeometry = this.getPresetSnapshot();
      meshList = this.loadJsonMeshes(workingJson, 1, {
        skipRayFilter: Boolean(extras && extras.fastBuild),
      });
    } finally {
      this._restorePresetSnapshot(prevSnapshot);
    }

    const jsonMat = workingJson.material && typeof workingJson.material === 'object' ? workingJson.material : {};
    const extraMat = extras && extras.material && typeof extras.material === 'object' ? extras.material : {};
    const matPresetKey =
      (extraMat.preset && MATERIAL_PRESETS[extraMat.preset] ? extraMat.preset : null) ||
      (materialType && MATERIAL_PRESETS[materialType] ? materialType : null) ||
      (jsonMat.preset && MATERIAL_PRESETS[jsonMat.preset] ? jsonMat.preset : MaterialType.Plastic);

    const resolvedMaterial = {
      ...MATERIAL_PRESETS[matPresetKey],
    };

    if (!materialType && jsonMat) {
      if (jsonMat.ambientStrength !== undefined) resolvedMaterial.ambientStrength = Number(jsonMat.ambientStrength);
      if (jsonMat.diffuseStrength !== undefined) resolvedMaterial.diffuseStrength = Number(jsonMat.diffuseStrength);
      if (jsonMat.specularStrength !== undefined) resolvedMaterial.specularStrength = Number(jsonMat.specularStrength);
      if (jsonMat.shininess !== undefined) resolvedMaterial.shininess = Number(jsonMat.shininess);
      if (jsonMat.metallic !== undefined) resolvedMaterial.metallic = Number(jsonMat.metallic);
      else if (jsonMat.preset === 'custom') resolvedMaterial.metallic = null;
      if (jsonMat.roughness !== undefined) resolvedMaterial.roughness = Number(jsonMat.roughness);
      else if (jsonMat.preset === 'custom') resolvedMaterial.roughness = null;
    }

    if (extraMat) {
      if (extraMat.ambientStrength !== undefined) resolvedMaterial.ambientStrength = Number(extraMat.ambientStrength);
      if (extraMat.diffuseStrength !== undefined) resolvedMaterial.diffuseStrength = Number(extraMat.diffuseStrength);
      if (extraMat.specularStrength !== undefined) resolvedMaterial.specularStrength = Number(extraMat.specularStrength);
      if (extraMat.shininess !== undefined) resolvedMaterial.shininess = Number(extraMat.shininess);
      if (extraMat.metallic !== undefined) resolvedMaterial.metallic = Number(extraMat.metallic);
      else if (extraMat.preset === 'custom') resolvedMaterial.metallic = null;
      if (extraMat.roughness !== undefined) resolvedMaterial.roughness = Number(extraMat.roughness);
      else if (extraMat.preset === 'custom') resolvedMaterial.roughness = null;
    }

    const jsonTransform = workingJson.transform && typeof workingJson.transform === 'object' ? workingJson.transform : {};
    const resolvedScale =
      extras && extras.scale !== undefined
        ? Number(extras.scale)
        : jsonTransform.scale !== undefined
          ? Number(jsonTransform.scale)
          : this.globalScale;

    const baseRot = jsonTransform.rotation || { x: 0, y: 0, z: 0 };
    const resolvedRotation = extras && extras.rotation
      ? { x: Number(extras.rotation.x) || 0, y: Number(extras.rotation.y) || 0, z: Number(extras.rotation.z) || 0 }
      : { x: Number(baseRot.x) || 0, y: Number(baseRot.y) || 0, z: Number(baseRot.z) || 0 };

    const basePos = jsonTransform.position || { x: 0, y: 0, z: 0 };
    const resolvedPosition = extras && extras.position
      ? { x: Number(extras.position.x) || 0, y: Number(extras.position.y) || 0, z: Number(extras.position.z) || 0 }
      : { x: Number(basePos.x) || 0, y: Number(basePos.y) || 0, z: Number(basePos.z) || 0 };

    const resolvedAnimationSpeed =
      extras && extras.animationSpeed !== undefined
        ? Number(extras.animationSpeed)
        : workingJson.animationSpeed !== undefined
          ? Number(workingJson.animationSpeed)
          : undefined;

    const {
      lightConfig: extrasLightConfig,
      geometry: _g,
      geometryIndex: _gi,
      rawPreset: _rp,
      roundType: _rt,
      subdivisions: _sd,
      roundingFactor: _rf,
      bulgeAmount: _ba,
      cellSpacingFactor: _cs,
      material: _m,
      fastBuild: _fb,
      scale: _sc,
      rotation: _rot,
      position: _pos,
      animationSpeed: _as,
      ...meshExtras
    } = extras || {};

    const activeLightConfig =
      extrasLightConfig !== undefined ? extrasLightConfig : workingJson.lightConfig || null;

    meshList.forEach((mesh) => {
      const { offsetX, minY, offsetZ } = centerMeshOnGround(mesh);
      mesh.centeringOffset = { offsetX, minY, offsetZ };

      if (mesh.voxelCenters) {
        for (const [key, center] of mesh.voxelCenters.entries()) {
          mesh.voxelCenters.set(key, [
            center[0] - offsetX,
            center[1] - minY,
            center[2] - offsetZ,
          ]);
        }
      }

      mesh.position = { ...resolvedPosition };
      mesh.rotation = { ...resolvedRotation };
      mesh.scale = resolvedScale;
      mesh.lightDir = [1.0, 1.0, 1.0];
      mesh.viewPos = [0.0, 0.0, 0.0];
      mesh.ambientColor = [0.9, 0.9, 0.9];
      mesh.lightColor = [1.0, 1.0, 0.95];

      Object.assign(mesh, resolvedMaterial, meshExtras);
      mesh.materialPreset =
        !materialType && !extraMat.preset && jsonMat.preset === 'custom' ? 'custom' : matPresetKey;

      if (meshExtras.quality) {
        mesh.quality = meshExtras.quality;
        mesh.name = `${mesh.name}_${meshExtras.quality}`;
      }

      mesh.appliedConfig = {
        geometry: resolvedGeometry,
        material: { preset: matPresetKey, ...resolvedMaterial },
        transform: {
          scale: resolvedScale,
          rotation: { ...resolvedRotation },
          position: { ...resolvedPosition },
        },
        animationSpeed: resolvedAnimationSpeed,
        lightConfig: activeLightConfig ? structuredClone(activeLightConfig) : null,
      };
      mesh.appliedLightConfig = activeLightConfig ? structuredClone(activeLightConfig) : null;

      precalcularNormal(mesh);
      if (this.gl) {
        uploadMeshToGPU(mesh, this.gl);
      }
      this.meshes.push(mesh);
    });

    if (activeLightConfig) {
      this.applyLightConfig(meshList, activeLightConfig);
    }

    return meshList;
  }

  /**
   * Carga un modelo `.json`, centra sobre el suelo, aplica parámetros unificados + overrides, calcula normales y sube a WebGL2.
   * @param {string} path Ruta al archivo `.json`.
   * @param {string|null} [materialType=null] Clave override en `MATERIAL_PRESETS` (o `null` para usar el material del JSON).
   * @param {object} [extras={}] Overrides extra (`scale`, `rotation`, `geometry`, `lightConfig`, `quality`, etc.).
   * @returns {Promise<Array>} Lista de mallas (o frames animados).
   */
  async loadJsonToProgram(path, materialType = null, extras = {}) {
    const json = await this.parseJsonFile(path);
    if (!json) {
      console.error('Could not load or parse JSON:', path);
      return [];
    }

    const fileName = path.split('/').pop() || 'sprite.json';
    json.nameBase = fileName.split('.')[0];

    return this.loadJsonData(json, materialType, extras);
  }

  /**
   * Aplica una configuración portátil de iluminación (`lightConfig`) a una o varias mallas cargadas.
   * Marca emisivos únicamente los voxels seleccionados y adjunta nodos `PointLight` (muestreando hasta `MAX_POINT_LIGHTS` por sprite).
   * @param {Array<object>|object} meshes Malla o lista de mallas de sprite.
   * @param {object|null} lightConfig `{ color, intensity, distance, decay, emissive, voxels: Array<[sprite, layer, row, col]> }`.
   * @returns {PointLight[]} Luces puntuales creadas y adjuntadas.
   */
  applyLightConfig(meshes, lightConfig) {
    const meshList = Array.isArray(meshes) ? meshes : [meshes];

    for (const mesh of meshList) {
      if (!mesh) continue;
      if (Array.isArray(mesh._voxelLightNodes)) {
        for (const light of mesh._voxelLightNodes) {
          if (typeof mesh.remove === 'function') {
            mesh.remove(light);
          }
        }
      }
      mesh._voxelLightNodes = [];
    }

    const voxels = lightConfig && Array.isArray(lightConfig.voxels) ? lightConfig.voxels : [];
    if (voxels.length === 0) {
      for (const mesh of meshList) {
        if (!mesh) continue;
        mesh.emissive = [0, 0, 0];
        mesh.emissiveIntensity = 0;
        mesh.baseEmissiveIntensity = 0;
        mesh.glowConfig = null;
        if (mesh.emissiveWeights) {
          mesh.emissiveWeights.fill(0);
          if (this.gl && mesh.emissiveBuffer) {
            this.gl.bindBuffer(this.gl.ARRAY_BUFFER, mesh.emissiveBuffer);
            this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, mesh.emissiveWeights);
          }
        }
      }
      return [];
    }

    const colorRGB = normalizeColorRGB(lightConfig.color ?? '#ff9d2e');
    const intensity = Number(lightConfig.intensity ?? 2.5);
    const distance = Number(lightConfig.distance ?? 24);
    const decay = Number(lightConfig.decay ?? 1.8);
    const emissiveBoost = Number(lightConfig.emissive ?? 1.25);
    const rawGlow = lightConfig.glow && typeof lightConfig.glow === 'object' ? lightConfig.glow : {};
    const glowConfig = {
      enabled: Boolean(rawGlow.enabled ?? lightConfig.glowEnabled ?? false),
      frequency: Math.max(0.05, Number(rawGlow.frequency ?? lightConfig.glowFrequency ?? 1.2) || 1.2),
      intensity: Math.max(0, Number(rawGlow.intensity ?? lightConfig.glowIntensity ?? 1.0) || 0),
    };

    const bySprite = new Map();
    for (const entry of voxels) {
      let s = 0;
      let l = 0;
      let r = 0;
      let c = 0;
      if (Array.isArray(entry) && entry.length >= 4) {
        s = Number(entry[0]) || 0;
        l = Number(entry[1]) || 0;
        r = Number(entry[2]) || 0;
        c = Number(entry[3]) || 0;
      } else if (entry && typeof entry === 'object') {
        s = Number(entry.sprite) || 0;
        l = Number(entry.layer) || 0;
        r = Number(entry.row) || 0;
        c = Number(entry.col) || 0;
      } else {
        continue;
      }
      let set = bySprite.get(s);
      if (!set) {
        set = new Set();
        bySprite.set(s, set);
      }
      set.add(`${l},${r},${c}`);
    }

    const createdLights = [];

    for (const mesh of meshList) {
      if (!mesh) continue;
      const spriteIdx = mesh.spriteIndex ?? 0;
      const selectedKeys = bySprite.get(spriteIdx);

      if (!selectedKeys || selectedKeys.size === 0) {
        mesh.emissive = [0, 0, 0];
        mesh.emissiveIntensity = 0;
        mesh.baseEmissiveIntensity = 0;
        mesh.glowConfig = null;
        if (mesh.emissiveWeights) {
          mesh.emissiveWeights.fill(0);
          if (this.gl && mesh.emissiveBuffer) {
            this.gl.bindBuffer(this.gl.ARRAY_BUFFER, mesh.emissiveBuffer);
            this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, mesh.emissiveWeights);
          }
        }
        continue;
      }

      mesh.emissive = colorRGB;
      mesh.emissiveIntensity = emissiveBoost;
      mesh.baseEmissiveIntensity = emissiveBoost;
      mesh.glowConfig = glowConfig.enabled ? { ...glowConfig } : null;

      if (mesh.emissiveWeights && mesh.voxelVertexMap) {
        mesh.emissiveWeights.fill(0);
        for (const key of selectedKeys) {
          const vertIndices = mesh.voxelVertexMap.get(key);
          if (!vertIndices) continue;
          for (let k = 0; k < vertIndices.length; k++) {
            mesh.emissiveWeights[vertIndices[k]] = 1.0;
          }
        }
        if (this.gl && mesh.emissiveBuffer) {
          this.gl.bindBuffer(this.gl.ARRAY_BUFFER, mesh.emissiveBuffer);
          this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, mesh.emissiveWeights);
        }
      }

      if (mesh.voxelCenters) {
        const candidatePositions = [];
        for (const key of selectedKeys) {
          const pos = mesh.voxelCenters.get(key);
          if (pos) candidatePositions.push(pos);
        }

        if (candidatePositions.length > 0) {
          const sampled = this._sampleRepresentativeLightPositions(candidatePositions, MAX_POINT_LIGHTS);
          const energyScale =
            candidatePositions.length > sampled.length
              ? Math.min(2.5, candidatePositions.length / sampled.length)
              : 1.0;

          for (let i = 0; i < sampled.length; i++) {
            const p = sampled[i];
            const light = new PointLight({
              name: `${mesh.name}_voxelLight_${i}`,
              color: colorRGB,
              intensity: intensity * energyScale,
              distance,
              decay,
              glow: glowConfig.enabled ? { ...glowConfig } : null,
            });
            light.position = { x: p[0], y: p[1], z: p[2] };
            if (typeof mesh.add === 'function') {
              mesh.add(light);
            }
            mesh._voxelLightNodes.push(light);
            createdLights.push(light);
          }
        }
      }
    }

    return createdLights;
  }

  _sampleRepresentativeLightPositions(positions, maxCount) {
    if (positions.length <= maxCount) return positions;

    const chosen = [positions[0]];
    const chosenIndices = new Set([0]);

    while (chosen.length < maxCount) {
      let bestIdx = -1;
      let bestMinDistSq = -1;

      for (let i = 0; i < positions.length; i++) {
        if (chosenIndices.has(i)) continue;
        const cand = positions[i];
        let minDistSq = Infinity;
        for (let j = 0; j < chosen.length; j++) {
          const c = chosen[j];
          const dx = cand[0] - c[0];
          const dy = cand[1] - c[1];
          const dz = cand[2] - c[2];
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq < minDistSq) minDistSq = dSq;
        }
        if (minDistSq > bestMinDistSq) {
          bestMinDistSq = minDistSq;
          bestIdx = i;
        }
      }

      if (bestIdx === -1) break;
      chosenIndices.add(bestIdx);
      chosen.push(positions[bestIdx]);
    }

    return chosen;
  }

  /**
   * Genera la malla procedural de anillo de cubos (`cubeRing`).
   * @param {number} [numCubes=24]
   * @param {number} [radius=6]
   * @param {number} [scale=1]
   * @param {string|null} [materialType=null]
   * @returns {object}
   */
  createCubeRing(numCubes = 24, radius = 6, scale = 1, materialType = null) {
    const ringTriangles = [];
    const prevRoundType = this.roundType;

    for (let i = 0; i < numCubes; i++) {
      const angle = (i / numCubes) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const x = cosA * radius;
      const z = sinA * radius;
      const y = 0;

      const hiddenFaces = {
        front: false,
        back: false,
        left: false,
        right: false,
        top: false,
        bottom: false,
      };

      const prevAngle = (((i - 1 + numCubes) % numCubes) / numCubes) * Math.PI * 2;
      const nextAngle = (((i + 1) % numCubes) / numCubes) * Math.PI * 2;

      const prevPos = { x: Math.cos(prevAngle) * radius, z: Math.sin(prevAngle) * radius };
      const nextPos = { x: Math.cos(nextAngle) * radius, z: Math.sin(nextAngle) * radius };

      const leftDir = { x: -sinA, z: cosA };
      const rightDir = { x: sinA, z: -cosA };

      const dotPrev = (prevPos.x - x) * leftDir.x + (prevPos.z - z) * leftDir.z;
      const dotNext = (nextPos.x - x) * rightDir.x + (nextPos.z - z) * rightDir.z;

      if (dotPrev > 0) hiddenFaces.left = true;
      if (dotNext > 0) hiddenFaces.right = true;

      this.roundType = RoundType.Faces;
      const tris = createBulgedCubeTriangles(
        x,
        y,
        z,
        scale,
        this.bulgeAmount,
        this.isInwardFaces,
        hiddenFaces,
        this.subdivisions
      );

      const cosRY = Math.cos(angle);
      const sinRY = Math.sin(angle);

      for (const tri of tris) {
        for (const v of tri) {
          const dx = v.x - x;
          const dz = v.z - z;
          const rx = dx * cosRY - dz * sinRY;
          const rz = dx * sinRY + dz * cosRY;
          v.x = x + rx;
          v.z = z + rz;
        }
        tri.color = { r: 0.3, g: 0.7, b: 1.0, a: 1 };
        ringTriangles.push(tri);
      }
    }

    this.roundType = prevRoundType;

    const ringMesh = createMeshData(ringTriangles, 'cubeRing_0', this.globalScale);
    centerMeshOnGround(ringMesh);
    Object.assign(
      ringMesh,
      materialType && MATERIAL_PRESETS[materialType]
        ? MATERIAL_PRESETS[materialType]
        : {
            ambientStrength: 0.5,
            diffuseStrength: 0.5,
            specularStrength: 2.0,
            shininess: 5,
          }
    );

    precalcularNormal(ringMesh);
    if (this.gl) {
      uploadMeshToGPU(ringMesh, this.gl);
    }
    this.meshes.push(ringMesh);
    return ringMesh;
  }

  /**
   * Genera una malla procedural en forma de toroide (`torus`).
   * @param {number} [numSegments=18]
   * @param {number} [numTubeSegments=18]
   * @param {number} [majorRadius=5]
   * @param {number} [minorRadius=0.5]
   * @param {number} [_scale=1]
   * @param {string} [materialType=MaterialType.Plastic]
   * @returns {object}
   */
  createTorusMesh(
    numSegments = 18,
    numTubeSegments = 18,
    majorRadius = 5,
    minorRadius = 0.5,
    _scale = 1,
    materialType = MaterialType.Plastic
  ) {
    const torusGrid = [];

    for (let i = 0; i < numSegments; i++) {
      const theta = (i / numSegments) * Math.PI * 2;
      const cosTheta = Math.cos(theta);
      const sinTheta = Math.sin(theta);

      torusGrid[i] = [];
      for (let j = 0; j < numTubeSegments; j++) {
        const phi = (j / numTubeSegments) * Math.PI * 2;
        const cosPhi = Math.cos(phi);
        const sinPhi = Math.sin(phi);

        const cx = cosTheta * majorRadius;
        const cz = sinTheta * majorRadius;
        const x = cx + cosTheta * cosPhi * minorRadius - sinTheta * sinPhi * minorRadius;
        const z = cz + sinTheta * cosPhi * minorRadius + cosTheta * sinPhi * minorRadius;
        const y = sinPhi * minorRadius;

        torusGrid[i][j] = { x, y, z };
      }
    }

    const tris = [];
    for (let i = 0; i < numSegments; i++) {
      const nextI = (i + 1) % numSegments;
      for (let j = 0; j < numTubeSegments; j++) {
        const nextJ = (j + 1) % numTubeSegments;
        const a = torusGrid[i][j];
        const b = torusGrid[nextI][j];
        const c = torusGrid[nextI][nextJ];
        const d = torusGrid[i][nextJ];

        const tri1 = [{ ...a }, { ...b }, { ...d }];
        const tri2 = [{ ...b }, { ...c }, { ...d }];
        tri1.color = { r: 0.3, g: 0.7, b: 1.0, a: 1 };
        tri2.color = { r: 0.3, g: 0.7, b: 1.0, a: 1 };

        tris.push(tri1, tri2);
      }
    }

    const torusMesh = createMeshData(tris, 'torus_0', this.globalScale);
    Object.assign(torusMesh, MATERIAL_PRESETS[materialType] || MATERIAL_PRESETS.plastic);

    precalcularNormal(torusMesh);
    if (this.gl) {
      uploadMeshToGPU(torusMesh, this.gl);
    }
    this.meshes.push(torusMesh);
    return torusMesh;
  }

  /**
   * Libera los buffers WebGL de todas las mallas administradas por este cargador.
   */
  clearMeshes() {
    if (this.gl) {
      for (const mesh of this.meshes) {
        disposeMesh(mesh, this.gl);
      }
    }
    this.meshes.length = 0;
  }
}
