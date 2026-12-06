# Air Engine

**Autor:** Richard Diez

**Air Engine** es un motor gráfico WebGL2 modular para modelos voxelizados con visor 3D limpio, editor voxel integrado, luces puntuales por voxel (`PointLight` + emisividad), animación por cuadros, exportación/importación de JSON unificado y almacenamiento local en `IndexedDB`.

## Características Principales

- **Visor 3D (Viewer)**: Visualización limpia sin controles de edición, selector de modelos predefinidos y proyectos guardados en `IndexedDB` (incluyendo borradores autoguardados), reproducción de animaciones, cámara orbital y ajustes de renderizado (Vertex/Pixel, sombras PCF, escala de resolución, suelo y luz solar).
- **Editor 3D (Editor)**: Panel lateral redimensionable y colapsable con herramientas `+ Cube`, `Paint`, `Erase`, `Pick` y `Light`, paleta de colores editable, cuadros de animación, transformación unificada (`scale`, `rotation`), presets geométricos/materiales y configuración portátil de luces (`lightConfig`).
- **Autoguardado y Persistencia Local**: Guarda y administra proyectos en el navegador mediante `VoxelProjectDB` (`IndexedDB`), creando automáticamente un borrador temporal cuando cambias al visor o recargas sin haber guardado manualmente.

## Documentación del Motor

Consulta la referencia técnica completa de la API (`VoxelRenderer`, `Scene`, `PerspectiveCamera`, `OrbitControls`, `Raycaster`, `VoxelModelLoader`, `VoxelProjectDB` y presets) en [`engine/README.md`](engine/README.md).

## Ejecución Local

```bash
npm install
npm run dev
```

Abre `http://localhost:3000` en tu navegador.
