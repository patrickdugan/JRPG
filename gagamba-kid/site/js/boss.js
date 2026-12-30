// "EL BERDUGO — IRON-FIST SYMBIOTE" (Strongman Duterte-Venom PS2 Boss Villain!)
// Full city-roaming predator boss:
// - Climbs vertical skyscraper facades upright & swings across avenues on black/crimson symbiote tendrils!
// - Predates on street NPCs to heal & gain TEMPORARY SYMBIOTE INVINCIBILITY while relentlessly chasing Toto!
// - Counterplay: Pull chase distance UP ON ROOFTOPS (y >= 10m, dist >= 14m) away from street NPCs
//   to rapidly burn out his invincibility shield and shatter his armor for full fist-fight combo damage!

import {
  clamp, m4Copy, m4Create, m4FromSegment, m4RotateX, m4RotateY, m4RotateZ, m4Scale, m4Translate, v3Dist,
} from './math.js';
import { CITY_HALF, findBestSwingAnchor, getSurfaceBelow } from './city.js';
import { TEX } from './textures.js';

export const BOSS_TAUNTS = {
  rumor: 'KALYE NEWS: "Giant black shadow spotted climbing Makati towers — witnesses heard him barking about an \'IRON FIST\'..."',
  prowl: 'PANIC ON AVENUE: "TULONG!! A hulking black monster in a torn polo is hunting people in the streets!!"',
  intro: 'EL BERDUGO: "Hoy, bata!! Swing all you want — MY IRON FIST will hunt you across every rooftop in New Manila!"',
  predate: 'EL BERDUGO: "COME HERE!! YOUR ENERGY FEEDS THE IRON FIST!! HAHAHAHA!!"',
  invincibleHit: 'EL BERDUGO: "HAHAHA!! INVINCIBLE! Your little punches bounce right off me — try running to the rooftops!"',
  shieldDrain: 'TIP: Keep chase distance UP ON ROOFTOPS away from civilians to burn out his invincibility shield!',
  shieldBreak: 'EL BERDUGO: "ARGH!! NO CIVILIANS UP HERE — MY ARMOR IS CRACKING!!"',
  guard: 'EL BERDUGO: "Weak punches, kid! Shoot webs at my eyes if you dare!"',
  webBlind: 'EL BERDUGO: "AAARGH!! MY EYES!! GET THIS WEB OFF MY FACE!!"',
  phase2: 'EL BERDUGO: "ENOUGH GAMES!! FEEL THE FULL WRATH OF THE IRON-FIST SYMBIOTE!!"',
  slam: 'EL BERDUGO: "IRON FIST — GROUND CRUSHER!!"',
  retreatFeed: 'EL BERDUGO: "Tch! Going back down to the streets to feed!!"',
  defeated: 'EL BERDUGO: "Imposible... outsmarted on the rooftops by a little barangay kid...!"',
};

export function createElBerdugoBoss(x = 110, y = 0, z = -110) {
  return {
    id: 999,
    isBoss: true,
    name: 'EL BERDUGO — IRON-FIST SYMBIOTE',
    kind: 'boss',
    pos: { x, y, z },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    hp: 360,
    maxHp: 360,
    phase: 1,

    // Traversal mode: 'ground' | 'wall_climb' | 'swing' | 'air'
    moveMode: 'ground',
    wallNormal: { x: 0, y: 0, z: 1 },
    wallBuilding: null,
    swingAnchor: null,
    swingRopeLen: 26,
    swingTimer: 0,
    swingCooldown: 0,

    // Combat & Predation State Machine:
    // 'prowl' | 'hunt_npc' | 'predating' | 'chase' | 'windup_punch' | 'punch' | 'windup_slam' | 'slam_air' | 'charge_windup' | 'charge' | 'guard' | 'stunned' | 'defeated'
    state: 'prowl',
    stateTimer: 0,
    attackCooldown: 1.5,
    preyNpc: null,
    predationCooldown: 0,

    // Temporary Invincibility from NPC Predation -> Burned away by Rooftop Chase Distance!
    invincibleTimer: 0,
    maxInvincible: 14.0,
    vulnerableTimer: 0,
    rooftopChaseActive: false, // True when player is high on rooftops pulling chase distance!
    damageSinceFeed: 0,

    webbed: 0,
    stunTimer: 0,
    hitFlash: 0,
    defeated: false,
    slamShockwave: null,
    animPhase: 0,
    climbCycle: 0,
  };
}

