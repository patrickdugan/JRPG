/**
 * Authoritative 2D Top-Down Campaign Atlas & Storyworld Topology for
 * Bells of the Black Chrysanthemum.
 *
 * Unifies all 5 Acts, 11 Chapters, 48 authored 2D top-down maps (every room
 * normalized to a rich 20x12 explorable overworld tilemap), 60 canonical story
 * beats, 23 roaming-to-side-scrolling action combat spawns, 12 Storyworld
 * decision clusters (40 scenes / 35 world properties / 4 political endings),
 * sequential & branching routes (Salt / Ash / Paper), and placed NPC casts.
 *
 * DOM-free and deterministic: consumes canonical data without mutating `levels.mjs`.
 */

import { CAMPAIGN } from './campaign.mjs';
import { LEVELS, TERRAIN_TAGS, getLevel } from './levels.mjs';
import { ENCOUNTERS, getEncounter, isBossEncounter } from './encounters.mjs';
import { STORYWORLD_CLUSTERS } from './storyworld-encounters.generated.mjs';
import { ACT3_OPERATION_POOL, ACT_ROUTE_THEATERS } from './act-route-sequences.mjs';
import { CAMPAIGN_ROUTE_SCHEDULES } from '../campaign-route-scheduler.mjs';
import { resolveWorldThemeForLevel } from '../world-tileset-atlas.mjs';
import { hasBossFieldSprite } from '../boss-field-atlas.mjs';
import { deriveStoryworldProjection, getStoryworldRouteTheater } from '../storyworld-runtime.mjs';

export const CAMPAIGN_ATLAS_SCHEMA_VERSION = 1;
export const OVERWORLD_WIDTH = 20;
export const OVERWORLD_HEIGHT = 12;

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export const CAMPAIGN_ATLAS_ACTS = deepFreeze([
  {
    id: 'act-i',
    number: 1,
    title: 'Act I — The Hidden Shore',
    subtitle: 'Hoshigawa Night Census & River of Names',
    chapterIds: ['prologue', 'chapter-1'],
    color: '#6ca0b8',
    question: 'Can Ren and Aya turn private fear into witnessed custody before the bells close the river?',
  },
  {
    id: 'act-ii',
    number: 2,
    title: 'Act II — The Bishop Beneath the Bell',
    subtitle: 'Takamine Rain Gate, Undercroft & Mateus Duel',
    chapterIds: ['chapter-2'],
    color: '#b87654',
    question: 'Can Mateus be defeated without turning victory into private judgment or absolution?',
  },
  {
    id: 'act-iii',
    number: 3,
    title: 'Act III — The Three-Road War',
    subtitle: 'Salt, Ash & Paper Coalition Operations -> Hushroad Rescue',
    chapterIds: ['chapter-3', 'chapter-4', 'chapter-5', 'chapter-6', 'chapter-7'],
    color: '#d4ae5e',
    question: 'Can the coalition spend scarce time across branching roads without becoming one commander?',
  },
  {
    id: 'act-iv',
    number: 4,
    title: 'Act IV — The Black Gate',
    subtitle: 'Route-Specific Homecomings & Lady Enma’s Three Terms',
    chapterIds: ['chapter-8'],
    color: '#c95c54',
    question: 'Will civilian consent hold under siege when judging a dangerous defector?',
  },
  {
    id: 'act-v',
    number: 5,
    title: 'Act V — The Living Castle',
    subtitle: 'Kurohana Ascent, Yearless Bell & Shogun Kurozane',
    chapterIds: ['chapter-9'],
    color: '#9c78c8',
    question: 'After Kurozane falls, can the provinces remove him without inheriting his throne?',
  },
  {
    id: 'epilogue',
    number: 6,
    title: 'Epilogue — Names at Daybreak',
    subtitle: 'Open Archive, Repair Work & Takamine Tower',
    chapterIds: ['epilogue'],
    color: '#88bf9a',
    question: 'Do public records and honest margins outlast the court bells?',
  },
]);

export const CAMPAIGN_ATLAS_REGIONS = deepFreeze([
  { id: 'hoshigawa', name: 'Hoshigawa River Ward', actId: 'act-i', x: 110, y: 315, color: '#6ca0b8' },
  { id: 'takamine', name: 'Takamine Mountain Shrine', actId: 'act-ii', x: 245, y: 205, color: '#b87654' },
  { id: 'sodegaura', name: 'Sodegaura Lantern Port', actId: 'act-iii', theater: 'salt', x: 405, y: 455, color: '#58b4bc' },
  { id: 'nagi', name: 'Nagi Storm Coast', actId: 'act-iii', theater: 'salt', x: 545, y: 505, color: '#4d98b0' },
  { id: 'kagura', name: 'Kagura Ash Pass', actId: 'act-iii', theater: 'ash', x: 430, y: 155, color: '#de784b' },
  { id: 'kozui', name: 'Kozui Print City', actId: 'act-iii', theater: 'paper', x: 465, y: 310, color: '#dec06b' },
  { id: 'hushroad', name: 'Hushroad Aqueduct', actId: 'act-iii', x: 632, y: 288, color: '#c9a66b' },
  { id: 'homecoming', name: 'Black Gate Approach', actId: 'act-iv', x: 768, y: 342, color: '#cc5e57' },
  { id: 'kurohana', name: 'Kurohana Living Castle', actId: 'act-v', x: 880, y: 245, color: '#a27ad0' },
  { id: 'epilogue', name: 'Daybreak Provinces', actId: 'epilogue', x: 890, y: 445, color: '#86c49a' },
]);

const CHAPTER_TO_ACT = Object.freeze({
  prologue: 'act-i',
  'chapter-1': 'act-i',
  'chapter-2': 'act-ii',
  'chapter-3': 'act-iii',
  'chapter-4': 'act-iii',
  'chapter-5': 'act-iii',
  'chapter-6': 'act-iii',
  'chapter-7': 'act-iii',
  'chapter-8': 'act-iv',
  'chapter-9': 'act-v',
  epilogue: 'epilogue',
});

