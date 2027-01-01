// Articulated 2.85m Towering HULK 3D Titan Rig for HULK: ULTIMATE SMASH!
// Supports 3 iconic switchable skins [O], dynamic overhead Car/Tank carry,
// iconic Ultimate Destruction STEEL BOXING GLOVES (crumpled car halves strapped to fists!),
// Thunderclap, Super-Leap crouch, upright skyscraper Wall-Run, and Critical Mass gamma glow!

import {
  clamp, m4Copy, m4Create, m4RotateX, m4RotateY, m4RotateZ, m4Scale, m4Translate,
} from './math.js';
import { TEX } from './textures.js';

export const HULK_SKINS = [
  {
    name: 'Savage Gamma Green',
    skin: [0.24, 0.64, 0.22, 1],
    skinDark: [0.16, 0.48, 0.16, 1],
    pants: [0.42, 0.22, 0.58, 1],
    pantsTorn: [0.32, 0.16, 0.46, 1],
    hair: [0.06, 0.08, 0.07, 1],
    eyes: [0.68, 1.0, 0.42, 1],
    aura: [0.34, 1.0, 0.24, 1],
  },
  {
    name: 'Joe Fixit Gray',
    skin: [0.46, 0.49, 0.52, 1],
    skinDark: [0.32, 0.35, 0.38, 1],
    pants: [0.16, 0.18, 0.24, 1],
    pantsTorn: [0.26, 0.28, 0.36, 1],
    hair: [0.08, 0.08, 0.10, 1],
    eyes: [0.85, 0.92, 1.0, 1],
    aura: [0.65, 0.85, 1.0, 1],
  },
  {
    name: 'Red Rage Titan',
    skin: [0.76, 0.18, 0.14, 1],
    skinDark: [0.54, 0.11, 0.09, 1],
    pants: [0.14, 0.14, 0.16, 1],
    pantsTorn: [0.22, 0.16, 0.16, 1],
    hair: [0.08, 0.06, 0.06, 1],
    eyes: [1.0, 0.86, 0.22, 1],
    aura: [1.0, 0.42, 0.12, 1],
  },
];

export class HulkCharacter {
  constructor() {
    this.skinIndex = 0;
    this.runCycle = 0;
    this.climbCycle = 0;
    this.animTime = 0;
  }

  cycleSkin() {
    this.skinIndex = (this.skinIndex + 1) % HULK_SKINS.length;
    return HULK_SKINS[this.skinIndex];
  }

  getSkin() {
    return HULK_SKINS[this.skinIndex];
  }

  render(renderer, state, dt) {
    this.animTime += dt;
    const prim = renderer.primitives;
    const sk = this.getSkin();
    const speedH = Math.hypot(state.vel.x, state.vel.z);
    if (state.mode === 'ground' && speedH > 0.5) {
      this.runCycle += dt * clamp(speedH * 0.65, 5.0, 15.5);
    } else if (state.mode === 'wall') {
      this.climbCycle += dt * clamp(Math.hypot(state.vel.x, state.vel.y, state.vel.z) * 0.8, 3.0, 16.0);
    }

    const isCrit = state.rage >= state.maxRage;
    const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 9);
    const critEmiss = isCrit ? 0.16 + pulse * 0.14 : 0;

    const root = m4Create();
    m4Translate(root, state.pos.x, state.pos.y, state.pos.z);

    let bodyPitch = 0;
    let bodyRoll = 0;
    let crouchY = 0;
    let twistYaw = 0;

    if (state.mode === 'wall') {
      const faceYaw = Math.atan2(-state.wallNormal.x, -state.wallNormal.z);
      m4RotateY(root, faceYaw);
      m4Translate(root, 0, 0, 0.34);
      bodyPitch = 0.16;
    } else {
      m4RotateY(root, state.yaw);
    }

