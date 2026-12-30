// Fast 3D vector, matrix, quaternion, and collision utilities for Gagamba Kid: Kalye Skyline.

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function damp(a, b, lambda, dt) {
  return lerp(a, b, 1 - Math.exp(-lambda * dt));
}

export function dampAngle(a, b, lambda, dt) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * (1 - Math.exp(-lambda * dt));
}

export function vec3(x = 0, y = 0, z = 0) {
  return { x, y, z };
}

export function v3Clone(v) {
  return { x: v.x, y: v.y, z: v.z };
}

export function v3Copy(out, v) {
  out.x = v.x; out.y = v.y; out.z = v.z;
  return out;
}

export function v3Set(out, x, y, z) {
  out.x = x; out.y = y; out.z = z;
  return out;
}

export function v3Add(a, b, out = { x: 0, y: 0, z: 0 }) {
  out.x = a.x + b.x; out.y = a.y + b.y; out.z = a.z + b.z;
  return out;
}

export function v3Sub(a, b, out = { x: 0, y: 0, z: 0 }) {
  out.x = a.x - b.x; out.y = a.y - b.y; out.z = a.z - b.z;
  return out;
}

export function v3Scale(a, s, out = { x: 0, y: 0, z: 0 }) {
  out.x = a.x * s; out.y = a.y * s; out.z = a.z * s;
  return out;
}

export function v3AddScaled(a, b, s, out = { x: 0, y: 0, z: 0 }) {
  out.x = a.x + b.x * s; out.y = a.y + b.y * s; out.z = a.z + b.z * s;
  return out;
}

export function v3Dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function v3Cross(a, b, out = { x: 0, y: 0, z: 0 }) {
  const ax = a.x, ay = a.y, az = a.z;
  const bx = b.x, by = b.y, bz = b.z;
  out.x = ay * bz - az * by;
  out.y = az * bx - ax * bz;
  out.z = ax * by - ay * bx;
  return out;
}

export function v3LenSq(a) {
  return a.x * a.x + a.y * a.y + a.z * a.z;
}

export function v3Len(a) {
  return Math.hypot(a.x, a.y, a.z);
}

