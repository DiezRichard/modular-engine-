const express = require('express');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const app = express();
const PORT = process.env.PORT || 3000;
const OBJ_DIR = path.join(__dirname, 'obj');

let cachedFallbackPresets = null;
async function getFallbackPresets() {
  if (cachedFallbackPresets) return cachedFallbackPresets;
  try {
    const mod = await import(pathToFileURL(path.join(__dirname, 'engine', 'constants.js')).href);
    cachedFallbackPresets = Array.isArray(mod.MODEL_PRESETS) ? mod.MODEL_PRESETS : [];
  } catch {
    cachedFallbackPresets = [];
  }
  return cachedFallbackPresets;
}

function formatBaseNameLabel(baseName) {
  return baseName
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

app.get('/api/obj-models', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const fallbackPresets = await getFallbackPresets();
    const entries = await fs.promises.readdir(OBJ_DIR, { withFileTypes: true });
    const jsonFiles = entries
      .filter((ent) => ent.isFile() && ent.name.toLowerCase().endsWith('.json'))
      .map((ent) => ent.name)
      .sort((a, b) => a.localeCompare(b));

    const models = [];
    for (const fileName of jsonFiles) {
      const filePath = path.join(OBJ_DIR, fileName);
      try {
        const rawText = await fs.promises.readFile(filePath, 'utf8');
        const json = JSON.parse(rawText);
        if (!json || typeof json !== 'object' || !Array.isArray(json.sprites)) continue;

        const baseName = fileName.replace(/\.json$/i, '');
        const relPath = `obj/${fileName}`;
        const fallback = fallbackPresets.find(
          (p) => p.path === relPath || p.id === (json.id || baseName)
        );

        const geomPreset = json.geometry?.preset;
        const isRaw = geomPreset === 'raw' || geomPreset === 0;
        const preset = {
          id: String(json.id || fallback?.id || baseName),
          label: String(json.name || fallback?.label || formatBaseNameLabel(baseName)),
          category: String(json.tag || fallback?.category || 'Example Models').trim(),
          path: relPath,
          geometryIndex: isRaw ? 3 : Number(geomPreset ?? fallback?.geometryIndex ?? 3),
          rawPreset: Boolean(isRaw || fallback?.rawPreset),
          roundType: String(json.geometry?.roundType || fallback?.roundType || 'edges'),
          material: String(json.material?.preset || fallback?.material || 'plastic'),
          scale:
            json.transform?.scale !== undefined
              ? Number(json.transform.scale)
              : Number(fallback?.scale ?? 1),
          rotation: json.transform?.rotation
            ? {
                x: Number(json.transform.rotation.x) || 0,
                y: Number(json.transform.rotation.y) || 0,
                z: Number(json.transform.rotation.z) || 0,
              }
            : fallback?.rotation
              ? { ...fallback.rotation }
              : { x: 0, y: 0, z: 0 },
        };
        if (json.animationSpeed !== undefined || fallback?.animationSpeed !== undefined) {
          preset.animationSpeed = Number(json.animationSpeed ?? fallback.animationSpeed);
        }
        if (fallback?.quality) {
          preset.quality = fallback.quality;
        }
        models.push(preset);
      } catch (err) {
        console.warn(`Skipping invalid obj model ${fileName}:`, err.message);
      }
    }

    res.json({ models });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not list obj directory' });
  }
});

app.use(express.static(path.join(__dirname)));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
