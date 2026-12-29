/**
 * Playable 2D Top-Down Overworld Roaming & Interactive Campaign Atlas client.
 *
 * Connects all 48 enriched 2D top-down maps, PlayStation-density pixel sprites
 * (party v3, bespoke 10-boss v1, 20-role NPC v2, 32-enemy v3), dialogue portraits,
 * live Storyworld branching dynamics, and seamless roaming-to-side-scrolling
 * HD action combat launches (`action-campaign-battle.html`).
 */

import { CAMPAIGN } from './content/campaign.mjs';
import {
  CAMPAIGN_ATLAS_ACTS,
  CAMPAIGN_ATLAS_MAPS,
  CAMPAIGN_ATLAS_REGIONS,
  getAtlasEdgesFrom,
  getAtlasMap,
  getStoryworldDynamicsSummary,
} from './content/campaign-atlas.mjs';
import {
  applyOverworldStoryworldAction,
  buildOverworldBattleHref,
  createOverworldSession,
  enterOverworldMap,
  getActiveCombatSpawns,
  getCampaignAtlasStatus,
  handleOverworldBattleReturn,
  inspectNearbyOverworldTarget,
  interactOverworld,
  isOverworldExitUnlocked,
  isOverworldTileOpen,
  moveOverworldPlayer,
  setOverworldLeader,
  triggerCombatConfrontation,
} from './overworld-runtime.mjs';
import { mountAudioControls } from './audio-controls.mjs';
import { createAdvancementState, createAdvancementStorageAdapter } from './advancement.mjs';
import {
  createStoryworldState,
  createStoryworldStorageAdapter,
  getStoryworldProgress,
  getVisibleStoryworldOptions,
} from './storyworld-runtime.mjs';
import { createRunReceiptStorageAdapter } from './run-receipt.mjs';
import { getDefaultBrowserStorage } from './browser-storage.mjs';
import {
  PARTY_ATLAS,
  getPartyAtlasFrame,
  getPartyAtlasWalkFrame,
  partyAtlasImageHasExpectedSize,
} from './sprite-atlas.mjs';
import {
  BOSS_FIELD_ATLAS,
  bossFieldAtlasImageHasExpectedSize,
  getBossFieldFrame,
} from './boss-field-atlas.mjs';
import {
  NPC_FIELD_V2_ATLAS,
  getNpcFieldV2Frame,
  npcFieldV2AtlasImageHasExpectedSize,
} from './npc-field-atlas-v2.mjs';
import {
  COMBAT_CHARACTER_FIELD_ATLAS,
  combatCharacterFieldImageHasExpectedSize,
  getCombatCharacterFieldTemplateFrame,
} from './combat-character-field-atlas.mjs';
import {
  PARTY_PORTRAIT_ATLAS,
  getPartyPortraitFrame,
  hasPartyPortraitMember,
  partyPortraitImageHasExpectedSize,
} from './party-portrait-atlas.mjs';
import {
  BOSS_NPC_PORTRAIT_ATLAS,
  bossNpcPortraitAtlasHasExpectedSize,
  getBossNpcPortraitFrame,
} from './boss-npc-portraits.mjs';
import { WORLD_TILESET_ATLASES, worldTilesetImageHasExpectedSize } from './world-tileset-atlas.mjs';
import { FIELD_TERRAIN_ATLAS, fieldTerrainImageHasExpectedSize } from './field-terrain-atlas.mjs';
import {
  canDrawFieldTileLayout,
  drawFieldTileLayout,
  fieldTileLayoutPixelSize,
  resolveFieldTileLayout,
} from './field-tileset-presentation.mjs';
import { FIELD_PROP_ATLAS, fieldPropImageHasExpectedSize } from './field-prop-atlas.mjs';
import { drawFieldPropDressing, resolveFieldPropDressing } from './field-prop-dressing.mjs';
import {
  IMPERIAL_FIELD_PROP_V2,
  IMPERIAL_FIELD_TERRAIN_V2,
  IMPERIAL_THEME_AMBIENCE,
  IMPERIAL_WORLD_TILESET_V2,
  canDrawImperialTileLayoutV2,
  drawImperialPropDressingV2,
  drawImperialTileLayoutV2,
  imperialFieldPropsV2Ready,
  imperialFieldTerrainV2Ready,
  imperialLayoutPixelSizeV2,
  imperialWorldTilesV2Ready,
} from './imperial-tileset-v2.mjs';

const OVERWORLD_STORAGE_KEY = 'bells.overworld.session.v1';
const TILE_PX = 48;

