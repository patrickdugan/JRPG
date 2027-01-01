// "ANINO — THE KALYE SKINWALKER" (Shapeshifting Urban-Legend Cryptid Boss!)
// Distinct horror-action PS2 villain for New Manila:
// - Disguises itself as a regular Barangay pedestrian (copies nearby NPC shirt/skin) with eerie tells:
//   unnatural sideways head-twitches, faint phosphorescent green eyes, uncanny staring, & Gagamba-Sense tingles!
// - Counterplay: Track the imposter via Gagamba-Sense or Reflex Slo-Mo [V], then hit with a Web-Shot [K]
//   (or strike) to UNMASK & stun him! Getting too close carelessly triggers a sudden morph + Ambush Pounce!
// - True Form: Tall 3.1m antlered skull-stag cryptid that skitters straight up skyscraper walls on all fours,
//   shadow-leaps across avenues, unleashes spectral Howl Shockwaves, and in Phase 2 spawns Mimic Decoy clones
//   before shedding skin back into a fresh civilian disguise!

import {
  clamp, lerp, m4Copy, m4Create, m4FromSegment, m4RotateX, m4RotateY, m4RotateZ, m4Scale, m4Translate, v3Dist,
} from './math.js';
import { CITY_HALF, getSurfaceBelow } from './city.js';
import { TEX } from './textures.js';

export const SKINWALKER_TAUNTS = {
  whisper: 'KALYE WHISPER: "Wait... didn\'t Kuya Jun just walk past twice? His neck twisted sideways and his eyes glowed green..."',
  prowl: 'BARANGAY ALERT: "Something wearing a neighbor\'s face is stalking the avenue! Watch for twitching heads & Gagamba-Sense!"',
  mimicLure: 'STRANGER (?): "H-hoy... T-toto... c-come closer... help me... *CRACK*"',
  ambush: 'ANINO: "YOU LOOKED RIGHT THROUGH MY SKIN, LITTLE SPIDER!!"',
  unmask: 'ANINO: "*SHRIEK!!* YOUR WEBS RIPPED MY MASK!! NOW SEE WHAT WALKS NEW MANILA!!"',
  shedSkin: 'ANINO: "*HISS* WHICH NEIGHBOR AM I NOW, GAGAMBA KID?! FIND ME IN THE CROWD!!"',
  phase2: 'ANINO: "SO MANY FACES TO WEAR!! WE ARE EVERYWHERE ON THIS STREET!!"',
  howl: 'ANINO: "*BONE-CHILLING SKINWALKER HOWL!!*"',
  decoyPop: 'Toto: "A fake skin-clone!! The real Skinwalker is still twitching nearby!"',
  defeated: 'ANINO: "T-the sun... my borrowed skins are turning to ash... *FADES*"',
};

export function createSkinwalkerBoss(x = -95, y = 0, z = -78, city = null) {
  const samplePed = city && city.pedestrians.length > 0
    ? city.pedestrians[Math.floor(Math.abs(x + z)) % city.pedestrians.length]
    : null;

  return {
    id: 1001,
    isBoss: true,
    isSkinwalker: true,
    name: 'ANINO — THE KALYE SKINWALKER',
    kind: 'skinwalker',
    pos: { x, y, z },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    hp: 340,
    maxHp: 340,
    phase: 1,

    // Shapeshift form: 'disguise' | 'morphing' | 'true'
    form: 'disguise',
    morphProgress: 0, // 0 = human disguise, 1 = 3.1m true skinwalker
    morphTimer: 0,
    disguiseShirt: samplePed ? [...samplePed.shirt] : [0.92, 0.34, 0.24, 1],
    disguiseSkin: samplePed ? [...samplePed.skin] : [0.58, 0.38, 0.25, 1],
    disguiseGlitch: 0,
    exposedTimer: 0, // Bonus vulnerability window right after unmasking!
    damageSinceMorph: 0,
    shedCooldown: 0,

    // Traversal mode: 'ground' | 'wall_climb' | 'leap' | 'air'
    moveMode: 'ground',
    wallNormal: { x: 0, y: 0, z: 1 },
    wallBuilding: null,
    leapCooldown: 0,
    climbCycle: 0,

    // State Machine:
    // 'stalk_disguised' | 'morphing' | 'chase' | 'pounce_windup' | 'pounce' | 'slash_windup' | 'slash' | 'howl_windup' | 'shed_retreat' | 'stunned' | 'defeated'
    state: 'stalk_disguised',
    stateTimer: 0,
    attackCooldown: 1.4,
    whisperCooldown: 4.0,
    ambushReadyTimer: 0,
    webbed: 0,
    stunTimer: 0,
    hitFlash: 0,
    defeated: false,
    howlWave: null, // { x, y, z, r, maxR, hitPlayer }
    animPhase: 0,
    pendingDecoys: false,
    activeDecoyCount: 0,
  };
}

export function createSkinwalkerDecoy(id, x, z, shirt, skin) {
  return {
    id,
    isBoss: false,
    isSkinwalkerDecoy: true,
    kind: 'skinwalker_decoy',
    pos: { x, y: 0, z },
    vel: { x: 0, y: 0, z: 0 },
    yaw: Math.random() * Math.PI * 2,
    hp: 20,
    maxHp: 20,
    webbed: 0,
    stunTimer: 0,
    windupTimer: 0,
    attackCooldown: 1.8,
    defeated: false,
    shirt: shirt ? [...shirt] : [0.24, 0.56, 0.88, 1],
    skin: skin ? [...skin] : [0.62, 0.42, 0.28, 1],
    life: 24.0,
    glitchSeed: id * 1.73,
  };
}

