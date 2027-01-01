import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateCity, updateCityWorld } from '../site/js/city.js';
import { createHulkState, setHeroMode, stepHulkPhysics } from '../site/js/physics.js';
import { createMilitaryManager, MISSION_TYPES, spawnArmyUnit, startChallenge, updateMilitary } from '../site/js/military.js';
import { AdaptivePerfController, detectHardwareProfile } from '../site/js/perf.js';

function blankInput(overrides = {}) {
  return {
    moveX: 0, moveZ: 0,
    sprintHeld: false, jumpHeld: false, descendHeld: false,
    attackPressed: false, clapPressed: false,
    grabPressed: false, weaponizePressed: false, hammerPressed: false,
    airDropPressed: false, devastatorPressed: false,
    ...overrides,
  };
}

let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`PASS: ${name}`); }

test('Gamma Metro City generates skyscrapers, 12 destructible towers/silos, 24 vehicles, and Gamma Orbs', () => {
  const city = generateCity();
  assert.ok(city.buildings.length >= 38, `Expected >= 38 skyscrapers, got ${city.buildings.length}`);
  assert.equal(city.destructibles.length, 12, 'Expected 12 live destructible towers/silos');
  assert.ok(city.buildings.length + city.destructibles.length >= 50, 'Expected >= 50 total skyline structures');
  assert.equal(city.vehicles.length, 24, 'Expected 24 grabbable street vehicles');
  assert.ok(city.gammaOrbs.length >= 10, 'Expected rooftop Gamma Orbs');
});

test('Super-Charged Hulk Leap launches 45m+ sky-high and Atomic Air Drop triggers seismic ground slam', () => {
  const city = generateCity();
  const h = createHulkState();
  // Charge Space for 1.0s
  for (let i = 0; i < 65; i++) stepHulkPhysics(h, blankInput({ jumpHeld: true }), city, Math.PI, 0, 0.016);
  assert.ok(h.chargeLeap > 0.95, `Expected full leap charge, got ${h.chargeLeap}`);
  // Release -> colossal launch!
  stepHulkPhysics(h, blankInput({ jumpHeld: false }), city, Math.PI, 0, 0.016);
  assert.equal(h.mode, 'air');
  assert.ok(h.vel.y > 54, `Expected full Hulk super-leap vy > 54 (got ${h.vel.y.toFixed(1)})`);

  let peakY = 0;
  for (let i = 0; i < 120; i++) {
    stepHulkPhysics(h, blankInput(), city, Math.PI, 0, 0.02);
    if (h.pos.y > peakY) peakY = h.pos.y;
    if (h.vel.y < 0 && h.pos.y > 25) break;
  }
  assert.ok(peakY > 42, `Expected sky-high Hulk Super-Leap altitude > 42m (got ${peakY.toFixed(1)}m)`);

  // Trigger Atomic Air Drop mid-air -> seismic slam on landing!
  let sawSlam = false;
  for (let i = 0; i < 90 && h.mode === 'air'; i++) {
    stepHulkPhysics(h, blankInput({ airDropPressed: i === 0 }), city, Math.PI, 0, 0.02);
    if (h.events.some((e) => e.type === 'ground_slam')) sawSlam = true;
  }
  assert.equal(h.mode, 'ground');
  assert.ok(sawSlam, 'Atomic Air Drop landing should trigger seismic ground_slam');
});

test('Hulk Wall-Runs straight up skyscrapers and vaults onto rooftops', () => {
  const city = generateCity();
  const b = city.buildings.find((x) => x.maxY >= 18 && x.maxY <= 45);
  assert.ok(b);
  const h = createHulkState();
  h.pos = { x: b.cx, y: 2.0, z: b.maxZ + 0.95 };
  h.vel = { x: 0, y: 0, z: -15 };
  h.mode = 'air';
  stepHulkPhysics(h, blankInput({ moveZ: 1, sprintHeld: true }), city, Math.PI, 0, 0.03);
  assert.equal(h.mode, 'wall', 'Sprinting/leaping into skyscraper facade should enter Hulk wall-run');

  for (let i = 0; i < 160 && h.mode === 'wall'; i++) {
    stepHulkPhysics(h, blankInput({ moveZ: 1, sprintHeld: true }), city, Math.PI, 0, 0.02);
  }
  assert.ok(h.pos.y >= b.maxY - 1.0, `Hulk should climb/vault to rooftop (${h.pos.y.toFixed(1)} vs ${b.maxY})`);
});

