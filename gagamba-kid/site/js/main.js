// Main orchestrator for Gagamba Kid: Kalye Skyline (PS2 Spider-Man 2 Homage).
// Ties together WebGL2 rendering, New Manila city, Toto articulated character,
// Treyarch pendulum swing physics, dynamic camera, Jeepneys, pedestrians, missions, VFX, and Web Audio.

import {
  clamp, damp, dampAngle, DEG2RAD, lerp, m4Create, m4FromSegment, m4RotateX,
  m4RotateY, m4RotateZ, m4Scale, m4Translate, v3Dist, v3Norm,
} from './math.js';
import { MeshBuilder, Renderer } from './renderer.js';
import { TEX } from './textures.js';
import { buildCityBatches, generateCity, launchOncomingCarAtPlayer, raycastCity, updateCityActors } from './city.js';
import { TotoCharacter } from './character.js';
import { createPlayerState, stepPlayerPhysics } from './physics.js';
import { createMissionManager, MISSION_TYPES, startMission, updateMissions } from './missions.js';
import { AudioEngine } from './audio.js';
import { HUD } from './hud.js';

const canvas = document.getElementById('gl-canvas');
const renderer = new Renderer(canvas);
const city = generateCity();
renderer.setStaticBatches(buildCityBatches(renderer.gl, city, MeshBuilder));

const toto = new TotoCharacter();
const player = createPlayerState();
const missions = createMissionManager(city);
const audio = new AudioEngine();

let started = false;
let timeSec = 0;

// Dynamic Treyarch Spider-Man 2 Camera State
let camYaw = Math.PI; // Looking North (-Z) from behind Toto toward Plaza & Kalye Spire!
let camPitch = -0.18;
let camFov = 60;
let camPos = { x: 0, y: 3.4, z: 12.2 };
let camTarget = { x: 0, y: 1.5, z: 6 };
let camShake = 0;
let isDraggingMouse = false;
let pointerLocked = false;

// Ephemeral VFX (web-shot tracers, sparks, flying car crash debris, asphalt skid marks, shockwave rings)
const webBolts = []; // { from, to, life }
const particles = []; // { x, y, z, vx, vy, vz, life, maxLife, size, color }
const debris = []; // { x, y, z, vx, vy, vz, rx, ry, rz, vrx, vry, sx, sy, sz, color, life }
const skidMarks = []; // { x, z, yaw, life }
const shockwaves = []; // { x, y, z, nx, nz, r, maxR, life, maxLife, color }

function spawnDebris(x, y, z, fx, fz, baseColor, count = 14) {
  for (let i = 0; i < count; i++) {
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
      rx: Math.random() * 6,
      ry: Math.random() * 6,
      rz: Math.random() * 6,
      vrx: (Math.random() - 0.5) * 14,
      vry: (Math.random() - 0.5) * 14,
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

function spawnParticles(x, y, z, count, color, speed = 6, size = 0.16, life = 0.45) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = (Math.random() - 0.25) * Math.PI;
    const sp = speed * (0.4 + Math.random() * 0.8);
    particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * sp,
      vy: Math.sin(e) * sp + 1.5,
      vz: Math.sin(a) * Math.cos(e) * sp,
      life,
      maxLife: life,
      size,
      color,
    });
  }
}

// Input Tracking (Keyboard + Mouse + Gamepad)
const keys = new Set();
const justPressed = new Set();
let mouseLmbDown = false;
let mouseRmbDown = false;
let mouseLmbJust = false;
let mouseRmbJust = false;
let prevSwingHeld = false;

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
  // Drop Toto safely to street level if airborne so the oncoming car barrels straight into his braced stance!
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

const hud = new HUD(city, {
  onStartGame: () => startGame(),
  onStartMission: (type) => {
    startGame();
    startMission(missions, type, player);
  },
  onTriggerCarCatch: () => triggerIncomingCarCatch(),
  onToggleRetro: () => {
    renderer.setRetroMode(!renderer.retroMode);
    hud.setRetro(renderer.retroMode);
  },
  onToggleMute: () => {
    audio.unlock();
    hud.setMuted(audio.toggleMute());
  },
});

hud.setOutfitLabel(toto.getOutfit().name);
hud.setTimeLabel(renderer.getTimePreset().name);

