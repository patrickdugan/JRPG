// Unified Desktop (Keyboard/Mouse) + Mobile Multi-Touch + Gamepad Input for HULK: ULTIMATE SMASH!

import { clamp } from './math.js';

export class UnifiedInput {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.keys = new Set();
    this.justPressed = new Set();
    this.mouseLmbJust = false;
    this.mouseRmbJust = false;
    this.mouseLmbDown = false;
    this.mouseRmbDown = false;
    this.isDragging = false;
    this.pointerLocked = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    this.touchOverlayVisible = this.isTouchDevice;
    this.joyPointerId = null;
    this.joyOrigin = { x: 0, y: 0 };
    this.joyVec = { x: 0, y: 0 };
    this.lookPointerId = null;
    this.lookLast = { x: 0, y: 0 };
    this.touchHeld = new Set();
    this.touchJust = new Set();
    this.prevGp = {};

    this._bindKeyboardMouse();
    this._bindTouchControls();
  }

  setTouchOverlayVisible(visible) {
    this.touchOverlayVisible = !!visible;
    document.body.classList.toggle('touch-active', this.touchOverlayVisible);
    const el = document.getElementById('touch-controls');
    if (el) el.classList.toggle('hidden', !this.touchOverlayVisible);
    const btn = document.getElementById('btn-touch');
    if (btn) btn.textContent = this.touchOverlayVisible ? '📱 Touch ON' : '📱 Touch';
    return this.touchOverlayVisible;
  }

  _bindKeyboardMouse() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F10'].includes(code)) {
        e.preventDefault();
      }
      this.callbacks.onAnyInteraction();
      if (!this.keys.has(code)) {
        this.justPressed.add(code);
        this.callbacks.onHotkey(code);
      }
      this.keys.add(code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear(); this.touchHeld.clear();
      this.mouseLmbDown = this.mouseRmbDown = false;
      this.joyPointerId = null; this.joyVec.x = this.joyVec.y = 0;
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('mousedown', (e) => {
      this.callbacks.onAnyInteraction();
      if (e.button === 0) { this.mouseLmbDown = true; this.mouseLmbJust = true; this.isDragging = true; }
      else if (e.button === 2) { this.mouseRmbDown = true; this.mouseRmbJust = true; }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) { this.mouseLmbDown = false; this.isDragging = false; }
      if (e.button === 2) this.mouseRmbDown = false;
    });
    this.canvas.addEventListener('dblclick', () => {
      if (this.callbacks.isStarted() && !this.isTouchDevice && this.canvas.requestPointerLock) {
        this.canvas.requestPointerLock();
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.callbacks.isStarted()) return;
      if (this.pointerLocked || this.isDragging || this.mouseRmbDown) {
        this.lookDeltaX += e.movementX * 0.0042;
        this.lookDeltaY += e.movementY * 0.0036;
      }
    });
  }

  _bindTouchControls() {
    const joyZone = document.getElementById('touch-joy-zone');
    const joyKnob = document.getElementById('touch-joy-knob');
    const lookZone = document.getElementById('touch-look-zone');
    this.setTouchOverlayVisible(this.touchOverlayVisible);

    if (joyZone && joyKnob) {
      const maxR = 46;
      const updateKnob = (cx, cy) => {
        const dx = cx - this.joyOrigin.x, dy = cy - this.joyOrigin.y;
        const dist = Math.hypot(dx, dy), clamped = Math.min(dist, maxR), ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped, ky = Math.sin(ang) * clamped;
        joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
        if (clamped / maxR < 0.12) { this.joyVec.x = 0; this.joyVec.y = 0; }
        else { this.joyVec.x = kx / maxR; this.joyVec.y = -ky / maxR; }
      };
      joyZone.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        this.callbacks.onAnyInteraction();
        this.joyPointerId = e.pointerId;
        joyZone.setPointerCapture(e.pointerId);
        const r = joyZone.getBoundingClientRect();
        this.joyOrigin.x = r.left + r.width * 0.5;
        this.joyOrigin.y = r.top + r.height * 0.5;
        updateKnob(e.clientX, e.clientY);
      });
      joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault(); updateKnob(e.clientX, e.clientY);
      });
      const endJ = (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        this.joyPointerId = null; this.joyVec.x = this.joyVec.y = 0;
        joyKnob.style.transform = 'translate(0px, 0px)';
      };
      joyZone.addEventListener('pointerup', endJ);
      joyZone.addEventListener('pointercancel', endJ);
    }

    if (lookZone) {
      lookZone.addEventListener('pointerdown', (e) => {
        e.preventDefault(); this.callbacks.onAnyInteraction();
        if (this.lookPointerId !== null) return;
        this.lookPointerId = e.pointerId;
        lookZone.setPointerCapture(e.pointerId);
        this.lookLast.x = e.clientX; this.lookLast.y = e.clientY;
      });
      lookZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.lookPointerId) return;
        e.preventDefault();
        this.lookDeltaX += (e.clientX - this.lookLast.x) * 0.0065;
        this.lookDeltaY += (e.clientY - this.lookLast.y) * 0.0050;
        this.lookLast.x = e.clientX; this.lookLast.y = e.clientY;
      });
      const endL = (e) => { if (e.pointerId === this.lookPointerId) this.lookPointerId = null; };
      lookZone.addEventListener('pointerup', endL);
      lookZone.addEventListener('pointercancel', endL);
    }

    document.querySelectorAll('[data-touch-action]').forEach((btn) => {
      const act = btn.dataset.touchAction;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        this.callbacks.onAnyInteraction();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('active');
        if (!this.touchHeld.has(act)) this.touchJust.add(act);
        this.touchHeld.add(act);
      });
      const endB = (e) => {
        if (e.cancelable) e.preventDefault();
        btn.classList.remove('active');
        this.touchHeld.delete(act);
      };
      btn.addEventListener('pointerup', endB);
      btn.addEventListener('pointercancel', endB);
    });
  }

  sample(dt) {
    let moveX = this.joyVec.x, moveZ = this.joyVec.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;
    if (this.keys.has('KeyD')) moveX += 1;
    if (this.keys.has('KeyA')) moveX -= 1;
    moveX = clamp(moveX, -1, 1);
    moveZ = clamp(moveZ, -1, 1);

    let camYawDelta = -this.lookDeltaX, camPitchDelta = -this.lookDeltaY;
    this.lookDeltaX = this.lookDeltaY = 0;
    if (this.keys.has('KeyQ') || this.keys.has('ArrowLeft')) camYawDelta += 2.2 * dt;
    if (this.keys.has('KeyZ') || this.keys.has('ArrowRight')) camYawDelta -= 2.2 * dt;

    let sprintHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchHeld.has('sprint');
    let jumpHeld = this.keys.has('Space') || this.touchHeld.has('leap');
    let attackPressed = this.justPressed.has('KeyJ') || this.touchJust.has('smash') || (this.mouseLmbJust && !this.isDragging);
    let clapPressed = this.justPressed.has('KeyK') || this.mouseRmbJust || this.touchJust.has('clap');
    let grabPressed = this.justPressed.has('KeyE') || this.justPressed.has('KeyF') || this.touchJust.has('grab');
    let weaponizePressed = this.justPressed.has('KeyX') || this.touchJust.has('gloves');
    let hammerPressed = this.justPressed.has('KeyG') || this.touchJust.has('hammer');
    let airDropPressed = this.justPressed.has('KeyC') || this.justPressed.has('ControlLeft') || this.touchJust.has('drop');
    let descendHeld = this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.touchHeld.has('drop');
    let devastatorPressed = this.justPressed.has('KeyV') || this.justPressed.has('KeyR') || this.touchJust.has('atomic');

    if (this.mouseLmbJust && this.pointerLocked) attackPressed = true;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp && gp.connected) {
      if (Math.abs(gp.axes[0]) > 0.16) moveX = gp.axes[0];
      if (Math.abs(gp.axes[1]) > 0.16) moveZ = -gp.axes[1];
      if (Math.abs(gp.axes[2]) > 0.16) camYawDelta -= gp.axes[2] * 2.5 * dt;
      if (Math.abs(gp.axes[3]) > 0.16) camPitchDelta -= gp.axes[3] * 1.8 * dt;
      if ((gp.buttons[7]?.value || 0) > 0.35) sprintHeld = true;
      if (gp.buttons[0]?.pressed) jumpHeld = true;
      const edge = (k, pressed) => { const r = !!pressed && !this.prevGp[k]; this.prevGp[k] = !!pressed; return r; };
      if (edge('atk', gp.buttons[2]?.pressed)) attackPressed = true;
      if (edge('clap', gp.buttons[3]?.pressed)) clapPressed = true;
      if (edge('grab', gp.buttons[1]?.pressed)) grabPressed = true;
      if (gp.buttons[4]?.pressed) descendHeld = true;
      if (edge('drop', gp.buttons[4]?.pressed)) airDropPressed = true;
      if (edge('atom', gp.buttons[5]?.pressed)) devastatorPressed = true;
    }

    const manuallyOrbiting = this.pointerLocked || this.isDragging || this.mouseRmbDown || this.lookPointerId !== null
      || this.keys.has('KeyQ') || this.keys.has('KeyZ') || this.keys.has('ArrowLeft') || this.keys.has('ArrowRight');

    this.justPressed.clear();
    this.touchJust.clear();
    this.mouseLmbJust = this.mouseRmbJust = false;

    return {
      moveX, moveZ, camYawDelta, camPitchDelta, manuallyOrbiting,
      sprintHeld, jumpHeld, descendHeld, attackPressed, clapPressed,
      grabPressed, weaponizePressed, hammerPressed, airDropPressed, devastatorPressed,
    };
  }
}
