// Main orchestrator for Gagamba Kid: Kalye Skyline (PS2 Spider-Man 2 Homage).
// Ties together WebGL2 rendering, New Manila city, Toto articulated character,
// El Berdugo Symbiote Boss, realistic viscoelastic dual-web physics, unscripted wall faceplants,
// unified Desktop/Mobile-Touch/Gamepad controls, Jeepneys/Cars, missions, VFX, and Web Audio.

import {
  clamp, damp, dampAngle, DEG2RAD, lerp, m4Create, m4FromSegment, m4RotateX,
  m4RotateY, m4RotateZ, m4Scale, m4Translate,
} from './math.js';
import { MeshBuilder, Renderer } from './renderer.js';
import { TEX } from './textures.js';
import { buildCityBatches, generateCity, launchOncomingCarAtPlayer, raycastCity, updateCityActors } from './city.js';
import { TotoCharacter } from './character.js';
import { renderElBerdugoBoss } from './boss.js';
import { renderSkinwalkerBoss, renderSkinwalkerDecoy } from './skinwalker.js';
import { ALIEN_CHATTER, renderAlienEnemy, renderPlasmaBolts, renderUfo } from './aliens.js';
import { createPlayerState, stepPlayerPhysics } from './physics.js';
import { activateCausticPowerup, createMissionManager, MISSION_TYPES, startMission, updateMissions } from './missions.js';
import { AudioEngine } from './audio.js';
import { HUD } from './hud.js';
import { UnifiedInput } from './input.js';
import { GagambaWasmEngine } from './wasm-bridge.js';

// Register offline PWA Service Worker (network-first) for iPhone, Android & Chromebook PWA support
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
}

const canvas = document.getElementById('gl-canvas');
const renderer = new Renderer(canvas);
const city = generateCity();
renderer.setStaticBatches(buildCityBatches(renderer.gl, city, MeshBuilder));
const wasm = new GagambaWasmEngine();
wasm.syncCity(city);
wasm.init('./gagamba_kid_wasm.wasm').then((ok) => {
  if (ok) hud.setPerfStatus(renderer.getPerfPreset(), renderer.perf.fps, true);
});

const toto = new TotoCharacter();
const player = createPlayerState();
const missions = createMissionManager(city);
const audio = new AudioEngine();

let started = false;
let timeSec = 0;

// Dynamic Treyarch Spider-Man 2 Camera State
let camYaw = Math.PI;
let camPitch = -0.18;
let camFov = 60;
let camPos = { x: 0, y: 3.4, z: 12.2 };
let camTarget = { x: 0, y: 1.5, z: 6 };
let camShake = 0;

// Ephemeral VFX
const webBolts = [];
const particles = [];
const debris = [];
const skidMarks = [];
const shockwaves = [];

function spawnParticles(x, y, z, count, color, speed = 6, size = 0.16, life = 0.45) {
  const maxP = renderer.getPerfPreset().maxParticles;
  const scaled = maxP < 70 ? Math.max(4, Math.round(count * 0.55)) : count;
  if (wasm.spawnParticles(x, y, z, scaled, color, speed, size, life, maxP)) return;
  for (let i = 0; i < scaled; i++) {
    if (particles.length >= maxP) particles.shift();
    const a = Math.random() * Math.PI * 2;
    const e = (Math.random() - 0.25) * Math.PI;
    const sp = speed * (0.4 + Math.random() * 0.8);
    particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * sp,
      vy: Math.sin(e) * sp + 1.5,
      vz: Math.sin(a) * Math.cos(e) * sp,
      life, maxLife: life, size, color,
    });
  }
}

function spawnDebris(x, y, z, fx, fz, baseColor, count = 14) {
  const maxD = renderer.getPerfPreset().maxDebris;
  const scaled = maxD < 30 ? Math.max(6, Math.round(count * 0.55)) : count;
  if (wasm.spawnDebris(x, y, z, fx, fz, baseColor, scaled, maxD)) return;
  for (let i = 0; i < scaled; i++) {
    if (debris.length >= maxD) debris.shift();
    const spread = (Math.random() - 0.5) * 10;
    const isGlass = i % 3 === 0;
    const isTire = i === 0 || i === 1;
    debris.push({
      x: x + (Math.random() - 0.5) * 1.4,
      y: y + Math.random() * 0.8,
      z: z + (Math.random() - 0.5) * 1.4,
      vx: -fx * (4 + Math.random() * 8) + fz * spread,
      vy: 5.5 + Math.random() * 8.5,
      vz: -fz * (4 + Math.random() * 8) - fx * spread,
      rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      vrx: (Math.random() - 0.5) * 14, vry: (Math.random() - 0.5) * 14,
      sx: isTire ? 0.55 : (isGlass ? 0.24 : 0.35 + Math.random() * 0.32),
      sy: isTire ? 0.22 : 0.08 + Math.random() * 0.14,
      sz: isTire ? 0.55 : 0.28 + Math.random() * 0.28,
      color: isTire ? [0.14, 0.15, 0.18, 1] : (isGlass ? [0.76, 0.92, 1.0, 1] : baseColor),
      life: 3.4 + Math.random() * 1.6,
    });
  }
}

function spawnShockwave(x, y, z, nx, nz, maxR, color, life = 0.35) {
  shockwaves.push({ x, y, z, nx, nz, r: 0.3, maxR, life, maxLife: life, color });
}

function startGame() {
  if (!started) {
    started = true;
    hud.hideTitle();
    audio.unlock();
  }
}

function triggerIncomingCarCatch() {
  startGame();
  audio.unlock();
  if (player.pos.y > 0.5) {
    player.pos.y = 0;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.mode = 'ground';
  }
  player.carCatchCooldown = 0;
  launchOncomingCarAtPlayer(city, player.pos, player.yaw);
  audio.playCarHorn();
  missions.chatterText = 'BEEP BEEP!! Incoming car — stand your ground and CATCH IT with one arm!';
  missions.chatterTimer = 3.2;
}

function handleInstantHotkeys(code) {
  if (!started && (code === 'Space' || code === 'Enter')) {
    startGame();
    return;
  }
  if (!started) return;
  if (code === 'KeyO') {
    const o = toto.cycleOutfit();
    hud.setOutfitLabel(o.name);
    missions.chatterText = `Switched outfit to ${o.name}!`;
    missions.chatterTimer = 3.0;
    spawnParticles(player.pos.x, player.pos.y + 0.8, player.pos.z, 12, [1, 0.85, 0.2, 1], 4.5, 0.14, 0.45);
  } else if (code === 'KeyT') {
    const p = renderer.cycleTimePreset();
    hud.setTimeLabel(p.name);
    missions.chatterText = `Sky lighting: ${p.name}`;
    missions.chatterTimer = 2.6;
  } else if (code === 'KeyP') {
    renderer.setRetroMode(!renderer.retroMode);
    hud.setRetro(renderer.retroMode);
  } else if (code === 'KeyU') {
    hud.setMuted(audio.toggleMute());
  } else if (code === 'KeyH') {
    hud.toggleControls();
  } else if (code === 'F1') {
    startMission(missions, MISSION_TYPES.BALLOON, player);
  } else if (code === 'F2') {
    startMission(missions, MISSION_TYPES.PANDESAL, player);
  } else if (code === 'F3') {
    startMission(missions, MISSION_TYPES.RINGS, player);
  } else if (code === 'F4') {
    startMission(missions, MISSION_TYPES.CRIME, player);
  } else if (code === 'F5') {
    triggerIncomingCarCatch();
  } else if (code === 'F6') {
    startMission(missions, MISSION_TYPES.BOSS, player);
    audio.playBossRoar();
  } else if (code === 'F7') {
    startMission(missions, MISSION_TYPES.SKINWALKER, player);
    audio.playSkinwalkerWhisper();
  } else if (code === 'F8') {
    startMission(missions, MISSION_TYPES.ALIENS, player);
    audio.playUfoWebLatch();
  } else if (code === 'F9') {
    activateCausticPowerup(missions, player, 'Caustic Black Web-Shooter');
    audio.playCausticPickup();
    spawnParticles(player.pos.x, player.pos.y + 0.9, player.pos.z, 22, [0.46, 1.0, 0.14, 1], 7.5, 0.18, 0.55);
  } else if (code === 'F10') {
    const p = renderer.cyclePerfTier();
    hud.setPerfStatus(p, renderer.perf.fps, wasm.ready);
    missions.chatterText = `Performance Mode: ${p.title}`;
    missions.chatterTimer = 3.0;
  } else if (code === 'KeyM') {
    const order = [
      MISSION_TYPES.BALLOON, MISSION_TYPES.PANDESAL, MISSION_TYPES.RINGS,
      MISSION_TYPES.CRIME, MISSION_TYPES.BOSS, MISSION_TYPES.SKINWALKER, MISSION_TYPES.ALIENS,
    ];
    const curIdx = missions.active ? order.indexOf(missions.active.type) : -1;
    startMission(missions, order[(curIdx + 1) % order.length], player);
  }
}

