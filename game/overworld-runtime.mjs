/**
 * Pure, DOM-free 2D Top-Down Overworld Roaming & Campaign Atlas Runtime.
 *
 * Bridges the 48 enriched 2D top-down maps (`campaign-atlas.mjs`), trailing
 * party formations, in-map NPC & boss dialogues (`roaming-dialogues.mjs`),
 * Storyworld dynamics (`storyworld-runtime.mjs`), and seamless roaming-to-
 * side-scrolling action combat handoffs (`action-campaign-battle.html`).
 */

import { CAMPAIGN } from './content/campaign.mjs';
import { TERRAIN_TAGS } from './content/levels.mjs';
import {
  CAMPAIGN_ATLAS_ACTS,
  CAMPAIGN_ATLAS_EDGES,
  CAMPAIGN_ATLAS_MAPS,
  getAtlasEdgesFrom,
  getAtlasMap,
  getStoryworldDynamicsSummary,
} from './content/campaign-atlas.mjs';
import { getRoamingDialogue } from './content/roaming-dialogues.mjs';
import { getEncounter } from './content/encounters.mjs';
import { getFieldInteractionCopy } from './content/field-interaction-copy.mjs';
import {
  advanceStoryworldEncounter,
  beginStoryworldEncounter,
  chooseStoryworldOption,
  deriveStoryworldProjection,
  getStoryworldProgress,
} from './storyworld-runtime.mjs';
import { getEncounterWinCount } from './advancement.mjs';

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

const DIR_DELTAS = Object.freeze({
  north: [0, -1],
  east: [1, 0],
  south: [0, 1],
  west: [-1, 0],
  'north-east': [1, -1],
  'north-west': [-1, -1],
  'south-east': [1, 1],
  'south-west': [-1, 1],
});

function keyStr(x, y) {
  return `${x},${y}`;
}

function parseKey(key) {
  const [x, y] = String(key).split(',').map(Number);
  return { x, y };
}

export function facingFromDelta(dx, dy, fallback = 'south') {
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx > 0) return 'east';
    if (dx < 0) return 'west';
  }
  if (dy > 0) return 'south';
  if (dy < 0) return 'north';
  return fallback;
}

