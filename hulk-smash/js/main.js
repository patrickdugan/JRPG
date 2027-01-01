// Main orchestrator for HULK: ULTIMATE SMASH (2005 PS2 Ultimate Destruction Homage).

import {
  clamp, damp, dampAngle, DEG2RAD, lerp, m4Create, m4RotateX, m4RotateY, m4RotateZ, m4Scale, m4Translate,
} from './math.js';
import { MeshBuilder, Renderer } from './renderer.js';
import { TEX } from './textures.js';
import { buildCityBatches, generateCity, raycastCity, updateCityWorld } from './city.js';
import { HulkCharacter } from './hulk.js';
import { IronManCharacter, renderIronManProjectiles } from './ironman.js';
import { createHulkState, equipSteelBoxingGloves, setHeroMode, stepHulkPhysics, triggerHulkHammer } from './physics.js';
import { createMilitaryManager, MISSION_TYPES, renderMilitaryUnit, startChallenge, updateMilitary } from './military.js';
import { AudioEngine } from './audio.js';
import { HUD } from './hud.js';
import { UnifiedInput } from './input.js';
import { HulkWasmEngine } from './wasm-bridge.js';

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}

const canvas = document.getElementById('gl-canvas');
const renderer = new Renderer(canvas);
const city = generateCity();
renderer.setStaticBatches(buildCityBatches(renderer.gl, city, MeshBuilder));
const wasm = new HulkWasmEngine();
wasm.syncCity(city);
wasm.init('./hulk_smash_wasm.wasm').then((ok) => {
  if (ok) hud.setPerfStatus(renderer.getPerfPreset(), renderer.perf.fps, true);
});

const hulkRig = new HulkCharacter();
const ironRig = new IronManCharacter();
const hulk = createHulkState();
const mil = createMilitaryManager(city);
const audio = new AudioEngine();

let started = false;
let timeSec = 0;
let camYaw = Math.PI;
let camPitch = -0.16;
let camFov = 60;
let camPos = { x: 0, y: 4.5, z: 16 };
let camTarget = { x: 0, y: 2.2, z: 8 };
let camShake = 0;

// Ephemeral Destruction VFX
const particles = [];
const debris = [];
const shockwaves = [];
const craters = [];

function spawnParticles(x, y, z, count, color, speed = 8, size = 0.25, life = 0.55) {
  const maxP = renderer.getPerfPreset().maxParticles;
  const scaledCount = maxP < 70 ? Math.max(4, Math.round(count * 0.55)) : count;
  if (wasm.spawnParticles(x, y, z, scaledCount, color, speed, size, life, maxP)) return;
  for (let i = 0; i < scaledCount; i++) {
    if (particles.length >= maxP) particles.shift();
    const a = Math.random() * Math.PI * 2;
    const e = (Math.random() - 0.15) * Math.PI;
    const sp = speed * (0.4 + Math.random() * 0.8);
    particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * sp,
      vy: Math.abs(Math.sin(e)) * sp + 2.5,
      vz: Math.sin(a) * Math.cos(e) * sp,
      life, maxLife: life, size, color,
    });
  }
}

function spawnRubble(x, y, z, color, count = 18, spreadSpd = 12) {
  const maxD = renderer.getPerfPreset().maxDebris;
  const scaledCount = maxD < 30 ? Math.max(6, Math.round(count * 0.55)) : count;
  if (wasm.spawnRubble(x, y, z, color, scaledCount, spreadSpd, maxD)) return;
  for (let i = 0; i < scaledCount; i++) {
    if (debris.length >= maxD) debris.shift();
    const a = Math.random() * Math.PI * 2;
    const sp = (0.3 + Math.random() * 0.9) * spreadSpd;
    debris.push({
      x: x + (Math.random() - 0.5) * 3.0,
      y: y + Math.random() * 2.5,
      z: z + (Math.random() - 0.5) * 3.0,
      vx: Math.cos(a) * sp,
      vy: 7 + Math.random() * 14,
      vz: Math.sin(a) * sp,
      rx: Math.random() * 6, ry: Math.random() * 6,
      vrx: (Math.random() - 0.5) * 12, vry: (Math.random() - 0.5) * 12,
      s: 0.45 + Math.random() * 0.85,
      color,
      life: 4.0 + Math.random() * 2.0,
    });
  }
}

function spawnShockwave(x, y, z, maxR, color, life = 0.48, vertical = false, yaw = 0) {
  shockwaves.push({ x, y, z, r: 0.8, maxR, life, maxLife: life, color, vertical, yaw });
}

function spawnCrater(x, y, z, r = 3.8) {
  craters.push({ x, y: y + 0.09, z, r, life: 22.0 });
  if (craters.length > 26) craters.shift();
}

function startGame(initialMode = null) {
  if (!started) {
    started = true;
    hud.hideTitle();
    audio.unlock();
    if (initialMode === 'ironman') {
      toggleHeroMode('ironman');
    } else {
      audio.playRoar();
    }
  } else if (initialMode && hulk.heroMode !== initialMode) {
    toggleHeroMode(initialMode);
  }
}

