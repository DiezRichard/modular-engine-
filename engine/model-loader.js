import {
  GEOMETRY_PRESETS,
  MATERIAL_PRESETS,
  MaterialType,
  RAW_VOXEL_PRESET,
  RoundType,
} from './constants.js';
import { centerMeshOnGround, precalcularNormal } from './math.js';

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
    lightDir: [1.0, 1.0, 1.0],
    viewPos: [0.0, 0.0, 0.0],
    ambientColor: [0.9, 0.9, 0.9],
    lightColor: [1.0, 1.0, 0.95],
    ambientStrength: 0.5,
    diffuseStrength: 0.5,
    specularStrength: 0.5,
    shininess: 1,
    normals: new Float32Array(0),
    vertices: new Float32Array(0),
    indices: new Float32Array(0),
    vertexCount: 0,
    uniqueVertexCount: 0,
    triangleCount: 0,
    indexType: null,
    vertexBuffer: null,
    normalBuffer: null,
    colorBuffer: null,
    indexBuffer: null,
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
  let indexCounter = 0;

  const vertexKey = (v) => `${v.x}_${v.y}_${v.z}`;

  for (const tri of mesh) {
    const triColor = tri.color || { r: 0.5, g: 0.5, b: 0.5, a: 1.0 };
    for (const v of tri) {
      const key = vertexKey(v);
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
      }
      indices.push(idx);
    }
  }

  mesh.length = 0;
  mesh.normals = new Float32Array(normals);
  mesh.vertices = new Float32Array(vertices);
  mesh.indices = new Uint32Array(indices);
  mesh.vertexCount = indices.length;
  mesh.uniqueVertexCount = indexCounter;
  mesh.triangleCount = Math.floor(indices.length / 3);

  mesh.vertexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.DYNAMIC_DRAW);

  mesh.normalBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.DYNAMIC_DRAW);

  mesh.colorBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.colorBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(colors), gl.STATIC_DRAW);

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
  if (mesh.indexBuffer) gl.deleteBuffer(mesh.indexBuffer);
  mesh.vertexBuffer = null;
  mesh.normalBuffer = null;
  mesh.colorBuffer = null;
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
   * @returns {Array}
   */
  loadJsonMeshes(json, scale = 1) {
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

      for (let layerIndex = 0; layerIndex < layersData.length; layerIndex++) {
        const layer = layersData[layerIndex];

        for (let i = 0; i < gSize; i++) {
          for (let j = 0; j < gSize; j++) {
            const cellIndex = i * gSize + j;
            const val = layer[cellIndex] || 0;
            if (val === 0) continue;

            const color = colors[val - 1] || { r: 0, g: 0, b: 0, a: 1 };
            const hiddenFaces = {
              bottom: i < gSize - 1 && layer[(i + 1) * gSize + j] !== 0,
              top: i > 0 && layer[(i - 1) * gSize + j] !== 0,
              right: j > 0 && layer[i * gSize + (j - 1)] !== 0,
              left: j < gSize - 1 && layer[i * gSize + (j + 1)] !== 0,
              front: layerIndex > 0 && sprites[s][layerIndex - 1][cellIndex] !== 0,
              back: layerIndex < layersData.length - 1 && sprites[s][layerIndex + 1][cellIndex] !== 0,
            };

            const baseName = json.nameBase || '';
            if (
              baseName !== 'ardilla' &&
              !baseName.startsWith('bomberAnim') &&
              !baseName.startsWith('pinkBomberAnim')
            ) {
              hiddenFaces.bottom = true;
            }

            let tris = [];
            if (this.roundType === RoundType.Edges) {
              tris = createRoundedCubeTriangles(
                j * scale * this.cellSpacingFactor,
                i * scale * this.cellSpacingFactor,
                layerIndex * scale * this.cellSpacingFactor,
                scale,
                this.subdivisions,
                this.roundingFactor,
                hiddenFaces
              );
            } else {
              tris = createBulgedCubeTriangles(
                j * scale * this.cellSpacingFactor,
                i * scale * this.cellSpacingFactor,
                layerIndex * scale * this.cellSpacingFactor,
                scale,
                this.bulgeAmount,
                this.isInwardFaces || this.roundType === RoundType.InvertedFaces,
                hiddenFaces,
                this.subdivisions
              );
            }

            for (const tri of tris) {
              tri.color = color;
              spriteTris.push(tri);
            }
          }
        }
      }

      const spriteMesh = createMeshData(spriteTris, `${json.nameBase || 'sprite'}_${s}`, this.globalScale);
      meshesArray.push(spriteMesh);
    }

    return meshesArray;
  }

  /**
   * Carga un modelo `.json`, centra sobre el suelo, aplica material, calcula normales y sube a WebGL2.
   * @param {string} path Ruta al archivo `.json`.
   * @param {string} [materialType=MaterialType.Plastic] Clave en `MATERIAL_PRESETS`.
   * @param {object} [extras={}] Propiedades extra (`scale`, `rotation`, `quality`, etc.).
   * @returns {Promise<Array>} Lista de mallas (o frames animados).
   */
  async loadJsonToProgram(path, materialType = MaterialType.Plastic, extras = {}) {
    const json = await this.parseJsonFile(path);
    if (!json) {
      console.error('Could not load or parse JSON:', path);
      return [];
    }

    const fileName = path.split('/').pop() || 'sprite.json';
    json.nameBase = fileName.split('.')[0];

    const meshList = this.loadJsonMeshes(json);

    meshList.forEach((mesh) => {
      centerMeshOnGround(mesh);
      mesh.position = { x: 0, y: 0, z: 0 };
      mesh.rotation = { x: 0, y: 0, z: 0 };
      mesh.scale = this.globalScale;
      mesh.lightDir = [1.0, 1.0, 1.0];
      mesh.viewPos = [0.0, 0.0, 0.0];
      mesh.ambientColor = [0.9, 0.9, 0.9];
      mesh.lightColor = [1.0, 1.0, 0.95];

      Object.assign(mesh, MATERIAL_PRESETS[materialType] || MATERIAL_PRESETS.plastic);
      Object.assign(mesh, extras);

      if (extras.quality) {
        mesh.quality = extras.quality;
        mesh.name = `${mesh.name}_${extras.quality}`;
      }

      precalcularNormal(mesh);
      if (this.gl) {
        uploadMeshToGPU(mesh, this.gl);
      }
      this.meshes.push(mesh);
    });

    return meshList;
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
        bottom: true,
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
