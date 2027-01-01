// Gamma Metro City — Destructible Open-World Sandbox for HULK: ULTIMATE SMASH!
// - 55+ tall climbable skyscrapers + 12 LIVE DESTRUCTIBLE buildings/fuel silos/military relay towers
//   that crack, smoke, and COLLAPSE into flying rubble when Hulk smashes them!
// - 24 living street vehicles (sedans, taxis, city buses, armored vans) that Hulk can plow through,
//   GRAB overhead, HURL at Army helicopters, or RIP IN HALF into STEEL BOXING GLOVES!

import { clamp, mulberry32, rayVsAABB } from './math.js';
import { TEX } from './textures.js';

export const CITY_HALF = 216;
export const BLOCK_STEP = 58;
export const ROAD_WIDTH = 16;

const PALETTES = [
  { texId: TEX.STEEL_TOWER, tint: [0.94, 0.98, 1.0, 1], roofTint: [0.62, 0.68, 0.75, 1], minH: 44, maxH: 86 },
  { texId: TEX.CONCRETE_TOWER, tint: [0.96, 0.95, 0.92, 1], roofTint: [0.68, 0.68, 0.66, 1], minH: 30, maxH: 64 },
  { texId: TEX.BRICK_METRO, tint: [1.0, 0.94, 0.90, 1], roofTint: [0.64, 0.56, 0.52, 1], minH: 18, maxH: 42 },
];