function toggleHeroMode(forceMode = null) {
  if (!started) {
    started = true;
    hud.hideTitle();
  }
  audio.unlock();
  const next = forceMode || (hulk.heroMode === 'ironman' ? 'hulk' : 'ironman');
  setHeroMode(hulk, next);
  const isIron = next === 'ironman';
  hud.setHeroMode(next, isIron ? ironRig.getSkin().name : hulkRig.getSkin().name);
  audio.playSuitSwitch(isIron);
  camShake = 0.45;
  if (isIron) {
    mil.bannerTitle = 'IRON MAN MK-85 ONLINE!';
    mil.bannerSub = 'SPACE Fly • SHIFT Mach Boost • [J] Repulsors • [K] 6x Missiles • [V] Unibeam!';
    mil.bannerTimer = 3.2;
    mil.chatter = 'J.A.R.V.I.S.: "Mark 85 Thrusters calibrated, Sir. Press [SPACE] to lift off, [F4] for Savage Hulk!"';
    mil.chatterTimer = 5.5;
    hud.flashAction('🦾 IRON MAN MK-85 ENGAGED!');
    spawnShockwave(hulk.pos.x, hulk.pos.y + 1.0, hulk.pos.z, 10, [0.32, 0.94, 1.0, 0.95], 0.42);
    spawnParticles(hulk.pos.x, hulk.pos.y + 1.3, hulk.pos.z, 26, [0.35, 0.95, 1.0, 1], 11, 0.25, 0.55);
  } else {
    mil.bannerTitle = 'THE INCREDIBLE HULK!';
    mil.bannerSub = 'Hold SPACE Super-Leap • [E] Grab Cars • [X] Steel Boxing Gloves!';
    mil.bannerTimer = 2.8;
    mil.chatter = 'HULK: "TIN MAN OUT OF THE WAY — HULK SMASH!!"';
    mil.chatterTimer = 4.5;
    hud.flashAction('💚 HULK UNLEASHED!');
    spawnShockwave(hulk.pos.x, hulk.pos.y + 0.5, hulk.pos.z, 12, [0.42, 1.0, 0.26, 0.95], 0.45);
    spawnParticles(hulk.pos.x, hulk.pos.y + 1.5, hulk.pos.z, 26, [0.42, 1.0, 0.26, 1], 11, 0.28, 0.55);
  }
}

function triggerInstantGloves() {
  startGame();
  audio.unlock();
  if (hulk.heroMode === 'ironman') {
    hulk.missileCooldown = 0;
    hulk.rage = Math.min(hulk.maxRage, hulk.rage + 35);
    audio.playSuitSwitch(true);
    hud.flashAction('🚀 MISSILES REARMED +35% ARC!');
    mil.chatter = 'J.A.R.V.I.S.: "Shoulder micro-missile pods reloaded, Sir. Press [K] or RMB to fire!"';
    mil.chatterTimer = 3.8;
    return;
  }
  equipSteelBoxingGloves(hulk, [0.96, 0.78, 0.14, 1]);
  audio.playMetalRip();
  camShake = 0.55;
  hud.flashAction('🥊 STEEL CAR BOXING GLOVES!!');
  mil.chatter = 'HULK: "METAL GLOVES MAKE SMASHING TWICE AS FUN!!"';
  mil.chatterTimer = 4.0;
  spawnRubble(hulk.pos.x, hulk.pos.y + 1.8, hulk.pos.z, [0.96, 0.78, 0.14, 1], 12, 9);
}

function triggerInstantHammer() {
  startGame();
  audio.unlock();
  if (hulk.heroMode !== 'hulk') toggleHeroMode('hulk');
  hulk.hammerCooldown = 0;
  if (triggerHulkHammer(hulk, city, mil.enemies)) {
    updateMilitary(mil, hulk, 0.016);
    processEvents();
    mil.chatter = 'HULK: "PUNY TANKS!! HULK HAMMER CRUSH EVERYTHING!!"';
    mil.chatterTimer = 4.2;
  }
}

function triggerMaxRage() {
  startGame();
  audio.unlock();
  hulk.rage = hulk.maxRage;
  if (hulk.heroMode === 'ironman') {
    audio.playJetBoost();
    camShake = 0.35;
    hud.flashAction('⚡ ARC REACTOR 100% — PRESS [V] UNIBEAM!');
    mil.chatter = 'J.A.R.V.I.S.: "Arc Reactor at 100% output! Press [V] or [R] to fire Chest Unibeam!"';
    mil.chatterTimer = 4.2;
    spawnParticles(hulk.pos.x, hulk.pos.y + 1.4, hulk.pos.z, 26, [0.32, 0.95, 1.0, 1], 9, 0.25, 0.55);
  } else {
    audio.playRoar();
    camShake = 0.45;
    hud.flashAction('☢️ CRITICAL MASS FULL — PRESS [V]!');
    spawnParticles(hulk.pos.x, hulk.pos.y + 1.6, hulk.pos.z, 26, [0.38, 1.0, 0.25, 1], 9, 0.28, 0.6);
  }
}

