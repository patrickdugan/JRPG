/**
 * DOM-free PlayStation-density top-down pixel sprite addressing for all ten
 * canonical boss/antagonist field presences (64x80 cells, 4 directions x 3 frames).
 *
 * Mateus's top-down field presence reuses his canonical row in party-field-atlas-v3,
 * while Kurozane's four sub-forms are also available in combat-character-field-atlas.
 */

export const BOSS_FIELD_IDS = Object.freeze([
  'ashen-bailiff',
  'tithe-hound',
  'captain-kaji',
  'widow-of-fog',
  'furnace-abbot',
  'ujiro',
  'bell-warden-chiyo',
  'lady-enma',
  'yearless-bell',
  'kurozane',
]);

export const BOSS_FIELD_DIRECTIONS = Object.freeze(['north', 'east', 'south', 'west']);
export const BOSS_FIELD_PHASES = Object.freeze(['idle', 'step-a', 'step-b']);

export const BOSS_FIELD_ATLAS = Object.freeze({
  id: 'boss-field-suite-v1',
  url: './assets/art/boss-field-suite-v1/boss-field-atlas-v1.png',
  width: 768,
  height: 800,
  columns: 12,
  rows: 10,
  cellWidth: 64,
  cellHeight: 80,
  pivotX: 32,
  pivotY: 76,
  footX: 32,
  footY: 76,
  frameDurationMs: 220,
});

const BOSS_DISPLAY_SCALE = Object.freeze({
  'ashen-bailiff': 1.12,
  'tithe-hound': 1.16,
  'captain-kaji': 1.14,
  'widow-of-fog': 1.16,
  'furnace-abbot': 1.24,
  ujiro: 1.08,
  'bell-warden-chiyo': 1.14,
  'lady-enma': 1.16,
  'yearless-bell': 1.28,
  kurozane: 1.28,
});

export function hasBossFieldSprite(bossId) {
  return BOSS_FIELD_IDS.includes(bossId);
}

export function getBossFieldFrame(bossId, direction = 'south', phase = 'idle') {
  const row = BOSS_FIELD_IDS.indexOf(bossId);
  if (row < 0) return null;
  const dirIndex = BOSS_FIELD_DIRECTIONS.indexOf(direction);
  const resolvedDir = dirIndex >= 0 ? dirIndex : 2;
  const phaseIndex = typeof phase === 'number'
    ? ((phase % BOSS_FIELD_PHASES.length) + BOSS_FIELD_PHASES.length) % BOSS_FIELD_PHASES.length
    : Math.max(0, BOSS_FIELD_PHASES.indexOf(phase));
  const column = resolvedDir * BOSS_FIELD_PHASES.length + phaseIndex;
  return Object.freeze({
    bossId,
    direction: BOSS_FIELD_DIRECTIONS[resolvedDir],
    phase: BOSS_FIELD_PHASES[phaseIndex],
    row,
    column,
    x: column * BOSS_FIELD_ATLAS.cellWidth,
    y: row * BOSS_FIELD_ATLAS.cellHeight,
    width: BOSS_FIELD_ATLAS.cellWidth,
    height: BOSS_FIELD_ATLAS.cellHeight,
    pivotX: BOSS_FIELD_ATLAS.pivotX,
    pivotY: BOSS_FIELD_ATLAS.pivotY,
    displayScale: BOSS_DISPLAY_SCALE[bossId] ?? 1.15,
  });
}

export function bossFieldAtlasImageHasExpectedSize(image) {
  return Boolean(image)
    && image.naturalWidth === BOSS_FIELD_ATLAS.width
    && image.naturalHeight === BOSS_FIELD_ATLAS.height;
}
