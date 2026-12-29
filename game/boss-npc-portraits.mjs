/**
 * DOM-free addressing for the 16-character pixel-art dialogue portrait atlas
 * covering all speaking bosses, recurring antagonists, and named story NPCs
 * (paired with `party-portrait-atlas.mjs` for the 7 playable party fighters).
 */

export const BOSS_NPC_PORTRAIT_IDS = Object.freeze([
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
  'sayo',
  'headman',
  'collector',
  'clerk',
  'network-elder',
  'witness',
]);

export const BOSS_NPC_PORTRAIT_ATLAS = Object.freeze({
  id: 'boss-npc-portraits-v1',
  url: './assets/art/boss-npc-portraits-v1/boss-npc-portraits-v1.png',
  width: 512,
  height: 128,
  columns: 8,
  rows: 2,
  cellWidth: 64,
  cellHeight: 64,
});

const SPEAKER_TO_PORTRAIT_ID = Object.freeze({
  'ASHEN BAILIFF': 'ashen-bailiff',
  SATO: 'ashen-bailiff',
  'TITHE HOUND': 'tithe-hound',
  KAJI: 'captain-kaji',
  'CAPTAIN KAJI': 'captain-kaji',
  'WIDOW-OF-FOG': 'widow-of-fog',
  'WIDOW OF FOG': 'widow-of-fog',
  'FURNACE ABBOT': 'furnace-abbot',
  UJIRO: 'ujiro',
  'MAGISTRATE UJIRO': 'ujiro',
  'MAGISTRATE UJIRO ARATA': 'ujiro',
  'BELL WARDEN CHIYO': 'bell-warden-chiyo',
  CHIYO: 'bell-warden-chiyo',
  'LADY ENMA': 'lady-enma',
  'LADY ENMA OF ASH': 'lady-enma',
  'YEARLESS BELL': 'yearless-bell',
  KUROZANE: 'kurozane',
  'SHOGUN KUROZANE': 'kurozane',
  SAYO: 'sayo',
  'SAYO OF SODEGAURA': 'sayo',
  PRINTMAKER: 'sayo',
  'PRINT ORGANIZER': 'sayo',
  HEADMAN: 'headman',
  COLLECTOR: 'collector',
  CLERK: 'clerk',
  'PORT CLERK': 'clerk',
  'NETWORK ELDER': 'network-elder',
  'NETWORK REPRESENTATIVE': 'network-elder',
  WITNESS: 'witness',
  NEIGHBOR: 'witness',
  'HARMED WITNESS': 'witness',
  PRISONER: 'witness',
  'DOCK WORKER': 'witness',
  WORKER: 'witness',
  FISHER: 'witness',
  SAILOR: 'witness',
  SURVIVOR: 'witness',
  'FORMER SUBORDINATE': 'witness',
  'FORMER RETAINER': 'witness',
});

export function resolveBossNpcPortraitId(speakerOrId) {
  const raw = String(speakerOrId ?? '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (BOSS_NPC_PORTRAIT_IDS.includes(lower)) return lower;
  return SPEAKER_TO_PORTRAIT_ID[raw.toUpperCase()] ?? null;
}

export function getBossNpcPortraitFrame(speakerOrId) {
  const id = resolveBossNpcPortraitId(speakerOrId);
  if (!id) return null;
  const index = BOSS_NPC_PORTRAIT_IDS.indexOf(id);
  const column = index % BOSS_NPC_PORTRAIT_ATLAS.columns;
  const row = Math.floor(index / BOSS_NPC_PORTRAIT_ATLAS.columns);
  return Object.freeze({
    id,
    index,
    column,
    row,
    x: column * BOSS_NPC_PORTRAIT_ATLAS.cellWidth,
    y: row * BOSS_NPC_PORTRAIT_ATLAS.cellHeight,
    width: BOSS_NPC_PORTRAIT_ATLAS.cellWidth,
    height: BOSS_NPC_PORTRAIT_ATLAS.cellHeight,
  });
}

export function bossNpcPortraitAtlasHasExpectedSize(image) {
  return Boolean(image)
    && image.naturalWidth === BOSS_NPC_PORTRAIT_ATLAS.width
    && image.naturalHeight === BOSS_NPC_PORTRAIT_ATLAS.height;
}
