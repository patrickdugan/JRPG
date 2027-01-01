import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateCity, findBestSwingAnchor, findBestZipTarget, launchOncomingCarAtPlayer, updateCityActors } from '../site/js/city.js';
import { createPlayerState, stepPlayerPhysics } from '../site/js/physics.js';
import { createMissionManager, MISSION_TYPES, startMission, updateMissions } from '../site/js/missions.js';
import { v3Dist } from '../site/js/math.js';
import { AdaptivePerfController, detectHardwareProfile } from '../site/js/perf.js';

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
    heavyAttackPressed: false,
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

test('City builds dense New Manila vertical skyline, Kalye Spire, 28 cars/jeepneys, pedestrians, and 18 tokens', () => {
  assert.ok(city.buildings.length >= 70, `Expected >= 70 buildings, got ${city.buildings.length}`);
  assert.ok(city.spirePos.y >= 115, `Expected Kalye Spire >= 115m, got ${city.spirePos.y}`);
  assert.equal(city.jeepneys.length, 28);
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
  assert.ok(maxRopeOverflow < 2.8, `Viscoelastic silk should stretch realistically within physical strain bounds (overflow=${maxRopeOverflow})`);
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

test('Oncoming car bumping into Toto triggers 3-beat Heroic One-Arm Catch Stance, Skid-Stop, and Car Crash', () => {
  const freshCity = generateCity();
  const p = createPlayerState();
  p.pos = { x: 0, y: 0, z: 6 };
  p.yaw = Math.PI;
  p.mode = 'ground';

  // Launch an oncoming car straight toward Toto (same as F5 / street traffic!)
  const car = launchOncomingCarAtPlayer(freshCity, p.pos, p.yaw);
  let sawImpact = false;
  let sawSkid = false;
  let sawCrash = false;

  for (let i = 0; i < 160; i++) {
    updateCityActors(freshCity, p.pos, 0, 0.016);
    stepPlayerPhysics(p, blankInput(), freshCity, Math.PI, 0, 0.016);
    if (p.mode === 'car_catch' && p.carCatchPhase === 'impact') sawImpact = true;
    if (p.events.some((e) => e.type === 'car_skid')) sawSkid = true;
    if (p.events.some((e) => e.type === 'car_crash')) sawCrash = true;
  }

  assert.ok(sawImpact, 'Car catch should pass through impact hitstop stance phase');
  assert.ok(sawSkid, 'Catching car should emit asphalt skid-stop events');
  assert.ok(sawCrash, 'Car catch should culminate in car_crash impact event');
  assert.equal(car.crashed, true, 'Caught car should now be in crashed wreck state');
  assert.equal(car.speed, 0, 'Crashed car must come to a dead stop');
  assert.equal(car.crumple, 1.0, 'Crashed car hood should be visibly crumpled');
  assert.equal(p.carStopCount, 1);
  assert.ok(p.heroPoints >= 250, `Stopping & crashing car should award >= 250 Hero Points (got ${p.heroPoints})`);
  assert.equal(p.mode, 'ground', 'Toto should return cleanly to player control after crashing the car');
});

test('Unscripted angle-based wall faceplant triggers on head-on smash while grazing angle sticks cleanly to wall-climb', () => {
  const freshCity = generateCity();
  const b = freshCity.buildings.find((x) => x.maxY >= 20 && Math.abs(x.cx) < 120);
  assert.ok(b);

  // 1. Head-on bad swing angle smash into +Z facade (vz = -20, vx = 0 -> 0 deg head-on!)
  const pSplat = createPlayerState();
  pSplat.pos = { x: b.cx, y: 12, z: b.maxZ + 0.55 };
  pSplat.vel = { x: 0, y: 0, z: -20 };
  pSplat.mode = 'air';
  stepPlayerPhysics(pSplat, blankInput(), freshCity, Math.PI, 0, 0.016);
  assert.equal(pSplat.mode, 'faceplant', 'Head-on high-speed wall smash must trigger unscripted faceplant');
  assert.ok(pSplat.events.some((e) => e.type === 'wall_faceplant'), 'Should emit wall_faceplant event');
  assert.ok(pSplat.faceplantAngleDeg < 20, `Expected near-0 deg head-on angle, got ${pSplat.faceplantAngleDeg}`);

  // 2. Shallow grazing angle into exact same wall (vz = -4, vx = 18 -> ~77 deg graze!) -> clean wall-climb, NO faceplant!
  const pGraze = createPlayerState();
  pGraze.pos = { x: b.cx, y: 12, z: b.maxZ + 0.48 };
  pGraze.vel = { x: 18, y: 2, z: -4 };
  pGraze.mode = 'air';
  stepPlayerPhysics(pGraze, blankInput({ moveZ: 1, swingHeld: false }), freshCity, Math.PI, 0, 0.016);
  assert.notEqual(pGraze.mode, 'faceplant', 'Grazing shallow angle must NOT faceplant');
  assert.equal(pGraze.mode, 'wall', 'Grazing wall contact should transition smoothly into upright wall-climb');
});

test('1-at-a-time web slinging enforces strict 2-web limit with mutual anchoring & corner targeting', () => {
  const freshCity = generateCity();
  const p = createPlayerState();
  p.pos = { x: 29, y: 26, z: 20 };
  p.vel = { x: 0, y: -2, z: -18 };
  p.mode = 'air';

  // Shot 1 -> exactly 1 web attached
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true, swingJustPressed: true }), freshCity, Math.PI, -0.05, 0.016);
  assert.equal(p.mode, 'swing');
  assert.equal(p.webs.length, 1, 'First shot should attach exactly 1 web');
  const firstId = p.webs[0].anchor.buildingId;

  // Shot 2 -> exactly 2 mutually anchored webs on distinct skyscrapers
  p.webShotCooldown = 0;
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true, webShotPressed: true }), freshCity, Math.PI, -0.05, 0.016);
  assert.equal(p.webs.length, 2, 'Second shot should mutually connect 2 webs');
  assert.notEqual(p.webs[1].anchor.buildingId, firstId, 'Second mutual anchor should target a distinct skyscraper');
  const secondId = p.webs[1].anchor.buildingId;

  // Shot 3 -> hard 2-web limit drops oldest web (firstId) and keeps strictly 2!
  p.webShotCooldown = 0;
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true, webShotPressed: true }), freshCity, Math.PI, -0.05, 0.016);
  assert.equal(p.webs.length, 2, 'Strict 2-web limit must never exceed 2 connected webs');
  assert.equal(p.webs[0].anchor.buildingId, secondId, 'Oldest web must detach when firing a 3rd web');
});

