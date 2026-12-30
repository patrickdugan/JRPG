import assert from 'node:assert/strict';
import { generateCity, findBestSwingAnchor, findBestZipTarget, updateCityActors } from '../site/js/city.js';
import { createPlayerState, stepPlayerPhysics } from '../site/js/physics.js';
import { createMissionManager, MISSION_TYPES, startMission, updateMissions } from '../site/js/missions.js';
import { v3Dist } from '../site/js/math.js';

function blankInput(overrides = {}) {
  return {
    moveX: 0,
    moveZ: 0,
    swingHeld: false,
    swingJustPressed: false,
    jumpHeld: false,
    jumpPressed: false,
    zipPressed: false,
    diveHeld: false,
    attackPressed: false,
    webShotPressed: false,
    dodgePressed: false,
    reflexTogglePressed: false,
    trickPressed: 0,
    ...overrides,
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const city = generateCity();

test('City builds dense New Manila vertical skyline, Kalye Spire, 20 cars/jeepneys, pedestrians, and 18 tokens', () => {
  assert.ok(city.buildings.length >= 70, `Expected >= 70 buildings, got ${city.buildings.length}`);
  assert.ok(city.spirePos.y >= 115, `Expected Kalye Spire >= 115m, got ${city.spirePos.y}`);
  assert.equal(city.jeepneys.length, 20);
  assert.ok(city.jeepneys.some((v) => v.kind === 'car'), 'Should include street cars/taxis');
  assert.ok(city.jeepneys.some((v) => v.kind === 'jeepney'), 'Should include jeepneys');
  assert.equal(city.pedestrians.length, 28);
  assert.equal(city.tokens.length, 18);
  // Living actors update cleanly
  const j0Before = city.jeepneys[0].pos;
  updateCityActors(city, { x: 0, y: 0, z: 0 }, 0, 0.5);
  assert.notEqual(city.jeepneys[0].pos, j0Before);
});

test('Charge Jump launches Toto significantly higher than uncharged tap jump', () => {
  const pTap = createPlayerState();
  stepPlayerPhysics(pTap, blankInput({ jumpHeld: true, jumpPressed: true }), city, Math.PI, -0.1, 0.05);
  stepPlayerPhysics(pTap, blankInput({ jumpHeld: false }), city, Math.PI, -0.1, 0.016);
  const tapVy = pTap.vel.y;

  const pCharged = createPlayerState();
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(pCharged, blankInput({ jumpHeld: true, jumpPressed: i === 0 }), city, Math.PI, -0.1, 0.016);
  }
  assert.ok(pCharged.chargeJump > 0.9, `Expected near-full charge, got ${pCharged.chargeJump}`);
  stepPlayerPhysics(pCharged, blankInput({ jumpHeld: false }), city, Math.PI, -0.1, 0.016);
  assert.ok(pCharged.vel.y > tapVy + 12, `Expected charged jump (${pCharged.vel.y}) >> tap jump (${tapVy})`);
});

test('Real Building Anchor Pendulum Swinging attaches to real buildings, conserves arc, and boosts on release', () => {
  const p = createPlayerState();
  // Put Toto airborne down a bustling avenue flanked by towers
  p.pos = { x: 29, y: 24, z: 0 };
  p.vel = { x: 0, y: -2, z: -16 };
  p.mode = 'air';

  const anchor = findBestSwingAnchor(city, p.pos, { x: 0, y: 0, z: -1 }, 1);
  assert.ok(anchor, 'Should find real skyscraper swing anchor down avenue');
  const b = city.buildings.find((x) => x.id === anchor.buildingId);
  assert.ok(b, 'Anchor must belong to an actual building in the city');
  // Verify anchor point lies strictly on or inside building surface bounds (never thin air!)
  assert.ok(anchor.x >= b.minX - 0.05 && anchor.x <= b.maxX + 0.05, 'Anchor X on building');
  assert.ok(anchor.z >= b.minZ - 0.05 && anchor.z <= b.maxZ + 0.05, 'Anchor Z on building');
  assert.ok(anchor.y <= b.maxY + 0.05 && anchor.y > p.pos.y, 'Anchor Y on building above player');

  // Attach swing and hold for 0.8s
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true, swingJustPressed: true }), city, Math.PI, -0.1, 0.016);
  assert.equal(p.mode, 'swing');
  assert.ok(p.anchor, 'Active anchor should be locked');

  let maxRopeOverflow = 0;
  for (let i = 0; i < 45; i++) {
    stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true }), city, Math.PI, -0.1, 0.016);
    if (p.mode === 'swing' && p.anchor) {
      const dist = v3Dist(p.pos, p.anchor);
      maxRopeOverflow = Math.max(maxRopeOverflow, dist - p.ropeLen);
    }
  }
  assert.ok(maxRopeOverflow < 0.25, `Pendulum cable must remain taut without stretching (overflow=${maxRopeOverflow})`);
  assert.ok(p.speedKph > 55, `Expected exhilarating swing speed > 55 KPH, got ${p.speedKph.toFixed(1)}`);

  // Trigger mid-swing Web-Boost!
  const speedBeforeBoost = p.speedKph;
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true, jumpPressed: true }), city, Math.PI, -0.1, 0.016);
  assert.ok(p.speedKph > speedBeforeBoost + 15, `Web-Boost should spike speed (${speedBeforeBoost.toFixed(1)} -> ${p.speedKph.toFixed(1)})`);

  // Release swing -> launches into air!
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: false }), city, Math.PI, -0.1, 0.016);
  assert.equal(p.mode, 'air');
});

