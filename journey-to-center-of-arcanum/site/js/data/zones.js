// Journey to the Center of Arcanum — Five Hand-Crafted Isometric Subterranean Zones
// Tile codes:
//   0 = cobble/stone walkable (zone primary ground)
//   1 = solid cavern rock / wall (impassable, tall cliff)
//   2 = secondary floor (moss / brass grate / sand / obsidian inlay — walkable)
//   3 = subterranean water / chasm (impassable, animated reflections)
//   4 = rail track / bridge / walkway (walkable)
//   5 = glowing crystal / mushroom / harmonic tile (walkable radiant pad)

function buildGrid(w, h, fill = 1) {
  return Array.from({ length: h }, () => Array(w).fill(fill));
}

function carveRect(grid, x0, y0, x1, y1, val = 0) {
  for (let y = Math.max(1, y0); y <= Math.min(grid.length - 2, y1); y++) {
    for (let x = Math.max(1, x0); x <= Math.min(grid[0].length - 2, x1); x++) {
      grid[y][x] = val;
    }
  }
}

function carveDisc(grid, cx, cy, r, val = 0) {
  const r2 = r * r;
  for (let y = 1; y < grid.length - 1; y++) {
    for (let x = 1; x < grid[0].length - 1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) grid[y][x] = val;
    }
  }
}

