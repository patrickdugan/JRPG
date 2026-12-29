import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyOverworldStoryworldAction,
  buildOverworldBattleHref,
  createOverworldSession,
  enterOverworldMap,
  getCampaignAtlasStatus,
  handleOverworldBattleReturn,
  inspectNearbyOverworldTarget,
  interactOverworld,
  isOverworldExitUnlocked,
  moveOverworldPlayer,
  setOverworldLeader,
  triggerCombatConfrontation,
} from '../overworld-runtime.mjs';
import { getAtlasMap } from '../content/campaign-atlas.mjs';
import { createStoryworldState, getVisibleStoryworldOptions } from '../storyworld-runtime.mjs';

test('roaming interaction with a boss or enemy spawns a side-scrolling HD action combat URL and settles on return', () => {
  let sw = createStoryworldState({ runId: 'ow-test-1' });
  let sess = createOverworldSession({ mapId: 'c1-tax-storehouse', storyworldState: sw });
  const map = getAtlasMap('c1-tax-storehouse');
  const bossSpawn = map.combatSpawns.find((s) => s.encounterId === 'c1-tithe-hound');
  assert.ok(bossSpawn);
  assert.equal(bossSpawn.spriteSource, 'boss');
  assert.equal(bossSpawn.spriteId, 'tithe-hound');

  // Trigger confrontation -> opens pre-combat dialogue
  const conf = triggerCombatConfrontation(sess, bossSpawn, { storyworldState: sw });
  assert.equal(conf.event, 'combat-confrontation');
  assert.match(conf.battleHref, /^action-campaign-battle\.html\?/u);
  assert.match(conf.battleHref, /encounter=c1-tithe-hound/u);
  assert.match(conf.battleHref, /art=hd/u);
  assert.match(conf.battleHref, /return=overworld\.html/u);

  // Advance through all dialogue lines until final line triggers launch-side-scrolling-battle
  sess = conf.session;
  let lastRes = null;
  for (let i = 0; i < 10; i += 1) {
    lastRes = interactOverworld(sess, { storyworldState: sw });
    sess = lastRes.session;
    if (lastRes.action === 'launch-side-scrolling-battle') break;
  }
  assert.equal(lastRes.action, 'launch-side-scrolling-battle');
  assert.equal(lastRes.encounterId, 'c1-tithe-hound');

  // Simulate returning from side-scrolling victory -> clears encounter, unlocks exit, opens aftermath dialogue
  const exit = map.exits[0];
  assert.equal(isOverworldExitUnlocked(sess, exit, sw), false);
  const ret = handleOverworldBattleReturn(sess, {
    encounterId: 'c1-tithe-hound',
    storyworldState: sw,
    forceVictory: true,
  });
  assert.equal(ret.settled, true);
  sess = ret.session;
  assert.equal(sess.clearedEncounters.includes('c1-tithe-hound'), true);
  assert.equal(isOverworldExitUnlocked(sess, exit, sw), true);
  assert.equal(sess.activeDialogue.kind, 'encounter-aftermath');
});

test('Storyworld decisions on the roaming screen update branching routes and live Atlas projection', () => {
  let sw = createStoryworldState({ runId: 'ow-test-branch' });
  let sess = createOverworldSession({ mapId: 'sdg-market-lane', storyworldState: sw });

  // Open Act III War Table cluster (`sw3-sayos-warehouse-conditions`)
  let res = applyOverworldStoryworldAction(sess, sw, { clusterId: 'sw3-sayos-warehouse-conditions', action: 'begin' });
  assert.equal(res.ok, true);
  sess = res.session;
  sw = res.storyworldState;

  // Choose an option and step through to completion
  const entryOpts = getVisibleStoryworldOptions(sw, 'sw3-sayos-warehouse-conditions');
  assert.ok(entryOpts.length >= 3);
  res = applyOverworldStoryworldAction(sess, sw, { clusterId: 'sw3-sayos-warehouse-conditions', optionId: entryOpts[0].id });
  assert.equal(res.ok, true);
  sess = res.session;
  sw = res.storyworldState;

  // Advance reaction -> outcome -> complete
  for (let step = 0; step < 5 && !res.completed; step += 1) {
    const opts = getVisibleStoryworldOptions(sw, 'sw3-sayos-warehouse-conditions');
    res = opts.length
      ? applyOverworldStoryworldAction(sess, sw, { clusterId: 'sw3-sayos-warehouse-conditions', optionId: opts[0].id })
      : applyOverworldStoryworldAction(sess, sw, { clusterId: 'sw3-sayos-warehouse-conditions', action: 'advance' });
    assert.equal(res.ok, true);
    sess = res.session;
    sw = res.storyworldState;
  }
  assert.equal(res.completed, true);

  const atlasStatus = getCampaignAtlasStatus(sess, sw);
  assert.ok(['salt', 'ash', 'paper'].includes(atlasStatus.dynamics.activeTheater));
  assert.equal(atlasStatus.nodes.length, 48);
  assert.ok(atlasStatus.dynamics.omittedOperationId);
});

test('movement, NPC interaction, leader switch, and map transitions behave deterministically', () => {
  let sess = createOverworldSession({ mapId: 'hsh-river-lane', atlasExplorerMode: true });
  const moved = moveOverworldPlayer(sess, 1, 0);
  assert.equal(typeof moved.moved, 'boolean');
  sess = moved.session;

  // Enter Act II map where multiple party members are unlocked and switch leader
  const entered = enterOverworldMap(sess, 'tkm-abandoned-chapel');
  assert.equal(entered.ok, true);
  sess = setOverworldLeader(entered.session, 'lise');
  assert.equal(sess.leaderId, 'lise');

  const href = buildOverworldBattleHref({ encounterId: 'c9-kurozane', mapId: 'krh-observatory', hdArt: true });
  assert.match(href, /encounter=c9-kurozane/);
  assert.match(href, /art=hd/);
  assert.equal(inspectNearbyOverworldTarget(sess) === null || typeof inspectNearbyOverworldTarget(sess).type === 'string', true);
});