const canvas = document.querySelector('#overworldCanvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const dlgCanvas = document.querySelector('#dlgPortraitCanvas');
const dlgCtx = dlgCanvas.getContext('2d');
dlgCtx.imageSmoothingEnabled = false;

const atlasCanvas = document.querySelector('#atlasCanvas');
const atlasCtx = atlasCanvas.getContext('2d');

const els = {
  actBadge: document.querySelector('#owActBadge'),
  mapTitle: document.querySelector('#owMapTitle'),
  mapSub: document.querySelector('#owMapSub'),
  toggleAtlasBtn: document.querySelector('#toggleAtlasBtn'),
  leaderSelect: document.querySelector('#owLeaderSelect'),
  toggleHdCombatBtn: document.querySelector('#toggleHdCombatBtn'),
  toggleExplorerBtn: document.querySelector('#toggleExplorerBtn'),
  promptPill: document.querySelector('#owPromptPill'),
  promptText: document.querySelector('#owPromptText'),
  battleFlash: document.querySelector('#owBattleFlash'),
  dialogueOverlay: document.querySelector('#dialogueOverlay'),
  dlgSpeaker: document.querySelector('#dlgSpeaker'),
  dlgMeta: document.querySelector('#dlgMeta'),
  dlgText: document.querySelector('#dlgText'),
  dlgAdvanceBtn: document.querySelector('#dlgAdvanceBtn'),
  dlgCloseBtn: document.querySelector('#dlgCloseBtn'),
  storyworldOverlay: document.querySelector('#storyworldOverlay'),
  swModalRole: document.querySelector('#swModalRole'),
  swModalTitle: document.querySelector('#swModalTitle'),
  swModalText: document.querySelector('#swModalText'),
  swModalReaction: document.querySelector('#swModalReaction'),
  swModalOptions: document.querySelector('#swModalOptions'),
  swModalStrandReadout: document.querySelector('#swModalStrandReadout'),
  swModalContinue: document.querySelector('#swModalContinue'),
  swModalClose: document.querySelector('#swModalClose'),
  dpad: document.querySelector('#owDpad'),
  interactBtn: document.querySelector('#owInteractBtn'),
  objectiveHeading: document.querySelector('#owObjectiveHeading'),
  routeBadge: document.querySelector('#owRouteBadge'),
  objectiveText: document.querySelector('#owObjectiveText'),
  statusLine: document.querySelector('#owStatusLine'),
  quickEntities: document.querySelector('#owQuickEntities'),
  progressCount: document.querySelector('#owProgressCount'),
  miniMeters: document.querySelector('#owMiniMeters'),
  atlasOverlay: document.querySelector('#atlasOverlay'),
  atlasActFilters: document.querySelector('#atlasActFilters'),
  closeAtlasBtn: document.querySelector('#closeAtlasBtn'),
  atlasNodeCard: document.querySelector('#atlasNodeCard'),
  atlasStrandsCard: document.querySelector('#atlasStrandsCard'),
};

const pageAudio = mountAudioControls({ desiredLoop: 'exploration' });
const storage = getDefaultBrowserStorage();
const advancementAdapter = createAdvancementStorageAdapter(storage);
const storyworldAdapter = createStoryworldStorageAdapter(storage);
const runReceiptAdapter = createRunReceiptStorageAdapter(storage);

const loadedAdv = advancementAdapter.load();
let advancementState = loadedAdv.ok ? loadedAdv.state : createAdvancementState();
const loadedReceipt = runReceiptAdapter.load();
const activeRunId = (loadedReceipt.ok && loadedReceipt.found && loadedReceipt.state.runId)
  ? loadedReceipt.state.runId
  : 'overworld-atlas-run';
const loadedSw = storyworldAdapter.load();
let storyworldState = (loadedSw.ok && loadedSw.found)
  ? loadedSw.state
  : createStoryworldState({ runId: activeRunId });

function loadSavedOverworldMeta() {
  try {
    const raw = storage?.getItem(OVERWORLD_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function persistOverworldMeta(sess) {
  try {
    storage?.setItem(OVERWORLD_STORAGE_KEY, JSON.stringify({
      mapId: sess.mapId,
      leaderId: sess.leaderId,
      visitedMapIds: sess.visitedMapIds,
      consumedInteractables: sess.consumedInteractables,
      clearedEncounters: sess.clearedEncounters,
      atlasExplorerMode: sess.atlasExplorerMode,
      hdCombatArt: sess.hdCombatArt,
    }));
  } catch {
    // Ignore denied storage gracefully
  }
}

const query = new URLSearchParams(window.location.search);
const savedMeta = loadSavedOverworldMeta();
const initialMapId = query.get('map') ?? savedMeta.mapId ?? 'hsh-river-lane';
const initialExplorer = query.get('explorer') === '1' || Boolean(savedMeta.atlasExplorerMode);

let session = createOverworldSession({
  mapId: initialMapId,
  leaderId: savedMeta.leaderId ?? null,
  visitedMapIds: savedMeta.visitedMapIds ?? [],
  consumedInteractables: savedMeta.consumedInteractables ?? {},
  clearedEncounters: savedMeta.clearedEncounters ?? [],
  storyworldState,
  advancementState,
  atlasExplorerMode: initialExplorer,
  hdCombatArt: savedMeta.hdCombatArt !== false,
});

// Reconcile return from side-scrolling action combat
const afterBattleId = query.get('afterBattle');
if (afterBattleId) {
  const ret = handleOverworldBattleReturn(session, {
    encounterId: afterBattleId,
    advancementState,
    storyworldState,
  });
  session = ret.session;
  persistOverworldMeta(session);
  try {
    const clean = new URL(window.location.href);
    clean.searchParams.delete('afterBattle');
    window.history.replaceState(null, '', clean.toString());
  } catch {
    // Ignore
  }
}

// Smooth walking & click-to-walk state
let walkUntilMs = 0;
let autoWalkQueue = [];
let lastAutoStepMs = 0;
let selectedAtlasMapId = session.mapId;
let atlasActFilter = 'all';
let battleTransitioning = false;

// Image loader helper
function loadAtlasImage(url, datasetKey, validateFn, onReady) {
  const img = new Image();
  img.decoding = 'async';
  const state = { img, ready: false };
  img.addEventListener('load', () => {
    state.ready = validateFn ? validateFn(img) : img.naturalWidth > 0;
    if (datasetKey) canvas.dataset[datasetKey] = state.ready ? 'ready' : 'error';
    if (onReady) onReady();
  }, { once: true });
  img.addEventListener('error', () => {
    state.ready = false;
    if (datasetKey) canvas.dataset[datasetKey] = 'error';
  }, { once: true });
  img.src = url;
  return state;
}

const tileBaseCache = new Map();
const propDressingCache = new Map();

const art = {
  party: loadAtlasImage(PARTY_ATLAS.url, 'partyArtState', partyAtlasImageHasExpectedSize),
  boss: loadAtlasImage(BOSS_FIELD_ATLAS.url, 'bossArtState', bossFieldAtlasImageHasExpectedSize),
  npcV2: loadAtlasImage(NPC_FIELD_V2_ATLAS.url, 'npcV2ArtState', npcFieldV2AtlasImageHasExpectedSize),
  enemy: loadAtlasImage(COMBAT_CHARACTER_FIELD_ATLAS.url, 'enemyArtState', combatCharacterFieldImageHasExpectedSize),
  partyPortraits: loadAtlasImage(PARTY_PORTRAIT_ATLAS.url, null, partyPortraitImageHasExpectedSize, () => renderDialogueBox()),
  bossNpcPortraits: loadAtlasImage(BOSS_NPC_PORTRAIT_ATLAS.url, null, bossNpcPortraitAtlasHasExpectedSize, () => renderDialogueBox()),
  worldTiles: loadAtlasImage(WORLD_TILESET_ATLASES.topDown.url, null, (im) => worldTilesetImageHasExpectedSize(im, 'topDown'), () => tileBaseCache.clear()),
  fieldTerrain: loadAtlasImage(FIELD_TERRAIN_ATLAS.url, null, fieldTerrainImageHasExpectedSize, () => tileBaseCache.clear()),
  fieldProps: loadAtlasImage(FIELD_PROP_ATLAS.url, null, fieldPropImageHasExpectedSize, () => { propDressingCache.clear(); tileBaseCache.clear(); }),
  worldTilesV2: loadAtlasImage(IMPERIAL_WORLD_TILESET_V2.url, 'worldTilesV2State', imperialWorldTilesV2Ready, () => tileBaseCache.clear()),
  fieldTerrainV2: loadAtlasImage(IMPERIAL_FIELD_TERRAIN_V2.url, 'fieldTerrainV2State', imperialFieldTerrainV2Ready, () => tileBaseCache.clear()),
  fieldPropsV2: loadAtlasImage(IMPERIAL_FIELD_PROP_V2.url, 'fieldPropsV2State', imperialFieldPropsV2Ready, () => { propDressingCache.clear(); tileBaseCache.clear(); }),
};

function getMapPropDressing(map) {
  if (!art.fieldPropsV2.ready && !art.fieldProps.ready) return null;
  if (propDressingCache.has(map.id)) return propDressingCache.get(map.id);
  let dressing = null;
  try {
    dressing = resolveFieldPropDressing(map);
    if (!dressing?.placements?.length) dressing = null;
  } catch {
    dressing = null;
  }
  propDressingCache.set(map.id, dressing);
  return dressing;
}

function getMapTileBase(map, propDressing) {
  const dressedCells = propDressing?.dressedCells;
  const useV2 = art.worldTilesV2.ready;
  if (!useV2 && !art.worldTiles.ready) return null;
  const cacheKey = `${map.id}|v2:${useV2}|t2:${art.fieldTerrainV2.ready}|t1:${art.fieldTerrain.ready}|p:${dressedCells?.size ?? 0}`;
  if (tileBaseCache.has(cacheKey)) return tileBaseCache.get(cacheKey);
  let base = null;
  try {
    const layout = resolveFieldTileLayout(map, { dressedCells });
    if (useV2 && canDrawImperialTileLayoutV2(layout, art.worldTilesV2.img)) {
      const sz = imperialLayoutPixelSizeV2(layout);
      const off = document.createElement('canvas');
      off.width = sz.width;
      off.height = sz.height;
      const octx = off.getContext('2d');
      octx.imageSmoothingEnabled = false;
      drawImperialTileLayoutV2(octx, layout, {
        worldTopDownV2: art.worldTilesV2.img,
        fieldTerrainV2: art.fieldTerrainV2.ready ? art.fieldTerrainV2.img : null,
      }, { propDressing });
      base = off;
    } else if (canDrawFieldTileLayout(layout, art.worldTiles.img)) {
      const sz = fieldTileLayoutPixelSize(layout);
      const off = document.createElement('canvas');
      off.width = sz.width;
      off.height = sz.height;
      const octx = off.getContext('2d');
      octx.imageSmoothingEnabled = false;
      drawFieldTileLayout(octx, layout, {
        worldTopDown: art.worldTiles.img,
        fieldTerrain: art.fieldTerrain.ready ? art.fieldTerrain.img : null,
      });
      base = off;
    }
  } catch {
    base = null;
  }
  tileBaseCache.set(cacheKey, base);
  return base;
}

function launchSideScrollingCombat(battleHref, encounterName) {
  if (!battleHref || battleTransitioning) return;
  battleTransitioning = true;
  persistOverworldMeta(session);
  els.statusLine.textContent = `Launching side-scrolling action combat: ${encounterName}…`;
  els.battleFlash.hidden = false;
  pageAudio.playCue('uiConfirm');
  window.setTimeout(() => {
    window.location.href = battleHref;
  }, 320);
}

/* -------------------------------------------------------------------------- */
/* 2D TOP-DOWN MAP RENDERER                                                   */
/* -------------------------------------------------------------------------- */

function drawSpriteEntity(drawList, entry) {
  drawList.push(entry);
}

function renderSpriteFromSheet(img, frame, px, py, scaleH, pivotRatioY, shadowColor = 'rgba(0,0,0,0.42)', shadowW = 14) {
  const drawH = scaleH;
  const drawW = drawH * (frame.width / frame.height);
  const footY = py + TILE_PX * 0.36;
  ctx.fillStyle = shadowColor;
  ctx.beginPath();
  ctx.ellipse(px, footY, shadowW, Math.max(4, shadowW * 0.34), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(
    img,
    frame.x, frame.y, frame.width, frame.height,
    Math.round(px - drawW / 2),
    Math.round(footY - drawH * pivotRatioY),
    Math.round(drawW),
    Math.round(drawH),
  );
  return footY;
}

function drawWeatherAndLighting(map, now, propDressing = null) {
  const ambience = IMPERIAL_THEME_AMBIENCE[map.themeId] ?? IMPERIAL_THEME_AMBIENCE['takamine-rain-village'];

  // Collect all warm lantern sources: map lanterns + placed stone/lacquer lantern props + dry-lantern terrain
  const lanternCoords = new Map();
  for (const key of map.lanterns) {
    const [lx, ly] = key.split(',').map(Number);
    lanternCoords.set(key, { x: lx * TILE_PX + TILE_PX / 2, y: ly * TILE_PX + TILE_PX / 2, radius: 1.95 });
  }
  for (const t of map.terrain) {
    if (t.tag === 'dry-lantern' && !lanternCoords.has(t.at)) {
      const [lx, ly] = t.at.split(',').map(Number);
      lanternCoords.set(t.at, { x: lx * TILE_PX + TILE_PX / 2, y: ly * TILE_PX + TILE_PX * 0.42, radius: 1.75 });
    }
  }
  if (propDressing?.placements?.length) {
    for (const p of propDressing.placements) {
      if (p.frameId.endsWith(':stone-lantern') || p.frameId === 'tall:lacquer-lantern') {
        const key = `${p.x},${p.y}`;
        if (!lanternCoords.has(key)) {
          lanternCoords.set(key, {
            x: (p.x + p.widthCells * 0.5) * TILE_PX,
            y: (p.y + (p.heightCells > 1 ? 0.55 : 0.42)) * TILE_PX,
            radius: p.heightCells > 1 ? 2.15 : 1.7,
          });
        }
      }
    }
  }

  // Warm flickering amber lantern glow pools (matching bells-takamine-keyframe-v1 wet stone bounce)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const src of lanternCoords.values()) {
    const pulse = 0.90 + 0.10 * Math.sin(now / 260 + src.x * 0.04 + src.y * 0.03);
    const rad = TILE_PX * src.radius * pulse;
    const grad = ctx.createRadialGradient(src.x, src.y, 3, src.x, src.y, rad);
    grad.addColorStop(0, 'rgba(255, 212, 118, 0.28)');
    grad.addColorStop(0.45, 'rgba(232, 158, 66, 0.12)');
    grad.addColorStop(1, 'rgba(228, 146, 56, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(src.x - rad, src.y - rad, rad * 2, rad * 2);
  }
  ctx.restore();

  const w = map.weather;
  if (w === 'rain' || w === 'heavy-rain') {
    const count = w === 'heavy-rain' ? 96 : 60;
    ctx.strokeStyle = w === 'heavy-rain' ? 'rgba(176, 216, 255, 0.34)' : 'rgba(170, 208, 248, 0.23)';
    ctx.lineWidth = 1;
    for (let i = 0; i < count; i += 1) {
      const rx = (i * 89 + now * 0.11) % canvas.width;
      const ry = (i * 53 + now * 0.24) % canvas.height;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 15);
      ctx.stroke();
    }
    // Crisp pixel raindrop splash rings popping across wet flagstones (Chrono Trigger / headline rain feel)
    const splashCount = w === 'heavy-rain' ? 22 : 13;
    for (let i = 0; i < splashCount; i += 1) {
      const phase = ((now / 420) + i * 0.37) % 1;
      const sx = ((i * 197 + Math.floor((now / 420) + i * 0.37) * 71) % (canvas.width - 32)) + 16;
      const sy = ((i * 131 + Math.floor((now / 420) + i * 0.37) * 43) % (canvas.height - 32)) + 16;
      const rx = 2 + phase * 6;
      const ry = 1 + phase * 2.5;
      ctx.strokeStyle = `rgba(196, 230, 255, ${(1 - phase) * 0.42})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (w === 'sea-fog') {
    for (let i = 0; i < 6; i += 1) {
      const fx = ((i * 230 + now * 0.018) % (canvas.width + 260)) - 130;
      const fy = 70 + i * 86;
      const g = ctx.createRadialGradient(fx, fy, 12, fx, fy, 170);
      g.addColorStop(0, 'rgba(182, 218, 224, 0.15)');
      g.addColorStop(1, 'rgba(182, 218, 224, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 170, fy - 170, 340, 340);
    }
  } else if (w === 'ash' || w === 'embers') {
    const ember = w === 'embers';
    for (let i = 0; i < 52; i += 1) {
      const ex = (i * 73 + now * (ember ? 0.032 : 0.02)) % canvas.width;
      const ey = canvas.height - ((i * 61 + now * (ember ? 0.055 : 0.025)) % canvas.height);
      ctx.fillStyle = ember
        ? `rgba(252, ${124 + (i % 80)}, 54, ${0.44 + 0.36 * Math.sin(now / 180 + i)})`
        : 'rgba(218, 212, 208, 0.28)';
      ctx.fillRect(Math.round(ex), Math.round(ey), ember ? 3 : 2, ember ? 3 : 2);
    }
  } else if (w === 'starlight') {
    for (let i = 0; i < 44; i += 1) {
      const sx = (i * 97) % canvas.width;
      const sy = (i * 43) % (canvas.height * 0.65);
      const a = 0.22 + 0.38 * Math.abs(Math.sin(now / 520 + i));
      ctx.fillStyle = `rgba(218, 196, 255, ${a})`;
      ctx.fillRect(sx, sy, 2, 2);
    }
  } else if (w === 'dawn') {
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, 'rgba(248, 214, 146, 0.14)');
    g.addColorStop(1, 'rgba(116, 174, 152, 0.06)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Subtle Suikoden/Chrono Trigger diorama edge vignette for atmospheric framing
  const vig = ctx.createRadialGradient(
    canvas.width * 0.5, canvas.height * 0.5, canvas.width * 0.34,
    canvas.width * 0.5, canvas.height * 0.5, canvas.width * 0.66,
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, ambience.vignette);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawOverworld(now) {
  const map = getAtlasMap(session.mapId);
  if (!map) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = map.palette?.shadow ?? '#090c16';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 1. Native 48x48 Imperial Pixel Tilemap base + prop dressing (with automatic v1 fallback)
  const propDressing = getMapPropDressing(map);
  const tileBase = getMapTileBase(map, propDressing);
  if (tileBase) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tileBase, 0, 0, tileBase.width, tileBase.height, 0, 0, canvas.width, canvas.height);
  } else {
    const blocked = new Set(map.blocked);
    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
        const isBlk = blocked.has(`${x},${y}`);
        ctx.fillStyle = isBlk ? (map.palette?.shadow ?? '#101522') : (map.palette?.ground ?? '#263147');
        ctx.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
        ctx.strokeStyle = 'rgba(255,255,255,0.04)';
        ctx.strokeRect(x * TILE_PX + 0.5, y * TILE_PX + 0.5, TILE_PX - 1, TILE_PX - 1);
      }
    }
  }
  if (propDressing) {
    if (art.fieldPropsV2.ready) {
      drawImperialPropDressingV2(ctx, art.fieldPropsV2.img, propDressing, 0, 0, TILE_PX);
    } else if (art.fieldProps.ready) {
      drawFieldPropDressing(ctx, art.fieldProps.img, propDressing, 0, 0, TILE_PX);
    }
  }

  // Animated water caustics, lantern reflections, furnace glow, and bell-node pulses
  const ambience = IMPERIAL_THEME_AMBIENCE[map.themeId] ?? IMPERIAL_THEME_AMBIENCE['takamine-rain-village'];
  for (const t of map.terrain) {
    const [tx, ty] = t.at.split(',').map(Number);
    const px = tx * TILE_PX;
    const py = ty * TILE_PX;
    if (t.tag === 'water' || t.tag === 'flowing-water' || t.tag === 'storm-water' || t.tag === 'shallow-puddle') {
      const shimmer = Math.sin(now / 360 + tx * 1.4 + ty * 0.9);
      const shift = Math.round(shimmer * 4);
      ctx.fillStyle = t.tag === 'storm-water'
        ? `rgba(252, 232, 128, ${0.26 + 0.16 * Math.abs(shimmer)})`
        : ambience.waterHighlight;
      ctx.fillRect(px + 9 + shift, py + 15, 14, 2);
      ctx.fillRect(px + 22 - shift, py + 31, 16, 2);
      if (t.tag === 'water' || t.tag === 'flowing-water') {
        ctx.fillStyle = `rgba(248, 206, 118, ${0.14 + 0.10 * Math.sin(now / 480 + tx)})`;
        ctx.fillRect(px + 14 - Math.round(shift * 0.5), py + 23, 18, 2);
      }
    } else if (t.tag === 'furnace-grate' || t.tag === 'ember-ash') {
      const a = 0.16 + 0.16 * Math.sin(now / 230 + tx * 1.1 + ty);
      ctx.fillStyle = `rgba(255, 134, 48, ${a})`;
      ctx.fillRect(px + 6, py + 6, TILE_PX - 12, TILE_PX - 12);
    } else if (t.tag === 'bell-node' || t.tag === 'umbral-ash') {
      const a = 0.12 + 0.14 * Math.sin(now / 340 + tx + ty);
      ctx.fillStyle = `rgba(186, 138, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(px + TILE_PX / 2, py + TILE_PX / 2, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Exit thresholds (ornate 1622 Japanese gilded-stone portal beacon — harmonious with pixel architecture)
  for (const exit of map.exits) {
    const [ex, ey] = exit.at.split(',').map(Number);
    const px = ex * TILE_PX + TILE_PX / 2;
    const py = ey * TILE_PX + TILE_PX / 2;
    const unlocked = isOverworldExitUnlocked(session, exit, storyworldState);
    const pulse = 0.70 + 0.30 * Math.sin(now / 340);
    const bob = Math.sin(now / 380) * 2;
    ctx.save();
    // Soft ground lantern aura over carved stone threshold
    const aura = ctx.createRadialGradient(px, py, 3, px, py, TILE_PX * 0.54);
    aura.addColorStop(0, unlocked ? `rgba(146, 226, 206, ${0.28 * pulse})` : `rgba(226, 178, 92, ${0.20 * pulse})`);
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(ex * TILE_PX - 4, ey * TILE_PX - 4, TILE_PX + 8, TILE_PX + 8);
    // Compact Edo lacquer-and-gold plaque ribbon hovering gently above the stone steps
    const pw = unlocked ? 36 : 40;
    const ph = 15;
    const rx = Math.round(px - pw / 2);
    const ry = Math.round(py - ph / 2 - 2 + bob);
    ctx.fillStyle = unlocked ? 'rgba(14, 24, 30, 0.88)' : 'rgba(28, 20, 14, 0.86)';
    ctx.strokeStyle = unlocked ? `rgba(218, 192, 118, ${0.85 * pulse})` : 'rgba(196, 148, 76, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pw, ph, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = unlocked ? '#dff8ee' : '#e8c882';
    ctx.font = 'bold 9px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(unlocked ? 'GATE' : 'SEALED', px, ry + ph / 2 + 0.5);
    ctx.restore();
  }

  // 3. Interactables glints (warm Edo spirit/lantern sparkle mote)
  const consumedSet = new Set(session.consumedInteractables[map.id] ?? []);
  for (const item of map.interactables) {
    const [ix, iy] = item.at.split(',').map(Number);
    const px = ix * TILE_PX + TILE_PX / 2;
    const py = iy * TILE_PX + TILE_PX / 2;
    const done = consumedSet.has(item.id);
    const pulse = 0.68 + 0.32 * Math.sin(now / 260 + ix);
    const bob = Math.sin(now / 320 + iy) * 1.8;
    ctx.save();
    if (!done) {
      const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, 14);
      glow.addColorStop(0, `rgba(255, 224, 134, ${0.55 * pulse})`);
      glow.addColorStop(1, 'rgba(255, 200, 96, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 14, py + bob - 14, 28, 28);
    }
    ctx.fillStyle = done ? 'rgba(130, 190, 152, 0.42)' : `rgba(255, 232, 154, ${0.92 * pulse})`;
    ctx.beginPath();
    ctx.moveTo(px, py + bob - 6);
    ctx.lineTo(px + 2.4, py + bob - 2.4);
    ctx.lineTo(px + 6, py + bob);
    ctx.lineTo(px + 2.4, py + bob + 2.4);
    ctx.lineTo(px, py + bob + 6);
    ctx.lineTo(px - 2.4, py + bob + 2.4);
    ctx.lineTo(px - 6, py + bob);
    ctx.lineTo(px - 2.4, py + bob - 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 4. Storyworld Decision Shrines / Councils
  for (const anchor of map.storyworldAnchors) {
    const px = anchor.x * TILE_PX + TILE_PX / 2;
    const py = anchor.y * TILE_PX + TILE_PX / 2;
    const prog = getStoryworldProgress(storyworldState, anchor.clusterId);
    const done = prog?.complete === true;
    const pulse = 0.7 + 0.3 * Math.sin(now / 300);
    ctx.save();
    ctx.strokeStyle = done ? 'rgba(120, 191, 150, 0.72)' : `rgba(182, 138, 240, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = done ? 'rgba(120, 191, 150, 0.18)' : `rgba(166, 120, 232, ${0.28 * pulse})`;
    ctx.fill();
    ctx.fillStyle = done ? '#c2f2d6' : '#f3e4ff';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(done ? '✓' : '✿', px, py + 1);
    ctx.restore();
  }

  // 5. Collect all Y-sorted character sprites (NPCs, Combat Spawns, Party Followers & Leader)
  const drawList = [];

  // Placed NPCs & Companions
  for (const npc of map.npcs) {
    const px = npc.x * TILE_PX + TILE_PX / 2;
    const py = npc.y * TILE_PX + TILE_PX / 2;
    const dist = Math.max(Math.abs(npc.x - session.position.x), Math.abs(npc.y - session.position.y));
    const phase = Math.floor(now / 700 + npc.x) % 4 === 1 ? 'gesture' : 'idle';
    drawSpriteEntity(drawList, {
      sortY: py,
      draw: () => {
        if (npc.spriteSource === 'npc-v2' && art.npcV2.ready) {
          const f = getNpcFieldV2Frame(npc.spriteId, npc.facing, phase);
          if (f) renderSpriteFromSheet(art.npcV2.img, f, px, py, TILE_PX * 1.48, f.pivotY / f.height);
        } else if (npc.spriteSource === 'party' && art.party.ready) {
          const f = getPartyAtlasFrame(npc.spriteId, npc.facing, 0);
          renderSpriteFromSheet(art.party.img, f, px, py, TILE_PX * 1.48, PARTY_ATLAS.pivotY / f.height);
        } else if (npc.spriteSource === 'boss' && art.boss.ready) {
          const f = getBossFieldFrame(npc.spriteId, npc.facing, 'idle');
          if (f) renderSpriteFromSheet(art.boss.img, f, px, py, TILE_PX * 1.56, f.pivotY / f.height);
        }
        if (dist <= 1) {
          ctx.fillStyle = 'rgba(12, 16, 28, 0.9)';
          ctx.strokeStyle = '#e4c67a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(px - 12, py - TILE_PX * 0.96, 24, 16, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f6e3a8';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('···', px, py - TILE_PX * 0.96 + 8);
        }
      },
    });
  }

  // Roaming Combat Spawns (All 23 Bosses & Enemy Patrols -> spawn Side-Scrolling Combat!)
  for (const spawn of getActiveCombatSpawns(session, map)) {
    const px = spawn.x * TILE_PX + TILE_PX / 2;
    const py = spawn.y * TILE_PX + TILE_PX / 2;
    const dx = Math.sign(session.position.x - spawn.x);
    const dy = Math.sign(session.position.y - spawn.y);
    const face = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : (dy >= 0 ? 'south' : 'north');
    const stepPhase = Math.floor(now / 260) % 3;

    drawSpriteEntity(drawList, {
      sortY: py + 1,
      draw: () => {
        ctx.save();
        if (spawn.defeated) ctx.globalAlpha = 0.42;
        if (!spawn.defeated) {
          const pulse = 0.65 + 0.35 * Math.sin(now / 220);
          ctx.strokeStyle = spawn.isBoss
            ? `rgba(226, 78, 66, ${pulse})`
            : `rgba(232, 162, 72, ${0.8 * pulse})`;
          ctx.lineWidth = spawn.isBoss ? 2.5 : 1.8;
          ctx.beginPath();
          ctx.ellipse(px, py + TILE_PX * 0.36, spawn.isBoss ? 22 : 16, 8, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (spawn.spriteSource === 'boss' && art.boss.ready) {
          const f = getBossFieldFrame(spawn.spriteId, face, stepPhase);
          if (f) {
            renderSpriteFromSheet(
              art.boss.img, f, px, py,
              TILE_PX * 1.56 * f.displayScale, f.pivotY / f.height,
              'rgba(148, 36, 32, 0.45)', 18,
            );
          }
        } else if (spawn.spriteSource === 'party' && art.party.ready) {
          const f = getPartyAtlasFrame(spawn.spriteId, face, 0);
          renderSpriteFromSheet(art.party.img, f, px, py, TILE_PX * 1.56, PARTY_ATLAS.pivotY / f.height, 'rgba(148, 36, 32, 0.45)', 16);
        } else if (spawn.spriteSource === 'npc-v2' && art.npcV2.ready) {
          const f = getNpcFieldV2Frame(spawn.spriteId, face, 'idle');
          if (f) renderSpriteFromSheet(art.npcV2.img, f, px, py, TILE_PX * 1.48, f.pivotY / f.height);
        } else if (art.enemy.ready) {
          const f = getCombatCharacterFieldTemplateFrame(spawn.spriteId, face, 'idle');
          if (f) {
            renderSpriteFromSheet(
              art.enemy.img, f, px, py,
              TILE_PX * 1.48 * f.displayScale, f.pivotY / f.height,
              'rgba(120, 32, 32, 0.4)', 15,
            );
          }
        }
        if (!spawn.defeated) {
          // Crossed-blades / boss exclamation badge above roaming encounter
          const by = py - TILE_PX * (spawn.isBoss ? 1.18 : 0.96);
          ctx.fillStyle = spawn.isBoss ? '#9c2624' : '#7a4a18';
          ctx.strokeStyle = '#ffd996';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(px, by, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff5db';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(spawn.nonCombat ? '✦' : '⚔', px, by + 0.5);
        }
        ctx.restore();
      },
    });
  }

  // Trailing Party Followers
  const moving = now < walkUntilMs;
  const walkPhase = moving ? Math.floor(now / PARTY_ATLAS.walkFrameDurationMs) % PARTY_ATLAS.walkFrameCount : 0;
  const followers = session.party.filter((id) => id !== session.leaderId).slice(0, 3);
  followers.forEach((memberId, idx) => {
    const pos = session.trail[idx + 1];
    if (!pos) return;
    const px = pos.x * TILE_PX + TILE_PX / 2;
    const py = pos.y * TILE_PX + TILE_PX / 2;
    const prev = session.trail[idx] ?? session.position;
    const dx = prev.x - pos.x;
    const dy = prev.y - pos.y;
    const fDir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : (dy >= 0 ? 'south' : 'north');
    drawSpriteEntity(drawList, {
      sortY: py - 0.5,
      draw: () => {
        if (!art.party.ready) return;
        const frame = moving ? getPartyAtlasWalkFrame(memberId, fDir, walkPhase) : getPartyAtlasFrame(memberId, fDir, 0);
        ctx.save();
        ctx.globalAlpha = 0.92;
        renderSpriteFromSheet(art.party.img, frame, px, py, TILE_PX * 1.44, PARTY_ATLAS.pivotY / frame.height, 'rgba(0,0,0,0.34)', 13);
        ctx.restore();
      },
    });
  });

  // Party Leader
  const leadPx = session.position.x * TILE_PX + TILE_PX / 2;
  const leadPy = session.position.y * TILE_PX + TILE_PX / 2;
  drawSpriteEntity(drawList, {
    sortY: leadPy + 2,
    draw: () => {
      if (art.party.ready) {
        const frame = moving
          ? getPartyAtlasWalkFrame(session.leaderId, session.facing, walkPhase)
          : getPartyAtlasFrame(session.leaderId, session.facing, 0);
        renderSpriteFromSheet(art.party.img, frame, leadPx, leadPy, TILE_PX * 1.56, PARTY_ATLAS.pivotY / frame.height, 'rgba(0,0,0,0.46)', 15);
      } else {
        ctx.fillStyle = '#e4c67a';
        ctx.fillRect(leadPx - 10, leadPy - 14, 20, 28);
      }
      // Subtle golden leader foot ring
      ctx.strokeStyle = 'rgba(228, 198, 122, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(leadPx, leadPy + TILE_PX * 0.36, 15, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    },
  });

  drawList.sort((a, b) => a.sortY - b.sortY);
  for (const item of drawList) item.draw();

  // 6. Atmospheric Weather & Lighting
  drawWeatherAndLighting(map, now, propDressing);
}

/* -------------------------------------------------------------------------- */
/* PORTRAIT DIALOGUE & STORYWORLD UI                                          */
/* -------------------------------------------------------------------------- */

function drawDialoguePortrait(speaker, fallbackPortraitId = null) {
  dlgCtx.clearRect(0, 0, dlgCanvas.width, dlgCanvas.height);
  dlgCtx.fillStyle = '#141826';
  dlgCtx.fillRect(0, 0, dlgCanvas.width, dlgCanvas.height);

  // 1. Check playable party portraits first
  const upper = String(speaker ?? '').toUpperCase();
  const partyMember = Object.values(CAMPAIGN.cast).find(
    (c) => (c.speakerId ?? c.id.toUpperCase()) === upper || c.name.toUpperCase() === upper || c.id.toUpperCase() === upper,
  );
  if (partyMember && art.partyPortraits.ready && hasPartyPortraitMember(partyMember.id)) {
    const f = getPartyPortraitFrame(partyMember.id, 'neutral');
    dlgCtx.drawImage(art.partyPortraits.img, f.x, f.y, f.width, f.height, 0, 0, dlgCanvas.width, dlgCanvas.height);
    return;
  }

  // 2. Check our bespoke 16-portrait boss & story NPC atlas
  if (art.bossNpcPortraits.ready) {
    const f = getBossNpcPortraitFrame(speaker) ?? getBossNpcPortraitFrame(fallbackPortraitId) ?? getBossNpcPortraitFrame('witness');
    if (f) {
      dlgCtx.drawImage(art.bossNpcPortraits.img, f.x, f.y, f.width, f.height, 0, 0, dlgCanvas.width, dlgCanvas.height);
      return;
    }
  }

  // Minimal fallback badge
  dlgCtx.fillStyle = '#e4c67a';
  dlgCtx.font = 'bold 28px Georgia, serif';
  dlgCtx.textAlign = 'center';
  dlgCtx.textBaseline = 'middle';
  dlgCtx.fillText(String(speaker ?? '?').slice(0, 1), dlgCanvas.width / 2, dlgCanvas.height / 2);
}

function renderDialogueBox() {
  const dlg = session.activeDialogue;
  els.dialogueOverlay.hidden = !dlg;
  if (!dlg) return;
  const entry = dlg.lines[dlg.lineIndex] ?? dlg.lines[0];
  els.dlgSpeaker.textContent = entry.speaker;
  els.dlgMeta.textContent = `${dlg.lineIndex + 1} / ${dlg.lines.length}${dlg.battleHref ? ' · Side-Scrolling Combat Ahead' : ''}`;
  els.dlgText.textContent = entry.text;
  drawDialoguePortrait(entry.speaker, dlg.portraitId);

  const onLast = dlg.lineIndex + 1 >= dlg.lines.length;
  if (onLast && dlg.battleHref) {
    els.dlgAdvanceBtn.className = 'ow-btn ow-btn-danger';
    els.dlgAdvanceBtn.innerHTML = 'Enter Side-Scrolling Combat → <kbd>X</kbd>';
  } else {
    els.dlgAdvanceBtn.className = 'ow-btn ow-btn-gold';
    els.dlgAdvanceBtn.innerHTML = onLast ? 'Finish <kbd>X</kbd>' : 'Continue <kbd>X</kbd>';
  }
}

function renderStoryworldModal() {
  const cid = session.activeStoryworldClusterId;
  els.storyworldOverlay.hidden = !cid;
  if (!cid) return;
  const prog = getStoryworldProgress(storyworldState, cid);
  if (!prog) {
    els.storyworldOverlay.hidden = true;
    return;
  }
  const cluster = prog.cluster;
  const enc = ['outcome', 'outcome-reaction'].includes(prog.phase) ? prog.outcome : cluster.entry;
  els.swModalRole.textContent = `${cluster.sequenceRole.replace(/-/g, ' ').toUpperCase()} · ${cluster.id}`;
  els.swModalTitle.textContent = enc?.title ?? cluster.entry.title;
  els.swModalText.textContent = enc?.text ?? cluster.entry.text;

  // Resolve reaction text if in reaction phase
  let reactionText = '';
  if (prog.phase === 'entry-reaction' && prog.record?.entryOptionId) {
    const opt = cluster.entry.options.find((o) => o.id === prog.record.entryOptionId);
    reactionText = opt?.reactions.find((r) => r.id === prog.record.entryReactionId)?.text ?? '';
  } else if (prog.phase === 'outcome-reaction' && prog.record?.outcomeOptionId) {
    const opt = prog.outcome?.options.find((o) => o.id === prog.record.outcomeOptionId);
    reactionText = opt?.reactions.find((r) => r.id === prog.record.outcomeReactionId)?.text ?? '';
  }
  els.swModalReaction.hidden = !reactionText;
  els.swModalReaction.textContent = reactionText;

  const options = getVisibleStoryworldOptions(storyworldState, cid);
  els.swModalOptions.replaceChildren(...options.map((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ow-sw-option-btn';
    btn.dataset.swOptionId = opt.id;
    btn.textContent = `${idx + 1}. ${opt.text}`;
    return btn;
  }));

  const dyn = getStoryworldDynamicsSummary(storyworldState);
  els.swModalStrandReadout.textContent = `${dyn.activeTheaterLabel} · Proof ${dyn.strands[0].metrics[0].value}% · Consent ${dyn.strands[1].metrics[0].value}% · Enma: ${dyn.enmaFate.split(' ')[0]}`;

  if (prog.phase === 'unseen') {
    els.swModalContinue.hidden = false;
    els.swModalContinue.textContent = 'Open Storyworld Hearing';
  } else if (prog.phase === 'entry-reaction') {
    els.swModalContinue.hidden = false;
    els.swModalContinue.textContent = 'View Consequence Scene →';
  } else if (prog.phase === 'outcome' && prog.outcome?.terminal) {
    els.swModalContinue.hidden = false;
    els.swModalContinue.textContent = 'Record Consequence';
  } else if (prog.phase === 'outcome-reaction') {
    els.swModalContinue.hidden = false;
    els.swModalContinue.textContent = 'Carry Consequence Forward';
  } else if (prog.complete) {
    els.swModalContinue.hidden = true;
  } else {
    els.swModalContinue.hidden = true;
  }
}

/* -------------------------------------------------------------------------- */
/* HUD & INTERACTIVE CAMPAIGN ATLAS                                           */
/* -------------------------------------------------------------------------- */

function renderHud() {
  const map = getAtlasMap(session.mapId);
  const act = CAMPAIGN_ATLAS_ACTS.find((a) => a.id === map.actId) ?? CAMPAIGN_ATLAS_ACTS[0];
  const dynamics = getStoryworldDynamicsSummary(storyworldState);

  canvas.dataset.mapId = map.id;
  els.actBadge.textContent = act.id === 'epilogue' ? 'EPILOGUE' : `ACT ${act.number}`;
  els.actBadge.style.borderColor = act.color;
  els.mapTitle.textContent = map.name;
  els.mapSub.textContent = `${map.chapterTitle} · ${map.regionId.toUpperCase()} · ${map.weather.replace('-', ' ')}`;

  // Party leader select
  const partyKey = session.party.join('|');
  if (els.leaderSelect.dataset.partyKey !== partyKey) {
    els.leaderSelect.replaceChildren(...session.party.map((id) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = CAMPAIGN.cast?.[id]?.name ?? id;
      return opt;
    }));
    els.leaderSelect.dataset.partyKey = partyKey;
  }
  els.leaderSelect.value = session.leaderId;

  els.toggleHdCombatBtn.setAttribute('aria-pressed', String(session.hdCombatArt));
  els.toggleHdCombatBtn.textContent = `HD Combat: ${session.hdCombatArt ? 'ON' : 'CLASSIC'}`;
  els.toggleExplorerBtn.setAttribute('aria-pressed', String(session.atlasExplorerMode));
  els.toggleExplorerBtn.textContent = `Explorer: ${session.atlasExplorerMode ? 'ON' : 'OFF'}`;

  els.objectiveHeading.textContent = `${map.name} Objective`;
  els.routeBadge.textContent = `Route: ${dynamics.activeTheaterLabel}`;
  els.objectiveText.textContent = map.objective;
  els.statusLine.textContent = session.lastNotice;
  els.progressCount.textContent = `${session.visitedMapIds.length}/48 maps · ${session.clearedEncounters.length}/23 fights`;

  // Floating proximity prompt
  const nearby = !session.activeDialogue && !session.activeStoryworldClusterId
    ? inspectNearbyOverworldTarget(session, storyworldState)
    : null;
  els.promptPill.hidden = !nearby;
  if (nearby) {
    els.promptPill.dataset.kind = nearby.type;
    els.promptText.textContent = nearby.label;
  }

  // Quick entity chips on current map (click to walk toward / interact!)
  const chips = [];
  for (const spawn of getActiveCombatSpawns(session, map)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ow-chip ${spawn.defeated ? 'ow-chip-cleared' : 'ow-chip-combat'}`;
    btn.dataset.chipKind = 'combat';
    btn.dataset.chipId = spawn.encounterId;
    btn.textContent = `${spawn.defeated ? '✓' : '⚔'} ${spawn.name}`;
    chips.push(btn);
  }
  for (const anchor of map.storyworldAnchors) {
    const done = getStoryworldProgress(storyworldState, anchor.clusterId)?.complete === true;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ow-chip ow-chip-sw';
    btn.dataset.chipKind = 'storyworld';
    btn.dataset.chipId = anchor.clusterId;
    btn.textContent = `${done ? '✓' : '✿'} ${anchor.title}`;
    chips.push(btn);
  }
  for (const npc of map.npcs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ow-chip';
    btn.dataset.chipKind = 'npc';
    btn.dataset.chipId = npc.id;
    btn.textContent = `💬 ${npc.name}`;
    chips.push(btn);
  }
  for (const exit of map.exits) {
    const dest = getAtlasMap(exit.destinationLevelId);
    const unlocked = isOverworldExitUnlocked(session, exit, storyworldState);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ow-chip ow-chip-exit';
    btn.dataset.chipKind = 'exit';
    btn.dataset.chipId = exit.id;
    btn.textContent = `${unlocked ? '→' : '🔒'} ${dest?.name ?? exit.destinationLevelId}`;
    chips.push(btn);
  }
  els.quickEntities.replaceChildren(...chips);

  // Compact live Storyworld Strand meters
  const miniMetrics = [
    { label: 'Proof Integrity', val: dynamics.strands[0].metrics[0].value, color: '#e3c46e' },
    { label: 'Network Consent', val: dynamics.strands[1].metrics[0].value, color: '#5ab6bf' },
    { label: 'Oni Disruption', val: dynamics.strands[2].metrics[1].value, color: '#df7b4d' },
    { label: 'Kurozane Pride', val: dynamics.strands[4].metrics[0].value, color: '#d85c52' },
  ];
  els.miniMeters.replaceChildren(...miniMetrics.map((m) => {
    const row = document.createElement('div');
    row.className = 'ow-meter-row';
    row.innerHTML = `<span>${m.label}</span><div class="ow-meter-track"><div class="ow-meter-fill" style="width:${m.val}%;background:${m.color}"></div></div><strong>${m.val}%</strong>`;
    return row;
  }));

  renderDialogueBox();
  renderStoryworldModal();
}

function renderAtlasFilters() {
  const filters = [
    { id: 'all', label: 'All 48 Maps' },
    ...CAMPAIGN_ATLAS_ACTS.map((a) => ({ id: a.id, label: a.id === 'epilogue' ? 'Epilogue' : `Act ${a.number}` })),
  ];
  els.atlasActFilters.replaceChildren(...filters.map((f) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ow-pill';
    btn.dataset.actFilter = f.id;
    btn.setAttribute('aria-pressed', String(atlasActFilter === f.id));
    btn.textContent = f.label;
    return btn;
  }));
}

function renderCampaignAtlas() {
  if (els.atlasOverlay.hidden) return;
  const status = getCampaignAtlasStatus(session, storyworldState);
  const w = atlasCanvas.width;
  const h = atlasCanvas.height;

  // Cartographic dark-parchment Edo sea & terrain backdrop
  atlasCtx.clearRect(0, 0, w, h);
  const bg = atlasCtx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0c1220');
  bg.addColorStop(0.55, '#121928');
  bg.addColorStop(1, '#0b101b');
  atlasCtx.fillStyle = bg;
  atlasCtx.fillRect(0, 0, w, h);

  // Subtle cartographic grid lines & compass rings
  atlasCtx.strokeStyle = 'rgba(228, 198, 122, 0.06)';
  atlasCtx.lineWidth = 1;
  for (let gx = 100; gx < w; gx += 100) {
    atlasCtx.beginPath(); atlasCtx.moveTo(gx, 0); atlasCtx.lineTo(gx, h); atlasCtx.stroke();
  }
  for (let gy = 100; gy < h; gy += 100) {
    atlasCtx.beginPath(); atlasCtx.moveTo(0, gy); atlasCtx.lineTo(w, gy); atlasCtx.stroke();
  }

  // Regional halo islands
  for (const reg of CAMPAIGN_ATLAS_REGIONS) {
    const dim = atlasActFilter !== 'all' && reg.actId !== atlasActFilter;
    atlasCtx.save();
    atlasCtx.globalAlpha = dim ? 0.14 : 0.22;
    const g = atlasCtx.createRadialGradient(reg.x, reg.y, 12, reg.x, reg.y, 95);
    g.addColorStop(0, reg.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    atlasCtx.fillStyle = g;
    atlasCtx.beginPath();
    atlasCtx.arc(reg.x, reg.y, 95, 0, Math.PI * 2);
    atlasCtx.fill();
    atlasCtx.globalAlpha = dim ? 0.25 : 0.8;
    atlasCtx.fillStyle = reg.color;
    atlasCtx.font = 'bold 11px Georgia, serif';
    atlasCtx.textAlign = 'center';
    atlasCtx.fillText(reg.name.toUpperCase(), reg.x, reg.y - 54);
    atlasCtx.restore();
  }

  const nodeById = new Map(status.nodes.map((n) => [n.id, n]));

  // Draw directed sequential & branching edges
  for (const edge of status.edges) {
    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    if (!from || !to) continue;
    const active = atlasActFilter === 'all' || from.actId === atlasActFilter || to.actId === atlasActFilter;
    atlasCtx.save();
    atlasCtx.globalAlpha = active ? 0.78 : 0.12;
    atlasCtx.lineWidth = edge.kind.startsWith('branch-') ? 2.4 : 1.7;
    if (edge.kind === 'branch-salt') atlasCtx.strokeStyle = '#5ab6bf';
    else if (edge.kind === 'branch-ash') atlasCtx.strokeStyle = '#df7b4d';
    else if (edge.kind === 'branch-paper') atlasCtx.strokeStyle = '#e3c46e';
    else if (edge.kind === 'return') {
      atlasCtx.strokeStyle = '#a682d4';
      atlasCtx.setLineDash([5, 4]);
    } else if (edge.kind === 'branch-local') {
      atlasCtx.strokeStyle = '#d7ccb4';
      atlasCtx.setLineDash([3, 3]);
    } else {
      atlasCtx.strokeStyle = '#b9a374';
    }
    atlasCtx.beginPath();
    atlasCtx.moveTo(from.atlasPos.x, from.atlasPos.y);
    atlasCtx.lineTo(to.atlasPos.x, to.atlasPos.y);
    atlasCtx.stroke();
    atlasCtx.restore();
  }

  // Draw all 48 map nodes
  for (const node of status.nodes) {
    const { x, y } = node.atlasPos;
    const matchFilter = atlasActFilter === 'all' || node.actId === atlasActFilter;
    const isSel = node.id === selectedAtlasMapId;
    const r = node.isCurrent ? 10 : isSel ? 9 : 7;

    atlasCtx.save();
    atlasCtx.globalAlpha = matchFilter ? (node.isOmitted ? 0.45 : 1) : 0.16;

    if (node.isCurrent || isSel) {
      atlasCtx.strokeStyle = node.isCurrent ? '#78bf96' : '#f4d98d';
      atlasCtx.lineWidth = 2.5;
      atlasCtx.beginPath();
      atlasCtx.arc(x, y, r + 5, 0, Math.PI * 2);
      atlasCtx.stroke();
    }

    atlasCtx.fillStyle = node.isCurrent
      ? '#78bf96'
      : node.routeTheater === 'salt' ? '#4fa8b2'
        : node.routeTheater === 'ash' ? '#d47144'
          : node.routeTheater === 'paper' ? '#d9b963'
            : node.isVisited ? '#cfc09b' : '#4a5572';
    atlasCtx.beginPath();
    atlasCtx.arc(x, y, r, 0, Math.PI * 2);
    atlasCtx.fill();
    atlasCtx.strokeStyle = '#0a0e18';
    atlasCtx.lineWidth = 1.6;
    atlasCtx.stroke();

    // Boss / Encounter pip (crimson top-right)
    if (node.encountersTotal > 0) {
      atlasCtx.fillStyle = node.encountersCleared >= node.encountersTotal ? '#78bf96' : '#df574c';
      atlasCtx.beginPath();
      atlasCtx.arc(x + r, y - r + 1, 4, 0, Math.PI * 2);
      atlasCtx.fill();
    }
    // Storyworld cluster pip (violet top-left)
    if (node.swTotal > 0) {
      atlasCtx.fillStyle = node.swDone >= node.swTotal ? '#78bf96' : '#b284e8';
      atlasCtx.beginPath();
      atlasCtx.arc(x - r, y - r + 1, 4, 0, Math.PI * 2);
      atlasCtx.fill();
    }

    if (isSel || node.isCurrent) {
      atlasCtx.fillStyle = '#f6ecd2';
      atlasCtx.font = 'bold 11px "Segoe UI", sans-serif';
      atlasCtx.textAlign = 'center';
      atlasCtx.fillText(node.name, x, y + r + 14);
    }
    atlasCtx.restore();
  }

  // Render Inspector cards for selected node + live Storyworld dynamics
  const sel = nodeById.get(selectedAtlasMapId) ?? nodeById.get(session.mapId);
  const outgoing = getAtlasEdgesFrom(sel.id);
  const canTravel = session.atlasExplorerMode || sel.isVisited || sel.isCurrent
    || getAtlasEdgesFrom(session.mapId).some((e) => e.to === sel.id);

  els.atlasNodeCard.innerHTML = `
    <p class="ow-eyebrow">${sel.actId.toUpperCase()} · ${sel.chapterTitle}${sel.routeTheater ? ` · ${sel.routeTheater.toUpperCase()} ROAD` : ''}</p>
    <h3>${sel.name}</h3>
    <p style="margin:4px 0 8px;color:var(--ink)">${sel.objective}</p>
    <strong>NPCs (${sel.npcs.length})</strong>
    <ul class="ow-atlas-list">${sel.npcs.length ? sel.npcs.map((n) => `<li>${n.name}</li>`).join('') : '<li>Field route / landmarks only</li>'}</ul>
    <strong>Side-Scrolling Combats (${sel.combatSpawns.length})</strong>
    <ul class="ow-atlas-list">${sel.combatSpawns.length ? sel.combatSpawns.map((s) => `<li>${s.isBoss ? '👑 ' : '⚔ '}${s.name} ${session.clearedEncounters.includes(s.encounterId) ? '(Cleared)' : '(Active)'}</li>`).join('') : '<li>No hostile spawn</li>'}</ul>
    <strong>Storyworld Hearings (${sel.storyworldAnchors.length})</strong>
    <ul class="ow-atlas-list">${sel.storyworldAnchors.length ? sel.storyworldAnchors.map((a) => `<li>✿ ${a.title} (${a.sequenceRole})</li>`).join('') : '<li>None anchored here</li>'}</ul>
    <strong>Connected Routes (${outgoing.length})</strong>
    <ul class="ow-atlas-list">${outgoing.length ? outgoing.map((e) => `<li>→ ${nodeById.get(e.to)?.name ?? e.to} <em>(${e.kind})</em></li>`).join('') : '<li>Epilogue terminus</li>'}</ul>
    <div class="ow-atlas-actions">
      <button type="button" class="ow-btn ow-btn-gold" data-atlas-travel="${sel.id}" ${canTravel ? '' : 'disabled'}>
        ${sel.isCurrent ? 'Already Here' : canTravel ? `Travel to ${sel.name}` : 'Enable Explorer to Jump'}
      </button>
      ${sel.combatSpawns[0] ? `<button type="button" class="ow-btn ow-btn-danger" data-atlas-fight="${sel.combatSpawns[0].encounterId}" data-atlas-map="${sel.id}">Launch Side-Scrolling Fight</button>` : ''}
    </div>
  `;

  const dyn = status.dynamics;
  els.atlasStrandsCard.innerHTML = `
    <p class="ow-eyebrow">LIVE STORYWORLD DYNAMICS</p>
    <h3>${dyn.activeTheaterLabel}</h3>
    <p style="margin:4px 0 6px;color:var(--muted)">Lady Enma: <strong style="color:var(--ink)">${dyn.enmaFate}</strong><br>
    Completed Hearings: <strong style="color:var(--ink)">${dyn.completedClusterIds.length}/12</strong> · Omitted Op: <strong style="color:var(--ink)">${dyn.omittedOperationId ?? 'None yet'}</strong></p>
    ${dyn.strands.map((st) => `
      <div style="margin-top:8px">
        <strong style="font-size:12px;color:var(--gold)">${st.label}</strong>
        ${st.metrics.map((m) => `
          <div class="ow-meter-row">
            <span>${m.label}</span>
            <div class="ow-meter-track"><div class="ow-meter-fill" style="width:${m.value}%"></div></div>
            <strong>${m.value}%</strong>
          </div>
        `).join('')}
      </div>
    `).join('')}
  `;
}

/* -------------------------------------------------------------------------- */
/* INPUT, PATHFINDING & EVENT HANDLERS                                        */
/* -------------------------------------------------------------------------- */

function computePathTo(map, start, goal, stopAdjacent = false) {
  const queue = [{ x: start.x, y: start.y, path: [] }];
  const seen = new Set([`${start.x},${start.y}`]);
  const occupiedNpcs = new Set(map.npcs.map((n) => `${n.x},${n.y}`));

  while (queue.length) {
    const cur = queue.shift();
    const dist = Math.max(Math.abs(cur.x - goal.x), Math.abs(cur.y - goal.y));
    if ((stopAdjacent && dist <= 1) || (!stopAdjacent && cur.x === goal.x && cur.y === goal.y)) {
      return cur.path;
    }
    if (cur.path.length > 38) continue;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const k = `${nx},${ny}`;
      if (seen.has(k) || !isOverworldTileOpen(map, nx, ny)) continue;
      if (occupiedNpcs.has(k) && !(nx === goal.x && ny === goal.y)) continue;
      seen.add(k);
      queue.push({ x: nx, y: ny, path: [...cur.path, [dx, dy]] });
    }
  }
  return [];
}

function stepMove(dx, dy) {
  const res = moveOverworldPlayer(session, dx, dy, { storyworldState });
  session = res.session;
  if (res.moved) {
    walkUntilMs = performance.now() + 260;
    pageAudio.playCue('fieldStep');
  } else if (res.event === 'combat-confrontation') {
    autoWalkQueue = [];
    pageAudio.playCue('uiConfirm');
  }
  persistOverworldMeta(session);
  renderHud();
}

function triggerInteract() {
  autoWalkQueue = [];
  const res = interactOverworld(session, { storyworldState });
  session = res.session;
  persistOverworldMeta(session);
  if (res.action === 'launch-side-scrolling-battle' && res.battleHref) {
    launchSideScrollingCombat(res.battleHref, res.encounterId);
    return;
  }
  if (res.action === 'map-transition') {
    selectedAtlasMapId = session.mapId;
    pageAudio.playCue('fieldInteract');
  } else if (res.action !== 'none') {
    pageAudio.playCue('uiConfirm');
  }
  renderHud();
}

function toggleAtlas(forceOpen = null) {
  const open = forceOpen !== null ? forceOpen : els.atlasOverlay.hidden;
  els.atlasOverlay.hidden = !open;
  els.toggleAtlasBtn.setAttribute('aria-expanded', String(open));
  if (open) {
    autoWalkQueue = [];
    selectedAtlasMapId = session.mapId;
    renderAtlasFilters();
    renderCampaignAtlas();
  }
}

// Click directly on 2D map canvas to walk or interact
canvas.addEventListener('click', (event) => {
  if (session.activeDialogue || session.activeStoryworldClusterId) return;
  const rect = canvas.getBoundingClientRect();
  const tx = Math.floor(((event.clientX - rect.left) / rect.width) * 20);
  const ty = Math.floor(((event.clientY - rect.top) / rect.height) * 12);
  const map = getAtlasMap(session.mapId);
  const isNpc = map.npcs.some((n) => n.x === tx && n.y === ty);
  const path = computePathTo(map, session.position, { x: tx, y: ty }, isNpc);
  if (path.length === 0 && Math.max(Math.abs(tx - session.position.x), Math.abs(ty - session.position.y)) <= 1) {
    triggerInteract();
  } else {
    autoWalkQueue = path;
  }
});

// Quick entity chip clicks: walk or immediately confront/open!
els.quickEntities.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-chip-kind]');
  if (!btn) return;
  const map = getAtlasMap(session.mapId);
  const kind = btn.dataset.chipKind;
  const id = btn.dataset.chipId;
  if (kind === 'combat') {
    const spawn = getActiveCombatSpawns(session, map).find((s) => s.encounterId === id);
    if (spawn) {
      const res = triggerCombatConfrontation(session, spawn, { storyworldState });
      session = res.session;
      persistOverworldMeta(session);
      renderHud();
    }
  } else if (kind === 'storyworld') {
    session = Object.freeze({ ...session, activeStoryworldClusterId: id, activeDialogue: null, revision: session.revision + 1 });
    renderHud();
  } else if (kind === 'npc') {
    const npc = map.npcs.find((n) => n.id === id);
    if (npc) {
      const path = computePathTo(map, session.position, { x: npc.x, y: npc.y }, true);
      if (path.length === 0) triggerInteract();
      else autoWalkQueue = path;
    }
  } else if (kind === 'exit') {
    const exit = map.exits.find((e) => e.id === id);
    if (exit) {
      if (isOverworldExitUnlocked(session, exit, storyworldState)) {
        const entered = enterOverworldMap(session, exit.destinationLevelId);
        if (entered.ok) {
          session = entered.session;
          selectedAtlasMapId = session.mapId;
          persistOverworldMeta(session);
          pageAudio.playCue('fieldInteract');
          renderHud();
        }
      } else {
        els.statusLine.textContent = `Exit locked (${exit.condition}) — clear local encounter/objective or toggle Explorer: ON.`;
      }
    }
  }
});

els.dpad.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-move]');
  if (btn) {
    autoWalkQueue = [];
    const [dx, dy] = btn.dataset.move.split(',').map(Number);
    stepMove(dx, dy);
  }
});
els.interactBtn.addEventListener('click', triggerInteract);
els.dlgAdvanceBtn.addEventListener('click', triggerInteract);
els.dlgCloseBtn.addEventListener('click', () => {
  session = Object.freeze({ ...session, activeDialogue: null, pendingBattleLaunch: null, revision: session.revision + 1 });
  renderHud();
});

els.swModalOptions.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-sw-option-id]');
  if (!btn) return;
  const res = applyOverworldStoryworldAction(session, storyworldState, { optionId: btn.dataset.swOptionId });
  if (res.ok) {
    session = res.session;
    storyworldState = res.storyworldState;
    storyworldAdapter.save(storyworldState);
    persistOverworldMeta(session);
    pageAudio.playCue('uiConfirm');
    renderHud();
  }
});

