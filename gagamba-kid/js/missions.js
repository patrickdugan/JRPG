// Iconic Treyarch Spider-Man 2 (PS2) City Activities & Filipino Neighborhood Missions:
// 1. "MY BALLOON!!" Balloon Rescue (beloved PS2 Spider-Man 2 classic!)
// 2. "Tita's Pandesal & Lumpia Express" (homage to Spider-Man 2's iconic Pizza Delivery!)
// 3. "Skyline Ring Gauntlet" (high-speed web-swinging sky ring race!)
// 4. "Barangay Street Patrol" (web-combat & Gagamba-Sense counter battle!)
// Plus 18 collectible Skyscraper Tokens & dynamic neighborhood chatter!

import { clamp, v3Dist } from './math.js';
import { getSurfaceBelow } from './city.js';
import { applyBossDamage, BOSS_TAUNTS, createElBerdugoBoss, updateElBerdugoBoss } from './boss.js';
import {
  applySkinwalkerDamage, createSkinwalkerBoss, createSkinwalkerDecoy,
  SKINWALKER_TAUNTS, updateSkinwalkerBoss,
} from './skinwalker.js';
import {
  activateInvasionUfos, ALIEN_CHATTER, createAlienSquad, damageUfo,
  resetUfosToFreeRoam, updateAlienInvasionCombat,
} from './aliens.js';

export const MISSION_TYPES = {
  BALLOON: 'balloon',
  PANDESAL: 'pandesal',
  RINGS: 'rings',
  CRIME: 'crime',
  BOSS: 'boss',
  SKINWALKER: 'skinwalker',
  ALIENS: 'aliens',
};

const FILIPINO_CHEERS = [
  'Kuya on the corner: "ASTIG!! Ang taas ng talon mo, Toto!"',
  'Lola at Sari-Sari: "Ingat ka diyan sa taas, bunso!"',
  'Jeepney Driver: "WHOA! Bilis mo pa sa jeep ko, Gagamba Kid!"',
  'Kid at Basketball Court: "WHOA!! Do a backflip, Toto!"',
  'Tita at Bakery: "Salamat, anak! Mainit pa ang pandesal!"',
  'Barangay Tanod: "New Manila is safe with Gagamba Kid!"',
];

export function createMissionManager(city) {
  return {
    city,
    active: null, // { type, title, subtitle, phase, timer, maxTimer, ... }
    completedCount: 0,
    completedTypes: new Set(),
    enemies: [],
    boss: null,
    skinwalker: null,
    // Organic Villain Build-Up Over Time (0: peaceful -> 1: skyline rumors -> 2: avenue NPC predation prowl -> 3: rooftop chase showdown -> 4: defeated)
    villainArc: {
      stage: 0,
      timer: 0,
    },
    // Organic Skinwalker Urban-Legend Arc (0: calm -> 1: kalye whispers -> 2: disguised mimic prowl -> 3: hunt -> 4: defeated)
    skinwalkerArc: {
      stage: 0,
      timer: 0,
    },
    nextDecoyId: 2000,
    chatterText: 'Hold SHIFT/RMB to shoot corner webs (1 at a time, max 2 mutual anchors!). Watch the skyline for rumors...',
    chatterTimer: 7.0,
    bannerText: '',
    bannerSub: '',
    bannerTimer: 0,
    cheerCooldown: 0,
    beacon: null, // { x, y, z, color, label }
    events: [],
    balloonObj: null, // { x, y, z, held, kidPos, color }
    rings: [], // [{ x, y, z, passed }]
    deliveryTargets: [], // [{ x, y, z, label, done }]
    deliveryIntegrity: 100,
    plasmaBolts: [], // Active glowing Alien Plasma projectiles
    causticPuddles: [], // Bubbling black & neon-lime caustic acid traps!
  };
}

export function spawnCausticPuddle(mm, x, y, z, r = 3.2, life = 6.2) {
  const surfY = getSurfaceBelow(mm.city, x, z, y + 1.5).y;
  mm.causticPuddles.push({ x, y: surfY, z, r, life, maxLife: life, tick: 0 });
  if (mm.causticPuddles.length > 12) mm.causticPuddles.shift();
}

export function activateCausticPowerup(mm, player, sourceLabel = 'Caustic Cartridge') {
  player.causticTimer = player.maxCaustic;
  player.heroPoints += 150;
  player.reflex = Math.min(player.maxReflex, player.reflex + 25);
  showBanner(mm, 'CAUSTIC BLACK WEB-SHOOTER!!', `${sourceLabel} — Melts armor, shields & UFO hulls (${player.maxCaustic}s)!`, 3.4);
  showChatter(mm, 'Toto: "WHOA!! Black caustic webs — sizzling acid that melts shields, UFOs & baddies on contact!!"', 4.8);
  mm.events.push({ type: 'caustic_pickup', x: player.pos.x, y: player.pos.y + 1.0, z: player.pos.z });
}

function showBanner(mm, title, sub = '', duration = 3.2) {
  mm.bannerText = title;
  mm.bannerSub = sub;
  mm.bannerTimer = duration;
}

function showChatter(mm, text, duration = 4.2) {
  mm.chatterText = text;
  mm.chatterTimer = duration;
}

export function advanceVillainArc(mm, player, forceStage = null) {
  const arc = mm.villainArc;
  const targetStage = forceStage !== null ? forceStage : Math.min(3, arc.stage + 1);
  if (targetStage <= arc.stage && mm.boss && !mm.boss.defeated) return;
  arc.stage = targetStage;
  arc.timer = 0;

  if (targetStage === 1) {
    // Stage 1: Rumors & Distant Skyline Sighting (~125m away on a tall skyscraper!)
    const sx = 88, sz = -88;
    const sy = getSurfaceBelow(mm.city, sx, sz, 130).y;
    mm.boss = createElBerdugoBoss(sx, sy, sz);
    mm.boss.state = 'prowl';
    showBanner(mm, 'SKYLINE RUMORS...', 'A massive black symbiote was spotted climbing Makati towers!', 3.6);
    showChatter(mm, BOSS_TAUNTS.rumor, 5.5);
    mm.events.push({ type: 'boss_rumor' });
  } else if (targetStage === 2) {
    // Stage 2: Prowl & NPC Predation ~48m away on a nearby avenue (NOT dropped raw on Toto's face!)
    if (!mm.boss || mm.boss.defeated) {
      const px = clamp(player.pos.x + 42, -160, 160);
      const pz = clamp(player.pos.z - 32, -160, 160);
      const py = getSurfaceBelow(mm.city, px, pz, 120).y;
      mm.boss = createElBerdugoBoss(px, py, pz);
    }
    mm.boss.state = 'hunt_npc';
    if (!mm.enemies.includes(mm.boss)) mm.enemies.push(mm.boss);
    showBanner(mm, 'EL BERDUGO ON THE PROWL!', 'He is hunting civilians to become INVINCIBLE — pull him up to the rooftops!', 4.0);
    showChatter(mm, BOSS_TAUNTS.prowl, 5.5);
    mm.events.push({ type: 'boss_prowl' });
  } else if (targetStage === 3) {
    // Stage 3: Full City-Wide Rooftop Chase & Boss Showdown!
    if (!mm.boss || mm.boss.defeated) {
      const px = clamp(player.pos.x + 46, -160, 160);
      const pz = clamp(player.pos.z - 30, -160, 160);
      const py = getSurfaceBelow(mm.city, px, pz, 120).y;
      mm.boss = createElBerdugoBoss(px, py, pz);
    }
    if (mm.boss.state === 'prowl') mm.boss.state = 'hunt_npc';
    if (!mm.enemies.includes(mm.boss)) mm.enemies.push(mm.boss);
    mm.active = {
      type: MISSION_TYPES.BOSS,
      title: 'HUNT: EL BERDUGO!',
      subtitle: 'He feeds on NPCs for INVINCIBILITY! Get chase distance UP ON ROOFTOPS to shatter his shield!',
      phase: 'boss',
      timer: 210,
      maxTimer: 210,
      reward: 1500,
    };
    mm.beacon = { x: mm.boss.pos.x, y: mm.boss.pos.y + 2.5, z: mm.boss.pos.z, color: [0.96, 0.14, 0.22, 1], label: 'EL BERDUGO' };
    showBanner(mm, 'EL BERDUGO GIVES CHASE!!', 'Draw him UP ON ROOFTOPS to burn his Invincibility Shield, then strike!', 4.2);
    showChatter(mm, BOSS_TAUNTS.intro, 5.5);
    mm.events.push({ type: 'mission_start', mission: MISSION_TYPES.BOSS });
  }
}

