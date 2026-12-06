import {
  Group,
  LightingMode,
  MATERIAL_PRESETS,
  MODEL_PRESETS,
  MaterialType,
  OrbitControls,
  PerspectiveCamera,
  Raycaster,
  Scene,
  ShadowResolution,
  VoxelModelLoader,
  VoxelRenderer,
  createMeshData,
  disposeMesh,
  getMeshesBounds,
  precalcularNormal,
  uploadMeshToGPU,
} from './engine/index.js';

const canvas = document.getElementById('viewportCanvas');
const loadingOverlay = document.getElementById('loadingOverlay');
const errorOverlay = document.getElementById('errorOverlay');
const errorMessageEl = document.getElementById('errorMessage');

const modelSelect = document.getElementById('modelSelect');
const restorePresetBtn = document.getElementById('restorePresetBtn');
const autoRotateBtn = document.getElementById('autoRotateBtn');
const resetViewBtn = document.getElementById('resetViewBtn');
const togglePanelBtn = document.getElementById('togglePanelBtn');
const inspectorPanel = document.getElementById('inspectorPanel');

const animSection = document.getElementById('animSection');
const animToggleBtn = document.getElementById('animToggleBtn');
const animStepBtn = document.getElementById('animStepBtn');
const animFrameLabel = document.getElementById('animFrameLabel');

const geometryButtons = Array.from(document.querySelectorAll('[data-geom]'));
const roundButtons = Array.from(document.querySelectorAll('[data-round]'));
const materialButtons = Array.from(document.querySelectorAll('[data-material]'));
const lightingButtons = Array.from(document.querySelectorAll('[data-lighting]'));
const shadowButtons = Array.from(document.querySelectorAll('[data-shadow]'));
const resButtons = Array.from(document.querySelectorAll('[data-res]'));
const groundButtons = Array.from(document.querySelectorAll('[data-ground]'));

const customGeomControls = document.getElementById('customGeomControls');
const sliderSubdiv = document.getElementById('sliderSubdiv');
const sliderRounding = document.getElementById('sliderRounding');
const sliderBulge = document.getElementById('sliderBulge');
const sliderSpacing = document.getElementById('sliderSpacing');

const customMaterialControls = document.getElementById('customMaterialControls');
const sliderAmbient = document.getElementById('sliderAmbient');
const sliderDiffuse = document.getElementById('sliderDiffuse');
const sliderSpecular = document.getElementById('sliderSpecular');
const sliderShininess = document.getElementById('sliderShininess');
const valAmbient = document.getElementById('valAmbient');
const valDiffuse = document.getElementById('valDiffuse');
const valSpecular = document.getElementById('valSpecular');
const valShininess = document.getElementById('valShininess');

const readoutSubdiv = document.getElementById('readoutSubdiv');
const readoutRound = document.getElementById('readoutRound');
const readoutBulge = document.getElementById('readoutBulge');
const readoutSpacing = document.getElementById('readoutSpacing');
const readoutVerts = document.getElementById('readoutVerts');
const readoutTris = document.getElementById('readoutTris');
const readoutScale = document.getElementById('readoutScale');

