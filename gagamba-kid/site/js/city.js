// Procedural "Kalye Skyline / New Manila" vertical open-world city.
// Pure-data layout + real raycast/anchor spatial queries (usable in both browser and Node tests),
// plus static per-texture WebGL2 batching for locked 60+ FPS.

import { clamp, mulberry32, rayVsAABB, v3Dist } from './math.js';
import { TEX } from './textures.js';
import { createSkylineUfos, updateSkylineUfos } from './aliens.js';

export const CITY_HALF = 216;
export const BLOCK_STEP = 58; // 42m block + 16m jeepney/car avenue
export const ROAD_WIDTH = 16;

const BUILDING_PALETTES = [
  { texId: TEX.GLASS_TOWER, tint: [0.95, 0.99, 1.0, 1], roofTint: [0.68, 0.72, 0.78, 1], minH: 48, maxH: 88 },
  { texId: TEX.BARANGAY_OCHRE, tint: [1.0, 0.96, 0.9, 1], roofTint: [0.8, 0.74, 0.66, 1], minH: 18, maxH: 42 },
  { texId: TEX.SARI_SHOPHOUSE, tint: [1.0, 0.98, 0.96, 1], roofTint: [0.76, 0.64, 0.56, 1], minH: 14, maxH: 28 },
  { texId: TEX.CONCRETE_TOWER, tint: [0.96, 0.95, 0.92, 1], roofTint: [0.72, 0.72, 0.70, 1], minH: 34, maxH: 68 },
  { texId: TEX.BRICK_CORNER, tint: [1.0, 0.94, 0.9, 1], roofTint: [0.68, 0.62, 0.58, 1], minH: 20, maxH: 46 },
];

