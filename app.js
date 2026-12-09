import {
  DRAFT_ID,
  GEOMETRY_PRESETS,
  Group,
  LightingMode,
  MATERIAL_PRESETS,
  MODEL_PRESETS,
  MaterialType,
  OrbitControls,
  PerspectiveCamera,
  RAW_VOXEL_PRESET,
  Raycaster,
  RoundType,
  Scene,
  ShadowResolution,
  VoxelModelLoader,
  VoxelProjectDB,
  VoxelRenderer,
  createMeshData,
  disposeMesh,
  exportMeshesToGLB,
  getMeshesBounds,
  precalcularNormal,
  uploadMeshToGPU,
} from './engine/index.js';
import {
  EditorTool,
  VoxelEditHistory,
  buildEditorFloorGridMesh,
  compactProjectToBounds,
  computeAdjacentCellFromHit,
  createBlankLayer,
  createEmptyProject,
  expandProjectForEditor,
  getVoxelAt,
  intersectRayWithFloorGrid,
  normalizeUnifiedProject,
  setVoxelAt,
} from './editor-tools.js';

const canvas = document.getElementById('viewportCanvas');
const loadingOverlay = document.getElementById('loadingOverlay');
const errorOverlay = document.getElementById('errorOverlay');
const errorMessageEl = document.getElementById('errorMessage');

const modeViewerBtn = document.getElementById('modeViewerBtn');
const modeEditorBtn = document.getElementById('modeEditorBtn');
const manualBtn = document.getElementById('manualBtn');
const manualModal = document.getElementById('manualModal');
const closeManualBtn = document.getElementById('closeManualBtn');
const manualContent = document.getElementById('manualContent');
const manualNavLinks = Array.from(document.querySelectorAll('.manual-nav-link'));
const manualLangButtons = Array.from(document.querySelectorAll('[data-manual-lang]'));
const copyCodeButtons = Array.from(document.querySelectorAll('.copy-code-btn'));
const modelSelect = document.getElementById('modelSelect');
const viewerExportBtn = document.getElementById('viewerExportBtn');
const cloneToEditorBtn = document.getElementById('cloneToEditorBtn');
const exportModal = document.getElementById('exportModal');
const closeExportBtn = document.getElementById('closeExportBtn');
const cancelExportBtn = document.getElementById('cancelExportBtn');
const confirmExportBtn = document.getElementById('confirmExportBtn');
const exportModelSubtitle = document.getElementById('exportModelSubtitle');
const exportGlbFramesRow = document.getElementById('exportGlbFramesRow');
const exportStatusNote = document.getElementById('exportStatusNote');
const exportFormatCards = Array.from(document.querySelectorAll('[data-export-format]'));
const exportFramesButtons = Array.from(document.querySelectorAll('[data-export-frames]'));
const autoRotateBtn = document.getElementById('autoRotateBtn');
const resetViewBtn = document.getElementById('resetViewBtn');
const editorResetViewBtn = document.getElementById('editorResetViewBtn');
const togglePanelBtn = document.getElementById('togglePanelBtn');
const inspectorContainer = document.getElementById('inspectorContainer');
const panelResizeHandle = document.getElementById('panelResizeHandle');
const panelResizeHeightHandle = document.getElementById('panelResizeHeightHandle');

const viewerModelSection = document.getElementById('viewerModelSection');
const viewerCameraSection = document.getElementById('viewerCameraSection');
const editorProjectSection = document.getElementById('editorProjectSection');
const editorToolsSection = document.getElementById('editorToolsSection');
const editorPaletteSection = document.getElementById('editorPaletteSection');
const editorFramesSection = document.getElementById('editorFramesSection');
const editorGeometrySection = document.getElementById('editorGeometrySection');
const editorRoundSection = document.getElementById('editorRoundSection');
const editorMaterialSection = document.getElementById('editorMaterialSection');
const editorLightsSection = document.getElementById('editorLightsSection');

const projectNameInput = document.getElementById('projectNameInput');
const projectTagInput = document.getElementById('projectTagInput');
const projectTagSuggestions = document.getElementById('projectTagSuggestions');
const savedProjectsCount = document.getElementById('savedProjectsCount');
const savedProjectsList = document.getElementById('savedProjectsList');
const newProjectBtn = document.getElementById('newProjectBtn');
const saveProjectBtn = document.getElementById('saveProjectBtn');
const importJsonBtn = document.getElementById('importJsonBtn');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const importJsonInput = document.getElementById('importJsonInput');

const undoBtn = document.getElementById('undoBtn');
const redoBtn = document.getElementById('redoBtn');
const toolButtons = Array.from(document.querySelectorAll('[data-tool]'));

const editorColorInput = document.getElementById('editorColorInput');
const editorColorHex = document.getElementById('editorColorHex');
const paletteSwatches = document.getElementById('paletteSwatches');
const addColorBtn = document.getElementById('addColorBtn');
const updateColorBtn = document.getElementById('updateColorBtn');
const removeColorBtn = document.getElementById('removeColorBtn');

const editorFrameCountLabel = document.getElementById('editorFrameCountLabel');
const frameChips = document.getElementById('frameChips');
const addFrameBtn = document.getElementById('addFrameBtn');
const dupFrameBtn = document.getElementById('dupFrameBtn');
const delFrameBtn = document.getElementById('delFrameBtn');
const editorAnimPlayBtn = document.getElementById('editorAnimPlayBtn');
const sliderAnimSpeed = document.getElementById('sliderAnimSpeed');
const valAnimSpeed = document.getElementById('valAnimSpeed');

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
const lightPickHint = document.getElementById('lightPickHint');
const lightColorInput = document.getElementById('lightColorInput');
const lightColorHex = document.getElementById('lightColorHex');
const sliderLightIntensity = document.getElementById('sliderLightIntensity');
const sliderLightDistance = document.getElementById('sliderLightDistance');
const sliderLightDecay = document.getElementById('sliderLightDecay');
const sliderLightEmissive = document.getElementById('sliderLightEmissive');
const sliderSunIntensity = document.getElementById('sliderSunIntensity');
const glowButtons = Array.from(document.querySelectorAll('[data-glow]'));
const glowControls = document.getElementById('glowControls');
const sliderGlowFreq = document.getElementById('sliderGlowFreq');
const sliderGlowIntensity = document.getElementById('sliderGlowIntensity');
const valLightIntensity = document.getElementById('valLightIntensity');
const valLightDistance = document.getElementById('valLightDistance');
const valLightDecay = document.getElementById('valLightDecay');
const valLightEmissive = document.getElementById('valLightEmissive');
const valSunIntensity = document.getElementById('valSunIntensity');
const valGlowFreq = document.getElementById('valGlowFreq');
const valGlowIntensity = document.getElementById('valGlowIntensity');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let examplePresets = [...MODEL_PRESETS];

const state = {
  appMode: 'viewer', // 'viewer' | 'editor'
  presetId: examplePresets[0].id,
  geometryMode: examplePresets[0].geometryIndex,
  customGeometry: {
    subdivisions: 9,
    roundingFactor: 0.25,
    bulgeAmount: 0.3,
    cellSpacingFactor: 0.6,
  },
  roundType: examplePresets[0].roundType,
  material: examplePresets[0].material,
  customMaterial: {
    ambientStrength: 0.64,
    diffuseStrength: 1.0,
    specularStrength: 0.95,
    shininess: 6,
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
    glow: {
      enabled: false,
      frequency: 1.2,
      intensity: 1.0,
    },
    voxels: [],
  },
  animPlaying: true,
  animIndex: 0,
  lastAnimTick: performance.now(),

  // Editor state
  editorTool: EditorTool.Add,
  activeColorIndex: 1,
  showBuildGrid: true,
  editorAnimPlaying: false,
  editorDirty: false,
  editorSourcePresetId: null,
  viewerSelectionExplicit: false,
  activeDbRecord: null,
  editorProject: createEmptyProject(),
  savedProjects: [],
};

let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let modelGroup = null;
let loader = null;
let raycaster = null;
let projectDB = null;
const editHistory = new VoxelEditHistory(50);

let modelMeshes = [];
let groundMesh = null;
let editorGridMesh = null;
let loadGeneration = 0;
let customRebuildTimer = null;
let refineCullingTimer = null;
let autosaveTimer = null;
let pickPointerStart = null;
let saveFeedbackTimer = null;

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
  return examplePresets.find((p) => p.id === id) || examplePresets[0];
}

async function refreshObjPresets() {
  try {
    const res = await fetch('/api/obj-models', { cache: 'no-store' });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) return;
    const data = await res.json();
    if (Array.isArray(data?.models) && data.models.length > 0) {
      examplePresets = data.models;
      if (!isDbPresetId(state.presetId) && !examplePresets.some((p) => p.id === state.presetId)) {
        state.presetId = examplePresets[0].id;
      }
    }
  } catch {
    // Fallback to static MODEL_PRESETS when served without Node API
  }
}

function isDbPresetId(id) {
  return typeof id === 'string' && id.startsWith('db:');
}

function getDbIdFromPresetId(id) {
  return isDbPresetId(id) ? id.slice(3) : null;
}

function findSavedProjectRecord(dbId) {
  return state.savedProjects.find((p) => p.id === dbId) || null;
}

