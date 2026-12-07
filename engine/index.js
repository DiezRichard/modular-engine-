/**
 * @module air-engine
 * @author Richard Diez
 * Punto de entrada público de Air Engine (motor WebGL2 modular estilo Three.js).
 */

export {
  DOTS_OFF_STEP,
  DOTS_ON_STEP,
  GEOMETRY_PRESETS,
  LightingMode,
  MATERIAL_PRESETS,
  MAX_POINT_LIGHTS,
  MODEL_PRESETS,
  MaterialType,
  RADIAN,
  RAW_VOXEL_PRESET,
  RoundType,
  ShadowResolution,
} from './constants.js';

export {
  Object3D,
  Group,
  PointLight,
  Scene,
  PerspectiveCamera,
  OrbitControls,
  Raycaster,
  normalizeColorRGB,
} from './scene.js';

export {
  VoxelEngine,
  VoxelRenderer,
} from './renderer.js';

export {
  VoxelModelLoader,
  createMeshData,
  createBulgedCubeTriangles,
  createRoundedCubeTriangles,
  createNameFilter,
  parseJsonFile,
  generateIBO,
  uploadMeshToGPU,
  disposeMesh,
} from './model-loader.js';

export {
  DRAFT_ID,
  VoxelProjectDB,
} from './project-db.js';

export {
  centerMesh,
  centerMeshOnGround,
  computeRotationMatrix,
  computeRotationMatrixXYZ,
  createRotationMatrix,
  getMeshesBounds,
  intersectRayTriangle,
  invertMatrix4,
  lookAt,
  matrixMultiply,
  multiplyMatrices,
  orthoMatrixRowMajor,
  precalcularNormal,
  toWorldView,
  transformDirMatrix4,
  transformPointMatrix4,
  transposeMatrix,
  unprojectScreenRay,
  updateMeshNormals,
} from './math.js';

export { exportMeshesToGLB } from './glb-exporter.js';
