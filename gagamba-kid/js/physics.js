// Realistic Treyarch Spider-Man 2 (PS2) Viscoelastic Web-Slinging Physics,
// Dual-Web Elastic Slingshot, Unscripted Angle-Based Wall Faceplants,
// Vertical Wall-Climb / Wall-Run + Wall-Jumping, Car Catch & Crash, and 4-Hit Fist-Fight Combat!
// Pure JS (zero DOM dependencies) so it can be unit-tested headlessly in Node.js.

import {
  clamp, damp, dampAngle, lerp, v3Dist, v3Len,
} from './math.js';
import {
  CITY_HALF, findBestSwingAnchor, findBestZipTarget, findNearbyWall, getSurfaceBelow,
} from './city.js';

export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT = 1.34;
const GRAVITY = -29.5;
const AIR_DRAG_QUAD = 0.0038; // Realistic quadratic air resistance

// Viscoelastic spider-silk constants (Hooke's law + damping!)
const SILK_K = 42.0; // Spring stiffness (N / (kg*m))
const SILK_C = 6.8;  // Viscous radial damping (1/s)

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
    yaw: Math.PI,
    turnRate: 0,
    mode: 'ground', // 'ground' | 'air' | 'swing' | 'wall' | 'zip' | 'car_catch' | 'faceplant'
    perched: false,
    groundY: 0,
    ridingUfoId: 0,

    // Charge Jump (ground & wall)
    chargeJump: 0,
    chargeHolding: false,

    // Realistic 1-at-a-time, 2-Limit Mutual-Anchoring Web-Slinging!
    webs: [],           // Active anchored webs (strict max length 2): [{ anchor, restLen, targetRestLen, hand, shootProgress, stretch, age }]
    anchor: null,       // Mirror of primary/newest web anchor for HUD & telemetry
    secondAnchor: null, // Mirror of mutual partner web anchor when webs.length === 2
    secondRopeLen: 20,
    secondWebTimer: 0,
    previewAnchor: null,
    ropeLen: 22,
    targetRopeLen: 22,
    webStretch: 0,      // Peak elastic stretch delta across active webs
    webTension: 0,      // Normalized 0..1 tension for audio/HUD
    swingHand: 1,       // -1 left, +1 right (alternates on each single web shot)
    swingTime: 0,
    webShootProgress: 1,
    conveyorGlideTimer: 0,
    conveyorChain: 0,
    lastAnchorBuildingId: 0,
    lastReleaseTime: 10,
    lastReleasedAnchor: null,
    lastReleasedRopeLen: 20,
    swingBoostCooldown: 0,
    swingReleaseGrace: 0,

    // Unscripted Angle-Based Wall Faceplant!
    faceplantTimer: 0,
    faceplantDuration: 0.85,
    faceplantNormal: { x: 0, y: 0, z: 1 },
    faceplantBuilding: null,
    faceplantImpactSpeed: 0,
    faceplantAngleDeg: 0,
    faceplantCount: 0,

    // Web-Zip
    previewZip: null,
    zipTarget: null,
    zipTimer: 0,

    // Vertical Wall-Climb, Wall-Run & Wall-Jumping
    wallNormal: { x: 0, y: 0, z: 1 },
    wallBuilding: null,
    wallClimbInputX: 0,
    wallClimbInputY: 0,
    wallRunning: false,
    wallCooldown: 0,
    wallCornerCooldown: 0,
    wallRunSwingLock: false,
    wallJumpFlipTimer: 0,
    wallJumpChain: 0,
    lastWallBuildingId: 0,

    // Heroic Car / Jeepney Catch Stance & Crash
    caughtVehicle: null,
    carCatchTimer: 0,
    carCatchDuration: 1.32,
    carCatchPhase: 'none',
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

    // Hero Stats & Reflex Slow-Mo
    hp: 100,
    maxHp: 100,
    reflex: 100,
    maxReflex: 100,
    reflexActive: false,
    causticTimer: 0,      // Special Caustic Black Web-Shooter Powerup duration!
    maxCaustic: 25.0,
    heroPoints: 0,
    tokensCollected: 0,

    // 4-Hit Fist-Fight Brawler Combat & Spider-Sense Tingle
    comboStep: 0,
    comboResetTimer: 0,
    attackTimer: 0,
    attackCooldown: 0,
    heavyAttacking: false,
    hitstopTimer: 0,
    webShotTimer: 0,
    webShotCooldown: 0,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    tingleTimer: 0,
    hurtCooldown: 0,

    // Telemetry & Events
    speedKph: 0,
    maxSpeedKph: 0,
    altitude: 0,
    events: [],
  };
}

function pushEvent(p, type, data = {}) {
  p.events.push({ type, ...data });
}

function syncWebMirrors(p) {
  if (p.webs.length === 0) {
    p.anchor = null;
    p.secondAnchor = null;
    p.secondWebTimer = 0;
  } else if (p.webs.length === 1) {
    p.anchor = p.webs[0].anchor;
    p.ropeLen = p.webs[0].restLen;
    p.targetRopeLen = p.webs[0].targetRestLen;
    p.webShootProgress = p.webs[0].shootProgress;
    p.swingHand = p.webs[0].hand;
    p.secondAnchor = null;
    p.secondWebTimer = 0;
  } else {
    // webs[0] = older mutual anchor, webs[1] = newest anchor (strict max 2!)
    p.anchor = p.webs[1].anchor;
    p.ropeLen = p.webs[1].restLen;
    p.targetRopeLen = p.webs[1].targetRestLen;
    p.webShootProgress = p.webs[1].shootProgress;
    p.swingHand = p.webs[1].hand;
    p.secondAnchor = p.webs[0].anchor;
    p.secondRopeLen = p.webs[0].restLen;
    p.secondWebTimer = 1.0;
  }
}

function clearAllWebs(p) {
  if (p.webs.length > 0) {
    const last = p.webs[p.webs.length - 1];
    p.lastReleasedAnchor = { ...last.anchor };
    p.lastReleasedRopeLen = last.restLen;
    p.lastReleaseTime = 0;
  }
  p.webs.length = 0;
  p.webStretch = 0;
  p.webTension = 0;
  syncWebMirrors(p);
}