function buildTarantOutpost() {
  const W = 26, H = 26;
  const tiles = buildGrid(W, H, 1);
  // Main gaslamp rail plaza
  carveRect(tiles, 3, 3, 15, 13, 0);
  // Southern workshop yard
  carveRect(tiles, 4, 14, 13, 22, 0);
  // Eastern tunnel leading to the Bore-Lift & Kite infestation
  carveRect(tiles, 15, 7, 23, 12, 0);
  carveRect(tiles, 17, 12, 23, 22, 2);
  // Brass rail tracks running into the Borehole Lift
  for (let x = 4; x <= 21; x++) tiles[9][x] = 4;
  // Steam drainage canal (decorative water trench with bridge)
  carveRect(tiles, 15, 13, 16, 21, 3);
  tiles[16][15] = 4; tiles[16][16] = 4;
  tiles[17][15] = 4; tiles[17][16] = 4;
  // Bore-Lift platform
  carveRect(tiles, 19, 17, 22, 20, 5);
  // Workshop brass inlays
  carveRect(tiles, 5, 16, 9, 19, 2);

  return {
    id: 'tarant_outpost',
    name: 'Tarant Borehole Outpost',
    subtitle: 'Depth 0.2 Miles — Subterranean Steam-Railhead',
    depthIndex: 0,
    banner: 'biome_outpost',
    palette: {
      groundTex: 'cobble',
      altTex: 'foundry',
      ambient: 'rgba(18, 13, 10, 0.34)',
      fogColor: '#120d0a',
      wallTop: '#3e332c',
      wallLeft: '#261e19',
      wallRight: '#1a1410',
      waterA: '#1d3438',
      waterB: '#2d575a',
      railColor: '#c99748',
      glowTint: '#ffbe61'
    },
    width: W,
    height: H,
    tiles,
    spawn: { x: 6.5, y: 8.5 },
    entryFromNext: { x: 18.5, y: 18.5 },
    lights: [
      { x: 6, y: 6, r: 5.5, color: 'rgba(255, 186, 90, 0.34)' },
      { x: 12, y: 7, r: 5.5, color: 'rgba(255, 178, 82, 0.32)' },
      { x: 7, y: 17, r: 5.2, color: 'rgba(255, 160, 74, 0.32)' },
      { x: 20.5, y: 18.5, r: 6.2, color: 'rgba(94, 234, 212, 0.30)' },
      { x: 20, y: 9.5, r: 4.8, color: 'rgba(255, 165, 70, 0.28)' }
    ],
    props: [
      { kind: 'gaslamp', x: 5.2, y: 5.2 },
      { kind: 'gaslamp', x: 12.2, y: 5.2 },
      { kind: 'gaslamp', x: 5.2, y: 12.2 },
      { kind: 'gaslamp', x: 18.2, y: 7.4 },
      { kind: 'gaslamp', x: 18.2, y: 16.4 },
      { kind: 'steam_boiler', x: 4.2, y: 16.2 },
      { kind: 'workbench', x: 7.5, y: 17.5, interactive: 'workbench', label: 'Brass Crafting Bench' },
      { kind: 'crates', x: 10.5, y: 4.2 },
      { kind: 'crates', x: 13.5, y: 11.5 },
      { kind: 'signpost', x: 9.5, y: 9.8, interactive: 'plaque_outpost', label: '1935 Pneumatic Telegraph & Charter Board' },
      { kind: 'airship_dock', x: 8.5, y: 3.4, interactive: 'airship_mooring', label: 'Vendigrothian Airship Berth — V.A.S. Concord (Frontier Route)' },
      { kind: 'bore_lift', x: 20.5, y: 18.5, interactive: 'portal_down', targetZone: 'mycelial_caverns', label: 'Steam Bore-Lift → Mycelial Caverns (2.4 mi)' }
    ],
    containers: [
      {
        id: 'outpost_supply_crate', x: 11.5, y: 18.5, name: 'Locked Expedition Footlocker',
        locked: true, lockDc: 9,
        items: ['fine_hilt', 'pure_ore', 'healing_salve', 'bullets'], gold: 65
      },
      {
        id: 'outpost_tunnel_cache', x: 22.0, y: 14.5, name: 'Overturned Rail-Cart',
        locked: false,
        items: ['kadura_stem', 'ginka_root', 'fuel', 'rag'], gold: 40
      }
    ],
    npcs: [
      {
        id: 'samantha_payne', name: 'Lady Samantha Payne', title: 'Expedition Patron',
        portrait: 'npc_samantha', dialogueId: 'samantha_payne', x: 8.5, y: 6.5,
        sprite: { coat: '#4e223d', trim: '#e0b862', skin: '#edd0b8', hair: '#5a301e', hat: 'bonnet', height: 0.98 }
      },
      {
        id: 'aldous_npc', name: 'Brother Aldous', title: 'Panarii Scholar',
        portrait: 'npc_aldous', dialogueId: 'brother_aldous', x: 11.8, y: 10.6,
        recruitable: 'aldous',
        sprite: { coat: '#3c312a', trim: '#7fd1c7', skin: '#e0b796', hair: '#4a3321', hat: 'hood', height: 1.0 }
      },
      {
        id: 'barnaby_merchant', name: 'Barnaby Cogswell', title: 'Steam-Porter Quartermaster',
        portrait: 'hero_gnome', dialogueId: 'barnaby_merchant', x: 6.0, y: 15.6,
        isMerchant: true,
        sprite: { coat: '#5a2230', trim: '#deb65c', skin: '#e5be9d', hair: '#a99a8b', hat: 'spectacles', height: 0.8 }
      },
      {
        id: 'constable_garrick', name: 'Constable Garrick', title: 'Tarant Rail Guard',
        portrait: 'hero_human', dialogueId: 'constable_garrick', x: 14.2, y: 8.8,
        sprite: { coat: '#27364c', trim: '#c9a050', skin: '#d9ae8c', hair: '#4a3a2d', hat: 'helmet', height: 1.02 }
      }
    ],
    enemies: [
      { uid: 'outpost_kite_1', template: 'kite_scavenger', x: 19.5, y: 9.2 },
      { uid: 'outpost_kite_2', template: 'kite_scavenger', x: 21.2, y: 10.6 },
      { uid: 'outpost_mite_1', template: 'steam_mite', x: 20.4, y: 15.2 }
    ]
  };
}