const hud = new HUD(city, {
  onStartGame: () => startGame(),
  onStartMission: (type) => {
    startGame();
    startMission(missions, type, player);
    if (type === MISSION_TYPES.BOSS) audio.playBossRoar();
    if (type === MISSION_TYPES.SKINWALKER) audio.playSkinwalkerWhisper();
    if (type === MISSION_TYPES.ALIENS) audio.playUfoWebLatch();
  },
  onTriggerCarCatch: () => triggerIncomingCarCatch(),
  onTriggerCaustic: () => {
    startGame();
    audio.unlock();
    activateCausticPowerup(missions, player, 'Caustic Black Web-Shooter');
    audio.playCausticPickup();
    spawnParticles(player.pos.x, player.pos.y + 0.9, player.pos.z, 22, [0.46, 1.0, 0.14, 1], 7.5, 0.18, 0.55);
  },
  onCyclePerf: () => {
    const p = renderer.cyclePerfTier();
    hud.setPerfStatus(p, renderer.perf.fps, wasm.ready);
    missions.chatterText = `Performance Mode: ${p.title}`;
    missions.chatterTimer = 3.0;
  },
  onToggleTouch: () => {
    startGame();
    inputController.setTouchOverlayVisible(!inputController.touchOverlayVisible);
  },
  onToggleRetro: () => {
    renderer.setRetroMode(!renderer.retroMode);
    hud.setRetro(renderer.retroMode);
  },
  onToggleMute: () => {
    audio.unlock();
    hud.setMuted(audio.toggleMute());
  },
});

const inputController = new UnifiedInput(canvas, {
  isStarted: () => started,
  onAnyInteraction: () => audio.unlock(),
  onHotkey: handleInstantHotkeys,
});

hud.setOutfitLabel(toto.getOutfit().name);
hud.setTimeLabel(renderer.getTimePreset().name);
hud.setPerfStatus(renderer.getPerfPreset(), 60, wasm.ready);

