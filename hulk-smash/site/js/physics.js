// Authentic 2005 PS2 HULK: ULTIMATE DESTRUCTION Locomotion, Super-Leaping,
// Skyscraper Wall-Running, Car Grab/Throw/Boxing-Gloves Weaponization, Gamma Thunderclap,
// Atomic Air Drop, and Critical Mass Devastator Physics (pure JS, Node-testable!).

import {
  clamp, dampAngle, lerp, v3Dist, v3Len,
} from './math.js';
import {
  CITY_HALF, damageDestructible, getAllSolidBoxes, getSurfaceBelow,
} from './city.js';

export const HULK_RADIUS = 0.88;
const GRAVITY = -34.0;

export function createHulkState() {
  return {
    heroMode: 'hulk', // 'hulk' | 'ironman'
    pos: { x: 0, y: 0, z: 8 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: Math.PI,
    turnRate: 0,
    mode: 'ground', // 'ground' | 'air' | 'wall' | 'fly'
    groundY: 0,

    // Iron Man MK-85 Flight & Arsenal State
    afterburner: false,
    repulsorTimer: 0,
    repulsorHand: 1,
    missileCooldown: 0,
    unibeamTimer: 0,
    unibeamTick: 0,
    unibeamEnd: null,
    landingSlamTimer: 0,
    ironBolts: [],
    ironMissiles: [],

    // Super-Charged Hulk Leap
    chargeLeap: 0,
    chargeHolding: false,
    peakAirY: 0,
    airDropActive: false,

    // Skyscraper Wall-Climb / Wall-Run
    wallNormal: { x: 0, y: 0, z: 1 },
    wallBox: null,
    wallCooldown: 0,

    // Grabbed Vehicle, Steel Boxing Gloves & Giant Gamma Hulk Hammer!
    heldVehicle: null,
    steelFistsHits: 0,
    steelFistsColor: [0.96, 0.78, 0.14, 1],
    hammerHits: 0,
    hammerTimer: 0,
    hammerCooldown: 0,

    // Combat, Thunderclap & Critical Mass Gamma Rage!
    hp: 200,
    maxHp: 200,
    rage: 35,
    maxRage: 100,
    smashPoints: 0,
    carsSmashed: 0,
    buildingsDemolished: 0,
    comboStep: 0,
    comboResetTimer: 0,
    attackTimer: 0,
    attackCooldown: 0,
    clapTimer: 0,
    clapCooldown: 0,
    devastatorTimer: 0,
    hitstopTimer: 0,
    hurtCooldown: 0,

    // Telemetry & per-frame events
    speedKph: 0,
    altitude: 0,
    events: [],
  };
}

function pushEvent(p, type, data = {}) {
  p.events.push({ type, ...data });
}

export function setHeroMode(p, mode) {
  const next = mode === 'ironman' ? 'ironman' : 'hulk';
  if (p.heroMode === next) return next;
  if (p.heldVehicle) {
    p.heldVehicle.state = 'wrecked';
    p.heldVehicle.wreckTimer = 8;
    p.heldVehicle = null;
  }
  p.heroMode = next;
  p.wallBox = null;
  p.airDropActive = false;
  p.chargeLeap = 0;
  p.chargeHolding = false;
  p.afterburner = false;
  p.unibeamTimer = 0;
  p.unibeamEnd = null;
  p.landingSlamTimer = 0;
  p.hammerTimer = 0;
  if (next === 'ironman' && p.pos.y > 0.5) p.mode = 'fly';
  else if (next === 'hulk' && p.mode === 'fly') p.mode = 'air';
  else if (p.mode === 'wall') p.mode = 'air';
  return next;
}

export function equipSteelBoxingGloves(p, color = [0.96, 0.78, 0.14, 1]) {
  p.steelFistsHits = 6;
  p.hammerHits = 0;
  p.steelFistsColor = [...color];
  p.rage = Math.min(p.maxRage, p.rage + 18);
  p.smashPoints += 200;
  pushEvent(p, 'weaponize_gloves', { x: p.pos.x, y: p.pos.y + 1.8, z: p.pos.z, color: p.steelFistsColor });
}

export function triggerHulkHammer(p, city, enemies = []) {
  if (p.heroMode !== 'hulk' || p.mode === 'wall' || p.hammerCooldown > 0) return false;
  if (p.heldVehicle) {
    p.heldVehicle.state = 'wrecked';
    p.heldVehicle.wreckTimer = 8.0;
    p.heldVehicle.vy = 12;
    p.heldVehicle = null;
  }
  p.steelFistsHits = 0;
  p.hammerHits = Math.max(p.hammerHits, 5);
  p.hammerTimer = 0.62;
  p.hammerCooldown = 1.65;
  p.hitstopTimer = 0.055;
  p.vel.y = Math.max(p.vel.y, 6.2);
  p.rage = Math.min(p.maxRage, p.rage + 22);
  p.smashPoints += 180;

  const fx = Math.sin(p.yaw);
  const fz = Math.cos(p.yaw);
  const cx = p.pos.x + fx * 3.0;
  const cz = p.pos.z + fz * 3.0;
  const impactY = Math.max(0.25, p.pos.y + 0.35);
  pushEvent(p, 'hulk_hammer', { x: cx, y: impactY, z: cz, radius: 26, hits: p.hammerHits });

  // 360° whirlwind shockwave sends street vehicles spinning sky-high!
  for (const v of city.vehicles) {
    if (v.state === 'held') continue;
    const dx = v.x - cx;
    const dz = v.z - cz;
    const d = Math.hypot(dx, dz) || 1;
    if (d < 24) {
      const f = 1 - d / 24;
      v.state = 'wrecked';
      v.wreckTimer = 10.0;
      v.vx = (dx / d) * (20 + f * 24);
      v.vz = (dz / d) * (20 + f * 24);
      v.vy = 14 + f * 16;
      v.spinX = (v.id % 2 ? 1 : -1) * 8.5;
      v.spinZ = 6.2;
      p.carsSmashed += 1;
      p.smashPoints += 140;
      if (p.devastatorTimer <= 0) p.rage = Math.min(p.maxRage, p.rage + 10);
      pushEvent(p, 'vehicle_smash', { x: v.x, y: v.y + 1.0, z: v.z, vehicleId: v.id });
    }
  }

  // Shatter nearby destructible towers!
  for (const b of city.destructibles) {
    if (b.destroyed) continue;
    const nx = clamp(cx, b.minX, b.maxX);
    const nz = clamp(cz, b.minZ, b.maxZ);
    if (Math.hypot(cx - nx, cz - nz) < 22) {
      const killed = damageDestructible(b, 155, (t, data) => pushEvent(p, t, data));
      if (killed) {
        p.buildingsDemolished += 1;
        p.smashPoints += 450;
        p.rage = Math.min(p.maxRage, p.rage + 24);
      }
    }
  }

  // Crush tanks, Humvees, choppers, and bosses in a massive 26m Gamma Hammer blast!
  for (const e of enemies) {
    if (e.defeated) continue;
    const d = Math.hypot(e.pos.x - cx, e.pos.y - p.pos.y, e.pos.z - cz);
    if (d < 26) {
      pushEvent(p, 'melee_hit', {
        enemyId: e.id, dmg: 135, heavy: true, hammer: true,
        x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z,
      });
    }
  }
  return true;
}

function triggerSeismicImpact(p, city, enemies, power, radius, emitHit) {
  // Knock nearby street vehicles sky-high!
  for (const v of city.vehicles) {
    if (v.state === 'held') continue;
    const dx = v.x - p.pos.x;
    const dz = v.z - p.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d < radius) {
      const f = (1 - d / radius) * power;
      v.state = 'wrecked';
      v.wreckTimer = 10.0;
      v.vx = (dx / d) * (14 + f * 14);
      v.vz = (dz / d) * (14 + f * 14);
      v.vy = 10 + f * 12;
      v.spinX = (v.id % 2 ? 1 : -1) * 6;
      v.spinZ = 4.5;
      p.carsSmashed += 1;
      p.smashPoints += 125;
      if (p.devastatorTimer <= 0) p.rage = Math.min(p.maxRage, p.rage + 10);
      pushEvent(p, 'vehicle_smash', { x: v.x, y: v.y + 1.0, z: v.z, vehicleId: v.id });
    }
  }
  // Damage nearby destructible towers!
  for (const b of city.destructibles) {
    if (b.destroyed) continue;
    const nearX = clamp(p.pos.x, b.minX, b.maxX);
    const nearZ = clamp(p.pos.z, b.minZ, b.maxZ);
    const d = Math.hypot(p.pos.x - nearX, p.pos.z - nearZ);
    if (d < radius * 0.85) {
      const killed = damageDestructible(b, Math.round(45 + power * 65), (t, data) => pushEvent(p, t, data));
      if (killed) {
        p.buildingsDemolished += 1;
        p.smashPoints += 450;
        p.rage = Math.min(p.maxRage, p.rage + 24);
      }
    }
  }
  // Damage all nearby military units & boss!
  for (const e of enemies) {
    if (e.defeated) continue;
    const d = Math.hypot(e.pos.x - p.pos.x, e.pos.y - p.pos.y, e.pos.z - p.pos.z);
    if (d < radius) {
      emitHit(e.id, Math.round(32 + power * 55), d, radius);
    }
  }
}