// Shoot strictly ONE web at a time; enforces hard 2-web mutual-anchoring limit (3rd shot drops oldest web!)
function shootSingleWeb(p, anchor, isChain = false) {
  const dist = v3Dist(p.pos, anchor);
  const hand = p.webs.length > 0 ? -p.webs[p.webs.length - 1].hand : (anchor.side < 0 ? -1 : 1);
  const isCaustic = p.causticTimer > 0;
  const newWeb = {
    anchor: { ...anchor },
    restLen: clamp(dist * 0.985, 8.5, 78),
    targetRestLen: clamp(dist * (isCaustic ? 0.85 : 0.88), 12.0, 34),
    hand,
    shootProgress: 0.08,
    stretch: 0,
    age: 0,
    caustic: isCaustic,
  };

  // Hard 2-web limit: firing a 3rd web detaches the oldest web cleanly!
  if (p.webs.length >= 2) {
    p.webs.shift();
  }
  p.webs.push(newWeb);

  p.mode = 'swing';
  p.perched = false;
  p.diving = false;
  p.chargeJump = 0;
  p.chargeHolding = false;
  p.wallBuilding = null;
  p.lastAnchorBuildingId = anchor.buildingId || 0;
  p.swingTime = 0;
  p.conveyorGlideTimer = 0;
  p.conveyorChain = isChain ? Math.min(p.conveyorChain + 1, 12) : Math.max(1, p.webs.length);
  syncWebMirrors(p);

  if (p.pendingStyle > 0) {
    const banked = Math.round(p.pendingStyle * (1 + Math.min(p.styleCombo, 6) * 0.25));
    p.heroPoints += banked;
    p.reflex = Math.min(p.maxReflex, p.reflex + 18);
    pushEvent(p, 'style_bank', { points: banked, combo: p.styleCombo });
    p.pendingStyle = 0;
  }

  pushEvent(p, 'web_attach', {
    anchor: { ...anchor },
    hand,
    webCount: p.webs.length,
    conveyorChain: p.conveyorChain,
    dualOverlap: p.webs.length === 2,
    caustic: isCaustic,
  });
}

// Apply Hooke's law viscoelastic spider-silk force for one anchored tether (supports moving UFO anchors!)
function applyElasticTether(p, anchor, restLen, dt, weight = 1.0, anchorVel = null) {
  const rx = p.pos.x - anchor.x;
  const ry = p.pos.y - anchor.y;
  const rz = p.pos.z - anchor.z;
  const dist = Math.hypot(rx, ry, rz) || 1e-4;
  if (dist <= restLen) return 0;

  const nx = rx / dist;
  const ny = ry / dist;
  const nz = rz / dist;
  const stretch = dist - restLen;
  const avx = anchorVel ? anchorVel.x : 0;
  const avy = anchorVel ? anchorVel.y : 0;
  const avz = anchorVel ? anchorVel.z : 0;
  const vRadial = (p.vel.x - avx) * nx + (p.vel.y - avy) * ny + (p.vel.z - avz) * nz;

  // Elastic tension pulls inward along -n; viscous damping arrests outward relative stretch cleanly
  const springAccel = SILK_K * stretch * weight;
  const dampAccel = vRadial > 0 ? SILK_C * vRadial * weight : SILK_C * 0.22 * vRadial * weight;
  const totalPull = Math.max(0, springAccel + dampAccel);

  p.vel.x -= nx * totalPull * dt;
  p.vel.y -= ny * totalPull * dt;
  p.vel.z -= nz * totalPull * dt;

  // Maximum physical silk elongation limit (prevents extreme dive clipping through floor)
  const maxAllowed = restLen + Math.min(2.6, restLen * 0.14);
  if (dist > maxAllowed) {
    p.pos.x = anchor.x + nx * maxAllowed;
    p.pos.y = anchor.y + ny * maxAllowed;
    p.pos.z = anchor.z + nz * maxAllowed;
    const outNow = (p.vel.x - avx) * nx + (p.vel.y - avy) * ny + (p.vel.z - avz) * nz;
    if (outNow > 0) {
      p.vel.x -= nx * outNow;
      p.vel.y -= ny * outNow;
      p.vel.z -= nz * outNow;
    }
  }

  return stretch;
}

