// ALIEN INVADERS & WEB-SWINGABLE / RIDEABLE FLYING SAUCER UFOs for New Manila!
// - Free-roam Skyline UFOs patrol New Manila's towers so Toto can web-shoot onto moving UFOs
//   (mutual 2-web UFO-to-building or UFO-to-UFO swinging!) or Web-Zip straight onto a saucer deck to surf it!
// - Alien Invasion Mission [F8]: Low-flying invasion UFOs sweep tractor beams over Barangay Plaza,
//   deploying Alien Grey Plasma Troopers & a Hover-Jet Alien Commander while Toto swings onto the UFOs
//   to overload their cores and save New Manila!

import {
  clamp, m4Copy, m4Create, m4RotateX, m4RotateY, m4RotateZ, m4Scale, m4Translate, v3Dist,
} from './math.js';
import { TEX } from './textures.js';

export const ALIEN_CHATTER = {
  invasionStart: 'KALYE NEWS: "BREAKING!! FLYING SAUCERS OVER NEW MANILA!! Swing up onto the UFOs, Gagamba Kid!!"',
  ufoLatch: 'Toto: "WHOA!! I\'M WEB-SWINGING OFF A FLYING SAUCER!! ASTIG!!"',
  ufoRide: 'Toto: "SURFING ON TOP OF A UFO!! HI MOM!!"',
  ufoSabotage: 'Bystander: "BOOM!! GAGAMBA KID SMASHED A UFO RIGHT OUT OF THE SKY!!"',
  alienKo: 'Toto: "Take that, space invaders! Stay out of our barangay!"',
  victory: 'Barangay Captain: "THE UFO FLEET IS RETREATING!! MABUHAY SI GAGAMBA KID!!"',
};

// Create the living fleet of gliding New Manila Skyline UFOs (always swingable & zippable!)
export function createSkylineUfos() {
  // Positioned on scenic orbital loops clear of (29, 24, 0) looking -Z at t=0 so avenue corner swinging stays crisp,
  // while placing a friendly low-mid saucer right over the west/south Plaza skyline for instant UFO web-shooting!
  const defs = [
    { id: 5001, cx: -32, cz: -14, rx: 30, rz: 24, alt: 31, speed: 0.34, phase: 0.2, radius: 5.4, isBossSaucer: false },
    { id: 5002, cx: 48,  cz: 38,  rx: 38, rz: 30, alt: 38, speed: -0.28, phase: 1.4, radius: 5.6, isBossSaucer: false },
    { id: 5003, cx: -62, cz: 46,  rx: 42, rz: 34, alt: 44, speed: 0.26, phase: 2.7, radius: 5.8, isBossSaucer: false },
    { id: 5004, cx: 74,  cz: -68, rx: 46, rz: 36, alt: 48, speed: -0.24, phase: 4.0, radius: 6.2, isBossSaucer: false },
    { id: 5005, cx: 0,   cz: -82, rx: 52, rz: 28, alt: 54, speed: 0.22, phase: 5.1, radius: 7.0, isBossSaucer: true },
  ];
  return defs.map((d) => {
    const x = d.cx + Math.cos(d.phase) * d.rx;
    const z = d.cz + Math.sin(d.phase) * d.rz;
    return {
      ...d,
      x,
      y: d.alt,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      tiltX: 0,
      tiltZ: 0,
      beamActive: d.id === 5001 || d.id === 5005,
      // Invasion combat properties (activated during Alien Invasion mission!)
      invasionTarget: false,
      hp: d.isBossSaucer ? 100 : 60,
      maxHp: d.isBossSaucer ? 100 : 60,
      destroyed: false,
      respawnTimer: 0,
      hitFlash: 0,
      webbedCount: 0,
      // Override orbit params when in Alien Invasion mode
      baseCx: d.cx,
      baseCz: d.cz,
      baseRx: d.rx,
      baseRz: d.rz,
      baseAlt: d.alt,
    };
  });
}

