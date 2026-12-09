# Air Engine — Guía de Uso y Referencia de API

**Autor:** Richard Diez

Motor gráfico WebGL2 modular para modelos voxelizados con sombreado Blinn-Phong (por vértice o por píxel), shadow mapping PCF, editor 3D integrado, persistencia local en IndexedDB y cargador de modelos JSON con presets geométricos y de materiales intactos.

---

## Inicio Rápido (estilo Three.js)

```js
import {
  Scene,
  PerspectiveCamera,
  OrbitControls,
  VoxelRenderer,
  VoxelModelLoader,
  LightingMode,
  ShadowResolution,
  MaterialType,
  RoundType,
  getMeshesBounds,
} from './engine/index.js';

const canvas = document.getElementById('viewportCanvas');

// 1. Crear renderer WebGL2
const renderer = new VoxelRenderer({
  canvas,
  resFactor: 2,
  shadowResolution: ShadowResolution.Medium,
  lightingMode: LightingMode.Pixel,
});

// 2. Crear escena y cámara
const scene = new Scene({ background: [0.09, 0.11, 0.14, 1.0] });
const camera = new PerspectiveCamera(52, canvas.clientWidth / canvas.clientHeight, 0.5, 1000);
const controls = new OrbitControls(camera, canvas, { autoRotate: true });

// 3. Cargar modelo voxel conservando los presets
const loader = new VoxelModelLoader({ gl: renderer.gl });
loader.setGeometry(3);
loader.setRoundType(RoundType.Edges);

const [mesh] = await loader.loadJsonToProgram('obj/tree.json', MaterialType.Plastic, {
  scale: 3.3,
  quality: 'Med',
});
scene.add(mesh);

// 4. Encuadrar cámara y sombras
const bounds = getMeshesBounds([mesh]);
renderer.setShadowBounds(bounds.center, bounds.radius);
controls.frameBounds(bounds);

// 5. Loop de renderizado
let last = performance.now();
function animate(now) {
  const dt = (now - last) / 1000;
  last = now;
  controls.update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
```

---

## Arquitectura de Módulos (`engine/`)

| Módulo | Responsabilidad |
|---|---|
| `engine/index.js` | Punto de entrada único con todas las exportaciones públicas |
| `engine/scene.js` | Grafo de escena (`Object3D`, `Group`, `Scene`), `PerspectiveCamera` y `OrbitControls` |
| `engine/renderer.js` | `VoxelRenderer` / `VoxelEngine` (WebGL2, shadow map, lighting vertex/pixel) |
| `engine/model-loader.js` | `VoxelModelLoader` y constructores de mallas voxel/procedurales |
| `engine/constants.js` | Enums y presets originales (`GEOMETRY_PRESETS`, `MATERIAL_PRESETS`, `MODEL_PRESETS`) |
| `engine/math.js` | Matrices 4x4, normales, centrado y cálculo de bounding box |
| `engine/shaders.js` | Shaders GLSL ES 3.00 para iluminación, sombras y fondo |
| `engine/glb-exporter.js` | Exportador binario glTF 2.0 (`.glb`) con `exportMeshesToGLB` |

---

## Referencia de API

### `VoxelRenderer` / `VoxelEngine`

`new VoxelRenderer({ canvas, resFactor, shadowResolution, lightingMode, clearColor, near, far, fov, onContextLost, onContextRestored })`

- **`renderer.domElement`**: Devuelve el `<canvas>` WebGL2.
- **`renderer.gl`**: Contexto `WebGL2RenderingContext`.
- **`renderer.render(sceneOrMeshes, camera?)`**: Renderiza un `Scene` + `PerspectiveCamera` o un arreglo plano de mallas.
- **`renderer.resize()`**: Ajusta el framebuffer al tamaño CSS actual multiplicado por `resFactor`.
- **`renderer.setSize(width, height)`**: Cambia explícitamente el tamaño CSS del viewport.
- **`renderer.setResFactor(factor)`**: Escala de resolución interna (`1` a `4`).
- **`renderer.setLightingMode(mode)`**: Cambia entre `LightingMode.Vertex` (`'vertex'`) y `LightingMode.Pixel` (`'pixel'`).
- **`renderer.setDirectionalLight({ direction, color, ambientColor, intensity })`**: Configura la luz direccional global y su intensidad.
- **`renderer.setShadowResolution(size)`**: Configura sombras en `ShadowResolution.Off` (`0`), `Low` (`1024`), `Medium` (`2048`) o `High` (`4096`).
- **`renderer.setShadowBounds(center, radius)`**: Ajusta el frustum ortográfico del shadow map al volumen de la escena.
- **`renderer.dispose()`**: Limpia listeners de `webglcontextlost` / `webglcontextrestored`.

