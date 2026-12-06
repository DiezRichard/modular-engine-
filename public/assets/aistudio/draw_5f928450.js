let lightDir1 = normV({ x: -1, y: 1, z: 0 });
let lightDir2 = normV({ x: 0, y: 1, z: -1 });

const BG_VERTEX_SHADER = `#version 300 es
precision highp float;
void main() {
  vec2 pos = vec2(
    (gl_VertexID == 1) ? 3.0 : -1.0,
    (gl_VertexID == 2) ? 3.0 : -1.0
  );
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const BG_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uDotStep;
uniform float uDotSize;
uniform vec3 uColorTop;
uniform vec3 uColorBottom;

out vec4 fragColor;

void main() {
  float stepY = max(2.0, uDotStep * 2.0);
  float stepX = stepY * 2.0;

  float row = floor(gl_FragCoord.y / stepY);
  float cy = (row + 0.5) * stepY;
  float xOffset = mod(row, 2.0) * stepY;
  float col = floor((gl_FragCoord.x - xOffset) / stepX);
  float cx = xOffset + (col + 0.5) * stepX;

  vec2 d = abs(gl_FragCoord.xy - vec2(cx, cy));
  float halfDot = max(0.5, uDotSize * 0.55);
  if (d.x > halfDot || d.y > halfDot) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  float ny = gl_FragCoord.y / uResolution.y;
  float t = clamp((ny - 0.63) / 0.03, 0.0, 1.0);
  vec3 skyGrass = mix(uColorBottom, uColorTop, t) * 0.6;
  fragColor = vec4(skyGrass, 1.0);
}
`;

const MESH_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;

uniform mat4 uModelMatrix;
uniform mat4 uViewProjMatrix;
uniform mat3 uNormalMatrix;
uniform vec3 uLightDir1;
uniform vec3 uLightDir2;
uniform float uShadingSteps;

flat out vec3 vColor;

void main() {
  vec4 worldPos = uModelMatrix * vec4(aPosition, 1.0);
  gl_Position = uViewProjMatrix * worldPos;

  vec3 n = normalize(uNormalMatrix * aNormal);
  float d1 = max(0.0, dot(n, uLightDir1));
  float d2 = max(0.0, dot(n, uLightDir2));

  const float ambient = 0.5;
  const float invAmbient = 0.5;
  float lightDot = min(1.0, ambient + d1 * (invAmbient * 0.5) + d2 * (invAmbient * 0.8));

  float steps = max(2.0, uShadingSteps);
  float level = floor(lightDot * steps);
  float stepped = level / steps;
  if (stepped <= 0.0) stepped = 1.0;

  vColor = aColor * stepped;
}
`;

const MESH_FRAGMENT_SHADER = `#version 300 es
precision highp float;

flat in vec3 vColor;

uniform float uDotStep;
uniform float uDotRadius;
uniform float uUseDots;

out vec4 fragColor;

