/**
 * DOM-free PlayStation-density top-down pixel sprite addressing for all 20
 * civilian and named story NPC roles (64x80 cells, 4 directions x 3 frames).
 *
 * Legacy `npc-field-atlas.mjs` remains intact for backward-compatible tests and
 * fallback rendering; v2 upgrades every civilian and named story speaker to
 * full 4-direction early-Edo pixel sprites matching `party-field-atlas-v3`.
 */

export const NPC_FIELD_V2_ROLES = Object.freeze([
  'speaker',
  'interviewee',
  'confined-person',
  'courier',
  'dock-worker',
  'ferry-captain',
  'market-seller',
  'trade-broker',
  'print-organizer',
  'port-clerk',
  'physician',
  'resident',
  'former-retainer',
  'caretaker',
  'net-mender',
  'post-keeper',
  'headman',
  'collector',
  'clerk',
  'network-elder',
]);

export const NPC_FIELD_V2_DIRECTIONS = Object.freeze(['north', 'east', 'south', 'west']);
export const NPC_FIELD_V2_PHASES = Object.freeze(['idle', 'step', 'gesture']);

export const NPC_FIELD_V2_ATLAS = Object.freeze({
  id: 'npc-field-suite-v2',
  url: './assets/art/npc-field-suite-v2/npc-field-atlas-v2.png',
  width: 768,
  height: 1600,
  columns: 12,
  rows: 20,
  cellWidth: 64,
  cellHeight: 80,
  pivotX: 32,
  pivotY: 76,
  footX: 32,
  footY: 76,
  frameDurationMs: 260,
});

export function hasNpcFieldV2Role(role) {
  return NPC_FIELD_V2_ROLES.includes(role);
}

export function getNpcFieldV2Frame(role, direction = 'south', phase = 'idle') {
  const row = NPC_FIELD_V2_ROLES.indexOf(role);
  if (row < 0) return null;
  const dirIndex = NPC_FIELD_V2_DIRECTIONS.indexOf(direction);
  const resolvedDir = dirIndex >= 0 ? dirIndex : 2;
  const phaseIndex = typeof phase === 'number'
    ? ((phase % NPC_FIELD_V2_PHASES.length) + NPC_FIELD_V2_PHASES.length) % NPC_FIELD_V2_PHASES.length
    : Math.max(0, NPC_FIELD_V2_PHASES.indexOf(phase));
  const column = resolvedDir * NPC_FIELD_V2_PHASES.length + phaseIndex;
  return Object.freeze({
    role,
    direction: NPC_FIELD_V2_DIRECTIONS[resolvedDir],
    phase: NPC_FIELD_V2_PHASES[phaseIndex],
    row,
    column,
    x: column * NPC_FIELD_V2_ATLAS.cellWidth,
    y: row * NPC_FIELD_V2_ATLAS.cellHeight,
    width: NPC_FIELD_V2_ATLAS.cellWidth,
    height: NPC_FIELD_V2_ATLAS.cellHeight,
    pivotX: NPC_FIELD_V2_ATLAS.pivotX,
    pivotY: NPC_FIELD_V2_ATLAS.pivotY,
  });
}

export function npcFieldV2AtlasImageHasExpectedSize(image) {
  return Boolean(image)
    && image.naturalWidth === NPC_FIELD_V2_ATLAS.width
    && image.naturalHeight === NPC_FIELD_V2_ATLAS.height;
}
