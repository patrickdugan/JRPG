// Journey to the Center of Arcanum — Core Lore, Races, Backgrounds, Spells, Schematics, Items & Actors

export const RACES = {
  human: {
    id: 'human',
    name: 'Human',
    tagline: 'Adaptable citizens of Tarant and Caladon; balanced between gear and glyph.',
    portrait: 'hero_human',
    aptitudeBias: 0,
    stats: { ST: 8, CN: 8, DX: 8, BE: 8, IN: 8, WP: 8, PE: 9, CH: 9 },
    bonusText: '+1 Perception, +1 Charisma, +1 Persuasion rank',
    skills: { persuasion: 1 },
    sprite: { coat: '#4b382c', trim: '#c79a4b', skin: '#e2b997', hair: '#3a2618', hat: 'fedora', height: 1.0 }
  },
  elf: {
    id: 'elf',
    name: 'Elf',
    tagline: 'Ageless magickal aristocrats of Qintarra; machines sputter at their touch.',
    portrait: 'hero_elf',
    aptitudeBias: -20,
    stats: { ST: 7, CN: 6, DX: 9, BE: 10, IN: 9, WP: 10, PE: 8, CH: 9 },
    bonusText: '+20 Magick Aptitude, +2 WP, +2 BE, +1 DX, -2 CN, -1 ST',
    skills: { magick: 1 },
    sprite: { coat: '#1e463a', trim: '#d9b85c', skin: '#f2decb', hair: '#d8dde6', hat: 'circlet', height: 1.06 }
  },
  dwarf: {
    id: 'dwarf',
    name: 'Dwarf',
    tagline: 'Master artificers of the Black Mountain & Wheel Clans; kin to steam and iron.',
    portrait: 'hero_dwarf',
    aptitudeBias: 20,
    stats: { ST: 9, CN: 10, DX: 7, BE: 7, IN: 9, WP: 8, PE: 8, CH: 7 },
    bonusText: '+20 Tech Aptitude, +2 CN, +1 ST, +1 IN, -1 DX, -1 BE, -1 CH',
    skills: { tech: 1, melee: 1 },
    sprite: { coat: '#543424', trim: '#d48d3b', skin: '#dfb18d', hair: '#7a4a2a', hat: 'goggles', height: 0.84, beard: '#7a4a2a' }
  },
  half_elf: {
    id: 'half_elf',
    name: 'Half-Elf',
    tagline: 'Straddling salon and silver forest; nimble diplomats of a divided century.',
    portrait: 'hero_elf',
    aptitudeBias: -8,
    stats: { ST: 8, CN: 7, DX: 9, BE: 9, IN: 8, WP: 9, PE: 9, CH: 9 },
    bonusText: '+8 Magick Aptitude, +1 DX, +1 BE, +1 WP, +1 PE, -1 CN',
    skills: { persuasion: 1 },
    sprite: { coat: '#2b3d4f', trim: '#c7a252', skin: '#e8c7ab', hair: '#6b4c32', hat: 'none', height: 1.02 }
  },
  half_orc: {
    id: 'half_orc',
    name: 'Half-Orc',
    tagline: 'Hardened survivors of Tarant’s Boil and rail yards; unmatched grit and strength.',
    portrait: 'hero_halforc',
    aptitudeBias: 5,
    stats: { ST: 11, CN: 10, DX: 8, BE: 6, IN: 7, WP: 8, PE: 8, CH: 7 },
    bonusText: '+3 ST, +2 CN, +1 Melee, -2 BE, -1 IN, -1 CH (tough street reactions)',
    skills: { melee: 1 },
    sprite: { coat: '#373a3d', trim: '#b89448', skin: '#899a74', hair: '#1d1f1d', hat: 'monocle', height: 1.12 }
  },
  gnome: {
    id: 'gnome',
    name: 'Gnome',
    tagline: 'Shrewd industrialists and clockwork savants of the Tarantian Council.',
    portrait: 'hero_gnome',
    aptitudeBias: 15,
    stats: { ST: 6, CN: 7, DX: 8, BE: 8, IN: 10, WP: 10, PE: 9, CH: 10 },
    bonusText: '+15 Tech Aptitude, +2 IN, +2 WP, +2 CH, +1 Persuasion, -2 ST',
    skills: { persuasion: 1, tech: 1 },
    sprite: { coat: '#5a2230', trim: '#deb65c', skin: '#e5be9d', hair: '#a99a8b', hat: 'spectacles', height: 0.78 }
  }
};

