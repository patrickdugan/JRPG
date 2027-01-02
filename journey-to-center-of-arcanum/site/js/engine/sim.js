// Journey to the Center of Arcanum — Deterministic CRPG Simulation Engine
// Pure ES module (browser + Node.js testable)

import {
  RACES, BACKGROUNDS, SPELLS, ITEMS, SCHEMATICS,
  COMPANION_TEMPLATES, ENEMY_TEMPLATES, SHOP_STOCK
} from '../data/lore.js';
import { createInitialZones } from '../data/zones.js';
import { getDialogueTree } from '../data/dialogues.js';

export const SAVE_KEY = 'arcanum_center_save_v1';

// 1870s-vibe Dynamic Procedural Contract Templates (50 years after Arcanum I)
const CONTRACT_SPONSORS = [
  { id: 'tarant_syndicate', name: 'Tarant Pneumatic Telegraph Co.', bias: +8, rewardGold: 95 },
  { id: 'qintarra_circle', name: 'Qintarra Ley-Surveyors', bias: -8, rewardGold: 90 },
  { id: 'black_mountain', name: 'Black Mountain Deep-Guild', bias: +6, rewardGold: 110 },
  { id: 'airship_society', name: 'Royal Vendigrothian Airship Society', bias: 0, rewardGold: 120 }
];

const CONTRACT_MISSIONS = [
  {
    id: 'assay_spores',
    title: 'Spore-Conductivity Telegraph Assay',
    zoneId: 'mycelial_caverns',
    targetEnemy: 'spore_hulk',
    needKills: 1,
    desc: 'Subterranean spore static is scrambling 1935 pneumatic cables. Neutralize a Bioluminescent Spore-Hulk in the Mycelial Caverns and log its tissue conductivity.',
    bonusItem: 'voltaic_coil',
    headline: 'TARANTIAN TIMES: Subterranean Telegraph Lines Cleared of Spore-Static!'
  },
  {
    id: 'salvage_foundry',
    title: 'Vendigrothian Airship Gyro-Salvage',
    zoneId: 'vendigroth_foundry',
    targetEnemy: 'vendigroth_sentinel',
    needKills: 1,
    desc: 'Engineers fitting the V.A.S. Concord for the New Continent voyage need an intact Vendigrothian Brass Sentinel gyro-core from Depth 5.8 mi.',
    bonusItem: 'clockwork_parts',
    headline: 'TARANTIAN TIMES: Airship Concord Receives Ancient Vendigrothian Gyro-Core!'
  },
  {
    id: 'primeval_specimen',
    title: 'Royal Zoological Arcanosaur Folio',
    zoneId: 'hollow_sea',
    targetEnemy: 'cave_raptor',
    needKills: 1,
    desc: 'Tarant University refuses to believe living prehistoric reptiles roam beneath the crust. Subdue a Primeval Arcanosaur by the Hollow Sea and verify Franklin Payne’s claim.',
    bonusItem: 'elixir_persuasion',
    headline: 'TARANTIAN TIMES: Living Prehistoric Saurians Confirmed Beneath the Black Mountain!'
  },
  {
    id: 'rail_security',
    title: 'Borehole Tunnel Pest Bounty',
    zoneId: 'tarant_outpost',
    targetEnemy: 'steam_mite',
    needKills: 1,
    desc: 'A malfunctioning Bates-pattern Steam-Mite has been chewing brass brake-lines in the eastern tunnel. Scrap it for an immediate Rail Guild payout.',
    bonusItem: 'healing_salve',
    headline: 'TARANTIAN TIMES: Borehole Steam-Lift Certified Safe for Frontier Traffic!'
  }
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function randRange(lo, hi, rng = Math.random) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function isTileWalkable(zone, tx, ty) {
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  if (ix < 0 || iy < 0 || ix >= zone.width || iy >= zone.height) return false;
  const t = zone.tiles[iy][ix];
  return t !== 1 && t !== 3;
}

// Lightweight A* / BFS tile pathfinder so click-to-move glides cleanly around walls & water
export function findPath(zone, sx, sy, gx, gy, maxSteps = 220) {
  const startX = Math.floor(sx);
  const startY = Math.floor(sy);
  let goalX = Math.floor(gx);
  let goalY = Math.floor(gy);

  if (!isTileWalkable(zone, goalX, goalY)) {
    // Snap to closest walkable neighbor if player clicked a prop/NPC edge
    let best = null;
    let bestD = Infinity;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = goalX + dx;
        const ny = goalY + dy;
        if (isTileWalkable(zone, nx, ny)) {
          const d = Math.hypot(nx + 0.5 - gx, ny + 0.5 - gy);
          if (d < bestD) { bestD = d; best = { x: nx, y: ny }; }
        }
      }
    }
    if (!best) return [];
    goalX = best.x;
    goalY = best.y;
  }

  if (startX === goalX && startY === goalY) {
    return [{ x: gx, y: gy }];
  }

  const key = (x, y) => `${x},${y}`;
  const open = [{ x: startX, y: startY, g: 0, f: Math.hypot(goalX - startX, goalY - startY) }];
  const cameFrom = new Map();
  const gScore = new Map([[key(startX, startY), 0]]);
  const closed = new Set();

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
  ];

  let iter = 0;
  while (open.length > 0 && iter++ < maxSteps) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const ck = key(cur.x, cur.y);
    if (cur.x === goalX && cur.y === goalY) {
      const path = [];
      let p = ck;
      while (p && p !== key(startX, startY)) {
        const [px, py] = p.split(',').map(Number);
        path.push({ x: px + 0.5, y: py + 0.5 });
        p = cameFrom.get(p);
      }
      path.reverse();
      return path;
    }
    closed.add(ck);

    for (const [dx, dy, cost] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!isTileWalkable(zone, nx, ny)) continue;
      // Prevent corner cutting across solid diagonals
      if (dx !== 0 && dy !== 0 && (!isTileWalkable(zone, cur.x + dx, cur.y) || !isTileWalkable(zone, cur.x, cur.y + dy))) {
        continue;
      }
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      const tentativeG = cur.g + cost;
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, ck);
        gScore.set(nk, tentativeG);
        const h = Math.hypot(goalX - nx, goalY - ny);
        const existing = open.find((o) => o.x === nx && o.y === ny);
        if (existing) {
          existing.g = tentativeG;
          existing.f = tentativeG + h;
        } else {
          open.push({ x: nx, y: ny, g: tentativeG, f: tentativeG + h });
        }
      }
    }
  }
  return [];
}

export function createCharacter(config = {}) {
  const raceId = RACES[config.race] ? config.race : 'human';
  const bgId = BACKGROUNDS[config.background] ? config.background : 'tarant_scholar';
  const race = RACES[raceId];
  const bg = BACKGROUNDS[bgId];

  const stats = { ...race.stats };
  for (const [k, v] of Object.entries(bg.statMods || {})) {
    stats[k] = clamp((stats[k] || 8) + v, 4, 20);
  }
  if (config.bonusStats) {
    for (const [k, v] of Object.entries(config.bonusStats)) {
      stats[k] = clamp((stats[k] || 8) + v, 4, 20);
    }
  }

  const maxHp = 48 + stats.CN * 6 + stats.ST * 2;
  const maxFatigue = 42 + stats.WP * 5 + stats.CN * 2;
  const maxAp = 8 + Math.floor(stats.DX / 2);

  const knownSpells = new Set(bg.startingSpells || []);
  const knownSchematics = new Set(bg.startingSchematics || ['healing_salve']);
  if (raceId === 'elf') knownSpells.add('harm');
  if (raceId === 'dwarf') knownSchematics.add('balanced_sword');

  const aptitude = clamp(race.aptitudeBias + (bg.aptitudeMod || 0), -100, 100);

  return {
    name: (config.name && config.name.trim()) ? config.name.trim() : 'Investigator Ward',
    race: raceId,
    background: bgId,
    portrait: config.portrait || race.portrait,
    sprite: { ...race.sprite },
    level: 1,
    xp: 0,
    nextLevelXp: 250,
    cp: 0, // Character Points to spend on level-up!
    stats,
    skills: {
      melee: (race.skills?.melee || 0),
      firearms: bgId === 'tarant_scholar' || bgId === 'bates_mechanic' ? 1 : 0,
      persuasion: (race.skills?.persuasion || 0) + (bgId === 'charlatan' ? 2 : 0),
      lockpick: bgId === 'charlatan' || bgId === 'bates_mechanic' ? 1 : 0,
      magick: (race.skills?.magick || 0) + (bgId === 'tulla_acolyte' ? 2 : 0),
      tech: (race.skills?.tech || 0) + (bgId === 'bates_mechanic' ? 2 : 0)
    },
    aptitude, // -100 Pure Magick ... 0 Harmonic ... +100 Pure Tech
    hp: maxHp,
    maxHp,
    fatigue: maxFatigue,
    maxFatigue,
    ap: maxAp,
    maxAp,
    shieldHp: 0,
    shieldTimer: 0,
    x: 6.5,
    y: 8.5,
    facing: 1, // 1 right, -1 left
    moveSpeed: 4.3 + (stats.DX - 8) * 0.14,
    attackCooldown: 0,
    path: [],
    animPhase: 0,
    attackAnim: 0,
    weaponId: null,
    armorId: null,
    knownSpells: Array.from(knownSpells),
    knownSchematics: Array.from(knownSchematics),
    spellCooldowns: {}
  };
}