/** Exact cartographic coordinates on the 1000x600 Campaign Atlas for every one of the 48 maps. */
const MAP_ATLAS_METADATA = Object.freeze({
  // Act I — Hoshigawa & River of Names
  'hsh-river-lane': { regionId: 'hoshigawa', x: 64, y: 330, weather: 'rain', order: 1 },
  'hsh-census-square': { regionId: 'hoshigawa', x: 108, y: 356, weather: 'heavy-rain', order: 2 },
  'hsh-riverbank': { regionId: 'hoshigawa', x: 148, y: 382, weather: 'rain', order: 3 },
  'c1-shrine-archive': { regionId: 'hoshigawa', x: 122, y: 274, weather: 'indoor', order: 4 },
  'c1-ferry-landing': { regionId: 'hoshigawa', x: 168, y: 306, weather: 'rain', order: 5 },
  'c1-flooded-cedars': { regionId: 'hoshigawa', x: 196, y: 266, weather: 'heavy-rain', order: 6 },
  'c1-tax-storehouse': { regionId: 'hoshigawa', x: 224, y: 298, weather: 'indoor', order: 7 },

  // Act II — Takamine (9 maps)
  'tkm-rain-gate': { regionId: 'takamine', x: 215, y: 214, weather: 'heavy-rain', order: 8 },
  'tkm-cedar-service-path': { regionId: 'takamine', x: 245, y: 180, weather: 'heavy-rain', order: 9 },
  'fp1-wet-cedar-stage': { regionId: 'takamine', x: 268, y: 152, weather: 'heavy-rain', order: 10 },
  'tkm-abandoned-chapel': { regionId: 'takamine', x: 280, y: 212, weather: 'indoor', order: 11 },
  'tkm-bell-stair': { regionId: 'takamine', x: 308, y: 238, weather: 'indoor', order: 12 },
  'tkm-flooded-undercroft': { regionId: 'takamine', x: 334, y: 264, weather: 'rain', order: 13 },
  'fp1-flooded-archive-stage': { regionId: 'takamine', x: 354, y: 236, weather: 'rain', order: 14 },
  'tkm-bell-chamber': { regionId: 'takamine', x: 344, y: 298, weather: 'indoor', order: 15 },
  'tkm-cell-block': { regionId: 'takamine', x: 318, y: 342, weather: 'rain', order: 16 },

  // Act III — Salt Road: Sodegaura (Ch 3) & Nagi (Ch 4)
  'sdg-market-lane': { regionId: 'sodegaura', theater: 'salt', x: 376, y: 422, weather: 'rain', order: 17 },
  'sdg-customs-house': { regionId: 'sodegaura', theater: 'salt', x: 406, y: 454, weather: 'indoor', order: 18 },
  'sdg-rain-docks': { regionId: 'sodegaura', theater: 'salt', x: 444, y: 472, weather: 'heavy-rain', order: 19 },
  'sdg-salt-warehouse': { regionId: 'sodegaura', theater: 'salt', x: 484, y: 456, weather: 'indoor', order: 20 },

  'ngi-fishing-village': { regionId: 'nagi', theater: 'salt', x: 520, y: 492, weather: 'sea-fog', order: 21 },
  'ngi-tide-caves': { regionId: 'nagi', theater: 'salt', x: 562, y: 520, weather: 'sea-fog', order: 22 },
  'ngi-wrecked-carrack': { regionId: 'nagi', theater: 'salt', x: 600, y: 494, weather: 'sea-fog', order: 23 },
  'ngi-storm-reef': { regionId: 'nagi', theater: 'salt', x: 626, y: 456, weather: 'heavy-rain', order: 24 },

  // Act III — Ash Road: Kagura Pass (Ch 5)
  'kgr-requisition-town': { regionId: 'kagura', theater: 'ash', x: 398, y: 154, weather: 'ash', order: 25 },
  'kgr-ash-fields': { regionId: 'kagura', theater: 'ash', x: 448, y: 128, weather: 'ash', order: 26 },
  'kgr-prison-locks': { regionId: 'kagura', theater: 'ash', x: 498, y: 158, weather: 'embers', order: 27 },
  'kgr-archive-furnace': { regionId: 'kagura', theater: 'ash', x: 548, y: 132, weather: 'embers', order: 28 },

  // Act III — Paper Road: Kozui Print City (Ch 6)
  'kzu-printmaker-lane': { regionId: 'kozui', theater: 'paper', x: 430, y: 312, weather: 'rain', order: 29 },
  'kzu-public-tribunal': { regionId: 'kozui', theater: 'paper', x: 476, y: 286, weather: 'indoor', order: 30 },
  'kzu-archive-roof': { regionId: 'kozui', theater: 'paper', x: 516, y: 320, weather: 'heavy-rain', order: 31 },
  'kzu-canal-lock': { regionId: 'kozui', theater: 'paper', x: 560, y: 304, weather: 'rain', order: 32 },

  // Act III Convergence — Hushroad Emergency (Ch 7)
  'hsh-map-table': { regionId: 'hushroad', x: 616, y: 306, weather: 'indoor', order: 33 },
  'hsh-post-town': { regionId: 'hushroad', x: 646, y: 270, weather: 'rain', order: 34 },
  'hsh-prison-ferry': { regionId: 'hushroad', x: 676, y: 314, weather: 'heavy-rain', order: 35 },
  'hsh-bell-aqueduct': { regionId: 'hushroad', x: 702, y: 356, weather: 'heavy-rain', order: 36 },

  // Act IV — Route-Specific Homecomings & Black Gate (Ch 8)
  'c8-sodegaura-return': { regionId: 'homecoming', theater: 'salt', x: 734, y: 396, weather: 'rain', order: 37 },
  'c8-takamine-return': { regionId: 'homecoming', theater: 'ash', x: 734, y: 222, weather: 'ash', order: 38 },
  'c8-hoshigawa-return': { regionId: 'homecoming', theater: 'paper', x: 734, y: 308, weather: 'rain', order: 39 },
  'c8-black-gate': { regionId: 'homecoming', x: 794, y: 308, weather: 'embers', order: 40 },

  // Act V — Kurohana Living Castle (Ch 9)
  'krh-outer-archive': { regionId: 'kurohana', x: 844, y: 284, weather: 'ash', order: 41 },
  'krh-audience-hall': { regionId: 'kurohana', x: 882, y: 254, weather: 'indoor', order: 42 },
  'krh-blood-conservatory': { regionId: 'kurohana', x: 920, y: 224, weather: 'embers', order: 43 },
  'krh-bell-spine': { regionId: 'kurohana', x: 928, y: 170, weather: 'starlight', order: 44 },
  'krh-observatory': { regionId: 'kurohana', x: 874, y: 132, weather: 'starlight', order: 45 },

  // Epilogue — Daybreak Provinces
  'epi-hoshigawa-archive': { regionId: 'epilogue', x: 852, y: 420, weather: 'dawn', order: 46 },
  'epi-sodegaura-storehouse': { regionId: 'epilogue', x: 896, y: 462, weather: 'dawn', order: 47 },
  'epi-takamine-tower': { regionId: 'epilogue', x: 942, y: 418, weather: 'dawn', order: 48 },
});