function pickDisguiseAppearance(sw, city) {
  if (!city || !city.pedestrians.length) return;
  let best = city.pedestrians[0];
  let bestD = Infinity;
  for (const ped of city.pedestrians) {
    const d = Math.hypot(ped.x - sw.pos.x, ped.z - sw.pos.z);
    if (d < bestD) { bestD = d; best = ped; }
  }
  sw.disguiseShirt = [...best.shirt];
  sw.disguiseSkin = [...best.skin];
}

function checkSkinwalkerWallCollision(sw, city, targetY) {
  const rad = sw.form === 'disguise' ? 0.55 : 0.78;
  for (const b of city.buildings) {
    const nearX = clamp(sw.pos.x, b.minX, b.maxX);
    const nearZ = clamp(sw.pos.z, b.minZ, b.maxZ);
    const dx = sw.pos.x - nearX;
    const dz = sw.pos.z - nearZ;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rad * rad) continue;

    if (sw.pos.y >= b.maxY - 1.0 && sw.vel.y <= 3) {
      sw.pos.y = b.maxY;
      sw.vel.y = 0;
      sw.moveMode = 'ground';
      return;
    }

    if (sw.pos.y < b.maxY - 0.5) {
      const d = Math.sqrt(d2) || 1e-4;
      const nx = d2 > 1e-6 ? dx / d : 1;
      const nz = d2 > 1e-6 ? dz / d : 0;
      const wallN = Math.abs(nx) >= Math.abs(nz)
        ? { x: Math.sign(nx) || 1, y: 0, z: 0 }
        : { x: 0, y: 0, z: Math.sign(nz) || 1 };
      sw.pos.x = nearX + wallN.x * rad;
      sw.pos.z = nearZ + wallN.z * rad;

      // In True Form, skitters vertically up skyscrapers on all fours to stalk Toto onto roofs!
      if (sw.form === 'true' && (targetY > sw.pos.y + 2.0 || b.maxY > 10)) {
        sw.moveMode = 'wall_climb';
        sw.wallNormal = wallN;
        sw.wallBuilding = b;
        sw.vel.x = 0;
        sw.vel.z = 0;
        sw.vel.y = 16.5;
        return;
      }
      // In disguise, turn cleanly along the sidewalk instead of scaling walls
      sw.vel.x -= wallN.x * (sw.vel.x * wallN.x + sw.vel.z * wallN.z);
      sw.vel.z -= wallN.z * (sw.vel.x * wallN.x + sw.vel.z * wallN.z);
    }
  }
}

export function triggerSkinwalkerUnmask(sw, byPlayer = true, emitEvent = () => {}) {
  if (sw.defeated || sw.form === 'true') return false;
  sw.form = 'morphing';
  sw.state = 'morphing';
  sw.morphTimer = 0.78;
  sw.damageSinceMorph = 0;
  sw.vel.x = 0;
  sw.vel.z = 0;
  if (byPlayer) {
    sw.exposedTimer = 11.0;
    sw.stunTimer = 2.4;
    sw.webbed = Math.max(sw.webbed, 1);
    emitEvent('skinwalker_unmask', {
      text: SKINWALKER_TAUNTS.unmask,
      x: sw.pos.x, y: sw.pos.y + 1.5, z: sw.pos.z,
    });
  } else {
    sw.exposedTimer = 6.0;
    sw.ambushReadyTimer = 0.5;
    emitEvent('skinwalker_ambush', {
      text: SKINWALKER_TAUNTS.ambush,
      x: sw.pos.x, y: sw.pos.y + 1.5, z: sw.pos.z,
    });
  }
  return true;
}