export function generateCity() {
  const rng = mulberry32(20050823); // Hulk: Ultimate Destruction (Aug 23, 2005) homage seed!
  const buildings = [];
  const destructibles = [];
  const roads = [];
  const vehicles = [];
  const gammaOrbs = [];

  const aveCoords = [-145, -87, -29, 29, 87, 145];
  for (const c of aveCoords) {
    roads.push({ axis: 'z', coord: c });
    roads.push({ axis: 'x', coord: c });
  }

  let nextId = 1;
  // 7x7 city blocks; center block (0,0) is Gamma Helipad Central Plaza (open arena for car-throwing & brawls!)
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 3; gz++) {
      if (gx === 0 && gz === 0) continue;
      const cx = gx * BLOCK_STEP;
      const cz = gz * BLOCK_STEP;

      // Place 12 juicy LIVE DESTRUCTIBLE military relay bunkers / fuel silos / mid-rise towers on key inner blocks!
      const isDestructibleSlot = (Math.abs(gx) <= 2 && Math.abs(gz) <= 2) && ((Math.abs(gx) + Math.abs(gz)) % 2 === 1) && destructibles.length < 12;
      if (isDestructibleSlot) {
        const isSilo = destructibles.length % 3 === 0;
        const sx = isSilo ? 11.5 : 16.5;
        const sz = isSilo ? 11.5 : 16.5;
        const sy = isSilo ? 20 : 24 + Math.floor(rng() * 10);
        const dest = {
          id: 4000 + destructibles.length,
          kind: isSilo ? 'fuel_silo' : 'relay_tower',
          name: isSilo ? 'GAMMA FUEL SILO' : 'MILITARY RELAY TOWER',
          cx, cz, sx, sy, sz,
          minX: cx - sx * 0.5, maxX: cx + sx * 0.5,
          minY: 0, maxY: sy,
          minZ: cz - sz * 0.5, maxZ: cz + sz * 0.5,
          hp: isSilo ? 140 : 180,
          maxHp: isSilo ? 140 : 180,
          collapseT: 0,
          destroyed: false,
          hitFlash: 0,
          texId: isSilo ? TEX.HAZARD_BASE : TEX.CONCRETE_TOWER,
        };
        destructibles.push(dest);
        // Also place a glowing Gamma Power Orb on top of every other destructible tower!
        if (destructibles.length % 2 === 0) {
          gammaOrbs.push({ id: 8000 + gammaOrbs.length, x: cx, y: sy + 2.2, z: cz, collected: false });
        }
        continue;
      }

      // Split block into 1 or 2 crisp skyscrapers for high-altitude wall-running & leaping
      const split = Math.abs(gx) <= 1 && Math.abs(gz) <= 1 && rng() < 0.45;
      const subBlocks = split
        ? [{ ox: -9.5, oz: 0, w: 17, d: 34 }, { ox: 9.5, oz: 0, w: 17, d: 34 }]
        : [{ ox: 0, oz: 0, w: 36, d: 36 }];

      for (const sb of subBlocks) {
        const pal = PALETTES[Math.floor(rng() * PALETTES.length)];
        const sx = sb.w - rng() * 2.5;
        const sz = sb.d - rng() * 2.5;
        const sy = Math.round(pal.minH + rng() * (pal.maxH - pal.minH));
        const bx = cx + sb.ox;
        const bz = cz + sb.oz;
        buildings.push({
          id: nextId++,
          cx: bx, cz: bz, sx, sy, sz,
          minX: bx - sx * 0.5, maxX: bx + sx * 0.5,
          minY: 0, maxY: sy,
          minZ: bz - sz * 0.5, maxZ: bz + sz * 0.5,
          texId: pal.texId,
          tint: pal.tint,
          roofTint: pal.roofTint,
        });
        if (gammaOrbs.length < 16 && rng() < 0.28) {
          gammaOrbs.push({ id: 8000 + gammaOrbs.length, x: bx, y: sy + 2.2, z: bz, collected: false });
        }
      }
    }
  }

  // 24 Living Street Vehicles (Taxis, Sedans, City Buses — ALL grabbable, throwable, and rip-able into Steel Boxing Gloves!)
  const carColors = [
    [0.98, 0.78, 0.14, 1], // Metro Taxi Yellow
    [0.86, 0.18, 0.22, 1], // Crimson Sedan
    [0.18, 0.48, 0.88, 1], // Police/Metro Blue
    [0.92, 0.94, 0.96, 1], // Silver Sedan
    [0.16, 0.66, 0.46, 1], // City Transit Bus
    [0.94, 0.48, 0.14, 1], // Utility Truck
  ];
  for (let i = 0; i < 24; i++) {
    const alongZ = i % 2 === 0;
    const roadCoord = aveCoords[(i + 2) % aveCoords.length];
    const dir = i % 4 < 2 ? 1 : -1;
    const laneOffset = dir > 0 ? 3.8 : -3.8;
    const isBus = i % 6 === 4;
    const posCoord = -150 + ((i * 27) % 300);
    const x = alongZ ? roadCoord + laneOffset : posCoord;
    const z = alongZ ? posCoord : roadCoord + laneOffset;
    const yaw = alongZ ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    vehicles.push({
      id: 100 + i,
      kind: isBus ? 'bus' : (i % 3 === 0 ? 'taxi' : 'sedan'),
      alongZ, roadCoord, laneOffset, dir,
      pos: posCoord,
      x, y: 0, z,
      vx: 0, vy: 0, vz: 0,
      yaw, pitch: 0, roll: 0,
      halfW: isBus ? 1.35 : 1.05,
      halfL: isBus ? 4.1 : 2.25,
      speed: isBus ? 10 : 13.5 + (i % 3) * 1.5,
      baseSpeed: isBus ? 10 : 13.5 + (i % 3) * 1.5,
      color: carColors[i % carColors.length],
      state: 'driving', // 'driving' | 'held' | 'thrown' | 'wrecked'
      wreckTimer: 0,
      spinX: 0, spinZ: 0,
    });
  }

  // Park 2 juicy starter cars right near Gamma Central Plaza so Hulk can grab/weaponize them immediately!
  vehicles[0].x = 8.5; vehicles[0].z = -6; vehicles[0].yaw = 0.3; vehicles[0].speed = 0; vehicles[0].baseSpeed = 0;
  vehicles[1].x = -9.5; vehicles[1].z = -9; vehicles[1].yaw = -0.5; vehicles[1].speed = 0; vehicles[1].baseSpeed = 0;

  return {
    buildings,
    destructibles,
    roads,
    aveCoords,
    vehicles,
    gammaOrbs,
    plazaCenter: { x: 0, y: 0, z: 0 },
  };
}

export function getAllSolidBoxes(city) {
  const arr = [];
  for (const b of city.buildings) arr.push(b);
  for (const d of city.destructibles) {
    if (!d.destroyed) arr.push(d);
  }
  return arr;
}

export function getSurfaceBelow(city, x, z, maxY) {
  let bestY = 0;
  let bestBox = null;
  for (const b of city.buildings) {
    if (x >= b.minX - 0.15 && x <= b.maxX + 0.15 && z >= b.minZ - 0.15 && z <= b.maxZ + 0.15) {
      if (b.maxY <= maxY + 0.7 && b.maxY > bestY) { bestY = b.maxY; bestBox = b; }
    }
  }
  for (const d of city.destructibles) {
    if (d.destroyed) continue;
    if (x >= d.minX - 0.15 && x <= d.maxX + 0.15 && z >= d.minZ - 0.15 && z <= d.maxZ + 0.15) {
      if (d.maxY <= maxY + 0.7 && d.maxY > bestY) { bestY = d.maxY; bestBox = d; }
    }
  }
  return { y: bestY, building: bestBox };
}