    if (state.mode === 'ground') {
      if (state.hammerTimer > 0) {
        const p = 1 - state.hammerTimer / 0.62;
        if (p < 0.52) {
          // 360-degree Gamma Hammer whirlwind spin-up!
          twistYaw = (p / 0.52) * Math.PI * 2;
          crouchY = 0.16 * Math.sin((p / 0.52) * Math.PI);
          bodyPitch = -0.18;
        } else {
          // Colossal overhead Hammer Smash into the street!
          const slamT = (p - 0.52) / 0.48;
          crouchY = -0.36 * Math.sin(slamT * Math.PI);
          bodyPitch = 0.62 * Math.sin(slamT * Math.PI);
        }
      } else if (state.devastatorTimer > 0) {
        crouchY = -0.35;
        bodyPitch = 0.55;
      } else if (state.clapTimer > 0) {
        crouchY = -0.14;
        bodyPitch = 0.18;
      } else if (state.attackTimer > 0) {
        const p = 1 - state.attackTimer / 0.32;
        if (state.comboStep === 1) twistYaw = -0.65 * Math.sin(p * Math.PI);
        else if (state.comboStep === 2) twistYaw = 0.72 * Math.sin(p * Math.PI);
        else { bodyPitch = 0.52 * Math.sin(p * Math.PI); crouchY = -0.22 * Math.sin(p * Math.PI); }
      } else if (state.chargeLeap > 0.03) {
        crouchY = -0.48 * state.chargeLeap;
        bodyPitch = 0.62 * state.chargeLeap;
      } else if (speedH > 1.0) {
        bodyPitch = clamp(speedH * 0.016, 0.1, 0.38);
        crouchY = Math.abs(Math.sin(this.runCycle)) * 0.12;
      } else {
        crouchY = Math.sin(this.animTime * 2.8) * 0.03;
      }
    } else if (state.mode === 'air') {
      if (state.airDropActive) {
        bodyPitch = 0.75;
        crouchY = -0.15;
      } else {
        bodyPitch = clamp(-state.vel.y * 0.018, -0.35, 0.55);
      }
    }

    m4Translate(root, 0, 1.32 + crouchY, 0);
    if (twistYaw) m4RotateY(root, twistYaw);
    if (bodyPitch) m4RotateX(root, bodyPitch);
    if (bodyRoll) m4RotateZ(root, bodyRoll);

    const part = (parent, mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, color, emissive = 0, rim = 0.45) => {
      const m = m4Create();
      m4Copy(m, parent);
      if (tx || ty || tz) m4Translate(m, tx, ty, tz);
      if (ry) m4RotateY(m, ry);
      if (rx) m4RotateX(m, rx);
      if (rz) m4RotateZ(m, rz);
      if (sx !== 1 || sy !== 1 || sz !== 1) m4Scale(m, sx, sy, sz);
      renderer.drawMesh(mesh, m, { texId: TEX.WHITE, tint: color, emissive, rim });
      return m;
    };

    // === SHREDDED PURPLE PANTS PELVIS ===
    part(root, prim.box, 0, -0.08, 0, 0, 0, 0, 0.88, 0.46, 0.56, sk.pants, 0, 0.3);
    // Jagged torn pant fringes
    for (const s of [-1, 1]) {
      part(root, prim.box, s * 0.34, -0.30, 0.16, 0.1, 0, s * 0.2, 0.28, 0.18, 0.24, sk.pantsTorn, 0, 0.3);
      part(root, prim.box, s * 0.34, -0.30, -0.16, -0.1, 0, s * 0.2, 0.28, 0.18, 0.24, sk.pantsTorn, 0, 0.3);
    }

