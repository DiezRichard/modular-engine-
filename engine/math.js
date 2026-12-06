export function matrixTimesVector(v, matrix) {
  return {
    x: v.x * matrix[0][0] + v.y * matrix[1][0] + v.z * matrix[2][0],
    y: v.x * matrix[0][1] + v.y * matrix[1][1] + v.z * matrix[2][1],
    z: v.x * matrix[0][2] + v.y * matrix[1][2] + v.z * matrix[2][2],
  };
}

export function crossVec3(v1, v2) {
  return {
    x: v1.y * v2.z - v1.z * v2.y,
    y: v1.x * v2.z - v1.z * v2.x,
    z: v1.x * v2.y - v1.y * v2.x,
  };
}

export function vectorSub(v1, v2) {
  return { x: v1.x - v2.x, y: v1.y - v2.y, z: v1.z - v2.z };
}

export function vectorAdd(v1, v2) {
  return { x: v1.x + v2.x, y: v1.y + v2.y, z: v1.z + v2.z };
}

export function normV(v) {
  const len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function dotP(v1, v2) {
  return v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
}

export function vectorMultif(v, fVal) {
  return { x: v.x * fVal, y: v.y * fVal, z: v.z * fVal };
}

export function meshByMatrix(mesh, matrix) {
  for (let i = 0; i < mesh.length; i++) {
    const tri = mesh[i];
    for (let j = 0; j < 3; j++) {
      const v = tri[j];
      const { x, y, z } = v;
      v.x = x * matrix[0][0] + y * matrix[0][1] + z * matrix[0][2] + matrix[0][3];
      v.y = x * matrix[1][0] + y * matrix[1][1] + z * matrix[1][2] + matrix[1][3];
      v.z = x * matrix[2][0] + y * matrix[2][1] + z * matrix[2][2] + matrix[2][3];
      v.w = x * matrix[3][0] + y * matrix[3][1] + z * matrix[3][2] + matrix[3][3];
    }
  }
}

export function vectorLength(vector) {
  return Math.sqrt(vector.x * vector.x + vector.y * vector.y + vector.z * vector.z);
}

export function normalizeVector(vector) {
  const length = vectorLength(vector) || 1;
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}

export function vectorFromVertices(v1, v2) {
  return { x: v2.x - v1.x, y: v2.y - v1.y, z: v2.z - v1.z };
}

export function calculateTriangleNormal(triangle) {
  const v1 = vectorFromVertices(triangle[0], triangle[1]);
  const v2 = vectorFromVertices(triangle[0], triangle[2]);
  return {
    x: v1.y * v2.z - v1.z * v2.y,
    y: v1.z * v2.x - v1.x * v2.z,
    z: v1.x * v2.y - v1.y * v2.x,
  };
}

export function matrixMultiply(matrix1, matrix2) {
  const result = [];
  for (let i = 0; i < 4; i++) {
    result[i] = [];
    for (let j = 0; j < 4; j++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += matrix1[i][k] * matrix2[k][j];
      }
      result[i][j] = sum;
    }
  }
  return result;
}

export function createRotationMatrix(axis, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const t = 1 - cos;
  return [
    [t * axis.x * axis.x + cos, t * axis.x * axis.y - sin * axis.z, t * axis.x * axis.z + sin * axis.y, 0],
    [t * axis.x * axis.y + sin * axis.z, t * axis.y * axis.y + cos, t * axis.y * axis.z - sin * axis.x, 0],
    [t * axis.x * axis.z - sin * axis.y, t * axis.y * axis.z + sin * axis.x, t * axis.z * axis.z + cos, 0],
    [0, 0, 0, 1],
  ];
}