void main() {
  if (uUseDots > 0.5) {
    float stepY = uDotStep;
    float stepX = stepY * 2.0;

    float row = floor(gl_FragCoord.y / stepY);
    float cy = (row + 0.5) * stepY;
    float xOffset = mod(row, 2.0) * stepY;
    float col = floor((gl_FragCoord.x - xOffset) / stepX);
    float cx = xOffset + (col + 0.5) * stepX;

    vec2 d = gl_FragCoord.xy - vec2(cx, cy);
    if (dot(d, d) > uDotRadius * uDotRadius) {
      discard;
    }
  }

  fragColor = vec4(vColor, 1.0);
}
`;

function compileShader(glCtx, type, source) {
  const shader = glCtx.createShader(type);
  glCtx.shaderSource(shader, source);
  glCtx.compileShader(shader);
  if (!glCtx.getShaderParameter(shader, glCtx.COMPILE_STATUS)) {
    const log = glCtx.getShaderInfoLog(shader);
    glCtx.deleteShader(shader);
    throw new Error("Shader compile error: " + log);
  }
  return shader;
}

function createProgram(glCtx, vsSource, fsSource) {
  const vs = compileShader(glCtx, glCtx.VERTEX_SHADER, vsSource);
  const fs = compileShader(glCtx, glCtx.FRAGMENT_SHADER, fsSource);
  const program = glCtx.createProgram();
  glCtx.attachShader(program, vs);
  glCtx.attachShader(program, fs);
  glCtx.linkProgram(program);
  glCtx.deleteShader(vs);
  glCtx.deleteShader(fs);
  if (!glCtx.getProgramParameter(program, glCtx.LINK_STATUS)) {
    const log = glCtx.getProgramInfoLog(program);
    glCtx.deleteProgram(program);
    throw new Error("Program link error: " + log);
  }
  return program;
}

const glState = (() => {
  if (!gl) return null;

  const bgProgram = createProgram(gl, BG_VERTEX_SHADER, BG_FRAGMENT_SHADER);
  const bgVao = gl.createVertexArray();
  const bgUniforms = {
    uResolution: gl.getUniformLocation(bgProgram, "uResolution"),
    uDotStep: gl.getUniformLocation(bgProgram, "uDotStep"),
    uDotSize: gl.getUniformLocation(bgProgram, "uDotSize"),
    uColorTop: gl.getUniformLocation(bgProgram, "uColorTop"),
    uColorBottom: gl.getUniformLocation(bgProgram, "uColorBottom")
  };

  const meshProgram = createProgram(gl, MESH_VERTEX_SHADER, MESH_FRAGMENT_SHADER);
  const meshUniforms = {
    uModelMatrix: gl.getUniformLocation(meshProgram, "uModelMatrix"),
    uViewProjMatrix: gl.getUniformLocation(meshProgram, "uViewProjMatrix"),
    uNormalMatrix: gl.getUniformLocation(meshProgram, "uNormalMatrix"),
    uLightDir1: gl.getUniformLocation(meshProgram, "uLightDir1"),
    uLightDir2: gl.getUniformLocation(meshProgram, "uLightDir2"),
    uShadingSteps: gl.getUniformLocation(meshProgram, "uShadingSteps"),
    uDotStep: gl.getUniformLocation(meshProgram, "uDotStep"),
    uDotRadius: gl.getUniformLocation(meshProgram, "uDotRadius"),
    uUseDots: gl.getUniformLocation(meshProgram, "uUseDots")
  };

  gl.clearColor(0, 0, 0, 1);
  gl.disable(gl.CULL_FACE);

  return {
    bgProgram,
    bgVao,
    bgUniforms,
    meshProgram,
    meshUniforms,
    viewProjMat4: new Float32Array(16),
    modelMat4: new Float32Array(16),
    normalMat3: new Float32Array(9)
  };
})();

function uploadMeshToGPU(rawTriangles) {
  const triCount = rawTriangles.length;
  const vertexCount = triCount * 3;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);

  let pIdx = 0;
  let nIdx = 0;
  let cIdx = 0;

  for (let i = 0; i < triCount; i++) {
    const tri = rawTriangles[i];
    if (!Array.isArray(tri) || tri.length !== 3) continue;

    const v0 = tri[0];
    const v1 = tri[1];
    const v2 = tri[2];

    const ux = v1.x - v0.x, uy = v1.y - v0.y, uz = v1.z - v0.z;
    const vx = v2.x - v0.x, vy = v2.y - v0.y, vz = v2.z - v0.z;

    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }

    const r = (typeof v0.r === "number" ? v0.r : 200) / 255;
    const g = (typeof v0.g === "number" ? v0.g : 200) / 255;
    const b = (typeof v0.b === "number" ? v0.b : 200) / 255;

    for (let j = 0; j < 3; j++) {
      const v = tri[j];
      positions[pIdx++] = v.x;
      positions[pIdx++] = v.y;
      positions[pIdx++] = v.z;

      normals[nIdx++] = nx;
      normals[nIdx++] = ny;
      normals[nIdx++] = nz;

      colors[cIdx++] = r;
      colors[cIdx++] = g;
      colors[cIdx++] = b;
    }
  }

  const actualVertexCount = pIdx / 3;

  if (!gl) {
    return { vao: null, vertexCount: actualVertexCount };
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, positions.subarray(0, pIdx), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const normBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, normals.subarray(0, nIdx), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  const colBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
  gl.bufferData(gl.ARRAY_BUFFER, colors.subarray(0, cIdx), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);

  gl.bindVertexArray(null);

  return {
    vao,
    vertexCount: actualVertexCount
  };
}

function buildModelAndNormalMatrices(mesh, modelOut, normalOut) {
  const rx = mesh.rotation.x;
  const ry = mesh.rotation.y;
  const rz = mesh.rotation.z;

  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  // R = Rx * Ry * Rz (fila-mayor)
  const r00 = cy * cz;
  const r01 = -cy * sz;
  const r02 = sy;

  const r10 = sx * sy * cz + cx * sz;
  const r11 = -sx * sy * sz + cx * cz;
  const r12 = -sx * cy;

  const r20 = -cx * sy * cz + sx * sz;
  const r21 = cx * sy * sz + sx * cz;
  const r22 = cx * cy;

  const s = mesh.scale;

  // Matriz normal 3x3 (columna-mayor)
  normalOut[0] = r00; normalOut[1] = r10; normalOut[2] = r20;
  normalOut[3] = r01; normalOut[4] = r11; normalOut[5] = r21;
  normalOut[6] = r02; normalOut[7] = r12; normalOut[8] = r22;

  // Matriz modelo 4x4 = T * S * R (columna-mayor)
  modelOut[0] = r00 * s; modelOut[1] = r10 * s; modelOut[2] = r20 * s; modelOut[3] = 0;
  modelOut[4] = r01 * s; modelOut[5] = r11 * s; modelOut[6] = r21 * s; modelOut[7] = 0;
  modelOut[8] = r02 * s; modelOut[9] = r12 * s; modelOut[10] = r22 * s; modelOut[11] = 0;
  modelOut[12] = mesh.position.x;
  modelOut[13] = mesh.position.y;
  modelOut[14] = mesh.position.z;
  modelOut[15] = 1;
}

function buildViewProjMatrix(vpOut) {
  const pitch = -camera.rotation.x;
  const yaw = -camera.rotation.y;

  const cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
  const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);

  const xAxisX = cosYaw, xAxisY = 0, xAxisZ = -sinYaw;
  const yAxisX = sinYaw * sinPitch, yAxisY = cosPitch, yAxisZ = cosYaw * sinPitch;
  const zAxisX = sinYaw * cosPitch, zAxisY = -sinPitch, zAxisZ = cosPitch * cosYaw;

  camera.right = { x: xAxisX, y: xAxisY, z: xAxisZ };
  camera.up = { x: yAxisX, y: yAxisY, z: yAxisZ };
  camera.forward = { x: zAxisX, y: zAxisY, z: zAxisZ };

  const px = camera.position.x;
  const py = camera.position.y;
  const pz = camera.position.z;

  const vx3 = -(xAxisX * px + xAxisY * py + xAxisZ * pz);
  const vy3 = -(yAxisX * px + yAxisY * py + yAxisZ * pz);
  const vz3 = -(zAxisX * px + zAxisY * py + zAxisZ * pz);

  const zoom = 2.0;
  const p00 = -(f / a) * zoom;
  const p11 = f * zoom;
  const p22 = (zFar + zNear) / (zFar - zNear);
  const p23 = (-2.0 * zFar * zNear) / (zFar - zNear);

  // P * V en columna-mayor para WebGL
  vpOut[0] = p00 * xAxisX;
  vpOut[1] = p11 * yAxisX;
  vpOut[2] = p22 * zAxisX;
  vpOut[3] = zAxisX;

  vpOut[4] = p00 * xAxisY;
  vpOut[5] = p11 * yAxisY;
  vpOut[6] = p22 * zAxisY;
  vpOut[7] = zAxisY;

  vpOut[8] = p00 * xAxisZ;
  vpOut[9] = p11 * yAxisZ;
  vpOut[10] = p22 * zAxisZ;
  vpOut[11] = zAxisZ;

  vpOut[12] = p00 * vx3;
  vpOut[13] = p11 * vy3;
  vpOut[14] = p22 * vz3 + p23;
  vpOut[15] = vz3;
}

function renderWebGLScene(meshes, skipNames) {
  if (!gl || !glState) return;

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // 1. Fondo horizonte punteado
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  gl.useProgram(glState.bgProgram);
  gl.bindVertexArray(glState.bgVao);

  gl.uniform2f(glState.bgUniforms.uResolution, canvas.width, canvas.height);
  gl.uniform1f(glState.bgUniforms.uDotStep, dotStep);
  gl.uniform1f(glState.bgUniforms.uDotSize, dotSize);
  gl.uniform3fv(glState.bgUniforms.uColorTop, bgHorizonColors.top);
  gl.uniform3fv(glState.bgUniforms.uColorBottom, bgHorizonColors.bottom);

  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // 2. Modelos 3D con Z-buffer en GPU y sombreado punteado
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  gl.depthMask(true);
  gl.useProgram(glState.meshProgram);

  buildViewProjMatrix(glState.viewProjMat4);

  const dotRadius = dotSize === 1 ? 1.15 : dotSize * 1.15;
  gl.uniformMatrix4fv(glState.meshUniforms.uViewProjMatrix, false, glState.viewProjMat4);
  gl.uniform3f(glState.meshUniforms.uLightDir1, lightDir1.x, lightDir1.y, lightDir1.z);
  gl.uniform3f(glState.meshUniforms.uLightDir2, lightDir2.x, lightDir2.y, lightDir2.z);
  gl.uniform1f(glState.meshUniforms.uShadingSteps, shadingSteps);
  gl.uniform1f(glState.meshUniforms.uDotStep, dotStep);
  gl.uniform1f(glState.meshUniforms.uDotRadius, dotRadius);
  gl.uniform1f(glState.meshUniforms.uUseDots, pixelStep > 1 ? 1.0 : 0.0);

  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i];
    if (skipNames && skipNames.includes(mesh.name)) continue;
    if (!mesh.vao || mesh.vertexCount === 0) continue;

    buildModelAndNormalMatrices(mesh, glState.modelMat4, glState.normalMat3);
    gl.uniformMatrix4fv(glState.meshUniforms.uModelMatrix, false, glState.modelMat4);
    gl.uniformMatrix3fv(glState.meshUniforms.uNormalMatrix, false, glState.normalMat3);

    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
  }

  gl.bindVertexArray(null);
}

const MIN_PIXEL_STEP = 1;
const MAX_PIXEL_STEP = 12;

function formatDotCount(step) {
  const count = Math.ceil(width / step) * Math.ceil(height / (step * 2));
  if (count >= 1000) {
    return `~${(count / 1000).toFixed(1)}k`;
  }
  return `${count}`;
}

function syncDotPanelUI() {
  const level = MAX_PIXEL_STEP + MIN_PIXEL_STEP - pixelStep;
  const slider = document.getElementById("dotDensitySlider");
  const display = document.getElementById("dotCountDisplay");
  if (slider) slider.value = level;
  if (display) display.textContent = formatDotCount(pixelStep);
}

function applyPixelStep(newStep) {
  pixelStep = Math.max(MIN_PIXEL_STEP, Math.min(MAX_PIXEL_STEP, newStep | 0));
  dotStep = pixelStep * dotSize;
  dotStepX = dotStep * 2;
  syncDotPanelUI();
}

function setDotDensityLevel(level) {
  const lvl = Math.max(MIN_PIXEL_STEP, Math.min(MAX_PIXEL_STEP, Number(level) || 10));
  applyPixelStep(MAX_PIXEL_STEP + MIN_PIXEL_STEP - lvl);
}

function adjustDotDensity(delta) {
  const currentLevel = MAX_PIXEL_STEP + MIN_PIXEL_STEP - pixelStep;
  setDotDensityLevel(currentLevel + delta);
}