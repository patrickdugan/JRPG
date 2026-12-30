// Authentic Treyarch Spider-Man 2 (PS2) movement, pendulum web-swinging,
// charge-jump, wall-crawl/wall-run, dive-bomb slingshot, web-zip, air tricks, and combat physics.
// Pure JS (zero DOM dependencies) so it can be unit-tested headlessly in Node.js.

import {
  clamp, dampAngle, lerp, v3Copy, v3Dist, v3Dot, v3Len, v3Norm,
} from './math.js';
import {
  CITY_HALF, findBestSwingAnchor, findBestZipTarget, getSurfaceBelow,
} from './city.js';

export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT = 1.34;
const GRAVITY = -31.0;

export const TRICK_NAMES = {
  1: 'KALYE BACKFLIP!',
  2: 'CORKSCREW 720!',
  3: 'CANNONBALL TUCK!',
  4: 'GAGAMBA GLIDE!',
};

export function createPlayerState() {
  return {
    pos: { x: 0, y: 0.06, z: 6 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: Math.PI, // Facing north (-Z) toward Barangay hoops & Kalye Spire!
    turnRate: 0,
    mode: 'ground', // 'ground' | 'air' | 'swing' | 'wall' | 'zip'
    perched: false,
    groundY: 0,

    // Charge Jump (Treyarch Spider-Man 2 signature!)
    chargeJump: 0,
    chargeHolding: false,

    // Pendulum Web-Swinging
    anchor: null,
    previewAnchor: null,
    ropeLen: 22,
    swingHand: 1, // -1 left, +1 right (alternates down avenues)
    swingTime: 0,
    swingBoostCooldown: 0,
    swingReleaseGrace: 0,

    // Web-Zip
    previewZip: null,
    zipTarget: null,
    zipTimer: 0,

    // Wall-Crawl / Wall-Run
    wallNormal: { x: 0, y: 0, z: 1 },
    wallBuilding: null,
    wallCooldown: 0,

    // Dive-Bomb & Air Tricks
    diving: false,
    trickTimer: 0,
    trickDuration: 0.55,
    trickType: 0,
    trickCooldown: 0,
    pendingStyle: 0,
    styleCombo: 0,

    // Hero Progression, Health & Gagamba-Sense Reflex Slow-Mo
    hp: 100,
    maxHp: 100,
    reflex: 100,
    maxReflex: 100,
    reflexActive: false,
    heroPoints: 0,
    tokensCollected: 0,

    // Combat & Spider-Sense Tingle
    comboStep: 0,
    attackTimer: 0,
    attackCooldown: 0,
    webShotTimer: 0,
    webShotCooldown: 0,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    tingleTimer: 0,
    hurtCooldown: 0,

    // Telemetry & Events pushed each frame for audio/HUD/particles
    speedKph: 0,
    maxSpeedKph: 0,
    altitude: 0,
    events: [],
  };
}

function pushEvent(p, type, data = {}) {
  p.events.push({ type, ...data });
}

export function stepPlayerPhysics(p, input, city, camYaw, camPitch, dt, enemies = []) {
  p.events.length = 0;

  // Timers
  if (p.swingBoostCooldown > 0) p.swingBoostCooldown = Math.max(0, p.swingBoostCooldown - dt);
  if (p.swingReleaseGrace > 0) p.swingReleaseGrace = Math.max(0, p.swingReleaseGrace - dt);
  if (p.wallCooldown > 0) p.wallCooldown = Math.max(0, p.wallCooldown - dt);
  if (p.trickTimer > 0) p.trickTimer = Math.max(0, p.trickTimer - dt);
  if (p.trickCooldown > 0) p.trickCooldown = Math.max(0, p.trickCooldown - dt);
  if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.webShotTimer > 0) p.webShotTimer = Math.max(0, p.webShotTimer - dt);
  if (p.webShotCooldown > 0) p.webShotCooldown = Math.max(0, p.webShotCooldown - dt);
  if (p.dodgeTimer > 0) p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
  if (p.dodgeCooldown > 0) p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
  if (p.tingleTimer > 0) p.tingleTimer = Math.max(0, p.tingleTimer - dt);
  if (p.hurtCooldown > 0) p.hurtCooldown = Math.max(0, p.hurtCooldown - dt);

  // Reflex Slow-Mo resource management
  if (input.reflexTogglePressed) {
    if (p.reflexActive) p.reflexActive = false;
    else if (p.reflex > 15) {
      p.reflexActive = true;
      pushEvent(p, 'reflex_on');
    }
  }
  if (p.reflexActive) {
    p.reflex -= dt * 28;
    if (p.reflex <= 0) {
      p.reflex = 0;
      p.reflexActive = false;
      pushEvent(p, 'reflex_off');
    }
  } else {
    p.reflex = Math.min(p.maxReflex, p.reflex + dt * 10);
  }

  // Camera-relative movement axes on XZ plane
  // camYaw = 0 looks toward +Z, camYaw = PI looks toward -Z
  const camFwd = { x: Math.sin(camYaw), y: 0, z: Math.cos(camYaw) };
  const camRight = { x: -Math.cos(camYaw), y: 0, z: Math.sin(camYaw) };
  const lookDir3D = {
    x: Math.sin(camYaw) * Math.cos(camPitch),
    y: Math.sin(camPitch),
    z: Math.cos(camYaw) * Math.cos(camPitch),
  };

  let moveX = camFwd.x * input.moveZ + camRight.x * input.moveX;
  let moveZ = camFwd.z * input.moveZ + camRight.z * input.moveX;
  const moveMag = Math.hypot(moveX, moveZ);
  if (moveMag > 1e-4) {
    moveX /= moveMag;
    moveZ /= moveMag;
  }
  const hasMove = moveMag > 0.08;

  // Live anchor & zip previews (real building geometry ONLY!)
  const travelDir = Math.hypot(p.vel.x, p.vel.z) > 4.5
    ? { x: p.vel.x * 0.55 + camFwd.x * 0.45, y: 0, z: p.vel.z * 0.55 + camFwd.z * 0.45 }
    : (hasMove ? { x: moveX, y: 0, z: moveZ } : camFwd);

  p.previewAnchor = findBestSwingAnchor(city, p.pos, travelDir, -p.swingHand);
  p.previewZip = findBestZipTarget(city, p.pos, lookDir3D);

  // === DODGE (works on ground or low air, triggers Perfect Dodge if Gagamba-Sense tingled!) ===
  if (input.dodgePressed && p.dodgeCooldown <= 0 && p.mode !== 'swing') {
    p.dodgeTimer = 0.38;
    p.dodgeCooldown = 0.55;
    const dodgeDirX = hasMove ? moveX : -Math.sin(p.yaw);
    const dodgeDirZ = hasMove ? moveZ : -Math.cos(p.yaw);
    p.vel.x = dodgeDirX * 16;
    p.vel.z = dodgeDirZ * 16;
    p.vel.y = Math.max(p.vel.y, 7.5);
    p.mode = 'air';
    p.perched = false;
    const perfect = p.tingleTimer > 0;
    if (perfect) {
      p.heroPoints += 150;
      p.reflex = Math.min(p.maxReflex, p.reflex + 35);
      pushEvent(p, 'perfect_dodge', { points: 150 });
    } else {
      pushEvent(p, 'dodge');
    }
  }

  // === COMBAT: MELEE STRIKE ===
  if (input.attackPressed && p.attackCooldown <= 0 && p.mode !== 'swing' && p.mode !== 'zip') {
    p.attackTimer = 0.24;
    p.attackCooldown = 0.28;
    p.comboStep = (p.comboStep % 3) + 1;

    // Auto-lunge toward closest active enemy within 8m
    let target = null;
    let bestD = 8.2;
    for (const e of enemies) {
      if (e.defeated) continue;
      const d = v3Dist(p.pos, e.pos);
      if (d < bestD) { bestD = d; target = e; }
    }
    if (target) {
      const dx = target.pos.x - p.pos.x;
      const dz = target.pos.z - p.pos.z;
      p.yaw = Math.atan2(dx, dz);
      const dist = Math.hypot(dx, dz) || 1;
      if (dist > 1.7) {
        p.vel.x = (dx / dist) * 16;
        p.vel.z = (dz / dist) * 16;
      }
      pushEvent(p, 'melee_hit', { enemyId: target.id, comboStep: p.comboStep, x: target.pos.x, y: target.pos.y + 1, z: target.pos.z });
    } else {
      pushEvent(p, 'melee_whiff', { comboStep: p.comboStep });
    }
  }

  // === COMBAT: WEB-SHOT / WEB-WRAP ===
  if (input.webShotPressed && p.webShotCooldown <= 0) {
    p.webShotTimer = 0.22;
    p.webShotCooldown = 0.36;
    let target = null;
    let bestD = 26;
    for (const e of enemies) {
      if (e.defeated) continue;
      const d = v3Dist(p.pos, e.pos);
      if (d < bestD) { bestD = d; target = e; }
    }
    if (target) {
      p.yaw = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
      pushEvent(p, 'web_shot_hit', { enemyId: target.id, targetPos: { ...target.pos } });
    } else {
      pushEvent(p, 'web_shot', {
        targetPos: {
          x: p.pos.x + Math.sin(p.yaw) * 18,
          y: p.pos.y + 1.2,
          z: p.pos.z + Math.cos(p.yaw) * 18,
        },
      });
    }
  }

  // === WEB-ZIP TO PERCH / ROOFTOP LEDGE ===
  if (input.zipPressed && p.previewZip && p.mode !== 'zip') {
    p.mode = 'zip';
    p.anchor = null;
    p.diving = false;
    p.chargeJump = 0;
    p.chargeHolding = false;
    p.zipTarget = { x: p.previewZip.x, y: p.previewZip.y + 0.08, z: p.previewZip.z };
    p.zipTimer = 0.72;
    const dx = p.zipTarget.x - p.pos.x;
    const dy = p.zipTarget.y - p.pos.y;
    const dz = p.zipTarget.z - p.pos.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    p.yaw = Math.atan2(dx, dz);
    p.vel.x = (dx / d) * 38;
    p.vel.y = (dy / d) * 38 + 3.5;
    p.vel.z = (dz / d) * 38;
    pushEvent(p, 'web_zip', { target: { ...p.zipTarget } });
  }

  // === INITIATE PENDULUM WEB-SWING ===
  const wantsSwing = input.swingHeld && p.mode !== 'zip' && p.mode !== 'wall';
  if (wantsSwing && p.mode !== 'swing' && p.previewAnchor) {
    // Allow launching straight into a swing from air OR from ground (with a snappy hop!),
    // unless Toto is already pressed right up against a building wall to wall-run.
    const nearFrontWall = hasMove && city.buildings.some((b) => {
      if (p.pos.y >= b.maxY - 0.5) return false;
      const nx = clamp(p.pos.x + moveX * 0.65, b.minX, b.maxX);
      const nz = clamp(p.pos.z + moveZ * 0.65, b.minZ, b.maxZ);
      return Math.hypot(p.pos.x + moveX * 0.65 - nx, p.pos.z + moveZ * 0.65 - nz) < PLAYER_RADIUS * 0.9;
    });
    const canStartSwing = !nearFrontWall && (p.mode === 'air' || (p.mode === 'ground' && input.swingJustPressed));
    if (canStartSwing) {
      if (p.mode === 'ground') {
        p.pos.y += 0.65;
        p.vel.y = Math.max(p.vel.y, 8.5);
        p.vel.x += travelDir.x * 6;
        p.vel.z += travelDir.z * 6;
      }
      p.mode = 'swing';
      p.perched = false;
      p.diving = false;
      p.chargeJump = 0;
      p.chargeHolding = false;
      p.anchor = { ...p.previewAnchor };
      p.swingHand = p.anchor.side < 0 ? -1 : 1;
      p.swingTime = 0;
      const dist = v3Dist(p.pos, p.anchor);
      // Slight initial tautening so swings immediately lift off pavement cleanly
      p.ropeLen = clamp(dist * 0.96, 8, 66);
      // Bank any pending air-trick points cleanly when catching a web!
      if (p.pendingStyle > 0) {
        const banked = Math.round(p.pendingStyle * (1 + Math.min(p.styleCombo, 6) * 0.25));
        p.heroPoints += banked;
        p.reflex = Math.min(p.maxReflex, p.reflex + 18);
        pushEvent(p, 'style_bank', { points: banked, combo: p.styleCombo });
        p.pendingStyle = 0;
      }
      pushEvent(p, 'web_attach', { anchor: { ...p.anchor }, hand: p.swingHand });
    }
  }

  // === MODE-SPECIFIC PHYSICS ===
  if (p.mode === 'zip') {
    p.zipTimer -= dt;
    const dx = p.zipTarget.x - p.pos.x;
    const dy = p.zipTarget.y - p.pos.y;
    const dz = p.zipTarget.z - p.pos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1.8 || p.zipTimer <= 0) {
      p.pos.x = p.zipTarget.x;
      p.pos.y = p.zipTarget.y;
      p.pos.z = p.zipTarget.z;
      p.vel.x *= 0.2;
      p.vel.y = 0;
      p.vel.z *= 0.2;
      p.mode = 'ground';
      p.perched = true;
      p.zipTarget = null;
      pushEvent(p, 'perch_land');
    } else {
      const sp = 42;
      p.vel.x = (dx / dist) * sp;
      p.vel.y = (dy / dist) * sp;
      p.vel.z = (dz / dist) * sp;
      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += p.vel.z * dt;
    }
  } else if (p.mode === 'swing') {
    p.swingTime += dt;

    // Release swing -> Treyarch Spider-Man 2 upward momentum launch!
    if (!input.swingHeld || !p.anchor) {
      p.mode = 'air';
      p.swingReleaseGrace = 0.25;
      const spd = v3Len(p.vel);
      // Sweet-spot upward arc release boost!
      if (p.vel.y > -2.5 && spd > 10) {
        const boost = clamp(spd * 0.26, 3.5, 11.5);
        p.vel.y += boost * 0.92;
        const hSpd = Math.hypot(p.vel.x, p.vel.z) || 1;
        p.vel.x += (p.vel.x / hSpd) * (boost * 0.45);
        p.vel.z += (p.vel.z / hSpd) * (boost * 0.45);
        p.styleCombo = Math.min(p.styleCombo + 1, 8);
        pushEvent(p, 'swing_launch', { speed: spd });
      } else {
        pushEvent(p, 'web_release');
      }
      p.anchor = null;
    } else {
      // Mid-swing Web-Boost (Space tap!)
      if (input.jumpPressed && p.swingBoostCooldown <= 0) {
        p.swingBoostCooldown = 0.85;
        const toA = {
          x: p.anchor.x - p.pos.x,
          y: p.anchor.y - p.pos.y,
          z: p.anchor.z - p.pos.z,
        };
        const rLen = v3Len(toA) || 1;
        const radial = { x: toA.x / rLen, y: toA.y / rLen, z: toA.z / rLen };
        // Tangent along current velocity or camera forward
        let tx = p.vel.x, ty = p.vel.y, tz = p.vel.z;
        if (Math.hypot(tx, ty, tz) < 3) { tx = camFwd.x; ty = 0; tz = camFwd.z; }
        const dotR = tx * radial.x + ty * radial.y + tz * radial.z;
        tx -= radial.x * dotR; ty -= radial.y * dotR; tz -= radial.z * dotR;
        const tl = Math.hypot(tx, ty, tz) || 1;
        p.vel.x += (tx / tl) * 14.0;
        p.vel.y += (ty / tl) * 14.0 + 3.0;
        p.vel.z += (tz / tl) * 14.0;
        p.ropeLen = Math.max(8, p.ropeLen - 2.2);
        pushEvent(p, 'swing_boost');
      }

      // Gravity + muscular Spider-Man 2 downswing pump
      p.vel.y += (GRAVITY - (p.vel.y < 0 ? 7.5 : 0)) * dt;

      // Ground-clearance automatic reel-in (prevents scraping asphalt on dive-slingshots!)
      const surf = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 1.5);
      const minSwingY = surf.y + 2.4;
      if (p.anchor.y - p.ropeLen < minSwingY && p.ropeLen > 9) {
        p.ropeLen = Math.max(9, p.ropeLen - 16 * dt);
      }

      // Player steering along pendulum tangent
      const steerAccel = hasMove ? 14.5 : 4.5;
      const steerDirX = hasMove ? moveX : camFwd.x;
      const steerDirZ = hasMove ? moveZ : camFwd.z;
      p.vel.x += steerDirX * steerAccel * dt;
      p.vel.z += steerDirZ * steerAccel * dt;

      // Integrate candidate position
      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += p.vel.z * dt;

      // Enforce rigid pendulum cable constraint (exact Spider-Man 2 radial projection!)
      const rx = p.pos.x - p.anchor.x;
      const ry = p.pos.y - p.anchor.y;
      const rz = p.pos.z - p.anchor.z;
      const dist = Math.hypot(rx, ry, rz) || 1e-4;
      if (dist >= p.ropeLen) {
        const nx = rx / dist, ny = ry / dist, nz = rz / dist;
        p.pos.x = p.anchor.x + nx * p.ropeLen;
        p.pos.y = p.anchor.y + ny * p.ropeLen;
        p.pos.z = p.anchor.z + nz * p.ropeLen;

        const outward = p.vel.x * nx + p.vel.y * ny + p.vel.z * nz;
        if (outward > 0) {
          p.vel.x -= nx * outward;
          p.vel.y -= ny * outward;
          p.vel.z -= nz * outward;
        }

        // Natural swing bottom pump so rhythmic swinging cruises ~75..112 KPH
        if (ny < -0.45) {
          const spd = v3Len(p.vel);
          if (spd > 2 && spd < 31) {
            const pump = 4.5 * dt;
            p.vel.x += (p.vel.x / spd) * pump;
            p.vel.y += (p.vel.y / spd) * pump;
            p.vel.z += (p.vel.z / spd) * pump;
          }
        }
      }

      // Smooth aerodynamic drag above cruise speed (~115 KPH); boosts & dives burst up to 165 KPH!
      const sp = v3Len(p.vel);
      if (sp > 32) {
        const excess = sp - 32;
        const damped = 32 + excess * Math.exp(-1.4 * dt);
        const k = Math.min(damped, 46) / sp;
        p.vel.x *= k; p.vel.y *= k; p.vel.z *= k;
      }

      // Orient Toto along swing travel direction
      const prevYaw = p.yaw;
      if (Math.hypot(p.vel.x, p.vel.z) > 1.5) {
        const targetYaw = Math.atan2(p.vel.x, p.vel.z);
        p.yaw = dampAngle(p.yaw, targetYaw, 10, dt);
      }
      p.turnRate = clamp((p.yaw - prevYaw) / Math.max(dt, 0.001), -6, 6);

      // Auto-release if swung way above anchor
      if (p.pos.y > p.anchor.y + 4.0) {
        p.mode = 'air';
        p.anchor = null;
        pushEvent(p, 'swing_launch', { speed: v3Len(p.vel) });
      }
    }
  } else if (p.mode === 'wall') {
    const b = p.wallBuilding;
    if (!b) {
      p.mode = 'air';
    } else {
      // Tangent right vector along wall face
      const wallRight = { x: p.wallNormal.z, y: 0, z: -p.wallNormal.x };
      const climbSpeed = input.swingHeld ? 16.5 : 9.2; // Wall-Run vs Spider-Crawl!
      const upInput = input.moveZ;
      const sideInput = input.moveX;

      p.vel.x = wallRight.x * sideInput * climbSpeed;
      p.vel.y = upInput * climbSpeed;
      p.vel.z = wallRight.z * sideInput * climbSpeed;

      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += p.vel.z * dt;

      // Stick neatly to wall surface
      if (Math.abs(p.wallNormal.x) > 0.5) {
        p.pos.x = p.wallNormal.x > 0 ? b.maxX + PLAYER_RADIUS : b.minX - PLAYER_RADIUS;
        if (p.pos.z < b.minZ - 0.1 || p.pos.z > b.maxZ + 0.1) p.mode = 'air';
      } else {
        p.pos.z = p.wallNormal.z > 0 ? b.maxZ + PLAYER_RADIUS : b.minZ - PLAYER_RADIUS;
        if (p.pos.x < b.minX - 0.1 || p.pos.x > b.maxX + 0.1) p.mode = 'air';
      }

      // Crest rooftop edge smoothly!
      if (p.pos.y >= b.maxY - 0.2) {
        p.pos.y = b.maxY + 0.05;
        p.pos.x -= p.wallNormal.x * 1.1;
        p.pos.z -= p.wallNormal.z * 1.1;
        p.vel.x = -p.wallNormal.x * 7;
        p.vel.y = 8.5;
        p.vel.z = -p.wallNormal.z * 7;
        p.mode = 'air';
        p.wallBuilding = null;
        p.wallCooldown = 0.28;
        pushEvent(p, 'roof_vault');
      } else if (p.pos.y <= 0.05) {
        p.pos.y = 0;
        p.mode = 'ground';
        p.wallBuilding = null;
      }

      // Wall-Jump!
      if (input.jumpPressed) {
        p.vel.x = p.wallNormal.x * 14 + camFwd.x * 6;
        p.vel.y = 17.5;
        p.vel.z = p.wallNormal.z * 14 + camFwd.z * 6;
        p.yaw = Math.atan2(p.vel.x, p.vel.z);
        p.mode = 'air';
        p.wallBuilding = null;
        p.wallCooldown = 0.26;
        pushEvent(p, 'jump', { charged: 0.4 });
      }
    }
  } else if (p.mode === 'ground') {
    p.diving = false;

    // Bank any pending air-trick combo on landing
    if (p.pendingStyle > 0) {
      const banked = Math.round(p.pendingStyle * (1 + Math.min(p.styleCombo, 6) * 0.25));
      p.heroPoints += banked;
      pushEvent(p, 'style_bank', { points: banked, combo: p.styleCombo });
      p.pendingStyle = 0;
    }
    p.styleCombo = 0;

    // Charge Jump (Hold Space -> release for epic Spider-Man 2 leap!)
    if (input.jumpHeld) {
      p.chargeHolding = true;
      p.chargeJump = clamp(p.chargeJump + dt * 1.25, 0, 1);
    } else if (p.chargeHolding) {
      const charge = p.chargeJump;
      p.chargeHolding = false;
      p.chargeJump = 0;
      p.perched = false;
      p.mode = 'air';
      p.vel.y = 13.8 + charge * 18.8;
      if (hasMove) {
        p.vel.x = moveX * (10 + charge * 14);
        p.vel.z = moveZ * (10 + charge * 14);
      } else {
        p.vel.x *= 1.15;
        p.vel.z *= 1.15;
      }
      pushEvent(p, 'jump', { charged: charge });
    }

    if (p.mode === 'ground') {
      const maxGroundSpeed = input.swingHeld ? 15.5 : 10.5;
      const crouchSlow = p.chargeHolding ? 0.35 : 1.0;
      if (hasMove) {
        p.perched = false;
        const targetVx = moveX * maxGroundSpeed * crouchSlow;
        const targetVz = moveZ * maxGroundSpeed * crouchSlow;
        p.vel.x = lerp(p.vel.x, targetVx, clamp(dt * 12, 0, 1));
        p.vel.z = lerp(p.vel.z, targetVz, clamp(dt * 12, 0, 1));
        p.yaw = dampAngle(p.yaw, Math.atan2(moveX, moveZ), 14, dt);
      } else {
        const friction = Math.exp(-12 * dt);
        p.vel.x *= friction;
        p.vel.z *= friction;
      }
      p.vel.y = 0;
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;

      // Check if stepped off a rooftop ledge
      const surf = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.45);
      if (p.pos.y - surf.y > 0.45) {
        p.mode = 'air';
        p.perched = false;
      } else {
        p.pos.y = surf.y;
        p.groundY = surf.y;
      }
    }
  } else {
    // === AIR / FREEFALL / DIVE-BOMB / AIR TRICKS ===
    p.diving = !!input.diveHeld && p.vel.y < 14;
    if (p.diving) {
      p.vel.y += (GRAVITY - 34.0) * dt;
      if (p.vel.y < -48) p.vel.y = -48;
      // Subtle forward steer while diving
      if (hasMove) {
        p.vel.x += moveX * 14 * dt;
        p.vel.z += moveZ * 14 * dt;
      }
    } else {
      p.vel.y += GRAVITY * dt;
      if (p.vel.y < -38) p.vel.y = -38;
      if (hasMove) {
        p.vel.x += moveX * 15 * dt;
        p.vel.z += moveZ * 15 * dt;
        const hSpd = Math.hypot(p.vel.x, p.vel.z);
        if (hSpd > 42) {
          p.vel.x = (p.vel.x / hSpd) * 42;
          p.vel.z = (p.vel.z / hSpd) * 42;
        }
      }
    }

    // Air Tricks (keys 1, 2, 3, 4)!
    if (input.trickPressed > 0 && p.trickCooldown <= 0 && !p.diving && p.pos.y - p.groundY > 3.5) {
      p.trickType = input.trickPressed;
      p.trickDuration = 0.56;
      p.trickTimer = p.trickDuration;
      p.trickCooldown = 0.62;
      p.styleCombo = Math.min(p.styleCombo + 1, 8);
      const pts = 75 + p.trickType * 25;
      p.pendingStyle += pts;
      p.vel.y = Math.max(p.vel.y, 4.5); // Tiny comic air-stall hangtime!
      pushEvent(p, 'trick', { trickType: p.trickType, name: TRICK_NAMES[p.trickType], points: pts, combo: p.styleCombo });
    }

    // Air double-hop / mini web-vault if pressing Space very close to a building wall
    if (Math.hypot(p.vel.x, p.vel.z) > 1.2) {
      p.yaw = dampAngle(p.yaw, Math.atan2(p.vel.x, p.vel.z), 7, dt);
    }

    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
  }

  // === BUILDING COLLISIONS, ROOFTOP LANDING & AUTOMATIC WALL-RUN TRANSITION ===
  if (p.mode !== 'wall' && p.mode !== 'zip') {
    resolveCityCollisions(p, city, input, moveX, moveZ, hasMove);
  }

  // City outer perimeter soft turnaround (stay inside Kalye Skyline)
  const bound = CITY_HALF - 4;
  if (p.pos.x < -bound) { p.pos.x = -bound; p.vel.x = Math.abs(p.vel.x) * 0.5; }
  if (p.pos.x > bound)  { p.pos.x = bound;  p.vel.x = -Math.abs(p.vel.x) * 0.5; }
  if (p.pos.z < -bound) { p.pos.z = -bound; p.vel.z = Math.abs(p.vel.z) * 0.5; }
  if (p.pos.z > bound)  { p.pos.z = bound;  p.vel.z = -Math.abs(p.vel.z) * 0.5; }

  // Ground plane y = 0 safety
  if (p.pos.y < 0) {
    const impactSpeed = -p.vel.y;
    p.pos.y = 0;
    p.vel.y = 0;
    if (p.mode !== 'ground') {
      p.mode = 'ground';
      p.anchor = null;
      p.diving = false;
      pushEvent(p, 'land', { impactSpeed });
    }
  }

  // Update telemetry
  const surfNow = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.5);
  p.groundY = surfNow.y;
  p.altitude = Math.max(0, p.pos.y);
  p.speedKph = v3Len(p.vel) * 3.6;
  if (p.speedKph > p.maxSpeedKph) p.maxSpeedKph = p.speedKph;
}