// Configure 3 saucers into thrilling low-altitude Invasion orbits right around Barangay Plaza!
export function activateInvasionUfos(ufos) {
  const invasionOrbits = [
    { cx: -18, cz: -8,  rx: 26, rz: 22, alt: 23, hp: 60 },
    { cx: 24,  cz: -14, rx: 28, rz: 24, alt: 26, hp: 60 },
    { cx: 0,   cz: -28, rx: 32, rz: 26, alt: 31, hp: 90 },
  ];
  for (let i = 0; i < ufos.length; i++) {
    const u = ufos[i];
    u.destroyed = false;
    u.respawnTimer = 0;
    u.hitFlash = 0;
    u.webbedCount = 0;
    if (i < invasionOrbits.length) {
      const o = invasionOrbits[i];
      u.invasionTarget = true;
      u.cx = o.cx; u.cz = o.cz; u.rx = o.rx; u.rz = o.rz; u.alt = o.alt;
      u.hp = o.hp; u.maxHp = o.hp;
      u.beamActive = true;
      u.x = u.cx + Math.cos(u.phase) * u.rx;
      u.z = u.cz + Math.sin(u.phase) * u.rz;
      u.y = u.alt;
    } else {
      u.invasionTarget = false;
      u.cx = u.baseCx; u.cz = u.baseCz; u.rx = u.baseRx; u.rz = u.baseRz; u.alt = u.baseAlt;
    }
  }
}

export function resetUfosToFreeRoam(ufos) {
  for (const u of ufos) {
    u.invasionTarget = false;
    u.destroyed = false;
    u.respawnTimer = 0;
    u.hp = u.maxHp;
    u.cx = u.baseCx;
    u.cz = u.baseCz;
    u.rx = u.baseRx;
    u.rz = u.baseRz;
    u.alt = u.baseAlt;
    u.beamActive = u.id === 5001 || u.id === 5005;
  }
}

export function updateSkylineUfos(ufos, dt) {
  for (const u of ufos) {
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
    if (u.destroyed) {
      u.vx = 0; u.vy = 0; u.vz = 0;
      if (!u.invasionTarget && u.respawnTimer > 0) {
        u.respawnTimer -= dt;
        if (u.respawnTimer <= 0) {
          u.destroyed = false;
          u.hp = u.maxHp;
        }
      }
      continue;
    }

    const prevX = u.x, prevY = u.y, prevZ = u.z;
    u.phase += u.speed * dt;
    u.spin += dt * (u.invasionTarget ? 2.8 : 1.7);

    const nx = u.cx + Math.cos(u.phase) * u.rx;
    const nz = u.cz + Math.sin(u.phase) * u.rz;
    const ny = u.alt + Math.sin(u.phase * 2.1 + u.id) * 2.4;

    if (dt > 1e-5) {
      u.vx = (nx - prevX) / dt;
      u.vy = (ny - prevY) / dt;
      u.vz = (nz - prevZ) / dt;
    }
    u.x = nx;
    u.y = ny;
    u.z = nz;
    u.tiltX = clamp(u.vz * 0.012, -0.22, 0.22);
    u.tiltZ = clamp(-u.vx * 0.012, -0.22, 0.22);
  }
}

export function createAlienSquad(centerX = 0, centerZ = -14) {
  const spots = [
    [-11, 0, -4, 'alien_grey'],
    [11,  0, -5, 'alien_grey'],
    [-7,  0,  9, 'alien_grey'],
    [8,   0,  8, 'alien_grey'],
    [0,  3.2, -10, 'alien_commander'],
  ];
  return spots.map(([ox, oy, oz, kind], idx) => ({
    id: 3000 + idx,
    isBoss: false,
    isAlien: true,
    kind,
    pos: { x: centerX + ox, y: oy, z: centerZ + oz },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    hp: kind === 'alien_commander' ? 95 : 55,
    maxHp: kind === 'alien_commander' ? 95 : 55,
    webbed: 0,
    stunTimer: 0,
    windupTimer: 0,
    attackCooldown: 1.5 + idx * 0.45,
    defeated: false,
    hitFlash: 0,
    animPhase: idx * 1.1,
    color: kind === 'alien_commander' ? [0.68, 0.36, 0.96, 1] : [0.46, 0.88, 0.56, 1],
  }));
}