test('Dive-Bomb builds steep downward velocity and Air Tricks bank Hero Points', () => {
  const p = createPlayerState();
  p.pos = { x: 29, y: 80, z: 0 };
  p.vel = { x: 0, y: 0, z: -8 };
  p.mode = 'air';

  for (let i = 0; i < 35; i++) {
    stepPlayerPhysics(p, blankInput({ diveHeld: true }), city, Math.PI, -0.2, 0.016);
  }
  assert.ok(p.diving, 'Should be in dive-bomb state');
  assert.ok(p.vel.y < -28, `Dive should accelerate steeply downward (vy=${p.vel.y.toFixed(1)})`);

  // Stop diving and execute Backflip + Corkscrew tricks
  stepPlayerPhysics(p, blankInput({ trickPressed: 1 }), city, Math.PI, -0.1, 0.016);
  assert.equal(p.trickType, 1);
  assert.ok(p.pendingStyle > 0, 'Trick should add pending style points');
  // Land safely to bank style
  p.pos.y = 0.05;
  p.vel.y = -4;
  stepPlayerPhysics(p, blankInput(), city, Math.PI, -0.1, 0.05);
  stepPlayerPhysics(p, blankInput(), city, Math.PI, -0.1, 0.016);
  assert.ok(p.heroPoints >= 100, `Expected banked Hero Points >= 100, got ${p.heroPoints}`);
});

test('Wall-Crawl & Wall-Run attaches to skyscraper wall and vaults smoothly onto rooftop', () => {
  // Pick a regular building with a clear wall face
  const b = city.buildings.find((x) => x.maxY >= 14 && x.maxY <= 30 && Math.abs(x.cx) < 120);
  assert.ok(b, 'Should find test building');
  const p = createPlayerState();
  p.pos = { x: b.cx, y: 2.0, z: b.maxZ + 0.52 };
  p.vel = { x: 0, y: 0, z: -10 };
  p.mode = 'air';

  // Push straight into the +Z wall face (camYaw = PI looks toward -Z)
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true }), city, Math.PI, 0, 0.032);
  assert.equal(p.mode, 'wall', 'Pushing into building wall should stick Toto to wall-run');

  // Run straight up to the roof!
  let vaulted = false;
  for (let i = 0; i < 180; i++) {
    stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true }), city, Math.PI, 0, 0.02);
    if (p.events.some((e) => e.type === 'roof_vault')) {
      vaulted = true;
      break;
    }
  }
  assert.ok(vaulted, 'Wall-running to top of building should trigger roof_vault');
  assert.ok(p.pos.y >= b.maxY - 0.5, 'Toto should crest onto rooftop');
});

test('Web-Zip targets real rooftop perch and lands Toto perched on it', () => {
  const p = createPlayerState();
  p.pos = { x: 0, y: 2, z: 0 };
  const target = findBestZipTarget(city, p.pos, { x: 0, y: 0.25, z: -1 });
  assert.ok(target, 'Should find a real perch target ahead (hoop or building ledge)');
  stepPlayerPhysics(p, blankInput({ zipPressed: true }), city, Math.PI, 0.25, 0.016);
  assert.equal(p.mode, 'zip');
  for (let i = 0; i < 60 && p.mode === 'zip'; i++) {
    stepPlayerPhysics(p, blankInput(), city, Math.PI, 0.25, 0.02);
  }
  assert.equal(p.mode, 'ground');
  assert.equal(p.perched, true);
});