// Process simulation events -> audio + comic particles + HUD banners
function processGameEvents() {
  for (const ev of player.events) {
    if (ev.type === 'web_attach') {
      if (ev.caustic) {
        audio.playCausticThwip();
        spawnParticles(ev.anchor.x, ev.anchor.y, ev.anchor.z, 14, [0.46, 1.0, 0.14, 0.98], 6.5, 0.18, 0.48);
        spawnParticles(ev.anchor.x, ev.anchor.y, ev.anchor.z, 8, [0.06, 0.07, 0.08, 0.95], 5.0, 0.16, 0.42);
        hud.flashTrick(ev.anchor?.kind === 'ufo' ? 'CAUSTIC UFO WEB!!' : (ev.webCount === 2 ? 'CAUSTIC MUTUAL 2/2!' : 'CAUSTIC BLACK WEB!'), Math.max(2, ev.conveyorChain));
      } else if (ev.anchor?.kind === 'ufo') {
        audio.playUfoWebLatch();
        spawnParticles(ev.anchor.x, ev.anchor.y, ev.anchor.z, 14, [0.35, 1.0, 0.72, 0.98], 6.5, 0.18, 0.45);
        hud.flashTrick(ev.webCount === 2 ? 'UFO MUTUAL WEB 2/2!' : 'UFO WEB-SWING!!', Math.max(2, ev.conveyorChain));
        missions.chatterText = ALIEN_CHATTER.ufoLatch;
        missions.chatterTimer = 3.6;
      } else {
        audio.playThwip();
        spawnParticles(ev.anchor.x, ev.anchor.y, ev.anchor.z, 8, [1, 1, 1, 0.95], 5, 0.14, 0.35);
        if (ev.webCount === 2) {
          hud.flashTrick('MUTUAL ANCHOR 2/2!', 2);
        } else if (ev.conveyorChain > 1) {
          hud.flashTrick('WEB CHAIN 1/2!', ev.conveyorChain);
        }
      }
    } else if (ev.type === 'dual_web_fire') {
      if (ev.caustic) {
        audio.playCausticThwip();
        hud.flashTrick('CAUSTIC MUTUAL 2/2!', 2);
        spawnParticles(ev.anchor.x, ev.anchor.y, ev.anchor.z, 14, [0.46, 1.0, 0.14, 0.98], 7, 0.18, 0.45);
      } else if (ev.anchor?.kind === 'ufo') {
        audio.playUfoWebLatch();
        hud.flashTrick('UFO MUTUAL WEB 2/2!', 2);
        spawnParticles(ev.anchor.x, ev.anchor.y, ev.anchor.z, 14, [0.35, 1.0, 0.72, 0.98], 7, 0.18, 0.45);
      } else {
        audio.playThwip();
        hud.flashTrick('MUTUAL WEB 2/2!', 2);
        spawnParticles(ev.anchor.x, ev.anchor.y, ev.anchor.z, 10, [0.7, 0.95, 1, 0.95], 6, 0.15, 0.38);
      }
    } else if (ev.type === 'ufo_ride') {
      audio.playCheckpoint();
      hud.flashTrick('SURFING UFO!! +100', 2);
      spawnParticles(ev.x, ev.y, ev.z, 14, [0.35, 1.0, 0.72, 0.95], 6, 0.18, 0.48);
      missions.chatterText = ALIEN_CHATTER.ufoRide;
      missions.chatterTimer = 3.6;
    } else if (ev.type === 'ufo_melee_hit') {
      audio.playPunch(ev.comboStep);
      camShake = 0.35;
      hud.flashTrick('UFO CORE SMASH!', ev.comboStep);
      spawnParticles(ev.x, ev.y, ev.z, 18, [0.35, 1.0, 0.68, 1], 9, 0.22, 0.45);
    } else if (ev.type === 'ufo_web_hit') {
      if (ev.caustic) audio.playCausticThwip();
      else audio.playUfoWebLatch();
      webBolts.push({ from: { ...toto.getWebHandWorldPos(1) }, to: { ...ev.targetPos }, life: 0.28, caustic: !!ev.caustic });
      hud.flashTrick(ev.caustic ? 'CAUSTIC UFO MELT!' : 'UFO WEB-STRIKE!', ev.caustic ? 2 : 1);
      spawnParticles(ev.targetPos.x, ev.targetPos.y, ev.targetPos.z, 16, ev.caustic ? [0.48, 1.0, 0.14, 0.98] : [0.45, 1.0, 0.78, 0.98], 7.5, 0.2, 0.48);
    } else if (ev.type === 'wall_faceplant') {
      audio.playFaceplant();
      camShake = 0.72;
      spawnParticles(ev.x, ev.y, ev.z, 18, [1.0, 0.92, 0.35, 1], 7.5, 0.18, 0.55);
      spawnShockwave(ev.x, ev.y, ev.z, ev.nx, ev.nz, 2.8, [1.0, 0.32, 0.28, 0.92], 0.38);
      missions.bannerText = 'WALL FACEPLANT!! SPLAT!';
      missions.bannerSub = `Bad swing angle (${ev.angleDeg}° @ ${ev.impactKph} KPH) — Tap [SPACE] to recover!`;
      missions.bannerTimer = 2.2;
      missions.chatterText = 'Toto: "ARAY!! Bad angle between web shots — my nose hit the window!!"';
      missions.chatterTimer = 3.5;
    } else if (ev.type === 'conveyor_release') {
      audio.playSwingBoost();
      spawnParticles(player.pos.x, player.pos.y + 0.8, player.pos.z, 8, [0.6, 0.92, 1, 0.9], 6, 0.14, 0.35);
    } else if (ev.type === 'wall_jump') {
      audio.playWallJump(ev.chain || 1);
      hud.flashTrick(ev.chain > 1 ? 'ALLEY WALL-JUMP!' : 'WALL-JUMP!', ev.chain || 1);
      spawnParticles(ev.x, ev.y, ev.z, 14, [0.96, 0.96, 0.92, 0.95], 7.0, 0.18, 0.45);
      spawnShockwave(ev.x + ev.nx * 0.1, ev.y, ev.z + ev.nz * 0.1, ev.nx, ev.nz, 2.2, [1.0, 0.95, 0.72, 0.85], 0.34);
    } else if (ev.type === 'car_catch_start') {
      audio.playCarSkid();
      camShake = 0.45;
      spawnParticles(ev.x, 0.85, ev.z, 20, [1.0, 0.84, 0.28, 1], 8.5, 0.17, 0.42);
      spawnShockwave(ev.x, 0.95, ev.z, Math.sin(player.yaw), Math.cos(player.yaw), 2.8, [1.0, 0.86, 0.32, 0.92], 0.32);
    } else if (ev.type === 'car_skid') {
      skidMarks.push({ x: ev.x, z: ev.z, yaw: Math.atan2(ev.fx, ev.fz), life: 8.0 });
      if (skidMarks.length > 70) skidMarks.shift();
      if (Math.random() < 0.95) {
        spawnParticles(ev.x, 0.16, ev.z, 4, [1.0, 0.74, 0.18, 1], 8.5, 0.14, 0.3);
        spawnParticles(ev.x - ev.fx * 1.4, 0.22, ev.z - ev.fz * 1.4, 2, [0.85, 0.85, 0.88, 0.7], 3.5, 0.24, 0.48);
      }
    } else if (ev.type === 'car_crash') {
      audio.playCarCrash();
      camShake = 0.85;
      const vObj = city.jeepneys.find((c) => c.id === ev.vehicleId);
      spawnDebris(ev.x, ev.y, ev.z, ev.fx || 0, ev.fz || 1, vObj ? vObj.color : [0.9, 0.25, 0.2, 1], 16);
      spawnShockwave(ev.x, ev.y, ev.z, ev.fx || 0, ev.fz || 1, 4.2, [1.0, 0.55, 0.15, 0.95], 0.42);
      spawnParticles(ev.x, ev.y, ev.z, 32, [1.0, 0.62, 0.14, 1], 12.5, 0.25, 0.7);
      spawnParticles(ev.x, ev.y + 0.5, ev.z, 20, [0.22, 0.23, 0.26, 0.9], 6.0, 0.42, 1.05);
      missions.bannerText = ev.kind === 'jeepney' ? 'JEEPNEY CRASHED!!' : 'CAR CRASHED!!';
      missions.bannerSub = 'One-Arm Braced Hero Catch! +250 HERO PTS';
      missions.bannerTimer = 3.2;
      missions.chatterText = 'Bystander: "GRABE!! TOTO CAUGHT THAT CAR WITH ONE ARM AND SMASHED IT!!"';
      missions.chatterTimer = 4.8;
    } else if (ev.type === 'swing_boost') {
      audio.playSwingBoost();
      spawnParticles(player.pos.x, player.pos.y + 0.8, player.pos.z, 10, [0.5, 0.9, 1, 0.9], 8, 0.16, 0.4);
    } else if (ev.type === 'web_zip') {
      audio.playThwip();
      webBolts.push({ from: { ...toto.getWebHandWorldPos(1) }, to: { ...ev.target }, life: 0.25 });
    } else if (ev.type === 'jump') {
      audio.playJump(ev.charged || 0);
      if ((ev.charged || 0) > 0.35) {
        spawnParticles(player.pos.x, player.pos.y + 0.15, player.pos.z, 14, [1, 0.88, 0.3, 0.9], 7, 0.18, 0.45);
      }
    } else if (ev.type === 'trick') {
      audio.playTrick(ev.combo);
      hud.flashTrick(ev.name, ev.combo);
      spawnParticles(player.pos.x, player.pos.y + 0.7, player.pos.z, 8, [1, 0.82, 0.2, 0.9], 5, 0.13, 0.4);
    } else if (ev.type === 'melee_hit') {
      audio.playPunch(ev.comboStep);
      if (ev.comboStep >= 3 || ev.heavy) camShake = 0.28;
      const lbl = ev.heavy ? 'HEAVY HAYMAKER!' : (ev.comboStep === 4 ? 'UPPERCUT LAUNCHER!' : (ev.comboStep === 3 ? 'ROUNDHOUSE KICK!' : 'FIST COMBO!'));
      hud.flashTrick(lbl, ev.comboStep);
      spawnParticles(ev.x, ev.y, ev.z, 14, [1, 0.62, 0.16, 1], 8.5, 0.2, 0.38);
    } else if (ev.type === 'melee_whiff') {
      audio.playPunch(0);
    } else if (ev.type === 'web_shot_hit' || ev.type === 'web_shot') {
      if (ev.caustic) {
        audio.playCausticThwip();
        webBolts.push({ from: { ...toto.getWebHandWorldPos(1) }, to: { ...ev.targetPos }, life: 0.28, caustic: true });
        spawnParticles(ev.targetPos.x, ev.targetPos.y + 0.8, ev.targetPos.z, 14, [0.48, 1.0, 0.14, 0.98], 6.5, 0.18, 0.48);
        spawnParticles(ev.targetPos.x, ev.targetPos.y + 0.8, ev.targetPos.z, 8, [0.05, 0.06, 0.07, 0.95], 5.0, 0.18, 0.45);
        if (ev.type === 'web_shot_hit') hud.flashTrick('CAUSTIC ACID WEB!', 2);
      } else {
        audio.playThwip();
        webBolts.push({ from: { ...toto.getWebHandWorldPos(1) }, to: { ...ev.targetPos }, life: 0.22, caustic: false });
        spawnParticles(ev.targetPos.x, ev.targetPos.y + 0.9, ev.targetPos.z, 8, [1, 1, 1, 0.95], 5, 0.16, 0.4);
      }
    } else if (ev.type === 'perfect_dodge') {
      audio.playTrick(5);
      hud.flashTrick('GAGAMBA-SENSE DODGE! +150', 2);
      spawnParticles(player.pos.x, player.pos.y + 0.9, player.pos.z, 12, [0.35, 0.88, 1, 1], 6, 0.16, 0.4);
    } else if (ev.type === 'reflex_on') {
      audio.playReflex(true);
    } else if (ev.type === 'reflex_off') {
      audio.playReflex(false);
    }
  }

  for (const ev of missions.events) {
    if (ev.type === 'token_collect' || ev.type === 'checkpoint' || ev.type === 'ring_pass') {
      audio.playCheckpoint();
      if (ev.x !== undefined) spawnParticles(ev.x, ev.y, ev.z, 16, [1, 0.88, 0.22, 1], 7, 0.2, 0.55);
    } else if (ev.type === 'mission_complete') {
      audio.playVictory();
      spawnParticles(player.pos.x, player.pos.y + 1.2, player.pos.z, 26, [1, 0.88, 0.24, 1], 9, 0.22, 0.8);
    } else if (ev.type === 'enemy_webbed' || ev.type === 'enemy_ko') {
      audio.playWebWrap();
      spawnParticles(ev.x, ev.y, ev.z, 14, [1, 1, 1, 0.95], 6, 0.2, 0.5);
    } else if (ev.type === 'boss_slam') {
      audio.playBossSlam();
      camShake = 0.72;
      spawnParticles(ev.x, ev.y, ev.z, 24, [1.0, 0.2, 0.22, 1], 10, 0.26, 0.65);
    } else if (ev.type === 'boss_phase2') {
      audio.playBossRoar();
      camShake = 0.6;
      spawnParticles(ev.x, ev.y, ev.z, 30, [0.95, 0.14, 0.2, 1], 11, 0.28, 0.75);
    } else if (ev.type === 'boss_invincible_deflect') {
      audio.playTingle();
      spawnParticles(ev.x, ev.y, ev.z, 14, [1.0, 0.35, 0.35, 1], 8, 0.18, 0.38);
      hud.flashTrick('INVINCIBLE — LURE TO ROOFTOPS!', 1);
    } else if (ev.type === 'boss_invincible' || ev.type === 'boss_predate_start') {
      audio.playBossRoar();
      if (ev.x !== undefined) spawnParticles(ev.x, ev.y, ev.z, 22, [0.96, 0.12, 0.22, 1], 9, 0.24, 0.6);
    } else if (ev.type === 'boss_shield_break') {
      audio.playCheckpoint();
      camShake = 0.45;
      spawnParticles(ev.x, ev.y, ev.z, 28, [0.35, 0.92, 1.0, 1], 10, 0.22, 0.65);
    } else if (ev.type === 'boss_defeated') {
      audio.playVictory();
      camShake = 0.8;
      spawnParticles(ev.x, ev.y, ev.z, 36, [0.1, 0.1, 0.15, 0.95], 11, 0.3, 0.9);
      spawnParticles(ev.x, ev.y, ev.z, 28, [1.0, 0.95, 0.85, 1], 9, 0.22, 0.75);
    } else if (ev.type === 'skinwalker_whisper') {
      audio.playSkinwalkerWhisper();
      if (ev.x !== undefined) spawnParticles(ev.x, ev.y, ev.z, 10, [0.55, 1.0, 0.65, 0.8], 4.5, 0.18, 0.55);
    } else if (ev.type === 'skinwalker_unmask' || ev.type === 'skinwalker_ambush') {
      audio.playSkinwalkerShriek();
      camShake = 0.55;
      spawnParticles(ev.x, ev.y, ev.z, 28, [0.52, 1.0, 0.64, 0.95], 9.5, 0.22, 0.65);
      spawnParticles(ev.x, ev.y, ev.z, 18, [0.88, 0.86, 0.76, 0.9], 7.0, 0.2, 0.55);
      hud.flashTrick(ev.type === 'skinwalker_unmask' ? 'SKINWALKER UNMASKED!' : 'SKINWALKER AMBUSH!', 2);
    } else if (ev.type === 'skinwalker_shed') {
      audio.playSkinwalkerWhisper();
      spawnParticles(ev.x, ev.y, ev.z, 24, [0.46, 0.95, 0.62, 0.85], 8, 0.24, 0.6);
    } else if (ev.type === 'skinwalker_phase2' || ev.type === 'skinwalker_howl') {
      audio.playSkinwalkerHowl();
      camShake = 0.62;
      spawnParticles(ev.x, ev.y, ev.z, 28, [0.54, 1.0, 0.66, 0.95], 11, 0.25, 0.7);
    } else if (ev.type === 'skinwalker_decoy_pop') {
      audio.playSkinwalkerDecoyPop();
      hud.flashTrick('DECOY POPPED! +75', 1);
      spawnParticles(ev.x, ev.y, ev.z, 20, [0.56, 1.0, 0.68, 0.92], 8, 0.2, 0.5);
    } else if (ev.type === 'skinwalker_defeated') {
      audio.playVictory();
      camShake = 0.8;
      spawnParticles(ev.x, ev.y, ev.z, 36, [0.52, 1.0, 0.66, 0.95], 11, 0.28, 0.95);
      spawnParticles(ev.x, ev.y, ev.z, 28, [0.92, 0.90, 0.80, 1], 9, 0.22, 0.8);
    } else if (ev.type === 'alien_laser') {
      audio.playAlienLaser();
    } else if (ev.type === 'ufo_hit') {
      spawnParticles(ev.x, ev.y, ev.z, 16, [0.32, 1.0, 0.66, 1], 8.5, 0.22, 0.48);
    } else if (ev.type === 'ufo_destroyed') {
      audio.playUfoExplode();
      camShake = 0.85;
      spawnShockwave(ev.x, ev.y, ev.z, 0, 1, 7.5, [0.34, 1.0, 0.64, 0.95], 0.5);
      spawnParticles(ev.x, ev.y, ev.z, 40, [0.34, 1.0, 0.62, 1], 13, 0.3, 0.85);
      spawnParticles(ev.x, ev.y, ev.z, 26, [1.0, 0.84, 0.25, 1], 10, 0.25, 0.72);
      hud.flashTrick('UFO CRASHED!! +300', 3);
    } else if (ev.type === 'caustic_pickup') {
      audio.playCausticPickup();
      camShake = 0.32;
      spawnShockwave(ev.x, ev.y, ev.z, 0, 1, 4.5, [0.46, 1.0, 0.14, 0.95], 0.4);
      spawnParticles(ev.x, ev.y, ev.z, 26, [0.48, 1.0, 0.16, 1], 8.5, 0.2, 0.6);
      spawnParticles(ev.x, ev.y, ev.z, 16, [0.05, 0.06, 0.07, 0.95], 6.5, 0.22, 0.55);
      hud.flashTrick('CAUSTIC BLACK WEBS!!', 2);
    } else if (ev.type === 'caustic_sizzle') {
      audio.playCausticSizzle();
      if (ev.x !== undefined) {
        spawnParticles(ev.x, ev.y, ev.z, 10, [0.48, 1.0, 0.14, 0.95], 5.0, 0.18, 0.45);
        spawnParticles(ev.x, ev.y, ev.z, 6, [0.06, 0.08, 0.06, 0.9], 3.8, 0.2, 0.45);
      }
    } else if (ev.type === 'tingle') {
      audio.playTingle();
    }
  }
}