function parseKey(key) {
  if (typeof key === 'string') {
    const [x, y] = key.split(',').map(Number);
    return { x, y };
  }
  if (key && typeof key === 'object') {
    if (key.at) return parseKey(key.at);
    return { x: Number(key.x), y: Number(key.y) };
  }
  return { x: 0, y: 0 };
}

function keyStr(x, y) {
  return `${x},${y}`;
}

/**
 * Normalize any authored level (`20x12` field or `12x7` battle box) into a
 * cohesive, richly walled `20x12` 2D top-down overworld tilemap while
 * preserving every canonical obstacle, terrain tag, spawn, exit, and
 * interactable with deterministic coordinate translation.
 */
function buildOverworldGeometry(level) {
  if (level.width === OVERWORLD_WIDTH && level.height === OVERWORLD_HEIGHT) {
    return {
      offsetX: 0,
      offsetY: 0,
      width: OVERWORLD_WIDTH,
      height: OVERWORLD_HEIGHT,
      blocked: [...(level.blocked ?? [])],
      terrain: (level.terrain ?? []).map((t) => ({ ...t })),
      hazards: (level.hazards ?? []).map((h) => ({ ...h, tiles: [...(h.tiles ?? [])] })),
      spawn: { ...level.spawn },
      exits: (level.exits ?? []).map((e) => ({ ...e })),
      interactables: (level.interactables ?? []).map((i) => ({ ...i })),
    };
  }

  // Expand 12x7 stages into full 20x12 top-down rooms with architectural border walls,
  // west approach foyer, and east/north exit vestibules so every map feels handcrafted.
  const dx = 4;
  const dy = 2;
  const blockedSet = new Set();

  // Outer perimeter architectural border (rows 0, 11 and cols 0, 19)
  for (let x = 0; x < OVERWORLD_WIDTH; x += 1) {
    blockedSet.add(keyStr(x, 0));
    blockedSet.add(keyStr(x, OVERWORLD_HEIGHT - 1));
  }
  for (let y = 0; y < OVERWORLD_HEIGHT; y += 1) {
    blockedSet.add(keyStr(0, y));
    blockedSet.add(keyStr(OVERWORLD_WIDTH - 1, y));
  }
  // Corner pillars & side alcoves framing the 12x7 central chamber
  for (const [cx, cy] of [
    [1, 1], [2, 1], [3, 1], [16, 1], [17, 1], [18, 1],
    [1, 10], [2, 10], [3, 10], [16, 10], [17, 10], [18, 10],
    [1, 2], [1, 3], [1, 8], [1, 9],
    [18, 2], [18, 3], [18, 8], [18, 9],
  ]) {
    blockedSet.add(keyStr(cx, cy));
  }

  // Translate authored inner obstacles
  for (const b of level.blocked ?? []) {
    const p = parseKey(b);
    blockedSet.add(keyStr(p.x + dx, p.y + dy));
  }

  const translatePos = (at) => {
    const p = parseKey(at);
    return keyStr(p.x + dx, p.y + dy);
  };

  const spawn = {
    ...level.spawn,
    x: (level.spawn?.x ?? 1) + dx,
    y: (level.spawn?.y ?? 3) + dy,
  };
  const exits = (level.exits ?? []).map((ex) => ({
    ...ex,
    at: translatePos(ex.at),
  }));
  const interactables = (level.interactables ?? []).map((it) => ({
    ...it,
    at: translatePos(it.at),
  }));
  const terrain = [
    ...(level.terrain ?? []).map((t) => ({ ...t, at: translatePos(t.at) })),
    // Warm dry-lantern sconces flanking west entrance and east exit vestibules
    { at: '2,5', tag: 'dry-lantern' },
    { at: '17,5', tag: 'dry-lantern' },
  ];
  const hazards = (level.hazards ?? []).map((h) => ({
    ...h,
    tiles: (h.tiles ?? []).map(translatePos),
  }));

  // Guarantee spawn, exits, and interactables remain unblocked
  blockedSet.delete(keyStr(spawn.x, spawn.y));
  for (const ex of exits) blockedSet.delete(ex.at);
  for (const it of interactables) blockedSet.delete(it.at);
  blockedSet.delete('2,5');
  blockedSet.delete('3,5');
  blockedSet.delete('16,5');
  blockedSet.delete('17,5');

  return {
    offsetX: dx,
    offsetY: dy,
    width: OVERWORLD_WIDTH,
    height: OVERWORLD_HEIGHT,
    blocked: [...blockedSet],
    terrain,
    hazards,
    spawn,
    exits,
    interactables,
  };
}

