import {
  advanceActionCampaignBattle,
  createActionCampaignBattleResult,
  createActionCampaignBattleSession,
  getActionCampaignAttackChoices,
  getActionCampaignManeuverChoices,
  getActionCampaignSubweaponChoices,
  getCanonicalActionFighterIds,
  parseActionCampaignBattleQuery,
  snapshotActionCampaignBattle,
  switchActionCampaignActor,
} from './action-campaign-battle-model.mjs';
import {
  getActionBattleCoaching,
  isOpeningActionEncounter,
} from './action-battle-coaching.mjs';
import {
  collectEnemyTelegraphs,
  createSimulationPacer,
  impactFeedbackForEvents,
  paceSimulation,
  phaseBeatForEvents,
  requestHitStop,
  requestSlowMotion,
  screenShakeOffset,
} from './action-combat-feedback.mjs';
import {
  createOpeningPlaytestStorageAdapter,
  recordOpeningPlaytestRestart,
} from './opening-playtest-feedback.mjs';
import {
  createAdvancementStorageAdapter,
  createAdvancementState,
  getEncounterWinCount,
  getParty,
  preparePartyForEncounter,
} from './advancement.mjs';
import {
  captureCanonicalStorageSnapshot,
  canonicalStorageSnapshotsMatch,
  loadActionLaboratorySeed,
} from './action-laboratory-storage.mjs';
import {
  resolveCompactActionKeyDown,
  resolveCompactActionKeyUp,
} from './action-input-grammar.mjs';
import { getDefaultBrowserStorage } from './browser-storage.mjs';
import { mountAudioControls } from './audio-controls.mjs';
import { isBossEncounter } from './content/encounters.mjs';
import { createBattleBarkRuntime } from './battle-bark-runtime.mjs';
import { getBattleStageArt } from './battle-stage-art.mjs';
import {
  ACTION_STAGE_BACKDROP_SUITE,
  ACTION_STAGE_SURFACE_TILES,
  getActionStageBackdrop,
  planActionStageSurfaces,
  resolveActionStageRenderMode,
} from './action-stage-backdrop-atlas.mjs';
import {
  ACTION_OBJECTIVE_ATLAS,
  actionObjectiveImageHasExpectedSize,
  createActionObjectiveArtView,
  resolveActionObjectiveAnchorArt,
  resolveActionObjectiveObjectArt,
  resolveActionObjectiveTokenArt,
} from './action-objective-atlas.mjs';
import { layoutCanvasLabels, shortenActorName } from './action-label-layout.mjs';
import {
  BOSS_COMBAT_ATLAS,
  BOSS_DEFEAT_HOLD_MS,
  BOSS_TRANSITION_HOLD_MS,
  getBossCombatDrawPlacement,
  getBossCombatFrame,
  hasBossCombatTemplate,
} from './boss-combat-atlas.mjs';
import { animationDrawPlacement, createAnimationSheetLoader } from './animation-clip-runtime.mjs';
import { createHdPaintedArtRuntime, getHdArtMode } from './hd-painted-animation.mjs';
import { createHdBossVfxRuntime, HD_BOSS_VFX_NAMES } from './hd-boss-vfx.mjs';
import { hdKurozanePhaseId, selectHdKurozaneForm } from './hd-kurozane-phase.mjs';
import {
  BOSS_ANIMATION_SUITE,
  bossAnimationManifestUrl,
  hasBossAnimationClips,
  sampleBossAnimation,
  selectBossAnimationClip,
} from './boss-animation-clips.mjs';
import {
  COOLDOWN_RING_INNER,
  COOLDOWN_RING_OUTER,
  PARTY_LABEL_BOTTOM_OFFSET,
  advanceCooldownTracker,
  cooldownRingBox,
  cooldownRingCenter,
  cooldownRingPips,
  cooldownRingPlan,
} from './cooldown-ring.mjs';
import {
  PARTY_EXTENDED_GEOMETRY,
  resolveCooldownPose,
  samplePartyExtended,
  samplePartyExtendedPhase,
  samplePartyExtendedProgress,
  samplePartyTired,
} from './party-extended-animation.mjs';
import {
  ENEMY_COMBAT_ANIMATION_ATLAS,
  hasEnemyCombatAnimation,
  sampleEnemyCombatAnimation,
  sampleEnemyCombatAnimationIdle,
  sampleEnemyCombatAnimationPhase,
} from './enemy-combat-animation-atlas.mjs';
import { ENEMY_ATLAS, getEnemyAtlasFrame } from './enemy-atlas.mjs';
import {
  createLoadoutStorageAdapter,
  createLoadoutState,
  syncPartyVitals,
} from './loadout.mjs';
import {
  createPlaytimeState,
  createPlaytimeStorageAdapter,
  getBattlePlaytimeCategory,
  isPlaytimeInactive,
  recordPlaytime,
} from './playtime.mjs';
import { createQuestStorageAdapter } from './quest-runtime.mjs';
import { createFieldStorageAdapter } from './field-runtime.mjs';
import {
  createRunReceiptStorageAdapter,
  recordRunPlaytime,
} from './run-receipt.mjs';
import { createWitnessChronicleStorageAdapter } from './witness-chronicle-runtime.mjs';
import { settleBattleVictory } from './battle-settlement.mjs';
import { PARTY_COMBAT_ATLAS, getPartyCombatFrame } from './party-combat-atlas.mjs';
import {
  PARTY_ANIMATION_GEOMETRY,
  samplePartyAnimation,
  samplePartyAnimationPhase,
} from './roster-animation-atlas.mjs';
import { loadStoryworldBattlePresentation } from './storyworld-battle-bridge.mjs';
import {
  ACTION_SLICE_STORAGE_KEY,
  getActionSliceExpectedEncounter,
  hydrateActionSliceRun,
  recordActionSliceBattleReceipt,
  serializeActionSliceRun,
} from './action-slice-model.mjs';

const query = parseActionCampaignBattleQuery(window.location.search);
const publicFighterIds = Object.freeze({
  ren: 'ren',
  aya: 'aya',
  nikola: 'lise',
  lise: 'lise',
  mateus: 'mateus',
  miyo: 'miyo',
});
const laboratoryQuery = new URLSearchParams(window.location.search);
const sliceRequested = laboratoryQuery.get('slice') === '1';
let sliceRun = null;
if (sliceRequested) {
  let rawSlice = null;
  try {
    rawSlice = sessionStorage.getItem(ACTION_SLICE_STORAGE_KEY);
  } catch {
    rawSlice = null;
  }
  const hydrated = hydrateActionSliceRun(rawSlice);
  const expected = hydrated.ok ? getActionSliceExpectedEncounter(hydrated.value) : null;
  if (hydrated.ok && expected?.encounterId === query.encounterId) sliceRun = hydrated.value;
  else window.location.replace('action-slice.html?checkpoint=invalid');
}
const sliceMode = sliceRun != null;
const canonicalMode = query.canonical && !sliceMode;
const canonicalFighterIds = getCanonicalActionFighterIds(query.encounterId);
const defaultLeadId = canonicalMode ? canonicalFighterIds[0] : 'lise';
const defaultSupportId = canonicalMode ? canonicalFighterIds[1] : 'mateus';
const requestedLeadId = publicFighterIds[String(laboratoryQuery.get('lead') ?? '').toLowerCase()] ?? defaultLeadId;
let requestedSupportId = publicFighterIds[String(laboratoryQuery.get('support') ?? '').toLowerCase()] ?? defaultSupportId;
if (requestedSupportId != null && requestedSupportId === requestedLeadId) {
  requestedSupportId = requestedLeadId === 'mateus' ? 'lise' : 'mateus';
}
const BATTLE_FIGHTER_ACTOR_IDS = Object.freeze(canonicalMode
  ? [...canonicalFighterIds]
  : sliceMode
    ? [...sliceRun.fighters]
    : [requestedLeadId, requestedSupportId]);
const sliceBattleVitals = sliceMode ? structuredClone(sliceRun.vitals) : null;
const canonicalStorage = getDefaultBrowserStorage();
const canonicalStorageAtEntry = captureCanonicalStorageSnapshot(canonicalStorage);
const openingPlaytestAdapter = createOpeningPlaytestStorageAdapter();
const advancementAdapter = createAdvancementStorageAdapter(canonicalStorage);
const loadoutAdapter = createLoadoutStorageAdapter(canonicalStorage);
const runReceiptAdapter = createRunReceiptStorageAdapter(canonicalStorage);
const playtimeAdapter = createPlaytimeStorageAdapter(canonicalStorage);
const questAdapter = createQuestStorageAdapter(canonicalStorage);
const witnessAdapter = createWitnessChronicleStorageAdapter(canonicalStorage);
const fieldAdapter = createFieldStorageAdapter(canonicalStorage);
const advancementLoad = canonicalMode ? advancementAdapter.load() : null;
const loadoutLoad = canonicalMode ? loadoutAdapter.load() : null;
const receiptLoad = canonicalMode ? runReceiptAdapter.load() : null;
const playtimeLoad = canonicalMode ? playtimeAdapter.load() : null;
const laboratorySeed = sliceMode
  ? { advancement: createAdvancementState(), loadout: createLoadoutState(), runReceipt: null }
  : canonicalMode
    ? {
        advancement: advancementLoad?.ok ? advancementLoad.state : createAdvancementState(),
        loadout: loadoutLoad?.ok ? loadoutLoad.value : createLoadoutState(),
        runReceipt: receiptLoad?.ok && receiptLoad.found ? receiptLoad.state : null,
      }
    : loadActionLaboratorySeed(canonicalStorage);
let advancementState = preparePartyForEncounter(
  laboratorySeed.advancement,
  query.encounterId,
);
let loadoutState = laboratorySeed.loadout;
const syncedLoadout = syncPartyVitals(loadoutState, getParty(advancementState));
if (syncedLoadout.ok) loadoutState = syncedLoadout.state;
let runReceiptState = laboratorySeed.runReceipt;
let playtimeState = canonicalMode && playtimeLoad?.ok ? playtimeLoad.state : createPlaytimeState();
const encounterWinCountAtEntry = getEncounterWinCount(advancementState, query.encounterId);
const introRequired = canonicalMode
  && encounterWinCountAtEntry === 0
  && isOpeningActionEncounter(query.encounterId);
const comboFormationPresent = ['lise', 'mateus'].every((actorId) => (
  BATTLE_FIGHTER_ACTOR_IDS.includes(actorId)
));
let encounterStarted = !introRequired;
let battlePlaytimeCategory = getBattlePlaytimeCategory(encounterWinCountAtEntry);
let playtimeLastSample = performance.now();
let playtimeLastActivity = playtimeLastSample;
let playtimeUnsavedMs = 0;
let runReceiptPendingMs = 0;
let runReceiptPendingCategory = null;
if (canonicalMode) {
  advancementAdapter.save(advancementState);
  loadoutAdapter.save(loadoutState);
}

let session = createActionCampaignBattleSession({
  encounterId: query.encounterId,
  advancementState,
  loadoutState,
  fighterActorIds: BATTLE_FIGHTER_ACTOR_IDS,
  partyVitals: sliceBattleVitals,
});
const pageAudio = mountAudioControls({
  desiredLoop: isBossEncounter(session.encounter) ? 'boss' : 'battle',
});

const elements = {
  canvas: document.querySelector('#actionCampaignCanvas'),
  battleIntro: document.querySelector('#battleIntro'),
  battleIntroTitle: document.querySelector('#battleIntroTitle'),
  beginBattle: document.querySelector('#beginBattle'),
  battlePauseOverlay: document.querySelector('#battlePauseOverlay'),
  resumeBattle: document.querySelector('#resumeBattle'),
  pauseRestartBattle: document.querySelector('#pauseRestartBattle'),
  pauseBattle: document.querySelector('#pauseBattle'),
  pauseCurtain: document.querySelector('#pauseCurtain'),
  battleModeLabel: document.querySelector('#battleModeLabel'),
  encounterTitle: document.querySelector('#encounterTitle'),
  encounterSubtitle: document.querySelector('#encounterSubtitle'),
  campaignLink: document.querySelector('#campaignLink'),
  continueCampaign: document.querySelector('#continueCampaign'),
  stageLabel: document.querySelector('#stageLabel'),
  stageName: document.querySelector('#stageName'),
  stateBadge: document.querySelector('#battleStateBadge'),
  controlledActor: document.querySelector('#controlledActor'),
  partyTitle: document.querySelector('#partyTitle'),
  reserveSupport: document.querySelector('#reserveSupport'),
  partyReadout: document.querySelector('#partyReadout'),
  enemyReadout: document.querySelector('#enemyReadout'),
  objectiveText: document.querySelector('#objectiveText'),
  objectiveRuntimeStatus: document.querySelector('#objectiveRuntimeStatus'),
  objectiveRequirements: document.querySelector('#objectiveRequirements'),
  attackTimers: document.querySelector('#attackTimers'),
  subweaponTimers: document.querySelector('#subweaponTimers'),
  movementReadout: document.querySelector('#movementReadout'),
  risingGuide: document.querySelector('#risingGuide'),
  airGuide: document.querySelector('#airGuide'),
  risingTouch: document.querySelector('#risingTouch'),
  airTouch: document.querySelector('#airTouch'),
  comboAvailability: document.querySelector('#comboAvailability'),
  comboArts: document.querySelector('#comboArts'),
  comboProximity: document.querySelector('#comboProximity'),
  comboTitle: document.querySelector('#comboTitle'),
  comboPanel: document.querySelector('#comboPanel'),
  comboGuide: document.querySelector('#comboGuide'),
  comboTouch: document.querySelector('#comboTouch'),
  announcement: document.querySelector('#battleAnnouncement'),
  eventLog: document.querySelector('#eventLog'),
  settlementStatus: document.querySelector('#settlementStatus'),
  settlementKicker: document.querySelector('#settlementKicker'),
  restartBattle: document.querySelector('#restartBattle'),
  storyworldCard: document.querySelector('#storyworldCard'),
  storyworldEyebrow: document.querySelector('#storyworldEyebrow'),
  storyworldTitle: document.querySelector('#storyworldTitle'),
  storyworldDecision: document.querySelector('#storyworldDecision'),
  storyworldConsequence: document.querySelector('#storyworldConsequence'),
  battleCoachTitle: document.querySelector('#battleCoachTitle'),
  battleCoachSummary: document.querySelector('#battleCoachSummary'),
  battleCoachSteps: document.querySelector('#battleCoachSteps'),
};

const context = elements.canvas.getContext('2d');
context.imageSmoothingEnabled = false;
const held = {
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  interact: false,
};
const gamepadHeld = { left: false, right: false, up: false, down: false, jump: false, interact: false };
const previousGamepadButtons = [];
const pressed = { jump: false, attackIndex: null, subweaponId: null, combo: false };
const lastDirectionTapAt = { left: -Infinity, right: -Infinity };
let lastTimestamp = performance.now();
let hidden = document.hidden;
let userPaused = false;
let laboratoryComplete = false;
let laboratoryResult = null;
let settlementRetryAt = 0;
const recentMessages = [];
const flyouts = [];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
// Presentation-only impact state. The pacer only decides how much wall time a
// frame hands to the fixed-step kernel; it never edits a step's content.
let simulationPacer = createSimulationPacer();
let screenShake = { amplitudePx: 0, durationMs: 0, remainingMs: 0 };
let phaseBanner = null;
let phaseFlash = { remainingMs: 0, durationMs: 0 };
const staggerBursts = [];
const interruptedTelegraphs = [];
let interruptCount = 0;
let telegraphFrame = [];
const displayedObjectiveText = sliceMode && session.encounter.id === 'c1-tithe-hound'
  ? 'Defeat the Tithe Hound.'
  : session.encounter.objective.text;

elements.encounterTitle.textContent = session.encounter.name;
elements.encounterSubtitle.textContent = displayedObjectiveText;
elements.stageName.textContent = session.stage.id.replaceAll('-', ' ').toUpperCase();
elements.campaignLink.href = query.returnTarget;
elements.continueCampaign.href = query.returnTarget;
elements.canvas.dataset.encounterId = session.encounter.id;
elements.canvas.dataset.objectiveType = session.encounter.objective.type;
elements.canvas.dataset.stageId = session.stage.id;
elements.canvas.dataset.stageMinX = String(session.stage.bounds.minX);
elements.canvas.dataset.stageMaxX = String(session.stage.bounds.maxX);
elements.canvas.dataset.sliceMode = String(sliceMode);
elements.canvas.dataset.canonicalMode = String(canonicalMode);
elements.canvas.dataset.introRequired = String(introRequired);
elements.canvas.dataset.introReady = String(encounterStarted);