export function isOverworldTileOpen(map, x, y) {
  if (!map || !Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
  const k = keyStr(x, y);
  if (map.blocked.includes(k)) return false;
  const tile = map.terrain.find((t) => t.at === k);
  if (tile && TERRAIN_TAGS[tile.tag]?.passable === false) return false;
  return true;
}

/** Build the exact side-scrolling action combat URL launched from the 2D roaming screen. */
export function buildOverworldBattleHref({
  encounterId,
  mapId,
  beatId = '',
  hdArt = true,
  returnPage = 'overworld.html',
} = {}) {
  const params = new URLSearchParams();
  params.set('encounter', encounterId);
  params.set('mode', 'campaign');
  if (hdArt) params.set('art', 'hd');
  if (beatId) params.set('beat', beatId);
  params.set('return', `${returnPage}?map=${mapId}&afterBattle=${encounterId}`);
  return `action-campaign-battle.html?${params.toString()}`;
}

export function createOverworldSession({
  mapId = 'hsh-river-lane',
  leaderId = null,
  visitedMapIds = [],
  consumedInteractables = {},
  clearedEncounters = [],
  storyworldState = null,
  advancementState = null,
  atlasExplorerMode = false,
  hdCombatArt = true,
} = {}) {
  const map = getAtlasMap(mapId) ?? CAMPAIGN_ATLAS_MAPS[0];
  const party = [...(map.party ?? ['ren'])];
  const chosenLeader = leaderId && party.includes(leaderId) ? leaderId : party[0];
  const startPos = { x: map.spawn.x, y: map.spawn.y };
  const trail = [startPos];
  const clearedSet = new Set(clearedEncounters);
  if (advancementState?.encounterWins) {
    for (const [eid, wins] of Object.entries(advancementState.encounterWins)) {
      if (wins > 0) clearedSet.add(eid);
    }
  }

  return deepFreeze({
    mapId: map.id,
    position: startPos,
    facing: map.spawn.facing && ['north', 'east', 'south', 'west'].includes(map.spawn.facing)
      ? map.spawn.facing
      : 'south',
    leaderId: chosenLeader,
    party,
    trail,
    visitedMapIds: [...new Set([map.id, ...visitedMapIds])],
    consumedInteractables: Object.fromEntries(
      Object.entries(consumedInteractables).map(([k, v]) => [k, [...new Set(v)]]),
    ),
    clearedEncounters: [...clearedSet],
    patrolTick: 0,
    atlasExplorerMode: Boolean(atlasExplorerMode),
    hdCombatArt: Boolean(hdCombatArt),
    activeDialogue: null,
    activeStoryworldClusterId: null,
    pendingBattleLaunch: null,
    lastNotice: `Entered ${map.name} (${map.chapterTitle}).`,
    revision: 0,
  });
}

export function getActiveCombatSpawns(session, map = getAtlasMap(session.mapId)) {
  if (!map) return [];
  const cleared = new Set(session.clearedEncounters);
  return map.combatSpawns.map((spawn) => {
    const defeated = cleared.has(spawn.encounterId);
    const patrolIdx = spawn.patrol.length > 1
      ? session.patrolTick % spawn.patrol.length
      : 0;
    const pos = parseKey(spawn.patrol[patrolIdx] ?? spawn.at);
    return {
      ...spawn,
      x: pos.x,
      y: pos.y,
      at: keyStr(pos.x, pos.y),
      defeated,
    };
  });
}

export function enterOverworldMap(session, targetMapId, { entryPos = null, notice = null } = {}) {
  const map = getAtlasMap(targetMapId);
  if (!map) return { ok: false, reason: `Unknown map ${targetMapId}`, session };
  const pos = entryPos && isOverworldTileOpen(map, entryPos.x, entryPos.y)
    ? { x: entryPos.x, y: entryPos.y }
    : { x: map.spawn.x, y: map.spawn.y };
  const party = [...(map.party ?? ['ren'])];
  const leaderId = party.includes(session.leaderId) ? session.leaderId : party[0];
  const next = deepFreeze({
    ...session,
    mapId: map.id,
    position: pos,
    facing: ['north', 'east', 'south', 'west'].includes(map.spawn.facing) ? map.spawn.facing : 'south',
    leaderId,
    party,
    trail: [pos],
    visitedMapIds: [...new Set([...session.visitedMapIds, map.id])],
    activeDialogue: null,
    activeStoryworldClusterId: null,
    pendingBattleLaunch: null,
    lastNotice: notice ?? `Entered ${map.name} — ${map.objective}`,
    revision: session.revision + 1,
  });
  return { ok: true, map, session: next };
}

/**
 * Evaluate what entity is directly in front of or adjacent to the player so
 * the roaming HUD can show an exact `[X]` prompt and pressing Interact acts cleanly.
 */
export function inspectNearbyOverworldTarget(session, storyworldState = null) {
  const map = getAtlasMap(session.mapId);
  if (!map) return null;
  const { x, y } = session.position;
  const [fdx, fdy] = DIR_DELTAS[session.facing] ?? [0, 1];
  const frontX = x + fdx;
  const frontY = y + fdy;

  const isClose = (tx, ty) => Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= 1;
  const priorityScore = (tx, ty) => (tx === x && ty === y ? 0 : tx === frontX && ty === frontY ? 1 : 2);

  const candidates = [];

  // 1. Live uncleared combat spawns (bosses & enemy patrols -> launch side-scrolling combat!)
  for (const spawn of getActiveCombatSpawns(session, map)) {
    if (isClose(spawn.x, spawn.y)) {
      candidates.push({
        type: 'combat-spawn',
        priority: priorityScore(spawn.x, spawn.y) + (spawn.defeated ? 20 : 0),
        target: spawn,
        label: spawn.defeated
          ? `Inspect aftermath: ${spawn.name}`
          : spawn.nonCombat
            ? `Begin: ${spawn.name}`
            : `Confront ${spawn.isBoss ? 'Boss' : 'Patrol'}: ${spawn.name}`,
      });
    }
  }

  // 2. Storyworld Decision Shrines / Councils
  for (const anchor of map.storyworldAnchors) {
    if (isClose(anchor.x, anchor.y)) {
      const progress = storyworldState ? getStoryworldProgress(storyworldState, anchor.clusterId) : null;
      const done = progress?.complete === true;
      candidates.push({
        type: 'storyworld-anchor',
        priority: priorityScore(anchor.x, anchor.y) + (done ? 18 : 1),
        target: anchor,
        label: done ? `Review decision: ${anchor.title}` : `Convene Storyworld: ${anchor.title}`,
      });
    }
  }

  // 3. Roaming NPCs & Companions
  for (const npc of map.npcs) {
    if (isClose(npc.x, npc.y)) {
      candidates.push({
        type: 'npc',
        priority: priorityScore(npc.x, npc.y) + 2,
        target: npc,
        label: `Talk: ${npc.name}`,
      });
    }
  }

  // 4. Authored map interactables (carts, ledgers, levers, doors, chests, nodes)
  const consumedHere = new Set(session.consumedInteractables[map.id] ?? []);
  for (const item of map.interactables) {
    const p = parseKey(item.at);
    if (isClose(p.x, p.y)) {
      const copy = getFieldInteractionCopy(map.id, item.id);
      candidates.push({
        type: 'interactable',
        priority: priorityScore(p.x, p.y) + (consumedHere.has(item.id) ? 14 : 3),
        target: { ...item, x: p.x, y: p.y, copy },
        label: `${consumedHere.has(item.id) ? 'Review' : 'Inspect'}: ${copy.label}`,
      });
    }
  }

  // 5. Map Exits & Branching Transitions
  for (const exit of map.exits) {
    const p = parseKey(exit.at);
    if (isClose(p.x, p.y)) {
      const dest = getAtlasMap(exit.destinationLevelId);
      candidates.push({
        type: 'exit',
        priority: priorityScore(p.x, p.y) + 4,
        target: { ...exit, x: p.x, y: p.y, destinationName: dest?.name ?? exit.destinationLevelId },
        label: `Travel -> ${dest?.name ?? exit.destinationLevelId}`,
      });
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0] ?? null;
}

/**
 * Check whether an exit's condition is currently satisfied (or unlocked via Atlas Explorer mode).
 */
export function isOverworldExitUnlocked(session, exit, storyworldState = null) {
  if (!exit?.condition) return true;
  if (session.atlasExplorerMode) return true;
  const map = getAtlasMap(session.mapId);
  const consumedHere = new Set(session.consumedInteractables[map?.id ?? ''] ?? []);
  const clearedEncs = new Set(session.clearedEncounters);
  const cond = exit.condition;

  // Map combat clears to common exit conditions
  const mapEncsCleared = (map?.combatSpawns ?? []).every((s) => clearedEncs.has(s.encounterId));
  if (
    [
      'survived-three-activations', 'route-encounters-cleared', 'boss-resolved',
      'fp1-cedar-path-cleared', 'fp1-flooded-archive-cleared', 'mateus-yields',
      'witnesses-escorted', 'kaji-disarmed-and-witnesses-safe', 'widow-names-returned',
      'furnace-route-open', 'clerks-pursue', 'copies-preserved', 'three-print-blocks-preserved',
      'all-prisoners-extracted', 'ash-garrison-released', 'three-archive-nodes-broken',
      'kurozane-defeated-and-records-secured', 'bell-room-key',
    ].includes(cond)
  ) {
    return mapEncsCleared;
  }

  // Interaction-based exits unlock once the player interacts with the map's key interactables
  if (consumedHere.size > 0) {
    if (cond === 'inspect-supply-cart') return consumedHere.has('supply-cart');
    if (cond === 'cell-lever-pulled') return consumedHere.has('cell-lever');
    if (cond === 'medicine-delivered') return consumedHere.has('mori-house-door');
    if (cond === 'families-at-river') return consumedHere.has('river-checkpoint');
    if (cond === 'records-compared') return consumedHere.has('register-table');
    if (cond === 'inspect-varga-mark') return consumedHere.has('varga-mark');
    if (cond === 'lise-key-used') return consumedHere.has('rear-lock') || consumedHere.has('hidden-key-screen');
    if (cond === 'testimony-table-opened') return consumedHere.has('testimony-table');
    if (cond === 'cipher-recorded') return consumedHere.has('customs-ledger');
    if (cond === 'nagi-bargain-accepted') return consumedHere.has('fisher-council');
    if (cond === 'survivor-choice-complete') return consumedHere.has('survivor-hold');
    if (cond === 'requisition-marks-recorded') return consumedHere.has('coal-ledger');
    if (cond === 'rescue-route-chosen') return consumedHere.has('hushroad-map');
    if (cond === 'former-retainer-scene-complete') return consumedHere.has('former-retainer');
    if (cond === 'archive-runners-confirmed') return consumedHere.has('archive-runner-table');
    if (cond === 'evacuation-boats-confirmed') return consumedHere.has('boat-council');
    if (cond === 'medical-tents-confirmed') return consumedHere.has('medical-tent-list');
    if (cond === 'ujiro-custody-scene-complete') return consumedHere.has('ujiro-ledger');
    if (cond === 'spine-nodes-broken') return consumedHere.has('spine-node-a') && consumedHere.has('spine-node-b');
    if (cond === 'supplies-delivered') return consumedHere.has('medical-crate-a') && consumedHere.has('medical-crate-b');
  }

  // Fallback for multi-interactable conditions: all non-optional interactables on map consumed
  const requiredItems = (map?.interactables ?? []).filter((i) => !i.optional);
  if (requiredItems.length > 0 && requiredItems.every((i) => consumedHere.has(i.id))) return true;
  if (storyworldState && cond === 'lantern-route-chosen') {
    return (storyworldState.records ?? []).some((r) => r.clusterId === 'sw3-sayos-warehouse-conditions' && r.phase === 'complete');
  }
  return false;
}

/**
 * Move the roaming party leader one exact step. Stepping directly onto an
 * active enemy patrol or boss opens its confrontation dialogue / battle launch!
 */
export function moveOverworldPlayer(session, dx, dy, { storyworldState = null } = {}) {
  if (session.activeDialogue || session.activeStoryworldClusterId) {
    return { moved: false, event: 'ui-open', session };
  }
  const map = getAtlasMap(session.mapId);
  if (!map) return { moved: false, event: 'no-map', session };

  const facing = facingFromDelta(dx, dy, session.facing);
  const nx = session.position.x + Math.sign(dx);
  const ny = session.position.y + Math.sign(dy);

  // Diagonal corner-cutting guard
  if (dx !== 0 && dy !== 0) {
    if (!isOverworldTileOpen(map, session.position.x + Math.sign(dx), session.position.y)
      || !isOverworldTileOpen(map, session.position.x, session.position.y + Math.sign(dy))) {
      return {
        moved: false,
        event: 'blocked-corner',
        session: deepFreeze({ ...session, facing, revision: session.revision + 1 }),
      };
    }
  }

  if (!isOverworldTileOpen(map, nx, ny)) {
    return {
      moved: false,
      event: 'blocked',
      session: deepFreeze({ ...session, facing, revision: session.revision + 1 }),
    };
  }

  // Stepping directly onto an uncleared roaming enemy/boss triggers confrontation -> side-scrolling combat!
  const activeSpawns = getActiveCombatSpawns(session, map);
  const bumpedSpawn = activeSpawns.find((s) => !s.defeated && s.x === nx && s.y === ny);
  if (bumpedSpawn) {
    const faced = deepFreeze({ ...session, facing, revision: session.revision + 1 });
    return triggerCombatConfrontation(faced, bumpedSpawn, { storyworldState });
  }

  // Don't walk straight through solid NPCs; face them instead so `[X]` talks cleanly
  const bumpedNpc = map.npcs.find((n) => n.x === nx && n.y === ny);
  if (bumpedNpc) {
    return {
      moved: false,
      event: 'bumped-npc',
      npc: bumpedNpc,
      session: deepFreeze({
        ...session,
        facing,
        lastNotice: `Facing ${bumpedNpc.name} — press X / Enter to talk.`,
        revision: session.revision + 1,
      }),
    };
  }

  const nextPos = { x: nx, y: ny };
  const trail = [nextPos, ...session.trail.filter((p, idx) => idx < 7 && (p.x !== nx || p.y !== ny))].slice(0, 7);
  const nextPatrolTick = (session.patrolTick + 1) % 60;

  let next = deepFreeze({
    ...session,
    position: nextPos,
    facing,
    trail,
    patrolTick: nextPatrolTick,
    lastNotice: `${map.name} (${nx + 1}, ${ny + 1})`,
    revision: session.revision + 1,
  });

  // Stepping directly onto an unlocked exit prompts or transitions cleanly
  const steppedExit = map.exits.find((e) => {
    const ep = parseKey(e.at);
    return ep.x === nx && ep.y === ny;
  });
  if (steppedExit) {
    const unlocked = isOverworldExitUnlocked(next, steppedExit, storyworldState);
    if (unlocked) {
      const dest = getAtlasMap(steppedExit.destinationLevelId);
      next = deepFreeze({
        ...next,
        lastNotice: `At threshold to ${dest?.name ?? steppedExit.destinationLevelId} — press X / Enter to cross.`,
      });
    } else {
      next = deepFreeze({
        ...next,
        lastNotice: `Exit to ${getAtlasMap(steppedExit.destinationLevelId)?.name ?? steppedExit.destinationLevelId} locked (${steppedExit.condition}).`,
      });
    }
  }

  return { moved: true, event: 'moved', session: next };
}

export function triggerCombatConfrontation(session, spawn, { storyworldState = null } = {}) {
  const map = getAtlasMap(session.mapId);
  const cleared = session.clearedEncounters.includes(spawn.encounterId);
  const projection = storyworldState ? deriveStoryworldProjection(storyworldState) : null;
  const dialogue = getRoamingDialogue({
    mapId: map.id,
    encounterId: spawn.encounterId,
    encounterCleared: cleared,
    storyworldProjection: projection,
  });
  const beatId = map.beatIds[0] ?? '';
  const battleHref = cleared
    ? null
    : buildOverworldBattleHref({
      encounterId: spawn.encounterId,
      mapId: map.id,
      beatId,
      hdArt: session.hdCombatArt,
    });

  const next = deepFreeze({
    ...session,
    activeDialogue: {
      ...dialogue,
      lineIndex: 0,
      battleHref,
      spawnId: spawn.id,
      encounterId: spawn.encounterId,
    },
    pendingBattleLaunch: battleHref ? { encounterId: spawn.encounterId, href: battleHref, name: spawn.name } : null,
    lastNotice: cleared
      ? `${spawn.name} already resolved.`
      : `Confronting ${spawn.name} — finish dialogue to spawn side-scrolling combat!`,
    revision: session.revision + 1,
  });
  return { moved: false, event: 'combat-confrontation', battleHref, session: next };
}

/** Execute primary roaming interaction (`X` / `Enter` / `Space` / Click). */
export function interactOverworld(session, { storyworldState = null } = {}) {
  // If a dialogue box is already open, advance it — and launch side-scrolling combat on the final line!
  if (session.activeDialogue) {
    const dlg = session.activeDialogue;
    if (dlg.lineIndex + 1 < dlg.lines.length) {
      return {
        action: 'dialogue-advance',
        session: deepFreeze({
          ...session,
          activeDialogue: { ...dlg, lineIndex: dlg.lineIndex + 1 },
          revision: session.revision + 1,
        }),
      };
    }
    // Dialogue finished: if it's a combat confrontation, return launchBattleHref!
    if (dlg.battleHref) {
      return {
        action: 'launch-side-scrolling-battle',
        battleHref: dlg.battleHref,
        encounterId: dlg.encounterId,
        session: deepFreeze({
          ...session,
          activeDialogue: null,
          lastNotice: `Spawning side-scrolling action combat: ${dlg.title}`,
          revision: session.revision + 1,
        }),
      };
    }
    return {
      action: 'dialogue-close',
      session: deepFreeze({
        ...session,
        activeDialogue: null,
        pendingBattleLaunch: null,
        revision: session.revision + 1,
      }),
    };
  }

  const nearby = inspectNearbyOverworldTarget(session, storyworldState);
  if (!nearby) {
    return {
      action: 'none',
      session: deepFreeze({
        ...session,
        lastNotice: 'Nothing within reach. Walk next to a character, enemy, lantern, or exit.',
        revision: session.revision + 1,
      }),
    };
  }

  const map = getAtlasMap(session.mapId);
  const projection = storyworldState ? deriveStoryworldProjection(storyworldState) : null;

  if (nearby.type === 'combat-spawn') {
    const res = triggerCombatConfrontation(session, nearby.target, { storyworldState });
    return { action: 'dialogue-open', battleHref: res.battleHref, session: res.session };
  }

  if (nearby.type === 'storyworld-anchor') {
    return {
      action: 'storyworld-open',
      clusterId: nearby.target.clusterId,
      session: deepFreeze({
        ...session,
        activeStoryworldClusterId: nearby.target.clusterId,
        lastNotice: `Storyworld decision: ${nearby.target.title}`,
        revision: session.revision + 1,
      }),
    };
  }

  if (nearby.type === 'npc') {
    const npc = nearby.target;
    const dialogue = getRoamingDialogue({
      mapId: map.id,
      npcId: npc.id,
      interactableId: npc.linkedInteractableId,
      storyworldProjection: projection,
    });
    const consumedMap = { ...session.consumedInteractables };
    if (npc.linkedInteractableId) {
      consumedMap[map.id] = [...new Set([...(consumedMap[map.id] ?? []), npc.linkedInteractableId])];
    }
    return {
      action: 'dialogue-open',
      session: deepFreeze({
        ...session,
        consumedInteractables: consumedMap,
        activeDialogue: { ...dialogue, lineIndex: 0 },
        lastNotice: `Speaking with ${npc.name}.`,
        revision: session.revision + 1,
      }),
    };
  }

  if (nearby.type === 'interactable') {
    const item = nearby.target;
    const consumedMap = {
      ...session.consumedInteractables,
      [map.id]: [...new Set([...(session.consumedInteractables[map.id] ?? []), item.id])],
    };
    const dialogue = getRoamingDialogue({
      mapId: map.id,
      interactableId: item.id,
      storyworldProjection: projection,
    });
    return {
      action: 'interactable-consumed',
      interactableId: item.id,
      session: deepFreeze({
        ...session,
        consumedInteractables: consumedMap,
        activeDialogue: { ...dialogue, lineIndex: 0 },
        lastNotice: item.copy.completion,
        revision: session.revision + 1,
      }),
    };
  }

  if (nearby.type === 'exit') {
    const exit = nearby.target;
    if (!isOverworldExitUnlocked(session, exit, storyworldState)) {
      return {
        action: 'exit-locked',
        condition: exit.condition,
        session: deepFreeze({
          ...session,
          lastNotice: `Route to ${exit.destinationName} is locked (${exit.condition}). Clear the local objective or encounter first.`,
          revision: session.revision + 1,
        }),
      };
    }
    const entered = enterOverworldMap(session, exit.destinationLevelId);
    return {
      action: 'map-transition',
      fromMapId: map.id,
      toMapId: exit.destinationLevelId,
      session: entered.session,
    };
  }

  return { action: 'none', session };
}

/**
 * Reconcile returning from `action-campaign-battle.html` after clearing a
 * side-scrolling combat encounter: records the win, displays post-battle
 * aftermath dialogue, and cues any post-boss Storyworld consequence hearing!
 */
export function handleOverworldBattleReturn(session, {
  encounterId,
  advancementState = null,
  storyworldState = null,
  forceVictory = false,
} = {}) {
  if (!encounterId) return { settled: false, session };
  const won = forceVictory || (advancementState && getEncounterWinCount(advancementState, encounterId) > 0);
  if (!won) {
    return {
      settled: false,
      session: deepFreeze({
        ...session,
        lastNotice: `Returned from ${getEncounter(encounterId)?.name ?? encounterId} — regroup and confront again when ready.`,
        revision: session.revision + 1,
      }),
    };
  }

  const map = getAtlasMap(session.mapId);
  const clearedEncounters = [...new Set([...session.clearedEncounters, encounterId])];
  const projection = storyworldState ? deriveStoryworldProjection(storyworldState) : null;
  const aftermathDialogue = getRoamingDialogue({
    mapId: map?.id ?? '',
    encounterId,
    encounterCleared: true,
    storyworldProjection: projection,
  });

  // Check whether clearing this boss opens a post-boss Storyworld consequence cluster on this map
  const spawn = map?.combatSpawns.find((s) => s.encounterId === encounterId);
  const afterClusterId = spawn?.storyworldAfterId ?? null;
  const afterClusterPending = afterClusterId
    && storyworldState
    && !getStoryworldProgress(storyworldState, afterClusterId)?.complete;

  return {
    settled: true,
    afterClusterId: afterClusterPending ? afterClusterId : null,
    session: deepFreeze({
      ...session,
      clearedEncounters,
      pendingBattleLaunch: null,
      activeDialogue: { ...aftermathDialogue, lineIndex: 0 },
      activeStoryworldClusterId: afterClusterPending ? afterClusterId : null,
      lastNotice: `Victory recorded: ${getEncounter(encounterId)?.name ?? encounterId}! Exits and aftermath updated.`,
      revision: session.revision + 1,
    }),
  };
}

/** Step a Storyworld cluster directly from the roaming screen & return updated states. */
export function applyOverworldStoryworldAction(session, storyworldState, { clusterId, optionId = null, action = 'advance' } = {}) {
  const cid = clusterId ?? session.activeStoryworldClusterId;
  if (!cid || !storyworldState) return { ok: false, session, storyworldState };
  const progress = getStoryworldProgress(storyworldState, cid);
  let result;
  if (optionId) {
    result = chooseStoryworldOption(storyworldState, cid, optionId);
  } else if (action === 'begin' || progress?.phase === 'unseen') {
    result = beginStoryworldEncounter(storyworldState, cid);
  } else {
    result = advanceStoryworldEncounter(storyworldState, cid);
  }
  if (!result?.ok) return { ok: false, code: result?.code, session, storyworldState };
  const completed = result.progress?.complete === true;
  const dynamics = getStoryworldDynamicsSummary(result.state);
  const nextSession = deepFreeze({
    ...session,
    activeStoryworldClusterId: completed ? null : cid,
    lastNotice: completed
      ? `Storyworld consequence recorded (${dynamics.activeTheaterLabel}).`
      : `Storyworld hearing active: ${result.progress?.cluster?.entry?.title ?? cid}.`,
    revision: session.revision + 1,
  });
  return { ok: true, completed, session: nextSession, storyworldState: result.state, dynamics };
}

/** Switch active roaming leader among unlocked party members on the current map. */
export function setOverworldLeader(session, memberId) {
  if (!session.party.includes(memberId) || session.leaderId === memberId) return session;
  return deepFreeze({
    ...session,
    leaderId: memberId,
    lastNotice: `${CAMPAIGN.cast?.[memberId]?.name ?? memberId} now leads the roaming party.`,
    revision: session.revision + 1,
  });
}

/** Compute live status of all 48 maps for rendering the interactive Campaign Atlas. */
export function getCampaignAtlasStatus(session, storyworldState = null) {
  const dynamics = storyworldState ? getStoryworldDynamicsSummary(storyworldState) : null;
  const visited = new Set(session.visitedMapIds);
  const cleared = new Set(session.clearedEncounters);
  const completedSw = new Set(dynamics?.completedClusterIds ?? []);
  const activeTheater = dynamics?.activeTheater ?? null;
  const omittedOp = dynamics?.omittedOperationId ?? null;

  const omittedMapIds = new Set();
  if (omittedOp === 'kozui-print-war') ['kzu-printmaker-lane', 'kzu-public-tribunal', 'kzu-archive-roof', 'kzu-canal-lock'].forEach((id) => omittedMapIds.add(id));
  if (omittedOp === 'nagi-sea-ledger') ['ngi-fishing-village', 'ngi-tide-caves', 'ngi-wrecked-carrack', 'ngi-storm-reef'].forEach((id) => omittedMapIds.add(id));
  if (omittedOp === 'sodegaura-lanterns') ['sdg-market-lane', 'sdg-customs-house', 'sdg-rain-docks', 'sdg-salt-warehouse'].forEach((id) => omittedMapIds.add(id));

  const nodes = CAMPAIGN_ATLAS_MAPS.map((map) => {
    const encountersTotal = map.combatSpawns.length;
    const encountersCleared = map.combatSpawns.filter((s) => cleared.has(s.encounterId)).length;
    const swTotal = map.storyworldAnchors.length;
    const swDone = map.storyworldAnchors.filter((a) => completedSw.has(a.clusterId)).length;
    const isCurrent = map.id === session.mapId;
    const isVisited = visited.has(map.id);
    const isOmitted = omittedMapIds.has(map.id);
    const matchesTheater = !activeTheater || !map.routeTheater || map.routeTheater === activeTheater;
    return {
      ...map,
      isCurrent,
      isVisited,
      isOmitted,
      matchesTheater,
      encountersTotal,
      encountersCleared,
      swTotal,
      swDone,
    };
  });

  return deepFreeze({
    acts: CAMPAIGN_ATLAS_ACTS,
    nodes,
    edges: CAMPAIGN_ATLAS_EDGES,
    dynamics,
    currentMapId: session.mapId,
    clearedEncounterCount: cleared.size,
    totalEncounterCount: 23,
    visitedMapCount: visited.size,
    totalMapCount: CAMPAIGN_ATLAS_MAPS.length,
  });
}