function computeReachableTiles(geom) {
  const blocked = new Set(geom.blocked);
  const impassableTerrain = new Set(
    geom.terrain
      .filter((t) => TERRAIN_TAGS[t.tag]?.passable === false)
      .map((t) => t.at),
  );
  const isOpen = (x, y) => x >= 0 && y >= 0 && x < geom.width && y < geom.height
    && !blocked.has(keyStr(x, y))
    && !impassableTerrain.has(keyStr(x, y));

  const start = { x: geom.spawn.x, y: geom.spawn.y };
  const visited = new Set([keyStr(start.x, start.y)]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    for (const [ddx, ddy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = cur.x + ddx;
      const ny = cur.y + ddy;
      const k = keyStr(nx, ny);
      if (!visited.has(k) && isOpen(nx, ny)) {
        visited.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return visited;
}

function nearestReachableTile(reachable, reserved, preferredX, preferredY) {
  let best = null;
  let bestScore = Infinity;
  for (const key of reachable) {
    if (reserved.has(key)) continue;
    const { x, y } = parseKey(key);
    const dist = Math.abs(x - preferredX) + Math.abs(y - preferredY);
    if (dist < bestScore) {
      bestScore = dist;
      best = { x, y, key };
    }
  }
  if (!best) {
    for (const key of reachable) {
      const { x, y } = parseKey(key);
      return { x, y, key };
    }
  }
  return best;
}

/** Authored roaming NPC casts placed across the 48 top-down maps. */
const AUTHORED_MAP_NPCS = Object.freeze({
  'hsh-river-lane': [
    { id: 'headman', name: 'Hoshigawa Headman', spriteSource: 'npc-v2', spriteId: 'headman', facing: 'south', pref: [7, 5] },
    { id: 'collector', name: 'Night Census Collector', spriteSource: 'npc-v2', spriteId: 'collector', facing: 'west', pref: [13, 5] },
    { id: 'kiku-neighbor', name: 'Mori Lane Neighbor', spriteSource: 'npc-v2', spriteId: 'resident', facing: 'east', pref: [4, 7] },
  ],
  'hsh-census-square': [
    { id: 'neighbor-witness', name: 'Hoshigawa Neighbor', spriteSource: 'npc-v2', spriteId: 'speaker', facing: 'east', pref: [6, 7] },
  ],
  'hsh-riverbank': [
    { id: 'aya-dawn', name: 'Aya Shinohara', spriteSource: 'party', spriteId: 'aya', facing: 'west', pref: [13, 5] },
    { id: 'escaped-family', name: 'Escaped Household', spriteSource: 'npc-v2', spriteId: 'resident', facing: 'south', pref: [10, 4] },
  ],
  'c1-shrine-archive': [
    { id: 'aya-desk', name: 'Aya Shinohara', spriteSource: 'party', spriteId: 'aya', facing: 'south', pref: [9, 4] },
    { id: 'kiku-visit', name: 'Kiku Nawa', spriteSource: 'party', spriteId: 'kiku', facing: 'west', pref: [14, 6] },
    { id: 'shrine-keeper', name: 'Archive Caretaker', spriteSource: 'npc-v2', spriteId: 'caretaker', facing: 'east', pref: [5, 4] },
  ],
  'c1-ferry-landing': [
    { id: 'dock-worker', name: 'Dock Worker', spriteSource: 'npc-v2', spriteId: 'dock-worker', facing: 'south', pref: [6, 5] },
    { id: 'ferry-captain', name: 'Ferry Captain', spriteSource: 'npc-v2', spriteId: 'ferry-captain', facing: 'west', pref: [12, 6] },
    { id: 'market-seller', name: 'Market Seller', spriteSource: 'npc-v2', spriteId: 'market-seller', facing: 'east', pref: [9, 8] },
  ],
  'c1-tax-storehouse': [
    { id: 'storehouse-clerk', name: 'Storehouse Copying Clerk', spriteSource: 'npc-v2', spriteId: 'clerk', facing: 'south', pref: [6, 6] },
  ],
  'tkm-rain-gate': [
    { id: 'aya-gate', name: 'Aya Shinohara', spriteSource: 'party', spriteId: 'aya', facing: 'north', pref: [6, 8] },
  ],
  'tkm-abandoned-chapel': [
    { id: 'nikola-arrival', name: 'Nikola Dražanić', spriteSource: 'party', spriteId: 'lise', facing: 'south', pref: [11, 5] },
    { id: 'prisoner-grate-west', name: 'West Cell Witness', spriteSource: 'npc-v2', spriteId: 'confined-person', facing: 'east', pref: [5, 5] },
    { id: 'prisoner-grate-east', name: 'East Cell Witness', spriteSource: 'npc-v2', spriteId: 'confined-person', facing: 'west', pref: [14, 5] },
  ],
  'tkm-cell-block': [
    { id: 'mateus-aftermath', name: 'Father Mateus Avelar', spriteSource: 'party', spriteId: 'mateus', facing: 'south', pref: [8, 5] },
    { id: 'freed-witness', name: 'Released Takamine Witness', spriteSource: 'npc-v2', spriteId: 'confined-person', facing: 'east', pref: [13, 6] },
  ],
  'sdg-market-lane': [
    { id: 'sayo-printer', name: 'Sayo of Sodegaura', spriteSource: 'npc-v2', spriteId: 'print-organizer', facing: 'south', pref: [9, 5] },
    { id: 'trade-broker', name: 'Sodegaura Trade Broker', spriteSource: 'npc-v2', spriteId: 'trade-broker', facing: 'west', pref: [14, 5] },
    { id: 'genta-checkpoint', name: 'Genta Mononobe', spriteSource: 'party', spriteId: 'genta', facing: 'east', pref: [5, 7] },
  ],
  'sdg-customs-house': [
    { id: 'clerk-desk', name: 'Port Customs Clerk', spriteSource: 'npc-v2', spriteId: 'port-clerk', facing: 'south', pref: [11, 5] },
  ],
  'ngi-fishing-village': [
    { id: 'kiku-remedy', name: 'Kiku Nawa', spriteSource: 'party', spriteId: 'kiku', facing: 'south', pref: [8, 5] },
    { id: 'fisher-elder', name: 'Nagi Net Mender', spriteSource: 'npc-v2', spriteId: 'net-mender', facing: 'west', pref: [13, 6] },
  ],
  'ngi-wrecked-carrack': [
    { id: 'nikola-journal', name: 'Nikola Dražanić', spriteSource: 'party', spriteId: 'lise', facing: 'south', pref: [9, 6] },
    { id: 'wreck-survivor', name: 'Shipwrecked Sailor', spriteSource: 'npc-v2', spriteId: 'ferry-captain', facing: 'east', pref: [13, 5] },
  ],
  'kgr-requisition-town': [
    { id: 'resident-kitchen', name: 'Kagura Resident', spriteSource: 'npc-v2', spriteId: 'resident', facing: 'south', pref: [8, 6] },
    { id: 'kagura-courier', name: 'Pass Runner', spriteSource: 'npc-v2', spriteId: 'courier', facing: 'west', pref: [14, 5] },
  ],
  'kgr-prison-locks': [
    { id: 'genta-choice', name: 'Genta Mononobe', spriteSource: 'party', spriteId: 'genta', facing: 'south', pref: [9, 6] },
  ],
  'kzu-printmaker-lane': [
    { id: 'sayo-kozui', name: 'Sayo of Sodegaura', spriteSource: 'npc-v2', spriteId: 'print-organizer', facing: 'south', pref: [8, 5] },
    { id: 'kozui-courier', name: 'Print Runner', spriteSource: 'npc-v2', spriteId: 'courier', facing: 'west', pref: [14, 6] },
  ],
  'kzu-canal-lock': [
    { id: 'courier-dispatch', name: 'Canal Boat Courier', spriteSource: 'npc-v2', spriteId: 'courier', facing: 'south', pref: [10, 5] },
    { id: 'canal-boatman', name: 'Night Skiff Captain', spriteSource: 'npc-v2', spriteId: 'ferry-captain', facing: 'west', pref: [15, 6] },
  ],
  'hsh-map-table': [
    { id: 'miyo-arrival', name: 'Miyo Senda', spriteSource: 'party', spriteId: 'miyo', facing: 'south', pref: [8, 5] },
    { id: 'network-elder', name: 'Bellless House Elder', spriteSource: 'npc-v2', spriteId: 'network-elder', facing: 'west', pref: [13, 5] },
  ],
  'hsh-post-town': [
    { id: 'former-retainer', name: 'Former Retainer', spriteSource: 'npc-v2', spriteId: 'former-retainer', facing: 'south', pref: [10, 5] },
    { id: 'post-master', name: 'Hushroad Post Keeper', spriteSource: 'npc-v2', spriteId: 'post-keeper', facing: 'east', pref: [6, 6] },
  ],
  'c8-hoshigawa-return': [
    { id: 'network-elder', name: 'Bellless House Elder', spriteSource: 'npc-v2', spriteId: 'network-elder', facing: 'south', pref: [10, 5] },
    { id: 'archive-runner', name: 'Archive Runner', spriteSource: 'npc-v2', spriteId: 'courier', facing: 'west', pref: [14, 6] },
  ],
  'c8-sodegaura-return': [
    { id: 'sayo-boats', name: 'Sayo of Sodegaura', spriteSource: 'npc-v2', spriteId: 'print-organizer', facing: 'south', pref: [10, 5] },
    { id: 'evac-boatman', name: 'Evacuation Captain', spriteSource: 'npc-v2', spriteId: 'ferry-captain', facing: 'west', pref: [14, 6] },
  ],
  'c8-takamine-return': [
    { id: 'kiku-tents', name: 'Kiku Nawa', spriteSource: 'party', spriteId: 'kiku', facing: 'south', pref: [10, 5] },
    { id: 'stood-down-guard', name: 'Released Retainer', spriteSource: 'npc-v2', spriteId: 'former-retainer', facing: 'west', pref: [14, 6] },
  ],
  'krh-audience-hall': [
    { id: 'witness-circle', name: 'Living Witness', spriteSource: 'npc-v2', spriteId: 'interviewee', facing: 'east', pref: [6, 6] },
    { id: 'ujiro-custody', name: 'Magistrate Ujiro Arata', spriteSource: 'boss', spriteId: 'ujiro', facing: 'south', pref: [11, 4] },
  ],
  'krh-blood-conservatory': [
    { id: 'miyo-refusal', name: 'Miyo Senda', spriteSource: 'party', spriteId: 'miyo', facing: 'south', pref: [5, 6] },
  ],
  'epi-hoshigawa-archive': [
    { id: 'aya-epilogue', name: 'Aya Shinohara', spriteSource: 'party', spriteId: 'aya', facing: 'south', pref: [9, 5] },
    { id: 'archive-speaker', name: 'Hoshigawa Witness', spriteSource: 'npc-v2', spriteId: 'speaker', facing: 'west', pref: [13, 6] },
  ],
  'epi-sodegaura-storehouse': [
    { id: 'genta-epilogue', name: 'Genta Mononobe', spriteSource: 'party', spriteId: 'genta', facing: 'south', pref: [9, 5] },
    { id: 'dock-helper', name: 'Harbor Stevedore', spriteSource: 'npc-v2', spriteId: 'dock-worker', facing: 'west', pref: [14, 6] },
  ],
  'epi-takamine-tower': [
    { id: 'ren-epilogue', name: 'Ren Ishikawa', spriteSource: 'party', spriteId: 'ren', facing: 'south', pref: [9, 5] },
    { id: 'caretaker-tower', name: 'Tower Caretaker', spriteSource: 'npc-v2', spriteId: 'caretaker', facing: 'west', pref: [13, 5] },
  ],
});

/** Choose the highest-craft top-down pixel sprite source for any encounter's lead enemy/boss. */
function resolveCombatSpawnSprite(encounter) {
  const lead = encounter.enemies?.[0];
  const leadId = lead?.id ?? '';
  if (leadId === 'mateus') {
    return { spriteSource: 'party', spriteId: 'mateus', isBoss: true };
  }
  if (hasBossFieldSprite(leadId)) {
    return { spriteSource: 'boss', spriteId: leadId, isBoss: true };
  }
  if (encounter.id === 'c3-dock-patrol' || encounter.id === 'c6-masked-clerks') {
    return { spriteSource: 'boss', spriteId: 'lady-enma', isBoss: true };
  }
  if (encounter.id === 'epilogue-memorial-walk') {
    return { spriteSource: 'npc-v2', spriteId: 'caretaker', isBoss: false };
  }
  return {
    spriteSource: 'enemy',
    spriteId: leadId || 'cinder-hound',
    isBoss: isBossEncounter(encounter.id),
  };
}

/**
 * Determine which map owns each of the 23 encounters for roaming-to-side-scrolling
 * spawn triggers. Guarantees 23/23 encounters are physically placed and triggerable!
 */
const ENCOUNTER_ROAMING_MAP_OVERRIDE = Object.freeze({
  'fp1-cedar-path': 'tkm-cedar-service-path',
  'fp1-flooded-archive': 'tkm-flooded-undercroft',
});

// Index beats and Storyworld clusters by mapId
const BEATS_BY_MAP = new Map();
const BEAT_BY_ID = new Map();
for (const chapter of CAMPAIGN.chapters) {
  for (const beat of chapter.beats) {
    BEAT_BY_ID.set(beat.id, { ...beat, chapterId: chapter.id });
    if (beat.mapId) {
      if (!BEATS_BY_MAP.has(beat.mapId)) BEATS_BY_MAP.set(beat.mapId, []);
      BEATS_BY_MAP.get(beat.mapId).push(beat.id);
    }
  }
}

const STORYWORLD_BY_MAP = new Map();
for (const cluster of STORYWORLD_CLUSTERS) {
  const beat = BEAT_BY_ID.get(cluster.anchorBeatId);
  const mapId = cluster.id === 'sw3-sayos-warehouse-conditions'
    ? 'sdg-market-lane'
    : (beat?.mapId ?? 'hsh-map-table');
  if (!STORYWORLD_BY_MAP.has(mapId)) STORYWORLD_BY_MAP.set(mapId, []);
  STORYWORLD_BY_MAP.get(mapId).push(cluster);
}

const ENCOUNTERS_BY_MAP = new Map();
for (const encounter of ENCOUNTERS) {
  const targetMapId = ENCOUNTER_ROAMING_MAP_OVERRIDE[encounter.id] ?? encounter.levelId;
  if (!ENCOUNTERS_BY_MAP.has(targetMapId)) ENCOUNTERS_BY_MAP.set(targetMapId, []);
  ENCOUNTERS_BY_MAP.get(targetMapId).push(encounter);
  // Also allow triggering FP-1 encounters inside their dedicated stage maps if visited directly
  if (ENCOUNTER_ROAMING_MAP_OVERRIDE[encounter.id] && encounter.levelId !== targetMapId) {
    if (!ENCOUNTERS_BY_MAP.has(encounter.levelId)) ENCOUNTERS_BY_MAP.set(encounter.levelId, []);
    ENCOUNTERS_BY_MAP.get(encounter.levelId).push(encounter);
  }
}

/** Build all 48 enriched 2D top-down maps with guaranteed reachable entity placement. */
const BUILT_MAPS = LEVELS.map((level) => {
  const meta = MAP_ATLAS_METADATA[level.id] ?? {
    regionId: 'hoshigawa',
    x: 100,
    y: 300,
    weather: 'rain',
    order: 99,
  };
  const geom = buildOverworldGeometry(level);
  const reachable = computeReachableTiles(geom);
  const reserved = new Set([
    keyStr(geom.spawn.x, geom.spawn.y),
    ...geom.exits.map((e) => e.at),
    ...geom.interactables.map((i) => i.at),
  ]);

  // 1. Place authored NPCs on guaranteed open reachable tiles
  const authoredNpcs = AUTHORED_MAP_NPCS[level.id] ?? [];
  const npcs = authoredNpcs.map((npc) => {
    const slot = nearestReachableTile(reachable, reserved, npc.pref[0], npc.pref[1]);
    reserved.add(slot.key);
    return {
      id: npc.id,
      name: npc.name,
      spriteSource: npc.spriteSource,
      spriteId: npc.spriteId,
      facing: npc.facing ?? 'south',
      at: slot.key,
      x: slot.x,
      y: slot.y,
      dialogueKey: `${level.id}:${npc.id}`,
    };
  });

  // Also ensure any level interactable with explicit `fieldCharacter` that wasn't already placed is represented
  for (const it of geom.interactables) {
    if (!it.fieldCharacter) continue;
    if (npcs.some((n) => n.id === it.id)) continue;
    const p = parseKey(it.at);
    const spriteSource = it.fieldCharacter.kind === 'party' ? 'party' : 'npc-v2';
    const spriteId = it.fieldCharacter.kind === 'party' ? it.fieldCharacter.memberId : it.fieldCharacter.role;
    npcs.push({
      id: it.id,
      name: it.id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '),
      spriteSource,
      spriteId,
      facing: it.fieldCharacter.facing ?? 'south',
      at: it.at,
      x: p.x,
      y: p.y,
      dialogueKey: `${level.id}:${it.id}`,
      linkedInteractableId: it.id,
    });
  }

  // 2. Place roaming enemy patrols & boss guardians for every encounter on this map
  const mapEncounters = ENCOUNTERS_BY_MAP.get(level.id) ?? [];
  const combatSpawns = mapEncounters.map((enc, idx) => {
    const sprite = resolveCombatSpawnSprite(enc);
    const prefX = idx === 0 ? 12 : 14;
    const prefY = idx === 0 ? 5 : 7;
    const slot = nearestReachableTile(reachable, reserved, prefX, prefY);
    reserved.add(slot.key);
    // Find up to 2 adjacent open patrol waypoints for non-boss enemies
    const patrol = [slot.key];
    if (!sprite.isBoss && enc.id !== 'epilogue-memorial-walk') {
      for (const [pdx, pdy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const nk = keyStr(slot.x + pdx, slot.y + pdy);
        if (reachable.has(nk) && !reserved.has(nk)) {
          patrol.push(nk);
          break;
        }
      }
    }
    const relatedBefore = STORYWORLD_CLUSTERS.find(
      (c) => c.sequenceRole === 'before-boss-decision' && c.relatedEncounterIds.includes(enc.id),
    );
    const relatedAfter = STORYWORLD_CLUSTERS.find(
      (c) => c.sequenceRole === 'after-boss-consequence' && c.relatedEncounterIds.includes(enc.id),
    );
    return {
      id: `spawn-${enc.id}`,
      encounterId: enc.id,
      name: enc.name,
      objective: enc.objective,
      isBoss: sprite.isBoss,
      nonCombat: enc.id === 'epilogue-memorial-walk',
      spriteSource: sprite.spriteSource,
      spriteId: sprite.spriteId,
      facing: 'west',
      at: slot.key,
      x: slot.x,
      y: slot.y,
      patrol,
      aggroRadius: 1,
      storyworldBeforeId: relatedBefore?.id ?? null,
      storyworldAfterId: relatedAfter?.id ?? null,
    };
  });

  // 3. Place Storyworld Decision Council / Chronicle Shrines on anchor maps
  const clustersHere = STORYWORLD_BY_MAP.get(level.id) ?? [];
  const storyworldAnchors = clustersHere.map((cluster, idx) => {
    const slot = nearestReachableTile(reachable, reserved, 9 + idx * 2, 4);
    reserved.add(slot.key);
    return {
      clusterId: cluster.id,
      title: cluster.entry.title,
      anchorBeatId: cluster.anchorBeatId,
      placement: cluster.placement,
      sequenceRole: cluster.sequenceRole,
      relatedEncounterIds: [...cluster.relatedEncounterIds],
      at: slot.key,
      x: slot.x,
      y: slot.y,
    };
  });

  // 4. Derive warm lantern glow points from terrain & interactables
  const lanterns = [
    ...geom.terrain.filter((t) => t.tag === 'dry-lantern' || t.tag === 'furnace-grate').map((t) => t.at),
    ...geom.interactables
      .filter((i) => /lantern|brazier|relay/u.test(i.id))
      .map((i) => i.at),
  ];

  const actId = CHAPTER_TO_ACT[level.chapterId] ?? 'act-i';
  const chapter = CAMPAIGN.chapters.find((c) => c.id === level.chapterId);

  return deepFreeze({
    id: level.id,
    name: level.name,
    chapterId: level.chapterId,
    chapterTitle: chapter?.title ?? level.chapterId,
    actId,
    regionId: meta.regionId,
    routeTheater: meta.theater ?? null,
    atlasOrder: meta.order,
    atlasPos: { x: meta.x, y: meta.y },
    originalKind: level.kind,
    originalSize: { width: level.width, height: level.height },
    width: geom.width,
    height: geom.height,
    offsetX: geom.offsetX,
    offsetY: geom.offsetY,
    spacePx: 16,
    blocked: geom.blocked,
    terrain: geom.terrain,
    hazards: geom.hazards,
    spawn: geom.spawn,
    exits: geom.exits,
    interactables: geom.interactables,
    palette: level.palette,
    tilesetThemeId: resolveWorldThemeForLevel(level),
    weather: meta.weather,
    lanterns: [...new Set(lanterns)],
    objective: level.objective,
    lesson: level.lesson,
    party: chapter?.party ?? ['ren'],
    beatIds: BEATS_BY_MAP.get(level.id) ?? [],
    npcs,
    combatSpawns,
    storyworldAnchors,
  });
});

export const CAMPAIGN_ATLAS_MAPS = deepFreeze(
  [...BUILT_MAPS].sort((a, b) => a.atlasOrder - b.atlasOrder),
);

const ATLAS_MAP_BY_ID = new Map(CAMPAIGN_ATLAS_MAPS.map((m) => [m.id, m]));

/**
 * Complete directed Campaign Atlas edge list combining:
 * - Every authored level exit (`sequential` or `branch-local`), AND
 * - Explicit Storyworld macro-branch transitions (Act III War Table -> Salt/Ash/Paper,
 *   regional convergence -> Hushroad, Act IV Route-Specific Homecoming branches,
 *   and Act V Observatory -> Outer Archive -> Epilogue return flow).
 */
function buildAtlasEdges() {
  const edges = [];
  const seen = new Set();
  const add = (from, to, kind, label, condition = null, theater = null) => {
    if (!ATLAS_MAP_BY_ID.has(from) || !ATLAS_MAP_BY_ID.has(to)) return;
    const key = `${from}->${to}:${kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ from, to, kind, label, condition, theater });
  };

  // 1. All physical exits authored on the 48 maps
  for (const map of CAMPAIGN_ATLAS_MAPS) {
    for (const exit of map.exits) {
      const dest = ATLAS_MAP_BY_ID.get(exit.destinationLevelId);
      const isReturn = map.id === 'krh-observatory' && exit.destinationLevelId === 'krh-outer-archive';
      const isBranch = map.exits.length > 1;
      add(
        map.id,
        exit.destinationLevelId,
        isReturn ? 'return' : isBranch ? 'branch-local' : 'sequential',
        exit.id.replace(/-/g, ' '),
        exit.condition ?? null,
        dest?.routeTheater ?? map.routeTheater ?? null,
      );
    }
  }

  // 2. Act I -> Act II transition (`c1-tax-storehouse` -> `c1-ferry-landing` -> `tkm-rain-gate`)
  add('c1-ferry-landing', 'tkm-rain-gate', 'sequential', 'Ascend to Takamine', 'boss-resolved');

  // 3. Act III Three-Road War Branching from Bellless House War Table (`sdg-market-lane` & `hsh-map-table`)
  add('tkm-cell-block', 'sdg-market-lane', 'branch-salt', 'Salt Road: Sodegaura Port', 'act3_salt_priority', 'salt');
  add('tkm-cell-block', 'kgr-requisition-town', 'branch-ash', 'Ash Road: Kagura Pass', 'act3_ash_priority', 'ash');
  add('tkm-cell-block', 'kzu-printmaker-lane', 'branch-paper', 'Paper Road: Kozui City', 'act3_paper_priority', 'paper');

  // Regional theater links along the 3 Act III schedules
  add('sdg-salt-warehouse', 'ngi-fishing-village', 'branch-salt', 'Sail to Nagi Fog Coast', 'kaji-disarmed-and-witnesses-safe', 'salt');
  add('ngi-storm-reef', 'kgr-requisition-town', 'branch-salt', 'Salt -> Kagura Furnace', 'widow-names-returned', 'salt');
  add('kgr-archive-furnace', 'kzu-printmaker-lane', 'branch-ash', 'Ash -> Kozui Print War', 'furnace-route-open', 'ash');
  add('kzu-canal-lock', 'sdg-market-lane', 'branch-ash', 'Ash -> Sodegaura Lanterns', 'three-bundles-departed', 'ash');
  add('kzu-canal-lock', 'ngi-fishing-village', 'branch-paper', 'Paper -> Nagi Sea Ledger', 'three-bundles-departed', 'paper');

  // Convergence into Hushroad Emergency (`hsh-map-table`)
  add('kgr-archive-furnace', 'hsh-map-table', 'sequential', 'Converge at Hushroad', 'furnace-route-open');
  add('sdg-salt-warehouse', 'hsh-map-table', 'sequential', 'Converge at Hushroad', 'kaji-disarmed-and-witnesses-safe');
  add('ngi-storm-reef', 'hsh-map-table', 'sequential', 'Converge at Hushroad', 'widow-names-returned');

  // 4. Act IV Route-Specific Homecomings from Hushroad (`hsh-bell-aqueduct`)
  add('hsh-bell-aqueduct', 'c8-sodegaura-return', 'branch-salt', 'Salt Homecoming: Tidal Causeway', 'act3_salt_priority', 'salt');
  add('hsh-bell-aqueduct', 'c8-takamine-return', 'branch-ash', 'Ash Homecoming: Bellless Stair', 'act3_ash_priority', 'ash');
  add('hsh-bell-aqueduct', 'c8-hoshigawa-return', 'branch-paper', 'Paper Homecoming: Distributed Relay', 'act3_paper_priority', 'paper');

  // 5. Epilogue regional route
  add('epi-hoshigawa-archive', 'epi-sodegaura-storehouse', 'sequential', 'Deliver harbor medical crates', 'testimony-table-opened');

  return deepFreeze(edges);
}

export const CAMPAIGN_ATLAS_EDGES = buildAtlasEdges();

export function getAtlasMap(mapId) {
  return ATLAS_MAP_BY_ID.get(mapId) ?? null;
}

export function getAtlasMapsForAct(actId) {
  return CAMPAIGN_ATLAS_MAPS.filter((m) => m.actId === actId);
}

export function getAtlasEdgesFrom(mapId) {
  return CAMPAIGN_ATLAS_EDGES.filter((e) => e.from === mapId);
}

export function getAtlasEdgesTo(mapId) {
  return CAMPAIGN_ATLAS_EDGES.filter((e) => e.to === mapId);
}

/**
 * Project live Storyworld state onto the 5 Master Plan causal strands +
 * active Act III route theater + Lady Enma fate + Act V ending readiness.
 */
export function getStoryworldDynamicsSummary(storyworldState) {
  const projection = deriveStoryworldProjection(storyworldState);
  const activeTheater = getStoryworldRouteTheater(storyworldState);
  const schedule = CAMPAIGN_ROUTE_SCHEDULES[activeTheater ?? 'canonical'];

  const pct = (v) => Math.round(Math.max(0, Math.min(1, Number(v ?? 0))) * 100);
  const enmaFate = (projection.enma_defected ?? 0) > 0
    ? 'Revocable Compact (Defected under witness)'
    : (projection.enma_in_custody ?? 0) > 0
      ? 'Rotating Custody (Verified testimony)'
      : (projection.enma_dead ?? 0) > 0
        ? 'Slain at Black Gate (Living ciphers lost)'
        : 'Undecided (Awaiting Black Gate hearing)';

  return deepFreeze({
    activeTheater,
    activeTheaterLabel: activeTheater ? ACT_ROUTE_THEATERS[activeTheater].label : 'Unchosen (War Table ahead)',
    selectedOperationIds: schedule.selectedOperationIds,
    omittedOperationId: schedule.omittedOperationId,
    approachMapId: schedule.approachMapId,
    completedClusterIds: (storyworldState?.records ?? [])
      .filter((r) => r.phase === 'complete')
      .map((r) => r.clusterId),
    enmaFate,
    strands: [
      {
        id: 'legitimacy',
        label: 'Evidence & Public Legitimacy',
        metrics: [
          { label: 'Proof Integrity', value: pct(projection.proof_integrity) },
          { label: 'Bell Intelligence', value: pct(projection.bell_intelligence) },
          { label: 'Succession Readiness', value: pct(projection.succession_readiness) },
        ],
      },
      {
        id: 'consent',
        label: 'Consent & Evacuation Logistics',
        metrics: [
          { label: 'Network Consent', value: pct(projection.network_consent) },
          { label: 'Witness Safety', value: pct(projection.witness_safety) },
          { label: 'Evacuation Capacity', value: pct(projection.evacuation_capacity) },
        ],
      },
      {
        id: 'accountability',
        label: 'Accountability & Garrison Stand-Down',
        metrics: [
          { label: 'Mateus Accountability', value: pct(projection.mateus_accountability) },
          { label: 'Oni Supply Disruption', value: pct(projection.oni_supply_disruption) },
          { label: 'Garrison Defection', value: pct(projection.garrison_defection) },
        ],
      },
      {
        id: 'regional',
        label: 'Three-Road Commitments',
        metrics: [
          { label: 'Salt Road', value: pct(projection.salt_commitment) },
          { label: 'Ash Road', value: pct(projection.ash_commitment) },
          { label: 'Paper Road', value: pct(projection.paper_commitment) },
        ],
      },
      {
        id: 'kurozane',
        label: 'Kurozane Sovereign Psychology',
        metrics: [
          { label: 'Pride', value: pct(projection.kurozane_pride) },
          { label: 'Indispensability Claim', value: pct(projection.kurozane_indispensability) },
          { label: 'Guilt Pressure', value: pct(projection.kurozane_guilt_pressure) },
        ],
      },
    ],
    projection,
  });
}

export const CAMPAIGN_ATLAS_SUMMARY = deepFreeze({
  actCount: CAMPAIGN_ATLAS_ACTS.length,
  regionCount: CAMPAIGN_ATLAS_REGIONS.length,
  mapCount: CAMPAIGN_ATLAS_MAPS.length,
  edgeCount: CAMPAIGN_ATLAS_EDGES.length,
  encounterSpawnCount: new Set(
    CAMPAIGN_ATLAS_MAPS.flatMap((m) => m.combatSpawns.map((s) => s.encounterId)),
  ).size,
  storyworldClusterCount: new Set(
    CAMPAIGN_ATLAS_MAPS.flatMap((m) => m.storyworldAnchors.map((a) => a.clusterId)),
  ).size,
  totalPlacedNpcs: CAMPAIGN_ATLAS_MAPS.reduce((sum, m) => sum + m.npcs.length, 0),
});