test('All 4 PS2 Missions (Balloon, Pandesal, Rings, Street Patrol) can be started and completed end-to-end', () => {
  const mm = createMissionManager(city);
  const p = createPlayerState();

  // 1. Balloon Rescue
  startMission(mm, MISSION_TYPES.BALLOON, p);
  assert.equal(mm.active.type, MISSION_TYPES.BALLOON);
  p.pos = { x: mm.balloonObj.x, y: mm.balloonObj.y, z: mm.balloonObj.z };
  updateMissions(mm, p, 0.016);
  assert.equal(mm.active.phase, 'return');
  p.pos = { x: mm.balloonObj.kidPos.x, y: 0.2, z: mm.balloonObj.kidPos.z };
  updateMissions(mm, p, 0.016);
  assert.equal(mm.active, null);
  assert.ok(mm.completedTypes.has(MISSION_TYPES.BALLOON));

  // 2. Tita's Pandesal Express
  startMission(mm, MISSION_TYPES.PANDESAL, p);
  for (const t of mm.deliveryTargets) {
    p.pos = { x: t.x, y: t.y, z: t.z };
    updateMissions(mm, p, 0.016);
  }
  assert.equal(mm.active, null);
  assert.ok(mm.completedTypes.has(MISSION_TYPES.PANDESAL));

  // 3. Skyline Ring Race
  startMission(mm, MISSION_TYPES.RINGS, p);
  for (const r of mm.rings) {
    p.pos = { x: r.x, y: r.y, z: r.z };
    updateMissions(mm, p, 0.016);
  }
  assert.equal(mm.active, null);
  assert.ok(mm.completedTypes.has(MISSION_TYPES.RINGS));

  // 4. Barangay Street Patrol (Web-Wrap Combat!)
  startMission(mm, MISSION_TYPES.CRIME, p);
  assert.equal(mm.enemies.length, 4);
  for (const e of mm.enemies) {
    p.pos = { x: e.pos.x, y: 0, z: e.pos.z + 2.5 };
    p.webShotCooldown = 0;
    stepPlayerPhysics(p, blankInput({ webShotPressed: true }), city, Math.PI, 0, 0.016, mm.enemies);
    updateMissions(mm, p, 0.016);
    p.webShotCooldown = 0;
    stepPlayerPhysics(p, blankInput({ webShotPressed: true }), city, Math.PI, 0, 0.016, mm.enemies);
    updateMissions(mm, p, 0.016);
  }
  assert.equal(mm.active, null, 'All enemies web-wrapped should complete Barangay Street Patrol');
  assert.ok(mm.completedTypes.has(MISSION_TYPES.CRIME));
  assert.ok(p.heroPoints > 2500, `Expected substantial Hero Points after 4 missions, got ${p.heroPoints}`);
});

test('Smooth Conveyor Web-Swinging visibly shoots onto real buildings and auto-chains down avenues', () => {
  const freshCity = generateCity();
  const p = createPlayerState();
  // Start mid-air cruising down the East Avenue (+29m) heading North (-Z)
  p.pos = { x: 29, y: 26, z: 80 };
  p.vel = { x: 0, y: 0, z: -24 };
  p.mode = 'air';

  const anchorBuildingIds = new Set();
  let sawShootOutProgress = false;
  let sawConveyorRelease = false;
  let maxChain = 0;

  for (let i = 0; i < 240; i++) {
    stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true, swingJustPressed: i === 0 }), freshCity, Math.PI, -0.08, 0.016);
    if (p.mode === 'swing') {
      if (p.webShootProgress > 0 && p.webShootProgress < 0.9) sawShootOutProgress = true;
      if (p.anchor?.buildingId) anchorBuildingIds.add(p.anchor.buildingId);
      if (p.conveyorChain > maxChain) maxChain = p.conveyorChain;
    }
    if (p.events.some((e) => e.type === 'conveyor_release')) sawConveyorRelease = true;
  }

  assert.ok(sawShootOutProgress, 'Web should visibly shoot out from wrist to building wall');
  assert.ok(sawConveyorRelease, 'Holding swing should smoothly conveyor-release at upswing sweet-spot');
  assert.ok(maxChain >= 2, `Expected multi-building conveyor chain >= 2, got ${maxChain}`);
  assert.ok(anchorBuildingIds.size >= 2, `Expected web to attach across >= 2 real skyscrapers, got ${anchorBuildingIds.size}`);
  assert.ok(p.pos.z < 0, `Conveyor swinging should carry Toto rapidly down the avenue (z=${p.pos.z.toFixed(1)})`);
});