export const BACKGROUNDS = {
  tarant_scholar: {
    id: 'tarant_scholar',
    name: 'Tarant University Alumnus',
    desc: 'Trained in natural philosophy and Vendigrothian archaeology. Sharp mind, soft hands.',
    statMods: { IN: 2, PE: 1, ST: -1 },
    aptitudeMod: 8,
    gold: 180,
    startingItems: ['flintlock_pistol', 'traveler_coat', 'bullets', 'bullets', 'healing_salve'],
    startingSchematics: ['fine_revolver', 'healing_salve'],
    startingSpells: [],
    tag: 'scholar'
  },
  tulla_acolyte: {
    id: 'tulla_acolyte',
    name: 'Disgraced Tulla Acolyte',
    desc: 'Expelled from the desert city of mages for questioning the ban on delving subterranean ley-lines.',
    statMods: { WP: 2, IN: 1, CN: -1 },
    aptitudeMod: -22,
    gold: 120,
    startingItems: ['arcane_staff', 'traveler_coat', 'fatigue_restorer', 'fatigue_restorer'],
    startingSchematics: [],
    startingSpells: ['harm', 'minor_heal', 'fireflash'],
    tag: 'mage'
  },
  bates_mechanic: {
    id: 'bates_mechanic',
    name: 'Bates Factory Mechanic',
    desc: 'Twelve years servicing Gilbert Bates’ steam engines taught you how to mend—or wreck—any machine.',
    statMods: { ST: 1, DX: 1, IN: 1, BE: -1 },
    aptitudeMod: 22,
    gold: 140,
    startingItems: ['steam_wrench', 'victorian_leather', 'healing_salve', 'molotov_cocktail', 'voltaic_coil'],
    startingSchematics: ['healing_salve', 'molotov_cocktail', 'balanced_sword'],
    startingSpells: [],
    tag: 'mechanic'
  },
  ugly_stick: {
    id: 'ugly_stick',
    name: 'Beat with an Ugly Stick',
    desc: 'A classic Arcanum misfortune: brutally homely, unnervingly tough, and deadlier in a brawl than any gentleman.',
    statMods: { ST: 2, CN: 2, DX: 2, BE: -4 },
    aptitudeMod: 0,
    gold: 100,
    startingItems: ['fine_rapier', 'victorian_leather', 'healing_salve', 'healing_salve'],
    startingSchematics: ['healing_salve'],
    startingSpells: ['harm'],
    tag: 'ugly_stick'
  },
  charlatan: {
    id: 'charlatan',
    name: "Charlatan's Protégé",
    desc: 'Silver-tongued veteran of Tarant parlors and dockside swindles. Everyone buys what you sell.',
    statMods: { CH: 3, PE: 1, ST: -2 },
    aptitudeMod: 4,
    gold: 380,
    startingItems: ['flintlock_pistol', 'traveler_coat', 'bullets', 'elixir_persuasion', 'healing_salve'],
    startingSchematics: ['healing_salve'],
    startingSpells: ['shield_of_force'],
    tag: 'charlatan'
  },
  caladon_heir: {
    id: 'caladon_heir',
    name: 'Heir of Caladon',
    desc: 'Descended from royal investigators of the Panarii. Carries an heirloom blade attuned to subtle aether.',
    statMods: { WP: 1, BE: 1, CH: 1 },
    aptitudeMod: -8,
    gold: 240,
    startingItems: ['enchanted_cane_sword', 'traveler_coat', 'healing_salve', 'fatigue_restorer'],
    startingSchematics: ['healing_salve'],
    startingSpells: ['minor_heal', 'bolt_lightning'],
    tag: 'noble'
  }
};

export const SPELLS = {
  harm: {
    id: 'harm',
    name: 'Harm',
    college: 'Black Necromancy',
    icon: '💀',
    fatigueCost: 8,
    apCost: 4,
    cooldown: 1.6,
    range: 6.5,
    basePower: 22,
    type: 'damage',
    color: '#a855f7',
    desc: 'Iconic necrotic lance that tears directly at a foe’s vitality. Scales sharply with Magick Aptitude.'
  },
  minor_heal: {
    id: 'minor_heal',
    name: 'Minor Heal',
    college: 'White Necromancy',
    icon: '✨',
    fatigueCost: 9,
    apCost: 4,
    cooldown: 2.2,
    range: 5.5,
    basePower: 34,
    type: 'heal',
    color: '#5eead4',
    desc: 'Mends flesh with warm white aether. Weakens when cast upon heavily technological allies.'
  },
  fireflash: {
    id: 'fireflash',
    name: 'Fireflash',
    college: 'Fire',
    icon: '🔥',
    fatigueCost: 14,
    apCost: 5,
    cooldown: 3.0,
    range: 6.0,
    radius: 2.6,
    basePower: 28,
    type: 'aoe_damage',
    color: '#f97316',
    desc: 'Detonates a roaring sphere of alchemical flame across all foes within radius.'
  },
  bolt_lightning: {
    id: 'bolt_lightning',
    name: 'Bolt of Lightning',
    college: 'Air',
    icon: '⚡',
    fatigueCost: 12,
    apCost: 4,
    cooldown: 2.4,
    range: 7.0,
    basePower: 27,
    type: 'damage_stun',
    stunDuration: 1.6,
    color: '#38bdf8',
    desc: 'Crackling arc of celestial lightning that jolts and briefly stuns constructs and beasts.'
  },
  entangle: {
    id: 'entangle',
    name: 'Entangle',
    college: 'Nature',
    icon: '🌿',
    fatigueCost: 10,
    apCost: 4,
    cooldown: 3.5,
    range: 6.0,
    radius: 2.2,
    basePower: 10,
    type: 'root',
    rootDuration: 3.2,
    color: '#34d399',
    desc: 'Summons glowing subterranean roots to bind nearby enemies in place.'
  },
  shield_of_force: {
    id: 'shield_of_force',
    name: 'Shield of Force',
    college: 'Force',
    icon: '🛡️',
    fatigueCost: 10,
    apCost: 3,
    cooldown: 5.0,
    range: 0,
    basePower: 16,
    duration: 14,
    type: 'buff_shield',
    color: '#818cf8',
    desc: 'Wraps the caster in a humming geometric barrier that absorbs incoming damage.'
  },
  disintegrate: {
    id: 'disintegrate',
    name: 'Disintegrate',
    college: 'Force Master',
    icon: '☄️',
    fatigueCost: 22,
    apCost: 6,
    cooldown: 4.5,
    range: 6.5,
    basePower: 52,
    type: 'damage',
    color: '#e879f9',
    desc: 'Unravels matter along the arcane harmonic seam. Devastating at high Magick Aptitude.'
  }
};