const battleBarkRuntime = createBattleBarkRuntime({
  storage: canonicalStorage,
  resolveAttackSlot: (actorId, attackId) => (
    getActionCampaignAttackChoices(session, actorId).findIndex((choice) => choice.id === attackId)
  ),
  onStateChange: (state) => {
    elements.canvas.dataset.battleBarkState = state.statusKind;
    if (state.lastBarkId) elements.canvas.dataset.lastBattleBarkId = state.lastBarkId;
  },
});
elements.canvas.dataset.battleBarkState = battleBarkRuntime.getState().statusKind;
elements.stageLabel.textContent = canonicalMode ? 'SIDE-VIEW BATTLE STAGE' : 'SIDE-VIEW TRAINING STAGE';
elements.partyTitle.textContent = BATTLE_FIGHTER_ACTOR_IDS.length > 1 ? 'Tag fighters' : 'Solo fighter';
elements.partyReadout.setAttribute('aria-label', 'Combat party');
elements.settlementKicker.textContent = canonicalMode ? 'BATTLE RESULT' : 'TRAINING RESULT';
elements.comboPanel.hidden = !comboFormationPresent;
elements.comboGuide.hidden = !comboFormationPresent;
elements.comboTouch.hidden = !comboFormationPresent;
elements.battleIntro.hidden = !introRequired;
elements.battleIntroTitle.textContent = `Ready: ${getActionBattleCoaching(session.encounter.id).title}`;
elements.restartBattle.disabled = introRequired;
document.body.classList.toggle('intro-waiting', introRequired);
if (sliceMode) {
  elements.battleModeLabel.textContent = 'ACTION SLICE · SESSION CHECKPOINT';
  elements.campaignLink.textContent = 'Leave slice';
  elements.continueCampaign.textContent = 'Continue slice';
  elements.settlementStatus.textContent = 'Victory preserves duo HP only in this session-local slice checkpoint.';
} else if (canonicalMode) {
  elements.battleModeLabel.textContent = 'CAMPAIGN BATTLE · LIVE CONSEQUENCES';
  elements.campaignLink.textContent = 'Leave battle';
  elements.continueCampaign.textContent = 'Continue campaign';
  elements.settlementStatus.textContent = 'Victory saves rewards, surviving HP, and story progress before Continue unlocks.';
}

const storyworld = loadStoryworldBattlePresentation({
  encounterId: session.encounter.id,
  runId: runReceiptState?.runId,
});
if (storyworld) {
  elements.storyworldCard.hidden = false;
  elements.storyworldEyebrow.textContent = storyworld.eyebrow;
  elements.storyworldTitle.textContent = storyworld.title;
  elements.storyworldDecision.textContent = storyworld.decisionText;
  elements.storyworldConsequence.textContent = storyworld.consequenceText;
}

const art = {
  party: { image: new Image(), ready: false, source: PARTY_COMBAT_ATLAS },
  partyAnimation: { image: new Image(), ready: false, source: PARTY_ANIMATION_GEOMETRY },
  partyExtended: { image: new Image(), ready: false, source: PARTY_EXTENDED_GEOMETRY },
  enemy: { image: new Image(), ready: false, source: ENEMY_ATLAS },
  enemyAnimation: { image: new Image(), ready: false, source: ENEMY_COMBAT_ANIMATION_ATLAS },
  boss: { image: new Image(), ready: false, source: BOSS_COMBAT_ATLAS },
  stage: { image: new Image(), ready: false, source: getBattleStageArt(session.encounter.levelId) },
  backdrop: { image: new Image(), ready: false, source: getActionStageBackdrop(session.stage.id) },
  backdropTiles: { image: new Image(), ready: false, source: null },
  objective: { image: new Image(), ready: false, source: ACTION_OBJECTIVE_ATLAS },
};
if (art.backdrop.source) art.backdropTiles.source = ACTION_STAGE_SURFACE_TILES;
const stageSurfacePlan = planActionStageSurfaces(session.stage, art.backdrop.source);

function loadArt(key) {
  const record = art[key];
  if (!record.source) return;
  elements.canvas.dataset[`${key}ArtState`] = 'loading';
  record.image.decoding = 'async';
  record.image.addEventListener('load', () => {
    const width = record.source.width ?? record.source.sourceWidth;
    const height = record.source.height ?? record.source.sourceHeight;
    record.ready = record.image.naturalWidth === width && record.image.naturalHeight === height;
    elements.canvas.dataset[`${key}ArtState`] = record.ready ? 'ready' : 'wrong-size';
  }, { once: true });
  record.image.addEventListener('error', () => {
    elements.canvas.dataset[`${key}ArtState`] = 'unavailable';
  }, { once: true });
  record.image.src = record.source.url;
}

for (const key of ['party', 'partyAnimation', 'partyExtended', 'enemy', 'enemyAnimation', 'boss', 'stage', 'backdrop', 'backdropTiles', 'objective']) loadArt(key);

// Developer opt-in rendered-art lane. Loading is lazy, per-template, and can
// never feed back into the fixed-step kernel, objectives, collision or saves.
const hdPaintedEnabled = getHdArtMode(window.location.search) === 'hd';
const hdMotionEnabled = hdPaintedEnabled && laboratoryQuery.get('motion') !== '0';
const hdReviewedMotionEnabled = hdMotionEnabled && laboratoryQuery.get('motion') === 'reviewed';
const hdEnemyCardTemplates = new Set(['silk-jorogumo', 'bell-moth', 'cinder-hound', 'razor-bamboo-stalker']);
elements.canvas.dataset.hdArtMode = hdPaintedEnabled ? 'hd' : 'classic';
elements.canvas.dataset.hdArtState = hdPaintedEnabled ? 'loading' : 'off';
elements.canvas.dataset.hdArtDrawCount = '0';
elements.canvas.dataset.hdMotionState = hdMotionEnabled ? 'loading' : 'off';
elements.canvas.dataset.hdMotionLane = hdReviewedMotionEnabled ? 'reviewed' : 'canonical';
elements.canvas.dataset.hdMotionActualSource = 'pending';
elements.canvas.dataset.hdMotionClip = '';
elements.canvas.dataset.hdMotionFrame = '';
const hdPaintedArt = createHdPaintedArtRuntime({
  enabled: hdPaintedEnabled,
  allowBossStudies: true,
  motionEnabled: hdMotionEnabled,
  reviewedMotionEnabled: hdReviewedMotionEnabled,
  onMotionChange: (id, clip, state) => {
    elements.canvas.dataset.hdMotionTemplate = id;
    elements.canvas.dataset.hdMotionClip = clip;
    elements.canvas.dataset.hdMotionState = state;
  },
  onMotionFrame: (id, clip, frame, origin) => {
    elements.canvas.dataset.hdMotionActualSource = origin ?? 'canonical';
    elements.canvas.dataset.hdMotionTemplate = id;
    elements.canvas.dataset.hdMotionClip = clip;
    elements.canvas.dataset.hdMotionFrame = String(frame);
    elements.canvas.dataset.hdMotionState = 'ready';
  },
  fetchJson: async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('HD asset HTTP ' + response.status);
    return response.json();
  },
  createImage: () => new Image(),
  onChange: (id, state) => {
    elements.canvas.dataset.hdArtTemplate = id;
    elements.canvas.dataset.hdArtState = state;
    if (state === 'ready' && hdEnemyCardTemplates.has(id)) {
      const url = './assets/art/hd-painted-v1/cards/' + id + '.png';
      fetch(url, { method: 'HEAD' }).then((response) => {
        if (!response.ok) return;
        const link = document.querySelector('#hdEnemyArtLink');
        if (!link) return;
        link.href = url;
        link.textContent = 'View ' + id.replaceAll('-', ' ') + ' encounter card';
        link.hidden = false;
      }).catch(() => {}); // The card is optional; a failed request leaves the link hidden.
    }
  },
});

// Committed source-derived animation bridge for the 16 regular enemies whose
// premium painted six-pose masters remain in production. This art lane comes
// AFTER the first-party painted pack. Both lanes are presentation-only.
// Presentation-only VFX for six named bosses. Existing pixel/painted boss
// bodies remain untouched and the fixed-step kernel owns telegraph timings.
const hdBossVfx = createHdBossVfxRuntime({
  enabled: hdPaintedEnabled,
  fetchJson: async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Boss VFX HTTP '+response.status);
    return response.json();
  },
  createImage: () => new Image(),
  onChange: (id, stage, state) => {
    elements.canvas.dataset.hdBossVfxId = id;
    elements.canvas.dataset.hdBossVfxStage = stage;
    elements.canvas.dataset.hdBossVfxState = state;
  },
  onFrame: (id, stage, frame) => {
    elements.canvas.dataset.hdBossVfxId = id;
    elements.canvas.dataset.hdBossVfxStage = stage;
    elements.canvas.dataset.hdBossVfxFrame = String(frame);
    elements.canvas.dataset.hdBossVfxState = 'ready';
  },
});
if (hdPaintedEnabled) {
  for (const template of new Set(Object.values(session.actorTemplates ?? {}))) {
    if (!HD_BOSS_VFX_NAMES.includes(template)) continue;
    void hdBossVfx.request(template, 'windup');
    void hdBossVfx.request(template, 'active');
  }
}

const hdMissingArt = createHdPaintedArtRuntime({
  root: './assets/art/hd-painted-v1/overlay-missing-v1/',
  enabled: hdPaintedEnabled,
  motionEnabled: hdMotionEnabled,
  fetchJson: async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Source-derived art HTTP ' + response.status);
    return response.json();
  },
  createImage: () => new Image(),
  onChange: (id, state) => {
    elements.canvas.dataset.hdSourceDerivedId = id;
    elements.canvas.dataset.hdSourceDerivedState = state;
  },
  onMotionChange: (id, clip, state) => {
    elements.canvas.dataset.hdSourceDerivedId = id;
    elements.canvas.dataset.hdSourceDerivedClip = clip;
    elements.canvas.dataset.hdSourceDerivedMotionState = state;
  },
  onMotionFrame: (id, clip, frame) => {
    elements.canvas.dataset.hdSourceDerivedId = id;
    elements.canvas.dataset.hdSourceDerivedClip = clip;
    elements.canvas.dataset.hdSourceDerivedFrame = String(frame);
    elements.canvas.dataset.hdSourceDerivedMotionState = 'ready';
  },
});

// v2 boss clips: lazily fetch only the bosses this encounter contains. Any
// failure (fetch, validation, wrong sheet size) leaves the static atlas path.
const bossAnimationLoader = createAnimationSheetLoader({
  resolveManifestUrl: bossAnimationManifestUrl,
  fetchJson: (url) => fetch(url).then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return response.json();
  }),
  createImage: () => new Image(),
  validateOptions: { requiredClips: BOSS_ANIMATION_SUITE.requiredClips },
  onChange: () => updateBossAnimationArtState(),
});
const bossAnimationTimers = {
  session: null,
  defeatStartedAt: new Map(),
  transitionStartedAt: new Map(),
  phaseRevision: new Map(),
  staggerPeakMs: new Map(),
};

function encounterBossAnimationTemplates() {
  return [...new Set(Object.values(session.actorTemplates ?? {}))].filter(hasBossAnimationClips);
}

function updateBossAnimationArtState() {
  const templates = encounterBossAnimationTemplates();
  const states = templates.map((id) => bossAnimationLoader.state(id));
  const state = !templates.length ? 'unmapped'
    : states.every((value) => value === 'ready') ? 'ready'
      : states.find((value) => value !== 'ready' && value !== 'loading') ?? 'loading';
  setCanvasDataset('bossAnimArtState', state);
  setCanvasDataset('bossAnimTemplates', templates.join(' '));
}

for (const bossTemplateId of encounterBossAnimationTemplates()) bossAnimationLoader.request(bossTemplateId);
updateBossAnimationArtState();
if (!art.backdrop.source) elements.canvas.dataset.backdropArtState = 'unmapped';
elements.canvas.dataset.backdropId = art.backdrop.source?.id ?? '';

function clearHeld() {
  held.left = false;
  held.right = false;
  held.up = false;
  held.down = false;
  held.jump = false;
  held.interact = false;
  lastDirectionTapAt.left = -Infinity;
  lastDirectionTapAt.right = -Infinity;
  pressed.jump = false;
  pressed.attackIndex = null;
  pressed.subweaponId = null;
  pressed.combo = false;
  Object.assign(gamepadHeld, { left: false, right: false, up: false, down: false, jump: false, interact: false });
  previousGamepadButtons.length = 0;
}

function announce(message) {
  if (!message) return;
  const existingIndex = recentMessages.indexOf(message);
  if (existingIndex >= 0) recentMessages.splice(existingIndex, 1);
  recentMessages.unshift(message);
  recentMessages.splice(8);
  elements.announcement.textContent = message;
}

function beginEncounter() {
  if (encounterStarted) return false;
  encounterStarted = true;
  userPaused = false;
  clearHeld();
  elements.battleIntro.hidden = true;
  if (elements.battlePauseOverlay) elements.battlePauseOverlay.hidden = true;
  elements.restartBattle.disabled = false;
  if (elements.pauseBattle) elements.pauseBattle.disabled = false;
  elements.canvas.dataset.introReady = 'true';
  document.body.classList.remove('intro-waiting');
  const now = performance.now();
  lastTimestamp = now;
  playtimeLastSample = now;
  playtimeLastActivity = now;
  const snapshot = snapshotActionCampaignBattle(session);
  void battleBarkRuntime.playEncounterIntro(snapshot);
  announce(`${session.encounter.name} begins. Movement is live.`);
  renderDom(snapshot);
  draw(snapshot, 0);
  elements.canvas.focus();
  return true;
}

function setUserPaused(nextPaused) {
  const target = Boolean(nextPaused);
  if (target && (!encounterStarted || hidden || session.outcome != null)) return false;
  if (userPaused === target) return false;
  userPaused = target;
  clearHeld();
  if (elements.battlePauseOverlay) elements.battlePauseOverlay.hidden = !userPaused;
  if (elements.pauseBattle) {
    elements.pauseBattle.setAttribute('aria-pressed', String(userPaused));
    elements.pauseBattle.innerHTML = userPaused ? 'Resume <kbd>Esc</kbd>' : 'Pause <kbd>Esc</kbd>';
  }
  elements.canvas.dataset.paused = String(hidden || userPaused || !encounterStarted);
  elements.canvas.dataset.userPaused = String(userPaused);
  const now = performance.now();
  playtimeLastSample = now;
  if (userPaused) {
    flushCanonicalPlaytime();
    announce('Battle paused. Press Esc or Resume to continue.');
    elements.resumeBattle?.focus();
  } else {
    lastTimestamp = now;
    playtimeLastActivity = now;
    announce('Battle resumed.');
    elements.canvas.focus();
  }
  renderDom(snapshotActionCampaignBattle(session));
  return true;
}

function templateId(actorId) {
  return session.actorTemplates[actorId] ?? actorId;
}

function attackName(attackId) {
  return session.spec.kernelConfig.attacks[attackId]?.name ?? attackId;
}

function maneuverName(maneuverId, actorId = null) {
  return getActionCampaignManeuverChoices(session, actorId ?? undefined)
    .find(({ id }) => id === maneuverId)?.name ?? maneuverId;
}

function queueManeuver(maneuverId) {
  if (!encounterStarted || hidden || userPaused || session.outcome) return;
  const inputRequest = { id: maneuverId, requestedAt: performance.now() };
  const snapshot = advanceActionCampaignBattle(session, 0, {
    left: held.left,
    right: held.right,
    jumpHeld: held.jump,
    maneuverPressed: maneuverId,
  });
  consumeSnapshotEvents(snapshot, inputRequest);
  renderDom(snapshot);
}

function queueTagSwitch(direction = 1) {
  if (!encounterStarted || hidden || userPaused || session.outcome) return;
  const result = switchActionCampaignActor(session, direction);
  const snapshot = snapshotActionCampaignBattle(session);
  if (!result.ok) {
    const wait = result.remainingMs > 0 ? ` (${result.remainingMs} ms)` : '';
    announce(`Tag unavailable: ${String(result.reason).replaceAll('-', ' ')}${wait}.`);
  } else {
    void battleBarkRuntime.handleCombatEvents(
      [{ type: 'control-switch', actorId: result.actorId ?? snapshot.kernel.controlledActorId }],
      snapshot,
    );
  }
  renderDom(snapshot);
}

function controlledActorIsGrounded() {
  const kernel = snapshotActionCampaignBattle(session).kernel;
  return kernel.actors.find(({ id }) => id === kernel.controlledActorId)?.grounded ?? true;
}

function applyCompactEdge(edge) {
  if (edge?.type === 'maneuver') queueManeuver(edge.id);
  else if (edge?.type === 'jump') pressed.jump = true;
  else if (edge?.type === 'attack') pressed.attackIndex = edge.index;
  else if (edge?.type === 'subweapon') pressed.subweaponId = edge.id;
}

