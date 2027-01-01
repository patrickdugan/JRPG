// Escalating Military Threat System, Challenges, & IRON GUARDIAN MK-IV HULKBUSTER BOSS!
// - Armored Humvees, M1 Abrams Battle Tanks, Circling Apache Gunships, and towering 4.4m Hulkbuster Mech!
// - 4 PS2 Rampage Challenges: Car Bowling [F1], Chopper Swatter [F2], Demolition Blitz [F3], Hulkbuster [F4]!

import {
  clamp, lerp, m4Copy, m4Create, m4RotateX, m4RotateY, m4RotateZ, m4Scale, m4Translate, v3Dist,
} from './math.js';
import { CITY_HALF, damageDestructible, getSurfaceBelow } from './city.js';
import { TEX } from './textures.js';

export const MISSION_TYPES = {
  BOWLING: 'bowling',
  CHOPPERS: 'choppers',
  DEMOLITION: 'demolition',
  HULKBUSTER: 'hulkbuster',
};

export function createMilitaryManager(city) {
  return {
    city,
    threatLevel: 1, // 1..5 escalating Army response!
    heatScore: 0,
    enemies: [], // Humvees, Tanks, Apache Choppers, Hulkbuster Boss!
    boss: null,
    projectiles: [], // Tank shells, chopper missiles, Hulkbuster repulsor blasts
    nextEnemyId: 500,
    spawnTimer: 2.5,
    activeMission: null,
    completedTypes: new Set(),
    beacon: null,
    bannerTitle: '',
    bannerSub: '',
    bannerTimer: 0,
    chatter: 'HOLD SPACE for 65m Super-Leap • [E] Grab Cars • [X] Rip into STEEL BOXING GLOVES • [K] Thunderclap!',
    chatterTimer: 7.5,
    events: [],
  };
}

function showBanner(mm, title, sub = '', dur = 3.2) {
  mm.bannerTitle = title; mm.bannerSub = sub; mm.bannerTimer = dur;
}

function showChatter(mm, text, dur = 4.5) {
  mm.chatter = text; mm.chatterTimer = dur;
}

export function spawnArmyUnit(mm, kind, x, y, z) {
  const isChopper = kind === 'chopper';
  const isTank = kind === 'tank';
  const isBoss = kind === 'hulkbuster' || kind === 'savage_hulk';
  const unit = {
    id: mm.nextEnemyId++,
    kind, // 'humvee' | 'tank' | 'chopper' | 'hulkbuster' | 'savage_hulk'
    isBoss,
    name: kind === 'savage_hulk'
      ? 'SAVAGE HULK — RAGE UNLEASHED!'
      : (kind === 'hulkbuster' ? 'IRON GUARDIAN MK-IV — HULKBUSTER' : kind.toUpperCase()),
    pos: { x, y: isChopper ? Math.max(y, 24) : y, z },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    turretYaw: 0,
    hp: kind === 'savage_hulk' ? 520 : (isBoss ? 480 : (isTank ? 120 : (isChopper ? 85 : 65))),
    maxHp: kind === 'savage_hulk' ? 520 : (isBoss ? 480 : (isTank ? 120 : (isChopper ? 85 : 65))),
    phase: 1,
    state: 'chase',
    stateTimer: 0,
    attackCooldown: isBoss ? 1.5 : 2.2,
    hitFlash: 0,
    defeated: false,
    orbitAngle: Math.random() * Math.PI * 2,
    rotorSpin: 0,
    animPhase: 0,
    slamWave: null,
  };
  mm.enemies.push(unit);
  if (isBoss) mm.boss = unit;
  return unit;
}