export const ITEMS = {
  // Melee Weapons
  fine_rapier: {
    id: 'fine_rapier', name: 'Tarant Officer Rapier', slot: 'weapon', kind: 'melee',
    damage: [10, 16], range: 1.65, apCost: 3, cooldown: 0.9, value: 85, techRating: 0,
    icon: '⚔️', desc: 'Balanced steel blade favored by Tarant duelists.'
  },
  steam_wrench: {
    id: 'steam_wrench', name: 'Pneumatic Steam-Wrench', slot: 'weapon', kind: 'melee',
    damage: [13, 21], range: 1.7, apCost: 4, cooldown: 1.1, value: 110, techRating: 25,
    icon: '🔧', desc: 'Heavy Bates-pattern brass spanner with hydraulic impact recoil. Hits harder with Tech Aptitude.'
  },
  balanced_sword: {
    id: 'balanced_sword', name: 'Balanced Clockwork Sword', slot: 'weapon', kind: 'melee',
    damage: [16, 25], range: 1.75, apCost: 2, cooldown: 0.72, value: 240, techRating: 35,
    icon: '🗡️', desc: 'Classic Arcanum masterwork: counter-weighted pommel cuts AP cost to a blur.'
  },
  enchanted_cane_sword: {
    id: 'enchanted_cane_sword', name: 'Arcane Gentleman Cane-Sword', slot: 'weapon', kind: 'melee',
    damage: [14, 22], range: 1.75, apCost: 3, cooldown: 0.85, value: 220, magickRating: 30,
    icon: '🪄', desc: 'Silver-chased walking cane concealing a rune-etched rapier. Resonates with Magick Aptitude.'
  },
  arcane_staff: {
    id: 'arcane_staff', name: 'Tulla Ley-Staff', slot: 'weapon', kind: 'melee',
    damage: [11, 17], range: 1.9, apCost: 3, cooldown: 0.95, value: 160, magickRating: 40, spellPowerBonus: 6,
    icon: '🔮', desc: 'Carved ash staff crowned with an aether prism. Amplifies spell potency (+6).'
  },
  dwarven_war_axe: {
    id: 'dwarven_war_axe', name: 'Black Mountain Steam-Axe', slot: 'weapon', kind: 'melee',
    damage: [20, 31], range: 1.8, apCost: 4, cooldown: 1.15, value: 320, techRating: 30,
    icon: '🪓', desc: 'Forged in the deep kilns of the Black Mountain Clan; cleaves chitin and brass alike.'
  },
  staff_qintarra: {
    id: 'staff_qintarra', name: 'Silver-Seer Greatstaff', slot: 'weapon', kind: 'melee',
    damage: [17, 24], range: 2.0, apCost: 3, cooldown: 0.9, value: 420, magickRating: 65, spellPowerBonus: 14,
    icon: '🌙', desc: 'Woven from living Qintarran silver-bough. Vastly amplifies spells (+14).'
  },

  // Firearms & Tech Ranged
  flintlock_pistol: {
    id: 'flintlock_pistol', name: 'Tarant Flintlock Pistol', slot: 'weapon', kind: 'firearm',
    damage: [12, 19], range: 6.2, apCost: 4, cooldown: 1.15, value: 115, techRating: 20, ammoType: 'bullets',
    icon: '🔫', desc: 'Dependable brass-bound sidearm. Uses Bullets; may backfire in strongly Magickal hands.'
  },
  fine_revolver: {
    id: 'fine_revolver', name: 'Fine Six-Chamber Revolver', slot: 'weapon', kind: 'firearm',
    damage: [18, 28], range: 7.0, apCost: 3, cooldown: 0.85, value: 290, techRating: 45, ammoType: 'bullets',
    icon: '⚙️', desc: 'Precision-milled Tarantian revolver with crisp rifling and rapid cylinder action.'
  },
  tesla_rod: {
    id: 'tesla_rod', name: 'Voltaic Tesla Rod', slot: 'weapon', kind: 'firearm',
    damage: [26, 39], range: 7.4, apCost: 4, cooldown: 1.05, value: 520, techRating: 70, ammoType: 'bullets', lightning: true,
    icon: '⚡', desc: 'Coiled copper arc-projector crackling with pure Vendigrothian voltage. Stuns constructs.'
  },
  payne_elephant_gun: {
    id: 'payne_elephant_gun', name: "Franklin Payne's Looking-Glass Rifle", slot: 'weapon', kind: 'firearm',
    damage: [32, 48], range: 8.2, apCost: 4, cooldown: 1.2, value: 650, techRating: 55, ammoType: 'bullets',
    icon: '🎯', desc: 'Custom twin-bore subterranean expedition rifle inscribed: "For Dinosaurs & Bureaucrats."'
  },

  // Armor
  traveler_coat: {
    id: 'traveler_coat', name: 'Victorian Expedition Coat', slot: 'armor',
    ac: 4, dr: 0.08, value: 75, icon: '🧥', desc: 'Weatherproof waxed tweed coat with brass pockets.'
  },
  victorian_leather: {
    id: 'victorian_leather', name: 'Riveted Leather Duster', slot: 'armor',
    ac: 8, dr: 0.16, value: 165, icon: '🦺', desc: 'Reinforced with copper studs against tunnel crawlers and stray shrapnel.'
  },
  elven_chainmail: {
    id: 'elven_chainmail', name: 'Qintarran Mithril Mantle', slot: 'armor',
    ac: 13, dr: 0.24, magickRating: 35, value: 360, icon: '🛡️', desc: 'Featherlight woven silver mail humming with protective ley-wards.'
  },
  dwarven_steam_plate: {
    id: 'dwarven_steam_plate', name: 'Dwarven Machined Plate', slot: 'armor',
    ac: 16, dr: 0.30, techRating: 45, value: 420, icon: '⚙️', desc: 'Articulated brass-and-steel chassis prized by Black Mountain delvers.'
  },
  vendigroth_exocoat: {
    id: 'vendigroth_exocoat', name: 'Vendigroth Harmonic Greatcoat', slot: 'armor',
    ac: 18, dr: 0.34, value: 600, icon: '👑', desc: 'Inlaid with pre-cataclysm alloy that harmonizes equally with glyph and gear.'
  },

  // Consumables & Tactical Gadgets
  healing_salve: {
    id: 'healing_salve', name: 'Herbal Healing Salve', slot: 'consumable',
    effect: 'heal', power: 46, value: 35, stackable: true, techRating: 10,
    icon: '🧪', desc: 'Classic Arcanum Herbology paste (Kadura + Ginka). Heals reliably even for pure Technologists!'
  },
  fatigue_restorer: {
    id: 'fatigue_restorer', name: 'Aether-Tonic Draught', slot: 'consumable',
    effect: 'fatigue', power: 45, value: 40, stackable: true,
    icon: '💧', desc: 'Restores 45 Fatigue / Spell Stamina instantly with a cool mint-ozone bite.'
  },
  molotov_cocktail: {
    id: 'molotov_cocktail', name: 'Molotov Cocktail', slot: 'consumable',
    effect: 'grenade_fire', power: 34, radius: 2.6, range: 6.0, value: 45, stackable: true, techRating: 15,
    icon: '🍾', desc: 'Thrown incendiary bottle that engulfs a tight cluster of foes in roaring flames.'
  },
  stun_grenade: {
    id: 'stun_grenade', name: 'Voltaic Stun Grenade', slot: 'consumable',
    effect: 'grenade_stun', power: 18, radius: 2.8, range: 6.0, stunDuration: 3.0, value: 60, stackable: true, techRating: 30,
    icon: '💣', desc: 'Flash-crack concussive charge that damages and stuns enemies in a wide blast.'
  },
  clockwork_spider: {
    id: 'clockwork_spider', name: 'Clockwork Arachnid', slot: 'consumable',
    effect: 'summon_spider', value: 180, stackable: true, techRating: 45,
    icon: '🕷️', desc: 'Unfolds into a fiercely loyal brass mechanical spider that slashes foes on your behalf!'
  },
  elixir_persuasion: {
    id: 'elixir_persuasion', name: 'Elixir of Silver Tongue', slot: 'consumable',
    effect: 'buff_ch', power: 3, value: 90, stackable: true,
    icon: '🥂', desc: 'Grants +3 Charisma & +1 Persuasion for your expedition—ideal before crucial parleys.'
  },
  bullets: {
    id: 'bullets', name: 'Brass Cartridges (×12)', slot: 'ammo',
    qtyPerUnit: 12, value: 18, stackable: true,
    icon: '🔸', desc: 'Standard Tarantian percussion cartridges for firearms and Tesla triggers.'
  },

  // Crafting Components
  kadura_stem: { id: 'kadura_stem', name: 'Kadura Stem', slot: 'component', value: 12, stackable: true, icon: '🌱', desc: 'Restorative cavern herb prized by apothecaries.' },
  ginka_root: { id: 'ginka_root', name: 'Ginka Root', slot: 'component', value: 12, stackable: true, icon: '🫚', desc: 'Bitter luminescent tuber used in Herbal Salves.' },
  pure_ore: { id: 'pure_ore', name: 'Pure Iron Ore', slot: 'component', value: 25, stackable: true, icon: '🪨', desc: 'Dense vein ore from deep beneath the Black Mountain.' },
  fine_hilt: { id: 'fine_hilt', name: 'Fine Brass Hilt', slot: 'component', value: 30, stackable: true, icon: '⚜️', desc: 'Precision-cast hilt balanced for smithy blades.' },
  revolver_parts: { id: 'revolver_parts', name: 'Milled Revolver Cylinder', slot: 'component', value: 45, stackable: true, icon: '🔩', desc: 'Six-chamber gunsmithy core stamped by Tarant Arsenal.' },
  small_spring: { id: 'small_spring', name: 'Tempered Coil Spring', slot: 'component', value: 20, stackable: true, icon: '🌀', desc: 'Essential tension component for firearms and clockwork.' },
  fuel: { id: 'fuel', name: 'Refined Coal-Oil', slot: 'component', value: 15, stackable: true, icon: '🛢️', desc: 'Volatile lamp oil suited for explosives.' },
  rag: { id: 'rag', name: 'Oiled Linen Wick', slot: 'component', value: 6, stackable: true, icon: '🧣', desc: 'Simple ignitable cloth strip.' },
  saltpeter: { id: 'saltpeter', name: 'Subterranean Saltpeter', slot: 'component', value: 22, stackable: true, icon: '🧂', desc: 'Crystalline mineral scraped from deep cavern vaults.' },
  voltaic_coil: { id: 'voltaic_coil', name: 'Voltaic Capacitor Coil', slot: 'component', value: 55, stackable: true, icon: '🔋', desc: 'Copper-wound Vendigrothian power capacitor.' },
  copper_tubing: { id: 'copper_tubing', name: 'Rifled Copper Barrel', slot: 'component', value: 48, stackable: true, icon: '🧪', desc: 'Conductive conduit barrel for arc weaponry.' },
  clockwork_parts: { id: 'clockwork_parts', name: 'Precision Gear Assembly', slot: 'component', value: 60, stackable: true, icon: '⚙️', desc: 'Interlocking brass escapements from ancient automata.' },

  // Quest Relics
  samantha_commission: { id: 'samantha_commission', name: "Lady Payne's Expedition Charter", slot: 'quest', value: 0, icon: '📜', desc: 'Official Tarantian warrant authorizing descent down Franklin Payne’s borehole.' },
  borehole_key: { id: 'borehole_key', name: 'Bore-Lift Master Lever', slot: 'quest', value: 0, icon: '🗝️', desc: 'Engages the heavy steam winch to descend deeper into the Mycelial Caverns.' },
  mycelial_antidote: { id: 'mycelial_antidote', name: 'Spore-Blight Neutralizer', slot: 'quest', value: 0, icon: '🧬', desc: 'Distilled bioluminescent serum that cures the Miners’ Cavern Fever.' },
  payne_journal_1: { id: 'payne_journal_1', name: "Payne's Field Journal — Vol. I", slot: 'quest', value: 0, icon: '📓', desc: 'Franklin Payne’s notes on the Aether-Mole breach and the strange harmonic hum below.' },
  conduit_key: { id: 'conduit_key', name: 'Vendigroth Conduit Key', slot: 'quest', value: 0, icon: '🔑', desc: 'Obsidian-and-brass tuning fork that realigns dormant Vendigrothian pylons.' },
  precursor_rubbing: { id: 'precursor_rubbing', name: 'Precursor Mural Rubbing', slot: 'quest', value: 0, icon: '🗿', desc: 'Proves Concordium is a living planetary resonance—weaponizing it destroyed ancient Vendigroth.' },
  concordium_shard: { id: 'concordium_shard', name: 'Raw Concordium Crystal', slot: 'quest', value: 0, icon: '💎', desc: 'Hums warmly in both mage and technologist hands without sparking interference.' },
  aether_crown: { id: 'aether_crown', name: 'Primeval Aether Crown', slot: 'quest', value: 0, icon: '👑', desc: 'Ancient Hollow Sea relic capable of channeling the Core toward Arcane Ascension.' },
  vendigroth_resonator: { id: 'vendigroth_resonator', name: 'Vendigroth Null-Resonator', slot: 'quest', value: 0, icon: '📡', desc: 'Masterwork harmonic stabilizer crafted from Concordium & Voltaic Coils.' }
};