function describeEvent(event, snapshot) {
  const actor = snapshot.kernel.actors.find(({ id }) => id === event.actorId);
  const target = snapshot.kernel.actors.find(({ id }) => id === event.targetId);
  if (event.type === 'combo-start') {
    const arts = snapshot.combo.participants.map(({ attackName }) => attackName).join(' + ');
    return `${snapshot.combo.name} begins: ${arts}.`;
  }
  if (event.type === 'combo-blocked') {
    return `${event.name} unavailable: ${formatComboReason(event.reasons?.[0])}.`;
  }
  if (event.type === 'subweapon-used') {
    return `${actor?.name ?? event.actorId} spends ${event.name}; ${event.stockRemaining} remaining.`;
  }
  if (event.type === 'subweapon-blocked') {
    const wait = event.remainingMs > 0 ? ` (${event.remainingMs} ms)` : '';
    return `${event.name} unavailable: ${String(event.reason).replaceAll('-', ' ')}${wait}.`;
  }
  if (event.type === 'attack-start') return event.comboId
    ? `${actor?.name ?? event.actorId} links ${attackName(event.attackId)} into ${snapshot.combo.name}.`
    : `${actor?.name ?? event.actorId} commits ${attackName(event.attackId)}.`;
  if (event.type === 'attack-complete') return event.comboId
    ? `${actor?.name ?? event.actorId} completes ${attackName(event.attackId)} and can move again.`
    : `${actor?.name ?? event.actorId} can move again; attack ready in ${event.sharedCooldownMs} ms.`;
  if (event.type === 'boss-phase-warning') {
    return `Boss phase warning: ${String(event.toPhaseId).replaceAll('-', ' ')} is next.`;
  }
  if (event.type === 'boss-phase-entered') {
    return `Boss phase: ${String(event.toPhaseId).replaceAll('-', ' ')}.`;
  }
  if (event.type === 'summon-activated') {
    const summoned = snapshot.kernel.actors.find(({ id }) => id === event.summonedActorId);
    return `${actor?.name ?? event.actorId} summons ${summoned?.name ?? event.templateId}.`;
  }
  if (event.type === 'status-applied') {
    return `${actor?.name ?? event.actorId}: ${String(event.statusId).replaceAll('-', ' ')}.`;
  }
  if (event.type === 'effect-displacement') {
    return `${target?.name ?? event.targetId} is ${event.kind === 'pull' ? 'pulled' : 'driven'} ${event.spaces} space${event.spaces === 1 ? '' : 's'}.`;
  }
  if (event.type === 'maneuver-start') return `${actor?.name ?? event.actorId}: ${event.name}.`;
  if (event.type === 'maneuver-complete' && event.reason === 'cancelled') {
    return `${actor?.name ?? event.actorId} cancels ${event.name} into ${String(event.nextAction).replaceAll('-', ' ')}.`;
  }
  if (event.type === 'maneuver-blocked') {
    const wait = event.remainingMs > 0 ? ` (${event.remainingMs} ms)` : '';
    return `${maneuverName(event.maneuverId)} unavailable: ${String(event.reason).replaceAll('-', ' ')}${wait}.`;
  }
  if (event.type === 'hit') {
    const elementalRead = event.essenceMultiplier > 1
      ? ' WEAK'
      : event.essenceMultiplier < 1 ? ' RESIST' : '';
    flyouts.push({
      x: target?.position.x ?? 480,
      y: (target?.position.y ?? 400) - 70,
      text: `${event.damage} ${event.delivery ?? ''}${elementalRead}`.trim(),
      tone: event.essenceMultiplier > 1 ? 'weak' : event.essenceMultiplier < 1 ? 'resist' : 'normal',
      life: 850,
      maxLife: 850,
    });
    const actionName = event.maneuverId ? maneuverName(event.maneuverId, event.actorId) : attackName(event.attackId);
    return `${event.comboId ? `${snapshot.combo.name} linked hit — ` : ''}${actor?.name ?? event.actorId} hits ${target?.name ?? event.targetId} with ${actionName}: ${event.damage} ${event.delivery ?? 'typed'} damage${event.essence ? ` · ${event.essence}` : ''}.`;
  }
  if (event.type === 'hit-ignored') {
    flyouts.push({
      x: target?.position.x ?? 480,
      y: (target?.position.y ?? 400) - 70,
      text: 'INVULNERABLE',
      tone: 'resist',
      life: 520,
      maxLife: 520,
    });
    return `${target?.name ?? event.targetId} is briefly invulnerable.`;
  }
  if (event.type === 'poise-broken') {
    flyouts.push({
      x: actor?.position.x ?? 480,
      y: (actor?.position.y ?? 400) - 104,
      text: 'STAGGER',
      tone: 'stagger',
      life: 900,
      maxLife: 900,
    });
    const source = snapshot.kernel.actors.find(({ id }) => id === event.sourceActorId);
    return `${source?.name ?? event.sourceActorId} breaks the poise of ${actor?.name ?? event.actorId}: ${attackName(event.interruptedAttackId)} is interrupted.`;
  }
  if (event.type === 'control-switch') return `${actor?.name ?? event.actorId} is now under direct control.`;
  if (event.type === 'combat-end') return event.outcome === 'victory' ? 'Objective and combat conditions complete.' : 'The active party has fallen.';
  return null;
}

function consumeSnapshotEvents(snapshot, inputRequest = null) {
  void battleBarkRuntime.handleCombatEvents(snapshot.recentEvents, snapshot);
  let cueToPlay = null;
  const pickCue = (candidate, priority) => {
    if (!cueToPlay || priority > cueToPlay.priority) cueToPlay = { name: candidate, priority };
  };
  for (const event of snapshot.recentEvents) {
    announce(describeEvent(event, snapshot));
    if (event.type === 'hit') {
      elements.canvas.dataset.lastHitTargetId = event.targetId;
      elements.canvas.dataset.lastHitDamage = String(event.damage);
      elements.canvas.dataset.lastHitAtMs = String(event.nowMs);
      if (event.absorbed || event.damage <= 0) pickCue('combatGuard', 2);
      else if (event.poiseBroken || event.comboId || (event.multiplier ?? 1) > 1) pickCue('combatCritical', 4);
      else pickCue('combatHit', 3);
    } else if (event.type === 'hit-ignored') {
      pickCue('combatGuard', 2);
    } else if (event.type === 'poise-broken') {
      pickCue('combatCritical', 5);
    } else if (event.type === 'status-heal') {
      pickCue('combatHeal', 3);
    } else if (event.type === 'boss-phase-entered') {
      pickCue('combatGuard', 4);
    } else if (event.type === 'combat-end') {
      pickCue(event.outcome === 'victory' ? 'uiConfirm' : 'combatDefeat', 6);
    }
    if (event.type !== 'maneuver-start') continue;
    elements.canvas.dataset.lastManeuverId = event.maneuverId;
    elements.canvas.dataset.lastManeuverStartedAtMs = String(event.nowMs);
    if (inputRequest?.id === event.maneuverId) {
      elements.canvas.dataset.lastManeuverInputLatencyMs = String(Math.max(
        0,
        Math.round((performance.now() - inputRequest.requestedAt) * 100) / 100,
      ));
    }
  }
  if (cueToPlay) pageAudio.playCue(cueToPlay.name);
}

function formatComboReason(reason) {
  if (!reason) return 'formation is not ready';
  if (reason.code === 'initiator-not-participant') return 'control Nikola or Mateus to initiate';
  if (reason.code === 'participant-missing') return `${reason.actorId} is not deployed`;
  if (reason.code === 'participant-defeated') return `${reason.actorId} is defeated`;
  if (reason.code === 'participant-committed') return `${reason.actorId} is committed to another animation`;
  if (reason.code === 'signature-attack-unavailable') return `${reason.actorId}'s contributing art is unavailable`;
  if (reason.code === 'signature-attack-not-ready') return `${reason.actorId}'s contributing art has ${Math.ceil(reason.remainingMs ?? 0)} ms cooldown`;
  if (reason.code === 'allies-too-far') return `allies are ${Math.round(reason.separationPx)} px apart; maximum ${reason.maxAllySeparationPx} px`;
  if (reason.code === 'combat-ended') return 'combat has ended';
  return String(reason.code).replaceAll('-', ' ');
}

function clearPendingRunReceiptPlaytime() {
  runReceiptPendingMs = 0;
  runReceiptPendingCategory = null;
}

function flushRunReceiptPlaytime() {
  if (!canonicalMode || !runReceiptState || runReceiptState.status !== 'active') {
    clearPendingRunReceiptPlaytime();
    return true;
  }
  if (runReceiptPendingMs === 0) return true;
  const result = recordRunPlaytime(
    runReceiptState,
    runReceiptState.runId,
    runReceiptPendingCategory,
    runReceiptPendingMs,
    { chapterId: session.encounter.chapterId },
  );
  if (!result.ok) return false;
  const saved = runReceiptAdapter.save(result.state);
  if (!saved.ok) return false;
  runReceiptState = result.state;
  clearPendingRunReceiptPlaytime();
  return true;
}

function queueRunReceiptPlaytime(category, elapsedMs) {
  if (!canonicalMode || !runReceiptState || runReceiptState.status !== 'active') {
    clearPendingRunReceiptPlaytime();
    return;
  }
  if (runReceiptPendingMs > 0 && category !== runReceiptPendingCategory) flushRunReceiptPlaytime();
  if (runReceiptPendingMs === 0) runReceiptPendingCategory = category;
  runReceiptPendingMs += elapsedMs;
  if (runReceiptPendingMs >= 1000) flushRunReceiptPlaytime();
}

function sampleCanonicalPlaytime(now, elapsedMs) {
  if (!canonicalMode || laboratoryComplete || session.outcome != null || userPaused) return;
  const sample = Math.max(0, Math.min(1000, Math.floor(elapsedMs)));
  if (sample === 0 || isPlaytimeInactive({
    nowMs: now,
    lastActivityMs: playtimeLastActivity,
    visible: document.visibilityState === 'visible',
  })) return;
  playtimeState = recordPlaytime(
    playtimeState,
    battlePlaytimeCategory,
    sample,
    { chapterId: session.encounter.chapterId },
  );
  queueRunReceiptPlaytime(battlePlaytimeCategory, sample);
  playtimeUnsavedMs += sample;
  if (playtimeUnsavedMs >= 10_000) {
    playtimeAdapter.save(playtimeState);
    playtimeUnsavedMs = 0;
  }
}

function flushCanonicalPlaytime() {
  if (!canonicalMode) return true;
  const receiptSaved = flushRunReceiptPlaytime();
  const playtimeSaved = playtimeAdapter.save(playtimeState);
  if (playtimeSaved.ok) playtimeUnsavedMs = 0;
  return receiptSaved && playtimeSaved.ok;
}

function completeLaboratoryResult() {
  if (laboratoryComplete || session.outcome !== 'victory') return;
  if (canonicalMode && performance.now() < settlementRetryAt) return;
  try {
    laboratoryResult ??= createActionCampaignBattleResult(session);
    if (sliceMode) {
      sliceRun = recordActionSliceBattleReceipt(sliceRun, laboratoryResult);
      sessionStorage.setItem(ACTION_SLICE_STORAGE_KEY, serializeActionSliceRun(sliceRun));
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The laboratory result could not be created.';
    elements.settlementStatus.textContent = message;
    announce(message);
    return;
  }
  if (canonicalMode) {
    const settlement = settleBattleVictory({
      resultRecord: laboratoryResult,
      encounter: session.encounter,
      states: {
        advancement: advancementState,
        loadout: loadoutState,
        runReceipt: runReceiptState,
      },
      adapters: {
        advancement: advancementAdapter,
        loadout: loadoutAdapter,
        quest: questAdapter,
        witness: witnessAdapter,
        field: fieldAdapter,
        runReceipt: runReceiptAdapter,
      },
      handoff: query.handoff,
      flushPlaytime: () => ({
        ok: flushCanonicalPlaytime(),
        state: runReceiptState,
      }),
    });
    if (!settlement.ok) {
      settlementRetryAt = performance.now() + 1000;
      elements.canvas.dataset.settlementState = 'retrying';
      elements.settlementStatus.textContent = settlement.message;
      announce(settlement.message);
      return;
    }
    advancementState = settlement.states.advancement;
    loadoutState = settlement.states.loadout;
    runReceiptState = settlement.states.runReceipt;
    settlementRetryAt = 0;
    elements.canvas.dataset.settlementState = 'committed';
    settlement.messages.forEach(announce);
  }
  laboratoryComplete = true;
  elements.canvas.dataset.laboratoryResult = 'complete';
  elements.settlementStatus.textContent = canonicalMode
    ? 'Victory committed atomically: rewards, party vitals, route evidence, and clean-run first-clear proof are saved.'
    : sliceMode
    ? 'Victory and surviving duo HP were saved to the session-only slice checkpoint. Campaign progress, inventory, and rewards are unchanged.'
    : 'Training victory recorded for this session only. Campaign progress, party health, inventory, and rewards are unchanged.';
  elements.continueCampaign.hidden = false;
  elements.continueCampaign.setAttribute('aria-disabled', 'false');
  elements.continueCampaign.focus();
  announce(canonicalMode
    ? 'Victory saved. Continue the campaign when ready.'
    : sliceMode
      ? 'Encounter complete. Continue the combat slice when ready.'
      : 'Training complete. Return to the campaign when ready.');
}

function actorPhase(actor) {
  if (actor.hp <= 0) return 'defeat';
  if (actor.activeAttack) return actor.activeAttack.phase;
  if (actor.activeManeuver) return actor.activeManeuver.id;
  if (!actor.grounded) return 'airborne';
  if (Math.abs(actor.movementIntent.x) > 0) return 'move';
  return 'idle';
}

function partyPose(actor) {
  const phase = actorPhase(actor);
  if (phase === 'defeat') return 'defeat';
  if (phase === 'windup') return 'basic-strike-windup';
  if (phase === 'active') return actor.activeAttack?.attackId.includes('courier-cut') ? 'basic-strike-active' : 'signature-a';
  if (phase === 'recovery') return 'recovery';
  if (phase === 'uppercut') return 'signature-a';
  if (phase === 'thunder-kick') return 'signature-b';
  if (['dash', 'slide', 'move', 'airborne'].includes(phase) && !reducedMotion.matches) return 'move';
  return 'idle';
}

function enemyPose(actor) {
  const phase = actorPhase(actor);
  if (phase === 'defeat') return 'defeat';
  if (phase === 'windup') return 'windup';
  if (phase === 'active') return 'attack';
  if (phase === 'recovery') return 'recovery';
  return 'neutral';
}

function bossPose(actor) {
  const phase = actorPhase(actor);
  if (phase === 'defeat') return 'defeat';
  if (phase === 'windup') return 'telegraph';
  if (phase === 'active') return 'active';
  if (phase === 'recovery') return 'recovery';
  return 'neutral';
}

function drawLegacyStageBackground() {
  const gradient = context.createLinearGradient(0, 0, 0, 540);
  gradient.addColorStop(0, '#0a0810');
  gradient.addColorStop(1, '#17101a');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 960, 540);
  if (art.stage.ready) {
    context.save();
    context.globalAlpha = .68;
    context.drawImage(art.stage.image, 0, -10, 960, 560);
    context.restore();
  }
}

function drawLegacyStageSurfaces() {
  context.fillStyle = 'rgba(4, 3, 8, .38)';
  context.fillRect(0, session.stage.groundY, 960, 540 - session.stage.groundY);
  context.strokeStyle = '#695163';
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(0, session.stage.groundY);
  context.lineTo(960, session.stage.groundY);
  context.stroke();
  for (const platform of session.stage.platforms) {
    context.strokeStyle = '#8b6d78';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(platform.left, platform.y);
    context.lineTo(platform.right, platform.y);
    context.stroke();
  }
}

function drawStageSurfaceTiles() {
  for (const op of stageSurfacePlan) {
    context.drawImage(art.backdropTiles.image, op.sx, op.sy, op.sw, op.sh, op.dx, op.dy, op.dw, op.dh);
  }
}

function drawStage() {
  const stageRender = resolveActionStageRenderMode({
    backdrop: art.backdrop.source,
    backdropReady: art.backdrop.ready,
    tilesReady: art.backdropTiles.ready,
  });
  if (elements.canvas.dataset.stageRender !== stageRender) elements.canvas.dataset.stageRender = stageRender;
  if (stageRender === 'board-fallback') {
    drawLegacyStageBackground();
  } else {
    context.imageSmoothingEnabled = false;
    context.drawImage(art.backdrop.image, 0, 0, ACTION_STAGE_BACKDROP_SUITE.canvasWidth, ACTION_STAGE_BACKDROP_SUITE.canvasHeight);
  }
  if (stageRender === 'backdrop') drawStageSurfaceTiles();
  else drawLegacyStageSurfaces();
  drawObjectiveAnchors();
}

// Objective art: sprites from action-objective-atlas.mjs with exact rectangle
// fallbacks. Tags and HP/progress pips are queued here and drawn after actors
// by drawCanvasLabels() so they stay readable and never overlap actor names.
const objectiveOverlay = { tags: [], pips: [], bars: [] };
const objectiveArtFrame = { sprites: 0, fallbacks: 0, kinds: new Set() };
const objectiveTokenMotion = new Map();
const canvasTextWidths = new Map();
const OBJECTIVE_TAG_FONT = '700 9px ui-monospace, monospace';
const ACTOR_NAME_FONT = '700 10px ui-monospace, monospace';
const ACTOR_ROLE_FONT = '800 8px ui-monospace, monospace';

function objectiveArtReady() {
  return art.objective.ready && actionObjectiveImageHasExpectedSize(art.objective.image);
}

function livingActorTemplateIds() {
  const result = [];
  for (const [actorId, actorTemplateId] of Object.entries(session.actorTemplates ?? {})) {
    const actor = session.kernel.getActor(actorId);
    if (actor && actor.hp > 0 && !(actor.statuses ?? []).some(({ id }) => id === 'dormant-summon')) {
      result.push(actorTemplateId);
    }
  }
  return result;
}

function objectiveArtView(entities, requirementProgress) {
  return createActionObjectiveArtView({
    contractRequirements: session.objectiveContract.requirements,
    requirementProgress,
    entities,
    outcome: session.outcome,
    aliveTemplateIds: livingActorTemplateIds(),
    maxBellCount: session.encounter.objective?.maxBossCounts ?? 0,
  });
}

function drawObjectiveSprite(frame, x, y, facing = 1) {
  const scale = frame.scale;
  context.save();
  context.translate(Math.round(x), Math.round(y));
  if (facing < 0) context.scale(-1, 1);
  context.drawImage(art.objective.image, frame.x, frame.y, frame.width, frame.height,
    -frame.pivotX * scale, -frame.pivotY * scale, frame.width * scale, frame.height * scale);
  context.restore();
}