function buildMycelialCaverns() {
  const W = 28, H = 28;
  const tiles = buildGrid(W, H, 1);
  // Arrival landing
  carveDisc(tiles, 6, 6, 4.2, 0);
  // Glowing subterranean river splitting the cavern
  carveRect(tiles, 12, 2, 15, 25, 3);
  // Northern bridge (Elven Silver-Seer glade)
  carveRect(tiles, 11, 7, 16, 9, 4);
  // Southern bridge (Dwarven railhead)
  carveRect(tiles, 11, 18, 16, 20, 4);
  // Western Dwarven mining camp
  carveDisc(tiles, 7, 19, 4.6, 2);
  carveRect(tiles, 5, 9, 8, 16, 0);
  // Eastern Elven Silver-Seer Sanctuary
  carveDisc(tiles, 21, 8, 4.8, 2);
  // Southeastern Spore-Grove & Descent Shaft
  carveDisc(tiles, 21, 20, 5.2, 0);
  carveRect(tiles, 19, 12, 22, 17, 0);
  carveRect(tiles, 21, 21, 24, 24, 5);
  // Bioluminescent spore pads
  tiles[8][21] = 5; tiles[19][7] = 5; tiles[6][6] = 4;

  return {
    id: 'mycelial_caverns',
    name: 'Bioluminescent Mycelial Caverns',
    subtitle: 'Depth 2.4 Miles — Sporelight Grotto & Mineral River',
    depthIndex: 1,
    banner: 'biome_mycelium',
    palette: {
      groundTex: 'mycelium',
      altTex: 'cobble',
      ambient: 'rgba(6, 22, 28, 0.36)',
      fogColor: '#07171d',
      wallTop: '#1c3b44',
      wallLeft: '#11252b',
      wallRight: '#0b181c',
      waterA: '#0d4754',
      waterB: '#2ae3d4',
      railColor: '#7eb7b0',
      glowTint: '#48f0dc'
    },
    width: W,
    height: H,
    tiles,
    spawn: { x: 6.0, y: 6.5 },
    entryFromNext: { x: 20.5, y: 20.5 },
    lights: [
      { x: 6, y: 6, r: 5.5, color: 'rgba(255, 194, 102, 0.30)' },
      { x: 7, y: 19, r: 6.0, color: 'rgba(255, 170, 74, 0.34)' },
      { x: 21, y: 8, r: 6.8, color: 'rgba(72, 240, 220, 0.34)' },
      { x: 22, y: 22, r: 6.5, color: 'rgba(84, 232, 255, 0.32)' },
      { x: 13.5, y: 13.5, r: 6.0, color: 'rgba(56, 224, 200, 0.28)' }
    ],
    props: [
      { kind: 'bore_lift', x: 5.0, y: 4.8, interactive: 'portal_up', targetZone: 'tarant_outpost', label: 'Ascend Bore-Lift → Tarant Outpost (0.2 mi)' },
      { kind: 'giant_mushroom', x: 9.2, y: 5.2, tint: '#3ce8d8' },
      { kind: 'giant_mushroom', x: 4.2, y: 11.4, tint: '#f2b84b' },
      { kind: 'giant_mushroom', x: 18.2, y: 5.6, tint: '#46f0c8' },
      { kind: 'giant_mushroom', x: 24.0, y: 10.2, tint: '#6ee7ff' },
      { kind: 'giant_mushroom', x: 18.5, y: 22.8, tint: '#3ce8d8' },
      { kind: 'crystal_cluster', x: 23.2, y: 6.0 },
      { kind: 'crystal_cluster', x: 10.2, y: 21.8 },
      { kind: 'steam_boiler', x: 4.5, y: 18.2 },
      { kind: 'gaslamp', x: 9.4, y: 17.5 },
      { kind: 'signpost', x: 8.6, y: 8.2, interactive: 'plaque_mycelium', label: "Payne's Brass Mile-Marker #4" },
      { kind: 'bore_lift', x: 22.5, y: 22.5, interactive: 'portal_down', targetZone: 'vendigroth_foundry', label: 'Borehole Chasm Descent → Vendigroth Foundry (5.8 mi)' }
    ],
    containers: [
      {
        id: 'mycelium_payne_satchel', x: 18.0, y: 14.5, name: "Payne's Abandoned Field Case",
        locked: false,
        items: ['payne_journal_1', 'revolver_parts', 'small_spring', 'healing_salve'], gold: 90
      },
      {
        id: 'mycelium_elven_coffer', x: 23.8, y: 8.5, name: 'Silver-Seer Herb Coffer',
        locked: true, lockDc: 10,
        items: ['elven_chainmail', 'kadura_stem', 'ginka_root', 'fatigue_restorer'], gold: 80
      }
    ],
    npcs: [
      {
        id: 'thorek_npc', name: 'Foreman Thorek Ironvein', title: 'Black Mountain Deep-Miner',
        portrait: 'npc_thorek', dialogueId: 'foreman_thorek', x: 7.2, y: 19.2,
        recruitable: 'thorek',
        sprite: { coat: '#4f3828', trim: '#e0a448', skin: '#d8ab88', hair: '#8d9096', hat: 'miner_lamp', height: 0.86, beard: '#8d9096' }
      },
      {
        id: 'mireille_npc', name: 'Mireille of Qintarra', title: 'Elven Silver-Seer Emissary',
        portrait: 'npc_mireille', dialogueId: 'mireille_qintarra', x: 21.0, y: 8.0,
        sprite: { coat: '#1b473a', trim: '#c7f5e8', skin: '#f0dfcf', hair: '#1d1f26', hat: 'circlet', height: 1.06 }
      }
    ],
    enemies: [
      { uid: 'myc_crawler_1', template: 'crystal_crawler', x: 17.5, y: 11.2 },
      { uid: 'myc_hulk_1', template: 'spore_hulk', x: 19.5, y: 18.8 },
      { uid: 'myc_crawler_2', template: 'crystal_crawler', x: 22.8, y: 17.5 },
      { uid: 'myc_hulk_2', template: 'spore_hulk', x: 9.2, y: 13.5 }
    ]
  };
}