export const SCHEMATICS = {
  healing_salve: {
    id: 'healing_salve', name: 'Healing Salve', discipline: 'Herbology',
    reqIn: 6, outputItem: 'healing_salve', outputQty: 2, aptitudeGain: 4,
    ingredients: [{ item: 'kadura_stem', qty: 1 }, { item: 'ginka_root', qty: 1 }],
    desc: 'Combines Kadura Stem and Ginka Root into 2 potent Herbal Healing Salves.'
  },
  molotov_cocktail: {
    id: 'molotov_cocktail', name: 'Molotov Cocktail', discipline: 'Explosives',
    reqIn: 7, outputItem: 'molotov_cocktail', outputQty: 2, aptitudeGain: 5,
    ingredients: [{ item: 'fuel', qty: 1 }, { item: 'rag', qty: 1 }],
    desc: 'Prepares 2 fiery thrown explosives from Coal-Oil and Linen Wick.'
  },
  balanced_sword: {
    id: 'balanced_sword', name: 'Balanced Sword', discipline: 'Smithy',
    reqIn: 8, outputItem: 'balanced_sword', outputQty: 1, aptitudeGain: 8,
    ingredients: [{ item: 'pure_ore', qty: 1 }, { item: 'fine_hilt', qty: 1 }],
    desc: 'Forges a lightning-fast counter-weighted melee blade (only 2 AP per strike).'
  },
  fine_revolver: {
    id: 'fine_revolver', name: 'Fine Revolver', discipline: 'Gunsmithy',
    reqIn: 9, outputItem: 'fine_revolver', outputQty: 1, aptitudeGain: 10,
    ingredients: [{ item: 'revolver_parts', qty: 1 }, { item: 'small_spring', qty: 1 }],
    desc: 'Assembles an accurate, quick-firing six-chamber Tarantian revolver.'
  },
  stun_grenade: {
    id: 'stun_grenade', name: 'Voltaic Stun Grenade', discipline: 'Explosives',
    reqIn: 9, outputItem: 'stun_grenade', outputQty: 2, aptitudeGain: 7,
    ingredients: [{ item: 'saltpeter', qty: 1 }, { item: 'voltaic_coil', qty: 1 }],
    desc: 'Fuses Saltpeter and a Voltaic Coil into 2 shock-stun charges.'
  },
  tesla_rod: {
    id: 'tesla_rod', name: 'Voltaic Tesla Rod', discipline: 'Electrical',
    reqIn: 10, outputItem: 'tesla_rod', outputQty: 1, aptitudeGain: 14,
    ingredients: [{ item: 'voltaic_coil', qty: 1 }, { item: 'copper_tubing', qty: 1 }],
    desc: 'Constructs a devastating arc-lightning rifle inspired by Vendigroth schematics.'
  },
  clockwork_spider: {
    id: 'clockwork_spider', name: 'Clockwork Arachnid', discipline: 'Mechanical',
    reqIn: 10, outputItem: 'clockwork_spider', outputQty: 1, aptitudeGain: 12,
    ingredients: [{ item: 'clockwork_parts', qty: 1 }, { item: 'small_spring', qty: 1 }],
    desc: 'Assembles a deployable brass mechanical spider ally.'
  },
  vendigroth_resonator: {
    id: 'vendigroth_resonator', name: 'Vendigroth Null-Resonator', discipline: 'Ancient Vendigrothian',
    reqIn: 8, outputItem: 'vendigroth_resonator', outputQty: 1, aptitudeGain: 10,
    ingredients: [{ item: 'concordium_shard', qty: 1 }, { item: 'voltaic_coil', qty: 1 }],
    desc: 'Synthesizes Concordium Crystal with a Voltaic Coil to control or harmonize the Planetary Core!'
  }
};