// Keyboard listeners
window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F1', 'F2', 'F3', 'F4', 'F5'].includes(code)) {
    e.preventDefault();
  }
  audio.unlock();
  if (!started && (code === 'Space' || code === 'Enter')) {
    startGame();
    return;
  }
  if (!keys.has(code)) {
    justPressed.add(code);
    handleInstantHotkeys(code);
  }
  keys.add(code);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  mouseLmbDown = false;
  mouseRmbDown = false;
});

function handleInstantHotkeys(code) {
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
  } else if (code === 'KeyM') {
    // Cycle to next signature PS2 mission!
    const order = [MISSION_TYPES.BALLOON, MISSION_TYPES.PANDESAL, MISSION_TYPES.RINGS, MISSION_TYPES.CRIME];
    const curIdx = missions.active ? order.indexOf(missions.active.type) : -1;
    startMission(missions, order[(curIdx + 1) % order.length], player);
  }
}

// Mouse look & swing/strike bindings
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  audio.unlock();
  if (!started) { startGame(); return; }
  if (e.button === 0) {
    mouseLmbDown = true;
    mouseLmbJust = true;
    isDraggingMouse = true;
  } else if (e.button === 2) {
    mouseRmbDown = true;
    mouseRmbJust = true;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) { mouseLmbDown = false; isDraggingMouse = false; }
  if (e.button === 2) mouseRmbDown = false;
});

canvas.addEventListener('dblclick', () => {
  if (started && canvas.requestPointerLock) {
    canvas.requestPointerLock();
  }
});

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
});

window.addEventListener('mousemove', (e) => {
  if (!started) return;
  if (pointerLocked || isDraggingMouse || mouseRmbDown) {
    camYaw -= e.movementX * 0.0042;
    camPitch = clamp(camPitch - e.movementY * 0.0036, -0.78, 0.72);
  }
});

// Poll Gamepad + Keyboard/Mouse into unified physics input object
let prevGpJump = false;
let prevGpZip = false;
let prevGpAtk = false;
let prevGpWeb = false;
let prevGpDodge = false;
let prevGpReflex = false;

function sampleInput(dt) {
  let moveX = 0, moveZ = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;
  if (keys.has('KeyD')) moveX += 1;
  if (keys.has('KeyA')) moveX -= 1;

  // Keyboard camera orbit (for comfortable 100% keyboard play!)
  if (keys.has('KeyQ') || keys.has('ArrowLeft')) camYaw += 2.2 * dt;
  if (keys.has('KeyZ') || keys.has('ArrowRight')) camYaw -= 2.2 * dt;

  let swingHeld = keys.has('ShiftLeft') || keys.has('ShiftRight') || mouseRmbDown;
  let jumpHeld = keys.has('Space');
  let jumpPressed = justPressed.has('Space');
  let zipPressed = justPressed.has('KeyE') || justPressed.has('KeyF');
  let diveHeld = keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight');
  let attackPressed = justPressed.has('KeyJ') || (mouseLmbJust && !isDraggingMouse);
  let webShotPressed = justPressed.has('KeyK') || justPressed.has('KeyR');
  let dodgePressed = justPressed.has('KeyL') || justPressed.has('AltLeft') || justPressed.has('AltRight');
  let reflexTogglePressed = justPressed.has('KeyV') || justPressed.has('Tab');

  // Allow Left-Click tap for Strike when pointer-locked or quick click
  if (mouseLmbJust && (pointerLocked || missions.enemies.some((e) => !e.defeated))) {
    attackPressed = true;
  }

  let trickPressed = 0;
  if (justPressed.has('Digit1')) trickPressed = 1;
  else if (justPressed.has('Digit2')) trickPressed = 2;
  else if (justPressed.has('Digit3')) trickPressed = 3;
  else if (justPressed.has('Digit4')) trickPressed = 4;

  // Standard Gamepad (DualShock / Xbox) support!
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads && pads[0];
  if (gp && gp.connected) {
    if (Math.abs(gp.axes[0]) > 0.16) moveX = gp.axes[0];
    if (Math.abs(gp.axes[1]) > 0.16) moveZ = -gp.axes[1];
    if (Math.abs(gp.axes[2]) > 0.16) camYaw -= gp.axes[2] * 2.6 * dt;
    if (Math.abs(gp.axes[3]) > 0.16) camPitch = clamp(camPitch - gp.axes[3] * 1.9 * dt, -0.78, 0.72);

    const r2 = (gp.buttons[7]?.value || 0) > 0.35;
    const l2 = (gp.buttons[6]?.value || 0) > 0.35;
    const btnA = !!gp.buttons[0]?.pressed;
    const btnB = !!gp.buttons[1]?.pressed;
    const btnX = !!gp.buttons[2]?.pressed;
    const btnY = !!gp.buttons[3]?.pressed;
    const btnL1 = !!gp.buttons[4]?.pressed;
    const btnR1 = !!gp.buttons[5]?.pressed;

    if (r2) swingHeld = true;
    if (l2) diveHeld = true;
    if (btnA) jumpHeld = true;
    if (btnA && !prevGpJump) jumpPressed = true;
    if (btnL1 && !prevGpZip) zipPressed = true;
    if (btnX && !prevGpAtk) attackPressed = true;
    if (btnY && !prevGpWeb) webShotPressed = true;
    if (btnB && !prevGpDodge) dodgePressed = true;
    if (btnR1 && !prevGpReflex) reflexTogglePressed = true;

    prevGpJump = btnA;
    prevGpZip = btnL1;
    prevGpAtk = btnX;
    prevGpWeb = btnY;
    prevGpDodge = btnB;
    prevGpReflex = btnR1;
  }

  const swingJustPressed = swingHeld && !prevSwingHeld;
  prevSwingHeld = swingHeld;
  justPressed.clear();
  mouseLmbJust = false;
  mouseRmbJust = false;

  return {
    moveX, moveZ,
    swingHeld, swingJustPressed,
    jumpHeld, jumpPressed,
    zipPressed, diveHeld,
    attackPressed, webShotPressed,
    dodgePressed, reflexTogglePressed,
    trickPressed,
  };
}