export function createNewGameState(charConfig = {}) {
  const player = createCharacter(charConfig);
  const bg = BACKGROUNDS[player.background];
  const zones = createInitialZones();

  // Hydrate runtime enemy & container state in every zone
  for (const z of Object.values(zones)) {
    z.enemies = z.enemies.map((e) => {
      const tpl = ENEMY_TEMPLATES[e.template];
      return {
        ...e,
        name: tpl.name,
        isBoss: !!tpl.isBoss,
        hp: tpl.maxHp,
        maxHp: tpl.maxHp,
        ac: tpl.ac,
        dr: tpl.dr,
        damage: tpl.damage,
        range: tpl.range,
        cooldownMax: tpl.cooldown,
        cooldown: 0,
        speed: tpl.speed,
        xp: tpl.xp,
        gold: tpl.gold,
        aptitude: tpl.aptitude,
        isRanged: !!tpl.isRanged,
        projectileColor: tpl.projectileColor || '#ffae52',
        loot: [...(tpl.loot || [])],
        style: { ...tpl.style },
        dead: false,
        stunTimer: 0,
        rootTimer: 0,
        aggro: false,
        animPhase: Math.random() * 6.28,
        attackAnim: 0,
        ap: 8,
        maxAp: 8
      };
    });
    z.containers = z.containers.map((c) => ({ ...c, opened: false }));
  }

  const startZone = zones.tarant_outpost;
  player.x = startZone.spawn.x;
  player.y = startZone.spawn.y;

  const inventory = [];
  const addStartingItem = (id, qty = 1) => {
    const def = ITEMS[id];
    if (!def) return;
    const existing = def.stackable ? inventory.find((i) => i.id === id) : null;
    if (existing) existing.qty += qty;
    else inventory.push({ id, qty });
  };
  for (const itemId of bg.startingItems) {
    if (itemId === 'bullets') addStartingItem('bullets', 12);
    else addStartingItem(itemId, 1);
  }
  // Give a few starting crafting herbs so players can try schematics immediately
  addStartingItem('kadura_stem', 1);
  addStartingItem('ginka_root', 1);

  // Auto-equip starting weapon & armor
  const firstWeapon = inventory.find((i) => ITEMS[i.id]?.slot === 'weapon');
  const firstArmor = inventory.find((i) => ITEMS[i.id]?.slot === 'armor');
  if (firstWeapon) player.weaponId = firstWeapon.id;
  if (firstArmor) player.armorId = firstArmor.id;

  const state = {
    version: 1,
    eraYear: 1935,
    time: 0,
    combatMode: 'rtwp', // 'rtwp' | 'turnbased'
    paused: false,
    inCombat: false,
    turnQueue: ['player'],
    activeTurnIndex: 0,
    currentZoneId: 'tarant_outpost',
    zones,
    player,
    companions: [],
    inventory,
    gold: bg.gold,
    flags: {},
    reputation: {
      tarant: 0,
      qintarra: 0,
      black_mountain: 0,
      airship_society: 10
    },
    quests: [
      {
        id: 'find_payne',
        title: 'Journey to the Center of Arcanum',
        stage: 'Speak with Lady Samantha Payne at the Tarant Borehole Outpost (1935).',
        completed: false
      }
    ],
    contracts: [],
    headlines: [
      'TARANTIAN TIMES (1935): Fifty Years Since the IFS Zephyr — Vendigrothian Airship V.A.S. Concord Moored at Shaft One!',
      'TARANTIAN TIMES: Explorer Franklin Payne Missing Six Months Beneath the Black Mountain!'
    ],
    discoveredZones: ['tarant_outpost'],
    log: [
      { t: 0, kind: 'lore', text: 'Tarant, 1935 — Fifty years after the fall of Kerghan. Arc-lamps hum above the borehole as the Vendigrothian Airship V.A.S. Concord tugs at her brass moorings.' },
      { t: 0, kind: 'tip', text: 'Click ground to walk, click glowing NPCs/chests to interact, or press SPACE to toggle Real-Time / Turn-Based combat.' }
    ],
    projectiles: [],
    floaters: [],
    particles: [],
    selectedTargetId: null,
    selectedQuickAction: null,
    ending: null
  };

  // Seed 2 initial procedural 1870s telegraph contracts right away
  generateProceduralContract(state, 0);
  generateProceduralContract(state, 3);

  return state;
}

export function addLog(state, text, kind = 'info') {
  state.log.unshift({ t: Math.floor(state.time), kind, text });
  if (state.log.length > 60) state.log.length = 60;
}

export function spawnFloater(state, x, y, text, color = '#f6e7c1') {
  state.floaters.push({ x, y, text, color, life: 1.35, maxLife: 1.35 });
}

export function spawnParticles(state, x, y, color, count = 10, speed = 2.4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (0.35 + Math.random() * 0.85) * speed;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      z: 0.4 + Math.random() * 0.5,
      vz: 1.2 + Math.random() * 1.4,
      color,
      size: 2 + Math.random() * 3.5,
      life: 0.45 + Math.random() * 0.45,
      maxLife: 0.9
    });
  }
}

export function getAptitudeLabel(aptitude) {
  if (aptitude <= -60) return { label: 'High Magickal', side: 'magick', color: '#c084fc' };
  if (aptitude <= -20) return { label: 'Arcane-Leaning', side: 'magick', color: '#a78bfa' };
  if (aptitude >= 60) return { label: 'Master Technologist', side: 'tech', color: '#f59e0b' };
  if (aptitude >= 20) return { label: 'Steam-Inclined', side: 'tech', color: '#fbbf24' };
  return { label: 'Harmonic Neutral', side: 'neutral', color: '#5eead4' };
}

export function addItem(state, itemId, qty = 1) {
  const def = ITEMS[itemId];
  if (!def) return false;
  if (def.stackable) {
    const found = state.inventory.find((i) => i.id === itemId);
    if (found) found.qty += qty;
    else state.inventory.push({ id: itemId, qty });
  } else {
    for (let i = 0; i < qty; i++) state.inventory.push({ id: itemId, qty: 1 });
  }
  return true;
}

export function removeItem(state, itemId, qty = 1) {
  let remaining = qty;
  for (let i = state.inventory.length - 1; i >= 0 && remaining > 0; i--) {
    if (state.inventory[i].id === itemId) {
      const take = Math.min(state.inventory[i].qty, remaining);
      state.inventory[i].qty -= take;
      remaining -= take;
      if (state.inventory[i].qty <= 0) state.inventory.splice(i, 1);
    }
  }
  return remaining === 0;
}

export function countItem(state, itemId) {
  return state.inventory.reduce((acc, it) => (it.id === itemId ? acc + it.qty : acc), 0);
}

export function equipItem(state, itemId) {
  const def = ITEMS[itemId];
  if (!def || countItem(state, itemId) <= 0) return false;
  if (def.slot === 'weapon') {
    state.player.weaponId = itemId;
    addLog(state, `Equipped ${def.name}.`, 'info');
    return true;
  }
  if (def.slot === 'armor') {
    state.player.armorId = itemId;
    addLog(state, `Donned ${def.name}.`, 'info');
    return true;
  }
  return false;
}

export function getPlayerDefense(player) {
  const armor = ITEMS[player.armorId];
  const baseAc = 4 + Math.floor((player.stats.DX - 6) * 0.8);
  return {
    ac: baseAc + (armor?.ac || 0) + (player.shieldTimer > 0 ? 6 : 0),
    dr: clamp((armor?.dr || 0) + (player.shieldTimer > 0 ? 0.12 : 0), 0, 0.7)
  };
}