export function updateSkinwalkerBoss(sw, player, city, dt, emitEvent, isShowdownActive = true) {
  if (sw.defeated) return;
  sw.animPhase += dt * (sw.form === 'true' ? (sw.phase === 2 ? 8.8 : 7.0) : 4.2);
  if (sw.hitFlash > 0) sw.hitFlash = Math.max(0, sw.hitFlash - dt);
  if (sw.leapCooldown > 0) sw.leapCooldown = Math.max(0, sw.leapCooldown - dt);
  if (sw.shedCooldown > 0) sw.shedCooldown = Math.max(0, sw.shedCooldown - dt);
  if (sw.exposedTimer > 0) sw.exposedTimer = Math.max(0, sw.exposedTimer - dt);
  if (sw.whisperCooldown > 0) sw.whisperCooldown = Math.max(0, sw.whisperCooldown - dt);

  // Subtle head-twitch / bone-pop tell while disguised!
  if (sw.form === 'disguise') {
    sw.morphProgress = Math.max(0, sw.morphProgress - dt * 3.0);
    const twitchPulse = Math.sin(sw.animPhase * 2.7) * Math.sin(sw.animPhase * 6.3);
    sw.disguiseGlitch = twitchPulse > 0.62 ? (twitchPulse - 0.62) * 2.6 : 0;
  } else if (sw.form === 'morphing') {
    sw.morphProgress = clamp(1 - sw.morphTimer / 0.78, 0, 1);
    sw.disguiseGlitch = 1.0;
  } else {
    sw.morphProgress = 1.0;
    sw.disguiseGlitch = 0;
  }

  // Trigger Phase 2 at 50% HP -> sheds skin & spawns 2 eerie Mimic Decoy clones!
  if (sw.phase === 1 && sw.hp <= sw.maxHp * 0.5) {
    sw.phase = 2;
    sw.pendingDecoys = true;
    sw.state = 'howl_windup';
    sw.stateTimer = 0.65;
    sw.form = 'true';
    sw.morphProgress = 1;
    emitEvent('skinwalker_phase2', {
      text: SKINWALKER_TAUNTS.phase2,
      x: sw.pos.x, y: sw.pos.y + 1.8, z: sw.pos.z,
    });
  }

  // Active Bone-Chilling Howl Shockwave ring
  if (sw.howlWave) {
    const hw = sw.howlWave;
    hw.r += dt * (sw.phase === 2 ? 25 : 20);
    const dP = Math.hypot(player.pos.x - hw.x, player.pos.z - hw.z);
    if (!hw.hitPlayer && Math.abs(dP - hw.r) < 2.0 && Math.abs(player.pos.y - hw.y) < 3.6 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
      hw.hitPlayer = true;
      player.hp = Math.max(10, player.hp - 14);
      player.hurtCooldown = 0.9;
      const dx = (player.pos.x - hw.x) / (dP || 1);
      const dz = (player.pos.z - hw.z) / (dP || 1);
      player.vel.x = dx * 15;
      player.vel.z = dz * 15;
      player.vel.y = 8.5;
      player.mode = 'air';
      emitEvent('player_hurt');
    }
    if (hw.r >= hw.maxR) sw.howlWave = null;
  }

  // === SKITTERING SKYSCRAPER WALL-CLIMB (all-fours vertical pursuit!) ===
  if (sw.moveMode === 'wall_climb' && sw.wallBuilding) {
    const b = sw.wallBuilding;
    sw.climbCycle += dt * 18;
    const climbSpd = sw.phase === 2 ? 20.5 : 17.0;
    sw.pos.y += climbSpd * dt;
    sw.yaw = Math.atan2(-sw.wallNormal.x, -sw.wallNormal.z);
    if (sw.pos.y >= b.maxY - 0.3) {
      sw.pos.y = b.maxY;
      sw.pos.x -= sw.wallNormal.x * 2.0;
      sw.pos.z -= sw.wallNormal.z * 2.0;
      sw.vel.y = 7.5;
      sw.moveMode = 'air';
      sw.wallBuilding = null;
    }
    return;
  }

  const dx = player.pos.x - sw.pos.x;
  const dy = player.pos.y - sw.pos.y;
  const dz = player.pos.z - sw.pos.z;
  const dist = Math.hypot(dx, dz) || 1;
  const dist3 = Math.hypot(dx, dy, dz) || 1;
  const dirX = dx / dist;
  const dirZ = dz / dist;

  // === STATE MACHINE ===
  if (sw.state === 'morphing') {
    sw.morphTimer -= dt;
    sw.vel.x = 0;
    sw.vel.z = 0;
    sw.yaw = Math.atan2(dirX, dirZ);
    if (sw.morphTimer <= 0) {
      sw.form = 'true';
      sw.morphProgress = 1;
      if (sw.stunTimer > 0) {
        sw.state = 'stunned';
      } else if (sw.ambushReadyTimer > 0) {
        sw.ambushReadyTimer = 0;
        sw.state = 'pounce_windup';
        sw.stateTimer = 0.55;
        player.tingleTimer = Math.max(player.tingleTimer, 0.55);
        emitEvent('tingle');
      } else {
        sw.state = 'chase';
        sw.attackCooldown = 0.7;
      }
    }
  } else if (sw.stunTimer > 0) {
    sw.stunTimer -= dt;
    sw.state = 'stunned';
    sw.vel.x *= Math.exp(-6 * dt);
    sw.vel.z *= Math.exp(-6 * dt);
    if (sw.stunTimer <= 0) {
      sw.webbed = 0;
      sw.state = 'chase';
      sw.attackCooldown = 0.75;
    }
  } else if (sw.state === 'stalk_disguised') {
    sw.form = 'disguise';
    // Eerie Gagamba-Sense Tingle warns Toto whenever the disguised Skinwalker is nearby!
    if (dist < 22 && isShowdownActive) {
      player.tingleTimer = Math.max(player.tingleTimer, 0.22);
      if (sw.whisperCooldown <= 0) {
        sw.whisperCooldown = 6.5;
        emitEvent('skinwalker_whisper', { text: SKINWALKER_TAUNTS.mimicLure, x: sw.pos.x, y: sw.pos.y + 1.5, z: sw.pos.z });
      }
    }

    // Gagamba Reflex Slo-Mo [V] inside 24m exposes the Skinwalker's true spectral aura and forces him to break cover!
    if (isShowdownActive && player.reflexActive && dist < 24) {
      triggerSkinwalkerUnmask(sw, true, emitEvent);
    } else if (!isShowdownActive) {
      // Stage 1 distant eerie sidewalk stalk (keeps safe distance, acts like an unsettling civilian!)
      const patrolAng = sw.animPhase * 0.055;
      const goalX = Math.cos(patrolAng) * 84;
      const goalZ = Math.sin(patrolAng) * 84;
      const gx = goalX - sw.pos.x;
      const gz = goalZ - sw.pos.z;
      const gd = Math.hypot(gx, gz) || 1;
      sw.yaw = dist < 38 ? Math.atan2(dirX, dirZ) : Math.atan2(gx, gz); // Uncannily turns to stare at Toto!
      sw.vel.x = (gx / gd) * 4.2;
      sw.vel.z = (gz / gd) * 4.2;
    } else {
      // Stage 2/3 Showdown Disguise: walks eerily toward Toto pretending to be a lost neighbor
      const stalkSpd = dist > 20 ? 6.8 : 4.2;
      sw.yaw = Math.atan2(dirX, dirZ);
      sw.vel.x = dirX * stalkSpd;
      sw.vel.z = dirZ * stalkSpd;

      // If Toto approaches carelessly (< 7.2m at street level) without webbing/unmasking -> AMBUSH MORPH!
      if (dist < 7.2 && Math.abs(dy) < 4.5) {
        triggerSkinwalkerUnmask(sw, false, emitEvent);
      }
    }
  } else if (sw.state === 'shed_retreat') {
    // Bounds away rapidly to shed skin & blend back into a fresh Barangay pedestrian disguise!
    sw.stateTimer -= dt;
    sw.yaw = Math.atan2(-dirX, -dirZ);
    sw.vel.x = -dirX * 18.5;
    sw.vel.z = -dirZ * 18.5;
    if (sw.stateTimer <= 0 || dist > 34) {
      pickDisguiseAppearance(sw, city);
      sw.form = 'disguise';
      sw.morphProgress = 0;
      sw.state = 'stalk_disguised';
      sw.shedCooldown = 16.0;
      sw.damageSinceMorph = 0;
      sw.pendingDecoys = sw.phase === 2;
      sw.vel.x = 0;
      sw.vel.z = 0;
      emitEvent('skinwalker_shed', {
        text: SKINWALKER_TAUNTS.shedSkin,
        x: sw.pos.x, y: sw.pos.y + 1.2, z: sw.pos.z,
      });
    }
  } else if (sw.state === 'chase') {
    sw.yaw = Math.atan2(dirX, dirZ);
    if (sw.attackCooldown > 0) sw.attackCooldown -= dt;

    // After taking sustained True-Form burst damage (and cooldown ready), sheds skin back into crowd!
    if (sw.shedCooldown <= 0 && sw.damageSinceMorph >= 105 && sw.exposedTimer <= 0) {
      sw.state = 'shed_retreat';
      sw.stateTimer = 1.65;
      sw.vel.y = 12.5;
      sw.moveMode = 'air';
      emitEvent('skinwalker_whisper', { text: SKINWALKER_TAUNTS.shedSkin, x: sw.pos.x, y: sw.pos.y + 1.6, z: sw.pos.z });
    } else {
      const spd = sw.phase === 2 ? 13.8 : 11.4;
      if (dist > 2.8) {
        sw.vel.x = dirX * spd;
        sw.vel.z = dirZ * spd;
      } else {
        sw.vel.x *= 0.8;
        sw.vel.z *= 0.8;
      }

      // Shadow-Leap across avenues or up onto rooftops to chase Toto!
      const surfHere = getSurfaceBelow(city, sw.pos.x, sw.pos.z, sw.pos.y + 0.6).y;
      if (sw.leapCooldown <= 0 && sw.pos.y <= surfHere + 0.3 && (dist > 16 || dy > 4.5)) {
        sw.vel.y = clamp(16 + Math.max(0, dy) * 0.72, 16, 28);
        sw.vel.x = dirX * clamp(dist * 0.85, 13, 22);
        sw.vel.z = dirZ * clamp(dist * 0.85, 13, 22);
        sw.moveMode = 'leap';
        sw.leapCooldown = sw.phase === 2 ? 2.0 : 2.7;
        emitEvent('skinwalker_leap', { x: sw.pos.x, y: sw.pos.y + 1.0, z: sw.pos.z });
      }

      if (sw.attackCooldown <= 0 && Math.abs(dy) < 4.0) {
        if (dist <= 4.5) {
          sw.state = 'slash_windup';
          sw.stateTimer = sw.phase === 2 ? 0.48 : 0.62;
          player.tingleTimer = Math.max(player.tingleTimer, sw.stateTimer);
          emitEvent('tingle');
        } else if (dist <= 15.0) {
          if (Math.floor(sw.animPhase) % 3 === 0) {
            sw.state = 'howl_windup';
            sw.stateTimer = 0.68;
            player.tingleTimer = Math.max(player.tingleTimer, 0.68);
            emitEvent('skinwalker_taunt', { text: SKINWALKER_TAUNTS.howl });
          } else {
            sw.state = 'pounce_windup';
            sw.stateTimer = 0.56;
            player.tingleTimer = Math.max(player.tingleTimer, 0.56);
            emitEvent('tingle');
          }
        }
      }
    }
  } else if (sw.state === 'slash_windup') {
    sw.yaw = Math.atan2(dirX, dirZ);
    sw.vel.x *= 0.82;
    sw.vel.z *= 0.82;
    sw.stateTimer -= dt;
    player.tingleTimer = Math.max(player.tingleTimer, 0.15);
    if (sw.stateTimer <= 0) {
      sw.state = 'slash';
      sw.stateTimer = 0.24;
      sw.vel.x = dirX * 15;
      sw.vel.z = dirZ * 15;
      if (dist3 < 4.8 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
        player.hp = Math.max(10, player.hp - (sw.phase === 2 ? 16 : 12));
        player.hurtCooldown = 0.85;
        player.vel.x = dirX * 15;
        player.vel.z = dirZ * 15;
        player.vel.y = 7.5;
        player.mode = 'air';
        emitEvent('player_hurt');
      }
    }
  } else if (sw.state === 'slash') {
    sw.stateTimer -= dt;
    sw.vel.x *= Math.exp(-7 * dt);
    sw.vel.z *= Math.exp(-7 * dt);
    if (sw.stateTimer <= 0) {
      sw.state = 'chase';
      sw.attackCooldown = sw.phase === 2 ? 0.9 : 1.3;
    }
  } else if (sw.state === 'pounce_windup') {
    sw.yaw = Math.atan2(dirX, dirZ);
    sw.vel.x = 0;
    sw.vel.z = 0;
    sw.stateTimer -= dt;
    if (sw.stateTimer <= 0) {
      sw.state = 'pounce';
      sw.stateTimer = 0.72;
      sw.vel.x = dirX * (sw.phase === 2 ? 25 : 21);
      sw.vel.z = dirZ * (sw.phase === 2 ? 25 : 21);
      sw.vel.y = 9.5;
      sw.moveMode = 'leap';
    }
  } else if (sw.state === 'pounce') {
    sw.stateTimer -= dt;
    if (dist3 < 3.0 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0) {
      player.hp = Math.max(10, player.hp - 16);
      player.hurtCooldown = 0.9;
      player.vel.x = Math.sin(sw.yaw) * 18;
      player.vel.z = Math.cos(sw.yaw) * 18;
      player.vel.y = 9.0;
      player.mode = 'air';
      emitEvent('player_hurt');
      sw.stateTimer = 0;
    } else if (sw.stateTimer <= 0) {
      sw.state = 'chase';
      sw.attackCooldown = 1.25;
    }
  } else if (sw.state === 'howl_windup') {
    sw.vel.x = 0;
    sw.vel.z = 0;
    sw.stateTimer -= dt;
    if (sw.stateTimer <= 0) {
      sw.howlWave = { x: sw.pos.x, y: sw.pos.y + 0.8, z: sw.pos.z, r: 1.5, maxR: 18.5, hitPlayer: false };
      emitEvent('skinwalker_howl', { x: sw.pos.x, y: sw.pos.y + 1.5, z: sw.pos.z });
      sw.state = 'chase';
      sw.attackCooldown = sw.phase === 2 ? 1.25 : 1.75;
    }
  }

  // Integrate world position across New Manila
  const bound = CITY_HALF - 16;
  sw.pos.x = clamp(sw.pos.x + sw.vel.x * dt, -bound, bound);
  sw.pos.z = clamp(sw.pos.z + sw.vel.z * dt, -bound, bound);

  sw.vel.y -= 28 * dt;
  sw.pos.y += sw.vel.y * dt;
  const surf = getSurfaceBelow(city, sw.pos.x, sw.pos.z, sw.pos.y + 0.7);
  if (sw.pos.y <= surf.y) {
    sw.pos.y = surf.y;
    sw.vel.y = 0;
    sw.moveMode = 'ground';
  } else if (sw.moveMode !== 'leap') {
    sw.moveMode = 'air';
  }

  checkSkinwalkerWallCollision(sw, city, player.pos.y);
}

