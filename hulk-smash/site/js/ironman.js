// IRON MAN MK-85 — Playable 3D Articulated Armor, Supersonic Flight Thrusters,
// Palm Repulsor Bolts, 6x Homing Micro-Missiles, and Piercing Chest Unibeam Laser!

import {
  clamp, m4Copy, m4Create, m4FromSegment, m4RotateX, m4RotateY, m4RotateZ, m4Scale, m4Translate,
} from './math.js';
import { TEX } from './textures.js';

export const IRON_MAN_SKINS = [
  {
    name: 'MK-85 Crimson & Gold',
    primary: [0.80, 0.12, 0.14, 1],
    secondary: [0.96, 0.78, 0.20, 1],
    joint: [0.24, 0.26, 0.30, 1],
    arc: [0.42, 0.96, 1.0, 1],
  },
  {
    name: 'War Machine Gunmetal',
    primary: [0.26, 0.28, 0.32, 1],
    secondary: [0.58, 0.62, 0.68, 1],
    joint: [0.14, 0.15, 0.18, 1],
    arc: [1.0, 0.36, 0.24, 1],
  },
  {
    name: 'Stealth Midnight Cobalt',
    primary: [0.10, 0.18, 0.36, 1],
    secondary: [0.24, 0.56, 0.88, 1],
    joint: [0.08, 0.10, 0.16, 1],
    arc: [0.52, 1.0, 0.88, 1],
  },
];

export class IronManCharacter {
  constructor() {
    this.skinIndex = 0;
    this.animTime = 0;
    this.runCycle = 0;
    this.leftPalmWorld = { x: 0, y: 1.4, z: 0 };
    this.rightPalmWorld = { x: 0, y: 1.4, z: 0 };
    this.chestWorld = { x: 0, y: 1.4, z: 0 };
  }

  cycleSkin() {
    this.skinIndex = (this.skinIndex + 1) % IRON_MAN_SKINS.length;
    return IRON_MAN_SKINS[this.skinIndex];
  }

  getSkin() {
    return IRON_MAN_SKINS[this.skinIndex];
  }

  render(renderer, state, dt) {
    this.animTime += dt;
    const prim = renderer.primitives;
    const sk = this.getSkin();
    const speedH = Math.hypot(state.vel.x, state.vel.z);
    if (state.mode === 'ground' && speedH > 0.5) {
      this.runCycle += dt * clamp(speedH * 0.8, 5, 16);
    }

    const isFlying = state.mode === 'fly' || state.mode === 'air';
    const isSupersonic = state.mode === 'fly' && state.afterburner;
    const isHoverAim = isFlying && speedH < 10 && !state.airDropActive;
    const isUnibeam = (state.unibeamTimer || 0) > 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 16);

    const root = m4Create();
    m4Translate(root, state.pos.x, state.pos.y, state.pos.z);
    m4RotateY(root, state.yaw);

    // Smooth banking flight pose: horizontal rocket body when cruising/boosting, upright hover when aiming!
    let bodyPitch = 0;
    let bodyRoll = 0;
    let yOff = 0.96;

    if (state.airDropActive) {
      bodyPitch = 1.42; // Head-first 3-Point Superhero Landing dive!
    } else if (state.mode === 'fly') {
      if (isHoverAim || isUnibeam) {
        bodyPitch = 0.12 + Math.sin(this.animTime * 3.5) * 0.04;
        yOff = 1.02 + Math.sin(this.animTime * 4.2) * 0.08;
      } else {
        const pitchRatio = clamp(speedH / 38, 0.25, 1.0);
        const climbTilt = clamp(-state.vel.y * 0.018, -0.45, 0.45);
        bodyPitch = pitchRatio * 1.28 + climbTilt;
        bodyRoll = clamp(-(state.turnRate || 0) * 0.26, -0.65, 0.65);
      }
    } else if (state.mode === 'ground') {
      if (state.landingSlamTimer > 0) {
        // Iconic 3-Point Iron Man Superhero Landing crouch!
        yOff = 0.58;
        bodyPitch = 0.62;
      } else if (speedH > 0.8) {
        bodyPitch = clamp(speedH * 0.02, 0.06, 0.28);
        yOff = 0.96 + Math.abs(Math.sin(this.runCycle)) * 0.06;
      }
    }

    m4Translate(root, 0, yOff, 0);
    if (bodyPitch) m4RotateX(root, bodyPitch);
    if (bodyRoll) m4RotateZ(root, bodyRoll);

    const part = (parent, mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, col, emissive = 0, rim = 0.68) => {
      const m = m4Create();
      m4Copy(m, parent);
      if (tx || ty || tz) m4Translate(m, tx, ty, tz);
      if (ry) m4RotateY(m, ry);
      if (rx) m4RotateX(m, rx);
      if (rz) m4RotateZ(m, rz);
      if (sx !== 1 || sy !== 1 || sz !== 1) m4Scale(m, sx, sy, sz);
      renderer.drawMesh(mesh, m, { texId: TEX.WHITE, tint: col, emissive, rim });
      return m;
    };