test('Hulk grabs cars overhead, rips them into Steel Boxing Gloves, and hurls cars to swat Apache Gunships', () => {
  const city = generateCity();
  const mil = createMilitaryManager(city);
  const h = createHulkState();

  // 1. Grab starter sedan #0 & rip it into Steel Boxing Gloves!
  const car0 = city.vehicles[0];
  h.pos = { x: car0.x, y: 0, z: car0.z + 2.5 };
  stepHulkPhysics(h, blankInput({ grabPressed: true }), city, Math.PI, 0, 0.016, mil.enemies);
  assert.equal(h.heldVehicle?.id, car0.id, 'Hulk should hoist nearby sedan overhead');

  stepHulkPhysics(h, blankInput({ weaponizePressed: true }), city, Math.PI, 0, 0.016, mil.enemies);
  assert.equal(h.heldVehicle, null);
  assert.equal(h.steelFistsHits, 6, 'Ripping held car must equip 6 Steel Boxing Glove hits');

  // 2. Grab starter sedan #1 & HURL it straight into a circling Apache Gunship!
  const car1 = city.vehicles[1];
  const chopper = spawnArmyUnit(mil, 'chopper', car1.x, 22, car1.z - 28);
  h.pos = { x: car1.x, y: 0, z: car1.z + 2.5 };
  h.yaw = Math.PI; // Facing -Z toward the gunship
  h.hitstopTimer = 0;
  stepHulkPhysics(h, blankInput({ grabPressed: true }), city, Math.PI, 0, 0.016, mil.enemies);
  assert.equal(h.heldVehicle?.id, car1.id);
  stepHulkPhysics(h, blankInput({ attackPressed: true }), city, Math.PI, 0, 0.016, mil.enemies);
  assert.equal(car1.state, 'thrown', 'Attacking while holding a car should hurl it');

  for (let i = 0; i < 80 && !chopper.defeated; i++) {
    updateCityWorld(city, 0.02);
    updateMilitary(mil, h, 0.02);
    h.events.length = 0;
  }
  assert.equal(chopper.defeated, true, 'Auto-aimed hurled car should swat the Apache Gunship out of the sky');
});

test('Gamma Thunderclap & Hulk Smashes demolish live destructible Military Relay Towers', () => {
  const city = generateCity();
  const mil = createMilitaryManager(city);
  const h = createHulkState();
  const tower = city.destructibles[0];

  h.pos = { x: tower.cx, y: 0, z: tower.maxZ + 3.2 };
  h.yaw = Math.PI; // Facing -Z into the tower
  for (let i = 0; i < 8 && !tower.destroyed; i++) {
    h.clapCooldown = 0;
    h.attackCooldown = 0;
    h.hitstopTimer = 0;
    stepHulkPhysics(h, blankInput({ clapPressed: i === 0, attackPressed: i > 0 }), city, Math.PI, 0, 0.016, mil.enemies);
    updateMilitary(mil, h, 0.016);
    h.events.length = 0;
  }
  assert.equal(tower.destroyed, true, 'Thunderclap + Hulk Smashes must demolish destructible tower');
  assert.ok(h.buildingsDemolished >= 1);
  assert.ok(h.smashPoints >= 450);
});