function drawWebStrand(prim, hand, anchor, prog = 1.0, tint = [1, 1, 1, 0.98], caustic = false) {
  const tip = {
    x: lerp(hand.x, anchor.x, prog),
    y: lerp(hand.y, anchor.y, prog),
    z: lerp(hand.z, anchor.z, prog),
  };
  if (caustic) {
    // Pitch-black obsidian caustic web strand wrapped in sizzling neon-lime acid glow!
    renderer.drawUnlit(prim.cyl, m4FromSegment(hand, tip, 0.098), [0.04, 0.05, 0.06, 0.99], { depthWrite: true });
    renderer.drawUnlit(prim.cyl, m4FromSegment(hand, tip, 0.18), [0.46, 1.0, 0.14, 0.55], { additive: true });
  } else {
    renderer.drawUnlit(prim.cyl, m4FromSegment(hand, tip, 0.082), tint, { depthWrite: true });
    renderer.drawUnlit(prim.cyl, m4FromSegment(hand, tip, 0.145), [0.85, 0.96, 1.0, 0.34], { additive: true });
  }

  if (prog > 0.88) {
    const ax = anchor.x + (anchor.nx || 0) * 0.10;
    const ay = anchor.y + (anchor.ny || 0) * 0.10;
    const az = anchor.z + (anchor.nz || 0) * 0.10;
    const splatM = m4Create();
    m4Translate(splatM, ax, ay, az);
    m4Scale(splatM, caustic ? 1.15 : 0.95, caustic ? 1.15 : 0.95, caustic ? 1.15 : 0.95);
    if (caustic) {
      renderer.drawUnlit(prim.sphere, splatM, [0.04, 0.05, 0.06, 0.96], { depthWrite: true });
    } else {
      renderer.drawUnlit(prim.sphere, splatM, [1, 1, 1, 0.95], { additive: true });
    }

    const faceRotY = Math.abs(anchor.nx || 0) > 0.5 ? Math.PI * 0.5 : 0;
    const ringM = m4Create();
    m4Translate(ringM, ax, ay, az);
    if (faceRotY) m4RotateY(ringM, faceRotY);
    m4Scale(ringM, caustic ? 1.65 : 1.35, caustic ? 1.65 : 1.35, 0.22);
    renderer.drawUnlit(prim.ring, ringM, caustic ? [0.48, 1.0, 0.14, 0.95] : [0.96, 0.99, 1, 0.9], { additive: true, cull: false });

    for (let s = 0; s < 3; s++) {
      const spM = m4Create();
      m4Translate(spM, ax, ay, az);
      if (faceRotY) m4RotateY(spM, faceRotY);
      m4RotateZ(spM, (s * Math.PI) / 3);
      m4Scale(spM, caustic ? 3.0 : 2.7, 0.13, 0.13);
      renderer.drawUnlit(prim.box, spM, caustic ? [0.46, 1.0, 0.16, 0.9] : [1, 1, 1, 0.85], { additive: true });
    }
  }
}