els.swModalContinue.addEventListener('click', () => {
  const res = applyOverworldStoryworldAction(session, storyworldState, { action: 'advance' });
  if (res.ok) {
    session = res.session;
    storyworldState = res.storyworldState;
    storyworldAdapter.save(storyworldState);
    persistOverworldMeta(session);
    pageAudio.playCue('uiConfirm');
    renderHud();
  }
});

els.swModalClose.addEventListener('click', () => {
  session = Object.freeze({ ...session, activeStoryworldClusterId: null, revision: session.revision + 1 });
  renderHud();
});

els.leaderSelect.addEventListener('change', () => {
  session = setOverworldLeader(session, els.leaderSelect.value);
  persistOverworldMeta(session);
  renderHud();
});

els.toggleHdCombatBtn.addEventListener('click', () => {
  session = Object.freeze({ ...session, hdCombatArt: !session.hdCombatArt, revision: session.revision + 1 });
  persistOverworldMeta(session);
  renderHud();
});

els.toggleExplorerBtn.addEventListener('click', () => {
  session = Object.freeze({
    ...session,
    atlasExplorerMode: !session.atlasExplorerMode,
    lastNotice: !session.atlasExplorerMode
      ? 'Atlas Explorer ON: all 48 maps and branching exits unlocked for roaming & inspection.'
      : 'Atlas Explorer OFF: canonical progression gates active.',
    revision: session.revision + 1,
  });
  persistOverworldMeta(session);
  renderHud();
  if (!els.atlasOverlay.hidden) renderCampaignAtlas();
});