    // === TREE-TRUNK LEGS ===
    for (const s of [-1, 1]) {
      const hip = m4Create();
      m4Copy(hip, root);
      m4Translate(hip, s * 0.32, -0.24, 0);

      let hipX = 0, kneeX = 0.14;
      if (state.mode === 'wall') {
        const c = Math.sin(this.climbCycle + (s > 0 ? Math.PI : 0));
        hipX = -0.75 + c * 0.65;
        kneeX = 1.1 - c * 0.4;
      } else if (state.mode === 'ground') {
        if (state.chargeLeap > 0.03) {
          hipX = -0.95 * state.chargeLeap;
          kneeX = 1.55 * state.chargeLeap;
        } else if (speedH > 1.0) {
          const st = Math.sin(this.runCycle + (s > 0 ? Math.PI : 0));
          hipX = st * 0.82;
          kneeX = st < 0 ? -st * 0.95 : 0.18;
        } else {
          hipX = 0.06;
        }
      } else {
        hipX = s < 0 ? -0.68 : -0.22;
        kneeX = s < 0 ? 1.05 : 0.45;
      }

      m4RotateX(hip, hipX);
      part(hip, prim.cyl, 0, -0.26, 0, 0, 0, 0, 0.42, 0.56, 0.42, sk.pants, 0, 0.3);
      const knee = m4Create();
      m4Copy(knee, hip);
      m4Translate(knee, 0, -0.54, 0);
      m4RotateX(knee, kneeX);
      part(knee, prim.cyl, 0, -0.26, 0, 0, 0, 0, 0.34, 0.54, 0.36, sk.skin, critEmiss);
      part(knee, prim.box, 0, -0.54, 0.14, 0, 0, 0, 0.38, 0.18, 0.56, sk.skinDark, critEmiss);
    }

    // === MASSIVE HULKING BARREL TORSO + TRAPEZIUS + BOULDER SHOULDERS ===
    const chest = m4Create();
    m4Copy(chest, root);
    m4Translate(chest, 0, 0.56, 0.04);
    m4RotateX(chest, 0.14);
    // Lower abs + barrel ribcage + bulging traps
    part(chest, prim.box, 0, -0.26, 0.02, 0, 0, 0, 0.92, 0.42, 0.54, sk.skinDark, critEmiss);
    part(chest, prim.box, 0, 0.14, 0.04, 0, 0, 0, 1.38, 0.78, 0.74, sk.skin, critEmiss);
    // Hulking pecs & trapezius ridge
    part(chest, prim.sphere, -0.34, 0.22, 0.28, 0, 0, 0, 0.64, 0.46, 0.42, sk.skin, critEmiss);
    part(chest, prim.sphere,  0.34, 0.22, 0.28, 0, 0, 0, 0.64, 0.46, 0.42, sk.skin, critEmiss);
    part(chest, prim.sphere, 0, 0.54, -0.06, 0, 0, 0, 1.06, 0.48, 0.62, sk.skinDark, critEmiss);
    // Massive boulder deltoids
    part(chest, prim.sphere, -0.78, 0.34, 0, 0, 0, 0, 0.58, 0.56, 0.56, sk.skin, critEmiss);
    part(chest, prim.sphere,  0.78, 0.34, 0, 0, 0, 0, 0.58, 0.56, 0.56, sk.skin, critEmiss);

    // === HEAD: FURROWED BROW, GLOWING RAGE EYES, SNARLING JAW, WILD BLACK HAIR ===
    const head = m4Create();
    m4Copy(head, chest);
    m4Translate(head, 0, 0.74, 0.18);
    part(head, prim.box, 0, 0.08, 0, 0, 0, 0, 0.46, 0.48, 0.46, sk.skin, critEmiss);
    // Heavy angry brow ridge & snarling jaw
    part(head, prim.box, 0, 0.18, 0.22, 0.12, 0, 0, 0.48, 0.12, 0.12, sk.skinDark, critEmiss);
    part(head, prim.box, 0, -0.10, 0.18, 0, 0, 0, 0.40, 0.16, 0.22, sk.skinDark, critEmiss);
    // Gritted teeth snarl
    part(head, prim.box, 0, -0.06, 0.28, 0, 0, 0, 0.26, 0.07, 0.05, [0.96, 0.96, 0.92, 1], 0.3);
    // Piercing glowing rage eyes
    const eyeEm = isCrit ? 1.0 : 0.75;
    part(head, prim.box, -0.12, 0.11, 0.24, 0, 0, -0.18, 0.12, 0.06, 0.05, sk.eyes, eyeEm);
    part(head, prim.box,  0.12, 0.11, 0.24, 0, 0,  0.18, 0.12, 0.06, 0.05, sk.eyes, eyeEm);
    // Messy wild Savage Hulk hair
    part(head, prim.box, 0, 0.32, -0.03, -0.1, 0, 0, 0.50, 0.18, 0.50, sk.hair, 0, 0.2);
    part(head, prim.box, 0, 0.24, 0.22, 0.2, 0, 0, 0.46, 0.12, 0.12, sk.hair, 0, 0.2);