const selectedCubesBadge = document.getElementById('selectedCubesBadge');
const pickCubesBtn = document.getElementById('pickCubesBtn');
const clearLightsBtn = document.getElementById('clearLightsBtn');
const copyLightsJsonBtn = document.getElementById('copyLightsJsonBtn');
const lightPickHint = document.getElementById('lightPickHint');
const lightColorInput = document.getElementById('lightColorInput');
const lightColorHex = document.getElementById('lightColorHex');
const sliderLightIntensity = document.getElementById('sliderLightIntensity');
const sliderLightDistance = document.getElementById('sliderLightDistance');
const sliderLightDecay = document.getElementById('sliderLightDecay');
const sliderLightEmissive = document.getElementById('sliderLightEmissive');
const sliderSunIntensity = document.getElementById('sliderSunIntensity');
const valLightIntensity = document.getElementById('valLightIntensity');
const valLightDistance = document.getElementById('valLightDistance');
const valLightDecay = document.getElementById('valLightDecay');
const valLightEmissive = document.getElementById('valLightEmissive');
const valSunIntensity = document.getElementById('valSunIntensity');
const lightExportJson = document.getElementById('lightExportJson');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  presetId: MODEL_PRESETS[0].id,
  geometryMode: MODEL_PRESETS[0].geometryIndex, // 1..5, 'raw', or 'custom'
  customGeometry: {
    subdivisions: 9,
    roundingFactor: 0.25,
    bulgeAmount: 0.3,
    cellSpacingFactor: 0.6,
  },
  roundType: MODEL_PRESETS[0].roundType,
  material: MODEL_PRESETS[0].material, // 'plastic', 'metal', 'matte', or 'custom'
  customMaterial: {
    ambientStrength: 0.5,
    diffuseStrength: 0.5,
    specularStrength: 0.5,
    shininess: 1,
  },
  lightingMode: LightingMode.Vertex,
  shadowResolution: ShadowResolution.Medium,
  resFactor: 2,
  showGround: true,
  autoRotate: !prefersReducedMotion,
  pickMode: false,
  sunIntensity: 1.0,
  lightConfig: {
    color: '#ff9d2e',
    intensity: 2.5,
    distance: 24,
    decay: 1.8,
    emissive: 1.25,
    voxels: [],
  },
  animPlaying: true,
  animIndex: 0,
  lastAnimTick: performance.now(),
};

let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let modelGroup = null;
let loader = null;
let raycaster = null;
let modelMeshes = [];
let groundMesh = null;
let loadGeneration = 0;
let customRebuildTimer = null;
let pickPointerStart = null;
let copyFeedbackTimer = null;

function createStudioGroundPlane(gl, size = 60) {
  const half = size / 2;
  const y = -0.02;
  const color = { r: 0.16, g: 0.19, b: 0.23, a: 1.0 };

  const v0 = { x: -half, y, z: -half };
  const v1 = { x: -half, y, z: half };
  const v2 = { x: half, y, z: half };
  const v3 = { x: half, y, z: -half };

  const tri1 = [{ ...v0 }, { ...v1 }, { ...v2 }];
  const tri2 = [{ ...v0 }, { ...v2 }, { ...v3 }];
  tri1.color = color;
  tri2.color = color;

  const mesh = createMeshData([tri1, tri2], 'studioGround', 1);
  Object.assign(mesh, MATERIAL_PRESETS.matte, {
    ambientStrength: 0.65,
    diffuseStrength: 0.35,
    specularStrength: 0.0,
    castShadow: false,
    visible: state.showGround,
  });

  precalcularNormal(mesh);
  uploadMeshToGPU(mesh, gl);
  return mesh;
}

function getPresetById(id) {
  return MODEL_PRESETS.find((p) => p.id === id) || MODEL_PRESETS[0];
}

function populateModelSelector() {
  const groups = new Map();
  for (const preset of MODEL_PRESETS) {
    if (!groups.has(preset.category)) {
      groups.set(preset.category, []);
    }
    groups.get(preset.category).push(preset);
  }

  modelSelect.innerHTML = '';
  for (const [category, items] of groups.entries()) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = category;
    for (const item of items) {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.label;
      optgroup.appendChild(opt);
    }
    modelSelect.appendChild(optgroup);
  }
  modelSelect.value = state.presetId;
}

function syncCustomGeometrySliders() {
  sliderSubdiv.value = String(state.customGeometry.subdivisions);
  sliderRounding.value = String(state.customGeometry.roundingFactor);
  sliderBulge.value = String(state.customGeometry.bulgeAmount);
  sliderSpacing.value = String(state.customGeometry.cellSpacingFactor);
}

function syncCustomMaterialSliders() {
  sliderAmbient.value = String(state.customMaterial.ambientStrength);
  sliderDiffuse.value = String(state.customMaterial.diffuseStrength);
  sliderSpecular.value = String(state.customMaterial.specularStrength);
  sliderShininess.value = String(state.customMaterial.shininess);
  valAmbient.textContent = state.customMaterial.ambientStrength.toFixed(2);
  valDiffuse.textContent = state.customMaterial.diffuseStrength.toFixed(2);
  valSpecular.textContent = state.customMaterial.specularStrength.toFixed(2);
  valShininess.textContent = String(Math.round(state.customMaterial.shininess));
}