function handleHotkey(code) {
  if (!started && (code === 'Space' || code === 'Enter')) { startGame(); return; }
  if (code === 'KeyI' || code === 'F7') { toggleHeroMode(); return; }
  if (!started) return;
  if (code === 'KeyO') {
    if (hulk.heroMode === 'ironman') {
      const s = ironRig.cycleSkin();
      hud.setSkinLabel(s.name);
      mil.chatter = `J.A.R.V.I.S.: "Deployed ${s.name} armor chassis, Sir."`;
      mil.chatterTimer = 3.0;
      spawnParticles(hulk.pos.x, hulk.pos.y + 1.4, hulk.pos.z, 18, s.arc, 7, 0.22, 0.45);
    } else {
      const s = hulkRig.cycleSkin();
      hud.setSkinLabel(s.name);
      mil.chatter = `Switched Hulk skin to ${s.name}!`;
      mil.chatterTimer = 3.0;
      spawnParticles(hulk.pos.x, hulk.pos.y + 1.5, hulk.pos.z, 18, s.aura, 7, 0.24, 0.5);
    }
  } else if (code === 'KeyT') {
    const p = renderer.cycleTimePreset();
    hud.setTimeLabel(p.name);
    mil.chatter = `Metro lighting: ${p.name}`;
    mil.chatterTimer = 2.6;
  } else if (code === 'KeyP') {
    renderer.setRetroMode(!renderer.retroMode);
    hud.setRetro(renderer.retroMode);
  } else if (code === 'KeyU') {
    hud.setMuted(audio.toggleMute());
  } else if (code === 'KeyH') {
    hud.toggleControls();
  } else if (code === 'F1') { startChallenge(mil, MISSION_TYPES.BOWLING, hulk); audio.playRoar(); }
  else if (code === 'F2') { startChallenge(mil, MISSION_TYPES.CHOPPERS, hulk); audio.playRoar(); }
  else if (code === 'F3') { startChallenge(mil, MISSION_TYPES.DEMOLITION, hulk); audio.playRoar(); }
  else if (code === 'F4') { startChallenge(mil, MISSION_TYPES.HULKBUSTER, hulk); audio.playRoar(); }
  else if (code === 'F5') { triggerInstantGloves(); }
  else if (code === 'F6') { triggerMaxRage(); }
  else if (code === 'F8') { triggerInstantHammer(); }
  else if (code === 'F10') {
    const p = renderer.cyclePerfTier();
    hud.setPerfStatus(p, renderer.perf.fps, wasm.ready);
    mil.chatter = `Performance Mode: ${p.title}`;
    mil.chatterTimer = 3.2;
  }
}

const hud = new HUD(city, {
  onStartGame: () => startGame('hulk'),
  onStartIronMan: () => startGame('ironman'),
  onToggleIronMan: () => toggleHeroMode(),
  onStartMission: (type) => { startGame(); startChallenge(mil, type, hulk); audio.playRoar(); },
  onInstantGloves: () => triggerInstantGloves(),
  onHulkHammer: () => triggerInstantHammer(),
  onMaxRage: () => triggerMaxRage(),
  onCyclePerf: () => {
    const p = renderer.cyclePerfTier();
    hud.setPerfStatus(p, renderer.perf.fps, wasm.ready);
    mil.chatter = `Performance Mode: ${p.title}`;
    mil.chatterTimer = 3.2;
  },
  onToggleTouch: () => { startGame(); inputCtrl.setTouchOverlayVisible(!inputCtrl.touchOverlayVisible); },
  onToggleRetro: () => { renderer.setRetroMode(!renderer.retroMode); hud.setRetro(renderer.retroMode); },
  onToggleMute: () => { audio.unlock(); hud.setMuted(audio.toggleMute()); },
});

const inputCtrl = new UnifiedInput(canvas, {
  isStarted: () => started,
  onAnyInteraction: () => audio.unlock(),
  onHotkey: handleHotkey,
});

hud.setSkinLabel(hulkRig.getSkin().name);
hud.setTimeLabel(renderer.getTimePreset().name);
hud.setPerfStatus(renderer.getPerfPreset(), 60, wasm.ready);