function stepIronManPhysics(p, input, city, camYaw, camPitch, dt, enemies) {
  // Armor auto-repair & passive Arc Reactor recharge
  if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + dt * 4.0);
  if (p.unibeamTimer <= 0 && p.rage < p.maxRage) p.rage = Math.min(p.maxRage, p.rage + dt * 3.0);

  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.repulsorTimer > 0) p.repulsorTimer = Math.max(0, p.repulsorTimer - dt);
  if (p.missileCooldown > 0) p.missileCooldown = Math.max(0, p.missileCooldown - dt);
  if (p.landingSlamTimer > 0) p.landingSlamTimer = Math.max(0, p.landingSlamTimer - dt);
  if (p.hurtCooldown > 0) p.hurtCooldown = Math.max(0, p.hurtCooldown - dt);

  const camFwd = { x: Math.sin(camYaw), y: 0, z: Math.cos(camYaw) };
  const camRight = { x: -Math.cos(camYaw), y: 0, z: Math.sin(camYaw) };
  const look3D = {
    x: Math.sin(camYaw) * Math.cos(camPitch),
    y: Math.sin(camPitch),
    z: Math.cos(camYaw) * Math.cos(camPitch),
  };
  let moveX = camFwd.x * input.moveZ + camRight.x * input.moveX;
  let moveZ = camFwd.z * input.moveZ + camRight.z * input.moveX;
  const moveMag = Math.hypot(moveX, moveZ);
  if (moveMag > 1e-4) { moveX /= moveMag; moveZ /= moveMag; }
  const hasMove = moveMag > 0.08;

  // === CHEST UNIBEAM MEGA-LASER ([V] / [R] at 100% Arc Reactor!) ===
  if (input.devastatorPressed && p.rage >= p.maxRage && p.unibeamTimer <= 0) {
    p.rage = 0;
    p.unibeamTimer = 2.6;
    p.unibeamTick = 0;
    p.yaw = camYaw;
    pushEvent(p, 'iron_unibeam_start', { x: p.pos.x, y: p.pos.y + 1.4, z: p.pos.z });
  }

  if (p.unibeamTimer > 0) {
    p.unibeamTimer = Math.max(0, p.unibeamTimer - dt);
    p.yaw = dampAngle(p.yaw, camYaw, 10, dt);
    const origin = { x: p.pos.x, y: p.pos.y + 1.35, z: p.pos.z };
    // Auto-nudge Unibeam aim gently toward nearest boss/enemy in front cone!
    let bx = look3D.x, by = look3D.y, bz = look3D.z;
    let bestD = 72, aimTgt = null;
    for (const e of enemies) {
      if (e.defeated) continue;
      const dx = e.pos.x - origin.x, dy = (e.pos.y + 1.5) - origin.y, dz = e.pos.z - origin.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const dot = (dx * look3D.x + dy * look3D.y + dz * look3D.z) / d;
      if (d < bestD && dot > 0.65) { bestD = d; aimTgt = { dx: dx / d, dy: dy / d, dz: dz / d }; }
    }
    if (aimTgt) { bx = aimTgt.dx; by = aimTgt.dy; bz = aimTgt.dz; }
    const beamLen = 68;
    p.unibeamEnd = { x: origin.x + bx * beamLen, y: Math.max(0.2, origin.y + by * beamLen), z: origin.z + bz * beamLen };

    p.unibeamTick += dt;
    if (p.unibeamTick >= 0.14) {
      p.unibeamTick -= 0.14;
      for (const e of enemies) {
        if (e.defeated) continue;
        const ex = e.pos.x - origin.x, ey = (e.pos.y + 1.5) - origin.y, ez = e.pos.z - origin.z;
        const proj = ex * bx + ey * by + ez * bz;
        if (proj < 0 || proj > beamLen) continue;
        const perp = Math.hypot(ex - bx * proj, ey - by * proj, ez - bz * proj);
        if (perp < (e.isBoss ? 5.2 : 4.2)) {
          pushEvent(p, 'melee_hit', { enemyId: e.id, dmg: 38, heavy: true, unibeam: true, x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z });
        }
      }
      for (const b of city.destructibles) {
        if (b.destroyed) continue;
        const ex = b.cx - origin.x, ey = (b.sy * 0.5) - origin.y, ez = b.cz - origin.z;
        const proj = ex * bx + ey * by + ez * bz;
        if (proj < 0 || proj > beamLen) continue;
        const perp = Math.hypot(ex - bx * proj, ez - bz * proj);
        if (perp < Math.max(b.sx, b.sz) * 0.65 + 2.5) {
          const killed = damageDestructible(b, 42, (t, data) => pushEvent(p, t, data));
          if (killed) { p.buildingsDemolished += 1; p.smashPoints += 450; }
        }
      }
    }
    if (p.unibeamTimer <= 0) p.unibeamEnd = null;
  }

  // === DUAL PALM REPULSOR BLASTS ([J] / LMB) ===
  if (input.attackPressed && p.attackCooldown <= 0 && p.unibeamTimer <= 0) {
    p.attackCooldown = 0.22;
    p.repulsorTimer = 0.24;
    p.repulsorHand *= -1;
    const origin = { x: p.pos.x, y: p.pos.y + 1.45, z: p.pos.z };
    let dx = look3D.x, dy = look3D.y, dz = look3D.z;
    let bestScore = -1e9, lockPt = null;
    for (const e of enemies) {
      if (e.defeated) continue;
      const vx = e.pos.x - origin.x, vy = (e.pos.y + 1.4) - origin.y, vz = e.pos.z - origin.z;
      const d = Math.hypot(vx, vy, vz);
      if (d < 2 || d > 95) continue;
      const align = (vx * camFwd.x + vz * camFwd.z) / (Math.hypot(vx, vz) || 1);
      if (align < 0.35) continue;
      const sc = align * 60 - d * 0.35 + (e.isBoss ? 24 : (e.kind === 'chopper' ? 20 : 10));
      if (sc > bestScore) { bestScore = sc; lockPt = { x: e.pos.x, y: e.pos.y + 1.4, z: e.pos.z }; }
    }
    if (!lockPt) {
      for (const b of city.destructibles) {
        if (b.destroyed) continue;
        const vx = b.cx - origin.x, vz = b.cz - origin.z;
        const d = Math.hypot(vx, vz);
        const align = (vx * camFwd.x + vz * camFwd.z) / (d || 1);
        if (d < 85 && align > 0.55) { lockPt = { x: b.cx, y: Math.min(b.sy * 0.65, 14), z: b.cz }; break; }
      }
    }
    if (lockPt) {
      const vx = lockPt.x - origin.x, vy = lockPt.y - origin.y, vz = lockPt.z - origin.z;
      const d = Math.hypot(vx, vy, vz) || 1;
      dx = vx / d; dy = vy / d; dz = vz / d;
      p.yaw = Math.atan2(dx, dz);
    } else {
      p.yaw = camYaw;
    }
    const spd = 92;
    p.ironBolts.push({
      x: origin.x + dx * 1.1, y: origin.y + dy * 1.1, z: origin.z + dz * 1.1,
      vx: dx * spd, vy: dy * spd, vz: dz * spd, life: 1.5, dmg: 34,
    });
    pushEvent(p, 'iron_repulsor', { x: origin.x, y: origin.y, z: origin.z });
  }

  // === 6x HOMING SHOULDER MICRO-MISSILE SALVO ([K] / RMB) ===
  if (input.clapPressed && p.missileCooldown <= 0 && p.unibeamTimer <= 0) {
    p.missileCooldown = 2.0;
    const targets = [];
    for (const e of enemies) if (!e.defeated) targets.push({ id: e.id, kind: 'enemy', x: e.pos.x, y: e.pos.y + 1.4, z: e.pos.z });
    for (const b of city.destructibles) if (!b.destroyed && Math.hypot(b.cx - p.pos.x, b.cz - p.pos.z) < 95) {
      targets.push({ id: b.id, kind: 'building', x: b.cx, y: Math.min(12, b.sy * 0.6), z: b.cz });
    }
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const rx = -fz, rz = fx;
    for (let i = 0; i < 6; i++) {
      const spread = (i - 2.5) * 0.28;
      const tgt = targets.length > 0 ? targets[i % targets.length] : null;
      p.ironMissiles.push({
        x: p.pos.x + rx * (i < 3 ? -0.55 : 0.55),
        y: p.pos.y + 1.85,
        z: p.pos.z + rz * (i < 3 ? -0.55 : 0.55),
        vx: (fx + rx * spread) * 28,
        vy: 14 + (i % 3) * 4,
        vz: (fz + rz * spread) * 28,
        targetId: tgt ? tgt.id : 0,
        targetKind: tgt ? tgt.kind : '',
        life: 3.4,
        age: 0,
        dmg: 48,
      });
    }
    pushEvent(p, 'iron_missiles', { x: p.pos.x, y: p.pos.y + 1.8, z: p.pos.z });
  }

  // === 3-POINT IRON MAN SUPERHERO DIVE-SLAM ([E] while airborne!) ===
  if (input.grabPressed && p.mode === 'fly' && p.pos.y > p.groundY + 3.5) {
    p.airDropActive = true;
    p.vel.y = -52;
    p.vel.x *= 0.25;
    p.vel.z *= 0.25;
  }

  // === 3D REPULSOR FLIGHT, HOVER & SUPERSONIC AFTERBURNER ===
  const prevYaw = p.yaw;
  p.afterburner = false;
  if (p.mode === 'ground') {
    p.airDropActive = false;
    if (input.jumpHeld) {
      p.mode = 'fly';
      p.pos.y += 0.65;
      p.vel.y = 18;
      p.peakAirY = p.pos.y;
      pushEvent(p, 'iron_takeoff', { x: p.pos.x, y: p.pos.y, z: p.pos.z });
    } else {
      const spd = input.sprintHeld ? 16.5 : 10.5;
      if (hasMove) {
        p.vel.x = lerp(p.vel.x, moveX * spd, clamp(dt * 11, 0, 1));
        p.vel.z = lerp(p.vel.z, moveZ * spd, clamp(dt * 11, 0, 1));
        p.yaw = dampAngle(p.yaw, Math.atan2(moveX, moveZ), 14, dt);
      } else {
        const f = Math.exp(-12 * dt);
        p.vel.x *= f; p.vel.z *= f;
      }
      p.vel.y = 0;
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;
      const surf = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.6);
      if (p.pos.y - surf.y > 0.6) p.mode = 'fly';
      else { p.pos.y = surf.y; p.groundY = surf.y; }
    }
  } else {
    p.mode = 'fly';
    if (p.airDropActive) {
      p.vel.y -= 55 * dt;
    } else {
      const boost = !!input.sprintHeld && (hasMove || input.jumpHeld);
      p.afterburner = boost;
      const maxSpd = boost ? 68.0 : 30.0; // 245 KPH Supersonic Afterburner!
      let tvx = 0, tvy = 0, tvz = 0;
      if (hasMove) {
        tvx = moveX * maxSpd;
        tvz = moveZ * maxSpd;
        if (boost) tvy = clamp(camPitch * 42, -26, 32);
      }
      if (input.jumpHeld) tvy = boost ? 34 : 22;
      else if (input.descendHeld || input.airDropPressed) tvy = -24;
      const accel = boost ? 5.5 : 7.0;
      p.vel.x = lerp(p.vel.x, tvx, clamp(dt * accel, 0, 1));
      p.vel.y = lerp(p.vel.y, tvy, clamp(dt * accel, 0, 1));
      p.vel.z = lerp(p.vel.z, tvz, clamp(dt * accel, 0, 1));
      if (Math.hypot(p.vel.x, p.vel.z) > 2.5 && p.unibeamTimer <= 0) {
        p.yaw = dampAngle(p.yaw, Math.atan2(p.vel.x, p.vel.z), 8.5, dt);
      }
    }
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    p.pos.y = Math.min(135, p.pos.y);

    // Building collisions while flying (deflect off walls, land smoothly on rooftops!)
    const solids = getAllSolidBoxes(city);
    for (const b of solids) {
      if (p.pos.y > b.maxY + 0.35) continue;
      const nxC = clamp(p.pos.x, b.minX, b.maxX);
      const nzC = clamp(p.pos.z, b.minZ, b.maxZ);
      const dx = p.pos.x - nxC, dz = p.pos.z - nzC;
      const d2 = dx * dx + dz * dz;
      if (d2 >= 0.72 * 0.72) continue;
      if (p.pos.y >= b.maxY - 2.0 && p.vel.y <= 2.0) {
        p.pos.y = b.maxY; p.vel.y = 0; p.mode = 'ground';
        if (p.airDropActive) {
          p.airDropActive = false; p.landingSlamTimer = 0.65;
          pushEvent(p, 'iron_slam', { x: p.pos.x, y: b.maxY + 0.2, z: p.pos.z, radius: 18 });
          triggerSeismicImpact(p, city, enemies, 1.5, 18, (eid, dmg) => pushEvent(p, 'melee_hit', { enemyId: eid, dmg, heavy: true, x: p.pos.x, y: b.maxY + 1.2, z: p.pos.z }));
        }
        continue;
      }
      const d = Math.sqrt(d2) || 1e-4;
      p.pos.x = nxC + (dx / d) * 0.75;
      p.pos.z = nzC + (dz / d) * 0.75;
    }

    if (p.pos.y <= 0) {
      p.pos.y = 0; p.vel.y = 0; p.mode = 'ground';
      if (p.airDropActive) {
        p.airDropActive = false; p.landingSlamTimer = 0.65;
        pushEvent(p, 'iron_slam', { x: p.pos.x, y: 0.2, z: p.pos.z, radius: 20 });
        triggerSeismicImpact(p, city, enemies, 1.6, 20, (eid, dmg) => pushEvent(p, 'melee_hit', { enemyId: eid, dmg, heavy: true, x: p.pos.x, y: 1.2, z: p.pos.z }));
      }
    }
  }

  p.turnRate = clamp((p.yaw - prevYaw) / Math.max(dt, 0.001), -6, 6);
  const bound = CITY_HALF - 5;
  p.pos.x = clamp(p.pos.x, -bound, bound);
  p.pos.z = clamp(p.pos.z, -bound, bound);

  // === UPDATE PALM REPULSOR BOLTS & 6x HOMING MICRO-MISSILES ===
  for (let i = p.ironBolts.length - 1; i >= 0; i--) {
    const b = p.ironBolts[i];
    b.life -= dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    let hit = b.life <= 0 || b.y <= 0;
    if (!hit) {
      for (const e of enemies) {
        if (e.defeated) continue;
        if (Math.hypot(b.x - e.pos.x, b.y - (e.pos.y + 1.4), b.z - e.pos.z) < (e.kind === 'chopper' ? 5.2 : (e.isBoss ? 4.2 : 3.2))) {
          hit = true;
          p.rage = Math.min(p.maxRage, p.rage + 8);
          p.smashPoints += 65;
          pushEvent(p, 'melee_hit', { enemyId: e.id, dmg: b.dmg, heavy: false, repulsor: true, x: b.x, y: b.y, z: b.z });
          break;
        }
      }
    }
    if (!hit) {
      for (const d of city.destructibles) {
        if (d.destroyed) continue;
        if (b.x >= d.minX - 1 && b.x <= d.maxX + 1 && b.z >= d.minZ - 1 && b.z <= d.maxZ + 1 && b.y <= d.maxY + 1) {
          hit = true;
          p.rage = Math.min(p.maxRage, p.rage + 6);
          const killed = damageDestructible(d, 38, (t, data) => pushEvent(p, t, data));
          if (killed) { p.buildingsDemolished += 1; p.smashPoints += 450; }
          break;
        }
      }
    }
    if (hit) {
      pushEvent(p, 'iron_hit', { x: b.x, y: Math.max(0.2, b.y), z: b.z });
      p.ironBolts.splice(i, 1);
    }
  }

  for (let i = p.ironMissiles.length - 1; i >= 0; i--) {
    const ms = p.ironMissiles[i];
    ms.life -= dt;
    ms.age += dt;
    if (ms.age > 0.14 && ms.targetId) {
      let tx = null, ty = 0, tz = 0;
      if (ms.targetKind === 'enemy') {
        const tgt = enemies.find((x) => x.id === ms.targetId && !x.defeated);
        if (tgt) { tx = tgt.pos.x; ty = tgt.pos.y + 1.4; tz = tgt.pos.z; }
      } else if (ms.targetKind === 'building') {
        const b = city.destructibles.find((x) => x.id === ms.targetId && !x.destroyed);
        if (b) { tx = b.cx; ty = Math.min(12, b.sy * 0.6); tz = b.cz; }
      }
      if (tx !== null) {
        const dx = tx - ms.x, dy = ty - ms.y, dz = tz - ms.z;
        const d = Math.hypot(dx, dy, dz) || 1;
        const spd = 62;
        ms.vx = lerp(ms.vx, (dx / d) * spd, clamp(dt * 8.5, 0, 1));
        ms.vy = lerp(ms.vy, (dy / d) * spd, clamp(dt * 8.5, 0, 1));
        ms.vz = lerp(ms.vz, (dz / d) * spd, clamp(dt * 8.5, 0, 1));
      }
    } else {
      ms.vy -= 12 * dt;
    }
    ms.x += ms.vx * dt; ms.y += ms.vy * dt; ms.z += ms.vz * dt;

    let boom = ms.life <= 0 || ms.y <= 0;
    if (!boom) {
      for (const e of enemies) {
        if (e.defeated) continue;
        if (Math.hypot(ms.x - e.pos.x, ms.y - (e.pos.y + 1.4), ms.z - e.pos.z) < (e.kind === 'chopper' ? 5.6 : 4.2)) {
          boom = true;
          p.rage = Math.min(p.maxRage, p.rage + 7);
          pushEvent(p, 'melee_hit', { enemyId: e.id, dmg: ms.dmg, heavy: true, missile: true, x: ms.x, y: ms.y, z: ms.z });
          break;
        }
      }
    }
    if (!boom) {
      for (const d of city.destructibles) {
        if (d.destroyed) continue;
        if (ms.x >= d.minX - 1.2 && ms.x <= d.maxX + 1.2 && ms.z >= d.minZ - 1.2 && ms.z <= d.maxZ + 1.2 && ms.y <= d.maxY + 1) {
          boom = true;
          const killed = damageDestructible(d, 55, (t, data) => pushEvent(p, t, data));
          if (killed) { p.buildingsDemolished += 1; p.smashPoints += 450; }
          break;
        }
      }
    }
    if (boom) {
      pushEvent(p, 'iron_explosion', { x: ms.x, y: Math.max(0.3, ms.y), z: ms.z });
      p.ironMissiles.splice(i, 1);
    }
  }

  p.groundY = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.7).y;
  p.altitude = Math.max(0, p.pos.y);
  p.speedKph = v3Len(p.vel) * 3.6;
}