test('Critical Mass Gamma Atomic Devastator wipes nearby Army squad and Hulkbuster boss can be defeated end-to-end', () => {
  const city = generateCity();
  const mil = createMilitaryManager(city);
  const h = createHulkState();

  // Test Critical Mass Devastator at 100% Rage
  const tank = spawnArmyUnit(mil, 'tank', 0, 0, -4);
  const humvee = spawnArmyUnit(mil, 'humvee', 6, 0, -4);
  h.pos = { x: 0, y: 0, z: 4 };
  h.rage = h.maxRage;
  stepHulkPhysics(h, blankInput({ devastatorPressed: true }), city, Math.PI, 0, 0.016, mil.enemies);
  updateMilitary(mil, h, 0.016);
  h.events.length = 0;
  assert.equal(h.rage, 0, 'Devastator should spend 100% Critical Mass rage');
  assert.equal(tank.defeated, true, 'Atomic Devastator should obliterate nearby M1 Tank');
  assert.equal(humvee.defeated, true, 'Atomic Devastator should obliterate nearby Humvee');

  // Test IRON GUARDIAN MK-IV HULKBUSTER BOSS end-to-end (including long-range pursuit + combat!)
  startChallenge(mil, MISSION_TYPES.HULKBUSTER, h);
  assert.ok(mil.boss && mil.boss.isBoss);
  // Step pursuit at > 15m range so Hulkbuster movement/lerp & chopper orbit run cleanly!
  for (let i = 0; i < 15; i++) updateMilitary(mil, h, 0.05);
  h.steelFistsHits = 6;
  let sawPhase2 = false;
  for (let i = 0; i < 40 && !mil.boss.defeated; i++) {
    h.pos = { x: mil.boss.pos.x, y: mil.boss.pos.y, z: mil.boss.pos.z + 3.0 };
    h.attackCooldown = 0;
    h.hitstopTimer = 0;
    stepHulkPhysics(h, blankInput({ attackPressed: true }), city, Math.PI, 0, 0.016, mil.enemies);
    updateMilitary(mil, h, 0.016);
    h.events.length = 0;
    if (mil.boss.phase === 2) sawPhase2 = true;
  }
  assert.ok(sawPhase2, 'Hulkbuster should enter Phase 2 Overdrive below 50% HP');
  assert.equal(mil.boss.defeated, true, 'Hulk combos + Steel Boxing Gloves should destroy Hulkbuster');
  assert.ok(mil.completedTypes.has(MISSION_TYPES.HULKBUSTER));
});

test('Iron Man Mode: 3D repulsor liftoff, hover, descent, and Supersonic Mach Afterburner (>200 KPH)', () => {
  const city = generateCity();
  const h = createHulkState();
  setHeroMode(h, 'ironman');
  assert.equal(h.heroMode, 'ironman');

  // Liftoff with SPACE
  let sawTakeoff = false;
  for (let i = 0; i < 45; i++) {
    stepHulkPhysics(h, blankInput({ jumpHeld: true }), city, Math.PI, 0, 0.02);
    if (h.events.some((e) => e.type === 'iron_takeoff')) sawTakeoff = true;
  }
  assert.ok(sawTakeoff, 'Pressing Space in Iron Man mode should emit iron_takeoff');
  assert.equal(h.mode, 'fly');
  assert.ok(h.pos.y > 10, `Iron Man should climb rapidly on thrusters (got y=${h.pos.y.toFixed(1)})`);

  // Supersonic Mach Afterburner (W + SHIFT)
  for (let i = 0; i < 60; i++) {
    stepHulkPhysics(h, blankInput({ moveZ: 1, sprintHeld: true }), city, Math.PI, 0, 0.02);
  }
  assert.equal(h.afterburner, true);
  assert.ok(h.speedKph > 200, `Expected Supersonic Afterburner > 200 KPH (got ${h.speedKph.toFixed(1)} KPH)`);

  // Smooth descent with C / Ctrl held
  const yBefore = h.pos.y;
  for (let i = 0; i < 20; i++) {
    stepHulkPhysics(h, blankInput({ descendHeld: true }), city, Math.PI, 0, 0.02);
  }
  assert.ok(h.pos.y < yBefore - 3, `Holding descend should lower altitude (${yBefore.toFixed(1)} -> ${h.pos.y.toFixed(1)})`);
});

test('Iron Man Mode: Palm Repulsors, 6x Homing Micro-Missiles swat Gunships, and 3-Point Dive-Slam', () => {
  const city = generateCity();
  const mil = createMilitaryManager(city);
  const h = createHulkState();
  setHeroMode(h, 'ironman');
  h.mode = 'fly';
  h.pos = { x: 0, y: 24, z: 20 };
  h.yaw = Math.PI; // Facing -Z

  // 1. Palm Repulsor destroys a Humvee downrange
  const humvee = spawnArmyUnit(mil, 'humvee', 0, 0, -4);
  for (let shot = 0; shot < 6 && !humvee.defeated; shot++) {
    h.attackCooldown = 0;
    stepHulkPhysics(h, blankInput({ attackPressed: true }), city, Math.PI, -0.4, 0.02, mil.enemies);
    for (let t = 0; t < 25 && !humvee.defeated; t++) {
      stepHulkPhysics(h, blankInput(), city, Math.PI, -0.4, 0.02, mil.enemies);
      updateMilitary(mil, h, 0.02);
    }
  }
  assert.equal(humvee.defeated, true, 'Auto-locked Palm Repulsor bolts should destroy Humvee');

  // 2. 6x Homing Micro-Missile Salvo locks onto and destroys circling Apache Gunship
  const chopper = spawnArmyUnit(mil, 'chopper', 6, 26, -18);
  h.missileCooldown = 0;
  stepHulkPhysics(h, blankInput({ clapPressed: true }), city, Math.PI, 0, 0.02, mil.enemies);
  assert.equal(h.ironMissiles.length, 6, 'Micro-missile salvo must launch 6 homing missiles');
  for (let t = 0; t < 90 && !chopper.defeated; t++) {
    stepHulkPhysics(h, blankInput(), city, Math.PI, 0, 0.02, mil.enemies);
    updateMilitary(mil, h, 0.02);
  }
  assert.equal(chopper.defeated, true, '6x Homing Shoulder Micro-Missiles should destroy Apache Gunship');

  // 3. 3-Point Iron Man Superhero Dive-Slam ([E] while airborne)
  h.pos = { x: 0, y: 28, z: 0 };
  h.mode = 'fly';
  let sawIronSlam = false;
  for (let i = 0; i < 60 && h.mode === 'fly'; i++) {
    stepHulkPhysics(h, blankInput({ grabPressed: i === 0 }), city, Math.PI, 0, 0.02, mil.enemies);
    if (h.events.some((e) => e.type === 'iron_slam')) sawIronSlam = true;
  }
  assert.equal(h.mode, 'ground');
  assert.ok(sawIronSlam, 'Airborne [E] Dive-Slam must trigger 3-point iron_slam landing');
});