function findSkinwalkerSidewalkSpot(city, playerPos, minDist = 34, maxDist = 72) {
  let best = null;
  let bestScore = Infinity;
  for (const ped of city.pedestrians) {
    const d = Math.hypot(ped.x - playerPos.x, ped.z - playerPos.z);
    const targetD = (minDist + maxDist) * 0.5;
    const penalty = (d < minDist ? (minDist - d) * 4 : 0) + (d > maxDist ? (d - maxDist) * 2 : 0) + Math.abs(d - targetD);
    if (penalty < bestScore) {
      bestScore = penalty;
      best = ped;
    }
  }
  if (best) return { x: best.x + 1.4, y: 0, z: best.z + 1.0 };
  return { x: clamp(playerPos.x - 36, -145, 145), y: 0, z: clamp(playerPos.z - 28, -145, 145) };
}

export function advanceSkinwalkerArc(mm, player, forceStage = null) {
  const arc = mm.skinwalkerArc;
  const targetStage = forceStage !== null ? forceStage : Math.min(3, arc.stage + 1);
  if (targetStage <= arc.stage && mm.skinwalker && !mm.skinwalker.defeated) return;
  arc.stage = targetStage;
  arc.timer = 0;

  if (targetStage === 1) {
    // Stage 1: Eerie Kalye Whispers & distant disguised sighting on a far Barangay sidewalk (~88m away!)
    const spot = findSkinwalkerSidewalkSpot(mm.city, player.pos, 78, 125);
    mm.skinwalker = createSkinwalkerBoss(spot.x, 0, spot.z, mm.city);
    mm.skinwalker.state = 'stalk_disguised';
    mm.skinwalker.form = 'disguise';
    showBanner(mm, 'KALYE WHISPERS...', 'Neighbors swear a familiar stranger with glowing eyes is stalking the avenue...', 3.8);
    showChatter(mm, SKINWALKER_TAUNTS.whisper, 5.5);
    mm.events.push({ type: 'skinwalker_whisper' });
  } else if (targetStage === 2) {
    // Stage 2: Mimic Prowl ~42m away disguised right among Barangay pedestrians (NO raw drop-in!)
    if (!mm.skinwalker || mm.skinwalker.defeated) {
      const spot = findSkinwalkerSidewalkSpot(mm.city, player.pos, 34, 60);
      mm.skinwalker = createSkinwalkerBoss(spot.x, 0, spot.z, mm.city);
    }
    mm.skinwalker.state = 'stalk_disguised';
    mm.skinwalker.form = 'disguise';
    if (!mm.enemies.includes(mm.skinwalker)) mm.enemies.push(mm.skinwalker);
    showBanner(mm, 'SKINWALKER IN DISGUISE!', 'Watch for twitching heads & green eyes — Web-Shot [K] to UNMASK!', 4.0);
    showChatter(mm, SKINWALKER_TAUNTS.prowl, 5.5);
    mm.events.push({ type: 'skinwalker_whisper' });
  } else if (targetStage === 3) {
    // Stage 3: Full Hunt for Anino — The Kalye Skinwalker!
    if (!mm.skinwalker || mm.skinwalker.defeated) {
      const spot = findSkinwalkerSidewalkSpot(mm.city, player.pos, 34, 58);
      mm.skinwalker = createSkinwalkerBoss(spot.x, 0, spot.z, mm.city);
    }
    if (!mm.enemies.includes(mm.skinwalker)) mm.enemies.push(mm.skinwalker);
    mm.active = {
      type: MISSION_TYPES.SKINWALKER,
      title: 'HUNT: ANINO THE SKINWALKER!',
      subtitle: 'Spot the twitching imposter with Gagamba-Sense! Web-Shot [K] or Reflex [V] to UNMASK!',
      phase: 'skinwalker',
      timer: 210,
      maxTimer: 210,
      reward: 1600,
    };
    mm.beacon = {
      x: mm.skinwalker.pos.x, y: mm.skinwalker.pos.y + 2.4, z: mm.skinwalker.pos.z,
      color: [0.46, 1.0, 0.58, 1],
      label: 'SUSPECT IMPOSTER',
    };
    showBanner(mm, 'ANINO — THE KALYE SKINWALKER!', 'Find the twitching imposter in the crowd & hit [K] Web-Shot to rip off his disguise!', 4.2);
    showChatter(mm, SKINWALKER_TAUNTS.prowl, 5.5);
    mm.events.push({ type: 'mission_start', mission: MISSION_TYPES.SKINWALKER });
  }
}

function spawnSkinwalkerDecoys(mm, sw) {
  // Remove old defeated/lingering decoys first
  mm.enemies = mm.enemies.filter((e) => !e.isSkinwalkerDecoy);
  const offsets = [[-14, 10], [15, -11]];
  let spawned = 0;
  for (const [ox, oz] of offsets) {
    const dx = clamp(sw.pos.x + ox, -155, 155);
    const dz = clamp(sw.pos.z + oz, -155, 155);
    const ped = mm.city.pedestrians[(mm.nextDecoyId + spawned) % mm.city.pedestrians.length];
    const dec = createSkinwalkerDecoy(
      mm.nextDecoyId++,
      dx,
      dz,
      ped ? ped.shirt : sw.disguiseShirt,
      ped ? ped.skin : sw.disguiseSkin,
    );
    mm.enemies.push(dec);
    spawned++;
  }
  sw.activeDecoyCount = spawned;
}

