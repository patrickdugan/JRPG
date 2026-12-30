// Main browser bootstrap: Loads Rust WebAssembly (`unicorn_yggdrasil.wasm`),
// binds 100% keyboard controls + Scroll-to-Zoom + Drag-Orbit + Minecraft Poop-to-Build Concrete/Meta-Metal/Rainbow Bricks,
// Magic Sea Turtle Wave Surfing, Storms & Lightning, 7m Mega-Tsunamis, Hoof Digging, Water Physics, and 7-Theme Randomizer.

import { PhotorealisticVoxelRenderer } from './renderer.js?v=9';
import { Soundscape } from './audio.js?v=9';

const KEY_BITS = {
  KeyW: 1 << 0, ArrowUp: 1 << 0,
  KeyS: 1 << 1, ArrowDown: 1 << 1,
  KeyA: 1 << 2, ArrowLeft: 1 << 2,
  KeyD: 1 << 3, ArrowRight: 1 << 3,
  ShiftLeft: 1 << 4, ShiftRight: 1 << 4,
  Space: 1 << 5,
  KeyQ: 1 << 6,
  KeyE: 1 << 7,
  KeyR: 1 << 8, KeyI: 1 << 8,
  KeyZ: 1 << 9,
};

const ACTION_KEYS = {
  KeyF: 1, Enter: 1,           // Eat Cocoa Puffs / Rainbow Cereal / Forest forage (restocks Concrete/Metal/Rainbow bricks!)
  Digit1: 2,                   // Scatter Cocoa Puffs
  Digit2: 3,                   // Scatter Rainbow Cereal
  Digit3: 4,                   // Harmonic Herd Call
  Digit4: 5,                   // Horn Magic Burst
  KeyB: 6,                     // Court & Breed Diploid Foal
  Tab: 7,                      // Switch Active Unicorn
  KeyV: 8,                     // Summon Rainbow Wave Surge
  KeyT: 9,                     // Cycle Photorealistic Lighting Preset
  KeyC: 10,                    // Cycle Camera Mode
  KeyX: 11,                    // Hoof Dig crater / trench / breach mountain lakes & dams!
  KeyU: 12,                    // Summon Pressurized Flowing Rainbow Water Spring!
  KeyY: 13,                    // Hoof Stomp -> Raise Sculpted Crystal-Root Spire!
  KeyO: 14,                    // Diet-Infused Flora / Cocoa / Cereal Bloom!
  Equal: 16, BracketRight: 16, // Keyboard Zoom In
  Minus: 17, BracketLeft: 17,  // Keyboard Zoom Out
  KeyP: 18, Home: 18,          // Re-Center Camera Directly Behind Player Unicorn!
  Digit5: 19, KeyK: 19,        // Poop-to-Build Minecraft 1m Block (Cocoa Concrete / Meta-Metal / Rainbow-Puff Brick)!
  Digit6: 20,                  // Cycle Poop-Build Material
  Digit7: 21,                  // Stamp Minecraft Blueprint (Seawall / Arch Bridge / Beacon Watchtower)!
  Digit8: 22, KeyJ: 22,        // Mount / Summon / Dismount Magic Sea Turtle Surfboard!
  Digit9: 23,                  // Trigger Colossal 7m Rainbow Mega-Tsunami!
  KeyL: 24,                    // Cycle Weather (Clear -> Rainbow Squall -> Electric Rainbow Storm)!
};

const decoder = new TextDecoder('utf-8');

