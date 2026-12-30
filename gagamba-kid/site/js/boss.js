// "EL BERDUGO — IRON-FIST SYMBIOTE" (Strongman Duterte-Venom PS2 Boss Villain!)
// Towering 2.6m hulking symbiote powerhouse with shredded strongman polo-barong sleeves & collar,
// silver-streaked hair melting into writhing black dorsal tendrils, fanged grin, glowing Iron-Fist crest,
// and full multi-phase PS2 fist-fight brawler AI (Haymaker Combos, Ground Slam Shockwave,
// Symbiote Bull-Charge, and Web-Breakable Iron Guard!).

import {
  clamp, m4Copy, m4Create, m4RotateX, m4RotateY, m4RotateZ, m4Scale, m4Translate,
} from './math.js';
import { TEX } from './textures.js';

export const BOSS_TAUNTS = {
  intro: 'EL BERDUGO: "Hoy, bata!! My IRON FIST rules New Manila! Come down here and fight!"',
  guard: 'EL BERDUGO: "HAHAHA! Weak punches, kid! Shoot webs at my eyes if you dare!"',
  webBlind: 'EL BERDUGO: "AAARGH!! MY EYES!! GET THIS WEB OFF MY FACE!!"',
  phase2: 'EL BERDUGO: "ENOUGH GAMES!! FEEL THE FULL WRATH OF THE IRON-FIST SYMBIOTE!!"',
  slam: 'EL BERDUGO: "IRON FIST — GROUND CRUSHER!!"',
  defeated: 'EL BERDUGO: "Imposible... beaten by a little barangay kid...!"',
};

export function createElBerdugoBoss(x = 0, z = -8) {
  return {
    id: 999,
    isBoss: true,
    name: 'EL BERDUGO — IRON-FIST SYMBIOTE',
    kind: 'boss',
    pos: { x, y: 0, z },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    hp: 360,
    maxHp: 360,
    phase: 1,
    state: 'chase', // 'chase' | 'windup_punch' | 'punch' | 'windup_slam' | 'slam_air' | 'charge_windup' | 'charge' | 'guard' | 'stunned' | 'defeated'
    stateTimer: 0,
    attackCooldown: 1.6,
    guardTimer: 0,
    webbed: 0,
    stunTimer: 0,
    hitFlash: 0,
    defeated: false,
    slamShockwave: null, // { x, z, r, maxR, hitPlayer }
    animPhase: 0,
  };
}

