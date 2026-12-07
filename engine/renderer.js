import {
  DOTS_OFF_STEP,
  DOTS_ON_STEP,
  LightingMode,
  MAX_POINT_LIGHTS,
  RADIAN,
  ShadowResolution,
} from './constants.js';
import {
  createRotationMatrix,
  lookAt,
  matrixMultiply,
  matrixTimesVector,
  orthoMatrixRowMajor,
  toWorldView,
  transposeMatrix,
} from './math.js';
import {
  BG_DOT_FRAGMENT_SHADER,
  BG_DOT_VERTEX_SHADER,
  FRAGMENT_SHADER_SOURCE,
  SHADOW_FRAGMENT_SHADER,
  SHADOW_VERTEX_SHADER,
  VERTEX_SHADER_LIGHT_SINGLE,
} from './shaders.js';

function computeGlowWave(glowConfig, timeSec) {
  if (!glowConfig || !glowConfig.enabled) {
    return { active: false, emissiveMul: 1.0, lightMul: 1.0, glowBoost: 0.0 };
  }
  const freq = Math.max(0.05, Number(glowConfig.frequency ?? 1.2) || 1.2);
  const glowIntensity = Math.max(0, Number(glowConfig.intensity ?? 1.0) || 0);
  const pulse = 0.5 - 0.5 * Math.cos(timeSec * freq * Math.PI * 2);
  const easedPulse = Math.pow(pulse, 1.15);
  const emissiveMul =
    1.0 +
    glowIntensity * (0.25 + 1.15 * easedPulse) -
    (1.0 - easedPulse) * Math.min(0.6, glowIntensity * 0.35);
  const lightMul = 0.7 + glowIntensity * (0.2 + 0.9 * easedPulse);
  const glowBoost = glowIntensity * (0.35 + 1.15 * easedPulse);
  return { active: true, emissiveMul, lightMul, glowBoost };
}

/**
 * Motor de renderizado WebGL2 con shadow mapping PCF e iluminación Blinn-Phong configurable.
 */
