// Main browser bootstrap: Loads Rust WebAssembly (`unicorn_yggdrasil.wasm`),
// binds 100% keyboard controls + Scroll-to-Zoom + Drag-Orbit + Live Arcane Mini-Map +
// Full Interactive Magic World Atlas (Yggdrasil Central (0,0), 10×5 Randomized Islands, Continent,
// Sky-Beacon Waypoints & Bifrost Horn-Warp!), Minecraft Poop-to-Build, Magic Sea Turtle Surfing,
// Storms & Lightning, 7m Mega-Tsunamis, Hoof Digging, Water Physics, and Seed Randomizer.

import { PhotorealisticVoxelRenderer } from './renderer.js?v=13';
import { Soundscape } from './audio.js?v=13';

function detectDefaultPerfProfile(canvas) {
  const urlPerf = parseInt(new URLSearchParams(window.location.search).get('perf') || '', 10);
  if (urlPerf === 0 || urlPerf === 1 || urlPerf === 2) return urlPerf;
  const ua = navigator.userAgent || '';
  if (/CrOS/i.test(ua)) return 0; // Chromebook Fast by default on ChromeOS!
  if ((navigator.hardwareConcurrency || 8) <= 4) return 0;
  try {
    const tmp = document.createElement('canvas');
    const gl = tmp.getContext('webgl2');
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const ren = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      if (/SwiftShader|llvmpipe|Mali|Adreno|PowerVR|Intel\(R\)\s+(UHD|HD)\s+Graphics|Celeron/i.test(ren)) {
        return 0;
      }
    }
  } catch (_) {}
  return 1; // Balanced on regular laptops & desktops
}

const PERF_LABELS = ['⚡ Fast', '✨ Balanced', '💎 Ultra'];

const KEY_BITS = {
  KeyW: 1 << 0, ArrowUp: 1 << 0,
  KeyS: 1 << 1, ArrowDown: 1 << 1,
  KeyA: 1 << 2, ArrowLeft: 1 << 2,
  KeyD: 1 << 3, ArrowRight: 1 << 3,
  ShiftLeft: 1 << 4, ShiftRight: 1 << 4,
  Space: 1 << 5,
  KeyQ: 1 << 6,
  KeyE: 1 << 7,
  KeyR: 1 << 8,
  KeyZ: 1 << 9,
};

const ACTION_KEYS = {
  KeyF: 1, Enter: 1,           // Eat Magic Candies / Cocoa Puffs / Rainbow Cereal
  Digit1: 2,                   // Scatter Cocoa Puffs
  Digit2: 3,                   // Scatter Rainbow Cereal
  Digit3: 4,                   // Harmonic Herd Call
  Digit4: 5,                   // Horn Magic Beam (hits AI Unicorn Boss!)
  KeyB: 6,                     // Court & Breed Diploid Foal
  Tab: 7,                      // Switch Active Unicorn
  KeyV: 8,                     // Summon Rainbow Wave Surge (coolant short-circuit on Boss!)
  KeyT: 9,                     // Cycle Photorealistic Lighting Preset
  KeyC: 10,                    // Cycle Camera Mode
  KeyX: 11,                    // Hoof Dig crater / trench / breach mountain lakes & dams!
  KeyU: 12,                    // Summon Pressurized Flowing Rainbow Water Spring!
  KeyY: 13,                    // Hoof Stomp -> Raise Sculpted Crystal-Root Spire!
  KeyO: 14,                    // Diet-Infused Flora / Cocoa / Cereal Bloom!
  Equal: 16, BracketRight: 16, // Keyboard Zoom In
  Minus: 17, BracketLeft: 17,  // Keyboard Zoom Out
  KeyP: 18, Home: 18,          // Re-Center Camera Directly Behind Player Unicorn!
  Digit5: 19, KeyK: 19,        // Poop-to-Build Block (Concrete / Metal / Rainbow / Uranium / AI Server Rack!)
  Digit6: 20,                  // Cycle Poop-Build Material
  Digit7: 21,                  // Stamp Minecraft Blueprint (Seawall / Arch Bridge / Beacon Watchtower)!
  Digit8: 22, KeyJ: 22,        // Mount / Summon / Dismount Magic Sea Turtle Surfboard!
  Digit9: 23,                  // Trigger Colossal 7m Rainbow Mega-Tsunami!
  KeyL: 24,                    // Cycle Weather (Clear -> Rainbow Squall -> Electric Rainbow Storm)!
  KeyI: 25,                    // Poop-Build Nuclear Power Plant / AI Data Center / Summon AI Unicorn Boss!
};

const decoder = new TextDecoder('utf-8');

