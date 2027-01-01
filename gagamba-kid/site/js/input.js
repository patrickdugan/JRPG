// Unified Input Controller for Gagamba Kid: Kalye Skyline.
// Normalizes Keyboard+Mouse, Multi-Touch Mobile Overlay (iPhone & Android), and Gamepads
// into a single consistent frame input state with zero input conflicts.

import { clamp } from './math.js';

export class UnifiedInput {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.keys = new Set();
    this.justPressed = new Set();
    this.mouseLmbDown = false;
    this.mouseRmbDown = false;
    this.mouseLmbJust = false;
    this.mouseRmbJust = false;
    this.isDraggingMouse = false;
    this.pointerLocked = false;
    this.prevSwingHeld = false;

    // Camera look deltas accumulated per frame from mouse, touch drag, or gamepad
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    // Multi-Touch Mobile State (iPhone Safari + Android Chrome)
    this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    this.touchOverlayVisible = this.isTouchDevice;
    this.joyPointerId = null;
    this.joyOrigin = { x: 0, y: 0 };
    this.joyVec = { x: 0, y: 0 };
    this.lookPointerId = null;
    this.lookLast = { x: 0, y: 0 };
    this.touchHeld = new Set();
    this.touchJust = new Set();

    // Gamepad edge triggers
    this.prevGp = { jump: false, zip: false, atk: false, web: false, dodge: false, reflex: false, heavy: false };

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
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10'].includes(code)) {
        e.preventDefault();
      }
      this.callbacks.onAnyInteraction();
      if (!this.keys.has(code)) {
        this.justPressed.add(code);
        this.callbacks.onHotkey(code);
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchHeld.clear();
      this.mouseLmbDown = false;
      this.mouseRmbDown = false;
      this.joyPointerId = null;
      this.joyVec.x = this.joyVec.y = 0;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      this.callbacks.onAnyInteraction();
      if (e.button === 0) {
        this.mouseLmbDown = true;
        this.mouseLmbJust = true;
        this.isDraggingMouse = true;
      } else if (e.button === 2) {
        this.mouseRmbDown = true;
        this.mouseRmbJust = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) { this.mouseLmbDown = false; this.isDraggingMouse = false; }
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
      if (this.pointerLocked || this.isDraggingMouse || this.mouseRmbDown) {
        this.lookDeltaX += e.movementX * 0.0042;
        this.lookDeltaY += e.movementY * 0.0036;
      }
    });
  }

  _bindTouchControls() {
    const joyZone = document.getElementById('touch-joy-zone');
    const joyKnob = document.getElementById('touch-joy-knob');
    const lookZone = document.getElementById('touch-look-zone');

    // Sync initial visibility
    this.setTouchOverlayVisible(this.touchOverlayVisible);

    // Virtual Analog Thumbstick (Left Thumb)
    if (joyZone && joyKnob) {
      const maxR = 46;
      const updateKnob = (clientX, clientY) => {
        const dx = clientX - this.joyOrigin.x;
        const dy = clientY - this.joyOrigin.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxR);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
        const mag = clamped / maxR;
        if (mag < 0.12) {
          this.joyVec.x = 0; this.joyVec.y = 0;
        } else {
          this.joyVec.x = kx / maxR;
          this.joyVec.y = -ky / maxR; // Up on stick = +moveZ forward!
        }
      };

      joyZone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onAnyInteraction();
        this.joyPointerId = e.pointerId;
        joyZone.setPointerCapture(e.pointerId);
        const rect = joyZone.getBoundingClientRect();
        this.joyOrigin.x = rect.left + rect.width * 0.5;
        this.joyOrigin.y = rect.top + rect.height * 0.5;
        updateKnob(e.clientX, e.clientY);
      });

      joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        updateKnob(e.clientX, e.clientY);
      });

      const endJoy = (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        this.joyPointerId = null;
        this.joyVec.x = 0; this.joyVec.y = 0;
        joyKnob.style.transform = 'translate(0px, 0px)';
      };
      joyZone.addEventListener('pointerup', endJoy);
      joyZone.addEventListener('pointercancel', endJoy);
    }

    // Right-Side Touch Camera Orbit Pad
    if (lookZone) {
      lookZone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.callbacks.onAnyInteraction();
        if (this.lookPointerId !== null) return;
        this.lookPointerId = e.pointerId;
        lookZone.setPointerCapture(e.pointerId);
        this.lookLast.x = e.clientX;
        this.lookLast.y = e.clientY;
      });
      lookZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.lookPointerId) return;
        e.preventDefault();
        const dx = e.clientX - this.lookLast.x;
        const dy = e.clientY - this.lookLast.y;
        this.lookLast.x = e.clientX;
        this.lookLast.y = e.clientY;
        this.lookDeltaX += dx * 0.0068;
        this.lookDeltaY += dy * 0.0052;
      });
      const endLook = (e) => {
        if (e.pointerId !== this.lookPointerId) return;
        this.lookPointerId = null;
      };
      lookZone.addEventListener('pointerup', endLook);
      lookZone.addEventListener('pointercancel', endLook);
    }

    // Multi-Touch Action Buttons (SWING, JUMP, PUNCH, WEB, DODGE, ZIP, DIVE, REFLEX)
    document.querySelectorAll('[data-touch-action]').forEach((btn) => {
      const action = btn.dataset.touchAction;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onAnyInteraction();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('active');
        if (!this.touchHeld.has(action)) this.touchJust.add(action);
        this.touchHeld.add(action);
      });
      const endBtn = (e) => {
        if (e.cancelable) e.preventDefault();
        btn.classList.remove('active');
        this.touchHeld.delete(action);
      };
      btn.addEventListener('pointerup', endBtn);
      btn.addEventListener('pointercancel', endBtn);
    });
  }

  sample(dt, hasActiveEnemies) {
    let moveX = this.joyVec.x;
    let moveZ = this.joyVec.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;
    if (this.keys.has('KeyD')) moveX += 1;
    if (this.keys.has('KeyA')) moveX -= 1;
    moveX = clamp(moveX, -1, 1);
    moveZ = clamp(moveZ, -1, 1);

    // Keyboard camera orbit
    let camYawDelta = -this.lookDeltaX;
    let camPitchDelta = -this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    if (this.keys.has('KeyQ') || this.keys.has('ArrowLeft')) camYawDelta += 2.2 * dt;
    if (this.keys.has('KeyZ') || this.keys.has('ArrowRight')) camYawDelta -= 2.2 * dt;

    let swingHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mouseRmbDown || this.touchHeld.has('swing');
    let jumpHeld = this.keys.has('Space') || this.touchHeld.has('jump');
    let jumpPressed = this.justPressed.has('Space') || this.touchJust.has('jump');
    let zipPressed = this.justPressed.has('KeyE') || this.justPressed.has('KeyF') || this.touchJust.has('zip');
    let diveHeld = this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.touchHeld.has('dive');
    let attackPressed = this.justPressed.has('KeyJ') || this.touchJust.has('punch') || (this.mouseLmbJust && !this.isDraggingMouse);
    let heavyAttackPressed = this.justPressed.has('KeyX') || this.touchJust.has('heavy');
    let webShotPressed = this.justPressed.has('KeyK') || this.justPressed.has('KeyR') || this.touchJust.has('web');
    let dodgePressed = this.justPressed.has('KeyL') || this.keys.has('AltLeft') && this.justPressed.has('AltLeft') || this.justPressed.has('AltRight') || this.touchJust.has('dodge');
    let reflexTogglePressed = this.justPressed.has('KeyV') || this.justPressed.has('Tab') || this.touchJust.has('reflex');

    if (this.mouseLmbJust && (this.pointerLocked || hasActiveEnemies)) {
      attackPressed = true;
    }

    let trickPressed = 0;
    if (this.justPressed.has('Digit1') || this.touchJust.has('trick')) trickPressed = 1;
    else if (this.justPressed.has('Digit2')) trickPressed = 2;
    else if (this.justPressed.has('Digit3')) trickPressed = 3;
    else if (this.justPressed.has('Digit4')) trickPressed = 4;

    // Standard Gamepad (PS / Xbox / Backbone / iOS MFi / Android Bluetooth)
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp && gp.connected) {
      if (Math.abs(gp.axes[0]) > 0.16) moveX = gp.axes[0];
      if (Math.abs(gp.axes[1]) > 0.16) moveZ = -gp.axes[1];
      if (Math.abs(gp.axes[2]) > 0.16) camYawDelta -= gp.axes[2] * 2.6 * dt;
      if (Math.abs(gp.axes[3]) > 0.16) camPitchDelta -= gp.axes[3] * 1.9 * dt;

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
      if (btnA && !this.prevGp.jump) jumpPressed = true;
      if (btnL1 && !this.prevGp.zip) zipPressed = true;
      if (btnX && !this.prevGp.atk) attackPressed = true;
      if (btnY && !this.prevGp.web) webShotPressed = true;
      if (btnB && !this.prevGp.dodge) dodgePressed = true;
      if (btnR1 && !this.prevGp.reflex) reflexTogglePressed = true;

      this.prevGp.jump = btnA;
      this.prevGp.zip = btnL1;
      this.prevGp.atk = btnX;
      this.prevGp.web = btnY;
      this.prevGp.dodge = btnB;
      this.prevGp.reflex = btnR1;
    }

    const swingJustPressed = swingHeld && !this.prevSwingHeld;
    this.prevSwingHeld = swingHeld;
    this.justPressed.clear();
    this.touchJust.clear();
    this.mouseLmbJust = false;
    this.mouseRmbJust = false;

    const manuallyOrbiting = this.pointerLocked || this.isDraggingMouse || this.mouseRmbDown
      || this.lookPointerId !== null
      || this.keys.has('KeyQ') || this.keys.has('KeyZ') || this.keys.has('ArrowLeft') || this.keys.has('ArrowRight');

    return {
      moveX, moveZ,
      camYawDelta, camPitchDelta,
      manuallyOrbiting,
      swingHeld, swingJustPressed,
      jumpHeld, jumpPressed,
      zipPressed, diveHeld,
      attackPressed, heavyAttackPressed,
      webShotPressed, dodgePressed,
      reflexTogglePressed, trickPressed,
    };
  }
}