export class VoxelEngine {
  /**
   * @param {HTMLCanvasElement} canvas Elemento canvas destino.
   * @param {object} [options]
   * @param {number} [options.resFactor=2] Escala de resolución interna (`1`..`4`).
   * @param {number} [options.shadowResolution=ShadowResolution.Medium] Tamaño del shadow map (`0`, `1024`, `2048`, `4096`).
   * @param {string} [options.lightingMode=LightingMode.Vertex] Modo de sombreado (`'vertex'` o `'pixel'`).
   * @param {[number, number, number, number]} [options.clearColor] Color RGBA de fondo.
   * @param {number} [options.near=0.5] Plano cercano de cámara.
   * @param {number} [options.far=1000] Plano lejano de cámara.
   * @param {number} [options.fov=52] Campo de visión en grados.
   */
  constructor(canvas, options = {}) {
    if (!canvas) {
      throw new Error('A canvas element is required to initialize VoxelEngine.');
    }

    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: true, depth: true });
    if (!this.gl) {
      throw new Error('WebGL2 context is required to run VoxelEngine.');
    }

    this.resFactor = options.resFactor ?? 2;
    this.shadowResolution = options.shadowResolution ?? ShadowResolution.Medium;
    this.lightingMode = options.lightingMode ?? LightingMode.Vertex;
    this.pixelStep = options.pixelStep ?? DOTS_OFF_STEP;
    this.dotSize = 1;
    this.dotStep = this.pixelStep;
    this.dotStepX = this.pixelStep * 2;

    this.clearColor = options.clearColor ?? [0.09, 0.11, 0.14, 1.0];
    this.bgColorTop = options.bgColorTop ?? [130 / 255, 165 / 255, 195 / 255];
    this.bgColorBottom = options.bgColorBottom ?? [55 / 255, 70 / 255, 85 / 255];

    this.camera = {
      mode: 'orbit',
      position: { x: 0, y: 12, z: 26 },
      target: { x: 0, y: 4, z: 0 },
      right: { x: 1, y: 0, z: 0 },
      up: { x: 0, y: 1, z: 0 },
      forward: { x: 0, y: 0, z: -1 },
      rotation: { x: 0, y: 0, z: 0 },
      near: options.near ?? 0.5,
      far: options.far ?? 1000,
      fov: options.fov ?? 52,
      dirty: true,
    };

    this.light = {
      dir: options.lightDir ?? [-0.1, 1.0, 0.1],
      color: options.lightColor ?? null,
      ambientColor: options.ambientColor ?? null,
      intensity: options.lightIntensity ?? 1.0,
      eyeOffset: [-15, 50, 20],
      targetOffset: [20, -20, -20],
      span: 60,
    };

    this.pMatrix = this._createProjectionMatrix(1);
    this.viewMatrix = null;
    this.lightViewMatrix = null;
    this.lightOrtho = orthoMatrixRowMajor(-60, 60, -60, 60, 0.1, 250);

    this._tLightMat = new Float32Array(16);
    this._tempModelMatrix = new Float32Array(16);
    this._tempViewMatrix = new Float32Array(16);
    this._tempProjMatrix = new Float32Array(16);
    this._pointLightPosBuf = new Float32Array(MAX_POINT_LIGHTS * 3);
    this._pointLightColorBuf = new Float32Array(MAX_POINT_LIGHTS * 3);
    this._pointLightParamBuf = new Float32Array(MAX_POINT_LIGHTS * 3);

    this.resources = {
      cameraShaderProgram: null,
      lightShaderProgram: null,
      shadowFramebuffer: null,
      shadowDepthTexture: null,
      positionAttributeLocation: -1,
      colorAttributeLocation: -1,
      normalAttributeLocation: -1,
      emissiveAttributeLocation: -1,
      projectionUniformLocation: null,
      viewMatrixUniformLocation: null,
      modelMatrixUniformLocation: null,
      lightDir1Location: null,
      viewPosLocation: null,
      ambientColorLocation: null,
      lightColorLocation: null,
      shininessLocation: null,
      ambientStrengthLocation: null,
      diffuseStrengthLocation: null,
      specularStrengthLocation: null,
      uCameraPosLocation: null,
      uMetallicLocation: null,
      uRoughnessLocation: null,
      uPointLightCountLocation: null,
      uPointLightPositionsLocation: null,
      uPointLightColorsLocation: null,
      uPointLightParamsLocation: null,
      uEmissiveLocation: null,
      uEmissiveIntensityLocation: null,
      camPosZLocation: null,
      tileScaleLocation: null,
      uIsCell: null,
      uDotStepLocation: null,
      uDotRadiusLocation: null,
      uUseDotsLocation: null,
      uShadowMapSizeLocation: null,
      uUseShadowsLocation: null,
      uPerPixelLightingLocation: null,
      aPosition: -1,
      uModelMatrix: null,
      uLightMatrix: null,
      bgDotProgram: null,
      bgDotVao: null,
      bgDotUniforms: null,
    };

    this.contextLost = false;
    this.onContextLost = options.onContextLost ?? null;
    this.onContextRestored = options.onContextRestored ?? null;

    this._bindContextEvents();
    this._initGL();
    this.resize();
  }

  _bindContextEvents() {
    this._handleContextLost = (event) => {
      event.preventDefault();
      this.contextLost = true;
      if (this.onContextLost) this.onContextLost();
    };

    this._handleContextRestored = () => {
      this.contextLost = false;
      this._initGL();
      this.resize();
      if (this.onContextRestored) this.onContextRestored();
    };

    this.canvas.addEventListener('webglcontextlost', this._handleContextLost);
    this.canvas.addEventListener('webglcontextrestored', this._handleContextRestored);
  }

  destroy() {
    this.canvas.removeEventListener('webglcontextlost', this._handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this._handleContextRestored);
  }

  _createProjectionMatrix(aspect) {
    const fVal = 1 / Math.tan((this.camera.fov / 2) * RADIAN);
    const { near, far } = this.camera;
    return [
      [fVal / Math.max(0.01, aspect), 0, 0, 0],
      [0, fVal, 0, 0],
      [0, 0, (far + near) / (near - far), (2 * far * near) / (near - far)],
      [0, 0, -1, 0],
    ];
  }

  _compileShader(src, type) {
    const { gl } = this;
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader));
    }
    return shader;
  }

  _initGL() {
    this._initShadowMap();
    this._initMainPass();
    this._initBackgroundDotPass();
  }

  _initShadowMap() {
    const { gl, resources } = this;
    resources.shadowFramebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, resources.shadowFramebuffer);

    resources.shadowDepthTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, resources.shadowDepthTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      this.shadowResolution,
      this.shadowResolution,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      resources.shadowDepthTexture,
      0
    );
    gl.drawBuffers([]);

    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      console.error('Shadow framebuffer incomplete');
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const vs = this._compileShader(SHADOW_VERTEX_SHADER, gl.VERTEX_SHADER);
    const fs = this._compileShader(SHADOW_FRAGMENT_SHADER, gl.FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (program && vs && fs) {
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('Shadow program link error:', gl.getProgramInfoLog(program));
      }
      resources.lightShaderProgram = program;
      resources.aPosition = gl.getAttribLocation(program, 'position');
      resources.uLightMatrix = gl.getUniformLocation(program, 'lightMatrix');
      resources.uModelMatrix = gl.getUniformLocation(program, 'modelMatrix');
    }
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
  }

  _initMainPass() {
    const { gl, resources } = this;
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.DEPTH_TEST);

    const vs = this._compileShader(VERTEX_SHADER_LIGHT_SINGLE, gl.VERTEX_SHADER);
    const fs = this._compileShader(FRAGMENT_SHADER_SOURCE, gl.FRAGMENT_SHADER);

    const program = gl.createProgram();
    if (!program || !vs || !fs) return;

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Main program link error:', gl.getProgramInfoLog(program));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    gl.useProgram(program);
    resources.cameraShaderProgram = program;

    resources.positionAttributeLocation = gl.getAttribLocation(program, 'position');
    resources.colorAttributeLocation = gl.getAttribLocation(program, 'color');
    resources.normalAttributeLocation = gl.getAttribLocation(program, 'normal');
    resources.emissiveAttributeLocation = gl.getAttribLocation(program, 'aEmissive');

    resources.projectionUniformLocation = gl.getUniformLocation(program, 'projection');
    resources.viewMatrixUniformLocation = gl.getUniformLocation(program, 'viewMatrix');
    resources.modelMatrixUniformLocation = gl.getUniformLocation(program, 'modelMatrix');

    resources.lightDir1Location = gl.getUniformLocation(program, 'lightDir1');
    resources.viewPosLocation = gl.getUniformLocation(program, 'viewPos');
    resources.ambientColorLocation = gl.getUniformLocation(program, 'ambientColor');
    resources.lightColorLocation = gl.getUniformLocation(program, 'lightColor');
    resources.shininessLocation = gl.getUniformLocation(program, 'shininess');
    resources.ambientStrengthLocation = gl.getUniformLocation(program, 'ambientStrength');
    resources.diffuseStrengthLocation = gl.getUniformLocation(program, 'diffuseStrength');
    resources.specularStrengthLocation = gl.getUniformLocation(program, 'specularStrength');
    resources.uCameraPosLocation = gl.getUniformLocation(program, 'uCameraPos');
    resources.uMetallicLocation = gl.getUniformLocation(program, 'uMetallic');
    resources.uRoughnessLocation = gl.getUniformLocation(program, 'uRoughness');

    resources.uPointLightCountLocation = gl.getUniformLocation(program, 'uPointLightCount');
    resources.uPointLightPositionsLocation = gl.getUniformLocation(program, 'uPointLightPositions[0]');
    resources.uPointLightColorsLocation = gl.getUniformLocation(program, 'uPointLightColors[0]');
    resources.uPointLightParamsLocation = gl.getUniformLocation(program, 'uPointLightParams[0]');
    resources.uEmissiveLocation = gl.getUniformLocation(program, 'uEmissive');
    resources.uEmissiveIntensityLocation = gl.getUniformLocation(program, 'uEmissiveIntensity');
    resources.uGlowBoostLocation = gl.getUniformLocation(program, 'uGlowBoost');

    resources.camPosZLocation = gl.getUniformLocation(program, 'camPosZ');
    resources.tileScaleLocation = gl.getUniformLocation(program, 'tileScale');

    resources.shadowMapLocation = gl.getUniformLocation(program, 'shadowMap');
    resources.lightMatrixLocation = gl.getUniformLocation(program, 'lightMatrix');
    resources.uIsCell = gl.getUniformLocation(program, 'isCell');
    resources.uDotStepLocation = gl.getUniformLocation(program, 'uDotStep');
    resources.uDotRadiusLocation = gl.getUniformLocation(program, 'uDotRadius');
    resources.uUseDotsLocation = gl.getUniformLocation(program, 'uUseDots');
    resources.uShadowMapSizeLocation = gl.getUniformLocation(program, 'uShadowMapSize');
    resources.uUseShadowsLocation = gl.getUniformLocation(program, 'uUseShadows');
    resources.uPerPixelLightingLocation = gl.getUniformLocation(program, 'uPerPixelLighting');

    gl.uniform3f(resources.lightDir1Location, this.light.dir[0], this.light.dir[1], this.light.dir[2]);
    gl.uniform3f(resources.viewPosLocation, 0.0, 0.0, 0.0);
    gl.uniform3f(resources.ambientColorLocation, 1.0, 1.0, 1.0);
    gl.uniform3f(resources.lightColorLocation, 1.0, 1.0, 0.95);
    gl.uniform1f(resources.shininessLocation, 100.0);
    gl.uniform1f(resources.uMetallicLocation, 0.0);
    gl.uniform1f(resources.uRoughnessLocation, 0.42);
    gl.uniform3f(resources.uCameraPosLocation, 0.0, 0.0, 10.0);
    gl.uniform1i(resources.uPointLightCountLocation, 0);
    gl.uniform3f(resources.uEmissiveLocation, 0.0, 0.0, 0.0);
    gl.uniform1f(resources.uEmissiveIntensityLocation, 1.0);
    gl.uniform1f(resources.uGlowBoostLocation, 0.0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, resources.shadowDepthTexture);
    gl.uniform1i(resources.shadowMapLocation, 0);
  }

  _initBackgroundDotPass() {
    const { gl, resources } = this;
    const vs = this._compileShader(BG_DOT_VERTEX_SHADER, gl.VERTEX_SHADER);
    const fs = this._compileShader(BG_DOT_FRAGMENT_SHADER, gl.FRAGMENT_SHADER);

    const program = gl.createProgram();
    if (!program || !vs || !fs) return;

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Background dot program link error:', gl.getProgramInfoLog(program));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    resources.bgDotProgram = program;
    resources.bgDotVao = gl.createVertexArray();
    resources.bgDotUniforms = {
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uDotStep: gl.getUniformLocation(program, 'uDotStep'),
      uDotSize: gl.getUniformLocation(program, 'uDotSize'),
      uColorTop: gl.getUniformLocation(program, 'uColorTop'),
      uColorBottom: gl.getUniformLocation(program, 'uColorBottom'),
    };
  }

  updateDotMetrics() {
    const cssW = this.canvas.clientWidth || window.innerWidth || 700;
    const scale = this.canvas.width / Math.max(1, cssW);
    this.dotSize = Math.max(1, Math.round(scale));
    this.dotStep = this.pixelStep * this.dotSize;
    this.dotStepX = this.dotStep * 2;
  }

  /**
   * Ajusta la resolución del canvas al tamaño CSS multiplicado por `resFactor`.
   */
  resize() {
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.canvas.width = Math.round(cssW * this.resFactor);
    this.canvas.height = Math.round(cssH * this.resFactor);

    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    this.pMatrix = this._createProjectionMatrix(aspect);
    this.updateDotMetrics();

    if (this.resources.cameraShaderProgram && this.resources.projectionUniformLocation) {
      this._tempProjMatrix.set(transposeMatrix(this.pMatrix));
      this.gl.useProgram(this.resources.cameraShaderProgram);
      this.gl.uniformMatrix4fv(this.resources.projectionUniformLocation, false, this._tempProjMatrix);
    }
  }

  /**
   * Establece el multiplicador de resolución interna (`1` a `4`) y redimensiona.
   * @param {number} factor
   */
  setResFactor(factor) {
    this.resFactor = Math.max(1, Math.min(4, Number(factor) || 2));
    this.resize();
  }

  setDotsEnabled(enabled) {
    this.pixelStep = enabled ? DOTS_ON_STEP : DOTS_OFF_STEP;
    this.updateDotMetrics();
  }

  /**
   * Cambia el cálculo de iluminación entre por vértice (`LightingMode.Vertex`) y por píxel (`LightingMode.Pixel`).
   * @param {'vertex'|'pixel'} mode
   */
  setLightingMode(mode) {
    this.lightingMode = mode === LightingMode.Pixel ? LightingMode.Pixel : LightingMode.Vertex;
  }

  /**
   * Configura la resolución del shadow map (`ShadowResolution.Off`, `Low`, `Medium`, `High`).
   * @param {number} newSize
   */
  setShadowResolution(newSize) {
    if (Number(newSize) === ShadowResolution.Off) {
      this.shadowResolution = ShadowResolution.Off;
      return;
    }

    const validSize =
      newSize === ShadowResolution.Low
        ? ShadowResolution.Low
        : newSize === ShadowResolution.High
          ? ShadowResolution.High
          : ShadowResolution.Medium;

    this.shadowResolution = validSize;
    const { gl, resources } = this;
    if (!resources.shadowDepthTexture || !resources.shadowFramebuffer) return;

    gl.bindFramebuffer(gl.FRAMEBUFFER, resources.shadowFramebuffer);
    gl.bindTexture(gl.TEXTURE_2D, resources.shadowDepthTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      this.shadowResolution,
      this.shadowResolution,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      resources.shadowDepthTexture,
      0
    );
    gl.drawBuffers([]);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      console.error('Shadow framebuffer resize error');
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /**
   * Orienta la cámara interna del motor en modo orbital cuando no se pasa una `PerspectiveCamera` externa a `render()`.
   */
  setOrbitCamera({ yaw, pitch, distance, target }) {
    if (target) {
      this.camera.target = { x: target.x, y: target.y, z: target.z };
    }
    const clampedPitch = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, pitch));
    const cosP = Math.cos(clampedPitch);
    const sinP = Math.sin(clampedPitch);
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    this.camera.mode = 'orbit';
    this.camera.position = {
      x: this.camera.target.x + distance * cosP * sinY,
      y: this.camera.target.y + distance * sinP,
      z: this.camera.target.z + distance * cosP * cosY,
    };
    this.camera.dirty = true;
  }

  /**
   * Ajusta la luz direccional global (dirección, color principal, color ambiental e intensidad).
   * @param {object} [params]
   * @param {[number, number, number]} [params.direction] Vector de dirección hacia la luz.
   * @param {[number, number, number]|null} [params.color] Color RGB `[r, g, b]` (o `null` para usar el de cada malla).
   * @param {[number, number, number]|null} [params.ambientColor] Color ambiental RGB `[r, g, b]` (o `null` para usar el de cada malla).
   * @param {number} [params.intensity] Multiplicador de intensidad de sol/ambiente (`1.0` por defecto).
   */
  setDirectionalLight({ direction, color, ambientColor, intensity } = {}) {
    if (Array.isArray(direction) && direction.length >= 3) {
      this.light.dir = [Number(direction[0]) || 0, Number(direction[1]) || 0, Number(direction[2]) || 0];
    }
    if (color !== undefined) {
      this.light.color = color ? [Number(color[0]) || 0, Number(color[1]) || 0, Number(color[2]) || 0] : null;
    }
    if (ambientColor !== undefined) {
      this.light.ambientColor = ambientColor
        ? [Number(ambientColor[0]) || 0, Number(ambientColor[1]) || 0, Number(ambientColor[2]) || 0]
        : null;
    }
    if (intensity !== undefined) {
      this.light.intensity = Math.max(0, Number(intensity) || 0);
    }
  }

  /**
   * Ajusta el frustum ortográfico del shadow map alrededor del volumen de la escena.
   * @param {{ x: number, y: number, z: number }} [center]
   * @param {number} [radius=25]
   */
  setShadowBounds(center = { x: 0, y: 0, z: 0 }, radius = 25) {
    const span = Math.max(12, radius * 2.4);
    this.light.span = span;
    const farDist = Math.max(200, span * 5);
    this.lightOrtho = orthoMatrixRowMajor(-span, span, -span, span, 0.1, farDist);
    const eye = [
      center.x - span * 0.5,
      center.y + span * 1.4,
      center.z + span * 0.6,
    ];
    const target = [center.x, center.y, center.z];
    this.lightViewMatrix = lookAt(eye, target, [0, 1, 0]);
  }

  _updateViewMatrix() {
    if (this.camera.mode === 'orbit') {
      const eye = [this.camera.position.x, this.camera.position.y, this.camera.position.z];
      const target = [this.camera.target.x, this.camera.target.y, this.camera.target.z];
      this.viewMatrix = lookAt(eye, target, [0, 1, 0]);
    } else {
      const camPosMatrix = [
        [1, 0, 0, -this.camera.position.x],
        [0, 1, 0, -this.camera.position.y],
        [0, 0, 1, -this.camera.position.z],
        [0, 0, 0, 1],
      ];
      const rx = createRotationMatrix({ x: 1, y: 0, z: 0 }, this.camera.rotation.x);
      const ry = createRotationMatrix({ x: 0, y: -1, z: 0 }, this.camera.rotation.y);
      const rz = createRotationMatrix({ x: 0, y: 0, z: 1 }, this.camera.rotation.z);
      const rotationMatrix = matrixMultiply(matrixMultiply(rx, ry), rz);

      this.camera.forward = matrixTimesVector({ x: 0, y: 0, z: -1 }, rotationMatrix);
      this.camera.up = matrixTimesVector({ x: 0, y: 1, z: 0 }, rotationMatrix);
      this.camera.right = matrixTimesVector({ x: 1, y: 0, z: 0 }, rotationMatrix);
      this.viewMatrix = matrixMultiply(rotationMatrix, camPosMatrix);
    }
    this.camera.dirty = false;
  }

  _drawBackgroundDots() {
    const { gl, resources } = this;
    if (!resources.bgDotProgram || !resources.bgDotUniforms || this.pixelStep <= 1) return;

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);

    gl.useProgram(resources.bgDotProgram);
    gl.bindVertexArray(resources.bgDotVao);

    gl.uniform2f(resources.bgDotUniforms.uResolution, gl.canvas.width, gl.canvas.height);
    gl.uniform1f(resources.bgDotUniforms.uDotStep, this.dotStep);
    gl.uniform1f(resources.bgDotUniforms.uDotSize, this.dotSize);
    gl.uniform3f(resources.bgDotUniforms.uColorTop, ...this.bgColorTop);
    gl.uniform3f(resources.bgDotUniforms.uColorBottom, ...this.bgColorBottom);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
  }

  _drawMeshShadow(mesh) {
    const { gl, resources } = this;
    if (!mesh.vertexBuffer || !mesh.indexBuffer || mesh.vertexCount === 0) return;

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
    gl.enableVertexAttribArray(resources.aPosition);
    gl.vertexAttribPointer(resources.aPosition, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
    gl.drawElements(gl.TRIANGLES, mesh.vertexCount, mesh.indexType || gl.UNSIGNED_SHORT, 0);
  }

  _drawMeshMain(mesh, timeSec = 0) {
    const { gl, resources } = this;
    if (!mesh.vertexBuffer || !mesh.indexBuffer || mesh.vertexCount === 0) return;

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
    gl.enableVertexAttribArray(resources.positionAttributeLocation);
    gl.vertexAttribPointer(resources.positionAttributeLocation, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.colorBuffer);
    gl.enableVertexAttribArray(resources.colorAttributeLocation);
    gl.vertexAttribPointer(resources.colorAttributeLocation, 4, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normalBuffer);
    gl.enableVertexAttribArray(resources.normalAttributeLocation);
    gl.vertexAttribPointer(resources.normalAttributeLocation, 3, gl.FLOAT, false, 0, 0);

    if (resources.emissiveAttributeLocation !== -1) {
      if (mesh.emissiveBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.emissiveBuffer);
        gl.enableVertexAttribArray(resources.emissiveAttributeLocation);
        gl.vertexAttribPointer(resources.emissiveAttributeLocation, 1, gl.FLOAT, false, 0, 0);
      } else {
        gl.disableVertexAttribArray(resources.emissiveAttributeLocation);
        gl.vertexAttrib1f(resources.emissiveAttributeLocation, 1.0);
      }
    }

    const sunIntensity = this.light.intensity ?? 1.0;
    const baseAmbient = this.light.ambientColor ?? mesh.ambientColor;
    const baseLight = this.light.color ?? mesh.lightColor;

    gl.uniform3fv(resources.viewPosLocation, mesh.viewPos);
    gl.uniform3f(
      resources.ambientColorLocation,
      (baseAmbient[0] || 0) * sunIntensity,
      (baseAmbient[1] || 0) * sunIntensity,
      (baseAmbient[2] || 0) * sunIntensity
    );
    gl.uniform3f(
      resources.lightColorLocation,
      (baseLight[0] || 0) * sunIntensity,
      (baseLight[1] || 0) * sunIntensity,
      (baseLight[2] || 0) * sunIntensity
    );

    gl.uniform1f(resources.ambientStrengthLocation, mesh.ambientStrength);
    gl.uniform1f(resources.diffuseStrengthLocation, mesh.diffuseStrength);
    gl.uniform1f(resources.specularStrengthLocation, mesh.specularStrength);
    gl.uniform1f(resources.shininessLocation, mesh.shininess);

    const metallic =
      mesh.metallic !== undefined && mesh.metallic !== null
        ? Math.max(0, Math.min(1, Number(mesh.metallic)))
        : mesh.specularStrength >= 0.4 && mesh.shininess >= 5
          ? 0.75
          : 0.0;
    const roughness =
      mesh.roughness !== undefined && mesh.roughness !== null
        ? Math.max(0.06, Math.min(1, Number(mesh.roughness)))
        : Math.max(
            0.14,
            Math.min(
              0.95,
              0.88 -
                (Math.log2(Math.max(1, mesh.shininess || 1)) / 6) * 0.55 -
                (mesh.specularStrength || 0) * 0.15
            )
          );
    gl.uniform1f(resources.uMetallicLocation, metallic);
    gl.uniform1f(resources.uRoughnessLocation, roughness);

    const emissive = Array.isArray(mesh.emissive) ? mesh.emissive : [0.0, 0.0, 0.0];
    const glowState = computeGlowWave(mesh.glowConfig, timeSec);
    const baseEmissiveIntensity = mesh.baseEmissiveIntensity ?? mesh.emissiveIntensity ?? 1.0;
    gl.uniform3f(resources.uEmissiveLocation, emissive[0] || 0, emissive[1] || 0, emissive[2] || 0);
    gl.uniform1f(resources.uEmissiveIntensityLocation, baseEmissiveIntensity * glowState.emissiveMul);
    if (resources.uGlowBoostLocation) {
      gl.uniform1f(resources.uGlowBoostLocation, glowState.glowBoost);
    }

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
    gl.drawElements(gl.TRIANGLES, mesh.vertexCount, mesh.indexType || gl.UNSIGNED_SHORT, 0);
  }

  /**
   * Alias estilo Three.js del canvas asociado.
   * @returns {HTMLCanvasElement}
   */
  get domElement() {
    return this.canvas;
  }

  /**
   * Ajusta el tamaño lógico y factor de escala del canvas (análogo a renderer.setSize).
   * @param {number} width Ancho CSS en píxeles.
   * @param {number} height Alto CSS en píxeles.
   */
  setSize(width, height) {
    this.canvas.width = Math.max(1, Math.round(width * this.resFactor));
    this.canvas.height = Math.max(1, Math.round(height * this.resFactor));
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    this.pMatrix = this._createProjectionMatrix(aspect);
    this.updateDotMetrics();

    if (this.resources.cameraShaderProgram && this.resources.projectionUniformLocation) {
      this._tempProjMatrix.set(transposeMatrix(this.pMatrix));
      this.gl.useProgram(this.resources.cameraShaderProgram);
      this.gl.uniformMatrix4fv(this.resources.projectionUniformLocation, false, this._tempProjMatrix);
    }
  }

  /**
   * Libera los event listeners de contexto WebGL (análogo a renderer.dispose).
   */
  dispose() {
    this.destroy();
  }

  /**
   * Renderiza una escena (`Scene` + `PerspectiveCamera`) o un arreglo plano de mallas.
   * Recolecta automáticamente nodos `PointLight` presentes en la escena o pasados en `options.pointLights`.
   * @param {Array|object} sceneOrMeshes Instancia de `Scene` (o nodo `Object3D`) o array de mallas.
   * @param {object} [camera] Instancia opcional de `PerspectiveCamera`.
   * @param {object} [options] Opciones adicionales (p. ej. `{ pointLights }`).
   */
  render(sceneOrMeshes = [], camera = null, options = {}) {
    if (this.contextLost) return;
    const { gl, resources } = this;

    const hasCollectSceneData =
      sceneOrMeshes &&
      !Array.isArray(sceneOrMeshes) &&
      typeof sceneOrMeshes.collectSceneData === 'function';

    const isSceneNode =
      hasCollectSceneData ||
      (sceneOrMeshes &&
        !Array.isArray(sceneOrMeshes) &&
        typeof sceneOrMeshes.collectRenderables === 'function');

    let meshes = [];
    let pointLights = Array.isArray(options.pointLights) ? options.pointLights : [];

    if (hasCollectSceneData) {
      const sceneData = sceneOrMeshes.collectSceneData();
      meshes = sceneData.renderables;
      if (pointLights.length === 0) {
        pointLights = sceneData.pointLights;
      }
    } else if (isSceneNode) {
      meshes = sceneOrMeshes.collectRenderables();
    } else {
      meshes = Array.isArray(sceneOrMeshes) ? sceneOrMeshes : [sceneOrMeshes];
    }

    if (camera) {
      const aspect = gl.canvas.width / Math.max(1, gl.canvas.height);
      if (Math.abs(camera.aspect - aspect) > 0.0001) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      if (camera.dirty || !camera.viewMatrix || camera.viewMatrix.length === 0) {
        camera.updateViewMatrix();
      }
      this.pMatrix = camera.projectionMatrix;
      this.viewMatrix = camera.viewMatrix;
    } else if (!this.viewMatrix || this.camera.dirty) {
      this._updateViewMatrix();
    }

    if (!this.lightViewMatrix) {
      this.setShadowBounds();
    }

    const shadowsEnabled = this.shadowResolution > 0;
    const lightMat = matrixMultiply(this.lightOrtho, this.lightViewMatrix);
    this._tLightMat.set(transposeMatrix(lightMat));

    // Shadow pass
    if (shadowsEnabled) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, resources.shadowFramebuffer);
      gl.viewport(0, 0, this.shadowResolution, this.shadowResolution);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(resources.lightShaderProgram);
      gl.uniformMatrix4fv(resources.uLightMatrix, false, this._tLightMat);

      for (const mesh of meshes) {
        if (!mesh || mesh.visible === false || mesh.castShadow === false) continue;
        if (!isSceneNode || !mesh.modelMatrix) {
          mesh.modelMatrix = toWorldView(mesh);
        }
        this._tempModelMatrix.set(transposeMatrix(mesh.modelMatrix));
        gl.uniformMatrix4fv(resources.uModelMatrix, false, this._tempModelMatrix);
        this._drawMeshShadow(mesh);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // Main pass
    const activeClearColor =
      isSceneNode && Array.isArray(sceneOrMeshes.background)
        ? sceneOrMeshes.background
        : this.clearColor;

    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    if (this.pixelStep > 1) {
      gl.clearColor(0.0, 0.0, 0.0, 1.0);
    } else {
      gl.clearColor(...activeClearColor);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    this._drawBackgroundDots();

    gl.useProgram(resources.cameraShaderProgram);

    const dotRadius = this.dotSize === 1 ? 1.15 : this.dotSize * 1.15;
    gl.uniform1f(resources.uDotStepLocation, this.dotStep);
    gl.uniform1f(resources.uDotRadiusLocation, dotRadius);
    gl.uniform1f(resources.uUseDotsLocation, this.pixelStep > 1 ? 1.0 : 0.0);
    gl.uniform1f(resources.uShadowMapSizeLocation, Math.max(1, this.shadowResolution));
    gl.uniform1f(resources.uUseShadowsLocation, shadowsEnabled ? 1.0 : 0.0);
    gl.uniform1f(
      resources.uPerPixelLightingLocation,
      this.lightingMode === LightingMode.Pixel ? 1.0 : 0.0
    );

    this._tempProjMatrix.set(transposeMatrix(this.pMatrix));
    gl.uniformMatrix4fv(resources.projectionUniformLocation, false, this._tempProjMatrix);

    this._tempViewMatrix.set(transposeMatrix(this.viewMatrix));
    gl.uniformMatrix4fv(resources.viewMatrixUniformLocation, false, this._tempViewMatrix);
    gl.uniform3f(resources.lightDir1Location, this.light.dir[0], this.light.dir[1], this.light.dir[2]);
    const activeCam = camera || this.camera;
    const camPos = activeCam?.position || { x: 0, y: 0, z: 10 };
    gl.uniform3f(resources.uCameraPosLocation, camPos.x || 0, camPos.y || 0, camPos.z || 0);

    const timeSec =
      typeof options.time === 'number'
        ? options.time
        : (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;

    const activePointLights = Math.min(MAX_POINT_LIGHTS, pointLights.length);
    gl.uniform1i(resources.uPointLightCountLocation, activePointLights);
    if (activePointLights > 0) {
      const vm = this.viewMatrix;
      for (let i = 0; i < activePointLights; i++) {
        const entry = pointLights[i];
        const lightObj = entry.light || entry;
        const wp = entry.worldPosition || [
          lightObj.position?.x || 0,
          lightObj.position?.y || 0,
          lightObj.position?.z || 0,
        ];
        const wx = wp[0];
        const wy = wp[1];
        const wz = wp[2];

        const base = i * 3;
        this._pointLightPosBuf[base] = vm[0][0] * wx + vm[0][1] * wy + vm[0][2] * wz + vm[0][3];
        this._pointLightPosBuf[base + 1] = vm[1][0] * wx + vm[1][1] * wy + vm[1][2] * wz + vm[1][3];
        this._pointLightPosBuf[base + 2] = vm[2][0] * wx + vm[2][1] * wy + vm[2][2] * wz + vm[2][3];

        const col = lightObj.color || [1.0, 1.0, 1.0];
        this._pointLightColorBuf[base] = col[0] ?? 1.0;
        this._pointLightColorBuf[base + 1] = col[1] ?? 1.0;
        this._pointLightColorBuf[base + 2] = col[2] ?? 1.0;

        const baseLightIntensity = lightObj._baseIntensity ?? lightObj.intensity ?? 1.0;
        const glowState = computeGlowWave(lightObj.glow, timeSec);
        this._pointLightParamBuf[base] = baseLightIntensity * glowState.lightMul;
        this._pointLightParamBuf[base + 1] = lightObj.distance ?? 0.0;
        this._pointLightParamBuf[base + 2] = lightObj.decay ?? 2.0;
      }
      gl.uniform3fv(resources.uPointLightPositionsLocation, this._pointLightPosBuf);
      gl.uniform3fv(resources.uPointLightColorsLocation, this._pointLightColorBuf);
      gl.uniform3fv(resources.uPointLightParamsLocation, this._pointLightParamBuf);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, resources.shadowDepthTexture);
    gl.uniform1i(resources.shadowMapLocation, 0);
    gl.uniformMatrix4fv(resources.lightMatrixLocation, false, this._tLightMat);

    for (const mesh of meshes) {
      if (!mesh || mesh.visible === false) continue;
      gl.uniform1i(resources.uIsCell, 0);
      gl.uniform1f(resources.camPosZLocation, 0);
      gl.uniform1f(resources.tileScaleLocation, 1);

      if (!isSceneNode || !mesh.modelMatrix) {
        mesh.modelMatrix = toWorldView(mesh);
      }
      this._tempModelMatrix.set(transposeMatrix(mesh.modelMatrix));
      gl.uniformMatrix4fv(resources.modelMatrixUniformLocation, false, this._tempModelMatrix);
      this._drawMeshMain(mesh, timeSec);
    }
  }
}

/**
 * Alias estilo Three.js (`new VoxelRenderer({ canvas, ... })`).
 */
export class VoxelRenderer extends VoxelEngine {
  /**
   * @param {object} options
   * @param {HTMLCanvasElement} options.canvas Canvas WebGL2 destino.
   */
  constructor(options = {}) {
    const { canvas, ...rest } = options;
    super(canvas, rest);
  }
}