async function boot() {
  const fillEl = document.getElementById('loading-fill');
  const statusEl = document.getElementById('loading-status');
  const overlayEl = document.getElementById('loading-overlay');
  const canvas = document.getElementById('gl-canvas');
  const hudEl = document.getElementById('hud');
  const modalEl = document.getElementById('genetics-modal');
  const mapModalEl = document.getElementById('magic-map-modal');
  const btnRandomize = document.getElementById('btn-randomize');
  const btnMagicMap = document.getElementById('btn-magic-map');
  const btnBuildFacility = document.getElementById('btn-build-facility');
  const minimapWrap = document.getElementById('minimap-wrap');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const mapCanvas = document.getElementById('magic-map-canvas');
  const mapHoverTip = document.getElementById('map-hover-tip');

  // Offscreen canvases for zero-copy WASM RGBA ImageData blitting!
  const miniOff = document.createElement('canvas');
  const miniOffCtx = miniOff.getContext('2d');
  const miniCtx = minimapCanvas.getContext('2d');

  const atlasOff = document.createElement('canvas');
  const atlasOffCtx = atlasOff.getContext('2d');
  const atlasCtx = mapCanvas.getContext('2d');

  fillEl.style.width = '42%';
  statusEl.textContent = 'Fetching Rust WebAssembly binary (unicorn_yggdrasil.wasm)…';

  const resp = await fetch('./unicorn_yggdrasil.wasm?v=13', { cache: 'no-cache' });
  if (!resp.ok) {
    throw new Error(`Failed to fetch unicorn_yggdrasil.wasm (${resp.status})`);
  }
  const bytes = await resp.arrayBuffer();
  fillEl.style.width = '68%';
  statusEl.textContent = 'Generating Central Yggdrasil, Lumina Fairy Guide, Castles & Magic Map in Rust…';

  const { instance } = await WebAssembly.instantiate(bytes, {});
  const wasm = instance.exports;

  // Support optional `?seed=12345` URL param for sharing favorite randomized worlds on GitHub Pages!
  const urlSeed = parseInt(new URLSearchParams(window.location.search).get('seed') || '', 10);
  const initialSeed = Number.isFinite(urlSeed) && urlSeed > 0 ? urlSeed : 2026;

  const t0 = performance.now();
  const worldTris = wasm.init_engine(initialSeed);
  const genMs = Math.round(performance.now() - t0);

  fillEl.style.width = '90%';
  statusEl.textContent = `Meshed ${worldTris.toLocaleString()} chunked micro-voxel tris in ${genMs} ms! Starting WebGL2 HDR…`;

  const defaultPerf = detectDefaultPerfProfile(canvas);
  const renderer = new PhotorealisticVoxelRenderer(canvas, wasm, defaultPerf);
  const sound = new Soundscape();

  // Show subtle "← Games" link when hosted under Kids Games portal!
  const backLink = document.getElementById('kidsgames-back');
  if (backLink && (/kidsgames/i.test(window.location.href) || /unicorn-yggdrasil/i.test(window.location.pathname))) {
    backLink.classList.remove('hidden');
  }

  let keyMask = 0;
  let hudVisible = true;
  let inspectorOpen = false;
  let inspectIdx = 0;
  let latestHud = null;
  let fpsDisplay = 60;
  let dragging = false;
  let lastPtrX = 0;
  let lastPtrY = 0;

  // Magic World Atlas State (always opens centered cleanly on Central Yggdrasil (0, 0)!)
  let mapOpen = false;
  let mapCenterX = 0;
  let mapCenterZ = 0;
  let mapHalfSpan = 320;
  let mapData = null;
  let mapEntries = [];
  let mapSelIdx = 0;
  let mapDirtyTerrain = true;
  let mapDragging = false;
  let mapDragMoved = false;
  let mapDragStartX = 0;
  let mapDragStartY = 0;
  let mapDragOriginCX = 0;
  let mapDragOriginCZ = 0;

  let miniMapData = null;
  let miniDirtyTerrain = true;
  let miniAccum = 0.5;
  let atlasAccum = 0;

  function rasterizeIntoOffscreen(cx, cz, halfSpan, size, offCanvas, offCtx) {
    const byteLen = wasm.render_magic_map(cx, cz, halfSpan, size);
    const ptr = wasm.magic_map_ptr();
    const clamped = Math.round(Math.sqrt(byteLen / 4));
    if (offCanvas.width !== clamped || offCanvas.height !== clamped) {
      offCanvas.width = clamped;
      offCanvas.height = clamped;
    }
    const src = new Uint8ClampedArray(wasm.memory.buffer, ptr, clamped * clamped * 4);
    const copy = new Uint8ClampedArray(src.length);
    copy.set(src);
    offCtx.putImageData(new ImageData(copy, clamped, clamped), 0, 0);

    const jPtr = wasm.magic_map_json_ptr();
    const jLen = wasm.magic_map_json_len();
    const jBytes = new Uint8Array(wasm.memory.buffer, jPtr, jLen);
    return JSON.parse(decoder.decode(jBytes));
  }

  function buildRealmEntries(data) {
    if (!data) return [];
    const px = data.player.x;
    const pz = data.player.z;
    const distOf = (x, z) => Math.hypot(x - px, z - pz);
    const list = [
      {
        kind: 'yggdrasil',
        id: 'yggdrasil-center',
        name: `Yggdrasil Central Island`,
        subtitle: `${data.yggdrasil.name} • Permanent Center (0, 0)`,
        archetype: data.yggdrasil.name,
        shape: 'Central World-Tree Sanctuary',
        x: 0,
        z: 0,
        colorHex: '#ffd859',
        discovered: true,
        hasLagoon: false,
        hasCrown: true,
        peak: 48,
        dist: distOf(0, 0),
      },
      {
        kind: 'continent',
        id: 'primary-continent',
        name: data.continent.name,
        subtitle: `Randomly Generated Continent • Golden Coast Landing`,
        archetype: 'Multi-Biome Continent',
        shape: 'Sprawling Mainland & Mountain Ranges',
        x: data.continent.shoreX,
        z: data.continent.shoreZ,
        centerX: data.continent.centerX,
        centerZ: data.continent.centerZ,
        colorHex: '#52d688',
        discovered: !!data.continent.discovered,
        hasLagoon: false,
        hasCrown: false,
        peak: 40,
        dist: distOf(data.continent.shoreX, data.continent.shoreZ),
      },
    ];

    if (data.aiBoss && data.aiBoss.active) {
      list.unshift({
        kind: 'boss',
        id: 'ai-boss',
        name: 'OMEGA-PRISM — AI Unicorn Boss',
        subtitle: `FINAL BOSS • Phase ${data.aiBoss.phase}/3 • ${data.aiBoss.hp}/${data.aiBoss.maxHp} HP`,
        archetype: 'Cyber-Mecha AI Unicorn',
        shape: 'Singularity Final Boss',
        x: data.aiBoss.x,
        z: data.aiBoss.z,
        colorHex: '#d954ff',
        discovered: true,
        hasLagoon: false,
        hasCrown: true,
        peak: 28,
        dist: distOf(data.aiBoss.x, data.aiBoss.z),
      });
    }

    if (data.nuclearPlant && data.nuclearPlant.built) {
      list.push({
        kind: 'facility',
        id: 'nuclear-plant',
        name: `Nuclear Power Plant (Stage ${data.nuclearPlant.stage}/3)`,
        subtitle: 'Pooped Uranium-235 Reactor & Cooling Tower',
        archetype: 'Nuclear Reactor Facility',
        shape: data.nuclearPlant.stage >= 3 ? '1.21 GW Online' : 'Under Construction',
        x: data.nuclearPlant.x,
        z: data.nuclearPlant.z,
        colorHex: '#4eff44',
        discovered: true,
        hasLagoon: false,
        hasCrown: false,
        peak: 15,
        dist: distOf(data.nuclearPlant.x, data.nuclearPlant.z),
      });
    }

    if (data.dataCenter && data.dataCenter.built) {
      list.push({
        kind: 'facility',
        id: 'ai-datacenter',
        name: `AI Data Center (Stage ${data.dataCenter.stage}/3)`,
        subtitle: 'Obsidian GPU Server Hall & Neural Singularity Spire',
        archetype: 'Hyperscale AI Data Center',
        shape: data.dataCenter.stage >= 3 ? 'AI Unicorn Ready' : 'Training Cluster',
        x: data.dataCenter.x,
        z: data.dataCenter.z,
        colorHex: '#c854ff',
        discovered: true,
        hasLagoon: false,
        hasCrown: true,
        peak: 18,
        dist: distOf(data.dataCenter.x, data.dataCenter.z),
      });
    }

    if (Array.isArray(data.castles)) {
      data.castles.forEach((c, ci) => {
        list.push({
          kind: 'castle',
          id: `castle-${ci}`,
          name: c.name,
          subtitle: `Thematic Castle • Magic Candies Inside!`,
          archetype: c.theme,
          shape: 'Walkable Magic Candy Citadel',
          x: c.x,
          z: c.z,
          colorHex: c.colorHex || '#ff52a8',
          discovered: true,
          hasLagoon: false,
          hasCrown: false,
          peak: 18,
          dist: distOf(c.x, c.z),
        });
      });
    }

    for (const isl of data.islands) {
      list.push({
        kind: 'island',
        id: `isl-${isl.id}`,
        name: isl.name,
        subtitle: `${isl.archetype} • ${isl.shape}`,
        archetype: isl.archetype,
        shape: isl.shape,
        x: isl.x,
        z: isl.z,
        radius: isl.radius,
        colorHex: isl.colorHex,
        discovered: !!isl.discovered,
        hasLagoon: !!isl.hasLagoon,
        hasCrown: !!isl.hasCrown,
        peak: isl.peak,
        dist: distOf(isl.x, isl.z),
      });
    }
    return list;
  }

  function refreshMiniMap() {
    if (!latestHud) return;
    const px = latestHud.posX ?? 0;
    const pz = latestHud.posZ ?? 31;
    miniMapData = rasterizeIntoOffscreen(px, pz, 168.0, 128, miniOff, miniOffCtx);
    miniDirtyTerrain = false;
    drawMiniMapCanvas(miniMapData);
  }

  function drawMiniMapCanvas(data) {
    if (!data) return;
    const W = minimapCanvas.width;
    const H = minimapCanvas.height;
    const half = W * 0.5;
    const cx = data.centerX;
    const cz = data.centerZ;
    const span = data.halfSpan;
    const toPx = (wx, wz) => [
      ((wx - (cx - span)) / (2 * span)) * W,
      ((wz - (cz - span)) / (2 * span)) * H,
    ];

    miniCtx.clearRect(0, 0, W, H);
    miniCtx.save();
    miniCtx.beginPath();
    miniCtx.arc(half, half, half, 0, Math.PI * 2);
    miniCtx.clip();

    miniCtx.imageSmoothingEnabled = true;
    miniCtx.drawImage(miniOff, 0, 0, W, H);

    // Subtle enchanted astrolabe crosshair
    miniCtx.strokeStyle = 'rgba(180, 232, 255, 0.16)';
    miniCtx.lineWidth = 1;
    miniCtx.beginPath();
    miniCtx.arc(half, half, half * 0.52, 0, Math.PI * 2);
    miniCtx.stroke();

    // Archipelago Island gems
    for (const isl of data.islands) {
      const [ix, iy] = toPx(isl.x, isl.z);
      if (Math.hypot(ix - half, iy - half) > half - 4) continue;
      miniCtx.fillStyle = isl.colorHex;
      miniCtx.beginPath();
      miniCtx.arc(ix, iy, 3.2, 0, Math.PI * 2);
      miniCtx.fill();
      miniCtx.strokeStyle = isl.discovered ? '#ffffff' : 'rgba(0,0,0,0.65)';
      miniCtx.lineWidth = 1;
      miniCtx.stroke();
    }

    // Magic Sea Turtles
    for (const t of data.turtles) {
      const [tx, ty] = toPx(t.x, t.z);
      if (Math.hypot(tx - half, ty - half) > half - 4) continue;
      miniCtx.fillStyle = '#3ef7e2';
      miniCtx.beginPath();
      miniCtx.arc(tx, ty, 2.3, 0, Math.PI * 2);
      miniCtx.fill();
    }

    // Thematic Castles on Mini-Map!
    if (Array.isArray(data.castles)) {
      for (const c of data.castles) {
        const [cx2, cy2] = toPx(c.x, c.z);
        if (Math.hypot(cx2 - half, cy2 - half) > half - 5) continue;
        drawCastleIcon(miniCtx, cx2, cy2, 4.0, c.colorHex);
      }
    }

    // Nuclear Plant, AI Data Center & AI Unicorn Boss on Mini-Map!
    if (data.nuclearPlant && data.nuclearPlant.built) {
      const [nx, ny] = toPx(data.nuclearPlant.x, data.nuclearPlant.z);
      if (Math.hypot(nx - half, ny - half) <= half - 4) {
        miniCtx.fillStyle = '#4eff44';
        miniCtx.fillRect(nx - 3, ny - 3, 6, 6);
      }
    }
    if (data.dataCenter && data.dataCenter.built) {
      const [dx, dy] = toPx(data.dataCenter.x, data.dataCenter.z);
      if (Math.hypot(dx - half, dy - half) <= half - 4) {
        miniCtx.fillStyle = '#c854ff';
        miniCtx.fillRect(dx - 3, dy - 3, 6, 6);
      }
    }
    if (data.aiBoss && data.aiBoss.active) {
      const [bx, by] = toPx(data.aiBoss.x, data.aiBoss.z);
      const bd = Math.hypot(bx - half, by - half);
      const dbx = bd > half - 9 ? half + ((bx - half) / bd) * (half - 9) : bx;
      const dby = bd > half - 9 ? half + ((by - half) / bd) * (half - 9) : by;
      drawStar(miniCtx, dbx, dby, 6, 6.5, 2.8, '#e048ff', '#4eff44');
    }

    // Central Yggdrasil (0, 0) Golden Star (clamped to rim if far away so you ALWAYS know where Home is!)
    const [yx, yy] = toPx(0, 0);
    const yd = Math.hypot(yx - half, yy - half);
    const drawYx = yd > half - 9 ? half + ((yx - half) / yd) * (half - 9) : yx;
    const drawYy = yd > half - 9 ? half + ((yy - half) / yd) * (half - 9) : yy;
    drawStar(miniCtx, drawYx, drawYy, 5, 5.5, 2.5, '#ffe066', '#5a3600');

    // Active Magic Waypoint Star + dashed line
    if (data.waypoint && data.waypoint.active) {
      const [wx, wy] = toPx(data.waypoint.x, data.waypoint.z);
      const wd = Math.hypot(wx - half, wy - half);
      const dwx = wd > half - 9 ? half + ((wx - half) / wd) * (half - 9) : wx;
      const dwy = wd > half - 9 ? half + ((wy - half) / wd) * (half - 9) : wy;
      miniCtx.strokeStyle = 'rgba(255, 114, 224, 0.72)';
      miniCtx.setLineDash([3, 3]);
      miniCtx.lineWidth = 1.4;
      miniCtx.beginPath();
      miniCtx.moveTo(half, half);
      miniCtx.lineTo(dwx, dwy);
      miniCtx.stroke();
      miniCtx.setLineDash([]);
      drawStar(miniCtx, dwx, dwy, 5, 6.2, 2.6, '#ff77ea', '#ffffff');
    }

    // Player directional chevron right in the center!
    const [px, py] = toPx(data.player.x, data.player.z);
    drawPlayerChevron(miniCtx, px, py, data.player.yaw, 6.5, data.player.ridingTurtle ? '#58ffe8' : '#ffffff');

    miniCtx.restore();
  }

  function refreshFullMagicMap(reRenderTerrain = true, updateSidebar = true) {
    if (reRenderTerrain || !mapData) {
      mapData = rasterizeIntoOffscreen(mapCenterX, mapCenterZ, mapHalfSpan, 288, atlasOff, atlasOffCtx);
      mapDirtyTerrain = false;
      const prevId = mapEntries[mapSelIdx]?.id;
      mapEntries = buildRealmEntries(mapData);
      if (prevId) {
        const found = mapEntries.findIndex((e) => e.id === prevId);
        mapSelIdx = found >= 0 ? found : Math.min(mapSelIdx, Math.max(0, mapEntries.length - 1));
      } else {
        mapSelIdx = Math.min(mapSelIdx, Math.max(0, mapEntries.length - 1));
      }
      if (updateSidebar) {
        renderMagicMapSidebar(false);
      }
    }
    drawFullMagicMapCanvas();
  }

  function drawFullMagicMapCanvas() {
    if (!mapData) return;
    const W = mapCanvas.width;
    const H = mapCanvas.height;
    const cx = mapData.centerX;
    const cz = mapData.centerZ;
    const span = mapData.halfSpan;
    const toPx = (wx, wz) => [
      ((wx - (cx - span)) / (2 * span)) * W,
      ((wz - (cz - span)) / (2 * span)) * H,
    ];
    const pxPerM = W / (2 * span);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);

    atlasCtx.clearRect(0, 0, W, H);
    atlasCtx.imageSmoothingEnabled = true;
    atlasCtx.drawImage(atlasOff, 0, 0, W, H);

    // Enchanted celestial astrolabe rings radiating from Central Yggdrasil (0, 0)
    const [y0x, y0y] = toPx(0, 0);
    atlasCtx.save();
    atlasCtx.strokeStyle = 'rgba(255, 224, 130, 0.22)';
    atlasCtx.lineWidth = 1;
    atlasCtx.setLineDash([4, 5]);
    for (const rM of [84, 168, 252, 336]) {
      const rPx = rM * pxPerM;
      if (rPx > 14 && rPx < W * 1.4) {
        atlasCtx.beginPath();
        atlasCtx.arc(y0x, y0y, rPx, 0, Math.PI * 2);
        atlasCtx.stroke();
      }
    }
    atlasCtx.setLineDash([]);
    atlasCtx.restore();

    // Player-Built Structures (tiny gold-terracotta squares)
    for (const b of mapData.built) {
      const [bx, by] = toPx(b.x, b.z);
      if (bx < -8 || bx > W + 8 || by < -8 || by > H + 8) continue;
      atlasCtx.fillStyle = '#f2a458';
      atlasCtx.strokeStyle = '#3b1d06';
      atlasCtx.lineWidth = 1;
      atlasCtx.fillRect(bx - 3, by - 3, 6, 6);
      atlasCtx.strokeRect(bx - 3, by - 3, 6, 6);
    }

    // Herd Unicorns (soft pastel dots)
    for (const h of mapData.herd) {
      if (h.active) continue;
      const [hx, hy] = toPx(h.x, h.z);
      if (hx < -8 || hx > W + 8 || hy < -8 || hy > H + 8) continue;
      atlasCtx.fillStyle = h.coatHex || '#ffffff';
      atlasCtx.beginPath();
      atlasCtx.arc(hx, hy, 2.5, 0, Math.PI * 2);
      atlasCtx.fill();
    }

    // Magic Sea Turtles (glowing aqua dots)
    for (const t of mapData.turtles) {
      const [tx, ty] = toPx(t.x, t.z);
      if (tx < -8 || tx > W + 8 || ty < -8 || ty > H + 8) continue;
      atlasCtx.fillStyle = '#3cf7e2';
      atlasCtx.strokeStyle = '#07353d';
      atlasCtx.lineWidth = 1.2;
      atlasCtx.beginPath();
      atlasCtx.arc(tx, ty, 3.8, 0, Math.PI * 2);
      atlasCtx.fill();
      atlasCtx.stroke();
    }

    // Randomized Archipelago Island Gems!
    const selEntry = mapEntries[mapSelIdx];
    for (const isl of mapData.islands) {
      const [ix, iy] = toPx(isl.x, isl.z);
      if (ix < -18 || ix > W + 18 || iy < -18 || iy > H + 18) continue;
      const isSel = selEntry && selEntry.id === `isl-${isl.id}`;

      if (isSel) {
        atlasCtx.strokeStyle = '#ffe57a';
        atlasCtx.lineWidth = 2.2;
        atlasCtx.beginPath();
        atlasCtx.arc(ix, iy, 10 + pulse * 3.5, 0, Math.PI * 2);
        atlasCtx.stroke();
      }

      atlasCtx.fillStyle = isl.colorHex;
      atlasCtx.strokeStyle = isl.discovered ? '#ffffff' : 'rgba(8,14,28,0.88)';
      atlasCtx.lineWidth = isl.discovered ? 2.0 : 1.5;
      atlasCtx.beginPath();
      atlasCtx.arc(ix, iy, isSel ? 6.0 : 4.8, 0, Math.PI * 2);
      atlasCtx.fill();
      atlasCtx.stroke();

      if (isl.hasLagoon) {
        atlasCtx.fillStyle = '#52ecff';
        atlasCtx.beginPath();
        atlasCtx.arc(ix, iy, 1.9, 0, Math.PI * 2);
        atlasCtx.fill();
      }
      if (isl.hasCrown) {
        // Tiny cyan diamond above islands with Floating Sky-Crowns!
        atlasCtx.fillStyle = '#7afff4';
        atlasCtx.beginPath();
        atlasCtx.moveTo(ix, iy - 11);
        atlasCtx.lineTo(ix + 3, iy - 8);
        atlasCtx.lineTo(ix, iy - 5);
        atlasCtx.lineTo(ix - 3, iy - 8);
        atlasCtx.closePath();
        atlasCtx.fill();
      }
    }

    // Randomly Generated Continent Banner & Coastal Landing Marker
    {
      const [ccx, ccy] = toPx(mapData.continent.centerX, mapData.continent.centerZ);
      const [shx, shy] = toPx(mapData.continent.shoreX, mapData.continent.shoreZ);
      const isContSel = selEntry && selEntry.kind === 'continent';
      if (shx > -20 && shx < W + 20 && shy > -20 && shy < H + 20) {
        if (isContSel) {
          atlasCtx.strokeStyle = '#7affbe';
          atlasCtx.lineWidth = 2.2;
          atlasCtx.beginPath();
          atlasCtx.arc(shx, shy, 11 + pulse * 3.5, 0, Math.PI * 2);
          atlasCtx.stroke();
        }
        drawStar(atlasCtx, shx, shy, 4, 7.5, 3.2, '#62f2a0', '#0b3020');
      }
      const lx = Math.max(66, Math.min(W - 66, ccx));
      const ly = Math.max(24, Math.min(H - 18, ccy));
      if (ccx > -90 && ccx < W + 90 && ccy > -90 && ccy < H + 90) {
        drawMapLabel(atlasCtx, lx, ly, `🌍 ${mapData.continent.name}`, 'rgba(10, 28, 22, 0.84)', '#9fffe0');
      }
    }

    // Central Yggdrasil Island (0, 0) Golden Sanctuary Star & Permanent Label!
    {
      const isYggSel = selEntry && selEntry.kind === 'yggdrasil';
      if (y0x > -24 && y0x < W + 24 && y0y > -24 && y0y < H + 24) {
        atlasCtx.strokeStyle = `rgba(255, 224, 110, ${isYggSel ? 0.92 : 0.45})`;
        atlasCtx.lineWidth = isYggSel ? 2.4 : 1.5;
        atlasCtx.beginPath();
        atlasCtx.arc(y0x, y0y, (isYggSel ? 13 : 10) + pulse * 3.0, 0, Math.PI * 2);
        atlasCtx.stroke();
        drawStar(atlasCtx, y0x, y0y, 8, 9.5, 4.4, '#ffe166', '#5e3600');
        drawMapLabel(atlasCtx, y0x, y0y - 20, '✦ YGGDRASIL (0,0)', 'rgba(32, 22, 4, 0.86)', '#ffe88a');
      }
    }

    // Active Magic Waypoint Sky-Beacon & Trajectory Line
    const [plx, ply] = toPx(mapData.player.x, mapData.player.z);
    if (mapData.waypoint && mapData.waypoint.active) {
      const [wx, wy] = toPx(mapData.waypoint.x, mapData.waypoint.z);
      atlasCtx.save();
      atlasCtx.strokeStyle = 'rgba(255, 112, 232, 0.78)';
      atlasCtx.lineWidth = 2;
      atlasCtx.setLineDash([6, 5]);
      atlasCtx.beginPath();
      atlasCtx.moveTo(plx, ply);
      atlasCtx.lineTo(wx, wy);
      atlasCtx.stroke();
      atlasCtx.setLineDash([]);
      atlasCtx.restore();

      atlasCtx.strokeStyle = '#ff8cf0';
      atlasCtx.lineWidth = 2;
      atlasCtx.beginPath();
      atlasCtx.arc(wx, wy, 9 + pulse * 4, 0, Math.PI * 2);
      atlasCtx.stroke();
      drawStar(atlasCtx, wx, wy, 5, 8.5, 3.6, '#ff6de8', '#ffffff');
    }

    // Thematic Castles (Peppermint, Rainbow, Purple Sparkle Amethyst, Cocoa, Frost) on Full Atlas!
    if (Array.isArray(mapData.castles)) {
      mapData.castles.forEach((c, ci) => {
        const [cx2, cy2] = toPx(c.x, c.z);
        if (cx2 < -18 || cx2 > W + 18 || cy2 < -18 || cy2 > H + 18) return;
        const isSel = selEntry && selEntry.id === `castle-${ci}`;
        if (isSel) {
          atlasCtx.strokeStyle = '#ff9ef8';
          atlasCtx.lineWidth = 2.2;
          atlasCtx.beginPath();
          atlasCtx.arc(cx2, cy2, 10 + pulse * 3.5, 0, Math.PI * 2);
          atlasCtx.stroke();
        }
        drawCastleIcon(atlasCtx, cx2, cy2, isSel ? 6.2 : 5.0, c.colorHex);
      });
    }

    // Nuclear Power Plant & AI Data Center Facilities on Full Atlas!
    if (mapData.nuclearPlant && mapData.nuclearPlant.built) {
      const [nx, ny] = toPx(mapData.nuclearPlant.x, mapData.nuclearPlant.z);
      if (nx > -20 && nx < W + 20 && ny > -20 && ny < H + 20) {
        drawStar(atlasCtx, nx, ny, 3, 7.5, 3.2, '#4eff44', '#083308');
      }
    }
    if (mapData.dataCenter && mapData.dataCenter.built) {
      const [dx, dy] = toPx(mapData.dataCenter.x, mapData.dataCenter.z);
      if (dx > -20 && dx < W + 20 && dy > -20 && dy < H + 20) {
        drawStar(atlasCtx, dx, dy, 4, 7.5, 3.4, '#c854ff', '#1a0638');
      }
    }
    if (mapData.aiBoss && mapData.aiBoss.active) {
      const [bx, by] = toPx(mapData.aiBoss.x, mapData.aiBoss.z);
      if (bx > -24 && bx < W + 24 && by > -24 && by < H + 24) {
        atlasCtx.strokeStyle = '#ff54ea';
        atlasCtx.lineWidth = 2.6;
        atlasCtx.beginPath();
        atlasCtx.arc(bx, by, 13 + pulse * 5, 0, Math.PI * 2);
        atlasCtx.stroke();
        drawStar(atlasCtx, bx, by, 6, 10.5, 4.5, '#e048ff', '#4eff44');
        drawMapLabel(atlasCtx, bx, by - 20, '👑 AI UNICORN BOSS', 'rgba(38, 6, 48, 0.92)', '#ff94f6');
      }
    }

    // Active Selected Landmark Label Overlay (for islands, castles, facilities)
    if (selEntry && (selEntry.kind === 'island' || selEntry.kind === 'castle' || selEntry.kind === 'facility')) {
      const [sx, sy] = toPx(selEntry.x, selEntry.z);
      if (sx > -30 && sx < W + 30 && sy > -30 && sy < H + 30) {
        drawMapLabel(
          atlasCtx,
          Math.max(76, Math.min(W - 76, sx)),
          Math.max(22, sy - 18),
          selEntry.name,
          'rgba(12, 18, 38, 0.88)',
          selEntry.colorHex
        );
      }
    }

    // Player Directional Unicorn Chevron!
    drawPlayerChevron(atlasCtx, plx, ply, mapData.player.yaw, 9.0, mapData.player.ridingTurtle ? '#58ffe8' : '#ffffff');

    // Crisp Cardinal Rose Badge in Top-Left of Atlas
    atlasCtx.save();
    atlasCtx.fillStyle = 'rgba(8, 14, 30, 0.75)';
    atlasCtx.strokeStyle = 'rgba(255, 224, 130, 0.45)';
    atlasCtx.lineWidth = 1;
    atlasCtx.beginPath();
    atlasCtx.arc(26, 26, 17, 0, Math.PI * 2);
    atlasCtx.fill();
    atlasCtx.stroke();
    atlasCtx.fillStyle = '#ffe585';
    atlasCtx.font = '800 10px Inter, system-ui, sans-serif';
    atlasCtx.textAlign = 'center';
    atlasCtx.textBaseline = 'middle';
    atlasCtx.fillText('N', 26, 16);
    atlasCtx.fillStyle = '#9ec4eb';
    atlasCtx.font = '700 8px Inter, system-ui, sans-serif';
    atlasCtx.fillText('S', 26, 36);
    atlasCtx.fillText('W', 16, 26);
    atlasCtx.fillText('E', 36, 26);
    atlasCtx.restore();

    // Update header pills
    document.getElementById('map-seed-badge').textContent = `Seed #${mapData.worldSeed}`;
    document.getElementById('map-scale-badge').textContent = `±${Math.round(mapHalfSpan)}m`;
  }

  function renderMagicMapSidebar(scrollSelected = false) {
    const selCard = document.getElementById('map-selected-card');
    const listEl = document.getElementById('map-realm-list');
    const countEl = document.getElementById('map-island-count');
    if (!mapData || mapEntries.length === 0) return;

    const prevScroll = listEl.scrollTop;
    const idx = Math.max(0, Math.min(mapSelIdx, mapEntries.length - 1));
    mapSelIdx = idx;
    const sel = mapEntries[idx];
    const islCount = mapData.islands.length;
    countEl.textContent = `${islCount} Randomized Isles in view`;

    const bearing = compassBearing(sel.x - mapData.player.x, sel.z - mapData.player.z);
    const tags = [];
    if (sel.kind === 'yggdrasil') {
      tags.push(`<span class="map-tag gold">✦ Central Anchor (0, 0)</span>`);
      tags.push(`<span class="map-tag">${sel.archetype}</span>`);
    } else if (sel.kind === 'continent') {
      tags.push(`<span class="map-tag gold">🌍 Randomly Generated Continent</span>`);
      tags.push(`<span class="map-tag ${sel.discovered ? 'disc' : ''}">${sel.discovered ? '★ Explored' : 'Uncharted Coast'}</span>`);
    } else if (sel.kind === 'castle') {
      tags.push(`<span class="map-tag gold">🏰 Thematic Castle</span>`);
      tags.push(`<span class="map-tag">🍬 Magic Candies Inside</span>`);
    } else if (sel.kind === 'boss') {
      tags.push(`<span class="map-tag gold">👑 FINAL BOSS LIVE</span>`);
      tags.push(`<span class="map-tag">⚡ ${sel.subtitle}</span>`);
    } else if (sel.kind === 'facility') {
      tags.push(`<span class="map-tag disc">${sel.archetype}</span>`);
      tags.push(`<span class="map-tag gold">${sel.shape}</span>`);
    } else {
      tags.push(`<span class="map-tag">${sel.archetype}</span>`);
      tags.push(`<span class="map-tag gold">${sel.shape}</span>`);
      if (sel.hasLagoon) tags.push(`<span class="map-tag">💧 Lagoon</span>`);
      if (sel.hasCrown) tags.push(`<span class="map-tag">💎 Floating Sky-Crown</span>`);
      if (sel.discovered) tags.push(`<span class="map-tag disc">★ Discovered</span>`);
    }

    selCard.innerHTML = `
      <div class="map-sel-head">
        <div class="map-sel-title">${sel.name}</div>
        <span class="pill">${Math.round(sel.dist)}m ${bearing}</span>
      </div>
      <div class="muted">Coords (${Math.round(sel.x)}, ${Math.round(sel.z)}) • Peak ~${Math.round(sel.peak)}m • Double-click map to Warp anywhere</div>
      <div class="map-sel-tags">${tags.join('')}</div>
      <div class="map-sel-actions">
        <button id="btn-sel-waypoint" tabindex="-1" class="map-act-btn">★ Set Sky-Beacon [Enter]</button>
        <button id="btn-sel-warp" tabindex="-1" class="map-act-btn warp">🌈 Bifrost Warp [Space]</button>
      </div>
    `;

    document.getElementById('btn-sel-waypoint')?.addEventListener('click', () => {
      setWaypointAt(sel.x, sel.z);
    });
    document.getElementById('btn-sel-warp')?.addEventListener('click', () => {
      warpToCoords(sel.x, sel.z);
    });

    listEl.innerHTML = '';
    mapEntries.forEach((entry, i) => {
      const row = document.createElement('div');
      row.className = `realm-row${i === idx ? ' selected' : ''}`;
      const badge = entry.kind === 'yggdrasil'
        ? '✦'
        : entry.kind === 'castle'
          ? '🏰'
          : entry.kind === 'boss'
            ? '👑'
            : entry.kind === 'facility'
              ? '⚡'
              : entry.kind === 'continent'
                ? '🌍'
                : entry.discovered
                  ? '★'
                  : '';
      row.innerHTML = `
        <span class="realm-swatch" style="background:${entry.colorHex};box-shadow:0 0 7px ${entry.colorHex};"></span>
        <div class="realm-meta">
          <div class="realm-name">${badge ? badge + ' ' : ''}${entry.name}</div>
          <div class="realm-sub">${entry.subtitle}</div>
        </div>
        <span class="realm-dist">${Math.round(entry.dist)}m</span>
      `;
      row.addEventListener('click', () => {
        mapSelIdx = i;
        renderMagicMapSidebar(false);
        drawFullMagicMapCanvas();
      });
      row.addEventListener('dblclick', () => {
        warpToCoords(entry.x, entry.z);
      });
      listEl.appendChild(row);
    });

    listEl.scrollTop = prevScroll;
    if (scrollSelected) {
      const selRow = listEl.children[idx];
      if (selRow) {
        const top = selRow.offsetTop - listEl.offsetTop;
        const bot = top + selRow.offsetHeight;
        if (top < listEl.scrollTop) {
          listEl.scrollTop = top;
        } else if (bot > listEl.scrollTop + listEl.clientHeight) {
          listEl.scrollTop = bot - listEl.clientHeight;
        }
      }
    }
  }

  function setWaypointAt(wx, wz) {
    sound.unlock();
    wasm.set_magic_waypoint(wx, wz);
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
    miniDirtyTerrain = true;
    refreshMiniMap();
    if (mapOpen) {
      refreshFullMagicMap(true);
    }
  }

  function warpToCoords(wx, wz) {
    sound.unlock();
    wasm.bifrost_warp(wx, wz);
    setMapOpen(false);
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
    miniDirtyTerrain = true;
    refreshMiniMap();
    canvas.focus();
  }

  function setMapOpen(open) {
    mapOpen = open;
    if (open) {
      inspectorOpen = false;
      modalEl.classList.add('hidden');
      document.getElementById('more-keys-drawer')?.classList.add('hidden');
      document.getElementById('fairy-guide')?.classList.remove('drawer-hide');
      keyMask = 0;
      wasm.set_keys(0);
      wasm.trigger_action(28); // Notify Lumina Fairy Guide (Step 5)!
      // Open cleanly centered on Central Yggdrasil (0, 0) showing the whole Archipelago & Continent!
      mapCenterX = 0;
      mapCenterZ = 0;
      mapHalfSpan = 320;
      mapSelIdx = 0;
      mapDirtyTerrain = true;
      mapModalEl.classList.remove('hidden');
      refreshFullMagicMap(true);
    } else {
      mapModalEl.classList.add('hidden');
      mapHoverTip.classList.add('hidden');
      canvas.focus();
    }
  }

  function applyPerfProfile(p) {
    renderer.setPerfProfile(p);
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
  }

  window.__YGGDRASIL = {
    wasm,
    renderer,
    getHud: () => latestHud,
    getMapData: () => mapData || miniMapData,
    setMapOpen,
    setWaypoint: setWaypointAt,
    warpTo: warpToCoords,
    setPerfProfile: applyPerfProfile,
    triggerAction: (a) => {
      wasm.trigger_action(a);
      latestHud = readHudJson(wasm);
      updateHudDom(latestHud, fpsDisplay);
    },
    regenerateWorld: (seed) => {
      wasm.regenerate_world(seed >>> 0);
      latestHud = readHudJson(wasm);
      updateHudDom(latestHud, fpsDisplay);
      miniDirtyTerrain = true;
      refreshMiniMap();
      if (mapOpen) {
        mapCenterX = 0;
        mapCenterZ = 0;
        mapSelIdx = 0;
        refreshFullMagicMap(true);
      }
    },
    zoomCamera: (delta) => wasm.zoom_camera(delta),
    setHudVisible: (v) => {
      hudVisible = v;
      hudEl.classList.toggle('hidden', !hudVisible);
    },
    setInspectorOpen: (open) => {
      inspectorOpen = open;
      if (open) {
        mapOpen = false;
        mapModalEl.classList.add('hidden');
      }
      modalEl.classList.toggle('hidden', !inspectorOpen);
      if (open && latestHud) {
        inspectIdx = latestHud.activeIdx;
        renderGeneticsModal(latestHud, inspectIdx, selectFromInspector);
      }
    },
  };

  function selectFromInspector(idx) {
    wasm.trigger_action(100 + idx);
    inspectorOpen = false;
    modalEl.classList.add('hidden');
    canvas.focus();
  }

  function randomizeSeedWorld() {
    const freshSeed = ((Math.floor(Math.random() * 999999) + 1) ^ (Date.now() & 0xFFFF)) >>> 0;
    wasm.regenerate_world(freshSeed || 777);
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
    miniDirtyTerrain = true;
    refreshMiniMap();
    if (mapOpen) {
      mapCenterX = 0;
      mapCenterZ = 0;
      mapSelIdx = 0;
      refreshFullMagicMap(true);
    }
  }

  if (btnRandomize) {
    btnRandomize.addEventListener('click', () => {
      sound.unlock();
      randomizeSeedWorld();
      btnRandomize.blur();
      canvas.focus();
    });
  }

  if (btnMagicMap) {
    btnMagicMap.addEventListener('click', () => {
      sound.unlock();
      setMapOpen(!mapOpen);
      btnMagicMap.blur();
    });
  }

  if (btnBuildFacility) {
    btnBuildFacility.addEventListener('click', () => {
      sound.unlock();
      wasm.trigger_action(25);
      latestHud = readHudJson(wasm);
      updateHudDom(latestHud, fpsDisplay);
      miniDirtyTerrain = true;
      refreshMiniMap();
      btnBuildFacility.blur();
      canvas.focus();
    });
  }

  if (minimapWrap) {
    minimapWrap.addEventListener('click', () => {
      sound.unlock();
      setMapOpen(true);
    });
  }

  // Lumina Fairy Guide Buttons
  document.getElementById('btn-fairy-next')?.addEventListener('click', (e) => {
    sound.unlock();
    wasm.trigger_action(26);
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
    e.currentTarget.blur();
    canvas.focus();
  });
  document.getElementById('btn-fairy-close')?.addEventListener('click', (e) => {
    wasm.trigger_action(27);
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
    e.currentTarget.blur();
    canvas.focus();
  });
  document.getElementById('btn-fairy-restore')?.addEventListener('click', (e) => {
    sound.unlock();
    wasm.trigger_action(27);
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
    e.currentTarget.blur();
    canvas.focus();
  });

  // Chromebook / Graphics Speed Pill & Drawer Options
  document.getElementById('btn-perf-mode')?.addEventListener('click', (e) => {
    applyPerfProfile((renderer.perfProfile + 1) % 3);
    e.currentTarget.blur();
    canvas.focus();
  });
  document.querySelectorAll('.perf-opt').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const p = parseInt(btn.getAttribute('data-perf') || '1', 10);
      applyPerfProfile(p);
      e.currentTarget.blur();
      canvas.focus();
    });
  });

  // Simplified Bottom Action Dock & Expandable More Powers Drawer
  const moreDrawer = document.getElementById('more-keys-drawer');
  const setDrawerOpen = (open) => {
    moreDrawer?.classList.toggle('hidden', !open);
    document.getElementById('fairy-guide')?.classList.toggle('drawer-hide', open);
  };
  document.getElementById('btn-more-keys')?.addEventListener('click', (e) => {
    sound.unlock();
    const nextOpen = moreDrawer?.classList.contains('hidden');
    setDrawerOpen(!!nextOpen);
    e.currentTarget.blur();
    canvas.focus();
  });
  document.getElementById('btn-more-close')?.addEventListener('click', (e) => {
    setDrawerOpen(false);
    e.currentTarget.blur();
    canvas.focus();
  });

  document.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      sound.unlock();
      const act = btn.getAttribute('data-act');
      if (act === 'jump') {
        keyMask |= (1 << 5);
        wasm.set_keys(keyMask);
        setTimeout(() => {
          keyMask &= ~(1 << 5);
          wasm.set_keys(keyMask);
        }, 160);
      } else if (act === 'map') {
        setMapOpen(!mapOpen);
      } else if (act === 'genetics') {
        inspectorOpen = !inspectorOpen;
        modalEl.classList.toggle('hidden', !inspectorOpen);
        setDrawerOpen(false);
        if (inspectorOpen && latestHud) {
          inspectIdx = latestHud.activeIdx;
          renderGeneticsModal(latestHud, inspectIdx, selectFromInspector);
        }
      } else if (act === 'seed') {
        randomizeSeedWorld();
      } else if (act === 'mute') {
        sound.toggleMute();
      } else if (act === 'hud') {
        hudVisible = !hudVisible;
        hudEl.classList.toggle('hidden', !hudVisible);
      } else {
        const num = parseInt(act || '0', 10);
        if (num > 0) {
          wasm.trigger_action(num);
          latestHud = readHudJson(wasm);
          updateHudDom(latestHud, fpsDisplay);
        }
      }
      e.currentTarget.blur();
      canvas.focus();
    });
  });

  // Magic World Atlas Toolbar Buttons
  document.getElementById('btn-map-close')?.addEventListener('click', () => setMapOpen(false));
  document.getElementById('btn-map-reroll')?.addEventListener('click', (e) => {
    sound.unlock();
    randomizeSeedWorld();
    e.currentTarget.blur();
  });
  document.getElementById('btn-map-ygg')?.addEventListener('click', (e) => {
    mapCenterX = 0;
    mapCenterZ = 0;
    mapSelIdx = 0;
    refreshFullMagicMap(true);
    e.currentTarget.blur();
  });
  document.getElementById('btn-map-player')?.addEventListener('click', (e) => {
    if (latestHud) {
      mapCenterX = latestHud.posX ?? 0;
      mapCenterZ = latestHud.posZ ?? 31;
      refreshFullMagicMap(true);
    }
    e.currentTarget.blur();
  });
  document.getElementById('btn-map-zin')?.addEventListener('click', (e) => {
    mapHalfSpan = Math.max(95, mapHalfSpan * 0.78);
    refreshFullMagicMap(true);
    e.currentTarget.blur();
  });
  document.getElementById('btn-map-zout')?.addEventListener('click', (e) => {
    mapHalfSpan = Math.min(720, mapHalfSpan * 1.28);
    refreshFullMagicMap(true);
    e.currentTarget.blur();
  });
  document.getElementById('btn-map-clear-wp')?.addEventListener('click', (e) => {
    wasm.clear_magic_waypoint();
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
    refreshMiniMap();
    refreshFullMagicMap(true);
    e.currentTarget.blur();
  });

  // Interactive Pointer Pan, Hover, Click-Waypoint & Double-Click Bifrost Warp on Magic Map Canvas!
  function mapCanvasEventToWorld(e) {
    const rect = mapCanvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const nz = (e.clientY - rect.top) / rect.height;
    return [
      mapCenterX - mapHalfSpan + nx * (2 * mapHalfSpan),
      mapCenterZ - mapHalfSpan + nz * (2 * mapHalfSpan),
    ];
  }

  function findNearestMapEntry(wx, wz) {
    let bestIdx = -1;
    let bestD = mapHalfSpan * 0.085;
    for (let i = 0; i < mapEntries.length; i++) {
      const d = Math.hypot(mapEntries[i].x - wx, mapEntries[i].z - wz);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  mapCanvas.addEventListener('wheel', (e) => {
    if (!mapOpen) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.18 : 0.84;
    mapHalfSpan = Math.max(95, Math.min(720, mapHalfSpan * factor));
    refreshFullMagicMap(true);
  }, { passive: false });

  mapCanvas.addEventListener('pointerdown', (e) => {
    if (!mapOpen) return;
    mapDragging = true;
    mapDragMoved = false;
    mapDragStartX = e.clientX;
    mapDragStartY = e.clientY;
    mapDragOriginCX = mapCenterX;
    mapDragOriginCZ = mapCenterZ;
    mapCanvas.setPointerCapture?.(e.pointerId);
  });

  mapCanvas.addEventListener('pointermove', (e) => {
    if (!mapOpen || !mapData) return;
    if (mapDragging) {
      const dx = e.clientX - mapDragStartX;
      const dy = e.clientY - mapDragStartY;
      if (Math.hypot(dx, dy) > 4) {
        mapDragMoved = true;
        const rect = mapCanvas.getBoundingClientRect();
        const mPerPx = (2 * mapHalfSpan) / rect.width;
        mapCenterX = mapDragOriginCX - dx * mPerPx;
        mapCenterZ = mapDragOriginCZ - dy * mPerPx;
        mapDirtyTerrain = true;
      }
      return;
    }
    const [wx, wz] = mapCanvasEventToWorld(e);
    const hit = findNearestMapEntry(wx, wz);
    if (hit >= 0) {
      const ent = mapEntries[hit];
      mapHoverTip.textContent = `${ent.name} (${ent.shape}) • Click to select • Double-click to Bifrost Warp`;
    } else {
      mapHoverTip.textContent = `Coords (${Math.round(wx)}, ${Math.round(wz)}) • Click to pin Sky-Beacon • Double-click to Warp`;
    }
    mapHoverTip.classList.remove('hidden');
  });

  mapCanvas.addEventListener('pointerleave', () => {
    mapHoverTip.classList.add('hidden');
  });

  mapCanvas.addEventListener('pointerup', (e) => {
    if (!mapOpen) return;
    const wasDrag = mapDragMoved;
    mapDragging = false;
    if (wasDrag) {
      refreshFullMagicMap(true);
      return;
    }
    const [wx, wz] = mapCanvasEventToWorld(e);
    const hit = findNearestMapEntry(wx, wz);
    if (hit >= 0) {
      mapSelIdx = hit;
      renderMagicMapSidebar();
      drawFullMagicMapCanvas();
    } else {
      setWaypointAt(wx, wz);
    }
  });

  mapCanvas.addEventListener('dblclick', (e) => {
    if (!mapOpen) return;
    const [wx, wz] = mapCanvasEventToWorld(e);
    const hit = findNearestMapEntry(wx, wz);
    if (hit >= 0) {
      warpToCoords(mapEntries[hit].x, mapEntries[hit].z);
    } else {
      warpToCoords(wx, wz);
    }
  });

  // Smooth Mouse Wheel / Trackpad Scroll-to-Zoom for 3D Viewport Exploration!
  canvas.addEventListener('wheel', (e) => {
    if (inspectorOpen || mapOpen) return;
    e.preventDefault();
    sound.unlock();
    const norm = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) / 48, 3.2);
    wasm.zoom_camera(norm);
  }, { passive: false });

  // Optional Pointer Drag Orbit (works alongside 100% keyboard Q/E/R/Z!)
  canvas.addEventListener('pointerdown', (e) => {
    if (inspectorOpen || mapOpen) return;
    sound.unlock();
    dragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.focus();
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging || inspectorOpen || mapOpen) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    wasm.orbit_camera(dx, dy);
  });
  window.addEventListener('pointerup', () => {
    dragging = false;
  });

  // 100% Keyboard Control Handler
  window.addEventListener('keydown', (e) => {
    sound.unlock();
    const code = e.code;

    if (
      code === 'Space' || code === 'Tab' ||
      code.startsWith('Arrow') || code === 'KeyG' || code === 'KeyH' || code === 'KeyM'
    ) {
      e.preventDefault();
    }

    // Magic World Atlas Toggle (M key, or Esc when open)
    if ((code === 'KeyM' && !e.repeat) || (code === 'Escape' && mapOpen)) {
      setMapOpen(!mapOpen);
      return;
    }

    // Keyboard navigation inside the Magic World Atlas!
    if (mapOpen) {
      const count = mapEntries.length || 1;
      if (code === 'ArrowDown' || code === 'KeyS') {
        mapSelIdx = (mapSelIdx + 1) % count;
        renderMagicMapSidebar(true);
        drawFullMagicMapCanvas();
      } else if (code === 'ArrowUp' || code === 'KeyW') {
        mapSelIdx = (mapSelIdx + count - 1) % count;
        renderMagicMapSidebar(true);
        drawFullMagicMapCanvas();
      } else if (code === 'Enter' && !e.repeat) {
        const sel = mapEntries[mapSelIdx];
        if (sel) setWaypointAt(sel.x, sel.z);
      } else if (code === 'Space' && !e.repeat) {
        const sel = mapEntries[mapSelIdx];
        if (sel) warpToCoords(sel.x, sel.z);
      } else if (code === 'Home' || code === 'KeyP') {
        mapCenterX = 0;
        mapCenterZ = 0;
        mapSelIdx = 0;
        refreshFullMagicMap(true);
      } else if (code === 'KeyC' && latestHud) {
        mapCenterX = latestHud.posX ?? 0;
        mapCenterZ = latestHud.posZ ?? 31;
        refreshFullMagicMap(true);
      } else if (code === 'Equal' || code === 'BracketRight') {
        mapHalfSpan = Math.max(95, mapHalfSpan * 0.80);
        refreshFullMagicMap(true);
      } else if (code === 'Minus' || code === 'BracketLeft') {
        mapHalfSpan = Math.min(720, mapHalfSpan * 1.25);
        refreshFullMagicMap(true);
      } else if (code === 'Delete' || code === 'Backspace') {
        wasm.clear_magic_waypoint();
        latestHud = readHudJson(wasm);
        updateHudDom(latestHud, fpsDisplay);
        refreshMiniMap();
        refreshFullMagicMap(true);
      } else if (code === 'KeyN' && !e.repeat) {
        randomizeSeedWorld();
      }
      return;
    }

    if ((code === 'KeyG' && !e.repeat) || (code === 'Escape' && inspectorOpen)) {
      inspectorOpen = !inspectorOpen;
      modalEl.classList.toggle('hidden', !inspectorOpen);
      if (inspectorOpen && latestHud) {
        inspectIdx = latestHud.activeIdx;
        keyMask = 0;
        wasm.set_keys(0);
        renderGeneticsModal(latestHud, inspectIdx, selectFromInspector);
      }
      return;
    }

    if (inspectorOpen) {
      const count = latestHud ? latestHud.herd.length : 1;
      if (code === 'ArrowDown' || code === 'KeyS') {
        inspectIdx = (inspectIdx + 1) % count;
        renderGeneticsModal(latestHud, inspectIdx, selectFromInspector);
      } else if (code === 'ArrowUp' || code === 'KeyW') {
        inspectIdx = (inspectIdx + count - 1) % count;
        renderGeneticsModal(latestHud, inspectIdx, selectFromInspector);
      } else if (code === 'Enter' || code === 'Space') {
        selectFromInspector(inspectIdx);
      }
      return;
    }

    if (code === 'KeyH' && !e.repeat) {
      hudVisible = !hudVisible;
      hudEl.classList.toggle('hidden', !hudVisible);
      return;
    }
    if (code === 'Digit0' && !e.repeat) {
      sound.toggleMute();
      return;
    }

    if (code === 'KeyN' && !e.repeat) {
      randomizeSeedWorld();
      return;
    }

    if ((code === 'Slash' || code === 'F1') && !e.repeat) {
      e.preventDefault();
      wasm.trigger_action(26); // Advance/show Lumina Fairy Guide tip!
      latestHud = readHudJson(wasm);
      updateHudDom(latestHud, fpsDisplay);
      return;
    }

    if (KEY_BITS[code]) {
      keyMask |= KEY_BITS[code];
      wasm.set_keys(keyMask);
    }

    if (!e.repeat && ACTION_KEYS[code]) {
      wasm.trigger_action(ACTION_KEYS[code]);
      latestHud = readHudJson(wasm);
      updateHudDom(latestHud, fpsDisplay);
    }
  });

  window.addEventListener('keyup', (e) => {
    const bit = KEY_BITS[e.code];
    if (bit) {
      keyMask &= ~bit;
      wasm.set_keys(keyMask);
    }
  });

  window.addEventListener('blur', () => {
    keyMask = 0;
    dragging = false;
    mapDragging = false;
    wasm.set_keys(0);
  });

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  fillEl.style.width = '100%';
  setTimeout(() => overlayEl.classList.add('done'), 180);
  canvas.focus();

  let lastT = performance.now();
  let hudAccum = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;

  function frame(now) {
    const dt = Math.min((now - lastT) * 0.001, 0.05);
    lastT = now;

    wasm.tick(dt);
    renderer.render();

    const evLen = wasm.audio_events_len();
    if (evLen > 0) {
      const evs = new Uint32Array(wasm.memory.buffer, wasm.audio_events_ptr(), evLen);
      for (let i = 0; i < evLen; i++) {
        sound.playEvent(evs[i]);
      }
      wasm.clear_audio_events();
    }

    const globals = new Float32Array(wasm.memory.buffer, wasm.globals_ptr(), wasm.globals_len());
    sound.updateAmbience(globals[79], globals[67], globals[93] || 0, globals[95] || 0);

    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 0.5) {
      fpsDisplay = Math.round(fpsFrames / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
    }

    hudAccum += dt;
    if (hudAccum >= 0.08) {
      hudAccum = 0;
      latestHud = readHudJson(wasm);
      updateHudDom(latestHud, fpsDisplay);
      if (inspectorOpen) {
        renderGeneticsModal(latestHud, inspectIdx, selectFromInspector);
      }
    }

    // Live Arcane Mini-Map refresh (~2.5 Hz, <0.8ms in Rust WASM!)
    miniAccum += dt;
    if (hudVisible && !mapOpen && (miniDirtyTerrain || miniAccum >= 0.40)) {
      miniAccum = 0;
      refreshMiniMap();
    }

    // Live Magic World Atlas animation & wave/pan updates
    if (mapOpen) {
      atlasAccum += dt;
      if (mapDirtyTerrain) {
        atlasAccum = 0;
        refreshFullMagicMap(true, true);
      } else if (atlasAccum >= 0.45) {
        atlasAccum = 0;
        refreshFullMagicMap(true, false);
      } else {
        drawFullMagicMapCanvas();
      }
    }

    requestAnimationFrame(frame);
  }

  latestHud = readHudJson(wasm);
  updateHudDom(latestHud, 60);
  refreshMiniMap();
  requestAnimationFrame(frame);
}