export function applySkinwalkerDamage(sw, dmg, fromWeb = false, emitEvent = () => {}) {
  if (sw.defeated) return false;

  // Striking or Web-Shooting a DISGUISED Skinwalker rips off the disguise (UNMASKED!)
  if (sw.form === 'disguise') {
    triggerSkinwalkerUnmask(sw, true, emitEvent);
    const unmaskDmg = fromWeb ? Math.round(dmg * 1.4) : Math.round(dmg * 0.85);
    sw.hp = Math.max(1, sw.hp - unmaskDmg);
    sw.hitFlash = 0.25;
    return false;
  }

  // Mid-retreat shed evades light strikes unless webbed!
  if (sw.state === 'shed_retreat' && !fromWeb) {
    sw.hitFlash = 0.08;
    return false;
  }

  const exposedBonus = sw.exposedTimer > 0 ? 1.35 : 1.0;
  if (fromWeb) {
    sw.webbed += 1;
    const actual = Math.round(dmg * exposedBonus);
    sw.hp = Math.max(0, sw.hp - actual);
    sw.damageSinceMorph += actual;
    sw.hitFlash = 0.2;
    if (sw.state === 'shed_retreat' || sw.webbed >= 2) {
      sw.stunTimer = 2.4;
      sw.state = 'stunned';
      sw.webbed = 2;
      sw.exposedTimer = Math.max(sw.exposedTimer, 5.0);
    }
  } else {
    const stunMult = sw.stunTimer > 0 ? 1.35 : 1.0;
    const actual = Math.round(dmg * stunMult * exposedBonus);
    sw.hp = Math.max(0, sw.hp - actual);
    sw.damageSinceMorph += actual;
    sw.hitFlash = 0.18;
  }

  if (sw.hp <= 0) {
    sw.defeated = true;
    sw.state = 'defeated';
    sw.form = 'true';
    emitEvent('skinwalker_defeated', {
      text: SKINWALKER_TAUNTS.defeated,
      x: sw.pos.x, y: sw.pos.y + 1.5, z: sw.pos.z,
    });
    return true;
  }
  return false;
}