function buildVendigrothFoundry() {
  const W = 28, H = 28;
  const tiles = buildGrid(W, H, 1);
  // Geometric pre-cataclysm symmetrical halls
  carveRect(tiles, 3, 3, 11, 10, 0);
  carveRect(tiles, 10, 6, 18, 8, 4);
  // Grand Central Conduit Rotunda
  carveDisc(tiles, 14, 14, 5.2, 2);
  // Western Aether-Mole Wreck Bay
  carveRect(tiles, 3, 14, 10, 23, 0);
  carveRect(tiles, 9, 15, 12, 17, 4);
  // Eastern Automaton Vault
  carveRect(tiles, 18, 4, 24, 12, 0);
  carveRect(tiles, 18, 16, 24, 24, 0);
  carveRect(tiles, 20, 12, 22, 16, 4);
  // Conduit energy trenches (decorative abyss)
  carveRect(tiles, 12, 20, 16, 24, 3);
  carveRect(tiles, 16, 18, 19, 20, 4);
  // Harmonic core pads
  tiles[14][14] = 5;
  carveRect(tiles, 21, 21, 23, 23, 5);

  return {
    id: 'vendigroth_foundry',
    name: 'Sunken Vendigrothian Foundry',
    subtitle: 'Depth 5.8 Miles — Pre-Cataclysm Clockwork Sanctuary',
    depthIndex: 2,
    banner: 'biome_foundry',
    palette: {
      groundTex: 'foundry',
      altTex: 'cobble',
      ambient: 'rgba(12, 12, 22, 0.36)',
      fogColor: '#0c0c16',
      wallTop: '#2c2938',
      wallLeft: '#1b1824',
      wallRight: '#110f17',
      waterA: '#13203d',
      waterB: '#4f9bff',
      railColor: '#d9b25a',
      glowTint: '#72b8ff'
    },
    width: W,
    height: H,
    tiles,
    spawn: { x: 5.5, y: 6.5 },
    entryFromNext: { x: 20.0, y: 21.5 },
    lights: [
      { x: 6, y: 6, r: 5.5, color: 'rgba(240, 186, 94, 0.30)' },
      { x: 14, y: 14, r: 7.4, color: 'rgba(98, 180, 255, 0.38)' },
      { x: 6.5, y: 19, r: 6.2, color: 'rgba(255, 160, 74, 0.32)' },
      { x: 21, y: 8, r: 5.8, color: 'rgba(180, 130, 255, 0.30)' },
      { x: 22, y: 22, r: 6.2, color: 'rgba(84, 240, 220, 0.34)' }
    ],
    props: [
      { kind: 'bore_lift', x: 4.5, y: 4.5, interactive: 'portal_up', targetZone: 'mycelial_caverns', label: 'Ascend Shaft → Mycelial Caverns (2.4 mi)' },
      { kind: 'aether_mole', x: 5.8, y: 20.0, interactive: 'aether_mole_wreck', label: "Franklin Payne's Wrecked Aether-Mole Mk. IV" },
      { kind: 'voltaic_pylon', x: 14.0, y: 14.0, interactive: 'harmonic_conduit', label: 'Vendigroth Harmonic Conduit Terminal' },
      { kind: 'voltaic_pylon', x: 11.5, y: 11.5 },
      { kind: 'voltaic_pylon', x: 16.5, y: 11.5 },
      { kind: 'voltaic_pylon', x: 11.5, y: 16.5 },
      { kind: 'workbench', x: 8.8, y: 19.6, interactive: 'workbench', label: 'Vendigrothian Artificer Bench' },
      { kind: 'bore_lift', x: 22.0, y: 22.0, interactive: 'portal_down', targetZone: 'hollow_sea', label: 'Mag-Rail Descent → The Hollow Sea (9.1 mi)' }
    ],
    containers: [
      {
        id: 'foundry_vault_chest', x: 22.5, y: 5.5, name: 'Vendigrothian Arc-Safe',
        locked: true, lockDc: 11,
        items: ['conduit_key', 'voltaic_coil', 'copper_tubing', 'clockwork_parts', 'stun_grenade'], gold: 160
      },
      {
        id: 'foundry_mole_locker', x: 4.5, y: 16.2, name: "Aether-Mole Captain's Locker",
        locked: false,
        items: ['payne_elephant_gun', 'bullets', 'bullets', 'healing_salve'], gold: 110
      }
    ],
    npcs: [
      {
        id: 'pendulum_npc', name: 'Unit VII "Pendulum"', title: 'Dormant Brass Automaton',
        portrait: 'npc_pendulum', dialogueId: 'unit_pendulum', x: 8.4, y: 18.2,
        recruitable: 'pendulum',
        sprite: { coat: '#9a7138', trim: '#f2cf7e', skin: '#c49449', hair: '#b0843c', hat: 'automaton', height: 1.08 }
      }
    ],
    enemies: [
      { uid: 'fnd_glitch_1', template: 'glitch_automaton', x: 12.2, y: 7.0 },
      { uid: 'fnd_sent_1', template: 'vendigroth_sentinel', x: 19.8, y: 8.2 },
      { uid: 'fnd_glitch_2', template: 'glitch_automaton', x: 20.8, y: 14.2 },
      { uid: 'fnd_sent_2', template: 'vendigroth_sentinel', x: 20.2, y: 19.5 }
    ]
  };
}

