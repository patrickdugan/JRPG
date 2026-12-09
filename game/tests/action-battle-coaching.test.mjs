import assert from 'node:assert/strict';
import test from 'node:test';

import {
  OPENING_ACTION_ENCOUNTER_IDS,
  getActionBattleCoaching,
  isOpeningActionEncounter,
} from '../action-battle-coaching.mjs';
import { ENCOUNTERS } from '../content/encounters.mjs';

test('opening encounters publish concise controls and encounter-specific counterplay', () => {
  const bailiff = getActionBattleCoaching('prologue-ashen-bailiff');
  assert.match(bailiff.title, /Survive/u);
  assert.match(bailiff.summary, /three completed attacks/u);
  assert.equal(bailiff.steps.length, 3);

  const hound = getActionBattleCoaching('c1-tithe-hound');
  assert.match(hound.summary, /exposes the Hound’s seal/u);
  assert.match(hound.summary, /Aya heals from reserve/u);
  assert.equal(Object.isFrozen(hound), true);
  assert.equal(Object.isFrozen(hound.steps), true);
});

test('coaching names the interrupt read where the encounter teaches it', () => {
  assert.match(getActionBattleCoaching('c1-ash-wisps').steps[0], /charge glows: an art breaks the charge/u);
  assert.match(getActionBattleCoaching('c1-tithe-hound').steps[0], /break its long wind-up/u);
  assert.match(getActionBattleCoaching('c3-captain-kaji').steps.join(' '), /poise pips/u);
});

test('Mateus coaching follows the visible phase and ward state', () => {
  const first = getActionBattleCoaching('fp1-mateus', {
    bossPhase: { phaseId: 'phase-1' },
    kernel: { actors: [] },
  });
  assert.match(first.title, /Force the ward phase/u);
  assert.match(first.summary, /roughly half health/u);

  const ward = getActionBattleCoaching('fp1-mateus', {
    bossPhase: { phaseId: 'phase-2' },
    kernel: {
      actors: [{
        id: 'blood-ward-west-1',
        faction: 'enemy',
        hp: 96,
      }],
    },
  });
  assert.match(ward.title, /Break the Blood Wards/u);
  assert.match(ward.steps.join(' '), /Crimson Litany/u);

  const surrender = getActionBattleCoaching('fp1-mateus', {
    outcome: 'victory',
    bossPhase: { phaseId: 'phase-2' },
    kernel: { actors: [] },
  });
  assert.match(surrender.title, /yields alive/u);
});

test('the first-clear ready gate covers exactly the seven opening action encounters', () => {
  assert.deepEqual(OPENING_ACTION_ENCOUNTER_IDS, [
    'prologue-ashen-bailiff',
    'c1-cinder-hounds',
    'c1-ash-wisps',
    'c1-tithe-hound',
    'fp1-cedar-path',
    'fp1-flooded-archive',
    'fp1-mateus',
  ]);
  assert.equal(OPENING_ACTION_ENCOUNTER_IDS.every(isOpeningActionEncounter), true);
  assert.equal(isOpeningActionEncounter('c3-dock-patrol'), false);
  assert.equal(Object.isFrozen(OPENING_ACTION_ENCOUNTER_IDS), true);
});

test('all 23 authored encounters provide tailored non-generic counterplay coaching', () => {
  const fallback = getActionBattleCoaching('unknown-encounter-id');
  assert.equal(fallback.title, 'Fight, read, recover');
  assert.equal(ENCOUNTERS.length, 23);
  for (const encounter of ENCOUNTERS) {
    const coaching = getActionBattleCoaching(encounter.id);
    assert.notEqual(coaching.title, fallback.title, `${encounter.id} should not fall back to generic BASE coaching`);
    assert.ok(coaching.summary.length > 20, `${encounter.id} needs an authored summary`);
    assert.equal(coaching.steps.length, 3, `${encounter.id} should list 3 concise steps`);
    assert.equal(Object.isFrozen(coaching), true);
  }
});

test('late boss coaching adapts to live boss phases and victory beats', () => {
  assert.match(getActionBattleCoaching('c5-furnace-abbot', { bossPhase: { phaseId: 'sigil-break' } }).title, /prison locks/u);
  assert.match(getActionBattleCoaching('c8-lady-enma', { bossPhase: { phaseId: 'cinder-wing' } }).title, /Cinder Parasol Wing/u);
  assert.match(getActionBattleCoaching('c8-lady-enma', { outcome: 'victory' }).title, /Three Terms/u);
  assert.match(getActionBattleCoaching('c9-kurozane', { bossPhase: { phaseId: 'bell' } }).title, /bell-phase ring/u);
  assert.match(getActionBattleCoaching('c9-kurozane', { bossPhase: { phaseId: 'dawn' } }).title, /dawn recovery/u);
  assert.match(getActionBattleCoaching('c9-kurozane', { outcome: 'victory' }).title, /Evacuate/u);
});