els.toggleAtlasBtn.addEventListener('click', () => toggleAtlas());
els.closeAtlasBtn.addEventListener('click', () => toggleAtlas(false));

els.atlasActFilters.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-act-filter]');
  if (!btn) return;
  atlasActFilter = btn.dataset.actFilter;
  renderAtlasFilters();
  renderCampaignAtlas();
});

atlasCanvas.addEventListener('click', (event) => {
  const rect = atlasCanvas.getBoundingClientRect();
  const mx = ((event.clientX - rect.left) / rect.width) * atlasCanvas.width;
  const my = ((event.clientY - rect.top) / rect.height) * atlasCanvas.height;
  let closest = null;
  let bestD = 26;
  for (const map of CAMPAIGN_ATLAS_MAPS) {
    const d = Math.hypot(map.atlasPos.x - mx, map.atlasPos.y - my);
    if (d < bestD) {
      bestD = d;
      closest = map;
    }
  }
  if (closest) {
    selectedAtlasMapId = closest.id;
    renderCampaignAtlas();
  }
});

els.atlasNodeCard.addEventListener('click', (event) => {
  const travelBtn = event.target.closest('[data-atlas-travel]');
  if (travelBtn && !travelBtn.disabled) {
    const entered = enterOverworldMap(session, travelBtn.dataset.atlasTravel);
    if (entered.ok) {
      session = entered.session;
      selectedAtlasMapId = session.mapId;
      persistOverworldMeta(session);
      toggleAtlas(false);
      pageAudio.playCue('fieldInteract');
      renderHud();
    }
    return;
  }
  const fightBtn = event.target.closest('[data-atlas-fight]');
  if (fightBtn) {
    const mapId = fightBtn.dataset.atlasMap;
    const encId = fightBtn.dataset.atlasFight;
    const map = getAtlasMap(mapId);
    const href = buildOverworldBattleHref({
      encounterId: encId,
      mapId,
      beatId: map?.beatIds[0] ?? '',
      hdArt: session.hdCombatArt,
    });
    toggleAtlas(false);
    launchSideScrollingCombat(href, encId);
  }
});