async function boot() {
  const fillEl = document.getElementById('loading-fill');
  const statusEl = document.getElementById('loading-status');
  const overlayEl = document.getElementById('loading-overlay');
  const canvas = document.getElementById('gl-canvas');
  const hudEl = document.getElementById('hud');
  const modalEl = document.getElementById('genetics-modal');
  const btnRandomize = document.getElementById('btn-randomize');

  fillEl.style.width = '42%';
  statusEl.textContent = 'Fetching Rust WebAssembly binary (unicorn_yggdrasil.wasm)…';

  const resp = await fetch('./unicorn_yggdrasil.wasm?v=9', { cache: 'no-cache' });
  if (!resp.ok) {
    throw new Error(`Failed to fetch unicorn_yggdrasil.wasm (${resp.status})`);
  }
  const bytes = await resp.arrayBuffer();
  fillEl.style.width = '68%';
  statusEl.textContent = 'Generating Infinite Yggdrasil Sea, Archipelago Islands & Randomly Generated Continent in Rust…';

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

  const renderer = new PhotorealisticVoxelRenderer(canvas, wasm);
  const sound = new Soundscape();

  let keyMask = 0;
  let hudVisible = true;
  let inspectorOpen = false;
  let inspectIdx = 0;
  let latestHud = null;
  let fpsDisplay = 60;
  let dragging = false;
  let lastPtrX = 0;
  let lastPtrY = 0;

  window.__YGGDRASIL = {
    wasm,
    renderer,
    getHud: () => latestHud,
    triggerAction: (a) => {
      wasm.trigger_action(a);
      latestHud = readHudJson(wasm);
      updateHudDom(latestHud, fpsDisplay);
    },
    regenerateWorld: (seed) => {
      wasm.regenerate_world(seed >>> 0);
      latestHud = readHudJson(wasm);
      updateHudDom(latestHud, fpsDisplay);
    },
    zoomCamera: (delta) => wasm.zoom_camera(delta),
    setHudVisible: (v) => {
      hudVisible = v;
      hudEl.classList.toggle('hidden', !hudVisible);
    },
    setInspectorOpen: (open) => {
      inspectorOpen = open;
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
  }

  function randomizeSeedWorld() {
    const freshSeed = ((Math.floor(Math.random() * 999999) + 1) ^ (Date.now() & 0xFFFF)) >>> 0;
    wasm.regenerate_world(freshSeed || 777);
    latestHud = readHudJson(wasm);
    updateHudDom(latestHud, fpsDisplay);
  }

  if (btnRandomize) {
    btnRandomize.addEventListener('click', () => {
      sound.unlock();
      randomizeSeedWorld();
      btnRandomize.blur();
      canvas.focus();
    });
  }

  // Smooth Mouse Wheel / Trackpad Scroll-to-Zoom for Effortless Archipelago Exploration!
  canvas.addEventListener('wheel', (e) => {
    if (inspectorOpen) return;
    e.preventDefault();
    sound.unlock();
    const norm = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) / 48, 3.2);
    wasm.zoom_camera(norm);
  }, { passive: false });

  // Optional Pointer Drag Orbit (works alongside 100% keyboard Q/E/R/Z!)
  canvas.addEventListener('pointerdown', (e) => {
    if (inspectorOpen) return;
    sound.unlock();
    dragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.focus();
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging || inspectorOpen) return;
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
      code.startsWith('Arrow') || code === 'KeyG' || code === 'KeyH'
    ) {
      e.preventDefault();
    }

    if (code === 'KeyG' || (code === 'Escape' && inspectorOpen)) {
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

    if (code === 'KeyH') {
      hudVisible = !hudVisible;
      hudEl.classList.toggle('hidden', !hudVisible);
      return;
    }
    if (code === 'KeyM') {
      sound.toggleMute();
      return;
    }

    if (code === 'KeyN' && !e.repeat) {
      randomizeSeedWorld();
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

    requestAnimationFrame(frame);
  }

  latestHud = readHudJson(wasm);
  updateHudDom(latestHud, 60);
  requestAnimationFrame(frame);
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
  document.getElementById('hud-biome').textContent = hud.biome;
  const compassEl = document.getElementById('hud-compass');
  if (compassEl) {
    compassEl.textContent = hud.compass || '';
  }
  const exploreEl = document.getElementById('hud-explore');
  if (exploreEl) {
    const contTag = hud.continentFound ? '★ Continent Found' : `${hud.islandsFound || 0} Isles`;
    exploreEl.textContent = `X:${hud.posX ?? 0} Z:${hud.posZ ?? 0} • ${contTag}`;
  }
  document.getElementById('hud-alt').textContent = `${hud.altitude.toFixed(1)}m • ${hud.zoomDist.toFixed(0)}m zoom`;
  document.getElementById('hud-light').textContent = hud.lighting;
  document.getElementById('hud-cam').textContent = hud.camera;
  document.getElementById('hud-wave').textContent = hud.tsunamiActive
    ? `⚠ 7m MEGA-TSUNAMI!`
    : hud.surgeActive
      ? `SURGE (${Math.round(hud.surgeRadius)}m)!`
      : `Next wave in ${hud.waveCooldown}s`;
  const weatherEl = document.getElementById('hud-weather');
  if (weatherEl) {
    weatherEl.textContent = hud.tsunamiActive ? `${hud.weather} • TSUNAMI!` : hud.weather;
    weatherEl.classList.toggle('alert-text', !!hud.tsunamiActive || hud.stormIntensity > 0.65);
  }
  const buildEl = document.getElementById('hud-build');
  if (buildEl) {
    buildEl.textContent = `${hud.buildMat} • C:${hud.stockConcrete} M:${hud.stockMetal} R:${hud.stockRainbow}`;
  }
  const surfEl = document.getElementById('hud-surf');
  if (surfEl) {
    surfEl.textContent = hud.ridingTurtle
      ? `Surfing ${hud.surfSpeed.toFixed(1)} m/s!`
      : `Ready [8/J]`;
    surfEl.classList.toggle('rainbow-text', !!hud.ridingTurtle);
  }
  document.getElementById('hud-sculpt').textContent = `${hud.blocksBuilt} built • ${hud.dugVoxels} dug`;
  document.getElementById('hud-herd').textContent = `${hud.herdCount} Unicorns (${hud.totalBred} bred)`;
  document.getElementById('hud-fps').textContent = `${fps} FPS`;
  document.getElementById('hud-tris').textContent = `${Math.round(hud.worldTris / 1000)}k tris • Rust WASM`;

  const bannerEl = document.getElementById('banner');
  if (hud.bannerTimer > 0.05 && hud.banner) {
    bannerEl.textContent = hud.banner;
    bannerEl.classList.add('show');
  } else {
    bannerEl.classList.remove('show');
  }

  const promptEl = document.getElementById('context-prompt');
  const hints = [];
  if (hud.ridingTurtle) {
    hints.push(`Magic Turtle Surf: [WASD] Carve Waves • [Shift] Turbo • [Space] Wave-Launch • [8/J] Dismount`);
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
      <div class="trait-box"><span>Coat Pigmentation (Codominant)</span><b>${u.coatLabel}</b></div>
      <div class="trait-box"><span>Coat Pattern</span><b>${u.pattern}</b></div>
      <div class="trait-box"><span>Iridescent Sheen</span><b>${u.sheen}</b></div>
      <div class="trait-box"><span>Horn Morphology</span><b>${u.horn}</b></div>
      <div class="trait-box"><span>Mane &amp; Tail Chromatics</span><b>${u.mane}</b></div>
      <div class="trait-box"><span>Wing Genetics</span><b>${u.wings}</b></div>
      <div class="trait-box"><span>Genetic Diet Affinity</span><b>${u.favDiet}</b></div>
      <div class="trait-box"><span>Physical &amp; Magic Multipliers</span><b>Spd ${u.speed.toFixed(2)}× • Jump ${u.jump.toFixed(2)}× • Magic ${u.magicPow.toFixed(2)}×</b></div>
    </div>
    <div class="trait-box">
      <span>Live Diet Metabolism (Cocoa Puffs / Rainbow Cereal / Starlight Moss / Yggdrasil Apples / Prism Kelp)</span>
      <b>Cocoa ${pct(u.shares[0])} • Rainbow Cereal ${pct(u.shares[1])} • Moss ${pct(u.shares[2])} • Apples ${pct(u.shares[3])} • Kelp ${pct(u.shares[4])}</b>
      <div class="muted" style="margin-top:3px;">Active Buffs: ${u.buffs}</div>
    </div>
    <div class="genotype-code">Diploid Alleles: ${u.genotype}</div>
    ${u.mutation ? `<div class="mutation-callout">★ Rare Genetic Mutation: ${u.mutation}</div>` : ''}
  `;
}

boot().catch((err) => {
  const statusEl = document.getElementById('loading-status');
  if (statusEl) statusEl.textContent = `Startup Error: ${err.message}`;
  console.error(err);
});
