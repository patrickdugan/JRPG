import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { ENCOUNTERS, isBossEncounter } from '../content/encounters.mjs';

const surfaces = [
  ['campaign.html', 'campaign.js', 'exploration'],
  ['battle.html', 'battle.js', null],
  ['action-campaign-battle.html', 'action-campaign-battle.js', null],
  ['action-slice.html', 'action-slice.js', 'exploration'],
  ['camp.html', 'camp.js', 'exploration'],
  ['index.html', 'title.js', 'exploration'],
  ['training.html', 'game.js', 'battle'],
  ['credits.html', 'credits.js', 'exploration'],
];

function source(name) {
  return readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
}

test('every playable browser surface exposes one accessible shared sound control set', () => {
  for (const [htmlName, controllerName, loop] of surfaces) {
    const html = source(htmlName);
    const controller = source(controllerName);
    for (const id of ['audioToggle', 'audioVolume', 'audioStatus']) {
      assert.equal([...html.matchAll(new RegExp(`id=["']${id}["']`, 'g'))].length, 1, `${htmlName} #${id}`);
    }
    assert.match(html, /for=["']audioVolume["']/);
    assert.match(html, /class=["']audio-controls["'][^>]*role=["']group["']/);
    assert.match(html, /id=["']audioVolume["'][^>]*type=["']range["'][^>]*min=["']0["'][^>]*max=["']1["']/);
    assert.match(html, /id=["']audioStatus["'][^>]*role=["']status["'][^>]*aria-live=["']polite["']/);
    assert.match(html, /href=["']audio-controls\.css["']/);
    assert.match(controller, /import \{ mountAudioControls \} from '\.\/audio-controls\.mjs';/);
    assert.match(controller, /mountAudioControls\(/);
    if (loop) assert.match(controller, new RegExp(`desiredLoop: '${loop}'`));
  }
});

test('boss score classification identifies exactly the ten authored boss formats', () => {
  assert.deepEqual(
    ENCOUNTERS.filter(isBossEncounter).map((encounter) => encounter.id),
    [
      'c1-tithe-hound',
      'fp1-mateus',
      'c3-captain-kaji',
      'c4-widow-of-fog',
      'c5-furnace-abbot',
      'c6-ujiro',
      'c7-bell-warden-chiyo',
      'c8-lady-enma',
      'c9-yearless-bell',
      'c9-kurozane',
    ],
  );
  assert.ok(ENCOUNTERS.every((encounter) => encounter.bossMechanic));
  assert.equal(isBossEncounter({ format: 'teaching-battle', bossMechanic: {} }), false);
});

test('audio hooks consume score metadata and fire transition cues outside animation frames', () => {
  const campaign = source('campaign.js');
  const battle = source('battle.js');
  const sceneDirection = campaign.slice(
    campaign.indexOf('function renderSceneDirection'),
    campaign.indexOf('function renderChapterList'),
  );
  assert.match(sceneDirection, /getSceneDirection\(beat\.id\)/);
  assert.match(campaign, /import \{ getSceneAudioPresentation \} from '\.\/scene-audio\.mjs';/);
  assert.match(sceneDirection, /getSceneAudioPresentation\(beat\.id\)/);
  assert.match(sceneDirection, /pageAudio\.setLoop\(audioPresentation\?\.loop \?\? 'exploration'\)/);
  assert.match(sceneDirection, /Procedural \$\{audioPresentation\.scoreLabel\}; ambience:/);
  assert.match(sceneDirection, /Direction: \$\{direction\.musicCue\}/);
  const animation = battle.slice(
    battle.indexOf('function startCombatAnimation'),
    battle.indexOf('function currentBattleAnimationFrame'),
  );
  for (const cue of ['combatGuard', 'combatCritical', 'combatHit']) {
    assert.match(animation, new RegExp(`pageAudio\\.playCue\\('${cue}'\\)`));
  }
  const heal = battle.slice(
    battle.indexOf('function startBattleHealSystemFeedback'),
    battle.indexOf('function startCombatAnimation'),
  );
  assert.match(heal, /createBattleHealFeedback\(\{/);
  assert.equal((heal.match(/pageAudio\.playCue\('combatHeal'\)/g) ?? []).length, 1,
    'the shared exact-heal seam owns one heal cue');
  assert.doesNotMatch(heal, /combatHit/);
  const manualItem = battle.slice(
    battle.indexOf("} else if (selectedCommand === 'item')"),
    battle.indexOf("} else if (selectedCommand === 'analyze')"),
  );
  assert.match(manualItem, /engine\.useItem/);
  assert.doesNotMatch(manualItem, /combatHit|startCombatAnimation/);
  const battleRender = battle.slice(battle.indexOf('function render()'), battle.indexOf('function executeRepeatPolicyCommand'));
  assert.doesNotMatch(battleRender, /pageAudio\.playCue/);

  const actionBattle = source('action-campaign-battle.js');
  assert.match(actionBattle, /desiredLoop: isBossEncounter\(session\.encounter\) \? 'boss' : 'battle'/);
  const actionConsume = actionBattle.slice(
    actionBattle.indexOf('function consumeSnapshotEvents'),
    actionBattle.indexOf('function formatComboReason'),
  );
  assert.match(actionConsume, /pageAudio\.playCue\(/);
  const actionRender = actionBattle.slice(
    actionBattle.indexOf('function renderDom('),
    actionBattle.indexOf('function restart('),
  );
  assert.doesNotMatch(actionRender, /pageAudio\.playCue/);
});

test('device audio preference is not part of recovery or run-proof authority', () => {
  const recovery = source('recovery-checkpoint.mjs');
  const receipt = source('run-receipt.mjs');
  const evidence = source('playtest-evidence.mjs');
  for (const proofSource of [recovery, receipt, evidence]) {
    assert.doesNotMatch(proofSource, /bells-black-chrysanthemum\.audio\.v1/);
    assert.doesNotMatch(proofSource, /AUDIO_PREFERENCE_KEY/);
  }
});

test('actual-browser smoke activates and adjusts audio on every responsive surface', () => {
  const smoke = source('tools/browser-smoke.py');
  assert.match(smoke, /audio_toggle\.click\(\)/);
  assert.match(smoke, /aria-pressed'\) === 'true'/);
  assert.match(smoke, /get_by_label\("Volume", exact=True\)/);
  assert.match(smoke, /audio_volume\.fill\("0\.35"\)/);
  assert.match(smoke, /includes\('playing at 35%'\)/);
  assert.match(smoke, /audio_surfaces\[path\] =/);
  assert.match(smoke, /audio_surfaces=audio_surfaces/);
});