function queueObjectiveOverlay(resolved, x, y) {
  objectiveArtFrame.sprites += 1;
  objectiveArtFrame.kinds.add(`${resolved.kind}:${resolved.state}`);
  let cursor = Math.round(y - resolved.frame.visualHeight * resolved.frame.scale) - 3;
  const pipSource = resolved.pips ?? resolved.countdown;
  if (pipSource) {
    const width = pipSource.total * 6 - 2;
    const left = Math.round(x - width / 2);
    objectiveOverlay.pips.push({
      left, top: cursor - 4, right: left + width, bottom: cursor,
      filled: pipSource.filled, total: pipSource.total,
      tone: resolved.countdown ? 'countdown' : resolved.urgent ? 'urgent' : 'hp',
    });
    cursor -= 7;
  }
  if (resolved.progress != null) {
    const left = Math.round(x - 16);
    objectiveOverlay.bars.push({ left, top: cursor - 3, right: left + 32, bottom: cursor, value: resolved.progress });
    cursor -= 6;
  }
  if (resolved.label) {
    objectiveOverlay.tags.push({
      id: `objective:${resolved.anchorId ?? resolved.id}`,
      x: Math.round(x),
      bottom: cursor - 1,
      full: resolved.label.full.toUpperCase(),
      short: resolved.label.short.toUpperCase(),
      relevant: resolved.relevant,
      complete: resolved.complete,
      urgent: resolved.urgent === true,
      worldX: x,
      worldY: y,
    });
  }
}

function drawObjectiveAnchorFallback(anchor) {
  objectiveArtFrame.fallbacks += 1;
  context.fillStyle = 'rgba(214, 184, 102, .12)';
  context.strokeStyle = 'rgba(229, 199, 116, .62)';
  context.lineWidth = 2;
  context.fillRect(anchor.x - anchor.width / 2, anchor.y - anchor.height, anchor.width, anchor.height);
  context.strokeRect(anchor.x - anchor.width / 2, anchor.y - anchor.height, anchor.width, anchor.height);
  context.fillStyle = '#e1c675';
  context.font = '700 9px ui-monospace, monospace';
  context.textAlign = 'center';
  context.fillText(anchor.id.toUpperCase(), anchor.x, anchor.y - anchor.height - 6);
}

function drawObjectiveAnchors() {
  const ready = objectiveArtReady();
  const runtime = ready ? session.objectiveRuntime?.snapshot?.() : null;
  const view = ready ? objectiveArtView(session.objectiveEntities, runtime?.requirements ?? []) : null;
  for (const anchor of session.stage.objectiveAnchors) {
    const resolved = view ? resolveActionObjectiveAnchorArt(anchor, view) : null;
    if (resolved?.owner === 'entity') continue;
    if (!resolved?.frame) {
      drawObjectiveAnchorFallback(anchor);
      continue;
    }
    drawObjectiveSprite(resolved.frame, anchor.x, anchor.y);
    queueObjectiveOverlay(resolved, anchor.x, anchor.y);
  }
}

function drawObjectiveObjectFallback(object) {
  objectiveArtFrame.fallbacks += 1;
  const left = object.position.x - object.bounds.width / 2;
  const top = object.position.y - object.bounds.height;
  context.save();
  context.globalAlpha = object.destroyed ? 0.38 : 1;
  context.fillStyle = object.attackable ? '#6f4f86' : '#7e6849';
  context.strokeStyle = object.attackable ? '#dfb4ff' : '#f1d386';
  context.lineWidth = object.attackable ? 3 : 2;
  context.fillRect(left, top, object.bounds.width, object.bounds.height);
  context.strokeRect(left, top, object.bounds.width, object.bounds.height);
  context.fillStyle = '#fff4c8';
  context.font = '800 9px ui-monospace, monospace';
  context.textAlign = 'center';
  context.fillText(
    `${object.id.toUpperCase()} ${object.hp}/${object.maxHp}`,
    object.position.x,
    top - 7,
  );
  context.restore();
}

function drawObjectiveTokenFallback(token) {
  objectiveArtFrame.fallbacks += 1;
  context.save();
  context.translate(token.position.x, token.position.y);
  context.globalAlpha = token.hp <= 0 ? 0.4 : 1;
  context.fillStyle = token.released ? '#d7cab2' : '#8d7897';
  context.strokeStyle = token.secured ? '#8be0a4' : '#f1d386';
  context.lineWidth = token.secured ? 4 : 2;
  context.fillRect(
    -token.bounds.width / 2,
    -token.bounds.height,
    token.bounds.width,
    token.bounds.height,
  );
  context.strokeRect(
    -token.bounds.width / 2,
    -token.bounds.height,
    token.bounds.width,
    token.bounds.height,
  );
  context.fillStyle = '#fff4c8';
  context.font = '800 9px ui-monospace, monospace';
  context.textAlign = 'center';
  context.fillText(
    `${token.id.toUpperCase()} ${token.hp}/${token.maxHp}`,
    0,
    -token.bounds.height - 7,
  );
  context.restore();
}

function trackObjectiveTokenMotion(token) {
  const previous = objectiveTokenMotion.get(token.id);
  const deltaX = previous ? token.position.x - previous.x : 0;
  const moving = Math.abs(deltaX) > 0.05;
  const facing = moving ? Math.sign(deltaX) : previous?.facing ?? 1;
  const motion = { x: token.position.x, facing, moving };
  objectiveTokenMotion.set(token.id, motion);
  return motion;
}

function drawObjectiveEntities(snapshot) {
  const entities = snapshot.objective.entities;
  if (!entities) return;
  const ready = objectiveArtReady();
  const view = ready ? objectiveArtView(entities, snapshot.objective.requirements) : null;
  // Protected scenery first so attackable nodes stay in front of the core.
  const objects = view
    ? [...entities.objects].sort((a, b) => Number(a.attackable) - Number(b.attackable))
    : entities.objects;
  for (const object of objects) {
    const resolved = view ? resolveActionObjectiveObjectArt(object, view) : null;
    if (!resolved?.frame) {
      drawObjectiveObjectFallback(object);
      continue;
    }
    drawObjectiveSprite(resolved.frame, object.position.x, object.position.y);
    queueObjectiveOverlay(resolved, object.position.x, object.position.y);
  }
  for (const token of entities.tokens) {
    const motion = trackObjectiveTokenMotion(token);
    const resolved = view
      ? resolveActionObjectiveTokenArt(token, view, {
          moving: motion.moving,
          nowMs: snapshot.kernel.nowMs,
          reducedMotion: reducedMotion.matches,
        })
      : null;
    if (!resolved?.frame) {
      drawObjectiveTokenFallback(token);
      continue;
    }
    drawObjectiveSprite(resolved.frame, token.position.x, token.position.y, motion.facing);
    queueObjectiveOverlay(resolved, token.position.x, token.position.y);
  }
}

function measureCanvasText(font, text) {
  const key = `${font}|${text}`;
  let width = canvasTextWidths.get(key);
  if (width == null) {
    context.font = font;
    width = Math.ceil(context.measureText(text).width);
    canvasTextWidths.set(key, width);
  }
  return width;
}

function actorLabelRequest(actor, isDirectlyControlled) {
  const isPlayer = actor.faction === 'player';
  const name = actor.name.toUpperCase();
  const shortName = shortenActorName(actor.name, { actorId: templateId(actor.id) }).toUpperCase();
  const role = isPlayer ? (isDirectlyControlled ? 'YOU' : 'AI SUPPORT') : '';
  const shortRole = isPlayer ? (isDirectlyControlled ? 'YOU' : 'AI') : '';
  const roleWidth = role ? measureCanvasText(ACTOR_ROLE_FONT, role) : 0;
  const shortRoleWidth = shortRole ? measureCanvasText(ACTOR_ROLE_FONT, shortRole) : 0;
  return {
    id: `actor:${actor.id}`,
    type: 'actor',
    x: actor.position.x,
    bottom: Math.round(actor.position.y - (isPlayer ? PARTY_LABEL_BOTTOM_OFFSET : 124)),
    width: Math.max(measureCanvasText(ACTOR_NAME_FONT, name), roleWidth) + 4,
    shortWidth: Math.max(measureCanvasText(ACTOR_NAME_FONT, shortName), shortRoleWidth) + 4,
    height: isPlayer ? 22 : 12,
    priority: isDirectlyControlled ? 0 : isPlayer ? 1 : 3,
    lockFull: isDirectlyControlled,
    name,
    shortName,
    role,
    shortRole,
    nameColor: isDirectlyControlled ? '#ffe18b' : '#ddd2bf',
    roleColor: isDirectlyControlled ? '#ffe18b' : '#78c4c1',
  };
}

function objectiveTagRequest(tag, controlled) {
  const near = controlled != null
    && Math.abs(controlled.position.x - tag.worldX) <= 170
    && Math.abs(controlled.position.y - tag.worldY) <= 150;
  if (!tag.relevant && !near) return null;
  const prefix = tag.complete ? '✓ ' : '';
  const full = `${prefix}${tag.full}`;
  const short = `${prefix}${tag.short}`;
  const fullWidth = measureCanvasText(OBJECTIVE_TAG_FONT, full) + 8;
  const shortWidth = measureCanvasText(OBJECTIVE_TAG_FONT, short) + 8;
  return {
    id: tag.id,
    type: 'objective',
    x: tag.x,
    bottom: tag.bottom,
    width: near ? fullWidth : shortWidth,
    shortWidth: near ? shortWidth : undefined,
    height: 12,
    priority: tag.relevant ? 2 : 4,
    lockFull: false,
    maxLift: 2,
    fallbackBottoms: [Math.round(tag.worldY) + 16, Math.round(tag.worldY) + 30],
    name: near ? full : short,
    shortName: short,
    color: tag.complete ? '#9fe0c8' : tag.urgent ? '#f2a08c' : tag.relevant ? '#e1c675' : '#bfb3a0',
  };
}

function drawObjectivePips() {
  for (const pip of objectiveOverlay.pips) {
    const countdown = pip.tone === 'countdown';
    const lit = countdown ? '#e26772' : pip.tone === 'urgent' ? '#f2a08c' : '#9fe0c8';
    for (let index = 0; index < pip.total; index += 1) {
      const left = pip.left + index * 6;
      context.fillStyle = countdown ? '#5a2430' : 'rgba(8, 6, 12, .85)';
      context.fillRect(left - 1, pip.top - 1, 6, 6);
      context.fillStyle = index < pip.filled ? lit : countdown ? '#170c12' : '#3b3442';
      context.fillRect(left, pip.top, 4, 4);
    }
  }
  for (const bar of objectiveOverlay.bars) {
    context.fillStyle = 'rgba(8, 6, 12, .85)';
    context.fillRect(bar.left - 1, bar.top - 1, bar.right - bar.left + 2, bar.bottom - bar.top + 2);
    context.fillStyle = '#3b3442';
    context.fillRect(bar.left, bar.top, bar.right - bar.left, bar.bottom - bar.top);
    context.fillStyle = '#d7f0d5';
    context.fillRect(bar.left, bar.top, Math.round((bar.right - bar.left) * bar.value), bar.bottom - bar.top);
  }
}

function setCanvasDataset(key, value) {
  if (elements.canvas.dataset[key] !== value) elements.canvas.dataset[key] = value;
}

function drawCanvasLabels(snapshot, actorRequests) {
  const controlled = snapshot.kernel.actors.find(({ id }) => id === snapshot.kernel.controlledActorId) ?? null;
  const objectiveRequests = objectiveOverlay.tags
    .map((tag) => objectiveTagRequest(tag, controlled))
    .filter(Boolean);
  const requests = [...actorRequests, ...objectiveRequests];
  const obstacles = [...objectiveOverlay.pips, ...objectiveOverlay.bars].map(({ left, top, right, bottom }) => ({
    left: left - 1, top: top - 1, right: right + 1, bottom: bottom + 1,
  }));
  obstacles.push(...ringBoxes);
  ringBoxes.length = 0;
  // Objective tags must not sit on top of a fighter's drawn body.
  for (const actor of snapshot.kernel.actors) {
    if (actor.hp <= 0) continue;
    const hurtbox = actor.effectiveHurtbox;
    const isPlayer = actor.faction === 'player';
    obstacles.push({
      left: Math.min(actor.position.x - 22, hurtbox?.left ?? Infinity),
      right: Math.max(actor.position.x + 22, hurtbox?.right ?? -Infinity),
      top: Math.min(actor.position.y - (isPlayer ? 92 : 100), hurtbox?.top ?? Infinity),
      bottom: actor.position.y,
      only: 'objective',
    });
  }
  const layout = layoutCanvasLabels(requests, { obstacles });
  drawObjectivePips();
  context.save();
  context.textAlign = 'center';
  context.lineJoin = 'round';
  requests.forEach((request, index) => {
    const placement = layout.labels[index];
    if (placement.hidden) return;
    const centerX = (placement.left + placement.right) / 2;
    if (placement.lift > 0 && request.type === 'actor') {
      context.strokeStyle = 'rgba(221, 210, 191, .45)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(Math.round(request.x) + .5, placement.bottom);
      context.lineTo(Math.round(request.x) + .5, placement.bottom + placement.lift);
      context.stroke();
    }
    if (request.type === 'objective') {
      context.fillStyle = 'rgba(9, 7, 14, .78)';
      context.fillRect(placement.left, placement.top, placement.right - placement.left, placement.bottom - placement.top);
      context.strokeStyle = request.color;
      context.globalAlpha = .55;
      context.lineWidth = 1;
      context.strokeRect(placement.left + .5, placement.top + .5,
        placement.right - placement.left - 1, placement.bottom - placement.top - 1);
      context.globalAlpha = 1;
      context.fillStyle = request.color;
      context.font = OBJECTIVE_TAG_FONT;
      context.fillText(placement.short ? request.shortName : request.name, centerX, placement.bottom - 3);
      return;
    }
    context.strokeStyle = 'rgba(8, 5, 12, .85)';
    context.lineWidth = 3;
    context.font = ACTOR_NAME_FONT;
    const name = placement.short ? request.shortName : request.name;
    const nameBaseline = placement.top + 9;
    context.strokeText(name, centerX, nameBaseline);
    context.fillStyle = request.nameColor;
    context.fillText(name, centerX, nameBaseline);
    if (request.role) {
      const role = placement.short ? request.shortRole : request.role;
      context.font = ACTOR_ROLE_FONT;
      context.strokeText(role, centerX, nameBaseline + 12);
      context.fillStyle = request.roleColor;
      context.fillText(role, centerX, nameBaseline + 12);
    }
  });
  context.restore();
  setCanvasDataset('objectiveArtSprites', String(objectiveArtFrame.sprites));
  setCanvasDataset('objectiveArtFallbacks', String(objectiveArtFrame.fallbacks));
  setCanvasDataset('objectiveArtFrames', [...objectiveArtFrame.kinds].sort().join(' '));
  setCanvasDataset('canvasLabelCount', String(layout.summary.placed));
  setCanvasDataset('canvasLabelsShortened', String(layout.summary.shortened));
  setCanvasDataset('canvasLabelsMoved', String(layout.summary.moved));
  setCanvasDataset('canvasLabelsHidden', String(layout.summary.hidden));
  objectiveOverlay.tags.length = 0;
  objectiveOverlay.pips.length = 0;
  objectiveOverlay.bars.length = 0;
  objectiveArtFrame.sprites = 0;
  objectiveArtFrame.fallbacks = 0;
  objectiveArtFrame.kinds.clear();
}

function drawFallback(actor, color) {
  const sliding = actor.activeManeuver?.id === 'slide';
  const height = sliding ? 28 : 52;
  context.fillStyle = color;
  context.fillRect(actor.position.x - 18, actor.position.y - height, 36, height);
}

function attackPhaseProgress(actor) {
  const active = actor.activeAttack;
  const attack = active ? session.spec.kernelConfig.attacks[active.attackId] : null;
  if (!active || !attack) return 0;
  if (active.phase === 'windup') return attack.windupMs ? active.elapsedMs / attack.windupMs : 1;
  if (active.phase === 'active') {
    return attack.activeMs ? (active.elapsedMs - attack.windupMs) / attack.activeMs : 1;
  }
  const recoveryElapsed = active.elapsedMs - attack.windupMs - attack.activeMs;
  return attack.recoveryMs ? recoveryElapsed / attack.recoveryMs : 1;
}

function partyActionClip(actor) {
  const attackId = actor.activeAttack?.attackId;
  if (!attackId) return null;
  if (actor.activeAttack.comboId || attackId.startsWith('subweapon:')) return 'signature-b';
  const index = Object.keys(actor.attackStates ?? {}).indexOf(attackId);
  return index <= 0 ? 'basic-strike' : index === 1 ? 'signature-a' : 'signature-b';
}

// Presentation-only trackers: cooldown ring sweep, hit and defeat start times.
const partyPresentation = new Map();
const ringBoxes = [];

function partyPresentationState(actor, nowMs) {
  let state = partyPresentation.get(actor.id);
  if (!state) {
    state = { shared: null, art: null, hitAtMs: null, defeatAtMs: null, wasStunned: false, pose: 'idle', ring: null, stamp: -1 };
    partyPresentation.set(actor.id, state);
  }
  if (state.stamp === nowMs) return state;
  state.stamp = nowMs;
  const artRemaining = Math.max(0, ...Object.values(actor.attackCooldowns ?? {}));
  state.shared = advanceCooldownTracker(state.shared, actor.offensiveCooldownRemainingMs ?? 0, nowMs);
  state.art = advanceCooldownTracker(state.art, artRemaining, nowMs);
  const stunned = actor.hitStunRemainingMs > 0;
  if (stunned && !state.wasStunned) state.hitAtMs = nowMs;
  state.wasStunned = stunned;
  if (actor.hp <= 0) state.defeatAtMs ??= nowMs;
  else state.defeatAtMs = null;
  return state;
}