function compassBearing(dx, dz) {
  const ang = Math.atan2(dx, -dz);
  const idx = Math.floor(((ang + Math.PI * 2 + Math.PI / 8) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][idx];
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR, fill, stroke) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCastleIcon(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color || '#ff52a8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  // Crisp mini battlement turret silhouette
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + r * 0.85);
  ctx.lineTo(cx - r, cy - r * 0.55);
  ctx.lineTo(cx - r * 0.52, cy - r * 0.55);
  ctx.lineTo(cx - r * 0.52, cy - r * 0.15);
  ctx.lineTo(cx - r * 0.22, cy - r * 0.15);
  ctx.lineTo(cx - r * 0.22, cy - r * 0.85);
  ctx.lineTo(cx + r * 0.22, cy - r * 0.85);
  ctx.lineTo(cx + r * 0.22, cy - r * 0.15);
  ctx.lineTo(cx + r * 0.52, cy - r * 0.15);
  ctx.lineTo(cx + r * 0.52, cy - r * 0.55);
  ctx.lineTo(cx + r, cy - r * 0.55);
  ctx.lineTo(cx + r, cy + r * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawPlayerChevron(ctx, x, y, yaw, size, fill) {
  // World yaw: sin(yaw) = +X (right), cos(yaw) = +Z (down on map)
  const heading = Math.atan2(Math.cos(yaw), Math.sin(yaw));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#071124';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.72, -size * 0.66);
  ctx.lineTo(-size * 0.34, 0);
  ctx.lineTo(-size * 0.72, size * 0.66);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMapLabel(ctx, x, y, text, bg, fg) {
  ctx.save();
  ctx.font = '700 10.5px Inter, system-ui, sans-serif';
  const w = ctx.measureText(text).width + 12;
  const h = 18;
  const rx = x - w * 0.5;
  const ry = y - h * 0.5;
  ctx.fillStyle = bg;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(rx, ry, w, h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

function readHudJson(wasm) {
  const ptr = wasm.hud_json_ptr();
  const len = wasm.hud_json_len();
  const bytes = new Uint8Array(wasm.memory.buffer, ptr, len);
  return JSON.parse(decoder.decode(bytes));
}

function updateHudDom(hud, fps = 60) {
  if (!hud || !hud.herd || !hud.herd[hud.activeIdx]) return;
  const u = hud.herd[hud.activeIdx];

  document.getElementById('hud-coat-dot').style.background = u.coatHex;
  document.getElementById('hud-name').textContent = u.name;
  document.getElementById('hud-gen').textContent = `Gen ${u.gen}${u.adult ? '' : ' Foal'}`;
  document.getElementById('hud-traits').textContent = `${u.horn} • ${u.wings} • ${u.mane}`;

  document.getElementById('bar-energy').style.width = `${hud.energy}%`;
  document.getElementById('val-energy').textContent = `${hud.energy}`;
  document.getElementById('bar-stamina').style.width = `${hud.stamina}%`;
  document.getElementById('val-stamina').textContent = `${hud.stamina}`;
  document.getElementById('bar-magic').style.width = `${hud.magic}%`;
  document.getElementById('val-magic').textContent = `${hud.magic}`;

  document.getElementById('hud-buffs').textContent = u.buffs;
  const s = u.shares;
  document.getElementById('dseg-cocoa').style.width = `${Math.round(s[0] * 100)}%`;
  document.getElementById('dseg-cereal').style.width = `${Math.round(s[1] * 100)}%`;
  document.getElementById('dseg-moss').style.width = `${Math.round(s[2] * 100)}%`;
  document.getElementById('dseg-apple').style.width = `${Math.round(s[3] * 100)}%`;
  document.getElementById('dseg-kelp').style.width = `${Math.round(s[4] * 100)}%`;

  document.getElementById('hud-theme').textContent = hud.region || hud.worldTheme;
  document.getElementById('hud-seed').textContent = `${hud.worldSeed}`;
  const biomeEl = document.getElementById('hud-biome');
  if (biomeEl) biomeEl.textContent = hud.biome;
  const compassEl = document.getElementById('hud-compass');
  if (compassEl) {
    compassEl.textContent = hud.compass || '';
  }
  const exploreEl = document.getElementById('hud-explore');
  if (exploreEl) {
    const contTag = hud.continentFound ? '★ Continent Found' : `${hud.islandsFound || 0} Isles`;
    exploreEl.textContent = `X:${hud.posX ?? 0} Z:${hud.posZ ?? 0} • ${contTag}`;
  }
  const altEl = document.getElementById('hud-alt');
  if (altEl) altEl.textContent = `${hud.altitude.toFixed(1)}m • ${hud.zoomDist.toFixed(0)}m zoom`;
  const lightEl = document.getElementById('hud-light');
  if (lightEl) lightEl.textContent = hud.lighting;
  const camEl = document.getElementById('hud-cam');
  if (camEl) camEl.textContent = hud.camera;
  const waveEl = document.getElementById('hud-wave');
  if (waveEl) {
    waveEl.textContent = hud.tsunamiActive
      ? `⚠ 7m MEGA-TSUNAMI!`
      : hud.surgeActive
        ? `SURGE (${Math.round(hud.surgeRadius)}m)!`
        : `Next wave in ${hud.waveCooldown}s`;
  }
  const weatherEl = document.getElementById('hud-weather');
  if (weatherEl) {
    weatherEl.textContent = hud.tsunamiActive ? `${hud.weather} • TSUNAMI!` : hud.weather;
    weatherEl.classList.toggle('alert-text', !!hud.tsunamiActive || hud.stormIntensity > 0.65);
  }
  const buildEl = document.getElementById('hud-build');
  if (buildEl) {
    const matName = hud.buildMat || 'Cocoa Concrete';
    const curStock = matName.includes('Uranium')
      ? (hud.stockUranium ?? 0)
      : matName.includes('AI')
        ? (hud.stockSilicon ?? 0)
        : matName.includes('Rainbow')
          ? (hud.stockRainbow ?? 0)
          : matName.includes('Meta')
            ? (hud.stockMetal ?? 0)
            : (hud.stockConcrete ?? 0);
    buildEl.textContent = `${matName} (${curStock})`;
  }
  const candyEl = document.getElementById('hud-candy');
  if (candyEl) {
    candyEl.textContent = `${hud.candiesCollected ?? 0} 🍬 • ☢️${hud.stockUranium ?? 0} • 🖥️${hud.stockSilicon ?? 0}`;
  }
  const facBtn = document.getElementById('btn-build-facility');
  if (facBtn) {
    const ns = hud.nuclearStage ?? 0;
    const ds = hud.datacenterStage ?? 0;
    const canNuke = ns < 3 && (hud.stockUranium ?? 0) >= 4;
    const canDc = ds < 3 && (hud.stockSilicon ?? 0) >= 4;
    if (hud.bossActive) {
      facBtn.textContent = `👑 BOSS LIVE! P${hud.bossPhase}/3`;
      facBtn.classList.add('boss-ready');
    } else if (ns >= 3 && ds >= 3) {
      facBtn.textContent = (hud.bossDefeated ?? 0) > 0 ? `👑 Rematch AI Boss [I]` : `👑 Wake AI Boss! [I]`;
      facBtn.classList.add('boss-ready');
    } else if (canNuke) {
      facBtn.textContent = `☢️ Build Nuclear ${ns + 1}/3 [I]`;
      facBtn.classList.add('boss-ready');
    } else if (canDc) {
      facBtn.textContent = `🖥️ Build AI Ctr ${ds + 1}/3 [I]`;
      facBtn.classList.add('boss-ready');
    } else {
      facBtn.textContent = `☢️ ${ns}/3 • 🖥️ ${ds}/3 [I]`;
      facBtn.classList.remove('boss-ready');
    }
  }
  const bossHud = document.getElementById('boss-hud');
  const bannerEl = document.getElementById('banner');
  if (bossHud) {
    const active = !!hud.bossActive;
    bossHud.classList.toggle('hidden', !active);
    bannerEl?.classList.toggle('boss-offset', active);
    if (active) {
      const pct = Math.max(0, Math.min(100, ((hud.bossHp ?? 0) / Math.max(1, hud.bossMaxHp ?? 1000)) * 100));
      document.getElementById('boss-hp-fill').style.width = `${pct}%`;
      document.getElementById('boss-hp-text').textContent = `${hud.bossHp ?? 0} / ${hud.bossMaxHp ?? 1000} HP`;
      document.getElementById('boss-phase-pill').textContent = `PHASE ${hud.bossPhase ?? 1}/3`;
      document.getElementById('boss-attack-hint').textContent = `${hud.bossAttack || ''} • [4] Horn Beam • [6→5] ☢️ Uranium Bomb • [Y] Spire • [V/9] Wave`;
    }
  }

  // Lumina Tutorial Fairy Guide Speech Bubble
  const fairyBox = document.getElementById('fairy-guide');
  const fairyRestore = document.getElementById('btn-fairy-restore');
  if (fairyBox && fairyRestore) {
    const fVis = hud.fairyVisible !== false;
    fairyBox.classList.toggle('hidden', !fVis);
    fairyRestore.classList.toggle('hidden', fVis);
    const step = hud.fairyStep ?? 1;
    const total = hud.fairyTotal ?? 7;
    document.getElementById('fairy-step-pill').textContent = step > total ? '✨ Master' : `Step ${step}/${total}`;
    document.getElementById('fairy-title').textContent = hud.fairyTitle || "Hi! I'm Lumina!";
    document.getElementById('fairy-msg').textContent = hud.fairyMsg || '';
    document.getElementById('fairy-hint').textContent = hud.fairyHint || '';
  }

  // Chromebook / Graphics Speed indicator
  const prof = hud.perfProfile ?? 1;
  const perfBtn = document.getElementById('btn-perf-mode');
  if (perfBtn) {
    perfBtn.textContent = PERF_LABELS[prof] || '✨ Balanced';
  }
  document.querySelectorAll('.perf-opt').forEach((el) => {
    el.classList.toggle('active', parseInt(el.getAttribute('data-perf') || '-1', 10) === prof);
  });

  const surfEl = document.getElementById('hud-surf');
  if (surfEl) {
    surfEl.textContent = hud.ridingTurtle
      ? `Surfing ${hud.surfSpeed.toFixed(1)} m/s!`
      : `Ready [8/J]`;
    surfEl.classList.toggle('rainbow-text', !!hud.ridingTurtle);
  }
  const sculptEl = document.getElementById('hud-sculpt');
  if (sculptEl) sculptEl.textContent = `${hud.blocksBuilt} built • ${hud.dugVoxels} dug`;
  const herdEl = document.getElementById('hud-herd');
  if (herdEl) herdEl.textContent = `${hud.herdCount} Unicorns (${hud.totalBred} bred)`;
  const fpsEl = document.getElementById('hud-fps');
  if (fpsEl) fpsEl.textContent = `${fps} FPS`;
  const trisEl = document.getElementById('hud-tris');
  if (trisEl) trisEl.textContent = `${Math.round(hud.worldTris / 1000)}k tris • Rust WASM`;

  const bannerEl2 = document.getElementById('banner');
  if (hud.bannerTimer > 0.05 && hud.banner) {
    bannerEl2.textContent = hud.banner;
    bannerEl2.classList.add('show');
  } else {
    bannerEl2.classList.remove('show');
  }

  const promptEl = document.getElementById('context-prompt');
  const hints = [];
  if (hud.ridingTurtle) {
    hints.push(`Magic Turtle Surf: [WASD] Carve Waves • [Shift] Turbo • [Space] Wave-Launch • [M] Magic Map • [8/J] Dismount`);
  } else {
    if (hud.foodDist < 4.5 && hud.nearestFood) {
      hints.push(`Press [F] to eat ${hud.nearestFood}`);
    }
    if (hud.partnerDist < 8.4 && hud.nearestPartner && u.adult) {
      hints.push(`Press [B] to court & breed with ${hud.nearestPartner}`);
    }
    if (hud.tsunamiActive) {
      hints.push(`⚠ MEGA-TSUNAMI! Press [8/J] to Surf or [7] to Stamp Seawall!`);
    }
  }
  if (hints.length > 0) {
    promptEl.textContent = hints.join('   •   ');
    promptEl.classList.add('show');
  } else {
    promptEl.classList.remove('show');
  }
}

function renderGeneticsModal(hud, selectedIdx, onSelect) {
  const listEl = document.getElementById('herd-list');
  const detailEl = document.getElementById('genome-detail');
  document.getElementById('gen-summary-badge').textContent = `${hud.herdCount} Unicorns • ${hud.totalBred} Foals Bred`;

  const idx = Math.max(0, Math.min(selectedIdx, hud.herd.length - 1));
  listEl.innerHTML = '';
  hud.herd.forEach((h, i) => {
    const row = document.createElement('div');
    row.className = `herd-row${i === idx ? ' selected' : ''}${i === hud.activeIdx ? ' active-player' : ''}`;
    row.innerHTML = `
      <span class="coat-dot" style="width:18px;height:18px;background:${h.coatHex};box-shadow:0 0 8px ${h.hornHex};"></span>
      <div>
        <div><b>${h.name}</b> <span class="muted">Gen ${h.gen}${h.adult ? '' : ' • Foal'}</span></div>
        <div class="muted">${h.horn} • ${h.favDiet}</div>
      </div>
    `;
    row.onclick = () => onSelect(i);
    listEl.appendChild(row);
    if (i === idx) row.scrollIntoView({ block: 'nearest' });
  });

  const u = hud.herd[idx];
  const pct = (v) => `${Math.round(v * 100)}%`;
  detailEl.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px;">
      <span class="coat-dot" style="width:34px;height:34px;background:${u.coatHex};box-shadow:0 0 18px ${u.hornHex};"></span>
      <div>
        <h3 style="font-size:1.1rem;">${u.name} <span class="pill">Gen ${u.gen}</span></h3>
        <div class="muted">Lineage: ${u.parents} • Status: ${u.aiState}</div>
      </div>
    </div>
    <div class="genome-grid">
      <div class="trait-box"><span>Diploid Coat Locus</span><b>${u.coatLabel}</b></div>
      <div class="trait-box"><span>Pattern &amp; Sheen</span><b>${u.pattern} • ${u.sheen}</b></div>
      <div class="trait-box"><span>Horn Morphology</span><b>${u.horn}</b></div>
      <div class="trait-box"><span>Wing Genes</span><b>${u.wings}</b></div>
      <div class="trait-box"><span>Mane Expression</span><b>${u.mane}</b></div>
      <div class="trait-box"><span>Dietary Affinity</span><b>Favors ${u.favDiet} (Now: ${u.domDiet})</b></div>
      <div class="trait-box"><span>Athletic Multipliers</span><b>Spd ${u.speed.toFixed(2)}× • Jump ${u.jump.toFixed(2)}× • Stam ${u.staminaMult.toFixed(2)}×</b></div>
      <div class="trait-box"><span>Active Diet Composition</span><b>Cocoa ${pct(u.shares[0])} • Cereal ${pct(u.shares[1])} • Moss ${pct(u.shares[2])} • Apple ${pct(u.shares[3])} • Kelp ${pct(u.shares[4])}</b></div>
    </div>
    <div class="genotype-code">Diploid Alleles: ${u.genotype}</div>
    ${u.mutation ? `<div class="mutation-callout">★ Rare Mutation: ${u.mutation}</div>` : ''}
  `;
}

boot().catch((err) => {
  const statusEl = document.getElementById('loading-status');
  if (statusEl) {
    statusEl.textContent = `Startup error: ${err.message}`;
    statusEl.style.color = '#ff8a9e';
  }
  console.error(err);
});
