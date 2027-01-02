// Zero-Copy WebGL2 Photorealistic Multi-Pass HDR Renderer reading Chunked Micro-Voxel Meshes,
// Live Water Ripples, Unicorns, Foods, Lights, and Particles straight out of Rust WASM linear memory!

import {
  SKY_VS, SKY_FS,
  SHADOW_VS, SHADOW_FS,
  OCCLUSION_VS, OCCLUSION_FS,
  VOXEL_VS, VOXEL_FS,
  OCEAN_VS, OCEAN_FS,
  PARTICLE_VS, PARTICLE_FS,
  POST_VS, GODRAY_FS, BLOOM_EXTRACT_FS, BLOOM_BLUR_FS, COMPOSITE_FS,
} from './shaders.js?v=13';

const IDENTITY_MAT4 = new Float32Array([
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
]);

export class PhotorealisticVoxelRenderer {
  constructor(canvas, wasm, initialPerfProfile = 1) {
    this.canvas = canvas;
    this.wasm = wasm;
    this.perfProfile = Math.max(0, Math.min(2, initialPerfProfile | 0));
    this.contextLost = false;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error('WebGL2 is required for Yggdrasil Unicorn Forest.');
    }
    this.gl = gl;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    }, false);

    this.hasFloatFbo = !!gl.getExtension('EXT_color_buffer_float');
    this.hasHalfLinear = !!gl.getExtension('OES_texture_half_float_linear') || !!gl.getExtension('OES_texture_float_linear');

    this._initPrograms();
    this._initFullscreenVao();
    this._initOceanMesh();
    this._initParticleMesh();
    this._initShadowFbo(this._shadowSizeForProfile(this.perfProfile));

    this.width = 1;
    this.height = 1;
    this.hdrFbo = null;
    this.occFbo = null;
    this.godRayFbo = null;
    this.bloomFboA = null;
    this.bloomFboB = null;

    this.worldGenId = 0;
    this.chunkSlots = [];     // length = chunk_count(), each { mesh, version }
    this.activeChunks = [];   // compact array of { cid, mesh } for ultra-fast frustum-culled draw loops
    this.foodMeshes = new Array(14).fill(null);
    this.turtleMeshes = new Array(4).fill(null);
    this.bossMeshes = new Array(6).fill(null);
    this.fairyMeshes = new Array(3).fill(null);
    this.unicornMeshes = new Map();

    this.lightPosRad = new Float32Array(16 * 4);
    this.lightColInt = new Float32Array(16 * 4);
    this.ripplesArr = new Float32Array(16 * 4);

    if (typeof wasm.set_perf_profile === 'function') {
      wasm.set_perf_profile(this.perfProfile);
    }
    this.uploadStaticEntities();
    this.syncWorldChunks();
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  }

  _shadowSizeForProfile(profile) {
    return profile === 0 ? 1024 : profile === 1 ? 1536 : 2048;
  }

  setPerfProfile(profile) {
    const p = Math.max(0, Math.min(2, profile | 0));
    if (p === this.perfProfile && this.shadowFbo) return;
    this.perfProfile = p;
    if (typeof this.wasm.set_perf_profile === 'function') {
      this.wasm.set_perf_profile(p);
    }
    const wantShadow = this._shadowSizeForProfile(p);
    if (!this.shadowFbo || this.shadowFbo.size !== wantShadow) {
      if (this.shadowFbo) {
        this.gl.deleteFramebuffer(this.shadowFbo.fbo);
        this.gl.deleteTexture(this.shadowFbo.tex);
      }
      this._initShadowFbo(wantShadow);
    }
    this.width = 0; // force FBO resize at new DPR/resolution budget
    this.resize(this.canvas.clientWidth || window.innerWidth, this.canvas.clientHeight || window.innerHeight);
  }

  _compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      throw new Error(`Shader compile error: ${log}\n${src.slice(0, 300)}`);
    }
    return sh;
  }

  _program(vsSrc, fsSrc) {
    const gl = this.gl;
    const p = gl.createProgram();
    const vs = this._compile(gl.VERTEX_SHADER, vsSrc);
    const fs = this._compile(gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(`Shader link error: ${gl.getProgramInfoLog(p)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return p;
  }

  _uniforms(prog, names) {
    const out = {};
    for (const n of names) out[n] = this.gl.getUniformLocation(prog, n);
    return out;
  }

  _initPrograms() {
    this.pSky = this._program(SKY_VS, SKY_FS);
    this.uSky = this._uniforms(this.pSky, [
      'uCamRight', 'uCamUp', 'uCamFwd', 'uTanHalfFov', 'uAspect',
      'uSunDir', 'uSunColor', 'uSkyZenith', 'uSkyHorizon', 'uTime', 'uNight',
      'uSurgeStrength', 'uStormIntensity', 'uLightningFlash',
    ]);

    this.pShadow = this._program(SHADOW_VS, SHADOW_FS);
    this.uShadow = this._uniforms(this.pShadow, ['uLightVP', 'uModel', 'uTime']);

    this.pOcc = this._program(OCCLUSION_VS, OCCLUSION_FS);
    this.uOcc = this._uniforms(this.pOcc, ['uViewProj', 'uModel', 'uTime']);

    this.pVoxel = this._program(VOXEL_VS, VOXEL_FS);
    this.uVoxel = this._uniforms(this.pVoxel, [
      'uViewProj', 'uModel', 'uLightVP', 'uTime', 'uShadowMap',
      'uCamPos', 'uSunDir', 'uSunColor', 'uSkyZenith', 'uSkyHorizon', 'uFogColor',
      'uNight', 'uSeaLevel', 'uSurgeStrength', 'uStormIntensity', 'uLightningFlash',
      'uLightCount', 'uLightPosRad', 'uLightColInt',
    ]);

    this.pOcean = this._program(OCEAN_VS, OCEAN_FS);
    this.uOcean = this._uniforms(this.pOcean, [
      'uViewProj', 'uTime', 'uSeaLevel', 'uStormIntensity', 'uLightningFlash',
      'uSurgeStrength', 'uSurgeRadius', 'uSurgeCenter', 'uOceanOffset',
      'uTsunamiStrength', 'uTsunamiPos', 'uTsunamiDir',
      'uCamPos', 'uSunDir', 'uSunColor', 'uSkyZenith', 'uSkyHorizon', 'uFogColor', 'uNight',
      'uRippleCount', 'uRipples',
    ]);

    this.pParticle = this._program(PARTICLE_VS, PARTICLE_FS);
    this.uParticle = this._uniforms(this.pParticle, ['uViewProj', 'uTime']);

    this.pGodRay = this._program(POST_VS, GODRAY_FS);
    this.uGodRay = this._uniforms(this.pGodRay, ['uOcclusionTex', 'uSunScreen', 'uSunVisible', 'uSunColor', 'uNight']);

    this.pBloomExtract = this._program(POST_VS, BLOOM_EXTRACT_FS);
    this.uBloomExtract = this._uniforms(this.pBloomExtract, ['uSceneTex']);

    this.pBloomBlur = this._program(POST_VS, BLOOM_BLUR_FS);
    this.uBloomBlur = this._uniforms(this.pBloomBlur, ['uTex', 'uDir']);

    this.pComposite = this._program(POST_VS, COMPOSITE_FS);
    this.uComposite = this._uniforms(this.pComposite, [
      'uSceneTex', 'uBloomTex', 'uGodRayTex',
      'uSurgeStrength', 'uTsunamiStrength', 'uLightningFlash',
    ]);
  }

  _initFullscreenVao() {
    this.emptyVao = this.gl.createVertexArray();
  }

  _initOceanMesh() {
    // High-density camera-following concentric radial ocean mesh (r = 0..480m!) -> seamless INFINITE Rainbow Sea!
    const gl = this.gl;
    const rings = 148;
    const sectors = 152;
    const verts = new Float32Array((rings + 1) * (sectors + 1) * 2);
    let vi = 0;
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const radius = Math.pow(t, 1.85) * 480.0;
      for (let s = 0; s <= sectors; s++) {
        const a = (s / sectors) * Math.PI * 2;
        verts[vi++] = Math.cos(a) * radius;
        verts[vi++] = Math.sin(a) * radius;
      }
    }
    const indices = new Uint32Array(rings * sectors * 6);
    let ii = 0;
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < sectors; s++) {
        const i0 = r * (sectors + 1) + s;
        const i1 = i0 + 1;
        const i2 = i0 + (sectors + 1);
        const i3 = i2 + 1;
        indices[ii++] = i0; indices[ii++] = i2; indices[ii++] = i1;
        indices[ii++] = i1; indices[ii++] = i2; indices[ii++] = i3;
      }
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    this.oceanMesh = { vao, count: indices.length };
  }

  _initParticleMesh() {
    const gl = this.gl;
    const cubeVerts = new Float32Array([
      -0.5, -0.5, -0.5,  0.5, -0.5, -0.5,  0.5,  0.5, -0.5, -0.5,  0.5, -0.5,
      -0.5, -0.5,  0.5,  0.5, -0.5,  0.5,  0.5,  0.5,  0.5, -0.5,  0.5,  0.5,
    ]);
    const cubeIdx = new Uint16Array([
      0, 2, 1, 0, 3, 2,  4, 5, 6, 4, 6, 7,
      0, 1, 5, 0, 5, 4,  2, 3, 7, 2, 7, 6,
      0, 4, 7, 0, 7, 3,  1, 2, 6, 1, 6, 5,
    ]);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, cubeVerts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cubeIdx, gl.STATIC_DRAW);

    const instVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 3000 * 32, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);

    gl.bindVertexArray(null);
    this.particleMesh = { vao, instVbo, indexCount: cubeIdx.length };
  }

  _initShadowFbo(size = 1536) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.shadowFbo = { fbo, tex, size };
  }

  _createColorFbo(w, h, withDepth = false, preferFloat = true) {
    const gl = this.gl;
    const useFloat = preferFloat && this.hasFloatFbo;
    const internal = useFloat ? gl.RGBA16F : gl.RGBA8;
    const type = useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    const filter = (useFloat && !this.hasHalfLinear) ? gl.NEAREST : gl.LINEAR;

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    let depthRb = null;
    if (withDepth) {
      depthRb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
    }

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE && useFloat) {
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      if (depthRb) gl.deleteRenderbuffer(depthRb);
      this.hasFloatFbo = false;
      return this._createColorFbo(w, h, withDepth, false);
    }
    return { fbo, tex, depthRb, w, h };
  }

  _deleteFbo(obj) {
    if (!obj) return;
    const gl = this.gl;
    gl.deleteFramebuffer(obj.fbo);
    gl.deleteTexture(obj.tex);
    if (obj.depthRb) gl.deleteRenderbuffer(obj.depthRb);
  }

  resize(cssW, cssH) {
    const maxDpr = this.perfProfile === 0 ? 1.0 : this.perfProfile === 1 ? 1.25 : 1.75;
    const maxW = this.perfProfile === 0 ? 1080 : this.perfProfile === 1 ? 1600 : 2560;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    let w = Math.max(64, Math.floor(cssW * dpr));
    let h = Math.max(64, Math.floor(cssH * dpr));
    if (w > maxW) {
      const scale = maxW / w;
      w = maxW;
      h = Math.max(64, Math.floor(h * scale));
    }
    if (w === this.width && h === this.height && this.hdrFbo) return;
    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.wasm.set_viewport(w, h);

    this._deleteFbo(this.hdrFbo);
    this._deleteFbo(this.occFbo);
    this._deleteFbo(this.godRayFbo);
    this._deleteFbo(this.bloomFboA);
    this._deleteFbo(this.bloomFboB);

    const hw = Math.max(32, Math.floor(w / 2));
    const hh = Math.max(32, Math.floor(h / 2));
    this.hdrFbo = this._createColorFbo(w, h, true, true);
    this.occFbo = this._createColorFbo(hw, hh, true, false);
    this.godRayFbo = this._createColorFbo(hw, hh, false, true);
    this.bloomFboA = this._createColorFbo(hw, hh, false, true);
    this.bloomFboB = this._createColorFbo(hw, hh, false, true);
  }

  _createVoxelVaoFromWasm(vPtr, vBytes, iPtr, iLen) {
    const gl = this.gl;
    if (vBytes === 0 || iLen === 0) return null;
    const mem = this.wasm.memory.buffer;
    const vView = new Uint8Array(mem, vPtr, vBytes);
    const iView = new Uint32Array(mem, iPtr, iLen);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vView, gl.STATIC_DRAW);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 24, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 20);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, iView, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return { vao, vbo, ibo, count: iLen };
  }

  _destroyVoxelVao(m) {
    if (!m) return;
    const gl = this.gl;
    gl.deleteVertexArray(m.vao);
    gl.deleteBuffer(m.vbo);
    gl.deleteBuffer(m.ibo);
  }

  uploadStaticEntities() {
    const w = this.wasm;
    for (let i = 0; i < 14; i++) {
      this._destroyVoxelVao(this.foodMeshes[i]);
      this.foodMeshes[i] = this._createVoxelVaoFromWasm(
        w.food_vbo_ptr(i), w.food_vbo_bytes(i),
        w.food_ibo_ptr(i), w.food_ibo_len(i)
      );
    }
    for (let i = 0; i < 4; i++) {
      this._destroyVoxelVao(this.turtleMeshes[i]);
      this.turtleMeshes[i] = this._createVoxelVaoFromWasm(
        w.turtle_vbo_ptr(i), w.turtle_vbo_bytes(i),
        w.turtle_ibo_ptr(i), w.turtle_ibo_len(i)
      );
    }
    for (let i = 0; i < 6; i++) {
      this._destroyVoxelVao(this.bossMeshes[i]);
      this.bossMeshes[i] = this._createVoxelVaoFromWasm(
        w.boss_vbo_ptr(i), w.boss_vbo_bytes(i),
        w.boss_ibo_ptr(i), w.boss_ibo_len(i)
      );
    }
    for (let i = 0; i < 3; i++) {
      this._destroyVoxelVao(this.fairyMeshes[i]);
      this.fairyMeshes[i] = this._createVoxelVaoFromWasm(
        w.fairy_vbo_ptr(i), w.fairy_vbo_bytes(i),
        w.fairy_ibo_ptr(i), w.fairy_ibo_len(i)
      );
    }
  }

  /// Incrementally uploads ONLY slots whose version changed (both live edits AND newly streamed islands/continent!),
  /// dynamically growing the slot array without flushing existing VAOs, and freeing VAOs for evicted far chunks!
  syncWorldChunks() {
    const w = this.wasm;
    const genId = w.world_gen_id();
    const total = w.chunk_count();

    if (genId !== this.worldGenId) {
      for (const slot of this.chunkSlots) {
        if (slot && slot.mesh) this._destroyVoxelVao(slot.mesh);
      }
      for (const cached of this.unicornMeshes.values()) {
        if (cached && cached.mesh) this._destroyVoxelVao(cached.mesh);
      }
      this.unicornMeshes.clear();
      this.chunkSlots = [];
      this.activeChunks.length = 0;
      this.worldGenId = genId;
    }

    while (this.chunkSlots.length < total) {
      this.chunkSlots.push({ mesh: null, version: 0 });
    }

    let anyChanged = false;
    for (let cid = 0; cid < total; cid++) {
      const ver = w.chunk_version(cid);
      const slot = this.chunkSlots[cid];
      if (slot.version !== ver) {
        if (slot.mesh) {
          this._destroyVoxelVao(slot.mesh);
          slot.mesh = null;
        }
        slot.mesh = this._createVoxelVaoFromWasm(
          w.chunk_vbo_ptr(cid), w.chunk_vbo_bytes(cid),
          w.chunk_ibo_ptr(cid), w.chunk_ibo_len(cid)
        );
        slot.version = ver;
        anyChanged = true;
      }
    }

    if (anyChanged) {
      this.activeChunks.length = 0;
      for (let cid = 0; cid < total; cid++) {
        const m = this.chunkSlots[cid].mesh;
        if (m) this.activeChunks.push({ cid, mesh: m });
      }
    }
  }

  _getUnicornPartMesh(ui, partIdx, version) {
    const key = `${ui}:${partIdx}`;
    const cached = this.unicornMeshes.get(key);
    if (cached && cached.version === version) return cached.mesh;
    if (cached) this._destroyVoxelVao(cached.mesh);
    const w = this.wasm;
    const mesh = this._createVoxelVaoFromWasm(
      w.unicorn_vbo_ptr(ui, partIdx), w.unicorn_vbo_bytes(ui, partIdx),
      w.unicorn_ibo_ptr(ui, partIdx), w.unicorn_ibo_len(ui, partIdx)
    );
    this.unicornMeshes.set(key, { mesh, version });
    return mesh;
  }

  render() {
    if (this.contextLost) return;
    this.syncWorldChunks();

    const gl = this.gl;
    const w = this.wasm;
    const mem = w.memory.buffer;
    const visLen = typeof w.chunk_vis_len === 'function' ? w.chunk_vis_len() : 0;
    const chunkVis = visLen > 0 ? new Uint8Array(mem, w.chunk_vis_ptr(), visLen) : null;

    const globals = new Float32Array(mem, w.globals_ptr(), w.globals_len());
    const viewProj = globals.subarray(0, 16);
    const lightVP = globals.subarray(16, 32);
    const view = globals.subarray(32, 48);
    const proj = globals.subarray(48, 64);

    const camPos = [globals[64], globals[65], globals[66]];
    const time = globals[67];
    const sunDir = [globals[68], globals[69], globals[70]];
    const night = globals[71];
    const sunCol = [globals[72], globals[73], globals[74]];
    const skyZenith = [globals[76], globals[77], globals[78]];
    const surgeStrength = globals[79];
    const skyHorizon = [globals[80], globals[81], globals[82]];
    const surgeRadius = globals[83];
    const fogCol = [globals[84], globals[85], globals[86]];
    const seaLevel = globals[87];
    const sunScreenX = globals[88];
    const sunScreenY = globals[89];
    const sunVisible = globals[90];
    const stormIntensity = globals[93] || 0.0;
    const lightningFlash = globals[94] || 0.0;
    const tsunamiStrength = globals[95] || 0.0;
    const tsunamiPos = globals[96] || -120.0;
    const tsunamiDirX = globals[97] || 1.0;
    const tsunamiDirZ = globals[98] || 0.0;
    const surgeCenterX = globals[99] || 0.0;
    const surgeCenterZ = globals[100] || 0.0;
    const oceanOffsetX = globals[101] || 0.0;
    const oceanOffsetZ = globals[102] || 0.0;

    const cmdCount = w.draw_cmds_count();
    const cmds = cmdCount > 0 ? new Float32Array(mem, w.draw_cmds_ptr(), cmdCount * 20) : null;

    const drawList = [];
    for (let i = 0; i < cmdCount; i++) {
      const base = i * 20;
      const group = cmds[base + 16];
      const subId = Math.round(cmds[base + 17]);
      const ver = Math.round(cmds[base + 18]);
      let mesh = null;
      if (group < 0.5) {
        const ui = Math.floor(subId / 8);
        const part = subId % 8;
        mesh = this._getUnicornPartMesh(ui, part, ver);
      } else if (group < 1.5) {
        mesh = this.foodMeshes[subId] || null;
      } else if (group < 2.5) {
        mesh = this.turtleMeshes[subId] || null;
      } else if (group < 3.5) {
        mesh = this.bossMeshes[subId] || null;
      } else {
        mesh = this.fairyMeshes[subId] || null;
      }
      if (mesh) {
        drawList.push({ mat: cmds.subarray(base, base + 16), mesh });
      }
    }

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // =========================================================================
    // PASS 1: Frustum-Culled Soft Shadow Map (1024 Chromebook / 1536 Balanced / 2048 Ultra)
    // =========================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo.fbo);
    gl.viewport(0, 0, this.shadowFbo.size, this.shadowFbo.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.pShadow);
    gl.uniformMatrix4fv(this.uShadow.uLightVP, false, lightVP);
    gl.uniform1f(this.uShadow.uTime, time);

    gl.uniformMatrix4fv(this.uShadow.uModel, false, IDENTITY_MAT4);
    for (let c = 0; c < this.activeChunks.length; c++) {
      const slot = this.activeChunks[c];
      if (chunkVis && slot.cid < visLen && (chunkVis[slot.cid] & 2) === 0) continue;
      const ch = slot.mesh;
      gl.bindVertexArray(ch.vao);
      gl.drawElements(gl.TRIANGLES, ch.count, gl.UNSIGNED_INT, 0);
    }
    for (const item of drawList) {
      gl.uniformMatrix4fv(this.uShadow.uModel, false, item.mat);
      gl.bindVertexArray(item.mesh.vao);
      gl.drawElements(gl.TRIANGLES, item.mesh.count, gl.UNSIGNED_INT, 0);
    }

    // =========================================================================
    // PASS 2: Half-Res Volumetric God-Ray Occlusion & Crepuscular Sun Shafts
    // (Skipped in Chromebook Fast mode to cut an entire geometry pass!)
    // =========================================================================
    if (this.perfProfile === 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.godRayFbo.fbo);
      gl.viewport(0, 0, this.godRayFbo.w, this.godRayFbo.h);
      gl.clearColor(0.0, 0.0, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.occFbo.fbo);
      gl.viewport(0, 0, this.occFbo.w, this.occFbo.h);
      gl.clearColor(1.0, 1.0, 1.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.pOcc);
      gl.uniformMatrix4fv(this.uOcc.uViewProj, false, viewProj);
      gl.uniform1f(this.uOcc.uTime, time);

      gl.uniformMatrix4fv(this.uOcc.uModel, false, IDENTITY_MAT4);
      for (let c = 0; c < this.activeChunks.length; c++) {
        const slot = this.activeChunks[c];
        if (chunkVis && slot.cid < visLen && (chunkVis[slot.cid] & 1) === 0) continue;
        const ch = slot.mesh;
        gl.bindVertexArray(ch.vao);
        gl.drawElements(gl.TRIANGLES, ch.count, gl.UNSIGNED_INT, 0);
      }
      for (const item of drawList) {
        gl.uniformMatrix4fv(this.uOcc.uModel, false, item.mat);
        gl.bindVertexArray(item.mesh.vao);
        gl.drawElements(gl.TRIANGLES, item.mesh.count, gl.UNSIGNED_INT, 0);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.godRayFbo.fbo);
      gl.viewport(0, 0, this.godRayFbo.w, this.godRayFbo.h);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.pGodRay);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.occFbo.tex);
      gl.uniform1i(this.uGodRay.uOcclusionTex, 0);
      gl.uniform2f(this.uGodRay.uSunScreen, sunScreenX, sunScreenY);
      gl.uniform1f(this.uGodRay.uSunVisible, sunVisible);
      gl.uniform3fv(this.uGodRay.uSunColor, sunCol);
      gl.uniform1f(this.uGodRay.uNight, night);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // =========================================================================
    // PASS 3: Main HDR Photorealistic Scene
    // =========================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdrFbo.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 3a. Physical Sky + Aurora Borealis
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.pSky);
    gl.uniform3f(this.uSky.uCamRight, view[0], view[4], view[8]);
    gl.uniform3f(this.uSky.uCamUp, view[1], view[5], view[9]);
    gl.uniform3f(this.uSky.uCamFwd, -view[2], -view[6], -view[10]);
    const tanHalfFov = 1.0 / (proj[5] || 1.0);
    const aspect = (proj[5] || 1.0) / (proj[0] || 1.0);
    gl.uniform1f(this.uSky.uTanHalfFov, tanHalfFov);
    gl.uniform1f(this.uSky.uAspect, aspect);
    gl.uniform3fv(this.uSky.uSunDir, sunDir);
    gl.uniform3fv(this.uSky.uSunColor, sunCol);
    gl.uniform3fv(this.uSky.uSkyZenith, skyZenith);
    gl.uniform3fv(this.uSky.uSkyHorizon, skyHorizon);
    gl.uniform1f(this.uSky.uTime, time);
    gl.uniform1f(this.uSky.uNight, night);
    gl.uniform1f(this.uSky.uSurgeStrength, surgeStrength);
    gl.uniform1f(this.uSky.uStormIntensity, stormIntensity);
    gl.uniform1f(this.uSky.uLightningFlash, lightningFlash);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 3b. Chunked Micro-Voxel Archipelago + Unicorns + Magic Turtles + Foods
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.useProgram(this.pVoxel);
    gl.uniformMatrix4fv(this.uVoxel.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(this.uVoxel.uLightVP, false, lightVP);
    gl.uniform1f(this.uVoxel.uTime, time);
    gl.uniform3fv(this.uVoxel.uCamPos, camPos);
    gl.uniform3fv(this.uVoxel.uSunDir, sunDir);
    gl.uniform3fv(this.uVoxel.uSunColor, sunCol);
    gl.uniform3fv(this.uVoxel.uSkyZenith, skyZenith);
    gl.uniform3fv(this.uVoxel.uSkyHorizon, skyHorizon);
    gl.uniform3fv(this.uVoxel.uFogColor, fogCol);
    gl.uniform1f(this.uVoxel.uNight, night);
    gl.uniform1f(this.uVoxel.uSeaLevel, seaLevel);
    gl.uniform1f(this.uVoxel.uSurgeStrength, surgeStrength);
    gl.uniform1f(this.uVoxel.uStormIntensity, stormIntensity);
    gl.uniform1f(this.uVoxel.uLightningFlash, lightningFlash);

    const lCount = w.lights_count();
    const lRaw = new Float32Array(mem, w.lights_ptr(), 16 * 8);
    for (let i = 0; i < lCount; i++) {
      this.lightPosRad[i * 4 + 0] = lRaw[i * 8 + 0];
      this.lightPosRad[i * 4 + 1] = lRaw[i * 8 + 1];
      this.lightPosRad[i * 4 + 2] = lRaw[i * 8 + 2];
      this.lightPosRad[i * 4 + 3] = lRaw[i * 8 + 3];
      this.lightColInt[i * 4 + 0] = lRaw[i * 8 + 4];
      this.lightColInt[i * 4 + 1] = lRaw[i * 8 + 5];
      this.lightColInt[i * 4 + 2] = lRaw[i * 8 + 6];
      this.lightColInt[i * 4 + 3] = lRaw[i * 8 + 7];
    }
    gl.uniform1i(this.uVoxel.uLightCount, lCount);
    gl.uniform4fv(this.uVoxel.uLightPosRad, this.lightPosRad);
    gl.uniform4fv(this.uVoxel.uLightColInt, this.lightColInt);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowFbo.tex);
    gl.uniform1i(this.uVoxel.uShadowMap, 0);

    gl.uniformMatrix4fv(this.uVoxel.uModel, false, IDENTITY_MAT4);
    for (let c = 0; c < this.activeChunks.length; c++) {
      const slot = this.activeChunks[c];
      if (chunkVis && slot.cid < visLen && (chunkVis[slot.cid] & 1) === 0) continue;
      const ch = slot.mesh;
      gl.bindVertexArray(ch.vao);
      gl.drawElements(gl.TRIANGLES, ch.count, gl.UNSIGNED_INT, 0);
    }
    for (const item of drawList) {
      gl.uniformMatrix4fv(this.uVoxel.uModel, false, item.mat);
      gl.bindVertexArray(item.mesh.vao);
      gl.drawElements(gl.TRIANGLES, item.mesh.count, gl.UNSIGNED_INT, 0);
    }

    // 3c. Photorealistic Iridescent Rainbow Ocean + Storm Waves + Mega-Tsunamis + Interactive Ripples
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.pOcean);
    gl.uniformMatrix4fv(this.uOcean.uViewProj, false, viewProj);
    gl.uniform1f(this.uOcean.uTime, time);
    gl.uniform1f(this.uOcean.uSeaLevel, seaLevel);
    gl.uniform1f(this.uOcean.uStormIntensity, stormIntensity);
    gl.uniform1f(this.uOcean.uLightningFlash, lightningFlash);
    gl.uniform1f(this.uOcean.uSurgeStrength, surgeStrength);
    gl.uniform1f(this.uOcean.uSurgeRadius, surgeRadius);
    gl.uniform2f(this.uOcean.uSurgeCenter, surgeCenterX, surgeCenterZ);
    gl.uniform2f(this.uOcean.uOceanOffset, oceanOffsetX, oceanOffsetZ);
    gl.uniform1f(this.uOcean.uTsunamiStrength, tsunamiStrength);
    gl.uniform1f(this.uOcean.uTsunamiPos, tsunamiPos);
    gl.uniform2f(this.uOcean.uTsunamiDir, tsunamiDirX, tsunamiDirZ);
    gl.uniform3fv(this.uOcean.uCamPos, camPos);
    gl.uniform3fv(this.uOcean.uSunDir, sunDir);
    gl.uniform3fv(this.uOcean.uSunColor, sunCol);
    gl.uniform3fv(this.uOcean.uSkyZenith, skyZenith);
    gl.uniform3fv(this.uOcean.uSkyHorizon, skyHorizon);
    gl.uniform3fv(this.uOcean.uFogColor, fogCol);
    gl.uniform1f(this.uOcean.uNight, night);

    const rCount = Math.min(w.ripples_count(), 16);
    if (rCount > 0) {
      const rView = new Float32Array(mem, w.ripples_ptr(), 16 * 4);
      this.ripplesArr.set(rView);
    }
    gl.uniform1i(this.uOcean.uRippleCount, rCount);
    gl.uniform4fv(this.uOcean.uRipples, this.ripplesArr);

    gl.bindVertexArray(this.oceanMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.oceanMesh.count, gl.UNSIGNED_INT, 0);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    // 3d. Instanced Glowing Micro-Voxel Particles
    const pCount = Math.min(w.particles_count(), 3000);
    if (pCount > 0) {
      const pView = new Float32Array(mem, w.particles_ptr(), pCount * 8);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleMesh.instVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pView);
      gl.useProgram(this.pParticle);
      gl.uniformMatrix4fv(this.uParticle.uViewProj, false, viewProj);
      gl.uniform1f(this.uParticle.uTime, time);
      gl.bindVertexArray(this.particleMesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.particleMesh.indexCount, gl.UNSIGNED_SHORT, 0, pCount);
    }

    // =========================================================================
    // PASS 4: Multi-Pass HDR Bloom
    // =========================================================================
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.emptyVao);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA.fbo);
    gl.viewport(0, 0, this.bloomFboA.w, this.bloomFboA.h);
    gl.useProgram(this.pBloomExtract);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrFbo.tex);
    gl.uniform1i(this.uBloomExtract.uSceneTex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(this.pBloomBlur);
    gl.uniform1i(this.uBloomBlur.uTex, 0);
    const invW = 1.0 / this.bloomFboA.w;
    const invH = 1.0 / this.bloomFboA.h;
    const blurPasses = this.perfProfile === 0 ? 1 : 2;
    for (let pass = 0; pass < blurPasses; pass++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomFboA.tex);
      gl.uniform2f(this.uBloomBlur.uDir, invW, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomFboB.tex);
      gl.uniform2f(this.uBloomBlur.uDir, 0.0, invH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // =========================================================================
    // PASS 5: ACES Filmic Composite
    // =========================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.pComposite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrFbo.tex);
    gl.uniform1i(this.uComposite.uSceneTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomFboA.tex);
    gl.uniform1i(this.uComposite.uBloomTex, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.godRayFbo.tex);
    gl.uniform1i(this.uComposite.uGodRayTex, 2);
    gl.uniform1f(this.uComposite.uSurgeStrength, surgeStrength);
    gl.uniform1f(this.uComposite.uTsunamiStrength, tsunamiStrength);
    gl.uniform1f(this.uComposite.uLightningFlash, lightningFlash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