export function v3Dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function v3DistSq(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

export function v3Norm(a, out = { x: 0, y: 0, z: 0 }) {
  const len = Math.hypot(a.x, a.y, a.z);
  if (len < 1e-7) {
    out.x = 0; out.y = 0; out.z = 0;
  } else {
    const inv = 1 / len;
    out.x = a.x * inv; out.y = a.y * inv; out.z = a.z * inv;
  }
  return out;
}

export function v3Lerp(a, b, t, out = { x: 0, y: 0, z: 0 }) {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
  return out;
}

// Column-major Float32Array 4x4 matrices (WebGL convention)
export function m4Create() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function m4Identity(m) {
  m.fill(0);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function m4Copy(out, a) {
  out.set(a);
  return out;
}

export function m4Mul(a, b, out = new Float32Array(16)) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    out[i * 4]     = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[i * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[i * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[i * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

export function m4Perspective(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function m4Ortho(left, right, bottom, top, near, far, out = new Float32Array(16)) {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = -2 * lr;
  out[5] = -2 * bt;
  out[10] = 2 * nf;
  out[12] = (left + right) * lr;
  out[13] = (top + bottom) * bt;
  out[14] = (far + near) * nf;
  out[15] = 1;
  return out;
}

export function m4LookAt(eye, target, up, out = new Float32Array(16)) {
  let zx = eye.x - target.x;
  let zy = eye.y - target.y;
  let zz = eye.z - target.z;
  let len = Math.hypot(zx, zy, zz);
  if (len < 1e-6) { zz = 1; } else { zx /= len; zy /= len; zz /= len; }

  let xx = up.y * zz - up.z * zy;
  let xy = up.z * zx - up.x * zz;
  let xz = up.x * zy - up.y * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-6) { xx = 1; xy = 0; xz = 0; } else { xx /= len; xy /= len; xz /= len; }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye.x + xy * eye.y + xz * eye.z);
  out[13] = -(yx * eye.x + yy * eye.y + yz * eye.z);
  out[14] = -(zx * eye.x + zy * eye.y + zz * eye.z);
  out[15] = 1;
  return out;
}

export function m4TRS(pos, rotEulerYXZ, scale, out = new Float32Array(16)) {
  const cy = Math.cos(rotEulerYXZ.y), sy = Math.sin(rotEulerYXZ.y);
  const cx = Math.cos(rotEulerYXZ.x), sx = Math.sin(rotEulerYXZ.x);
  const cz = Math.cos(rotEulerYXZ.z), sz = Math.sin(rotEulerYXZ.z);

  // R = Ry * Rx * Rz
  const r00 = cy * cz + sy * sx * sz;
  const r01 = cx * sz;
  const r02 = -sy * cz + cy * sx * sz;

  const r10 = -cy * sz + sy * sx * cz;
  const r11 = cx * cz;
  const r12 = sy * sz + cy * sx * cz;

  const r20 = sy * cx;
  const r21 = -sx;
  const r22 = cy * cx;

  out[0] = r00 * scale.x; out[1] = r01 * scale.x; out[2] = r02 * scale.x; out[3] = 0;
  out[4] = r10 * scale.y; out[5] = r11 * scale.y; out[6] = r12 * scale.y; out[7] = 0;
  out[8] = r20 * scale.z; out[9] = r21 * scale.z; out[10] = r22 * scale.z; out[11] = 0;
  out[12] = pos.x; out[13] = pos.y; out[14] = pos.z; out[15] = 1;
  return out;
}

export function m4Translate(m, x, y, z) {
  m[12] += m[0] * x + m[4] * y + m[8] * z;
  m[13] += m[1] * x + m[5] * y + m[9] * z;
  m[14] += m[2] * x + m[6] * y + m[10] * z;
  return m;
}

export function m4Scale(m, x, y, z) {
  m[0] *= x; m[1] *= x; m[2] *= x;
  m[4] *= y; m[5] *= y; m[6] *= y;
  m[8] *= z; m[9] *= z; m[10] *= z;
  return m;
}

export function m4RotateY(m, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  m[0] = a00 * c - a20 * s; m[1] = a01 * c - a21 * s; m[2] = a02 * c - a22 * s; m[3] = a03 * c - a23 * s;
  m[8] = a00 * s + a20 * c; m[9] = a01 * s + a21 * c; m[10] = a02 * s + a22 * c; m[11] = a03 * s + a23 * c;
  return m;
}

export function m4RotateX(m, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  m[4] = a10 * c + a20 * s; m[5] = a11 * c + a21 * s; m[6] = a12 * c + a22 * s; m[7] = a13 * c + a23 * s;
  m[8] = a20 * c - a10 * s; m[9] = a21 * c - a11 * s; m[10] = a22 * c - a12 * s; m[11] = a23 * c - a13 * s;
  return m;
}

export function m4RotateZ(m, rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  m[0] = a00 * c + a10 * s; m[1] = a01 * c + a11 * s; m[2] = a02 * c + a12 * s; m[3] = a03 * c + a13 * s;
  m[4] = a10 * c - a00 * s; m[5] = a11 * c - a01 * s; m[6] = a12 * c - a02 * s; m[7] = a13 * c - a03 * s;
  return m;
}

export function m4TransformPoint(m, p, out = { x: 0, y: 0, z: 0 }) {
  const x = p.x, y = p.y, z = p.z;
  out.x = m[0] * x + m[4] * y + m[8] * z + m[12];
  out.y = m[1] * x + m[5] * y + m[9] * z + m[13];
  out.z = m[2] * x + m[6] * y + m[10] * z + m[14];
  return out;
}

export function m4ProjectToNDC(vp, p) {
  const x = p.x, y = p.y, z = p.z;
  const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
  const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
  const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
  const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
  if (cw <= 0.05) return { visible: false, x: 0, y: 0, z: 0 };
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  const ndcZ = cz / cw;
  return {
    visible: ndcZ >= -1 && ndcZ <= 1 && Math.abs(ndcX) <= 1.2 && Math.abs(ndcY) <= 1.2,
    x: (ndcX * 0.5 + 0.5),
    y: (0.5 - ndcY * 0.5),
    z: ndcZ,
    w: cw,
  };
}

// Build a world matrix oriented along segment A -> B (Y axis along AB)
export function m4FromSegment(a, b, radius, out = new Float32Array(16)) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-5) {
    m4Identity(out);
    out[12] = a.x; out[13] = a.y; out[14] = a.z;
    return out;
  }
  const ux = dx / len, uy = dy / len, uz = dz / len;
  // Pick arbitrary helper axis not parallel to u
  let hx = 0, hy = 1, hz = 0;
  if (Math.abs(uy) > 0.92) { hx = 1; hy = 0; hz = 0; }
  let rx = hy * uz - hz * uy;
  let ry = hz * ux - hx * uz;
  let rz = hx * uy - hy * ux;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  const fx = uy * rz - uz * ry;
  const fy = uz * rx - ux * rz;
  const fz = ux * ry - uy * rx;

  out[0] = rx * radius; out[1] = ry * radius; out[2] = rz * radius; out[3] = 0;
  out[4] = ux * len;    out[5] = uy * len;    out[6] = uz * len;    out[7] = 0;
  out[8] = fx * radius; out[9] = fy * radius; out[10] = fz * radius; out[11] = 0;
  out[12] = (a.x + b.x) * 0.5;
  out[13] = (a.y + b.y) * 0.5;
  out[14] = (a.z + b.z) * 0.5;
  out[15] = 1;
  return out;
}

// Ray vs AABB intersection. Returns { t, nx, ny, nz } or null.
export function rayVsAABB(origin, dir, box, maxDist = 200) {
  let tmin = 0;
  let tmax = maxDist;
  let hitAxis = -1;
  let hitSign = 0;

  // X slab
  if (Math.abs(dir.x) < 1e-8) {
    if (origin.x < box.minX || origin.x > box.maxX) return null;
  } else {
    const inv = 1 / dir.x;
    let t1 = (box.minX - origin.x) * inv;
    let t2 = (box.maxX - origin.x) * inv;
    let sign = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1; }
    if (t1 > tmin) { tmin = t1; hitAxis = 0; hitSign = sign; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  // Y slab
  if (Math.abs(dir.y) < 1e-8) {
    if (origin.y < box.minY || origin.y > box.maxY) return null;
  } else {
    const inv = 1 / dir.y;
    let t1 = (box.minY - origin.y) * inv;
    let t2 = (box.maxY - origin.y) * inv;
    let sign = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1; }
    if (t1 > tmin) { tmin = t1; hitAxis = 1; hitSign = sign; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  // Z slab
  if (Math.abs(dir.z) < 1e-8) {
    if (origin.z < box.minZ || origin.z > box.maxZ) return null;
  } else {
    const inv = 1 / dir.z;
    let t1 = (box.minZ - origin.z) * inv;
    let t2 = (box.maxZ - origin.z) * inv;
    let sign = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1; }
    if (t1 > tmin) { tmin = t1; hitAxis = 2; hitSign = sign; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  if (hitAxis < 0 || tmin < 0 || tmin > maxDist) return null;
  return {
    t: tmin,
    nx: hitAxis === 0 ? hitSign : 0,
    ny: hitAxis === 1 ? hitSign : 0,
    nz: hitAxis === 2 ? hitSign : 0,
    x: origin.x + dir.x * tmin,
    y: origin.y + dir.y * tmin,
    z: origin.z + dir.z * tmin,
  };
}

// Deterministic seeded PRNG (Mulberry32) so the city is identical across runs and tests.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