function applyPresetSettingsToState(preset) {
  state.geometryMode = preset.rawPreset ? 'raw' : preset.geometryIndex;
  state.roundType = preset.roundType;
  state.material = preset.material;
  state.lightingMode = preset.rawPreset ? LightingMode.Pixel : LightingMode.Vertex;
  if (renderer) {
    renderer.setLightingMode(state.lightingMode);
  }
}

function syncLoaderWithState() {
  loader.setRoundType(state.roundType);
  if (state.geometryMode === 'raw') {
    loader.setRawPreset();
  } else if (state.geometryMode === 'custom') {
    loader.setCustomGeometry(state.customGeometry);
  } else {
    loader.setGeometry(Number(state.geometryMode));
  }
}

function getEffectiveMaterialKey() {
  return state.material === 'custom' ? MaterialType.Plastic : state.material;
}

function getEffectiveMaterialProps() {
  if (state.material === 'custom') {
    return state.customMaterial;
  }
  return MATERIAL_PRESETS[state.material] || MATERIAL_PRESETS.plastic;
}

function syncActiveAnimationFrameVisibility() {
  modelMeshes.forEach((mesh, idx) => {
    mesh.visible = idx === state.animIndex;
  });
}

function updateActiveButtons() {
  geometryButtons.forEach((btn) => {
    const rawVal = btn.dataset.geom;
    const val = rawVal === 'raw' || rawVal === 'custom' ? rawVal : Number(rawVal);
    const active = val === state.geometryMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  customGeomControls.hidden = state.geometryMode !== 'custom';
  customMaterialControls.hidden = state.material !== 'custom';

  roundButtons.forEach((btn) => {
    const active = btn.dataset.round === state.roundType;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  materialButtons.forEach((btn) => {
    const active = btn.dataset.material === state.material;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  lightingButtons.forEach((btn) => {
    const active = btn.dataset.lighting === state.lightingMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  shadowButtons.forEach((btn) => {
    const active = Number(btn.dataset.shadow) === state.shadowResolution;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  resButtons.forEach((btn) => {
    const active = Number(btn.dataset.res) === state.resFactor;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  groundButtons.forEach((btn) => {
    const show = btn.dataset.ground === 'on';
    const active = show === state.showGround;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  autoRotateBtn.classList.toggle('is-active', state.autoRotate);
  autoRotateBtn.setAttribute('aria-pressed', String(state.autoRotate));

  updateLightUI();
}

function modelSupportsVoxelPicking() {
  return modelMeshes.some((m) => m && m.voxelCenters instanceof Map && m.voxelCenters.size > 0);
}

function applyCurrentLightConfig() {
  if (!loader || modelMeshes.length === 0) return;
  loader.applyLightConfig(modelMeshes, state.lightConfig);
}

function toggleSelectedVoxel(spriteIndex, layer, row, col) {
  const list = state.lightConfig.voxels;
  const idx = list.findIndex(
    (v) => v[0] === spriteIndex && v[1] === layer && v[2] === row && v[3] === col
  );
  if (idx !== -1) {
    list.splice(idx, 1);
  } else {
    list.push([spriteIndex, layer, row, col]);
  }
  applyCurrentLightConfig();
  updateLightUI();
}

function updateLightUI() {
  const supportsPicking = modelSupportsVoxelPicking();
  const count = state.lightConfig.voxels.length;

  selectedCubesBadge.textContent = `${count} ${count === 1 ? 'cube' : 'cubes'}`;
  pickCubesBtn.disabled = !supportsPicking;
  if (!supportsPicking && state.pickMode) {
    state.pickMode = false;
  }

  pickCubesBtn.classList.toggle('is-active', state.pickMode);
  pickCubesBtn.setAttribute('aria-pressed', String(state.pickMode));
  canvas.classList.toggle('is-picking', state.pickMode && supportsPicking);

  clearLightsBtn.disabled = count === 0;
  copyLightsJsonBtn.disabled = count === 0;

  if (!supportsPicking) {
    lightPickHint.textContent = 'Procedural meshes do not expose a voxel grid for cube picking.';
  } else if (state.pickMode) {
    lightPickHint.textContent =
      count > 8
        ? `${count} cubes glowing (8 distributed PointLights active). Click cubes to toggle.`
        : 'Click cubes on the 3D model to toggle light (drag still orbits).';
  } else {
    lightPickHint.textContent = 'Enable Pick Cubes and click cubes on the model to emit light.';
  }

  lightColorInput.value = state.lightConfig.color;
  lightColorHex.textContent = state.lightConfig.color.toUpperCase();
  sliderLightIntensity.value = String(state.lightConfig.intensity);
  sliderLightDistance.value = String(state.lightConfig.distance);
  sliderLightDecay.value = String(state.lightConfig.decay);
  sliderLightEmissive.value = String(state.lightConfig.emissive);
  sliderSunIntensity.value = String(state.sunIntensity);

  valLightIntensity.textContent = state.lightConfig.intensity.toFixed(1);
  valLightDistance.textContent = String(Math.round(state.lightConfig.distance));
  valLightDecay.textContent = state.lightConfig.decay.toFixed(1);
  valLightEmissive.textContent = state.lightConfig.emissive.toFixed(2);
  valSunIntensity.textContent = state.sunIntensity.toFixed(2);

  if (count > 0) {
    lightExportJson.hidden = false;
    lightExportJson.value = JSON.stringify({ lightConfig: state.lightConfig }, null, 2);
  } else {
    lightExportJson.hidden = true;
    lightExportJson.value = '';
  }
}

function updateReadouts() {
  const snap = loader.getPresetSnapshot();
  readoutSubdiv.textContent = String(snap.subdivisions);
  readoutRound.textContent = snap.roundingFactor.toFixed(2);
  readoutBulge.textContent = snap.bulgeAmount.toFixed(2);
  readoutSpacing.textContent = snap.cellSpacingFactor.toFixed(2);

  const preset = getPresetById(state.presetId);
  readoutScale.textContent = `${preset.scale.toFixed(2)}×`;

  const activeMesh = modelMeshes[state.animIndex] || modelMeshes[0];
  if (activeMesh) {
    readoutVerts.textContent = activeMesh.uniqueVertexCount.toLocaleString();
    readoutTris.textContent = activeMesh.triangleCount.toLocaleString();
  } else {
    readoutVerts.textContent = '0';
    readoutTris.textContent = '0';
  }

  if (modelMeshes.length > 1) {
    animSection.hidden = false;
    animFrameLabel.textContent = `${state.animIndex + 1} / ${modelMeshes.length}`;
    animToggleBtn.textContent = state.animPlaying ? 'Pause' : 'Play';
  } else {
    animSection.hidden = true;
  }
}

async function loadActiveModel({ frameCamera = true, showSpinner = true } = {}) {
  const token = ++loadGeneration;
  const preset = getPresetById(state.presetId);
  if (showSpinner) loadingOverlay.hidden = false;

  try {
    syncLoaderWithState();
    modelGroup.clear();
    loader.clearMeshes();

    const matKey = getEffectiveMaterialKey();
    let loaded = [];
    if (preset.procedural === 'cubeRing') {
      const ring = loader.createCubeRing(20, 4, 1, matKey);
      ring.scale = preset.scale;
      ring.rotation = { ...preset.rotation };
      loaded = [ring];
    } else if (preset.procedural === 'torus') {
      const torus = loader.createTorusMesh(18, 18, 5, 0.5, 1, matKey);
      torus.scale = preset.scale;
      torus.rotation = { ...preset.rotation };
      loaded = [torus];
    } else {
      const extras = {
        scale: preset.scale,
        rotation: { ...preset.rotation },
      };
      if (preset.quality) extras.quality = preset.quality;
      loaded = await loader.loadJsonToProgram(preset.path, matKey, extras);
    }

    if (token !== loadGeneration) {
      for (const m of loaded) disposeMesh(m, renderer.gl);
      return;
    }

    modelMeshes = loaded;
    if (state.material === 'custom') {
      for (const mesh of modelMeshes) {
        Object.assign(mesh, state.customMaterial);
      }
    }

    if (state.animIndex >= modelMeshes.length) {
      state.animIndex = 0;
    }

    if (modelMeshes.length > 0) {
      const initialBounds = getMeshesBounds([modelMeshes[0]]);
      const liftY = -initialBounds.min.y;
      for (const mesh of modelMeshes) {
        mesh.position.y += liftY;
        modelGroup.add(mesh);
      }
      syncActiveAnimationFrameVisibility();

      const bounds = getMeshesBounds(modelMeshes);

      if (groundMesh) {
        scene.remove(groundMesh);
        disposeMesh(groundMesh, renderer.gl);
      }
      groundMesh = createStudioGroundPlane(renderer.gl, Math.max(40, bounds.radius * 4.5));
      scene.add(groundMesh);

      renderer.setShadowBounds(bounds.center, bounds.radius);

      if (frameCamera) {
        controls.frameBounds(bounds);
      }

      if (state.lightConfig.voxels.length > 0) {
        loader.applyLightConfig(modelMeshes, state.lightConfig);
      } else if (modelMeshes[0]?.appliedLightConfig) {
        const baked = modelMeshes[0].appliedLightConfig;
        state.lightConfig = {
          color: typeof baked.color === 'string' ? baked.color : '#ff9d2e',
          intensity: Number(baked.intensity ?? 2.5),
          distance: Number(baked.distance ?? 24),
          decay: Number(baked.decay ?? 1.8),
          emissive: Number(baked.emissive ?? 1.25),
          voxels: Array.isArray(baked.voxels) ? baked.voxels.map((v) => [...v]) : [],
        };
      }
    }

    updateActiveButtons();
    updateReadouts();
  } catch (err) {
    console.error('Failed to load model:', err);
  } finally {
    if (token === loadGeneration) {
      loadingOverlay.hidden = true;
    }
  }
}

function applyMaterialToLoadedMeshes() {
  const matProps = getEffectiveMaterialProps();
  for (const mesh of modelMeshes) {
    Object.assign(mesh, matProps);
  }
  updateActiveButtons();
}

function scheduleCustomGeometryRebuild() {
  readoutSubdiv.textContent = String(state.customGeometry.subdivisions);
  readoutRound.textContent = state.customGeometry.roundingFactor.toFixed(2);
  readoutBulge.textContent = state.customGeometry.bulgeAmount.toFixed(2);
  readoutSpacing.textContent = state.customGeometry.cellSpacingFactor.toFixed(2);

  if (customRebuildTimer) {
    window.clearTimeout(customRebuildTimer);
  }
  customRebuildTimer = window.setTimeout(() => {
    customRebuildTimer = null;
    loadActiveModel({ frameCamera: false, showSpinner: false });
  }, 50);
}

function bindUIEvents() {
  modelSelect.addEventListener('change', () => {
    state.presetId = modelSelect.value;
    state.lightConfig.voxels = [];
    const preset = getPresetById(state.presetId);
    applyPresetSettingsToState(preset);
    loadActiveModel({ frameCamera: true });
  });

  restorePresetBtn.addEventListener('click', () => {
    state.lightConfig.voxels = [];
    const preset = getPresetById(state.presetId);
    applyPresetSettingsToState(preset);
    loadActiveModel({ frameCamera: true });
  });

  geometryButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const rawVal = btn.dataset.geom;
      if (rawVal === 'custom') {
        const snap = loader.getPresetSnapshot();
        state.customGeometry = {
          subdivisions: snap.subdivisions,
          roundingFactor: snap.roundingFactor,
          bulgeAmount: snap.bulgeAmount,
          cellSpacingFactor: snap.cellSpacingFactor,
        };
        state.geometryMode = 'custom';
        syncCustomGeometrySliders();
        loadActiveModel({ frameCamera: false });
      } else {
        state.geometryMode = rawVal === 'raw' ? 'raw' : Number(rawVal);
        loadActiveModel({ frameCamera: false });
      }
    });
  });

  const onGeomSliderInput = () => {
    state.geometryMode = 'custom';
    state.customGeometry = {
      subdivisions: Number(sliderSubdiv.value),
      roundingFactor: Number(sliderRounding.value),
      bulgeAmount: Number(sliderBulge.value),
      cellSpacingFactor: Number(sliderSpacing.value),
    };
    scheduleCustomGeometryRebuild();
  };

  sliderSubdiv.addEventListener('input', onGeomSliderInput);
  sliderRounding.addEventListener('input', onGeomSliderInput);
  sliderBulge.addEventListener('input', onGeomSliderInput);
  sliderSpacing.addEventListener('input', onGeomSliderInput);

  roundButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.roundType = btn.dataset.round;
      loadActiveModel({ frameCamera: false });
    });
  });

  materialButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetMat = btn.dataset.material;
      if (targetMat === 'custom') {
        const base =
          state.material === 'custom'
            ? state.customMaterial
            : MATERIAL_PRESETS[state.material] || MATERIAL_PRESETS.plastic;
        state.customMaterial = {
          ambientStrength: base.ambientStrength,
          diffuseStrength: base.diffuseStrength,
          specularStrength: base.specularStrength,
          shininess: base.shininess,
        };
        state.material = 'custom';
        syncCustomMaterialSliders();
      } else {
        state.material = targetMat;
      }
      applyMaterialToLoadedMeshes();
    });
  });

  const onMaterialSliderInput = () => {
    state.material = 'custom';
    state.customMaterial = {
      ambientStrength: Number(sliderAmbient.value),
      diffuseStrength: Number(sliderDiffuse.value),
      specularStrength: Number(sliderSpecular.value),
      shininess: Number(sliderShininess.value),
    };
    syncCustomMaterialSliders();
    applyMaterialToLoadedMeshes();
  };

  sliderAmbient.addEventListener('input', onMaterialSliderInput);
  sliderDiffuse.addEventListener('input', onMaterialSliderInput);
  sliderSpecular.addEventListener('input', onMaterialSliderInput);
  sliderShininess.addEventListener('input', onMaterialSliderInput);

  lightingButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lightingMode = btn.dataset.lighting;
      renderer.setLightingMode(state.lightingMode);
      updateActiveButtons();
    });
  });

  shadowButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.shadowResolution = Number(btn.dataset.shadow);
      renderer.setShadowResolution(state.shadowResolution);
      updateActiveButtons();
    });
  });

  resButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.resFactor = Number(btn.dataset.res);
      renderer.setResFactor(state.resFactor);
      updateActiveButtons();
    });
  });

  groundButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.showGround = btn.dataset.ground === 'on';
      if (groundMesh) {
        groundMesh.visible = state.showGround;
      }
      updateActiveButtons();
    });
  });

  autoRotateBtn.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    controls.autoRotate = state.autoRotate;
    updateActiveButtons();
  });

  resetViewBtn.addEventListener('click', () => {
    controls.reset();
  });

  togglePanelBtn.addEventListener('click', () => {
    const collapsed = inspectorPanel.classList.toggle('is-collapsed');
    togglePanelBtn.textContent = collapsed ? 'Inspector' : 'Hide Panel';
    togglePanelBtn.setAttribute('aria-expanded', String(!collapsed));
  });

  animToggleBtn.addEventListener('click', () => {
    state.animPlaying = !state.animPlaying;
    updateReadouts();
  });

  animStepBtn.addEventListener('click', () => {
    if (modelMeshes.length <= 1) return;
    state.animPlaying = false;
    state.animIndex = (state.animIndex + 1) % modelMeshes.length;
    syncActiveAnimationFrameVisibility();
    updateReadouts();
  });

  pickCubesBtn.addEventListener('click', () => {
    if (!modelSupportsVoxelPicking()) return;
    state.pickMode = !state.pickMode;
    if (state.pickMode && state.autoRotate) {
      state.autoRotate = false;
      controls.autoRotate = false;
    }
    updateActiveButtons();
  });

  clearLightsBtn.addEventListener('click', () => {
    state.lightConfig.voxels = [];
    applyCurrentLightConfig();
    updateLightUI();
  });

  copyLightsJsonBtn.addEventListener('click', async () => {
    const payload = JSON.stringify({ lightConfig: state.lightConfig }, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      lightExportJson.hidden = false;
      lightExportJson.focus();
      lightExportJson.select();
    }
    copyLightsJsonBtn.textContent = 'Copied!';
    if (copyFeedbackTimer) window.clearTimeout(copyFeedbackTimer);
    copyFeedbackTimer = window.setTimeout(() => {
      copyLightsJsonBtn.textContent = 'Copy JSON';
      copyFeedbackTimer = null;
    }, 1500);
  });

  const onLightModulatorInput = () => {
    state.lightConfig.color = lightColorInput.value;
    state.lightConfig.intensity = Number(sliderLightIntensity.value);
    state.lightConfig.distance = Number(sliderLightDistance.value);
    state.lightConfig.decay = Number(sliderLightDecay.value);
    state.lightConfig.emissive = Number(sliderLightEmissive.value);
    applyCurrentLightConfig();
    updateLightUI();
  };

  lightColorInput.addEventListener('input', onLightModulatorInput);
  sliderLightIntensity.addEventListener('input', onLightModulatorInput);
  sliderLightDistance.addEventListener('input', onLightModulatorInput);
  sliderLightDecay.addEventListener('input', onLightModulatorInput);
  sliderLightEmissive.addEventListener('input', onLightModulatorInput);

  sliderSunIntensity.addEventListener('input', () => {
    state.sunIntensity = Number(sliderSunIntensity.value);
    renderer.setDirectionalLight({ intensity: state.sunIntensity });
    updateLightUI();
  });

  canvas.addEventListener('pointerdown', (e) => {
    pickPointerStart = {
      x: e.clientX,
      y: e.clientY,
      button: e.button,
      shiftKey: e.shiftKey,
    };
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!state.pickMode || !pickPointerStart) return;
    const start = pickPointerStart;
    pickPointerStart = null;
    if (start.button !== 0 || start.shiftKey) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 5) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    const visibleMeshes = modelMeshes.filter((m) => m && m.visible !== false);
    if (visibleMeshes.length === 0) return;

    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hits = raycaster.intersectObjects(visibleMeshes);
    if (hits.length > 0 && hits[0].voxelKey) {
      const [layer, row, col] = hits[0].voxelKey.split(',').map(Number);
      const spriteIdx = hits[0].mesh.spriteIndex ?? 0;
      toggleSelectedVoxel(spriteIdx, layer, row, col);
    }
  });

  window.addEventListener('resize', () => {
    if (!renderer || !camera) return;
    renderer.resize();
    camera.aspect = renderer.canvas.width / Math.max(1, renderer.canvas.height);
    camera.updateProjectionMatrix();
  });
}

