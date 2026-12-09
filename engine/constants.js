export const RADIAN = Math.PI / 180;

export const DOTS_OFF_STEP = 1;
export const DOTS_ON_STEP = 2;
export const MAX_POINT_LIGHTS = 8;

export const MaterialType = Object.freeze({
  Metal: 'metal',
  Plastic: 'plastic',
  Matte: 'matte',
});

export const RoundType = Object.freeze({
  Edges: 'edges',
  Faces: 'faces',
  InvertedFaces: 'invertedFaces',
});

export const ShadowResolution = Object.freeze({
  Off: 0,
  Low: 1024,
  Medium: 2048,
  High: 4096,
});

export const LightingMode = Object.freeze({
  Vertex: 'vertex',
  Pixel: 'pixel',
});

export const MATERIAL_PRESETS = Object.freeze({
  metal: Object.freeze({
    ambientStrength: 0.3,
    diffuseStrength: 0.0,
    specularStrength: 2.0,
    shininess: 4,
    metallic: 0.0,
    roughness: 0.24,
  }),
  plastic: Object.freeze({
    ambientStrength: 0.64,
    diffuseStrength: 1.0,
    specularStrength: 0.95,
    shininess: 6,
    metallic: 0.0,
    roughness: 0.35,
  }),
  matte: Object.freeze({
    ambientStrength: 0.6,
    diffuseStrength: 0.6,
    specularStrength: 0.0,
    shininess: 1,
    metallic: 0.0,
    roughness: 0.9,
  }),
});

export const GEOMETRY_PRESETS = Object.freeze({
  1: Object.freeze({
    subdivisions: 5,
    roundingFactor: 0.25,
    cellSpacingFactor: 0.6,
    bulgeAmount: 0.1,
  }),
  2: Object.freeze({
    subdivisions: 6,
    roundingFactor: 0.25,
    cellSpacingFactor: 0.6,
    bulgeAmount: 0.2,
  }),
  3: Object.freeze({
    subdivisions: 9,
    roundingFactor: 0.25,
    cellSpacingFactor: 0.6,
    bulgeAmount: 0.3,
  }),
  4: Object.freeze({
    subdivisions: 12,
    roundingFactor: 0.16,
    cellSpacingFactor: 0.85,
    bulgeAmount: 0.4,
  }),
  5: Object.freeze({
    subdivisions: 16,
    roundingFactor: 0.18,
    cellSpacingFactor: 0.76,
    bulgeAmount: 0.5,
  }),
});

export const RAW_VOXEL_PRESET = Object.freeze({
  subdivisions: 1,
  roundingFactor: 0,
  cellSpacingFactor: 1,
  bulgeAmount: 0,
});

export const MODEL_PRESETS = Object.freeze([
  {
    id: 'bomber_lights',
    label: 'Bomber lights',
    category: 'Characters',
    path: 'obj/bomber_lights.json',
    geometryIndex: 3,
    roundType: RoundType.Edges,
    material: MaterialType.Plastic,
    scale: 4.3,
    rotation: { x: -RADIAN * 90, y: 0, z: 0 },
    animationSpeed: 80,
  },
  {
    id: 'tree',
    label: 'Tree',
    category: 'Trees & Foliage',
    path: 'obj/tree.json',
    geometryIndex: 3,
    roundType: RoundType.Edges,
    material: MaterialType.Plastic,
    scale: 3 * 1.1,
    quality: 'Med',
    rotation: { x: 0, y: 0, z: 0 },
  },
  {
    id: 'espada',
    label: 'Espada',
    category: 'Weapons',
    path: 'obj/espada.json',
    geometryIndex: 4,
    roundType: RoundType.Edges,
    material: MaterialType.Metal,
    scale: 1,
    rotation: { x: 0, y: 0, z: 0 },
    animationSpeed: 120,
  },
]);