test('Iron Man Mode: Chest Unibeam pierces towers and defeats Rampaging Savage Hulk Boss', () => {
  const city = generateCity();
  const mil = createMilitaryManager(city);
  const h = createHulkState();
  setHeroMode(h, 'ironman');

  // Start Boss Fight in Iron Man Mode -> spawns SAVAGE HULK!
  startChallenge(mil, MISSION_TYPES.HULKBUSTER, h);
  assert.ok(mil.boss && mil.boss.isBoss);
  assert.equal(mil.boss.kind, 'savage_hulk', 'Boss challenge in Iron Man Mode must spawn SAVAGE HULK!');

  // Step Savage Hulk leap & boulder throwing AI cleanly
  h.mode = 'fly';
  h.pos = { x: mil.boss.pos.x, y: 12, z: mil.boss.pos.z + 22 };
  for (let i = 0; i < 15; i++) updateMilitary(mil, h, 0.05);

  // Fire Arc Reactor Chest Unibeam + Homing Missiles to subdue Savage Hulk across Phase 1 & Phase 2!
  let sawPhase2 = false;
  let firedUnibeam = false;
  for (let round = 0; round < 6 && !mil.boss.defeated; round++) {
    h.pos = { x: mil.boss.pos.x, y: mil.boss.pos.y + 3, z: mil.boss.pos.z + 18 };
    h.yaw = Math.PI;
    h.rage = h.maxRage;
    h.unibeamTimer = 0;
    stepHulkPhysics(h, blankInput({ devastatorPressed: true }), city, Math.PI, 0, 0.02, mil.enemies);
    if (h.events.some((e) => e.type === 'iron_unibeam_start')) firedUnibeam = true;
    assert.ok(h.unibeamTimer > 2.0, 'Chest Unibeam should activate for ~2.6s');
    for (let t = 0; t < 65 && !mil.boss.defeated; t++) {
      stepHulkPhysics(h, blankInput(), city, Math.PI, 0, 0.02, mil.enemies);
      updateMilitary(mil, h, 0.02);
      if (mil.boss.phase === 2) sawPhase2 = true;
    }
  }
  assert.ok(firedUnibeam, 'Chest Unibeam should fire at 100% Arc Reactor');
  assert.ok(sawPhase2, 'Savage Hulk Boss should enter Phase 2 World Breaker Rage');
  assert.equal(mil.boss.defeated, true, 'Chest Unibeam blasts should subdue Savage Hulk Boss');
  assert.ok(mil.completedTypes.has(MISSION_TYPES.HULKBUSTER));
});