function buildHollowSea() {
  const W = 28, H = 28;
  const tiles = buildGrid(W, H, 3); // Entire subterranean ocean!
  // Rocky border cliffs
  for (let i = 0; i < W; i++) {
    tiles[0][i] = 1; tiles[H - 1][i] = 1;
    tiles[i][0] = 1; tiles[i][W - 1] = 1;
  }
  // Western arrival peninsula (lush primeval jungle)
  carveDisc(tiles, 6, 7, 4.8, 0);
  carveDisc(tiles, 7, 17, 5.0, 0);
  carveRect(tiles, 5, 10, 8, 14, 0);
  // Natural amber stone causeway across the Hollow Sea
  carveRect(tiles, 10, 15, 18, 17, 4);
  // Central Precursor Oracle Island
  carveDisc(tiles, 20, 10, 5.4, 2);
  // Southeastern Core Gate Promontory
  carveDisc(tiles, 21, 21, 4.6, 0);
  carveRect(tiles, 19, 14, 22, 18, 0);
  carveRect(tiles, 21, 21, 23, 23, 5);
  tiles[10][20] = 5;

  return {
    id: 'hollow_sea',
    name: 'The Hollow Sea & Primeval Canopy',
    subtitle: 'Depth 9.1 Miles — Subterranean Ocean & Lost World',
    depthIndex: 3,
    banner: 'biome_core',
    palette: {
      groundTex: 'primeval',
      altTex: 'mycelium',
      ambient: 'rgba(18, 22, 10, 0.24)',
      fogColor: '#12180c',
      wallTop: '#4c4629',
      wallLeft: '#302b1a',
      wallRight: '#1f1c11',
      waterA: '#0b4b5c',
      waterB: '#3ad1c9',
      railColor: '#c9a962',
      glowTint: '#ffd978'
    },
    width: W,
    height: H,
    tiles,
    spawn: { x: 6.0, y: 7.0 },
    entryFromNext: { x: 20.0, y: 20.5 },
    lights: [
      { x: 6, y: 7, r: 6.5, color: 'rgba(255, 220, 128, 0.34)' },
      { x: 20, y: 10, r: 7.8, color: 'rgba(255, 206, 104, 0.38)' },
      { x: 14, y: 16, r: 6.0, color: 'rgba(72, 235, 210, 0.30)' },
      { x: 22, y: 22, r: 6.6, color: 'rgba(120, 240, 255, 0.36)' }
    ],
    props: [
      { kind: 'bore_lift', x: 4.5, y: 5.5, interactive: 'portal_up', targetZone: 'vendigroth_foundry', label: 'Ascend Mag-Rail → Vendigroth Foundry (5.8 mi)' },
      { kind: 'primeval_fern', x: 8.6, y: 5.2 },
      { kind: 'primeval_fern', x: 4.2, y: 15.6 },
      { kind: 'primeval_fern', x: 9.2, y: 19.8 },
      { kind: 'primeval_fern', x: 23.4, y: 7.6 },
      { kind: 'primeval_fern', x: 17.5, y: 21.8 },
      { kind: 'crystal_cluster', x: 14.5, y: 14.4 },
      { kind: 'precursor_mural', x: 20.2, y: 7.2, interactive: 'precursor_mural', label: 'Ancient Precursor Mural of Concordium' },
      { kind: 'bore_lift', x: 22.0, y: 22.0, interactive: 'portal_down', targetZone: 'crucible_core', label: 'Core Sanctum Arch → Crucible of the Core (12.6 mi)' }
    ],
    containers: [
      {
        id: 'hollow_concordium_vein', x: 17.2, y: 9.5, name: 'Exposed Concordium Vein',
        locked: false,
        items: ['concordium_shard', 'voltaic_coil', 'healing_salve', 'fatigue_restorer'], gold: 140
      },
      {
        id: 'hollow_wreck_chest', x: 5.4, y: 19.5, name: 'Wrecked Steam-Skiff Strongbox',
        locked: true, lockDc: 11,
        items: ['dwarven_war_axe', 'clockwork_spider', 'molotov_cocktail', 'bullets'], gold: 210
      }
    ],
    npcs: [
      {
        id: 'elder_korr', name: 'Oracle Korr of the Amber Shore', title: 'Keeper of the Precursor Mural',
        portrait: 'npc_mireille', dialogueId: 'elder_korr', x: 20.2, y: 10.6,
        sprite: { coat: '#634828', trim: '#ffd26b', skin: '#c49b76', hair: '#ded8ca', hat: 'circlet', height: 1.04 }
      }
    ],
    enemies: [
      { uid: 'hol_raptor_1', template: 'cave_raptor', x: 7.4, y: 16.5 },
      { uid: 'hol_raptor_2', template: 'cave_raptor', x: 13.8, y: 16.0 },
      { uid: 'hol_trog_1', template: 'trog_raider', x: 19.2, y: 17.8 },
      { uid: 'hol_raptor_3', template: 'cave_raptor', x: 21.8, y: 19.4 }
    ]
  };
}