function extendedPartyFrame(actor, nowMs, state) {
  const memberId = templateId(actor.id);
  const still = reducedMotion.matches;
  if (actor.hp <= 0) {
    return samplePartyExtended(memberId, 'defeat', still ? Number.MAX_SAFE_INTEGER : nowMs - (state.defeatAtMs ?? nowMs));
  }
  const moving = !actor.grounded || actor.activeManeuver || Math.abs(actor.movementIntent.x) > 0;
  if (actor.hitStunRemainingMs > 0) {
    return samplePartyExtendedProgress(memberId, 'hurt', 1 - actor.hitStunRemainingMs / 100);
  }
  if (actor.activeAttack) {
    return samplePartyExtendedPhase(memberId, partyActionClip(actor), actor.activeAttack.phase, attackPhaseProgress(actor));
  }
  if (actor.activeManeuver?.id === 'uppercut') return samplePartyExtended(memberId, 'signature-a', actor.activeManeuver.elapsedMs * 3);
  if (actor.activeManeuver?.id === 'thunder-kick') return samplePartyExtended(memberId, 'signature-b', actor.activeManeuver.elapsedMs * 2);
  if (moving) return samplePartyExtended(memberId, 'move', still ? 0 : nowMs);
  const hurtAge = state.hitAtMs == null ? Infinity : nowMs - state.hitAtMs;
  if (!still && hurtAge >= 100 && hurtAge < 440) return samplePartyExtended(memberId, 'hurt', hurtAge);
  const cooldown = resolveCooldownPose({
    free: true,
    sharedRemainingMs: state.shared.remainingMs,
    sharedTotalMs: state.shared.totalMs,
    completedAtMs: state.shared.completedAtMs,
    nowMs,
    reducedMotion: still,
  });
  if (cooldown.clipId === 'tired') {
    return still ? samplePartyTired(memberId, 500, 1000)
      : samplePartyTired(memberId, state.shared.remainingMs, state.shared.totalMs);
  }
  if (cooldown.clipId === 'ready-snap') return samplePartyExtended(memberId, 'ready-snap', cooldown.sinceMs);
  return samplePartyExtended(memberId, 'idle', still ? 0 : nowMs);
}

function richPartyFrame(actor, nowMs) {
  const state = partyPresentationState(actor, nowMs);
  if (art.partyExtended.ready) {
    const extended = extendedPartyFrame(actor, nowMs, state);
    state.pose = extended.clipId;
    return extended;
  }
  const memberId = templateId(actor.id);
  state.pose = 'legacy';
  if (actor.hp <= 0) return samplePartyAnimation(memberId, 'defeat', Number.MAX_SAFE_INTEGER);
  if (actor.hitStunRemainingMs > 0) {
    return samplePartyAnimation(memberId, 'hurt', (100 - actor.hitStunRemainingMs) * 4.4);
  }
  if (actor.activeAttack) {
    return samplePartyAnimationPhase(
      memberId,
      partyActionClip(actor),
      actor.activeAttack.phase,
      attackPhaseProgress(actor),
    );
  }
  if (actor.activeManeuver?.id === 'uppercut') {
    return samplePartyAnimation(memberId, 'signature-a', actor.activeManeuver.elapsedMs * 3);
  }
  if (actor.activeManeuver?.id === 'thunder-kick') {
    return samplePartyAnimation(memberId, 'signature-b', actor.activeManeuver.elapsedMs * 2);
  }
  if (!actor.grounded || actor.activeManeuver || Math.abs(actor.movementIntent.x) > 0) {
    return samplePartyAnimation(memberId, 'move', reducedMotion.matches ? 0 : nowMs);
  }
  return samplePartyAnimation(memberId, 'idle', reducedMotion.matches ? 0 : nowMs);
}

/** Cooldown ring: stepped pips, inner = shared weapon gate, outer = longer per-art cooldown. */
function drawCooldownRing(actor, nowMs) {
  const state = partyPresentationState(actor, nowMs);
  const reduced = reducedMotion.matches;
  const plan = cooldownRingPlan({
    sharedRemainingMs: state.shared.remainingMs,
    sharedTotalMs: state.shared.totalMs,
    artRemainingMs: state.art.remainingMs,
    artTotalMs: state.art.totalMs,
    completedAtMs: state.shared.completedAtMs,
    nowMs,
    reducedMotion: reduced,
  });
  state.ring = plan;
  if (!plan.visible || actor.hp <= 0) return;
  const center = cooldownRingCenter(actor.position.x, actor.position.y);
  ringBoxes.push({ ...cooldownRingBox(center.x, center.y, plan.outer ? COOLDOWN_RING_OUTER : COOLDOWN_RING_INNER), only: 'actor' });
  const drawRing = (ring, progress, lit, unlit) => {
    const pips = cooldownRingPips(ring);
    const half = Math.floor(ring.pip / 2);
    pips.forEach((pip, index) => {
      const left = center.x + pip.x - half;
      const top = center.y + pip.y - half;
      context.fillStyle = 'rgba(8, 6, 12, .88)';
      context.fillRect(left - 1, top - 1, ring.pip + 2, ring.pip + 2);
      const on = index < progress.filled || progress.ready;
      context.fillStyle = on ? lit : unlit;
      context.fillRect(left, top, ring.pip, ring.pip);
      if (on && !progress.ready && index === progress.filled - 1 && !reduced && Math.floor(nowMs / 120) % 2 === 0) {
        context.fillStyle = '#fff3d0';
        context.fillRect(left + 1, top + 1, 1, 1);
      }
    });
  };
  if (plan.outer) drawRing(COOLDOWN_RING_OUTER, plan.outer, '#78c4c1', '#5d7684');
  if (plan.inner) drawRing(COOLDOWN_RING_INNER, plan.inner, plan.inner.ready ? '#fff3d0' : '#f0cf6e', '#8a7f9c');
  if (plan.glint != null) {
    const reach = 2 + plan.glint;
    context.fillStyle = '#fff3d0';
    const edge = COOLDOWN_RING_INNER.radius + 4;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let step = 0; step < reach; step += 1) {
        context.fillRect(center.x + dx * (edge + step * 2) - 1, center.y + dy * (edge + step * 2) - 1, 2, 2);
      }
    }
  }
}

function drawParty(actor, nowMs) {
  const fallbackFrame = getPartyCombatFrame(templateId(actor.id), partyPose(actor));
  const richFrame = art.partyAnimation.ready ? richPartyFrame(actor, nowMs) : null;
  const frame = richFrame
    ? {
        x: richFrame.rect[0],
        y: richFrame.rect[1],
        width: richFrame.rect[2],
        height: richFrame.rect[3],
        pivotX: richFrame.pivot[0],
        pivotY: richFrame.pivot[1],
      }
    : fallbackFrame;
  const image = richFrame ? (richFrame.atlas === 'extended' ? art.partyExtended.image : art.partyAnimation.image) : art.party.image;
  const scale = 1.75;
  if (!richFrame && !art.party.ready) return drawFallback(actor, '#78c4c1');
  const maneuver = actor.activeManeuver;
  if (maneuver && ['dash', 'slide'].includes(maneuver.id) && !reducedMotion.matches) {
    for (const [index, distance] of [18, 34].entries()) {
      context.save();
      context.globalAlpha = index === 0 ? 0.2 : 0.09;
      context.translate(actor.position.x - maneuver.direction * distance, actor.position.y);
      if (actor.facing < 0) context.scale(-1, 1);
      context.drawImage(image, frame.x, frame.y, frame.width, frame.height,
        -frame.pivotX * scale, -frame.pivotY * scale, frame.width * scale, frame.height * scale);
      context.restore();
    }
  }
  context.save();
  context.translate(actor.position.x, actor.position.y);
  if (actor.facing < 0) context.scale(-1, 1);
  if (maneuver?.id === 'slide') {
    context.translate(0, 5);
    context.scale(1.08, 0.72);
  } else if (maneuver?.id === 'thunder-kick') {
    context.rotate(actor.facing * 0.34);
  }
  context.drawImage(image, frame.x, frame.y, frame.width, frame.height,
    -frame.pivotX * scale, -frame.pivotY * scale, frame.width * scale, frame.height * scale);
  context.restore();
}

function richEnemyFrame(actor, nowMs) {
  const template = templateId(actor.id);
  if (!hasEnemyCombatAnimation(template)) return null;
  if (actor.hp <= 0) {
    return sampleEnemyCombatAnimationPhase(template, 'hurt-defeat', 'defeat', 1);
  }
  if (actor.hitStunRemainingMs > 0) {
    return sampleEnemyCombatAnimationPhase(
      template,
      'hurt-defeat',
      'hurt',
      1 - (actor.hitStunRemainingMs / 100),
    );
  }
  if (actor.activeAttack) {
    const attackIndex = Object.keys(actor.attackStates ?? {}).indexOf(actor.activeAttack.attackId);
    return sampleEnemyCombatAnimationPhase(
      template,
      attackIndex <= 0 ? 'basic-attack' : 'signature-attack',
      actor.activeAttack.phase,
      attackPhaseProgress(actor),
    );
  }
  if (!actor.grounded || Math.abs(actor.movementIntent.x) > 0) {
    return sampleEnemyCombatAnimation(template, 'locomotion', reducedMotion.matches ? 0 : nowMs);
  }
  return sampleEnemyCombatAnimationIdle(template, nowMs, { reducedMotion: reducedMotion.matches });
}

/**
 * Presentation-only boss clip timers (they never feed the simulation). A new
 * session (restart) clears them. Phase transitions are read from the phase
 * director's revision, which increments exactly on boss-phase-entered.
 */
function syncBossAnimationTimers(actor, nowMs) {
  if (bossAnimationTimers.session !== session) {
    bossAnimationTimers.session = session;
    for (const key of ['defeatStartedAt', 'transitionStartedAt', 'phaseRevision', 'staggerPeakMs']) {
      bossAnimationTimers[key].clear();
    }
  }
  const director = session.bossPhaseDirector;
  if (director?.bossActorId !== actor.id) return null;
  const seen = bossAnimationTimers.phaseRevision.get(actor.id);
  if (seen !== undefined && director.revision > seen) bossAnimationTimers.transitionStartedAt.set(actor.id, nowMs);
  bossAnimationTimers.phaseRevision.set(actor.id, director.revision);
  return director.phases[director.phaseIndex]?.id ?? null;
}

function bossStaggerTotalMs(actor) {
  const authored = session.spec.kernelConfig.actors.find(({ id }) => id === actor.id)?.poise?.staggerMs ?? 0;
  const peak = Math.max(bossAnimationTimers.staggerPeakMs.get(actor.id) ?? 0, actor.staggerRemainingMs ?? 0);
  if (actor.staggerRemainingMs > 0) bossAnimationTimers.staggerPeakMs.set(actor.id, peak);
  else bossAnimationTimers.staggerPeakMs.delete(actor.id);
  return authored || peak;
}

function recordBossAnimationRead(read) {
  setCanvasDataset('bossAnimSource', read.source);
  setCanvasDataset('bossAnimClip', read.clip);
  setCanvasDataset('bossAnimFrame', String(read.frame));
  setCanvasDataset('bossAnimBand', read.band);
  setCanvasDataset('bossAnimUnique', String(read.unique));
  setCanvasDataset('bossAnimForm', read.form);
}

/** Draw a boss from its v2 clip sheet. Returns false (static fallback) unless its sheet is ready. */
function drawBossAnimation(actor, template, nowMs) {
  const entry = bossAnimationLoader.get(template);
  if (!entry) return false;
  const { prepared, images } = entry;
  const phaseId = syncBossAnimationTimers(actor, nowMs);
  const wallMs = performance.now();
  const terminal = actor.hp <= 0 || actor.active === false;
  if (terminal && !bossAnimationTimers.defeatStartedAt.has(actor.id)) {
    bossAnimationTimers.defeatStartedAt.set(actor.id, wallMs);
  } else if (!terminal) {
    bossAnimationTimers.defeatStartedAt.delete(actor.id);
  }
  const transitionStart = bossAnimationTimers.transitionStartedAt.get(actor.id);
  const selection = selectBossAnimationClip({
    prepared,
    actor,
    phaseId,
    attackProgress: attackPhaseProgress(actor),
    staggerTotalMs: bossStaggerTotalMs(actor),
    defeatElapsedMs: terminal ? wallMs - bossAnimationTimers.defeatStartedAt.get(actor.id) : 0,
    defeatHoldMs: BOSS_DEFEAT_HOLD_MS,
    transitionElapsedMs: transitionStart == null ? null : nowMs - transitionStart,
    transitionHoldMs: BOSS_TRANSITION_HOLD_MS,
    timeMs: nowMs,
  });
  const sample = sampleBossAnimation(prepared, selection, { reducedMotion: reducedMotion.matches });
  const placement = animationDrawPlacement(prepared, sample, {
    anchorX: actor.position.x,
    anchorY: actor.position.y,
    scale: prepared.manifest.presentationPixelScale ?? BOSS_ANIMATION_SUITE.presentationPixelScale,
    facing: actor.facing,
  });
  context.save();
  context.imageSmoothingEnabled = false;
  context.translate(placement.anchorX, placement.anchorY);
  if (placement.flip) context.scale(-1, 1);
  context.drawImage(images[placement.sheet], placement.sx, placement.sy, placement.sw, placement.sh,
    placement.ox, placement.oy, placement.dw, placement.dh);
  context.restore();
  recordBossAnimationRead({
    source: 'clips-v2',
    clip: sample.clipId,
    frame: sample.index,
    band: sample.band ?? selection.mode,
    unique: sample.uniqueFrames,
    form: selection.form ?? '',
  });
  return true;
}

function drawEnemy(actor, nowMs) {
  const template = templateId(actor.id);
  if (hasBossCombatTemplate(template)) {
    if (drawBossAnimation(actor, template, nowMs)) return;
    recordBossAnimationRead({
      source: art.boss.ready ? 'static-v1' : 'token',
      clip: bossPose(actor),
      frame: 0,
      band: '',
      unique: 1,
      form: '',
    });
    const frame = getBossCombatFrame(template, bossPose(actor));
    const placement = getBossCombatDrawPlacement(frame, {
      anchorX: actor.position.x,
      groundY: actor.position.y,
      drawHeight: frame.height * Math.min(1.35, frame.scale),
    });
    if (!art.boss.ready) return drawFallback(actor, '#cb4652');
    context.save();
    if (actor.facing > 0) {
      context.translate(actor.position.x * 2, 0);
      context.scale(-1, 1);
    }
    context.drawImage(art.boss.image, frame.x, frame.y, frame.width, frame.height,
      placement.x, placement.y, placement.width, placement.height);
    context.restore();
    return;
  }
  const richFrame = art.enemyAnimation.ready ? richEnemyFrame(actor, nowMs) : null;
  if (richFrame) {
    context.save();
    context.translate(actor.position.x, actor.position.y);
    if (actor.facing > 0) context.scale(-1, 1);
    const scale = richFrame.presentationScale;
    context.drawImage(
      art.enemyAnimation.image,
      richFrame.x,
      richFrame.y,
      richFrame.width,
      richFrame.height,
      -richFrame.pivotX * scale,
      -richFrame.pivotY * scale,
      richFrame.width * scale,
      richFrame.height * scale,
    );
    context.restore();
    return;
  }
  const frame = getEnemyAtlasFrame(template, enemyPose(actor));
  const scale = 1.45;
  if (!art.enemy.ready) return drawFallback(actor, '#cb4652');
  context.save();
  context.translate(actor.position.x, actor.position.y);
  if (actor.facing > 0) context.scale(-1, 1);
  context.drawImage(art.enemy.image, frame.x, frame.y, frame.width, frame.height,
    -(frame.width / 2) * scale, -(frame.height - 7) * scale, frame.width * scale, frame.height * scale);
  context.restore();
}

