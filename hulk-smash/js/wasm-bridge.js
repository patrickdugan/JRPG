// Zero-GC Rust + WebAssembly Bridge for HULK: ULTIMATE SMASH + Iron Man MK-85 Mode.
// Loads ./hulk_smash_wasm.wasm (GitHub Pages & offline PWA compatible) and shares linear-memory
// buffers directly with WebGL2 so VFX, culling, raycasting, and TRS matrices allocate zero JS GC objects.

import { TEX } from './textures.js';

export class HulkWasmEngine {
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

  async init(url = './hulk_smash_wasm.wasm') {
    if (typeof WebAssembly === 'undefined' || typeof fetch === 'undefined') return false;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return false;
      let inst;
      const bytes = await resp.arrayBuffer();
      this.wasmBytes = bytes.byteLength;
      const mod = await WebAssembly.instantiate(bytes, {});
      inst = mod.instance;
      this.exp = inst.exports;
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
      b._wasmBoxIdx = this.exp.push_box(b.minX, b.maxX, b.maxY, b.minZ, b.maxZ, 1);
    }
    for (const d of city.destructibles) {
      d._wasmBoxIdx = this.exp.push_box(d.minX, d.maxX, d.maxY, d.minZ, d.maxZ, d.destroyed ? 0 : 1);
    }
  }

  setDestructibleActive(d, active) {
    if (this.ready && d && d._wasmBoxIdx !== undefined && d._wasmBoxIdx >= 0) {
      this.exp.set_box_active(d._wasmBoxIdx, active ? 1 : 0);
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

  spawnRubble(x, y, z, color, count, spreadSpd, maxCap) {
    if (!this.ready) return false;
    this.exp.spawn_rubble(x, y, z, count, color[0], color[1], color[2], spreadSpd, maxCap);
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
      const o = dBase + i * 9;
      const s = f32[o + 5];
      const m = this.allocTrs(f32[o], f32[o + 1], f32[o + 2], f32[o + 3], f32[o + 4], 0, s, s * 0.7, s);
      if (!m) break;
      let col = this.debrisColorPool[i];
      if (!col) { col = [0.5, 0.5, 0.5, 1]; this.debrisColorPool[i] = col; }
      col[0] = f32[o + 6]; col[1] = f32[o + 7]; col[2] = f32[o + 8]; col[3] = 1;
      renderer.drawMesh(prim.box, m, { texId: TEX.WHITE, tint: col, rim: 0.25, castShadow: false });
    }
    return true;
  }
}