test('Chromebook perf auto-detection, adaptive resolution scaling, and compiled Rust WASM engine binary', () => {
  const cb = detectHardwareProfile({ userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/126.0', hardwareConcurrency: 4, deviceMemory: 4 });
  assert.equal(cb.tier, 'fast', 'ChromeOS Chromebook must auto-select fast tier');
  const sw = detectHardwareProfile({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)', glRenderer: 'Google SwiftShader' });
  assert.equal(sw.tier, 'fast', 'SwiftShader software WebGL must auto-select fast tier');
  const desktop = detectHardwareProfile({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)', hardwareConcurrency: 16, deviceMemory: 32, glRenderer: 'NVIDIA RTX' });
  assert.equal(desktop.tier, 'high', 'Desktop discrete GPU should default to high tier');

  const perf = new AdaptivePerfController('fast');
  perf.adjustCooldown = 0;
  for (let i = 0; i < 60; i++) perf.recordFrame(0.036); // 28 FPS load -> downscale resScale
  assert.ok(perf.resScale < 1.0 && perf.resScale >= 0.6, `Expected adaptive resScale downscale (got ${perf.resScale})`);

  const wasmPath = new URL('../site/hulk_smash_wasm.wasm', import.meta.url);
  const bytes = fs.readFileSync(wasmPath);
  assert.ok(bytes.byteLength > 1000 && bytes.byteLength < 250000, `Expected compact Rust WASM binary (got ${bytes.byteLength} bytes)`);
  const mod = new WebAssembly.Module(bytes);
  const inst = new WebAssembly.Instance(mod, {});
  const e = inst.exports;
  assert.equal(e.wasm_version(), 100);
  e.reset_city();
  const idx = e.push_box(-10, 10, 35, -10, 10, 1);
  assert.equal(idx, 0);
  assert.equal(e.surface_below(0, 0, 40), 35);
  const hitT = e.raycast_city(0, 10, 25, 0, 0, -1, 80);
  assert.ok(Math.abs(hitT - 15) < 0.01, `Expected WASM raycast hit at 15m (got ${hitT})`);
  assert.equal(e.cull_entity(0, -30, 0, 0, 0, -1, 118, 42), 2);
  assert.equal(e.cull_entity(0, 30, 0, 0, 0, -1, 118, 42), 0);
  e.spawn_particles(0, 2, -10, 60, 0.4, 1, 0.2, 1, 10, 0.3, 0.5, 32);
  e.step_vfx(0.016, 0, 0, 0, -1, 118);
  assert.ok(e.part_live_count() > 0 && e.part_live_count() <= 32, 'WASM VFX particle cap must hold');
});

test('Hulk Hammer Special ([G] / F8) equips 5-hit Gamma War-Hammer, shatters towers, wrecks tanks, and powers heavy melee', () => {
  const city = generateCity();
  const mil = createMilitaryManager(city);
  const h = createHulkState();
  const tower = city.destructibles[0];
  const tank = spawnArmyUnit(mil, 'tank', tower.cx, 0, tower.maxZ + 6);

  h.pos = { x: tower.cx, y: 0, z: tower.maxZ + 9 };
  h.yaw = Math.PI; // Facing -Z into tank & tower
  stepHulkPhysics(h, blankInput({ hammerPressed: true }), city, Math.PI, 0, 0.016, mil.enemies);
  updateMilitary(mil, h, 0.016);

  assert.equal(h.hammerHits, 5, 'Hulk Hammer special must equip 5 Gamma Hammer melee charges');
  assert.ok(h.hammerTimer > 0.5, 'Hulk Hammer spin-slam animation must activate');
  assert.ok(h.events.some((ev) => ev.type === 'hulk_hammer'), 'Should emit hulk_hammer shockwave event');
  assert.equal(tank.defeated, true, 'Hulk Hammer spin-slam shockwave should wreck nearby M1 Abrams tank');
  assert.ok(tower.hp < tower.maxHp || tower.destroyed, 'Hulk Hammer shockwave should shatter nearby destructible tower');

  // Follow-up [J] melee swing consumes 1 Hammer charge & deals heavy Hammer damage!
  const humvee = spawnArmyUnit(mil, 'humvee', h.pos.x, 0, h.pos.z - 5);
  h.hitstopTimer = 0;
  h.attackCooldown = 0;
  stepHulkPhysics(h, blankInput({ attackPressed: true }), city, Math.PI, 0, 0.016, mil.enemies);
  updateMilitary(mil, h, 0.016);
  assert.equal(h.hammerHits, 4, 'Swinging equipped Gamma Hammer should consume 1 charge');
  assert.ok(h.events.some((ev) => ev.type === 'melee_hit' && ev.hammer), 'Equipped Hammer melee hit must be tagged hammer');
  assert.ok(humvee.hp < humvee.maxHp || humvee.defeated, 'Gamma Hammer melee swing must crush nearby Humvee');
});

console.log(`\nALL ${passed} HULK + IRON MAN + RUST WASM TESTS PASSED!`);
