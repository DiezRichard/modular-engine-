import { MATERIAL_PRESETS } from './constants.js';
import { computeRotationMatrixXYZ } from './math.js';

const GLTF_COMPONENT_FLOAT = 5126;
const GLTF_COMPONENT_USHORT = 5123;
const GLTF_COMPONENT_UINT = 5125;
const GLTF_ARRAY_BUFFER = 34962;
const GLTF_ELEMENT_ARRAY_BUFFER = 34963;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function srgbToLinear(c) {
  const x = clamp(c, 0, 1);
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function parseHexColorLinear(hex) {
  const m = typeof hex === 'string' ? hex.trim().match(/^#?([0-9a-f]{6})$/i) : null;
  if (!m) return [1, 0.6, 0.18];
  const val = m[1];
  return [
    srgbToLinear(parseInt(val.slice(0, 2), 16) / 255),
    srgbToLinear(parseInt(val.slice(2, 4), 16) / 255),
    srgbToLinear(parseInt(val.slice(4, 6), 16) / 255),
  ];
}

function rotationXYZToQuaternion(rotX = 0, rotY = 0, rotZ = 0) {
  const m = computeRotationMatrixXYZ(rotX, rotY, rotZ);
  const m00 = m[0][0], m01 = m[0][1], m02 = m[0][2];
  const m10 = m[1][0], m11 = m[1][1], m12 = m[1][2];
  const m20 = m[2][0], m21 = m[2][1], m22 = m[2][2];

  const trace = m00 + m11 + m22;
  let x = 0, y = 0, z = 0, w = 1;

  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    w = 0.25 / s;
    x = (m21 - m12) * s;
    y = (m02 - m20) * s;
    z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m00 - m11 - m22);
    w = (m21 - m12) / s;
    x = 0.25 * s;
    y = (m01 + m10) / s;
    z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m00 - m22);
    w = (m02 - m20) / s;
    x = (m01 + m10) / s;
    y = 0.25 * s;
    z = (m12 + m21) / s;
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m00 - m11);
    w = (m10 - m01) / s;
    x = (m02 + m20) / s;
    y = (m12 + m21) / s;
    z = 0.25 * s;
  }

  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}

function resolvePbrParams(materialPreset, materialProps = {}) {
  const preset = materialPreset ? String(materialPreset).toLowerCase() : '';
  if (preset === 'metal') {
    return { metallicFactor: 0.9, roughnessFactor: 0.24 };
  }
  if (preset && MATERIAL_PRESETS[preset]) {
    return {
      metallicFactor: MATERIAL_PRESETS[preset].metallic,
      roughnessFactor: MATERIAL_PRESETS[preset].roughness,
    };
  }

  if (
    preset !== 'custom' &&
    Number.isFinite(materialProps?.metallic) &&
    Number(materialProps.metallic) > 0.01 &&
    Number.isFinite(materialProps?.roughness)
  ) {
    return {
      metallicFactor: clamp(Number(materialProps.metallic), 0, 1),
      roughnessFactor: clamp(Number(materialProps.roughness), 0.04, 1),
    };
  }

  const fallback = MATERIAL_PRESETS.plastic;
  const diffuse = Number(materialProps?.diffuseStrength ?? fallback.diffuseStrength);
  const spec = Number(materialProps?.specularStrength ?? fallback.specularStrength);
  const shininess = Number(materialProps?.shininess ?? fallback.shininess);
  const isMetallicLike =
    (spec >= 1.25 && diffuse <= 0.15) ||
    (spec >= 1.25 && shininess >= 5) ||
    (shininess >= 12 && spec >= 0.8);
  const metallicFactor = isMetallicLike ? 0.9 : 0.0;
  const roughnessFactor = isMetallicLike
    ? 0.24
    : clamp(
        0.88 - (Math.log2(Math.max(1, shininess)) / 6) * 0.55 - spec * 0.15,
        0.14,
        0.95
      );
  return { metallicFactor, roughnessFactor };
}