// Keyboard navigation
window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
  const key = event.key.toLowerCase();

  if (key === 'm') {
    event.preventDefault();
    toggleAtlas();
    return;
  }
  if (key === 'escape') {
    if (!els.atlasOverlay.hidden) { toggleAtlas(false); return; }
    if (session.activeDialogue) { els.dlgCloseBtn.click(); return; }
    if (session.activeStoryworldClusterId) { els.swModalClose.click(); return; }
    return;
  }
  if (!els.atlasOverlay.hidden) return;

  if (session.activeStoryworldClusterId) {
    const num = Number(key);
    if (num >= 1 && num <= 5) {
      const btn = els.swModalOptions.querySelectorAll('[data-sw-option-id]')[num - 1];
      if (btn) { event.preventDefault(); btn.click(); }
    } else if (key === 'x' || key === 'enter' || key === ' ') {
      if (!els.swModalContinue.hidden) { event.preventDefault(); els.swModalContinue.click(); }
    }
    return;
  }

  if (key === 'x' || key === 'enter' || key === ' ' || key === 'n') {
    event.preventDefault();
    triggerInteract();
    return;
  }

  const moveMap = {
    w: [0, -1], arrowup: [0, -1],
    s: [0, 1], arrowdown: [0, 1],
    a: [-1, 0], arrowleft: [-1, 0],
    d: [1, 0], arrowright: [1, 0],
    q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
  };
  if (moveMap[key]) {
    event.preventDefault();
    autoWalkQueue = [];
    stepMove(...moveMap[key]);
  }
});

function frameLoop(now) {
  if (autoWalkQueue.length > 0 && !session.activeDialogue && !session.activeStoryworldClusterId && els.atlasOverlay.hidden) {
    if (now - lastAutoStepMs >= 115) {
      lastAutoStepMs = now;
      const [dx, dy] = autoWalkQueue.shift();
      stepMove(dx, dy);
    }
  }
  drawOverworld(now);
  requestAnimationFrame(frameLoop);
}

renderHud();
requestAnimationFrame(frameLoop);