function findNearestAvailableNpc(city, pos, maxRange = 95) {
  let best = null;
  let bestD = maxRange;
  for (const ped of city.pedestrians) {
    if ((ped.predatedTimer || 0) > 0) continue;
    const d = Math.hypot(ped.x - pos.x, ped.z - pos.z);
    if (d < bestD) { bestD = d; best = ped; }
  }
  return best;
}

// Helper to detect building wall blocking boss horizontal movement -> latch upright to wall-climb!
function checkBossWallCollision(boss, city, targetY) {
  const rad = 0.85;
  for (const b of city.buildings) {
    const nearX = clamp(boss.pos.x, b.minX, b.maxX);
    const nearZ = clamp(boss.pos.z, b.minZ, b.maxZ);
    const dx = boss.pos.x - nearX;
    const dz = boss.pos.z - nearZ;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rad * rad) continue;

    // Land on roof if above it
    if (boss.pos.y >= b.maxY - 1.0 && boss.vel.y <= 3) {
      boss.pos.y = b.maxY;
      boss.vel.y = 0;
      boss.moveMode = 'ground';
      boss.swingAnchor = null;
      return;
    }

    if (boss.pos.y < b.maxY - 0.5) {
      const d = Math.sqrt(d2) || 1e-4;
      const nx = d2 > 1e-6 ? dx / d : 1;
      const nz = d2 > 1e-6 ? dz / d : 0;
      const wallN = Math.abs(nx) >= Math.abs(nz)
        ? { x: Math.sign(nx) || 1, y: 0, z: 0 }
        : { x: 0, y: 0, z: Math.sign(nz) || 1 };
      boss.pos.x = nearX + wallN.x * rad;
      boss.pos.z = nearZ + wallN.z * rad;

      // If chasing upward or hitting a skyscraper wall, seamlessly CLIMB straight up it!
      if (targetY > boss.pos.y + 2.5 || b.maxY > 10) {
        boss.moveMode = 'wall_climb';
        boss.wallNormal = wallN;
        boss.wallBuilding = b;
        boss.swingAnchor = null;
        boss.vel.x = 0; boss.vel.z = 0;
        boss.vel.y = 13.5;
        return;
      }
    }
  }
}