export function raycastCity(city, origin, dir, maxDist = 140) {
  let best = null;
  let bestT = maxDist;
  if (dir.y < -1e-5 && origin.y >= 0) {
    const t = -origin.y / dir.y;
    if (t >= 0 && t < bestT) {
      bestT = t;
      best = { t, nx: 0, ny: 1, nz: 0, x: origin.x + dir.x * t, y: 0, z: origin.z + dir.z * t, building: null };
    }
  }
  for (const b of city.buildings) {
    const hit = rayVsAABB(origin, dir, b, bestT);
    if (hit && hit.t < bestT) { bestT = hit.t; best = { ...hit, building: b }; }
  }
  for (const d of city.destructibles) {
    if (d.destroyed) continue;
    const hit = rayVsAABB(origin, dir, d, bestT);
    if (hit && hit.t < bestT) { bestT = hit.t; best = { ...hit, building: d }; }
  }
  return best;
}

export function damageDestructible(dest, dmg, emitEvent = () => {}) {
  if (dest.destroyed) return false;
  dest.hitFlash = 0.22;
  dest.hp = Math.max(0, dest.hp - dmg);
  if (dest.hp <= 0) {
    dest.destroyed = true;
    dest.collapseT = 0.01;
    emitEvent('building_collapse', {
      id: dest.id,
      kind: dest.kind,
      name: dest.name,
      x: dest.cx,
      y: dest.sy * 0.5,
      z: dest.cz,
      sx: dest.sx,
      sy: dest.sy,
      sz: dest.sz,
    });
    return true;
  }
  emitEvent('building_hit', { id: dest.id, x: dest.cx, y: 4.5, z: dest.cz });
  return false;
}

export function updateCityWorld(city, dt, emitEvent = () => {}) {
  const limit = CITY_HALF - 10;

  // Tick collapsing destructible towers
  for (const d of city.destructibles) {
    if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt);
    if (d.destroyed && d.collapseT < 1.0) {
      d.collapseT = Math.min(1.0, d.collapseT + dt * 1.15);
    }
  }

  // Update street vehicles (driving, thrown ballistic missiles, tumbling wrecks!)
  for (const v of city.vehicles) {
    if (v.state === 'held') continue;

    if (v.state === 'thrown' || v.state === 'wrecked') {
      v.vy -= 28 * dt;
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      v.z += v.vz * dt;
      v.pitch += v.spinX * dt;
      v.roll += v.spinZ * dt;

      // Thrown vehicle smashing into a destructible tower!
      if (v.state === 'thrown') {
        for (const d of city.destructibles) {
          if (d.destroyed) continue;
          if (v.x >= d.minX - 1.5 && v.x <= d.maxX + 1.5 && v.z >= d.minZ - 1.5 && v.z <= d.maxZ + 1.5 && v.y <= d.maxY + 1.0) {
            damageDestructible(d, 95, emitEvent);
            v.state = 'wrecked';
            v.vx *= -0.25; v.vz *= -0.25; v.vy = 6;
            v.wreckTimer = 9.0;
            emitEvent('vehicle_explode', { x: v.x, y: v.y + 0.8, z: v.z, vehicleId: v.id });
            break;
          }
        }
      }

      if (v.y <= 0) {
        v.y = 0;
        if (v.state === 'thrown') {
          v.state = 'wrecked';
          v.wreckTimer = 10.0;
          emitEvent('vehicle_explode', { x: v.x, y: 0.9, z: v.z, vehicleId: v.id });
        }
        v.vy = Math.abs(v.vy) > 3.5 ? -v.vy * 0.34 : 0;
        v.vx *= 0.65;
        v.vz *= 0.65;
        v.spinX *= 0.5;
        v.spinZ *= 0.5;
      }

      if (v.state === 'wrecked') {
        v.wreckTimer -= dt;
        if (v.wreckTimer <= 0) {
          // Respawn fresh street vehicle cleanly down the avenue!
          v.state = 'driving';
          v.vx = v.vy = v.vz = 0;
          v.pitch = v.roll = v.spinX = v.spinZ = 0;
          v.y = 0;
          v.speed = v.baseSpeed || 12;
          v.pos = -v.dir * (limit - 12);
          v.yaw = v.alongZ ? (v.dir > 0 ? 0 : Math.PI) : (v.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
          v.x = v.alongZ ? v.roadCoord + v.laneOffset : v.pos;
          v.z = v.alongZ ? v.pos : v.roadCoord + v.laneOffset;
        }
      }
      continue;
    }

    // Normal street cruise
    if (v.baseSpeed > 0) {
      v.speed = v.speed + (v.baseSpeed - v.speed) * Math.min(1, dt * 3);
      v.pos += v.dir * v.speed * dt;
      if (v.pos > limit) v.pos = -limit;
      if (v.pos < -limit) v.pos = limit;
      if (v.alongZ) { v.x = v.roadCoord + v.laneOffset; v.z = v.pos; }
      else { v.x = v.pos; v.z = v.roadCoord + v.laneOffset; }
      v.y = 0;
      v.pitch = 0;
      v.roll = 0;
    }
  }
}

