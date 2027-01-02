// Journey to the Center of Arcanum — Main Game Loop, Input & Orchestration

import {
  SAVE_KEY, createNewGameState, stepSimulation, findPath, distance,
  playerAttackTarget, openContainer, transitionZone, toggleCombatMode,
  endPlayerTurn, addLog, serializeState, deserializeState
} from './engine/sim.js';
import { IsoRenderer } from './engine/iso-renderer.js';
import { ArcanumAudio } from './engine/audio.js';
import { ArcanumUI } from './ui/hud.js';

const canvas = document.getElementById('game-canvas');
const miniCanvas = document.getElementById('minimap-canvas');
const renderer = new IsoRenderer(canvas);
const audio = new ArcanumAudio();

let state = null;
let pendingInteraction = null; // { kind, ref }
const keys = new Set();

const ui = new ArcanumUI({
  getState: () => state,
  onStartGame: (charConfig) => {
    audio.unlock();
    state = createNewGameState(charConfig);
    audio.setZone(state.currentZoneId);
    renderer.centerOn(state.player.x, state.player.y, true);
    ui.showGameHud();
    ui.syncHud(state);
    // Automatically greet Lady Samantha if desired, or let player walk straight up
    window.__ARCANUM_STATE__ = state;
  },
  onContinueGame: () => {
    audio.unlock();
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    state = deserializeState(raw);
    audio.setZone(state.currentZoneId);
    renderer.centerOn(state.player.x, state.player.y, true);
    ui.showGameHud();
    ui.syncHud(state);
    window.__ARCANUM_STATE__ = state;
  },
  onPlaySfx: (kind) => { audio.unlock(); audio.playSfx(kind); },
  onSave: () => {
    if (!state) return;
    localStorage.setItem(SAVE_KEY, serializeState(state));
    addLog(state, 'Expedition saved cleanly to browser ledger.', 'lore');
    audio.playSfx('click');
    ui.syncHud(state);
  },
  onToggleAudio: () => {
    audio.unlock();
    const muted = audio.toggleMute();
    document.getElementById('btn-audio').textContent = muted ? '🔇' : '♪';
  },
  onZoom: (delta) => {
    renderer.camera.targetZoom = Math.max(0.65, Math.min(1.65, renderer.camera.targetZoom + delta));
  },
  onToggleMode: () => {
    if (!state) return;
    toggleCombatMode(state);
    audio.playSfx('click');
    ui.syncHud(state);
  },
  onPause: () => {
    if (!state) return;
    state.paused = !state.paused;
    audio.playSfx('click');
    ui.syncHud(state);
  },
  onEndTurn: () => {
    if (!state) return;
    endPlayerTurn(state);
    audio.playSfx('click');
    ui.syncHud(state);
  },
  onZoneChanged: (zoneId) => {
    audio.setZone(zoneId);
    renderer.centerOn(state.player.x, state.player.y, true);
  }
});

ui.setHasSave(!!localStorage.getItem(SAVE_KEY));

// Handle arriving at a clicked NPC, chest, portal, or enemy
function resolvePendingInteraction() {
  if (!state || !pendingInteraction) return;
  const { kind, ref } = pendingInteraction;
  const p = state.player;

  if (kind === 'enemy') {
    if (ref.dead) { pendingInteraction = null; return; }
    const res = playerAttackTarget(state, ref);
    if (res.ok) {
      if (res.sfx) audio.playSfx(res.sfx);
      p.path = [];
      ui.syncHud(state);
      if (state.combatMode === 'turnbased') pendingInteraction = null;
    } else if (res.needMove && p.path.length === 0) {
      p.path = findPath(state.zones[state.currentZoneId], p.x, p.y, ref.x, ref.y);
    }
    return;
  }

  const d = distance(p, ref);
  if (d <= 2.35) {
    p.path = [];
    pendingInteraction = null;
    if (kind === 'npc') {
      audio.playSfx('click');
      ui.openDialogue(state, ref.dialogueId);
    } else if (kind === 'container') {
      const res = openContainer(state, ref);
      audio.playSfx(res.ok ? 'click' : 'melee');
      ui.syncHud(state);
    } else if (kind === 'prop') {
      if (ref.interactive === 'workbench') {
        audio.playSfx('tech');
        ui.openDesk('inventory');
      } else if (ref.interactive === 'portal_down' || ref.interactive === 'portal_up') {
        const res = transitionZone(state, ref.targetZone, ref.interactive === 'portal_up' ? 'up' : 'down');
        audio.playSfx(res.ok ? 'tech' : 'melee');
        if (res.ok) {
          audio.setZone(state.currentZoneId);
          renderer.centerOn(state.player.x, state.player.y, true);
        }
        ui.syncHud(state);
      } else {
        audio.playSfx('click');
        ui.openDialogue(state, ref.interactive);
      }
    }
  }
}

