// Zero-GC Rust + WebAssembly Bridge for Gagamba Kid: Kalye Skyline.
// Loads ./gagamba_kid_wasm.wasm (GitHub Pages & offline PWA compatible) and shares linear-memory
// buffers directly with WebGL2 so corner web-anchoring, VFX, culling, raycasting, and TRS matrices
// run natively in Rust WASM with zero JS garbage-collection pauses on Chromebooks.

import { TEX } from './textures.js';

export class GagambaWasmEngine {
  constructor() {
    this.ready = false;
    this.exp = null;
    this.mem = null;
    this.f32 = null;
    this.matViews = [];
    this.matCursor = 0;
    this.partColorPool = [];
    this.debrisColorPool = [];
    this.cityRef = null;
    this.wasmBytes = 0;
  }

  async init(url = './gagamba_kid_wasm.wasm') {
    if (typeof WebAssembly === 'undefined' || typeof fetch === 'undefined') return false;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return false;
      const bytes = await resp.arrayBuffer();
      this.wasmBytes = bytes.byteLength;
      const mod = await WebAssembly.instantiate(bytes, {});
      this.exp = mod.instance.exports;
      this.mem = this.exp.memory;
      this._refreshViews();
      this.ready = true;
      if (this.cityRef) this.syncCity(this.cityRef);
      return true;
    } catch {
      this.ready = false;
      return false;
    }
  }

  _refreshViews() {
    if (!this.mem) return;
    if (!this.f32 || this.f32.buffer !== this.mem.buffer) {
      this.f32 = new Float32Array(this.mem.buffer);
      const base = this.exp.mat_pool_ptr() >>> 2;
      this.matViews.length = 1024;
      for (let i = 0; i < 1024; i++) {
        this.matViews[i] = this.f32.subarray(base + i * 16, base + (i + 1) * 16);
      }
    }
  }

  beginFrame() {
    this.matCursor = 0;
  }

  syncCity(city) {
    this.cityRef = city;
    if (!this.ready) return;
    this.exp.reset_city();
    for (const b of city.buildings) {
      this.exp.push_building(b.id, b.cx, b.cz, b.minX, b.maxX, b.maxY, b.minZ, b.maxZ);
    }
  }

  raycastCityDist(ox, oy, oz, dx, dy, dz, maxDist) {
    if (!this.ready) return -1;
    return this.exp.raycast_city(ox, oy, oz, dx, dy, dz, maxDist);
  }

  cullEntity(ex, ez, camX, camZ, camFx, camFz, maxDist, detailDist) {
    if (this.ready) {
      return this.exp.cull_entity(ex, ez, camX, camZ, camFx, camFz, maxDist, detailDist);
    }
    const dx = ex - camX, dz = ez - camZ;
    const d2 = dx * dx + dz * dz;
    if (d2 > maxDist * maxDist) return 0;
    if (d2 > 225 && dx * camFx + dz * camFz < -14) return 0;
    return d2 <= detailDist * detailDist ? 2 : 1;
  }

  allocTrs(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
    if (!this.ready || this.matCursor >= 1024) return null;
    this._refreshViews();
    const slot = this.matCursor++;
    this.exp.write_trs(slot, tx, ty, tz, rx, ry, rz, sx, sy, sz);
    return this.matViews[slot];
  }

  spawnParticles(x, y, z, count, color, speed, size, life, maxCap) {
    if (!this.ready) return false;
    this.exp.spawn_particles(x, y, z, count, color[0], color[1], color[2], color[3] ?? 1, speed, size, life, maxCap);
    return true;
  }

  spawnDebris(x, y, z, fx, fz, baseColor, count, maxCap) {
    if (!this.ready) return false;
    this.exp.spawn_debris(x, y, z, fx, fz, baseColor[0], baseColor[1], baseColor[2], count, maxCap);
    return true;
  }

  stepAndRenderVfx(dt, camX, camZ, camFx, camFz, maxDist, renderer, prim) {
    if (!this.ready) return false;
    this._refreshViews();
    this.exp.step_vfx(dt, camX, camZ, camFx, camFz, maxDist);
    const f32 = this.f32;
    const pCount = this.exp.part_live_count();
    const pBase = this.exp.part_out_ptr() >>> 2;
    const sparkMesh = prim.spark || prim.sphere;
    for (let i = 0; i < pCount; i++) {
      const o = pBase + i * 8;
      const m = this.allocTrs(f32[o], f32[o + 1], f32[o + 2], 0, 0, 0, f32[o + 3], f32[o + 3], f32[o + 3]);
      if (!m) break;
      let col = this.partColorPool[i];
      if (!col) { col = [1, 1, 1, 1]; this.partColorPool[i] = col; }
      col[0] = f32[o + 4]; col[1] = f32[o + 5]; col[2] = f32[o + 6]; col[3] = f32[o + 7];
      renderer.drawUnlit(sparkMesh, m, col, { additive: true });
    }

    const dCount = this.exp.debris_live_count();
    const dBase = this.exp.debris_out_ptr() >>> 2;
    for (let i = 0; i < dCount; i++) {
      const o = dBase + i * 11;
      const m = this.allocTrs(f32[o], f32[o + 1], f32[o + 2], f32[o + 3], f32[o + 4], 0, f32[o + 5], f32[o + 6], f32[o + 7]);
      if (!m) break;
      let col = this.debrisColorPool[i];
      if (!col) { col = [0.5, 0.5, 0.5, 1]; this.debrisColorPool[i] = col; }
      col[0] = f32[o + 8]; col[1] = f32[o + 9]; col[2] = f32[o + 10]; col[3] = 1;
      renderer.drawMesh(prim.box, m, { texId: TEX.WHITE, tint: col, rim: 0.35, castShadow: false });
    }
    return true;
  }
}
