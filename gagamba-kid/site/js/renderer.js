// Self-contained WebGL2 renderer with dynamic directional shadow mapping,
// static per-texture city batching, articulated entity rendering, and PS2 VFX passes.

import {
  m4Create, m4Identity, m4LookAt, m4Mul, m4Ortho, m4Perspective, vec3, v3Add, v3Norm, v3Scale,
} from './math.js';
import {
  MAIN_FRAG, MAIN_VERT, SHADOW_FRAG, SHADOW_VERT, SKY_FRAG, SKY_VERT, UNLIT_FRAG, UNLIT_VERT,
} from './shaders.js';
import { createTextureAtlas, setTextureRetroFilter, TEX } from './textures.js';
import {
  AdaptivePerfController, detectHardwareProfile, loadSavedTier, probeGlRendererName, saveTier,
} from './perf.js';

const PERF_STORAGE_KEY = 'gagamba_kid_perf_tier_v1';
const DEFAULT_TINT = [1, 1, 1, 1];
const DEFAULT_UV = [1, 1];
let NEXT_MESH_ID = 1;

export const TIME_PRESETS = [
  {
    name: 'Manila Golden Sunset',
    sunDir: v3Norm({ x: 0.62, y: 0.36, z: -0.68 }),
    sunColor: [1.18, 0.78, 0.48],
    skyColor: [0.65, 0.58, 0.85],
    groundColor: [0.46, 0.33, 0.28],
    zenithColor: [0.18, 0.28, 0.58],
    horizonColor: [0.98, 0.56, 0.34],
    fogColor: [0.92, 0.59, 0.42],
    fogStart: 135,
    fogEnd: 460,
    nightAmount: 0.28,
  },
  {
    name: 'Tropical Midday',
    sunDir: v3Norm({ x: 0.38, y: 0.86, z: -0.34 }),
    sunColor: [1.12, 1.08, 0.96],
    skyColor: [0.62, 0.82, 1.0],
    groundColor: [0.52, 0.47, 0.41],
    zenithColor: [0.16, 0.52, 0.92],
    horizonColor: [0.76, 0.89, 0.98],
    fogColor: [0.72, 0.86, 0.96],
    fogStart: 165,
    fogEnd: 520,
    nightAmount: 0.0,
  },
  {
    name: 'Neon Twilight',
    sunDir: v3Norm({ x: -0.65, y: 0.22, z: -0.72 }),
    sunColor: [0.95, 0.46, 0.68],
    skyColor: [0.36, 0.34, 0.68],
    groundColor: [0.24, 0.18, 0.32],
    zenithColor: [0.09, 0.11, 0.32],
    horizonColor: [0.78, 0.34, 0.56],
    fogColor: [0.48, 0.27, 0.48],
    fogStart: 120,
    fogEnd: 420,
    nightAmount: 0.72,
  },
  {
    name: 'Midnight Metro',
    sunDir: v3Norm({ x: -0.35, y: 0.74, z: 0.58 }),
    sunColor: [0.46, 0.58, 0.88],
    skyColor: [0.18, 0.24, 0.44],
    groundColor: [0.14, 0.14, 0.22],
    zenithColor: [0.03, 0.05, 0.14],
    horizonColor: [0.14, 0.18, 0.34],
    fogColor: [0.11, 0.14, 0.26],
    fogStart: 105,
    fogEnd: 390,
    nightAmount: 1.0,
  },
];

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(`Shader compile failed: ${gl.getShaderInfoLog(sh)}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`Program link failed: ${gl.getProgramInfoLog(p)}`);
  }
  return p;
}

// Invert 4x4 matrix (used for sky dome view ray reconstruction)
function m4Invert(m, out = new Float32Array(16)) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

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

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-10) return m4Identity(out);
  det = 1 / det;

  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

// Geometry buffer builder: interleaved 12 floats per vertex [px,py,pz, nx,ny,nz, u,v, r,g,b,a]
export class MeshBuilder {
  constructor() {
    this.verts = [];
    this.indices = [];
  }

  addQuad(p0, p1, p2, p3, n, uv0, uv1, uv2, uv3, color = [1, 1, 1, 1]) {
    const base = this.verts.length / 12;
    const pts = [p0, p1, p2, p3];
    const uvs = [uv0, uv1, uv2, uv3];
    for (let i = 0; i < 4; i++) {
      this.verts.push(
        pts[i][0], pts[i][1], pts[i][2],
        n[0], n[1], n[2],
        uvs[i][0], uvs[i][1],
        color[0], color[1], color[2], color[3] ?? 1,
      );
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  addBox(cx, cy, cz, sx, sy, sz, color = [1, 1, 1, 1], uvTileWorld = 0, includeTopBottom = true) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;
    const uX = uvTileWorld > 0 ? sx / uvTileWorld : 1;
    const uY = uvTileWorld > 0 ? sy / uvTileWorld : 1;
    const uZ = uvTileWorld > 0 ? sz / uvTileWorld : 1;

    // +Z front
    this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [0, uY], [uX, uY], [uX, 0], [0, 0], color);
    // -Z back
    this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [0, uY], [uX, uY], [uX, 0], [0, 0], color);
    // +X right
    this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [0, uY], [uZ, uY], [uZ, 0], [0, 0], color);
    // -X left
    this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [0, uY], [uZ, uY], [uZ, 0], [0, 0], color);

    if (includeTopBottom) {
      this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [0, 0], [uX, 0], [uX, uZ], [0, uZ], color);
      this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [0, 0], [uX, 0], [uX, uZ], [0, uZ], color);
    }
  }

  addTopFace(cx, y, cz, sx, sz, color = [1, 1, 1, 1], uvTileWorld = 0) {
    const hx = sx * 0.5, hz = sz * 0.5;
    const uX = uvTileWorld > 0 ? sx / uvTileWorld : 1;
    const uZ = uvTileWorld > 0 ? sz / uvTileWorld : 1;
    this.addQuad(
      [cx - hx, y, cz + hz], [cx + hx, y, cz + hz],
      [cx + hx, y, cz - hz], [cx - hx, y, cz - hz],
      [0, 1, 0], [0, 0], [uX, 0], [uX, uZ], [0, uZ], color,
    );
  }

  addCylinder(cx, cy, cz, rBot, rTop, height, segs = 12, color = [1, 1, 1, 1]) {
    const hy = height * 0.5;
    const base = this.verts.length / 12;
    const slope = (rBot - rTop) / Math.max(height, 0.001);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const nl = Math.hypot(1, slope);
      const nx = ca / nl, ny = slope / nl, nz = sa / nl;
      const u = i / segs;
      this.verts.push(cx + ca * rBot, cy - hy, cz + sa * rBot, nx, ny, nz, u, 1, color[0], color[1], color[2], color[3] ?? 1);
      this.verts.push(cx + ca * rTop, cy + hy, cz + sa * rTop, nx, ny, nz, u, 0, color[0], color[1], color[2], color[3] ?? 1);
    }
    for (let i = 0; i < segs; i++) {
      const k = base + i * 2;
      this.indices.push(k, k + 2, k + 3, k, k + 3, k + 1);
    }
    // Top cap
    if (rTop > 1e-4) {
      const cIdx = this.verts.length / 12;
      this.verts.push(cx, cy + hy, cz, 0, 1, 0, 0.5, 0.5, color[0], color[1], color[2], color[3] ?? 1);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.verts.push(cx + Math.cos(a) * rTop, cy + hy, cz + Math.sin(a) * rTop, 0, 1, 0, 0.5, 0.5, color[0], color[1], color[2], color[3] ?? 1);
      }
      for (let i = 0; i < segs; i++) {
        this.indices.push(cIdx, cIdx + 1 + i + 1, cIdx + 1 + i);
      }
    }
    // Bottom cap
    if (rBot > 1e-4) {
      const cIdx = this.verts.length / 12;
      this.verts.push(cx, cy - hy, cz, 0, -1, 0, 0.5, 0.5, color[0], color[1], color[2], color[3] ?? 1);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.verts.push(cx + Math.cos(a) * rBot, cy - hy, cz + Math.sin(a) * rBot, 0, -1, 0, 0.5, 0.5, color[0], color[1], color[2], color[3] ?? 1);
      }
      for (let i = 0; i < segs; i++) {
        this.indices.push(cIdx, cIdx + 1 + i, cIdx + 1 + i + 1);
      }
    }
  }

  addSphere(cx, cy, cz, r, latSegs = 10, lonSegs = 14, color = [1, 1, 1, 1]) {
    const base = this.verts.length / 12;
    for (let y = 0; y <= latSegs; y++) {
      const v = y / latSegs;
      const phi = v * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let x = 0; x <= lonSegs; x++) {
        const u = x / lonSegs;
        const theta = u * Math.PI * 2;
        const nx = sp * Math.cos(theta);
        const ny = cp;
        const nz = sp * Math.sin(theta);
        this.verts.push(
          cx + nx * r, cy + ny * r, cz + nz * r,
          nx, ny, nz, u, v,
          color[0], color[1], color[2], color[3] ?? 1,
        );
      }
    }
    const stride = lonSegs + 1;
    for (let y = 0; y < latSegs; y++) {
      for (let x = 0; x < lonSegs; x++) {
        const a = base + y * stride + x;
        const b = a + stride;
        this.indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }

  addTorus(majorR, minorR, majorSegs = 24, minorSegs = 10, color = [1, 1, 1, 1]) {
    const base = this.verts.length / 12;
    for (let i = 0; i <= majorSegs; i++) {
      const u = (i / majorSegs) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j <= minorSegs; j++) {
        const v = (j / minorSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const rx = (majorR + minorR * cv) * cu;
        const ry = (majorR + minorR * cv) * su;
        const rz = minorR * sv;
        const nx = cv * cu, ny = cv * su, nz = sv;
        this.verts.push(rx, ry, rz, nx, ny, nz, i / majorSegs, j / minorSegs, color[0], color[1], color[2], color[3] ?? 1);
      }
    }
    const stride = minorSegs + 1;
    for (let i = 0; i < majorSegs; i++) {
      for (let j = 0; j < minorSegs; j++) {
        const a = base + i * stride + j;
        const b = a + stride;
        this.indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }

  build(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.verts), gl.STATIC_DRAW);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    const useUint32 = (this.verts.length / 12) > 65535;
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      useUint32 ? new Uint32Array(this.indices) : new Uint16Array(this.indices),
      gl.STATIC_DRAW,
    );

    const stride = 12 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 6 * 4);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 8 * 4);

    gl.bindVertexArray(null);
    return {
      id: NEXT_MESH_ID++,
      vao,
      vbo,
      ibo,
      count: this.indices.length,
      indexType: useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
    };
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const preHw = detectHardwareProfile();
    const savedTier = loadSavedTier(PERF_STORAGE_KEY, null);
    const bootTier = savedTier || preHw.tier;
    this.perf = new AdaptivePerfController(bootTier);
    const bootPreset = this.perf.getPreset();

    const gl = canvas.getContext('webgl2', {
      antialias: bootPreset.antialias,
      alpha: false,
      desynchronized: true,
      powerPreference: preHw.isLowEnd ? 'low-power' : 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is required for Gagamba Kid: Kalye Skyline.');
    this.gl = gl;

    this.glRendererName = probeGlRendererName(gl);
    if (!savedTier) {
      const fullHw = detectHardwareProfile({
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
        hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 0,
        deviceMemory: typeof navigator !== 'undefined' ? navigator.deviceMemory : 0,
        glRenderer: this.glRendererName,
      });
      this.perf.setTier(fullHw.tier);
    }

    this.shadowProg = createProgram(gl, SHADOW_VERT, SHADOW_FRAG);
    this.mainProg = createProgram(gl, MAIN_VERT, MAIN_FRAG);
    this.skyProg = createProgram(gl, SKY_VERT, SKY_FRAG);
    this.unlitProg = createProgram(gl, UNLIT_VERT, UNLIT_FRAG);

    this.loc = {
      shadow: {
        uLightVP: gl.getUniformLocation(this.shadowProg, 'uLightVP'),
        uModel: gl.getUniformLocation(this.shadowProg, 'uModel'),
      },
      main: {
        uVP: gl.getUniformLocation(this.mainProg, 'uVP'),
        uModel: gl.getUniformLocation(this.mainProg, 'uModel'),
        uLightVP: gl.getUniformLocation(this.mainProg, 'uLightVP'),
        uTint: gl.getUniformLocation(this.mainProg, 'uTint'),
        uUVScale: gl.getUniformLocation(this.mainProg, 'uUVScale'),
        uTex: gl.getUniformLocation(this.mainProg, 'uTex'),
        uShadowMap: gl.getUniformLocation(this.mainProg, 'uShadowMap'),
        uCamPos: gl.getUniformLocation(this.mainProg, 'uCamPos'),
        uSunDir: gl.getUniformLocation(this.mainProg, 'uSunDir'),
        uSunColor: gl.getUniformLocation(this.mainProg, 'uSunColor'),
        uSkyColor: gl.getUniformLocation(this.mainProg, 'uSkyColor'),
        uGroundColor: gl.getUniformLocation(this.mainProg, 'uGroundColor'),
        uFogColor: gl.getUniformLocation(this.mainProg, 'uFogColor'),
        uFogStart: gl.getUniformLocation(this.mainProg, 'uFogStart'),
        uFogEnd: gl.getUniformLocation(this.mainProg, 'uFogEnd'),
        uNightAmount: gl.getUniformLocation(this.mainProg, 'uNightAmount'),
        uEmissive: gl.getUniformLocation(this.mainProg, 'uEmissive'),
        uRimStrength: gl.getUniformLocation(this.mainProg, 'uRimStrength'),
        uRetroMode: gl.getUniformLocation(this.mainProg, 'uRetroMode'),
        uShadowQuality: gl.getUniformLocation(this.mainProg, 'uShadowQuality'),
      },
      sky: {
        uInvVP: gl.getUniformLocation(this.skyProg, 'uInvVP'),
        uCamPos: gl.getUniformLocation(this.skyProg, 'uCamPos'),
        uSunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
        uZenithColor: gl.getUniformLocation(this.skyProg, 'uZenithColor'),
        uHorizonColor: gl.getUniformLocation(this.skyProg, 'uHorizonColor'),
        uSunColor: gl.getUniformLocation(this.skyProg, 'uSunColor'),
        uNightAmount: gl.getUniformLocation(this.skyProg, 'uNightAmount'),
        uTime: gl.getUniformLocation(this.skyProg, 'uTime'),
        uSkyQuality: gl.getUniformLocation(this.skyProg, 'uSkyQuality'),
      },
      unlit: {
        uVP: gl.getUniformLocation(this.unlitProg, 'uVP'),
        uModel: gl.getUniformLocation(this.unlitProg, 'uModel'),
        uColor: gl.getUniformLocation(this.unlitProg, 'uColor'),
        uSoftRadial: gl.getUniformLocation(this.unlitProg, 'uSoftRadial'),
      },
    };

    this.textures = createTextureAtlas(gl);
    this.shadowTex = null;
    this.shadowFBO = null;
    this.shadowSize = 0;
    this.shadowFrame = 0;
    this.shadowDirty = true;
    this.lastShadowFocus = { x: 1e9, y: 1e9, z: 1e9 };
    this._initShadowMap(this.perf.getPreset().shadowSize);
    this._initSkyQuad();
    this._initPrimitives();

    this.staticBatches = [];
    this.dynamicPool = [];
    this.dynamicQueue = [];
    this.dynamicCount = 0;
    this.unlitPool = [];
    this.unlitCount = 0;

    this.identity = m4Create();
    this.proj = m4Create();
    this.view = m4Create();
    this.vp = m4Create();
    this.invVP = m4Create();
    this.lightView = m4Create();
    this.lightProj = m4Create();
    this.lightVP = m4Create();

    this.timePresetIndex = 0;
    this.retroMode = false;
    this.lastDrawCalls = 0;
    this._applyPerfSettings();
  }

  _initShadowMap(size) {
    const gl = this.gl;
    if (this.shadowSize === size && this.shadowTex && this.shadowFBO) return;
    if (this.shadowTex) gl.deleteTexture(this.shadowTex);
    if (this.shadowFBO) gl.deleteFramebuffer(this.shadowFBO);
    this.shadowSize = size;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.shadowFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadowDirty = true;
  }

  _applyPerfSettings() {
    const p = this.perf.getPreset();
    this._initShadowMap(p.shadowSize);
    setTextureRetroFilter(this.gl, this.textures, this.retroMode, {
      trilinear: p.trilinear,
      anisotropy: p.anisotropy,
    });
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('perf-fast', !!p.fastCss);
    }
    this.shadowDirty = true;
  }

  getPerfPreset() { return this.perf.getPreset(); }

  setPerfTier(tier, persist = true) {
    const p = this.perf.setTier(tier);
    if (persist) saveTier(PERF_STORAGE_KEY, p.id);
    this._applyPerfSettings();
    return p;
  }

  cyclePerfTier() {
    const p = this.perf.cycleTier();
    saveTier(PERF_STORAGE_KEY, p.id);
    this._applyPerfSettings();
    return p;
  }

  recordFrameTime(rawDtSec) {
    this.perf.recordFrame(rawDtSec);
  }

  _initSkyQuad() {
    const gl = this.gl;
    this.skyVAO = gl.createVertexArray();
    gl.bindVertexArray(this.skyVAO);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  _initPrimitives() {
    const gl = this.gl;
    const mk = (fn) => {
      const b = new MeshBuilder();
      fn(b);
      return b.build(gl);
    };
    this.primitives = {
      box: mk((b) => b.addBox(0, 0, 0, 1, 1, 1)),
      sphere: mk((b) => b.addSphere(0, 0, 0, 0.5, 8, 12)),
      spark: mk((b) => b.addSphere(0, 0, 0, 0.5, 2, 4)),
      cyl: mk((b) => b.addCylinder(0, 0, 0, 0.5, 0.5, 1, 10)),
      cone: mk((b) => b.addCylinder(0, 0, 0, 0.5, 0.0, 1, 10)),
      ring: mk((b) => b.addTorus(1.0, 0.14, 18, 8)),
      flatQuad: mk((b) => b.addTopFace(0, 0, 0, 1, 1)),
      verticalQuad: mk((b) => b.addQuad([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], [0, 0, 1], [0, 1], [1, 1], [1, 0], [0, 0])),
    };
  }

  setRetroMode(enabled) {
    this.retroMode = !!enabled;
    const p = this.perf.getPreset();
    setTextureRetroFilter(this.gl, this.textures, this.retroMode, {
      trilinear: p.trilinear,
      anisotropy: p.anisotropy,
    });
  }

  cycleTimePreset() {
    this.timePresetIndex = (this.timePresetIndex + 1) % TIME_PRESETS.length;
    this.shadowDirty = true;
    return TIME_PRESETS[this.timePresetIndex];
  }

  getTimePreset() {
    return TIME_PRESETS[this.timePresetIndex];
  }

  setStaticBatches(batches) {
    this.staticBatches = batches;
  }

  beginFrame() {
    this.dynamicCount = 0;
    this.unlitCount = 0;
  }

  drawMesh(mesh, model, opts = {}) {
    let slot = this.dynamicPool[this.dynamicCount];
    if (!slot) {
      slot = { mesh: null, model: null, texId: 0, tint: DEFAULT_TINT, uvScale: DEFAULT_UV, emissive: 0, rim: 0.35, castShadow: true, sortKey: 0 };
      this.dynamicPool.push(slot);
    }
    const texId = opts.texId ?? TEX.WHITE;
    slot.mesh = mesh;
    slot.model = model;
    slot.texId = texId;
    slot.tint = opts.tint ?? DEFAULT_TINT;
    slot.uvScale = opts.uvScale ?? DEFAULT_UV;
    slot.emissive = opts.emissive ?? 0;
    slot.rim = opts.rim ?? 0.35;
    slot.castShadow = opts.castShadow !== false;
    slot.sortKey = (texId << 10) | (mesh.id & 1023);
    this.dynamicCount += 1;
  }

  drawUnlit(mesh, model, color = DEFAULT_TINT, opts = {}) {
    let slot = this.unlitPool[this.unlitCount];
    if (!slot) {
      slot = { mesh: null, model: null, color: DEFAULT_TINT, additive: false, softRadial: false, depthWrite: false, cull: true };
      this.unlitPool.push(slot);
    }
    slot.mesh = mesh;
    slot.model = model;
    slot.color = color;
    slot.additive = !!opts.additive;
    slot.softRadial = !!opts.softRadial;
    slot.depthWrite = !!opts.depthWrite;
    slot.cull = opts.cull !== false;
    this.unlitCount += 1;
  }

  resize() {
    const p = this.perf.getPreset();
    const baseDpr = this.retroMode ? 0.65 : Math.min(window.devicePixelRatio || 1, p.maxDpr);
    const effDpr = baseDpr * (this.retroMode ? 1.0 : this.perf.resScale);
    const w = Math.max(320, Math.floor(this.canvas.clientWidth * effDpr));
    const h = Math.max(200, Math.floor(this.canvas.clientHeight * effDpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    return { w, h, aspect: w / h };
  }

  render(camPos, camTarget, fovRad, focusPos, timeSec) {
    const gl = this.gl;
    const { w, h, aspect } = this.resize();
    const preset = this.getTimePreset();
    const perfP = this.perf.getPreset();
    let drawCalls = 0;

    // Tighter near/far ratio (0.45..720) doubles depth-buffer precision to stop far z-fighting!
    m4Perspective(fovRad, aspect, 0.45, 720, this.proj);
    m4LookAt(camPos, camTarget, { x: 0, y: 1, z: 0 }, this.view);
    m4Mul(this.proj, this.view, this.vp);

    // Sort active dynamic queue by texture & mesh to eliminate redundant GL state switches
    const dynLen = this.dynamicCount;
    this.dynamicQueue.length = dynLen;
    for (let i = 0; i < dynLen; i++) this.dynamicQueue[i] = this.dynamicPool[i];
    if (dynLen > 1) this.dynamicQueue.sort((a, b) => a.sortKey - b.sortKey);

    // 1. Optional Tiered Shadow Pass (completely skipped on Chromebook/Fast tier!)
    if (perfP.shadowQuality > 0) {
      this.shadowFrame += 1;
      const moved = Math.hypot(
        focusPos.x - this.lastShadowFocus.x,
        focusPos.y - this.lastShadowFocus.y,
        focusPos.z - this.lastShadowFocus.z,
      );
      const shouldUpdateShadow = this.shadowDirty || moved > 8.0 || (this.shadowFrame % perfP.shadowEveryN === 0);
      if (shouldUpdateShadow) {
        this.shadowDirty = false;
        this.lastShadowFocus.x = focusPos.x;
        this.lastShadowFocus.y = focusPos.y;
        this.lastShadowFocus.z = focusPos.z;

        const orthoExtent = 105;
        const texelWorldSize = (orthoExtent * 2) / this.shadowSize;
        const sunDir = preset.sunDir;
        const up = Math.abs(sunDir.y) > 0.95 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
        let rx = up.y * sunDir.z - up.z * sunDir.y;
        let ry = up.z * sunDir.x - up.x * sunDir.z;
        let rz = up.x * sunDir.y - up.y * sunDir.x;
        const rLen = Math.hypot(rx, ry, rz) || 1;
        rx /= rLen; ry /= rLen; rz /= rLen;
        const ux = sunDir.y * rz - sunDir.z * ry;
        const uy = sunDir.z * rx - sunDir.x * rz;
        const uz = sunDir.x * ry - sunDir.y * rx;

        const rawCenter = { x: focusPos.x, y: Math.max(focusPos.y, 12), z: focusPos.z };
        const projR = Math.round((rawCenter.x * rx + rawCenter.y * ry + rawCenter.z * rz) / texelWorldSize) * texelWorldSize;
        const projU = Math.round((rawCenter.x * ux + rawCenter.y * uy + rawCenter.z * uz) / texelWorldSize) * texelWorldSize;
        const projD = rawCenter.x * sunDir.x + rawCenter.y * sunDir.y + rawCenter.z * sunDir.z;
        const snappedTarget = {
          x: rx * projR + ux * projU + sunDir.x * projD,
          y: ry * projR + uy * projU + sunDir.y * projD,
          z: rz * projR + uz * projU + sunDir.z * projD,
        };
        const lightEye = v3Add(snappedTarget, v3Scale(sunDir, 160));
        m4LookAt(lightEye, snappedTarget, { x: ux, y: uy, z: uz }, this.lightView);
        m4Ortho(-orthoExtent, orthoExtent, -orthoExtent, orthoExtent, 10, 360, this.lightProj);
        m4Mul(this.lightProj, this.lightView, this.lightVP);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
        gl.viewport(0, 0, this.shadowSize, this.shadowSize);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(2.2, 4.0);
        gl.useProgram(this.shadowProg);
        gl.uniformMatrix4fv(this.loc.shadow.uLightVP, false, this.lightVP);

        gl.uniformMatrix4fv(this.loc.shadow.uModel, false, this.identity);
        let lastShVao = null;
        for (const batch of this.staticBatches) {
          if (!batch.castShadow) continue;
          if (batch.mesh.vao !== lastShVao) { gl.bindVertexArray(batch.mesh.vao); lastShVao = batch.mesh.vao; }
          gl.drawElements(gl.TRIANGLES, batch.mesh.count, batch.mesh.indexType, 0);
          drawCalls += 1;
        }
        for (let i = 0; i < dynLen; i++) {
          const item = this.dynamicQueue[i];
          if (!item.castShadow) continue;
          gl.uniformMatrix4fv(this.loc.shadow.uModel, false, item.model);
          if (item.mesh.vao !== lastShVao) { gl.bindVertexArray(item.mesh.vao); lastShVao = item.mesh.vao; }
          gl.drawElements(gl.TRIANGLES, item.mesh.count, item.mesh.indexType, 0);
          drawCalls += 1;
        }
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
    }

    // 2. Main Scene Pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(preset.fogColor[0], preset.fogColor[1], preset.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 2a. Opaque Lit Geometry FIRST (populates depth buffer for Early-Z Sky Dome culling!)
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);
    gl.useProgram(this.mainProg);

    const lm = this.loc.main;
    gl.uniformMatrix4fv(lm.uVP, false, this.vp);
    gl.uniformMatrix4fv(lm.uLightVP, false, this.lightVP);
    gl.uniform3f(lm.uCamPos, camPos.x, camPos.y, camPos.z);
    gl.uniform3f(lm.uSunDir, preset.sunDir.x, preset.sunDir.y, preset.sunDir.z);
    gl.uniform3fv(lm.uSunColor, preset.sunColor);
    gl.uniform3fv(lm.uSkyColor, preset.skyColor);
    gl.uniform3fv(lm.uGroundColor, preset.groundColor);
    gl.uniform3fv(lm.uFogColor, preset.fogColor);
    gl.uniform1f(lm.uFogStart, preset.fogStart);
    gl.uniform1f(lm.uFogEnd, preset.fogEnd);
    gl.uniform1f(lm.uNightAmount, preset.nightAmount);
    gl.uniform1f(lm.uRetroMode, this.retroMode ? 1 : 0);
    gl.uniform1f(lm.uShadowQuality, perfP.shadowQuality);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(lm.uShadowMap, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(lm.uTex, 0);

    let lastTex = -1;
    let lastVao = null;
    gl.uniformMatrix4fv(lm.uModel, false, this.identity);
    gl.uniform4f(lm.uTint, 1, 1, 1, 1);
    gl.uniform2f(lm.uUVScale, 1, 1);
    for (const batch of this.staticBatches) {
      if (batch.texId !== lastTex) {
        gl.bindTexture(gl.TEXTURE_2D, this.textures[batch.texId] ?? this.textures[TEX.WHITE]);
        lastTex = batch.texId;
      }
      gl.uniform1f(lm.uEmissive, batch.emissive ?? 0);
      gl.uniform1f(lm.uRimStrength, batch.rim ?? 0.16);
      if (batch.mesh.vao !== lastVao) { gl.bindVertexArray(batch.mesh.vao); lastVao = batch.mesh.vao; }
      gl.drawElements(gl.TRIANGLES, batch.mesh.count, batch.mesh.indexType, 0);
      drawCalls += 1;
    }

    for (let i = 0; i < dynLen; i++) {
      const item = this.dynamicQueue[i];
      if (item.texId !== lastTex) {
        gl.bindTexture(gl.TEXTURE_2D, this.textures[item.texId] ?? this.textures[TEX.WHITE]);
        lastTex = item.texId;
      }
      gl.uniformMatrix4fv(lm.uModel, false, item.model);
      gl.uniform4fv(lm.uTint, item.tint);
      gl.uniform2fv(lm.uUVScale, item.uvScale);
      gl.uniform1f(lm.uEmissive, item.emissive);
      gl.uniform1f(lm.uRimStrength, item.rim);
      if (item.mesh.vao !== lastVao) { gl.bindVertexArray(item.mesh.vao); lastVao = item.mesh.vao; }
      gl.drawElements(gl.TRIANGLES, item.mesh.count, item.mesh.indexType, 0);
      drawCalls += 1;
    }

    // 2b. Early-Z Sky Dome AFTER opaque scene (skips 70-85% of sky pixels occluded by buildings!)
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.skyProg);
    m4Invert(this.vp, this.invVP);
    gl.uniformMatrix4fv(this.loc.sky.uInvVP, false, this.invVP);
    gl.uniform3f(this.loc.sky.uCamPos, camPos.x, camPos.y, camPos.z);
    gl.uniform3f(this.loc.sky.uSunDir, preset.sunDir.x, preset.sunDir.y, preset.sunDir.z);
    gl.uniform3fv(this.loc.sky.uZenithColor, preset.zenithColor);
    gl.uniform3fv(this.loc.sky.uHorizonColor, preset.horizonColor);
    gl.uniform3fv(this.loc.sky.uSunColor, preset.sunColor);
    gl.uniform1f(this.loc.sky.uNightAmount, preset.nightAmount);
    gl.uniform1f(this.loc.sky.uTime, timeSec);
    gl.uniform1f(this.loc.sky.uSkyQuality, perfP.skyQuality);
    gl.bindVertexArray(this.skyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawCalls += 1;
    gl.depthFunc(gl.LESS);

    // 2c. Translucent / Unlit VFX Pass (cached state transitions!)
    gl.enable(gl.BLEND);
    gl.useProgram(this.unlitProg);
    gl.uniformMatrix4fv(this.loc.unlit.uVP, false, this.vp);
    let lastCull = false;
    let lastDepthW = false;
    let lastAdd = null;
    lastVao = null;
    for (let i = 0; i < this.unlitCount; i++) {
      const item = this.unlitPool[i];
      if (item.cull !== lastCull) {
        if (item.cull) gl.enable(gl.CULL_FACE);
        else gl.disable(gl.CULL_FACE);
        lastCull = item.cull;
      }
      if (item.depthWrite !== lastDepthW) {
        gl.depthMask(item.depthWrite);
        lastDepthW = item.depthWrite;
      }
      if (item.additive !== lastAdd) {
        if (item.additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        lastAdd = item.additive;
      }
      gl.uniformMatrix4fv(this.loc.unlit.uModel, false, item.model);
      gl.uniform4fv(this.loc.unlit.uColor, item.color);
      gl.uniform1f(this.loc.unlit.uSoftRadial, item.softRadial ? 1 : 0);
      if (item.mesh.vao !== lastVao) { gl.bindVertexArray(item.mesh.vao); lastVao = item.mesh.vao; }
      gl.drawElements(gl.TRIANGLES, item.mesh.count, item.mesh.indexType, 0);
      drawCalls += 1;
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    this.lastDrawCalls = drawCalls;
  }
}