function buildPrimitiveBuffers(mesh, wantEmissive) {
  const srcVerts = mesh.vertices;
  const srcNormals = mesh.normals;
  const srcColors = mesh.colors;
  const srcIndices = mesh.indices;
  const weights = mesh.emissiveWeights;

  if (!srcVerts || !srcIndices || srcIndices.length < 3) return null;

  const remap = new Int32Array(Math.floor(srcVerts.length / 3)).fill(-1);
  const positions = [];
  const normals = [];
  const colors = [];
  const outIndices = [];

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let nextVertIdx = 0;

  const mapVertex = (origIdx) => {
    let dst = remap[origIdx];
    if (dst !== -1) return dst;

    dst = nextVertIdx++;
    remap[origIdx] = dst;

    const pBase = origIdx * 3;
    const vx = srcVerts[pBase];
    const vy = srcVerts[pBase + 1];
    const vz = srcVerts[pBase + 2];
    positions.push(vx, vy, vz);
    if (vx < minX) minX = vx;
    if (vy < minY) minY = vy;
    if (vz < minZ) minZ = vz;
    if (vx > maxX) maxX = vx;
    if (vy > maxY) maxY = vy;
    if (vz > maxZ) maxZ = vz;

    let nx = srcNormals ? srcNormals[pBase] : 0;
    let ny = srcNormals ? srcNormals[pBase + 1] : 1;
    let nz = srcNormals ? srcNormals[pBase + 2] : 0;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen > 1e-5) {
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }
    normals.push(nx, ny, nz);

    if (srcColors && srcColors.length >= (origIdx + 1) * 4) {
      const cBase = origIdx * 4;
      colors.push(
        srgbToLinear(srcColors[cBase]),
        srgbToLinear(srcColors[cBase + 1]),
        srgbToLinear(srcColors[cBase + 2]),
        clamp(srcColors[cBase + 3], 0, 1)
      );
    } else {
      colors.push(0.5, 0.5, 0.5, 1.0);
    }

    return dst;
  };

  for (let i = 0; i < srcIndices.length; i += 3) {
    const i0 = srcIndices[i];
    const i1 = srcIndices[i + 1];
    const i2 = srcIndices[i + 2];

    const isEmissiveTri = weights
      ? ((weights[i0] || 0) + (weights[i1] || 0) + (weights[i2] || 0)) / 3 > 0.5
      : false;

    if (isEmissiveTri !== wantEmissive) continue;

    outIndices.push(mapVertex(i0), mapVertex(i1), mapVertex(i2));
  }

  if (outIndices.length === 0 || nextVertIdx === 0) return null;

  const useUint32 = nextVertIdx > 65535;
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: useUint32 ? new Uint32Array(outIndices) : new Uint16Array(outIndices),
    indexComponentType: useUint32 ? GLTF_COMPONENT_UINT : GLTF_COMPONENT_USHORT,
    vertexCount: nextVertIdx,
    indexCount: outIndices.length,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  };
}

/**
 * Exports one or more Air Engine meshes into a glTF 2.0 binary (`.glb`) buffer.
 * Supports vertex colors (converted to linear RGB), PBR materials, emissive voxel groups,
 * root transforms, and multi-frame STEP scale animation.
 * @param {Array<object>} meshes Array of uploaded Air Engine meshes.
 * @param {object} [options={}]
 * @returns {Uint8Array} Binary `.glb` payload.
 */
