import {
  GEOMETRY_PRESETS,
  MATERIAL_PRESETS,
  MaterialType,
  RAW_VOXEL_PRESET,
  RoundType,
  createMeshData,
  getMeshesBounds,
  invertMatrix4,
  precalcularNormal,
  toWorldView,
  transformDirMatrix4,
  transformPointMatrix4,
  uploadMeshToGPU,
} from './engine/index.js';

export const EditorTool = Object.freeze({
  Add: 'add',
  Paint: 'paint',
  Erase: 'erase',
  Eyedropper: 'eyedropper',
  Light: 'light',
});

export function createBlankLayer(gridSize) {
  return new Array(gridSize * gridSize).fill(0);
}

export function createEmptyProject({
  id = `proj_${Date.now()}`,
  name = 'New Voxel Model',
  tag = '',
  gridSize = 24,
  starterCube = true,
} = {}) {
  const gSize = Math.max(4, Math.min(32, Math.round(Number(gridSize) || 24)));
  const layer = createBlankLayer(gSize);
  if (starterCube) {
    const row = gSize - 1;
    const col = Math.floor(gSize / 2);
    layer[row * gSize + col] = 1;
  }

  return {
    id,
    name,
    tag: String(tag || '').trim(),
    gridSize: gSize,
    colorList: ['#38bdf8', '#f59e0b', '#ef4444', '#22c55e', '#f8fafc', '#475569'],
    sprites: [[layer]],
    geometry: {
      preset: 1,
      roundType: RoundType.Edges,
      ...GEOMETRY_PRESETS[1],
    },
    material: {
      preset: MaterialType.Plastic,
      ...MATERIAL_PRESETS[MaterialType.Plastic],
    },
    transform: {
      scale: 1,
      rotation: { x: 0, y: 0, z: 0 },
      position: { x: 0, y: 0, z: 0 },
    },
    animationSpeed: 120,
    lightConfig: {
      color: '#ff9d2e',
      intensity: 2.5,
      distance: 24,
      decay: 1.8,
      emissive: 1.25,
      glow: {
        enabled: false,
        frequency: 1.2,
        intensity: 1.0,
      },
      voxels: [],
    },
  };
}