    // Pelvis & Articulated Metallic Armor Legs + Boot Repulsor Thrusters!
    part(root, prim.box, 0, -0.05, 0, 0, 0, 0, 0.42, 0.24, 0.28, sk.primary);
    for (const s of [-1, 1]) {
      const hip = m4Create();
      m4Copy(hip, root);
      m4Translate(hip, s * 0.14, -0.14, 0);

      let hx = 0, kx = 0.08;
      if (state.mode === 'ground' && state.landingSlamTimer > 0) {
        hx = s < 0 ? -1.15 : 0.35;
        kx = s < 0 ? 1.45 : 1.1;
      } else if (state.mode === 'ground' && speedH > 0.8) {
        const st = Math.sin(this.runCycle + (s > 0 ? Math.PI : 0));
        hx = st * 0.72;
        kx = st < 0 ? -st * 0.9 : 0.12;
      } else if (isHoverAim) {
        hx = s < 0 ? -0.22 : 0.08;
        kx = s < 0 ? 0.36 : 0.12;
      }
      m4RotateX(hip, hx);
      part(hip, prim.cyl, 0, -0.20, 0, 0, 0, 0, 0.18, 0.40, 0.19, sk.secondary);
      const knee = m4Create();
      m4Copy(knee, hip);
      m4Translate(knee, 0, -0.40, 0);
      m4RotateX(knee, kx);
      part(knee, prim.sphere, 0, 0, 0, 0, 0, 0, 0.17, 0.17, 0.17, sk.joint);
      part(knee, prim.cyl, 0, -0.21, 0, 0, 0, 0, 0.16, 0.42, 0.18, sk.primary);
      part(knee, prim.box, 0, -0.44, 0.06, 0, 0, 0, 0.18, 0.12, 0.30, sk.primary);

      // Blazing Boot Repulsor Jet Cones when flying or hovering!
      if (isFlying) {
        const jetLen = (isSupersonic ? 2.4 : (isHoverAim ? 0.85 : 1.45)) + pulse * 0.35;
        const jm = m4Create();
        m4Copy(jm, knee);
        m4Translate(jm, 0, -0.50 - jetLen * 0.5, 0);
        m4RotateX(jm, Math.PI);
        m4Scale(jm, isSupersonic ? 0.32 : 0.20, jetLen, isSupersonic ? 0.32 : 0.20);
        renderer.drawUnlit(prim.cone, jm, [sk.arc[0], sk.arc[1], sk.arc[2], 0.85], { additive: true, cull: false });
      }
    }

    // Armored Sleek Chest + Glowing Arc Reactor + Flight Back Flaps!
    const chest = m4Create();
    m4Copy(chest, root);
    m4Translate(chest, 0, 0.38, 0);
    part(chest, prim.box, 0, 0.04, 0, 0, 0, 0, 0.58, 0.56, 0.34, sk.primary);
    part(chest, prim.box, 0, -0.16, 0.03, 0, 0, 0, 0.42, 0.22, 0.32, sk.secondary);
    // Glowing Arc Reactor core!
    const arcM = part(chest, prim.sphere, 0, 0.10, 0.18, 0, 0, 0, 0.19, 0.19, 0.08, sk.arc, isUnibeam ? 1.5 : 1.0);
    this.chestWorld.x = arcM[12]; this.chestWorld.y = arcM[13]; this.chestWorld.z = arcM[14];

    // Dorsal Air-Brake Flight Flaps (flare out during boost!)
    for (const s of [-1, 1]) {
      part(chest, prim.box, s * 0.18, 0.14, -0.22, isSupersonic ? -0.55 : -0.2, s * 0.22, 0, 0.18, 0.34, 0.06, sk.secondary);
      part(chest, prim.sphere, s * 0.36, 0.24, 0, 0, 0, 0, 0.26, 0.24, 0.26, sk.primary);
    }

    // Iconic Crimson-and-Gold Iron Man Helmet + Glowing Eye Slits!
    const head = m4Create();
    m4Copy(head, chest);
    m4Translate(head, 0, 0.48, 0.02);
    if (bodyPitch > 0.7) m4RotateX(head, -0.82); // Look straight forward during horizontal rocket flight!
    part(head, prim.sphere, 0, 0.08, 0, 0, 0, 0, 0.34, 0.38, 0.36, sk.primary);
    part(head, prim.box, 0, 0.06, 0.15, 0, 0, 0, 0.24, 0.28, 0.08, sk.secondary);
    part(head, prim.box, -0.065, 0.10, 0.195, 0, 0, -0.1, 0.085, 0.032, 0.03, sk.arc, 1.0);
    part(head, prim.box,  0.065, 0.10, 0.195, 0, 0,  0.1, 0.085, 0.032, 0.03, sk.arc, 1.0);