export function getEquippedWeapon(player) {
  return ITEMS[player.weaponId] || {
    id: 'fists', name: 'Bare Knuckles', slot: 'weapon', kind: 'melee',
    damage: [5, 9], range: 1.5, apCost: 3, cooldown: 0.85, techRating: 0
  };
}

// Authentic Arcanum Magick-vs-Tech interference & scaling formulas!
export function computeMagickEffectiveness(casterAptitude, targetAptitude = 0) {
  // Negative aptitude = more magickal
  const casterBonus = 1 + clamp(-casterAptitude, -50, 100) / 115;
  const targetTechResist = targetAptitude > 15 ? 1 - clamp(targetAptitude, 0, 100) / 220 : 1;
  return clamp(casterBonus * targetTechResist, 0.35, 1.95);
}

export function computeTechReliability(userAptitude, weaponTechRating = 0) {
  if (weaponTechRating <= 0) return { mult: 1.0, misfireChance: 0 };
  // High positive aptitude increases precision & damage; strongly negative aptitude risks critical fizzle/backfire!
  const mult = clamp(1 + userAptitude / 140, 0.55, 1.75);
  const misfireChance = userAptitude < -20 ? clamp((-userAptitude - 20) / 180, 0, 0.42) : 0;
  return { mult, misfireChance };
}

export function grantXp(state, amount) {
  const p = state.player;
  p.xp += amount;
  spawnFloater(state, p.x, p.y - 0.5, `+${amount} XP`, '#fde047');
  while (p.xp >= p.nextLevelXp) {
    p.xp -= p.nextLevelXp;
    p.level += 1;
    p.nextLevelXp = Math.round(p.nextLevelXp * 1.45);
    p.cp += 2;
    p.maxHp += 10 + Math.floor(p.stats.CN * 0.6);
    p.maxFatigue += 8 + Math.floor(p.stats.WP * 0.5);
    p.hp = p.maxHp;
    p.fatigue = p.maxFatigue;
    for (const c of state.companions) {
      c.maxHp += 10;
      c.hp = c.maxHp;
    }
    addLog(state, `LEVEL UP! Reached Level ${p.level} (+2 Character Points to invest in Character Sheet!).`, 'level');
    spawnFloater(state, p.x, p.y - 0.9, `LEVEL ${p.level}!`, '#fef08a');
    spawnParticles(state, p.x, p.y, '#facc15', 20, 3.2);
  }
}

export function spendCharacterPoint(state, category, key) {
  const p = state.player;
  if (p.cp <= 0) return { ok: false, reason: 'No Character Points available.' };

  if (category === 'stat') {
    if (!(key in p.stats) || p.stats[key] >= 20) return { ok: false, reason: 'Stat already at maximum (20).' };
    p.stats[key] += 1;
    p.cp -= 1;
    p.maxHp = 48 + p.stats.CN * 6 + p.stats.ST * 2 + (p.level - 1) * 14;
    p.maxFatigue = 42 + p.stats.WP * 5 + p.stats.CN * 2 + (p.level - 1) * 10;
    p.maxAp = 8 + Math.floor(p.stats.DX / 2);
    p.moveSpeed = 4.3 + (p.stats.DX - 8) * 0.14;
    p.hp = Math.min(p.maxHp, p.hp + 8);
    addLog(state, `Invested 1 CP in ${key} (now ${p.stats[key]}).`, 'level');
    return { ok: true };
  }

  if (category === 'spell') {
    if (!SPELLS[key] || p.knownSpells.includes(key)) return { ok: false, reason: 'Spell already learned.' };
    p.knownSpells.push(key);
    p.skills.magick = (p.skills.magick || 0) + 1;
    p.aptitude = clamp(p.aptitude - 14, -100, 100);
    p.cp -= 1;
    addLog(state, `Mastered spell: ${SPELLS[key].name} (-14 Aptitude toward Magick).`, 'magick');
    return { ok: true };
  }

  if (category === 'schematic') {
    if (!SCHEMATICS[key] || p.knownSchematics.includes(key)) return { ok: false, reason: 'Schematic already learned.' };
    p.knownSchematics.push(key);
    p.skills.tech = (p.skills.tech || 0) + 1;
    p.aptitude = clamp(p.aptitude + 14, -100, 100);
    p.cp -= 1;
    addLog(state, `Studied schematic: ${SCHEMATICS[key].name} (+14 Aptitude toward Technology).`, 'tech');
    return { ok: true };
  }

  if (category === 'skill') {
    if (!(key in p.skills) || p.skills[key] >= 5) return { ok: false, reason: 'Skill already mastered.' };
    p.skills[key] += 1;
    if (key === 'firearms' || key === 'tech') p.aptitude = clamp(p.aptitude + 6, -100, 100);
    if (key === 'magick') p.aptitude = clamp(p.aptitude - 8, -100, 100);
    p.cp -= 1;
    addLog(state, `Trained ${key} to Rank ${p.skills[key]}.`, 'level');
    return { ok: true };
  }

  return { ok: false, reason: 'Invalid investment category.' };
}

export function craftSchematic(state, schematicId) {
  const sch = SCHEMATICS[schematicId];
  if (!sch) return { ok: false, reason: 'Unknown schematic.' };
  if (!state.player.knownSchematics.includes(schematicId)) {
    return { ok: false, reason: 'Schematic not yet learned.' };
  }
  if (state.player.stats.IN < sch.reqIn) {
    return { ok: false, reason: `Requires Intelligence ${sch.reqIn} (you have ${state.player.stats.IN}).` };
  }
  for (const ing of sch.ingredients) {
    if (countItem(state, ing.item) < ing.qty) {
      return { ok: false, reason: `Missing ${ITEMS[ing.item]?.name || ing.item}.` };
    }
  }
  for (const ing of sch.ingredients) {
    removeItem(state, ing.item, ing.qty);
  }
  addItem(state, sch.outputItem, sch.outputQty);
  state.player.aptitude = clamp(state.player.aptitude + Math.round(sch.aptitudeGain * 0.5), -100, 100);
  addLog(state, `Crafted ${sch.outputQty}× ${ITEMS[sch.outputItem].name} via ${sch.discipline}!`, 'tech');
  spawnFloater(state, state.player.x, state.player.y - 0.6, `Crafted ${ITEMS[sch.outputItem].name}`, '#fbbf24');
  spawnParticles(state, state.player.x, state.player.y, '#fbbf24', 14, 2.2);
  grantXp(state, 35);
  return { ok: true, item: sch.outputItem, qty: sch.outputQty };
}

export function recruitCompanion(state, companionId) {
  if (state.companions.some((c) => c.id === companionId)) return false;
  const tpl = COMPANION_TEMPLATES[companionId];
  if (!tpl) return false;
  const zone = state.zones[state.currentZoneId];
  // Remove matching NPC marker from zone if present
  zone.npcs = zone.npcs.filter((n) => n.recruitable !== companionId);

  const comp = {
    ...tpl,
    hp: tpl.maxHp,
    fatigue: tpl.maxFatigue,
    x: state.player.x + (Math.random() - 0.5) * 1.4,
    y: state.player.y + (Math.random() - 0.5) * 1.4,
    facing: 1,
    cooldown: 0,
    animPhase: 0,
    attackAnim: 0,
    ap: 8,
    maxAp: 8
  };
  state.companions.push(comp);
  addLog(state, `${comp.name} (${comp.title}) has joined your expedition!`, 'lore');
  spawnFloater(state, comp.x, comp.y - 0.6, `${comp.name} Joined!`, '#5eead4');
  return true;
}

export function generateProceduralContract(state, forcedIndex = null) {
  const existingIds = new Set(state.contracts.map((c) => c.missionId));
  const pool = CONTRACT_MISSIONS.filter((m) => !existingIds.has(m.id));
  if (pool.length === 0) {
    addLog(state, 'All active 1935 Pneumatic Telegraph contracts are already in your ledger.', 'info');
    return null;
  }
  const mission = forcedIndex !== null && CONTRACT_MISSIONS[forcedIndex] && !existingIds.has(CONTRACT_MISSIONS[forcedIndex].id)
    ? CONTRACT_MISSIONS[forcedIndex]
    : pool[Math.floor(Math.random() * pool.length)];
  const sponsor = CONTRACT_SPONSORS[Math.floor(Math.random() * CONTRACT_SPONSORS.length)];
  const contract = {
    uid: `contract_${mission.id}`,
    missionId: mission.id,
    title: mission.title,
    sponsor: sponsor.name,
    sponsorId: sponsor.id,
    zoneId: mission.zoneId,
    targetEnemy: mission.targetEnemy,
    needKills: mission.needKills,
    kills: 0,
    rewardGold: sponsor.rewardGold,
    bonusItem: mission.bonusItem,
    aptitudeShift: sponsor.bias,
    headline: mission.headline,
    desc: mission.desc,
    completed: false
  };
  state.contracts.push(contract);
  addLog(state, `Telegraph Contract Posted: "${contract.title}" (${contract.sponsor})`, 'lore');
  return contract;
}