export const COMPANION_TEMPLATES = {
  aldous: {
    id: 'aldous',
    name: 'Brother Aldous',
    title: 'Disciple of Virgil',
    race: 'human',
    portrait: 'npc_aldous',
    aptitude: -35,
    maxHp: 82,
    maxFatigue: 75,
    ac: 8,
    dr: 0.14,
    damage: [10, 15],
    range: 1.8,
    attackCooldown: 1.15,
    moveSpeed: 3.8,
    role: 'healer_mage',
    spells: ['minor_heal', 'harm'],
    bio: 'A studious Panarii monk trained under Virgil himself. Heals wounds with White Necromancy and casts Harm when cornered.',
    sprite: { coat: '#3c312a', trim: '#7fd1c7', skin: '#e0b796', hair: '#4a3321', hat: 'hood', height: 1.0 }
  },
  thorek: {
    id: 'thorek',
    name: 'Foreman Thorek',
    title: 'Black Mountain Delver',
    race: 'dwarf',
    portrait: 'npc_thorek',
    aptitude: 42,
    maxHp: 118,
    maxFatigue: 70,
    ac: 14,
    dr: 0.25,
    damage: [16, 24],
    range: 1.85,
    attackCooldown: 1.1,
    moveSpeed: 3.55,
    role: 'tank_tech',
    spells: [],
    hasGrenades: true,
    bio: 'Iron-bearded dwarven sapper searching for lost kin. Absorbs punishment on the front line and lobs blasting charges.',
    sprite: { coat: '#4f3828', trim: '#e0a448', skin: '#d8ab88', hair: '#8d9096', hat: 'miner_lamp', height: 0.86, beard: '#8d9096' }
  },
  pendulum: {
    id: 'pendulum',
    name: 'Unit VII "Pendulum"',
    title: 'Vendigrothian Automaton',
    race: 'automaton',
    portrait: 'npc_pendulum',
    aptitude: 70,
    maxHp: 112,
    maxFatigue: 90,
    ac: 16,
    dr: 0.28,
    damage: [18, 27],
    range: 6.4,
    attackCooldown: 1.05,
    moveSpeed: 3.65,
    role: 'ranged_tech',
    isRanged: true,
    lightning: true,
    spells: [],
    bio: 'A remarkably polite antique brass automaton armed with a built-in Voltaic Repeater and impeccable Victorian manners.',
    sprite: { coat: '#9a7138', trim: '#f2cf7e', skin: '#c49449', hair: '#b0843c', hat: 'automaton', height: 1.08 }
  },
  clockwork_spider_ally: {
    id: 'clockwork_spider_ally',
    name: 'Clockwork Arachnid',
    title: 'Mechanical Construct',
    race: 'automaton',
    portrait: 'npc_pendulum',
    aptitude: 60,
    maxHp: 64,
    maxFatigue: 60,
    ac: 12,
    dr: 0.2,
    damage: [13, 20],
    range: 1.5,
    attackCooldown: 0.8,
    moveSpeed: 4.5,
    role: 'melee_fast',
    temporary: true,
    spells: [],
    sprite: { coat: '#b5863d', trim: '#f5d27a', skin: '#a37733', hair: '#805b24', hat: 'spider', height: 0.55 }
  }
};