function processEvents() {
  const sk = hulkRig.getSkin();
  for (const ev of hulk.events) {
    if (ev.type === 'super_leap') {
      audio.playLeap(ev.charged || 0.5);
      if ((ev.charged || 0) > 0.35) {
        camShake = 0.4;
        spawnCrater(ev.x, ev.y, ev.z, 2.4 + ev.charged * 2.4);
        spawnShockwave(ev.x, ev.y + 0.2, ev.z, 5 + ev.charged * 6, [0.42, 1.0, 0.32, 0.85], 0.36);
        spawnParticles(ev.x, ev.y + 0.3, ev.z, 18, [0.85, 0.82, 0.72, 0.9], 9, 0.26, 0.55);
      }
    } else if (ev.type === 'ground_slam') {
      if (ev.hammer) audio.playHammerSmash();
      else audio.playSmash(true);
      camShake = clamp(0.55 + (ev.power || 0.8) * 0.45, 0.55, 1.2);
      spawnCrater(ev.x, ev.y, ev.z, clamp(ev.radius * 0.45, 3.0, 7.5));
      spawnShockwave(ev.x, ev.y + 0.25, ev.z, ev.radius, ev.hammer ? [0.45, 1.0, 0.30, 0.98] : [sk.aura[0], sk.aura[1], sk.aura[2], 0.95], 0.46);
      spawnRubble(ev.x, ev.y + 0.6, ev.z, [0.45, 0.46, 0.48, 1], 16, 13);
      spawnParticles(ev.x, ev.y + 0.5, ev.z, 28, ev.hammer ? [0.68, 1.0, 0.42, 0.95] : [0.95, 0.88, 0.72, 0.9], 12, 0.32, 0.65);
      hud.flashAction(ev.hammer ? '🔨 GAMMA HAMMER CRUSH!!' : (ev.power > 1.05 ? '☄️ ATOMIC AIR DROP!!' : '💥 SEISMIC HULK SLAM!!'));
    } else if (ev.type === 'thunderclap') {
      audio.playThunderclap();
      camShake = 0.88;
      spawnShockwave(ev.x, ev.y, ev.z, 18, [0.68, 1.0, 0.45, 0.95], 0.42, true, Math.atan2(ev.fx, ev.fz));
      spawnParticles(ev.x, ev.y, ev.z, 28, [0.72, 1.0, 0.52, 0.95], 18, 0.26, 0.48);
      hud.flashAction('👏 GAMMA THUNDERCLAP!!');
    } else if (ev.type === 'gamma_devastator') {
      audio.playDevastator();
      camShake = 1.45;
      spawnCrater(ev.x, ev.y, ev.z, 9.5);
      spawnShockwave(ev.x, ev.y + 0.4, ev.z, ev.radius, [0.35, 1.0, 0.22, 1.0], 0.75);
      spawnShockwave(ev.x, ev.y + 1.2, ev.z, ev.radius * 0.75, [0.96, 1.0, 0.45, 0.95], 0.62);
      spawnParticles(ev.x, ev.y + 1.0, ev.z, 55, [0.36, 1.0, 0.24, 1], 22, 0.45, 0.9);
      spawnRubble(ev.x, ev.y + 1.0, ev.z, [0.35, 0.38, 0.36, 1], 24, 18);
      hud.flashAction('☢️ CRITICAL MASS ATOMIC DEVASTATOR!!');
    } else if (ev.type === 'hulk_hammer') {
      audio.playHammerSmash();
      camShake = 1.35;
      spawnCrater(ev.x, ev.y, ev.z, 6.8);
      spawnShockwave(ev.x, ev.y + 0.25, ev.z, ev.radius, [0.42, 1.0, 0.26, 1.0], 0.62);
      spawnShockwave(ev.x, ev.y + 0.55, ev.z, ev.radius * 0.68, [1.0, 0.84, 0.22, 0.95], 0.50);
      spawnRubble(ev.x, ev.y + 0.8, ev.z, [0.46, 0.48, 0.50, 1], 22, 16);
      spawnParticles(ev.x, ev.y + 0.8, ev.z, 40, [0.44, 1.0, 0.24, 1], 18, 0.38, 0.78);
      hud.flashAction('🔨 HULK HAMMER SPIN-SLAM!!');
    } else if (ev.type === 'weaponize_gloves') {
      audio.playMetalRip();
      camShake = 0.52;
      hud.flashAction('🥊 CAR RIPPED -> STEEL BOXING GLOVES!');
      spawnRubble(ev.x, ev.y, ev.z, ev.color || [0.96, 0.78, 0.14, 1], 14, 10);
    } else if (ev.type === 'vehicle_grab') {
      audio.playSmash(false);
      hud.flashAction('🚗 VEHICLE HOISTED! [J] THROW • [X] GLOVES');
    } else if (ev.type === 'vehicle_throw') {
      audio.playLeap(0.8);
      hud.flashAction('🚀 CAR HURLED LIKE A MISSILE!!');
    } else if (ev.type === 'vehicle_smash') {
      audio.playSmash(false);
      camShake = Math.max(camShake, 0.35);
      spawnParticles(ev.x, ev.y, ev.z, 14, [1.0, 0.72, 0.18, 1], 10, 0.24, 0.45);
    } else if (ev.type === 'melee_hit') {
      if (ev.hammer) audio.playHammerSmash();
      else audio.playSmash(!!ev.heavy);
      camShake = Math.max(camShake, ev.hammer ? 0.85 : (ev.heavy ? 0.5 : 0.25));
      spawnParticles(ev.x, ev.y, ev.z, 16, ev.hammer ? [0.52, 1.0, 0.28, 1] : (ev.gloves ? [1.0, 0.84, 0.2, 1] : [0.46, 1.0, 0.34, 1]), 11, 0.26, 0.44);
      if (ev.hammer) hud.flashAction('🔨 HULK HAMMER CRUSH!!');
      else if (ev.gloves) hud.flashAction('🥊 STEEL GLOVE SMASH!!');
      else if (ev.comboStep === 3) hud.flashAction('💥 HULK SMASH FINISHER!');
    } else if (ev.type === 'building_collapse') {
      const collapsed = city.destructibles.find((x) => x.id === ev.id);
      if (collapsed) wasm.setDestructibleActive(collapsed, false);
      audio.playExplosion();
      camShake = 1.25;
      spawnShockwave(ev.x, 0.5, ev.z, 22, [1.0, 0.76, 0.28, 0.95], 0.65);
      spawnRubble(ev.x, ev.y, ev.z, [0.56, 0.54, 0.50, 1], 30, 16);
      spawnParticles(ev.x, ev.y, ev.z, 40, [0.98, 0.62, 0.18, 0.95], 15, 0.52, 1.0);
      hud.flashAction(`🏢 ${ev.name} DEMOLISHED! +450`);
    } else if (ev.type === 'wall_grab') {
      audio.playSmash(false);
      spawnParticles(ev.x, ev.y, ev.z, 10, [0.78, 0.80, 0.84, 0.9], 6, 0.2, 0.4);
    } else if (ev.type === 'iron_takeoff') {
      audio.playJetBoost();
      camShake = Math.max(camShake, 0.3);
      spawnShockwave(ev.x, ev.y + 0.15, ev.z, 7.5, [0.38, 0.95, 1.0, 0.9], 0.35);
      spawnParticles(ev.x, ev.y + 0.2, ev.z, 18, [0.42, 0.95, 1.0, 1], 9, 0.24, 0.45);
      hud.flashAction('🚀 REPULSOR THRUSTERS ENGAGED!');
    } else if (ev.type === 'iron_repulsor') {
      audio.playRepulsor();
      spawnParticles(ev.x, ev.y, ev.z, 8, [0.45, 0.96, 1.0, 1], 8, 0.18, 0.28);
    } else if (ev.type === 'iron_missiles') {
      audio.playMissileLaunch();
      camShake = Math.max(camShake, 0.35);
      spawnParticles(ev.x, ev.y, ev.z, 16, [1.0, 0.72, 0.24, 1], 9, 0.22, 0.4);
      hud.flashAction('🚀 6x HOMING MICRO-MISSILES LOCKED!');
    } else if (ev.type === 'iron_unibeam_start') {
      audio.playUnibeam();
      camShake = 0.95;
      spawnShockwave(ev.x, ev.y, ev.z, 14, [0.45, 0.96, 1.0, 0.95], 0.48, true, hulk.yaw);
      spawnParticles(ev.x, ev.y, ev.z, 32, [0.45, 0.96, 1.0, 1], 14, 0.30, 0.65);
      hud.flashAction('⚡ ARC REACTOR CHEST UNIBEAM!!');
    } else if (ev.type === 'iron_slam') {
      audio.playSmash(true);
      camShake = 1.05;
      spawnCrater(ev.x, ev.y, ev.z, 5.2);
      spawnShockwave(ev.x, ev.y + 0.2, ev.z, ev.radius, [0.38, 0.94, 1.0, 0.95], 0.5);
      spawnShockwave(ev.x, ev.y + 0.35, ev.z, ev.radius * 0.6, [1.0, 0.78, 0.22, 0.9], 0.42);
      spawnRubble(ev.x, ev.y + 0.5, ev.z, [0.45, 0.46, 0.48, 1], 14, 12);
      hud.flashAction('🦾 3-POINT IRON MAN LANDING SLAM!!');
    } else if (ev.type === 'iron_hit') {
      spawnParticles(ev.x, ev.y, ev.z, 12, [0.45, 0.96, 1.0, 1], 10, 0.22, 0.35);
    } else if (ev.type === 'iron_explosion') {
      audio.playExplosion();
      camShake = Math.max(camShake, 0.45);
      spawnShockwave(ev.x, ev.y, ev.z, 8.5, [1.0, 0.58, 0.16, 0.95], 0.38);
      spawnParticles(ev.x, ev.y, ev.z, 22, [1.0, 0.62, 0.18, 1], 13, 0.30, 0.55);
    }
  }

  for (const ev of mil.events) {
    if (ev.type === 'enemy_explode' || ev.type === 'vehicle_explode') {
      audio.playExplosion();
      camShake = Math.max(camShake, ev.isBoss ? 1.2 : 0.68);
      spawnShockwave(ev.x, ev.y, ev.z, ev.isBoss ? 22 : 11, [1.0, 0.52, 0.14, 0.95], 0.5);
      spawnParticles(ev.x, ev.y, ev.z, ev.isBoss ? 48 : 26, [1.0, 0.58, 0.12, 1], 14, 0.36, 0.75);
      spawnRubble(ev.x, ev.y, ev.z, [0.28, 0.30, 0.26, 1], ev.isBoss ? 22 : 12, 13);
      if (ev.kind === 'chopper') hud.flashAction('🚁 GUNSHIP DOWN!! +350');
      else if (ev.kind === 'tank') hud.flashAction('💥 TANK DESTROYED!! +300');
      else if (ev.kind === 'savage_hulk') hud.flashAction('💚 SAVAGE HULK SUBDUED!! +1500');
      else if (ev.isBoss) hud.flashAction('🤖 HULKBUSTER DESTROYED!! +1500');
    } else if (ev.type === 'orb_collect') {
      audio.playOrb();
      spawnParticles(ev.x, ev.y, ev.z, 20, [0.46, 1.0, 0.25, 1], 9, 0.26, 0.55);
    } else if (ev.type === 'army_fire' || ev.type === 'repulsor_fire') {
      audio.playLaser();
    } else if (ev.type === 'boss_phase2') {
      audio.playRoar();
      camShake = 0.75;
    }
  }
}