export function startChallenge(mm, type, hulk) {
  mm.projectiles.length = 0;
  mm.enemies = mm.enemies.filter((e) => !e.defeated && e.isBoss);

  if (type === MISSION_TYPES.BOWLING) {
    mm.activeMission = {
      type, title: 'CAR BOWLING RAMPAGE!',
      subtitle: 'Smash, plow, or hurl 8 vehicles! Grab [E], Boxing Gloves [X], or Thunderclap [K]!',
      target: 8, startCars: hulk.carsSmashed, timer: 65, reward: 800,
    };
    showBanner(mm, 'CAR BOWLING RAMPAGE!', 'Smash or hurl 8 vehicles across Gamma Metro!', 3.4);
    showChatter(mm, 'HULK: "HULK SMASH TINY METAL BUGS!!"', 4.5);
  } else if (type === MISSION_TYPES.CHOPPERS) {
    const spots = [[-28, 24, -18], [28, 26, -24], [0, 28, -46], [34, 24, 22]];
    for (const [x, y, z] of spots) spawnArmyUnit(mm, 'chopper', x, y, z);
    mm.activeMission = {
      type, title: 'CHOPPER SWATTER!',
      subtitle: 'Swat all 4 Army Apache Gunships out of the sky — throw cars [E]+[J] or Super-Leap!',
      target: 4, timer: 95, reward: 1100,
    };
    showBanner(mm, 'CHOPPER SWATTER!!', 'Grab cars [E] and HURL [J] them at the Army Gunships!', 3.6);
    showChatter(mm, 'Chopper Pilot: "Hulk sighted in Central Plaza — engage missiles!!"', 4.8);
  } else if (type === MISSION_TYPES.DEMOLITION) {
    // Revive up to 4 closest destructible towers cleanly for the Demolition Blitz!
    const targets = mm.city.destructibles.slice(0, 4);
    for (const d of targets) { d.destroyed = false; d.collapseT = 0; d.hp = d.maxHp; }
    mm.activeMission = {
      type, title: 'DEMOLITION BLITZ!',
      subtitle: 'Demolish all 4 Gamma Fuel Silos & Military Relay Towers! Atomic Air Drop [C] wrecks them!',
      targetIds: targets.map((t) => t.id), timer: 100, reward: 1200,
    };
    showBanner(mm, 'DEMOLITION BLITZ!!', 'Flatten all 4 Military Relay Towers & Gamma Fuel Silos!', 3.6);
    showChatter(mm, 'General Ross: "Protect those Gamma Relays at all costs — deploy Tanks!!"', 4.8);
    spawnArmyUnit(mm, 'tank', 29, 0, -29);
    spawnArmyUnit(mm, 'humvee', -29, 0, -29);
  } else if (type === MISSION_TYPES.HULKBUSTER) {
    mm.enemies = [];
    const bx = clamp(hulk.pos.x + 28, -140, 140);
    const bz = clamp(hulk.pos.z - 26, -140, 140);
    if (hulk.heroMode === 'ironman') {
      spawnArmyUnit(mm, 'savage_hulk', bx, 0, bz);
      mm.threatLevel = 5;
      mm.activeMission = {
        type, title: 'IRON MAN VS. SAVAGE HULK!',
        subtitle: 'Dodge Hulk leaps & thrown boulders in the sky! Unleash Repulsors [J], 6x Missiles [K], & Unibeam [V]!',
        timer: 180, reward: 2200,
      };
      showBanner(mm, 'SAVAGE HULK UNLEASHED!!', 'J.A.R.V.I.S.: "Sir, the Hulk is rampaging — keep altitude & engage!"', 4.0);
      showChatter(mm, 'SAVAGE HULK: "TIN MAN FLYING AROUND?! HULK SMASH YOU OUT OF THE SKY!!"', 5.2);
    } else {
      spawnArmyUnit(mm, 'hulkbuster', bx, 0, bz);
      spawnArmyUnit(mm, 'chopper', bx - 16, 26, bz - 10);
      mm.threatLevel = 5;
      mm.activeMission = {
        type, title: 'HULKBUSTER SHOWDOWN!',
        subtitle: 'Smash IRON GUARDIAN MK-IV! Rip cars into Steel Boxing Gloves [E]->[X] for 2x damage!',
        timer: 180, reward: 2000,
      };
      showBanner(mm, 'HULKBUSTER DEPLOYED!!', 'IRON GUARDIAN MK-IV has entered Gamma Metro — SMASH IT!', 4.0);
      showChatter(mm, 'IRON GUARDIAN: "TARGET LOCKED. INITIATING HULK CONTAINMENT PROTOCOL."', 5.2);
    }
    mm.events.push({ type: 'boss_spawn' });
  }
}

export function applyEnemyDamage(mm, enemy, dmg, hulk, knockVec = null) {
  if (enemy.defeated) return false;
  enemy.hp = Math.max(0, enemy.hp - dmg);
  enemy.hitFlash = 0.2;
  if (knockVec && enemy.kind !== 'chopper') {
    enemy.vel.x += knockVec.x;
    enemy.vel.y += knockVec.y;
    enemy.vel.z += knockVec.z;
  }
  if (enemy.isBoss && enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.5) {
    enemy.phase = 2;
    showBanner(mm, 'HULKBUSTER OVERDRIVE!!', 'Watch out for Heavy Rocket Charges & Repulsor Barrages!', 3.2);
    showChatter(mm, 'IRON GUARDIAN: "ARMOR AT 50%. MAXIMUM REACTOR OUTPUT ENGAGED!!"', 4.5);
    mm.events.push({ type: 'boss_phase2', x: enemy.pos.x, y: enemy.pos.y + 2, z: enemy.pos.z });
  }
  if (enemy.hp <= 0) {
    enemy.defeated = true;
    const pts = enemy.isBoss ? 1500 : (enemy.kind === 'chopper' ? 350 : (enemy.kind === 'tank' ? 300 : 180));
    hulk.smashPoints += pts;
    if (hulk.devastatorTimer <= 0) hulk.rage = Math.min(hulk.maxRage, hulk.rage + (enemy.isBoss ? 50 : 20));
    mm.heatScore += pts;
    mm.events.push({ type: 'enemy_explode', kind: enemy.kind, isBoss: enemy.isBoss, x: enemy.pos.x, y: enemy.pos.y + 1.5, z: enemy.pos.z });
    if (enemy.isBoss) {
      showChatter(mm, 'HULK: "TIN CAN SMASHED!! HULK IS STRONGEST THERE IS!!"', 5.2);
    }
    return true;
  }
  return false;
}