// Render dynamic world actors & VFX (Rust WASM frustum + distance + LOD culling!)
function renderDynamicWorld(dt) {
  const prim = renderer.primitives;
  const perfP = renderer.getPerfPreset();
  const camFx = Math.sin(camYaw);
  const camFz = Math.cos(camYaw);
  const sparkMesh = perfP.lowPolyFx ? (prim.spark || prim.sphere) : prim.sphere;

  // 1. Soft ground blob shadow directly under Toto (elevated slightly to avoid any ground z-fight)
  const heightAboveGround = Math.max(0, player.pos.y - player.groundY);
  const shadowScale = clamp(1.35 - heightAboveGround * 0.02, 0.45, 1.35);
  const shadowAlpha = clamp(0.55 - heightAboveGround * 0.01, 0.14, 0.55);
  const blobM = m4Create();
  m4Translate(blobM, player.pos.x, player.groundY + 0.11, player.pos.z);
  m4Scale(blobM, shadowScale, 1, shadowScale);
  renderer.drawUnlit(prim.flatQuad, blobM, [0.02, 0.03, 0.06, shadowAlpha], { softRadial: true, cull: false });

  if (player.chargeJump > 0.04) {
    const r = 0.7 + player.chargeJump * 1.4;
    const cm = m4Create();
    m4Translate(cm, player.pos.x, player.pos.y + 0.16, player.pos.z);
    m4RotateX(cm, Math.PI * 0.5);
    m4Scale(cm, r, r, 0.4);
    renderer.drawUnlit(prim.ring, cm, [1.0, 0.86, 0.18, 0.65], { additive: true, cull: false });
  }

  // Spinning dizzy stars around Toto's head during an unscripted Wall Faceplant!
  if (player.mode === 'faceplant') {
    for (let k = 0; k < 3; k++) {
      const ang = timeSec * 8 + (k * Math.PI * 2) / 3;
      const sm = m4Create();
      m4Translate(sm, toto.headWorld.x + Math.cos(ang) * 0.42, toto.headWorld.y + 0.34, toto.headWorld.z + Math.sin(ang) * 0.42);
      m4Scale(sm, 0.16, 0.16, 0.16);
      renderer.drawUnlit(prim.sphere, sm, [1.0, 0.92, 0.22, 0.95], { additive: true });
    }
  }

  // Gagamba-Sense wavy danger tingle rings
  if (player.tingleTimer > 0) {
    for (let k = 0; k < 2; k++) {
      const pulse = ((timeSec * 6 + k * 0.5) % 1);
      const tm = m4Create();
      m4Translate(tm, toto.headWorld.x, toto.headWorld.y + 0.12, toto.headWorld.z);
      m4RotateY(tm, camYaw + k * 0.7);
      m4Scale(tm, 0.45 + pulse * 0.55, 0.45 + pulse * 0.55, 0.2);
      renderer.drawUnlit(prim.ring, tm, [1.0, 0.22, 0.35, 0.85 * (1 - pulse)], { additive: true, cull: false });
    }
  }

  // 2. Active Building & Moving UFO Web Lines (1-at-a-time, strict 2-web mutual-anchoring limit + Caustic Black Webs!)
  const playerCaustic = player.causticTimer > 0;
  if (player.mode === 'swing' && player.webs.length > 0) {
    for (let i = 0; i < player.webs.length; i++) {
      const w = player.webs[i];
      const hand = toto.getWebHandWorldPos(w.hand);
      const isSecond = player.webs.length === 2 && i === 0;
      const isCausticStrand = !!(w.caustic || playerCaustic);
      const tint = w.anchor.kind === 'ufo'
        ? [0.68, 1.0, 0.88, 0.98]
        : (isSecond
          ? [0.80, 0.96, 1.0, 0.94]
          : (player.webTension > 0.5 ? [1.0, 0.95, 0.82, 0.98] : [1.0, 1.0, 1.0, 0.98]));
      drawWebStrand(prim, hand, w.anchor, clamp(w.shootProgress, 0.08, 1), tint, isCausticStrand);
    }
  }

  if (player.mode === 'zip' && player.zipTarget) {
    if (playerCaustic) {
      renderer.drawUnlit(prim.cyl, m4FromSegment(toto.leftHandWorld, player.zipTarget, 0.06), [0.04, 0.05, 0.06, 0.98], { depthWrite: true });
      renderer.drawUnlit(prim.cyl, m4FromSegment(toto.rightHandWorld, player.zipTarget, 0.06), [0.04, 0.05, 0.06, 0.98], { depthWrite: true });
      renderer.drawUnlit(prim.cyl, m4FromSegment(toto.leftHandWorld, player.zipTarget, 0.11), [0.46, 1.0, 0.14, 0.55], { additive: true });
      renderer.drawUnlit(prim.cyl, m4FromSegment(toto.rightHandWorld, player.zipTarget, 0.11), [0.46, 1.0, 0.14, 0.55], { additive: true });
    } else {
      renderer.drawUnlit(prim.cyl, m4FromSegment(toto.leftHandWorld, player.zipTarget, 0.046), [0.96, 0.98, 1, 0.9]);
      renderer.drawUnlit(prim.cyl, m4FromSegment(toto.rightHandWorld, player.zipTarget, 0.046), [0.96, 0.98, 1, 0.9]);
    }
  }

  for (let i = webBolts.length - 1; i >= 0; i--) {
    const b = webBolts[i];
    b.life -= dt;
    if (b.life <= 0) { webBolts.splice(i, 1); continue; }
    if (b.caustic) {
      renderer.drawUnlit(prim.cyl, m4FromSegment(b.from, b.to, 0.085), [0.04, 0.05, 0.06, clamp(b.life / 0.25, 0, 1)], { depthWrite: true });
      renderer.drawUnlit(prim.cyl, m4FromSegment(b.from, b.to, 0.16), [0.48, 1.0, 0.14, (b.life / 0.28) * 0.85], { additive: true });
    } else {
      renderer.drawUnlit(prim.cyl, m4FromSegment(b.from, b.to, 0.06), [0.96, 0.99, 1, b.life / 0.25], { additive: true });
    }
  }

  // 3. 28 Living Manila Street Cars/Taxis & Festive Philippine Jeepneys (Rust WASM frustum + LOD!)
  for (const j of city.jeepneys) {
    const lod = wasm.cullEntity(j.x, j.z, camPos.x, camPos.z, camFx, camFz, perfP.drawDist, perfP.detailDist);
    if (lod === 0) continue;
    const base = m4Create();
    m4Translate(base, j.x, j.y || 0, j.z);
    m4RotateY(base, j.yaw);
    if (j.pitch) m4RotateX(base, j.pitch);
    if (j.roll) m4RotateZ(base, j.roll);

    const crumple = j.crumple || 0;
    const hazardBlink = j.crashed && Math.sin(timeSec * 14) > 0;

    if (j.crashed && lod === 2 && Math.random() < 0.25) {
      const fx = Math.sin(j.yaw), fz = Math.cos(j.yaw);
      spawnParticles(
        j.x + fx * (j.halfL * 0.85) + (Math.random() - 0.5) * 0.6,
        1.35 + (j.y || 0),
        j.z + fz * (j.halfL * 0.85) + (Math.random() - 0.5) * 0.6,
        1, [0.32, 0.34, 0.38, 0.72], 2.2, 0.38, 0.85,
      );
    }

    if (j.kind === 'car') {
      const chassis = new Float32Array(base);
      m4Translate(chassis, 0, 0.78, -0.1);
      m4Scale(chassis, 1.92, 0.76, 4.15 - crumple * 0.38);
      renderer.drawMesh(prim.box, chassis, { texId: TEX.WHITE, tint: j.color, rim: 0.45, castShadow: lod === 2 });

      const cabin = new Float32Array(base);
      m4Translate(cabin, 0, 1.42, -0.25);
      m4Scale(cabin, 1.66, 0.66, 2.05);
      renderer.drawMesh(prim.box, cabin, {
        texId: TEX.WHITE, tint: j.crashed ? [0.09, 0.11, 0.15, 1] : [0.18, 0.26, 0.36, 1], rim: 0.55, castShadow: false,
      });

      if (lod === 2) {
        const hood = new Float32Array(base);
        m4Translate(hood, 0, 1.04 + crumple * 0.36, 1.38 - crumple * 0.32);
        if (crumple > 0.05) m4RotateX(hood, -crumple * 0.74);
        m4Scale(hood, 1.78, 0.24, 1.35);
        renderer.drawMesh(prim.box, hood, { texId: TEX.WHITE, tint: j.color, rim: 0.5, castShadow: false });

        if (j.crashed) {
          const eng = new Float32Array(base);
          m4Translate(eng, 0, 0.98, 1.55);
          m4Scale(eng, 1.15, 0.35, 0.65);
          renderer.drawMesh(prim.box, eng, { texId: TEX.WHITE, tint: [0.16, 0.14, 0.15, 1], castShadow: false });
          if (Math.sin(timeSec * 22 + j.id) > -0.2) {
            const fl = new Float32Array(base);
            m4Translate(fl, 0, 1.15, 1.62);
            m4Scale(fl, 0.55, 0.45, 0.55);
            renderer.drawUnlit(sparkMesh, fl, [1.0, 0.55, 0.12, 0.78], { additive: true });
          }
        }

        const roofCap = new Float32Array(base);
        m4Translate(roofCap, 0, 1.77, -0.25);
        m4Scale(roofCap, 1.6, 0.09, 1.88);
        renderer.drawMesh(prim.box, roofCap, { texId: TEX.WHITE, tint: j.color, castShadow: false });

        if (j.id % 3 === 1) {
          const sign = new Float32Array(base);
          m4Translate(sign, 0, 1.94, -0.15);
          m4Scale(sign, 0.62, 0.24, 0.28);
          renderer.drawMesh(prim.box, sign, { texId: TEX.WHITE, tint: [1, 0.9, 0.25, 1], emissive: 0.85, castShadow: false });
        }

        const bump = new Float32Array(base);
        m4Translate(bump, 0, 0.58, 2.05 - crumple * 0.28);
        m4Scale(bump, 1.86, 0.28, 0.16);
        renderer.drawMesh(prim.box, bump, { texId: TEX.WHITE, tint: [0.76, 0.8, 0.86, 1], castShadow: false });

        for (const wx of [-0.95, 0.95]) {
          for (const wz of [-1.25, 1.32]) {
            const w = new Float32Array(base);
            m4Translate(w, wx, 0.38, wz);
            m4RotateZ(w, Math.PI * 0.5);
            m4Scale(w, 0.72, 0.26, 0.72);
            renderer.drawMesh(prim.cyl, w, { texId: TEX.WHITE, tint: [0.12, 0.13, 0.16, 1], castShadow: false });
          }
        }
        for (const hx of [-0.66, 0.66]) {
          const hl = new Float32Array(base);
          m4Translate(hl, hx, 0.82, 2.02 - crumple * 0.26);
          m4Scale(hl, 0.28, 0.2, 0.1);
          const hCol = hazardBlink ? [1.0, 0.45, 0.08, 1] : [1, 0.94, 0.68, 1];
          renderer.drawMesh(sparkMesh, hl, { texId: TEX.WHITE, tint: hCol, emissive: 0.95, castShadow: false });
        }
      }
    } else {
      const body = new Float32Array(base);
      m4Translate(body, 0, 1.35, -0.3);
      m4Scale(body, 2.1, 1.65, 4.4);
      renderer.drawMesh(prim.box, body, { texId: TEX.JEEPNEY_LIVERY, tint: [1, 1, 1, 1], rim: 0.3, castShadow: lod === 2 });

      const hood = new Float32Array(base);
      m4Translate(hood, 0, 1.0 + crumple * 0.18, 2.45 - crumple * 0.25);
      if (crumple > 0.05) m4RotateX(hood, -crumple * 0.42);
      m4Scale(hood, 1.85, 1.05, 1.45 - crumple * 0.25);
      renderer.drawMesh(prim.box, hood, { texId: TEX.WHITE, tint: j.color, rim: 0.45, castShadow: false });

      if (lod === 2) {
        const roof = new Float32Array(base);
        m4Translate(roof, 0, 2.24, -0.2);
        m4Scale(roof, 2.16, 0.16, 4.6);
        renderer.drawMesh(prim.box, roof, { texId: TEX.WHITE, tint: [0.95, 0.96, 0.98, 1], castShadow: false });

        const grille = new Float32Array(base);
        m4Translate(grille, 0, 0.92, 3.2 - crumple * 0.35);
        m4Scale(grille, 1.65, 0.55, 0.12);
        renderer.drawMesh(prim.box, grille, { texId: TEX.WHITE, tint: [0.85, 0.88, 0.92, 1], rim: 0.6, castShadow: false });

        for (const wx of [-1.05, 1.05]) {
          for (const wz of [-1.7, 2.1]) {
            const w = new Float32Array(base);
            m4Translate(w, wx, 0.44, wz);
            m4RotateZ(w, Math.PI * 0.5);
            m4Scale(w, 0.82, 0.28, 0.82);
            renderer.drawMesh(prim.cyl, w, { texId: TEX.WHITE, tint: [0.14, 0.15, 0.18, 1], castShadow: false });
          }
        }
        for (const hx of [-0.62, 0.62]) {
          const hl = new Float32Array(base);
          m4Translate(hl, hx, 1.05, 3.24 - crumple * 0.35);
          m4Scale(hl, 0.24, 0.24, 0.1);
          const hCol = hazardBlink ? [1.0, 0.45, 0.08, 1] : [1, 0.94, 0.65, 1];
          renderer.drawMesh(sparkMesh, hl, { texId: TEX.WHITE, tint: hCol, emissive: 0.9, castShadow: false });
        }
      }
    }
  }

  // 4. Neighborhood Pedestrians (frustum + LOD culled in Rust WASM!)
  for (const ped of city.pedestrians) {
    const lod = wasm.cullEntity(ped.x, ped.z, camPos.x, camPos.z, camFx, camFz, Math.min(95, perfP.drawDist), Math.min(40, perfP.detailDist));
    if (lod === 0) continue;
    const sc = ped.isKid ? 0.78 : 1.0;
    const m = m4Create();
    m4Translate(m, ped.x, 0, ped.z);
    m4RotateY(m, ped.yaw);
    if ((ped.predatedTimer || 0) > 0) {
      m4RotateX(m, Math.PI * 0.45);
      m4Translate(m, 0, -0.5, 0.4);
    }
    m4Scale(m, sc, sc, sc);

    const legM = new Float32Array(m);
    m4Translate(legM, 0, 0.42, 0); m4Scale(legM, 0.34, 0.82, 0.24);
    renderer.drawMesh(prim.box, legM, { texId: TEX.WHITE, tint: [0.22, 0.26, 0.36, 1], castShadow: false });
    const torM = new Float32Array(m);
    m4Translate(torM, 0, 1.12, 0); m4Scale(torM, 0.42, 0.62, 0.26);
    renderer.drawMesh(prim.box, torM, { texId: TEX.WHITE, tint: ped.shirt, castShadow: false });
    const hdM = new Float32Array(m);
    m4Translate(hdM, 0, 1.62, 0); m4Scale(hdM, 0.32, 0.34, 0.31);
    renderer.drawMesh(lod === 2 ? prim.sphere : sparkMesh, hdM, { texId: TEX.WHITE, tint: ped.skin, castShadow: false });
    if (lod === 2) {
      const hrM = new Float32Array(m);
      m4Translate(hrM, 0, 1.72, -0.02); m4Scale(hrM, 0.33, 0.2, 0.32);
      renderer.drawMesh(prim.sphere, hrM, { texId: TEX.WHITE, tint: [0.08, 0.07, 0.07, 1], castShadow: false });
      if (ped.cheerTimer > 0) {
        for (const s of [-1, 1]) {
          const am = new Float32Array(m);
          m4Translate(am, s * 0.28, 1.56 + Math.sin(timeSec * 12 + s) * 0.08, 0);
          m4RotateZ(am, s * -0.4); m4Scale(am, 0.1, 0.46, 0.1);
          renderer.drawMesh(prim.cyl, am, { texId: TEX.WHITE, tint: ped.skin, castShadow: false });
        }
      }
    }
  }

  // 5. 18 Spinning Golden PS2 Skyscraper Tokens
  for (const tok of city.tokens) {
    if (tok.collected) continue;
    if (Math.abs(tok.x - player.pos.x) > 180 || Math.abs(tok.z - player.pos.z) > 180) continue;
    const bob = Math.sin(timeSec * 3.2 + tok.x) * 0.35;
    const tm = m4Create();
    m4Translate(tm, tok.x, tok.y + bob, tok.z);
    m4RotateY(tm, timeSec * 2.4);
    m4Scale(tm, 0.9, 0.9, 0.35);
    renderer.drawMesh(prim.ring, tm, { texId: TEX.WHITE, tint: [1.0, 0.84, 0.16, 1], emissive: 0.75, castShadow: false });
    const core = m4Create();
    m4Translate(core, tok.x, tok.y + bob, tok.z);
    m4RotateY(core, -timeSec * 2.4);
    m4Scale(core, 0.65, 0.65, 0.28);
    renderer.drawMesh(prim.box, core, { texId: TEX.WHITE, tint: [0.95, 0.2, 0.22, 1], emissive: 0.65, castShadow: false });
  }

  // 5b. Collectible Caustic Black Web-Shooter Powerup Pods & Bubbling Caustic Acid Puddles!
  if (city.powerups) {
    for (const pw of city.powerups) {
      if (pw.respawnTimer > 0) continue;
      if (Math.abs(pw.x - player.pos.x) > 165 || Math.abs(pw.z - player.pos.z) > 165) continue;
      const bob = Math.sin(timeSec * 3.8 + pw.id) * 0.28;
      const py = pw.y + bob;

      // Obsidian black core canister
      const cm = m4Create();
      m4Translate(cm, pw.x, py, pw.z);
      m4RotateY(cm, timeSec * 2.2);
      m4Scale(cm, 0.92, 0.92, 0.92);
      renderer.drawMesh(prim.sphere, cm, { texId: TEX.WHITE, tint: [0.05, 0.06, 0.07, 1], rim: 0.9 });

      // Two tilted counter-spinning neon-lime caustic rings!
      for (const tilt of [0.65, -0.65]) {
        const rm = m4Create();
        m4Translate(rm, pw.x, py, pw.z);
        m4RotateY(rm, timeSec * (tilt > 0 ? 3.2 : -2.6));
        m4RotateX(rm, tilt);
        m4Scale(rm, 1.38, 1.38, 0.26);
        renderer.drawUnlit(prim.ring, rm, [0.46, 1.0, 0.14, 0.95], { additive: true, cull: false });
      }
      const halo = m4Create();
      m4Translate(halo, pw.x, py, pw.z);
      const hs = 1.65 + Math.sin(timeSec * 6 + pw.id) * 0.16;
      m4Scale(halo, hs, hs, hs);
      renderer.drawUnlit(prim.sphere, halo, [0.42, 1.0, 0.12, 0.22], { additive: true });
    }
  }

  if (missions.causticPuddles && missions.causticPuddles.length > 0) {
    for (const pd of missions.causticPuddles) {
      const fade = clamp(pd.life / 1.4, 0, 1);
      const pulse = 1 + Math.sin(timeSec * 9 + pd.x) * 0.06;
      const pm = m4Create();
      m4Translate(pm, pd.x, pd.y + 0.12, pd.z);
      m4Scale(pm, pd.r * 1.9 * pulse, 1, pd.r * 1.9 * pulse);
      renderer.drawUnlit(prim.flatQuad, pm, [0.03, 0.05, 0.03, 0.86 * fade], { softRadial: true, cull: false });

      const rim = m4Create();
      m4Translate(rim, pd.x, pd.y + 0.16, pd.z);
      m4RotateX(rim, Math.PI * 0.5);
      m4Scale(rim, pd.r * 0.92 * pulse, pd.r * 0.92 * pulse, 0.3);
      renderer.drawUnlit(prim.ring, rim, [0.46, 1.0, 0.14, 0.82 * fade], { additive: true, cull: false });

      if (Math.random() < 0.22) {
        particles.push({
          x: pd.x + (Math.random() - 0.5) * pd.r * 1.3,
          y: pd.y + 0.2,
          z: pd.z + (Math.random() - 0.5) * pd.r * 1.3,
          vx: (Math.random() - 0.5) * 0.8, vy: 2.2 + Math.random() * 2.0, vz: (Math.random() - 0.5) * 0.8,
          life: 0.5, maxLife: 0.5, size: 0.16, color: [0.48, 1.0, 0.16, 0.92],
        });
      }
    }
  }

  // Visual caustic black-and-lime sizzling aura on any corroding enemy, boss, or UFO!
  for (const e of missions.enemies) {
    if (!e.defeated && (e.causticBurnTimer || 0) > 0) {
      const am = m4Create();
      m4Translate(am, e.pos.x, e.pos.y + (e.isBoss ? 1.45 : 1.0), e.pos.z);
      const sc = e.isBoss ? 2.15 : 1.25;
      m4Scale(am, sc, sc * 1.15, sc);
      renderer.drawUnlit(prim.sphere, am, [0.46, 1.0, 0.14, 0.28 + Math.sin(timeSec * 14) * 0.08], { additive: true });
    }
  }

  // 6. Active Mission Objects + EL BERDUGO SYMBIOTE BOSS!
  if (missions.balloonObj) {
    const b = missions.balloonObj;
    const bm = m4Create();
    m4Translate(bm, b.x, b.y, b.z);
    m4Scale(bm, 1.35, 1.65, 1.35);
    renderer.drawMesh(prim.sphere, bm, { texId: TEX.WHITE, tint: b.color, emissive: 0.35, rim: 0.7 });
    const strM = m4FromSegment({ x: b.x, y: b.y - 0.8, z: b.z }, { x: b.x, y: b.y - 2.6, z: b.z }, 0.035);
    renderer.drawUnlit(prim.cyl, strM, [1, 1, 1, 0.85]);
  }

  if (missions.rings.length > 0 && missions.active?.type === MISSION_TYPES.RINGS) {
    for (const r of missions.rings) {
      if (r.passed) continue;
      const isNext = r.idx === missions.active.index;
      const rm = m4Create();
      m4Translate(rm, r.x, r.y, r.z);
      m4RotateY(rm, timeSec * (isNext ? 2.2 : 0.8));
      const sc = isNext ? 3.8 : 2.8;
      m4Scale(rm, sc, sc, sc);
      const col = isNext ? [1.0, 0.84, 0.16, 0.92] : [0.68, 0.35, 1.0, 0.45];
      renderer.drawUnlit(prim.ring, rm, col, { additive: true, cull: false });
    }
  }

  // Always render El Berdugo, Anino the Skinwalker, and New Manila's Gliding UFO Fleet!
  if (city.ufos) {
    for (const u of city.ufos) {
      if (u.destroyed) continue;
      const tethered = player.mode === 'swing' && player.webs.some((w) => w.anchor.ufoId === u.id);
      renderUfo(renderer, u, timeSec, tethered);
    }
  }
  if (missions.plasmaBolts && missions.plasmaBolts.length > 0) {
    renderPlasmaBolts(renderer, missions.plasmaBolts);
  }
  if (missions.boss && !missions.boss.defeated) {
    renderElBerdugoBoss(renderer, missions.boss, timeSec);
  }
  if (missions.skinwalker && !missions.skinwalker.defeated) {
    renderSkinwalkerBoss(renderer, missions.skinwalker, timeSec, player.reflexActive);
  }

  // Render Street Patrol Enemies, Alien Invaders & Skinwalker Mimic Decoys
  for (const e of missions.enemies) {
    if (e.isBoss) continue;
    if (e.isSkinwalkerDecoy) {
      renderSkinwalkerDecoy(renderer, e, timeSec);
      continue;
    }
    if (e.isAlien) {
      renderAlienEnemy(renderer, e, timeSec);
      continue;
    }
    const em = m4Create();
    m4Translate(em, e.pos.x, e.pos.y, e.pos.z);
    m4RotateY(em, e.yaw);

    if (e.defeated) {
      const coc = new Float32Array(em);
      m4Translate(coc, 0, 0.85, 0);
      m4Scale(coc, 0.82, 1.6, 0.82);
      renderer.drawMesh(prim.sphere, coc, { texId: TEX.WHITE, tint: [0.96, 0.98, 1.0, 1], rim: 0.55 });
      continue;
    }

    const flash = e.windupTimer > 0 ? 0.85 : 0;
    const tint = e.windupTimer > 0 ? [1.0, 0.25, 0.22, 1] : e.color;

    if (e.kind === 'drone') {
      const dm = new Float32Array(em);
      m4Scale(dm, 1.1, 0.72, 1.1);
      renderer.drawMesh(prim.sphere, dm, { texId: TEX.WHITE, tint, emissive: 0.3 + flash });
      const ring = new Float32Array(em);
      m4RotateX(ring, Math.PI * 0.5);
      m4RotateZ(ring, timeSec * 7);
      m4Scale(ring, 0.95, 0.95, 0.25);
      renderer.drawUnlit(prim.ring, ring, [1, 0.45, 0.12, 0.85], { additive: true, cull: false });
    } else {
      const leg = new Float32Array(em);
      m4Translate(leg, 0, 0.45, 0); m4Scale(leg, 0.42, 0.9, 0.3);
      renderer.drawMesh(prim.box, leg, { texId: TEX.WHITE, tint: [0.16, 0.18, 0.24, 1] });
      const body = new Float32Array(em);
      m4Translate(body, 0, 1.22, 0); m4Scale(body, 0.56, 0.72, 0.34);
      renderer.drawMesh(prim.box, body, { texId: TEX.WHITE, tint, emissive: flash });
      const head = new Float32Array(em);
      m4Translate(head, 0, 1.78, 0); m4Scale(head, 0.34, 0.36, 0.34);
      renderer.drawMesh(prim.sphere, head, { texId: TEX.WHITE, tint: [0.58, 0.42, 0.32, 1] });
    }

    if (e.webbed > 0) {
      const wm = new Float32Array(em);
      m4Translate(wm, 0, 1.1, 0); m4Scale(wm, 0.75, 0.5, 0.75);
      renderer.drawUnlit(prim.sphere, wm, [1, 1, 1, 0.55]);
    }
  }

  // Vertical PS2 Waypoint Light Pillar (hidden on Boss, Skinwalker & Aliens so silhouettes & UFO tractor beams stay crisp!)
  if (missions.beacon && missions.active?.type !== MISSION_TYPES.BOSS && missions.active?.type !== MISSION_TYPES.SKINWALKER && missions.active?.type !== MISSION_TYPES.ALIENS) {
    const bc = missions.beacon;
    const pillar = m4Create();
    m4Translate(pillar, bc.x, bc.y + 42, bc.z);
    m4Scale(pillar, 2.2, 84, 2.2);
    renderer.drawUnlit(prim.cyl, pillar, [bc.color[0], bc.color[1], bc.color[2], 0.22], { additive: true, cull: false });

    const ring = m4Create();
    m4Translate(ring, bc.x, bc.y + 0.35, bc.z);
    m4RotateX(ring, Math.PI * 0.5);
    const pulse = 2.6 + Math.sin(timeSec * 5) * 0.45;
    m4Scale(ring, pulse, pulse, 0.5);
    renderer.drawUnlit(prim.ring, ring, [bc.color[0], bc.color[1], bc.color[2], 0.75], { additive: true, cull: false });
  }

  // 7. Particles, Skid Marks, Car Debris & Shockwaves (Zero-GC Rust WASM linear memory kernel!)
  if (player.speedKph > 65 && Math.random() < (perfP.lowPolyFx ? 0.35 : 0.65)) {
    spawnParticles(
      player.pos.x + (Math.random() - 0.5) * 4.5,
      player.pos.y + 1.0 + (Math.random() - 0.5) * 3.0,
      player.pos.z + (Math.random() - 0.5) * 4.5,
      1, [0.92, 0.97, 1, 0.55], 3.0, 0.08, 0.22,
    );
  }
  const wasmVfxOk = wasm.stepAndRenderVfx(dt, camPos.x, camPos.z, camFx, camFz, perfP.drawDist, renderer, prim);
  if (!wasmVfxOk) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      const t = pt.life / pt.maxLife;
      const pm = m4Create();
      m4Translate(pm, pt.x, pt.y, pt.z);
      const s = pt.size * (0.4 + t * 0.8);
      m4Scale(pm, s, s, s);
      renderer.drawUnlit(sparkMesh, pm, [pt.color[0], pt.color[1], pt.color[2], pt.color[3] * t], { additive: true });
    }
  }

  for (let i = skidMarks.length - 1; i >= 0; i--) {
    const sm = skidMarks[i];
    sm.life -= dt;
    if (sm.life <= 0) { skidMarks.splice(i, 1); continue; }
    const a = clamp(sm.life / 3.0, 0, 0.62);
    for (const side of [-0.26, 0.26]) {
      const m = m4Create();
      m4Translate(m, sm.x + Math.cos(sm.yaw) * side, 0.095, sm.z - Math.sin(sm.yaw) * side);
      m4RotateY(m, sm.yaw);
      m4Scale(m, 0.16, 1, 0.55);
      renderer.drawUnlit(prim.flatQuad, m, [0.06, 0.06, 0.07, a], { cull: false });
    }
  }

  if (!wasmVfxOk) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt;
      if (d.life <= 0) { debris.splice(i, 1); continue; }
      d.vy -= 24 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.08) {
        d.y = 0.08;
        d.vy = Math.abs(d.vy) > 1.8 ? -d.vy * 0.42 : 0;
        d.vx *= 0.72; d.vz *= 0.72; d.vrx *= 0.6; d.vry *= 0.6;
      }
      d.rx += d.vrx * dt; d.ry += d.vry * dt;
      const dm = m4Create();
      m4Translate(dm, d.x, d.y, d.z);
      m4RotateY(dm, d.ry); m4RotateX(dm, d.rx);
      m4Scale(dm, d.sx, d.sy, d.sz);
      renderer.drawMesh(prim.box, dm, { texId: TEX.WHITE, tint: d.color, rim: 0.45, castShadow: false });
    }
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt;
    if (sw.life <= 0) { shockwaves.splice(i, 1); continue; }
    const p = 1 - sw.life / sw.maxLife;
    const r = lerp(0.35, sw.maxR, p);
    const m = m4Create();
    m4Translate(m, sw.x, sw.y, sw.z);
    m4RotateY(m, Math.atan2(sw.nx, sw.nz));
    m4Scale(m, r, r, 0.25);
    renderer.drawUnlit(prim.ring, m, [sw.color[0], sw.color[1], sw.color[2], sw.color[3] * (1 - p)], { additive: true, cull: false });
  }
}