---

### `Scene`, `Group`, `Object3D`, `PointLight`

- **`add(...objects)`**: Agrega mallas, grupos o luces (`PointLight`) hijas al nodo (incluyendo `mesh.add(pointLight)`).
- **`remove(...objects)`**: Desvincula hijos.
- **`clear()`**: Elimina todos los hijos directos.
- **`traverse(callback)`**: Ejecuta `callback(node)` recursivamente sobre toda la jerarquía.
- **Propiedades transformables / emissive**: `position: { x, y, z }`, `rotation: { x, y, z }`, `scale: number`, `visible: boolean`, `castShadow: boolean`, `emissive: [r, g, b]`, `emissiveIntensity: number`.

#### Ejemplo: usar un objeto/modelo como fuente de luz (`PointLight` + `emissive`)

```js
import { PointLight } from './engine/index.js';

// El modelo brilla por sí mismo y emite luz a su alrededor (hasta 8 PointLights simultáneas)
const crystalLight = new PointLight({
  color: '#ff9933', // o [1.0, 0.6, 0.2] o 0xff9933
  intensity: 2.2,
  distance: 35,     // 0 = alcance infinito
  decay: 2,
});
crystalLight.position = { x: 0, y: 2, z: 0 };

crystalMesh.emissive = [1.0, 0.5, 0.1];
crystalMesh.emissiveIntensity = 0.85;
crystalMesh.add(crystalLight);
scene.add(crystalMesh);
```

---

### `PerspectiveCamera`

`new PerspectiveCamera(fov = 52, aspect = 1, near = 0.5, far = 1000)`

- **`lookAt(x, y, z)`**: Apunta la cámara al punto indicado y recalcula `viewMatrix`.
- **`setOrbit({ yaw, pitch, distance, target })`**: Posiciona la cámara en coordenadas esféricas.
- **`updateProjectionMatrix()` / `updateViewMatrix()`**: Recalcula las matrices 4x4 manualmente tras cambios de propiedades.

---

### `OrbitControls`

`new OrbitControls(camera, domElement, options?)`

- **`autoRotate`** (`boolean`): Activa o pausa la órbita automática.
- **`update(dt)`**: Actualiza rotación automática y sincroniza `camera`.
- **`frameBounds({ center, radius }, padding = 1.15)`**: Ajusta distancia y objetivo automáticamente al modelo.
- **`saveState()` / `reset()`**: Guarda y restaura la vista por defecto.
- **`dispose()`**: Elimina los listeners de puntero, rueda y tacto.

---

### `VoxelModelLoader`

`new VoxelModelLoader({ gl = null, globalScale = 1 })`

- **`setGeometry(index)`**: Aplica uno de los presets `1` a `5` de `GEOMETRY_PRESETS`.
- **`setRawPreset()`**: Aplica `RAW_VOXEL_PRESET` (`subdivisions: 1`, `roundingFactor: 0`, `cellSpacingFactor: 1`, `bulgeAmount: 0`).
- **`setCustomGeometry({ subdivisions, roundingFactor, bulgeAmount, cellSpacingFactor })`**: Valores personalizados sin modificar los presets originales.
- **`setRoundType(roundType)`**: `RoundType.Edges` (`'edges'`), `RoundType.Faces` (`'faces'`) o `RoundType.InvertedFaces` (`'invertedFaces'`).
- **`getPresetSnapshot()`**: Devuelve los valores activos de subdivisión, redondeo, bulge y espaciado.
- **`loadJsonToProgram(path, materialType, extras)`**: Descarga/parsea un JSON voxel (clásico o unificado), genera geometría, calcula normales, sube buffers a WebGL2 y aplica automáticamente parámetros embebidos y overrides (`extras`).
- **`loadJsonData(json, materialType, extras)`**: Carga directamente un objeto JSON en memoria con la misma precedencia de overrides (`extras` / `materialType` > JSON unificado > estado del loader).
- **`applyLightConfig(meshes, lightConfig)`**: Marca emisivos únicamente los voxels seleccionados (`[sprite, layer, row, col]`) y adjunta hasta 8 `PointLight`s distribuidas por sprite.
- **`VoxelProjectDB`**: Persistencia local del navegador (`IndexedDB`) con `.list()`, `.get(id)`, `.save(record)` y `.remove(id)`.
- **`createCubeRing(numCubes, radius, scale, materialType)`**: Crea la malla procedural de anillo.
- **`createTorusMesh(numSegments, numTubeSegments, majorRadius, minorRadius, scale, materialType)`**: Crea la malla procedural de toroide.
- **`clearMeshes()`**: Elimina buffers GPU de las mallas cargadas.