let lastRenderTime = performance.now();

function renderLoop(now) {
  const dt = Math.min(0.1, (now - lastRenderTime) / 1000);
  lastRenderTime = now;

  controls.update(dt);

  if (modelMeshes.length > 1 && state.animPlaying) {
    const preset = getPresetById(state.presetId);
    const intervalMs = preset.animationSpeed || 80;
    if (now - state.lastAnimTick >= intervalMs) {
      state.animIndex = (state.animIndex + 1) % modelMeshes.length;
      state.lastAnimTick = now;
      syncActiveAnimationFrameVisibility();
      animFrameLabel.textContent = `${state.animIndex + 1} / ${modelMeshes.length}`;
    }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(renderLoop);
}

function init() {
  try {
    renderer = new VoxelRenderer({
      canvas,
      resFactor: state.resFactor,
      shadowResolution: state.shadowResolution,
      lightingMode: state.lightingMode,
      onContextLost: () => {
        errorMessageEl.textContent = 'WebGL2 context was lost. Waiting to restore...';
        errorOverlay.hidden = false;
      },
      onContextRestored: () => {
        errorOverlay.hidden = true;
        loader.setContext(renderer.gl);
        loadActiveModel({ frameCamera: false });
      },
    });
  } catch (err) {
    errorMessageEl.textContent = err.message || 'WebGL2 is unavailable in this browser.';
    errorOverlay.hidden = false;
    loadingOverlay.hidden = true;
    return;
  }

  scene = new Scene({ background: [0.09, 0.11, 0.14, 1.0] });
  modelGroup = new Group('ActiveModel');
  scene.add(modelGroup);

  const aspect = renderer.canvas.width / Math.max(1, renderer.canvas.height);
  camera = new PerspectiveCamera(52, aspect, 0.5, 1000);
  controls = new OrbitControls(camera, renderer.domElement, {
    autoRotate: state.autoRotate,
  });

  loader = new VoxelModelLoader({ gl: renderer.gl, globalScale: 1 });
  raycaster = new Raycaster();

  populateModelSelector();
  applyPresetSettingsToState(getPresetById(state.presetId));
  bindUIEvents();

  loadActiveModel({ frameCamera: true }).then(() => {
    requestAnimationFrame(renderLoop);
  });
}

init();