export function applyDialogueEffects(state, effects = []) {
  const uiActions = [];
  for (const eff of effects) {
    switch (eff.type) {
      case 'flag':
        state.flags[eff.key] = eff.val;
        break;
      case 'give_item':
        addItem(state, eff.id, eff.qty || 1);
        addLog(state, `Received ${ITEMS[eff.id]?.name || eff.id}.`, 'loot');
        break;
      case 'give_gold':
        state.gold += eff.amount;
        addLog(state, `Received ${eff.amount} Tarantian Coins.`, 'loot');
        break;
      case 'xp':
        grantXp(state, eff.amount);
        break;
      case 'recruit':
        recruitCompanion(state, eff.id);
        break;
      case 'learn_schematic':
        if (SCHEMATICS[eff.id] && !state.player.knownSchematics.includes(eff.id)) {
          state.player.knownSchematics.push(eff.id);
          addLog(state, `Learned Schematic: ${SCHEMATICS[eff.id].name}!`, 'tech');
        }
        break;
      case 'learn_spell':
        if (SPELLS[eff.id] && !state.player.knownSpells.includes(eff.id)) {
          state.player.knownSpells.push(eff.id);
          addLog(state, `Learned Spell: ${SPELLS[eff.id].name}!`, 'magick');
        }
        break;
      case 'quest': {
        const q = state.quests.find((x) => x.id === eff.id);
        if (q) {
          q.stage = eff.stage;
          if (eff.completed) q.completed = true;
        } else {
          state.quests.push({ id: eff.id, title: eff.title, stage: eff.stage, completed: !!eff.completed });
        }
        addLog(state, `Journal Updated — ${eff.title}: ${eff.stage}`, 'lore');
        break;
      }
      case 'party_heal':
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + eff.amount);
        state.player.fatigue = Math.min(state.player.maxFatigue, state.player.fatigue + eff.amount);
        for (const c of state.companions) c.hp = Math.min(c.maxHp, c.hp + eff.amount);
        spawnFloater(state, state.player.x, state.player.y - 0.6, 'Party Restored', '#5eead4');
        break;
      case 'open_shop':
        uiActions.push({ type: 'open_shop' });
        break;
      case 'generate_contract':
        generateProceduralContract(state);
        break;
      case 'trigger_ending':
        state.ending = buildEndingReport(state, eff.ending);
        uiActions.push({ type: 'show_ending', ending: state.ending });
        break;
      default:
        break;
    }
  }
  return uiActions;
}

export function buildEndingReport(state, endingKey) {
  const f = state.flags;
  const p = state.player;
  const slides = [];

  if (endingKey === 'concord') {
    slides.push({
      title: 'THE CONCORD OF ARCANUM (TRUE ENDING)',
      banner: 'biome_core',
      text: `Standing twelve miles below the crust, ${p.name} stabilized the Living Concordium Heart in luminous equilibrium. Neither Magick nor Technology conquered the other—instead, the planetary resonance calmed the bitter interference across the deep frontier.`
    });
  } else if (endingKey === 'tech') {
    slides.push({
      title: 'THE AGE OF BRASS & HIGH-STEAM',
      banner: 'biome_foundry',
      text: `With the Vendigroth Null-Resonator locked to Technological Polarity, ${p.name} channeled the Core into Tarant’s vast dynamo network. Arc-lamps blazed across every continent, Vendigrothian airships darkened the skies—and Qintarra’s silver woods grew hushed beneath the hum of engines.`
    });
  } else {
    slides.push({
      title: 'THE ARCANE DAWN BENEATH THE EARTH',
      banner: 'biome_mycelium',
      text: `Crowning the Core with the Primeval Aether Crown, ${p.name} sent a golden pulse of living Magick surging upward through every fault line. Ancient ley-groves blossomed in the caverns, halting Tarant’s drills and inaugurating an uncharted Age of Wonder.`
    });
  }

  slides.push({
    title: 'FRANKLIN & SAMANTHA PAYNE',
    banner: 'biome_outpost',
    text: `Returned to the surface aboard the Bore-Lift with tea still warm in his thermos, Franklin Payne published "Twelve Miles Under: The Living Heart of Arcanum" to roaring acclaim. Within a year, he and Lady Samantha christened the Vendigrothian Airship V.A.S. Concord for the first crossing to the Eastern New Continent.`
  });

  if (f.mycelial_accord) {
    slides.push({
      title: 'THE SPORELIGHT ACCORD',
      banner: 'biome_mycelium',
      text: 'Against all odds, Foreman Thorek Ironvein’s Black Mountain delvers and Mireille’s Qintarran Silver-Seers kept their underground truce, turning the Bioluminescent Caverns into the first neutral Magick-and-Steam sanctuary in Arcanum’s history.'
    });
  }

  if (state.companions.length > 0) {
    const names = state.companions.map((c) => c.name).join(', ');
    slides.push({
      title: 'COMPANIONS OF THE DESCENT',
      banner: 'biome_foundry',
      text: `Your steadfast companions—${names}—became legends in every Tarantian salon and Panarii abbey. Unit VII "Pendulum" even petitioned the Tarant Parliament for automaton tea-breaks (and won by three votes).`
    });
  }

  return {
    key: endingKey,
    heroName: p.name,
    race: RACES[p.race].name,
    background: BACKGROUNDS[p.background].name,
    level: p.level,
    aptitude: p.aptitude,
    contractsCompleted: state.contracts.filter((c) => c.completed).length,
    slides
  };
}

export function openContainer(state, container) {
  if (container.opened) return { ok: false, reason: 'Already looted.' };
  const p = state.player;
  if (container.locked) {
    const lockScore = p.stats.DX + (p.skills.lockpick || 0) * 3 + (p.aptitude >= 15 ? 2 : 0) + (p.stats.IN >= 11 ? 1 : 0);
    const magickUnlock = p.aptitude <= -15 && p.stats.WP >= 9;
    if (lockScore < (container.lockDc || 10) && !magickUnlock) {
      addLog(state, `${container.name} is tightly locked (Need DX/Lockpick ≥ ${container.lockDc}, or Arcane Aptitude).`, 'warn');
      spawnFloater(state, container.x, container.y - 0.5, 'Locked!', '#f87171');
      return { ok: false, reason: 'Locked' };
    }
    container.locked = false;
    addLog(state, magickUnlock
      ? `Unlatched ${container.name} with an arcane harmonic whisper!`
      : `Picked the brass tumblers on ${container.name}!`, 'tech');
    grantXp(state, 35);
  }

  container.opened = true;
  const gained = [];
  for (const id of container.items) {
    if (id === 'bullets') addItem(state, 'bullets', 12);
    else addItem(state, id, 1);
    gained.push(ITEMS[id]?.name || id);
    if (id === 'payne_journal_1') state.flags.read_payne_journal = true;
    if (id === 'concordium_shard') state.flags.has_concordium = true;
  }
  if (container.gold) state.gold += container.gold;
  addLog(state, `Looted ${container.name}: ${gained.join(', ')}${container.gold ? ` + ${container.gold}g` : ''}.`, 'loot');
  spawnFloater(state, container.x, container.y - 0.5, `+${container.gold || 0}g & Loot`, '#fde047');
  spawnParticles(state, container.x, container.y, '#fde047', 12, 2.0);
  return { ok: true, items: gained, gold: container.gold || 0 };
}