export function centerMeshOnGround(mesh) {
  if (!mesh || mesh.length === 0) return { offsetX: 0, minY: 0, offsetZ: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;

  for (const tri of mesh) {
    for (const v of tri) {
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
      if (v.y < minY) minY = v.y;
    }
  }

  const offsetX = (minX + maxX) / 2;
  const offsetZ = (minZ + maxZ) / 2;

  for (const tri of mesh) {
    for (const v of tri) {
      v.x -= offsetX;
      v.z -= offsetZ;
      v.y -= minY;
    }
  }

  return { offsetX, minY, offsetZ };
}

export function centerMesh(mesh) {
  if (!mesh || mesh.length === 0) return;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const tri of mesh) {
    for (const v of tri) {
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
    }
  }

  const offsetX = (maxX + minX) / 2;
  const offsetY = (maxY + minY) / 2;
  const offsetZ = (maxZ + minZ) / 2;

  for (const tri of mesh) {
    for (const v of tri) {
      v.x -= offsetX;
      v.y -= offsetY;
      v.z -= offsetZ;
    }
  }
}

export function precalcularNormal(mesh) {
  for (const tri of mesh) {
    const [v0, v1, v2] = tri;
    const ux = v1.x - v0.x;
    const uy = v1.y - v0.y;
    const uz = v1.z - v0.z;

    const vx = v2.x - v0.x;
    const vy = v2.y - v0.y;
    const vz = v2.z - v0.z;

    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;

    const len = Math.hypot(nx, ny, nz);
    if (len < 0.0001) {
      nx = 0;
      ny = 0;
      nz = 0;
    } else {
      nx /= len;
      ny /= len;
      nz /= len;
    }

    v0.normal = { x: nx, y: ny, z: nz };
    v1.normal = { x: nx, y: ny, z: nz };
    v2.normal = { x: nx, y: ny, z: nz };
    tri.normal = { x: nx, y: ny, z: nz };
  }
}

export function computeRotationMatrix(axis, angle) {
  const len = Math.hypot(axis.x, axis.y, axis.z);
  if (len === 0) {
    return [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ];
  }

  const x = axis.x / len;
  const y = axis.y / len;
  const z = axis.z / len;
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const t = 1 - c;

  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0],
    [0, 0, 0, 1],
  ];
}

export function computeRotationMatrixXYZ(rotX, rotY, rotZ) {
  const cx = Math.cos(rotX);
  const sx = Math.sin(rotX);
  const cy = Math.cos(rotY);
  const sy = Math.sin(rotY);
  const cz = Math.cos(rotZ);
  const sz = Math.sin(rotZ);

  return [
    [cy * cz, cz * sx * sy - cx * sz, cx * cz * sy + sx * sz, 0],
    [cy * sz, cx * cz + sx * sy * sz, -cz * sx + cx * sy * sz, 0],
    [-sy, cy * sx, cx * cy, 0],
    [0, 0, 0, 1],
  ];
}

export function multiplyMatrices(...matrices) {
  return matrices.reduce((acc, m) => matrixMultiply(acc, m));
}

export function toWorldView(mesh) {
  const rotationMatrix = computeRotationMatrixXYZ(mesh.rotation.x, mesh.rotation.y, mesh.rotation.z);
  const scaleMatrix = [
    [mesh.scale, 0, 0, 0],
    [0, mesh.scale, 0, 0],
    [0, 0, mesh.scale, 0],
    [0, 0, 0, 1],
  ];
  const translationMatrix = [
    [1, 0, 0, mesh.position.x],
    [0, 1, 0, mesh.position.y],
    [0, 0, 1, mesh.position.z],
    [0, 0, 0, 1],
  ];
  return multiplyMatrices(translationMatrix, rotationMatrix, scaleMatrix);
}

export function transposeMatrix(m) {
  return [
    m[0][0], m[1][0], m[2][0], m[3][0],
    m[0][1], m[1][1], m[2][1], m[3][1],
    m[0][2], m[1][2], m[2][2], m[3][2],
    m[0][3], m[1][3], m[2][3], m[3][3],
  ];
}

export function orthoMatrixRowMajor(left, right, bottom, top, near, far) {
  const rl = right - left;
  const tb = top - bottom;
  const fn = far - near;

  return [
    [2 / rl, 0, 0, -(right + left) / rl],
    [0, 2 / tb, 0, -(top + bottom) / tb],
    [0, 0, -2 / fn, -(far + near) / fn],
    [0, 0, 0, 1],
  ];
}