function drawActors(snapshot) {
  const nowMs = snapshot.kernel.nowMs;
  const ordered = [...snapshot.kernel.actors].sort((a, b) => a.position.y - b.position.y || a.id.localeCompare(b.id));
  const actorLabels = [];
  let hdArtDrawCount = 0;
  for (const actor of ordered) {
    if (actor.hp <= 0 && actor.statuses.some(({ id }) => id === 'dormant-summon')) continue;
    context.fillStyle = 'rgba(0,0,0,.42)';
    context.beginPath();
    context.ellipse(actor.position.x, actor.position.y + 2, actor.faction === 'player' ? 26 : 34, 7, 0, 0, Math.PI * 2);
    context.fill();
    const bossForm = templateId(actor.id) === 'kurozane'
      ? selectHdKurozaneForm(actor, session.bossPhaseDirector)
      : null;
    if (bossForm !== null) {
      setCanvasDataset('hdBossPhase', hdKurozanePhaseId(session.bossPhaseDirector, actor));
      setCanvasDataset('hdBossForm', String(bossForm));
    }
    const drawActorBody = () => {
      // HD keyframe artwork only supplants the visible sprite after its
      // decoded atlas has passed its geometry check. Every other state uses
      // the original richly animated pixel path unchanged.
      if (hdPaintedArt.draw(context, actor, templateId(actor.id), {
        nowMs,
        bossForm,
        phaseProgress: attackPhaseProgress(actor),
        reducedMotion: reducedMotion.matches,
      })) {
        hdArtDrawCount += 1;
        return;
      }
      // Source-derived fallback remains separate from approved painterly HD.
      if (hdMissingArt.draw(context, actor, templateId(actor.id), {
        nowMs,
        phaseProgress: attackPhaseProgress(actor),
        reducedMotion: reducedMotion.matches,
      })) {
        hdArtDrawCount += 1;
        return;
      }
      if (actor.faction === 'player') drawParty(actor, nowMs);
      // Neutral actors (the epilogue's Unfiled Testimony) share the enemy sprite lane.
      else if (actor.faction === 'enemy' || actor.faction === 'neutral') drawEnemy(actor, nowMs);
    };
    drawActorBody();
    // Cosmetic effect sampled from the same immutable phase used by the
    // existing telegraph. Always rendered over the original boss art.
    hdBossVfx.draw(context, actor, templateId(actor.id), {
      phaseProgress: attackPhaseProgress(actor),
      reducedMotion: reducedMotion.matches,
    });
    if (actor.faction === 'player') drawCooldownRing(actor, nowMs);
    if (actor.hitFlashRemainingMs > 0) {
      context.save();
      context.globalAlpha = Math.min(0.72, actor.hitFlashRemainingMs / 120);
      context.filter = 'brightness(3) saturate(0)';
      drawActorBody();
      context.restore();
      const hurtbox = actor.effectiveHurtbox;
      context.save();
      context.globalAlpha = Math.min(0.9, actor.hitFlashRemainingMs / 90);
      context.strokeStyle = '#fff3d0';
      context.lineWidth = 3;
      context.strokeRect(hurtbox.left - 3, hurtbox.top - 3,
        hurtbox.right - hurtbox.left + 6, hurtbox.bottom - hurtbox.top + 6);
      context.restore();
    }
    actorLabels.push(actorLabelRequest(actor, actor.id === snapshot.kernel.controlledActorId));
  }
  setCanvasDataset('hdArtDrawCount', String(hdArtDrawCount));
  const partyStates = ordered.filter((actor) => actor.faction === 'player').map((actor) => {
    const state = partyPresentation.get(actor.id);
    const inner = state?.ring?.inner;
    return `${templateId(actor.id)}:${state?.pose ?? 'none'}:${inner ? `${inner.filled}/${inner.segments}` : 'off'}`;
  });
  setCanvasDataset('partyAnimationState', partyStates.join(' '));
  setCanvasDataset('cooldownRingCount', String(partyStates.filter((entry) => !entry.endsWith(':off')).length));
  drawCanvasLabels(snapshot, actorLabels);
}

function drawFlyouts(elapsedMs) {
  context.save();
  context.font = '900 15px ui-monospace, monospace';
  context.textAlign = 'center';
  context.lineJoin = 'round';
  for (let index = flyouts.length - 1; index >= 0; index -= 1) {
    const item = flyouts[index];
    item.life -= elapsedMs;
    if (item.life <= 0) { flyouts.splice(index, 1); continue; }
    context.globalAlpha = Math.min(1, item.life / 180);
    context.font = item.tone === 'stagger' ? '900 19px ui-monospace, monospace' : '900 15px ui-monospace, monospace';
    context.fillStyle = item.tone === 'weak' ? '#fff0a6'
      : item.tone === 'resist' ? '#9fd8e8'
        : item.tone === 'stagger' ? '#ffd35c' : '#f3d795';
    context.strokeStyle = 'rgba(8, 5, 12, .92)';
    context.lineWidth = 4;
    const y = item.y - (reducedMotion.matches ? 0 : (item.maxLife - item.life) * .03);
    context.strokeText(item.text.toUpperCase(), item.x, y);
    context.fillText(item.text.toUpperCase(), item.x, y);
  }
  context.restore();
}

function bossActorIds() {
  const ids = new Set();
  if (session.bossPhaseDirector?.bossActorId) ids.add(session.bossPhaseDirector.bossActorId);
  const bossTemplates = new Set([
    session.encounter.objective?.bossId,
    ['boss', 'boss-rescue', 'boss-phase', 'final-boss'].includes(session.encounter.format)
      ? session.encounter.enemies[0]?.id
      : null,
  ].filter(Boolean));
  for (const [actorId, actorTemplateId] of Object.entries(session.actorTemplates)) {
    if (bossTemplates.has(actorTemplateId) && session.kernel.getActor(actorId)?.faction !== 'player') ids.add(actorId);
  }
  return [...ids];
}

function applyImpactFeedback(snapshot) {
  const events = snapshot.recentEvents;
  if (!events.length) return;
  const impact = impactFeedbackForEvents(events, snapshot.kernel, {
    reducedMotion: reducedMotion.matches,
    bossActorIds: bossActorIds(),
    attacks: session.spec.kernelConfig.attacks,
  });
  if (impact.hitStopMs > 0) requestHitStop(simulationPacer, impact.hitStopMs);
  const currentShake = screenShake.amplitudePx * (screenShake.remainingMs / Math.max(1, screenShake.durationMs));
  if (impact.shakePx > 0 && impact.shakePx >= currentShake) {
    screenShake = { amplitudePx: impact.shakePx, durationMs: impact.shakeMs, remainingMs: impact.shakeMs };
  }
  for (const event of events) {
    if (event.type === 'attack-interrupted') {
      interruptCount += 1;
      const actor = snapshot.kernel.actors.find(({ id }) => id === event.actorId);
      const telegraph = actor
        ? collectEnemyTelegraphs({
            actors: [{
              ...actor,
              activeAttack: { attackId: event.attackId, phase: 'windup', elapsedMs: event.elapsedMs },
            }],
          }, session.spec.kernelConfig.attacks)[0]
        : null;
      if (telegraph) interruptedTelegraphs.push({ telegraph, remainingMs: 360, durationMs: 360 });
      elements.canvas.dataset.lastInterruptedAttackId = event.attackId;
      elements.canvas.dataset.lastInterruptActorId = event.actorId;
    }
    if (event.type === 'poise-broken') {
      staggerBursts.push({ actorId: event.actorId, remainingMs: 520, durationMs: 520 });
      elements.canvas.dataset.lastStaggerActorId = event.actorId;
      elements.canvas.dataset.lastStaggerAtMs = String(event.nowMs);
    }
  }
  const beat = phaseBeatForEvents(events, { reducedMotion: reducedMotion.matches });
  if (beat) {
    const director = session.bossPhaseDirector;
    const bossName = snapshot.kernel.actors.find(({ id }) => id === director?.bossActorId)?.name
      ?? session.encounter.name;
    const phaseIndex = director?.phases.findIndex(({ id }) => id === beat.phaseId) ?? -1;
    const cadence = Boolean(session.encounter.bossMechanic?.phaseCycle);
    const where = phaseIndex >= 0 && !cadence
      ? `PHASE ${phaseIndex + 1} OF ${director.phases.length}`
      : 'PHASE CHANGE';
    phaseBanner = {
      ...beat,
      kicker: beat.kind === 'entered'
        ? `${bossName.toUpperCase()} · ${where}`
        : `${bossName.toUpperCase()} · NEXT ACTIVATION`,
      remainingMs: beat.bannerMs,
    };
    if (beat.flashMs > 0) phaseFlash = { remainingMs: beat.flashMs, durationMs: beat.flashMs };
    if (beat.slowMotionMs > 0) requestSlowMotion(simulationPacer, beat.slowMotionMs, beat.slowMotionScale);
    elements.canvas.dataset.phaseBanner = beat.phaseId;
    elements.canvas.dataset.phaseBannerKind = beat.kind;
  }
}

function telegraphFillRect(telegraph, progress) {
  const { left, right, top, bottom } = telegraph.hitbox;
  const width = right - left;
  if (telegraph.centred) {
    const half = (width / 2) * progress;
    const centre = (left + right) / 2;
    return { x: centre - half, y: top, width: half * 2, height: bottom - top };
  }
  const filled = width * progress;
  return telegraph.facing >= 0
    ? { x: left, y: top, width: filled, height: bottom - top }
    : { x: right - filled, y: top, width: filled, height: bottom - top };
}

function drawTelegraph(telegraph, { interrupted = false, fade = 1 } = {}) {
  const { left, right, top, bottom } = telegraph.hitbox;
  const width = right - left;
  const height = bottom - top;
  const staticMarker = reducedMotion.matches;
  const color = interrupted ? '#9a93a6' : telegraph.color;
  context.save();
  context.globalAlpha = fade * (telegraph.phase === 'active' ? 0.32 : 0.1);
  context.fillStyle = color;
  context.fillRect(left, top, width, height);
  if (telegraph.phase === 'windup' && !interrupted) {
    const fill = telegraphFillRect(telegraph, staticMarker ? 1 : telegraph.progress);
    context.globalAlpha = fade * (staticMarker ? 0.12 : 0.12 + telegraph.progress * 0.16);
    context.fillRect(fill.x, fill.y, fill.width, fill.height);
  }
  context.globalAlpha = fade * 0.9;
  context.strokeStyle = color;
  context.lineWidth = 2;
  if (telegraph.phase === 'windup') context.setLineDash(interrupted ? [3, 5] : [7, 4]);
  context.strokeRect(left + 1, top + 1, Math.max(0, width - 2), Math.max(0, height - 2));
  context.setLineDash([]);
  // Ground band at the feet: the danger lane reads even behind sprites.
  context.globalAlpha = fade * 0.8;
  context.fillStyle = color;
  context.fillRect(left, bottom - 3, width, 6);
  if (telegraph.phase === 'windup' && !interrupted) {
    const fill = telegraphFillRect(telegraph, staticMarker ? 1 : telegraph.progress);
    context.fillStyle = '#fff4d6';
    context.globalAlpha = fade * (staticMarker ? 0.55 : 0.95);
    context.fillRect(fill.x, bottom - 2, fill.width, 4);
  }
  if (interrupted) {
    context.strokeStyle = '#efe6ff';
    context.lineWidth = 3;
    context.globalAlpha = fade * 0.85;
    const cx = (left + right) / 2;
    const cy = bottom - Math.min(40, height / 2);
    context.beginPath();
    context.moveTo(cx - 12, cy - 12);
    context.lineTo(cx + 12, cy + 12);
    context.moveTo(cx + 12, cy - 12);
    context.lineTo(cx - 12, cy + 12);
    context.stroke();
  }
  if (!interrupted) {
    // The name sits on the second under-feet row at the far end of the lane,
    // clear of the attacker's poise pips on the first row.
    context.globalAlpha = fade;
    context.font = '800 9px ui-monospace, monospace';
    context.lineJoin = 'round';
    // Authored command actions advertise that any hit cancels them.
    const label = telegraph.interruptOnHit && telegraph.phase === 'windup'
      ? `${telegraph.name.toUpperCase()} · HIT TO INTERRUPT`
      : telegraph.name.toUpperCase();
    const alignRight = !telegraph.centred && telegraph.facing > 0;
    context.textAlign = alignRight ? 'right' : 'left';
    const labelX = alignRight ? Math.min(956, right - 4) : Math.max(4, left + 4);
    context.strokeStyle = 'rgba(8, 5, 12, .9)';
    context.lineWidth = 3;
    context.strokeText(label, labelX, bottom + 27);
    context.fillStyle = color;
    context.fillText(label, labelX, bottom + 27);
  }
  context.restore();
}

function drawTelegraphs(snapshot, elapsedMs) {
  telegraphFrame = collectEnemyTelegraphs(snapshot.kernel, session.spec.kernelConfig.attacks);
  for (let index = interruptedTelegraphs.length - 1; index >= 0; index -= 1) {
    const entry = interruptedTelegraphs[index];
    entry.remainingMs -= elapsedMs;
    if (entry.remainingMs <= 0) {
      interruptedTelegraphs.splice(index, 1);
      continue;
    }
    drawTelegraph(entry.telegraph, {
      interrupted: true,
      fade: reducedMotion.matches ? 1 : entry.remainingMs / entry.durationMs,
    });
  }
  for (const telegraph of telegraphFrame) drawTelegraph(telegraph);
  setCanvasDataset('telegraphCount', String(telegraphFrame.length));
  setCanvasDataset('telegraphAttackIds', telegraphFrame.map(({ attackId }) => attackId).join(' '));
}

function drawPoiseDiamond(cx, y, size, fill) {
  context.beginPath();
  context.moveTo(cx, y - size / 2 - 1);
  context.lineTo(cx + size / 2 + 1, y);
  context.lineTo(cx, y + size / 2 + 1);
  context.lineTo(cx - size / 2 - 1, y);
  context.closePath();
  context.fillStyle = 'rgba(8, 6, 12, .85)';
  context.fill();
  context.beginPath();
  context.moveTo(cx, y - size / 2 + 1);
  context.lineTo(cx + size / 2 - 1, y);
  context.lineTo(cx, y + size / 2 - 1);
  context.lineTo(cx - size / 2 + 1, y);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
}

