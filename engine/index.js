/**
 * @module voxel-engine
 * Punto de entrada público del motor WebGL2 modular estilo Three.js.
 */

export {
  DOTS_OFF_STEP,
  DOTS_ON_STEP,
  GEOMETRY_PRESETS,
  LightingMode,
  MATERIAL_PRESETS,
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
  Scene,
  PerspectiveCamera,
  OrbitControls,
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
  centerMesh,
  centerMeshOnGround,
  computeRotationMatrix,
  computeRotationMatrixXYZ,
  createRotationMatrix,
  getMeshesBounds,
  lookAt,
  matrixMultiply,
  multiplyMatrices,
  orthoMatrixRowMajor,
  precalcularNormal,
  toWorldView,
  transposeMatrix,
  updateMeshNormals,
} from './math.js';