export function updateElBerdugoBoss(boss, player, city, dt, emitEvent, isShowdownActive = true) {
  if (boss.defeated) return;
  boss.animPhase += dt * (boss.phase === 2 ? 7.2 : 5.4);
  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  if (boss.swingCooldown > 0) boss.swingCooldown = Math.max(0, boss.swingCooldown - dt);
  if (boss.predationCooldown > 0) boss.predationCooldown = Math.max(0, boss.predationCooldown - dt);

  // Tick pedestrian recovery timers
  for (const ped of city.pedestrians) {
    if ((ped.predatedTimer || 0) > 0) {
      ped.predatedTimer = Math.max(0, ped.predatedTimer - dt);
    }
  }

  // Trigger Phase 2 Enrage at 50% HP!
  if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.5) {
    boss.phase = 2;
    boss.state = 'windup_slam';
    boss.stateTimer = 0.65;
    emitEvent('boss_phase2', { text: BOSS_TAUNTS.phase2, x: boss.pos.x, y: boss.pos.y + 1.6, z: boss.pos.z });
  }

  // === INVINCIBILITY SHIELD & ROOFTOP CHASE DISTANCE COUNTERPLAY ===
  const horizDist = Math.hypot(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z);
  const onRooftops = player.pos.y >= 10.0;
  const hasChaseDistance = onRooftops && horizDist >= 14.0;
  boss.rooftopChaseActive = boss.invincibleTimer > 0 && hasChaseDistance;

  if (boss.invincibleTimer > 0) {
    // Street level: invincibility barely decays (0.2x) because civilians are everywhere!
    // Rooftops + Chase Distance: burns rapidly (3.2x) as he expends biomass climbing & swinging after Toto!
    const drainRate = hasChaseDistance ? 3.2 : (onRooftops ? 1.25 : 0.22);
    boss.invincibleTimer = Math.max(0, boss.invincibleTimer - dt * drainRate);
    if (boss.invincibleTimer <= 0) {
      boss.vulnerableTimer = 14.0;
      boss.predationCooldown = 14.0;
      boss.damageSinceFeed = 0;
      emitEvent('boss_shield_break', {
        text: BOSS_TAUNTS.shieldBreak,
        x: boss.pos.x, y: boss.pos.y + 1.6, z: boss.pos.z,
      });
    }
  } else if (boss.vulnerableTimer > 0) {
    boss.vulnerableTimer = Math.max(0, boss.vulnerableTimer - dt);
  }

  // Active Ground Slam shockwave ring
  if (boss.slamShockwave) {
    const sw = boss.slamShockwave;
    sw.r += dt * (boss.phase === 2 ? 22 : 17);
    const dPlayer = Math.hypot(player.pos.x - sw.x, player.pos.z - sw.z);
    if (!sw.hitPlayer && Math.abs(dPlayer - sw.r) < 1.9 && Math.abs(player.pos.y - sw.y) < 2.2 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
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

  // === BOSS SKYSCRAPER WALL-CLIMB TRAVERSAL ===
  if (boss.moveMode === 'wall_climb' && boss.wallBuilding) {
    const b = boss.wallBuilding;
    boss.climbCycle += dt * 13;
    const climbSpd = boss.phase === 2 ? 17.5 : 14.5;
    boss.pos.y += climbSpd * dt;
    boss.yaw = Math.atan2(-boss.wallNormal.x, -boss.wallNormal.z);
    if (boss.pos.y >= b.maxY - 0.3) {
      // Vault cleanly onto the rooftop!
      boss.pos.y = b.maxY;
      boss.pos.x -= boss.wallNormal.x * 2.0;
      boss.pos.z -= boss.wallNormal.z * 2.0;
      boss.vel.y = 6.5;
      boss.moveMode = 'air';
      boss.wallBuilding = null;
    }
    return;
  }

  // === BOSS SYMBIOTE TENDRIL WEB-SWINGING TRAVERSAL ===
  if (boss.moveMode === 'swing' && boss.swingAnchor) {
    boss.swingTimer += dt;
    const target = boss.state === 'hunt_npc' && boss.preyNpc
      ? { x: boss.preyNpc.x, y: 0, z: boss.preyNpc.z }
      : player.pos;
    const toTx = target.x - boss.pos.x;
    const toTz = target.z - boss.pos.z;
    const tl = Math.hypot(toTx, toTz) || 1;
    boss.vel.y -= 28 * dt;
    boss.vel.x += (toTx / tl) * 24 * dt;
    boss.vel.z += (toTz / tl) * 24 * dt;
    boss.pos.x += boss.vel.x * dt;
    boss.pos.y += boss.vel.y * dt;
    boss.pos.z += boss.vel.z * dt;

    // Elastic tendril rope constraint
    const rx = boss.pos.x - boss.swingAnchor.x;
    const ry = boss.pos.y - boss.swingAnchor.y;
    const rz = boss.pos.z - boss.swingAnchor.z;
    const dist = Math.hypot(rx, ry, rz) || 1;
    if (dist > boss.swingRopeLen) {
      const nx = rx / dist, ny = ry / dist, nz = rz / dist;
      boss.pos.x = boss.swingAnchor.x + nx * boss.swingRopeLen;
      boss.pos.y = boss.swingAnchor.y + ny * boss.swingRopeLen;
      boss.pos.z = boss.swingAnchor.z + nz * boss.swingRopeLen;
      const out = boss.vel.x * nx + boss.vel.y * ny + boss.vel.z * nz;
      if (out > 0) {
        boss.vel.x -= nx * out; boss.vel.y -= ny * out; boss.vel.z -= nz * out;
      }
    }
    boss.yaw = Math.atan2(boss.vel.x, boss.vel.z);

    if (boss.swingTimer > 0.95 || dist < 6 || boss.pos.y > boss.swingAnchor.y || v3Dist(boss.pos, target) < 10) {
      boss.moveMode = 'air';
      boss.swingAnchor = null;
      boss.swingCooldown = 1.4;
      boss.vel.y = Math.max(boss.vel.y, 9.0);
    }
    checkBossWallCollision(boss, city, target.y);
    return;
  }

  // === STATE MACHINE ===
  const dx = player.pos.x - boss.pos.x;
  const dy = player.pos.y - boss.pos.y;
  const dz = player.pos.z - boss.pos.z;
  const dist = Math.hypot(dx, dz) || 1;
  const dist3 = Math.hypot(dx, dy, dz) || 1;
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
  } else if (boss.state === 'prowl') {
    // Distant skyline sighting / prowl before full showdown: climbs & tendril-swings across towers!
    const npc = findNearestAvailableNpc(city, boss.pos, 160);
    if (!isShowdownActive) {
      // Patrol dramatically across the skyline towers so player sees him climbing & swinging!
      const patrolAng = boss.animPhase * 0.08;
      const goalX = Math.cos(patrolAng) * 95;
      const goalZ = Math.sin(patrolAng) * 95;
      const gx = goalX - boss.pos.x;
      const gz = goalZ - boss.pos.z;
      const gd = Math.hypot(gx, gz) || 1;
      boss.yaw = Math.atan2(gx, gz);
      boss.vel.x = (gx / gd) * 11;
      boss.vel.z = (gz / gd) * 11;
      if (boss.swingCooldown <= 0 && gd > 22) {
        const anc = findBestSwingAnchor(city, boss.pos, { x: gx / gd, y: 0, z: gz / gd });
        if (anc) {
          boss.moveMode = 'swing';
          boss.swingAnchor = anc;
          boss.swingRopeLen = clamp(v3Dist(boss.pos, anc) * 0.9, 12, 34);
          boss.swingTimer = 0;
          boss.vel.y = Math.max(boss.vel.y, 8);
        }
      }
    } else if (npc) {
      boss.preyNpc = npc;
      boss.state = 'hunt_npc';
    } else {
      boss.state = 'chase';
    }
  } else if (boss.state === 'hunt_npc') {
    // Hunt down a street civilian to predate & activate temporary invincibility!
    if (!boss.preyNpc || (boss.preyNpc.predatedTimer || 0) > 0) {
      boss.preyNpc = findNearestAvailableNpc(city, boss.pos, 110);
    }
    if (!boss.preyNpc) {
      boss.state = 'chase';
    } else {
      const nx = boss.preyNpc.x - boss.pos.x;
      const nz = boss.preyNpc.z - boss.pos.z;
      const nd = Math.hypot(nx, nz) || 1;
      boss.yaw = Math.atan2(nx, nz);
      const huntSpd = boss.phase === 2 ? 12.5 : 10.5;
      boss.vel.x = (nx / nd) * huntSpd;
      boss.vel.z = (nz / nd) * huntSpd;

      // Swing across blocks to reach civilian faster!
      if (nd > 22 && boss.swingCooldown <= 0 && boss.pos.y > 1) {
        const anc = findBestSwingAnchor(city, boss.pos, { x: nx / nd, y: 0, z: nz / nd });
        if (anc) {
          boss.moveMode = 'swing';
          boss.swingAnchor = anc;
          boss.swingRopeLen = clamp(v3Dist(boss.pos, anc) * 0.88, 12, 34);
          boss.swingTimer = 0;
          boss.vel.y = 8.5;
        }
      }

      if (nd < 2.6 && boss.pos.y < 3.0) {
        // Grab civilian & begin symbiote predation!
        boss.state = 'predating';
        boss.stateTimer = 1.45;
        boss.vel.x = boss.vel.z = 0;
        emitEvent('boss_predate_start', {
          text: BOSS_TAUNTS.predate,
          x: boss.preyNpc.x, y: 1.2, z: boss.preyNpc.z,
        });
      }
    }
  } else if (boss.state === 'predating') {
    boss.vel.x = boss.vel.z = 0;
    boss.stateTimer -= dt;
    if (boss.stateTimer <= 0) {
      // Predation complete -> heal + activate TEMPORARY INVINCIBILITY + relentless chase!
      if (boss.preyNpc) {
        boss.preyNpc.predatedTimer = 20.0;
        boss.preyNpc = null;
      }
      boss.hp = Math.min(boss.maxHp, boss.hp + 35);
      boss.invincibleTimer = boss.maxInvincible;
      boss.vulnerableTimer = 0;
      boss.damageSinceFeed = 0;
      boss.state = 'chase';
      boss.attackCooldown = 0.9;
      emitEvent('boss_invincible', {
        text: BOSS_TAUNTS.shieldDrain,
        x: boss.pos.x, y: boss.pos.y + 1.5, z: boss.pos.z,
      });
    }
  } else if (boss.state === 'chase') {
    boss.yaw = Math.atan2(dirX, dirZ);
    if (boss.attackCooldown > 0) boss.attackCooldown -= dt;

    // If not invincible & vulnerability expired (or took heavy rooftop damage), go hunt a street NPC!
    if (boss.invincibleTimer <= 0 && boss.predationCooldown <= 0 && (boss.vulnerableTimer <= 0 || boss.damageSinceFeed >= 115)) {
      const prey = findNearestAvailableNpc(city, boss.pos, 120);
      if (prey) {
        boss.preyNpc = prey;
        boss.state = 'hunt_npc';
        emitEvent('boss_taunt', { text: BOSS_TAUNTS.retreatFeed });
      }
    }

    if (boss.state === 'chase') {
      const moveSpd = boss.invincibleTimer > 0
        ? (boss.phase === 2 ? 12.2 : 10.4) // Supercharged chase speed while invincible!
        : (boss.phase === 2 ? 9.2 : 7.4);

      if (dist > 3.0) {
        boss.vel.x = dirX * moveSpd;
        boss.vel.z = dirZ * moveSpd;
      } else {
        boss.vel.x *= 0.8;
        boss.vel.z *= 0.8;
      }

      // Swing on black symbiote tendrils across avenues & rooftops to keep up with Toto!
      if (boss.swingCooldown <= 0 && (dist > 20 || (dy > 6 && dist > 11))) {
        const anc = findBestSwingAnchor(city, boss.pos, { x: dirX, y: 0, z: dirZ });
        if (anc) {
          boss.moveMode = 'swing';
          boss.swingAnchor = anc;
          boss.swingRopeLen = clamp(v3Dist(boss.pos, anc) * 0.88, 12, 36);
          boss.swingTimer = 0;
          boss.vel.y = Math.max(boss.vel.y, dy > 5 ? 15.5 : 10.5);
          boss.vel.x = dirX * 16;
          boss.vel.z = dirZ * 16;
          emitEvent('boss_swing', { x: boss.pos.x, y: boss.pos.y + 1.8, z: boss.pos.z });
        } else if (dy > 5 && boss.pos.y <= getSurfaceBelow(city, boss.pos.x, boss.pos.z, boss.pos.y + 0.6).y + 0.2) {
          // Massive Venom leap toward Toto's rooftop!
          boss.vel.y = 22;
          boss.vel.x = dirX * 15;
          boss.vel.z = dirZ * 15;
          boss.moveMode = 'air';
          boss.swingCooldown = 1.6;
        }
      }

      if (boss.attackCooldown <= 0 && Math.abs(dy) < 3.6) {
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
      if (dist3 < 4.6 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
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
      if (boss.invincibleTimer <= 0 && boss.phase === 2 && Math.sin(boss.animPhase * 3) > 0.35) {
        boss.state = 'guard';
        boss.stateTimer = 2.0;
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
    const surf = getSurfaceBelow(city, boss.pos.x, boss.pos.z, boss.pos.y + 0.5);
    if (boss.pos.y <= surf.y + 0.15 && boss.vel.y < 0) {
      boss.pos.y = surf.y;
      boss.vel.x = boss.vel.y = boss.vel.z = 0;
      boss.slamShockwave = { x: boss.pos.x, y: surf.y, z: boss.pos.z, r: 1.5, maxR: 17.5, hitPlayer: false };
      emitEvent('boss_slam', { x: boss.pos.x, y: surf.y + 0.3, z: boss.pos.z });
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
    if (dist3 < 2.8 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
      player.hp = Math.max(10, player.hp - 18);
      player.hurtCooldown = 0.95;
      player.vel.x = Math.sin(boss.yaw) * 19;
      player.vel.z = Math.cos(boss.yaw) * 19;
      player.vel.y = 9.5;
      player.mode = 'air';
      emitEvent('player_hurt');
      boss.stateTimer = 0;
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

  // Integrate across the full New Manila open world!
  const bound = CITY_HALF - 16;
  boss.pos.x = clamp(boss.pos.x + boss.vel.x * dt, -bound, bound);
  boss.pos.z = clamp(boss.pos.z + boss.vel.z * dt, -bound, bound);

  if (boss.state !== 'slam_air') {
    boss.vel.y -= 28 * dt;
    boss.pos.y += boss.vel.y * dt;
    const surf = getSurfaceBelow(city, boss.pos.x, boss.pos.z, boss.pos.y + 0.7);
    if (boss.pos.y <= surf.y) {
      boss.pos.y = surf.y;
      boss.vel.y = 0;
      boss.moveMode = 'ground';
    } else {
      boss.moveMode = 'air';
    }
  } else {
    boss.pos.y = Math.max(0, boss.pos.y + boss.vel.y * dt);
  }

  checkBossWallCollision(boss, city, boss.state === 'hunt_npc' ? 0 : player.pos.y);
}

export function applyBossDamage(boss, dmg, fromWeb = false, emitEvent = () => {}, playerY = 0) {
  if (boss.defeated) return false;

  // TEMPORARY INVINCIBILITY FROM NPC PREDATION -> 0 DAMAGE UNTIL BURNED OFF ON ROOFTOPS!
  if (boss.invincibleTimer > 0) {
    boss.hitFlash = 0.08;
    emitEvent('boss_invincible_deflect', {
      text: BOSS_TAUNTS.invincibleHit,
      x: boss.pos.x, y: boss.pos.y + 1.5, z: boss.pos.z,
    });
    return false;
  }

  // Interrupt active NPC predation if Toto smacks him before he finishes feeding!
  if (boss.state === 'predating') {
    boss.state = 'stunned';
    boss.stunTimer = 1.4;
    boss.preyNpc = null;
  }

  const rooftopBonus = playerY >= 10.0 ? 1.35 : 1.0;

  if (fromWeb) {
    boss.webbed += 1;
    const actual = Math.round(dmg * rooftopBonus);
    boss.hp = Math.max(0, boss.hp - actual);
    boss.damageSinceFeed += actual;
    boss.hitFlash = 0.2;
    if (boss.state === 'guard' || boss.webbed >= 2) {
      boss.stunTimer = 2.6;
      boss.state = 'stunned';
      boss.webbed = 2;
      emitEvent('boss_taunt', { text: BOSS_TAUNTS.webBlind });
    }
  } else {
    const mult = boss.state === 'guard' ? 0.22 : (boss.stunTimer > 0 ? 1.45 : 1.0);
    const actual = Math.round(dmg * mult * rooftopBonus);
    boss.hp = Math.max(0, boss.hp - actual);
    boss.damageSinceFeed += actual;
    boss.hitFlash = 0.18;
    if (boss.state === 'guard') {
      emitEvent('boss_taunt', { text: BOSS_TAUNTS.guard });
    }
  }

  if (boss.hp <= 0) {
    boss.defeated = true;
    boss.state = 'defeated';
    boss.swingAnchor = null;
    emitEvent('boss_defeated', { text: BOSS_TAUNTS.defeated, x: boss.pos.x, y: boss.pos.y + 1.5, z: boss.pos.z });
    return true;
  }
  return false;
}

export function renderElBerdugoBoss(renderer, boss, timeSec) {
  const prim = renderer.primitives;
  const isPhase2 = boss.phase === 2;
  const isInvincible = boss.invincibleTimer > 0;
  const enragedPulse = 0.5 + 0.5 * Math.sin(timeSec * 11);

  const SYMBIOTE = boss.hitFlash > 0
    ? (isInvincible ? [0.98, 0.72, 0.25, 1] : [0.45, 0.25, 0.35, 1])
    : [0.06, 0.06, 0.09, 1];
  const VEIN_RED = [0.96, 0.14, 0.18, 1];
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
  } else if (boss.moveMode === 'wall_climb') {
    // Upright flat climb against vertical skyscraper!
    m4Translate(root, 0, 0, 0.32);
    m4RotateX(root, 0.18);
  }

  const bounce = boss.state === 'chase' && boss.moveMode === 'ground' ? Math.abs(Math.sin(boss.animPhase)) * 0.12 : 0;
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
    const legSwing = boss.moveMode === 'wall_climb'
      ? Math.sin(boss.climbCycle + (s > 0 ? Math.PI : 0)) * 0.72
      : (boss.state === 'chase' || boss.state === 'hunt_npc' || boss.state === 'charge'
        ? Math.sin(boss.animPhase + (s > 0 ? Math.PI : 0)) * 0.68
        : 0);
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

  if (isPhase2 || isInvincible) {
    part(chest, prim.box, -0.35, 0.06, 0.32, 0, 0, 0.3, 0.07, 0.66, 0.04, VEIN_RED, 0.65 + enragedPulse * 0.55);
    part(chest, prim.box,  0.35, 0.06, 0.32, 0, 0, -0.3, 0.07, 0.66, 0.04, VEIN_RED, 0.65 + enragedPulse * 0.55);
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
    part(tend, prim.cone, 0, 0.52, 0, 0, 0, 0, 0.15, 1.05, 0.15, (isPhase2 || isInvincible) ? [0.22, 0.04, 0.08, 1] : SYMBIOTE, isInvincible ? 0.35 : 0);
  }

  const head = m4Create();
  m4Copy(head, chest);
  m4Translate(head, 0, 0.66, 0.12);
  part(head, prim.sphere, 0, 0.12, 0, 0, 0, 0, 0.52, 0.54, 0.54, SYMBIOTE);
  part(head, prim.box, 0, -0.06, 0.12, 0, 0, 0, 0.44, 0.22, 0.36, SYMBIOTE);
  part(head, prim.box, 0, -0.02, 0.29, 0, 0, 0, 0.34, 0.08, 0.06, FANG_WHITE, 0.35);
  part(head, prim.box, 0, -0.10, 0.34, 0.55, 0, Math.sin(timeSec * 8) * 0.2, 0.12, 0.07, 0.28, TONGUE_RED, 0.3);
  part(head, prim.box, 0, 0.32, -0.04, -0.25, 0, 0, 0.46, 0.16, 0.48, HAIR_SILVER, 0.1);
  const eyeCol = isInvincible ? [1.0, 0.3, 0.25, 1] : (isPhase2 ? [1.0, 0.92, 0.65, 1] : CREST_WHITE);
  part(head, prim.box, -0.14, 0.16, 0.25, 0, -0.2, -0.32, 0.22, 0.11, 0.06, eyeCol, 0.9);
  part(head, prim.box,  0.14, 0.16, 0.25, 0,  0.2,  0.32, 0.22, 0.11, 0.06, eyeCol, 0.9);
  if (boss.webbed >= 2) {
    part(head, prim.sphere, 0, 0.15, 0.22, 0, 0, 0, 0.46, 0.28, 0.26, CREST_WHITE, 0.3);
  }

  for (const s of [-1, 1]) {
    const sh = m4Create();
    m4Copy(sh, chest);
    m4Translate(sh, s * 0.68, 0.24, 0);

    let rx = -0.3, rz = s * 0.25, ex = -0.65;
    if (boss.moveMode === 'swing' && s === 1) {
      rx = -2.85; rz = 0.2; ex = -0.1; // Gripping black symbiote tendril web!
    } else if (boss.moveMode === 'wall_climb') {
      rx = -2.1 + Math.sin(boss.climbCycle + (s < 0 ? Math.PI : 0)) * 0.7;
      rz = s * 0.42; ex = -0.7;
    } else if (boss.state === 'predating') {
      rx = -1.55; rz = -s * 0.35; ex = -0.45; // Grabbing & draining NPC!
    } else if (boss.state === 'windup_punch' && s === 1) {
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
    const fistGlow = (boss.state === 'windup_punch' || boss.state === 'windup_slam' || boss.state === 'punch' || isInvincible) ? 0.9 : (isPhase2 ? 0.35 : 0);
    const fistCol = fistGlow > 0.5 ? VEIN_RED : SYMBIOTE;
    part(elb, prim.box, 0, -0.62, 0.04, 0, 0, 0, 0.44, 0.40, 0.44, fistCol, fistGlow);
  }

  // === SYMBIOTE TENDRIL WEB LINE when El Berdugo swings across the skyline! ===
  if (boss.moveMode === 'swing' && boss.swingAnchor) {
    const handPos = { x: boss.pos.x, y: boss.pos.y + 2.4, z: boss.pos.z };
    renderer.drawUnlit(prim.cyl, m4FromSegment(handPos, boss.swingAnchor, 0.12), [0.08, 0.06, 0.11, 0.96], { depthWrite: true });
    renderer.drawUnlit(prim.cyl, m4FromSegment(handPos, boss.swingAnchor, 0.20), [0.92, 0.12, 0.18, 0.35], { additive: true });
  }

  // === CRIMSON SIPHON TENDRILS when El Berdugo predates on a Barangay NPC! ===
  if (boss.state === 'predating' && boss.preyNpc) {
    const bHand = { x: boss.pos.x, y: boss.pos.y + 1.5, z: boss.pos.z };
    const npcPt = { x: boss.preyNpc.x, y: 1.0, z: boss.preyNpc.z };
    renderer.drawUnlit(prim.cyl, m4FromSegment(bHand, npcPt, 0.16), [0.95, 0.12, 0.22, 0.85], { additive: true });
    const drainR = m4Create();
    m4Translate(drainR, boss.preyNpc.x, 0.8, boss.preyNpc.z);
    m4RotateX(drainR, Math.PI * 0.5);
    m4Scale(drainR, 1.5 + enragedPulse * 0.6, 1.5 + enragedPulse * 0.6, 0.4);
    renderer.drawUnlit(prim.ring, drainR, [1.0, 0.18, 0.24, 0.82], { additive: true, cull: false });
  }

  // === PULSING TEMPORARY INVINCIBILITY SYMBIOTE ARMOR SHELL! ===
  if (isInvincible) {
    const aura = m4Create();
    m4Translate(aura, boss.pos.x, boss.pos.y + 1.45, boss.pos.z);
    const sc = 2.6 + enragedPulse * 0.25;
    m4Scale(aura, sc, sc * 1.15, sc);
    // Turns cyan-flickering when Rooftop Chase Distance is actively draining his shield!
    const auraCol = boss.rooftopChaseActive
      ? [0.28, 0.86, 1.0, 0.28 + enragedPulse * 0.12]
      : [0.96, 0.14, 0.22, 0.30 + enragedPulse * 0.14];
    renderer.drawUnlit(prim.sphere, aura, auraCol, { additive: true });

    const ring = m4Create();
    m4Translate(ring, boss.pos.x, boss.pos.y + 0.35, boss.pos.z);
    m4RotateX(ring, Math.PI * 0.5);
    m4RotateZ(ring, timeSec * 4.0);
    m4Scale(ring, 2.2, 2.2, 0.4);
    renderer.drawUnlit(prim.ring, ring, boss.rooftopChaseActive ? [0.35, 0.92, 1.0, 0.85] : [1.0, 0.2, 0.25, 0.85], { additive: true, cull: false });
  }

  if (boss.slamShockwave) {
    const sw = boss.slamShockwave;
    const swM = m4Create();
    m4Translate(swM, sw.x, (sw.y || 0) + 0.38, sw.z);
    m4RotateX(swM, Math.PI * 0.5);
    m4Scale(swM, sw.r, sw.r, 0.9);
    const alpha = clamp(1 - sw.r / sw.maxR, 0.15, 0.92);
    renderer.drawUnlit(prim.ring, swM, [1.0, 0.18, 0.22, alpha], { additive: true, cull: false });
  }
}