export function transitionZone(state, targetZoneId, direction = 'down') {
  const curZoneId = state.currentZoneId;
  // Gate checks with generous narrative cues
  if (curZoneId === 'tarant_outpost' && targetZoneId === 'mycelial_caverns' && !state.flags.lift_unlocked) {
    const kitesDead = state.zones.tarant_outpost.enemies.every((e) => e.dead);
    if (kitesDead) {
      state.flags.lift_unlocked = true;
      addLog(state, 'The tunnel is clear—you pull the Bore-Lift steam brake and begin the descent!', 'lore');
    } else {
      addLog(state, 'The Bore-Lift is locked! Clear the eastern tunnel Kites/Steam-Mite or persuade Constable Garrick for the Master Lever.', 'warn');
      return { ok: false, reason: 'Lift locked' };
    }
  }
  if (curZoneId === 'vendigroth_foundry' && targetZoneId === 'hollow_sea' && !state.flags.foundry_conduit_aligned) {
    addLog(state, 'The Mag-Rail gate is sealed by Voltaic interference! Align the central Vendigroth Harmonic Conduit first.', 'warn');
    return { ok: false, reason: 'Conduit misaligned' };
  }

  const nextZone = state.zones[targetZoneId];
  if (!nextZone) return { ok: false, reason: 'Unknown zone' };

  state.currentZoneId = targetZoneId;
  if (!state.discoveredZones.includes(targetZoneId)) {
    state.discoveredZones.push(targetZoneId);
    grantXp(state, 90);
  }
  const entry = direction === 'up' ? nextZone.entryFromNext : nextZone.spawn;
  state.player.x = entry.x;
  state.player.y = entry.y;
  state.player.path = [];
  state.projectiles = [];
  state.selectedTargetId = null;

  state.companions.forEach((c, idx) => {
    c.x = entry.x + (idx === 0 ? -0.9 : 0.9);
    c.y = entry.y + 0.7;
  });

  addLog(state, `Entered ${nextZone.name} (${nextZone.subtitle}).`, 'lore');
  return { ok: true, zone: nextZone };
}

export function toggleCombatMode(state) {
  state.combatMode = state.combatMode === 'rtwp' ? 'turnbased' : 'rtwp';
  state.paused = false;
  if (state.combatMode === 'turnbased') {
    state.player.ap = state.player.maxAp;
    state.player.path = [];
    for (const c of state.companions) c.ap = c.maxAp;
    addLog(state, 'Switched to TACTICAL TURN-BASED MODE (Classic Arcanum AP). Press END TURN or SPACE to switch back.', 'info');
  } else {
    addLog(state, 'Switched to REAL-TIME WITH PAUSE (RTwP). Press P to pause tactically anytime.', 'info');
  }
  return state.combatMode;
}

export function playerAttackTarget(state, enemy, rng = Math.random) {
  const p = state.player;
  if (!enemy || enemy.dead) return { ok: false, reason: 'Invalid target' };
  if (enemy.dormantUntilFlag && !state.flags[enemy.dormantUntilFlag]) {
    addLog(state, 'Speak with Franklin Payne and confront the rivals before engaging!', 'warn');
    return { ok: false, reason: 'Dormant' };
  }

  const weapon = getEquippedWeapon(p);
  const dist = distance(p, enemy);
  if (dist > weapon.range + 0.45) {
    return { ok: false, reason: 'Out of range', needMove: true };
  }

  if (state.combatMode === 'turnbased') {
    if (p.ap < weapon.apCost) {
      addLog(state, `Not enough AP (${p.ap}/${weapon.apCost}). End your turn!`, 'warn');
      return { ok: false, reason: 'Low AP' };
    }
    p.ap -= weapon.apCost;
  } else if (p.attackCooldown > 0) {
    return { ok: false, reason: 'Cooldown' };
  }

  if (weapon.kind === 'firearm') {
    if (countItem(state, 'bullets') <= 0) {
      addLog(state, 'Out of Brass Cartridges! Buy ammo or switch to melee/spells.', 'warn');
      return { ok: false, reason: 'No ammo' };
    }
    removeItem(state, 'bullets', 1);
  }

  p.facing = enemy.x >= p.x ? 1 : -1;
  p.attackAnim = 0.28;
  p.attackCooldown = weapon.cooldown;
  enemy.aggro = true;
  state.inCombat = true;

  // Check Arcanum Magick-vs-Tech firearm misfire!
  const techRel = computeTechReliability(p.aptitude, weapon.techRating || 0);
  if (weapon.kind === 'firearm' && rng() < techRel.misfireChance) {
    const recoil = randRange(3, 7, rng);
    p.hp = Math.max(1, p.hp - recoil);
    addLog(state, `ARCANE INTERFERENCE! Your ${weapon.name} backfired for ${recoil} self-damage!`, 'warn');
    spawnFloater(state, p.x, p.y - 0.6, `MISFIRE -${recoil}`, '#f87171');
    spawnParticles(state, p.x, p.y, '#c084fc', 12, 2.5);
    return { ok: true, misfire: true };
  }

  // Damage calculation
  let dmg = randRange(weapon.damage[0], weapon.damage[1], rng);
  if (weapon.kind === 'melee') {
    dmg += Math.floor((p.stats.ST - 8) * 1.6) + (p.skills.melee || 0) * 3;
  } else {
    dmg += Math.floor((p.stats.PE - 8) * 1.4) + (p.skills.firearms || 0) * 4;
  }

  if (weapon.techRating) dmg = Math.round(dmg * techRel.mult);
  if (weapon.magickRating) dmg = Math.round(dmg * computeMagickEffectiveness(p.aptitude, enemy.aptitude));

  const isCrit = rng() < clamp(0.08 + (p.stats.PE - 8) * 0.02, 0.04, 0.35);
  if (isCrit) dmg = Math.round(dmg * 1.5);

  if (weapon.kind === 'firearm') {
    state.projectiles.push({
      x: p.x, y: p.y, tx: enemy.x, ty: enemy.y,
      color: weapon.lightning ? '#38bdf8' : '#ffd166',
      speed: 18, life: 0.35
    });
  }

  applyDamageToEnemy(state, enemy, dmg, isCrit ? 'CRIT!' : '', weapon.lightning ? '#38bdf8' : '#fde68a');
  if (weapon.lightning && rng() < 0.35) {
    enemy.stunTimer = Math.max(enemy.stunTimer, 1.5);
    spawnFloater(state, enemy.x, enemy.y - 0.85, 'JOLTED!', '#38bdf8');
  }
  return { ok: true, damage: dmg, crit: isCrit, sfx: weapon.kind === 'firearm' ? (weapon.lightning ? 'tesla' : 'gun') : 'melee' };
}