export function renderSkinwalkerDecoy(renderer, decoy, timeSec) {
  if (decoy.defeated) return;
  const prim = renderer.primitives;
  const jitter = Math.sin(timeSec * 19 + decoy.glitchSeed) > 0.68 ? 0.55 : 0;

  const m = m4Create();
  m4Translate(m, decoy.pos.x, decoy.pos.y, decoy.pos.z);
  m4RotateY(m, decoy.yaw);

  const part = (mesh, tx, ty, tz, rx, rz, sx, sy, sz, color, emissive = 0) => {
    const pm = new Float32Array(m);
    m4Translate(pm, tx, ty, tz);
    if (rx) m4RotateX(pm, rx);
    if (rz) m4RotateZ(pm, rz);
    m4Scale(pm, sx, sy, sz);
    renderer.drawMesh(mesh, pm, { texId: TEX.WHITE, tint: color, emissive, rim: 0.45 });
  };

  part(prim.box, 0, 0.44, 0, 0, 0, 0.34, 0.86, 0.24, [0.18, 0.22, 0.30, 1]);
  part(prim.box, 0, 1.15, 0, 0, 0, 0.42, 0.64, 0.26, decoy.shirt);
  part(prim.sphere, 0, 1.64, 0, 0, jitter, 0.33, 0.35, 0.32, decoy.skin);
  part(prim.sphere, 0, 1.74, -0.02, 0, jitter, 0.34, 0.20, 0.33, [0.07, 0.07, 0.08, 1]);
  // Eerie pale-green glowing eyes tell!
  part(prim.sphere, -0.07, 1.66, 0.15, 0, 0, 0.06, 0.05, 0.05, [0.68, 1.0, 0.62, 1], 0.95);
  part(prim.sphere,  0.07, 1.66, 0.15, 0, 0, 0.06, 0.05, 0.05, [0.68, 1.0, 0.62, 1], 0.95);

  // Subtle spectral shimmer around decoy feet
  const ring = m4Create();
  m4Translate(ring, decoy.pos.x, decoy.pos.y + 0.14, decoy.pos.z);
  m4RotateX(ring, Math.PI * 0.5);
  m4Scale(ring, 0.95, 0.95, 0.2);
  renderer.drawUnlit(prim.ring, ring, [0.55, 0.98, 0.65, 0.35], { additive: true, cull: false });
}

