// Articulated 3D model and procedural animation system for Toto "Gagamba Kid" Santos,
// a nimble little brown Filipino kid (~1.34m tall) with rich kayumanggi skin, spiky black hair,
// fluttering cloth-physics split bandana tails, DIY wrist web-shooters, and 3 switchable outfits.
// Includes fixed upright vertical wall-climb/wall-run animation, starfish wall-faceplant splat,
// one-arm car-catch stance, and 4-hit fist-fight brawler combos!

import {
  clamp, lerp, m4Copy, m4Create, m4FromSegment, m4RotateX, m4RotateY, m4RotateZ,
  m4Scale, m4TransformPoint, m4Translate, v3Copy,
} from './math.js';
import { TEX } from './textures.js';

export const OUTFITS = [
  {
    name: 'Homemade Web-Hoodie',
    torso: [0.88, 0.14, 0.16, 1],
    torsoTrim: [0.12, 0.34, 0.82, 1],
    emblem: [1.0, 0.84, 0.14, 1],
    sleeves: null,
    shorts: [0.12, 0.30, 0.72, 1],
    shoes: [0.90, 0.18, 0.18, 1],
    shoeTrim: [0.98, 0.98, 0.98, 1],
    bandana: [0.94, 0.14, 0.18, 1],
    isTsinelas: false,
    goggles: false,
  },
  {
    name: 'Barangay Sando & Tsinelas',
    torso: [0.96, 0.95, 0.90, 1],
    torsoTrim: [0.88, 0.16, 0.18, 1],
    emblem: [0.12, 0.36, 0.84, 1],
    sleeves: null,
    shorts: [0.24, 0.28, 0.36, 1],
    shoes: [0.16, 0.64, 0.94, 1],
    shoeTrim: [0.98, 0.96, 0.92, 1],
    bandana: [0.98, 0.78, 0.14, 1],
    isTsinelas: true,
    goggles: false,
  },
  {
    name: 'Classic Gagamba Street Suit',
    torso: [0.88, 0.12, 0.16, 1],
    torsoTrim: [0.10, 0.28, 0.78, 1],
    emblem: [0.98, 0.86, 0.18, 1],
    sleeves: [0.12, 0.30, 0.78, 1],
    shorts: [0.10, 0.26, 0.74, 1],
    shoes: [0.88, 0.12, 0.16, 1],
    shoeTrim: [0.10, 0.28, 0.78, 1],
    bandana: [0.92, 0.14, 0.18, 1],
    isTsinelas: false,
    goggles: true,
  },
];

// Rich warm Filipino kayumanggi brown skin tones
const SKIN = [0.49, 0.28, 0.16, 1];
const SKIN_EAR = [0.44, 0.25, 0.14, 1];
const HAIR = [0.05, 0.05, 0.06, 1];
const EYE_WHITE = [0.98, 0.98, 0.98, 1];
const EYE_PUPIL = [0.11, 0.07, 0.05, 1];
const SMILE = [0.98, 0.94, 0.90, 1];
const SHOOTER_SILVER = [0.78, 0.82, 0.88, 1];
const SHOOTER_BAND = [0.14, 0.16, 0.20, 1];

export class TotoCharacter {
  constructor() {
    this.outfitIndex = 0;
    this.animTime = 0;
    this.runCycle = 0;
    this.climbCycle = 0;
    this.scarfA = Array.from({ length: 6 }, () => ({ x: 0, y: 1.1, z: 0 }));
    this.scarfB = Array.from({ length: 6 }, () => ({ x: 0, y: 1.1, z: 0 }));
    this.scarfInitialized = false;
    this.rightHandWorld = { x: 0, y: 1.0, z: 0 };
    this.leftHandWorld = { x: 0, y: 1.0, z: 0 };
    this.headWorld = { x: 0, y: 1.2, z: 0 };
  }

  cycleOutfit() {
    this.outfitIndex = (this.outfitIndex + 1) % OUTFITS.length;
    return OUTFITS[this.outfitIndex];
  }

  getOutfit() {
    return OUTFITS[this.outfitIndex];
  }

  getWebHandWorldPos(handSide) {
    return handSide < 0 ? this.leftHandWorld : this.rightHandWorld;
  }