export const ENEMY_TEMPLATES = {
  kite_scavenger: {
    id: 'kite_scavenger', name: 'Tunnel Kite Scavenger',
    maxHp: 44, ac: 5, dr: 0.05, damage: [6, 11], range: 1.55, cooldown: 1.25, speed: 3.1,
    xp: 65, gold: 18, aptitude: -5,
    loot: ['kadura_stem', 'rag'],
    style: { kind: 'goblinoid', primary: '#566b46', secondary: '#8a6f47', glow: '#d9a441', scale: 0.82 }
  },
  steam_mite: {
    id: 'steam_mite', name: 'Rogue Steam-Mite',
    maxHp: 56, ac: 9, dr: 0.14, damage: [9, 14], range: 1.6, cooldown: 1.15, speed: 3.3,
    xp: 85, gold: 24, aptitude: 35,
    loot: ['small_spring', 'fuel'],
    style: { kind: 'arachnid', primary: '#8c6131', secondary: '#d8a653', glow: '#ff8a3d', scale: 0.8 }
  },
  spore_hulk: {
    id: 'spore_hulk', name: 'Bioluminescent Spore-Hulk',
    maxHp: 96, ac: 10, dr: 0.18, damage: [13, 21], range: 1.9, cooldown: 1.45, speed: 2.55,
    xp: 145, gold: 32, aptitude: -35,
    loot: ['ginka_root', 'kadura_stem'],
    style: { kind: 'brute', primary: '#2d5c5c', secondary: '#45d4c5', glow: '#5ef2e2', scale: 1.24 }
  },
  crystal_crawler: {
    id: 'crystal_crawler', name: 'Aether-Crystal Crawler',
    maxHp: 74, ac: 11, dr: 0.15, damage: [11, 18], range: 4.8, cooldown: 1.35, speed: 3.0,
    isRanged: true, projectileColor: '#38e8d4',
    xp: 120, gold: 28, aptitude: -25,
    loot: ['saltpeter', 'ginka_root'],
    style: { kind: 'crawler', primary: '#284a6b', secondary: '#6de3f7', glow: '#7ff4ff', scale: 0.94 }
  },
  vendigroth_sentinel: {
    id: 'vendigroth_sentinel', name: 'Vendigrothian Brass Sentinel',
    maxHp: 124, ac: 15, dr: 0.26, damage: [16, 24], range: 5.5, cooldown: 1.3, speed: 2.7,
    isRanged: true, projectileColor: '#60a5fa',
    xp: 210, gold: 55, aptitude: 65,
    loot: ['voltaic_coil', 'clockwork_parts'],
    style: { kind: 'automaton', primary: '#7a5c32', secondary: '#e4be6e', glow: '#60d5ff', scale: 1.18 }
  },
  glitch_automaton: {
    id: 'glitch_automaton', name: 'Rift-Warped Clockwork Guard',
    maxHp: 102, ac: 13, dr: 0.2, damage: [15, 22], range: 1.85, cooldown: 1.05, speed: 3.25,
    xp: 175, gold: 44, aptitude: 45,
    loot: ['copper_tubing', 'small_spring'],
    style: { kind: 'automaton', primary: '#473c58', secondary: '#c59c4d', glow: '#c084fc', scale: 1.06 }
  },
  cave_raptor: {
    id: 'cave_raptor', name: 'Primeval Arcanosaur',
    maxHp: 112, ac: 11, dr: 0.14, damage: [18, 27], range: 1.85, cooldown: 0.95, speed: 4.1,
    xp: 220, gold: 35, aptitude: -20,
    loot: ['kadura_stem', 'pure_ore'],
    style: { kind: 'raptor', primary: '#2d6140', secondary: '#d8a645', glow: '#facc15', scale: 1.14 }
  },
  trog_raider: {
    id: 'trog_raider', name: 'Subterranean Bone-Stalker',
    maxHp: 94, ac: 10, dr: 0.12, damage: [15, 23], range: 4.8, cooldown: 1.25, speed: 3.3,
    isRanged: true, projectileColor: '#f59e0b',
    xp: 185, gold: 40, aptitude: -15,
    loot: ['saltpeter', 'fine_hilt'],
    style: { kind: 'humanoid', primary: '#634832', secondary: '#d9c5a0', glow: '#fbbf24', scale: 1.02 }
  },
  inquisitor_acolyte: {
    id: 'inquisitor_acolyte', name: 'Arcane Inquisitor',
    maxHp: 116, ac: 12, dr: 0.18, damage: [18, 27], range: 6.2, cooldown: 1.35, speed: 3.1,
    isRanged: true, projectileColor: '#c084fc',
    xp: 240, gold: 65, aptitude: -70,
    loot: ['fatigue_restorer'],
    style: { kind: 'mage', primary: '#3b1d52', secondary: '#d9a441', glow: '#c084fc', scale: 1.04 }
  },
  syndicate_mech: {
    id: 'syndicate_mech', name: 'Iron Syndicate Steam-Walker',
    maxHp: 145, ac: 16, dr: 0.28, damage: [20, 30], range: 6.0, cooldown: 1.35, speed: 2.6,
    isRanged: true, projectileColor: '#fb923c',
    xp: 260, gold: 75, aptitude: 75,
    loot: ['voltaic_coil', 'bullets'],
    style: { kind: 'automaton', primary: '#524943', secondary: '#df9d46', glow: '#fb923c', scale: 1.28 }
  },
  arch_inquisitor_vaelen: {
    id: 'arch_inquisitor_vaelen', name: 'Arch-Inquisitor Vaelen', isBoss: true,
    maxHp: 240, ac: 15, dr: 0.24, damage: [24, 36], range: 6.8, cooldown: 1.25, speed: 3.25,
    isRanged: true, projectileColor: '#e879f9',
    xp: 600, gold: 220, aptitude: -90,
    loot: ['staff_qintarra', 'fatigue_restorer'],
    style: { kind: 'boss_mage', primary: '#2b123f', secondary: '#f2c76b', glow: '#e879f9', scale: 1.22 }
  },
  director_sterling: {
    id: 'director_sterling', name: 'Director Sterling (Iron Exo-Rig)', isBoss: true,
    maxHp: 265, ac: 17, dr: 0.28, damage: [26, 38], range: 6.6, cooldown: 1.3, speed: 2.9,
    isRanged: true, projectileColor: '#f97316',
    xp: 600, gold: 240, aptitude: 90,
    loot: ['dwarven_steam_plate', 'stun_grenade'],
    style: { kind: 'boss_mech', primary: '#3d352e', secondary: '#e8b354', glow: '#f97316', scale: 1.3 }
  },
  core_leviathan: {
    id: 'core_leviathan', name: 'The Concordium Core Guardian', isBoss: true,
    maxHp: 340, ac: 16, dr: 0.25, damage: [26, 40], range: 6.5, cooldown: 1.35, speed: 2.75,
    isRanged: true, projectileColor: '#38f5e0',
    xp: 900, gold: 350, aptitude: 0,
    loot: ['vendigroth_exocoat', 'concordium_shard'],
    style: { kind: 'boss_core', primary: '#1f4e5f', secondary: '#f5c451', glow: '#45ffe7', scale: 1.48 }
  }
};