export function castSpell(state, spellId, target = null, rng = Math.random) {
  const p = state.player;
  const spell = SPELLS[spellId];
  if (!spell || !p.knownSpells.includes(spellId)) return { ok: false, reason: 'Spell not known' };
  if (p.fatigue < spell.fatigueCost) {
    addLog(state, `Not enough Fatigue for ${spell.name} (${Math.floor(p.fatigue)}/${spell.fatigueCost}).`, 'warn');
    return { ok: false, reason: 'Low fatigue' };
  }
  if (state.combatMode === 'turnbased') {
    if (p.ap < spell.apCost) {
      addLog(state, `Need ${spell.apCost} AP to cast ${spell.name}.`, 'warn');
      return { ok: false, reason: 'Low AP' };
    }
  } else if ((p.spellCooldowns[spellId] || 0) > 0) {
    return { ok: false, reason: 'Spell cooling down' };
  }

  const zone = state.zones[state.currentZoneId];
  const weapon = getEquippedWeapon(p);
  const staffBonus = weapon.spellPowerBonus || 0;

  if (spell.type === 'heal') {
    p.fatigue -= spell.fatigueCost;
    if (state.combatMode === 'turnbased') p.ap -= spell.apCost;
    p.spellCooldowns[spellId] = spell.cooldown;
    const eff = computeMagickEffectiveness(p.aptitude, p.aptitude);
    const amount = Math.round((spell.basePower + p.stats.WP * 1.8 + staffBonus) * eff);
    p.hp = Math.min(p.maxHp, p.hp + amount);
    spawnFloater(state, p.x, p.y - 0.6, `+${amount} HP`, '#5eead4');
    spawnParticles(state, p.x, p.y, '#5eead4', 16, 2.3);
    for (const c of state.companions) {
      const cEff = computeMagickEffectiveness(p.aptitude, c.aptitude);
      const cHeal = Math.round(amount * 0.7 * cEff);
      c.hp = Math.min(c.maxHp, c.hp + cHeal);
      spawnFloater(state, c.x, c.y - 0.5, `+${cHeal}`, '#5eead4');
    }
    addLog(state, `Cast ${spell.name}: mended ${amount} HP${p.aptitude > 25 ? ' (weakened by high Tech Aptitude)' : ''}.`, 'magick');
    return { ok: true, sfx: 'spell' };
  }

  if (spell.type === 'buff_shield') {
    p.fatigue -= spell.fatigueCost;
    if (state.combatMode === 'turnbased') p.ap -= spell.apCost;
    p.spellCooldowns[spellId] = spell.cooldown;
    const eff = computeMagickEffectiveness(p.aptitude, 0);
    p.shieldHp = Math.round((spell.basePower + p.stats.WP * 2) * eff);
    p.shieldTimer = spell.duration;
    spawnFloater(state, p.x, p.y - 0.6, `Force Ward (${p.shieldHp})`, '#818cf8');
    spawnParticles(state, p.x, p.y, '#818cf8', 18, 2.6);
    addLog(state, `Cast Shield of Force (${p.shieldHp} ward HP).`, 'magick');
    return { ok: true, sfx: 'spell' };
  }

  // Offensive spell — auto-select nearest visible enemy if none passed
  let enemy = target;
  if (!enemy || enemy.dead) {
    enemy = getNearestActiveEnemy(state, p.x, p.y, spell.range + 1.5);
  }
  if (!enemy) {
    addLog(state, `No hostile target within range for ${spell.name}.`, 'warn');
    return { ok: false, reason: 'No target' };
  }
  if (distance(p, enemy) > spell.range + 1.0) {
    addLog(state, `${enemy.name} is too far for ${spell.name}.`, 'warn');
    return { ok: false, reason: 'Out of range' };
  }

  p.fatigue -= spell.fatigueCost;
  if (state.combatMode === 'turnbased') p.ap -= spell.apCost;
  p.spellCooldowns[spellId] = spell.cooldown;
  p.facing = enemy.x >= p.x ? 1 : -1;
  p.attackAnim = 0.34;
  state.inCombat = true;

  state.projectiles.push({
    x: p.x, y: p.y, tx: enemy.x, ty: enemy.y,
    color: spell.color, speed: 14, life: 0.42, isSpell: true
  });

  const targets = (spell.type === 'aoe_damage' || spell.type === 'root')
    ? zone.enemies.filter((e) => !e.dead && (!e.dormantUntilFlag || state.flags[e.dormantUntilFlag]) && distance(e, enemy) <= (spell.radius || 2.5))
    : [enemy];

  for (const t of targets) {
    t.aggro = true;
    const eff = computeMagickEffectiveness(p.aptitude, t.aptitude);
    const dmg = Math.round((spell.basePower + p.stats.WP * 1.6 + staffBonus + randRange(0, 6, rng)) * eff);
    applyDamageToEnemy(state, t, dmg, spell.name, spell.color);
    if (spell.type === 'damage_stun') {
      t.stunTimer = Math.max(t.stunTimer, spell.stunDuration || 1.6);
      spawnFloater(state, t.x, t.y - 0.85, 'STUNNED', '#38bdf8');
    }
    if (spell.type === 'root') {
      t.rootTimer = Math.max(t.rootTimer, spell.rootDuration || 3.2);
      spawnFloater(state, t.x, t.y - 0.85, 'ENTANGLED', '#34d399');
    }
  }
  spawnParticles(state, enemy.x, enemy.y, spell.color, 18, 3.0);
  addLog(state, `Cast ${spell.name} on ${targets.length > 1 ? `${targets.length} foes` : enemy.name}!`, 'magick');
  return { ok: true, sfx: 'spell' };
}

export function useConsumable(state, itemId, targetEnemy = null) {
  const def = ITEMS[itemId];
  if (!def || def.slot !== 'consumable' || countItem(state, itemId) <= 0) {
    return { ok: false, reason: 'Item unavailable' };
  }
  const p = state.player;
  const zone = state.zones[state.currentZoneId];

  if (def.effect === 'heal') {
    removeItem(state, itemId, 1);
    const mult = p.aptitude >= 10 ? 1 + p.aptitude / 180 : 1.0;
    const amt = Math.round(def.power * mult);
    p.hp = Math.min(p.maxHp, p.hp + amt);
    spawnFloater(state, p.x, p.y - 0.6, `+${amt} HP`, '#4ade80');
    spawnParticles(state, p.x, p.y, '#4ade80', 12, 2.0);
    addLog(state, `Applied ${def.name} (+${amt} HP).`, 'tech');
    return { ok: true, sfx: 'heal' };
  }
  if (def.effect === 'fatigue') {
    removeItem(state, itemId, 1);
    p.fatigue = Math.min(p.maxFatigue, p.fatigue + def.power);
    spawnFloater(state, p.x, p.y - 0.6, `+${def.power} FTG`, '#38bdf8');
    addLog(state, `Drank ${def.name} (+${def.power} Fatigue).`, 'magick');
    return { ok: true, sfx: 'heal' };
  }
  if (def.effect === 'buff_ch') {
    removeItem(state, itemId, 1);
    p.stats.CH = clamp(p.stats.CH + def.power, 4, 20);
    p.skills.persuasion = Math.min(5, (p.skills.persuasion || 0) + 1);
    spawnFloater(state, p.x, p.y - 0.6, '+CH & Persuasion!', '#fde047');
    addLog(state, `Quaffed ${def.name}: Charisma boosted to ${p.stats.CH} & Persuasion +1!`, 'lore');
    return { ok: true, sfx: 'heal' };
  }
  if (def.effect === 'summon_spider') {
    removeItem(state, itemId, 1);
    const tpl = COMPANION_TEMPLATES.clockwork_spider_ally;
    state.companions.push({
      ...tpl,
      uid: `spider_${Date.now()}`,
      hp: tpl.maxHp,
      fatigue: tpl.maxFatigue,
      x: p.x + 0.9,
      y: p.y + 0.5,
      facing: 1,
      cooldown: 0,
      animPhase: 0,
      attackAnim: 0,
      ap: 9,
      maxAp: 9
    });
    addLog(state, 'Deployed a Clockwork Arachnid ally onto the battlefield!', 'tech');
    spawnParticles(state, p.x + 0.9, p.y + 0.5, '#fbbf24', 16, 2.5);
    return { ok: true, sfx: 'tech' };
  }
  if (def.effect === 'grenade_fire' || def.effect === 'grenade_stun') {
    const enemy = targetEnemy && !targetEnemy.dead ? targetEnemy : getNearestActiveEnemy(state, p.x, p.y, 7.5);
    if (!enemy) {
      addLog(state, `No hostile target in throwing range for ${def.name}.`, 'warn');
      return { ok: false, reason: 'No target' };
    }
    removeItem(state, itemId, 1);
    const rel = computeTechReliability(p.aptitude, def.techRating || 20);
    const color = def.effect === 'grenade_fire' ? '#f97316' : '#38bdf8';
    state.projectiles.push({ x: p.x, y: p.y, tx: enemy.x, ty: enemy.y, color, speed: 12, life: 0.42 });
    const hits = zone.enemies.filter((e) => !e.dead && (!e.dormantUntilFlag || state.flags[e.dormantUntilFlag]) && distance(e, enemy) <= (def.radius || 2.6));
    for (const h of hits) {
      h.aggro = true;
      const dmg = Math.round(def.power * rel.mult);
      applyDamageToEnemy(state, h, dmg, def.effect === 'grenade_fire' ? 'BURN!' : 'STUN!', color);
      if (def.effect === 'grenade_stun') {
        h.stunTimer = Math.max(h.stunTimer, def.stunDuration || 2.8);
      }
    }
    spawnParticles(state, enemy.x, enemy.y, color, 26, 3.8);
    addLog(state, `Threw ${def.name} into ${hits.length} foe(s)!`, 'tech');
    return { ok: true, sfx: 'explosion' };
  }
  return { ok: false, reason: 'Unhandled item' };
}