  updateScarf(anchorPos, faceYaw, playerVel, dt) {
    if (!this.scarfInitialized) {
      for (let i = 0; i < this.scarfA.length; i++) {
        v3Copy(this.scarfA[i], anchorPos);
        v3Copy(this.scarfB[i], anchorPos);
      }
      this.scarfInitialized = true;
    }
    const speed = Math.hypot(playerVel.x, playerVel.y, playerVel.z);
    const segLen = 0.072;
    const backX = -Math.sin(faceYaw);
    const backZ = -Math.cos(faceYaw);
    const rightX = Math.cos(faceYaw);
    const rightZ = -Math.sin(faceYaw);

    const simTail = (pts, sideSign, phaseOff) => {
      v3Copy(pts[0], anchorPos);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const cur = pts[i];
        const wave = Math.sin(this.animTime * (9.5 + speed * 0.35) - i * 0.95 + phaseOff);
        const breeze = 1.65 + Math.min(speed * 0.18, 5.0);
        const splay = sideSign * (0.55 + i * 0.12) + wave * 0.42;
        cur.x += (backX * breeze + rightX * splay) * dt;
        cur.z += (backZ * breeze + rightZ * splay) * dt;
        cur.y += (-0.55 + Math.cos(this.animTime * 8.5 - i * 0.7 + phaseOff) * 0.35) * dt;

        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        const dz = cur.z - prev.z;
        const d = Math.hypot(dx, dy, dz) || 1e-4;
        cur.x = prev.x + (dx / d) * segLen;
        cur.y = prev.y + (dy / d) * segLen;
        cur.z = prev.z + (dz / d) * segLen;
      }
    };