export function renderSkinwalkerBoss(renderer, sw, timeSec, reflexActive = false) {
  const prim = renderer.primitives;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 10);

  // === DISGUISED CIVILIAN FORM (with uncanny Skinwalker head-twitch & eerie green eyes!) ===
  if (sw.form === 'disguise') {
    const m = m4Create();
    m4Translate(m, sw.pos.x, sw.pos.y, sw.pos.z);
    m4RotateY(m, sw.yaw);

    const headTwitchZ = sw.disguiseGlitch > 0 ? Math.sign(Math.sin(timeSec * 23)) * (0.48 + sw.disguiseGlitch * 0.45) : 0;
    const draw = (mesh, tx, ty, tz, rz, sx, sy, sz, color, emissive = 0) => {
      const pm = new Float32Array(m);
      m4Translate(pm, tx, ty, tz);
      if (rz) m4RotateZ(pm, rz);
      m4Scale(pm, sx, sy, sz);
      renderer.drawMesh(mesh, pm, { texId: TEX.WHITE, tint: color, emissive, rim: 0.4 });
    };

    const flashCol = sw.hitFlash > 0 ? [0.75, 1.0, 0.8, 1] : null;
    draw(prim.box, 0, 0.42, 0, 0, 0.34, 0.84, 0.24, flashCol || [0.22, 0.26, 0.36, 1]);
    draw(prim.box, 0, 1.13, 0, 0, 0.43, 0.64, 0.26, flashCol || sw.disguiseShirt);
    draw(prim.sphere, 0, 1.63, 0, headTwitchZ, 0.32, 0.35, 0.31, flashCol || sw.disguiseSkin);
    draw(prim.sphere, 0, 1.73, -0.02, headTwitchZ, 0.33, 0.20, 0.32, [0.08, 0.07, 0.07, 1]);

    // Tell #1: Faint phosphorescent sickly-green eye glint (brighter when glitching or in Reflex Slo-Mo!)
    const eyeGlow = reflexActive ? 1.0 : (0.55 + sw.disguiseGlitch * 0.45);
    draw(prim.sphere, -0.07, 1.65, 0.15, headTwitchZ, 0.055, 0.045, 0.04, [0.65, 1.0, 0.58, 1], eyeGlow);
    draw(prim.sphere,  0.07, 1.65, 0.15, headTwitchZ, 0.055, 0.045, 0.04, [0.65, 1.0, 0.58, 1], eyeGlow);

    // Tell #2: Faint spectral bone silhouette / eerie ground wisp when twitching or inspected in Reflex Slo-Mo!
    if (sw.disguiseGlitch > 0.15 || reflexActive) {
      const aura = m4Create();
      m4Translate(aura, sw.pos.x, sw.pos.y + 1.35, sw.pos.z);
      m4Scale(aura, 1.05, 2.35, 1.05);
      renderer.drawUnlit(prim.sphere, aura, [0.48, 0.98, 0.64, reflexActive ? 0.35 : 0.18], { additive: true });
    }
    return;
  }

  // === TRUE FORM (3.1m Gaunt Antlered Skull-Stag Cryptid!) & MORPHING TRANSITION ===
  const mp = clamp(sw.morphProgress, 0.25, 1.0);
  const ASH_HIDE = sw.hitFlash > 0 ? [0.85, 1.0, 0.88, 1] : [0.24, 0.26, 0.25, 1];
  const CHAR_LIMB = sw.hitFlash > 0 ? [0.65, 0.95, 0.72, 1] : [0.11, 0.12, 0.13, 1];
  const BONE = [0.90, 0.88, 0.78, 1];
  const ANTLER = [0.76, 0.72, 0.60, 1];
  const EYE_GLOW = sw.phase === 2 ? [1.0, 0.32, 0.22, 1] : [0.58, 1.0, 0.52, 1];
  const CLAW_GLOW = sw.exposedTimer > 0 ? [0.45, 0.92, 1.0, 1] : [0.86, 0.92, 0.74, 1];

  const root = m4Create();
  m4Translate(root, sw.pos.x, sw.pos.y, sw.pos.z);
  m4RotateY(root, sw.yaw);
  if (sw.defeated) {
    m4RotateX(root, Math.PI * 0.46);
    m4Translate(root, 0, -0.7, 0.9);
  } else if (sw.moveMode === 'wall_climb') {
    m4Translate(root, 0, 0, 0.28);
    m4RotateX(root, 0.22);
  }

  const heightScale = lerp(0.72, 1.0, mp);
  const strideBounce = sw.state === 'chase' && sw.moveMode === 'ground' ? Math.abs(Math.sin(sw.animPhase)) * 0.16 : 0;
  m4Translate(root, 0, (1.38 + strideBounce) * heightScale, 0);
  if (sw.state === 'pounce') m4RotateX(root, 0.52);
  else if (sw.state === 'stunned') m4RotateZ(root, Math.sin(timeSec * 14) * 0.18);
  else if (sw.state === 'slash_windup') m4RotateY(root, -0.52);
  else if (sw.state === 'slash') m4RotateY(root, 0.62);
  else if (sw.state === 'howl_windup') m4RotateX(root, -0.35);

  const part = (parent, mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, color, emissive = 0, rim = 0.55) => {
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

  // Pelvis + long digitigrade (reversed-knee!) predator legs
  part(root, prim.box, 0, -0.05, 0, 0, 0, 0, 0.48, 0.24, 0.34, CHAR_LIMB);
  for (const s of [-1, 1]) {
    const legSwing = sw.moveMode === 'wall_climb'
      ? Math.sin(sw.climbCycle + (s > 0 ? Math.PI : 0)) * 0.85
      : ((sw.state === 'chase' || sw.state === 'shed_retreat')
        ? Math.sin(sw.animPhase + (s > 0 ? Math.PI : 0)) * 0.78
        : 0);
    const hip = m4Create();
    m4Copy(hip, root);
    m4Translate(hip, s * 0.22, -0.14, 0);
    m4RotateX(hip, legSwing - 0.22);
    part(hip, prim.cyl, 0, -0.34, 0, 0, 0, 0, 0.16, 0.72, 0.18, CHAR_LIMB);
    // Child knee joint -> reversed digitigrade shin -> flush bony hoof (zero ankle gap!)
    const knee = m4Create();
    m4Copy(knee, hip);
    m4Translate(knee, 0, -0.68, 0);
    m4RotateX(knee, 0.56);
    part(knee, prim.sphere, 0, 0, 0, 0, 0, 0, 0.17, 0.17, 0.17, CHAR_LIMB);
    part(knee, prim.cyl, 0, -0.32, 0, 0, 0, 0, 0.12, 0.66, 0.14, ASH_HIDE);
    part(knee, prim.box, 0, -0.63, 0.08, -0.34, 0, 0, 0.18, 0.14, 0.34, BONE, 0.18);
  }

  // Gaunt hunched ribcage torso + torn remnants of stolen shirt + spine spikes!
  const chest = m4Create();
  m4Copy(chest, root);
  m4Translate(chest, 0, 0.52 * heightScale, 0.08);
  m4RotateX(chest, 0.24);
  part(chest, prim.box, 0, 0.08, 0, 0, 0, 0, 0.64, 0.88, 0.42, ASH_HIDE);
  // Exposed pale ribcage bars!
  for (let r = 0; r < 4; r++) {
    part(chest, prim.box, 0, -0.18 + r * 0.17, 0.21, 0, 0, 0, 0.58 - r * 0.03, 0.055, 0.06, BONE, 0.25);
  }
  // Torn shreds of borrowed civilian shirt hanging off shoulders
  part(chest, prim.box, -0.30, 0.36, -0.05, 0.1, 0, -0.35, 0.24, 0.22, 0.28, sw.disguiseShirt, 0, 0.3);
  part(chest, prim.box,  0.30, 0.36, -0.05, 0.1, 0,  0.35, 0.24, 0.22, 0.28, sw.disguiseShirt, 0, 0.3);
  // Jagged dorsal bone spines along hunched back
  for (let sp = 0; sp < 4; sp++) {
    part(chest, prim.cone, 0, -0.12 + sp * 0.22, -0.26, -0.85, 0, 0, 0.09, 0.38, 0.09, BONE, 0.2);
  }

  // Bleached Skull-Stag Head + Unhinged Jaw + Branching Bone Antlers!
  const head = m4Create();
  m4Copy(head, chest);
  m4Translate(head, 0, 0.68, 0.18);
  const creepyTilt = Math.sin(timeSec * 4.5) * 0.14;
  m4RotateZ(head, creepyTilt);
  // Cranium + elongated canine-deer snout
  part(head, prim.sphere, 0, 0.10, 0, 0, 0, 0, 0.40, 0.44, 0.48, BONE, 0.18);
  part(head, prim.box, 0, 0.02, 0.30, 0.14, 0, 0, 0.24, 0.20, 0.44, BONE, 0.18);
  // Hinged jaw snapping open during howl / slash / pounce
  const jawOpen = (sw.state === 'howl_windup' || sw.state === 'pounce' || sw.state === 'slash') ? 0.52 : 0.12;
  part(head, prim.box, 0, -0.11, 0.22, jawOpen, 0, 0, 0.20, 0.10, 0.36, BONE, 0.12);
  // Hollow dark sockets + piercing spectral green/crimson eyes
  part(head, prim.sphere, -0.11, 0.12, 0.20, 0, 0, 0, 0.11, 0.11, 0.08, [0.03, 0.03, 0.04, 1]);
  part(head, prim.sphere,  0.11, 0.12, 0.20, 0, 0, 0, 0.11, 0.11, 0.08, [0.03, 0.03, 0.04, 1]);
  part(head, prim.sphere, -0.11, 0.12, 0.24, 0, 0, 0, 0.065, 0.065, 0.06, EYE_GLOW, 1.0);
  part(head, prim.sphere,  0.11, 0.12, 0.24, 0, 0, 0, 0.065, 0.065, 0.06, EYE_GLOW, 1.0);

  // Branching Stag Antlers!
  for (const s of [-1, 1]) {
    const ant = m4Create();
    m4Copy(ant, head);
    m4Translate(ant, s * 0.14, 0.26, -0.02);
    m4RotateZ(ant, -s * 0.42);
    m4RotateX(ant, -0.22);
    part(ant, prim.cyl, 0, 0.34, 0, 0, 0, 0, 0.065, 0.72, 0.065, ANTLER, 0.15);
    part(ant, prim.cone, s * 0.12, 0.76, 0.06, 0.25, 0, -s * 0.35, 0.055, 0.44, 0.055, ANTLER, 0.18);
    part(ant, prim.cone, -s * 0.10, 0.50, 0.12, 0.42, 0, s * 0.48, 0.048, 0.34, 0.048, ANTLER, 0.18);
    part(ant, prim.cone, s * 0.14, 0.42, -0.08, -0.35, 0, -s * 0.52, 0.045, 0.30, 0.045, ANTLER, 0.15);
  }

  if (sw.webbed >= 2) {
    part(head, prim.sphere, 0, 0.08, 0.24, 0, 0, 0, 0.42, 0.26, 0.34, [0.96, 0.99, 1.0, 1], 0.35);
  }

  // Elongated gangly arms with razor bone claws!
  for (const s of [-1, 1]) {
    const sh = m4Create();
    m4Copy(sh, chest);
    m4Translate(sh, s * 0.42, 0.34, 0);

    let rx = -0.35, rz = s * 0.28, ex = -0.55;
    if (sw.moveMode === 'wall_climb') {
      rx = -2.2 + Math.sin(sw.climbCycle + (s < 0 ? Math.PI : 0)) * 0.85;
      rz = s * 0.5; ex = -0.6;
    } else if (sw.state === 'slash_windup') {
      rx = -2.5; rz = s * 0.72; ex = -0.35;
    } else if (sw.state === 'slash') {
      rx = -1.35; rz = -s * 0.25; ex = -0.08;
    } else if (sw.state === 'pounce_windup' || sw.state === 'pounce') {
      rx = -2.1; rz = s * 0.32; ex = -0.22;
    } else if (sw.state === 'howl_windup') {
      rx = -1.0; rz = s * 0.95; ex = -0.4;
    } else if (sw.state === 'stunned') {
      rx = -1.8 + Math.sin(timeSec * 14 + s) * 0.32; rz = s * 0.42; ex = -1.1;
    } else {
      rx = -0.45 + Math.sin(sw.animPhase + (s < 0 ? Math.PI : 0)) * 0.75;
    }

    m4RotateX(sh, rx);
    m4RotateZ(sh, rz);
    part(sh, prim.cyl, 0, -0.40, 0, 0, 0, 0, 0.14, 0.82, 0.14, CHAR_LIMB);

    const elb = m4Create();
    m4Copy(elb, sh);
    m4Translate(elb, 0, -0.78, 0);
    m4RotateX(elb, ex);
    part(elb, prim.cyl, 0, -0.42, 0, 0, 0, 0, 0.12, 0.86, 0.12, ASH_HIDE);
    // 3 elongated bone claws per hand!
    for (let c = -1; c <= 1; c++) {
      part(elb, prim.cone, c * 0.08, -0.96, 0.06, Math.PI + 0.18, 0, c * 0.16, 0.045, 0.42, 0.045, CLAW_GLOW, 0.45);
    }
  }

  // Morphing / Exposed Spectral Mist Aura
  if (sw.form === 'morphing' || sw.exposedTimer > 0) {
    const aura = m4Create();
    m4Translate(aura, sw.pos.x, sw.pos.y + 1.55, sw.pos.z);
    const sc = sw.form === 'morphing' ? 2.4 + pulse * 0.5 : 1.7 + pulse * 0.18;
    m4Scale(aura, sc, sc * 1.25, sc);
    const col = sw.form === 'morphing'
      ? [0.52, 1.0, 0.65, 0.34]
      : [0.35, 0.92, 1.0, 0.22 + pulse * 0.08];
    renderer.drawUnlit(prim.sphere, aura, col, { additive: true });
  }

  // Bone-Chilling Howl Shockwave Ring
  if (sw.howlWave) {
    const hw = sw.howlWave;
    const rm = m4Create();
    m4Translate(rm, hw.x, hw.y + 0.45, hw.z);
    m4RotateX(rm, Math.PI * 0.5);
    m4Scale(rm, hw.r, hw.r, 0.55);
    const alpha = clamp(1 - hw.r / hw.maxR, 0.1, 0.92);
    renderer.drawUnlit(prim.ring, rm, [0.54, 1.0, 0.64, alpha], { additive: true, cull: false });
  }
}
