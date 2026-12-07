# Air Engine

**Autor:** Richard Diez

**Air Engine** es un motor gráfico WebGL2 (GLSL ES 3.00) modular sin dependencias externas para crear, iluminar, animar y exportar modelos voxel 3D en el navegador. Incluye un visor 3D limpio, un editor voxel de 24×24 con guardado local en `IndexedDB`, luces puntuales emisivas con modo **Glow**, exportación binaria a **GLB (glTF 2.0)** y **JSON** unificado, y un paquete de módulos ES reutilizable en cualquier aplicación web.

---

## Características Principales

- **Exportación a GLB (glTF 2.0) y JSON:** Desde tanto el **Visor** como el **Editor**, el botón **Export** permite descargar en:
  - **`.glb` binario (glTF 2.0):** Malla 3D estándar lista para Blender, Godot, Unity o Three.js, con colores por vértice en espacio lineal, materiales PBR (`Plastic`, `Metal`, `Matte`, `Custom`), primitivas emisivas y animación multi-frame (`STEP`) u opción de frame actual.
  - **`.json` unificado:** Proyecto compacto con ajuste dinámico del tamaño exacto ocupado por los vóxeles (conservando geometría, material, transformación, velocidad de animación, etiqueta y luces).
- **Visor 3D (Viewer):** Catálogo dinámico cargado automáticamente desde la carpeta `obj/` (`Bomber lights`, `Espada`, `Tree`) y proyectos guardados en `IndexedDB` agrupados por `Tag`, reproducción de animaciones, cámara orbital (`Auto-Orbit` / `Reset View`) y controles en vivo de renderizado (sombreado `Vertex`/`Pixel`, sombras PCF, escala de resolución, suelo e intensidad solar).
- **Editor Voxel 24×24 (Editor):** Panel lateral redimensionable y colapsable con herramientas `+ Cube`, `Paint`, `Erase` (también con clic derecho directo sobre un cubo), `Pick` y `Light`, paleta editable (`+ Add Color`, `Apply`, `Delete`), cuadros de animación (`+ Blank`, `Duplicate`, `Delete`, `Play`, `Speed`), `Undo/Redo` y autoguardado automático de borradores.
- **Luces por Vóxel y Modo Glow:** Convierte cualquier vóxel en fuente de luz puntual (`PointLight`) con color, intensidad, distancia, atenuación (`decay`), emisividad y pulso **Glow** configurable en Hz.
- **Manual Bilingüe Integrado y PWA:** Botón **Manual** (ES/EN) dentro de la interfaz con guía de controles, arquitectura y ejemplos copiables, además de manifiesto web (`manifest.json`) para instalación como PWA.

---

## Usar como Librería (ES Modules / Cloudflare Pages)

Todo el motor vive en `engine/` como módulos ES nativos del navegador (sin bundler). Con CORS habilitado (`_headers`), puedes importarlo directamente desde `https://airengine.pages.dev`:

```html
<canvas id="canvas"></canvas>
<script type="module">
  import {
    VoxelRenderer,
    Scene,
    PerspectiveCamera,
    OrbitControls,
    VoxelModelLoader,
    getMeshesBounds,
  } from 'https://airengine.pages.dev/engine/index.js';

  const canvas = document.getElementById('canvas');
  const renderer = new VoxelRenderer({ canvas });
  const scene = new Scene({ background: [0.09, 0.11, 0.14, 1.0] });
  const camera = new PerspectiveCamera(52, canvas.width / canvas.height, 0.5, 1000);
  const controls = new OrbitControls(camera, canvas);

  const loader = new VoxelModelLoader({ gl: renderer.gl });
  const meshes = await loader.loadJsonToProgram('https://airengine.pages.dev/obj/espada.json');
  meshes.forEach((m) => scene.add(m));
  controls.frameBounds(getMeshesBounds(meshes));

  function loop() {
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  loop();
</script>
```

---

## Estructura del Proyecto

- `index.html`, `style.css`, `app.js`, `editor-tools.js` — Aplicación web principal (Viewer, Editor, Exportación GLB/JSON y Manual bilingüe).
- `engine/` — Motor WebGL2 modular (`renderer.js`, `scene.js`, `model-loader.js`, `glb-exporter.js`, `project-db.js`, `constants.js`, `math.js`, `shaders.js`, `index.js`).
- `obj/` — Modelos voxel `.json` cargados dinámicamente como ejemplos (`bomber_lights.json`, `espada.json`, `tree.json`).
- `server.js` — Servidor Express que sirve los archivos estáticos y expone `/api/obj-models` leyendo `obj/*.json`.
- `_headers`, `manifest.json` — Configuración CORS para hosting estático / Cloudflare Pages y soporte PWA.

---

## Documentación Técnica de la API

Consulta la referencia completa de clases, métodos, formato JSON unificado y `exportMeshesToGLB` en [`engine/README.md`](engine/README.md).

---

## Ejecución Local

```bash
npm install
npm run dev
```

Abre `http://localhost:3000` en tu navegador.