// Mouse Input
canvas.addEventListener('mousemove', (ev) => {
  if (!state || ui.isModalOpen()) return;
  const rect = canvas.getBoundingClientRect();
  const sx = ev.clientX - rect.left;
  const sy = ev.clientY - rect.top;
  const w = renderer.screenToWorld(sx, sy);
  renderer.hoverTile = { x: Math.floor(w.x), y: Math.floor(w.y) };
  renderer.hoverEntity = renderer.pickEntity(state, sx, sy);
  canvas.style.cursor = renderer.hoverEntity ? 'pointer' : 'crosshair';
});

canvas.addEventListener('mousedown', (ev) => {
  if (!state || ui.isModalOpen() || ev.button !== 0) return;
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const sx = ev.clientX - rect.left;
  const sy = ev.clientY - rect.top;
  const picked = renderer.pickEntity(state, sx, sy);
  const zone = state.zones[state.currentZoneId];

  if (picked) {
    pendingInteraction = picked;
    if (picked.kind === 'enemy') {
      state.selectedTargetId = picked.ref.uid;
      const res = playerAttackTarget(state, picked.ref);
      if (res.ok) {
        if (res.sfx) audio.playSfx(res.sfx);
        ui.syncHud(state);
        if (state.combatMode === 'turnbased') pendingInteraction = null;
        return;
      }
    }
    state.player.path = findPath(zone, state.player.x, state.player.y, picked.ref.x, picked.ref.y);
    resolvePendingInteraction();
  } else {
    pendingInteraction = null;
    const w = renderer.screenToWorld(sx, sy);
    state.player.path = findPath(zone, state.player.x, state.player.y, w.x, w.y);
  }
});

canvas.addEventListener('wheel', (ev) => {
  if (!state || ui.isModalOpen()) return;
  ev.preventDefault();
  renderer.camera.targetZoom = Math.max(0.65, Math.min(1.65, renderer.camera.targetZoom + (ev.deltaY < 0 ? 0.1 : -0.1)));
}, { passive: false });

// Keyboard Shortcuts
window.addEventListener('keydown', (ev) => {
  if (!state) return;
  if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;

  const k = ev.key.toLowerCase();
  if (k === 'escape') {
    ui.closeDialogue();
    ui.closeDesk();
    return;
  }
  if (ui.isModalOpen()) return;

  keys.add(k);
  if (k === ' ') {
    ev.preventDefault();
    toggleCombatMode(state);
    audio.playSfx('click');
    ui.syncHud(state);
  } else if (k === 'p') {
    state.paused = !state.paused;
    ui.syncHud(state);
  } else if (k === 'e' && state.combatMode === 'turnbased') {
    endPlayerTurn(state);
    ui.syncHud(state);
  } else if (k === 'c') {
    ui.openDesk('character');
  } else if (k === 'i') {
    ui.openDesk('inventory');
  } else if (k === 'j') {
    ui.openDesk('journal');
  } else if (k === 'm') {
    const muted = audio.toggleMute();
    document.getElementById('btn-audio').textContent = muted ? '🔇' : '♪';
  } else if (k === 'f5') {
    ev.preventDefault();
    localStorage.setItem(SAVE_KEY, serializeState(state));
    addLog(state, 'Quick-saved expedition.', 'lore');
    ui.syncHud(state);
  } else if (k >= '1' && k <= '6') {
    ui.triggerQuickSlot(state, Number(k) - 1);
  }
});

window.addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));

// Main 60fps Frame Loop
let lastTime = performance.now();
let hudSyncAccum = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state) {
    // Isometric WASD movement mapped intuitively to screen up/down/left/right
    let mx = 0, my = 0;
    if (!ui.isModalOpen()) {
      if (keys.has('w') || keys.has('arrowup')) { mx -= 1; my -= 1; }
      if (keys.has('s') || keys.has('arrowdown')) { mx += 1; my += 1; }
      if (keys.has('a') || keys.has('arrowleft')) { mx -= 1; my += 1; }
      if (keys.has('d') || keys.has('arrowright')) { mx += 1; my -= 1; }
      if (mx !== 0 || my !== 0) pendingInteraction = null;
    }

    if (!ui.isModalOpen()) {
      stepSimulation(state, dt, (mx !== 0 || my !== 0) ? { x: mx, y: my } : null);
      resolvePendingInteraction();
    }

    renderer.render(state, dt);
    hudSyncAccum += dt;
    if (hudSyncAccum >= 0.14) {
      hudSyncAccum = 0;
      renderer.renderMinimap(miniCanvas, state);
      ui.syncHud(state);
    }
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