export function updateAlienInvasionCombat(enemies, plasmaBolts, player, dt, emitEvent) {
  // Update active flying plasma bolts
  for (let i = plasmaBolts.length - 1; i >= 0; i--) {
    const b = plasmaBolts[i];
    b.life -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    const dP = Math.hypot(player.pos.x - b.x, player.pos.y + 0.8 - b.y, player.pos.z - b.z);
    if (dP < 1.35) {
      if (player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
        player.hp = Math.max(10, player.hp - 10);
        player.hurtCooldown = 0.8;
        emitEvent('player_hurt');
      }
      plasmaBolts.splice(i, 1);
      continue;
    }
    if (b.life <= 0) plasmaBolts.splice(i, 1);
  }

  for (const e of enemies) {
    if (!e.isAlien || e.defeated) continue;
    e.animPhase += dt * 5.2;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
    } else {
      const dx = player.pos.x - e.pos.x;
      const dy = (player.pos.y + 0.9) - (e.pos.y + 1.1);
      const dz = player.pos.z - e.pos.z;
      const dist = Math.hypot(dx, dz) || 1;
      e.yaw = Math.atan2(dx, dz);

      if (e.windupTimer > 0) {
        e.windupTimer -= dt;
        player.tingleTimer = Math.max(player.tingleTimer, 0.25);
        if (e.windupTimer <= 0) {
          // Fire glowing dodgable plasma bolt toward Toto!
          const d3 = Math.hypot(dx, dy, dz) || 1;
          const spd = e.kind === 'alien_commander' ? 22 : 17;
          plasmaBolts.push({
            x: e.pos.x + (dx / dist) * 0.7,
            y: e.pos.y + 1.2,
            z: e.pos.z + (dz / dist) * 0.7,
            vx: (dx / d3) * spd,
            vy: (dy / d3) * spd,
            vz: (dz / d3) * spd,
            life: 2.6,
            color: e.kind === 'alien_commander' ? [0.85, 0.35, 1.0, 1] : [0.32, 1.0, 0.56, 1],
          });
          emitEvent('alien_laser', { x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z });
          e.attackCooldown = e.kind === 'alien_commander' ? 2.1 : 2.7;
        }
      } else {
        if (e.attackCooldown > 0) e.attackCooldown -= dt;
        const desiredDist = e.kind === 'alien_commander' ? 12 : 8.5;
        if (dist > desiredDist && dist < 65) {
          const sp = e.kind === 'alien_commander' ? 7.2 : 5.4;
          e.vel.x = (dx / dist) * sp;
          e.vel.z = (dz / dist) * sp;
        } else if (dist < 4.5) {
          e.vel.x = -(dx / dist) * 3.5;
          e.vel.z = -(dz / dist) * 3.5;
        } else {
          e.vel.x *= 0.85;
          e.vel.z *= 0.85;
        }

        if (dist < 34 && e.attackCooldown <= 0) {
          e.windupTimer = 0.55;
          player.tingleTimer = Math.max(player.tingleTimer, 0.55);
          emitEvent('tingle');
        }
      }
    }

    e.pos.x += e.vel.x * dt;
    e.pos.z += e.vel.z * dt;
    if (e.kind === 'alien_commander') {
      e.pos.y = 3.2 + Math.sin(e.animPhase * 0.8) * 0.65;
    } else {
      e.vel.y -= 24 * dt;
      e.pos.y += e.vel.y * dt;
      if (e.pos.y < 0) { e.pos.y = 0; e.vel.y = 0; }
    }
    e.vel.x *= Math.exp(-5 * dt);
    e.vel.z *= Math.exp(-5 * dt);
  }
}