function populateModelSelector() {
  const groups = new Map();
  const untaggedDb = [];

  for (const rec of state.savedProjects) {
    const tag = String(rec.tag ?? rec.json?.tag ?? '').trim();
    const label = rec.isDraft ? `${rec.name} (Autosave)` : rec.name;
    const item = { value: `db:${rec.id}`, label };
    if (tag && !rec.isDraft) {
      if (!groups.has(tag)) groups.set(tag, []);
      groups.get(tag).push(item);
    } else {
      untaggedDb.push(item);
    }
  }

  for (const preset of examplePresets) {
    const cat = String(preset.category || 'Models').trim();
    if (!groups.has(cat)) {
      groups.set(cat, []);
    }
    groups.get(cat).push({ value: preset.id, label: preset.label });
  }

  modelSelect.innerHTML = '';

  if (untaggedDb.length > 0) {
    const dbGroup = document.createElement('optgroup');
    dbGroup.label = 'Saved Projects (IndexedDB)';
    for (const item of untaggedDb) {
      const opt = document.createElement('option');
      opt.value = item.value;
      opt.textContent = item.label;
      dbGroup.appendChild(opt);
    }
    modelSelect.appendChild(dbGroup);
  }

  for (const [category, items] of groups.entries()) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = category;
    for (const item of items) {
      const opt = document.createElement('option');
      opt.value = item.value;
      opt.textContent = item.label;
      optgroup.appendChild(opt);
    }
    modelSelect.appendChild(optgroup);
  }

  const hasCurrent = Array.from(modelSelect.options).some((o) => o.value === state.presetId);
  if (!hasCurrent && examplePresets.length > 0) {
    state.presetId = examplePresets[0].id;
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
  state.activeDbRecord = null;
  state.geometryMode = preset.rawPreset ? 'raw' : preset.geometryIndex;
  state.roundType = preset.roundType;
  state.material = preset.material;
  state.lightingMode = preset.rawPreset ? LightingMode.Pixel : LightingMode.Vertex;
  if (renderer) {
    renderer.setLightingMode(state.lightingMode);
  }
}

function applyDbProjectSettingsToState(rec) {
  state.activeDbRecord = rec || null;
  if (!rec || !rec.json) return;

  const proj = normalizeUnifiedProject(rec.json);
  const g = proj.geometry;
  state.geometryMode = g.preset === 'raw' || g.preset === 0 ? 'raw' : g.preset;
  state.customGeometry = {
    subdivisions: g.subdivisions,
    roundingFactor: g.roundingFactor,
    bulgeAmount: g.bulgeAmount,
    cellSpacingFactor: g.cellSpacingFactor,
  };
  state.roundType = g.roundType || RoundType.Edges;

  const m = proj.material;
  state.material = MATERIAL_PRESETS[m.preset] ? m.preset : 'custom';
  state.customMaterial = {
    ambientStrength: m.ambientStrength,
    diffuseStrength: m.diffuseStrength,
    specularStrength: m.specularStrength,
    shininess: m.shininess,
  };

  state.lightingMode = state.geometryMode === 'raw' ? LightingMode.Pixel : LightingMode.Vertex;
  if (renderer) {
    renderer.setLightingMode(state.lightingMode);
  }

  state.lightConfig = structuredClone(proj.lightConfig);
  syncCustomGeometrySliders();
  syncCustomMaterialSliders();
}

function syncInspectorFromUnifiedProject(project) {
  const g = project.geometry;
  state.geometryMode = g.preset === 'raw' || g.preset === 0 ? 'raw' : g.preset;
  state.customGeometry = {
    subdivisions: g.subdivisions,
    roundingFactor: g.roundingFactor,
    bulgeAmount: g.bulgeAmount,
    cellSpacingFactor: g.cellSpacingFactor,
  };
  state.roundType = g.roundType || RoundType.Edges;

  const m = project.material;
  state.material = MATERIAL_PRESETS[m.preset] ? m.preset : 'custom';
  state.customMaterial = {
    ambientStrength: m.ambientStrength,
    diffuseStrength: m.diffuseStrength,
    specularStrength: m.specularStrength,
    shininess: m.shininess,
  };

  state.lightConfig = structuredClone(project.lightConfig);
  syncCustomGeometrySliders();
  syncCustomMaterialSliders();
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
    return {
      ...state.customMaterial,
      metallic: null,
      roughness: null,
    };
  }
  return MATERIAL_PRESETS[state.material] || MATERIAL_PRESETS.plastic;
}

function getActiveLightConfig() {
  return state.appMode === 'editor' ? state.editorProject.lightConfig : state.lightConfig;
}

function syncActiveAnimationFrameVisibility() {
  modelMeshes.forEach((mesh, idx) => {
    mesh.visible = idx === state.animIndex;
  });
}

function modelSupportsVoxelPicking() {
  return modelMeshes.some((m) => m && m.voxelCenters instanceof Map && m.voxelCenters.size > 0);
}

function applyCurrentLightConfig() {
  if (!loader || modelMeshes.length === 0) return;
  loader.applyLightConfig(modelMeshes, getActiveLightConfig());
}

function toggleSelectedVoxel(spriteIndex, layer, row, col) {
  const cfg = getActiveLightConfig();
  const list = cfg.voxels;
  const idx = list.findIndex(
    (v) => v[0] === spriteIndex && v[1] === layer && v[2] === row && v[3] === col
  );
  if (idx !== -1) {
    list.splice(idx, 1);
  } else {
    list.push([spriteIndex, layer, row, col]);
  }
  if (state.appMode === 'editor') {
    state.lightConfig = structuredClone(cfg);
    markEditorDirty();
  }
  applyCurrentLightConfig();
  updateLightUI();
}