export function updateMilitary(mm, hulk, dt) {
  mm.events.length = 0;
  if (mm.bannerTimer > 0) mm.bannerTimer = Math.max(0, mm.bannerTimer - dt);
  if (mm.chatterTimer > 0) mm.chatterTimer = Math.max(0, mm.chatterTimer - dt);

  // Collect glowing Gamma Power Orbs on rooftops!
  for (const orb of mm.city.gammaOrbs) {
    if (orb.collected) continue;
    if (v3Dist(hulk.pos, orb) < 3.4) {
      orb.collected = true;
      hulk.rage = Math.min(hulk.maxRage, hulk.rage + 35);
      hulk.hp = Math.min(hulk.maxHp, hulk.hp + 40);
      hulk.smashPoints += 300;
      showBanner(mm, 'GAMMA POWER ORB!', '+35% CRITICAL MASS RAGE & +300 SMASH PTS!', 2.4);
      mm.events.push({ type: 'orb_collect', x: orb.x, y: orb.y, z: orb.z });
    }
  }

  // Process Hulk melee/thunderclap/devastator combat hits
  for (const ev of hulk.events) {
    if (ev.type === 'melee_hit') {
      const e = mm.enemies.find((x) => x.id === ev.enemyId && !x.defeated);
      if (e) {
        const dx = e.pos.x - hulk.pos.x, dz = e.pos.z - hulk.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        applyEnemyDamage(mm, e, ev.dmg, hulk, {
          x: (dx / d) * (ev.heavy ? 18 : 9),
          y: ev.heavy ? 9 : 3,
          z: (dz / d) * (ev.heavy ? 18 : 9),
        });
      }
    } else if (ev.type === 'vehicle_smash' || ev.type === 'building_collapse') {
      mm.heatScore += ev.type === 'building_collapse' ? 400 : 120;
    }
  }

  // Check THROWN VEHICLES colliding straight into Army Choppers, Tanks, Humvees, & Hulkbuster!!
  for (const v of mm.city.vehicles) {
    if (v.state !== 'thrown') continue;
    // Gentle PS2 magnetic homing so thrown cars smoothly track moving Apache Gunships!
    if (v.homingTargetId) {
      const tgt = mm.enemies.find((x) => x.id === v.homingTargetId && !x.defeated);
      if (tgt) {
        const dx = tgt.pos.x - v.x, dy = (tgt.pos.y + 1.0) - v.y, dz = tgt.pos.z - v.z;
        const d = Math.hypot(dx, dy, dz) || 1;
        const spd = 58;
        v.vx += ((dx / d) * spd - v.vx) * clamp(dt * 9.0, 0, 1);
        v.vy += ((dy / d) * spd - v.vy) * clamp(dt * 9.0, 0, 1);
        v.vz += ((dz / d) * spd - v.vz) * clamp(dt * 9.0, 0, 1);
      }
    }
    for (const e of mm.enemies) {
      if (e.defeated) continue;
      const hitRad = e.kind === 'chopper' ? 6.2 : (e.isBoss ? 4.8 : 4.2);
      if (Math.hypot(v.x - e.pos.x, v.y - (e.pos.y + 1.4), v.z - e.pos.z) < hitRad) {
        const dmg = e.kind === 'chopper' ? 120 : 110;
        applyEnemyDamage(mm, e, dmg, hulk, { x: v.vx * 0.35, y: 10, z: v.vz * 0.35 });
        v.state = 'wrecked';
        v.wreckTimer = 9.0;
        v.vx *= -0.25; v.vz *= -0.25; v.vy = 8;
        mm.events.push({ type: 'vehicle_explode', x: v.x, y: v.y, z: v.z });
        break;
      }
    }
  }

  // Escalate Military Threat Level organically based on city destruction!
  const desiredThreat = clamp(1 + Math.floor(mm.heatScore / 550), 1, 5);
  if (desiredThreat > mm.threatLevel) {
    mm.threatLevel = desiredThreat;
    const labels = ['', '', 'HUMVEE SQUADS INBOUND!', 'M1 ABRAMS TANKS DEPLOYED!', 'APACHE GUNSHIPS AIRBORNE!', 'THREAT LEVEL 5 — HULKBUSTER!'];
    showBanner(mm, `MILITARY THREAT LEVEL ${mm.threatLevel}!`, labels[mm.threatLevel], 3.4);
    if (mm.threatLevel === 5 && (!mm.boss || mm.boss.defeated)) {
      spawnArmyUnit(mm, 'hulkbuster', clamp(hulk.pos.x + 38, -140, 140), 0, clamp(hulk.pos.z - 32, -140, 140));
    }
  }

  // Ambient Army reinforcements matching current Threat Level
  const aliveNonBoss = mm.enemies.filter((e) => !e.defeated && !e.isBoss).length;
  mm.spawnTimer -= dt;
  if (mm.threatLevel >= 2 && aliveNonBoss < Math.min(mm.threatLevel + 1, 5) && mm.spawnTimer <= 0) {
    mm.spawnTimer = 6.0;
    const ang = Math.random() * Math.PI * 2;
    const sx = clamp(hulk.pos.x + Math.cos(ang) * 46, -150, 150);
    const sz = clamp(hulk.pos.z + Math.sin(ang) * 46, -150, 150);
    const kind = mm.threatLevel >= 4 && Math.random() < 0.42
      ? 'chopper'
      : (mm.threatLevel >= 3 && Math.random() < 0.5 ? 'tank' : 'humvee');
    spawnArmyUnit(mm, kind, sx, kind === 'chopper' ? 25 : 0, sz);
  }

  // Update active Military Units & Hulkbuster AI
  for (const e of mm.enemies) {
    if (e.defeated) continue;
    e.animPhase += dt * 6;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.attackCooldown > 0) e.attackCooldown -= dt;

    const dx = hulk.pos.x - e.pos.x;
    const dy = (hulk.pos.y + 1.5) - (e.pos.y + 1.4);
    const dz = hulk.pos.z - e.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dirX = dx / dist, dirZ = dz / dist;

    if (e.kind === 'chopper') {
      e.rotorSpin += dt * 26;
      e.orbitAngle += dt * 0.52;
      const goalX = clamp(hulk.pos.x + Math.cos(e.orbitAngle) * 28, -165, 165);
      const goalZ = clamp(hulk.pos.z + Math.sin(e.orbitAngle) * 28, -165, 165);
      const goalY = clamp(Math.max(24, hulk.pos.y + 14), 22, 56);
      e.pos.x += (goalX - e.pos.x) * clamp(dt * 1.8, 0, 1);
      e.pos.z += (goalZ - e.pos.z) * clamp(dt * 1.8, 0, 1);
      e.pos.y += (goalY - e.pos.y) * clamp(dt * 1.8, 0, 1);
      e.yaw = Math.atan2(dirX, dirZ);

      if (e.attackCooldown <= 0 && dist < 68) {
        e.attackCooldown = 3.2;
        const d3 = Math.hypot(dx, dy, dz) || 1;
        mm.projectiles.push({
          x: e.pos.x, y: e.pos.y - 0.8, z: e.pos.z,
          vx: (dx / d3) * 28, vy: (dy / d3) * 28, vz: (dz / d3) * 28,
          dmg: 14, color: [1.0, 0.42, 0.16, 1], life: 3.2,
        });
        mm.events.push({ type: 'army_fire', x: e.pos.x, y: e.pos.y, z: e.pos.z });
      }
    } else if (e.isBoss) {
      // HULKBUSTER MK-IV OR RAMPAGING SAVAGE HULK BOSS AI!
      const isHulkBoss = e.kind === 'savage_hulk';
      e.yaw = Math.atan2(dirX, dirZ);
      const spd = (isHulkBoss ? 14.0 : 9.2) * (e.phase === 2 ? 1.3 : 1.0);
      if (dist > 5.0) {
        e.vel.x = lerp(e.vel.x, dirX * spd, clamp(dt * 4, 0, 1));
        e.vel.z = lerp(e.vel.z, dirZ * spd, clamp(dt * 4, 0, 1));
      } else {
        e.vel.x *= 0.85; e.vel.z *= 0.85;
      }
      // Massive Boss Leap / Jet-Boost toward airborne player!
      if ((dy > 6 || (isHulkBoss && dist > 20 && e.attackCooldown < 0.8)) && e.pos.y <= getSurfaceBelow(mm.city, e.pos.x, e.pos.z, e.pos.y + 0.6).y + 0.3) {
        e.vel.y = isHulkBoss ? 32 : 26;
        e.vel.x = dirX * (isHulkBoss ? 22 : 16);
        e.vel.z = dirZ * (isHulkBoss ? 22 : 16);
      }
      if (e.attackCooldown <= 0) {
        if (dist < 6.5 && Math.abs(dy) < 5.0) {
          e.attackCooldown = e.phase === 2 ? 1.4 : 2.0;
          if (hulk.hurtCooldown <= 0) {
            hulk.hp = Math.max(15, hulk.hp - (e.phase === 2 ? 22 : 16));
            hulk.hurtCooldown = 0.85;
            hulk.vel.x = dirX * 18; hulk.vel.z = dirZ * 18; hulk.vel.y = 8;
            if (hulk.heroMode !== 'ironman') hulk.mode = 'air';
            mm.events.push({ type: 'hulk_hurt' });
          }
        } else if (dist < 68) {
          e.attackCooldown = e.phase === 2 ? 1.8 : 2.5;
          const d3 = Math.hypot(dx, dy, dz) || 1;
          // Savage Hulk hurls giant gamma-cracked boulders skyward; Hulkbuster fires cyan Repulsor Beams!
          mm.projectiles.push({
            x: e.pos.x + dirX * 1.4, y: e.pos.y + 2.8, z: e.pos.z + dirZ * 1.4,
            vx: (dx / d3) * (isHulkBoss ? 38 : 34),
            vy: (dy / d3) * (isHulkBoss ? 38 : 34),
            vz: (dz / d3) * (isHulkBoss ? 38 : 34),
            dmg: 16,
            color: isHulkBoss ? [0.58, 0.56, 0.50, 1] : [0.35, 0.88, 1.0, 1],
            isBoulder: isHulkBoss,
            life: 2.8,
          });
          mm.events.push({ type: 'repulsor_fire', x: e.pos.x, y: e.pos.y + 2.8, z: e.pos.z });
        }
      }
      e.vel.y -= 28 * dt;
      e.pos.x = clamp(e.pos.x + e.vel.x * dt, -(CITY_HALF - 12), CITY_HALF - 12);
      e.pos.z = clamp(e.pos.z + e.vel.z * dt, -(CITY_HALF - 12), CITY_HALF - 12);
      e.pos.y += e.vel.y * dt;
      const surf = getSurfaceBelow(mm.city, e.pos.x, e.pos.z, e.pos.y + 0.8).y;
      if (e.pos.y <= surf) { e.pos.y = surf; e.vel.y = 0; }
    } else {
      // Humvee & M1 Abrams Tank ground pursuit + turret firing
      e.turretYaw = Math.atan2(dirX, dirZ);
      const desiredD = e.kind === 'tank' ? 24 : 16;
      const spd = e.kind === 'tank' ? 6.5 : 11.5;
      if (dist > desiredD && dist < 85) {
        e.yaw = e.turretYaw;
        e.vel.x = lerp(e.vel.x, dirX * spd, clamp(dt * 3, 0, 1));
        e.vel.z = lerp(e.vel.z, dirZ * spd, clamp(dt * 3, 0, 1));
      } else {
        e.vel.x *= Math.exp(-4 * dt);
        e.vel.z *= Math.exp(-4 * dt);
      }
      e.vel.y -= 26 * dt;
      e.pos.x = clamp(e.pos.x + e.vel.x * dt, -(CITY_HALF - 12), CITY_HALF - 12);
      e.pos.z = clamp(e.pos.z + e.vel.z * dt, -(CITY_HALF - 12), CITY_HALF - 12);
      e.pos.y = Math.max(0, e.pos.y + e.vel.y * dt);
      if (e.pos.y === 0) e.vel.y = 0;

      if (e.attackCooldown <= 0 && dist < 58) {
        e.attackCooldown = e.kind === 'tank' ? 3.2 : 2.6;
        const d3 = Math.hypot(dx, dy, dz) || 1;
        mm.projectiles.push({
          x: e.pos.x + dirX * 2.2, y: e.pos.y + 1.8, z: e.pos.z + dirZ * 2.2,
          vx: (dx / d3) * 30, vy: (dy / d3) * 30, vz: (dz / d3) * 30,
          dmg: e.kind === 'tank' ? 15 : 8,
          color: e.kind === 'tank' ? [1.0, 0.72, 0.18, 1] : [1.0, 0.92, 0.45, 1],
          life: 2.8,
        });
        mm.events.push({ type: 'army_fire', x: e.pos.x, y: e.pos.y + 1.8, z: e.pos.z });
      }
    }
  }

  // Update incoming projectiles (Thunderclap deflects & vaporizes incoming rockets!)
  for (let i = mm.projectiles.length - 1; i >= 0; i--) {
    const pr = mm.projectiles[i];
    pr.life -= dt;
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
    const dH = Math.hypot(pr.x - hulk.pos.x, pr.y - (hulk.pos.y + 1.6), pr.z - hulk.pos.z);
    if (hulk.clapTimer > 0 && dH < 18) {
      mm.projectiles.splice(i, 1);
      continue;
    }
    if (dH < 2.1) {
      if (hulk.hurtCooldown <= 0) {
        hulk.hp = Math.max(15, hulk.hp - pr.dmg);
        hulk.rage = Math.min(hulk.maxRage, hulk.rage + 8); // Getting shot makes HULK ANGRIER!!
        hulk.hurtCooldown = 0.65;
        mm.events.push({ type: 'hulk_hurt' });
      }
      mm.projectiles.splice(i, 1);
      continue;
    }
    if (pr.life <= 0 || pr.y < 0) mm.projectiles.splice(i, 1);
  }

  // Active Challenge tracking
  mm.beacon = null;
  if (mm.activeMission) {
    const m = mm.activeMission;
    m.timer -= dt;
    if (m.timer <= 0) {
      showBanner(mm, 'CHALLENGE TIME UP!', 'Press F1–F4 to retry anytime!', 3.0);
      mm.activeMission = null;
      return;
    }
    if (m.type === MISSION_TYPES.BOWLING) {
      const done = hulk.carsSmashed - m.startCars;
      m.subtitle = `Vehicles Smashed: ${done}/${m.target} — Grab [E], Boxing Gloves [X], or Thunderclap [K]!`;
      if (done >= m.target) finishChallenge(mm, hulk, 'CAR BOWLING CHAMPION!');
    } else if (m.type === MISSION_TYPES.CHOPPERS) {
      const alive = mm.enemies.filter((e) => e.kind === 'chopper' && !e.defeated);
      m.subtitle = `Apache Gunships remaining: ${alive.length}/${m.target} — Throw cars [E]+[J] or Super-Leap!`;
      if (alive.length === 0) finishChallenge(mm, hulk, 'SKIES CLEARED!!');
      else mm.beacon = { x: alive[0].pos.x, y: alive[0].pos.y, z: alive[0].pos.z, label: 'GUNSHIP' };
    } else if (m.type === MISSION_TYPES.DEMOLITION) {
      const rem = mm.city.destructibles.filter((d) => m.targetIds.includes(d.id) && !d.destroyed);
      m.subtitle = `Towers Remaining: ${rem.length}/${m.targetIds.length} — Smash or Atomic Air Drop [C]!`;
      if (rem.length === 0) finishChallenge(mm, hulk, 'TOTAL DEMOLITION!!');
      else mm.beacon = { x: rem[0].cx, y: rem[0].sy + 2, z: rem[0].cz, label: rem[0].name };
    } else if (m.type === MISSION_TYPES.HULKBUSTER) {
      if (mm.boss && !mm.boss.defeated) {
        mm.beacon = { x: mm.boss.pos.x, y: mm.boss.pos.y + 4.5, z: mm.boss.pos.z, label: mm.boss.kind === 'savage_hulk' ? 'SAVAGE HULK' : 'HULKBUSTER' };
      } else {
        finishChallenge(mm, hulk, hulk.heroMode === 'ironman' ? 'SAVAGE HULK SUBDUED!!' : 'HULKBUSTER DEMOLISHED!!');
      }
    }
  }
}