export function updateElBerdugoBoss(boss, player, city, dt, emitEvent) {
  if (boss.defeated) return;
  boss.animPhase += dt * (boss.phase === 2 ? 7.2 : 5.2);
  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);

  if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.5) {
    boss.phase = 2;
    boss.state = 'windup_slam';
    boss.stateTimer = 0.65;
    emitEvent('boss_phase2', { text: BOSS_TAUNTS.phase2, x: boss.pos.x, y: 1.6, z: boss.pos.z });
  }

  if (boss.slamShockwave) {
    const sw = boss.slamShockwave;
    sw.r += dt * (boss.phase === 2 ? 22 : 17);
    const dPlayer = Math.hypot(player.pos.x - sw.x, player.pos.z - sw.z);
    if (!sw.hitPlayer && Math.abs(dPlayer - sw.r) < 1.9 && player.pos.y < 1.8 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
      sw.hitPlayer = true;
      player.hp = Math.max(10, player.hp - 16);
      player.hurtCooldown = 0.9;
      player.vel.y = 10;
      const dx = (player.pos.x - sw.x) / (dPlayer || 1);
      const dz = (player.pos.z - sw.z) / (dPlayer || 1);
      player.vel.x = dx * 13;
      player.vel.z = dz * 13;
      player.mode = 'air';
      emitEvent('player_hurt');
    }
    if (sw.r >= sw.maxR) boss.slamShockwave = null;
  }

  const dx = player.pos.x - boss.pos.x;
  const dz = player.pos.z - boss.pos.z;
  const dist = Math.hypot(dx, dz) || 1;
  const dirX = dx / dist;
  const dirZ = dz / dist;

  if (boss.stunTimer > 0) {
    boss.stunTimer -= dt;
    boss.state = 'stunned';
    boss.vel.x *= Math.exp(-6 * dt);
    boss.vel.z *= Math.exp(-6 * dt);
    if (boss.stunTimer <= 0) {
      boss.webbed = 0;
      boss.state = 'chase';
      boss.attackCooldown = 0.8;
    }
  } else if (boss.state === 'chase') {
    boss.yaw = Math.atan2(dirX, dirZ);
    if (boss.attackCooldown > 0) boss.attackCooldown -= dt;

    const moveSpd = boss.phase === 2 ? 8.6 : 6.6;
    if (dist > 3.1) {
      boss.vel.x = dirX * moveSpd;
      boss.vel.z = dirZ * moveSpd;
    } else {
      boss.vel.x *= 0.8;
      boss.vel.z *= 0.8;
    }

    if (boss.attackCooldown <= 0) {
      if (dist <= 4.4) {
        boss.state = 'windup_punch';
        boss.stateTimer = boss.phase === 2 ? 0.56 : 0.72;
        player.tingleTimer = Math.max(player.tingleTimer, boss.stateTimer);
        emitEvent('tingle');
      } else if (dist <= 15.5) {
        if (Math.floor(boss.animPhase) % 2 === 0) {
          boss.state = 'windup_slam';
          boss.stateTimer = 0.65;
          player.tingleTimer = Math.max(player.tingleTimer, 0.65);
          emitEvent('boss_taunt', { text: BOSS_TAUNTS.slam });
        } else {
          boss.state = 'charge_windup';
          boss.stateTimer = 0.6;
          player.tingleTimer = Math.max(player.tingleTimer, 0.6);
          emitEvent('tingle');
        }
      }
    }
  } else if (boss.state === 'windup_punch') {
    boss.yaw = Math.atan2(dirX, dirZ);
    boss.vel.x *= 0.85; boss.vel.z *= 0.85;
    boss.stateTimer -= dt;
    player.tingleTimer = Math.max(player.tingleTimer, 0.15);
    if (boss.stateTimer <= 0) {
      boss.state = 'punch';
      boss.stateTimer = 0.28;
      boss.vel.x = dirX * 14;
      boss.vel.z = dirZ * 14;
      if (dist < 4.5 && player.pos.y < 2.6 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
        player.hp = Math.max(10, player.hp - (boss.phase === 2 ? 18 : 14));
        player.hurtCooldown = 0.9;
        player.vel.x = dirX * 16;
        player.vel.z = dirZ * 16;
        player.vel.y = 8;
        player.mode = 'air';
        emitEvent('player_hurt');
      }
    }
  } else if (boss.state === 'punch') {
    boss.stateTimer -= dt;
    boss.vel.x *= Math.exp(-7 * dt);
    boss.vel.z *= Math.exp(-7 * dt);
    if (boss.stateTimer <= 0) {
      if (boss.phase === 2 && Math.sin(boss.animPhase * 3) > 0.35) {
        boss.state = 'guard';
        boss.stateTimer = 2.1;
        emitEvent('boss_taunt', { text: BOSS_TAUNTS.guard });
      } else {
        boss.state = 'chase';
        boss.attackCooldown = boss.phase === 2 ? 1.05 : 1.45;
      }
    }
  } else if (boss.state === 'windup_slam') {
    boss.vel.x = 0; boss.vel.z = 0;
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'slam_air';
      boss.vel.y = 14.5;
      boss.vel.x = dirX * Math.min(dist * 1.1, 11);
      boss.vel.z = dirZ * Math.min(dist * 1.1, 11);
    }
  } else if (boss.state === 'slam_air') {
    boss.vel.y -= 34 * dt;
    if (boss.pos.y <= 0.05 && boss.vel.y < 0) {
      boss.pos.y = 0;
      boss.vel.x = boss.vel.y = boss.vel.z = 0;
      boss.slamShockwave = { x: boss.pos.x, z: boss.pos.z, r: 1.5, maxR: 17.5, hitPlayer: false };
      emitEvent('boss_slam', { x: boss.pos.x, y: 0.3, z: boss.pos.z });
      boss.state = 'chase';
      boss.attackCooldown = boss.phase === 2 ? 1.3 : 1.8;
    }
  } else if (boss.state === 'charge_windup') {
    boss.yaw = Math.atan2(dirX, dirZ);
    boss.vel.x = 0; boss.vel.z = 0;
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'charge';
      boss.stateTimer = 0.85;
      boss.vel.x = Math.sin(boss.yaw) * (boss.phase === 2 ? 24 : 19);
      boss.vel.z = Math.cos(boss.yaw) * (boss.phase === 2 ? 24 : 19);
    }
  } else if (boss.state === 'charge') {
    boss.stateTimer -= dt;
    if (dist < 2.6 && player.pos.y < 2.6 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
      player.hp = Math.max(10, player.hp - 18);
      player.hurtCooldown = 0.95;
      player.vel.x = Math.sin(boss.yaw) * 19;
      player.vel.z = Math.cos(boss.yaw) * 19;
      player.vel.y = 9.5;
      player.mode = 'air';
      emitEvent('player_hurt');
      boss.stateTimer = 0;
    }
    const hitBuilding = city.buildings.some((b) =>
      boss.pos.x > b.minX - 1.2 && boss.pos.x < b.maxX + 1.2 && boss.pos.z > b.minZ - 1.2 && boss.pos.z < b.maxZ + 1.2,
    );
    if (hitBuilding) {
      boss.stunTimer = 2.4;
      boss.vel.x = -boss.vel.x * 0.25;
      boss.vel.z = -boss.vel.z * 0.25;
      emitEvent('boss_slam', { x: boss.pos.x, y: 1.2, z: boss.pos.z });
    } else if (boss.stateTimer <= 0) {
      boss.state = 'chase';
      boss.attackCooldown = 1.4;
    }
  } else if (boss.state === 'guard') {
    boss.yaw = Math.atan2(dirX, dirZ);
    boss.vel.x *= 0.8; boss.vel.z *= 0.8;
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      boss.state = 'chase';
      boss.attackCooldown = 1.0;
    }
  }

  boss.pos.x = clamp(boss.pos.x + boss.vel.x * dt, -25, 25);
  boss.pos.z = clamp(boss.pos.z + boss.vel.z * dt, -25, 25);
  if (boss.state !== 'slam_air') {
    boss.vel.y -= 26 * dt;
    boss.pos.y = Math.max(0, boss.pos.y + boss.vel.y * dt);
    if (boss.pos.y === 0) boss.vel.y = 0;
  } else {
    boss.pos.y = Math.max(0, boss.pos.y + boss.vel.y * dt);
  }
}

