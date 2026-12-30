// Authentic Treyarch Spider-Man 2 (PS2) movement, smooth conveyor web-swinging,
// charge-jump, wall-crawl/wall-run + wall-jumping chains, dive-bomb slingshot,
// web-zip, air tricks, combat, and heroic one-arm Car/Jeepney Catch & Crash physics!
// Pure JS (zero DOM dependencies) so it can be unit-tested headlessly in Node.js.

import {
  clamp, damp, dampAngle, lerp, v3Dist, v3Len,
} from './math.js';
import {
  CITY_HALF, findBestSwingAnchor, findBestZipTarget, findNearbyWall, getSurfaceBelow,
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
    mode: 'ground', // 'ground' | 'air' | 'swing' | 'wall' | 'zip' | 'car_catch'
    perched: false,
    groundY: 0,

    // Charge Jump (works on BOTH ground & skyscraper walls!)
    chargeJump: 0,
    chargeHolding: false,

    // Smooth Conveyor Pendulum Web-Swinging (strictly attached to real buildings!)
    anchor: null,
    previewAnchor: null,
    ropeLen: 22,
    targetRopeLen: 22,
    swingHand: 1, // -1 left, +1 right (alternates down avenues)
    swingTime: 0,
    webShootProgress: 1, // 0..1 fast whip-out from Toto's wrist onto building facade!
    swingTensionBlend: 1, // Smooth conveyor catch ramp (zero velocity jerk)
    conveyorGlideTimer: 0, // Brief silky apex glide before auto-firing next building web!
    conveyorChain: 0, // Consecutive smooth building swings chained
    lastAnchorBuildingId: 0,
    swingBoostCooldown: 0,
    swingReleaseGrace: 0,

    // Web-Zip
    previewZip: null,
    zipTarget: null,
    zipTimer: 0,

    // Wall-Crawl, Wall-Run & Wall-Jumping Chains
    wallNormal: { x: 0, y: 0, z: 1 },
    wallBuilding: null,
    wallCooldown: 0,
    wallJumpFlipTimer: 0,
    wallJumpChain: 0,
    lastWallBuildingId: 0,

    // Heroic Car / Jeepney Catch Stance & Crash!
    caughtVehicle: null,
    carCatchTimer: 0,
    carCatchDuration: 1.32,
    carCatchPhase: 'none', // 'none' | 'impact' | 'skid' | 'crash'
    carCatchInitialSpeed: 16,
    carCrashedTriggered: false,
    carCatchCooldown: 0,
    carStopCount: 0,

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

function attachWebSwing(p, anchor, isConveyorChain = false) {
  p.mode = 'swing';
  p.perched = false;
  p.diving = false;
  p.chargeJump = 0;
  p.chargeHolding = false;
  p.wallBuilding = null;
  p.anchor = { ...anchor };
  p.lastAnchorBuildingId = anchor.buildingId || 0;
  p.swingHand = anchor.side < 0 ? -1 : 1;
  p.swingTime = 0;
  p.webShootProgress = 0.08; // Visibly shoots out from Toto's wrist to the building wall!
  p.swingTensionBlend = isConveyorChain ? 0.25 : 0.18;
  p.conveyorGlideTimer = 0;
  p.conveyorChain = isConveyorChain ? Math.min(p.conveyorChain + 1, 12) : 1;

  const dist = v3Dist(p.pos, p.anchor);
  // Start exact at current distance (zero stretch/jerk!), then smoothly conveyor-reel to ideal athletic arc length!
  p.ropeLen = clamp(dist, 9, 76);
  p.targetRopeLen = clamp(dist * 0.86, 13, 33);

  if (p.pendingStyle > 0) {
    const banked = Math.round(p.pendingStyle * (1 + Math.min(p.styleCombo, 6) * 0.25));
    p.heroPoints += banked;
    p.reflex = Math.min(p.maxReflex, p.reflex + 18);
    pushEvent(p, 'style_bank', { points: banked, combo: p.styleCombo });
    p.pendingStyle = 0;
  }
  pushEvent(p, 'web_attach', { anchor: { ...p.anchor }, hand: p.swingHand, conveyorChain: p.conveyorChain });
}

function executeWallJump(p, nx, nz, contactX, contactY, contactZ, camFwd, charge = 0, buildingId = 0) {
  const awaySpd = 17.5 + charge * 13.0;
  const upSpd = 20.0 + charge * 13.5;
  // Strip any component of camFwd pointing BACK into the wall so wall-jumps NEVER pull you back into the same building!
  let steerX = camFwd.x;
  let steerZ = camFwd.z;
  const intoWall = steerX * nx + steerZ * nz;
  if (intoWall < 0) {
    steerX -= nx * intoWall;
    steerZ -= nz * intoWall;
  }
  p.vel.x = nx * awaySpd + steerX * 7.5;
  p.vel.y = upSpd;
  p.vel.z = nz * awaySpd + steerZ * 7.5;
  p.yaw = Math.atan2(p.vel.x, p.vel.z);

  p.mode = 'air';
  p.wallBuilding = null;
  p.wallCooldown = 0.20;
  p.wallJumpFlipTimer = 0.44;
  p.chargeJump = 0;
  p.chargeHolding = false;

  if (buildingId && buildingId !== p.lastWallBuildingId) {
    p.wallJumpChain = Math.min(p.wallJumpChain + 1, 12);
  } else {
    p.wallJumpChain = Math.max(1, p.wallJumpChain);
  }
  p.lastWallBuildingId = buildingId;

  const pts = 75 + p.wallJumpChain * 40 + Math.round(charge * 90);
  p.heroPoints += pts;
  p.reflex = Math.min(p.maxReflex, p.reflex + 10);

  pushEvent(p, 'wall_jump', {
    x: contactX, y: contactY, z: contactZ,
    nx, nz,
    charged: charge,
    chain: p.wallJumpChain,
    points: pts,
  });
}

function checkVehicleBumpAndCatch(p, city) {
  if (p.carCatchCooldown > 0 || p.pos.y > 2.65 || p.mode === 'swing' || p.mode === 'zip' || p.mode === 'wall' || p.mode === 'car_catch') {
    return false;
  }
  for (const v of city.jeepneys) {
    if (v.crashed || v.caughtByPlayer || v.speed < 4.0) continue;
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const rx = fz;
    const rz = -fx;

    const dx = p.pos.x - v.x;
    const dz = p.pos.z - v.z;
    const along = dx * fx + dz * fz;
    const lateral = dx * rx + dz * rz;

    // Generous front bumper + body collision envelope so bumping into any moving car/jeepney always triggers the catch!
    if (Math.abs(lateral) <= v.halfW + 0.92 && along >= -v.halfL * 0.75 && along <= v.halfL + 1.55) {
      p.mode = 'car_catch';
      p.perched = false;
      p.diving = false;
      p.chargeJump = 0;
      p.chargeHolding = false;
      p.anchor = null;
      p.caughtVehicle = v;
      p.carCatchTimer = 0;
      p.carCatchDuration = 1.32;
      p.carCatchPhase = 'impact';
      p.carCatchInitialSpeed = Math.max(v.speed, 15.5);
      p.carCrashedTriggered = false;

      v.caughtByPlayer = true;
      // Snap Toto cleanly right in front of the oncoming bumper facing directly INTO the car!
      p.pos.x = v.x + fx * (v.halfL + 0.66);
      p.pos.z = v.z + fz * (v.halfL + 0.66);
      p.pos.y = 0;
      p.yaw = Math.atan2(-fx, -fz);
      p.vel.x = fx * p.carCatchInitialSpeed;
      p.vel.y = 0;
      p.vel.z = fz * p.carCatchInitialSpeed;

      pushEvent(p, 'car_catch_start', {
        vehicleId: v.id,
        kind: v.kind,
        x: p.pos.x, y: 0.95, z: p.pos.z,
      });
      return true;
    }
  }
  return false;
}

export function stepPlayerPhysics(p, input, city, camYaw, camPitch, dt, enemies = []) {
  p.events.length = 0;

  // Timers
  if (p.swingBoostCooldown > 0) p.swingBoostCooldown = Math.max(0, p.swingBoostCooldown - dt);
  if (p.swingReleaseGrace > 0) p.swingReleaseGrace = Math.max(0, p.swingReleaseGrace - dt);
  if (p.conveyorGlideTimer > 0) p.conveyorGlideTimer = Math.max(0, p.conveyorGlideTimer - dt);
  if (p.wallCooldown > 0) p.wallCooldown = Math.max(0, p.wallCooldown - dt);
  if (p.wallJumpFlipTimer > 0) p.wallJumpFlipTimer = Math.max(0, p.wallJumpFlipTimer - dt);
  if (p.carCatchCooldown > 0) p.carCatchCooldown = Math.max(0, p.carCatchCooldown - dt);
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

  // Live anchor & zip previews (strictly real unobstructed building surfaces!)
  const travelDir = Math.hypot(p.vel.x, p.vel.z) > 4.5
    ? { x: p.vel.x * 0.6 + camFwd.x * 0.4, y: 0, z: p.vel.z * 0.6 + camFwd.z * 0.4 }
    : (hasMove ? { x: moveX, y: 0, z: moveZ } : camFwd);

  p.previewAnchor = findBestSwingAnchor(city, p.pos, travelDir, -p.swingHand, p.conveyorGlideTimer > 0 ? p.lastAnchorBuildingId : 0);
  p.previewZip = findBestZipTarget(city, p.pos, lookDir3D);

  // === 3-BEAT CINEMATIC HEROIC CAR / JEEPNEY CATCH STANCE & CRASH ===
  if (p.mode === 'car_catch') {
    const v = p.caughtVehicle;
    if (!v) {
      p.mode = 'ground';
      p.carCatchPhase = 'none';
    } else {
      p.carCatchTimer += dt;
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const t = clamp(p.carCatchTimer / p.carCatchDuration, 0, 1);

      if (t < 0.11) {
        // BEAT 1: Impact catch hitstop! Palm slams flat onto the oncoming grille!
        p.carCatchPhase = 'impact';
        v.crumple = 0.16;
        v.pitch = -0.05;
        p.pos.x = v.x + fx * (v.halfL + 0.66);
        p.pos.z = v.z + fz * (v.halfL + 0.66);
        p.pos.y = 0;
        p.yaw = Math.atan2(-fx, -fz);
      } else if (t < 0.64) {
        // BEAT 2: Braced skid-stop resistance — sneakers/tsinelas carve smoking sparks into the asphalt!
        p.carCatchPhase = 'skid';
        const skidT = (t - 0.11) / 0.53;
        const curSpd = p.carCatchInitialSpeed * Math.pow(1 - skidT, 1.35);
        v.speed = curSpd;
        if (v.freeDriving) {
          v.x += fx * curSpd * dt;
          v.z += fz * curSpd * dt;
        } else {
          v.pos += v.dir * curSpd * dt;
          if (v.alongZ) { v.x = v.roadCoord + v.laneOffset; v.z = v.pos; }
          else { v.x = v.pos; v.z = v.roadCoord + v.laneOffset; }
        }
        v.crumple = 0.16 + skidT * 0.44;
        v.pitch = -0.04 + skidT * 0.18; // Rear end begins lifting under fierce braking torque!

        p.pos.x = v.x + fx * (v.halfL + 0.66);
        p.pos.z = v.z + fz * (v.halfL + 0.66);
        p.pos.y = 0;
        p.yaw = Math.atan2(-fx, -fz);
        p.vel.x = fx * curSpd;
        p.vel.y = 0;
        p.vel.z = fz * curSpd;
        pushEvent(p, 'car_skid', { x: p.pos.x, y: 0.14, z: p.pos.z, fx, fz });
      } else {
        // BEAT 3: ARM-THRUST TOTAL CRASH SLAM! Rear wheels fly up & car slams down crumpled & smoking!
        p.carCatchPhase = 'crash';
        if (!p.carCrashedTriggered) {
          p.carCrashedTriggered = true;
          v.speed = 0;
          v.crashed = true;
          v.crumple = 1.0;
          v.crashTimer = 12.0;
          v.pitch = 0.56; // Dramatic rear-end flip up off Toto's palm!
          v.roll = (v.id % 2 === 0 ? 1 : -1) * 0.18;
          v.crashBounceVel = 6.2;
          p.vel.x = 0; p.vel.y = 0; p.vel.z = 0;
          p.carStopCount += 1;
          p.heroPoints += 250;
          p.reflex = Math.min(p.maxReflex, p.reflex + 30);
          pushEvent(p, 'car_crash', {
            vehicleId: v.id,
            kind: v.kind,
            x: v.x + fx * v.halfL,
            y: 1.05,
            z: v.z + fz * v.halfL,
            fx, fz,
            points: 250,
          });
        } else {
          // Animate dramatic crash bounce & pitch settle while Toto holds heroic victory stance!
          v.y += v.crashBounceVel * dt;
          v.crashBounceVel -= 22 * dt;
          if (v.y < 0) {
            v.y = 0;
            v.crashBounceVel = Math.abs(v.crashBounceVel) > 2.2 ? -v.crashBounceVel * 0.35 : 0;
          }
          v.pitch = damp(v.pitch, 0.18, 3.8, dt);
        }
      }

      // Allow stylish backflip jump right off the crashed car hood after crash, or auto-release after hero stance!
      if (input.jumpPressed && t >= 0.62) {
        v.caughtByPlayer = false;
        p.caughtVehicle = null;
        p.carCatchPhase = 'none';
        p.carCatchCooldown = 1.5;
        p.mode = 'air';
        p.vel.x = fx * 8 + camFwd.x * 6;
        p.vel.y = 18.5;
        p.vel.z = fz * 8 + camFwd.z * 6;
        p.wallJumpFlipTimer = 0.44;
        pushEvent(p, 'jump', { charged: 0.65 });
      } else if (t >= 1.0) {
        v.caughtByPlayer = false;
        p.caughtVehicle = null;
        p.carCatchPhase = 'none';
        p.carCatchCooldown = 1.5;
        p.mode = 'ground';
      }
    }

    p.groundY = 0;
    p.altitude = Math.max(0, p.pos.y);
    p.speedKph = v3Len(p.vel) * 3.6;
    if (p.speedKph > p.maxSpeedKph) p.maxSpeedKph = p.speedKph;
    return;
  }

  // Check if an oncoming car/jeepney bumps into Toto right now!
  if (checkVehicleBumpAndCatch(p, city)) {
    p.groundY = 0;
    p.altitude = Math.max(0, p.pos.y);
    p.speedKph = v3Len(p.vel) * 3.6;
    return;
  }

  // === DODGE ===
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

  // === INITIATE OR CONVEYOR-CHAIN PENDULUM WEB-SWING OFF REAL BUILDINGS ===
  const wantsSwing = input.swingHeld && p.mode !== 'zip' && p.mode !== 'wall';
  if (wantsSwing && p.mode !== 'swing' && p.previewAnchor && p.conveyorGlideTimer <= 0) {
    const nearFrontWall = hasMove && city.buildings.some((b) => {
      if (p.pos.y >= b.maxY - 0.5) return false;
      const nx = clamp(p.pos.x + moveX * 0.65, b.minX, b.maxX);
      const nz = clamp(p.pos.z + moveZ * 0.65, b.minZ, b.maxZ);
      return Math.hypot(p.pos.x + moveX * 0.65 - nx, p.pos.z + moveZ * 0.65 - nz) < PLAYER_RADIUS * 0.9;
    });
    const canStartSwing = !nearFrontWall && (p.mode === 'air' || (p.mode === 'ground' && input.swingJustPressed));
    if (canStartSwing) {
      if (p.mode === 'ground') {
        p.pos.y += 0.7;
        p.vel.y = Math.max(p.vel.y, 9.0);
        p.vel.x += travelDir.x * 6.5;
        p.vel.z += travelDir.z * 6.5;
      }
      attachWebSwing(p, p.previewAnchor, p.conveyorChain > 0 && p.mode === 'air');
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
    p.webShootProgress = Math.min(1, p.webShootProgress + dt * 12.5);
    p.swingTensionBlend = Math.min(1, p.swingTensionBlend + dt * 7.5);

    // Manual release swing -> Treyarch Spider-Man 2 upward momentum launch!
    if (!input.swingHeld || !p.anchor) {
      p.mode = 'air';
      p.swingReleaseGrace = 0.25;
      const spd = v3Len(p.vel);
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

      // Gravity + smooth muscular downswing acceleration
      p.vel.y += (GRAVITY - (p.vel.y < 0 ? 7.2 : 0)) * dt;

      // Smooth critically-damped conveyor winch & ground-clearance reel-in (zero jerk!)
      const surf = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 1.5);
      const minSwingY = surf.y + 2.8;
      const groundSafeRope = Math.max(9, p.anchor.y - minSwingY);
      const desiredRope = Math.min(p.targetRopeLen, groundSafeRope);
      if (p.ropeLen > desiredRope) {
        p.ropeLen = damp(p.ropeLen, desiredRope, 4.8, dt);
      }

      // TRUE SMOOTH CONVEYOR TANGENTIAL FLOW along the real building pendulum arc!
      const steerDirX = hasMove ? moveX : camFwd.x;
      const steerDirZ = hasMove ? moveZ : camFwd.z;
      const curRx = p.pos.x - p.anchor.x;
      const curRy = p.pos.y - p.anchor.y;
      const curRz = p.pos.z - p.anchor.z;
      const curD = Math.hypot(curRx, curRy, curRz) || 1;
      const rnx = curRx / curD, rny = curRy / curD, rnz = curRz / curD;

      // Project desired travel direction strictly perpendicular to rope (pure pendulum conveyor tangent!)
      const dotSteerR = steerDirX * rnx + steerDirZ * rnz;
      let tangX = steerDirX - rnx * dotSteerR;
      let tangY = -rny * dotSteerR;
      let tangZ = steerDirZ - rnz * dotSteerR;
      const tangLen = Math.hypot(tangX, tangY, tangZ) || 1;
      tangX /= tangLen; tangY /= tangLen; tangZ /= tangLen;

      // Smooth conveyor speed floor & continuous tangential glide (feels silky & effortless, never stalls!)
      const targetCruise = 25.0 + Math.min(p.conveyorChain, 6) * 2.2;
      const currentAlongT = p.vel.x * tangX + p.vel.y * tangY + p.vel.z * tangZ;
      const conveyorDrive = currentAlongT < targetCruise ? clamp((targetCruise - currentAlongT) * 2.6, 8.0, 26.0) : 7.5;
      p.vel.x += tangX * conveyorDrive * dt;
      p.vel.y += tangY * conveyorDrive * dt;
      p.vel.z += tangZ * conveyorDrive * dt;

      // Gentle wall-clearance cushion along the anchored building's outward normal so swings flow cleanly down avenues!
      const anx = p.anchor.nx || 0;
      const anz = p.anchor.nz || 0;
      if (anx !== 0 || anz !== 0) {
        const distFromFace = (p.pos.x - p.anchor.x) * anx + (p.pos.z - p.anchor.z) * anz;
        if (distFromFace < 7.2) {
          const push = (7.2 - distFromFace) * 4.2 * dt;
          p.vel.x += anx * push;
          p.vel.z += anz * push;
        }
      }

      // Integrate candidate position
      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += p.vel.z * dt;

      // Smooth pendulum radial constraint (zero abrupt snap on catch!)
      const rx = p.pos.x - p.anchor.x;
      const ry = p.pos.y - p.anchor.y;
      const rz = p.pos.z - p.anchor.z;
      const dist = Math.hypot(rx, ry, rz) || 1e-4;
      const nx = rx / dist, ny = ry / dist, nz = rz / dist;

      if (dist >= p.ropeLen) {
        p.pos.x = p.anchor.x + nx * p.ropeLen;
        p.pos.y = p.anchor.y + ny * p.ropeLen;
        p.pos.z = p.anchor.z + nz * p.ropeLen;

        const outward = p.vel.x * nx + p.vel.y * ny + p.vel.z * nz;
        if (outward > 0) {
          // Smooth conveyor velocity redirection: converts dive/fall energy smoothly into forward swing speed!
          const redirectFactor = lerp(0.85, 1.0, p.swingTensionBlend);
          p.vel.x -= nx * outward * redirectFactor;
          p.vel.y -= ny * outward * redirectFactor;
          p.vel.z -= nz * outward * redirectFactor;
        }

        // Smooth conveyor bottom-arc glide acceleration (~80..115 KPH natural rhythm!)
        if (ny < -0.4) {
          const spd = v3Len(p.vel);
          if (spd > 2 && spd < 32) {
            const pump = (5.2 + Math.min(p.conveyorChain, 5) * 0.45) * dt;
            p.vel.x += (p.vel.x / spd) * pump;
            p.vel.y += (p.vel.y / spd) * pump;
            p.vel.z += (p.vel.z / spd) * pump;
          }
        }
      }

      // Smooth aerodynamic drag above cruise speed (~115 KPH); boosts & dives surge up to 165 KPH!
      const sp = v3Len(p.vel);
      if (sp > 32) {
        const excess = sp - 32;
        const damped = 32 + excess * Math.exp(-1.4 * dt);
        const k = Math.min(damped, 46) / sp;
        p.vel.x *= k; p.vel.y *= k; p.vel.z *= k;
      }

      // Orient Toto smoothly along swing direction
      const prevYaw = p.yaw;
      if (Math.hypot(p.vel.x, p.vel.z) > 1.5) {
        const targetYaw = Math.atan2(p.vel.x, p.vel.z);
        p.yaw = dampAngle(p.yaw, targetYaw, 10, dt);
      }
      p.turnRate = clamp((p.yaw - prevYaw) / Math.max(dt, 0.001), -6, 6);

      // SMOOTH CONVEYOR AUTO-CHAIN:
      // Once Toto sweeps past the building's front upswing sweet-spot while still holding Swing,
      // smoothly release into a silky 0.13s apex glide and auto-shoot onto the NEXT skyscraper ahead!
      const hDirLen = Math.hypot(p.vel.x, p.vel.z) || 1;
      const pastBuildingHoriz = (rx * (p.vel.x / hDirLen) + rz * (p.vel.z / hDirLen)) / dist;
      const pastApex = (p.swingTime > 0.52 && pastBuildingHoriz > 0.48 && p.vel.y > 4.2) || (p.pos.y > p.anchor.y + 1.5);
      if (pastApex) {
        const nextAnchor = findBestSwingAnchor(city, p.pos, travelDir, -p.swingHand, p.lastAnchorBuildingId);
        if (nextAnchor || p.pos.y > p.anchor.y + 3.5) {
          p.mode = 'air';
          p.anchor = null;
          p.conveyorGlideTimer = 0.13; // Brief airy float before next building THWIP!
          p.vel.y = Math.max(p.vel.y + 3.2, 8.5);
          p.styleCombo = Math.min(p.styleCombo + 1, 8);
          p.heroPoints += 25 * Math.min(p.conveyorChain, 5);
          pushEvent(p, 'conveyor_release', { chain: p.conveyorChain, speed: v3Len(p.vel) });
        }
      }
    }
  } else if (p.mode === 'wall') {
    const b = p.wallBuilding;
    if (!b) {
      p.mode = 'air';
    } else {
      // Charge Wall-Jump! Hold Space on wall -> crouch-coil -> release to rocket across avenues!
      if (input.jumpHeld) {
        p.chargeHolding = true;
        p.chargeJump = clamp(p.chargeJump + dt * 1.4, 0, 1);
      } else if (p.chargeHolding) {
        const charge = p.chargeJump;
        executeWallJump(
          p,
          p.wallNormal.x, p.wallNormal.z,
          p.pos.x - p.wallNormal.x * PLAYER_RADIUS,
          p.pos.y + 0.65,
          p.pos.z - p.wallNormal.z * PLAYER_RADIUS,
          camFwd,
          charge,
          b.id,
        );
      }

      if (p.mode === 'wall') {
        const wallRight = { x: p.wallNormal.z, y: 0, z: -p.wallNormal.x };
        const crouchSlow = p.chargeHolding ? 0.25 : 1.0;
        const climbSpeed = (input.swingHeld ? 16.5 : 9.4) * crouchSlow;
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
      }
    }
  } else if (p.mode === 'ground') {
    p.diving = false;
    p.conveyorChain = 0;
    p.wallJumpChain = 0;
    p.lastWallBuildingId = 0;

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
    // === AIR / FREEFALL / DIVE-BOMB / PROXIMITY WALL-KICK / AIR TRICKS ===
    // Snappy Proximity Wall-Jump: tap Space within 2.15m of ANY skyscraper wall to kick off & chain alleys!
    if (input.jumpPressed && p.wallCooldown <= 0) {
      const nearbyWall = findNearbyWall(city, p.pos, 2.15);
      if (nearbyWall) {
        executeWallJump(
          p,
          nearbyWall.nx, nearbyWall.nz,
          nearbyWall.contactX, nearbyWall.contactY, nearbyWall.contactZ,
          camFwd,
          0.25,
          nearbyWall.building.id,
        );
      }
    }

    p.diving = !!input.diveHeld && p.vel.y < 14;
    if (p.diving) {
      p.vel.y += (GRAVITY - 34.0) * dt;
      if (p.vel.y < -48) p.vel.y = -48;
      if (hasMove) {
        p.vel.x += moveX * 14 * dt;
        p.vel.z += moveZ * 14 * dt;
      }
    } else {
      // Gentle lower gravity during silky 0.13s conveyor apex glide!
      const effGrav = p.conveyorGlideTimer > 0 ? GRAVITY * 0.55 : GRAVITY;
      p.vel.y += effGrav * dt;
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
      p.vel.y = Math.max(p.vel.y, 4.5);
      pushEvent(p, 'trick', { trickType: p.trickType, name: TRICK_NAMES[p.trickType], points: pts, combo: p.styleCombo });
    }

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

  // City outer perimeter soft turnaround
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

  // Telemetry
  const surfNow = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.5);
  p.groundY = surfNow.y;
  p.altitude = Math.max(0, p.pos.y);
  p.speedKph = v3Len(p.vel) * 3.6;
  if (p.speedKph > p.maxSpeedKph) p.maxSpeedKph = p.speedKph;
}

function resolveCityCollisions(p, city, input, moveX, moveZ, hasMove) {
  for (const b of city.buildings) {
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

    // Side wall hit
    if (p.pos.y < b.maxY - 0.3) {
      let nx = 0, nz = 0, pen = 0;
      if (distSq > 1e-6) {
        const d = Math.sqrt(distSq);
        nx = dx / d;
        nz = dz / d;
        pen = PLAYER_RADIUS - d;
      } else {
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

      const pushingIntoWall = hasMove && (moveX * nx + moveZ * nz < -0.28);
      const wantsWallStick = p.wallCooldown <= 0 && b.maxY > 4 && (pushingIntoWall || (p.mode === 'air' && (input.swingHeld || p.vel.y > -8)));
      if (wantsWallStick && (p.mode !== 'swing' || (pushingIntoWall && p.swingTime > 0.25))) {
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

      const vInto = p.vel.x * nx + p.vel.z * nz;
      if (vInto < 0) {
        p.vel.x -= nx * vInto;
        p.vel.z -= nz * vInto;
      }
    }
  }
}