function finishChallenge(mm, hulk, title) {
  const m = mm.activeMission;
  hulk.smashPoints += m.reward;
  hulk.rage = hulk.maxRage;
  hulk.hp = hulk.maxHp;
  mm.completedTypes.add(m.type);
  showBanner(mm, title, `+${m.reward} SMASH PTS • CRITICAL MASS FULL!`, 3.8);
  mm.events.push({ type: 'mission_complete', mission: m.type });
  mm.activeMission = null;
  mm.beacon = null;
}

// === 3D RENDERING FOR ARMY TANKS, HUMVEES, APACHE GUNSHIPS & HULKBUSTER BOSS ===
export function renderMilitaryUnit(renderer, e, timeSec) {
  if (e.defeated) return;
  const prim = renderer.primitives;
  const flash = e.hitFlash > 0;
  const OLIVE = flash ? [1.0, 0.85, 0.55, 1] : [0.30, 0.36, 0.24, 1];
  const DARK = [0.14, 0.16, 0.15, 1];

  const base = m4Create();
  m4Translate(base, e.pos.x, e.pos.y, e.pos.z);
  m4RotateY(base, e.yaw);

  const draw = (parent, mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, col, em = 0) => {
    const m = m4Create();
    m4Copy(m, parent);
    if (tx || ty || tz) m4Translate(m, tx, ty, tz);
    if (ry) m4RotateY(m, ry);
    if (rx) m4RotateX(m, rx);
    if (rz) m4RotateZ(m, rz);
    m4Scale(m, sx, sy, sz);
    renderer.drawMesh(mesh, m, { texId: TEX.WHITE, tint: col, emissive: em, rim: 0.45 });
  };

  if (e.kind === 'humvee') {
    draw(base, prim.box, 0, 0.95, 0, 0, 0, 0, 2.3, 0.95, 4.4, OLIVE);
    draw(base, prim.box, 0, 1.65, -0.2, 0, 0, 0, 2.0, 0.72, 2.2, [0.22, 0.28, 0.20, 1]);
    draw(base, prim.cyl, 0, 2.15, 0.2, Math.PI * 0.5, 0, 0, 0.18, 1.3, 0.18, DARK);
    for (const wx of [-1.15, 1.15]) {
      for (const wz of [-1.35, 1.35]) draw(base, prim.cyl, wx, 0.48, wz, 0, 0, Math.PI * 0.5, 0.92, 0.34, 0.92, DARK);
    }
  } else if (e.kind === 'tank') {
    // M1 Abrams Heavy Tank with independently rotating turret!
    draw(base, prim.box, 0, 0.85, 0, 0, 0, 0, 3.2, 1.15, 5.6, OLIVE);
    draw(base, prim.box, -1.55, 0.52, 0, 0, 0, 0, 0.55, 0.88, 5.4, DARK);
    draw(base, prim.box,  1.55, 0.52, 0, 0, 0, 0, 0.55, 0.88, 5.4, DARK);
    const tur = m4Create();
    m4Translate(tur, e.pos.x, e.pos.y + 1.68, e.pos.z);
    m4RotateY(tur, e.turretYaw);
    draw(tur, prim.box, 0, 0, -0.2, 0, 0, 0, 2.3, 0.88, 2.9, OLIVE);
    draw(tur, prim.cyl, 0, 0.08, 2.7, Math.PI * 0.5, 0, 0, 0.24, 3.8, 0.24, [0.22, 0.25, 0.20, 1]);
  } else if (e.kind === 'chopper') {
    // Apache Attack Gunship with spinning main & tail rotors + missile pods!
    draw(base, prim.box, 0, 0, 0.2, 0.14, 0, 0, 1.8, 1.45, 5.6, OLIVE);
    draw(base, prim.box, 0, 0.2, -4.4, 0, 0, 0, 0.55, 0.65, 4.4, OLIVE);
    draw(base, prim.box, 0, 0.1, 0.4, 0, 0, 0, 4.6, 0.22, 1.1, DARK); // Missile stub wings
    draw(base, prim.cyl, -2.1, -0.1, 0.6, Math.PI * 0.5, 0, 0, 0.55, 1.4, 0.55, [0.78, 0.22, 0.16, 1]);
    draw(base, prim.cyl,  2.1, -0.1, 0.6, Math.PI * 0.5, 0, 0, 0.55, 1.4, 0.55, [0.78, 0.22, 0.16, 1]);
    draw(base, prim.sphere, 0, 0.25, 2.4, 0, 0, 0, 1.4, 1.0, 1.8, [0.18, 0.34, 0.46, 1], 0.25); // Canopy
    // Spinning 4-blade main rotor + tail rotor!
    draw(base, prim.box, 0, 1.25, 0.2, 0, e.rotorSpin, 0, 9.6, 0.08, 0.38, [0.15, 0.16, 0.18, 1]);
    draw(base, prim.box, 0, 1.25, 0.2, 0, e.rotorSpin + Math.PI * 0.5, 0, 9.6, 0.08, 0.38, [0.15, 0.16, 0.18, 1]);
    draw(base, prim.box, 0.4, 0.4, -6.5, e.rotorSpin * 1.4, 0, 0, 0.08, 1.9, 0.22, DARK);
  } else if (e.kind === 'savage_hulk') {
    // Towering 3.6m RAMPAGING SAVAGE HULK BOSS (for Iron Man Mode showdown!)
    const GREEN = flash ? [0.82, 1.0, 0.65, 1] : [0.22, 0.66, 0.20, 1];
    const DARKG = [0.14, 0.46, 0.14, 1];
    const PURPLE = [0.42, 0.20, 0.58, 1];
    const stride = Math.sin(e.animPhase) * 0.55;
    for (const s of [-1, 1]) {
      draw(base, prim.cyl, s * 0.48, 0.95, s * stride * 0.35, stride * s, 0, 0, 0.56, 1.55, 0.56, PURPLE);
      draw(base, prim.box, s * 0.48, 0.22, s * stride * 0.35 + 0.16, 0, 0, 0, 0.58, 0.36, 0.86, DARKG);
    }
    draw(base, prim.box, 0, 1.48, 0, 0, 0, 0, 1.25, 0.62, 0.78, PURPLE);
    draw(base, prim.box, 0, 2.38, 0.08, 0.12, 0, 0, 1.92, 1.22, 1.05, GREEN);
    draw(base, prim.sphere, -1.05, 2.75, 0, 0, 0, 0, 0.85, 0.82, 0.85, GREEN);
    draw(base, prim.sphere,  1.05, 2.75, 0, 0, 0, 0, 0.85, 0.82, 0.85, GREEN);
    draw(base, prim.box, 0, 3.25, 0.24, 0, 0, 0, 0.68, 0.68, 0.66, GREEN);
    draw(base, prim.box, 0, 3.55, 0.18, 0, 0, 0, 0.74, 0.26, 0.72, [0.06, 0.08, 0.07, 1]);
    draw(base, prim.box, -0.16, 3.30, 0.58, 0, 0, -0.18, 0.18, 0.08, 0.06, [0.76, 1.0, 0.42, 1], 1.0);
    draw(base, prim.box,  0.16, 3.30, 0.58, 0, 0,  0.18, 0.18, 0.08, 0.06, [0.76, 1.0, 0.42, 1], 1.0);
    for (const s of [-1, 1]) {
      const armAng = -0.35 + Math.sin(e.animPhase + (s < 0 ? Math.PI : 0)) * 0.75;
      draw(base, prim.cyl, s * 1.24, 2.15, 0.12, armAng, 0, s * 0.2, 0.56, 1.35, 0.56, GREEN);
      draw(base, prim.box, s * 1.34, 1.32, 0.34, armAng * 0.5, 0, 0, 0.72, 0.68, 0.76, DARKG);
    }
  } else if (e.isBoss) {
    // 4.4m IRON GUARDIAN MK-IV HULKBUSTER TITAN MECH!
    const RED = flash ? [1.0, 0.92, 0.65, 1] : [0.78, 0.12, 0.14, 1];
    const GOLD = [0.96, 0.78, 0.22, 1];
    const ARC = [0.36, 0.94, 1.0, 1];
    const stride = Math.sin(e.animPhase) * 0.55;

    // Armored piston legs
    for (const s of [-1, 1]) {
      draw(base, prim.box, s * 0.62, 0.95, s * stride * 0.4, stride * s, 0, 0, 0.68, 1.75, 0.76, RED);
      draw(base, prim.box, s * 0.62, 0.25, s * stride * 0.4 + 0.18, 0, 0, 0, 0.78, 0.42, 1.12, GOLD);
    }
    // Massive Hulkbuster dome chest + glowing Arc Reactor core!
    draw(base, prim.box, 0, 2.55, 0, 0, 0, 0, 2.15, 1.85, 1.42, RED);
    draw(base, prim.sphere, 0, 2.65, 0.72, 0, 0, 0, 0.62, 0.62, 0.22, ARC, 1.0);
    draw(base, prim.sphere, -1.25, 3.25, 0, 0, 0, 0, 1.05, 0.95, 1.05, GOLD);
    draw(base, prim.sphere,  1.25, 3.25, 0, 0, 0, 0, 1.05, 0.95, 1.05, GOLD);
    // Iconic domed Hulkbuster helmet + glowing visor slit!
    draw(base, prim.sphere, 0, 3.72, 0.12, 0, 0, 0, 1.08, 0.95, 1.05, RED);
    draw(base, prim.box, 0, 3.72, 0.62, 0, 0, 0, 0.58, 0.34, 0.12, GOLD);
    draw(base, prim.box, -0.14, 3.76, 0.69, 0, 0, 0, 0.18, 0.08, 0.05, ARC, 1.0);
    draw(base, prim.box,  0.14, 3.76, 0.69, 0, 0, 0, 0.18, 0.08, 0.05, ARC, 1.0);
    // Giant hydraulic rocket-punch arms!
    for (const s of [-1, 1]) {
      const armAng = -0.35 + Math.sin(e.animPhase + (s < 0 ? Math.PI : 0)) * 0.65;
      draw(base, prim.cyl, s * 1.48, 2.45, 0.1, armAng, 0, s * 0.15, 0.64, 1.4, 0.64, RED);
      draw(base, prim.box, s * 1.56, 1.48, 0.32, armAng * 0.5, 0, 0, 0.78, 0.85, 0.86, GOLD);
      draw(base, prim.sphere, s * 1.56, 1.12, 0.55, 0, 0, 0, 0.36, 0.36, 0.36, ARC, 0.9);
    }
  }
}
