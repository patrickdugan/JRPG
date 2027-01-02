// Automated verification suite for Journey to the Center of Arcanum (Node 22+)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  RACES, BACKGROUNDS, SPELLS, ITEMS, SCHEMATICS
} from '../site/js/data/lore.js';
import {
  createNewGameState, findPath, isTileWalkable, computeMagickEffectiveness,
  computeTechReliability, playerAttackTarget, castSpell, useConsumable,
  craftSchematic, spendCharacterPoint, buyShopItem, sellInventoryItem,
  openContainer, transitionZone, toggleCombatMode, endPlayerTurn,
  stepSimulation, getDialogueTree, applyDialogueEffects, addItem, countItem,
  serializeState, deserializeState, grantXp
} from '../site/js/engine/sim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = path.resolve(__dirname, '../site/assets');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('Running Journey to the Center of Arcanum verification suite...\n');

test('All referenced painterly WebP art assets exist and are non-empty', () => {
  const required = [
    'title_key_art.webp',
    'hero_human.webp', 'hero_elf.webp', 'hero_dwarf.webp', 'hero_halforc.webp', 'hero_gnome.webp',
    'npc_payne.webp', 'npc_samantha.webp', 'npc_aldous.webp', 'npc_pendulum.webp',
    'npc_thorek.webp', 'npc_mireille.webp', 'npc_vaelen.webp',
    'biome_outpost.webp', 'biome_mycelium.webp', 'biome_foundry.webp', 'biome_core.webp',
    'tex_cobble.webp', 'tex_mycelium.webp', 'tex_foundry.webp', 'tex_primeval.webp'
  ];
  for (const file of required) {
    const p = path.join(assetsDir, file);
    assert.ok(fs.existsSync(p), `Missing art asset: ${file}`);
    assert.ok(fs.statSync(p).size > 4000, `Asset looks unexpectedly tiny: ${file}`);
  }
});

test('All 6 Races and 6 Backgrounds produce valid investigators with 1935 era state', () => {
  for (const race of Object.keys(RACES)) {
    for (const bg of Object.keys(BACKGROUNDS)) {
      const s = createNewGameState({ name: `Test ${race}`, race, background: bg });
      assert.equal(s.eraYear, 1935);
      assert.ok(s.player.maxHp >= 60);
      assert.ok(s.player.aptitude >= -100 && s.player.aptitude <= 100);
      assert.ok(s.contracts.length >= 2, 'Initial 1935 telegraph contracts seeded');
    }
  }
});

test('Magick vs Technology Aptitude interference & scaling works authentically', () => {
  const elfMage = createNewGameState({ race: 'elf', background: 'tulla_acolyte' });
  const dwarfTech = createNewGameState({ race: 'dwarf', background: 'bates_mechanic' });
  assert.ok(elfMage.player.aptitude <= -35, 'Elf Tulla Acolyte starts deeply Magickal');
  assert.ok(dwarfTech.player.aptitude >= 35, 'Dwarf Bates Mechanic starts deeply Technological');

  const magePower = computeMagickEffectiveness(elfMage.player.aptitude, 0);
  const techPower = computeMagickEffectiveness(dwarfTech.player.aptitude, 0);
  assert.ok(magePower > techPower * 1.4, 'Magickal aptitude strongly amplifies spells');

  const mageGun = computeTechReliability(elfMage.player.aptitude, 45);
  const techGun = computeTechReliability(dwarfTech.player.aptitude, 45);
  assert.ok(mageGun.misfireChance > 0.1, 'Strongly magickal character risks firearm backfire');
  assert.equal(techGun.misfireChance, 0, 'Technologist has zero arcane misfire risk');
  assert.ok(techGun.mult > mageGun.mult, 'Technologist gets higher tech weapon multiplier');
});

test('All 5 Subterranean Zones have walkable spawns and reachable NPCs, chests, and portals', () => {
  const s = createNewGameState();
  for (const [zid, zone] of Object.entries(s.zones)) {
    assert.ok(isTileWalkable(zone, zone.spawn.x, zone.spawn.y), `${zid} spawn must be walkable`);
    assert.ok(isTileWalkable(zone, zone.entryFromNext.x, zone.entryFromNext.y), `${zid} return entry must be walkable`);

    for (const npc of zone.npcs) {
      const p = findPath(zone, zone.spawn.x, zone.spawn.y, npc.x, npc.y, 400);
      assert.ok(p.length > 0, `NPC ${npc.id} in ${zid} must be reachable from spawn`);
    }
    for (const cont of zone.containers) {
      const p = findPath(zone, zone.spawn.x, zone.spawn.y, cont.x, cont.y, 400);
      assert.ok(p.length > 0, `Container ${cont.id} in ${zid} must be reachable from spawn`);
    }
    for (const prop of zone.props) {
      if (!prop.interactive) continue;
      const p = findPath(zone, zone.spawn.x, zone.spawn.y, prop.x, prop.y, 400);
      assert.ok(p.length > 0, `Interactive prop ${prop.interactive} in ${zid} must be reachable from spawn`);
    }
  }
});