function renderWorld(dt) {
  const prim = renderer.primitives;
  const perfP = renderer.getPerfPreset();
  const camFx = Math.sin(camYaw);
  const camFz = Math.cos(camYaw);
  const sparkMesh = perfP.lowPolyFx ? (prim.spark || prim.sphere) : prim.sphere;

  // Ground blob shadow under Hulk
  const hAbove = Math.max(0, hulk.pos.y - hulk.groundY);
  const shSc = clamp(2.8 - hAbove * 0.03, 0.9, 2.8);
  const blob = m4Create();
  m4Translate(blob, hulk.pos.x, hulk.groundY + 0.11, hulk.pos.z);
  m4Scale(blob, shSc, 1, shSc);
  renderer.drawUnlit(prim.flatQuad, blob, [0.02, 0.03, 0.03, clamp(0.55 - hAbove * 0.008, 0.14, 0.55)], { softRadial: true, cull: false });

  // Charge-Leap pulsing Gamma Cracking Ring under Hulk's feet!
  if (hulk.chargeLeap > 0.03) {
    const cr = m4Create();
    m4Translate(cr, hulk.pos.x, hulk.pos.y + 0.18, hulk.pos.z);
    m4RotateX(cr, Math.PI * 0.5);
    const sc = 1.6 + hulk.chargeLeap * 3.4;
    m4Scale(cr, sc, sc, 0.45);
    renderer.drawUnlit(prim.ring, cr, [0.42, 1.0, 0.24, 0.85], { additive: true, cull: false });
  }

  // Persistent Ground Craters stamped by Hulk landings & slams!
  for (let i = craters.length - 1; i >= 0; i--) {
    const c = craters[i];
    c.life -= dt;
    if (c.life <= 0) { craters.splice(i, 1); continue; }
    const a = clamp(c.life / 4.0, 0, 0.72);
    const m = m4Create();
    m4Translate(m, c.x, c.y, c.z);
    m4Scale(m, c.r * 2, 1, c.r * 2);
    renderer.drawUnlit(prim.flatQuad, m, [0.06, 0.06, 0.07, a], { softRadial: true, cull: false });
  }

  // 12 LIVE DESTRUCTIBLE Military Relay Towers & Gamma Fuel Silos!
  for (const d of city.destructibles) {
    if (d.destroyed && d.collapseT >= 1.0) {
      // Flat smoking rubble mound
      const rb = m4Create();
      m4Translate(rb, d.cx, 0.8, d.cz);
      m4Scale(rb, d.sx * 1.15, 1.6, d.sz * 1.15);
      renderer.drawMesh(prim.box, rb, { texId: TEX.ROOF_CONCRETE, tint: [0.36, 0.35, 0.34, 1], rim: 0.1 });
      continue;
    }
    const collapseDrop = d.destroyed ? d.collapseT * d.sy * 0.92 : 0;
    const wobble = d.destroyed ? Math.sin(d.collapseT * 28) * 0.12 : (d.hitFlash > 0 ? 0.06 : 0);
    const curH = Math.max(2, d.sy - collapseDrop);
    const dmgTint = d.hitFlash > 0
      ? [1.0, 0.78, 0.45, 1]
      : (d.hp < d.maxHp * 0.5 ? [0.85, 0.68, 0.62, 1] : [1, 1, 1, 1]);

    const bm = m4Create();
    m4Translate(bm, d.cx, curH * 0.5, d.cz);
    if (wobble) m4RotateZ(bm, wobble);
    m4Scale(bm, d.sx, curH, d.sz);
    renderer.drawMesh(d.kind === 'fuel_silo' ? prim.cyl : prim.box, bm, { texId: d.texId, tint: dmgTint, rim: 0.25 });

    // Glowing red/lime beacon cap on top of destructible military targets!
    if (!d.destroyed) {
      const cap = m4Create();
      m4Translate(cap, d.cx, d.sy + 1.4, d.cz);
      m4Scale(cap, 2.2, 2.8, 2.2);
      renderer.drawMesh(prim.cyl, cap, { texId: TEX.WHITE, tint: d.kind === 'fuel_silo' ? [0.42, 1.0, 0.25, 1] : [1.0, 0.34, 0.18, 1], emissive: 0.75 });
    }
  }

  // 24 Grabbable / Throwable Street Vehicles (Frustum + Distance + LOD culled in Rust WASM!)
  for (const v of city.vehicles) {
    if (v.y < -5) continue;
    const lod = wasm.cullEntity(v.x, v.z, camPos.x, camPos.z, camFx, camFz, perfP.drawDist, perfP.detailDist);
    if (lod === 0) continue;
    const base = m4Create();
    m4Translate(base, v.x, v.y, v.z);
    m4RotateY(base, v.yaw);
    if (v.pitch) m4RotateX(base, v.pitch);
    if (v.roll) m4RotateZ(base, v.roll);

    const isBus = v.kind === 'bus';
    const body = new Float32Array(base);
    m4Translate(body, 0, isBus ? 1.45 : 0.85, 0);
    m4Scale(body, v.halfW * 2, isBus ? 2.2 : 0.95, v.halfL * 2);
    renderer.drawMesh(prim.box, body, { texId: TEX.WHITE, tint: v.color, rim: 0.5, castShadow: lod === 2 });

    if (!isBus) {
      const cab = new Float32Array(base);
      m4Translate(cab, 0, 1.52, -0.2);
      m4Scale(cab, v.halfW * 1.65, 0.65, v.halfL * 1.05);
      renderer.drawMesh(prim.box, cab, { texId: TEX.WHITE, tint: [0.18, 0.26, 0.34, 1], rim: 0.5, castShadow: false });
    }
    if (lod === 2) {
      for (const wx of [-v.halfW, v.halfW]) {
        for (const wz of [-v.halfL * 0.62, v.halfL * 0.62]) {
          const w = new Float32Array(base);
          m4Translate(w, wx, 0.42, wz);
          m4RotateZ(w, Math.PI * 0.5);
          m4Scale(w, 0.78, 0.28, 0.78);
          renderer.drawMesh(prim.cyl, w, { texId: TEX.WHITE, tint: [0.12, 0.13, 0.15, 1], castShadow: false });
        }
      }
    }
  }

  // Spinning Rooftop Gamma Power Orbs
  for (const orb of city.gammaOrbs) {
    if (orb.collected) continue;
    const bob = Math.sin(timeSec * 3.5 + orb.id) * 0.4;
    const om = m4Create();
    m4Translate(om, orb.x, orb.y + bob, orb.z);
    m4Scale(om, 1.35, 1.35, 1.35);
    renderer.drawMesh(prim.sphere, om, { texId: TEX.WHITE, tint: [0.38, 1.0, 0.24, 1], emissive: 0.9, castShadow: false });
    const rm = m4Create();
    m4Translate(rm, orb.x, orb.y + bob, orb.z);
    m4RotateY(rm, timeSec * 3);
    m4Scale(rm, 1.25, 1.25, 0.3);
    renderer.drawUnlit(prim.ring, rm, [0.75, 1.0, 0.35, 0.85], { additive: true, cull: false });
  }

  // Army Units, Gunships & Hulkbuster Boss!
  for (const e of mil.enemies) renderMilitaryUnit(renderer, e, timeSec);

  // Flying Artillery Shells / Chopper Missiles / Repulsor Blasts / Savage Hulk Boulders
  for (const pr of mil.projectiles) {
    const pm = m4Create();
    m4Translate(pm, pr.x, pr.y, pr.z);
    if (pr.isBoulder) {
      m4RotateY(pm, timeSec * 6);
      m4RotateX(pm, timeSec * 5);
      m4Scale(pm, 1.55, 1.35, 1.45);
      renderer.drawMesh(prim.box, pm, { texId: TEX.ROOF_CONCRETE, tint: pr.color, rim: 0.4 });
    } else {
      m4Scale(pm, 0.62, 0.62, 0.62);
      renderer.drawUnlit(prim.sphere, pm, pr.color, { additive: true });
    }
  }

  // Particles & Rubble (Zero-GC Rust WASM linear memory kernel, with JS fallback)
  if (!wasm.stepAndRenderVfx(dt, camPos.x, camPos.z, camFx, camFz, perfP.drawDist, renderer, prim)) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      const t = pt.life / pt.maxLife;
      const m = m4Create();
      m4Translate(m, pt.x, pt.y, pt.z);
      const s = pt.size * (0.4 + t * 0.9);
      m4Scale(m, s, s, s);
      renderer.drawUnlit(sparkMesh, m, [pt.color[0], pt.color[1], pt.color[2], pt.color[3] * t], { additive: true });
    }
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt;
      if (d.life <= 0) { debris.splice(i, 1); continue; }
      d.vy -= 26 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.2) { d.y = 0.2; d.vy = Math.abs(d.vy) > 2 ? -d.vy * 0.35 : 0; d.vx *= 0.68; d.vz *= 0.68; }
      d.rx += d.vrx * dt; d.ry += d.vry * dt;
      const m = m4Create();
      m4Translate(m, d.x, d.y, d.z);
      m4RotateY(m, d.ry); m4RotateX(m, d.rx);
      m4Scale(m, d.s, d.s * 0.7, d.s);
      renderer.drawMesh(prim.box, m, { texId: TEX.WHITE, tint: d.color, rim: 0.3, castShadow: false });
    }
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt;
    if (sw.life <= 0) { shockwaves.splice(i, 1); continue; }
    const p = 1 - sw.life / sw.maxLife;
    const r = lerp(0.8, sw.maxR, p);
    const m = m4Create();
    m4Translate(m, sw.x, sw.y, sw.z);
    if (sw.vertical) { m4RotateY(m, sw.yaw); }
    else { m4RotateX(m, Math.PI * 0.5); }
    m4Scale(m, r, r, 0.55);
    renderer.drawUnlit(prim.ring, m, [sw.color[0], sw.color[1], sw.color[2], sw.color[3] * (1 - p)], { additive: true, cull: false });
  }
}