export function subtractVectors(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function normalizeTuple(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function crossTuples(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function dotTuples(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function lookAt(eye, target, up) {
  const zAxis = normalizeTuple(subtractVectors(eye, target));
  const xAxis = normalizeTuple(crossTuples(up, zAxis));
  const yAxis = crossTuples(zAxis, xAxis);

  return [
    [xAxis[0], xAxis[1], xAxis[2], -dotTuples(xAxis, eye)],
    [yAxis[0], yAxis[1], yAxis[2], -dotTuples(yAxis, eye)],
    [zAxis[0], zAxis[1], zAxis[2], -dotTuples(zAxis, eye)],
    [0, 0, 0, 1],
  ];
}

export function updateMeshNormals(mesh, gl) {
  const normals = new Float32Array(mesh.vertices.length);

  for (let i = 0; i < mesh.indices.length; i += 3) {
    const i0 = mesh.indices[i + 0] * 3;
    const i1 = mesh.indices[i + 1] * 3;
    const i2 = mesh.indices[i + 2] * 3;

    const v0 = [mesh.vertices[i0 + 0], mesh.vertices[i0 + 1], mesh.vertices[i0 + 2]];
    const v1 = [mesh.vertices[i1 + 0], mesh.vertices[i1 + 1], mesh.vertices[i1 + 2]];
    const v2 = [mesh.vertices[i2 + 0], mesh.vertices[i2 + 1], mesh.vertices[i2 + 2]];

    const edge1 = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
    const edge2 = [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]];

    const nx = edge1[1] * edge2[2] - edge1[2] * edge2[1];
    const ny = edge1[2] * edge2[0] - edge1[0] * edge2[2];
    const nz = edge1[0] * edge2[1] - edge1[1] * edge2[0];

    normals[i0 + 0] += nx;
    normals[i0 + 1] += ny;
    normals[i0 + 2] += nz;
    normals[i1 + 0] += nx;
    normals[i1 + 1] += ny;
    normals[i1 + 2] += nz;
    normals[i2 + 0] += nx;
    normals[i2 + 1] += ny;
    normals[i2 + 2] += nz;
  }

  for (let i = 0; i < normals.length; i += 3) {
    const nx = normals[i + 0];
    const ny = normals[i + 1];
    const nz = normals[i + 2];
    const len = Math.hypot(nx, ny, nz) || 1.0;
    normals[i + 0] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }

  if (gl && mesh.normalBuffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normalBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, normals);
  }
  mesh.normals = normals;
}

export function getMeshesBounds(meshes) {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const mesh of meshes) {
    if (!mesh || !mesh.vertices || mesh.vertices.length === 0) continue;
    const mat = toWorldView(mesh);
    const verts = mesh.vertices;
    for (let i = 0; i < verts.length; i += 3) {
      const vx = verts[i];
      const vy = verts[i + 1];
      const vz = verts[i + 2];
      const wx = vx * mat[0][0] + vy * mat[0][1] + vz * mat[0][2] + mat[0][3];
      const wy = vx * mat[1][0] + vy * mat[1][1] + vz * mat[1][2] + mat[1][3];
      const wz = vx * mat[2][0] + vy * mat[2][1] + vz * mat[2][2] + mat[2][3];

      if (wx < minX) minX = wx;
      if (wy < minY) minY = wy;
      if (wz < minZ) minZ = wz;
      if (wx > maxX) maxX = wx;
      if (wy > maxY) maxY = wy;
      if (wz > maxZ) maxZ = wz;
    }
  }

  if (!Number.isFinite(minX)) {
    return {
      min: { x: -1, y: 0, z: -1 },
      max: { x: 1, y: 2, z: 1 },
      center: { x: 0, y: 1, z: 0 },
      radius: 2,
    };
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const dx = maxX - minX;
  const dy = maxY - minY;
  const dz = maxZ - minZ;
  const radius = Math.max(1, Math.hypot(dx, dy, dz) * 0.5);

  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    center: { x: cx, y: cy, z: cz },
    radius,
  };
}

export function invertMatrix4(m) {
  const a00 = m[0][0], a01 = m[0][1], a02 = m[0][2], a03 = m[0][3];
  const a10 = m[1][0], a11 = m[1][1], a12 = m[1][2], a13 = m[1][3];
  const a20 = m[2][0], a21 = m[2][1], a22 = m[2][2], a23 = m[2][3];
  const a30 = m[3][0], a31 = m[3][1], a32 = m[3][2], a33 = m[3][3];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-12) return null;
  const invDet = 1.0 / det;

  return [
    [
      (a11 * b11 - a12 * b10 + a13 * b09) * invDet,
      (a02 * b10 - a01 * b11 - a03 * b09) * invDet,
      (a31 * b05 - a32 * b04 + a33 * b03) * invDet,
      (a22 * b04 - a21 * b05 - a23 * b03) * invDet,
    ],
    [
      (a12 * b08 - a10 * b11 - a13 * b07) * invDet,
      (a00 * b11 - a02 * b08 + a03 * b07) * invDet,
      (a32 * b02 - a30 * b05 - a33 * b01) * invDet,
      (a20 * b05 - a22 * b02 + a23 * b01) * invDet,
    ],
    [
      (a10 * b10 - a11 * b08 + a13 * b06) * invDet,
      (a01 * b08 - a00 * b10 - a03 * b06) * invDet,
      (a30 * b04 - a31 * b02 + a33 * b00) * invDet,
      (a21 * b02 - a20 * b04 - a23 * b00) * invDet,
    ],
    [
      (a11 * b07 - a10 * b09 - a12 * b06) * invDet,
      (a00 * b09 - a01 * b07 + a02 * b06) * invDet,
      (a31 * b01 - a30 * b03 - a32 * b00) * invDet,
      (a20 * b03 - a21 * b01 + a22 * b00) * invDet,
    ],
  ];
}