function executeWallJump(p, nx, nz, contactX, contactY, contactZ, camFwd, charge = 0, buildingId = 0) {
  const awaySpd = 17.5 + charge * 13.0;
  const upSpd = 20.0 + charge * 13.5;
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
  p.wallCooldown = 0.22;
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
  if (p.carCatchCooldown > 0 || p.pos.y > 2.65 || p.mode === 'swing' || p.mode === 'zip' || p.mode === 'wall' || p.mode === 'car_catch' || p.mode === 'faceplant') {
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

    if (Math.abs(lateral) <= v.halfW + 0.92 && along >= -v.halfL * 0.75 && along <= v.halfL + 1.55) {
      clearAllWebs(p);
      p.mode = 'car_catch';
      p.perched = false;
      p.diving = false;
      p.chargeJump = 0;
      p.chargeHolding = false;
      p.caughtVehicle = v;
      p.carCatchTimer = 0;
      p.carCatchDuration = 1.32;
      p.carCatchPhase = 'impact';
      p.carCatchInitialSpeed = Math.max(v.speed, 15.5);
      p.carCrashedTriggered = false;

      v.caughtByPlayer = true;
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

  // Brief punch impact hitstop freeze (crunchy PS2 fist-fight feedback!)
  if (p.hitstopTimer > 0) {
    p.hitstopTimer = Math.max(0, p.hitstopTimer - dt);
    return;
  }

  // Timers
  p.lastReleaseTime = Math.min(10, p.lastReleaseTime + dt);
  if (p.swingBoostCooldown > 0) p.swingBoostCooldown = Math.max(0, p.swingBoostCooldown - dt);
  if (p.swingReleaseGrace > 0) p.swingReleaseGrace = Math.max(0, p.swingReleaseGrace - dt);
  if (p.conveyorGlideTimer > 0) p.conveyorGlideTimer = Math.max(0, p.conveyorGlideTimer - dt);
  if (p.wallCooldown > 0) p.wallCooldown = Math.max(0, p.wallCooldown - dt);
  if (p.wallCornerCooldown > 0) p.wallCornerCooldown = Math.max(0, p.wallCornerCooldown - dt);
  if (!input.swingHeld) p.wallRunSwingLock = false;
  if (p.wallJumpFlipTimer > 0) p.wallJumpFlipTimer = Math.max(0, p.wallJumpFlipTimer - dt);
  if (p.carCatchCooldown > 0) p.carCatchCooldown = Math.max(0, p.carCatchCooldown - dt);
  if (p.trickTimer > 0) p.trickTimer = Math.max(0, p.trickTimer - dt);
  if (p.trickCooldown > 0) p.trickCooldown = Math.max(0, p.trickCooldown - dt);
  if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.comboResetTimer > 0) {
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer <= 0) p.comboStep = 0;
  }
  if (p.webShotTimer > 0) p.webShotTimer = Math.max(0, p.webShotTimer - dt);
  if (p.webShotCooldown > 0) p.webShotCooldown = Math.max(0, p.webShotCooldown - dt);
  if (p.dodgeTimer > 0) p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
  if (p.dodgeCooldown > 0) p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
  if (p.tingleTimer > 0) p.tingleTimer = Math.max(0, p.tingleTimer - dt);
  if (p.hurtCooldown > 0) p.hurtCooldown = Math.max(0, p.hurtCooldown - dt);
  if (p.causticTimer > 0) p.causticTimer = Math.max(0, p.causticTimer - dt);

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
    ? { x: p.vel.x * 0.55 + camFwd.x * 0.45, y: 0, z: p.vel.z * 0.55 + camFwd.z * 0.45 }
    : (hasMove ? { x: moveX, y: 0, z: moveZ } : camFwd);

  p.previewAnchor = findBestSwingAnchor(city, p.pos, travelDir, -p.swingHand, p.conveyorGlideTimer > 0 ? p.lastAnchorBuildingId : 0);
  p.previewZip = findBestZipTarget(city, p.pos, lookDir3D);

  // === UNSCRIPTED ANGLE-BASED WALL FACEPLANT RECOVERY ===
  if (p.mode === 'faceplant') {
    p.faceplantTimer -= dt;
    const elapsed = p.faceplantDuration - p.faceplantTimer;
    // Brief 0.25s cartoon splat stick, then slowly slide limply down the skyscraper facade!
    if (elapsed > 0.25) {
      p.vel.y = lerp(p.vel.y, -4.8, clamp(dt * 4, 0, 1));
      p.pos.y = Math.max(0, p.pos.y + p.vel.y * dt);
    } else {
      p.vel.x = p.vel.y = p.vel.z = 0;
    }

    // Recovery backflip off wall if player taps Jump after initial splat!
    if (input.jumpPressed && elapsed > 0.26) {
      p.mode = 'air';
      p.vel.x = p.faceplantNormal.x * 11;
      p.vel.y = 13.5;
      p.vel.z = p.faceplantNormal.z * 11;
      p.wallCooldown = 0.35;
      p.wallJumpFlipTimer = 0.4;
      pushEvent(p, 'dodge');
    } else if (p.faceplantTimer <= 0 || p.pos.y <= 0.05) {
      // Peel & tumble backward off the wall!
      p.mode = p.pos.y <= 0.05 ? 'ground' : 'air';
      p.vel.x = p.faceplantNormal.x * 5.2;
      p.vel.y = p.pos.y <= 0.05 ? 0 : 3.0;
      p.vel.z = p.faceplantNormal.z * 5.2;
      p.wallCooldown = 0.45;
      p.faceplantBuilding = null;
    }

    p.groundY = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.5).y;
    p.altitude = Math.max(0, p.pos.y);
    p.speedKph = v3Len(p.vel) * 3.6;
    return;
  }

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
        p.carCatchPhase = 'impact';
        v.crumple = 0.16;
        v.pitch = -0.05;
        p.pos.x = v.x + fx * (v.halfL + 0.66);
        p.pos.z = v.z + fz * (v.halfL + 0.66);
        p.pos.y = 0;
        p.yaw = Math.atan2(-fx, -fz);
      } else if (t < 0.64) {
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
        v.pitch = -0.04 + skidT * 0.18;

        p.pos.x = v.x + fx * (v.halfL + 0.66);
        p.pos.z = v.z + fz * (v.halfL + 0.66);
        p.pos.y = 0;
        p.yaw = Math.atan2(-fx, -fz);
        p.vel.x = fx * curSpd;
        p.vel.y = 0;
        p.vel.z = fz * curSpd;
        pushEvent(p, 'car_skid', { x: p.pos.x, y: 0.14, z: p.pos.z, fx, fz });
      } else {
        p.carCatchPhase = 'crash';
        if (!p.carCrashedTriggered) {
          p.carCrashedTriggered = true;
          v.speed = 0;
          v.crashed = true;
          v.crumple = 1.0;
          v.crashTimer = 12.0;
          v.pitch = 0.56;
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
          v.y += v.crashBounceVel * dt;
          v.crashBounceVel -= 22 * dt;
          if (v.y < 0) {
            v.y = 0;
            v.crashBounceVel = Math.abs(v.crashBounceVel) > 2.2 ? -v.crashBounceVel * 0.35 : 0;
          }
          v.pitch = damp(v.pitch, 0.18, 3.8, dt);
        }
      }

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

  // Check if an oncoming car/jeepney bumps into Toto
  if (checkVehicleBumpAndCatch(p, city)) {
    p.groundY = 0;
    p.altitude = Math.max(0, p.pos.y);
    p.speedKph = v3Len(p.vel) * 3.6;
    return;
  }

  // === DODGE (works on ground or air, triggers Perfect Dodge Slow-Mo Counter if Gagamba-Sense tingled!) ===
  if (input.dodgePressed && p.dodgeCooldown <= 0 && p.mode !== 'swing') {
    p.dodgeTimer = 0.38;
    p.dodgeCooldown = 0.52;
    const dodgeDirX = hasMove ? moveX : -Math.sin(p.yaw);
    const dodgeDirZ = hasMove ? moveZ : -Math.cos(p.yaw);
    p.vel.x = dodgeDirX * 16.5;
    p.vel.z = dodgeDirZ * 16.5;
    p.vel.y = Math.max(p.vel.y, 7.8);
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

  // === FIST-FIGHT BRAWLER COMBAT: 4-HIT COMBO + HEAVY HAYMAKER ===
  if ((input.attackPressed || input.heavyAttackPressed) && p.attackCooldown <= 0 && p.mode !== 'swing' && p.mode !== 'zip') {
    const isHeavy = !!input.heavyAttackPressed;
    p.heavyAttacking = isHeavy;
    p.attackTimer = isHeavy ? 0.34 : 0.24;
    p.attackCooldown = isHeavy ? 0.42 : 0.25;
    p.comboStep = isHeavy ? 4 : ((p.comboStep % 4) + 1);
    p.comboResetTimer = 1.15;

    let target = null;
    let bestD = 9.0;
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
      if (dist > 1.85) {
        p.vel.x = (dx / dist) * 18;
        p.vel.z = (dz / dist) * 18;
      }
      // Crunchy 45ms impact hitstop on finishers & boss punches!
      if (p.comboStep >= 3 || isHeavy) {
        p.hitstopTimer = 0.042;
      }
      pushEvent(p, 'melee_hit', {
        enemyId: target.id,
        comboStep: p.comboStep,
        heavy: isHeavy,
        x: target.pos.x,
        y: target.pos.y + (target.isBoss ? 1.5 : 1.0),
        z: target.pos.z,
      });
    } else {
      // Allow smashing a UFO power core directly when riding on top of or hovering next to a Flying Saucer!
      let hitUfo = null;
      if (city.ufos) {
        let bestUD = 8.5;
        for (const u of city.ufos) {
          if (u.destroyed) continue;
          const d = Math.hypot(p.pos.x - u.x, p.pos.y - (u.y + 0.6), p.pos.z - u.z);
          if (d < bestUD) { bestUD = d; hitUfo = u; }
        }
      }
      if (hitUfo) {
        p.hitstopTimer = 0.04;
        pushEvent(p, 'ufo_melee_hit', {
          ufoId: hitUfo.id,
          comboStep: p.comboStep,
          heavy: isHeavy,
          x: hitUfo.x,
          y: hitUfo.y + 1.0,
          z: hitUfo.z,
        });
      } else {
        pushEvent(p, 'melee_whiff', { comboStep: p.comboStep, heavy: isHeavy });
      }
    }
  }

  // === 1-AT-A-TIME SECOND WEB SHOT (Press K/Web while swinging -> connects 2nd mutual anchor, strict max 2!) ===
  if (input.webShotPressed && p.webShotCooldown <= 0) {
    const isCaustic = p.causticTimer > 0;
    if (p.mode === 'swing' && p.webs.length > 0) {
      const latest = p.webs[p.webs.length - 1];
      const second = findBestSwingAnchor(city, p.pos, travelDir, -latest.hand, latest.anchor.buildingId, true);
      if (second) {
        shootSingleWeb(p, second, true);
        p.webShotCooldown = 0.28;
        pushEvent(p, 'dual_web_fire', { anchor: { ...second }, webCount: p.webs.length, caustic: isCaustic });
      }
    } else {
      p.webShotTimer = 0.22;
      p.webShotCooldown = isCaustic ? 0.28 : 0.34;
      let target = null;
      let bestD = isCaustic ? 34 : 28;
      for (const e of enemies) {
        if (e.defeated) continue;
        const d = v3Dist(p.pos, e.pos);
        if (d < bestD) { bestD = d; target = e; }
      }
      if (target) {
        p.yaw = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
        pushEvent(p, 'web_shot_hit', { enemyId: target.id, targetPos: { ...target.pos }, caustic: isCaustic });
      } else {
        // Also allow web-shooting directly onto overhead/nearby UFOs to sabotage cores or snag them!
        let ufoTarget = null;
        if (city.ufos) {
          let bestUD = isCaustic ? 58 : 52;
          for (const u of city.ufos) {
            if (u.destroyed) continue;
            const d = Math.hypot(u.x - p.pos.x, u.y - p.pos.y, u.z - p.pos.z);
            if (d < bestUD) { bestUD = d; ufoTarget = u; }
          }
        }
        if (ufoTarget) {
          p.yaw = Math.atan2(ufoTarget.x - p.pos.x, ufoTarget.z - p.pos.z);
          pushEvent(p, 'ufo_web_hit', {
            ufoId: ufoTarget.id,
            targetPos: { x: ufoTarget.x, y: ufoTarget.y - 0.5, z: ufoTarget.z },
            caustic: isCaustic,
          });
        } else {
          pushEvent(p, 'web_shot', {
            caustic: isCaustic,
            targetPos: {
              x: p.pos.x + Math.sin(p.yaw) * 18,
              y: p.pos.y + 1.2,
              z: p.pos.z + Math.cos(p.yaw) * 18,
            },
          });
        }
      }
    }
  }

  // === WEB-ZIP TO PERCH / ROOFTOP LEDGE / MOVING UFO DECK ===
  if (input.zipPressed && p.previewZip && p.mode !== 'zip') {
    clearAllWebs(p);
    p.mode = 'zip';
    p.diving = false;
    p.chargeJump = 0;
    p.chargeHolding = false;
    p.zipTarget = {
      x: p.previewZip.x,
      y: p.previewZip.y + 0.08,
      z: p.previewZip.z,
      kind: p.previewZip.kind || 'perch',
      ufoId: p.previewZip.ufoId || 0,
    };
    p.zipTimer = 0.85;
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

  // === INITIATE OR CHAIN VISCOELASTIC WEB-SWING OFF REAL BUILDINGS ===
  const wantsSwing = input.swingHeld && !p.wallRunSwingLock && p.mode !== 'zip' && p.mode !== 'wall';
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
        p.pos.y += 0.75;
        p.vel.y = Math.max(p.vel.y, 9.2);
        p.vel.x += travelDir.x * 6.0;
        p.vel.z += travelDir.z * 6.0;
      }
      shootSingleWeb(p, p.previewAnchor, p.conveyorChain > 0 && p.mode === 'air');
    }
  }

  // === MODE-SPECIFIC PHYSICS ===
  const startedInWall = p.mode === 'wall';
  if (p.mode === 'zip') {
    p.zipTimer -= dt;
    // Track moving UFO deck live during Web-Zip!
    if (p.zipTarget?.ufoId && city.ufos) {
      const u = city.ufos.find((x) => x.id === p.zipTarget.ufoId);
      if (!u || u.destroyed) {
        p.mode = 'air';
        p.zipTarget = null;
      } else {
        p.zipTarget.x = u.x;
        p.zipTarget.y = u.y + 0.78;
        p.zipTarget.z = u.z;
      }
    }
    if (p.mode === 'zip' && p.zipTarget) {
      const dx = p.zipTarget.x - p.pos.x;
      const dy = p.zipTarget.y - p.pos.y;
      const dz = p.zipTarget.z - p.pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 2.2 || p.zipTimer <= 0) {
        const landedUfoId = p.zipTarget.ufoId || 0;
        p.pos.x = p.zipTarget.x;
        p.pos.y = p.zipTarget.y;
        p.pos.z = p.zipTarget.z;
        p.vel.x *= 0.2;
        p.vel.y = 0;
        p.vel.z *= 0.2;
        p.mode = 'ground';
        p.perched = true;
        p.ridingUfoId = landedUfoId;
        p.zipTarget = null;
        if (landedUfoId) {
          p.heroPoints += 100;
          pushEvent(p, 'ufo_ride', { ufoId: landedUfoId, x: p.pos.x, y: p.pos.y, z: p.pos.z });
        } else {
          pushEvent(p, 'perch_land');
        }
      } else {
        const sp = 46;
        p.vel.x = (dx / dist) * sp;
        p.vel.y = (dy / dist) * sp;
        p.vel.z = (dz / dist) * sp;
        p.pos.x += p.vel.x * dt;
        p.pos.y += p.vel.y * dt;
        p.pos.z += p.vel.z * dt;
      }
    }
  } else if (p.mode === 'swing') {
    p.swingTime += dt;
    p.ridingUfoId = 0;
    // Update moving UFO anchor coordinates & velocities live each frame!
    for (let i = p.webs.length - 1; i >= 0; i--) {
      const w = p.webs[i];
      w.age += dt;
      w.shootProgress = Math.min(1, w.shootProgress + dt * 13.5);
      if (w.anchor.kind === 'ufo' && city.ufos) {
        const u = city.ufos.find((x) => x.id === w.anchor.ufoId);
        if (!u || u.destroyed) {
          p.webs.splice(i, 1);
        } else {
          w.anchor.x = u.x;
          w.anchor.y = u.y - 0.85;
          w.anchor.z = u.z;
          w.anchorVel = { x: u.vx, y: u.vy, z: u.vz };
        }
      } else {
        w.anchorVel = null;
      }
    }
    syncWebMirrors(p);

    // Manual release swing -> detaches active webs cleanly and launches Toto with elastic + pendulum momentum!
    if (!input.swingHeld || p.webs.length === 0) {
      p.mode = 'air';
      p.swingReleaseGrace = 0.25;
      const spd = v3Len(p.vel);
      if (p.vel.y > -2.5 && spd > 10) {
        const elasticBonus = clamp(p.webStretch * 3.4, 0, 5.8);
        const causticMult = p.causticTimer > 0 ? 1.15 : 1.0;
        const boost = clamp((spd * 0.22 + elasticBonus) * causticMult, 3.0, 13.8);
        p.vel.y += boost * 0.88;
        const hSpd = Math.hypot(p.vel.x, p.vel.z) || 1;
        p.vel.x += (p.vel.x / hSpd) * (boost * 0.42);
        p.vel.z += (p.vel.z / hSpd) * (boost * 0.42);
        p.styleCombo = Math.min(p.styleCombo + 1, 8);
        pushEvent(p, 'swing_launch', { speed: spd });
      } else {
        pushEvent(p, 'web_release');
      }
      clearAllWebs(p);
    } else {
      const newest = p.webs[p.webs.length - 1];

      // Mid-swing Web-Boost (Space tap -> reels active web lines!)
      if (input.jumpPressed && p.swingBoostCooldown <= 0) {
        p.swingBoostCooldown = 0.85;
        const toA = {
          x: newest.anchor.x - p.pos.x,
          y: newest.anchor.y - p.pos.y,
          z: newest.anchor.z - p.pos.z,
        };
        const rLen = v3Len(toA) || 1;
        const radial = { x: toA.x / rLen, y: toA.y / rLen, z: toA.z / rLen };
        let tx = p.vel.x, ty = p.vel.y, tz = p.vel.z;
        if (Math.hypot(tx, ty, tz) < 3) { tx = camFwd.x; ty = 0; tz = camFwd.z; }
        const dotR = tx * radial.x + ty * radial.y + tz * radial.z;
        tx -= radial.x * dotR; ty -= radial.y * dotR; tz -= radial.z * dotR;
        const tl = Math.hypot(tx, ty, tz) || 1;
        p.vel.x += (tx / tl) * 13.5;
        p.vel.y += (ty / tl) * 13.5 + 2.8;
        p.vel.z += (tz / tl) * 13.5;
        for (const w of p.webs) {
          w.restLen = Math.max(8, w.restLen - 2.4);
          w.targetRestLen = Math.max(9, w.targetRestLen - 2.4);
        }
        pushEvent(p, 'swing_boost');
      }

      // 2 substeps for numerically stable MUTUAL ANCHORING Hooke's-law physics (1 or 2 webs!)
      const subSteps = 2;
      const sdt = dt / subSteps;
      let peakStretch = 0;

      for (let s = 0; s < subSteps; s++) {
        p.vel.y += GRAVITY * sdt;

        const surf = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 1.5);
        const minSwingY = surf.y + 2.4;
        for (const w of p.webs) {
          const groundSafeRope = Math.max(8.5, w.anchor.y - minSwingY);
          const desiredRope = Math.min(w.targetRestLen, groundSafeRope);
          if (w.restLen > desiredRope) {
            w.restLen = damp(w.restLen, desiredRope, 4.2, sdt);
          }
        }

        // Compute effective mutual anchor center (single anchor for 1 web, true midpoint for 2 mutually anchored webs!)
        let effAx = 0, effAy = 0, effAz = 0;
        for (const w of p.webs) {
          effAx += w.anchor.x; effAy += w.anchor.y; effAz += w.anchor.z;
        }
        effAx /= p.webs.length; effAy /= p.webs.length; effAz /= p.webs.length;

        const rx = p.pos.x - effAx;
        const ry = p.pos.y - effAy;
        const rz = p.pos.z - effAz;
        const d = Math.hypot(rx, ry, rz) || 1;
        const rnx = rx / d, rny = ry / d, rnz = rz / d;

        const steerDirX = hasMove ? moveX : camFwd.x;
        const steerDirZ = hasMove ? moveZ : camFwd.z;
        const dotR = steerDirX * rnx + steerDirZ * rnz;
        let tx = steerDirX - rnx * dotR;
        let ty = -rny * dotR;
        let tz = steerDirZ - rnz * dotR;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;

        const nadirFactor = clamp(-rny * 1.15, 0.25, 1.0);
        const pumpAccel = (hasMove ? 18.5 : 6.0) * nadirFactor;
        p.vel.x += tx * pumpAccel * sdt;
        p.vel.y += ty * pumpAccel * sdt;
        p.vel.z += tz * pumpAccel * sdt;

        const sp = v3Len(p.vel);
        if (sp > 1) {
          const drag = AIR_DRAG_QUAD * sp;
          p.vel.x -= p.vel.x * drag * sdt;
          p.vel.y -= p.vel.y * drag * sdt;
          p.vel.z -= p.vel.z * drag * sdt;
        }

        p.pos.x += p.vel.x * sdt;
        p.pos.y += p.vel.y * sdt;
        p.pos.z += p.vel.z * sdt;

        // Apply true mutual viscoelastic tension from EVERY connected anchor (1 or 2 max, including moving UFOs!)
        for (const w of p.webs) {
          w.stretch = applyElasticTether(p, w.anchor, w.restLen, sdt, 1.0, w.anchorVel);
          if (w.stretch > peakStretch) peakStretch = w.stretch;
        }
      }

      p.webStretch = peakStretch;
      p.webTension = clamp(peakStretch / 2.0, 0, 1);
      syncWebMirrors(p);

      const prevYaw = p.yaw;
      if (Math.hypot(p.vel.x, p.vel.z) > 1.5) {
        p.yaw = dampAngle(p.yaw, Math.atan2(p.vel.x, p.vel.z), 10, dt);
      }
      p.turnRate = clamp((p.yaw - prevYaw) / Math.max(dt, 0.001), -6, 6);

      // If swinging past the oldest anchor's upswing apex while holding Swing,
      // detach that oldest web cleanly (1-at-a-time handoff) so momentum carries smoothly forward!
      const oldest = p.webs[0];
      const orx = p.pos.x - oldest.anchor.x;
      const orz = p.pos.z - oldest.anchor.z;
      const odist = v3Dist(p.pos, oldest.anchor) || 1;
      const hLen = Math.hypot(p.vel.x, p.vel.z) || 1;
      const pastHoriz = (orx * (p.vel.x / hLen) + orz * (p.vel.z / hLen)) / odist;
      const pastApex = (oldest.age > 0.55 && pastHoriz > 0.48 && p.vel.y > 4.2) || (p.pos.y > oldest.anchor.y + 1.8);
      if (pastApex) {
        const nextAnchor = findBestSwingAnchor(city, p.pos, travelDir, -newest.hand, newest.anchor.buildingId, true);
        if (p.webs.length === 2) {
          // Drop oldest anchor and keep swinging smoothly on the newer web!
          p.webs.shift();
          syncWebMirrors(p);
          pushEvent(p, 'conveyor_release', { chain: p.conveyorChain, speed: v3Len(p.vel) });
        } else if (nextAnchor || p.pos.y > oldest.anchor.y + 3.5) {
          clearAllWebs(p);
          p.mode = 'air';
          p.conveyorGlideTimer = 0.13;
          p.vel.y = Math.max(p.vel.y + 2.8, 8.5);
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
        // Right tangent looking AT the wall from behind Toto (camFwd = -wallNormal => camRight = (+wallNormal.z, 0, -wallNormal.x))
        const wallRight = { x: p.wallNormal.z, y: 0, z: -p.wallNormal.x };
        const crouchSlow = p.chargeHolding ? 0.25 : 1.0;
        const isWallRun = !!input.swingHeld && input.moveZ > 0.2;
        p.wallRunning = isWallRun;
        const climbSpeed = (isWallRun ? 16.5 : 8.6) * crouchSlow;
        const upInput = input.moveZ;
        const sideInput = input.moveX;
        p.wallClimbInputX = sideInput;
        p.wallClimbInputY = upInput;

        p.vel.x = wallRight.x * sideInput * climbSpeed;
        p.vel.y = upInput * climbSpeed;
        p.vel.z = wallRight.z * sideInput * climbSpeed;

        p.pos.x += p.vel.x * dt;
        p.pos.y += p.vel.y * dt;
        p.pos.z += p.vel.z * dt;

        // Smooth 90-degree corner wrap (or clamp during cooldown) — eliminates wall/air corner ping-pong loops!
        const inset = Math.min(0.45, Math.min(b.sx, b.sz) * 0.2);
        if (Math.abs(p.wallNormal.x) > 0.5) {
          p.pos.x = p.wallNormal.x > 0 ? b.maxX + PLAYER_RADIUS : b.minX - PLAYER_RADIUS;
          if (p.pos.z < b.minZ || p.pos.z > b.maxZ) {
            if (p.wallCornerCooldown <= 0 && Math.abs(sideInput) > 0.1) {
              const newNz = p.pos.z > b.maxZ ? 1 : -1;
              const prevNx = p.wallNormal.x;
              p.wallNormal = { x: 0, y: 0, z: newNz };
              p.pos.z = newNz > 0 ? b.maxZ + PLAYER_RADIUS : b.minZ - PLAYER_RADIUS;
              p.pos.x = clamp(prevNx > 0 ? b.maxX - inset : b.minX + inset, b.minX + inset, b.maxX - inset);
              p.wallCornerCooldown = 0.26;
            } else {
              p.pos.z = clamp(p.pos.z, b.minZ + 0.15, b.maxZ - 0.15);
            }
          }
        } else {
          p.pos.z = p.wallNormal.z > 0 ? b.maxZ + PLAYER_RADIUS : b.minZ - PLAYER_RADIUS;
          if (p.pos.x < b.minX || p.pos.x > b.maxX) {
            if (p.wallCornerCooldown <= 0 && Math.abs(sideInput) > 0.1) {
              const newNx = p.pos.x > b.maxX ? 1 : -1;
              const prevNz = p.wallNormal.z;
              p.wallNormal = { x: newNx, y: 0, z: 0 };
              p.pos.x = newNx > 0 ? b.maxX + PLAYER_RADIUS : b.minX - PLAYER_RADIUS;
              p.pos.z = clamp(prevNz > 0 ? b.maxZ - inset : b.minZ + inset, b.minZ + inset, b.maxZ - inset);
              p.wallCornerCooldown = 0.26;
            } else {
              p.pos.x = clamp(p.pos.x, b.minX + 0.15, b.maxX - 0.15);
            }
          }
        }

        if (p.pos.y >= b.maxY - 0.2) {
          // Clean rooftop vault onto roof without mid-vault web-shot yank or re-stick loop!
          const roofIn = Math.min(1.45, Math.min(b.sx, b.sz) * 0.35);
          p.pos.y = b.maxY + 0.08;
          p.pos.x = clamp(p.pos.x - p.wallNormal.x * roofIn, b.minX + 0.65, b.maxX - 0.65);
          p.pos.z = clamp(p.pos.z - p.wallNormal.z * roofIn, b.minZ + 0.65, b.maxZ - 0.65);
          p.vel.x = -p.wallNormal.x * 6.5;
          p.vel.y = 6.2;
          p.vel.z = -p.wallNormal.z * 6.5;
          p.mode = 'air';
          p.wallBuilding = null;
          p.wallRunning = false;
          p.wallCooldown = 0.55;
          p.conveyorGlideTimer = 0.35;
          if (input.swingHeld) p.wallRunSwingLock = true;
          pushEvent(p, 'roof_vault');
        } else if (p.pos.y <= 0.08 && upInput < -0.1) {
          // Clean bottom dismount with push-off & cooldown so ground/wall never loops!
          p.pos.x += p.wallNormal.x * 0.6;
          p.pos.z += p.wallNormal.z * 0.6;
          p.pos.y = 0;
          p.vel.x = p.wallNormal.x * 2.0;
          p.vel.y = 0;
          p.vel.z = p.wallNormal.z * 2.0;
          p.mode = 'ground';
          p.wallBuilding = null;
          p.wallRunning = false;
          p.wallCooldown = 0.50;
        } else if (p.pos.y < 0.05) {
          p.pos.y = 0.05;
        }
      }
    }
  } else if (p.mode === 'ground') {
    p.diving = false;
    p.conveyorChain = 0;
    p.wallJumpChain = 0;
    p.lastWallBuildingId = 0;
    p.webStretch = 0;
    p.webTension = 0;

    if (p.pendingStyle > 0) {
      const banked = Math.round(p.pendingStyle * (1 + Math.min(p.styleCombo, 6) * 0.25));
      p.heroPoints += banked;
      pushEvent(p, 'style_bank', { points: banked, combo: p.styleCombo });
      p.pendingStyle = 0;
    }
    p.styleCombo = 0;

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
      // Carry Toto along when riding on top of a gliding Flying-Saucer UFO!
      const ufoUnder = p.ridingUfoId && city.ufos
        ? city.ufos.find((u) => u.id === p.ridingUfoId && !u.destroyed)
        : null;
      if (ufoUnder) {
        p.pos.x += ufoUnder.vx * dt;
        p.pos.z += ufoUnder.vz * dt;
      }

      p.vel.y = 0;
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;

      const surf = getSurfaceBelow(city, p.pos.x, p.pos.z, p.pos.y + 0.85);
      if (p.pos.y - surf.y > 0.75) {
        p.mode = 'air';
        p.perched = false;
        p.ridingUfoId = 0;
      } else {
        p.pos.y = surf.y;
        p.groundY = surf.y;
        p.ridingUfoId = surf.ufo ? surf.ufo.id : 0;
      }
    }
  } else {
    // === AIR / FREEFALL / DIVE-BOMB / PROXIMITY WALL-KICK / AIR TRICKS ===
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
      p.vel.y += (GRAVITY - 30.0) * dt;
      if (hasMove) {
        p.vel.x += moveX * 14 * dt;
        p.vel.z += moveZ * 14 * dt;
      }
    } else {
      const effGrav = p.conveyorGlideTimer > 0 ? GRAVITY * 0.58 : GRAVITY;
      p.vel.y += effGrav * dt;
      if (hasMove) {
        p.vel.x += moveX * 13.5 * dt;
        p.vel.z += moveZ * 13.5 * dt;
      }
    }

    // Realistic quadratic air drag
    const spAir = v3Len(p.vel);
    if (spAir > 1) {
      const drag = AIR_DRAG_QUAD * spAir;
      p.vel.x -= p.vel.x * drag * dt;
      p.vel.y -= p.vel.y * drag * dt;
      p.vel.z -= p.vel.z * drag * dt;
    }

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

  // === BUILDING COLLISIONS: UNSCRIPTED ANGLE-BASED FACEPLANT vs CLEAN WALL-CLIMB ===
  if (!startedInWall && p.mode !== 'wall' && p.mode !== 'zip' && p.mode !== 'faceplant') {
    resolveCityCollisions(p, city, input, moveX, moveZ, hasMove);
  }

  // Allow landing directly onto a gliding UFO top deck from mid-air or swinging!
  if ((p.mode === 'air' || p.mode === 'swing') && p.vel.y <= 3.0 && city.ufos) {
    for (const u of city.ufos) {
      if (u.destroyed) continue;
      const deckY = u.y + 0.72;
      if (Math.hypot(p.pos.x - u.x, p.pos.z - u.z) <= u.radius * 0.94 && p.pos.y >= deckY - 0.9 && p.pos.y <= deckY + 0.85) {
        clearAllWebs(p);
        p.pos.y = deckY;
        p.vel.y = 0;
        p.mode = 'ground';
        p.diving = false;
        p.ridingUfoId = u.id;
        p.heroPoints += 100;
        pushEvent(p, 'ufo_ride', { ufoId: u.id, x: p.pos.x, y: p.pos.y, z: p.pos.z });
        break;
      }
    }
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
      clearAllWebs(p);
      p.mode = 'ground';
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
    if (p.pos.y > b.maxY + 0.45) continue;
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
        clearAllWebs(p);
        p.mode = 'ground';
        p.diving = false;
        pushEvent(p, 'land', { impactSpeed, building: b.id });
      }
      continue;
    }

    // Side wall hit!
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

      // Cardinal facade normal for clean physical angle calculation
      const wallN = Math.abs(nx) >= Math.abs(nz)
        ? { x: Math.sign(nx) || 1, y: 0, z: 0 }
        : { x: 0, y: 0, z: Math.sign(nz) || 1 };

      // Measure EXACT physical impact speed & incident angle against the skyscraper wall!
      const speedTotal = v3Len(p.vel);
      const vPerp = -(p.vel.x * wallN.x + p.vel.z * wallN.z); // Normal impact speed into wall
      const cosAngle = speedTotal > 0.5 ? clamp(vPerp / speedTotal, 0, 1) : 0; // 1.0 = dead head-on (0 deg), 0.0 = parallel graze (90 deg)
      const angleDeg = Math.round(Math.acos(cosAngle) * (180 / Math.PI));

      p.pos.x += nx * pen;
      p.pos.z += nz * pen;

      // === UNSCRIPTED ANGLE-BASED WALL FACEPLANT! ===
      // Purely emergent from bad swing/elastic angle: smashing into a wall head-on (cosAngle >= 0.58)
      // at high normal impact speed (or getting whipped during elastic dual-web transition!) SPLATTERS Toto!
      const elasticWhip = p.webStretch > 0.32 || !!p.secondAnchor || p.lastReleaseTime < 0.45;
      const minFaceplantSpeed = elasticWhip ? 10.5 : 13.5;
      const minHeadOnCos = elasticWhip ? 0.52 : 0.62;
      if ((p.mode === 'swing' || p.mode === 'air') && p.pos.y > 1.2 && vPerp >= minFaceplantSpeed && cosAngle >= minHeadOnCos) {
        clearAllWebs(p);
        p.mode = 'faceplant';
        p.diving = false;
        p.webStretch = 0;
        p.webTension = 0;
        p.pendingStyle = 0;
        p.styleCombo = 0;
        p.conveyorChain = 0;
        p.faceplantNormal = { ...wallN };
        p.faceplantBuilding = b;
        p.faceplantImpactSpeed = vPerp;
        p.faceplantAngleDeg = angleDeg;
        p.faceplantDuration = clamp(0.62 + vPerp * 0.016, 0.68, 1.15);
        p.faceplantTimer = p.faceplantDuration;
        p.faceplantCount += 1;
        p.vel.x = 0; p.vel.y = 0; p.vel.z = 0;

        pushEvent(p, 'wall_faceplant', {
          x: nearX + wallN.x * 0.12,
          y: p.pos.y + 0.85,
          z: nearZ + wallN.z * 0.12,
          nx: wallN.x,
          nz: wallN.z,
          impactKph: Math.round(vPerp * 3.6),
          angleDeg,
          elasticWhip,
        });
        return;
      }

      // Grazing / controlled contact -> clean Wall-Climb / Wall-Run transition!
      const pushingIntoWall = hasMove && (moveX * wallN.x + moveZ * wallN.z < -0.28);
      const movingIntoWall = vPerp > 1.4;
      const wantsWallStick = p.wallCooldown <= 0 && b.maxY > 4 && (pushingIntoWall || (p.mode === 'air' && movingIntoWall && (input.swingHeld || p.vel.y > -8)));
      if (wantsWallStick && (p.mode !== 'swing' || (pushingIntoWall && p.swingTime > 0.25))) {
        clearAllWebs(p);
        p.mode = 'wall';
        p.diving = false;
        p.wallNormal = wallN;
        p.wallBuilding = b;
        p.wallCornerCooldown = 0.16;
        p.wallClimbInputX = 0;
        p.wallClimbInputY = 0;
        if (Math.abs(wallN.x) > 0.5) {
          p.pos.x = wallN.x > 0 ? b.maxX + PLAYER_RADIUS : b.minX - PLAYER_RADIUS;
          p.pos.z = clamp(p.pos.z, b.minZ + 0.25, b.maxZ - 0.25);
        } else {
          p.pos.z = wallN.z > 0 ? b.maxZ + PLAYER_RADIUS : b.minZ - PLAYER_RADIUS;
          p.pos.x = clamp(p.pos.x, b.minX + 0.25, b.maxX - 0.25);
        }
        p.pos.y = Math.max(p.pos.y, 0.35);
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