export const SHOP_STOCK = [
  'healing_salve', 'fatigue_restorer', 'bullets', 'molotov_cocktail', 'stun_grenade',
  'elixir_persuasion', 'kadura_stem', 'ginka_root', 'pure_ore', 'fine_hilt',
  'revolver_parts', 'small_spring', 'fuel', 'rag', 'saltpeter', 'voltaic_coil',
  'copper_tubing', 'clockwork_parts', 'victorian_leather', 'fine_revolver',
  'elven_chainmail', 'dwarven_war_axe', 'clockwork_spider'
];

export const DEPTH_LEVELS = [
  { id: 'tarant_outpost', name: 'Tarant Borehole Outpost', depth: '0.2 mi', banner: 'biome_outpost' },
  { id: 'mycelial_caverns', name: 'Bioluminescent Mycelial Caverns', depth: '2.4 mi', banner: 'biome_mycelium' },
  { id: 'vendigroth_foundry', name: 'Sunken Vendigrothian Foundry', depth: '5.8 mi', banner: 'biome_foundry' },
  { id: 'hollow_sea', name: 'The Hollow Sea & Primeval Canopy', depth: '9.1 mi', banner: 'biome_core' },
  { id: 'crucible_core', name: 'The Crucible of the Core', depth: '12.6 mi', banner: 'biome_core' }
];