export function normalizeUnifiedProject(rawJson, fallbackPreset = null) {
  const src = structuredClone(rawJson || {});
  const gSize = Math.max(1, Math.round(Number(src.gridSize) || 24));
  const colorList = Array.isArray(src.colorList) && src.colorList.length > 0
    ? src.colorList.map((c) => String(c))
    : ['#38bdf8'];

  let sprites = Array.isArray(src.sprites) && src.sprites.length > 0
    ? src.sprites
    : [[[...createBlankLayer(gSize)]]];

  sprites = sprites.map((frame) => {
    if (!Array.isArray(frame) || frame.length === 0) return [createBlankLayer(gSize)];
    return frame.map((layer) => {
      const arr = Array.isArray(layer) ? layer.slice(0, gSize * gSize) : [];
      while (arr.length < gSize * gSize) arr.push(0);
      return arr;
    });
  });

  const srcGeom = src.geometry && typeof src.geometry === 'object' ? src.geometry : {};
  const presetKey =
    srcGeom.preset !== undefined
      ? srcGeom.preset
      : fallbackPreset
        ? fallbackPreset.rawPreset
          ? 'raw'
          : fallbackPreset.geometryIndex
        : 2;

  const baseGeom =
    presetKey === 'raw' || presetKey === 0
      ? RAW_VOXEL_PRESET
      : GEOMETRY_PRESETS[Number(presetKey)] || GEOMETRY_PRESETS[2];

  const geometry = {
    preset: presetKey,
    roundType: srcGeom.roundType || (fallbackPreset ? fallbackPreset.roundType : RoundType.Edges),
    subdivisions: Number(srcGeom.subdivisions ?? baseGeom.subdivisions),
    roundingFactor: Number(srcGeom.roundingFactor ?? baseGeom.roundingFactor),
    bulgeAmount: Number(srcGeom.bulgeAmount ?? baseGeom.bulgeAmount),
    cellSpacingFactor: Number(srcGeom.cellSpacingFactor ?? baseGeom.cellSpacingFactor),
  };

  const srcMat = src.material && typeof src.material === 'object' ? src.material : {};
  const matPreset =
    srcMat.preset || (fallbackPreset ? fallbackPreset.material : MaterialType.Plastic);
  const baseMat = MATERIAL_PRESETS[matPreset] || MATERIAL_PRESETS.plastic;
  const material = {
    preset: MATERIAL_PRESETS[matPreset] ? matPreset : 'custom',
    ambientStrength: Number(srcMat.ambientStrength ?? baseMat.ambientStrength),
    diffuseStrength: Number(srcMat.diffuseStrength ?? baseMat.diffuseStrength),
    specularStrength: Number(srcMat.specularStrength ?? baseMat.specularStrength),
    shininess: Number(srcMat.shininess ?? baseMat.shininess),
  };

  const srcTrans = src.transform && typeof src.transform === 'object' ? src.transform : {};
  const rot = srcTrans.rotation || (fallbackPreset ? fallbackPreset.rotation : null) || { x: 0, y: 0, z: 0 };
  const pos = srcTrans.position || { x: 0, y: 0, z: 0 };
  const transform = {
    scale: Number(srcTrans.scale ?? (fallbackPreset ? fallbackPreset.scale : 1)),
    rotation: {
      x: Number(rot.x) || 0,
      y: Number(rot.y) || 0,
      z: Number(rot.z) || 0,
    },
    position: {
      x: Number(pos.x) || 0,
      y: Number(pos.y) || 0,
      z: Number(pos.z) || 0,
    },
  };

  const srcLight = src.lightConfig && typeof src.lightConfig === 'object' ? src.lightConfig : {};
  const srcGlow = srcLight.glow && typeof srcLight.glow === 'object' ? srcLight.glow : {};
  const lightConfig = {
    color: typeof srcLight.color === 'string' ? srcLight.color : '#ff9d2e',
    intensity: Number(srcLight.intensity ?? 2.5),
    distance: Number(srcLight.distance ?? 24),
    decay: Number(srcLight.decay ?? 1.8),
    emissive: Number(srcLight.emissive ?? 1.25),
    glow: {
      enabled: Boolean(srcGlow.enabled ?? srcLight.glowEnabled ?? false),
      frequency: Math.max(0.05, Number(srcGlow.frequency ?? srcLight.glowFrequency ?? 1.2) || 1.2),
      intensity: Math.max(0, Number(srcGlow.intensity ?? srcLight.glowIntensity ?? 1.0) || 0),
    },
    voxels: Array.isArray(srcLight.voxels) ? srcLight.voxels.map((v) => [...v]) : [],
  };

  return {
    id: src.id || (fallbackPreset ? `${fallbackPreset.id}_edit` : `model_${Date.now()}`),
    name: src.name || (fallbackPreset ? `${fallbackPreset.label} (Copy)` : src.id || 'Voxel Project'),
    tag: typeof src.tag === 'string' ? src.tag.trim() : typeof src.category === 'string' ? src.category.trim() : '',
    gridSize: gSize,
    colorList,
    sprites,
    geometry,
    material,
    transform,
    animationSpeed: Number(src.animationSpeed ?? (fallbackPreset?.animationSpeed || 120)),
    lightConfig,
  };
}

export class VoxelEditHistory {
  constructor(maxSteps = 50) {
    this.maxSteps = maxSteps;
    this.undoStack = [];
    this.redoStack = [];
  }