export function damageUfo(ufo, dmg, fromWeb = false, emitEvent = () => {}) {
  if (ufo.destroyed) return false;
  ufo.hitFlash = 0.25;
  if (fromWeb) ufo.webbedCount += 1;
  ufo.hp = Math.max(0, ufo.hp - dmg);
  if (ufo.hp <= 0) {
    ufo.destroyed = true;
    ufo.beamActive = false;
    if (!ufo.invasionTarget) ufo.respawnTimer = 25.0;
    emitEvent('ufo_destroyed', {
      x: ufo.x, y: ufo.y, z: ufo.z,
      ufoId: ufo.id,
      invasionTarget: ufo.invasionTarget,
    });
    return true;
  }
  emitEvent('ufo_hit', { x: ufo.x, y: ufo.y, z: ufo.z, ufoId: ufo.id });
  return false;
}

// === 3D RENDERING: FLYING SAUCER UFOs ===
export function renderUfo(renderer, ufo, timeSec, isPlayerTethered = false) {
  if (ufo.destroyed) return;
  const prim = renderer.primitives;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8 + ufo.id);
  const r = ufo.radius;

  const root = m4Create();
  m4Translate(root, ufo.x, ufo.y, ufo.z);
  m4RotateX(root, ufo.tiltX);
  m4RotateZ(root, ufo.tiltZ);

  const hullCol = ufo.hitFlash > 0
    ? [1.0, 0.72, 0.45, 1]
    : (ufo.invasionTarget ? [0.64, 0.72, 0.80, 1] : [0.76, 0.82, 0.88, 1]);
  const rimCol = ufo.invasionTarget ? [0.24, 0.96, 0.58, 1] : [0.35, 0.92, 1.0, 1];
  const domeCol = ufo.invasionTarget ? [0.30, 0.95, 0.58, 1] : [0.38, 0.92, 0.98, 1];

  const drawPart = (parent, mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, color, emissive = 0, rim = 0.65) => {
    const m = m4Create();
    m4Copy(m, parent);
    if (tx || ty || tz) m4Translate(m, tx, ty, tz);
    if (ry) m4RotateY(m, ry);
    if (rx) m4RotateX(m, rx);
    if (rz) m4RotateZ(m, rz);
    m4Scale(m, sx, sy, sz);
    renderer.drawMesh(mesh, m, { texId: TEX.WHITE, tint: color, emissive, rim });
  };

  // Main beveled metallic saucer disc + lower hull belly + upper platform deck (Toto can stand/surf here!)
  drawPart(root, prim.cyl, 0, 0, 0, 0, ufo.spin, 0, r * 2.0, 0.75, r * 2.0, hullCol, 0, 0.72);
  drawPart(root, prim.cyl, 0, 0.52, 0, 0, ufo.spin, 0, r * 1.48, 0.42, r * 1.48, [0.46, 0.54, 0.64, 1], 0, 0.6);
  drawPart(root, prim.cyl, 0, -0.52, 0, 0, -ufo.spin, 0, r * 1.25, 0.45, r * 1.25, [0.28, 0.34, 0.44, 1], 0, 0.5);

  // Glowing top glass cockpit dome + little Alien Grey pilot silhouette inside!
  drawPart(root, prim.sphere, 0, 1.25, 0, 0, 0, 0, r * 0.74, 1.45, r * 0.74, domeCol, 0.42 + pulse * 0.16, 0.9);
  drawPart(root, prim.sphere, 0, 1.42, 0, 0, 0, 0, 0.72, 0.88, 0.72, [0.42, 0.88, 0.52, 1], 0.2);

  // Spinning outer saucer rim lights (8 bright neon plasma emitters!)
  for (let i = 0; i < 8; i++) {
    const ang = ufo.spin + (i / 8) * Math.PI * 2;
    const lx = Math.cos(ang) * (r * 0.94);
    const lz = Math.sin(ang) * (r * 0.94);
    const lightCol = i % 2 === 0 ? rimCol : [0.95, 0.32, 0.95, 1];
    drawPart(root, prim.sphere, lx, 0.05, lz, 0, 0, 0, 0.52, 0.34, 0.52, lightCol, 0.95, 0.2);
  }

  // Glowing underbelly reactor core (also marks where Toto's web attaches!)
  const coreM = m4Create();
  m4Copy(coreM, root);
  m4Translate(coreM, 0, -0.82, 0);
  m4RotateX(coreM, Math.PI * 0.5);
  const coreSc = (isPlayerTethered ? 1.55 : 1.2) + pulse * 0.2;
  m4Scale(coreM, coreSc, coreSc, 0.4);
  renderer.drawUnlit(prim.ring, coreM, isPlayerTethered ? [1.0, 0.95, 0.45, 0.95] : [0.35, 1.0, 0.65, 0.88], { additive: true, cull: false });

  // Shimmering Green Tractor Beam cone down toward the avenue!
  if (ufo.beamActive) {
    const beamH = clamp(ufo.y - 0.2, 6, 36);
    const bm = m4Create();
    m4Translate(bm, ufo.x, ufo.y - 0.8 - beamH * 0.5, ufo.z);
    m4Scale(bm, 3.2 + pulse * 0.4, beamH, 3.2 + pulse * 0.4);
    renderer.drawUnlit(prim.cone, bm, [0.28, 1.0, 0.58, 0.16 + pulse * 0.06], { additive: true, cull: false });

    const groundR = m4Create();
    m4Translate(groundR, ufo.x, 0.14, ufo.z);
    m4RotateX(groundR, Math.PI * 0.5);
    m4Scale(groundR, 2.4 + pulse * 0.5, 2.4 + pulse * 0.5, 0.3);
    renderer.drawUnlit(prim.ring, groundR, [0.34, 1.0, 0.62, 0.65], { additive: true, cull: false });
  }
}