function drawPoiseAndStagger(snapshot, elapsedMs) {
  const bosses = new Set(bossActorIds());
  for (const actor of snapshot.kernel.actors) {
    if (actor.faction !== 'enemy' || actor.hp <= 0 || !(actor.maxPoise > 0)) continue;
    const windup = actor.activeAttack?.phase === 'windup';
    const staggered = actor.staggerRemainingMs > 0;
    if (!bosses.has(actor.id) && !windup && !staggered && actor.poise >= actor.maxPoise) continue;
    const size = 8;
    const gap = 4;
    const total = actor.maxPoise * size + (actor.maxPoise - 1) * gap;
    const startX = Math.round(actor.position.x - total / 2);
    const y = Math.round(actor.position.y + 13);
    context.save();
    for (let index = 0; index < actor.maxPoise; index += 1) {
      const fill = staggered ? '#5a4a3a' : index < actor.poise ? (windup ? '#ffe08a' : '#d8b65e') : '#3b3442';
      drawPoiseDiamond(startX + index * (size + gap) + size / 2, y, size, fill);
    }
    if (staggered) {
      const pulse = reducedMotion.matches ? 1 : 0.7 + 0.3 * Math.sin(snapshot.kernel.nowMs * 0.03);
      context.globalAlpha = 0.85 * pulse;
      context.strokeStyle = '#ffd35c';
      context.lineWidth = 3;
      context.setLineDash([8, 5]);
      context.beginPath();
      context.ellipse(actor.position.x, actor.position.y + 2, 40, 10, 0, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
      context.font = '900 10px ui-monospace, monospace';
      context.textAlign = 'center';
      context.strokeStyle = 'rgba(8, 5, 12, .9)';
      context.lineWidth = 3;
      context.strokeText('STAGGERED', actor.position.x, y + 14);
      context.fillStyle = '#ffd35c';
      context.fillText('STAGGERED', actor.position.x, y + 14);
    }
    context.restore();
  }
  for (let index = staggerBursts.length - 1; index >= 0; index -= 1) {
    const burst = staggerBursts[index];
    burst.remainingMs -= elapsedMs;
    if (burst.remainingMs <= 0) {
      staggerBursts.splice(index, 1);
      continue;
    }
    const actor = snapshot.kernel.actors.find(({ id }) => id === burst.actorId);
    if (!actor) continue;
    const progress = 1 - burst.remainingMs / burst.durationMs;
    const radius = reducedMotion.matches ? 46 : 20 + progress * 60;
    context.save();
    context.globalAlpha = reducedMotion.matches ? 0.7 : 0.9 * (1 - progress);
    context.strokeStyle = '#fff1b8';
    context.lineWidth = 4;
    context.beginPath();
    context.arc(actor.position.x, actor.position.y - 48, radius, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }
}

function drawPhaseBanner(elapsedMs) {
  if (phaseFlash.remainingMs > 0) {
    phaseFlash.remainingMs = Math.max(0, phaseFlash.remainingMs - elapsedMs);
    context.save();
    context.globalAlpha = 0.38 * (phaseFlash.remainingMs / Math.max(1, phaseFlash.durationMs));
    context.fillStyle = '#ffe9c8';
    context.fillRect(0, 0, 960, 540);
    context.restore();
  }
  if (!phaseBanner) return;
  phaseBanner.remainingMs -= elapsedMs;
  if (phaseBanner.remainingMs <= 0) {
    phaseBanner = null;
    delete elements.canvas.dataset.phaseBanner;
    delete elements.canvas.dataset.phaseBannerKind;
    return;
  }
  const elapsed = phaseBanner.bannerMs - phaseBanner.remainingMs;
  const alpha = phaseBanner.animated
    ? Math.min(1, elapsed / 150, phaseBanner.remainingMs / 400)
    : 1;
  const slide = phaseBanner.animated ? Math.max(0, 1 - elapsed / 180) * -18 : 0;
  const entered = phaseBanner.kind === 'entered';
  context.save();
  context.globalAlpha = alpha;
  context.translate(0, slide);
  const width = entered ? 560 : 420;
  const height = entered ? 64 : 46;
  const left = 480 - width / 2;
  const top = 64;
  context.fillStyle = 'rgba(8, 5, 12, .84)';
  context.fillRect(left, top, width, height);
  context.strokeStyle = entered ? '#e8cf7b' : '#9fd8e8';
  context.lineWidth = 2;
  context.strokeRect(left + 1, top + 1, width - 2, height - 2);
  context.fillStyle = entered ? '#b3253a' : '#335a6b';
  context.fillRect(left, top, 6, height);
  context.fillRect(left + width - 6, top, 6, height);
  context.textAlign = 'center';
  context.fillStyle = entered ? '#e8cf7b' : '#9fd8e8';
  context.font = '800 10px ui-monospace, monospace';
  context.fillText(phaseBanner.kicker, 480, top + 17);
  context.fillStyle = '#f4ead6';
  context.font = entered ? '500 28px Georgia, serif' : '500 20px Georgia, serif';
  context.fillText(phaseBanner.title, 480, top + (entered ? 51 : 38));
  context.restore();
}

function draw(snapshot, elapsedMs) {
  if (screenShake.remainingMs > 0) screenShake.remainingMs = Math.max(0, screenShake.remainingMs - elapsedMs);
  const shake = reducedMotion.matches ? { x: 0, y: 0 } : screenShakeOffset(screenShake, performance.now());
  context.save();
  context.translate(shake.x, shake.y);
  drawStage();
  drawTelegraphs(snapshot, elapsedMs);
  drawObjectiveEntities(snapshot);
  drawActors(snapshot);
  drawPoiseAndStagger(snapshot, elapsedMs);
  drawFlyouts(elapsedMs);
  context.restore();
  drawPhaseBanner(elapsedMs);
  if (snapshot.outcome) {
    context.fillStyle = 'rgba(5, 4, 9, .64)';
    context.fillRect(0, 0, 960, 540);
    context.fillStyle = snapshot.outcome === 'victory' ? '#e8cf7b' : '#e26772';
    context.font = '500 48px Georgia, serif';
    context.textAlign = 'center';
    context.fillText(
      snapshot.outcome === 'victory' ? (canonicalMode ? 'Victory' : 'Training Complete') : 'Party Defeated',
      480,
      250,
    );
    context.fillStyle = '#d2c7b5';
    context.font = '700 12px ui-monospace, monospace';
    context.fillText(
      snapshot.outcome === 'victory'
        ? laboratoryComplete
          ? (canonicalMode ? 'CAMPAIGN SAVED' : 'TRAINING COMPLETE')
          : (canonicalMode ? 'COMMITTING VICTORY…' : 'RECORDING RESULT…')
        : 'PRESS R TO RESTART',
      480,
      278,
    );
  }
}

function actorListItem(actor, controlledActorId) {
  const item = document.createElement('li');
  item.dataset.actorId = actor.id;
  item.dataset.faction = actor.faction;
  item.dataset.defeated = String(actor.hp <= 0);
  item.dataset.hp = String(Math.ceil(actor.hp));
  item.dataset.maxHp = String(Math.ceil(actor.maxHp));
  item.dataset.positionX = String(Math.round(actor.position.x * 100) / 100);
  item.dataset.positionY = String(Math.round(actor.position.y * 100) / 100);
  item.dataset.activePhase = actor.activeAttack?.phase ?? '';
  item.dataset.activeAttackId = actor.activeAttack?.attackId ?? '';
  item.dataset.poise = String(actor.poise ?? 0);
  item.dataset.maxPoise = String(actor.maxPoise ?? 0);
  item.dataset.staggerRemainingMs = String(actor.staggerRemainingMs ?? 0);
  const isDirectlyControlled = actor.id === controlledActorId;
  const controlRole = actor.faction === 'player' ? (isDirectlyControlled ? 'direct' : 'support') : 'hostile';
  item.dataset.controlRole = controlRole;
  const name = document.createElement('span');
  name.textContent = `${controlRole === 'direct' ? 'YOU · ' : controlRole === 'support' ? 'AI SUPPORT · ' : ''}${actor.name}`;
  const hp = document.createElement('strong');
  hp.textContent = `${Math.ceil(actor.hp)} / ${Math.ceil(actor.maxHp)} HP · ${Math.round(actor.guard)} Armor`;
  const radiance = document.createElement('small');
  const radianceMultiplier = actor.resistances?.essence?.radiance ?? 1;
  radiance.textContent = radianceMultiplier === 1
    ? 'Radiance neutral'
    : `Radiance ${Math.round(radianceMultiplier * 100)}% · ${radianceMultiplier > 1 ? 'WEAK' : 'RESIST'}`;
  const state = document.createElement('small');
  const statusIds = actor.statuses
    .filter(({ id }) => id !== 'dormant-summon')
    .map(({ id }) => String(id));
  item.dataset.statuses = statusIds.join(' ');
  const statuses = statusIds.map((id) => id.replaceAll('-', ' ').toUpperCase());
  const movementLabel = statusIds.includes('bound') ? 'BOUND · ATTACK TO BREAK FREE' : 'FREE MOVEMENT';
  const otherStatuses = statusIds.includes('bound')
    ? statuses.filter((label) => label !== 'BOUND')
    : statuses;
  state.textContent = actor.hp <= 0
    ? actor.statuses.some(({ id }) => id === 'dormant-summon') ? 'DORMANT SUMMON' : 'DEFEATED'
    : actor.staggerRemainingMs > 0
      ? `STAGGERED · ${actor.staggerRemainingMs} ms · free hits`
    : actor.hitStunRemainingMs > 0
      ? `HIT STUN · ${actor.hitStunRemainingMs} ms`
      : actor.activeAttack
      ? `${attackName(actor.activeAttack.attackId)} · ${actor.activeAttack.phase}`
      : actor.activeManeuver
        ? maneuverName(actor.activeManeuver.id, actor.id).toUpperCase()
        : `${movementLabel}${otherStatuses.length ? ` · ${otherStatuses.join(' / ')}` : ''}`;
  if (actor.faction === 'enemy' && actor.maxPoise > 0 && actor.hp > 0) {
    const poise = document.createElement('small');
    poise.className = 'poise-readout';
    poise.textContent = `Poise ${'◆'.repeat(actor.poise)}${'◇'.repeat(Math.max(0, actor.maxPoise - actor.poise))} · hit wind-ups to interrupt`;
    item.append(name, hp, radiance, state, poise);
    return item;
  }
  item.append(name, hp, radiance, state);
  return item;
}

function renderDom(snapshot) {
  const controlled = snapshot.kernel.actors.find(({ id }) => id === snapshot.kernel.controlledActorId);
  const party = snapshot.kernel.actors.filter(({ faction }) => faction === 'player');
  const support = party.find(({ id }) => id === snapshot.duo.supportActorId);
  const movementState = controlled?.activeManeuver
    ? maneuverName(controlled.activeManeuver.id)
    : controlled?.grounded ? 'Grounded' : 'Airborne';
  elements.controlledActor.textContent = controlled
    ? `${controlled.name} · Level ${controlled.level} · ${movementState} · ${Math.round(Math.abs(controlled.velocity.x))} px/s · Support: ${support?.name ?? 'none'}`
    : 'No living controlled fighter';
  const reserveSupportIds = session.spec.passiveSupportActorIds ?? [];
  elements.reserveSupport.hidden = reserveSupportIds.length === 0;
  elements.reserveSupport.textContent = reserveSupportIds.includes('aya')
    ? 'Reserve support · Aya heals the most wounded living fighter below 85% HP every 1.6 seconds.'
    : '';
  const enemies = snapshot.kernel.actors.filter(({ faction }) => faction === 'enemy');
  elements.partyReadout.replaceChildren(...party.map((actor) => actorListItem(actor, snapshot.kernel.controlledActorId)));
  elements.enemyReadout.replaceChildren(...enemies.map((actor) => actorListItem(actor, snapshot.kernel.controlledActorId)));
  const phaseLabel = snapshot.bossPhase
    ? /\bphase\b/iu.test(snapshot.bossPhase.name)
      ? snapshot.bossPhase.name
      : `${snapshot.bossPhase.name} phase`
    : '';
  elements.encounterSubtitle.textContent = snapshot.bossPhase
    ? `${displayedObjectiveText} · ${phaseLabel}`
    : displayedObjectiveText;
  const coaching = getActionBattleCoaching(session.encounter.id, snapshot);
  elements.battleCoachTitle.textContent = coaching.title;
  elements.battleCoachSummary.textContent = coaching.summary;
  elements.battleCoachSteps.replaceChildren(...coaching.steps.map((step) => {
    const item = document.createElement('li');
    item.textContent = step;
    return item;
  }));

  elements.objectiveText.textContent = displayedObjectiveText;
  elements.objectiveRuntimeStatus.dataset.supported = String(snapshot.objective.supported);
  elements.objectiveRuntimeStatus.textContent = snapshot.objective.supported
    ? (snapshot.objective.complete ? 'Completed' : 'In progress')
    : 'This scenario is not available in Action Lab yet.';
  const requirementItems = snapshot.objective.requirements.map((requirement) => {
    const item = document.createElement('li');
    item.dataset.complete = String(requirement.complete);
    item.dataset.available = String(requirement.available);
    item.dataset.semantics = requirement.semantics;
    item.dataset.requirementId = requirement.id;
    item.dataset.targetX = requirement.targetAnchor == null ? '' : String(requirement.targetAnchor.x);
    item.dataset.targetY = requirement.targetAnchor == null ? '' : String(requirement.targetAnchor.y);
    item.dataset.castDurationMs = requirement.castDurationMs == null ? '' : String(requirement.castDurationMs);
    item.dataset.castElapsedMs = requirement.castElapsedMs == null ? '' : String(requirement.castElapsedMs);
    item.textContent = `${requirement.complete ? '✓' : '○'} ${requirement.id.replaceAll('-', ' ')}`;
    return item;
  });
  const entityItems = [
    ...(snapshot.objective.entities?.tokens ?? []).map((token) => {
      const item = document.createElement('li');
      const destination = token.destination;
      item.dataset.entityType = 'token';
      item.dataset.entityId = token.id;
      item.dataset.complete = String(token.secured);
      item.dataset.released = String(token.released);
      item.dataset.recruited = String(token.recruited);
      item.dataset.positionX = String(Math.round(token.position.x * 100) / 100);
      item.dataset.positionY = String(Math.round(token.position.y * 100) / 100);
      item.dataset.destinationX = destination == null ? '' : String(Math.round(destination.x * 100) / 100);
      item.dataset.destinationY = destination == null ? '' : String(Math.round(destination.y * 100) / 100);
      item.textContent = `${token.secured ? '✓' : token.released ? '→' : '○'} ${token.id.replaceAll('-', ' ')} · ${token.hp}/${token.maxHp} HP · ${
        token.secured ? 'secured' : token.released ? token.recruited ? 'following' : 'awaiting escort' : 'chained'
      }`;
      return item;
    }),
    ...(snapshot.objective.entities?.objects ?? []).map((object) => {
      const item = document.createElement('li');
      item.dataset.entityType = 'object';
      item.dataset.entityId = object.id;
      item.dataset.complete = String(object.attackable ? object.destroyed : !object.destroyed);
      item.dataset.attackable = String(object.attackable);
      item.dataset.protected = String(object.protected);
      item.dataset.positionX = String(Math.round(object.position.x * 100) / 100);
      item.dataset.positionY = String(Math.round(object.position.y * 100) / 100);
      item.textContent = `${object.destroyed ? '×' : object.attackable ? '◇' : '◆'} ${object.id.replaceAll('-', ' ')} · ${object.hp}/${object.maxHp} HP`;
      return item;
    }),
  ];
  elements.objectiveRequirements.replaceChildren(...requirementItems, ...entityItems);

  elements.comboTitle.textContent = snapshot.combo.name;
  elements.comboAvailability.dataset.available = String(snapshot.combo.available || snapshot.combo.active);
  elements.comboAvailability.textContent = snapshot.combo.active
    ? 'LINKED · both fighters are committed'
    : snapshot.combo.available
      ? 'READY · press L to invoke the linked cast'
      : `LOCKED · ${formatComboReason(snapshot.combo.reasons[0])}`;
  elements.comboArts.replaceChildren(...snapshot.combo.participants.map((participant) => {
    const item = document.createElement('li');
    item.textContent = `${participant.role.toUpperCase()} · ${participant.attackName} · ${participant.delivery} · ${participant.essence}`;
    return item;
  }));
  elements.comboProximity.textContent = snapshot.combo.separationPx == null
    ? `Proximity unavailable · maximum ${snapshot.combo.maxAllySeparationPx} px`
    : `Nikola ↔ Mateus ${Math.round(snapshot.combo.separationPx)} px · maximum ${snapshot.combo.maxAllySeparationPx} px`;

  const choices = getActionCampaignAttackChoices(session, snapshot.kernel.controlledActorId);
  elements.attackTimers.replaceChildren(...choices.map((choice, index) => {
    const row = document.createElement('div');
    row.className = 'attack-timer';
    row.dataset.attackId = choice.id;
    row.dataset.attackIndex = String(index);
    row.dataset.ready = String(choice.state.ready);
    row.dataset.reason = choice.state.reason ?? '';
    row.dataset.cooldownRemainingMs = String(choice.state.effectiveCooldownRemainingMs);
    row.dataset.reachPx = String(session.spec.kernelConfig.attacks[choice.id].hitbox.width);
    const name = document.createElement('strong');
    name.textContent = `${choice.name} · ${choice.delivery}${choice.essence ? ` · ${choice.essence}` : ''}`;
    const output = document.createElement('output');
    const remaining = choice.state.effectiveCooldownRemainingMs;
    output.textContent = choice.state.reason === 'hit-stun'
      ? 'HIT STUN'
      : ['animation-commitment', 'maneuver-commitment'].includes(choice.state.reason)
      ? 'COMMITTED'
      : remaining > 0 ? `${remaining} ms` : 'READY';
    const meter = document.createElement('div');
    meter.className = 'meter';
    meter.setAttribute('role', 'meter');
    meter.setAttribute('aria-label', `${choice.name} cooldown`);
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', String(Math.max(1, session.spec.kernelConfig.attacks[choice.id].cooldownMs ?? 1)));
    meter.setAttribute('aria-valuenow', String(remaining));
    const bar = document.createElement('span');
    bar.style.transform = `scaleX(${Math.min(1, remaining / Math.max(1, session.spec.kernelConfig.attacks[choice.id].cooldownMs ?? 1))})`;
    meter.append(bar);
    row.append(name, output, meter);
    return row;
  }));

  const subweapons = getActionCampaignSubweaponChoices(session, snapshot.kernel.controlledActorId);
  elements.subweaponTimers.replaceChildren(...subweapons.map((choice) => {
    const row = document.createElement('div');
    row.className = 'attack-timer';
    row.dataset.ready = String(choice.state.ready);
    row.dataset.subweaponId = choice.id;
    row.dataset.input = choice.input;
    row.dataset.stock = String(choice.stock);
    row.dataset.reachPx = String(session.spec.kernelConfig.attacks[choice.attackId].hitbox.width);
    const name = document.createElement('strong');
    name.textContent = `${choice.name} ×${choice.stock} · ${choice.input}`;
    const output = document.createElement('output');
    output.textContent = choice.stock <= 0
      ? 'EMPTY'
      : choice.state.effectiveCooldownRemainingMs > 0
        ? `${choice.state.effectiveCooldownRemainingMs} ms`
        : choice.state.ready ? 'READY' : String(choice.state.reason).replaceAll('-', ' ');
    const detail = document.createElement('small');
    detail.textContent = choice.description;
    row.append(name, output, detail);
    return row;
  }));

  const maneuvers = getActionCampaignManeuverChoices(session, snapshot.kernel.controlledActorId);
  const risingName = maneuvers.find(({ id }) => id === 'uppercut')?.name ?? 'Rising maneuver';
  const airName = maneuvers.find(({ id }) => id === 'thunder-kick')?.name ?? 'Air descent';
  if (elements.risingGuide) elements.risingGuide.textContent = risingName;
  if (elements.airGuide) elements.airGuide.textContent = airName;
  if (elements.risingTouch) elements.risingTouch.textContent = risingName;
  if (elements.airTouch) elements.airTouch.textContent = airName;
  elements.movementReadout.replaceChildren(...maneuvers.map((choice) => {
    const item = document.createElement('span');
    item.dataset.ready = String(choice.state.ready);
    const remaining = choice.state.cooldownRemainingMs;
    item.textContent = `${choice.name}: ${remaining > 0 ? `${remaining} ms` : choice.state.ready ? 'READY' : String(choice.state.reason).replaceAll('-', ' ')}`;
    return item;
  }));

  const presentationState = snapshot.outcome
    ?? (hidden || userPaused ? 'paused' : !encounterStarted ? 'ready' : snapshot.objective.status);
  elements.stateBadge.dataset.state = presentationState;
  elements.stateBadge.textContent = presentationState.toUpperCase();
  if (elements.pauseBattle) {
    elements.pauseBattle.disabled = !encounterStarted || Boolean(snapshot.outcome);
    elements.pauseBattle.setAttribute('aria-pressed', String(userPaused));
  }
  elements.eventLog.replaceChildren(...recentMessages.map((message) => {
    const item = document.createElement('li');
    item.textContent = message;
    return item;
  }));
  elements.canvas.dataset.outcome = snapshot.outcome ?? 'active';
  elements.canvas.dataset.objectiveSupported = String(snapshot.objective.supported);
  elements.canvas.dataset.objectiveComplete = String(snapshot.objective.complete);
  elements.canvas.dataset.objectiveTokenCount = String(snapshot.objective.entities?.tokens.length ?? 0);
  elements.canvas.dataset.objectiveObjectCount = String(snapshot.objective.entities?.objects.length ?? 0);
  elements.canvas.dataset.objectiveBellCount = String(snapshot.objective.entities?.bellCount ?? 0);
  elements.canvas.dataset.bossPhaseId = snapshot.bossPhase?.phaseId ?? '';
  elements.canvas.dataset.bossPhaseRevision = String(snapshot.bossPhase?.revision ?? 0);
  elements.canvas.dataset.combatSatisfied = String(snapshot.combatSatisfied);
  elements.canvas.dataset.controlledActorId = snapshot.kernel.controlledActorId ?? '';
  elements.canvas.dataset.duoEnabled = String(snapshot.duo.enabled);
  elements.canvas.dataset.supportActorId = snapshot.duo.supportActorId ?? '';
  elements.canvas.dataset.supportState = support == null
    ? 'unavailable'
    : support.activeAttack ? 'attacking' : Math.abs(support.velocity.x) > 0 ? 'moving' : 'guarding';
  elements.canvas.dataset.tagCooldownRemainingMs = String(snapshot.kernel.tagCooldownRemainingMs);
  elements.canvas.dataset.movementState = controlled?.activeManeuver?.id ?? (controlled?.grounded ? 'grounded' : 'airborne');
  elements.canvas.dataset.movementProfileId = controlled?.movementProfileId ?? '';
  elements.canvas.dataset.movementVelocityX = controlled == null ? '' : String(Math.round(controlled.velocity.x));
  elements.canvas.dataset.movementVelocityY = controlled == null ? '' : String(Math.round(controlled.velocity.y));
  elements.canvas.dataset.movementPositionX = controlled == null ? '' : String(Math.round(controlled.position.x * 100) / 100);
  elements.canvas.dataset.airDashUsesRemaining = controlled == null ? '' : String(controlled.airDashUsesRemaining);
  elements.canvas.dataset.airJumpUsesRemaining = controlled == null ? '' : String(controlled.airJumpUsesRemaining);
  elements.canvas.dataset.wallContactSide = controlled?.wallContactSide == null ? '' : String(controlled.wallContactSide);
  elements.canvas.dataset.hitStunRemainingMs = controlled == null ? '' : String(controlled.hitStunRemainingMs);
  elements.canvas.dataset.hitInvulnerabilityRemainingMs = controlled == null
    ? ''
    : String(controlled.hitInvulnerabilityRemainingMs);
  elements.canvas.dataset.comboId = snapshot.combo.comboId;
  elements.canvas.dataset.comboAvailable = String(snapshot.combo.available);
  elements.canvas.dataset.comboActive = String(snapshot.combo.active);
  elements.canvas.dataset.comboSeparationPx = snapshot.combo.separationPx == null ? '' : String(Math.round(snapshot.combo.separationPx));
  elements.canvas.dataset.paused = String(hidden || userPaused || !encounterStarted);
  elements.canvas.dataset.userPaused = String(userPaused);
  elements.canvas.dataset.introReady = String(encounterStarted);
  elements.canvas.dataset.kernelNowMs = String(snapshot.kernel.nowMs);
  elements.canvas.dataset.interruptCount = String(interruptCount);
  elements.canvas.dataset.hitStopActive = String(simulationPacer.hitStopRemainingMs > 0);
  elements.canvas.dataset.hitStopTotalMs = String(Math.round(simulationPacer.frozenTotalMs));
}

function restart() {
  if (canonicalMode && isOpeningActionEncounter(query.encounterId)) {
    const loadedOpeningPlaytest = openingPlaytestAdapter.load();
    if (loadedOpeningPlaytest.ok
      && loadedOpeningPlaytest.found
      && loadedOpeningPlaytest.state.status === 'active'
      && loadedOpeningPlaytest.state.runId === runReceiptState?.runId) {
      openingPlaytestAdapter.save(recordOpeningPlaytestRestart(loadedOpeningPlaytest.state, {
        encounterId: query.encounterId,
        atEpochMs: Date.now(),
      }));
    }
  }
  session = createActionCampaignBattleSession({
    encounterId: query.encounterId,
  advancementState,
  loadoutState,
    fighterActorIds: BATTLE_FIGHTER_ACTOR_IDS,
  partyVitals: sliceBattleVitals,
});
  laboratoryComplete = false;
  laboratoryResult = null;
  settlementRetryAt = 0;
  userPaused = false;
  if (elements.battlePauseOverlay) elements.battlePauseOverlay.hidden = true;
  if (elements.pauseBattle) {
    elements.pauseBattle.setAttribute('aria-pressed', 'false');
    elements.pauseBattle.innerHTML = 'Pause <kbd>Esc</kbd>';
  }
  battlePlaytimeCategory = getBattlePlaytimeCategory(getEncounterWinCount(advancementState, query.encounterId));
  playtimeLastSample = performance.now();
  playtimeLastActivity = playtimeLastSample;
  recentMessages.length = 0;
  flyouts.length = 0;
  simulationPacer = createSimulationPacer();
  screenShake = { amplitudePx: 0, durationMs: 0, remainingMs: 0 };
  phaseBanner = null;
  phaseFlash = { remainingMs: 0, durationMs: 0 };
  staggerBursts.length = 0;
  interruptedTelegraphs.length = 0;
  interruptCount = 0;
  delete elements.canvas.dataset.phaseBanner;
  delete elements.canvas.dataset.phaseBannerKind;
  elements.canvas.dataset.laboratoryResult = 'active';
  delete elements.canvas.dataset.lastManeuverId;
  delete elements.canvas.dataset.lastManeuverInputLatencyMs;
  delete elements.canvas.dataset.lastManeuverStartedAtMs;
  elements.settlementStatus.textContent = canonicalMode
    ? 'Battle restarted from the last committed campaign state; no unfinished victory was saved.'
    : sliceMode
    ? 'Encounter restored from the session-only slice checkpoint.'
    : 'This training session never changes campaign progress or party state.';
  elements.continueCampaign.hidden = true;
  elements.continueCampaign.setAttribute('aria-disabled', 'true');
  clearHeld();
  battleBarkRuntime.resetEncounter();
  if (encounterStarted) {
    void battleBarkRuntime.playEncounterIntro(snapshotActionCampaignBattle(session));
  }
  announce(`Restarted ${session.encounter.name}.`);
  elements.canvas.focus();
}

function isTypingTarget(target) {
  return target instanceof HTMLInputElement || target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement;
}

function pollBattleGamepad() {
  const pad = navigator.getGamepads?.().find(Boolean);
  if (!pad || hidden) {
    Object.assign(gamepadHeld, { left: false, right: false, up: false, down: false, jump: false, interact: false });
    previousGamepadButtons.length = 0;
    return;
  }
  const down = (index) => Boolean(pad.buttons[index]?.pressed);
  const edge = (index) => down(index) && !previousGamepadButtons[index];
  if (!encounterStarted) {
    if (edge(0) || edge(1)) beginEncounter();
    for (let index = 0; index < pad.buttons.length; index += 1) previousGamepadButtons[index] = down(index);
    return;
  }
  if (edge(9) && !session.outcome) {
    setUserPaused(!userPaused);
    for (let index = 0; index < pad.buttons.length; index += 1) previousGamepadButtons[index] = down(index);
    return;
  }
  if (userPaused) {
    for (let index = 0; index < pad.buttons.length; index += 1) previousGamepadButtons[index] = down(index);
    return;
  }
  const axisX = Math.abs(pad.axes[0] ?? 0) >= .28 ? pad.axes[0] : 0;
  const axisY = Math.abs(pad.axes[1] ?? 0) >= .4 ? pad.axes[1] : 0;
  gamepadHeld.left = down(14) || axisX < 0;
  gamepadHeld.right = down(15) || axisX > 0;
  gamepadHeld.up = down(12) || axisY < 0;
  gamepadHeld.down = down(13) || axisY > 0;
  gamepadHeld.jump = down(0);
  gamepadHeld.interact = down(1);

  if (edge(0)) {
    if (gamepadHeld.down) queueManeuver('slide');
    else pressed.jump = true;
  }
  if (edge(2)) {
    if (gamepadHeld.up) queueManeuver('uppercut');
    else if (gamepadHeld.down && !controlledActorIsGrounded()) queueManeuver('thunder-kick');
    else pressed.attackIndex = 0;
  }
  if (edge(3)) {
    if (gamepadHeld.up) pressed.subweaponId = 'throwing-cross';
    else if (gamepadHeld.down) pressed.subweaponId = 'holy-water';
    else pressed.attackIndex = 1;
  }
  if (edge(4)) pressed.combo = true;
  if (edge(5)) queueTagSwitch(1);
  if (edge(6)) queueManeuver('slide');
  if (edge(7)) queueManeuver('dash');
  for (let index = 0; index < pad.buttons.length; index += 1) previousGamepadButtons[index] = down(index);
}

window.addEventListener('keydown', (event) => {
  if (hidden) return;
  const key = event.key.toLowerCase();
  if (!encounterStarted) {
    if (!isTypingTarget(event.target) && !event.repeat && (key === 'enter' || key === ' ')) {
      beginEncounter();
      event.preventDefault();
    }
    return;
  }
  if (!event.repeat && !session.outcome && (key === 'escape' || (key === 'p' && !isTypingTarget(event.target)))) {
    if (!(event.target instanceof HTMLInputElement)) {
      setUserPaused(!userPaused);
      event.preventDefault();
      return;
    }
  }
  if (userPaused) return;
  if (isTypingTarget(event.target)) return;
  const compactInput = resolveCompactActionKeyDown({
    key,
    repeat: event.repeat,
    held,
    grounded: controlledActorIsGrounded(),
    lastDirectionTapAt,
    nowMs: performance.now(),
  });
  if (compactInput.handled) {
    Object.assign(held, compactInput.held);
    if (compactInput.tap) lastDirectionTapAt[compactInput.tap.direction] = compactInput.tap.at;
    applyCompactEdge(compactInput.edge);
    event.preventDefault();
    return;
  }

  if (key === 'a') held.left = true;
  else if (key === 'd') held.right = true;
  else if (key === 'w') {
    held.jump = true;
    if (!event.repeat) pressed.jump = true;
  }
  else if ((key === 'q' || key === 'shift') && !event.repeat) queueManeuver('dash');
  else if (key === 's' && !event.repeat) queueManeuver('slide');
  else if (key === 'u' && !event.repeat) queueManeuver('uppercut');
  else if (key === 'i' && !event.repeat) queueManeuver('thunder-kick');
  else if (key === 'j' && !event.repeat) pressed.attackIndex = 0;
  else if (key === 'k' && !event.repeat) pressed.attackIndex = 1;
  else if (key === 'c' && !event.repeat) pressed.subweaponId = 'holy-water';
  else if (key === 'v' && !event.repeat) pressed.subweaponId = 'throwing-cross';
  else if (key === 'l' && !event.repeat) pressed.combo = true;
  else if (key === 'e') held.interact = true;
  else if (key === 'tab' && !event.repeat) queueTagSwitch(event.shiftKey ? -1 : 1);
  else if (key === 'r' && !event.repeat) restart();
  else return;
  event.preventDefault();
});

window.addEventListener('keyup', (event) => {
  if (!encounterStarted) return;
  const key = event.key.toLowerCase();
  const compactInput = resolveCompactActionKeyUp(key);
  if (compactInput.handled) {
    Object.assign(held, compactInput.held);
    event.preventDefault();
    return;
  }
  if (key === 'a') held.left = false;
  else if (key === 'd') held.right = false;
  else if (key === 'w') held.jump = false;
  else if (key === 'e') held.interact = false;
});

window.addEventListener('blur', clearHeld);
document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  clearHeld();
  elements.pauseCurtain.hidden = !hidden;
  elements.canvas.dataset.paused = String(hidden || userPaused || !encounterStarted);
  elements.canvas.dataset.userPaused = String(userPaused);
  playtimeLastSample = performance.now();
  if (hidden) flushCanonicalPlaytime();
  if (!hidden) {
    lastTimestamp = performance.now();
    announce(!encounterStarted
      ? 'Encounter ready. Read the fight card, then begin when ready.'
      : userPaused
        ? 'Battle remains paused. Press Esc or Resume to continue.'
        : 'Battle resumed. Hidden-tab time was not simulated.');
  }
});