test('Villain builds up organically over time (no raw drop-in), predates on NPCs for invincibility, climbs/swings, and breaks shield via rooftop chase distance', () => {
  const freshCity = generateCity();
  const mm = createMissionManager(freshCity);
  const p = createPlayerState();

  // Stage 0: Peaceful start — NO raw villain drop-in!
  assert.equal(mm.villainArc.stage, 0);
  assert.equal(mm.boss, null, 'Boss must NOT raw drop-in at second 0');

  // Advance gameplay time -> Stage 1 (distant skyline rumors & sighting > 80m away!)
  for (let i = 0; i < 15; i++) updateMissions(mm, p, 1.0);
  assert.equal(mm.villainArc.stage, 1, 'After playing time, Stage 1 Skyline Rumors should trigger');
  assert.ok(mm.boss && v3Dist(p.pos, mm.boss.pos) > 80, 'Stage 1 sighting should be distant across the skyline, not in your face');

  // Advance into Stage 2 (Prowl) -> Stage 3 (Hunt) & let El Berdugo predate on a street NPC!
  startMission(mm, MISSION_TYPES.BOSS, p);
  assert.ok(mm.boss && mm.villainArc.stage === 3);
  const npc = freshCity.pedestrians[0];
  mm.boss.pos = { x: npc.x, y: 0, z: npc.z + 1.0 };
  mm.boss.preyNpc = npc;
  mm.boss.state = 'hunt_npc';
  for (let i = 0; i < 120 && mm.boss.invincibleTimer <= 0; i++) {
    updateMissions(mm, p, 0.05);
  }
  assert.ok(mm.boss.invincibleTimer > 5, `Predating on an NPC must grant temporary invincibility (got ${mm.boss.invincibleTimer})`);

  // Verify boss is INVINCIBLE to direct punches while aura is up (0 damage!)
  const hpWhileInvincible = mm.boss.hp;
  p.pos = { x: mm.boss.pos.x, y: 0, z: mm.boss.pos.z + 2.2 };
  p.attackCooldown = 0;
  stepPlayerPhysics(p, blankInput({ attackPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
  updateMissions(mm, p, 0.016);
  assert.equal(mm.boss.hp, hpWhileInvincible, 'Invincible boss must take 0 damage while symbiote aura is active');

  // Pull CHASE DISTANCE UP ON ROOFTOPS (y = 28m, dist > 22m) -> boss climbs/swings AND shield drains rapidly!
  p.pos = { x: mm.boss.pos.x + 28, y: 28, z: mm.boss.pos.z - 18 };
  p.mode = 'ground';
  let sawBossClimbOrSwing = false;
  let sawRooftopChaseDrain = false;
  for (let i = 0; i < 160 && mm.boss.invincibleTimer > 0; i++) {
    // Keep rooftop chase distance so he climbs/swings after Toto across the skyline!
    p.pos.x = mm.boss.pos.x + 24;
    p.pos.y = 28;
    updateMissions(mm, p, 0.05);
    if (mm.boss.moveMode === 'swing' || mm.boss.moveMode === 'wall_climb' || mm.boss.moveMode === 'air') sawBossClimbOrSwing = true;
    if (mm.boss.rooftopChaseActive) sawRooftopChaseDrain = true;
  }
  assert.ok(sawRooftopChaseDrain, 'Pulling chase distance up on rooftops must activate rapid shield drain');
  assert.ok(sawBossClimbOrSwing, 'Boss must climb/swing/leap up after Toto during rooftop chase');
  assert.equal(mm.boss.invincibleTimer, 0, 'Rooftop chase distance must shatter his invincibility shield');

  // Now that his shield shattered on the rooftops, verify Web-Blind & 4-hit fist combos damage & KO him!
  mm.boss.state = 'guard';
  p.pos = { x: mm.boss.pos.x, y: mm.boss.pos.y, z: mm.boss.pos.z + 5 };
  p.webShotCooldown = 0;
  stepPlayerPhysics(p, blankInput({ webShotPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
  updateMissions(mm, p, 0.016);
  assert.equal(mm.boss.state, 'stunned', 'Web-Shot must break El Berdugo Iron Guard once vulnerable');

  let sawPhase2 = false;
  for (let i = 0; i < 50 && !mm.boss.defeated; i++) {
    mm.boss.invincibleTimer = 0;
    mm.boss.predationCooldown = 10;
    p.pos = { x: mm.boss.pos.x, y: mm.boss.pos.y, z: mm.boss.pos.z + 2.2 };
    p.attackCooldown = 0;
    p.hitstopTimer = 0;
    stepPlayerPhysics(p, blankInput({ attackPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
    updateMissions(mm, p, 0.016);
    if (mm.boss.phase === 2) sawPhase2 = true;
  }

  assert.ok(sawPhase2, 'Boss should enter enraged Phase 2 below 50% HP');
  assert.equal(mm.boss.defeated, true, 'Rooftop fist-fight combos should defeat El Berdugo');
  assert.ok(p.heroPoints >= 1500, `Defeating boss should award >= 1500 Hero Points (got ${p.heroPoints})`);
});

test('Anino the Kalye Skinwalker stalks disguised among civilians, unmasks on Web-Shot/Reflex, scales buildings, spawns Phase 2 Mimic Decoys, and can be banished', () => {
  const freshCity = generateCity();
  const mm = createMissionManager(freshCity);
  const p = createPlayerState();

  // Peaceful start: no Skinwalker drop-in at t=0
  assert.equal(mm.skinwalker, null, 'Skinwalker must NOT drop in at second 0');
  assert.equal(mm.skinwalkerArc.stage, 0);

  // Launch Skinwalker Hunt -> spawns disguised at stalking distance (not on Toto's face!)
  startMission(mm, MISSION_TYPES.SKINWALKER, p);
  assert.ok(mm.skinwalker, 'Skinwalker mission should initialize Anino');
  assert.equal(mm.skinwalker.form, 'disguise', 'Anino must start disguised as a Barangay pedestrian');
  assert.ok(v3Dist(p.pos, mm.skinwalker.pos) > 25, 'Anino must stalk from a distance rather than dropping on Toto');

  // Approaching within 20m triggers eerie Gagamba-Sense Tingle warning
  p.pos = { x: mm.skinwalker.pos.x, y: 0, z: mm.skinwalker.pos.z + 14 };
  updateMissions(mm, p, 0.05);
  assert.ok(p.tingleTimer > 0, 'Being near disguised Skinwalker should trigger Gagamba-Sense tingle');

  // Shooting a Web-Shot [K] unmasks Anino & stuns him!
  p.webShotCooldown = 0;
  stepPlayerPhysics(p, blankInput({ webShotPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
  updateMissions(mm, p, 0.016);
  p.events.length = 0;
  assert.equal(mm.skinwalker.form, 'morphing', 'Web-Shot must rip off Skinwalker disguise into morphing');
  assert.ok(mm.skinwalker.exposedTimer > 5, 'Unmasking must open bonus exposed damage window');

  // Finish morph transition -> True 3.1m Skinwalker form
  for (let i = 0; i < 20 && mm.skinwalker.form !== 'true'; i++) {
    updateMissions(mm, p, 0.05);
  }
  assert.equal(mm.skinwalker.form, 'true', 'Skinwalker must finish transforming into True Form');

  // Verify skyscraper pursuit (wall-climb / shadow-leap up toward rooftop Toto!)
  mm.skinwalker.stunTimer = 0;
  mm.skinwalker.state = 'chase';
  p.pos = { x: mm.skinwalker.pos.x + 22, y: 26, z: mm.skinwalker.pos.z - 12 };
  let sawPursuitMove = false;
  for (let i = 0; i < 40; i++) {
    updateMissions(mm, p, 0.05);
    if (mm.skinwalker.moveMode === 'leap' || mm.skinwalker.moveMode === 'wall_climb' || mm.skinwalker.moveMode === 'air') {
      sawPursuitMove = true;
    }
  }
  assert.ok(sawPursuitMove, 'True-form Skinwalker should shadow-leap or wall-climb after rooftop Toto');

  // Fight down below 50% HP -> triggers Phase 2 & spawns 2 Mimic Decoys!
  let sawPhase2 = false;
  let sawDecoys = false;
  let poppedDecoy = false;
  for (let i = 0; i < 65 && !mm.skinwalker.defeated; i++) {
    const sw = mm.skinwalker;
    // Pop a decoy when Phase 2 spawns them to verify decoy combat!
    const decoy = mm.enemies.find((e) => e.isSkinwalkerDecoy && !e.defeated);
    if (decoy) {
      sawDecoys = true;
      p.pos = { x: decoy.pos.x, y: 0, z: decoy.pos.z + 2.0 };
      p.attackCooldown = 0;
      p.hitstopTimer = 0;
      stepPlayerPhysics(p, blankInput({ attackPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
      updateMissions(mm, p, 0.016);
      p.events.length = 0;
      if (decoy.defeated) poppedDecoy = true;
      continue;
    }

    if (sw.form === 'disguise' || sw.state === 'shed_retreat') {
      p.pos = { x: sw.pos.x, y: sw.pos.y, z: sw.pos.z + 6 };
      p.webShotCooldown = 0;
      stepPlayerPhysics(p, blankInput({ webShotPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
      updateMissions(mm, p, 0.016);
      p.events.length = 0;
      for (let m = 0; m < 18 && sw.form === 'morphing'; m++) updateMissions(mm, p, 0.05);
      continue;
    }

    p.pos = { x: sw.pos.x, y: sw.pos.y, z: sw.pos.z + 2.1 };
    p.attackCooldown = 0;
    p.hitstopTimer = 0;
    stepPlayerPhysics(p, blankInput({ attackPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
    updateMissions(mm, p, 0.016);
    p.events.length = 0;
    if (sw.phase === 2) sawPhase2 = true;
  }

  assert.ok(sawPhase2, 'Skinwalker must enter Phase 2 below 50% HP');
  assert.ok(sawDecoys, 'Skinwalker Phase 2 must spawn Mimic Decoy clones');
  assert.ok(poppedDecoy, 'Hitting a Mimic Decoy must pop it cleanly');
  assert.equal(mm.skinwalker.defeated, true, 'Combos & unmasking should banish Anino the Skinwalker');
  assert.equal(mm.skinwalkerArc.stage, 4, 'Banishing Anino must advance skinwalkerArc to stage 4');
  assert.ok(p.heroPoints >= 1600, `Banishing Skinwalker should award >= 1600 Hero Points (got ${p.heroPoints})`);
});

test('Web-shooting onto moving UFOs tracks saucer motion dynamically and Web-Zip lands Toto surfing on top of a gliding UFO', () => {
  const freshCity = generateCity();
  assert.ok(freshCity.ufos && freshCity.ufos.length >= 5, 'City should include gliding skyline UFOs');
  const ufo = freshCity.ufos[0];

  // Position Toto below & slightly behind the gliding UFO looking directly toward it!
  const p = createPlayerState();
  p.pos = { x: ufo.x, y: 12, z: ufo.z + 18 };
  p.vel = { x: 0, y: 2, z: -12 };
  p.mode = 'air';

  const anc = findBestSwingAnchor(freshCity, p.pos, { x: 0, y: 0, z: -1 }, 1);
  assert.ok(anc, 'Should find swing anchor toward overhead UFO');
  assert.equal(anc.kind, 'ufo', `Expected UFO swing anchor when aiming at gliding saucer (got ${anc.kind})`);
  assert.equal(anc.ufoId, ufo.id);

  // Shoot web onto the UFO and advance both UFO + physics so anchor tracks live saucer movement!
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true, swingJustPressed: true }), freshCity, Math.PI, 0.3, 0.016);
  assert.equal(p.mode, 'swing');
  assert.equal(p.webs.length, 1);
  assert.equal(p.webs[0].anchor.kind, 'ufo', 'Active web should be latched onto the UFO');
  const ax0 = p.webs[0].anchor.x;
  const az0 = p.webs[0].anchor.z;

  for (let i = 0; i < 30; i++) {
    updateCityActors(freshCity, p.pos, 15, 0.02);
    stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true }), freshCity, Math.PI, 0.3, 0.02);
  }
  const anchorMoved = Math.hypot(p.webs[0].anchor.x - ax0, p.webs[0].anchor.z - az0);
  assert.ok(anchorMoved > 1.5, `UFO web anchor must dynamically move with the gliding saucer (moved=${anchorMoved.toFixed(2)}m)`);
  assert.ok(Math.hypot(p.webs[0].anchor.x - ufo.x, p.webs[0].anchor.z - ufo.z) < 0.5, 'Web anchor must stay locked to live UFO hull');

  // Now test Web-Zipping straight onto a gliding UFO top deck & surfing along with it!
  const pZip = createPlayerState();
  pZip.pos = { x: ufo.x, y: ufo.y - 12, z: ufo.z + 16 };
  pZip.mode = 'air';
  const lookVec = { x: 0, y: 12.8, z: -16 };
  const zipT = findBestZipTarget(freshCity, pZip.pos, lookVec);
  assert.ok(zipT && zipT.kind === 'ufo' && zipT.ufoId === ufo.id, 'Web-Zip should lock onto gliding UFO deck');

  const pitchUp = Math.atan2(12.8, 16);
  stepPlayerPhysics(pZip, blankInput({ zipPressed: true }), freshCity, Math.PI, pitchUp, 0.016);
  assert.equal(pZip.mode, 'zip');
  for (let i = 0; i < 60 && pZip.mode === 'zip'; i++) {
    updateCityActors(freshCity, pZip.pos, 20, 0.02);
    stepPlayerPhysics(pZip, blankInput(), freshCity, Math.PI, pitchUp, 0.02);
  }
  assert.equal(pZip.mode, 'ground', 'Toto should land cleanly on top of the UFO deck');
  assert.equal(pZip.ridingUfoId, ufo.id, 'Toto should register as riding/surfing the UFO');

  // Verify riding carries Toto along with the saucer!
  const rx0 = pZip.pos.x, rz0 = pZip.pos.z;
  for (let i = 0; i < 20; i++) {
    updateCityActors(freshCity, pZip.pos, 0, 0.02);
    stepPlayerPhysics(pZip, blankInput(), freshCity, Math.PI, 0, 0.02);
  }
  const carried = Math.hypot(pZip.pos.x - rx0, pZip.pos.z - rz0);
  assert.ok(carried > 1.0 && pZip.ridingUfoId === ufo.id, `Gliding UFO must carry Toto along as he surfs it (carried=${carried.toFixed(2)}m)`);
});

test('Alien Invasion mission spawns Alien Troopers & 3 Invasion UFOs, fires plasma bolts, and completes end-to-end', () => {
  const freshCity = generateCity();
  const mm = createMissionManager(freshCity);
  const p = createPlayerState();

  startMission(mm, MISSION_TYPES.ALIENS, p);
  assert.equal(mm.active.type, MISSION_TYPES.ALIENS);
  const aliens = mm.enemies.filter((e) => e.isAlien && !e.defeated);
  const invUfos = freshCity.ufos.filter((u) => u.invasionTarget && !u.destroyed);
  assert.equal(aliens.length, 5, 'Should spawn 4 Alien Grey Troopers + 1 Hover Commander');
  assert.equal(invUfos.length, 3, 'Should activate 3 low-flying Invasion UFOs');

  // Step combat briefly so aliens wind up and fire plasma bolts
  let sawPlasma = false;
  p.pos = { x: 0, y: 0, z: -2 };
  for (let i = 0; i < 80; i++) {
    updateCityActors(freshCity, p.pos, 0, 0.05);
    updateMissions(mm, p, 0.05);
    if (mm.plasmaBolts.length > 0) sawPlasma = true;
  }
  assert.ok(sawPlasma, 'Alien troopers should fire glowing plasma bolts');

  // Defeat all Alien Troopers via Web-Shots & punches
  for (const a of aliens) {
    for (let k = 0; k < 6 && !a.defeated; k++) {
      p.pos = { x: a.pos.x, y: a.pos.y, z: a.pos.z + 2.2 };
      p.webShotCooldown = 0;
      stepPlayerPhysics(p, blankInput({ webShotPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
      updateMissions(mm, p, 0.016);
      p.events.length = 0;
    }
    assert.equal(a.defeated, true, 'Alien trooper/commander should be defeated');
  }

  // Web-shoot & smash all 3 Invasion UFOs to repel the fleet!
  for (const u of invUfos) {
    for (let k = 0; k < 6 && !u.destroyed; k++) {
      p.pos = { x: u.x, y: u.y + 0.8, z: u.z };
      p.attackCooldown = 0;
      p.hitstopTimer = 0;
      stepPlayerPhysics(p, blankInput({ heavyAttackPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
      updateMissions(mm, p, 0.016);
      p.events.length = 0;
    }
    assert.equal(u.destroyed, true, 'Smashing Invasion UFO core should destroy the saucer');
  }

  // One more tick completes the invasion mission!
  updateMissions(mm, p, 0.016);
  assert.equal(mm.active, null, 'Destroying all Invasion UFOs & Aliens should complete the mission');
  assert.ok(mm.completedTypes.has(MISSION_TYPES.ALIENS));
  assert.ok(p.heroPoints >= 1800, `Expected high Hero Points reward from Alien Invasion (got ${p.heroPoints})`);
});

test('Caustic Black Web-Shooter powerup pod grants caustic webs, splatters acid puddles, corrodes shields/UFOs, and deals acid DoT', () => {
  const freshCity = generateCity();
  assert.ok(freshCity.powerups && freshCity.powerups.length >= 6, 'City should include >= 6 Caustic Black Web powerup pods');
  const mm = createMissionManager(freshCity);
  const p = createPlayerState();

  // 1. Collect world Caustic Pod in Barangay Plaza -> activates 25s causticTimer!
  const pod = freshCity.powerups[0];
  p.pos = { x: pod.x, y: pod.y, z: pod.z };
  updateMissions(mm, p, 0.016);
  assert.ok(p.causticTimer > 20, `Picking up Caustic Pod should grant 25s causticTimer (got ${p.causticTimer})`);
  assert.ok(pod.respawnTimer > 20, 'Picked-up Caustic Pod should enter respawn cooldown');

  // 2. Caustic Black Web-Swing tags strand as caustic!
  p.pos = { x: 29, y: 24, z: 0 };
  p.vel = { x: 0, y: -2, z: -15 };
  p.mode = 'air';
  stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true, swingJustPressed: true }), freshCity, Math.PI, -0.05, 0.016);
  assert.equal(p.mode, 'swing');
  assert.equal(p.webs[0].caustic, true, 'Web strand fired while caustic must be tagged caustic');
  stepPlayerPhysics(p, blankInput({ swingHeld: false }), freshCity, Math.PI, -0.05, 0.016);

  // 3. Caustic Black Web-Shot splatters a Caustic Acid Puddle & corrodes El Berdugo's Invincibility Shield directly!
  startMission(mm, MISSION_TYPES.BOSS, p);
  mm.boss.invincibleTimer = 8.0;
  p.pos = { x: mm.boss.pos.x, y: mm.boss.pos.y, z: mm.boss.pos.z + 6 };
  p.mode = 'ground';
  p.webShotCooldown = 0;
  stepPlayerPhysics(p, blankInput({ webShotPressed: true }), freshCity, Math.PI, 0, 0.016, mm.enemies);
  updateMissions(mm, p, 0.016);
  p.events.length = 0;
  assert.ok(mm.boss.invincibleTimer < 5.0, `Caustic Black Web must directly corrode Boss Invincibility Shield (got ${mm.boss.invincibleTimer})`);
  assert.ok(mm.causticPuddles.length >= 1, 'Caustic Black Web-Shot should splatter a Caustic Acid Puddle');
  assert.ok(mm.boss.causticBurnTimer > 4.0, 'Target hit by Caustic Black Web should receive corrosive acid burn DoT');

  // 4. Verify continuous corrosive Acid DoT ticks down UFO HP & damages enemies!
  startMission(mm, MISSION_TYPES.ALIENS, p);
  const ufo = freshCity.ufos.find((u) => u.invasionTarget && !u.destroyed);
  const hp0 = ufo.hp;
  p.pos = { x: ufo.x, y: ufo.y - 10, z: ufo.z + 8 };
  p.webShotCooldown = 0;
  stepPlayerPhysics(p, blankInput({ webShotPressed: true }), freshCity, Math.PI, 0.4, 0.016, []);
  updateMissions(mm, p, 0.016);
  p.events.length = 0;
  const hpAfterShot = ufo.hp;
  assert.ok(hpAfterShot <= hp0 - 35, `Caustic Web-Shot should heavily corrode UFO plating (${hp0} -> ${hpAfterShot})`);
  assert.ok(ufo.causticBurnTimer > 3.0, 'UFO hit by Caustic Web should continue corroding over time');
  for (let i = 0; i < 15 && !ufo.destroyed; i++) {
    updateMissions(mm, p, 0.1);
  }
  assert.ok(ufo.hp < hpAfterShot, `Caustic DoT must keep eating UFO HP over time (${hpAfterShot} -> ${ufo.hp})`);
});

test('Chromebook perf auto-detection, adaptive resolution scaling, and compiled Rust WASM engine binary', () => {
  const cb = detectHardwareProfile({ userAgent: 'Mozilla/5.0 (X11; CrOS aarch64 15633.0.0) Chrome/126.0', hardwareConcurrency: 4, deviceMemory: 4 });
  assert.equal(cb.tier, 'fast', 'ARM Chromebook must auto-select fast tier');
  const perf = new AdaptivePerfController('fast');
  perf.adjustCooldown = 0;
  for (let i = 0; i < 60; i++) perf.recordFrame(0.035);
  assert.ok(perf.resScale < 1.0 && perf.resScale >= 0.6, `Expected adaptive resScale downscale (got ${perf.resScale})`);

  const wasmPath = new URL('../site/gagamba_kid_wasm.wasm', import.meta.url);
  const bytes = fs.readFileSync(wasmPath);
  assert.ok(bytes.byteLength > 1000 && bytes.byteLength < 250000, `Expected compact Rust WASM binary (got ${bytes.byteLength} bytes)`);
  const mod = new WebAssembly.Module(bytes);
  const inst = new WebAssembly.Instance(mod, {});
  const e = inst.exports;
  assert.equal(e.wasm_version(), 100);
  e.reset_city();
  e.push_building(7, 14, -24, 6, 22, 46, -32, -16);
  assert.equal(e.find_best_building_anchor(0, 8, 0, 0, -1, 0, -1), 1, 'WASM corner web-anchor finder must find skyscraper corner');
  assert.equal(e.cull_entity(0, -25, 0, 0, 0, -1, 118, 42), 2);
  assert.equal(e.cull_entity(0, 35, 0, 0, 0, -1, 118, 42), 0);
  e.spawn_particles(0, 2, -12, 80, 0.46, 1, 0.14, 1, 8, 0.18, 0.5, 40);
  e.step_vfx(0.016, 0, 0, 0, -1, 118);
  assert.ok(e.part_live_count() > 0 && e.part_live_count() <= 40, 'WASM VFX particle cap must hold');
});

test('Wall-climb corner wrap, rooftop vault while holding Shift, and bottom dismount have zero looping bugs', () => {
  const freshCity = generateCity();
  const b = freshCity.buildings.find((x) => !x.isLandmark && x.maxY >= 14 && x.maxY <= 35 && x.sx >= 14 && x.sz >= 14);
  assert.ok(b, 'Need regular climbable building');

  // 1. Holding W + SHIFT all the way up & over the rooftop must vault cleanly onto the roof (NOT auto-web back into wall!)
  const p = createPlayerState();
  p.pos = { x: b.cx, y: b.maxY - 3.0, z: b.maxZ + 0.55 };
  p.mode = 'wall';
  p.wallBuilding = b;
  p.wallNormal = { x: 0, y: 0, z: 1 };
  let vaults = 0;
  let websShotDuringVault = 0;
  for (let i = 0; i < 65; i++) {
    stepPlayerPhysics(p, blankInput({ moveZ: 1, swingHeld: true }), freshCity, Math.PI, 0, 0.02);
    if (p.events.some((ev) => ev.type === 'roof_vault')) vaults++;
    if (p.events.some((ev) => ev.type === 'web_attach')) websShotDuringVault++;
  }
  assert.equal(vaults, 1, `Holding W+Shift over rooftop must vault exactly ONCE, never loop (got ${vaults})`);
  assert.equal(websShotDuringVault, 0, 'Holding Shift from wall-run must not auto-fire a web mid-vault');
  assert.ok(p.pos.y >= b.maxY - 0.5, `Toto should finish cleanly on/above rooftop (y=${p.pos.y.toFixed(1)} vs ${b.maxY})`);

  // 2. Crawling horizontally past a building corner wraps cleanly onto perpendicular face without wall->air->wall ping-pong!
  const p2 = createPlayerState();
  p2.pos = { x: b.maxX - 0.3, y: 8.0, z: b.maxZ + 0.55 };
  p2.mode = 'wall';
  p2.wallBuilding = b;
  p2.wallNormal = { x: 0, y: 0, z: 1 };
  let wallExits = 0;
  for (let i = 0; i < 35; i++) {
    stepPlayerPhysics(p2, blankInput({ moveX: 1 }), freshCity, Math.PI, 0, 0.02);
    if (p2.mode !== 'wall') wallExits++;
  }
  assert.equal(wallExits, 0, `Crawling around a building corner must wrap smoothly without dropping to air/looping (exits=${wallExits})`);
  assert.equal(p2.wallNormal.x, 1, 'Corner wrap to the right of +Z face should land on +X face');

  // 3. Climbing down to the ground dismounts cleanly and never immediately re-sticks!
  const p3 = createPlayerState();
  p3.pos = { x: b.cx, y: 0.4, z: b.maxZ + 0.55 };
  p3.mode = 'wall';
  p3.wallBuilding = b;
  p3.wallNormal = { x: 0, y: 0, z: 1 };
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(p3, blankInput({ moveZ: -1 }), freshCity, Math.PI, 0, 0.02);
  }
  assert.equal(p3.mode, 'ground', 'Climbing down to street must cleanly dismount to ground without re-sticking');
  assert.ok(p3.pos.z > b.maxZ + 0.7, 'Dismounting at wall base should nudge Toto cleanly away from wall');

  // 4. Climbing / leaping above a stepped podium roof (Kalye Spire) must NEVER teleport Toto back down to the lower roof!
  const podium = freshCity.buildings.find((x) => x.name === 'Kalye Spire Podium');
  const mid = freshCity.buildings.find((x) => x.name === 'Kalye Spire Mid');
  assert.ok(podium && mid, 'Kalye Spire stepped tiers must exist');
  const p4 = createPlayerState();
  p4.pos = { x: mid.cx, y: podium.maxY + 12, z: mid.maxZ + 0.9 };
  p4.vel = { x: 0, y: 1.0, z: -6.0 };
  p4.mode = 'air';
  stepPlayerPhysics(p4, blankInput({ moveZ: 1 }), freshCity, Math.PI, 0, 0.02);
  assert.ok(p4.pos.y > podium.maxY + 10, `Must NOT snap down onto lower podium roof when climbing upper tier (y=${p4.pos.y.toFixed(1)})`);
});

console.log(`\nALL ${passed} GAGAMBA KID + RUST WASM TESTS PASSED!`);