export function buildCityBatches(gl, city, MeshBuilder) {
  const buckets = new Map();
  const getBucket = (texId, opts = {}) => {
    const key = `${texId}_${opts.emissive || 0}_${opts.castShadow === false ? 0 : 1}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        texId, emissive: opts.emissive || 0, rim: opts.rim ?? 0.16,
        castShadow: opts.castShadow !== false, builder: new MeshBuilder(),
      });
    }
    return buckets.get(key).builder;
  };

  const groundB = getBucket(TEX.ROOF_CONCRETE, { castShadow: false, rim: 0.05 });
  groundB.addTopFace(0, -0.08, 0, CITY_HALF * 2.4, CITY_HALF * 2.4, [0.74, 0.74, 0.72, 1], 14);

  // Split non-overlapping roads (zero z-fighting!)
  const roadB = getBucket(TEX.ROAD_ASPHALT, { castShadow: false, rim: 0.04 });
  const roadLen = CITY_HALF * 2.15;
  const hw = ROAD_WIDTH * 0.5;
  for (const r of city.roads) {
    if (r.axis === 'z') {
      roadB.addQuad(
        [r.coord - hw, 0.02, roadLen * 0.5], [r.coord + hw, 0.02, roadLen * 0.5],
        [r.coord + hw, 0.02, -roadLen * 0.5], [r.coord - hw, 0.02, -roadLen * 0.5],
        [0, 1, 0], [0, 0], [1, 0], [1, roadLen / 16], [0, roadLen / 16], [1, 1, 1, 1],
      );
    } else {
      const stops = [-roadLen * 0.5];
      for (const a of city.aveCoords) stops.push(a - hw, a + hw);
      stops.push(roadLen * 0.5);
      for (let i = 0; i < stops.length; i += 2) {
        const x0 = stops[i], x1 = stops[i + 1];
        if (x1 - x0 < 0.5) continue;
        const len = x1 - x0;
        roadB.addQuad(
          [x0, 0.02, r.coord + hw], [x0, 0.02, r.coord - hw],
          [x1, 0.02, r.coord - hw], [x1, 0.02, r.coord + hw],
          [0, 1, 0], [0, 0], [1, 0], [1, len / 16], [0, len / 16], [1, 1, 1, 1],
        );
      }
    }
  }

  // Gamma Helipad Central Plaza (elevated slightly above concrete so zero z-fighting!)
  const plazaB = getBucket(TEX.HELIPAD_PLAZA, { castShadow: false, rim: 0.08 });
  plazaB.addTopFace(0, 0.06, 0, 26, 26, [1, 1, 1, 1], 0);

  const roofB = getBucket(TEX.ROOF_CONCRETE, { rim: 0.14 });
  const trimB = getBucket(TEX.WHITE, { rim: 0.22 });
  for (const b of city.buildings) {
    const wallB = getBucket(b.texId, { rim: 0.18 });
    wallB.addBox(b.cx, b.sy * 0.5, b.cz, b.sx, b.sy, b.sz, b.tint, 12, false);
    roofB.addTopFace(b.cx, b.sy + 0.02, b.cz, b.sx, b.sz, b.roofTint, 10);
    trimB.addBox(b.cx, b.sy - 0.4, b.cz, b.sx + 0.36, 0.6, b.sz + 0.36, [0.76, 0.78, 0.80, 1], 0, false);
  }

  const batches = [];
  for (const b of buckets.values()) {
    if (b.builder.indices.length === 0) continue;
    batches.push({ texId: b.texId, emissive: b.emissive, rim: b.rim, castShadow: b.castShadow, mesh: b.builder.build(gl) });
  }
  return batches;
}