test('RTwP & Turn-Based AP combat, spells, grenades, spider summon, and level-up CP work cleanly', () => {
  const s = createNewGameState({ race: 'elf', background: 'tulla_acolyte' });
  const enemy = s.zones.tarant_outpost.enemies[0];
  s.player.x = enemy.x - 1.2;
  s.player.y = enemy.y;

  // Cast Harm in Real-Time
  const castRes = castSpell(s, 'harm', enemy, () => 0.5);
  assert.ok(castRes.ok, 'Harm spell casts cleanly');
  assert.ok(enemy.hp < enemy.maxHp, 'Enemy took spell damage');

  // Toggle to Turn-Based AP mode and strike a living enemy + end turn
  const enemy2 = s.zones.tarant_outpost.enemies[1];
  s.player.x = enemy2.x - 1.2;
  s.player.y = enemy2.y;
  assert.equal(toggleCombatMode(s), 'turnbased');
  const apBefore = s.player.ap;
  const atk = playerAttackTarget(s, enemy2, () => 0.5);
  assert.ok(atk.ok, `Turn-based strike failed: ${atk.reason}`);
  assert.ok(s.player.ap < apBefore, 'Turn-based attack spends AP');
  endPlayerTurn(s);
  assert.equal(s.player.ap, s.player.maxAp, 'End turn restores player AP');

  // Clockwork Arachnid deploy & Molotov throw
  addItem(s, 'clockwork_spider', 1);
  addItem(s, 'molotov_cocktail', 1);
  assert.ok(useConsumable(s, 'clockwork_spider').ok);
  assert.equal(s.companions.length, 1);
  assert.ok(useConsumable(s, 'molotov_cocktail', enemy2).ok);

  // Level up and spend CP on stat & schematic
  grantXp(s, 300);
  assert.ok(s.player.level >= 2 && s.player.cp >= 2);
  assert.ok(spendCharacterPoint(s, 'stat', 'IN').ok);
  assert.ok(spendCharacterPoint(s, 'schematic', 'fine_revolver').ok);
});

test('Schematics crafting, Merchant trade, and Locked container bypass work properly', () => {
  const s = createNewGameState({ race: 'dwarf', background: 'bates_mechanic' });
  const craftRes = craftSchematic(s, 'healing_salve');
  assert.ok(craftRes.ok, 'Bates Mechanic crafts Healing Salve from starting Kadura + Ginka');
  assert.ok(countItem(s, 'healing_salve') >= 3);

  const goldBefore = s.gold;
  const buy = buyShopItem(s, 'bullets');
  assert.ok(buy.ok && s.gold < goldBefore);
  const sell = sellInventoryItem(s, 'bullets');
  assert.ok(sell.ok);

  const crate = s.zones.tarant_outpost.containers[0];
  const open = openContainer(s, crate);
  assert.ok(open.ok && crate.opened);
});

test('Full 5-zone campaign progression, dynamic contracts, all 3 endings, and Save/Load roundtrip', () => {
  const s = createNewGameState({ race: 'human', background: 'charlatan' });

  // Talk to Samantha -> commission
  const samTree = getDialogueTree('samantha_payne', s);
  applyDialogueEffects(s, samTree.start.choices[0].effects);
  assert.ok(s.flags.met_samantha);

  // Recruit Brother Aldous
  const aldTree = getDialogueTree('brother_aldous', s);
  applyDialogueEffects(s, aldTree.start.choices[0].effects);
  assert.ok(s.companions.some((c) => c.id === 'aldous'));

  // Persuade Garrick to unlock Bore-Lift
  const garTree = getDialogueTree('constable_garrick', s);
  const persChoice = garTree.start.choices.find((c) => c.tag === 'Persuasion');
  assert.ok(persChoice, 'Charlatan unlocks Garrick persuasion bypass');
  applyDialogueEffects(s, persChoice.effects);
  assert.ok(s.flags.lift_unlocked);

  // Descend Zone 1 -> Zone 2 -> Zone 3 -> align conduit -> Zone 4 -> Oracle -> Zone 5
  assert.ok(transitionZone(s, 'mycelial_caverns', 'down').ok);
  assert.ok(transitionZone(s, 'vendigroth_foundry', 'down').ok);
  assert.equal(transitionZone(s, 'hollow_sea', 'down').ok, false, 'Hollow Sea gated until Harmonic Conduit aligned');

  const condTree = getDialogueTree('harmonic_conduit', s);
  applyDialogueEffects(s, condTree.start.choices[0].effects);
  assert.ok(s.flags.foundry_conduit_aligned);
  assert.ok(transitionZone(s, 'hollow_sea', 'down').ok);

  const korrTree = getDialogueTree('elder_korr', s);
  applyDialogueEffects(s, korrTree.start.choices[0].effects);
  assert.ok(s.flags.knows_concordium_truth);

  assert.ok(transitionZone(s, 'crucible_core', 'down').ok);
  const payneTree = getDialogueTree('franklin_payne', s);
  applyDialogueEffects(s, payneTree.start.choices[0].effects);

  // Talk down Vaelen & Sterling using Precursor Truth
  const standTree = getDialogueTree('final_standoff', s);
  const truthChoice = standTree.start.choices.find((c) => c.tag === 'Persuasion / Truth');
  assert.ok(truthChoice, 'Precursor Truth unlocks diplomatic standoff resolution');
  applyDialogueEffects(s, truthChoice.effects);

  // Defeat Core Guardian so Heart unlocks
  for (const e of s.zones.crucible_core.enemies) {
    if (!e.dormantUntilFlag || s.flags[e.dormantUntilFlag]) e.dead = true;
  }
  const heartTree = getDialogueTree('core_crucible', s);
  assert.equal(heartTree.start.choices.length, 3, 'All 3 endgame paths available');

  // Verify all 3 endings build distinct epilogue slides
  for (const ch of heartTree.start.choices) {
    const clone = deserializeState(serializeState(s));
    const acts = applyDialogueEffects(clone, ch.effects);
    assert.ok(acts.some((a) => a.type === 'show_ending'));
    assert.ok(clone.ending.slides.length >= 3);
  }

  // Verify simulation steps cleanly without throwing
  stepSimulation(s, 0.032, { x: 1, y: 0 });
  const roundtrip = deserializeState(serializeState(s));
  assert.equal(roundtrip.currentZoneId, 'crucible_core');
  assert.equal(roundtrip.player.name, s.player.name);
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED!`);