// Handle simulation events -> audio + comic particles + HUD flashes
function processGameEvents() {
  for (const ev of player.events) {
    if (ev.type === 'web_attach') {
      audio.playThwip();
      spawnParticles(ev.anchor.x, ev.anchor.y, ev.anchor.z, 8, [1, 1, 1, 0.95], 5, 0.14, 0.35);
      if (ev.conveyorChain > 1) {
        hud.flashTrick(`CONVEYOR SWING!`, ev.conveyorChain);
      }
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
      spawnParticles(ev.x, ev.y, ev.z, 10, [1, 0.62, 0.16, 1], 7, 0.18, 0.35);
    } else if (ev.type === 'melee_whiff') {
      audio.playPunch(0);
    } else if (ev.type === 'web_shot_hit' || ev.type === 'web_shot') {
      audio.playThwip();
      webBolts.push({ from: { ...toto.getWebHandWorldPos(1) }, to: { ...ev.targetPos }, life: 0.22 });
      spawnParticles(ev.targetPos.x, ev.targetPos.y + 0.9, ev.targetPos.z, 8, [1, 1, 1, 0.95], 5, 0.16, 0.4);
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
    } else if (ev.type === 'tingle') {
      audio.playTingle();
    }
  }
}

// Render dynamic world actors: Jeepneys, Pedestrians, Tokens, Enemies, Balloon, Sky Rings, Webs, VFX!
function renderDynamicWorld(dt) {
  const prim = renderer.primitives;

  // 1. Soft ground blob shadow directly under Toto (crucial PS2 platforming depth cue!)
  const heightAboveGround = Math.max(0, player.pos.y - player.groundY);
  const shadowScale = clamp(1.35 - heightAboveGround * 0.02, 0.45, 1.35);
  const shadowAlpha = clamp(0.55 - heightAboveGround * 0.01, 0.14, 0.55);
  const blobM = m4Create();
  m4Translate(blobM, player.pos.x, player.groundY + 0.08, player.pos.z);
  m4Scale(blobM, shadowScale, 1, shadowScale);
  renderer.drawUnlit(prim.flatQuad, blobM, [0.02, 0.03, 0.06, shadowAlpha], { softRadial: true, cull: false });

  // Charge-Jump pulsing golden ring under Toto's feet!
  if (player.chargeJump > 0.04) {
    const r = 0.7 + player.chargeJump * 1.4;
    const cm = m4Create();
    m4Translate(cm, player.pos.x, player.pos.y + 0.14, player.pos.z);
    m4RotateX(cm, Math.PI * 0.5);
    m4Scale(cm, r, r, 0.4);
    renderer.drawUnlit(prim.ring, cm, [1.0, 0.86, 0.18, 0.65], { additive: true, cull: false });
  }

  // Gagamba-Sense electric wavy tingle rings around Toto's head!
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

  // 2. Bold Gleaming 3D Pendulum Web Line (visibly shoots out from Toto's wrist onto real skyscraper facade!)
  if (player.mode === 'swing' && player.anchor) {
    const hand = toto.getWebHandWorldPos(player.swingHand);
    const prog = clamp(player.webShootProgress, 0.08, 1);
    const tip = {
      x: lerp(hand.x, player.anchor.x, prog),
      y: lerp(hand.y, player.anchor.y, prog),
      z: lerp(hand.z, player.anchor.z, prog),
    };
    // Crisp gleaming white core + soft spider-silk outer halo
    renderer.drawUnlit(prim.cyl, m4FromSegment(hand, tip, 0.082), [1.0, 1.0, 1.0, 0.98], { depthWrite: true });
    renderer.drawUnlit(prim.cyl, m4FromSegment(hand, tip, 0.145), [0.85, 0.96, 1.0, 0.35], { additive: true });

    // Multi-spoke 3D Spider-Web Splat anchored flush on the real building wall!
    if (prog > 0.88) {
      const ax = player.anchor.x + (player.anchor.nx || 0) * 0.10;
      const ay = player.anchor.y + (player.anchor.ny || 0) * 0.10;
      const az = player.anchor.z + (player.anchor.nz || 0) * 0.10;
      const splatM = m4Create();
      m4Translate(splatM, ax, ay, az);
      m4Scale(splatM, 0.95, 0.95, 0.95);
      renderer.drawUnlit(prim.sphere, splatM, [1, 1, 1, 0.95], { additive: true });

      const faceRotY = Math.abs(player.anchor.nx || 0) > 0.5 ? Math.PI * 0.5 : 0;
      const ringM = m4Create();
      m4Translate(ringM, ax, ay, az);
      if (faceRotY) m4RotateY(ringM, faceRotY);
      m4Scale(ringM, 1.35, 1.35, 0.2);
      renderer.drawUnlit(prim.ring, ringM, [0.96, 0.99, 1, 0.9], { additive: true, cull: false });

      // 3 crossed spider-web spokes on the facade!
      for (let s = 0; s < 3; s++) {
        const spM = m4Create();
        m4Translate(spM, ax, ay, az);
        if (faceRotY) m4RotateY(spM, faceRotY);
        m4RotateZ(spM, (s * Math.PI) / 3);
        m4Scale(spM, 2.7, 0.12, 0.12);
        renderer.drawUnlit(prim.box, spM, [1, 1, 1, 0.85], { additive: true });
      }
    }
  }

  // Active Web-Zip dual lines
  if (player.mode === 'zip' && player.zipTarget) {
    renderer.drawUnlit(prim.cyl, m4FromSegment(toto.leftHandWorld, player.zipTarget, 0.036), [0.96, 0.98, 1, 0.9]);
    renderer.drawUnlit(prim.cyl, m4FromSegment(toto.rightHandWorld, player.zipTarget, 0.036), [0.96, 0.98, 1, 0.9]);
  }

  // Ephemeral Web-Shot bolts
  for (let i = webBolts.length - 1; i >= 0; i--) {
    const b = webBolts[i];
    b.life -= dt;
    if (b.life <= 0) { webBolts.splice(i, 1); continue; }
    renderer.drawUnlit(prim.cyl, m4FromSegment(b.from, b.to, 0.055), [0.96, 0.99, 1, b.life / 0.25], { additive: true });
  }

  // 3. 20 Living Manila Street Cars/Taxis & Festive Philippine Jeepneys (with real Catch & Crash Crumple!)
  for (const j of city.jeepneys) {
    if (Math.abs(j.x - player.pos.x) > 190 || Math.abs(j.z - player.pos.z) > 190) continue;
    const base = m4Create();
    m4Translate(base, j.x, j.y || 0, j.z);
    m4RotateY(base, j.yaw);
    if (j.pitch) m4RotateX(base, j.pitch);
    if (j.roll) m4RotateZ(base, j.roll);

    const crumple = j.crumple || 0;
    const hazardBlink = j.crashed && Math.sin(timeSec * 14) > 0;

    // Emit rising radiator smoke plumes from crashed cars/jeepneys!
    if (j.crashed && Math.random() < 0.35) {
      const fx = Math.sin(j.yaw), fz = Math.cos(j.yaw);
      particles.push({
        x: j.x + fx * (j.halfL * 0.85) + (Math.random() - 0.5) * 0.6,
        y: 1.35 + (j.y || 0),
        z: j.z + fz * (j.halfL * 0.85) + (Math.random() - 0.5) * 0.6,
        vx: (Math.random() - 0.5) * 1.1,
        vy: 2.6 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 1.1,
        life: 0.95,
        maxLife: 0.95,
        size: 0.42,
        color: [0.32, 0.34, 0.38, 0.72],
      });
    }

    if (j.kind === 'car') {
      // Sleek Manila Sedan / Yellow Taxi!
      const chassis = new Float32Array(base);
      m4Translate(chassis, 0, 0.78, -0.1);
      m4Scale(chassis, 1.92, 0.76, 4.15 - crumple * 0.38);
      renderer.drawMesh(prim.box, chassis, { texId: TEX.WHITE, tint: j.color, rim: 0.45 });

      // Tilted/V-buckled crumpled front hood when caught & crashed by Toto!
      const hood = new Float32Array(base);
      m4Translate(hood, 0, 1.04 + crumple * 0.36, 1.38 - crumple * 0.32);
      if (crumple > 0.05) m4RotateX(hood, -crumple * 0.74);
      m4Scale(hood, 1.78, 0.24, 1.35);
      renderer.drawMesh(prim.box, hood, { texId: TEX.WHITE, tint: j.color, rim: 0.5 });

      // Glowing crushed engine-bay spark core under buckled hood when crashed!
      if (j.crashed) {
        const eng = new Float32Array(base);
        m4Translate(eng, 0, 0.98, 1.55);
        m4Scale(eng, 1.15, 0.35, 0.65);
        renderer.drawMesh(prim.box, eng, { texId: TEX.WHITE, tint: [0.16, 0.14, 0.15, 1] });
        if (Math.sin(timeSec * 22 + j.id) > -0.2) {
          const fl = new Float32Array(base);
          m4Translate(fl, 0, 1.15, 1.62);
          m4Scale(fl, 0.55, 0.45, 0.55);
          renderer.drawUnlit(prim.sphere, fl, [1.0, 0.55, 0.12, 0.78], { additive: true });
        }
      }

      // Glass cabin (darkened/cracked on crash!)
      const cabin = new Float32Array(base);
      m4Translate(cabin, 0, 1.42, -0.25);
      m4Scale(cabin, 1.66, 0.66, 2.05);
      renderer.drawMesh(prim.box, cabin, {
        texId: TEX.WHITE,
        tint: j.crashed ? [0.09, 0.11, 0.15, 1] : [0.18, 0.26, 0.36, 1],
        rim: 0.55,
      });
      const roofCap = new Float32Array(base);
      m4Translate(roofCap, 0, 1.77, -0.25);
      m4Scale(roofCap, 1.6, 0.09, 1.88);
      renderer.drawMesh(prim.box, roofCap, { texId: TEX.WHITE, tint: j.color });

      // Manila Taxi roof sign on yellow/white cars
      if (j.id % 3 === 1) {
        const sign = new Float32Array(base);
        m4Translate(sign, 0, 1.94, -0.15);
        m4Scale(sign, 0.62, 0.24, 0.28);
        renderer.drawMesh(prim.box, sign, { texId: TEX.WHITE, tint: [1, 0.9, 0.25, 1], emissive: 0.85, castShadow: false });
      }

      // Chrome bumper (bent inward on crash)
      const bump = new Float32Array(base);
      m4Translate(bump, 0, 0.58, 2.05 - crumple * 0.28);
      m4Scale(bump, 1.86, 0.28, 0.16);
      renderer.drawMesh(prim.box, bump, { texId: TEX.WHITE, tint: [0.76, 0.8, 0.86, 1] });

      // 4 wheels
      for (const wx of [-0.95, 0.95]) {
        for (const wz of [-1.25, 1.32]) {
          const w = new Float32Array(base);
          m4Translate(w, wx, 0.38, wz);
          m4RotateZ(w, Math.PI * 0.5);
          m4Scale(w, 0.72, 0.26, 0.72);
          renderer.drawMesh(prim.cyl, w, { texId: TEX.WHITE, tint: [0.12, 0.13, 0.16, 1], castShadow: false });
        }
      }
      // Headlights / blinking amber crash hazards
      for (const hx of [-0.66, 0.66]) {
        const hl = new Float32Array(base);
        m4Translate(hl, hx, 0.82, 2.02 - crumple * 0.26);
        m4Scale(hl, 0.28, 0.2, 0.1);
        const hCol = hazardBlink ? [1.0, 0.45, 0.08, 1] : [1, 0.94, 0.68, 1];
        renderer.drawMesh(prim.sphere, hl, { texId: TEX.WHITE, tint: hCol, emissive: 0.95, castShadow: false });
      }
    } else {
      // Festive Philippine Jeepney!
      const body = new Float32Array(base);
      m4Translate(body, 0, 1.35, -0.3);
      m4Scale(body, 2.1, 1.65, 4.4);
      renderer.drawMesh(prim.box, body, { texId: TEX.JEEPNEY_LIVERY, tint: [1, 1, 1, 1], rim: 0.3 });

      const hood = new Float32Array(base);
      m4Translate(hood, 0, 1.0 + crumple * 0.18, 2.45 - crumple * 0.25);
      if (crumple > 0.05) m4RotateX(hood, -crumple * 0.42);
      m4Scale(hood, 1.85, 1.05, 1.45 - crumple * 0.25);
      renderer.drawMesh(prim.box, hood, { texId: TEX.WHITE, tint: j.color, rim: 0.45 });

      const roof = new Float32Array(base);
      m4Translate(roof, 0, 2.24, -0.2);
      m4Scale(roof, 2.16, 0.16, 4.6);
      renderer.drawMesh(prim.box, roof, { texId: TEX.WHITE, tint: [0.95, 0.96, 0.98, 1] });

      const grille = new Float32Array(base);
      m4Translate(grille, 0, 0.92, 3.2 - crumple * 0.35);
      m4Scale(grille, 1.65, 0.55, 0.12);
      renderer.drawMesh(prim.box, grille, { texId: TEX.WHITE, tint: [0.85, 0.88, 0.92, 1], rim: 0.6 });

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
        renderer.drawMesh(prim.sphere, hl, { texId: TEX.WHITE, tint: hCol, emissive: 0.9, castShadow: false });
      }
    }
  }

  // 4. Neighborhood Pedestrians strolling & cheering!
  for (const ped of city.pedestrians) {
    if (Math.abs(ped.x - player.pos.x) > 105 || Math.abs(ped.z - player.pos.z) > 105) continue;
    const sc = ped.isKid ? 0.78 : 1.0;
    const m = m4Create();
    m4Translate(m, ped.x, 0, ped.z);
    m4RotateY(m, ped.yaw);
    m4Scale(m, sc, sc, sc);

    // Legs
    const legM = new Float32Array(m);
    m4Translate(legM, 0, 0.42, 0);
    m4Scale(legM, 0.34, 0.82, 0.24);
    renderer.drawMesh(prim.box, legM, { texId: TEX.WHITE, tint: [0.22, 0.26, 0.36, 1] });
    // Shirt torso
    const torM = new Float32Array(m);
    m4Translate(torM, 0, 1.12, 0);
    m4Scale(torM, 0.42, 0.62, 0.26);
    renderer.drawMesh(prim.box, torM, { texId: TEX.WHITE, tint: ped.shirt });
    // Brown head + dark hair
    const hdM = new Float32Array(m);
    m4Translate(hdM, 0, 1.62, 0);
    m4Scale(hdM, 0.32, 0.34, 0.31);
    renderer.drawMesh(prim.sphere, hdM, { texId: TEX.WHITE, tint: ped.skin });
    const hrM = new Float32Array(m);
    m4Translate(hrM, 0, 1.72, -0.02);
    m4Scale(hrM, 0.33, 0.2, 0.32);
    renderer.drawMesh(prim.sphere, hrM, { texId: TEX.WHITE, tint: [0.08, 0.07, 0.07, 1] });
    // Cheering raised arms!
    if (ped.cheerTimer > 0) {
      for (const s of [-1, 1]) {
        const am = new Float32Array(m);
        m4Translate(am, s * 0.28, 1.56 + Math.sin(timeSec * 12 + s) * 0.08, 0);
        m4RotateZ(am, s * -0.4);
        m4Scale(am, 0.1, 0.46, 0.1);
        renderer.drawMesh(prim.cyl, am, { texId: TEX.WHITE, tint: ped.skin, castShadow: false });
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

  // 6. Active Mission 3D Objects (Balloon, Sky Rings, Street Thugs/Drones, Vertical Waypoint Pillar!)
  if (missions.balloonObj) {
    const b = missions.balloonObj;
    const bm = m4Create();
    m4Translate(bm, b.x, b.y, b.z);
    m4Scale(bm, 1.35, 1.65, 1.35);
    renderer.drawMesh(prim.sphere, bm, { texId: TEX.WHITE, tint: b.color, emissive: 0.35, rim: 0.7 });
    // Dangling white balloon string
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

  // Street Crime Enemies (Thugs & Scrap-Drones + Webbed Cocoons!)
  for (const e of missions.enemies) {
    const em = m4Create();
    m4Translate(em, e.pos.x, e.pos.y, e.pos.z);
    m4RotateY(em, e.yaw);

    if (e.defeated) {
      // Bright white webbed cocoon!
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

    // Partial web strands when hit once
    if (e.webbed > 0) {
      const wm = new Float32Array(em);
      m4Translate(wm, 0, 1.1, 0); m4Scale(wm, 0.75, 0.5, 0.75);
      renderer.drawUnlit(prim.sphere, wm, [1, 1, 1, 0.55]);
    }
  }

  // Iconic PS2 Spider-Man 2 Vertical Beacon Light Pillar!
  if (missions.beacon) {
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

  // 7. High-speed aerial wind streaks + particles!
  if (player.speedKph > 65) {
    if (Math.random() < 0.65) {
      const ox = (Math.random() - 0.5) * 4.5;
      const oy = (Math.random() - 0.5) * 3.0;
      const oz = (Math.random() - 0.5) * 4.5;
      particles.push({
        x: player.pos.x + ox, y: player.pos.y + 1.0 + oy, z: player.pos.z + oz,
        vx: -player.vel.x * 0.2, vy: -player.vel.y * 0.2, vz: -player.vel.z * 0.2,
        life: 0.22, maxLife: 0.22, size: 0.08, color: [0.92, 0.97, 1, 0.55],
      });
    }
  }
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
    renderer.drawUnlit(prim.sphere, pm, [pt.color[0], pt.color[1], pt.color[2], pt.color[3] * t], { additive: true });
  }

  // 8. Asphalt Skid-Marks carved under Toto's sneakers/tsinelas & car tires!
  for (let i = skidMarks.length - 1; i >= 0; i--) {
    const sm = skidMarks[i];
    sm.life -= dt;
    if (sm.life <= 0) { skidMarks.splice(i, 1); continue; }
    const a = clamp(sm.life / 3.0, 0, 0.62);
    for (const side of [-0.26, 0.26]) {
      const m = m4Create();
      m4Translate(m, sm.x + Math.cos(sm.yaw) * side, 0.075, sm.z - Math.sin(sm.yaw) * side);
      m4RotateY(m, sm.yaw);
      m4Scale(m, 0.16, 1, 0.55);
      renderer.drawUnlit(prim.flatQuad, m, [0.06, 0.06, 0.07, a], { cull: false });
    }
  }

  // 9. Tumbling 3D Car Crash Debris (hood/bumper shards, glass, bouncing hubcaps!)
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.life -= dt;
    if (d.life <= 0) { debris.splice(i, 1); continue; }
    d.vy -= 24 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    if (d.y < 0.08) {
      d.y = 0.08;
      d.vy = Math.abs(d.vy) > 1.8 ? -d.vy * 0.42 : 0;
      d.vx *= 0.72;
      d.vz *= 0.72;
      d.vrx *= 0.6;
      d.vry *= 0.6;
    }
    d.rx += d.vrx * dt;
    d.ry += d.vry * dt;
    const dm = m4Create();
    m4Translate(dm, d.x, d.y, d.z);
    m4RotateY(dm, d.ry);
    m4RotateX(dm, d.rx);
    m4Scale(dm, d.sx, d.sy, d.sz);
    renderer.drawMesh(prim.box, dm, { texId: TEX.WHITE, tint: d.color, rim: 0.45 });
  }

  // 10. Shockwave Impact Rings (One-Arm Car Catch, Crash Slam, Wall-Jump Kicks!)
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

// Smooth Treyarch Spider-Man 2 Third-Person Camera with Velocity FOV & Building Collision Pull-in
function updateCamera(dt) {
  if (!started) {
    // Scenic live hero orbit around Toto in Barangay Central Plaza on Title Screen!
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

  // Dramatic low 3/4 side-front hero framing during One-Arm Car Catch & Crash!
  if (player.mode === 'car_catch') {
    const heroYaw = player.yaw + 1.18;
    camYaw = dampAngle(camYaw, heroYaw, 9, dt);
    camFov = damp(camFov, player.carCatchPhase === 'crash' ? 58 : 50, 9, dt);
  }

  // Gentle auto-follow camera behind Toto's swing velocity when player isn't dragging mouse
  const hSpd = Math.hypot(player.vel.x, player.vel.z);
  if (player.mode !== 'car_catch' && !pointerLocked && !isDraggingMouse && !mouseRmbDown && hSpd > 6.5 && !keys.has('KeyQ') && !keys.has('KeyZ') && !keys.has('ArrowLeft') && !keys.has('ArrowRight')) {
    const velYaw = Math.atan2(player.vel.x, player.vel.z);
    camYaw = dampAngle(camYaw, velYaw, player.mode === 'swing' ? 2.4 : 1.5, dt);
  }

  // Dynamic FOV & trailing distance punch (authentic Spider-Man 2 speed rush!)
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

  // Building collision raycast pull-in so walls never clip the camera!
  let finalDist = desiredDist;
  const hit = raycastCity(city, lookTarget, dirBack, desiredDist + 0.6);
  if (hit) {
    finalDist = Math.max(1.6, hit.t - 0.55);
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

// Debug & verification bridge
window.__GAGAMBA_DEBUG__ = {
  getState: () => ({
    started,
    mode: player.mode,
    pos: { ...player.pos },
    vel: { ...player.vel },
    speedKph: Math.round(player.speedKph),
    altitude: Math.round(player.altitude * 10) / 10,
    heroPoints: player.heroPoints,
    tokensCollected: player.tokensCollected,
    outfit: toto.getOutfit().name,
    timePreset: renderer.getTimePreset().name,
    retroMode: renderer.retroMode,
    hasPreviewAnchor: !!player.previewAnchor,
    activeAnchor: player.anchor ? { ...player.anchor } : null,
    mission: missions.active ? { ...missions.active } : null,
    buildingCount: city.buildings.length,
    jeepneyCount: city.jeepneys.length,
  }),
  startGame,
  startMission: (t) => { startGame(); startMission(missions, t, player); },
  cycleOutfit: () => { const o = toto.cycleOutfit(); hud.setOutfitLabel(o.name); return o.name; },
  cycleTime: () => { const p = renderer.cycleTimePreset(); hud.setTimeLabel(p.name); return p.name; },
  setRetro: (on) => { renderer.setRetroMode(on); hud.setRetro(on); },
  teleportToSpire: () => {
    player.pos.x = city.spirePos.x;
    player.pos.y = city.spirePos.y;
    player.pos.z = city.spirePos.z;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.mode = 'ground';
    player.perched = true;
  },
  demoSwingShot: () => {
    startGame();
    // Place Toto mid-air over an avenue with an active swing attached to a real skyscraper for inspection!
    player.pos = { x: 29, y: 26, z: -8 };
    player.vel = { x: 2, y: -4, z: -24 };
    player.yaw = Math.PI;
    camYaw = Math.PI - 0.25;
    camPitch = -0.14;
    const inp = {
      moveX: 0, moveZ: 1, swingHeld: true, swingJustPressed: true,
      jumpHeld: false, jumpPressed: false, zipPressed: false, diveHeld: false,
      attackPressed: false, webShotPressed: false, dodgePressed: false, reflexTogglePressed: false, trickPressed: 0,
    };
    player.mode = 'air';
    stepPlayerPhysics(player, inp, city, camYaw, camPitch, 0.016, missions.enemies);
  },
};

// Main 60+ FPS RAF Loop
let lastTs = performance.now();
function frame(ts) {
  const rawDt = clamp((ts - lastTs) / 1000, 0.001, 0.05);
  lastTs = ts;
  const simDt = player.reflexActive ? rawDt * 0.38 : rawDt;
  timeSec += simDt;

  if (started) {
    const input = sampleInput(rawDt);
    stepPlayerPhysics(player, input, city, camYaw, camPitch, simDt, missions.enemies);
    updateMissions(missions, player, simDt);
    processGameEvents();
  }

  updateCityActors(city, player.pos, Math.hypot(player.vel.x, player.vel.z), simDt);
  audio.update(player.speedKph, player.mode === 'swing', missions.active?.type, missions.active?.timer || 0, player.reflexActive, rawDt);
  updateCamera(rawDt);

  renderer.beginFrame();
  toto.render(renderer, player, simDt);
  renderDynamicWorld(simDt);
  renderer.render(camPos, camTarget, camFov * DEG2RAD, player.pos, timeSec);

  hud.update(player, missions, renderer.vp, camYaw, canvas.clientWidth, canvas.clientHeight, rawDt);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