  clear() {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  push(projectSnapshot) {
    this.undoStack.push(structuredClone(projectSnapshot));
    if (this.undoStack.length > this.maxSteps) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  canUndo() {
    return this.undoStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  undo(currentProject) {
    if (this.undoStack.length === 0) return null;
    this.redoStack.push(structuredClone(currentProject));
    return this.undoStack.pop();
  }

  redo(currentProject) {
    if (this.redoStack.length === 0) return null;
    this.undoStack.push(structuredClone(currentProject));
    return this.redoStack.pop();
  }
}

function isUpZDominantTransform(project) {
  const rotX = Math.abs(project?.transform?.rotation?.x || 0) % (Math.PI * 2);
  return rotX > Math.PI * 0.25 && rotX < Math.PI * 0.75;
}

export function resizeProjectGrid(project, newGridSize) {
  const targetSize = Math.max(4, Math.min(32, Math.round(Number(newGridSize) || 24)));
  const oldSize = project.gridSize;
  if (targetSize === oldSize) return;

  const colOffset = Math.floor((targetSize - oldSize) / 2);
  const rowOffset = isUpZDominantTransform(project)
    ? Math.floor((targetSize - oldSize) / 2)
    : targetSize - oldSize; // Anchor bottom to the ground for upright models

  project.sprites = project.sprites.map((frame) =>
    frame.map((oldLayer) => {
      const nextLayer = createBlankLayer(targetSize);
      for (let r = 0; r < oldSize; r++) {
        const nr = r + rowOffset;
        if (nr < 0 || nr >= targetSize) continue;
        for (let c = 0; c < oldSize; c++) {
          const nc = c + colOffset;
          if (nc < 0 || nc >= targetSize) continue;
          nextLayer[nr * targetSize + nc] = oldLayer[r * oldSize + c] || 0;
        }
      }
      return nextLayer;
    })
  );

  if (project.lightConfig && Array.isArray(project.lightConfig.voxels)) {
    project.lightConfig.voxels = project.lightConfig.voxels
      .map(([s, l, r, c]) => [s, l, r + rowOffset, c + colOffset])
      .filter(([, , nr, nc]) => nr >= 0 && nr < targetSize && nc >= 0 && nc < targetSize);
  }

  project.gridSize = targetSize;
}

export function expandProjectForEditor(project, minGridSize = 24) {
  if (!project) return project;
  const targetSize = Math.max(4, Math.min(32, Math.round(Number(minGridSize) || 24)));
  if (project.gridSize < targetSize) {
    resizeProjectGrid(project, targetSize);
  }
  return project;
}

export function compactProjectToBounds(project) {
  const src = structuredClone(project);
  const oldSize = Math.max(1, Math.round(Number(src.gridSize) || 24));
  const sprites = Array.isArray(src.sprites) && src.sprites.length > 0 ? src.sprites : [[createBlankLayer(oldSize)]];

  let minLayer = Infinity;
  let maxLayer = -1;
  let minRow = Infinity;
  let maxRow = -1;
  let minCol = Infinity;
  let maxCol = -1;

  for (let s = 0; s < sprites.length; s++) {
    const frame = sprites[s] || [];
    for (let l = 0; l < frame.length; l++) {
      const layer = frame[l] || [];
      for (let r = 0; r < oldSize; r++) {
        const rowBase = r * oldSize;
        for (let c = 0; c < oldSize; c++) {
          if ((layer[rowBase + c] || 0) !== 0) {
            if (l < minLayer) minLayer = l;
            if (l > maxLayer) maxLayer = l;
            if (r < minRow) minRow = r;
            if (r > maxRow) maxRow = r;
            if (c < minCol) minCol = c;
            if (c > maxCol) maxCol = c;
          }
        }
      }
    }
  }

  if (maxLayer < 0 || maxRow < 0 || maxCol < 0) {
    const fallbackSize = 4;
    src.gridSize = fallbackSize;
    src.sprites = sprites.map(() => [createBlankLayer(fallbackSize)]);
    if (src.lightConfig && Array.isArray(src.lightConfig.voxels)) {
      src.lightConfig.voxels = [];
    }
    return src;
  }

  const usedWidth = maxCol - minCol + 1;
  const usedHeight = maxRow - minRow + 1;
  const nextGridSize = Math.max(1, usedWidth, usedHeight);
  const layerCount = maxLayer - minLayer + 1;

  const destColOffset = Math.floor((nextGridSize - usedWidth) / 2);
  const destRowOffset = isUpZDominantTransform(src)
    ? Math.floor((nextGridSize - usedHeight) / 2)
    : nextGridSize - usedHeight;

  src.sprites = sprites.map((frame) => {
    const outFrame = [];
    for (let nl = 0; nl < layerCount; nl++) {
      const oldLayer = frame[minLayer + nl];
      const nextLayer = createBlankLayer(nextGridSize);
      if (oldLayer) {
        for (let r = minRow; r <= maxRow; r++) {
          const nr = r - minRow + destRowOffset;
          const oldBase = r * oldSize;
          const newBase = nr * nextGridSize;
          for (let c = minCol; c <= maxCol; c++) {
            const nc = c - minCol + destColOffset;
            nextLayer[newBase + nc] = oldLayer[oldBase + c] || 0;
          }
        }
      }
      outFrame.push(nextLayer);
    }
    return outFrame;
  });

  if (src.lightConfig && Array.isArray(src.lightConfig.voxels)) {
    src.lightConfig.voxels = src.lightConfig.voxels
      .map(([s, l, r, c]) => [s, l - minLayer, r - minRow + destRowOffset, c - minCol + destColOffset])
      .filter(([s, nl, nr, nc]) => {
        if (s < 0 || s >= src.sprites.length) return false;
        if (nl < 0 || nl >= layerCount) return false;
        if (nr < 0 || nr >= nextGridSize || nc < 0 || nc >= nextGridSize) return false;
        return (src.sprites[s][nl][nr * nextGridSize + nc] || 0) !== 0;
      });
  }

  src.gridSize = nextGridSize;
  return src;
}

export function setVoxelAt(project, spriteIdx, layerIdx, row, col, colorIndex) {
  const gSize = project.gridSize;
  if (row < 0 || row >= gSize || col < 0 || col >= gSize) {
    return { changed: false, reason: 'out-of-bounds' };
  }

  const frame = project.sprites[spriteIdx];
  if (!frame) return { changed: false, reason: 'invalid-frame' };

  let targetLayer = layerIdx;
  if (targetLayer < 0) {
    const prependCount = -targetLayer;
    for (let k = 0; k < prependCount; k++) {
      frame.unshift(createBlankLayer(gSize));
    }
    if (project.lightConfig && Array.isArray(project.lightConfig.voxels)) {
      project.lightConfig.voxels = project.lightConfig.voxels.map(([s, l, r, c]) =>
        s === spriteIdx ? [s, l + prependCount, r, c] : [s, l, r, c]
      );
    }
    targetLayer = 0;
  } else if (targetLayer >= frame.length) {
    while (frame.length <= targetLayer) {
      frame.push(createBlankLayer(gSize));
    }
  }

  const cellIdx = row * gSize + col;
  const prevVal = frame[targetLayer][cellIdx] || 0;
  if (prevVal === colorIndex) {
    return { changed: false, layer: targetLayer, row, col };
  }

  frame[targetLayer][cellIdx] = colorIndex;

  if (colorIndex === 0 && project.lightConfig && Array.isArray(project.lightConfig.voxels)) {
    project.lightConfig.voxels = project.lightConfig.voxels.filter(
      ([s, l, r, c]) => !(s === spriteIdx && l === targetLayer && r === row && c === col)
    );
  }

  return { changed: true, layer: targetLayer, row, col };
}

export function getVoxelAt(project, spriteIdx, layerIdx, row, col) {
  const gSize = project.gridSize;
  const frame = project.sprites[spriteIdx];
  if (!frame || layerIdx < 0 || layerIdx >= frame.length || row < 0 || row >= gSize || col < 0 || col >= gSize) {
    return 0;
  }
  return frame[layerIdx][row * gSize + col] || 0;
}

export function computeAdjacentCellFromHit(hit) {
  if (!hit || !hit.voxelKey || !hit.localPoint || !hit.mesh?.voxelCenters) return null;
  const center = hit.mesh.voxelCenters.get(hit.voxelKey);
  if (!center) return null;

  const [layer, row, col] = hit.voxelKey.split(',').map(Number);
  const dx = hit.localPoint[0] - center[0];
  const dy = hit.localPoint[1] - center[1];
  const dz = hit.localPoint[2] - center[2];

  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const az = Math.abs(dz);

  let dLayer = 0;
  let dRow = 0;
  let dCol = 0;
  if (ax >= ay && ax >= az) {
    dCol = dx >= 0 ? 1 : -1;
  } else if (ay >= ax && ay >= az) {
    dRow = dy >= 0 ? -1 : 1;
  } else {
    dLayer = dz >= 0 ? 1 : -1;
  }

  return {
    layer: layer + dLayer,
    row: row + dRow,
    col: col + dCol,
  };
}

export function intersectRayWithFloorGrid(ray, mesh, project, spriteIdx) {
  if (!ray || Math.abs(ray.direction[1]) < 1e-5) return null;
  const t = -ray.origin[1] / ray.direction[1];
  if (t <= 0) return null;

  const worldHit = [
    ray.origin[0] + ray.direction[0] * t,
    0,
    ray.origin[2] + ray.direction[2] * t,
  ];

  const gSize = project.gridSize;
  const sp = project.geometry?.cellSpacingFactor ?? 0.6;
  const scale = project.transform?.scale ?? 1;
  const rot = project.transform?.rotation || { x: 0, y: 0, z: 0 };

  const hasGeometry = mesh && mesh.centeringOffset && mesh.vertexCount > 0;
  const refNode = hasGeometry
    ? mesh
    : {
        position: { x: 0, y: 0, z: 0 },
        rotation: rot,
        scale,
      };
  const modelMat = (mesh && mesh.modelMatrix) || toWorldView(refNode);
  const invMat = invertMatrix4(modelMat);
  if (!invMat) return null;

  const localHit = transformPointMatrix4(worldHit, invMat);
  const localUp = transformDirMatrix4([0, 1, 0], invMat);
  const upZDominant = Math.abs(localUp[2]) > Math.abs(localUp[1]) && Math.abs(localUp[2]) > Math.abs(localUp[0]);

  const centerOffset = ((gSize - 1) * sp + 1.0) * 0.5;
  const offsetX = hasGeometry ? mesh.centeringOffset.offsetX : centerOffset;
  const offsetZ = hasGeometry ? mesh.centeringOffset.offsetZ : centerOffset;

  if (upZDominant) {
    // Modelo acostado (ej. rotación -90° en X): Z local es altura, Y local es profundidad en el suelo
    const rawX = localHit[0] + offsetX;
    const rawY = hasGeometry ? localHit[1] + mesh.centeringOffset.minY : localHit[1] - centerOffset;
    const col = Math.round((rawX - 0.5) / sp);
    const row = Math.round((-rawY - 0.5) / sp);
    const targetLayer = localUp[2] >= 0 ? 0 : Math.max(0, (project.sprites[spriteIdx]?.length || 1) - 1);
    if (col < 0 || col >= gSize || row < 0 || row >= gSize) return null;
    return { layer: targetLayer, row, col, spriteIdx };
  }

  // Modelo vertical estándar: Y local es altura, X/Z locales están en el suelo
  const rawX = localHit[0] + offsetX;
  const rawZ = localHit[2] + offsetZ;
  const col = Math.round((rawX - 0.5) / sp);
  const layer = Math.round((rawZ - 0.5) / sp);
  const targetRow = hasGeometry
    ? Math.max(0, Math.min(gSize - 1, Math.round((-mesh.centeringOffset.minY - 1.0) / sp)))
    : gSize - 1;

  if (col < 0 || col >= gSize) return null;
  if (!hasGeometry && (layer < 0 || layer >= gSize)) return null;

  return { layer, row: targetRow, col, spriteIdx };
}

export function buildEditorFloorGridMesh(gl, project, activeMesh) {
  const gSize = project.gridSize;
  const sp = project.geometry?.cellSpacingFactor ?? 0.6;
  const scale = project.transform?.scale ?? 1;
  const cellStep = sp * scale;

  const hasGeometry = activeMesh && activeMesh.centeringOffset && activeMesh.vertexCount > 0;
  let minX = -gSize * 0.5 * cellStep;
  let minZ = -gSize * 0.5 * cellStep;

  if (hasGeometry) {
    const rotX = Math.abs(activeMesh.rotation?.x || 0);
    const upZDominant = rotX > Math.PI * 0.25 && rotX < Math.PI * 0.75;
    const { offsetX, offsetZ } = activeMesh.centeringOffset;
    const startCol = Math.round((offsetX - 0.5) / sp) - Math.floor(gSize / 2);
    minX = ((startCol - 0.5) * sp + 0.5 - offsetX) * scale;

    if (upZDominant) {
      const bounds = getMeshesBounds([activeMesh]);
      minZ = bounds.center.z - gSize * 0.5 * cellStep;
    } else {
      const startLayer = Math.round((offsetZ - 0.5) / sp) - Math.floor(gSize / 2);
      minZ = ((startLayer - 0.5) * sp + 0.5 - offsetZ) * scale;
    }
  }

  const maxX = minX + gSize * cellStep;
  const maxZ = minZ + gSize * cellStep;

  const lineColor = { r: 0.31, g: 0.39, b: 0.49, a: 1.0 };
  const borderColor = { r: 0.45, g: 0.58, b: 0.72, a: 1.0 };
  const halfThick = Math.max(0.014, cellStep * 0.032);
  const y = 0.003;

  const tris = [];
  const addLineQuad = (x0, z0, x1, z1, color) => {
    const v0 = { x: x0, y, z: z0 };
    const v1 = { x: x0, y, z: z1 };
    const v2 = { x: x1, y, z: z1 };
    const v3 = { x: x1, y, z: z0 };
    const tri1 = [{ ...v0 }, { ...v1 }, { ...v2 }];
    const tri2 = [{ ...v0 }, { ...v2 }, { ...v3 }];
    tri1.color = color;
    tri2.color = color;
    tris.push(tri1, tri2);
  };

  for (let i = 0; i <= gSize; i++) {
    const isBorder = i === 0 || i === gSize;
    const color = isBorder ? borderColor : lineColor;
    const t = isBorder ? halfThick * 1.4 : halfThick;

    const x = minX + i * cellStep;
    addLineQuad(x - t, minZ - t, x + t, maxZ + t, color);

    const z = minZ + i * cellStep;
    addLineQuad(minX - t, z - t, maxX + t, z + t, color);
  }

  const gridMesh = createMeshData(tris, 'editorFloorGrid', 1);
  gridMesh.rotation = { x: 0, y: 0, z: 0 };
  gridMesh.position = { x: 0, y: 0, z: 0 };
  Object.assign(gridMesh, MATERIAL_PRESETS.matte, {
    ambientStrength: 1.0,
    diffuseStrength: 0.0,
    specularStrength: 0.0,
    castShadow: false,
  });

  precalcularNormal(gridMesh);
  uploadMeshToGPU(gridMesh, gl);
  return gridMesh;
}