#### JSON unificado y overrides post-edición

```js
// Carga directa respetando geometry, material, transform, animationSpeed y lightConfig del JSON:
const meshes = await loader.loadJsonToProgram('mi_proyecto.json');

// O con overrides post-edición:
const customMeshes = loader.loadJsonData(projectJson, MaterialType.Metal, {
  scale: 2.5,
  rotation: { x: 0, y: Math.PI * 0.25, z: 0 },
  geometry: { subdivisions: 12 },
  lightConfig: null, // desactiva la luz embebida si se desea
});
```

#### `Raycaster` y formato portátil `lightConfig`

```js
import { Raycaster } from './engine/index.js';

const raycaster = new Raycaster();
raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
const hits = raycaster.intersectObjects(meshes);
if (hits[0]?.voxelKey) {
  const [layer, row, col] = hits[0].voxelKey.split(',').map(Number);
  loader.applyLightConfig(meshes, {
    color: '#ff9d2e',
    intensity: 2.5,
    distance: 24,
    decay: 1.8,
    emissive: 1.25,
    glow: {
      enabled: true,
      frequency: 1.2, // Hz
      intensity: 1.0, // pulso y aura luminosa
    },
    voxels: [[hits[0].mesh.spriteIndex, layer, row, col]],
  });
}
```

---

### Presets Preservados (`engine/constants.js`)

- **`GEOMETRY_PRESETS`**:
  - `1`: `subdivisions: 5`, `roundingFactor: 0.25`, `cellSpacingFactor: 0.6`, `bulgeAmount: 0.1`
  - `2`: `subdivisions: 6`, `roundingFactor: 0.25`, `cellSpacingFactor: 0.6`, `bulgeAmount: 0.2`
  - `3`: `subdivisions: 9`, `roundingFactor: 0.25`, `cellSpacingFactor: 0.6`, `bulgeAmount: 0.3`
  - `4`: `subdivisions: 12`, `roundingFactor: 0.16`, `cellSpacingFactor: 0.85`, `bulgeAmount: 0.4`
  - `5`: `subdivisions: 16`, `roundingFactor: 0.18`, `cellSpacingFactor: 0.76`, `bulgeAmount: 0.5`
- **`RAW_VOXEL_PRESET`**: `subdivisions: 1`, `roundingFactor: 0`, `cellSpacingFactor: 1`, `bulgeAmount: 0`
- **`MATERIAL_PRESETS`**:
  - `metal`: `{ ambientStrength: 0.3, diffuseStrength: 0.0, specularStrength: 2.0, shininess: 4, metallic: 0.0, roughness: 0.24 }`
  - `plastic`: `{ ambientStrength: 0.64, diffuseStrength: 1.0, specularStrength: 0.95, shininess: 6, metallic: 0.0, roughness: 0.35 }`
  - `matte`: `{ ambientStrength: 0.6, diffuseStrength: 0.6, specularStrength: 0.0, shininess: 1, metallic: 0.0, roughness: 0.9 }`
- **`MODEL_PRESETS`**: Catálogo de los 3 modelos de ejemplo (`bomber_lights`, `tree` y `espada` en `obj/*.json`) con su `geometryIndex`, `roundType`, `material`, `scale`, `quality` y `rotation` originales.
- **`exportMeshesToGLB(meshes, options?)`**: Exporta una o varias mallas cargadas a un `Uint8Array` en formato binario **glTF 2.0 (`.glb`)**, conservando colores por vértice en espacio lineal, normales, materiales PBR, primitivas emisivas y animaciones multi-frame (`STEP`).