function updateLightUI() {
  const isEditor = state.appMode === 'editor';
  const supportsPicking = isEditor || modelSupportsVoxelPicking();
  const cfg = getActiveLightConfig();
  const count = cfg.voxels.length;

  selectedCubesBadge.textContent = `${count} ${count === 1 ? 'cube' : 'cubes'}`;
  pickCubesBtn.disabled = !supportsPicking;

  const isLightPicking = isEditor
    ? state.editorTool === EditorTool.Light
    : state.pickMode && supportsPicking;

  if (!supportsPicking && state.pickMode) {
    state.pickMode = false;
  }

  pickCubesBtn.classList.toggle('is-active', isLightPicking);
  pickCubesBtn.setAttribute('aria-pressed', String(isLightPicking));
  canvas.classList.toggle('is-picking', isEditor || isLightPicking);

  clearLightsBtn.disabled = count === 0;

  if (!supportsPicking) {
    lightPickHint.textContent = 'Procedural meshes do not expose a voxel grid for cube picking.';
  } else if (isLightPicking) {
    lightPickHint.textContent =
      count > 8
        ? `${count} cubes glowing (8 distributed PointLights active). Click cubes to toggle.`
        : 'Click cubes on the 3D model to toggle light (drag still orbits).';
  } else {
    lightPickHint.textContent = isEditor
      ? 'Select Light tool or click Pick Cubes to mark glowing voxels.'
      : 'Enable Pick Cubes and click cubes on the model to emit light.';
  }

  const glowCfg = cfg.glow && typeof cfg.glow === 'object'
    ? cfg.glow
    : (cfg.glow = { enabled: false, frequency: 1.2, intensity: 1.0 });

  lightColorInput.value = cfg.color;
  lightColorHex.textContent = cfg.color.toUpperCase();
  sliderLightIntensity.value = String(cfg.intensity);
  sliderLightDistance.value = String(cfg.distance);
  sliderLightDecay.value = String(cfg.decay);
  sliderLightEmissive.value = String(cfg.emissive);
  sliderSunIntensity.value = String(state.sunIntensity);

  const glowOn = Boolean(glowCfg.enabled);
  const glowFreq = Number(glowCfg.frequency ?? 1.2);
  const glowInt = Number(glowCfg.intensity ?? 1.0);
  glowButtons.forEach((btn) => {
    const active = (btn.dataset.glow === 'on') === glowOn;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  glowControls.hidden = !glowOn;
  sliderGlowFreq.value = String(glowFreq);
  sliderGlowIntensity.value = String(glowInt);

  valLightIntensity.textContent = cfg.intensity.toFixed(1);
  valLightDistance.textContent = String(Math.round(cfg.distance));
  valLightDecay.textContent = cfg.decay.toFixed(1);
  valLightEmissive.textContent = cfg.emissive.toFixed(2);
  valSunIntensity.textContent = state.sunIntensity.toFixed(2);
  valGlowFreq.textContent = `${glowFreq.toFixed(1)} Hz`;
  valGlowIntensity.textContent = glowInt.toFixed(2);
}

function updateSavedProjectsUI() {
  const savedCount = state.savedProjects.filter((p) => !p.isDraft).length;
  const hasDraft = state.savedProjects.some((p) => p.isDraft);
  savedProjectsCount.textContent = hasDraft ? `${savedCount} saved · 1 draft` : `${savedCount} saved`;
  savedProjectsList.innerHTML = '';

  for (const rec of state.savedProjects) {
    const row = document.createElement('div');
    row.className = 'saved-project-item';
    if ((rec.isDraft && state.editorDirty) || (!rec.isDraft && rec.id === state.editorProject.id)) {
      row.classList.add('is-current');
    }

    const info = document.createElement('div');
    info.className = 'saved-project-info';

    const nameEl = document.createElement('div');
    nameEl.className = 'saved-project-name';
    nameEl.textContent = rec.isDraft ? `${rec.name} (Autosave)` : rec.name;

    const metaEl = document.createElement('div');
    metaEl.className = 'saved-project-meta mono-num';
    const tag = String(rec.tag ?? rec.json?.tag ?? '').trim();
    const tagPrefix = tag ? `${tag} · ` : '';
    metaEl.textContent = `${tagPrefix}${rec.frameCount}f · ${rec.voxelCount} cubes`;

    info.appendChild(nameEl);
    info.appendChild(metaEl);

    const btns = document.createElement('div');
    btns.className = 'saved-project-btns';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'mini-btn';
    openBtn.textContent = 'Open';
    openBtn.addEventListener('click', () => openSavedProject(rec.id));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mini-btn mini-btn-danger';
    delBtn.textContent = 'Del';
    delBtn.addEventListener('click', () => deleteSavedProject(rec.id));

    btns.appendChild(openBtn);
    btns.appendChild(delBtn);
    row.appendChild(info);
    row.appendChild(btns);
    savedProjectsList.appendChild(row);
  }
}

function updateTagSuggestions() {
  const tags = new Set();
  for (const preset of examplePresets) {
    if (preset.category) tags.add(preset.category);
  }
  for (const rec of state.savedProjects) {
    const t = String(rec.tag ?? rec.json?.tag ?? '').trim();
    if (t) tags.add(t);
  }
  for (const fallback of ['Props', 'Objects', 'Architecture', 'Vehicles']) {
    tags.add(fallback);
  }
  projectTagSuggestions.innerHTML = '';
  for (const tag of tags) {
    const opt = document.createElement('option');
    opt.value = tag;
    projectTagSuggestions.appendChild(opt);
  }
}

function updateEditorUI() {
  const proj = state.editorProject;
  const isEditor = state.appMode === 'editor';

  modeViewerBtn.classList.toggle('is-active', !isEditor);
  modeViewerBtn.setAttribute('aria-pressed', String(!isEditor));
  modeEditorBtn.classList.toggle('is-active', isEditor);
  modeEditorBtn.setAttribute('aria-pressed', String(isEditor));

  viewerModelSection.hidden = isEditor;
  viewerCameraSection.hidden = isEditor;
  editorProjectSection.hidden = !isEditor;
  editorToolsSection.hidden = !isEditor;
  editorPaletteSection.hidden = !isEditor;
  editorFramesSection.hidden = !isEditor;
  editorGeometrySection.hidden = !isEditor;
  editorRoundSection.hidden = !isEditor;
  editorMaterialSection.hidden = !isEditor;
  editorLightsSection.hidden = !isEditor;

  if (!isEditor) return;

  projectNameInput.value = proj.name || proj.id;
  projectTagInput.value = proj.tag || '';
  updateTagSuggestions();
  undoBtn.disabled = !editHistory.canUndo();
  redoBtn.disabled = !editHistory.canRedo();

  toolButtons.forEach((btn) => {
    const active = btn.dataset.tool === state.editorTool;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  // Palette swatches
  if (state.activeColorIndex > proj.colorList.length) {
    state.activeColorIndex = proj.colorList.length;
  }
  if (state.activeColorIndex < 1) {
    state.activeColorIndex = 1;
  }

  paletteSwatches.innerHTML = '';
  proj.colorList.forEach((hex, idx) => {
    const cIndex = idx + 1;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch-btn';
    if (cIndex === state.activeColorIndex) btn.classList.add('is-active');
    btn.style.backgroundColor = hex;
    btn.title = `Color ${cIndex}: ${hex}`;
    btn.addEventListener('click', () => {
      state.activeColorIndex = cIndex;
      updateEditorUI();
    });
    paletteSwatches.appendChild(btn);
  });

  const activeHex = proj.colorList[state.activeColorIndex - 1] || '#38bdf8';
  editorColorInput.value = activeHex;
  editorColorHex.textContent = activeHex.toUpperCase();
  removeColorBtn.disabled = proj.colorList.length <= 1;

  // Frames
  editorFrameCountLabel.textContent = `${state.animIndex + 1} / ${proj.sprites.length}`;
  frameChips.innerHTML = '';
  proj.sprites.forEach((_, idx) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'frame-chip';
    if (idx === state.animIndex) chip.classList.add('is-active');
    chip.textContent = String(idx + 1);
    chip.addEventListener('click', () => {
      state.editorAnimPlaying = false;
      state.animIndex = idx;
      syncActiveAnimationFrameVisibility();
      rebuildEditorFloorGrid();
      updateEditorUI();
      updateReadouts();
    });
    frameChips.appendChild(chip);
  });
  delFrameBtn.disabled = proj.sprites.length <= 1;
  editorAnimPlayBtn.textContent = state.editorAnimPlaying ? 'Pause' : 'Play';
  editorAnimPlayBtn.classList.toggle('is-active', state.editorAnimPlaying);
  sliderAnimSpeed.value = String(proj.animationSpeed || 120);
  valAnimSpeed.textContent = String(Math.round(proj.animationSpeed || 120));

  updateSavedProjectsUI();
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

  autoRotateBtn.classList.toggle('is-active', state.autoRotate);
  autoRotateBtn.setAttribute('aria-pressed', String(state.autoRotate));

  updateEditorUI();
  updateLightUI();
}

function updateReadouts() {
  const snap =
    state.appMode === 'editor'
      ? {
          subdivisions: state.editorProject.geometry.subdivisions,
          roundingFactor: state.editorProject.geometry.roundingFactor,
          bulgeAmount: state.editorProject.geometry.bulgeAmount,
          cellSpacingFactor: state.editorProject.geometry.cellSpacingFactor,
        }
      : loader.getPresetSnapshot();

  readoutSubdiv.textContent = String(snap.subdivisions);
  readoutRound.textContent = snap.roundingFactor.toFixed(2);
  readoutBulge.textContent = snap.bulgeAmount.toFixed(2);
  readoutSpacing.textContent = snap.cellSpacingFactor.toFixed(2);

  if (isDbPresetId(state.presetId)) {
    const scale = state.activeDbRecord?.json?.transform?.scale ?? 1;
    readoutScale.textContent = `${Number(scale).toFixed(2)}×`;
    cloneToEditorBtn.textContent = 'Edit Project';
  } else {
    const preset = getPresetById(state.presetId);
    readoutScale.textContent = `${preset.scale.toFixed(2)}×`;
    cloneToEditorBtn.textContent = 'Edit Copy';
  }

  const activeMesh = modelMeshes[state.animIndex] || modelMeshes[0];
  if (activeMesh) {
    readoutVerts.textContent = activeMesh.uniqueVertexCount.toLocaleString();
    readoutTris.textContent = activeMesh.triangleCount.toLocaleString();
  } else {
    readoutVerts.textContent = '0';
    readoutTris.textContent = '0';
  }

  if (state.appMode === 'viewer' && modelMeshes.length > 1) {
    animSection.hidden = false;
    animFrameLabel.textContent = `${state.animIndex + 1} / ${modelMeshes.length}`;
    animToggleBtn.textContent = state.animPlaying ? 'Pause' : 'Play';
  } else {
    animSection.hidden = true;
  }
}

function rebuildEditorFloorGrid() {
  if (editorGridMesh) {
    scene.remove(editorGridMesh);
    disposeMesh(editorGridMesh, renderer.gl);
    editorGridMesh = null;
  }

  if (state.appMode !== 'editor' || !state.showBuildGrid) {
    return;
  }

  const activeMesh = modelMeshes[state.animIndex] || modelMeshes[0] || null;
  editorGridMesh = buildEditorFloorGridMesh(renderer.gl, state.editorProject, activeMesh);
  scene.add(editorGridMesh);
}

function rebuildEditorModel({ frameCamera = false, fastBuild = false } = {}) {
  if (!renderer || !loader) return;

  if (refineCullingTimer) {
    window.clearTimeout(refineCullingTimer);
    refineCullingTimer = null;
  }

  modelGroup.clear();
  loader.clearMeshes();

  const proj = state.editorProject;
  const loaded = loader.loadJsonData(proj, null, { fastBuild });
  modelMeshes = loaded;

  if (state.animIndex >= modelMeshes.length) {
    state.animIndex = Math.max(0, modelMeshes.length - 1);
  }

  const hasVertices = modelMeshes.some((m) => m && m.vertexCount > 0);
  if (hasVertices) {
    const refMesh = modelMeshes.find((m) => m.vertexCount > 0) || modelMeshes[0];
    const initialBounds = getMeshesBounds([refMesh]);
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
  } else {
    for (const mesh of modelMeshes) {
      modelGroup.add(mesh);
    }
    syncActiveAnimationFrameVisibility();
    const gSize = proj.gridSize;
    const sp = proj.geometry.cellSpacingFactor;
    const approxRadius = Math.max(4, gSize * sp * (proj.transform.scale || 1) * 0.65);
    if (groundMesh) {
      scene.remove(groundMesh);
      disposeMesh(groundMesh, renderer.gl);
    }
    groundMesh = createStudioGroundPlane(renderer.gl, Math.max(40, approxRadius * 4.5));
    scene.add(groundMesh);
    const emptyBounds = { center: { x: 0, y: 1, z: 0 }, radius: approxRadius };
    renderer.setShadowBounds(emptyBounds.center, emptyBounds.radius);
    if (frameCamera) {
      controls.frameBounds(emptyBounds);
    }
  }

  rebuildEditorFloorGrid();
  updateActiveButtons();
  updateReadouts();

  if (fastBuild) {
    refineCullingTimer = window.setTimeout(() => {
      refineCullingTimer = null;
      if (state.appMode === 'editor') {
        rebuildEditorModel({ frameCamera: false, fastBuild: false });
      }
    }, 260);
  }
}

async function loadActiveModel({ frameCamera = true, showSpinner = true } = {}) {
  if (state.appMode === 'editor') {
    rebuildEditorModel({ frameCamera, fastBuild: false });
    return;
  }

  const token = ++loadGeneration;
  const isDb = isDbPresetId(state.presetId);
  const dbId = isDb ? getDbIdFromPresetId(state.presetId) : null;
  let dbRec = isDb ? findSavedProjectRecord(dbId) || (projectDB ? await projectDB.get(dbId) : null) : null;

  if (isDb && (!dbRec || !dbRec.json)) {
    state.presetId = examplePresets[0].id;
    state.activeDbRecord = null;
    applyPresetSettingsToState(getPresetById(state.presetId));
    populateModelSelector();
    dbRec = null;
  }

  const preset = getPresetById(state.presetId);
  if (showSpinner) loadingOverlay.hidden = false;

  try {
    syncLoaderWithState();
    modelGroup.clear();
    loader.clearMeshes();

    if (editorGridMesh) {
      scene.remove(editorGridMesh);
      disposeMesh(editorGridMesh, renderer.gl);
      editorGridMesh = null;
    }

    const matKey = getEffectiveMaterialKey();
    let loaded = [];

    if (dbRec && dbRec.json) {
      state.activeDbRecord = dbRec;
      const viewerGeomOverride =
        state.geometryMode === 'raw'
          ? { preset: 'raw', rawPreset: true, roundType: state.roundType }
          : state.geometryMode === 'custom'
            ? { preset: 'custom', roundType: state.roundType, ...state.customGeometry }
            : { preset: Number(state.geometryMode), roundType: state.roundType };

      const extras = {
        geometry: viewerGeomOverride,
        lightConfig: structuredClone(state.lightConfig),
      };
      if (state.material === 'custom') {
        extras.material = { preset: 'custom', ...state.customMaterial };
      }
      loaded = loader.loadJsonData(dbRec.json, matKey, extras);
    } else if (preset.procedural === 'cubeRing') {
      state.activeDbRecord = null;
      const ring = loader.createCubeRing(20, 4, 1, matKey);
      ring.scale = preset.scale;
      ring.rotation = { ...preset.rotation };
      loaded = [ring];
    } else if (preset.procedural === 'torus') {
      state.activeDbRecord = null;
      const torus = loader.createTorusMesh(18, 18, 5, 0.5, 1, matKey);
      torus.scale = preset.scale;
      torus.rotation = { ...preset.rotation };
      loaded = [torus];
    } else {
      state.activeDbRecord = null;
      const viewerGeomOverride =
        state.geometryMode === 'raw'
          ? { preset: 'raw', rawPreset: true, roundType: state.roundType }
          : state.geometryMode === 'custom'
            ? { preset: 'custom', roundType: state.roundType, ...state.customGeometry }
            : { preset: Number(state.geometryMode), roundType: state.roundType };
      const extras = {
        scale: preset.scale,
        rotation: { ...preset.rotation },
        geometry: viewerGeomOverride,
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

    const hasVertices = modelMeshes.some((m) => m && m.vertexCount > 0);
    if (hasVertices) {
      const refMesh = modelMeshes.find((m) => m.vertexCount > 0) || modelMeshes[0];
      const initialBounds = getMeshesBounds([refMesh]);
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
      } else if (!dbRec && modelMeshes[0]?.appliedLightConfig) {
        const baked = modelMeshes[0].appliedLightConfig;
        const bakedGlow = baked.glow && typeof baked.glow === 'object' ? baked.glow : {};
        state.lightConfig = {
          color: typeof baked.color === 'string' ? baked.color : '#ff9d2e',
          intensity: Number(baked.intensity ?? 2.5),
          distance: Number(baked.distance ?? 24),
          decay: Number(baked.decay ?? 1.8),
          emissive: Number(baked.emissive ?? 1.25),
          glow: {
            enabled: Boolean(bakedGlow.enabled ?? false),
            frequency: Number(bakedGlow.frequency ?? 1.2),
            intensity: Number(bakedGlow.intensity ?? 1.0),
          },
          voxels: Array.isArray(baked.voxels) ? baked.voxels.map((v) => [...v]) : [],
        };
      }
    } else {
      for (const mesh of modelMeshes) {
        modelGroup.add(mesh);
      }
      syncActiveAnimationFrameVisibility();
      const approxRadius = dbRec?.json
        ? Math.max(
            4,
            (Number(dbRec.json.gridSize) || 24) *
              (Number(dbRec.json.geometry?.cellSpacingFactor) || 0.6) *
              (Number(dbRec.json.transform?.scale) || 1) *
              0.65
          )
        : 6;
      if (groundMesh) {
        scene.remove(groundMesh);
        disposeMesh(groundMesh, renderer.gl);
      }
      groundMesh = createStudioGroundPlane(renderer.gl, Math.max(40, approxRadius * 4.5));
      scene.add(groundMesh);
      const emptyBounds = { center: { x: 0, y: 1, z: 0 }, radius: approxRadius };
      renderer.setShadowBounds(emptyBounds.center, emptyBounds.radius);
      if (frameCamera) {
        controls.frameBounds(emptyBounds);
      }
    }

    if (modelSelect.value !== state.presetId) {
      modelSelect.value = state.presetId;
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
  if (state.appMode === 'editor') {
    const mat = state.editorProject.material;
    mat.preset = state.material;
    if (state.material === 'custom') {
      Object.assign(mat, state.customMaterial);
    } else {
      Object.assign(mat, MATERIAL_PRESETS[state.material] || MATERIAL_PRESETS.plastic);
    }
    markEditorDirty();
  }

  const matProps = getEffectiveMaterialProps();
  for (const mesh of modelMeshes) {
    Object.assign(mesh, matProps);
  }
  updateActiveButtons();
}

function scheduleCustomGeometryRebuild() {
  if (state.appMode === 'editor') {
    state.editorProject.geometry = {
      preset: 'custom',
      roundType: state.roundType,
      ...state.customGeometry,
    };
    markEditorDirty();
  }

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

async function saveAutosaveDraftNow() {
  if (!projectDB) return null;
  if (autosaveTimer) {
    window.clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
  if (state.appMode === 'editor') {
    state.editorProject.name =
      projectNameInput.value.trim() || state.editorProject.name || 'Untitled Project';
    state.editorProject.tag = projectTagInput.value.trim();
  }
  const payload = buildExportableUnifiedJson(state.editorProject);
  const draft = await projectDB.saveDraft(payload);
  await refreshSavedProjects();
  return draft;
}

function scheduleAutosaveDraft() {
  if (!projectDB) return;
  if (autosaveTimer) {
    window.clearTimeout(autosaveTimer);
  }
  autosaveTimer = window.setTimeout(() => {
    autosaveTimer = null;
    saveAutosaveDraftNow().catch((err) => console.warn('Autosave failed:', err));
  }, 350);
}

function markEditorDirty() {
  state.editorDirty = true;
  scheduleAutosaveDraft();
}

async function refreshSavedProjects() {
  if (!projectDB) return;
  try {
    state.savedProjects = await projectDB.list({ includeDraft: true });
    updateSavedProjectsUI();
    populateModelSelector();
  } catch (err) {
    console.warn('Could not read IndexedDB projects:', err);
  }
}

async function openSavedProject(id) {
  if (!projectDB) return;
  const rec = await projectDB.get(id);
  if (!rec || !rec.json) return;

  editHistory.clear();
  const resolvedId = rec.isDraft
    ? rec.sourceId || rec.json.id || `proj_${Date.now()}`
    : rec.id;
  state.editorProject = expandProjectForEditor(
    normalizeUnifiedProject({
      ...rec.json,
      id: resolvedId,
      name: rec.name,
    }),
    24
  );
  state.editorDirty = Boolean(rec.isDraft);
  state.editorSourcePresetId = null;
  state.appMode = 'editor';
  state.animIndex = 0;
  state.editorAnimPlaying = false;
  state.autoRotate = false;
  controls.autoRotate = false;
  syncInspectorFromUnifiedProject(state.editorProject);
  rebuildEditorModel({ frameCamera: true, fastBuild: false });
}

async function deleteSavedProject(id) {
  if (!projectDB) return;
  await projectDB.remove(id);
  const wasViewingDeleted = state.presetId === `db:${id}`;
  if (wasViewingDeleted) {
    state.presetId = examplePresets[0].id;
    applyPresetSettingsToState(getPresetById(state.presetId));
  }
  if (id === DRAFT_ID) {
    state.editorDirty = false;
  }
  await refreshSavedProjects();
  if (wasViewingDeleted && state.appMode === 'viewer') {
    await loadActiveModel({ frameCamera: true });
  }
}

async function saveCurrentProjectToDB() {
  if (!projectDB) return;
  if (autosaveTimer) {
    window.clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
  state.editorProject.name =
    projectNameInput.value.trim() || state.editorProject.name || 'Untitled Project';
  state.editorProject.tag = projectTagInput.value.trim();
  const payload = buildExportableUnifiedJson(state.editorProject);
  const saved = await projectDB.save({
    id: state.editorProject.id,
    name: state.editorProject.name,
    tag: state.editorProject.tag,
    isDraft: false,
    json: payload,
  });
  state.editorProject.id = saved.id;
  state.editorDirty = false;
  state.editorSourcePresetId = null;
  await projectDB.clearDraft();
  if (state.presetId === `db:${DRAFT_ID}`) {
    state.presetId = `db:${saved.id}`;
  }
  await refreshSavedProjects();

  saveProjectBtn.textContent = 'Saved!';
  if (saveFeedbackTimer) window.clearTimeout(saveFeedbackTimer);
  saveFeedbackTimer = window.setTimeout(() => {
    saveProjectBtn.textContent = 'Save';
    saveFeedbackTimer = null;
  }, 1400);
}

function buildExportableUnifiedJson(project) {
  const compacted = compactProjectToBounds(project);
  const out = {
    id: compacted.id,
    name: compacted.name,
    ...(compacted.tag ? { tag: compacted.tag } : {}),
    gridSize: compacted.gridSize,
    colorList: [...compacted.colorList],
    sprites: structuredClone(compacted.sprites),
    geometry: structuredClone(compacted.geometry),
    material: structuredClone(compacted.material),
    transform: structuredClone(compacted.transform),
    animationSpeed: compacted.animationSpeed,
  };
  if (compacted.lightConfig && Array.isArray(compacted.lightConfig.voxels) && compacted.lightConfig.voxels.length > 0) {
    out.lightConfig = structuredClone(compacted.lightConfig);
  }
  return out;
}

function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function toSafeFileSlug(name, fallback = 'voxel_model') {
  const raw = String(name || fallback).trim() || fallback;
  const slug = raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return slug || fallback;
}

async function getActiveViewerExportJson() {
  if (isDbPresetId(state.presetId)) {
    const dbId = getDbIdFromPresetId(state.presetId);
    const rec = findSavedProjectRecord(dbId) || (projectDB ? await projectDB.get(dbId) : null);
    if (rec && rec.json) {
      const proj = normalizeUnifiedProject({ ...rec.json, id: rec.id, name: rec.name });
      const snap = loader.getPresetSnapshot();
      proj.geometry = {
        preset: state.geometryMode,
        roundType: state.roundType,
        subdivisions: snap.subdivisions,
        roundingFactor: snap.roundingFactor,
        bulgeAmount: snap.bulgeAmount,
        cellSpacingFactor: snap.cellSpacingFactor,
      };
      proj.material = { preset: state.material, ...getEffectiveMaterialProps() };
      proj.lightConfig = structuredClone(state.lightConfig);
      return buildExportableUnifiedJson(proj);
    }
  }

  const preset = getPresetById(state.presetId);
  if (preset && !preset.procedural) {
    const rawJson = await loader.parseJsonFile(preset.path);
    if (rawJson) {
      const proj = normalizeUnifiedProject(rawJson, preset);
      const snap = loader.getPresetSnapshot();
      proj.geometry = {
        preset: state.geometryMode,
        roundType: state.roundType,
        subdivisions: snap.subdivisions,
        roundingFactor: snap.roundingFactor,
        bulgeAmount: snap.bulgeAmount,
        cellSpacingFactor: snap.cellSpacingFactor,
      };
      proj.material = { preset: state.material, ...getEffectiveMaterialProps() };
      if (state.lightConfig.voxels.length > 0) {
        proj.lightConfig = structuredClone(state.lightConfig);
      }
      return buildExportableUnifiedJson(proj);
    }
  }
  return null;
}

function getActiveModelDisplayName() {
  if (state.appMode === 'editor') {
    return projectNameInput.value.trim() || state.editorProject.name || 'voxel_model';
  }
  if (isDbPresetId(state.presetId) && state.activeDbRecord) {
    return state.activeDbRecord.name || 'voxel_model';
  }
  return getPresetById(state.presetId)?.label || 'voxel_model';
}

function exportCurrentProjectJson() {
  state.editorProject.name = projectNameInput.value.trim() || state.editorProject.name || 'voxel_model';
  const payload = buildExportableUnifiedJson(state.editorProject);
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json' });
  const safeFileName = toSafeFileSlug(state.editorProject.name || state.editorProject.id, 'voxel_model');
  triggerBlobDownload(blob, `${safeFileName}.json`);
}

function exportActiveModelGlb(frameMode = 'all') {
  if (state.appMode === 'editor' && refineCullingTimer) {
    window.clearTimeout(refineCullingTimer);
    refineCullingTimer = null;
    rebuildEditorModel({ frameCamera: false, fastBuild: false });
  }
  const modelName = getActiveModelDisplayName();
  const animationSpeed =
    state.appMode === 'editor'
      ? state.editorProject.animationSpeed || 120
      : isDbPresetId(state.presetId)
        ? state.activeDbRecord?.json?.animationSpeed || 120
        : getPresetById(state.presetId)?.animationSpeed || 120;

  const glbBytes = exportMeshesToGLB(modelMeshes, {
    name: modelName,
    animationSpeed,
    materialPreset: state.material,
    materialProps: getEffectiveMaterialProps(),
    lightConfig: getActiveLightConfig(),
    frameMode,
    activeFrameIndex: state.animIndex,
  });
  const blob = new Blob([glbBytes], { type: 'model/gltf-binary' });
  triggerBlobDownload(blob, `${toSafeFileSlug(modelName, 'voxel_model')}.glb`);
}

const exportDialogState = {
  format: 'glb',
  frames: 'all',
  canGlb: true,
  canJson: true,
};

function syncExportModalUI() {
  const hasMultiFrames = modelMeshes.length > 1;
  const glbBtn = exportFormatCards.find((b) => b.dataset.exportFormat === 'glb');
  const jsonBtn = exportFormatCards.find((b) => b.dataset.exportFormat === 'json');

  if (glbBtn) glbBtn.disabled = !exportDialogState.canGlb;
  if (jsonBtn) jsonBtn.disabled = !exportDialogState.canJson;

  if (exportDialogState.format === 'glb' && !exportDialogState.canGlb && exportDialogState.canJson) {
    exportDialogState.format = 'json';
  } else if (exportDialogState.format === 'json' && !exportDialogState.canJson && exportDialogState.canGlb) {
    exportDialogState.format = 'glb';
  }

  exportFormatCards.forEach((btn) => {
    const active = btn.dataset.exportFormat === exportDialogState.format;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });

  exportFramesButtons.forEach((btn) => {
    const active = btn.dataset.exportFrames === exportDialogState.frames;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  exportGlbFramesRow.hidden = !(exportDialogState.format === 'glb' && hasMultiFrames);

  let note = '';
  if (exportDialogState.format === 'glb' && !exportDialogState.canGlb) {
    note = 'Add at least one voxel before exporting as GLB.';
  } else if (exportDialogState.format === 'json' && !exportDialogState.canJson) {
    note = 'Procedural meshes can only be exported as GLB.';
  }
  exportStatusNote.textContent = note;
  exportStatusNote.hidden = !note;

  const canConfirm =
    (exportDialogState.format === 'glb' && exportDialogState.canGlb) ||
    (exportDialogState.format === 'json' && exportDialogState.canJson);
  confirmExportBtn.disabled = !canConfirm;
  confirmExportBtn.textContent = exportDialogState.format === 'glb' ? 'Download .GLB' : 'Download .JSON';
}

function openExportModal() {
  exportDialogState.canGlb = modelMeshes.some((m) => m && m.vertexCount > 0);
  const preset = getPresetById(state.presetId);
  exportDialogState.canJson =
    state.appMode === 'editor' || isDbPresetId(state.presetId) || Boolean(preset && !preset.procedural);
  exportModelSubtitle.textContent = getActiveModelDisplayName();
  syncExportModalUI();
  exportModal.hidden = false;
  confirmExportBtn.focus();
}

function closeExportModal() {
  exportModal.hidden = true;
}

async function cloneCurrentPresetToEditor({ markDirty = true } = {}) {
  if (isDbPresetId(state.presetId)) {
    const dbId = getDbIdFromPresetId(state.presetId);
    const rec = findSavedProjectRecord(dbId) || (projectDB ? await projectDB.get(dbId) : null);
    if (rec && rec.json) {
      const resolvedId = rec.isDraft
        ? rec.sourceId || rec.json.id || `proj_${Date.now()}`
        : rec.id;
      const cloned = normalizeUnifiedProject({ ...rec.json, id: resolvedId, name: rec.name });
      const snap = loader.getPresetSnapshot();
      cloned.geometry = {
        preset: state.geometryMode,
        roundType: state.roundType,
        subdivisions: snap.subdivisions,
        roundingFactor: snap.roundingFactor,
        bulgeAmount: snap.bulgeAmount,
        cellSpacingFactor: snap.cellSpacingFactor,
      };
      cloned.material = {
        preset: state.material,
        ...getEffectiveMaterialProps(),
      };
      cloned.lightConfig = structuredClone(state.lightConfig);
      expandProjectForEditor(cloned, 24);
      state.editorProject = cloned;
      state.editorDirty = Boolean(rec.isDraft || markDirty);
      state.editorSourcePresetId = null;
      editHistory.clear();
      state.appMode = 'editor';
      state.animIndex = 0;
      state.editorAnimPlaying = false;
      state.autoRotate = false;
      controls.autoRotate = false;
      syncInspectorFromUnifiedProject(state.editorProject);
      rebuildEditorModel({ frameCamera: true, fastBuild: false });
      return;
    }
  }

  const preset = getPresetById(state.presetId);
  if (preset.procedural) {
    state.editorProject = createEmptyProject({ name: `${preset.label} Custom`, gridSize: 24 });
  } else {
    const rawJson = await loader.parseJsonFile(preset.path);
    if (!rawJson) return;
    const cloned = normalizeUnifiedProject(rawJson, preset);
    cloned.id = `${preset.id}_${Date.now()}`;
    cloned.name = markDirty ? `${preset.label} (Edited)` : preset.label;
    cloned.tag = cloned.tag || preset.category || '';

    // Preserve active viewer tweaks (geometry, material, lights)
    const snap = loader.getPresetSnapshot();
    cloned.geometry = {
      preset: state.geometryMode,
      roundType: state.roundType,
      subdivisions: snap.subdivisions,
      roundingFactor: snap.roundingFactor,
      bulgeAmount: snap.bulgeAmount,
      cellSpacingFactor: snap.cellSpacingFactor,
    };
    cloned.material = {
      preset: state.material,
      ...getEffectiveMaterialProps(),
    };
    if (state.lightConfig.voxels.length > 0) {
      cloned.lightConfig = structuredClone(state.lightConfig);
    }
    expandProjectForEditor(cloned, 24);
    state.editorProject = cloned;
  }

  editHistory.clear();
  state.appMode = 'editor';
  state.animIndex = 0;
  state.editorAnimPlaying = false;
  state.editorDirty = false;
  state.editorSourcePresetId = preset.id;
  state.autoRotate = false;
  controls.autoRotate = false;
  syncInspectorFromUnifiedProject(state.editorProject);
  rebuildEditorModel({ frameCamera: true, fastBuild: false });
  if (markDirty) {
    markEditorDirty();
  }
}

async function enterEditorMode() {
  if (isDbPresetId(state.presetId)) {
    const dbId = getDbIdFromPresetId(state.presetId);
    const rec = findSavedProjectRecord(dbId) || (projectDB ? await projectDB.get(dbId) : null);
    if (rec && rec.json) {
      const targetId = rec.isDraft ? rec.sourceId || rec.json.id || state.editorProject.id : rec.id;
      const shouldLoadFromDb =
        state.viewerSelectionExplicit ||
        (!state.editorDirty && (!rec.isDraft ? state.editorProject.id !== targetId : false));
      if (shouldLoadFromDb) {
        state.viewerSelectionExplicit = false;
        await openSavedProject(rec.id);
        return;
      }
    }
  } else {
    const shouldLoadExample =
      state.viewerSelectionExplicit ||
      !state.editorDirty ||
      (state.editorSourcePresetId && state.editorSourcePresetId !== state.presetId);
    if (shouldLoadExample) {
      state.viewerSelectionExplicit = false;
      await cloneCurrentPresetToEditor({ markDirty: false });
      return;
    }
  }

  state.viewerSelectionExplicit = false;
  state.appMode = 'editor';
  state.autoRotate = false;
  controls.autoRotate = false;
  syncInspectorFromUnifiedProject(state.editorProject);
  rebuildEditorModel({ frameCamera: true, fastBuild: false });
}

async function enterViewerMode() {
  state.editorProject.name =
    projectNameInput.value.trim() || state.editorProject.name || 'Untitled Project';
  state.editorProject.tag = projectTagInput.value.trim();

  if (!state.editorDirty && state.editorSourcePresetId) {
    state.appMode = 'viewer';
    state.editorAnimPlaying = false;
    state.pickMode = false;
    canvas.classList.toggle('is-picking', false);
    state.presetId = state.editorSourcePresetId;
    state.viewerSelectionExplicit = false;
    applyPresetSettingsToState(getPresetById(state.presetId));
    populateModelSelector();
    await loadActiveModel({ frameCamera: true });
    return;
  }

  const hasSavedMatch = state.savedProjects.some(
    (p) => !p.isDraft && p.id === state.editorProject.id
  );
  const needsDraft = state.editorDirty || !hasSavedMatch;

  let targetDbId = state.editorProject.id;
  if (needsDraft && projectDB) {
    await saveAutosaveDraftNow();
    targetDbId = DRAFT_ID;
  } else {
    await refreshSavedProjects();
  }

  state.appMode = 'viewer';
  state.editorAnimPlaying = false;
  state.pickMode = false;
  canvas.classList.toggle('is-picking', false);
  state.presetId = `db:${targetDbId}`;
  state.viewerSelectionExplicit = false;

  const rec =
    findSavedProjectRecord(targetDbId) || (projectDB ? await projectDB.get(targetDbId) : null);
  if (rec && rec.json) {
    applyDbProjectSettingsToState(rec);
    const maxFrame = Math.max(0, (rec.json.sprites?.length || 1) - 1);
    if (state.animIndex > maxFrame) {
      state.animIndex = 0;
    }
  }

  populateModelSelector();
  await loadActiveModel({ frameCamera: true });
}

function handleEditorCanvasClick(ndcX, ndcY, toolOverride = state.editorTool) {
  const proj = state.editorProject;
  const spriteIdx = state.animIndex;
  const activeTool = toolOverride || state.editorTool;
  const visibleMeshes = modelMeshes.filter((m) => m && m.visible !== false);

  raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
  const hits = raycaster.intersectObjects(visibleMeshes);
  const hit = hits.length > 0 ? hits[0] : null;

  if (activeTool === EditorTool.Light) {
    if (hit && hit.voxelKey) {
      const [layer, row, col] = hit.voxelKey.split(',').map(Number);
      toggleSelectedVoxel(spriteIdx, layer, row, col);
    }
    return;
  }

  if (activeTool === EditorTool.Eyedropper) {
    if (hit && hit.voxelKey) {
      const [layer, row, col] = hit.voxelKey.split(',').map(Number);
      const val = getVoxelAt(proj, spriteIdx, layer, row, col);
      if (val > 0) {
        state.activeColorIndex = val;
        updateEditorUI();
      }
    }
    return;
  }

  if (activeTool === EditorTool.Erase) {
    if (hit && hit.voxelKey) {
      const [layer, row, col] = hit.voxelKey.split(',').map(Number);
      editHistory.push(proj);
      const res = setVoxelAt(proj, spriteIdx, layer, row, col, 0);
      if (res.changed) {
        markEditorDirty();
        rebuildEditorModel({ frameCamera: false, fastBuild: true });
      }
    }
    return;
  }

  if (activeTool === EditorTool.Paint) {
    if (hit && hit.voxelKey) {
      const [layer, row, col] = hit.voxelKey.split(',').map(Number);
      editHistory.push(proj);
      const res = setVoxelAt(proj, spriteIdx, layer, row, col, state.activeColorIndex);
      if (res.changed) {
        markEditorDirty();
        rebuildEditorModel({ frameCamera: false, fastBuild: true });
      }
    }
    return;
  }

  if (activeTool === EditorTool.Add) {
    if (hit && hit.voxelKey) {
      const adj = computeAdjacentCellFromHit(hit);
      if (!adj) return;
      editHistory.push(proj);
      const res = setVoxelAt(proj, spriteIdx, adj.layer, adj.row, adj.col, state.activeColorIndex);
      if (res.changed) {
        markEditorDirty();
        rebuildEditorModel({ frameCamera: false, fastBuild: true });
      }
    } else {
      const activeMesh = modelMeshes[spriteIdx] || modelMeshes[0] || null;
      const floorTarget = intersectRayWithFloorGrid(raycaster.ray, activeMesh, proj, spriteIdx);
      if (floorTarget) {
        editHistory.push(proj);
        const res = setVoxelAt(
          proj,
          spriteIdx,
          floorTarget.layer,
          floorTarget.row,
          floorTarget.col,
          state.activeColorIndex
        );
        if (res.changed) {
          markEditorDirty();
          rebuildEditorModel({ frameCamera: false, fastBuild: true });
        }
      }
    }
  }
}

function bindUIEvents() {
  modeViewerBtn.addEventListener('click', () => {
    if (state.appMode !== 'viewer') enterViewerMode();
  });

  modeEditorBtn.addEventListener('click', () => {
    if (state.appMode !== 'editor') enterEditorMode();
  });

  const setManualOpen = (open) => {
    manualModal.hidden = !open;
    manualBtn.classList.toggle('is-active', open);
    manualBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      manualContent.scrollTop = 0;
      closeManualBtn.focus();
    } else {
      manualBtn.focus();
    }
  };

  manualBtn.addEventListener('click', () => {
    setManualOpen(manualModal.hidden);
  });

  closeManualBtn.addEventListener('click', () => {
    setManualOpen(false);
  });

  manualModal.addEventListener('click', (e) => {
    if (e.target === manualModal) {
      setManualOpen(false);
    }
  });

  const MANUAL_LANG_KEY = 'air_engine_manual_lang';
  const applyManualLang = (lang, persist = false) => {
    const normalized = lang === 'en' ? 'en' : 'es';
    manualModal.dataset.lang = normalized;
    manualLangButtons.forEach((btn) => {
      const active = btn.dataset.manualLang === normalized;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (persist) {
      try {
        localStorage.setItem(MANUAL_LANG_KEY, normalized);
      } catch {
        // ignore storage errors
      }
    }
  };

  try {
    applyManualLang(localStorage.getItem(MANUAL_LANG_KEY) || 'es', false);
  } catch {
    applyManualLang('es', false);
  }

  manualLangButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyManualLang(btn.dataset.manualLang, true);
    });
  });

  manualNavLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = link.getAttribute('href')?.slice(1);
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      manualNavLinks.forEach((el) => el.classList.toggle('is-active', el === link));
    });
  });

  copyCodeButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const codeEl = btn.parentElement?.querySelector('code');
      if (!codeEl) return;
      const isEn = Boolean(btn.closest('[data-i18n="en"]')) || manualModal.dataset.lang === 'en';
      try {
        await navigator.clipboard.writeText(codeEl.textContent || '');
        btn.textContent = isEn ? 'Copied' : 'Copiado';
      } catch {
        btn.textContent = 'Error';
      }
      window.setTimeout(() => {
        btn.textContent = isEn ? 'Copy' : 'Copiar';
      }, 1400);
    });
  });

  cloneToEditorBtn.addEventListener('click', () => {
    cloneCurrentPresetToEditor();
  });

  modelSelect.addEventListener('change', async () => {
    state.presetId = modelSelect.value;
    state.viewerSelectionExplicit = true;
    state.lightConfig.voxels = [];
    if (isDbPresetId(state.presetId)) {
      const dbId = getDbIdFromPresetId(state.presetId);
      const rec = findSavedProjectRecord(dbId) || (projectDB ? await projectDB.get(dbId) : null);
      applyDbProjectSettingsToState(rec);
    } else {
      const preset = getPresetById(state.presetId);
      applyPresetSettingsToState(preset);
    }
    loadActiveModel({ frameCamera: true });
  });

  editorResetViewBtn.addEventListener('click', () => {
    controls.reset();
  });

  // Project DB + Import/Export
  projectNameInput.addEventListener('input', () => {
    state.editorProject.name = projectNameInput.value;
    markEditorDirty();
  });

  projectTagInput.addEventListener('input', () => {
    state.editorProject.tag = projectTagInput.value.trim();
    markEditorDirty();
  });

  newProjectBtn.addEventListener('click', () => {
    editHistory.clear();
    const savedOnlyCount = state.savedProjects.filter((p) => !p.isDraft).length;
    state.editorProject = createEmptyProject({
      name: `Model ${savedOnlyCount + 1}`,
      gridSize: Math.max(24, state.editorProject.gridSize || 24),
    });
    state.editorDirty = false;
    state.editorSourcePresetId = null;
    state.animIndex = 0;
    state.editorAnimPlaying = false;
    syncInspectorFromUnifiedProject(state.editorProject);
    rebuildEditorModel({ frameCamera: true, fastBuild: false });
  });

  saveProjectBtn.addEventListener('click', () => {
    saveCurrentProjectToDB();
  });

  exportJsonBtn.addEventListener('click', () => {
    openExportModal();
  });

  if (viewerExportBtn) {
    viewerExportBtn.addEventListener('click', () => {
      openExportModal();
    });
  }

  closeExportBtn.addEventListener('click', closeExportModal);
  cancelExportBtn.addEventListener('click', closeExportModal);
  exportModal.addEventListener('click', (e) => {
    if (e.target === exportModal) closeExportModal();
  });

  exportFormatCards.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      exportDialogState.format = btn.dataset.exportFormat === 'json' ? 'json' : 'glb';
      syncExportModalUI();
    });
  });

  exportFramesButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      exportDialogState.frames = btn.dataset.exportFrames === 'active' ? 'active' : 'all';
      syncExportModalUI();
    });
  });

  confirmExportBtn.addEventListener('click', async () => {
    if (exportDialogState.format === 'glb') {
      exportActiveModelGlb(exportDialogState.frames);
      closeExportModal();
      return;
    }

    if (state.appMode === 'editor') {
      exportCurrentProjectJson();
      closeExportModal();
      return;
    }

    const viewerJson = await getActiveViewerExportJson();
    if (viewerJson) {
      const jsonText = JSON.stringify(viewerJson, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const safeFileName = toSafeFileSlug(viewerJson.name || viewerJson.id, 'voxel_model');
      triggerBlobDownload(blob, `${safeFileName}.json`);
    }
    closeExportModal();
  });

  importJsonBtn.addEventListener('click', () => {
    importJsonInput.value = '';
    importJsonInput.click();
  });

  importJsonInput.addEventListener('change', async () => {
    const file = importJsonInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      editHistory.clear();
      state.editorProject = expandProjectForEditor(normalizeUnifiedProject(parsed), 24);
      state.editorProject.id = parsed.id || `import_${Date.now()}`;
      state.editorProject.name = parsed.name || file.name.replace(/\.json$/i, '');
      state.editorSourcePresetId = null;
      state.appMode = 'editor';
      state.animIndex = 0;
      state.editorAnimPlaying = false;
      syncInspectorFromUnifiedProject(state.editorProject);
      rebuildEditorModel({ frameCamera: true, fastBuild: false });
      markEditorDirty();
    } catch (err) {
      console.error('Invalid JSON project file:', err);
    }
  });

  // Editor tools & Undo/Redo
  toolButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editorTool = btn.dataset.tool;
      updateActiveButtons();
    });
  });

  undoBtn.addEventListener('click', () => {
    const prev = editHistory.undo(state.editorProject);
    if (!prev) return;
    state.editorProject = prev;
    syncInspectorFromUnifiedProject(state.editorProject);
    markEditorDirty();
    rebuildEditorModel({ frameCamera: false, fastBuild: false });
  });

  redoBtn.addEventListener('click', () => {
    const next = editHistory.redo(state.editorProject);
    if (!next) return;
    state.editorProject = next;
    syncInspectorFromUnifiedProject(state.editorProject);
    markEditorDirty();
    rebuildEditorModel({ frameCamera: false, fastBuild: false });
  });

  // Color Palette
  editorColorInput.addEventListener('input', () => {
    editorColorHex.textContent = editorColorInput.value.toUpperCase();
  });

  addColorBtn.addEventListener('click', () => {
    editHistory.push(state.editorProject);
    state.editorProject.colorList.push(editorColorInput.value);
    state.activeColorIndex = state.editorProject.colorList.length;
    markEditorDirty();
    updateEditorUI();
  });

  updateColorBtn.addEventListener('click', () => {
    const idx = state.activeColorIndex - 1;
    if (idx < 0 || idx >= state.editorProject.colorList.length) return;
    editHistory.push(state.editorProject);
    state.editorProject.colorList[idx] = editorColorInput.value;
    markEditorDirty();
    rebuildEditorModel({ frameCamera: false, fastBuild: true });
  });

  removeColorBtn.addEventListener('click', () => {
    const list = state.editorProject.colorList;
    if (list.length <= 1) return;
    const removeOneBased = state.activeColorIndex;
    editHistory.push(state.editorProject);
    list.splice(removeOneBased - 1, 1);

    // Remap color indices in all frames
    for (const frame of state.editorProject.sprites) {
      for (const layer of frame) {
        for (let i = 0; i < layer.length; i++) {
          const val = layer[i];
          if (val === removeOneBased) {
            layer[i] = 0;
          } else if (val > removeOneBased) {
            layer[i] = val - 1;
          }
        }
      }
    }
    state.activeColorIndex = Math.max(1, Math.min(list.length, removeOneBased));
    markEditorDirty();
    rebuildEditorModel({ frameCamera: false, fastBuild: false });
  });

  // Frames
  addFrameBtn.addEventListener('click', () => {
    editHistory.push(state.editorProject);
    state.editorAnimPlaying = false;
    state.editorProject.sprites.push([createBlankLayer(state.editorProject.gridSize)]);
    state.animIndex = state.editorProject.sprites.length - 1;
    markEditorDirty();
    rebuildEditorModel({ frameCamera: false, fastBuild: false });
  });

  dupFrameBtn.addEventListener('click', () => {
    editHistory.push(state.editorProject);
    state.editorAnimPlaying = false;
    const currIdx = state.animIndex;
    const clonedFrame = structuredClone(state.editorProject.sprites[currIdx]);
    state.editorProject.sprites.splice(currIdx + 1, 0, clonedFrame);

    // Shift lightConfig sprite indices & duplicate frame's lights
    const nextLights = [];
    for (const [s, l, r, c] of state.editorProject.lightConfig.voxels) {
      if (s > currIdx) {
        nextLights.push([s + 1, l, r, c]);
      } else if (s === currIdx) {
        nextLights.push([s, l, r, c]);
        nextLights.push([s + 1, l, r, c]);
      } else {
        nextLights.push([s, l, r, c]);
      }
    }
    state.editorProject.lightConfig.voxels = nextLights;
    state.animIndex = currIdx + 1;
    markEditorDirty();
    rebuildEditorModel({ frameCamera: false, fastBuild: false });
  });

  delFrameBtn.addEventListener('click', () => {
    if (state.editorProject.sprites.length <= 1) return;
    editHistory.push(state.editorProject);
    state.editorAnimPlaying = false;
    const delIdx = state.animIndex;
    state.editorProject.sprites.splice(delIdx, 1);
    state.editorProject.lightConfig.voxels = state.editorProject.lightConfig.voxels
      .filter(([s]) => s !== delIdx)
      .map(([s, l, r, c]) => (s > delIdx ? [s - 1, l, r, c] : [s, l, r, c]));
    state.animIndex = Math.max(0, Math.min(state.editorProject.sprites.length - 1, delIdx));
    markEditorDirty();
    rebuildEditorModel({ frameCamera: false, fastBuild: false });
  });

  editorAnimPlayBtn.addEventListener('click', () => {
    state.editorAnimPlaying = !state.editorAnimPlaying;
    state.lastAnimTick = performance.now();
    updateEditorUI();
  });

  sliderAnimSpeed.addEventListener('input', () => {
    state.editorProject.animationSpeed = Number(sliderAnimSpeed.value);
    valAnimSpeed.textContent = String(state.editorProject.animationSpeed);
    markEditorDirty();
  });

  // Geometry Preset & Round Type
  geometryButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const rawVal = btn.dataset.geom;
      if (rawVal === 'custom') {
        const snap =
          state.appMode === 'editor' ? state.editorProject.geometry : loader.getPresetSnapshot();
        state.customGeometry = {
          subdivisions: snap.subdivisions,
          roundingFactor: snap.roundingFactor,
          bulgeAmount: snap.bulgeAmount,
          cellSpacingFactor: snap.cellSpacingFactor,
        };
        state.geometryMode = 'custom';
        if (state.appMode === 'editor') {
          state.editorProject.geometry = {
            preset: 'custom',
            roundType: state.roundType,
            ...state.customGeometry,
          };
          markEditorDirty();
        }
        syncCustomGeometrySliders();
        loadActiveModel({ frameCamera: false });
      } else {
        state.geometryMode = rawVal === 'raw' ? 'raw' : Number(rawVal);
        if (state.appMode === 'editor') {
          const presetBlock =
            state.geometryMode === 'raw'
              ? RAW_VOXEL_PRESET
              : GEOMETRY_PRESETS[Number(state.geometryMode)] || GEOMETRY_PRESETS[1];
          state.editorProject.geometry = {
            preset: state.geometryMode,
            roundType: state.roundType,
            ...presetBlock,
          };
          markEditorDirty();
        }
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
      if (state.appMode === 'editor') {
        state.editorProject.geometry.roundType = state.roundType;
        markEditorDirty();
      }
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

  autoRotateBtn.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    controls.autoRotate = state.autoRotate;
    updateActiveButtons();
  });

  resetViewBtn.addEventListener('click', () => {
    controls.reset();
  });

  togglePanelBtn.addEventListener('click', () => {
    const collapsed = inspectorContainer.classList.toggle('is-collapsed');
    togglePanelBtn.setAttribute('aria-expanded', String(!collapsed));
    togglePanelBtn.setAttribute('aria-label', collapsed ? 'Show panel' : 'Hide panel');
    togglePanelBtn.title = collapsed ? 'Show panel' : 'Hide panel';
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
    if (state.appMode === 'editor') {
      state.editorTool = state.editorTool === EditorTool.Light ? EditorTool.Add : EditorTool.Light;
      updateActiveButtons();
      return;
    }
    if (!modelSupportsVoxelPicking()) return;
    state.pickMode = !state.pickMode;
    if (state.pickMode && state.autoRotate) {
      state.autoRotate = false;
      controls.autoRotate = false;
    }
    updateActiveButtons();
  });

  clearLightsBtn.addEventListener('click', () => {
    const cfg = getActiveLightConfig();
    cfg.voxels = [];
    if (state.appMode === 'editor') {
      state.lightConfig = structuredClone(cfg);
      markEditorDirty();
    }
    applyCurrentLightConfig();
    updateLightUI();
  });

  const onLightModulatorInput = () => {
    const cfg = getActiveLightConfig();
    cfg.color = lightColorInput.value;
    cfg.intensity = Number(sliderLightIntensity.value);
    cfg.distance = Number(sliderLightDistance.value);
    cfg.decay = Number(sliderLightDecay.value);
    cfg.emissive = Number(sliderLightEmissive.value);
    if (!cfg.glow || typeof cfg.glow !== 'object') {
      cfg.glow = { enabled: false, frequency: 1.2, intensity: 1.0 };
    }
    cfg.glow.frequency = Number(sliderGlowFreq.value);
    cfg.glow.intensity = Number(sliderGlowIntensity.value);
    if (state.appMode === 'editor') {
      state.lightConfig = structuredClone(cfg);
      markEditorDirty();
    }
    applyCurrentLightConfig();
    updateLightUI();
  };

  lightColorInput.addEventListener('input', onLightModulatorInput);
  sliderLightIntensity.addEventListener('input', onLightModulatorInput);
  sliderLightDistance.addEventListener('input', onLightModulatorInput);
  sliderLightDecay.addEventListener('input', onLightModulatorInput);
  sliderLightEmissive.addEventListener('input', onLightModulatorInput);
  sliderGlowFreq.addEventListener('input', onLightModulatorInput);
  sliderGlowIntensity.addEventListener('input', onLightModulatorInput);

  glowButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cfg = getActiveLightConfig();
      if (!cfg.glow || typeof cfg.glow !== 'object') {
        cfg.glow = { enabled: false, frequency: 1.2, intensity: 1.0 };
      }
      cfg.glow.enabled = btn.dataset.glow === 'on';
      if (state.appMode === 'editor') {
        state.lightConfig = structuredClone(cfg);
        markEditorDirty();
      }
      applyCurrentLightConfig();
      updateLightUI();
    });
  });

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
    if (!pickPointerStart) return;
    const start = pickPointerStart;
    pickPointerStart = null;
    if (start.shiftKey) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 5) return;

    const isLeftClick = start.button === 0;
    const isRightClick = start.button === 2;
    if (!isLeftClick && !isRightClick) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    if (state.appMode === 'editor') {
      handleEditorCanvasClick(ndcX, ndcY, isRightClick ? EditorTool.Erase : state.editorTool);
      return;
    }

    if (!isLeftClick || !state.pickMode) return;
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

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !exportModal.hidden) {
      e.preventDefault();
      closeExportModal();
      return;
    }
    if (e.key === 'Escape' && !manualModal.hidden) {
      e.preventDefault();
      setManualOpen(false);
      return;
    }
    if (state.appMode !== 'editor' || !manualModal.hidden || !exportModal.hidden) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        redoBtn.click();
      } else {
        undoBtn.click();
      }
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redoBtn.click();
    }
  });

  const PANEL_WIDTH_KEY = 'air_engine_panel_width';
  const DEFAULT_PANEL_WIDTH = 304;
  const MIN_PANEL_WIDTH = 236;
  const getMaxPanelWidth = () => Math.max(MIN_PANEL_WIDTH, Math.min(620, window.innerWidth - 48));
  const clampPanelWidth = (w) => Math.round(Math.max(MIN_PANEL_WIDTH, Math.min(getMaxPanelWidth(), w)));

  const applyPanelWidth = (w, persist = false) => {
    const clamped = clampPanelWidth(w);
    document.documentElement.style.setProperty('--panel-width', `${clamped}px`);
    if (persist) {
      try {
        localStorage.setItem(PANEL_WIDTH_KEY, String(clamped));
      } catch {
        // ignore storage errors
      }
    }
    return clamped;
  };

  try {
    const savedW = Number(localStorage.getItem(PANEL_WIDTH_KEY));
    if (Number.isFinite(savedW) && savedW >= MIN_PANEL_WIDTH) {
      applyPanelWidth(savedW, false);
    }
  } catch {
    // ignore storage errors
  }

  let resizeDrag = null;
  panelResizeHandle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || inspectorContainer.classList.contains('is-collapsed')) return;
    e.preventDefault();
    const rect = inspectorContainer.getBoundingClientRect();
    resizeDrag = { pointerId: e.pointerId, startX: e.clientX, startWidth: rect.width };
    inspectorContainer.classList.add('is-resizing');
    panelResizeHandle.setPointerCapture(e.pointerId);
  });

  panelResizeHandle.addEventListener('pointermove', (e) => {
    if (!resizeDrag || e.pointerId !== resizeDrag.pointerId) return;
    const delta = resizeDrag.startX - e.clientX;
    applyPanelWidth(resizeDrag.startWidth + delta, false);
  });

  const endResizeDrag = (e) => {
    if (!resizeDrag || e.pointerId !== resizeDrag.pointerId) return;
    const delta = resizeDrag.startX - e.clientX;
    applyPanelWidth(resizeDrag.startWidth + delta, true);
    resizeDrag = null;
    inspectorContainer.classList.remove('is-resizing');
  };

  panelResizeHandle.addEventListener('pointerup', endResizeDrag);
  panelResizeHandle.addEventListener('pointercancel', endResizeDrag);
  panelResizeHandle.addEventListener('dblclick', () => {
    applyPanelWidth(DEFAULT_PANEL_WIDTH, true);
  });
  panelResizeHandle.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const curr = inspectorContainer.getBoundingClientRect().width;
      const step = e.key === 'ArrowLeft' ? 16 : -16;
      applyPanelWidth(curr + step, true);
    }
  });

  const PANEL_HEIGHT_KEY = 'air_engine_panel_height';
  const PANEL_MOBILE_HEIGHT_KEY = 'air_engine_panel_mobile_height';
  const MIN_PANEL_HEIGHT = 180;
  const MIN_MOBILE_HEIGHT = 140;
  const isMobileViewport = () => window.innerWidth <= 720;
  const getMaxPanelHeight = () => Math.max(MIN_PANEL_HEIGHT, window.innerHeight - 72);
  const getMaxMobileHeight = () =>
    Math.max(MIN_MOBILE_HEIGHT, Math.round(window.innerHeight * 0.82));

  const applyPanelHeight = (h, persist = false) => {
    if (isMobileViewport()) {
      const clamped = Math.round(Math.max(MIN_MOBILE_HEIGHT, Math.min(getMaxMobileHeight(), h)));
      document.documentElement.style.setProperty('--panel-mobile-height', `${clamped}px`);
      if (persist) {
        try {
          localStorage.setItem(PANEL_MOBILE_HEIGHT_KEY, String(clamped));
        } catch {
          // ignore storage errors
        }
      }
      return clamped;
    }
    const clamped = Math.round(Math.max(MIN_PANEL_HEIGHT, Math.min(getMaxPanelHeight(), h)));
    document.documentElement.style.setProperty('--panel-height', `${clamped}px`);
    if (persist) {
      try {
        localStorage.setItem(PANEL_HEIGHT_KEY, String(clamped));
      } catch {
        // ignore storage errors
      }
    }
    return clamped;
  };

  const resetPanelHeight = () => {
    if (isMobileViewport()) {
      document.documentElement.style.removeProperty('--panel-mobile-height');
      try {
        localStorage.removeItem(PANEL_MOBILE_HEIGHT_KEY);
      } catch {
        // ignore storage errors
      }
    } else {
      document.documentElement.style.removeProperty('--panel-height');
      try {
        localStorage.removeItem(PANEL_HEIGHT_KEY);
      } catch {
        // ignore storage errors
      }
    }
  };

  try {
    const savedDesktopH = Number(localStorage.getItem(PANEL_HEIGHT_KEY));
    if (Number.isFinite(savedDesktopH) && savedDesktopH >= MIN_PANEL_HEIGHT) {
      const clampedDesktop = Math.round(
        Math.max(MIN_PANEL_HEIGHT, Math.min(getMaxPanelHeight(), savedDesktopH))
      );
      document.documentElement.style.setProperty('--panel-height', `${clampedDesktop}px`);
    }
    const savedMobileH = Number(localStorage.getItem(PANEL_MOBILE_HEIGHT_KEY));
    if (Number.isFinite(savedMobileH) && savedMobileH >= MIN_MOBILE_HEIGHT) {
      const clampedMobile = Math.round(
        Math.max(MIN_MOBILE_HEIGHT, Math.min(getMaxMobileHeight(), savedMobileH))
      );
      document.documentElement.style.setProperty('--panel-mobile-height', `${clampedMobile}px`);
    }
  } catch {
    // ignore storage errors
  }

  let heightResizeDrag = null;
  panelResizeHeightHandle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || inspectorContainer.classList.contains('is-collapsed')) return;
    e.preventDefault();
    const rect = inspectorContainer.getBoundingClientRect();
    heightResizeDrag = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startHeight: rect.height,
      mobile: isMobileViewport(),
    };
    inspectorContainer.classList.add('is-resizing');
    panelResizeHeightHandle.setPointerCapture(e.pointerId);
  });

  panelResizeHeightHandle.addEventListener('pointermove', (e) => {
    if (!heightResizeDrag || e.pointerId !== heightResizeDrag.pointerId) return;
    const delta = heightResizeDrag.mobile
      ? heightResizeDrag.startY - e.clientY
      : e.clientY - heightResizeDrag.startY;
    applyPanelHeight(heightResizeDrag.startHeight + delta, false);
  });

  const endHeightResizeDrag = (e) => {
    if (!heightResizeDrag || e.pointerId !== heightResizeDrag.pointerId) return;
    const delta = heightResizeDrag.mobile
      ? heightResizeDrag.startY - e.clientY
      : e.clientY - heightResizeDrag.startY;
    applyPanelHeight(heightResizeDrag.startHeight + delta, true);
    heightResizeDrag = null;
    inspectorContainer.classList.remove('is-resizing');
  };

  panelResizeHeightHandle.addEventListener('pointerup', endHeightResizeDrag);
  panelResizeHeightHandle.addEventListener('pointercancel', endHeightResizeDrag);
  panelResizeHeightHandle.addEventListener('dblclick', resetPanelHeight);
  panelResizeHeightHandle.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const curr = inspectorContainer.getBoundingClientRect().height;
      const step = isMobileViewport()
        ? e.key === 'ArrowUp'
          ? 16
          : -16
        : e.key === 'ArrowDown'
          ? 16
          : -16;
      applyPanelHeight(curr + step, true);
    }
  });

  window.addEventListener('resize', () => {
    const curr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--panel-width'));
    if (Number.isFinite(curr)) {
      applyPanelWidth(curr, false);
    }
    const currH = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        isMobileViewport() ? '--panel-mobile-height' : '--panel-height'
      )
    );
    if (Number.isFinite(currH)) {
      applyPanelHeight(currH, false);
    }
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

  const isPlayingAnim =
    modelMeshes.length > 1 &&
    (state.appMode === 'editor' ? state.editorAnimPlaying : state.animPlaying);

  if (isPlayingAnim) {
    const intervalMs =
      state.appMode === 'editor'
        ? state.editorProject.animationSpeed || 120
        : isDbPresetId(state.presetId)
          ? state.activeDbRecord?.json?.animationSpeed || 120
          : getPresetById(state.presetId).animationSpeed || 80;

    if (now - state.lastAnimTick >= intervalMs) {
      state.animIndex = (state.animIndex + 1) % modelMeshes.length;
      state.lastAnimTick = now;
      syncActiveAnimationFrameVisibility();
      if (state.appMode === 'editor') {
        editorFrameCountLabel.textContent = `${state.animIndex + 1} / ${modelMeshes.length}`;
        const chips = frameChips.querySelectorAll('.frame-chip');
        chips.forEach((c, idx) => c.classList.toggle('is-active', idx === state.animIndex));
      } else {
        animFrameLabel.textContent = `${state.animIndex + 1} / ${modelMeshes.length}`;
      }
    }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(renderLoop);
}

async function init() {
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
  projectDB = new VoxelProjectDB();

  await refreshObjPresets();
  populateModelSelector();
  applyPresetSettingsToState(getPresetById(state.presetId));
  bindUIEvents();

  await refreshSavedProjects();
  try {
    const draft = await projectDB.getDraft();
    if (draft && draft.json) {
      const resolvedId = draft.sourceId || draft.json.id || `proj_${Date.now()}`;
      state.editorProject = expandProjectForEditor(
        normalizeUnifiedProject({
          ...draft.json,
          id: resolvedId,
          name: draft.name,
        }),
        24
      );
      state.editorDirty = true;
    }
  } catch (err) {
    console.warn('Could not restore autosave draft:', err);
  }

  await loadActiveModel({ frameCamera: true });
  requestAnimationFrame(renderLoop);
}

init();