export function startMission(mm, type, player) {
  if (type === MISSION_TYPES.BOSS) {
    // Advance villain story escalation cleanly rather than dropping him raw on Toto's face!
    if (mm.villainArc.stage < 2 || !mm.boss || mm.boss.defeated) {
      mm.villainArc.stage = 0;
      mm.boss = null;
      advanceVillainArc(mm, player, 2);
      advanceVillainArc(mm, player, 3);
    } else {
      advanceVillainArc(mm, player, 3);
    }
    return;
  }

  if (type === MISSION_TYPES.SKINWALKER) {
    // Launch Anino's eerie disguised hunt at safe stalking distance (never raw drop-in!)
    mm.enemies = mm.enemies.filter((e) => !e.isSkinwalkerDecoy);
    if (mm.skinwalkerArc.stage < 2 || !mm.skinwalker || mm.skinwalker.defeated) {
      mm.skinwalkerArc.stage = 0;
      mm.skinwalker = null;
      advanceSkinwalkerArc(mm, player, 2);
      advanceSkinwalkerArc(mm, player, 3);
    } else {
      advanceSkinwalkerArc(mm, player, 3);
    }
    return;
  }

  mm.enemies = mm.enemies.filter((e) => e.isBoss && !e.defeated);
  mm.balloonObj = null;
  mm.rings = [];
  mm.deliveryTargets = [];
  mm.deliveryIntegrity = 100;
  mm.plasmaBolts = [];
  if (type !== MISSION_TYPES.ALIENS && mm.city.ufos) {
    resetUfosToFreeRoam(mm.city.ufos);
  }

  if (type === MISSION_TYPES.ALIENS) {
    // ALIEN INVASION! 3 low-flying Invasion UFOs + 5 beamed-in Alien Troopers & Hover Commander!
    if (mm.city.ufos) activateInvasionUfos(mm.city.ufos);
    const squad = createAlienSquad(0, -14);
    for (const a of squad) mm.enemies.push(a);
    mm.active = {
      type,
      title: 'ALIEN INVASION!',
      subtitle: 'Web-swing/zip onto UFOs [SHIFT]/[E], smash/web-shoot saucers [J]/[K], & stop the Aliens!',
      phase: 'invasion',
      timer: 150,
      maxTimer: 150,
      reward: 1200,
    };
    const u0 = mm.city.ufos?.find((u) => u.invasionTarget && !u.destroyed);
    mm.beacon = u0
      ? { x: u0.x, y: u0.y, z: u0.z, color: [0.28, 1.0, 0.58, 1], label: 'INVASION UFO' }
      : { x: 0, y: 2, z: -14, color: [0.28, 1.0, 0.58, 1], label: 'ALIEN SQUAD' };
    showBanner(mm, 'ALIEN INVASION!!', 'Web-shoot onto the Flying Saucers & stop the Alien Troopers!', 4.0);
    showChatter(mm, ALIEN_CHATTER.invasionStart, 5.5);
    mm.events.push({ type: 'mission_start', mission: type });
    return;
  }

  if (type === MISSION_TYPES.BALLOON) {
    // Classic Spider-Man 2 "MY BALLOON!!" rescue!
    const kidPos = { x: 8, y: 0, z: -4 };
    const startY = 14;
    mm.balloonObj = {
      x: kidPos.x + 12,
      y: startY,
      z: kidPos.z - 16,
      vx: 2.2,
      vy: 2.4,
      vz: -1.6,
      held: false,
      kidPos,
      color: [0.98, 0.22, 0.34, 1],
    };
    mm.active = {
      type,
      title: 'BALLOON RESCUE!',
      subtitle: 'Swing up and grab the kid\'s floating balloon before it escapes!',
      phase: 'catch',
      timer: 65,
      maxTimer: 65,
      reward: 500,
    };
    mm.beacon = { x: mm.balloonObj.x, y: mm.balloonObj.y, z: mm.balloonObj.z, color: [0.22, 0.72, 1.0, 1], label: 'BALLOON' };
    showBanner(mm, 'MY BALLOON!!', 'Swing up to catch the balloon and bring it back to the Plaza!', 3.6);
    showChatter(mm, 'Little Kid: "HUHU! MY BALLOON! Please save my red balloon, Gagamba Kid!"', 5.0);
    mm.events.push({ type: 'mission_start', mission: type });
  } else if (type === MISSION_TYPES.PANDESAL) {
    // Spider-Man 2 Pizza Delivery homage -> Tita's Pandesal & Lumpia Express!
    const targets = [
      { x: 58, y: 36, z: -18, label: 'Makati Terrace Rooftop', done: false },
      { x: -58, y: 24, z: -58, label: 'Barangay Ochre Roof', done: false },
      { x: 29, y: 0.2, z: 58, label: 'Jeepney Avenue Stop', done: false },
    ];
    // Snap each rooftop target onto actual surface height below it!
    for (const t of targets) {
      let bestY = 0;
      for (const b of mm.city.buildings) {
        if (t.x >= b.minX - 2 && t.x <= b.maxX + 2 && t.z >= b.minZ - 2 && t.z <= b.maxZ + 2) {
          if (b.maxY > bestY) bestY = b.maxY;
        }
      }
      t.y = bestY + 0.2;
    }
    mm.deliveryTargets = targets;
    mm.active = {
      type,
      title: "TITA'S PANDESAL EXPRESS!",
      subtitle: 'Deliver hot pandesal to 3 stops before time runs out! Keep it steady!',
      phase: 'deliver',
      index: 0,
      timer: 75,
      maxTimer: 75,
      reward: 750,
    };
    const first = targets[0];
    mm.beacon = { x: first.x, y: first.y, z: first.z, color: [1.0, 0.82, 0.16, 1], label: 'DELIVERY 1/3' };
    showBanner(mm, "TITA'S PANDESAL EXPRESS!", 'Deliver 3 hot bags across New Manila — hurry!', 3.6);
    showChatter(mm, 'Tita: "Toto! Hot pandesal & lumpia — 3 deliveries! Don\'t smash the bag, anak!"', 5.0);
    mm.events.push({ type: 'mission_start', mission: type });
  } else if (type === MISSION_TYPES.RINGS) {
    // Skyscraper Web-Swinging Ring Gauntlet curving down avenues and around Kalye Spire!
    const ringCoords = [
      [0, 18, -28],
      [29, 26, -42],
      [29, 32, -88],
      [62, 42, -96],
      [88, 52, -58],
      [88, 38, 0],
      [58, 28, 30],
      [29, 22, 30],
      [0, 24, 12],
    ];
    mm.rings = ringCoords.map(([x, y, z], idx) => ({ idx, x, y, z, passed: false }));
    mm.active = {
      type,
      title: 'SKYLINE RING RACE!',
      subtitle: 'Swing through all 9 glowing rings down the Kalye avenues!',
      phase: 'race',
      index: 0,
      timer: 70,
      maxTimer: 70,
      reward: 800,
    };
    const r0 = mm.rings[0];
    mm.beacon = { x: r0.x, y: r0.y, z: r0.z, color: [0.76, 0.32, 1.0, 1], label: 'RING 1/9' };
    showBanner(mm, 'SKYLINE RING RACE!', 'Chain fast web-swings through all 9 floating rings!', 3.4);
    showChatter(mm, 'Announcer: "Hold SHIFT to swing, tap SPACE mid-swing for WEB-BOOST!"', 4.8);
    mm.events.push({ type: 'mission_start', mission: type });
  } else if (type === MISSION_TYPES.CRIME) {
    // Street Crime Patrol on the Sari-Sari Plaza sidewalk corner (clear of active avenue traffic!)
    const center = { x: -20.5, y: 0, z: 18 };
    const spawnOffsets = [
      [-3.5, 0, -2.5], [3.5, 0, -2.0], [0, 0, 3.8], [-2.5, 0, 3.2],
    ];
    mm.enemies = spawnOffsets.map(([ox, oy, oz], idx) => ({
      id: idx + 1,
      kind: idx === 3 ? 'drone' : 'thug',
      pos: { x: center.x + ox, y: idx === 3 ? 2.4 : 0, z: center.z + oz },
      vel: { x: 0, y: 0, z: 0 },
      yaw: 0,
      hp: idx === 3 ? 45 : 60,
      maxHp: idx === 3 ? 45 : 60,
      webbed: 0, // >= 2 -> wrapped in cocoon!
      stunTimer: 0,
      windupTimer: 0,
      attackCooldown: 1.4 + idx * 0.5,
      defeated: false,
      color: idx === 3 ? [0.92, 0.36, 0.14, 1] : [0.22, 0.24, 0.30, 1],
    }));
    mm.active = {
      type,
      title: 'BARANGAY STREET PATROL!',
      subtitle: 'Stop the troublemakers & scrap-drone! [LMB/J] Strike • [K/R] Web-Wrap • [L] Dodge',
      phase: 'fight',
      timer: 90,
      maxTimer: 90,
      reward: 650,
    };
    mm.beacon = { x: center.x, y: 0, z: center.z, color: [0.2, 0.94, 0.42, 1], label: 'STREET TROUBLE' };
    showBanner(mm, 'BARANGAY PATROL!', 'Watch for Gagamba-Sense tingles and web-wrap the troublemakers!', 3.6);
    showChatter(mm, 'Sari-Sari Owner: "Tulong! Those street goons & their drone are blocking the avenue!"', 5.0);
    mm.events.push({ type: 'mission_start', mission: type });
  }
}