export function applyDamageToEnemy(state, enemy, rawDmg, tag = '', color = '#fde68a') {
  const dmg = Math.max(1, Math.round(rawDmg * (1 - (enemy.dr || 0))));
  enemy.hp -= dmg;
  spawnFloater(state, enemy.x, enemy.y - 0.55, `${tag ? tag + ' ' : ''}-${dmg}`, color);
  spawnParticles(state, enemy.x, enemy.y, color, 9, 2.2);

  if (enemy.hp <= 0 && !enemy.dead) {
    enemy.dead = true;
    enemy.hp = 0;
    if (state.selectedTargetId === enemy.uid) state.selectedTargetId = null;
    state.gold += enemy.gold;
    addLog(state, `Defeated ${enemy.name}! (+${enemy.xp} XP, +${enemy.gold}g)`, 'combat');
    grantXp(state, enemy.xp);
    if (enemy.loot && enemy.loot.length > 0) {
      const drop = enemy.loot[Math.floor(Math.random() * enemy.loot.length)];
      addItem(state, drop, drop === 'bullets' ? 12 : 1);
      addLog(state, `Salvaged ${ITEMS[drop]?.name || drop} from ${enemy.name}.`, 'loot');
    }

    // Update any matching 1935 Pneumatic Telegraph contracts!
    for (const c of state.contracts) {
      if (!c.completed && c.targetEnemy === enemy.template) {
        c.kills += 1;
        if (c.kills >= c.needKills) {
          c.completed = true;
          state.gold += c.rewardGold;
          if (c.bonusItem) addItem(state, c.bonusItem, 1);
          state.player.aptitude = clamp(state.player.aptitude + Math.round((c.aptitudeShift || 0) * 0.5), -100, 100);
          state.headlines.unshift(c.headline);
          addLog(state, `CONTRACT COMPLETE: "${c.title}"! (+${c.rewardGold}g, +${ITEMS[c.bonusItem]?.name})`, 'level');
          grantXp(state, 130);
        }
      }
    }

    // If last boss in Crucible defeated, announce Heart readiness!
    if (state.currentZoneId === 'crucible_core') {
      const rem = state.zones.crucible_core.enemies.filter((e) => !e.dead && (!e.dormantUntilFlag || state.flags[e.dormantUntilFlag]));
      if (rem.length === 0 && state.flags.standoff_resolved) {
        addLog(state, 'The Crucible falls silent! Approach the radiant Concordium Heart to choose Arcanum’s destiny.', 'lore');
      }
    }
  }
}

export function applyDamageToPlayer(state, rawDmg, sourceName = 'Enemy') {
  const p = state.player;
  const def = getPlayerDefense(p);
  let dmg = Math.max(1, Math.round(rawDmg * (1 - def.dr)));
  if (p.shieldTimer > 0 && p.shieldHp > 0) {
    const absorbed = Math.min(p.shieldHp, dmg);
    p.shieldHp -= absorbed;
    dmg -= absorbed;
    if (absorbed > 0) spawnFloater(state, p.x, p.y - 0.85, `WARD -${absorbed}`, '#818cf8');
  }
  if (dmg > 0) {
    p.hp -= dmg;
    spawnFloater(state, p.x, p.y - 0.55, `-${dmg}`, '#f87171');
    spawnParticles(state, p.x, p.y, '#ef4444', 8, 2.0);
  }
  if (p.hp <= 0) {
    // Generous CRPG revival at zone sanctuary instead of harsh hard-lock
    p.hp = Math.round(p.maxHp * 0.65);
    p.fatigue = Math.round(p.maxFatigue * 0.65);
    const zone = state.zones[state.currentZoneId];
    p.x = zone.spawn.x;
    p.y = zone.spawn.y;
    p.path = [];
    for (const e of zone.enemies) e.aggro = false;
    addLog(state, `Knocked unconscious by ${sourceName}! Dragged safely back to the zone entry with bandages.`, 'warn');
  }
}

export function getNearestActiveEnemy(state, x, y, maxRange = 99) {
  const zone = state.zones[state.currentZoneId];
  let best = null;
  let bestD = maxRange;
  for (const e of zone.enemies) {
    if (e.dead) continue;
    if (e.dormantUntilFlag && !state.flags[e.dormantUntilFlag]) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

export function endPlayerTurn(state) {
  if (state.combatMode !== 'turnbased') return;
  const zone = state.zones[state.currentZoneId];
  const p = state.player;

  // Companion turns
  for (const c of state.companions) {
    if (c.hp <= 0) continue;
    runCompanionAction(state, c, 1.2);
  }

  // Active enemy turns
  for (const e of zone.enemies) {
    if (e.dead) continue;
    if (e.dormantUntilFlag && !state.flags[e.dormantUntilFlag]) continue;
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - 1.5);
      continue;
    }
    const d = distance(e, p);
    if (d < 8.5 || e.aggro) {
      e.aggro = true;
      if (d <= e.range + 0.4) {
        const dmg = randRange(e.damage[0], e.damage[1]);
        e.attackAnim = 0.28;
        if (e.isRanged) {
          state.projectiles.push({ x: e.x, y: e.y, tx: p.x, ty: p.y, color: e.projectileColor, speed: 13, life: 0.35 });
        }
        applyDamageToPlayer(state, dmg, e.name);
      } else if (e.rootTimer <= 0) {
        // Step up to 2.2 tiles toward player
        const ang = Math.atan2(p.y - e.y, p.x - e.x);
        const step = Math.min(2.2, d - e.range + 0.2);
        const nx = e.x + Math.cos(ang) * step;
        const ny = e.y + Math.sin(ang) * step;
        if (isTileWalkable(zone, nx, ny)) { e.x = nx; e.y = ny; }
      }
      if (e.rootTimer > 0) e.rootTimer = Math.max(0, e.rootTimer - 1.5);
    }
  }

  // Refresh player AP & small fatigue recovery
  p.ap = p.maxAp;
  p.fatigue = Math.min(p.maxFatigue, p.fatigue + 6);
  for (const k of Object.keys(p.spellCooldowns)) {
    p.spellCooldowns[k] = Math.max(0, p.spellCooldowns[k] - 1.5);
  }
  addLog(state, `New Round — Action Points restored (${p.ap} AP).`, 'info');
}

function runCompanionAction(state, c, dt) {
  const zone = state.zones[state.currentZoneId];
  const p = state.player;
  c.cooldown = Math.max(0, c.cooldown - dt);
  c.attackAnim = Math.max(0, c.attackAnim - dt);

  // Brother Aldous heals wounded player automatically
  if (c.role === 'healer_mage' && p.hp < p.maxHp * 0.65 && c.cooldown <= 0 && c.fatigue >= 10) {
    c.fatigue -= 10;
    c.cooldown = 3.2;
    const eff = computeMagickEffectiveness(c.aptitude, p.aptitude);
    const healAmt = Math.round(28 * eff);
    p.hp = Math.min(p.maxHp, p.hp + healAmt);
    spawnFloater(state, p.x, p.y - 0.7, `Aldous +${healAmt}`, '#5eead4');
    spawnParticles(state, p.x, p.y, '#5eead4', 10, 2.0);
    return;
  }

  const target = getNearestActiveEnemy(state, c.x, c.y, 7.8);
  if (target && (target.aggro || distance(target, p) < 6.5)) {
    const d = distance(c, target);
    c.facing = target.x >= c.x ? 1 : -1;
    if (d <= c.range + 0.35) {
      if (c.cooldown <= 0) {
        c.cooldown = c.attackCooldown;
        c.attackAnim = 0.26;
        const dmg = randRange(c.damage[0], c.damage[1]);
        if (c.isRanged) {
          state.projectiles.push({ x: c.x, y: c.y, tx: target.x, ty: target.y, color: '#38bdf8', speed: 16, life: 0.35 });
        }
        applyDamageToEnemy(state, target, dmg, c.name.split(' ')[0], '#7dd3fc');
      }
    } else {
      const ang = Math.atan2(target.y - c.y, target.x - c.x);
      const nx = c.x + Math.cos(ang) * c.moveSpeed * dt;
      const ny = c.y + Math.sin(ang) * c.moveSpeed * dt;
      if (isTileWalkable(zone, nx, ny)) {
        c.x = nx; c.y = ny; c.animPhase += dt * 9;
      }
    }
  } else {
    // Follow player in polite Victorian formation
    const idx = state.companions.indexOf(c);
    const goalX = p.x + (idx % 2 === 0 ? -1.1 : 1.1);
    const goalY = p.y + 0.9 + Math.floor(idx / 2) * 0.8;
    const d = Math.hypot(goalX - c.x, goalY - c.y);
    if (d > 0.65) {
      const ang = Math.atan2(goalY - c.y, goalX - c.x);
      const nx = c.x + Math.cos(ang) * Math.min(d, c.moveSpeed * dt);
      const ny = c.y + Math.sin(ang) * Math.min(d, c.moveSpeed * dt);
      if (isTileWalkable(zone, nx, ny)) {
        c.x = nx; c.y = ny; c.animPhase += dt * 8;
        c.facing = Math.cos(ang) >= 0 ? 1 : -1;
      }
    }
  }
}