function updateCamera(dt, manuallyOrbiting) {
  if (!started) {
    camYaw = Math.PI + Math.sin(timeSec * 0.3) * 0.55;
    camPitch = -0.14;
    const tgt = { x: hulk.pos.x, y: hulk.pos.y + 1.9, z: hulk.pos.z };
    const dist = 7.2;
    camPos.x = tgt.x - Math.sin(camYaw) * Math.cos(camPitch) * dist;
    camPos.y = tgt.y - Math.sin(camPitch) * dist + 0.6;
    camPos.z = tgt.z - Math.cos(camYaw) * Math.cos(camPitch) * dist;
    camTarget = tgt;
    camFov = 54;
    return;
  }

  if (hulk.mode === 'wall' && !manuallyOrbiting) {
    camYaw = dampAngle(camYaw, Math.atan2(-hulk.wallNormal.x, -hulk.wallNormal.z), 4.5, dt);
  } else if (!manuallyOrbiting && Math.hypot(hulk.vel.x, hulk.vel.z) > 8) {
    camYaw = dampAngle(camYaw, Math.atan2(hulk.vel.x, hulk.vel.z), 2.2, dt);
  }

  const isIron = hulk.heroMode === 'ironman';
  const spdRatio = clamp(hulk.speedKph / (isIron ? 245 : 160), 0, 1);
  camFov = damp(
    camFov,
    60 + spdRatio * 18 + (hulk.devastatorTimer > 0 ? 12 : 0) + (hulk.afterburner ? 12 : 0) + (hulk.unibeamTimer > 0 ? 8 : 0),
    6,
    dt,
  );
  const desiredDist = (hulk.mode === 'fly' ? 9.0 : (hulk.mode === 'air' ? 10.5 : 8.2)) + spdRatio * 3.2;
  const effPitch = clamp(camPitch + (hulk.airDropActive ? -0.35 : -0.08), -0.82, 0.7);
  const lookTarget = {
    x: hulk.pos.x + hulk.vel.x * 0.04,
    y: hulk.pos.y + (isIron ? 1.55 : 2.0) + clamp(hulk.vel.y * 0.03, -0.6, 1.0),
    z: hulk.pos.z + hulk.vel.z * 0.04,
  };
  const dirBack = {
    x: -Math.sin(camYaw) * Math.cos(effPitch),
    y: -Math.sin(effPitch),
    z: -Math.cos(camYaw) * Math.cos(effPitch),
  };
  let finalDist = desiredDist;
  const wasmHitT = wasm.raycastCityDist(lookTarget.x, lookTarget.y, lookTarget.z, dirBack.x, dirBack.y, dirBack.z, desiredDist + 0.8);
  if (wasmHitT >= 0) {
    finalDist = Math.max(2.4, wasmHitT - 0.65);
  } else if (!wasm.ready) {
    const hit = raycastCity(city, lookTarget, dirBack, desiredDist + 0.8);
    if (hit) finalDist = Math.max(2.4, hit.t - 0.65);
  }

  if (camShake > 0) camShake = Math.max(0, camShake - dt * 2.1);
  const sx = camShake > 0 ? (Math.random() - 0.5) * camShake * 0.9 : 0;
  const sy = camShake > 0 ? (Math.random() - 0.5) * camShake * 0.75 : 0;

  camPos.x = damp(camPos.x, lookTarget.x + dirBack.x * finalDist + sx, 13, dt);
  camPos.y = damp(camPos.y, Math.max(0.9, lookTarget.y + dirBack.y * finalDist + sy), 13, dt);
  camPos.z = damp(camPos.z, lookTarget.z + dirBack.z * finalDist, 13, dt);
  camTarget.x = damp(camTarget.x, lookTarget.x, 16, dt);
  camTarget.y = damp(camTarget.y, lookTarget.y, 16, dt);
  camTarget.z = damp(camTarget.z, lookTarget.z, 16, dt);
}