export function handleCombatEvents(mm, player) {
  const emitBossEv = (type, data = {}) => {
    if (data.text) showChatter(mm, data.text, 4.2);
    mm.events.push({ type, ...data });
  };
  for (const ev of player.events) {
    if (ev.type === 'melee_hit') {
      const e = mm.enemies.find((x) => x.id === ev.enemyId && !x.defeated);
      if (e) {
        const dmg = ev.heavy ? 36 : (ev.comboStep === 4 ? 34 : (ev.comboStep === 3 ? 24 : 18));
        if (e.isSkinwalkerDecoy) {
          e.defeated = true;
          e.hp = 0;
          player.heroPoints += 75;
          showChatter(mm, SKINWALKER_TAUNTS.decoyPop, 3.2);
          mm.events.push({ type: 'skinwalker_decoy_pop', x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z });
          continue;
        }
        if (e.isSkinwalker) {
          const ko = applySkinwalkerDamage(e, dmg, false, emitBossEv);
          if (e.form === 'true' && e.state !== 'shed_retreat') {
            const dx = e.pos.x - player.pos.x;
            const dz = e.pos.z - player.pos.z;
            const d = Math.hypot(dx, dz) || 1;
            e.vel.x += (dx / d) * (ev.comboStep >= 3 ? 8 : 4);
            e.vel.z += (dz / d) * (ev.comboStep >= 3 ? 8 : 4);
            player.heroPoints += 45;
            player.reflex = Math.min(player.maxReflex, player.reflex + 12);
          }
          if (ko) {
            mm.events.push({ type: 'enemy_ko', x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z });
          }
          continue;
        }
        if (e.isBoss) {
          const ko = applyBossDamage(e, dmg, false, emitBossEv, player.pos.y);
          if (e.invincibleTimer <= 0) {
            const dx = e.pos.x - player.pos.x;
            const dz = e.pos.z - player.pos.z;
            const d = Math.hypot(dx, dz) || 1;
            e.vel.x += (dx / d) * (ev.comboStep >= 3 ? 7 : 3.5);
            e.vel.z += (dz / d) * (ev.comboStep >= 3 ? 7 : 3.5);
            player.heroPoints += 45;
            player.reflex = Math.min(player.maxReflex, player.reflex + 12);
          }
          if (ko) {
            mm.events.push({ type: 'enemy_ko', x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z });
          }
          continue;
        }
        e.hp -= dmg;
        e.stunTimer = 0.55;
        e.windupTimer = 0;
        const dx = e.pos.x - player.pos.x;
        const dz = e.pos.z - player.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        e.vel.x = (dx / d) * (ev.comboStep >= 3 ? 12 : 6);
        e.vel.z = (dz / d) * (ev.comboStep >= 3 ? 12 : 6);
        if (ev.comboStep >= 3) e.vel.y = 8.5;
        player.heroPoints += 35;
        player.reflex = Math.min(player.maxReflex, player.reflex + 10);
        if (e.hp <= 0) {
          e.defeated = true;
          e.webbed = 2;
          player.heroPoints += 120;
          mm.events.push({ type: 'enemy_ko', x: e.pos.x, y: e.pos.y + 1, z: e.pos.z });
        }
      }
    } else if (ev.type === 'web_shot_hit') {
      const e = mm.enemies.find((x) => x.id === ev.enemyId && !x.defeated);
      if (e) {
        const isCaustic = !!ev.caustic;
        if (isCaustic) {
          spawnCausticPuddle(mm, e.pos.x, e.pos.y, e.pos.z);
          e.causticBurnTimer = 5.5;
          e.causticTick = 0;
          mm.events.push({ type: 'caustic_sizzle', x: e.pos.x, y: e.pos.y + 1.1, z: e.pos.z });
        }
        if (e.isSkinwalkerDecoy) {
          e.defeated = true;
          e.hp = 0;
          player.heroPoints += 75;
          showChatter(mm, SKINWALKER_TAUNTS.decoyPop, 3.2);
          mm.events.push({ type: 'skinwalker_decoy_pop', x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z });
          continue;
        }
        if (e.isSkinwalker) {
          applySkinwalkerDamage(e, isCaustic ? 28 : 16, true, emitBossEv);
          player.heroPoints += isCaustic ? 75 : 55;
          continue;
        }
        if (e.isBoss) {
          // Caustic Black Webs directly CORRODE El Berdugo's Symbiote Invincibility Shield!
          if (isCaustic && e.invincibleTimer > 0) {
            e.invincibleTimer = Math.max(0, e.invincibleTimer - 3.6);
            showChatter(mm, 'EL BERDUGO: "ARGH!! BLACK ACID WEBS ARE EATING THROUGH MY INVINCIBLE ARMOR!!"', 3.8);
            if (e.invincibleTimer <= 0) {
              e.vulnerableTimer = 14.0;
              e.predationCooldown = 14.0;
              emitBossEv('boss_shield_break', { text: BOSS_TAUNTS.shieldBreak, x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z });
            }
          } else {
            applyBossDamage(e, isCaustic ? 26 : 14, true, emitBossEv, player.pos.y);
            if (e.invincibleTimer <= 0) player.heroPoints += isCaustic ? 75 : 50;
          }
          continue;
        }
        e.webbed += isCaustic ? 2 : 1;
        e.stunTimer = isCaustic ? 2.4 : 1.6;
        e.windupTimer = 0;
        e.hp -= isCaustic ? 30 : 15;
        player.heroPoints += isCaustic ? 60 : 40;
        if (e.webbed >= 2 || e.hp <= 0) {
          e.defeated = true;
          e.hp = 0;
          player.heroPoints += 140;
          mm.events.push({ type: 'enemy_webbed', x: e.pos.x, y: e.pos.y + 1, z: e.pos.z, caustic: isCaustic });
        }
      }
    } else if (ev.type === 'web_shot' && ev.caustic) {
      // Lay a bubbling black-and-lime Caustic Acid Puddle trap where the shot splashes!
      spawnCausticPuddle(mm, ev.targetPos.x, ev.targetPos.y, ev.targetPos.z, 3.0, 6.0);
      mm.events.push({ type: 'caustic_sizzle', x: ev.targetPos.x, y: getSurfaceBelow(mm.city, ev.targetPos.x, ev.targetPos.z, ev.targetPos.y + 2).y + 0.2, z: ev.targetPos.z });
    } else if (ev.type === 'ufo_melee_hit' || ev.type === 'ufo_web_hit') {
      const u = mm.city.ufos?.find((x) => x.id === ev.ufoId && !x.destroyed);
      if (u) {
        const isWeb = ev.type === 'ufo_web_hit';
        const isCaustic = !!ev.caustic;
        const dmg = isWeb ? (isCaustic ? 38 : 24) : (ev.heavy ? 45 : 30);
        if (isCaustic) {
          u.causticBurnTimer = 4.5;
          u.causticTick = 0;
          mm.events.push({ type: 'caustic_sizzle', x: u.x, y: u.y - 0.4, z: u.z });
        }
        const killed = damageUfo(u, dmg, isWeb, (t, d) => mm.events.push({ type: t, ...d }));
        player.heroPoints += killed ? 300 : (isCaustic ? 80 : 50);
        player.reflex = Math.min(player.maxReflex, player.reflex + 14);
        if (killed) {
          showChatter(mm, ALIEN_CHATTER.ufoSabotage, 4.0);
        }
      }
    } else if (ev.type === 'land' && ev.impactSpeed > 22 && mm.active?.type === MISSION_TYPES.PANDESAL) {
      // Hard slam jiggles the pandesal bag (classic Spider-Man 2 pizza integrity!)
      mm.deliveryIntegrity = Math.max(20, mm.deliveryIntegrity - Math.round((ev.impactSpeed - 20) * 1.4));
      showChatter(mm, 'Toto: "WHOA! Careful! Almost squished Tita\'s pandesal!"', 2.8);
    }
  }
}