function buildCrucibleCore() {
  const W = 26, H = 26;
  const tiles = buildGrid(W, H, 3); // Glowing planetary core abyss
  for (let i = 0; i < W; i++) {
    tiles[0][i] = 1; tiles[H - 1][i] = 1;
    tiles[i][0] = 1; tiles[i][W - 1] = 1;
  }
  // Entry sanctuary bridge
  carveRect(tiles, 4, 11, 9, 15, 0);
  carveRect(tiles, 9, 12, 12, 14, 4);
  // Colossal circular Crucible Arena
  carveDisc(tiles, 16, 13, 6.8, 2);
  // Radiant Concordium Heart ring at center
  carveDisc(tiles, 16, 13, 2.3, 5);
  // Side alcoves
  carveDisc(tiles, 16, 5, 2.8, 0);
  carveRect(tiles, 15, 6, 17, 9, 4);
  carveDisc(tiles, 16, 21, 2.8, 0);
  carveRect(tiles, 15, 17, 17, 20, 4);

  return {
    id: 'crucible_core',
    name: 'The Crucible of the Core',
    subtitle: 'Depth 12.6 Miles — The Living Heart of Arcanum',
    depthIndex: 4,
    banner: 'biome_core',
    palette: {
      groundTex: 'foundry',
      altTex: 'mycelium',
      ambient: 'rgba(18, 10, 26, 0.28)',
      fogColor: '#120a1c',
      wallTop: '#4a3652',
      wallLeft: '#2d1e33',
      wallRight: '#1c1221',
      waterA: '#1d1238',
      waterB: '#f5b841',
      railColor: '#f2cb6e',
      glowTint: '#5ef2e6'
    },
    width: W,
    height: H,
    tiles,
    spawn: { x: 6.0, y: 13.0 },
    entryFromNext: { x: 6.0, y: 13.0 },
    lights: [
      { x: 16, y: 13, r: 9.5, color: 'rgba(94, 242, 230, 0.44)' },
      { x: 16, y: 13, r: 5.5, color: 'rgba(255, 204, 92, 0.42)' },
      { x: 16, y: 5, r: 5.0, color: 'rgba(216, 118, 255, 0.36)' },
      { x: 16, y: 21, r: 5.0, color: 'rgba(255, 148, 72, 0.36)' },
      { x: 6, y: 13, r: 5.2, color: 'rgba(255, 205, 115, 0.30)' }
    ],
    props: [
      { kind: 'bore_lift', x: 5.0, y: 13.0, interactive: 'portal_up', targetZone: 'hollow_sea', label: 'Retreat → The Hollow Sea (9.1 mi)' },
      { kind: 'core_heart', x: 16.0, y: 13.0, interactive: 'core_crucible', label: 'The Living Concordium Heart of Arcanum' },
      { kind: 'voltaic_pylon', x: 12.5, y: 9.5 },
      { kind: 'voltaic_pylon', x: 19.5, y: 9.5 },
      { kind: 'voltaic_pylon', x: 12.5, y: 16.5 },
      { kind: 'voltaic_pylon', x: 19.5, y: 16.5 },
      { kind: 'workbench', x: 7.5, y: 11.4, interactive: 'workbench', label: "Payne's Emergency Field Bench" }
    ],
    containers: [
      {
        id: 'core_payne_cache', x: 7.5, y: 14.6, name: "Franklin Payne's Last Supply Crate",
        locked: false,
        items: ['healing_salve', 'healing_salve', 'fatigue_restorer', 'fatigue_restorer', 'vendigroth_exocoat', 'concordium_shard', 'voltaic_coil'], gold: 250
      }
    ],
    npcs: [
      {
        id: 'franklin_payne', name: 'Franklin Payne', title: 'Legendary Subterranean Explorer',
        portrait: 'npc_payne', dialogueId: 'franklin_payne', x: 12.0, y: 13.0,
        sprite: { coat: '#735a3c', trim: '#e6c373', skin: '#e0b795', hair: '#9d9890', hat: 'pith_helmet', height: 1.03 }
      },
      {
        id: 'vaelen_npc', name: 'Arch-Inquisitor Vaelen', title: 'High Zeal of Pure Magick',
        portrait: 'npc_vaelen', dialogueId: 'final_standoff', x: 16.0, y: 6.2,
        sprite: { coat: '#2d1545', trim: '#f2c86b', skin: '#ded4df', hair: '#2a2233', hat: 'circlet', height: 1.08 }
      },
      {
        id: 'sterling_npc', name: 'Director Sterling', title: 'Tarant Iron Syndicate',
        portrait: 'hero_dwarf', dialogueId: 'final_standoff', x: 16.0, y: 19.8,
        sprite: { coat: '#3c342e', trim: '#e8a445', skin: '#d8ab88', hair: '#453e38', hat: 'goggles', height: 1.04 }
      }
    ],
    enemies: [
      // Initially neutral during parley or deployed upon standoff / Core awakening
      { uid: 'core_acolyte_1', template: 'inquisitor_acolyte', x: 19.5, y: 8.2, dormantUntilFlag: 'vaelen_hostile' },
      { uid: 'core_vaelen_boss', template: 'arch_inquisitor_vaelen', x: 16.0, y: 7.4, dormantUntilFlag: 'vaelen_hostile' },
      { uid: 'core_mech_1', template: 'syndicate_mech', x: 19.5, y: 17.8, dormantUntilFlag: 'sterling_hostile' },
      { uid: 'core_sterling_boss', template: 'director_sterling', x: 16.0, y: 18.6, dormantUntilFlag: 'sterling_hostile' },
      { uid: 'core_leviathan_boss', template: 'core_leviathan', x: 18.8, y: 13.0, dormantUntilFlag: 'core_awakened' }
    ]
  };
}

export function createInitialZones() {
  return {
    tarant_outpost: buildTarantOutpost(),
    mycelial_caverns: buildMycelialCaverns(),
    vendigroth_foundry: buildVendigrothFoundry(),
    hollow_sea: buildHollowSea(),
    crucible_core: buildCrucibleCore()
  };
}
