# Voxel Engine — Guía de Uso y Referencia de API

Motor gráfico WebGL2 modular para modelos voxelizados con sombreado Blinn-Phong (por vértice o por píxel), shadow mapping PCF y cargador de modelos JSON con presets geométricos y de materiales intactos.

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
- **`renderer.setShadowResolution(size)`**: Configura sombras en `ShadowResolution.Off` (`0`), `Low` (`1024`), `Medium` (`2048`) o `High` (`4096`).
- **`renderer.setShadowBounds(center, radius)`**: Ajusta el frustum ortográfico del shadow map al volumen de la escena.
- **`renderer.dispose()`**: Limpia listeners de `webglcontextlost` / `webglcontextrestored`.

---

### `Scene`, `Group`, `Object3D`

- **`add(...objects)`**: Agrega mallas o grupos hijos al nodo.
- **`remove(...objects)`**: Desvincula hijos.
- **`clear()`**: Elimina todos los hijos directos.
- **`traverse(callback)`**: Ejecuta `callback(node)` recursivamente sobre toda la jerarquía.
- **Propiedades transformables**: `position: { x, y, z }`, `rotation: { x, y, z }`, `scale: number`, `visible: boolean`, `castShadow: boolean`.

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
- **`loadJsonToProgram(path, materialType, extras)`**: Descarga/parsea un JSON voxel, genera geometría, calcula normales, sube buffers a WebGL2 y devuelve `Promise<Mesh[]>`.
- **`createCubeRing(numCubes, radius, scale, materialType)`**: Crea la malla procedural de anillo.
- **`createTorusMesh(numSegments, numTubeSegments, majorRadius, minorRadius, scale, materialType)`**: Crea la malla procedural de toroide.
- **`clearMeshes()`**: Elimina buffers GPU de las mallas cargadas.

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
  - `metal`: `{ ambientStrength: 0.7, diffuseStrength: 0.7, specularStrength: 0.5, shininess: 7 }`
  - `plastic`: `{ ambientStrength: 0.5, diffuseStrength: 0.5, specularStrength: 0.5, shininess: 1 }`
  - `matte`: `{ ambientStrength: 0.6, diffuseStrength: 0.6, specularStrength: 0.0, shininess: 1 }`
- **`MODEL_PRESETS`**: Catálogo completo de los 21 modelos (`obj/*.json` + procedurales) con su `geometryIndex`, `roundType`, `material`, `scale`, `quality` y `rotation` originales.