function resolveCityCollisions(p, city, input, moveX, moveZ, hasMove) {
  for (const b of city.buildings) {
    // Check horizontal overlap with building AABB expanded by PLAYER_RADIUS
    const nearX = clamp(p.pos.x, b.minX, b.maxX);
    const nearZ = clamp(p.pos.z, b.minZ, b.maxZ);
    const dx = p.pos.x - nearX;
    const dz = p.pos.z - nearZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= PLAYER_RADIUS * PLAYER_RADIUS) continue;

    // Above roof?
    if (p.pos.y >= b.maxY - 0.85 && p.vel.y <= 2.5) {
      const impactSpeed = -p.vel.y;
      p.pos.y = b.maxY;
      p.vel.y = 0;
      if (p.mode === 'air' || p.mode === 'swing') {
        p.mode = 'ground';
        p.anchor = null;
        p.diving = false;
        pushEvent(p, 'land', { impactSpeed, building: b.id });
      }
      continue;
    }

    // Side wall hit! Compute push normal
    if (p.pos.y < b.maxY - 0.3) {
      let nx = 0, nz = 0, pen = 0;
      if (distSq > 1e-6) {
        const d = Math.sqrt(distSq);
        nx = dx / d;
        nz = dz / d;
        pen = PLAYER_RADIUS - d;
      } else {
        // Center is inside AABB -> eject along shallowest face
        const dMinX = Math.abs(p.pos.x - b.minX);
        const dMaxX = Math.abs(b.maxX - p.pos.x);
        const dMinZ = Math.abs(p.pos.z - b.minZ);
        const dMaxZ = Math.abs(b.maxZ - p.pos.z);
        const m = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
        if (m === dMinX) { nx = -1; pen = dMinX + PLAYER_RADIUS; }
        else if (m === dMaxX) { nx = 1; pen = dMaxX + PLAYER_RADIUS; }
        else if (m === dMinZ) { nz = -1; pen = dMinZ + PLAYER_RADIUS; }
        else { nz = 1; pen = dMaxZ + PLAYER_RADIUS; }
      }

      p.pos.x += nx * pen;
      p.pos.z += nz * pen;

      // Check seamless Wall-Crawl / Wall-Run stick!
      const pushingIntoWall = hasMove && (moveX * nx + moveZ * nz < -0.35);
      const wantsWallStick = p.wallCooldown <= 0 && b.maxY > 4 && (pushingIntoWall || (p.mode === 'air' && input.swingHeld));
      if (wantsWallStick && p.mode !== 'swing') {
        // Snap normal strictly to cardinal building face
        const wallN = Math.abs(nx) >= Math.abs(nz)
          ? { x: Math.sign(nx) || 1, y: 0, z: 0 }
          : { x: 0, y: 0, z: Math.sign(nz) || 1 };
        p.mode = 'wall';
        p.anchor = null;
        p.diving = false;
        p.wallNormal = wallN;
        p.wallBuilding = b;
        p.vel.x = 0; p.vel.z = 0;
        p.vel.y = Math.max(p.vel.y, 4);
        pushEvent(p, 'wall_stick', { building: b.id });
        return;
      }

      // Slide cleanly along building wall without losing tangential swing momentum!
      const vInto = p.vel.x * nx + p.vel.z * nz;
      if (vInto < 0) {
        p.vel.x -= nx * vInto;
        p.vel.z -= nz * vInto;
      }
    }
  }
}