    // Armored Arms + Palm Repulsor Emitters!
    for (const s of [-1, 1]) {
      const sh = m4Create();
      m4Copy(sh, chest);
      m4Translate(sh, s * 0.38, 0.18, 0);

      let rx = -0.15, rz = s * 0.16, ex = -0.25;
      if (isUnibeam) {
        rx = -0.35; rz = s * 0.85; ex = -0.3; // Arms thrown back as Chest Unibeam fires!
      } else if (state.repulsorTimer > 0 && ((state.repulsorHand || 1) === s)) {
        rx = -1.55; rz = s * 0.08; ex = -0.05; // Arm thrust straight forward firing palm repulsor!
      } else if (state.mode === 'ground' && state.landingSlamTimer > 0) {
        rx = s === 1 ? -1.3 : 0.45; rz = s * 0.25; ex = -0.15;
      } else if (state.mode === 'fly' && !isHoverAim) {
        rx = 0.18; rz = s * 0.22; ex = -0.08; // Classic Iron Man swept-back jet stabilizers!
      } else if (isHoverAim) {
        rx = -0.35; rz = s * 0.32; ex = -0.22;
      } else if (speedH > 0.8) {
        rx = Math.sin(this.runCycle + (s < 0 ? Math.PI : 0)) * 0.65;
      }

      m4RotateX(sh, rx);
      m4RotateZ(sh, rz);
      part(sh, prim.cyl, 0, -0.16, 0, 0, 0, 0, 0.14, 0.32, 0.14, sk.secondary);
      const elb = m4Create();
      m4Copy(elb, sh);
      m4Translate(elb, 0, -0.32, 0);
      m4RotateX(elb, ex);
      part(elb, prim.cyl, 0, -0.16, 0, 0, 0, 0, 0.15, 0.34, 0.15, sk.primary);
      const palm = part(elb, prim.sphere, 0, -0.35, 0.02, 0, 0, 0, 0.12, 0.12, 0.12, sk.arc, 0.9);
      const outPalm = s < 0 ? this.leftPalmWorld : this.rightPalmWorld;
      outPalm.x = palm[12]; outPalm.y = palm[13]; outPalm.z = palm[14];

      // Stabilizer palm flames during flight/hover!
      if (isFlying && !isUnibeam && !(state.repulsorTimer > 0 && state.repulsorHand === s)) {
        const pLen = (isSupersonic ? 1.15 : 0.48) + pulse * 0.16;
        const pm = m4Create();
        m4Copy(pm, elb);
        m4Translate(pm, 0, -0.38 - pLen * 0.5, 0);
        m4RotateX(pm, Math.PI);
        m4Scale(pm, 0.15, pLen, 0.15);
        renderer.drawUnlit(prim.cone, pm, [sk.arc[0], sk.arc[1], sk.arc[2], 0.72], { additive: true, cull: false });
      }
    }

    // Supersonic Mach Vapor Cone around Iron Man during Afterburner Boost!
    if (isSupersonic) {
      const mc = m4Create();
      m4Translate(mc, state.pos.x, state.pos.y + 1.0, state.pos.z);
      m4RotateY(mc, state.yaw);
      m4Scale(mc, 1.85 + pulse * 0.25, 1.85 + pulse * 0.25, 0.35);
      renderer.drawUnlit(prim.ring, mc, [0.75, 0.96, 1.0, 0.42], { additive: true, cull: false });
    }

    // BLINDING PIERCING CHEST UNIBEAM MEGA-LASER!
    if (isUnibeam && state.unibeamEnd) {
      const from = { x: this.chestWorld.x, y: this.chestWorld.y, z: this.chestWorld.z };
      const to = state.unibeamEnd;
      renderer.drawUnlit(prim.cyl, m4FromSegment(from, to, 0.42 + pulse * 0.12), [1.0, 1.0, 1.0, 0.98], { additive: true });
      renderer.drawUnlit(prim.cyl, m4FromSegment(from, to, 1.05 + pulse * 0.25), [sk.arc[0], sk.arc[1], sk.arc[2], 0.55], { additive: true });
    }
  }
}

export function renderIronManProjectiles(renderer, bolts, missiles) {
  const prim = renderer.primitives;
  for (const b of bolts) {
    const m = m4Create();
    m4Translate(m, b.x, b.y, b.z);
    m4Scale(m, 0.48, 0.48, 0.48);
    renderer.drawUnlit(prim.sphere, m, [0.52, 0.96, 1.0, 0.98], { additive: true });
    const tail = { x: b.x - b.vx * 0.045, y: b.y - b.vy * 0.045, z: b.z - b.vz * 0.045 };
    renderer.drawUnlit(prim.cyl, m4FromSegment(tail, b, 0.16), [0.35, 0.92, 1.0, 0.72], { additive: true });
  }
  for (const ms of missiles) {
    const tail = { x: ms.x - ms.vx * 0.06, y: ms.y - ms.vy * 0.06, z: ms.z - ms.vz * 0.06 };
    renderer.drawUnlit(prim.cyl, m4FromSegment(tail, ms, 0.15), [1.0, 0.65, 0.16, 0.92], { additive: true });
    const tip = m4Create();
    m4Translate(tip, ms.x, ms.y, ms.z);
    m4Scale(tip, 0.34, 0.34, 0.34);
    renderer.drawMesh(prim.sphere, tip, { texId: TEX.WHITE, tint: [0.95, 0.95, 0.98, 1], emissive: 0.7 });
  }
}