    // === MONSTROUS ARMS + OPTIONAL STEEL CAR BOXING GLOVES OR GIANT GAMMA HULK HAMMER!! ===
    const hasHammer = (state.hammerHits || 0) > 0 || (state.hammerTimer || 0) > 0;
    const hasGloves = !hasHammer && (state.steelFistsHits || 0) > 0;
    const gloveCol = state.steelFistsColor || [0.96, 0.76, 0.14, 1];
    for (const s of [-1, 1]) {
      const sh = m4Create();
      m4Copy(sh, chest);
      m4Translate(sh, s * 0.88, 0.26, 0);

      let rx = -0.25, rz = s * 0.26, ex = -0.45;
      if (state.heldVehicle) {
        // Hoisting a whole car or tank high overhead!!
        rx = -2.95; rz = s * 0.14; ex = -0.25;
      } else if (state.hammerTimer > 0) {
        const p = 1 - state.hammerTimer / 0.62;
        if (p < 0.52) {
          // Sweeping horizontal 360 whirlwind hammer swing!
          rx = -1.65; rz = s * 0.75; ex = -0.18;
        } else {
          // Overhead two-handed thunderous hammer slam!
          const slamT = Math.min(1, (p - 0.52) / 0.32);
          rx = -2.95 + slamT * 2.15;
          rz = -s * 0.24;
          ex = -0.12;
        }
      } else if (state.clapTimer > 0) {
        // GAMMA THUNDERCLAP: wind wide -> SLAP palms together in front!
        const p = 1 - state.clapTimer / 0.45;
        if (p < 0.4) {
          rx = -1.45; rz = s * (1.25 * (p / 0.4)); ex = -0.2;
        } else {
          rx = -1.55; rz = -s * 0.48; ex = -0.12;
        }
      } else if (state.devastatorTimer > 0) {
        rx = -1.05; rz = s * 0.25; ex = -0.15;
      } else if (state.airDropActive) {
        rx = -2.4; rz = s * 0.22; ex = -0.3;
      } else if (state.mode === 'wall') {
        const c = Math.sin(this.climbCycle + (s < 0 ? Math.PI : 0));
        rx = -2.1 + c * 0.8; rz = s * 0.35; ex = -0.65;
      } else if (state.attackTimer > 0) {
        const p = 1 - state.attackTimer / 0.32;
        const swing = Math.sin(p * Math.PI);
        if (hasHammer && s === 1) { rx = -2.85 + swing * 2.35; rz = -0.25; ex = -0.12; }
        else if (state.comboStep === 1 && s === 1) { rx = -1.55 * swing; rz = -0.35 * swing; ex = -0.15; }
        else if (state.comboStep === 2 && s === -1) { rx = -1.65 * swing; rz = 0.38 * swing; ex = -0.15; }
        else if (state.comboStep === 3) { rx = -2.8 + swing * 2.1; rz = s * 0.18; ex = -0.15; }
      } else if (hasHammer && s === 1 && state.mode === 'ground') {
        // Resting giant Gamma Hammer menacingly across shoulder / ready stance!
        rx = -1.35; rz = 0.22; ex = -0.55;
      } else if (state.chargeLeap > 0.03) {
        rx = 0.35 * state.chargeLeap; rz = s * 0.48; ex = -0.85;
      } else if (state.mode === 'ground' && speedH > 1.0) {
        rx = -0.35 + Math.sin(this.runCycle + (s < 0 ? Math.PI : 0)) * 0.92;
        rz = s * 0.28;
      } else if (state.mode === 'air') {
        rx = -2.1; rz = s * 0.55; ex = -0.35;
      }

      m4RotateX(sh, rx);
      m4RotateZ(sh, rz);
      part(sh, prim.cyl, 0, -0.34, 0, 0, 0, 0, 0.42, 0.68, 0.42, sk.skin, critEmiss);

      const elb = m4Create();
      m4Copy(elb, sh);
      m4Translate(elb, 0, -0.64, 0);
      m4RotateX(elb, ex);
      part(elb, prim.cyl, 0, -0.32, 0, 0, 0, 0, 0.38, 0.66, 0.38, sk.skinDark, critEmiss);

      if (hasGloves) {
        // ICONIC HULK: ULTIMATE DESTRUCTION — CRUMPLED CAR-HALF STEEL BOXING GLOVES!!
        part(elb, prim.box, 0, -0.76, 0.04, 0.1, 0, s * 0.08, 0.88, 0.72, 0.96, gloveCol, 0.08, 0.7);
        part(elb, prim.box, 0, -0.78, 0.52, 0, 0, 0, 0.82, 0.28, 0.16, [0.76, 0.80, 0.86, 1], 0.15, 0.8);
        part(elb, prim.box, s * 0.36, -0.62, -0.1, 0, 0, 0, 0.24, 0.46, 0.46, [0.14, 0.15, 0.18, 1], 0, 0.4);
      } else {
        part(elb, prim.box, 0, -0.72, 0.04, 0, 0, 0, 0.52, 0.48, 0.54, sk.skin, critEmiss);
      }

      // === COLOSSAL 3.6m GAMMA HULK HAMMER IN HULK'S RIGHT FIST! ===
      if (hasHammer && s === 1) {
        const ham = m4Create();
        m4Copy(ham, elb);
        m4Translate(ham, 0, -0.74, 0.22);
        m4RotateX(ham, Math.PI * 0.46);
        const hGlow = (state.hammerTimer > 0 ? 1.0 : 0.78) + pulse * 0.18;
        // Heavy reinforced titanium-steel haft + pommel cap
        part(ham, prim.cyl, 0, 0.65, 0, 0, 0, 0, 0.22, 2.95, 0.22, [0.22, 0.25, 0.29, 1], 0.05, 0.75);
        part(ham, prim.cyl, 0, -0.82, 0, 0, 0, 0, 0.34, 0.26, 0.34, [0.85, 0.70, 0.20, 1], 0.15, 0.8);
        // Massive concrete-and-steel wrecking head + golden iron strapping bands
        part(ham, prim.box, 0, 2.15, 0, 0, 0, 0, 1.38, 1.08, 2.05, [0.30, 0.34, 0.36, 1], 0.08, 0.75);
        part(ham, prim.box, 0, 2.15, 0, 0, 0, 0, 1.44, 1.14, 0.32, [0.94, 0.76, 0.20, 1], 0.22, 0.85);
        part(ham, prim.box, 0, 2.15, -0.96, 0, 0, 0, 1.24, 0.94, 0.24, [0.58, 0.62, 0.66, 1], 0.15, 0.8);
        part(ham, prim.box, 0, 2.15,  0.96, 0, 0, 0, 1.24, 0.94, 0.24, [0.58, 0.62, 0.66, 1], 0.15, 0.8);
        // Blazing radioactive Gamma energy core veins running across both hammer faces!
        part(ham, prim.box, 0, 2.15, 0, 0, 0, 0, 1.48, 0.22, 1.78, sk.aura, hGlow, 0.95);
        part(ham, prim.sphere, 0, 2.15,  1.06, 0, 0, 0, 0.56, 0.56, 0.22, sk.aura, hGlow, 0.95);
        part(ham, prim.sphere, 0, 2.15, -1.06, 0, 0, 0, 0.56, 0.56, 0.22, sk.aura, hGlow, 0.95);
      }
    }

    // Critical Mass pulsing Gamma Energy Aura around Hulk!
    if (isCrit) {
      const aura = m4Create();
      m4Translate(aura, state.pos.x, state.pos.y + 1.55, state.pos.z);
      const sc = 2.6 + pulse * 0.35;
      m4Scale(aura, sc, sc * 1.12, sc);
      renderer.drawUnlit(prim.sphere, aura, [sk.aura[0], sk.aura[1], sk.aura[2], 0.22 + pulse * 0.1], { additive: true });
    }
  }
}