// === 3D RENDERING: ALIEN GREY TROOPERS & HOVER-JET COMMANDER ===
export function renderAlienEnemy(renderer, e, timeSec) {
  const prim = renderer.primitives;
  const em = m4Create();
  m4Translate(em, e.pos.x, e.pos.y, e.pos.z);
  m4RotateY(em, e.yaw);

  if (e.defeated) {
    const coc = new Float32Array(em);
    m4Translate(coc, 0, 0.85, 0);
    m4Scale(coc, 0.78, 1.55, 0.78);
    renderer.drawMesh(prim.sphere, coc, { texId: TEX.WHITE, tint: [0.95, 0.99, 1.0, 1], rim: 0.55 });
    return;
  }

  const isCmd = e.kind === 'alien_commander';
  const sc = isCmd ? 1.18 : 0.96;
  m4Scale(em, sc, sc, sc);

  const skin = e.hitFlash > 0 ? [1.0, 0.95, 0.75, 1] : (isCmd ? [0.64, 0.78, 0.96, 1] : [0.54, 0.86, 0.56, 1]);
  const suit = e.windupTimer > 0 ? [1.0, 0.28, 0.65, 1] : (isCmd ? [0.32, 0.18, 0.56, 1] : [0.22, 0.28, 0.36, 1]);
  const glow = isCmd ? [0.88, 0.36, 1.0, 1] : [0.32, 1.0, 0.58, 1];
  const emiss = e.windupTimer > 0 ? 0.75 : 0.15;

  const part = (mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, color, emissive = 0) => {
    const m = new Float32Array(em);
    m4Translate(m, tx, ty, tz);
    if (ry) m4RotateY(m, ry);
    if (rx) m4RotateX(m, rx);
    if (rz) m4RotateZ(m, rz);
    m4Scale(m, sx, sy, sz);
    renderer.drawMesh(mesh, m, { texId: TEX.WHITE, tint: color, emissive, rim: 0.5 });
  };

  // Hover-Jet Anti-Gravity Disc under Alien Commander!
  if (isCmd) {
    part(prim.cyl, 0, -0.1, 0, 0, timeSec * 4, 0, 1.45, 0.18, 1.45, [0.42, 0.48, 0.62, 1], 0.2);
    const ring = m4Create();
    m4Translate(ring, e.pos.x, e.pos.y - 0.18, e.pos.z);
    m4RotateX(ring, Math.PI * 0.5);
    m4Scale(ring, 1.15, 1.15, 0.25);
    renderer.drawUnlit(prim.ring, ring, glow, { additive: true, cull: false });
  }

  // Slender alien legs & metallic space-suit torso
  const stride = Math.sin(e.animPhase) * 0.35;
  part(prim.cyl, -0.14, 0.44, 0, stride, 0, 0, 0.13, 0.86, 0.13, suit);
  part(prim.cyl,  0.14, 0.44, 0, -stride, 0, 0, 0.13, 0.86, 0.13, suit);
  part(prim.box, 0, 1.12, 0, 0, 0, 0, 0.40, 0.64, 0.24, suit, emiss);
  part(prim.sphere, 0, 1.14, 0.13, 0, 0, 0, 0.16, 0.16, 0.08, glow, 0.95);

  // Iconic bulbous Alien Grey head + huge glossy obsidian almond eyes + glowing antennae on commander!
  part(prim.sphere, 0, 1.72, 0.02, 0.12, 0, 0, 0.44, 0.52, 0.48, skin, 0.1);
  part(prim.sphere, -0.11, 1.70, 0.21, 0, -0.25, -0.28, 0.15, 0.19, 0.08, [0.03, 0.04, 0.06, 1], 0);
  part(prim.sphere,  0.11, 1.70, 0.21, 0,  0.25,  0.28, 0.15, 0.19, 0.08, [0.03, 0.04, 0.06, 1], 0);
  if (isCmd) {
    part(prim.cyl, -0.12, 2.08, 0, 0, 0, 0.35, 0.04, 0.32, 0.04, glow, 0.85);
    part(prim.cyl,  0.12, 2.08, 0, 0, 0, -0.35, 0.04, 0.32, 0.04, glow, 0.85);
  }

  // Slender arms + glowing Plasma Raygun!
  part(prim.cyl, -0.28, 1.06, 0.05, -0.4, 0, 0.2, 0.10, 0.62, 0.10, skin);
  part(prim.cyl,  0.28, 1.14, 0.22, -1.25, 0, -0.15, 0.10, 0.62, 0.10, skin);
  part(prim.box,  0.28, 1.16, 0.58, 0, 0, 0, 0.12, 0.14, 0.46, [0.78, 0.84, 0.90, 1], 0.2);
  part(prim.sphere, 0.28, 1.16, 0.84, 0, 0, 0, 0.14, 0.14, 0.14, glow, 1.0);

  if (e.webbed > 0) {
    const wm = new Float32Array(em);
    m4Translate(wm, 0, 1.15, 0);
    m4Scale(wm, 0.72, 0.52, 0.72);
    renderer.drawUnlit(prim.sphere, wm, [1, 1, 1, 0.55]);
  }
}

export function renderPlasmaBolts(renderer, plasmaBolts) {
  const prim = renderer.primitives;
  for (const b of plasmaBolts) {
    const bm = m4Create();
    m4Translate(bm, b.x, b.y, b.z);
    m4Scale(bm, 0.42, 0.42, 0.42);
    renderer.drawUnlit(prim.sphere, bm, b.color, { additive: true });
  }
}