export function exportMeshesToGLB(meshes, options = {}) {
  const inputMeshes = Array.isArray(meshes) ? meshes.filter(Boolean) : [];
  const frameMode = options.frameMode === 'active' ? 'active' : 'all';
  const activeIdx = clamp(
    Math.round(Number(options.activeFrameIndex ?? 0)),
    0,
    Math.max(0, inputMeshes.length - 1)
  );
  const targetMeshes =
    inputMeshes.length > 1 && frameMode === 'active'
      ? [inputMeshes[activeIdx]]
      : inputMeshes;

  const modelName = String(options.name || 'air_engine_model').trim() || 'air_engine_model';
  const refMesh = targetMeshes.find((m) => m.vertexCount > 0) || targetMeshes[0] || {};

  const { metallicFactor, roughnessFactor } = resolvePbrParams(
    options.materialPreset || refMesh.materialPreset,
    options.materialProps || refMesh
  );

  const lightCfg = options.lightConfig || null;
  const emissiveStrength = clamp(Number(lightCfg?.emissive ?? refMesh.baseEmissiveIntensity ?? 0.5), 0, 1);
  const emissiveLinear = parseHexColorLinear(lightCfg?.color || '#ff9d2e');
  const emissiveFactor = [
    emissiveLinear[0] * Math.max(0.15, emissiveStrength),
    emissiveLinear[1] * Math.max(0.15, emissiveStrength),
    emissiveLinear[2] * Math.max(0.15, emissiveStrength),
  ];

  const binChunks = [];
  let binByteLength = 0;

  const bufferViews = [];
  const accessors = [];

  const appendBinData = (typedArray, target) => {
    const rawBytes = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (rawBytes.byteLength % 4)) % 4;
    const bvIndex = bufferViews.length;
    const bv = {
      buffer: 0,
      byteOffset: binByteLength,
      byteLength: rawBytes.byteLength,
    };
    if (target) bv.target = target;
    bufferViews.push(bv);

    binChunks.push(rawBytes);
    if (pad > 0) binChunks.push(new Uint8Array(pad));
    binByteLength += rawBytes.byteLength + pad;
    return bvIndex;
  };

  const addAccessor = (typedArray, componentType, type, count, target, minMax = null) => {
    const bufferView = appendBinData(typedArray, target);
    const acc = {
      bufferView,
      componentType,
      count,
      type,
    };
    if (minMax) {
      acc.min = minMax.min;
      acc.max = minMax.max;
    }
    const idx = accessors.length;
    accessors.push(acc);
    return idx;
  };

  const materials = [
    {
      name: `${String(options.materialPreset || 'plastic')}_base`,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor,
        roughnessFactor,
      },
    },
  ];
  let emissiveMatIndex = -1;

  const gltfMeshes = [];
  const frameMeshIndices = [];

  for (let f = 0; f < targetMeshes.length; f++) {
    const mesh = targetMeshes[f];
    const basePrim = buildPrimitiveBuffers(mesh, false);
    const glowPrim = buildPrimitiveBuffers(mesh, true);
    const primEntries = [];

    if (basePrim) {
      primEntries.push({ prim: basePrim, materialIndex: 0 });
    }
    if (glowPrim) {
      if (emissiveMatIndex === -1) {
        emissiveMatIndex = materials.length;
        materials.push({
          name: `${String(options.materialPreset || 'plastic')}_emissive`,
          pbrMetallicRoughness: {
            baseColorFactor: [1, 1, 1, 1],
            metallicFactor,
            roughnessFactor,
          },
          emissiveFactor,
        });
      }
      primEntries.push({ prim: glowPrim, materialIndex: emissiveMatIndex });
    }

    if (primEntries.length === 0) {
      frameMeshIndices.push(-1);
      continue;
    }

    const gltfPrimitives = primEntries.map(({ prim, materialIndex }) => {
      const posAcc = addAccessor(
        prim.positions,
        GLTF_COMPONENT_FLOAT,
        'VEC3',
        prim.vertexCount,
        GLTF_ARRAY_BUFFER,
        { min: prim.min, max: prim.max }
      );
      const normAcc = addAccessor(
        prim.normals,
        GLTF_COMPONENT_FLOAT,
        'VEC3',
        prim.vertexCount,
        GLTF_ARRAY_BUFFER
      );
      const colAcc = addAccessor(
        prim.colors,
        GLTF_COMPONENT_FLOAT,
        'VEC4',
        prim.vertexCount,
        GLTF_ARRAY_BUFFER
      );
      const idxAcc = addAccessor(
        prim.indices,
        prim.indexComponentType,
        'SCALAR',
        prim.indexCount,
        GLTF_ELEMENT_ARRAY_BUFFER
      );

      return {
        attributes: {
          POSITION: posAcc,
          NORMAL: normAcc,
          COLOR_0: colAcc,
        },
        indices: idxAcc,
        material: materialIndex,
        mode: 4, // TRIANGLES
      };
    });

    const meshIdx = gltfMeshes.length;
    gltfMeshes.push({
      name: `${modelName}_frame_${f}`,
      primitives: gltfPrimitives,
    });
    frameMeshIndices.push(meshIdx);
  }

  const pos = refMesh.position || { x: 0, y: 0, z: 0 };
  const rot = refMesh.rotation || { x: 0, y: 0, z: 0 };
  const sc = typeof refMesh.scale === 'number' ? refMesh.scale : 1;
  const quat = rotationXYZToQuaternion(rot.x || 0, rot.y || 0, rot.z || 0);

  const rootNode = {
    name: modelName,
    translation: [Number(pos.x) || 0, Number(pos.y) || 0, Number(pos.z) || 0],
    rotation: quat,
    scale: [sc, sc, sc],
  };

  const nodes = [rootNode];
  const animations = [];

  if (targetMeshes.length <= 1) {
    if (frameMeshIndices[0] !== undefined && frameMeshIndices[0] >= 0) {
      rootNode.mesh = frameMeshIndices[0];
    }
  } else {
    rootNode.children = [];
    const frameCount = targetMeshes.length;
    const dt = Math.max(0.02, (Number(options.animationSpeed) || 120) / 1000);
    const times = new Float32Array(frameCount + 1);
    for (let k = 0; k <= frameCount; k++) {
      times[k] = k * dt;
    }
    const timeAccessor = addAccessor(
      times,
      GLTF_COMPONENT_FLOAT,
      'SCALAR',
      times.length,
      0,
      { min: [0], max: [times[times.length - 1]] }
    );

    const samplers = [];
    const channels = [];

    for (let f = 0; f < frameCount; f++) {
      const nodeIdx = nodes.length;
      const frameNode = {
        name: `${modelName}_frame_${f}`,
        scale: f === 0 ? [1, 1, 1] : [0, 0, 0],
      };
      if (frameMeshIndices[f] >= 0) {
        frameNode.mesh = frameMeshIndices[f];
      }
      nodes.push(frameNode);
      rootNode.children.push(nodeIdx);

      const scaleTrack = new Float32Array((frameCount + 1) * 3);
      for (let k = 0; k <= frameCount; k++) {
        const activeAtKey = (k % frameCount) === f;
        const val = activeAtKey ? 1 : 0;
        scaleTrack[k * 3] = val;
        scaleTrack[k * 3 + 1] = val;
        scaleTrack[k * 3 + 2] = val;
      }

      const outputAccessor = addAccessor(
        scaleTrack,
        GLTF_COMPONENT_FLOAT,
        'VEC3',
        frameCount + 1,
        0
      );

      const samplerIdx = samplers.length;
      samplers.push({
        input: timeAccessor,
        interpolation: 'STEP',
        output: outputAccessor,
      });
      channels.push({
        sampler: samplerIdx,
        target: {
          node: nodeIdx,
          path: 'scale',
        },
      });
    }

    animations.push({
      name: 'VoxelAnimation',
      channels,
      samplers,
    });
  }

  const gltf = {
    asset: {
      version: '2.0',
      generator: 'Air Engine',
    },
    scene: 0,
    scenes: [
      {
        name: modelName,
        nodes: [0],
      },
    ],
    nodes,
    materials,
    meshes: gltfMeshes,
    bufferViews,
    accessors,
  };

  if (binByteLength > 0) {
    gltf.buffers = [{ byteLength: binByteLength }];
  }
  if (animations.length > 0) {
    gltf.animations = animations;
  }

  const encoder = new TextEncoder();
  const rawJsonBytes = encoder.encode(JSON.stringify(gltf));
  const jsonPad = (4 - (rawJsonBytes.byteLength % 4)) % 4;
  const jsonChunkLength = rawJsonBytes.byteLength + jsonPad;

  const hasBin = binByteLength > 0;
  const totalLength = 12 + 8 + jsonChunkLength + (hasBin ? 8 + binByteLength : 0);

  const glb = new Uint8Array(totalLength);
  const view = new DataView(glb.buffer);

  // Header
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true); // version 2
  view.setUint32(8, totalLength, true);

  // JSON chunk
  let cursor = 12;
  view.setUint32(cursor, jsonChunkLength, true);
  view.setUint32(cursor + 4, 0x4e4f534a, true); // 'JSON'
  cursor += 8;
  glb.set(rawJsonBytes, cursor);
  for (let i = 0; i < jsonPad; i++) {
    glb[cursor + rawJsonBytes.byteLength + i] = 0x20;
  }
  cursor += jsonChunkLength;

  // BIN chunk
  if (hasBin) {
    view.setUint32(cursor, binByteLength, true);
    view.setUint32(cursor + 4, 0x004e4942, true); // 'BIN\0'
    cursor += 8;
    for (const chunk of binChunks) {
      glb.set(chunk, cursor);
      cursor += chunk.byteLength;
    }
  }

  return glb;
}