export function generateCity(seed = 20040630) {
  const rng = mulberry32(seed);
  const buildings = [];
  const props = []; // visual + perchable props (water towers, billboards, hoops, palms, lamps)
  const perchPoints = []; // { x, y, z, label }
  const tokens = []; // 18 spinning PS2 Skyscraper Tokens
  const roads = [];
  const jeepneys = []; // Mixed Manila Jeepneys & Street Cars / Taxis!
  const pedestrians = [];

  let nextId = 1;

  function addBuilding(cx, cz, sx, sy, sz, style, extra = {}) {
    const b = {
      id: nextId++,
      cx, cz, sx, sy, sz,
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minY: 0,
      maxY: sy,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5,
      texId: style.texId,
      tint: style.tint,
      roofTint: style.roofTint,
      isLandmark: !!extra.isLandmark,
      name: extra.name || '',
    };
    buildings.push(b);
    const pad = 0.7;
    perchPoints.push(
      { x: b.minX + pad, y: b.maxY, z: b.minZ + pad, buildingId: b.id },
      { x: b.maxX - pad, y: b.maxY, z: b.minZ + pad, buildingId: b.id },
      { x: b.minX + pad, y: b.maxY, z: b.maxZ - pad, buildingId: b.id },
      { x: b.maxX - pad, y: b.maxY, z: b.maxZ - pad, buildingId: b.id },
      { x: b.cx, y: b.maxY, z: b.cz, buildingId: b.id },
    );
    return b;
  }

  // Avenue centerlines between the 7x7 blocks (bx, bz in -3..3)
  const aveCoords = [];
  for (let i = -3; i <= 2; i++) {
    aveCoords.push((i + 0.5) * BLOCK_STEP);
  }
  for (const a of aveCoords) {
    roads.push({ axis: 'z', coord: a });
    roads.push({ axis: 'x', coord: a });
  }

  // Generate 7x7 city blocks
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 3; gz++) {
      const bx = gx * BLOCK_STEP;
      const bz = gz * BLOCK_STEP;

      // Center Block (0, 0): Barangay Central Plaza & Basketball Court
      if (gx === 0 && gz === 0) {
        props.push({ type: 'hoop', x: bx, y: 0, z: bz - 12.5, rotY: 0 });
        props.push({ type: 'hoop', x: bx, y: 0, z: bz + 12.5, rotY: Math.PI });
        perchPoints.push({ x: bx, y: 3.4, z: bz - 11.7, label: 'North Hoop' });
        perchPoints.push({ x: bx, y: 3.4, z: bz + 11.7, label: 'South Hoop' });

        const bakeryStyle = { texId: TEX.SARI_SHOPHOUSE, tint: [1.0, 0.95, 0.88, 1], roofTint: [0.85, 0.45, 0.32, 1] };
        addBuilding(bx - 14.5, bz - 14.5, 11, 8.5, 10, bakeryStyle, { name: "Tita's Pandesal Bakery", isLandmark: true });
        props.push({ type: 'billboard', x: bx - 14.5, y: 11.5, z: bz - 10.5, rotY: 0, texId: TEX.BILLBOARD_PANDESAL, w: 9.5, h: 4.5 });

        const sariStyle = { texId: TEX.BARANGAY_OCHRE, tint: [1.0, 0.97, 0.85, 1], roofTint: [0.55, 0.72, 0.65, 1] };
        addBuilding(bx + 14.5, bz + 14.5, 11, 9.5, 10, sariStyle, { name: "Lola's Halo-Halo Corner", isLandmark: true });
        props.push({ type: 'billboard', x: bx + 14.5, y: 12.5, z: bz + 10.5, rotY: Math.PI, texId: TEX.BILLBOARD_HALOHALO, w: 9.5, h: 4.5 });

        const palmSpots = [
          [-17, 12], [-17, 0], [-17, -4], [17, -12], [17, 0], [17, 4],
          [-6, -18], [6, -18], [-6, 18], [6, 18],
        ];
        for (const [px, pz] of palmSpots) {
          props.push({ type: 'palm', x: bx + px, y: 0, z: bz + pz, h: 6.5 + rng() * 2.5 });
        }
        continue;
      }

      // Landmark Block (1, -1): The 118m Kalye Clock & Radio Spire (Empire State homage!)
      if (gx === 1 && gz === -1) {
        const spireStyle = { texId: TEX.GLASS_TOWER, tint: [1.0, 0.96, 0.88, 1], roofTint: [0.76, 0.72, 0.66, 1] };
        const baseStyle = { texId: TEX.CONCRETE_TOWER, tint: [0.98, 0.94, 0.86, 1], roofTint: [0.72, 0.68, 0.62, 1] };
        addBuilding(bx, bz, 36, 36, 36, baseStyle, { name: 'Kalye Spire Podium', isLandmark: true });
        addBuilding(bx, bz, 24, 74, 24, spireStyle, { name: 'Kalye Spire Mid', isLandmark: true });
        addBuilding(bx, bz, 14, 98, 14, spireStyle, { name: 'Kalye Clock Crown', isLandmark: true });
        props.push({ type: 'spire_mast', x: bx, y: 98, z: bz, h: 20 });
        perchPoints.push({ x: bx, y: 118.2, z: bz, label: 'Kalye Spire Tip' });
        tokens.push({ id: 'tok_spire', x: bx, y: 119.5, z: bz, collected: false, name: 'Kalye Spire Crown' });
        continue;
      }

      // Regular blocks: 2 to 4 buildings per block with inner alleys (perfect for Wall-Jump chains!)
      const distFromCenter = Math.hypot(gx, gz);
      const layoutRoll = rng();
      const subSpecs = [];

      if (layoutRoll < 0.34) {
        subSpecs.push({ ox: 0, oz: 0, sx: 26 + rng() * 10, sz: 26 + rng() * 10, tallBias: 1.25 });
      } else if (layoutRoll < 0.72) {
        const splitX = rng() < 0.5;
        if (splitX) {
          subSpecs.push({ ox: -10.5, oz: 0, sx: 16.5, sz: 34, tallBias: 1.0 });
          subSpecs.push({ ox: 10.5, oz: 0, sx: 16.5, sz: 34, tallBias: 0.92 });
        } else {
          subSpecs.push({ ox: 0, oz: -10.5, sx: 34, sz: 16.5, tallBias: 1.0 });
          subSpecs.push({ ox: 0, oz: 10.5, sx: 34, sz: 16.5, tallBias: 0.92 });
        }
      } else {
        for (const qx of [-10, 10]) {
          for (const qz of [-10, 10]) {
            subSpecs.push({ ox: qx, oz: qz, sx: 16, sz: 16, tallBias: 0.78 });
          }
        }
      }

      for (const spec of subSpecs) {
        let palIdx;
        if (distFromCenter <= 1.8 && rng() < 0.58) {
          palIdx = rng() < 0.6 ? 0 : 3;
        } else {
          palIdx = Math.floor(rng() * BUILDING_PALETTES.length);
        }
        const style = BUILDING_PALETTES[palIdx];
        const ringBoost = distFromCenter <= 2.1 ? 1.15 : 0.86;
        const h = clamp(
          Math.round((style.minH + rng() * (style.maxH - style.minH)) * spec.tallBias * ringBoost),
          14,
          92,
        );
        const b = addBuilding(bx + spec.ox, bz + spec.oz, spec.sx, h, spec.sz, style);

        if (h >= 54 && spec.sx >= 18 && spec.sz >= 18 && rng() < 0.62) {
          const ph = Math.round(10 + rng() * 14);
          addBuilding(b.cx, b.cz, spec.sx * 0.58, h + ph, spec.sz * 0.58, style);
        }

        const propRoll = rng();
        if (propRoll < 0.28 && h < 66) {
          const wx = b.cx + (rng() - 0.5) * (b.sx * 0.4);
          const wz = b.cz + (rng() - 0.5) * (b.sz * 0.4);
          props.push({ type: 'water_tower', x: wx, y: b.maxY, z: wz });
          perchPoints.push({ x: wx, y: b.maxY + 6.4, z: wz, label: 'Water Tower' });
        } else if (propRoll < 0.46) {
          const bbTex = rng() < 0.5 ? TEX.BILLBOARD_HALOHALO : TEX.BILLBOARD_PANDESAL;
          const rotY = rng() < 0.5 ? 0 : Math.PI * 0.5;
          props.push({ type: 'billboard', x: b.cx, y: b.maxY + 3.4, z: b.cz, rotY, texId: bbTex, w: Math.min(b.sx * 0.82, 12), h: 5.2 });
          perchPoints.push({ x: b.cx, y: b.maxY + 6.2, z: b.cz, label: 'Billboard' });
        } else if (propRoll < 0.72) {
          props.push({ type: 'ac_unit', x: b.cx + b.sx * 0.2, y: b.maxY, z: b.cz - b.sz * 0.2 });
        }
      }
    }
  }

  for (const a of aveCoords) {
    for (let pos = -180; pos <= 180; pos += 36) {
      props.push({ type: 'lamp', x: a - 7.3, y: 0, z: pos, rotY: 0 });
      props.push({ type: 'lamp', x: a + 7.3, y: 0, z: pos + 18, rotY: Math.PI });
    }
  }

  // 18 Skyscraper Tokens
  const tokenCandidates = buildings
    .filter((b) => !b.isLandmark && Math.hypot(b.cx, b.cz) < 185)
    .sort((a, b) => b.maxY - a.maxY);

  tokens.push({ id: 'tok_hoop', x: 0, y: 5.5, z: -10.4, collected: false, name: 'Barangay Hoop Token' });
  tokens.push({ id: 'tok_bakery', x: -14.5, y: 15.2, z: -10.5, collected: false, name: "Tita's Bakery Sign" });

  let picked = 0;
  for (const b of tokenCandidates) {
    if (picked >= 15) break;
    if (tokens.some((t) => Math.hypot(t.x - b.cx, t.z - b.cz) < 34)) continue;
    tokens.push({
      id: `tok_${picked + 1}`,
      x: b.cx,
      y: b.maxY + 2.2,
      z: b.cz,
      collected: false,
      name: `Rooftop Token #${picked + 1}`,
    });
    picked++;
  }

  // 28 Living Street Vehicles: Manila Cars/Taxis + Festive Philippine Jeepneys!
  // Dense traffic on the 4 avenues hugging Barangay Plaza (±29m) so cars are ALWAYS nearby to catch & crash!
  const carColors = [
    [0.95, 0.20, 0.18, 1], // Crimson Sports Sedan
    [0.99, 0.79, 0.12, 1], // Manila Yellow Taxi!
    [0.14, 0.54, 0.96, 1], // Cobalt Street Car
    [0.96, 0.97, 0.99, 1], // Classic White Manila Taxi
    [0.16, 0.76, 0.48, 1], // Emerald Coupe / Jeepney
    [0.88, 0.26, 0.68, 1], // Magenta Fiesta Jeepney
  ];
  // 8 priority vehicles cruising the 4 avenues immediately bordering Barangay Plaza (±29m)!
  const priorityRoutes = [
    { alongZ: true,  roadCoord:  29, dir: -1, startPos:  34, kind: 'car' },
    { alongZ: true,  roadCoord:  29, dir:  1, startPos: -28, kind: 'car' },
    { alongZ: true,  roadCoord: -29, dir:  1, startPos: -32, kind: 'jeepney' },
    { alongZ: true,  roadCoord: -29, dir: -1, startPos:  36, kind: 'car' },
    { alongZ: false, roadCoord: -29, dir:  1, startPos: -30, kind: 'car' },
    { alongZ: false, roadCoord: -29, dir: -1, startPos:  34, kind: 'jeepney' },
    { alongZ: false, roadCoord:  29, dir: -1, startPos:  28, kind: 'car' },
    { alongZ: false, roadCoord:  29, dir:  1, startPos: -34, kind: 'jeepney' },
  ];
  for (let i = 0; i < 28; i++) {
    let alongZ, roadCoord, dir, startPos, kind;
    if (i < priorityRoutes.length) {
      ({ alongZ, roadCoord, dir, startPos, kind } = priorityRoutes[i]);
    } else {
      alongZ = i % 2 === 0;
      roadCoord = aveCoords[i % aveCoords.length];
      dir = (i % 4 < 2) ? 1 : -1;
      startPos = -175 + ((i * 39) % 350);
      kind = i % 3 === 2 ? 'jeepney' : 'car';
    }
    const laneOffset = dir * 3.3;
    const baseSpeed = kind === 'car' ? (15.5 + (i % 4) * 1.8) : (12.8 + (i % 4) * 1.5);
    const halfW = kind === 'car' ? 1.08 : 1.18;
    const halfL = kind === 'car' ? 2.28 : 3.05;
    jeepneys.push({
      id: i,
      kind, // 'car' | 'jeepney'
      alongZ,
      roadCoord,
      laneOffset,
      dir,
      pos: startPos,
      speed: baseSpeed,
      baseSpeed,
      halfW,
      halfL,
      color: carColors[i % carColors.length],
      x: alongZ ? roadCoord + laneOffset : startPos,
      y: 0,
      z: alongZ ? startPos : roadCoord + laneOffset,
      yaw: alongZ ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
      pitch: 0,
      roll: 0,
      crumple: 0,
      caughtByPlayer: false,
      crashed: false,
      crashTimer: 0,
      crashBounceVel: 0,
      freeDriving: false, // True for on-demand F5 oncoming test car!
      smokeTimer: 0,
      honkCooldown: 0,
    });
  }

  // 28 friendly neighborhood pedestrians strolling sidewalks & Barangay Plaza
  const shirtColors = [
    [0.92, 0.34, 0.28, 1],
    [0.24, 0.66, 0.88, 1],
    [0.95, 0.78, 0.22, 1],
    [0.34, 0.76, 0.44, 1],
    [0.88, 0.48, 0.78, 1],
    [0.94, 0.92, 0.88, 1],
  ];
  const skinTones = [
    [0.54, 0.34, 0.22, 1],
    [0.60, 0.39, 0.26, 1],
    [0.48, 0.30, 0.19, 1],
  ];
  for (let i = 0; i < 28; i++) {
    const inPlaza = i < 10;
    let x, z;
    if (inPlaza) {
      const ang = (i / 10) * Math.PI * 2;
      x = Math.cos(ang) * (10 + (i % 3) * 3.5);
      z = Math.sin(ang) * (10 + (i % 3) * 3.5);
    } else {
      const a = aveCoords[i % aveCoords.length];
      x = a + (i % 2 === 0 ? -9.2 : 9.2);
      z = -140 + ((i * 29) % 280);
    }
    pedestrians.push({
      id: i,
      x,
      z,
      homeX: x,
      homeZ: z,
      yaw: rng() * Math.PI * 2,
      phase: rng() * Math.PI * 2,
      speed: 1.5 + rng() * 0.9,
      shirt: shirtColors[i % shirtColors.length],
      skin: skinTones[i % skinTones.length],
      cheerTimer: 0,
      isKid: i % 4 === 0,
    });
  }

  const ufos = createSkylineUfos();

  // 6 Collectible Caustic Black Web-Shooter Powerup Pods (including 1 right in Barangay Central Plaza!)
  const powerupCoords = [
    { x: -9.5, y: 1.35, z: -2.5, name: 'Barangay Plaza Caustic Cartridge' },
    { x: 29,   y: 1.35, z: -28,  name: 'East Avenue Caustic Cartridge' },
    { x: -29,  y: 1.35, z: 24,   name: 'Sari-Sari Corner Caustic Cartridge' },
    { x: 58,   y: 0,    z: -18,  name: 'Makati Rooftop Caustic Pod', snapRoof: true },
    { x: -58,  y: 0,    z: -58,  name: 'Ochre Tower Caustic Pod', snapRoof: true },
    { x: 0,    y: 1.35, z: -62,  name: 'North Avenue Caustic Cartridge' },
  ];
  const powerups = powerupCoords.map((p, idx) => {
    let py = p.y;
    if (p.snapRoof) {
      let bestY = 0;
      for (const b of buildings) {
        if (p.x >= b.minX - 2 && p.x <= b.maxX + 2 && p.z >= b.minZ - 2 && p.z <= b.maxZ + 2) {
          if (b.maxY > bestY) bestY = b.maxY;
        }
      }
      py = bestY + 1.45;
    }
    return { id: 7000 + idx, kind: 'caustic_web', name: p.name, x: p.x, y: py, z: p.z, respawnTimer: 0 };
  });

  return {
    buildings,
    props,
    perchPoints,
    tokens,
    roads,
    aveCoords,
    jeepneys,
    pedestrians,
    ufos,
    powerups,
    plazaCenter: { x: 0, y: 0, z: 0 },
    spirePos: { x: BLOCK_STEP, y: 118.2, z: -BLOCK_STEP },
  };
}