function updateCamera(dt, manuallyOrbiting) {
  if (!started) {
    camYaw = Math.PI + Math.sin(timeSec * 0.28) * 0.55;
    camPitch = -0.14;
    const target = { x: player.pos.x, y: player.pos.y + 1.15, z: player.pos.z };
    const dist = 4.6;
    camPos.x = target.x - Math.sin(camYaw) * Math.cos(camPitch) * dist;
    camPos.y = target.y - Math.sin(camPitch) * dist + 0.55;
    camPos.z = target.z - Math.cos(camYaw) * Math.cos(camPitch) * dist;
    camTarget = target;
    camFov = 54;
    return;
  }

  if (player.mode === 'car_catch') {
    const heroYaw = player.yaw + 1.18;
    camYaw = dampAngle(camYaw, heroYaw, 9, dt);
    camFov = damp(camFov, player.carCatchPhase === 'crash' ? 58 : 50, 9, dt);
  } else if (player.mode === 'wall' || player.mode === 'faceplant') {
    // Frame cleanly behind Toto looking at the skyscraper wall during climb/faceplant!
    const n = player.mode === 'faceplant' ? player.faceplantNormal : player.wallNormal;
    if (!manuallyOrbiting) {
      const wallCamYaw = Math.atan2(-n.x, -n.z);
      camYaw = dampAngle(camYaw, wallCamYaw, 4.5, dt);
    }
  } else if (missions.skinwalker && !missions.skinwalker.defeated && missions.skinwalker.form === 'true' && !manuallyOrbiting && Math.hypot(player.vel.x, player.vel.z) < 8) {
    // Subtle boss framing lock once Anino unmasks into True Form!
    const dx = missions.skinwalker.pos.x - player.pos.x;
    const dz = missions.skinwalker.pos.z - player.pos.z;
    if (Math.hypot(dx, dz) < 26) {
      camYaw = dampAngle(camYaw, Math.atan2(dx, dz), 3.0, dt);
    }
  } else if (missions.boss && !missions.boss.defeated && !manuallyOrbiting && Math.hypot(player.vel.x, player.vel.z) < 8) {
    // Subtle boss framing lock during fist-fights so El Berdugo stays in view!
    const dx = missions.boss.pos.x - player.pos.x;
    const dz = missions.boss.pos.z - player.pos.z;
    if (Math.hypot(dx, dz) < 26) {
      camYaw = dampAngle(camYaw, Math.atan2(dx, dz), 3.0, dt);
    }
  }

  const hSpd = Math.hypot(player.vel.x, player.vel.z);
  if (player.mode !== 'car_catch' && player.mode !== 'wall' && player.mode !== 'faceplant' && !manuallyOrbiting && hSpd > 6.5) {
    const velYaw = Math.atan2(player.vel.x, player.vel.z);
    camYaw = dampAngle(camYaw, velYaw, player.mode === 'swing' ? 2.4 : 1.5, dt);
  }

  const speedRatio = clamp(player.speedKph / 130, 0, 1);
  if (player.mode !== 'car_catch') {
    const desiredFov = 58 + speedRatio * 20 + (player.diving ? 6 : 0);
    camFov = damp(camFov, desiredFov, 6, dt);
  }

  const desiredDist = player.mode === 'car_catch' ? 4.4 : ((player.mode === 'swing' ? 6.8 : 5.4) + speedRatio * 2.4);
  const pitchAdj = player.mode === 'car_catch' ? -0.05 : (player.diving ? -0.42 : (player.mode === 'swing' ? -0.06 : 0));
  const effPitch = clamp(camPitch + pitchAdj, -0.82, 0.72);

  const lookTarget = {
    x: player.pos.x + player.vel.x * 0.045,
    y: player.pos.y + 1.15 + clamp(player.vel.y * 0.03, -0.6, 0.8),
    z: player.pos.z + player.vel.z * 0.045,
  };

  const dirBack = {
    x: -Math.sin(camYaw) * Math.cos(effPitch),
    y: -Math.sin(effPitch),
    z: -Math.cos(camYaw) * Math.cos(effPitch),
  };

  let finalDist = desiredDist;
  const wasmHitT = wasm.raycastCityDist(lookTarget.x, lookTarget.y, lookTarget.z, dirBack.x, dirBack.y, dirBack.z, desiredDist + 0.6);
  if (wasmHitT >= 0) {
    finalDist = Math.max(1.6, wasmHitT - 0.55);
  } else if (!wasm.ready) {
    const hit = raycastCity(city, lookTarget, dirBack, desiredDist + 0.6);
    if (hit) {
      finalDist = Math.max(1.6, hit.t - 0.55);
    }
  }

  if (camShake > 0) camShake = Math.max(0, camShake - dt * 1.9);
  const shakeX = camShake > 0 ? (Math.random() - 0.5) * camShake * 0.55 : 0;
  const shakeY = camShake > 0 ? (Math.random() - 0.5) * camShake * 0.45 : 0;

  const desiredEye = {
    x: lookTarget.x + dirBack.x * finalDist + shakeX,
    y: Math.max(0.55, lookTarget.y + dirBack.y * finalDist + shakeY),
    z: lookTarget.z + dirBack.z * finalDist,
  };

  camPos.x = damp(camPos.x, desiredEye.x, 14, dt);
  camPos.y = damp(camPos.y, desiredEye.y, 14, dt);
  camPos.z = damp(camPos.z, desiredEye.z, 14, dt);

  camTarget.x = damp(camTarget.x, lookTarget.x, 18, dt);
  camTarget.y = damp(camTarget.y, lookTarget.y, 18, dt);
  camTarget.z = damp(camTarget.z, lookTarget.z, 18, dt);
}