export function stepSimulation(state, dt, moveVector = null) {
  const safeDt = Math.min(dt, 0.08);
  state.time += safeDt;

  // Always animate visual particles, projectiles, and floaters
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= safeDt;
    const ang = Math.atan2(pr.ty - pr.y, pr.tx - pr.x);
    const step = pr.speed * safeDt;
    if (Math.hypot(pr.tx - pr.x, pr.ty - pr.y) <= step || pr.life <= 0) {
      state.projectiles.splice(i, 1);
    } else {
      pr.x += Math.cos(ang) * step;
      pr.y += Math.sin(ang) * step;
    }
  }
  for (let i = state.floaters.length - 1; i >= 0; i--) {
    state.floaters[i].life -= safeDt;
    if (state.floaters[i].life <= 0) state.floaters.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= safeDt;
    pt.x += pt.vx * safeDt;
    pt.y += pt.vy * safeDt;
    pt.z = Math.max(0, pt.z + pt.vz * safeDt);
    pt.vz -= 4.2 * safeDt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }

  if (state.paused || state.ending) return;

  const zone = state.zones[state.currentZoneId];
  const p = state.player;
  p.attackCooldown = Math.max(0, p.attackCooldown - safeDt);
  p.attackAnim = Math.max(0, p.attackAnim - safeDt);
  if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - safeDt);
  for (const k of Object.keys(p.spellCooldowns)) {
    p.spellCooldowns[k] = Math.max(0, p.spellCooldowns[k] - safeDt);
  }

  // Gentle fatigue regeneration out of exhaustion
  p.fatigue = Math.min(p.maxFatigue, p.fatigue + safeDt * (state.inCombat ? 1.8 : 5.5));
  if (!state.inCombat) {
    p.hp = Math.min(p.maxHp, p.hp + safeDt * 1.4);
  }

  // Movement (WASD direct or click-to-move path)
  let movedDist = 0;
  if (moveVector && (Math.abs(moveVector.x) > 0.01 || Math.abs(moveVector.y) > 0.01)) {
    p.path = [];
    const mag = Math.hypot(moveVector.x, moveVector.y);
    const step = p.moveSpeed * safeDt;
    if (state.combatMode !== 'turnbased' || p.ap >= 1) {
      const nx = p.x + (moveVector.x / mag) * step;
      const ny = p.y + (moveVector.y / mag) * step;
      if (isTileWalkable(zone, nx, p.y)) { p.x = nx; movedDist += Math.abs((moveVector.x / mag) * step); }
      if (isTileWalkable(zone, p.x, ny)) { p.y = ny; movedDist += Math.abs((moveVector.y / mag) * step); }
      p.facing = moveVector.x >= 0 ? 1 : -1;
      p.animPhase += safeDt * 10;
    }
  } else if (p.path.length > 0) {
    const wp = p.path[0];
    const d = Math.hypot(wp.x - p.x, wp.y - p.y);
    const step = p.moveSpeed * safeDt;
    if (state.combatMode === 'turnbased' && p.ap < 1) {
      p.path = [];
    } else if (d <= step + 0.05) {
      if (isTileWalkable(zone, wp.x, wp.y)) {
        p.x = wp.x; p.y = wp.y; movedDist = d;
      }
      p.path.shift();
      if (state.combatMode === 'turnbased') p.ap = Math.max(0, p.ap - 1);
    } else {
      const ang = Math.atan2(wp.y - p.y, wp.x - p.x);
      const nx = p.x + Math.cos(ang) * step;
      const ny = p.y + Math.sin(ang) * step;
      if (isTileWalkable(zone, nx, ny)) {
        p.x = nx; p.y = ny; movedDist = step;
        p.facing = Math.cos(ang) >= 0 ? 1 : -1;
        p.animPhase += safeDt * 10;
      } else {
        p.path = [];
      }
    }
  }

  // Turn-based mode stops enemy real-time AI until End Turn
  if (state.combatMode === 'turnbased') return;

  // Real-time Companion AI
  for (const c of state.companions) {
    if (c.hp <= 0) continue;
    c.fatigue = Math.min(c.maxFatigue, c.fatigue + safeDt * 3.5);
    runCompanionAction(state, c, safeDt);
  }

  // Real-time Enemy AI
  let anyAggro = false;
  for (const e of zone.enemies) {
    if (e.dead) continue;
    if (e.dormantUntilFlag && !state.flags[e.dormantUntilFlag]) continue;
    e.cooldown = Math.max(0, e.cooldown - safeDt);
    e.attackAnim = Math.max(0, e.attackAnim - safeDt);
    if (e.stunTimer > 0) { e.stunTimer = Math.max(0, e.stunTimer - safeDt); continue; }
    if (e.rootTimer > 0) e.rootTimer = Math.max(0, e.rootTimer - safeDt);

    const dPlayer = distance(e, p);
    if (dPlayer < 6.4) e.aggro = true;
    if (!e.aggro) continue;
    if (dPlayer > 13.5) { e.aggro = false; continue; }
    anyAggro = true;

    // Pick closest living target (player or companion)
    let victim = p;
    let bestD = dPlayer;
    for (const c of state.companions) {
      if (c.hp > 0) {
        const dc = distance(e, c);
        if (dc < bestD - 0.5) { bestD = dc; victim = c; }
      }
    }

    if (bestD <= e.range + 0.35) {
      if (e.cooldown <= 0) {
        e.cooldown = e.cooldownMax;
        e.attackAnim = 0.28;
        const dmg = randRange(e.damage[0], e.damage[1]);
        if (e.isRanged) {
          state.projectiles.push({ x: e.x, y: e.y, tx: victim.x, ty: victim.y, color: e.projectileColor, speed: 12, life: 0.38 });
        }
        if (victim === p) {
          applyDamageToPlayer(state, dmg, e.name);
        } else {
          victim.hp -= Math.max(1, Math.round(dmg * (1 - (victim.dr || 0))));
          spawnFloater(state, victim.x, victim.y - 0.5, `-${dmg}`, '#fca5a5');
          if (victim.hp <= 0) {
            victim.hp = victim.temporary ? 0 : Math.round(victim.maxHp * 0.35);
            if (victim.temporary) addLog(state, `${victim.name} shattered in combat!`, 'warn');
            else addLog(state, `${victim.name} staggered back and caught their breath!`, 'warn');
          }
        }
      }
    } else if (e.rootTimer <= 0) {
      const ang = Math.atan2(victim.y - e.y, victim.x - e.x);
      const nx = e.x + Math.cos(ang) * e.speed * safeDt;
      const ny = e.y + Math.sin(ang) * e.speed * safeDt;
      if (isTileWalkable(zone, nx, ny)) {
        e.x = nx; e.y = ny; e.animPhase += safeDt * 8;
      }
    }
  }
  state.inCombat = anyAggro;
}

export function buyShopItem(state, itemId) {
  const def = ITEMS[itemId];
  if (!def || !SHOP_STOCK.includes(itemId)) return { ok: false, reason: 'Not stocked' };
  const discount = clamp((state.player.skills.persuasion || 0) * 0.05 + (state.player.stats.CH - 8) * 0.02, 0, 0.28);
  const price = Math.max(5, Math.round(def.value * (1 - discount)));
  if (state.gold < price) return { ok: false, reason: `Need ${price}g (have ${state.gold}g).` };
  state.gold -= price;
  addItem(state, itemId, itemId === 'bullets' ? 12 : 1);
  addLog(state, `Purchased ${def.name} for ${price}g.`, 'loot');
  return { ok: true, price };
}

export function sellInventoryItem(state, itemId) {
  const def = ITEMS[itemId];
  if (!def || def.slot === 'quest' || countItem(state, itemId) <= 0) {
    return { ok: false, reason: 'Cannot sell this item.' };
  }
  const price = Math.max(3, Math.round(def.value * 0.5));
  if (state.player.weaponId === itemId && countItem(state, itemId) <= 1) state.player.weaponId = null;
  if (state.player.armorId === itemId && countItem(state, itemId) <= 1) state.player.armorId = null;
  removeItem(state, itemId, itemId === 'bullets' ? Math.min(12, countItem(state, itemId)) : 1);
  state.gold += price;
  addLog(state, `Sold ${def.name} for ${price}g.`, 'loot');
  return { ok: true, price };
}

export function serializeState(state) {
  return JSON.stringify({
    ...state,
    projectiles: [],
    floaters: [],
    particles: []
  });
}

export function deserializeState(json) {
  const parsed = JSON.parse(json);
  parsed.projectiles = [];
  parsed.floaters = [];
  parsed.particles = [];
  return parsed;
}

export { getDialogueTree };