window.__HULK_DEBUG__ = {
  getState: () => ({
    started,
    heroMode: hulk.heroMode,
    mode: hulk.mode,
    afterburner: !!hulk.afterburner,
    unibeamTimer: +(hulk.unibeamTimer || 0).toFixed(2),
    pos: { ...hulk.pos },
    speedKph: Math.round(hulk.speedKph),
    altitude: Math.round(hulk.altitude),
    rage: Math.round(hulk.rage),
    smashPoints: hulk.smashPoints,
    carsSmashed: hulk.carsSmashed,
    buildingsDemolished: hulk.buildingsDemolished,
    steelFistsHits: hulk.steelFistsHits,
    hammerHits: hulk.hammerHits,
    holdingCar: !!hulk.heldVehicle,
    threatLevel: mil.threatLevel,
    bossKind: mil.boss ? mil.boss.kind : null,
    bossHp: mil.boss ? mil.boss.hp : null,
    perfTier: renderer.getPerfPreset().id,
    fps: renderer.perf.fps,
    resScale: renderer.perf.resScale,
    drawCalls: renderer.lastDrawCalls,
    wasmReady: wasm.ready,
    wasmBytes: wasm.wasmBytes,
  }),
  startGame,
  toggleHeroMode,
  setPerfTier: (t) => { const p = renderer.setPerfTier(t); hud.setPerfStatus(p, renderer.perf.fps, wasm.ready); return p.id; },
  startChallenge: (t) => { startGame(); startChallenge(mil, t, hulk); },
  instantGloves: () => triggerInstantGloves(),
  hulkHammer: () => triggerInstantHammer(),
  maxRage: () => triggerMaxRage(),
};