    simTail(this.scarfA, -1, 0);
    simTail(this.scarfB, 1, 2.3);
  }

  render(renderer, state, dt) {
    this.animTime += dt;
    const outfit = this.getOutfit();
    const prim = renderer.primitives;
    const speedH = Math.hypot(state.vel.x, state.vel.z);
    const speed3 = Math.hypot(state.vel.x, state.vel.y, state.vel.z);

    if (state.mode === 'ground') {
      this.runCycle += dt * (4.0 + speedH * 0.72);
    } else if (state.mode === 'wall') {
      if (speed3 > 0.35) {
        this.climbCycle += dt * (state.wallRunning ? 15.5 : 8.5);
      }
    } else {
      this.runCycle += dt * 4.0;
    }

    const root = m4Create();
    m4Translate(root, state.pos.x, state.pos.y, state.pos.z);

    let bodyPitch = 0;
    let bodyRoll = 0;
    let crouchY = 0;
    let trickPitch = 0;
    let trickYaw = 0;
    let trickRoll = 0;
    let effectiveFacingYaw = state.yaw;

    if (state.mode === 'wall') {
      // FIXED UPRIGHT VERTICAL WALL CLIMB / WALL RUN!
      // Point local +Z (belly/face/palms) straight INTO the building wall (-wallNormal),
      // keep head UPRIGHT (+Y), and pull close to the facade so palms & sneakers grip the wall!
      effectiveFacingYaw = Math.atan2(-state.wallNormal.x, -state.wallNormal.z);
      m4RotateY(root, effectiveFacingYaw);
      m4Translate(root, 0, 0, 0.20 - state.chargeJump * 0.08);
      if (state.chargeJump > 0.04) {
        bodyPitch = 0.22;
        crouchY = -0.14 * state.chargeJump;
      } else if (state.wallRunning) {
        bodyPitch = 0.32;
        bodyRoll = clamp(-state.wallClimbInputX * 0.35, -0.4, 0.4);
      } else {
        bodyPitch = 0.14;
        bodyRoll = clamp(-state.wallClimbInputX * 0.55, -0.65, 0.65);
      }
    } else if (state.mode === 'faceplant') {
      effectiveFacingYaw = Math.atan2(-state.faceplantNormal.x, -state.faceplantNormal.z);
      m4RotateY(root, effectiveFacingYaw);
      m4Translate(root, 0, 0, 0.26);
      bodyPitch = 0.08;
      const elapsed = state.faceplantDuration - state.faceplantTimer;
      bodyRoll = elapsed < 0.22 ? Math.sin(elapsed * 55) * 0.14 : 0.06;
    } else {
      m4RotateY(root, state.yaw);
    }

    if (state.mode === 'car_catch') {
      const isShove = state.carCatchPhase === 'crash';
      crouchY = isShove ? -0.14 : -0.23;
      bodyPitch = isShove ? 0.38 : 0.24;
      trickYaw = isShove ? -0.52 : -0.44;
    } else if (state.mode === 'ground') {
      if (state.attackTimer > 0) {
        const p = 1 - state.attackTimer / (state.heavyAttacking ? 0.34 : 0.24);
        if (state.comboStep === 1) trickYaw = -0.45 * Math.sin(p * Math.PI);
        else if (state.comboStep === 2) trickYaw = 0.55 * Math.sin(p * Math.PI);
        else if (state.comboStep === 3) trickYaw = p * Math.PI * 2;
        else { bodyPitch = -0.28 * Math.sin(p * Math.PI); crouchY = 0.16 * Math.sin(p * Math.PI); }
      } else if (state.chargeJump > 0.02) {
        crouchY = -0.24 * state.chargeJump;
        bodyPitch = 0.55 * state.chargeJump;
      } else if (state.perched) {
        crouchY = -0.26;
        bodyPitch = 0.58;
      } else if (speedH > 0.5) {
        bodyPitch = clamp(speedH * 0.022, 0.05, 0.34);
        crouchY = Math.abs(Math.sin(this.runCycle)) * 0.055;
      } else {
        crouchY = Math.sin(this.animTime * 3.2) * 0.018;
      }
    } else if (state.mode === 'swing') {
      bodyPitch = clamp(-state.vel.y * 0.028 + 0.18, -0.65, 0.85);
      bodyRoll = clamp(-state.turnRate * 0.22, -0.45, 0.45);
    } else if (state.mode === 'zip') {
      bodyPitch = 0.95;
    } else if (state.mode === 'air') {
      if (state.diving) {
        bodyPitch = 2.45;
      } else if (state.wallJumpFlipTimer > 0) {
        const p = 1 - state.wallJumpFlipTimer / 0.44;
        trickPitch = -p * Math.PI * 2;
      } else if (state.trickTimer > 0) {
        const p = 1 - state.trickTimer / Math.max(state.trickDuration, 0.01);
        if (state.trickType === 1) trickPitch = -p * Math.PI * 2;
        else if (state.trickType === 2) trickYaw = p * Math.PI * 4;
        else if (state.trickType === 3) { trickPitch = p * Math.PI * 2; crouchY = -0.15; }
        else { bodyPitch = 1.25; trickRoll = Math.sin(p * Math.PI * 2) * 0.45; }
      } else {
        bodyPitch = clamp(-state.vel.y * 0.024, -0.45, 0.72);
      }
    }

    if (state.dodgeTimer > 0) {
      const p = 1 - state.dodgeTimer / 0.38;
      trickPitch = -p * Math.PI * 2;
    }

    m4Translate(root, 0, 0.64 + crouchY, 0);
    if (trickYaw) m4RotateY(root, trickYaw);
    if (bodyPitch + trickPitch) m4RotateX(root, bodyPitch + trickPitch);
    if (bodyRoll + trickRoll) m4RotateZ(root, bodyRoll + trickRoll);

    const drawPart = (parent, mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, color, rim = 0.42) => {
      const m = m4Create();
      m4Copy(m, parent);
      if (tx || ty || tz) m4Translate(m, tx, ty, tz);
      if (ry) m4RotateY(m, ry);
      if (rx) m4RotateX(m, rx);
      if (rz) m4RotateZ(m, rz);
      if (sx !== 1 || sy !== 1 || sz !== 1) m4Scale(m, sx, sy, sz);
      renderer.drawMesh(mesh, m, { texId: TEX.WHITE, tint: color, rim });
      return m;
    };

    // === PELVIS / SHORTS ===
    drawPart(root, prim.box, 0, -0.02, 0, 0, 0, 0, 0.28, 0.16, 0.19, outfit.shorts);

    // === TORSO ===
    const torsoBase = m4Create();
    m4Copy(torsoBase, root);
    m4Translate(torsoBase, 0, 0.20, 0);
    drawPart(torsoBase, prim.box, 0, 0, 0, 0, 0, 0, 0.31, 0.34, 0.20, outfit.torso);
    drawPart(torsoBase, prim.box, -0.135, 0.0, 0, 0, 0, 0, 0.055, 0.32, 0.18, outfit.torsoTrim);
    drawPart(torsoBase, prim.box,  0.135, 0.0, 0, 0, 0, 0, 0.055, 0.32, 0.18, outfit.torsoTrim);
    drawPart(torsoBase, prim.sphere, 0, 0.04, 0.105, 0, 0, 0, 0.10, 0.10, 0.03, outfit.emblem, 0.6);
    drawPart(torsoBase, prim.box, 0, 0.04, 0.108, 0, 0, 0.78, 0.14, 0.025, 0.02, outfit.emblem, 0.6);
    drawPart(torsoBase, prim.box, 0, 0.04, 0.108, 0, 0, -0.78, 0.14, 0.025, 0.02, outfit.emblem, 0.6);
    drawPart(torsoBase, prim.sphere, 0, 0.04, -0.105, 0, 0, 0, 0.12, 0.12, 0.03, outfit.emblem, 0.6);
    drawPart(torsoBase, prim.box, 0, 0.04, -0.108, 0, 0, 0.78, 0.17, 0.028, 0.02, outfit.emblem, 0.6);
    drawPart(torsoBase, prim.box, 0, 0.04, -0.108, 0, 0, -0.78, 0.17, 0.028, 0.02, outfit.emblem, 0.6);
    if (this.outfitIndex === 0) {
      drawPart(torsoBase, prim.box, 0, 0.15, -0.09, 0.35, 0, 0, 0.22, 0.10, 0.10, outfit.torso);
    }

    // === NECK & HEAD ===
    const headBase = m4Create();
    m4Copy(headBase, torsoBase);
    m4Translate(headBase, 0, 0.23, 0.01);
    const headTiltX = state.mode === 'swing' ? -0.35 : (state.mode === 'wall' ? -0.45 : (state.diving ? -0.6 : 0));
    if (headTiltX) m4RotateX(headBase, headTiltX);

    drawPart(headBase, prim.cyl, 0, -0.03, 0, 0, 0, 0, 0.10, 0.10, 0.10, SKIN);
    drawPart(headBase, prim.sphere, 0, 0.12, 0, 0, 0, 0, 0.30, 0.31, 0.29, SKIN, 0.48);
    drawPart(headBase, prim.sphere, -0.15, 0.12, 0.0, 0, 0, 0, 0.055, 0.07, 0.05, SKIN_EAR);
    drawPart(headBase, prim.sphere,  0.15, 0.12, 0.0, 0, 0, 0, 0.055, 0.07, 0.05, SKIN_EAR);
    drawPart(headBase, prim.sphere, 0, 0.11, 0.145, 0, 0, 0, 0.048, 0.04, 0.045, SKIN);
    drawPart(headBase, prim.sphere, -0.056, 0.135, 0.132, 0, 0, 0, 0.052, 0.055, 0.03, EYE_WHITE, 0.2);
    drawPart(headBase, prim.sphere,  0.056, 0.135, 0.132, 0, 0, 0, 0.052, 0.055, 0.03, EYE_WHITE, 0.2);
    drawPart(headBase, prim.sphere, -0.055, 0.135, 0.145, 0, 0, 0, 0.030, 0.034, 0.022, EYE_PUPIL, 0.1);
    drawPart(headBase, prim.sphere,  0.055, 0.135, 0.145, 0, 0, 0, 0.030, 0.034, 0.022, EYE_PUPIL, 0.1);
    drawPart(headBase, prim.box, -0.056, 0.175, 0.134, 0, 0, 0.12, 0.055, 0.014, 0.018, HAIR);
    drawPart(headBase, prim.box,  0.056, 0.175, 0.134, 0, 0, -0.12, 0.055, 0.014, 0.018, HAIR);
    drawPart(headBase, prim.box, 0, 0.058, 0.135, 0.1, 0, 0, 0.095, 0.028, 0.022, SMILE, 0.2);

    drawPart(headBase, prim.cyl, 0, 0.195, 0, 0.08, 0, 0, 0.308, 0.062, 0.298, outfit.bandana, 0.45);
    drawPart(headBase, prim.sphere, 0, 0.19, -0.155, 0, 0, 0, 0.068, 0.068, 0.065, outfit.bandana, 0.45);
    if (outfit.goggles) {
      drawPart(headBase, prim.box, -0.06, 0.198, 0.145, 0, 0, 0.12, 0.085, 0.055, 0.04, EYE_WHITE, 0.5);
      drawPart(headBase, prim.box,  0.06, 0.198, 0.145, 0, 0, -0.12, 0.085, 0.055, 0.04, EYE_WHITE, 0.5);
    }

    drawPart(headBase, prim.sphere, 0, 0.20, -0.025, 0, 0, 0, 0.315, 0.23, 0.305, HAIR, 0.28);
    const spikes = [
      [0.0, 0.30, 0.05, -0.45, 0, 0, 0.075, 0.12, 0.075],
      [-0.08, 0.29, 0.04, -0.35, 0, 0.35, 0.07, 0.11, 0.07],
      [ 0.08, 0.29, 0.04, -0.35, 0, -0.35, 0.07, 0.11, 0.07],
      [0.0, 0.31, -0.04, 0.4, 0, 0, 0.08, 0.13, 0.08],
      [-0.10, 0.26, -0.06, 0.35, 0, 0.6, 0.065, 0.10, 0.065],
      [ 0.10, 0.26, -0.06, 0.35, 0, -0.6, 0.065, 0.10, 0.065],
      [0.0, 0.24, -0.13, 0.85, 0, 0, 0.08, 0.11, 0.07],
      [-0.13, 0.20, -0.02, 0, 0, 0.9, 0.06, 0.09, 0.06],
      [ 0.13, 0.20, -0.02, 0, 0, -0.9, 0.06, 0.09, 0.06],
    ];
    for (const s of spikes) {
      drawPart(headBase, prim.cone, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], HAIR, 0.3);
    }

    m4TransformPoint(headBase, { x: 0, y: 0.14, z: 0 }, this.headWorld);
    const knotWorld = m4TransformPoint(headBase, { x: 0, y: 0.19, z: -0.17 });
    this.updateScarf(knotWorld, effectiveFacingYaw, state.vel, dt);

    const drawRibbon = (pts, col) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const w = lerp(0.028, 0.012, i / (pts.length - 1));
        const segM = m4FromSegment(pts[i], pts[i + 1], w);
        renderer.drawMesh(prim.box, segM, { texId: TEX.WHITE, tint: col, rim: 0.45, castShadow: false });
      }
    };
    drawRibbon(this.scarfA, outfit.bandana);
    drawRibbon(this.scarfB, outfit.bandana);

    // === ARMS ===
    const buildArm = (side) => {
      const shoulder = m4Create();
      m4Copy(shoulder, torsoBase);
      m4Translate(shoulder, side * 0.195, 0.11, 0);

      let shX = 0, shZ = side * 0.16, elbX = -0.35;

      if (state.mode === 'faceplant') {
        const elapsed = state.faceplantDuration - state.faceplantTimer;
        shX = elapsed > 0.25 ? -2.75 : -1.55;
        shZ = side * (elapsed > 0.25 ? 0.42 : 1.15);
        elbX = -0.25;
      } else if (state.mode === 'car_catch') {
        const isShove = state.carCatchPhase === 'crash';
        if (side === 1) {
          shX = isShove ? -1.92 : -1.72;
          shZ = -0.18;
          elbX = -0.04;
        } else {
          shX = isShove ? 0.85 : 0.65;
          shZ = -0.78;
          elbX = -0.82;
        }
      } else if (state.mode === 'swing' && (state.swingHand === side || (state.webs && state.webs.length >= 2))) {
        shX = -2.85;
        shZ = side * 0.18;
        elbX = -0.12;
      } else if (state.mode === 'swing') {
        shX = -0.65 + Math.sin(this.animTime * 4) * 0.2;
        shZ = side * 0.85;
        elbX = -0.7;
      } else if (state.mode === 'zip') {
        shX = -2.7; shZ = side * 0.15; elbX = -0.15;
      } else if (state.attackTimer > 0) {
        if (state.comboStep === 1 && side === -1) { shX = -1.65; shZ = -0.08; elbX = -0.06; }
        else if (state.comboStep === 2 && side === 1) { shX = -1.75; shZ = 0.08; elbX = -0.05; }
        else if (state.comboStep === 4 && side === 1) { shX = -2.55; shZ = 0.12; elbX = -0.45; }
        else { shX = -0.65; shZ = side * 0.55; elbX = -1.1; }
      } else if (state.webShotTimer > 0 && side === 1) {
        shX = -1.55; shZ = 0.05; elbX = -0.05;
      } else if (state.mode === 'wall') {
        if (state.wallRunning) {
          const pump = Math.sin(this.climbCycle + (side < 0 ? Math.PI : 0));
          shX = -1.25 + pump * 0.95;
          shZ = side * 0.22;
          elbX = -1.15;
        } else {
          const crawl = Math.sin(this.climbCycle + (side < 0 ? Math.PI : 0));
          shX = -2.05 + crawl * 0.65;
          shZ = side * (0.48 + crawl * 0.15);
          elbX = -0.75 + crawl * 0.35;
        }
      } else if (state.mode === 'ground') {
        if (state.chargeJump > 0.02 || state.perched) {
          shX = -0.95; shZ = side * 0.42; elbX = -0.35;
        } else if (speedH > 0.5) {
          const swing = Math.sin(this.runCycle + (side < 0 ? Math.PI : 0)) * 0.95;
          shX = swing;
          shZ = side * 0.18;
          elbX = -0.85;
        } else {
          shX = Math.sin(this.animTime * 2.5 + side) * 0.08;
          shZ = side * 0.18;
          elbX = -0.32;
        }
      } else if (state.diving) {
        shX = 0.35; shZ = side * 0.28; elbX = -0.15;
      } else {
        shX = -1.25 + Math.sin(this.animTime * 6 + side) * 0.22;
        shZ = side * 0.75;
        elbX = -0.55;
      }

      m4RotateX(shoulder, shX);
      m4RotateZ(shoulder, shZ);

      const upperCol = outfit.sleeves ?? SKIN;
      drawPart(shoulder, prim.cyl, 0, -0.10, 0, 0, 0, 0, 0.082, 0.20, 0.082, upperCol);

      const elbow = m4Create();
      m4Copy(elbow, shoulder);
      m4Translate(elbow, 0, -0.20, 0);
      m4RotateX(elbow, elbX);
      drawPart(elbow, prim.cyl, 0, -0.095, 0, 0, 0, 0, 0.072, 0.19, 0.072, SKIN);
      const isCaustic = (state.causticTimer || 0) > 0;
      if (isCaustic) {
        // Upgraded Obsidian-Black Caustic Web-Shooters with glowing acid-lime canisters!
        drawPart(elbow, prim.cyl, 0, -0.155, 0, 0, 0, 0, 0.105, 0.072, 0.105, [0.05, 0.06, 0.07, 1], 0.75);
        const noz = m4Create();
        m4Copy(noz, elbow);
        m4Translate(noz, 0, -0.155, 0.052);
        m4Scale(noz, 0.056, 0.064, 0.048);
        renderer.drawMesh(prim.box, noz, { texId: TEX.WHITE, tint: [0.46, 1.0, 0.16, 1], emissive: 0.95, rim: 0.8 });
      } else {
        drawPart(elbow, prim.cyl, 0, -0.155, 0, 0, 0, 0, 0.088, 0.055, 0.088, SHOOTER_BAND);
        drawPart(elbow, prim.box, 0, -0.155, 0.042, 0, 0, 0, 0.042, 0.05, 0.036, SHOOTER_SILVER, 0.6);
      }
      drawPart(elbow, prim.sphere, 0, -0.21, 0, 0, 0, 0, 0.078, 0.078, 0.075, SKIN);

      const handOut = side < 0 ? this.leftHandWorld : this.rightHandWorld;
      m4TransformPoint(elbow, { x: 0, y: -0.21, z: 0.02 }, handOut);
    };

    buildArm(-1);
    buildArm(1);

    // === LEGS ===
    const buildLeg = (side) => {
      const hip = m4Create();
      m4Copy(hip, root);
      m4Translate(hip, side * 0.088, -0.07, 0);

      let hipX = 0, hipZ = side * 0.05, kneeX = 0.08;

      if (state.mode === 'faceplant') {
        hipX = -0.15;
        hipZ = side * 0.55;
        kneeX = 0.35;
      } else if (state.mode === 'car_catch') {
        if (side === -1) {
          hipX = -0.92; hipZ = -0.24; kneeX = 1.18;
        } else {
          hipX = 0.65; hipZ = 0.34; kneeX = 0.32;
        }
      } else if (state.mode === 'wall') {
        if (state.wallRunning) {
          const stride = Math.sin(this.climbCycle + (side > 0 ? Math.PI : 0));
          hipX = -0.55 + stride * 0.85;
          hipZ = side * 0.14;
          kneeX = 0.95 - stride * 0.55;
        } else {
          const crawl = Math.sin(this.climbCycle + (side > 0 ? Math.PI : 0));
          hipX = -0.92 + crawl * 0.52;
          hipZ = side * 0.48;
          kneeX = 1.32 - crawl * 0.38;
        }
      } else if (state.mode === 'ground') {
        if (state.attackTimer > 0 && state.comboStep === 3 && side === 1) {
          hipX = -1.55; hipZ = 0.35; kneeX = 0.1;
        } else if (state.chargeJump > 0.02 || state.perched) {
          hipX = -1.15; hipZ = side * 0.34; kneeX = 1.65;
        } else if (speedH > 0.5) {
          const stride = Math.sin(this.runCycle + (side > 0 ? Math.PI : 0));
          hipX = stride * 0.85;
          kneeX = stride < 0 ? -stride * 1.15 : 0.15;
        } else {
          hipX = 0.04 * side;
          kneeX = 0.08;
        }
      } else if (state.mode === 'swing') {
        const pump = clamp(-state.vel.y * 0.04, -0.4, 0.5);
        hipX = -1.05 + pump + (side < 0 ? -0.25 : 0.2);
        hipZ = side * 0.16;
        kneeX = 1.35 + (side < 0 ? 0.3 : -0.2);
      } else if (state.diving) {
        hipX = 0.22; kneeX = 0.22;
      } else if (state.trickType === 3 && state.trickTimer > 0) {
        hipX = -1.65; kneeX = 2.05;
      } else {
        hipX = side < 0 ? -0.78 : -0.25;
        hipZ = side * 0.14;
        kneeX = side < 0 ? 1.2 : 0.55;
      }

      m4RotateX(hip, hipX);
      m4RotateZ(hip, hipZ);

      drawPart(hip, prim.cyl, 0, -0.09, 0, 0, 0, 0, 0.118, 0.18, 0.118, outfit.shorts);
      drawPart(hip, prim.cyl, 0, -0.20, 0, 0, 0, 0, 0.092, 0.08, 0.092, SKIN);

      const knee = m4Create();
      m4Copy(knee, hip);
      m4Translate(knee, 0, -0.24, 0);
      m4RotateX(knee, kneeX);
      drawPart(knee, prim.cyl, 0, -0.115, 0, 0, 0, 0, 0.082, 0.23, 0.082, SKIN);

      if (outfit.isTsinelas) {
        drawPart(knee, prim.box, 0, -0.245, 0.035, 0, 0, 0, 0.105, 0.025, 0.20, outfit.shoes);
        drawPart(knee, prim.box, 0, -0.225, 0.03, 0, 0, 0, 0.088, 0.032, 0.16, SKIN);
        drawPart(knee, prim.box, 0, -0.21, 0.055, 0.35, 0, 0, 0.085, 0.018, 0.04, outfit.shoeTrim);
      } else {
        drawPart(knee, prim.box, 0, -0.23, 0.032, 0, 0, 0, 0.105, 0.075, 0.205, outfit.shoes);
        drawPart(knee, prim.box, 0, -0.262, 0.035, 0, 0, 0, 0.112, 0.024, 0.215, outfit.shoeTrim);
      }
    };

    buildLeg(-1);
    buildLeg(1);
  }
}