window.__GAGAMBA_DEBUG__ = {
  getState: () => ({
    started,
    mode: player.mode,
    pos: { ...player.pos },
    vel: { ...player.vel },
    speedKph: Math.round(player.speedKph),
    altitude: Math.round(player.altitude * 10) / 10,
    heroPoints: player.heroPoints,
    faceplantCount: player.faceplantCount,
    carStopCount: player.carStopCount,
    bossHp: missions.boss ? missions.boss.hp : null,
    skinwalkerHp: missions.skinwalker ? missions.skinwalker.hp : null,
    skinwalkerForm: missions.skinwalker ? missions.skinwalker.form : null,
    skinwalkerStage: missions.skinwalkerArc ? missions.skinwalkerArc.stage : 0,
    skinwalkerDecoys: missions.skinwalker ? missions.skinwalker.activeDecoyCount : 0,
    ufosCount: city.ufos ? city.ufos.filter((u) => !u.destroyed).length : 0,
    tetheredUfoId: player.webs.find((w) => w.anchor.kind === 'ufo')?.anchor.ufoId || 0,
    ridingUfoId: player.ridingUfoId || 0,
    aliensAlive: missions.enemies.filter((e) => e.isAlien && !e.defeated).length,
    invasionUfosAlive: city.ufos ? city.ufos.filter((u) => u.invasionTarget && !u.destroyed).length : 0,
    causticTimer: Math.round((player.causticTimer || 0) * 10) / 10,
    causticPuddles: missions.causticPuddles ? missions.causticPuddles.length : 0,
    touchOverlay: inputController.touchOverlayVisible,
    perfTier: renderer.getPerfPreset().id,
    fps: renderer.perf.fps,
    resScale: renderer.perf.resScale,
    drawCalls: renderer.lastDrawCalls,
    wasmReady: wasm.ready,
    wasmBytes: wasm.wasmBytes,
  }),
  startGame,
  setPerfTier: (t) => { const p = renderer.setPerfTier(t); hud.setPerfStatus(p, renderer.perf.fps, wasm.ready); return p.id; },
  startMission: (t) => { startGame(); startMission(missions, t, player); },
  triggerCarCatch: () => triggerIncomingCarCatch(),
  setTouchOverlay: (v) => inputController.setTouchOverlayVisible(v),
};