export function transformPointMatrix4(p, m) {
  const w = p[0] * m[3][0] + p[1] * m[3][1] + p[2] * m[3][2] + m[3][3];
  const invW = Math.abs(w) > 1e-8 ? 1.0 / w : 1.0;
  return [
    (p[0] * m[0][0] + p[1] * m[0][1] + p[2] * m[0][2] + m[0][3]) * invW,
    (p[0] * m[1][0] + p[1] * m[1][1] + p[2] * m[1][2] + m[1][3]) * invW,
    (p[0] * m[2][0] + p[1] * m[2][1] + p[2] * m[2][2] + m[2][3]) * invW,
  ];
}

export function transformDirMatrix4(d, m) {
  return [
    d[0] * m[0][0] + d[1] * m[0][1] + d[2] * m[0][2],
    d[0] * m[1][0] + d[1] * m[1][1] + d[2] * m[1][2],
    d[0] * m[2][0] + d[1] * m[2][1] + d[2] * m[2][2],
  ];
}

export function unprojectScreenRay(ndcX, ndcY, projectionMatrix, viewMatrix) {
  const vp = matrixMultiply(projectionMatrix, viewMatrix);
  const invVP = invertMatrix4(vp);
  if (!invVP) return null;

  const nearPt = transformPointMatrix4([ndcX, ndcY, -1], invVP);
  const farPt = transformPointMatrix4([ndcX, ndcY, 1], invVP);
  const dir = subtractVectors(farPt, nearPt);
  return {
    origin: nearPt,
    direction: normalizeTuple(dir),
  };
}

export function intersectRayTriangle(orig, dir, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
  const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;

  const hx = dir[1] * e2z - dir[2] * e2y;
  const hy = dir[2] * e2x - dir[0] * e2z;
  const hz = dir[0] * e2y - dir[1] * e2x;

  const a = e1x * hx + e1y * hy + e1z * hz;
  if (a > -1e-7 && a < 1e-7) return null;

  const f = 1.0 / a;
  const sx = orig[0] - ax, sy = orig[1] - ay, sz = orig[2] - az;
  const u = f * (sx * hx + sy * hy + sz * hz);
  if (u < 0.0 || u > 1.0) return null;

  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;

  const v = f * (dir[0] * qx + dir[1] * qy + dir[2] * qz);
  if (v < 0.0 || u + v > 1.0) return null;

  const t = f * (e2x * qx + e2y * qy + e2z * qz);
  return t > 1e-5 ? t : null;
}