export function applyBossDamage(boss, dmg, fromWeb = false, emitEvent = () => {}) {
  if (boss.defeated) return false;
  if (fromWeb) {
    boss.webbed += 1;
    boss.hp = Math.max(0, boss.hp - dmg);
    boss.hitFlash = 0.2;
    if (boss.state === 'guard' || boss.webbed >= 2) {
      boss.stunTimer = 2.6;
      boss.state = 'stunned';
      boss.webbed = 2;
      emitEvent('boss_taunt', { text: BOSS_TAUNTS.webBlind });
    }
  } else {
    const actual = boss.state === 'guard' ? Math.round(dmg * 0.22) : (boss.stunTimer > 0 ? Math.round(dmg * 1.45) : dmg);
    boss.hp = Math.max(0, boss.hp - actual);
    boss.hitFlash = 0.18;
    if (boss.state === 'guard') {
      emitEvent('boss_taunt', { text: BOSS_TAUNTS.guard });
    }
  }
  if (boss.hp <= 0) {
    boss.defeated = true;
    boss.state = 'defeated';
    emitEvent('boss_defeated', { text: BOSS_TAUNTS.defeated, x: boss.pos.x, y: 1.5, z: boss.pos.z });
    return true;
  }
  return false;
}

export function renderElBerdugoBoss(renderer, boss, timeSec) {
  const prim = renderer.primitives;
  const isPhase2 = boss.phase === 2;
  const enragedPulse = isPhase2 ? (0.5 + 0.5 * Math.sin(timeSec * 10)) : 0;

  const SYMBIOTE = boss.hitFlash > 0 ? [0.45, 0.25, 0.35, 1] : [0.06, 0.06, 0.09, 1];
  const VEIN_RED = [0.95, 0.14, 0.18, 1];
  const CREST_WHITE = [0.96, 0.98, 1.0, 1];
  const POLO_TORN = [0.84, 0.87, 0.92, 1];
  const POLO_CHECK = [0.22, 0.38, 0.62, 1];
  const HAIR_SILVER = [0.68, 0.70, 0.75, 1];
  const FANG_WHITE = [0.98, 0.97, 0.94, 1];
  const TONGUE_RED = [0.88, 0.14, 0.22, 1];

  const root = m4Create();
  m4Translate(root, boss.pos.x, boss.pos.y, boss.pos.z);
  m4RotateY(root, boss.yaw);
  if (boss.defeated) {
    m4RotateX(root, Math.PI * 0.45);
    m4Translate(root, 0, -0.6, 0.8);
  }

  const bounce = boss.state === 'chase' ? Math.abs(Math.sin(boss.animPhase)) * 0.12 : 0;
  m4Translate(root, 0, 1.18 + bounce, 0);
  if (boss.state === 'charge') m4RotateX(root, 0.42);
  else if (boss.state === 'stunned') m4RotateZ(root, Math.sin(timeSec * 12) * 0.16);
  else if (boss.state === 'windup_punch') m4RotateY(root, -0.55);
  else if (boss.state === 'punch') m4RotateY(root, 0.65);

  const part = (parent, mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, color, emissive = 0, rim = 0.52) => {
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

  part(root, prim.box, 0, -0.08, 0, 0, 0, 0, 0.68, 0.34, 0.46, [0.10, 0.11, 0.15, 1]);
  for (const s of [-1, 1]) {
    const legSwing = boss.state === 'chase' || boss.state === 'charge'
      ? Math.sin(boss.animPhase + (s > 0 ? Math.PI : 0)) * 0.68
      : 0;
    const hip = m4Create();
    m4Copy(hip, root);
    m4Translate(hip, s * 0.24, -0.22, 0);
    m4RotateX(hip, legSwing);
    part(hip, prim.cyl, 0, -0.26, 0, 0, 0, 0, 0.32, 0.54, 0.32, SYMBIOTE);
    part(hip, prim.cyl, 0, -0.72, 0.04, 0.12, 0, 0, 0.26, 0.50, 0.28, SYMBIOTE);
    part(hip, prim.box, 0, -0.96, 0.12, 0, 0, 0, 0.28, 0.18, 0.44, SYMBIOTE);
  }

  const chest = m4Create();
  m4Copy(chest, root);
  m4Translate(chest, 0, 0.48, 0);
  part(chest, prim.box, 0, 0.06, 0, 0, 0, 0, 1.08, 0.86, 0.62, SYMBIOTE);
  part(chest, prim.sphere, -0.56, 0.34, 0, 0, 0, 0, 0.48, 0.44, 0.48, SYMBIOTE);
  part(chest, prim.sphere,  0.56, 0.34, 0, 0, 0, 0, 0.48, 0.44, 0.48, SYMBIOTE);

  part(chest, prim.box, -0.32, 0.46, 0.22, 0.2, 0.25, -0.35, 0.38, 0.14, 0.28, POLO_TORN, 0, 0.3);
  part(chest, prim.box,  0.32, 0.46, 0.22, 0.2, -0.25, 0.35, 0.38, 0.14, 0.28, POLO_TORN, 0, 0.3);
  part(chest, prim.box, 0, 0.44, -0.24, -0.15, 0, 0, 0.62, 0.16, 0.22, POLO_CHECK, 0, 0.3);

  part(chest, prim.box, 0, 0.10, 0.325, 0, 0, 0, 0.28, 0.34, 0.04, CREST_WHITE, 0.55);
  part(chest, prim.box, 0, 0.14, 0.33, 0, 0, 0.55, 0.72, 0.07, 0.04, CREST_WHITE, 0.55);
  part(chest, prim.box, 0, 0.14, 0.33, 0, 0, -0.55, 0.72, 0.07, 0.04, CREST_WHITE, 0.55);
  part(chest, prim.box, 0, 0.12, -0.325, 0, 0, 0.55, 0.72, 0.07, 0.04, CREST_WHITE, 0.45);
  part(chest, prim.box, 0, 0.12, -0.325, 0, 0, -0.55, 0.72, 0.07, 0.04, CREST_WHITE, 0.45);

  if (isPhase2) {
    part(chest, prim.box, -0.35, 0.06, 0.32, 0, 0, 0.3, 0.06, 0.62, 0.03, VEIN_RED, 0.6 + enragedPulse * 0.5);
    part(chest, prim.box,  0.35, 0.06, 0.32, 0, 0, -0.3, 0.06, 0.62, 0.03, VEIN_RED, 0.6 + enragedPulse * 0.5);
  }

  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1;
    const tier = i % 3;
    const wave = Math.sin(timeSec * 6.5 + i * 1.4);
    const tend = m4Create();
    m4Copy(tend, chest);
    m4Translate(tend, side * (0.34 + tier * 0.12), 0.34 - tier * 0.16, -0.26);
    m4RotateX(tend, -0.75 + wave * 0.35);
    m4RotateZ(tend, side * (0.65 + tier * 0.25 + wave * 0.22));
    part(tend, prim.cone, 0, 0.52, 0, 0, 0, 0, 0.15, 1.05, 0.15, isPhase2 ? [0.16, 0.04, 0.07, 1] : SYMBIOTE, isPhase2 ? 0.2 : 0);
  }

  const head = m4Create();
  m4Copy(head, chest);
  m4Translate(head, 0, 0.66, 0.12);
  part(head, prim.sphere, 0, 0.12, 0, 0, 0, 0, 0.52, 0.54, 0.54, SYMBIOTE);
  part(head, prim.box, 0, -0.06, 0.12, 0, 0, 0, 0.44, 0.22, 0.36, SYMBIOTE);
  part(head, prim.box, 0, -0.02, 0.29, 0, 0, 0, 0.34, 0.08, 0.06, FANG_WHITE, 0.35);
  part(head, prim.box, 0, -0.10, 0.34, 0.55, 0, Math.sin(timeSec * 8) * 0.2, 0.12, 0.07, 0.28, TONGUE_RED, 0.3);
  part(head, prim.box, 0, 0.32, -0.04, -0.25, 0, 0, 0.46, 0.16, 0.48, HAIR_SILVER, 0.1);
  const eyeCol = isPhase2 ? [1.0, 0.92, 0.65, 1] : CREST_WHITE;
  part(head, prim.box, -0.14, 0.16, 0.25, 0, -0.2, -0.32, 0.22, 0.11, 0.06, eyeCol, 0.85);
  part(head, prim.box,  0.14, 0.16, 0.25, 0,  0.2,  0.32, 0.22, 0.11, 0.06, eyeCol, 0.85);
  if (boss.webbed >= 2) {
    part(head, prim.sphere, 0, 0.15, 0.22, 0, 0, 0, 0.46, 0.28, 0.26, CREST_WHITE, 0.3);
  }

  for (const s of [-1, 1]) {
    const sh = m4Create();
    m4Copy(sh, chest);
    m4Translate(sh, s * 0.68, 0.24, 0);

    let rx = -0.3, rz = s * 0.25, ex = -0.65;
    if (boss.state === 'windup_punch' && s === 1) {
      rx = -2.6; rz = 0.55; ex = -0.4;
    } else if (boss.state === 'punch' && s === 1) {
      rx = -1.55; rz = -0.18; ex = -0.05;
    } else if (boss.state === 'windup_slam' || boss.state === 'slam_air') {
      rx = -2.85; rz = s * 0.28; ex = -0.2;
    } else if (boss.state === 'guard') {
      rx = -1.45; rz = -s * 0.62; ex = -1.1;
    } else if (boss.state === 'stunned') {
      rx = -1.9 + Math.sin(timeSec * 15 + s) * 0.3; rz = s * 0.45; ex = -1.3;
    } else {
      rx = -0.4 + Math.sin(boss.animPhase + (s < 0 ? Math.PI : 0)) * 0.65;
    }

    m4RotateX(sh, rx);
    m4RotateZ(sh, rz);
    part(sh, prim.cyl, 0, -0.16, 0, 0, 0, 0, 0.34, 0.26, 0.34, POLO_CHECK, 0, 0.3);
    part(sh, prim.cyl, 0, -0.38, 0, 0, 0, 0, 0.28, 0.44, 0.28, SYMBIOTE);

    const elb = m4Create();
    m4Copy(elb, sh);
    m4Translate(elb, 0, -0.56, 0);
    m4RotateX(elb, ex);
    part(elb, prim.cyl, 0, -0.28, 0, 0, 0, 0, 0.30, 0.56, 0.30, SYMBIOTE);
    const fistGlow = (boss.state === 'windup_punch' || boss.state === 'windup_slam' || boss.state === 'punch') ? 0.9 : (isPhase2 ? 0.35 : 0);
    const fistCol = fistGlow > 0.5 ? VEIN_RED : SYMBIOTE;
    part(elb, prim.box, 0, -0.62, 0.04, 0, 0, 0, 0.44, 0.40, 0.44, fistCol, fistGlow);
  }

  if (boss.slamShockwave) {
    const sw = boss.slamShockwave;
    const swM = m4Create();
    m4Translate(swM, sw.x, 0.38, sw.z);
    m4RotateX(swM, Math.PI * 0.5);
    m4Scale(swM, sw.r, sw.r, 0.9);
    const alpha = clamp(1 - sw.r / sw.maxR, 0.15, 0.92);
    renderer.drawUnlit(prim.ring, swM, [1.0, 0.18, 0.22, alpha], { additive: true, cull: false });
  }
}