export function stepHulkPhysics(p, input, city, camYaw, camPitch, dt, enemies = []) {
  p.events.length = 0;

  if (p.hitstopTimer > 0) {
    p.hitstopTimer = Math.max(0, p.hitstopTimer - dt);
    return;
  }

  if (p.heroMode === 'ironman') {
    stepIronManPhysics(p, input, city, camYaw, camPitch, dt, enemies);
    return;
  }

  // Passive Hulk Gamma Regeneration!
  if (p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + dt * (p.rage >= p.maxRage ? 6.5 : 2.8));
  }

  if (p.wallCooldown > 0) p.wallCooldown = Math.max(0, p.wallCooldown - dt);
  if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.clapTimer > 0) p.clapTimer = Math.max(0, p.clapTimer - dt);
  if (p.clapCooldown > 0) p.clapCooldown = Math.max(0, p.clapCooldown - dt);
  if (p.hammerTimer > 0) p.hammerTimer = Math.max(0, p.hammerTimer - dt);
  if (p.hammerCooldown > 0) p.hammerCooldown = Math.max(0, p.hammerCooldown - dt);
  if (p.devastatorTimer > 0) p.devastatorTimer = Math.max(0, p.devastatorTimer - dt);
  if (p.hurtCooldown > 0) p.hurtCooldown = Math.max(0, p.hurtCooldown - dt);
  if (p.comboResetTimer > 0) {
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer <= 0) p.comboStep = 0;
  }

  const camFwd = { x: Math.sin(camYaw), y: 0, z: Math.cos(camYaw) };
  const camRight = { x: -Math.cos(camYaw), y: 0, z: Math.sin(camYaw) };
  let moveX = camFwd.x * input.moveZ + camRight.x * input.moveX;
  let moveZ = camFwd.z * input.moveZ + camRight.z * input.moveX;
  const moveMag = Math.hypot(moveX, moveZ);
  if (moveMag > 1e-4) { moveX /= moveMag; moveZ /= moveMag; }
  const hasMove = moveMag > 0.08;

  // Helper to throw currently held vehicle like an auto-guided missile!
  const throwHeldVehicle = () => {
    const v = p.heldVehicle;
    if (!v) return;
    p.heldVehicle = null;
    v.state = 'thrown';
    v.x = p.pos.x + Math.sin(p.yaw) * 1.4;
    v.y = p.pos.y + 3.2;
    v.z = p.pos.z + Math.cos(p.yaw) * 1.4;

    // Smart PS2 auto-target toward nearest helicopter, tank, Hulkbuster, or destructible tower in front!
    let targetPt = null;
    let targetId = 0;
    let bestScore = -1e9;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    for (const e of enemies) {
      if (e.defeated) continue;
      const dx = e.pos.x - v.x, dy = (e.pos.y + 1.2) - v.y, dz = e.pos.z - v.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 4 || d > 95) continue;
      const align = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1);
      if (align < 0.35) continue;
      const sc = align * 60 - d * 0.4 + (e.kind === 'chopper' ? 35 : (e.isBoss ? 25 : 10));
      if (sc > bestScore) { bestScore = sc; targetId = e.id; targetPt = { x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z }; }
    }

    v.homingTargetId = targetId;
    if (targetPt) {
      const dx = targetPt.x - v.x, dy = targetPt.y - v.y, dz = targetPt.z - v.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const spd = 58;
      const tFlight = d / spd;
      v.vx = (dx / d) * spd;
      v.vz = (dz / d) * spd;
      v.vy = (dy / tFlight) + 0.5 * 28 * tFlight;
      p.yaw = Math.atan2(dx, dz);
    } else {
      v.vx = fx * 52;
      v.vz = fz * 52;
      v.vy = 11.5;
    }
    v.spinX = 5.5;
    v.spinZ = 3.2;
    p.attackTimer = 0.28;
    p.rage = Math.min(p.maxRage, p.rage + 12);
    pushEvent(p, 'vehicle_throw', { vehicleId: v.id, x: v.x, y: v.y, z: v.z });
  };

  // === WEAPONIZE HELD CAR INTO STEEL BOXING GLOVES ([X] or [Q] while holding!) ===
  if (p.heldVehicle && (input.weaponizePressed || input.clapPressed)) {
    const v = p.heldVehicle;
    p.heldVehicle = null;
    v.state = 'wrecked';
    v.wreckTimer = 14.0;
    v.x = 9999; // Consumed onto Hulk's giant fists!
    v.y = -20;
    equipSteelBoxingGloves(p, v.color);
    p.hitstopTimer = 0.05;
  }

  // === GRAB OR HURL VEHICLE / TANK ([E]) ===
  if (input.grabPressed && p.mode !== 'wall') {
    if (p.heldVehicle) {
      throwHeldVehicle();
    } else {
      // Find closest street vehicle (or even a nearby Army tank!)
      let bestV = null;
      let bestD = 7.5;
      for (const v of city.vehicles) {
        if (v.state === 'held' || v.state === 'thrown') continue;
        const d = Math.hypot(v.x - p.pos.x, v.y - p.pos.y, v.z - p.pos.z);
        if (d < bestD) { bestD = d; bestV = v; }
      }
      if (bestV) {
        bestV.state = 'held';
        bestV.vx = bestV.vy = bestV.vz = 0;
        bestV.pitch = bestV.roll = 0;
        p.heldVehicle = bestV;
        p.smashPoints += 60;
        pushEvent(p, 'vehicle_grab', { vehicleId: bestV.id, kind: bestV.kind, x: bestV.x, y: bestV.y + 1.5, z: bestV.z });
      }
    }
  }

  // === GIANT GAMMA HULK HAMMER SPECIAL ([G] / [F8]) ===
  if (input.hammerPressed && p.hammerCooldown <= 0 && p.mode !== 'wall') {
    triggerHulkHammer(p, city, enemies);
  }

  // === CRITICAL MASS GAMMA ATOMIC DEVASTATOR ([V] / [R] when Rage == 100%) ===
  if (input.devastatorPressed && p.rage >= p.maxRage && p.mode !== 'wall') {
    p.rage = 0;
    p.devastatorTimer = 0.72;
    p.hitstopTimer = 0.075;
    p.vel.x = p.vel.z = 0;
    pushEvent(p, 'gamma_devastator', { x: p.pos.x, y: p.pos.y + 0.6, z: p.pos.z, radius: 40 });
    triggerSeismicImpact(p, city, enemies, 2.2, 40, (enemyId, dmg) => {
      pushEvent(p, 'melee_hit', { enemyId, dmg: dmg + 95, heavy: true, devastator: true, x: p.pos.x, y: p.pos.y + 1.5, z: p.pos.z });
    });
  }

  // === GAMMA THUNDERCLAP ([K] / RMB) ===
  if (input.clapPressed && !p.heldVehicle && p.clapCooldown <= 0 && p.mode !== 'wall') {
    p.clapTimer = 0.45;
    p.clapCooldown = 1.45;
    p.hitstopTimer = 0.045;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    pushEvent(p, 'thunderclap', { x: p.pos.x + fx * 2.2, y: p.pos.y + 1.7, z: p.pos.z + fz * 2.2, fx, fz });

    // Cone shockwave launches vehicles, shatters destructible buildings & blasts enemies/choppers!
    for (const v of city.vehicles) {
      if (v.state === 'held') continue;
      const dx = v.x - p.pos.x, dz = v.z - p.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / d;
      if (d < 26 && dot > 0.35) {
        v.state = 'wrecked';
        v.wreckTimer = 10.0;
        v.vx = fx * 34; v.vz = fz * 34; v.vy = 14;
        v.spinX = 7; v.spinZ = 5;
        p.carsSmashed += 1;
        p.smashPoints += 120;
        p.rage = Math.min(p.maxRage, p.rage + 10);
      }
    }
    for (const b of city.destructibles) {
      if (b.destroyed) continue;
      const dx = b.cx - p.pos.x, dz = b.cz - p.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 26 && (dx * fx + dz * fz) / d > 0.3) {
        const killed = damageDestructible(b, 75, (t, data) => pushEvent(p, t, data));
        if (killed) { p.buildingsDemolished += 1; p.smashPoints += 450; p.rage = Math.min(p.maxRage, p.rage + 24); }
      }
    }
    for (const e of enemies) {
      if (e.defeated) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / d;
      if (d < 28 && dot > 0.32) {
        pushEvent(p, 'melee_hit', { enemyId: e.id, dmg: 65, heavy: true, thunderclap: true, x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z });
      }
    }
  }

  // === 3-HIT HULK SMASH COMBO (or Throw if holding car!) ===
  if (input.attackPressed && p.attackCooldown <= 0 && p.mode !== 'wall') {
    if (p.heldVehicle) {
      throwHeldVehicle();
    } else {
      p.comboStep = (p.comboStep % 3) + 1;
      p.comboResetTimer = 1.25;
      p.attackTimer = 0.32;
      p.attackCooldown = 0.30;

      const usingHammer = p.hammerHits > 0;
      const usingGloves = !usingHammer && p.steelFistsHits > 0;
      const baseDmg = (p.comboStep === 3 ? 58 : (p.comboStep === 2 ? 38 : 30)) * (usingHammer ? 2.15 : (usingGloves ? 1.85 : 1.0));
      if (usingHammer) p.hammerHits = Math.max(0, p.hammerHits - 1);
      else if (usingGloves) p.steelFistsHits = Math.max(0, p.steelFistsHits - 1);

      let hitAny = false;
      // Lunge slightly toward nearest enemy within 11m
      let lock = null, bestD = usingHammer ? 13.5 : 11.5;
      for (const e of enemies) {
        if (e.defeated) continue;
        const d = v3Dist(p.pos, e.pos);
        if (d < bestD) { bestD = d; lock = e; }
      }
      if (lock) {
        const dx = lock.pos.x - p.pos.x, dz = lock.pos.z - p.pos.z;
        p.yaw = Math.atan2(dx, dz);
        const hd = Math.hypot(dx, dz) || 1;
        if (hd > 2.8) { p.vel.x = (dx / hd) * 18; p.vel.z = (dz / hd) * 18; }
      }

      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      const hitCenterX = p.pos.x + fx * (usingHammer ? 3.4 : 2.6);
      const hitCenterZ = p.pos.z + fz * (usingHammer ? 3.4 : 2.6);
      const smashRadius = usingHammer ? 9.6 : ((p.comboStep === 3 || usingGloves) ? 7.8 : 5.4);

      for (const e of enemies) {
        if (e.defeated) continue;
        const d = Math.hypot(e.pos.x - hitCenterX, e.pos.y - (p.pos.y + 1.2), e.pos.z - hitCenterZ);
        if (d < smashRadius) {
          hitAny = true;
          p.rage = Math.min(p.maxRage, p.rage + (usingHammer ? 16 : (usingGloves ? 14 : 9)));
          pushEvent(p, 'melee_hit', {
            enemyId: e.id, dmg: Math.round(baseDmg), heavy: p.comboStep === 3 || usingGloves || usingHammer,
            gloves: usingGloves, hammer: usingHammer, comboStep: p.comboStep,
            x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z,
          });
        }
      }

      // Smash street vehicles in front of Hulk!
      for (const v of city.vehicles) {
        if (v.state === 'held') continue;
        const d = Math.hypot(v.x - hitCenterX, v.z - hitCenterZ);
        if (d < smashRadius) {
          hitAny = true;
          v.state = 'wrecked';
          v.wreckTimer = 10.0;
          v.vx = fx * (usingHammer ? 40 : (usingGloves ? 34 : 24));
          v.vz = fz * (usingHammer ? 40 : (usingGloves ? 34 : 24));
          v.vy = usingHammer ? 18 : (usingGloves ? 15 : 10);
          v.spinX = 6.5; v.spinZ = 4.2;
          p.carsSmashed += 1;
          p.smashPoints += 120;
          p.rage = Math.min(p.maxRage, p.rage + 10);
          pushEvent(p, 'vehicle_smash', { x: v.x, y: v.y + 1.0, z: v.z, vehicleId: v.id });
        }
      }

      // Smash destructible towers right in front of Hulk!
      for (const b of city.destructibles) {
        if (b.destroyed) continue;
        const nx = clamp(hitCenterX, b.minX, b.maxX);
        const nz = clamp(hitCenterZ, b.minZ, b.maxZ);
        if (Math.hypot(hitCenterX - nx, hitCenterZ - nz) < smashRadius * 0.75) {
          hitAny = true;
          p.rage = Math.min(p.maxRage, p.rage + 10);
          const killed = damageDestructible(b, Math.round(baseDmg * (usingHammer ? 1.45 : 1.15)), (t, data) => pushEvent(p, t, data));
          if (killed) { p.buildingsDemolished += 1; p.smashPoints += 450; p.rage = Math.min(p.maxRage, p.rage + 24); }
        }
      }

      if (hitAny && (p.comboStep === 3 || usingGloves || usingHammer)) {
        p.hitstopTimer = 0.045;
      }
      if ((p.comboStep === 3 || usingHammer) && p.mode === 'ground') {
        pushEvent(p, 'ground_slam', { x: hitCenterX, y: p.pos.y + 0.2, z: hitCenterZ, radius: usingHammer ? 13 : (usingGloves ? 11 : 8), power: usingHammer ? 1.45 : (usingGloves ? 1.2 : 0.8), hammer: usingHammer });
      } else if (!hitAny) {
        pushEvent(p, 'punch_whiff', { comboStep: p.comboStep, gloves: usingGloves, hammer: usingHammer });
      }
    }
  }

  // === MODE-SPECIFIC LOCOMOTION ===
  const startedInWall = p.mode === 'wall';
  if (p.mode === 'wall') {
    const b = p.wallBox;
    if (!b || b.destroyed) {
      p.mode = 'air';
    } else {
      // Charge a colossal wall-kick jump straight off the skyscraper!
      if (input.jumpHeld) {
        p.chargeHolding = true;
        p.chargeLeap = clamp(p.chargeLeap + dt * 1.35, 0, 1);
      } else if (p.chargeHolding) {
        const ch = p.chargeLeap;
        p.chargeHolding = false;
        p.chargeLeap = 0;
        p.mode = 'air';
        p.wallBox = null;
        p.wallCooldown = 0.28;
        p.vel.x = p.wallNormal.x * (22 + ch * 20) + camFwd.x * 10;
        p.vel.y = 24 + ch * 26;
        p.vel.z = p.wallNormal.z * (22 + ch * 20) + camFwd.z * 10;
        p.peakAirY = p.pos.y;
        p.yaw = Math.atan2(p.vel.x, p.vel.z);
        pushEvent(p, 'super_leap', { charged: ch, x: p.pos.x, y: p.pos.y, z: p.pos.z });
      }

      if (p.mode === 'wall') {
        const wallRight = { x: p.wallNormal.z, y: 0, z: -p.wallNormal.x };
        const spd = (input.sprintHeld ? 24.0 : 12.5) * (p.chargeHolding ? 0.2 : 1.0);
        p.vel.x = wallRight.x * input.moveX * spd;
        p.vel.y = input.moveZ * spd;
        p.vel.z = wallRight.z * input.moveX * spd;
        p.pos.x += p.vel.x * dt;
        p.pos.y += p.vel.y * dt;
        p.pos.z += p.vel.z * dt;

        if (Math.abs(p.wallNormal.x) > 0.5) {
          p.pos.x = p.wallNormal.x > 0 ? b.maxX + HULK_RADIUS : b.minX - HULK_RADIUS;
          if (p.pos.z < b.minZ - 0.3 || p.pos.z > b.maxZ + 0.3) {
            p.mode = 'air';
            p.wallBox = null;
            p.wallCooldown = 0.4;
          }
        } else {
          p.pos.z = p.wallNormal.z > 0 ? b.maxZ + HULK_RADIUS : b.minZ - HULK_RADIUS;
          if (p.pos.x < b.minX - 0.3 || p.pos.x > b.maxX + 0.3) {
            p.mode = 'air';
            p.wallBox = null;
            p.wallCooldown = 0.4;
          }
        }

        if (p.mode === 'wall' && p.pos.y >= b.maxY - 0.2) {
          p.pos.y = b.maxY + 0.12;
          p.pos.x = clamp(p.pos.x - p.wallNormal.x * 1.5, b.minX + 0.8, b.maxX - 0.8);
          p.pos.z = clamp(p.pos.z - p.wallNormal.z * 1.5, b.minZ + 0.8, b.maxZ - 0.8);
          p.vel.x = -p.wallNormal.x * 8;
          p.vel.y = 9.5;
          p.vel.z = -p.wallNormal.z * 8;
          p.mode = 'air';
          p.wallBox = null;
          p.wallCooldown = 0.5;
        } else if (p.mode === 'wall' && p.pos.y <= 0.1 && input.moveZ < -0.1) {
          p.pos.x += p.wallNormal.x * 0.7;
          p.pos.z += p.wallNormal.z * 0.7;
          p.pos.y = 0;
          p.vel.y = 0;
          p.mode = 'ground';
          p.wallBox = null;
          p.wallCooldown = 0.5;
        } else if (p.mode === 'wall' && p.pos.y < 0.08) {
          p.pos.y = 0.08;
        }
      }
    }
  } else if (p.mode === 'ground') {
    p.airDropActive = false;

    // SUPER-CHARGED HULK LEAP (Hold Space -> cracks ground -> launches 65m sky-high!)
    if (input.jumpHeld) {
      p.chargeHolding = true;
      p.chargeLeap = clamp(p.chargeLeap + dt * 1.15, 0, 1);
    } else if (p.chargeHolding) {
      const ch = p.chargeLeap;
      p.chargeHolding = false;
      p.chargeLeap = 0;
      p.mode = 'air';
      p.peakAirY = p.pos.y;
      p.vel.y = 22 + ch * 38; // Full charge -> massive 60m/s vertical sky-bound leap!
      const fwdSpd = 18 + ch * 34;
      if (hasMove) {
        p.vel.x = moveX * fwdSpd;
        p.vel.z = moveZ * fwdSpd;
        p.yaw = Math.atan2(moveX, moveZ);
      } else {
        p.vel.x = Math.sin(p.yaw) * (12 + ch * 22);
        p.vel.z = Math.cos(p.yaw) * (12 + ch * 22);
      }
      pushEvent(p, 'super_leap', { charged: ch, x: p.pos.x, y: p.pos.y + 0.2, z: p.pos.z });
    }

    if (p.mode === 'ground') {
      const maxSpd = (input.sprintHeld ? 26.5 : 13.5) * (p.chargeHolding ? 0.28 : 1.0);
      if (hasMove) {
        p.vel.x = lerp(p.vel.x, moveX * maxSpd, clamp(dt * 9, 0, 1));
        p.vel.z = lerp(p.vel.z, moveZ * maxSpd, clamp(dt * 9, 0, 1));
        p.yaw = dampAngle(p.yaw, Math.atan2(moveX, moveZ), 12, dt);
      } else {
        const f = Math.exp(-10 * dt);
        p.vel.x *= f; p.vel.z *= f;
      }
      p.vel.y = 0;
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;

      // Hulk Plow-Sprint sends cars cartwheeling straight out of his path!
      const curSpd = Math.hypot(p.vel.x, p.vel.z);
      if (input.sprintHeld && curSpd > 15) {
        for (const v of city.vehicles) {
          if (v.state !== 'driving') continue;
          const d = Math.hypot(v.x - p.pos.x, v.z - p.pos.z);
          if (d < v.halfL + 1.4) {
            v.state = 'wrecked';
            v.wreckTimer = 10.0;
            const nx = (v.x - p.pos.x) / (d || 1);
            const nz = (v.z - p.pos.z) / (d || 1);
            v.vx = nx * 24 + p.vel.x * 0.6;
            v.vz = nz * 24 + p.vel.z * 0.6;
            v.vy = 11.5;
            v.spinX = 6; v.spinZ = 5;
            p.carsSmashed += 1;
            p.smashPoints += 100;
            p.rage = Math.min(p.maxRage, p.rage + 8);
            pushEvent(p, 'vehicle_smash', { x: v.x, y: 1.0, z: v.z, vehicleId: v.id });
          }
        }
      }

      const surf = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.6);
      if (p.pos.y - surf.y > 0.6) {
        p.mode = 'air';
        p.peakAirY = p.pos.y;
      } else {
        p.pos.y = surf.y;
        p.groundY = surf.y;
      }
    }
  } else {
    // === AIRBORNE SUPER-LEAP + ATOMIC AIR DROP METEOR ===
    if (p.pos.y > p.peakAirY) p.peakAirY = p.pos.y;
    if (input.airDropPressed && p.pos.y - p.groundY > 1.2) {
      p.airDropActive = true;
      p.vel.y = Math.min(p.vel.y, -44);
      p.vel.x *= 0.4; p.vel.z *= 0.4;
    }

    p.vel.y += (p.airDropActive ? GRAVITY * 2.2 : GRAVITY) * dt;
    if (hasMove && !p.airDropActive) {
      p.vel.x += moveX * 16 * dt;
      p.vel.z += moveZ * 16 * dt;
    }
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    if (Math.hypot(p.vel.x, p.vel.z) > 2) {
      p.yaw = dampAngle(p.yaw, Math.atan2(p.vel.x, p.vel.z), 7, dt);
    }
  }

  // === BUILDING & DESTRUCTIBLE COLLISIONS (WALL-RUN / ROOFTOP LANDING) ===
  if (!startedInWall && p.mode !== 'wall') {
    const solids = getAllSolidBoxes(city);
    for (const b of solids) {
      if (p.pos.y > b.maxY + 0.35) continue;
      const nxC = clamp(p.pos.x, b.minX, b.maxX);
      const nzC = clamp(p.pos.z, b.minZ, b.maxZ);
      const dx = p.pos.x - nxC;
      const dz = p.pos.z - nzC;
      const d2 = dx * dx + dz * dz;
      if (d2 >= HULK_RADIUS * HULK_RADIUS) continue;

      if (p.pos.y >= b.maxY - 2.2 && p.vel.y <= 3.5) {
        const dropH = Math.max(0, p.peakAirY - b.maxY);
        p.pos.y = b.maxY;
        p.vel.y = 0;
        if (p.mode === 'air') {
          p.mode = 'ground';
          const isMega = p.airDropActive || dropH > 12;
          const pwr = p.airDropActive ? clamp(1.1 + dropH / 22, 1.1, 2.2) : clamp(dropH / 26, 0.7, 2.0);
          p.airDropActive = false;
          if (isMega) {
            pushEvent(p, 'ground_slam', { x: p.pos.x, y: b.maxY + 0.2, z: p.pos.z, radius: 10 + pwr * 7, power: pwr });
            triggerSeismicImpact(p, city, enemies, pwr, 10 + pwr * 7, (enemyId, dmg) => {
              pushEvent(p, 'melee_hit', { enemyId, dmg, heavy: true, x: p.pos.x, y: b.maxY + 1.2, z: p.pos.z });
            });
          }
        }
        continue;
      }

      if (p.pos.y < b.maxY - 0.5) {
        const d = Math.sqrt(d2) || 1e-4;
        const nx = d2 > 1e-6 ? dx / d : 1;
        const nz = d2 > 1e-6 ? dz / d : 0;
        const wallN = Math.abs(nx) >= Math.abs(nz)
          ? { x: Math.sign(nx) || 1, y: 0, z: 0 }
          : { x: 0, y: 0, z: Math.sign(nz) || 1 };
        p.pos.x = nxC + wallN.x * HULK_RADIUS;
        p.pos.z = nzC + wallN.z * HULK_RADIUS;

        const pushing = hasMove && (moveX * wallN.x + moveZ * wallN.z < -0.25);
        if (p.wallCooldown <= 0 && b.maxY > 8 && (pushing && (input.sprintHeld || p.mode === 'air'))) {
          p.mode = 'wall';
          p.wallNormal = wallN;
          p.wallBox = b;
          p.airDropActive = false;
          p.vel.x = p.vel.z = 0;
          p.vel.y = Math.max(p.vel.y, 8);
          pushEvent(p, 'wall_grab', { x: nxC + wallN.x * 0.1, y: p.pos.y + 1.4, z: nzC + wallN.z * 0.1, nx: wallN.x, nz: wallN.z });
          break;
        }
      }
    }
  }

  // City boundary
  const bound = CITY_HALF - 5;
  p.pos.x = clamp(p.pos.x, -bound, bound);
  p.pos.z = clamp(p.pos.z, -bound, bound);

  // Ground plane y = 0 Seismic Landing!
  if (p.pos.y < 0) {
    const dropH = Math.max(0, p.peakAirY);
    const impactSpd = -p.vel.y;
    p.pos.y = 0;
    p.vel.y = 0;
    if (p.mode !== 'ground') {
      p.mode = 'ground';
      const isMega = p.airDropActive || dropH > 12 || impactSpd > 26;
      const pwr = p.airDropActive ? clamp(1.1 + dropH / 22, 1.1, 2.2) : clamp(dropH / 26, 0.55, 1.6);
      p.airDropActive = false;
      if (isMega) {
        const rad = 11 + pwr * 8;
        pushEvent(p, 'ground_slam', { x: p.pos.x, y: 0.2, z: p.pos.z, radius: rad, power: pwr });
        triggerSeismicImpact(p, city, enemies, pwr, rad, (enemyId, dmg) => {
          pushEvent(p, 'melee_hit', { enemyId, dmg, heavy: true, x: p.pos.x, y: 1.2, z: p.pos.z });
        });
      }
    }
  }

  // Keep overhead carried vehicle glued to Hulk's raised giant hands!
  if (p.heldVehicle) {
    p.heldVehicle.x = p.pos.x;
    p.heldVehicle.y = p.pos.y + 3.45;
    p.heldVehicle.z = p.pos.z;
    p.heldVehicle.yaw = p.yaw + Math.PI * 0.5;
    p.heldVehicle.pitch = 0;
    p.heldVehicle.roll = 0;
  }

  p.groundY = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.7).y;
  p.altitude = Math.max(0, p.pos.y);
  p.speedKph = v3Len(p.vel) * 3.6;
}