export function updateMissions(mm, player, dt) {
  mm.events.length = 0;
  if (mm.bannerTimer > 0) mm.bannerTimer = Math.max(0, mm.bannerTimer - dt);
  if (mm.chatterTimer > 0) mm.chatterTimer = Math.max(0, mm.chatterTimer - dt);
  if (mm.cheerCooldown > 0) mm.cheerCooldown = Math.max(0, mm.cheerCooldown - dt);

  // Check Skyscraper Tokens collection (open-world exploration!)
  for (const tok of mm.city.tokens) {
    if (tok.collected) continue;
    const d = v3Dist(player.pos, tok);
    if (d < 2.6) {
      tok.collected = true;
      player.tokensCollected += 1;
      player.heroPoints += 250;
      player.reflex = Math.min(player.maxReflex, player.reflex + 30);
      showBanner(mm, 'SKYSCRAPER TOKEN!', `${tok.name} (${player.tokensCollected}/${mm.city.tokens.length}) +250 HP`, 2.6);
      mm.events.push({ type: 'token_collect', x: tok.x, y: tok.y, z: tok.z });
    }
  }

  // Check Caustic Black Web Powerup Pods pickup!
  if (mm.city.powerups) {
    for (const pw of mm.city.powerups) {
      if (pw.respawnTimer > 0) continue;
      if (v3Dist(player.pos, pw) < 2.65) {
        pw.respawnTimer = 28.0;
        activateCausticPowerup(mm, player, pw.name);
      }
    }
  }

  // Cheerful neighborhood shout-outs when swinging fast past streets!
  if (!mm.active && mm.cheerCooldown <= 0 && player.speedKph > 75 && player.altitude < 22) {
    mm.cheerCooldown = 12;
    const msg = FILIPINO_CHEERS[Math.floor((player.heroPoints + Math.abs(player.pos.x)) % FILIPINO_CHEERS.length)];
    showChatter(mm, msg, 3.6);
  }

  // Process combat hits from player this frame
  handleCombatEvents(mm, player);

  // === CAUSTIC ACID PUDDLES & CORROSIVE ACID-BURN DoT TICK ===
  const emitAcidBossEv = (type, data = {}) => {
    if (data.text) showChatter(mm, data.text, 4.0);
    mm.events.push({ type, ...data });
  };
  for (let i = mm.causticPuddles.length - 1; i >= 0; i--) {
    const pd = mm.causticPuddles[i];
    pd.life -= dt;
    if (pd.life <= 0) { mm.causticPuddles.splice(i, 1); continue; }
    for (const e of mm.enemies) {
      if (e.defeated) continue;
      if (Math.hypot(e.pos.x - pd.x, e.pos.z - pd.z) <= pd.r && Math.abs(e.pos.y - pd.y) < 2.4) {
        e.causticBurnTimer = Math.max(e.causticBurnTimer || 0, 2.2);
        if (e.isBoss && !e.isSkinwalker && e.invincibleTimer > 0) {
          e.invincibleTimer = Math.max(0, e.invincibleTimer - dt * 1.6);
        }
      }
    }
  }
  for (const e of mm.enemies) {
    if (e.defeated || !(e.causticBurnTimer > 0)) continue;
    e.causticBurnTimer = Math.max(0, e.causticBurnTimer - dt);
    e.causticTick = (e.causticTick || 0) + dt;
    if (e.causticTick >= 0.5) {
      e.causticTick -= 0.5;
      mm.events.push({ type: 'caustic_sizzle', x: e.pos.x, y: e.pos.y + 1.1, z: e.pos.z });
      if (e.isSkinwalkerDecoy) {
        e.defeated = true; e.hp = 0;
        mm.events.push({ type: 'skinwalker_decoy_pop', x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z });
      } else if (e.isSkinwalker) {
        applySkinwalkerDamage(e, 7, true, emitAcidBossEv);
      } else if (e.isBoss) {
        if (e.invincibleTimer > 0) {
          e.invincibleTimer = Math.max(0, e.invincibleTimer - 0.85);
        } else {
          applyBossDamage(e, 7, false, emitAcidBossEv, player.pos.y);
        }
      } else {
        e.hp -= 8;
        if (e.hp <= 0) {
          e.defeated = true; e.hp = 0;
          player.heroPoints += 120;
          mm.events.push({ type: 'enemy_ko', x: e.pos.x, y: e.pos.y + 1.0, z: e.pos.z });
        }
      }
    }
  }
  if (mm.city.ufos) {
    for (const u of mm.city.ufos) {
      if (u.destroyed || !(u.causticBurnTimer > 0)) continue;
      u.causticBurnTimer = Math.max(0, u.causticBurnTimer - dt);
      u.causticTick = (u.causticTick || 0) + dt;
      if (u.causticTick >= 0.5) {
        u.causticTick -= 0.5;
        mm.events.push({ type: 'caustic_sizzle', x: u.x, y: u.y - 0.3, z: u.z });
        const killed = damageUfo(u, 8, true, (t, d) => mm.events.push({ type: t, ...d }));
        if (killed) {
          player.heroPoints += 300;
          showChatter(mm, ALIEN_CHATTER.ufoSabotage, 4.0);
        }
      }
    }
  }

  // === ORGANIC VILLAIN BUILD-UP OVER TIME (No raw drop-in!) ===
  const arc = mm.villainArc;
  arc.timer += dt;
  if (arc.stage === 0 && (arc.timer >= 14.0 || player.heroPoints >= 180)) {
    advanceVillainArc(mm, player, 1);
  } else if (arc.stage === 1 && mm.boss) {
    const dBoss = v3Dist(player.pos, mm.boss.pos);
    if (arc.timer >= 16.0 || dBoss < 88) {
      advanceVillainArc(mm, player, 2);
    }
  } else if (arc.stage === 2 && mm.boss) {
    const dBoss = v3Dist(player.pos, mm.boss.pos);
    if (dBoss < 56 && (!mm.active || mm.active.type === MISSION_TYPES.BOSS)) {
      advanceVillainArc(mm, player, 3);
    }
  }

  // Always simulate living city boss whenever he exists in Stages 1..3!
  if (mm.boss && !mm.boss.defeated) {
    const boss = mm.boss;
    const showdownActive = arc.stage >= 2;
    updateElBerdugoBoss(boss, player, mm.city, dt, (type, data = {}) => {
      if (type === 'boss_phase2') {
        showBanner(mm, 'PHASE 2: IRON-FIST RAGE!!', 'Watch out for Ground Crusher shockwaves!', 3.2);
        if (data.text) showChatter(mm, data.text, 4.5);
      } else if (type === 'boss_predate_start') {
        showBanner(mm, 'NPC PREDATION!!', 'El Berdugo is feeding on a civilian to turn INVINCIBLE!', 2.6);
        if (data.text) showChatter(mm, data.text, 4.2);
      } else if (type === 'boss_invincible') {
        showBanner(mm, 'EL BERDUGO INVINCIBLE!!', 'Get chase distance UP ON ROOFTOPS to burn out his shield!', 3.2);
        if (data.text) showChatter(mm, data.text, 4.8);
      } else if (type === 'boss_shield_break') {
        showBanner(mm, 'SHIELD SHATTERED ON ROOFTOPS!!', 'El Berdugo is VULNERABLE — hit him with Fist Combos now!', 3.0);
        if (data.text) showChatter(mm, data.text, 4.5);
      } else if (type === 'boss_taunt' && data.text) {
        showChatter(mm, data.text, 3.6);
      }
      mm.events.push({ type, ...data });
    }, showdownActive);
  }

  // Award Boss KO victory cleanly even when defeated directly inside handleCombatEvents!
  if (mm.boss && mm.boss.defeated && arc.stage !== 4) {
    arc.stage = 4;
    if (mm.active?.type === MISSION_TYPES.BOSS) {
      completeMission(mm, player, 'EL BERDUGO DEFEATED!!', 'Crowd: "MABUHAY SI GAGAMBA KID!! NEW MANILA IS FREE!!"');
    } else {
      player.heroPoints += 1500;
      showBanner(mm, 'EL BERDUGO DEFEATED!!', '+1500 HERO POINTS!', 3.8);
    }
  }

  // === ORGANIC SKINWALKER URBAN-LEGEND ARC (Emerges naturally after El Berdugo, or anytime via F7!) ===
  const swArc = mm.skinwalkerArc;
  if (arc.stage === 4 || swArc.stage >= 1) {
    swArc.timer += dt;
  }
  if (swArc.stage === 0 && arc.stage === 4 && swArc.timer >= 10.0) {
    advanceSkinwalkerArc(mm, player, 1);
  } else if (swArc.stage === 1 && mm.skinwalker) {
    const dSw = v3Dist(player.pos, mm.skinwalker.pos);
    if (swArc.timer >= 14.0 || dSw < 82) {
      advanceSkinwalkerArc(mm, player, 2);
    }
  } else if (swArc.stage === 2 && mm.skinwalker) {
    const dSw = v3Dist(player.pos, mm.skinwalker.pos);
    if (dSw < 52 && (!mm.active || mm.active.type === MISSION_TYPES.SKINWALKER)) {
      advanceSkinwalkerArc(mm, player, 3);
    }
  }

  // Simulate living Skinwalker boss & any active Mimic Decoy clones
  if (mm.skinwalker && !mm.skinwalker.defeated) {
    const sw = mm.skinwalker;
    const swShowdown = swArc.stage >= 2;
    updateSkinwalkerBoss(sw, player, mm.city, dt, (type, data = {}) => {
      if (type === 'skinwalker_unmask') {
        showBanner(mm, 'SKINWALKER UNMASKED!!', 'Anino is stunned & exposed — unleash Fist Combos [J]!', 3.2);
        if (data.text) showChatter(mm, data.text, 4.6);
      } else if (type === 'skinwalker_ambush') {
        showBanner(mm, 'SKINWALKER AMBUSH!!', 'Dodge [L] his pounce and strike back!', 3.0);
        if (data.text) showChatter(mm, data.text, 4.5);
      } else if (type === 'skinwalker_shed') {
        showBanner(mm, 'SHED SKIN — BACK IN DISGUISE!', 'Spot the twitching neighbor & Web-Shot [K] to expose him!', 3.2);
        if (data.text) showChatter(mm, data.text, 4.5);
      } else if (type === 'skinwalker_phase2') {
        showBanner(mm, 'PHASE 2: MIMIC DECOYS!!', 'Pop the fake skin-clones and unmask the real Skinwalker!', 3.4);
        if (data.text) showChatter(mm, data.text, 4.8);
      } else if ((type === 'skinwalker_whisper' || type === 'skinwalker_taunt') && data.text) {
        showChatter(mm, data.text, 4.0);
      }
      mm.events.push({ type, ...data });
    }, swShowdown);

    if (sw.pendingDecoys) {
      sw.pendingDecoys = false;
      spawnSkinwalkerDecoys(mm, sw);
    }

    // Update Mimic Decoys (eerie wandering imposters that pop in 1 hit!)
    let decoyAlive = 0;
    for (const e of mm.enemies) {
      if (!e.isSkinwalkerDecoy || e.defeated) continue;
      decoyAlive++;
      e.life -= dt;
      if (e.life <= 0) { e.defeated = true; continue; }
      const ddx = player.pos.x - e.pos.x;
      const ddz = player.pos.z - e.pos.z;
      const dd = Math.hypot(ddx, ddz) || 1;
      e.yaw = Math.atan2(ddx, ddz);
      if (dd > 3.5 && dd < 48) {
        e.pos.x += (ddx / dd) * 3.8 * dt;
        e.pos.z += (ddz / dd) * 3.8 * dt;
      }
    }
    sw.activeDecoyCount = decoyAlive;
  }

  if (mm.skinwalker && mm.skinwalker.defeated && swArc.stage !== 4) {
    swArc.stage = 4;
    mm.enemies = mm.enemies.filter((e) => !e.isSkinwalkerDecoy);
    if (mm.active?.type === MISSION_TYPES.SKINWALKER) {
      completeMission(mm, player, 'SKINWALKER BANISHED!!', 'Neighbors: "SALAMAT, GAGAMBA KID!! THE STREETS ARE SAFE AGAIN!!"');
    } else {
      player.heroPoints += 1600;
      showBanner(mm, 'SKINWALKER BANISHED!!', '+1600 HERO POINTS!', 3.8);
    }
  }

  if (!mm.active) {
    // Show subtle distant beacon during Stage 1/2 villain build-up so you can track active roaming villains!
    if (mm.skinwalker && !mm.skinwalker.defeated && swArc.stage >= 1) {
      mm.beacon = {
        x: mm.skinwalker.pos.x, y: mm.skinwalker.pos.y + 2.4, z: mm.skinwalker.pos.z,
        color: [0.46, 1.0, 0.58, 1],
        label: swArc.stage === 1 ? 'STRANGE WHISPERS' : 'SUSPECT IMPOSTER',
      };
    } else if (mm.boss && !mm.boss.defeated && arc.stage >= 1) {
      mm.beacon = {
        x: mm.boss.pos.x, y: mm.boss.pos.y + 2.5, z: mm.boss.pos.z,
        color: [0.96, 0.14, 0.22, 1],
        label: arc.stage === 1 ? 'SHADOW SIGHTING' : 'EL BERDUGO PROWL',
      };
    } else {
      mm.beacon = null;
    }
    return;
  }

  // Active mission countdown
  mm.active.timer -= dt;
  if (mm.active.timer <= 0) {
    showBanner(mm, 'TIME UP!', 'Press M to retry any mission anytime!', 3.2);
    mm.events.push({ type: 'mission_fail', mission: mm.active.type });
    mm.active = null;
    mm.beacon = null;
    mm.balloonObj = null;
    mm.rings = [];
    mm.enemies.length = 0;
    return;
  }

  const m = mm.active;
  if (m.type === MISSION_TYPES.BALLOON && mm.balloonObj) {
    const b = mm.balloonObj;
    if (m.phase === 'catch') {
      // Gently drift skyward & bob in tropical breeze (capped at 72m so always reachable!)
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.y = Math.min(72, b.y + b.vy * dt);
      if (Math.abs(b.x) > 95) b.vx *= -1;
      if (Math.abs(b.z) > 95) b.vz *= -1;
      mm.beacon = { x: b.x, y: b.y, z: b.z, color: [0.22, 0.72, 1.0, 1], label: 'BALLOON' };

      if (v3Dist(player.pos, b) < 3.6) {
        b.held = true;
        m.phase = 'return';
        m.subtitle = 'Got it! Swing back down to the kid in Barangay Plaza!';
        mm.beacon = { x: b.kidPos.x, y: 0.5, z: b.kidPos.z, color: [0.22, 0.94, 0.52, 1], label: 'RETURN TO KID' };
        showBanner(mm, 'GOT THE BALLOON!', 'Bring it safely back down to the Plaza!', 2.6);
        showChatter(mm, 'Toto: "Gotcha! Hang tight, coming right back down!"', 3.5);
        mm.events.push({ type: 'checkpoint' });
      }
    } else if (m.phase === 'return') {
      b.x = player.pos.x;
      b.y = player.pos.y + 1.85;
      b.z = player.pos.z;
      if (v3Dist(player.pos, b.kidPos) < 4.5 && player.pos.y < 3.0) {
        completeMission(mm, player, 'BALLOON RETURNED!', 'Little Kid: "YAY!! THANK YOU, GAGAMBA KID!!"');
        mm.balloonObj = null;
      }
    }
  } else if (m.type === MISSION_TYPES.PANDESAL) {
    const cur = mm.deliveryTargets[m.index];
    if (cur) {
      mm.beacon = {
        x: cur.x, y: cur.y, z: cur.z,
        color: [1.0, 0.82, 0.16, 1],
        label: `DELIVERY ${m.index + 1}/${mm.deliveryTargets.length}`,
      };
      const horizD = Math.hypot(player.pos.x - cur.x, player.pos.z - cur.z);
      const vertD = Math.abs(player.pos.y - cur.y);
      if (horizD < 5.0 && vertD < 4.0) {
        cur.done = true;
        m.index += 1;
        mm.events.push({ type: 'checkpoint' });
        if (m.index >= mm.deliveryTargets.length) {
          const bonus = Math.round(mm.deliveryIntegrity * 3);
          player.heroPoints += bonus;
          completeMission(mm, player, 'PANDESAL DELIVERED!', `Hot & Fresh (${mm.deliveryIntegrity}% intact)! +${bonus} freshness bonus!`);
        } else {
          const nxt = mm.deliveryTargets[m.index];
          showBanner(mm, `STOP ${m.index}/3 COMPLETE!`, `Next: ${nxt.label}`, 2.2);
          showChatter(mm, `Customer: "Salamat, Toto!! Still steaming hot!" (${m.index}/3)`, 3.2);
        }
      }
    }
  } else if (m.type === MISSION_TYPES.RINGS) {
    const cur = mm.rings[m.index];
    if (cur) {
      mm.beacon = {
        x: cur.x, y: cur.y, z: cur.z,
        color: [0.76, 0.32, 1.0, 1],
        label: `RING ${m.index + 1}/${mm.rings.length}`,
      };
      if (v3Dist(player.pos, cur) < 5.6) {
        cur.passed = true;
        m.index += 1;
        player.heroPoints += 85;
        mm.events.push({ type: 'ring_pass', index: m.index });
        if (m.index >= mm.rings.length) {
          const timeBonus = Math.round(m.timer * 10);
          player.heroPoints += timeBonus;
          completeMission(mm, player, 'SKYLINE RACE WON!', `Blazing swing time! +${timeBonus} speed bonus!`);
        }
      }
    }
  } else if (m.type === MISSION_TYPES.CRIME) {
    let aliveCount = 0;
    let avgX = 0, avgZ = 0;
    for (const e of mm.enemies) {
      if (e.defeated) continue;
      aliveCount++;
      avgX += e.pos.x; avgZ += e.pos.z;

      // Simple arcade PS2 enemy AI
      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
      } else {
        const dx = player.pos.x - e.pos.x;
        const dz = player.pos.z - e.pos.z;
        const dist = Math.hypot(dx, dz) || 1;
        e.yaw = Math.atan2(dx, dz);

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          // Trigger Gagamba-Sense Tingle Rings around Toto's head!
          player.tingleTimer = Math.max(player.tingleTimer, 0.25);
          if (e.windupTimer <= 0) {
            // Strike!
            if (dist < 3.6 && player.dodgeTimer <= 0 && player.hurtCooldown <= 0 && player.pos.y < e.pos.y + 2.2) {
              player.hp = Math.max(10, player.hp - 12);
              player.hurtCooldown = 0.9;
              mm.events.push({ type: 'player_hurt' });
            }
            e.attackCooldown = 2.0;
          }
        } else {
          if (e.attackCooldown > 0) e.attackCooldown -= dt;
          if (dist > 2.4 && dist < 35) {
            const sp = e.kind === 'drone' ? 6.5 : 4.8;
            e.vel.x = (dx / dist) * sp;
            e.vel.z = (dz / dist) * sp;
          } else {
            e.vel.x *= 0.8; e.vel.z *= 0.8;
            if (dist <= 3.0 && e.attackCooldown <= 0 && player.pos.y < e.pos.y + 3.0) {
              e.windupTimer = 0.65; // Generous PS2 Spider-Sense dodge window!
              player.tingleTimer = 0.65;
              mm.events.push({ type: 'tingle' });
            }
          }
        }
      }

      // Integrate enemy physics
      e.pos.x += e.vel.x * dt;
      e.pos.z += e.vel.z * dt;
      if (e.kind === 'drone') {
        e.pos.y = 2.2 + Math.sin(m.timer * 4 + e.id) * 0.4;
      } else {
        e.vel.y += -24 * dt;
        e.pos.y += e.vel.y * dt;
        if (e.pos.y < 0) { e.pos.y = 0; e.vel.y = 0; }
      }
      e.vel.x *= Math.exp(-5 * dt);
      e.vel.z *= Math.exp(-5 * dt);
    }

    if (aliveCount === 0) {
      completeMission(mm, player, 'BARANGAY SAFE!', 'Sari-Sari Owner: "MARAMING SALAMAT, GAGAMBA KID!!"');
    } else {
      mm.beacon = { x: avgX / aliveCount, y: 0.5, z: avgZ / aliveCount, color: [0.2, 0.94, 0.42, 1], label: `TROUBLE (${aliveCount})` };
    }
  } else if (m.type === MISSION_TYPES.BOSS && mm.boss) {
    const boss = mm.boss;
    if (!boss.defeated) {
      mm.beacon = {
        x: boss.pos.x, y: boss.pos.y + 2.5, z: boss.pos.z,
        color: boss.invincibleTimer > 0 ? [1.0, 0.22, 0.3, 1] : [0.25, 0.95, 0.55, 1],
        label: boss.invincibleTimer > 0 ? 'INVINCIBLE — LURE TO ROOFS!' : 'VULNERABLE — STRIKE!',
      };
    }
  } else if (m.type === MISSION_TYPES.SKINWALKER && mm.skinwalker) {
    const sw = mm.skinwalker;
    if (!sw.defeated) {
      mm.beacon = {
        x: sw.pos.x, y: sw.pos.y + 2.5, z: sw.pos.z,
        color: sw.form === 'disguise' ? [0.50, 1.0, 0.62, 1] : [0.35, 0.94, 1.0, 1],
        label: sw.form === 'disguise' ? 'IMPOSTER — WEB-SHOT [K]!' : 'ANINO — STRIKE!',
      };
    }
  } else if (m.type === MISSION_TYPES.ALIENS) {
    updateAlienInvasionCombat(mm.enemies, mm.plasmaBolts, player, dt, (type, data = {}) => {
      mm.events.push({ type, ...data });
    });

    const aliveAliens = mm.enemies.filter((e) => e.isAlien && !e.defeated);
    const aliveUfos = (mm.city.ufos || []).filter((u) => u.invasionTarget && !u.destroyed);
    m.subtitle = `Aliens left: ${aliveAliens.length} • Invasion UFOs left: ${aliveUfos.length} — Web-shoot UFOs [SHIFT]/[K] or Zip [E]!`;

    if (aliveAliens.length === 0 && aliveUfos.length === 0) {
      mm.plasmaBolts.length = 0;
      if (mm.city.ufos) resetUfosToFreeRoam(mm.city.ufos);
      completeMission(mm, player, 'ALIEN INVASION REPELLED!!', ALIEN_CHATTER.victory);
    } else if (aliveUfos.length > 0) {
      let nearU = aliveUfos[0];
      let bestD = Infinity;
      for (const u of aliveUfos) {
        const d = v3Dist(player.pos, u);
        if (d < bestD) { bestD = d; nearU = u; }
      }
      mm.beacon = {
        x: nearU.x, y: nearU.y, z: nearU.z,
        color: [0.28, 1.0, 0.58, 1],
        label: `UFO (${aliveUfos.length}) • WEB/ZIP!`,
      };
    } else {
      const a0 = aliveAliens[0];
      mm.beacon = {
        x: a0.pos.x, y: a0.pos.y + 1.5, z: a0.pos.z,
        color: [0.76, 0.36, 1.0, 1],
        label: `ALIENS (${aliveAliens.length})`,
      };
    }
  }
}

function completeMission(mm, player, bannerTitle, chatterMsg) {
  const m = mm.active;
  player.heroPoints += m.reward;
  player.hp = player.maxHp;
  player.reflex = player.maxReflex;
  mm.completedCount += 1;
  mm.completedTypes.add(m.type);
  showBanner(mm, bannerTitle, `+${m.reward} HERO POINTS!`, 3.6);
  showChatter(mm, chatterMsg, 5.2);
  mm.events.push({ type: 'mission_complete', mission: m.type, reward: m.reward });
  mm.active = null;
  mm.beacon = null;
}