function markPlaytimeActivity() {
  playtimeLastActivity = performance.now();
}

window.addEventListener('pointerdown', markPlaytimeActivity, { capture: true, passive: true });
window.addEventListener('keydown', markPlaytimeActivity, { capture: true });
window.addEventListener('pagehide', flushCanonicalPlaytime);

for (const button of document.querySelectorAll('[data-held-control]')) {
  const control = button.dataset.heldControl;
  const release = () => { held[control] = false; };
  button.addEventListener('pointerdown', (event) => {
    if (!encounterStarted || userPaused) return;
    held[control] = true;
    button.setPointerCapture?.(event.pointerId);
  });
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}

for (const button of document.querySelectorAll('[data-action-control]')) {
  button.addEventListener('click', () => {
    if (!encounterStarted) {
      elements.beginBattle.focus();
      return;
    }
    if (userPaused) return;
    const action = button.dataset.actionControl;
    if (action === 'jump') {
      held.jump = false;
      pressed.jump = true;
    }
    else if (['dash', 'slide', 'uppercut', 'thunder-kick'].includes(action)) queueManeuver(action);
    else if (action === 'attack-0') pressed.attackIndex = 0;
    else if (action === 'attack-1') pressed.attackIndex = 1;
    else if (action === 'holy-water') pressed.subweaponId = 'holy-water';
    else if (action === 'throwing-cross') pressed.subweaponId = 'throwing-cross';
    else if (action === 'combo') pressed.combo = true;
    else if (action === 'switch') queueTagSwitch(1);
    elements.canvas.focus();
  });
}

elements.beginBattle.addEventListener('click', beginEncounter);
elements.canvas.addEventListener('pointerdown', () => elements.canvas.focus());
elements.restartBattle.addEventListener('click', restart);
elements.pauseBattle?.addEventListener('click', () => setUserPaused(!userPaused));
elements.resumeBattle?.addEventListener('click', () => setUserPaused(false));
elements.pauseRestartBattle?.addEventListener('click', restart);

function frame(timestamp) {
  const elapsedMs = Math.max(0, Math.min(100, timestamp - lastTimestamp));
  lastTimestamp = timestamp;
  sampleCanonicalPlaytime(timestamp, timestamp - playtimeLastSample);
  playtimeLastSample = timestamp;
  pollBattleGamepad();
  let snapshot;
  // Hit-stop and phase slow motion hand fewer wall-clock milliseconds to the
  // kernel; a fully frozen frame runs no fixed steps and keeps queued presses.
  const paced = !hidden && !userPaused && encounterStarted && !session.outcome
    ? paceSimulation(simulationPacer, elapsedMs)
    : null;
  if (userPaused && !hidden && encounterStarted && !session.outcome) {
    snapshot = snapshotActionCampaignBattle(session);
  } else if (!hidden && encounterStarted && !session.outcome && paced?.frozen) {
    snapshot = snapshotActionCampaignBattle(session);
  } else if (!hidden && encounterStarted && !session.outcome) {
    snapshot = advanceActionCampaignBattle(session, paced.simulatedMs, {
      left: held.left || gamepadHeld.left,
      right: held.right || gamepadHeld.right,
      jumpPressed: pressed.jump,
      jumpHeld: held.jump || gamepadHeld.jump,
      attackIndex: pressed.attackIndex,
      subweaponPressed: pressed.subweaponId,
      comboPressed: pressed.combo,
      interactHeld: held.interact || gamepadHeld.interact,
      interactPressed: held.interact || gamepadHeld.interact,
    });
    pressed.jump = false;
    pressed.attackIndex = null;
    pressed.subweaponId = null;
    pressed.combo = false;
    consumeSnapshotEvents(snapshot);
    applyImpactFeedback(snapshot);
    const comboResponseEvent = snapshot.recentEvents.find((event) => (
      event.type === 'combo-start' || event.type === 'combo-blocked'
    ));
    if (comboResponseEvent) announce(describeEvent(comboResponseEvent, snapshot));
  } else {
    snapshot = snapshotActionCampaignBattle(session);
  }
  renderDom(snapshot);
  draw(snapshot, elapsedMs);
  completeLaboratoryResult();
  requestAnimationFrame(frame);
}

const initial = snapshotActionCampaignBattle(session);
announce(introRequired
  ? `${session.encounter.name} is paused. Read the fight card, then begin when ready.`
  : initial.objective.supported
    ? canonicalMode
      ? `${session.encounter.name} loaded. Victory will commit to the campaign.`
      : `${session.encounter.name} loaded. This is an isolated training session.`
    : initial.objective.message);
renderDom(initial);
if (encounterStarted) {
  void battleBarkRuntime.playEncounterIntro(initial);
}
window.addEventListener('pagehide', () => battleBarkRuntime.destroy());
requestAnimationFrame(frame);

globalThis.__ACTION_CAMPAIGN_BATTLE__ = Object.freeze({
  getSnapshot: () => snapshotActionCampaignBattle(session),
  getResult: () => laboratoryResult,
  get laboratoryComplete() { return laboratoryComplete; },
  get canonicalComplete() { return canonicalMode && laboratoryComplete; },
  get introReady() { return encounterStarted; },
  canonicalStorageUnchanged: () => canonicalStorageSnapshotsMatch(
    canonicalStorageAtEntry,
    captureCanonicalStorageSnapshot(canonicalStorage),
  ),
});