let lastTs = performance.now();
function frame(ts) {
  const realDt = Math.max(0.001, (ts - lastTs) / 1000);
  const rawDt = clamp(realDt, 0.001, 0.05);
  lastTs = ts;
  renderer.recordFrameTime(realDt);
  const simDt = player.reflexActive ? rawDt * 0.38 : rawDt;
  timeSec += simDt;

  let manuallyOrbiting = false;
  if (started) {
    const hasEnemies = missions.enemies.some((e) => !e.defeated);
    const input = inputController.sample(rawDt, hasEnemies);
    camYaw += input.camYawDelta;
    camPitch = clamp(camPitch + input.camPitchDelta, -0.78, 0.72);
    manuallyOrbiting = input.manuallyOrbiting;

    stepPlayerPhysics(player, input, city, camYaw, camPitch, simDt, missions.enemies);
    updateMissions(missions, player, simDt);
    processGameEvents();
  }

  updateCityActors(city, player.pos, Math.hypot(player.vel.x, player.vel.z), simDt);
  audio.update(player.speedKph, player.mode === 'swing', missions.active?.type, missions.active?.timer || 0, player.reflexActive, rawDt);
  updateCamera(rawDt, manuallyOrbiting);

  wasm.beginFrame();
  renderer.beginFrame();
  toto.render(renderer, player, simDt);
  renderDynamicWorld(simDt);
  renderer.render(camPos, camTarget, camFov * DEG2RAD, player.pos, timeSec);

  hud.update(player, missions, renderer.vp, camYaw, canvas.clientWidth, canvas.clientHeight, rawDt, {
    preset: renderer.getPerfPreset(),
    fps: renderer.perf.fps,
    wasmReady: wasm.ready,
  });
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