test('Wall-Jumping supports both Charged Wall-Launch and Mid-Air Proximity Wall-Kicks', () => {
  const freshCity = generateCity();
  const b = freshCity.buildings.find((x) => x.maxY >= 18 && x.maxY <= 45 && Math.abs(x.cx) < 120);
  assert.ok(b);

  // 1. Mid-air proximity Wall-Kick right next to a skyscraper facade
  const pAir = createPlayerState();
  pAir.pos = { x: b.cx, y: 10, z: b.maxZ + 0.9 };
  pAir.vel = { x: 0, y: -3, z: -2 };
  pAir.mode = 'air';
  stepPlayerPhysics(pAir, blankInput({ jumpPressed: true }), freshCity, Math.PI, 0, 0.016);
  assert.ok(pAir.events.some((e) => e.type === 'wall_jump'), 'Tapping Space near a building wall should trigger mid-air wall_jump');
  assert.ok(pAir.vel.z > 8 && pAir.vel.y > 14, `Wall-kick should launch outward & upward (vz=${pAir.vel.z.toFixed(1)}, vy=${pAir.vel.y.toFixed(1)})`);
  assert.ok(pAir.wallJumpFlipTimer > 0.3, 'Wall-jump should trigger acrobatic flip animation');

  // 2. Charged Wall-Jump from Wall-Cling
  const pWall = createPlayerState();
  pWall.pos = { x: b.cx, y: 8, z: b.maxZ + 0.42 };
  pWall.mode = 'wall';
  pWall.wallBuilding = b;
  pWall.wallNormal = { x: 0, y: 0, z: 1 };
  for (let i = 0; i < 40; i++) {
    stepPlayerPhysics(pWall, blankInput({ jumpHeld: true }), freshCity, Math.PI, 0, 0.016);
  }
  assert.ok(pWall.chargeJump > 0.7, `Expected wall-jump charge > 0.7, got ${pWall.chargeJump}`);
  stepPlayerPhysics(pWall, blankInput({ jumpHeld: false }), freshCity, Math.PI, 0, 0.016);
  assert.equal(pWall.mode, 'air');
  assert.ok(pWall.vel.z > 18 && pWall.vel.y > 24, `Charged wall-jump should launch forcefully (vz=${pWall.vel.z.toFixed(1)}, vy=${pWall.vel.y.toFixed(1)})`);
});

test('Oncoming car bumping into Toto triggers Heroic One-Arm Catch Stance, Skid-Stop, and Car Crash', () => {
  const freshCity = generateCity();
  const car = freshCity.jeepneys.find((v) => v.kind === 'car');
  assert.ok(car, 'Should have a street car in city traffic');

  const p = createPlayerState();
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  // Stand right in front of the oncoming car!
  p.pos = { x: car.x + fx * (car.halfL + 0.6), y: 0, z: car.z + fz * (car.halfL + 0.6) };
  p.mode = 'ground';

  stepPlayerPhysics(p, blankInput(), freshCity, Math.PI, 0, 0.016);
  assert.equal(p.mode, 'car_catch', 'Car bumping into Toto should enter heroic car_catch stance');
  assert.equal(car.caughtByPlayer, true);
  assert.ok(p.events.some((e) => e.type === 'car_catch_start'), 'Should emit car_catch_start event');

  let sawSkid = false;
  let sawCrash = false;
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(p, blankInput(), freshCity, Math.PI, 0, 0.016);
    if (p.events.some((e) => e.type === 'car_skid')) sawSkid = true;
    if (p.events.some((e) => e.type === 'car_crash')) sawCrash = true;
  }

  assert.ok(sawSkid, 'Catching car should emit asphalt skid-stop events');
  assert.ok(sawCrash, 'Car catch should culminate in car_crash impact event');
  assert.equal(car.crashed, true, 'Caught car should now be in crashed wreck state');
  assert.equal(car.speed, 0, 'Crashed car must come to a dead stop');
  assert.equal(car.crumple, 1.0, 'Crashed car hood should be visibly crumpled');
  assert.equal(p.carStopCount, 1);
  assert.ok(p.heroPoints >= 200, `Stopping & crashing car should award >= 200 Hero Points (got ${p.heroPoints})`);
  assert.equal(p.mode, 'ground', 'Toto should return cleanly to player control after crashing the car');
});

console.log(`\nALL ${passed} TESTS PASSED!`);