// Update living Car/Jeepney traffic (respecting caught & crashed wreck states!), UFOs, powerups, & cheering pedestrians
export function updateCityActors(city, playerPos, playerSpeed, dt) {
  if (city.ufos) updateSkylineUfos(city.ufos, dt);
  if (city.powerups) {
    for (const pw of city.powerups) {
      if (pw.respawnTimer > 0) pw.respawnTimer = Math.max(0, pw.respawnTimer - dt);
    }
  }
  const limit = CITY_HALF - 8;
  for (const j of city.jeepneys) {
    if (j.caughtByPlayer) {
      // Position & deceleration driven directly by Toto's Car-Catch stance in physics.js!
      continue;
    }

    if (j.crashed) {
      j.crashTimer -= dt;
      // Dramatic rear-up nose-slam & bounce settle physics!
      j.y += j.crashBounceVel * dt;
      j.crashBounceVel -= 22 * dt;
      if (j.y < 0) {
        j.y = 0;
        j.crashBounceVel = Math.abs(j.crashBounceVel) > 2.2 ? -j.crashBounceVel * 0.35 : 0;
      }
      j.pitch = lerpAngleZero(j.pitch, 0.14 * j.crumple, dt * 4.5);
      j.roll = lerpAngleZero(j.roll, 0.08 * j.crumple, dt * 4.5);
      if (j.crashTimer <= 0) {
        // Tow away / respawn smoothly far down the avenue
        j.crashed = false;
        j.freeDriving = false;
        j.crumple = 0;
        j.pitch = 0;
        j.roll = 0;
        j.y = 0;
        j.speed = j.baseSpeed;
        j.pos = -j.dir * (limit - 12);
        j.yaw = j.alongZ ? (j.dir > 0 ? 0 : Math.PI) : (j.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        if (j.alongZ) {
          j.x = j.roadCoord + j.laneOffset;
          j.z = j.pos;
        } else {
          j.x = j.pos;
          j.z = j.roadCoord + j.laneOffset;
        }
      }
      continue;
    }

    // Normal traffic cruise (or free-driving oncoming stunt car!)
    j.speed = j.speed + (j.baseSpeed - j.speed) * Math.min(1, dt * 3);
    if (j.freeDriving) {
      j.x += Math.sin(j.yaw) * j.speed * dt;
      j.z += Math.cos(j.yaw) * j.speed * dt;
      if (Math.abs(j.x) > limit || Math.abs(j.z) > limit) {
        j.freeDriving = false;
        j.yaw = j.alongZ ? (j.dir > 0 ? 0 : Math.PI) : (j.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      }
    } else {
      j.pos += j.dir * j.speed * dt;
      if (j.pos > limit) j.pos = -limit;
      if (j.pos < -limit) j.pos = limit;
      if (j.alongZ) {
        j.x = j.roadCoord + j.laneOffset;
        j.z = j.pos;
      } else {
        j.x = j.pos;
        j.z = j.roadCoord + j.laneOffset;
      }
    }
    j.y = 0;
    j.pitch = 0;
    j.roll = 0;
    if (j.honkCooldown > 0) j.honkCooldown -= dt;
  }

  for (const p of city.pedestrians) {
    p.phase += dt * p.speed * 2.8;
    const dx = playerPos.x - p.x;
    const dz = playerPos.z - p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 20 * 20 && (playerSpeed > 12 || playerPos.y > 4)) {
      p.cheerTimer = Math.max(p.cheerTimer, 1.5);
      p.yaw = Math.atan2(dx, dz);
    } else if (p.cheerTimer > 0) {
      p.cheerTimer -= dt;
    } else {
      const orbit = p.phase * 0.14;
      const nx = p.homeX + Math.sin(orbit) * 4.5;
      const nz = p.homeZ + Math.cos(orbit) * 4.5;
      p.yaw = Math.atan2(nx - p.x, nz - p.z);
      p.x = nx;
      p.z = nz;
    }
  }
}

function lerpAngleZero(a, target, t) {
  return a + (target - a) * Math.min(1, t);
}

// Raycast against all city buildings + ground plane (y = 0)
export function raycastCity(city, origin, dir, maxDist = 140) {
  let best = null;
  let bestT = maxDist;

  if (dir.y < -1e-5 && origin.y >= 0) {
    const t = -origin.y / dir.y;
    if (t >= 0 && t < bestT) {
      bestT = t;
      best = {
        t,
        nx: 0, ny: 1, nz: 0,
        x: origin.x + dir.x * t,
        y: 0,
        z: origin.z + dir.z * t,
        building: null,
      };
    }
  }

  for (const b of city.buildings) {
    const hit = rayVsAABB(origin, dir, b, bestT);
    if (hit && hit.t < bestT) {
      bestT = hit.t;
      best = { ...hit, building: b };
    }
  }
  return best;
}

// Ground/rooftop/UFO-deck elevation directly below (x, z) at or below maxY
export function getSurfaceBelow(city, x, z, maxY) {
  let bestY = 0;
  let bestBuilding = null;
  let bestUfo = null;
  for (const b of city.buildings) {
    if (x >= b.minX - 0.15 && x <= b.maxX + 0.15 && z >= b.minZ - 0.15 && z <= b.maxZ + 0.15) {
      if (b.maxY <= maxY + 0.6 && b.maxY > bestY) {
        bestY = b.maxY;
        bestBuilding = b;
      }
    }
  }
  if (city.ufos) {
    for (const u of city.ufos) {
      if (u.destroyed) continue;
      if (Math.hypot(x - u.x, z - u.z) <= u.radius * 0.98) {
        const deckY = u.y + 0.72;
        if (deckY <= maxY + 1.1 && deckY > bestY) {
          bestY = deckY;
          bestBuilding = null;
          bestUfo = u;
        }
      }
    }
  }
  return { y: bestY, building: bestBuilding, ufo: bestUfo };
}

// Authentic Treyarch Spider-Man 2 Real-Building Corner Anchor Finder:
// Strictly finds a REAL, unobstructed attachment point on an actual skyscraper wall or corner!
// Auto-targets crisp building corners/cornices facing Toto and returns exact exterior normals.
export function findBestSwingAnchor(city, pos, moveDir, preferSide = 0, excludeBuildingId = 0, strictExclude = false) {
  const mLen = Math.hypot(moveDir.x, moveDir.z);
  const fwd = mLen > 0.01 ? { x: moveDir.x / mLen, y: 0, z: moveDir.z / mLen } : { x: 0, y: 0, z: -1 };
  const right = { x: -fwd.z, y: 0, z: fwd.x };

  const minHeight = Math.max(pos.y + 4.5, 11.5);
  const origin = { x: pos.x, y: pos.y + 1.0, z: pos.z };
  let best = null;
  let bestScore = -1e9;

  for (const b of city.buildings) {
    if (b.maxY < minHeight) continue;
    if (strictExclude && excludeBuildingId && b.id === excludeBuildingId) continue;

    const dxCenter = b.cx - pos.x;
    const dzCenter = b.cz - pos.z;
    const approxDist = Math.hypot(dxCenter, dzCenter) - Math.max(b.sx, b.sz) * 0.7;
    if (approxDist > 90) continue;

    // Auto-target crisp exterior building CORNERS & cornices ahead of Toto!
    const targetY = clamp(pos.y + 24, minHeight, b.maxY - 0.35);
    const ay = Math.min(targetY, b.maxY);

    // Evaluate all 4 vertical corner edges of the building + closest wall projection and pick the best corner!
    const corners = [
      { x: b.minX, z: b.minZ, nx: -1, nz: 0, isCorner: true },
      { x: b.maxX, z: b.minZ, nx: 1,  nz: 0, isCorner: true },
      { x: b.minX, z: b.maxZ, nx: -1, nz: 0, isCorner: true },
      { x: b.maxX, z: b.maxZ, nx: 1,  nz: 0, isCorner: true },
    ];
    // Also add forward-lead wall point as fallback
    const leadX = pos.x + fwd.x * 24;
    const leadZ = pos.z + fwd.z * 24;
    let lx = clamp(leadX, b.minX, b.maxX);
    let lz = clamp(leadZ, b.minZ, b.maxZ);
    let lnx = 0, lnz = 0;
    const dMinX = Math.abs(lx - b.minX), dMaxX = Math.abs(b.maxX - lx);
    const dMinZ = Math.abs(lz - b.minZ), dMaxZ = Math.abs(b.maxZ - lz);
    if (lx > b.minX && lx < b.maxX && lz > b.minZ && lz < b.maxZ) {
      const m = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
      if (m === dMinX) { lx = b.minX; lnx = -1; }
      else if (m === dMaxX) { lx = b.maxX; lnx = 1; }
      else if (m === dMinZ) { lz = b.minZ; lnz = -1; }
      else { lz = b.maxZ; lnz = 1; }
    } else {
      if (dMinX < 0.02) lnx = -1;
      else if (dMaxX < 0.02) lnx = 1;
      else if (dMinZ < 0.02) lnz = -1;
      else if (dMaxZ < 0.02) lnz = 1;
    }
    corners.push({ x: lx, z: lz, nx: lnx, nz: lnz, isCorner: false });

    for (const c of corners) {
      const vx = c.x - origin.x;
      const vy = ay - origin.y;
      const vz = c.z - origin.z;
      const dist = Math.hypot(vx, vy, vz);
      if (dist < 10 || dist > 92) continue;

      const invD = 1 / dist;
      const dirX = vx * invD, dirY = vy * invD, dirZ = vz * invD;
      if (dirY < 0.22) continue;

      const forwardAlign = dirX * fwd.x + dirZ * fwd.z;
      if (forwardAlign < 0.12) continue;

      const sideProj = vx * right.x + vz * right.z;
      const absSide = Math.abs(sideProj);
      const sideBonus = absSide >= 5 && absSide <= 28 ? 16 : (absSide < 5 ? -8 : -absSide * 0.28);
      const handBonus = preferSide !== 0 && Math.sign(sideProj) === preferSide ? 7.5 : 0;
      const cornerBonus = c.isCorner ? 9.5 : 0; // Strong crisp auto-targeting to building corners!
      const freshBonus = excludeBuildingId && b.id !== excludeBuildingId ? 10 : 0;
      const distScore = -Math.abs(dist - 32) * 0.58;
      const elevScore = -Math.abs(dirY - 0.62) * 28;
      const score = forwardAlign * 46 + distScore + elevScore + sideBonus + handBonus + cornerBonus + freshBonus;

      if (score <= bestScore) continue;

      // Verify clean unobstructed raycast to that corner/wall
      const rayHit = raycastCity(city, origin, { x: dirX, y: dirY, z: dirZ }, dist + 0.6);
      let finalX = c.x, finalY = ay, finalZ = c.z;
      let finalNx = c.nx, finalNy = 0, finalNz = c.nz;
      let finalBId = b.id;
      let finalDist = dist;

      if (rayHit && rayHit.building) {
        if (rayHit.t < 9.5 || rayHit.y < minHeight - 2.0) continue;
        if (strictExclude && excludeBuildingId && rayHit.building.id === excludeBuildingId) continue;
        finalX = rayHit.x;
        finalY = rayHit.y;
        finalZ = rayHit.z;
        finalNx = rayHit.nx;
        finalNy = rayHit.ny;
        finalNz = rayHit.nz;
        finalBId = rayHit.building.id;
        finalDist = rayHit.t;
      }

      bestScore = score;
      best = {
        x: finalX,
        y: finalY,
        z: finalZ,
        nx: finalNx,
        ny: finalNy,
        nz: finalNz,
        dist: finalDist,
        buildingId: finalBId,
        side: Math.sign(sideProj) || 1,
        isCorner: c.isCorner,
        kind: 'building',
      };
    }
  }

  // Also evaluate live gliding Flying-Saucer UFOs as dynamic overhead web-swing anchors!
  if (city.ufos) {
    for (const u of city.ufos) {
      if (u.destroyed) continue;
      if (strictExclude && excludeBuildingId && u.id === excludeBuildingId) continue;

      const ax = u.x;
      const ay = u.y - 0.85;
      const az = u.z;
      if (ay < pos.y + 3.5) continue;

      const vx = ax - origin.x;
      const vy = ay - origin.y;
      const vz = az - origin.z;
      const dist = Math.hypot(vx, vy, vz);
      if (dist < 8 || dist > 98) continue;

      const invD = 1 / dist;
      const dirX = vx * invD, dirY = vy * invD, dirZ = vz * invD;
      if (dirY < 0.14) continue;

      const forwardAlign = dirX * fwd.x + dirZ * fwd.z;
      if (forwardAlign < 0.25) continue;

      // Ensure no skyscraper blocks line-of-sight to the saucer
      const rayHit = raycastCity(city, origin, { x: dirX, y: dirY, z: dirZ }, dist - 1.5);
      if (rayHit && rayHit.building) continue;

      const sideProj = vx * right.x + vz * right.z;
      // Strong, intuitive lock-on whenever aiming/heading toward an unobstructed overhead UFO!
      const ufoBonus = (forwardAlign >= 0.62 && dist <= 70)
        ? (u.invasionTarget ? 54 : 46)
        : (forwardAlign >= 0.42 ? (u.invasionTarget ? 32 : 22) : 8);
      const distScore = -Math.abs(dist - 28) * 0.45;
      const elevScore = -Math.abs(dirY - 0.58) * 18;
      const score = forwardAlign * 54 + distScore + elevScore + ufoBonus;

      if (score > bestScore) {
        bestScore = score;
        best = {
          x: ax,
          y: ay,
          z: az,
          nx: 0,
          ny: -1,
          nz: 0,
          dist,
          buildingId: u.id,
          ufoId: u.id,
          side: Math.sign(sideProj) || 1,
          isCorner: false,
          kind: 'ufo',
        };
      }
    }
  }

  return best;
}

// Send a speeding Manila street car barreling straight toward Toto from ~14m ahead (for instant on-demand Car Catch!)
export function launchOncomingCarAtPlayer(city, playerPos, playerYaw) {
  const v = city.jeepneys.find((c) => c.kind === 'car' && !c.caughtByPlayer && !c.crashed) || city.jeepneys[0];
  const fx = Math.sin(playerYaw);
  const fz = Math.cos(playerYaw);
  v.crashed = false;
  v.caughtByPlayer = false;
  v.freeDriving = true;
  v.crumple = 0;
  v.pitch = 0;
  v.roll = 0;
  v.y = 0;
  v.x = playerPos.x + fx * 13.5;
  v.z = playerPos.z + fz * 13.5;
  v.yaw = Math.atan2(-fx, -fz); // Aimed straight toward Toto!
  v.speed = 18.5;
  v.baseSpeed = 18.5;
  return v;
}

// Find nearby building wall for snappy mid-air Parkour Wall-Jump / Wall-Kick!
export function findNearbyWall(city, pos, radius = 2.15) {
  let best = null;
  let bestD = radius;

  for (const b of city.buildings) {
    if (pos.y < 0.2 || pos.y > b.maxY - 0.35) continue;
    const nearX = clamp(pos.x, b.minX, b.maxX);
    const nearZ = clamp(pos.z, b.minZ, b.maxZ);
    const dx = pos.x - nearX;
    const dz = pos.z - nearZ;
    const d = Math.hypot(dx, dz);
    if (d < bestD && d > 1e-4) {
      bestD = d;
      const nx = Math.abs(dx) >= Math.abs(dz) ? Math.sign(dx) : 0;
      const nz = Math.abs(dx) >= Math.abs(dz) ? 0 : Math.sign(dz);
      best = {
        building: b,
        dist: d,
        nx,
        nz,
        contactX: nearX,
        contactY: pos.y + 0.65,
        contactZ: nearZ,
      };
    }
  }
  return best;
}

// Find best rooftop ledge / water tower / spire perch for Web-Zip
export function findBestZipTarget(city, pos, lookDir) {
  const l = Math.hypot(lookDir.x, lookDir.y, lookDir.z) || 1;
  const dir = { x: lookDir.x / l, y: lookDir.y / l, z: lookDir.z / l };
  let best = null;
  let bestScore = -1e9;

  for (const pt of city.perchPoints) {
    const vx = pt.x - pos.x;
    const vy = pt.y - pos.y;
    const vz = pt.z - pos.z;
    const dist = Math.hypot(vx, vy, vz);
    if (dist < 6 || dist > 62) continue;
    const align = (vx * dir.x + vy * dir.y + vz * dir.z) / dist;
    if (align < 0.72) continue;
    const score = align * 65 - Math.abs(dist - 26) * 0.5 + (vy > 0 ? 6 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = { ...pt, dist, align, kind: 'perch' };
    }
  }

  // Also allow Web-Zipping straight onto the top deck of any gliding Flying-Saucer UFO!
  if (city.ufos) {
    for (const u of city.ufos) {
      if (u.destroyed) continue;
      const tx = u.x, ty = u.y + 0.78, tz = u.z;
      const vx = tx - pos.x, vy = ty - pos.y, vz = tz - pos.z;
      const dist = Math.hypot(vx, vy, vz);
      if (dist < 6 || dist > 78) continue;
      const align = (vx * dir.x + vy * dir.y + vz * dir.z) / dist;
      if (align < 0.68) continue;
      const score = align * 72 - Math.abs(dist - 32) * 0.42 + (u.invasionTarget ? 22 : 16);
      if (score > bestScore) {
        bestScore = score;
        best = { x: tx, y: ty, z: tz, label: 'UFO DECK', dist, align, kind: 'ufo', ufoId: u.id };
      }
    }
  }

  return best;
}

// Build batched static WebGL2 meshes grouped by texture ID
export function buildCityBatches(gl, city, MeshBuilder) {
  const buckets = new Map();
  function getBucket(texId, opts = {}) {
    const key = `${texId}_${opts.emissive || 0}_${opts.castShadow === false ? 0 : 1}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        texId,
        emissive: opts.emissive || 0,
        rim: opts.rim ?? 0.16,
        castShadow: opts.castShadow !== false,
        builder: new MeshBuilder(),
      });
    }
    return buckets.get(key).builder;
  }

  const roofB = getBucket(TEX.ROOF_CONCRETE, { castShadow: false, rim: 0.05 });
  roofB.addTopFace(0, -0.08, 0, CITY_HALF * 2.4, CITY_HALF * 2.4, [0.78, 0.76, 0.72, 1], 14);

  // Clean non-overlapping road segments (zero coplanar intersection z-fighting!)
  const roadB = getBucket(TEX.ROAD_ASPHALT, { castShadow: false, rim: 0.04 });
  const roadLen = CITY_HALF * 2.15;
  const hw = ROAD_WIDTH * 0.5;
  for (const r of city.roads) {
    if (r.axis === 'z') {
      roadB.addQuad(
        [r.coord - hw, 0.02, roadLen * 0.5],
        [r.coord + hw, 0.02, roadLen * 0.5],
        [r.coord + hw, 0.02, -roadLen * 0.5],
        [r.coord - hw, 0.02, -roadLen * 0.5],
        [0, 1, 0],
        [0, 0], [1, 0], [1, roadLen / 16], [0, roadLen / 16],
        [1, 1, 1, 1],
      );
    } else {
      // Split X-roads between Z-avenues so X and Z slabs NEVER overlap & z-fight!
      const stops = [-roadLen * 0.5];
      for (const a of city.aveCoords) {
        stops.push(a - hw, a + hw);
      }
      stops.push(roadLen * 0.5);
      for (let i = 0; i < stops.length; i += 2) {
        const x0 = stops[i], x1 = stops[i + 1];
        if (x1 - x0 < 0.5) continue;
        const len = x1 - x0;
        roadB.addQuad(
          [x0, 0.02, r.coord + hw],
          [x0, 0.02, r.coord - hw],
          [x1, 0.02, r.coord - hw],
          [x1, 0.02, r.coord + hw],
          [0, 1, 0],
          [0, 0], [1, 0], [1, len / 16], [0, len / 16],
          [1, 1, 1, 1],
        );
      }
    }
  }

  // Barangay Basketball Court elevated cleanly above concrete plaza (zero z-fight!)
  const courtB = getBucket(TEX.PLAZA_COURT, { castShadow: false, rim: 0.06 });
  courtB.addTopFace(0, 0.06, 0, 16, 26, [1, 1, 1, 1], 0);

  const whiteB = getBucket(TEX.WHITE, { rim: 0.22 });
  const roofSolidB = getBucket(TEX.ROOF_CONCRETE, { rim: 0.14 });
  for (const b of city.buildings) {
    const wallB = getBucket(b.texId, { rim: 0.18 });
    wallB.addBox(b.cx, b.sy * 0.5, b.cz, b.sx, b.sy, b.sz, b.tint, 12, false);
    roofSolidB.addTopFace(b.cx, b.sy + 0.02, b.cz, b.sx, b.sz, b.roofTint, 10);
    // Clean recessed cornice band (top sits cleanly BELOW roof slab -> ZERO rooftop z-fighting!)
    whiteB.addBox(b.cx, b.sy - 0.38, b.cz, b.sx + 0.36, 0.62, b.sz + 0.36, [0.85, 0.82, 0.76, 1], 0, false);
  }

  for (const p of city.props) {
    if (p.type === 'water_tower') {
      const legCol = [0.34, 0.36, 0.4, 1];
      for (const ox of [-1.2, 1.2]) {
        for (const oz of [-1.2, 1.2]) {
          whiteB.addBox(p.x + ox, p.y + 1.5, p.z + oz, 0.26, 3.0, 0.26, legCol);
        }
      }
      whiteB.addCylinder(p.x, p.y + 4.3, p.z, 2.0, 2.0, 2.7, 12, [0.64, 0.45, 0.3, 1]);
      whiteB.addCylinder(p.x, p.y + 6.1, p.z, 2.2, 0.1, 1.2, 12, [0.42, 0.38, 0.35, 1]);
    } else if (p.type === 'ac_unit') {
      whiteB.addBox(p.x, p.y + 0.85, p.z, 2.6, 1.7, 2.2, [0.76, 0.78, 0.8, 1]);
      whiteB.addCylinder(p.x, p.y + 1.75, p.z, 0.65, 0.65, 0.25, 10, [0.25, 0.28, 0.32, 1]);
    } else if (p.type === 'spire_mast') {
      whiteB.addCylinder(p.x, p.y + p.h * 0.5, p.z, 1.6, 0.22, p.h, 12, [0.92, 0.86, 0.68, 1]);
      whiteB.addSphere(p.x, p.y + p.h, p.z, 0.75, 8, 10, [1.0, 0.84, 0.25, 1]);
    } else if (p.type === 'hoop') {
      const fz = p.rotY === 0 ? 1 : -1;
      whiteB.addCylinder(p.x, 2.1, p.z, 0.14, 0.14, 4.2, 8, [0.28, 0.3, 0.34, 1]);
      whiteB.addBox(p.x, 3.6, p.z + fz * 0.55, 2.2, 1.3, 0.14, [0.96, 0.96, 0.96, 1]);
      whiteB.addBox(p.x, 3.1, p.z + fz * 0.95, 0.85, 0.08, 0.75, [0.95, 0.35, 0.12, 1]);
    } else if (p.type === 'palm') {
      whiteB.addCylinder(p.x, p.h * 0.5, p.z, 0.38, 0.22, p.h, 8, [0.56, 0.41, 0.28, 1]);
      const frondCol = [0.2, 0.62, 0.24, 1];
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const fx = p.x + Math.cos(ang) * 1.45;
        const fz = p.z + Math.sin(ang) * 1.45;
        whiteB.addBox(fx, p.y + p.h + 0.15, fz, 2.4, 0.24, 0.9, frondCol);
      }
      whiteB.addSphere(p.x, p.y + p.h + 0.35, p.z, 0.75, 6, 8, [0.24, 0.66, 0.26, 1]);
    } else if (p.type === 'lamp') {
      whiteB.addCylinder(p.x, 3.6, p.z, 0.15, 0.1, 7.2, 6, [0.25, 0.28, 0.32, 1]);
      const armDir = p.rotY === 0 ? 1 : -1;
      whiteB.addBox(p.x + armDir * 0.9, 7.1, p.z, 1.9, 0.16, 0.18, [0.3, 0.33, 0.38, 1]);
      const glowB = getBucket(TEX.WHITE, { emissive: 0.9, castShadow: false });
      glowB.addBox(p.x + armDir * 1.6, 6.95, p.z, 0.55, 0.2, 0.38, [1.0, 0.92, 0.66, 1]);
    } else if (p.type === 'billboard') {
      whiteB.addBox(p.x - p.w * 0.3, p.y - p.h * 0.45, p.z, 0.3, p.h * 0.7, 0.3, [0.26, 0.28, 0.32, 1]);
      whiteB.addBox(p.x + p.w * 0.3, p.y - p.h * 0.45, p.z, 0.3, p.h * 0.7, 0.3, [0.26, 0.28, 0.32, 1]);
      const bbB = getBucket(p.texId, { emissive: 0.25 });
      const hw = p.w * 0.5, hh = p.h * 0.5;
      if (Math.abs(p.rotY) < 0.1 || Math.abs(p.rotY - Math.PI) < 0.1) {
        bbB.addQuad([p.x - hw, p.y - hh, p.z + 0.22], [p.x + hw, p.y - hh, p.z + 0.22], [p.x + hw, p.y + hh, p.z + 0.22], [p.x - hw, p.y + hh, p.z + 0.22], [0, 0, 1], [0, 1], [1, 1], [1, 0], [0, 0]);
        bbB.addQuad([p.x + hw, p.y - hh, p.z - 0.22], [p.x - hw, p.y - hh, p.z - 0.22], [p.x - hw, p.y + hh, p.z - 0.22], [p.x + hw, p.y + hh, p.z - 0.22], [0, 0, -1], [0, 1], [1, 1], [1, 0], [0, 0]);
      } else {
        bbB.addQuad([p.x + 0.22, p.y - hh, p.z + hw], [p.x + 0.22, p.y - hh, p.z - hw], [p.x + 0.22, p.y + hh, p.z - hw], [p.x + 0.22, p.y + hh, p.z + hw], [1, 0, 0], [0, 1], [1, 1], [1, 0], [0, 0]);
        bbB.addQuad([p.x - 0.22, p.y - hh, p.z - hw], [p.x - 0.22, p.y - hh, p.z + hw], [p.x - 0.22, p.y + hh, p.z + hw], [p.x - 0.22, p.y + hh, p.z - hw], [-1, 0, 0], [0, 1], [1, 1], [1, 0], [0, 0]);
      }
    }
  }

  const batches = [];
  for (const b of buckets.values()) {
    if (b.builder.indices.length === 0) continue;
    batches.push({
      texId: b.texId,
      emissive: b.emissive,
      rim: b.rim,
      castShadow: b.castShadow,
      mesh: b.builder.build(gl),
    });
  }
  return batches;
}
