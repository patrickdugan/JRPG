import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CAMPAIGN_ATLAS_ACTS,
  CAMPAIGN_ATLAS_EDGES,
  CAMPAIGN_ATLAS_MAPS,
  CAMPAIGN_ATLAS_SUMMARY,
  OVERWORLD_HEIGHT,
  OVERWORLD_WIDTH,
  getAtlasMap,
  getStoryworldDynamicsSummary,
} from '../content/campaign-atlas.mjs';
import { ENCOUNTER_ROAMING_DIALOGUES, getRoamingDialogue } from '../content/roaming-dialogues.mjs';
import { LEVELS } from '../content/levels.mjs';
import { ENCOUNTERS } from '../content/encounters.mjs';
import { STORYWORLD_CLUSTERS } from '../content/storyworld-encounters.generated.mjs';
import { isOverworldTileOpen } from '../overworld-runtime.mjs';
import { createStoryworldState } from '../storyworld-runtime.mjs';

function bfsReachable(map) {
  const start = `${map.spawn.x},${map.spawn.y}`;
  const seen = new Set([start]);
  const queue = [{ x: map.spawn.x, y: map.spawn.y }];
  while (queue.length) {
    const cur = queue.shift();
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const k = `${nx},${ny}`;
      if (!seen.has(k) && isOverworldTileOpen(map, nx, ny)) {
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return seen;
}

test('Campaign Atlas unifies all 5 Acts + Epilogue, all 48 20x12 top-down maps, all 23 encounters, and all 12 Storyworld clusters', () => {
  assert.equal(CAMPAIGN_ATLAS_ACTS.length, 6);
  assert.equal(CAMPAIGN_ATLAS_MAPS.length, LEVELS.length);
  assert.equal(CAMPAIGN_ATLAS_SUMMARY.mapCount, 48);
  assert.equal(CAMPAIGN_ATLAS_SUMMARY.encounterSpawnCount, ENCOUNTERS.length);
  assert.equal(CAMPAIGN_ATLAS_SUMMARY.storyworldClusterCount, STORYWORLD_CLUSTERS.length);
  assert.ok(CAMPAIGN_ATLAS_SUMMARY.totalPlacedNpcs >= 55);

  // Verify every single canonical encounter is spawned on at least one map
  const spawnedEncs = new Set(CAMPAIGN_ATLAS_MAPS.flatMap((m) => m.combatSpawns.map((s) => s.encounterId)));
  for (const enc of ENCOUNTERS) {
    assert.ok(spawnedEncs.has(enc.id), `Encounter ${enc.id} must have a roaming spawn on a 2D map`);
    assert.ok(ENCOUNTER_ROAMING_DIALOGUES[enc.id], `Encounter ${enc.id} must have preCombat/postVictory dialogue`);
  }

  // Verify every single Storyworld cluster is anchored on a 2D map
  const anchoredClusters = new Set(CAMPAIGN_ATLAS_MAPS.flatMap((m) => m.storyworldAnchors.map((a) => a.clusterId)));
  for (const cluster of STORYWORLD_CLUSTERS) {
    assert.ok(anchoredClusters.has(cluster.id), `Storyworld cluster ${cluster.id} must be anchored on a 2D map`);
  }
});

test('every enriched 20x12 map keeps spawn, NPCs, combat spawns, Storyworld anchors, and exits open & reachable', () => {
  for (const map of CAMPAIGN_ATLAS_MAPS) {
    assert.equal(map.width, OVERWORLD_WIDTH);
    assert.equal(map.height, OVERWORLD_HEIGHT);
    assert.equal(isOverworldTileOpen(map, map.spawn.x, map.spawn.y), true, `${map.id} spawn must be open`);
    const reachable = bfsReachable(map);

    for (const npc of map.npcs) {
      assert.equal(reachable.has(npc.at), true, `${map.id} NPC ${npc.id} at ${npc.at} must be reachable`);
      const dlg = getRoamingDialogue({ mapId: map.id, npcId: npc.id, interactableId: npc.linkedInteractableId });
      assert.ok(dlg.lines.length >= 1, `${map.id} NPC ${npc.id} must resolve dialogue`);
    }
    for (const spawn of map.combatSpawns) {
      assert.equal(reachable.has(spawn.at), true, `${map.id} combat spawn ${spawn.encounterId} at ${spawn.at} must be reachable`);
    }
    for (const anchor of map.storyworldAnchors) {
      assert.equal(reachable.has(anchor.at), true, `${map.id} Storyworld anchor ${anchor.clusterId} at ${anchor.at} must be reachable`);
    }
    for (const exit of map.exits) {
      assert.ok(getAtlasMap(exit.destinationLevelId), `${map.id} exit ${exit.id} destination missing`);
      assert.equal(reachable.has(exit.at), true, `${map.id} exit ${exit.id} at ${exit.at} must be reachable`);
    }
  }
});

test('Campaign Atlas includes explicit sequential and Act III/IV Salt, Ash, Paper branching edges and 5 causal strands', () => {
  const edgeKinds = new Set(CAMPAIGN_ATLAS_EDGES.map((e) => e.kind));
  for (const required of ['sequential', 'branch-salt', 'branch-ash', 'branch-paper', 'branch-local', 'return']) {
    assert.ok(edgeKinds.has(required), `Missing edge kind ${required}`);
  }
  const sw = createStoryworldState({ runId: 'atlas-test' });
  const summary = getStoryworldDynamicsSummary(sw);
  assert.equal(summary.strands.length, 5);
  assert.deepEqual(summary.strands.map((s) => s.id), ['legitimacy', 'consent', 'accountability', 'regional', 'kurozane']);
});