let lastTs = performance.now();
function frame(ts) {
  const rawDt = Math.max(0.001, (ts - lastTs) / 1000);
  const dt = clamp(rawDt, 0.001, 0.05);
  lastTs = ts;
  timeSec += dt;
  renderer.recordFrameTime(rawDt);

  let manuallyOrbiting = false;
  if (started) {
    const input = inputCtrl.sample(dt);
    camYaw += input.camYawDelta;
    camPitch = clamp(camPitch + input.camPitchDelta, -0.78, 0.7);
    manuallyOrbiting = input.manuallyOrbiting;
    stepHulkPhysics(hulk, input, city, camYaw, camPitch, dt, mil.enemies);
    updateMilitary(mil, hulk, dt);
    processEvents();
  }

  updateCityWorld(city, dt, (t, d) => {
    mil.events.push({ type: t, ...d });
    if (t === 'building_collapse') {
      const collapsed = city.destructibles.find((x) => x.id === d.id);
      if (collapsed) wasm.setDestructibleActive(collapsed, false);
      hulk.buildingsDemolished += 1;
      hulk.smashPoints += 450;
      hulk.rage = Math.min(hulk.maxRage, hulk.rage + 24);
    }
  });
  audio.update(mil.threatLevel, !!(mil.boss && !mil.boss.defeated), dt, hulk.heroMode === 'ironman');
  updateCamera(dt, manuallyOrbiting);

  wasm.beginFrame();
  renderer.beginFrame();
  if (hulk.heroMode === 'ironman') {
    ironRig.render(renderer, hulk, dt);
    renderIronManProjectiles(renderer, hulk.ironBolts, hulk.ironMissiles);
  } else {
    hulkRig.render(renderer, hulk, dt);
  }
  renderWorld(dt);
  renderer.render(camPos, camTarget, camFov * DEG2RAD, hulk.pos, timeSec);
  hud.update(hulk, mil, renderer.vp, camYaw, canvas.clientWidth, canvas.clientHeight, dt, {
    preset: renderer.getPerfPreset(),
    fps: renderer.perf.fps,
    wasmReady: wasm.ready,
  });

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
